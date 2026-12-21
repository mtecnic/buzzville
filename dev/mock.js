/* Buzzville · DEV-ONLY stand-in for the engine (G, Q, ACT, BUS) so the interface can be built and tested alone.
   Never shipped. dev/build_ui_preview.mjs inlines it where game.js would sit.
   URL flags: ?first → brand-new game (title card) · ?still → nothing changes over time (deterministic screenshots). */
const MOCK = (() => {
  const flags = new URLSearchParams(location.search);
  const r = PX.rng(11), irnd = (n) => (r() * n) | 0, pick = (a) => a[irnd(a.length)];
  const SP = {    // name · unlock level · seed cost · blurb · [petal, centre] · icon shape
    sunflower:  ['Sunflower', 1, 20, 'Turns its face to follow the sun, like a very slow tennis fan.', ['#ecb72d', '#482313'], 'disc'],
    clover:     ['Clover', 1, 6, 'Small, pink and everywhere. Fixes nitrogen for its neighbours, free of charge.', ['#f3c3b8', '#d99a94'], 'globe'],
    daisy:      ['Daisy', 3, 30, 'Opens at dawn and shuts at dusk: the original "day\'s eye".', ['#fbf8e2', '#ecb72d'], 'disc'],
    poppy:      ['Poppy', 5, 55, 'Paper petals, no nectar at all, pollen by the bucket.', ['#d9442e', '#1b1a12'], 'disc'],
    lavender:   ['Lavender', 7, 90, 'Bees rate it five stars. So do moths, but they review at night.', ['#8f6fc0', '#6f9c48'], 'spike'],
    tulip:      ['Tulip', 9, 140, 'Once cost more than a house. Now costs 140 honey. Progress!', ['#e0604c', '#f6dd88'], 'cup'],
    coneflower: ['Coneflower', 11, 210, 'Petals droop on purpose. It is not sad, it is aerodynamic.', ['#d86a9c', '#b16f26'], 'disc'],
    bluebell:   ['Bluebell', 13, 320, 'Rings only for bees. Humans hear nothing, which seems fair.', ['#6f7fd0', '#3b7038'], 'spike'],
    foxglove:   ['Foxglove', 16, 500, 'Speckled landing strips guide bumblebees straight to the bar.', ['#e58fb4', '#3b7038'], 'spike'],
    dahlia:     ['Dahlia', 19, 800, 'A pompon with opinions. Related to the sunflower, denies it.', ['#e8605a', '#b02a6a'], 'disc'],
    rose:       ['Rose', 22, 1300, 'Thorns outside, perfume inside. Wild roses have exactly five petals.', ['#c8323c', '#29401d'], 'globe'],
    moonflower: ['Moonflower', 25, 2200, 'Blooms after dark and is gone by breakfast.', ['#dfeaff', '#7fa9c4'], 'disc'],
    honeybloom: ['Honeybloom', 30, 6000, 'A legend among flowers. Drips honey if you look at it kindly.', ['#f6b91f', '#b86a06'], 'disc'],
  };
  const UP = {    // name · blurb · unlock · max · base cost · cost growth · effect label
    wings:   ['Swift Wings', 'Tiny go-faster stripes. Bees fly quicker.', 2, 12, 25, 1.6, (l) => `+${l * 7}% speed`],
    super:   ['Honey Super', 'Another box on the stack. Room for ten more bees.', 3, 6, 90, 3.1, (l) => `+${l * 10} bees`],
    baskets: ['Pollen Baskets', 'Bigger leg-pockets. More nectar per trip.', 4, 8, 70, 2.3, (l) => `${1 + l} nectar per trip`],
    soil:    ['Rich Soil', 'Worm-approved compost. Plants grow faster.', 4, 10, 50, 1.8, (l) => `+${l * 15}% growth`],
    nectar:  ['Sweeter Nectar', 'Every drop makes more honey.', 5, 20, 45, 1.65, (l) => `+${l * 15}% honey`],
    larder:  ['Winter Larder', 'The hive keeps working while you are away.', 5, 5, 150, 2.6, (l) => `${2 + l * 2} h offline`],
    bloom:   ['Second Bloom', 'Flowers refill their nectar sooner.', 6, 10, 80, 1.8, (l) => `+${l * 12}% refill`],
    guard:   ['Guard Post', 'Guard bees chase wasps off by themselves.', 6, 3, 240, 3.2, (l) => (l ? `guards react in ${[0, 5, 2.5, 0][l]} s` : 'no patrol')],
    pond:    ['Lily Pond', 'A bigger pond, lily pads, possibly a frog.', 7, 4, 320, 4, (l) => `+${l * 20}% growth near water`],
    jelly:   ['Royal Jelly', 'Brain food. Everything gives more XP.', 8, 10, 220, 2, (l) => `+${l * 10}% XP`],
    seeds:   ['Eager Seeds', 'Flowers throw seeds after fewer visits.', 9, 10, 180, 2.1, (l) => `-${l * 5}% visits per seed`],
    luck:    ['Lucky Clover', 'Golden flowers turn up more often.', 12, 5, 600, 2.6, (l) => `×${(1.5 ** l).toFixed(1)} golden odds`],
  };
  const NAMES = ('Bumble Bea,Sir Buzzalot,Honey Boo,Beeyoncé,Pollen Nate,Stingo Starr,Waggle,Nectarine,Buzz Lightbeer,Clover Fieldmouse,Beatrice,Zip,' +
    'Mellifera,Drone Juan,Petal Pusher,Sweet Pea,Hum Solo,Beethoven,Goldie,Nimbus,Fuzzbutt,Obee-Wan,Dandelion Dan,Wingnut,Marigold,Zigzag,Queenie Jr.,' +
    'Pip,Honeysuckle,Bizzy Lizzy,Combover,Barnabee,Daffodil,Beeatrix Potter,Ziggy,Sunny,Propolis Pete,Maple,Buzzter Keaton,Tansy,Flit,Mead,Waxwell,' +
    'Juniper,Bumblina,Sting Crosby,Poppyseed,Dewdrop,Abuzz Aldrin,Thistle,Nugget,Hexa,Rosebud,Lil Pollen,Amber,Bobbin,Fennel,Zuzu,Bea Arthur,Captain Comb,Saffron,Moth-er').split(',');
  const QUIRKS = ['Hums show tunes slightly off-key.', 'Insists the waggle dance is "jazz, actually".', 'Collects interesting pebbles.',
    'Afraid of exactly one tulip.', 'Takes the scenic route. Every time.', 'Has never once landed gracefully.', 'Keeps a diary of clouds.',
    'Thinks the pond is the ocean.', 'Says "bzz" ironically.', 'Naps inside sunflowers and calls it research.'];
  const THOUGHTS = ['I wonder if the {fav} misses me.', 'Left wing, right wing, left wing…', 'Queen {queen} waved at me. I think.',
    'Is it nap o\'clock yet?', 'This pollen goes straight to my thighs.', 'One more trip. Then one more.', 'Somebody moved my flower.'];
  const ROLES = ['forager', 'forager', 'forager', 'scout', 'gardener', 'guard'];
  const RANKS = ['Larva Graduate', 'Wing Trainee', 'Petal Hopper', 'Nectar Runner', 'Pollen Wrangler', 'Bloom Whisperer', 'Hive Hero', 'Comb Commander', 'Sky Sovereign', 'Living Legend'];
  const TITLES = ['Window-Box Dreamer', 'Seed Scatterer', 'Puddle Gardener', 'Clover Counter', 'Hedge Apprentice', 'Petal Pal', 'Bee Whisperer', 'Meadow Tender',
    'Honey Dabbler', 'Orchard Rambler', 'Bloom Wrangler', 'Nectar Baron'];
  const SPIDS = Object.keys(SP), UPIDS = Object.keys(UP), now = Date.now(), HOUR = 36e5;

  const bus = {};
  const BUS = { on(n, f) { (bus[n] = bus[n] || []).push(f); }, emit(n, d) { for (const f of bus[n] || []) f(d); } };

  const G = {
    honey: 3480, honeyTotal: 81400, xp: 610, level: 8, combs: 2, queen: 'Beatrix', bees: [], plants: [],
    up: { wings: 5, super: 2, baskets: 3, soil: 10, nectar: 7, larder: 1, bloom: 0, guard: 0, pond: 1, jelly: 2, seeds: 0, luck: 0 },
    stats: {}, ach: {}, seen: { sunflower: 61, clover: 143, daisy: 37, poppy: 12, lavender: 0 },
    set: { sfx: .8, music: .5, cycle: true, px: 0, motion: true, hints: true },
    buff: { rush: 0, rain: 0, wasp: 0 }, day: .3, night: false,
  };
  let nid = 1;
  const unlocked = () => SPIDS.filter((s) => SP[s][1] <= G.level);
  function addBee(fresh) {
    const lvl = fresh ? 1 : 1 + irnd(10), trips = fresh ? 0 : irnd(900) * lvl >> 2;
    const b = { id: nid++, name: NAMES[G.bees.length % NAMES.length], role: pick(ROLES), lvl, xp: fresh ? 0 : irnd(40 * lvl), trips, honey: trips * (2 + irnd(5)),
      pol: trips * 2 + irnd(9), dist: trips * (300 + irnd(400)), born: now - (fresh ? 0 : irnd(70 * HOUR)), quirk: pick(QUIRKS), fav: pick(unlocked()),
      st: pick(['rest', 'fly', 'fly', 'sip', 'home', 'idle']), pep: 0, gold: !fresh && r() < .05 };
    G.bees.push(b);
    return b;
  }
  for (let i = 0; i < 60; i++) addBee();
  for (let i = 0; i < 48; i++) {
    const g = r() < .25 ? Math.round(r() * 90) / 100 : 1;
    G.plants.push({ id: nid++, sp: pick(unlocked().slice(0, 4)), g, gold: r() < .08, nectar: g < 1 ? 0 : Math.round(r() * 300) / 100, pol: irnd(6), need: 6 });
  }
  Object.assign(G.stats, { honeyTotal: G.honeyTotal, honeyHeld: 5210, trips: 12840, nectar: 31770, plantsGrown: 253, plantsNow: 48, beesNow: 60, beesHatched: 64,
    speciesFound: 4, goldenFound: 3, tickles: 412, waters: 96, rushes: 7, waspsShooed: 5, waspsRobbed: 1, butterflies: 14, rains: 9, rainbows: 9, nights: 6,
    pondTaps: 23, frogTaps: 4, renames: 2, peps: 31, upgrades: 31, hiveTier: 2, level: G.level, playMins: 386, landArea: 74, seedsFlown: 301, maxBeeLvl: 10,
    prestiges: 2, offlineMins: 1310, stars: 0, composted: 6, planted: 19, sessions: 11 });
  for (const s of SPIDS) G.stats['grown_' + s] = G.seen[s] || 0;

  // achievement ladders: stat · icon · goals · names (tier follows the rung)
  const LADDERS = [
    ['honeyTotal', '🍯', [50, 500, 5e3, 5e4, 5e5, 5e6], ['First Drizzle', 'Sticky Fingers', 'Pot of Gold', 'Honey Money', 'Liquid Assets', 'Sweet Infinity'], 'Make {n} honey in total.'],
    ['trips', '🐝', [10, 200, 2e3, 2e4, 2e5], ['Maiden Flight', 'Frequent Flyer', 'Air Miles', 'Rush Hour', 'Sky Traffic Control'], 'Bees complete {n} trips.'],
    ['plantsGrown', '🌻', [5, 25, 100, 400, 1500], ['Green Thumb', 'Budding Talent', 'Flower Power', 'Bloomtown', 'Jungle Boogie'], 'Grow {n} flowers to full bloom.'],
    ['beesNow', '🏠', [8, 20, 40, 70, 90], ['Small Buzz', 'Full House', 'Standing Room Only', 'Bee Metropolis', 'Swarm Welcome'], 'Have {n} bees living in the hive.'],
    ['speciesFound', '📖', [2, 5, 9, 13], ['Curious Gardener', 'Field Notes', 'Botany Buff', 'The Full Bouquet'], 'Discover {n} flower species.'],
    ['tickles', '👆', [10, 100, 1e3, 1e4], ['Coochie Coo', 'Petal Poker', 'Tickle Monster', 'Hands-On Management'], 'Tickle flowers {n} times.'],
    ['upgrades', '🔧', [1, 10, 40, 100], ['Home Improvement', 'Handy Bee', 'Fully Loaded', 'No Expense Spared'], 'Buy {n} upgrade levels.'],
    ['level', '⭐', [3, 8, 15, 25, 40], ['Sprout', 'Getting the Hang', 'Seasoned', 'Old Hand', 'Mayor of Buzzville'], 'Reach level {n}.'],
    ['playMins', '⏳', [10, 60, 300, 1200], ['Tea Break', 'Lunch Hour', 'Lost Afternoon', 'It Is Dark Outside'], 'Tend the garden for {n} minutes.'],
    ['goldenFound', '✨', [1, 5, 25], ['Shiny!', 'Gold Rush', 'Midas Meadow'], 'Find {n} golden flowers.'],
    ['waspsShooed', '🛡️', [1, 10, 50], ['Shoo!', 'Pest Control', 'Wasp Whisperer'], 'Shoo away {n} wasps.'],
    ['rains', '🌧️', [1, 10, 40], ['Drizzle', 'Puddle Jumper', 'Singing in the Rain'], 'Sit through {n} rain showers.'],
    ['seedsFlown', '🌱', [10, 100, 1e3], ['Scatterbrain', 'Seed Bank', 'Dandelion Clock'], 'Watch {n} seeds take flight.'],
    ['landArea', '🏝️', [20, 60, 150, 400], ['Elbow Room', 'Little Island', 'Growing Concern', 'Continental Drift'], 'Grow the garden to {n} plots of land.'],
    ['nights', '🌙', [1, 10], ['Night Shift', 'Moonlighter'], 'See {n} nights fall.'],
  ];
  const HIDDEN = [['frogTaps', '🐸', 10, 'Ribbit Rapport', 'Poke the frog 10 times. It allowed it.'], ['renames', '✏️', 5, 'Identity Crisis', 'Rename bees 5 times.'],
    ['stars', '🌠', 1, 'Wish Upon a Bee', 'Tap a shooting star.'], ['pondTaps', '💦', 50, 'Splish Splash', 'Tap the pond 50 times.'],
    ['peps', '📣', 25, 'Motivational Speaker', 'Give 25 pep talks.'], ['composted', '♻️', 20, 'Circle of Life', 'Compost 20 plants.'],
    ['waspsRobbed', '😤', 3, 'Daylight Robbery', 'Get robbed by wasps 3 times.'], ['butterflies', '🦋', 30, 'Flutter By', 'Tap 30 butterflies.']];
  const ACHS = [];
  for (const [stat, icon, goals, names, desc] of LADDERS) goals.forEach((goal, i) =>
    ACHS.push({ id: stat + i, name: names[i], desc: desc.replace('{n}', goal.toLocaleString('en')), icon, stat, goal, tier: Math.min(5, i + 1 + (goals.length < 4 ? 1 : 0)) }));
  HIDDEN.forEach(([stat, icon, goal, name, desc], i) => ACHS.push({ id: 'secret' + i, name, desc, icon, stat, goal, tier: 2 + i % 3, hidden: true }));
  const ACH_HONEY = [10, 60, 400, 3000, 25000], ACH_XP = [10, 40, 150, 600, 2500];
  for (const a of ACHS) if (G.stats[a.stat] >= a.goal) G.ach[a.id] = now - irnd(60 * HOUR);

  /* ── icons: quick pixel doodles, enough to judge the layout (the engine draws the real ones from ART) ── */
  function icon(px, draw) {
    const n = Math.max(8, Math.round(px / 3)), b = PX.buf(n, n), lo = document.createElement('canvas'), c = document.createElement('canvas'), im = new ImageData(n, n);
    draw(b, n);
    lo.width = lo.height = n;
    new Uint32Array(im.data.buffer).set(b.d);
    lo.getContext('2d').putImageData(im, 0, 0);
    c.width = c.height = px; c.style.cssText = `width:${px}px;height:${px}px;image-rendering:pixelated`;      // same shape the engine returns
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false; g.drawImage(lo, 0, 0, px, px);
    return c;
  }
  const GOLD = ['#ffd95e', '#c97a12'];

  const Q = {
    xpNeed: (l) => Math.round(30 * Math.pow(l, 1.8)),
    levelTitle: (l) => TITLES[Math.min(l, TITLES.length) - 1],
    rate: () => (MOCK.still ? 342 : 300 + 60 * Math.sin(Date.now() / 4000)),
    fmt(n) {
      if (n < 1000) return String(Math.floor(n));
      const u = ['k', 'M', 'B', 'T', 'Q'], e = Math.min(u.length, Math.floor(Math.log10(n) / 3)), v = n / 10 ** (e * 3);
      return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v))) + u[e - 1];
    },
    beeCap: () => 8 + 10 * G.up.super + G.level + 30,
    plantCap: () => Math.round(16 + 9 * G.level + .35 * G.level * G.level),
    hatchCost: () => Math.round(20 * Math.pow(1.11, G.bees.length)),
    upgrades: () => UPIDS.map((id) => {
      const [name, blurb, unlock, max, base, mul, fx] = UP[id], lvl = G.up[id];
      return { id, name, blurb, lvl, max, cost: lvl >= max ? null : Math.round(base * mul ** lvl), unlock, locked: G.level < unlock, now: fx(lvl), next: lvl >= max ? null : fx(lvl + 1) };
    }),
    species: () => SPIDS.map((id) => ({ id, name: SP[id][0], blurb: SP[id][3], unlock: SP[id][1], locked: G.level < SP[id][1], seen: G.seen[id] || 0, seedCost: SP[id][2] })),
    achievements: () => ACHS.map((a) => ({ id: a.id, name: a.name, desc: a.desc, icon: a.icon, tier: a.tier, goal: a.goal, value: Math.min(a.goal, G.stats[a.stat] || 0),
      done: !!G.ach[a.id], at: G.ach[a.id] || 0, hidden: !!a.hidden && !G.ach[a.id], honey: ACH_HONEY[a.tier - 1], xp: ACH_XP[a.tier - 1] })),
    beeRank: (b) => RANKS[b.lvl - 1],
    beeXpNeed: (l) => 40 * l,
    beeThought: (b) => THOUGHTS[(b.id + (MOCK.still ? 0 : (Date.now() / 20000) | 0)) % THOUGHTS.length].replace('{fav}', SP[b.fav][0].toLowerCase()).replace('{queen}', G.queen),
    beeIcon: (b, px) => icon(px, (c, n) => {
      const y = b.gold ? '#ffe27a' : '#f2b21c', k = '#2a2013', m = n / 2;
      PX.ell(c, m - n * .14, m - n * .26, n * .24, n * .2, '#f9f8f0dd', -.5); PX.ell(c, m + n * .18, m - n * .24, n * .2, n * .17, '#f9f8f0dd', .4);
      PX.ell(c, m, m + n * .1, n * .46, n * .3, y);
      for (const s of [-.2, .08]) PX.rect(c, m + n * s, m - n * .22, n * .12, n * .64, k);
      c.m = 1; PX.ell(c, m + n * .38, m + n * .1, n * .16, n * .24, k); c.m = 0;
      PX.dot(c, m + n * .36, m + n * .02, '#fff');
      PX.rect(c, m - 1, m - n * .24, 3, 2, { scout: '#5b8fd0', gardener: '#6f9c48', guard: '#8a8f99', forager: y }[b.role]);
    }),
    speciesIcon: (id, px, gold) => icon(px, (c, n) => {
      const [petal, centre] = gold ? GOLD : SP[id][4], shape = SP[id][5], m = n / 2, R = n * .3;
      PX.rect(c, m - n * .04, m, Math.max(1, n * .09), n * .5, '#2e5b2e');
      PX.petal(c, m, n * .8, -2.6, n * .3, n * .2, '#558538', '#3b7038'); PX.petal(c, m, n * .72, -.5, n * .3, n * .2, '#6f9c48', '#558538');
      if (shape === 'disc') {
        for (let i = 0; i < 10; i++) PX.petal(c, m, R + 1, i * .628, R, R * .55, petal, PX.dark(petal, .12));
        PX.ell(c, m, R + 1, R * .45, R * .42, centre);
      } else if (shape === 'spike') for (let i = 0; i < 5; i++) PX.ell(c, m + (i % 2 ? 2 : -1) * n * .05, n * (.12 + i * .1), n * .12, n * .08, i % 2 ? petal : PX.dark(petal, .15));
      else if (shape === 'cup') { PX.ell(c, m, R + 2, R * .6, R * .8, petal); PX.rect(c, m - R * .6, 2, R * 1.2, R * .5, 0); PX.petal(c, m, R * 1.6, -1.57, R * 1.4, R * .5, PX.lite(petal, .2)); }
      else { PX.ell(c, m, R + 1, R * .8, R * .75, petal); PX.ell(c, m - 1, R, R * .35, R * .3, centre); }
      if (gold) { PX.dot(c, m - R * .6, 2, '#fff'); PX.dot(c, m + R * .7, R, '#fff'); }
    }),
    hiveIcon: (px) => icon(px, (c, n) => {
      const w = n * .62, x = (n - w) / 2, rows = 1 + G.up.super, bh = n * .62 / (rows + 1);
      PX.rect(c, x + 1, n * .82, 2, n * .18, '#422f1e'); PX.rect(c, x + w - 3, n * .82, 2, n * .18, '#422f1e'); PX.rect(c, x - 1, n * .78, w + 2, n * .08, '#5d4a2e');
      for (let i = 0; i <= rows; i++) { PX.rect(c, x, n * .78 - (i + 1) * bh, w, bh, i % 2 ? '#c5bc9e' : '#9bac9c'); PX.rect(c, x, n * .78 - (i + 1) * bh, w, 1, '#b9ccbe'); }
      PX.rect(c, x - 1, n * .78 - (rows + 1) * bh - n * .08, w + 2, n * .1, '#eae3c4'); PX.rect(c, n * .38, n * .7, n * .24, n * .06, '#222415');
    }),
    canPrestige: () => !!MOCK.prestige,
    prestigeGain: () => 3,
    nextUnlock: () => { const s = SPIDS.find((id) => SP[id][1] > G.level); return s ? { level: SP[s][1], text: 'New flower: ' + SP[s][0] } : null; },
  };
  const toast = (text, icon, kind) => BUS.emit('toast', { text, icon, kind: kind || 'info' });
  const bee = (id) => G.bees.find((b) => b.id === +id);
  let started = false, saveBlob = '';

  const ACT = {
    start() { started = true; return true; },
    hatch() {
      const c = Q.hatchCost();
      if (G.honey < c || G.bees.length >= Q.beeCap()) return false;
      G.honey -= c; G.stats.beesNow++; toast(`${addBee(true).name} wriggles out and stretches her wings.`, '🐣', 'good');
      return true;
    },
    buy(id) {
      const u = Q.upgrades().find((x) => x.id === id);
      if (!u || u.locked || u.cost === null || G.honey < u.cost) return false;
      G.honey -= u.cost; G.up[id]++; G.stats.upgrades++;
      return true;
    },
    plantMode(id) {
      if (id && (G.level < SP[id][1] || G.honey < SP[id][2])) return false;
      BUS.emit('mode', { plant: id || null });
      return true;
    },
    rename(id, name) { const b = bee(id); if (!b || !name || name.length > 16) return false; b.name = name; G.stats.renames++; return true; },
    pep(id) { const b = bee(id); if (!b || b.pep > 0) return false; b.pep = 20; G.stats.peps++; return true; },
    follow() { return true; },
    compost(id) {
      const i = G.plants.findIndex((p) => p.id === +id);
      if (i < 0) return false;
      G.plants.splice(i, 1); G.honey += 5; G.stats.composted++; BUS.emit('select', null); toast('Back to the soil. +5 honey.', '♻️');
      return true;
    },
    setting(k, v) { G.set[k] = v; return true; },
    exportSave() { return (saveBlob = 'BZ1.' + btoa(JSON.stringify({ honey: Math.floor(G.honey), level: G.level, bees: G.bees.slice(0, 12).map((b) => [b.name, b.lvl, b.trips]), up: G.up, stats: G.stats }))); },
    importSave: (s) => s.startsWith('BZ1.'),      // like reset, the mock keeps its fake data
    reset: () => true,
    prestige() { if (!MOCK.prestige) return false; G.combs += 3; MOCK.prestige = false; toast('A new colony takes wing!', '👑', 'good'); return true; },
    fit() { toast('Camera recentred.', '🎯'); return true; },
  };

  /* ── garden-coloured backdrop so panels are judged against something like the real scene ── */
  function paint() {
    const c = document.getElementById('c'), S = 3, w = c.width = Math.ceil(innerWidth / S), h = c.height = Math.ceil(innerHeight / S), b = PX.buf(w, h);
    const cx = w / 2, cy = h * .62, k = Math.min(w, h * 1.6) / 300;
    PX.ell(b, cx, cy, 130 * k, 58 * k, PAL.grassLt, 0, .5); PX.ell(b, cx, cy, 124 * k, 54 * k, PAL.grass); PX.ell(b, cx + 8 * k, cy - 2 * k, 84 * k, 34 * k, PAL.soil);
    PX.ell(b, cx + 40 * k, cy + 30 * k, 26 * k, 10 * k, PAL.pond);
    const q = PX.rng(5);
    for (let i = 0; i < 26; i++) { const a = q() * 6.28, x = cx + Math.cos(a) * 112 * k, y = cy + Math.sin(a) * 47 * k; PX.poly(b, [x - 2 * k, y, x, y - 6 * k, x + 2 * k, y], PAL.tuft); }
    PX.rect(b, cx - 104 * k, cy - 46 * k, 30 * k, 40 * k, PAL.hiveBand); PX.rect(b, cx - 102 * k, cy - 40 * k, 26 * k, 9 * k, PAL.hivePanel);
    PX.rect(b, cx - 102 * k, cy - 22 * k, 26 * k, 9 * k, PAL.hivePanel); PX.rect(b, cx - 105 * k, cy - 52 * k, 32 * k, 8 * k, PAL.hiveLid);
    for (const [x, y, hgt] of [[-30, -4, 70], [-2, -10, 88], [28, -6, 62], [8, 10, 52], [50, 4, 66]]) {
      const sx = cx + x * k, sy = cy + y * k, top = sy - hgt * k;
      PX.rect(b, sx - 2 * k, top, 4 * k, hgt * k, PAL.stem);
      for (let i = 0; i < 16; i++) PX.petal(b, sx, top, i * .3927, 22 * k, 8 * k, i % 2 ? PAL.petal : PAL.petalOr);
      PX.ell(b, sx, top, 11 * k, 10.4 * k, PAL.disk);
    }
    const im = new ImageData(w, h);
    new Uint32Array(im.data.buffer).set(b.d);
    c.getContext('2d').putImageData(im, 0, 0);
  }
  addEventListener('resize', paint);

  /* the canvas is the engine's: a tap is "empty ground" (select null, which closes whatever is open); shift-click = a plant, alt-click = a bee */
  document.getElementById('c').addEventListener('click', (e) => {
    const from = e.shiftKey ? G.plants : e.altKey ? G.bees : [];
    BUS.emit('select', from.length ? { type: e.shiftKey ? 'plant' : 'bee', id: pick(from).id } : null);
  });

  let n = 0;
  function step() {
    if (started && !MOCK.still) {
      G.honey += Q.rate() / 240; G.honeyTotal += Q.rate() / 240; G.stats.honeyTotal = G.honeyTotal; G.xp += 3;
      for (const k in G.buff) G.buff[k] = Math.max(0, G.buff[k] - .25);
      for (let i = 0; i < 4; i++) { const b = pick(G.bees); b.trips++; b.honey += 3 + irnd(4); b.pol += 2; b.dist += 500; b.xp += 2; b.st = pick(['fly', 'sip', 'home', 'rest']); }
      for (const b of G.bees) { b.pep = Math.max(0, b.pep - .25); if (b.lvl < 10 && b.xp >= Q.beeXpNeed(b.lvl)) { b.xp = 0; b.lvl++; } }
      G.stats.trips += 4; G.stats.tickles += n % 8 === 0; G.stats.playMins += 1 / 240;
      if (G.xp >= Q.xpNeed(G.level)) {
        G.xp = 0; G.level++; G.stats.level = G.level;
        BUS.emit('levelup', { level: G.level, title: Q.levelTitle(G.level), honey: Math.round(15 * G.level ** 1.6),
          unlocks: ['New upgrade: Eager Seeds', 'New flower: Tulip', `Room for ${Q.plantCap()} flowers and ${Q.beeCap()} bees`] });
      }
    }
    BUS.emit('hud');
    if (++n % 4 === 0) BUS.emit('tick');
  }

  // boot after every script has run, as the real engine must (ui.js subscribes to 'ready' when it is evaluated)
  addEventListener('DOMContentLoaded', () => {
    paint();
    if (flags.has('first')) { G.honeyTotal = 0; G.honey = 0; G.stats.sessions = 1; }
    BUS.emit('ready');
    if (!flags.has('first')) BUS.emit('offline', { secs: 11520, honey: 12400, xp: 860 });
    setInterval(step, 250);
  });

  return { G, Q, ACT, BUS, still: flags.has('still'), prestige: false };
})();
const { G, Q, ACT, BUS } = MOCK;
