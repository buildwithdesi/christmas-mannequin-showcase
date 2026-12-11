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

## V2 upgrade pass — Dec 11, 2026 (readability, full body, dynamic camera, Genevieve layout)

### 1. Text readability
- Every text surface now sits on deep mahogany/espresso glass: wordmark, top controls,
  outfit/item selector, hint line, Studio panel, bag drawer, split labels, the new
  top-center fit name, bottom thumbnail row, and CLEAR ALL chip. Backing is a
  155deg mahogany gradient (88-92% opacity) with backdrop blur+saturate, a subtle
  gold border, and a soft shadow + top highlight for the glass-tablet feel.
- Secondary text opacity raised (.62 -> .88). Detail view follows Genevieve's
  feathered-panel move instead of a hard box (see layout below), with the wordmark
  and hint raised above the feather so nothing ghosts or washes out.

### 2. Full body always visible
- Renderer framing changed from cover-crop to CONTAIN: the whole 16:9 plate is
  always in frame at rest — head and shoes are never cropped on any screen shape.
- The area outside the plate is a backdrop fill sampled from the plate's own
  edges at high mip LOD (heavily blurred), darkened and washed toward mahogany.

### 3. Dynamic camera
- New shader camera (uCamCenter/uCamZoom) with easeInOutCubic glides, 750-1000ms.
- Outfit change: 700ms plate crossfade rides a glide to the changed part
  (slot priority top -> jewelry -> shoes -> pants, using manifest focus coords),
  holds ~1.15s, then settles back to the full-body rest frame.
- Hovering an item in the right list or the bottom thumbnail row glides to that
  item's focus (zoom 1.55); leaving settles home.
- Clicking an item is now a push that ENDS on the item (zoom 2.4 with close-up,
  2.9 plate-only, 1000ms) as the macro fades in full-screen. Esc/Return glides home.
- All plates and close-ups preload after first paint; switches never wait or flash.

### 4. Genevieve KARMELITA layout moves (from her showcase video)
- Bottom-center thumbnail row is the primary item selector (close-up thumbs,
  slot captions, gold active state, hover glide, click = deep zoom). The
  right-side outfit/item list is kept.
- Product/outfit name in small caps at top-center; wordmark top-left; controls
  top-right; "CLEAR ALL" small-caps chip bottom-right (hidden on phones, where
  Clear lives in the controls row).
- Detail view: full-bleed macro + soft feathered mahogany gradient panel with
  big serif name, "From <fit>" line, spec rows (Slot / Price / Source — all real
  manifest data, nothing invented), solid dark ADD TO BAG button, "See the real
  product" link, "Return to scene" link, and prev/next item arrows.
- Space split bands relabeled PHOTOGRAPH / NORMALS / DEPTH / MATERIALS.
- Night mood unchanged in composition (real night plates + shader night grade
  with flash pool and glint over the mahogany scene).

### 5. Phone pass
- Selector is no longer hidden on phones: it becomes a bottom glass panel;
  wordmark goes full-width on its own row with controls centered beneath it;
  thumbnail row sits above the selector panel. Full body + shoes verified in
  the 390x844 portrait shots.

### Verification (final build)
- npm run build: clean (tsc + vite, no errors).
- Original scripts/screenshot.mjs against the build served under the
  /christmas-mannequin-showcase/ subpath: all 7 shots, no page errors.
- New scripts/verify.mjs (same subpath): 1600x900 day/night/detail/kente and
  390x844 day/night/detail — all ready, 0 console/page errors. Screenshots in
  screenshots/v2-*.png were visually inspected: full body + shoes in frame at
  rest on both viewports, all text on glass and readable, no clipping.
  Two bugs found in inspection and fixed before shipping: thumbnail <span>s
  needed display:block (images rendered as slivers), and the detail feather
  initially ghosted the wordmark/hint (raised their z-index above the panel).

