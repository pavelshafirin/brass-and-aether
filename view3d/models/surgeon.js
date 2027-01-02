// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Field Surgeon of the Brass Concord (view3d/roster/concord.md, "Field Surgeon", G.5 [FIG-T], G.7's period rule):
// heals infantry, 8 a second, with the aether injector. Not a fighter: no gun. A nursing sister of the field hospitals
// (27 Dec, the owner: "make the surgeon female"). Read from the game camera: one dress in the owner's colour from the
// shoulders to mid-calf with a white apron over its front, a full white cap with a red cross, the red cross again on
// the apron's bib, a white Red Cross brassard, the brown satchel at the right hip on a strap across the chest, and in
// the right hand the brass injector with its green-lit vial. (30 Dec, the owner: "surgeon shoulder wrap around is
// confusing, I want the model to read as more coherent, the skirt also looks disconnected": the tippet went, and the
// skirt now starts at the waist as the bodice's own surface and follows the hips before it widens.)
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, human_body_f, dressed by
// skin_dress.js), the soldier preset with narrower shoulders, a narrower waist and fuller hips (the girths below), a
// slightly smaller head. Painted on it: her face (skin_dress.js FACES.lady: the hair drawn back from a centre parting
// and pinned up under the cap), the bodice in the owner's colour with a white collar and cuffs, the apron's bib with
// its cross, its straps over the shoulders crossed on the back and its waistband, the brassard, dark stockings and
// tall laced boots. Added here: the skirt and the apron's skirt (sheets from the waistband on the rig's skirt bones,
// since a long skirt hangs between the legs), the cap fitted to the head (skin_dress.js headRing)
// with the knot of hair under its back, small round spectacles at the eyes (LOD 0), the satchel (on the rig's
// `pack` bone where PROPS.satchel puts it) with its strap, and the injector on `prop_R` (PROPS.injector: grip at the
// origin, nozzle at 0.09 along +z): a pistol grip, a brass barrel and needle, the vial in a cage on top (a 'motes'
// emitter and a small light), the rubber bulb behind on a bone of its own (`bulb`) that the thumb squeezes on the rig's
// events().bulb.
//
// Clips: idle (variant 0: hands behind the back, a vial changed from the satchel), walk (the run at the pace rule),
// work = heal (1 s: the injector held out at the patient, the bulb pumped twice; the engine plays 'work' while the
// simulation marks her working, snapshot bit 64, as she heals: a heal is no shot), tend (kneeling over a patient,
// 2 s), death (the crumple).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import * as FACE from '../parts/face.js';
import * as BODY from '../parts/body.js';
import { mats } from '../parts/concord.js';

const PI = Math.PI;
const KIND = 'surgeon';
// Her head (30 Dec, the owner: "the face looks a bit too round and undetailed", then "the archer and surgeon don't look
// good ... try to make a more believable design"): a designed head (view3d/parts/face.js), a woman of forty who has
// not slept: a longer straight nose, a firmer jaw and chin than the Archer's, heavy upper lids and the shadow under
// the eyes, the fold from the nose's wing, thin lips barely redder than the skin, level brows; brown hair parted in
// the middle and drawn down over the temples to the knot under the cap.
const HEAD = FACE.make({ id: KIND, skin: [214, 166, 140], eyes: [92, 84, 66], hair: { col: [70, 46, 32], style: 'pinned' }, brow: [58, 40, 30], browK: 1.1,
  lip: [164, 98, 92], lipTint: 0.5, blush: 0.12, tired: 1, hood: 0.0005, fold: 0.0004, trough: 0.0006, lidU: 0.0019, tilt: 0.0001,
  arch: 0.0007, browY: 0.5777, browRidge: 0.0007, jaw: 0.07, chinW: 0.0122, hollow: 0.0007, cheek: 0.0012,
  upper: 0.0009, lower: 0.0012, lipU: 0.0021, lipL: 0.0028, turn: -0.0005, mouthW: 0.0098, meshCols: 0.74, meshTop: 1 });
