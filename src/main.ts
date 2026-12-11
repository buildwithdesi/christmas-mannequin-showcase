import { Renderer, type StudioSettings } from './renderer';

interface Item {
  key: string; slot: string; name: string;
  price: string | null; priceNote: string; link: string | null;
  closeup: string | null; focus: [number, number];
}
interface Outfit {
  id: string; label: string;
  plates: { day: string; night: string | null };
  items: Item[];
}
interface Manifest { brand: string; outfits: Outfit[]; }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

// ---------- Studio settings (localStorage) ----------
const DEFAULTS: StudioSettings = { itemBrightness: 1, itemContrast: 1, sceneGrade: 0.5, wordmarkSize: 20, glint: 0.6 };
function loadStudio(): StudioSettings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('da-studio') || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
let studio = loadStudio();

// ---------- State ----------
let manifest: Manifest;
let outfitIdx = 1; // start on the Three Kings fit
let mood: 'day' | 'night' = 'day';
let detailItem: Item | null = null;
let lastOutfitIdx = 1;
const bag: Item[] = [];

const canvas = $<HTMLCanvasElement>('gl');
const renderer = new Renderer(canvas);
renderer.settings = studio;

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  $('ctxlost').style.display = 'flex';
});

function plateFor(o: Outfit): { url: string; shaderNight: boolean } {
  if (mood === 'night') {
    if (o.plates.night) return { url: o.plates.night, shaderNight: false };
    return { url: o.plates.day, shaderNight: true };
  }
  return { url: o.plates.day, shaderNight: false };
}

// ---------- Camera direction ----------
// Manifest focus points are image space, y DOWN (0 = top). The renderer's
// camera works in the shader's flipped space (samplePlate flips Y), so
// every focus handed to glideTo must be Y-flipped or the camera travels
// to the wrong end of the body.
const focusPt = (f: [number, number]): [number, number] => [f[0], 1 - f[1]];
// On an outfit change, glide toward the part that changed most (top first,
// then jewelry, shoes, pants), hold a beat, then settle back to the
// full-body rest frame. A sequence token cancels stale settle-backs.
let camSeq = 0;
function changedItemFocus(prev: Outfit | undefined, next: Outfit): [number, number] {
  if (!prev) return next.items.find(i => i.slot === 'top')?.focus ?? [0.5, 0.4];
  for (const slot of ['top', 'jewelry', 'shoes', 'pants']) {
    const a = prev.items.find(i => i.slot === slot);
    const b = next.items.find(i => i.slot === slot);
    if (b && (!a || a.key !== b.key)) return b.focus;
  }
  return next.items.find(i => i.slot === 'top')?.focus ?? [0.5, 0.4];
}
function glideToChangedPart(prev: Outfit | undefined, next: Outfit) {
  const seq = ++camSeq;
  renderer.glideTo(focusPt(changedItemFocus(prev, next)), 2.0, 800);
  window.setTimeout(() => { if (seq === camSeq && !detailItem) renderer.glideHome(850); }, 1150);
}

async function applyOutfit(idx: number) {
  const prev = manifest ? manifest.outfits[outfitIdx] : undefined;
  outfitIdx = ((idx % manifest.outfits.length) + manifest.outfits.length) % manifest.outfits.length;
  const o = manifest.outfits[outfitIdx];
  const { url, shaderNight } = plateFor(o);
  if (prev && prev !== o && !detailItem) glideToChangedPart(prev, o);
  await renderer.showPlate(url);
  renderer.setNight(shaderNight);
  renderSelector();
}

async function applyMood(m: 'day' | 'night') {
  mood = m;
  $('moodBtn').textContent = mood === 'day' ? 'Night' : 'Day';
  $('moodBtn').classList.toggle('active', mood === 'night');
  const o = manifest.outfits[outfitIdx];
  const { url, shaderNight } = plateFor(o);
  await renderer.showPlate(url);
  renderer.setNight(shaderNight);
}

