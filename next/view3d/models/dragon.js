// The Elder Dragon of the Verdant Court (view3d/roster/court.md, U16): the Court's boss, a flying splash attacker
// that can land (the sim's flight toggle) and breathe fire. ([dragon6], after the owner's "looks like a chicken" and
// "body shape ... looks disjointed") One continuous, powerful animal: a long low spine from the skull to the tail's
// blade, one loft (a deep keeled chest a little higher at the withers, tapering to lean hips and a heavy tail as long as
// neck and trunk together, its root as thick as the hips), a shoulder girdle and a haunch grown out of it as muscle
// masses, a long thick S of a neck, a big wedge of a skull with a heavy brow and deep jaw, two swept horns and a frill
// of lesser ones. Four strong legs set under the shoulders and hips (elbows back, knees forward), a crouched,
// forward-leaning stance. Four legs and a pair of wings, not a wyvern: from the game camera the wings folded flat along
// the flanks and the four legs under them read as one heavy beast, where wing-arms planted as forelegs made the front
// end a thin tripod. The wings are a bat's: a strong arm, a thumb claw, four fingers, gently scalloped panels between
// them, and the innermost panel running along the high flank over the hip onto the tail's root. Landed, the wrist
// sits beside the neck's root and the fingers lie back along the flank to the hip (rather than standing over the back
// as a crest, the chicken of the old silhouette).
//
// Skin painted, not modelled, and kept away from every seat's colour (nothing red in it: red cloth on a maroon hide was
// lost in play): matte cold charcoal to slate-umber scale rows over the back with scars, a pale grey-bone segmented
// belly, dorsal plates from skull to tail getting smaller, darker than the horns; the membrane a smoky grey-brown with
// darker veins fanning from the finger roots, a faint ember only where it is thinnest, a paler worn rim and old
// notches in the trailing edge. The owner's colour in big shapes that belong: the inner panel of each wing dyed (paler
// skin under a war dye, veins and scars showing through: in flight the two broad panels next to the body, about a
// third of what the camera sees, landed two bands along the flanks), a wide collar with iron plates and a mantle over the withers, a chest strap and
// a banner bound round the tail before the blade. Never on the hide. Ember seams glow between the chest's and
// throat's scutes and swell out of the hide over the breath's wind-up.
//
// Motion is the rig's (view3d/anim/winged.js, preset 'dragon', the dragon rig): slow heavy beats (0.65 a second) that
// heave the whole trunk, glides, banks, the breath (the neck drawn back and the chest swelling, then the head thrown
// forward and low with the jaws wide, the flame from the `muzzle` socket in the mouth), Inferno Sweep, landing and
// taking off, the landed walk, the landed breath and roar, and the death falling out of the sky.
// The model's bones are the rig's skeleton under a 'lift' bone of the model's own (the rig's root on it, moved down by
// the flying height, as roc.js does).
import * as W from '../anim/winged.js';
import * as BM from '../anim/bird_model.js';

const P0 = W.PRESETS.dragon, SK = W.skeleton('dragon'), FLY = P0.alt;
const ci = (c) => W.clipInfo(c, P0);
const clipM = (c, fps, extra) => Object.assign({ dur: ci(c).dur, loop: ci(c).loop, fps }, ci(c).hit !== undefined ? { hit: ci(c).hit } : {}, extra || {});
const REV = 'r8';   // bump with any change to the painters (the page caches painted layers by name and source)
export const meta = {
  id: 'dragon', name: 'Elder Dragon', kind: 'unit', faction: 'court', class: 'boss', radius: 1.1, height: 2.4,
  speed: 3.1, fly: FLY,
  // (in the air the engine plays fly, attack, hit and death; idle is the landed rest and walk the landed gait, breath
  // the landed fire and deathLanded the landed death, for when the engine draws the landed dragon on the ground; land
  // and takeOff the sim's flight toggle; cast_inferno the Inferno Sweep and cast_roar the landed Roar, named as casts)
  // (rates by the bake error, `node dev/anim_winged.js bake --models dragon`: every joint within 7.5% of the span)
  clips: {
    idle: clipM('perch', 6, { rig: 'perch' }), fly: clipM('cruise', 6, { rig: 'cruise' }), attack: clipM('attack', 24),
    cast_inferno: clipM('sweep', 8, { rig: 'sweep' }), hit: clipM('hit', 12), death: clipM('death', 30),
    // ([beasts6] the walk's ground per cycle, its stride: without it the engine stepped the legs once a tile, 2.2 times
    // too fast for the ground covered, the owner's "moves its legs much faster than it walks")
    walk: clipM('walk', 8, { dist: ci('walk').stride }),
    breath: clipM('breath', 8), cast_roar: clipM('roar', 10, { rig: 'roar' }), land: clipM('land', 20), takeOff: clipM('takeOff', 20),
    deathLanded: clipM('deathLanded', 6),
  },
  // banking: actors.js gives steer = 0.3 x the turn rate, at most 0.6, + when the nose turns right (toward -x). The
  // body rolls into the turn, the head leads round into it, the tail swings wide
  drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 0.9 },
    { bone: 'head', channel: 'steer', axis: [0, 1, 0], rate: -0.45 }, { bone: 'tail2', channel: 'steer', axis: [0, 1, 0], rate: 0.2 },
    { bone: 'tail5', channel: 'steer', axis: [0, 1, 0], rate: 0.25 }],
  // (the neck and head turn toward what it breathes on: the page's aim angle, from the drawn facing, which in the air
  // lags the simulation's. Spread over the neck's middle and the head, the head taking the last part; at most four
  // drivers may sit above a vertex (lift's steer, these two, the head's steer), so the neck's own steer went to the
  // head's. aimMax (radians) limits the turn to a natural 50 degrees; until the page applies it, the shares are kept
  // low enough that the worst case (a target straight behind) is a moderate turn: 0.3 of 180 degrees)
  aimMax: 50 * Math.PI / 180,
  aim: [{ bone: 'neck3', share: 0.18 }, { bone: 'head', share: 0.12 }],
};
const CLIP = { idle: 'perch', fly: 'cruise', attack: 'attack', cast_inferno: 'sweep', hit: 'hit', death: 'death', walk: 'walk', breath: 'breath',
  cast_roar: 'roar', land: 'land', takeOff: 'takeOff', deathLanded: 'deathLanded' };

const { H, T, autoW } = BM.joints(SK), { add, sub, mul, lerp3, len, norm } = BM.V3;
const SIDES = [['L', 1], ['R', -1]];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sst = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k, TAU0 = Math.PI * 2;

