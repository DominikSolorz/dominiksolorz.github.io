// Node handler for the opt-in Vercel preview. Never enabled in production.
import {Readable} from 'node:stream';
import {neon} from '@neondatabase/serverless';
import {createGuestGateway} from './guest-gateway.mjs';
let gateway;
const table='hs_guest_private';
const limits=Object.freeze({issue:6,accept:12,turn:12});
function gatewayFromEnv(env){
  if(env.VERCEL_ENV!=='preview'||env.HOME_SECURITY_GUEST_PREVIEW!=='1')return null;
  if(!env.VERCEL_URL||!env.HOME_SECURITY_GUEST_STAGING_DB||!env.HOME_SECURITY_GUEST_STAGING_DATA_API||
     !env.HOME_SECURITY_GUEST_PANEL_ORIGINS||!env.HOME_SECURITY_GUEST_CODE_KEY_HEX||!env.TURNIX_API_TOKEN||
     !/^[0-9a-f]{64}$/i.test(env.HOME_SECURITY_GUEST_CODE_KEY_HEX))return null;
  const db=new URL(env.HOME_SECURITY_GUEST_STAGING_DB);
  const api=new URL(env.HOME_SECURITY_GUEST_STAGING_DATA_API);
  // No fallback to DATABASE_URL. Require the scoped runtime role and same
  // staging database name; connection strings are never logged or returned.
  if(!['postgresql:','postgres:'].includes(db.protocol)||db.username!=='hs_guest_runtime'||
     !/^\/hs_guest_preview$/.test(db.pathname)||!/^\/hs_guest_preview\/rest\/v1\/?$/.test(api.pathname))return null;
  const sql=neon(env.HOME_SECURITY_GUEST_STAGING_DB,{fullResults:true});
  const query=(statement,params=[])=>sql.query(statement,params,{fullResults:true,fetchOptions:{signal:AbortSignal.timeout(6000)}});
  return createGuestGateway({
    serviceOrigin:'https://'+env.VERCEL_URL,
    panelOrigins:env.HOME_SECURITY_GUEST_PANEL_ORIGINS.split(',').map(x=>x.trim()).filter(Boolean),
    neonDataApiUrl:env.HOME_SECURITY_GUEST_STAGING_DATA_API,
    query,
    ownsCamera:async(owner,camera)=>(await query(`select exists(select 1 from ${table}.camera_owner
      where owner_id=$1 and camera_id=$2 and enabled) as allowed`,[owner,camera])).rows[0]?.allowed===true,
    allowAttempt:async(action,actor)=>{
      if(!Object.hasOwn(limits,action))return false;
      const r=await query(`insert into ${table}.request_limit (scope,actor_id,bucket,used)
        values ($1,$2,date_trunc('minute',statement_timestamp()),1)
        on conflict (scope,actor_id,bucket) do update set used=${table}.request_limit.used+1
        where ${table}.request_limit.used<$3 returning used`,[action,actor,limits[action]]);
      return r.rows.length===1;
    },
    manualKey:Buffer.from(env.HOME_SECURITY_GUEST_CODE_KEY_HEX,'hex'),
    turnixApiToken:env.TURNIX_API_TOKEN,
  });
}
function unavailable(res,status=503){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  return res.end('{"error":"unavailable"}');
}
export default async function handle(req,res){
  try{
    gateway??=gatewayFromEnv(process.env);
    if(!gateway)return unavailable(res);
    const origin='https://'+process.env.VERCEL_URL;
    const url=new URL(req.url,origin);
    if(url.origin!==origin)return unavailable(res,404);
    const method=req.method||'GET';
    const request=new Request(url,{method,headers:req.headers,
      ...(method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
    const response=await gateway(request);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch{return unavailable(res);}
}
