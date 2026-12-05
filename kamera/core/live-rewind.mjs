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

// Volatile recordings are indexed in a separate database on the sender.
// Initiating this store does not open it on a receiver or touch the DVR files.
export function createLocalRewindStore({idb = globalThis.indexedDB, range = globalThis.IDBKeyRange, now = Date.now} = {}) {
  let opening;
  function open() {
    opening ??= new Promise((resolve, reject) => {
      if (!idb || !range) return reject(new Error("Local preview storage unavailable"));
      const request=idb.open("hs-live-rewind-v1", 1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore("frames",{keyPath:["session","sec"]}).createIndex("capturedAt","capturedAt");
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    }).catch(error=>{opening=undefined;throw error;});
    return opening;
  }
  async function transaction(mode, action) {
    const db=await open();
    return new Promise((resolve,reject) => {
      const tx=db.transaction("frames",mode);
      let result;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error ?? new Error("Preview storage operation aborted"));
      const request=action(tx.objectStore("frames"));
      if(request)request.onsuccess=()=>{result=request.result;};
    });
  }
  return {
    put(session,sec,image){return transaction("readwrite",s=>s.put({session,sec,image,capturedAt:now()}));},
    async get(session,sec){return (await transaction("readonly",s=>s.get([session,sec])))?.image;},
    deleteSession(session){return transaction("readwrite",s=>s.delete(range.bound([session,0],[session,Number.MAX_SAFE_INTEGER])));},
    // Clean up any crash leftovers without touching an active session: its
    // sender owns the only camera task before starting a new session.
    clearAbandoned(){return transaction("readwrite",s=>s.clear());},
  };
}

export function createRewindSession({store, now = Date.now, newId = () => crypto.randomUUID()} = {}) {
  let active=null, work=Promise.resolve(), saving=false;
  const enqueue=task=>{work=work.then(task,task).catch(()=>{});return work;};
  function clear(){
    const previous=active;
    active=null;
    if(previous)enqueue(()=>store.deleteSession(previous.id));
  }
  return {
    clear,
    clearAbandoned(){return enqueue(()=>store.clearAbandoned());},
    begin(since){
      if(!Number.isSafeInteger(since)||since<=0){clear();return;}
      if(active?.since===since)return;
      clear();
      active={id:newId(),since,from:null,to:null,limited:false,retryAt:0};
    },
    capture(at,image){
      const session=active;
      const sec=Math.floor(at / SECOND);
      if(!session||saving||at<session.since||!Number.isSafeInteger(sec)||
         (session.to!==null&&sec<=session.to)||now()<session.retryAt||!validRewindFrame(image))return false;
      saving=true;
      enqueue(async()=>{
        try{
          if(active!==session)return;
          await store.put(session.id,sec,image);
          session.from??=sec;
          session.to=sec;
          session.limited=false;
        }catch{
          session.limited=true;
          session.retryAt=now()+15_000;
        }finally{saving=false;}
      });
      return true;
    },
    async read(sec = null){
      const session=active;
      if(!session)return {empty:true};
      if(session.from===null)await work;
      if(active!==session)return {empty:true};
      if(session.from===null)return {empty:true,...(session.limited?{limited:true}:{})};
      const meta={from:session.from,to:session.to,...(session.limited?{limited:true}:{})};
      if(sec===null)return meta;
      if(!Number.isSafeInteger(sec)||sec<meta.from||sec>meta.to)return {...meta,missing:true};
      let image;
      try{image=await store.get(session.id,sec);}
      catch{return active===session?{...meta,limited:true,missing:true}:{empty:true};}
      if(active!==session)return {empty:true};
      return validRewindFrame(image)?{...meta,at:sec,image}:{...meta,missing:true};
    }
  };
}
