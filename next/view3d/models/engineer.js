// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Engineer of the Brass Concord (view3d/roster/concord.md, "Engineer", G.5 [FIG-T], G.7's period rule): the
// worker, who mines coal and aether, builds and repairs, and fights with his wrench. A workman of the 1880s, not a
// soldier: no gun, no kepi. Read from the game camera: stocky and a little stooped, team-colour bib overalls over a
// brown shirt with the sleeves rolled to the elbow (bare forearms), a low brown leather cap with brass goggles pushed
// up on it and a lamp at its front, a big brass-headed wrench in the right hand, and the work or the load: the pick
// swung at a seam, the sack of coal over the shoulder, the glowing canister under the pump's cock.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the human_body base, dressed by skin_dress.js),
// the engineer preset, broad in the back. Painted on it: a bearded face, the brown shirt with the sleeves rolled to the
// elbow (bare forearms), the team-colour bib overalls (waistband, bib, back panel, braces), black work boots. Added
// here: the low leather cap fitted to the head (skin_dress.js headRing) with the goggles and lamp; the tool belt (three
// pouches, a hammer and a coil of wire at LOD 0) with the pick hanging at the left hip; the tools and loads, each on a
// bone of its own shown only in the clips that use it (humanoid.js events().show): the wrench (concord_arms.js) on
// `tool_wrench` under prop_R, the pick (concord_arms.js) on `tool_pick` under gun, the welding torch on `tool_torch`
// under prop_R, the coal sack on `load_coal` under gun, the aether canister on `load_aether` under prop_L.
//
// Clips (the roster's names; the rig's in CLIP): idle (variant 0), walk (the run at the pace rule), attack (the
// overhead wrench blow, landing at phase 0), death (the crumple onto his side), and the work: work_coal (pick, 1.2 s),
// work_build (hammering with the wrench's poll, 0.6 s), work_repair (three pulls on a nut and a pause, 1.6 s),
// work_aether (the cock turned, the canister filled, 2 s), weld (kneeling with the torch, 3 s); work (= work_build,
// for when the actors cannot tell the job); carry (the run with the sack over the shoulder). Variant 'aether': a
// canister in a back frame (the load carried back from the pump).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import { pick, mats } from '../parts/concord.js';

