/* Buzzville · world simulation — land field, plants, bees, seeds, critters, weather, progression */
const SP = CFG.SP;
const sfx = (n, o) => { if (typeof AU !== 'undefined') AU.sfx(n, o); };

/* ── runtime-only world structures (rebuilt from G by buildWorld) ── */
const landHash = new Map(), plantHash = new Map(), spCount = {};
const hkey = (cx, cy) => (cx + 512) * 1024 + cy + 512;
const land = { x0: 0, x1: 0, y0: 0, y1: 0, grow: [], dirty: true, onChange: null };   // bbox, seeds fading in, view hook
const ents = [];                // everything that is y-sorted and drawn: plants, bees, decor, hive, critters
const decor = [], seeds = [], parts = [], critters = [], stars = [];
let pond = [], hiveEnt = null, simT = 0, rateAcc = 0, xpAcc = 0, hivePop = 0, depStep = 0, decorI = 0, rainbowT = 0;
const ev = { mote: 50, rain: 260, wasp: 230, star: 40, hint: 0, hud: 0, sec: 0, five: 0, cap: 0, landToast: 0, pop: 0, sprinkle: 0, crowd: 0 };
const mode = { plant: null };

/* ── land: a sum of soft kernels; ground exists where the field ≥ T0 ── */
function hashLand(s) {
  const a = Math.floor((s.x - s.r) / 128), b = Math.floor((s.x + s.r) / 128), c = Math.floor((s.y - s.r) / 128), d = Math.floor((s.y + s.r) / 128);
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = hkey(i, j); let l = landHash.get(k); if (!l) landHash.set(k, l = []); l.push(s); }
  const e = s.r * .82;
  land.x0 = Math.min(land.x0, s.x - e); land.x1 = Math.max(land.x1, s.x + e); land.y0 = Math.min(land.y0, s.y - e); land.y1 = Math.max(land.y1, s.y + e);
}
function addLand(x, y, r, b, w) {
  const s = { x, y, r, b, w };
  G.land.push(s); hashLand(s); decorate(s, G.land.length);
  if (w < b) land.grow.push(s);
  land.dirty = true;
  return s;
}
function field(x, y) {
  const l = landHash.get(hkey(Math.floor(x / 128), Math.floor(y / 128)));
  if (!l) return 0;
  let f = 0;
  for (let i = 0; i < l.length; i++) { const s = l[i], dx = x - s.x, dy = y - s.y, t = 1 - (dx * dx + dy * dy) / (s.r * s.r); if (t > 0) f += s.w * t * t; }
  return f;
}
function setPond() {
  const l = G.up.pond, k = 1 + l * .25, [px, py] = CFG.POND;
  pond = [[px - 13 * k, py - 13 * k, 38 * k], [px + 13 * k, py + 13 * k, 38 * k]];
  if (l > 1) pond.push([px + 30 * k, py - 22 * k, 30 * k]);
  pond.box = [Math.min(...pond.map((b) => b[0] - b[2])), Math.min(...pond.map((b) => b[1] - b[2])), Math.max(...pond.map((b) => b[0] + b[2])), Math.max(...pond.map((b) => b[1] + b[2]))];
  pond.lilies = [[px - 12 * k, py - 9 * k, 0], [px + 15 * k, py + 12 * k, 1], [px + 3 * k, py + 3 * k, 2]].slice(0, l >= 2 ? l : 0);
}
/** pond field: ≥ .3 is open water, .2–.3 the wet shore */
function pondAt(x, y) {
  let f = 0;
  for (const [bx, by, br] of pond) { const dx = x - bx, dy = y - by, t = 1 - (dx * dx + dy * dy) / (br * br); if (t > 0) f += t * t; }
  return f;
}
const nearHive = (x, y, m) => Math.abs(x - CFG.HIVE[0]) < 44 + m && y - CFG.HIVE[1] > -34 - m && y - CFG.HIVE[1] < 40 + m;
function landArea() {
  let n = 0;
  for (let y = land.y0; y < land.y1; y += 20) for (let x = land.x0; x < land.x1; x += 20) if (field(x, y) >= CFG.T0) n++;
  return n * .04;
}

/* grass tufts and pebbles come with every piece of land; they only show while they sit on the grass rim */
function decorate(s, i) {
  const r = PX.rng(i * 13 + 5), n = s.r > 90 ? 18 : 2;
  for (let j = 0; j < n; j++) {
    const a = r() * 6.283, d = s.r * (.5 + r() * .4), peb = r() < .14;
    const e = { k: 2, x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, peb, v: (r() * (peb ? 3 : 4)) | 0, ok: false };
    decor.push(e); ents.push(e);
  }
}
function decorOk(e) { const f = field(e.x, e.y); e.ok = f > CFG.T1 * 1.05 && f < CFG.T2 * 1.1 && pondAt(e.x, e.y) < .15 && !nearHive(e.x, e.y, 0); }

/* ── plants ── */
const plantCap = () => Math.min(CFG.MAXPLANTS, Math.round((16 + 9 * G.level + .35 * G.level * G.level) * (1 + .012 * G.up.soil + .03 * G.up.pond)));     // good soil and more water make room
const beeCap = () => Math.min(CFG.MAXBEES, 8 + 10 * G.up.super + G.level);
const seedNeed = () => Math.max(2, Math.round((1 + G.plants.length / 8) * (1 - .05 * G.up.seeds)));
const honeyMul = () => (1 + .15 * G.up.nectar) * (1 + .15 * G.combs) * (G.buff.rush > 0 ? 2 : 1);     // a Royal Comb = +15 % honey and XP for good
const xpMul = () => (1 + .1 * G.up.jelly) * (1 + .15 * G.combs);
const unlocked = () => SPIDS.filter((s) => SP[s].lv <= G.level);

