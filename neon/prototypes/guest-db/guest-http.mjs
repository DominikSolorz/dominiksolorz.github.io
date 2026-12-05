// Server-only Fetch handler. All dependencies must come from the trusted host server.
import {createHmac,randomInt} from 'node:crypto';
import {RelayQuotaExceeded} from './turn-turnix.mjs';
import {issueGuestQr,guestQrDigest} from '../guest-qr.mjs';
const ID=/^[A-Za-z0-9._:@-]{1,200}$/;
const CODE=/^([1-9][0-9]{0,18})[ -]([0-9]{8})$/;
const MAX_SERIAL=9223372036854775807n;
const CAPS=new Set(['live','audio','archive','settings.preview_zoom','settings.preview_quality']);
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer'};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const fail=(status)=>reply(status,{error:({400:'invalid_request',401:'sign_in_required',403:'not_allowed',404:'not_found',405:'method_not_allowed',413:'request_too_large',415:'json_required',429:'too_many_attempts',503:'unavailable'})[status]});
const validId=x=>typeof x==='string' && ID.test(x);
const serial=x=>typeof x==='string' && /^[1-9][0-9]{0,18}$/.test(x) && BigInt(x)<=MAX_SERIAL;
const text=x=>typeof x==='string' && x.length>0 && x.length<=80;
const post=new Set(['/guest/issue','/guest/accept','/guest/revoke','/guest/permissions','/guest/live-grant','/guest/turn']);

async function boundedBody(request){
  const reader=request.body?.getReader();
  if(!reader) return {status:400};
  let length=0;
  const chunks=[];
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      length+=value.byteLength;
      if(length>4096){void reader.cancel().catch(()=>{});return {status:413};}
      chunks.push(Buffer.from(value));
    }
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    return data && typeof data==='object' && !Array.isArray(data) ? {data} : {status:400};
  } catch { return {status:400}; }
  finally { reader.releaseLock(); }
}

