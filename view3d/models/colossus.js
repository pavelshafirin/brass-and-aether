// Cinder Colossus (the Cinder Combine, co-op mission 2, the Siege of Bellwether): the mission's boss and the largest
// thing on any map. A land dreadnought: the biggest siege engine an industrial war-state could drag to a fortress.
// Its hull rides on four great track units, one at each corner, each hung from the hull on a cast bogie column with
// a king-pin drum and a suspension ram, so each unit rocks over the ground on its own. On the hull, bow to stern:
// the plough-ram with the two furnace vents that blow the bow furnace's fire at anything close (the data's Furnace
// Vents at (2.3, +-0.3) tiles); the Great Bombard, a long hooped siege gun with a muzzle brake on a traversing armoured
// barbette (`aim`), fed by a shell derrick beside it; the conning tower; the furnace house, the machine's heart, its
// fireboxes glowing through the doors and louvres, with three tall banded stacks belching smoke and cinders and the
// flak battery on its roof (`aim2`, at (-1.5, 0)); catwalks round it; the slag hopper at the stern dribbling glowing
// slag, and the stolen aether tank with its conduits glowing along the deck. The autocannon sponsons (`aim0` port,
// `aim1` starboard) hang off the hull's flanks between the bogies at the data's mounts (0.35, -+1.15).
//
// The modules (the Siege's SIEGE_MODULES, sim_bundle.js coop_siege.js section) are variant bits of the same names,
// set from the snapshot by game.js (siegeModules: e.variants), each with its own guns, emitters and lights:
//   * mortars: a lattice ranging mast at the stern's port corner with a sweeping rangefinder, and a tub of three
//     siege mortars on the stern deck (`aim5`; weapon 5 at (-1.95, 0.55));
//   * skirts: riveted armour skirts hung over the outer side of every track unit, and a casemate gun on each flank
//     firing broadside (weapons 6 and 7 at (-0.55, -+1.45));
//   * rockets: two rocket boxes on a trainable mount on the conning tower's roof (`aim8`; weapon 8 at (-0.45, 0));
//   * arc: an aether arc coil on the port deck: an insulator column, a glowing aether vessel in its cage, copper
//     windings and a turning toroid (weapon 9 at (-0.35, -0.95));
//   * ward: a gnarled Court heart-tree caged in iron on the starboard deck, its heart glowing, chained down;
//   * censer: a great pierced blight censer swinging on chains from a jib over the stern, smoking green.
// The Combine's grim colours: slag-grey and black cast iron, rust and soot, the owner's colour (Combine orange) on the
// hazard bands, the stacks' bands, the gun's hoops and the skirts' chevrons; ember light from every firebox and seam.
// No crew shows anywhere.
//
// Clips: `idle` (the hull breathing on its suspension, the censer swinging, the mast's optic sweeping, the coil's
// ring turning, the heart beating); `walk` (by distance: each bogie rocks over the ground, out of step with the others,
// the hull sways and bobs; the tracks run by the trackL / trackR channels); `attack` (4.2 s, the shot at 0: the barrel
// slams back, the whole hull rocks back on its suspension and settles, the barrel runs out, the derrick's hook lifts
// the next shell); `death` (4.5 s: boilers burst, a stack is blown off and the others topple, the furnace house
// slumps, the front port bogie gives way and the hull drops nose-first onto it, the gun droops, the mast falls; the
// wreck burns; hit 0.52, when the hull strikes the ground).
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const bump = (p, a, b) => (p <= a || p >= b ? 0 : Math.sin(PI * (p - a) / (b - a)));

// ------------------------------------------------------------------ dimensions (model units; drawn 1.15 x as tiles)
const TX = 1.30, TW = 0.62, TZ = 1.08;                          // track units: centre x, width, centre z (+-)
const TRK = { length: 1.5, width: TW, sprocket: 0.25, idler: 0.21, wheels: 4, wheel: 0.15, rollers: 1, thick: 0.06, pitch: 0.1 };
const RIG = C.trackRig(TRK), WRAP = 64;
const BY = 0.44;                                                // bogie pivot height (the king-pin drum's axis)
const BEL = 0.44, HF = 1.06, DK = 1.80;                         // belly, the upper hull's foot, the deck
const HL = 2.05, HWL = 0.84, HWU = 1.56;                        // hull half length, lower hull half width, upper hull half width
const BAR = [0, DK + 0.2, 0.95], TRN = [0, 0.5, 0.12];          // the barbette's turntable; the trunnions in it
const FH = { z0: -0.42, z1: -1.50, x: 0.74, top: 3.15 };         // the furnace house
const STK = [[-0.40, -1.0, 2.15], [0.0, -0.78, 2.35], [0.40, -1.0, 2.05]];   // stacks: x, z, height above the roof
const SPON = [1.62, 1.42, 0.30];                                // sponsons (x, y, z)
const FLK = [0, FH.top, -1.30];                                 // flak battery
const MOR = [-0.48, DK, -1.74], MAST = [0.98, DK, -1.80];        // the mortar tub, the ranging mast's foot
const ROK = [0, 3.5, -0.34], ROK_UP = 0.06;                       // the rocket mount on the conning tower's roof, raised
// ROK_UP on its pedestal: the simulation trains it all round, and level with the roof the boxes' low back ends ran
// 3 cm into the roof's fittings when trained abeam and astern
const COIL = [0.98, DK, -0.30], CAGE = [-1.10, DK, -0.98];        // the arc coil, the heart cage
const JIB = [0.26, 3.0, -2.48];                                 // the censer's swivel at the jib's end
const BOGIES = [['FL', 1, 1], ['FR', -1, 1], ['RL', 1, -1], ['RR', -1, -1]];
export const MODULES = ['mortars', 'skirts', 'rockets', 'arc', 'ward', 'censer'];

export const meta = {
  id: 'colossus', name: 'Cinder Colossus', kind: 'unit', faction: 'combine', class: 'giant', radius: 2.4, height: 5.5,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 48, dist: 2.4 },
    attack: { dur: 4.2, loop: true, fps: 20, hit: 0 },
    death: { dur: 4.5, loop: false, fps: 24, hit: 0.52 },
  },
  aim: [{ bone: 'barbette', share: 1 }],
  drivers: [{ bone: 'sponson_p', channel: 'aim0', axis: [0, 1, 0], rate: 1 }, { bone: 'sponson_s', channel: 'aim1', axis: [0, 1, 0], rate: 1 },
    { bone: 'flak', channel: 'aim2', axis: [0, 1, 0], rate: 1 }, { bone: 'mortars', channel: 'aim5', axis: [0, 1, 0], rate: 1 },
    { bone: 'rockets', channel: 'aim8', axis: [0, 1, 0], rate: 1 }],
  channels: ['aim', 'aim0', 'aim1', 'aim2', 'aim5', 'aim8', 'trackL', 'trackR'],
  variants: MODULES.slice(),
  trackWidth: 2 * TX, treadRate: RIG.rep, trackWrap: WRAP,
};
for (const [S, sd] of BOGIES) {
  const ch = sd > 0 ? 'trackL' : 'trackR', pre = 'trk' + S + '.';
  meta.drivers.push({ bone: pre + 'sprocket', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rs }, { bone: pre + 'idler', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.ri });
  for (let i = 0; i < RIG.n; i++) meta.drivers.push({ bone: pre + 'wheel' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rw });
  for (let i = 0; i < RIG.rl.length; i++) meta.drivers.push({ bone: pre + 'roller' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rr });
}

