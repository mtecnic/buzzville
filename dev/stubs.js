/* dev only: stand-ins for modules that have not landed yet (never shipped) */
if (typeof DATA === 'undefined') globalThis.DATA = (() => {
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const T = ['hatch', 'rain', 'rainEnd', 'rush', 'wasp', 'shoo', 'rob', 'night', 'day', 'golden', 'land', 'offline', 'prestige', 'cap'];
  const sp = ['sunflower', 'clover', 'daisy', 'poppy', 'lavender', 'tulip', 'coneflower', 'bluebell', 'foxglove', 'dahlia', 'rose', 'moonflower', 'honeybloom'];
  const up = ['wings', 'baskets', 'nectar', 'soil', 'bloom', 'seeds', 'super', 'jelly', 'pond', 'guard', 'larder', 'luck'];
  return {
    beeNames: many(220, (i) => 'Bee ' + i), queenNames: many(24, (i) => 'Queen ' + i), quirks: many(90, (i) => 'Quirk ' + i), thoughts: many(60, (i) => 'Thinking about {fav} ' + i),
    roles: { forager: { name: 'Forager', blurb: '' }, scout: { name: 'Scout', blurb: '' }, gardener: { name: 'Gardener', blurb: '' }, guard: { name: 'Guard', blurb: '' } },
    beeRanks: many(10, (i) => 'Rank ' + (i + 1)), levelTitles: many(40, (i) => 'Title ' + (i + 1)),
    species: Object.fromEntries(sp.map((s) => [s, { name: s[0].toUpperCase() + s.slice(1), blurb: s }])),
    upgrades: Object.fromEntries(up.map((s) => [s, { name: s, blurb: s }])),
    achievements: [{ id: 'a1', name: 'First honey', desc: 'Deliver 10 honey', icon: '🍯', stat: 'honeyTotal', goal: 10, tier: 1 }],
    tips: ['tip'], toasts: Object.fromEntries(T.map((t) => [t, [t + ' {name} {n}']])),
  };
})();
if (!ART.hive) {
  const box = (w, h, c) => (Z) => { const b = PX.buf(w * Z, h * Z); PX.rect(b, 0, 0, w * Z, h * Z, c); return PX.spr(b, w * Z / 2, h * Z); };
  const mid = (w, h, c) => (Z) => { const b = PX.buf(w * Z + 1, h * Z + 1); PX.ell(b, w * Z / 2, h * Z / 2, w * Z / 2, h * Z / 2, c); return PX.spr(b, w * Z / 2, h * Z / 2); };
  Object.assign(ART, {
    hive: (Z, t) => box(68, 98 + t * 20, PAL.hivePanel)(Z), hiveInfo: (t) => ({ w: 68, h: 98 + t * 20, door: [0, 26], board: [0, 22], roof: [0, 98 + t * 20] }),
    bee: (Z, k, p) => mid(11, 7 + (p & 1), k === 5 ? '#ffe27a' : PAL.beeY)(Z), butterfly: (Z, c, p) => mid(16 - p * 4, 12, PAL.white)(Z), wasp: (Z) => mid(14, 6, '#d9a400')(Z),
    frog: (Z) => box(12, 9, '#5a9a3a')(Z), ladybug: (Z) => mid(5, 4, '#d33')(Z), lily: (Z) => mid(14, 7, '#4f8a3c')(Z), pebble: (Z) => box(7, 4, '#999')(Z), cloud: (Z) => mid(120, 46, '#dfe6ea')(Z),
  });
}
for (const s of ['sunflower', 'clover', 'daisy', 'poppy', 'lavender', 'tulip', 'coneflower', 'bluebell', 'foxglove', 'dahlia', 'rose', 'moonflower', 'honeybloom']) if (!ART.flora[s]) {
  ART.flora[s] = { h: [40, 60], stemW: 3, stem: [PAL.stemLt, PAL.stem, PAL.stemDk], headR: 14, landR: 6, landY: 0, leaves: 1,
    head: (Z, b) => { const r = (4 + 10 * b) * Z, q = PX.buf(r * 2 + 2, r * 2 + 2); PX.ell(q, r + 1, r + 1, r, r, '#d070c0'); return PX.spr(q, r + 1, r + 1); },
    leaf: (Z, side) => { const q = PX.buf(12 * Z, 8 * Z); PX.ell(q, 6 * Z, 4 * Z, 6 * Z, 3 * Z, PAL.leaf); return PX.spr(q, side > 0 ? 0 : 12 * Z, 4 * Z); } };
}
if (!ART.sprout) Object.assign(ART, { sprout: (Z, f) => { const q = PX.buf(6 * Z, (3 + f * 2) * Z); PX.rect(q, 0, 0, 6 * Z, 9 * Z, PAL.leafLt); return PX.spr(q, 3 * Z, (3 + f * 2) * Z); },
  tuft: (Z) => { const q = PX.buf(6 * Z, 14 * Z); PX.rect(q, 2 * Z, 0, 2 * Z, 14 * Z, PAL.tuft); return PX.spr(q, 3 * Z, 14 * Z); }, seed: (Z) => { const q = PX.buf(4 * Z, 4 * Z); PX.rect(q, 0, 0, 4 * Z, 4 * Z, '#fff'); return PX.spr(q, 2 * Z, 2 * Z); } });
