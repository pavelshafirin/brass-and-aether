// The Landmine (Brass Concord, view3d/roster/concord.md "Landmine"): a buried pressure mine (1 x 1, 20 hp), invisible to
// the enemy. Readable to its owner without being a beacon: a patch of freshly turned earth 0.64 across, darker than the
// ground and broken by clods, a low dome of dark iron 0.34 across seated in a bright steel rim, its brass pressure
// plate and three prongs on top, and the arming lamp, a bead in the owner's colour that blinks every three seconds
// (the sappers find their own mines by it at night). The owner's marks: a ring of stones daubed in his colour round
// the turned earth (what reads from the game camera, which looks down on it) and a stake with a cloth pennant beside
// it (what reads at a low angle): variant `own`, which the engine sets for the owner and allies, so an enemy who
// detects the mine sees the bare dome and not the marks. The mine is always cloaked, and a cloaked unit is drawn
// faint to its own side; meta.cloakOp keeps this one solid, since its owner must find it at a glance.
// Clips: idle (the lamp blinks), build (by progress: the hole dug, the mine set in it, the earth raked back over).
// Damage: scorched earth round the dome from 3; near ruin the dome blown off, a black pit and the plate thrown out (a
// mine is gone in one blow, so little else); the owner's stake stays.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = { id: 'mine', name: 'Landmine', kind: 'building', faction: 'concord', class: 'building-small', size: 1, radius: 0.3, height: 0.08, cloakOp: 1,
  clips: { idle: { dur: 3, loop: true, fps: 10 }, build: { dur: 1, loop: false, frames: 31 } },
  // own: the marker, shown only to the owner and allies (the engine sets it)
  variants: [...C.DMG, 'own'],
};

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2;
  const S = C.stager(K);
  const hole = S.strike('hole', 0, 0.6);
  const set = S.sink('mine', 0.3, 0.55, { dy: 0.07 });
  const kit = S.pop('marker', 0.9);
  const earth = S.pop('earth', 0.6);
  K.bone('lamp', { parent: set, pos: [0.095, 0.045, 0.05] });
  // the turned earth: a low mound darker than the ground (fresh soil), with clods thrown round its edge
  const soil = M.custom({ name: 'mineEarth', color: 0x463c2c, rough: 1, layer: 'rough', bump: 2 });
  // (turned on a lathe from the rim inwards, so it faces up, its edge feathered into the ground; a cap of a large sphere was only 0.2 across and hid under
  // the dome)
  const mound = (r) => 0.026 * Math.max(0, 1 - (r / 0.31) ** 2);
  K.mesh(new THREE.LatheGeometry([[0.33, -0.004], [0.28, 0.005], [0.21, 0.014], [0.12, 0.022], [0, 0.026]].map((p) => new THREE.Vector2(p[0], p[1])), L2 ? 8 : 16), soil, { bone: earth, label: 'earth' });
  if (!L2) { const R = K.rng(7); for (let i = 0; i < (L0 ? 9 : 5); i++) { const a = i / (L0 ? 9 : 5) * Math.PI * 2 + R() * 0.5, r = 0.21 + R() * 0.07;
    K.mesh(K.ball(0.022 + R() * 0.014, 4, 2).scale(1, 0.55, 1), soil, { bone: earth, pos: [Math.cos(a) * r, mound(r) + 0.004, Math.sin(a) * r], label: 'clods' }); } }
  // the mine: a low iron dome seated in a rim of worn bright steel (the line that finds it on dark earth), the brass
  // pressure plate on top, three short prongs (LOD 0)
  const brass = M.brass({ color: 0xb8963e, rough: 0.45 });
  K.mesh(new THREE.SphereGeometry(0.165, L2 ? 8 : 14, L2 ? 2 : 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.36, 1), m.iron, { bone: set, pos: [0, 0.012, 0], unless: 'dmg4', label: 'dome' });
  K.mesh(new THREE.TorusGeometry(0.172, 0.016, L2 ? 3 : 4, L2 ? 10 : L0 ? 24 : 14).rotateX(-Math.PI / 2), m.steel, { bone: set, pos: [0, 0.014, 0], unless: 'dmg4', label: 'rim' });
  K.mesh(K.cyl(0.062, 0.066, 0.014, L2 ? 6 : 12), brass, { bone: set, pos: [0, 0.067, 0], unless: 'dmg4', label: 'plate' });
  if (L0) for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; K.mesh(K.cyl(0.004, 0.003, 0.02, 4), m.dark, { bone: set, pos: [Math.cos(a) * 0.026, 0.084, Math.sin(a) * 0.026], unless: 'dmg4', label: 'prongs' }); }
  K.mesh(K.ball(0.014, L2 ? 4 : 6, L2 ? 3 : 4), M.glow(0xffffff, 0.5, { night: 1.0, team: 1 }), { bone: 'lamp', unless: 'dmg4', label: 'lamp' });
  // the owner's marks: a ring of eight fieldstones daubed in his colour round the turned earth, and at its back a
  // stake painted in his colour with a cloth pennant and a brass knob, leaning a little. The pennant hangs square to
  // the camera's way of looking (it looks north), so it shows its face, not its edge. Both stay when the mine is
  // wrecked (its owner still wants to find the spot).
  const daub = M.paint({ color: 0xb8b2a4, team: 0.85, metal: 0, rough: 0.85 });     // (whitewash tinted to his colour)
  { const R = K.rng(11), n = L2 ? 6 : 8;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2 + (R() - 0.5) * 0.3, r = 0.33 + R() * 0.03, s = 0.048 + R() * 0.012;
      K.mesh(K.ball(s, L2 ? 4 : 6, L2 ? 2 : 3).scale(1.25, 0.6, 1), daub, { bone: kit, variant: 'own', pos: [Math.cos(a) * r, s * 0.3, Math.sin(a) * r], rot: [0, R() * 3, 0], label: 'ring' }); } }
  { const o = { bone: kit, variant: 'own', pos: [0.24, 0, -0.2], rot: [0.1, 0, -0.08], label: 'marker' };
    K.mesh(K.cyl(0.017, 0.02, 0.44, L2 ? 4 : 6).translate(0, 0.22, 0), m.paint, o);
    K.mesh(new THREE.ShapeGeometry(new THREE.Shape([[0, 0.435], [0.26, 0.39], [0.25, 0.36], [0, 0.29]].map((p) => new THREE.Vector2(...p)))), m.cloth, { ...o, side: 'double' });
    if (!L2) K.mesh(K.ball(0.022, 6, 4).translate(0, 0.445, 0), brass, o); }
  // the hole while it is dug (a dark disc and its spoil)
  K.mesh(new THREE.CircleGeometry(0.17, 10).rotateX(-Math.PI / 2), m.black, { bone: hole, pos: [0, 0.004, 0], label: 'hole' });
  if (!L2) K.mesh(new THREE.SphereGeometry(0.1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 0.7), soil, { bone: hole, pos: [0.2, 0, 0.05], label: 'spoil' });
  // scorched round the cap from 3; near ruin the cap blown off: a black pit where it was, the ring tipped out beside it
  K.mesh(new THREE.CircleGeometry(0.17, L2 ? 6 : 10).rotateX(-Math.PI / 2), m.black, { bone: earth, pos: [0, 0.016, 0], variant: 'dmg4', label: 'pit' });
  if (!L2) K.mesh(K.cyl(0.055, 0.058, 0.012, 10), brass, { bone: earth, pos: [0.16, 0.03, 0.08], rot: [1.1, 0, 0.3], variant: 'dmg4', label: 'plate thrown' });
  K.mesh(new THREE.CircleGeometry(0.29, 10).rotateX(-Math.PI / 2), m.soot, { bone: earth, pos: [0, 0.006, 0], variant: 'dmg3', label: 'scorch' });
  K.light({ bone: 'lamp', pos: [0, 0.02, 0], color: 0xffffff, team: 1, size: 0.22, day: 0.05, night: 0.7, built: [1, 1], unless: 'dmg4', curve: { idle: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}
export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  // the lamp: a short blink once a loop
  if (P.B.lamp && clip !== 'build') P.B.lamp.scale.setScalar(phase > 0.08 ? 0.6 : 1);
}
