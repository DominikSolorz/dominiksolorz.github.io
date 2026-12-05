// Ekran blokady z klawiaturą PIN (telefon) i wpisywaniem z klawiatury (komputer).
import { beginDesktopAccessClock } from "./desktop-update-overlay.mjs?v=5";
import { unlock } from "./access.js?v=23";

export function requireAccess({bindRemote} = {}) {
  const root = document.getElementById("lock");
  root.hidden = false;
  const dots = root.querySelector(".pinDots");
  const msg = root.querySelector(".pinMsg");
  let pin = "", busy = false;

  const render = () => { dots.innerHTML = Array.from({ length: Math.max(6, pin.length) }, (_, i) => `<i class="${i < pin.length ? "on" : ""}"></i>`).join(""); };
  render();

  return new Promise(resolve => {
    let finished=false;
    function complete(key) {
      if(finished||typeof key!=='string')return false;
      finished=true;
      try{bindRemote?.(null);}catch{} // Stop accepting new remote grants immediately.
      root.hidden=true;
      document.removeEventListener("keydown",onKey);
      resolve(key);
      return true;
    }
    // The caller keeps the capability private; no global unlock function or URL parameter.
    try{bindRemote?.(key=>{
      try {
        if(busy||typeof key!=='string'||Uint8Array.from(atob(key),c=>c.charCodeAt(0)).length!==32)return false;
        sessionStorage.setItem('kamera-dostep',key);
        return complete(key);
      }catch{return false;}
    });}catch{/* Local PIN always remains functional. */}
    async function submit() {
      if (busy || pin.length < 4) return;
      busy = true; msg.textContent = "Sprawdzam…"; msg.className = "pinMsg";
      // Dostęp właściciela jest celowo tylko dla bieżącej sesji aplikacji.
      // Zamknięcie programu/okna usuwa sesję i przy kolejnym uruchomieniu
      // zawsze wymaga wpisania PIN-u.
      const clock = beginDesktopAccessClock("pin");
      let key;
      try { key = await unlock(pin, false); }
      catch { clock.finish(); busy = false; pin = ''; render(); msg.textContent = 'Nie udało się sprawdzić PIN-u. Sprawdź połączenie i wersję aplikacji, a następnie spróbuj ponownie.'; msg.className = 'pinMsg bad'; return; }
      busy = false;
      if (key) { clock.panel(); complete(key); return; }
      clock.finish();
      pin = ""; render(); msg.textContent = "Zły PIN. Spróbuj ponownie."; msg.className = "pinMsg bad";
      root.querySelector(".pinCard").classList.remove("shake"); void root.offsetWidth; root.querySelector(".pinCard").classList.add("shake");
    }
    function press(k) {
      if (busy) return;
      if (k === "del") pin = pin.slice(0, -1);
      else if (k === "ok") return submit();
      else if (pin.length < 12) pin += k;
      msg.textContent = ""; render();
    }
    function onKey(e) {
      if (e.target?.closest?.(".desktopUpdateOverlay")) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Enter") press("ok");
    }
    root.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => press(b.dataset.k)));
    document.addEventListener("keydown", onKey);
  });
}
