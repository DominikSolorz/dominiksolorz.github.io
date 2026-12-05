import {mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {guestDeploymentMode} from '../guest-api/guest-deployment-config.mjs';
export const guestProductionRoutes=['issue','accept','revoke','permissions','live-grant','turn'];
export async function buildGuestProductionFunctions(root,env=process.env){
  const output=resolve(root,'.vercel/output/functions/guest');
  await rm(output,{recursive:true,force:true});
  if(!guestDeploymentMode(env))return [];
  await mkdir(output,{recursive:true});
  const source=resolve(root,'hosting/guest-api/guest-vercel.mjs');
  const first=resolve(output,guestProductionRoutes[0]+'.func');
  await mkdir(first,{recursive:true});
  const bundle=resolve(first,'index.cjs');
  await build({entryPoints:[source],outfile:bundle,bundle:true,platform:'node',format:'cjs',target:'node22',
    sourcemap:false,logLevel:'warning',footer:{js:'module.exports = module.exports.default;'}});
  for(const name of guestProductionRoutes){
    const dir=resolve(output,name+'.func');
    await mkdir(dir,{recursive:true});
    if(dir!==first)await copyFile(bundle,resolve(dir,'index.cjs'));
    await writeFile(resolve(dir,'.vc-config.json'),JSON.stringify({
      runtime:'nodejs22.x',handler:'index.cjs',launcherType:'Nodejs',maxDuration:15,shouldAddHelpers:false,
    })+'\n');
  }
  return guestProductionRoutes;
}
