// Micro-fix verification: rest-frame lift + bottom-left thumbnail row.
// Shoes must sit fully visible, clear of the thumbnail row, at rest.
// Usage: node scripts/microfix.mjs [baseUrl]  (baseUrl includes the subpath, no trailing slash)
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://localhost:8083/christmas-mannequin-showcase';
const cache = join(homedir(), '.cache/ms-playwright');
const shellDir = readdirSync(cache).find(d => d.startsWith('chromium_headless_shell'));
if (!shellDir) { console.error('No chromium headless shell in playwright cache'); process.exit(1); }
const exe = join(cache, shellDir, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
if (!existsSync(exe)) { console.error('Headless shell binary missing at ' + exe); process.exit(1); }

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });

async function shoot(viewport, name, path, waitMs = 2400) {
  const page = await browser.newPage({ viewport });
  let errors = 0;
  page.on('pageerror', e => { errors++; console.error(`[${name}] PAGE ERROR:`, e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors++; console.error(`[${name}] CONSOLE:`, m.text()); } });
  await page.goto(base + path, { waitUntil: 'load' });
  const ready = await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: `screenshots/${name}.png` });
  console.log('shot', name, 'ready:', ready, 'errors:', errors);
  await page.close();
  return ready && errors === 0;
}

let ok = true;
// Required: rest Day + Night at 1920x950 and 1600x900
ok &= await shoot({ width: 1920, height: 950 }, 'v4-day-1920', '/?screenshot=1');
ok &= await shoot({ width: 1920, height: 950 }, 'v4-night-1920', '/?screenshot=1&mood=night');
ok &= await shoot({ width: 1600, height: 900 }, 'v4-day-1600', '/?screenshot=1');
ok &= await shoot({ width: 1600, height: 900 }, 'v4-night-1600', '/?screenshot=1&mood=night');
// Regression: focus-shoes framing must be untouched; detail view untouched
ok &= await shoot({ width: 1920, height: 950 }, 'v4-focus-shoes-1920', '/?screenshot=1&focus=shoes');
ok &= await shoot({ width: 1920, height: 950 }, 'v4-detail-bred-1920', '/?screenshot=1&detail=bred', 2800);
await browser.close();
console.log(ok ? 'MICROFIX VERIFY OK' : 'MICROFIX VERIFY HAD PROBLEMS');
