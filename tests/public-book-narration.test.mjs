import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
const dir=new URL('../kamera/book-narration/',import.meta.url);
const read=name=>readFile(new URL(name,dir),'utf8');

test('each public book has Henry recordings and ordered timestamps in all six languages',async()=>{
 const manifest=JSON.parse(await read('manifest-v1.json'));
 assert.equal(manifest.voice,'Henry');
 const tracks=Object.keys(manifest.tracks);
 assert.equal(tracks.length,30);
 for(const book of ['polityka-prywatnosci','rodo','regulamin','zasady-korzystania','instrukcja']){
  for(const lng of ['pl','en','de','fr','es','uk']){
   const name=book+'-'+lng;
   assert.ok(tracks.includes(name),name);
   assert.ok((await stat(new URL(name+'.m4a',dir))).size>10000,name);
   const pages=JSON.parse(await read(name+'.json'));
   assert.ok(pages.length>2,name);
   let last=0;
   assert.ok(pages.every(p=>Array.isArray(p.lines)&&Array.isArray(p.cues)&&p.lines.length===p.cues.length),name);
   for(const [hash,from,to,words] of pages.flatMap(p=>p.cues)){
    assert.match(hash,/^[0-9a-f]{1,8}$/);
    // Word boundaries from the provider may touch the preceding normalized line.
    assert.ok(from>=last-180&&to>=from,name);
    assert.ok(words.length>0&&words.every(([t,c],i)=>Number.isInteger(t)&&Number.isInteger(c)&&(i===0||c>words[i-1][1])),name);
    last=to;
   }
  }
 }
});

test('editorial narratives are separate from the legal document and uses verified cue sheets',async()=>{
 const manifest=JSON.parse(await read('editorial/manifest-v1.json'));
 assert.deepEqual(manifest.languages,['pl','en','de','fr','es','uk']);
 assert.equal(Object.keys(manifest.tracks).length,12);
 for(const track of Object.keys(manifest.tracks)){
  assert.match(track,/^(?:[a-z-]+-pl|rodo-es|jak-dziala-(?:pl|en|de|fr|es|uk))$/);
  const editorial=JSON.parse(await read('editorial/'+track+'.json'));
  if(track.startsWith('jak-dziala-'))assert.equal(editorial.length,4,track);
  else{
   const original=JSON.parse(await read(track+'.json'));
   assert.equal(editorial.length,original.length,track);
   assert.notDeepEqual(editorial[0].lines,original[0].lines,track);
  }
  assert.ok(editorial.every(({lines,cues})=>lines.length>=1&&cues.length===lines.length),track);
  assert.ok((await stat(new URL('editorial/'+track+'.m4a',dir))).size>10000,track);
 }
});