// ---------------------------------------------------------------- the painted layers
let seed0 = 1;
const rnd = (s) => { seed0 = s; return () => ((seed0 = (seed0 * 16807) % 2147483647) / 2147483647); };
// the back's scales: rows of overlapping rounded shields (a ridge down each, the free edge toward the tail, +v), the
// rows offset by half; a cold charcoal to slate-umber, lit on the ridges; the gaps near black. Nothing red in it, so
// every owner's cloth (red, blue, green, yellow, purple, teal) stands out against it. (A notch lighter than it was: by
// day the hide read as a black cut-out with no modelling; the ridges now catch the light as a dark slate, the gaps
// keep it menacing.)
function paintScales(c, S, mode) {
  const R = rnd(5), rows = 18, cols = 14, w = S / cols, h = S / rows;
  c.fillStyle = mode === 'height' ? '#404040' : mode === 'rough' ? '#b0b0b0' : '#1c1b1a'; c.fillRect(0, 0, S, S);
  for (let r = rows; r >= -1; r--) for (let k = -1; k <= cols; k++) {
    const x = (k + (r % 2) * 0.5) * w, y = r * h, t = R();
    const g = c.createRadialGradient(x + w / 2, y + h * 0.2, 0, x + w / 2, y + h * 0.5, w * 0.8);
    if (mode === 'height') { g.addColorStop(0, '#f4f4f4'); g.addColorStop(0.7, '#a8a8a8'); g.addColorStop(1, '#383838'); }
    else if (mode === 'rough') { g.addColorStop(0, '#606060'); g.addColorStop(1, '#a0a0a0'); }
    else { const b = 0.8 + 0.4 * t; g.addColorStop(0, 'rgb(' + (156 * b | 0) + ',' + (148 * b | 0) + ',' + (136 * b | 0) + ')'); g.addColorStop(0.7, 'rgb(' + (88 * b | 0) + ',' + (84 * b | 0) + ',' + (80 * b | 0) + ')'); g.addColorStop(1, '#2a2826'); }
    c.fillStyle = g; c.beginPath(); c.moveTo(x + w * 0.02, y); c.lineTo(x + w * 0.98, y); c.quadraticCurveTo(x + w, y + h * 1.3, x + w / 2, y + h * 1.5); c.quadraticCurveTo(x, y + h * 1.3, x + w * 0.02, y); c.fill();
    if (mode === 'albedo') { c.strokeStyle = 'rgba(196,194,188,0.16)'; c.lineWidth = S * 0.003; c.beginPath(); c.moveTo(x + w / 2, y + h * 0.15); c.lineTo(x + w / 2, y + h * 1.25); c.stroke(); }
  }
  // old scars: a few pale healed slashes across the scale rows
  if (mode !== 'rough') for (let i = 0; i < 4; i++) {
    const x = R() * S, y = R() * S, a = (R() - 0.5) * 1.2, L = S * (0.15 + 0.15 * R());
    c.strokeStyle = mode === 'height' ? 'rgba(20,20,20,0.7)' : 'rgba(176,170,160,0.55)'; c.lineWidth = S * 0.008; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
  }
}
// the belly plates: broad transverse plates (across u, stacked along v), a pale grey bone, with a faint ember in the
// seams between them
function paintBelly(c, S, mode) {
  const R = rnd(9), n = 10, h = S / n;
  c.fillStyle = mode === 'height' ? '#202020' : mode === 'rough' ? '#c0c0c0' : '#7a4a30'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    const y = i * h, t = R();
    const g = c.createLinearGradient(0, y, 0, y + h);
    if (mode === 'height') { g.addColorStop(0, '#606060'); g.addColorStop(0.3, '#e0e0e0'); g.addColorStop(0.9, '#b0b0b0'); g.addColorStop(1, '#404040'); }
    else if (mode === 'rough') { g.addColorStop(0, '#909090'); g.addColorStop(1, '#707070'); }
    else { const b = 0.85 + 0.3 * t; g.addColorStop(0, 'rgb(' + (128 * b | 0) + ',' + (124 * b | 0) + ',' + (116 * b | 0) + ')'); g.addColorStop(0.5, 'rgb(' + (200 * b | 0) + ',' + (194 * b | 0) + ',' + (178 * b | 0) + ')'); g.addColorStop(1, 'rgb(' + (56 * b | 0) + ',' + (54 * b | 0) + ',' + (52 * b | 0) + ')'); }
    c.fillStyle = g; c.fillRect(0, y + h * 0.06, S, h * 0.86);
    if (mode === 'albedo') {
      // (the seam: dark at its edges, the ember brightest in the middle; a few cracks of it run into the plate)
      c.fillStyle = 'rgba(70,52,42,0.9)'; c.fillRect(0, y - h * 0.02, S, h * 0.05);
      c.strokeStyle = 'rgba(220,110,50,0.25)'; c.lineWidth = S * 0.003;
      for (let k = 0; k < 5; k++) { const x0 = R() * S; c.beginPath(); c.moveTo(x0, y + h * 0.05); c.lineTo(x0 + (R() - 0.5) * h * 0.6, y + h * (0.2 + 0.3 * R())); c.stroke(); }
    }
  }
}
// the membrane: u across the panel (0 and 1 on its bounding bones), v from the wrist or the arm (0) out to the trailing
// edge (1). A smoky grey-brown hide, darkest along the bones and toward the arm and the body,
// never a bright colour of its own (a red or a yellow owner's Dragon must not look like another's); the ember only as
// a glow in the thinnest skin between the finger roots, where light comes through; veins fanning out from the root;
// a paler worn rim at the trailing edge, with old healed tears in it
// Two panels side by side on one page ([dragon6]): the left half the natural skin, the right half dyed, for the inner
// panels that carry the owner's colour, a war dye soaked into the thin skin between the bones: mode 'team' is its mask
// (the panel's middle, faded and blotched toward the bones, the root and the worn rim; nothing on the left half), and
// the albedo under it paler, so the colour is clear by day and at night. A panel picks its half by its u (memUV)
function paintMembrane(c, S, mode) {
  const R = rnd(3), img = c.createImageData(S, S), d = img.data, S2 = S / 2;
  const dyeOf = (u, v, x, y) => sst(u / 0.1) * sst((1 - u) / 0.1) * sst((v - 0.05) / 0.12) * (1 - 0.75 * sst((v - 0.86) / 0.08)) * (0.85 + 0.15 * Math.sin(x * 0.031 + Math.sin(y * 0.023) * 3) * Math.sin(y * 0.027));
  for (let y = 0; y < S; y++) for (let x0 = 0; x0 < S; x0++) {
    const dyed = x0 >= S2, x = x0 % S2, u = x / S2, v = 1 - y / S, i = (y * S + x0) * 4;
    // m: how thin the skin is (away from the bones and the arm); e: the ember near the root, in the panel's middle
    const m = sst(u / 0.22) * sst((1 - u) / 0.22) * sst((v - 0.03) / 0.3), rim = sst((v - 0.9) / 0.08);
    const e = m * Math.exp(-Math.pow((v - 0.3) / 0.16, 2)) * sst((0.5 - Math.abs(u - 0.5)) / 0.3);
    const mot = 0.9 + 0.1 * Math.sin(x * 0.07 + Math.sin(y * 0.05) * 2) * Math.sin(y * 0.09 + x * 0.013);
    if (mode === 'team') { const t = 255 * (dyed ? clamp(dyeOf(u, v, x, y)) : 0); d[i] = d[i + 1] = d[i + 2] = t; }
    else if (mode === 'height') { const t = 128 + 26 * m - 30 * rim; d[i] = d[i + 1] = d[i + 2] = t; }
    else {
      let r = lerp(0.15, 0.46, m), g = lerp(0.13, 0.39, m), b = lerp(0.12, 0.32, m);        // charcoal at the bones, smoky grey-brown between
      r = lerp(r, 0.5, 0.45 * e); g = lerp(g, 0.24, 0.45 * e); b = lerp(b, 0.12, 0.45 * e);       // a faint ember where it is thin
      r = lerp(r, 0.54, 0.55 * rim); g = lerp(g, 0.5, 0.55 * rim); b = lerp(b, 0.44, 0.55 * rim);  // the worn rim
      if (dyed) { const k = clamp(dyeOf(u, v, x, y)); r = lerp(r, 0.78, k); g = lerp(g, 0.74, k); b = lerp(b, 0.7, k); }   // paler under the dye
      d[i] = 255 * r * mot; d[i + 1] = 255 * g * mot; d[i + 2] = 255 * b * mot;
    }
    d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  if (mode === 'team') return;
  // veins: from the root (the wrist, the panel's bottom middle) fanning out to the trailing edge, forking on the way
  const vein = (x, y, a, w, n) => {
    c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j < n; j++) {
      a += (R() - 0.5) * 0.3; x += Math.cos(a) * S * 0.07; y += Math.sin(a) * S * 0.07; c.lineTo(x, y);
      if (j > 2 && R() < 0.18 && w > S * 0.003) { c.stroke(); vein(x, y, a + (R() < 0.5 ? -0.45 : 0.45), w * 0.6, n - j - 1); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); }
    }
    c.stroke();
  };
  // (fine and only a little darker than the skin: thick black veins read from the game camera as a camouflage of
  // dark blotches over the whole wing)
  // (each half drawn the same, squeezed into its half of the canvas)
  for (const h of [0, 1]) {
    c.save(); c.beginPath(); c.rect(h * S2, 0, S2, S); c.clip(); c.translate(h * S2, 0); c.scale(0.5, 1);
    c.strokeStyle = mode === 'height' ? 'rgba(255,255,255,0.8)' : 'rgba(40,32,28,0.6)';
    for (let k = 0; k < 9; k++) { const t = k / 8; vein(S * (0.5 + (t - 0.5) * 0.15), S * 1.0, -Math.PI / 2 + (t - 0.5) * 1.9, S * 0.0055, 15); }
    // healed tears: a few pale scars running in from the trailing edge
    c.strokeStyle = mode === 'height' ? 'rgba(0,0,0,0.6)' : 'rgba(150,140,130,0.7)'; c.lineWidth = S * 0.005;
    for (let k = 0; k < 4; k++) { const x0 = S * (0.15 + 0.7 * R()); c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + (R() - 0.5) * S * 0.08, S * (0.08 + 0.1 * R())); c.lineTo(x0 + (R() - 0.5) * S * 0.12, S * (0.14 + 0.08 * R())); c.stroke(); }
    c.restore();
  }
}
// the harness cloth: the owner's colour (team) with a dark border and a pale stitched line inside it
function paintCloth(c, S, mode) {
  // the caparison: the owner's colour, faded and stained, a border of tooled dark leather with a gilt pattern
  const b = S * 0.06, R = rnd(17);
  if (mode === 'team') {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, S, S);
    // (wear: the colour faded where the weather and the wings' rubbing reach)
    for (let i = 0; i < 18; i++) { const x = R() * S, y = R() * S, r = S * (0.04 + 0.08 * R()); const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    c.fillStyle = '#000'; c.fillRect(0, 0, S, b); c.fillRect(0, S - b, S, b); c.fillRect(0, 0, b, S); c.fillRect(S - b, 0, b, S); return;
  }
  if (mode === 'height') {
    c.fillStyle = '#808080'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 6) { c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, i, S, 2); }
    c.fillStyle = '#a0a0a0'; c.fillRect(0, 0, S, b); c.fillRect(0, S - b, S, b); c.fillRect(0, 0, b, S); c.fillRect(S - b, 0, b, S);
    c.fillStyle = '#d0d0d0'; for (let x = b * 0.5; x < S; x += b * 0.7) for (const y of [b * 0.5, S - b * 0.5]) { c.beginPath(); c.moveTo(x, y - b * 0.25); c.lineTo(x + b * 0.2, y); c.lineTo(x, y + b * 0.25); c.lineTo(x - b * 0.2, y); c.fill(); }
    return;
  }
  c.fillStyle = '#f0ebe2'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 6) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(0, i, S, 2); c.fillRect(i, 0, 2, S); }
  // stains and grime, darker toward the hems
  for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, r = S * (0.03 + 0.07 * R()); const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(60,44,30,0.16)'); g.addColorStop(1, 'rgba(60,44,30,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const hemG = c.createLinearGradient(0, 0, S, 0); hemG.addColorStop(0, 'rgba(40,30,20,0.35)'); hemG.addColorStop(0.2, 'rgba(40,30,20,0)'); hemG.addColorStop(0.8, 'rgba(40,30,20,0)'); hemG.addColorStop(1, 'rgba(40,30,20,0.35)'); c.fillStyle = hemG; c.fillRect(0, 0, S, S);
  // the tooled border: dark leather, a gilt lozenge pattern and a stitched line inside it
  c.fillStyle = '#2e2016'; c.fillRect(0, 0, S, b); c.fillRect(0, S - b, S, b); c.fillRect(0, 0, b, S); c.fillRect(S - b, 0, b, S);
  c.fillStyle = '#c8a050';
  for (let x = b * 0.5; x < S; x += b * 0.7) for (const y of [b * 0.5, S - b * 0.5]) { c.beginPath(); c.moveTo(x, y - b * 0.25); c.lineTo(x + b * 0.2, y); c.lineTo(x, y + b * 0.25); c.lineTo(x - b * 0.2, y); c.fill(); }
  for (let y = b * 0.5; y < S; y += b * 0.7) for (const x of [b * 0.5, S - b * 0.5]) { c.beginPath(); c.moveTo(x - b * 0.25, y); c.lineTo(x, y + b * 0.2); c.lineTo(x + b * 0.25, y); c.lineTo(x, y - b * 0.2); c.fill(); }
  c.strokeStyle = 'rgba(240,220,170,0.8)'; c.setLineDash([S * 0.02, S * 0.012]); c.lineWidth = S * 0.006; c.strokeRect(b * 1.3, b * 1.3, S - b * 2.6, S - b * 2.6);
}

