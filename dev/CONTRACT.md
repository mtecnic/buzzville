# Buzzville — build contract

> This is the brief the modules were built from. Where it and the code differ, the code wins. Since it was
> written: the engine (`src/game.js` here) became `game_core.js`, `game_world.js`, `game_view.js` and
> `game_api.js`; `select` events for plants carry `peek: true` on a first tap (tickle only) and no `peek` on
> a second tap (open the card); `event` payloads carry a `text` line; `ACT.inset(top, bottom, right, sheet)`
> tells the camera what the interface covers and `ACT.deselect()` drops the selection; `Q.seedNeed()`,
> `Q.nectarCap(species)`, `Q.following()` and `Q.species()[i].gold` exist; `event` also announces a golden
> pollen mote (`kind: 'mote'`); `ACT.reset()` keeps the settings; land area tops out near 100, not 400.

Buzzville is a cozy idle garden game shipped as ONE self-contained `index.html` (no network, no
libraries, no external fonts/images). It opens on the diorama from the reference video and grows from
there: bees carry nectar to the hive (honey + XP), every visit pollinates, pollinated flowers throw
seeds, each new flower pushes the island's edge outward. Desktop + iPad (touch), 60 fps, tiny code.

Reference video frames (look at them — they are the art target):
`/tmp/claude-0/s/265837541137/scratchpad/vid/` → `full_a.jpg` (whole scene), `zoom_hive.jpg`,
`zoom_flowers.jpg`, `zoom_ground.jpg`, `seq_ground.jpg` (bee motion), `ref_full.png` (1920×1080 frame).
The look: low-res 3D render shown with hard nearest-neighbour pixels, flat colour bands, no outlines,
no anti-aliasing, soft light from the upper-left, ordered-dither fades. Warm, chunky, friendly.

## Files (each agent owns exactly one module; never edit another agent's file)

| file | owner | global it defines |
|---|---|---|
| `src/px.js` | lead | `PX` rasterizer, `PAL` palette, `ART` registry (read it first!) |
| `src/art_flora_a.js` | flora-A | `ART.flora.{sunflower,clover,daisy,poppy,coneflower,dahlia}`, `ART.sprout`, `ART.tuft`, `ART.seed` |
| `src/art_flora_b.js` | flora-B | `ART.flora.{lavender,tulip,bluebell,foxglove,rose,moonflower,honeybloom}` |
| `src/art_fauna.js` | fauna | `ART.hive`, `ART.hiveInfo`, `ART.bee`, `ART.butterfly`, `ART.wasp`, `ART.frog`, `ART.ladybug`, `ART.lily`, `ART.pebble`, `ART.cloud` |
| `src/audio.js` | audio | `AU` |
| `src/data.js` | content | `DATA` |
| `src/ui.css`, `src/ui.html`, `src/ui.js` | ui | `UI` |
| `src/game.js` | lead | `G`, `Q`, `ACT`, `BUS`, `CFG` (engine: sim, renderer, camera, save) |

All files are classic scripts concatenated into one `<script>` in this order: px, data, art_*, audio,
game, ui. Top-level `const`s are therefore shared. No `import`/`export`, no modules, no build tools,
no minification, ES2020, must run in Safari 15+ (iPad) and Chrome. Keep code lean: no dead code, no
frameworks, short clear comments. Each file starts with a one-line banner comment.

Scratch/preview files go in `dev/` (e.g. `dev/<module>.html`), never in `src/`.
Headless Chromium + Playwright are preinstalled: `require('playwright')` works from any directory and
`chromium.launch()` needs no options. Do NOT run `playwright install`. Put your test scripts in
`/tmp/claude-0/s/265837541137/scratchpad/<module>/`. Screenshots you only look at yourself:
`deviceScaleFactor: 1`. Look at your own screenshots with the Read tool and iterate until it is good.

## World & projection (art needs this)

