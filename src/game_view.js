/* Buzzville · view — canvas, camera, sprite cache, ground tiles, renderer, pointer input */
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const KY = CFG.KY, TS = 128;                                              // ground tile size in buffer pixels
const ZS = Array.from({ length: 22 }, (_, i) => 2 ** ((i - 12) / 6));     // zoom steps .25 … 2.83 (index 12 = 1)
const cam = { x: 0, y: -170, zi: 12, auto: true, follow: 0, cx: 0, cy: 0 };      // cx,cy = buffer point where (x,y) shows: the middle of what the UI leaves free
const pad = { t: 0, b: 0, r: 0, s: 0 };     // CSS px covered by the UI (ACT.inset)
const tiles = new Map(), spriteSets = new Map();      // spriteSets: zoom step → its sprite cache. The last three stay, so zooming back and forth redraws no sprite (the ground tiles still rebuild)
let sprites = new Map();
let Z = 1, bw = 0, bh = 0, ps = 2, dpr = 1, ox = 0, oy = 0, frameN = 0, light = 1, wind = 1, slow = 0, settle = 0, psBoost = 0, sel = null, hover = null;
const SPI = Object.fromEntries(SPIDS.map((s, i) => [s, i]));
function useSprites(zi) {       // switch to zoom step zi's cache, most recently used last; an evicted set gives its canvases back
  let s = spriteSets.get(zi);
  spriteSets.delete(zi); spriteSets.set(zi, s || (s = new Map()));
  if (spriteSets.size > 3) { const k = spriteSets.keys().next().value; for (const q of spriteSets.get(k).values()) q.c.width = 0; spriteSets.delete(k); }
  sprites = s;
}
function dropSprites() { for (const s of spriteSets.values()) for (const q of s.values()) q.c.width = 0; spriteSets.clear(); useSprites(cam.zi); }

/* world → buffer pixels (integers, so sprites never shimmer) */
const X = (x) => Math.round(x * Z) - ox;
const Y = (y, z) => Math.round(y * KY * Z - z * Z) - oy;
const spr = (key, gen) => { let s = sprites.get(key); if (!s) sprites.set(key, s = gen()); return s; };
const put = (s, x, y) => ctx.drawImage(s.c, x - s.ax, y - s.ay);

/* ── sprite lookups: numeric keys, and the generator closure is only built on a miss → next to no per-frame garbage ── */
const headMiss = (p, k) => spr(k, () => ART.flora[p.sp].head(Z, p.bq / 5, p.v, p.nectar >= 1, p.gold));
const headSpr = (p) => { const k = 1e6 + SPI[p.sp] * 1000 + p.bq * 100 + p.v * 10 + (p.nectar >= 1 ? 2 : 0) + (p.gold ? 1 : 0); return sprites.get(k) || headMiss(p, k); };
const leafMiss = (sp, side, v, q, k) => spr(k, () => ART.flora[sp].leaf(Z * [.55, .78, 1][q], side, v));
const leafSpr = (sp, side, v, q) => { const k = 2e6 + q * 2000 + SPI[sp] * 100 + (side > 0 ? 10 : 0) + v; return sprites.get(k) || leafMiss(sp, side, v, q, k); };     // q = how grown: 0 small … 2 full
const beeMiss = (kind, pose, dir, k) => spr(k, () => ART.bee(Z, kind, pose, dir > 0 ? 1 : -1));
const beeSpr = (kind, pose, dir) => { const k = 4e6 + kind * 100 + pose * 10 + (dir > 0 ? 1 : 0); return sprites.get(k) || beeMiss(kind, pose, dir, k); };
const decorMiss = (e, k) => spr(k, () => (e.peb ? ART.pebble(Z, e.v) : ART.tuft(Z, e.v)));
const decorSpr = (e) => { const k = 3e6 + (e.peb ? 20 : 10) + e.v; return sprites.get(k) || decorMiss(e, k); };
const misc = (n, gen) => spr(3e6 + n, gen);

/* tiny 3×5 pixel font for the floating "+12k" labels */
const FONT = { 0: 0b111101101101111, 1: 0b010110010010111, 2: 0b111001111100111, 3: 0b111001111001111, 4: 0b101101111001001,
  5: 0b111100111001111, 6: 0b111100111101111, 7: 0b111001001010010, 8: 0b111101111101111, 9: 0b111101111001111,
  '+': 0b000010111010000, '.': 0b000000000000010, k: 0b100101110101101, M: 0b101111111101101, B: 0b110101110101110,
  T: 0b111010010010010, Q: 0b111101101111001 };
