/* ───────────────────────── PX · crisp pixel rasterizer ─────────────────────────
   Every sprite in Buzzville is drawn by code into a tiny Uint32 buffer, then turned
   into a canvas once and cached. Rule for every shape: a pixel is filled iff its
   CENTRE (x+.5, y+.5) lies inside the shape, so edges stay hard at any zoom. */
const PX = (() => {
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const cache = new Map();

  /** '#rgb' | '#rrggbb' | '#rrggbbaa' | uint32 → uint32 (little-endian ABGR, as ImageData stores it) */
  function col(c) {
    if (typeof c === 'number') return c >>> 0;
    let v = cache.get(c);
    if (v === undefined) {
      let h = c[0] === '#' ? c.slice(1) : c;
      if (h.length < 6) h = [...h].map(x => x + x).join('');
      const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255;
      v = ((a << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0;
      cache.set(c, v);
    }
    return v;
  }
  /** blend two colours, t=0 → a, t=1 → b (alpha blended too) */
  function mix(a, b, t) {
    a = col(a); b = col(b);
    const f = (s) => { const x = (a >>> s) & 255, y = (b >>> s) & 255; return (x + (y - x) * t + .5) | 0; };
    return ((f(24) << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
  }
  const lite = (c, t) => mix(c, (col(c) & 0xff000000) | 0xffffff, t);
  const dark = (c, t) => mix(c, col(c) & 0xff000000, t);
  /** same colour with alpha 0..1 */
  const alpha = (c, a) => ((col(c) & 0xffffff) | (((a * 255 + .5) | 0) << 24)) >>> 0;
  /** uint32 → css string, for the 2D context */
  const css = (c) => { c = col(c); return `rgba(${c & 255},${(c >>> 8) & 255},${(c >>> 16) & 255},${((c >>> 24) / 255).toFixed(3)})`; };

  /** new transparent buffer. b.m = draw mask: 0 anywhere · 1 only on painted pixels · 2 only on empty pixels */
  function buf(w, h) {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    return { w, h, d: new Uint32Array(w * h), m: 0 };
  }
  function put(b, i, c) {
    const d = b.d[i], a = c >>> 24;
    if (b.m === 1 ? d === 0 : b.m === 2 && d !== 0) return;
    if (a === 255 || a === 0 || d === 0) { b.d[i] = c; return; }
    const t = a / 255, da = d >>> 24, f = (s) => { const x = (d >>> s) & 255; return (x + (((c >>> s) & 255) - x) * t + .5) | 0; };
    b.d[i] = ((Math.max(da, a) << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
  }
  /** one pixel (ignored when out of bounds). A colour with alpha 0 erases. */
  function dot(b, x, y, c) {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < b.w && y < b.h) put(b, y * b.w + x, col(c));
  }
  const get = (b, x, y) => (x >= 0 && y >= 0 && x < b.w && y < b.h ? b.d[(y | 0) * b.w + (x | 0)] : 0);
  /** ordered-dither test: true for a fraction `lvl` (0..1) of pixels, in a stable 4×4 pattern */
  const dth = (x, y, lvl) => BAYER[(x & 3) + ((y & 3) << 2)] < lvl * 16;

  function span(b, y, xa, xb, c, lvl) {
    if (y < 0 || y >= b.h) return;
    let x0 = Math.max(0, Math.ceil(xa - .5)), x1 = Math.min(b.w - 1, Math.ceil(xb - .5) - 1);
    for (let i = y * b.w + x0; x0 <= x1; x0++, i++) if (lvl === undefined || dth(x0, y, lvl)) put(b, i, c);
  }
  /** axis-aligned box; x,y = top-left, floats allowed */
  function rect(b, x, y, w, h, c, lvl) {
    c = col(c);
    const y1 = Math.min(b.h - 1, Math.ceil(y + h - .5) - 1);
    for (let yy = Math.max(0, Math.ceil(y - .5)); yy <= y1; yy++) span(b, yy, x, x + w, c, lvl);
  }
  /** filled ellipse, optional rotation (radians) and dither level */
  function ell(b, cx, cy, rx, ry, c, rot = 0, lvl) {
    if (rx <= 0 || ry <= 0) return;
    c = col(c);
    const cs = Math.cos(rot), sn = Math.sin(rot), R = Math.max(rx, ry);
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(b.w - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(b.h - 1, Math.ceil(cy + R));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + .5 - cx, dy = y + .5 - cy, u = (dx * cs + dy * sn) / rx, v = (dy * cs - dx * sn) / ry;
      if (u * u + v * v <= 1 && (lvl === undefined || dth(x, y, lvl))) put(b, y * b.w + x, c);
    }
  }
  /** filled polygon (even-odd). pts = [x0,y0, x1,y1, …] */
  function poly(b, pts, c, lvl) {
    c = col(c);
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < pts.length; i += 2) { lo = Math.min(lo, pts[i]); hi = Math.max(hi, pts[i]); }
    const n = pts.length, xs = [];
    for (let y = Math.max(0, Math.ceil(lo - .5)); y <= Math.min(b.h - 1, Math.ceil(hi - .5) - 1); y++) {
      const py = y + .5; xs.length = 0;
      for (let i = 0; i < n; i += 2) {
        const ax = pts[i], ay = pts[i + 1], bx = pts[(i + 2) % n], by = pts[(i + 3) % n];
        if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(ax + (py - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) span(b, y, xs[i], xs[i + 1], c, lvl);
    }
  }
  /** thick line with round caps. w may be [w0, w1] to taper */
  function line(b, x0, y0, x1, y1, w, c, lvl) {
    c = col(c);
    const w0 = (w.length ? w[0] : w) / 2, w1 = (w.length ? w[1] : w) / 2, R = Math.max(w0, w1) + 1;
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-9;
    const ax = Math.max(0, Math.floor(Math.min(x0, x1) - R)), bx = Math.min(b.w - 1, Math.ceil(Math.max(x0, x1) + R));
    const ay = Math.max(0, Math.floor(Math.min(y0, y1) - R)), by = Math.min(b.h - 1, Math.ceil(Math.max(y0, y1) + R));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const px = x + .5 - x0, py = y + .5 - y0, t = Math.max(0, Math.min(1, (px * dx + py * dy) / L));
      const ex = px - dx * t, ey = py - dy * t, r = w0 + (w1 - w0) * t;
      if (ex * ex + ey * ey <= r * r && (lvl === undefined || dth(x, y, lvl))) put(b, y * b.w + x, c);
    }
  }
  /** polyline of thick segments: pts = [x0,y0, x1,y1, …]; w may be [w0, w1] to taper along the whole path */
  function path(b, pts, w, c) {
    const n = pts.length / 2 - 1, w0 = w.length ? w[0] : w, w1 = w.length ? w[1] : w;
    for (let i = 0; i < n; i++)
      line(b, pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], [w0 + (w1 - w0) * i / n, w0 + (w1 - w0) * (i + 1) / n], c);
  }
  /** petal / leaf: starts at (x,y), points along `ang` (radians, 0 = right, +π/2 = DOWN the screen), `len` long, `wid` wide.
      c1 fills the half on the left of the midrib (looking tip-wards), c2 the other half (omit for one tone).
      o.p   where the widest point sits: <1 nearer the base, >1 nearer the tip (default 1 = middle)
      o.round = true for a blunt rounded tip instead of a point
      o.rib  optional midrib colour (1px) */
  function petal(b, x, y, ang, len, wid, c1, c2, o = {}) {
    if (len <= 0 || wid <= 0) return;
    c1 = col(c1); c2 = c2 === undefined || c2 === null ? c1 : col(c2);
    const cs = Math.cos(ang), sn = Math.sin(ang), p = o.p || 1, hw = wid / 2, rib = o.rib === undefined ? 0 : col(o.rib);
    const R = Math.hypot(len, hw) + 1;
    const x0 = Math.max(0, Math.floor(x - R)), x1 = Math.min(b.w - 1, Math.ceil(x + R));
    const y0 = Math.max(0, Math.floor(y - R)), y1 = Math.min(b.h - 1, Math.ceil(y + R));
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const dx = xx + .5 - x, dy = yy + .5 - y, u = (dx * cs + dy * sn) / len, v = dy * cs - dx * sn;
      if (u < 0 || u > 1) continue;
      const k = Math.pow(u, p), prof = o.round ? Math.sqrt(Math.max(0, 1 - (2 * k - 1) * (2 * k - 1))) : Math.sin(Math.PI * k);
      if (Math.abs(v) <= hw * prof) put(b, yy * b.w + xx, rib && Math.abs(v) < .5 ? rib : v < 0 ? c1 : c2);
    }
  }
  /** visit every pixel: fn(x, y, colour) → new colour (uint32 or hex) or undefined to leave it. Ignores b.m. */
  function each(b, fn) {
    for (let y = 0, i = 0; y < b.h; y++) for (let x = 0; x < b.w; x++, i++) {
      const r = fn(x, y, b.d[i]);
      if (r !== undefined) b.d[i] = col(r);
    }
  }
  /** 1px outline on the empty pixels that touch painted ones (4-neighbour; pass diag=true for 8) */
  function outline(b, c, diag) {
    c = col(c);
    const s = b.d.slice(), w = b.w, h = b.h, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (s[y * w + x] >>> 24) > 127;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (s[y * w + x]) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ||
        (diag && (on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1)))) b.d[y * w + x] = c;
    }
  }
  /** copy buffer `s` onto `b` with its top-left at (x,y); honours b.m and alpha */
  function blit(b, s, x, y) {
    x = Math.round(x); y = Math.round(y);
    for (let sy = 0; sy < s.h; sy++) {
      const ty = y + sy; if (ty < 0 || ty >= b.h) continue;
      for (let sx = 0; sx < s.w; sx++) {
        const c = s.d[sy * s.w + sx], tx = x + sx;
        if (c && tx >= 0 && tx < b.w) put(b, ty * b.w + tx, c);
      }
    }
  }
  /** mirrored copy (left ↔ right) */
  function flip(b) {
    const o = buf(b.w, b.h);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) o.d[y * b.w + x] = b.d[y * b.w + b.w - 1 - x];
    return o;
  }
  /** buffer → sprite {c: canvas, ax, ay, w, h}. (ax, ay) = the anchor pixel inside the buffer, i.e. the point the
      engine pins to the world position. Transparent borders are trimmed and the anchor is shifted to match. */
  function spr(b, ax = 0, ay = 0) {
    let x0 = b.w, y0 = b.h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < b.h; y++) for (let x = 0; x < b.w; x++, i++) if (b.d[i]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const im = new ImageData(w, h), o = new Uint32Array(im.data.buffer);
    for (let y = 0; y < h; y++) o.set(b.d.subarray((y + y0) * b.w + x0, (y + y0) * b.w + x0 + w), y * w);
    c.getContext('2d').putImageData(im, 0, 0);
    return { c, ax: Math.round(ax) - x0, ay: Math.round(ay) - y0, w, h };
  }
  /** deterministic random stream: const r = PX.rng(7); r() → 0..1 */
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  return { col, mix, lite, dark, alpha, css, buf, dot, get, dth, rect, ell, poly, line, path, petal, each, outline, blit, flip, spr, rng };
})();