World units ("wu"). Ground plane (x right, y toward the viewer), z up.
Screen: `sx = (x-cam.x)*Z`, `sy = ((y-cam.y)*0.5 - z)*Z` — the ground is squashed to 50 %, heights are
not. `Z` = zoom = buffer pixels per wu. At `Z = 1` the game looks like the video at 768×432. Real play
uses Z from about 0.3 (huge garden, zoomed out) to 2.5 (zoomed in), so **every sprite generator takes
`Z` and draws at that scale** (multiply all sizes by Z, then let PX snap to pixels). Sprites must stay
readable at Z = 0.4 (drop detail, keep silhouette + 2–3 colours) and gain detail by Z = 2.

Sizes measured from the video at Z = 1 (wu = px): island ≈ 400 wide × 175 tall on screen; sunflower
bloom outer radius ≈ 50, its brown disk radius ≈ 26, stem 9 wide, head centre 110–160 above the
ground; hive 68 wide × 98 tall including legs; pond 73 × 37; bee ≈ 11 long; butterfly ≈ 16; clover
≈ 12 tall; grass tuft ≈ 14 tall. Light comes from the upper-left: left/top faces lighter, right/under
faces darker.

## Sprite contract

A sprite is what `PX.spr(buffer, ax, ay)` returns: `{c: canvas, ax, ay, w, h}`. The engine draws it
with its anchor pixel `(ax, ay)` pinned to a projected world point, and caches by arguments, so
generators must be **pure and deterministic** (use `PX.rng(seed)`, never `Math.random`).
Never draw ground shadows — the engine draws them. Transparent background. Opaque pixels except
insect wings (alpha ≈ 0.6–0.8) and glows.

### Flora — `ART.flora.<species>`

```js
ART.flora.sunflower = {
  h: [110, 160],        // stem height range in wu: ground → head anchor. 0,0 = no engine stem (bush / rosette)
  stemW: 9,             // stem width in wu (engine draws the stem as a 3-tone column). 0 = none
  stem: ['#3b7038', '#2e5b2e', '#1c391b'],   // light edge, mid, dark edge
  headR: 50,            // outer radius of the open bloom in wu (hit-testing, shadow, spacing)
  landR: 18,            // radius around the head anchor on which bees crawl
  landY: 0,             // vertical offset (wu, + = down) from head anchor to the centre bees crawl on
  leaves: 3,            // leaf slots the engine places up the stem (alternating sides). 0 = none
  head(Z, b, v, n, gold) → Sprite,   // anchor = where the stem top meets the bloom (centre for discs)
  leaf(Z, side, v) → Sprite,         // side −1 = points left, +1 = right. anchor = attach point on the stem
};
```

- `b` = bloom 0..1, always one of 0, .2, .4, .6, .8, 1. `b=0` is a tight green bud, `1` fully open;
  intermediate steps must read as one flower opening (size + petals unfurling), not different flowers.
  For stemless species (`h:[0,0]`) the "head" sprite is the WHOLE plant, anchored at its base on the
  ground, and `b` grows it from a tiny sprout to full size.
- `v` = variant 0,1,2: subtle differences (petal count/angle jitter, tint, size ±6 %) so a field of
  them doesn't look stamped.
- `n` = nectar ready (true/false): a small readable cue. For the sunflower exactly as in the video: an
  orange dot in the middle of the disk when nectar is ready, plain disk when it has been emptied.
  Other species: a glint / brighter centre / dew drop — small but visible at Z = 1.
- `gold` = true: the rare golden mutation — same shape, luxurious gold/amber palette with 2–3 bright
  white-yellow sparkle pixels. Must be unmistakable at a glance.
- Heads face the viewer tilted slightly upward (draw them ~6 % shorter than wide).

Also from flora-A:
```js
ART.sprout(Z, f) → Sprite   // f = 0,1,2: seed mound with a nub → two tiny leaves → taller 4-leaf sprout. anchor = base centre
ART.tuft(Z, v)   → Sprite   // v = 0..3 grass tufts like the video's dark-green blades (≈ 14 wu tall). anchor = base centre
ART.seed(Z, v)   → Sprite   // v = 0,1: flying seed, ~4 wu, with a little tuft/parachute. anchor = centre
```

