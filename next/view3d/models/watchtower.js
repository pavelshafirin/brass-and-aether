// The Observation Tower (Brass Concord, view3d/roster/concord.md "Observation Tower"): the detector (size 2): sight 16
// over cliffs, shows cloaked units within 12, no weapon.
// A tall slim shaft of cream ashlar on a fieldstone footing, 0.8 across at its foot tapering to 0.66 under the
// gallery, its arched windows climbing with the stair inside; the iron gallery on corbelled brackets, 1.05 across,
// its rail painted in the owner's colour, a band in the owner's colour round the shaft below it; the glazed observation room; a brass drum banded in the owner's colour under
// a verdigris dome, the finial, a long pennant and a cup anemometer. At the rail the great brass telescope on its pillar,
// sweeping the field; behind the tower the little dynamo house under a lean-to of slate with a coloured band, its
// cable up the shaft to the room's lamps.
// Clips: idle (the telescope sweeps round, stops and looks, the anemometer turns, the flag flies), build (by
// progress: the footing, the shaft course by course, the gallery, the room and dome hoisted, the telescope last).
// Damage: the room's glass from 1, the telescope knocked off its pillar at 2; near ruin (4) the tower shot through two
// thirds up, the top down in the yard and the stump scorched (and the library's fires and collapse from 3).
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'watchtower', name: 'Observation Tower', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 0.85, height: 3.15,
  clips: {
    idle: { dur: 12, loop: true, fps: 12 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: C.DMG.slice(),
};

const PI = Math.PI, TAU = PI * 2;
const TX = -0.08, TZ = 0.06;                      // the tower's axis
const FH = 0.24, GY = 2.05, R0 = 0.4, R1 = 0.33;  // footing height, gallery floor, shaft radius at foot and head
const YB = 1.1;                                     // where it is shot through, near ruin
// (the room and the rail are sized for a man as the game draws its men, CREW: the rail at his thigh, the room over his
// head; no one stands on the gallery, the telescope sweeps by its own clockwork drive)
const GR = 0.525, RR = 0.3, RH = 0.6;             // gallery radius, room radius and height
const DX = 0.5, DZ = -0.48;                        // the dynamo house

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const verd = M.copper({ color: 0x5fa08a, metal: 0.35, rough: 0.55 });
  const seg = L2 ? 8 : L0 ? 24 : 14;
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.1, 0.75);
  const foot = S.sink('footing', 0.05, 0.15, { dy: FH + 0.02 });
  const shaft = S.sink('shaft', 0.15, 0.55, { dy: GY - FH + 0.05, pos: [0, FH, 0] });
  const gal = S.pop('gallery', 0.58);
  const room = S.hoist('room', 0.6, 0.72, { h: 1.0, pos: [TX, GY, TZ] });
  const dome = S.hoist('dome', 0.72, 0.85, { h: 1.0, pos: [TX, GY + RH, TZ] });
  const dyn = S.sink('dynamo', 0.2, 0.4, { dy: 0.72 });
  const kit = S.pop('kit', 0.88, 0.92);
  K.bone('scope', { parent: gal, pos: [TX, GY, TZ] });
  K.bone('anemo', { parent: dome, pos: [0.12, 0.46, 0] });

  // ---- footing and shaft: a lathe of ashlar (tile-scaled UVs), arched windows climbing round it, string courses
  const lathe = (pts, mat, bone, n = seg, o = {}) => {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * R0 * 3, pos.getY(i) * 3);
    return K.mesh(g, mat, { bone, pos: [TX, 0, TZ], ...o });
  };
  lathe([[R0 + 0.07, 0], [R0 + 0.07, FH - 0.04], [R0 + 0.02, FH]], m.fieldstone, foot, L2 ? 8 : 16, { label: 'footing' });
  // (near ruin the tower is shot through at YB: the shaft above it, the gallery, room and dome come down, a ragged
  // stump left standing, black inside, the dome and the gallery's ironwork in the yard)
  const rAt = (y) => R0 + (R1 - R0) * y / (GY - FH);
  lathe([[R0, 0], [rAt(YB), YB]], m.ashlar, shaft, seg, { label: 'shaft', pos: [TX, 0, TZ] });
  lathe([[rAt(YB), YB], [R1, GY - FH]], m.ashlar, shaft, seg, { label: 'shaft', pos: [TX, 0, TZ], unless: 'dmg4' });
  K.mesh(new THREE.CircleGeometry(rAt(YB) - 0.01, seg).rotateX(-PI / 2), m.soot, { bone: shaft, pos: [TX, YB - 0.03, TZ], variant: 'dmg4', label: 'stump' });
  if (!L2) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, th = 0.05 + ((i * 7) % 5) * 0.04; K.mesh(K.box(0.14, th, 0.05, 0), m.ashlar, { bone: shaft, pos: [TX + Math.sin(a) * (rAt(YB) - 0.02), YB + th / 2, TZ + Math.cos(a) * (rAt(YB) - 0.02)], rot: [0, a, 0], variant: 'dmg4', label: 'stump' }); }
  if (!L2) for (const y of [0.55, 1.15]) { const r = R0 + (R1 - R0) * y / (GY - FH) + 0.012; K.mesh(K.cyl(r, r, 0.04, seg, true), m.ashlar, { bone: shaft, pos: [TX, y, TZ], unless: y > YB ? 'dmg4' : undefined, label: 'string course' }); }
  // a painted band round the shaft below the gallery, as a daymark is painted on a sea tower: the owner's colour on the
  // tower's own length, seen from every side
  { const y0 = 1.3, y1 = 1.52, r0 = R0 + (R1 - R0) * y0 / (GY - FH) + 0.006, r1 = R0 + (R1 - R0) * y1 / (GY - FH) + 0.006;
    K.mesh(K.cyl(r1, r0, y1 - y0, seg, true), m.paint, { bone: shaft, pos: [TX, (y0 + y1) / 2, TZ], unless: 'dmg4', label: 'shaft band' }); }
  // the stair windows spiralling up, dark; lit at night
  for (let i = 0; i < (L2 ? 3 : 6); i++) {
    const y = 0.18 + i * (GY - FH - 0.4) / (L2 ? 2 : 5), a = i * 1.15 + 1.0, r = R0 + (R1 - R0) * y / (GY - FH) + 0.004;
    K.mesh(new THREE.PlaneGeometry(0.07, 0.15), M.lamp(K.PAL.lamp, 0.05, 1.4), { bone: shaft, pos: [TX + Math.sin(a) * r, y, TZ + Math.cos(a) * r], rot: [0, a, 0], unless: y > YB - 0.1 ? 'dmg4' : undefined, label: 'stair windows' });
  }
  // the door in a stone porch on the footing, tall enough for the men as the game draws them (about 0.95: a door to the
  // model's scale reached a Rifleman's belt)
  K.mesh(K.box(0.38, 0.72, 0.16, 0), m.ashlar, { bone: foot, pos: [TX, 0.36, TZ + R0 + 0.03], label: 'porch' });
  K.mesh(K.box(0.44, 0.05, 0.2, 0), m.ashlar, { bone: foot, pos: [TX, 0.745, TZ + R0 + 0.03], label: 'porch' });
  K.mesh(new THREE.PlaneGeometry(0.26, 0.6), m.paint, { bone: foot, pos: [TX, 0.31, TZ + R0 + 0.112], label: 'door' });
  // scorched at 4
  K.mesh(K.cyl(rAt(YB) + 0.006, R0 * 0.95 + 0.006, 0.6, L2 ? 6 : 10, true, PI * 0.2, PI * 0.7), m.soot, { bone: shaft, pos: [TX, YB - 0.3, TZ], variant: 'dmg4', label: 'scorch' });

  // ---- the gallery: corbelled iron brackets, the deck ring, the painted rail (near ruin, down in the yard)
  if (!L2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.bar([TX + Math.sin(a) * R1, GY - 0.3, TZ + Math.cos(a) * R1], [TX + Math.sin(a) * (GR - 0.03), GY - 0.02, TZ + Math.cos(a) * (GR - 0.03)], 0.03, m.dark, { bone: gal, unless: 'dmg4', label: 'brackets' }); }
  K.mesh(K.cyl(GR, GR, 0.05, seg), m.dark, { bone: gal, pos: [TX, GY - 0.025, TZ], unless: 'dmg4', label: 'gallery deck' });
  K.mesh(new THREE.RingGeometry(RR + 0.02, GR - 0.01, seg, 1).rotateX(-PI / 2), m.oak, { bone: gal, pos: [TX, GY + 0.002, TZ], unless: 'dmg4', label: 'gallery deck' });
  // an open rail: a kick plate, iron stanchions, the painted top (the keeper shows through it)
  K.mesh(K.cyl(GR, GR, 0.08, seg, true), m.dark, { bone: gal, pos: [TX, GY + 0.04, TZ], side: 'double', unless: 'dmg4', label: 'gallery rail' });
  for (let i = 0; i < (L2 ? 6 : 16); i++) { const a = (i + 0.5) / (L2 ? 6 : 16) * TAU; K.mesh(K.box(0.018, 0.3, 0.018, 0), m.dark, { bone: gal, pos: [TX + Math.sin(a) * GR, GY + 0.2, TZ + Math.cos(a) * GR], unless: 'dmg4', label: 'gallery rail' }); }
  // the owner's colour where a lighthouse keeper paints his: the rail's broad top, the fascia round the deck's edge,
  // the drum under the dome and the flag (the shaft is stone, the brackets iron)
  K.mesh(new THREE.RingGeometry(GR - 0.06, GR + 0.015, seg, 1).rotateX(-PI / 2), m.paint, { bone: gal, pos: [TX, GY + 0.365, TZ], unless: 'dmg4', label: 'gallery rail' });
  K.mesh(K.cyl(GR + 0.015, GR + 0.015, 0.06, seg, true), m.paint, { bone: gal, pos: [TX, GY + 0.335, TZ], side: 'double', unless: 'dmg4', label: 'gallery rail' });
  K.mesh(K.cyl(GR + 0.01, GR + 0.01, 0.1, seg, true), m.paint, { bone: gal, pos: [TX, GY - 0.05, TZ], unless: 'dmg4', label: 'gallery fascia' });
  K.mesh(K.cyl(GR, GR, 0.16, L2 ? 4 : 8, true, 0, PI * 1.1), m.dark, { bone: kit, pos: [TX + 0.35, 0.08, TZ + 0.7], rot: [1.4, 0.5, 0], side: 'double', variant: 'dmg4', label: 'rail fallen' });
  // the dome, come down whole in the yard
  K.mesh(new THREE.SphereGeometry(RR + 0.01, L2 ? 8 : 16, L2 ? 3 : 6, 0, TAU, 0, PI / 2).scale(1, 0.85, 1), verd, { bone: kit, pos: [TX - 0.55, 0.12, TZ + 0.45], rot: [0.3, 0, 1.9], variant: 'dmg4', label: 'dome fallen' });
  // ---- the room: glazing bars, glass (broken from 1), a sill; the drum with its band; the dome
  K.mesh(K.cyl(RR, RR, RH, L2 ? 8 : 16, true), m.glass, { bone: room, pos: [0, RH / 2, 0], unless: 'dmg1', label: 'room glass' });
  K.mesh(K.cyl(RR - 0.03, RR - 0.03, RH, L2 ? 8 : 12, true), m.black, { bone: room, pos: [0, RH / 2, 0], side: 'double', unless: 'dmg4', label: 'room inside' });
  if (!L2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.mesh(K.box(0.02, RH, 0.02, 0), m.dark, { bone: room, pos: [Math.sin(a) * RR, RH / 2, Math.cos(a) * RR], unless: 'dmg4', label: 'glazing bars' }); }
  K.mesh(K.cyl(RR + 0.02, RR + 0.02, 0.05, L2 ? 8 : 16), m.brass, { bone: dome, pos: [0, 0.025, 0], unless: 'dmg4', label: 'drum' });
  K.mesh(K.cyl(RR + 0.025, RR + 0.025, 0.12, L2 ? 8 : 16, true), m.paint, { bone: dome, pos: [0, 0.11, 0], side: 'double', unless: 'dmg4', label: 'drum band' });
  K.mesh(new THREE.SphereGeometry(RR + 0.01, L2 ? 8 : 16, L2 ? 3 : 6, 0, TAU, 0, PI / 2).scale(1, 0.85, 1), verd, { bone: dome, pos: [0, 0.17, 0], unless: 'dmg4', label: 'dome' });
  K.mesh(K.cyl(0.012, 0.008, 0.3, 5), m.brass, { bone: dome, pos: [0, 0.56, 0], unless: 'dmg4', label: 'finial' });
  // a long pennant in the owner's colour from the dome's staff (a flag's emblem is lost at this height; its length is not)
  C.banner(K, dome, { kind: 'flag', pennant: true, pole: 0.5, w: 0.8, h: 0.2, segments: 5, pos: [-0.12, 0.38, 0], unless: 'dmg4', name: 'flag' });
  // the cup anemometer, turning
  K.mesh(K.box(0.01, 0.12, 0.01, 0), m.dark, { bone: dome, pos: [0.12, 0.4, 0], unless: 'dmg4', label: 'anemometer' });
  if (!L2) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; K.mesh(K.box(0.1, 0.006, 0.006, 0).translate(0.05, 0, 0), m.dark, { bone: 'anemo', rot: [0, a, 0], unless: 'dmg4', label: 'anemometer' }); K.mesh(K.ball(0.016, 6, 4), m.brass, { bone: 'anemo', pos: [Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1], unless: 'dmg4', label: 'anemometer' }); }

  // ---- the telescope on its pillar at the rail, sweeping (knocked off at 2)
  K.mesh(K.cyl(0.03, 0.04, 0.48, 6), m.dark, { bone: 'scope', pos: [0, 0.24, GR - 0.14], unless: 'dmg2', label: 'telescope' });
  // (its clockwork drive: a brass-banded drum at the pillar's foot that walks it round the gallery on a rack)
  K.mesh(K.cyl(0.065, 0.07, 0.1, L2 ? 6 : 10), m.dark, { bone: 'scope', pos: [0, 0.05, GR - 0.14], unless: 'dmg2', label: 'telescope drive' });
  if (!L2) K.mesh(K.cyl(0.072, 0.072, 0.02, 10, true), m.brass, { bone: 'scope', pos: [0, 0.085, GR - 0.14], unless: 'dmg2', label: 'telescope drive' });
  K.mesh(K.cyl(0.035, 0.05, 0.5, L2 ? 6 : 10).rotateX(PI / 2 - 0.12), m.brass, { bone: 'scope', pos: [0, 0.52, GR - 0.02], unless: 'dmg2', label: 'telescope' });
  if (!L2) K.mesh(K.cyl(0.052, 0.052, 0.04, 10).rotateX(PI / 2 - 0.12), m.dark, { bone: 'scope', pos: [0, 0.55, GR + 0.2], unless: 'dmg2', label: 'telescope' });
  K.mesh(K.cyl(0.035, 0.05, 0.5, L2 ? 6 : 10).rotateZ(PI / 2), m.brass, { bone: kit, pos: [TX + 0.3, 0.05, TZ + 0.62], rot: [0, 0.5, 0], variant: 'dmg2', label: 'telescope fallen' });

  // ---- the dynamo house: brick, a lean-to of slate with the owner's band, its cable up the shaft
  C.block(K, dyn, { w: 0.58, d: 0.5, h: 0.5, pos: [DX, 0, DZ], strings: [], cornice: false, name: 'dyn', flat: ['front', 'back', 'left', 'right'],
    front: [{ kind: 'door', x: 0.1, y: 0, w: 0.16, h: 0.36, fill: { type: 'ledged' } }], back: [], left: [], right: [{ kind: 'window', x: 0, y: 0.18, w: 0.14, h: 0.18 }] });
  C.roof(K, dyn, { type: 'leanto', pattern: 'band', w: 0.64, d: 0.56, pitch: 22, pos: [DX, 0.5, DZ], gutters: false, rot: [0, PI, 0], name: 'dynRoof' });
  if (!L2) b.bar([DX - 0.29, 0.45, DZ + 0.1], [TX + 0.3, 0.6, TZ - 0.2], 0.01, m.dark, { bone: dyn, label: 'cable' });
  if (!L2) b.bar([TX + 0.29, 0.6, TZ - 0.17], [TX + R1 * 0.85, GY - 0.3, TZ - R1 * 0.6], 0.01, m.dark, { bone: shaft, label: 'cable' });
  C.lampG(K, kit, { pos: [-0.62, 0, 0.62], size: 'small', name: 'lamp' });
  if (!L2) C.crate(K, kit, { pos: [0.6, 0, 0.2], name: 'crate' });

  // ---- construction
  C.site(K, site, { what: 'strings', w: 1.0, d: 1.0, pos: [TX, 0, TZ], name: 'strings' });
  C.site(K, site, { what: 'pallet', pos: [0.55, 0, 0.45], name: 'pallet' });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; C.scaffoldScreen(K, scaf, { w: 0.9, h: GY, pos: [TX + Math.sin(a) * 0.52, 0, TZ + Math.cos(a) * 0.52], rot: [0, a, 0], lift: 0.5, decks: i === 0, name: 'scaf' + i }); }

  // ---- lights and emitters
  K.light({ bone: room, pos: [0, RH / 2, 0], color: K.PAL.lamp, size: 1.0, day: 0.05, night: 1.2, built: [1, 1], unless: 'dmg1', label: 'room' });
  K.light({ bone: shaft, pos: [TX, 1.0, TZ + 0.3], color: K.PAL.lamp, size: 0.4, day: 0, night: 0.5, built: [1, 1], label: 'stair' });
  K.light({ bone: dyn, pos: [DX - 0.3, 0.3, DZ], color: 0xbcd4ff, size: 0.35, day: 0.05, night: 0.6, flicker: 0.5, built: [1, 1], label: 'dynamo' });
  K.emit('hurtsmoke', { bone: shaft, pos: [TX, YB, TZ], rate: 1.5, life: 3, size: [0.08, 0.4], damage: [0.6, 1] });
  K.emit('sparks', { bone: dyn, pos: [DX - 0.3, 0.45, DZ + 0.1], rate: 3, damage: [0.6, 1], life: 0.2, size: [0.01, 0.02], color: 0xcfe0ff, label: 'shorting dynamo' });
  C.plot(K, 'root', { stager: S, size: 2, ground: 'flags', edge: 'kerb', gate: 0, edgeBone: kit, flag: false, name: 'plot' });
  C.ruin(K, 'root', { size: 2, fires: [[TX, GY + 0.2, TZ], [DX, 0.6, DZ], [TX, FH + YB, TZ]], floor: [FH + YB - 0.02, undefined, FH + YB - 0.02], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, build = clip === 'build';
  C.waveFlags(P, ['flag'], build ? 0 : phase, 4);
  // the telescope sweeps once round a loop in four turns, stopping to look between them
  if (B.scope && !build) { const k = phase * 4, i = Math.floor(k), f = k - i, e = f < 0.6 ? 0 : (f - 0.6) / 0.4; B.scope.rotation.y = (i + e * e * (3 - 2 * e)) * TAU / 4; }
  if (B.anemo) B.anemo.rotation.y = -phase * TAU * 12;
}
