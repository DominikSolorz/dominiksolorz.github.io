import { execFileSync } from 'node:child_process';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtemp } from 'node:fs/promises';

const directory = fileURLToPath(new URL('./dist/', import.meta.url));
const generator = fileURLToPath(new URL('../public-site/build.mjs', import.meta.url));
const verify = fileURLToPath(new URL('../public-site/verify.mjs', import.meta.url));
const origin = 'https://home-security-www-preview.goldservicepoland.workers.dev';
const imageCache = await mkdtemp(join(tmpdir(), 'hs-preview-images-'));

// Require a clean output directory so stale files cannot reappear in the preview.
await mkdir(directory);
execFileSync(process.execPath, [generator, directory, imageCache], {
  env: { ...process.env, PUBLIC_SITE_ORIGIN: origin },
  stdio: 'inherit',
});
execFileSync(process.execPath, [verify, directory], { stdio: 'inherit' });

const config = JSON.parse(await readFile(join(directory, 'vercel.json'), 'utf8'));
const baseline = config.headers[0].headers
  .filter(({ key }) => !['Strict-Transport-Security', 'Cache-Control'].includes(key))
  .map(({ key, value }) => `  ${key}: ${value}`);
await writeFile(join(directory, '_headers'), [
  '/*',
  ...baseline,
  '  X-Robots-Tag: noindex, nofollow',
  '  Cache-Control: no-store',
  '',
].join('\n'));
await writeFile(join(directory, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
for (const name of ['vercel.json', 'public-build.json', 'kamera/sitemap.xml']) {
  await unlink(join(directory, name));
}
