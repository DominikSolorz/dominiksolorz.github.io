import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../kamera/auth.js',import.meta.url),'utf8');
const flow=source.slice(source.indexOf('async function continueWithSession('),source.indexOf('window.__ensureAccountReady'));
async function run({user={id:'verified'},profile={first_name:'A',last_name:'B',address_line:'C',postal_code:'00-001',privacy_accepted_at:'yes',terms_accepted_at:'yes'},security={pin_hash:'hash'},failure=null,signedInUser=null,expectedEmail=""}={}){
 const steps=[];const context={continuing:false,
 requestedGoogleEmail:()=>expectedEmail,saveGoogleChoice:()=>{},accountClient:{auth:{signOut:async()=>{steps.push('signed-out');return {error:null};}}},currentAccountUser:async()=>{if(failure)throw failure;return user;},profileFor:async()=>profile,securityFor:async verifiedUser=>{assert.equal(verifiedUser.id,(signedInUser||user).id);return security;},section:s=>steps.push(s),showLogin:()=>steps.push('login'),message:()=>{},enterPanel:()=>steps.push('existing-PIN-gate'),$:()=>({first_name:{},last_name:{},address_line:{},postal_code:{},phone:{}})};
 vm.runInNewContext(flow,context);await context.continueWithSession(signedInUser);return steps;
}
test('verified existing account goes straight to existing PIN gate without device chooser',async()=>assert.deepEqual(await run(),['existing-PIN-gate']));
test('automatic device selection cannot replace sign in',async()=>assert.deepEqual(await run({user:null}),['login']));
test('freshly signed-in account continues on server-verified response without a redundant session read',async()=>assert.deepEqual(await run({signedInUser:{id:'verified'},failure:Error('transient session read')}),['existing-PIN-gate']));
test('first account still must set its PIN',async()=>assert.deepEqual(await run({security:null}),['pin']));
test('missing profile or consent still requires completion',async()=>assert.deepEqual(await run({profile:null}),['profile']));
test('server verification errors do not open the panel',async()=>assert.rejects(run({failure:Error('server rejected session')}),/server rejected/));

test('selecting a remembered Google account cannot open another account at its PIN gate',async()=>assert.deepEqual(
 await run({user:{id:'verified',email:'other@example.test'},expectedEmail:'chosen@example.test'}),['signed-out','login']));
