# Buzzville

A cozy pixel-art idle garden. It opens on a tiny floating island — one hive, five giant sunflowers, a pond,
a handful of named bees — and grows from there: every nectar run is honey and XP, every visit pollinates,
pollinated flowers throw seeds, and each new flower pushes the edge of the island outward.

**Play:** open `index.html` in any modern browser (desktop or iPad). It is one self-contained file — no
network, no install. Progress saves in the browser.

## How it plays

- **Watch** — bees leave the hive, sip, carry nectar home. Honey buys more bees and upgrades.
- **Tap** — tickle a bloom for extra pollen (tap it again for its card), water a seedling, meet any bee
  (rename her, give her a pep talk, follow her), splash the pond, catch golden pollen motes, shoo wasps,
  wish on shooting stars.
- **Grow** — 40 levels unlock 13 flower species, 12 upgrades, rain and rainbows, night and fireflies, a
  taller hive, and finally a New Colony (prestige).
- **Collect** — an almanac of flowers (with rare golden mutations) and a full achievement table.
- Drag to pan, pinch or scroll to zoom, `F` to fit the garden on screen.

## Source layout

`index.html` is generated — edit `src/` and rebuild:

```bash
node build.mjs
```

| file | what it is |
|---|---|
| `src/px.js` | crisp pixel rasterizer + palette; every sprite is drawn by code and cached per zoom step |
| `src/art_*.js` | sprite generators: flowers, hive, bees, critters, props |
| `src/data.js` | all text: bee names, quirks, achievements, level titles |
| `src/audio.js` | synthesized sound and generative music (Web Audio, no samples) |
| `src/game_core.js` | tunables (`CFG`), state, save format |
| `src/game_world.js` | simulation: land field, plants, bees, seeds, weather, levels |
| `src/game_view.js` | camera, ground tiles, renderer, pointer input |
| `src/game_api.js` | `Q` queries, `ACT` actions, taps, boot and frame loop |
| `src/ui.*` | HUD, panels, achievement table |

The ground is a sum of soft kernels (one per patch of land); the island is wherever that field is high
enough, painted into lazily built 128 px tiles that only repaint the pixels a new flower changes.

## Tests

Playwright scripts drive the built page in headless Chromium:

```bash
node dev/test/engine_test.js
```

```bash
node dev/test/ui_flow.js
```

```bash
node dev/test/view_input.js
```

```bash
node dev/test/balance.js
```

`engine_test.js` checks the simulation, saving and events; `ui_flow.js` walks the interface with real
touch input; `view_input.js` covers zoom, pinch, pan and tap handling; `balance.js` plays ten simulated
hours and prints when each level lands.
