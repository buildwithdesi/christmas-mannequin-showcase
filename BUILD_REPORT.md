# Christmas Mannequin Showcase — Build Report

Built Dec 11, 2026. Vite + TypeScript + raw WebGL2, no framework. Not deployed anywhere.

## How to run it

```bash
cd ~/workspace/christmas-mannequin-showcase
npm install        # already done once on this machine
npm run dev        # http://localhost:5173
npm run build      # production build into dist/ — PASSES CLEAN (tsc + vite, no errors)
npm run preview    # serve the production build on http://localhost:4173
npm run screenshot # re-take the verification screenshots (needs preview running)
```

## Assets generated (Nano Banana 3, via the Gemini vault CLI)

All 13 new generations succeeded on the first try. No rate-limit failures, no retries needed.
Every plate used `assets/mannequin-swap1-wedem-boys-bred.jpg` as the reference input with a
"same exact mannequin, same boutique scene, same camera angle, only change: …" prompt, so the
scene and mannequin stay locked across outfits. All 16:9, 2K.

Plates (in `assets/`, copied to `public/assets/`):
- `day_wedem_bred.jpg` — pre-existing Three Kings sweater + Bred 11s + Adinkra pendant, Day (was swap1)
- `base-day.webp` — pre-existing base plate (white tee, black trousers, white sneakers)
- `day_kente_concord.jpg` — blue/yellow/gold Kente dashiki, black trousers, Concord 11s, beaded necklace + bracelet set
- `day_cardigan_coolgrey.jpg` — red Rudolph light-up cardigan, stonewash jeans, Cool Grey 11s
- `day_da_gamma.jpg` — black & gold Digital Alchemy sweater (flask emblem, no text), black cargos, Gamma Blue 11s
- `night_wedem_bred.jpg` — Three Kings fit at Night, dark room + harsh flash
- `night_kente_concord.jpg` — Kente fit at Night, dark room + harsh flash

Close-ups (macro, 16:9, 2K): `close_bred.jpg`, `close_concord.jpg`, `close_coolgrey.jpg`,
`close_gamma.jpg`, `close_sweater.jpg`, `close_kente.jpg`, `close_necklace.jpg`, `close_cardigan.jpg`

Visually spot-checked: day Kente plate and night We Dem Boys plate are scene-locked to the
original (same tables, gifts, trees, camera). The Kente dashiki pattern varies slightly between
its Day and Night plates (Nano Banana regenerated the cloth), everything else holds.

## How slot mapping works

Full-frame plates are the unit of compositing (per the prompt spec's fallback: plates first,
crop pipeline later if ever needed). The TOP slot decides the outfit:

- Selector (right side, text only) lists 5 outfits: The Base Fit, Three Kings Sweater Fit,
  Kente Dashiki Fit, Rudolph Cardigan Fit, Digital Alchemy Sweater Fit.
- Each outfit in `public/assets/manifest.json` carries its full item list — top, pants, shoes,
  jewelry — with the real product name, price, and source link from CATALOG.md. Items with no
  real product page (trousers, jeans, cargos, the DA concept sweater) carry `price: null` and an
  honest note instead of an invented price. The Dwennimmen necklace has no price in CATALOG.md,
  so it shows "See Etsy listing" rather than a made-up number.
- Changing outfit crossfades plates in WebGL (two textures, mix animated ~240 ms ease-out).
- Day/Night: outfits with a real Night plate (Three Kings, Kente) crossfade to it. Outfits
  without one (Base, Cardigan, DA) get the shader night grade instead — darken, harder contrast,
  flash pool in the center, vignette — so Night works for every outfit.
- Zoom: clicking the mannequin zooms to the outfit's top item; clicking any item in the selector
  zooms that item. Items with a close-up crossfade (~460 ms) into the macro texture in the same
  canvas. Items without one (pants, beaded set, DA sweater) zoom into the live plate itself at
  the item's focus point. The feathered detail panel shows name, price, note, real product link,
  and Add to Bag. Esc / Back returns.
- Preview Bag: top-right Bag button opens a drawer listing added items with prices.

## Controls

- Buttons: Night/Day toggle, ⚄ Randomize, Clear (= back to The Base Fit), Bag
- Keys: `D` day, `N` night, `R` randomize, `←` / `→` cycle outfits, `Esc` back/close,
  `G` Studio panel, hold `Space` = surface split view (4 bands: Plate / Shadow / Grade / Final,
  rendered in the shader with labels)
- Studio panel (G): Item Brightness, Item Contrast, Scene Grade, Hover Glint, Wordmark Size.
  Brightness/contrast/grade/glint are shader uniforms; settings persist in localStorage
  (`da-studio`), with Reset and Copy JSON buttons.
- Loading veil lifts when the first plate is on screen; Night plates lazy-load after first paint.
- `webglcontextlost` shows a reload message instead of a black screen.

## Screenshot params

`?screenshot=1` plus any of `mood=night`, `top=<outfit id>`, `detail=<item key>`,
`studio=1`, `split=1`, `bag=1`. Examples:

- `/?screenshot=1&mood=night`
- `/?screenshot=1&mood=night&top=kente`
- `/?screenshot=1&detail=bred`
- `/?screenshot=1&mood=night&detail=concord`
- `/?screenshot=1&studio=1` · `/?screenshot=1&split=1`

## Verification (done Dec 11, 2026)

- `npm run build` — clean pass (tsc --noEmit + vite build).
- Served `vite preview` and curled: index, manifest.json, a plate, and a close-up all returned 200.
- Headless Chromium screenshots (playwright-core + cached headless shell, `scripts/screenshot.mjs`)
  in `screenshots/`: day-wedem, night-wedem, night-kente, detail-bred, detail-concord-night,
  studio, split. No page errors.
- One bug found and fixed during verification: textures first rendered upside down
  (WebGL texture row order); fixed by sampling in image space (y-down) in the shader, re-shot
  all screenshots after the fix.
- Visually confirmed: Day scene upright with wordmark, selector, and prices; Night Kente plate;
  Bred macro detail view with the real $229 price and Claqa link; Studio panel with all five
  sliders; split view bands with Plate/Shadow/Grade/Final labels.

## Known limits

- Plates are full Nano Banana regenerations, not pixel-locked crops with separate shadow maps —
  the split view's "Shadow" band is a luma visualization, not an extracted shadow ratio map.
- The selector sits on the right side of the frame over the scene (the generated plates are full
  scenes, not the base plate's half-blank frame); text uses shadows and stays readable.
- Item names in the selector truncate past ~42 characters (full name in the tooltip and detail panel).
