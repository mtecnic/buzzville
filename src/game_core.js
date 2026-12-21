/* Buzzville · engine core — tunables, helpers, event bus, state, save/load */
const CFG = {
  KY: .5,                       // ground foreshortening (screen y per world y)
  SAVE: 'buzzville-save-v1',
  MAXLV: 40, MAXPLANTS: 500, MAXBEES: 90,
  DAYLEN: 420,                  // seconds per day/night cycle
  T0: .12, T1: .32, T2: 1.1, T3: 2.2,   // land-field thresholds: shore · solid grass · grass→soil · soil
  HIVE: [-137, -44], POND: [43, 92],
  BEE: { speed: 62, sip: 2, rest: 1.1 },
  // species: lv unlock · grow secs · cap nectar held · val honey per nectar · regen secs per nectar ·
  //          land radius of the ground it claims · gap spacing · cost of a hand-planted seed ·
  //          sow chance a pollination seeds (default 1) · share of the meadow it aims for relative to the others (default 1)
  SP: {
    sunflower:  { lv: 1,  grow: 36, cap: 3, val: 1,   regen: 15, land: 74, gap: 56, cost: 20, share: .6 },
    clover:     { lv: 1,  grow: 12, cap: 1, val: .5,  regen: 9,  land: 36, gap: 14, cost: 6, sow: .4 },
    daisy:      { lv: 3,  grow: 20, cap: 2, val: 1.4, regen: 12, land: 44, gap: 20, cost: 30 },
    poppy:      { lv: 5,  grow: 24, cap: 2, val: 1.9, regen: 12, land: 46, gap: 22, cost: 55 },
    lavender:   { lv: 7,  grow: 30, cap: 4, val: 2.4, regen: 11, land: 52, gap: 34, cost: 90 },
    tulip:      { lv: 9,  grow: 26, cap: 2, val: 3.4, regen: 13, land: 42, gap: 18, cost: 140 },
    coneflower: { lv: 11, grow: 32, cap: 3, val: 4.2, regen: 13, land: 50, gap: 26, cost: 210 },
    bluebell:   { lv: 13, grow: 28, cap: 3, val: 5.5, regen: 12, land: 44, gap: 24, cost: 320 },
    foxglove:   { lv: 16, grow: 40, cap: 5, val: 7,   regen: 12, land: 50, gap: 28, cost: 500 },
    dahlia:     { lv: 19, grow: 42, cap: 3, val: 10,  regen: 14, land: 56, gap: 32, cost: 800 },
    rose:       { lv: 22, grow: 50, cap: 5, val: 13,  regen: 13, land: 60, gap: 44, cost: 1300, share: .7 },
    moonflower: { lv: 25, grow: 46, cap: 3, val: 20,  regen: 14, land: 52, gap: 28, cost: 2200, share: .6 },
    honeybloom: { lv: 30, grow: 70, cap: 4, val: 40,  regen: 16, land: 62, gap: 36, cost: 6000, share: .35 },
  },
  // upgrades: lv unlock · max level · cost = base × mul^level · fx(level) → effect label
  UP: {
    wings:   { lv: 2,  max: 12, base: 25,  mul: 1.9,  fx: l => `+${l * 7}% speed` },
    super:   { lv: 3,  max: 6,  base: 90,  mul: 4.2,  fx: l => `+${l * 10} bees` },
    baskets: { lv: 4,  max: 8,  base: 70,  mul: 2.8,  fx: l => `${1 + l} nectar per trip` },
    soil:    { lv: 4,  max: 10, base: 50,  mul: 2.1,  fx: l => `+${l * 15}% growth, +${(l * 1.2).toFixed(l % 5 ? 1 : 0)}% room` },
    nectar:  { lv: 5,  max: 20, base: 45,  mul: 1.75, fx: l => `+${l * 15}% honey` },
    larder:  { lv: 5,  max: 5,  base: 150, mul: 3.5,  fx: l => `${2 + l * 2} h offline` },
    bloom:   { lv: 6,  max: 10, base: 80,  mul: 2.1,  fx: l => `+${l * 12}% refill` },
    guard:   { lv: 6,  max: 3,  base: 240, mul: 5,    fx: l => (l ? `guards react in ${[0, 5, 2.5, 0][l]} s` : 'no patrol') },
    pond:    { lv: 7,  max: 4,  base: 320, mul: 6,    fx: l => `+${l * 20}% growth near water, +${l * 3}% room` },
    jelly:   { lv: 8,  max: 10, base: 220, mul: 2.4,  fx: l => `+${l * 10}% XP` },
    seeds:   { lv: 9,  max: 10, base: 180, mul: 2.3,  fx: l => `-${l * 5}% visits per seed` },
    luck:    { lv: 12, max: 5,  base: 600, mul: 4,    fx: l => `×${(1.5 ** l).toFixed(1)} golden odds` },
  },
  FEATS: { 2: 'Golden pollen motes drift by — tap one for a Honey Rush', 4: 'Rain showers make everything grow faster',
    6: 'Wasps will raid the hive — tap them to shoo', 10: 'Shooting stars cross the night sky — tap to wish',
    15: 'The Queen can found a New Colony (Hive panel)' },
  ACH_HONEY: [10, 60, 400, 3000, 25000], ACH_XP: [10, 40, 150, 600, 2500],
};
const SPIDS = Object.keys(CFG.SP), UPIDS = Object.keys(CFG.UP);

