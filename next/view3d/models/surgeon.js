// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Field Surgeon of the Brass Concord (view3d/roster/concord.md, "Field Surgeon", G.5 [FIG-T], G.7's period rule):
// heals infantry, 8 a second, with the aether injector. Not a fighter: no gun. Read from the game camera: the only
// figure in a long off-white coat (to the knee, swinging on the rig's skirt bones), a low white surgeon's cap with a
// red cross, a short cape over the shoulders in the team colour, a team-colour armband and collar, the brown satchel at the right hip on a strap across the chest, and in
// the right hand the brass injector with its green-lit vial.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the human_body base, dressed by skin_dress.js),
// the soldier preset. Painted on it: the face (the shared face variants), the off-white linen coat with collar and
// cuffs in the team colour, the armband with its white cross on the left upper arm, team-colour trousers, black boots.
// Added here: the coat's skirt to the knee (body.js skirt on the rig's skirt bones, since a long coat hangs between the
// legs), the low white cap with its red cross fitted to the head (skin_dress.js headRing), small round spectacles at
// the eyes (LOD 0), the satchel (on the rig's `pack` bone where PROPS.satchel puts it) with its strap, and the injector
// on `prop_R` (PROPS.injector: grip at the origin, nozzle at 0.09 along +z): a pistol grip, a brass barrel and needle,
// the vial in a cage on top (a 'motes' emitter and a small light), the rubber bulb behind on a bone of its own (`bulb`)
// that the thumb squeezes on the rig's events().bulb.
//
// Clips: idle (variant 0: hands behind the back, a vial changed from the satchel), walk (the run at the pace rule),
// work = heal (1 s: the injector held out at the patient, the bulb pumped twice; the engine plays 'work' while the
// simulation marks him working, snapshot bit 64, as he heals: a heal is no shot), tend (kneeling over a patient,
// 2 s), death (the crumple).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import { mats } from '../parts/concord.js';
import { hunterCape } from '../parts/court_hunt.js';

