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
  const mode = document.createElement('select');
  mode.setAttribute('aria-label', 'Widok analizy twarzy');
  for (const [value,name] of [['image','Obraz i liczniki'],['overlay','Obraz z siatką'],['mesh','Tylko siatka']]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = name;
    mode.append(option);
  }
  mode.hidden = true;
  const meshCanvas = document.createElement('canvas');
  meshCanvas.className = 'face-local-mesh';
  meshCanvas.setAttribute('aria-hidden', 'true');
  meshCanvas.hidden = true;
  panel.append(label, toggle, mode, display, reset);
  root.append(meshCanvas, panel);

  const counter = createFaceCounter();
  let worker = null, timer = null, ready = false, inFlight = false, lastVideoTime = -1;
  let initializedAt = 0, flightAt = 0;
  let lastStream = null;
  let canvas = null, context = null;
  let guides = null;

  function paint(status) {
    const { visible, blinks, mouthOpens, mouth, eyes } = counter.snapshot();
    const message = status ?? (visible ? [eyes === 'closed' ? 'Oczy zamknięte' : 'Oczy otwarte', mouth === 'open' ? 'usta otwarte' : 'usta zamknięte'].join(' · ') : 'Nie widać jednej twarzy');
    display.textContent = `${message} · Mrugnięcia: ${blinks} · Otwarcia ust: ${mouthOpens}`;
  }
  function drawMesh(points) {
    const draw = Boolean(worker && ready && isLive() && document.visibilityState !== 'hidden' && mode.value !== 'image');
    meshCanvas.hidden = !draw;
    if (!draw) return;
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (meshCanvas.width !== cw || meshCanvas.height !== ch) { meshCanvas.width = cw; meshCanvas.height = ch; }
    const g = meshCanvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0,0,w,h);
    if (mode.value === 'mesh') { g.fillStyle = '#09111b'; g.fillRect(0,0,w,h); }
    if (!points?.length || !guides || !video.videoWidth || !video.videoHeight) return;
    const style = getComputedStyle(video);
    const vw = video.clientWidth || w, vh = video.clientHeight || h;
    const ratios = [vw/video.videoWidth, vh/video.videoHeight];
    const scale = style.objectFit === 'cover' ? Math.max(...ratios) : Math.min(...ratios);
    const dw = video.videoWidth*scale, dh = video.videoHeight*scale;
    const x0 = video.offsetLeft + (vw-dw)/2, y0 = video.offsetTop + (vh-dh)/2;
    g.save();
    if (style.transform && style.transform !== 'none') {
      const t = new DOMMatrixReadOnly(style.transform);
      const [ox,oy] = style.transformOrigin.split(' ').map(parseFloat);
      const cx = video.offsetLeft+(ox||0), cy = video.offsetTop+(oy||0);
      g.translate(cx,cy); g.transform(t.a,t.b,t.c,t.d,t.e,t.f); g.translate(-cx,-cy);
    }
    function stroke(edges, color, size) {
      if (!edges?.length) return;
      g.beginPath();
      for (let i=0;i<edges.length;i+=2) {
        const a=edges[i]*2, b=edges[i+1]*2;
        if (![points[a],points[a+1],points[b],points[b+1]].every(Number.isFinite)) continue;
        g.moveTo(x0+points[a]*dw,y0+points[a+1]*dh);
        g.lineTo(x0+points[b]*dw,y0+points[b+1]*dh);
      }
      g.strokeStyle = color; g.lineWidth = size; g.stroke();
    }
    stroke(guides.mesh,'rgba(125,215,252,.42)',.65);
    stroke(guides.accents,'rgba(105,245,210,.94)',1.3);
    g.restore();
  }
  function stop(message) {
    worker?.terminate();
    worker = null;
    guides = null;
    mode.hidden = meshCanvas.hidden = true;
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
    timer = setTimeout(() => { void tick(current); }, 40);
    if (!ready && performance.now() - initializedAt > 15000 || inFlight && performance.now() - flightAt > 2000) {
      stop('Analiza nie odpowiedziała. Podgląd i zapis działają niezależnie.');
      return;
    }
    const stream = video.srcObject;
    if (!isLive() || document.visibilityState === 'hidden' || !stream?.active || video.readyState < 2) {
      counter.interrupt();
      meshCanvas.hidden = true;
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
      const ratio = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * ratio));
      const h = Math.max(1, Math.round(video.videoHeight * ratio));
      canvas ??= new OffscreenCanvas(w, h);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      context ??= canvas.getContext('2d', { alpha: false });
      context.drawImage(video, 0, 0, w, h);
      frame = canvas.transferToImageBitmap();
      if (current !== worker) return;
      current.postMessage({ type: 'frame', frame, time, needMesh: mode.value !== 'image' }, [frame]);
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
    display.hidden = reset.hidden = mode.hidden = false;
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
        if (data.type === 'ready') { guides = data.guides; ready = true; return; }
        if (data.type !== 'score') return;
        inFlight = false;
        if (!isLive() || document.visibilityState === 'hidden' || lastStream !== video.srcObject) {
          counter.interrupt(); meshCanvas.hidden = true; return;
        }
        counter.sample(data.time, data.scores);
        drawMesh(data.mesh);
        paint(data.faces > 1 ? 'W kadrze jest więcej niż jedna twarz' : data.faces === 1 && !data.scores ? 'Nie widać wyraźnie oczu' : undefined);
      };
      current.postMessage({ type: 'init' });
      void tick(current);
    } catch { stop('Nie udało się uruchomić analizy.'); }
  }
  toggle.addEventListener('click', () => worker ? stop() : start());
  mode.addEventListener('change', () => drawMesh(null));
  reset.addEventListener('click', () => { counter.reset(); paint(); });
  window.addEventListener('pagehide', () => stop(), { once: true });
  return { stop };
}
