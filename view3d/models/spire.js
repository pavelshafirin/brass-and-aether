// The Ancient Spire (neutral watchtower, size 2, never built or destroyed), the owner's pick A of the block-outs: an
// obelisk older than both factions. A stepped plinth of three courses of pale limestone blocks (to 0.3, 1.5 square),
// their arrises worn soft and chipped, moss in the joints and ivy creeping up the foot; on it a slender four-sided
// obelisk of five drums (0.40 at the foot, 0.25 under the pyramidion, to 2.2), clamped by three bands of old bronze
// gone green, studded; a crack down the front face held by bronze staples; glyphs of its own forgotten language
// climbing the four faces in a spiral. At the top a bronze claw of four talons holds a crystal lens 0.3 across (to
// 2.6). Unheld, the lens and glyphs are dead grey glass and stone; held (bit `held`), they burn in the holder's
// colour, the lens turns slowly and a pale beam rises from it, pulsing every 2 s. The owner's colour is only in that
// light (it belongs to no one).
//
// Clips: idle (unheld: still; leaves of the ivy stir), held (loop, 8 s: the lens turns once, the beam pulses four
// times; the pulse scales the beam bone, for the FX layer's beam). No construction and no damage stages (hp 1, it cannot be harmed in play).
import * as C from '../parts/court.js';

export const meta = {
  id: 'spire', name: 'Ancient Spire', kind: 'building', faction: 'neutral', class: 'building-small', size: 2,
  radius: 0.85, height: 2.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 8 },
    held: { dur: 8, loop: true, fps: 15 },
  },
  variants: ['held'],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth, clamp } = C;
