// Nagrania z komputera-kamery na telefon przez kanał danych WebRTC — tym samym połączeniem co obraz na żywo,
// więc działa też na internecie komórkowym. Zapytania i odpowiedzi to JSON; plik idzie kawałkami binarnie
// zaraz po nagłówku {t:"res", file:{…}} (kanał jest uporządkowany, więc kawałki przychodzą po kolei).
const CHUNK = 64 * 1024;
const HIGH_WATER = 4 * 1024 * 1024;
// Large clip lists contain thumbnails. Keep individual RTC messages comfortably below 64 KiB.
const CTRL_CHARS = 12_000;
const LIMIT_CTRL_PARTS = 1024;

// Strona komputera: obsługa zapytań jednego oglądającego. `api` = { list(day), days(), file(name), upload(name) }.
export function serve(dc, api) {
  dc.binaryType = "arraybuffer";
  dc.bufferedAmountLowThreshold = 1024 * 1024;
  const cancelled = new Set();
  let chain = Promise.resolve(); // pliki wysyłamy po kolei
  const send = o => { if (dc.readyState === "open") dc.send(JSON.stringify(o)); };
  const drained = () => new Promise((resolve, reject) => {
    if (dc.readyState !== "open") return reject(new Error("rozłączono z kamerą"));
    if (dc.bufferedAmount < HIGH_WATER) return resolve();
    const clean = () => {
      clearTimeout(timer);
      dc.removeEventListener("bufferedamountlow", resume);
      dc.removeEventListener("close", closed);
    };
    const resume = () => { clean(); resolve(); };
    const closed = () => { clean(); reject(new Error("rozłączono z kamerą")); };
    const timer = setTimeout(() => {
      clean(); reject(new Error("Wysyłanie fragmentu zatrzymało się. Spróbuj ponownie."));
    }, 20_000);
    dc.addEventListener("bufferedamountlow", resume, {once:true});
    dc.addEventListener("close", closed, {once:true});
    if (dc.readyState !== "open") closed();
    else if (dc.bufferedAmount < HIGH_WATER) resume();
  });

  async function respond(message, acceptsParts) {
    const payload = JSON.stringify(message);
    if (!acceptsParts || payload.length <= CTRL_CHARS) return send(message);
    const total = Math.ceil(payload.length / CTRL_CHARS);
    if (total > LIMIT_CTRL_PARTS) throw new Error("Za dużo danych archiwum w jednym żądaniu.");
    for (let index=0; index<total; index++) {
      if (dc.readyState !== "open") return;
      await drained();
      send({t:"part",id:message.id,index,total,data:payload.slice(index*CTRL_CHARS,(index+1)*CTRL_CHARS)});
    }
  }

  async function sendFile(id, name, acceptsParts) {
    try {
      if (cancelled.has(id) || dc.readyState !== "open") return;
      const f = await api.file(name);
      if (cancelled.has(id) || dc.readyState !== "open") return;
      if (!f) return send({ t: "res", id, error: "nie ma takiego nagrania" });
      await respond({ t: "res", id, file: { name, size: f.blob.size, type: f.blob.type, meta: f.meta } }, acceptsParts);
      for (let pos = 0; pos < f.blob.size; pos += CHUNK) {
        if (dc.readyState !== "open" || cancelled.has(id)) return;
        await drained();
        if (dc.readyState !== "open" || cancelled.has(id)) return;
        const chunk = await f.blob.slice(pos, pos + CHUNK).arrayBuffer();
        if (dc.readyState !== "open" || cancelled.has(id)) return;
        dc.send(chunk);
      }
    } finally { cancelled.delete(id); }
  }

  dc.onmessage = async e => {
    if (typeof e.data !== "string") return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === "cancel") { if (Number.isSafeInteger(m.id)) { cancelled.add(m.id); if (cancelled.size > 64) cancelled.delete(cancelled.values().next().value); } return; }
    if (m.t !== "req") return;
    try {
      if (m.op === "get") { chain = chain.then(() => sendFile(m.id, m.name, m.parts===true)).catch(err => send({ t: "res", id: m.id, error: String(err?.message || err) })); return; }
      if (m.op === "list") return await respond({ t: "res", id: m.id, data: await api.list(m.day) }, m.parts===true);
      if (m.op === "days") return await respond({ t: "res", id: m.id, data: await api.days() }, m.parts===true);
      if (m.op === "rewind" && api.rewind) {
        if (dc.bufferedAmount > 256 * 1024) return send({t:"res",id:m.id,error:"Transfer nagrania trwa. Spróbuj za chwilę."});
        return send({t:"res",id:m.id,data:await api.rewind(m)});
      }
      if (m.op === "upload") return send({ t: "res", id: m.id, data: await api.upload(m.name) });
      send({ t: "res", id: m.id, error: "nieznane polecenie" });
    } catch (err) { send({ t: "res", id: m.id, error: String(err?.message || err) }); }
  };
}