async function openDetail(item: Item) {
  detailItem = item;
  document.body.classList.add('detail-open'); // chip/selector/thumbs/hint fade out (CSS)
  camSeq++; // detail owns the camera now; cancel any pending settle-back
  if (item.closeup) {
    renderer.texDetail = await renderer.loadTexture(item.closeup);
  } else {
    renderer.texDetail = null; // zoom into the live plate stack instead
  }
  // Deep zoom: a smooth push into the item's exact body part, ending on it
  // as the macro close-up fills the screen (Genevieve's detail move).
  renderer.glideTo(focusPt(item.focus), item.closeup ? 2.4 : 2.9, 1000);
  renderer.zoomInDetail();
  $('dSlot').textContent = item.slot;
  $('dName').textContent = item.name;
  $('dNote').textContent = `From ${manifest.outfits[outfitIdx].label}`;
  $('dSpecSlot').textContent = item.slot;
  $('dSpecPrice').textContent = item.price ?? '—';
  $('dSpecSource').textContent = item.priceNote;
  $('dLink').innerHTML = item.link ? `<a href="${item.link}" target="_blank" rel="noopener">See the real product ↗</a>` : '';
  $('fitName').textContent = item.name;
  $('detail').classList.add('open');
  syncThumbActive();
}

function closeDetail() {
  document.body.classList.remove('detail-open'); // restore chip/selector/thumbs/hint
  if (!detailItem) { $('detail').classList.remove('open'); return; }
  detailItem = null;
  renderer.zoomOutDetail();
  renderer.glideHome(850);
  $('fitName').textContent = manifest.outfits[outfitIdx].label;
  $('detail').classList.remove('open');
  syncThumbActive();
}

// ---------- Selector UI ----------
function renderSelector() {
  const list = $('outfitList');
  list.innerHTML = '';
  manifest.outfits.forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'opt' + (i === outfitIdx ? ' active' : '');
    b.textContent = o.label;
    b.onclick = () => { lastOutfitIdx = i; void applyOutfit(i); };
    list.appendChild(b);
  });
  if (!detailItem) $('fitName').textContent = manifest.outfits[outfitIdx].label;
  renderThumbs();
  const items = $('itemList');
  items.innerHTML = '';
  for (const item of manifest.outfits[outfitIdx].items) {
    const b = document.createElement('button');
    b.className = 'opt item';
    b.innerHTML = `${item.name.length > 42 ? item.name.slice(0, 42) + '…' : item.name} ${item.price ? `<span class="price">${item.price}</span>` : ''}`;
    b.title = item.name;
    b.onclick = () => void openDetail(item);
    // Hovering an item travels the camera decisively TO that part of the
    // mannequin: 2.0x centered on the item's focus point.
    b.onmouseenter = () => { if (!detailItem) { camSeq++; renderer.glideTo(focusPt(item.focus), 2.0, 800); } };
    b.onmouseleave = () => { if (!detailItem) { const seq = ++camSeq; window.setTimeout(() => { if (seq === camSeq && !detailItem) renderer.glideHome(800); }, 60); } };
    items.appendChild(b);
  }
}

// ---------- Bottom thumbnail row ----------
function renderThumbs() {
  const row = $('thumbRow');
  row.innerHTML = '';
  const outfit = manifest.outfits[outfitIdx];
  for (const item of outfit.items) {
    const b = document.createElement('button');
    b.className = 'thumb' + (detailItem === item ? ' active' : '');
    const img = item.closeup ?? outfit.plates.day;
    b.innerHTML = `<span class="im" style="background-image:url('${img}')"></span><span class="cap">${item.slot}</span>`;
    b.title = item.name;
    b.onclick = () => void openDetail(item);
    b.onmouseenter = () => { if (!detailItem) { camSeq++; renderer.glideTo(focusPt(item.focus), 2.0, 800); } };
    b.onmouseleave = () => { if (!detailItem) { const seq = ++camSeq; window.setTimeout(() => { if (seq === camSeq && !detailItem) renderer.glideHome(800); }, 60); } };
    row.appendChild(b);
  }
}
function syncThumbActive() {
  const row = $('thumbRow');
  const outfit = manifest.outfits[outfitIdx];
  [...row.children].forEach((el, i) => el.classList.toggle('active', detailItem === outfit.items[i]));
}

// ---------- Bag ----------
function renderBag() {
  $('bagCount').textContent = bag.length ? `(${bag.length})` : '';
  const el = $('bagLines');
  el.innerHTML = bag.length
    ? bag.map(i => `<div class="line">${i.name}<span>${i.price ?? '—'}</span></div>`).join('')
    : '<div class="empty">Nothing in the bag yet. Open an item and add it.</div>';
}

