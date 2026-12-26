// Forward Camp (the Cinder Combine, co-op mission 2): A war camp put up by Combine engineers where a band
// of mercenaries musters for the final attack on the Keep: a palisade of sharpened stakes leaning out round the plot,
// broken at the front by a real gate (two log posts under a lintel with the band's pennant, two leaves of lashed stakes
// swung in), three ridge tents of worn dun canvas (patched, mud on the hems, a stripe in the owner's colour, Combine
// orange) pegged out with guy ropes, a field forge in the middle (stone hearth with a stub chimney, bellows, an anvil
// on its stump, a quench tub) glowing ember and throwing sparks, a cook fire under a tripod and pot with log seats,
// racks of rifles and of spears (the band is mixed, Concord and Court sell-swords alike), the war band's standard on a
// tall pole, a trampled muster yard, crates and kegs. Martial and makeshift.
// Clips: idle (the standard flying, the fires), work (bellows pumping, forge sparks), build (the 45 s raising: pegs and
// a stake pile, the palisade sinking in, the tents going up one by one, the forge, the gate, the racks and kit, the
// cook fire, the standard last), death (the tents fall in, the standard topples, the gate leaves go down, played while
// the effects layer sinks the camp). Damage by variants: the first tent burnt to its frame from 0.4, the third from
// 0.6, the middle one and a gate leaf from 0.8, each burning (fire emitters with the same ranges, still burning through
// the collapse).
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const R = 1.62;                                            // the palisade's radius (footprint 3.7)
const GA = 0.3, GX = R * Math.sin(GA), GZ = R * Math.cos(GA), GW = GX - 0.04;   // the gate: posts at +-GX, leaf width
const TENTS = [[-0.85, -0.6, 0.3], [0.15, -0.95, 0], [0.95, -0.3, -0.5]];      // x, z, turn
const TDMG = ['dmg2', 'dmg4', 'dmg3'], TLO = [0.4, 0.8, 0.6];               // which damage burns which tent
const FORGE = [0.45, 0.1], COOK = [-0.75, 0.3], STD = [-0.3, 0.95];
const STAGES = { list: [] };

