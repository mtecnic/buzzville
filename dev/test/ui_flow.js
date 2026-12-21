const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); pg.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 5).join('\n')));
  await pg.goto('file://' + require('path').resolve(__dirname, '../../index.html')); await pg.waitForTimeout(700);
  const ev = (f, a) => pg.evaluate(f, a);
  const out = []; let fails = 0;
  const ok = (name, cond, extra = '') => { out.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!cond) fails++; };
  const css = (wx, wy, wz = 0) => ev(([x, y, z]) => [(X(x) + .5) * ps / dpr, (Y(y, z) + .5) * ps / dpr], [wx, wy, wz]);
  const open = () => ev(() => document.getElementById('ui-root').classList.contains('open'));
  const title = () => ev(() => document.querySelector('#pTitle').textContent);
  const tapEl = async (sel) => { const r = await ev((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); if (!r) return false; await pg.touchscreen.tap(r[0], r[1]); await pg.waitForTimeout(350); return true; };

  // bees and butterflies win a tap when they are under the finger; while flowers are being tapped they are taken out of the hit test
  const calm = (on) => ev((on) => { if (on) { window.__b = G.bees.splice(0); window.__c = critters.splice(0); } else { G.bees.push(...window.__b); critters.push(...window.__c); } }, on);
  const plant = (sp, skip = 0) => ev(([sp, skip]) => { const q = G.plants.find(c => c.sp === sp && c.id !== skip && c.g >= 1); return { x: q.x, y: q.y, z: q.hs, id: q.id }; }, [sp, skip]);
  ok('title shows', await ev(() => !document.getElementById('title').hidden && document.getElementById('ui-root').classList.contains('pre')));
  await pg.touchscreen.tap(590, 700); await pg.waitForTimeout(900);
  ok('play dismisses title', await ev(() => document.getElementById('title').hidden && !document.getElementById('ui-root').classList.contains('pre')));
  ok('audio unlocked', await ev(() => !!AU._ctx && AU._ctx.state));
  await ev(() => { G.set.cycle = false; });
  await pg.waitForTimeout(1200);
  // flower: first tap tickles, no card; second tap opens the card
  await calm(true);
  let p = await plant('sunflower');
  let [cx, cy] = await css(p.x, p.y, p.z);
  await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(300);
  ok('first tap tickles, no card', await ev(() => G.stats.tickles === 1) && !(await open()));
  await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(500);
  ok('second tap opens plant card', await open() && /Sunflower/.test(await title()), await title());
  // while the card is open, tapping another flower follows along
  p = await plant('clover');
  await pg.waitForTimeout(600); [cx, cy] = await css(p.x, p.y, p.z + 3);
  await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(400);
  ok('card follows to another flower', await open() && /Clover/.test(await title()), await title());
  await pg.touchscreen.tap(30, 140); await pg.waitForTimeout(600);      // open sky, under the HUD
  ok('tap empty closes card', !(await open()));
  await calm(false);
  // hive → shop
  await pg.waitForTimeout(600);
  [cx, cy] = await css(-157, -44, 72); await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(500);
  ok('tap hive opens shop', await open() && /Hive/.test(await title()), await title());
  await ev(() => { G.honey = 4000; G.level = 6; BUS.emit('hud'); BUS.emit('tick'); }); await pg.waitForTimeout(300);
  const nb = await ev(() => G.bees.length);
  ok('hatch button works', await tapEl('[data-a="hatch"]') && await ev((n) => G.bees.length === n + 1, nb));
  ok('buy button works', await tapEl('[data-a="buy"][data-id="wings"]') && await ev(() => G.up.wings === 1));
  // flower tap while the shop is open: tickle, shop stays
  await pg.waitForTimeout(700);
  await calm(true);
  p = await plant('sunflower', p.id); [cx, cy] = await css(p.x, p.y, p.z);
  const inGarden = cx < 700;
  if (inGarden) { await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(300); }
  await calm(false);
  ok('shop stays open while tickling', await open() && /Hive/.test(await title()), inGarden ? '' : '(flower under drawer, skipped tap)');
  // seeds: plant mode from the shop
  const seedBtn = await ev(() => { const b = document.querySelector('[data-a="plant"]'); return b ? b.dataset.id : null; });
  ok('seed tiles exist', !!seedBtn, seedBtn);
  await ev(() => { const b = document.querySelector('[data-a="plant"][data-id="daisy"]'); b.scrollIntoView(); }); await pg.waitForTimeout(200);
  await tapEl('[data-a="plant"][data-id="daisy"]');
  ok('plant mode banner', await ev(() => !document.getElementById('planting').hidden) && !(await open()));
  await pg.waitForTimeout(900);
  const n0 = await ev(() => G.plants.length);
  for (const [x, y] of [[-170, 60], [150, 120], [-60, 150]]) { [cx, cy] = await css(x, y); await pg.touchscreen.tap(cx, cy); await pg.waitForTimeout(120); }
  ok('planting by tap', await ev((n) => G.plants.length > n, n0));
  await tapEl('[data-a="unplant"]');
  ok('plant mode off', await ev(() => document.getElementById('planting').hidden));
  // bee card: tap in roster
  await tapEl('#dock [data-id="bees"]');
  ok('roster opens', await open() && /Bees/.test(await title()));
  const row = await ev(() => { const r = document.querySelector('#pBody .view:not([hidden]) [data-a="bee"]'); return r ? r.dataset.id : null; });
  if (row) await tapEl(`#pBody .view:not([hidden]) [data-a="bee"][data-id="${row}"]`);
  ok('bee card opens from roster', await open() && await ev(() => document.getElementById('panel').classList.contains('card')), await title());
  await tapEl('[data-a="pep"]');
  ok('pep talk', await ev(() => G.stats.peps === 1));
  await tapEl('[data-a="follow"]'); await pg.waitForTimeout(300);
  ok('follow', await ev(() => cam.follow > 0));
  await tapEl('#fit'); ok('recentre', await ev(() => cam.auto && !cam.follow));
  for (const t of ['almanac', 'ach', 'menu']) { await tapEl(`#dock [data-id="${t}"]`); ok('tab ' + t, await open(), await title()); }
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  ok('escape closes', !(await open()));
  // events → banner
  await ev(() => { ev.rain = 0; }); await pg.waitForTimeout(700);
  ok('rain banner', await ev(() => !!document.querySelector('#feed .ev.rain')), await ev(() => (document.querySelector('#feed .ev.rain') || {}).textContent));
  await pg.screenshot({ path: 'flow_end.png' });
  ok('no page errors', errs.length === 0, errs.join('\n'));
  console.log(out.join('\n')); console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  await br.close();
})();
