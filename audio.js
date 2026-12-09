// Synthesized sound effects (Web Audio) — no audio files needed.
"use strict";
const SFX = (() => {
  let ac = null, master = null, noiseBuf = null;
  let vol = 0.6;
  try { const v = parseFloat(localStorage.getItem("ba_vol")); if (!isNaN(v)) vol = v; } catch (e) { }
  const last = {};
  const MIN_GAP = { flame: 0.12, mg: 0.05, sniper: 0.05, rifle: 0.03, gatling: 0.05, autocannon: 0.04, melee: 0.06, boom: 0.05, grenade: 0.05, rocket: 0.05, cannon: 0.05, mortar: 0.06, wrench: 0.12,
    atk_walker: 0.1, atk_spider: 0.06, atk_mite: 0.04, atk_sprig: 0.05, atk_sentinel: 0.06, atk_thornweaver: 0.05, atk_gyro: 0.08, atk_dreadnought: 0.08, glimmer: 0.08, dragonfire: 0.12,
    thorn: 0.04, acid: 0.06, spore: 0.05, bite: 0.05, gore: 0.06, sting: 0.04, talon: 0.06, stomp: 0.1, chain: 0.05, lightning: 0.1, bolt: 0.08 };

  function init() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = vol;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  addEventListener("pointerdown", init);
  addEventListener("keydown", init);

  function env(g, t, peak, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function noise(t, dur, type, f0, f1, gain, q, attack) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q || 0.9;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); env(g, t, gain, attack || 0.004, dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  function tone(t, type, f0, f1, dur, gain, attack) {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); env(g, t, gain, attack || 0.004, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(t, f, gain, dur) {
    for (const [m, a] of [[1, 1], [2.76, 0.4], [5.4, 0.18]]) tone(t, "sine", f * m, f * m * 0.998, dur / m, gain * a, 0.002);
  }
  // a filtered oscillator whose loudness (am: [Hz, depth 0..1]) and pitch (vib: [Hz, Hz]) wobble: engines, rotors, growls, hoots
  function voice(t, o) {
    const dur = o.dur, osc = ac.createOscillator(); osc.type = o.type || "sawtooth";
    osc.frequency.setValueAtTime(o.f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 || o.f0), t + dur);
    const f = ac.createBiquadFilter(); f.type = o.ftype || "lowpass"; f.frequency.value = o.filt || 900; f.Q.value = o.q || 1;
    const am = ac.createGain(), g = ac.createGain(); env(g, t, o.gain, o.attack || 0.03, dur);
    osc.connect(f); f.connect(am); am.connect(g); g.connect(master);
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
    for (const x of lfos) { x.start(t); x.stop(t + dur + 0.05); }
  }
  // ---- building blocks for the selection sounds (equipment, engines, creatures; no voices)
  function steps(t, g, n, gap, heavy) {
    for (let i = 0; i < n; i++) { const dt = t + i * gap; noise(dt, 0.06, "lowpass", heavy ? 380 : 650, 120, (heavy ? 0.5 : 0.32) * g); tone(dt, "sine", heavy ? 90 : 140, 60, 0.05, (heavy ? 0.3 : 0.12) * g); }
  }
  function clicks(t, g, n, gap, f) {           // bolts, latches, ratchets: tiny metallic ticks
    for (let i = 0; i < n; i++) { const dt = t + i * gap; tone(dt, "square", f, f * 0.8, 0.014, 0.05 * g, 0.001); noise(dt, 0.02, "highpass", 3500, 3500, 0.16 * g); }
  }
  function rattle(t, g, dur) { for (let i = 0; i < 6; i++) { const dt = t + Math.random() * dur; noise(dt, 0.025, "highpass", 4200, 4200, 0.12 * g); tone(dt, "triangle", 2400 + Math.random() * 1600, 2200, 0.03, 0.03 * g, 0.001); } }
  function hiss(t, g, dur, f) { noise(t, dur, "bandpass", f || 5000, (f || 5000) * 0.6, 0.22 * g, 0.8); }
  function clank(t, g, f) { [1, 2.3, 3.7].forEach((m, k) => tone(t, "sine", f * m, f * m * 0.99, 0.35 / (k + 1), 0.16 * g / (k + 1), 0.001)); noise(t, 0.04, "lowpass", 1200, 300, 0.4 * g); }
  function engine(t, g, f, dur, chug) { voice(t, { type: "sawtooth", f0: f * 0.8, f1: f, dur, gain: 0.32 * g, filt: f * 5, am: [chug, 0.75], attack: 0.08 }); }
  function rustle(t, g, dur) { noise(t, dur, "bandpass", 3200, 2200, 0.16 * g, 1.2); noise(t + dur * 0.4, dur * 0.6, "bandpass", 4200, 2600, 0.1 * g, 1.5); }
  function flap(t, g, n, gap) { for (let i = 0; i < n; i++) noise(t + i * gap, 0.14, "lowpass", 1100, 220, 0.5 * g); }
  function growl(t, g, f, dur) {
    voice(t, { type: "sawtooth", f0: f * 1.15, f1: f * 0.85, dur, gain: 0.3 * g, filt: f * 6, am: [24, 0.7], vib: [5, f * 0.04], attack: 0.06 });
    noise(t, dur, "lowpass", 500, 200, 0.18 * g);
  }
  function snort(t, g) { for (const dt of [0, 0.16]) noise(t + dt, 0.12, "bandpass", 700, 260, 0.6 * g, 2.5); }
  function chirp(t, g, f) { tone(t, "sine", f, f * 1.45, 0.06, 0.12 * g, 0.004); tone(t + 0.08, "sine", f * 1.1, f * 1.6, 0.05, 0.1 * g, 0.004); }
  function hoot(t, g, f) { voice(t, { type: "sine", f0: f * 1.06, f1: f * 0.92, dur: 0.26, gain: 0.22 * g, filt: 1600, vib: [6, 4], attack: 0.05 }); }
  function creak(t, g, f, dur) { voice(t, { type: "square", f0: f, f1: f * 1.3, dur, gain: 0.12 * g, ftype: "bandpass", filt: 700, q: 4, am: [11, 0.9], attack: 0.04 }); }
  function chimes(t, g, fs, gap) { fs.forEach((f, i) => bell(t + i * gap, f, 0.09 * g, 0.9)); }
  function shing(t, g) {        // a drawn / slicing blade: a fast airy swish and a short steel ring
    noise(t, 0.14, "highpass", 1800, 7000, 0.45 * g);
    noise(t, 0.1, "bandpass", 5200, 2600, 0.2 * g, 2);
    for (const [f, a] of [[2650, 1], [3980, 0.6], [6120, 0.35]]) tone(t + 0.02, "sine", f, f * 0.997, 0.32, 0.05 * g * a, 0.002);
  }

  const defs = {
    // weapons
    rifle(t, g) { noise(t, 0.22, "bandpass", 2600, 700, 0.9 * g, 0.7); noise(t, 0.06, "lowpass", 600, 200, 0.9 * g); tone(t, "sine", 180, 55, 0.14, 0.55 * g); noise(t + 0.06, 0.35, "lowpass", 900, 200, 0.18 * g); },
    gatling(t, g) { noise(t, 0.05, "highpass", 2800, 2200, 0.45 * g); tone(t, "square", 240, 160, 0.03, 0.07 * g); },
    autocannon(t, g) { noise(t, 0.16, "lowpass", 1500, 400, 0.9 * g); tone(t, "sine", 120, 45, 0.16, 0.7 * g); },
    cannon(t, g) { noise(t, 0.6, "lowpass", 800, 90, 1.2 * g); tone(t, "sine", 85, 28, 0.5, 1.0 * g); },
    mortar(t, g) { tone(t, "sine", 190, 45, 0.32, 1.0 * g); noise(t, 0.3, "lowpass", 600, 120, 0.7 * g); },
    rocket(t, g) { noise(t, 0.75, "bandpass", 450, 2800, 0.55 * g, 1.6); noise(t, 0.08, "lowpass", 900, 300, 0.4 * g); },
    // a jet of burning fuel: a soft-edged roar (no sharp onset, so it never reads as a gunshot), a low rumble
    // under it and a few crackles; shots 0.28 s apart overlap into one continuous gush
    flame(t, g) {
      noise(t, 0.5, "bandpass", 450, 900, 0.32 * g, 0.5, 0.07);
      noise(t, 0.5, "lowpass", 260, 160, 0.42 * g, 0.7, 0.09);
      tone(t, "sawtooth", 55, 48, 0.45, 0.05 * g, 0.08);
      for (let i = 0; i < 3; i++) noise(t + 0.08 + Math.random() * 0.3, 0.018, "highpass", 3800, 3800, 0.13 * g);
    },
    dragonfire(t, g) { defs.flame(t, g * 1.2); tone(t, "sine", 70, 40, 0.5, 0.25 * g, 0.06); },
    sniper(t, g) { noise(t, 0.3, "bandpass", 3200, 600, 1.1 * g, 0.6); tone(t, "sine", 140, 40, 0.25, 0.8 * g); noise(t + 0.1, 0.9, "lowpass", 700, 150, 0.25 * g); },
    snipe(t, g) { defs.sniper(t, g * 1.2); tone(t + 0.05, "sine", 2400, 900, 0.5, 0.06 * g); },
    mg(t, g) { defs.gatling(t, g); },
    b_lodge(t, g) { [392, 392, 523, 659].forEach((f, i) => tone(t + i * 0.2, "sine", f, f * 0.99, i === 3 ? 0.6 : 0.18, 0.13 * g, 0.03)); },
    b_aerodrome(t, g) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(40, t); o.frequency.linearRampToValueAtTime(95, t + 1);
      const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; const gg = ac.createGain(); env(gg, t, 0.12 * g, 0.3, 1.3);
      o.connect(f); f.connect(gg); gg.connect(master); o.start(t); o.stop(t + 1.35); },
    b_watchtower(t, g) { tone(t, "triangle", 1400, 1380, 0.05, 0.12 * g); tone(t + 0.12, "triangle", 1700, 1680, 0.05, 0.12 * g); bell(t + 0.3, 1320, 0.12 * g, 0.9); },
    b_mine(t, g) { tone(t, "square", 600, 590, 0.03, 0.05 * g); tone(t + 0.1, "square", 600, 590, 0.03, 0.05 * g); },
    b_cannontower(t, g) { defs.b_tower(t, g); },
    grenade(t, g) { noise(t, 0.12, "bandpass", 1300, 500, 0.25 * g, 1.2); },
    melee(t, g) { tone(t, "square", 1500, 1150, 0.05, 0.1 * g); tone(t, "triangle", 3100, 2800, 0.09, 0.08 * g); },
    wrench(t, g) { tone(t, "triangle", 900, 850, 0.08, 0.12 * g); noise(t, 0.04, "highpass", 3000, 3000, 0.1 * g); },
    boom(t, g, size) {
      const s = Math.min(1.5, (size || 20) / 40);
      noise(t, 0.5 + s * 0.6, "lowpass", 1000, 50, 1.3 * g); tone(t, "sine", 75, 24, 0.45 + s * 0.3, 0.9 * g);
    },
    // unit-specific attack sounds (game.js plays atk_<kind> for a unit's main weapon when there is one)
    // Steam Walker: twin autocannons, left then right barrel; each shot a short punchy thump with a steam chuff
    atk_walker(t, g) {
      for (const [dt, f] of [[0, 150], [0.22, 135]]) {
        noise(t + dt, 0.1, "lowpass", 1700, 450, 0.7 * g); tone(t + dt, "sine", f, 50, 0.1, 0.5 * g);
        noise(t + dt + 0.03, 0.12, "bandpass", 4500, 3000, 0.08 * g, 1.2);
      }
    },
    // Clockwork Spider: a pincer snapping shut on a spring
    atk_spider(t, g) { tone(t, "square", 700, 300, 0.04, 0.1 * g, 0.001); noise(t, 0.03, "highpass", 3200, 2500, 0.3 * g); clank(t + 0.025, g * 0.5, 320); },
    // Mite: a tiny clockwork nip
    atk_mite(t, g) { tone(t, "square", 2600, 1900, 0.025, 0.05 * g, 0.001); noise(t, 0.02, "highpass", 5000, 5000, 0.12 * g); },
    // Sprig: a small wooden thwack
    atk_sprig(t, g) { noise(t, 0.05, "bandpass", 1100, 700, 0.4 * g, 2); tone(t, "triangle", 420, 260, 0.06, 0.12 * g, 0.002); },
    // Thornspear: the spear's thrust (a swish) and the hit
    atk_sentinel(t, g) { noise(t, 0.09, "bandpass", 1800, 3600, 0.25 * g, 1.2, 0.02); noise(t + 0.08, 0.06, "lowpass", 900, 250, 0.5 * g); tone(t + 0.08, "triangle", 300, 150, 0.08, 0.15 * g); },
    // Thornweaver: a heavier volley of thorns from a creaking briar
    atk_thornweaver(t, g) { creak(t, g * 0.6, 90, 0.12); for (let i = 0; i < 3; i++) defs.thorn(t + 0.08 + i * 0.035, g * 0.75); },
    // Gyrocopter: a short rattling machine-gun burst
    atk_gyro(t, g) { for (let i = 0; i < 4; i++) { noise(t + i * 0.055, 0.04, "bandpass", 2400, 1500, 0.5 * g, 1); tone(t + i * 0.055, "square", 210, 140, 0.025, 0.06 * g); } },
    // Dreadnought: a deck gun, deeper and longer than an Ironclad's
    atk_dreadnought(t, g) { defs.cannon(t, g); tone(t, "sine", 55, 22, 0.8, 0.7 * g); noise(t + 0.1, 0.9, "lowpass", 400, 60, 0.4 * g); },
    // Glimmerwing: a shimmering orb loosed with a rising chime
    glimmer(t, g) {
      noise(t, 0.35, "bandpass", 1400, 4200, 0.22 * g, 2, 0.03);
      [1568, 2093, 2637].forEach((f, i) => tone(t + i * 0.04, "sine", f * 0.8, f, 0.35, 0.06 * g, 0.01));
      tone(t, "sine", 220, 440, 0.25, 0.12 * g, 0.02);
    },
    // Verdant Court
    thorn(t, g) { noise(t, 0.08, "bandpass", 3800, 1800, 0.35 * g, 2.5); tone(t, "triangle", 900, 400, 0.06, 0.08 * g); },
    acid(t, g) { noise(t, 0.25, "bandpass", 900, 2400, 0.35 * g, 3); for (let i = 0; i < 3; i++) tone(t + 0.05 + i * 0.05, "sine", 500 + Math.random() * 400, 900, 0.04, 0.08 * g); },
    spore(t, g) { noise(t, 0.18, "lowpass", 1400, 300, 0.4 * g); tone(t, "sine", 260, 140, 0.12, 0.15 * g); },
    bite(t, g) { noise(t, 0.05, "bandpass", 1800, 900, 0.5 * g, 1.5); tone(t, "sawtooth", 160, 90, 0.08, 0.1 * g); },
    gore(t, g) { noise(t, 0.12, "lowpass", 900, 200, 0.7 * g); tone(t, "sawtooth", 110, 60, 0.15, 0.15 * g); },
    sting(t, g) { tone(t, "sawtooth", 1300 + Math.random() * 300, 1100, 0.05, 0.03 * g); },
    talon(t, g) { noise(t, 0.09, "highpass", 3000, 1500, 0.4 * g); tone(t, "square", 1800, 900, 0.07, 0.04 * g); },
    stomp(t, g) { tone(t, "sine", 70, 28, 0.45, 1.0 * g); noise(t, 0.4, "lowpass", 400, 60, 0.9 * g); },
    // Behemoth's Bark Ward: a creak of living wood closing round it, and the crack of it splintering
    ward(t, g) { noise(t, 0.5, "bandpass", 260, 700, 0.55 * g, 3); tone(t, "triangle", 180, 320, 0.4, 0.12 * g); for (let i = 0; i < 4; i++) noise(t + 0.05 + i * 0.06, 0.05, "bandpass", 1400, 1100, 0.18 * g, 4); },
    wardbreak(t, g) { noise(t, 0.05, "highpass", 3000, 1800, 0.6 * g); for (let i = 0; i < 6; i++) noise(t + i * 0.03, 0.06, "bandpass", 1800 - i * 150, 900, 0.3 * g, 3); noise(t, 0.35, "lowpass", 600, 120, 0.4 * g); },
    lightning(t, g) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(900, t + 1.3);
      const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500; f.Q.value = 2; const gg = ac.createGain(); env(gg, t, 0.05 * g, 0.9, 1.35);
      o.connect(f); f.connect(gg); gg.connect(master); o.start(t); o.stop(t + 1.4); },
    bolt(t, g) { noise(t, 0.08, "highpass", 5000, 3000, 1.0 * g); noise(t + 0.02, 1.2, "lowpass", 1200, 60, 1.2 * g); tone(t, "sine", 60, 25, 0.8, 0.8 * g); },
    chain(t, g) { for (let i = 0; i < 5; i++) noise(t + i * 0.025, 0.03, "highpass", 4000, 3000, 0.25 * g); tone(t, "square", 2200, 1600, 0.12, 0.03 * g); },
    entangle(t, g) { noise(t, 0.6, "bandpass", 300, 900, 0.5 * g, 1.5); for (let i = 0; i < 6; i++) noise(t + i * 0.07, 0.04, "highpass", 2500, 2500, 0.2 * g); },
    b_heartgrove(t, g) { [262, 330, 392, 523].forEach((f, i) => bell(t + i * 0.18, f, 0.12 * g, 2.2)); noise(t, 1.5, "lowpass", 600, 200, 0.12 * g); },
    b_lanternshroom(t, g) { for (let i = 0; i < 4; i++) tone(t + i * 0.09, "sine", 600 + i * 150, 900 + i * 150, 0.25, 0.08 * g, 0.03); },
    b_bulb(t, g) { tone(t, "sine", 300, 700, 0.18, 0.12 * g, 0.03); },
    b_glade(t, g) { [659, 784, 988, 1175].forEach((f, i) => tone(t + i * 0.12, "sine", f, f, 0.5, 0.1 * g, 0.05)); noise(t, 0.8, "bandpass", 3000, 2000, 0.05 * g, 2); },
    b_sanctum(t, g) { [880, 1320, 1760].forEach((f, i) => bell(t + i * 0.25, f, 0.1 * g, 1.8)); },
    b_hollow(t, g) { tone(t, "sawtooth", 90, 60, 0.6, 0.06 * g, 0.1); noise(t, 0.5, "lowpass", 500, 150, 0.3 * g); tone(t + 0.4, "sine", 200, 120, 0.4, 0.15 * g); },
    b_den(t, g) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(110, t + 0.5); o.frequency.linearRampToValueAtTime(55, t + 1.1);
      const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 400; const gg = ac.createGain(); env(gg, t, 0.2 * g, 0.15, 1.2); o.connect(f); f.connect(gg); gg.connect(master); o.start(t); o.stop(t + 1.25); },
    b_thornspitter(t, g) { for (let i = 0; i < 3; i++) defs.thorn(t + i * 0.12, g); },
    b_watcher(t, g) { tone(t, "sine", 1400, 1800, 0.3, 0.08 * g, 0.05); tone(t + 0.25, "sine", 1800, 1400, 0.3, 0.08 * g, 0.05); },
    b_dock(t, g) { for (let i = 0; i < 4; i++) { tone(t + i * 0.18, "triangle", 600, 580, 0.06, 0.12 * g); noise(t + i * 0.18, 0.05, "highpass", 3000, 3000, 0.15 * g); } defs.b_aerodrome(t + 0.6, g * 0.7); },
    blade(t, g) { shing(t, g); noise(t + 0.03, 0.06, "lowpass", 900, 300, 0.25 * g); },        // Veilblade's cut
    // signature sounds for the buildings that had none
    b_heavyfoundry(t, g) { defs.b_foundry(t, g); for (let i = 0; i < 10; i++) tone(t + 0.7 + i * 0.045, "square", 900 + (i % 2) * 120, 880, 0.02, 0.04 * g, 0.001); hiss(t + 0.6, g, 0.5, 4200); },
    b_moonwell(t, g) { for (let i = 0; i < 4; i++) tone(t + i * 0.16 + Math.random() * 0.04, "sine", 700 + Math.random() * 300, 1500, 0.07, 0.12 * g, 0.004); bell(t + 0.3, 523, 0.1 * g, 2); bell(t + 0.5, 784, 0.07 * g, 2); },
    b_shrine(t, g) { for (const dt of [0, 0.3]) { tone(t + dt, "sine", 110, 70, 0.4, 0.4 * g, 0.004); noise(t + dt, 0.06, "lowpass", 500, 150, 0.3 * g); } chimes(t + 0.55, g, [784, 988, 1319], 0.14); },
    b_eyrie(t, g) { noise(t, 1.1, "bandpass", 500, 900, 0.18 * g, 0.7); chirp(t + 0.25, g, 2300); chirp(t + 0.6, g, 2600); flap(t + 0.1, g * 0.6, 2, 0.2); },
    b_mooneyrie(t, g) { defs.b_eyrie(t, g); bell(t + 0.4, 1047, 0.08 * g, 1.6); },
    b_thornwall(t, g) { rustle(t, g, 0.45); creak(t + 0.1, g, 60, 0.4); },
    b_roost(t, g) { growl(t, g * 0.7, 55, 0.9); chimes(t + 0.5, g, [659, 880], 0.2); },
    b_slipway(t, g) { for (let i = 0; i < 3; i++) clank(t + i * 0.22, g, 180 + i * 15); hiss(t + 0.7, g, 0.6, 4500); },
    // selection: one short sound for the unit at the top of a new selection (see select())
    sel_engineer(t, g) { steps(t, g, 2, 0.17); tone(t + 0.1, "triangle", 900, 860, 0.12, 0.08 * g); },
    sel_rifleman(t, g) { steps(t, g, 2, 0.16); clicks(t + 0.2, g, 1, 0, 2200); clicks(t + 0.32, g, 1, 0, 1700); },
    sel_flamer(t, g) { steps(t, g, 2, 0.2, true); hiss(t + 0.1, g * 0.8, 0.35, 1600); voice(t + 0.05, { type: "sine", f0: 160, f1: 120, dur: 0.3, gain: 0.08 * g, am: [9, 0.8] }); },
    sel_rocketeer(t, g) { rattle(t, g, 0.25); clicks(t + 0.28, g, 1, 0, 1500); steps(t, g * 0.7, 1, 0); },
    sel_surgeon(t, g) { steps(t, g, 2, 0.17); bell(t + 0.12, 2600, 0.04 * g, 0.3); bell(t + 0.2, 3100, 0.035 * g, 0.3); },
    sel_sniper(t, g) { rustle(t, g * 0.8, 0.25); clicks(t + 0.24, g * 0.8, 1, 0, 2600); },
    sel_mite(t, g) { clicks(t, g * 0.8, 7, 0.035, 2600); },
    sel_spider(t, g) { clicks(t, g, 8, 0.04, 1800); hiss(t + 0.28, g * 0.6, 0.18, 5500); },
    sel_walker(t, g) { hiss(t, g, 0.3, 4800); clank(t + 0.2, g, 110); voice(t + 0.05, { type: "sawtooth", f0: 260, f1: 480, dur: 0.25, gain: 0.05 * g, ftype: "bandpass", filt: 900, q: 3 }); },
    sel_ironclad(t, g) { engine(t, g, 52, 0.7, 9); clank(t + 0.45, g * 0.7, 95); },
    sel_mortar(t, g) { engine(t, g, 44, 0.6, 7); clicks(t + 0.3, g, 4, 0.08, 700); },
    sel_gyro(t, g) { noise(t, 0.6, "bandpass", 380, 420, 0.5 * g, 1.2); engine(t, g * 0.5, 120, 0.6, 14); },
    sel_dropship(t, g) { engine(t, g * 0.8, 70, 0.7, 6); creak(t + 0.25, g * 0.6, 55, 0.3); },
    sel_dreadnought(t, g) { engine(t, g, 42, 0.9, 5); bell(t + 0.2, 330, 0.12 * g, 1.2); bell(t + 0.45, 330, 0.08 * g, 1); },
    sel_balloon(t, g) { noise(t, 0.45, "bandpass", 700, 900, 0.4 * g, 0.8); creak(t + 0.3, g * 0.5, 70, 0.25); },
    sel_sprig(t, g) { rustle(t, g, 0.25); bell(t + 0.12, 1760, 0.05 * g, 0.5); },
    sel_archer(t, g) { rustle(t, g * 0.8, 0.22); creak(t + 0.12, g * 0.6, 130, 0.18); tone(t + 0.3, "triangle", 330, 325, 0.25, 0.06 * g, 0.002); },
    sel_sentinel(t, g) { rustle(t, g * 0.6, 0.15); shing(t + 0.08, g * 0.35); steps(t + 0.15, g * 0.8, 1, 0, false); },     // Thornspear: a spear hefted
    sel_oracle(t, g) { chimes(t, g, [1319, 1568, 1976], 0.09); },
    sel_veilblade(t, g) { shing(t, g * 0.55); },
    sel_stormcaller(t, g) { for (let i = 0; i < 5; i++) noise(t + i * 0.035 + Math.random() * 0.02, 0.02, "highpass", 5000, 5000, 0.18 * g); bell(t + 0.1, 440, 0.08 * g, 1.1); },
    sel_thornweaver(t, g) { clicks(t, g * 0.7, 6, 0.05, 900); bell(t + 0.2, 587, 0.07 * g, 1); voice(t + 0.15, { type: "sine", f0: 196, f1: 196, dur: 0.4, gain: 0.05 * g, vib: [5, 3] }); },
    sel_glimmerwing(t, g) { noise(t, 0.4, "bandpass", 1500, 1100, 0.3 * g, 1.5); bell(t + 0.15, 2093, 0.05 * g, 0.7); },
    sel_wolf(t, g) { growl(t, g, 105, 0.45); },
    sel_boar(t, g) { snort(t, g); },
    sel_spitter(t, g) { for (let i = 0; i < 5; i++) tone(t + i * 0.05, "sine", 260 + Math.random() * 240, 700, 0.04, 0.12 * g, 0.004); noise(t, 0.3, "lowpass", 600, 200, 0.2 * g); },
    sel_swarm(t, g) { voice(t, { type: "sawtooth", f0: 190, f1: 215, dur: 0.5, gain: 0.12 * g, filt: 1600, am: [38, 0.6], attack: 0.08 }); },
    sel_roc(t, g) { flap(t, g, 2, 0.2); voice(t + 0.25, { type: "triangle", f0: 1500, f1: 1050, dur: 0.28, gain: 0.07 * g, ftype: "bandpass", filt: 1600, q: 2, vib: [28, 40], attack: 0.02 }); },
    sel_behemoth(t, g) { growl(t, g * 1.2, 52, 0.7); steps(t + 0.15, g, 1, 0, true); },
    sel_duskowl(t, g) { hoot(t, g, 400); hoot(t + 0.32, g * 0.8, 370); flap(t + 0.05, g * 0.5, 1, 0); },
    sel_dragon(t, g) { growl(t, g * 1.3, 46, 0.9); flap(t + 0.35, g, 2, 0.25); },
    sel_landship(t, g) { engine(t, g * 1.2, 38, 1.0, 5); clank(t + 0.5, g, 140); },
    // fallbacks by kind of unit
    sel_mech(t, g) { engine(t, g, 70, 0.5, 9); hiss(t + 0.3, g * 0.6, 0.2); },
    sel_infantry(t, g) { steps(t, g, 2, 0.17); rattle(t, g * 0.6, 0.2); },
    sel_beast(t, g) { growl(t, g, 90, 0.45); },
    sel_fey(t, g) { rustle(t, g, 0.25); chimes(t + 0.1, g, [1175, 1568], 0.1); },
    // interface / economy
    place(t, g) {
      for (const dt of [0, 0.16]) { tone(t + dt, "triangle", 620, 560, 0.09, 0.35 * g); noise(t + dt, 0.07, "bandpass", 2500, 1500, 0.35 * g, 2); tone(t + dt, "sine", 140, 90, 0.08, 0.3 * g); }
    },
    complete(t, g) { bell(t, 660, 0.14 * g, 1.2); bell(t + 0.16, 880, 0.11 * g, 1.2); },
    // one signature sound per building type (played on completion and when you select it)
    b_hall(t, g) { [523, 392, 440, 294].forEach((f, i) => bell(t + i * 0.32, f, 0.16 * g, 1.6)); },
    b_tenement(t, g) {
      for (const dt of [0, 0.14, 0.42]) { noise(t + dt, 0.07, "lowpass", 700, 200, 0.5 * g); tone(t + dt, "triangle", 190, 120, 0.08, 0.25 * g); }
    },
    b_pump(t, g) {
      noise(t, 0.9, "bandpass", 3200, 2200, 0.22 * g, 1.2);
      for (let i = 0; i < 5; i++) tone(t + 0.15 + i * 0.12, "sine", 260 + Math.random() * 260, 520 + Math.random() * 200, 0.08, 0.18 * g);
    },
    b_barracks(t, g) {
      // bugle: G C E G
      [392, 523, 659, 784].forEach((f, i) => {
        const d = i === 3 ? 0.45 : 0.16;
        tone(t + i * 0.17, "sawtooth", f, f, d, 0.06 * g, 0.02); tone(t + i * 0.17, "sine", f, f, d, 0.1 * g, 0.02);
      });
    },
    b_academy(t, g) { [784, 988, 1175, 1568, 1175].forEach((f, i) => { tone(t + i * 0.09, "triangle", f, f * 0.995, 0.35, 0.12 * g, 0.002); tone(t + i * 0.09, "square", f * 2, f * 2, 0.05, 0.02 * g, 0.002); }); },
    b_foundry(t, g) {
      for (const dt of [0, 0.32]) { [1, 2.4, 3.9, 5.6].forEach((m, k) => tone(t + dt, "sine", 410 * m, 405 * m, 0.9 / (k + 1), 0.16 * g / (k + 1), 0.001)); noise(t + dt, 0.05, "highpass", 2500, 2500, 0.25 * g); }
      tone(t, "sine", 70, 45, 0.6, 0.25 * g);
    },
    b_works(t, g) {
      for (let i = 0; i < 6; i++) noise(t + i * 0.05 + Math.random() * 0.03, 0.04, "highpass", 4000, 6000, 0.25 * g);
      tone(t, "sawtooth", 90, 3000, 0.25, 0.05 * g);
      for (let i = 0; i < 8; i++) tone(t + 0.35 + i * 0.05, "square", 1800, 1700, 0.012, 0.05 * g);
    },
    b_tower(t, g) {
      for (let i = 0; i < 12; i++) { const dt = 0.5 * (1 - Math.pow(1 - i / 12, 1.6)); tone(t + dt, "square", 900 + i * 40, 850 + i * 40, 0.015, 0.06 * g); }
      noise(t + 0.55, 0.12, "bandpass", 1600, 900, 0.2 * g);
    },
    research(t, g) { bell(t, 784, 0.3 * g, 1.2); bell(t + 0.12, 988, 0.25 * g, 1.2); bell(t + 0.24, 1175, 0.22 * g, 1.4); },
    ready(t, g) {
      // steam whistle
      const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = 1180;
      const lfo = ac.createOscillator(); lfo.frequency.value = 7; const lg = ac.createGain(); lg.gain.value = 18;
      lfo.connect(lg); lg.connect(o.frequency);
      const gg = ac.createGain(); env(gg, t, 0.12 * g, 0.03, 0.4);
      o.connect(gg); gg.connect(master); o.start(t); lfo.start(t); o.stop(t + 0.45); lfo.stop(t + 0.45);
      noise(t, 0.4, "bandpass", 3500, 3000, 0.06 * g, 2);
    },
    error(t, g) { tone(t, "sawtooth", 150, 140, 0.18, 0.12 * g); tone(t + 0.2, "sawtooth", 120, 110, 0.2, 0.12 * g); },
    alert(t, g) { for (let i = 0; i < 3; i++) bell(t + i * 0.22, 1046, 0.22 * g, 0.5); },
    klaxon(t, g) { tone(t, "square", 880, 860, 0.13, 0.07 * g); tone(t + 0.15, "square", 660, 640, 0.13, 0.07 * g); },
    click(t, g) { tone(t, "triangle", 1800, 1500, 0.03, 0.08 * g); },
    command(t, g) { tone(t, "square", 700, 650, 0.04, 0.05 * g); tone(t + 0.05, "square", 900, 880, 0.04, 0.04 * g); },
  };

  function play(name, gain, size) {
    if (!ac || vol <= 0 || !defs[name]) return;
    const t = ac.currentTime;
    if (last[name] !== undefined && t - last[name] < (MIN_GAP[name] || 0.02)) return;
    last[name] = t;
    try { defs[name](t + 0.005, gain === undefined ? 1 : gain, size); } catch (e) { console.warn("sfx", name, e); }
  }
  // the sound for the top unit / building of a new selection: its own if it has one, else one for its kind
  function select(kind, tags, isBld, faction) {
    if (isBld) return play(defs["b_" + kind] ? "b_" + kind : faction === "court" ? "b_bulb" : "b_tenement", 0.35);
    tags = tags || [];
    const name = defs["sel_" + kind] ? "sel_" + kind : tags.includes("mech") ? "sel_mech" : tags.includes("beast") ? "sel_beast" : tags.includes("fey") ? "sel_fey" : "sel_infantry";
    play(name, 0.7);
  }
  function setVolume(v) {
    vol = v;
    try { localStorage.setItem("ba_vol", String(v)); } catch (e) { }
    if (master) master.gain.value = v;
  }
  const has = (name) => !!defs[name];
  return { play, select, setVolume, has, get volume() { return vol; }, init };
})();