function initPlant(p) {   // runtime fields + indexes; called for new and loaded plants alike
  p.k = 0; p.res = 0; p.ph = rnd(0, 6.28); p.tk = 0; p.wig = 0; p.dead = false; grown(p);
  p.wet = Math.hypot(p.x - CFG.POND[0], p.y - CFG.POND[1]) < 150 + 40 * G.up.pond;
  const k = hkey(Math.floor(p.x / 64), Math.floor(p.y / 64));
  let l = plantHash.get(k); if (!l) plantHash.set(k, l = []);
  l.push(p); ents.push(p); spCount[p.sp] = (spCount[p.sp] || 0) + 1;
}
function addPlant(sp, x, y, g, gold, h) {
  const f = ART.flora[sp];
  const p = { id: G.nid++, sp, x, y, g, h: h || Math.round(rnd(f.h[0], f.h[1])), v: irnd(3), gold: !!gold, pol: 0, nectar: g >= 1 ? SP[sp].cap : 0 };
  G.plants.push(p); initPlant(p);
  return p;
}
function removePlant(p) {
  p.dead = true; spCount[p.sp]--;
  if (sel === p) { sel = null; BUS.emit('select', null); }
  G.plants.splice(G.plants.indexOf(p), 1); ents.splice(ents.indexOf(p), 1);
  const l = plantHash.get(hkey(Math.floor(p.x / 64), Math.floor(p.y / 64))); l.splice(l.indexOf(p), 1);
}
/** can a plant of species sp stand at (x,y)? minF = how much land must already be there */
const tallness = {};        // species → how high a full-grown one stands (wu), measured once from its art
const tallOf = (sp) => tallness[sp] || (tallness[sp] = ART.flora[sp].h[1] + ART.flora[sp].head(1, 1, 0, false, false).ay);
/** would a full-grown sp at (x,y) stand between the viewer and the hive's door, or (tall species) the pond? Those sight lines stay open */
function blocksView(x, y, sp) {
  const T = tallOf(sp), r = ART.flora[sp].headR, dy = y - CFG.HIVE[1];
  if (dy > -20 && dy * CFG.KY < T - 20 && Math.abs(x - CFG.HIVE[0]) < 40 + r) return true;
  const b = pond.box;
  return !!b && T > 75 && x > b[0] - r && x < b[2] + r && y > (b[1] + b[3]) / 2 && (y - b[3]) * CFG.KY < T - 12;
}
function spotOk(x, y, sp, minF) {
  if (field(x, y) < minF || pondAt(x, y) > .2 || nearHive(x, y, 8) || blocksView(x, y, sp)) return false;
  const g = SP[sp].gap, cx = Math.floor(x / 64), cy = Math.floor(y / 64);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
    const l = plantHash.get(hkey(i, j));
    if (l) for (const q of l) { const d = (g + SP[q.sp].gap) / 2, dx = q.x - x, dy = q.y - y; if (dx * dx + dy * dy < d * d) return false; }
  }
  for (const s of seeds) if (Math.hypot(s.tx - x, s.ty - y) < g) return false;
  return true;
}
/** derive what the renderer needs from growth g: p.hs = stem height now (wu), p.bq = bloom step 0..5 */
function grown(p) {
  p.hs = p.h * smooth(clamp((p.g - .08) / .62, 0, 1));
  p.bq = Math.round((ART.flora[p.sp].h[1] ? clamp((p.g - .45) / .55, 0, 1) : p.g) * 5);
}
/** where bees sit on plant p: [x, y, z] */
function perch(p) { return [p.x, p.y + 1, p.hs - ART.flora[p.sp].landY]; }

