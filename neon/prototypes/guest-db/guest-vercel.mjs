// Node handler; each environment requires a separately scoped configuration.
import {Readable} from 'node:stream';
import {neon} from '@neondatabase/serverless';
import {createGuestGateway,neonCameraOwnershipResolver} from './guest-gateway.mjs';
import {guestRuntimeConfig} from './guest-deployment-config.mjs';
let gateway;
const table='hs_guest_private';
const limits=Object.freeze({issue:6,accept:12,turn:12});
function gatewayFromConfig(config){
  const sql=neon(config.dbUrl,{fullResults:true});
  const query=(statement,params=[])=>sql.query(statement,params,{fullResults:true,fetchOptions:{signal:AbortSignal.timeout(6000)}});
  return createGuestGateway({
    serviceOrigin:config.origin,
    panelOrigins:config.origins,
    neonDataApiUrl:config.identityUrl,
    query,
    ownsCamera:config.mode==='production'?neonCameraOwnershipResolver({dataApiUrl:config.identityUrl}):async(owner,camera)=>(await query(`select exists(select 1 from ${table}.camera_owner
      where owner_id=$1 and camera_id=$2 and enabled) as allowed`,[owner,camera])).rows[0]?.allowed===true,
    allowAttempt:async(action,actor)=>{
      if(!Object.hasOwn(limits,action))return false;
      const r=await query(`insert into ${table}.request_limit (scope,actor_id,bucket,used)
        values ($1,$2,date_trunc('minute',statement_timestamp()),1)
        on conflict (scope,actor_id,bucket) do update set used=${table}.request_limit.used+1
        where ${table}.request_limit.used<$3 returning used`,[action,actor,limits[action]]);
      return r.rows.length===1;
    },
    manualKey:Buffer.from(config.codeKey,'hex'),
    turnixApiToken:config.token,
  });
}
function unavailable(res,status=503){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  return res.end('{"error":"unavailable"}');
}
export default async function handle(req,res){
  try{
    const config=guestRuntimeConfig(process.env);
    if(!config)return unavailable(res);
    gateway??=gatewayFromConfig(config);
    const origin=config.origin;
    if(req.headers.host!==new URL(origin).host)return unavailable(res,404);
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
