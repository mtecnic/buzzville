/* Buzzville · engine API — queries (Q), actions (ACT), tap handling, boot and the frame loop */
const upCost = (id) => Math.round(CFG.UP[id].base * CFG.UP[id].mul ** G.up[id]);
const seedCost = (id) => Math.round(SP[id].cost * (1 + (G.stats.planted - (G.stats.planted0 || 0)) * .04));      // dearer with every seed sown by hand in this colony
const beeById = (id) => G.bees.find((b) => b.id === id);
const deny = () => { sfx('deny'); return false; };
let started = false;

/** draw a sprite generator into a px-sized square canvas (for the UI's portraits and icons) */
function icon(gen, px) {
  const s0 = gen(1), s = gen(Math.max(.15, Math.min(px / s0.w, px / s0.h) * .94)), c = document.createElement('canvas');
  c.width = c.height = px; c.style.cssText = `width:${px}px;height:${px}px;image-rendering:pixelated`;
  c.getContext('2d').drawImage(s.c, (px - s.w) >> 1, (px - s.h) >> 1);
  return c;
}

const Q = {
  xpNeed, levelTitle, fmt, beeCap, plantCap, beeXpNeed, seedNeed,
  nectarCap: (sp) => SP[sp].cap,
  rate: () => G.rate * 60,
  hatchCost: () => Math.round(12 * 1.16 ** Math.max(0, G.bees.length - 6)),
  upgrades: () => UPIDS.map((id) => {
    const u = CFG.UP[id], lvl = G.up[id], max = lvl >= u.max;
    return { id, name: DATA.upgrades[id].name, blurb: DATA.upgrades[id].blurb, lvl, max: u.max, cost: max ? null : upCost(id), unlock: u.lv, locked: G.level < u.lv, now: u.fx(lvl), next: max ? null : u.fx(lvl + 1) };
  }),
  species: () => SPIDS.map((id) => ({ id, name: DATA.species[id].name, blurb: DATA.species[id].blurb, unlock: SP[id].lv, locked: G.level < SP[id].lv, seen: G.seen[id] || 0, gold: !!G.seen['*' + id], seedCost: seedCost(id) })),
  achievements: () => DATA.achievements.map((a) => {     // honey, xp: what it paid once won (older saves: the tier's floor), else what it would pay now
    const done = !!G.ach[a.id], prize = done ? G.paid[a.id] || [CFG.ACH_HONEY[a.tier - 1], CFG.ACH_XP[a.tier - 1]] : achReward(a.tier);
    return { id: a.id, name: a.name, desc: a.desc, icon: a.icon, tier: a.tier, goal: a.goal, value: Math.floor(Math.min(a.goal, G.stats[a.stat] || 0)), done, at: G.ach[a.id] || 0, hidden: !!a.hidden, honey: prize[0], xp: prize[1] };
  }),
  beeRank: (b) => DATA.beeRanks[b.lvl - 1],
  beeThought(b) {       // changes every 20 s, stable in between
    const t = DATA.thoughts[(b.id * 7 + Math.floor(Date.now() / 20000)) % DATA.thoughts.length];
    return t.replace('{fav}', DATA.species[b.fav].name.toLowerCase()).replace('{queen}', G.queen);
  },
  beeIcon: (b, px) => icon((z) => ART.bee(z, b.gold ? 5 : KIND[b.role], 0, 1), px),
  speciesIcon: (id, px, gold) => icon((z) => ART.flora[id].head(z, 1, 0, true, !!gold), px),
  hiveIcon: (px) => icon((z) => ART.hive(z, G.up.super), px),
  following: () => cam.follow,      // id of the bee the camera is chasing, or 0
  canPrestige: () => G.level >= 15,
  prestigeGain: () => Math.max(1, Math.floor((G.level - 9) / 3)),
  nextUnlock() {
    for (let l = G.level + 1; l <= CFG.MAXLV; l++) {
      const s = SPIDS.find((id) => SP[id].lv === l), u = UPIDS.find((id) => CFG.UP[id].lv === l);
      if (s || u || CFG.FEATS[l]) return { level: l, text: s ? DATA.species[s].name : u ? DATA.upgrades[u].name : { 10: 'Shooting stars', 15: 'New Colony' }[l] || CFG.FEATS[l] };      // short: it has to fit the HUD
    }
    return null;
  },
};