Species brief (wu at Z=1; "tall" = stem height, R = bloom radius):
- **sunflower** — the hero; must match the video closely: two rings of ~17 chunky pointed petals (back ring pale `petalLt`, front ring orange `petal`/`petalOr`, each petal two-toned along its midrib), dark brown disk with speckled seed texture and a darker rim, big round-heart leaves (`leaf`/`leafDk`). tall 110–160, R 50.
- **clover** — tiny pink-white globe heads on a thin stem with trefoil leaves, as in the video. tall 9–13, R 4, stemW 1.5.
- **daisy** — white petals, yellow dome. tall 30–44, R 13.
- **poppy** — 4–6 broad papery red petals, black centre with a pale ring. tall 40–58, R 15.
- **coneflower** — drooping pink-magenta petals under a big orange-brown cone. tall 55–78, R 19.
- **dahlia** — dense pompon, layered petals, coral → magenta. tall 60–86, R 24.
- **lavender** — bushy clump of 5–7 purple spikes over grey-green foliage; stemless (whole plant, ≈ 46 tall, 44 wide).
- **tulip** — single cup on a clean stem with 2 blade leaves; variants = red, yellow, pink. tall 34–46, R 9.
- **bluebell** — arching stem with 4–6 hanging blue-violet bells; stemless whole plant (≈ 40 tall).
- **foxglove** — tall spire of pink speckled bells over a leafy rosette; stemless whole plant (≈ 105 tall, 30 wide).
- **rose** — rounded dark-green bush with 3–5 layered red roses; stemless whole plant (≈ 56 tall, 60 wide).
- **moonflower** — pale blue-white trumpet star with a soft dithered glow halo, dark teal leaves. tall 46–64, R 17.
- **honeybloom** — legendary: amber-gold hexagonal/honeycomb-patterned bloom dripping a honey drop, glowing halo. tall 70–96, R 26.

Each flora file ends by pushing preview entries: `ART.sheet.push(['label', Z => sprite], …)`.

### Fauna & props — `src/art_fauna.js`

```js
ART.hive(Z, tier) → Sprite          // tier 0..6. anchor = ground point at the centre-front of the stand
ART.hiveInfo(tier) → {w, h, door:[dx, dz], board:[dx, dz], roof:[dx, dz]}   // wu at Z=1, relative to the anchor; dz = height above ground
ART.bee(Z, kind, pose, dir) → Sprite        // anchor = body centre
ART.butterfly(Z, color, pose, dir) → Sprite // color 0..4 (0 = the video's white with black dots), pose 0 open,1 half,2 closed
ART.wasp(Z, pose, dir) → Sprite             // pose 0/1 wing flap. Longer, sharper, meaner than a bee; still cute
ART.frog(Z, pose) → Sprite                  // pose 0 sit, 1 croak (throat puffed), 2 leap. ≈ 12 wu. anchor = base centre
ART.ladybug(Z, pose, dir) → Sprite          // ≈ 5 wu, pose 0/1 walk cycle
ART.lily(Z, v) → Sprite                     // lily pad lying on water (already squashed 50 %); v=2 has a pink flower. ≈ 14 wu wide. anchor = centre
ART.pebble(Z, v) → Sprite                   // v 0..2 small grey stones, ≈ 5–9 wu. anchor = base centre
ART.cloud(Z, v) → Sprite                    // v 0..1 soft grey-white rain cloud ≈ 120 × 46 wu, dithered underside. anchor = centre
```

- **Hive tier 0 must match the video**: dark wooden stand with two legs and a landing board, dark
  entrance slot, cream panels (`hivePanel`) between sage-green bands (`hiveBand`), a slightly wider
  lid with a cream top face (`hiveLid`). Front view from slightly above, right side a touch darker.
  Each tier adds one more box ("super") to the stack, alternating two or three pastel accent colours
  so a tall hive looks cared-for; tier 6 gets a tiny golden crown/weathervane. `hiveInfo(tier).door`
  = centre of the entrance, `.board` = where bees land, `.roof` = top centre.
