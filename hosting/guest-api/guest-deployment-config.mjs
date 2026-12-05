// Configuration boundary shared by the Vercel build and the route handlers.
const neonHost=/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.(?:tech|build)$/i;
const identityPath=/^\/[A-Za-z_][A-Za-z0-9_]*\/rest\/v1\/?$/;
const secret=x=>typeof x==='string'&&x.length>0&&x.length<=512&&!/\s/.test(x);
function httpsOrigin(value){
  const u=new URL(value);
  return u.protocol==='https:'&&u.origin===value&&!u.port?u.origin:null;
}
export function guestDeploymentMode(env){
  if(env.VERCEL_ENV==='production'&&env.VERCEL_GIT_COMMIT_REF==='main'&&env.HOME_SECURITY_GUEST_PRODUCTION==='1')return 'production';
  return null;
}
export function guestRuntimeConfig(env){
  const mode=guestDeploymentMode(env);
  if(mode!=='production')return null;
  const token=env.TURNIX_API_TOKEN_PRODUCTION;
  const codeKey=env.HOME_SECURITY_GUEST_PRODUCTION_CODE_KEY_HEX;
  if(!secret(token)||typeof codeKey!=='string'||!/^[0-9a-f]{64}$/i.test(codeKey))return null;
  try {
    const db=new URL(env.HOME_SECURITY_GUEST_PRODUCTION_DB);
    const api=new URL(env.HOME_SECURITY_GUEST_PRODUCTION_DATA_API);
    const origin=httpsOrigin(env.HOME_SECURITY_GUEST_PRODUCTION_SERVICE_ORIGIN);
    const origins=(env.HOME_SECURITY_GUEST_PRODUCTION_PANEL_ORIGINS||'')
      .split(',').map(x=>x.trim()).filter(Boolean).map(httpsOrigin);
    if(!origin||!origins.length||origins.some(x=>!x))return null;
    if(!['postgresql:','postgres:'].includes(db.protocol)||!neonHost.test(db.hostname)||
       db.username!=='hs_guest_production_runtime'||!db.password||db.pathname!=='/hs_guest_production')return null;
    if(api.protocol!=='https:'||api.port||api.username||api.password||api.search||api.hash||
       !neonHost.test(api.hostname)||!identityPath.test(api.pathname))return null;
    if(!/^\/homesecurity\/rest\/v1\/?$/.test(api.pathname))return null;
    return {mode,dbUrl:db.href,identityUrl:api.href,origin,origins:[...new Set(origins)],token,codeKey};
  } catch {return null;}
}