// Strona telefonu: zapytania do komputera. Jeden obiekt na cały czas działania strony; kanał podpinamy
// za każdym razem, gdy połączenie z kamerą powstaje na nowo.
export function createClient({ responseTimeoutMs = 12_000, transferIdleMs = 25_000, connectTimeoutMs = 15_000 } = {}) {
  let dc = null, seq = 0, cur = null, onOpen = null;
  const pending = new Map(), waiters = new Set();

  function take(id) {
    const p = pending.get(id);
    if (!p) return;
    clearTimeout(p.timer); pending.delete(id);
    if (cur?.id === id) cur = null;
    return p;
  }
  function failAll(message) {
    for (const id of pending.keys()) take(id).reject(new Error(message));
  }
  function arm(id, p, delay) {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      if (take(id) !== p) return;
      if (p.op === "get" && p.channel.readyState === "open") {
        try { p.channel.send(JSON.stringify({ t:"cancel",id })); } catch {}
      }
      p.reject(new Error(p.op === "get" ? "Pobieranie nie postępuje. Wybierz fragment ponownie." :
        "Komputer nagrywający nie odpowiedział. Spróbuj ponownie."));
    }, delay);
  }
  function attach(channel) {
    if (!channel || dc === channel) return;
    if (dc) failAll("połączenie z kamerą zostało odnowione — spróbuj ponownie");
    dc = channel; channel.binaryType = "blob";
    channel.onopen = () => {
      if (dc !== channel) return;
      waiters.forEach(w => w()); waiters.clear(); onOpen?.();
    };
    channel.onclose = () => {
      if (dc !== channel) return;
      failAll("rozłączono z kamerą"); dc = null;
    };
    channel.onmessage = e => {
      if (dc !== channel) return;
      if (typeof e.data !== "string") {
        if (!cur) return;
        const c = cur, p = pending.get(c.id);
        if (!p) return;
        const part = e.data instanceof Blob ? e.data : new Blob([e.data]);
        if (part.size === 0 || c.got + part.size > c.size) {
          take(c.id).reject(new Error("Odebrano uszkodzony fragment nagrania."));
          return;
        }
        c.parts.push(part); c.got += part.size;
        arm(c.id, p, transferIdleMs);
        p.onProgress?.(c.got, c.size);
        if (c.got === c.size) take(c.id)?.resolve({ blob:new Blob(c.parts,{type:c.type}),meta:c.meta });
        return;
      }
      let m; try { m = JSON.parse(e.data); } catch { return; }
      const p = pending.get(m.id);
      if (!p) return;
      if (m.t === "part") {
        if (!p.parts) p.parts = [];
        if (typeof m.data !== "string" || m.data.length > CTRL_CHARS || !Number.isSafeInteger(m.total) ||
          m.total < 2 || m.total > LIMIT_CTRL_PARTS || p.parts.length !== m.index || m.index >= m.total ||
          (p.partsTotal && p.partsTotal !== m.total))
          return take(m.id).reject(new Error("Odebrano uszkodzoną listę nagrań."));
        p.partsTotal=m.total; p.parts.push(m.data);
        arm(m.id,p,p.op === "get" ? transferIdleMs : responseTimeoutMs);
        if(p.parts.length < m.total) return;
        const id=m.id;
        try { m=JSON.parse(p.parts.join("")); }
        catch {return take(id).reject(new Error("Nie można odczytać danych archiwum."));}
        p.parts=null;
        if(m?.t !== "res" || m.id !== id) return take(id).reject(new Error("Niepoprawna odpowiedź archiwum."));
      }
      if (m.t === "abort" || m.error) return take(m.id).reject(new Error(m.error || "przerwano"));
      if (m.file) {
        if (p.op !== "get" || !Number.isSafeInteger(m.file.size) || m.file.size <= 0 || cur)
          return take(m.id).reject(new Error("Komputer nie zwrócił poprawnego nagrania."));
        cur = {id:m.id,size:m.file.size,type:m.file.type,meta:m.file.meta,parts:[],got:0};
        arm(m.id, p, transferIdleMs);
        return;
      }
      const done=take(m.id);
      if(p.op === "get") return done.reject(new Error("Komputer nie zwrócił pliku nagrania."));
      done.resolve(m.data);
    };
    if (channel.readyState === "open") channel.onopen();
  }

  const ready = () => new Promise((res, rej) => {
    if (dc?.readyState === "open") return res();
    const w = () => { clearTimeout(t); res(); };
    const t = setTimeout(() => { waiters.delete(w); rej(new Error("brak połączenia z kamerą — poczekaj na podgląd na żywo")); }, connectTimeoutMs);
    waiters.add(w);
  });

  async function request(op, extra = {}, onProgress) {
    await ready();
    const channel = dc, id = ++seq;
    if (channel?.readyState !== "open") throw new Error("rozłączono z kamerą");
    return new Promise((resolve, reject) => {
      const p={resolve,reject,onProgress,channel,op};
      pending.set(id,p); arm(id,p,op === "get" ? transferIdleMs : responseTimeoutMs);
      try { channel.send(JSON.stringify({ t:"req",id,op,parts:true,...extra })); }
      catch (error) { take(id)?.reject(error); }
    });
  }

  return {
    attach,
    get connected() { return dc?.readyState === "open"; },
    set onopen(fn) { onOpen = fn; },
    days: () => request("days"),
    list: day => request("list", {day}),
    upload: name => request("upload", {name}),
    rewind: (at,ts,mac) => request("rewind", {at,ts,mac}),
    get: (name,onProgress) => request("get", {name}, onProgress),
  };
}
