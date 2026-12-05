// Hosting boundary for /guest/*; no secrets are exported to the browser.
import {createGuestHandler} from './guest-http.mjs';
import {createFreeTurnixIssuer} from './turn-turnix.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NEON_HOST=/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.(?:tech|build)$/i;
const JWT=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const VALID_PATH=/^\/guest\/(issue|accept|revoke|permissions|live-grant|turn)$/;
const header=(status,extra={})=>new Response(null,{status,headers:{'cache-control':'no-store','referrer-policy':'no-referrer',...extra}});
function identityEndpoint(dataApiUrl,route){
  const u=new URL(dataApiUrl);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||!NEON_HOST.test(u.hostname)||
     !/^\/[A-Za-z_][A-Za-z0-9_]*\/rest\/v1\/?$/.test(u.pathname))throw new TypeError('Expected fixed Neon Data API URL');
  u.pathname=u.pathname.replace(/\/$/,'')+'/'+route;
  return u;
}
export function neonCameraOwnershipResolver({dataApiUrl,fetcher=fetch}){
  const cameras=identityEndpoint(dataApiUrl,'user_cameras');
  return async (owner,camera,request)=>{
    const token=request?.headers.get('authorization');
    if(!UUID.test(owner)||!UUID.test(camera)||!token||token.length>8192||!JWT.test(token))return false;
    const url=new URL(cameras);
    url.search=new URLSearchParams({select:'id,owner_id',id:'eq.'+camera,owner_id:'eq.'+owner,enabled:'eq.true',limit:'2'}).toString();
    const res=await fetcher(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
      headers:{authorization:token,accept:'application/json','accept-profile':'hs_api'}});
    if(res.status===401||res.status===403)return false;
    if(!res.ok)throw new Error('Neon camera ownership service unavailable');
    const data=await res.json();
    return Array.isArray(data)&&data.length===1&&data[0]?.id===camera&&data[0]?.owner_id===owner;
  };
}
export function neonAccountResolver({dataApiUrl,fetcher=fetch}){
  const u=identityEndpoint(dataApiUrl,'rpc/account_id');
  return async request=>{
    const token=request.headers.get('authorization');
    if(!token||token.length>8192||!JWT.test(token))return null;
    const r=await fetcher(u.href,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
      headers:{authorization:token,'content-type':'application/json','content-profile':'hs_api'},body:'{}'});
    if(r.status===401||r.status===403)return null;
    if(!r.ok)throw new Error('Neon identity service unavailable');
    const id=await r.json();
    return typeof id==='string'&&UUID.test(id)?{id}:null;
  };
}
export function createGuestGateway({serviceOrigin,panelOrigins,neonDataApiUrl,query,ownsCamera,allowAttempt,
  turnixApiToken,manualKey,fetcher=fetch}){
  const validOrigin=x=>{
    const parsed=new URL(x);
    return parsed.protocol==='https:'&&parsed.origin===x;
  };
  if(!validOrigin(serviceOrigin)||!Array.isArray(panelOrigins)||!panelOrigins.length||!panelOrigins.every(validOrigin))
    throw new TypeError('Expected explicit HTTPS origins');
  const handlers=new Map();
  const auth=neonAccountResolver({dataApiUrl:neonDataApiUrl,fetcher});
  const issueTurn=createFreeTurnixIssuer({apiToken:turnixApiToken,fetcher});
  for(const origin of new Set(panelOrigins)){
    handlers.set(origin,createGuestHandler({origin,query,auth,ownsCamera,allowAttempt,manualKey,issueTurn}));
  }
  return async request=>{
    const url=new URL(request.url);
    const origin=request.headers.get('origin');
    const handler=handlers.get(origin);
    if(url.origin!==serviceOrigin||!VALID_PATH.test(url.pathname)||url.search||url.hash)return header(404);
    if(!handler)return header(403);
    const cors={'access-control-allow-origin':origin,vary:'Origin'};
    if(request.method==='OPTIONS'){
      const requested=(request.headers.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
      if(request.headers.get('access-control-request-method')!=='POST'||
         requested.some(x=>x!=='authorization'&&x!=='content-type'))return header(403);
      return header(204,{...cors,'access-control-allow-methods':'POST','access-control-allow-headers':'Authorization, Content-Type'});
    }
    if(request.method!=='POST')return header(405,{...cors,allow:'POST, OPTIONS'});
    const declared=request.headers.get('content-length');
    if(declared&&(!/^\d+$/.test(declared)||Number(declared)>4096))return header(413,cors);
    const inner=new Request(origin+url.pathname,{method:'POST',headers:{
       origin,authorization:request.headers.get('authorization')||'','content-type':request.headers.get('content-type')||'',
    },...(request.body?{body:request.body,duplex:'half'}:{})});
    const result=await handler(inner);
    const headers=new Headers(result.headers);
    for(const [k,v] of Object.entries(cors))headers.set(k,v);
    return new Response(result.body,{status:result.status,headers});
  };
}