function textSprite(txt, c) {
  const s = ps <= 2 ? 2 : 1, b = PX.buf(txt.length * 4 * s + 2, 5 * s + 2);
  [...txt].forEach((ch, i) => { const g = FONT[ch] || 0; for (let q = 0; q < 15; q++) if (g >> (14 - q) & 1) PX.rect(b, 1 + (i * 4 + q % 3) * s, 1 + ((q / 3) | 0) * s, s, s, c); });
  PX.outline(b, '#3a2a14', true);
  return PX.spr(b, b.w >> 1, b.h);
}

/* ── ground: lazily built 128px tiles, each keeping its land-field so growth only repaints what changed ── */
const RAMP = new Uint32Array(256);          // field value → colour (index = field × 96)
(() => {
  const { T1, T2, T3 } = CFG;
  for (let i = 0; i < 256; i++) {
    const f = i / 96;
    RAMP[i] = f < T1 ? PX.col(PAL.grassLt) : f < T2 ? PX.mix(PAL.grassLt, PAL.grass, (f - T1) / (T2 - T1))
      : f < T3 ? ((t) => (t < .5 ? PX.mix(PAL.grass, PAL.dry, t * 2) : PX.mix(PAL.dry, PAL.soil, t * 2 - 1)))((f - T2) / (T3 - T2)) : PX.col(PAL.soil);
  }
})();
const C_SOILDK = PX.col(PAL.soilDk), C_SOILLT = PX.col(PAL.soilLt), C_GRASSDK = PX.col(PAL.grassDk),
  C_POND = PX.col(PAL.pond), C_PONDLT = PX.col(PAL.pondLt), C_PONDDK = PX.col(PAL.pondDk), C_SHORE = PX.mix(PAL.soilDk, PAL.pondDk, .35);

function splat(t, s, w) {       // add w × the kernel of land seed s to tile t's field; → the touched rect or null
  const cx = s.x * Z - t.i * TS, cy = s.y * KY * Z - t.j * TS, rx = s.r * Z, ry = s.r * KY * Z;
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(TS - 1, Math.ceil(cx + rx)), y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(TS - 1, Math.ceil(cy + ry));
  if (x0 > x1 || y0 > y1) return null;
  for (let y = y0; y <= y1; y++) {
    const dy = (y + .5 - cy) / ry, d2 = 1 - dy * dy;
    if (d2 > 0) for (let x = x0, i = y * TS + x0; x <= x1; x++, i++) { const dx = (x + .5 - cx) / rx, q = d2 - dx * dx; if (q > 0) t.F[i] += w * q * q; }
  }
  return [x0, y0, x1, y1];
}
function paint(t, x0, y0, x1, y1) {     // field → pixels for a sub-rect of tile t
  const { T0, T1, T3 } = CFG, d = t.d, gx0 = t.i * TS, gy0 = t.j * TS;
  const pb = pond.box, wet = pb && (gx0 + x1) / Z >= pb[0] && (gx0 + x0) / Z <= pb[2] && (gy0 + y1) / (KY * Z) >= pb[1] && (gy0 + y0) / (KY * Z) <= pb[3];
  for (let y = y0; y <= y1; y++) for (let x = x0, i = y * TS + x0; x <= x1; x++, i++) {
    const f = t.F[i], gx = gx0 + x, gy = gy0 + y;
    if (f < T0) { d[i] = 0; continue; }
    if (f < T1) { d[i] = PX.dth(gx, gy, (f - T0) / (T1 - T0)) ? RAMP[0] : 0; continue; }
    let c = RAMP[Math.min(255, (f * 96) | 0)], h = Math.imul(gx, 374761393) ^ Math.imul(gy, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    if (f >= T3) { if ((h & 127) === 0) c = C_SOILDK; else if ((h & 0xff00) === 0) c = C_SOILLT; } else if ((h & 255) === 0) c = C_GRASSDK;
    if (wet) {
      const pf = pondAt((gx + .5) / Z, (gy + .5) / (KY * Z));
      if (pf >= .3) c = pf < .36 ? C_PONDDK : PX.dth(gx + (gy >> 1), gy, clamp((pf - .5) * 1.6, 0, .75)) ? C_PONDLT : C_POND;
      else if (pf >= .24) c = C_SHORE;
    }
    d[i] = c;
  }
  t.g.putImageData(t.im, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}
let stamp = 0;
function makeTile(i, j) {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const g = c.getContext('2d'), im = g.createImageData(TS, TS), t = { i, j, c, g, im, d: new Uint32Array(im.data.buffer), F: new Float32Array(TS * TS), used: 0 };
  const wx0 = i * TS / Z, wx1 = (i + 1) * TS / Z, wy0 = j * TS / (KY * Z), wy1 = (j + 1) * TS / (KY * Z);
  stamp++;
  for (let a = Math.floor(wx0 / 128); a <= Math.floor(wx1 / 128); a++) for (let b = Math.floor(wy0 / 128); b <= Math.floor(wy1 / 128); b++) {
    const l = landHash.get(hkey(a, b));
    if (l) for (const s of l) if (s.stamp !== stamp) { s.stamp = stamp; splat(t, s, s.w); }
  }
  paint(t, 0, 0, TS - 1, TS - 1);
  return t;
}
land.onChange = (s, dw) => {    // a land seed gained weight: patch only the tiles (and pixels) it touches
  const a = Math.floor((s.x - s.r) * Z / TS), b = Math.floor((s.x + s.r) * Z / TS), c = Math.floor((s.y - s.r) * KY * Z / TS), d = Math.floor((s.y + s.r) * KY * Z / TS);
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const t = tiles.get(hkey(i, j)); if (t) { const r = splat(t, s, dw); if (r) paint(t, ...r); } }
};
function drawGround() {
  const i0 = Math.floor(ox / TS), i1 = Math.floor((ox + bw) / TS), j0 = Math.floor(oy / TS), j1 = Math.floor((oy + bh) / TS);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = hkey(i, j); let t = tiles.get(k);
    if (!t) tiles.set(k, t = makeTile(i, j));
    t.used = frameN; ctx.drawImage(t.c, i * TS - ox, j * TS - oy);
  }
  if (tiles.size > 160) for (const [k, t] of tiles) if (frameN - t.used > 90) tiles.delete(k);
}

