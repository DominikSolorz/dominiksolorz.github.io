import {mkdir,copyFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {guestDeploymentMode} from '../../neon/prototypes/guest-db/guest-deployment-config.mjs';
export const guestPreviewRoutes=['issue','accept','revoke','permissions','live-grant','turn'];
export async function buildGuestPreviewFunctions(root,env=process.env){
  if(!guestDeploymentMode(env))return [];
  const output=resolve(root,'.vercel/output/functions/guest');
  await mkdir(output,{recursive:true});
  const source=resolve(root,'neon/prototypes/guest-db/guest-vercel.mjs');
  const first=resolve(output,guestPreviewRoutes[0]+'.func');
  await mkdir(first,{recursive:true});
  const bundle=resolve(first,'index.cjs');
  await build({entryPoints:[source],outfile:bundle,bundle:true,platform:'node',format:'cjs',target:'node22',
    sourcemap:false,logLevel:'warning',footer:{js:'module.exports = module.exports.default;'}});
  for(const name of guestPreviewRoutes){
    const dir=resolve(output,name+'.func');
    await mkdir(dir,{recursive:true});
    if(dir!==first)await copyFile(bundle,resolve(dir,'index.cjs'));
    await writeFile(resolve(dir,'.vc-config.json'),JSON.stringify({
      runtime:'nodejs22.x',handler:'index.cjs',launcherType:'Nodejs',maxDuration:15,shouldAddHelpers:false,
    })+'\n');
  }
  return guestPreviewRoutes;
}