export function createGuestHandler({origin,query,auth,ownsCamera,allowAttempt,manualKey,issueTurn}){
  if (new URL(origin).origin!==origin || !origin.startsWith('https://') ||
      [query,auth,ownsCamera,allowAttempt].some(x=>typeof x!=='function') ||
      !Buffer.isBuffer(manualKey) || manualKey.length<32) throw new TypeError('Invalid guest service configuration');
  const hashCode=x=>createHmac('sha256',manualKey).update('hs-guest-manual:v1:').update(x).digest('hex');
  return async request=>{
    const url=new URL(request.url);
    if(url.origin!==origin || !post.has(url.pathname) || url.search) return fail(404);
    if(request.method!=='POST') return fail(405);
    if(request.headers.get('origin')!==origin) return fail(403);
    if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json') return fail(415);
    try {
      const session=await auth(request);
      if(!validId(session?.id)) return fail(401);
      const id=session.id;
      const body=await boundedBody(request);
      if(body.status) return fail(body.status);
      const d=body.data;
      if(url.pathname==='/guest/issue'){
        const start=d.startInMinutes===undefined?0:d.startInMinutes;
        if(!validId(d.camera) || !validId(d.recipient) || d.recipient===id ||
           !Array.isArray(d.capabilities) || !d.capabilities.length || d.capabilities.length>CAPS.size ||
           new Set(d.capabilities).size!==d.capabilities.length || d.capabilities.some(x=>!CAPS.has(x)) ||
           !Number.isInteger(d.minutes) || d.minutes<15 || d.minutes>43200 || !Number.isInteger(start) || start<0 || start>43200) return fail(400);
        if(!await allowAttempt('issue',id)) return fail(429);
        if(!await ownsCamera(id,d.camera,request)) return fail(403);
        let manualCode, invitationId, accessWindow;
        const {token,expiresAt}=await issueGuestQr({
          nextSerial:async()=> (await query("select nextval('hs_guest_private.invitation_serial')::text as serial",[])).rows[0].serial,
          reserve:async ({serial,tokenDigest,expiresAt})=>{
            invitationId=serial;
            manualCode=serial+' '+String(randomInt(100_000_000)).padStart(8,'0');
            const r=await query(`insert into hs_guest_private.invitation
               (serial,qr_digest,manual_digest,owner_id,recipient_id,camera_id,expires_at,access_from,access_until,capabilities)
               values ($1,$2,$3,$4,$5,$6,$7,$7::timestamptz+make_interval(mins=>$10::int-15),$7::timestamptz+make_interval(mins=>$10::int+$8::int-15),$9::text[]) returning access_from,access_until`,
               [serial,tokenDigest,hashCode(manualCode),id,d.recipient,d.camera,expiresAt,d.minutes,d.capabilities,start]);
            accessWindow=r.rows[0];
            return r.rows.length===1;
          },
        });
        return reply(201,{invitationId,token,manualCode,expiresAt,...accessWindow});
      }
      if(url.pathname==='/guest/accept'){
        if(!await allowAttempt('accept',id)) return fail(429);
        if(!text(d.terms)||!text(d.privacy)||!text(d.notice)) return fail(400);
        let digest;
        if(d.method==='qr') digest=guestQrDigest(d.code)?.digest;
        if(d.method==='manual' && typeof d.code==='string' && d.code.length<=28){
          const m=CODE.exec(d.code);
          if(m && serial(m[1])) digest=hashCode(m[1]+' '+m[2]);
        }
        if(!digest) return fail(400);
        const {rows}=await query('select * from hs_guest_private.accept_invitation($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [id,d.method,digest,d.terms,d.privacy,d.notice,d.termsAccepted===true,d.privacyAcknowledged===true,d.noticeAcknowledged===true]);
        return rows.length ? reply(200,rows[0]) : fail(404);
      }
      if(url.pathname==='/guest/revoke'){
        if(!serial(d.serial)) return fail(400);
        const {rows}=await query('select hs_guest_private.revoke_invitation($1,$2) as revoked',[id,d.serial]);
        return rows[0]?.revoked ? reply(200,{revoked:true}) : fail(404);
      }
      if(url.pathname==='/guest/turn'){
        if(!serial(d.serial)||!validId(d.camera)||!validId(d.counterparty)||
           !['owner','guest'].includes(d.role))return fail(400);
        if(!await allowAttempt('turn',id))return fail(429);
        const owner=d.role==='owner'?id:d.counterparty;
        const guest=d.role==='guest'?id:d.counterparty;
        const {rows}=await query('select * from hs_guest_private.live_grant($1,$2,$3,$4)',
          [owner,guest,d.camera,d.serial]);
        if(!rows.length)return fail(404);
        const seconds=Math.min(900,Math.floor((Number(rows[0].expires)-Date.now())/1000)-5);
        if(!Number.isInteger(seconds)||seconds<60)return fail(404);
        if(typeof issueTurn!=='function')return fail(503);
        try {
          return reply(200,{iceServers:await issueTurn({seconds}),validForSeconds:seconds});
        } catch(error) {
          if(error instanceof RelayQuotaExceeded)return reply(429,{error:'relay_quota_exceeded'});
          throw error;
        }
      }
      if(url.pathname==='/guest/live-grant'){
        if(!serial(d.serial) || !validId(d.recipient) || !validId(d.camera)) return fail(400);
        const {rows}=await query('select * from hs_guest_private.live_grant($1,$2,$3,$4)',
          [id,d.recipient,d.camera,d.serial]);
        if(!rows.length) return fail(404);
        const {expires,...scope}=rows[0];
        const expiresAtMs=Number(expires);
        if(!Number.isSafeInteger(expiresAtMs)) return fail(503);
        return reply(200,{...scope,expiresAtMs});
      }
      if(!validId(d.camera)) return fail(400);
      const {rows}=await query('select capability from hs_guest_private.camera_permissions($1,$2)',[id,d.camera]);
      return rows.length ? reply(200,{capabilities:rows.map(x=>x.capability)}) : fail(404);
    } catch { return fail(503); }
  };
}