/* ── camera ── */
function setZoom(zi, px, py) {      // redraw at zoom step zi from the next frame on. px,py = buffer point that stays put (default: the middle)
  zi = clamp(zi, 0, ZS.length - 1);
  if (zi === cam.zi) return;
  const old = Z;
  if (px !== undefined) { cam.x += (px - cam.cx) * (1 / old - 1 / ZS[zi]); cam.y += (py - cam.cy) * (1 / old - 1 / ZS[zi]) / KY; }
  cam.zi = zi; Z = ZS[zi]; useSprites(zi); tiles.clear(); settle = 30;
}
/* A zoom gesture: the last frame is scaled at once with a CSS transform; the pixel-perfect redraw (new sprites, new ground) waits until the
   gesture rests, so a whole pinch costs one rebuild, not one per step. zPend = the step the picture is heading for, -1 = none */
let zPend = -1, zAt = 0, zAx = 0, zAy = 0;
const zNow = () => (zPend < 0 ? cam.zi : zPend);
function zoomTo(zi, px, py) {
  zi = clamp(zi, 0, ZS.length - 1);
  if (px === undefined) { px = cam.cx; py = cam.cy; }
  if (zi === zNow()) return;
  if (!G.set.motion) return setZoom(zi, px, py);
  cv.style.transformOrigin = `${px * ps / dpr}px ${py * ps / dpr}px`;
  if (ZS[zi] < ZS[zNow()]) {    // zooming out: a shrunken frame would leave empty margins, so redraw now and ease the new, wider frame in from enlarged
    commitZoom();
    const old = Z; setZoom(zi, px, py);
    cv.style.transition = 'none'; cv.style.transform = `scale(${old / Z})`; void cv.offsetWidth;
    cv.style.transition = 'transform .12s ease-out'; cv.style.transform = 'none';
    return;
  }
  zPend = zi; zAx = px; zAy = py; zAt = performance.now() + 130;
  cv.style.transition = 'transform .12s ease-out'; cv.style.transform = `scale(${ZS[zi] / Z})`;
}
function commitZoom(drop) {     // drop = forget the pending step instead of taking it
  if (zPend < 0) return;
  const zi = zPend; zPend = -1;
  cv.style.transition = 'none'; cv.style.transform = 'none';
  if (!drop) setZoom(zi, zAx, zAy);
}
function fitZoom() {            // largest zoom step that shows the whole garden between HUD and dock
  const zf = Math.min(bw * .92 / (land.x1 - land.x0 + 50), (bh - (pad.t + pad.b) * dpr / ps) * .96 / ((land.y1 - land.y0) * KY + 185));
  let i = 0; while (i < 15 && ZS[i + 1] <= zf) i++;
  return i > cam.zi && zf < ZS[cam.zi + 1] * 1.06 ? cam.zi : i;
}
function updateCam(dt) {
  if (zPend >= 0 && performance.now() >= zAt) commitZoom();     // first: it moves the camera to hold its anchor, and the easing below must start from there
  let tx = cam.x, ty = cam.y;
  const b = cam.follow && G.bees.find((q) => q.id === cam.follow);
  if (b) { if (b.st !== 'rest') { tx = b.x; ty = b.y - b.z / KY; } }
  else if (cam.auto) {
    commitZoom(true);
    const old = Z; setZoom(fitZoom());
    if (Z < old && G.set.motion) {      // the garden outgrew the view: ease out to the wider one (the frame starts enlarged, so no margin shows)
      cv.style.transformOrigin = `${cam.cx * ps / dpr}px ${cam.cy * ps / dpr}px`;
      cv.style.transition = 'none'; cv.style.transform = `scale(${old / Z})`; void cv.offsetWidth;
      cv.style.transition = 'transform .3s ease-out'; cv.style.transform = 'none';
    }
    tx = (land.x0 + land.x1) / 2; ty = (land.y0 + land.y1) / 2 - 185;      // 185 wu of headroom for the tallest flowers
  }
  const k = 1 - Math.exp(-dt * 3.5), u = dpr / ps;
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  cam.cx += ((bw - pad.r * u) / 2 - cam.cx) * k; cam.cy += ((bh + (pad.t - pad.b - pad.s) * u) / 2 - cam.cy) * k;
  ox = Math.round(cam.x * Z - cam.cx); oy = Math.round(cam.y * KY * Z - cam.cy);
}
function resize() {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = window.innerWidth, H = window.innerHeight;
  ps = clamp(Math.round(Math.min(W, H) * dpr / [450, 330, 640][G.set.px]) + psBoost, 1, 10);
  bw = Math.ceil(W * dpr / ps); bh = Math.ceil(H * dpr / ps);
  cv.width = bw; cv.height = bh; cv.style.width = bw * ps / dpr + 'px'; cv.style.height = bh * ps / dpr + 'px';
  ctx.imageSmoothingEnabled = false;
  commitZoom(true); dropSprites(); tiles.clear(); settle = 30;     // the label font scale depends on ps, the tiles on the buffer
  cam.cx = (bw - pad.r * dpr / ps) / 2; cam.cy = (bh + (pad.t - pad.b - pad.s) * dpr / ps) / 2;
}