const PI = Math.PI;
const KIND = 'engineer';
// the one skin in the Engineer's dress (view3d/parts/skin_dress.js): bib overalls in the owner's colour (painted: the
// legs and seat, the bib in front, the back panel and the braces) over a brown shirt with the sleeves rolled to the
// elbow, black work boots, a short beard; the cap with its goggles and lamp, the tool belt and the tools are add-ons
const SH = [107, 74, 46];
const DR = SD.dress({
  face: 'beard', coat: { col: SH, collar: null, hem: SD.Y.belt - 0.002, buttons: 0, straps: false, rolled: true, shirt: SH },
  trousers: 'team', legs: { kind: 'boots', top: 0.09 }, belt: null, cap: SD.Y.cap + 0.002,
  extra: (p, n, region, side, out) => {
    if (region !== 'trunk' || p[1] < SD.Y.belt - 0.004 || p[1] > 0.5) return;
    const [x, y, z] = p, ax = Math.abs(x);
    // the bib in front (to the chest), the back panel, the braces over the shoulders between them, brass buttons
    const bib = z > 0 && y < 0.455 && ax < 0.052 - (y - SD.Y.belt) * 0.1, back = z < 0 && y < 0.44 && ax < 0.06;
    const brace = Math.abs(ax - 0.045 - (z < 0 ? -0.012 * (y - 0.44) / 0.06 : 0)) < 0.007 && y > (z > 0 ? 0.445 : 0.43);
    if (bib || back || brace) { out.c = SD.COL.light; out.team = 1; out.shade = 0.9 + 0.1 * n[1] + 0.04 * n[2]; out.h += 0.3; }
    else if (z > 0 && y < 0.46 && ax < 0.058 - (y - SD.Y.belt) * 0.1) out.shade *= 0.75;                // the bib's edge shadow
    if (bib && y > 0.445 && Math.abs(ax - 0.04) < 0.004) { out.c = SD.COL.brass; out.team = 0; }
  },
});
const FG = SD.figure(KIND, DR, { girth: { spine: 1.32, chest: 1.24, pelvis: 1.26, thigh_L: 1.46, thigh_R: 1.46 } });
const P0 = SF.preset(FG);
const PS = P0.h / 0.7;                 // the rig's prop scale (PROPS are for a 0.70 figure)
const D = P0.dim, Hh = D.H;
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 2, idleFps: 6, deaths: 2 });
export const meta = {
  id: 'engineer', name: 'Engineer', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.30, height: 0.66,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    carry: { dur: info('run_carry').dur, loop: true, frames: 14, dist: H.stride('carry', P0) },
    attack: { dur: info('attack').dur, loop: true, fps: 24, hit: info('attack').ev || 0 },   // (the wrench lands at the loop's start)
    work: { dur: info('work_build').dur, loop: true, fps: 24 },
    work_coal: { dur: info('work_coal').dur, loop: true, fps: 24 },
    work_build: { dur: info('work_build').dur, loop: true, fps: 24 },
    work_repair: { dur: info('work_repair').dur, loop: true, fps: 12 },
    work_aether: { dur: info('work_aether').dur, loop: true, fps: 6 },
    weld: { dur: info('weld').dur, loop: true, fps: 3 },
  },
  variants: ['aether', ...SD.variants(KIND)],
};
// the game's clip names to the rig's
const CLIP = { ...IC.map, carry: 'run_carry', attack: 'attack', work: 'work_build', work_coal: 'work_coal', work_build: 'work_build', work_repair: 'work_repair', work_aether: 'work_aether', weld: 'weld' };
// which tool bone shows what humanoid.js events().show names
const TOOL = { wrench: 'tool_wrench', pick: 'tool_pick', torch: 'tool_torch', sack: 'load_coal', canister: 'load_aether' };

