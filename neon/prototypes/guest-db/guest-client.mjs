// Guest-only client adapter; never use the legacy owner camera channel for an invitation.
import {guardGuestPeer} from './guest-live.mjs';
const ID=/^[A-Za-z0-9._:@-]{1,200}$/;
const TURN=/^turns?:turn\.cloudflare\.com:(?:80|443|3478|5349)\?transport=(?:udp|tcp)$/;
const STUN=/^stun:stun\.cloudflare\.com:(?:443|3478)$/;
const FREE_TURN=/^(?:turn:[a-z0-9-]+\.turnix\.io:3478|turns:[a-z0-9-]+\.turnix\.io:443)\?transport=(?:udp|tcp)$/;
const FREE_STUN=/^stun:stun\.turnix\.io:3478$/;
const validId=x=>typeof x==='string' && ID.test(x);
const safeCredential=x=>typeof x==='string' && x.length>0 && x.length<=512 && !/\s/.test(x);
function relayConfig(body){
  if(!Number.isInteger(body?.validForSeconds)||body.validForSeconds<60||body.validForSeconds>900||
     !Array.isArray(body.iceServers)||body.iceServers.length>12)throw new Error('Bad relay reply');
  const iceServers=[];
  for(const entry of body.iceServers){
    if(!Array.isArray(entry?.urls)||entry.urls.length>12)throw new Error('Bad relay URLs');
    if(entry.urls.length&&entry.urls.every(v=>typeof v==='string'&&(TURN.test(v)||FREE_TURN.test(v)))&&
       safeCredential(entry.username)&&safeCredential(entry.credential)){
      iceServers.push({urls:[...entry.urls],username:entry.username,credential:entry.credential});
    } else if(entry.urls.length&&entry.urls.every(v=>typeof v==='string'&&(STUN.test(v)||FREE_STUN.test(v)))){
      iceServers.push({urls:[...entry.urls]});
    } else throw new Error('Bad relay URLs or credentials');
  }
  if(!iceServers.some(x=>x.username))throw new Error('Missing relay');
  return iceServers;
}
export async function connectGuestPeer({
  role, grant, sender, peerFactory=(config=>new RTCPeerConnection(config)), fetcher=fetch,
  onClosed, onRelayUnavailable=()=>{}, signal
}){
  if(!['owner','guest'].includes(role)||!validId(grant?.camera)||!validId(grant?.owner)||
     !validId(grant?.recipient)||grant.owner===grant.recipient||
     typeof grant?.id!=='string'||!/^[1-9][0-9]{0,18}$/.test(grant.id)||
     (role==='owner'&&(!sender||sender.isWindowsSender!==true||typeof sender.stream?.getVideoTracks!=='function'))||
     (role==='guest'&&sender!==undefined))throw new TypeError('Invalid guest peer arguments');
  const exact=Object.freeze({id:grant.id,camera:grant.camera,owner:grant.owner,recipient:grant.recipient});
  const payload={serial:exact.id,camera:exact.camera,role,counterparty:role==='owner'?exact.recipient:exact.owner};
  async function request(path,data,abort){
    if(signal?.aborted)throw new Error('Guest connection cancelled');
    const requestSignal=AbortSignal.any([AbortSignal.timeout(7000),...(abort?[abort]:[]),...(signal?[signal]:[])]);
    const response=await fetcher(path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:requestSignal});
    if(!response.ok){
      if(path==='/guest/turn'&&response.status===429){
        const body=await response.json().catch(()=>null);
        if(body?.error==='relay_quota_exceeded')return null;
      }
      throw new Error('Guest connection not authorized');
    }
    return await response.json();
  }
  const getRelay=async()=>{
    const result=await request('/guest/turn',payload);
    if(result===null){
      onRelayUnavailable('free_relay_limit');
      return [{urls:['stun:stun.turnix.io:3478']}];
    }
    return relayConfig(result);
  };
  const iceServers=await getRelay();
  if(signal?.aborted)throw new Error('Guest connection cancelled');
  const peer=peerFactory({iceServers});
  let closed=false;
  let guard;
  const closedByGuard=reason=>{
    closed=true;
    signal?.removeEventListener('abort',cancel);
    onClosed?.(reason);
  };
  const cancel=()=>{
    if(closed)return;
    if(guard)guard.close('cancelled');
    else{try{peer.close();}finally{closedByGuard('cancelled');}}
  };
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();throw new Error('Guest connection cancelled');}
  try{
    if(role==='owner'){
      let media;
      guard=guardGuestPeer({peer,grant:exact,onClosed:closedByGuard,onInitialAccess:x=>{media=x;},
        readAccess:(_g,abort)=>request('/guest/live-grant',{serial:exact.id,camera:exact.camera,recipient:exact.recipient},abort)});
      if(!await guard.ready||closed||signal?.aborted)throw new Error('Guest view is not authorized');
      // Sending the granted tracks must not attach an incoming microphone,
      // recording access, or a control channel for the guest.
      const wanted=[];
      if(media?.video)wanted.push(sender.stream.getVideoTracks().find(x=>x.readyState==='live'));
      if(media?.audio)wanted.push(sender.stream.getAudioTracks?.().find(x=>x.readyState==='live'));
      if(!wanted.length||wanted.some(track=>!track))throw new Error('Windows is not sending the granted media');
      for(const track of wanted)peer.addTransceiver(track,{direction:'sendonly',streams:[sender.stream]});
    }
    return {
      peer,close:cancel,
      // Signalling host must deliver the new offer/answer after calling this.
      async refreshRelay(){
        if(closed)throw new Error('Guest connection closed');
        const next=await getRelay();
        if(closed)throw new Error('Guest connection closed');
        peer.setConfiguration({...peer.getConfiguration(),iceServers:next});
        peer.restartIce();
      }
    };
  }catch(error){cancel();throw error;}
}
