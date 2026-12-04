import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, copyFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const sdkUrl='https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.21.tgz';
const sdkHash='4ee84a1fe72b79dab8ccb92c19b62b9ef27568b21631ce6bd141f0cf1cea978047102270200a0147ad59aeac06396e99992048cd4d6de15b4a8fc85bc4568a78';
const modelUrl='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelHash='64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
const files = [
  'vision_bundle.cjs',
  'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm',
  'wasm/vision_wasm_nosimd_internal.js', 'wasm/vision_wasm_nosimd_internal.wasm',
];
async function pinned(url, algorithm, hash) {
  const request = await fetch(url, { signal: AbortSignal.timeout(90_000), redirect: 'error' });
  if (!request.ok) throw new Error('Face asset download failed: '+request.status);
  const bytes = Buffer.from(await request.arrayBuffer());
  if (createHash(algorithm).update(bytes).digest('hex') !== hash) throw new Error('Face asset digest mismatch.');
  return bytes;
}
if (!process.argv[2]) throw new Error('Pass the Windows Panel/face-local/vendor output path.');
const target = resolve(process.argv[2]);
const stage = await mkdtemp(join(tmpdir(), 'hs-face-assets-'));
try {
  const [sdk, model] = await Promise.all([pinned(sdkUrl,'sha512',sdkHash), pinned(modelUrl,'sha256',modelHash)]);
  await writeFile(join(stage,'package.tgz'), sdk);
  execFileSync('tar', ['-xzf', join(stage,'package.tgz'), ...files.map(x=>'package/'+x)], {cwd:stage});
  for (const name of files) {
    const dest = join(target, name.replace(/bundle\.cjs$/, 'bundle.js'));
    await mkdir(dirname(dest),{recursive:true});
    await copyFile(join(stage, 'package',name), dest);
  }
  await writeFile(join(target,'face_landmarker.task'), model);
} finally { await rm(stage, { recursive:true, force:true }); }