// a point on a horizontal section of the trunk (F.ring) at angle a (0 the front, + toward the figure's left), lifted
const arcPt = (F, y, a, lift, n = 2.4) => {
  const r = F.ring('torso', y), s = Math.sin(a), c = Math.cos(a);
  return [Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (r.rx + lift), y, r.c[2] + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * ((c >= 0 ? r.rf : r.rb) + lift)];
};
const arcRows = (F, ys, a0, a1, n, lift) => ys.map(([y, l]) => Array.from({ length: n + 1 }, (_, k) => arcPt(F, y, a0 + (a1 - a0) * k / n, lift + (l || 0))));

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE, sc = new THREE.Matrix4().makeScale(PS, PS, PS);
  const TC = M.cloth({ team: 1, rough: 0.95, bump: 1.4 }), shirt = M.cloth(0x6b4a2e, { rough: 0.95, bump: 1.2 }), leather = M.hide({ color: 0x3e2a1c, rough: 0.55 });
  const brass = M.brass({ rough: 0.4 });
  // ---- the body, step by step: the overalls' seat must be laid before the shirt covers the trunk
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'engineer', paint: DR.paint, outline: !!options.outline });
  if (!options.outline) SD.faces(K, FG, lod, KIND, DR.spec.cap);
  const F = SF.context(K, FG, KIND);
  const belt = D.hipY + 0.03 * Hh;
  K.bone('tool_wrench', { parent: 'prop_R' });
  K.bone('tool_torch', { parent: 'prop_R' });
  K.bone('tool_pick', { parent: 'gun' });
  K.bone('load_coal', { parent: 'gun' });
  K.bone('load_aether', { parent: 'prop_L' });
  K.bone('pick_belt', { parent: 'pelvis' });

  // ---- the overalls above the seat: the waistband all round, the bib in front, the back panel, the braces
  // (the overalls are painted on the skin: skin_dress extra, above; the tool belt sits just off it)
  const off = 0.008 * Hh;

  const R = F.ring('torso', belt + 0.006 * Hh), bw = 0.03 * Hh, pb = (a, l = 0) => arcPt(F, belt + 0.006 * Hh, a, off + 0.006 * Hh + l);
  if (lod < 2) K.mesh(K.cyl(1, 1, bw, lod === 0 ? 12 : 8, true), leather, { bone: 'pelvis', pos: [0, belt + 0.006 * Hh - F.J.pelvis[1], R.c[2] - F.J.pelvis[2]], scale: [R.rx + off + 0.005 * Hh, 1, (R.rf + R.rb) / 2 + off + 0.005 * Hh], label: 'toolbelt' });
  else K.mesh(K.cyl(1, 1, bw, 6, true), leather, { bone: 'pelvis', pos: [0, belt + 0.006 * Hh - F.J.pelvis[1], R.c[2] - F.J.pelvis[2]], scale: [R.rx + off + 0.005 * Hh, 1, (R.rf + R.rb) / 2 + off + 0.005 * Hh], label: 'toolbelt' });
  if (lod < 2) {
    if (L0) K.mesh(K.box(0.026, 0.02, 0.008, 0), brass, { bone: 'pelvis', pos: V3(pb(0, 0.004), F.J.pelvis), label: 'toolbelt' });
    for (const a of [0.75, 1.35, -1.1]) {
      const p = pb(a, 0.01);
      K.mesh(K.box(0.034, 0.036, 0.02, 0), leather, { bone: 'pelvis', pos: [p[0] - F.J.pelvis[0], p[1] - 0.014 - F.J.pelvis[1], p[2] - F.J.pelvis[2]], rot: [0, a, 0], label: 'toolbelt' });
    }
  }
  if (L0) {
    // the hammer through a loop at the right hip, head up; the coil of copper wire on the right back
    const ph = pb(-1.55, 0.008);
    K.mesh(K.cyl(0.0045, 0.0045, 0.085, 6), m.oak, { bone: 'pelvis', pos: [ph[0] - F.J.pelvis[0], ph[1] - 0.02 - F.J.pelvis[1], ph[2] - F.J.pelvis[2]], label: 'toolbelt' });
    K.mesh(K.box(0.012, 0.014, 0.04, 0), m.dark, { bone: 'pelvis', pos: [ph[0] - F.J.pelvis[0], ph[1] + 0.028 - F.J.pelvis[1], ph[2] - F.J.pelvis[2]], label: 'toolbelt' });
    const pc = pb(-2.3, 0.012);
    K.mesh(K.torus(0.024, 0.006, 4, 8), m.copper, { bone: 'pelvis', pos: [pc[0] - F.J.pelvis[0], pc[1] - 0.012 - F.J.pelvis[1], pc[2] - F.J.pelvis[2]], rot: [0, -0.9, 0], label: 'toolbelt' });
  }
  // the pick hanging at the left hip, haft down along the thigh, head at the belt, when it is not in his hands
  // (pick_belt; plain boxes: the library's pick is 80 triangles)
  if (L0) {
    const pp = V3(pb(1.62, 0.02), F.J.pelvis), B = { bone: 'pick_belt', label: 'pick' };
    K.mesh(K.box(0.012 * PS, 0.2 * PS, 0.012 * PS, 0), m.oak, Object.assign({ pos: [pp[0], pp[1] - 0.09 * PS, pp[2]], rot: [0, 0, 0.12] }, B));
    K.mesh(K.box(0.014 * PS, 0.018 * PS, 0.1 * PS, 0), m.dark, Object.assign({ pos: [pp[0], pp[1] + 0.005, pp[2]], rot: [0.1, 0, 0] }, B));
  }

  // ---- the cap: low, round, brown leather, a short peak; brass goggles pushed up over the peak; the lamp
  // the cap cut to the head (the measures in the head bone's frame)
  const HR = SD.headRing(FG, SD.Y.cap + 0.002), hj = F.J.head, hh = 0.12;
  const cy = HR.y - 0.003 - hj[1], crown = HR.top + 0.01 - hj[1], cz = HR.cz - hj[2], rx = HR.rx * 1.07, rz = HR.rz * 1.07;
  const capSeg = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  const prof = (lod === 0 ? [[1.0, 0], [1.02, 0.25], [0.97, 0.55], [0.8, 0.82], [0.5, 0.97], [0, 1]] : lod === 1 ? [[1.0, 0], [0.98, 0.5], [0.6, 0.93], [0, 1]] : [[1.0, 0], [0.75, 0.85], [0, 1]]).map(([r, t]) => [r, cy + t * (crown - cy)]);
  if (lod < 2) K.mesh(K.lathe(prof.map(([r, y]) => [r, y]), capSeg), leather, { bone: 'head', pos: [0, 0, cz], scale: [rx, 1, rz], label: 'cap' });
  else K.mesh(K.cyl(0.85, 1, crown - cy, 5), leather, { bone: 'head', pos: [0, (cy + crown) / 2, cz], scale: [rx, 1, rz], label: 'cap' });
  // the peak: a flat half disc tipped down over the brow
  if (lod < 2) K.mesh(new THREE.CylinderGeometry(1, 1, 0.012 * hh, lod === 0 ? 10 : 6, 1, false, -PI / 2, PI), leather, { bone: 'head', pos: [0, cy + 0.02 * hh, cz + rz * 0.62], rot: [0.32, 0, 0], scale: [rx * 0.95, 1, 0.5 * hh], label: 'cap' });
  // (the cap's radius at a height, from its profile, so that the goggles and the lamp sit on the crown's slope)
  const rAt = (y) => { for (let i = 0; i + 1 < prof.length; i++) if (y <= prof[i + 1][1]) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1); } return 0; };
  if (lod < 2) {
    // the goggles: a strap round the crown (LOD 1: a brass band, nothing else), two brass rims with dark lenses over
    // the peak
    K.mesh(K.cyl(1, 1, 0.06 * hh, capSeg, true), L0 ? leather : brass, { bone: 'head', pos: [0, cy + 0.2 * hh, cz], scale: [rx * 1.04, 1, rz * 1.03], label: 'goggles' });
    if (L0) for (const s of [1, -1]) {
      const gy = cy + 0.42 * (crown - cy), gp = [s * 0.13 * hh, gy, cz + rz * rAt(gy) * 0.97 + 0.02 * hh];
      K.mesh(K.cyl(0.085 * hh, 0.085 * hh, 0.07 * hh, 8, true), brass, { bone: 'head', pos: gp, rot: [PI / 2 - 0.25, 0, 0], label: 'goggles' });
      K.mesh(K.cyl(0.066 * hh, 0.066 * hh, 0.05 * hh, 6), m.glassDark, { bone: 'head', pos: gp, rot: [PI / 2 - 0.25, 0, 0], label: 'goggles' });
    }
    // the lamp: a small brass drum on a clip above the goggles, its glass lit
    const ly = cy + 0.72 * (crown - cy), lp = [0, ly, cz + rz * rAt(ly) + 0.03 * hh];
    K.mesh(K.cyl(0.06 * hh, 0.07 * hh, 0.11 * hh, L0 ? 6 : 5), brass, { bone: 'head', pos: lp, rot: [PI / 2 - 0.2, 0, 0], label: 'lamp' });
    if (L0) K.mesh(K.cyl(0.05 * hh, 0.05 * hh, 0.02 * hh, 8), M.lamp(K.PAL.lamp, 0.3, 3), { bone: 'head', pos: [lp[0], lp[1] + 0.012 * hh, lp[2] + 0.055 * hh], rot: [PI / 2 - 0.2, 0, 0], label: 'lamp' });
  }
  K.light({ bone: 'head', pos: [0, cy + 0.74 * (crown - cy), cz + rz * rAt(cy + 0.74 * (crown - cy)) + 0.09 * hh], color: K.PAL.lamp, size: 0.18, day: 0.03, night: 0.55 });

  // ---- the tools and loads
  // the wrench: the shape of the library's (concord_arms.js wrench: iron handle, brass head with a fixed and a sliding
  // jaw open to +x, the knurled screw, the hammer poll behind) in plain boxes: the library's bevelled one is 416 / 400
  // / 64 triangles, two fifths of this figure's LOD 1
  {
    // (26 Dec: the handle bright steel, not dark iron, and the head polished: dark on his dark coat, the wrench did not
    // read from the game camera; the light it catches does)
    const iron = m.steel, head = M.brass({ rough: 0.22 }), L = 0.34 * PS, z0 = -0.025 * PS, W = (o) => Object.assign({ bone: 'tool_wrench', label: 'wrench' }, o);
    K.mesh(K.box(0.016 * PS, 0.01 * PS, L * 0.82, 0), iron, W({ pos: [0, 0, z0 + L * 0.35] }));
    K.mesh(K.box(0.05 * PS, 0.016 * PS, 0.03 * PS, 0), head, W({ pos: [0.006 * PS, 0, z0 + L * 0.78] }));
    if (lod < 2) {
      K.mesh(K.box(0.016 * PS, 0.016 * PS, 0.04 * PS, 0), head, W({ pos: [0.035 * PS, 0, z0 + L * 0.8 + 0.02 * PS] }));
      K.mesh(K.box(0.016 * PS, 0.016 * PS, 0.03 * PS, 0), head, W({ pos: [0.035 * PS, 0, z0 + L * 0.8 - 0.035 * PS] }));
      K.mesh(K.box(0.024 * PS, 0.02 * PS, 0.022 * PS, 0), iron, W({ pos: [-0.026 * PS, 0, z0 + L * 0.78] }));
    }
    if (L0) {
      K.mesh(K.cyl(0.008 * PS, 0.008 * PS, 0.016 * PS, 6), m.steel, W({ pos: [0.018 * PS, 0, z0 + L * 0.74], rot: [PI / 2, 0, 0] }));
      K.mesh(K.box(0.02 * PS, 0.014 * PS, 0.07 * PS, 0), leather, W({ pos: [0, 0, z0] }));
    }
  }
  if (lod < 2) pick(K, 'tool_pick', { m: sc, bright: true });
  else K.mesh(K.box(0.014 * PS, 0.16 * PS, 0.02 * PS, 0), m.dark, { bone: 'tool_pick', pos: [0, 0, 0.1 * PS], label: 'pick' });
  if (lod < 2) {
    // the welding torch: a brass body, a hose stub and a fine copper nozzle along +z (PROPS.torch: nozzle at 0.12)
    K.mesh(K.cyl(0.009, 0.011, 0.07, L0 ? 8 : 4), brass, { bone: 'tool_torch', pos: [0, 0, 0.02 * PS], rot: [PI / 2, 0, 0], label: 'torch' });
    if (L0) K.mesh(K.cyl(0.003, 0.004, 0.05, 5), m.copper, { bone: 'tool_torch', pos: [0, 0.004, 0.08 * PS], rot: [PI / 2 + 0.3, 0, 0], label: 'torch' });
  }
  // the coal sack over the right shoulder (the run_carry's gun frame sits on the clavicle): a lumpy black sack, the
  // coal showing at its mouth over the front
  const sack = M.cloth(0x1d1b1a, { rough: 1, bump: 3 });
  K.mesh(K.ball(1, lod === 0 ? 8 : lod === 1 ? 6 : 4, lod === 0 ? 5 : lod === 1 ? 4 : 3), sack, { bone: 'load_coal', pos: [-0.01, 0.025, -0.045], scale: [0.075 * PS, 0.07 * PS, 0.115 * PS], rot: [0.5, 0, 0.2], label: 'sack' });
  if (L0) for (let i = 0; i < 2; i++) K.mesh(K.ball(0.016, 4, 2), m.soot, { bone: 'load_coal', pos: [-0.02 + i * 0.011, 0.065 + (i % 3) * 0.006, 0.05 + (i % 2) * 0.01], label: 'sack' });
  // the aether canister: brass caps, a glass body full of light (glow), held under the cock in work_aether
  const glowM = M.glow(K.PAL.aether, 0.8, { night: 2 });
  const canister = (bone, pos, axisRot) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...axisRot)), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    K.mesh(K.cyl(0.024, 0.024, 0.09, lod === 0 ? 8 : 6, true), glowM, { bone, pos, rot: axisRot, label: 'canister' });
    if (L0) for (const e of [-1, 1]) K.mesh(K.cyl(0.028, 0.028, 0.016, 8), brass, { bone, pos: [pos[0] + up.x * e * 0.05, pos[1] + up.y * e * 0.05, pos[2] + up.z * e * 0.05], rot: axisRot, label: 'canister' });
  };
  // in the left hand: the canister's axis along the thumb (+z), which the clip turns upright under the cock
  if (lod < 2) canister('load_aether', [0.012, -0.01, 0.03], [PI / 2, 0, 0]);
  // variant 'aether': a canister in a little back frame on the pack bone
  if (lod < 2) K.mesh(K.box(0.1, 0.2, 0.012, 0), m.dark, { bone: 'pack', pos: [0, 0.0, -0.02], variant: 'aether', label: 'frame' });
  if (lod < 2) K.mesh(K.cyl(0.034, 0.034, 0.13, lod === 0 ? 8 : 6), glowM, { bone: 'pack', pos: [0, 0.0, -0.06], variant: 'aether', label: 'canister' });
  if (L0) for (const e of [-1, 1]) K.mesh(K.cyl(0.039, 0.039, 0.022, 6, true), brass, { bone: 'pack', pos: [0, e * 0.072, -0.06], variant: 'aether', label: 'canister' });

  // ---- effects: sparks at the striking face, the pick's point and the torch's nozzle; steam from a repaired nut
  const wh = [0, 0, 0.24 * PS];
  K.emit('sparks', { bone: 'tool_wrench', pos: wh, rate: { work: 5, work_build: 5, work_repair: 3 }, size: [0.02, 0.04], life: 0.4 });
  K.emit('steam', { bone: 'tool_wrench', pos: wh, rate: { work_repair: 2 }, size: [0.05, 0.25], life: 1.2, dir: [0, 0.8, 0] });
  K.emit('sparks', { bone: 'tool_pick', pos: [0, -0.04 * PS, 0.1 * PS], rate: { work_coal: 4 }, size: [0.02, 0.04], life: 0.35 });
  K.emit('sparks', { bone: 'tool_torch', pos: [0, 0.01, 0.12 * PS], rate: { weld: 14 }, size: [0.015, 0.03], life: 0.3 });
  K.socket('tool', { bone: 'tool_wrench', pos: wh });
  return { data: {} };
}
function V3(p, j) { return [p[0] - j[0], p[1] - j[1], p[2] - j[2]]; }

// scale a bone to nothing (hidden) or back
const show = (B, on) => { if (B) B.scale.setScalar(on ? 1 : 0.0001); };
export function pose(P, clip, phase) {
  const rc = CLIP[clip] || 'idle:0', out = H.pose(rc, phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  // the tools and loads this clip shows (the rig's events: the pick for coal, the sack in the carry, the canister at
  // the pump, the torch in the weld, the wrench otherwise)
  const ev = H.events(rc, phase, P0), sh = new Set(ev.show || ['wrench']);
  for (const k in TOOL) show(P.B[TOOL[k]], sh.has(k));
  show(P.B.pick_belt, !sh.has('pick'));
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the weapon drawn larger: its bone scaled about the
  // right hand's grip, a fifth larger all round (one hand holds the wrench, the torch and the hammer at the scaling's centre)
  if (P.B.prop_R) P.B.prop_R.scale.set(1.22, 1.22, 1.22);
  // and the pick, two-handed on the gun bone, a fifth thicker with its length kept (the sack on that bone left alone)
  { const b = P.B.tool_pick; if (b && b.scale.x > 0.5) b.scale.set(1.2, 1.2, 1); }
}
