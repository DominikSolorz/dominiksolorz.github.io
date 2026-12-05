const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:"reduce"});const errors=[];page.on('pageerror',e=>errors.push(e.message));const panel=fs.readFileSync('kamera/panel.html','utf8');const styles=panel.match(/<template id="panelStyles">([\s\S]*?)<\/template>/)[1];let body=panel.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='desktop.invalid')return route.abort();const name=u.pathname.slice(1);if(name){const file=path.resolve('kamera',name);return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});}return route.fulfill({contentType:'text/html',body:`<!doctype html><html class="desktopMode" lang="pl" data-client-runtime="windows"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<script>const routeParams=new URLSearchParams(location.search);</script><body class="desktopMode">${body}<script type="module">document.querySelectorAll('body > :not(main):not(header):not(script)').forEach(n=>n.hidden=true);document.getElementById('app').hidden=routeParams.has('startup');window.chrome=window.chrome||{};window.nativeMessages=[];const nativeListeners=[];window.chrome.webview={postMessage:m=>window.nativeMessages.push(m),addEventListener:(type,fn)=>nativeListeners.push(fn),removeEventListener:()=>{}};window.replyUpdate=data=>nativeListeners.forEach(fn=>fn({data}));await import('/desktop.js');const {mountDvr}=await import('/dvr-ui.js');window.fixtureDvr=mountDvr({client:{connected:false},drive:null,root:document.getElementById('dvrCard'),listRoot:document.getElementById('dvrListCard'),stage:document.getElementById('stage'),toast:()=>{}});window.primaryBefore=document.getElementById('video');const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;canvas.getContext('2d').fillRect(0,0,320,180);window.fixtureTrack=canvas.captureStream(1).getVideoTracks()[0];window.primaryBefore.srcObject=new MediaStream([window.fixtureTrack]);document.querySelector('[data-desktop-view="controls"]').click();</script></body></html>`});});await page.goto('https://desktop.invalid/');await page.waitForFunction(()=>window.fixtureDvr && window.primaryBefore && document.querySelector('[data-desktop-view="controls"]'));

const assert=require('node:assert/strict');
assert.equal(await page.locator('.desktopSidebarFoot').count(),0);
assert.equal(await page.locator('.desktopSidebar [data-open-project-gallery]').count(),0);
assert.equal(await page.locator('.desktopSidebar [data-hs-go="updates"]').count(),0,'no manual update check in the Windows menu');
const appSource=fs.readFileSync('kamera/app.js','utf8');
const zoomSource=appSource.slice(appSource.indexOf('const zoomUi ='),appSource.indexOf('// ---------- Widoki ----------'));
assert.ok(zoomSource.includes('const zoomUi ='));
const {normalize,MAX_ZOOM}=await import('../kamera/zoom.js');
await page.evaluate(({source,normalizeSource,maximum})=>{
 const $=id=>document.getElementById(id);
 const video=$("video"), prefs={role:"send"}, NATIVE_DESKTOP=true, MAX_ZOOM=maximum;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const normalize=eval('('+normalizeSource+')');
 const viewer={sendZoom:()=>{throw new Error('Windows must not zoom the transmitted stream');}};
 let viewingArchive=false;
 const zoomUi=eval(source+';zoomUi');
 zoomUi.apply({supported:true,max:16,z:4});
 window.testDesktopWheel=(targetId,deltaY,options={})=>{
   viewingArchive=!!options.archive;
   const target=$(targetId), rect=target.getBoundingClientRect();
   const event=new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true,clientX:rect.left+rect.width*.65,clientY:rect.top+rect.height*.5,...options});
   const stream=video.srcObject;
   target.dispatchEvent(event);
   return {handled:event.defaultPrevented, transform:video.style.transform, sameStream:video.srcObject===stream};
 };
},{source:zoomSource,normalizeSource:normalize.toString(),maximum:MAX_ZOOM});
await page.locator('[data-desktop-view="live"]').click();
await page.locator('#stage').waitFor({state:'visible'});
const wheel=(targetId,deltaY,options)=>page.evaluate(([id,dy,opts])=>window.testDesktopWheel(id,dy,opts),[targetId,deltaY,options]);
assert.deepEqual(await wheel('video',-100),{handled:true,transform:'scale(1.15)',sameStream:true});
assert.deepEqual(await wheel('video',100),{handled:true,transform:'',sameStream:true});
assert.equal((await wheel('stage',-100)).handled,false);
assert.equal((await wheel('video',-100,{ctrlKey:true})).handled,false);
assert.equal((await wheel('video',-100,{archive:true})).handled,false);
await page.locator('[data-desktop-view="controls"]').click();