// ---------------------------------------------------------------- shapes
// the trunk's path from the tail's tip to the head's base, ring by ring on the spine's bones: a whip of a tail, narrow
// hips, a tucked waist, a deep keeled chest (the ring's centre hangs below the spine there), the shoulders a little
// wider than the chest, and a neck thick at its root, tapering to the head. [p, rx, ry] in model units
export function trunkRings() {
  const R = [{ p: T('tail8'), rx: 0.012, ry: 0.012 }];
  const tr = [0.05, 0.075, 0.1, 0.125, 0.15, 0.175, 0.2, 0.225];
  for (let i = 8; i >= 1; i--) R.push({ p: H('tail' + i), rx: tr[8 - i], ry: tr[8 - i] * 1.1 });
  const sp = (n, k) => lerp3(H(n), T(n), k), dn = (p, d) => add(p, [0, -d, 0]);
  R.push({ p: dn(sp('spH2', 0.6), 0.01), rx: 0.235, ry: 0.255 });
  R.push({ p: dn(sp('spH1', 0.75), 0.03), rx: 0.215, ry: 0.255 });
  R.push({ p: dn(sp('spH1', 0.2), 0.06), rx: 0.245, ry: 0.31 });
  R.push({ p: dn(sp('spC1', 0.3), 0.11), rx: 0.31, ry: 0.39 });
  R.push({ p: dn(sp('spC1', 0.85), 0.14), rx: 0.36, ry: 0.44 });
  R.push({ p: dn(sp('spC2', 0.55), 0.1), rx: 0.37, ry: 0.41 });
  R.push({ p: dn(H('neck1'), 0.03), rx: 0.3, ry: 0.32 });
  const nr = [[0.27, 0.29], [0.235, 0.255], [0.21, 0.225], [0.195, 0.205]];
  for (let i = 2; i <= 5; i++) R.push({ p: H('neck' + i), rx: nr[i - 2][0], ry: nr[i - 2][1] });
  // (the last ring is the skull's own back, so neck and head are one surface)
  R.push({ p: add(H('head'), [0, 0.04, -0.02]), rx: 0.19, ry: 0.19 });
  return R;
}
// the haunch's muscle mass: a ball at HZ along the trunk, 0.65 of the ring's half width out, of radii HRAD (the wing's
// root is laid over its crown)
const HZ = T('spH2')[2] - 0.02, HRAD = [0.23, 0.28, 0.42];
const SPINE = ['tail8', 'tail7', 'tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'spH2', 'spH1', 'spC1', 'spC2', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'head'];
// the trunk's ring at z (for things laid on it: the saddle cloth, the flank's line)
function ringAt(R, z) {
  for (let i = 0; i < R.length - 1; i++) { const a = R[i], b = R[i + 1]; if ((a.p[2] - z) * (b.p[2] - z) <= 0 && a.p[2] !== b.p[2]) { const k = (z - a.p[2]) / (b.p[2] - a.p[2]); return { p: lerp3(a.p, b.p, k), rx: lerp(a.rx, b.rx, k), ry: lerp(a.ry, b.ry, k) }; } }
  return R[R.length - 1];
}
// a point's weights on the spine's bones by where it lies along the trunk (z): the two bones whose heads bracket it
export function spineW(z) {
  for (let i = 0; i < SPINE.length - 1; i++) { const a = H(SPINE[i])[2], b = H(SPINE[i + 1])[2]; if (z >= a && z <= b) { const k = (z - a) / ((b - a) || 1); return k < 0.5 ? { [SPINE[i]]: 1 - k, [SPINE[i + 1]]: k } : { [SPINE[i]]: 1 - k, [SPINE[i + 1]]: k }; } }
  return z < H(SPINE[0])[2] ? { [SPINE[0]]: 1 } : { [SPINE[SPINE.length - 1]]: 1 };
}
// weights: wmix sums weighted dictionaries, keeps the four largest, normalises
function wmix(pairs) {
  const o = {}; for (const [k, w] of pairs) { if (!w || !k) continue; for (const n in w) o[n] = (o[n] || 0) + k * w[n]; }
  const e = Object.entries(o).filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, x) => a + x[1], 0) || 1, r = {};
  for (const [n, w] of e) r[n] = w / s; return r;
}
// a polyline with weights, [[p, w]], sampled at s 0..1 by length
function poly(pts) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(sub(pts[i][0], pts[i - 1][0])));
  const tot = L[L.length - 1] || 1;
  return (s) => { const d = s * tot; let i = 1; while (i < pts.length - 1 && L[i] < d) i++; const k = clamp((d - L[i - 1]) / ((L[i] - L[i - 1]) || 1)); return [lerp3(pts[i - 1][0], pts[i][0], k), wmix([[1 - k, pts[i - 1][1]], [k, pts[i][1]]])]; };
}
// a Coons patch between four bounding curves (each s -> [p, w]): c0 (v 0) and c1 (v 1) along u, d0 (u 0) and d1 (u 1)
// along v; both windings (seen from above and below); per-vertex weights
function coons(K, c0, c1, d0, d1, nu, nv, warp) {
  const pos = [], uv = [], idx = [], wts = [];
  const P00 = c0(0), P10 = c0(1), P01 = c1(0), P11 = c1(1);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, A = c0(u), B = c1(u), C = d0(v), D = d1(v);
    let p = [0, 1, 2].map((q) => (1 - v) * A[0][q] + v * B[0][q] + (1 - u) * C[0][q] + u * D[0][q] - ((1 - u) * (1 - v) * P00[0][q] + u * (1 - v) * P10[0][q] + (1 - u) * v * P01[0][q] + u * v * P11[0][q]));
    if (warp) p = warp(p, u, v);
    pos.push(...p); uv.push(u, v);
    wts.push(wmix([[1 - v, A[1]], [v, B[1]], [1 - u, C[1]], [u, D[1]], [-(1 - u) * (1 - v), P00[1]], [-u * (1 - v), P10[1]], [-(1 - u) * v, P01[1]], [-u * v, P11[1]]]));
  }
  // One winding only, its normals turned up (the membrane's material is double-sided). Both windings on the same
  // vertices summed opposite face normals into near-zero, random ones: the light and the shadow map's normal offset
  // then broke the wing into a camouflage of lit and unlit blotches at dusk and night.
  let ny = 0;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, a + 1, b, b + 1);
    const e1 = [0, 1, 2].map((q) => pos[b * 3 + q] - pos[a * 3 + q]), e2 = [0, 1, 2].map((q) => pos[(a + 1) * 3 + q] - pos[a * 3 + q]);
    ny += e1[2] * e2[0] - e1[0] * e2[2];
  }
  // (the sign as the baked, lit result shows it: checked from above by day)
  if (ny > 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { g, wts };
}
const horn = (K, pts, seg, flat) => K.loft(pts.map(([p, r]) => ({ p, rx: r, ry: r * (flat || 1) })), { seg, caps: true });

