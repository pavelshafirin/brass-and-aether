// Synthesized sound effects (Web Audio): no audio files needed. The music (music.js) plays through the same mix.
//
// The mix: every sound goes through its own small strip (gain, optional distance low-pass, stereo pan, reverb send)
// into one of three buses with their own saved volumes:
//   sfx    the battlefield: weapons, impacts, deaths, construction, abilities (positional: SFX.at)
//   ui     the interface: unit voices, notifications, alarms, clicks
//   music  music.js
// sfx and ui share a limiter so a big battle gets denser instead of louder; the music joins after it (so gunfire never
// makes the music pump) and a soft clipper ends the chain. A short reverb (a generated impulse response) gives
// the dry synthesis some air.
//
// Everything is written against a "rig" (makeRig(ctx)), so the same code renders into an OfflineAudioContext for the
// measurements in dev/audio.html.
"use strict";
const SFX = (() => {
  const DATA = (typeof window !== "undefined" && window.GAME_DATA) || { units: {}, buildings: {} };
  // slider positions 0..1 per bus, saved; the gain is REF * pos^1.5 (so the middle of the slider is useful)
  const DEFAULT = { sfx: 0.6, ui: 0.6, music: 0.5 }, VOL = Object.assign({}, DEFAULT);
  const VOL_KEY = { sfx: "ba_vol", ui: "ba_vol_ui", music: "ba_vol_music" };
  for (const b in VOL) { try { const v = parseFloat(localStorage.getItem(VOL_KEY[b])); if (!isNaN(v)) VOL[b] = Math.min(1, Math.max(0, v)); } catch (e) { } }
  // set with `node dev/audio.js mix`: a big battle at about -20 LUFS, its music some 8 dB under it
  const REF = { sfx: 2.8, ui: 2.0, music: 0.34 };
  const busGain = (b, v) => REF[b] * Math.pow(v === undefined ? VOL[b] : v, 1.5);

  // ---- voice limiting ----
  // the shortest time between two plays of the same sound, in seconds (default 0.03)
  const MIN_GAP = { flame: 0.12, mg: 0.05, sniper: 0.05, rifle: 0.035, gatling: 0.05, autocannon: 0.04, melee: 0.06, boom: 0.04, grenade: 0.05, rocket: 0.05, cannon: 0.05, mortar: 0.06, wrench: 0.12,
    atk_walker: 0.1, atk_spider: 0.06, atk_mite: 0.04, atk_sprig: 0.05, atk_sentinel: 0.06, atk_thornweaver: 0.05, atk_gyro: 0.08, atk_dreadnought: 0.08, atk_archer: 0.04, atk_tower: 0.12, atk_cannontower: 0.1, atk_watcher: 0.08, glimmer: 0.08, dragonfire: 0.12, breath: 0.12,
    thorn: 0.04, acid: 0.06, spore: 0.05, bite: 0.05, gore: 0.06, sting: 0.04, talon: 0.06, stomp: 0.1, chain: 0.05, arc: 0.06, lightning: 0.1, bolt: 0.08, heal: 0.25, blade: 0.05,
    die_infantry: 0.07, die_fey: 0.07, die_beast: 0.07, die_mech: 0.06, die_air: 0.08, build_concord: 0.09, build_court: 0.12, klaxon: 0.1,
    error: 0.15, poor: 0.3, supply: 1.5, command: 0.05, click: 0.03, alarm_base: 2, alarm_army: 2, ping: 0.3, good: 0.25 };
  // how many of one sound may ring at once (default 4), and of everything on the battlefield
  const POLY = { cannon: 3, boom: 5, flame: 3, dragonfire: 2, breath: 2, rocket: 3, mortar: 2, bolt: 2, sniper: 3, atk_dreadnought: 2, atk_landship: 2, atk_tower: 4, atk_cannontower: 2, die_building: 2, die_grove: 2, die_mech: 3,
    stomp: 2, lightning: 2, heal: 2, build_concord: 2, build_court: 2, entangle: 2 };
  const MAX_SFX = 22;
  // battlefield sounds that tell the music a fight is on (SFX.at): weapons, impacts and deaths
  const CALM = /^(b_|build_|heal|morph|mitedrop|takeoff|sacrifice|bloomheal|ward$|mark|blink|place)/;

  let live = null;                 // the rig on the real AudioContext
  const last = {}, active = [];
  let voiceEnd = 0, voiceKind = "", voiceT = 0, readyT = 0;

  // ---- impulse response for the reverbs: decaying noise that darkens as it dies, a few early echoes at the front ----
  function makeIR(ctx, secs, bright) {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n, a = Math.max(0.02, (bright || 0.5) * (1 - x * 0.85));       // the low-pass closes over the tail
      lp += a * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - x, 1.5) * Math.exp(-x * 4.2) * Math.min(1, i / (sr * 0.004));
    }
    for (let k = 0; k < 6; k++) { const at = Math.floor(sr * (0.007 + 0.011 * k + Math.random() * 0.006)); if (at < n) d[at] += (k % 2 ? -0.5 : 0.5) / (k + 1); }
    return buf;
  }
  // A reverb: { in, out }. One mono convolution (a stereo one costs four times as much, measured), made wide
  // afterwards by sending the right side a few milliseconds late.
  function makeReverb(ctx, secs, bright, level) {
    const input = ctx.createGain(), conv = ctx.createConvolver(), out = ctx.createGain(), late = ctx.createDelay(0.05), merge = ctx.createChannelMerger(2);
    conv.channelCount = 1; conv.channelCountMode = "explicit";
    conv.buffer = makeIR(ctx, secs, bright);
    late.delayTime.value = 0.019; out.gain.value = level;
    input.connect(conv); conv.connect(merge, 0, 0); conv.connect(late); late.connect(merge, 0, 1); merge.connect(out);
    return { in: input, out };
  }
  // a rig: the buses, limiter and reverb on one context. opt.raw leaves the limiter and clipper out, opt.defaults
  // sets the buses to the default slider positions whatever the player has saved (both for measurements).
  function makeRig(ctx, opt) {
    opt = opt || {};
    const r = { ctx, bus: {}, live: 0, peakLive: 0, started: 0 };
    r.master = ctx.createGain();
    r.pre = ctx.createGain();                                    // sfx + ui, before the limiter
    for (const b of ["sfx", "ui", "music"]) { r.bus[b] = ctx.createGain(); r.bus[b].gain.value = busGain(b, opt.defaults ? DEFAULT[b] : undefined); }
    r.bus.sfx.connect(r.pre); r.bus.ui.connect(r.pre);
    if (opt.raw) { r.pre.connect(r.master); r.master.connect(ctx.destination); }
    else {
      const lim = ctx.createDynamicsCompressor();
      // measured (dev/audio.html): quiet sounds pass 3.6 dB up (the node's own make-up gain), a full-scale input
      // comes out at -3.4 dB and one 8 dB over at -2.4 dB
      lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16;
      r.pre.connect(lim); lim.connect(r.master);
      // the last safety: straight up to 0.7, then bending over so nothing ever reaches full scale
      const clip = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x); c[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); }
      const pad = ctx.createGain(); pad.gain.value = 0.5;        // the curve spans inputs of -2..2
      clip.curve = c;
      r.master.connect(pad); pad.connect(clip); clip.connect(ctx.destination);
      r.limiter = lim;
    }
    r.bus.music.connect(r.master);
    const rev = makeReverb(ctx, 1.25, 0.55, 1.1);
    r.revIn = rev.in; rev.out.connect(r.bus.sfx);
    r.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = r.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return r;
  }

  // The context is made at the first click or key (browsers let sound start only after one), or on arrival (below).
  function init() {
    if (live) { live.held = false; if (live.ctx.state === "suspended") live.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { live = makeRig(new AC()); } catch (e) { console.warn("sound:", e); return; }
    if (typeof MUSIC !== "undefined") MUSIC.attach(live);
  }
  // (in the capture phase: a handler that stops the event cannot keep it from the sound)
  if (typeof addEventListener === "function") { addEventListener("pointerdown", init, true); addEventListener("keydown", init, true); }
  // The game page opened by the menu's Begin (launch.js) is a new page, with no click of its own yet. Where the
  // browser says sound may start without one (navigator.getAutoplayPolicy: Firefox, where it depends on the player's
  // autoplay setting), or cannot say (Chromium, which lets a page start sound after a click on a page of the same
  // site it was opened from), the context is made at once, so the battle and its music begin with sound. One that
  // comes up suspended anyway is `held`: nothing is scheduled on it (fire), so what happened meanwhile does not all
  // sound at once when the first click or key resumes it (init); the music waits the same way (music.js tick).
  function arrive() {
    if (live) return;
    try { if (navigator.getAutoplayPolicy && navigator.getAutoplayPolicy("audiocontext") !== "allowed") return; } catch (e) { /* unknown: try */ }
    init();
    if (!live) return;
    if (live.ctx.state !== "running") {
      live.held = true;
      live.ctx.addEventListener("statechange", () => { if (live.ctx.state === "running") live.held = false; });
    }
  }

  // ---- the helpers below all write to the strip of the sound being made (`out`) on the rig `cur` ----
  let ac = null, out = null, cur = null, pv = 1, tEnd = 0;
  // start a source, keep count of what is sounding (the cap and the leak check read it)
  function go(src, t, end, offset) {
    const r = cur;
    if (offset === undefined) src.start(t); else src.start(t, offset);
    src.stop(end);
    if (end > tEnd) tEnd = end;
    r.live++; r.started++; if (r.live > r.peakLive) r.peakLive = r.live;
    src.onended = () => { r.live--; };
  }
  // hold: the fraction of dur the sound stays at its peak before dying away (0: it starts dying at once)
  function env(g, t, peak, attack, dur, hold) {
    peak = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    if (hold) g.gain.setValueAtTime(peak, t + Math.max(attack, dur * hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function noise(t, dur, type, f0, f1, gain, q, attack) {
    // Kept cheap, because a battle makes hundreds of these: the noise is played as recorded (a random starting
    // point is variety enough; another speed would mean resampling), and only a long sweep moves its filter (a
    // moving filter is recomputed every sample); a short burst gets a fixed one in the middle of its sweep.
    const src = ac.createBufferSource(); src.buffer = cur.noise; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q || 0.9;
    if (dur < 0.16 || f0 === f1) f.frequency.value = Math.max(20, Math.sqrt(f0 * f1) * pv);
    else { f.frequency.setValueAtTime(f0 * pv, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * pv), t + dur); }
    const g = ac.createGain(); env(g, t, gain, attack || 0.004, dur);
    src.connect(f); f.connect(g); g.connect(out);
    go(src, t, t + dur + 0.05, Math.random() * 1.5);
  }
  function tone(t, type, f0, f1, dur, gain, attack) {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0 * pv, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * pv), t + dur);
    const g = ac.createGain(); env(g, t, gain, attack || 0.004, dur);
    o.connect(g); g.connect(out);
    go(o, t, t + dur + 0.05);
  }
  function bell(t, f, gain, dur) {
    for (const [m, a] of [[1, 1], [2.76, 0.4], [5.4, 0.18]]) tone(t, "sine", f * m, f * m * 0.998, dur / m, gain * a, 0.002);
  }
  // a filtered oscillator whose loudness (am: [Hz, depth 0..1]) and pitch (vib: [Hz, Hz]) wobble: engines, rotors,
  // growls, hoots, whistles. rise: seconds to slide from f0 to f1 (default: the whole sound); hold as in env();
  // sweep: the filter moves to this frequency over the sound
  function voice(t, o) {
    const dur = o.dur, osc = ac.createOscillator(); osc.type = o.type || "sawtooth";
    osc.frequency.setValueAtTime(o.f0 * pv, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, (o.f1 || o.f0) * pv), t + (o.rise || dur));
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2 * pv), t + dur);
    const f = ac.createBiquadFilter(); f.type = o.ftype || "lowpass"; f.frequency.setValueAtTime((o.filt || 900) * pv, t); f.Q.value = o.q || 1;
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep * pv, t + dur);
    const am = ac.createGain(), g = ac.createGain(); env(g, t, o.gain, o.attack || 0.03, dur, o.hold);
    osc.connect(f); f.connect(am); am.connect(g); g.connect(out);
    const lfos = [osc];
    if (o.am) {
      am.gain.value = 1 - o.am[1] / 2;
      const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.am[0]; lg.gain.value = o.am[1] / 2;
      l.connect(lg); lg.connect(am.gain); lfos.push(l);
    }
    if (o.vib) {
      const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1];
      l.connect(lg); lg.connect(osc.frequency); lfos.push(l);
    }
    for (const x of lfos) go(x, t, t + dur + 0.05);
  }
  // ---- plucked strings (Karplus-Strong): rendered once per pitch into a buffer, shared with music.js ----
  // t60: seconds the string rings; bright: how sharp the pluck; s: loop damping (0.5 dull, toward 0 wiry);
  // pair: two strings this many cents apart (a hammered course); pick: plucking point (nasal near the bridge);
  // body: a drum-skin resonance (banjo); click: the hammer's tick
  const PLUCK = {
    harp: { t60: 3.0, bright: 0.3, s: 0.5 },
    cimbalom: { t60: 2.4, bright: 0.9, s: 0.3, pair: 5, click: 0.2 },
    banjo: { t60: 0.75, bright: 1, s: 0.22, pick: 0.13, body: 0.3 },
    lute: { t60: 1.4, bright: 0.55, s: 0.42, pick: 0.2 },
  };
  const pluckCache = new Map();
  function ksRender(f, o, sr) {
    const t60 = o.t60 * (f < 180 ? 1.25 : f > 700 ? 0.6 : 1), n = Math.floor(sr * Math.min(4, t60 * 1.15 + 0.15)), y = new Float32Array(n);
    for (const cents of (o.pair ? [-o.pair, o.pair] : [0])) {
      const ff = f * Math.pow(2, cents / 1200), N = sr / ff, s = o.s, L = Math.max(2, Math.floor(N - s - 0.1)), d = N - s - L, c = (1 - d) / (1 + d);
      const line = new Float32Array(L), a = 0.12 + 0.88 * o.bright;
      let lp = 0, mean = 0;
      for (let i = 0; i < L; i++) { lp += a * ((Math.random() * 2 - 1) - lp); line[i] = lp; mean += lp; }
      mean /= L; for (let i = 0; i < L; i++) line[i] -= mean;
      if (o.pick) { const k = Math.max(1, Math.round(L * o.pick)); for (let i = L - 1; i >= k; i--) line[i] -= line[i - k]; }
      const g = Math.pow(10, -3 / (ff * t60));
      let p = 0, prev = 0, ax = 0, ay = 0;
      for (let i = 0; i < n; i++) {
        const x = line[p], l = (1 - s) * x + s * prev, v = c * l + ax - c * ay;       // damping, then the tuning all-pass
        prev = x; ax = l; ay = v;
        line[p] = v * g; y[i] += x;
        if (++p >= L) p = 0;
      }
    }
    if (o.body) {                                                 // the skin: a ringing resonance fed by the string
      const w = 2 * Math.PI * 410 / sr, R = 0.9965, a1 = 2 * R * Math.cos(w), a2 = R * R;
      let r1 = 0, r2 = 0;
      for (let i = 0; i < n; i++) { const r = y[i] * 0.02 + a1 * r1 - a2 * r2; r2 = r1; r1 = r; y[i] += r * o.body; }
    }
    if (o.click) { let h = 0; for (let i = 0; i < 260; i++) { const w = Math.random() * 2 - 1; y[i] += (w - h) * o.click * (1 - i / 260); h = w; } }
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i]));
    const fade = Math.floor(sr * 0.03);
    for (let i = 0; i < n; i++) y[i] *= (0.9 / pk) * Math.min(1, (n - i) / fade);
    return y;
  }
  // rate: the sample rate of the context it will play in (a buffer at another rate would be resampled on every play)
  function pluckBuf(kind, midi, rate) {
    midi = Math.max(24, Math.min(100, midi));
    const key = kind + midi + "@" + rate;
    let b = pluckCache.get(key);
    if (!b) {
      const y = ksRender(440 * Math.pow(2, (midi - 69) / 12), PLUCK[kind], rate);
      b = new AudioBuffer({ length: y.length, sampleRate: rate, numberOfChannels: 1 });
      b.getChannelData(0).set(y);
      pluckCache.set(key, b);
    }
    return b;
  }
  function pluck(t, f, gain, kind) {
    const midi = Math.round(69 + 12 * Math.log2(f / 440)), src = ac.createBufferSource();
    src.buffer = pluckBuf(kind || "harp", midi, ac.sampleRate);
    src.playbackRate.value = pv * f / (440 * Math.pow(2, (midi - 69) / 12));
    const g = ac.createGain(); g.gain.value = gain;
    src.connect(g); g.connect(out);
    go(src, t, t + src.buffer.duration + 0.05);
  }

  // ---- building blocks: equipment, engines, creatures; no words ----
  function steps(t, g, n, gap, heavy) {
    for (let i = 0; i < n; i++) { const dt = t + i * gap; noise(dt, 0.06, "lowpass", heavy ? 380 : 650, 120, (heavy ? 0.5 : 0.32) * g); tone(dt, "sine", heavy ? 90 : 140, 60, 0.05, (heavy ? 0.3 : 0.12) * g); }
  }
  function clicks(t, g, n, gap, f) {           // bolts, latches, ratchets: tiny metallic ticks
    for (let i = 0; i < n; i++) { const dt = t + i * gap; tone(dt, "square", f, f * 0.8, 0.014, 0.05 * g, 0.001); noise(dt, 0.02, "bandpass", 3200, 2600, 0.22 * g, 0.8); }
  }
  function ratchet(t, g, n, gap, f0, f1) {     // a ratchet being wound: ticks that climb (or fall) in pitch
    for (let i = 0; i < n; i++) { const f = f0 * Math.pow(f1 / f0, i / Math.max(1, n - 1)), dt = t + i * gap; tone(dt, "square", f, f * 0.85, 0.012, 0.045 * g, 0.001); noise(dt, 0.015, "bandpass", 3400, 2800, 0.17 * g, 0.8); }
  }
  function rattle(t, g, dur) { for (let i = 0; i < 6; i++) { const dt = t + Math.random() * dur; noise(dt, 0.025, "bandpass", 3600, 3000, 0.17 * g, 0.9); tone(dt, "triangle", 2000 + Math.random() * 1400, 1900, 0.03, 0.03 * g, 0.001); } }
  function hiss(t, g, dur, f) { noise(t, dur, "bandpass", (f || 5000) * 0.8, (f || 5000) * 0.5, 0.24 * g, 0.7); }
  // a struck metal body: partials that are not in tune with each other, the high ones dying first
  function metal(t, g, f, dur, ratios) { (ratios || [1, 2.32, 3.86, 5.13]).forEach((m, k) => tone(t, "sine", f * m, f * m * 0.995, dur / (1 + k * 0.7), 0.16 * g / (k + 1), 0.001)); }
  function clank(t, g, f) { metal(t, g, f, 0.35, [1, 2.3, 3.7]); noise(t, 0.04, "lowpass", 1200, 300, 0.4 * g); }
  // a hollow wooden knock: two quick partials and the tick of the strike
  function wood(t, g, f) { tone(t, "sine", f, f * 0.96, 0.075, 0.3 * g, 0.001); tone(t, "sine", f * 2.63, f * 2.55, 0.035, 0.12 * g, 0.001); noise(t, 0.014, "bandpass", f * 3.2, f * 3, 0.18 * g, 2); }
  function thud(t, g, f, dur) { tone(t, "sine", f, f * 0.4, dur, 0.7 * g, 0.003); noise(t, dur * 0.6, "lowpass", f * 5, f * 1.5, 0.5 * g); }
  function crack(t, g, f) { noise(t, 0.02, "bandpass", f || 3000, (f || 3000) * 0.6, 1.3 * g, 0.5, 0.0008); }      // the sharp front of a shot: wide, but not all fizz
  function engine(t, g, f, dur, chug, f1) { voice(t, { type: "sawtooth", f0: f * 0.8, f1: f1 || f, dur, gain: 0.32 * g, filt: f * 5, am: [chug, 0.75], attack: 0.08, hold: 0.5 }); }
  function servo(t, g, f0, f1, dur) { voice(t, { type: "sawtooth", f0, f1, dur, gain: 0.07 * g, ftype: "bandpass", filt: (f0 + f1) * 1.2, q: 3, am: [55, 0.4], attack: 0.03, hold: 0.6 }); }
  function rustle(t, g, dur) { noise(t, dur, "bandpass", 2600, 1800, 0.18 * g, 1.2); noise(t + dur * 0.4, dur * 0.6, "bandpass", 3400, 2200, 0.1 * g, 1.5); }
  function flap(t, g, n, gap) { for (let i = 0; i < n; i++) noise(t + i * gap, 0.14, "lowpass", 1100, 220, 0.5 * g); }
  function growl(t, g, f, dur, f1) {
    voice(t, { type: "sawtooth", f0: f * 1.15, f1: (f1 || f) * 0.85, dur, gain: 0.3 * g, filt: f * 6, am: [24, 0.7], vib: [5, f * 0.04], attack: 0.06 });
    noise(t, dur, "lowpass", 500, 200, 0.18 * g);
  }
  function snort(t, g, n) { for (let i = 0; i < (n || 2); i++) noise(t + i * 0.16, 0.12, "bandpass", 700, 260, 0.6 * g, 2.5); }
  function bark(t, g, f) { voice(t, { type: "sawtooth", f0: f * 1.5, f1: f * 0.8, dur: 0.13, gain: 0.28 * g, ftype: "bandpass", filt: f * 4, q: 1.6, am: [40, 0.5], attack: 0.012 }); noise(t, 0.09, "bandpass", f * 5, f * 3, 0.25 * g, 1.2); }
  function howl(t, g, f, dur) { voice(t, { type: "triangle", f0: f * 0.7, f1: f, f2: f * 0.86, rise: dur * 0.3, dur, gain: 0.2 * g, filt: f * 3.5, vib: [5.5, f * 0.012], attack: 0.08, hold: 0.6 }); }
  function chirp(t, g, f) { tone(t, "sine", f, f * 1.45, 0.06, 0.12 * g, 0.004); tone(t + 0.08, "sine", f * 1.1, f * 1.6, 0.05, 0.1 * g, 0.004); }
  function hoot(t, g, f) { voice(t, { type: "sine", f0: f * 1.06, f1: f * 0.92, dur: 0.26, gain: 0.22 * g, filt: 1600, vib: [6, 4], attack: 0.05 }); }
  function screech(t, g, f, dur) { voice(t, { type: "sawtooth", f0: f * 1.15, f1: f * 0.7, dur, gain: 0.1 * g, ftype: "bandpass", filt: f * 1.3, q: 2.5, vib: [26, f * 0.03], attack: 0.02, hold: 0.3 }); }
  function creak(t, g, f, dur, f1) { voice(t, { type: "square", f0: f, f1: f1 || f * 1.3, dur, gain: 0.12 * g, ftype: "bandpass", filt: 700, q: 4, am: [11, 0.9], attack: 0.04 }); }
  function chimes(t, g, fs, gap) { fs.forEach((f, i) => bell(t + i * gap, f, 0.09 * g, 0.9)); }
  function shing(t, g) {        // a drawn / slicing blade: a fast airy swish and a short steel ring
    noise(t, 0.14, "bandpass", 1800, 5200, 0.45 * g, 0.7);
    noise(t, 0.1, "bandpass", 4200, 2400, 0.2 * g, 2);
    for (const [f, a] of [[2250, 1], [3380, 0.6], [5200, 0.3]]) tone(t + 0.02, "sine", f, f * 0.997, 0.32, 0.05 * g * a, 0.002);
  }
  // a breathy wooden flute or ocarina note (the Court's calls): a sine with a little breath, sliding f0 -> f1
  function flute(t, g, f0, f1, dur) {
    voice(t, { type: "sine", f0, f1: f1 || f0, rise: 0.07, dur, gain: 0.2 * g, filt: 5000, vib: [5.5, f0 * 0.006], attack: 0.035, hold: 0.55 });
    tone(t, "sine", (f1 || f0) * 2, (f1 || f0) * 2, dur, 0.02 * g, 0.05);
    noise(t, dur * 0.8, "bandpass", f0 * 2.1, (f1 || f0) * 2, 0.06 * g, 5, 0.02);
  }
  // a brass note (bugles, horns): two saws through a low-pass that opens with the breath
  function horn(t, g, f, dur, bright) {
    f *= pv;
    const lp = ac.createBiquadFilter(), gg = ac.createGain(); lp.type = "lowpass"; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * (2.5 + 4 * (bright === undefined ? 0.5 : bright)), t + Math.min(0.07, dur * 0.4));
    lp.frequency.setTargetAtTime(f * 2, t + dur * 0.5, dur * 0.3);
    env(gg, t, 0.2 * g, 0.03, dur, 0.6);
    for (const m of [1, 1.005]) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = f * m; o.connect(lp); go(o, t, t + dur + 0.05); }
    lp.connect(gg); gg.connect(out);
  }
  // a steam whistle: two pipes a third apart, each scooping up to pitch, in a jet of steam
  function whistle(t, g, f, dur) {
    for (const [m, a] of [[1, 1], [1.26, 0.6]]) voice(t, { type: "triangle", f0: f * m * 0.93, f1: f * m, rise: 0.09, dur, gain: 0.16 * g * a, ftype: "bandpass", filt: f * m * 1.4, q: 1.4, vib: [6.5, f * 0.006], attack: 0.05, hold: 0.65 });
    noise(t, dur, "bandpass", f * 2.6, f * 2.2, 0.1 * g, 1.2, 0.04);
  }
  // a workman's two-note whistle through the teeth
  function tweet(t, g, f0, f1, dur) { voice(t, { type: "sine", f0, f1, rise: dur * 0.7, dur, gain: 0.09 * g, filt: 6000, vib: [7, f0 * 0.004], attack: 0.02, hold: 0.5 }); noise(t, dur, "bandpass", f0 * 1.5, f1 * 1.5, 0.02 * g, 6, 0.02); }
  function foghorn(t, g, f, dur) { for (const m of [1, 1.26]) voice(t, { type: "sawtooth", f0: f * m, f1: f * m, dur, gain: 0.2 * g, filt: f * 4, q: 1.2, attack: 0.09, hold: 0.7 }); }
  function buzz(t, g, f0, f1, dur) { voice(t, { type: "sawtooth", f0, f1, dur, gain: 0.12 * g, filt: 1700, am: [38, 0.6], vib: [9, f0 * 0.03], attack: 0.07, hold: 0.5 }); }
  function gurgle(t, g, n) { for (let i = 0; i < n; i++) tone(t + i * 0.05 + Math.random() * 0.02, "sine", 240 + Math.random() * 260, 650 + Math.random() * 200, 0.045, 0.12 * g, 0.004); }
  function croak(t, g, f) { voice(t, { type: "sawtooth", f0: f, f1: f * 0.8, dur: 0.2, gain: 0.25 * g, ftype: "bandpass", filt: f * 5, q: 1.5, am: [31, 0.9], attack: 0.02 }); }
  function crackle(t, g, n, dur) { for (let i = 0; i < n; i++) noise(t + Math.random() * dur, 0.02, "bandpass", 4200, 3000, 0.25 * g, 0.8); }
  function roar(t, g, f, dur) {
    voice(t, { type: "sawtooth", f0: f * 1.5, f1: f * 0.75, dur, gain: 0.5 * g, filt: f * 9, sweep: f * 4, am: [27, 0.6], vib: [6, f * 0.05], attack: 0.08, hold: 0.4 });
    noise(t, dur, "bandpass", 700, 300, 0.5 * g, 0.8, 0.08);
    tone(t, "sine", f * 0.75, f * 0.5, dur, 0.3 * g, 0.1);
  }
  // debris after something breaks: scattered metal or wooden bits landing for `dur` seconds
  function debris(t, g, n, dur, wooden) {
    for (let i = 0; i < n; i++) {
      const dt = t + Math.pow(Math.random(), 0.7) * dur, a = g * (1 - (dt - t) / dur * 0.6);
      if (wooden) { const f = 300 + Math.random() * 500; tone(dt, "sine", f, f * 0.96, 0.075, 0.18 * a, 0.001); noise(dt, 0.014, "bandpass", f * 3.2, f * 3, 0.11 * a, 2); }
      else { const f = 500 + Math.random() * 1300; tone(dt, "sine", f, f * 0.995, 0.12, 0.11 * a, 0.001); noise(dt, 0.03, "bandpass", 2600, 1800, 0.2 * a, 0.8); }
    }
  }

  // ---- unit voices: each kind has one function with three moods: 0 selected ("what?"), 1 a move order ("yes"),
  // 2 an attack order ("attack!"). They become sel_<kind>, mov_<kind> and chg_<kind> below. ----
  const voices = {
    // Concord infantry: boots, kit and whistles
    engineer(t, g, m) {            // a ratchet wrench and a workman's whistle
      if (m === 0) { ratchet(t, g, 5, 0.035, 1700, 1900); tweet(t + 0.2, g, 1500, 1900, 0.16); }
      else if (m === 1) { steps(t, g * 0.8, 2, 0.16); rattle(t, g * 0.5, 0.25); tweet(t + 0.18, g, 1700, 2100, 0.1); tweet(t + 0.3, g, 2100, 2000, 0.1); }
      else { clank(t, g * 0.5, 520); clank(t + 0.14, g * 0.5, 610); tweet(t + 0.24, g, 2100, 1500, 0.18); }
    },
    rifleman(t, g, m) {            // the bolt action: up, back, forward, down
      if (m === 0) { clicks(t, g, 1, 0, 2200); noise(t + 0.03, 0.07, "bandpass", 2600, 1800, 0.1 * g, 3); clicks(t + 0.12, g, 1, 0, 1600); clank(t + 0.13, g * 0.15, 900); }
      else if (m === 1) { steps(t, g, 2, 0.16); rattle(t + 0.05, g * 0.6, 0.2); clicks(t + 0.3, g * 0.8, 1, 0, 1900); }
      else { clicks(t, g, 1, 0, 2400); clicks(t + 0.07, g, 1, 0, 1700); shing(t + 0.12, g * 0.22); horn(t + 0.16, g * 0.45, 392, 0.09, 0.7); horn(t + 0.26, g * 0.5, 523, 0.16, 0.8); }
    },
    flamer(t, g, m) {              // the pilot light, the fuel tank and its valve
      if (m === 0) { hiss(t, g * 0.8, 0.35, 1600); voice(t + 0.05, { type: "sine", f0: 160, f1: 120, dur: 0.3, gain: 0.08 * g, am: [9, 0.8] }); clicks(t + 0.28, g * 0.7, 1, 0, 1300); }
      else if (m === 1) { steps(t, g, 2, 0.2, true); thud(t + 0.08, g * 0.25, 150, 0.08); hiss(t + 0.2, g * 0.5, 0.2, 1800); }
      else { clicks(t, g, 3, 0.06, 2800); noise(t + 0.18, 0.45, "bandpass", 500, 1300, 0.3 * g, 0.7, 0.08); tone(t + 0.18, "sawtooth", 60, 50, 0.4, 0.04 * g, 0.08); }
    },
    rocketeer(t, g, m) {           // rockets rattling in their rack, the launch tube's latch
      if (m === 0) { rattle(t, g, 0.22); clank(t + 0.24, g * 0.4, 430); }
      else if (m === 1) { steps(t, g * 0.8, 2, 0.17); rattle(t + 0.02, g * 0.8, 0.3); }
      else { clank(t, g * 0.4, 380); clicks(t + 0.1, g, 1, 0, 1500); noise(t + 0.16, 0.35, "bandpass", 3500, 6500, 0.14 * g, 2, 0.1); }
    },
    surgeon(t, g, m) {             // glass vials and the clasp of the bag
      if (m === 0) { bell(t, 2600, 0.04 * g, 0.3); bell(t + 0.08, 3100, 0.035 * g, 0.3); clicks(t + 0.2, g * 0.6, 1, 0, 1200); }
      else if (m === 1) { steps(t, g * 0.9, 2, 0.17); bell(t + 0.1, 2900, 0.03 * g, 0.25); bell(t + 0.27, 2450, 0.03 * g, 0.25); }
      else { clicks(t, g * 0.7, 1, 0, 1400); bell(t + 0.06, 3100, 0.04 * g, 0.3); bell(t + 0.13, 2600, 0.035 * g, 0.3); bell(t + 0.2, 3500, 0.03 * g, 0.4); hiss(t + 0.24, g * 0.3, 0.12, 6500); }
    },
    sniper(t, g, m) {              // cloth, a long bolt, the scope's ring
      if (m === 0) { rustle(t, g * 0.8, 0.22); clicks(t + 0.22, g * 0.8, 1, 0, 2600); bell(t + 0.23, 4200, 0.012 * g, 0.2); }
      else if (m === 1) { rustle(t, g * 0.7, 0.3); steps(t + 0.05, g * 0.5, 2, 0.19); }
      else { clicks(t, g, 1, 0, 2000); noise(t + 0.03, 0.16, "bandpass", 2200, 1500, 0.1 * g, 3); clicks(t + 0.2, g, 1, 0, 1500); noise(t + 0.3, 0.3, "lowpass", 900, 500, 0.06 * g, 0.7, 0.12); }
    },
    // Concord machines: clockwork, pistons, boilers
    mite(t, g, m) {
      if (m === 0) clicks(t, g * 0.8, 6, 0.035, 2600);
      else if (m === 1) { clicks(t, g * 0.8, 4, 0.03, 2600); clicks(t + 0.17, g * 0.8, 4, 0.03, 3000); }
      else { ratchet(t, g * 0.8, 7, 0.028, 2400, 3800); tone(t + 0.22, "square", 3200, 2400, 0.03, 0.04 * g, 0.001); }
    },
    spider(t, g, m) {              // eight legs ticking, a mainspring
      if (m === 0) { clicks(t, g, 8, 0.04, 1800); voice(t + 0.26, { type: "triangle", f0: 500, f1: 900, dur: 0.12, gain: 0.05 * g, filt: 3000, attack: 0.01 }); }
      else if (m === 1) { clicks(t, g, 6, 0.035, 1800); clicks(t + 0.24, g, 6, 0.035, 2000); hiss(t + 0.4, g * 0.4, 0.12, 5500); }
      else { ratchet(t, g, 7, 0.035, 900, 2200); clank(t + 0.28, g * 0.45, 340); clank(t + 0.36, g * 0.5, 300); }
    },
    walker(t, g, m) {              // piston hiss and the stomp of a steel foot
      if (m === 0) { hiss(t, g, 0.28, 4800); thud(t + 0.22, g * 0.5, 95, 0.12); clank(t + 0.22, g * 0.6, 110); }
      else if (m === 1) { for (const dt of [0, 0.3]) { thud(t + dt, g * 0.5, 95, 0.12); clank(t + dt, g * 0.5, dt ? 118 : 104); hiss(t + dt + 0.08, g * 0.8, 0.16, 5200); } }
      else { servo(t, g, 240, 520, 0.26); clank(t + 0.26, g * 0.8, 150); clank(t + 0.34, g * 0.6, 170); hiss(t + 0.36, g * 0.9, 0.25, 4200); }
    },
    ironclad(t, g, m) {            // a chugging engine and clattering tracks
      if (m === 0) { engine(t, g, 52, 0.6, 9); clicks(t + 0.3, g * 0.8, 4, 0.06, 500); }
      else if (m === 1) { engine(t, g, 52, 0.7, 11, 70); clicks(t + 0.2, g * 0.9, 7, 0.06, 520); }
      else { servo(t, g * 1.2, 150, 230, 0.3); engine(t, g * 0.7, 52, 0.6, 9); thud(t + 0.34, g * 0.4, 120, 0.1); clank(t + 0.34, g * 0.9, 95); }
    },
    mortar(t, g, m) {              // an idling engine and the elevating gear
      if (m === 0) { engine(t, g, 44, 0.55, 7); ratchet(t + 0.25, g, 4, 0.07, 700, 760); }
      else if (m === 1) { engine(t, g, 44, 0.7, 9, 58); clicks(t + 0.3, g * 0.8, 4, 0.08, 480); }
      else { ratchet(t, g, 6, 0.05, 600, 950); thud(t + 0.36, g * 0.5, 130, 0.12); metal(t + 0.36, g * 0.6, 210, 0.3, [1, 2.1, 3.3]); }
    },
    gyro(t, g, m) {                // rotor chop over a small engine
      if (m === 0) { voice(t, { type: "sawtooth", f0: 95, f1: 100, dur: 0.55, gain: 0.2 * g, filt: 520, am: [15, 0.95], attack: 0.06, hold: 0.5 }); noise(t, 0.55, "bandpass", 380, 420, 0.3 * g, 1.2, 0.06); }
      else if (m === 1) { voice(t, { type: "sawtooth", f0: 95, f1: 135, dur: 0.6, gain: 0.2 * g, filt: 620, am: [19, 0.95], attack: 0.06, hold: 0.5 }); noise(t, 0.6, "bandpass", 380, 640, 0.3 * g, 1.2, 0.06); }
      else { voice(t, { type: "sawtooth", f0: 105, f1: 125, dur: 0.5, gain: 0.18 * g, filt: 600, am: [18, 0.95], attack: 0.05, hold: 0.5 }); clicks(t + 0.12, g, 1, 0, 1900); clicks(t + 0.2, g, 1, 0, 1500); ratchet(t + 0.3, g * 0.8, 4, 0.03, 1200, 1300); }
    },
    dropship(t, g, m) {            // a slow engine drone, creaking rigging, a deck horn
      if (m === 0) { engine(t, g * 0.8, 70, 0.7, 6); creak(t + 0.25, g * 0.6, 55, 0.3); }
      else if (m === 1) { engine(t, g * 0.8, 70, 0.8, 7, 86); horn(t + 0.3, g * 0.35, 196, 0.22, 0.2); }
      else { engine(t, g * 0.7, 70, 0.8, 6); horn(t + 0.15, g * 0.35, 196, 0.14, 0.2); horn(t + 0.36, g * 0.35, 196, 0.24, 0.2); }
    },
    dreadnought(t, g, m) {         // the great engines and the ship's bell
      if (m === 0) { engine(t, g, 42, 0.9, 5); bell(t + 0.2, 392, 0.12 * g, 1.2); bell(t + 0.45, 392, 0.08 * g, 1); }
      else if (m === 1) { engine(t, g, 42, 1.0, 6, 52); bell(t + 0.3, 392, 0.11 * g, 1.2); }
      else { engine(t, g, 42, 1.0, 5); for (let i = 0; i < 4; i++) bell(t + 0.15 + i * 0.14, 392, 0.1 * g, 0.5); foghorn(t + 0.3, g * 0.25, 98, 0.6); }
    },
    balloon(t, g, m) {             // the burner and the basket's wicker
      if (m === 0) { noise(t, 0.45, "bandpass", 700, 900, 0.4 * g, 0.8, 0.05); creak(t + 0.3, g * 0.5, 70, 0.25); }
      else if (m === 1) { for (const dt of [0, 0.28]) noise(t + dt, 0.22, "bandpass", 700, 1000, 0.4 * g, 0.8, 0.04); creak(t + 0.4, g * 0.4, 80, 0.2); }
      else { noise(t, 0.3, "bandpass", 700, 1100, 0.4 * g, 0.8, 0.04); clicks(t + 0.3, g * 0.8, 2, 0.09, 2400); bell(t + 0.42, 3300, 0.02 * g, 0.3); }
    },
    landship(t, g, m) {            // a boiler the size of a house and a horn to match
      if (m === 0) { engine(t, g * 1.2, 38, 1.0, 5); clank(t + 0.5, g, 140); hiss(t + 0.55, g * 0.7, 0.4, 3600); }
      else if (m === 1) { engine(t, g * 1.2, 38, 1.1, 6, 48); foghorn(t + 0.2, g * 0.45, 73, 0.3); foghorn(t + 0.6, g * 0.45, 73, 0.45); }
      else { engine(t, g * 1.2, 38, 1.2, 5); foghorn(t + 0.1, g * 0.55, 73, 0.9); thud(t + 0.75, g * 0.5, 100, 0.15); clank(t + 0.75, g, 82); }
    },
    // Verdant Court fey: leaves, chimes, wooden flutes
    sprig(t, g, m) {
      if (m === 0) { rustle(t, g, 0.22); bell(t + 0.1, 1760, 0.05 * g, 0.5); bell(t + 0.17, 2093, 0.04 * g, 0.4); }
      else if (m === 1) { rustle(t, g * 0.8, 0.2); wood(t + 0.08, g * 0.7, 880); wood(t + 0.2, g * 0.7, 1175); }
      else { rustle(t, g * 0.8, 0.2); for (let i = 0; i < 3; i++) tone(t + 0.08 + i * 0.08, "sine", 1500 + i * 260, 1900 + i * 300, 0.06, 0.08 * g, 0.006); }
    },
    archer(t, g, m) {              // the bow's creak and a reed flute
      if (m === 0) { creak(t, g * 0.6, 130, 0.16); pluck(t + 0.14, 165, 0.16 * g, "lute"); flute(t + 0.2, g * 0.5, 659, 659, 0.28); }
      else if (m === 1) { rustle(t, g * 0.7, 0.2); flute(t + 0.08, g * 0.55, 659, 659, 0.14); flute(t + 0.24, g * 0.55, 784, 784, 0.24); }
      else { creak(t, g * 0.7, 120, 0.22, 190); clicks(t + 0.2, g * 0.6, 1, 0, 2000); flute(t + 0.22, g * 0.6, 880, 587, 0.3); }
    },
    sentinel(t, g, m) {            // Thornspear: the spear butt on the ground, a low wooden horn
      if (m === 0) { thud(t, g * 0.35, 120, 0.08); wood(t, g * 0.8, 360); flute(t + 0.14, g * 0.6, 330, 330, 0.3); }
      else if (m === 1) { wood(t, g * 0.8, 360); wood(t + 0.16, g * 0.8, 420); flute(t + 0.22, g * 0.55, 330, 392, 0.26); }
      else { noise(t, 0.1, "bandpass", 1800, 3800, 0.2 * g, 1.2, 0.03); wood(t + 0.1, g, 330); wood(t + 0.2, g, 330); flute(t + 0.26, g * 0.7, 440, 330, 0.34); }
    },
    oracle(t, g, m) {              // glass chimes
      if (m === 0) chimes(t, g, [1319, 1568, 1976], 0.09);
      else if (m === 1) chimes(t, g, [1568, 2093], 0.11);
      else { chimes(t, g, [1976, 1568, 1319, 2637], 0.07); noise(t + 0.2, 0.3, "bandpass", 6000, 8000, 0.03 * g, 3, 0.1); }
    },
    veilblade(t, g, m) {           // a blade and a breath in the dark
      if (m === 0) shing(t, g * 0.5);
      else if (m === 1) { noise(t, 0.3, "bandpass", 1200, 3200, 0.12 * g, 2.5, 0.12); noise(t + 0.05, 0.2, "bandpass", 5000, 3000, 0.04 * g, 3, 0.06); }
      else { shing(t, g * 0.5); shing(t + 0.13, g * 0.6); }
    },
    stormcaller(t, g, m) {         // static in the air and a storm bell
      if (m === 0) { crackle(t, g, 5, 0.18); bell(t + 0.1, 440, 0.08 * g, 1.1); }
      else if (m === 1) { crackle(t, g, 4, 0.15); bell(t + 0.08, 440, 0.07 * g, 0.7); bell(t + 0.24, 587, 0.07 * g, 0.9); }
      else { crackle(t, g * 1.2, 9, 0.3); bell(t + 0.05, 440, 0.08 * g, 1); bell(t + 0.05, 466, 0.05 * g, 1); noise(t + 0.15, 0.7, "lowpass", 300, 80, 0.3 * g, 0.7, 0.2); }
    },
    thornweaver(t, g, m) {         // a walking briar: creaking wood, rattling thorns
      if (m === 0) { clicks(t, g * 0.7, 6, 0.05, 900); bell(t + 0.2, 587, 0.06 * g, 1); voice(t + 0.15, { type: "sine", f0: 196, f1: 196, dur: 0.4, gain: 0.05 * g, vib: [5, 3] }); }
      else if (m === 1) { creak(t, g, 70, 0.22); creak(t + 0.28, g, 84, 0.22); clicks(t + 0.1, g * 0.6, 4, 0.09, 800); }
      else { creak(t, g, 60, 0.35, 130); ratchet(t + 0.1, g * 0.8, 9, 0.03, 800, 1500); }
    },
    glimmerwing(t, g, m) {         // the shimmer of great glass wings
      const wing = (dt, d) => voice(t + dt, { type: "triangle", f0: 1400, f1: 1100, dur: d, gain: 0.02 * g, ftype: "bandpass", filt: 1500, q: 1.5, am: [30, 1], attack: 0.05 });
      if (m === 0) { noise(t, 0.4, "bandpass", 1500, 1100, 0.2 * g, 1.5, 0.05); wing(0, 0.4); bell(t + 0.15, 2093, 0.05 * g, 0.7); }
      else if (m === 1) { noise(t, 0.4, "bandpass", 1300, 1900, 0.2 * g, 1.5, 0.05); wing(0, 0.4); bell(t + 0.12, 2093, 0.04 * g, 0.5); bell(t + 0.24, 2637, 0.04 * g, 0.6); }
      else { noise(t, 0.35, "bandpass", 1500, 2600, 0.22 * g, 1.5, 0.04); wing(0, 0.35); for (let i = 0; i < 3; i++) bell(t + 0.1 + i * 0.06, 1568 * Math.pow(1.26, i), 0.04 * g, 0.6); }
    },
    // Verdant Court beasts: growls, snorts, cries
    wolf(t, g, m) {
      if (m === 0) growl(t, g, 105, 0.42);
      else if (m === 1) { bark(t, g, 210); bark(t + 0.17, g * 0.9, 230); noise(t + 0.3, 0.2, "bandpass", 1500, 1100, 0.06 * g, 1.5, 0.05); }
      else { growl(t, g, 110, 0.3, 150); howl(t + 0.24, g, 520, 0.6); }
    },
    boar(t, g, m) {
      if (m === 0) snort(t, g, 2);
      else if (m === 1) { voice(t, { type: "sawtooth", f0: 95, f1: 80, dur: 0.22, gain: 0.3 * g, filt: 520, am: [28, 0.7], attack: 0.03 }); steps(t + 0.2, g * 0.8, 2, 0.11, true); }
      else { voice(t, { type: "sawtooth", f0: 420, f1: 820, f2: 600, rise: 0.16, dur: 0.34, gain: 0.1 * g, ftype: "bandpass", filt: 1500, q: 2, am: [33, 0.5], attack: 0.03 }); snort(t + 0.3, g, 1); steps(t + 0.36, g, 3, 0.09, true); }
    },
    spitter(t, g, m) {             // a bog thing: gurgles and croaks
      if (m === 0) { gurgle(t, g, 5); noise(t, 0.3, "lowpass", 600, 200, 0.2 * g); }
      else if (m === 1) { croak(t, g, 110); gurgle(t + 0.2, g * 0.8, 3); }
      else { croak(t, g, 110); croak(t + 0.22, g * 1.1, 135); noise(t + 0.42, 0.12, "bandpass", 1500, 3200, 0.2 * g, 3, 0.03); }
    },
    swarm(t, g, m) {
      if (m === 0) buzz(t, g, 190, 215, 0.5);
      else if (m === 1) buzz(t, g, 200, 290, 0.5);
      else { buzz(t, g * 1.2, 260, 330, 0.55); buzz(t, g * 0.7, 390, 470, 0.55); }
    },
    roc(t, g, m) {
      if (m === 0) { flap(t, g, 2, 0.2); screech(t + 0.25, g * 0.7, 1500, 0.26); }
      else if (m === 1) { flap(t, g, 3, 0.17); chirp(t + 0.3, g * 0.8, 1300); }
      else { screech(t, g, 1750, 0.55); flap(t + 0.3, g, 2, 0.18); }
    },
    behemoth(t, g, m) {
      if (m === 0) { growl(t, g * 1.2, 52, 0.7); thud(t + 0.15, g * 0.4, 70, 0.16); }
      else if (m === 1) { thud(t, g * 0.55, 65, 0.18); thud(t + 0.4, g * 0.55, 60, 0.18); voice(t + 0.1, { type: "sine", f0: 85, f1: 62, dur: 0.6, gain: 0.25 * g, filt: 400, vib: [4, 2], attack: 0.1 }); }
      else { voice(t, { type: "sawtooth", f0: 70, f1: 112, f2: 60, rise: 0.3, dur: 0.85, gain: 0.34 * g, ftype: "bandpass", filt: 420, q: 1.2, am: [22, 0.6], attack: 0.08, hold: 0.4 }); noise(t, 0.8, "lowpass", 450, 180, 0.2 * g, 0.7, 0.1); thud(t + 0.7, g * 0.6, 60, 0.2); }
    },
    duskowl(t, g, m) {
      if (m === 0) { hoot(t, g, 400); hoot(t + 0.32, g * 0.8, 370); flap(t + 0.05, g * 0.5, 1, 0); }
      else if (m === 1) { flap(t, g * 0.6, 2, 0.18); hoot(t + 0.2, g, 430); }
      else { for (let i = 0; i < 3; i++) hoot(t + i * 0.2, g * (0.8 + i * 0.1), 400 + i * 30); }
    },
    dragon(t, g, m) {
      if (m === 0) { growl(t, g * 1.3, 46, 0.9); flap(t + 0.35, g, 2, 0.25); }
      else if (m === 1) { flap(t, g * 1.1, 3, 0.24); noise(t + 0.3, 0.4, "bandpass", 500, 900, 0.3 * g, 0.7, 0.1); growl(t + 0.2, g * 0.8, 50, 0.5); }
      else { roar(t, g * 0.8, 62, 1.1); flap(t + 0.6, g, 2, 0.25); }
    },
    // fallbacks by kind of unit
    mech(t, g, m) { if (m === 2) { servo(t, g, 200, 380, 0.25); clank(t + 0.25, g * 0.6, 200); } else { engine(t, g, 70, 0.5, 9, m ? 90 : 70); hiss(t + 0.3, g * 0.6, 0.2); } },
    infantry(t, g, m) { steps(t, g, 2, 0.17); rattle(t, g * 0.6, 0.2); if (m === 2) clicks(t + 0.3, g, 2, 0.08, 2000); },
    beast(t, g, m) { if (m === 1) { bark(t, g, 180); bark(t + 0.18, g, 190); } else growl(t, g, 90, m ? 0.6 : 0.45, m ? 130 : 90); },
    fey(t, g, m) { rustle(t, g, 0.25); chimes(t + 0.1, g, m === 2 ? [1568, 1175, 1976] : m ? [1175, 1568] : [1175, 1397], 0.1); },
  };

  const defs = {
    // ============ weapons: each has a transient (the crack), a body and a tail, and no two share a shape ============
    // a black-powder rifle: a sharp crack, a mid bark and a thump in the chest, then the report rolling away
    rifle(t, g) { crack(t, 0.8 * g, 3400); noise(t, 0.13, "bandpass", 1900, 600, 0.9 * g, 0.7, 0.001); tone(t, "sine", 190, 55, 0.12, 0.6 * g, 0.001); noise(t + 0.05, 0.4, "lowpass", 1000, 220, 0.14 * g, 0.7, 0.02); },
    // the Marksman's long rifle: a harder crack, a heavier slam and a long echo off the hills
    sniper(t, g) { crack(t, 1.3 * g, 4200); noise(t, 0.2, "bandpass", 2600, 500, 1.0 * g, 0.6, 0.001); tone(t, "sine", 150, 40, 0.22, 0.8 * g, 0.001); noise(t + 0.08, 1.0, "lowpass", 800, 140, 0.24 * g, 0.7, 0.05); noise(t + 0.3, 0.7, "bandpass", 500, 300, 0.07 * g, 1, 0.2); },
    snipe(t, g) { defs.sniper(t, g * 1.2); tone(t + 0.04, "sine", 2600, 900, 0.5, 0.05 * g); },
    // a Gatling Tower: dry mechanical ticks, each with a little barrel ring
    gatling(t, g) { crack(t, 0.4 * g, 2200); noise(t, 0.05, "bandpass", 1300, 700, 0.6 * g, 1.2, 0.001); tone(t, "square", 250, 150, 0.035, 0.14 * g, 0.001); tone(t, "sine", 140, 70, 0.05, 0.3 * g, 0.001); tone(t, "sine", 1280, 1260, 0.05, 0.03 * g, 0.001); },
    mg(t, g) { crack(t, 0.4 * g, 2600); noise(t, 0.05, "bandpass", 1800, 1000, 0.5 * g, 1, 0.001); tone(t, "square", 200, 120, 0.035, 0.12 * g, 0.001); tone(t, "sine", 170, 80, 0.04, 0.25 * g, 0.001); },
    // an autocannon: a punchy low thump with the clack of the breech
    autocannon(t, g) { crack(t, 0.6 * g, 2200); noise(t, 0.13, "lowpass", 1700, 400, 1.0 * g, 0.7, 0.001); tone(t, "sine", 150, 62, 0.14, 0.6 * g, 0.001); metal(t + 0.03, 0.3 * g, 700, 0.07, [1, 2.4]); },
    // a field gun: the crack, a slam of low end, a roar and a long rumble
    cannon(t, g) { crack(t, 1.0 * g, 1800); noise(t, 0.5, "lowpass", 1700, 140, 1.2 * g, 0.7, 0.002); noise(t, 0.22, "bandpass", 650, 260, 0.8 * g, 0.8, 0.002); tone(t, "sine", 115, 42, 0.35, 0.7 * g, 0.002); tone(t, "triangle", 210, 70, 0.14, 0.5 * g, 0.001); noise(t + 0.12, 1.1, "lowpass", 450, 90, 0.35 * g, 0.7, 0.08); },
    // a mortar: no crack at all, a hollow "thoomp" from the tube
    mortar(t, g) { tone(t, "sine", 230, 52, 0.28, 1.0 * g, 0.004); noise(t, 0.22, "bandpass", 420, 240, 0.9 * g, 3.5, 0.004); noise(t, 0.3, "lowpass", 600, 120, 0.5 * g); metal(t + 0.02, 0.3 * g, 310, 0.25, [1, 2.6]); },
    // a rocket: the pop of ignition and a tearing whoosh that climbs away
    rocket(t, g) { crack(t, 0.5 * g, 1500); noise(t, 0.08, "lowpass", 900, 300, 0.5 * g); noise(t + 0.02, 0.7, "bandpass", 500, 3000, 0.55 * g, 1.6, 0.05); voice(t + 0.02, { type: "sawtooth", f0: 90, f1: 220, dur: 0.6, gain: 0.07 * g, filt: 700, am: [47, 0.8], attack: 0.04 }); },
    grenade(t, g) { noise(t, 0.1, "bandpass", 1300, 500, 0.3 * g, 1.2); tone(t, "sine", 300, 120, 0.07, 0.25 * g, 0.002); },
    // a jet of burning fuel: a soft-edged roar (no sharp onset, so it never reads as a gunshot), a low rumble
    // under it and a few crackles; shots 0.28 s apart overlap into one continuous gush
    flame(t, g) {
      noise(t, 0.5, "bandpass", 450, 900, 0.32 * g, 0.5, 0.07);
      noise(t, 0.5, "lowpass", 260, 160, 0.42 * g, 0.7, 0.09);
      tone(t, "sawtooth", 55, 48, 0.45, 0.05 * g, 0.08);
      for (let i = 0; i < 3; i++) noise(t + 0.08 + Math.random() * 0.3, 0.018, "highpass", 3800, 3800, 0.13 * g);
    },
    dragonfire(t, g) { defs.flame(t, g * 1.2); tone(t, "sine", 70, 40, 0.5, 0.25 * g, 0.06); noise(t, 0.6, "bandpass", 1200, 2400, 0.12 * g, 0.6, 0.1); },
    breath(t, g) { defs.dragonfire(t, g); },
    melee(t, g) { crack(t, 0.25 * g, 3500); metal(t, 0.6 * g, 1250, 0.1, [1, 2.5]); noise(t, 0.05, "bandpass", 1600, 900, 0.3 * g, 1.5); },
    wrench(t, g) { metal(t, 0.7 * g, 880, 0.12, [1, 2.9, 4.1]); noise(t, 0.03, "highpass", 3000, 3000, 0.12 * g); },
    // explosions and impacts by size (the blast radius in pixels): a bullet strike, a shell burst, a great blast
    boom(t, g, size) {
      const r = size || 20;
      if (r <= 12) { noise(t, 0.07, "bandpass", 1400, 500, 1.1 * g, 1.1, 0.002); tone(t, "sine", 170, 70, 0.06, 0.75 * g, 0.002); return; }
      const s = Math.min(1.5, r / 40);
      crack(t, (0.5 + 0.4 * s) * g, 1400);
      noise(t, 0.35 + s * 0.6, "lowpass", 1800 - 400 * s, 110, 1.3 * g, 0.7, 0.002);
      tone(t, "sine", 125 - 22 * s, 40, 0.3 + s * 0.3, (0.4 + 0.25 * s) * g, 0.002);
      noise(t + 0.02, 0.25 + s * 0.3, "bandpass", 800, 260, 0.8 * g, 0.8, 0.008);
      if (s > 0.7) { noise(t + 0.15, 0.9 + s * 0.6, "lowpass", 380, 80, 0.35 * g, 0.7, 0.1); debris(t + 0.15, 0.3 * g, 4, 0.6); }
    },
    // ---- unit-specific attack sounds (game.js plays atk_<kind> for a unit's main weapon when there is one) ----
    // Steam Walker: twin autocannons, left then right barrel; each shot a short punchy thump with a steam chuff
    atk_walker(t, g) {
      for (const [dt, f] of [[0, 150], [0.22, 135]]) {
        crack(t + dt, 0.4 * g, 2400); noise(t + dt, 0.1, "lowpass", 1700, 450, 0.7 * g, 0.7, 0.001); tone(t + dt, "sine", f, 50, 0.1, 0.55 * g, 0.001);
        noise(t + dt + 0.03, 0.12, "bandpass", 4500, 3000, 0.08 * g, 1.2);
      }
    },
    // Clockwork Spider: a pincer snapping shut on a spring
    atk_spider(t, g) { tone(t, "square", 700, 300, 0.04, 0.1 * g, 0.001); noise(t, 0.03, "highpass", 3200, 2500, 0.3 * g); clank(t + 0.025, g * 0.5, 320); },
    // Mite: a tiny clockwork nip
    atk_mite(t, g) { tone(t, "square", 2200, 1500, 0.03, 0.06 * g, 0.001); noise(t, 0.02, "bandpass", 3600, 2600, 0.16 * g, 1); },
    // Sprig: a small wooden thwack
    atk_sprig(t, g) { wood(t, 0.5 * g, 430); noise(t, 0.04, "bandpass", 1100, 700, 0.25 * g, 2); },
    // Briar Archer: the bowstring's twang and the arrow leaving
    // the Briar Archer's bow: a soft, damped thrum of the string (low, no ringing note), a dry tick of the release, a
    // little creak of the limb, and the faint airy hiss of the arrow going; about a tenth of a second and quiet, so a
    // volley patters instead of ringing as a chord (built by measurement: dev/audio.js; it was a plucked lute note with
    // a bright hiss and a wood knock, tonal and harsh)
    atk_archer(t, g) {
      noise(t, 0.055, "lowpass", 620, 240, 0.55 * g, 0.8, 0.002);
      tone(t, "sine", 112, 80, 0.06, 0.32 * g, 0.002);
      noise(t, 0.012, "bandpass", 1300, 1200, 0.16 * g, 1.4, 0.001);
      noise(t + 0.006, 0.03, "bandpass", 560, 520, 0.07 * g, 5, 0.004);
      noise(t + 0.012, 0.08, "bandpass", 1900, 1300, 0.05 * g, 0.8, 0.02);
    },
    // Thornspear: the spear's thrust (a swish) and the hit
    atk_sentinel(t, g) { noise(t, 0.09, "bandpass", 1800, 3600, 0.25 * g, 1.2, 0.02); noise(t + 0.08, 0.06, "lowpass", 900, 250, 0.5 * g); wood(t + 0.08, 0.3 * g, 300); },
    // Thornweaver: a heavier volley of thorns from a creaking briar
    atk_thornweaver(t, g) { creak(t, g * 0.6, 90, 0.12); for (let i = 0; i < 3; i++) defs.thorn(t + 0.08 + i * 0.035, g * 0.75); },
    // Gyrocopter: a short rattling machine-gun burst
    atk_gyro(t, g) { for (let i = 0; i < 4; i++) defs.mg(t + i * 0.055, g * (1 - i * 0.08)); },
    // Dreadnought: a deck gun, deeper and longer than an Ironclad's
    atk_dreadnought(t, g) { defs.cannon(t, g); tone(t, "sine", 70, 32, 0.7, 0.45 * g, 0.004); noise(t + 0.1, 1.3, "lowpass", 480, 80, 0.4 * g, 0.7, 0.1); },
    // Landship: the main battery, the biggest gun on the field
    atk_landship(t, g) { defs.cannon(t, g * 1.1); tone(t, "sine", 62, 28, 0.9, 0.5 * g, 0.004); noise(t, 0.18, "bandpass", 900, 300, 0.6 * g, 0.8, 0.002); noise(t + 0.15, 1.6, "lowpass", 420, 70, 0.45 * g, 0.7, 0.12); metal(t + 0.05, 0.4 * g, 130, 0.8, [1, 2.2, 3.4]); },
    // ---- defences (game.js plays atk_<kind> for a tower's weapon too) ----
    // Gatling Tower: a crank-driven rotary gun. Each shot (0.45 s apart) is a burst of five rounds off the turning
    // barrels, under the whirr of the barrel cluster spinning up and the ratchet of the crank, so a tower in a fight
    // rattles on without a gap instead of ticking like a slow rifle
    atk_tower(t, g) {
      voice(t, { type: "sawtooth", f0: 70, f1: 105, dur: 0.46, gain: 0.05 * g, ftype: "bandpass", filt: 900, q: 2, am: [36, 0.7], attack: 0.03 });
      noise(t, 0.46, "bandpass", 2400, 2900, 0.05 * g, 4, 0.03);
      for (let i = 0; i < 5; i++) {
        const u = t + i * 0.075, k = 1 - i * 0.06;
        crack(u, 0.42 * g * k, 2400 + (i % 2) * 300);
        noise(u, 0.045, "bandpass", 1350, 750, 0.55 * g * k, 1.2, 0.001);
        tone(u, "sine", 150, 72, 0.045, 0.32 * g * k, 0.001);
        tone(u + 0.012, "square", 1900, 1700, 0.012, 0.03 * g, 0.001);           // the spent case off the feed
      }
    },
    // Cannon Tower: the big gun's crack and roar, then the breech thrown open and a fresh shell rammed home
    atk_cannontower(t, g) {
      defs.cannon(t, g);
      tone(t, "sine", 92, 36, 0.5, 0.35 * g, 0.003);
      clank(t + 0.55, 0.55 * g, 520);
      clank(t + 0.78, 0.4 * g, 380);
      noise(t + 0.7, 0.12, "lowpass", 900, 300, 0.25 * g, 0.8, 0.01);
    },
    // Quillspire: a volley of barbed quills flung skyward, each a sharp whip through the air
    atk_watcher(t, g) {
      creak(t, g * 0.35, 150, 0.1, 240);
      for (let i = 0; i < 4; i++) {
        const u = t + 0.03 + i * 0.045;
        noise(u, 0.12, "bandpass", 2200 + i * 300, 6500, 0.3 * g * (1 - i * 0.12), 2.2, 0.004);
        wood(u, 0.14 * g, 1100 + i * 90);
      }
    },
    // Glimmerwing: a shimmering orb loosed with a rising chime
    glimmer(t, g) {
      noise(t, 0.35, "bandpass", 1400, 4200, 0.22 * g, 2, 0.03);
      [1568, 2093, 2637].forEach((f, i) => tone(t + i * 0.04, "sine", f * 0.8, f, 0.35, 0.06 * g, 0.01));
      tone(t, "sine", 220, 440, 0.25, 0.12 * g, 0.02);
    },
    blade(t, g) { shing(t, g); noise(t + 0.03, 0.06, "lowpass", 900, 300, 0.25 * g); },        // Veilblade's cut
    // ---- Verdant Court weapons: wood, sap, teeth ----
    thorn(t, g) { noise(t, 0.07, "bandpass", 3800, 1800, 0.35 * g, 2.5, 0.002); wood(t, 0.2 * g, 900); },
    acid(t, g) { noise(t, 0.22, "bandpass", 900, 2600, 0.35 * g, 3, 0.02); gurgle(t + 0.04, 0.7 * g, 3); noise(t, 0.05, "lowpass", 500, 200, 0.3 * g); },
    spore(t, g) { noise(t, 0.16, "lowpass", 1400, 300, 0.45 * g, 0.7, 0.01); tone(t, "sine", 270, 130, 0.12, 0.25 * g, 0.004); noise(t + 0.05, 0.25, "bandpass", 5000, 3000, 0.04 * g, 2, 0.05); },
    bite(t, g) { crack(t, 0.3 * g, 2200); noise(t, 0.05, "bandpass", 1800, 900, 0.5 * g, 1.5); voice(t, { type: "sawtooth", f0: 190, f1: 110, dur: 0.1, gain: 0.12 * g, filt: 900, am: [40, 0.6], attack: 0.01 }); },
    gore(t, g) { thud(t, 0.6 * g, 120, 0.14); noise(t, 0.08, "bandpass", 900, 400, 0.4 * g, 1); voice(t + 0.02, { type: "sawtooth", f0: 120, f1: 80, dur: 0.16, gain: 0.14 * g, filt: 500, am: [28, 0.7], attack: 0.02 }); },
    sting(t, g) { voice(t, { type: "sawtooth", f0: 700 + Math.random() * 200, f1: 1100, dur: 0.08, gain: 0.1 * g, filt: 2600, am: [90, 0.6], attack: 0.008 }); crack(t + 0.05, 0.1 * g, 3500); },
    talon(t, g) { noise(t, 0.1, "bandpass", 1800, 4200, 0.45 * g, 0.8, 0.015); noise(t + 0.07, 0.06, "lowpass", 1100, 300, 0.4 * g); screech(t, 0.35 * g, 1900, 0.12); },
    stomp(t, g) { tone(t, "sine", 95, 38, 0.4, 0.7 * g, 0.003); noise(t, 0.4, "lowpass", 800, 100, 1.0 * g, 0.7, 0.003); noise(t, 0.15, "bandpass", 450, 200, 0.6 * g, 0.9, 0.003); crack(t, 0.3 * g, 900); debris(t + 0.12, 0.25 * g, 4, 0.4, true); },
    // Behemoth's Bark Ward: a creak of living wood closing round it, and the crack of it splintering
    ward(t, g) { noise(t, 0.5, "bandpass", 260, 700, 0.55 * g, 3); tone(t, "triangle", 180, 320, 0.4, 0.12 * g); for (let i = 0; i < 4; i++) noise(t + 0.05 + i * 0.06, 0.05, "bandpass", 1400, 1100, 0.18 * g, 4); },
    wardbreak(t, g) { noise(t, 0.05, "bandpass", 2600, 1500, 0.7 * g, 0.7); for (let i = 0; i < 6; i++) noise(t + i * 0.03, 0.06, "bandpass", 1800 - i * 150, 900, 0.3 * g, 3); noise(t, 0.35, "lowpass", 600, 120, 0.4 * g); },
    // ---- abilities ----
    // Stormcaller's lightning: the air charging up, then the bolt
    lightning(t, g) { voice(t, { type: "sawtooth", f0: 80, f1: 900, dur: 1.3, gain: 0.14 * g, ftype: "bandpass", filt: 1100, q: 1.5, am: [60, 0.5], attack: 0.9 }); crackle(t + 0.4, 0.4 * g, 8, 0.9); noise(t, 1.3, "lowpass", 200, 500, 0.12 * g, 0.7, 0.9); },
    bolt(t, g) { crack(t, 1.2 * g, 4500); noise(t, 0.09, "highpass", 5000, 2500, 0.9 * g, 0.7, 0.001); noise(t + 0.02, 1.3, "lowpass", 1600, 100, 1.2 * g, 0.7, 0.004); tone(t, "sine", 85, 36, 0.6, 0.5 * g, 0.003); noise(t + 0.3, 1.2, "bandpass", 260, 120, 0.25 * g, 0.8, 0.2); },
    // the storm-struck tree's arc: a dry crack and a short electric buzz (a tenth of a second), no thunder: quieter and
    // far shorter than the Stormcaller's strike, as it fires every 0.8 s
    arc(t, g) { crack(t, 1.0 * g, 5200); noise(t, 0.04, "highpass", 6000, 3500, 0.5 * g, 0.7, 0.0008); voice(t + 0.008, { type: "sawtooth", f0: 118, f1: 104, dur: 0.12, gain: 0.07 * g, ftype: "bandpass", filt: 2200, q: 2.5, am: [180, 0.8], attack: 0.003 }); noise(t + 0.01, 0.1, "bandpass", 2600, 1800, 0.12 * g, 2.5, 0.002); tone(t, "sine", 160, 70, 0.07, 0.18 * g, 0.001); },
    chain(t, g) { for (let i = 0; i < 5; i++) noise(t + i * 0.025, 0.03, "bandpass", 3600, 2200, 0.3 * g, 0.8); tone(t, "square", 1700, 1100, 0.12, 0.04 * g); tone(t, "sine", 240, 120, 0.1, 0.12 * g, 0.002); },
    entangle(t, g) { noise(t, 0.6, "bandpass", 300, 900, 0.5 * g, 1.5, 0.05); creak(t, 0.8 * g, 70, 0.5, 160); for (let i = 0; i < 6; i++) wood(t + 0.08 + i * 0.07, 0.3 * g, 500 + i * 60); },
    blight(t, g) { noise(t, 1.1, "bandpass", 1800, 500, 0.3 * g, 1.2, 0.2); voice(t, { type: "sawtooth", f0: 140, f1: 90, dur: 1.0, gain: 0.08 * g, filt: 600, am: [13, 0.8], attack: 0.2 }); gurgle(t + 0.2, 0.5 * g, 6); },
    bloomheal(t, g) { [523, 659, 784, 1047, 1319].forEach((f, i) => pluck(t + i * 0.09, f, 0.22 * g, "harp")); noise(t, 0.9, "bandpass", 5000, 7000, 0.04 * g, 2, 0.3); },
    heal(t, g) { bell(t, 1319, 0.05 * g, 0.6); bell(t + 0.09, 1760, 0.04 * g, 0.7); },
    blink(t, g) { noise(t, 0.22, "bandpass", 800, 5000, 0.25 * g, 2.5, 0.08); tone(t, "sine", 1800, 300, 0.2, 0.08 * g, 0.01); bell(t + 0.2, 2349, 0.05 * g, 0.5); },
    mark(t, g) { for (let i = 0; i < 3; i++) tone(t + i * 0.07, "sine", 2400 - i * 300, 2300 - i * 300, 0.12, 0.06 * g, 0.004); noise(t, 0.3, "bandpass", 6000, 4000, 0.04 * g, 3, 0.05); },
    morph(t, g) { rustle(t, g, 0.4); creak(t + 0.05, 0.9 * g, 80, 0.4, 150); tone(t + 0.3, "sine", 300, 620, 0.16, 0.12 * g, 0.03); },       // a Sprig takes root, land turns to Bloom
    mitedrop(t, g) { clank(t, 0.6 * g, 500); clicks(t + 0.08, g, 5, 0.035, 2600); hiss(t, 0.5 * g, 0.2, 4000); },
    roar(t, g) { roar(t, g, 62, 1.3); },                                                          // the Dragon's Roar
    emerge_dragon(t, g) { for (let i = 0; i < 5; i++) wood(t + i * 0.05, g * 0.8, 240 + i * 70); noise(t, 0.3, "highpass", 2500, 1500, 0.4 * g); roar(t + 0.25, 0.9 * g, 70, 1.2); flap(t + 0.8, g, 2, 0.3); },
    emerge_landship(t, g) { defs.boom(t, g * 0.7, 30); foghorn(t + 0.1, 0.8 * g, 73, 1.2); engine(t + 0.1, 1.2 * g, 38, 1.3, 5, 50); hiss(t + 0.2, g, 0.9, 3800); debris(t + 0.1, 0.5 * g, 6, 0.8); },
    takeoff(t, g) { flap(t, 1.2 * g, 4, 0.26); noise(t, 1.1, "bandpass", 300, 700, 0.3 * g, 0.7, 0.3); growl(t + 0.2, 0.6 * g, 55, 0.6); },
    sacrifice(t, g) { rustle(t, g, 0.3); tone(t, "sine", 700, 250, 0.3, 0.12 * g, 0.02); bell(t + 0.25, 392, 0.1 * g, 1.2); },
    overdrive(t, g) { whistle(t, 1.1 * g, 880, 0.7); hiss(t, 1.6 * g, 0.9, 3600); thud(t, 0.5 * g, 90, 0.25); metal(t, 0.6 * g, 410, 0.9, [1, 2.4, 3.9, 5.6]); },
    touchdown(t, g) { defs.stomp(t, g); flap(t, 0.8 * g, 1, 0); },
    klaxon(t, g) { horn(t, 0.5 * g, 880, 0.13, 1); horn(t + 0.15, 0.5 * g, 660, 0.13, 1); },
    // ---- deaths, by what dies and how big it was (size: body radius in tiles, or a building's width) ----
    // a soldier: the body and the rifle hitting the ground
    die_infantry(t, g) { thud(t, 0.5 * g, 110, 0.12); noise(t + 0.02, 0.12, "lowpass", 800, 250, 0.3 * g); rattle(t + 0.06, 0.9 * g, 0.15); clank(t + 0.12, 0.25 * g, 620 + Math.random() * 300); },
    // one of the fey: a chime going out and leaves settling
    die_fey(t, g) { const f = 1568 + Math.random() * 400; tone(t, "sine", f, f * 0.5, 0.45, 0.09 * g, 0.004); tone(t, "sine", f * 1.5, f * 0.75, 0.3, 0.04 * g, 0.004); rustle(t + 0.05, 1.2 * g, 0.35); thud(t + 0.1, 0.25 * g, 120, 0.08); },
    // a beast: a falling cry (deeper for a bigger animal) and the body
    die_beast(t, g, size) {
      const s = size || 0.45, f = 520 / (0.5 + s * 1.6);
      voice(t, { type: "sawtooth", f0: f * 1.25, f1: f * 0.5, dur: 0.3 + s * 0.4, gain: 0.26 * g, ftype: "bandpass", filt: f * 3.2, q: 1.5, sweep: f * 1.6, am: [30, 0.6], attack: 0.02, hold: 0.2 });
      noise(t, 0.2 + s * 0.2, "bandpass", 900, 400, 0.14 * g, 0.9, 0.02);
      thud(t + 0.2 + s * 0.25, (0.3 + 0.4 * s) * g, 130 - 50 * Math.min(1, s), 0.1 + 0.1 * s);
    },
    // a machine: the boiler goes, plates and gears scatter, steam escapes
    die_mech(t, g, size) {
      const s = Math.min(1.5, size || 0.5);
      defs.boom(t, g * (0.6 + 0.3 * s), 16 + 28 * s);
      metal(t + 0.02, (0.5 + 0.5 * s) * g, 420 / (0.6 + s), 0.5 + 0.4 * s, [1, 2.4, 3.9, 5.6]);
      debris(t + 0.08, 0.6 * g, 3 + Math.round(5 * s), 0.4 + 0.5 * s);
      hiss(t + 0.1, (0.6 + 0.6 * s) * g, 0.5 + 0.5 * s, 4200);
    },
    // an aircraft: the burst, then the engine winding down as it falls
    die_air(t, g, size) {
      const s = Math.min(1.5, size || 0.6);
      defs.boom(t, g * 0.7, 18 + 22 * s);
      voice(t + 0.05, { type: "sawtooth", f0: 240 / (0.5 + s), f1: 60 / (0.5 + s), dur: 0.8 + 0.5 * s, gain: 0.16 * g, filt: 900, am: [17, 0.8], attack: 0.03, hold: 0.2 });
      noise(t + 0.1, 0.8 + 0.5 * s, "bandpass", 1200, 300, 0.2 * g, 0.8, 0.05);
      debris(t + 0.3, 0.5 * g, 4, 0.8);
    },
    // a Concord building: the blast, masonry and iron coming down, a long rumble
    die_building(t, g, size) {
      const s = Math.min(1, (size || 3) / 4);
      defs.boom(t, g, 40 + 30 * s);
      noise(t + 0.2, 1.4 + s, "lowpass", 750, 90, 0.6 * g, 0.7, 0.25);
      for (let i = 0; i < 3 + Math.round(3 * s); i++) thud(t + 0.25 + Math.random() * (0.8 + s * 0.6), 0.35 * g, 70 + Math.random() * 60, 0.15);
      debris(t + 0.2, 0.7 * g, 6 + Math.round(6 * s), 1.2 + s * 0.6);
      metal(t + 0.3, 0.5 * g, 180 + Math.random() * 60, 1.1, [1, 2.2, 3.5, 4.9]);
    },
    // a Court building: a great trunk cracking and the canopy coming down
    die_grove(t, g, size) {
      const s = Math.min(1, (size || 3) / 4);
      crack(t, 0.5 * g, 1500); noise(t, 0.12, "bandpass", 1300, 500, 0.5 * g, 1.5, 0.002);
      for (let i = 0; i < 6; i++) noise(t + 0.04 + i * 0.05 + Math.random() * 0.03, 0.06, "bandpass", 1900 - i * 180, 800, 0.25 * g, 3);
      creak(t + 0.1, 1.6 * g, 60, 0.9 + s * 0.5, 28);
      thud(t + 0.5 + s * 0.4, (0.6 + 0.4 * s) * g, 75, 0.3); noise(t + 0.5 + s * 0.4, 0.9, "lowpass", 400, 60, 0.5 * g, 0.7, 0.02);
      noise(t + 0.3, 1.3, "bandpass", 3600, 2000, 0.22 * g, 1, 0.3);
      debris(t + 0.4, 0.6 * g, 5 + Math.round(4 * s), 1.0, true);
    },
    die_thornwall(t, g) { rustle(t, 1.2 * g, 0.5); creak(t, 1.6 * g, 90, 0.4, 50); thud(t + 0.2, 0.3 * g, 110, 0.1); },
    die_dragon(t, g) { roar(t, 1.1 * g, 80, 1.8); thud(t + 1.5, 0.9 * g, 60, 0.4); noise(t + 1.5, 1.2, "lowpass", 400, 50, 0.6 * g, 0.7, 0.01); flap(t + 0.4, g, 3, 0.35); },
    die_landship(t, g) { defs.die_mech(t, g * 1.2, 1.5); defs.boom(t + 0.45, g * 0.9, 50); defs.boom(t + 0.95, g, 70); foghorn(t + 0.1, 0.5 * g, 60, 1.4); },

    // ============ construction ============
    // hammering while a Concord building goes up: a hammer on iron, sometimes a saw or a rivet
    build_concord(t, g) {
      const k = Math.random();
      if (k < 0.6) { metal(t, 0.55 * g, 700 + Math.random() * 500, 0.14, [1, 2.76, 4.1]); thud(t, 0.2 * g, 200, 0.05); if (Math.random() < 0.5) metal(t + 0.19, 0.4 * g, 760 + Math.random() * 400, 0.12, [1, 2.76, 4.1]); }
      else if (k < 0.85) { for (let i = 0; i < 3; i++) noise(t + i * 0.13, 0.11, "bandpass", 2400, i % 2 ? 2800 : 1700, 0.14 * g, 4, 0.03); }
      else { crack(t, 0.25 * g, 2500); thud(t, 0.25 * g, 260, 0.05); hiss(t + 0.03, 0.4 * g, 0.12, 5000); }
    },
    // a Court building growing: creaking stems, unfolding leaves, a bud popping
    build_court(t, g) {
      const k = Math.random();
      if (k < 0.5) creak(t, 0.7 * g, 70 + Math.random() * 60, 0.3, 150 + Math.random() * 80);
      else if (k < 0.8) rustle(t, 1.1 * g, 0.3);
      else { tone(t, "sine", 320 + Math.random() * 200, 700, 0.09, 0.14 * g, 0.01); rustle(t + 0.05, 0.6 * g, 0.15); }
    },
    // ---- one signature sound per building (played softly when you select it, and after the completion flourish) ----
    b_hall(t, g) { [523, 392, 440, 294].forEach((f, i) => bell(t + i * 0.32, f, 0.16 * g, 1.6)); },
    b_tenement(t, g) { for (const dt of [0, 0.14, 0.42]) wood(t + dt, 0.9 * g, 190); noise(t + 0.5, 0.25, "bandpass", 900, 700, 0.06 * g, 2, 0.08); },
    b_pump(t, g) { for (const dt of [0, 0.42]) { hiss(t + dt, g, 0.3, 3200); thud(t + dt, 0.2 * g, 140, 0.1); } gurgle(t + 0.15, g, 5); },
    b_barracks(t, g) { [392, 523, 659, 784].forEach((f, i) => horn(t + i * 0.17, 0.6 * g, f, i === 3 ? 0.45 : 0.15, 0.8)); },     // a bugle: G C E G
    b_academy(t, g) { [784, 988, 1175, 1568, 1175].forEach((f, i) => { tone(t + i * 0.09, "triangle", f, f * 0.995, 0.35, 0.12 * g, 0.002); tone(t + i * 0.09, "square", f * 2, f * 2, 0.05, 0.02 * g, 0.002); }); },
    b_foundry(t, g) { for (const dt of [0, 0.32]) { metal(t + dt, g, 410, 0.9, [1, 2.4, 3.9, 5.6]); noise(t + dt, 0.05, "highpass", 2500, 2500, 0.25 * g); } tone(t, "sine", 70, 45, 0.6, 0.25 * g); },
    b_heavyfoundry(t, g) { defs.b_foundry(t, g); ratchet(t + 0.7, g, 10, 0.045, 900, 1020); hiss(t + 0.6, g, 0.5, 4200); },
    b_works(t, g) { crackle(t, 1.3 * g, 6, 0.3); tone(t, "sawtooth", 90, 1800, 0.25, 0.07 * g); metal(t + 0.3, 0.5 * g, 520, 0.3, [1, 2.4]); ratchet(t + 0.35, g, 8, 0.05, 1800, 1800); },
    b_tower(t, g) { for (let i = 0; i < 12; i++) { const dt = 0.5 * (1 - Math.pow(1 - i / 12, 1.6)); tone(t + dt, "square", 900 + i * 40, 850 + i * 40, 0.015, 0.06 * g); } clank(t + 0.55, 0.5 * g, 300); },
    b_cannontower(t, g) { servo(t, g, 120, 200, 0.4); clank(t + 0.42, 0.9 * g, 120); thud(t + 0.42, 0.3 * g, 100, 0.1); },
    b_lodge(t, g) { [392, 392, 523, 659].forEach((f, i) => horn(t + i * 0.2, 0.4 * g, f, i === 3 ? 0.6 : 0.16, 0.3)); },             // a hunting horn
    b_aerodrome(t, g) { voice(t, { type: "sawtooth", f0: 40, f1: 95, dur: 1.2, gain: 0.14 * g, filt: 500, am: [13, 0.7], attack: 0.3, hold: 0.6 }); noise(t, 1.1, "bandpass", 300, 520, 0.14 * g, 1.2, 0.3); },
    b_watchtower(t, g) { clicks(t, g, 2, 0.12, 1500); bell(t + 0.3, 1320, 0.12 * g, 0.9); },
    b_mine(t, g) { clicks(t, g, 2, 0.1, 600); },
    b_dock(t, g) { for (let i = 0; i < 3; i++) clank(t + i * 0.18, 0.7 * g, 600 - i * 40); creak(t + 0.3, g, 60, 0.4); bell(t + 0.6, 392, 0.1 * g, 1.2); },
    b_slipway(t, g) { for (let i = 0; i < 3; i++) clank(t + i * 0.22, g, 180 + i * 15); hiss(t + 0.7, g, 0.6, 4500); },
    b_heartgrove(t, g) { [262, 330, 392, 523].forEach((f, i) => { pluck(t + i * 0.18, f, 0.3 * g, "harp"); bell(t + i * 0.18, f * 2, 0.04 * g, 1.6); }); noise(t, 1.5, "lowpass", 600, 200, 0.1 * g, 0.7, 0.3); },
    b_lanternshroom(t, g) { for (let i = 0; i < 4; i++) tone(t + i * 0.09, "sine", 600 + i * 150, 900 + i * 150, 0.25, 0.08 * g, 0.03); },
    b_glade(t, g) { [659, 784, 988, 1175].forEach((f, i) => flute(t + i * 0.12, 0.5 * g, f, f, i === 3 ? 0.5 : 0.14)); rustle(t, 0.5 * g, 0.6); },
    b_moonwell(t, g) { gurgle(t, g, 4); bell(t + 0.3, 523, 0.1 * g, 2); bell(t + 0.5, 784, 0.07 * g, 2); },
    b_sanctum(t, g) { [880, 1320, 1760].forEach((f, i) => bell(t + i * 0.25, f, 0.1 * g, 1.8)); },
    b_hollow(t, g) { growl(t, 0.5 * g, 60, 0.6); noise(t, 0.5, "lowpass", 500, 150, 0.3 * g); gurgle(t + 0.4, g, 3); },
    b_den(t, g) { growl(t, 0.9 * g, 62, 1.1, 48); snort(t + 0.8, 0.6 * g, 1); },
    b_eyrie(t, g) { noise(t, 1.1, "bandpass", 500, 900, 0.18 * g, 0.7, 0.3); chirp(t + 0.25, g, 2300); chirp(t + 0.6, g, 2600); flap(t + 0.1, g * 0.6, 2, 0.2); },
    b_mooneyrie(t, g) { defs.b_eyrie(t, g); bell(t + 0.4, 1047, 0.08 * g, 1.6); },
    b_thornspitter(t, g) { for (let i = 0; i < 3; i++) defs.thorn(t + i * 0.12, g); },
    b_watcher(t, g) { flute(t, 0.4 * g, 1400, 1800, 0.3); flute(t + 0.25, 0.4 * g, 1800, 1400, 0.3); },
    b_shrine(t, g) { for (const dt of [0, 0.3]) thud(t + dt, 0.5 * g, 110, 0.3); chimes(t + 0.55, g, [784, 988, 1319], 0.14); },
    b_nightbower(t, g) { hoot(t, g, 330); noise(t, 0.8, "bandpass", 2000, 1200, 0.08 * g, 1.5, 0.3); bell(t + 0.35, 932, 0.08 * g, 1.5); bell(t + 0.55, 1397, 0.05 * g, 1.5); },
    b_thornwall(t, g) { rustle(t, g, 0.45); creak(t + 0.1, g, 60, 0.4); },
    b_roost(t, g) { growl(t, g * 0.7, 55, 0.9); chimes(t + 0.5, g, [659, 880], 0.2); },
    b_spire(t, g) { bell(t, 220, 0.14 * g, 2.2); noise(t, 1.2, "bandpass", 500, 300, 0.08 * g, 2, 0.4); },
    b_relic(t, g) { engine(t, 0.6 * g, 36, 0.9, 4); bell(t + 0.3, 277, 0.1 * g, 1.8); },
    // court / concord fallbacks for a building without its own
    b_court(t, g) { rustle(t, g, 0.3); wood(t + 0.1, g, 520); },
    b_concord(t, g) { wood(t, g, 190); clank(t + 0.12, 0.5 * g, 420); },

    // ============ interface ============
    // the order tick under every command, and its two flavours when no unit voice plays
    click(t, g) { tone(t, "triangle", 1800, 1500, 0.03, 0.08 * g, 0.001); noise(t, 0.012, "highpass", 4000, 4000, 0.05 * g); },
    command(t, g) { wood(t, 0.22 * g, 700); wood(t + 0.055, 0.18 * g, 930); },
    command_atk(t, g) { wood(t, 0.22 * g, 930); wood(t + 0.05, 0.22 * g, 700); crack(t, 0.04 * g, 4000); },
    rally(t, g) { wood(t, 0.25 * g, 520); bell(t + 0.07, 1047, 0.06 * g, 0.5); noise(t + 0.02, 0.18, "bandpass", 1800, 900, 0.05 * g, 1.5, 0.05); },     // a flag planted
    // a blueprint stamped down / a seed pressed into the Bloom
    place_concord(t, g) { thud(t, 0.4 * g, 150, 0.09); metal(t, 0.5 * g, 620, 0.14, [1, 2.4]); wood(t + 0.13, 0.35 * g, 300); },
    place_court(t, g) { thud(t, 0.3 * g, 130, 0.08); rustle(t, 0.8 * g, 0.2); tone(t + 0.08, "sine", 380, 640, 0.12, 0.12 * g, 0.02); },
    // a building finished. Concord: a steam whistle and a brass chime. Court: a harp blooming upward and a wood chime.
    complete_concord(t, g) { whistle(t, 0.9 * g, 990, 0.42); metal(t + 0.3, 1.1 * g, 660, 1.3, [1, 2, 3.01, 4.2]); metal(t + 0.46, 0.9 * g, 880, 1.4, [1, 2, 3.01, 4.2]); hiss(t + 0.02, 0.4 * g, 0.5, 4200); },
    complete_court(t, g) { [392, 494, 587, 784, 988, 1175].forEach((f, i) => pluck(t + i * 0.075, f, (0.22 + i * 0.02) * g, "harp")); wood(t + 0.5, 0.5 * g, 1175); wood(t + 0.62, 0.45 * g, 1568); bell(t + 0.5, 2349, 0.03 * g, 1.2); },
    // a unit ready. Concord: a short toot and the gate's clunk. Court: a wooden flute's rising call.
    ready_concord(t, g) { whistle(t, 0.8 * g, 1180, 0.22); clank(t + 0.2, 0.3 * g, 300); },
    ready_court(t, g) { flute(t, 0.6 * g, 784, 784, 0.12); flute(t + 0.13, 0.6 * g, 1175, 1175, 0.26); wood(t, 0.25 * g, 784); },
    ready(t, g) { defs.ready_concord(t, g); },
    // research done. Concord: the telegraph chatters and a desk bell answers. Court: a rising chime of glass.
    research_concord(t, g) { ratchet(t, 1.2 * g, 7, 0.04, 1500, 2300); bell(t + 0.3, 1568, 0.2 * g, 1.3); bell(t + 0.42, 2093, 0.14 * g, 1.3); },
    research_court(t, g) { [784, 988, 1175, 1568].forEach((f, i) => bell(t + i * 0.1, f, 0.16 * g, 1.3)); pluck(t, 392, 0.25 * g, "harp"); noise(t + 0.2, 0.7, "bandpass", 6000, 8000, 0.03 * g, 3, 0.2); },
    research(t, g) { defs.research_concord(t, g); },
    // other good news (an add-on grown, a relic captured, work begun)
    good(t, g) { bell(t, 784, 0.12 * g, 0.9); bell(t + 0.13, 1175, 0.1 * g, 1.1); },
    complete(t, g) { defs.good(t, g); },
    capture(t, g) { metal(t, 1.1 * g, 330, 1.4, [1, 2, 3.01, 4.2]); horn(t + 0.1, 0.5 * g, 294, 0.18, 0.5); horn(t + 0.3, 0.55 * g, 440, 0.4, 0.6); },
    // a refused order: a dull double knock, not a buzzer
    error(t, g) { for (const dt of [0, 0.13]) { tone(t + dt, "triangle", 196, 150, 0.09, 0.3 * g, 0.004); noise(t + dt, 0.05, "lowpass", 600, 250, 0.16 * g); } },
    // not enough coal or aether: an empty purse, two falling clinks
    poor(t, g) { metal(t, 0.55 * g, 1320, 0.16, [1, 2.7]); metal(t + 0.14, 0.5 * g, 990, 0.2, [1, 2.7]); tone(t + 0.14, "triangle", 165, 130, 0.12, 0.2 * g, 0.004); },
    // supply blocked: a pressure valve chuffing twice against a closed pipe
    supply(t, g) { for (const dt of [0, 0.24]) { hiss(t + dt, 1.2 * g, 0.16, 2600); thud(t + dt, 0.3 * g, 180, 0.07); } horn(t + 0.05, 0.3 * g, 147, 0.36, 0.25); },
    // the base under attack: a fire bell, hammered
    alarm_base(t, g) { for (let i = 0; i < 5; i++) { metal(t + i * 0.15, (i % 2 ? 0.8 : 1) * g, 1175, 0.5, [1, 2.4, 3.6, 5.2]); crack(t + i * 0.15, 0.06 * g, 3000); } horn(t, 0.35 * g, 147, 0.8, 0.3); },
    // the army under attack: a bugle's falling call over a drum
    alarm_army(t, g) { horn(t, 0.9 * g, 587, 0.13, 0.9); horn(t + 0.15, 0.9 * g, 587, 0.13, 0.9); horn(t + 0.3, 1.0 * g, 440, 0.4, 0.9); for (const dt of [0, 0.15, 0.3]) thud(t + dt, 0.3 * g, 130, 0.08); },
    // a great threat (a boss on its way, a boss fallen): a low brass warning and a tolling bell
    alert(t, g) { horn(t, 1.0 * g, 110, 0.9, 0.5); horn(t, 0.7 * g, 164.8, 0.9, 0.5); for (let i = 0; i < 2; i++) metal(t + 0.1 + i * 0.4, 1.0 * g, 523, 1.0, [1, 2, 2.76, 4.07]); },
    ping(t, g) { tone(t, "sine", 1568, 1560, 0.35, 0.12 * g, 0.003); tone(t + 0.12, "sine", 2093, 2080, 0.4, 0.09 * g, 0.003); },
    // the countdown: a clock's tock; then the whistle that starts the shift
    count(t, g) { wood(t, 0.8 * g, 620); tone(t, "sine", 1240, 1230, 0.12, 0.05 * g, 0.002); },
    go(t, g) { whistle(t, 1.0 * g, 880, 0.7); metal(t + 0.05, 0.8 * g, 440, 1.2, [1, 2, 3.01, 4.2]); },
    chat(t, g) { wood(t, 0.25 * g, 1175); },
    // short stingers for the end of a battle when the music is switched off (music.js plays the real cues)
    victory(t, g) { [[294, 0.16], [370, 0.16], [440, 0.16], [587, 0.8]].forEach(([f, d], i) => { horn(t + i * 0.17, 0.8 * g, f, d, 0.8); horn(t + i * 0.17, 0.4 * g, f * 1.5, d, 0.6); }); metal(t + 0.51, g, 587, 1.6, [1, 2, 3.01, 4.2]); thud(t + 0.51, 0.5 * g, 80, 0.3); },
    defeat(t, g) { [[294, 0.4], [277, 0.4], [233, 0.4], [147, 1.4]].forEach(([f, d], i) => horn(t + i * 0.42, 0.8 * g, f, d + 0.1, 0.25)); thud(t + 1.26, 0.7 * g, 60, 0.6); metal(t + 1.26, 0.6 * g, 147, 2.2, [1, 2.4, 3.6]); },
  };
  for (const k in voices) for (const [m, pre] of ["sel_", "mov_", "chg_"].entries()) defs[pre + k] = (t, g) => voices[k](t, g, m);

  // The mixing desk: decibels added to each sound so that every family sits at its own level (big guns over rifles
  // over small arms, unit voices under all combat, notices over ticks) however its recipe above happens to add up.
  // Measured, not tuned by ear: `node dev/audio.js levels` renders every sound, compares its loudest 100 ms with its
  // family's target (dev/audio.html, family()) and prints this table. Run it again after changing or adding sounds.
  const LEVEL = {rifle: -13, sniper: -14, snipe: -15, gatling: -13, mg: -14, autocannon: -12, cannon: -10, mortar: -14, rocket: -3, grenade: -6, flame: 2, dragonfire: -4, 
    breath: -4, melee: -6, wrench: -5, boom: -15, atk_walker: -12, atk_spider: -12, atk_mite: 1, atk_sprig: -2, atk_archer: -7, atk_sentinel: -1, atk_thornweaver: -1, 
    atk_gyro: -14, atk_dreadnought: -11, atk_landship: -11, atk_tower: -13, atk_cannontower: -10, atk_watcher: -2, glimmer: -5, blade: -8, 
    thorn: -2, acid: 2, spore: -8, bite: -2, gore: -10, sting: 3, talon: -7, stomp: -12, ward: -1, wardbreak: -4, lightning: 7, bolt: -14, arc: -21, chain: -5, 
    entangle: 5, blight: -4, bloomheal: -7, heal: 1, mark: 2, morph: 1, mitedrop: -5, roar: -6, emerge_dragon: -5, emerge_landship: -5, takeoff: 3, sacrifice: -5, 
    overdrive: -9, touchdown: -12, klaxon: -6, die_infantry: -7, die_fey: -6, die_beast: -7, die_mech: -13, die_air: -12, die_building: -11, die_grove: -4, 
    die_thornwall: -4, die_dragon: -8, die_landship: -13, build_concord: -9, build_court: -4, b_hall: -8, b_tenement: -4, b_pump: -4, b_barracks: -9, b_academy: -2, 
    b_foundry: -13, b_heavyfoundry: -12, b_works: -3, b_tower: 2, b_cannontower: -6, b_lodge: -6, b_aerodrome: -1, b_watchtower: -6, b_mine: 2, b_dock: -3, 
    b_slipway: -7, b_heartgrove: -8, b_lanternshroom: 3, b_glade: -6, b_moonwell: -4, b_sanctum: -7, b_hollow: 3, b_den: -3, b_mooneyrie: -3, b_thornspitter: 1, 
    b_watcher: -6, b_shrine: -7, b_nightbower: -4, b_thornwall: 3, b_roost: -2, b_spire: -7, b_relic: -6, b_court: -7, b_concord: -5, click: 2, command: 4, 
    command_atk: 1, rally: 1, place_concord: -7, place_court: -5, complete_concord: -4, complete_court: -4, ready_court: -3, research_concord: -6, research_court: -6, 
    research: -6, complete: 1, capture: -4, error: -2, poor: -2, supply: -6, alarm_army: -4, alert: -7, ping: -5, count: -7, go: -3, chat: 2, victory: -4, defeat: -5, 
    sel_engineer: -6, mov_engineer: -4, chg_engineer: -7, sel_rifleman: 2, mov_rifleman: 2, chg_rifleman: -6, sel_flamer: 2, mov_flamer: -6, chg_flamer: 1, 
    sel_rocketeer: 2, mov_rocketeer: 2, chg_rocketeer: 2, sel_surgeon: 3, mov_surgeon: 1, chg_surgeon: 3, sel_sniper: 4, mov_sniper: 4, sel_mite: 2, mov_mite: 2, 
    chg_mite: 4, sel_spider: -1, mov_spider: -1, chg_spider: 1, sel_walker: -9, mov_walker: -9, chg_walker: -5, sel_ironclad: -7, mov_ironclad: -8, chg_ironclad: -7, 
    sel_mortar: -7, mov_mortar: -7, chg_mortar: -6, sel_gyro: -5, mov_gyro: -4, chg_gyro: -4, sel_dropship: -7, mov_dropship: -9, chg_dropship: -8, sel_dreadnought: -10, 
    mov_dreadnought: -9, chg_dreadnought: -9, chg_balloon: -2, sel_landship: -10, mov_landship: -10, chg_landship: -10, mov_sprig: -6, chg_sprig: 4, sel_archer: -6, 
    mov_archer: -7, chg_archer: -7, sel_sentinel: -8, mov_sentinel: -6, chg_sentinel: -9, sel_oracle: -7, mov_oracle: -6, chg_oracle: -8, sel_veilblade: -1, 
    mov_veilblade: 11, chg_veilblade: -4, sel_stormcaller: -4, mov_stormcaller: -2, chg_stormcaller: -4, sel_thornweaver: -1, mov_thornweaver: 3, chg_thornweaver: 5, 
    mov_glimmerwing: 2, sel_wolf: -2, chg_wolf: -11, sel_boar: 5, mov_boar: -4, chg_boar: -6, sel_spitter: 1, mov_spitter: 4, chg_spitter: 5, sel_swarm: -2, 
    mov_swarm: -2, chg_swarm: -5, mov_roc: 1, chg_roc: -1, sel_behemoth: -6, mov_behemoth: -8, chg_behemoth: -9, sel_duskowl: -5, mov_duskowl: -6, chg_duskowl: -6, 
    sel_dragon: -5, mov_dragon: -2, chg_dragon: -13, sel_mech: -8, mov_mech: -8, chg_mech: -2, sel_infantry: 1, chg_infantry: -2, sel_beast: -2, mov_beast: 2, 
    chg_beast: -4, sel_fey: -5, mov_fey: -6, chg_fey: -6};
  const LEVEL_LIN = {};
  for (const k in LEVEL) LEVEL_LIN[k] = Math.pow(10, LEVEL[k] / 20);

  // which bus a sound belongs on when the caller doesn't say (SFX.at always uses sfx, select and order ui)
  const UI = new Set(["click", "command", "command_atk", "rally", "place_concord", "place_court", "complete_concord", "complete_court", "ready", "ready_concord", "ready_court",
    "research", "research_concord", "research_court", "good", "complete", "capture", "error", "poor", "supply", "alarm_base", "alarm_army", "alert", "ping", "count", "go", "chat", "victory", "defeat"]);
  const isVoice = (name) => /^(sel|mov|chg)_/.test(name);
  // reverb send by family: big things ring in the valley, the interface stays close
  function sendOf(name, bus) {
    if (bus === "ui") return isVoice(name) ? 0.1 : /^(complete|research|alarm|alert|go|victory|defeat|capture)/.test(name) ? 0.22 : 0.04;
    return /^(cannon|sniper|snipe|bolt|boom|atk_dreadnought|atk_landship|die_|roar|emerge|mortar|stomp)/.test(name) ? 0.34 : 0.16;
  }

  // Make one sound on a rig at time t. o: { gain, size, pan (-1..1), lp (low-pass Hz for far sounds), bus, vary }.
  // Returns the time it ends. This is the only door into the defs, for the game and for offline rendering alike.
  function emit(rig, name, t, o) {
    o = o || {};
    const ctx = rig.ctx, bus = o.bus || (UI.has(name) || isVoice(name) ? "ui" : "sfx");
    const strip = ctx.createGain();
    let tail = strip;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; f.Q.value = 0.5; tail.connect(f); tail = f; }
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); tail.connect(p); tail = p; }
    tail.connect(rig.bus[bus]);
    const send = sendOf(name, bus);
    if (send > 0) { const s = ctx.createGain(); s.gain.value = send; tail.connect(s); s.connect(rig.revIn); }
    ac = ctx; cur = rig; out = strip; tEnd = t;
    pv = o.vary ? Math.pow(2, (Math.random() - 0.5) * o.vary / 6) : 1;        // vary: the pitch spread in semitones
    try { defs[name](t, (o.gain === undefined ? 1 : o.gain) * (LEVEL_LIN[name] || 1), o.size); } catch (e) { console.warn("sfx", name, e); }
    ac = null; cur = null; out = null;
    return tEnd;
  }

  // The live door: throttles, polyphony caps and density compensation, then emit().
  // o: { size, pan, lp, bus, delay (seconds from now), vary }
  function fire(name, gain, o) {
    if (!live || live.held || !defs[name]) return 0;
    o = o || {};
    const bus = o.bus || (UI.has(name) || isVoice(name) ? "ui" : "sfx");
    if (VOL[bus] <= 0) return 0;
    const t = live.ctx.currentTime;
    if (last[name] !== undefined && t - last[name] < (MIN_GAP[name] || 0.03)) return 0;
    let same = 0, total = 0;
    for (let i = active.length - 1; i >= 0; i--) {
      const a = active[i];
      if (a.end <= t) { active.splice(i, 1); continue; }
      if (a.name === name) same++;
      if (a.bus === "sfx") total++;
    }
    if (same >= (POLY[name] || 4)) return 0;
    if (bus === "sfx" && total >= MAX_SFX && gain < 0.85) return 0;       // a full field: only the near and loud get through
    last[name] = t;
    // several of the same thing at once add up, so each newcomer is turned down a little
    const end = emit(live, name, t + 0.004 + (o.delay || 0) + (bus === "sfx" ? Math.random() * 0.012 : 0),
      { gain: gain / (1 + 0.2 * same), size: o.size, pan: o.pan, lp: o.lp, bus, vary: o.vary !== undefined ? o.vary : (bus === "sfx" ? 1 : 0.3) });
    active.push({ name, bus, end: Math.min(end, t + 1.2) });
    return end;
  }
  function play(name, gain, size) { fire(name, gain === undefined ? 1 : gain, { size }); }

  // A sound at a place on the battlefield. nx, ny: where it is on the screen, 0..1 across and down (beyond that it is
  // off-screen). It pans with nx, fades from the centre of the view outward, and off-screen it quickly gets quiet
  // and muffled, silent about a screen away.
  function at(name, nx, ny, size) {
    if (!name) return;
    const dx = nx - 0.5, dy = ny - 0.5, off = Math.max(Math.abs(dx), Math.abs(dy)) - 0.5;
    if (off > 0.9) return;
    let g = 1 - 0.4 * Math.min(1, Math.hypot(dx, dy) / 0.7);
    if (off > 0) g *= Math.exp(-off * 3.3);
    if (off < 0.35 && typeof MUSIC !== "undefined" && !CALM.test(name)) MUSIC.excite(0.016 * g);
    fire(name, g, { size, pan: Math.max(-0.85, Math.min(0.85, dx * 1.5)), lp: off > 0.04 ? 9000 * Math.exp(-off * 3) : 0, bus: "sfx" });
  }

  // ---- unit voices ----
  const voiceName = (pre, kind, tags) => {
    tags = tags || [];
    return pre + (voices[kind] ? kind : tags.includes("mech") ? "mech" : tags.includes("beast") ? "beast" : tags.includes("fey") ? "fey" : "infantry");
  };
  // the sound for the top unit / building of a new selection: its own if it has one, else one for its kind.
  // Selecting the same kind again and again gets quieter, so box-selecting through an army doesn't nag.
  function select(kind, tags, isBld, faction) {
    if (!live) return;
    if (isBld) return fire(defs["b_" + kind] ? "b_" + kind : faction === "court" ? "b_court" : "b_concord", 0.42, { bus: "ui", vary: 0 });
    const t = live.ctx.currentTime, again = kind === voiceKind && t - voiceT < 2.5;
    if (again && t < voiceEnd) return;
    voiceKind = kind; voiceT = t;
    const end = fire(voiceName("sel_", kind, tags), again ? 0.38 : 0.62);
    if (end) voiceEnd = end;
  }
  // an order given: the tick always, and the unit's answer ("yes" for a move, "attack!") unless one is still
  // sounding. mode: "mov" | "atk" | "rally"
  function order(kind, tags, mode, isBld) {
    if (!live) return;
    if (isBld || mode === "rally") return fire("rally", 0.8);
    fire(mode === "atk" ? "command_atk" : "command", 0.7);
    const t = live.ctx.currentTime;
    if (!kind || t < voiceEnd - 0.05 || t - voiceT < 0.5) return;
    voiceKind = ""; voiceT = t;
    const end = fire(voiceName(mode === "atk" ? "chg_" : "mov_", kind, tags), 0.55, { delay: 0.06 });
    if (end) voiceEnd = end;
  }
  // ---- notifications ----
  const fac = (f) => (f === "court" ? "court" : "concord");
  // a building of ours is finished: the faction's flourish, then the building's own sound under it
  function built(kind, faction) {
    const f = DATA.buildings[kind] ? fac(DATA.buildings[kind].faction) : fac(faction);
    fire("complete_" + f, 0.9);
    if (defs["b_" + kind]) fire("b_" + kind, 0.4, { bus: "ui", delay: 0.55, vary: 0 });
  }
  // a unit of ours has left its building: the faction's call, and now and then the newcomer's own voice
  function ready(kind, faction) {
    if (!live) return;
    const u = DATA.units[kind], t = live.ctx.currentTime;
    fire("ready_" + (u ? fac(u.faction) : fac(faction)), 0.8);
    if (u && t - readyT > 5 && t > voiceEnd) { readyT = t; const end = fire(voiceName("sel_", kind, u.tags), 0.4, { delay: 0.3 }); if (end) voiceEnd = end; }
  }
  // the server's messages to the player (game.js "msg"): pick the sound from what kind of news it is
  function message(m, faction) {
    const text = m.text || "";
    if (m.alert) fire("alert", 0.9);
    else if (m.bk) built(m.bk, faction);
    else if (m.good) fire(/researched/.test(text) ? "research_" + fac(faction) : /captured/.test(text) ? "capture" : "good", 0.9);
    else if (/supply/i.test(text)) fire("supply", 0.9);
    else if (/^Not enough/.test(text)) fire("poor", 0.9);
    else if (/taken from you/.test(text)) fire("alarm_base", 0.8);
    else if (/^(Cannot|Can't|Requires|Queue|Build an|Grow |A pump|That ability|Only one|Snipe|Wisp|Each|There's no|The Dragon|The Roost|Mirror)/.test(text)) fire("error", 0.9);
  }
  // which death sound a thing of this kind makes
  function death(kind) {
    const b = DATA.buildings[kind], u = DATA.units[kind];
    if (b) return kind === "thornwall" ? "die_thornwall" : kind === "mine" ? null : b.faction === "court" ? "die_grove" : "die_building";
    if (!u) return null;
    if (defs["die_" + kind]) return "die_" + kind;
    const tags = u.tags || [];
    return tags.includes("mech") ? (tags.includes("air") ? "die_air" : "die_mech") : tags.includes("beast") ? "die_beast" : tags.includes("fey") ? "die_fey" : "die_infantry";
  }
  // the end of a battle: the music's cue if the music is on, else a short stinger of our own
  function stinger(kind) {
    if (!kind) return;
    if (typeof MUSIC !== "undefined" && MUSIC.cue(kind)) return;
    fire(kind, 1);
  }

  function setVolume(v, bus) {
    bus = bus || "sfx";
    VOL[bus] = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(VOL_KEY[bus], String(VOL[bus])); } catch (e) { }
    if (live) live.bus[bus].gain.setTargetAtTime(busGain(bus), live.ctx.currentTime, 0.03);
  }
  // the sliders that are ours alone (the in-game menu's "Sound volume" is wired in game.js)
  function wire(id, bus) {
    const el = typeof document !== "undefined" && document.getElementById(id);
    if (!el) return;
    el.value = VOL[bus];
    el.addEventListener("input", (e) => { setVolume(+e.target.value, bus); for (const o of document.querySelectorAll("input[data-vol=" + bus + "]")) if (o !== el) o.value = VOL[bus]; if (bus === "ui") fire("command", 1); });
  }
  wire("mVolU", "ui"); wire("mVolM", "music"); wire("tVolM", "music");
  // every button of the title screen, the lobby and the in-game menus answers with the same small click
  if (typeof document !== "undefined") document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#lobby button, #menu button, #over button")) fire("click", 1); });

  const has = (name) => !!defs[name];
  return { play, at, select, order, built, ready, message, death, stinger, setVolume, has, init, arrive, emit, makeRig, makeReverb, pluckBuf, busGain,
    get volume() { return VOL.sfx; }, vol: (bus) => VOL[bus], get rig() { return live; },
    names: () => Object.keys(defs), LEVEL, busOf: (name) => (UI.has(name) || isVoice(name) ? "ui" : "sfx") };
})();