export const meta = {
  id: 'warcamp', name: 'Forward Camp', kind: 'building', faction: 'combine', class: 'building-large', size: 4, radius: 1.85, height: 2.2,
  clips: {
    idle: { dur: 4, loop: true, fps: 10 },
    work: { dur: 2, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 46 },
    death: { dur: 1.8, loop: false, fps: 24 },
  },
  variants: C.DMG.slice(),
};

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  C.stagePose(P, clip, phase, (o && o.data && o.data.stages) || STAGES.list);
  B.bellows.scale.y = clip === 'work' ? 0.6 + 0.4 * Math.abs(Math.sin(phase * TAU)) : 1;
  for (let i = 0; i < 3; i++) B['std' + i].rotation.y = 0.25 * Math.sin(t * 3 - i * 0.9) * (1 + i * 0.4);
  if (clip === 'death') {
    // the tents fall in one after another, the standard topples outwards, the gate leaves go flat
    for (let i = 0; i < 3; i++) { const k = sm((phase - i * 0.12) / 0.45); B['tent' + i].scale.y = Math.max(0.12, 1 - 0.88 * k); B['tent' + i].rotation.z = 0.15 * k * (i - 1); }
    const f = sm((phase - 0.1) / 0.7); B.pole.rotation.x = 1.45 * f * f; B.pole.rotation.z = -0.2 * f;
    B.gateL.rotation.x = -1.5 * sm((phase - 0.2) / 0.5);
    B.gateR.rotation.x = -1.5 * sm((phase - 0.3) / 0.5);
    B.pal.position.y -= 0.12 * sm(phase / 0.8);
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const canvasTC = M.cloth(0xb06030, { team: 1 }), dun = M.cloth(0xa89878), patch = M.cloth(0x8a7c62), patch2 = M.cloth(0xbcae8e);
  const mud = M.cloth(0x4e4232, { rough: 1 }), rope = m.rope, char = M.soot(), charWood = M.custom({ name: 'charred', color: 0x1c1712, rough: 0.95, metal: 0 });
  const ember = M.glow(0xff6a20, 2, { night: 4, flicker: 0.6 }), coals = M.glow(0xff5010, 1.6, { night: 3.5, flicker: 0.8 });
  const yard = M.custom({ name: 'trampled', color: 0x6e6450, rough: 1, metal: 0 }), water = M.custom({ name: 'water', color: 0x1a2226, rough: 0.15, metal: 0 });
  const steel = m.steel, iron = M.plate({ color: 0x55575b, metal: 0.45, rough: 0.6 });
  // ---- the stages of the 45 s raising (parts/concord_town.js stager: phase = construction progress)
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.22);
  const pal = S.sink('pal', 0.05, 0.45, { dy: 0.62 });
  const tents = TENTS.map((T, i) => S.grow('tent' + i, 0.3 + i * 0.12, 0.5 + i * 0.12, { pos: [T[0], 0, T[1]] }));
  const forge = S.pop('forge', 0.45, 0.5);
  const gate = S.sink('gate', 0.55, 0.75, { dy: 1.0 });
  const kit = S.pop('kit', 0.8, 0.85);
  const cook = S.pop('cook', 0.86, 0.9);
  const stdS = S.hoist('standard', 0.9, 1, { h: 0.6 });
  K.bone('pole', { parent: stdS, pos: [STD[0], 0, STD[1]] });
  K.bone('std0', { parent: 'pole', pos: [0, 2.1, 0] });
  for (let i = 1; i < 3; i++) K.bone('std' + i, { parent: 'std' + (i - 1), pos: [0, 0, -0.17] });
  K.bone('bellows', { parent: forge, pos: [FORGE[0] + 0.35, 0.18, FORGE[1]] });
  K.bone('gateL', { parent: gate, pos: [-GX, 0, GZ], rot: [0, 1.25, 0] });
  K.bone('gateR', { parent: gate, pos: [GX, 0, GZ], rot: [0, -1.1, 0] });
  const add = (P, g, mat, t) => P.add(g, mat, { uv: false, ...t });
  const Bs = C.part(K, 'root', {}, 'base');
  add(Bs, new THREE.CircleGeometry(R + 0.05, seg(24, 8)), yard, { rot: [-PI / 2, 0, 0], pos: [0, 0.01, 0] });
  if (!L2) for (const [x, z, r] of [[0, 1.15, 0.5], [-0.2, 0.55, 0.45], [0.6, 0.75, 0.35]]) add(Bs, new THREE.CircleGeometry(r, seg(12, 6)), mud, { rot: [-PI / 2, 0, 0], pos: [x, 0.013, z] });

  // ---- the site: pegs on the plan, a pile of stakes, canvas bales
  const St = C.part(K, site, {}, 'site');
  for (let i = 0; i < (L2 ? 6 : 16); i++) { const a = i / (L2 ? 6 : 16) * TAU; add(St, C.cbox(K, 0.04, 0.15, 0.04, 0), m.wood, { pos: [Math.cos(a) * R, 0.075, Math.sin(a) * R] }); }
  for (let i = 0; i < (L2 ? 3 : 9); i++) St.rod([-0.6 + (i % 3) * 0.08, 0.05 + Math.floor(i / 3) * 0.07, -0.3], [-0.6 + (i % 3) * 0.08, 0.05 + Math.floor(i / 3) * 0.07, 0.6], 0.035, m.woodDark, { seg: 5 });
  for (const [x, z] of [[0.5, -0.2], [0.75, -0.1]]) add(St, K.cyl(0.14, 0.14, 0.4, seg(10, 5)), dun, { rot: [0, 0, PI / 2], pos: [x, 0.14, z] });

  // ---- the palisade: stakes leaning out, a gap for the gate at the front (+z)
  const Pa = C.part(K, pal, {}, 'pal');
  const n = L2 ? 24 : L0 ? 64 : 44;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - PI / 2) < GA + 0.04) continue;
    const x = Math.cos(a) * R, z = Math.sin(a) * R, h = 0.55 + 0.07 * Math.sin(i * 7.3), rot = [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25];
    if (L2) { add(Pa, C.cbox(K, 0.42, h, 0.06, 0), m.woodDark, { pos: [x, h / 2, z], rot: [0, -a + PI / 2, 0] }); continue; }
    const o1 = 1.035 + 0.25 * h * 0.41 / R, o2 = 1.035 + 0.25 * h * 0.91 / R;
    add(Pa, K.cyl(0.035, 0.038, h * 0.82, 5, true), m.woodDark, { pos: [x * o1, h * 0.41, z * o1], rot });
    add(Pa, K.cyl(0.001, 0.035, h * 0.18, 5, true), m.wood, { pos: [x * o2, h * 0.91, z * o2], rot });
  }
  // a rail lashed round the inside at waist height, in short straight runs
  if (!L2) for (let i = 0; i < 16; i++) {
    const a0 = i / 16 * TAU, a1 = (i + 1) / 16 * TAU, mid = (a0 + a1) / 2;
    if (Math.abs(Math.atan2(Math.sin(mid), Math.cos(mid)) - PI / 2) < GA + 0.15) continue;
    Pa.rod([Math.cos(a0) * (R - 0.03), 0.32, Math.sin(a0) * (R - 0.03)], [Math.cos(a1) * (R - 0.03), 0.32, Math.sin(a1) * (R - 0.03)], 0.018, m.wood, { seg: 4 });
  }

  // ---- the gate: log posts, the lintel with its pennant, two leaves of lashed stakes swung in
  const Gt = C.part(K, gate, {}, 'gate');
  for (const sx of [-1, 1]) {
    add(Gt, K.cyl(0.06, 0.07, 1.05, seg(8, 5)), m.woodDark, { pos: [sx * GX, 0.525, GZ] });
    add(Gt, K.cyl(0.001, 0.06, 0.12, seg(8, 5)), m.wood, { pos: [sx * GX, 1.11, GZ] });
    if (!L2) Gt.rod([sx * GX, 0.0, GZ + 0.16], [sx * GX, 0.75, GZ], 0.025, m.woodDark, { seg: 4 });    // a prop outside
  }
  Gt.rod([-GX - 0.08, 0.95, GZ], [GX + 0.08, 0.95, GZ], 0.045, m.woodDark, { seg: 6 });
  add(Gt, C.cbox(K, 0.42, 0.16, 0.02, 0), canvasTC, { pos: [0, 0.82, GZ + 0.03] });
  if (!L2) add(Gt, C.cbox(K, 0.3, 0.03, 0.022, 0), m.soot, { pos: [0, 0.82, GZ + 0.035] });
  for (const [nm, s] of [['gateL', 1], ['gateR', -1]]) {
    const Lf = C.part(K, nm, {}, nm), k = L2 ? 3 : 5, un = nm === 'gateR' ? 'dmg4' : undefined;
    for (let j = 0; j < k; j++) {
      const x = s * (0.05 + (GW - 0.1) * j / (k - 1)), h = 0.68 + 0.04 * Math.sin(j * 5.1);
      add(Lf, L2 ? C.cbox(K, 0.07, h, 0.05, 0) : K.cyl(0.03, 0.032, h, 5), m.woodDark, { pos: [x, h / 2 + 0.02, 0], unless: un });
    }
    for (const y of L2 ? [0.4] : [0.2, 0.55]) add(Lf, C.cbox(K, GW - 0.04, 0.05, 0.03, 0), m.wood, { pos: [s * GW / 2, y, -0.04], unless: un });
    if (!L2) Lf.rod([s * 0.06, 0.2, -0.05], [s * (GW - 0.06), 0.55, -0.05], 0.015, m.wood, { seg: 3, unless: un });
    if (un) add(Lf, C.cbox(K, GW, 0.06, 0.4, 0), charWood, { pos: [s * GW / 2, 0.03, 0.15], variant: un });
  }

  // ---- three ridge tents of worn canvas, each on its own bone (raised in turn, burnt by damage, fallen in death)
  const TL = 0.5, TW = 0.36, TH = 0.66, SL = Math.hypot(TH, TW);
  TENTS.forEach(([, , a], i) => {
    const dv = TDMG[i], T = C.part(K, tents[i], { rot: [0, a, 0] }, 'tent' + i), keep = { unless: dv };
    add(T, C.hull(THREE, [[TL, 0, TW], [-TL, 0, TW], [TL, 0, -TW], [-TL, 0, -TW], [TL, TH, 0], [-TL, TH, 0]]), dun, keep);
    // a stripe in the owner's colour down each roof, mud along the hems, patches sewn on
    for (const sz of [-1, 1]) {
      const ang = -sz * Math.atan2(TW, TH), off = (y) => sz * (TW * (1 - y / TH) + 0.006);
      add(T, C.cbox(K, 0.16, SL * 0.98, 0.006, 0), canvasTC, { pos: [0.12, TH / 2, off(TH / 2)], rot: [ang, 0, 0], ...keep });
      add(T, C.cbox(K, TL * 2 + 0.01, 0.08, 0.006, 0), mud, { pos: [0, 0.035, off(0.035)], rot: [ang, 0, 0], ...keep });
      if (!L2) for (const [px, py, w, h, mt] of [[-0.25, 0.3, 0.14, 0.12, patch], [0.32, 0.18, 0.1, 0.1, patch2], [-0.05, 0.47, 0.09, 0.07, patch]]) {
        if ((i + (sz > 0 ? 0 : 1)) % 2 && mt === patch2) continue;
        add(T, C.cbox(K, w, h, 0.004, 0), mt, { pos: [px * sz, py, off(py) + sz * 0.002], rot: [ang, 0, 0], ...keep });
      }
    }
    // the door flap tied back at the front end, the dark opening behind it
    add(T, C.hull(THREE, [[0, 0.01, 0.18], [0, 0.01, -0.18], [0, 0.46, 0], [0.004, 0.01, 0]]), m.soot, { pos: [TL + 0.003, 0, 0], ...keep });
    if (!L2) add(T, C.hull(THREE, [[0, 0.01, 0.2], [0.05, 0.01, 0.1], [0, 0.48, 0.02], [0.01, 0.2, 0.12]]), patch, { pos: [TL + 0.01, 0, 0.02], ...keep });
    // ridge pole ends, guy ropes out to pegs
    for (const sx of [-1, 1]) {
      add(T, K.cyl(0.015, 0.015, 0.16, 4), m.wood, { pos: [sx * (TL + 0.02), TH + 0.02, 0], ...keep });
      if (!L2) for (const sz of [-1, 1]) {
        const peg = [sx * (TL + 0.32), 0.02, sz * (TW + 0.18)];
        T.rod([sx * (TL + 0.01), TH - 0.02, 0], peg, 0.005, rope, { seg: 3, ...keep });
        add(T, C.cbox(K, 0.02, 0.07, 0.02, 0), m.wood, { pos: [peg[0], 0.035, peg[2]] });
      }
    }
    if (L0) for (const sz of [-1, 1]) for (const px of [-0.25, 0.25]) {
      const peg = [px, 0.02, sz * (TW + 0.25)];
      T.rod([px, 0.2, sz * TW * (1 - 0.2 / TH)], peg, 0.004, rope, { seg: 3, ...keep });
      add(T, C.cbox(K, 0.02, 0.06, 0.02, 0), m.wood, { pos: [peg[0], 0.03, peg[2]] });
    }
    // burnt: the charred A-frames and a fallen ridge pole over a heap of black rags
    add(T, C.hull(THREE, [[TL * 0.9, 0, TW * 0.9], [-TL * 0.9, 0, TW * 0.8], [TL * 0.8, 0, -TW * 0.9], [-TL, 0, -TW * 0.85], [0.1, 0.14, 0.05], [-0.2, 0.1, -0.05]]), char, { variant: dv });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) T.rod([sx * TL * 0.95, 0, sz * TW * 0.85], [sx * TL * 0.95, TH * 0.95, 0], 0.016, charWood, { seg: 4, variant: dv });
    T.rod([-TL, TH * 0.95, 0], [TL * 0.3, TH * 0.6, 0.05], 0.016, charWood, { seg: 4, variant: dv });
  });

  // ---- the field forge: stone hearth and stub chimney, ember bed, the anvil on its stump, the quench tub, the bellows
  const Fg = C.part(K, forge, {}, 'forge'), [fx, fz] = FORGE;
  add(Fg, C.cbox(K, 0.55, 0.32, 0.42, 0.02), m.fieldstone, { pos: [fx, 0.16, fz], uv: 1.2 });
  add(Fg, C.cbox(K, 0.34, 0.02, 0.26, 0), ember, { pos: [fx - 0.02, 0.325, fz] });
  add(Fg, C.cbox(K, 0.55, 0.45, 0.12, 0.02), m.fieldstone, { pos: [fx, 0.5, fz - 0.17], uv: 1.2 });
  add(Fg, K.cyl(0.07, 0.09, 0.4, seg(8, 5)), m.dark, { pos: [fx, 0.9, fz - 0.17] });
  add(Fg, K.cyl(0.075, 0.075, 0.04, seg(8, 5), true), m.soot, { pos: [fx, 1.1, fz - 0.17] });
  add(Fg, K.cyl(0.09, 0.1, 0.24, seg(10, 5)), m.woodDark, { pos: [fx - 0.15, 0.12, fz + 0.45] });
  add(Fg, C.cbox(K, 0.22, 0.08, 0.09, 0.01), m.dark, { pos: [fx - 0.15, 0.28, fz + 0.45] });
  if (!L2) {
    add(Fg, K.cyl(0.001, 0.04, 0.12, 5), m.dark, { pos: [fx - 0.31, 0.29, fz + 0.45], rot: [0, 0, PI / 2] });
    add(Fg, K.cyl(0.1, 0.09, 0.18, seg(10, 5)), m.woodDark, { pos: [fx + 0.42, 0.09, fz + 0.4] });
    add(Fg, K.cyl(0.085, 0.085, 0.01, seg(10, 5)), water, { pos: [fx + 0.42, 0.175, fz + 0.4] });
    for (const y of [0.04, 0.14]) add(Fg, K.cyl(0.103, 0.103, 0.015, seg(10, 5), true), iron, { pos: [fx + 0.42, y, fz + 0.4] });
    Fg.rod([fx - 0.05, 0.34, fz + 0.25], [fx + 0.2, 0.36, fz + 0.32], 0.008, m.dark, { seg: 3 });     // tongs on the hearth
    Fg.rod([fx + 0.17, 0.0, fz + 0.48], [fx + 0.19, 0.3, fz + 0.5], 0.008, m.dark, { seg: 3 });      // a hammer stood up
    add(Fg, C.cbox(K, 0.04, 0.04, 0.08, 0), m.dark, { pos: [fx + 0.19, 0.31, fz + 0.5] });
  }
  add(C.part(K, 'bellows', {}, 'bel'), C.cbox(K, 0.2, 0.12, 0.28, 0), m.leather, { pos: [0.02, 0.06, 0] });

  // ---- the cook fire: a ring of stones, coals, a tripod and its pot, log seats
  const Ck = C.part(K, cook, {}, 'cook'), [cx, cz] = COOK;
  add(Ck, K.cyl(0.17, 0.19, 0.05, seg(10, 6)), m.fieldstone, { pos: [cx, 0.025, cz], uv: 1.2 });
  add(Ck, K.cyl(0.13, 0.13, 0.012, seg(10, 6)), coals, { pos: [cx, 0.055, cz] });
  if (!L2) for (let i = 0; i < 4; i++) { const a = i * 1.6; Ck.rod([cx + Math.cos(a) * 0.12, 0.06, cz + Math.sin(a) * 0.12], [cx - Math.cos(a) * 0.05, 0.12, cz - Math.sin(a) * 0.05], 0.018, charWood, { seg: 4 }); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; Ck.rod([cx + Math.cos(a) * 0.24, 0, cz + Math.sin(a) * 0.24], [cx, 0.5, cz], 0.012, m.wood, { seg: 4 }); }
  add(Ck, K.cyl(0.08, 0.06, 0.1, seg(10, 5)), m.dark, { pos: [cx, 0.26, cz] });
  if (!L2) Ck.rod([cx, 0.31, cz], [cx, 0.49, cz], 0.004, m.dark, { seg: 3 });
  for (const [x, z, a] of [[cx - 0.4, cz + 0.1, 0.4], [cx + 0.05, cz + 0.42, 1.6]]) add(Ck, K.cyl(0.06, 0.06, 0.36, seg(8, 5)), m.woodDark, { pos: [x, 0.06, z], rot: [0, a, PI / 2], order: 'YXZ' });

  // ---- racks of rifles (an A-frame, the rifles leant on it) and of spears (upright, steel heads); crates and kegs
  const Kt = C.part(K, kit, {}, 'kit');
  for (const [x, z, spear] of [[-1.2, 0.5, false], [1.2, 0.55, true]]) {
    for (const dz of [-0.26, 0.26]) { Kt.rod([x - 0.08, 0, z + dz], [x, 0.5, z + dz], 0.015, m.woodDark, { seg: 4 }); Kt.rod([x + 0.08, 0, z + dz], [x, 0.5, z + dz], 0.015, m.woodDark, { seg: 4 }); }
    Kt.rod([x, 0.48, z - 0.28], [x, 0.48, z + 0.28], 0.014, m.wood, { seg: 4 });
    if (spear) Kt.rod([x, 0.12, z - 0.28], [x, 0.12, z + 0.28], 0.012, m.wood, { seg: 4 });
    const k = L2 ? 3 : 6;
    for (let i = 0; i < k; i++) {
      const zz = z - 0.22 + i * 0.44 / (k - 1), sd = i % 2 ? 1 : -1;
      if (spear) {
        Kt.rod([x + sd * 0.02, 0.01, zz], [x + sd * 0.03, 0.9, zz], 0.007, m.wood, { seg: 3 });
        if (!L2) add(Kt, K.cyl(0.001, 0.014, 0.08, 4), steel, { pos: [x + sd * 0.03, 0.94, zz] });
      } else {
        Kt.rod([x + sd * 0.12, 0.01, zz], [x + sd * 0.02, 0.56, zz], 0.009, m.dark, { seg: 3 });
        if (!L2) add(Kt, C.cbox(K, 0.03, 0.14, 0.025, 0), m.walnut, { pos: [x + sd * 0.11, 0.08, zz], rot: [0, 0, sd * 0.18] });
      }
    }
  }
  for (const [x, z, s, a] of [[0.75, 0.9, 0.22, 0.2], [1.0, 0.75, 0.2, -0.3], [0.85, 1.05, 0.16, 0.6], [-0.45, -0.25, 0.2, 0.1]]) {
    add(Kt, C.cbox(K, s, s * 0.85, s, 0.01), m.woodDark, { pos: [x, s * 0.425, z], rot: [0, a, 0], uv: L2 ? false : 1.4 });
    if (!L2) add(Kt, C.cbox(K, s + 0.004, 0.025, s * 0.3, 0), iron, { pos: [x, s * 0.6, z], rot: [0, a, 0] });
  }
  if (!L2) for (const [x, z] of [[-0.1, -0.4], [0.05, -0.32], [1.15, 0.15]]) {
    add(Kt, K.cyl(0.08, 0.08, 0.2, seg(10, 5)), m.wood, { pos: [x, 0.1, z] });
    for (const y of [0.04, 0.16]) add(Kt, K.cyl(0.083, 0.083, 0.015, seg(10, 5), true), iron, { pos: [x, y, z] });
  }

  // ---- the standard: a tall pole with a brass knob and stays, the banner in three hinged strips that fly
  const Pl = C.part(K, 'pole', {}, 'pole');
  Pl.rod([0, 0, 0], [0, 2.25, 0], 0.025, m.wood, { seg: 5 });
  add(Pl, K.ball(0.04, 6, 4), m.brass, { pos: [0, 2.28, 0] });
  if (!L2) for (const [dx, dz] of [[0.3, 0.15], [-0.25, 0.2]]) Pl.rod([0, 0.8, 0], [dx, 0, dz], 0.005, rope, { seg: 3 });
  for (let i = 0; i < 3; i++) {
    const Sp = C.part(K, 'std' + i, {}, 's' + i);
    add(Sp, C.cbox(K, 0.006, 0.42 - i * 0.05, 0.17, 0), canvasTC, { pos: [0, -0.21, -0.085] });
    if (!L2 && i === 0) add(Sp, C.cbox(K, 0.008, 0.12, 0.1, 0), m.soot, { pos: [0, -0.2, -0.09] });
  }

  // ---- light, sparks, smoke; the burning tents
  K.light({ bone: forge, pos: [fx, 0.45, fz], color: 0xff6a20, size: 1, day: 0.1, night: 1, flicker: 0.6, label: 'forge' });
  K.light({ bone: cook, pos: [cx, 0.25, cz], color: 0xff7a30, size: 0.8, day: 0.05, night: 0.8, flicker: 0.8, label: 'cook' });
  K.emit('sparks', { bone: forge, pos: [fx, 0.36, fz], rate: { work: 8, idle: 1 }, life: 0.7, size: [0.02, 0.02] });
  K.emit('smoke', { bone: forge, pos: [fx, 1.15, fz - 0.17], rate: 1.5, life: 2, size: [0.1, 0.4] });
  K.emit('fire', { bone: cook, pos: [cx, 0.08, cz], rate: 3, life: 0.6, size: [0.05, 0.12] });
  K.emit('smoke', { bone: cook, pos: [cx, 0.35, cz], rate: 0.8, life: 2, size: [0.06, 0.25] });
  TENTS.forEach(([x, z], i) => {
    K.emit('fire', { bone: 'root', pos: [x, 0.25, z], damage: [TLO[i], 1], rate: 10, life: 1, size: [0.15, 0.45] });
    K.emit('smoke', { bone: 'root', pos: [x, 0.6, z], damage: [TLO[i], 1], rate: 3, life: 2.5, size: [0.2, 0.7], color: 0x2a2420 });
    K.light({ bone: 'root', pos: [x, 0.4, z], damage: [TLO[i], 1], color: 0xff6a20, size: 1.2, day: 0.3, night: 1.2, flicker: 1 });
  });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}