export function build(K, { lod }) {
  const M = K.M, THREE = K.THREE, S = (n, min) => K.seg(n, min), L3 = (a, b, c) => (lod === 0 ? a : lod === 1 ? b : c);
  // ---- bones: 'lift' then the whole rig
  K.bone('lift');
  for (const b of SK.bones) {
    if (b.name === 'root') continue;
    const parent = b.parent === 'root' ? 'lift' : b.parent, ph = b.parent === 'root' ? [0, 0, 0] : H(b.parent);
    K.bone(b.name, { parent, pos: sub(b.head, ph) });
  }
  // the ember's bones ([dragon6]): glowing seams between the chest's scutes and down the throat, scaled up out of the
  // hide as the chest fills before the breath (pose(): emberK), and sunk back into it after
  K.bone('ember', { parent: 'spC1', pos: sub(lerp3(H('spC1'), T('spC2'), 0.5), H('spC1')) });
  K.bone('emberT', { parent: 'neck2', pos: [0, 0, 0] });
  // ---- materials
  const scl = K.layer('dragon.scales' + REV, { albedo: (c, s) => paintScales(c, s, 'albedo'), height: (c, s) => paintScales(c, s, 'height'), rough: (c, s) => paintScales(c, s, 'rough') });
  const bel = K.layer('dragon.belly' + REV, { albedo: (c, s) => paintBelly(c, s, 'albedo'), height: (c, s) => paintBelly(c, s, 'height'), rough: (c, s) => paintBelly(c, s, 'rough') });
  const mem = K.layer('dragon.membrane' + REV, { albedo: (c, s) => paintMembrane(c, s, 'albedo'), team: (c, s) => paintMembrane(c, s, 'team'), height: (c, s) => paintMembrane(c, s, 'height') });
  const clo = K.layer('dragon.cloth' + REV, { albedo: (c, s) => paintCloth(c, s, 'albedo'), team: (c, s) => paintCloth(c, s, 'team'), height: (c, s) => paintCloth(c, s, 'height') });
  const mHide = M.custom({ name: 'dragon.hide4', color: 0xffffff, layer: scl, rough: 0.86, bump: 2.2, sheen: 0 });
  const mHead = M.custom({ name: 'dragon.headhide4', color: 0xeae8e4, layer: scl, rough: 0.8, bump: 1.6, sheen: 0, rep: [0.5, 0.5] });
  const mBelly = M.custom({ name: 'dragon.belly4', color: 0xffffff, layer: bel, rough: 0.6, bump: 1.0, emissive: 0xff5a1a, glow: 0.015, night: 0.25, flicker: 0.3 });
  // (the dorsal plates darker than the horns, so from above the back reads as a body and not a line of pale spikes)
  const mPlate = M.custom({ name: 'dragon.plate4', color: 0x4a3e36, rough: 0.7, layer: 'rough', bump: 0.8 });
  const mHorn = M.custom({ name: 'dragon.horn', color: 0xbcae94, rough: 0.55, layer: 'rough', bump: 1.0 });
  const mClaw = M.custom({ name: 'dragon.claw', color: 0x3a322a, rough: 0.35, layer: 'rough', bump: 0.5 });
  // (little baked occlusion and grime on the membrane: the folded panels shade each other per vertex, and from the game
  // camera that read as dark blotches over the whole wing)
  const mMemb = M.custom({ name: 'dragon.membrane7', color: 0xffffff, team: 1, layer: mem, side: 'double', rough: 0.82, bump: 0.6, sheen: 0.25, emissive: 0x4a1608, glow: 0.012, night: 0.1, ao: 0.45, grime: 0.25 });
  // a panel's u into its half of the membrane's page: the natural skin or the dyed
  const memUV = (g, dyed) => { const uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setX(q, uv.getX(q) * 0.5 + (dyed ? 0.5 : 0)); return g; };
  const mMaw = M.custom({ name: 'dragon.maw', color: 0x5a1a14, rough: 0.5, emissive: 0xff5a1a, glow: 0.2, night: 0.8 });
  const mTooth = M.custom({ name: 'dragon.tooth', color: 0xe0d6be, rough: 0.35 });
  const mEmber = M.glow(0xff6a1c, 1.8, { night: 2.6 });
  const mEye = M.glow(0xff9a2a, 1.4, { night: 2.6 }), mPupil = M.custom({ name: 'dragon.pupil', color: 0x0a0604, rough: 0.1 });
  const mCloth = M.custom({ name: 'dragon.cloth2', color: 0xffffff, team: 1, layer: clo, rough: 0.85, bump: 0.4, side: 'double' });
  const mStrap = M.custom({ name: 'dragon.strap', color: 0x3a2a1c, rough: 0.7, layer: 'rough', bump: 0.4 });
  const mGold = M.brass({ rough: 0.4 }), mIron = M.darkIron({ rough: 0.7 });
  // the wing's finger bones dark against the pale warm membrane, so the bat's structure reads from above
  const mFinger = M.custom({ name: 'dragon.fingerbone2', color: 0x2c221e, rough: 0.75, layer: 'rough', bump: 0.6 });

  // ---- the trunk: one skin from the tail's tip to the head's base
  const RR = trunkRings();
  {
    // one skin from the tail's tip to the back of the skull, then the forms worked into it: the ribs showing behind
    // the shoulder, the hollow of the flank before the haunch, the keel under the chest and the spine's ridge, with
    // the creases between them shaded in the vertex colour so they read from the game camera in flat daylight
    const g = K.loft(RR, { seg: S(28, 10), caps: true, uRep: 3, vRep: 18 });
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const zS = T('spC2')[2], zC = T('spC1')[2], zH = T('spH2')[2], zW = H('spH1')[2] - 0.2;
    const win = (x, a, b, e) => clamp((x - a) / e) * clamp((b - x) / e);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = ringAt(RR, z);
      if (z > H('neck2')[2] || z < T('tail8')[2] + 0.05) { col.set([0.95, 0.95, 0.95], i * 3); continue; }
      const cy = (y - r.p[1]) / r.ry, cx = x / r.rx, a = Math.atan2(Math.abs(cx), cy), nrm = norm([cx / r.rx, cy / r.ry, 0]);
      const side = win(a, 0.85, 2.35, 0.3), torso = win(z, zH, zS + 0.1, 0.15);
      // ribs: six arcs between the shoulder and the waist
      const rb = win(z, zW, zS - 0.08, 0.12) * side, rw = Math.pow(Math.max(0, Math.cos((z - zS) / 0.13 * Math.PI)), 4);
      // the flank's hollow before the haunch, the keel under the chest, the ridge of the spine
      const hollow = win(z, zH + 0.05, zW + 0.1, 0.12) * side, keel = win(z, zC - 0.25, zS + 0.05, 0.12) * clamp((a - 2.5) / 0.4);
      const ridge = clamp((0.3 - a) / 0.3) * win(z, T('tail4')[2], zS + 0.15, 0.2);
      const push = 0.018 * rb * rw - 0.03 * hollow - 0.0 * keel + 0.018 * ridge;
      pos.setXYZ(i, x + nrm[0] * push, y + nrm[1] * push - 0.04 * keel, z);
      // shade: the creases between the ribs, the hollow, the line where flank meets belly and the pit behind the
      // shoulder darker; the back's crown a touch lighter
      const crease = 0.22 * rb * (1 - rw) + 0.18 * hollow + 0.2 * win(a, 2.2, 2.75, 0.12) * torso + 0.18 * win(z, zS - 0.12, zS + 0.08, 0.06) * side;
      const v = clamp(0.92 - crease + 0.08 * clamp((0.9 - a) / 0.9), 0.4, 1);
      col.set([v, v * 0.98, v * 0.97], i * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    K.skin(g, mHide, autoW(SPINE, 4), { label: 'trunk' });
  }
  // the muscle masses: a shoulder girdle on each side carrying both the foreleg and the wing, a haunch flowing back
  // into the tail's root; skinned across the trunk and the limb they drive so they grow out of the body
  for (const [Sd, s] of SIDES) {
    const mass = (z, dx, dy, rad, wfn, lbl) => {
      const r = ringAt(RR, z), c = add(r.p, [s * r.rx * dx, r.ry * dy, 0]), g = K.ball(1, L3(12, 8, 6), L3(8, 5, 3)).scale(...rad).translate(...c);
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { const v = clamp(0.8 + 0.25 * (pos.getY(i) - c[1]) / rad[1], 0.6, 1); col.set([v, v * 0.98, v * 0.97], i * 3); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      K.skin(g, mHide, (i, x, y, zz) => wfn(Math.abs(x - c[0]) / rad[0], (zz - c[2]) / rad[2]), { label: lbl });
    };
    mass(T('spC2')[2] - 0.12, 0.7, 0.05, [0.21, 0.29, 0.34], (ox) => wmix([[0.65, { spC2: 1 }], [0.2 * (0.5 + ox), { ['armU' + Sd]: 1 }], [0.15, { ['hum' + Sd]: 1 }]]), 'shoulder girdle');
    mass(HZ, 0.65, 0.0, HRAD, (ox, oz) => wmix([[0.6, { spH2: 1 }], [0.25 * (0.5 + ox), { ['thigh' + Sd]: 1 }], [0.15 * clamp(-oz + 0.3), { tail1: 1 }]]), 'haunch');
  }
  // the belly scutes: a pale strip under the tail's root, the belly, the chest and the throat, standing just proud of
  // the hide (the painted bands segment it)
  {
    const iA = 4, iB = RR.length - 2, under = [];
    for (let i = iA; i <= iB; i += L3(1, 2, 3)) { const r = RR[i]; under.push({ p: add(r.p, [0, -r.ry * 0.8, 0]), rx: r.rx * 0.6, ry: r.ry * 0.28, flat: 0.5 }); }
    if (lod < 2) K.skin(K.loft(under, { seg: S(10, 6), caps: true, uRep: 1, vRep: 16 }), mBelly, autoW(SPINE, 4), { label: 'belly' });
  }
  // the ember seams ([dragon6]): bars of fire-light across the chest's and throat's scutes, in the gaps between them,
  // on the ember bones that pose() scales out of the hide over the breath's wind-up (at rest they lie just under it)
  if (lod < 2) {
    const z0 = H('spC1')[2] + 0.05, z1 = H('neck1')[2], z2 = H('neck4')[2];
    for (let z = z0; z <= z2; z += 0.085) {
      const r = ringAt(RR, z), throat = z > z1, bone = throat ? 'emberT' : 'ember';
      K.mesh(K.ball(1, 8, 3).scale(r.rx * 0.58, 0.02, 0.016), mEmber, { bone, space: 'model', pos: add(r.p, [0, -r.ry * 1.06, 0]), label: 'ember seams' });
    }
  }
  // the dorsal plates: one row of horn-edged plates from the back of the skull to the tail's tip, largest over the
  // shoulders, getting smaller toward each end, each leaning back so the light catches its front edge
  if (lod < 2) {
    const n = L3(30, 16, 8), RRr = RR.slice(1, RR.length - 1);
    const path = poly(RRr.map((r, i) => [add(r.p, [0, r.ry * 0.92, 0]), { s: i }])), tot = RRr.length - 1;
    const bns = ['tail8', 'tail7', 'tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'spH2', 'spH1', 'spH1', 'spC1', 'spC1', 'spC2', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5'];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, [p] = path(u), z = p[2], peak = 0.62, sz = 0.05 + 0.17 * Math.exp(-Math.pow((u - peak) / 0.3, 2));
      const bi = Math.min(bns.length - 1, Math.floor(u * bns.length)), b = bns[bi];
      const base = p, g = horn(K, [[base, sz * 0.5], [add(base, [0, sz * 0.75, -sz * 0.35]), sz * 0.2], [add(base, [0, sz * 1.15, -sz * 0.85]), 0.004]], S(5, 4), 0.35);
      K.mesh(g, mPlate, { bone: b, space: 'model', label: 'dorsal plates' });
    }
  }
  // the tail's spade: a flat leaf of horn-edged skin at the tip
  {
    const t0 = H('tail7'), t1 = T('tail8'), mid = lerp3(H('tail8'), t1, 0.3);
    const pts = [t0, add(mid, [0.34, 0, 0]), add(t1, [0, 0, -0.42]), add(mid, [-0.34, 0, 0])];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 1, 0.6, 0.5, 1, 0, 0.6], 2));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    K.skin(g, mMemb, (i) => (i === 0 ? { tail7: 1 } : { tail8: 1 }), { label: 'spade' });
  }

  // ---- the head (the face: the detail goes here), built at the first cut's size and scaled up about the skull's
  // back: longer by sZ, wider by sX, deeper by sY
  const hd = H('head'), at = (x, y, z) => add(hd, [x, y, z]);
  {
    const sZ = 1.75, sX = 1.85, sY = 1.75, mesh0 = K.mesh, skin0 = K.skin;
    const xf = (g) => { g = g.clone(); g.translate(-hd[0], -hd[1], -hd[2]); g.scale(sX, sY, sZ); g.translate(hd[0], hd[1], hd[2]); return g; };
    K.mesh = (g, m, o) => mesh0.call(K, xf(o && (o.pos || o.rot || o.q) ? g.clone().applyMatrix4(K.xform(o)) : g), m, Object.assign({}, o, { pos: undefined, rot: undefined, q: undefined }));
    K.skin = (g, m, w, o) => skin0.call(K, xf(g), m, w, o);
    // the skull and upper jaw: a long wedge, flat below, the brow wide over the eyes, the snout narrowing to a blunt nose
    const HR = [[-0.05, 0.03, 0.12, 0.125], [0.05, 0.042, 0.138, 0.132], [0.15, 0.036, 0.128, 0.112], [0.27, 0.014, 0.104, 0.09], [0.39, -0.002, 0.09, 0.077], [0.49, -0.014, 0.08, 0.066], [0.555, -0.022, 0.066, 0.056], [0.59, -0.03, 0.044, 0.04]];
    K.mesh(K.loft(HR.map(([z, y, rx, ry]) => ({ p: at(0, y, z), rx, ry, n: 2.3, flat: 0.45 })), { seg: S(20, 8), caps: true, uRep: 2, vRep: 6 }), mHead, { bone: 'head', space: 'model', label: 'skull' });
    for (const [, s] of SIDES) {
      // the brow ridge over each eye, running back into the lesser horn's base
      K.mesh(horn(K, [[at(0.06 * s, 0.095, 0.3), 0.012], [at(0.085 * s, 0.11, 0.22), 0.026], [at(0.1 * s, 0.105, 0.14), 0.03], [at(0.11 * s, 0.09, 0.06), 0.024]], S(8, 4), 0.7), mHead, { bone: 'head', space: 'model', label: 'brow' });
      // the eye: an ember set forward on the side of the skull, deep under the brow, a slit pupil
      const ec = at(0.1 * s, 0.062, 0.2);
      K.mesh(K.ball(0.026, S(10, 6), S(8, 4)).scale(0.7, 0.8, 1.15), mEye, { bone: 'head', space: 'model', pos: ec });
      if (lod < 2) K.mesh(K.box(0.004, 0.028, 0.008, 0), mPupil, { bone: 'head', space: 'model', pos: add(ec, [0.016 * s, 0, 0.002]), rot: [0, 0.6 * s, 0] });
      // the great horns: from behind the brow, swept back, up, then out, long enough to read from above
      const g0 = at(0.075 * s, 0.1, 0.02), gp = [g0, add(g0, [0.04 * s, 0.09, -0.17]), add(g0, [0.1 * s, 0.14, -0.4]), add(g0, [0.17 * s, 0.12, -0.62]), add(g0, [0.21 * s, 0.07, -0.8])];
      K.mesh(horn(K, gp.map((p, i) => [p, [0.06, 0.048, 0.033, 0.017, 0.002][i]]), S(9, 5)), mHorn, { bone: 'head', space: 'model', label: 'great horns' });
      // the crown: lesser horns fanning back and out round the skull's rim
      for (const [dx, dy, dz, L2, r0] of L3([[0.115, 0.035, 0.02, 0.32, 0.024], [0.12, -0.01, 0.06, 0.3, 0.02], [0.11, -0.05, 0.08, 0.26, 0.018], [0.1, 0.075, -0.03, 0.24, 0.016]], [[0.115, 0.035, 0.02, 0.32, 0.024], [0.12, -0.01, 0.06, 0.3, 0.02]], [[0.115, 0.035, 0.02, 0.32, 0.024]])) {
        const l0 = at(dx * s, dy, dz), lp = [l0, add(l0, [0.04 * s, 0.0, -L2 * 0.4]), add(l0, [0.08 * s, -0.01, -L2 * 0.8]), add(l0, [0.09 * s, -0.005, -L2])];
        K.mesh(horn(K, lp.map((p, i) => [p, [r0, r0 * 0.66, r0 * 0.33, 0.001][i]]), S(6, 4)), mHorn, { bone: 'head', space: 'model', label: 'crown' });
      }
      // nostrils
      if (lod < 2) K.mesh(K.torus(0.012, 0.005, 4, S(8, 5)), mHead, { bone: 'head', space: 'model', pos: at(0.028 * s, 0.01, 0.55), rot: [-1.1, 0.3 * s, 0] });
      // teeth along the upper jaw's edge, the fangs longest at the front
      const nT = L3(6, 3, 0);
      for (let i = 0; i < nT; i++) {
        const k = i / Math.max(1, nT - 1), z = lerp(0.2, 0.53, k), half = lerp(0.1, 0.044, k), y = -0.035 - 0.02 * k + 0.008, tl = (k > 0.8 ? 0.048 : 0.024 + 0.008 * k);
        K.mesh(K.cone(0.008 + 0.004 * (k > 0.8), tl, 4).rotateX(Math.PI), mTooth, { bone: 'head', space: 'model', pos: at(half * s * 0.92, y - tl * 0.4 - 0.01, z) });
      }
      // the jaw muscle over the hinge and the cheek ridge under the eye
      K.mesh(K.ball(0.055, S(10, 6), S(8, 4)).scale(0.8, 0.9, 1.3), mHead, { bone: 'jaw', space: 'model', pos: at(0.085 * s, -0.06, 0.06) });
      if (lod < 2) K.mesh(horn(K, [[at(0.112 * s, 0.01, 0.06), 0.018], [at(0.11 * s, 0.02, 0.16), 0.02], [at(0.09 * s, 0.015, 0.28), 0.012], [at(0.07 * s, 0.005, 0.36), 0.002]], S(7, 4), 0.8), mHead, { bone: 'head', space: 'model', label: 'cheek ridge' });
    }
    // the nose horn
    K.mesh(horn(K, [[at(0, 0.02, 0.46), 0.016], [at(0, 0.05, 0.44), 0.01], [at(0, 0.075, 0.41), 0.001]], S(6, 4)), mHorn, { bone: 'head', space: 'model', label: 'nose horn' });
    // the lower jaw on the jaw bone, and its teeth
    const JR = [[0.0, -0.085, 0.11, 0.075], [0.14, -0.104, 0.1, 0.064], [0.3, -0.11, 0.084, 0.05], [0.45, -0.108, 0.066, 0.038], [0.54, -0.1, 0.05, 0.028]];
    K.mesh(K.loft(JR.map(([z, y, rx, ry]) => ({ p: at(0, y, z), rx, ry, n: 2.2 })), { seg: S(16, 6), caps: true, uRep: 2, vRep: 5 }), mHead, { bone: 'jaw', space: 'model', label: 'jaw' });
    for (const [, s] of SIDES) for (let i = 0; i < L3(5, 3, 0); i++) {
      const nT = L3(5, 3, 1), k = i / Math.max(1, nT - 1), z = lerp(0.22, 0.5, k), half = lerp(0.085, 0.042, k);
      K.mesh(K.cone(0.007, k > 0.85 ? 0.036 : 0.018, 4), mTooth, { bone: 'jaw', space: 'model', pos: at(half * s * 0.9, -0.08 + 0.012, z) });
    }
    // the maw: dark and wet between the jaws, glowing (its light swells when it breathes)
    K.skin(K.loft([[0.06, -0.066, 0.08, 0.022], [0.25, -0.074, 0.066, 0.02], [0.45, -0.08, 0.044, 0.016], [0.53, -0.08, 0.03, 0.012]].map(([z, y, rx, ry]) => ({ p: at(0, y, z), rx, ry })), { seg: S(10, 5) }), mMaw,
      (i, x, y) => (y > hd[1] - 0.1 ? { head: 1 } : { jaw: 1 }), { label: 'maw' });
    // the chamfron: a crest cloth in the owner's colour laid along the skull's top from the brow back between the
    // great horns and down the back of the head, a gilt boss at its front
    K.mesh(K.loft([[0.3, 0.1, 0.06], [0.18, 0.13, 0.09], [0.05, 0.135, 0.1], [-0.08, 0.11, 0.1], [-0.16, 0.06, 0.09]].map(([z, y, rx]) => ({ p: at(0, y, z), rx, ry: 0.01 })), { seg: S(8, 4), caps: true }), mCloth, { bone: 'head', space: 'model', label: 'chamfron' });
    if (lod < 2) K.mesh(K.ball(0.022, 6, 4), mGold, { bone: 'head', space: 'model', pos: at(0, 0.12, 0.26) });
    K.mesh = mesh0; K.skin = skin0;
  }

  // ---- the wings: arm and forearm, wrist and thumb claw, four fingers, the membrane between them
  const NU = L3(14, 5, 2), NV = L3(8, 4, 2), NE = L3(24, 8, 6);
  // the trailing edge's points (t 0..1, denser where a notch is) and a notch: a V cut toward the wrist, as a fraction
  // of the way in, centred at t0, half width hw
  const NOTCH = [0.32, 0.62, 0.45], scallop = (n) => Array.from({ length: n + 1 }, (_, q) => q / n);
  const notch = (t, t0, hw, dep) => dep * Math.max(0, 1 - Math.abs(t - t0) / hw);
  for (const [Sd, s] of SIDES) {
    const B = (n) => n + Sd, w1 = (n) => ({ [B(n)]: 1 });
    // the wing's arm: one skin from the shoulder girdle along the upper arm and forearm to the wrist's knuckle
    K.skin(K.loft([[lerp3(H(B('hum')), T(B('hum')), -0.1), 0.12, 1.1], [lerp3(H(B('hum')), T(B('hum')), 0.45), 0.1, 0.9], [T(B('hum')), 0.07, 0.8], [lerp3(H(B('fore')), T(B('fore')), 0.5), 0.065, 0.8], [T(B('fore')), 0.075, 0.8], [T(B('wrist')), 0.05, 0.8]].map(([p, r, f]) => ({ p, rx: r, ry: r * f })), { seg: S(8, 5), caps: true }), mHide, autoW([B('hum'), B('fore'), B('wrist')], 3), { label: 'wing arm' });
    // the thumb: a short digit with a hooked claw on the leading edge
    if (lod < 2) K.mesh(horn(K, [[H(B('thumb')), 0.045], [T(B('thumb')), 0.03], [add(T(B('thumb')), [0.01 * s, -0.04, 0.1]), 0.012], [add(T(B('thumb')), [0.01 * s, -0.12, 0.13]), 0.002]], S(6, 4)), mClaw, { bone: B('thumb'), space: 'model', label: 'thumb claw' });
    const fp = [1, 2, 3, 4].map((i) => [H(B('f' + i + 'a')), T(B('f' + i + 'a')), T(B('f' + i + 'b'))]);
    fp.forEach(([a, m, t], i) => K.mesh(K.loft([{ p: a, rx: 0.05, ry: 0.045 }, { p: m, rx: 0.034, ry: 0.03 }, { p: t, rx: 0.01, ry: 0.01 }], { seg: L3(6, 4, 3), caps: lod < 2 }), mFinger, { bone: B('f' + (i + 1) + 'b'), space: 'model', label: 'finger' }));
    if (lod < 2) fp.forEach(([, , t], i) => K.mesh(K.cone(0.012, 0.07, 4).rotateZ(-s * Math.PI / 2), mClaw, { bone: B('f' + (i + 1) + 'b'), space: 'model', pos: t }));
    // the finger panels: u from one finger to the next, v from the wrist to the trailing edge, which bows in toward
    // the wrist between the tips (the scallop) and the skin sags between the bones
    const fin = (i) => poly([[fp[i][0], w1('f' + (i + 1) + 'a')], [fp[i][1], wmix([[0.5, w1('f' + (i + 1) + 'a')], [0.5, w1('f' + (i + 1) + 'b')]])], [fp[i][2], w1('f' + (i + 1) + 'b')]]);
    const sag = (depth) => (p, u, v) => add(p, [0, -depth * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.2)), 0]);
    for (let i = 0; i < 3; i++) {
      const A = fin(i), Bf = fin(i + 1), wr = fp[i][0];
      // (the trailing edge a deep concave arc between the two tips, the scallop)
      // (with an old notch torn into it, a different place on each panel and each side)
      const edge = poly(scallop(NE).map((t) => [lerp3(lerp3(fp[i][2], fp[i + 1][2], t), wr, 0.28 * Math.pow(Math.sin(Math.PI * t), 1.6) + notch(t, NOTCH[i] + (s < 0 ? 0.12 : 0), 0.07, lod < 2 ? 0.09 : 0)), wmix([[1 - t, w1('f' + (i + 1) + 'b')], [t, w1('f' + (i + 2) + 'b')]])]));
      const c0 = () => [wr, w1('wrist')];
      const { g, wts } = coons(K, c0, edge, A, Bf, NU, NV, sag(0.1));
      K.skin(memUV(g, false), mMemb, (q) => wts[q], { label: 'membrane' });
    }
    // the leading edge: a band of membrane in front of the arm from the shoulder to the wrist, bowed forward
    {
      const sh = H(B('hum')), el = T(B('hum')), wr = fp[0][0];
      const arm = poly([[sh, w1('hum')], [el, w1('fore')], [wr, w1('wrist')]]);
      const front = poly([0, 1, 2, 3, 4, 5].map((q) => { const t = q / 5; const p = lerp3(sh, wr, t); return [add(p, [0, 0.02 * Math.sin(Math.PI * t), 0.2 * Math.sin(Math.PI * Math.pow(t, 0.8))]), t < 0.5 ? wmix([[1 - 2 * t, w1('hum')], [2 * t, w1('fore')]]) : wmix([[2 - 2 * t, w1('fore')], [2 * t - 1, w1('wrist')]])]; }));
      const pt = (p, w) => () => [p, w];
      const { g, wts } = coons(K, arm, front, pt(sh, w1('hum')), pt(wr, w1('wrist')), L3(8, 4, 2), 2);
      // (its v only reaches the panel's dark inner part: the worn rim and the tears belong to the trailing edges)
      { const uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setY(q, uv.getY(q) * 0.2); }
      K.skin(memUV(g, false), mMemb, (q) => wts[q], { label: 'membrane' });
    }
    // the inner panel: from the arm (shoulder, elbow, wrist) at the front, the fourth finger at the side, back along
    // the flank to the tail's base, the trailing edge scalloped between the tail and the fourth finger's tip
    {
      const sh = H(B('hum')), el = T(B('hum')), wr = fp[3][0], tip = fp[3][2];
      const side = (z, up) => { const r = ringAt(RR, z); return add(r.p, [s * r.rx * 0.9, r.ry * up, 0]); };
      // (the root runs along the flank from the shoulder over the hip and on to the first quarter of the tail, high on
      // the flank at the hip ([dragon6]), above the haunch, so the thigh swinging forward in the walk does not cut it)
      const tb = add(T('tail2'), [s * 0.08, 0.1, 0]);
      // (over the hip the root rides on the haunch's crown, a little above it and sharing a fifth of the thigh as the
      // haunch does there: laid along the flank under the crown, the haunch's top stood up through the wing's root from
      // above, and with the thigh swung back in flight its ball pushed through the panel)
      const hr = ringAt(RR, HZ), hx = s * hr.rx * 0.65;
      const onHaunch = (z, up, w) => {
        const p = side(z, up), a = 1 - ((z - HZ) / HRAD[2]) ** 2 - ((p[0] - hx) / HRAD[0]) ** 2, y = a > 0 ? hr.p[1] + HRAD[1] * Math.sqrt(a) + 0.03 : -1;
        return y > p[1] ? [[p[0], y, z], wmix([[0.8, w], [0.2, w1('thigh')]])] : [p, w];
      };
      const flank = poly([[sh, w1('hum')], [side(H('spC1')[2], 0.55), { spC1: 1 }], [side(H('spH1')[2] - 0.15, 0.6), { spH1: 1 }], onHaunch(HZ + 0.25, 0.65, { spH2: 1 }), onHaunch(T('spH2')[2], 0.7, { spH2: 1 }),
        onHaunch(HZ - 0.2, 0.7, wmix([[0.5, { spH2: 1 }], [0.5, { tail1: 1 }]])), onHaunch(T('tail1')[2], 0.7, { tail1: 1 }), [tb, { tail2: 1 }]]);
      const arm = poly([[sh, w1('hum')], [el, w1('fore')], [wr, w1('wrist')]]);
      // (the last panel's edge sweeps in from the fourth finger's tip to the tail in one concave arc)
      const trail = poly(scallop(NE).map((t) => [lerp3(lerp3(tb, tip, t), el, 0.22 * Math.sin(Math.PI * t) + notch(t, s > 0 ? 0.7 : 0.55, 0.05, lod < 2 ? 0.07 : 0)), wmix([[1 - t, { tail2: 1 }], [t, w1('f4b')]])]));
      const { g, wts } = coons(K, arm, trail, flank, fin(3), NU + L3(2, 2, 1), NV + L3(2, 2, 1), sag(0.14));
      K.skin(memUV(g, true), mMemb, (q) => wts[q], { label: 'membrane' });
    }
  }

  // ---- legs: thick thighs and upper arms, scaled toes with horn claws
  for (const [Sd, s] of SIDES) {
    const B = (n) => n + Sd;
    // each leg one tapering skin from inside the girdle or haunch to the foot: the muscle of the upper limb, a lean
    // knuckle at the elbow or knee, the forearm or shin, a narrow wrist or hock (skinned across its bones)
    const limb = (pts, names) => K.skin(K.loft(pts.map(([p, r, f]) => ({ p, rx: r, ry: r * (f || 1) })), { seg: L3(10, 7, 5), caps: lod < 2, uRep: 1, vRep: 4 }), mHide, autoW(names.map(B), 3), { label: 'leg' });
    limb([[lerp3(H(B('armU')), T(B('armU')), -0.2), 0.24, 1.25], [lerp3(H(B('armU')), T(B('armU')), 0.4), 0.22, 1.15], [T(B('armU')), 0.135], [lerp3(H(B('armL')), T(B('armL')), 0.3), 0.15, 1.1], [lerp3(H(B('armL')), T(B('armL')), 0.8), 0.09], [T(B('hand')), 0.075, 0.75]], ['armU', 'armL', 'hand']);
    limb([[lerp3(H(B('thigh')), T(B('thigh')), -0.2), 0.3, 1.3], [lerp3(H(B('thigh')), T(B('thigh')), 0.45), 0.28, 1.2], [T(B('thigh')), 0.145], [lerp3(H(B('shin')), T(B('shin')), 0.3), 0.16, 1.15], [lerp3(H(B('shin')), T(B('shin')), 0.85), 0.085], [T(B('foot')), 0.075, 0.75]], ['thigh', 'shin', 'foot']);
    // toes: three forward, each a short scaled digit and a hooked claw
    for (const [n, r] of [['ftoes', 0.07], ['htoes', 0.075]]) {
      const h0 = H(B(n)), t0 = T(B(n));
      for (const a of L3([-0.55, -0.18, 0.18, 0.55], [-0.4, 0.4], [0])) {
        const d = sub(t0, h0), dd = [d[0] * Math.cos(a) - d[2] * Math.sin(a), d[1], d[0] * Math.sin(a) + d[2] * Math.cos(a)], tp = add(h0, dd);
        K.mesh(horn(K, [[h0, r], [lerp3(h0, tp, 0.6), r * 0.8], [tp, r * 0.5]], S(5, 4)), mHide, { bone: B(n), space: 'model' });
        K.mesh(horn(K, [[tp, r * 0.55], [add(tp, mul(norm(dd), 0.12)), r * 0.35], [add(add(tp, mul(norm(dd), 0.2)), [0, -0.08, 0]), 0.003]], S(5, 3)), mClaw, { bone: B(n), space: 'model' });
      }
    }
  }

  // ---- the war harness (the owner's colour on the cloth and straps only): a collar of plates on a cloth band round
  // the neck's root, a mantle over the withers, a strap round the chest behind the forelegs and a banner on the tail.
  // ([dragon6] the pennants and wrist wraps are gone: from the game camera they read as loose red scraps; the
  // colour's big shape is now the dyed inner panel of each wing)
  {
    const r0 = RR.find((r) => r.p === undefined) || ringAt(RR, H('neck1')[2]), c0 = add(H('neck1'), [0, -0.03, 0]);
    const NB = L3(12, 10, 6), band = (z0, rr, bone, wdt, m, lbl) => K.mesh(K.loft(Array.from({ length: NB + 1 }, (_, q) => q).map((q) => { const a = q / NB * Math.PI * 2; return { p: [Math.sin(a) * rr.rx * 1.06, rr.p[1] + Math.cos(a) * rr.ry * 1.06, z0], rx: wdt, ry: 0.012 }; }), { seg: L3(4, 4, 3), caps: false }), m, { bone, space: 'model', label: lbl });
    const rc = ringAt(RR, c0[2]);
    band(c0[2], rc, 'neck1', 0.15, mCloth, 'collar');
    // the collar's plates: dark iron scales over the band, a gilt boss on top
    for (let q = 0; q < L3(9, 5, 0); q++) { const a = (q / 9 - 0.5) * 2.6, pp = [Math.sin(a) * rc.rx * 1.12, rc.p[1] + Math.cos(a) * rc.ry * 1.12, c0[2]];
      K.mesh(K.ball(0.06, 5, 3).scale(1, 0.35, 1.3), mIron, { bone: 'neck1', space: 'model', pos: pp, rot: [0, 0, -a] }); }
    if (lod < 2) K.mesh(K.ball(0.035, 6, 4), mGold, { bone: 'neck1', space: 'model', pos: [0, rc.p[1] + rc.ry * 1.2, c0[2]] });
    // the chest strap behind the forelegs
    if (lod < 2) { const zc = H('spC1')[2] + 0.1; band(zc, ringAt(RR, zc), 'spC1', 0.05, mCloth, 'chest strap'); }
    // the mantle: a cloth of the owner's colour over the withers, from the collar back over the shoulders, its lower
    // edge cut in dags (each vertex skinned to the spine's bones by where it lies along the trunk)
    {
      const z0 = H('neck1')[2] - 0.08, z1 = H('spC1')[2] + 0.05, nz = L3(6, 4, 2), na = L3(12, 8, 4), pos = [], uv = [], idx = [], ws = [];
      for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) {
        const t = i / nz, z = lerp(z0, z1, t), r = ringAt(RR, z), u = j / na, dag = (j % 2 ? 0.12 : 0) * (lod < 2 ? 1 : 0);
        const a = (u - 0.5) * 2 * (1.15 + dag) * (0.92 + 0.08 * Math.sin(Math.PI * t));
        pos.push(Math.sin(a) * (r.rx * 1.07 + 0.02), r.p[1] + Math.cos(a) * (r.ry * 1.07 + 0.02), z); uv.push(0.1 + 0.8 * u, 0.1 + 0.8 * t); ws.push(spineW(z));
      }
      for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      K.skin(g, mCloth, (q) => ws[q], { label: 'mantle' });
    }
    // the tail's banner: a band bound round the tail before the blade, and a forked flag from it laid along the tail
    {
      const zb = lerp(H('tail6')[2], H('tail7')[2], 0.55), rb = ringAt(RR, zb);
      if (lod < 2) band(zb, rb, 'tail6', 0.1, mCloth, 'tail banner');
      const n = L3(6, 3, 2), pp = [], pu = [], pi = [], pw = [], z1 = lerp(H('tail7')[2], H('tail8')[2], 0.55);
      for (let i = 0; i <= n; i++) {
        const k = i / n, z = lerp(zb, z1, k), r = ringAt(RR, z), wdt = lerp(0.42, 0.34, k), y = r.p[1] + r.ry + 0.03, fork = k === 1 ? 0.16 : 0;
        pp.push(-wdt / 2, y, z, 0, y + 0.01, z + fork, wdt / 2, y, z); pu.push(0.1, k * 0.8 + 0.1, 0.5, k * 0.8 + 0.1, 0.9, k * 0.8 + 0.1);
        const w = wmix([[1 - k, { tail6: 1 }], [k, { tail7: 1 }]]); pw.push(w, w, w);
        if (i) { const a = (i - 1) * 3; pi.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2)); g.setIndex(pi); g.computeVertexNormals();
      K.skin(g, mCloth, (q) => pw[q], { label: 'tail banner' });
    }
  }

  // smoke from the nostrils, the maw's fire-light when it breathes, the throat's ember glow, the muzzle
  K.emit('smoke', { bone: 'head', pos: sub(at(0, 0.03, 0.74), hd), dir: [0, 0.6, 0.4], rate: 0.6, size: [0.06, 0.24], life: 1.4, speed: 0.2, scale: 0.4, color: 0x6a6460 });
  K.light({ bone: 'mouth', pos: [0, 0, 0], color: 0xff8030, size: 1.4, day: 0.8, night: 2.0, flicker: 0.6, when: 'shot' });
  K.light({ bone: 'neck2', pos: [0, -0.3, 0.1], color: 0xff6a20, size: 0.9, day: 0.15, night: 0.9, flicker: 0.4, when: 'shot' });
  K.light({ bone: 'head', pos: sub(at(0, 0.09, 0.27), hd), color: 0xff9a2a, size: 0.16, day: 0.0, night: 0.6, flicker: 0.2 });
  K.socket('muzzle', { bone: 'mouth', pos: [0, 0, 0] });
  return { data: { ready: true } };
}