function matured(p, quiet) {     // quiet = grown while the player was away: count it, skip the fanfare
  const s = G.stats;
  p.nectar = SP[p.sp].cap; s.plantsGrown++; s['grown_' + p.sp]++;
  if (!G.seen[p.sp]) { s.speciesFound++; addXp(25); toast(`New in the almanac: ${DATA.species[p.sp].name}`, '📖', 'good'); }
  G.seen[p.sp] = (G.seen[p.sp] || 0) + 1;
  if (p.gold) { s.goldenFound++; G.seen['*' + p.sp] = 1; }      // '*species' = a golden one has bloomed (the almanac's star)
  addXp(4);
  if (quiet) return;
  sfx('bloom');
  const [x, y, z] = perch(p);
  puff(x, y, z, 7, p.gold ? '#fff3a0' : '#ffe9a8', 26, .8, -30);
  if (p.gold) { say('golden', {}, '✨', 'good'); sfx('gold'); }
}
function pollinate(p, n, bee) {
  p.pol += n;
  if (p.pol < seedNeed()) return;
  p.pol = 0;
  const u = unlocked(), crowd = (s) => (spCount[s] || 0) / (SP[s].share || 1);     // how over-represented a species is
  const rare = () => [pick(u), pick(u), pick(u)].sort((a, b) => crowd(a) - crowd(b))[0];
  const full = G.plants.length + seeds.length >= plantCap(), sown = Math.random() < (SP[p.sp].sow || 1);
  let sp = p.sp;      // cross-pollination: the bee's previous flower may father the seed, or a wild seed blows in…
  if (bee && bee.last && bee.last !== sp && Math.random() < .35) sp = bee.last;
  else if (Math.random() < (full ? .5 : .1)) sp = rare();
  if (crowd(sp) > G.plants.length * clamp(1.5 / u.length, .14, .75)) sp = rare();     // …and no species may crowd out the rest
  const [x, y, z] = perch(p);
  let gold = Math.random() < 1.5 ** G.up.luck / 160;
  const lasts = (q) => q.g >= 1 && !q.out && q !== sel && !(q.tk > 0) && !blocksView(q.x, q.y, sp);       // lasts: may give its place to a seed of sp (never the marked flower or one just tickled)
  if (gold) {         // golden blooms are never crowded out by ordinary seeds, so they are kept rare by number: once there are enough, a new one takes an old one's place
    const g = G.plants.filter((q) => q.gold);
    if (g.length >= 3 + G.plants.length * .05) {
      const v = g.filter(lasts)[0];
      if (v) { v.out = true; return launchSeed(x, y, z, v.x, v.y, sp, true, v); }
      gold = false;
    }
  }
  if (full) {         // garden at capacity: it renews itself. A seed takes the place of an old flower — one of a more crowded species, or now and then any…
    let v = null, any = null;
    for (let i = 0; i < 8; i++) {
      const q = pick(G.plants);
      if (q.gold || !lasts(q) || Math.hypot(q.x - p.x, q.y - p.y) > 420) continue;
      if (!any && (tallOf(q.sp) < 150 || Math.random() < .25)) any = q;      // the giants are the garden's landmarks: they go less often
      if (!v || crowd(q.sp) > crowd(v.sp)) v = q;
    }
    if (!(v && crowd(sp) + 2 < crowd(v.sp))) v = Math.random() < .12 ? any : null;
    if (sown && v) {
      const edge = G.stats.landArea < 60 + G.level && Math.random() < .35 && seedSpot(p, sp, 1.6);     // …and some settle at the island's edge instead, so the patch keeps creeping outward, level by level
      v.out = true;
      return launchSeed(x, y, z, edge ? edge[0] : v.x, edge ? edge[1] : v.y, sp, gold, v);
    }
    if (ev.capLv !== G.level) { ev.capLv = G.level; say('cap', { n: plantCap() }, '🌱', 'info'); }     // said once per level
  }
  const spot = !full && sown && seedSpot(p, sp, bee && bee.role === 'scout' ? 1.6 : 1);
  if (!spot) return earn(2 * SP[p.sp].val * honeyMul());        // no seed this time: a little extra honey instead
  launchSeed(x, y, z, spot[0], spot[1], sp, gold);
}
/** a free spot near p — of the first few that fit, the one closest to the garden's edge, so the patch keeps spreading */
function seedSpot(p, sp, far) {
  let best = null, bf = 1e9;
  for (let i = 0, found = 0; i < 18 && found < 4; i++) {
    const src = i < 12 ? p : pick(G.plants), a = rnd(0, 6.283), d = rnd(SP[sp].gap * .9 + 8, 105 * far);
    const x = src.x + Math.cos(a) * d, y = src.y + Math.sin(a) * d * .9;
    if (!spotOk(x, y, sp, .07)) continue;
    const f = field(x, y); found++;
    if (f < bf) { bf = f; best = [x, y]; }
  }
  return best;
}
function launchSeed(x, y, z, tx, ty, sp, gold, over) {       // over = the plant this seed will replace, if any
  seeds.push({ sp, gold, over, x, y, z, fx: x, fy: y, fz: z, tx, ty, u: 0, T: .9 + Math.hypot(tx - x, ty - y) / 170, v: irnd(2) });
  G.stats.seedsFlown++; sfx('seed');
}
function sprout(sp, x, y, gold) {
  const fresh = field(x, y) < CFG.T1;
  addPlant(sp, x, y, 0, gold);
  if (field(x, y) < 3) addLand(x, y, SP[sp].land, 1, 0);
  sfx(fresh ? 'land' : 'sprout');
  puff(x, y, 2, 5, '#c9a36a', 22, .5, 60);
  if (fresh && ev.landToast <= 0) { ev.landToast = 120; say('land', {}, '🏝️', 'good'); }
}

/* ── bees ── */
const KIND = { forager: 0, scout: 1, gardener: 2, guard: 3 };
const beeXpNeed = (l) => 8 * l * l + 12 * l;
function beeSpeed(b) {
  return CFG.BEE.speed * (1 + .07 * G.up.wings) * (b.role === 'scout' ? 1.25 : 1) * (1 + .04 * (b.lvl - 1)) *
    (b.pep > 0 ? 1.8 : 1) * (G.buff.rush > 0 ? 1.3 : 1) * (G.night ? .88 : 1);
}
const beeLoad = (b) => 1 + G.up.baskets + (b.lvl >= 5 ? 1 : 0) + (b.gold ? 1 : 0);
function hivePt(which) { const o = ART.hiveInfo(G.up.super)[which]; return [CFG.HIVE[0] + o[0], CFG.HIVE[1] + 2, o[1]]; }

