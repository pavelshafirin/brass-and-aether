// The Court's ground defence (size 2; the id stays 'thornspitter'): an old stunted oak, struck by lightning long ago,
// that has grown round a standing stone seamed with raw crystal. The bole is short, very thick and twisted, flared
// into buttress roots that have half swallowed three rune stones; moss on its weather side, burrs on its flanks. The
// old scar runs up its front: the bark has rolled in thick healed lips over the stone, and in three irregular gaps
// where the lips never closed the grey stone shows with its crystal seams, dim by day. Above, the bole divides into
// three limbs that divide again; the bark runs up into them and gives way to bare silver wood, the stag-headed crown
// curving in round a point above the tree where the charge gathers; a few dead twigs, one limb broken short. Strips
// of the owner's cloth and charms hang from the lowest limb; cords bind the trunk; the rune stones are painted.
//
// Attack (a shot every 0.8 s; phase 0 is the shot): the charge runs up the scar and out along the limbs in under half
// a second (phase 0.42 .. 1), gathers at the crown's point (the muzzle socket) and leaps as a forked bolt (the effect
// is drawn by FX from the shot). The crown leans a little toward the target (the aim channel). The clip declares hit: 1 (the shot falls at its end, full charge), so the engine flashes at the shot, plays the charge, and holds the charged pose while a shot is late. Idle: St Elmo's fire
// on the twig tips, now and then, more at night; the seams breathe faintly.
// Seen on the Bloom (27-30 Dec, the owner: "stormboughs blend in with bloom way too much and have little team color"):
// the oak is lightning-bleached, its bark a pale silver-grey over the dark Bloom; it stands in a ring of pale fieldstones
// with bare roots between them; the owner's colour is painted in two broad bands round the bole and hangs as a banner
// from the first limb, and a halo in the owner's colour rings the gathering point; while it is ready to fire the
// charge crackles there in small sparks.
// Build (phase = progress): 0-50% the shared growth cocoon; then the stone rises, the bole grows up round it, the
// limbs spread, the charms are tied on. Damage (0 whole .. 1 destroyed): 20% the cloth tears, a twig falls; 35% a
// main limb has broken off and lies smouldering, the scar splits wider with sparks crackling out of it, smoke; 60%
// the crown leans, fire in the scar, the seams flicker; 85% a broken, burning stag-head: the crown gone but stubs,
// the stone cracked through and its crystal shattered on the ground, heavy smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'thornspitter', name: 'Stormwarden Oak', kind: 'building', faction: 'court', class: 'building-small', size: 2,
  radius: 0.85, height: 1.95,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    attack: { dur: 0.8, loop: true, fps: 30, hit: 1 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  aim: [{ bone: 'gather', share: 1 }],
  drivers: [{ bone: 'tilt', channel: 'damage', axis: [1, 0, 0], rate: -0.22 }],
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
const TOP = 0.98;                          // where the bole divides
const G = [0, 1.9, 0.06];                  // the gathering point (model space at rest)
const FRONT = PI / 2;                      // the scar faces +z
// the scar's gaps (where the stone shows): [angle offset from the front, centre height, half height, half width (rad)]
const GAPS = [[0.08, 0.3, 0.1, 0.32], [-0.1, 0.56, 0.17, 0.4], [0.15, 0.8, 0.09, 0.24]];
// the limbs: from the fork, [yaw, out, up] of each main limb, and its two divisions
const LIMBS = [[0.4, 0.42, 0.55], [2.5, 0.4, 0.6], [4.4, 0.45, 0.5]];

// the bole's radius at angle a (0 = +x, PI/2 = +z) and height y: flare, buttresses twisting up, burrs, the scar
function boleR(a, y, n3) {
  const tw = a - y * 0.9;                                                     // the twist of the grain
  let r = 0.29 - 0.06 * smooth(y / TOP) + 0.2 * Math.exp(-y / 0.13);
  r *= 1 + 0.45 * Math.pow(Math.max(0, Math.cos(tw * 5 + 0.7)), 3) * Math.exp(-y / 0.22);          // buttresses
  r *= 1 + (C.fbm3(n3, Math.cos(tw) * 2, y * 3, Math.sin(tw) * 2, 3) - 0.5) * 0.18;                // knobbly
  for (const [ba, by, bs] of [[2.6, 0.45, 0.07], [4.0, 0.7, 0.06], [0.2, 0.62, 0.05]]) { const da = Math.atan2(Math.sin(a - ba), Math.cos(a - ba)); r += bs * Math.exp(-((da / 0.3) ** 2) - (((y - by) / 0.1) ** 2)); } // burrs
  // the scar: a groove up the front, the lips rolled up either side; in the gaps it opens on the stone
  const d = Math.atan2(Math.sin(a - FRONT), Math.cos(a - FRONT)), sw = 0.16 * Math.sin(clamp(y / TOP) * PI) + 0.03;
  const groove = Math.exp(-((d / sw) ** 2)) * smooth((y - 0.08) / 0.1) * smooth((TOP + 0.05 - y) / 0.15);
  let gap = 0; for (const [ga, gy, gh, gw] of GAPS) gap = Math.max(gap, Math.exp(-(((d - ga) / gw) ** 4) - (((y - gy) / gh) ** 4)));
  const lip = Math.exp(-(((Math.abs(d) - sw * 1.6) / (sw * 0.7)) ** 2)) * smooth((y - 0.08) / 0.1) * smooth((TOP - y) / 0.12);
  return { r: r * (1 - 0.12 * groove - 0.62 * gap) + 0.045 * lip * (1 - gap), groove, gap, lip };
}

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), n3 = C.noise3(91), R = C.rng(93);
  // ---- bones
  K.bone('ground');
  K.bone('bole');
  K.bone('stone', { parent: 'bole' });
  K.bone('tilt', { parent: 'bole', pos: [0, TOP, 0] });
  K.bone('crown', { parent: 'tilt' });
  K.bone('lean', { parent: 'crown', rot: [0.07, 0, 0] });                    // the crown leans toward the aim
  // the charge gathers on the side of the crown that faces the target (the aim turns the gathering point round)
  K.bone('gather', { parent: 'lean', pos: [G[0], G[1] - TOP, G[2]] });
  K.bone('spark', { parent: 'gather', pos: [0, 0.02, 0.3] });
  for (let i = 0; i < 4; i++) K.bone('chS' + i, { parent: 'bole' });          // the charge up the scar, in four lengths
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) K.bone('chL' + i + j, { parent: 'lean' });  // and out along each limb
  K.bone('charms', { parent: 'lean' });
  const growth = C.growthCocoon(K, { w: 1.0, d: 1.0, h: 1.0, roots: L(8, 5, 0), seed: 95, lod: Math.min(2, lod + 1) }).growth;

  // ---- the stone inside, seamed with crystal: it shows only through the gaps (and when the tree is broken)
  C.limestone(K, { bone: 'stone', pos: [0, 0.5, 0.0], size: [0.22, 0.55, 0.22], box: 2.2, cuts: 5, beds: 0, seed: 7, detail: [3, 2, 1], color: 0x4e4c4a, moss: 0, lichen: 0.35 });
  const seamM = K.M.custom({ name: 'storm.seam', color: 0x56646e, emissive: 0x9fe0ff, glow: 0.18, night: 0.6, rough: 0.3, metal: 0.1 });
  const SB = new C.Batch(K);
  for (const [ga, gy, gh] of GAPS) { const a = FRONT + ga, r = 0.15, nC = L(5, 3, 1);
    for (let k = 0; k < nC; k++) { const h = 0.05 + C.hash(k, gy * 10 | 0) * 0.05, g = new T.ConeGeometry(0.03 + C.hash(k, 4) * 0.015, h, L(5, 4, 3)).translate(0, h / 2, 0);
      SB.add(g.scale(1.4, 1.3, 1.4), seamM, { pos: [Math.cos(a) * r + (k - nC / 2) * 0.035, gy + (C.hash(k, 7) - 0.5) * gh, Math.sin(a) * r], rot: [0.7 + C.hash(k, 8) * 0.5, 0, (C.hash(k, 9) - 0.5) * 1.2], color: C.col(K, 0xffffff) }); } }
  SB.flush({ bone: 'stone', label: 'crystal seams', unless: 'd85' });

  // ---- the bole: a loft of rings, twisted, flared and buttressed, the scar and its gaps, bark coloured by place
  {
    const nu = L(40, 22, 12), nv = L(22, 11, 6), pos = [], uv = [], idx = [], info = [];
    for (let j = 0; j <= nv; j++) { const y = Math.pow(j / nv, 1.15) * (TOP + 0.06) - 0.03;
      for (let i = 0; i <= nu; i++) { const a = i / nu * TAU, b = boleR(a, y, n3); pos.push(Math.cos(a) * b.r, y, Math.sin(a) * b.r); uv.push(i / nu * 6, y * 3); info.push(b); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const bc = C.barkColor(K, { species: 'oak', moss: 0.35, lichen: 0.35, seed: 97 }), scarC = C.col(K, 0x7a7266), burnt = C.col(K, 0x2a241e), lipC = C.col(K, 0x6a5848);
    let vi = 0; const bleach = C.col(K, 0xbdb6a8);
    C.paintVC(K, g, (x, y, z, nx, ny, nz) => { const b = info[vi++]; let c = bc(x, y, z, nx, ny, nz);
      // (the bark bleached silver by the old strike, more toward the top and on the light's side: a pale trunk on
      // the dark Bloom; a little darker in the creases, so it keeps its form)
      c = C.mixc(c, bleach, 0.5 + 0.18 * smooth(y / TOP) + 0.08 * ny);
      c = C.mixc(c, lipC, b.lip * 0.4); c = C.mixc(c, scarC, smooth(b.groove * 1.5 - 0.3) * 0.8); c = C.mixc(c, burnt, smooth(b.groove * 2 - 1.2) * 0.6 + b.gap * 0.5);
      return c; });
    K.mesh(g, M.bark('oak', [1, 1]), { bone: 'bole', label: 'bole' });
    // the cap over the fork, hidden in the limbs
    K.mesh(new T.SphereGeometry(0.22, L(10, 7, 5), L(5, 4, 3), 0, TAU, 0, PI / 2), M.bark('oak'), { bone: 'bole', pos: [0, TOP + 0.02, 0], scale: [1, 0.6, 1], color: C.col(K, 0x9a9284), label: 'bole' });
    // faint veins of light in the heartwood along the scar
    const vp = []; for (let k = 0; k <= 6; k++) { const y = lerp(0.12, TOP - 0.04, k / 6), a = FRONT + Math.sin(y * 9) * 0.05, rr = boleR(a, y, n3).r; vp.push([Math.cos(a) * (rr - 0.005), y, Math.sin(a) * (rr - 0.005)]); }
    const veinM = K.M.custom({ name: 'storm.vein', color: 0x8ab0c0, emissive: 0xc8f0ff, glow: 0.55, night: 1.5, rough: 0.6 });
    K.mesh(C.strip(K, vp, 0.012, { side: [1, 0, 0], steps: L(10, 6, 3) }), veinM, { bone: 'bole', label: 'veins', unless: 'd85' });
    // the vein breathes: a faint glow along it and motes rising off the scar, more at night
    K.light({ bone: 'bole', pos: [0, 0.55, 0.36], color: 0xb8e8ff, size: 0.55, day: 0.14, night: 0.55, flicker: 0.35, unless: 'd85' });
    K.emit('motes', { bone: 'bole', pos: [0, 0.5, 0.33], area: [0.03, 0.35, 0.02], rate: { idle: 1.2, attack: 5 }, life: 1.2, speed: 0.04, spread: 0.3, rise: 0.12, size: [0.02, 0.006], color: 0xd8f4ff, color2: 0x9fd8ff, alpha: 0.8, unless: 'd85' });
    // the charge: the same line, bright, in four lengths that light in turn
    const chM = K.M.custom({ name: 'storm.charge', color: 0xffffff, emissive: 0xd8f4ff, glow: 3, night: 4, rough: 0.5 });
    for (let s = 0; s < 4; s++) K.mesh(C.strip(K, vp.slice(Math.floor(s * 1.5), Math.floor(s * 1.5) + 3), 0.014, { side: [1, 0, 0], steps: 3 }), chM, { bone: 'chS' + s, label: 'charge', unless: 'd85' });
    // buttress roots running out and down, swallowing the rune stones
    const stones = [[-2.2, 0.62], [-0.2, 0.6], [1.6, 0.58]];
    stones.forEach(([a, d], i) => {
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      C.runeStone(K, { bone: 'ground', pos: [x, -0.02, z], rot: [0.15, -a + PI / 2, 0.1], h: 0.3, w: 0.2, glyphs: L(3, 2, 0), color: 0x9fe0ff, seed: 100 + i, lod });
      // painted marks in the owner's colour on the stone's face
      K.mesh(new T.PlaneGeometry(0.08, 0.14), M.dye('cloth'), { bone: 'ground', pos: [x + Math.cos(a) * 0.1, 0.15, z + Math.sin(a) * 0.1], rot: [0, -a + PI / 2, 0], color: C.col(K, 0xffffff), label: 'stone paint' });
      for (const s of lod < 2 ? [-1, 1] : []) { const a2 = a + s * 0.25; C.barkLimb(K, { bone: 'ground', path: [[Math.cos(a2) * 0.25, 0.22, Math.sin(a2) * 0.25], [Math.cos(a2) * 0.5, 0.24, Math.sin(a2) * 0.5], [Math.cos(a + s * 0.15) * (d + 0.05), 0.2, Math.sin(a + s * 0.15) * (d + 0.05)], [Math.cos(a + s * 0.1) * (d + 0.16), 0.0, Math.sin(a + s * 0.1) * (d + 0.16)]], r: [0.07, 0.03], species: 'oak', knots: 0, burls: 0, moss: 0.6, lichen: 0.3, seed: 110 + i * 2 + (s > 0 ? 1 : 0), lod: Math.min(2, lod + 1) }); }
    });
    for (const a of [-1.2, 0.75, 2.55, 3.4].slice(0, L(4, 2, 0))) C.barkLimb(K, { bone: 'ground', path: [[Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3], [Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55], [Math.cos(a + 0.2) * 0.78, 0.0, Math.sin(a + 0.2) * 0.78]], r: [0.08, 0.025], species: 'oak', knots: 0, burls: 0, moss: 0.5, seed: 120 + (a * 10 | 0), lod: Math.min(2, lod + 1) });
  }

  // ---- the crown: three limbs from the fork, each dividing in two; bark low, bare silver wood above; tines curving
  // in round the gathering point; dead twigs; the third limb's outer division broken short
  const tips = [];
  {
    const g = [G[0], G[1] - TOP, G[2]];
    LIMBS.forEach(([yaw, out, up], i) => {
      const dx = Math.cos(yaw), dz = Math.sin(yaw), base = [dx * 0.08, 0, dz * 0.08], mid = [dx * out * 0.75, up * 0.7, dz * out * 0.75 * 0.9], fork = [dx * out, up, dz * out * 0.9];
      // the bark-covered lower limb
      C.barkLimb(K, { bone: 'lean', path: [base, mid, fork], r: [0.13, 0.075], species: 'silver', knots: 1, burls: L(1, 0, 0), moss: 0.5, lichen: 0.4, seed: 130 + i, lod, unless: i === 2 ? 'd35' : 'd85' });
      // the two divisions: bare silver, curving up and in toward the gathering point
      if (lod === 2) C.barkLimb(K, { bone: 'lean', path: [fork, [lerp(fork[0], g[0], 0.5), g[1] - 0.05, lerp(fork[2], g[2], 0.5)]], r: [0.06, 0.015], species: 'silver', knots: 0, burls: 0, moss: 0, lichen: 0.4, seed: 140 + i * 2, lod, unless: i === 2 ? 'd35' : 'd85' });
      for (let j = 0; j < (lod < 2 ? 2 : 0); j++) {
        const sy = yaw + (j ? 0.55 : -0.55), broken = i === 2 && j === 1;
        const p1 = [fork[0] + Math.cos(sy) * 0.22, fork[1] + 0.22, fork[2] + Math.sin(sy) * 0.2], p2 = [lerp(p1[0], g[0], 0.35) + Math.cos(sy) * 0.08, g[1] - 0.12 + j * 0.08, lerp(p1[2], g[2], 0.35) + Math.sin(sy) * 0.08], tip = [lerp(p2[0], g[0], 0.55), g[1] + 0.02 - j * 0.04, lerp(p2[2], g[2], 0.55)];
        const path = broken ? [fork, [lerp(fork[0], p1[0], 0.7), lerp(fork[1], p1[1], 0.7), lerp(fork[2], p1[2], 0.7)]] : [fork, p1, p2, tip];
        C.barkLimb(K, { bone: 'lean', path, r: [0.06, broken ? 0.045 : 0.012], species: 'silver', knots: 0, burls: 0, moss: 0, lichen: 0.5, stub: broken, seed: 140 + i * 2 + j, lod: Math.min(2, lod + 1), unless: i === 2 ? 'd35' : 'd85' });
        // tines: short antler-like points off each division, the dead twigs
        if (!broken && lod < 2) for (let k = 0; k < L(2, 1); k++) { const q = k ? p2 : p1, ta = sy + (k ? -0.8 : 0.9); C.barkLimb(K, { bone: 'lean', path: [q, [q[0] + Math.cos(ta) * 0.14, q[1] + 0.12, q[2] + Math.sin(ta) * 0.14], [q[0] + Math.cos(ta) * 0.18, q[1] + 0.24, q[2] + Math.sin(ta) * 0.18]], r: [0.022, 0.006], species: 'silver', knots: 0, burls: 0, moss: 0, lichen: 0.3, seed: 150 + i * 4 + j * 2 + k, lod: 2, unless: i === 2 ? 'd35' : 'd85' }); tips.push([q[0] + Math.cos(ta) * 0.18, q[1] + 0.24, q[2] + Math.sin(ta) * 0.18]); }
        if (!broken) tips.push(tip);
        // the charge out along the division
        if (!broken) { const chM = K.M.custom({ name: 'storm.charge', color: 0xffffff, emissive: 0xd8f4ff, glow: 3, night: 4, rough: 0.5 });
          K.mesh(C.sweep(K, [mid, fork, p1, p2, tip], 0.012, { seg: 3, steps: L(8, 5, 3) }), chM, { bone: 'chL' + i + j, label: 'charge', unless: i === 2 ? 'd35' : 'd85' }); }
      }
    });
    // stubs left when the crown is gone (85%) and the broken limb's stub (35%)
    LIMBS.forEach(([yaw, out, up], i) => { const dx = Math.cos(yaw), dz = Math.sin(yaw); if (lod === 2 && i < 2) return; C.barkLimb(K, { bone: 'lean', path: [[dx * 0.08, 0, dz * 0.08], [dx * out * 0.4, up * 0.38, dz * out * 0.36]], r: [0.13, 0.11], species: 'oak', knots: 0, burls: 0, moss: 0.3, stub: true, seed: 160 + i, lod: Math.min(2, lod + 1), bit: i === 2 ? 'd35' : 'd85' }); });
    // the gathering point: a faint mote that swells as the charge arrives
    K.mesh(new T.IcosahedronGeometry(0.06, L(1, 1, 0)), K.M.custom({ name: 'storm.spark', color: 0xffffff, emissive: 0xe8f8ff, glow: 4, night: 5 }), { bone: 'spark', label: 'spark', unless: 'd85' });
    K.socket('muzzle', { bone: 'spark', pos: [0, 0, 0] });
    K.light({ bone: 'spark', pos: [0, 0, 0], color: 0xd8f0ff, size: 1.4, day: 0.9, night: 2.2, when: 'shot' });
    K.light({ bone: 'spark', pos: [0, 0, 0], color: 0xb8e4ff, size: 0, range: 3, day: 0.6, night: 2, when: 'shot', real: true });
    K.emit('muzzle', { bone: 'spark', pos: [0, 0, 0], dir: [0, 0, 1], when: 'shot', size: [0.3, 0.08], color: 0xe8f8ff });
    K.emit('sparks', { bone: 'spark', pos: [0, 0, 0], when: 'shot', rate: 30, life: 0.25, speed: 0.8, spread: 1, size: [0.03, 0.01], color: 0xe0f6ff, color2: 0x9fd8ff });
    // the charge's glow rising through the crown before the shot
    K.light({ bone: 'spark', pos: [0, -0.2, 0], color: 0xb8e4ff, size: 0.9, day: 0.3, night: 1.2, curve: { attack: [0, 0, 0, 0, 0, 0.3, 0.6, 1], default: [0] }, unless: 'd85' });
    // St Elmo's fire on the twig tips (a few by day, more at night)
    tips.slice(0, L(6, 4, 2)).forEach((p, i) => {
      K.emit('motes', { bone: 'lean', pos: p, area: [0.04, 0.04, 0.04], rate: { idle: 0.5, attack: 2 }, life: 0.5, speed: 0.05, spread: 1, rise: 0.05, size: [0.025, 0.008], color: 0xd8f4ff, color2: 0x9fd8ff, alpha: 0.9, unless: 'd85' });
      if (i < 3) K.emit('motes', { bone: 'lean', pos: p, area: [0.05, 0.05, 0.05], rate: 1.5, life: 0.6, speed: 0.05, spread: 1, rise: 0.05, size: [0.03, 0.01], color: 0xd8f4ff, color2: 0x9fd8ff, alpha: 0.9, night: true, unless: 'd85' });
    });
  }

  // ---- the charms: cords bound round the bole and strips of the owner's cloth with bone and feather charms hung from
  // the lowest limb (torn at 20%)
  const cloth = [];
  {
    const CB = new C.Batch(K);
    for (let k = 0; k < L(3, 2, 1); k++) { const y = 0.66 + k * 0.05, g = new T.TorusGeometry(1, 0.012, L(4, 3, 3), L(28, 16, 10)).rotateX(PI / 2), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), r = boleR(a, y, n3).r + 0.012; const l = Math.hypot(x, z) || 1; P.setXYZ(i, x / l * r + (x / l) * (Math.hypot(x, z) - 1), P.getY(i) + Math.sin(a * 2) * 0.01, z / l * r + (z / l) * (Math.hypot(x, z) - 1)); }
      g.computeVertexNormals(); CB.add(g, M.dye('cord'), { pos: [0, y, 0], color: C.col(K, 0xffffff) }); }
    CB.flush({ bone: 'bole', label: 'cords' });
    // hanging from the first limb (its underside, about 0.3 out from the fork): four strips and two charms
    const [yaw, out, up] = LIMBS[0], hx = Math.cos(yaw) * out * 0.8, hz = Math.sin(yaw) * out * 0.72, hy = up * 0.72 - 0.08;
    // strips of several widths and lengths tied at intervals along the limb, so they hang apart and move apart
    for (let k = 0; k < 5; k++) { const f = 0.45 + k * 0.13, px = Math.cos(yaw) * out * f, pz = Math.sin(yaw) * out * f * 0.9, py = up * f * 0.95 - 0.06; cloth.push(C.ribbon(K, { bone: 'charms', pos: [px, py, pz], length: [0.46, 0.3, 0.52, 0.24, 0.38][k], width: [0.05, 0.035, 0.045, 0.03, 0.04][k], twist: 1.4, team: true, lod, unless: 'd20' }).cloth); }
    cloth.push(C.tornCloth(K, { bone: 'charms', pos: [hx, hy, hz], rot: [0, -yaw + PI / 2, 0], w: 0.16, h: 0.18, team: true, strips: 3, seed: 170, lod, bit: 'd20', unless: 'd85' }).cloth);
    if (lod < 2) { const HB = new C.Batch(K);
      for (const [dx, l] of [[0.07, 0.2], [-0.08, 0.26]]) { const p = [hx + dx * Math.sin(yaw), hy - l, hz - dx * Math.cos(yaw)];
        HB.add(C.sweep(K, [[p[0], hy, p[2]], p], 0.003, { seg: 3, steps: 1 }), M.cord(), { color: C.col(K, C.CPAL.cord) });
        HB.add(new T.CylinderGeometry(0.012, 0.016, 0.07, L(6, 4)), M.bone(), { pos: [p[0], p[1] - 0.035, p[2]], color: C.col(K, C.CPAL.bone) });
        HB.add(new T.ConeGeometry(0.014, 0.1, 4).scale(1, 1, 0.3), M.feather ? M.dye('cloth') : M.dye('cloth'), { pos: [p[0] + 0.01, p[1] - 0.1, p[2]], rot: [0, 0, PI], color: C.col(K, 0xffffff) }); }
      HB.flush({ bone: 'charms', label: 'charms', unless: 'd85' }); }
  }

  // ---- [n-fx] what makes it read on the Bloom and in the owner's colour from the game camera: a ring of pale
  // fieldstones round its foot, two broad bands of the owner's colour painted round the bole, a banner from the first
  // limb, and a halo in the owner's colour round the gathering point, lit when it is ready
  {
    const RB = new C.Batch(K), ringM = K.M.custom({ name: 'storm.ringstone', color: 0xd2ccbe, rough: 0.9, flat: true, layer: 'rough', bump: 1 });
    const nS = L(13, 6, 5);
    for (let k = 0; k < nS; k++) { const a = k / nS * TAU + C.hash(k, 21) * 0.2, d = 0.74 + C.hash(k, 22) * 0.07, sz = 0.075 + C.hash(k, 23) * 0.04;
      RB.add((lod < 2 ? new T.DodecahedronGeometry(sz, 0) : new T.OctahedronGeometry(sz, 0)).scale(1.3, 0.55, 1), ringM, { pos: [Math.cos(a) * d, sz * 0.18, Math.sin(a) * d], rot: [C.hash(k, 24) * 0.3, a, C.hash(k, 25) * 0.3], color: C.col(K, C.hash(k, 26) < 0.5 ? 0xffffff : 0xe2ddd2) }); }
    RB.flush({ bone: 'ground', label: 'ring stones' });
    // the painted bands: the bole's own surface pushed out a hair, a hand's breadth tall, ragged at the edges
    const dyeM = M.dye('cloth', [2, 2], 1);
    for (const [y0, hh] of [[0.3, 0.09], [0.47, 0.06]].slice(0, L(2, 2, 1))) {
      const nu = L(32, 18, 10), pos = [], idx = [];
      for (let j = 0; j <= 1; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * TAU, y = y0 + (j - 0.5) * hh + (C.hash(i, j + 31) - 0.5) * 0.02, r = boleR(a, y, n3).r + 0.008; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
      for (let i = 0; i < nu; i++) idx.push(i, i + nu + 1, i + 1, i + nu + 1, i + nu + 2, i + 1);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      K.mesh(g, dyeM, { bone: 'bole', color: C.col(K, 0xffffff), label: 'painted band', unless: 'd85' });
    }
    // the halo: a thin ring round the gathering point, faintly lit in the owner's hue (brighter as the charge comes)
    const haloM = K.M.custom({ name: 'storm.halo', color: 0xffffff, team: 1, rough: 0.4, emissive: 0xffffff, teamGlow: true, glow: 0.7, night: 1.6, grime: 0, ao: 0 });
    if (lod < 2) K.mesh(new T.TorusGeometry(0.17, 0.016, L(6, 3, 3), L(28, 14, 10)), haloM, { bone: 'gather', rot: [PI / 2 - 0.25, 0, 0], label: 'halo', unless: 'd60' });
    K.light({ bone: 'gather', pos: [0, 0, 0], color: 0xffffff, team: true, size: 0.8, day: 0.25, night: 0.8, flicker: 0.25, unless: 'd60' });
    // the readiness: small sparks crackling at the gathering point while it waits to fire
    K.emit('sparks', { bone: 'spark', pos: [0, 0, 0], area: [0.08, 0.08, 0.08], rate: { idle: 4, attack: 0 }, life: 0.18, speed: 0.5, spread: 1, size: [0.025, 0.008], color: 0xeaf8ff, color2: 0x9fd8ff, unless: 'd60' });
    // the banner in the owner's colour from the first limb's underside
    const [yaw, out, up] = LIMBS[0], bx = Math.cos(yaw) * out * 0.62, bz = Math.sin(yaw) * out * 0.56, by = up * 0.6 - 0.04;
    cloth.push(C.banner(K, { bone: 'charms', pos: [bx, by, bz], rot: [0, -yaw + PI / 2, 0], w: 0.26, h: 0.42, tail: 0.14, sigil: true, cords: false, seed: 171, lod: Math.min(2, lod + 1), unless: 'd20' }).cloth || []);
  }

  // ---- the ground: moss and earth round the roots, an old ring of scorched grass, fallen twigs
  {
    const earth = C.col(K, C.CPAL.earth), moss = C.col(K, C.CPAL.moss), sc = C.col(K, 0x3a3226);
    C.groundPatch(K, { bone: 'ground', r: 0.85, color: (x, z) => { const d = Math.hypot(x, z); return C.mixc(C.mixc(earth, moss, smooth((C.fbm3(n3, x * 5, 0, z * 5, 2) - 0.4) * 3)), sc, Math.exp(-(((d - 0.6) / 0.08) ** 2)) * 0.5); }, seed: 188, lod });
    if (lod < 2) for (const [x, z] of [[-0.55, 0.45], [0.6, -0.35], [0.5, 0.5]].slice(0, L(3, 2))) C.fern(K, { bone: 'ground', pos: [x, 0, z], fronds: L(6, 4), length: 0.22, seed: 180 + (x * 10 | 0), lod });
  }

  // ---- damage
  C.brokenBough(K, { bone: 'ground', pos: [0.45, 0, 0.35], rot: [0, 2.2, 0], length: 0.5, r: 0.025, species: 'silver', leaves: 0, seed: 190, lod, bit: 'd20' });
  C.brokenBough(K, { bone: 'ground', pos: [-0.15, 0, -0.45], rot: [0, -0.4, 0], length: 0.55, r: 0.09, species: 'oak', leaves: 0, seed: 191, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'ground', pos: [-0.15, 0.04, -0.45], count: L(5, 3, 0), seed: 192, bit: 'd35' });
  // the shattered crystal at the foot (85%)
  { const XB = new C.Batch(K); for (let k = 0; k < L(7, 4, 2); k++) { const a = C.hash(k, 3) * TAU, d = 0.3 + C.hash(k, 4) * 0.3; XB.add(new T.OctahedronGeometry(0.035 + C.hash(k, 5) * 0.025, 0).scale(0.7, 1.6, 0.7), seamM, { pos: [Math.cos(a) * d, 0.03, Math.sin(a) * d + 0.1], rot: [C.hash(k, 6) * 2, a, 1.2], color: C.col(K, 0xffffff) }); } XB.flush({ bone: 'ground', label: 'shards', variant: 'd85' }); }
  K.emit('hurtsmoke', { bone: 'bole', pos: [0, 0.7, 0.2], rate: 1.2, life: 3, size: [0.12, 0.6], damage: [0.35, 1] });
  K.emit('sparks', { bone: 'bole', pos: [0, 0.55, 0.22], area: [0.05, 0.3, 0.02], rate: 3, life: 0.3, speed: 0.6, spread: 0.8, size: [0.025, 0.008], color: 0xd8f4ff, color2: 0x9fd8ff, damage: [0.35, 1] });
  K.emit('fire', { bone: 'bole', pos: [0, 0.6, 0.2], area: [0.06, 0.3, 0.04], rate: 8, life: 0.6, size: [0.1, 0.03], speed: 0.3, damage: [0.6, 1] });
  K.light({ bone: 'bole', pos: [0, 0.7, 0.35], color: 0xff7a2a, size: 1, day: 0.3, night: 1.2, flicker: 0.6, damage: [0.6, 1] });
  K.emit('fire', { bone: 'tilt', pos: [0, 0.1, 0], area: [0.15, 0.1, 0.15], rate: 8, life: 0.7, size: [0.12, 0.03], speed: 0.35, damage: [0.85, 1] });
  K.emit('hurtsmoke', { bone: 'tilt', pos: [0, 0.3, 0], rate: 2.2, life: 4, size: [0.2, 0.9], damage: [0.85, 1] });
  return { data: { growth, cloth } };
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  const chargeOff = () => { for (let s = 0; s < 4; s++) B['chS' + s].scale.setScalar(tiny); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) B['chL' + i + j].scale.setScalar(tiny); };
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the stone rises, the bole grows round it, the limbs spread, the charms are tied on
    B.stone.scale.set(1, s(0.5, 0.62), 1);
    B.bole.scale.set(s(0.55, 0.75), s(0.55, 0.8), s(0.55, 0.75));
    B.ground.scale.set(s(0.5, 0.7), 1, s(0.5, 0.7));
    B.crown.scale.setScalar(s(0.75, 0.94));
    B.charms.scale.setScalar(s(0.92, 1));
    B.spark.scale.setScalar(tiny);
    chargeOff();
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (const c of d.cloth) C.clothPose(P, c, phase, 0.6);
  chargeOff();
  if (clip === 'attack') {
    // phase 0: the shot; the charge climbs the scar over 0.42-0.7, runs out along the limbs 0.62-0.92, gathers to 1
    const ph = phase;
    for (let s = 0; s < 4; s++) { const t0 = 0.42 + s * 0.07; B['chS' + s].scale.setScalar(ph > t0 ? 1 : tiny); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const t0 = 0.64 + j * 0.12 + i * 0.03; B['chL' + i + j].scale.setScalar(ph > t0 ? 1 : tiny); }
    const g = ph < 0.08 ? 1.6 * (1 - ph / 0.08) + 0.2 : 0.2 + 1.4 * smooth((ph - 0.7) / 0.3);
    B.spark.scale.setScalar(Math.max(tiny, g));
    // the crown shudders at the release
    B.lean.rotation.z = 0.02 * Math.sin(ph * 60) * Math.max(0, 1 - ph / 0.15);
    return;
  }
  // idle: the gathering point a faint flicker; the crown creaks in the wind
  B.spark.scale.setScalar(0.25 + 0.1 * Math.sin(w * 7) * Math.sin(w * 3));
  B.lean.rotation.z = 0.01 * Math.sin(w);
}