const ACT = {
  start() { started = true; if (typeof AU !== 'undefined') { AU.unlock(); AU.vol(G.set.sfx, G.set.music); } return true; },
  hatch() {
    const c = Q.hatchCost();
    if (G.bees.length >= beeCap() || G.honey < c) return deny();
    G.honey -= c; G.stats.beesHatched++;
    const b = newBee(false), [x, y, z] = hivePt('door');
    puff(x, y, z, 10, '#fff3a0', 40, .8, 30); sfx('hatch'); say('hatch', { name: b.name }, '🐝', 'good');
    return true;
  },
  buy(id) {
    const u = CFG.UP[id];
    if (!u || G.level < u.lv || G.up[id] >= u.max || G.honey < upCost(id)) return deny();
    G.honey -= upCost(id); G.up[id]++; G.stats.upgrades++; sfx('buy');
    if (id === 'pond') {
      setPond(); tiles.clear();
      for (const p of [...G.plants]) if (pondAt(p.x, p.y) > .2) {       // the water rose over these: each drifts off as a seed to dry ground nearby
        const s = seedSpot(p, p.sp, 1.6);
        puff(p.x, p.y, 4, 6, '#d8ecf5', 26, .5, 80); removePlant(p);
        if (s) launchSeed(p.x, p.y, 8, s[0], s[1], p.sp, p.gold); else earn(seedCost(p.sp) * .25, true);
      }
      for (let i = seeds.length - 1; i >= 0; i--) { const s = seeds[i]; if (pondAt(s.tx, s.ty) > .2) { if (s.over) s.over.out = false; seeds.splice(i, 1); } }       // seeds in the air that would now land in it
      for (const p of G.plants) p.wet = Math.hypot(p.x - CFG.POND[0], p.y - CFG.POND[1]) < 150 + 40 * G.up.pond;
      spawnWildlife();
    }
    if (id === 'super') { const [x, y, z] = hivePt('roof'); puff(x, y, z, 14, '#ffffff', 60, 1, 60); }
    return true;
  },
  plantMode(sp) { mode.plant = sp && SP[sp] && G.level >= SP[sp].lv ? sp : null; BUS.emit('mode', { plant: mode.plant }); return !!mode.plant; },
  rename(id, name) {
    const b = beeById(id); name = String(name || '').trim().slice(0, 16);
    if (!b || !name || name === b.name) return false;
    b.name = name; G.stats.renames++; sfx('rename');
    return true;
  },
  pep(id) { const b = beeById(id); if (!b || b.pep > 0) return false; b.pep = 30; G.stats.peps++; sfx('pep'); return true; },
  follow(id) { cam.follow = id || 0; if (id) cam.auto = false; return true; },
  compost(id) {
    const p = G.plants.find((q) => q.id === id);
    if (!p) return false;
    puff(p.x, p.y, 6, 8, '#7d5433', 30, .6, 80); earn(seedCost(p.sp) * .25, true); removePlant(p); G.stats.composted++;
    return true;
  },
  setting(k, v) {
    G.set[k] = v;
    if (k === 'px') { psBoost = 0; resize(); }       // choosing a size also takes back any automatic coarsening
    if ((k === 'sfx' || k === 'music') && typeof AU !== 'undefined') AU.vol(G.set.sfx, G.set.music);
    return true;
  },
  exportSave: () => btoa(unescape(encodeURIComponent(JSON.stringify(pack())))),
  importSave(str) {
    let o;
    try { o = JSON.parse(decodeURIComponent(escape(atob(String(str).trim())))); } catch (e) { return false; }
    if (!o || o.v !== 1 || !Array.isArray(o.plants) || !Array.isArray(o.bees) || !Array.isArray(o.land)) return false;
    const back = pack();
    try { unpack(o); } catch (e) { return false; }       // refused before anything changed: the running garden is untouched
    let ok = true;
    try { buildWorld(); } catch (e) { ok = false; unpack(back); buildWorld(); }      // could not be built: back to the garden as it was
    enter();
    return ok;
  },
  reset() { const set = G.set; setState(freshState()); G.set = set; newGarden(); enter(); return true; },      // a fresh garden, the player's settings stay
  prestige() {          // the Queen swarms: fresh island, three veteran bees come along, Royal Combs boost everything
    if (!Q.canPrestige()) return false;
    const gain = Q.prestigeGain(), founders = [...G.bees].sort((a, b) => b.honey - a.honey).slice(0, 3), s = freshState();
    Object.assign(s, { combs: G.combs + gain, honeyTotal: G.honeyTotal, ach: G.ach, paid: G.paid, seen: G.seen, set: G.set, stats: G.stats, nid: G.nid });
    setState(s); G.stats.prestiges++; G.stats.planted0 = G.stats.planted;
    newGarden(founders); enter();
    sfx('prestige'); say('prestige', { name: G.queen, n: gain }, '👑', 'good');
    return true;
  },
  fit() { cam.auto = true; cam.follow = 0; return true; },
  deselect() { sel = null; return true; },
  /** CSS px the interface covers: top bar, dock, and an open panel on the right / at the bottom. The camera centres on what is left */
  inset(top, bottom, right, sheet) { Object.assign(pad, { t: +top || 0, b: +bottom || 0, r: +right || 0, s: +sheet || 0 }); return true; },
};
/** after any wholesale state swap: fresh caches, camera home, tell the UI, persist */
function enter() {
  sel = null; mode.plant = null; cam.auto = true; cam.follow = 0;
  resize();           // fresh sprite and tile caches, and the pixel size this state's settings ask for
  if (typeof AU !== 'undefined') { AU.rain(false); AU.vol(G.set.sfx, G.set.music); }       // no shower follows us across, and the volume is this state's
  BUS.emit('select', null); BUS.emit('mode', { plant: null }); BUS.emit('hud'); BUS.emit('tick');
  save();
}