function initBee(b) {
  const [x, y, z] = hivePt('door');
  Object.assign(b, { k: 1, x, y, z, dir: 1, st: 'rest', t: rnd(.2, 6), load: 0, val: 0, at: null, tg: null, last: null, pep: 0, walk: 0, a: 0, boop: 0 });
  ents.push(b);
}
function newBee(silent) {
  const used = new Set(G.bees.map((b) => b.name));
  let name = pick(DATA.beeNames);
  for (let i = 0; used.has(name) && i < 60; i++) name = pick(DATA.beeNames);
  if (used.has(name)) name += ' ' + (G.bees.length + 1);
  const r = Math.random(), role = r < .64 ? 'forager' : r < .78 ? 'scout' : r < .92 ? 'gardener' : 'guard';
  const b = { id: G.nid++, name, role, lvl: 1, xp: 0, trips: 0, honey: 0, pol: 0, dist: 0, born: Date.now(), quirk: pick(DATA.quirks), fav: pick(unlocked()), gold: !silent && Math.random() < .02 };
  G.bees.push(b); initBee(b); b.t = silent ? rnd(.2, 5) : .4;
  return b;
}
/** start a flight leg toward a world point */
function course(e, x, y, z) {
  e.fx = e.x; e.fy = e.y; e.fz = e.z; e.tx = x; e.ty = y; e.tz = z; e.u = 0;
  const d = Math.hypot(x - e.x, y - e.y, z - e.z);
  e.L = Math.max(8, d); e.hump = Math.min(46, d * .16) + rnd(0, 8); e.wob = rnd(3, 9); e.wp = rnd(0, 6.28);
  if (Math.abs(x - e.x) > 2) e.dir = x > e.x ? 1 : -1;
}
/** advance a flight leg at speed v; true on arrival. Path = eased line + sideways wobble + a vertical arc */
function glide(e, dt, v) {
  e.u += dt * v / e.L;
  const u = Math.min(1, e.u), q = smooth(u), s = Math.sin(Math.PI * u), w = s * e.wob * Math.sin(e.wp + u * e.L * .07);
  e.x = lerp(e.fx, e.tx, q) - (e.ty - e.fy) / e.L * w; e.y = lerp(e.fy, e.ty, q) + (e.tx - e.fx) / e.L * w;
  e.z = lerp(e.fz, e.tz, q) + s * e.hump;
  return e.u >= 1;
}
const ripe = (p, b) => p.g >= 1 && p.nectar - p.res >= 1 && p !== b.at && !p.dead;
function findFlower(b) {
  let best = null, bs = 1e9;
  if (b.at) {            // already out in the field: look around the current flower first
    const cx = Math.floor(b.x / 64), cy = Math.floor(b.y / 64);
    for (let i = cx - 2; i <= cx + 2; i++) for (let j = cy - 2; j <= cy + 2; j++) {
      const l = plantHash.get(hkey(i, j));
      if (l) for (const p of l) if (ripe(p, b)) { const s = Math.hypot(p.x - b.x, p.y - b.y) * rnd(.5, 1.5) * (p.sp === b.fav ? .6 : 1); if (s < bs) { bs = s; best = p; } }
    }
    if (best) return best;
  }
  for (let i = 0, n = G.plants.length; i < 14 && n; i++) {
    const p = G.plants[irnd(n)];
    if (ripe(p, b)) { const s = Math.hypot(p.x - b.x, p.y - b.y) * rnd(.5, 1.5) * (p.sp === b.fav ? .6 : 1); if (s < bs) { bs = s; best = p; } }
  }
  return best;
}
function seek(b) {            // pick the next thing to do in the air
  const p = b.load < beeLoad(b) ? findFlower(b) : null;
  if (p) { p.res++; b.tg = p; b.st = 'fly'; const [x, y, z] = perch(p); course(b, x + rnd(-4, 4), y, z); }
  else if (b.load) { b.st = 'home'; b.walk = 0; course(b, ...hivePt('board')); }
  else {                      // nothing ripe anywhere: loiter over the garden and try again shortly
    b.st = 'idle'; b.t = rnd(1.2, 2.6);
    if (Math.random() < .3) course(b, pond[0][0] + rnd(-34, 34), pond[0][1] + rnd(-30, 30), 3);     // a drink at the pond
    else { const q = G.plants.length ? pick(G.plants) : { x: CFG.HIVE[0], y: CFG.HIVE[1] }; course(b, q.x + rnd(-40, 40), q.y + rnd(-30, 30), rnd(18, 60)); }
  }
  b.at = null;
}
function beeXp(b, n) {
  b.xp += n;
  while (b.lvl < 10 && b.xp >= beeXpNeed(b.lvl)) {
    b.xp -= beeXpNeed(b.lvl); b.lvl++;
    if (b.lvl === 5 || b.lvl === 10) { if (b.lvl === 10) b.gold = true; toast(`${b.name} is now a ${DATA.beeRanks[b.lvl - 1]}!`, '⭐', 'good'); sfx('pep'); }
    puff(b.x, b.y, b.z, 6, '#fff3a0', 24, .7, -20);
  }
  if (b.lvl > G.stats.maxBeeLvl) G.stats.maxBeeLvl = b.lvl;
}
function deposit(b) {
  const h = b.val * honeyMul();
  earn(h); addXp(b.load); beeXp(b, b.load);
  b.trips++; b.honey += h; G.stats.trips++; hivePop += h;
  sfx('deposit', { step: depStep++ });
  b.load = 0; b.val = 0; b.last = null;
}
function updateBee(b, dt) {
  if (b.pep > 0) { b.pep -= dt; if (Math.random() < dt * 14) puff(b.x, b.y, b.z, 1, '#ffe27a', 6, .5, 20); }
  else if (b.gold && b.st !== 'rest' && Math.random() < dt * 4) puff(b.x, b.y, b.z, 1, '#fff3a0', 4, .6, 14);
  else if (G.buff.rush > 0 && b.st !== 'rest' && Math.random() < dt * 1.5) puff(b.x, b.y, b.z, 1, '#ffe27a', 4, .5, 14);      // a Honey Rush shows on every bee
  if (b.boop > 0) b.boop -= dt;
  const v = beeSpeed(b);
  switch (b.st) {
    case 'rest':
      if ((b.t -= dt) <= 0) { const [x, y, z] = hivePt('board'); b.x = x + rnd(-6, 6); b.y = y; b.z = z; seek(b); }
      break;
    case 'fly': {
      b.dist += v * dt;
      if (!glide(b, dt, v)) break;
      const p = b.tg;
      if (p.dead || p.nectar < 1) { if (!p.dead) p.res--; b.tg = null; b.at = p; seek(b); break; }
      b.st = 'sip'; b.t = CFG.BEE.sip * (1 - .03 * b.lvl); b.at = p; b.a = rnd(0, 6.28); p.wig = Math.max(p.wig, .12);
      break;
    }
    case 'sip': {
      const p = b.at, f = ART.flora[p.sp];
      if (p.dead) { b.tg = null; seek(b); break; }
      b.a += dt * 1.7 * b.dir;
      const [x, y, z] = perch(p), r = f.landR * (.35 + .25 * Math.sin(b.a * .7));
      b.x = x + Math.cos(b.a) * r; b.y = y; b.z = z + Math.sin(b.a) * r * .9;
      if ((b.t -= dt) > 0) break;
      p.nectar -= 1; p.res--; b.tg = null; b.load++; b.pol++; G.stats.nectar++;
      b.val += SP[p.sp].val * (p.gold ? 5 : 1) * (p.sp === 'moonflower' && G.night ? 2 : 1) * (b.role === 'forager' ? 1.1 : 1);
      pollinate(p, b.role === 'gardener' ? 2 : 1, b); b.last = p.sp;
      sfx('sip'); puff(b.x, b.y, b.z, 2, '#ffd75a', 10, .5, 30);
      seek(b);
      break;
    }
    case 'home':
      if (b.walk > 0) {       // landed: stroll across the board into the entrance
        b.walk -= dt;
        const [dx, , dz] = hivePt('door'); b.x += (dx - b.x) * Math.min(1, dt * 8); b.z += (dz - b.z) * Math.min(1, dt * 8);
        if (b.walk <= 0) { deposit(b); b.st = 'rest'; b.t = CFG.BEE.rest + rnd(0, .8); }
      } else { b.dist += v * dt; if (glide(b, dt, v)) b.walk = .45; }
      break;
    case 'idle':
      if (b.u < 1) { glide(b, dt, v * .6); b.dist += v * .6 * dt; } else b.z += Math.sin(simT * 5 + b.id) * dt * 6;
      if ((b.t -= dt) <= 0) seek(b);
      break;
  }
}

