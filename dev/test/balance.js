// Balance probe: play simulated hours with different player styles, report when each level lands.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const run = async (style, hours) => {
    const pg = await (await br.newContext({ viewport: { width: 800, height: 600 } })).newPage();
    pg.on('pageerror', e => console.log('PAGEERROR', e.message));
    await pg.goto('file://' + require('path').resolve(__dirname, '../../index.html')); await pg.waitForTimeout(300);
    const r = await pg.evaluate(([style, hours]) => {
      try { localStorage.clear(); } catch (e) {}
      ACT.reset(); G.set.hints = false;
      const marks = {}, at = [2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40], log = [];
      let t = 0, taps = 0;
      const spend = () => {          // greedy: cheapest thing available, bees favoured
        for (let guard = 0; guard < 40; guard++) {
          const opts = Q.upgrades().filter(u => !u.locked && u.cost !== null).map(u => ({ c: u.cost, f: () => ACT.buy(u.id) }));
          if (G.bees.length < Q.beeCap()) opts.push({ c: Q.hatchCost() * .7, f: () => ACT.hatch() });
          opts.sort((a, b) => a.c - b.c);
          if (!opts.length || !opts[0].f()) break;
        }
      };
      while (t < hours * 3600) {
        ENGINE.simulate(10, .1); t += 10;
        if (style !== 'idle') spend();
        if (style === 'active') for (let i = 0; i < 6; i++) { const p = G.plants[(Math.random() * G.plants.length) | 0]; if (p) { tapPlant(p); taps++; } }   // ~0.6 taps/s
        for (const l of at) if (!marks[l] && G.level >= l) marks[l] = t;
        if (t % 1800 === 0) log.push([t / 60, G.level, G.plants.length, G.bees.length, Math.round(Q.rate()), Math.round(G.honeyTotal), Object.keys(G.ach).length, G.stats.landArea].join('\t'));
      }
      return { marks, log, ach: Object.keys(G.ach).length, achTotal: DATA.achievements.length, sp: JSON.stringify(spCount), up: JSON.stringify(G.up) };
    }, [style, hours]);
    console.log(`\n== ${style} (${hours} h) ==`);
    console.log('level → minutes: ' + Object.entries(r.marks).map(([l, s]) => `L${l}:${(s / 60).toFixed(1)}`).join('  '));
    console.log('min\tlvl\tplants\tbees\thoney/min\thoneyTotal\tach\tland'); console.log(r.log.join('\n'));
    console.log(`achievements ${r.ach}/${r.achTotal}  species ${r.sp}\nupgrades ${r.up}`);
  };
  await Promise.all([run('spender', 10)]);
  await br.close();
})();
