// PROOF (not a game kind): a person built from a sculpted base mesh instead of lofts. The body is Blender Studio's
// "Body Male - Realistic" base mesh (CC0, view3d/base/SOURCES.md), converted by dev/basemesh.js into three LODs with
// bone-heat skin weights on OUR humanoid rig (view3d/anim/humanoid.js, the rifleman's preset), reposed from its A-pose
// to the rig's rest. Everything else is ours: the rig's skeleton and clips, the kit's materials, vertex-painted face
// colour (lips, brows, stubble, cheeks), and the dress, which is cut from the same base mesh as offset shells (a tunic
// with its stand collar, trousers, boots, a low cap with a peak, a moustache on the upper lip), so garments follow the
// sculpted anatomy instead of a second, simpler body.
//
// proof_head: bare (the head and neck are what is being judged). proof_head_dressed: the same with the dress.
import * as H from '../anim/humanoid.js';
import * as BASE from '../base.js';

const KIND = 'rifleman';
const P0 = H.preset(KIND);
const HM = await BASE.load('human_m');
const RUN = H.clipInfo('run', KIND), RUN_DIST = H.stride('run', KIND);

export const meta = {
  id: 'proof_head', name: 'Proof: base-mesh head', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.32, height: 0.65, stride: RUN_DIST, speed: P0.speed,
  clips: {
    idle: { dur: H.clipInfo('idle', KIND).dur, loop: true, fps: 10 },
    walk: { dur: RUN.dur, loop: true, frames: 24, dist: RUN_DIST },
    death: { dur: H.clipInfo('death', KIND).dur, loop: false, fps: 24 },
  },
};
const CLIP = { idle: 'idle:0', walk: 'run', death: 'death:2' };

// ---------------------------------------------------------------- landmarks of this sculpt, in the rig's rest
// (measured by dev/basemesh.js on the full mesh: the eyes' centres and radii, the nose tip, the mouth, the chin)
const LM = HM.landmarks, F = LM.face;
const FACE = { eL: LM.eyeL.c, eR: LM.eyeR.c, er: LM.eyeL.r, eyeY: LM.eyeL.c[1], nose: F.noseTip[0], mouth: F.dips[0][0], chin: F.chin[0] };

// ---------------------------------------------------------------- colour
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const near = (x, c, w) => clamp(1 - Math.abs(x - c) / w);
// the face painted into the vertex colour (a multiplier on the skin material's colour): only broad tone, since a
// vertex here is a few millimetres of a face; the shapes come from the sculpt
function faceColour(p, n, part) {
  let c = [1, 1, 1];
  const fr = clamp((n[2] - 0.1) / 0.5), y = p[1], ax = Math.abs(p[0]);
  if (part === 'face' || part === 'lip' || part === 'head') {
    c = mix(c, hex(0xe7ad98), 0.45 * near(y, FACE.nose, 0.012) * near(ax, 0.02, 0.012) * fr);             // warm cheeks
    c = mix(c, hex(0xd99a8a), 0.3 * near(y, FACE.nose, 0.005) * near(ax, 0, 0.007) * fr);                  // the nose's tip
    c = mix(c, hex(0xa9675c), 0.6 * near(y, FACE.mouth, 0.0035) * near(ax, 0, 0.012) * fr);                // lips
    c = mix(c, hex(0x3e2a1e), 0.75 * near(y, FACE.eyeY + 0.0075, 0.003) * near(ax, 0.014, 0.01) * fr);    // brows
    c = mix(c, hex(0x9a6a58), 0.35 * near(y, FACE.eyeY - 0.004, 0.003) * near(ax, 0.013, 0.007) * fr);    // under the eyes
    c = mix(c, hex(0x8c7c74), 0.3 * clamp((FACE.mouth - y) / 0.006) * clamp(n[2] + 0.5));                  // stubble on the jaw
  }
  if (part === 'ear' || (part === 'head' && ax > 0.03)) c = mix(c, hex(0xe0a090), 0.25);
  return c;
}
// the kit's eyes in the sculpt's sockets: a white ball, an iris and a pupil, looking forward
function eyes(K, lod) {
  if (lod === 2) return;
  const white = K.M.custom({ name: 'eyeWhite', color: 0xe6e0d6, rough: 0.15 }), iris = K.M.custom({ name: 'iris', color: 0x4a3626, rough: 0.2 }), pup = K.M.custom({ name: 'pupil', color: 0x080808, rough: 0.1 });
  for (const e of [FACE.eL, FACE.eR]) {
    // a little smaller and deeper than the source's eyeball: the coarse lids sit nearer the eye's centre than the sculpt's
    const r = FACE.er * 0.92, c = [e[0], e[1], e[2] - FACE.er * 0.12];
    K.mesh(K.ball(r, lod ? 6 : 8, lod ? 4 : 6), white, { bone: 'head', space: 'model', pos: c });
    K.mesh(K.cyl(r * 0.42, r * 0.42, r * 0.1, lod ? 5 : 8), iris, { bone: 'head', space: 'model', pos: [c[0], c[1], c[2] + r * 0.93], rot: [Math.PI / 2, 0, 0] });
    if (lod === 0) K.mesh(K.cyl(r * 0.2, r * 0.2, r * 0.1, 6), pup, { bone: 'head', space: 'model', pos: [c[0], c[1], c[2] + r * 0.97], rot: [Math.PI / 2, 0, 0] });
  }
}