// ---------- Controls ----------
$('moodBtn').onclick = () => void applyMood(mood === 'day' ? 'night' : 'day');
$('randomBtn').onclick = () => randomize();
$('clearBtn').onclick = () => { void applyOutfit(0); };
$('bagBtn').onclick = () => $('bag').classList.toggle('open');
$('backBtn').onclick = () => closeDetail();
$('clearAll').onclick = () => { closeDetail(); void applyOutfit(0); };
function cycleItem(dir: number) {
  if (!detailItem) return;
  const items = manifest.outfits[outfitIdx].items;
  const i = items.indexOf(detailItem);
  void openDetail(items[((i + dir) % items.length + items.length) % items.length]);
}
$('prevItem').onclick = () => cycleItem(-1);
$('nextItem').onclick = () => cycleItem(1);
$('addBagBtn').onclick = () => { if (detailItem && !bag.includes(detailItem)) { bag.push(detailItem); renderBag(); } };
// ---------- Canvas region hover / click ----------
// Map a canvas mouse position back into image space (y down, matching the
// manifest focus points): inverse of the shader's cover fit — including
// the portrait scene band — plus the camera. Returns null below the band.
function canvasToImage(e: MouseEvent): [number, number] | null {
  const r = canvas.getBoundingClientRect();
  const uvx = (e.clientX - r.left) / r.width;
  const uvy = (e.clientY - r.top) / r.height;
  const ca = r.width / r.height, ia = renderer.imageAspect;
  let baseYu: [number, number];
  if (ca < 0.8) {
    // Portrait band (must match uBandWin in renderer.ts): band top offset
    // .14, height .49; plate window center .48, span .82 (y-up space)
    const byDown = (uvy - 0.14) / 0.49;
    if (byDown < 0 || byDown > 1) return null;
    const ba = ca / 0.49;
    const sx = ba > ia ? 1 : ba / ia;
    baseYu = [0.5 + (uvx - 0.5) * sx, 0.48 + (0.5 - byDown) * 0.82];
  } else {
    const sx = ca > ia ? 1 : ca / ia;
    const sy = ca > ia ? ia / ca : 1;
    // mirror the shader's rest-frame lift (coverUv in renderer.ts)
    const lift = Math.min(0.030, Math.max(0, 0.5 - sy / 2));
    // shader space is Y-up; convert the screen point into it
    baseYu = [0.5 + (uvx - 0.5) * sx, 0.5 - lift - (uvy - 0.5) * sy];
  }
  // undo the camera, then flip back to y-down image space
  const pYu: [number, number] = [
    renderer.camCenter[0] + (baseYu[0] - renderer.camCenter[0]) / renderer.camZoom,
    renderer.camCenter[1] + (baseYu[1] - renderer.camCenter[1]) / renderer.camZoom,
  ];
  return [pYu[0], 1 - pYu[1]];
}
function nearestItem(p: [number, number] | null, maxDist: number): Item | null {
  if (!p) return null;
  let best: Item | null = null, bd = maxDist;
  for (const item of manifest.outfits[outfitIdx].items) {
    const d = Math.hypot(item.focus[0] - p[0], item.focus[1] - p[1]);
    if (d < bd) { bd = d; best = item; }
  }
  return best;
}
let canvasHoverKey: string | null = null;
canvas.addEventListener('mousemove', (e) => {
  if (detailItem || !manifest) return;
  const item = nearestItem(canvasToImage(e), 0.20);
  const key = item ? item.key : null;
  if (key === canvasHoverKey) return;
  canvasHoverKey = key;
  if (item) { camSeq++; renderer.glideTo(focusPt(item.focus), 2.0, 800); }
  else { const seq = ++camSeq; window.setTimeout(() => { if (seq === camSeq && !detailItem && canvasHoverKey === null) renderer.glideHome(800); }, 60); }
});
canvas.addEventListener('mouseleave', () => {
  canvasHoverKey = null;
  if (detailItem) return;
  const seq = ++camSeq;
  window.setTimeout(() => { if (seq === camSeq && !detailItem) renderer.glideHome(800); }, 60);
});
canvas.addEventListener('click', (e) => {
  if (detailItem) return;
  // click a region of the mannequin -> deep-zoom that part's item;
  // clicking empty scene falls back to the fit's top item
  const hit = nearestItem(canvasToImage(e), 0.24);
  const top = manifest.outfits[outfitIdx].items.find(i => i.slot === 'top') ?? manifest.outfits[outfitIdx].items[0];
  const target = hit ?? top;
  if (target) void openDetail(target);
});

function randomize() {
  let n = outfitIdx;
  while (n === outfitIdx && manifest.outfits.length > 2) n = 1 + Math.floor(Math.random() * (manifest.outfits.length - 1));
  lastOutfitIdx = n;
  void applyOutfit(n);
}

