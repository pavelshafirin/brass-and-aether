// The Cannon Tower (Brass Concord, view3d/roster/concord.md "Cannon Tower"): the Gatling Tower converted. A square
// casing of dark dressed stone with cut corners (1.50 across, top 1.05) built round the old brick drum to carry the
// cannon's weight and recoil, belted in riveted iron with a stripe in the owner's colour, gun loops in its faces, the
// old door kept; on the flagged deck the iron cupola (0.75 across, to 1.45) turning on its brass race, a band of the
// owner's colour all over its painted plates (what the game camera sees), an iron crown round the hatch, the long rifled gun out of its
// mantlet with the two recoil cylinders over the barrel and a slotted brake. What makes it a working gun: the shell
// hoist up the south-east corner (a cage on two rails, the winch at the top) that brings each round up from the
// magazine in the drum, and the ready store, a pyramid of shot in the yard; the gun recoils into its cylinders and the
// cupola rocks on each shot. The crew are inside (a lit vision slit, a roof hatch).
// Aim: `turret` (the cupola) on the aim channel, `gun` on pitch (ground only, a little). Clips: idle, attack (1.8 s;
// phase 0 the shot: the barrel back 0.15, the cupola rocks, the flash; it runs out over 0.2-0.6; the cage goes down
// and comes back with a shell over 0.25-0.75), build (by progress). Damage: the casing cracked at 1 and chipped at 2,
// the hoist broken off at 3, the cupola's roof holed at 4; near ruin (4) the east face breached and the front-left
// corner of the parapet blown off.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// (TOP and the door are tall for the men as the game draws them: a Rifleman, about 0.95, stands under the deck)
const A = 0.75, CUT = 0.2, PL = 0.12, TOP = 1.05, CR = 0.375, GL = 0.56, TRAVEL = 0.15;
export const meta = {
  id: 'cannontower', name: 'Cannon Tower', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 0.85, height: 1.47,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    attack: { dur: 1.8, loop: true, fps: 24, hit: 0 },
    build: { dur: 1, loop: false, frames: 41 },
  },
  aim: ['turret'],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch'],
  variants: C.DMG.slice(),
};

// the casing's outline (a square with cut corners) grown by d
const outline = (THREE, a, c) => new THREE.Shape([[-a + c, -a], [a - c, -a], [a, -a + c], [a, a - c], [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c]].map((p) => new THREE.Vector2(p[0], p[1])));