- **Bees** — kind 0 forager (video: amber/black stripes, pale wings), 1 scout (sleeker, little goggles
  or blue scarf pixel), 2 gardener (green leaf hat or pollen-dusted), 3 guard (darker, tiny helmet/
  spear pixel), 4 queen (longer abdomen, crown), 5 golden (shiny gold, legend bees). pose 0 = flying
  wings up, 1 = flying wings down, 2 = crawling on a flower with wings folded, 3/4 = flying (up/down)
  carrying pollen (orange baskets on the legs, slightly dipped tail). dir −1 faces left, +1 right
  (draw one, `PX.flip` the other). ≈ 11 wu long at Z=1, must still read as "a bee" at Z = 0.45
  (≈ 5 px: yellow + dark stripe + white wing pixel).
- `ART.sheet.push(...)` preview entries for everything.

### Preview harness

`dev/sheet.html` already exists: it loads `src/px.js` and whatever `src/art_*.js` files exist and
draws every `ART.sheet` entry at Z = 0.45, 1 and 2 (shown 4× enlarged, nearest-neighbour) on white, on
soil and on grass. Open it with Playwright via `file://`, screenshot it, read the screenshot, compare
with the video frames, iterate. Use `?only=<substring>` to filter labels and `?mod=art_flora_a` to
load just your file.

## Audio — `src/audio.js` defines `AU`

Pure Web Audio synthesis (no samples, no files). Lazy: create nothing until `AU.unlock()`.

```js
AU.unlock()          // call from a user gesture; creates/resumes the AudioContext. Idempotent, never throws
AU.sfx(name, o)      // o optional: {pan: −1..1, vol: 0..1, step: int}. Unknown names and pre-unlock calls are silently ignored
AU.vol(sfx, music)   // 0..1 each; 0 music fully stops the music scheduler (no CPU)
AU.mood(day)         // 0 = deep night … 1 = full day; called a few times a minute; glide between moods
AU.rain(on)          // looping soft rain bed, fades in/out
AU.pause(on)         // tab hidden → suspend; visible → resume
```

sfx names: `sip` (bee takes nectar — tiny tick), `deposit` (honey delivered — warm marimba/kalimba
note; `o.step` selects a degree of the current pentatonic scale so a stream of deposits becomes a
tune), `sprout`, `bloom` (flower matures — glassy chime), `seed` (seed launches — soft pop/whoosh),
`land` (new ground appears — low soft thump + shimmer), `tickle` (player taps a flower), `water`
(drip), `tap`, `open`, `close`, `buy`, `deny`, `hatch` (new bee — rising chirp with a short buzz),
`pep` (zoomies — "wheee" slide), `levelup` (≈ 1.6 s fanfare), `ach` (≈ 1 s trophy jingle), `rush`
(golden pollen caught — sparkle glissando), `wasp` (angry buzz warning), `shoo` (bonk/pop), `rob`
(sad little slide), `splash`, `frog`, `butterfly` (twinkle), `rainbow` (dreamy rising arpeggio),
`gold` (golden flower — shimmering bell), `star` (wish chime), `night` (two cricket chirps), `day`
(two bird tweets), `prestige` (≈ 2.5 s grand fanfare), `rename` (pen scribble tick).

Requirements: master chain with a gentle compressor/limiter, no clipping with 30 overlapping sounds;
internal rate limiting (e.g. `sip` ≤ 10/s, `deposit` ≤ 8/s) so the engine can fire freely; every
node disconnected/garbage-collectable after it ends (no leaks over hours); ambient generative music
that is calm, sparse, never annoying after an hour (slow pentatonic plucks + soft pad; night = lower,
slower, a few crickets); total output modest (music clearly below sfx). Must work on iOS Safari
(`webkitAudioContext` fallback, resume inside the gesture, no reliance on `AudioWorklet`).

