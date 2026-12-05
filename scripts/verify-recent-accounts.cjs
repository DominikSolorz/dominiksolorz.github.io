// Browser regression: all network traffic is intercepted; no real user, camera or login.
const { chromium } = require('playwright');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }),
    headless: true, args: ['--no-sandbox'],
  });
  const click = (p, label) => p.getByRole('button', { name: label, exact: true }).click();
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
      const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
      await page.addInitScript(() => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', 'true');
        localStorage.setItem('hs-recent-accounts-v1-neon', JSON.stringify({
          entries: ['first@example.test', 'second@example.test'].map(email => ({
            email, method: 'google', at: Date.now(),
          })),
        }));
      });
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.hostname === 'esm.sh' && url.pathname.includes('@neon/neon-js')) {
          return route.fulfill({ contentType: 'text/javascript', body: `
            export function createClient() {
              return { schema: () => ({ from(){}, rpc(){} }), auth: {
                getUser: async () => ({ data: { user: null }, error: null }),
                onAuthStateChange: () => {},
                signInWithOAuth: async (o) => {
                  window.fixtureOAuth = o;
                  return { data: {}, error: null };
                },
              }};
            }` });
        }
        if (url.hostname !== 'example.test' || !url.pathname.startsWith('/kamera/')) return route.abort();
        const file = join(__dirname, '..', url.pathname);
        return existsSync(file) ? route.fulfill({ path: file }) : route.abort();
      });
      await page.goto('https://example.test/kamera/panel.html?auth=login&konto=neon');
      await page.getByRole('heading', { name: 'Wybierz konto' }).waitFor();
      assert.equal(await page.locator('#publicHome').isVisible(), false);
      assert.equal(await page.locator('#app').isVisible(), false);
      await click(page, 'first@example.test');
      await page.waitForFunction(() => window.fixtureOAuth?.provider === 'google');
      const selected = await page.evaluate(() => JSON.parse(sessionStorage.getItem('hs-google-choice-v1')));
      assert.equal(selected.email, 'first@example.test');
      assert.equal(await page.locator('#lock').isVisible(), false, 'Picking a hint is not signing in');
      await click(page, 'Wróć do zapisanych kont');
      await click(page, 'Usuń konto first@example.test z listy');
      await page.reload();
      await page.getByRole('button', { name: 'second@example.test', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'first@example.test', exact: true }).count(), 0);
      await click(page, 'Użyj innego konta');
      await page.locator('#rememberRecentAccounts').uncheck();
      await page.reload();
      assert.equal(await page.locator('#rememberRecentAccounts').isChecked(), false);
      assert.equal(await page.getByRole('heading', { name: 'Wybierz konto' }).isVisible(), false);
      await page.close();
      console.log('PASS: saved account selection, forgetting, shared-device opt-out, no PIN bypass', viewport);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
