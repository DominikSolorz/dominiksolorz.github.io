const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  try {
    const page=await browser.newPage();
    await page.route('https://rewind.test/**',async route=>{
      const pathname=new URL(route.request().url()).pathname;
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><main id="stage"></main>'});
      if(!['/core/live-rewind.mjs','/live-rewind-ui.mjs'].includes(pathname))return route.abort();
      return route.fulfill({contentType:'text/javascript',body:await fs.readFile('kamera'+pathname,'utf8')});
    });
    await page.goto('https://rewind.test/');
    await page.evaluate(async()=>{
      const {createLocalRewindStore,createRewindSession}=await import('/core/live-rewind.mjs');
      const {mountLiveRewind}=await import('/live-rewind-ui.mjs');
      const since=1_000_000;
      let now=since;
      const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
      const ctx=canvas.getContext('2d');let count=0;
      const stream=canvas.captureStream(10);
      const frame=()=>{ctx.fillStyle=count++%2?'#a00':'#002';ctx.fillRect(0,0,160,90);};
      frame();const ticker=setInterval(frame,100);
      const record=new MediaRecorder(stream);let started=0,stopped=0,chunks=0;
      record.onstart=()=>started++;record.onstop=()=>stopped++;record.ondataavailable=event=>{if(event.data.size)chunks++;};
      record.start(120);
      const rewind=createRewindSession({store:createLocalRewindStore(),now:()=>now});
      await rewind.clearAbandoned();
      for(const sec of [1000,1300,1600,1720]){
        now=sec*1000;
        rewind.begin(since); // same recorder clock when a file rotates
        if(!rewind.capture(now,canvas.toDataURL('image/jpeg',.4)))throw Error('capture rejected');
        while((await rewind.read()).to!==sec)await new Promise(r=>setTimeout(r,10));
      }
      const ui=mountLiveRewind({target:document.getElementById('stage'),read:at=>rewind.read(at)});
      ui.setAvailable(true);
      window.fixture={rewind,ui,readRecorder:()=>({started,stopped,chunks,state:record.state,stream:stream.active}),
        cleanup(){rewind.clear();record.stop();clearInterval(ticker);stream.getTracks().forEach(x=>x.stop());}};
    });
    await page.waitForFunction(()=>window.fixture.readRecorder().chunks>0);
    const start=await page.evaluate(()=>window.fixture.readRecorder());
    const slider=page.locator('.hsLiveRewind input');
    await slider.waitFor({state:'visible'});
    assert.equal(await slider.getAttribute('min'),'1000');
    assert.equal(await slider.getAttribute('max'),'1720');
    await slider.fill('1000');
    await page.locator('.hsLiveRewindPicture').waitFor({state:'visible'});
    await page.waitForFunction(n=>window.fixture.readRecorder().chunks>n,start.chunks);
    const active=await page.evaluate(()=>window.fixture.readRecorder());
    assert.equal(active.started,1);assert.equal(active.stopped,0);
    assert.equal(active.state,'recording');assert.equal(active.stream,true);
    await page.getByRole('button',{name:'Na żywo'}).click();
    assert.equal(await page.locator('.hsLiveRewindPicture').isVisible(),false);
    assert.equal(await page.evaluate(()=>window.fixture.readRecorder().state),'recording');
    await page.evaluate(()=>window.fixture.cleanup());
    console.log('PASS: IndexedDB, 12-minute virtual timeline, exact frame, no recorder restart');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