## Content — `src/data.js` defines `const DATA = {…}` (plain data only, no logic)

```js
DATA = {
  beeNames:    [ ≥ 220 unique strings ],  // bee puns + adorable names, ≤ 16 chars, family-friendly, original
  queenNames:  [ ≥ 24 ],                  // "Queen Beatrix" style, without the word Queen
  quirks:      [ ≥ 90 ],                  // one-line personality, ≤ 56 chars, e.g. "Hums show tunes slightly off-key."
  thoughts:    [ ≥ 60 ],                  // what a bee is thinking, first person, ≤ 60 chars; may use {fav} (flower name) and {queen}
  roles: { forager:{name,blurb}, scout:{…}, gardener:{…}, guard:{…} },
  beeRanks:    [ 10 strings ],            // bee level 1..10 titles: "Larva Graduate" … "Living Legend"
  levelTitles: [ 40 strings ],            // player rank at level 1..40, escalating: "Window-Box Dreamer" … "Mayor of Buzzville"
  species: { <id>: {name, blurb} },       // all 13 species ids below; blurb ≤ 90 chars, charming + one true fact
  upgrades: { <id>: {name, blurb} },      // all 12 upgrade ids below; blurb ≤ 70 chars
  achievements: [ {id, name, desc, icon, stat, goal, tier, hidden?} ],   // ≥ 60, see below
  tips:        [ ≥ 30 ],                  // ≤ 90 chars, mix of real gameplay hints and bee facts
  toasts: { hatch:[…], rain:[…], rainEnd:[…], rush:[…], wasp:[…], shoo:[…], rob:[…], night:[…], day:[…],
            golden:[…], land:[…], offline:[…], prestige:[…], cap:[…] }   // ≥ 5 each, ≤ 70 chars, may use {name} {n}
}
```

Species ids (unlock level): sunflower 1, clover 1, daisy 3, poppy 5, lavender 7, tulip 9,
coneflower 11, bluebell 13, foxglove 16, dahlia 19, rose 22, moonflower 25, honeybloom 30.

Upgrade ids: `wings` (bee speed), `baskets` (nectar carried per trip), `nectar` (honey per nectar),
`soil` (plants grow faster), `bloom` (flowers refill nectar faster), `seeds` (fewer visits needed
before a flower throws a seed), `super` (adds a box to the hive: +5 bees), `jelly` (more XP),
`pond` (bigger pond, lily pads, a frog; plants near water grow faster), `guard` (guard bees chase
wasps off automatically), `larder` (more hours of offline honey), `luck` (golden flowers more often).

Achievement = "`G.stats[stat] >= goal`". `tier` 1..5 = difficulty (the engine turns tiers into
honey/XP rewards). `icon` = one emoji. `hidden: true` shows as "???" until earned (use for ~8 funny
secrets). Spread goals across the whole game (first minute → many hours). Stat keys available:

`honeyTotal` (lifetime honey; expect 50 in minute one, ~1e3 by 10 min, ~1e5 by 2 h, ~1e7 very late),
`honeyHeld`, `trips`, `nectar`, `plantsGrown`, `plantsNow` (max 500), `beesNow` (max ~90),
`beesHatched`, `speciesFound` (max 13), `goldenFound`, `tickles` (flowers tapped), `waters`
(seedlings tapped), `rushes`, `waspsShooed`, `waspsRobbed`, `butterflies` (tapped), `rains`,
`rainbows`, `nights`, `pondTaps`, `frogTaps`, `renames`, `peps`, `upgrades` (levels bought),
`hiveTier` (max 6), `level` (max 40), `playMins`, `landArea` (starts ≈ 10, late game ≈ 400),
`seedsFlown`, `maxBeeLvl` (max 10), `prestiges`, `offlineMins`, `stars` (shooting stars tapped),
`composted`, `planted` (seeds planted by hand), `sessions`, and `grown_<speciesId>` for each species.

