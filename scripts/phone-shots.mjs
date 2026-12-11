import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const base = 'http://localhost:8082/christmas-mannequin-showcase';
const cache = join(homedir(), '.cache/ms-playwright');
const shellDir = readdirSync(cache).find(d => d.startsWith('chromium_headless_shell'));
const exe = join(cache, shellDir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
if (!existsSync(exe)) { console.error('no shell'); process.exit(1); }
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
for (const [name, path, wait] of [
  ['v3-phone-day', '/?screenshot=1', 2400],
  ['v3-phone-focus-shoes', '/?screenshot=1&focus=shoes', 2400],
  ['v3-phone-night', '/?screenshot=1&mood=night', 2400],
  ['v3-phone-detail', '/?screenshot=1&detail=bred', 2800],
]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let errors = 0;
  page.on('pageerror', e => { errors++; console.error(name, 'PAGE ERROR:', e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors++; console.error(name, 'CONSOLE:', m.text()); } });
  await page.goto(base + path, { waitUntil: 'load' });
  const ready = await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `screenshots/${name}.png` });
  console.log('shot', name, 'ready:', ready, 'errors:', errors);
  await page.close();
}
await browser.close();
console.log('DONE');