// texture coordinates in tiles for the solids built here without the parts library (which scales its own): on a
// round wall U runs round it (arc length) and V up; on anything else a box projection by the face's normal
function cylUV(g, r, rep) {
  const p = g.attributes.position, uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)); uv.setXY(i, (a + Math.PI) * r * rep, p.getY(i) * rep); }
  return g;
}
function boxUV(g, rep) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay > ax && ay > az) uv.setXY(i, x * rep, z * rep); else if (ax > az) uv.setXY(i, z * rep, y * rep); else uv.setXY(i, x * rep, y * rep);
  }
  return g;
}

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2, M = K.M;
  const S = C.stager(K);
  const plinth = S.sink('plinth', 0, 0.1, { dy: PL + 0.01 });
  const casing = S.grow('casing', 0.1, 0.65, { pos: [0, PL, 0] });
  const deck = S.pop('deck', 0.62, 0.7);
  const cup = S.hoist('cupset', 0.7, 0.9, { h: 0.6 });
  const hoist = S.pop('hoist', 0.88, 1);
  const yard = S.pop('yard', 0.9, 1);
  const scaf = S.strike('scaffold', 0.05, 0.88);
  K.bone('turret', { parent: cup, pos: [0, TOP, 0] });
  K.bone('rock', { parent: 'turret' });
  K.bone('gun', { parent: 'rock', pos: [0, 0.15, CR - 0.14] });
  K.bone('cage', { parent: hoist, pos: [A - CUT / 2 + 0.04, 0, A - CUT / 2 + 0.04] });
  const ext = (sh, h) => boxUV(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2), C.SPEC.uv.stone);
  const ring = (a, c, t) => { const s = outline(THREE, a, c), h = new THREE.Path(outline(THREE, a - t, c * (a - t) / a).getPoints().reverse()); s.holes.push(h); return s; };

  // ---- the plinth, the casing with its belt and stripe, gun loops, the low parapet, the door; cracks and chips
  K.mesh(ext(outline(THREE, A + 0.04, CUT + 0.02), PL), m.fieldstone, { bone: plinth, label: 'plinth' });
  K.mesh(ext(outline(THREE, A, CUT), TOP - PL), m.stoneDark, { bone: casing, label: 'casing' });
  K.mesh(ext(ring(A + 0.012, CUT + 0.005, 0.02), 0.06), m.iron, { bone: casing, pos: [0, 0.5 - PL, 0], label: 'belt' });
  K.mesh(ext(ring(A + 0.01, CUT + 0.004, 0.02), 0.09), m.paint, { bone: casing, pos: [0, 0.56 - PL, 0], label: 'belt' });
  if (L0) for (let i = 0; i < 4; i++) for (let j = -3; j <= 3; j++) { const a = i * PI / 2, x = j * 0.1; K.mesh(K.ball(0.008, 4, 3), m.dark, { bone: casing, pos: [Math.cos(a) * x + Math.sin(a) * (A + 0.014), 0.53 - PL, -Math.sin(a) * x + Math.cos(a) * (A + 0.014)], label: 'belt' }); }
  K.mesh(ext(ring(A + 0.01, CUT, 0.08), 0.08), m.stoneDark, { bone: casing, pos: [0, TOP - PL, 0], label: 'parapet' });
  // the coping painted in the owner's colour: a square ring round the top, the tower's outline from the game camera
  K.mesh(ext(ring(A + 0.02, CUT + 0.005, 0.11), 0.025), m.paint, { bone: casing, pos: [0, TOP - PL + 0.08, 0], label: 'parapet' });
  const slit = M.lamp(K.PAL.lamp, 0.05, 0.6, { color: 0x15110c });
  for (const a of [PI / 2, -PI / 2, PI]) K.mesh(K.box(0.05, 0.16, 0.02, 0), slit, { bone: casing, pos: [Math.sin(a) * (A + 0.002), 0.35, Math.cos(a) * (A + 0.002)], rot: [0, a, 0], label: 'loops' });
  K.mesh(boxUV(K.box(0.58, 1.0, 0.04, 0), C.SPEC.uv.stone), m.fieldstone, { bone: casing, pos: [0, 0.5 - PL, A + 0.01], label: 'door' });
  C.door(K, casing, { type: 'ledged', w: 0.45, h: 0.9, pos: [0, -PL + 0.02, A + 0.032], step: false, name: 'doorF' });
  // cracks (from 1) and chips with rubble at the foot (from 2)
  if (!L2) {
    K.mesh(K.box(0.008, 0.3, 0.004, 0), m.soot, { bone: casing, pos: [-0.4, 0.45, A + 0.003], rot: [0, 0, 0.35], variant: 'dmg1', label: 'cracks' });
    K.mesh(K.box(0.008, 0.26, 0.004, 0), m.soot, { bone: casing, pos: [A + 0.003, 0.3, -0.3], rot: [0, PI / 2, -0.5], variant: 'dmg1', label: 'cracks' });
    K.mesh(K.box(0.14, 0.1, 0.05, 0), m.soot, { bone: casing, pos: [0.45, TOP - PL + 0.02, A - 0.01], variant: 'dmg2', label: 'chips' });
    K.mesh(K.box(0.05, 0.12, 0.14, 0), m.soot, { bone: casing, pos: [-A + 0.01, TOP - PL - 0.05, 0.2], variant: 'dmg2', label: 'chips' });
  }
  C.rubble(K, yard, { pos: [0.42, 0, 0.62], r: 0.1, variant: 'dmg2', name: 'chipsR' });
  // near ruin: the east face breached through the casing to the drum, the front-left corner of the parapet blown off
  // (its coping with it: a black notch in the coloured ring), the stone of both fallen in the yard
  C.breach(K, casing, { w: 0.55, h: TOP - PL + 0.1, y0: 0.08, pos: [A + 0.012, 0, -0.12], rot: [0, PI / 2, 0], seed: 6, rubble: false, name: 'breach' });
  K.mesh(K.box(0.36, 0.22, 0.36, 0), m.soot, { bone: casing, pos: [-A + 0.12, TOP - PL + 0.0, A - 0.12], rot: [0, PI / 4, 0], variant: 'dmg4', label: 'corner blown' });
  C.rubbleHeap(K, yard, { pos: [-0.62, 0, 0.66], r: 0.18, h: 0.12, seed: 2, name: 'cornerHeap' });
  C.rubbleHeap(K, yard, { pos: [0.8, 0, -0.1], r: 0.16, h: 0.1, seed: 3, name: 'breachHeap' });
  // the flagged deck and the cupola's brass race
  K.mesh(new THREE.ShapeGeometry(outline(THREE, A - 0.08, CUT * 0.9)).rotateX(-PI / 2), m.setts, { bone: deck, pos: [0, TOP + 0.002, 0], label: 'deck' });
  K.mesh(new THREE.TorusGeometry(CR + 0.02, 0.014, L2 ? 3 : 4, L2 ? 12 : K.seg(32, 16)).rotateX(PI / 2), m.brass, { bone: deck, pos: [0, TOP + 0.01, 0], label: 'race' });

  // ---- the cupola: iron dome with rivet rows, the owner's band round its skirt and roundel on its roof, the slit, hatch
  const cs = L2 ? 10 : K.seg(24, 14), ky = 0.4 / CR;
  K.mesh(K.cyl(CR, CR + 0.01, 0.1, cs, true), m.paint, { bone: 'rock', pos: [0, 0.05, 0], label: 'cupola' });
  K.mesh(new THREE.SphereGeometry(CR, cs, L2 ? 3 : K.seg(8, 5), 0, TAU, 0.36, PI / 2 - 0.36).scale(1, (0.4 - 0.1) / CR, 1), m.platePaint, { bone: 'rock', pos: [0, 0.1, 0], label: 'cupola' });
  K.mesh(new THREE.SphereGeometry(CR + 0.002, cs, 2, 0, TAU, 0, 0.36).scale(1, (0.4 - 0.1) / CR, 1), m.iron, { bone: 'rock', pos: [0, 0.1, 0], label: 'cupola top' });
  void ky;
  if (L0) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.mesh(K.ball(0.008, 4, 3), m.dark, { bone: 'rock', pos: [Math.sin(a) * (CR + 0.006), 0.1, Math.cos(a) * (CR + 0.006)], label: 'cupola' }); }
  K.mesh(K.box(0.16, 0.03, 0.03, 0), slit, { bone: 'rock', pos: [0.14, 0.26, CR * 0.84], rot: [-0.5, 0.35, 0], label: 'slit' });
  if (!L2) K.mesh(K.cyl(0.07, 0.07, 0.025, K.seg(12, 6)), m.dark, { bone: 'rock', pos: [-0.12, 0.38, -0.1], rot: [0.25, 0, 0.3], label: 'hatch' });
  C.roofHole(K, 'rock', [0.12, 0.36, -0.12], 0.1, 'dmg4', lod, 0.6);
  // the gun: its mantlet, the long rifled barrel with twin recoil cylinders and a slotted brake; the flash
  K.mesh(K.box(0.2, 0.16, 0.08, L0 ? 0.01 : 0), m.iron, { bone: 'gun', pos: [0, 0, 0], label: 'mantlet' });
  C.cannon(K, 'gun', { name: 'cannon', length: GL, bore: 0.035, recoil: 'twin', brake: 'slotted', travel: TRAVEL });
  K.bone('flash', { parent: 'cannon.barrel', pos: [0, 0, GL + 0.1] });
  // the flash: a core and crossed blades thrown forward of the brake, readable from the game camera
  { const glow = M.glow(0xffe0a0, 2, { night: 2 });
    K.mesh(K.ball(0.07, 6, 4), glow, { bone: 'flash', label: 'flash' });
    for (const r of [0, PI / 2]) K.mesh(new THREE.PlaneGeometry(0.2, 0.34).rotateX(-PI / 2).translate(0, 0, 0.14).rotateZ(r), glow, { bone: 'flash', side: 'double', label: 'flash' }); }

  // ---- the shell hoist up the south-east corner: two rails, the winch at the top, the cage (broken off at 3)
  {
    const cx = A - CUT / 2 + 0.03, n = [Math.SQRT1_2, 0, Math.SQRT1_2], t = [Math.SQRT1_2, 0, -Math.SQRT1_2], H = TOP + 0.12;
    for (const s of [-1, 1]) K.mesh(K.box(0.02, H, 0.02, 0), m.dark, { bone: hoist, pos: [cx + t[0] * s * 0.08, H / 2, cx + t[2] * s * 0.08], unless: 'dmg3', label: 'hoist' });
    for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.3, 0.02, 0), m.dark, { bone: hoist, pos: [cx + t[0] * s * 0.08, 0.15, cx + t[2] * s * 0.08], variant: 'dmg3', label: 'hoist' });
    K.mesh(K.cyl(0.035, 0.035, 0.18, L2 ? 6 : K.seg(10, 6)), m.iron, { bone: hoist, pos: [cx - 0.06, H + 0.02, cx - 0.06], rot: [0, -PI / 4, PI / 2], unless: 'dmg3', label: 'winch' });
    if (!L2) K.mesh(new THREE.TorusGeometry(0.05, 0.006, 3, 10), m.red, { bone: hoist, pos: [cx - 0.12, H + 0.02, cx - 0.0], rot: [0, PI / 4, 0], unless: 'dmg3', label: 'winch' });
    // the cage rides at the top (y = H - 0.15) when at rest; pose lowers it
    const cage = { bone: 'cage', label: 'cage', unless: 'dmg3' };
    K.mesh(K.box(0.14, 0.14, 0.12, 0), m.plateGrey, { ...cage, pos: [0, H - 0.15, 0], rot: [0, PI / 4, 0] });
    if (!L2) K.mesh(K.cyl(0.03, 0.03, 0.12, 6), m.brass, { ...cage, pos: [0, H - 0.12, 0] });
    K.mesh(K.box(0.14, 0.12, 0.14, 0), m.plateGrey, { bone: yard, pos: [cx - 0.02, 0.06, cx + 0.04], rot: [0.3, 0.6, 1.2], variant: 'dmg3', label: 'cage' });
    void n;
  }
  // ---- the yard: the shot pyramid (the ready store) at the south-west corner; the lantern by the door
  {
    const R = 0.035, base = 3, o = [-A + 0.04, 0, A - 0.04];
    if (L2) K.mesh(K.cone(0.11, 0.12, 4).rotateY(PI / 4), m.iron, { bone: yard, pos: [o[0], 0.06, o[2]], label: 'shot' });
    else for (let l = 0; l < base; l++) for (let i = 0; i < base - l; i++) for (let j = 0; j < base - l; j++) {
      const off = (base - l - 1) * R; K.mesh(K.ball(R, L0 ? 8 : 5, L0 ? 6 : 4), m.iron, { bone: yard, pos: [o[0] - off + i * 2 * R, R + l * R * 1.45, o[2] - off + j * 2 * R], label: 'shot' });
    }
  }
  if (!L2) C.lampB(K, casing, { size: 0.07, pos: [0.34, 0.9 - PL, A + 0.04], name: 'doorLamp' });
  for (let i = 0; i < (L2 ? 4 : 8); i++) { const a = (i + 0.5) / (L2 ? 4 : 8) * TAU; K.mesh(K.cyl(0.012, 0.012, TOP + 0.1, 4), m.wood, { bone: scaf, pos: [Math.sin(a) * 0.95, (TOP + 0.1) / 2, Math.cos(a) * 0.95].map((v, k) => k === 1 ? v : v * 0.86), label: 'scaffold' }); }

  // ---- lights and emitters
  K.light({ bone: casing, pos: [0.34, 0.9 - PL, A + 0.12], color: K.PAL.lamp, size: 0.4, day: 0.05, night: 0.9, built: [1, 1] });
  K.light({ bone: 'rock', pos: [0.14, 0.26, CR + 0.05], color: K.PAL.lamp, size: 0.25, day: 0, night: 0.4, built: [1, 1] });
  K.light({ bone: 'flash', pos: [0, 0, 0.1], color: 0xffb060, size: 1.2, day: 0.9, night: 0.9, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.2, 0.6], color: 0xfff0c0 });
  K.emit('smoke', { bone: 'flash', pos: [0, 0, 0.05], when: 'shot', rate: 30, life: 1.5, size: [0.06, 0.35], speed: 0.3, rise: 0.05, color: 0xd8d2c8, label: 'smoke ring' });
  K.emit('hurtsmoke', { bone: 'rock', pos: [0.12, 0.36, -0.12], rate: 1.2, life: 3, size: [0.08, 0.4], damage: [0.8, 1] });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, size: 2, ground: 'flags', edge: 'kerb', gate: 0, edgeBone: yard, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 2, fires: [[0, TOP + 0.3, 0], [0.4, TOP + 0.05, -0.4]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, firing = clip === 'attack';
  // the shot: the barrel back at once, held a moment, run out over 0.2-0.6; the cupola rocks back with it
  const k = !firing ? 0 : phase < 0.03 ? phase / 0.03 : phase < 0.2 ? 1 : 1 - ease((phase - 0.2) / 0.4);
  if (B['cannon.barrel']) B['cannon.barrel'].position.z -= TRAVEL * k;
  if (B.rock) B.rock.rotation.x = firing ? -0.05 * Math.exp(-phase * 12) * Math.cos(phase * 40) : 0;
  if (B.flash) { if (!firing || phase > 0.08) B.flash.scale.setScalar(1e-4); else B.flash.scale.setScalar(1 - phase / 0.1); }
  // the cage down to the magazine and back up with the next round
  if (B.cage) { const d = firing ? (phase < 0.5 ? ease((phase - 0.25) / 0.25) : 1 - ease((phase - 0.5) / 0.25)) : 0; B.cage.position.y -= d * (TOP - 0.1); }
}