const rnd = (a, b) => a + Math.random() * (b - a), irnd = (n) => (Math.random() * n) | 0, pick = (a) => a[irnd(a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
/** 1234 → "1.23k" */
function fmt(n) {
  if (n < 1000) return String(Math.floor(n));
  const u = ['k', 'M', 'B', 'T', 'Q'], e = Math.min(u.length, Math.floor(Math.log10(n) / 3)), v = n / 10 ** (e * 3);
  return (v < 10 ? Math.floor(v * 100 + 1e-9) / 100 : v < 100 ? Math.floor(v * 10 + 1e-9) / 10 : Math.floor(v + 1e-9)).toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + u[e - 1];     // floors, so 9,999 reads 9.99k and never 10.00k (the epsilon keeps 2,300 at 2.30k)
}

const BUS = (() => {
  const m = {};
  return { on(n, f) { (m[n] = m[n] || []).push(f); }, emit(n, d) { const l = m[n]; if (l) for (const f of l) f(d); } };
})();

/* The one live state object. Never reassigned (the UI holds on to it) — only refilled. */
const G = {};
const STATS = ['honeyTotal', 'honeyHeld', 'trips', 'nectar', 'plantsGrown', 'plantsNow', 'beesNow', 'beesHatched', 'speciesFound',
  'goldenFound', 'tickles', 'waters', 'rushes', 'waspsShooed', 'waspsRobbed', 'butterflies', 'rains', 'rainbows', 'nights', 'pondTaps',
  'frogTaps', 'renames', 'peps', 'upgrades', 'hiveTier', 'level', 'playMins', 'landArea', 'seedsFlown', 'maxBeeLvl', 'prestiges',
  'offlineMins', 'stars', 'composted', 'planted', 'sessions', ...SPIDS.map((s) => 'grown_' + s)];

function freshState() {
  const s = {
    v: 1, honey: 0, honeyTotal: 0, xp: 0, level: 1, combs: 0, queen: pick(DATA.queenNames),
    bees: [], plants: [], land: [], up: {}, stats: {}, ach: {}, paid: {}, seen: {},        // ach: trophy id → when it was won · paid: → [honey, xp] it paid
    set: { sfx: .8, music: .5, cycle: true, px: 0, motion: true, hints: true },
    buff: { rush: 0, rain: 0, wasp: 0 }, day: .06, night: false, nid: 1, t: Date.now(), rate: 0, xpRate: 0,
  };
  for (const u of UPIDS) s.up[u] = 0;
  for (const k of STATS) s.stats[k] = 0;
  s.stats.level = 1;        // the highest level ever reached, across colonies
  return s;
}
function setState(s) { for (const k in G) delete G[k]; Object.assign(G, s); }

/* ── save / load ── compact arrays for the big lists; runtime-only fields are rebuilt by World.build() */
const r2 = (n) => Math.round(n * 100) / 100;
function pack() {
  G.t = Date.now();
  const o = {};
  for (const k of ['v', 'honey', 'honeyTotal', 'xp', 'level', 'combs', 'queen', 'up', 'stats', 'ach', 'paid', 'seen', 'set', 'day', 'nid', 't', 'rate', 'xpRate']) o[k] = G[k];
  o.ev = [ev.mote, ev.rain, ev.wasp].map(Math.round);       // time left until the next mote, shower and wasp, so short visits get their weather too
  o.land = G.land.map((l) => [Math.round(l.x), Math.round(l.y), l.r, l.b]);
  o.plants = G.plants.map((p) => [SPIDS.indexOf(p.sp), Math.round(p.x), Math.round(p.y), r2(p.g), Math.round(p.h), p.v, p.gold ? 1 : 0, p.pol, r2(p.nectar), p.id]);
  o.bees = G.bees.map((b) => [b.id, b.name, b.role, b.lvl, Math.round(b.xp), b.trips, Math.round(b.honey), b.pol, Math.round(b.dist), b.born, b.quirk, b.fav, b.gold ? 1 : 0]);
  return o;
}
/** state from a saved object. Every value is coerced and clamped on the way in: a damaged or doctored save may lose detail, but never yields a state the game cannot run. Throws if there is no garden in it */
function unpack(o) {
  const s = freshState(), n = (v, d, lo, hi) => (Number.isFinite(+v) && v !== null && v !== '' ? clamp(+v, lo, hi) : d), int = (v, d, lo, hi) => Math.round(n(v, d, lo, hi));
  const str = (v, d, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d), fin = (a, at) => Array.isArray(a) && a.every((v, i) => i > 3 || Number.isFinite(v)) && Math.abs(a[at]) <= 2e4 && Math.abs(a[at + 1]) <= 2e4;      // rows whose first numbers are finite and whose x,y (at index at) lie on a plausible island
  for (const k of ['honey', 'honeyTotal', 'xp', 'rate', 'xpRate']) s[k] = n(o[k], 0, 0, 1e300);
  s.level = int(o.level, 1, 1, CFG.MAXLV); s.combs = int(o.combs, 0, 0, 1e6); s.queen = str(o.queen, s.queen, 40);
  s.day = n(o.day, s.day, 0, .9999); s.t = n(o.t, Date.now(), 0, 1e15);
  if (Array.isArray(o.ev)) s.ev0 = [n(o.ev[0], 50, 5, 130), n(o.ev[1], 260, 5, 420), n(o.ev[2], 230, 5, 360)];
  for (const u of UPIDS) s.up[u] = int(o.up && o.up[u], 0, 0, CFG.UP[u].max);
  for (const k in o.stats || {}) if (Number.isFinite(o.stats[k])) s.stats[k] = Math.max(0, o.stats[k]);
  for (const k in o.ach || {}) if (o.ach[k]) s.ach[k] = n(o.ach[k], 1, 1, 1e15);
  for (const k in o.paid || {}) if (Array.isArray(o.paid[k])) s.paid[k] = [Math.round(n(o.paid[k][0], 0, 0, 1e300)), Math.round(n(o.paid[k][1], 0, 0, 1e300))];
  for (const k in o.seen || {}) if (o.seen[k] > 0) s.seen[k] = n(o.seen[k], 1, 1, 1e15);
  const t = o.set || {};
  for (const k of ['sfx', 'music']) s.set[k] = n(t[k], s.set[k], 0, 1);
  for (const k of ['cycle', 'motion', 'hints']) if (typeof t[k] === 'boolean') s.set[k] = t[k];
  s.set.px = int(t.px, 0, 0, 2);
  s.land = (o.land || []).filter((a) => fin(a, 0) && a[2] > 0 && a[2] <= 400).slice(0, 4000).map(([x, y, r, b]) => ({ x, y, r, b: n(b, 1, .1, 50), w: n(b, 1, .1, 50) }));
  s.plants = (o.plants || []).filter((a) => fin(a, 1) && SPIDS[a[0]]).slice(0, CFG.MAXPLANTS).map(([si, x, y, g, h, v, gold, pol, nectar, id]) =>
    ({ id: int(id, 0, 0, 1e15), sp: SPIDS[si], x, y, g: n(g, 1, 0, 1), h: n(h, 0, 0, 400), v: int(v, 0, 0, 2), gold: !!gold, pol: int(pol, 0, 0, 1e6), nectar: n(nectar, 0, 0, SP[SPIDS[si]].cap) }));
  s.bees = (o.bees || []).filter(Array.isArray).slice(0, CFG.MAXBEES).map(([id, name, role, lvl, xp, trips, honey, pol, dist, born, quirk, fav, gold]) =>
    ({ id: int(id, 0, 0, 1e15), name: str(name, 'Bee', 16), role: ['forager', 'scout', 'gardener', 'guard'].includes(role) ? role : 'forager', lvl: int(lvl, 1, 1, DATA.beeRanks.length), xp: n(xp, 0, 0, 1e300),
      trips: int(trips, 0, 0, 1e15), honey: n(honey, 0, 0, 1e300), pol: int(pol, 0, 0, 1e15), dist: n(dist, 0, 0, 1e300), born: n(born, Date.now(), 0, 1e15), quirk: str(quirk, DATA.quirks[0], 200), fav: SP[fav] ? fav : 'sunflower', gold: !!gold }));
  if (!s.land.length || !s.bees.length) throw new Error('no garden in this save');
  const ids = new Set();      // ids must be unique and below nid: selection, cards and bee targets go by them
  s.nid = int(o.nid, 1, 1, 1e15);
  for (const e of [...s.plants, ...s.bees]) { if (!e.id || ids.has(e.id)) e.id = s.nid++; ids.add(e.id); s.nid = Math.max(s.nid, e.id + 1); }
  setState(s);
}
function save() {
  try { localStorage.setItem(CFG.SAVE, JSON.stringify(pack())); } catch (e) { /* storage may be unavailable; the game still runs */ }
}
function loadSaved() {
  let raw = null;
  try { raw = localStorage.getItem(CFG.SAVE); const o = JSON.parse(raw); if (o && o.v === 1 && o.plants) return o; } catch (e) { /* unreadable, or no storage */ }
  shelve(raw);
  return null;
}
/** a save that cannot be used is set aside before the next autosave writes over it */
function shelve(raw) { if (raw) try { localStorage.setItem(CFG.SAVE + '-unread', typeof raw === 'string' ? raw : JSON.stringify(raw)); } catch (e) { /* no storage */ } }
