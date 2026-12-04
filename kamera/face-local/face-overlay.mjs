import { createFaceCounter } from './face-counter.mjs';

export function mountFaceOverlay({ root, video, isLive }) {
  const panel = document.createElement('section');
  panel.className = 'face-local-overlay';
  panel.setAttribute('aria-label', 'Lokalna analiza twarzy');
  const label = document.createElement('span');
  label.textContent = 'Analiza jednej twarzy';
  const display = document.createElement('output');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.textContent = 'Włącz';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Zeruj';
  reset.hidden = true;
  display.hidden = true;
  panel.append(label, toggle, display, reset);
  root.append(panel);

  const counter = createFaceCounter();
  let worker = null, timer = null, ready = false, inFlight = false, lastVideoTime = -1;
  let initializedAt = 0, flightAt = 0;
  let lastStream = null;
  let canvas = null, context = null;

  function paint(status) {
    const { visible, blinks, mouthOpens, mouth, eyes } = counter.snapshot();
    const message = status ?? (visible ? [eyes === 'closed' ? 'Oczy zamknięte' : 'Oczy otwarte', mouth === 'open' ? 'usta otwarte' : 'usta zamknięte'].join(' · ') : 'Nie widać jednej twarzy');
    display.textContent = `${message} · Mrugnięcia: ${blinks} · Otwarcia ust: ${mouthOpens}`;
  }
  function stop(message) {
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    timer = null;
    ready = inFlight = false;
    lastVideoTime = -1; lastStream = null;
    counter.interrupt();
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = 'Włącz';
    if (canvas) { canvas.width = canvas.height = 1; }
    canvas = context = null;
    reset.hidden = display.hidden = !message;
    if (message) paint(message);
  }
  async function tick(current) {
    if (current !== worker) return;
    timer = setTimeout(() => { void tick(current); }, 60);
    if (!ready && performance.now() - initializedAt > 15000 || inFlight && performance.now() - flightAt > 2000) {
      stop('Analiza nie odpowiedziała. Podgląd i zapis działają niezależnie.');
      return;
    }
    const stream = video.srcObject;
    if (!isLive() || document.visibilityState === 'hidden' || !stream?.active || video.readyState < 2) {
      counter.interrupt();
      paint('Analiza wstrzymana');
      return;
    }
    if (lastStream !== stream) { counter.interrupt(); lastVideoTime = -1; lastStream = stream; }
    if (!ready || inFlight || video.currentTime === lastVideoTime || !video.videoWidth || !video.videoHeight) return;
    lastVideoTime = video.currentTime;
    inFlight = true;
    const time = flightAt = performance.now();
    let frame;
    try {
      const ratio = Math.min(1, 352 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * ratio));
      const h = Math.max(1, Math.round(video.videoHeight * ratio));
      canvas ??= new OffscreenCanvas(w, h);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      context ??= canvas.getContext('2d', { alpha: false });
      context.drawImage(video, 0, 0, w, h);
      frame = canvas.transferToImageBitmap();
      if (current !== worker) return;
      current.postMessage({ type: 'frame', frame, time }, [frame]);
      frame = null;
    } catch { stop('Analiza niedostępna. Podgląd i zapis działają niezależnie.'); }
    finally { frame?.close(); }
  }
  function start() {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') {
      display.hidden = false;
      stop('Ten program nie obsługuje lokalnej analizy twarzy.');
      return;
    }
    display.hidden = reset.hidden = false;
    toggle.textContent = 'Wyłącz';
    toggle.setAttribute('aria-pressed', 'true');
    counter.reset();
    paint('Uruchamiam analizę');
    try {
      const current = worker = new Worker(new URL('./face-score-worker.js', import.meta.url));
      initializedAt = performance.now();
      current.onerror = () => { if (current === worker) stop('Nie udało się uruchomić analizy.'); };
      current.onmessage = ({ data }) => {
        if (current !== worker) return;
        if (data.type === 'failure') { stop('Nie udało się uruchomić analizy.'); return; }
        if (data.type === 'ready') { ready = true; return; }
        if (data.type !== 'score') return;
        inFlight = false;
        if (!isLive() || document.visibilityState === 'hidden' || lastStream !== video.srcObject) {
          counter.interrupt(); return;
        }
        counter.sample(data.time, data.scores);
        paint(data.faces > 1 ? 'W kadrze jest więcej niż jedna twarz' : data.faces === 1 && !data.scores ? 'Nie widać wyraźnie oczu' : undefined);
      };
      current.postMessage({ type: 'init' });
      void tick(current);
    } catch { stop('Nie udało się uruchomić analizy.'); }
  }
  toggle.addEventListener('click', () => worker ? stop() : start());
  reset.addEventListener('click', () => { counter.reset(); paint(); });
  window.addEventListener('pagehide', () => stop(), { once: true });
  return { stop };
}