// the one skin in the Field Surgeon's dress (view3d/parts/skin_dress.js): the bodice in the owner's colour, white collar
// and cuffs, dark stockings and tall boots, no belt; the apron's bib, straps and waistband and the brassard painted
// (extra, below); the skirts, the cap, the knot of hair, spectacles, satchel and its strap and the injector are add-ons below
// ([fig11] 31 Dec, the owner: "surgeon neck seems too long": the neck rebuilt under her designed head is a little
// slimmer than the base's, and a slim neck over a low collar read long; her collar now stands as a uniform's does, a
// little higher at the throat and higher still at the nape)
const WAIST = 0.345, BIB = [0.47, 0.034];          // the apron's waistband (its tie) and its bib's top and half width
const DR = SD.dress({
  head: HEAD, face: 'lady', coat: { col: 'team', collar: [232, 228, 216], cuffs: [232, 228, 216], hem: 0.3, buttons: 0, straps: false, collarHi: 0.5248, collarBack: 0.005 },
  trousers: [42, 40, 48], legs: { kind: 'boots', top: 0.16 }, boots: [36, 28, 24], belt: null, cap: SD.Y.cap,
  extra: (p, n, region, side, out) => {
    const [x, y, z] = p, ax = Math.abs(x), W = SD.COL.white, lit = 0.9 + 0.1 * n[1] + 0.04 * n[2];
    if (region === 'trunk') {
      // the apron's bib on the chest, a red cross on it, and its straps over the shoulders crossing on the back; the
      // waistband round the waist where the skirt and its apron hang from (30 Dec, the owner: the tippet was confusing,
      // the skirt disconnected: one dress of the owner's colour, one white apron over it)
      const bw = BIB[1] + (BIB[0] - y) * 0.06;
      if (z > 0 && y > WAIST && y < BIB[0] && ax < bw) {
        out.c = W; out.team = 0; out.shade = lit * (ax > bw - 0.003 ? 0.85 : 1);
        const cy = 0.425;
        if ((Math.abs(x) < 0.0045 && Math.abs(y - cy) < 0.014) || (Math.abs(y - cy) < 0.0045 && Math.abs(x) < 0.014)) { out.c = [176, 34, 30]; out.shade = lit; }
        return;
      }
      if (z > 0 && y > WAIST && y < BIB[0] && ax < bw + 0.004) { out.shade *= 0.75; return; }
      const strap = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy); return t > -0.05 && t < 1.05 ? Math.abs((x - x0) * dy - (y - y0) * dx) / Math.hypot(dx, dy) : 1; };
      const sx = Math.sign(x) || 1;
      const dS = z > 0 ? strap(sx * (BIB[1] - 0.004), BIB[0] - 0.002, sx * 0.05, 0.52) : strap(sx * 0.05, 0.52, -sx * 0.04, WAIST);
      if (dS < 0.0055) { out.c = W; out.team = 0; out.shade = lit; return; }
      if (dS < 0.0075) out.shade *= 0.8;
      if (Math.abs(y - WAIST) < 0.007) { out.c = W; out.team = 0; out.shade = lit * (Math.abs(y - WAIST) > 0.005 ? 0.8 : 1); return; }
    }
    // the Red Cross brassard round the left upper arm: white with the red cross on its outer side
    if (region !== 'arm' || side < 0 || y < 0.41 || y > 0.44) return;
    out.c = W; out.team = 0; out.shade = 0.92 + 0.08 * n[1];
    const bx = x - 0.078, bz = z + 0.005, a = Math.atan2(bz, bx), u = a * 0.03, v = y - 0.425;
    if (Math.abs(a) < 0.6 && ((Math.abs(u) < 0.0035 && Math.abs(v) < 0.011) || (Math.abs(v) < 0.0035 && Math.abs(u) < 0.011))) out.c = [176, 34, 30];
    if (Math.abs(v) > 0.013) out.shade *= 0.8;
  },
});
// her figure: the female base; shoulders narrower than the men's heroic 1.08, the waist (spine) and chest slighter, the
// hips and thighs fuller, the arms finer, a little shorter
const H0 = SF.presetOf(KIND);
const FG = SD.figure(KIND, DR, { build: 'f', preset: { h: H0.h * 1.02, shoulder: 0.95, leg: H0.leg * 0.97 },
  girth: { spine: 1.02, chest: 1.08, pelvis: 1.34, neck: 1.0, uarm_L: 1.2, uarm_R: 1.2, farm_L: 1.16, farm_R: 1.16, thigh_L: 1.3, thigh_R: 1.3, shin_L: 1.22, shin_R: 1.22 } });