/* ── particles (world space): dots, and floating "+12" labels (txt) ── */
function puff(x, y, z, n, c, speed, life, grav) {
  for (let i = 0; i < n && parts.length < 420; i++) {
    const a = rnd(0, 6.283), s = rnd(.3, 1) * speed;
    parts.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .5, vz: rnd(.2, 1) * speed, t: 0, l: life * rnd(.7, 1.2), c, g: grav });
  }
}
function floatText(x, y, z, txt, c) { if (parts.length < 440) parts.push({ x, y, z, vx: 0, vy: 0, vz: 22, t: 0, l: 1.3, c, g: 0, txt }); }

/* ── economy & progression ── */
const xpNeed = (l) => Math.round(30 * Math.pow(l, 1.8) + .9 * Math.pow(l, 3.3));     // gentle early, long tail
const levelTitle = (l) => DATA.levelTitles[clamp(l, 1, DATA.levelTitles.length) - 1];
/** bonus = a one-off prize: it is banked but kept out of the measured income, which prizes and time away are themselves sized by */
function earn(h, bonus) { G.honey += h; G.honeyTotal += h; G.stats.honeyTotal = G.honeyTotal; if (!bonus) rateAcc += h; }
function addXp(n, bonus) {
  n *= xpMul(); if (!bonus) xpAcc += n;
  if (G.level >= CFG.MAXLV) return;
  G.xp += n;
  while (G.level < CFG.MAXLV && G.xp >= xpNeed(G.level)) { G.xp -= xpNeed(G.level); levelUp(); }
  if (G.level >= CFG.MAXLV) G.xp = 0;
}
function levelUp() {
  G.level++; G.stats.level = Math.max(G.stats.level, G.level);
  const unlocks = [], honey = Math.round(15 * Math.pow(G.level, 1.6));
  for (const s of SPIDS) if (SP[s].lv === G.level) { unlocks.push(`New flower: ${DATA.species[s].name}`); giftSeed(s); }
  for (const u of UPIDS) if (CFG.UP[u].lv === G.level) unlocks.push(`New upgrade: ${DATA.upgrades[u].name}`);
  if (CFG.FEATS[G.level]) unlocks.push(CFG.FEATS[G.level]);
  unlocks.push(`Room for ${plantCap()} flowers and ${beeCap()} bees`);
  earn(honey, true);
  const [x, y, z] = hivePt('roof');
  for (const c of ['#ffd75a', '#ff8fa3', '#8fd3ff', '#b6f08a', '#ffffff']) puff(x, y, z + 10, 9, c, 70, 1.6, 90);
  addCritter({ type: 'queen', x: CFG.HIVE[0], y: CFG.HIVE[1] + 3, z: hivePt('board')[2], t: 5, dir: 1 });
  BUS.emit('levelup', { level: G.level, title: levelTitle(G.level), unlocks, honey });
  sfx('levelup');
}
/** a newly unlocked species arrives as three seeds tossed from the hive roof */
function giftSeed(sp) {
  const [x, y, z] = hivePt('roof');
  const full = G.plants.length + seeds.length + 3 > plantCap();
  for (let n = 0, i = 0; n < 3 && i < 90; i++) {
    const src = G.plants.length ? pick(G.plants) : { x: CFG.HIVE[0] + 90, y: CFG.HIVE[1] + 70, g: 0 };      // an emptied garden is sown from beside the hive
    const a = rnd(0, 6.283), d = rnd(30, 90), tx = src.x + Math.cos(a) * d, ty = src.y + Math.sin(a) * d;
    if (full) { if (src.g >= 1 && !src.gold && !src.out && !blocksView(src.x, src.y, sp)) { src.out = true; launchSeed(x, y, z, src.x, src.y, sp, false, src); n++; } }      // no room: a gift takes over an old flower's spot
    else if (spotOk(tx, ty, sp, .1)) { launchSeed(x, y, z, tx, ty, sp, false); n++; }
  }
}
/** trophy prize by tier: a flat floor, or a slice of what the hive makes now — so late trophies still feel like prizes */
function achReward(tier) {
  const i = tier - 1;
  return [Math.round(Math.max(CFG.ACH_HONEY[i], G.rate * [15, 30, 60, 120, 240][i])), Math.round(Math.max(CFG.ACH_XP[i], xpNeed(G.level) * [.01, .02, .035, .06, .1][i]))];
}
function checkAch() {       // at most one per second so the pops never pile up
  for (const a of DATA.achievements) {
    if (G.ach[a.id] || !((G.stats[a.stat] || 0) >= a.goal)) continue;
    G.ach[a.id] = Date.now();
    const [honey, xp] = achReward(a.tier);
    G.paid[a.id] = [honey, xp];
    earn(honey, true); addXp(xp / xpMul(), true); sfx('ach');
    BUS.emit('ach', { id: a.id, name: a.name, desc: a.desc, icon: a.icon, tier: a.tier, honey, xp });
    return;
  }
}
function toast(text, icon, kind) { BUS.emit('toast', { text, icon, kind: kind || 'info' }); }
/** toast a random line from DATA.toasts[key] with {placeholders} filled in */
const quip = (key, vars) => pick(DATA.toasts[key]).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
function say(key, vars, icon, kind) { toast(quip(key, vars), icon, kind); }
/** a world event starts or ends: the UI shows one banner for it, with a line from DATA.toasts[key] if given */
function news(kind, on, key, vars) { BUS.emit('event', { kind, on, text: key ? quip(key, vars) : '' }); }

