const KINDS = new Set(['blink', 'mouth-open']);
const MAX_EVENTS = 500;

export function faceEventsBetween(before, after, at) {
  if (!Number.isSafeInteger(at) || at < 0 || !after?.visible) return [];
  return [['blinks','blink'],['mouthOpens','mouth-open']]
    .filter(([key]) => Number.isSafeInteger(before?.[key]) && after[key] === before[key] + 1)
    .map(([,kind]) => ({ at, kind }));
}

export function createLocalFaceHistory({ indexedDB = globalThis.indexedDB } = {}) {
  let opened;
  function database() {
    if (!indexedDB) return Promise.reject(Error('Lokalna historia jest niedostępna.'));
    if (!opened) opened = new Promise((resolve,reject) => {
      const request = indexedDB.open('hs-local-face-events-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('events',{keyPath:'id',autoIncrement:true});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('Zamknij inne okno analizy twarzy.'));
    }).catch(err => { opened = null; throw err; });
    return opened;
  }
  async function transaction(mode, action) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('events', mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? Error('Nie udało się otworzyć historii.'));
      action(tx.objectStore('events'), value => { result = value; });
    });
  }
  function record({at, kind}) {
    if (!Number.isSafeInteger(at) || at < 0 || !KINDS.has(kind)) return Promise.reject(Error('Nieprawidłowe zdarzenie.'));
    return transaction('readwrite', store => {
      // Only the two public event fields are persisted, never input frames or scores.
      store.add({ at, kind });
      const cursor = store.openCursor(null, 'prev');
      let seen = 0;
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        if (++seen > MAX_EVENTS) row.delete();
        row.continue();
      };
    });
  }
  function latest(limit = 12) {
    limit = Math.max(1, Math.min(MAX_EVENTS, Number(limit) || 12));
    return transaction('readonly', (store, result) => {
      const rows = [];
      result(rows);
      const cursor = store.openCursor(null,'prev');
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        rows.push({ at:row.value.at, kind:row.value.kind });
        if (rows.length < limit) row.continue();
      };
    });
  }
  return { record, latest, clear: () => transaction('readwrite', store => { store.clear(); }) };
}