/* ── taps ── */
function tapAt(bx, by, fine) {      // fine = a mouse or pen: a point, not a fingertip
  const hr = Math.max(fine ? 4 : 8, (fine ? 9 : 20) * dpr / ps), [wx, wy] = toWorld(bx, by);    // hr = the pointer's reach in buffer pixels
  for (const s of stars) { const [x, y] = starPos(s); if (Math.hypot(x - bx, y - by) < hr * 3) return wish(s); }
  let best = null, bd = (hr * 1.4) ** 2;
  for (const c of critters) {
    if (c.type === 'lady' || c.type === 'queen') continue;
    const d = (X(c.x) - bx) ** 2 + (Y(c.y, c.z + 3) - by) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  if (best) return tapCritter(best);
  if (mode.plant) return plantAt(wx, wy);
  let bee = null; bd = hr * hr;
  for (const b of G.bees) if (b.st !== 'rest') { const d = (X(b.x) - bx) ** 2 + (Y(b.y, b.z) - by) ** 2; if (d < bd) { bd = d; bee = b; } }
  const meet = () => { sel = bee; bee.boop = .4; sfx('tap'); BUS.emit('select', { type: 'bee', id: bee.id }); };
  const onBee = bee && bd < Math.max(3, (fine ? 5 : 7) * dpr / ps) ** 2;      // squarely on her, not just near
  const i = ART.hiveInfo(G.up.super), hx = X(CFG.HIVE[0]), hy = Y(CFG.HIVE[1], 0), onHive = Math.abs(bx - hx) <= i.w * Z / 2 + 2 && by <= hy + 2 && by >= hy - i.h * Z;
  for (const p of G.plants) {       // front-most plant whose bloom or stem is under the finger
    if (onHive && p.y < CFG.HIVE[1]) continue;       // drawn behind the hive: the hive is what was touched
    const f = ART.flora[p.sp], sx = X(p.x), gy = Y(p.y, 0), ty = Y(p.y, p.hs);
    if (Math.abs(sx - bx) > (f.headR + 30) * Z + hr || by > gy + hr + 10 * Z || by < ty - (f.headR + 120) * Z - hr) continue;      // nowhere near
    let hit = (sx - bx) ** 2 + (gy - 3 * Z - by) ** 2 <= hr * hr;        // the foot: all there is of a sprout
    if (!hit && !(f.h[1] && p.g < .1)) {                                 // else the drawn bloom (an oval the size of its sprite) or the stem
      const s = headSpr(p), rx = Math.max(hr * .9, s.w / 2), ry = Math.max(hr * .9, s.h / 2);
      hit = ((bx - (sx - s.ax + s.w / 2)) / rx) ** 2 + ((by - (ty - s.ay + s.h / 2)) / ry) ** 2 <= 1
        || (f.stemW > 0 && Math.abs(sx - bx) <= Math.max(hr * .5, f.stemW * Z) && by >= ty && by <= gy);
    }
    if (hit && (!best || p.y > best.y)) best = p;
  }
  // bees are small and everywhere, so a flower keeps its tap while it has something to give (a tickle, a drink) or is the marked one; else a bee squarely under the finger wins
  if (best) return onBee && best.tk > 0 && sel !== best ? meet() : tapPlant(best);
  if (onBee) return meet();
  if (onHive) { sel = null; sfx('tap'); return BUS.emit('select', { type: 'hive' }); }
  if (bee) return meet();           // near enough, with nothing bigger there
  if (pondAt(wx, wy) >= .3) return tapPond(wx, wy);
  sel = null; BUS.emit('select', null);
}
function tapPlant(p) {      // first tap: tickle or water (the card only peeks in if one is open) · tap the marked plant again: its card
  const again = sel === p;
  sel = p; BUS.emit('select', { type: 'plant', id: p.id, peek: !again });
  const [x, y, z] = perch(p);
  if (p.g < 1) {                // water a seedling
    if (p.tk > 0) return;
    p.tk = 2.5; p.g = Math.min(.999, p.g + .07); grown(p); G.stats.waters++;
    puff(p.x, p.y, p.hs + 14, 5, '#9fd4ee', 16, .5, 120); sfx('water');
  } else if (p.tk > 0) p.wig = .2;
  else {                        // tickle a bloom: a puff of pollen, a lick of honey
    p.tk = 8; p.wig = .4; G.stats.tickles++;
    earn(.5 * SP[p.sp].val * honeyMul()); addXp(1); pollinate(p, 1, null);
    puff(x, y, z, 6, '#ffd75a', 30, .7, 40); sfx('tickle');
  }
}
function tapCritter(c) {
  if (c.type === 'mote') {
    G.buff.rush = 30; G.stats.rushes++;
    for (const col of ['#ffe27a', '#ffffff', '#ffc93c']) puff(c.x, c.y, c.z, 8, col, 60, .9, 20);
    dropCritter(c); sfx('rush'); news('rush', true, 'rush');
  } else if (c.type === 'wasp') { if (c.st !== 'out') shooWasp(c); }
  else if (c.type === 'bfly') {
    if (c.cd <= 0) { c.cd = 20; G.stats.butterflies++; addXp(3 + G.level); sfx('butterfly'); puff(c.x, c.y, c.z, 6, '#ffffff', 26, .7, -10); }
    c.st = 'fly'; c.u = 1; c.tp = null;
  } else if (c.type === 'frog' && c.j <= 0) {
    G.stats.frogTaps++; sfx('frog');
    for (let i = 0; i < 20; i++) {      // hop to another spot on the shore
      const a = rnd(0, 6.283), d = rnd(20, 60 + 14 * G.up.pond), x = CFG.POND[0] + Math.cos(a) * d, y = CFG.POND[1] + Math.sin(a) * d, f = pondAt(x, y);
      if (f > .1 && f < .5) { Object.assign(c, { j: 1, fx: c.x, fy: c.y, tx: x, ty: y }); break; }
    }
  }
}
function wish(s) {
  stars.splice(stars.indexOf(s), 1); G.stats.stars++;
  earn(20 + G.rate * 30, true); addXp(15, true); sfx('star'); toast('You wished on a shooting star', '🌠', 'good');
}
function tapPond(x, y) {
  G.stats.pondTaps++; sfx('splash'); puff(x, y, 2, 8, '#d8ecf5', 34, .6, 110);
  if (ev.sprinkle > 0) return;
  ev.sprinkle = 5;              // a splash also waters the seedlings around the pond
  for (const p of G.plants) if (p.g < 1 && p.wet) { p.g = Math.min(.999, p.g + .05); grown(p); puff(p.x, p.y, p.hs + 10, 2, '#9fd4ee', 12, .4, 100); }
}
function plantAt(x, y) {
  const sp = mode.plant, cost = seedCost(sp);
  if (G.plants.length + seeds.length >= plantCap()) { if (ev.cap <= 0) { ev.cap = 4; say('cap', { n: plantCap() }, '🌱', 'info'); } return deny(); }
  if (G.honey < cost) { toast(`A ${DATA.species[sp].name} seed costs ${fmt(cost)} honey`, '🍯', 'warn'); return deny(); }
  if (!spotOk(x, y, sp, .07)) {
    if (ev.crowd <= 0) { ev.crowd = 3; toast(blocksView(x, y, sp) ? 'Too tall for that spot — it would hide the hive or the pond. Try further back or to the side' : 'No room right there — try a clear patch near the garden', '🌱', 'info'); }
    return deny();
  }
  G.honey -= cost; G.stats.planted++;
  sprout(sp, x, y, false);
}

/* ── time away: closed tab or hidden tab. Credits a share of the measured income and lets plants finish growing ── */
function away(secs) {
  if (secs < 20) return null;
  const eff = Math.min(secs, (2 + 2 * G.up.larder) * 3600), L = G.level, top = CFG.MAXLV;
  const honey = G.rate * eff * .5, xp = Math.min(G.xpRate * eff * .5, xpNeed(L) + xpNeed(Math.min(top, L + 1)) + xpNeed(Math.min(top, L + 2)));     // half pay, and at most three levels: a night away must not skip the game
  for (const p of G.plants) {
    if (p.g < 1) { p.g = Math.min(1, p.g + eff / SP[p.sp].grow); grown(p); if (p.g >= 1) matured(p, true); }
    p.nectar = p.g >= 1 ? SP[p.sp].cap : 0;
  }
  earn(honey, true); addXp(xp / xpMul(), true); G.stats.offlineMins += eff / 60;
  return { secs, honey, xp };
}

/* ── boot & loop ── */
let lastT = 0, saveT = 0, ambT = 9, hiddenAt = 0, bgNow = '';
function ambience(dt) {         // slow stuff: page colour follows the sky, music follows the light
  if ((ambT += dt) < 1.5) return;
  ambT = 0;
  const c = PX.mix(PX.mix(G.buff.rain > 0 ? '#e3e8ea' : '#fdfcf7', '#121733', 1 - light), '#f3b98c', 2.4 * light * (1 - light)), bg = `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;     // peach at dusk and dawn
  if (bg !== bgNow) document.body.style.backgroundColor = bgNow = bg;
  if (typeof AU !== 'undefined') AU.mood(light);
}
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - lastT) / 1000, dt = Math.min(.1, raw); lastT = t;
  if (!(dt > 0)) return;
  if (raw > 5) away(raw);       // the browser stopped drawing us for a while (covered window): credit the gap
  update(dt); updateCam(dt); render(); ambience(dt);
  if ((saveT += dt) > 15) { saveT = 0; save(); }
  if (settle > 0) settle--;     // the frames after a zoom or resize rebuild their caches: that is not the device being slow
  else slow = dt > .034 ? slow + dt : Math.max(0, slow - dt * .5);       // struggling device → chunkier pixels, fewer of them
  if (slow > 4 && psBoost < 3) { psBoost++; slow = 0; resize(); }
}
const ENGINE = {
  simulate,
  boot(hot) {
    let o = (hot && hot.v === 1 && hot.plants ? hot : null) || loadSaved();
    if (o) try { unpack(o); buildWorld(); } catch (e) {      // an unreadable save is set aside, not lost, and a fresh garden starts
      shelve(o); o = null;
    }
    if (!o) { setState(freshState()); newGarden(); }
    if (!o || Date.now() - G.t > 30 * 60e3) G.stats.sessions++;       // a visit, not a page reload
    const gone = o ? away((Date.now() - G.t) / 1000) : null;
    resize();
    cam.zi = 0; cam.zi = fitZoom(); Z = ZS[cam.zi]; useSprites(cam.zi); cam.x = (land.x0 + land.x1) / 2; cam.y = (land.y0 + land.y1) / 2 - 185;
    BUS.emit('ready');
    if (gone && gone.secs >= 60) BUS.emit('offline', gone);
    document.addEventListener('visibilitychange', () => {
      if (typeof AU !== 'undefined') AU.pause(document.hidden);
      if (document.hidden) { hiddenAt = Date.now(); save(); return; }
      const r = hiddenAt && away((Date.now() - hiddenAt) / 1000);
      if (r && r.secs > 120) say('offline', { n: fmt(r.honey) }, '🍯', 'good');
      hiddenAt = 0; lastT = performance.now();
    });
    window.addEventListener('pagehide', save);
    for (const k of ['pointerup', 'keydown']) window.addEventListener(k, () => { if (started && typeof AU !== 'undefined') AU.unlock(); }, true);      // iOS may park the audio after a tab switch: any touch wakes it
    window.addEventListener('keydown', (e) => {     // camera keys; the UI owns the letter shortcuts
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { cam.auto = false; cam.follow = 0; cam.x += d[0] * 40 / Z; cam.y += d[1] * 40 / (KY * Z); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { cam.auto = false; zoomTo(zNow() + 1); }
      else if (e.key === '-') { cam.auto = false; zoomTo(zNow() - 1); }
    });
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(pack);
    requestAnimationFrame((t) => { lastT = t; requestAnimationFrame(frame); });
  },
};