/* ── critters & weather ── */
function addCritter(c) { c.k = 4; critters.push(c); ents.push(c); return c; }
function dropCritter(c) { critters.splice(critters.indexOf(c), 1); ents.splice(ents.indexOf(c), 1); }
const landPoint = () => { const s = pick(G.land); return [s.x + rnd(-.4, .4) * s.r, s.y + rnd(-.4, .4) * s.r]; };
function spawnWildlife() {     // keep the resident butterflies, ladybugs and frog in step with level and pond
  const count = (t) => critters.filter((c) => c.type === t).length;
  while (count('bfly') < 1 + Math.floor(G.level / 7)) {
    const [x, y] = landPoint(), n = count('bfly');
    addCritter({ type: 'bfly', color: n % 5, x, y, z: 30, dir: 1, st: 'fly', t: 0, cd: 0, u: 1, tp: null });
  }
  while (count('lady') < Math.min(3, Math.floor(G.level / 3))) { const [x, y] = landPoint(); addCritter({ type: 'lady', x, y, z: 0, dir: 1, tx: x, ty: y, t: 0 }); }
  if (G.up.pond >= 3 && !count('frog')) addCritter({ type: 'frog', x: CFG.POND[0] - 4, y: CFG.POND[1] + 4, z: 0, pose: 0, t: rnd(4, 9), j: 0 });
}
function updateCritter(c, dt) {
  switch (c.type) {
    case 'bfly':
      if (c.cd > 0) c.cd -= dt;
      if (c.st === 'perch') { if ((c.t -= dt) > 0) break; c.st = 'fly'; }
      if (c.u < 1) { glide(c, dt, 34); break; }
      if (c.tp && !c.tp.dead) { c.st = 'perch'; c.t = rnd(2, 5); c.tp = null; break; }
      {                       // choose the next stop: a bloom to rest on, or just somewhere over the garden
        const p = G.plants.length && Math.random() < .6 ? pick(G.plants) : null;
        c.tp = p && p.g >= 1 ? p : null;
        const [x, y, z] = c.tp ? perch(c.tp) : [...landPoint(), rnd(14, 50)];
        course(c, x, y + .5, z + (c.tp ? 3 : 0)); c.wob = rnd(10, 22); c.hump = rnd(8, 26);
      }
      break;
    case 'lady':
      if ((c.t -= dt) <= 0) { [c.tx, c.ty] = [c.x + rnd(-50, 50), c.y + rnd(-40, 40)]; c.t = rnd(3, 8); if (field(c.tx, c.ty) < CFG.T1 || pondAt(c.tx, c.ty) > .15) c.tx = c.x, c.ty = c.y; }
      { const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy); if (d > 1) { c.x += dx / d * 7 * dt; c.y += dy / d * 7 * dt; c.dir = dx > 0 ? 1 : -1; c.walk = true; } else c.walk = false; }
      break;
    case 'frog':
      if (c.j > 0) {          // mid-leap
        c.j -= dt * 1.6; const u = 1 - Math.max(0, c.j);
        c.x = lerp(c.fx, c.tx, u); c.y = lerp(c.fy, c.ty, u); c.z = Math.sin(Math.PI * u) * 22; c.pose = 2;
        if (c.j <= 0) { c.pose = 0; c.z = 0; puff(c.x, c.y, 1, 5, '#cfe3e0', 20, .5, 70); }
      } else if ((c.t -= dt) <= 0) { c.pose = c.pose ? 0 : 1; c.t = c.pose ? .5 : rnd(5, 12); if (c.pose) sfx('frog', { vol: .4 }); }
      break;
    case 'queen':
      c.x += c.dir * 9 * dt; if (Math.abs(c.x - CFG.HIVE[0]) > 12) c.dir *= -1;
      if ((c.t -= dt) <= 0) dropCritter(c);
      break;
    case 'mote':
      c.t += dt; c.x += c.vx * dt; c.y += Math.sin(c.t * .9) * 10 * dt; c.z = 60 + Math.sin(c.t * 1.7) * 22;
      if (Math.random() < dt * 9) puff(c.x, c.y, c.z, 1, '#ffe27a', 5, .8, 12);
      if (c.t > c.life) dropCritter(c);
      break;
    case 'wasp':
      c.t += dt;
      if (c.st === 'in') { if (glide(c, dt, 70)) c.st = 'rob', c.t = 0; }
      else if (c.st === 'rob') {
        c.x += Math.sin(c.t * 5) * 14 * dt; c.z += Math.cos(c.t * 7) * 10 * dt; G.buff.wasp = Math.max(.1, 9 - c.t);
        const react = G.up.guard ? [0, 5, 2.5, 0][G.up.guard] : 1e9;
        if (c.t > react) {
          const g = G.bees.filter((b) => b.role === 'guard'), hero = g.length ? pick(g) : pick(G.bees);
          shooWasp(c); say('shoo', { name: hero.name }, '🛡️', 'good');
        } else if (c.t > 9) {
          const n = Math.min(G.honey, Math.max(1, G.honey * .06));
          G.honey -= n; G.stats.waspsRobbed++; say('rob', { n: fmt(n) }, '😠', 'warn'); sfx('rob');
          c.st = 'out'; G.buff.wasp = 0; course(c, c.x + 600, c.y - 200, 260); news('wasp', false);
        }
      } else if (glide(c, dt, 150)) dropCritter(c);
      break;
  }
}
function shooWasp(c) {
  c.st = 'out'; G.buff.wasp = 0; G.stats.waspsShooed++; addXp(10 + G.level);
  puff(c.x, c.y, c.z, 10, '#ffffff', 50, .5, 0); sfx('shoo');
  course(c, c.x + 500 * (Math.random() < .5 ? -1 : 1), c.y - 300, 300);
  news('wasp', false);
}
function updateEvents(dt) {
  const b = G.buff, lv = G.level;
  if (b.rush > 0 && (b.rush -= dt) <= 0) { b.rush = 0; news('rush', false); }
  if (b.rain > 0) {
    b.rain -= dt;
    for (let i = 0; i < 3 && parts.length < 420; i++) {
      const x = rnd(land.x0, land.x1), y = rnd(land.y0, land.y1);
      parts.push({ x, y, z: 240, vx: -14, vy: 0, vz: -420, t: 0, l: .56, c: '#b9d6e8', g: 0, rain: true });
    }
    if (b.rain <= 0) {
      b.rain = 0; rainbowT = 26; G.stats.rainbows++;
      if (typeof AU !== 'undefined') AU.rain(false);
      sfx('rainbow'); news('rain', false); news('rainbow', true, 'rainEnd');
    }
  } else if (lv >= 4 && (ev.rain -= dt) <= 0) {
    ev.rain = rnd(240, 420); b.rain = 28; G.stats.rains++;
    if (typeof AU !== 'undefined') AU.rain(true);
    news('rain', true, 'rain');
  }
  if (rainbowT > 0 && (rainbowT -= dt) <= 0) news('rainbow', false);
  if (lv >= 2 && (ev.mote -= dt) <= 0) {
    ev.mote = rnd(70, 130);
    const w = land.x1 - land.x0 + 160;
    addCritter({ type: 'mote', x: land.x0 - 80, y: rnd(land.y0 * .5, land.y1 * .7), z: 60, vx: w / 18, t: 0, life: 18 });
    news('mote', true);
  }
  if (lv >= 6 && (ev.wasp -= dt) <= 0 && G.bees.length) {
    ev.wasp = rnd(200, 360);
    const [x, y, z] = hivePt('roof'), c = addCritter({ type: 'wasp', st: 'in', x: land.x0 - 260, y: y - 120, z: 220, dir: 1, t: 0 });
    course(c, x + 26, y + 4, z * .55); c.hump = 0;
    G.buff.wasp = 9; sfx('wasp'); news('wasp', true, 'wasp');
  }
  if (G.night && lv >= 10 && (ev.star -= dt) <= 0) { ev.star = rnd(35, 80); stars.push({ u: 0, x: rnd(.1, .6), y: rnd(.04, .22), a: rnd(.25, .5) }); }
  for (let i = stars.length - 1; i >= 0; i--) if ((stars[i].u += dt / 1.8) >= 1) stars.splice(i, 1);
  for (const k of ['cap', 'landToast', 'sprinkle', 'crowd']) if (ev[k] > 0) ev[k] -= dt;
}
function updateDay(dt) {
  if (!G.set.cycle) { G.day = .2; G.night = false; return; }
  G.day = (G.day + dt / CFG.DAYLEN) % 1;
  const n = daylight() < .3;
  if (n !== G.night) {
    G.night = n;
    if (n) G.stats.nights++;
    sfx(n ? 'night' : 'day'); news('night', n, n ? 'night' : 'day', { name: G.queen });
  }
}
/** 1 = full day … 0 = deep night */
function daylight() { const d = G.day; return d < .62 ? 1 : d < .72 ? 1 - (d - .62) / .1 : d < .92 ? 0 : (d - .92) / .08; }

