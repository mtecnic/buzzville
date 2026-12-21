const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await pg.goto('file://' + require('path').resolve(__dirname, '../../index.html')); await pg.waitForTimeout(500);
  const ev = (f, a) => pg.evaluate(f, a);
  await ev(() => { document.querySelector('#tPlay').click(); G.set.cycle = false; });
  await pg.waitForTimeout(800);
  const out = []; const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'}  ${n} ${x}`);
  const keyed = () => ev(() => spriteSets.get(cam.zi) === sprites && spriteSets.size <= 3 && [...sprites.values()].every(q => q.c.width > 0));
  ok('sprite cache belongs to the zoom step shown (after boot)', await keyed(), await ev(() => cam.zi));
  const cdp = await ctx.newCDPSession(pg);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  // wheel: zoom is pending (CSS scale) and commits after it rests
  const z0 = await ev(() => cam.zi);
  await pg.mouse.move(600, 400); await pg.mouse.wheel(0, -120); await pg.waitForTimeout(40);
  const mid = await ev(() => ({ zi: cam.zi, pend: zPend, tf: cv.style.transform }));
  await pg.waitForTimeout(400);
  const end = await ev(() => ({ zi: cam.zi, pend: zPend, tf: cv.style.transform, auto: cam.auto }));
  ok('wheel: scaled at once, committed at rest', mid.pend > z0 && mid.zi === z0 && /scale/.test(mid.tf) && end.zi === mid.pend && end.pend === -1 && end.tf === 'none', JSON.stringify([z0, mid, end]));
  // five quick notches → one commit
  await ev(() => { window.__commits = 0; const t = tiles.clear.bind(tiles); tiles.clear = () => { window.__commits++; t(); }; });
  for (let i = 0; i < 5; i++) { await pg.mouse.wheel(0, -120); await pg.waitForTimeout(50); }
  await pg.waitForTimeout(400);
  ok('five notches, one rebuild', await ev(() => window.__commits === 1 && cam.zi === 17), await ev(() => JSON.stringify([window.__commits, cam.zi])));
  // anchor: the world point under the pointer stays put across the commit
  const before = await ev(() => toWorld(600 * dpr / ps, 400 * dpr / ps));
  await pg.mouse.wheel(0, 120); await pg.waitForTimeout(400);
  const after = await ev(() => toWorld(600 * dpr / ps, 400 * dpr / ps));
  ok('zoom keeps the point under the pointer', Math.hypot(before[0] - after[0], before[1] - after[1]) < 6, JSON.stringify([before, after].map(p => p.map(Math.round))));
  await ev(() => ACT.fit()); await pg.waitForTimeout(900);
  ok('fit cancels and refits', await ev(() => cam.auto && zPend === -1 && cv.style.transform === 'none'));
  // two-finger drag pans, pinch zooms
  let c0 = await ev(() => [cam.x, cam.y, cam.zi]);
  await touch('touchStart', [[500, 400], [600, 400]]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [[500 + i * 10, 400 + i * 6], [600 + i * 10, 400 + i * 6]]); await pg.waitForTimeout(16); }
  await touch('touchEnd', []); await pg.waitForTimeout(300);
  let c1 = await ev(() => [cam.x, cam.y, cam.zi]);
  ok('two-finger drag pans without zooming', c1[0] < c0[0] - 20 && c1[1] < c0[1] - 20 && c1[2] === c0[2], JSON.stringify([c0, c1].map(a => a.map(Math.round))));
  await touch('touchStart', [[540, 400], [640, 400]]);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', [[540 - i * 8, 400], [640 + i * 8, 400]]); await pg.waitForTimeout(16); }
  await touch('touchEnd', []); await pg.waitForTimeout(400);
  const c2 = await ev(() => [cam.x, cam.y, cam.zi]);
  ok('pinch out zooms in, centre holds', c2[2] > c1[2] && Math.abs(c2[0] - c1[0]) < 12, JSON.stringify([c1, c2].map(a => a.map(Math.round))));
  // a wobbly tap is still a tap; a third finger is ignored
  await ev(() => { ACT.fit(); window.__b = G.bees.splice(0); window.__c = critters.splice(0); }); await pg.waitForTimeout(900);
  const p = await ev(() => { const q = G.plants.find(c => c.sp === 'sunflower'); return [(X(q.x) + .5) * ps / dpr, (Y(q.y, q.hs) + .5) * ps / dpr]; });
  await touch('touchStart', [p]);
  for (let i = 0; i < 12; i++) { await touch('touchMove', [[p[0] + (i % 2 ? 1.2 : -1.2), p[1] + (i % 3 ? 1 : -1)]]); await pg.waitForTimeout(8); }
  await touch('touchEnd', []); await pg.waitForTimeout(150);
  ok('wobbly tap still tickles', await ev(() => G.stats.tickles === 1 && cam.auto === true), await ev(() => JSON.stringify([G.stats.tickles, cam.auto])));
  // right click does nothing
  const t1 = await ev(() => G.stats.tickles);
  await ev(() => { for (const q of G.plants) q.tk = 0; });
  await pg.mouse.click(p[0], p[1], { button: 'right' }); await pg.waitForTimeout(100);
  ok('right click is not a tap', await ev((t) => G.stats.tickles === t, t1));
  await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(100);
  ok('left click is', await ev((t) => G.stats.tickles === t + 1, t1));
  // through every zoom step and back: the cache follows, nothing evicted is drawn, the canvas is never left scaled
  let good = true;
  for (const d of [...Array(21).fill(1), ...Array(21).fill(-1)]) { await ev((d) => { cam.auto = false; zoomTo(zNow() + d); }, d); await pg.waitForTimeout(170); good = good && await keyed() && await ev(() => zPend === -1); }
  await pg.waitForTimeout(300);
  ok('all 22 zoom steps and back: cache keyed, transform cleared', good && await ev(() => cv.style.transform === 'none'), await ev(() => JSON.stringify([cam.zi, spriteSets.size, cv.style.transform])));
  // zooming out never shows the canvas smaller than the page
  await ev(() => { setZoom(14); }); await pg.waitForTimeout(200);
  await pg.mouse.move(700, 500); await pg.mouse.wheel(0, 120); await pg.waitForTimeout(30);
  ok('zoom out: frame never below 1:1', await ev(() => { const m = /scale\(([\d.]+)\)/.exec(cv.style.transform); return !m || +m[1] >= 1; }), await ev(() => cv.style.transform));
  await pg.waitForTimeout(400);
  // a followed bee stays followed through a wheel zoom
  await ev(() => { ACT.fit(); }); await pg.waitForTimeout(600);
  const fid = await ev(() => { const b = window.__b[0]; G.bees.push(...window.__b); critters.push(...window.__c); ACT.follow(b.id); return b.id; });
  await pg.mouse.wheel(0, -240); await pg.waitForTimeout(500);
  ok('wheel zoom keeps following the bee', await ev((id) => cam.follow === id, fid));
  ok('no page errors', !errs.length, errs.join('\n'));
  console.log(out.join('\n')); await br.close();
})();
