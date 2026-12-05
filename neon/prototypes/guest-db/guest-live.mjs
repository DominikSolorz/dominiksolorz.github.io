// Run on the trusted transmitter. Only give this guard a dedicated guest peer,
// never the recorder, the camera stream, or the owner's peer.
export function guardGuestPeer({peer,grant,readAccess,pollMs=1000,timeoutMs=2000,now=Date.now,onClosed=()=>{},onInitialAccess=()=>{}}){
  if(typeof peer?.close!=='function' || typeof readAccess!=='function' ||
     !Number.isInteger(pollMs)||pollMs<10||pollMs>5000 ||
     !Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>5000 ||
     ![grant?.id,grant?.recipient,grant?.camera].every(x=>typeof x==='string' && x.length>0 && x.length<=200)) {
    throw new TypeError('Expected a dedicated guest peer and server-verified grant identity');
  }
  const exact=Object.freeze({id:grant.id,recipient:grant.recipient,camera:grant.camera});
  let closed=false;
  let polling, expiry, pending, cutoff, media;
  function stop(reason='closed'){
    if(closed)return;
    closed=true;
    clearTimeout(polling);
    clearTimeout(expiry);
    if(pending) pending.abort();
    try {peer.close();} finally {onClosed(reason);}
  }
  async function check(){
    if(closed)return false;
    const controller=new AbortController();
    pending=controller;
    let timer;
    let abort;
    const interrupted=new Promise(resolve=>{
      abort=()=>resolve(null);
      controller.signal.addEventListener('abort',abort,{once:true});
      timer=setTimeout(()=>controller.abort(),timeoutMs);
    });
    try {
      const current=await Promise.race([
        Promise.resolve().then(()=>readAccess(exact,controller.signal)),
        interrupted
      ]);
      if(closed)return false;
      const until=current?.expiresAtMs;
      if(current?.id!==exact.id || current?.recipient!==exact.recipient || current?.camera!==exact.camera ||
         current?.live!==true || !Number.isSafeInteger(until) || until<=now()){
        stop('access_lost');
        return false;
      }
      // Never let an existing peer outlive the deadline first approved for it.
      const selected={video:current.video===true,audio:current.audio===true};
      if(media&&(media.video!==selected.video||media.audio!==selected.audio)){
        stop('permissions_changed');
        return false;
      }
      if(!media){media=selected;onInitialAccess(Object.freeze({...media}));}
      cutoff=Math.min(cutoff??until,until);
      clearTimeout(expiry);
      const scheduleExpiry=()=>{
        if(closed)return;
        const remaining=cutoff-now();
        if(remaining<=0){stop('expired');return;}
        expiry=setTimeout(scheduleExpiry,Math.min(remaining,2147483647));
      };
      scheduleExpiry();
      if(closed)return false;
      polling=setTimeout(()=>{void check();},pollMs);
      return true;
    } catch {
      if(!closed)stop('access_check_failed');
      return false;
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener('abort',abort);
      if(pending===controller)pending=null;
    }
  }
  return {ready:check(),close:stop};
}