Voice: warm, witty, a little absurd; puns welcome; nothing mean, nothing copyrighted (no film /
game / brand character names; gentle wordplay on public figures is fine sparingly).

## Engine API the UI talks to (implemented by `src/game.js`; the UI agent mocks it in `dev/`)

The engine owns `<canvas id="c">` (fills the window) and ALL pointer input on it (tap bee / flower /
hive / pond, drag to pan, pinch + wheel to zoom). The UI lives in `<div id="ui">` above the canvas:
`#ui{pointer-events:none}` and only real controls get `pointer-events:auto`, so the garden stays
touchable everywhere else. The UI never draws on the canvas and never mutates `G`.

```js
G = {                       // live state — READ ONLY for the UI
  honey, honeyTotal, xp, level, combs,          // combs = prestige currency "Royal Combs"
  queen,                                        // queen's name
  bees:   [Bee], plants: [Plant],
  up:     {<upgradeId>: level},
  stats:  {<statKey>: number},
  ach:    {<achievementId>: unixMs},
  seen:   {<speciesId>: grownCount},
  set:    {sfx: 0..1, music: 0..1, cycle: bool, px: 0|1|2, motion: bool, hints: bool},
  buff:   {rush: secsLeft, rain: secsLeft, wasp: secsLeft},
  day:    0..1,  night: bool,
}
Bee   = {id, name, role, lvl, xp, trips, honey, pol, dist, born, quirk, fav, st, pep, gold}
        // role: 'forager'|'scout'|'gardener'|'guard' · st: 'rest'|'fly'|'sip'|'home'|'idle' · pep: secs of zoomies left
Plant = {id, sp, g, gold, nectar, pol, need}    // g growth 0..1 · pol/need = pollination progress toward the next seed

Q = {                       // pure queries
  xpNeed(level) → number,           levelTitle(level) → string,
  rate() → honey per minute,        fmt(n) → "1.23k",
  beeCap(), plantCap(), hatchCost(),
  upgrades() → [{id, name, blurb, lvl, max, cost /*null when maxed*/, unlock /*level*/, locked, now, next /*effect strings, e.g. "+16% speed"*/}],
  species()  → [{id, name, blurb, unlock, locked, seen, seedCost}],
  achievements() → [{id, name, desc, icon, tier, goal, value, done, at, hidden, honey, xp}],
  beeRank(bee) → string,            beeXpNeed(lvl) → number,     beeThought(bee) → string,
  beeIcon(bee, px) → canvas,        speciesIcon(id, px, gold?) → canvas,   hiveIcon(px) → canvas,
  canPrestige() → bool,             prestigeGain() → combs,
  nextUnlock() → {level, text} | null,
}
ACT = {                     // every action returns true when it happened
  start(),                  // player pressed Play on the title card (unlocks audio, starts the sim clock)
  hatch(), buy(upgradeId),
  plantMode(speciesId | null),      // tap-to-plant mode on/off (engine emits 'mode')
  rename(beeId, name), pep(beeId), follow(beeId | null),
  compost(plantId), setting(key, value),
  exportSave() → string, importSave(string) → bool, reset(),   // UI shows its own confirm dialogs (window.confirm/prompt/alert are unavailable!)
  prestige(), fit(),        // fit = recentre + auto-zoom the camera on the whole garden
}
BUS.on(name, fn)            // engine → UI events
  'ready'   ()                      state loaded; build the HUD
  'hud'     ()                      ~4×/s: refresh counters (cheap! touch the DOM only when a value changed)
  'tick'    ()                      1×/s: refresh whatever panel is open
  'levelup' {level, title, unlocks:[string], honey}
  'ach'     {id, name, desc, icon, tier, honey, xp}
  'toast'   {text, icon, kind}      kind: 'info' | 'good' | 'warn'
  'select'  {type:'bee', id} | {type:'plant', id} | {type:'hive'} | null
  'offline' {secs, honey, xp}       shown once after loading a save
  'event'   {kind, on}              kind: 'rain' | 'rush' | 'wasp' | 'night' | 'rainbow'
  'mode'    {plant: speciesId | null}
```

