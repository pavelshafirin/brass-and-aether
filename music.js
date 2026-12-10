// The score: one theme ("Aetherholm"), written below as data and synthesized live on the game's AudioContext
// (audio.js, the "music" bus). No audio files.
//
// The idea: a ticking clock, a low pedal D and short string cells in D minor (the slow-harmony, long-build film
// vocabulary), dressed for a steam age with a hammered cimbalom, a detuned saloon piano, a banjo and a scratchy solo
// fiddle. One tempo (100 BPM) and one set of chord progressions serve three arrangements:
//   title   the full statement: fiddle, then horns, a long build, then everything
//   game    calm: a low string pad, the clock, fragments of the plucked ostinato, now and then the tune far off;
//           battle: the same bars with a driving string ostinato, pulsing bass, low brass and big drums on top.
//           The two are one arrangement cross-faded layer by layer by an intensity 0..1 that the game raises
//           (MUSIC.excite: fighting near the camera, our units hurt) and that dies away over about 20 seconds.
//   cues    victory (the theme's opening turned to D major) and defeat (the same four notes, slow, on the fiddle)
//
// How it is cheap: most instruments are short buffers synthesized once (string-ensemble loops, piano notes, plucks,
// drums) and played back, so a note is a buffer source and a gain. Only brass, organ, the fiddle and the sub bass are
// live oscillators. Notes are scheduled a beat at a time from a timer, far enough ahead that a stall of the page's
// thread never makes them late (see tick).
"use strict";
const MUSIC = (() => {
  const BPM = 100, SPB = 60 / BPM, BAR = 4 * SPB, STEP = SPB / 4;
  let SR = 48000;              // the sample rate of the context being written for; every buffer is made at it
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const _ = null;

  // =====================================================================================
  // The music, as data
  // =====================================================================================
  // chords: root pitch class and the intervals above it
  const CH = {
    Dm: { r: 2, iv: [0, 3, 7] }, Gm: { r: 7, iv: [0, 3, 7] }, A: { r: 9, iv: [0, 4, 7] }, A7: { r: 9, iv: [0, 4, 7, 10] }, Bb: { r: 10, iv: [0, 4, 7] },
    F: { r: 5, iv: [0, 4, 7] }, C: { r: 0, iv: [0, 4, 7] }, G: { r: 7, iv: [0, 4, 7] }, Eo: { r: 4, iv: [0, 3, 6] }, D: { r: 2, iv: [0, 4, 7] }, D5: { r: 2, iv: [0, 7] },
  };
  // progressions, one chord per bar. Most move every two bars over the pedal D; T carries the theme.
  const PROG = {
    T: ["Dm", "Gm", "Dm", "F", "Bb", "Gm", "A7", "Dm"],
    ped: ["Dm", "Dm", "Dm", "Dm"],
    home: ["Dm", "Dm", "Dm", "Dm", "Gm", "Gm", "A", "A"],
    cad: ["Dm", "Dm", "Dm", "Dm", "Gm", "Gm", "A7", "Dm"],
    fall: ["Dm", "Dm", "Bb", "Bb", "F", "F", "C", "C"],
    dor: ["Dm", "Dm", "G", "G", "Dm", "Dm", "C", "C"],
    lift: ["Bb", "Bb", "C", "C", "Dm", "Dm", "Dm", "Dm"],
    dark: ["Gm", "Gm", "Dm", "Dm", "Eo", "Eo", "A7", "A7"],
    build: ["Bb", "Bb", "F", "F", "Gm", "Gm", "A", "A"],
    tav: ["Dm", "A7", "A7", "Dm", "Dm", "Gm", "A7", "Dm"],
  };
  // The theme, four two-bar phrases [midi note, beats] (0 = rest): a rising call (D E F A) that settles on the
  // fourth, the call again reaching higher, a falling answer from the top, and the cadence home.
  const TH = {
    a: [[62, 1.5], [64, 0.5], [65, 1], [69, 1], [67, 3], [0, 1]],
    a2: [[62, 1.5], [64, 0.5], [65, 1], [69, 1], [72, 2], [70, 1], [69, 1]],
    b: [[74, 1.5], [72, 0.5], [70, 1], [69, 1], [67, 1.5], [69, 0.5], [70, 1], [67, 1]],
    c: [[69, 1.5], [67, 0.5], [64, 1], [61, 1], [62, 4]],
    // the bridge: a long line that climbs back to the theme
    br1: [[70, 2], [74, 2], [77, 3], [76, 1]], br2: [[72, 4], [69, 2], [72, 2]], br3: [[70, 3], [69, 1], [67, 4]], br4: [[69, 2], [73, 2], [76, 4]],
    // the tavern tune's tail: the call turned into a jig for the fiddle
    j1: [[62, 0.5], [65, 0.5], [69, 0.5], [65, 0.5], [70, 1], [69, 1], [67, 0.5], [64, 0.5], [61, 0.5], [64, 0.5], [69, 2]],
    j2: [[64, 0.5], [67, 0.5], [69, 0.5], [73, 0.5], [76, 1], [73, 1], [74, 0.5], [69, 0.5], [65, 0.5], [69, 0.5], [62, 2]],
    // a far-off horn: the call, held on the fifth
    h: [[62, 1.5], [64, 0.5], [65, 1], [69, 1], [69, 3], [0, 1]],
  };
  // plucked patterns on the sixteenth grid of a bar, as indices into the chord's tones going up from the register
  const PAT = {
    walk: [0, _, 2, _, 3, _, 2, _, 4, _, 3, _, 2, _, _, _],
    drip: [_, _, 3, _, _, _, 4, _, _, _, _, _, 2, _, 3, _],
    ost: [0, 2, 3, 2, 4, 2, 3, 2, 0, 2, 3, 2, 5, 4, 3, 2],
    arp: [0, _, 1, _, 2, _, 3, _, 4, _, 5, _, 4, _, 3, _],
    chuck: [_, _, 3, _, _, _, 4, _, _, _, 3, _, _, _, 4, 3],
    bell: [3, _, _, _, _, _, _, _, 4, _, _, _, _, _, _, _],
  };
  // string ostinato cells (sixteenths, chord-tone indices) and their 3+3+2 accents
  const CELL = {
    A: [0, 2, 3, 0, 2, 3, 0, 2, 0, 2, 3, 0, 2, 3, 0, 3],
    B: [0, 2, 3, 1, 2, 3, 0, 2, 0, 2, 4, 1, 2, 4, 0, 2],
    C: [0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0, 4, 0, 2, 0],
  };
  const ACC = [1, 0.45, 0.55, 0.85, 0.45, 0.55, 0.8, 0.5, 1, 0.45, 0.55, 0.85, 0.45, 0.55, 0.8, 0.5];

  // The layers. send: how much goes to the hall; lp / hp / hs [Hz, dB shelf]: fixed filters on the whole layer; sat: its
  // peaks are rounded off (many short notes landing together spike far above their loudness); pan; trim: the layer's
  // loudness at level 1 (set with dev/audio.html so the layers balance).
  const LAYER = {
    pad: { send: 0.5, lp: 2600, pan: 0, trim: 0.9 },          // string ensemble: sustained chords, the long melody lines
    organ: { send: 0.55, lp: 3000, pan: 0, trim: 0.4 },
    bass: { send: 0.12, lp: 1400, pan: 0, trim: 0.23 },         // the pedal, and the pulse in battle
    tick: { send: 0.12, pan: 0.12, trim: 1.5 },               // the clockwork
    pluck: { send: 0.3, pan: -0.35, trim: 1.4 },              // cimbalom, harp, banjo
    keys: { send: 0.28, pan: 0.3, trim: 2.0 },                // the saloon piano
    solo: { send: 0.4, pan: -0.12, trim: 0.2 },              // the fiddle
    ost: { send: 0.3, lp: 5000, hp: 140, hs: [1400, 6], sat: 1, pan: 0.18, trim: 3.4 },  // spiccato strings
    brass: { send: 0.45, hs: [1300, 4], pan: 0.2, trim: 1.1 },
    perc: { send: 0.3, pan: 0, trim: 0.68 },
    // the cues play past the loop's fader
    cStr: { send: 0.5, lp: 2600, cue: 1, trim: 0.8 }, cBrass: { send: 0.45, cue: 1, trim: 1.0 }, cPerc: { send: 0.3, cue: 1, trim: 0.6 },
    cSolo: { send: 0.45, cue: 1, trim: 0.24 }, cPluck: { send: 0.35, cue: 1, trim: 1.2 },
  };
  const LOOP_LAYERS = ["pad", "organ", "bass", "tick", "pluck", "keys", "solo", "ost", "brass", "perc"];
  // On the title screen nothing competes with the music, so it plays this much louder than under a battle.
  const TITLE_GAIN = 1.5;

  // In the game arrangement a layer's level is its calm level (a section may override it; all of them times CALM_GAIN,
  // which sets how present the calm music is) cross-faded to its battle level as the intensity crosses the layer's
  // window [starts, full].
  const CALM = { pad: 0.7, bass: 0.5, tick: 0.55 }, CALM_GAIN = 1.45;
  const BATTLE = { pad: 0.65, organ: 0.4, bass: 1, tick: 0.6, pluck: 0.3, ost: 1, brass: 1, perc: 1 };
  const RISE = { pad: [0, 1], tick: [0, 1], bass: [0.22, 0.55], ost: [0.15, 0.5], pluck: [0.2, 0.6], keys: [0.2, 0.45], solo: [0.2, 0.45], perc: [0.3, 0.8], brass: [0.42, 0.9], organ: [0.6, 1] };

  // A section: prog (its chords, so its length); pedal (false: the bass follows the chords); orch (title: the layer
  // levels) or calm (game: calm-level overrides); pluck {inst, pat, lo, prob}; keys "oom" | "sparse"; ost (the cell);
  // mel [[bar, phrase, instrument, {oct, vel, min, max (intensity window), dbl}]]; swell [from, to] over the section;
  // rise (a drum roll and riser into the next section); hit (a low boom on its first beat).
  const FORMS = {
    // intro, then: fiddle statement, horn statement, bridge and build, full statement, a calm tail, the tavern,
    // the theme on piano, bridge, full statement, tail; and round again from the fiddle. About 3:20 a lap.
    title: Object.assign([
      { name: "intro", prog: "ped", orch: { tick: 0.8, bass: 0.5, organ: 0.5, pad: 0.3 }, swell: [0.5, 1] },
      { name: "fiddle", prog: "T", orch: { tick: 0.7, bass: 0.55, pad: 0.55, pluck: 0.75, solo: 1 }, pluck: { inst: "cimbalom", pat: "walk", lo: 62 },
        mel: [[0, "a", "fiddle"], [2, "a2", "fiddle"], [4, "b", "fiddle"], [6, "c", "fiddle"]] },
      { name: "horns", prog: "T", orch: { tick: 0.6, bass: 0.85, pad: 0.6, ost: 0.7, keys: 0.6, brass: 0.7, perc: 0.45, pluck: 0.4 }, keys: "oom", ost: "A", pluck: { inst: "cimbalom", pat: "drip", lo: 74 },
        mel: [[0, "a", "horn"], [2, "a2", "horn"], [4, "b", "horn"], [6, "c", "horn"]], noSwell: 1 },
      { name: "bridge", prog: "build", pedal: false, orch: { pad: 0.9, organ: 0.6, bass: 0.7, tick: 0.6, ost: 0.6, brass: 0.6, perc: 0.4, pluck: 0.55 }, ost: "B", pluck: { inst: "harp", pat: "arp", lo: 57 },
        mel: [[0, "br1", "strings", { oct: 12 }], [2, "br2", "strings", { oct: 12 }], [4, "br3", "strings", { oct: 12 }], [6, "br4", "strings", { oct: 12 }]], swell: [0.55, 1], rise: 1 },
      { name: "full", prog: "T", orch: { tick: 0.5, bass: 1, pad: 0.7, organ: 0.7, ost: 1, keys: 0.45, brass: 1, perc: 1, pluck: 0.7 }, keys: "oom", ost: "A", hit: 1,
        mel: [[0, "a", "horn", { dbl: 1 }], [2, "a2", "horn", { dbl: 1 }], [4, "b", "horn", { dbl: 1 }], [6, "c", "horn", { dbl: 1 }],
          [0, "a", "cimb", { oct: 12 }], [2, "a2", "cimb", { oct: 12 }], [4, "b", "cimb", { oct: 12 }], [6, "c", "cimb", { oct: 12 }]] },
      { name: "tail", prog: "cad", orch: { tick: 0.8, bass: 0.5, pad: 0.55, keys: 0.6, pluck: 0.35 }, pluck: { inst: "harp", pat: "drip", lo: 62 }, hit: 1,
        mel: [[0, "h", "piano"], [6, "c", "piano", { vel: 0.7 }]] },
      { name: "tavern", prog: "tav", pedal: false, orch: { tick: 0.6, bass: 0.4, keys: 0.75, pluck: 0.6, solo: 0.85, pad: 0.25 }, keys: "oom", pluck: { inst: "banjo", pat: "chuck", lo: 62 },
        mel: [[0, "j1", "fiddle"], [2, "j2", "fiddle"], [4, "b", "fiddle"], [6, "c", "fiddle"]] },
      { name: "piano", prog: "T", orch: { tick: 0.7, bass: 0.5, pad: 0.6, keys: 0.8, pluck: 0.5, organ: 0.3 }, pluck: { inst: "cimbalom", pat: "drip", lo: 74 },
        mel: [[0, "a", "piano"], [2, "a2", "piano"], [4, "b", "piano"], [6, "c", "piano"]] },
      { name: "bridge2", prog: "build", pedal: false, orch: { pad: 0.9, organ: 0.6, bass: 0.8, tick: 0.6, ost: 0.8, brass: 0.7, perc: 0.55, pluck: 0.5, solo: 0.7 }, ost: "C", pluck: { inst: "harp", pat: "arp", lo: 57 },
        mel: [[0, "br1", "fiddle", { oct: 12 }], [2, "br2", "fiddle", { oct: 12 }], [4, "br3", "strings", { oct: 12 }], [6, "br4", "strings", { oct: 12 }]], swell: [0.55, 1], rise: 1 },
      { name: "full2", prog: "T", orch: { tick: 0.5, bass: 1, pad: 0.75, organ: 0.75, ost: 1, brass: 1, perc: 1, pluck: 0.7, keys: 0.4 }, keys: "oom", ost: "B", hit: 1,
        mel: [[0, "a", "horn", { dbl: 1 }], [2, "a2", "horn", { dbl: 1 }], [4, "b", "horn", { dbl: 1 }], [6, "c", "horn", { dbl: 1 }],
          [0, "a", "strings", { oct: 12 }], [2, "a2", "strings", { oct: 12 }], [4, "b", "strings", { oct: 12 }], [6, "c", "strings", { oct: 12 }]] },
      { name: "tail2", prog: "home", orch: { tick: 0.8, bass: 0.5, pad: 0.5, pluck: 0.5, organ: 0.25 }, pluck: { inst: "cimbalom", pat: "walk", lo: 62, prob: 0.6 }, hit: 1 },
    ], { loopTo: 1 }),
    // sixteen sections of eight bars: a little over five minutes a lap, and the plucked fragments are drawn afresh
    // each time. Battle layers ride on whatever section is playing; in the theme sections the horns take the tune.
    game: Object.assign([
      { name: "home", prog: "home" },
      { name: "fall", prog: "fall", calm: { pluck: 0.5 }, pluck: { inst: "cimbalom", pat: "walk", lo: 62, prob: 0.5 }, ost: "B" },
      { name: "theme1", prog: "T", calm: { solo: 0.6, pluck: 0.35 }, pluck: { inst: "harp", pat: "drip", lo: 62, prob: 0.5 },
        mel: [[0, "a", "fiddle", { max: 0.3 }], [2, "a2", "fiddle", { max: 0.3 }], [0, "a", "horn", { min: 0.6 }], [2, "a2", "horn", { min: 0.6 }], [4, "b", "horn", { min: 0.6 }], [6, "c", "horn", { min: 0.6 }]] },
      { name: "dorian", prog: "dor", calm: { keys: 0.45 }, keys: "sparse", ost: "C" },
      { name: "fall2", prog: "fall", calm: { pluck: 0.45, pad: 0.8 }, pluck: { inst: "harp", pat: "arp", lo: 57, prob: 0.45 } },
      { name: "tavern", prog: "tav", pedal: false, calm: { keys: 0.4, pluck: 0.4, pad: 0.45 }, keys: "oom", pluck: { inst: "banjo", pat: "chuck", lo: 62, prob: 0.6 }, ost: "B" },
      { name: "lift", prog: "lift", calm: { brass: 0.3, pluck: 0.3 }, pluck: { inst: "cimbalom", pat: "bell", lo: 74 }, mel: [[4, "h", "horn", { max: 0.35, vel: 0.5 }]] },
      { name: "breath", prog: "home", calm: { pad: 0.5 }, ost: "C" },
      { name: "theme2", prog: "T", calm: { keys: 0.55, pluck: 0.3 }, pluck: { inst: "cimbalom", pat: "bell", lo: 74, prob: 0.5 },
        mel: [[0, "a", "piano", { max: 0.3 }], [2, "a2", "piano", { max: 0.3 }], [4, "b", "piano", { max: 0.3 }], [6, "c", "piano", { max: 0.3 }], [0, "a", "horn", { min: 0.6, dbl: 1 }], [2, "a2", "horn", { min: 0.6, dbl: 1 }], [4, "b", "horn", { min: 0.6, dbl: 1 }], [6, "c", "horn", { min: 0.6, dbl: 1 }]] },
      { name: "dark", prog: "dark", calm: { pluck: 0.35 }, pluck: { inst: "harp", pat: "drip", lo: 57, prob: 0.4 }, ost: "B" },
      { name: "fall3", prog: "fall", calm: { pluck: 0.6 }, pluck: { inst: "cimbalom", pat: "ost", lo: 62, prob: 0.55 } },
      { name: "build", prog: "build", pedal: false, calm: { keys: 0.4 }, keys: "sparse", ost: "C" },
      { name: "theme3", prog: "T", calm: { solo: 0.6, pluck: 0.3 }, pluck: { inst: "harp", pat: "walk", lo: 62, prob: 0.4 },
        mel: [[4, "b", "fiddle", { max: 0.3 }], [6, "c", "fiddle", { max: 0.3 }], [0, "a", "horn", { min: 0.6 }], [2, "a2", "horn", { min: 0.6 }], [4, "b", "horn", { min: 0.6 }], [6, "c", "horn", { min: 0.6 }]] },
      { name: "dorian2", prog: "dor", calm: { pluck: 0.45 }, pluck: { inst: "banjo", pat: "drip", lo: 62, prob: 0.5 }, ost: "A" },
      { name: "breath2", prog: "home", calm: { keys: 0.35 }, keys: "sparse" },
      { name: "lift2", prog: "lift", calm: { pluck: 0.4, brass: 0.25 }, pluck: { inst: "cimbalom", pat: "walk", lo: 62, prob: 0.5 }, ost: "B", mel: [[6, "h", "horn", { max: 0.35, vel: 0.45 }]] },
    ], { loopTo: 0 }),
  };

  // ---- harmony helpers ----
  // the chord's tones going up from the first one at or above lo
  function chordTones(ch, lo, n) {
    const out = [];
    for (let m = lo; out.length < n; m++) if (ch.iv.includes((((m - ch.r) % 12) + 12) % 12)) out.push(m);
    return out;
  }
  // the chord inside one octave from lo: neighbours share notes, so the pad's voices move by step
  const voicing = (ch, lo) => chordTones(ch, lo, ch.iv.length);
  const rootIn = (ch, lo) => lo + ((((ch.r - lo) % 12) + 12) % 12);

  // =====================================================================================
  // Instruments
  // =====================================================================================
  // Buffers are made at the context's sample rate and always played at their recorded speed: a source that has to
  // be resampled costs ten times as much on the audio thread (measured, dev/audio.html). So there is one buffer
  // per pitch, not one per few semitones bent to fit.
  const cache = new Map();
  function buffer(key, make) {
    key += "@" + SR;
    let b = cache.get(key);
    if (!b) {
      const y = make();
      b = new AudioBuffer({ length: y.length, sampleRate: SR, numberOfChannels: 1 });
      b.getChannelData(0).set(y);
      cache.set(key, b);
    }
    return b;
  }
  function normalise(y, peak) { let pk = 1e-9; for (let i = 0; i < y.length; i++) pk = Math.max(pk, Math.abs(y[i])); const k = peak / pk; for (let i = 0; i < y.length; i++) y[i] *= k; return y; }
  // A string section holding one note: five saws a few cents apart, as a loop that closes exactly (every saw makes a
  // whole number of turns), so it can be held for any length. Low notes get a longer loop: a few cents is very
  // little there, and the beating between the players must still be slow and different for each pair.
  function strRender(f) {
    const secs = f < 108 ? 4 : f < 255 ? 2 : 1, n = SR * secs, y = new Float32Array(n), cents = [-13, -6, 0, 5, 12], amp = [0.7, 0.9, 1, 0.9, 0.7], used = new Set();
    for (let k = 0; k < 5; k++) {
      let ff = Math.round(f * Math.pow(2, cents[k] / 1200) * secs) / secs;
      while (used.has(ff)) ff += (k < 2 ? -1 : 1) / secs;
      used.add(ff);
      const ph0 = Math.random(), dp = ff / SR;
      for (let i = 0; i < n; i++) {
        const ph = (ph0 + i * dp) % 1;
        let v = 2 * ph - 1;
        if (ph < dp) { const x = ph / dp; v -= x + x - x * x - 1; } else if (ph > 1 - dp) { const x = (ph - 1) / dp; v -= x * x + x + x + 1; }   // rounds the saw's step so it doesn't alias
        y[i] += v * amp[k];
      }
    }
    return normalise(y, 0.5);
  }
  const strBuf = (midi) => buffer("str" + midi, () => strRender(hz(midi)));
  // an organ pipe holding one note: a few drawbars, as a one-second loop (the pitch is rounded to a whole Hz to close it)
  function organRender(f) {
    const n = SR, y = new Float32Array(n), f0 = Math.round(f);
    [1, 0.55, 0.3, 0.22, 0, 0.12, 0, 0.07].forEach((a, k) => { if (!a) return; const w = 2 * Math.PI * f0 * (k + 1) / SR, p = Math.random() * 6; for (let i = 0; i < n; i++) y[i] += a * Math.sin(w * i + p); });
    return normalise(y, 0.5);
  }
  // A saloon upright: three strings per note that have drifted apart, stiff strings (the upper partials run sharp),
  // a felt thump at the front. Each partial is a ringing two-pole resonator started with a kick.
  function pianoRender(midi) {
    const f = hz(midi), secs = Math.max(1.2, 2.8 - (midi - 36) * 0.03), n = Math.floor(SR * secs), y = new Float32Array(n);
    const B = 0.0005 * Math.pow(2, (midi - 48) / 14), np = Math.max(3, Math.min(14, Math.floor(9000 / f)));
    for (const cents of [-10, 1.5, 12]) {
      const fs = f * Math.pow(2, cents / 1200);
      for (let p = 1; p <= np; p++) {
        const fp = fs * p * Math.sqrt(1 + B * p * p), tau = (0.9 + 60 / f) / (1 + 0.32 * (p - 1)), a = Math.abs(Math.sin(p * Math.PI / 7.5)) / Math.pow(p, 1.05);
        const w = 2 * Math.PI * fp / SR, R = Math.exp(-1 / (tau * SR)), a1 = 2 * R * Math.cos(w), a2 = R * R;
        let y1 = Math.sin(w) * a, y2 = 0;                    // starts the partial at zero, at amplitude a
        for (let i = 0; i < n; i++) { const v = a1 * y1 - a2 * y2; y2 = y1; y1 = v; y[i] += v; }
      }
    }
    let lp = 0; const thump = Math.floor(SR * 0.02);
    for (let i = 0; i < thump; i++) { lp += 0.2 * ((Math.random() * 2 - 1) - lp); y[i] += lp * 1.5 * (1 - i / thump); }
    const att = Math.floor(SR * 0.002), fade = Math.floor(SR * 0.08);
    for (let i = 0; i < n; i++) y[i] *= Math.min(1, i / att, (n - i) / fade);
    return normalise(y, 0.8);
  }
  // the drums and the ironmongery, one buffer each
  const KIT = {
    // a big skin: the pitch drops as the head relaxes, the stick's slap on top, a little shell rumble
    taiko(f0, f1, dec, slap) {
      const n = Math.floor(SR * (dec * 4 + 0.1)), y = new Float32Array(n);
      let ph = 0, l1 = 0, l2 = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / 0.04), w = Math.random() * 2 - 1;
        ph += 2 * Math.PI * f / SR; l1 += 0.3 * (w - l1); l2 += 0.03 * (w - l2);
        y[i] = Math.tanh(1.6 * (Math.sin(ph) * Math.exp(-t / dec) + 0.3 * Math.sin(ph * 1.58 + 1) * Math.exp(-t / (dec * 0.35)))) + l1 * slap * Math.exp(-t / 0.011) + l2 * 1.2 * Math.exp(-t / (dec * 0.5));
      }
      return normalise(y, 0.9);
    },
    taikoLo: () => KIT.taiko(150, 76, 0.26, 1.2), taikoHi: () => KIT.taiko(270, 155, 0.15, 1.4),
    boom() {
      const n = SR * 2.4, y = new Float32Array(n);
      let ph = 0, l = 0;
      for (let i = 0; i < n; i++) { const t = i / SR, f = 34 + 40 * Math.exp(-t / 0.09); ph += 2 * Math.PI * f / SR; l += 0.012 * ((Math.random() * 2 - 1) - l); y[i] = (Math.tanh(2 * Math.sin(ph)) * Math.exp(-t / 0.7) + l * 6 * Math.exp(-t / 0.5)) * Math.min(1, i / 60, (n - i) / 4000); }
      return normalise(y, 0.9);
    },
    // hammer on anvil: clangorous partials that die quickly
    anvil() {
      const n = Math.floor(SR * 0.5), y = new Float32Array(n);
      [[1, 1, 0.16], [2.71, 0.7, 0.1], [3.93, 0.5, 0.07], [5.32, 0.4, 0.05], [6.9, 0.25, 0.035]].forEach(([m, a, d]) => { const w = 2 * Math.PI * 860 * m / SR, p = Math.random() * 6; for (let i = 0; i < n; i++) y[i] += a * Math.sin(w * i + p) * Math.exp(-i / SR / d); });
      for (let i = 0; i < 200; i++) y[i] += (Math.random() * 2 - 1) * 0.8 * (1 - i / 200);
      for (let i = 0; i < n; i++) y[i] *= Math.min(1, (n - i) / 2000);
      return normalise(y, 0.8);
    },
    // the clock: an escapement's tick and its lower tock
    tickAt(f) {
      const n = Math.floor(SR * 0.05), y = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i / SR; y[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.004) + 0.5 * Math.sin(2 * Math.PI * f * 1.7 * t) * Math.exp(-t / 0.002) + (Math.random() * 2 - 1) * 0.35 * Math.exp(-t / 0.0012); }
      return normalise(y, 0.7);
    },
    tick: () => KIT.tickAt(3100), tock: () => KIT.tickAt(1900),
    // a piston's chuff of steam
    chuff() {
      const n = Math.floor(SR * 0.22), y = new Float32Array(n);
      let lp = 0, hp = 0, prev = 0;
      for (let i = 0; i < n; i++) { const t = i / SR, w = Math.random() * 2 - 1; lp += 0.4 * (w - lp); hp = 0.9 * (hp + lp - prev); prev = lp; y[i] = hp * Math.min(1, t / 0.012) * Math.exp(-t / 0.05); }
      return normalise(y, 0.6);
    },
    // a field drum for the rolls into a statement
    snare() {
      const n = Math.floor(SR * 0.16), y = new Float32Array(n);
      let prev = 0;
      for (let i = 0; i < n; i++) { const t = i / SR, w = Math.random() * 2 - 1; y[i] = (w - prev * 0.7) * Math.exp(-t / 0.045) + 0.6 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.05); prev = w; }
      return normalise(y, 0.7);
    },
    // a tubular bell for the cues
    bell() {
      const n = SR * 3, y = new Float32Array(n);
      [[0.5, 0.5, 2.5], [1, 1, 2.0], [2, 0.6, 1.4], [2.4, 0.35, 1.0], [3, 0.3, 0.8], [4.2, 0.2, 0.5], [5.4, 0.12, 0.35]].forEach(([m, a, d]) => { const w = 2 * Math.PI * 587.3 * m / SR, p = Math.random() * 6; for (let i = 0; i < n; i++) y[i] += a * Math.sin(w * i + p) * Math.exp(-i / SR / d); });
      for (let i = 0; i < n; i++) y[i] *= Math.min(1, i / 40, (n - i) / 4000);
      return normalise(y, 0.8);
    },
  };
  const kit = (name) => buffer("kit" + name, KIT[name]);

  // a source starts; the count is what the cap and the leak check read. trace: offline, the spans are kept instead
  function start(m, src, t, end, off) {
    src.start(t, off || 0); src.stop(end);
    m.started++;
    if (m.spans) { m.spans.push(t, end); return; }
    if (t < m.ctx.currentTime) { S.lateN++; S.lateMax = Math.max(S.lateMax, m.ctx.currentTime - t); }   // (it sounds late)
    m.queued.push(src, t);         // (notes not yet begun, so a change of arrangement can call them off: letGo)
    m.live++; if (m.live > m.peak) m.peak = m.live;
    src.onended = () => { m.live--; };
  }
  // attack, hold to dur, release; returns when the note is over. Long notes are remembered so a change of
  // arrangement can let go of them.
  function adsr(m, g, t, att, peak, dur, rel) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3);
    const end = t + Math.max(att, dur) + rel * 1.7;
    if (dur > 1.2 && m.held) m.held.push({ g, end });
    return end;
  }
  function samp(m, layer, buf, t, vel, rate, cut) {
    const ctx = m.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = rate || 1; g.gain.value = vel;
    let end = t + buf.duration / (rate || 1) + 0.02;
    if (cut && t + cut + 0.25 < end) { g.gain.setValueAtTime(vel, t + cut); g.gain.setTargetAtTime(0, t + cut, 0.05); end = t + cut + 0.25; }   // a damped note
    src.connect(g); g.connect(m.layers[layer].in);
    start(m, src, t, end);
  }
  const pluck = (m, layer, inst, midi, t, vel, cut) => samp(m, layer, SFX.pluckBuf(inst, midi, SR), t, vel, 1, cut);
  const piano = (m, layer, midi, t, vel, cut) => samp(m, layer, buffer("pno" + midi, () => pianoRender(midi)), t, vel, 1, cut);
  const drum = (m, layer, name, t, vel, rate) => samp(m, layer, kit(name), t, vel * (0.92 + Math.random() * 0.16), rate || 1);
  // strings, held (att and rel in seconds) ...
  function strNote(m, layer, midi, t, dur, vel, att, rel) {
    const ctx = m.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = strBuf(midi); src.loop = true;
    const end = adsr(m, g, t, att, vel, dur, rel);
    src.connect(g); g.connect(m.layers[layer].in);
    start(m, src, t, end, Math.random() * src.buffer.duration);
  }
  // ... and off the string: a short bite that rings for len seconds
  function spic(m, layer, midi, t, vel, len) {
    const ctx = m.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = strBuf(midi); src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.007); g.gain.setTargetAtTime(0, t + 0.015, len / 3);
    src.connect(g); g.connect(m.layers[layer].in);
    start(m, src, t, t + len * 2 + 0.03, Math.random() * src.buffer.duration);
  }
  // brass: a section's saws (the same loop the strings use) through a low-pass that opens with the breath, which is
  // what makes it brass. o.swell: a long crescendo that is cut off; otherwise a tongued note that settles.
  function brassNote(m, layer, midi, t, dur, vel, o) {
    const ctx = m.ctx, f = hz(midi), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = "lowpass"; lp.Q.value = 0.9;
    const top = Math.min(f * 22, 450 + 2500 * vel);
    let end;
    if (o && o.swell) {
      lp.frequency.setValueAtTime(Math.min(top, f * 1.5), t); lp.frequency.exponentialRampToValueAtTime(top, t + dur * 0.86);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.22, t + dur * 0.3); g.gain.linearRampToValueAtTime(vel, t + dur * 0.88); g.gain.setTargetAtTime(0, t + dur * 0.9, 0.07);
      end = t + dur + 0.4;
      if (m.held) m.held.push({ g, end });
    } else {
      lp.frequency.setValueAtTime(Math.min(top, f * 2), t); lp.frequency.linearRampToValueAtTime(top, t + 0.07); lp.frequency.setTargetAtTime(Math.max(f * 3, top * 0.55), t + 0.1, 0.25);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.05); g.gain.setTargetAtTime(vel * 0.75, t + 0.06, 0.25); g.gain.setTargetAtTime(0, t + Math.max(0.08, dur), 0.06);
      end = t + Math.max(0.08, dur) + 0.35;
    }
    const src = ctx.createBufferSource(); src.buffer = strBuf(midi); src.loop = true; src.connect(lp);
    start(m, src, t, end, Math.random() * src.buffer.duration);
    lp.connect(g); g.connect(m.layers[layer].in);
  }
  function organNote(m, layer, midi, t, dur, vel) {
    const ctx = m.ctx, o = ctx.createBufferSource(), g = ctx.createGain();
    o.buffer = buffer("org" + midi, () => organRender(hz(midi))); o.loop = true;
    const end = adsr(m, g, t, 1.0, vel, dur, 1.4);
    o.connect(g); g.connect(m.layers[layer].in);
    start(m, o, t, end, Math.random());
  }
  function sub(m, layer, midi, t, dur, vel, att) {
    const ctx = m.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = hz(midi);
    const end = adsr(m, g, t, att || 0.3, vel, dur, att ? 0.12 : 0.9);
    o.connect(g); g.connect(m.layers[layer].in);
    start(m, o, t, end);
  }
  // The fiddle: one bowed string for a whole phrase, so notes slide into each other. A saw through a violin's body
  // (a hump near 500 Hz, the bridge's brightness near 2.6 kHz), vibrato that deepens on long notes, each note
  // re-bowed, and the rosin's scratch riding on the bow pressure.
  function fiddle(m, layer, notes, t, vel) {
    const ctx = m.ctx, osc = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
    const hp = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), bridge = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    osc.type = "sawtooth"; lfo.frequency.value = 5.7; lg.gain.value = 5;
    hp.type = "highpass"; hp.frequency.value = 240; body.type = "peaking"; body.frequency.value = 480; body.Q.value = 2; body.gain.value = 6;
    bridge.type = "peaking"; bridge.frequency.value = 2600; bridge.Q.value = 1.4; bridge.gain.value = 9; lp.type = "lowpass"; lp.frequency.value = 5200;
    lfo.connect(lg); lg.connect(osc.detune);
    osc.connect(hp); hp.connect(body); body.connect(bridge); bridge.connect(lp); lp.connect(g); g.connect(m.layers[layer].in);
    const scr = ctx.createBufferSource(), sf = ctx.createBiquadFilter(), sg = ctx.createGain();
    scr.buffer = m.rig.noise; scr.loop = true; sf.type = "bandpass"; sf.frequency.value = 3300; sf.Q.value = 0.8; sg.gain.value = 0.05;
    scr.connect(sf); sf.connect(sg); sg.connect(g);
    g.gain.setValueAtTime(0, t);
    let at = t, first = true;
    for (const [n, beats] of notes) {
      const d = beats * SPB;
      if (n) {
        const f = hz(n);
        if (first) { osc.frequency.setValueAtTime(f * 0.92, at); osc.frequency.setTargetAtTime(f, at, 0.03); first = false; } else osc.frequency.setTargetAtTime(f, at, 0.022);   // the slide between notes
        g.gain.setTargetAtTime(vel * 0.45, Math.max(t, at - 0.025), 0.012); g.gain.setTargetAtTime(vel, at + 0.012, 0.05);            // a new bow stroke
        lg.gain.setTargetAtTime(4, at, 0.03);
        if (d > 0.5) lg.gain.setTargetAtTime(24, at + 0.22, 0.2);
      } else g.gain.setTargetAtTime(0, at, 0.07);
      at += d;
    }
    g.gain.setTargetAtTime(0, at - 0.06, 0.08);
    const end = at + 0.4;
    start(m, osc, t, end); start(m, lfo, t, end); start(m, scr, t, end, Math.random());
    if (m.held) m.held.push({ g, end });
  }
  // a rising hiss into a downbeat
  function riser(m, layer, t, dur, vel) {
    const ctx = m.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = m.rig.noise; src.loop = true; f.type = "highpass"; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(1800, t + dur);
    g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(vel, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.04);
    src.connect(f); f.connect(g); g.connect(m.layers[layer].in);
    start(m, src, t, t + dur + 0.3);
    if (m.held) m.held.push({ g, end: t + dur + 0.3 });
  }

  // ---- the music's own part of a rig: the layers, the hall, the faders ----
  function build(rig) {
    const ctx = rig.ctx, m = { rig, ctx, layers: {}, live: 0, peak: 0, started: 0, held: [], queued: [] };
    m.post = ctx.createGain(); m.post.connect(rig.bus.music);
    m.fade = ctx.createGain(); m.fade.connect(m.post);                 // the loop's fader (and its twin on the way to the hall)
    m.fadeW = ctx.createGain();
    const rev = SFX.makeReverb(ctx, 2.8, 0.4, 1.25), hall = rev.in;
    m.fadeW.connect(hall); rev.out.connect(m.post);
    for (const name in LAYER) {
      const o = LAYER[name], L = { in: ctx.createGain() };
      L.in.gain.value = o.cue ? o.trim : 0;
      let tail = L.in;
      if (o.sat) {
        const w = ctx.createWaveShaper(), c = new Float32Array(1025), pre = ctx.createGain();
        for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * 4);          // the curve spans inputs of -4..4
        w.curve = c; pre.gain.value = 0.25;
        tail.connect(pre); pre.connect(w); tail = w;
      }
      if (o.hp) { const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = o.hp; f.Q.value = 0.5; tail.connect(f); tail = f; }
      if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; f.Q.value = 0.6; tail.connect(f); tail = f; }
      if (o.hs) { const f = ctx.createBiquadFilter(); f.type = "highshelf"; f.frequency.value = o.hs[0]; f.gain.value = o.hs[1]; tail.connect(f); tail = f; }
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; tail.connect(p); tail = p; }
      tail.connect(o.cue ? m.post : m.fade);
      const s = ctx.createGain(); s.gain.value = o.send; tail.connect(s); s.connect(o.cue ? hall : m.fadeW);
      m.layers[name] = L;
    }
    return m;
  }

  // =====================================================================================
  // The players: what each layer does on one beat. c: { q, m, sec, t, bar, beat, ch, chNew, chBars, i, bars, rnd }
  // =====================================================================================
  const gen = {
    pad(c, lv) {
      if (c.beat || !c.chNew) return;
      const dur = c.chBars * BAR, ns = voicing(c.ch, c.sec.padLo || 50);
      for (const n of ns) strNote(c.m, "pad", n, c.t, dur, 0.5, 0.9, 1.6);
      if (lv > 0.72) strNote(c.m, "pad", ns[0] + 12, c.t, dur, 0.35, 1.2, 1.6);
    },
    organ(c) {
      if (c.beat || !c.chNew) return;
      const dur = c.chBars * BAR;
      for (const n of voicing(c.ch, 50)) organNote(c.m, "organ", n, c.t, dur, 0.4);
      organNote(c.m, "organ", rootIn(c.ch, 38), c.t, dur, 0.5);
    },
    bass(c, lv) {
      const root = c.sec.pedal === false ? rootIn(c.ch, 33) : 38;
      if (!c.beat && c.chNew) { const dur = c.chBars * BAR; sub(c.m, "bass", root, c.t, dur, 0.3); strNote(c.m, "bass", root, c.t, dur, 0.6, 0.7, 1.2); strNote(c.m, "bass", root + 12, c.t, dur, 0.25, 0.9, 1.2); }
      if (lv <= 0.58) return;
      // the pulse: eighths off the string, leaning on the 3+3+2
      for (const k of [0, 2]) {
        const s = c.beat * 4 + k, acc = s % 16 === 0 || s === 6 || s === 12;
        spic(c.m, "bass", root, c.t + k * STEP, acc ? 0.95 : 0.55, 0.2);
        if (acc) sub(c.m, "bass", root, c.t + k * STEP, 0.16, 0.3, 0.012);
      }
    },
    tick(c, lv) {
      const m = c.m;
      drum(m, "tick", "tick", c.t, c.beat ? 0.7 : 0.95);
      drum(m, "tick", "tock", c.t + 2 * STEP, 0.5);
      if (lv > 0.62) { drum(m, "tick", "tick", c.t + STEP, 0.2); drum(m, "tick", "tick", c.t + 3 * STEP, 0.24); }
      if (c.bar === c.bars - 1 && c.beat === 3 && c.q.wind) for (let k = 0; k < 4; k++) drum(m, "tick", "tick", c.t + (2 + k * 0.5) * STEP, 0.3 + k * 0.1, 1.15);   // the spring being wound
    },
    pluck(c) {
      const p = c.sec.pluck, q = c.q;
      if (!p) return;
      // a fragment: this bar whole, only its first half, or not at all
      if (!c.beat) q.pluckOn = p.prob === undefined ? 2 : c.rnd() < p.prob ? (c.rnd() < 0.55 ? 2 : 1) : 0;
      if (!q.pluckOn || (q.pluckOn === 1 && c.beat > 1)) return;
      const pat = PAT[p.pat], tones = chordTones(c.ch, p.lo || 62, 7);
      for (let k = 0; k < 4; k++) {
        const v = pat[c.beat * 4 + k];
        if (v == null) continue;
        const t = c.t + k * STEP + (c.rnd() - 0.5) * 0.008, vel = (k === 0 ? 0.9 : 0.62) * (0.9 + c.rnd() * 0.2);
        pluck(c.m, "pluck", p.inst, tones[v], t, vel, p.inst === "banjo" ? 0.3 : 0);
        if (p.inst === "banjo") pluck(c.m, "pluck", "banjo", tones[Math.max(0, v - 1)], t + 0.012, vel * 0.7, 0.3);     // a strummed pair
      }
    },
    keys(c) {
      const m = c.m, k = c.sec.keys;
      if (k === "oom") {
        // the left hand's boot and the right hand's answer
        if (c.beat % 2 === 0) { const r = rootIn(c.ch, 38); piano(m, "keys", c.beat ? r + (r + 7 <= 50 ? 7 : -5) : r, c.t, 0.75, 0.5); }
        else for (const n of voicing(c.ch, 57)) piano(m, "keys", n, c.t + (c.rnd() - 0.5) * 0.01, 0.42, 0.2);
      } else if (k === "sparse") {
        if (c.beat === 0) c.q.keyOn = c.rnd() < 0.55;
        if (!c.q.keyOn) return;
        const top = voicing(c.ch, 69);
        if (c.beat === 0) piano(m, "keys", top[Math.floor(c.rnd() * top.length)], c.t, 0.6);
        else if (c.beat === 2 && c.rnd() < 0.6) piano(m, "keys", top[Math.floor(c.rnd() * top.length)] + 12, c.t + (c.rnd() < 0.5 ? 0 : 2 * STEP), 0.4);
      }
    },
    ost(c, lv) {
      const cell = CELL[c.sec.ost || "A"], tones = chordTones(c.ch, 50, 7);
      for (let k = 0; k < 4; k++) {
        const s = c.beat * 4 + k, n = tones[cell[s]], t = c.t + k * STEP + (c.rnd() - 0.5) * 0.006, v = ACC[s] * (0.9 + c.rnd() * 0.2);
        spic(c.m, "ost", n, t, v * 0.8, 0.13);
        if (c.m.live < 70) spic(c.m, "ost", n + 12, t, v * (lv > 0.8 ? 0.5 : 0.25), 0.11);       // violins an octave up, stronger when the layer is full
      }
    },
    brass(c, lv) {
      if (c.beat || !c.chNew || c.sec.noSwell) return;
      // low brass leaning into each new chord: root and fifth, swelling for up to two bars, cut off
      const d = Math.min(c.chBars, 2) * BAR - 0.1, r = rootIn(c.ch, 38);
      brassNote(c.m, "brass", r, c.t, d, 0.8, { swell: 1 });
      brassNote(c.m, "brass", r + 7, c.t, d, 0.6, { swell: 1 });
      if (lv > 0.85) brassNote(c.m, "brass", r - 12, c.t, d, 0.6, { swell: 1 });
    },
    perc(c, lv) {
      const m = c.m, s0 = c.beat * 4, full = lv > 0.6;
      if (c.bar === 0 && c.beat === 0 && (c.sec.hit || (c.q.game && lv > 0.7))) drum(m, "perc", "boom", c.t, 0.6);
      const fill = c.bar % 4 === 3 && c.beat >= 2 && lv > 0.45;
      for (let k = 0; k < 4; k++) {
        const s = s0 + k, t = c.t + k * STEP;
        if (fill) { drum(m, "perc", s % 2 ? "taikoHi" : "taikoLo", t, 0.35 + 0.07 * (s - 8), s % 2 ? 1 : 1.1); continue; }      // the run-up to the next phrase
        // two figures on the 3+3+2, picked afresh for each section
        const alt = c.q.wind;
        if (s === 0 || (full && (s === 6 || s === (alt ? 10 : 12)))) drum(m, "perc", "taikoLo", t, s ? 0.75 : 1);
        if (full ? (s === 3 || s === (alt ? 8 : 9) || s === 14) : (s === 6 || s === 12)) drum(m, "perc", "taikoHi", t, full ? 0.5 : 0.6);
        if (lv > 0.5 && (s === 4 || s === 12)) drum(m, "perc", "anvil", t, 0.45);
        if (lv > 0.35 && s % 4 === 2) drum(m, "perc", "chuff", t, s === 2 || s === 10 ? 0.7 : 0.45);
      }
      if (c.sec.rise && c.bar >= c.bars - 2) {
        // into the statement: a field-drum roll growing over two bars and a hiss of steam
        const x0 = ((c.bar - (c.bars - 2)) * 4 + c.beat) / 8;
        for (let k = 0; k < 4; k++) drum(m, "perc", "snare", c.t + k * STEP, 0.12 + 0.6 * Math.pow(x0 + k / 32, 1.5), 1);
        if (c.bar === c.bars - 2 && c.beat === 0) riser(m, "perc", c.t, 2 * BAR, 0.3);
      }
    },
  };
  // a phrase of the theme on one instrument
  function phrase(c, notes, inst, o) {
    const m = c.m, oct = o.oct || 0, vel = o.vel || 1;
    if (inst === "fiddle") return fiddle(m, "solo", notes.map(([n, b]) => [n ? n + oct : 0, b]), c.t, vel);
    let at = c.t;
    for (const [n, beats] of notes) {
      const d = beats * SPB;
      if (n) {
        const p = n + oct;
        if (inst === "horn") { brassNote(m, "brass", p, at, d * 0.94, 0.85 * vel); if (o.dbl) brassNote(m, "brass", p - 12, at, d * 0.94, 0.7 * vel); }
        else if (inst === "piano") { piano(m, "keys", p, at, 0.6 * vel); piano(m, "keys", p - 12, at, 0.3 * vel); }
        else if (inst === "cimb") for (let k = 0; k * STEP < d - 0.01; k++) pluck(m, "pluck", "cimbalom", p, at + k * STEP, (k ? 0.5 : 0.9) * vel);     // tremolo: the hammers keep the note alive
        else if (inst === "strings") strNote(m, "pad", p, at, d * 0.98, 0.6 * vel, 0.16, 0.5);
      }
      at += d;
    }
  }
  const MEL_LAYER = { fiddle: "solo", horn: "brass", piano: "keys", cimb: "pluck", strings: "pad" };

  // ---- the sequencer: walks a form a beat at a time ----
  // opt: { si (section to start on), seed, inten: () => 0..1 (game) }
  function makeSeq(m, formName, t0, opt) {
    opt = opt || {};
    let seed = opt.seed || 1;
    const q = { m, form: FORMS[formName], game: formName === "game", t0, n: 0, si: opt.si || 0, bar: 0, beat: 0, laps: 0, lg: {}, inten: opt.inten || (() => 0) };
    q.rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    q.advance = (until) => { while (q.t0 + q.n * SPB < until) step(q); };
    return q;
  }
  const boost = {};              // per layer, how much of CALM_GAIN applies right now (loudness only: the players
                                 // go by the level itself, so calm bars stay sparse)
  function levels(sec, i, game) {
    if (!game) return sec.orch;
    const lv = {};
    for (const L of LOOP_LAYERS) {
      const calm = (sec.calm && sec.calm[L] !== undefined ? sec.calm[L] : CALM[L]) || 0, w = smooth(RISE[L][0], RISE[L][1], i);
      lv[L] = calm + ((BATTLE[L] || 0) - calm) * w;
      boost[L] = 1 + (CALM_GAIN - 1) * (1 - w);
    }
    return lv;
  }
  function step(q, silent) {
    const m = q.m, sec = q.form[q.si], prog = PROG[sec.prog], bars = prog.length, t = q.t0 + q.n * SPB;
    if (!silent) {
      const i = q.game ? q.inten(t) : 0, lv = levels(sec, i, q.game);
      const sw = sec.swell ? sec.swell[0] + (sec.swell[1] - sec.swell[0]) * (q.bar * 4 + q.beat) / (bars * 4) : 1;
      // (the live game arrangement's layer levels follow the intensity as it is now, set by tick, not ahead with the
      // notes: what is played ahead is only the notes)
      if (q.live) { q.hist.push(t, q.si, sw); if (q.hist.length > 60) q.hist.splice(0, q.hist.length - 60); }
      if (!q.live) for (const L of LOOP_LAYERS) {
        const g = (lv[L] || 0) * LAYER[L].trim * sw * (q.game ? boost[L] : 1) * (q.solo && q.solo !== L ? 0 : 1), was = q.lg[L];
        if (was !== undefined && Math.abs(g - was) < 0.003) continue;
        // a layer coming in at a section's first beat must be up before its first note; everything else eases
        const p = m.layers[L].in.gain;
        if (!q.game && q.bar === 0 && q.beat === 0 && g > (was || 0)) p.setTargetAtTime(g, Math.max(t - 0.3, m.ctx.currentTime), 0.07);
        else p.setTargetAtTime(g, t, q.game ? 0.6 : 0.4);
        q.lg[L] = g;
      }
      if (q.beat === 0 && q.bar === 0) q.wind = q.rnd() < 0.5;
      const name = prog[q.bar], chNew = q.bar === 0 || prog[q.bar - 1] !== name || q.bar % 4 === 0;
      let chBars = 1;
      while (q.bar + chBars < bars && prog[q.bar + chBars] === name && (q.bar + chBars) % 4 !== 0) chBars++;
      const c = { q, m, sec, t, bar: q.bar, beat: q.beat, ch: CH[name], chNew, chBars, i, bars, rnd: q.rnd };
      for (const L of LOOP_LAYERS) if (gen[L] && (lv[L] || 0) > 0.04 && (!q.solo || q.solo === L)) gen[L](c, lv[L]);
      if (sec.mel && q.beat === 0) for (const [bar, ph, inst, o] of sec.mel) {
        const L = MEL_LAYER[inst], oo = o || {};
        if (bar !== q.bar || (lv[L] || 0) < 0.15 || (q.solo && q.solo !== L)) continue;
        if (q.game && ((oo.min !== undefined && i < oo.min) || (oo.max !== undefined && i > oo.max))) continue;
        phrase(c, TH[ph], inst, oo);
      }
      if (m.held.length > 40) m.held = m.held.filter((h) => h.end > t);
    }
    q.n++;
    if (++q.beat === 4) { q.beat = 0; if (++q.bar === bars) { q.bar = 0; if (++q.si === q.form.length) { q.si = q.form.loopTo; q.laps++; } } }
  }

  // ---- the cues ----
  // victory: the theme's call in D major, climbing to the high tonic over full brass, with drums and a bell.
  // defeat: the call in the minor, slow, on the fiddle alone over low strings, and a tolling bell.
  function playCue(m, kind, t) {
    if (kind === "victory") {
      const b = SPB;
      drum(m, "cPerc", "boom", t, 0.9); drum(m, "cPerc", "taikoLo", t, 1);
      [[62, 0, 1.5], [64, 1.5, 0.5], [66, 2, 1], [69, 3, 1], [71, 4, 2], [69, 6, 2], [74, 8, 7]].forEach(([n, at, d]) => { brassNote(m, "cBrass", n, t + at * b, d * b * 0.95, 0.9); brassNote(m, "cBrass", n - 12, t + at * b, d * b * 0.95, 0.75); });
      [["D", 0, 4], ["G", 4, 2], ["A", 6, 2], ["D", 8, 7]].forEach(([ch, at, d]) => { for (const n of voicing(CH[ch], 50)) strNote(m, "cStr", n, t + at * b, d * b, 0.5, 0.25, 1.2); brassNote(m, "cBrass", rootIn(CH[ch], 38), t + at * b, d * b, 0.7, at === 8 ? null : { swell: 1 }); });
      for (const n of [54, 57, 62, 66]) brassNote(m, "cBrass", n, t + 8 * b, 6.5 * b, 0.6);
      for (let k = 0; k < 8; k++) drum(m, "cPerc", "snare", t + (6 + k / 4) * b, 0.2 + 0.08 * k);
      riser(m, "cPerc", t + 6 * b, 2 * b, 0.25);
      drum(m, "cPerc", "boom", t + 8 * b, 1); drum(m, "cPerc", "taikoLo", t + 8 * b, 1); drum(m, "cPerc", "bell", t + 8 * b, 0.6); drum(m, "cPerc", "bell", t + 8 * b, 0.35, 2);
      [62, 66, 69, 74, 78, 81, 86].forEach((n, k) => pluck(m, "cPluck", "cimbalom", n, t + (8 + k * 0.25) * b, 0.7));
      for (const at of [10, 11]) drum(m, "cPerc", "taikoLo", t + at * b, 0.6);
      return 15 * b + 2;
    }
    const b = 0.82;
    drum(m, "cPerc", "bell", t, 0.5, 0.5); drum(m, "cPerc", "taikoLo", t, 0.6, 0.8);
    fiddle(m, "cSolo", [[62, 1.5], [64, 0.5], [65, 1], [69, 1], [67, 3], [0, 1], [65, 2], [64, 2], [62, 4]].map(([n, d]) => [n, d * b / SPB]), t + 0.3, 0.9);
    [["Dm", 0, 4], ["Gm", 4, 4], ["A", 8, 4], ["D5", 12, 5]].forEach(([ch, at, d]) => { for (const n of voicing(CH[ch], 45)) strNote(m, "cStr", n, t + at * b, d * b, 0.5, 0.9, 1.8); sub(m, "cStr", 38, t + at * b, d * b, 0.3); });
    drum(m, "cPerc", "bell", t + 12 * b, 0.45, 0.5); drum(m, "cPerc", "boom", t + 12 * b, 0.5);
    return 17 * b + 2;
  }

  // =====================================================================================
  // Live control
  // =====================================================================================
  const AHEAD_MIN = 1.0, AHEAD_MAX = 2.2;          // (see makeLive)
  const S = { m: null, seq: null, state: "off", want: "title", on: true, heat: 0, inten: 0, lastEx: -99, lastTick: 0, cueUntil: 0, hurtT: -99, cpu: 0, ticks: 0, maxMs: 0, warm: [],
    gap: 0, ahead: AHEAD_MIN, dropped: 0, lateN: 0, lateMax: 0, minLead: 9 };
  try { if (localStorage.getItem("ba_music") === "0") S.on = false; } catch (e) { }

  // How far ahead notes are scheduled. The timer runs on the page's thread, so a long frame or a collection holds it
  // up: a beat not yet scheduled when it is due is lost (it used to be, at half a second ahead, in the heaviest
  // battles). So the lookahead follows the longest hold-up seen lately (S.gap, which fades over half a minute):
  // AHEAD_MIN on a page that keeps up, up to AHEAD_MAX on one that stalls. Only the notes go ahead: the calm and
  // battle layers' levels follow the intensity as it is now (tick), and the notes chosen ahead are chosen for the
  // intensity foreseen at their beat.
  function makeLive(m, form, t0) {
    const q = makeSeq(m, form, t0, { seed: (Date.now() & 0xffff) | 1, inten: (t) => foresee(t) });
    if (q.game) { q.live = true; q.hist = []; }
    return q;
  }
  // the intensity expected at time t if nothing new happens: the heat holds for 3 s after the last shot and then
  // fades, and the intensity follows it as tick does
  function foresee(t) {
    const m = S.m; if (!m) return S.inten;
    const now = m.ctx.currentTime, dt = Math.max(0, t - now);
    const hold = Math.max(0, S.lastEx + 3 - now), h = S.heat * (dt > hold ? Math.exp(-(dt - hold) / 6) : 1);
    return h + (S.inten - h) * Math.exp(-dt / (h > S.inten ? 1.2 : 3));
  }
  // the live game arrangement's layer levels, for the intensity now and the section sounding now
  function liveLevels(q, now) {
    const h = q.hist;
    let k = 0; while (k + 3 < h.length && h[k + 3] <= now) k += 3;
    if (!h.length) return;
    const sec = q.form[h[k + 1]], sw = h[k + 2], lv = levels(sec, S.inten, true);
    for (const L of LOOP_LAYERS) {
      const g = (lv[L] || 0) * LAYER[L].trim * sw * boost[L], was = q.lg[L];
      if (was !== undefined && Math.abs(g - was) < 0.003) continue;
      q.m.layers[L].in.gain.setTargetAtTime(g, now, was === undefined ? 0.05 : 0.6);
      q.lg[L] = g;
    }
  }
  function fadeTo(v, at, tau) { for (const g of [S.m.fade, S.m.fadeW]) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(v, at, tau); } }
  // let what sounds die away from time at, and call off the notes scheduled (ahead, see tick) to begin after it
  function letGo(at) {
    for (const h of S.m.held) if (h.end > at) { h.g.gain.cancelScheduledValues(at); h.g.gain.setTargetAtTime(0, at, 0.3); }
    S.m.held = [];
    const qd = S.m.queued;
    for (let i = 0; i < qd.length; i += 2) if (qd[i + 1] > at) try { qd[i].stop(at); } catch (e) { }
    S.m.queued = [];
  }
  // start, stop or change the arrangement to match what is wanted, the off switch and the volume
  function apply() {
    const m = S.m;
    if (!m) return;
    const want = S.on && SFX.vol("music") > 0 ? S.want : "off";
    if (want === S.state) return;
    const now = m.ctx.currentTime, wasOff = S.state === "off";
    fadeTo(0, now, 0.25); letGo(now);
    S.state = want; S.seq = null; S.heat = S.inten = 0;
    if (want === "off") return;
    const t0 = now + (wasOff ? 0.2 : 1.6);
    S.seq = makeLive(m, want, t0);
    m.post.gain.setTargetAtTime(want === "title" ? TITLE_GAIN : 1, t0 - 0.15, 0.05);
    fadeTo(1, t0 - 0.15, 0.05);
  }
  function tick() {
    const m = S.m;
    if (!m) return;
    const now = m.ctx.currentTime, gap = Math.max(0, now - S.lastTick), dt = Math.min(1, gap);
    S.lastTick = now;
    // the longest hold-up of this timer lately (a 50 ms timer that came gap s after the last), fading over ~30 s
    S.gap = Math.max(gap > 5 ? S.gap : gap, S.gap * Math.exp(-dt / 30));
    S.ahead = Math.min(AHEAD_MAX, Math.max(AHEAD_MIN, 0.3 + 1.5 * S.gap));
    // the heat holds for a few seconds after the last shot, then dies away; the music follows it up quickly, down slowly
    if (now - S.lastEx > 3) S.heat *= Math.exp(-dt / 6);
    S.inten += (S.heat - S.inten) * (1 - Math.exp(-dt / (S.heat > S.inten ? 1.2 : 3)));
    apply();
    const q = S.seq;
    if (!q || m.ctx.state !== "running") return;
    const t0 = performance.now();
    // if the timer was held up past what was scheduled (a sleeping tab), skip to the beat that is about to start
    // instead of playing catch-up
    for (let late = Math.ceil((now + 0.03 - (q.t0 + q.n * SPB)) / SPB); late > 0; late--) { step(q, true); S.dropped++; }
    if (q.live) liveLevels(q, now);
    if (m.queued.length > 600) m.queued = m.queued.filter((v, i, a) => (i & 1 ? v : a[i + 1]) > now);
    const until = now + Math.max(S.ahead, typeof document !== "undefined" && document.hidden ? 1.6 : 0);
    if (q.t0 + q.n * SPB < until) S.minLead = Math.min(S.minLead, q.t0 + q.n * SPB - now);
    q.advance(until);
    // make the instruments' buffers ahead of need, one per tick, so a first note never stalls a frame
    if (S.warm.length) S.warm.shift()();
    const ms = performance.now() - t0;
    S.cpu += ms; S.ticks++; if (ms > S.maxMs) S.maxMs = ms;
  }
  function warmUp() {
    const scale = [0, 2, 4, 5, 7, 9, 10, 1], w = S.warm;
    for (let n = 33; n <= 89; n++) if (scale.includes(n % 12)) w.push(() => strBuf(n));
    for (let n = 38; n <= 61; n++) if (scale.includes(n % 12)) w.push(() => buffer("org" + n, () => organRender(hz(n))));
    for (const k in KIT) if (k !== "taiko" && k !== "tickAt") w.push(() => kit(k));
    for (let n = 50; n <= 93; n++) if (scale.includes(n % 12)) { w.push(() => SFX.pluckBuf("cimbalom", n, SR)); if (n <= 86) w.push(() => SFX.pluckBuf("harp", n, SR)); if (n <= 81) w.push(() => SFX.pluckBuf("banjo", n, SR)); }
    for (let n = 38; n <= 86; n++) if (scale.includes(n % 12)) w.push(() => buffer("pno" + n, () => pianoRender(n)));
  }
  // called by audio.js once the AudioContext exists (the first click or key)
  function attach(rig) {
    if (S.m) return;
    SR = rig.ctx.sampleRate;
    S.m = build(rig); S.lastTick = rig.ctx.currentTime;
    warmUp();
    setInterval(tick, 50);
    tick();
  }
  // "title" (the menu) or "game"
  function setState(s) { S.want = s; S.heat = 0; if (S.m && S.state !== "off" && s !== S.state) apply(); }
  // The game says a fight is on: amount is added to the heat (0..1). kind names a source that reports every frame
  // (our units being hurt), which counts once a second.
  function excite(amount, kind) {
    const m = S.m;
    if (!m || S.state !== "game") return;
    const now = m.ctx.currentTime;
    if (now < S.cueUntil) return;
    if (kind) { if (now - S.hurtT < 1) return; S.hurtT = now; }
    S.heat = Math.min(1, S.heat + amount); S.lastEx = now;
  }
  // the end of a battle. Returns false when the music is off, so audio.js can play its own short stinger.
  function cue(kind) {
    const m = S.m;
    if (!m || S.state === "off" || m.ctx.state !== "running") return false;
    const now = m.ctx.currentTime + 0.06;
    fadeTo(0, now, 0.2); letGo(now);
    const len = playCue(m, kind, now + 0.25);
    S.heat = S.inten = 0; S.cueUntil = now + len;
    // afterwards the calm arrangement comes back, quieter, from a section without the tune
    S.seq = makeLive(m, "game", now + len);
    S.state = S.want = "game";
    fadeTo(0.7, now + len - 0.2, 1.5);
    return true;
  }
  function setEnabled(on) {
    S.on = !!on;
    try { localStorage.setItem("ba_music", S.on ? "1" : "0"); } catch (e) { }
    apply(); label();
  }
  // the off switch: a button in the in-game menu and one on the title screen
  function label() { if (typeof document === "undefined") return; for (const id of ["mMusic", "tMusic"]) { const b = document.getElementById(id); if (b) { b.textContent = S.on ? "On" : "Off"; b.title = "Music " + (S.on ? "on" : "off"); } } }
  if (typeof document !== "undefined") { for (const id of ["mMusic", "tMusic"]) { const b = document.getElementById(id); if (b) b.addEventListener("click", () => setEnabled(!S.on)); } label(); }

  // ---- offline rendering (dev/audio.html): the same players, scheduled all at once into an OfflineAudioContext ----
  // o: { form, secs, si, inten (number or t => number), solo (one layer), raw (no limiter), rate, cue, trace }
  function render(o) {
    const rate = o.rate || 48000, ctx = new OfflineAudioContext(2, Math.ceil(rate * o.secs), rate), rig = SFX.makeRig(ctx, { raw: o.raw, defaults: true }), m = build(rig), liveRate = SR;
    SR = rate;                     // everything below is scheduled at once, so the live rate can be put back straight after
    m.spans = [];
    m.fade.gain.value = 1; m.fadeW.gain.value = 1; m.post.gain.value = o.form === "title" ? TITLE_GAIN : 1;
    const t0 = performance.now();
    if (o.cue) playCue(m, o.cue, 0.1);
    else {
      const q = makeSeq(m, o.form, 0.1, { si: o.si || 0, seed: o.seed || 7, inten: null });
      q.solo = o.solo || null;
      q.inten = () => (typeof o.inten === "function" ? o.inten(q.t0 + q.n * SPB) : o.inten || 0);
      q.advance(o.secs);
    }
    SR = liveRate;
    const sched = performance.now() - t0, t1 = performance.now();
    return ctx.startRendering().then((buf) => ({ buf, sources: m.started, spans: m.spans, schedMs: sched, renderMs: performance.now() - t1 }));
  }

  return { attach, setState, excite, cue, setEnabled, render, FORMS, PROG, SPB, BAR, LAYER, LOOP_LAYERS,
    get enabled() { return S.on; }, get intensity() { return S.inten; }, get state() { return S.state; },
    stats: () => ({ state: S.state, live: S.m ? S.m.live : 0, peak: S.m ? S.m.peak : 0, started: S.m ? S.m.started : 0, cpuMs: S.cpu, ticks: S.ticks, maxTickMs: S.maxMs, heat: S.heat, inten: S.inten, warm: S.warm.length,
      beat: S.seq ? S.seq.n : 0, beatTime: S.seq ? S.seq.t0 + S.seq.n * SPB : 0, now: S.m ? S.m.ctx.currentTime : 0, section: S.seq ? S.seq.form[S.seq.si].name : "",
      ahead: S.ahead, gap: S.gap, dropped: S.dropped, lateNotes: S.lateN, lateMax: S.lateMax, minLead: S.minLead }) };
})();
