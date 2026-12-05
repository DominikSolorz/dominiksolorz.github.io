// The directory is deliberately independent of the app, account client and welcome book.
import {readFile} from 'node:fs/promises';
const source=new URL('../design/marketing/',import.meta.url);
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export async function buildSiteDirectory({origin,build,desktop}){
 const {links,groups,keys,languages}=JSON.parse(await readFile(new URL('site-directory.json',source),'utf8'));
 const css=await readFile(new URL('site-directory.css',source),'utf8');
 const names=keys.split(' ');
 const dictionary=Object.fromEntries(Object.entries(languages).map(([lang,row])=>{
  const values=row.split('|');
  if(values.length!==names.length||values.some(v=>!v.trim()))throw Error('Incomplete directory language: '+lang);
  return [lang,Object.fromEntries(names.map((key,i)=>[key,values[i]]))];
 }));
 for(const [key,href] of Object.entries(links)){
  if(!dictionary.pl[key]||!/^\.(?:\/)$|^[a-z0-9/-]+\.html(?:\?[a-z0-9=&-]+)?$/.test(href))throw Error('Invalid directory link: '+key);
 }
 const pl=dictionary.pl;
 const text=key=>'<span data-directory-text="'+key+'">'+esc(pl[key])+'</span>';
 const groupsHtml=Object.entries(groups).map(([kind,items])=>'<section aria-labelledby="dir-'+kind+'"><h2 id="dir-'+kind+'">'+text(kind)+'</h2><ul>'+items.map(key=>{
  if(!Object.hasOwn(links,key))throw Error('Unknown directory link: '+key);
  return '<li><a href="'+esc(links[key])+'">'+text(key)+'<span aria-hidden="true">↗</span></a></li>';
 }).join('')+'</ul></section>').join('\n');
 const json=JSON.stringify(dictionary).replaceAll('<','\\u003c');
 return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#111a17"><meta name="robots" content="index,follow"><meta name="home-security-build" content="${esc(build)}"><meta name="home-security-desktop" content="${esc(desktop)}"><title>${pl.title} — HOME SECURITY</title><meta name="description" content="${esc(pl.intro)}"><link rel="canonical" href="${esc(origin)}spis-podstron.html"><link rel="icon" href="icons/kamera-192.svg" type="image/svg+xml"><style>${css}</style></head>
<body><main id="spis-podstron"><header><div class="bar"><a href="./"><span aria-hidden="true">←</span>${text('home')}</a><label><span>Język / Language</span><select id="directoryLanguage" disabled><option value="pl" lang="pl">Polski</option><option value="en" lang="en">English</option><option value="de" lang="de">Deutsch</option><option value="fr" lang="fr">Français</option><option value="es" lang="es">Español</option><option value="uk" lang="uk">Українська</option></select></label></div><h1>${text('title')}</h1><p>${text('intro')}</p></header>
<div class="grid">${groupsHtml}</div></main>
<script data-directory-language>(()=>{const words=${json};const select=document.getElementById('directoryLanguage');const own=value=>Object.hasOwn(words,value);const paint=lang=>{const row=words[lang];for(const node of document.querySelectorAll('[data-directory-text]'))node.textContent=row[node.dataset.directoryText];document.documentElement.lang=lang;document.title=row.title+' — HOME SECURITY';select.value=lang;};let saved='';try{saved=localStorage.getItem('hs-public-language')||'';}catch{}const requested=new URLSearchParams(location.search).get('lang');paint(own(requested)?requested:own(saved)?saved:'en');select.disabled=false;select.addEventListener('change',()=>{if(!own(select.value))return;paint(select.value);try{localStorage.setItem('hs-public-language',select.value);}catch{}});})();</script>
</body></html>\n`;
}