### UI scope (`src/ui.html` = markup placed inside `<div id="ui">`, `src/ui.css`, `src/ui.js`)

- **Title card** on first load: logo "Buzzville", one-line pitch, big Play button → `ACT.start()`;
  on later visits a slim "Welcome back" card that also carries the offline earnings.
- **HUD** (always visible, compact, never covers the middle of the garden): level badge + XP bar +
  rank title; honey count with per-minute rate; bees `n/cap`; flowers `n/cap`; active buff chips
  (rush / rain / wasp alert with countdown); a small "recentre" button; next-unlock hint.
- **Dock** with 5 big touch targets: Hive (shop + hatch), Bees, Almanac, Achievements, Menu.
- **Hive panel**: hatch-a-bee card (cost, cap), upgrade list (name, blurb, level pips, effect now →
  next, cost button that is disabled + shows what's missing when unaffordable, locked rows show the
  unlock level), seed shop (plant-by-hand per species → `ACT.plantMode`), prestige card when available.
- **Bees panel**: sortable roster table (name, role, rank/level, trips, honey) + a hall-of-fame
  strip (top earner, most travelled, eldest); tap a row → bee card.
- **Bee card** (also opened by `select` bee): portrait (`Q.beeIcon`), name with inline rename,
  role, rank, XP bar, quirk, current thought, favourite flower, stats, buttons: Pep talk, Follow.
- **Plant card** (from `select` plant): species icon + name, growth %, pollination progress, golden
  badge, Compost button (with an in-card confirm).
- **Almanac**: species grid with `Q.speciesIcon`, locked silhouettes with unlock level, grown counts,
  golden-variant star when found.
- **Achievements table**: the full table — icon, name, description, progress bar with numbers,
  reward, earned date; filter chips (All / Earned / In progress), "n of total" header, hidden ones
  as ???; newest earned first inside Earned.
- **Menu**: sound + music sliders, day/night toggle, pixel size (auto / chunky / fine), reduced
  motion, hints, stats page (all `G.stats` nicely labelled), save export (textarea + Copy button),
  import (paste box), reset (type-to-confirm), credits line.
- **Toasts** (stacking, auto-dismiss, tap to dismiss), **achievement pop** (bigger, trophy style),
  **level-up celebration** (full-width banner with rank title + unlock list, auto-dismiss, never
  blocks play for more than ~3 s), **plant-mode banner** (species + Cancel), **event banners**.
- Panels are bottom sheets in portrait / narrow and a right-hand side drawer in landscape so the
  garden stays visible; one panel at a time; close on backdrop tap, ✕, or Escape; keyboard:
  `H` hive, `B` bees, `A` almanac, `T` trophies, `M` menu, `F` fit, `Space` nothing (don't scroll).
- Look: cream paper cards, honey-amber accents, deep brown ink, soft rounded corners, chunky 2px
  borders that echo the pixel art; `font-family: ui-rounded, "SF Pro Rounded", "Nunito", system-ui,
  sans-serif`; icons are tiny pixel-art drawn by you (inline, e.g. string maps → canvas/data-URL) or
  emoji where that reads better. Works from 768×1024 (iPad portrait) through 1180×820 (iPad
  landscape) to 1920×1080+, also a 390×844 phone without breaking. Touch targets ≥ 44 px. Respect
  `env(safe-area-inset-*)`. No text selection / callout / tap highlight / double-tap zoom on
  controls. Page background is NOT yours — the engine sets `body` background for day/night.
- Performance: no layout thrash — cache element refs, update text only on change, no per-frame DOM
  work, CSS transforms/opacity for animation, panels built lazily on first open, long lists use a
  document fragment. No `setInterval` polling — drive from `BUS`.
- The sandbox the game also runs in forbids `alert/confirm/prompt`, downloads and clipboard reads;
  `navigator.clipboard.writeText` only inside a click handler with a catch.