const cameraNav=page.locator('.desktopSidebar [data-desktop-view="controls"]');
assert.equal(await cameraNav.count(),1);
assert.equal(await cameraNav.getAttribute('aria-label'),'Kamery');
assert.equal(await page.locator('.desktopSidebar [data-hs-go="schedule"],.desktopSidebar [data-hs-go="ctrl"]').count(),0);
assert.equal(await page.locator('.desktopContext h1').innerText(),'Kamery');
for(const [width,height] of [[1440,900],[1024,700],[820,650]]){
  await page.setViewportSize({width,height});
  const rects=await page.evaluate(()=>{
    const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width};};
    return {bar:box('#ctrlBar'),preview:box('.controlPreview'),device:box('.controlDeviceDock'),same:document.querySelector('.controlPreview video').srcObject===document.getElementById('video').srcObject};
  });
  assert.ok(rects.bar.width>0 && rects.bar.bottom <= rects.preview.top+1,JSON.stringify(rects));
  assert.ok(width>980 ? rects.preview.right <= rects.device.left+1 : rects.preview.bottom <= rects.device.top+1,JSON.stringify(rects));
  assert.equal(rects.same,true);
}
await page.setViewportSize({width:1440,height:1000});

const send=state=>page.evaluate(state=>window.replyUpdate({type:'desktop.update.state',installedVersion:'1.4.75',...state}),state);
for(const state of [{status:'none'},{status:'checking',hasUpdate:false},{status:'current',hasUpdate:false},{status:'error',hasUpdate:false},{status:'available',version:'1.4.75'},{status:'available',version:'1.4.74'}]){
 await send(state);assert.equal(await page.locator('#desktopUpdateNotice').isVisible(),false,JSON.stringify(state));
}
await send({status:'available',version:'1.4.76',hasUpdate:true});
assert.equal(await page.locator('#desktopUpdateNotice').isVisible(),true);
assert.equal(await page.locator('#desktopUpdateAction').isEnabled(),true);
const update = page.locator('#desktopUpdateAction');
assert.equal(await page.locator('.desktopRailFooter #desktopUpdateAction').count(),1);
assert.equal(await update.getAttribute('title'),null);
assert.equal(await update.locator('.desktopUpdateIcon svg').count(),1);
assert.equal(await page.locator('.desktopSidebar .desktopCenteredBrand').count(),0);
for (const width of [1440,820]) {
 await page.setViewportSize({width,height:800});
 for (const collapsed of [false,true]) {
   await page.evaluate(value=>document.documentElement.classList.toggle('desktopSidebarCollapsed',value),collapsed);
   const brand = await page.locator('.topbar .desktopCenteredBrand').boundingBox();
   assert.ok(brand && Math.abs(brand.x+brand.width/2-width/2)<2, JSON.stringify({brand,width,collapsed}));
   assert.equal(await update.locator('.desktopUpdateLabel').isVisible(),!collapsed);
   assert.equal(await page.locator('#desktopUpdateProgress').isVisible(),false);
   const appearance = await update.evaluate(button => {
     const card = button.closest('.desktopUpdateNotice');
     const buttonStyle = getComputedStyle(button);
     const icon = button.querySelector('.desktopUpdateIcon');
     const control = button.getBoundingClientRect(), dot = icon.getBoundingClientRect();
     return {buttonBackground:buttonStyle.backgroundColor,buttonBorder:buttonStyle.borderTopWidth,
       cardBackground:getComputedStyle(card).backgroundImage,cardShadow:getComputedStyle(card).boxShadow,
       dotWidth:dot.width,dotHeight:dot.height,controlWidth:control.width,controlHeight:control.height,
       centerOffset:Math.abs((control.x+control.width/2)-(dot.x+dot.width/2))};
   });
   assert.equal(appearance.buttonBackground,'rgba(0, 0, 0, 0)');
   assert.equal(appearance.buttonBorder,'0px');
   assert.equal(appearance.cardBackground,'none');
   assert.equal(appearance.cardShadow,'none');
   assert.equal(appearance.dotWidth,32);
   assert.equal(appearance.dotHeight,32);
   if(collapsed) {
     assert.ok(appearance.centerOffset<1,JSON.stringify(appearance));
     assert.ok(appearance.controlWidth>=44 && appearance.controlHeight>=44);
   }
 }
 await update.focus();
 assert.equal(await page.locator('.desktopUpdateTip').count(),0);
 await update.blur();
}
await page.setViewportSize({width:1440,height:1000});
await page.emulateMedia({reducedMotion:'no-preference'});
const reveal=await page.evaluate(()=>{
 const root=document.documentElement;
 const label=document.querySelector('.desktopUpdateLabel');
 root.classList.add('desktopSidebarCollapsed');
 const collapsed=getComputedStyle(label).display;
 root.classList.remove('desktopSidebarCollapsed');
 return {collapsed,opening:getComputedStyle(label).visibility};
});
assert.deepEqual(reveal,{collapsed:'none',opening:'hidden'});
await update.locator('.desktopUpdateLabel').waitFor({state:'visible'});
await page.emulateMedia({reducedMotion:'reduce'});
await update.click();
assert.equal(await page.evaluate(()=>window.nativeMessages.at(-1).type),'desktop.update.request');
const overlay=page.locator('.desktopUpdateOverlay');
assert.equal(await overlay.isVisible(),false,'click only requests the Windows confirmation');
const target='2.34.56';
await send({status:'downloading',version:target,hasUpdate:true,percent:42,receivedBytes:21_000_000,totalBytes:50_000_000});
assert.equal(await overlay.locator('strong').innerText(),'Aktualizujemy do wersji '+target);
assert.equal(await overlay.locator('.desktopUpdatePercent span').innerText(),'42%');
assert.equal(await overlay.locator('.desktopUpdateSize span').innerText(),'21 / 50 MB');
assert.equal(await overlay.locator('.desktopUpdateEta').isVisible(),false);
const fullscreen = await overlay.evaluate(node=>{
 const box=node.getBoundingClientRect();
 const track=node.querySelector('progress').getBoundingClientRect();
 const metrics=node.querySelector('.desktopUpdateMetrics').getBoundingClientRect();
 return node.matches(':modal') && box.x===0 && box.y===0
   && Math.abs(box.width-innerWidth)<2 && Math.abs(box.height-innerHeight)<2
   && track.top>innerHeight*.70 && metrics.top>track.bottom
   && Math.abs(metrics.x+metrics.width/2-innerWidth/2)<2;
});
assert.equal(fullscreen,true);
await page.keyboard.press('Escape');
assert.equal(await overlay.isVisible(),true,'Escape cannot interfere with an update that is already underway');
await page.waitForFunction(()=>Number.parseFloat(document.querySelector('.desktopUpdateClockHand').style.getPropertyValue('--clock-angle'))>=6);
assert.match(await overlay.locator('time').innerText(),/^00:0[1-9]$/,'clock displays elapsed time');
await page.waitForTimeout(600);
await send({status:'downloading',version:target,hasUpdate:true,percent:48,receivedBytes:24_000_000,totalBytes:50_000_000});
assert.match(await overlay.locator('.desktopUpdateEta span').innerText(),/^ok\. \d+ s$/);
await send({status:'downloading',version:target,hasUpdate:true,message:'Pobieranie przez zapasowe połączenie Windows…'});
assert.equal(await overlay.locator('.desktopUpdateEta').isVisible(),false);
assert.equal(await overlay.locator('.desktopUpdateSize').isVisible(),false);
assert.equal(await overlay.locator('p').innerText(),'Pobieranie przez zapasowe połączenie Windows…');
await send({status:'verifying',hasUpdate:true});
assert.equal(await overlay.locator('strong').innerText(),'Aktualizujemy do wersji '+target);
assert.equal(await page.locator('#desktopUpdateProgress').isVisible(),true);
assert.equal(await page.locator('#desktopUpdateProgress').getAttribute('value'),null);
await send({status:'downloading',version:target,hasUpdate:true,percent:42});
assert.equal(await page.locator('#desktopUpdateProgress').isVisible(),true);
assert.equal(await page.locator('#desktopUpdateAction').isEnabled(),false);
await send({status:'staged',hasUpdate:true});
assert.equal(await page.locator('#desktopUpdateAction').isEnabled(),true);
assert.equal(await update.innerText(),'Zainstaluj teraz');
await send({status:'error',version:target,hasUpdate:true,message:'Instalacja zatrzymana'});
assert.equal(await overlay.locator('p').innerText(),'Instalacja zatrzymana');
await overlay.getByRole('button',{name:'Zamknij'}).click();
assert.equal(await overlay.isVisible(),false);
await send({status:'staged',hasUpdate:true});
assert.equal(await update.getAttribute('aria-label'),'Zainstaluj teraz');
await send({status:'current',hasUpdate:false});
assert.equal(await page.locator('#desktopUpdateNotice').isVisible(),false);
assert.equal(await overlay.isVisible(),false);
await page.evaluate(()=>{
 document.querySelector('[data-desktop-view="live"]').click();
 document.getElementById('liveBadge').hidden=false;
 document.getElementById('liveText').textContent='NA ŻYWO';
 document.body.style.minHeight='1800px';
 window.scrollTo(0,0);
});
for (const width of [1440,820]) {
 await page.setViewportSize({width,height:700});
 const position = await page.evaluate(()=>{
   const stage=document.getElementById('stage');
   const name=stage.querySelector('.hsCamName').getBoundingClientRect();
   const badge=stage.querySelector('#liveBadge').getBoundingClientRect();
   return {pseudo:getComputedStyle(stage,'::after').content,nameW:name.width,badgeW:badge.width,
     overlap:name.left<badge.right&&badge.left<name.right&&name.top<badge.bottom&&badge.top<name.bottom,
     header:getComputedStyle(document.querySelector('.desktopBrandedTopbar')).position};
 });
 assert.doesNotMatch(position.pseudo,/NA ŻYWO/);
 assert.ok(position.nameW&&position.badgeW&&!position.overlap,JSON.stringify(position));
 assert.equal(position.header,'relative');
}
const beforeScroll=(await page.locator('.desktopBrandedTopbar').boundingBox()).y;
await page.evaluate(()=>window.scrollTo(0,260));
const scrolled=(await page.locator('.desktopBrandedTopbar').boundingBox()).y;
assert.ok(scrolled<beforeScroll-80,JSON.stringify({beforeScroll,scrolled}));
await page.evaluate(()=>document.dispatchEvent(new CustomEvent("hs-open-program-settings",{cancelable:true})));
await page.locator('.desktopSettingsScreen').waitFor({state:'visible'});
await page.locator('[data-settings-group="recording"]').click();
assert.equal(await page.locator('#recordPlan').isVisible(),true,'Harmonogram is still available from profile settings');
const groups = {
  picture: ['#ownerLight','#desktopPreviewContrast','#pictureStyle','#gridToggle'],
  sound: ['#ownerMedia','#audioProfilePick'],
  quality: ['#ownerQuality'],
  recording: ['#ownerOnce','#recordPlan'],
  detection: ['#detectToggle'],
  devices: ['.desktopSettingsControls .desktopDeviceManager']
};
for (const [width,height] of [[1440,1000],[1024,700],[820,650]]) {
  await page.setViewportSize({width,height});
  for (const [name, ids] of Object.entries(groups)) {
    const button = page.locator(`[data-settings-group="${name}"]`);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.desktopSettingsTabs [aria-pressed="true"]').count(),1);
    for(const [other, selectors] of Object.entries(groups)){
      for(const selector of selectors){
        const node=page.locator(selector);
        if(await node.count() && (other!==name || ['picture','sound','quality'].includes(name)))
          assert.equal(await node.isVisible(),other===name,selector+' '+name);
      }
    }
    const labelsFit=await page.locator('.desktopSettingsTabs small').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth <= el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
    assert.equal(labelsFit,true,'category text fits '+width);

  }
  for(const name of ['access','application']){
    await page.locator(`[data-settings-group="${name}"]`).click();
    assert.equal(await page.locator('.desktopSettingsEmpty').isVisible(),true);
  }
  await page.locator('[data-settings-group="picture"]').click();
  await page.locator('#ownerLight').evaluate(el=>el.hidden=true);
  await page.locator('[data-settings-group="sound"]').click();
  await page.locator('[data-settings-group="picture"]').click();
  assert.equal(await page.locator('#ownerLight').isVisible(),false);
  await page.locator('#ownerLight').evaluate(el=>el.hidden=false);
}
await page.locator('[data-settings-group="picture"]').click();
const miniPreview = page.locator('#desktopSettingsVideo');
await miniPreview.waitFor({state:'visible'});
const sameStream = () => page.evaluate(() => {
  const primary = document.getElementById('video');
  const mini = document.getElementById('desktopSettingsVideo');
  return primary.srcObject === mini.srcObject && mini.muted && window.fixtureTrack.readyState === 'live';
});
assert.equal(await sameStream(), true);
await page.locator('#desktopPreviewContrast').fill('126');
await page.locator('#desktopPreviewSaturation').fill('72');
assert.equal(await miniPreview.evaluate(el=>getComputedStyle(el).filter), 'contrast(1.26) saturate(0.72)');
await page.locator('#lightPick').evaluate(el=>{
  el.dispatchEvent(new Event('pointerdown'));
  el.value=2;
  el.dispatchEvent(new Event('input'));
});
assert.match(await miniPreview.evaluate(el=>getComputedStyle(el).filter), /brightness\(1\.2\)/);
await page.locator('#lightPick').dispatchEvent('change');
assert.doesNotMatch(await miniPreview.evaluate(el=>getComputedStyle(el).filter), /brightness/);
await page.locator('#desktopResetPicture').click();
assert.equal(await miniPreview.evaluate(el=>getComputedStyle(el).filter), 'contrast(1) saturate(1)');
await page.locator('[data-settings-group="sound"]').click();
assert.equal(await miniPreview.isVisible(),false);
assert.equal(await miniPreview.evaluate(el=>el.srcObject),null);
await page.locator('[data-settings-group="picture"]').click();
await miniPreview.waitFor({state:'visible'});
await page.evaluate(()=>document.body.classList.add('accessPending'));
await page.waitForFunction(()=>document.getElementById('desktopSettingsVideo').srcObject===null);
assert.equal(await page.evaluate(()=>window.fixtureTrack.readyState),'live');
await page.evaluate(()=>document.body.classList.remove('accessPending'));
await miniPreview.waitFor({state:'visible'});
assert.equal(await sameStream(),true);
await page.emulateMedia({reducedMotion:'no-preference'});
await page.locator('[data-settings-group="sound"]').evaluate(button=>button.click());
assert.equal(await page.locator('#desktopSettingsControls').evaluate(el=>el.getAnimations().some(animation=>animation.effect.getTiming().duration===230)),true);
assert.equal(await miniPreview.evaluate(el=>el.getAnimations().length),0);
await page.emulateMedia({reducedMotion:'reduce'});
await page.waitForFunction(()=>document.getElementById('desktopSettingsControls').getAnimations().length===0);
await page.locator('[data-settings-group="picture"]').evaluate(button=>button.click());
assert.equal(await page.locator('#desktopSettingsControls').evaluate(el=>el.getAnimations().length),0);
assert.equal(await page.locator('.desktopSettingsStep').innerText(),'01 / 08');
assert.equal(await sameStream(),true);
// Fresh native startup: the host may show real progress, never start an update from the DOM.
await page.goto('https://desktop.invalid/?startup=1');
await page.waitForFunction(()=>window.fixtureDvr && window.primaryBefore);
assert.equal(await page.locator('#app').isVisible(),false);
await send({status:'available',version:'1.4.76',hasUpdate:true,startupPresentation:true});
assert.equal(await overlay.isVisible(),false);
await page.locator('#desktopUpdateAction').evaluate(button=>button.click());
assert.equal(await page.evaluate(()=>window.nativeMessages.some(message=>message.type==='desktop.update.request')),false);
await send({status:'downloading',version:'1.4.76',startupPresentation:true,percent:42});
await overlay.waitFor({state:'visible'});
assert.equal(await overlay.locator('strong').innerText(),'Aktualizujemy do wersji 1.4.76');
await send({status:'error',version:'1.4.76',startupPresentation:true,message:'Błąd połączenia'});
await overlay.getByRole('button',{name:'Zamknij'}).click();
await page.evaluate(async ()=>{
  const {beginDesktopAccessClock}=await import('/desktop-update-overlay.mjs?v=5');
  window.startAccessClock=beginDesktopAccessClock;
  window.accessClock=beginDesktopAccessClock('pin');
});
const access=page.locator('.desktopAccessClock');
await access.waitFor({state:'visible'});
assert.equal(await access.locator('strong').innerText(),'Logowanie');
assert.equal(await access.locator('progress').getAttribute('value'),null);
await page.evaluate(()=>window.accessClock.panel());
assert.match(await access.locator('p').innerText(),/Otwieramy panel/);
await page.evaluate(()=>{
  document.body.classList.remove('accessPending');
  document.getElementById('app').hidden=false;
});
await access.waitFor({state:'detached'});
await page.evaluate(()=>{
  document.getElementById('app').hidden=true;
  document.body.classList.add('accessPending');
});
await send({status:'downloading',version:'1.4.76',startupPresentation:true,percent:42});
assert.equal(await overlay.isVisible(),false,'a stale startup state must not reopen an update after re-lock');
await page.evaluate(()=>window.accessClock=window.startAccessClock('profile'));
assert.equal(await access.locator('strong').innerText(),'Dziękujemy za rejestrację');
assert.match(await access.locator('p').innerText(),/aktualizujemy profil/);
await page.evaluate(()=>window.accessClock.finish());
await access.waitFor({state:'detached'});
await page.evaluate(()=>{
  document.documentElement.dataset.clientRuntime='web';
  window.startAccessClock('profile');
});
assert.equal(await access.count(),0);
assert.deepEqual(errors,[]);
console.log('PASS desktop sidebar removed; current/checking/offline/equal/older hidden; real offer, download, prepared install and cancellation verified');
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