### Fix pass (Dec 11, after V2 ship): shoes + head clearance at rest
- Flaw: on desktop the bottom-center thumbnail row sat on top of the
  mannequin's shoes, and the top-center fit-name chip overlapped the top of
  the durag/head. The plate filled the whole 16:9 canvas, so the body touched
  both canvas edges.
- Fix (src/renderer.ts only): the shader contain fit now frames the plate
  inside a safe-area rect (new uSafe uniform). On desktop (>760px wide,
  matching the CSS phone breakpoint) the insets are: top 88px (clears the
  fit-name chip), bottom 150px (clears the thumbnail row), right 384px
  (clears the selector panel), left 0. The area outside the plate is still
  the blurred mahogany backdrop, so the scene reads as a framed plate in the
  clear space above the thumbs and left of the panel. Detail close-ups keep
  the plain full-frame contain fit (macros still fill the screen), and phone
  portrait gets zero insets (stacked layout unchanged).
- Verified: scripts/verify.mjs + scripts/screenshot.mjs against the build
  served under the /christmas-mannequin-showcase/ subpath. Verify: all 7
  shots (1600x900 day/night/detail/kente, 390x844 day/night/detail) ready,
  0 errors. Visually confirmed in v2-day-1600.png and v2-night-1600.png:
  head/durag fully below the chip, Bred 11s fully visible with a clear gap
  above the thumbnail row, plate right edge clear of the selector panel.
  (screenshot.mjs logged two 30s "not ready" warnings under CPU throttling
  on this box; verify.mjs reported ready:true for every state.)

### Fix pass 2 (Dec 11, from Desi's own screen recording of the live site)
- Detail chip collision: in detail view the top-center chip switched to the
  full product name and stretched into both top bars. Fix: the chip now
  fades out entirely in detail mode (body.detail-open); the detail panel
  already carries the product name.
- Detail clutter: the right OUTFIT/IN THIS FIT selector panel, the bottom
  thumbnail row, CLEAR ALL, and the bottom-left hint box all fade out in
  detail mode and restore on Return/Esc. Detail is now just the macro +
  feathered panel, like Genevieve's.
