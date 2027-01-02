// The Primal Den (Verdant Court, size 3; unlocks the great beasts and the beast weapon research): the skeleton of a
// huge beast of the Mossback Behemoth's kind, long dead and lying as it fell, with the alpha's lair dug under its rib
// cage. The spine sags from a high hump of shoulder spines to the pelvis; at the tail end the cage has collapsed
// toward the back, the tail's vertebrae scattered in the litter. The ribs, thick as a man's thigh, are all different:
// long and short, leaning, cracked, two snapped short and two gone at the front where the lair's mouth is dug, its
// spoil heaped either side; the back ribs sink into an earth bank. The skull, the largest bone, lies on its side a
// little apart, the profile up: eye socket, nasal opening, a row of worn teeth and two short tusks in the upper jaw,
// the thick horn cores; its lower jaw lies apart behind. A shoulder blade and a thigh bone lie part buried. Moss lies
// thick on every upper surface, lichen on the old bone, ferns and leaf litter drifted against it, a young birch grows
// up through a gap in the ribs, crows sit on the high spines and lift off when it is hit. In the dark of the mouth the
// alpha lies, a great grey wolf with a pale ruff and eyes that catch the light; now and then a pup comes out.
// The hunters' things are person-sized: hides laced between two front ribs as a windbreak (one in the owner's colour),
// a great painted hide in the owner's colour over the front ribs as the lair's roof, strips of the same cloth tied to
// the shoulder spines, a pole frame hung with a stag's antlered skull and a boar's tusked skull, cords and feathers in the owner's colour;
// a fire with a spit, and a butchering block where the research is done (the fire built up, a haunch on the block).
//
// Clips: idle (the wolf breathes and lifts its head, a pup comes to the lip, the crows shift), work (research: the
// fire flares, the haunch is on the block), hit (the crows lift off and settle), build (0-50% the shared growth
// cocoon; then the earth bank rises, the bones surface out of it, the moss spreads, the camp goes up).
// Damage (0 whole .. 1 destroyed): 20% the windbreak tears, a rib cracks off; 35% three front ribs smashed and lying
// in pieces, the trophy frame down, the camp burning, a horn core snapped; 60% the spine's middle has fallen in, more
// ribs down, fire in the cage, the wolf gone; 85% a heap of broken bone round the skull and pelvis, burning.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'den', name: 'Primal Den', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 1.8,
  clips: {
    idle: { dur: 10, loop: true, fps: 8 },
    work: { dur: 3, loop: true, fps: 12 },
    hit: { dur: 1.6, loop: false, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
// the spine: t 0 (the shoulders, right) .. 1 (the sacrum, left); sagging, slumped back toward the tail end
const SP = (t) => [lerp(0.62, -0.78, t), 1.12 - 0.14 * Math.sin(t * PI * 0.9) - 0.42 * smooth((t - 0.45) / 0.55) + 0.08 * smooth(1 - t / 0.15), -0.12 - 0.22 * smooth((t - 0.55) / 0.45)];
const MOUTH = [0.02, 0, 0.36];              // the lair's mouth, under the cage
const SKULL = [0.86, 0, 0.5];
const FIRE = [-0.62, 0, 1.0], BLOCK = [-0.22, 0, 1.12], FRAME = [-1.12, 0, 0.5];

// old bone: grey-buff, stained dark low down, moss on the upper faces, lichen spots (coloured in the bone's frame)
function boneCol(K, n3, mk = 1) {
  const pale = C.col(K, 0xaaa38c), grey = C.col(K, 0x76725f), stain = C.col(K, 0x3e3a30), moss = C.col(K, C.CPAL.moss), mossL = C.col(K, C.CPAL.mossLight), li = C.col(K, 0xc8c49a), liG = C.col(K, 0x9aa080);
  return (x, y, z, nx, ny, nz) => {
    const f = C.fbm3(n3, x * 5, y * 5, z * 5, 3);
    let c = C.mixc(grey, pale, 0.3 + f * 0.8);
    c = C.mixc(c, stain, smooth((0.14 - y) / 0.14) * 0.6 + smooth(-ny) * 0.2);
    c = C.mixc(c, C.mixc(moss, mossL, C.fbm3(n3, x * 13, y * 13, z * 13, 2)), smooth((ny - 0.6) * 3 + (f - 0.55) * 5) * 0.75 * mk);
    return C.mixc(c, n3(x * 29, y * 29, z * 29) > 0.5 ? li : liG, smooth((n3(x * 19, y * 19 + 7, z * 19) - 0.68) * 9) * 0.6);
  };
}
// a geometry placed by pos/rot/scale and coloured in the bone's frame (so the moss lies on top as it lies now)
function placeCol(K, g, o, fn) {
  const T = K.THREE, m = new T.Matrix4().compose(new T.Vector3(...(o.pos || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.rot || [0, 0, 0]), o.order || 'XYZ')), new T.Vector3(...(Array.isArray(o.scale) ? o.scale : [o.scale ?? 1, o.scale ?? 1, o.scale ?? 1])));
  g.applyMatrix4(m); g.computeVertexNormals(); C.paintVC(K, g, fn); return g;
}
// lumpy weathering on any geometry
const weather = (g, n3, a = 0.15, f = 4) => { if (!g.attributes.normal) g.computeVertexNormals(); C.displace(g, (x, y, z) => (C.fbm3(n3, x * f, y * f, z * f, 3) - 0.5) * a); return g; };

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), n3 = C.noise3(61), bc = boneCol(K, n3), bcLow = boneCol(K, n3, 0.4);
  const boneM = M.bone(), earthM = M.earth();
  // ---- bones
  K.bone('ground');
  K.bone('bank');
  K.bone('bones');
  K.bone('skull', { parent: 'bones', pos: SKULL });
  K.bone('lair', { pos: MOUTH });
  K.bone('wolf', { parent: 'lair', pos: [0.02, 0, 0.22] });
  K.bone('wolfHead', { parent: 'wolf', pos: [0.24, 0.12, 0.05] });
  K.bone('peek', { parent: 'lair', pos: [-0.22, 0, 0.0] });
  const CROWS = [[SP(0.08)[0], 1.5, SP(0.08)[2]], [0.15, 1.18, 0.42], [SKULL[0] - 0.2, 0.44, SKULL[2] - 0.12]];
  CROWS.forEach((p, i) => K.bone('crow' + i, { parent: 'bones', pos: p, rot: [0, [0.6, -2.2, 1.6][i], 0] }));
  K.bone('camp');
  K.bone('frame', { parent: 'camp', pos: FRAME });
  K.bone('fire', { parent: 'camp', pos: FIRE });
  K.bone('block', { parent: 'camp', pos: BLOCK });
  K.bone('haunch', { parent: 'block', pos: [0, 0.32, 0] });
  const growth = C.growthCocoon(K, { w: 2.2, d: 1.9, h: 1.0, roots: L(10, 6, 0), seed: 63, lod: Math.min(2, lod + 1) }).growth;

  // ---- the earth bank along the back, burying the back ribs and the cage's floor; the spoil from the lair
  {
    const EB = new C.Batch(K), earth = C.col(K, C.CPAL.earth), dark = C.col(K, C.CPAL.earthDark), moss = C.col(K, C.CPAL.moss), mossL = C.col(K, C.CPAL.mossLight), leaf = C.col(K, C.CPAL.deadLeaf);
    const bankCol = (x, y, z, nx, ny) => { const f = C.fbm3(n3, x * 4, y * 4, z * 4, 3); let c = C.mixc(dark, earth, 0.4 + f * 0.6); const pm = C.fbm3(n3, x * 6 + 3, y * 6, z * 6, 3); c = C.mixc(c, C.mixc(moss, mossL, C.fbm3(n3, x * 14, 0, z * 14, 2)), smooth((ny - 0.55) * 2 + (pm - 0.55) * 9) * 0.9); c = C.mixc(c, C.col(K, 0x3a2c20), smooth((0.45 - pm) * 8) * 0.5 * smooth(1 - ny)); return C.mixc(c, leaf, smooth((C.fbm3(n3, x * 7 + 9, 0, z * 7, 2) - 0.5) * 6) * 0.7); };
    for (const [x, z, sx, sy, sz] of [[-0.15, -0.62, 1.05, 0.34, 0.5], [-0.85, -0.3, 0.45, 0.3, 0.6], [0.5, -0.55, 0.5, 0.26, 0.45], [-0.25, -0.05, 0.75, 0.14, 0.45]]) {
      const g = new T.SphereGeometry(1, L(24, 12, 6), L(10, 5, 3), 0, TAU, 0, PI / 2); weather(g, n3, 0.38, 3.5);
      EB.raw(placeCol(K, g, { pos: [x, -0.02, z], scale: [sx, sy, sz] }, bankCol), earthM);
    }
    // the bank's surface (the main mound), for laying roots and stones on it
    const bankY = (x, z) => { let y = 0; for (const [bx, bz, sx, sy, sz] of [[-0.15, -0.62, 1.05, 0.34, 0.5], [-0.85, -0.3, 0.45, 0.3, 0.6], [0.5, -0.55, 0.5, 0.26, 0.45], [-0.25, -0.05, 0.75, 0.14, 0.45]]) { const q = 1 - ((x - bx) / sx) ** 2 - ((z - bz) / sz) ** 2; if (q > 0) y = Math.max(y, sy * Math.sqrt(q)); } return y - 0.02; };
    // roots of the birch and of trees long gone, crawling over the bank and into the earth; stones the digging turned up
    if (lod < 2) for (const [x0, z0, x1, z1, r] of [[-0.05, -0.35, -0.7, -0.75, 0.03], [-0.1, -0.4, 0.5, -0.85, 0.028], [-0.6, -0.2, -1.05, 0.1, 0.025], [0.2, -0.3, 0.75, -0.3, 0.022]].slice(0, L(4, 2))) {
      const path = []; for (let k = 0; k <= 4; k++) { const t = k / 4, x = lerp(x0, x1, t) + Math.sin(t * 5 + x0 * 7) * 0.05, z = lerp(z0, z1, t); path.push([x, bankY(x, z) + r * 0.4, z]); }
      C.barkLimb(K, { bone: 'bank', path, r: [r, r * 0.5], species: 'oak', knots: 0, burls: 0, moss: 0.5, lichen: 0.2, seed: 400 + (x1 * 10 | 0), lod: Math.min(2, lod + 1) }); }
    if (lod < 2) for (let k = 0; k < L(9, 5); k++) { const x = -1.0 + C.hash(k, 61) * 1.6, z = -0.95 + C.hash(k, 62) * 0.7, s = 0.035 + C.hash(k, 63) * 0.04; C.fieldstone(K, { bone: 'bank', pos: [x, bankY(x, z) - s * 0.3, z], size: [s * 1.3, s, s * 1.1], moss: 0.5, lichen: 0.4, seed: 410 + k, lod: lod + 1 }); }
    // the spoil either side of the mouth
    for (const [x, z, s] of [[-0.32, 0.55, 0.22], [0.36, 0.58, 0.2]]) { const g = new T.SphereGeometry(1, L(12, 8, 5), L(6, 4, 3), 0, TAU, 0, PI / 2); weather(g, n3, 0.3, 3); EB.raw(placeCol(K, g, { pos: [x, -0.01, z], scale: [s * 1.3, s * 0.6, s] }, (x, y, z, nx, ny) => C.mixc(dark, earth, 0.6 + C.fbm3(n3, x * 9, y * 9, z * 9, 2) * 0.5)), earthM); }
    EB.flush({ bone: 'bank', label: 'bank' });
    // trodden earth before the mouth and a path out
    C.groundTrail(K, { bone: 'ground', path: [[MOUTH[0], MOUTH[2] + 0.15], [0.05, 0.8], [0.0, 1.05], [-0.1, 1.36]], w: (t) => 0.28 - 0.08 * t, color: 0x7a6850, seed: 97, lod });
    C.groundPatch(K, { bone: 'ground', pos: [-0.45, 0, 0.95], r: [0.75, 0.45], color: 0x8a7c64, seed: 98, lod });
  }

  // ---- the lair: a dark hollow dug under the cage, opening to the front; the alpha lying in it; a pup at times
  {
    const sh = new T.SphereGeometry(1, L(16, 10, 6), L(8, 6, 4), 0, TAU, 0, PI / 2); sh.scale(0.42, 0.5, 0.48);
    { const I = sh.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 2]; I[i + 2] = t; } }
    C.paintVC(K, sh, (x, y, z) => C.mixc(C.col(K, 0x2a2219), C.col(K, 0x0b0907), smooth((0.3 - z) / 0.6)));
    K.mesh(sh, earthM, { bone: 'lair', pos: [0, 0, -0.18], label: 'lair' });
    const fl = new T.CircleGeometry(0.4, L(14, 8, 6)).rotateX(-PI / 2); C.paintVC(K, fl, (x, y, z) => C.mixc(C.col(K, 0x4a3a2a), C.col(K, 0x0e0b08), smooth((0.15 - z) / 0.5)));
    K.mesh(fl, earthM, { bone: 'lair', pos: [0, 0.014, -0.08], scale: [1, 1, 1.2], label: 'lair floor' });
    // the alpha: lying in the mouth, the head up on its forepaws; dark grey coat, a pale ruff and muzzle
    const W = new C.Batch(K), fur = K.M.fur({ color: 0xffffff }), coat = C.col(K, 0x55504a), pale = C.col(K, 0xe2dccc), dark = C.col(K, 0x2e2a26);
    W.add(new T.SphereGeometry(0.2, L(14, 9, 4), L(9, 6, 3)), fur, { pos: [-0.05, 0.11, 0], scale: [1.5, 0.6, 0.75], color: coat });
    W.add(new T.SphereGeometry(0.1, L(10, 6, 4), L(7, 5, 3)), fur, { pos: [-0.3, 0.07, 0.1], scale: [1.2, 0.6, 1.1], color: coat });                // the haunch
    W.add(C.sweep(K, [[-0.36, 0.06, 0.04], [-0.38, 0.04, 0.2], [-0.2, 0.03, 0.28], [0.0, 0.03, 0.26]], 0.04, { seg: L(6, 4, 3), steps: L(8, 4, 2) }), fur, { color: coat.clone().multiplyScalar(0.85) });  // the tail round
    for (const z of [0.02, 0.12]) W.add(C.sweep(K, [[0.12, 0.04, z], [0.3, 0.03, z + 0.02]], 0.028, { seg: L(6, 4, 3), steps: 1 }), fur, { color: coat });      // the forelegs
    W.flush({ bone: 'wolf', label: 'wolf', unless: 'd60' });
    const H = new C.Batch(K);
    H.add(new T.SphereGeometry(0.13, L(12, 8, 5), L(8, 6, 4)), fur, { pos: [-0.06, 0.0, 0], scale: [1, 1.15, 1.3], color: pale });                         // the ruff
    H.add(new T.SphereGeometry(0.075, L(10, 7, 4), L(7, 5, 3)), fur, { pos: [0.04, 0.04, 0], scale: [1.1, 0.9, 0.9], color: coat });                     // the skull
    H.add(new T.ConeGeometry(0.045, 0.13, L(8, 6, 4)).rotateZ(-PI / 2), fur, { pos: [0.15, 0.02, 0], scale: [1, 0.9, 0.85], color: pale });              // the muzzle
    H.add(new T.SphereGeometry(0.016, 5, 4), M.horn(), { pos: [0.215, 0.025, 0], color: dark });
    for (const s of [-1, 1]) H.add(new T.ConeGeometry(0.03, 0.08, 4).translate(0, 0.04, 0), fur, { pos: [0.0, 0.09, s * 0.04], rot: [s * 0.3, 0, -0.2], color: coat });
    H.flush({ bone: 'wolfHead', label: 'wolf', unless: 'd60' });
    const eyeM = K.M.custom({ name: 'den.eyes', color: 0x1a1408, emissive: 0xffc860, glow: 0.9, night: 2.2 });
    for (const s of [-1, 1]) K.mesh(new T.SphereGeometry(0.016, 5, 4), eyeM, { bone: 'wolfHead', pos: [0.1, 0.05, s * 0.035], label: 'eyes', unless: 'd60' });
    pup(K, 'peek', lod);
  }

  // ---- the skeleton
  const BB = new C.Batch(K);                       // the bones that stand to the end
  const BRK = { d20: new C.Batch(K), d35: new C.Batch(K), d60: new C.Batch(K), d85: new C.Batch(K) };   // whole until that damage
  const FALL = { d20: new C.Batch(K), d35: new C.Batch(K), d60: new C.Batch(K), d85: new C.Batch(K) };  // pieces lying from that damage
  // vertebrae along the spine: a centrum, a neural spine (tall over the shoulders: the hump), transverse processes
  const nV = L(18, 12, 5);
  for (let i = 0; i < nV; i++) {
    const t = i / (nV - 1), p = SP(t), s = 1.15 - t * 0.35, hs = (0.16 + 0.32 * Math.exp(-(((t - 0.1) / 0.2) ** 2))) * s, lean = 0.35 + t * 0.2;
    const g = new T.CylinderGeometry(0.06 * s, 0.065 * s, 0.085, L(8, 6, 4)).rotateZ(PI / 2); weather(g, n3, 0.03, 9);
    const sp = new T.BoxGeometry(0.03 * s, hs, 0.07 * s, 1, L(3, 2, 1), 1).translate(0, hs / 2, 0); { const P = sp.attributes.position; for (let k = 0; k < P.count; k++) { const y = P.getY(k) / hs; P.setZ(k, P.getZ(k) * (1 - y * 0.5)); } }
    const tgt = (t > 0.36 && t < 0.62) ? BRK.d60 : t > 0.8 ? BRK.d85 : BB;
    tgt.raw(placeCol(K, g, { pos: p }, bc), boneM);
    tgt.raw(placeCol(K, sp, { pos: [p[0], p[1] + 0.03, p[2]], rot: [0, 0, lean - (C.hash(i, 3) - 0.5) * 0.3] }, bc), boneM);
    if (lod < 2) for (const sd of [-1, 1]) tgt.raw(placeCol(K, new T.BoxGeometry(0.03, 0.025, 0.13 * s).translate(0, 0, sd * 0.1 * s), { pos: [p[0], p[1] + 0.01, p[2]], rot: [sd * 0.25, 0, 0] }, bc), boneM);
  }
  // the neck: vertebrae fallen down toward the skull
  for (let i = 0; i < L(4, 3, 1); i++) { const t = i / 3, p = [lerp(0.62, 0.82, t) + (C.hash(i, 41) - 0.5) * 0.08, 0.05 + C.hash(i, 42) * 0.03, lerp(-0.12, 0.22, t) + (C.hash(i, 43) - 0.5) * 0.1]; const g = new T.CylinderGeometry(0.06, 0.065, 0.09, L(8, 6, 4)).rotateZ(PI / 2); weather(g, n3, 0.03, 9); BB.raw(placeCol(K, g, { pos: p, rot: [0, 0.6 + i * 0.3, -0.7 + i * 0.4] }, bc), boneM); }
  // the middle of the spine fallen in (60%): vertebrae lying in the cage
  for (let i = 0; i < L(5, 3, 2); i++) { const g = new T.CylinderGeometry(0.06, 0.065, 0.085, L(8, 6, 4)).rotateZ(PI / 2); FALL.d60.raw(placeCol(K, g, { pos: [lerp(0.15, -0.3, i / 4), 0.16 + C.hash(i, 5) * 0.08, -0.1 + C.hash(i, 6) * 0.2], rot: [C.hash(i, 7), C.hash(i, 8) * 3, 0.5] }, bc), boneM); }
  // the tail: its vertebrae scattered in the litter beyond the pelvis
  for (let i = 0; i < L(7, 4, 2); i++) { const s = 0.85 - i * 0.08, g = new T.CylinderGeometry(0.045 * s, 0.05 * s, 0.07, L(7, 5, 4)).rotateZ(PI / 2); BB.raw(placeCol(K, g, { pos: [-0.95 - i * 0.055 + C.hash(i, 9) * 0.04, 0.035 * s, -0.42 + i * 0.1 + (C.hash(i, 10) - 0.5) * 0.08], rot: [C.hash(i, 11) * 3, C.hash(i, 12) * 3, 0] }, bc), boneM); }

  // the ribs: twelve pairs, every one different; the back ones sinking into the bank, the front ones over the lair
  const nR = 12;
  for (let i = 0; i < nR; i++) {
    const t = 0.06 + i / (nR - 1) * 0.66 + (C.hash(i, 1) - 0.5) * 0.06, p = SP(t), Wd = 0.95 - 0.35 * smooth((t - 0.45) / 0.35), len = 0.85 + (C.hash(i, 2) - 0.5) * 0.45, r0 = lerp(0.052, 0.038, t);
    for (const s of [1, -1]) {
      if (s > 0 && (i === 5 || i === 6)) continue;                                                // the lair's mouth: two gone
      const lean = (C.hash(i, s > 0 ? 3 : 4) - 0.5) * 0.24 - 0.12, slump = smooth((t - 0.5) / 0.25);   // the tail end has slumped back
      const w = Wd * len, tipY = s > 0 ? lerp(0.0, 0.25, slump) : -0.08;
      const lean2 = lean * (1.6 + C.hash(i, 9)), end = 0.06 + C.hash(i, s > 0 ? 11 : 12) * 0.22;
      let pts = [[p[0], p[1] - 0.03, p[2] + s * 0.05], [p[0] + lean * 0.25, p[1] - 0.02 - slump * 0.15, p[2] + s * w * 0.5 - slump * 0.2], [p[0] + lean * 0.8, lerp(p[1] * 0.72, p[1] * 0.45, slump), p[2] + s * w * lerp(0.92, 0.5, slump) - slump * 0.25], [p[0] + lean2, lerp(p[1] * 0.32, p[1] * 0.22, slump), p[2] + s * w * lerp(0.98, 0.58, slump) - slump * 0.22], [p[0] + lean2 * 1.1, Math.max(tipY, s > 0 ? end : -0.04), p[2] + s * w * lerp(0.9, 0.56, slump) - slump * 0.2]];
      const snapped = (s > 0 && (i === 4 || i === 8 || i === 10)) || (s < 0 && (i === 2 || i === 7)), cut = snapped ? 0.5 : 1;
      if (snapped) pts = pts.slice(0, 3).map((q, k) => k === 2 ? [lerp(pts[1][0], q[0], 0.55), lerp(pts[1][1], q[1], 0.55), lerp(pts[1][2], q[2], 0.55)] : q);
      const g = C.sweep(K, pts, (u) => r0 * (1 - 0.5 * u) * (1 + 0.12 * Math.sin(u * 9 + i)), { seg: L(7, 4, 3), steps: L(12, 6, 3), rough: L(0.06, 0.03, 0), noise: 70 + i }); g.computeBoundingBox();
      g.scale(1, 1, 1);
      // which damage takes this rib (the front ones first)
      const fate = s > 0 ? ([2, 7, 9].includes(i) ? 'd35' : i === 3 ? 'd20' : [1, 10].includes(i) ? 'd60' : 'd85') : (i % 3 === 1 ? 'd85' : i > 8 ? 'd60' : null);
      C.paintVC(K, g, s > 0 ? bc : bcLow);
      (fate ? BRK[fate] : BB).raw(g, boneM);
      if (snapped && lod < 2) { const q = pts[pts.length - 1]; BB.raw(placeCol(K, new T.ConeGeometry(r0 * 0.8, 0.08, 5), { pos: q, rot: [0.4, 0, 0.3] }, bc), boneM); }
      // what lies on the ground once it is gone: two pieces of it (front ribs only)
      if (fate && s > 0) for (let k = 0; k < L(2, 1, 0); k++) { const a = C.hash(i, 20 + k) * PI, l = 0.28 + C.hash(i, 22 + k) * 0.18, c = [p[0] + (C.hash(i, 24 + k) - 0.5) * 0.4, 0.03, 0.55 + C.hash(i, 26 + k) * 0.45];
        FALL[fate].raw(C.paintVC(K, C.sweep(K, [[c[0] - Math.cos(a) * l / 2, 0.03, c[2] - Math.sin(a) * l / 2], [c[0], 0.06, c[2]], [c[0] + Math.cos(a) * l / 2, 0.03, c[2] + Math.sin(a) * l / 2]], r0 * 0.8, { seg: L(6, 4, 3), steps: L(4, 3, 2) }), bc), boneM); }
    }
  }
  // the pelvis at the tail end, tipped and half sunk: two broad blades and the socket between
  {
    const pc = SP(1), pr = [0.2, 0.5, 0.55];
    for (const s of [-1, 1]) { const g = new T.SphereGeometry(1, L(14, 9, 6), L(9, 6, 4)); g.scale(0.32, 0.07, 0.24); weather(g, n3, 0.08, 4);
      { const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const x = P.getX(k), z = P.getZ(k); P.setZ(k, z * (0.45 + 0.55 * smooth((x + 0.32) / 0.64))); } }
      BB.raw(placeCol(K, g, { pos: [pc[0] - 0.05, pc[1] - 0.27 + s * 0.04, pc[2] + s * 0.2], rot: [s * 0.45 + pr[0] * 0.5, pr[1], pr[2]] }, bcLow), boneM); }
    const g = new T.CylinderGeometry(0.07, 0.09, 0.42, L(8, 6, 4)).rotateX(PI / 2); weather(g, n3, 0.05, 5);
    BB.raw(placeCol(K, g, { pos: [pc[0], pc[1] - 0.16, pc[2]], rot: [0, 0, 0.3] }, bc), boneM);
    for (const s of [-1, 1]) BB.raw(placeCol(K, new T.SphereGeometry(0.05, L(8, 6, 4), L(6, 4, 3)), { pos: [pc[0] + 0.02, pc[1] - 0.18, pc[2] + s * 0.2], scale: [1, 1, 0.6] }, () => C.col(K, 0x1a1612)), boneM);  // the hip sockets
  }
  // the shoulder blade lying flat at the front right, a thigh bone half buried in the bank, a fore leg bone
  {
    const g = new T.SphereGeometry(1, L(14, 9, 6), L(8, 6, 4)); { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setX(i, x * (0.55 + 0.45 * (z + 1) / 2)); } }
    g.scale(0.3, 0.03, 0.24); weather(g, n3, 0.04, 5);
    BB.raw(placeCol(K, g, { pos: [0.5, 0.05, 0.92], rot: [0.12, 0.6, 0.06] }, bc), boneM);
    BB.raw(placeCol(K, C.sweep(K, [[0.36, 0.08, 0.82], [0.62, 0.11, 1.0]], 0.02, { seg: 4, steps: 1 }), {}, bc), boneM);           // its spine
    BB.raw(placeCol(K, longBone(K, 0.7, 0.05, lod), { pos: [-0.55, 0.12, -0.95], rot: [0.2, 0, PI / 2 + 0.2], order: 'YXZ' }, bc), boneM);
    BB.raw(placeCol(K, longBone(K, 0.5, 0.04, lod), { pos: [1.05, 0.04, -0.15], rot: [0.1, 0.9, PI / 2] }, bc), boneM);
  }
  // the skull, lying on its side with the profile up; the lower jaw apart behind it
  skull(K, BB, BRK.d35, FALL.d35, n3, bcLow, lod);
  {
    const J = new C.Batch(K);
    for (const s of [-1, 1]) J.add(C.sweep(K, [[s * 0.13, 0.04, -0.2], [s * 0.12, -0.02, -0.05], [s * 0.09, -0.03, 0.18], [s * 0.035, -0.03, 0.4]], (u) => 0.035 * (1 - 0.3 * u), { seg: L(6, 4, 3), steps: L(8, 5, 3) }), boneM, {});
    if (lod < 2) for (const s of [-1, 1]) J.add(new T.BoxGeometry(0.02, 0.1, 0.1), boneM, { pos: [s * 0.13, 0.07, -0.21] });
    if (lod < 2) for (const s of [-1, 1]) for (let k = 0; k < L(5, 3); k++) J.add(new T.ConeGeometry(0.018, 0.05, 4), boneM, { pos: [s * lerp(0.115, 0.06, k / 4), 0.01, lerp(-0.02, 0.3, k / 4)] });
    for (const [g] of J.items) { g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(1.0, 0.1, -0.55), new T.Quaternion().setFromEuler(new T.Euler(0.1, 2.3, 1.45)), new T.Vector3(1, 1, 1))); g.computeVertexNormals(); C.paintVC(K, g, bc); }
    for (const [g] of J.items) BB.raw(g, boneM);
  }
  BB.flush({ bone: 'bones', label: 'skeleton' });
  for (const k of Object.keys(BRK)) { BRK[k].flush({ bone: 'bones', label: 'skeleton', unless: k }); FALL[k].flush({ bone: 'bones', label: 'skeleton fallen', variant: k }); }

  // ---- moss cushions on the big bones, ferns and litter drifted against them, the young birch through the ribs
  if (lod < 2) for (const [x, y, z, r] of [[SP(0.95)[0], SP(1)[1] - 0.05, SP(1)[2], 0.16], [SKULL[0] - 0.05, 0.42, SKULL[2] - 0.05, 0.12], [-0.2, 0.3, -0.62, 0.22], [0.48, 0.25, -0.55, 0.18]].slice(0, L(4, 2))) C.mossCushion(K, { bone: 'bones', pos: [x, y, z], r, seed: 80 + (x * 10 | 0), lod });
  if (lod < 2) for (const [x, z, l] of [[-0.95, 0.15, 0.3], [0.7, 0.15, 0.25], [1.15, 0.45, 0.28], [-0.6, -1.12, 0.3], [0.95, -0.95, 0.28], [-0.38, 0.32, 0.2]].slice(0, L(6, 3))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 4, 0], fronds: L(7, 5), length: l, seed: 90 + (x * 10 | 0), lod });
  C.litter(K, { bone: 'ground', pos: [0, 0, 0], r: 1.25, count: L(30, 16, 6), seed: 95, lod });
  {
    const bp = [-0.32, 0.18, -0.42];
    C.barkLimb(K, { bone: 'bones', path: [bp, [bp[0] + 0.03, 0.8, bp[2] - 0.02], [bp[0] - 0.02, 1.4, bp[2] + 0.03], [bp[0] + 0.04, 1.85, bp[2]]], r: [0.03, 0.01], species: 'birch', knots: 0, burls: 0, moss: 0, lichen: 0.2, seed: 100, lod: Math.min(2, lod + 1), unless: 'd85' });
    const items = []; for (let i = 0; i < 40; i++) { const h = 0.95 + C.hash(i, 1) * 0.95, a = C.hash(i, 2) * TAU, r = (0.1 + (1.9 - h) * 0.3) * Math.pow(C.hash(i, 3), 0.25); items.push({ p: [bp[0] + Math.cos(a) * r, h, bp[2] + Math.sin(a) * r], s: 0.13, c: [0x8aaa4a, 0x9ab858, 0x7a9a42][i % 3] }); }
    C.leafCards(K, { bone: 'bones', items, species: 'broad', center: [bp[0], 1.45, bp[2]], radius: 0.45, seed: 101, lod, unless: 'd85' });
  }

  // ---- the crows on the high bones
  if (lod < 2) for (let i = 0; i < 3; i++) crow(K, 'crow' + i, lod);

  // ---- the hunters' camp
  const cloth = [];
  {
    // the windbreak: hides laced between the first two front ribs (the near one in the owner's colour)
    const r1 = SP(0.06 + 1 / 11 * 0.66), r2 = SP(0.06 + 0 / 11 * 0.66);
    const hideL = K.layer('den.hide', {
      albedo: (c, S) => { c.fillStyle = '#b89c78'; c.fillRect(0, 0, S, S); c.fillStyle = 'rgba(70,50,30,0.25)'; for (let k = 0; k < 50; k++) { c.beginPath(); c.arc(C.hash(k, 1) * S, C.hash(k, 2) * S, S * 0.06 * C.hash(k, 3), 0, TAU); c.fill(); } },
      team: (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); c.fillStyle = '#000'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(S * 0.2, S * (0.25 + k * 0.2)); c.lineTo(S * 0.5, S * (0.15 + k * 0.2)); c.lineTo(S * 0.8, S * (0.25 + k * 0.2)); c.lineTo(S * 0.8, S * (0.29 + k * 0.2)); c.lineTo(S * 0.5, S * (0.19 + k * 0.2)); c.lineTo(S * 0.2, S * (0.29 + k * 0.2)); c.fill(); } },
    });
    const hm = K.M.custom({ name: 'den.hide', layer: hideL, team: 0.85, rough: 0.8, side: 'double', sheen: 0.2 });
    const hide = (xa, xb, za, zb, y0, y1) => { const g = new T.PlaneGeometry(1, 1, L(4, 2, 1), L(4, 2, 1)), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) + 0.5, v = P.getY(i) + 0.5; P.setXYZ(i, lerp(xa, xb, u), lerp(y0, y1, v), lerp(za, zb, u) + Math.sin(u * PI) * Math.sin(v * PI) * 0.04); } g.computeVertexNormals(); return g; };
    K.mesh(hide(r1[0] + 0.05, r2[0] - 0.02, 0.62, 0.66, 0.12, 0.62), hm, { bone: 'camp', label: 'windbreak', unless: 'd20' });
    K.mesh(hide(r2[0] + 0.0, r2[0] + 0.12, 0.66, 0.74, 0.1, 0.5), M.leather(), { bone: 'camp', color: C.col(K, 0x8a6c4c), label: 'windbreak', unless: 'd20' });
    // a fresh hide in the owner's colour pegged out to dry on a low slanted frame before the skull, facing the sky
    // (the one large shape of the owner's colour the high camera finds; down at 60%)
    { const HC = [0.32, 0, 1.0], g = new T.CircleGeometry(1, L(16, 10, 6)), P = g.attributes.position;
      for (let i = 1; i < P.count; i++) { const a = Math.atan2(P.getY(i), P.getX(i)), f = 1 + 0.18 * Math.sin(a * 4 + 0.6) + 0.08 * Math.sin(a * 7); P.setXY(i, P.getX(i) * f * 0.3, P.getY(i) * f * 0.24); }
      for (let i = 0; i < P.count; i++) P.setZ(i, -0.015 * (1 - Math.hypot(P.getX(i) / 0.3, P.getY(i) / 0.24)));
      { const uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 0.7 + 0.5, P.getY(i) / 0.56 + 0.5); }
      g.rotateX(-PI / 2 + 0.55); g.translate(HC[0], 0.2, HC[2]);
      K.mesh(g, K.M.custom({ name: 'den.hide2', layer: hideL, team: 1, rough: 0.8, side: 'double', sheen: 0.2 }), { bone: 'camp', label: 'pegged hide', unless: 'd60' });
      if (lod < 2) { const SB = new C.Batch(K), wd = C.col(K, 0x6a5440);
      for (const sd of [-1, 1]) SB.add(C.sweep(K, [[HC[0] + sd * 0.32, 0, HC[2] + 0.12], [HC[0] + sd * 0.33, 0.34, HC[2] - 0.12]], 0.012, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: wd });
      SB.add(C.sweep(K, [[HC[0] - 0.35, 0.33, HC[2] - 0.11], [HC[0] + 0.35, 0.33, HC[2] - 0.11]], 0.011, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: wd });
      SB.flush({ bone: 'camp', label: 'hide frame', unless: 'd60' }); } }
    cloth.push(C.tornCloth(K, { bone: 'camp', pos: [(r1[0] + r2[0]) / 2, 0.6, 0.66], w: 0.24, h: 0.45, team: true, strips: 4, seed: 110, lod, bit: 'd20', unless: 'd35' }).cloth);
    // the lair's roof: great painted hides in the owner's colour thrown over the front ribs either side of the mouth,
    // following their curve from the spine down the near side, its foot hanging ragged (the side the camera sees, so
    // the den shows its owner from the game camera; gone with the front ribs at 35%)
    // (two hides: one over the shoulders right of the mouth, one over the ribs left of it)
    for (const [t0, t1, hs] of [[0.07, 0.35, 0], [0.5, 0.74, 7]]) { const nu = L(10, 6, 2), nv = L(8, 5, 3), pos = [], uv = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, t = lerp(t0, t1, u), p = SP(t), w = (0.95 - 0.35 * smooth((t - 0.45) / 0.35)) * 0.85;
        // the average rib's path (spine, shoulder, side, low side), followed to about two thirds of the way down
        const path = [[p[1] - 0.03, p[2] + 0.05], [p[1] - 0.02, p[2] + w * 0.5], [p[1] * 0.72, p[2] + w * 0.92], [p[1] * 0.4, p[2] + w * 0.98]];
        const q = v * 2.2, k = Math.min(2, Math.floor(q)), f = q - k, a = path[k], b = path[k + 1], y = lerp(a[0], b[0], f), z = lerp(a[1], b[1], f);
        // lifted off the bone by its thickness, sagging between the ribs, the foot cut ragged
        const oy = y - p[1] * 0.45, oz = z - p[2], ol = Math.hypot(oy, oz) || 1, lift = 0.075 - 0.025 * Math.abs(Math.sin(u * PI * 4.5)) * smooth(v * 3);
        const rag = j === nv ? (C.hash(i + hs, 91) - 0.5) * 0.12 : 0;
        pos.push(p[0] + (C.hash(i, j + 90) - 0.5) * 0.01, y + oy / ol * lift + rag, z + oz / ol * lift); uv.push(u, 1 - v);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      K.mesh(g, hm, { bone: 'bones', label: 'roof hide', unless: 'd35' }); }
    // strips of cloth in the owner's colour tied to the high shoulder spines, lifting in the wind (gone at 60%, with
    // the spine's middle)
    // (all three at every level: each brings its cloth bones, and every level needs the same skeleton)
    for (const [t, l] of [[0.02, 0.5], [0.1, 0.62], [0.2, 0.45]]) {
      const p = SP(t), s = 1.15 - t * 0.35, hs = (0.16 + 0.32 * Math.exp(-(((t - 0.1) / 0.2) ** 2))) * s, lean = 0.35 + t * 0.2;
      cloth.push(C.ribbon(K, { bone: 'bones', pos: [p[0] - Math.sin(lean) * hs * 0.85, p[1] + 0.03 + Math.cos(lean) * hs * 0.85, p[2] + 0.04], length: l, width: 0.08, twist: 0.5, team: 1, lod, unless: 'd60' }).cloth);
    }
    if (lod < 2) { const LB = new C.Batch(K); for (let k = 0; k < 5; k++) { const y = lerp(0.15, 0.6, k / 4); for (const x of [r1[0] + 0.05, r2[0] - 0.02]) LB.add(C.sweep(K, [[x, y, 0.64], [x + (x > r1[0] + 0.1 ? 0.06 : -0.06), y + 0.02, 0.62]], 0.004, { seg: 3, steps: 1 }), M.cord(), { color: C.col(K, C.CPAL.cord) }); } LB.flush({ bone: 'camp', label: 'lacing', unless: 'd35' }); }
    // the trophy frame: two forked poles and a bar, a stag's skull with its antlers, a boar's skull with its tusks,
    // cords and feathers in the owner's colour (knocked down at 35%)
    const FB = new C.Batch(K), wood = C.col(K, 0x6e5a44), hgt = 1.02;
    for (const z of [-0.3, 0.3]) FB.add(C.sweep(K, [[0, 0, z], [0.01, hgt * 0.6, z], [0, hgt + 0.06, z * 1.05]], 0.026, { seg: L(6, 4, 3), steps: 3 }), M.wood(), { color: wood });
    FB.add(C.sweep(K, [[0, hgt, -0.38], [0.01, hgt + 0.02, 0.38]], 0.02, { seg: L(6, 4, 3), steps: 1 }), M.wood(), { color: wood });
    FB.flush({ bone: 'frame', label: 'frame', unless: 'd35' });
    const TB = new C.Batch(K);
    trophy(K, TB, 'stag', [0.03, hgt - 0.2, -0.14], lod);
    trophy(K, TB, 'boar', [0.03, hgt - 0.2, 0.16], lod);
    for (const [g] of TB.items) C.paintVC(K, g, (x, y, z, nx, ny, nz) => g.userData.col ? g.userData.col : C.col(K, 0xa8a08a).multiplyScalar(0.8 + 0.2 * ny));
    TB.flush({ bone: 'frame', label: 'trophies', unless: 'd35' });
    if (lod < 2) { const CB = new C.Batch(K);
      for (const z of [-0.14, 0.16]) CB.add(C.sweep(K, [[0, hgt, z], [0.02, hgt - 0.14, z + 0.01]], 0.005, { seg: 3, steps: 1 }), M.dye('cord'), { color: C.col(K, 0xffffff) });
      for (let k = 0; k < L(5, 3); k++) { const z = lerp(-0.34, 0.34, k / 4), l = 0.14 + C.hash(k, 3) * 0.08; CB.add(C.sweep(K, [[0, hgt, z], [0, hgt - l, z]], 0.004, { seg: 3, steps: 1 }), M.dye('cord'), { color: C.col(K, 0xffffff) }); CB.add(new T.ConeGeometry(0.018, 0.12, 4).scale(1, 1, 0.25), M.dye('cloth'), { pos: [0, hgt - l - 0.05, z], rot: [0, 0, PI], color: C.col(K, 0xffffff) }); }
      CB.flush({ bone: 'frame', label: 'cords and feathers', unless: 'd35' }); }
    // knocked down (35%)
    const DB = new C.Batch(K);
    for (const s of [-1, 1]) DB.add(C.sweep(K, [[0.05, 0.03, s * 0.3], [0.6 + s * 0.05, 0.03, s * 0.35 + 0.15]], 0.024, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: C.col(K, 0x4e3e30) });
    DB.flush({ bone: 'frame', label: 'frame down', variant: 'd35' });
    // the fire: a ring of stones, a spit on forked sticks with a haunch; it flares with the work
    const HB = new C.Batch(K);
    for (let k = 0; k < L(8, 6, 4); k++) { const a = k / L(8, 6, 4) * TAU; HB.add(new T.IcosahedronGeometry(0.045, 0), M.rock(), { pos: [Math.cos(a) * 0.15, 0.025, Math.sin(a) * 0.15], rot: [k, k * 2, 0], color: C.col(K, 0x6a665e) }); }
    HB.add(new T.CircleGeometry(0.13, L(10, 6, 4)).rotateX(-PI / 2), earthM, { pos: [0, 0.02, 0], color: C.col(K, 0x1e1a16) });
    for (let k = 0; k < L(4, 3, 2); k++) { const a = k / 4 * TAU + 0.4; HB.add(C.sweep(K, [[Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1], [Math.cos(a) * 0.01, 0.1, Math.sin(a) * 0.01]], 0.015, { seg: 4, steps: 1 }), M.wood(), { color: C.col(K, 0x3a2c22) }); }
    if (lod < 2) { for (const s of [-1, 1]) HB.add(C.sweep(K, [[s * 0.22, 0, 0], [s * 0.22, 0.32, 0], [s * 0.26, 0.38, 0]], 0.012, { seg: 4, steps: 2 }), M.wood(), { color: C.col(K, 0x5a4636) });
      HB.add(C.sweep(K, [[-0.3, 0.32, 0], [0.3, 0.32, 0]], 0.008, { seg: 4, steps: 1 }), M.wood(), { color: C.col(K, 0x4a3a2c) });
      HB.add(new T.SphereGeometry(0.06, L(8, 6), L(6, 4)), M.leather(), { pos: [0, 0.3, 0], scale: [1.5, 0.9, 0.9], color: C.col(K, 0x6a3a24) }); }
    HB.flush({ bone: 'fire', label: 'fire' });
    K.emit('fire', { bone: 'fire', pos: [0, 0.06, 0], rate: { idle: 6, work: 16 }, life: 0.6, size: [0.08, 0.02], speed: 0.28, spread: 0.05, built: [1, 1], unless: 'd35' });
    K.emit('smoke', { bone: 'fire', pos: [0, 0.35, 0], rate: { idle: 0.6, work: 1.6 }, life: 3, size: [0.06, 0.35], speed: 0.12, rise: 0.12, alpha: 0.35, built: [1, 1], unless: 'd35' });
    K.light({ bone: 'fire', pos: [0, 0.2, 0], color: 0xff9a40, size: 1, day: 0.12, night: 1.0, flicker: 0.4, built: [1, 1], curve: { work: [0.9, 1, 0.95, 1], default: [0.65, 0.75, 0.7, 0.72] } });
    K.light({ bone: 'fire', pos: [0, 0.35, 0], color: 0xffa050, size: 0, range: 2, day: 0.2, night: 1.5, real: true, built: [1, 1] });
    // the butchering block: a big round of wood, a cleaver in it, the haunch on it at work
    const KB = new C.Batch(K);
    KB.add(new T.CylinderGeometry(0.16, 0.18, 0.3, L(10, 7, 5)).translate(0, 0.15, 0), M.bark('oak'), { color: C.col(K, 0x6a5440) });
    KB.add(new T.CylinderGeometry(0.155, 0.155, 0.01, L(10, 7, 5)), M.wood(), { pos: [0, 0.305, 0], color: C.col(K, 0x8a6a4a) });
    if (lod < 2) { KB.add(new T.BoxGeometry(0.15, 0.09, 0.012), M.wood(), { pos: [0.06, 0.36, 0.02], rot: [0, 0.5, 0.25], color: C.col(K, 0x5a5c60) }); KB.add(new T.CylinderGeometry(0.01, 0.012, 0.13, 5).rotateZ(PI / 2), M.wood(), { pos: [0.16, 0.4, 0.07], rot: [0, 0.5, 0.25], color: C.col(K, 0x4a3a2a) }); }
    KB.flush({ bone: 'block', label: 'block' });
    K.mesh(new T.SphereGeometry(0.09, L(10, 6, 4), L(7, 5, 3)), M.leather(), { bone: 'haunch', pos: [-0.04, 0.04, -0.02], scale: [1.5, 0.7, 1], color: C.col(K, 0x7a3a2a), label: 'haunch' });
    K.light({ bone: 'block', pos: [0, 0.5, 0], color: 0xffc070, size: 0.9, day: 0.4, night: 0.8, when: 'work' });   // (n-wing: by day too)
    K.emit('embers', { bone: 'fire', pos: [0, 0.3, 0], rate: { work: 6, idle: 0 }, life: 1.5, size: [0.015, 0.01], speed: 0.4, spread: 0.2, rise: 0.5, built: [1, 1], unless: 'd35', label: 'embers' });
  }

  // ---- damage: smoke and fire from 35%, fire in the cage from 60%, embers in the heap
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.4], r: 1.0, count: L(10, 6, 3), seed: 120, lod, bit: 'd35' });
  K.emit('fire', { bone: 'camp', pos: [-0.45, 0.15, 0.68], area: [0.25, 0.12, 0.05], rate: 10, life: 0.7, size: [0.12, 0.03], speed: 0.35, damage: [0.35, 1] });
  K.light({ bone: 'camp', pos: [-0.45, 0.35, 0.75], color: 0xff7a2a, size: 1.1, day: 0.3, night: 1.3, flicker: 0.6, damage: [0.35, 1] });
  K.emit('hurtsmoke', { bone: 'camp', pos: [-0.45, 0.45, 0.68], rate: 1.6, life: 3.5, size: [0.15, 0.7], damage: [0.35, 1] });
  K.emit('fire', { bone: 'bones', pos: [0, 0.25, -0.1], area: [0.4, 0.1, 0.2], rate: 9, life: 0.7, size: [0.12, 0.03], speed: 0.35, damage: [0.6, 1] });
  K.light({ bone: 'bones', pos: [0, 0.5, 0], color: 0xff7a2a, size: 1.3, day: 0.3, night: 1.3, flicker: 0.6, damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'bones', pos: [0.1, 0.6, -0.1], rate: 2.2, life: 4, size: [0.2, 0.9], damage: [0.6, 1] });
  if (lod < 2) C.embers(K, { bone: 'bones', pos: [0.1, 0.05, 0.1], count: L(7, 4, 0), seed: 121, bit: 'd60' });
  K.emit('fireflies', { bone: 'ground', pos: [0, 0.9, 0], area: [2.2, 0.8, 2.0], count: 8, rate: { idle: 1 }, size: [0.1, 0.14], color: 0xe0ffd0, color2: 0x9dffb0, night: true, built: [1, 1], damage: [0, 0.35] });
  K.socket('door', { bone: 'lair', pos: [0, 0.05, 0.45] });
  return { data: { growth, cloth } };
}

