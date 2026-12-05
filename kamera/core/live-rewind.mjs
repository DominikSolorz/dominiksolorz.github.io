const SECOND = 1000;
const FRAME_LIMIT = 40_000;
const LIMIT = 300;
const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const validRewindFrame = image => typeof image === "string" && image.length <= FRAME_LIMIT && jpeg.test(image);

export function captureRewindFrame(video, canvas) {
  if (!video?.videoWidth || !video.videoHeight || video.readyState < 2) return null;
  try {
    const context=canvas.getContext("2d");
    if (!context) return null;
    // The rich event thumbnail can exceed the rewind channel's 40 kB limit.
    for (const [width, height, quality] of [[320,180,.55],[320,180,.35],[240,135,.4],[160,90,.32]]) {
      const scale=Math.min(1,width/video.videoWidth,height/video.videoHeight);
      const w=Math.max(1,Math.round(video.videoWidth*scale)), h=Math.max(1,Math.round(video.videoHeight*scale));
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      context.drawImage(video,0,0,w,h);
      const data=canvas.toDataURL("image/jpeg",quality);
      if(validRewindFrame(data))return data;
    }
  } catch { /* No camera frame; leave the active recorder undisturbed. */ }
  return null;
}

export function createRewindRing({ limit = LIMIT, now = Date.now } = {}) {
  const capacity = Math.max(1, Math.min(LIMIT, Math.floor(limit) || LIMIT));
  const images = new Map();
  let last = -Infinity;
  function trim(sec) {
    for (const key of images.keys()) if (key <= sec - capacity) images.delete(key);
    while (images.size > capacity) images.delete(images.keys().next().value);
  }
  function clear(){images.clear();last=-Infinity;}
  return {
    clear,
    capture(at, image) {
      if (!Number.isFinite(at) || !validRewindFrame(image)) return false;
      const sec = Math.floor(at / SECOND);
      if (sec < last) clear();
      if (sec === last) return false;
      images.set(sec, image);
      last = sec;
      trim(sec);
      return true;
    },
    read(sec = null) {
      trim(Math.floor(now() / SECOND));
      if (!images.size) return { empty: true };
      const from = images.keys().next().value;
      const to = last;
      if (sec === null) return { from, to };
      return { from, to, ...(Number.isSafeInteger(sec) && images.has(sec) ? { at:sec, image:images.get(sec) } : { missing:true }) };
    }
  };
}

// A read is bound to the peer and time, and cannot authorize a camera command.
export function rewindProof(viewerId, at, now) {
  return JSON.stringify(["hs-rewind-v1", viewerId, at, now]);
}
export function validRewindRequest(at, ts, now = Date.now()) {
  return (at === null || (Number.isSafeInteger(at) && at >= 0)) &&
    Number.isSafeInteger(ts) && Math.abs(now - ts) <= 30_000;
}