const P0 = SF.preset(FG);
// (for the tools that look at her face without a browser)
export const _figure = { FG, DR };
const PS = P0.h / 0.7;                 // the rig's prop scale (PROPS are for a 0.70 figure)
const D = P0.dim, Hh = D.H;
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 0, idleFps: 6 });
export const meta = {
  // (her own face only: the shared variants are men's faces)
  variants: [],
  // (class: the fine infantry's budget at LOD 0, the level drawn only when the camera is close: her designed head
  //  (30 Dec, the owner allows "a bit longer loading ... if it helps ... deliver more detail") took her past the
  //  infantry's 4000 there; she is kept under 4600. The levels the game camera draws are the infantry's either way)
  id: 'surgeon', name: 'Field Surgeon', kind: 'unit', faction: 'concord', class: 'infantry-fine',
  radius: 0.30, height: 0.68,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    work: { dur: info('attack').dur, loop: true, fps: 20 },
    tend: { dur: info('tend').dur, loop: true, fps: 10 },
  },
};
const CLIP = Object.assign(IC.map, { work: 'attack', tend: 'tend' });

// The skin's section at a height: the widest extent of the trunk and the legs there (the arms left out), at rest
function section(y) {
  const m = FG.lods[0]; let x1 = 0, z0 = 1, z1 = -1;
  for (let t = 0; t < m.isl.length; t++) {
    if (m.isl[t].startsWith('arm') || m.isl[t] === 'head' || m.isl[t] === 'face') continue;
    for (let k = 0; k < 3; k++) {
      const i = m.index[t * 3 + k]; if (Math.abs(m.position[i * 3 + 1] - y) > 0.006) continue;
      x1 = Math.max(x1, Math.abs(m.position[i * 3])); z0 = Math.min(z0, m.position[i * 3 + 2]); z1 = Math.max(z1, m.position[i * 3 + 2]);
    }
  }
  return { rx: x1, cz: (z0 + z1) / 2, rf: (z1 - z0) / 2, rb: (z1 - z0) / 2 };
}
const HEM = 0.135;                     // the skirt's hem, mid-calf
// the skirt (all round) and the apron (the front, from side seam to side seam, a little shorter) as sheets of rings
// from the waist down; skinned to the trunk at the waist and to the skirt bones below the hips
function skirt(K, F, lod, mat, apronMat) {
  const THREE = K.THREE, d = F.d, Hh = F.H;
  const ts = lod === 0 ? [0, 0.1, 0.22, 0.4, 0.6, 0.8, 1] : [0, 0.3, 1];
  const nA = lod === 0 ? 20 : lod === 1 ? 10 : 7;
  const top = section(WAIST), hip = section(0.31);
  const ring = (t, a0, a1, n, out, closed) => {
    const y = WAIST + (HEM - WAIST) * t, k = Math.min(1, Math.max(0, (WAIST - y) / (WAIST - 0.31))), ks = k * k * (3 - 2 * k);
    // fitted down to the hips, then the bell: wider at the sides and back than at the front, as a skirt over a petticoat
    const bell = Math.max(0, (0.31 - y) / (0.31 - HEM)), b = Math.pow(bell, 1.3);
    const rx = lerp(top.rx, hip.rx, ks) + 0.003 + out + 0.036 * b, rf = lerp(top.rf, hip.rf, ks) + 0.004 + 0.012 * ks + out + 0.014 * Math.sqrt(bell) + 0.022 * b, rb = lerp(top.rb, hip.rb, ks) + 0.004 + out + 0.036 * b;
    const cz = lerp(top.cz, hip.cz, ks) - 0.008 * b, pts = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / (closed ? n : n - 1), sn = Math.sin(a), co = Math.cos(a);
      // a few soft folds round the bell, deeper toward the hem
      const f = 1 + 0.03 * b * Math.sin(a * 7 + 0.6);
      pts.push([sn * rx * f, y, cz + co * (co >= 0 ? rf : rb) * f]);
    }
    return pts;
  };
  const w = (i, x, y, z) => {
    const base = F.weights.torso(i, x, y, z), k = sm((d.hipY + 0.025 * Hh - y) / (0.08 * Hh));
    if (k <= 0) return base;
    const a = Math.atan2(x, z - top.cz), c = Math.cos(a), sn = Math.sin(a);
    const sk = { skirt_F: Math.max(0, c) ** 2, skirt_B: Math.max(0, -c) ** 2, skirt_L: Math.max(0, sn) ** 2, skirt_R: Math.max(0, -sn) ** 2 };
    const o = {}; for (const n in base) o[n] = base[n] * (1 - 0.85 * k);
    for (const n in sk) if (sk[n] > 0.01) o[n] = (o[n] || 0) + sk[n] * 0.85 * k;
    const l = Object.entries(o).sort((p, q) => q[1] - p[1]).slice(0, 4), tot = l.reduce((s2, e) => s2 + e[1], 0);
    return Object.fromEntries(l.map(([n, v]) => [n, v / tot]));
  };
  K.skin(BODY.sheet(THREE, ts.map((t) => ring(t, 0, 2 * PI, nA, 0, true))), mat, w, { label: 'skirt' });
  if (lod < 2) {
    const tA = ts.map((t) => t * 0.9), nB = lod === 0 ? 11 : 5;
    // (inward: true: sheet() turns an open strip by its own centre, which for an arc in front of the body would face
    // it inward; this turns it outward, the side the kit draws)
    K.skin(BODY.sheet(THREE, tA.map((t) => ring(t, -1.15, 1.15, nB, 0.0035, false)), { open: true, inward: true }), apronMat, w, { label: 'apron' });
  }
  // the waistband: the apron's tie, a narrow white band laid over the seam where bodice, skirt and apron meet
  // (not at LOD 2: there the skirt's top and the painted band are one line)
  if (lod === 2) return;
  const bw = 0.006, nW = lod === 0 ? 18 : 8, bandRing = (y, o) => { const r = section(WAIST); return Array.from({ length: nW }, (_, i) => { const a = i / nW * 2 * PI; return [Math.sin(a) * (r.rx + o), y, r.cz + Math.cos(a) * (r.rf + o)]; }); };
  K.skin(BODY.sheet(THREE, [bandRing(WAIST + bw, 0.0015), bandRing(WAIST, 0.0075), bandRing(WAIST - bw, 0.003)]), apronMat, w, { label: 'waistband' });
}
const lerp = (a, b, k) => a + (b - a) * k, sm = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE;
  T3 = THREE;
  const coat = M.cloth(0xc9c3b4, { rough: 0.9, bump: 1.1 }), TC = M.cloth({ team: 1, rough: 0.9, bump: 1.2 });
  const leather = M.hide({ color: 0x5a3a22, rough: 0.55 }), white = M.cloth(0xf2efe6, { rough: 0.85 }), red = m.red, brass = M.brass({ rough: 0.35 });
  // ---- the body and the coat
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'surgeon', paint: DR.paint, outline: !!options.outline });
  const F = SF.context(K, FG, KIND);
  // the dress's skirt and the apron over its front, on the rig's skirt bones (a long skirt cannot be the skin: it hangs
  // between the legs); both start AT the waistband as the bodice's own surface, follow the hips and only then widen
  // gently to mid-calf, so the bodice, waist and skirt are one silhouette from shoulder to hem
  skirt(K, F, lod, M.custom({ ...TC, side: 'double' }), M.custom({ ...white, side: 'double' }));
  K.bone('bulb', { parent: 'prop_R' });

  // ---- the cap: the nursing sisters' soft white linen cap: a fitted band sitting ON her hair a little back from the
  // hairline (the hair's edge shows under it all round), set level with a slight tilt to the back, and a full gathered
  // crown wider than the band; a ribbon of the owner's colour round the band, a red cross on the front of the crown,
  // lying on the cloth; her hair in a knot under its back
  // (30 Dec: once her hair had a mass of its own the old cap sat small and perched on the back of the head, with its
  //  cross standing clear above it; 31 Dec: its crown a little lower, a soft cap and not a chef's)
  const hsc = (SD.headRing(FG, 0.6).y - SD.headRing(FG, 0.56).y) / 0.04;          // model units per base unit on the head
  const R = SD.headRing(FG, 0.5975), tilt = -0.17;
  const cy = R.y, cz = R.cz - 0.002 * hsc, rx = R.rx, rz = R.rz, capTop = Math.max(0.025 * hsc, R.top - cy + 0.0036 * hsc);
  const seg = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  // the profile: [radius (the head's ring 1), height above the band's foot]
  const PF = lod === 0 ? [[1.035, -0.004], [1.06, 0.002], [1.065, 0.008], [1.2, 0.0125], [1.27, 0.019], [1.2, 0.0255], [0.8, 0.0295], [0, 0.0305]] : lod === 1 ? [[1.04, -0.004], [1.065, 0.008], [1.26, 0.018], [0.8, 0.0295], [0, 0.0305]] : [[1.05, -0.004], [1.24, 0.017], [0, 0.0305]];
  const kY = capTop / (0.0305 * hsc), prof = PF.map(([r, y]) => [r, y * hsc * (y > 0.008 ? kY : 1)]);
  const cap = { bone: 'head', space: 'model', label: 'cap' }, capAt = (y, z) => [0, cy + y * Math.cos(tilt) - z * Math.sin(tilt), cz + z * Math.cos(tilt) + y * Math.sin(tilt)];
  K.mesh(K.lathe(prof, seg), white, { ...cap, pos: [0, cy, cz], rot: [tilt, 0, 0], scale: [rx, 1, rz] });
  if (lod < 2) K.mesh(K.cyl(1, 1, 0.0045 * hsc, seg, true), TC, { ...cap, pos: capAt(0.0045 * hsc, 0), rot: [tilt, 0, 0], scale: [rx * 1.075, 1, rz * 1.075] });
  // her hair pinned up in a knot at the back of the head, under the cap's rim
  if (lod < 2) {
    const RB = SD.headRing(FG, 0.57);
    K.mesh(K.ball(0.017, lod === 0 ? 8 : 6, lod === 0 ? 6 : 4), M.hide({ color: 0x3b261a, rough: 0.7 }), { ...cap, pos: [0, RB.y + 0.004, RB.cz - RB.rz * 1.04], scale: [1.15, 0.95, 0.85] });
  }
  // the cross on the front of the crown, lying on the cloth where the crown is fullest
  // (not at LOD 2, where it is under a pixel)
  if (lod < 2) {
    const yc = 0.0178 * hsc * kY, rc = 1.272, lean = tilt - 0.03, at = capAt(yc, rz * rc + 0.0006 * hsc), a = 0.0092 * hsc, t = 0.0031 * hsc, d = 0.0014 * hsc;
    K.mesh(K.box(t, a, d, 0), red, { ...cap, pos: at, rot: [lean, 0, 0] });
    K.mesh(K.box(a, t, d, 0), red, { ...cap, pos: at, rot: [lean, 0, 0] });
  }
  // spectacles: two wire rims before the eyes (LOD 0)
  if (L0) {
    const e = SD.eyeAt(FG), ez = e[2] + 0.006;
    for (const s of [1, -1]) K.mesh(K.torus(0.0068, 0.0006, 3, 12), brass, { bone: 'head', space: 'model', pos: [s * e[0], e[1], ez], label: 'spectacles' });
    K.mesh(K.box(e[0] * 0.9, 0.0008, 0.0008, 0), brass, { bone: 'head', space: 'model', pos: [0, e[1] + 0.002, ez + 0.001], label: 'spectacles' });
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
    K.skin(K.tube(pts, 0.008 * Hh, { seg: L0 ? 18 : 10, radial: 3 }), leather, F.weights.torso, { label: 'strap' });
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
  if (lod < 2) K.mesh(K.ball(0.014 * PS, L0 ? 6 : 5, L0 ? 5 : 4), m.rubber, { bone: 'bulb', pos: [0, 0.014 * PS, -0.03 * PS], scale: [1, 1, 1.3], label: 'injector' });
  K.emit('motes', { bone: 'prop_R', pos: [0, 0.012 * PS, 0.095 * PS], rate: { attack: 6, heal: 6, tend: 4 }, size: [0.015, 0.03], life: 0.6, color: 0x9dffb0 });
  K.light({ bone: 'prop_R', pos: [0, 0.03 * PS, 0.032 * PS], color: 0x7cf2a0, size: 0.18, day: 0.05, night: 0.45 });
  K.socket('heal', { bone: 'prop_R', pos: [0, 0.012 * PS, 0.095 * PS] });
  return { data: {} };
}

