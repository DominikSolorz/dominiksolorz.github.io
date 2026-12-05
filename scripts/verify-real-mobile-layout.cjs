// Real panel modules and PIN derivation; account responses use isolated fixtures.
// Set HS_REAL_MOBILE_LIVE=1 to verify the deployed UI without using a real account.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'mobile@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',identities:[]};
const token=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fixture'].join('.');
const salt='isolated-mobile-ui-fixture';
const key=crypto.pbkdf2Sync('1234',salt,150000,32,'sha256').toString('base64');
const security={pin_salt:salt,pin_hash:crypto.createHash('sha256').update(key).digest('hex'),failed_attempts:0,locked_until:null,pin_wrapped_access_key:null};
const artifacts=process.env.HS_MOBILE_PROOF;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 if(artifacts)fs.mkdirSync(artifacts,{recursive:true});
 try{
  for(const [width,height] of [[390,844],[320,568],[844,390],[820,1180],[1280,900]]){
   const page=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,serviceWorkers:'block',userAgent:width>=1000?'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/130.0.6723.37 Mobile/15E148 Safari/604.1'});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   let signouts=0;
   if(!process.env.HS_REAL_MOBILE_LIVE)await page.route('https://dominiksolorz.github.io/kamera/**',route=>{
    const relative=decodeURIComponent(new URL(route.request().url()).pathname.slice('/kamera/'.length))||'index.html';
    const file=path.join(root,'kamera',relative);
    // Browser regression only: feed the receiver an isolated, generated stream.
    if(relative==='app.js' && fs.existsSync(file))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')+'\nwindow.__fixtureSetListening = setListeningAvailable; window.__fixtureAttachArchive = channel => recClient.attach(channel);'});
    return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:'Missing asset'});
   });
   // The public login link first opens Neon. Keep this brief logged-out
   // view isolated too; the subsequent sign-in uses the legacy fixture below.
   await page.route(url=>url.hostname==='esm.sh'&&url.pathname.startsWith('/@neon/neon-js@'), route=>route.fulfill({
    contentType:'text/javascript',
    body:`export const createClient=()=>({schema:()=>({from(){},rpc(){}}),auth:{getUser:async()=>({data:{user:null},error:null}),onAuthStateChange(){}}});`,
   }));
   await page.route('https://*.supabase.co/**',route=>{
    const pathname=new URL(route.request().url()).pathname;
    const reply=body=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
    if(pathname.endsWith('/token'))return reply({access_token:token,refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer',user});
    if(pathname.endsWith('/logout')){signouts++;return reply({});}
    if(pathname.endsWith('/user'))return reply(user);
    if(pathname.includes('user_profiles'))return reply({user_id:user.id,first_name:'Test',last_name:'Mobile',address_line:'Test',postal_code:'00-001',privacy_accepted_at:'yes',terms_accepted_at:'yes'});
    if(pathname.includes('user_security'))return reply(security);
    if(pathname.includes('user_access_roles'))return reply({role:'owner'});
    return reply([]);
   });
   await page.routeWebSocket('**/realtime/**',socket=>socket.close());
   const shot=async name=>{if(artifacts&&width===390)await page.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true});};
   const entry='https://dominiksolorz.github.io/kamera/?hs_release=273'+(width>=1000?'&layout=manual&ui=phone':'&layout=auto');
   await page.goto(entry,{waitUntil:'networkidle'});
   // The public homepage is shown first: no launch advertisement and no old welcome screen.
   assert.equal(await page.locator('#hsMobileSplash, #mobileWelcome').count(),0,'no pre-login loading or welcome screen');
   assert.equal(await page.locator('#publicHome').isVisible(),true,'public homepage visible immediately');
   const start=page.getByRole('link',{name:/Zacznij konfigurację/});
   assert.equal(await start.count(),1,'One main onboarding path on the homepage');
   assert.equal(await start.getAttribute('href'),'#hs-start');
   assert.equal(await page.locator('.hsStartSteps>li').count(),3,'Three concrete onboarding steps are visible in source');
   if(width===390){
    const cta=await start.boundingBox();
    assert.ok(cta&&cta.y>=0&&cta.y+cta.height<=height,'The primary action fits in the first phone viewport');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal overflow on the phone homepage');
    await start.click();
    assert.equal(new URL(page.url()).hash,'#hs-start');
    const faq=page.locator('.hsHomeFaq details').first();
    await faq.locator('summary').click();
    assert.equal(await faq.evaluate(el=>el.open),true,'FAQ opens with the native disclosure control');
    await page.getByRole('link',{name:/Zobacz demo bez logowania/}).click();
    assert.equal(new URL(page.url()).hash,'#hs-demo');
    const demo=page.locator('#hs-demo');
    const clip=demo.locator('video');
    assert.equal(await clip.getAttribute('src'),null,'Demo does not load sample media before activation');
    await demo.getByRole('button',{name:'Uruchom',exact:true}).click();
    await page.waitForFunction(()=>{const v=document.querySelector('#hs-demo video');return v.readyState>=2&&!v.paused&&!v.hidden;},null,{timeout:12000});
    await demo.getByRole('button',{name:'Przybliż obraz demo'}).click();
    assert.equal((await demo.locator('[data-demo-factor]').textContent()).trim(),'1,5×');
    await page.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{configurable:true,value:false}));
    await demo.getByRole('button',{name:'Pełny ekran',exact:true}).click();
    assert.equal(await demo.locator('.hsDemoFullFallback').count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await demo.locator('.hsDemoFullFallback').count(),0);
    await demo.getByRole('button',{name:'Wstrzymaj',exact:true}).click();
    assert.equal(await clip.evaluate(el=>el.paused),true);
    assert.ok((await page.locator('#hs-urzadzenia').textContent()).includes('nie obsługuje logowania Neon'));
    await page.getByRole('link',{name:/Czego potrzebuję i gdzie zapisują się nagrania/}).click();
    assert.equal(new URL(page.url()).hash,'#przed-instalacja');
    const prep=page.locator('#przed-instalacja');
    assert.equal(await prep.getByRole('heading',{name:'Sprawdź swój zestaw'}).isVisible(),true);
    const recording=prep.locator('details').filter({hasText:'Jak sprawdzić, czy nagranie naprawdę się zapisało?'});
    await recording.locator('summary').press('Enter');
    assert.equal(await recording.evaluate(el=>el.open),true,'The recording checklist works with keyboard activation');
    assert.ok((await recording.textContent()).includes('Sam obraz na telefonie nie potwierdza zapisu pliku'));


    await page.goto(entry,{waitUntil:'networkidle'});
   }
   await shot('01-real-home');
   if(width>=1000){
    // A wide screen forced into the phone layout keeps that choice for sign-in.
    await page.goto('https://dominiksolorz.github.io/kamera/panel.html?auth=login&konto=supabase&layout=manual&ui=phone',{waitUntil:'networkidle'});
   }else{
    const siteMenu=page.locator('.mktMobileMenu summary');
    if(await siteMenu.isVisible())await siteMenu.click();
    await page.locator('a[href="panel.html?auth=login"]:visible').first().click();
   }
   // The layout test uses a mock of the legacy email/password API. Make its
   // backend explicit; the ordinary owner login now uses Google via Neon.
   if(width<1000) {
    await page.waitForURL(url=>url.pathname.endsWith('/panel.html')&&url.searchParams.get('auth')==='login');
    const legacy = new URL(page.url());
    legacy.searchParams.set('konto','supabase');
    await page.goto(legacy.href,{waitUntil:'networkidle'});
   }
   await page.locator('#loginForm input[name=email]').fill(user.email);
   await page.locator('#loginForm input[name=password]').fill('fixture-password');
   await shot('02-real-login');
   await page.locator('#loginForm button[type=submit]').click();
   await page.locator('#lock').waitFor({state:'visible'});
   assert.equal(await page.locator('#app').isVisible(),false,'Application must remain hidden before PIN');
   await shot('03-real-pin');
   for(const digit of '0000')await page.locator('#lock [data-k="'+digit+'"]').click();
   await page.locator('#lock [data-k=ok]').click();
   await page.locator('#lock .pinMsg').filter({hasText:'Zły PIN'}).waitFor();
   assert.equal(await page.locator('#app').isVisible(),false,'Wrong PIN must not open the new layout');
   for(const digit of '1234')await page.locator('#lock [data-k="'+digit+'"]').click();
   await page.locator('#lock [data-k=ok]').click();
   await page.locator('#app').waitFor({state:'visible'});
   await page.locator('#mobileOverview').waitFor({state:'visible'});
   assert.deepEqual(await page.locator('#mobileOverview > *').evaluateAll(nodes=>nodes.map(el=>el.classList.contains('hsOnlyLive'))),[true],'Monitoring contains only the live window');
   assert.equal(await page.locator('.hsTabBar [data-hs-tab]').count(),3);
   assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'false');
   if(width<1000){
    // Touch devices must fill the available display all the way to the bottom navigation.
    await page.waitForFunction(()=>{const tile=document.querySelector('#hsPhoneLiveTile')?.getBoundingClientRect();const nav=document.querySelector('.hsTabBar')?.getBoundingClientRect();return !!tile && !!nav && tile.left<=2 && tile.right>=document.documentElement.clientWidth-2 && Math.abs(tile.bottom-nav.top)<=3;});
   }else{
    // A desktop has a scrollbar and can deliberately force the phone layout, but is not a touch viewport.
    const tile=await page.locator('#hsPhoneLiveTile').boundingBox();
    assert.ok(tile&&tile.width>=320&&tile.height>=100,'Forced phone layout on desktop still has a usable preview');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true,'No horizontal desktop scrolling');
   }
   assert.equal(await page.locator('.hsOnlyLive').getAttribute('data-frame'),'fill');
   await page.locator('#hsPhoneLiveTile').click();
   assert.equal(await page.locator('body').getAttribute('data-mobile-view'),'home','Live viewer starts inside Monitoring');
   assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'true');
   const stop=page.getByRole('button',{name:'Zatrzymaj podgląd na tym urządzeniu'});
   assert.equal(await stop.isVisible(),true,'Receiver can stop in the waiting or active state');
   if(width===390){
    const fullscreen=page.getByRole('button',{name:'Pełny ekran',exact:true});
    assert.equal(await fullscreen.isVisible(),true,'Fullscreen control is visible while waiting for an image');
    assert.equal(await fullscreen.isEnabled(),false,'Fullscreen requires an active preview');
    await page.evaluate(()=>{
     // Simulate only the remote-ready signal. No real camera, account or browser chrome is used.
     Object.defineProperty(document,'fullscreenEnabled',{configurable:true,value:false});
     document.querySelector('#topStatus').classList.add('live');
    });
    const speaker=page.locator('#hsHomeListen');
    const microphone=page.locator('#hsHomeTalk');
    await speaker.waitFor({state:'visible'});
    assert.equal(await speaker.isEnabled(),false,'Without remote audio the speaker cannot be enabled');
    assert.equal(await microphone.isVisible(),true,'Phone microphone is available from Monitoring');
    if(!process.env.HS_REAL_MOBILE_LIVE){
     await page.evaluate(()=>{
      const canvas=document.createElement('canvas'), context=canvas.getContext('2d');
      const audio=new AudioContext(), oscillator=audio.createOscillator(), silence=audio.createGain(), sink=audio.createMediaStreamDestination();
      silence.gain.value=0;oscillator.connect(silence).connect(sink);oscillator.start();
      const stream=canvas.captureStream(12);
      stream.addTrack(sink.stream.getAudioTracks()[0]);
      const video=document.querySelector('#video');
      video.srcObject=stream;
      context.fillRect(0,0,20,20);
      window.__fixtureSetListening(true);
     });
     await speaker.click();
     await page.waitForFunction(()=>!document.querySelector('#hsHomeLiveVideo').muted);
     await page.waitForFunction(()=>document.querySelector('#hsHomeListen').getAttribute('aria-pressed')==='true');
     assert.equal(await page.locator('#video').evaluate(video=>video.muted),true,'Only the visible preview plays the audio');
     await page.waitForTimeout(1600);
     assert.equal(await page.locator('#hsHomeLiveVideo').evaluate(video=>video.muted),false,'Mirror refresh does not mute an enabled speaker');
     await speaker.click();
     assert.equal(await page.locator('#hsHomeLiveVideo').evaluate(video=>video.muted),true);
     await page.evaluate(()=>{
      window.__fixtureMicRequests=0;
      navigator.mediaDevices.getUserMedia=async function(constraints){
       if(constraints.video!==false || !constraints.audio)throw Error('Receiver must request microphone only');
       window.__fixtureMicRequests++;
       const ctx=new AudioContext(), dest=ctx.createMediaStreamDestination();
       window.__fixtureMicTrack=dest.stream.getAudioTracks()[0];
       return dest.stream;
      };
     });
     assert.equal(await page.evaluate(()=>window.__fixtureMicRequests),0);
     await microphone.click();
     await page.waitForFunction(()=>document.querySelector('#hsHomeTalk').getAttribute('aria-pressed')==='true');
     assert.equal(await page.evaluate(()=>window.__fixtureMicRequests),1);
     await page.evaluate(()=>document.querySelector('#topStatus').classList.remove('live'));
     await microphone.waitFor({state:'visible'});
     assert.equal(await microphone.isEnabled(),true,'An active microphone can be stopped if the picture drops');
     await page.evaluate(()=>document.querySelector('#topStatus').classList.add('live'));
    }
    await fullscreen.click();
    if(!process.env.HS_REAL_MOBILE_LIVE){
     const sample=await page.evaluate(()=>{
      const now=Math.floor(Date.now()/1000), canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=16;canvas.height=9;ctx.fillStyle='#ff003c';ctx.fillRect(0,0,16,9);
      const image=canvas.toDataURL('image/jpeg');
      const channel={readyState:'open',send(request){
       const {id,op,at,ts,mac}=JSON.parse(request);
       queueMicrotask(()=>{
        let response={id,data:[]};
        if(op==='list')response={id,data:{now:Date.now(),files:[]}};
        if(op==='rewind'){
         if(!Number.isSafeInteger(ts)||typeof mac!=='string')throw Error('Missing owner access proof');
         response={id,data:{from:now-5,to:now,...(at===null?{}:{at,image})}};
        }
        this.onmessage({data:JSON.stringify(response)});
       });
      }};
      window.__fixtureAttachArchive(channel);
      return now-2;
     });
     const range=page.getByRole('slider',{name:'Cofnij obraz z kamery'});
     await range.waitFor({state:'visible',timeout:12000});
     await page.waitForFunction(()=>!document.querySelector('.hsLiveRewindBar input').disabled);
     assert.equal(await page.locator('.hsLiveRewindBar').getByRole('button',{name:'Na żywo',exact:true}).isVisible(),false,'The full-screen slider is ready without opening another screen');
     await range.evaluate((el,at)=>{el.value=String(at);el.dispatchEvent(new Event('input',{bubbles:true}));},sample);
     const past=page.getByAltText('Klatka z wybranej sekundy');
     await past.waitFor({state:'visible'});
     assert.match(await past.getAttribute('src'),/^data:image\/jpeg;base64,/);
     await page.locator('.hsLiveRewindBar').getByRole('button',{name:'Na żywo',exact:true}).click();
     assert.equal(await past.isVisible(),false);
     assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'true','Returning to live never restarts the live receiver');
    }
    assert.equal(await speaker.isVisible(),true,'Speaker stays accessible in fullscreen');
    assert.equal(await microphone.isVisible(),true,'Microphone stays accessible in fullscreen');
    assert.equal(await page.locator('.hsOnlyLive').evaluate(el=>el.classList.contains('hsHomeInFullscreen')),true);
    assert.equal(await page.locator('.hsOnlyLive').evaluate(el=>Math.abs(el.getBoundingClientRect().height-innerHeight)<=2),true);
    const client=await page.context().newCDPSession(page);
    const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
    const p=(id,x,y)=>({id,x,y});
    await touch('touchStart',p(1,145,320));
    await touch('touchStart',p(1,145,320),p(2,245,320));
    await touch('touchMove',p(1,85,320),p(2,305,320));
    await touch('touchEnd');
    const tile=page.locator('#hsPhoneLiveTile');
    const video=tile.locator('video');
    const cssZoom=()=>video.evaluate(el=>el.style.getPropertyValue('--hs-home-zoom'));
    await page.waitForFunction(()=>document.querySelector('.hsOnlyLive').dataset.zoomed==='true');
    const zoomed=await cssZoom();
    assert.match(zoomed,/scale\(2\.2/);
    await touch('touchStart',p(1,190,360));
    await touch('touchMove',p(1,116,360));
    await touch('touchEnd');
    const pan=value=>value.match(/translate\(([-.\d]+)px,([-.\d]+)px\)/).slice(1).map(Number);
    const [beforeX,beforeY]=pan(zoomed),[afterX,afterY]=pan(await cssZoom());
    assert.ok(Math.abs((afterX-beforeX)+74)<=1,'Horizontal swipe moves the zoomed image by the finger delta');
    assert.ok(Math.abs(afterY-beforeY)<=1,'Horizontal swipe preserves the pinch focal point on the vertical axis');
    assert.equal(await tile.getAttribute('aria-pressed'),'true','Touch gestures never stop the receiver');
    const reset=page.getByRole('button',{name:'Wyzeruj przybliżenie'});
    const resetBox=await reset.boundingBox();
    assert.ok(resetBox,'Zoom reset is visible after touching the live image');
    const resetX=Math.round(resetBox.x+resetBox.width/2);
    const resetY=Math.round(resetBox.y+resetBox.height/2);
    assert.equal(await reset.evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[resetX,resetY]),true,'Reset is the topmost control at its touch target');
    await touch('touchStart',p(3,resetX,resetY));
    await touch('touchEnd');
    await page.waitForFunction(()=>document.querySelector('.hsOnlyLive').dataset.zoomed==='false',null,{timeout:5000});
    assert.equal(await cssZoom(),'translate(0px,0px) scale(1)','Touch reset restores the original zoom and offset');
    await client.detach();
    await page.getByRole('button',{name:'Zamknij pełny ekran',exact:true}).click();
    assert.equal(await page.locator('.hsOnlyLive.hsHomeInFullscreen').count(),0);
    assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'true','Leaving fullscreen never stops playback');
    await page.evaluate(()=>document.querySelector('#topStatus').classList.remove('live'));
   }
   await page.locator('#hsPhoneLiveTile').evaluate(el=>el.click());
   assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'true','Another tap on the image cannot stop the viewer');
   await stop.click();
   assert.equal(await page.locator('#hsPhoneLiveTile').getAttribute('aria-pressed'),'false');
   assert.equal(await stop.isVisible(),false);
   assert.equal(await page.locator('#hsHomeSound').isVisible(),false,'Sound controls close with the viewer');
   if((width===390||width===844)&&!process.env.HS_REAL_MOBILE_LIVE){
    // Inject only an isolated recording channel. All DVR UI and seeking are production code.
    await page.locator('.hsTabBar [data-hs-tab="recordings"]').click();
    const stage=page.locator('.archivePlaybackStage');
    await page.getByRole('heading',{name:'Archiwum nagrań',exact:true}).waitFor({state:'visible'});
    assert.equal(await stage.isVisible(),false,'The archive displays folders before a recording is selected');
    assert.equal(await page.getByRole('heading',{name:'Odtwarzacz nagrań (DVR)'}).isVisible(),false,'Phone does not show the old DVR wall of controls');
    assert.equal(await page.getByRole('button',{name:'5 min temu',exact:true}).isVisible(),false);
    assert.equal(await page.locator('#mobilePageTitle').evaluate(el=>el.clientWidth>=el.scrollWidth-1),true,'Nagrania heading is not clipped');
    const advanced=page.locator('.dvrCompactAdvanced');
    await advanced.locator('summary').click();
    assert.equal(await page.getByRole('button',{name:'5 min temu',exact:true}).isVisible(),true,'Day tools remain available on demand');
    await advanced.locator('summary').click();
    await shot('18-recordings-empty');

    assert.equal(await page.locator('#hsHomeLiveVideo').evaluate(el=>el.srcObject),null,'Archive does not open the live camera');
    await page.evaluate(async()=>{
     const blob=await (await fetch('assets/demo-monitoringu.mp4')).blob();
     const bytes=await blob.arrayBuffer();
     const oldDay=new Date();oldDay.setDate(oldDay.getDate()-4);
     const start=oldDay.setHours(0,0,10,0), savedKey=oldDay.toLocaleDateString('sv-SE');
     window.__fixtureSavedDay=savedKey;
     const f={name:'fixture.mp4',start,end:start+8000,size:blob.size,type:'video/mp4'};
     window.__fixtureArchiveGets=0;
     const channel={readyState:'open',send(request){
      const {id,op,day}=JSON.parse(request);
      queueMicrotask(()=>{
       const emit=data=>this.onmessage({data:typeof data==='string'?data:JSON.stringify(data)});
       if(op==='days')emit({id,data:[{day:savedKey,count:1}]});
       else if(op==='list')emit({id,data:{now:Date.now(),files:day===savedKey?[f]:[]}});
       else if(op==='get'){
        window.__fixtureArchiveGets++;
        emit({id,file:{size:bytes.byteLength,type:'video/mp4',meta:f}});
        this.onmessage({data:bytes});
       }
      });
     }};
     window.__fixtureAttachArchive(channel);
    });
    const savedKey=await page.evaluate(()=>window.__fixtureSavedDay);
    const dateTile=page.getByRole('button',{name:'Nagrania z '+savedKey.split('-').reverse().join('.')});
    await dateTile.waitFor({state:'visible'});
    await dateTile.click();
    await page.getByRole('button',{name:/Odtwórz nagranie 00:00:10/}).click();
    const slider=page.getByRole('slider',{name:'Przewiń nagranie'});
    await slider.waitFor({state:'visible'});
    assert.equal(await stage.locator('video').isVisible(),true,'The archive displays the selected video');
    await shot('19-recordings-with-file');
    const chosen=async second=>{
     await slider.evaluate((input,second)=>{input.value=String(second);input.dispatchEvent(new Event('input',{bubbles:true}));},second);
     await page.waitForFunction(second=>{const el=document.querySelector('.archivePlaybackStage video');return el.paused&&!el.seeking&&Math.abs(el.currentTime-second)<.1;},second);
     return stage.locator('video').evaluate(video=>{
      const c=document.createElement('canvas');c.width=32;c.height=18;
      c.getContext('2d').drawImage(video,0,0,32,18);
      return c.toDataURL();
     });
    };
    const earlier=await chosen(1);
    await slider.dispatchEvent('pointerdown');
    const later=await chosen(5);
    assert.notEqual(earlier,later,'The visible decoded frame changes, not just the timestamp');
    const bubble=page.locator('.dvrScrubPreview[data-ready="true"]');
    await bubble.waitFor({state:'visible'});
    assert.equal((await bubble.locator('.dvrScrubStamp').textContent()).trim(),'00:00:15');
    assert.ok(await bubble.locator('canvas').evaluate(canvas=>!!canvas.getContext('2d').getImageData(80,45,1,1).data[3]),'Thumbnail contains decoded image');
    if(artifacts)await page.locator('#toast').evaluate(el=>{el.hidden=true;}).catch(()=>{});
    await shot('20-recordings-red-slider');
    await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointerup')));

    await page.getByRole('button',{name:'Pełny ekran',exact:true}).click();
    const modal=page.getByRole('dialog',{name:'Nagranie na pełnym ekranie'});
    await modal.waitFor({state:'visible'});
    assert.equal(await modal.getByRole('slider',{name:'Przewiń nagranie'}).isVisible(),true);
    assert.equal(await modal.locator('video').isVisible(),true);
    assert.equal(await modal.evaluate(dialog=>{
     const image=dialog.querySelector('.archivePlaybackStage').getBoundingClientRect();
     const transport=dialog.querySelector('.dvrClipControls').getBoundingClientRect();
     return image.left<=1 && image.top<=1 && image.right>=innerWidth-1 && image.bottom>=innerHeight-1
      && transport.bottom<=image.bottom+1 && transport.top>image.top;
    }),true,'Full-screen transport overlays the whole camera viewport');
    await modal.getByRole('slider',{name:'Przewiń nagranie'}).dispatchEvent('pointerdown');
    await chosen(3);
    const fullPreview=modal.locator('.dvrScrubPreview[data-ready="true"]');
    await fullPreview.waitFor({state:'visible'});
    assert.equal((await fullPreview.locator('.dvrScrubStamp').textContent()).trim(),'00:00:13');
    await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointerup')));
    await modal.getByRole('button',{name:'Zamknij pełny ekran'}).click();
    assert.ok(Math.abs((await stage.locator('video').evaluate(video=>video.currentTime))-3)<.1,'Leaving fullscreen keeps the chosen second');
    assert.equal(await modal.isVisible(),false);
    assert.equal(await stage.locator('video').isVisible(),true);
    await chosen(5);
    assert.equal((await slider.getAttribute('aria-valuetext')),'00:00:15');
    await page.getByRole('button',{name:'Cofnij o sekundę'}).click();
    await page.waitForFunction(()=>Math.abs(document.querySelector('.archivePlaybackStage video').currentTime-4)<.1);
    assert.equal(await page.evaluate(()=>window.__fixtureArchiveGets),1,'Scrubbing never downloads the same file again');
    await page.locator('.hsTabBar [data-hs-tab="home"]').click();
    assert.equal(await stage.isVisible(),false,'Leaving recordings closes the player');
    assert.equal(await stage.locator('video').getAttribute('src'),null,'Leaving recordings releases the private clip');
   }
   if(width===390&&!process.env.HS_REAL_MOBILE_LIVE)assert.equal(await page.evaluate(()=>window.__fixtureMicTrack.readyState),'ended','Stopping preview releases the microphone');
   assert.equal(await page.locator('.hsTabBar').isVisible(),true,'Tablet and phone both keep bottom navigation');
   assert.equal((await page.locator('.hsTabBar [data-hs-tab="home"]').textContent()).trim(),'Monitoring');
   assert.equal(await page.locator('.mobileBottomNav').count(),0);
   assert.equal(await page.locator('.mobileAppHeader #deviceLayoutBtn').count(),0);
   const brand=await page.locator('.mobileBrandName').boundingBox(),menu=await page.locator('#mobileMenuBtn').boundingBox(),bell=await page.locator('#hsPhoneBell').boundingBox();
   assert.ok(menu.x+menu.width<=brand.x&&brand.x+brand.width<=bell.x,'Menu, brand and bell must not overlap '+JSON.stringify({width,menu,brand,bell}));
   const originalVideo=await page.locator('#video').evaluateHandle(el=>el);
   await shot('04-real-dashboard');
   const drawer=page.locator('#mobileSideMenu');
   const hamburger=page.locator('#mobileMenuBtn');
   await hamburger.click();
   assert.equal(await drawer.isVisible(),true,'Hamburger opens the left drawer');
   assert.ok((await drawer.boundingBox()).x<=1,'Drawer starts at the left edge');
   assert.equal(await page.locator('#mobileOverview').isVisible(),true,'Drawer must not replace the current page');
   await page.keyboard.press('Escape');
   await drawer.waitFor({state:'hidden'});
   await hamburger.click();
   await drawer.locator('[data-open-mobile-view="alerts"]').click();
   await drawer.waitFor({state:'hidden'});
   assert.equal(await page.locator('body').getAttribute('data-mobile-view'),'alerts');
   await hamburger.click();
   await drawer.locator('[data-open-mobile-view="updates"]').click();
   await page.locator('#mobileBackHome').click();
   assert.equal(await page.locator('body').getAttribute('data-mobile-view'),'alerts','Back restores the previous screen');
   await page.locator('#mobileBackHome').click();
   assert.equal(await page.locator('#mobileOverview').isVisible(),true);
   assert.equal(await page.locator('#mobileOverview [data-open-mobile-view="settings"], #mobileMenuPage [data-open-mobile-view="settings"], [data-hs-side="settings"]').count(),0, 'Settings must no longer appear outside Profile');
   for(const view of ['camera','recordings','cloud']){
    await hamburger.click();
    await drawer.locator('[data-open-mobile-view="'+view+'"]').click();
    assert.equal(await page.locator('body').getAttribute('data-mobile-view'),view);
    assert.equal(await page.locator('#mobileOverview').isVisible(),false);
    assert.equal(await originalVideo.evaluate(node=>node===document.getElementById('video')),true,'Navigation must preserve the real video element');
    if(view==='cloud')assert.equal(await page.locator('#dvrCard').isVisible(),false,'Cloud must not include the player');
    if(view==='recordings')assert.equal(await page.locator('#mobileRecordingStorage').isVisible(),false,'Archive must not include storage settings');
    await shot('05-real-'+view);
    await page.locator('#mobileBackHome').click();
   }
   await page.locator('.hsTabBar [data-hs-tab="menu"]').click();
   assert.equal(await page.locator('#mobileMenuPage').isVisible(),true);
   assert.equal(await page.locator('#mobileOverview').isVisible(),false,'Menu replaces dashboard instead of overlaying it');
   assert.equal(await page.locator('#mobileMenuPage .mobileFunctionLinks').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2,'More has two columns of tiles');
   assert.equal(await page.locator('#mobileMenuPage .mobileMenuTileIcon').count(),await page.locator('#mobileMenuPage .mobileFunctionLinks > button').count(),'Every tool card has an icon');
   await shot('06-menu');
   for(const view of ['appearance','updates','playback']){
    await page.locator('#mobileMenuPage [data-open-mobile-view="'+view+'"]').click();
    assert.equal(await page.locator('body').getAttribute('data-mobile-view'),view);
    assert.equal(await page.locator('#mobileMenuPage').isVisible(),false);
    assert.equal(await page.locator('#mobileOverview').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Function page must not overflow the phone');
    await shot('07-'+view);
    await page.locator('#mobileBackHome').click();
    assert.equal(await page.locator('#mobileMenuPage').isVisible(),true,'Back returns to More');
   }
   await page.locator('.hsTabBar [data-hs-tab="home"]').click();
   assert.equal(await page.locator('#mobileOverview').isVisible(),true);
   // Profile is opened from the menu ("Więcej"), as in the owner's design.
   await page.locator('.hsTabBar [data-hs-tab="menu"]').click();
   await page.locator('#mobileMenuPage [data-open-mobile-profile]').click();
   await page.locator('.accountDialog').waitFor({state:'visible'});
   assert.equal(await page.locator('.accountDialog .profileDetails > div').first().evaluate(el=>getComputedStyle(el).display),'grid','Mobile profile data uses a balanced two-column row');
   assert.equal(await page.locator('.accountDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Mobile profile does not scroll sideways');
   await page.locator('.accountDialog .profileSettingsTab').click();
   await page.locator('#mobileSettingsHome').waitFor({state:'visible'});
   assert.equal(await originalVideo.evaluate(node=>node===document.getElementById('video')),true,'Profile navigation must preserve the camera node');
   assert.equal(await page.locator('#mobileSettingsHome .mobileSettingCategories > *').count(),7);
   await page.locator('#mobileSettingsHome [data-setting-section="image"]').click();
   await page.locator('.mobileMediaTabs [data-setting-section="sound"]').click();
   assert.equal(await page.locator('body').getAttribute('data-mobile-settings'),'sound');
   await page.locator('.mobileSettingsBack').click();
   await shot('08-program-settings-from-profile');
   await hamburger.click();
   const logout=drawer.getByRole('button',{name:'Wyloguj się',exact:true});
   await logout.waitFor({state:'visible'});
   const logoutBox=await logout.boundingBox();
   assert.ok(logoutBox && logoutBox.y >= 0 && logoutBox.y+logoutBox.height <= height, 'Logout is visible without scrolling the drawer '+JSON.stringify({width,height,logoutBox}));
   page.once('dialog',dialog=>dialog.dismiss());
   await logout.click();
   assert.equal(signouts,0,'Cancelling logout keeps the current session');
   await hamburger.click();
   page.once('dialog',dialog=>dialog.accept());
   await logout.click();
   await page.waitForURL(url=>url.pathname.endsWith('/panel.html')&&url.searchParams.get('auth')==='login');
   await page.getByRole('heading',{name:'Wybierz konto'}).waitFor();
   assert.equal(signouts,1,'One confirmed logout ends this session only');
   assert.equal(await page.locator('#publicHome').isVisible(),false,'Logout returns to account selection rather than the public homepage');
   assert.equal(await page.locator('#app').isVisible(),false,'Signed-out visitor cannot see the panel');
   assert.deepEqual(errors,[]);
   console.log(`PASS ${width}x${height}: real home/login, wrong and correct PIN, single live window and three tabs, separate menu/cloud/settings, one bottom navigation, profile and preserved video node`);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