const PL = 0.3, TOPY = 2.2, W0 = 0.2, W1 = 0.125;          // the plinth's top; the obelisk's top and half widths
const halfW = (y) => lerp(W0, W1, (y - PL) / (TOPY - 0.16 - PL));
// a rounded square: the radius at angle a of a square of half width 1 with its arrises worn (superellipse, power p)
const sq = (a, p) => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), p) + Math.pow(Math.abs(Math.sin(a)), p), 1 / p);

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), n3 = C.noise3(401), R = C.rng(403);
  K.bone('base');
  K.bone('claw', { pos: [0, TOPY, 0] });
  K.bone('lens', { parent: 'claw', pos: [0, 0.24, 0] });
  K.bone('beam', { parent: 'lens' });
  const lime = C.col(K, 0xc2b9a6), limeD = C.col(K, 0x8a8272), moss = C.col(K, 0x5a6a3a);
  const stoneM = M.rock(1), bronze = K.M.custom({ name: 'spire.bronze', color: 0x5f8a72, rough: 0.55, metal: 0.55, layer: 'metal', bump: 0.4 });
  // the stone's colour: pale, darker at the foot and in the joints, moss low and on the north, a faint lichen
  const tint = (x, y, z, joint = 0) => { const m = C.fbm3(n3, x * 5, y * 5, z * 5, 3); let c = lime.clone().multiplyScalar(0.86 + m * 0.24); c = C.mixc(c, limeD, smooth((0.45 - y) / 0.45) * 0.35 + joint * 0.5); return C.mixc(c, moss, clamp(smooth((0.22 - y) / 0.2) * 0.6 * m + (z < -0.1 ? 0.15 : 0) * smooth((0.6 - y) / 0.4))); };
  const paint = (g, j = (y) => 0) => { const P = g.attributes.position, cl = []; for (let i = 0; i < P.count; i++) { const c = tint(P.getX(i), P.getY(i), P.getZ(i), j(P.getY(i))); cl.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); };
  // a block or drum: a rounded square prism from y0 to y1, half widths w0 -> w1, worn and chipped
  const prism = (x, z, y0, y1, w0, w1, seed, o = {}) => {
    const seg = L(20, 12, 4), g = new T.CylinderGeometry(1, 1, 1, seg, o.rows || 2, false, PI / 4); g.translate(0, 0.5, 0);
    const P = g.attributes.position, nz = C.noise3(seed);
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), a = Math.atan2(pz, px), r0 = Math.hypot(px, pz);
      if (r0 < 1e-4) { P.setXYZ(i, x, lerp(y0, y1, py), z); continue; }
      const w = lerp(w0, w1, py), s = lod === 2 ? Math.SQRT2 : sq(a, 7) * (1 - (C.fbm3(nz, px * 3, py * 2, pz * 3, 2) - 0.5) * 0.06), chip = lod === 0 && C.hash(i, seed) > 0.93 ? 0.93 : 1;
      P.setXYZ(i, x + Math.cos(a) * w * s * chip * (lod === 2 ? 0.72 : 1), lerp(y0, y1, py), z + Math.sin(a) * w * s * chip * (lod === 2 ? 0.72 : 1));
    }
    g.computeVertexNormals(); paint(g, (y) => smooth(1 - Math.min(y - y0, y1 - y) / 0.015) * 0.6);
    return g;
  };
  const SB = new C.Batch(K);
  // ---- the plinth: three courses of blocks
  [[1.5, 3], [1.2, 2], [0.9, 2]].forEach(([side, n], c) => {
    const bw = side / n, y0 = c * 0.1;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (lod === 2 && n > 1 && (i + j) > 0) continue; const s = lod === 2 ? side : bw; SB.raw(prism(lod === 2 ? 0 : -side / 2 + bw * (i + 0.5), lod === 2 ? 0 : -side / 2 + bw * (j + 0.5), y0, y0 + 0.1, s / 2 - 0.006, s / 2 - 0.012, 410 + c * 10 + i * 3 + j), stoneM); }
  });
  // ---- the obelisk: five drums and the pyramidion
  const DR = [PL, 0.7, 1.08, 1.44, 1.78, TOPY - 0.16];
  for (let k = 0; k < 5; k++) SB.raw(prism((R() - 0.5) * 0.006, (R() - 0.5) * 0.006, DR[k] + 0.003, DR[k + 1], halfW(DR[k]), halfW(DR[k + 1]), 430 + k, { rows: lod === 0 ? 3 : 1 }), stoneM);
  SB.raw(prism(0, 0, TOPY - 0.16, TOPY, W1, 0.004, 436), stoneM);
  SB.flush({ bone: 'base', label: 'stone' });
  // ---- the bronze: three bands clamping the drums' joints, studded; the crack's staples
  {
    const B = new C.Batch(K);
    for (const y of [0.7, 1.44, TOPY - 0.16]) {
      const w = halfW(y) + 0.014, g = new T.CylinderGeometry(1, 1, 0.055, L(20, 12, 4), 1, true, PI / 4), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), s = lod === 2 ? 1 : sq(a, 7); P.setXYZ(i, Math.cos(a) * w * s, P.getY(i), Math.sin(a) * w * s); }
      g.computeVertexNormals(); B.add(g, bronze, { pos: [0, y, 0] });
      if (lod === 0) for (let f = 0; f < 4; f++) for (const u of [-0.6, 0, 0.6]) { const a = f * PI / 2, nx = Math.cos(a), nz = Math.sin(a); B.add(new T.SphereGeometry(0.011, 5, 3), bronze, { pos: [nx * (w + 0.003) - nz * u * w, y, nz * (w + 0.003) + nx * u * w] }); }
    }
    // the crack down the front face (+z), a dark seam, and the staples across it
    if (lod < 2) {
      const pts = []; for (let k = 0; k <= 6; k++) { const y = lerp(0.42, 1.3, k / 6), x = 0.04 * Math.sin(k * 2.1) - 0.03; pts.push([x, y, halfW(y) * 1.003 + 0.001]); }
      B.add(C.strip(K, pts, 0.008, { side: [1, 0, 0], normal: [0, 0, 1], steps: 6 }), M.rock(), { color: C.col(K, 0x2a2620) });
      for (let k = 0; k < L(4, 2); k++) { const y = 0.55 + k * 0.22, x = 0.04 * Math.sin((y - 0.42) / 0.88 * 6 * 2.1) - 0.03; B.add(new T.BoxGeometry(0.08, 0.018, 0.01), bronze, { pos: [x, y, halfW(y) + 0.004] }); }
    }
    // the claw: four talons rising from a collar on the pyramidion, curling in round the lens
    B.add(new T.CylinderGeometry(0.06, 0.075, 0.06, L(10, 6, 4)), bronze, { pos: [0, TOPY + 0.0, 0] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a); B.add(C.sweep(K, [[c * 0.04, 0.02, s * 0.04], [c * 0.15, 0.13, s * 0.15], [c * 0.18, 0.27, s * 0.18], [c * 0.11, 0.4, s * 0.11], [c * 0.06, 0.42, s * 0.06]], (t) => 0.024 * (1 - t * 0.75), { seg: L(6, 5, 3), steps: L(10, 6, 3) }), bronze, { pos: [0, TOPY, 0] }); }
    B.flush({ bone: 'base', label: 'bronze' });
  }
  // ---- the glyphs: climbing the four faces in a spiral, grey stone unheld, the holder's light when held
  const glyphG = K.M.custom({ name: 'spire.glyph', color: 0x000000, layer: C.lay(K, 'rune'), alpha: 'cutout', team: 1, emissive: 0xffffff, teamGlow: true, glow: 0.7, night: 2.4, grime: 0, ao: 0 });
  const glyphD = K.M.custom({ name: 'spire.glyphDead', color: 0x6e6a62, layer: C.lay(K, 'rune'), alpha: 'cutout', rough: 0.9, grime: 0, ao: 0.6 });
  if (lod < 2) {
    const GD = new C.Batch(K), GH = new C.Batch(K), n = L(22, 12);
    for (let k = 0; k < n; k++) {
      const y = 0.42 + k / n * 1.55, f = k % 4, a = f * PI / 2 + PI / 2, w = halfW(y), u = ((k * 0.37) % 1 - 0.5) * w * 1.2, s = 0.075 * (1 - k / n * 0.3);
      const g = new T.PlaneGeometry(s, s); const nx = Math.cos(a), nz = Math.sin(a);
      const o = { pos: [nx * (w + 0.003) - nz * u, y, nz * (w + 0.003) + nx * u], rot: [0, -a + PI / 2, 0] };
      GD.add(g, glyphD, o); GH.add(g, glyphG, { pos: [o.pos[0] + nx * 0.002, y, o.pos[2] + nz * 0.002], rot: o.rot });
    }
    GD.flush({ bone: 'base', label: 'glyphs', unless: 'held' }); GH.flush({ bone: 'base', label: 'glyphs', variant: 'held' });
  }
  // ---- the lens: a biconvex crystal 0.3 across, faceted, set upright in the claw
  {
    const pr = []; const n = L(6, 4, 2); for (let k = 0; k <= n; k++) { const t = k / n; pr.push(new T.Vector2(Math.max(0.0005, 0.15 * Math.sin(t * PI)), (t - 0.5) * 0.3 * 0.0 + 0.05 * Math.cos(t * PI))); }
    const lg = new T.LatheGeometry(pr.map((v) => new T.Vector2(v.x, v.y)), L(12, 8, 6)); lg.rotateX(PI / 2);
    const dead = K.M.custom({ name: 'spire.lensDead', color: 0x8a8a8a, rough: 0.15, metal: 0.1, flat: true, grime: 0 });
    const live = K.M.custom({ name: 'spire.lens', color: 0xffffff, team: 0.8, rough: 0.08, emissive: 0xffffff, teamGlow: true, glow: 0.8, night: 2.6, flat: true, grime: 0, ao: 0 });
    K.mesh(lg, dead, { bone: 'lens', label: 'lens', unless: 'held' });
    K.mesh(lg.clone(), live, { bone: 'lens', label: 'lens', variant: 'held' });
    K.mesh(new T.TorusGeometry(0.152, 0.012, L(5, 4, 3), L(16, 10, 6)), bronze, { bone: 'lens', label: 'lens' });
    // the beam: light motes rising in a column from the lens (held); a soft beam sprite is the FX layer's to add
    K.light({ bone: 'lens', pos: [0, 0, 0], color: 0xfff4e0, size: 0.7, day: 0.2, night: 0.8, variant: 'held' });
    K.emit('motes', { bone: 'beam', pos: [0, 0.15, 0], area: [0.08, 0.05, 0.08], rate: 5, life: 3, speed: 0.05, spread: 0.06, rise: 0.6, size: [0.03, 0.01], color: 0xfff8e8, color2: 0xffffff, alpha: 0.8, variant: 'held' });
  }
  // ---- moss in the joints, ivy creeping up the foot, the ground round the plinth
  if (lod < 2) {
    for (const [x, z, r] of [[-0.62, -0.55, 0.12], [0.55, -0.6, 0.1], [-0.68, 0.4, 0.09]].slice(0, L(3, 1))) C.mossCushion(K, { bone: 'base', pos: [x, 0.07, z], r, seed: 450 + (x * 10 | 0), lod });
    const items = []; for (let k = 0; k < L(60, 24); k++) { const t = C.hash(k, 1), f = k % 2 ? 0 : -PI / 2, y = 0.05 + t * 0.85 * (k % 3 ? 1 : 0.4), w = y < PL ? 0.45 + (0.3 - y) : halfW(y), u = (C.hash(k, 2) - 0.5) * 2 * w * (y < PL ? 1 : 0.8); const nx = Math.cos(f + PI / 2), nz = Math.sin(f + PI / 2); items.push({ p: [nx * (w + 0.02) - nz * u, y, nz * (w + 0.02) + nx * u], s: 0.1 + C.hash(k, 3) * 0.05, c: [0x3e5a2c, 0x4a6a34, 0x34502a][k % 3] }); }
    C.leafCards(K, { bone: 'base', items, species: 'broad', center: [0, 0.4, 0.3], radius: 0.8, seed: 455, lod });
  }
  {
    C.groundPatch(K, { bone: 'base', r: 0.95, color: 0x4e463a, seed: 461, lod });
    if (lod === 0) for (let i = 0; i < 7; i++) { const a = R() * TAU, r = 0.72 + R() * 0.16; C.fieldstone(K, { bone: 'base', pos: [Math.cos(a) * r, 0, Math.sin(a) * r], size: [0.06, 0.035, 0.05], moss: 0.5, seed: 460 + i, lod }); }
  }
  return { data: {} };
}

export function pose(P, clip, phase) {
  const B = P.B, w = TAU * phase;
  if (clip === 'held') {
    // the lens turns once in the loop; the beam pulses every 2 s (four times)
    B.lens.rotation.y = w;
    const pulse = Math.pow(0.5 + 0.5 * Math.cos(w * 4), 3);
    B.beam.scale.set(0.8 + 0.4 * pulse, 0.7 + 0.5 * pulse, 0.8 + 0.4 * pulse);
  }
}