// ------------------------------------------------------------------ motion
const AD = meta.clips.attack.dur, DD = meta.clips.death.dur, HIT = meta.clips.death.hit;
function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { hy: 0, hp: 0, hr: 0, bog: [0, 0, 0, 0], recoil: 0, flash: 0, el: 0, hook: 0, swing: 0.06 * Math.sin(t * TAU / 3), sweep: 0.6 * Math.sin(t * TAU / 6), spin: t * TAU / 6, beat: 0 };
  if (clip === 'idle') {
    s.hy = 0.006 * Math.sin(t * TAU / 3); s.hp = 0.003 * Math.sin(t * TAU / 6 + 1);
    s.beat = Math.pow(Math.max(0, Math.sin(t * TAU / 1.5)), 6);
  } else if (clip === 'walk') {
    // each bogie rides its own bumps (out of step), the hull follows the mean of the four, a little late
    const p = phase * TAU;
    s.bog = [0.035 * Math.sin(p + 0.3), 0.03 * Math.sin(p * 2 + 2.1), 0.035 * Math.sin(p + 3.6), 0.03 * Math.sin(p * 2 + 4.8)];
    s.hp = 0.008 * Math.sin(p + 1.2); s.hr = 0.006 * Math.sin(p * 2 + 0.6); s.hy = 0.008 * Math.sin(p * 2) + 0.003 * Math.sin(p * 9);
    s.swing = 0.1 * Math.sin(p + 0.8); s.sweep = 0.6 * Math.sin(p); s.spin = p * 2; s.beat = Math.pow(Math.max(0, Math.sin(p * 3)), 6);
  } else if (clip === 'attack') {
    const u = phase * AD;
    s.recoil = u < 0.06 ? u / 0.06 : u < 0.35 ? 1 : 1 - smooth((u - 0.35) / 1.1);
    s.flash = u < 0.12 ? 1 - u / 0.12 : 0;
    // the hull is thrown back on its suspension (bow up) and rocks to rest; the bogies' springs take it
    s.hp = -0.045 * Math.exp(-u * 2.2) * Math.cos(u * 5.5) * smooth(u / 0.05);
    s.hy = -0.03 * Math.exp(-u * 3) * smooth(u / 0.05);
    s.el = 0.05 * Math.exp(-u * 4) * smooth(u / 0.04);
    s.hook = bump(u / AD, 0.4, 0.95);
    s.swing += 0.08 * Math.exp(-u * 1.5) * Math.sin(u * 4);
    s.spin = t * TAU / 6;
  }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.hull.position.y += s.hy; B.hull.rotation.set(s.hp, 0, s.hr);
  BOGIES.forEach(([S], i) => { B['bog' + S].rotation.x = s.bog[i]; });
  B.bomb.rotation.x -= 0.1 + s.el;                               // (the bombard rides a little raised, a siege gun's lay)
  B.barrel.position.z -= 0.55 * s.recoil;
  B.bflash.scale.setScalar(Math.max(1e-4, s.flash));
  B.hook.position.y += 0.55 * s.hook;
  B.censer.rotation.set(s.swing, 0, 0.6 * s.swing);
  B.optic.rotation.y = s.sweep;
  B.ring.rotation.y = s.spin;
  B.heart.scale.setScalar(1 + 0.08 * s.beat);
  if (clip === 'death') {
    const k = phase, T = k * DD;
    // a boiler bursts: the middle stack is blown up and away and falls off the hull, the other two topple outboard
    const up = clamp((T - 0.25) / 1.4);
    B.stk1.position.y += 2.6 * 4 * up * (1 - up) - 1.2 * smooth((T - 1.2) / 0.5); B.stk1.position.z -= 1.6 * up; B.stk1.rotation.set(-2.2 * up, 0, 0.8 * up);
    if (T > 1.9) B.stk1.scale.setScalar(1e-4);
    B.stk0.rotation.z = -1.25 * smooth((T - 0.6) / 1.0); B.stk2.rotation.z = 1.15 * smooth((T - 0.9) / 1.1);
    // the furnace house slumps and leans aft; the flak is thrown askew
    const sl = smooth((T - 0.5) / 1.6);
    B.furnace.position.y -= 0.35 * sl; B.furnace.rotation.x = -0.16 * sl; B.furnace.rotation.z = 0.06 * sl;
    B.flak.rotation.z += 0.5 * smooth((T - 0.35) / 0.5);
    // the front port bogie gives way: the hull drops onto it nose first and lists to port, bounces once and lies
    const fall = smooth((T - 1.2) / (HIT * DD - 1.2)), bnc = T > HIT * DD ? 0.04 * Math.sin(PI * clamp((T - HIT * DD) / 0.4)) : 0;
    B.bogFL.rotation.z = 0.35 * fall; B.bogFL.position.y -= 0.18 * fall;
    B.hull.position.y -= 0.36 * fall - bnc; B.hull.rotation.x += 0.07 * fall; B.hull.rotation.z += 0.055 * fall;
    B.bomb.rotation.x = 0.16 * smooth((T - 1.0) / 1.2);
    B.barbette.rotation.y += 0.35 * smooth((T - 1.4) / 1.0);
    // the ranging mast and the arc coil fall over the side, the censer drops off its chains
    B.mast.rotation.z = -2.05 * smooth((T - 1.3) / 1.2) * smooth((T - 1.3) / 1.2);   // (to the ground beside the hull)
    B.coil.rotation.z = 1.2 * smooth((T - 1.6) / 1.0);
    B.censer.position.y -= 1.9 * smooth((T - 0.8) / 0.6); B.censer.rotation.x = 0.8 * smooth((T - 0.8) / 0.8);
    B.cage.rotation.x = -0.25 * smooth((T - 1.8) / 0.8);
  }
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // (values set for the game camera: light weathered plate on the upper surfaces it sees, mid-grey flanks, a bright
  // gun-steel barrel, brass and pale paint for the lines, so that it reads as one machine by day, dusk and night)
  const slag = M.plate({ color: 0x66625a, metal: 0.35, rough: 0.76 }), cast = M.iron({ color: 0x56514b, metal: 0.5, rough: 0.7, bump: 1.4 });
  const deck = M.plate({ color: 0x7f7a6d, metal: 0.25, rough: 0.82 }), gunSteel = M.steel({ color: 0x9aa0a4, metal: 0.85, rough: 0.35 });
  const pale = M.paint(0xe2ddd0, { metal: 0, rough: 0.6 }), brass = m.brass;
  const dark = m.dark, steel = m.steel, tc = m.platePaint, soot = M.soot({ color: 0x1c1a18 });
  const rust = M.plate({ color: 0x6a3a22, metal: 0.25, rough: 0.85 }), copper = m.copper, edge = M.steel({ color: 0xb8b4aa, metal: 0.9, rough: 0.3 });
  const ember = M.glow(0xff6a20, 2.2, { night: 4.5, flicker: 0.5 }), slagGlow = M.glow(0xff4a10, 1.8, { night: 3.8, flicker: 0.35 });
  const flash = M.glow(0xffb060, 3.4, { ao: 0 }), arcLamp = M.lamp(0xe6f2ff, 0.4, 3.5), slit = M.lamp(0xffa050, 0.6, 2.6, { color: 0x1a0c06 });
  const aether = M.glow(0x4fe6d8, 1.5, { night: 3.4, flicker: 0.15 }), bore = M.custom({ name: 'bore', color: 0x080605, rough: 1 });
  const bark = M.bark({ color: 0x4a3a2c }), heartGlow = M.glow(0xb8ff6a, 2.2, { night: 4, flicker: 0.3 }), vein = M.glow(0x8cff50, 1.2, { night: 3, flicker: 0.3 });
  const blightGlow = M.glow(0xa8d040, 1.6, { night: 3.2, flicker: 0.45 }), verd = M.copper({ color: 0x5a7a5a, metal: 0.5, rough: 0.7 }), porcelain = M.bone({ color: 0xe8e2d0, rough: 0.35 });
  const PLATE = new Set([slag, rust, deck]);
  const add = (P, g, mat, t = {}) => P.add(g, mat, { uv: PLATE.has(mat) ? 2.2 : false, ...t });
  const box = (P, w, h, d, mat, pos, rot, t = {}) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot, ...t });
  const cyl = (P, r1, r2, h, n, mat, pos, rot, t = {}) => add(P, K.cyl(r1, r2, h, seg(n, t.min || 4), t.open), mat, { pos, rot, ...t });
  const rod = (P, a, b, r, mat, t = {}) => P.rod(a, b, r, mat, { seg: L2 ? 3 : lod === 1 ? Math.min(4, t.n || 5) : t.n || 5, ...t });
  const flat = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));

  // ================================================================ bones
  K.bone('hull', { pos: [0, 1.0, 0] });
  const hb = (p) => [p[0], p[1] - 1.0, p[2]];                    // a point in the model's frame as the hull's
  for (const [S, sx, sz] of BOGIES) K.bone('bog' + S, { pos: [sx * TX, BY, sz * TZ] });
  K.bone('barbette', { parent: 'hull', pos: hb(BAR) });
  K.bone('bomb', { parent: 'barbette', pos: TRN });
  K.bone('barrel', { parent: 'bomb' });
  K.bone('bflash', { parent: 'barrel', pos: [0, 0, 2.62] });
  K.bone('hook', { parent: 'hull', pos: hb([0.72, DK + 0.25, 0.05]) });
  K.bone('sponson_p', { parent: 'hull', pos: hb(SPON) });
  K.bone('sponson_s', { parent: 'hull', pos: hb([-SPON[0], SPON[1], SPON[2]]) });
  K.bone('furnace', { parent: 'hull', pos: hb([0, DK, (FH.z0 + FH.z1) / 2]) });
  const fh = (p) => [p[0], p[1] - DK, p[2] - (FH.z0 + FH.z1) / 2];   // a point in the model's frame as the furnace house's
  STK.forEach(([x, z], i) => K.bone('stk' + i, { parent: 'furnace', pos: fh([x, FH.top, z]) }));
  K.bone('flak', { parent: 'furnace', pos: fh(FLK) });
  K.bone('flak_guns', { parent: 'flak', pos: [0, 0.32, 0.06] });
  K.bone('mortars', { parent: 'hull', pos: hb(MOR) });
  K.bone('mast', { parent: 'hull', pos: hb(MAST) });
  K.bone('optic', { parent: 'mast', pos: [0, 3.72, 0] });
  K.bone('rockets', { parent: 'hull', pos: hb(ROK) });
  K.bone('coil', { parent: 'hull', pos: hb(COIL) });
  K.bone('ring', { parent: 'coil', pos: [0, 1.72, 0] });
  K.bone('cage', { parent: 'hull', pos: hb(CAGE) });
  K.bone('heart', { parent: 'cage', pos: [0, 0.62, 0] });
  K.bone('censer', { parent: 'furnace', pos: fh(JIB) });

  // ================================================================ the four track units and their bogies
  for (const [S, sx, sz] of BOGIES) {
    C.unitTrack(K, 'bog' + S, { ...TRK, side: sx, name: 'trk' + S, pos: [0, -BY, 0], color: 0x7a756c });
    const Bg = C.part(K, 'bog' + S, {}, 'bogie' + S);
    // the bogie's frame over the unit: a deep cast girder along it, the king-pin drum on top (its axle across, the
    // unit rocks about it), the column rising to the hull, a suspension ram either side of the drum
    box(Bg, 0.3, 0.16, 1.3, cast, [0, RIG.ytop - BY + 0.1, 0]);
    if (!L2) box(Bg, 0.31, 0.02, 1.31, edge, [0, RIG.ytop - BY + 0.18, 0]);
    cyl(Bg, 0.2, 0.2, 0.42, 14, cast, [0, 0.0 + RIG.ytop - BY + 0.27, 0], [0, 0, PI / 2], { min: 6 });
    if (!L2) cyl(Bg, 0.1, 0.1, 0.5, 10, steel, [0, RIG.ytop - BY + 0.27, 0], [0, 0, PI / 2]);
    add(Bg, C.hull(THREE, [[0.17, RIG.ytop - BY + 0.27, 0.22], [-0.17, RIG.ytop - BY + 0.27, 0.22], [0.17, RIG.ytop - BY + 0.27, -0.22], [-0.17, RIG.ytop - BY + 0.27, -0.22],
      [0.14, HF - BY + 0.05, 0.16], [-0.14, HF - BY + 0.05, 0.16], [0.14, HF - BY + 0.05, -0.16], [-0.14, HF - BY + 0.05, -0.16]]), cast);
    if (!L2) for (const dz of [-0.5, 0.5]) {
      rod(Bg, [0, RIG.ytop - BY + 0.18, dz], [0, HF - BY - 0.02, dz * 0.45], 0.06, dark, { n: 8 });
      rod(Bg, [0, RIG.ytop - BY + 0.18, dz], [0, RIG.ytop - BY + 0.36, dz * 0.82], 0.035, edge, { n: 6 });
    }
    // the owner's band on the girder's outer face; mud on the frame
    if (!L2) box(Bg, 0.01, 0.07, 1.1, tc, [sx * 0.152, RIG.ytop - BY + 0.1, 0]);
    // ---- the skirts module: a riveted armour skirt over the unit's outer side, chevrons in the owner's colour
    const sk = { variant: 'skirts' };
    box(Bg, 0.05, 0.62, 1.95, slag, [sx * (TW / 2 + 0.06), 0.36, 0], null, sk);
    box(Bg, 0.07, 0.07, 1.97, edge, [sx * (TW / 2 + 0.07), 0.68, 0], null, sk);
    if (!L2) for (const dz of [-0.6, 0, 0.6]) add(Bg, flat([[-0.16, -0.12], [0, 0.04], [0.16, -0.12], [0.16, 0.0], [0, 0.16], [-0.16, 0.0]]), tc, { pos: [sx * (TW / 2 + 0.088), 0.34, dz], rot: [0, sx * PI / 2, 0], ...sk });
    if (L0) for (const dz of [-0.9, -0.45, 0, 0.45, 0.9]) for (const dy of [0.12, 0.6]) add(Bg, K.ball(0.018, 4, 3), dark, { pos: [sx * (TW / 2 + 0.09), dy, dz], ...sk });
  }

  // ================================================================ the hull
  const Hu = C.part(K, 'hull', { pos: [0, -1.0, 0] }, 'body');
  // the lower hull between the track units, battered at bow and stern; the belly plate
  add(Hu, C.hull(THREE, [[HWL, BEL, 1.75], [-HWL, BEL, 1.75], [HWL, BEL, -1.85], [-HWL, BEL, -1.85], [HWL, HF + 0.05, 2.0], [-HWL, HF + 0.05, 2.0], [HWL, HF + 0.05, -2.0], [-HWL, HF + 0.05, -2.0]]), slag);
  // the upper hull over the tracks: sloped glacis at the bow, flared sides, stern square
  add(Hu, C.hull(THREE, [[HWU - 0.08, HF, 2.12], [-HWU + 0.08, HF, 2.12], [HWU - 0.08, HF, -HL], [-HWU + 0.08, HF, -HL],
    [HWU, DK, 1.52], [-HWU, DK, 1.52], [HWU, DK, -HL + 0.02], [-HWU, DK, -HL + 0.02], [HWU - 0.3, DK, 1.7], [-HWU + 0.3, DK, 1.7]]), slag);
  // the deck plating (a hair proud, sooted down the middle), the belt along the sides lit from inside at its seam
  add(Hu, C.hull(THREE, [[HWU - 0.03, DK, 1.5], [-HWU + 0.03, DK, 1.5], [HWU - 0.03, DK, -HL + 0.05], [-HWU + 0.03, DK, -HL + 0.05], [HWU - 0.32, DK, 1.66], [-HWU + 0.32, DK, 1.66],
    [HWU - 0.03, DK + 0.025, 1.5], [-HWU + 0.03, DK + 0.025, 1.5], [HWU - 0.03, DK + 0.025, -HL + 0.05], [-HWU + 0.03, DK + 0.025, -HL + 0.05], [HWU - 0.32, DK + 0.025, 1.66], [-HWU + 0.32, DK + 0.025, 1.66]]), deck);
  if (!L2) box(Hu, 1.2, 0.004, 3.3, soot, [0, DK + 0.028, -0.2]);
  for (const sx of [1, -1]) {
    box(Hu, 0.06, 0.16, 4.0, pale, [sx * (HWU + 0.01), DK - 0.1, -0.05]);
    box(Hu, 0.02, 0.025, 3.9, ember, [sx * (HWU + 0.045), DK - 0.18, -0.05]);
    // hazard chevrons in the owner's colour along the upper hull's flank, buttress ribs between them
    for (const z of [-1.55, -0.75, 1.0, 1.65]) {
      add(Hu, flat([[-0.2, -0.16], [0, 0.04], [0.2, -0.16], [0.2, 0.0], [0, 0.2], [-0.2, 0.0]]), tc, { pos: [sx * (HWU - 0.035 + 0.02), (HF + DK) / 2 - 0.02, z], rot: [0, sx * PI / 2, 0.0] });
    }
    if (!L2) for (const z of [-1.95, -1.15, -0.35, 1.35]) box(Hu, 0.06, DK - HF - 0.06, 0.1, cast, [sx * (HWU - 0.02), (HF + DK) / 2 - 0.01, z], [0, 0, sx * 0.09]);
    // vision slits and gun ports along the upper hull, dark by day and lit at night
    if (!L2) for (const z of [-1.55, -0.75, 1.0]) box(Hu, 0.02, 0.035, 0.22, slit, [sx * (HWU - 0.0), DK - 0.25, z]);
    if (L0) for (let k = 0; k < 18; k++) add(Hu, K.ball(0.02, 4, 3), brass, { pos: [sx * (HWU + 0.045), DK - 0.03, -1.95 + k * 0.22] });
    // the bogies' sockets under the upper hull: a cast boss for each column
    if (!L2) for (const sz of [1, -1]) cyl(Hu, 0.24, 0.27, 0.12, 12, cast, [sx * TX, HF - 0.05, sz * TZ], null, { min: 6 });
  }
  // ---- the bow: the plough-ram between the front units, the bow furnace behind its grate, the two vents
  add(Hu, C.hull(THREE, [[0.72, 0.16, 2.33], [-0.72, 0.16, 2.33], [0.78, 0.6, 2.25], [-0.78, 0.6, 2.25], [0.8, 0.2, 1.8], [-0.8, 0.2, 1.8], [0.84, 1.0, 2.05], [-0.84, 1.0, 2.05], [0, 0.4, 2.42]]), cast);
  if (!L2) for (const sx of [-1, 1]) add(Hu, C.hull(THREE, [[sx * 0.05, 0.16, 2.36], [sx * 0.72, 0.16, 2.33], [sx * 0.05, 0.3, 2.43], [sx * 0.74, 0.3, 2.31], [sx * 0.05, 0.22, 2.3], [sx * 0.72, 0.22, 2.25]]), edge);
  box(Hu, 0.86, 0.36, 0.04, dark, [0, 1.25, 2.08], [-0.45, 0, 0]);
  box(Hu, 0.78, 0.28, 0.02, ember, [0, 1.25, 2.065], [-0.45, 0, 0]);
  if (!L2) for (let k = 0; k < 7; k++) box(Hu, 0.025, 0.3, 0.03, dark, [-0.33 + k * 0.11, 1.25, 2.1], [-0.45, 0, 0]);
  for (const sx of [1, -1]) {
    cyl(Hu, 0.08, 0.13, 0.42, 10, dark, [sx * 0.26, 0.98, 2.2], [PI / 2, 0, -sx * 0.45], { min: 5 });
    if (!L2) cyl(Hu, 0.07, 0.07, 0.02, 10, ember, [sx * 0.35, 0.98, 2.4], [PI / 2, 0, -sx * 0.45], { min: 5 });
  }
  // ---- the stern: the slag hopper with its chute and a glowing dribble, the aether tank, the stern lamps
  add(Hu, C.hull(THREE, [[0.5, 1.0, -HL], [-0.5, 1.0, -HL], [0.5, 1.6, -HL], [-0.5, 1.6, -HL], [0.36, 1.05, -2.28], [-0.36, 1.05, -2.28], [0.4, 1.6, -2.22], [-0.4, 1.6, -2.22]]), cast);
  box(Hu, 0.5, 0.025, 0.12, slagGlow, [0, 1.6, -2.18]);
  add(Hu, C.hull(THREE, [[0.18, 1.05, -2.2], [-0.18, 1.05, -2.2], [0.12, 0.62, -2.36], [-0.12, 0.62, -2.36], [0.18, 1.0, -2.3], [-0.18, 1.0, -2.3], [0.12, 0.6, -2.44], [-0.12, 0.6, -2.44]]), dark);
  add(Hu, K.cyl(0.05, 0.08, 0.4, seg(8, 4)), slagGlow, { pos: [0, 0.42, -2.42] });
  // the aether tank (stolen, the Court's craft in Combine iron): a riveted drum lying across the stern deck with gauge
  // windows glowing, and two conduits running forward along the port deck edge to the furnace house
  add(Hu, K.cyl(0.24, 0.24, 0.9, seg(14, 6)), cast, { pos: [0.55, DK + 0.26, -1.15], rot: [0, 0, PI / 2] });
  if (!L2) for (const x of [0.2, 0.9]) add(Hu, K.cyl(0.25, 0.25, 0.05, seg(14, 6), true), tc, { pos: [x, DK + 0.26, -1.15], rot: [0, 0, PI / 2] });
  for (const x of [0.38, 0.55, 0.72]) box(Hu, 0.08, 0.12, 0.02, aether, [x, DK + 0.3, -0.905]);
  rod(Hu, [1.0, DK + 0.14, -1.15], [1.3, DK + 0.1, -1.0], 0.035, aether, { n: 6 });
  rod(Hu, [1.3, DK + 0.1, -1.0], [1.3, DK + 0.1, -0.5], 0.035, aether, { n: 6 });
  rod(Hu, [1.3, DK + 0.1, -0.5], [FH.x, DK + 0.35, -0.55], 0.035, aether, { n: 6 });
  if (!L2) for (const sx of [1, -1]) { add(Hu, K.cyl(0.07, 0.07, 0.04, seg(10, 5)), M.lamp(0xff3020, 0.2, 2), { pos: [sx * 1.2, 1.55, -HL - 0.02], rot: [PI / 2, 0, 0] }); }

  // ================================================================ the barbette and the Great Bombard
  cyl(Hu, 0.96, 1.0, 0.2, 28, cast, [BAR[0], DK + 0.1, BAR[2]], null, { min: 10 });
  if (!L2) cyl(Hu, 1.01, 1.01, 0.04, 28, tc, [BAR[0], DK + 0.15, BAR[2]], null, { min: 10, open: true });
  const Bb = C.part(K, 'barbette', {}, 'barb');
  // the gunhouse: a squat armoured drum, its face sloped, the slot for the gun, sighting hoods, a hatch, the rear bustle
  add(Bb, K.lathe([[0.9, 0], [0.92, 0.1], [0.86, 0.5], [0.66, 0.72], [0, 0.74]], seg(24, 8)), slag, { uv: 2.2 });
  add(Bb, new THREE.CircleGeometry(0.67, seg(24, 8)), deck, { pos: [0, 0.725, 0], rot: [-PI / 2, 0, 0], uv: 2.2 });
  if (L0) add(Bb, K.torus(0.86, 0.025, 4, seg(24, 8)), brass, { pos: [0, 0.5, 0], rot: [PI / 2, 0, 0] });
  box(Bb, 0.3, 0.3, 0.12, dark, [0, TRN[1], 0.82]);
  add(Bb, C.hull(THREE, [[0.5, 0.05, -0.6], [-0.5, 0.05, -0.6], [0.5, 0.6, -0.55], [-0.5, 0.6, -0.55], [0.45, 0.05, -1.05], [-0.45, 0.05, -1.05], [0.42, 0.52, -1.0], [-0.42, 0.52, -1.0]]), slag);
  if (!L2) {
    for (const sx of [1, -1]) { box(Bb, 0.16, 0.12, 0.22, cast, [sx * 0.42, 0.76, 0.32]); box(Bb, 0.1, 0.03, 0.01, slit, [sx * 0.42, 0.77, 0.43]); }
    cyl(Bb, 0.2, 0.22, 0.06, 12, cast, [-0.3, 0.76, -0.25]);
    box(Bb, 0.86, 0.05, 0.02, tc, [0, 0.42, -1.04]);
  }
  if (L0) for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; add(Bb, K.ball(0.022, 4, 3), dark, { pos: [Math.cos(a) * 0.91, 0.09, Math.sin(a) * 0.91] }); }
  // the gun: the cradle with its two recoil cylinders over the barrel, the long hooped barrel and its muzzle brake
  const Bm = C.part(K, 'bomb', {}, 'bmb'), Bl = C.part(K, 'barrel', {}, 'bbar');
  box(Bm, 0.5, 0.46, 0.7, cast, [0, 0, 0.1]);
  cyl(Bm, 0.12, 0.12, 0.7, 10, cast, [0, 0, 0], [0, 0, PI / 2]);
  for (const sx of [1, -1]) cyl(Bm, 0.075, 0.075, 1.2, 10, steel, [sx * 0.16, 0.25, 0.75], [PI / 2, 0, 0]);
  if (!L2) box(Bm, 0.42, 0.06, 0.25, tc, [0, 0.235, 0.05]);
  add(Bl, K.lathe(L2 ? [[0, -0.55], [0.25, -0.55], [0.25, 0.4], [0.2, 1.9], [0.22, 2.12], [0.14, 2.12]] : [[0, -0.55], [0.22, -0.55], [0.25, -0.45], [0.25, 0.4], [0.22, 0.55], [0.2, 1.9], [0.22, 2.0], [0.22, 2.12], [0.14, 2.12]], seg(22, 8)), gunSteel, { rot: [PI / 2, 0, 0] });
  for (const z of (L2 ? [0.5, 1.4] : [0.0, 0.5, 0.95, 1.4, 1.75])) add(Bl, K.cyl(0.235 - z * 0.012, 0.235 - z * 0.012, 0.08, seg(22, 8), true), z === 0.5 || z === 1.4 ? tc : brass, { rot: [PI / 2, 0, 0], pos: [0, 0, z] });
  // the muzzle brake: a slotted box with the bore through it
  box(Bl, 0.4, 0.34, 0.46, dark, [0, 0, 2.35]);
  if (!L2) for (const sx of [1, -1]) for (const z of [2.24, 2.4]) box(Bl, 0.02, 0.24, 0.08, bore, [sx * 0.2, 0, z]);
  add(Bl, new THREE.CircleGeometry(0.13, seg(16, 6)), bore, { pos: [0, 0, 2.585] });
  add(C.part(K, 'bflash', {}, 'bfl'), K.ball(0.5, L2 ? 5 : 8, L2 ? 3 : 6), flash, { scale: [1.5, 1.2, 1.9] });
  // the shell derrick beside the barbette: a post and jib, the chain and the hook with a shell (it lifts in `attack`)
  rod(Hu, [0.72, DK, -0.25], [0.72, DK + 1.05, -0.25], 0.04, cast);
  rod(Hu, [0.72, DK + 1.0, -0.25], [0.72, DK + 1.0, 0.1], 0.03, cast);
  if (!L2) rod(Hu, [0.72, DK + 0.6, -0.25], [0.72, DK + 0.98, 0.05], 0.018, steel);
  const Hk = C.part(K, 'hook', {}, 'hk');
  if (!L2) rod(Hk, [0, 0.12, 0], [0, 0.75 + (DK + 1.0 - (DK + 0.25)) - 0.75, 0], 0.012, steel, { n: 4 });
  if (!L2) add(Hk, K.lathe([[0.09, 0], [0.09, 0.22], [0.06, 0.3], [0.02, 0.34], [0, 0.34]], seg(10, 5)), m.brass, { pos: [0, -0.15, 0] });
  // magazine hatch, ready-shell rack
  box(Hu, 0.5, 0.05, 0.4, dark, [0.72, DK + 0.03, 0.05]);
  if (L0) for (let k = 0; k < 4; k++) add(Hu, K.lathe([[0.07, 0], [0.07, 0.2], [0.05, 0.27], [0, 0.3]], seg(8, 4)), m.brass, { pos: [1.2, DK + 0.02, 0.65 + k * 0.17] });

  // ================================================================ the conning tower and the furnace house
  add(Hu, C.hull(THREE, [[0.46, DK, -0.02], [-0.46, DK, -0.02], [0.46, DK, -0.6], [-0.46, DK, -0.6], [0.38, 3.4, -0.1], [-0.38, 3.4, -0.1], [0.38, 3.4, -0.58], [-0.38, 3.4, -0.58]]), slag);
  box(Hu, 0.84, 0.05, 0.56, deck, [0, 3.42, -0.34]);
  box(Hu, 0.6, 0.06, 0.02, slit, [0, 3.1, -0.07], [0.12, 0, 0]);
  if (!L2) { for (const sx of [1, -1]) box(Hu, 0.02, 0.05, 0.3, slit, [sx * 0.4, 3.1, -0.34]); box(Hu, 0.7, 0.05, 0.02, tc, [0, 3.3, -0.09], [0.06, 0, 0]); }
  // the searchlight on the tower's brow
  if (!L2) add(Hu, K.cyl(0.11, 0.13, 0.18, seg(12, 6)), cast, { pos: [0.34, 3.52, -0.15], rot: [PI / 2 - 0.2, 0, 0] });
  add(Hu, new THREE.CircleGeometry(0.1, seg(12, 6)), arcLamp, { pos: [0.34, 3.54, -0.05], rot: [-0.2, 0, 0] });
  // the furnace house: a riveted plate casing on a cast plinth, louvres high up, firebox doors glowing at its foot,
  // a catwalk round it on brackets with a rail, ladders
  const Fu = C.part(K, 'furnace', { pos: fh([0, DK, 0]) }, 'fur'), fz = (z) => z, fzc = (FH.z0 + FH.z1) / 2;
  add(Fu, C.hull(THREE, [[FH.x, DK, FH.z0], [-FH.x, DK, FH.z0], [FH.x, DK, FH.z1], [-FH.x, DK, FH.z1],
    [FH.x - 0.06, FH.top, FH.z0 - 0.04], [-FH.x + 0.06, FH.top, FH.z0 - 0.04], [FH.x - 0.06, FH.top, FH.z1 + 0.04], [-FH.x + 0.06, FH.top, FH.z1 + 0.04]]).translate(0, -DK, -fzc), slag);
  box(Fu, 2 * FH.x + 0.14, 0.24, FH.z0 - FH.z1 + 0.12, cast, [0, 0.12, 0]);
  box(Fu, 2 * FH.x - 0.06, 0.06, FH.z0 - FH.z1, deck, [0, FH.top - DK + 0.03, 0]);
  for (const sx of [1, -1]) {
    // two firebox doors a side, glowing through their grates
    for (const z of [-0.72, -1.22]) {
      if (!L2) box(Fu, 0.04, 0.34, 0.32, dark, [sx * (FH.x + 0.02), 0.45, z - fzc]);
      box(Fu, 0.02, 0.26, 0.24, ember, [sx * (FH.x + 0.035), 0.45, z - fzc]);
      if (!L2) for (const dz of [-0.08, 0, 0.08]) box(Fu, 0.025, 0.28, 0.025, dark, [sx * (FH.x + 0.05), 0.45, z - fzc + dz]);
    }
    // louvres
    if (L0) for (let k = 0; k < 4; k++) box(Fu, 0.03, 0.05, 0.75, dark, [sx * (FH.x - 0.035), 1.0 + k * 0.1, -0.97 - fzc], [0, 0, sx * 0.5]);
    else box(Fu, 0.02, 0.35, 0.75, dark, [sx * (FH.x - 0.02), 1.15, -0.97 - fzc]);
    box(Fu, 0.02, 0.12, FH.z0 - FH.z1 - 0.06, tc, [sx * (FH.x - 0.035), FH.top - DK - 0.12, 0]);
    // the catwalk on brackets, its rail
    box(Fu, 0.26, 0.03, FH.z0 - FH.z1, edge, [sx * (FH.x + 0.13), 0.84, 0]);
    if (!L2) {
      box(Fu, 0.26, 0.015, FH.z0 - FH.z1, dark, [sx * (FH.x + 0.13), 0.86, 0]);
      for (const z of [-0.5, 0.0, 0.5]) { rod(Fu, [sx * FH.x, 0.6, z], [sx * (FH.x + 0.24), 0.83, z], 0.02, dark, { n: 4 }); rod(Fu, [sx * (FH.x + 0.25), 0.84, z], [sx * (FH.x + 0.25), 1.12, z], 0.012, dark, { n: 4 }); }
      rod(Fu, [sx * (FH.x + 0.25), 1.12, (FH.z0 - FH.z1) / 2], [sx * (FH.x + 0.25), 1.12, -(FH.z0 - FH.z1) / 2], 0.012, dark, { n: 4 });
    }
  }
  if (L0) for (const sx of [1, -1]) for (let k = 0; k < 9; k++) for (const y of [0.3, FH.top - DK - 0.05]) add(Fu, K.ball(0.018, 4, 3), dark, { pos: [sx * (FH.x - (y > 1 ? 0.05 : 0) + 0.008), y, -0.5 + k * 0.125] });
  // the ladder up the furnace house's back
  if (!L2) { for (const x of [-0.16, 0.16]) rod(Fu, [x, 0.25, FH.z1 - fzc - 0.03], [x, FH.top - DK, FH.z1 - fzc - 0.03], 0.014, dark, { n: 4 });
    for (let k = 0; k < (L0 ? 12 : 6); k++) rod(Fu, [-0.16, 0.3 + k * (L0 ? 0.11 : 0.22), FH.z1 - fzc - 0.03], [0.16, 0.3 + k * (L0 ? 0.11 : 0.22), FH.z1 - fzc - 0.03], 0.01, steel, { n: 3 }); }
  // the stacks: banded, flared crowns with spark arrestors; ember light in their mouths
  STK.forEach(([x, z, h], i) => {
    const St = C.part(K, 'stk' + i, {}, 'stk' + i);
    add(St, K.lathe(L2 ? [[0.25, 0], [0.17, 0.2], [0.17, h - 0.3], [0.24, h], [0.2, h]] : [[0.25, 0], [0.24, 0.12], [0.18, 0.2], [0.17, h - 0.3], [0.2, h - 0.15], [0.24, h], [0.2, h]], seg(16, 6)), cast);
    for (const y of (L2 ? [h * 0.55] : [0.5, h * 0.55, h - 0.5])) add(St, K.cyl(0.185, 0.185, 0.09, seg(16, 6), true), y === h * 0.55 ? tc : brass, { pos: [0, y, 0] });
    add(St, new THREE.CircleGeometry(0.19, seg(14, 6)), ember, { pos: [0, h - 0.05, 0], rot: [-PI / 2, 0, 0] });
    if (!L2) for (let k = 0; k < 4; k++) add(St, C.cbox(K, 0.42, 0.03, 0.03, 0), dark, { pos: [0, h + 0.03, 0], rot: [0, k * PI / 4, 0] });
    // a stay chain to the roof
    if (!L2) rod(St, [x > 0.1 ? 0.15 : x < -0.1 ? -0.15 : 0, h * 0.6, 0], [x > 0.1 ? 0.55 : x < -0.1 ? -0.55 : 0, 0.0, x === 0 ? 0.5 : 0.2], 0.01, steel, { n: 3 });
  });
  // the flak battery: a ring tub on the roof, four barrels on a cradle
  const Fk = C.part(K, 'flak', {}, 'flak'), Fg = C.part(K, 'flak_guns', {}, 'flkg');
  cyl(Fk, 0.34, 0.36, 0.08, 18, cast, [0, 0.04, 0]);
  cyl(Fk, 0.1, 0.13, 0.28, 10, dark, [0, 0.2, 0]);
  if (!L2) add(Fk, K.torus(0.34, 0.012, 4, seg(18, 8)), steel, { rot: [PI / 2, 0, 0], pos: [0, 0.3, 0] });
  box(Fg, 0.3, 0.16, 0.2, dark, [0, 0, 0]);
  for (let i = 0; i < 4; i++) if (!L2 || i % 3 === 0) cyl(Fg, 0.02, 0.02, 0.45, 6, dark, [(i - 1.5) * 0.065, 0.02, 0.3], [PI / 2, 0, 0], { min: 4 });
  if (!L2) box(Fg, 0.36, 0.24, 0.02, cast, [0, 0.04, 0.12], [-0.15, 0, 0]);

  // ================================================================ the sponsons: drums with twin autocannon
  for (const [S, sx] of [['p', 1], ['s', -1]]) {
    const Sp = C.part(K, 'sponson_' + S, {}, 'sp' + S);
    cyl(Sp, 0.32, 0.34, 0.46, 18, slag, [0, 0, 0], null, { min: 7 });
    if (!L2) add(Sp, new THREE.SphereGeometry(0.32, seg(18, 7), seg(6, 3), 0, TAU, 0, PI / 2), slag, { pos: [0, 0.23, 0], scale: [1, 0.4, 1] });
    cyl(Sp, 0.345, 0.345, 0.05, 18, tc, [0, 0.14, 0], null, { min: 7, open: true });
    box(Sp, 0.28, 0.2, 0.12, cast, [0, 0.02, 0.32]);
    for (const dy of [0.055, -0.055]) {
      cyl(Sp, 0.03, 0.03, 0.62, 8, dark, [0, dy, 0.64], [PI / 2, 0, 0]);
      if (!L2) cyl(Sp, 0.045, 0.045, 0.1, 8, dark, [0, dy, 0.9], [PI / 2, 0, 0]);
    }
    if (!L2) box(Sp, 0.1, 0.02, 0.02, slit, [0, 0.11, 0.32]);
    // the sponson's ring on the hull side
    if (!L2) cyl(Hu, 0.36, 0.4, 0.14, 18, cast, [sx * (HWU - 0.02), SPON[1], SPON[2]], [0, 0, sx * PI / 2], { min: 7 });
  }

  // ================================================================ module: mortars (ranging mast, mortar tub)
  const vm = { variant: 'mortars' };
  {
    const Mo = C.part(K, 'mortars', {}, 'mor');
    add(Mo, K.cyl(0.36, 0.38, 0.26, seg(18, 7)), cast, { pos: [0, 0.13, 0], ...vm });
    add(Mo, K.cyl(0.385, 0.385, 0.05, seg(18, 7), true), tc, { pos: [0, 0.22, 0], ...vm });
    for (const [x, z] of [[-0.17, 0.04], [0.17, 0.04], [0, -0.16]]) {
      // a short fat siege mortar on its bed, raised at 55 degrees, facing the tub's +z
      add(Mo, L2 ? K.cyl(0.11, 0.11, 0.46, 5) : K.lathe([[0, -0.12], [0.1, -0.12], [0.11, -0.05], [0.1, 0.25], [0.12, 0.3], [0.12, 0.34], [0.085, 0.34]], seg(12, 5)), cast, { pos: [x, 0.36, z], rot: [PI / 2 - 0.95, 0, 0], ...vm });
      if (!L2) add(Mo, K.cyl(0.115, 0.115, 0.04, seg(12, 5), true), tc, { pos: [x, 0.36 + Math.cos(0.95) * 0.12, z + Math.sin(0.95) * 0.12], rot: [PI / 2 - 0.95, 0, 0], ...vm });
      if (!L2) add(Mo, C.cbox(K, 0.06, 0.12, 0.14, 0), dark, { pos: [x, 0.3, z - 0.06], ...vm });
    }
    if (!L2) for (let k = 0; k < 4; k++) add(Mo, K.lathe([[0.06, 0], [0.06, 0.13], [0.04, 0.18], [0, 0.2]], seg(8, 4)), m.brass, { pos: [-0.24 + k * 0.16, 0.26, -0.3], ...vm });
    // the ranging mast: a four-legged lattice tower tapering to a platform with the rangefinder turning on it
    const Ma = C.part(K, 'mast', {}, 'mast'), H0 = 3.62, w0 = 0.26, w1 = 0.1;
    const leg = (sx, sz, y) => { const f = y / H0, w = w0 + (w1 - w0) * f; return [sx * w, y, sz * w]; };
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) rod(Ma, leg(sx, sz, 0), leg(sx, sz, H0), L2 ? 0.035 : 0.028, dark, { n: 4, ...vm });
    if (!L2) {
      const lv = L0 ? 7 : 5;
      for (let k = 0; k < lv; k++) {
        const y0 = k / lv * H0, y1 = (k + 1) / lv * H0;
        for (const [a, b] of [[[1, 1], [-1, 1]], [[-1, 1], [-1, -1]], [[-1, -1], [1, -1]], [[1, -1], [1, 1]]]) rod(Ma, leg(a[0], a[1], y0), leg(b[0], b[1], y1), 0.011, dark, { n: 3, ...vm });
      }
    }
    add(Ma, C.cbox(K, 0.5, 0.04, 0.5, 0), edge, { pos: [0, H0, 0], ...vm });
    if (!L2) add(Ma, K.torus(0.25, 0.01, 3, seg(16, 6)), dark, { pos: [0, H0 + 0.18, 0], rot: [PI / 2, 0, 0], ...vm });
    add(Ma, C.cbox(K, 0.42, 0.06, 0.03, 0), tc, { pos: [0, H0 - 0.08, 0.255], ...vm });
    const Op = C.part(K, 'optic', {}, 'opt');
    add(Op, K.cyl(0.07, 0.07, 1.3, seg(12, 5)), cast, { rot: [0, 0, PI / 2], pos: [0, 0.18, 0], ...vm });
    add(Op, C.cbox(K, 0.22, 0.2, 0.2, 0), cast, { pos: [0, 0.14, 0], ...vm });
    if (!L2) for (const sx of [1, -1]) { add(Op, K.cyl(0.09, 0.09, 0.14, seg(12, 5)), dark, { rot: [0, 0, PI / 2], pos: [sx * 0.65, 0.18, 0], ...vm }); add(Op, new THREE.CircleGeometry(0.06, seg(10, 5)), arcLamp, { pos: [sx * 0.65, 0.18, 0.091], ...vm }); }
    if (!L2) add(Op, K.cyl(0.006, 0.006, 0.5, 3), steel, { pos: [0, 0.48, 0], ...vm });
    // guy chains from the platform to the deck
    if (!L2) for (const [x, z] of [[0.5, 0.3], [-0.6, 0.2], [0.1, -0.25]]) rod(Ma, [0, H0 * 0.7, 0], [x, 0.02, z], 0.008, steel, { n: 3, ...vm });
  }

  // ================================================================ module: skirts' casemate guns (broadside)
  const vs = { variant: 'skirts' };
  for (const sx of [1, -1]) {
    const z = -0.48, y = 1.38;
    add(Hu, C.hull(THREE, [[sx * (HWU - 0.05), y - 0.24, z + 0.3], [sx * (HWU - 0.05), y - 0.24, z - 0.3], [sx * (HWU - 0.05), y + 0.26, z + 0.3], [sx * (HWU - 0.05), y + 0.26, z - 0.3],
      [sx * (HWU + 0.3), y - 0.18, z + 0.24], [sx * (HWU + 0.3), y - 0.18, z - 0.24], [sx * (HWU + 0.3), y + 0.2, z + 0.24], [sx * (HWU + 0.3), y + 0.2, z - 0.24]]), slag, vs);
    add(Hu, K.cyl(0.16, 0.16, 0.1, seg(14, 6)), cast, { pos: [sx * (HWU + 0.33), y, z], rot: [0, 0, PI / 2], ...vs });
    add(Hu, L2 ? K.cyl(0.075, 0.095, 0.75, 5, true).translate(0, 0.375, 0) : K.lathe(L0 ? [[0, 0], [0.1, 0], [0.095, 0.45], [0.075, 0.5], [0.075, 0.62], [0.1, 0.65], [0.1, 0.75], [0.06, 0.75]] : [[0, 0], [0.1, 0], [0.075, 0.5], [0.075, 0.62], [0.1, 0.75], [0.06, 0.75]], seg(12, 5)), dark, { pos: [sx * (HWU + 0.36), y, z], rot: [0, 0, -sx * PI / 2], ...vs });
    if (!L2) add(Hu, K.cyl(0.105, 0.105, 0.05, seg(12, 5), true), tc, { pos: [sx * (HWU + 0.62), y, z], rot: [0, 0, PI / 2], ...vs });
  }

  // ================================================================ module: rockets (two boxes on a mount)
  const vr = { variant: 'rockets' };
  {
    const Rk = C.part(K, 'rockets', {}, 'rok');
    add(Rk, K.cyl(0.2, 0.24, 0.2 + ROK_UP, seg(14, 6)), cast, { pos: [0, (0.2 - ROK_UP) / 2, 0], ...vr });
    add(Rk, C.cbox(K, 0.6, 0.08, 0.18, 0), dark, { pos: [0, 0.27, 0], ...vr });
    for (const sx of [1, -1]) {
      const q = { pos: [sx * 0.36, 0.42, 0.02], rot: [-0.38, 0, 0] };
      add(Rk, C.cbox(K, 0.3, 0.27, 0.72, 0), slag, { ...q, ...vr });
      if (!L2) add(Rk, C.cbox(K, 0.31, 0.06, 0.73, 0), tc, { pos: [sx * 0.36, 0.42 + Math.cos(0.38) * 0.115, 0.02 + Math.sin(0.38) * 0.115], rot: [-0.38, 0, 0], ...vr });
      // the tube mouths, four by three, rocket heads showing
      const fz = 0.37, cz = 0.02 + Math.cos(0.38) * fz, cy = 0.42 + Math.sin(0.38) * fz;
      if (!L2) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const lx = (i - 1.5) * 0.065, ly = (j - 1) * 0.075;
        add(Rk, new THREE.CircleGeometry(0.027, L0 ? 8 : 5), bore, { pos: [sx * 0.36 + lx, cy + ly * Math.cos(0.38), cz - ly * Math.sin(0.38) + 0.002], rot: [-0.38, 0, 0], ...vr });
        if (L0) add(Rk, K.cone(0.02, 0.04, 6), rust, { pos: [sx * 0.36 + lx, cy + ly * Math.cos(0.38) - 0.008, cz - ly * Math.sin(0.38) - 0.01], rot: [PI / 2 - 0.38, 0, 0], ...vr });
      }
      else add(Rk, C.cbox(K, 0.27, 0.22, 0.01, 0), bore, { pos: [sx * 0.36, cy, cz + 0.002], rot: [-0.38, 0, 0], ...vr });
    }
  }

  // ================================================================ module: arc (the aether arc coil)
  const va = { variant: 'arc' };
  {
    const Co = C.part(K, 'coil', {}, 'coil');
    add(Co, C.cbox(K, 0.44, 0.14, 0.44, 0), cast, { pos: [0, 0.07, 0], ...va });
    // the insulator stack, the glowing aether vessel in its iron cage, the copper windings up the column
    for (let k = 0; k < (L2 ? 1 : 4); k++) add(Co, K.cyl(0.13, 0.13, 0.05, seg(12, 5)), porcelain, { pos: [0, 0.18 + k * 0.08, 0], scale: L2 ? [1, 4, 1] : 1, ...va });
    add(Co, K.cyl(0.12, 0.12, 0.5, seg(14, 6)), aether, { pos: [0, 0.73, 0], ...va });
    for (const y of (L2 ? [] : [0.47, 0.99])) add(Co, K.cyl(0.17, 0.17, 0.05, seg(14, 6)), cast, { pos: [0, y, 0], ...va });
    if (!L2) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; rod(Co, [Math.cos(a) * 0.15, 0.48, Math.sin(a) * 0.15], [Math.cos(a) * 0.15, 0.98, Math.sin(a) * 0.15], 0.025, dark, { n: 3, ...va }); }
    add(Co, K.cyl(0.06, 0.07, 0.75, seg(10, 5)), dark, { pos: [0, 1.38, 0], ...va });
    for (let k = 0; k < (L2 ? 1 : L0 ? 9 : 4); k++) add(Co, K.torus(0.1, 0.018, L2 ? 3 : 4, seg(12, 6)), copper, { pos: [0, 1.06 + k * (L2 ? 0.3 : L0 ? 0.07 : 0.13), 0], rot: [PI / 2, 0, 0], ...va });
    // the conduits down to the deck, glowing
    rod(Co, [0.2, 0.1, 0.0], [0.2, 0.1, -0.5], 0.04, dark, { n: 5, ...va });
    // the turning toroid and the spark orb
    const Rg = C.part(K, 'ring', {}, 'ring');
    add(Rg, K.torus(0.3, 0.07, L2 ? 3 : seg(8, 4), seg(20, L2 ? 7 : 8)), copper, { rot: [PI / 2, 0, 0], ...va });
    for (let k = 0; k < (L2 ? 0 : 4); k++) { const a = k / 4 * TAU; rod(Rg, [0, 0, 0], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.015, dark, { n: 3, ...va }); }
    add(Rg, K.ball(0.09, L2 ? 5 : seg(10, 5), L2 ? 3 : seg(8, 4)), aether, { pos: [0, 0.14, 0], ...va });
  }

  // ================================================================ module: ward (the caged heart-tree)
  const vw = { variant: 'ward' };
  {
    const Cg = C.part(K, 'cage', {}, 'cage');
    add(Cg, K.cyl(0.4, 0.42, 0.1, seg(18, 7)), cast, { pos: [0, 0.05, 0], ...vw });
    if (!L2) add(Cg, K.cyl(0.43, 0.43, 0.04, seg(18, 7), true), tc, { pos: [0, 0.08, 0], ...vw });
    // the trunk: a gnarled, twisting bole with roots spilling over the cage's floor, a hollow where the heart glows
    const tr = [[0, 0.08, 0], [0.04, 0.4, 0.03], [-0.03, 0.75, 0.0], [0.05, 1.05, -0.04], [0.0, 1.3, 0.02]];
    if (L2) add(Cg, K.cyl(0.07, 0.13, 1.25, 5), bark, { pos: [0, 0.7, 0], ...vw });
    else add(Cg, K.tube(tr, 0.13, { seg: seg(8, 4), n: L0 ? 10 : 6, r1: 0.07 }), bark, vw);
    for (let k = 0; k < (L2 ? 0 : L0 ? 5 : 3); k++) { const a = k / 5 * TAU + 0.4; add(Cg, K.tube([[0, 0.2, 0], [Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2], [Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36]], 0.045, { seg: seg(6, 3), n: L2 ? 2 : 5, r1: 0.02 }), bark, vw); }
    for (let k = 0; k < (L2 ? 0 : L0 ? 4 : 3); k++) { const a = k / 4 * TAU + 1.1; add(Cg, K.tube([[0, 1.15, 0], [Math.cos(a) * 0.15, 1.35, Math.sin(a) * 0.15], [Math.cos(a) * 0.3, 1.45, Math.sin(a) * 0.3]], 0.035, { seg: seg(6, 3), n: L2 ? 2 : 4, r1: 0.012 }), bark, vw); }
    if (!L2) for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; add(Cg, C.cbox(K, 0.015, 0.5, 0.015, 0), vein, { pos: [Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12], rot: [0.1 * Math.sin(a), a, 0.1 * Math.cos(a)], ...vw }); }
    const Ht = C.part(K, 'heart', {}, 'hrt');
    add(Ht, K.ball(0.12, L2 ? 5 : seg(12, 5), L2 ? 3 : seg(8, 4)), heartGlow, { pos: [0, 0, 0.09], ...vw });
    // the cage: an iron birdcage of eight bars bowing out and meeting at a cap with a ring, chains to the deck
    const nb = L2 ? 4 : L0 ? 8 : 6, prof = L0 ? [[0.38, 0.1], [0.44, 0.6], [0.4, 1.2], [0.2, 1.6], [0.0, 1.68]] : L2 ? [[0.4, 0.1], [0.42, 1.2], [0.0, 1.68]] : [[0.38, 0.1], [0.44, 0.7], [0.36, 1.35], [0.0, 1.68]];
    for (let k = 0; k < nb; k++) {
      const a = k / nb * TAU, pts = prof.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]);
      for (let j = 0; j + 1 < pts.length; j++) rod(Cg, pts[j], pts[j + 1], L2 ? 0.03 : 0.018, dark, { n: 3, ...vw });
    }
    if (!L2) for (const y of [0.6, 1.2]) add(Cg, K.torus(y === 0.6 ? 0.44 : 0.4, 0.015, 3, seg(20, 8)), dark, { pos: [0, y, 0], rot: [PI / 2, 0, 0], ...vw });
    if (!L2) add(Cg, K.torus(0.08, 0.02, 4, seg(10, 5)), dark, { pos: [0, 1.74, 0], ...vw });
    if (!L2) for (const a of [0.6, 2.4, 4.2]) rod(Cg, [Math.cos(a) * 0.36, 1.25, Math.sin(a) * 0.36], [Math.cos(a) * 0.6, -0.0, Math.sin(a) * 0.6], 0.01, steel, { n: 3, ...vw });
  }

  // ================================================================ module: censer (the blight censer on its jib)
  const vc = { variant: 'censer' };
  {
    // the jib: from the furnace house roof's aft edge out over the stern, braced back to the roof
    const j0 = fh([0.26, FH.top, FH.z1 + 0.1]), j1 = fh([JIB[0], JIB[1] + 0.12, JIB[2]]);
    rod(Fu, [j0[0], j0[1] + 0.04, j0[2]], j1, 0.05, cast, { n: 6, ...vc });
    rod(Fu, [j0[0], j0[1] + 0.5, j0[2] + 0.2], j1, 0.025, dark, { n: 4, ...vc });
    add(Fu, C.cbox(K, 0.12, 0.5, 0.12, 0), cast, { pos: [j0[0], j0[1] + 0.25, j0[2] + 0.2], ...vc });
    const Ce = C.part(K, 'censer', {}, 'cen'), drop = 0.72;
    // chains from the swivel to the bowl's rim, the pierced bowl with its lid, the coals glowing green inside
    for (let k = 0; k < (L2 ? 2 : 4); k++) { const a = k / 4 * TAU + 0.4; rod(Ce, [0, 0, 0], [Math.cos(a) * 0.24, -drop, Math.sin(a) * 0.24], 0.01, steel, { n: 3, ...vc }); }
    add(Ce, K.lathe(L2 ? [[0, -drop - 0.42], [0.2, -drop - 0.34], [0.29, -drop]] : [[0, -drop - 0.42], [0.1, -drop - 0.42], [0.2, -drop - 0.34], [0.28, -drop - 0.18], [0.29, -drop], [0.25, -drop + 0.02]], seg(14, 6)), verd, { ...vc, side: 'double' });
    add(Ce, new THREE.CircleGeometry(0.25, seg(14, 6)), blightGlow, { pos: [0, -drop - 0.01, 0], rot: [-PI / 2, 0, 0], ...vc });
    if (!L2) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; add(Ce, C.cbox(K, 0.05, 0.08, 0.01, 0), blightGlow, { pos: [Math.cos(a) * 0.27, -drop - 0.17, Math.sin(a) * 0.27], rot: [0, -a + PI / 2, 0], ...vc }); }
    add(Ce, K.lathe(L2 ? [[0.26, 0], [0.12, 0.16], [0.0, 0.24]] : [[0.26, 0], [0.22, 0.08], [0.12, 0.16], [0.05, 0.22], [0.0, 0.24]], seg(12, 5)), verd, { pos: [0, -drop + 0.06, 0], ...vc });
    if (!L2) add(Ce, K.torus(0.27, 0.025, 4, seg(14, 6)), tc, { pos: [0, -drop, 0], rot: [PI / 2, 0, 0], ...vc });
  }

  // ================================================================ lights, smoke, cinders, muzzles
  K.light({ bone: 'hull', pos: hb([0, 1.25, 2.15]), color: 0xff6a20, size: 2.2, day: 0.25, night: 1, flicker: 0.5, label: 'bow furnace' });
  K.light({ bone: 'furnace', pos: fh([FH.x + 0.1, DK + 0.45, -0.97]), color: 0xff6a20, size: 1.6, day: 0.15, night: 1, flicker: 0.5, label: 'fireboxes port' });
  K.light({ bone: 'furnace', pos: fh([-FH.x - 0.1, DK + 0.45, -0.97]), color: 0xff6a20, size: 1.6, day: 0.15, night: 1, flicker: 0.5, label: 'fireboxes starboard' });
  K.light({ bone: 'hull', pos: hb([0, 0.6, -2.4]), color: 0xff4a10, size: 1.2, day: 0.15, night: 0.9, flicker: 0.4, label: 'slag' });
  K.light({ bone: 'hull', pos: hb([0.34, 3.56, 0.0]), color: 0xe6f2ff, size: 2, day: 0.1, night: 1, label: 'searchlight' });
  K.light({ bone: 'hull', pos: hb([0.55, DK + 0.3, -0.85]), color: 0x4fe6d8, size: 0.9, day: 0.1, night: 0.8, label: 'aether tank' });
  K.light({ bone: 'bflash', color: 0xffb060, size: 3.2, when: 'shot' });
  K.light({ bone: 'ring', pos: [0, 0.14, 0], color: 0x6af0ff, size: 2.2, day: 0.3, night: 1, flicker: 0.6, variant: 'arc', label: 'coil' });
  K.light({ bone: 'heart', color: 0xb8ff6a, size: 1.6, day: 0.25, night: 1, flicker: 0.3, variant: 'ward', label: 'heart' });
  K.light({ bone: 'censer', pos: [0, -0.75, 0], color: 0xa8d040, size: 1.4, day: 0.2, night: 0.9, flicker: 0.5, variant: 'censer', label: 'censer' });
  K.light({ bone: 'optic', pos: [0, 0.18, 0.1], color: 0xe6f2ff, size: 0.8, day: 0.05, night: 0.7, variant: 'mortars', label: 'rangefinder' });
  STK.forEach(([x, z, h], i) => {
    K.emit('smoke', { bone: 'stk' + i, pos: [0, h + 0.1, 0], rate: { idle: 2.5, walk: 5, attack: 6 }, life: 3.6, size: [0.4, 1.5], color: 0x1e1a18 });
    K.emit('embers', { bone: 'stk' + i, pos: [0, h + 0.1, 0], rate: { idle: 2, walk: 4, attack: 6 }, life: 1.8, size: [0.03, 0.06], color: 0xffa040 });
  });
  K.emit('sparks', { bone: 'stk1', pos: [0, STK[1][2] + 0.1, 0], rate: { walk: 2, attack: 5 }, life: 1.2, size: [0.03, 0.06], color: 0xffa040 });
  K.emit('embers', { bone: 'hull', pos: hb([0, 0.45, -2.42]), rate: { idle: 2, walk: 3 }, life: 1.0, size: [0.03, 0.05], color: 0xff6020 });
  for (const [S, sx, sz] of BOGIES) K.emit('dust', { bone: 'bog' + S, pos: [sx * 0.1, -BY + 0.05, -sz * 0.0 - 0.85], rate: { walk: 3 }, life: 1.6, size: [0.3, 1.0], color: 0x9a8a70 });
  for (const sx of [1, -1]) K.emit('muzzle', { bone: 'hull', pos: hb([sx * 0.35, 0.98, 2.42]), dir: [sx * 0.45, 0, 1], when: 'shot', size: [0.3, 0.9], color: 0xff8030, weapon: 'flame' });
  K.emit('muzzle', { bone: 'bflash', pos: [0, 0, 0.05], dir: [0, 0, 1], when: 'shot', size: [0.6, 1.6], color: 0xffd090, weapon: 'cannon' });
  for (const S of ['p', 's']) K.emit('muzzle', { bone: 'sponson_' + S, pos: [0, 0, 0.98], dir: [0, 0, 1], when: 'shot', size: [0.12, 0.35], color: 0xfff0c0, weapon: 'autocannon' });
  K.emit('muzzle', { bone: 'flak_guns', pos: [0, 0.02, 0.55], dir: [0, 0, 1], when: 'shot', size: [0.1, 0.3], color: 0xfff0c0, weapon: 'mg' });
  // the modules' muzzles and their own smoke
  for (const [x, z] of [[-0.17, 0.04], [0.17, 0.04], [0, -0.16]]) K.emit('muzzle', { bone: 'mortars', pos: [x, 0.36 + Math.cos(0.95) * 0.36, z + Math.sin(0.95) * 0.36], dir: [0, Math.cos(0.95), Math.sin(0.95)], when: 'shot', size: [0.2, 0.6], color: 0xffc070, weapon: 'mortar', variant: 'mortars' });
  for (const sx of [1, -1]) K.emit('muzzle', { bone: 'hull', pos: hb([sx * (HWU + 1.12), 1.38, -0.48]), dir: [sx, 0, 0], when: 'shot', size: [0.25, 0.7], color: 0xffd090, weapon: 'broadside', variant: 'skirts' });
  for (const sx of [1, -1]) K.emit('muzzle', { bone: 'rockets', pos: [sx * 0.36, 0.42 + Math.sin(0.38) * 0.38, 0.02 + Math.cos(0.38) * 0.38], dir: [0, Math.sin(0.38), Math.cos(0.38)], when: 'shot', size: [0.15, 0.45], color: 0xffc070, weapon: 'rocket', variant: 'rockets' });
  K.emit('muzzle', { bone: 'ring', pos: [0, 0.14, 0], dir: [0, 1, 0], when: 'shot', size: [0.15, 0.4], color: 0xc8f0ff, weapon: 'arc', variant: 'arc' });
  K.emit('sparks', { bone: 'ring', pos: [0.3, 0, 0], rate: { idle: 1.5, walk: 2, attack: 2 }, life: 0.4, size: [0.02, 0.04], color: 0x9af0ff, variant: 'arc' });
  K.emit('motes', { bone: 'heart', pos: [0, 0.2, 0], rate: { idle: 2, walk: 2 }, life: 2.4, size: [0.04, 0.07], color: 0xc8ff80, variant: 'ward' });
  K.emit('steam', { bone: 'censer', pos: [0, -0.68, 0], rate: { idle: 3, walk: 5, attack: 4 }, life: 2.6, size: [0.25, 0.9], color: 0x7a8c30, variant: 'censer' });
  K.emit('embers', { bone: 'censer', pos: [0, -0.7, 0], rate: { idle: 1, walk: 2 }, life: 1.4, size: [0.03, 0.05], color: 0xc0ff60, variant: 'censer' });
  // the wreck burns
  K.emit('fire', { bone: 'furnace', pos: fh([0, DK + 0.6, -0.97]), rate: { death: 26 }, life: 2, size: [0.6, 1.6] });
  K.emit('fire', { bone: 'hull', pos: hb([0, DK, 0.9]), rate: { death: 14 }, life: 1.8, size: [0.5, 1.3] });
  K.emit('smoke', { bone: 'hull', pos: hb([0, DK + 0.4, -0.4]), rate: { death: 14 }, life: 3.4, size: [0.7, 2.0], color: 0x1e1a18 });
}