const HINTS = [[10, 'Tap a flower to tickle out extra pollen', '👆'], [40, 'Tap a seedling to water it — it grows faster', '💧'], [65, 'Tap a marked flower again to open its card', '🌼'],
  [90, 'Honey buys bees and upgrades — open the Hive', '🍯'], [150, 'Tap any bee to meet her', '🐝'], [240, 'Drag to look around, pinch or scroll to zoom', '🔍']];

/* ── one simulation step ── */
function update(dt) {
  simT += dt;
  updateDay(dt); updateEvents(dt);
  const grow = (1 + .15 * G.up.soil) * (G.buff.rain > 0 ? 3 : 1), wet = 1 + .2 * G.up.pond, refill = dt * (1 + .12 * G.up.bloom) * (G.buff.rain > 0 ? 1.5 : 1);
  for (let i = G.plants.length - 1; i >= 0; i--) {
    const p = G.plants[i], s = SP[p.sp];
    if (p.g < 1) { p.g = Math.min(1, p.g + dt / s.grow * grow * (p.wet ? wet : 1)); grown(p); if (p.g >= 1) matured(p); }
    else if (p.nectar < s.cap) p.nectar = Math.min(s.cap, p.nectar + refill / s.regen);
    if (p.tk > 0) p.tk -= dt;
    if (p.wig > 0) p.wig -= dt;
  }
  for (const b of G.bees) updateBee(b, dt);
  for (let i = critters.length - 1; i >= 0; i--) updateCritter(critters[i], dt);
  for (let i = seeds.length - 1; i >= 0; i--) {
    const s = seeds[i]; s.u += dt / s.T;
    const u = Math.min(1, s.u);
    s.x = lerp(s.fx, s.tx, u); s.y = lerp(s.fy, s.ty, u); s.z = s.fz * (1 - u) + Math.sin(Math.PI * u) * 60;
    if (s.u >= 1) {
      seeds.splice(i, 1);
      const v = s.over;
      if (v && !v.dead) { const [x, y, z] = perch(v), n = tallOf(v.sp) > 100 ? 14 : 6; puff(x, y, z, n, '#f6e7b8', 46, .9, 70); puff(x, y, z * .5, n >> 1, ART.flora[v.sp].stem[1], 30, .7, 90); removePlant(v); }      // the old bloom scatters its petals
      sprout(s.sp, s.tx, s.ty, s.gold);
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt;
    if (p.t >= p.l || p.z < 0) { if (p.rain && Math.random() < .5) puff(p.x, p.y, 1, 1, '#d8ecf5', 8, .25, 40); parts[i] = parts[parts.length - 1]; parts.pop(); }
  }
  for (let i = land.grow.length - 1; i >= 0; i--) {      // new ground swells in under a sprout, in 12 visible steps
    const s = land.grow[i]; s.acc = (s.acc || 0) + dt;
    if (s.acc < .25) continue;
    const d = Math.min(s.b - s.w, s.b / 12); s.acc = 0; s.w += d;
    if (land.onChange) land.onChange(s, d);
    if (s.w >= s.b - 1e-6) { s.w = s.b; land.grow.splice(i, 1); land.dirty = true; }
  }
  for (let i = 0; i < 24 && decor.length; i++) decorOk(decor[decorI = (decorI + 1) % decor.length]);
  if (Math.random() < dt * 2.5 && parts.length < 400) {         // a glint on the water now and then
    const b = pond.box, x = rnd(b[0], b[2]), y = rnd(b[1], b[3]);
    if (pondAt(x, y) > .4) parts.push({ x, y, z: .5, vx: 0, vy: 0, vz: 0, t: 0, l: .45, c: '#eef6f4', g: 0 });
  }

  if (hivePop >= 1 && (ev.pop += dt) > .7) { const [x, y, z] = hivePt('roof'); floatText(x, y, z + 6, '+' + fmt(hivePop), '#ffd75a'); hivePop = 0; ev.pop = 0; }
  if ((ev.hud += dt) >= .25) { ev.hud = 0; BUS.emit('hud'); }
  if ((ev.sec += dt) >= 1) { ev.sec -= 1; second(); }
}
function second() {
  const s = G.stats;
  s.honeyHeld = G.honey; s.plantsNow = G.plants.length; s.beesNow = G.bees.length; s.hiveTier = G.up.super; s.playMins += 1 / 60;
  if (land.dirty && !land.grow.length) { land.dirty = false; s.landArea = Math.round(landArea()); }
  if (++ev.five >= 5) {       // smoothed income, also used for offline earnings
    ev.five = 0;
    G.rate = G.rate * .7 + rateAcc / 5 * .3; G.xpRate = G.xpRate * .7 + xpAcc / 5 * .3; rateAcc = xpAcc = 0;
    spawnWildlife();
  }
  if (G.set.hints && ev.hint < HINTS.length && s.playMins * 60 >= HINTS[ev.hint][0]) { const h = HINTS[ev.hint++]; if (s.sessions < 2) toast(h[1], h[2], 'info'); }
  checkAch();
  BUS.emit('tick');
}

/* ── building the world ── */
function buildWorld() {     // (re)create every runtime structure from G
  landHash.clear(); plantHash.clear(); for (const k in spCount) delete spCount[k];
  ents.length = decor.length = seeds.length = parts.length = critters.length = stars.length = land.grow.length = 0;
  land.x0 = land.y0 = 1e9; land.x1 = land.y1 = -1e9; land.dirty = true; rainbowT = 0;
  rateAcc = xpAcc = hivePop = 0; ev.capLv = 0;
  [ev.mote, ev.rain, ev.wasp] = G.ev0 || [50, 260, 230]; delete G.ev0;      // a loaded garden picks its event clocks up where it left them
  ev.hint = HINTS.filter((h) => G.stats.playMins * 60 >= h[0]).length;      // …and does not hear the first-visit hints again
  G.night = G.set.cycle && daylight() < .3;        // not saved: without this every load after dusk would count as a new nightfall
  setPond();
  G.land.forEach((s, i) => { hashLand(s); decorate(s, i + 1); });
  hiveEnt = { k: 3, x: CFG.HIVE[0], y: CFG.HIVE[1] }; ents.push(hiveEnt);
  for (const p of G.plants) initPlant(p);
  for (const b of G.bees) initBee(b);
  for (const d of decor) decorOk(d);
  spawnWildlife();
}
function newGarden(founders = []) {     // the opening diorama, laid out from the reference video
  G.land = [];
  for (const [x, y, r, w] of [[0, 0, 186, 5], [-122, 24, 114, 3], [128, -6, 124, 3], [42, 98, 114, 3], [-36, -68, 108, 3], [120, 90, 88, 2.5], [-84, 104, 82, 2.5]])
    G.land.push({ x, y, r, b: w, w });
  G.plants = []; G.bees = [];
  buildWorld();
  for (const [x, y, h] of [[15, 36, 110], [99, 8, 132], [-60, -48, 136], [-2, -68, 161], [58, -36, 142]]) addPlant('sunflower', x, y, 1, false, h);
  for (const [x, y] of [[-140, -6], [-81, 76], [-38, 74], [34, 146], [149, 30]]) addPlant('clover', x, y, 1);
  for (const p of G.plants) { if (!G.seen[p.sp]) G.stats.speciesFound++; G.seen[p.sp] = (G.seen[p.sp] || 0) + 1; }
  for (let i = 0; i < 6; i++) if (founders[i]) { G.bees.push(founders[i]); initBee(founders[i]); } else newBee(true);
  G.stats.maxBeeLvl = Math.max(1, ...G.bees.map((b) => b.lvl));
}
/** fast-forward the simulation without drawing (tests, balance runs) */
function simulate(secs, step = .05) { for (let t = 0; t < secs; t += step) update(step); }
