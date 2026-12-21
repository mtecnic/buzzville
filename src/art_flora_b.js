/* ART · flora set B — lavender, tulip, bluebell, foxglove, rose, moonflower, honeybloom (pure generators, cached by the engine) */
(() => {
  const PI = Math.PI, UP = -PI / 2, DOWN = PI / 2, rad = (deg) => deg * PI / 180, lerp = (a, b, t) => a + (b - a) * t;
  const GOLD = ['#fff6b8', '#ffd445', '#f2a516', '#b8700c'], GLINT = '#fff8cf', NECTAR = '#ffd84a';
  const bead = (gold) => (gold ? GLINT : NECTAR);   // nectar cue, kept visible on a golden flower
  const SIZE = [1, .94, 1.06];                       // variant → scale
  const stage = (b) => Math.round(b * 5);            // bloom 0..1 → growth step 0..5
  const FL = .94;                                    // blooms face us tilted up a little: 6 % shorter than wide

  /* Drawing surface in world units: origin = centre of the anchor pixel, y down.
     l, t, r, d = how far the art may reach left / up / right / down from the anchor.
     Two-tone shapes take (lit, shade): `lit` always lands on the half that faces the light (upper-left). */
  function pad(Z, l, t, r, d) {
    const b = PX.buf((l + r) * Z + 4, (t + d) * Z + 4), ox = Math.ceil(l * Z) + 1.5, oy = Math.ceil(t * Z) + 1.5;
    const X = (x) => ox + x * Z, Y = (y) => oy + y * Z;
    const poly = (pts, c) => PX.poly(b, pts.map((q, i) => (i & 1 ? Y(q) : X(q))), c);
    /* Two-tone leaf along the quadratic Bézier (x0,y0) → (cx,cy) → (x1,y1). o.p moves the widest point (<1 toward the base,
       >1 toward the tip), o.round blunts the ends — PX.petal's shapes, but as polygons, so the cost follows the leaf's
       own area instead of the square around it. */
    function blade(x0, y0, cx, cy, x1, y1, wid, lit, shade = lit, o = {}) {
      const hw = Math.max(wid, 1.3 / Z) / 2, N = Math.max(3, Math.min(12, Math.ceil(Math.sqrt(Math.hypot(x1 - x0, y1 - y0) * wid) * Z / 1.6)));
      const bent = Math.abs((cx - x0) * (y1 - y0) - (cy - y0) * (x1 - x0)) > 1e-6, rib = [], left = [x0, y0], right = [x0, y0];
      for (let i = 1; i < N; i++) {
        const t = (1 - Math.cos(PI * i / N)) / 2, u = 1 - t, k = Math.pow(t, o.p || 1);   // samples crowd toward both ends
        const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
        const tx = u * (cx - x0) + t * (x1 - cx), ty = u * (cy - y0) + t * (y1 - cy);
        const n = hw * (o.round ? Math.sqrt(1 - (2 * k - 1) * (2 * k - 1)) : Math.sin(PI * k)) / (Math.hypot(tx, ty) || 1);
        left.push(x + ty * n, y - tx * n); right.push(x - ty * n, y + tx * n);
        if (bent) rib.unshift(x, y);   // a straight leaf closes along its chord
      }
      left.push(x1, y1); right.push(x1, y1);
      const c1 = x1 - x0 > y1 - y0;   // does the left half face the light?
      poly(left.concat(rib), c1 ? lit : shade); poly(right.concat(rib), c1 ? shade : lit);
    }
    return {
      Z, poly, blade,
      ell: (x, y, rx, ry, c, rot, lvl) => PX.ell(b, X(x), Y(y), rx * Z, ry * Z, c, rot, lvl),
      line: (x0, y0, x1, y1, w, c) => PX.line(b, X(x0), Y(y0), X(x1), Y(y1), Math.max(w * Z, 1), c),
      /** straight blade: starts at (x, y), points along angle a (0 = right, +π/2 = down) */
      petal(x, y, a, len, wid, lit, shade, o) {
        const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
        blade(x, y, x + dx / 2, y + dy / 2, x + dx, y + dy, wid, lit, shade, o);
      },
      /** crisp square dot, never smaller than one pixel */
      pip(x, y, r, c) {
        const d = Math.max(1, Math.round(2 * r * Z));
        PX.rect(b, Math.round(X(x) - d / 2), Math.round(Y(y) - d / 2), d, d, c);
      },
      /** sparkle of the golden mutation: a 4-point glint with a white heart, sized like flora A's (R = radius of the thing it sits on) */
      glint(x, y, R = 12) {
        const gx = X(x) | 0, gy = Y(y) | 0, a = Math.min(Math.round(1.5 * Z), R * Z / 6 | 0), h = a >> 1;
        for (let i = -a; i <= a; i++) { PX.dot(b, gx + i, gy, GLINT); PX.dot(b, gx, gy + i, GLINT); }
        for (let i = -h; i <= h; i++) { PX.dot(b, gx + i, gy, '#ffffff'); PX.dot(b, gx, gy + i, '#ffffff'); }
      },
      spr: () => PX.spr(b, ox - .5, oy - .5),
    };
  }

  /** soft glow round a bloom of radius R centred on the anchor: two ordered-dither rings, faint enough to sit on any ground */
  function halo(p, R, c) {
    const g = PX.alpha(c, .36);
    p.ell(0, 0, R + 4.2, (R + 4.2) * FL, g, 0, .25);
    p.ell(0, 0, R + 1.4, (R + 1.4) * FL, g, 0, .5);
  }

  /** bell seen from outside in three flat tones: round shoulder at (x, y), mouth L further along direction a, lips flaring by `flare` */
  function bell(p, x, y, a, L, W, c, flare) {
    const cs = Math.cos(a), sn = Math.sin(a), h = W / 2 * (sn > cs ? 1 : -1), f = 1 + .35 * flare;   // +w = the side facing the light
    const at = ([u, w]) => [x + cs * u * L - sn * w * h, y + sn * u * L + cs * w * h];
    p.poly([[0, -.4], [.16, -.7], [.6, -.8], [.82, -.86], [1, -f], [1, f], [.82, .86], [.6, .8], [.16, .7], [0, .4]].flatMap(at), c[1]);
    p.poly([[0, .4], [0, .08], [.4, .24], [1, .38], [1, f], [.82, .86], [.6, .8], [.16, .7]].flatMap(at), c[0]);
    p.poly([[.16, -.7], [.6, -.8], [.82, -.86], [1, -f], [1, .32 - f], [.6, -.48], [.2, -.4]].flatMap(at), c[2]);
  }

  /* ── leaves the engine hangs on its stems ── */
  /** upright lance leaf that arches away from the stem (tulip) */
  function lance(Z, side, v, c) {
    const p = pad(Z, 20, 24, 20, 3), L = 20 - v * 1.5;
    p.blade(0, 0, side * (3 + v), -L * .7, side * (12 + v * 2), -L * .86, 6, c[0], c[1]);
    return p.spr();
  }
  /** heart leaf on a short stalk, drooping a little (moonflower, honeybloom) */
  function heart(Z, side, v, c, L, rib) {
    const a = side > 0 ? rad(14 + v * 10) : PI - rad(14 + v * 10), cs = Math.cos(a), sn = Math.sin(a);
    const p = pad(Z, L + 6, L, L + 6, L + 2);
    p.line(0, 0, cs * 3.5, sn * 3.5, 1.4, c[1]);
    for (const q of [-1, 1])   // the two lobes either side of the stalk
      p.ell(cs * (3 + L * .2) - sn * q * L * .22, sn * (3 + L * .2) + cs * q * L * .22, L * .24, L * .24, c[q * cs < 0 ? 0 : 1]);
    p.petal(cs * 2.5, sn * 2.5, a, L, L * .8, c[0], c[1], { p: .62 });
    if (rib) p.line(cs * 3.5, sn * 3.5, cs * (L + 1.5), sn * (L + 1.5), 0, rib);
    return p.spr();
  }

  /* ── lavender: sage cushion under a fan of violet spikes ── */
  const SAGE = ['#a8c39b', '#7c9f79', '#53795c', '#375645'];
  const LAV = [['#cdb0f7', '#9d74e4', '#6845b5'], ['#b9b8fa', '#8380ea', '#5350ba'], ['#e3b0f2', '#b874dc', '#85469f']];
  /** flower spike: stacked florets, light on the upper-left of each */
  function spike(p, x, y, a, L, W, c) {
    const cs = Math.cos(a), sn = Math.sin(a), m = Math.round(L / 2.8);
    if (p.Z < .8 || m < 3) { p.petal(x, y, a, L, W, c[0], c[1], { p: .8 }); return; }
    p.petal(x - cs, y - sn, a, L + 1, W, c[2], c[2], { p: .8 });
    for (let j = 0; j < m; j++) {
      const u = (j + .55) / m, rr = W / 2 * (1.05 - .6 * u), fx = x + cs * L * u, fy = y + sn * L * u;
      p.ell(fx, fy, rr * .75, rr, c[1], a);
      p.ell(fx - rr * .35, fy - rr * .3, rr * .55, rr * .45, c[0]);
    }
  }
  function lavender(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], f = [.3, .55, .85, 1, 1, 1][k] * s, c = gold ? GOLD : LAV[v];
    const p = pad(Z, 30, 56, 30, 5), rf = PX.rng(11 + v), far = Z < .7;   // zoomed out: fewer, fatter needles
    const fan = (cnt, spread, arc, len, y, tone) => {   // one row of needle leaves
      for (let i = 0; i < cnt; i++) {
        const t = i / (cnt - 1) * 2 - 1, a = UP + rad(arc) * t + (rf() - .5) * .16, i0 = Math.min(2, tone + (t > .2));
        p.petal(t * spread * f, y * f, a, len * (1 - .3 * t * t) * f, (far ? 7 : 3.8) * f, SAGE[i0], SAGE[i0 + 1], { p: .8 });
      }
    };
    if (k) p.ell(0, -4 * f, 13 * f, 5.5 * f, SAGE[2]);   // solid heart of the cushion
    fan(k ? far ? 5 : 11 : 3, 9, k ? 68 : 30, 19, k ? -2 : 3, 2);
    if (k) fan(far ? 4 : 9, 7.5, 58, 15.5, -1, 1);
    if (k > 1) {
      const ns = [6, 5, 7][v], rs = PX.rng(21 + v), sp = [], grow = [0, 0, .4, .7, .9, 1][k];
      const L = [0, 0, 4, 8, 12.5, 15.5][k] * s, W = [0, 0, 2.4, 3.4, 4.4, 4.8][k] * s;
      const tone = k < 4 ? c.map((q, i) => PX.mix(SAGE[i], q, (k - 2) * .5)) : c;   // buds start sage green
      for (let i = 0; i < ns; i++) {
        const t = i / (ns - 1) * 2 - 1;
        sp.push({ t, a: UP + t * rad(31) + (rs() - .5) * .14, len: (17 - 4 * t * t + rs() * 3) * grow * s });
      }
      for (let q = 0; q < ns; q++) {   // outer spikes first, centre ones in front
        const { t, a, len } = sp[q % 2 ? ns - 1 - (q >> 1) : q >> 1], cs = Math.cos(a), sn = Math.sin(a);
        const x0 = t * 8 * s, y0 = -13 * s, x1 = x0 + cs * len, y1 = y0 + sn * len;
        p.line(x0, y0, x1, y1, 1.2, SAGE[1]);
        spike(p, x1, y1, a, L, W, tone);
        if (n && k === 5) for (const u of far ? [.92] : [.34, .92]) p.pip(x1 + cs * L * u + (u < .5 ? 1 : 0), y1 + sn * L * u, u < .5 ? .6 : .9, bead(gold));   // nectar beads, one crowning the spike
        if (gold && k === 5 && q % 3 === 0) p.glint(x1 + cs * L * .8 - 1, y1 + sn * L * .8);
      }
    }
    if (k) fan(far ? 3 : 7, 6, 50, 10.5, 1, 0);
    return p.spr();
  }

  /* ── tulip: three-petal cup ── */
  const TULIP = [['#ff8a66', '#e5402f', '#aa1f2a', '#701322'], ['#fdfcd2', '#f1ec74', '#cdc848', '#8d8d2c'], ['#ffc9d9', '#f58cb0', '#c95681', '#8f3058']];
  const TULIP_GREEN = ['#74aa55', '#4f8a43', '#336a33'];
  function tulip(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], c = gold ? GOLD : TULIP[v], G = TULIP_GREEN, p = pad(Z, 14, 27, 14, 5);
    if (k < 2) {   // green bud, colour just showing at the tip
      p.petal(0, 1.5, UP, (9 + k * 4) * s, (5 + k * 2) * s, G[0], G[1], { p: .6 });
      if (k) p.petal(0, -5 * s, UP, 7.5 * s, 4.4 * s, c[0], c[1], { p: .7 });
      return p.spr();
    }
    const open = [0, 0, 0, .06, .17, .3][k], L = [0, 0, 15, 19, 20, 20][k] * s, W = [0, 0, 8, 9.5, 9.5, 9.5][k] * s;
    if (k > 3) {   // looking into the cup: shaded back petal and, when nectar is ready, the stamens
      p.petal(0, -3 * s, UP, L - 2.5 * s, W * 1.15, c[2], c[3], { p: .6 });
      if (n) for (const [x, y] of [[-1.7, -15.2], [1.7, -15.2], [0, -17.4]]) p.pip(x * s, y * s, .6, bead(gold));
    }
    p.ell(0, 1.2, 2.2, 1.7, G[1]);
    if (k > 2) for (const q of [-1, 1]) p.petal(q * 2.2 * s, 1, UP + q * open, L, W, c[1], c[2], { p: .6 });
    p.petal(0, 1.6, UP, L * [0, 0, 1, 1, .86, .78][k], W * 1.3, c[0], c[1], { p: .6 });
    if (gold) { p.glint(-4 * s, -9 * s, 9); p.glint(5 * s, -15 * s, 9); }
    return p.spr();
  }

  /* ── bluebell: strap leaves, one arching stem, a row of hanging bells ── */
  const BELL = [['#aab8ff', '#727fe8', '#474db0'], ['#c4adff', '#8d75e6', '#5b47ad'], ['#a9d0ff', '#6a98ea', '#3f62b4']];
  const STRAP = ['#62a455', '#3f7f45', '#285c36'];
  function bluebell(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], d = v === 1 ? -1 : 1, c = gold ? GOLD : BELL[v], p = pad(Z, 30, 48, 30, 6);
    const ll = [6, 11, 16, 17, 17, 17][k] * s;
    // strap leaves: [lean in degrees from vertical, length]; the first two sit behind
    [[-66, .85], [62, .9], [d * 84, .7], [-34, 1], [30, .95]].slice(k ? k > 1 ? 0 : 1 : 3).forEach(([deg, len], i, all) => {
      const a = rad(deg), L = ll * len, back = all.length - i > 3 ? 1 : 0;
      p.blade(0, 1, Math.sin(a) * L * .3, -L * .85, Math.sin(a) * L, -Math.cos(a) * L - L * .12, 4.4, STRAP[back], STRAP[back + 1]);
    });
    if (k < 2) return p.spr();
    // stem: bows a little away from side d, then arches far over it, so the bells hang in a row clear of the leaves
    const ss = [0, 0, .45, .72, .92, 1][k] * s, at = (t) => [(22 * t * t - 14 * t * (1 - t)) * d * ss, (-114 * t * (1 - t) - 26 * t * t) * ss - 1];
    for (let i = 0; i < 10; i++) p.line(...at(i / 10), ...at((i + 1) / 10), lerp(1.9, 1.2, i / 9), STRAP[1]);
    const nb = [4, 5, 6][v], z = [0, 0, .34, .52, .8, 1][k] * s * (1.12 - nb * .03), tone = k < 4 ? STRAP.map((g, i) => PX.mix(g, c[i], (k - 2) * .45)) : c;
    for (let i = 0; i < nb; i++) {   // from the biggest bell out to the tip buds: each one's lit edge shows against the one behind
      const u = i / (nb - 1), [ax, ay] = at(lerp(.44, .98, u)), q = lerp(1, .6, u) * z;
      const hx = ax + d * 1.2 * q, hy = ay + 2.4 * q, a = DOWN - d * rad(5), L = 9.6 * q, W = 7.6 * q * [0, 0, .6, .65, .8, 1][k];
      const mx = hx + Math.cos(a) * L, my = hy + Math.sin(a) * L;
      p.line(ax, ay, hx, hy, 1, STRAP[1]);
      bell(p, hx, hy, a, L, W, tone, k === 5 ? 1 : 0);
      if (k < 5) continue;
      p.line(mx - W * .1, my - .4, mx + W * .6, my - .4, 1, c[2]);   // shadow under the lip
      if (n && (Z >= .7 || i < 2)) p.pip(mx, my + 1, .6, bead(gold));   // nectar bead peeking out (zoomed out: only under the big bells)
      if (gold && (!i || i === nb - 1)) p.glint(hx - W * .15, hy + L * .5, 9);
    }
    return p.spr();
  }

  /* ── foxglove: leafy rosette, tall spire of speckled bells that open from the bottom up ── */
  const FOX = [['#f9b0d2', '#e66fab', '#b24382'], ['#e5a8ec', '#c169ca', '#8b3e9a'], ['#ffe3ea', '#f6adc7', '#d07499']];
  const FOXLEAF = ['#84b257', '#5c8f42', '#3c6b32'], SPECK = '#8a1f55';
  const TIER = [24, 33, 41.5, 49.5, 57, 64, 70.5, 76.5, 82, 87, 91.5, 95.5];   // heights of the bell tiers up the spire
  function foxglove(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], c = gold ? GOLD : FOX[v], lean = (v - 1) * 3.5, p = pad(Z, 20, 116, 20, 10);
    const rs = [.4, .65, 1, 1, 1, 1][k] * s, throat = PX.lite(c[0], .6), dot = gold ? GOLD[3] : SPECK;
    // rosette: [screen angle, length, tone] — back leaves, side leaves, then the ones lying toward the viewer
    (k ? [[-150, 14, 1], [-30, 14, 1], [178, 16, 0], [2, 16, 0], [128, 10, 0], [52, 10, 0]] : [[-125, 14, 0], [-55, 14, 0]])
      .forEach(([deg, len, t]) => p.petal(0, k ? -1 : 1, rad(deg), len * rs, 7.5 * rs, FOXLEAF[t], FOXLEAF[t + 1], { p: .8 }));
    const tiers = [0, 0, 2, 5, 9, 12][k], open = [0, 0, 0, 2, 5, 7][k];
    if (!tiers) return p.spr();
    const top = (TIER[tiers - 1] + 7) * s, sx = (h) => lean * (h / 105) * (h / 105);
    for (let i = 0; i < 6; i++) p.line(sx(top * i / 6), -top * i / 6 - 1, sx(top * (i + 1) / 6), -top * (i + 1) / 6 - 1, lerp(2.8, 1.4, i / 5), FOXLEAF[1]);
    const glove = (x, y, a, z) => {   // one open bell and its pale lip, speckled (or beaded with nectar)
      const L = 10.5 * z, mx = x + Math.cos(a) * L, my = y + Math.sin(a) * L, ux = -Math.sin(a) * 1.7 * z, uy = Math.cos(a) * 1.7 * z;
      bell(p, x, y, a, L, 7 * z, c, 1);
      p.ell(mx, my - .5 * z, 1.5 * z, 3.4 * z, throat, a);
      if (Z * z > 1.2) { p.pip(mx + ux, my + uy - .5 * z, .5, dot); p.pip(mx - ux, my - uy - .5 * z, .5, dot); }
      if (Z * z > .6) p.pip(mx, my - .5 * z, .55, n ? gold ? GOLD[1] : NECTAR : dot);
    };
    for (let j = tiers - 1; j >= 0; j--) {
      const h = TIER[j] * s, x = sx(h), z = (1 - .62 * j / 11) * s;
      if (j < open) {   // whorl of three: the side bells droop outward (right one half a step higher), the middle one faces us
        glove(x - 1, -h, DOWN + rad(40), z); glove(x + 1, -h - 4 * z, DOWN - rad(40), z); glove(x, -h - 2.5 * z, DOWN, z * .9);
        continue;
      }
      const q = lerp(1, .6, (j - open) / (tiers - open)), t = Math.max(0, .75 - (j - open) * .3);   // buds: flushed ones about to open, green toward the tip
      const lit = PX.mix(FOXLEAF[0], c[0], t), shade = PX.mix(FOXLEAF[1], c[1], t);
      for (const side of [-1, 1, 0])
        p.petal(x + side * 1.2 * z, -h - 3 * z + Math.abs(side), DOWN - side * rad(32), 7.5 * z * q, 5 * z * q, lit, shade, { round: true, p: 1.3 });
    }
    if (gold && k === 5) { p.glint(-7, -62 * s); p.glint(8, -38 * s); p.glint(sx(top) + 4, -top + 12); }
    return p.spr();
  }

  /* ── rose: rounded bush of leafy mounds, swirled red roses ── */
  const BUSH = ['#69a04a', '#447b39', '#2c5a2d', '#1c3f23'];
  const ROSE = [['#ff8a78', '#e23a40', '#a5182c', '#65091c'], ['#f887a2', '#cf2f5c', '#8c143d', '#560a27'], ['#ffa07a', '#ee5330', '#ad2a22', '#6b1414']];
  // the bush is eight leafy mounds, back to front: x, y, rx, ry, sunlit leaves on its crown?
  const MOUND = [[8, -40, 13, 12, 1], [-7, -38, 14, 12, 1], [19, -25, 12, 13, 0], [-19, -25, 12, 13, 1], [1, -26, 15, 13, 1],
    [13, -9, 17, 12, 0], [-13, -10, 17, 12, 1], [0, -7, 15, 11, 0]];
  const SPOT = [[-13, -34, 7], [-2, -19, 7.2], [19, -23, 6.6], [9, -41, 6.3], [-23, -14, 5.6]];   // roses: x, y, radius
  function rose(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], c = gold ? GOLD : ROSE[v], p = pad(Z, 34, 58, 34, 8);
    if (!k) {   // rooted cutting: twig with three leaves
      p.line(0, 0, 0, -7, 1.3, BUSH[2]);
      [[-150, -3], [-30, -5], [-90, -7]].forEach(([deg, y]) => p.petal(0, y, rad(deg), 5.5, 3.6, BUSH[0], BUSH[1]));
      return p.spr();
    }
    const f = [0, .4, .7, .92, 1, 1][k] * s;
    for (const [x, y, rx, ry, cap] of MOUND) {   // every mound is a ball in flat bands, lit from the upper left
      p.ell(x * f, y * f, rx * f, ry * f, BUSH[3]);
      p.ell((x - rx * .07) * f, (y - ry * .12) * f, rx * .93 * f, ry * .88 * f, BUSH[2]);
      p.ell((x - rx * .27) * f, (y - ry * .33) * f, rx * .6 * f, ry * .55 * f, BUSH[1]);
      if (cap) for (const q of [-1, 1])   // a pair of sunlit leaves on its crown
        p.petal((x - rx * .34) * f, (y - ry * .42) * f, rad(q < 0 ? 200 : -50), rx * .42 * f, rx * .24 * f, BUSH[0]);
    }
    const rl = PX.rng(41 + v), lf = lerp(.6, 1, f);
    for (let i = 0; i < 12; i++) {   // leaves breaking the outline
      const a = rad(196 - i * 212 / 11) + (rl() - .5) * .2, cx = Math.cos(a), sy = -Math.sin(a), t = cx - sy > .4 ? 2 : cx - sy < -.5 ? 0 : 1;
      p.petal(cx * 27 * f, (-23 + sy * 25) * f, Math.atan2(sy, cx) + (rl() - .5) * .6, 6 * lf, 4.4 * lf, BUSH[t], BUSH[t + 1], { p: .8 });
    }
    if (k < 3) return p.spr();
    const nr = [4, 5, 3][v];
    for (let i = 0; i < nr; i++) {
      const x = SPOT[i][0] * f, y = SPOT[i][1] * f, R = SPOT[i][2] * s * [0, 0, 0, .34, .7, 1][k] * (v === 2 ? 1.1 : 1);
      for (const deg of [150, 30, 95]) p.petal(x, y, rad(deg), R + 3.2, 5, BUSH[0], BUSH[1], { p: 1.3 });   // leaves framing the flower
      p.ell(x + .5, y + .6, R, R * FL, c[3]);                                  // the shadow it drops on the bush
      p.ell(x, y, R, R * FL, c[2]);
      if (k < 4) continue;                                                     // still a tight dark bud
      p.ell(x - R * .12, y - R * .14, R * .82, R * .78, c[1]);                 // outer petals catching the light
      p.ell(x - R * .3, y - R * .36, R * .4, R * .32, c[0]);
      if (R * Z > 4.5) {   // the swirl: one dark line winding out from the heart
        const turn = (t) => { const a = 5.2 + t * 8.2, r = R * (.1 + .6 * t); return [x + Math.cos(a) * r, y + Math.sin(a) * r * FL]; };
        for (let j = 0; j < 10; j++) p.line(...turn(j / 10), ...turn((j + 1) / 10), R * .15, c[2]);
      }
      p.pip(x, y, R * .14, n && k === 5 ? bead(gold) : c[3]);
    }
    if (gold && k === 5) { p.glint(-20 * f, -40 * f); p.glint(26 * f, -30 * f); p.glint(5 * f, -10 * f); }
    return p.spr();
  }

  /* ── moonflower: five-lobed trumpet star in a faint glow ── */
  const MOON = ['#ffffff', '#dcebfb', '#b3cbee', '#8ba5db'], TEAL = ['#4d9c8d', '#2f7a70', '#1c5553'], HALO = '#cfe4ff';
  function moonflower(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], c = gold ? GOLD : MOON, p = pad(Z, 26, 26, 26, 26);
    if (k < 2) {   // furled bud, white twist showing at the tip
      p.petal(0, 1.5, UP, (10 + k * 5) * s, (5.5 + k * 1.5) * s, TEAL[0], TEAL[1], { p: .7 });
      if (k) { p.petal(0, -5 * s, UP, 10 * s, 5 * s, c[0], c[1], { p: .8 }); p.line(-1.2 * s, -8 * s, 1.2 * s, -11 * s, 1, c[2]); }
      return p.spr();
    }
    const R = [0, 0, 7.5, 11.5, 14.5, 17][k] * s, wide = [0, 0, .6, .74, .85, .92][k], a0 = UP + rad([0, 9, -9][v]);
    const dir = (i, half) => { const a = a0 + (i + (half ? .5 : 0)) * rad(72); return [Math.cos(a), Math.sin(a) * FL]; };
    if (k > 3) halo(p, R, gold ? GOLD[0] : HALO);
    if (k < 4) for (let i = 0; i < 5; i++) { const [x, y] = dir(i, true); p.petal(0, 0, Math.atan2(y, x), R * .8, R * .45, TEAL[0], TEAL[1]); }   // sepals still showing
    [2, 1, 3, 0, 4].forEach((i) => {   // lower-right lobes first so the lit ones overlap them
      const [x, y] = dir(i), t = x + y > .3 ? 1 : 0;
      p.petal(-x, -y, Math.atan2(y, x), R * Math.hypot(x, y) + 1, R * wide, c[t], c[t + 1], { p: 1.2 });
    });
    if (k > 3) [2, 1, 3, 0, 4].forEach((i) => {   // the trumpet's throat: the same star one tone deeper
      const [x, y] = dir(i), t = x + y > .3 ? 2 : 1;
      p.petal(0, 0, Math.atan2(y, x), R * .52, R * wide * .6, c[t], c[t + 1], { p: 1.2 });
    });
    const star = [], hot = n ? bead(gold) : c[2];
    for (let i = 0; i < 5; i++) { const [x, y] = dir(i), [u, w] = dir(i, true); star.push(x * R * .56, y * R * .56, u * R * .17, w * R * .17); }
    p.poly(star, hot);
    p.pip(0, 0, R * .1, n ? '#ffffff' : c[3]);
    if (gold) { p.glint(-R * .6, -R * .55); p.glint(R * .7, -R * .2); p.glint(-R * .15, R * .7); }
    return p.spr();
  }

  /* ── honeybloom: six broad amber petals around a honeycomb, dripping honey when the nectar is in ── */
  const AMBER = ['#ffd45a', '#f6a31c', '#cf720a', '#9a4c05'], PALE = ['#fff0b0', '#fbd35c', '#eaae30'], WAX = '#ffeaa6';
  const HB_GREEN = ['#5f9a42', '#3f7632', '#285224'];
  function honeybloom(Z, b, v, n, gold) {
    const k = stage(b), s = SIZE[v], c = gold ? GOLD : AMBER, G = HB_GREEN, p = pad(Z, 34, 34, 34, 46);
    if (k < 2) {   // plump bud, amber showing at the tip
      p.petal(0, 2, UP, (10 + k * 4) * s, (7.5 + k * 3) * s, G[0], G[1], { p: .6 });
      if (k) p.petal(0, -5 * s, UP, 9 * s, 7 * s, c[0], c[1], { p: .65 });
      return p.spr();
    }
    const R = [0, 0, 10, 16, 21.5, 26][k] * s, wide = [0, 0, .46, .56, .64, .7][k], a0 = rad([0, 5, -5][v]);
    const ring = (off, len, wid, tones) => {
      for (const i of [1, 2, 0, 3, 5, 4]) {   // shaded lower-right petals first
        const a = a0 + off + i * rad(60), x = Math.cos(a), y = Math.sin(a) * FL, t = x + y > .3 ? 1 : 0;
        p.petal(x * R * .15, y * R * .15, Math.atan2(y, x), (len - .15) * R * Math.hypot(x, y), wid * R, tones[t], tones[t + 1], { p: 1.1 });
      }
    };
    if (k > 3) halo(p, R, gold ? '#fff6c0' : '#ffd65a');
    if (k > 2) ring(0, .96, .46, gold ? ['#ffffff', '#fff3a8', '#f7d250'] : PALE);   // pale back ring peeks between the petals
    ring(rad(30), 1, wide, c);
    // honeycomb: seven cells, full and glossy when nectar is ready, dark and empty after a visit
    const rc = R * .178, cell = n ? gold ? ['#fff3a8', '#ffc928', '#e08f0a'] : ['#ffd45a', '#ee9410', '#b86206'] : ['#b56a1a', '#8a4a0e', '#613207'];
    const hex = (x, y, r) => { const q = []; for (let i = 0; i < 6; i++) q.push(x + r * Math.cos(UP + i * PI / 3), y + r * Math.sin(UP + i * PI / 3) * FL); return q; };
    const cells = [[0, 0]]; for (let i = 0; i < 6; i++) cells.push([Math.cos(i * PI / 3) * rc * 1.732, Math.sin(i * PI / 3) * rc * 1.732 * FL]);
    if (rc * Z < 3.2) {   // too small for cell walls: wax disc with honey dots
      p.ell(0, 0, rc * 2.6, rc * 2.6 * FL, WAX);
      for (const [x, y] of cells) p.pip(x, y, rc * .45, cell[1]);
    } else for (const [x, y] of cells) {
      p.poly(hex(x, y, rc + .1), WAX);
      p.poly(hex(x, y, rc * .76), cell[2]);
      p.poly(hex(x - rc * .1, y - rc * .1, rc * .65), cell[1]);
      p.pip(x - rc * .3, y - rc * .32, .5, cell[0]);
    }
    if (n && k === 5) {   // honey runs down the lowest petal and hangs as a drop
      const x = -Math.sin(a0) * R, y = Math.cos(a0) * R * FL;   // that petal's tip
      p.line(x * .4, y * .4, x, y + 4, 1.8, cell[0]);
      p.poly([x, y + 2.5, x + 3.1, y + 8.7, x - 3.1, y + 8.7], cell[1]);   // teardrop: a cone tangent to its round belly
      p.ell(x, y + 10.3, 3.5, 3.5, cell[1]);
      p.ell(x - 1, y + 9.8, 1.6, 2.4, cell[0]);
      p.pip(x - 1.3, y + 9.4, .5, '#ffffff');
    }
    if (gold) { p.glint(-R * .72, -R * .5); p.glint(R * .78, -R * .3); p.glint(-R * .3, R * .8); }
    return p.spr();
  }

  /* Stemless species: the head sprite is the whole plant, anchored at the centre of its footprint on the ground (foliage that
     lies toward the viewer reaches a little below the anchor). landY ≈ plant height / 1.6: bees perch there and the engine
     hangs its selection marker at 1.6 × that. `stem` / `leaf` are still filled in (foliage tones, a plain lance leaf) so
     every species has the same shape; with leaves: 0 the engine never asks for them. */
  const stemless = (green) => ({ h: [0, 0], stemW: 0, stem: green, leaves: 0, leaf: (Z, side, v) => lance(Z, side, v, green) });
  Object.assign(ART.flora, {
    lavender: { ...stemless(SAGE.slice(1)), headR: 22, landR: 16, landY: -33, head: lavender },
    tulip: { h: [34, 46], stemW: 3, stem: TULIP_GREEN, headR: 9, landR: 5, landY: -9, leaves: 2, head: tulip, leaf: (Z, side, v) => lance(Z, side, v, TULIP_GREEN) },
    bluebell: { ...stemless(STRAP), headR: 18, landR: 7, landY: -27, head: bluebell },
    foxglove: { ...stemless(FOXLEAF), headR: 17, landR: 8, landY: -64, head: foxglove },
    rose: { ...stemless(BUSH.slice(0, 3)), headR: 30, landR: 22, landY: -34, head: rose },
    moonflower: { h: [46, 64], stemW: 3, stem: TEAL, headR: 17, landR: 7, landY: 0, leaves: 2, head: moonflower, leaf: (Z, side, v) => heart(Z, side, v, TEAL, 14) },
    honeybloom: { h: [70, 96], stemW: 6, stem: HB_GREEN, headR: 26, landR: 11, landY: 0, leaves: 3, head: honeybloom,
      leaf: (Z, side, v) => heart(Z, side, v, HB_GREEN, 17, '#b9c45e') },
  });

  /* preview sheet: growth steps, variants, emptied, golden, leaves */
  for (const id of ['lavender', 'tulip', 'bluebell', 'foxglove', 'rose', 'moonflower', 'honeybloom']) {
    const f = ART.flora[id];
    for (let k = 0; k <= 5; k++) ART.sheet.push([`${id} b${k / 5}`, (Z) => f.head(Z, k / 5, 0, true, false)]);
    ART.sheet.push(
      [`${id} v1`, (Z) => f.head(Z, 1, 1, true, false)], [`${id} v2`, (Z) => f.head(Z, 1, 2, true, false)],
      [`${id} empty`, (Z) => f.head(Z, 1, 0, false, false)],
      [`${id} gold`, (Z) => f.head(Z, 1, 0, true, true)], [`${id} gold empty`, (Z) => f.head(Z, 1, 0, false, true)]);
    if (f.leaves) for (const side of [-1, 1]) for (const v of [0, 1, 2]) ART.sheet.push([`${id} leaf ${side < 0 ? 'L' : 'R'}${v}`, (Z) => f.leaf(Z, side, v)]);
  }
})();
