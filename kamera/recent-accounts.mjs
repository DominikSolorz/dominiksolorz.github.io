const KEY = "hs-recent-accounts-v1";
const EXPIRES = 30 * 24 * 60 * 60 * 1000;
const LIMIT = 5;
const validEmail = email => typeof email === "string" && email.length <= 254 &&
  /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email);
const sameEmail = (a, b) => a.toLowerCase() === b.toLowerCase();

export function recentAccounts(storage, backend, clock = Date.now) {
  const key = KEY + "-" + backend;
  const read = () => {
    try {
      const parsed = JSON.parse(storage()?.getItem(key) || "null");
      if (parsed?.disabled === true) return { disabled: true, entries: [] };
      const now = clock();
      const entries = Array.isArray(parsed?.entries) ? parsed.entries.filter(entry =>
        validEmail(entry?.email) && ["google", "password"].includes(entry.method) &&
        Number.isFinite(entry.at) && entry.at <= now && now - entry.at < EXPIRES
      ).slice(0, LIMIT).map(({ email, method, at }) => ({ email, method, at })) : [];
      if (Array.isArray(parsed?.entries) && entries.length !== parsed.entries.length) write({ disabled: false, entries });
      return { disabled: false, entries };
    } catch { return { disabled: false, entries: [] }; }
  };
  const write = state => { try { storage()?.setItem(key, JSON.stringify(state)); } catch { /* Storage unavailable. */ } };
  return {
    read,
    remember(email, method) {
      if (!validEmail(email) || !["google", "password"].includes(method)) return;
      const state = read();
      if (state.disabled) return;
      state.entries = [{ email, method, at: clock() }, ...state.entries.filter(entry =>
        !sameEmail(entry.email, email))].slice(0, LIMIT);
      write(state);
    },
    forget(email) {
      const state = read();
      state.entries = state.entries.filter(entry => !sameEmail(entry.email, email));
      write(state);
    },
    enable(enabled) { write({ disabled: !enabled, entries: [] }); }
  };
}

export function accountLoginUrl(href, backend) {
  const url = new URL(href);
  url.pathname = new URL("panel.html", url).pathname;
  url.search = "";
  url.hash = "";
  url.searchParams.set("auth", "login");
  url.searchParams.set("konto", backend);
  return url.href;
}
