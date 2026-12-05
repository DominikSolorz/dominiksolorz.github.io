// Rebuild checked-in delivery assets without editing any translation.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {welcomeTranslations} from '../kamera/welcome-translations.mjs';
import {howBookTranslations} from '../kamera/how-book-translations.mjs';
const dir=new URL('../kamera/language-packs/',import.meta.url);
const {source,languages}=JSON.parse(await readFile(new URL('../kamera/language-pack.json',import.meta.url),'utf8'));
await mkdir(dir,{recursive:true});
for(const lang of ['en','de','fr','es','uk']){
 const values=languages[lang];
 if(!Array.isArray(values)||values.length!==source.length)throw Error('Invalid public language pack: '+lang);
 const welcome=welcomeTranslations[lang];
 const keys=howBookTranslations.pl, translated=howBookTranslations[lang];
 if(!welcome||translated?.length!==keys.length)throw Error('Missing book translations: '+lang);
 const guide=Object.fromEntries(keys.map((key,i)=>[key,translated[i]]));
 guide[keys[0]+' — HOME SECURITY']=translated[0]+' — HOME SECURITY';
 await writeFile(new URL(lang+'.json',dir),JSON.stringify({lang,source,values,welcome,guide})+'\n');
}
