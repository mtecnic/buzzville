/* art_fauna.js — hive, bees, critters and props: every pixel drawn by code (contract: dev/CONTRACT.md) */
(() => {
  const { col, buf, rect, ell, dot, poly, line, petal, spr, flip, mix, lite, dark, alpha, dth } = PX;
  const R = Math.round, max = Math.max, min = Math.min, RED = '#d8362a';

  /* ellipse that never vanishes: a tiny one snaps onto a pixel centre and keeps ≥ 1 px */
  const blob = (b, cx, cy, rx, ry, c, rot) => {
    if (rx < 1 || ry < 1) { cx = Math.floor(cx) + .5; cy = Math.floor(cy) + .5; rx = max(rx, .6); ry = max(ry, .6); }
    ell(b, cx, cy, rx, ry, c, rot);
  };
  /* antennae from the pixel (x, y) up and forward: one steep, and with twin a shallower one beside it; t = thickness */
  const feelers = (b, x, y, n, t, c, twin) => {
    for (let i = 0; i < n; i++) {
      rect(b, x + i, y - t - i, t, t, c);
      if (twin && i < n - 1) rect(b, x + t + i * 2, y - t - i, 2 * t, t, c);
    }
  };
  /* finish a sprite drawn facing right; dir −1 mirrors it and its anchor */
  const facing = (b, ax, ay, dir) => spr(dir < 0 ? flip(b) : b, Math.floor(dir < 0 ? b.w - ax : ax), Math.floor(ay));

  /* ───────────── hive ─────────────
     Tier 0 is the video's hive, measured row by row. Each tier slips one more box ("super") under the lid. */
  const SUPER = 13;                                      // wu one super adds
  const WOOD = '#573a26', WOOD_LT = '#664837', WOOD_DK = '#3b271e', WOOD_SH = '#2e1a08', SIDE = '#718b93', LID = '#b2ccc1';
  const TRIM = [['#e6d088', '#c08a2a'], ['#e0aaa2', '#b85f62'], ['#a9c6dc', '#5788b0']];   // super frame + stencil paint: butter, rose, sky
  const STENCIL = [                                      // 5×5 motifs painted on the supers, one per tier
    [0b00100, 0b01110, 0b11011, 0b01110, 0b00100],       // flower
    [0b01010, 0b11111, 0b11111, 0b01110, 0b00100],       // heart
    [0b00100, 0b11111, 0b01110, 0b01010, 0b10001],       // star
    [0b00100, 0b00100, 0b01110, 0b11111, 0b01110],       // honey drop
    [0b01110, 0b10001, 0b10001, 0b10001, 0b01110],       // comb cell
    [0b10101, 0b10101, 0b11111, 0b11111, 0b00000],       // crown
  ];

  /* wu at Z = 1 from the anchor: door = middle of the entrance slot, board = middle of the landing board,
     roof = top of the lid (the tier-6 crown stands 6 wu above it and is counted in h) */
  ART.hiveInfo = (tier) => ({
    w: 68, h: 98 + SUPER * tier + (tier > 5 ? 6 : 0),
    door: [0, 26], board: [0, 21], roof: [0, 98 + SUPER * tier],
  });

  ART.hive = (Z, tier) => {
    const S = v => R(v * Z), hair = max(1, S(1)), fine = Z >= .7;
    const sh = S(SUPER), b = buf(2 * S(34), S(68) + tier * sh + S(30) + (tier > 5 ? S(8) : 0)), ox = S(34);
    let base = b.h;                                      // pixel row of the current part's z = 0
    const X = v => ox + (v < 0 ? -S(-v) : S(v));         // mirror-exact about the centre line
    /* the hive is all opaque integer boxes, so they go straight into the buffer, a row at a time */
    const fill = (x, y, w, h, c) => { c = col(c); for (const ye = y + h; y < ye; y++) b.d.fill(c, y * b.w + x, y * b.w + x + w); };
    const box = (x0, x1, z0, z1, c) => fill(X(x0), base - S(z1), X(x1) - X(x0), S(z1) - S(z0), c);
    const top = (x0, x1, z, c, dy = 0) => fine && fill(X(x0), base - S(z) + dy, X(x1) - X(x0), hair, c);   // hairline along a top edge
    const rail = (z, c) => { top(-31, -28, z, c); top(-25, 25, z, c); top(28, 30, z, c); };      // lit top edge of a frame, broken by the corner posts
    /* cream panel set into a frame of colour f; whatever overhangs it casts a shade line (and a softer one under the lid) */
    const panel = (z0, z1, f, shade, soft) => {
      box(-30, 30, z0, z1, PAL.hivePanel);
      top(-30, 30, z1, shade);
      if (soft) top(-30, 30, z1, soft, hair);
      box(-28, -25, z0, z1, f); box(25, 28, z0, z1, f);
    };

    // stand: the table top shows either side of the body (its right end lies in the hive's shadow), front board, two legs
    box(-34, -31, 19, 42, WOOD_LT); box(31, 34, 26, 42, WOOD_DK); box(31, 34, 19, 26, WOOD_LT);
    box(-34, 34, 13, 19, WOOD);
    box(-16, 21, 13, 14, WOOD_SH);                       // the landing board's shadow grazes the bottom edge
    for (const s of [-26, 20]) { box(s, s + 6, 0, 13, WOOD); box(s, s + 6, 9, 11, WOOD_DK); box(s, s + 6, 11, 13, WOOD_SH); }

    // brood body: cream panel · sage band · cream panel
    box(-31, 31, 19, 68, PAL.hiveBand);
    box(-31, -30, 19, 68, PAL.hiveBandLt);
    panel(55, 68, PAL.hiveBand, '#8e8c76', '#b6ad92');
    panel(21, 35, PAL.hiveBand, '#a5a68e');
    rail(55, PAL.hiveBandLt); rail(38, PAL.hiveBandLt);
    box(30, 31, 19, 68, SIDE);
    box(-12, 12, 24, 28, PAL.door);                      // entrance
    box(-17, 17, 18, 24, '#654834');                     // landing board

    // supers
    for (let k = 0; k < tier; k++) {
      const [f, paint] = TRIM[k % 3];
      base = b.h - S(68) - k * sh;
      box(-31, 31, 0, SUPER, f);
      box(-31, -30, 0, SUPER, lite(f, .35));
      panel(2, 10, f, mix(PAL.hivePanel, dark(f, .5), .28));
      rail(SUPER, k < tier - 1 ? lite(f, .4) : dark(f, .22));
      box(30, 31, 0, SUPER, dark(f, .3));
      const sy = base - S(10) + hair + ((S(10) - S(2) - 6 * hair) >> 1);   // stencil centred in the panel below its shade line
      if (Z >= .85) STENCIL[k].forEach((bits, j) => {
        for (let i = 0; i < 5; i++) if (bits >> (4 - i) & 1) fill(ox + Math.floor((i - 2.5) * hair), sy + j * hair, hair, hair, paint);
      });
    }

    // lid, seen from a little above: sage top face carrying a raised cream slab, darker front rim
    base = b.h - S(68) - tier * sh;
    box(-34, 34, 0, 5, PAL.hiveBand);
    box(-34, 34, 5, 29, LID);
    top(-28, 28, 8, mix(LID, PAL.hivePanel, .45));       // the slab's contact shadow
    box(-28, 28, 8, 11, PAL.hivePanel);
    box(-28, 28, 11, 30, PAL.hiveLid);

    if (tier > 5) {                                      // the finished hive wears a little crown, faceted like the 3D render
      const facet = (pts, c) => poly(b, pts.map((v, i) => i & 1 ? base - S(v) : X(v)), c);
      facet([-7, 22, -7, 35, -4, 30, -3, 31.75, -3, 22], '#ffe680');
      facet([-3, 22, -3, 31.75, 0, 37, 3, 31.75, 3, 22], '#f2c230');
      facet([3, 22, 3, 31.75, 4, 30, 7, 35, 7, 22], '#c8900f');
      box(-7, 7, 22, 24, '#a87508');
      box(-1, 1, 25, 27, RED);
    }
    return spr(b, ox, b.h);
  };

  /* ───────────── bees ─────────────
     One generator for every kind. The body is an integer box of nb striped columns + hc head columns, so stripes
     land on whole pixels at any zoom and a 5 px bee is still yellow · stripe · yellow · head with a wing on top. */
  const AMBER = { y: PAL.beeY, lt: PAL.beeYLt, dk: '#c5820f', fuzz: '#ffdf7a', k: PAL.beeK, head: PAL.beeK, long: 11, tall: 6, stripes: 2 };
  const KIND = [
    AMBER,                                                                  // forager — the video's bee
    { ...AMBER, tall: 5, fuzz: '#3f8fe0' },                                 // scout — sleeker, blue scarf
    AMBER,                                                                  // gardener — leaf hat
    { ...AMBER, y: '#d98c1a', lt: '#efa92c', dk: '#a5640e', fuzz: '#f2bb4e', k: '#1c140b', head: '#1c140b' },   // guard — darker, steel helmet
    { ...AMBER, long: 15, stripes: 3 },                                     // queen — long abdomen, crown
    { ...AMBER, y: '#ffd640', lt: '#fff7c2', dk: '#eba51c', fuzz: '#fffbe0', k: '#c27c14', head: '#a3620f' },   // golden
  ];
  const WING = alpha(PAL.wing, .8), WING_SH = alpha('#dce5eb', .8), WING_FAR = alpha('#c6d5de', .62), POLLEN = '#f47c1c';   // wings: lit half, shaded half, far wing

  ART.bee = (Z, kind, pose, dir) => {
    const K = KIND[kind], crawl = pose === 2, carry = pose > 2, up = pose === 0 || pose === 3;
    const L = max(4, R(K.long * Z)), big = L >= 8, hc = big ? R(4 * Z) : max(1, R(2.6 * Z)), nb = L - hc, H = max(3, R(K.tall * Z));
    const pad = Math.ceil(7 * Z) + 2, b = buf(L + pad * 2, H + pad * 2);
    const x0 = pad, y0 = pad, cx = x0 + L / 2, cy = y0 + H / 2;
    const dip = carry ? .16 : 0, sy = x => dip * (cx - x);            // a loaded bee flies tail-low: shear columns down toward the tail
    const px = max(1, R(.8 * Z)), thin = max(1, px >> 1);              // a chunky detail pixel at this zoom, and a fine one

    // stripe columns: ns dark bands spread along the abdomen, never touching the head
    const ns = min(K.stripes, (nb - 1) >> 1), den = 3 * ns + 1, sw = max(1, R(nb / den));
    const striped = c => { for (let k = 0; k < ns; k++) { const s = Math.floor(nb * (3 * k + 2) / den); if (c >= s && c < s + sw) return true; } return false; };

    // body ellipse (abdomen + thorax) and, once there is room, a separate round head
    const brx = (nb + (big ? R(hc * .5) : hc)) / 2, bcx = x0 + brx, ry = H / 2;
    const hrx = hc / 2 + .2, hcx = x0 + nb + hc / 2, hry = H * .4, hcy = cy + H * .05;
    const ht = big ? R(hcy - hry + sy(hcx)) : y0, hl = x0 + nb;        // head top row, head left column
    const wx = x0 + nb - 1.6 * Z, wy = y0 + sy(wx);                    // wing root on the thorax

    // a wing is a teardrop from its root on the thorax, two-toned along its midrib; ang 0 = forward, −π/2 = straight up
    const wing = (dx, dy, ang, len, wid, c1, c2) => petal(b, wx + dx * Z, wy + dy * Z, ang, len * Z, wid * Z, c1, c2, { p: 1.4, round: true });
    if (big && !crawl) up ? wing(1.4, .4, -1.3, 5, 3.2, WING_FAR) : wing(.6, .2, -2.7, 5.4, 2.6, WING_FAR);   // far wing, behind everything
    // legs hang behind the body; a crawling bee plants three (on a tiny bee they only peek out at the corners)
    const ll = max(1, R((crawl ? 1.7 : 1.2) * Z));
    if (big || crawl) for (const f of crawl ? [.25, .6, .95] : [.3, .62]) {
      const x = x0 + R(nb * f);
      rect(b, x, R(cy + sy(x)), big ? px : 1, (H >> 1) + (big ? ll : 0), K.k);
    }
    if (big) rect(b, x0 - px, R(cy + sy(x0)), px, px, K.k);            // stinger

    const s = Math.ceil(dip * L / 2) + 1;
    for (let y = y0 - s; y < y0 + H + s; y++) for (let x = x0; x < x0 + L; x++) {
      const ys = y + .5 - sy(x + .5), v = (ys - cy) / ry, c = x - x0;
      const hx = (x + .5 - hcx) / hrx, hy = (ys - hcy) / hry, ex = (x + .5 - bcx) / brx;
      if (big && hx * hx + hy * hy <= 1) dot(b, x, y, K.head);
      else if (ex * ex + v * v <= 1) dot(b, x, y,
        c >= nb ? (big ? K.y : K.head) : striped(c) ? K.k : big && c >= nb - px ? K.fuzz : v < -.45 ? K.lt : v > .6 ? K.dk : K.y);
    }

    if (carry) {                                                       // pollen basket on the hind leg
      const x = x0 + R(nb * .5), y = y0 + H + R(sy(x));
      if (big) { blob(b, x, y, 1.05 * Z, 1.05 * Z, POLLEN); rect(b, x - px, y - px, px, px, '#ffb347'); } else dot(b, x, y, POLLEN);
    }
    if (big) {
      const es = max(1, R(Z)), ex = R(hcx + hc * .1 - es / 2), ey = R(hcy - H * .12 - es / 2 + sy(hcx));
      rect(b, ex, ey, es, es, PAL.wing);                               // eye; with room it gains a pupil and a rosy cheek
      if (es > 2) { const p = R(es / 3); rect(b, ex + es - p - 1, ey + ((es - p) >> 1), p, p, PAL.ink); }
      if (es > 1) rect(b, ex - px, ey + es + (px >> 1), px, px, '#e8836a');
      feelers(b, hl + R(hc * .7), ht, max(2, R(1.7 * Z)), thin, K.head, Z >= 1.5);
    }

    // near wing
    if (!big) {                                                        // a few pixels: raised on a stalk, swept back, or folded on the back
      const wxi = hl - 1, wl = L > 5 ? 3 : 2, yy = crawl ? y0 : y0 - 1;
      if (up) { rect(b, wxi - 1, y0 - wl, wl - 1, wl - 1, WING); dot(b, wxi, y0 - 1, WING_SH); }
      else { dot(b, wxi - 1, yy, WING); rect(b, wxi - wl, yy, wl - 1, 1, WING_SH); }
    } else if (crawl) wing(.6, .9, 3.2, 7.2, 2.8, WING_SH, WING);
    else if (up) wing(.2, .6, -2.05, 6, 3.8, WING_SH, WING);
    else wing(.4, .7, -3.05, 6.6, 3.2, WING_SH, WING);

    // the one thing that tells each kind apart
    if (kind === 1) {                                                  // scout: the blue collar (drawn as "fuzz") trails a scarf end
      if (big) for (let i = 1; i < 3; i++) rect(b, hl - px - i * px, y0 + H + (i - 1) * px + R(sy(hl)), px, px, K.fuzz);
      else dot(b, hl - 1, y0 + (H >> 1), K.fuzz);
    } else if (kind === 2) {                                           // gardener: leaf hat
      if (big) { petal(b, hcx + 2.4 * Z, ht + .4 * Z, Math.PI + .25, 5 * Z, 2.6 * Z, '#9fd45a', '#5f9c48', { p: .8 }); rect(b, R(hcx + .4 * Z), ht - px - max(1, R(.6 * Z)), px, px, PAL.stem); }
      else dot(b, hl, ht - 1, '#9fd45a');
    } else if (kind === 3) {                                           // guard: steel helmet with a red crest
      if (big) {
        rect(b, hl, ht, hc, px, '#98a5b1'); rect(b, hl + px, ht - px, hc - 2 * px, px, '#d3dbe2');
        rect(b, hl + px, ht - 2 * px, max(px, hc - 3 * px), px, RED);
      } else dot(b, hl, ht - 1, '#b7c1ca');
    } else if (kind === 4) {                                           // queen: crown with a ruby
      const cl = Math.floor(hcx - 2.5 * px);
      if (big) { rect(b, cl, ht - px, 5 * px, px, '#ffd24a'); for (let i = 0; i < 3; i++) rect(b, cl + 2 * i * px, ht - 2 * px, px, px, '#ffe680'); rect(b, cl + 2 * px, ht - px, px, px, RED); }
      else dot(b, hl, ht - 1, '#ffe680');
    } else if (kind === 5 && big) {                                    // golden: a glint on the back and a sparkle in its wake
      for (const [x, y] of [[x0 + R(nb * .32), y0 + R(H * .22)], [x0 - 2 * px, y0 - 2 * px]]) {
        rect(b, x, y, thin, thin, '#fffdf0');
        if (Z >= 1.5) { rect(b, x - thin, y, 3 * thin, thin, '#fffdf0'); rect(b, x, y - thin, thin, 3 * thin, '#fffdf0'); }
      }
    }
    return facing(b, cx, cy, dir);
  };

  /* ───────────── butterfly ─────────────
     The video's: chunky angular wings with one dot each, a dark stick body. The wings hinge on the body: open, the far
     one lies up the screen and the near one toward the viewer; closing lifts both until they stand as one sail. */
  const FLUTTER = [                                      // [near wing, far wing, dot, forewing tip]
    ['#fbf8e2', '#cfe1da', '#8a8680'],                   // the video's white (no tip)
    ['#f8dc50', '#d8b43a', '#e2762a', '#c08a1e'],        // brimstone yellow
    ['#f28a2c', '#c9661e', '#fff3d6', '#2a2013'],        // monarch orange
    ['#74b8f0', '#4c90d2', '#f4fbff', '#2a4470'],        // little blue
    ['#eda4d2', '#c87fb6', '#fff2aa', '#7c4288'],        // pink
  ];
  const WING_PTS = [2.4, 0, 5, 4.4, 4.2, 8.6, 1, 9, -.2, 6.2, -3.6, 7, -5, 3.4, -2.6, 0];   // one wing: [s along the body, t out from it] in wu
  const TIP_PTS = [4.75, 5.8, 4.2, 8.6, 1.4, 8.95];
  const LIFT = [[.9, -.78], [1.15, .45], [1.12, 1.06]];  // per pose: how far up the screen the far and the near wing reach per wu of span

  ART.butterfly = (Z, color, pose, dir) => {
    const [near, far, spot, tip] = FLUTTER[color], BODY = '#322c23', TILT = .12;
    const b = buf(14 * Z + 6, 20 * Z + 6), cx = R(6 * Z) + 3, cy = R(11.5 * Z) + 3;
    const P = (s, t) => [cx + s * Z, cy - (t + s * TILT) * Z];         // the body climbs a little toward the head
    const wing = (k, c, off) => {
      const shape = (pts, tone) => poly(b, pts.flatMap((v, i) => i & 1 ? [] : P(v + off, pts[i + 1] * k)), tone);
      shape(WING_PTS, c);
      if (tip) shape(TIP_PTS, tip);
      const sw = max(1, R(1.4 * Z)), sh = max(1, R(sw * Math.abs(k))), [x, y] = P(2.3 + off, 5.2 * k);
      rect(b, R(x - sw / 2), R(y - sh / 2), sw, sh, spot);
    };
    wing(LIFT[pose][0], far, pose === 2 ? 1.2 : 0);                    // closed, the far wing peeks out in front
    wing(LIFT[pose][1], near, 0);
    line(b, ...P(-4.4, 0), ...P(3, 0), max(1, 1.1 * Z), BODY);
    blob(b, ...P(3.6, .1), .95 * Z, .95 * Z, BODY);
    if (Z >= .9) feelers(b, ...P(4.2, .9).map(R), R(1.6 * Z), max(1, R(.3 * Z)), BODY, Z >= 1.5);
    return facing(b, cx, cy, dir);
  };

  /* ───────────── wasp ─────────────  longer, leaner, pointier than a bee, with a red glare */
  ART.wasp = (Z, pose, dir) => {
    const Y = '#ffe23a', YD = '#d9ac18', K = '#19140e', WG = alpha('#dbe3e8', .66), u = max(1, R(Z));
    const b = buf(24 * Z + 6, 17 * Z + 6), cx = R(11 * Z) + 3, cy = R(10 * Z) + 3, P = (x, y) => [cx + x * Z, cy + y * Z];
    if (pose) blob(b, cx - 1.6 * Z, cy - 2.7 * Z, 4.4 * Z, 1.1 * Z, WG, -.25); else blob(b, cx + 2.2 * Z, cy - 5 * Z, 1.2 * Z, 3.8 * Z, WG, .25);
    for (const [x, d] of [[.6, -1.4], [2.4, .8]]) line(b, ...P(x, 1), ...P(x + d, 4), max(1, .8 * Z), K);      // dangling legs
    // abdomen: a spindle drooping from the waist to the sting, banded in whole columns
    const al = max(4, R(8 * Z)), wxp = cx - R(.8 * Z);
    for (let c = 0; c < al; c++) {
      const t = (c + .5) / al, half = max(.5, 2.5 * Z * Math.sin(Math.PI * Math.pow(t, .62))), yc = cy + .2 * Z + .3 * (c + .5), x = wxp - 1 - c;
      for (let y = Math.ceil(yc - half - .5); y + .5 <= yc + half; y++)
        dot(b, x, y, t > .93 || (c / u | 0) % 3 === 2 ? K : y + .5 > yc + half * .25 ? YD : Y);
    }
    blob(b, ...P(1.6, -.3), 2.5 * Z, 2.2 * Z, K);                                                              // thorax
    blob(b, ...P(4.9, .2), 2 * Z, 2.1 * Z, K);                                                                 // head
    if (Z >= .9) { rect(b, R(cx + 5.2 * Z), R(cy + .9 * Z), max(1, R(1.6 * Z)), u, Y); rect(b, R(cx + .8 * Z), R(cy - 1.6 * Z), u, u, Y); }   // jaw, shoulder spot
    const ex = R(cx + 4.8 * Z), ey = R(cy - 1 * Z);                                                            // slanted red eye
    rect(b, ex, ey, u, u, '#ff4a2e'); if (u > 1) rect(b, ex + u, ey + (u >> 1), u >> 1, u, '#ff4a2e');
    if (Z >= .9) feelers(b, R(cx + 5.8 * Z), R(cy - 1.6 * Z), R(2.4 * Z), max(1, R(.4 * Z)), K, Z >= 1.5);
    if (pose) blob(b, cx - 2.8 * Z, cy - 1.3 * Z, 4.6 * Z, 1.2 * Z, WG, .1); else blob(b, cx, cy - 5 * Z, 1.3 * Z, 4.2 * Z, WG, -.5);
    return facing(b, cx, cy, dir);
  };

  /* ───────────── frog ─────────────  front view, squat; anchor = base centre */
  ART.frog = (Z, pose) => {
    const G = '#6aa83a', GL = '#8cc650', GD = '#3f7526', BELLY = '#d9e79c', u = max(1, R(Z));
    const b = buf(18 * Z + 4, 16 * Z + 4), cx = R(9 * Z) + 2, by = b.h - 2, P = (x, y) => [cx + x * Z, by + y * Z];
    const eye = (x, y) => {
      blob(b, ...P(x, y), 2 * Z, 1.9 * Z, GL);
      blob(b, ...P(x, y - .1), 1.2 * Z, 1.2 * Z, PAL.white);
      const p = max(1, R(.9 * Z)); rect(b, R(cx + x * Z - p / 2), R(by + y * Z - p / 2), p, p, PAL.ink);
    };
    if (pose === 2) {                                    // leap: stretched up and to the right, legs trailing
      line(b, ...P(-3, -5.5), ...P(-7.5, -2.5), [2.4 * Z, 1.4 * Z], GD); line(b, ...P(-7.5, -2.5), ...P(-6, -.4), max(1, 1.3 * Z), GD);
      line(b, ...P(3, -6), ...P(5.5, -3.6), max(1, 1.2 * Z), GD);
      blob(b, ...P(0, -7.2), 6 * Z, 3.3 * Z, G, -.45);
      blob(b, ...P(.8, -6.2), 3.8 * Z, 1.7 * Z, BELLY, -.45);
      eye(2.2, -11.2); eye(5.6, -9.4);
      return spr(b, cx, by);
    }
    const lift = pose ? -1 : 0;                          // a croak stretches the frog up a little
    for (const s of [-1, 1]) { blob(b, ...P(s * 5.2, -1.9), 2.3 * Z, 1.9 * Z, GD); rect(b, R(cx + (s * 5.6 - 1.5) * Z), by - u, R(3 * Z), u, GL); }
    blob(b, ...P(0, -3.7 + lift), 6 * Z, 3.8 * Z, G);
    if (pose) { blob(b, ...P(0, -3.1), 4.7 * Z, 3.1 * Z, '#eef4c6'); blob(b, ...P(-1.3, -4), 1.6 * Z, 1.1 * Z, '#fbfde8'); }
    else blob(b, ...P(0, -2.3), 3.7 * Z, 2.3 * Z, BELLY);
    rect(b, R(cx - 4.5 * Z), R(by + (-5.3 + lift) * Z), R(9 * Z), max(1, R(.8 * Z)), GD);                      // wide mouth
    if (!pose) for (const s of [-2.8, 1.2]) rect(b, R(cx + s * Z), by - u, R(1.7 * Z), u, GL);                 // front toes
    eye(-3.4, -7.3 + lift); eye(3.4, -7.3 + lift);
    return spr(b, cx, by);
  };

  /* ───────────── ladybug ─────────────  anchor = base centre, under its feet */
  ART.ladybug = (Z, pose, dir) => {
    const w = max(3, R(5 * Z)), h = max(2, R(3.3 * Z)), u = max(1, R(.9 * Z)), b = buf(w + u + 2, h + u + 2), x0 = 1, y0 = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (x + .5 - w / 2) / (w / 2), q = (y + .5 - h) / h;
      if (p * p + q * q <= 1) dot(b, x0 + x, y0 + y, x >= w - max(1, R(1.2 * Z)) ? PAL.ink : p + q * 1.6 < -1.25 ? '#f06a4e' : RED);
    }
    if (w < 4) return facing(b, x0 + w / 2, y0 + h, dir);                                                      // a speck: red with a black head
    rect(b, x0 + w, y0 + h - u, u, u, PAL.ink);                                                                // nose
    rect(b, x0 + R(w * .28), y0 + R(h * .5), u, u, PAL.ink);                                                   // spots
    if (Z >= 1.5) rect(b, x0 + R(w * .56), y0 + R(h * .22), u, u, PAL.ink);
    for (let i = 0; i < 3; i++) if (Z >= 1.5 || i !== 1) rect(b, x0 + R((i + ((i + pose) & 1 ? .15 : .55)) * w / 3), y0 + h, max(1, R(.6 * Z)), u, PAL.ink);
    return facing(b, x0 + w / 2, y0 + h + u, dir);
  };

  /* ───────────── lily pad ─────────────  lies on the water, so already squashed; v 1 is smaller, v 2 blooms */
  ART.lily = (Z, v) => {
    const w = max(5, R((v === 1 ? 11 : 14) * Z)), h = max(3, R(w * .5)), rim = max(1, R(.9 * Z));
    const up = v === 2 ? Math.ceil(7 * Z) : 0, b = buf(w + 2, h + rim + up + 2), cx = 1 + w / 2, cy = 1 + up + h / 2;
    ell(b, cx, cy + rim, w / 2, h / 2, '#3d6e34');
    ell(b, cx, cy, w / 2, h / 2, '#5f9c48');
    b.m = 1; ell(b, cx - w * .12, cy - h * .14, w * .3, h * .26, '#79b358'); b.m = 0;
    const a = v === 1 ? 2.5 : .55;                       // the notch
    poly(b, [cx, cy, cx + Math.cos(a - .28) * w, cy + Math.sin(a - .28) * w * .5 + rim, cx + Math.cos(a + .28) * w, cy + Math.sin(a + .28) * w * .5 + rim], 0);
    if (v === 2) {
      const P1 = '#f3a6c4', P2 = '#ffd6e4', P3 = '#d9789f', fy = cy - .3 * Z;
      if (Z < .8) ell(b, cx, fy - 1.5 * Z, max(1.2, 2.4 * Z), max(1.2, 2 * Z), P1);
      else {
        for (const t of [-1.25, 1.25, -.62, .62, 0]) petal(b, cx, fy, -Math.PI / 2 + t, (5.6 - Math.abs(t)) * Z, 2.6 * Z, t < 0 ? P2 : P1, t > 0 ? P3 : P1);
        for (const t of [-1.6, 1.6]) petal(b, cx, fy + .6 * Z, -Math.PI / 2 + t, 3.4 * Z, 2.2 * Z, P2, P1);
        blob(b, cx, fy - 1.2 * Z, 1 * Z, .9 * Z, '#ffd24a');
      }
    }
    return spr(b, cx, cy);
  };

  /* ───────────── pebbles ─────────────  [x offset, width, height] of each stone in wu */
  const STONES = [[[0, 9, 5]], [[0, 6, 4]], [[-2, 5.4, 3.4], [2.6, 3.4, 2.4]]];
  ART.pebble = (Z, v) => {
    const b = buf(12 * Z + 4, 6 * Z + 3), cx = b.w / 2, by = b.h - 1;
    for (const [dx, sw, sh] of STONES[v]) {
      const w = max(2, R(sw * Z)), h = max(2, R(sh * Z)), x0 = R(cx + dx * Z - w / 2);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = (x + .5 - w / 2) / (w / 2), q = (y + .5 - h * .62) / (y < h * .62 ? h * .62 : h * .38);
        if (p * p + q * q <= 1) dot(b, x0 + x, by - h + y, y >= h - max(1, R(.8 * Z)) ? '#6d685e' : p * .7 + q < -.55 ? '#bdb8aa' : '#958f83');
      }
    }
    return spr(b, cx, by);
  };

  /* ───────────── rain cloud ─────────────
     A union of puffs [x, y, rx, ry] (wu around the centre), listed back to front. Tone depends on the height above
     the underside, so flat bands follow the scalloped belly and dither into each other, and the belly itself dithers
     away into the sky. Above the bands each puff carries a sunlit cap toward the upper-left, which keeps the puffs apart. */
  const PUFFS = [
    [[-14, -5, 26, 18], [16, -2, 22, 15], [-38, 6, 20, 12], [40, 7, 19, 11], [-26, 12, 18, 9], [0, 13, 20, 9], [24, 12, 18, 9]],
    [[10, -7, 25, 16], [-20, -1, 22, 14], [36, 3, 20, 13], [-44, 8, 15, 9], [-30, 12, 17, 9], [-6, 13, 20, 9], [18, 13, 19, 9], [42, 12, 15, 8]],
  ];
  const CLOUD = ['#8f9ca8', '#b5c0c8', '#dde2e4', '#f7f8f4'].map(col), BANDS = [5, 12];   // belly, mid, body, sunlit cap · heights (wu) where the bands change
  ART.cloud = (Z, v) => {
    const w = R(122 * Z), h = R(48 * Z), b = buf(w, h), P = PUFFS[v], cut = [];
    for (let x = 0; x < w; x++) {
      const wx = (x + .5 - w / 2) / Z;
      let n = 0, top = 1e9, bot = -1e9;                  // this column's slices [top, bottom, cap top, cap bottom] through the puffs
      for (const [px, py, rx, ry] of P) {
        const u = (wx - px) / rx, q = 1 - u * u;
        if (q <= 0) continue;
        const e = ry * Math.sqrt(q), g = 1 - ((u + .09) / .82) ** 2, ce = g > 0 ? ry * .82 * Math.sqrt(g) : -1, cy = py - ry * .09;
        cut[n++] = py - e; cut[n++] = py + e; cut[n++] = cy - ce; cut[n++] = cy + ce;
        top = min(top, py - e); bot = max(bot, py + e);
      }
      for (let y = max(0, Math.floor(top * Z + h / 2)); y < h; y++) {
        const wy = (y + .5 - h / 2) / Z, d = bot - wy;
        if (d < 0) break;
        let k = n - 4; while (k >= 0 && (wy < cut[k] || wy > cut[k + 1])) k -= 4;   // the front-most puff here
        if (k < 0 || (d < 2.5 && !dth(x, y, .25 + .3 * d))) continue;
        const f = d - wx * .05;                          // lit from the upper-left: the bands sit lower on the left
        let i = 0; while (i < 2 && f >= BANDS[i]) i++;
        if (i < 2) { if (f > BANDS[i] - 2.5 && dth(x, y, (f - BANDS[i] + 2.5) / 2.5)) i++; }
        else if (wy > cut[k + 2] && wy < cut[k + 3]) i = 3;
        b.d[y * w + x] = CLOUD[i];
      }
    }
    return spr(b, w / 2, h / 2);
  };

  /* ───────────── preview sheet ───────────── */
  const KINDS = ['forager', 'scout', 'gardener', 'guard', 'queen', 'golden'], POSES = ['up', 'down', 'crawl', 'carry up', 'carry down'];
  for (let t = 0; t < 7; t++) ART.sheet.push([`hive t${t}`, Z => ART.hive(Z, t)]);
  KINDS.forEach((kn, k) => POSES.forEach((pn, p) => ART.sheet.push([`bee ${kn} ${pn}`, Z => ART.bee(Z, k, p, 1)])));
  ART.sheet.push(['bee forager up ←', Z => ART.bee(Z, 0, 0, -1)], ['bee queen carry down ←', Z => ART.bee(Z, 4, 4, -1)]);
  for (let c = 0; c < 5; c++) ['open', 'half', 'closed'].forEach((pn, p) => ART.sheet.push([`butterfly ${c} ${pn}`, Z => ART.butterfly(Z, c, p, 1)]));
  ART.sheet.push(
    ['butterfly 0 open ←', Z => ART.butterfly(Z, 0, 0, -1)],
    ['wasp up', Z => ART.wasp(Z, 0, 1)], ['wasp down', Z => ART.wasp(Z, 1, 1)], ['wasp up ←', Z => ART.wasp(Z, 0, -1)],
    ['frog sit', Z => ART.frog(Z, 0)], ['frog croak', Z => ART.frog(Z, 1)], ['frog leap', Z => ART.frog(Z, 2)],
    ['ladybug a', Z => ART.ladybug(Z, 0, 1)], ['ladybug b', Z => ART.ladybug(Z, 1, 1)], ['ladybug a ←', Z => ART.ladybug(Z, 0, -1)],
    ['lily 0', Z => ART.lily(Z, 0)], ['lily 1', Z => ART.lily(Z, 1)], ['lily 2 flower', Z => ART.lily(Z, 2)],
    ['pebble 0', Z => ART.pebble(Z, 0)], ['pebble 1', Z => ART.pebble(Z, 1)], ['pebble 2', Z => ART.pebble(Z, 2)],
    ['cloud 0', Z => ART.cloud(Z, 0)], ['cloud 1', Z => ART.cloud(Z, 1)],
  );
})();
