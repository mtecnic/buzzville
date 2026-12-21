/* ART · flora A — sunflower (the hero), clover, daisy, poppy, coneflower, dahlia · sprout, tuft, seed */
(() => {
  const { buf, spr, ell, rect, line, dot, mix, lite, dark, col, rng } = PX, P = PAL;
  const TAU = Math.PI * 2, UP = -TAU / 4, GA = 2.39996;   // GA = golden angle: seeds sit on a phyllotaxis spiral
  const SQ = .94;                                         // heads tilt up a little: 6 % shorter than wide
  const SIZE = [1, .94, 1.06], TINT = [0, -.04, .04];     // variants: same flower, a touch smaller + darker / bigger + lighter
  const GOLD = ['#fff8cf', '#ffdc58', '#f5b022', '#cf8212', '#8f5208'];   // golden mutation, bright → deep
  const GREEN = [P.leafLt, P.leafLt, P.leaf], LEAF = ['#5f9440', '#4a7d38', '#2b5227'], BRACT = ['#4f8a3a', P.stemLt, P.stemDk];
  const stage = (bl) => Math.round(bl * 5);               // bloom 0, .2 … 1 → row 0..5 of the size tables below
  const tone = (t, v, gold, g) => (gold ? g : t).map(x => TINT[v] < 0 ? dark(x, -TINT[v]) : lite(x, TINT[v]));

  /* Shadow = a warm step down, matched to the video's petal shadows */
  const DIM = new Map();
  const dim = (c) => { let s = DIM.get(c); if (!s) DIM.set(c, s = mix(c, '#5a2e00', .28)); return s; };
  /* One chunky petal (or leaf blade) from (x0,y0) to its tip (x1,y1), w wide — the shape everything here is built from.
     Two flat facets meet at the midrib: the one facing the upper-left light gets t[1], the other t[2]; t[0] is a
     highlight strip along the lit edge. s = [width at the base 0..1, where full width starts 0..1, tip length 0..1,
     tip bluntness: 1 = straight-sided point … .5 = round, and for blooms optionally the width 0..1 of a dark rim along
     the shaded edge — the petal's thickness, which keeps overlapping petals apart].
     No t = the petal's shadow instead: it darkens whatever it covers. b.dim (blooms only) remembers the shadow tones
     used in this sprite so that overlapping shadows never stack. */
  function petal(b, x0, y0, x1, y1, w, t, s) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), hw = w / 2;
    if (L < .7 || hw < .3) return;
    const ex = dx / L, ey = dy / L, sg = (ey > ex ? -1 : 1) / hw;     // sg flips q so that q < 0 is always the lit side
    const hi = t && col(hw < 1.6 ? t[1] : t[0]), lit = t && col(t[1]), sh = t && col(t[2]), e = t && s[4] || 0, rim = e && dim(sh);
    if (e) b.dim.add(rim);
    const xa = Math.max(0, Math.floor(Math.min(x0, x1) - hw)), xb = Math.min(b.w - 1, Math.ceil(Math.max(x0, x1) + hw));
    const ya = Math.max(0, Math.floor(Math.min(y0, y1) - hw)), yb = Math.min(b.h - 1, Math.ceil(Math.max(y0, y1) + hw));
    const ix = Math.abs(ex) > 1e-6 && 1 / ex, iy = Math.abs(ey) > 1e-6 && 1 / ey, s0 = s[0], grow = (1 - s0) / s[1], tip = s[2], blunt = s[3];
    let seen = 0, dimmed = 0;                                         // last colour shadowed and its result: runs are the norm
    for (let y = ya; y <= yb; y++) {
      const py = y + .5 - y0, ue = py * ey, ve = py * ex;
      let lo = xa, up = xb;                                           // clip the row to the petal's own slanted box, not its bounding box
      if (ix) { const m = -ue * ix, n = m + L * ix; lo = Math.max(lo, Math.floor(Math.min(m, n) + x0 - 1)); up = Math.min(up, Math.ceil(Math.max(m, n) + x0)); }
      if (iy) { const m = (ve - hw) * iy, n = (ve + hw) * iy; lo = Math.max(lo, Math.floor(Math.min(m, n) + x0 - 1)); up = Math.min(up, Math.ceil(Math.max(m, n) + x0)); }
      for (let x = lo, i = y * b.w + lo; x <= up; x++, i++) {
        const px = x + .5 - x0, u = (px * ex + ue) / L;
        if (u < 0 || u > 1) continue;
        let f = s0 + grow * u;
        if (f > 1) f = 1;
        if (u > 1 - tip) f = Math.min(f, ((1 - u) / tip) ** blunt);
        const q = (ve - px * ey) * sg, c = b.d[i];
        if (q < -f || q > f) continue;
        if (t) b.d[i] = q > f - e ? rim : q > .15 ? sh : q < .42 - f ? hi : lit;
        else if (c) {                                                 // shadow: only on what is already painted
          if (c !== seen) { seen = c; dimmed = b.dim.has(c) ? c : dim(c); b.dim.add(dimmed); }
          b.d[i] = dimmed;
        }
      }
    }
  }
  /* flat disc of radius r, squashed like every head. One native fill per row, so the hero's big disks cost next to nothing */
  function oval(b, cx, cy, r, c) {
    if (!(r > 0)) return;
    c = col(c);
    for (let ry = r * SQ, y = Math.max(0, Math.ceil(cy - ry - .5)), y1 = Math.min(b.h - 1, Math.floor(cy + ry - .5)); y <= y1; y++) {
      const d = (y + .5 - cy) / ry, hw = r * Math.sqrt(1 - d * d);
      b.d.fill(c, y * b.w + Math.max(0, Math.ceil(cx - hw - .5)), y * b.w + Math.min(b.w - 1, Math.floor(cx + hw - .5)) + 1);
    }
  }
  /* The radial bloom: n petals around (c,c), the first at angle a0, from radius r0 to r1, w wide, tones t, shape s.
     j = rng for a little angle / length jitter (seeded per variant, so a flower keeps its petals as it opens).
     cast = each petal first drops a sliver of shadow, down and to the right, on whatever already lies under it. */
  function ring(b, c, n, a0, r0, r1, w, t, s, j, cast) {
    for (let i = 0; i < n; i++) {
      const a = a0 + i * TAU / n + (j ? (j() - .5) * .15 : 0), r = r1 * (j ? 1.02 - j() * .06 : 1);
      const cs = Math.cos(a), sn = Math.sin(a) * SQ, o = w * .25;
      if (cast && o > .8) petal(b, c + cs * r0 + o * .8, c + sn * r0 + o, c + cs * r + o * .8, c + sn * r + o, w, 0, s);
      petal(b, c + cs * r0, c + sn * r0, c + cs * r, c + sn * r, w, t, s);
    }
  }
  /* n green bracts of radius G behind a young bloom. closed → the whole tight bud every species starts from; returns closed */
  function calyx(b, c, G, n, closed) {
    ring(b, c, n, UP, 0, G, G * 5 / n, BRACT, [.7, .3, .6, 1]);
    if (closed) {
      oval(b, c, c, G * .76, P.stem);
      ring(b, c, 5, UP + .6, 0, G * .8, G * .72, GREEN, [.8, .2, .7, .5]);
    }
    return closed;
  }
  /* golden mutation: three 4-point glints near the rim (single pixels on tiny blooms). R = bloom radius in px */
  function sparkle(b, c, R, Z) {
    const a = Math.min(Math.round(1.5 * Z), R / 6 | 0), h = a >> 1;
    for (const [px, py] of [[-.7, -.62], [.86, -.3], [.3, .84]]) {
      const x = c + px * R, y = c + py * R * SQ;
      for (let d = -a; d <= a; d++) { dot(b, x + d, y, GOLD[0]); dot(b, x, y + d, GOLD[0]); }
      for (let d = -h; d <= h; d++) { dot(b, x + d, y, '#ffffff'); dot(b, x, y + d, '#ffffff'); }
    }
  }
  /* a bloom's sprite: square buffer with the flower centred on pixel (c, c); draw(b, c) paints it. R = outer radius in px */
  function bloom(R, draw) {
    const c = Math.ceil(R) + 3, b = buf(c * 2 + 1, c * 2 + 1);
    b.dim = new Set();
    draw(b, c + .5);
    return spr(b, c, c);
  }

  /* ───────── sunflower ───────── measured off the video: six 60° sectors, each = a long orange petal in front, a
     yellow and a pale one behind it, and a short orange one tucked between those two. 18 tips, 24 petals. */
  const SUN_R = [0, 11, 22, 34, 43, 50], SUN_D = [0, 3.5, 9, 15, 21, 26], SUN_G = [11, 17, 25, 28, 0, 0];   // petal tips, disk, bracts
  const SUN_S = [.9, .2, .3, .7, .15];                    // the video's petal: a broad strap with a short blunt point
  function sunDisk(b, c, r, Z, n, gold) {
    const K = gold ? { rim: '#e2a336', base: '#a8650f', pit: '#7a440a', pit2: '#8a500c', rust: GOLD[1], dull: GOLD[2], under: GOLD[4], sh: GOLD[3], dot: GOLD[0] }
      : { rim: '#673c23', base: '#41281f', pit: '#29120a', pit2: '#33180e', rust: '#632a10', dull: '#4c2212', under: '#38200f', sh: P.petalDk, dot: P.core };
    const sz = Z < .8 ? 1 : Z < 1.7 ? 2 : 3, sp = sz > 1 ? sz * .88 : 1.5;        // seed size and spacing in px: chunky at every zoom
    const ri = r - Math.max(1, 3 * Z), N = (ri - sz / 2) ** 2 / (sp * sp), j = rng(77);
    oval(b, c + 1.3 * Z, c + 2 * Z, r, K.sh);                         // the disk stands proud: its shadow on the petals,
    oval(b, c + .5 * Z, c + .9 * Z, r, K.under);                      // a sliver of its underside on the lower right,
    oval(b, c, c, r, K.rim);                                          // and a paler rim around the seed bed
    oval(b, c, c, ri, K.base);
    for (let i = 2; i < N; i++) {                                     // dark pits and rusty florets on the golden-angle spiral
      const q = j(), rr = sp * Math.sqrt(i), a = i * GA;
      const x = Math.round(c + Math.cos(a) * rr - sz / 2), y = Math.round(c + Math.sin(a) * rr * SQ - sz / 2);
      const seed = q > .68 ? (i & 1 ? K.rust : K.dull) : q < .55 && (i & 2 ? K.pit : K.pit2);
      if (seed) rect(b, x, y, sz, sz, seed);
    }
    if (n && r > 6 * Z) ell(b, c, c, Math.max(1, 3.2 * Z), Math.max(1, 3.2 * Z), K.dot);   // nectar ready: the video's orange dot
  }
  function sunHead(Z, bl, v, n, gold) {
    const st = stage(bl), k = SIZE[v] * Z, R = SUN_R[st] * k, D = SUN_D[st] * k, G = SUN_G[st] * k;
    const pale = tone([P.petalLt, '#f3d565', '#e8c650'], v, gold, [GOLD[0], '#ffe98a', GOLD[1]]);
    const yel = tone(['#f9c530', '#edb527', '#e3aa22'], v, gold, [GOLD[0], GOLD[1], GOLD[2]]);
    const ora = tone(['#f0a824', '#ea9f22', '#d8931d'], v, gold, [GOLD[1], GOLD[2], GOLD[3]]);
    const N = v === 2 ? 7 : 6, sec = TAU / N, a0 = UP + [0, .5, .22][v] * sec, W = R * (.25 + (1 - bl) * .08), j = rng(31 + v);
    return bloom(Math.max(R, G) * 1.02, (b, c) => {
      if (G && calyx(b, c, G, 11, !st)) return;
      oval(b, c, c, R * .66, dim(ora[2]));                            // deep shade between the petal bases
      ring(b, c, N, a0 + sec * 2 / 3, D * .8, R, W, pale, SUN_S, j);
      ring(b, c, N, a0 + sec / 3, D * .8, R, W, yel, SUN_S, j, 1);
      ring(b, c, N, a0, D * .8, R, W * .95, ora, SUN_S, j, 1);
      ring(b, c, N, a0 + sec / 2, D * .8, R * .74, W * .8, ora, SUN_S, j, 1);
      sunDisk(b, c, D, Z, n, gold);
      if (gold) sparkle(b, c, R, Z);
    });
  }
  /* big round-heart leaf as in the video: the point of the heart sits on the stem, its two round lobes fan outward */
  function sunLeaf(Z, side, v) {
    const k = [1, .84, 1.12][v] * Z, o = Math.ceil(21 * k) + 1, b = buf(o * 2, o * 2), a = [.2, .45, -.05][v];
    const lobe = (da, c) => ell(b, o + Math.cos(a + da) * 9.5 * k * side, o + Math.sin(a + da) * 9.5 * k, 10 * k, 7.8 * k, c, (a + da) * side);
    lobe(.5, '#5c8c3d');                                  // lower lobe, turned away from the light
    lobe(-.5, P.leafLt);
    line(b, o, o, o + Math.cos(a) * 9 * k * side, o + Math.sin(a) * 9 * k, Math.max(1, .8 * k), '#446f2d');   // vein, out to the cleft
    return spr(b, o, o);
  }

  /* ───────── daisy ───────── two rings of narrow white petals round a yellow dome that dulls once the nectar is gone */
  function daisyHead(Z, bl, v, n, gold) {
    const st = stage(bl), k = SIZE[v] * Z, R = [0, 4, 7, 10, 12, 13][st] * k, D = [0, 1.5, 2.6, 3.6, 4.2, 4.6][st] * k;
    const G = [4, 5.5, 6, 0, 0, 0][st] * k, N = 13 + v, S = [.45, .5, .3, .5], j = rng(41 + v);
    const back = tone(['#e6e4cf', '#d9d8c3', '#b9bba6'], v, gold, [GOLD[1], GOLD[2], GOLD[3]]);
    const front = tone(['#ffffff', P.white, '#d3d4bf'], v, gold, [GOLD[0], GOLD[1], GOLD[2]]);
    const dome = gold ? [GOLD[0], '#c97a10', GOLD[4]] : n ? [P.petalLt, P.petal, '#cf8a1a'] : ['#e0a628', '#cf8f1e', '#a86c14'];
    return bloom(Math.max(R, G), (b, c) => {
      if (G && calyx(b, c, G, 7, !st)) return;
      ring(b, c, N, UP + TAU / N / 2, D * .6, R * .92, R * .3, back, S, j);
      ring(b, c, N, UP, D * .6, R, R * .33, front, S, j);
      oval(b, c + .5 * Z, c + .6 * Z, D, dome[2]);
      oval(b, c, c, D, dome[1]);
      ell(b, c - D * .3, c - D * .3, D * .5, D * .45, dome[0]);
      if (n && st > 2) dot(b, c - D * .35, c - D * .4, '#ffffff');
      if (gold) sparkle(b, c, R, Z);
    });
  }

  /* ───────── poppy ───────── 4–6 broad papery petals, every second one in front and brighter, each with its lit face
     turned to the upper left; black heart ringed by pale stamens that fade once the nectar is gone */
  function poppyHead(Z, bl, v, n, gold) {
    const st = stage(bl), k = SIZE[v] * Z, R = [0, 5, 8.5, 11.5, 13.5, 15][st] * k, G = [5, 6, 6, 0, 0, 0][st] * k, D = R * .3;
    const back = tone(['#d8402f', '#c02c25', '#8f1a1e'], v, gold, [GOLD[1], GOLD[2], GOLD[3]]);
    const front = tone(['#f8704f', '#e23f2e', '#b92823'], v, gold, [GOLD[0], GOLD[1], GOLD[2]]);
    const N = 4 + v, wide = .16 + 1.6 / N, j = rng(51 + v);
    return bloom(Math.max(R, G), (b, c) => {
      if (G && calyx(b, c, G, 5, !st)) return;
      for (const [first, t] of [[0, back], [1, front]]) for (let i = first; i < N; i += 2) {
        const a = UP + i * TAU / N + (j() - .5) * .2, r = R * (.94 + j() * .06), x = c + Math.cos(a) * r * .5, y = c + Math.sin(a) * r * .5 * SQ;
        b.m = 1; ell(b, x + .9 * Z, y + 1.2 * Z, r * .5, r * wide, t[2], a); b.m = 0;       // shadow on the petals below
        ell(b, x, y, r * .5, r * wide, t[2], a);                                           // the petal's shaded edge …
        ell(b, x - r * .06, y - r * .08, r * .44, r * (wide - .07), t[1], a);              // … its face …
        if (Math.sin(a + TAU / 8) < .3) ell(b, x - r * .14, y - r * .17, r * .26, r * (wide - .26), t[0], a);   // … and a sheen where it faces the light
      }
      if (st < 2) return;
      oval(b, c, c, D, gold ? GOLD[4] : '#241718');
      const stamen = n ? '#fff3a8' : '#a89c6c';
      if (D > 3) for (let i = 0; i < 10; i++) dot(b, c + Math.cos(i * TAU / 10) * D * .72, c + Math.sin(i * TAU / 10) * D * .72 * SQ, stamen);
      ell(b, c, c, D * .38, D * .38, gold ? GOLD[1] : n ? '#a9bd5e' : '#6f7d45');
      if (gold) sparkle(b, c, R, Z);
    });
  }

  /* ───────── dahlia ───────── a pompon of four petal layers, each a step smaller and deeper: coral rim → magenta heart */
  const DAHLIA = ['#ffb08c', '#f98a68', '#e06a55', '#ee6a78', '#d84a72', '#b02f68', '#d4447e', '#b52c6c', '#7e1c52'];   // [hi, lit, shade] × 3
  function dahliaHead(Z, bl, v, n, gold) {
    const st = stage(bl), k = SIZE[v] * Z, R = [0, 7, 12, 17, 21, 24][st] * k, G = [7, 9, 10, 0, 0, 0][st] * k, j = rng(61 + v);
    return bloom(Math.max(R, G), (b, c) => {
      if (G && calyx(b, c, G, 9, !st)) return;
      oval(b, c, c, R * .55, gold ? GOLD[3] : DAHLIA[8]);
      for (let i = 0; i < 4; i++) {
        const r = R * (1 - i * .22), m = i / 1.5, f = Math.min(1, m), g = Math.max(0, m - 1);
        const t = tone([0, 1, 2].map(q => mix(mix(DAHLIA[q], DAHLIA[q + 3], f), DAHLIA[q + 6], g)), v, gold,
          [GOLD[i > 2 ? 1 : 0], GOLD[i > 1 ? 2 : 1], GOLD[i ? 3 : 2]]);
        ring(b, c, 15 - i * 3 + v, UP + i * .7, r * .3, r, r * .4, t, [.7, .3, .45, .5], j, i);
      }
      const h = Math.max(1, R * .09);                     // the heart: bright with nectar, dark once emptied
      ell(b, c, c, h, h, gold ? GOLD[0] : n ? '#ffe08a' : '#7e1c52');
      if (gold) sparkle(b, c, R, Z);
    });
  }

  /* ───────── coneflower ───────── petals hang from under a domed, seed-studded cone; their tips trace a circle that
     sits below the anchor, the cone sits just above it (hence landY) */
  function coneHead(Z, bl, v, n, gold) {
    const st = stage(bl), k = SIZE[v] * Z, R = [0, 6, 10, 14, 17, 19][st] * k, C = [0, 3, 4.5, 6, 7, 7.5][st] * k;   // petal tips, cone
    const G = [5, 6, 0, 0, 0, 0][st] * k, N = 13 + v, droop = .25 + bl * .3, j = rng(71 + v);
    const pink = tone(['#f9a8cc', '#ea6ea9', '#b9447f'], v, gold, [GOLD[0], GOLD[1], GOLD[2]]);
    const cone = gold ? [GOLD[0], '#e2a336', '#a8650f', '#7a440a']          // seeds, lit, body, underside — duller once emptied
      : n ? ['#ffb637', '#d06a1e', '#8a4216', '#5c2a10'] : ['#c27a2a', '#a65620', '#7a3c16', '#532610'];
    return bloom(Math.max(R, G), (b, c) => {
      if (G && calyx(b, c, G, 7, !st)) return;
      for (let i = 0; i < N; i++) {
        const a = UP + (i + .5 + (j() - .5) * .3) * TAU / N, r = R * (1 - j() * .08), cs = Math.cos(a), sn = Math.sin(a);
        const ty = (droop + (1 - droop) * sn) * r * (sn < 0 ? .5 : 1);       // tips sag below the anchor; the ones behind the cone stay short
        petal(b, c + cs * C * .5, c + sn * C * .3, c + cs * r, c + ty, R * .3, pink, [.7, .3, .28, .5]);
      }
      const cy = c - C * .25, hx = c - C * .12, hy = cy - C * .12;
      ell(b, c, cy + C * .2, C, C * .8, cone[3]);
      ell(b, c, cy, C, C * .82, cone[2]);
      ell(b, hx, hy, C * .8, C * .62, cone[1]);
      for (let i = 0, rr; (rr = Math.sqrt(i) * 1.5) < C * .78; i++) dot(b, hx + Math.cos(i * GA) * rr, hy + Math.sin(i * GA) * rr * .78, cone[0]);
      if (n && st > 2) ell(b, c - C * .25, cy - C * .4, Math.max(1, Z), Math.max(1, Z), '#fff3a8');
      if (gold) sparkle(b, c, R, Z);
    });
  }

  /* ───────── clover ───────── the video's tiny pink-white head: a row of florets, lit on top, over a shaded underside.
     Fresh nectar shows as white floret tips. */
  const FLORET = [[-.7, .02, .36, 1], [.72, .06, .36, 2], [.3, -.26, .4, 1], [-.22, -.34, .42, 0]];   // [x, y, radius, tone] × bloom radius
  function cloverHead(Z, bl, v, n, gold) {
    const st = stage(bl), r = [1.4, 2, 2.7, 3.3, 3.7, 4][st] * [1, .9, 1.1][v] * Z;
    const t = st < 2 ? [P.leafLt, P.leaf, P.leaf, P.stem]
      : tone([n ? '#fff3ec' : P.cloverLt, n ? P.cloverLt : P.clover, P.clover, '#c58f88'], v, gold, [GOLD[0], GOLD[1], GOLD[2], GOLD[3]]);
    return bloom(r + 1, (b, c) => {
      ell(b, c, c + r * .32, r * .95, r * .5, t[3]);
      for (const [x, y, s, q] of FLORET) ell(b, c + x * r, c + y * r, s * r, s * r * 1.15, t[q]);
      if (gold) sparkle(b, c, r, Z);
    });
  }
  function cloverLeaf(Z, side, v) {                       // trefoil on a stalk that climbs: the engine's leaf slots sit low on so short a stem
    const k = [1, .85, 1.15][v] * Z, b = buf(16 * k + 4, 16 * k + 4), x = b.w / 2, y = b.h / 2, r = Math.max(1, 1.7 * k), ly = y - 3 * k;
    line(b, x, y, x + side * 2.5 * k, ly, Math.max(1, .8 * k), P.stem);
    ell(b, x + side * 3.4 * k, ly + 1.1 * k, r, r * .65, LEAF[1]);
    ell(b, x + side * 5.3 * k, ly - .1 * k, r, r * .65, P.leaf);
    ell(b, x + side * 3.4 * k, ly - 1.2 * k, r, r * .65, P.leafLt);
    return spr(b, x, y);
  }
  /* the other leaves: blades [angle (0 = straight out, + = drooping), length, width, start along the first blade]; the
     first blade is the main one and is drawn last, on top of its side lobes. s = blade shape */
  const fanLeaf = (o, s) => (Z, side, v) => {
    const k = [1, .85, 1.15][v] * Z, m = Math.ceil((o[0][1] + 6) * k) + 2, b = buf(m * 2, m * 2);
    for (let i = o.length; i--;) {
      const [a, len, w, at = 0] = o[i], x = m + Math.cos(o[0][0]) * at * k * side, y = m + Math.sin(o[0][0]) * at * k;
      petal(b, x, y, x + Math.cos(a) * len * k * side, y + Math.sin(a) * len * k, w * k, LEAF, s);
    }
    return spr(b, m, m);
  };

  const flora = (h, stemW, stem, headR, landR, landY, leaves, head, leaf) => ({ h, stemW, stem, headR, landR, landY, leaves, head, leaf });
  Object.assign(ART.flora, {
    sunflower: flora([110, 160], 9, [P.stemLt, P.stem, P.stemDk], 50, 18, 0, 2, sunHead, sunLeaf),
    clover: flora([14, 21], 1.5, [P.stemLt, P.stem, P.stemDk], 4, 2, 0, 2, cloverHead, cloverLeaf),
    daisy: flora([30, 44], 2, ['#6aa04a', '#4f8339', '#33592a'], 13, 4, 0, 2, daisyHead, fanLeaf([[.25, 9, 4.6]], [.3, .7, .3, .5])),
    poppy: flora([40, 58], 2, ['#7aa35e', '#5c8549', '#3c5c33'], 15, 4.5, 0, 2, poppyHead,
      fanLeaf([[.15, 13, 3.6], [-.8, 5, 2.8, 3], [1.1, 5, 2.8, 3], [-.7, 4, 2.4, 7], [1, 4, 2.4, 7]], [.5, .4, .6, 1])),   // feathery
    coneflower: flora([55, 78], 3, ['#55903f', '#3f7233', '#284c23'], 19, 6, -2, 2, coneHead, fanLeaf([[.35, 15, 5]], [.4, .4, .6, 1])),
    dahlia: flora([60, 86], 3.5, ['#417c3c', '#2f6031', '#1d3d20'], 24, 8, 0, 3, dahliaHead,
      fanLeaf([[.3, 15, 8], [-.5, 7, 5, 2], [1.1, 7, 5, 2]], [.6, .35, .55, 1])),                                        // three leaflets
  });

  /* ───────── seedlings, grass, flying seeds ───────── */
  const SPROUT = ['#b4d873', '#93c257', '#5f9a3f'];
  ART.sprout = (Z, f) => {
    const b = buf(22 * Z + 4, 16 * Z + 4), ax = b.w >> 1, x = ax + .5, y = b.h - 2 * Z - 2, top = y - [1.8, 5.3, 10.3][f] * Z;
    const pair = (yy, len, a) => {
      for (const s of [-1, 1]) petal(b, x, yy, x + s * Math.cos(a) * len * Z, yy - Math.sin(a) * len * Z, len * .62 * Z, SPROUT, [.4, .5, .45, .5]);
    };
    ell(b, x, y, 4.5 * Z, 1.9 * Z, '#6b4527');                                 // seed mound of darker, damp soil
    ell(b, x - .8 * Z, y - .5 * Z, 2.8 * Z, Z, P.soilDk);
    line(b, x, y - .3 * Z, x, top, Math.max(1, 1.2 * Z), SPROUT[2]);
    if (f === 0) dot(b, x, top - .5 * Z, SPROUT[1]);
    if (f === 1) pair(top, 4.6, .75);
    if (f === 2) { pair(top, 4, .95); pair((y + top) / 2, 5.6, .3); }
    return spr(b, ax, y);
  };
  const BLADE = ['#66853a', P.tuft, P.tuftDk];            // like the video's: each blade one flat tone, the lit ones on the left
  const TUFT = [   // blades back to front: [x at the base, lean, height, width, tone] in wu
    [[2.8, 1.2, 10, 3.6, 2], [-2.6, -1, 9, 3.4, 0], [.2, -.2, 14, 3.8, 1]],
    [[1.6, .8, 13, 3.8, 2], [-1.6, -1.6, 10.5, 3.4, 1], [-4, -1, 6, 2.8, 0]],
    [[4.4, 2, 8.5, 3.4, 2], [1, .6, 13.5, 3.6, 2], [-4.4, -2, 7.5, 3.2, 1], [-1.8, -.6, 11, 3.4, 0]],
    [[2.6, 1.6, 7, 3.2, 1], [-.4, -.4, 14.5, 4, 2], [-3.2, -.8, 8, 3, 0]],
  ];
  ART.tuft = (Z, v) => {
    const b = buf(18 * Z + 4, 16 * Z + 3), ax = b.w >> 1, x = ax + .5, y = b.h - 1;
    for (const [bx, lean, h, w, c] of TUFT[v])
      petal(b, x + bx * Z, y, x + (bx + lean) * Z, y - h * Z, Math.max(1, w * Z), [BLADE[c], BLADE[c], BLADE[c]], [1, .01, .62, 1]);
    return spr(b, ax, y);
  };
  ART.seed = (Z, v) => {                                  // dandelion-style: a brown grain hanging under a puff of down
    const b = buf(8 * Z + 6, 9 * Z + 6), x = b.w / 2, y = b.h / 2, s = v ? -1 : 1;
    line(b, x - s * .5 * Z, y + 1.4 * Z, x + s * .6 * Z, y - 1.2 * Z, Math.max(1, .6 * Z), '#d9d4b8');
    ell(b, x + s * .8 * Z, y - 1.8 * Z, 2.3 * Z, Math.max(1, 1.15 * Z), '#dedbc6');
    ell(b, x + s * .5 * Z, y - 2.2 * Z, 1.7 * Z, Math.max(.8, .8 * Z), '#ffffff');
    ell(b, x - s * .6 * Z, y + 2 * Z, Math.max(.8, .9 * Z), Math.max(1, 1.3 * Z), v ? '#7a5230' : '#5c3a20');
    return spr(b, x, y);
  };

  /* ───────── preview sheet ───────── */
  for (const id of ['sunflower', 'clover', 'daisy', 'poppy', 'coneflower', 'dahlia']) {
    const f = ART.flora[id];
    for (let i = 0; i <= 5; i++) ART.sheet.push([`${id} b${i / 5}`, Z => f.head(Z, i / 5, 0, i === 5, false)]);
    ART.sheet.push([`${id} empty`, Z => f.head(Z, 1, 0, false, false)], [`${id} v1`, Z => f.head(Z, 1, 1, true, false)],
      [`${id} v2`, Z => f.head(Z, 1, 2, true, false)], [`${id} gold`, Z => f.head(Z, 1, 0, true, true)],
      [`${id} leaf L`, Z => f.leaf(Z, -1, 0)], [`${id} leaf R`, Z => f.leaf(Z, 1, 0)],
      [`${id} leaf v1`, Z => f.leaf(Z, 1, 1)], [`${id} leaf v2`, Z => f.leaf(Z, -1, 2)]);
  }
  for (let f = 0; f < 3; f++) ART.sheet.push([`sprout ${f}`, Z => ART.sprout(Z, f)]);
  for (let v = 0; v < 4; v++) ART.sheet.push([`tuft ${v}`, Z => ART.tuft(Z, v)]);
  for (let v = 0; v < 2; v++) ART.sheet.push([`seed ${v}`, Z => ART.seed(Z, v)]);
})();
