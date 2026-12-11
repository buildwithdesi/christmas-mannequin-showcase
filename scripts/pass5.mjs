// Pass 5 (fix pass 4) verification: durag correction on all plates, the
// Durag Studio (back angle, switching, macro detail), and the camera arm
// (focus landings must be unchanged by the arc).
// Usage: node scripts/pass5.mjs [baseUrl]  (baseUrl includes the subpath, no trailing slash)
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] || 'http://localhost:8085/christmas-mannequin-showcase';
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
  const ready = await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: `screenshots/${name}.png`, timeout: 90000 });
  console.log('shot', name, 'ready:', ready, 'errors:', errors);
  await page.close();
  return ready && errors === 0;
}

let ok = true;
// Front scene: corrected durag (no chest tails), day + night, both sizes
ok &= await shoot({ width: 1920, height: 950 }, 'v5-day-1920', '/?screenshot=1');
ok &= await shoot({ width: 1920, height: 950 }, 'v5-night-1920', '/?screenshot=1&mood=night');
ok &= await shoot({ width: 1600, height: 900 }, 'v5-day-1600', '/?screenshot=1');
// Camera arm regression: focus landings must be exact after the arc change
ok &= await shoot({ width: 1920, height: 950 }, 'v5-focus-shoes-1920', '/?screenshot=1&focus=shoes');
ok &= await shoot({ width: 1920, height: 950 }, 'v5-focus-top-1920', '/?screenshot=1&focus=top');
ok &= await shoot({ width: 1920, height: 950 }, 'v5-focus-head-1920', '/?screenshot=1&focus=head');
// Durag Studio: back angle (royal), a switched durag (kente), macro detail
ok &= await shoot({ width: 1920, height: 950 }, 'v5-studio-royal-1920', '/?screenshot=1&durag=royal', 3800);
ok &= await shoot({ width: 1920, height: 950 }, 'v5-studio-kente-1920', '/?screenshot=1&durag=kente', 3800);
ok &= await shoot({ width: 1600, height: 900 }, 'v5-studio-royal-1600', '/?screenshot=1&durag=royal', 3800);
ok &= await shoot({ width: 1920, height: 950 }, 'v5-duragdetail-royal-1920', '/?screenshot=1&detail=royal', 3400);
ok &= await shoot({ width: 1920, height: 950 }, 'v5-duragdetail-kente-1920', '/?screenshot=1&detail=kente', 3400);
// Phone: front rest, studio, macro detail
ok &= await shoot({ width: 390, height: 844 }, 'v5-phone-day', '/?screenshot=1');
ok &= await shoot({ width: 390, height: 844 }, 'v5-phone-studio', '/?screenshot=1&durag=royal', 3800);
ok &= await shoot({ width: 390, height: 844 }, 'v5-phone-duragdetail', '/?screenshot=1&detail=royal', 3400);
await browser.close();
console.log(ok ? 'PASS5 VERIFY OK' : 'PASS5 VERIFY HAD PROBLEMS');