// ---------------------------------------------------------------- build
const DRESS = {
  tunic: ['torso', 'upperarm', 'forearm', 'collar'], trousers: ['hips', 'thigh', 'calf'], boots: ['foot', 'ankle'], cap: ['crown'], hair: ['hair'], moustache: ['lip'],
};
export function makeBuild(dress) {
  return function build(K, { lod }) {
    const M = K.M, SK = H.skeleton(KIND), J = {};
    for (const b of SK.bones) J[b.name] = b.head;
    for (const b of SK.bones) if (b.name !== 'root') K.bone(b.name, { parent: b.parent, pos: [0, 1, 2].map((k) => b.head[k] - J[b.parent][k]) });
    const skin = M.custom({ name: 'skin', color: 0xc98f6c, rough: 0.6, layer: 'rough', bump: 0.25 });
    const B = HM;
    const covered = dress ? [...DRESS.tunic, ...DRESS.trousers, ...DRESS.boots, ...DRESS.cap] : [];
    // the body: skin where nothing covers it; the kit's eyes in the sockets
    BASE.skin(K, B, { lod, mat: skin, parts: (n) => !covered.includes(n), color: faceColour });
    eyes(K, lod);
    if (!dress) return;
    // the dress: shells of the same mesh's garment zones, their open edges closed down to the body
    const cloth = M.cloth({ team: 1 }), dark = M.cloth(0x262931), boot = M.custom({ name: 'boot', color: 0x18171a, rough: 0.45, layer: 'rough', bump: 0.5 });
    const rim = lod < 2;
    BASE.shell(K, B, { lod, mat: cloth, parts: DRESS.tunic, offset: 0.005, rim, label: 'tunic' });
    BASE.shell(K, B, { lod, mat: dark, parts: DRESS.trousers, offset: 0.0035, rim, label: 'trousers' });
    BASE.shell(K, B, { lod, mat: boot, parts: DRESS.boots, offset: 0.005, rim, label: 'boots' });
    // the cap: a close shell over the crown, rising to a flat top (a low kepi), a band in the team colour at its edge
    // (its lowest few millimetres, as vertex colour), a leather peak
    const capC = M.cloth(0x1c2030), top = FACE.eyeY + 0.036;
    BASE.shell(K, B, { lod, mat: capC, parts: DRESS.cap, rim,
      offset: (p, n) => 0.004 + Math.max(0, (top - p[1]) * 0) + 0.006 * clamp((p[1] - FACE.eyeY - 0.025) / 0.012) * clamp(n[1] * 1.2),
      color: (p) => (p[1] < FACE.eyeY + 0.026 - 0.012 * clamp(-p[2] / 0.06) + 0.004 ? hex(0x9a3a32) : [1, 1, 1]), label: 'cap' });
    if (lod < 2) BASE.shell(K, B, { lod, mat: M.cloth(0x2a1e14, { bump: 4 }), parts: DRESS.hair, offset: 0.0018, label: 'hair' });
    // the peak: a stiff half-moon out over the brow, following the cap's front rim
    if (lod < 2) {
      const THREE = K.THREE, rimPts = BASE.points(B, 0, (p, n) => Math.abs(p[1] - (FACE.eyeY + 0.021)) < 0.0025 && p[2] > 0.005 && n[2] > 0.2);
      const seg = lod === 0 ? 9 : 5, pos = [], idx = [];
      const rimAt = (a) => { let best = null, bd = 1e9; for (const r of rimPts) { const dd = Math.abs(Math.atan2(r.p[0], r.p[2]) - a); if (dd < bd) { bd = dd; best = r; } } return best; };
      for (let i = 0; i <= seg; i++) {
        const a = -1.1 + 2.2 * i / seg, r = rimAt(a), s = Math.sin(Math.PI * i / seg);
        const p = [r.p[0] + r.n[0] * 0.005, FACE.eyeY + 0.0215, r.p[2] + r.n[2] * 0.005], out = [Math.sin(a), 0, Math.cos(a)], Lk = 0.004 + 0.015 * s;
        pos.push(...p, p[0] + out[0] * Lk, p[1] - Lk * 0.4, p[2] + out[2] * Lk);
      }
      for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      K.mesh(g, M.custom({ name: 'peak', color: 0x141210, rough: 0.3, side: 'double' }), { bone: 'head', space: 'model', label: 'cap peak' });
    }
    // the moustache: the upper lip's zone as a thick shell, its edge closed down to the lip
    if (lod < 2) BASE.shell(K, B, { lod, mat: M.cloth(0x4a2f1c, { rough: 1, bump: 4 }), parts: DRESS.moustache, offset: 0.003, rim: true, label: 'moustache' });
    // the tunic's stand collar: the foot of the neck (its own zone) as a thick shell in the team colour
    BASE.shell(K, B, { lod, mat: M.cloth({ team: 1 }), parts: ['collar'], offset: 0.0065, rim, label: 'collar' });
  };
}
export const build = makeBuild(false);

export function pose(P, clip, phase) {
  const out = H.pose(CLIP[clip] || 'idle:0', phase, KIND, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
}
