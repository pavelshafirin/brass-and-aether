// The town's own people (the menu's scene only): the Concord's soldiers belong at the camp, the yard and the front; on
// the pavements walk townsfolk. Built from the game's figure parts (view3d/parts: the painted skin, the dress, the
// skirt on the rig's skirt bones) and the infantry motion (view3d/anim/humanoid.js), so they move as the units do,
// but dressed as civilians of the time: a woman in a long dark skirt to the ankle with a shawl over her shoulders, a
// bonnet and a basket on her arm; a man in a dark frock coat to the knee, trousers and boots, a flat cap or a bowler.
// No weapon, no badge, no owner's colour (the team colour is set to a drab of each figure's own by the scene).
import * as H from '../../../view3d/anim/humanoid.js';
import * as SF from '../../../view3d/parts/skin_figure.js';
import * as SD from '../../../view3d/parts/skin_dress.js';
import * as BODY from '../../../view3d/parts/body.js';
import { hunterCape } from '../../../view3d/parts/court_hunt.js';

const PI = Math.PI;

// ---- the woman: the surgeon's female figure, her dress a dark stuff gown (no coat's collar or cuffs in a colour),
// dark stockings and boots; the skirt down to the ankle
const DRW = SD.dress({ face: 'lady', coat: { col: [46, 52, 64], collar: [200, 196, 186], cuffs: [46, 52, 64], hem: 0.2, buttons: 0, straps: false },
  trousers: [40, 36, 40], legs: { kind: 'boots', top: 0.16 }, boots: [34, 28, 24], belt: null, cap: SD.Y.cap });
const HW = SF.presetOf('surgeon');
const FGW = SD.figure('surgeon', DRW, { build: 'f', preset: { h: HW.h * 1.0, shoulder: 0.93, leg: HW.leg * 0.97 },
  girth: { spine: 1.0, chest: 1.06, pelvis: 1.34, neck: 1.0, uarm_L: 1.15, uarm_R: 1.15, farm_L: 1.1, farm_R: 1.1, thigh_L: 1.3, thigh_R: 1.3, shin_L: 1.2, shin_R: 1.2 } });
const PW = SF.preset(FGW), ICW = H.infantryClips(PW, { death: 0, idleFps: 6 });

// ---- the man: the engineer's figure in a frock coat to the knee, dark trousers, no belt or straps
const DRM = SD.dress({ face: 'moustache', coat: { col: [86, 72, 56], collar: [58, 48, 40], cuffs: [86, 72, 56], hem: 0.215, buttons: 3, straps: false },
  trousers: [54, 52, 50], legs: { kind: 'boots', top: 0.05 }, boots: [30, 26, 22], belt: null, cap: SD.Y.cap });
// (a civilian's build, not a soldier's broad kit: the girths nearer the bare figure's)
const FGM = SD.figure('engineer', DRM, { preset: { h: SF.presetOf('engineer').h * 1.0, shoulder: 1.0, head: SF.presetOf('engineer').head * 1.12 },
  girth: { uarm_L: 1.15, uarm_R: 1.15, farm_L: 1.1, farm_R: 1.1, thigh_L: 1.12, thigh_R: 1.12, shin_L: 1.08, shin_R: 1.08, pelvis: 1.02, spine: 1.06, chest: 1.06, neck: 1.05 } });
const PM = SF.preset(FGM), ICM = H.infantryClips(PM, { death: 0, idleFps: 6 });

// the pose: the infantry's clips as the units take them, and the skirts swinging with the stride
const poser = (IC, P0) => function pose(P, clip, phase) {
  const rc = IC.map[clip] || 'idle:0', out = H.pose(rc, phase, P0, { seed: 0 });
  for (const n in out) { const B = P.B[n]; if (!B) continue; const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]); B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]); }
  SD.skirtSwing(P, H, rc, phase, P0);
};
const metaOf = (id, name, IC, P0) => ({ variants: [], id, name, kind: 'unit', faction: 'concord', class: 'infantry', radius: 0.28, height: 0.68,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits, clips: { ...IC.clips } });

