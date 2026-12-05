// Configuration boundary shared by the Vercel build and the route handlers.
const neonHost=/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.(?:tech|build)$/i;
const identityPath=/^\/[A-Za-z_][A-Za-z0-9_]*\/rest\/v1\/?$/;
const secret=x=>typeof x==='string'&&x.length>0&&x.length<=512&&!/\s/.test(x);
function httpsOrigin(value){
  const u=new URL(value);
  return u.protocol==='https:'&&u.origin===value&&!u.port?u.origin:null;
}
export function guestDeploymentMode(env){
  if(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='guest-invite-redemption')return 'preview';
  if(env.VERCEL_ENV==='production'&&env.VERCEL_GIT_COMMIT_REF==='main'&&env.HOME_SECURITY_GUEST_PRODUCTION==='1')return 'production';
  return null;
}
export function guestRuntimeConfig(env){
  const mode=guestDeploymentMode(env);
  if(!mode||mode==='preview'&&env.HOME_SECURITY_GUEST_PREVIEW!=='1')return null;
  const production=mode==='production';
  const suffix=production?'PRODUCTION':'STAGING';
  const account=production?'hs_guest_production_runtime':'hs_guest_runtime';
  const dbName=production?'hs_guest_production':'hs_guest_preview';
  const token=production?env.TURNIX_API_TOKEN_PRODUCTION:env.TURNIX_API_TOKEN;
  const codeKey=production?env.HOME_SECURITY_GUEST_PRODUCTION_CODE_KEY_HEX:env.HOME_SECURITY_GUEST_CODE_KEY_HEX;
  if(!secret(token)||typeof codeKey!=='string'||!/^[0-9a-f]{64}$/i.test(codeKey))return null;
  try {
    const db=new URL(env['HOME_SECURITY_GUEST_'+suffix+'_DB']);
    const api=new URL(env['HOME_SECURITY_GUEST_'+suffix+'_DATA_API']);
    const origin=httpsOrigin(production?env.HOME_SECURITY_GUEST_PRODUCTION_SERVICE_ORIGIN:'https://'+(env.VERCEL_URL||''));
    const origins=(env[production?'HOME_SECURITY_GUEST_PRODUCTION_PANEL_ORIGINS':'HOME_SECURITY_GUEST_PANEL_ORIGINS']||'')
      .split(',').map(x=>x.trim()).filter(Boolean).map(httpsOrigin);
    if(!origin||!origins.length||origins.some(x=>!x))return null;
    if(!['postgresql:','postgres:'].includes(db.protocol)||!neonHost.test(db.hostname)||
       db.username!==account||!db.password||db.pathname!=='/'+dbName)return null;
    if(api.protocol!=='https:'||api.port||api.username||api.password||api.search||api.hash||
       !neonHost.test(api.hostname)||!identityPath.test(api.pathname))return null;
    if(!production&&!/^\/hs_guest_preview\/rest\/v1\/?$/.test(api.pathname))return null;
    if(production&&/^\/hs_guest_preview\/rest\/v1\/?$/.test(api.pathname))return null;
    return {mode,dbUrl:db.href,identityUrl:api.href,origin,origins:[...new Set(origins)],token,codeKey};
  } catch {return null;}
}
