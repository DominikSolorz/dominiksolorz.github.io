// Server-only adapter for Cloudflare Realtime TURN. Never bundle with frontend code.
const API='https://rtc.live.cloudflare.com/v1/turn/keys/';
const KEY_ID=/^[A-Za-z0-9_-]{1,128}$/;
const TURN=/^turns?:turn\.cloudflare\.com:(?:80|443|3478|5349)\?transport=(?:udp|tcp)$/;
const STUN=/^stun:stun\.cloudflare\.com:(?:443|3478)$/;
const MAX_TTL=900;
const MIN_TTL=60;
const cleanString=x=>typeof x==='string' && x.length>0 && x.length<=512 && !/\s/.test(x);
export function createTurnIssuer({keyId,apiToken,fetcher=fetch}){
  if(typeof keyId!=='string'||!KEY_ID.test(keyId)||!cleanString(apiToken)||typeof fetcher!=='function'){
    throw new TypeError('Missing valid server-side TURN configuration');
  }
  return async function issueTurn({seconds}){
    if(!Number.isInteger(seconds)||seconds<MIN_TTL||seconds>MAX_TTL) throw new RangeError('TURN TTL out of bounds');
    const response=await fetcher(API+keyId+'/credentials/generate-ice-servers',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
      headers:{authorization:'Bearer '+apiToken,'content-type':'application/json'},
      body:JSON.stringify({ttl:seconds}),
    });
    if(!response.ok)throw new Error('TURN credential issuance failed');
    const body=await response.json();
    if(!Array.isArray(body?.iceServers)||body.iceServers.length>12)throw new Error('Malformed TURN response');
    const servers=[];
    for(const entry of body.iceServers){
      if(!entry||!Array.isArray(entry.urls)||entry.urls.length>12)continue;
      const urls=entry.urls.filter(x=>typeof x==='string'&&(TURN.test(x)||STUN.test(x)));
      const relay=urls.filter(x=>TURN.test(x));
      const stun=urls.filter(x=>STUN.test(x));
      if(relay.length&&cleanString(entry.username)&&cleanString(entry.credential)&&
         ![entry.username,entry.credential].some(x=>x.includes(apiToken))){
        servers.push({urls:relay,username:entry.username,credential:entry.credential});
      }
      if(stun.length)servers.push({urls:stun});
    }
    if(!servers.some(s=>s.username))throw new Error('No permitted TURN relay in response');
    return servers;
  };
}
