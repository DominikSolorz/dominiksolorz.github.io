import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const file = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const [template, page, desktopRaw, theme] = await Promise.all([
  file('design/marketing/pobierz.html'),
  file('kamera/pobierz.html'),
  file('kamera/desktop-update.json'),
  file('kamera/tech-theme.css'),
]);
// The Windows checkout may use CRLF while the generator writes LF.
// Compare the actual CSS bytes after normalizing line endings only.
const style = html => html.match(/<style>([\s\S]*?)<\/style>/)?.[1].replace(/\r\n/g, '\n');
const downloadStyle = style(template);

test('style parity ignores Windows line endings but not a changed declaration', () => {
  const lf = '<style>\n.card{color:#ff2947}\n</style>';
  const crlf = lf.replace(/\n/g, '\r\n');
  assert.equal(style(crlf), style(lf));
  assert.notEqual(style(crlf.replace('#ff2947', '#27e9e3')), style(lf));
});

test('download palette uses the current red brand on every primary platform action', () => {
  assert.ok(downloadStyle);
  assert.equal(style(page), downloadStyle, 'the checked-in generated page must include its template CSS');
  assert.match(theme, /--hs-red2:\s*#ff2947\b/i);
  assert.match(downloadStyle, /--download-accent:\s*var\(--hs-red2,#ff2947\)/i);
  assert.match(downloadStyle, /\.hsDownloads \.mktButton:not\(\.mktButtonQuiet\)\{background:linear-gradient\(180deg,#d51b34,#ad0c23\)/i);
  assert.doesNotMatch(downloadStyle, /#(?:27e9e3|3bf1e7|3e6e7c|183743|08131e)/i, 'old teal design must not override red');
});

test('the download page keeps platform links, current manifest metadata, and the Android installer module', () => {
  const desktop = JSON.parse(desktopRaw);
  for (const id of ['windows', 'android', 'ios']) {
    assert.match(page, new RegExp('<section id="' + id + '" class="downloadCard"'));
  }
  assert.ok(page.includes('href="downloads/HOME-SECURITY-Desktop-Setup-' + desktop.version + '.exe" download'));
  assert.ok(page.includes('name="home-security-desktop" content="' + desktop.version + '"'));
  assert.match(page, /id="android-apk" href="https:\/\/github\.com\/[^"]+\.apk"/);
  assert.match(page, /id="android-install"/);
  assert.match(page, /src="android-install\.mjs\?v=\d+"/);
  assert.match(page, /id="open-browser-panel" href="panel\.html\?konto=neon&amp;panel=owner"/);
});


test('APK, browser on Neon and optional PWA are distinct choices', () => {
  for (const html of [template, page]) {
    assert.match(html, /id="open-browser-panel" href="panel\.html\?konto=neon&amp;panel=owner">Otwórz w przeglądarce/);
    assert.match(html, /id="android-apk" href="[^"]+" download=/);
    assert.match(html, /Ten APK nie obsługuje kont Neon/);
    assert.match(html, /<button[^>]+id="android-install" type="button"/);
    assert.doesNotMatch(html, /Otwórz panel w Chrome na telefonie|instalacja nie pojawi się automatycznie/);
    assert.match(html, /href="panel\.html\?konto=neon&amp;panel=owner">Otwórz panel iPhone/);
  }
});