const PI = Math.PI;
const KIND = 'surgeon';
// the one skin in the Field Surgeon's dress (view3d/parts/skin_dress.js): a long linen coat with the owner's colour at
// the collar and cuffs, trousers in the owner's colour, black boots, no belt; the armband on the left arm painted
// (the owner's colour, a white cross); the cap, spectacles, satchel and its strap and the injector are add-ons below
const DR = SD.dress({
  face: 'moustache', coat: { col: [201, 195, 180], collar: 'team', cuffs: 'team', hem: 0.2, buttons: 4, straps: false },
  trousers: 'team', legs: { kind: 'boots', top: 0.1 }, belt: null, cap: SD.Y.cap,
  extra: (p, n, region, side, out) => {
    // a short tippet over the shoulders in the owner's colour, as the army's nursing sisters wore (from the game
    // camera the Surgeon was a white cap on white shoulders, his colour only on the collar, cuffs and armband): from
    // the collar down over the shoulder caps, its hem a hand above the armband, a dark line of stitching along it
    if ((region === 'trunk' || region === 'arm') && p[1] > 0.452 && p[1] < SD.Y.collarLo + 0.001) {
      out.c = SD.COL.light; out.team = 1; out.shade = (0.9 + 0.1 * n[1]) * (p[1] < 0.457 ? 0.72 : 1); return;
    }
    // the armband round the left upper arm, the owner's colour with a white cross on its outer side
    if (region !== 'arm' || side < 0 || p[1] < 0.41 || p[1] > 0.44) return;
    out.c = SD.COL.light; out.team = 1; out.shade = 0.92 + 0.08 * n[1];
    const ax = p[0] - 0.078, az = p[2] + 0.005, a = Math.atan2(az, ax), u = a * 0.03, v = p[1] - 0.425;
    if (Math.abs(a) < 0.6 && ((Math.abs(u) < 0.0035 && Math.abs(v) < 0.011) || (Math.abs(v) < 0.0035 && Math.abs(u) < 0.011))) { out.c = SD.COL.white; out.team = 0; }
    if (Math.abs(v) > 0.013) out.shade *= 0.8;
  },
});
const FG = SD.figure(KIND, DR);
const P0 = SF.preset(FG);
const PS = P0.h / 0.7;                 // the rig's prop scale (PROPS are for a 0.70 figure)
const D = P0.dim, Hh = D.H;
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 0, idleFps: 6 });
export const meta = {
  variants: SD.variants(KIND),
  id: 'surgeon', name: 'Field Surgeon', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.30, height: 0.68,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    work: { dur: info('attack').dur, loop: true, fps: 20 },
    tend: { dur: info('tend').dur, loop: true, fps: 10 },
  },
};
const CLIP = Object.assign(IC.map, { work: 'attack', tend: 'tend' });

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE;
  const coat = M.cloth(0xc9c3b4, { rough: 0.9, bump: 1.1 }), TC = M.cloth({ team: 1, rough: 0.9, bump: 1.2 });
  const leather = M.hide({ color: 0x5a3a22, rough: 0.55 }), white = M.cloth(0xf2efe6, { rough: 0.85 }), red = m.red, brass = M.brass({ rough: 0.35 });
  // ---- the body and the coat
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'surgeon', paint: DR.paint, outline: !!options.outline });
  if (!options.outline) SD.faces(K, FG, lod, KIND, DR.spec.cap);
  const F = SF.context(K, FG, KIND);
  // the long coat's skirt, on the rig's skirt bones (a long coat cannot be the skin: it hangs between the legs)
  BODY.skirt(F, { mat: coat, len: 0.2, flare: 0.04 });
  K.bone('bulb', { parent: 'prop_R' });
  // the tippet made a short cape (26 Dec, when the ring under units went: painted on the shoulders it was a thin band
  // the game camera barely saw): the nursing sisters' pelerine in the owner's colour, lined with the coat's linen,
  // over the shoulders to the upper arm and open at the front, so from above the medic is a white cap in a ring of
  // his colour over a white coat. (court_hunt.js's cape, its hem cut straight; it rides the chest)
  hunterCape(F, { len: 0.16, span: 160, off: 0.022, drop: 0.012, spread: 0.18, rag: 0, curve: 0.35, cols: 11, folds: 3, foldAmp: 0.006,
    zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: TC }], lining: lod < 2 ? coat : undefined, seed: 4, label: 'tippet' });

  // ---- the cap: low, round, soft white linen, a little fuller at the crown, a red cross on the front (TC band at LOD 0/1)
  const R = SD.headRing(FG), hh = 0.11;
  const cy = R.y - 0.003, crown = R.top + 0.012, cz = R.cz, rx = R.rx * 1.07, rz = R.rz * 1.07;
  const seg = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const prof = (lod === 0 ? [[1.0, 0], [1.03, 0.35], [1.06, 0.7], [0.9, 0.95], [0, 1]] : lod === 1 ? [[1.0, 0], [1.05, 0.65], [0, 1]] : [[1.0, 0], [1.02, 0.9], [0, 1]]).map(([r, t]) => [r, cy + t * (crown - cy)]);
  const cap = { bone: 'head', space: 'model', label: 'cap' };
  K.mesh(K.lathe(prof, seg), white, { ...cap, pos: [0, 0, cz], scale: [rx, 1, rz] });
  if (lod < 2) K.mesh(K.cyl(1, 1, 0.12 * hh, seg, true), TC, { ...cap, pos: [0, cy + 0.07 * hh, cz], scale: [rx * 1.02, 1, rz * 1.02] });
  // the cross on the front of the crown
  const fz = cz + rz * 1.04, fy = cy + 0.32 * hh;
  // (not at LOD 2, where it is under a pixel: its triangles went to the tippet)
  if (lod < 2) {
    K.mesh(K.box(0.05 * hh, 0.16 * hh, 0.02 * hh, 0), red, { ...cap, pos: [0, fy, fz], rot: [-0.12, 0, 0] });
    K.mesh(K.box(0.16 * hh, 0.05 * hh, 0.02 * hh, 0), red, { ...cap, pos: [0, fy, fz], rot: [-0.12, 0, 0] });
  }
  // spectacles: two wire rims before the eyes (LOD 0)
  if (L0) {
    const e = SD.eyeAt(FG), ez = e[2] + 0.006;
    for (const s of [1, -1]) K.mesh(K.torus(0.0068, 0.0009, 3, 8), brass, { bone: 'head', space: 'model', pos: [s * e[0], e[1], ez], label: 'spectacles' });
    K.mesh(K.box(e[0] * 0.9, 0.0011, 0.0011, 0), brass, { bone: 'head', space: 'model', pos: [0, e[1] + 0.002, ez + 0.001], label: 'spectacles' });
  }

  // (the armband is painted: skin_dress extra, above)

  // ---- the satchel at the right hip (PROPS.satchel on the pack bone) with a red cross on its flap; the strap from it
  // across the chest to the left shoulder and down the back
  const sb = [0.1 * PS, 0.08 * PS, 0.05 * PS], sp = [-0.08 * PS, -0.12 * PS, 0.04 * PS];
  K.mesh(K.box(sb[0] * 0.5, sb[1], sb[0], L0 ? 0.006 : 0), leather, { bone: 'pack', pos: sp, rot: [0, 0, 0], label: 'satchel' });
  if (lod < 2) K.mesh(K.box(sb[0] * 0.52, sb[1] * 0.55, sb[0] * 1.02, 0), M.hide({ color: 0x3e2716, rough: 0.5 }), { bone: 'pack', pos: [sp[0], sp[1] + sb[1] * 0.25, sp[2]], label: 'satchel' });
  if (L0) {
    K.mesh(K.box(0.004, 0.034, 0.012, 0), white, { bone: 'pack', pos: [sp[0] - sb[0] * 0.26, sp[1], sp[2]], label: 'satchel' });
    K.mesh(K.box(0.004, 0.012, 0.034, 0), white, { bone: 'pack', pos: [sp[0] - sb[0] * 0.26, sp[1], sp[2]], label: 'satchel' });
  }
  if (lod < 2) {
    const sat = [F.J.pack[0] + sp[0], F.J.pack[1] + sp[1] + sb[1] * 0.5, F.J.pack[2] + sp[2]];
    const ring = (y, a, l) => { const r = F.ring('torso', y), s = Math.sin(a), c = Math.cos(a); return [s * (r.rx + l), y, r.c[2] + c * ((c >= 0 ? r.rf : r.rb) + l)]; };
    const lift = 0.02 * Hh;
    const pts = [sat, ring(D.spineY, -0.9, lift), ring(D.chestY, 0.1, lift), ring(D.chestY + 0.06 * Hh, 0.65, lift),
      [0.07 * Hh * F.g, D.shY + 0.035 * Hh, -0.01 * Hh], ring(D.chestY + 0.04 * Hh, PI - 0.6, lift), ring(D.chestY - 0.03 * Hh, PI + 0.1, lift), ring(D.spineY, PI + 0.9, lift), sat];
    K.skin(K.tube(pts, 0.008 * Hh, { seg: L0 ? 24 : 10, radial: 3 }), leather, F.weights.torso, { label: 'strap' });
  }

  // ---- the injector on prop_R: grip at the origin, the barrel forward along +z to the needle at 0.09 (PS)
  const ix = (o) => Object.assign({ bone: 'prop_R', label: 'injector' }, o);
  K.mesh(K.box(0.014 * PS, 0.04 * PS, 0.018 * PS, 0), m.walnut, ix({ pos: [0, -0.012 * PS, -0.004 * PS], rot: [0.3, 0, 0] }));
  K.mesh(K.cyl(0.011 * PS, 0.011 * PS, 0.07 * PS, L0 ? 8 : 5), brass, ix({ pos: [0, 0.012 * PS, 0.03 * PS], rot: [PI / 2, 0, 0] }));
  K.mesh(K.cyl(0.0025 * PS, 0.001 * PS, 0.03 * PS, L0 ? 5 : 3), m.steel, ix({ pos: [0, 0.012 * PS, 0.08 * PS], rot: [PI / 2, 0, 0] }));
  // the vial on top, in its cage: green-lit
  const vial = M.glow(0x7cf2a0, 0.9, { night: 2 });
  K.mesh(K.cyl(0.009 * PS, 0.009 * PS, 0.045 * PS, L0 ? 8 : 5, lod > 0), vial, ix({ pos: [0, 0.03 * PS, 0.032 * PS], rot: [PI / 2, 0, 0], label: 'vial' }));
  if (L0) for (const e of [-1, 1]) K.mesh(K.cyl(0.011 * PS, 0.011 * PS, 0.006 * PS, 8), brass, ix({ pos: [0, 0.03 * PS, (0.032 + e * 0.024) * PS], rot: [PI / 2, 0, 0] }));
  // the bulb behind the barrel (its own bone: squeezed on the pump)
  if (lod < 2) K.mesh(K.ball(0.014 * PS, L0 ? 8 : 5, L0 ? 6 : 4), m.rubber, { bone: 'bulb', pos: [0, 0.014 * PS, -0.03 * PS], scale: [1, 1, 1.3], label: 'injector' });
  K.emit('motes', { bone: 'prop_R', pos: [0, 0.012 * PS, 0.095 * PS], rate: { attack: 6, heal: 6, tend: 4 }, size: [0.015, 0.03], life: 0.6, color: 0x9dffb0 });
  K.light({ bone: 'prop_R', pos: [0, 0.03 * PS, 0.032 * PS], color: 0x7cf2a0, size: 0.18, day: 0.05, night: 0.45 });
  K.socket('heal', { bone: 'prop_R', pos: [0, 0.012 * PS, 0.095 * PS] });
  return { data: {} };
}

export function pose(P, clip, phase) {
  const rc = CLIP[clip] || 'idle:0', out = H.pose(rc, phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  SD.skirtSwing(P, H, rc, phase, P0);
  // the bulb squeezed flat on the rig's pump (events().bulb, 0..1)
  const b = P.B.bulb;
  if (b) { const k = H.events(rc, phase, P0).bulb || 0; b.scale.set(1 + 0.25 * k, 1 - 0.45 * k, 1); }
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the weapon drawn larger: its bone scaled about the
  // right hand's grip, a quarter larger all round (one hand holds it, at the scaling's centre)
  if (P.B.prop_R) P.B.prop_R.scale.set(1.25, 1.25, 1.25);
}
