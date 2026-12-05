// Server-only TURN alternative. Configure only a project on the free, hard-capped plan.
const API='https://turnix.io/api/v1/credentials/ice';
const TURN=/^(?:turn:[a-z0-9-]+\.turnix\.io:3478|turns:[a-z0-9-]+\.turnix\.io:443)\?transport=(?:udp|tcp)$/;
const STUN=/^stun:stun\.turnix\.io:3478$/;
const credential=x=>typeof x==='string'&&x.length>0&&x.length<=512&&!/\s/.test(x);
export class RelayQuotaExceeded extends Error {
  constructor(){super('Free relay allowance exhausted');this.name='RelayQuotaExceeded';}
}
export function createFreeTurnixIssuer({apiToken,fetcher=fetch}){
  if(!credential(apiToken)||typeof fetcher!=='function')throw new TypeError('Missing server-side Turnix configuration');
  return async ({seconds})=>{
    if(!Number.isInteger(seconds)||seconds<60||seconds>900)throw new RangeError('Turnix TTL out of bounds');
    const response=await fetcher(API,{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
      headers:{authorization:'Bearer '+apiToken,'content-type':'application/json'},
      // No owner/guest identifier or source IP header is sent to the issuer.
      body:JSON.stringify({ttl:seconds}),
    });
    if(response.status===429){
      const error=await response.json().catch(()=>null);
      if(error?.error==='Usage limit exceeded')throw new RelayQuotaExceeded();
    }
    if(!response.ok)throw new Error('Free relay credentials unavailable');
    const body=await response.json();
    if(!Array.isArray(body?.iceServers)||body.iceServers.length>12)throw new Error('Malformed relay response');
    const result=[];
    for(const entry of body.iceServers){
      if(!Array.isArray(entry?.urls)||entry.urls.length>12)continue;
      const relay=entry.urls.filter(x=>typeof x==='string'&&TURN.test(x));
      const stun=entry.urls.filter(x=>typeof x==='string'&&STUN.test(x));
      if(relay.length&&credential(entry.username)&&credential(entry.credential)&&
         ![entry.username,entry.credential].some(x=>x.includes(apiToken))){
        result.push({urls:relay,username:entry.username,credential:entry.credential});
      }
      if(stun.length) result.push({urls:stun});
    }
    if(!result.some(server=>server.username))throw new Error('No approved free relay returned');
    return result;
  };
}
