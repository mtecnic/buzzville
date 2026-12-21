<div align="center">

# 🐝 Buzzville

### A tiny garden that grows itself, one bee at a time.

<img src="docs/opening.png" alt="Buzzville's opening scene: a hive, five giant sunflowers, a pond and a few bees on a small floating island" width="860">

**One HTML file. No install, no network, no libraries. Every pixel drawn by code.**

### [▶️ Play it now: mtecnic.github.io/buzzville](https://mtecnic.github.io/buzzville/)

[Play it](#%EF%B8%8F-play) · [How it plays](#-how-it-plays) · [Under the hood](#-under-the-hood) · [Build it](#%EF%B8%8F-build-and-hack)

</div>

---

## 🌻 Credit where it's due: this started with Loktar

> **Buzzville exists because of [Loktar (@loktar00) on X](https://x.com/loktar00).**
> He posted a short video of a tiny pixel-art island (a hive, five giant sunflowers, a pond, bees
> shuttling back and forth) as a **one-shot demo**. Watching it, the obvious next thought was:
> *what if the bees' honey made more flowers grow, and the patch kept expanding?*
>
> This game is that thought, taken as far as it would go. The opening scene is a faithful
> re-creation of his video, and everything after it is the "what happens next".

Loktar [tests what models can build](https://x.com/loktar00), and his demo is the spark for this whole
project: [x.com/loktar00](https://x.com/loktar00) · [github.com/loktar00](https://github.com/loktar00)

*Buzzville is an independent fan project. It is not affiliated with or endorsed by Loktar. All code and
art here were written fresh; only the idea and the opening scene come from his video.*

---

## ▶️ Play

**[Play in your browser](https://mtecnic.github.io/buzzville/)**, on desktop or iPad. Or download
**[`index.html`](index.html)** and open it from disk: it is a single self-contained file with no network
access. Progress saves in your browser.

## 🍯 How it plays

Bees leave the hive, sip nectar from flowers, and carry it home. Every trip is **honey and XP**, and
every visit **pollinates**. Pollinated flowers throw **seeds**, seeds become **sprouts**, and every sprout
pushes the **edge of the island outward**.

<div align="center">
<img src="docs/growing.png" alt="The same island, much later: dozens of flowers in a dozen colours, the hive in the middle" width="760">
<br><sub>Forty minutes in: the garden has spread, the island has grown, and the hive is busy.</sub>
</div>

### Watch it, or poke it

- **Tap a flower** to tickle out extra pollen (tap it again to open its card). **Tap a seedling** to water it.
- **Tap a bee** to meet her: rename her, give her a pep talk, or follow her around the garden.
- **Splash the pond**, catch **golden pollen motes** for a Honey Rush, **shoo wasps** off the honey,
  and **wish on shooting stars** at night.
- **Drag** to pan, **pinch or scroll** to zoom, `F` to fit the whole garden on screen.
- Plant by hand: pick a seed in the hive shop, then tap open ground.

### Grow it

| | |
|---|---|
| 📈 **40 levels** | Each with its own title, from *Window-Box Dreamer* to *Mayor of Buzzville* |
| 🌸 **13 flower species** | Sunflower, clover, daisy, poppy, lavender, tulip, coneflower, bluebell, foxglove, dahlia, rose, moonflower and honeybloom, each with its own growth stages and rare **golden** variants |
| 🛠️ **12 upgrades** | Waxed Wings, Honey Super (the hive gets taller), Bigger Baskets, Rich Soil, Lily Pond, Guard Duty, Four-Leaf Luck and more |
| 🏆 **139 trophies** | A full achievement table with progress bars, tiers, secrets and prizes |
| 📖 **Almanac** | Discover every species, find the golden ones |
| 👑 **New Colony** | Swarm to a fresh island, keep your three best bees, and earn permanent **Royal Combs** (+15 % honey and XP each) |

<div align="center">
<img src="docs/hive.png" alt="The hive panel: hatch a bee and buy upgrades" width="760">
</div>

## 🐝 Meet the bees

Every bee is an individual. There are **269 names** to draw from (*Sir Buzzalot, Beeyoncé, Major Buzzkill,
Nunya Beeswax, Bee-thoven, Buzz Aldrone, Julius Beezer, Napollen…*), four roles (forager, scout, gardener,
guard), a favourite flower, **116 quirks** and **82 running thoughts**. Each hive has a named queen too.
Bees level up, travel, earn honey, and keep their own stats.

<div align="center">
<img src="docs/bees.png" alt="The bee roster, sortable by honey, trips and more" width="760">
</div>

## 🌙 It lives while you watch

- **Day and night**, with fireflies, shooting stars and a glowing hive at night
- **Rain showers** that speed up growth, followed by **rainbows**
- **Wasp raids**, **golden pollen** drifting by, butterflies, a frog by the pond, a ladybird, the queen
  taking a lap after each level-up
- **Away for a while?** Your hive keeps working and pays out when you come back

<div align="center">
<img src="docs/night.png" alt="The garden at night, tinted blue, with fireflies" width="760">
</div>

---

## 🔧 Under the hood

Buzzville is built to be **lean**: the whole game is one ~340 KB file with no dependencies.

- **Every sprite is drawn by code.** A tiny crisp-pixel rasterizer (`src/px.js`) draws all flowers, bees,
  the hive and critters at every zoom step, then caches them. There are no image files.
- **The island is a field, not a tilemap.** The ground is the sum of soft kernels, one per patch of land;
  the island is wherever that field is high enough, painted into lazily built 128 px tiles that repaint only
  the pixels a new sprout changes. That is why the edge grows smoothly.
- **Low-res canvas, upscaled with hard pixels**, in whole-number steps, so nothing shimmers.
- **Sound is synthesized** (Web Audio): effects and a generative, mood-following music bed. No samples.
- **A frame at 500 flowers and 90 bees** takes a few milliseconds; the simulation step well under one.
- Saves are compact, sanitised on load, and exportable as a text code.

## 🛠️ Build and hack

`index.html` is generated. Edit `src/` and rebuild:

```bash
node build.mjs
```

| file | what it is |
|---|---|
| `src/px.js` | crisp pixel rasterizer + palette |
| `src/art_*.js` | sprite generators: flowers, hive, bees, critters, props |
| `src/data.js` | all the words: bee names, quirks, achievements, level titles, tips |
| `src/audio.js` | synthesized sound and generative music |
| `src/game_core.js` | tunables (`CFG`), state, save format |
| `src/game_world.js` | simulation: land field, plants, bees, seeds, weather, levels |
| `src/game_view.js` | camera, ground tiles, renderer, pointer input |
| `src/game_api.js` | queries (`Q`), actions (`ACT`), taps, boot and frame loop |
| `src/ui.*` | HUD, panels, trophy table |

### Tests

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

`engine_test.js` checks the simulation, saving and events; `ui_flow.js` walks the interface with real touch
input; `view_input.js` covers zoom, pinch, pan and tap handling; `balance.js` plays ten simulated hours and
prints when each level lands.

---

<div align="center">

**Original idea and opening scene: [Loktar (@loktar00)](https://x.com/loktar00)** 🌻
Thank you for the one-shot demo that started all of this.

</div>
