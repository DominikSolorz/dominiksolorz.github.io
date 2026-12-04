// Keep published fallbacks in the HTML and recheck the release on download intent.
export function installerFor(manifest){
  if(!/^\d+\.\d+\.\d+$/.test(manifest?.version||''))throw Error('Nieprawidłowa wersja instalatora');
  return new URL(`./downloads/HOME-SECURITY-Desktop-Setup-${manifest.version}.exe`,import.meta.url).href;
}

export function androidInstallerFor(manifest){
  if(!manifest?.enabled||manifest.packageName!=='pl.solorz.homesecurity'||
    !/^\d+\.\d+\.\d+$/.test(manifest.versionName||'')||
    !/^[0-9a-f]{64}$/i.test(manifest.sha256||''))throw Error('Nieprawidłowe wydanie APK');
  const expected=`https://github.com/DominikSolorz/dominiksolorz.github.io/releases/download/android-${manifest.versionName}/HOME-SECURITY-Android-${manifest.versionName}.apk`;
  if(manifest.url!==expected)throw Error('Nieprawidłowe źródło APK');
  return expected;
}

async function latestManifest(name){
  const url=new URL(name,import.meta.url);
  url.searchParams.set('check',String(Date.now()));
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Sprawdzenie instalatora nie powiodło się');
  return response.json();
}

function mountReleaseLink(link,manifestName,resolve,updateLabel){
  const releaseLabel=link.nextElementSibling;
  link.addEventListener('click',async event=>{
    event.preventDefault();
    let status=link.nextElementSibling;
    if(!status?.classList.contains('installerDownloadStatus')){
      status=document.createElement('small');status.className='installerDownloadStatus';status.setAttribute('role','status');link.after(status);
    }
    status.textContent='Sprawdzam najnowszy instalator…';
    try{
      const manifest=await latestManifest(manifestName),href=resolve(manifest);
      link.href=href;
      updateLabel(manifest,releaseLabel);
      status.textContent='Pobieranie najnowszej wersji…';
      window.location.assign(href);
    }catch{status.textContent='Nie udało się sprawdzić najnowszej wersji. Sprawdź połączenie i spróbuj ponownie.';}
  });
}

export function mountInstallerDownloads(){
  const windows=[...document.querySelectorAll('a[href*="downloads/HOME-SECURITY-Desktop-Setup-"]')];
  for(const link of windows){
    mountReleaseLink(link,'./desktop-update.json',installerFor,(manifest,label)=>{
      link.title=`Pobierz HOME SECURITY ${manifest.version} dla Windows`;
      if(label?.matches('p')&&label.textContent.includes('Windows x64')) {
        label.textContent=label.textContent.replace(/\b\d+\.\d+\.\d+\b/,manifest.version);
      }
    });
  }
  const android=document.getElementById?.('android-apk');
  if(android)mountReleaseLink(android,'./android-update.json',androidInstallerFor,manifest=>{
    const label=document.getElementById('android-apk-info');
    if(label)label.textContent=label.textContent.replace(/\b\d+\.\d+\.\d+\b/,manifest.versionName);
  });
}

if(typeof document!=='undefined')mountInstallerDownloads();