// how far the ember seams stand out of the hide (0.82: just under it, unseen; 1: glowing in the gaps): rising over the
// wind-up of the breath, brightest at its release (the clip's hit), sinking over the recovery; a slow glow in the
// Inferno Sweep's pass and a faint pulse in the landed roar
function emberK(rc, ph) {
  const lo = 0.82, hit = W.CLIPS && W.CLIPS.dragon && W.CLIPS.dragon[rc] ? W.CLIPS.dragon[rc].hit : null;
  if ((rc === 'attack' || rc === 'breath') && hit != null) {
    const up = sst(ph / hit), down = 1 - sst((ph - hit) / 0.3);
    return lo + (1.0 - lo) * (ph < hit ? up : down);
  }
  if (rc === 'sweep') return lo + (1 - lo) * sst(ph / 0.15) * (1 - sst((ph - 0.8) / 0.2));
  return lo;
}
export function pose(P, clip, phase, o) {
  const out = W.pose(CLIP[clip] || 'cruise', phase, 'dragon', { seed: 0, alt: FLY });
  for (const n in out) {
    const B = P.B[n === 'root' ? 'lift' : n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    // (the rig flies its root at alt - hip; the model's origin is the body at the flying height)
    B.position.set(p0.x + t[0], p0.y + t[1] - (n === 'root' ? FLY : 0), p0.z + t[2]);
  }
  // the ember: the seams glow out of the hide as the chest fills over the wind-up, brightest at the release, then sink
  const e = emberK(CLIP[clip] || 'cruise', phase), sc = Math.max(1e-4, e);
  for (const n of ['ember', 'emberT']) if (P.B[n]) P.B[n].scale.set(sc, sc, sc);
}