// the beast's skull lying on its side (profile up): built nose +z, top +y in its own frame, then laid down
function skull(K, BB, whole35, fall35, n3, bc, lod) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), boneM = M.bone(), dark = C.col(K, 0x14100c);
  const lay = new T.Matrix4().compose(new T.Vector3(SKULL[0], 0.2, SKULL[2]), new T.Quaternion().setFromEuler(new T.Euler(0.12, -1.05, 0.18, 'YXZ')), new T.Vector3(1.2, 1.2, 1.2));
  const put = (B, g, fn = bc) => { g.applyMatrix4(lay); g.computeVertexNormals(); C.paintVC(K, g, fn); B.raw(g, boneM); };
  // the cranium and the long snout: a loft of rounded-box rings, the nasal concavity on top toward the front
  {
    const rings = [], nz = L(14, 8, 5), nu = L(14, 10, 6);
    for (let j = 0; j <= nz; j++) { const t = j / nz, z = lerp(-0.34, 0.55, t), cr = Math.exp(-(((z + 0.12) / 0.2) ** 2));
      const w = lerp(0.1, 0.075, t) + 0.12 * cr - 0.03 * smooth((t - 0.85) / 0.15), h = lerp(0.11, 0.065, t) + 0.1 * cr, yc = lerp(0.02, -0.02, t) + 0.05 * cr;
      const ring = []; for (let i = 0; i < nu; i++) { const a = i / nu * TAU, ca = Math.cos(a), sa = Math.sin(a), e = 0.6, px = Math.sign(ca) * Math.pow(Math.abs(ca), e) * w, py = Math.sign(sa) * Math.pow(Math.abs(sa), e) * h;
        const nasal = sa > 0.6 ? 0.025 * Math.exp(-(((z - 0.4) / 0.07) ** 2)) : 0; ring.push([px, yc + py - nasal * sa, z]); }
      rings.push(ring); }
    const pos = [], idx = [];
    rings.forEach((r) => r.forEach((p) => pos.push(...p)));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu, c = a + nu, d = b + nu; idx.push(a, b, c, b, d, c); }
    // close both ends
    const c0 = pos.length / 3; pos.push(0, 0.05, -0.36); const c1 = c0 + 1; pos.push(0, -0.02, 0.57);
    for (let i = 0; i < nu; i++) { idx.push(c0, (i + 1) % nu, i); idx.push(c1, nz * nu + i, nz * nu + (i + 1) % nu); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); weather(g, n3, 0.025, 8);
    put(BB, g);
  }
  // the eye sockets (dark hollows with a rim), the nasal opening, the brow
  for (const s of [-1, 1]) {
    put(BB, new T.SphereGeometry(1, L(10, 7, 5), L(7, 5, 4)).scale(0.03, 0.06, 0.07).translate(s * 0.158, 0.11, 0.02), () => dark);
    if (lod < 2) put(BB, new T.TorusGeometry(0.07, 0.016, L(5, 4), L(12, 8)).rotateY(PI / 2 - s * 0.5).rotateZ(s * 0.5).translate(s * 0.165, 0.12, 0.02));
  }
  put(BB, new T.SphereGeometry(1, L(8, 6, 4), L(6, 4, 3)).scale(0.055, 0.04, 0.1).translate(0, 0.05, 0.42), () => dark);
  // the brow over each orbit, a sharp overhanging ridge, and the bar closing the orbit behind; a burr at each horn's root
  if (lod < 1) for (const s of [-1, 1]) {
    put(BB, C.sweep(K, [[s * 0.1, 0.165, 0.09], [s * 0.17, 0.175, 0.04], [s * 0.21, 0.15, -0.03]], (u) => 0.022 * (1 - 0.3 * u), { seg: L(6, 4), steps: L(6, 4), rough: L(0.1, 0.05), noise: 50 + s }));
    put(BB, C.sweep(K, [[s * 0.2, 0.15, -0.04], [s * 0.215, 0.08, -0.06], [s * 0.2, 0.02, -0.04]], 0.016, { seg: L(5, 4), steps: L(4, 3) }));
    put(BB, weather(new T.TorusGeometry(0.06, 0.018, L(5, 4), L(10, 7)), n3, 0.3, 14).rotateY(PI / 2).rotateZ(s * 0.5).translate(s * 0.125, 0.185, -0.1));
  }
  // the cheek arches
  if (lod < 2) for (const s of [-1, 1]) put(BB, C.sweep(K, [[s * 0.15, -0.03, 0.14], [s * 0.21, 0.0, 0.0], [s * 0.18, 0.02, -0.16]], 0.024, { seg: L(6, 4), steps: L(6, 4) }));
  // the occipital crest
  put(BB, weather(new T.SphereGeometry(1, L(10, 7, 4), L(6, 4, 3)).scale(0.2, 0.13, 0.05), n3, 0.03, 6).translate(0, 0.1, -0.33));
  // the horn cores: thick, ridged, curving out and forward; the upper one snaps off at 35%
  for (const s of [-1, 1]) {
    const pts = [[s * 0.11, 0.17, -0.1], [s * 0.24, 0.24, -0.07], [s * 0.36, 0.25, 0.04], [s * 0.42, 0.21, 0.17]];
    const g = C.sweep(K, pts, (u) => 0.065 * (1 - 0.75 * u) * (1 + 0.06 * Math.sin(u * 40)), { seg: L(10, 6, 4), steps: L(16, 6, 3), rough: L(0.12, 0.05, 0), noise: 30 + s });
    put(s > 0 ? whole35 : BB, g);
    if (s > 0) put(BB, C.sweep(K, pts.slice(0, 2), 0.06, { seg: L(8, 6, 4), steps: 2 }));
  }
  // the broken horn lying by the skull (35%)
  { const g = C.sweep(K, [[0, 0.03, 0], [0.12, 0.05, 0.08], [0.2, 0.04, 0.2]], (u) => 0.05 * (1 - 0.7 * u), { seg: L(7, 5, 4), steps: L(6, 4, 2) }); g.translate(SKULL[0] - 0.45, 0, SKULL[2] + 0.35); g.computeVertexNormals(); C.paintVC(K, g, bc); fall35.raw(g, boneM); }
  // the teeth of the upper jaw: worn molars at the back, a gap, two short tusks at the front; a few lost
  if (lod < 2) for (const s of [-1, 1]) {
    for (let k = 0; k < L(6, 3); k++) { if (C.hash(k, s + 5) < 0.2) continue; const z = lerp(0.05, 0.3, k / 5), w = lerp(0.105, 0.085, k / 5);
      put(BB, new T.CylinderGeometry(0.022, 0.016, 0.05, L(6, 4)).translate(s * w, -0.08, z), () => C.col(K, 0xc8bfa0)); }
    put(BB, C.sweep(K, [[s * 0.06, -0.05, 0.46], [s * 0.075, -0.13, 0.5], [s * 0.07, -0.18, 0.56]], (u) => 0.022 * (1 - 0.7 * u), { seg: L(6, 4), steps: L(5, 3) }), () => C.col(K, 0xd8ceb0));
  }
}
// a long bone: a shaft with knobbed ends, along y
function longBone(K, l, r, lod) {
  const T = K.THREE, pr = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10, e = Math.min(t, 1 - t); pr.push(new T.Vector2(r * (1 + 1.2 * Math.exp(-e * 16)), (t - 0.5) * l)); }
  return new T.LatheGeometry(pr, C.L(lod, 8, 6, 4));
}
// a trophy skull on the frame: a stag's (long face, antlers) or a boar's (heavy snout, curled tusks)
function trophy(K, B, kind, p, lod) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), boneM = M.bone();
  // a skull hangs nose down from its cord: a long tapering face, a braincase at the top
  const face = (len, w0, w1) => { const g = new T.CylinderGeometry(w1, w0, len, L(7, 5, 4)); g.scale(1, 1, 0.75); return g; };
  if (kind === 'stag') {
    B.add(new T.SphereGeometry(0.045, L(8, 6, 4), L(6, 4, 3)), boneM, { pos: [p[0], p[1], p[2]], scale: [0.9, 0.9, 1.1] });
    B.add(face(0.2, 0.042, 0.016), boneM, { pos: [p[0] + 0.015, p[1] - 0.12, p[2]] });
    if (lod < 2) for (const s of [-1, 1]) { const base = [p[0], p[1] + 0.03, p[2] + s * 0.03];
      B.add(C.sweep(K, [base, [p[0] - 0.03, p[1] + 0.12, p[2] + s * 0.13], [p[0], p[1] + 0.26, p[2] + s * 0.22], [p[0] - 0.03, p[1] + 0.38, p[2] + s * 0.2]], (u) => 0.013 * (1 - 0.6 * u), { seg: 4, steps: L(6, 4) }), boneM, {});
      for (const [u, dy, dz] of [[0.3, 0.07, 0.04], [0.6, 0.08, -0.02], [0.85, 0.06, 0.03]]) { const q = [p[0] - 0.015, p[1] + 0.1 + u * 0.22, p[2] + s * (0.12 + u * 0.09)]; B.add(C.sweep(K, [q, [q[0] + 0.05, q[1] + dy, q[2] + s * dz]], 0.007, { seg: 3, steps: 1 }), boneM, {}); } }
  } else {
    B.add(new T.SphereGeometry(0.05, L(8, 6, 4), L(6, 4, 3)), boneM, { pos: [p[0], p[1], p[2]], scale: [0.9, 1, 1.1] });
    B.add(face(0.2, 0.05, 0.028), boneM, { pos: [p[0] + 0.02, p[1] - 0.12, p[2]], rot: [0, 0, 0.12] });
    if (lod < 2) for (const s of [-1, 1]) B.add(C.sweep(K, [[p[0] + 0.045, p[1] - 0.16, p[2] + s * 0.025], [p[0] + 0.08, p[1] - 0.13, p[2] + s * 0.065], [p[0] + 0.075, p[1] - 0.06, p[2] + s * 0.075]], (u) => 0.011 * (1 - 0.7 * u), { seg: 4, steps: 3 }), boneM, {});
  }
  if (lod < 2) for (const s of [-1, 1]) { const g = B.add(new T.SphereGeometry(0.011, 5, 4), boneM, { pos: [p[0] + 0.035, p[1] - 0.03, p[2] + s * 0.03] }); g.userData.col = C.col(K, 0x1a1410); }
}
// a crow on a bone: body, head, beak, tail; wings folded
function crow(K, bone, lod) {
  const T = K.THREE, M = C.mats(K), B = new C.Batch(K), blk = C.col(K, 0x1c1c22), f = M.feather ? M.leather() : M.leather();
  B.add(new T.SphereGeometry(0.05, C.L(lod, 8, 5, 4), C.L(lod, 6, 4, 3)), f, { pos: [0, 0.05, 0], scale: [1.5, 0.9, 0.9], color: blk });
  B.add(new T.SphereGeometry(0.03, C.L(lod, 7, 5, 3), C.L(lod, 5, 4, 3)), f, { pos: [0.065, 0.085, 0], color: blk });
  B.add(new T.ConeGeometry(0.012, 0.05, 4).rotateZ(-PI / 2), M.horn(), { pos: [0.105, 0.08, 0], color: C.col(K, 0x2a2a2a) });
  B.add(new T.ConeGeometry(0.03, 0.09, 4).rotateZ(PI / 2).scale(1, 0.3, 1), f, { pos: [-0.1, 0.05, 0], rot: [0, 0, 0.3], color: blk });
  B.flush({ bone, label: 'crows', unless: 'd60' });
}
// a pup curled asleep
function pup(K, bone, lod) {
  const T = K.THREE, B = new C.Batch(K), fur = K.M.fur({ color: 0xffffff }), c = C.col(K, 0x5e5850), pale = C.col(K, 0xa8a090);
  B.add(new T.SphereGeometry(0.09, C.L(lod, 9, 6, 4), C.L(lod, 6, 4, 3)), fur, { pos: [0, 0.05, 0], scale: [1, 0.55, 0.78], color: c });
  B.add(new T.SphereGeometry(0.042, C.L(lod, 8, 5, 3), C.L(lod, 6, 4, 3)), fur, { pos: [0.07, 0.07, 0.04], color: pale });
  B.flush({ bone, label: 'pup', unless: 'd60' });
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the bank rises, the bones surface out of it, the lair opens, the camp goes up
    B.bank.scale.set(s(0.45, 0.6), s(0.45, 0.64), s(0.45, 0.6));
    const up = smooth((k - 0.48) / 0.26); B.bones.position.y = -0.9 * (1 - up); B.bones.scale.setScalar(Math.max(tiny, 0.6 + 0.4 * up));
    B.ground.scale.set(s(0.5, 0.65), 1, s(0.5, 0.65));
    B.lair.scale.setScalar(s(0.72, 0.82));
    B.camp.scale.setScalar(s(0.82, 0.96));
    B.haunch.scale.setScalar(tiny); B.peek.scale.setScalar(tiny);
    if (k < 0.72) B.lair.position.y = -3;
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (const c of d.cloth) C.clothPose(P, c, phase, 0.5);
  const work = clip === 'work';
  B.haunch.scale.setScalar(work ? 1 : tiny);
  // the wolf breathes; now and then lifts its head and looks round
  B.wolf.scale.set(1, 1 + 0.025 * Math.sin(w * 6), 1);
  const look = smooth((phase - 0.15) / 0.06) * (1 - smooth((phase - 0.4) / 0.06));
  B.wolfHead.rotation.set(0, 0.5 * Math.sin(w * 2) * look, 0.25 * look);
  // a pup comes out to the lip and goes back
  const out = smooth((phase - 0.55) / 0.1) * (1 - smooth((phase - 0.85) / 0.1));
  B.peek.position.z = -0.15 + 0.4 * out; B.peek.scale.setScalar(out > 0.02 ? 1 : tiny);
  // the crows: shifting on their perches; on a hit they lift off and settle again
  for (let i = 0; i < 3; i++) {
    const b = B['crow' + i];
    if (clip === 'hit') { const t = phase, f = Math.sin(clamp(t / 0.9) * PI); b.position.y += 0.6 * f + 0.1 * i * f; b.position.x += 0.2 * f * (i - 1); b.rotation.z = 0.3 * f * Math.sin(t * 40); }
    else b.rotation.y += 0.4 * Math.sin(w * (1 + i * 0.3) + i * 2) * (Math.sin(w * 3 + i) > 0.7 ? 1 : 0);
  }
}
