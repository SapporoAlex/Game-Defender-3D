// Procedural audio for Defender: Hold the Line.
// Every sound effect and music cue is synthesised live with the Web Audio API: layered gunshots with
// room echo, sub-heavy explosions, distance muffling, mechanical foley, radio blips and cinematic
// stingers (braams, taiko hits, swelling chords) plus a looping victory anthem.
(function () {
  "use strict";
  let meter = null;
  let ctx = null, master, sfxBus, musicBus, verbIn, noiseBuf, brownBuf;
  let lastPlay = {};
  const ends = []; // end times of active sounds (voice cap)
  const MAX_VOICES = 56;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // note frequencies used by the music
  const N = { D1: 36.71, A1: 55, Bb1: 58.27, C2: 65.41, D2: 73.42, Eb2: 77.78, F2: 87.31, G2: 98, A2: 110, Bb2: 116.54, C3: 130.81, Cs3: 138.59, D3: 146.83, E3: 164.81, F3: 174.61, Fs3: 185, G3: 196, A3: 220, Bb3: 233.08, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392, A4: 440, Bb4: 466.16, C5: 523.25, D5: 587.33 };

  // init(): live audio. init(offlineCtx): render into an OfflineAudioContext (promo soundtrack);
  // returns a promise that resolves once the recorded samples are decoded
  function init(ext) {
    if (ext) {
      ctx = ext;
      lastPlay = {};
      ends.length = 0;
      return build();
    }
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return Promise.resolve();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve();
    ctx = new AC();
    return build();
  }
  function build() {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.22;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
    meter = ctx.createAnalyser(); // output level (debug / tests)
    meter.fftSize = 2048;
    comp.connect(meter);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.6;
    musicBus.connect(master);
    const verb = ctx.createConvolver();
    verb.buffer = impulse(2.8, 2.4);
    verbIn = ctx.createGain();
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.55;
    verbIn.connect(verb).connect(verbOut).connect(master);
    noiseBuf = makeNoise(false);
    brownBuf = makeNoise(true);
    return Promise.all([loadSample("fire", "assets/fire.mp3"), loadSample("boom", "assets/explosion.mp3")]);
  }

  // the original gunshot / explosion recordings (played through the same distance / pan / echo chain)
  const samples = {};
  function loadSample(key, url) {
    return fetch(encodeURI(url))
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
      .then((buf) => (samples[key] = buf))
      .catch(() => {}); // synthesised fallback stays in use
  }
  function smp(out, t, key, rate = 1, gain = 1) {
    const buf = samples[key];
    if (!buf) return 0;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(t);
    return buf.duration / rate;
  }

  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }
  function makeNoise(brown) {
    const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        l = (l + 0.02 * w) / 1.02;
        d[i] = l * 3.5;
      } else d[i] = w;
    }
    return b;
  }

  // output chain for one sound: volume -> (distance low-pass) -> pan -> bus, plus a reverb send
  function chain(o) {
    const g = ctx.createGain();
    g.gain.value = o.vol === undefined ? 1 : o.vol;
    let n = g;
    if (o.lp && o.lp < 18000) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      n.connect(f);
      n = f;
    }
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      n.connect(p);
      n = p;
    }
    n.connect(o.music ? musicBus : sfxBus);
    if (o.wet) {
      const s = ctx.createGain();
      s.gain.value = o.wet;
      n.connect(s).connect(verbIn);
    }
    return g;
  }

  function env(g, t, a, dur, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.005, dur));
  }
  // filtered noise burst
  function nz(out, t, dur, o = {}) {
    const s = ctx.createBufferSource();
    s.buffer = o.brown ? brownBuf : noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.type || "bandpass";
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.sweep || dur));
    f.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    env(g, t, o.a || 0.002, dur, o.peak === undefined ? 0.5 : o.peak);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }
  // oscillator with pitch glide
  function tone(out, t, dur, o = {}) {
    const s = ctx.createOscillator();
    s.type = o.type || "sine";
    s.frequency.setValueAtTime(o.f || 440, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.detune) s.detune.value = o.detune;
    const g = ctx.createGain();
    env(g, t, o.a || 0.002, dur, o.peak === undefined ? 0.3 : o.peak);
    let n = s;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpT || dur));
      f.Q.value = o.q || 0.7;
      n.connect(f);
      n = f;
    }
    n.connect(g).connect(out);
    s.start(t);
    s.stop(t + dur + 0.05);
  }
  const clack = (out, t, f, peak = 0.35) => {
    nz(out, t, 0.035, { type: "bandpass", f, q: 2.5, peak });
    tone(out, t, 0.03, { type: "triangle", f: f * 0.45, peak: peak * 0.3 });
  };

  // ---------------------------------------------------------------- sound effects
  const FX = {
    rifle(out, t) {
      if (samples.fire) return smp(out, t, "fire", rnd(0.96, 1.04), 0.6);
      const v = rnd(0.92, 1.08);
      nz(out, t, 0.045, { type: "highpass", f: 1900 * v, peak: 0.85 });
      nz(out, t, 0.17, { type: "lowpass", f: 1600 * v, f2: 260, peak: 0.95 });
      tone(out, t, 0.13, { f: 160 * v, f2: 42, peak: 0.85 });
      nz(out, t + 0.006, 0.4, { type: "bandpass", f: 650, q: 0.6, peak: 0.13 });
      clack(out, t + 0.03, 3200 * v, 0.05);
      return 0.45;
    },
    pistol(out, t) {
      if (samples.fire) return smp(out, t, "fire", rnd(1.12, 1.2), 0.5);
      const v = rnd(0.93, 1.07);
      nz(out, t, 0.035, { type: "highpass", f: 2400 * v, peak: 0.8 });
      nz(out, t, 0.11, { type: "lowpass", f: 2400 * v, f2: 450, peak: 0.8 });
      tone(out, t, 0.08, { f: 220 * v, f2: 70, peak: 0.6 });
      nz(out, t + 0.005, 0.3, { type: "bandpass", f: 900, q: 0.6, peak: 0.1 });
      return 0.35;
    },
    mg(out, t) { // 25mm / coax: heavier, chunkier
      if (samples.fire) return smp(out, t, "fire", rnd(0.8, 0.86), 0.7);
      const v = rnd(0.94, 1.06);
      nz(out, t, 0.06, { type: "highpass", f: 1400 * v, peak: 0.7 });
      nz(out, t, 0.28, { type: "lowpass", f: 1000 * v, f2: 140, peak: 1 });
      tone(out, t, 0.22, { f: 105 * v, f2: 34, peak: 0.95 });
      clack(out, t + 0.05, 1800, 0.08);
      return 0.5;
    },
    cannon(out, t) {
      if (samples.boom) return Math.max(smp(out, t, "boom", 0.85, 0.9), smp(out, t, "fire", 0.5, 0.6));
      nz(out, t, 0.09, { type: "highpass", f: 1200, peak: 0.9 });
      nz(out, t, 1.5, { type: "lowpass", f: 700, f2: 70, peak: 1, brown: true, sweep: 1.0 });
      tone(out, t, 1.0, { f: 62, f2: 22, peak: 1 });
      nz(out, t + 0.02, 2.2, { type: "bandpass", f: 320, q: 0.5, peak: 0.25 });
      clack(out, t + 0.9, 900, 0.18); // breech
      return 2.3;
    },
    eshot(out, t) { // enemy rifle (distance handled by the chain)
      if (samples.fire) return smp(out, t, "fire", rnd(0.85, 1.0), 0.6);
      const v = rnd(0.88, 1.06);
      nz(out, t, 0.04, { type: "highpass", f: 1600 * v, peak: 0.7 });
      nz(out, t, 0.15, { type: "lowpass", f: 1300 * v, f2: 240, peak: 0.85 });
      tone(out, t, 0.11, { f: 130 * v, f2: 40, peak: 0.7 });
      return 0.4;
    },
    eheavy(out, t) { // enemy tank gun / rocket launch
      if (samples.fire) return smp(out, t, "fire", 0.6, 0.8);
      nz(out, t, 0.07, { type: "highpass", f: 900, peak: 0.6 });
      nz(out, t, 1.1, { type: "lowpass", f: 600, f2: 80, peak: 1, brown: true });
      tone(out, t, 0.7, { f: 70, f2: 26, peak: 0.9 });
      return 1.3;
    },
    sniper(out, t) { // supersonic crack + long rolling echo across the field
      if (samples.fire) return smp(out, t, "fire", 0.75, 0.85);
      nz(out, t, 0.06, { type: "highpass", f: 2600, peak: 1 });
      nz(out, t, 0.2, { type: "lowpass", f: 2000, f2: 300, peak: 0.9 });
      tone(out, t, 0.16, { f: 140, f2: 38, peak: 0.8 });
      nz(out, t + 0.28, 0.5, { type: "lowpass", f: 900, f2: 200, peak: 0.25 });
      nz(out, t + 0.7, 0.8, { type: "lowpass", f: 600, f2: 150, peak: 0.12 });
      return 1.6;
    },
    explosion(out, t, o) {
      const k = clamp(o.size || 1, 0.4, 2.2);
      if (samples.boom) return smp(out, t, "boom", clamp(1.12 - 0.12 * k, 0.85, 1.1) * rnd(0.97, 1.03), 0.9);
      nz(out, t, 0.3, { type: "lowpass", f: 4000, f2: 500, peak: 0.75 });
      tone(out, t, 0.9 * k, { f: 72, f2: 24, peak: 1 });
      nz(out, t, 1.7 * k, { type: "lowpass", f: 1000, f2: 70, peak: 1, brown: true, sweep: 1.2 * k });
      nz(out, t + 0.04, 2.0 * k, { type: "bandpass", f: 260, q: 0.5, peak: 0.35 });
      for (let i = 0; i < 9 * k; i++) nz(out, t + rnd(0.05, 0.7 * k), rnd(0.02, 0.05), { type: "highpass", f: rnd(2000, 5000), peak: rnd(0.04, 0.2) });
      nz(out, t + 0.2, 1.2 * k, { type: "bandpass", f: 1900, q: 3, peak: 0.07 }); // falling debris
      return 2.4 * k;
    },
    hurt(out, t) { // you take a hit: body thump, impact, faint ringing
      tone(out, t, 0.25, { f: 95, f2: 40, peak: 0.9 });
      nz(out, t, 0.13, { type: "bandpass", f: 620, q: 0.9, peak: 0.6 });
      tone(out, t + 0.02, 1.0, { f: 3150, peak: 0.035, a: 0.05 });
      return 1.1;
    },
    vehHit(out, t) { // round striking armour
      for (const f of [410, 633, 917, 1388]) tone(out, t, rnd(0.35, 0.6), { type: "triangle", f: f * rnd(0.97, 1.03), peak: 0.12 });
      nz(out, t, 0.08, { type: "bandpass", f: 2200, q: 1.2, peak: 0.5 });
      tone(out, t, 0.2, { f: 80, f2: 40, peak: 0.6 });
      return 0.7;
    },
    impact(out, t) { // knifed / run over: thud, crunch, pained grunt
      tone(out, t, 0.22, { f: 115, f2: 48, peak: 0.95 });
      nz(out, t, 0.13, { type: "bandpass", f: 950, q: 1.4, peak: 0.7 });
      const g = ctx.createGain();
      g.connect(out);
      for (const [f, q] of [[640, 4], [1150, 5]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = f;
        bp.Q.value = q;
        bp.connect(g);
        const s = ctx.createOscillator();
        s.type = "sawtooth";
        s.frequency.setValueAtTime(150, t + 0.02);
        s.frequency.exponentialRampToValueAtTime(92, t + 0.32);
        const e = ctx.createGain();
        env(e, t + 0.02, 0.03, 0.32, 0.55);
        s.connect(e).connect(bp);
        s.start(t + 0.02);
        s.stop(t + 0.4);
      }
      return 0.5;
    },
    meleeHit(out, t) {
      tone(out, t, 0.18, { f: 120, f2: 55, peak: 0.85 });
      nz(out, t, 0.1, { type: "bandpass", f: 1100, q: 1.2, peak: 0.6 });
      tone(out, t, 0.3, { type: "triangle", f: 1240, peak: 0.06 });
      return 0.4;
    },
    whoosh(out, t) {
      nz(out, t, 0.28, { type: "bandpass", f: 450, f2: 1700, q: 1.6, a: 0.09, peak: 0.35 });
      return 0.3;
    },
    hitTick(out, t) { // hit marker
      tone(out, t, 0.05, { type: "triangle", f: 2350, peak: 0.06 });
      nz(out, t, 0.02, { type: "highpass", f: 5000, peak: 0.05 });
      return 0.06;
    },
    click(out, t) { // dry fire
      nz(out, t, 0.018, { type: "highpass", f: 3200, peak: 0.3 });
      clack(out, t + 0.012, 2600, 0.15);
      return 0.05;
    },
    reload(out, t, o) {
      const d = o.dur || 1.6;
      clack(out, t, 2400, 0.3); // mag release
      nz(out, t + 0.08, 0.2, { type: "bandpass", f: 1300, q: 1, a: 0.05, peak: 0.25 }); // mag slides out
      clack(out, t + 0.26, 1700, 0.3);
      nz(out, t + d * 0.5, 0.16, { type: "bandpass", f: 1100, q: 1, a: 0.05, peak: 0.2 });
      clack(out, t + d * 0.62, 900, 0.5); // fresh mag seated
      clack(out, t + d * 0.84, 2300, 0.4); // bolt back
      clack(out, t + d * 0.9, 1500, 0.45); // and home
      return d + 0.1;
    },
    swap(out, t) {
      nz(out, t, 0.18, { type: "bandpass", f: 1500, q: 0.7, a: 0.05, peak: 0.25 });
      clack(out, t + 0.13, 1250, 0.35);
      return 0.25;
    },
    grenade(out, t) { // pin out (ping), spoon, throw
      tone(out, t, 0.4, { f: 2750, peak: 0.12 });
      tone(out, t, 0.25, { f: 4150, peak: 0.05 });
      clack(out, t + 0.1, 1800, 0.2);
      nz(out, t + 0.14, 0.3, { type: "bandpass", f: 450, f2: 1600, q: 1.5, a: 0.1, peak: 0.3 });
      return 0.5;
    },
    mine(out, t) {
      tone(out, t, 0.12, { f: 140, f2: 70, peak: 0.6 });
      clack(out, t + 0.06, 1050, 0.35);
      tone(out, t + 0.24, 0.06, { type: "square", f: 1900, peak: 0.05, lp: 3000 });
      tone(out, t + 0.36, 0.06, { type: "square", f: 1900, peak: 0.05, lp: 3000 });
      return 0.45;
    },
    resupply(out, t) {
      nz(out, t, 0.25, { type: "bandpass", f: 1300, q: 0.6, a: 0.06, peak: 0.25 });
      clack(out, t + 0.12, 1600, 0.35);
      clack(out, t + 0.26, 1100, 0.35);
      nz(out, t + 0.3, 0.2, { type: "bandpass", f: 900, q: 0.8, a: 0.05, peak: 0.2 });
      clack(out, t + 0.45, 1900, 0.4);
      return 0.6;
    },
    heal(out, t) {
      [660, 990, 1320].forEach((f, i) => tone(out, t + i * 0.08, 0.7, { f, peak: 0.1, a: 0.01 }));
      tone(out, t, 0.9, { type: "triangle", f: 330, peak: 0.06, a: 0.15 });
      return 1.0;
    },
    radio(out, t, o) { // squelch + beeps (orders, reinforcements)
      nz(out, t, 0.08, { type: "bandpass", f: 2100, q: 0.9, peak: 0.22 });
      tone(out, t + 0.03, 0.07, { f: 1480, peak: 0.08 });
      if (o.double !== false) tone(out, t + 0.13, 0.07, { f: 1760, peak: 0.08 });
      nz(out, t + 0.2, 0.06, { type: "bandpass", f: 2400, q: 0.9, peak: 0.12 });
      return 0.3;
    },
    nvOn(out, t) { // electronics powering up
      tone(out, t, 0.55, { f: 500, f2: 3400, peak: 0.045, a: 0.05 });
      clack(out, t, 2000, 0.15);
      return 0.6;
    },
    nvOff(out, t) {
      tone(out, t, 0.4, { f: 3000, f2: 400, peak: 0.04 });
      clack(out, t, 1700, 0.15);
      return 0.45;
    },
    ui(out, t) {
      tone(out, t, 0.04, { f: 1250, peak: 0.06 });
      nz(out, t, 0.015, { type: "highpass", f: 4000, peak: 0.05 });
      return 0.05;
    },
    uiSelect(out, t) {
      tone(out, t, 0.12, { f: 880, f2: 1320, peak: 0.08, glide: 0.06 });
      tone(out, t, 0.3, { type: "triangle", f: 220, peak: 0.08 });
      return 0.3;
    },
    alarm(out, t) { // enemy drone inbound: two-tone warning
      for (let i = 0; i < 4; i++) tone(out, t + i * 0.2, 0.17, { type: "square", f: i % 2 ? 660 : 880, peak: 0.16, lp: 2400 });
      return 0.9;
    },
    droneLaunch(out, t) {
      tone(out, t, 0.9, { type: "sawtooth", f: 95, f2: 210, peak: 0.08, a: 0.1, lp: 1400 });
      nz(out, t, 0.7, { type: "bandpass", f: 700, f2: 1400, q: 1.2, a: 0.1, peak: 0.12 });
      return 1.0;
    },
    bombDrop(out, t) {
      clack(out, t, 700, 0.3);
      tone(out, t + 0.05, 1.0, { f: 1900, f2: 650, peak: 0.04, a: 0.1 });
      return 1.1;
    },
    javelin(out, t) { // soft-launch pop, then the flight motor roars away
      tone(out, t, 0.16, { f: 130, f2: 48, peak: 0.95 });
      nz(out, t, 0.22, { type: "lowpass", f: 1300, f2: 300, peak: 0.6 });
      nz(out, t + 0.32, 1.9, { type: "bandpass", f: 450, f2: 1600, q: 0.8, a: 0.04, peak: 0.85, brown: true });
      nz(out, t + 0.32, 1.5, { type: "highpass", f: 2800, a: 0.04, peak: 0.22 });
      return 2.3;
    },
    breach(out, t) { // enemy got past the line
      tone(out, t, 0.7, { type: "sawtooth", f: 110, peak: 0.12, lp: 700 });
      tone(out, t, 0.7, { type: "sawtooth", f: 104, peak: 0.1, lp: 700 });
      tone(out, t + 0.05, 0.4, { f: 70, f2: 35, peak: 0.6 });
      return 0.8;
    }
  };

  // ---------------------------------------------------------------- music cues
  function pad(t, freqs, dur, o = {}) {
    const out = chain({ music: true, vol: 1, wet: o.wet === undefined ? 0.6 : o.wet });
    for (const f of freqs) for (const dt of [-7, 7]) tone(out, t, dur, { type: o.type || "sawtooth", f, detune: dt, peak: o.peak || 0.05, a: o.a || 0.45, lp: o.lp || 1100, lp2: o.lp2, lpT: o.lpT });
  }
  function braam(t, root, dur, peak) {
    const out = chain({ music: true, vol: 1, wet: 0.5 });
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(140, t);
    f.frequency.exponentialRampToValueAtTime(1500, t + 0.28);
    f.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.06);
    g.gain.setValueAtTime(peak, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(out);
    for (const [m, d] of [[1, 0], [1, 9], [2, -6], [1.5, 4], [0.5, 0]]) {
      const s = ctx.createOscillator();
      s.type = m === 0.5 ? "square" : "sawtooth";
      s.frequency.value = root * m;
      s.detune.value = d;
      s.connect(f);
      s.start(t);
      s.stop(t + dur + 0.05);
    }
    tone(out, t, dur, { f: root / 2, peak: peak * 2.5, a: 0.05 }); // sub
  }
  function taiko(t, peak = 0.6) {
    const out = chain({ music: true, vol: 1, wet: 0.45 });
    tone(out, t, 0.75, { f: 98, f2: 44, peak });
    nz(out, t, 0.28, { type: "lowpass", f: 500, f2: 120, peak: peak * 0.55 });
  }
  function hat(t, peak = 0.03) {
    nz(chain({ music: true, vol: 1, wet: 0.15 }), t, 0.045, { type: "highpass", f: 7500, peak });
  }
  function pluck(t, f, peak = 0.06) {
    tone(chain({ music: true, vol: 1, wet: 0.3 }), t, 0.28, { type: "sawtooth", f, peak, lp: 3200, lp2: 350, lpT: 0.18 });
  }
  function brass(t, f, dur, peak = 0.06) {
    const out = chain({ music: true, vol: 1, wet: 0.55 });
    for (const d of [-6, 6]) tone(out, t, dur, { type: "sawtooth", f, detune: d, peak, a: 0.09, lp: 600, lp2: 2200, lpT: 0.25 });
  }
  function swell(t, dur, peak = 0.05) { // cymbal-ish rising wash
    nz(chain({ music: true, vol: 1, wet: 0.6 }), t, dur, { type: "highpass", f: 4500, a: dur * 0.8, peak });
  }
  const chord = (...k) => k.map((n) => N[n]);

  const CUES = {
    waveStart(t) {
      taiko(t, 0.7);
      taiko(t + 0.32, 0.5);
      braam(t, N.D2, 2.8, 0.13);
      hat(t + 0.64);
      hat(t + 0.8);
    },
    waveClear(t) {
      taiko(t, 0.45);
      pad(t, chord("D3", "A3", "D4", "Fs4"), 3.6, { peak: 0.08, a: 0.3, lp: 1800 });
      [N.A4, N.D5, N.Fs4 * 2].forEach((f, i) => tone(chain({ music: true, vol: 1, wet: 0.7 }), t + 0.25 + i * 0.18, 1.6, { f, peak: 0.07, a: 0.02 }));
    },
    bossIntro(t) {
      swell(t - 0.01, 0.9, 0.04);
      taiko(t, 0.8);
      taiko(t + 0.24, 0.6);
      taiko(t + 0.48, 0.7);
      braam(t, N.D2, 3.6, 0.15);
      braam(t + 0.01, N.Eb2, 3.6, 0.06); // dissonance
      braam(t + 2.0, N.A1, 3.2, 0.14);
      taiko(t + 2.0, 0.85);
    },
    bossDie(t) {
      taiko(t, 0.9);
      pad(t + 0.3, chord("D3", "Fs3", "A3", "D4"), 4.2, { peak: 0.05, a: 0.9, lp: 1800 });
      brass(t + 0.6, N.D4, 0.7, 0.05);
      brass(t + 1.3, N.A4, 2.4, 0.055);
      swell(t + 0.2, 1.4, 0.035);
    },
    levelClear(t) {
      [[chord("Bb2", "D3", "F3", "Bb3"), N.F4], [chord("C3", "E3", "G3", "C4"), N.G4], [chord("D3", "Fs3", "A3", "D4"), N.A4]].forEach(([c, top], i) => {
        const at = t + i * 0.75, last = i === 2;
        pad(at, c, last ? 3.6 : 0.85, { peak: 0.045, a: 0.08, lp: 2000 });
        brass(at, top, last ? 3.0 : 0.7, 0.05);
        taiko(at, last ? 0.85 : 0.6);
      });
      swell(t + 0.4, 1.2, 0.04);
    },
    fail(t) {
      pad(t, chord("D2", "A2", "D3", "F3"), 4.8, { peak: 0.06, a: 0.6, lp: 700 });
      tone(chain({ music: true, vol: 1, wet: 0.6 }), t + 0.4, 4.0, { type: "sawtooth", f: N.D3, f2: N.Cs3, glide: 3.5, peak: 0.04, a: 0.8, lp: 900 });
      taiko(t, 0.55);
      taiko(t + 1.4, 0.4);
    },
    victory(t) { // the moment you beat the last mission (the loop follows)
      taiko(t, 0.9);
      braam(t, N.D2, 2.2, 0.1);
      pad(t, chord("D3", "Fs3", "A3", "D4"), 2.4, { peak: 0.05, a: 0.1, lp: 2200 });
      brass(t, N.A4, 2.0, 0.06);
      swell(t, 1.6, 0.04);
    }
  };

  // ---- looping victory anthem: Dm - Bb - F - C, ostinato, taiko and a brass melody on alternate passes
  const LOOP = {
    bar: 2.0,
    chords: [chord("D3", "F3", "A3", "D4"), chord("Bb2", "D3", "F3", "Bb3"), chord("F2", "A2", "C3", "F3"), chord("C3", "E3", "G3", "C4")],
    melody: [[[N.A4, 2], [N.G4, 1], [N.F4, 1]], [[N.F4, 2], [N.D4, 2]], [[N.C5, 2], [N.A4, 1], [N.F4, 1]], [[N.G4, 3], [N.E4, 1]]]
  };
  let loopTimer = null, loopBus = null, loopNext = 0, loopBarIdx = 0;
  function scheduleBar(t, i, big) {
    const c = LOOP.chords[i % 4], beat = LOOP.bar / 4;
    pad(t, c, LOOP.bar + 0.15, { peak: big ? 0.045 : 0.035, a: 0.25, lp: big ? 1900 : 1500 });
    if (big) { // trailer weight: sub bass, extra drums, a braam at each phrase, melody on every pass
      tone(chain({ music: true, vol: 1, wet: 0.2 }), t, LOOP.bar, { f: c[0] / 2, peak: 0.16, a: 0.04 });
      taiko(t + beat * 1.5, 0.35);
      taiko(t + beat * 3, 0.4);
      taiko(t + beat * 3.75, 0.35);
      if (i % 4 === 0) braam(t, c[0] / 2, LOOP.bar * 1.4, 0.07);
      if (i % 4 === 3) swell(t + beat * 2, beat * 2, 0.035);
    }
    const arp = [c[0] * 2, c[2] * 2, c[3] * 2, c[2] * 2];
    for (let k = 0; k < 8; k++) pluck(t + k * beat * 0.5, arp[k % 4], 0.035);
    taiko(t, 0.6);
    taiko(t + beat * 2, 0.45);
    taiko(t + beat * 3.5, 0.3);
    for (let k = 0; k < 8; k++) hat(t + k * beat * 0.5, k % 2 ? 0.015 : 0.025);
    if (big ? i >= 2 : Math.floor(i / 4) % 2 === 1) {
      let at = t;
      for (const [f, b] of LOOP.melody[i % 4]) {
        brass(at, f, b * beat * 0.95, big ? 0.06 : 0.045);
        at += b * beat;
      }
    }
  }
  function loop(on) {
    if (!ctx) return;
    if (on) {
      if (loopTimer) return;
      loopBus = ctx.createGain();
      loopBus.connect(musicBus);
      loopNext = ctx.currentTime + 1.6; // after the victory stinger
      loopBarIdx = 0;
      loopTimer = setInterval(() => {
        while (loopNext < ctx.currentTime + 0.8) {
          const saved = musicBus;
          musicBus = loopBus; // route this bar through the loop's own fader
          scheduleBar(loopNext, loopBarIdx++);
          musicBus = saved;
          loopNext += LOOP.bar;
        }
      }, 200);
    } else if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
      const b = loopBus;
      b.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => b.disconnect(), 2500);
    }
  }

  // ---------------------------------------------------------------- public API
  // play(name, { vol, pan, dist, gap, delay, size, dur, wet })
  function play(name, o = {}) {
    if (!ctx || !FX[name]) return;
    const now = o.at !== undefined ? o.at : ctx.currentTime;
    const gap = o.gap === undefined ? 0.025 : o.gap;
    if (now - (lastPlay[name] || -9) < gap) return;
    while (ends.length && ends[0] < now) ends.shift();
    if (ends.length >= MAX_VOICES && !o.important) return;
    lastPlay[name] = now;
    let vol = o.vol === undefined ? 1 : o.vol, lp = 0, wet = o.wet === undefined ? 0.18 : o.wet;
    if (o.dist !== undefined) { // farther = quieter, duller, more echo
      vol *= 1 / (1 + o.dist / 30);
      lp = 15000 * Math.exp(-o.dist / 70) + 450;
      wet = Math.max(wet, clamp(o.dist / 160, 0.15, 0.85));
    }
    if (vol < 0.004) return;
    const t = now + (o.delay || 0) + 0.005;
    const out = chain({ vol, pan: o.pan, lp, wet });
    const len = FX[name](out, t, o) || 0.5;
    ends.push(t + len);
    ends.sort((a, b) => a - b);
  }
  function music(name, at) {
    if (!ctx || !CUES[name]) return;
    CUES[name]((at !== undefined ? at : ctx.currentTime) + 0.03);
  }
  // offline: lay the victory anthem down as a music bed between t0 and t1 (seconds)
  function scheduleLoop(t0, t1, gain = 1, big = false) {
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(gain, t0);
    bus.gain.setValueAtTime(gain, Math.max(t0, t1 - 1.5));
    bus.gain.linearRampToValueAtTime(0.0001, t1);
    bus.connect(musicBus);
    const saved = musicBus;
    musicBus = bus;
    for (let t = t0, i = 0; t < t1; t += LOOP.bar, i++) scheduleBar(t, i, big);
    musicBus = saved;
  }

  // ---------------------------------------------------------------- continuous voices
  // engine(kind): diesel engine + track clatter. set({ rpm 0..1, load 0..1, vol, pan, dist })
  function engine(kind = "tank") {
    if (!ctx) return null;
    const heavy = kind === "tank";
    const base = heavy ? 26 : 34, span = heavy ? 34 : 44;
    const out = ctx.createGain();
    out.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 18000;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    out.connect(lp);
    if (pan) lp.connect(pan).connect(sfxBus);
    else lp.connect(sfxBus);
    const send = ctx.createGain();
    send.gain.value = 0.12;
    lp.connect(send).connect(verbIn);
    // firing pulses: harmonics through a low-pass, amplitude-modulated at the cylinder rate
    const tonef = ctx.createBiquadFilter();
    tonef.type = "lowpass";
    tonef.Q.value = 1.2;
    const pulse = ctx.createGain();
    pulse.gain.value = 0.55;
    tonef.connect(pulse).connect(out);
    const oscs = [];
    for (const [m, type, g] of [[1, "sawtooth", 0.5], [2, "sawtooth", 0.25], [0.5, "square", 0.35], [3.02, "triangle", 0.1]]) {
      const o = ctx.createOscillator();
      o.type = type;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(tonef);
      o.start();
      oscs.push([o, m]);
    }
    const am = ctx.createOscillator();
    am.type = "sine";
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.35;
    am.connect(amDepth).connect(pulse.gain);
    am.start();
    // exhaust / mechanical rumble
    const rum = ctx.createBufferSource();
    rum.buffer = brownBuf;
    rum.loop = true;
    const rumF = ctx.createBiquadFilter();
    rumF.type = "bandpass";
    rumF.Q.value = 0.7;
    const rumG = ctx.createGain();
    rumG.gain.value = 0.5;
    rum.connect(rumF).connect(rumG).connect(out);
    rum.start(0, Math.random() * 1.5);
    // track clatter: bright noise chopped by a square LFO whose rate follows ground speed
    const clk = ctx.createBufferSource();
    clk.buffer = noiseBuf;
    clk.loop = true;
    const clkF = ctx.createBiquadFilter();
    clkF.type = "bandpass";
    clkF.frequency.value = heavy ? 1500 : 1900;
    clkF.Q.value = 1.5;
    const clkG = ctx.createGain();
    clkG.gain.value = 0;
    const gate = ctx.createGain();
    gate.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.type = "square";
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.5;
    lfo.connect(lfoG).connect(gate.gain);
    lfo.start();
    clk.connect(clkF).connect(gate).connect(clkG).connect(out);
    clk.start(0, Math.random() * 1.5);
    let alive = true;
    const T = 0.08;
    return {
      set(o) {
        if (!alive) return;
        const now = o.at !== undefined ? o.at : ctx.currentTime, rpm = clamp(o.rpm || 0, 0, 1), load = clamp(o.load || 0, 0, 1);
        const f = base + span * rpm;
        for (const [osc, m] of oscs) osc.frequency.setTargetAtTime(f * m, now, T * 1.5);
        am.frequency.setTargetAtTime(f * 0.5, now, T);
        tonef.frequency.setTargetAtTime(180 + 900 * rpm + 500 * load, now, T);
        rumF.frequency.setTargetAtTime(90 + 260 * rpm, now, T);
        rumG.gain.setTargetAtTime(0.35 + 0.5 * load, now, T);
        lfo.frequency.setTargetAtTime(2 + 9 * clamp(o.speed || 0, 0, 1), now, T);
        clkG.gain.setTargetAtTime(0.22 * clamp(o.speed || 0, 0, 1), now, T);
        let vol = o.vol === undefined ? 1 : o.vol, cut = 18000;
        if (o.dist !== undefined) {
          vol *= 1 / (1 + o.dist / 18);
          cut = 12000 * Math.exp(-o.dist / 45) + 300;
        }
        out.gain.setTargetAtTime(vol * 0.32, now, T * 2);
        lp.frequency.setTargetAtTime(cut, now, T);
        if (pan) pan.pan.setTargetAtTime(clamp(o.pan || 0, -1, 1), now, T);
      },
      stop(at) {
        if (!alive) return;
        alive = false;
        const now = at !== undefined ? at : ctx.currentTime;
        out.gain.setTargetAtTime(0, now, 0.15);
        if (at !== undefined) return; // offline render: the context ends on its own
        setTimeout(() => {
          for (const [osc] of oscs) osc.stop();
          am.stop(); lfo.stop(); rum.stop(); clk.stop();
          lp.disconnect(); send.disconnect();
        }, 1200);
      }
    };
  }

  // turret(): electric traverse motor whine + gear grind. set({ speed 0..1, vol })
  function turret() {
    if (!ctx) return null;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(sfxBus);
    const m1 = ctx.createOscillator(), m2 = ctx.createOscillator();
    m1.type = "sawtooth";
    m2.type = "square";
    const mf = ctx.createBiquadFilter();
    mf.type = "bandpass";
    mf.Q.value = 3;
    const mg = ctx.createGain();
    mg.gain.value = 0.22;
    m1.connect(mf);
    m2.connect(mf);
    mf.connect(mg).connect(out);
    const g = ctx.createBufferSource();
    g.buffer = noiseBuf;
    g.loop = true;
    const gf = ctx.createBiquadFilter();
    gf.type = "bandpass";
    gf.frequency.value = 900;
    gf.Q.value = 2;
    const gg = ctx.createGain();
    gg.gain.value = 0.25;
    g.connect(gf).connect(gg).connect(out);
    m1.start(); m2.start(); g.start(0, Math.random());
    let alive = true;
    return {
      set(o) {
        if (!alive) return;
        const now = o.at !== undefined ? o.at : ctx.currentTime, sp = clamp(o.speed || 0, 0, 1);
        m1.frequency.setTargetAtTime(110 + 170 * sp, now, 0.05);
        m2.frequency.setTargetAtTime(221 + 341 * sp, now, 0.05);
        mf.frequency.setTargetAtTime(400 + 900 * sp, now, 0.05);
        gf.frequency.setTargetAtTime(700 + 600 * sp, now, 0.05);
        // fades in fast when the turret starts moving, winds down a little slower
        out.gain.setTargetAtTime((o.vol === undefined ? 1 : o.vol) * 0.28 * Math.min(1, sp * 1.6), now, sp > 0.02 ? 0.03 : 0.09);
      },
      stop(at) {
        if (!alive) return;
        alive = false;
        out.gain.setTargetAtTime(0, at !== undefined ? at : ctx.currentTime, 0.1);
        if (at !== undefined) return;
        setTimeout(() => { m1.stop(); m2.stop(); g.stop(); out.disconnect(); }, 800);
      }
    };
  }

  // peak output level over the last ~40 ms (0..1), for debugging
  function level() {
    if (!meter) return 0;
    const d = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(d);
    let m = 0;
    for (const v of d) m = Math.max(m, Math.abs(v));
    return m;
  }

  window.SFX = { init, play, music, loop, scheduleLoop, level, engine, turret, names: () => Object.keys(FX), cues: () => Object.keys(CUES), get ctx() { return ctx; } };
})();
