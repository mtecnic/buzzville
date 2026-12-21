/* Buzzville · audio — the whole soundscape, synthesised live with Web Audio (no samples). Defines AU. */
const AU = (() => {
  const PENT = [0, 2, 4, 7, 9];   // major pentatonic: any two notes sound fine together
  // timbres as partials [frequency ratio, level, decay ratio]
  const WOOD = [[1, 1, 1], [3.98, .22, .18]];                   // marimba bar
  const TINE = [[1, 1, 1], [6.27, .13, .09]];                   // kalimba tine
  const GLASS = [[1, 1, 1], [2.76, .3, .5], [5.4, .12, .22]];   // chime bar
  const CHORDS = [[0, 3, 7], [0, 3, 6], [-2, 1, 4], [-1, 2, 5], [-1, 1, 2]];   // pad voicings in scale degrees, sunny → dusky
  const MAX_VOICES = 90;          // polyphony ceiling: beyond it the garden's own chatter is shed (never a jingle or the answer to a tap)
  const rnd = Math.random;
  const pick = (n) => rnd() * n | 0;
  const unit = (v) => Math.max(0, Math.min(1, +v || 0));

  let ctx, master, sfxBus, musBus, hush, echo, lanes, noise, buzz, rainBuf, rainSrc, rainGain;
  let volS = 1, volM = 1, day = 1, mood = 1, wet = false, paused = false, grace = 0, dead = false;
  let out, job;                        // where the voice being built connects · the sound it belongs to
  let root = 57, rung = 2, walk = 3, timer = 0, nextBar = 0, bars = 0, voices = 0;   // voices = sources sounding now
  const music = { n: 1, nodes: [] };   // the music's job (n starts at 1 so it is never torn down)
  const last = {};                     // sfx name → time it last played
  const motif = [2, null, 4, null, null, 3, null, null];

  /** frequency of pentatonic degree d in the current key (5 degrees per octave, negatives allowed) */
  const hz = (d) => 440 * 2 ** ((root - 69 + 12 * Math.floor(d / 5) + PENT[(d % 5 + 5) % 5]) / 12);

  // ── voices ──────────────────────────────────────────────────────────────────────────────────
  /** start a source and tear its chain (and, with its last source, the sound's own nodes) down when it ends */
  function go(src, t0, t1, ...chain) {
    const j = job;
    j.n++;
    voices++;
    src.onended = () => {
      voices--;
      src.disconnect();
      for (const n of chain) n.disconnect();
      if (!--j.n) for (const n of j.nodes) n.disconnect();
    };
    src.start(t0);
    if (t1) src.stop(t1);
  }
  /** click-free envelope: rise over `a`, stay up until `hold`, then die away exponentially by `dur` */
  function env(t, dur, vol, a, hold) {
    const g = ctx.createGain(), p = g.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(vol, t + a);
    p.setValueAtTime(vol, t + Math.max(a, hold));
    p.exponentialRampToValueAtTime(vol * .001, t + dur);
    g.connect(out);
    return g;
  }
  /** one oscillator; f1 glides the pitch (chirps, slides); wave = type name or the soft `buzz` wave */
  function osc(t, f, dur, vol, f1 = 0, wave = 'sine', a = .004, hold = 0) {
    const o = ctx.createOscillator(), g = env(t, dur, vol, a, hold);
    if (wave === buzz) o.setPeriodicWave(buzz); else o.type = wave;
    o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g);
    go(o, t, t + dur, g);
  }
  /** struck bar/tine: the fundamental rings, the upper partials only colour the attack (none above 7 kHz — never shrill) */
  function note(t, f, dur, vol, timbre = WOOD) {
    for (const [r, v, d] of timbre) if (f * r < 7000) osc(t, f * r, dur * d, vol * v);
  }
  /** filtered noise burst; f1 sweeps the filter */
  function hiss(t, dur, vol, type, f, f1 = 0, q = .7, a = .004, hold = 0) {
    const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = env(t, dur, vol, a, hold);
    s.buffer = noise; s.loop = true;
    flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t);
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(flt).connect(g);
    go(s, t, t + dur, flt, g);
  }
  /** two detuned soft saws beat against each other: a furry insect/frog buzz without any filter */
  function bzz(t, f, dur, vol, f1, hold) {
    osc(t, f, dur, vol, f1, buzz, .015, hold);
    osc(t, f * 1.14, dur, vol, f1 * 1.14, buzz, .015, hold);
  }
  function cricket(t, f, vol) { for (let i = 0; i < 3; i++) osc(t + i * .05, f, .04, vol, 0, 'sine', .01); }
  function tweet(t, vol) {
    osc(t, 1900, .09, vol, 2900, 'sine', .01);
    osc(t + .09, 2750, .11, vol * .8, 2050, 'sine', .01);
  }

  // ── sound effects: name → [min seconds between plays, recipe(t, step, seconds since its last play), 1 = garden chatter] ──
  const SFX = {
    __proto__: null,   // so 'constructor' and friends are unknown names too
    sip: [.1, (t) => osc(t, hz(10 + pick(5)), .045, .03), 1],
    deposit: [.125, (t, step, gap) => {   // the music box: a counting step sweeps up and down the scale, no step wanders
      if (step == null) rung = Math.max(0, Math.min(7, rung + pick(5) - 2));
      else { const s = ((step | 0) % 14 + 14) % 14; rung = s > 7 ? 14 - s : s; }
      note(t, hz(rung + 2), .55, (.058 + rnd() * .014) * (gap < .3 ? .55 + gap * 1.5 : 1));   // a dense stream steps back a little
    }, 1],
    sprout: [.08, (t) => { osc(t, 320, .13, .08, 640); note(t + .07, hz(7), .3, .05, TINE); }, 1],
    bloom: [.12, (t) => { const d = 5 + pick(3); note(t, hz(d), .9, .065, GLASS); note(t + .09, hz(d + 2), 1.1, .055, GLASS); }, 1],
    seed: [.1, (t) => { osc(t, 420, .09, .065, 900); hiss(t + .02, .3, .036, 'bandpass', 900, 3200, 1.2, .05); }, 1],
    land: [.3, (t) => {
      osc(t, 120, .4, .18, 48);
      hiss(t, .25, .075, 'lowpass', 500, 120);
      for (let i = 0; i < 3; i++) note(t + .12 + i * .07, hz(10 + i * 2), .6, .03, GLASS);
    }],
    tickle: [.06, (t) => { const d = 8 + pick(3); note(t, hz(d), .2, .05, TINE); note(t + .07, hz(d + 1), .25, .05, TINE); }],
    water: [.08, (t) => { osc(t, 500, .09, .08, 1400); osc(t + .1, 700, .07, .045, 1700); }],
    tap: [.04, (t) => note(t, hz(7), .07, .05)],
    open: [.1, (t) => { note(t, hz(5), .16, .05, TINE); note(t + .06, hz(7), .22, .05, TINE); }],
    close: [.1, (t) => { note(t, hz(7), .14, .047, TINE); note(t + .06, hz(5), .2, .047, TINE); }],
    buy: [.1, (t) => { note(t, hz(0), .15, .073); note(t, hz(7), .25, .066, GLASS); note(t + .08, hz(10), .5, .073, GLASS); }],
    deny: [.15, (t) => { note(t, 185, .14, .085); note(t + .13, 147, .2, .085); }],
    hatch: [.25, (t) => { bzz(t, 180, .22, .055, 260, .12); osc(t + .16, 600, .2, .1, 1500); note(t + .32, hz(12), .35, .06, TINE); }],
    pep: [.3, (t) => { osc(t, 480, .45, .09, 1450, 'triangle', .03, .3); note(t + .4, hz(13), .3, .05, GLASS); }],
    levelup: [1, (t) => {   // da-da-da-DAAA: triad up to the octave, then the chord rings out
      [5, 7, 8, 10].forEach((d, i) => note(t + i * .11, hz(d), .5, .09, TINE));
      note(t + .5, hz(0), .8, .08);
      for (const d of [10, 12, 13]) note(t + .5, hz(d), 1.5, .06, GLASS);
    }],
    ach: [.6, (t) => {
      note(t, hz(8), .25, .11, TINE);
      note(t + .1, hz(10), .3, .11, TINE);
      note(t + .22, hz(8), 1.15, .07, GLASS);
      note(t + .22, hz(12), 1.15, .1, GLASS);
    }],
    rush: [.5, (t) => { for (let i = 0; i < 9; i++) note(t + i * .04, hz(7 + i), .3, .065, GLASS); }],
    wasp: [1, (t) => { bzz(t, 150, .2, .062, 165, .12); bzz(t + .25, 155, .55, .07, 185, .4); }],
    shoo: [.12, (t) => { osc(t, 400, .12, .14, 150); hiss(t, .06, .077, 'bandpass', 1500, 0, 1); note(t + .02, hz(5), .15, .046); }],
    rob: [.5, (t) => { osc(t, 494, .3, .09, 370, 'triangle', .02, .15); osc(t + .28, 370, .5, .09, 262, 'triangle', .02, .25); }],
    splash: [.2, (t) => { hiss(t, .4, .11, 'lowpass', 3000, 300); osc(t, 300, .12, .07, 900); osc(t + .12, 450, .1, .042, 1100); }],
    frog: [.3, (t) => { bzz(t, 190, .11, .055, 230, 0); bzz(t + .14, 240, .2, .06, 330, .1); }],
    butterfly: [.15, (t) => { [11, 13, 12].forEach((d, i) => note(t + i * .06, hz(d), .25, .05, TINE)); }],
    rainbow: [1.5, (t) => { [5, 7, 8, 10, 12, 13, 15].forEach((d, i) => note(t + i * .13, hz(d), 1.2, .07, GLASS)); }],
    gold: [.4, (t) => {   // a second, slightly sharp fundamental makes the bell shimmer
      note(t, hz(10), 1.3, .09, GLASS);
      osc(t, hz(10) * 1.006, 1.3, .058);
      note(t + .15, hz(13), .9, .042, GLASS);
    }],
    star: [.4, (t) => { note(t, hz(12), 1, .08, GLASS); note(t + .12, hz(14), 1.2, .07, GLASS); }],
    night: [1, (t) => { cricket(t, 3100, .03); cricket(t + .35, 3100, .03); }],
    day: [1, (t) => { tweet(t, .05); tweet(t + .3, .05); }],
    prestige: [3, (t) => {   // thump, a run up two octaves, a wide chord over a soft brassy swell, falling sparkles
      osc(t, 110, .5, .25, 55);
      for (let i = 0; i < 10; i++) note(t + i * .08, hz(i + 3), .5, .09);
      for (const d of [5, 7, 8, 10, 12]) note(t + .9, hz(d), 2.3, .06, GLASS);
      for (const d of [0, 3]) osc(t + .9, hz(d), 2, .05, 0, buzz, .15, 1.1);
      for (let i = 0; i < 6; i++) osc(t + 1.15 + i * .13, hz(15 - i), .45, .035);
    }],
    rename: [.15, (t) => {
      hiss(t, .05, .06, 'bandpass', 3000, 4500, 2);
      hiss(t + .07, .07, .06, 'bandpass', 4200, 2600, 2);
      osc(t + .15, 1200, .03, .04);
    }],
  };

  function sfx(name, o) {
    const s = SFX[name];
    if (!s || !ctx || !volS || (s[2] && voices > MAX_VOICES) || (ctx.state !== 'running' && performance.now() > grace)) return;
    const t = ctx.currentTime, gap = t - last[name];
    if (gap < s[0]) return;
    o = o || {};
    const pan = Math.max(-1, Math.min(1, +o.pan || 0));
    let vol = o.vol < 1 ? unit(o.vol) : 1;
    if (!vol) return;
    last[name] = t;
    job = { n: 0, nodes: [] };
    out = sfxBus;
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan * .8;
      p.connect(out);
      job.nodes.push(out = p);
      vol *= Math.SQRT2;   // equal-power panning sits 3 dB under an unpanned sound: make it up
    }
    if (vol !== 1) {
      const g = ctx.createGain();
      g.gain.value = vol;
      g.connect(out);
      job.nodes.push(out = g);
    }
    s[1](t + .02, o.step, gap);   // 20 ms ahead so the attack is never clipped by the audio thread's clock
  }

  // ── ambient music ───────────────────────────────────────────────────────────────────────────
  /** schedule one bar starting at t: evolving 8-step motif, a pad chord every other bar, key and tempo drifting. Returns its length. */
  function compose(t) {
    mood += (day - mood) * .3;
    const beat = .56 - .14 * mood + .02 * Math.sin(bars * .13);   // eighth note: ≈ 71 bpm by day, ≈ 54 by night, breathing a little
    if (bars && bars % 16 === 0) root = 52 + (root - 52 + (rnd() < .5 ? 7 : 5)) % 12;   // new key a fifth up or down, kept within E3…D#4 so no sfx climbs past 2.5 kHz
    hush.frequency.setTargetAtTime(1300 * 4 ** mood, t, 2);
    echo.delayTime.setTargetAtTime(beat * 1.5, t, 1);
    job = music;
    if (bars % 2 === 0) {
      const chord = CHORDS[Math.min(4, rnd() * 3 + (1 - mood) * 2.2 | 0)];
      out = hush;
      for (const d of chord) osc(t, hz(d) * (1 + (rnd() - .5) * .004), beat * 16 + 3, .012, 0, 'triangle', 1.6, beat * 15);
      note(t, hz(chord[0] - 5), 1.6, .032);
    }
    for (let k = 0; k < 2; k++) {   // the motif mutates two slots a bar: familiar from bar to bar, never a loop
      walk = Math.abs(walk + pick(7) - 3);
      if (walk > 9) walk = 18 - walk;
      motif[pick(8)] = rnd() < .2 + .2 * mood ? walk : null;
    }
    motif.forEach((d, i) => {
      if (d === null || rnd() > .85) return;
      out = lanes[pick(2)];
      note(t + i * beat + rnd() * .015, hz(d + (rnd() < .15 + .7 * mood ? 5 : 0)), 1.3, .026 + rnd() * .012, TINE);   // night sits an octave lower
    });
    out = musBus;   // wildlife skips the lowpass and the echo
    if (mood < .45 && rnd() < .3) {
      const f = 2900 + rnd() * 400, t0 = t + rnd() * beat * 5;
      for (let k = pick(3) + 2; k--;) cricket(t0 + k * .4, f, .013);
    } else if (mood > .6 && rnd() < .05) tweet(t + rnd() * beat * 6, .019);
    bars++;
    return beat * 8;
  }
  /** wakes once per bar, a quarter second before the next one is due */
  function tick() {
    const now = ctx.currentTime;
    if (nextBar - now < .3) { nextBar = Math.max(nextBar, now + .05); nextBar += compose(nextBar); }
    timer = setTimeout(tick, (nextBar - now - .25) * 1000);
  }

  // ── rain ────────────────────────────────────────────────────────────────────────────────────
  /** one looping bed at a time, faded in and out; a bed that is fading out is left to finish, and its end brings the next one if it rains again */
  function rainBed(t) {
    const on = wet && volS > 0;
    if (rainSrc) {
      if (rainGain && !on) {
        rainGain.gain.setTargetAtTime(0, t, .6);
        rainSrc.stop(t + 3);
        rainGain = null;
      }
      return;
    }
    if (!on) return;
    if (!rainBuf) {   // 2.5 s stereo loop: a hiss bed with thousands of tiny droplet bursts baked in
      const n = ctx.sampleRate * 2.5 | 0;
      rainBuf = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = rainBuf.getChannelData(c);
        for (let i = 0, drop = 0; i < n; i++, drop *= .97) {
          if (rnd() < .004) drop = .5 + rnd() * 1.5;
          d[i] = (rnd() * 2 - 1) * (1 + drop);
        }
      }
    }
    const src = rainSrc = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = rainGain = ctx.createGain();
    src.buffer = rainBuf; src.loop = true;
    hp.type = 'highpass'; hp.frequency.value = 500; lp.frequency.value = 4500;
    g.gain.value = 0;
    g.gain.setTargetAtTime(.016, t, 1);
    src.connect(hp).connect(lp).connect(g).connect(sfxBus);
    src.onended = () => {
      for (const n of [src, hp, lp, g]) n.disconnect();
      rainSrc = null;
      sync();
    };
    src.start(t);
  }

  // ── master chain & state ────────────────────────────────────────────────────────────────────
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.onstatechange = sync;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    // a gentle compressor glues the mix; the soft clipper behind it is the hard guarantee (|out| ≤ 0.81, clean below 0.5)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 8; comp.attack.value = .004; comp.release.value = .2;
    master = ctx.createWaveShaper();
    master.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = i / 512 - 1, a = Math.abs(x);
      return Math.sign(x) * (a < .5 ? a : .5 + .35 * Math.tanh((a - .5) / .35));
    });
    comp.connect(master).connect(ctx.destination);
    sfxBus = gain(volS, comp);
    musBus = gain(volM, comp);
    // music: plucks → two pan lanes → mood lowpass, with a dark feedback echo on the plucks only
    hush = ctx.createBiquadFilter();
    hush.frequency.value = 1300 * 4 ** mood;
    hush.connect(musBus);
    echo = ctx.createDelay(1);
    echo.delayTime.value = .63;
    const damp = ctx.createBiquadFilter();
    damp.frequency.value = 1800;
    echo.connect(damp).connect(gain(.3, hush)).connect(echo);
    lanes = [-.4, .4].map((p) => {
      const l = ctx.createStereoPanner();
      l.pan.value = p;
      l.connect(hush); l.connect(echo);
      return l;
    });
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
    buzz = ctx.createPeriodicWave(new Float32Array(12), Float32Array.from({ length: 12 }, (_, n) => n && n ** -1.5));
  }
  /** bring buses, the music scheduler and the rain bed in line with the current settings and context state */
  function sync() {
    if (!ctx) return;
    const t = ctx.currentTime;
    sfxBus.gain.setTargetAtTime(volS, t, .03);
    musBus.gain.setTargetAtTime(volM, t, .1);
    if (volM > 0 && !paused && ctx.state === 'running') { if (!timer) timer = setTimeout(tick); }   // not at once: a vol() right behind unlock() may still mute it
    else { clearTimeout(timer); timer = 0; }
    if (!volM) bars += bars & 1;   // the notes already scheduled ring out unheard; the music will come back on a chord
    rainBed(t);
  }

  return {
    unlock() {
      if (dead || (ctx && ctx.state === 'running')) return;
      try {
        if (!ctx) init();
        paused = false;
        grace = performance.now() + 500;   // sounds asked for while the context spins up still play
        ctx.resume().then(sync, () => {});
        sync();
      } catch { ctx = null; dead = true; }   // no usable Web Audio on this device: stay silent for good
    },
    sfx,
    vol(s, m) { volS = unit(s); volM = unit(m); sync(); },
    mood(d) { day = unit(d); },
    rain(on) { if (wet !== !!on) { wet = !!on; sync(); } },   // safe to call every frame
    pause(on) {
      paused = !!on;
      if (!ctx) return;
      (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
      sync();
    },
    get _ctx() { return ctx; },
    get _master() { return master; },
  };
})();