export const townswoman = {
  meta: metaOf('townswoman', 'Townswoman', ICW, PW), pose: poser(ICW, PW),
  build(K, { lod }) {
    const M = K.M, L0 = lod === 0;
    const gown = M.cloth(0x2e3440, { rough: 0.95, bump: 1.1 }), shawl = M.cloth(0x7a5a44, { rough: 0.95, bump: 1.4 }), straw = M.wood({ color: 0x9a7a4a, rough: 0.9 });
    SF.bones(K, FGW);
    SF.skin(K, FGW, lod, { name: 'townswoman', paint: DRW.paint });
    const F = SF.context(K, FGW, 'surgeon');
    BODY.skirt(F, { mat: gown, len: 0.25, flare: 0.1 });
    // the shawl: a cape's cut over the shoulders, a brown plaid worn plain at this size, its ends hanging in front
    hunterCape(F, { len: 0.13, span: 220, off: 0.02, drop: 0.01, spread: 0.2, rag: 0, curve: 0.3, cols: 7, rows: [[0, 0.1, 0.4, 0.75, 1], [0, 0.5, 1]], fold: 0.2,
      zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: shawl }], seed: 7, label: 'shawl' });
    // the bonnet: a deep straw brim framing the face, a dark ribbon
    const R = SD.headRing(FGW), seg = L0 ? 12 : lod === 1 ? 8 : 6;
    const prof = [[1.04, 0], [1.12, 0.35], [1.02, 0.75], [0, 1]].map(([r, t]) => [r, t * (R.top - R.y + 0.014)]);
    K.mesh(K.lathe(prof, seg), M.cloth(0x2c2426, { rough: 0.9 }), { bone: 'head', space: 'model', pos: [0, R.y - 0.004, R.cz - 0.004], scale: [R.rx * 1.06, 1, R.rz * 1.06], label: 'bonnet' });
    if (lod < 2) K.mesh(K.cyl(1, 1.12, 0.012, seg, true), straw, { bone: 'head', space: 'model', pos: [0, R.y + 0.006, R.cz + R.rz * 0.35], rot: [-1.15, 0, 0], scale: [R.rx * 1.25, 1, R.rz * 0.9], label: 'bonnet' });
    // the basket on the left arm: a wicker tub with a cloth over its load and a bow handle
    const bk = { bone: 'hand_L', label: 'basket' };
    K.mesh(K.cyl(0.045, 0.036, 0.04, L0 ? 10 : 6, true), straw, { ...bk, pos: [0, -0.024, 0.016] });
    if (lod < 2) { K.mesh(K.cyl(0.043, 0.043, 0.005, L0 ? 10 : 6), M.cloth(0xd8d0bc, { rough: 0.95 }), { ...bk, pos: [0, -0.003, 0.016] });
      K.mesh(K.torus(0.038, 0.003, 3, L0 ? 10 : 6), straw, { ...bk, pos: [0, -0.004, 0.016], rot: [0, PI / 2, 0] }); }
    return { data: {} };
  },
};

export const townsman = {
  meta: metaOf('townsman', 'Townsman', ICM, PM), pose: poser(ICM, PM),
  build(K, { lod }) {
    const M = K.M, L0 = lod === 0;
    const coat = M.cloth(0x564838, { rough: 0.92, bump: 1.1 });
    SF.bones(K, FGM);
    SF.skin(K, FGM, lod, { name: 'townsman', paint: DRM.paint });
    const F = SF.context(K, FGM, 'engineer');
    // the frock coat's skirts to the knee
    BODY.skirt(F, { mat: coat, len: 0.09, flare: 0.015 });
    // a flat cap of grey tweed (or, by the instance's seed elsewhere, all alike here: a cap reads at this size)
    const R = SD.headRing(FGM), seg = L0 ? 12 : lod === 1 ? 8 : 6, cy = R.y - 0.002, ch = R.top - cy + 0.008;
    K.mesh(K.lathe([[1.06, 0], [1.1, ch * 0.35], [0.9, ch * 0.85], [0, ch]], seg), M.cloth(0x4a4640, { rough: 0.95, bump: 1.5 }), { bone: 'head', space: 'model', pos: [0, cy, R.cz - 0.004], scale: [R.rx * 1.08, 1, R.rz * 1.1], label: 'cap' });
    K.mesh(K.box(R.rx * 1.6, 0.004, R.rz * 0.9, 0), M.cloth(0x3e3a36, { rough: 0.95 }), { bone: 'head', space: 'model', pos: [0, cy + 0.004, R.cz + R.rz * 1.05], rot: [0.18, 0, 0], label: 'cap' });
    return { data: {} };
  },
};