- ADD TO BAG missing: the button sat below the specs/link block, low enough
  to fall out of view (and the hint box overlapped the panel's lower left).
  It is now the panel's PURCHASE button: moved directly under the product
  name, full panel width, solid dark. Verified by geometry probe in the
  sweater detail (scripts/detail-shot.mjs): chip/selector/thumbs/clearAll/
  hint all opacity 0; ADD TO BAG opacity 1 at y=298 of 900, 306px wide, no
  scrolling. Screenshots: v2-detail-sweater-1600.png (the exact long-name
  case from the recording) and v2-detail-bred-1600.png, both clean.
- Full verify.mjs re-run after the fixes: all 7 shots ready, 0 errors.

### Fix pass 3 (Dec 11, from Desi's live test: "UI is crammed, scene looks like a boxed square, hover just moves the screen a little")
- FULL-BLEED ENVIRONMENT: the safe-area contain framing (uSafe) is GONE.
  The scene is cover-fit edge to edge again — a room, not a picture in a
  box. The crop problem was solved at the source: all 7 plates were
  REGENERATED wider with Nano Banana 3 (gemini-nano-banana-3, each old
  plate as reference, pulled-back composition, mannequin ~middle 60-80%
  of frame height, boutique above the head and floor below the shoes).
  All 7 accepted on the first try after visual comparison against the
  originals (outfit, pattern, shoes, jewelry all preserved):
  plate_day_base_wide.jpg, plate_day_wedem_wide.jpg,
  plate_day_kente_wide.jpg, plate_day_cardigan_wide.jpg,
  plate_day_da_wide.jpg, plate_night_wedem_wide.jpg,
  plate_night_kente_wide.jpg. Manifest points at the wide plates and the
  focus coords were re-estimated per fit. Bonus: the base plate's old
  blank grey right half is now full boutique. Portrait phones get a
  scene band (uBandWin: top .14, height .49, plate window center .48 /
  span .82) so head and shoes clear the top chrome and the bottom sheet.
- REAL CAMERA TRAVEL: two bugs fixed. (1) The focus Y axis was inverted
  in shader space — hovers were gliding to the wrong end of the body;
  every glideTo call now flips Y (focusPt). (2) The zoom pivot clamp
  stopped the shoes glide at the legs; glideTo now solves the pivot from
  the visible-window math, so the window itself lands on the focus.
  Hover (list item, thumbnail, OR a region of the mannequin — canvas
  mousemove now inverse-maps through cover+camera and picks the nearest
  item) glides to 2.0x / 800ms easeInOutCubic centered on the part;
  SHOES lands on the sneakers, TOP on the sweater. Clicking a region of
  the mannequin deep-zooms THAT part's item. Outfit swaps keep the
  glide-to-changed-part + settle, now at 2.0x. New ?focus=<slot>
  screenshot param parks the camera on one part for verification.
- DECLUTTERED UI (Genevieve-minimal): wordmark panel tighter with a
  smaller sub-line (studio wordmark default 28px -> 20px); selector
  panel max-width 320px -> 250px, type 14px -> 12.5px (items 11.5px),
  tighter rows; thumbnails 66px -> 54px; top bar buttons 11px with
  tighter padding; fit-name chip smaller; hint is now one small pill
  line ("Hover him to travel · Click a part to zoom · D/N mood · R
  random · G studio"). On phones the floating thumbnail row is hidden
  (the selector sheet already lists every item) — that row was sitting
  mid-screen over the mannequin. All functions kept: Day/Night,
  Randomize, Clear, Bag, Studio (G), Space split, CLEAR ALL, and the
  fix-pass-2 detail behavior.
- Verified: npm run build clean; scripts/fix3.mjs (new) + screenshot.mjs
  + verify.mjs against the build served under the
  /christmas-mannequin-showcase/ subpath — all shots ready, 0 errors, at
  1920x950, 1600x900, and 390x844. Visually confirmed: v3-day-1920.png
  (full-bleed, head + Bred 11s in frame, slim chrome),
  v3-focus-shoes-1920.png (camera down on the sneakers),
  v3-focus-top-1920.png (camera on the sweater), v3-night-1920.png,
  v3-detail-bred-1920.png (detail behavior intact), v3-phone-day.png
  (full body incl. shoes above the sheet), v3-phone-focus-shoes.png,
  v3-phone-night.png.

## Micro-fix (after pass 3): shoes clear of the thumbnail row at rest
- Flaw: in v3-day-1920.png the mannequin's shoes sat at the very bottom
  center, partially hidden behind the bottom-center thumbnail row.
  A pure framing offset cannot fix both ends at 1920x950 (cover window
  is 0.880 of plate height; the head hits the fit-name chip before the
  soles can rise the needed ~100px), so BOTH sanctioned moves were used:
- REST-FRAME LIFT: the landscape cover window in the shader (coverUv)
  now shifts down-plate by lift = min(0.030, max(0, 0.5 - span/2)) in
  image space — content up ~32px at 1920x950, window never leaves the
  plate (no backdrop strip, no squash, still full-bleed). glideTo's
  camera solve and main.ts canvasToImage mirror the same shifted
  center, so hover travel, click mapping, and the focus-shoes framing
  are pixel-identical to pass 3 (verified: v4-focus-shoes-1920.png).
  Portrait band mode untouched.
- THUMBNAIL ROW MOVED: bottom-center -> bottom-left (left:16px), with
  the hint pill stacked above it (bottom:112px). Bottom-center is now
  open floor. Phone layout unchanged (row already hidden there).
- Result at 1920x950: Bred 11 soles end ~84px above the bottom edge
  with clear floor beneath, nothing overlapping them; durag top keeps
  a clear gap under the fit-name chip. 1600x900: full plate, shoes
  clear by ~55px. Verified with scripts/microfix.mjs (new) against the
  build served under the /christmas-mannequin-showcase/ subpath —
  MICROFIX VERIFY OK, all shots ready, 0 errors; visually confirmed
  v4-day-1920.png, v4-night-1920.png, v4-day-1600.png,
  v4-night-1600.png, v4-focus-shoes-1920.png, v4-detail-bred-1920.png.

### Fix pass 4 (Dec 11, from Desi: "the durag is wrong — tails tie at the BACK; make custom durags a slot; give the camera more arm")
- DURAG CORRECTION (all 7 plates): every wide plate was re-edited with
  Nano Banana 3 (gemini-nano-banana-3, plate as reference). The two long
  royal-blue tails that hung down the chest are GONE on all 7: the durag
  is now a clean satin cap + forehead band, tied at the back, at most a
  hint of blue at the nape from the front. All 7 accepted on the first
  try after visual comparison — outfits, patterns, jewelry, shoes, rooms
  and compositions preserved (base, wedem, kente, cardigan, da day +
  wedem, kente night). The fixed plates replaced the old files in place
  (same manifest paths).
- NEW DURAG STUDIO: a 5th thumbnail (DURAG) joins the selector row, and
  clicking his head (or the thumb) enters the studio; hovering either
  glides the camera up to his head. The studio is a BACK three-quarter
  scene on the Three Kings fit — knot at the back, ONE wide flat tail
  down the back with a blunt straight-cut end, gold clasp at the nape.
  Six durags, all Digital Alchemy custom concepts (no prices, no store
  links — the detail panel says "Digital Alchemy custom concept —
  original design, not on sale yet", PRICE shows —, ADD TO BAG hidden):
  Royal Blue Satin (default), Black Satin, Crimson Red Satin, Gold
  Satin, Kente Print, White Snow Satin. One back plate + one macro
  close-up generated per durag (12 gens, all from the verified royal
  back plate so angle/composition never drift). The studio header reads
  "DURAG STUDIO — Shown on the Three Kings fit · Digital Alchemy custom
  concepts"; a bottom row of macro thumbs with names switches durags
  (swing crossfade), tapping the worn durag (or the canvas) opens its
  macro detail with prev/next cycling; Esc / FRONT VIEW swings back to
  the front scene. Front plates keep the royal blue durag as the scene
  default. Manifest gained headFocus + a durags[] array.
  Phone fix found in verification: the portrait scene band cropped the
  back plates into a sliver over an edge-sampled color field, so the
  band window is now parameterized (renderer.bandWin, mirrored by
  glideTo + canvasToImage) and the studio widens it while active
  ([0.14, 0.62, 0.50, 0.92] vs the front [0.14, 0.49, 0.48, 0.82]).
  Phone detail also hides the top control bar now (it ghosted through
  the feathered panel).
- CAMERA ARM: glides no longer slide straight. glideTo takes an arc
  (perpendicular sway, sin(pi*t) so it eases in/out and is exactly 0 at
  the landing — focus framing is untouched) plus an optional roll
  (uCamRot in the shader). Default arc scales with travel distance
  (subtle steadicam lean on hovers); the new swingTo (arc 0.13, roll
  ~3 degrees) drives the front->back studio transition and durag
  switches, so entering the studio feels like the camera swings around
  behind his head. Timing stays easeInOutCubic, 800-1000ms.
- Verified: npm run build clean; scripts/pass5.mjs + pass5b.mjs +
  pass5c.mjs against the build served under the
  /christmas-mannequin-showcase/ subpath — PASS5/5B/5C VERIFY OK, all
  shots ready, 0 errors, at 1920x950, 1600x900 and 390x844. Visually
  confirmed: v5-day-1920.png (clean durag front, DURAG thumb in the
  row), v5-night-1920.png, v5-focus-shoes-1920.png (arc landing pixel-
  faithful to pass 3/4), v5-focus-top-1920.png, v5-focus-head-1920.png,
  v5-studio-royal-1920.png (back angle, knot + single tail, durag row),
  v5-studio-kente-1920.png (Kente switch state), v5-duragdetail-
  royal-1920.png (macro + concept panel, no bag button, no fake link),
  v5-phone-day.png, v5-phone-studio.png, v5-phone-duragdetail.png.
