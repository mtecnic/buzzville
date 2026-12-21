// Engine behaviour checks against the built index.html (works with or without the UI layer).
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); pg.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 5).join('\n')));
  await pg.goto('file://' + require('path').resolve(__dirname, '../../index.html')); await pg.waitForTimeout(500);
  const out = []; let fails = 0;
  const ok = (name, cond, extra = '') => { out.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!cond) fails++; };
  const ev = (f, a) => pg.evaluate(f, a);
  // hide any UI overlay so canvas taps land (the title card may cover it)
  await ev(() => { const u = document.getElementById('ui'); if (u) u.style.display = 'none'; G.set.cycle = false; });
  const css = (wx, wy, wz = 0) => ev(([x, y, z]) => [(X(x) + .5) * ps / dpr, (Y(y, z) + .5) * ps / dpr], [wx, wy, wz]);

  // 1 opening scene
  ok('opening scene', await ev(() => G.plants.length === 10 && G.bees.length === 6 && G.level === 1 && G.plants.filter(p => p.sp === 'sunflower').length === 5));
  // 2 tickle a sunflower by touch
  let p = await ev(() => { const q = G.plants[0]; return { x: q.x, y: q.y, z: q.hs, id: q.id }; });
  let [cx, cy] = await css(p.x, p.y, p.z);
  const sel = []; await pg.exposeFunction('onSel', (s) => sel.push(s)); await ev(() => BUS.on('select', (s) => window.onSel(s)));
  await pg.touchscreen.tap(cx + 14, cy + 10); await pg.waitForTimeout(100);
  ok('tap flower → tickle + select', await ev(() => G.stats.tickles === 1) && sel.some(s => s && s.type === 'plant' && s.id === p.id), JSON.stringify(sel.slice(-1)));
  // 3 tap the hive
  const hv = await ev(() => [CFG.HIVE[0] - 20, CFG.HIVE[1], 72]); [cx, cy] = await css(...hv);
  await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(100);
  ok('tap hive → select hive', sel.some(s => s && s.type === 'hive'));
  // 4 tap the pond
  [cx, cy] = await css(43, 92); await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(100);
  ok('tap pond → splash', await ev(() => G.stats.pondTaps === 1));
  // 5 tap a flying bee
  await ev(() => ENGINE.simulate(6));
  const b = await ev(() => { let q; for (let i = 0; i < 200 && !(q = G.bees.find(k => k.st === 'sip')); i++) ENGINE.simulate(.1); window.__v = CFG.BEE.speed; CFG.BEE.speed = 0; if (q && q.at) q.at.tk = 6; sel = null; updateCam(0); return q && { x: q.x, y: q.y, z: q.z, id: q.id }; });      // hold the bees still for the tap; her flower was tickled a moment ago, so it has nothing to give and she gets the tap
  if (b) { [cx, cy] = await css(b.x, b.y, b.z); await ev(() => { window.__u = update; }); await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(80); }
  await ev(() => { CFG.BEE.speed = window.__v; });
  ok('tap bee → select bee', sel.some(s => s && s.type === 'bee'), JSON.stringify(sel.slice(-1)));
  // 6 tap empty sky → deselect
  await pg.touchscreen.tap(40, 200); await pg.waitForTimeout(80);
  ok('tap empty → select null', sel[sel.length - 1] === null);
  // 7 drag pans, wheel zooms
  const c0 = await ev(() => [cam.x, cam.y, cam.zi]);
  await pg.mouse.move(600, 400); await pg.mouse.down(); await pg.mouse.move(500, 360, { steps: 5 }); await pg.mouse.up();
  const c1 = await ev(() => [cam.x, cam.y, cam.zi, cam.auto]);
  ok('drag pans camera', c1[0] > c0[0] + 20 && c1[3] === false, JSON.stringify(c1));
  await pg.mouse.wheel(0, -200); await pg.waitForTimeout(350);
  ok('wheel zooms in', await ev((z) => cam.zi > z, c1[2]));
  await ev(() => ACT.fit()); await pg.waitForTimeout(900);
  ok('fit() recentres', await ev(() => cam.auto === true && Math.abs(cam.x - (land.x0 + land.x1) / 2) < 30));
  // 8 economy: hatch / buy / plant mode
  await ev(() => { G.honey = 5000; G.level = 6; });
  ok('hatch', await ev(() => { const n = G.bees.length; return ACT.hatch() && G.bees.length === n + 1 && G.stats.beesHatched === 1; }));
  ok('buy upgrade', await ev(() => ACT.buy('wings') && G.up.wings === 1 && ACT.buy('super') && G.up.super === 1 && !ACT.buy('luck')));
  ok('queries', await ev(() => Q.upgrades().length === 12 && Q.species().length === 13 && Q.achievements().length > 0 && typeof Q.rate() === 'number' && Q.nextUnlock() && Q.beeIcon(G.bees[0], 48).width === 48 && Q.speciesIcon('daisy', 48).width === 48 && Q.hiveIcon(48).width === 48 && Q.beeThought(G.bees[0]).length > 0));
  await ev(() => ACT.plantMode('daisy'));
  const n0 = await ev(() => G.plants.length);
  for (const [x, y] of [[-170, 60], [150, 120], [-60, 150], [170, -60], [0, -160]]) { [cx, cy] = await css(x, y); await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(40); }
  ok('plant mode places seeds', await ev((n) => G.plants.length > n && G.stats.planted > 0, n0), `planted ${await ev(() => G.stats.planted)}`);
  await ev(() => ACT.plantMode(null));
  // 9 events
  ok('rain + rainbow', await ev(() => { ev.rain = 0; ENGINE.simulate(1); const a = G.buff.rain > 0; ENGINE.simulate(30); return a && G.buff.rain === 0 && rainbowT > 0 && G.stats.rains === 1 && G.stats.rainbows === 1; }));
  ok('mote → rush', await ev(() => { ev.mote = 0; ENGINE.simulate(.5); const m = critters.find(c => c.type === 'mote'); if (!m) return false; tapCritter(m); return G.buff.rush > 0 && G.stats.rushes === 1; }));
  ok('wasp raid robs when ignored', await ev(() => { ENGINE.simulate(30); ev.wasp = 0; const n = G.stats.waspsRobbed; ENGINE.simulate(40); return G.stats.waspsRobbed === n + 1; }));
  ok('wasp shooed by tap', await ev(() => { ev.wasp = 0; ENGINE.simulate(3); const w = critters.find(c => c.type === 'wasp'); if (!w) return false; tapCritter(w); return G.stats.waspsShooed >= 1 && G.buff.wasp === 0; }));
  ok('night falls and passes', await ev(() => { G.set.cycle = true; G.day = .7; ENGINE.simulate(10); const n = G.night; G.day = .99; ENGINE.simulate(10); return n && !G.night && G.stats.nights === 1; }));
  // 10 levelling & achievements
  ok('xp → level up', await ev(() => { const l = G.level; addXp(Q.xpNeed(G.level) / xpMul() + 1); return G.level === l + 1; }));
  ok('achievement unlocks', await ev(() => { ENGINE.simulate(3); return Object.keys(G.ach).length > 0; }));
  // 11 save → load round trip
  const rt = await ev(() => {
    const before = JSON.stringify(pack()); const s = ACT.exportSave();
    const snap = { plants: G.plants.length, bees: G.bees.map(b => b.name).join(), honey: Math.round(G.honey), lv: G.level, up: JSON.stringify(G.up) };
    ACT.reset(); const fresh = G.plants.length === 10 && G.level === 1 && G.honey === 0;
    const okImp = ACT.importSave(s);
    const same = snap.plants === G.plants.length && snap.bees === G.bees.map(b => b.name).join() && snap.honey === Math.round(G.honey) && snap.lv === G.level && snap.up === JSON.stringify(G.up);
    const drawn = ents.filter(e => e.k === 0).length === G.plants.length && ents.filter(e => e.k === 1).length === G.bees.length && G.bees.every(b => b.st);
    const t0 = G.stats.trips; ENGINE.simulate(30); const alive = G.stats.trips > t0;
    return { fresh, okImp, drawn, alive, same, bad: ACT.importSave('garbage!!') === false, kb: (before.length / 1024).toFixed(1) };
  });
  ok('reset → fresh garden', rt.fresh); ok('export/import round trip', rt.okImp && rt.same, `save ${rt.kb} KB`); ok('import rejects garbage', rt.bad);
  ok('imported garden is drawn and alive', rt.drawn && rt.alive, JSON.stringify([rt.drawn, rt.alive]));
  ok('a refused code leaves the running garden untouched', await ev(() => {
    const o = JSON.parse(JSON.stringify(pack())); o.land = []; const code = btoa(JSON.stringify(o));
    ENGINE.simulate(8); const fly = G.bees.filter(b => b.st !== 'rest').length; let events = 0; BUS.on('select', () => events++);
    const okd = ACT.importSave(code);
    return okd === false && fly > 0 && G.bees.filter(b => b.st !== 'rest').length === fly && events === 0;
  }));
  ok('numbers read right at the edges', await ev(() => [[999, '999'], [1000, '1.00k'], [2300, '2.30k'], [1150, '1.15k'], [9999, '9.99k'], [99950, '99.9k'], [999999, '999k'], [1e6, '1.00M'], [2.5e15, '2.50Q']].every(([n, t]) => fmt(n) === t)));
  ok('doctored saves are tamed or refused, never fatal', await ev(() => {
    const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))), base = () => JSON.parse(JSON.stringify(pack())), out = [];
    const tries = [(o) => { o.level = 1e9; }, (o) => { o.up.super = 1e6; }, (o) => { o.set.px = 7; }, (o) => { o.bees[0][2] = 'wizard'; o.bees[0][11] = 'triffid'; }, (o) => { o.honey = 'lots'; o.day = 'noon'; },
      (o) => { o.plants = Array.from({ length: 5000 }, (_, i) => [0, i, i, 1, 100, 0, 0, 0, 1, i + 1]); }, (o) => { o.land = []; }, (o) => { o.bees = []; }, (o) => { o.land = [[NaN, 0, 100, 3]]; }, (o) => { o.land = [[1e9, 0, 100, 1]]; }];
    for (const f of tries) {
      const o = base(); f(o); const before = G.plants.length; const okd = ACT.importSave(enc(o));
      update(.05); render();
      out.push(okd ? (G.level <= CFG.MAXLV && G.up.super <= 6 && G.set.px <= 2 && G.plants.length <= CFG.MAXPLANTS && isFinite(G.honey) && G.bees.every(b => KIND[b.role] !== undefined && SP[b.fav]) ? 'tamed' : 'BAD') : (G.plants.length === before ? 'refused' : 'BAD'));
    }
    return out;
  }).then((r) => (ok.note = r.join(','), !r.includes('BAD'))), ok.note);
  ok('localStorage save + reload', await (async () => { await ev(() => { G.honey = 4321; save(); }); await pg.reload(); await pg.waitForTimeout(500); return ev(() => Math.round(G.honey) >= 4321 && G.stats.sessions === 1); })());      // a quick reload is not a new visit
  ok('an old save counts as a new visit', await (async () => {
    await ev(() => { save(); const o = JSON.parse(localStorage.getItem(CFG.SAVE)); o.t -= 3600e3; localStorage.setItem(CFG.SAVE, JSON.stringify(o)); Storage.prototype.setItem = () => {}; });     // nothing may overwrite the aged save on the way out
    await pg.reload(); await pg.waitForTimeout(500);
    return ev(() => G.stats.sessions === 2 && G.stats.offlineMins >= 59);
  })());
  await ev(() => { document.getElementById('ui').style.display = 'none'; G.set.cycle = false; });
  // 12 offline credit
  ok('offline earnings', await ev(() => { G.rate = 2; G.xpRate = 1e6; const h = G.honey, l = G.level; const r = away(3600); return r && Math.abs(r.honey - 2 * 3600 * .5) < 1 && G.honey > h + 3500 && G.stats.offlineMins >= 60 && G.level <= l + 3; }), 'half pay, at most three levels');
  ok('prizes stay out of the income rate', await ev(() => {      // else time away, trophies and wishes compound each other
    ENGINE.simulate(30); const r0 = G.rate, x0 = G.xpRate;
    for (let i = 0; i < 5; i++) { away(7200); earn(1e9, true); addXp(50, true); ENGINE.simulate(6); }
    return G.rate < r0 * 3 + 5 && G.xpRate < x0 * 3 + 5;
  }));
  // 13 prestige
  ok('prestige', await ev(() => { G.level = 20; const top = [...G.bees].sort((a, b) => b.honey - a.honey)[0].name; const okp = ACT.prestige(); return okp && G.combs >= 1 && G.level === 1 && G.plants.length === 10 && G.bees.length === 6 && G.bees.some(b => b.name === top) && G.stats.prestiges === 1; }));
  // 14 long soak: 2 simulated hours, nothing blows up, invariants hold
  const soak = await ev(() => {
    G.honey = 1e7; G.level = 25;
    for (let i = 0; i < 60; i++) { ACT.hatch(); for (const u of UPIDS) ACT.buy(u); }
    ENGINE.simulate(7200, .05);
    const bad = G.plants.filter(p => !(p.g >= 0 && p.g <= 1) || p.nectar < -1e-6 || p.res < 0 || p.res > 9).length;
    const nan = [G.honey, G.xp, G.rate, cam.x, cam.y].some(v => !isFinite(v));
    return { plants: G.plants.length, cap: Q.plantCap(), bees: G.bees.length, bad, nan, lv: G.level, parts: parts.length, crit: critters.length, land: G.land.length, ents: ents.length, expect: G.plants.length + G.bees.length + decor.length + critters.length + 1 };
  });
  ok('2 h soak: invariants', !soak.nan && soak.bad === 0 && soak.plants <= soak.cap && soak.ents === soak.expect, JSON.stringify(soak));
  await pg.waitForTimeout(400);
  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(out.join('\n')); console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  await br.close(); process.exit(fails ? 1 : 0);
})();