/* Palette sampled from the reference diorama. Art modules should start from these. */
const PAL = {
  soil: '#95653e', soilLt: '#a06f45', soilDk: '#7d5433', dry: '#8c8446',
  grass: '#7f9847', grassLt: '#93a953', grassDk: '#67843c', tuft: '#57772f', tuftDk: '#2f4f22',
  shadow: '#1a1c08',
  stem: '#2e5b2e', stemLt: '#3b7038', stemDk: '#1c391b', leaf: '#558538', leafLt: '#6f9c48', leafDk: '#29401d',
  petal: '#ecb72d', petalOr: '#eba022', petalLt: '#f6dd88', petalDk: '#bd8319',
  disk: '#482313', diskLt: '#5c3420', diskDk: '#2a170d', seed: '#a06a2a', core: '#b16f26',
  hiveBand: '#9bac9c', hiveBandLt: '#b9ccbe', hivePanel: '#c5bc9e', hiveLid: '#eae3c4', hiveHi: '#f9f8f0',
  wood: '#5d4a2e', woodDk: '#422f1e', door: '#222415',
  pond: '#8ba1a0', pondLt: '#a8b6b3', pondDk: '#6f8a8c',
  beeY: '#f2b21c', beeYLt: '#ffd24a', beeK: '#2a2013', wing: '#f9f8f0',
  clover: '#f3c3b8', cloverLt: '#ffdad1', cloverDk: '#d99a94',
  white: '#fbf8e2', ink: '#1b1a12',
};

/* Registry the art modules fill in. */
const ART = { flora: {}, sheet: [] };
