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
    soil:    { lv: 4,  max: 10, base: 50,  mul: 2.1,  fx: l => `+${l * 15}% growth` },
    nectar:  { lv: 5,  max: 20, base: 45,  mul: 1.75, fx: l => `+${l * 15}% honey` },
    larder:  { lv: 5,  max: 5,  base: 150, mul: 3.5,  fx: l => `${2 + l * 2} h offline` },
    bloom:   { lv: 6,  max: 10, base: 80,  mul: 2.1,  fx: l => `+${l * 12}% refill` },
    guard:   { lv: 6,  max: 3,  base: 240, mul: 5,    fx: l => (l ? `guards react in ${[0, 5, 2.5, 0][l]} s` : 'no patrol') },
    pond:    { lv: 7,  max: 4,  base: 320, mul: 6,    fx: l => `+${l * 20}% growth near water` },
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
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v))) + u[e - 1];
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
    bees: [], plants: [], land: [], up: {}, stats: {}, ach: {}, seen: {},
    set: { sfx: .8, music: .5, cycle: true, px: 0, motion: true, hints: true },
    buff: { rush: 0, rain: 0, wasp: 0 }, day: .06, night: false, nid: 1, t: Date.now(), rate: 0, xpRate: 0,
  };
  for (const u of UPIDS) s.up[u] = 0;
  for (const k of STATS) s.stats[k] = 0;
  return s;
}
function setState(s) { for (const k in G) delete G[k]; Object.assign(G, s); }

/* ── save / load ── compact arrays for the big lists; runtime-only fields are rebuilt by World.build() */
const r2 = (n) => Math.round(n * 100) / 100;
function pack() {
  G.t = Date.now();
  const o = {};
  for (const k of ['v', 'honey', 'honeyTotal', 'xp', 'level', 'combs', 'queen', 'up', 'stats', 'ach', 'seen', 'set', 'day', 'nid', 't', 'rate', 'xpRate']) o[k] = G[k];
  o.land = G.land.map((l) => [Math.round(l.x), Math.round(l.y), l.r, l.b]);
  o.plants = G.plants.map((p) => [SPIDS.indexOf(p.sp), Math.round(p.x), Math.round(p.y), r2(p.g), Math.round(p.h), p.v, p.gold ? 1 : 0, p.pol, r2(p.nectar), p.id]);
  o.bees = G.bees.map((b) => [b.id, b.name, b.role, b.lvl, Math.round(b.xp), b.trips, Math.round(b.honey), b.pol, Math.round(b.dist), b.born, b.quirk, b.fav, b.gold ? 1 : 0]);
  return o;
}
function unpack(o) {
  const s = freshState();
  for (const k of ['honey', 'honeyTotal', 'xp', 'level', 'combs', 'queen', 'day', 'nid', 't', 'rate', 'xpRate']) if (o[k] !== undefined) s[k] = o[k];
  for (const k of ['up', 'stats', 'ach', 'seen', 'set']) Object.assign(s[k], o[k]);
  s.land = (o.land || []).map(([x, y, r, b]) => ({ x, y, r, b: b || 1, w: b || 1 }));
  s.plants = (o.plants || []).filter((a) => SPIDS[a[0]]).map(([si, x, y, g, h, v, gold, pol, nectar, id]) => ({ id, sp: SPIDS[si], x, y, g, h, v, gold: !!gold, pol, nectar }));
  s.bees = (o.bees || []).map(([id, name, role, lvl, xp, trips, honey, pol, dist, born, quirk, fav, gold]) => ({ id, name, role, lvl, xp, trips, honey, pol, dist, born, quirk, fav, gold: !!gold }));
  setState(s);
}
function save() {
  try { localStorage.setItem(CFG.SAVE, JSON.stringify(pack())); } catch (e) { /* storage may be unavailable; the game still runs */ }
}
function loadSaved() {
  try { const o = JSON.parse(localStorage.getItem(CFG.SAVE)); return o && o.v === 1 && o.plants ? o : null; } catch (e) { return null; }
}