// ---------- Studio panel ----------
function syncStudioUI() {
  const set = (id: string, v: number) => { $<HTMLInputElement>(id).value = String(v); };
  set('sBrightness', studio.itemBrightness); $('vBrightness').textContent = studio.itemBrightness.toFixed(2);
  set('sContrast', studio.itemContrast); $('vContrast').textContent = studio.itemContrast.toFixed(2);
  set('sGrade', studio.sceneGrade); $('vGrade').textContent = studio.sceneGrade.toFixed(2);
  set('sGlint', studio.glint); $('vGlint').textContent = studio.glint.toFixed(2);
  set('sWordmark', studio.wordmarkSize); $('vWordmark').textContent = studio.wordmarkSize + 'px';
  $<HTMLElement>('wordmarkText').style.fontSize = studio.wordmarkSize + 'px';
  renderer.settings = studio;
}
function bindSlider(id: string, key: keyof StudioSettings) {
  $<HTMLInputElement>(id).addEventListener('input', (e) => {
    studio = { ...studio, [key]: parseFloat(($<HTMLInputElement>(id)).value) };
    localStorage.setItem('da-studio', JSON.stringify(studio));
    syncStudioUI();
    void e;
  });
}
bindSlider('sBrightness', 'itemBrightness');
bindSlider('sContrast', 'itemContrast');
bindSlider('sGrade', 'sceneGrade');
bindSlider('sGlint', 'glint');
bindSlider('sWordmark', 'wordmarkSize');
$('studioReset').onclick = () => { studio = { ...DEFAULTS }; localStorage.setItem('da-studio', JSON.stringify(studio)); syncStudioUI(); };
$('studioCopy').onclick = () => { void navigator.clipboard?.writeText(JSON.stringify(studio, null, 2)); };

// ---------- Keyboard ----------
window.addEventListener('keydown', (e) => {
  if (e.repeat && e.code !== 'Space') return;
  switch (e.key.toLowerCase()) {
    case 'd': void applyMood('day'); break;
    case 'n': void applyMood('night'); break;
    case 'r': randomize(); break;
    case 'g': $('studio').classList.toggle('open'); break;
    case 'escape': closeDetail(); $('bag').classList.remove('open'); break;
    case 'arrowright': void applyOutfit(outfitIdx + 1); break;
    case 'arrowleft': void applyOutfit(outfitIdx - 1); break;
    case ' ':
      e.preventDefault();
      renderer.split = true; $('splitLabels').classList.add('on');
      break;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') { renderer.split = false; $('splitLabels').classList.remove('on'); }
});

// ---------- Boot ----------
async function boot() {
  const res = await fetch('assets/manifest.json');
  manifest = await res.json() as Manifest;
  $('wordmarkText').textContent = 'DIGITAL ALCHEMY';

  // screenshot / deep-link params
  if (params.get('mood') === 'night') mood = 'night';
  const topParam = params.get('top');
  if (topParam) {
    const i = manifest.outfits.findIndex(o => o.id === topParam);
    if (i >= 0) outfitIdx = i;
  }
  if (params.get('studio') === '1') $('studio').classList.add('open');
  if (params.get('split') === '1' || params.get('stack') === '1') { renderer.split = true; $('splitLabels').classList.add('on'); }
  if (params.get('bag') === '1') $('bag').classList.add('open');

  syncStudioUI();
  await applyMood(mood);
  await applyOutfit(outfitIdx);
  // Preload EVERY plate and close-up after first paint, so outfit switches
  // and zooms never flash, stall, or wait on the network.
  for (const o of manifest.outfits) {
    void renderer.loadTexture(o.plates.day).catch(() => {});
    if (o.plates.night) void renderer.loadTexture(o.plates.night).catch(() => {});
    for (const item of o.items) if (item.closeup) void renderer.loadTexture(item.closeup).catch(() => {});
  }

  const detailParam = params.get('detail');
  if (detailParam) {
    for (const o of manifest.outfits) {
      const item = o.items.find(i => i.key === detailParam);
      if (item) {
        if (manifest.outfits[outfitIdx] !== o) await applyOutfit(manifest.outfits.indexOf(o));
        await openDetail(item);
        break;
      }
    }
  }
  // ?focus=<slot> — park the camera on one body part (screenshot checks of
  // the hover-glide framing, e.g. ?focus=shoes lands on the sneakers)
  const focusParam = params.get('focus');
  if (focusParam && !detailParam) {
    const item = manifest.outfits[outfitIdx].items.find(i => i.slot === focusParam);
    if (item) renderer.glideTo(focusPt(item.focus), 2.0, 800);
  }
  renderBag();
  $('veil').classList.add('gone');
  (window as unknown as { __ready: boolean }).__ready = true;

  const loop = (t: number) => { renderer.render(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
void boot();