/* ── drawing ── */
const LEAF_AT = [.2, .38, .56, .72];
function drawPlant(p) {
  const f = ART.flora[p.sp], sx = X(p.x), sy = Y(p.y, 0), m = (f.headR + 8) * Z;
  if (sx < -m || sx > bw + m || sy < -8 - 8 * Z || sy - (p.hs + f.headR + 100) * Z > bh) return;
  if (f.h[1] && p.g < .1) return put(misc((p.g * 30) | 0, () => ART.sprout(Z, (p.g * 30) | 0)), sx, sy);
  const hp = Math.round(p.hs * Z);
  let sw = Math.round(Math.sin(simT * 1.2 + p.ph) * p.hs * .012 * Z * wind);
  if (p.wig > 0) sw += Math.round(Math.sin(p.wig * 42) * 2.4 * Z * p.wig * 2.5);
  if (f.stemW) {
    const w = Math.max(1, Math.round(f.stemW * Z * (.5 + .5 * Math.min(1, p.g / .7)))), x0 = sx - (w >> 1), l = w >= 3 ? Math.max(1, Math.round(w * .3)) : 0;
    ctx.fillStyle = f.stem[1]; ctx.fillRect(x0, sy - hp, w, hp);
    if (l) { ctx.fillStyle = f.stem[0]; ctx.fillRect(x0, sy - hp, l, hp); ctx.fillStyle = f.stem[2]; ctx.fillRect(x0 + w - l, sy - hp, l, hp); }
    for (let i = 0; i < f.leaves; i++) {
      const at = p.h * LEAF_AT[i];
      if (p.hs > at + 3) { const side = (i + p.v) & 1 ? 1 : -1, q = p.g >= 1 ? 2 : Math.min(2, ((p.hs - at) / (p.h * .22)) | 0); put(leafSpr(p.sp, side, (p.v + i) % 3, q), sx + side * (w >> 1), sy - Math.round(at * Z)); }
    }
  }
  const hd = headSpr(p);
  put(hd, sx + sw, sy - hp);
  if (sel === p) marker(sx + sw, sy - hp - hd.ay - 3);
}
function marker(x, y) {         // little bobbing chevron over the selected thing
  y += Math.round(Math.sin(simT * 6) * 1.5);
  ctx.fillStyle = '#3a2a14'; ctx.fillRect(x - 3, y - 5, 7, 3); ctx.fillRect(x - 2, y - 2, 5, 1); ctx.fillRect(x - 1, y - 1, 3, 1); ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = '#ffd75a'; ctx.fillRect(x - 2, y - 4, 5, 2); ctx.fillRect(x - 1, y - 2, 3, 1); ctx.fillRect(x, y - 1, 1, 1);
}
function drawEnt(e) {
  switch (e.k) {
    case 0: return drawPlant(e);
    case 1: {
      if (e.st === 'rest') return;
      const sx = X(e.x), sy = Y(e.y, e.z);
      if (sx < -12 || sx > bw + 12 || sy < -12 || sy > bh + 12) return;
      const crawl = e.st === 'sip' || e.walk > 0, pose = crawl ? 2 : (((frameN >> 1) + e.id) & 1) + (e.load ? 3 : 0);
      if (G.buff.rush > 0 && !crawl && ((frameN >> 2) + e.id) & 1) {       // Honey Rush: a gold twinkle in every flying bee's wake
        const tx = sx - e.dir * Math.round(6 * Z), r = Math.max(1, Math.round(Z));
        ctx.fillStyle = '#ffe27a'; ctx.fillRect(tx - r, sy, r * 2 + 1, 1); ctx.fillRect(tx, sy - r, 1, r * 2 + 1);
      }
      put(beeSpr(e.gold ? 5 : KIND[e.role], pose, e.dir), sx, sy + (e.boop > 0 ? -Math.round(Math.sin(e.boop * 16) * 3) : 0));
      if (sel === e) marker(sx, sy - Math.round(7 * Z) - 2);
      return;
    }
    case 2:
      if (e.ok) put(decorSpr(e), X(e.x), Y(e.y, 0));
      return;
    case 3: return put(misc(40 + G.up.super, () => ART.hive(Z, G.up.super)), X(e.x), Y(e.y, 0));
    case 4: {
      const sx = X(e.x), sy = Y(e.y, e.z), d = e.dir > 0 ? 1 : 0;
      if (e.type === 'bfly') { const pose = e.st === 'perch' ? (Math.sin(simT * 2 + e.color) > .7 ? 1 : 2) : [0, 1, 2, 1][(frameN >> 2) & 3]; put(spr(5e6 + e.color * 100 + pose * 10 + d, () => ART.butterfly(Z, e.color, pose, e.dir)), sx, sy); }
      else if (e.type === 'lady') { const pose = e.walk ? (frameN >> 3) & 1 : 0; put(spr(6e6 + 100 + pose * 10 + d, () => ART.ladybug(Z, pose, e.dir)), sx, sy); }
      else if (e.type === 'frog') put(misc(70 + e.pose, () => ART.frog(Z, e.pose)), sx, sy);
      else if (e.type === 'queen') put(beeSpr(4, 2, e.dir), sx, sy);
      else if (e.type === 'wasp') { const pose = (frameN >> 1) & 1; put(spr(6e6 + pose * 10 + d, () => ART.wasp(Z, pose, e.dir)), sx, sy); }
    }       // (golden pollen motes are drawn last, over everything: see render)
  }
}
function drawMote(c) {          // a twinkling plus-shaped glow
  const sx = X(c.x), sy = Y(c.y, c.z), r = Math.max(1, Math.round(1.6 * Z)), tw = (frameN >> 3) & 1;
  ctx.fillStyle = '#ffe27a'; ctx.fillRect(sx - r * 2 - tw, sy, r * 4 + 1 + tw * 2, 1); ctx.fillRect(sx, sy - r * 2 - tw, 1, r * 4 + 1 + tw * 2);
  ctx.fillStyle = '#ffc93c'; ctx.fillRect(sx - r, sy - r, r * 2 + 1, r * 2 + 1);
  ctx.fillStyle = '#fffbe0'; ctx.fillRect(sx - (r >> 1), sy - (r >> 1), r, r);
}
function drawShadows() {        // one path, one fill: overlapping shadows never double-darken
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(26,28,8,.32)'; ctx.beginPath();
  const blob = (x, y, rx, ry) => { if (x > -rx && x < bw + rx && y > -ry && y < bh + ry) { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); } };
  for (const e of ents) {
    if (e.k === 0) {
      const f = ART.flora[e.sp], bx = X(e.x), by = Y(e.y, 0), m = (e.hs * .45 + f.headR * 1.2) * Z + 4;
      if (bx < -m || bx > bw + m || by < -m || by > bh + m) continue;
      if (!f.h[1]) { blob(X(e.x + f.headR * .3 * e.g), by, f.headR * .85 * e.g * Z, f.headR * .4 * e.g * Z); continue; }
      const hx = X(e.x + e.hs * .4), hy = Y(e.y - e.hs * .2, 0), R = f.headR * (.25 + .11 * e.bq) * Z;
      const fat = f.stemW * Z >= 2.2;       // hair-thin stems throw no shadow worth a path of their own: zoomed out, that is most of the garden
      if (fat) blob(bx + Math.round(2 * Z), by, f.stemW * 1.5 * Z * Math.min(1, e.g * 3), f.stemW * .7 * Z * Math.min(1, e.g * 3));
      if (e.hs < 4) continue;
      blob(hx, hy, R * .95, R * .5);
      if (!fat) continue;
      const dx = hx - bx, dy = hy - by, L = Math.hypot(dx, dy) || 1, w = Math.max(.8, f.stemW * Z * .4), nx = -dy / L * w, ny = dx / L * w;
      ctx.moveTo(bx - nx, by - ny); ctx.lineTo(hx - nx, hy - ny); ctx.lineTo(hx + nx, hy + ny); ctx.lineTo(bx + nx, by + ny); ctx.closePath();
    } else if (e.k === 1) { if (e.st !== 'rest' && e.st !== 'sip' && e.z > 3) blob(X(e.x + e.z * .3), Y(e.y - e.z * .12, 0), 3.2 * Z, 1.5 * Z); }
    else if (e.k === 3) {
      const i = ART.hiveInfo(G.up.super);       // a soft patch thrown to the right, longer as the hive grows taller
      blob(X(e.x + i.w * .5 + i.h * .14), Y(e.y - 10, 0), (i.h * .26 + 8) * Z, 13 * Z); blob(X(e.x + i.w * .32), Y(e.y - 4, 0), i.w * .42 * Z, 10 * Z);
    } else if (e.k === 4 && e.z > 3 && e.type !== 'mote') blob(X(e.x + e.z * .3), Y(e.y - e.z * .12, 0), 4 * Z, 1.8 * Z);
  }
  ctx.fill(); ctx.globalCompositeOperation = 'source-over';
}
function drawSky() {            // things behind the island: the rainbow
  if (rainbowT <= 0) return;
  const cx = X((land.x0 + land.x1) / 2), cy = Y((land.y0 + land.y1) / 2, 0), w = Math.max(2, Math.round(5 * Z));
  const R = Math.min(((land.x1 - land.x0) * .5 + 30) * Z, cy - pad.t * dpr / ps - 6);       // the crown stays below the HUD
  if (R < 9 * w) return;
  ctx.globalAlpha = .55 * Math.min(1, rainbowT / 4, (26 - rainbowT) / 3); ctx.lineWidth = w;
  ['#ff6b6b', '#ffa94d', '#ffe066', '#8ce99a', '#74c0fc', '#b197fc'].forEach((c, i) => {
    const g = ctx.createLinearGradient(0, cy - R, 0, cy);       // each band fades out towards its feet, so they melt away instead of ending in a cut
    g.addColorStop(0, c); g.addColorStop(.5, c); g.addColorStop(.95, c + '00');
    ctx.strokeStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R - i * w, Math.PI, 0); ctx.stroke();
  });
  ctx.globalAlpha = 1;
}
function drawLights() {         // night tint over everything already drawn, then the things that glow through it
  const dark = 1 - light, warm = 4 * light * dark;
  ctx.globalCompositeOperation = 'source-atop';
  if (G.buff.rain > 0) { ctx.fillStyle = 'rgba(70,95,130,.2)'; ctx.fillRect(0, 0, bw, bh); }
  if (dark > .01) { ctx.fillStyle = `rgba(20,28,90,${(dark * .52).toFixed(3)})`; ctx.fillRect(0, 0, bw, bh); }
  if (warm > .01) { ctx.fillStyle = `rgba(255,128,56,${(warm * .2).toFixed(3)})`; ctx.fillRect(0, 0, bw, bh); }
  ctx.globalCompositeOperation = 'source-over';
  if (dark < .4) return;
  ctx.globalCompositeOperation = 'lighter';
  const [dx, dy, dz] = hivePt('door'), gx = X(dx), gy = Y(dy, dz), r = Math.max(1, Math.round(3 * Z));
  ctx.fillStyle = 'rgba(255,190,90,.5)'; ctx.fillRect(gx - r * 2, gy - r, r * 4, r * 2);
  ctx.fillStyle = 'rgba(255,170,60,.18)'; ctx.fillRect(gx - r * 4, gy - r * 2, r * 8, r * 5);
  const w = land.x1 - land.x0, h = land.y1 - land.y0, n = Math.min(60, 14 + (w / 40) | 0);
  for (let i = 0; i < n; i++) {     // fireflies: cheap deterministic wanderers
    if (Math.sin(simT * 1.6 + i * 2.4) < .15) continue;
    const x = X(land.x0 + ((i * .618) % 1) * w + Math.sin(simT * .31 + i) * 34), y = Y(land.y0 + ((i * .381) % 1) * h + Math.cos(simT * .23 + i * 1.7) * 26, 26 + 20 * Math.sin(simT * .5 + i * 2));
    ctx.fillStyle = 'rgba(214,255,120,.28)'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
    ctx.fillStyle = '#eaff9c'; ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffffff';
  for (const s of stars) { const [x, y] = starPos(s); for (let i = 0; i < 7; i++) { ctx.globalAlpha = 1 - i / 7; ctx.fillRect(Math.round(x - i * 3 * Math.cos(s.a)), Math.round(y - i * 3 * Math.sin(s.a)), i ? 1 : 2, i ? 1 : 2); } }
  ctx.globalAlpha = 1;
}
const starPos = (s) => [(s.x + s.u * .45 * Math.cos(s.a)) * bw, (s.y + s.u * .45 * Math.sin(s.a)) * bh];

function render() {
  frameN++;
  light = daylight(); wind = 1 + .9 * Math.sin(simT * .13) * Math.sin(simT * .071) + (G.buff.rain > 0 ? .8 : 0);      // slow gusts
  ctx.clearRect(0, 0, bw, bh);
  drawSky();
  drawGround();
  for (const l of pond.lilies) put(misc(50 + l[2], () => ART.lily(Z, l[2])), X(l[0]), Y(l[1], 0));
  for (let i = 1; i < ents.length; i++) {       // insertion sort: the list is almost sorted every frame
    const e = ents[i], y = e.y; let j = i - 1;
    while (j >= 0 && ents[j].y > y) { ents[j + 1] = ents[j]; j--; }
    ents[j + 1] = e;
  }
  drawShadows();
  for (let i = 0; i < ents.length; i++) drawEnt(ents[i]);
  for (const s of seeds) put(misc(30 + s.v, () => ART.seed(Z, s.v)), X(s.x), Y(s.y, s.z));
  for (const c of critters) if (c.type === 'mote') drawMote(c);        // never hidden behind a flower: it is there to be caught
  if (hover && mode.plant) {    // ghost of the flower about to be planted
    ctx.globalAlpha = spotOk(hover[0], hover[1], mode.plant, .07) ? .75 : .25;
    const f = ART.flora[mode.plant], x = X(hover[0]), y = Y(hover[1], 0), hp = Math.round(f.h[1] * Z);
    if (f.stemW) { ctx.fillStyle = f.stem[1]; ctx.fillRect(x - 1, y - hp, Math.max(1, Math.round(f.stemW * Z)), hp); }
    put(spr(1e6 + SPIDS.indexOf(mode.plant) * 1000 + 500 + 2, () => f.head(Z, 1, 0, true, false)), x, y - hp);
    ctx.globalAlpha = 1;
  }
  const dot = Math.max(1, Math.round(1.3 * Z));
  for (const p of parts) {
    const x = X(p.x), y = Y(p.y, p.z);
    if (p.txt) put(p.s || (p.s = textSprite(p.txt, p.c)), x, y);
    else { ctx.fillStyle = p.c; ctx.fillRect(x, y, p.rain ? 1 : dot, p.rain ? Math.max(2, Math.round(5 * Z)) : dot); }
  }
  if (G.buff.rain > 0) {        // two clouds slide in over the garden and away again
    const a = smooth(Math.min(1, (28 - G.buff.rain) / 3, G.buff.rain / 3)), mx = (land.x0 + land.x1) / 2, my = (land.y0 + land.y1) / 2, w = land.x1 - land.x0;
    for (let i = 0; i < 2; i++) put(misc(60 + i, () => ART.cloud(Z, i)), X(mx + (i ? .22 : -.2) * w + Math.sin(simT * .2 + i) * 20 - (1 - a) * (w + 300)), Y(my, 250 + i * 26));
  }
  drawLights();
}

/* ── pointer input: drag pans, pinch / wheel zooms in steps, a quick tap goes to tapAt() ── */
const ptrs = new Map();
let moved = 0, downAt = 0, downP = null, pinch = 0, wheelAcc = 0, heard = false;
const toBuf = (e) => [e.clientX * dpr / ps, e.clientY * dpr / ps];
const toWorld = (bx, by) => [(bx + ox) / Z, (by + oy) / (KY * Z)];
const span = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
cv.addEventListener('pointerdown', (e) => {
  if (!heard) heard = ACT.start();       // first touch also wakes the audio, whatever the UI did
  if ((e.pointerType === 'mouse' && e.button !== 0) || ptrs.size >= 2) return;      // main button only; a third finger is ignored
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, toBuf(e));
  if (ptrs.size === 1) { moved = 0; downP = toBuf(e); downAt = performance.now(); cv.style.cursor = 'grabbing'; }
  else { pinch = span(); moved = 99; cam.auto = false; }
});
cv.addEventListener('pointermove', (e) => {
  const p = toBuf(e), o = ptrs.get(e.pointerId);
  hover = e.pointerType === 'mouse' ? toWorld(p[0], p[1]) : null;
  if (!o) return;
  ptrs.set(e.pointerId, p);
  if (ptrs.size === 2) {
    if (!cam.follow) { cam.x -= (p[0] - o[0]) / (2 * Z); cam.y -= (p[1] - o[1]) / (2 * KY * Z); }       // the pair's midpoint drags the view (a pure pinch cancels out)
    const d = span(), [a, b] = [...ptrs.values()];
    if (d > pinch * 1.12 || d < pinch * .89) { cam.follow ? zoomTo(zNow() + (d > pinch ? 1 : -1)) : zoomTo(zNow() + (d > pinch ? 1 : -1), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }     // a followed bee stays in the middle
    return;
  }
  moved = Math.max(moved, Math.hypot(p[0] - downP[0], p[1] - downP[1]));       // distance from where the finger landed: a wobble is still a tap
  if (moved > 10 * dpr / ps) { cam.auto = false; cam.follow = 0; cam.x -= (p[0] - o[0]) / Z; cam.y -= (p[1] - o[1]) / (KY * Z); }
});
const lift = (e) => {
  const p = ptrs.get(e.pointerId);
  if (!ptrs.delete(e.pointerId)) return;
  cv.style.cursor = '';
  if (e.type === 'pointerup' && !ptrs.size && moved <= 10 * dpr / ps && performance.now() - downAt < 600) tapAt(p[0], p[1], e.pointerType !== 'touch');
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('pointerleave', () => { hover = null; });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  wheelAcc += e.deltaY * (e.deltaMode ? 30 : 1);
  if (Math.abs(wheelAcc) >= 60) { const [x, y] = toBuf(e), zi = zNow() + (wheelAcc < 0 ? 1 : -1); cam.auto = false; cam.follow ? zoomTo(zi) : zoomTo(zi, x, y); wheelAcc = 0; }
}, { passive: false });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());       // iOS Safari: never pinch-zoom the page itself
window.addEventListener('resize', resize);
