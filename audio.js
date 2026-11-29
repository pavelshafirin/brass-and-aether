// Synthesized sound effects (Web Audio) — no audio files needed.
"use strict";
const SFX = (() => {
  let ac = null, master = null, noiseBuf = null;
  let vol = 0.6;
  try { const v = parseFloat(localStorage.getItem("ba_vol")); if (!isNaN(v)) vol = v; } catch (e) { }
  const last = {};
  const MIN_GAP = { flame: 0.12, mg: 0.05, sniper: 0.05, rifle: 0.03, gatling: 0.05, autocannon: 0.04, melee: 0.06, boom: 0.05, grenade: 0.05, rocket: 0.05, cannon: 0.05, mortar: 0.06, wrench: 0.12,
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
  function noise(t, dur, type, f0, f1, gain, q) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q || 0.9;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); env(g, t, gain, 0.004, dur);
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

  const defs = {
    // weapons
    rifle(t, g) { noise(t, 0.22, "bandpass", 2600, 700, 0.9 * g, 0.7); noise(t, 0.06, "lowpass", 600, 200, 0.9 * g); tone(t, "sine", 180, 55, 0.14, 0.55 * g); noise(t + 0.06, 0.35, "lowpass", 900, 200, 0.18 * g); },
    gatling(t, g) { noise(t, 0.05, "highpass", 2800, 2200, 0.45 * g); tone(t, "square", 240, 160, 0.03, 0.07 * g); },
    autocannon(t, g) { noise(t, 0.16, "lowpass", 1500, 400, 0.9 * g); tone(t, "sine", 120, 45, 0.16, 0.7 * g); },
    cannon(t, g) { noise(t, 0.6, "lowpass", 800, 90, 1.2 * g); tone(t, "sine", 85, 28, 0.5, 1.0 * g); },
    mortar(t, g) { tone(t, "sine", 190, 45, 0.32, 1.0 * g); noise(t, 0.3, "lowpass", 600, 120, 0.7 * g); },
    rocket(t, g) { noise(t, 0.75, "bandpass", 450, 2800, 0.55 * g, 1.6); noise(t, 0.08, "lowpass", 900, 300, 0.4 * g); },
    flame(t, g) { noise(t, 0.32, "bandpass", 700, 400, 0.45 * g, 0.6); noise(t, 0.3, "lowpass", 300, 120, 0.4 * g); },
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
    // Verdant Court
    thorn(t, g) { noise(t, 0.08, "bandpass", 3800, 1800, 0.35 * g, 2.5); tone(t, "triangle", 900, 400, 0.06, 0.08 * g); },
    acid(t, g) { noise(t, 0.25, "bandpass", 900, 2400, 0.35 * g, 3); for (let i = 0; i < 3; i++) tone(t + 0.05 + i * 0.05, "sine", 500 + Math.random() * 400, 900, 0.04, 0.08 * g); },
    spore(t, g) { noise(t, 0.18, "lowpass", 1400, 300, 0.4 * g); tone(t, "sine", 260, 140, 0.12, 0.15 * g); },
    bite(t, g) { noise(t, 0.05, "bandpass", 1800, 900, 0.5 * g, 1.5); tone(t, "sawtooth", 160, 90, 0.08, 0.1 * g); },
    gore(t, g) { noise(t, 0.12, "lowpass", 900, 200, 0.7 * g); tone(t, "sawtooth", 110, 60, 0.15, 0.15 * g); },
    sting(t, g) { tone(t, "sawtooth", 1300 + Math.random() * 300, 1100, 0.05, 0.03 * g); },
    talon(t, g) { noise(t, 0.09, "highpass", 3000, 1500, 0.4 * g); tone(t, "square", 1800, 900, 0.07, 0.04 * g); },
    stomp(t, g) { tone(t, "sine", 70, 28, 0.45, 1.0 * g); noise(t, 0.4, "lowpass", 400, 60, 0.9 * g); },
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
  function setVolume(v) {
    vol = v;
    try { localStorage.setItem("ba_vol", String(v)); } catch (e) { }
    if (master) master.gain.value = v;
  }
  return { play, setVolume, get volume() { return vol; }, init };
})();
