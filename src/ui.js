/* Buzzville · interface — HUD, dock, panels, cards, toasts, celebrations. Reads G/Q, acts only through ACT, hears the engine on BUS. */
const UI = (() => {
  const root = document.getElementById('ui-root'), e = {};      // e = every element that has an id, by id
  const sfx = (name) => { if (typeof AU !== 'undefined') AU.sfx(name); };
  const unit = (v) => (v > 0 ? Math.min(1, v) : 0);              // clamp to 0..1 (NaN → 0)
  const calm = () => G.set.motion === false;
  const LEVEL_MAX = 40, BEE_MAX = 10;                            // the contract's caps: at the top the XP bars simply stay full

  /* The one way live nodes are written: every node remembers what it last showed, so a 'hud' or 'tick' that
     brings nothing new touches nothing. key: 'text' · '.class' (toggle) · '--var' (style) · '@attribute' · else a DOM property */
  function put(el, key, v) {
    const shown = el.$ || (el.$ = {});
    if (shown[key] === v) return;
    shown[key] = v;
    if (key === 'text') el.textContent = v;
    else if (key[0] === '.') el.classList.toggle(key.slice(1), v);
    else if (key[0] === '-') el.style.setProperty(key, v);
    else if (key[0] === '@') el.setAttribute(key.slice(1), v);
    else el[key] = v;
  }
  /* h('button.btn.sm', {'data-a': 'buy'}, 'label', node, [nodes]) → element. Strings become text nodes, never HTML. */
  function h(sel, ...kids) {
    const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div'), a = kids[0];
    if (cls.length) el.className = cls.join(' ');
    if (a && typeof a === 'object' && !a.nodeType && !Array.isArray(a)) {
      kids.shift();
      for (const k in a) if (a[k] !== false && a[k] != null) el.setAttribute(k, a[k] === true ? '' : a[k]);
    }
    el.append(...kids.flat().filter((k) => k != null && k !== false));
    return el;
  }
  const ic = (name, size) => h(`i.ic.i-${name}${size ? '.' + size : ''}`);
  const art = (canvas) => { canvas.classList.add('art'); return canvas; };      // engine-drawn portrait
  /* Pictures that repeat (a bee on every roster row, a flower on every tile) are drawn by the engine once per look
     and shared through a CSS rule, like the pixel icons — not one canvas per row. */
  const looks = {};
  function pic(key, draw) {
    if (!looks[key]) { looks[key] = true; e.css.sheet.insertRule(`.${key}{background-image:url(${draw().toDataURL()})}`); }
    return h('i.ic.' + key);
  }
  const beePic = (b) => pic(b.gold ? 'b-gold' : 'b-' + b.role, () => Q.beeIcon(b, 30));
  const plantPic = (id) => pic('p-' + id, () => Q.speciesIcon(id, 56));
  /* a flower picture costs the engine a few ms to draw: one per tick in the background, so the first shop or almanac
     opened does not pay for all thirteen at once */
  let cold = true;
  function warm() {
    const s = cold && Q.species().find((x) => !looks['p-' + x.id]);
    if (s) plantPic(s.id); else cold = false;
  }
  const bar = (fill, tone) => h('span.bar' + (tone ? '.' + tone : ''), fill);
  const frac = (el, v) => put(el, '--f', unit(v).toFixed(2));
  /* buttons that cannot act right now stay tappable (they shake and say no) but look and announce themselves as disabled */
  const disable = (el, on) => put(el, '@aria-disabled', on);
  const disabled = (el) => el.getAttribute('aria-disabled') === 'true';

  const span = (s) => {
    s = Math.max(0, Math.round(s));
    const d = (s / 86400) | 0, hr = ((s % 86400) / 3600) | 0, m = ((s % 3600) / 60) | 0;
    return d ? `${d} d ${hr} h` : hr ? `${hr} h` + (m ? ` ${m} m` : '') : m ? `${m} min` : `${s} s`;
  };
  const clock = (s) => { s = Math.ceil(s); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
  const DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }), day = (ms) => DAY.format(ms);
  const fine = (n) => (n < 100 ? n.toFixed(1) : Q.fmt(n));       // one decimal while the number is small
  const metres = (wu) => (wu < 1e5 ? Math.round(wu / 100) + ' m' : fine(wu / 1e5) + ' km');      // 100 world units ≈ 1 m: a sunflower stands ~1.4 m
  const species = (id) => Q.species().find((s) => s.id === id);
  const role = (id) => (typeof DATA !== 'undefined' && DATA.roles[id]) || { name: id[0].toUpperCase() + id.slice(1), blurb: '' };

  const MOVES = {
    pop: [1, 1.18, 1].map((s) => ({ transform: `scale(${s})` })),
    no: [0, -6, 6, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
  };
  const fx = (el, move) => { if (!calm()) el.animate(MOVES[move], 260); };
  const nope = (el) => { sfx('deny'); fx(el, 'no'); };
  /* a number rolls up to its value (welcome-back earnings). Writes only when the shown text changes. */
  function countUp(el, to, unitLabel) {
    const t0 = performance.now(), ms = calm() ? 0 : 900;
    (function roll(t) {
      const k = ms ? unit((t - t0) / ms) : 1;
      put(el, 'text', `+${Q.fmt(to * (1 - (1 - k) ** 3))}${unitLabel}`);
      if (k < 1) requestAnimationFrame(roll);
    })(t0);
  }

  /* ───────────────────────── HUD ───────────────────────── */
  const BUFFS = { rush: 'bRush', rain: 'bRain', wasp: 'bWasp' };
  let hudLevel = 0;
  function hud() {
    put(root, '.calm', calm());
    if (G.level !== hudLevel) {           // rank and the next unlock only move with the level
      hudLevel = G.level;
      const nx = Q.nextUnlock();
      put(e.hLevel, 'text', G.level);
      put(e.hTitle, 'text', Q.levelTitle(G.level));
      put(e.hNext, 'text', nx ? `Lv ${nx.level} → ${nx.text}` : 'Everything unlocked!');
    }
    frac(e.hXp, G.level >= LEVEL_MAX ? 1 : G.xp / Q.xpNeed(G.level));
    put(e.hHoney, 'text', Q.fmt(G.honey));
    put(e.hHoneyPill, '.rush', G.buff.rush > 0);
    put(e.hRate, 'text', `+${Q.fmt(Q.rate())}/min`);
    put(e.hBees, 'text', G.bees.length);
    put(e.hBeeCap, 'text', '/ ' + Q.beeCap());
    put(e.hPlants, 'text', G.plants.length);
    put(e.hPlantCap, 'text', '/ ' + Q.plantCap());
    put(e.hCombPill, 'hidden', !G.combs);
    put(e.hCombs, 'text', G.combs);
    for (const k in BUFFS) {
      const chip = e[BUFFS[k]], secs = G.buff[k];
      put(chip, 'hidden', !(secs > 0));
      if (secs > 0) put(chip.lastChild, 'text', clock(secs));
    }
  }
  /* once a second, whatever is open: dock badges (something new to buy · trophies not yet looked at) and the plant-mode price */
  let newTrophies = 0, planting = null, seen = [];      // seen = what was affordable when the hive panel was last looked at
  function badges() {
    const can = Q.upgrades().filter((u) => !u.locked && u.cost !== null && u.cost <= G.honey).map((u) => u.id);
    if (G.honey >= Q.hatchCost() && G.bees.length < Q.beeCap()) can.push('hatch');
    seen = cur === 'hive' ? can : seen.filter((id) => can.includes(id));
    put(e.dHive, 'hidden', can.length === seen.length);      // the "!" means news, not "you still have honey"
    put(e.dAch, 'hidden', !newTrophies);
    put(e.dAch, 'text', newTrophies);
    const s = planting && species(planting);
    if (s) { put(e.mCost, 'text', Q.fmt(s.seedCost)); put(e.mCost, '.poor', s.seedCost > G.honey); }
  }

  /* ───────────────────────── panel manager ───────────────────────── */
  const VIEWS = {
    hive:    { title: 'The Hive', icon: 'hive', build: buildHive, tick: tickHive },
    bees:    { title: 'Bees', icon: 'bee', build: buildBees, tick: tickBees, show: showBees },
    almanac: { title: 'Almanac', icon: 'book', build: buildAlmanac, tick: tickAlmanac },
    ach:     { title: 'Trophies', icon: 'trophy', build: buildAch, tick: tickAch, show: showAch },
    menu:    { title: 'Menu', icon: 'gear', build: buildMenu, tick: tickMenu, show: showMenu },
    // cards: `card(id)` finds their subject; they size to their content and take its name as their title
    bee:     { icon: 'bee', card: (id) => G.bees.find((b) => b.id === id), build: buildBee, tick: tickBee, show: showBee },
    plant:   { icon: 'flower', card: (id) => G.plants.find((p) => p.id === id), build: buildPlant, tick: tickPlant, show: showPlant },
  };
  let cur = null;                         // key of the open view
  let held = false;                       // a finger (or the mouse) is down on the panel: lists keep their order meanwhile
  function open(key, arg, quiet) {
    const v = VIEWS[key], subject = v && v.card && v.card(arg);
    if (!v || (v.card && !subject)) return;                                        // unknown view, or a card for a bee / plant that is gone
    if (!v.el) { v.el = h('div.view'); v.build(v.el); e.pBody.append(v.el); }      // built on first use
    for (const k in VIEWS) if (VIEWS[k].el) VIEWS[k].el.hidden = k !== key;
    for (const strip of v.el.querySelectorAll('.ask')) strip.done(false);          // a half-answered confirm does not survive a reopen
    cur = key;
    e.pIcon.className = 'ic l i-' + v.icon;
    if (v.title) put(e.pTitle, 'text', v.title);      // every view writes its own subtitle
    e.pBack.hidden = key !== 'bee';
    if (v.show) v.show(subject);
    v.tick();
    badges();                                         // an opened hive panel takes its "!" off at once
    root.classList.add('open');
    e.panel.classList.toggle('card', !!v.card);
    e.panel.setAttribute('aria-hidden', 'false');
    for (const b of e.dock.children) b.classList.toggle('on', b.dataset.id === key);
    inset();
    if (!quiet) sfx('open');
  }
  /* tell the camera what the interface covers, so the garden centres itself in the part that is left */
  const SHEET = matchMedia('(orientation: portrait), (max-width: 699px)');
  function inset() {
    if (root.classList.contains('pre')) return ACT.inset(0, 0, 0, 0);
    const top = e.hud.getBoundingClientRect().bottom, dock = innerHeight - e.dock.getBoundingClientRect().top;
    ACT.inset(top, dock, cur && !SHEET.matches ? e.panel.offsetWidth + 12 : 0, cur && SHEET.matches ? e.panel.offsetHeight : 0);
  }
  function close(keep) {      // keep === true: the engine's selection stays (it has just marked a flower)
    if (!cur) return;
    cur = null;
    if (keep !== true) ACT.deselect();
    root.classList.remove('open');
    e.panel.setAttribute('aria-hidden', 'true');
    for (const b of e.dock.children) b.classList.remove('on');
    if (e.panel.contains(document.activeElement)) document.activeElement.blur();     // drops the on-screen keyboard too
    inset();
    sfx('close');
  }
  /* in-card confirm: `where` steps aside for "question · [yes] [cancel]"; nothing happens until yes */
  function ask(where, question, yes, run) {
    const strip = h('div.ask', h('span', question), h('button.btn.red', { 'data-a': 'yes' }, yes), h('button.btn.plain', { 'data-a': 'no' }, 'Cancel'));
    strip.done = (ok) => { strip.remove(); where.hidden = false; if (ok) run(); };
    where.hidden = true;
    where.after(strip);
  }
  /* price tag on a .cost button: the amount, or a word (MAX, Lv 9…) when it cannot be bought at any price */
  function price(x, cost, word, lock) {
    const short = Math.ceil(cost - G.honey);
    put(x.coin, 'className', 'ic s i-' + (lock ? 'lockS' : 'honeyS'));
    put(x.coin, 'hidden', !!word && !lock);
    put(x.amt, 'text', word || Q.fmt(cost));
    disable(x.btn, !!word || short > 0);
    put(x.need, 'text', !word && short > 0 ? `need ${Q.fmt(short)} more` : '');
  }
  const costButton = (act, id) => {
    const x = { coin: ic('honeyS', 's'), amt: h('span'), need: h('small') };
    x.btn = h('button.btn.cost', { 'data-a': act, 'data-id': id }, h('span', x.coin, x.amt), x.need);
    return x;
  };

  /* ───────────────────────── hive: hatch · upgrades · seed shop · new colony ───────────────────────── */
  function buildHive(el) {
    const r = VIEWS.hive;
    r.hatch = costButton('hatch');
    r.up = {}; r.seed = {};
    el.append(
      h('div.box.row', r.art = h('span'), h('div.grow', h('b.big', 'Hatch a bee'), r.room = h('small')), r.hatch.btn),
      r.royal = h('div.box.royalbox', { hidden: true }, h('b.big', 'Found a new colony'),
        h('p', 'Each Royal Comb: +15% honey and XP, for good. Honey, level, upgrades and flowers start over. Trophies, the almanac and your three best bees come along.'),
        h('button.btn', { 'data-a': 'prestige' }, ic('comb'), r.gain = h('span'))),
      h('h3', 'Upgrades', r.owned = h('small')), r.ups = h('div'),
      h('h3', 'Seed shop', r.beds = h('small')), r.seeds = h('div.grid'));
  }
  function tickHive() {
    const r = VIEWS.hive, ups = Q.upgrades(), cap = Q.beeCap(), full = G.bees.length >= cap, beds = Q.plantCap(), noBeds = G.plants.length >= beds;
    if (r.tier !== G.up.super) { r.tier = G.up.super; r.art.replaceChildren(art(Q.hiveIcon(56))); }      // the portrait grows with the hive
    put(e.pSub, 'text', `Queen ${G.queen}'s hive` + (G.combs ? ` · ${G.combs} Royal Combs` : ''));
    put(r.room, 'text', full ? `Full house! ${ups.find((u) => u.id === 'super').name} adds room.` : `${G.bees.length} of ${cap} bunks taken`);
    price(r.hatch, Q.hatchCost(), full ? 'Full' : '');
    const can = Q.canPrestige();
    put(r.royal, 'hidden', !can);
    if (can) put(r.gain, 'text', `Swarm for +${Q.prestigeGain()} Royal Combs`);
    let levels = 0;
    for (const u of ups) {
      let x = r.up[u.id];
      if (!x) {
        x = r.up[u.id] = Object.assign(costButton('buy', u.id), { now: h('span'), next: h('b'), lv: h('small.num'), pips: [] });
        for (let i = 0; i < u.max; i++) x.pips.push(h('i'));
        r.ups.append(x.el = h('div.up', ic(u.id, 'l'),
          h('div.grow', h('div.upt', h('b', u.name), h('span.pips', x.pips, x.lv)), h('small', u.blurb), h('div.fx', x.now, x.next)), x.btn));
      }
      const maxed = u.cost === null;
      levels += u.lvl;
      put(x.el, '.locked', u.locked);
      put(x.el, '.maxed', maxed);
      x.pips.forEach((p, i) => put(p, '.on', i < u.lvl));
      put(x.lv, 'text', `${u.lvl}/${u.max}`);
      put(x.now, 'text', u.locked ? `Unlocks at level ${u.unlock}` : u.now);
      put(x.next, 'text', u.locked || maxed ? '' : ` → ${u.next}`);
      price(x, u.cost, u.locked ? `Lv ${u.unlock}` : maxed ? 'MAX' : '', u.locked);
    }
    put(r.owned, 'text', `${levels} levels bought`);
    put(r.beds, 'text', `${G.plants.length} / ${beds} flowers` + (noBeds ? ' · garden full' : ''));
    for (const s of Q.species()) {
      let x = r.seed[s.id];
      if (!x) {
        x = r.seed[s.id] = { coin: ic('honeyS', 's'), amt: h('span') };
        r.seeds.append(x.btn = h('button.tile', { 'data-a': 'plant', 'data-id': s.id }, plantPic(s.id), h('span', s.name), x.rw = h('span.rw', x.coin, x.amt)));
      }
      put(x.btn, '.locked', s.locked);
      disable(x.btn, s.locked || noBeds);
      put(x.rw, '.poor', !s.locked && s.seedCost > G.honey);
      put(x.coin, 'className', 'ic s i-' + (s.locked ? 'lockS' : 'honeyS'));
      put(x.amt, 'text', s.locked ? `Level ${s.unlock}` : Q.fmt(s.seedCost));
    }
  }

  /* ───────────────────────── bees: hall of fame + sortable roster ───────────────────────── */
  const SORTS = {
    name: (b) => b.name.toLowerCase(), role: (b) => b.role, trips: (b) => b.trips, honey: (b) => b.honey,
    lvl: (b) => b.lvl + unit(b.xp / Q.beeXpNeed(b.lvl)) * .99,
  };
  const COLS = [['name', 'Bee'], ['role', 'Role'], ['lvl', 'Lv'], ['trips', 'Trips'], ['honey', 'Honey']];
  const FAME = [     // label · score · how the score is shown
    ['Top earner', (b) => b.honey, (b) => Q.fmt(b.honey) + ' honey'],
    ['Most travelled', (b) => b.dist, (b) => metres(b.dist)],
    ['Eldest', (b) => -b.born, (b) => span((Date.now() - b.born) / 1000)],
  ];
  const beeKey = (b) => b.id + '.' + b.born;        // ids restart after a reset: `born` tells bees apart
  function buildBees(el) {
    const r = VIEWS.bees;
    Object.assign(r, { sort: 'honey', dir: -1, rows: new Map(), order: '', due: 0, famed: [] });      // due = when the rows may next move by themselves
    el.append(
      r.fame = h('div.fame', FAME.map(([label]) => h('button.famer', { 'data-a': 'bee' }, h('small', label), h('i'), h('b'), h('span.num')))),
      r.head = h('div.th', COLS.map(([key, label]) => h('button', { 'data-a': 'sort', 'data-id': key }, label))),
      r.list = h('div'),
      r.none = h('p.none', 'Nobody home yet. Hatch a bee in the Hive.'));
  }
  function beeRow(b) {
    const x = { key: beeKey(b), name: h('b'), rank: h('small'), role: h('span'), lv: h('span'), xp: h('i'), trips: h('span'), honey: h('span') };
    x.el = h('button.brow', { 'data-a': 'bee', 'data-id': b.id },
      h('span.bpic', beePic(b)), h('span.bname', x.name, x.rank), x.role, h('span.blv', x.lv, bar(x.xp, 'green')), x.trips, x.honey);
    return x;
  }
  function showBees() { VIEWS.bees.due = 0; }       // an opened roster is sorted there and then
  function tickBees() {
    const r = VIEWS.bees, key = SORTS[r.sort], now = performance.now();
    for (const c of r.head.children) { put(c, '.on', c.dataset.id === r.sort); put(c, '.asc', r.dir > 0); }
    put(e.pSub, 'text', `${G.bees.length} bees · room for ${Q.beeCap()}`);

    const list = G.bees.map((b) => [key(b), b]).sort((p, q) => (p[0] < q[0] ? -r.dir : p[0] > q[0] ? r.dir : p[1].id - q[1].id)).map((p) => p[1]);
    for (const b of list) {
      let x = r.rows.get(b.id);
      if (!x || x.key !== beeKey(b)) r.rows.set(b.id, x = beeRow(b));
      put(x.el, '.gold', !!b.gold);
      put(x.el, '.zz', b.st === 'rest' || b.st === 'idle');
      put(x.name, 'text', b.name);
      put(x.rank, 'text', Q.beeRank(b));
      put(x.role, 'className', 'tag ' + b.role);
      put(x.role, 'text', role(b.role).name);
      put(x.lv, 'text', b.lvl);
      frac(x.xp, b.lvl >= BEE_MAX ? 1 : b.xp / Q.beeXpNeed(b.lvl));
      put(x.trips, 'text', Q.fmt(b.trips));
      put(x.honey, 'text', Q.fmt(b.honey));
    }
    const order = list.map(beeKey).join();
    /* the numbers above are fresh every tick; the rows are put in order when the view opens or a header is tapped (both clear `due`),
       when a bee comes or goes, and otherwise every 5 s at most — so a row never hops just before a tap, and never under a finger */
    if (!held && (now >= r.due || list.length !== r.list.childElementCount)) {
      r.due = now + 5000;
      if (order !== r.order) {
        r.order = order;
        r.list.replaceChildren(...list.map((b) => r.rows.get(b.id).el));
        for (const id of r.rows.keys()) if (!r.rows.get(id).el.isConnected) r.rows.delete(id);
      }
    }
    put(r.none, 'hidden', list.length > 0);

    FAME.forEach(([, score, show], i) => {
      const c = r.fame.children[i], top = G.bees.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
      put(c, 'hidden', !top);
      if (!top) return;
      if (r.famed[i] !== beeKey(top)) { r.famed[i] = beeKey(top); c.dataset.id = top.id; c.children[1].replaceWith(beePic(top)); }
      put(c.children[2], 'text', top.name);
      put(c.children[3], 'text', show(top));
    });
  }

  /* ───────────────────────── bee card ───────────────────────── */
  const DOING = { rest: 'Resting in the hive', fly: 'Flying to a flower', sip: 'Sipping nectar', home: 'Carrying nectar home', idle: 'Waiting for a flower to refill' };
  function buildBee(el) {
    const r = VIEWS.bee;
    el.append(
      h('div.who', r.pic = h('div.pic'), h('div.grow',
        h('div.meta', r.role = h('span'), r.gold = h('span.tag.gold', '✦ Golden'), r.rank = h('span')),
        h('div.xpl', bar(r.xp = h('i'), 'green'), r.xpText = h('small.num')),
        r.pen = h('button.btn.sm.plain', { 'data-a': 'edit' }, ic('pencil'), 'Rename'))),
      r.form = h('form.rn', { hidden: true },
        r.input = h('input.field', { maxlength: 16, 'aria-label': 'Bee name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done' }),
        h('button.btn', 'Save'), h('button.btn.plain', { type: 'button', 'data-a': 'unedit' }, 'Cancel')),
      r.quirk = h('p.quirk'), r.blurb = h('small'), r.thought = h('p.thought'),
      h('div.fav.row', 'Favourite flower', r.favArt = h('span'), r.fav = h('b')),
      r.stats = h('dl.stats', ['Trips', 'Honey made', 'Per trip', 'Pollinated', 'Flown', 'Age'].map((label) => h('div', h('dt', label), h('dd')))),
      h('div.acts', r.pep = h('button.btn', { 'data-a': 'pep' }, ic('bolt'), r.pepText = h('span')),
        r.follow = h('button.btn.plain', { 'data-a': 'follow' }, ic('eye'), r.followText = h('span'))));
    r.form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const b = r.card(r.id), name = r.input.value.trim();
      if (b && name === b.name) editing(false);
      else if (b && name && ACT.rename(b.id, name)) { editing(false); tickBee(); fx(e.pTitle, 'pop'); }
      else nope(r.input);
    });
  }
  function editing(on) {
    const r = VIEWS.bee;
    r.form.hidden = !on; r.pen.hidden = on;
    if (on) { r.input.value = e.pTitle.textContent; r.input.focus(); r.input.select(); }
  }
  function showBee(b) {
    const r = VIEWS.bee;
    r.id = b.id;
    editing(false);
    r.pic.replaceChildren(art(Q.beeIcon(b, 72)));
    r.favArt.replaceChildren(plantPic(b.fav));
    r.fav.textContent = species(b.fav).name;
    r.blurb.textContent = role(b.role).blurb;
  }
  function tickBee() {
    const r = VIEWS.bee, b = r.card(r.id);
    if (!b) return close();
    const need = Q.beeXpNeed(b.lvl), maxed = b.lvl >= BEE_MAX, zoom = b.pep > 0;
    put(e.pTitle, 'text', b.name);
    put(e.pSub, 'text', zoom ? 'Has the zoomies!' : DOING[b.st] || '');
    put(r.role, 'className', 'tag ' + b.role);
    put(r.role, 'text', role(b.role).name);
    put(r.gold, 'hidden', !b.gold);
    put(r.rank, 'text', `Lv ${b.lvl} · ${Q.beeRank(b)}`);
    frac(r.xp, maxed ? 1 : b.xp / need);
    put(r.xpText, 'text', maxed ? 'MAX' : `${Math.floor(b.xp)} / ${need} XP`);
    put(r.quirk, 'text', `“${b.quirk}”`);
    put(r.thought, 'text', '💭 ' + Q.beeThought(b));
    [Q.fmt(b.trips), Q.fmt(b.honey), b.trips ? fine(b.honey / b.trips) : '–', Q.fmt(b.pol), metres(b.dist), span((Date.now() - b.born) / 1000)]
      .forEach((v, i) => put(r.stats.children[i].lastChild, 'text', v));
    put(r.pepText, 'text', zoom ? `Zoomies! ${Math.ceil(b.pep)} s` : 'Pep talk');
    disable(r.pep, zoom);
    const chased = Q.following() === b.id;        // the camera is on this very bee: the button is a pressed toggle
    put(r.followText, 'text', chased ? 'Following · tap to stop' : 'Follow');
    put(r.follow, '@aria-pressed', chased);
  }

  /* ───────────────────────── plant card ───────────────────────── */
  function meter(label, tone) {
    const fill = h('i'), text = h('span');
    return { el: h('div.meter', h('span', label), bar(fill, tone), text), set(v, t) { frac(fill, v); put(text, 'text', t); } };
  }
  function buildPlant(el) {
    const r = VIEWS.plant;
    r.grow = meter('Growth', 'green'); r.nectar = meter('Nectar'); r.seed = meter('Next seed', 'blue');
    el.append(
      h('div.who', r.pic = h('div.pic.plant'), h('div.grow', r.gold = h('span.tag.gold', '✦ Golden'), r.blurb = h('p'))),
      r.grow.el, r.nectar.el, r.seed.el,
      h('div.acts', h('button.btn.plain', { 'data-a': 'compost' }, ic('leaf'), 'Compost')));
  }
  function showPlant(p) {
    const r = VIEWS.plant, s = species(p.sp);
    r.id = p.id;
    r.name = s.name;
    r.pic.replaceChildren(art(Q.speciesIcon(p.sp, 72, p.gold)));
    r.blurb.textContent = s.blurb;
    r.gold.hidden = !p.gold;
  }
  function tickPlant() {
    const r = VIEWS.plant, p = r.card(r.id);
    if (!p) return close();
    const grown = p.g >= 1, sips = Math.floor(p.nectar);
    put(e.pTitle, 'text', r.name);
    put(e.pSub, 'text', grown ? 'In full bloom' : 'Still growing · tap it in the garden to water');
    r.grow.set(p.g, Math.floor(unit(p.g) * 100) + '%');
    r.nectar.set(p.nectar / Q.nectarCap(p.sp), sips ? `${sips} ${sips > 1 ? 'sips' : 'sip'} ready` : grown ? 'refilling' : 'not yet');
    const need = Q.seedNeed();
    put(r.seed.el, 'hidden', !grown);
    if (grown) r.seed.set(p.pol / need, `${Math.min(p.pol, need)} / ${need} visits`);
  }

  /* ───────────────────────── almanac ───────────────────────── */
  // golden found = the engine says so (species().gold, should it ever tell) or one is growing right now
  const hasGold = (s) => !!s.gold || G.plants.some((p) => p.gold && p.sp === s.id);
  function buildAlmanac(el) {
    const r = VIEWS.almanac;
    r.tile = {};
    el.append(
      h('div.spot.box', r.pic = h('div.pic.plant'), h('div.grow', r.name = h('b.big'), r.blurb = h('p'),
        h('div.facts', r.f1 = h('span'), r.f2 = h('span'), r.f3 = h('span')))),
      r.grid = h('div.grid'));
  }
  function tickAlmanac() {
    const r = VIEWS.almanac, list = Q.species(), s = list.find((x) => x.id === r.sel) || list[0], gold = hasGold(s);
    const unknown = (t) => t.locked && !t.seen;       // after a new colony a flower can be locked again (its seed) and yet well known
    let found = 0;
    for (const t of list) {
      let x = r.tile[t.id];
      if (!x) {
        x = r.tile[t.id] = { sub: h('small'), star: ic('star') };
        r.grid.append(x.el = h('button.tile', { 'data-a': 'species', 'data-id': t.id }, plantPic(t.id), h('span', t.name), x.sub, x.star));
      }
      if (t.seen) found++;
      put(x.el, '.locked', unknown(t));
      put(x.el, '.sel', t === s);
      put(x.star, 'hidden', !hasGold(t));
      put(x.sub, 'text', unknown(t) ? `Level ${t.unlock}` : t.seen ? `${Q.fmt(t.seen)} grown` : 'Not grown yet');
    }
    put(e.pSub, 'text', `${found} of ${list.length} species grown`);
    const dark = unknown(s), look = s.id + dark + gold;
    if (r.look !== look) {                // the spotlight portrait: golden once that variant has been found
      r.look = look;
      r.pic.replaceChildren(art(Q.speciesIcon(s.id, 88, gold)));
      r.pic.firstChild.classList.toggle('sil', dark);
    }
    put(r.name, 'text', s.name);
    put(r.blurb, 'text', dark ? 'Nobody in Buzzville has seen one yet.' : s.blurb);
    put(r.f1, 'text', dark ? `Unlocks at level ${s.unlock}` : s.locked ? `Seed unlocks at level ${s.unlock}` : `Seed costs ${Q.fmt(s.seedCost)} honey`);
    put(r.f2, 'text', dark ? '' : `${Q.fmt(s.seen)} grown`);
    put(r.f3, 'text', gold ? '✦ Golden variant found' : '');
  }

  /* ───────────────────────── achievements table ───────────────────────── */
  function buildAch(el) {
    const r = VIEWS.ach;
    Object.assign(r, { filter: 'all', sort: 'near', row: {} });
    el.append(
      h('div.sum', r.count = h('b.num'), h('span.bar.grow', r.bar = h('i')),
        r.pick = h('select.pick', { 'aria-label': 'Sort order' },
          [['near', 'Closest'], ['reward', 'Richest'], ['tier', 'Easiest'], ['table', 'By theme']].map(([v, t]) => h('option', { value: v }, t)))),
      r.chips = h('div.chips', [['all', 'All'], ['done', 'Earned'], ['todo', 'In progress']].map(([id, label]) =>
        h('button.chip', { 'data-a': 'filter', 'data-id': id }, label, h('small')))),
      r.list = h('div'),
      r.none = h('p.none', 'Nothing here yet. The bees are working on it.'));
    r.pick.addEventListener('change', () => { r.sort = r.pick.value; showAch(); });
  }
  function achRow(a) {
    const x = { medal: h('span.medal'), name: h('b'), desc: h('p'), fill: h('i'), prog: h('span'), honey: h('span', Q.fmt(a.honey)), xp: h('span', Q.fmt(a.xp)) };
    x.el = h('div.arow.t' + a.tier, x.medal, h('div', x.name, x.desc, h('div.aprog', x.bar = bar(x.fill), x.prog)),
      h('div.arw', h('span.rw', ic('honeyS', 's'), x.honey), h('span.rw', ic('xpS', 's'), x.xp)));
    return x;
  }
  /* (re)order the table: on open, on a sort change, and when a trophy lands — never on a plain tick, so rows do not
     shuffle under a finger. Still-to-earn come first (by the chosen sort) and the earned follow, newest first; the filter
     chips only hide rows (CSS), so all three share this order. "By theme" keeps the designers' own order throughout. */
  function showAch() {
    const r = VIEWS.ach, list = Q.achievements(), pct = (a) => (a.hidden ? -1 : a.value / a.goal);
    const by = { near: (a, b) => pct(b) - pct(a), reward: (a, b) => b.honey - a.honey, tier: (a, b) => a.tier - b.tier }[r.sort];
    if (by) list.sort((a, b) => a.done - b.done || (a.done ? b.at - a.at : by(a, b)));
    tickAch();                              // rows are made and filled before they enter the page
    const order = list.map((a) => a.id).join();
    if (order !== r.order) { r.order = order; r.list.replaceChildren(...list.map((a) => r.row[a.id].el)); }
    if (newTrophies) { newTrophies = 0; badges(); }
  }
  const reward = (x, a) => { put(x.honey, 'text', Q.fmt(a.honey)); put(x.xp, 'text', Q.fmt(a.xp)); };
  function tickAch() {
    const r = VIEWS.ach, n = { all: 0, done: 0, todo: 0 };
    for (const a of Q.achievements()) {
      const x = r.row[a.id] || (r.row[a.id] = achRow(a)), secret = a.hidden && !a.done;
      n.all++; n[a.done ? 'done' : 'todo']++;
      put(x.el, '.done', a.done);
      put(x.medal, 'text', secret ? '?' : a.icon);
      put(x.name, 'text', secret ? '???' : a.name);
      put(x.desc, 'text', secret ? 'A secret. Keep poking around.' : a.desc);
      put(x.bar, 'hidden', a.done || secret);
      frac(x.fill, a.value / a.goal);
      put(x.prog, 'text', a.done ? `✓ Earned ${day(a.at)}` : secret ? '' : `${Q.fmt(a.value)} / ${Q.fmt(a.goal)}`);
      if (!a.done) reward(x, a);             // the prize grows with the hive until it is won
    }
    for (const c of r.chips.children) { put(c, '.on', c.dataset.id === r.filter); put(c.lastChild, 'text', n[c.dataset.id]); }
    put(r.list, 'className', 'f-' + r.filter);
    put(r.none, 'hidden', n[r.filter] > 0);
    put(r.count, 'text', `${n.done} / ${n.all}`);
    frac(r.bar, n.done / n.all);
    put(e.pSub, 'text', n.todo ? `${n.todo} still to earn` : 'Every single one. Wow.');
  }

  /* ───────────────────────── menu: settings · stats · save ───────────────────────── */
  const STAT = {
    honeyTotal: 'Honey made, all time', honeyHeld: 'Honey in the pot', trips: 'Bee trips', nectar: 'Nectar sipped', plantsGrown: 'Flowers grown from seed',
    plantsNow: 'Flowers in the garden', beesNow: 'Bees in the hive', beesHatched: 'Bees hatched', speciesFound: 'Species discovered',
    goldenFound: 'Golden flowers found', tickles: 'Flowers tickled', waters: 'Seedlings watered', rushes: 'Honey rushes', waspsShooed: 'Wasps shooed',
    waspsRobbed: 'Wasp robberies', butterflies: 'Butterflies tapped', rains: 'Rain showers', rainbows: 'Rainbows', nights: 'Nights seen',
    pondTaps: 'Pond splashes', frogTaps: 'Frog pokes', renames: 'Bees renamed', peps: 'Pep talks given', upgrades: 'Upgrade levels bought',
    hiveTier: 'Boxes added to the hive', level: 'Highest level', playMins: 'Time played', landArea: 'Plots of land', seedsFlown: 'Seeds flown',
    maxBeeLvl: 'Highest bee level', prestiges: 'Colonies founded', offlineMins: 'Time away', stars: 'Wishes made', composted: 'Plants composted',
    planted: 'Seeds planted by hand', sessions: 'Visits',
  };
  function buildMenu(el) {
    const r = VIEWS.menu;
    const slider = (key, label) => h('label.opt', h('span', label), h('input.slide', { type: 'range', min: 0, max: 1, step: .05, 'data-set': key }));
    const toggle = (key, label) => h('button.opt', { role: 'switch', 'data-a': 'toggle', 'data-id': key }, h('span', label), h('span.sw'));
    r.page = 'set'; r.stat = {};
    el.append(
      r.tabs = h('div.seg', [['set', 'Settings'], ['stats', 'Stats'], ['save', 'Save']].map(([id, label]) => h('button', { 'data-a': 'page', 'data-id': id }, label))),
      r.set = h('div', slider('sfx', 'Sound'), slider('music', 'Music'), toggle('cycle', 'Day & night'),
        h('div.opt', h('span', 'Pixel size'), r.px = h('div.seg', ['Auto', 'Chunky', 'Fine'].map((label, i) => h('button', { 'data-a': 'px', 'data-id': i }, label)))),
        toggle('motion', 'Reduce motion'), toggle('hints', 'Hints'),
        h('p.credits', 'Buzzville · every pixel drawn by code, every bee named by hand.'),
        h('claude-share')),       // the host page's own Share button, where it offers one; draws nothing elsewhere
      r.stats = h('dl.statlist'),
      r.save = h('div.save',
        h('h3', 'Export'), r.out = h('textarea.code', { readonly: true, 'aria-label': 'Save code' }),
        h('div.row', r.outMsg = h('small.grow', 'Keep this code somewhere safe.'), h('button.btn.sm', { 'data-a': 'copy' }, 'Copy')),
        h('h3', 'Import'), r.in = h('textarea.code', { placeholder: 'Paste a save code here', 'aria-label': 'Save code to load', spellcheck: 'false', autocapitalize: 'off' }),
        h('div.row', r.inMsg = h('small.grow', 'Loading replaces this garden.'), h('button.btn.sm', { 'data-a': 'load' }, 'Load')),
        h('h3', 'Start over'),
        h('div.row', r.word = h('input.field', { placeholder: 'Type RESET to confirm', 'aria-label': 'Type RESET to confirm', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' }),
          r.wipe = h('button.btn.red', { 'data-a': 'reset', 'aria-disabled': 'true' }, 'Reset'))));
    r.sliders = [...r.set.querySelectorAll('.slide')]; r.switches = [...r.set.querySelectorAll('[role=switch]')];
  }
  /* the save code is written when the Save page comes up (a menu reopened on that page included), not on every tick */
  function showMenu() {
    const r = VIEWS.menu;
    if (r.page === 'save') r.out.value = ACT.exportSave();
  }
  function tickMenu() {
    const r = VIEWS.menu, s = G.set;
    for (const b of r.tabs.children) put(b, '.on', b.dataset.id === r.page);
    put(r.set, 'hidden', r.page !== 'set');
    put(r.stats, 'hidden', r.page !== 'stats');
    put(r.save, 'hidden', r.page !== 'save');
    put(e.pSub, 'text', { set: 'Settings', stats: 'Everything the bees have ever done', save: 'Back up or move your garden' }[r.page]);
    if (r.page === 'set') {
      for (const i of r.sliders) { put(i, 'value', String(s[i.dataset.set])); put(i, '--f', Math.round(s[i.dataset.set] * 100) + '%'); }
      for (const o of r.switches) put(o, '@aria-checked', o.dataset.id === 'motion' ? !s.motion : !!s[o.dataset.id]);     // "Reduce motion" is motion off
      for (const b of r.px.children) put(b, '.on', +b.dataset.id === s.px);
    } else if (r.page === 'stats') {
      for (const k in G.stats) {
        let dd = r.stat[k];
        if (!dd) {
          const sp = k.startsWith('grown_') && species(k.slice(6));
          r.stats.append(h('dt', STAT[k] || (sp ? `${sp.name} grown from seed` : k)), dd = r.stat[k] = h('dd'));      // the flowers a garden starts with are not counted here
        }
        const v = k === 'level' ? Math.max(G.stats.level, G.level) : G.stats[k];
        put(dd, 'text', k.endsWith('Mins') ? span(v * 60) : Q.fmt(v));
      }
    }
  }

  /* ───────────────────────── feed: toasts · trophy pops · event banners · plant-mode banner · level-up band ───────────────────────── */
  function dismiss(el) {
    if (!el.isConnected || el.classList.contains('out')) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), calm() ? 0 : 200);
  }
  /* feed items leave by themselves; when one kind piles up the oldest gives way */
  function post(el, kind, max, ms) {
    const old = e.feed.querySelectorAll(`.${kind}:not(.out)`);
    if (old.length >= max) dismiss(old[0]);
    el.dataset.a = 'dismiss';
    e.feed.append(el);
    setTimeout(dismiss, ms, el);
  }
  const onToast = (t) => post(h('div.toast.' + (t.kind || 'info'), t.icon && h('span', t.icon), h('div', t.text)), 'toast', 3, 4200);
  function onAch(a) {
    post(h('div.pop.t' + a.tier, h('span.medal', a.icon), h('div.grow', h('small', 'Trophy unlocked'), h('b', a.name), h('p', a.desc)),
      h('div.arw', h('span.rw', ic('honeyS', 's'), '+' + Q.fmt(a.honey)), h('span.rw', ic('xpS', 's'), '+' + Q.fmt(a.xp)))), 'pop', 2, 4800);
    fx(e.hHoneyPill, 'pop');
    const row = VIEWS.ach.row && VIEWS.ach.row[a.id];
    if (row) reward(row, a);                 // its row keeps what was actually paid
    if (cur === 'ach') showAch(); else { newTrophies++; badges(); }
  }
  const EVENTS = {      // kind (+ "Off" where the ending is news) → icon, headline, line
    mote: ['star', 'Golden pollen drifting by · tap it!', 'Catch it for a Honey Rush'],      // no ending of its own: a catch brings 'rush', whose banner takes its place
    rush: ['star', 'Honey Rush · double honey!', 'Double honey while it lasts'],
    rain: ['rain', 'Rain · everything grows faster', 'The garden gets a free drink'],
    wasp: ['wasp', 'Wasp raid · tap it!', 'Tap the wasp to shoo it away'],
    rainbow: ['rainbow', 'A rainbow!', 'The rain has passed'],
    night: ['moon', 'Night falls', 'Moths and moonlight take over'],
    nightOff: ['sun', 'Good morning!', 'The garden stretches and yawns'],
  };
  function onEvent(v) {
    const t = EVENTS[v.on ? v.kind : v.kind + 'Off'];
    for (const old of e.feed.querySelectorAll('.ev.' + v.kind)) dismiss(old);     // e.g. the wasp alert ends with the wasp
    if (t) post(h('div.banner.ev.' + v.kind, ic(t[0]), h('div', h('b', t[1]), h('small', v.text || t[2]))), 'ev', 1, 4600);
    hud();
  }
  function onMode(m) {
    const s = m.plant && species(m.plant);
    planting = s ? s.id : null;
    e.planting.hidden = !s;
    if (!s) return;
    e.mArt.replaceChildren(plantPic(s.id));
    e.mName.textContent = `Planting ${s.name}`;
    badges();
    close();
  }
  const CONFETTI = ['#fff7e3', '#d05f45', '#6f9a48', '#78a9c8', '#8d74c9'];
  let levelTimer = 0;
  function onLevel(p) {
    const bits = [], line = (text, i, cls) => { const li = h('li' + (cls || ''), text); li.style.setProperty('--i', i); return li; };
    if (!calm()) for (let i = 0; i < 18; i++) {
      const c = h('i'), a = i * 2.4, d = 110 + 50 * (i % 4);
      c.style.cssText = `--x:${Math.round(Math.cos(a) * d * 1.8)}px;--y:${Math.round(Math.sin(a) * d * .7)}px;--r:${i * 77}deg;--c:${CONFETTI[i % 5]}`;
      bits.push(c);
    }
    e.lvlup.replaceChildren(h('div.conf', bits), h('small', 'Level up!'), h('div.big', 'Level ' + p.level), h('div.ttl', p.title),
      h('ul', p.unlocks.map((u, i) => line(u, i)), p.honey ? line(`+${Q.fmt(p.honey)} honey`, p.unlocks.length, '.rw') : null));
    e.lvlup.classList.remove('out');
    e.lvlup.hidden = false;
    clearTimeout(levelTimer);
    levelTimer = setTimeout(ACTS.unlevel, 3200);      // never in the way for longer than that; a tap sends it off sooner
    hud();
  }
  /* a whole new garden (reset, import, new colony): once `run` has swapped it in, the news of the old one leaves the feed —
     what `run` itself posted stays. Trophies travel with a new colony; otherwise their "not yet looked at" count starts over */
  function swap(run, trophies) {
    const old = e.feed.querySelectorAll('[data-a=dismiss]');
    if (!run()) return false;
    for (const el of old) el.remove();
    clearTimeout(levelTimer);
    e.lvlup.hidden = true;
    if (!trophies) { newTrophies = 0; badges(); }
    return true;
  }
  /* a tap in the garden: on a bee or a plant → its card, on the hive → the shop, on nothing (null) → whatever is open closes */
  function onSelect(s) {                 // quiet: the engine already made its own tap sound
    if (!s) return close();
    if (!s.peek) return open(s.type, s.id, true);
    if (cur === 'plant') open('plant', s.id, true);     // a first tap on a flower only tickles it: a plant card follows along, a bee card bows out, the big panels stay
    else if (cur === 'bee') close(true);                // …and leaves the flower marked, so the next tap on it opens its card
  }
  function onOffline(o) {
    if (!(o.honey >= 1)) return;
    if (e.title.hidden) return onToast({ text: `While you were away the hive made ${Q.fmt(o.honey)} honey`, icon: '🍯', kind: 'good' });
    e.tAway.hidden = false;
    e.tAwayFor.textContent = `Away for ${span(o.secs)}. Meanwhile, the hive made`;
    countUp(e.tAwayHoney, o.honey, '');
    countUp(e.tAwayXp, o.xp, ' XP');
  }

  /* ───────────────────────── input ───────────────────────── */
  const ACTS = {        // data-a="…" on any element → handler(data-id, element)
    start() {                                          // the whole title screen is the button
      if (!root.classList.contains('pre')) return;     // Enter on the focused Play button arrives twice
      ACT.start(); sfx('open');
      root.classList.remove('pre');
      inset();
      e.title.classList.add('out');
      setTimeout(() => { e.title.hidden = true; }, calm() ? 0 : 350);
    },
    tab: (id) => (cur === id ? close() : open(id)),
    close,
    fit() { ACT.fit(); sfx('tap'); if (cur === 'bee') tickBee(); },      // recentring stops a follow: an open bee card shows it at once
    dismiss: (id, el) => dismiss(el),
    unlevel() {
      clearTimeout(levelTimer);
      e.lvlup.classList.add('out');
      levelTimer = setTimeout(() => { e.lvlup.hidden = true; }, calm() ? 0 : 300);
    },
    yes: (id, el) => el.parentNode.done(true),
    no: (id, el) => el.parentNode.done(false),
    hatch: (id, el) => bought(ACT.hatch(), el),
    buy: (id, el) => bought(ACT.buy(id), el),
    plant(id, el) { if (!disabled(el) && ACT.plantMode(id)) sfx('tap'); else nope(el); },      // the engine answers with 'mode', which closes the panel
    unplant() { ACT.plantMode(null); sfx('tap'); },
    prestige: (id, el) => ask(el, 'Leave this garden behind and start a new colony?', 'Swarm!', () => { if (swap(() => ACT.prestige(), true)) close(); else nope(el); }),
    sort(key) {
      const r = VIEWS.bees;
      r.dir = r.sort === key ? -r.dir : key === 'name' || key === 'role' ? 1 : -1;      // words start A→Z, numbers biggest first
      r.sort = key; r.due = 0;
      tickBees(); sfx('tap');
    },
    bee: (id) => open('bee', +id),
    edit: () => editing(true),
    unedit: () => editing(false),
    pep(id, el) {
      if (ACT.pep(VIEWS.bee.id)) fx(VIEWS.bee.pic, 'pop'); else nope(el);
      tickBee();
    },
    follow(id, el) {                                   // a toggle. The camera also lets go by itself on a drag or a recentre
      const b = VIEWS.bee.id;
      if (ACT.follow(Q.following() === b ? 0 : b)) { sfx('tap'); fx(el, 'pop'); } else nope(el);
      tickBee();                                       // the button says so at once, not at the next tick
    },
    compost: (id, el) => ask(el.parentNode, 'Compost this plant for a little honey back?', 'Compost', () => {
      if (ACT.compost(VIEWS.plant.id)) { sfx('tap'); close(); } else nope(el);
    }),
    species(id) { VIEWS.almanac.sel = id; tickAlmanac(); sfx('tap'); },
    filter(id) { VIEWS.ach.filter = id; tickAch(); sfx('tap'); },
    page(id) { VIEWS.menu.page = id; showMenu(); tickMenu(); sfx('tap'); },
    toggle(key) { ACT.setting(key, !G.set[key]); tickMenu(); hud(); sfx('tap'); },
    px(i) { ACT.setting('px', +i); tickMenu(); sfx('tap'); },
    copy() {
      const r = VIEWS.menu, told = (ok) => { r.outMsg.textContent = ok ? 'Copied to the clipboard!' : 'Now copy the selected code by hand.'; };
      r.out.value = ACT.exportSave();        // the page may have been open for a while: copy the garden as it is now
      r.out.focus(); r.out.setSelectionRange(0, r.out.value.length);      // selected either way, so copying by hand is one more tap
      try { navigator.clipboard.writeText(r.out.value).then(() => told(true), () => told(false)); } catch { told(false); }
    },
    load(id, el) {
      const r = VIEWS.menu, code = r.in.value.trim();
      if (!code) return nope(r.in);
      ask(el.parentNode, 'Replace this garden with the pasted one?', 'Load it', () => {
        if (swap(() => ACT.importSave(code))) { r.in.value = ''; close(); onToast({ text: 'Garden loaded. Welcome back!', icon: '📦', kind: 'good' }); }
        else { r.inMsg.textContent = 'That code does not look right.'; nope(r.in); }
      });
    },
    reset(id, el) {
      const r = VIEWS.menu;
      if (disabled(el)) return nope(r.word);
      swap(() => ACT.reset());
      r.word.value = ''; el.setAttribute('aria-disabled', 'true');
      close(); onToast({ text: 'Fresh soil, fresh start.', icon: '🌱', kind: 'info' });
    },
  };
  /* a purchase attempt: cheer on success, shake the button when the engine says no */
  function bought(ok, el) {
    if (!ok) return nope(el);
    fx(el, 'pop'); fx(e.hHoneyPill, 'pop');      // the engine rings the till
    hud(); tickHive(); badges();
  }
  const KEYS = { h: 'hive', b: 'bees', a: 'almanac', t: 'ach', m: 'menu' };
  function onKey(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || !ev.key) return;
    const typing = /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName), k = ev.key.toLowerCase();
    if (root.classList.contains('pre')) { if (k === 'enter' || k === ' ') ACTS.start(); return; }
    if (k === 'escape') {                               // the nearest thing goes first: the text field, the panel, plant mode
      if (typing) { ev.target.blur(); if (ev.target === VIEWS.bee.input) editing(false); }
      else if (cur) close();
      else if (planting) ACTS.unplant();
    } else if (typing) return;
    else if (k === ' ') { if (!ev.target.closest?.('button, claude-share')) ev.preventDefault(); }      // Space presses a focused button or switch, as Enter does; anywhere else it does nothing (no page scroll)
    else if (ev.repeat) return;
    else if (k === 'f') ACTS.fit();
    else if (KEYS[k]) ACTS.tab(KEYS[k]);
  }

  /* ───────────────────────── pixel icons ─────────────────────────
     Each icon is a string map (rows split by spaces, one letter per pixel) painted once into a data-URL.
     12×12 for buttons and chips, 8×8 (…S) for inline prices, 16×16 for the level hexagon. */
  const INK = { k: '#3d2613', b: '#8a5a2b', o: '#d9860b', y: '#f7b824', l: '#ffdc6b', w: '#fff7e3', g: '#6f9a48', d: '#2f5d2f', r: '#d05f45',
    p: '#f3b0a6', s: '#78a9c8', c: '#9bb5a5', e: '#b8ad98', v: '#8d74c9' };
  const ICONS = {
    hive: '..kkkkkkkk.. .kwwwwwwwwk. .kkkkkkkkkk. .kcccccccck. .kwwwwwwwwk. .kcccccccck. .kwwwwwwwwk. .kwwkkkkwwk. .kcccccccck. kkkkkkkkkkkk .kb......bk. .kk......kk.',
    bee: '............ ...kk.kk.... ..kwwkwwk... ..kwwkwwk... ...kwkwk.... ..kkkkkkk... .kyykyykkkk. kkyykyykkwk. .kyykyykkkk. ..kkkkkkk... ...k.k.k.... ............',
    book: '............ .kkkk..kkkk. kwwwwkkwwwwk kwppwkkweewk kwpywkkwwwwk kwwgwkkweewk kwwgwkkwwwwk kwwwwkkweewk kwwwwkkwwwwk kkkkkkkkkkkk .bbbbbbbbbb. ............',
    trophy: '............ ..kkkkkkkk.. kkklyyyyokkk k.klyyyyok.k k.klyyyyok.k .kklyyyyokk. ...klyyok... ....kyok.... ....kyok.... ...kkyokk... ..kyyyyyyk.. ..kkkkkkkk..',
    gear: '....kkkk.... .kk.keek.kk. .kekkeekkek. ..keeeeeek.. kkkeekkeekkk keeek..keeek keeek..keeek kkkeekkeekkk ..keeeeeek.. .kekkeekkek. .kk.keek.kk. ....kkkk....',
    honey: '.....kk..... ....kyyk.... ....kyyk.... ...kylyyk... ...kylyyk... ..kyllyyyk.. .kyllyyyyok. .kylyyyyyok. .kylyyyyyok. .kyyyyyyook. ..kyyyoook.. ...kkkkkk...',
    honeyS: '...kk... ..kyyk.. ..kyyk.. .kylyyk. .kylyyk. .kyyyok. .kyyook. ..kkkk..',
    xp: '.....kk..... ....kvvk.... ....kvvk.... ...kvwvvk... .kkkvwvvkkk. kvvvwvvvvvvk kvvvvvvvvvvk .kkkvvvvkkk. ...kvvvvk... ....kvvk.... ....kvvk.... .....kk.....',
    xpS: '...kk... ..kvvk.. .kkvvkk. kvvwvvvk kvvvvvvk .kkvvkk. ..kvvk.. ...kk...',
    lockS: '..kkkk.. .kk..kk. .k....k. kkkkkkkk kyyyyyyk kyykkyyk kyyyyyyk kkkkkkkk',
    flower: '....kkkk.... ..kkyyyykk.. .kyykyykyyk. .kykkkkkkyk. kyykbbbbkyyk kykbbbobbkyk kykbbbbbbkyk kyykbbbbkyyk .kykkkkkkyk. .kyykyykyyk. ..kkyyyykk.. ....kkkk....',
    comb: '...kkkkkk... ..kyyyyyyk.. .kyllyyyyok. kyylyyyyyyok kyylyyyyyyok kyyyyvvyyyok kyyyyvvyyook kyyyyyyyyook .kyyyyyyook. ..kyoooook.. ...kkkkkk... ............',
    hex: '......kkkk...... ....kkyyyykk.... ..kkyyyyyyyykk.. .kyyllyyyyyyyyk. kyylyyyyyyyyyyok kyylyyyyyyyyyyok kyyyyyyyyyyyyyok kyyyyyyyyyyyyyok kyyyyyyyyyyyyyok kyyyyyyyyyyyyyok kyyyyyyyyyyyyook kyyyyyyyyyyyyook .kyyyyyyyyyyook. ..kkyyyyyyookk.. ....kkooookk.... ......kkkk......',
    fit: 'kkkk....kkkk kkkk....kkkk kk........kk kk........kk ....kkkk.... ....kyyk.... ....kyyk.... ....kkkk.... kk........kk kk........kk kkkk....kkkk kkkk....kkkk',
    close: '............ .kk......kk. .kkk....kkk. ..kkk..kkk.. ...kkkkkk... ....kkkk.... ....kkkk.... ...kkkkkk... ..kkk..kkk.. .kkk....kkk. .kk......kk. ............',
    back: '............ .......kk... ......kkk... .....kkk.... ....kkk..... ...kkk...... ...kkk...... ....kkk..... .....kkk.... ......kkk... .......kk... ............',
    pencil: '.........kk. ........kppk .......kykpk ......kyyyk. .....kyyyk.. ....kyyyk... ...kyyyk.... ..kyyyk..... .kwyyk...... .kwwk....... .kkk........ ............',
    star: '.....kk..... ....kllk.... ....kllk.... kkkkklykkkkk klllyyyyyyok .kklyyyyokk. ..klyyyyok.. ..klyyyyok.. .klyyooyyok. .klyokkoyok. .kkkk..kkkk. ............',
    bolt: '.......kkk.. ......kyyk.. .....kyyk... ....kyyk.... ...kyykkkk.. ..kyyyyyyk.. ..kkkkyyk... .....kyyk... ....kyyk.... ...kyyk..... ...kyk...... ...kk.......',
    eye: '............ ............ ............ ...kkkkkk... .kkwwsswwkk. kwwwskkswwwk kwwwskkswwwk .kkwwsswwkk. ...kkkkkk... ............ ............ ............',
    leaf: '........kkk. ......kkggk. ....kkgggdk. ...kgggdggk. ..kgggdgggk. ..kggdggggk. .kggdggggk.. .kgdgggkk... .kdgggk..... kkkkkk...... kk.......... ............',
    rain: '....kkkk.... ..kkwwwwkkk. .kwwwwwwwwwk kwwwwwwwwwwk kweeeeeeeeek .kkkkkkkkkk. ............ ..s...s...s. .ss..ss..ss. .s...s...s.. ............ ............',
    wasp: '.....kk..... ....kyyk.... ....kyyk.... ...kykkyk... ...kykkyk... ..kyykkyyk.. ..kyykkyyk.. .kyyykkyyyk. .kyyyyyyyyk. kyyyykkyyyyk kyyyyyyyyyyk kkkkkkkkkkkk',
    moon: '....kkkkk... ..kkllllk... .kllllkk.... .klllk...... klllk....... klllk....... klllk....... klllk.....k. .klllk...kk. .kllllkkklk. ..kkllllkk.. ....kkkk....',
    sun: '.....oo..... .o...oo...o. ..o......o.. ....kkkk.... ...kyyyyk... oo.kyllyk.oo oo.kyllyk.oo ...kyyyyk... ....kkkk.... ..o......o.. .o...oo...o. .....oo.....',
    rainbow: '............ ............ ...rrrrrr... ..rryyyyrr.. .rryggggyrr. .rygssssgyr. rrygs..sgyrr rygs....sgyr rygs....sgyr ............ ............ ............',
    wings: '............ .....kkkk... ...kkwwwwk.. ..kwwwwwwwk. ..kwwwwswwk. kk.kwwswwwk. ...kwwswwk.. .kk.kwswk... .....kwk.... ..kk..k..... ............ ............',
    baskets: '............ ...kkkkkk... ..kk....kk.. ..k......k.. kkkkkkkkkkkk kbybybybybyk .kybybybybk. .kbybybybyk. .kybybybybk. ..kbybybyk.. ..kkkkkkkk.. ............',
    nectar: '...kkkkkk... ...kbbbbk... ..kkkkkkkk.. .kyyyyyyyyk. .kylyyyyyok. .kylwwwwyok. .kylwwwwyok. .kylyyyyyok. .kyyyyyyyok. .kyyyyyyook. ..kkkkkkkk.. ............',
    soil: '............ ..kk....kk.. .kggk..kggk. .kgggkkgggk. ..kggggggk.. ...kkggkk... .....dd..... .....dd..... kkkkkddkkkkk kbbbbbbbbbbk kbbobbbbobbk kkkkkkkkkkkk',
    bloom: '....kkkk.... ...kppppk... .kkkppppkkk. kppkyyyykppk kppkyllykppk kppkyyyykppk .kkkppppkkk. ...kppppk... ....kkkk.... .....dd..... ....gdd..... .....dd.....',
    seeds: '............ .....kk..... ....kwbk.... ....kwbk.... ...kwbwbk... ...kwbwbk... ..kbwbwbbk.. ..kbwbwbbk.. ..kbwbwbbk.. ...kbwbbk... ....kkkk.... ............',
    super: '............ .kkkkkkkkkk. .kwwwwwwwwk. .kkkkkkkkkk. .kcccccccck. .kwwwwwwwwk. .kwwkkkkwwk. .kwwwwwwwwk. .kcccccccck. .kkkkkkkkkk. ............ ............',
    jelly: '............ .k...kk...k. kyk.kyyk.kyk kyk.kyyk.kyk kyykkyykkyyk kyyyyyyyyyyk kylyyyyyyyok kylyyyyyyyok kkkkkkkkkkkk kvvkyyyykvvk kkkkkkkkkkkk ............',
    pond: '............ ............ ...kkkkkk... .kksssssskk. kssswwsssssk ksswsssggssk kssssssggssk kssssssssssk .kksssssskk. ...kkkkkk... ............ ............',
    guard: '............ .kkkkkkkkkk. .ksssswwwwk. .ksssswwwwk. .ksssswwwwk. .kwwwwssssk. .kwwwwssssk. ..kwwwsssk.. ..kwwwsssk.. ...kwwssk... ....kwsk.... .....kk.....',
    larder: '....kkkk.... ..kkwwwwkk.. .kwwwkwwwwk. .kwwwkwwwwk. kwwwwkwwwwwk kwwwwkkkwwwk kwwwwwwwwwwk kwwwwwwwwwwk .kwwwwwwwwk. .kwwwwwwwwk. ..kkwwwwkk.. ....kkkk....',
    luck: '............ ..kkk..kkk.. .kgggkkgggk. .kggggggggk. .kggggggggk. ..kggggggk.. .kggggggggk. .kggggggggk. .kgggkkgggk. ..kkkdkkkk.. .....dk..... ....kk......',
  };
  function paintIcons() {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    let css = '';
    for (const name in ICONS) {
      const rows = ICONS[name].split(' ');
      c.width = rows[0].length; c.height = rows.length;       // resizing also wipes the canvas
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (INK[ch]) { g.fillStyle = INK[ch]; g.fillRect(x, y, 1, 1); } }));
      css += `.i-${name}{background-image:url(${c.toDataURL()})}`;
    }
    document.head.append(e.css = h('style', css));      // pic() adds the shared engine-drawn looks to it later
  }

  /* ───────────────────────── start-up ───────────────────────── */
  BUS.on('ready', () => {
    if (e.hud) { hudLevel = 0; hud(); badges(); return; }     // a second 'ready' (a whole new state) repaints; everything is already wired
    for (const el of root.querySelectorAll('[id]')) e[el.id] = el;
    paintIcons();
    [...e.title.querySelectorAll('.logo span')].forEach((s, i) => s.style.setProperty('--i', i));     // staggers the bobbing letters
    root.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-a]');
      if (t) ACTS[t.dataset.a](t.dataset.id, t);
    });
    root.addEventListener('input', (ev) => {
      const t = ev.target, r = VIEWS.menu;
      if (t.dataset.set) { ACT.setting(t.dataset.set, +t.value); tickMenu(); sfx('tap'); }
      else if (t === r.word) r.wipe.setAttribute('aria-disabled', t.value.trim().toUpperCase() !== 'RESET');
    });
    root.addEventListener('focusout', () => scrollTo(0, 0));      // iOS slides the page up for the keyboard and can leave it there
    e.panel.addEventListener('pointerdown', () => { held = true; });
    for (const up of ['pointerup', 'pointercancel']) addEventListener(up, () => { held = false; });
    addEventListener('keydown', onKey);
    addEventListener('resize', inset);
    BUS.on('hud', hud);
    BUS.on('tick', () => { if (cur) VIEWS[cur].tick(); badges(); warm(); });
    BUS.on('levelup', onLevel);
    BUS.on('ach', onAch);
    BUS.on('toast', onToast);
    BUS.on('select', onSelect);
    BUS.on('offline', onOffline);
    BUS.on('event', onEvent);
    BUS.on('mode', onMode);

    hud(); badges();
    const back = G.stats.sessions > 1 || G.stats.playMins >= 1;    // returning players get the slim card; 'offline' (if any) fills in its earnings
    e.title.classList.toggle('back', back);
    e.tPitch.textContent = back ? `Welcome back! Queen ${G.queen} kept the hive humming.` : 'A tiny garden that grows itself, one bee at a time.';
    e.tPlay.textContent = back ? 'Continue' : 'Play';
    if (back && G.set.hints && typeof DATA !== 'undefined') e.tTip.textContent = 'Tip: ' + DATA.tips[(Math.random() * DATA.tips.length) | 0];
    e.title.hidden = false;
  });

  return { open, close };
})();
