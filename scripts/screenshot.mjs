// Screenshot verification using playwright-core + the locally cached Chromium headless shell.
// Usage: node scripts/screenshot.mjs [baseUrl]
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://localhost:4173';
const cache = join(homedir(), '.cache/ms-playwright');
const shellDir = readdirSync(cache).find(d => d.startsWith('chromium_headless_shell'));
if (!shellDir) { console.error('No chromium headless shell in playwright cache'); process.exit(1); }
const exe = join(cache, shellDir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
if (!existsSync(exe)) { console.error('Headless shell binary missing at ' + exe); process.exit(1); }

const shots = [
  ['day-wedem', '/?screenshot=1'],
  ['night-wedem', '/?screenshot=1&mood=night'],
  ['night-kente', '/?screenshot=1&mood=night&top=kente'],
  ['detail-bred', '/?screenshot=1&detail=bred'],
  ['detail-concord-night', '/?screenshot=1&mood=night&detail=concord'],
  ['studio', '/?screenshot=1&studio=1'],
  ['split', '/?screenshot=1&split=1'],
];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE:', m.text()); });
for (const [name, path] of shots) {
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).catch(() => console.error('not ready:', name));
  await page.waitForTimeout(1400); // let crossfades/zoom settle
  await page.screenshot({ path: `screenshots/${name}.png` });
  console.log('shot', name);
}
await browser.close();
console.log('DONE');