// The skirt's front panel kept ahead of the forward thigh: the rig hangs it from the thighs but drags it back in a run,
// and a long skirt's front then let the knee through. Where the panel leans less far forward than the thigh (plus a
// margin for the cloth's ease), it is turned forward about the hips' cross axis by the difference.
function frontClear(P) {
  const T = T3, B = P.B.skirt_F; if (!T || !B) return;
  const Wp = P.world('pelvis'), fwd = new T.Vector3().setFromMatrixColumn(Wp, 2).normalize(), side = new T.Vector3().setFromMatrixColumn(Wp, 0).normalize();
  const pos = (n) => new T.Vector3().setFromMatrixPosition(P.world(n));
  let f = -1;
  for (const S of ['L', 'R']) f = Math.max(f, pos('shin_' + S).sub(pos('thigh_' + S)).normalize().dot(fwd));
  const Ws = P.world('skirt_F'), down = new T.Vector3().setFromMatrixColumn(Ws, 1).normalize().negate(), g = down.dot(fwd);
  const need = Math.asin(Math.min(0.95, Math.max(-0.95, f))) + 0.16, have = Math.asin(Math.min(0.95, Math.max(-0.95, g)));
  if (have >= need) return;
  // turning about the hips' side axis by -d moves the panel's down axis toward the front
  const qw = new T.Quaternion().setFromRotationMatrix(Ws), ax = side.clone().applyQuaternion(qw.clone().invert());
  const q1 = new T.Quaternion().setFromAxisAngle(ax, -(need - have)), q2 = new T.Quaternion().setFromAxisAngle(ax, need - have);
  // (which sense is forward depends on the bone's frame: take the one that brings the panel forward)
  const test = (q) => down.clone().applyQuaternion(qw.clone().invert()).applyQuaternion(q).applyQuaternion(qw).dot(fwd);
  B.quaternion.multiply(test(q1) > test(q2) ? q1 : q2);
}
// [fig16] The hem kept above the ground: kneeling on both knees to tend, she sits low and the panels hanging from her
// hips reached below the ground. A panel whose hem (at the standing hem's distance from its root) would go under is
// turned up about the axis across its fall until the hem just clears the ground, as a skirt spreads where it meets it.
function hemFloor(P) {
  const T = T3; if (!T) return;
  const py = new T.Vector3().setFromMatrixPosition(P.world('pelvis')).y, rest = P0.dim.hipY * 0.985;
  for (const n of ['skirt_F', 'skirt_B', 'skirt_L', 'skirt_R']) {
    const B = P.B[n]; if (!B) continue;
    const W = P.world(n), o = new T.Vector3().setFromMatrixPosition(W), down = new T.Vector3().setFromMatrixColumn(W, 1).normalize().negate();
    const len = Math.max(0.05, o.y - py + rest - HEM), want = (0.006 - o.y) / len;
    if (o.y + down.y * len >= 0.006 || want <= -0.999) continue;
    // the turn that brings the down axis's height from down.y to want, about the horizontal axis across its fall
    const flat = new T.Vector3(down.x, 0, down.z); if (flat.lengthSq() < 1e-8) flat.set(0, 0, 1); flat.normalize();
    const ax = new T.Vector3(0, 1, 0).cross(flat).normalize(), d = Math.acos(Math.max(-1, Math.min(1, -down.y))) - Math.acos(Math.max(-1, Math.min(1, -want)));
    const qw = new T.Quaternion().setFromRotationMatrix(W), axL = ax.clone().applyQuaternion(qw.clone().invert());
    const q1 = new T.Quaternion().setFromAxisAngle(axL, d), q2 = new T.Quaternion().setFromAxisAngle(axL, -d);
    const lift = (q) => down.clone().applyQuaternion(qw.clone().invert()).applyQuaternion(q).applyQuaternion(qw).y;
    B.quaternion.multiply(lift(q1) > lift(q2) ? q1 : q2);
  }
}
let T3 = null;

export function pose(P, clip, phase) {
  const rc = CLIP[clip] || 'idle:0', out = H.pose(rc, phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  // (the front panel kept close to the thighs: with the usual lag the leg swinging forward came through the apron)
  SD.skirtSwing(P, H, rc, phase, P0, { lag: 0.03, gain: 1.45 });
  frontClear(P); hemFloor(P);
  // the bulb squeezed flat on the rig's pump (events().bulb, 0..1)
  const b = P.B.bulb;
  if (b) { const k = H.events(rc, phase, P0).bulb || 0; b.scale.set(1 + 0.25 * k, 1 - 0.45 * k, 1); }
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the weapon drawn larger: its bone scaled about the
  // right hand's grip, a quarter larger all round (one hand holds it, at the scaling's centre)
  if (P.B.prop_R) P.B.prop_R.scale.set(1.25, 1.25, 1.25);
}
