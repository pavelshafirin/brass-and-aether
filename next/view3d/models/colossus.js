// Cinder Colossus (the Cinder Combine, co-op mission 2, the Siege of Bellwether): the mission's boss and the largest
// thing on any map. A walking siege tower: a battered octagonal citadel of raw cast iron and slag-grey plate slung low
// between four great walking legs, its deck crenellated like a castle wall, the Great Bombard on a barbette amidships
// and the commander's tower aft between two tall stacks. Its legs fill the data's radius (2.4): each a hip drum on the
// citadel's corner turning fore and aft, a thigh rising out and up to a knee above the deck (lifted by the hip ram
// beneath it), a shin standing nearly upright (worked by the knee ram along the thigh's top into a horn over the
// knee), an ankle and a great splayed foot of three toes and a heel spur. It stands about 5.7 tall at the Bombard's
// mouth, twice the Landship.
//   * the prow: the furnace bank behind four glowing ports, an iron-headed battering ram, and a vent either side that
//     blows the furnaces' fire at anything close (the data's Furnace Vents at (2.3, +-0.3), here on the prow's nose);
//   * the Great Bombard (`aim`, slow): a squat siege mortar of hooped cast iron with a bell mouth, fed at a low angle
//     from a shell lift that rises out of the magazine beside it;
//   * the sponsons, drums with twin autocannon on either flank between the legs (`aim0` port, `aim1` starboard, at the
//     data's mounts (0.35, -+1.15)), the flak ring of four barrels aft (`aim2`, at (-1.5, 0)) with its two gunners;
//   * the commander's tower with an arc lamp and the commander head and shoulders out of its hatch; banners at the
//     corners; a stern ladder up to the deck; ember light leaking from every seam.
// Crew are drawn 1.3 times the model (the engine draws infantry at 1.5 and this kind at 1.15), so the merlons, the
// tower's door, the ladder's rungs and the flak ring's rail are laid out round men 0.91 tall.
// The owner's colour (Combine orange) on the hazard bands, the Bombard's hoops, the toes' caps and the banners.
// `walk` (by distance, 1.2 tiles a cycle): a four-beat creep, one leg in the air at a time (front left, rear right,
// front right, rear left), the planted feet held still by solving each leg's knee for its foot (two-bone IK, the
// knee up), the citadel leaning away from the lifted leg and dipping at each footfall. `attack` (4.2 s): the shot,
// the dip, recoil, the barrel down to the loading angle, the lift up, back to the firing angle. `death`: the front
// starboard leg crumples, the citadel topples over that side its full height and lands on its flank at 2.4 s (hit 0.6).
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const DEATH_HIT = 0.6;   // the share of `death` at which the toppled citadel strikes the ground
const BEL = 1.05, MID = 2.0, DK = 3.2, HL = 1.55, HW = 1.05;   // belly, the lower hull's top, deck, half length, half width
// the legs: [x side (+1 port), z side (+1 fore)], their hips on the citadel's corners, splayed on the diagonals
const LEGS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const HIP = [0.95, 1.75, 1.05];                                 // hip pivot |x|, y, |z|
const K0 = [0.6, 2.1], A0 = [1.25, -1.4];                      // knee and ankle in the leg's plane (out, up) from the hip
const L1 = Math.hypot(K0[0], K0[1]), L2 = Math.hypot(A0[0] - K0[0], A0[1] - K0[1]);
const TA0 = Math.atan2(K0[1], K0[0]), SA0 = Math.atan2(A0[1] - K0[1], A0[0] - K0[0]);
const ANK = HIP[1] + A0[1];                                     // the ankle's height over the ground
const ORDER = [0, 0.5, 0.75, 0.25];                             // when each leg lifts in the cycle: FL, FR, RL, RR
const SW = 0.45, SWING = 0.25, LIFT = 0.42, STRIDE = 2 * SW / (1 - SWING);
const TQ = [0.49, 1.0], RA = [0.25, -0.35];                    // the hip ram: its foot on the hip drum, its eye under the thigh
const KA = [0.1, 0.77], KH = [-0.1, 0.5];                     // the knee ram: its foot on the thigh's top, the horn over the knee
const BOMB = [0, DK + 0.22, 0.35], TRUN = 0.7, SPON = 0.35, FLAK = [0, DK + 0.08, -1.5];

export const meta = {
  id: 'colossus', name: 'Cinder Colossus', kind: 'unit', faction: 'combine', class: 'giant', radius: 2.4, height: 5.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 64, dist: STRIDE },
    attack: { dur: 4.2, loop: true, fps: 24, hit: 0 },
    death: { dur: 4, loop: false, fps: 24, hit: DEATH_HIT },
  },
  aim: [{ bone: 'bombard', share: 1 }],
  drivers: [{ bone: 'sponson_p', channel: 'aim0', axis: [0, 1, 0], rate: 1 }, { bone: 'sponson_s', channel: 'aim1', axis: [0, 1, 0], rate: 1 },
    { bone: 'flak', channel: 'aim2', axis: [0, 1, 0], rate: 1 }],
  channels: ['aim', 'aim0', 'aim1', 'aim2'],
};

const rot2 = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const yaw0 = (i) => Math.atan2(-LEGS[i][1], LEGS[i][0]);       // the hip's rest turn: its local +x along the leg's diagonal
const hipPos = (i) => [LEGS[i][0] * HIP[0], HIP[1], LEGS[i][1] * HIP[2]];
const footRest = (i) => { const h = hipPos(i), y = yaw0(i); return [h[0] + Math.cos(y) * A0[0], h[2] - Math.sin(y) * A0[0]]; };
// a leg over the gait: d its foot's travel fore and aft (+ forward) in the body's frame, l its lift (0..1)
function legAt(i, phase) {
  const p = ((phase - ORDER[i]) % 1 + 1) % 1;
  if (p < SWING) { const k = p / SWING; return { d: -SW + 2 * SW * smooth(k), l: Math.sin(k * PI) }; }
  return { d: SW - 2 * SW * (p - SWING) / (1 - SWING), l: 0 };
}
// a ram: its cylinder bone at `a` aimed at `b` (both in the parent's leg plane), the piston bone run out to reach b
function ram(B, n, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  B[n].position.x = a[0]; B[n].position.y = a[1]; B[n].rotation.z = Math.atan2(dy, dx); B[n + 'p'].position.x = Math.hypot(dx, dy);
}

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  const walk = clip === 'walk', die = clip === 'death';
  const g = [0, 1, 2, 3].map((i) => walk ? legAt(i, phase) : { d: 0, l: 0 });
  // the citadel: dips at each footfall, leans away from the lifted leg, breathes when idle, dips at the shot
  let by = 0, bx = 0, bz = 0;
  if (walk) {
    const q = (phase * 4) % 1; by = -0.06 * Math.exp(-q * 9) + 0.015 * Math.sin(q * PI);
    for (let i = 0; i < 4; i++) { bx -= LEGS[i][0] * 0.09 * g[i].l; bz -= LEGS[i][1] * 0.05 * g[i].l; }
  }
  if (clip === 'idle') by = 0.012 * Math.sin(t * 0.9);
  let el = 0.6, rec = 0, fl = 0, lift = 0;
  if (clip === 'attack') {
    const u = phase * 4.2;
    rec = u < 0.06 ? u / 0.06 : u < 0.3 ? 1 : 1 - smooth((u - 0.3) / 0.5); fl = u < 0.15 ? 1 - u / 0.15 : 0;
    el = u < 0.8 ? 0.6 : u < 1.8 ? 0.6 - 0.45 * smooth((u - 0.8) / 1) : u < 2.8 ? 0.15 : 0.15 + 0.45 * smooth((u - 2.8) / 1.4);
    lift = u < 1.6 ? 0 : u < 2.3 ? smooth((u - 1.6) / 0.7) : u < 2.8 ? 1 - smooth((u - 2.3) / 0.5) : 0;
    by -= 0.1 * Math.exp(-u * 3);
  }
  B.hull.position.x += bx; B.hull.position.y += by; B.hull.position.z += bz;
  B.bombard_barrel.rotation.x = -el; B.bombard_barrel.translateZ(-0.35 * rec);
  B.bflash.scale.setScalar(Math.max(1e-4, fl)); B.lift.position.y += 0.7 * lift;
  B.cmdr && (B.cmdr.rotation.y = 0.5 * Math.sin(t * 0.4));
  if (die) {
    // the front starboard leg (+x) crumples and the citadel sags onto it, hangs a moment, then topples its full
    // height over that side like a felled tower, accelerating, about the belly's edge: it lands on its flank at
    // DEATH_HIT of the clip (meta clips.death.hit, for the effects), rocks once and lies there, the far legs in the
    // air, the stacks thrown down. The other legs splay out from under it as it goes (solved below like planted feet).
    const sag = smooth((phase - 0.04) / 0.26), u = clamp((phase - 0.34) / (DEATH_HIT - 0.34));
    const top = u * u + (phase > DEATH_HIT ? 0.06 * Math.sin(PI * clamp((phase - DEATH_HIT) / 0.08)) * (1 - clamp((phase - DEATH_HIT) / 0.2)) : 0);
    by = -0.75 * sag; B.hull.position.y += by;
    const a = -0.13 * sag - 1.22 * top, px = HW, py = 0;                 // the roll about z, about the belly's +x edge
    const ca = Math.cos(a), sa = Math.sin(a);
    B.hull.position.x += px - (px * ca - py * sa); B.hull.position.y += py - (px * sa + py * ca);
    B.hull.rotation.z = a; B.hull.rotation.x = 0.1 * sag;
    B.stacks.rotation.z = -0.7 * smooth((phase - 0.45) / 0.3);
    g[0].out = 1.6 * smooth((phase - 0.02) / 0.2);
    for (let i = 1; i < 4; i++) g[i].out = 1.6 * smooth((phase - 0.3 - 0.04 * i) / 0.35);
  }
  // each leg: its foot's target on the ground (held still while planted), solved for the hip's turn, thigh and shin
  for (let i = 0; i < 4; i++) {
    const h = hipPos(i), f = footRest(i);
    const vx = f[0] - (h[0] + bx), vz = f[1] + g[i].d - (h[2] + bz), y = yaw0(i);
    const yaw = Math.atan2(-vz, vx), r = Math.hypot(vx, vz) - 0.12 * g[i].l + (g[i].out || 0), ty = ANK + LIFT * g[i].l - (h[1] + by);
    const d = clamp(Math.hypot(r, ty), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
    const a1 = Math.atan2(ty, r) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const kn = [L1 * Math.cos(a1), L1 * Math.sin(a1)], b1 = Math.atan2(ty - kn[1], r - kn[0]);
    const ta = a1 - TA0, sa = (b1 - SA0) - ta;
    B['hip' + i].rotation.y = yaw;
    B['thigh' + i].rotation.z = ta;
    B['shin' + i].rotation.z = sa;
    // the foot kept level and turned back to its rest heading (Z first, then the turn about the world's up)
    B['foot' + i].rotation.set(0, y - yaw, -(ta + sa), 'ZYX');
    B['foot' + i].rotation.z -= 0.35 * g[i].l * Math.sin(g[i].l * PI);   // toes droop as it lifts
    // the hip ram (on the hip's frame) to its eye under the thigh; the knee ram (on the thigh) to the horn over the knee
    ram(B, 'ramT' + i, RA, rot2(TQ, ta));
    const hn = rot2(KH, sa); ram(B, 'ramK' + i, KA, [K0[0] + hn[0], K0[1] + hn[1]]);
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, LL1 = lod === 1, LL2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const slag = M.plate({ color: 0x55524e, metal: 0.35, rough: 0.78 }), cast = M.iron({ color: 0x3a3634, metal: 0.5, rough: 0.7, bump: 1.4 });
  const dark = m.dark, steel = m.steel, brass = m.brass, tc = m.platePaint, rust = M.plate({ color: 0x6a3a22, metal: 0.25, rough: 0.85 });
  const ember = M.glow(0xff6a20, 2.2, { night: 4.5, flicker: 0.5 }), arc = M.lamp(0xe6f2ff, 0.4, 3.5), flash = M.glow(0xffb060, 3.4, { ao: 0 });
  const slit = M.lamp(0xffa050, 0.2, 2, { color: 0x1a0c06 }), banner = M.cloth(0xb06030, { team: 1 }), wood = m.woodDark;
  // ---------------------------------------------------------------- bones
  // the citadel hangs on `hull` at belly height, so its dips never take a bone below the ground; parts on it are given
  // in the body's frame (offset by -BEL)
  K.bone('body');
  K.bone('hull', { parent: 'body', pos: [0, BEL, 0] });
  const hb = (p) => [p[0], p[1] - BEL, p[2]];
  for (let i = 0; i < 4; i++) {
    K.bone('hip' + i, { parent: 'hull', pos: hb(hipPos(i)), rot: [0, yaw0(i), 0] });
    K.bone('thigh' + i, { parent: 'hip' + i });
    K.bone('shin' + i, { parent: 'thigh' + i, pos: [K0[0], K0[1], 0] });
    K.bone('foot' + i, { parent: 'shin' + i, pos: [A0[0] - K0[0], A0[1] - K0[1], 0] });
    K.bone('ramT' + i, { parent: 'hip' + i, pos: [RA[0], RA[1], 0] });
    K.bone('ramT' + i + 'p', { parent: 'ramT' + i });
    K.bone('ramK' + i, { parent: 'thigh' + i, pos: [KA[0], KA[1], 0] });
    K.bone('ramK' + i + 'p', { parent: 'ramK' + i });
  }
  K.bone('bombard', { parent: 'hull', pos: hb(BOMB) });
  K.bone('bombard_barrel', { parent: 'bombard', pos: [0, TRUN, 0] });
  K.bone('bflash', { parent: 'bombard_barrel', pos: [0, 0, 2.0] });
  K.bone('lift', { parent: 'hull', pos: hb([0.82, DK - 0.7, -0.05]) });
  K.bone('sponson_p', { parent: 'hull', pos: hb([HW + 0.2, 2.15, SPON]) });
  K.bone('sponson_s', { parent: 'hull', pos: hb([-HW - 0.2, 2.15, SPON]) });
  for (const S of ['p', 's']) K.bone('spf_' + S, { parent: 'sponson_' + S, pos: [0, 0.02, 0.95] });
  K.bone('flak', { parent: 'hull', pos: hb(FLAK) });
  K.bone('flak_guns', { parent: 'flak', pos: [0, 0.45, 0.1] });
  K.bone('fflash', { parent: 'flak_guns', pos: [0, 0, 0.55] });
  K.bone('stacks', { parent: 'hull', pos: hb([0, DK, -0.75]) });
  K.bone('cmdr', { parent: 'hull', pos: hb([0, DK + 1.0, -0.72]) });
  const Bd = C.part(K, 'hull', { pos: [0, -BEL, 0] }, 'body');
  const add = (P, g, mat, t) => P.add(g, mat, { uv: false, ...t });
  const box = (P, w, h, d, mat, pos, rot) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot });
  const oct = (w, l, c, y) => [[w - c, y, l], [-w + c, y, l], [w, y, l - c], [-w, y, l - c], [w, y, -l + c], [-w, y, -l + c], [w - c, y, -l], [-w + c, y, -l]];
  // the eight faces of an octagon ring (w, l, c) as [centre x, z, outward angle, face length]
  const faces = (w, l, c) => { const p = [[w - c, l], [w, l - c], [w, -l + c], [w - c, -l], [-w + c, -l], [-w, -l + c], [-w, l - c], [-w + c, l]], r = [];
    for (let k = 0; k < 8; k++) { const a = p[k], b = p[(k + 1) % 8]; r.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]) - PI / 2, Math.hypot(b[0] - a[0], b[1] - a[1])]); } return r; };
  // ================================================================ the citadel
  // the lower hull: battered in to the belly, widest at its waist; the casemate above battered in to the deck
  add(Bd, C.hull(THREE, [...oct(HW - 0.3, HL - 0.25, 0.45, BEL), ...oct(HW, HL, 0.55, BEL + 0.55), ...oct(HW, HL, 0.55, MID)]), slag, {});
  add(Bd, C.hull(THREE, [...oct(HW - 0.04, HL - 0.04, 0.55, MID), ...oct(HW - 0.16, HL - 0.14, 0.52, DK)]), slag, {});
  // the belt between them, lit from inside along its seam; the keel plate under the belly
  add(Bd, C.hull(THREE, [...oct(HW + 0.05, HL + 0.05, 0.57, MID - 0.08), ...oct(HW + 0.05, HL + 0.05, 0.57, MID + 0.08)]), cast, {});
  add(Bd, C.hull(THREE, [...oct(HW + 0.01, HL + 0.01, 0.56, BEL + 0.53), ...oct(HW + 0.01, HL + 0.01, 0.56, BEL + 0.57)]), ember, {});
  box(Bd, 1.0, 0.12, 2.3, cast, [0, BEL - 0.05, 0]);
  // on every face: the owner's hazard chevrons on the lower hull, buttress ribs and firing slits on the casemate,
  // rivet rows along the belt (the leg corners carry the hip sockets instead)
  for (const [x, z, a, Lf] of faces(HW, HL, 0.55)) {
    const corner = Math.abs(Math.abs(a) % (PI / 2) - PI / 4) < 0.2, nx = Math.sin(a), nz = Math.cos(a);
    if (!corner) {
      for (const s of (Lf > 1.2 ? [-0.3, 0.3] : [0])) {
        const px = x + Math.cos(a) * s * Lf * 0.6 * 0, pz = z;
        const ox = -nz * s * Lf * 0.55, oz = nx * s * Lf * 0.55;
        box(Bd, 0.18, 0.5, 0.02, tc, [x + ox + nx * 0.005, BEL + 1.05, z + oz + nz * 0.005], [0, a, 0.5 * Math.sign(s || 1)]);
        if (!LL2) box(Bd, 0.06, 0.03, 0.02, slit, [x + ox * 0.9 - nx * 0.06, MID + 0.55, z + oz * 0.9 - nz * 0.06], [0.12, a, 0]);
      }
      if (!LL2) for (const s of [-0.5, 0.5]) { const ox = -nz * s * Lf, oz = nx * s * Lf; add(Bd, C.hull(THREE, [[0, 0, 0], [0.1, 0, 0], [0, 0, 0.14], [0.1, 0, 0.14], [0, 1.1, 0], [0.1, 1.1, 0], [0, 1.1, 0.02], [0.1, 1.1, 0.02]].map(([u, v, w]) => [x + ox * 0.95 - nz * (u - 0.05) + nx * (w - 0.06), MID + v, z + oz * 0.95 + nx * (u - 0.05) + nz * (w - 0.06)])), cast, {}); }
    }
    if (L0) for (let k = -4; k <= 4; k++) { const s = k / 9 * Lf; add(Bd, K.ball(0.022, 4, 3), dark, { pos: [x + nx * 0.06 - nz * s, MID, z + nz * 0.06 + nx * s] }); }
  }
  // the deck, its plates, the parapet's merlons (waist high on the crew as drawn) with the walk behind them
  add(Bd, C.hull(THREE, [...oct(HW - 0.16, HL - 0.14, 0.52, DK - 0.02), ...oct(HW - 0.16, HL - 0.14, 0.52, DK + 0.02)]), cast, {});
  if (!LL2) for (let k = -2; k <= 2; k++) box(Bd, 1.5, 0.006, 0.012, dark, [0, DK + 0.025, k * 0.5]);
  for (const [x, z, a, Lf] of faces(HW - 0.16, HL - 0.14, 0.52)) {
    const nx = Math.sin(a), nz = Math.cos(a), n = Lf > 1 ? 3 : 1;
    box(Bd, Lf + 0.02, LL2 ? 0.38 : 0.16, 0.12, slag, [x - nx * 0.05, DK + (LL2 ? 0.19 : 0.08), z - nz * 0.05], [0, a, 0]);
    if (!LL2) for (let k = 0; k < n; k++) { const s = n === 1 ? 0 : (k / (n - 1) - 0.5) * Lf * 0.7; box(Bd, LL2 ? Lf / (n * 1.6) : 0.24, 0.22, 0.13, slag, [x - nx * 0.05 - nz * s, DK + 0.27, z - nz * 0.05 + nx * s], [0, a, 0]); }
  }
  // ================================================================ the prow: furnace bank, ports, the ram, the vents
  add(Bd, C.hull(THREE, [[0.75, BEL + 0.1, HL - 0.2], [-0.75, BEL + 0.1, HL - 0.2], [0.8, MID + 0.3, HL - 0.15], [-0.8, MID + 0.3, HL - 0.15],
    [0.45, BEL + 0.3, HL + 0.55], [-0.45, BEL + 0.3, HL + 0.55], [0.45, BEL + 1.05, HL + 0.45], [-0.45, BEL + 1.05, HL + 0.45]]), cast, {});
  for (const x of [-0.22, 0.22]) for (const y of [0.55, 0.85]) {
    add(Bd, new THREE.CircleGeometry(0.1, seg(12, 6)), ember, { rot: [-0.13, 0, 0], pos: [x, BEL + y, HL + 0.52 - (y - 0.55) * 0.13] });
    if (!LL2) for (const dx of [-0.05, 0, 0.05]) box(Bd, 0.015, 0.2, 0.02, dark, [x + dx, BEL + y, HL + 0.55 - (y - 0.55) * 0.13], [-0.13, 0, 0]);
  }
  // the battering ram: an iron beam out of the keel with a cast head, banded in the owner's colour
  add(Bd, K.cyl(0.13, 0.15, 0.9, seg(10, 5)), wood, { rot: [PI / 2, 0, 0], pos: [0, BEL + 0.2, HL + 0.55] });
  add(Bd, K.lathe([[0.16, 0], [0.2, 0.08], [0.18, 0.25], [0.05, 0.42], [0, 0.44]], seg(10, 5)), cast, { rot: [PI / 2, 0, 0], pos: [0, BEL + 0.2, HL + 0.95] });
  if (!LL2) for (const z of [HL + 0.3, HL + 0.62]) add(Bd, K.cyl(0.165, 0.165, 0.05, seg(10, 5), true), tc, { rot: [PI / 2, 0, 0], pos: [0, BEL + 0.2, z] });
  for (const sd of [1, -1]) {
    add(Bd, K.cyl(0.08, 0.13, 0.4, seg(10, 5)), dark, { rot: [PI / 2, 0, -sd * 0.4], pos: [sd * 0.33, BEL + 0.25, HL + 0.62] });
    if (!LL2) add(Bd, K.cyl(0.07, 0.07, 0.02, seg(10, 5)), ember, { rot: [PI / 2, 0, 0], pos: [sd * 0.33, BEL + 0.25, HL + 0.83] });
  }
  // ================================================================ the stern: grate, ladder (rungs for the crew as drawn)
  box(Bd, 0.9, 0.5, 0.04, dark, [0, BEL + 0.65, -HL - 0.02]);
  box(Bd, 0.8, 0.4, 0.02, ember, [0, BEL + 0.65, -HL - 0.035]);
  if (!LL2) for (let k = 0; k < 7; k++) box(Bd, 0.02, 0.42, 0.03, dark, [-0.36 + k * 0.12, BEL + 0.65, -HL - 0.05]);
  if (!LL2) { for (const x of [0.55, 0.85]) box(Bd, 0.02, 1.9, 0.03, dark, [x, BEL + 1.25, -HL + 0.12]);
    for (let k = 0; k < (L0 ? 19 : 10); k++) add(Bd, K.cyl(0.008, 0.008, 0.3, 4), steel, { rot: [0, 0, PI / 2], pos: [0.7, BEL + 0.4 + k * (L0 ? 0.095 : 0.18), -HL + 0.12] }); }
  // ================================================================ the deck: barbette, magazine and lift, shells, the tower
  add(Bd, K.cyl(0.86, 0.92, 0.22, seg(28, 10)), cast, { pos: [BOMB[0], DK + 0.11, BOMB[2]] });
  if (!LL2) add(Bd, K.cyl(0.93, 0.93, 0.04, seg(28, 10), true), tc, { pos: [BOMB[0], DK + 0.17, BOMB[2]] });
  box(Bd, 0.42, 0.05, 0.42, dark, [0.82, DK + 0.03, -0.05]);
  for (const sd of [1, -1]) box(Bd, 0.04, 0.95, 0.04, cast, [0.82 + sd * 0.2, DK + 0.47, -0.05]);
  box(Bd, 0.48, 0.05, 0.06, cast, [0.82, DK + 0.95, -0.05]);
  const Lf = C.part(K, 'lift', {}, 'lift');
  box(Lf, 0.34, 0.06, 0.34, cast, [0, 0.03, 0]);
  add(Lf, K.lathe([[0.14, 0], [0.14, 0.3], [0.1, 0.42], [0.03, 0.5], [0, 0.5]], seg(10, 5)), brass, { pos: [0, 0.06, 0] });
  if (!LL2) for (const [x, z] of [[-0.82, -0.05], [-0.82, 0.25], [-0.82, 0.55]]) {
    add(Bd, K.lathe([[0.12, 0], [0.12, 0.28], [0.08, 0.4], [0.02, 0.46], [0, 0.46]], seg(8, 5)), brass, { pos: [x, DK + 0.02, z] });
    if (L0) add(Bd, K.cyl(0.125, 0.125, 0.03, 8, true), tc, { pos: [x, DK + 0.12, z] });
  }
  // the commander's tower aft: battered walls, a door for the crew as drawn, slits, the arc lamp, the hatch
  add(Bd, C.hull(THREE, [...oct(0.48, 0.38, 0.14, DK), ...oct(0.4, 0.3, 0.12, DK + 1.0)]), slag, { pos: [0, 0, -0.72] });
  box(Bd, 0.36, 1.08, 0.04, dark, [0, DK + 0.54, -0.72 + 0.37]);
  if (!LL2) { box(Bd, 0.06, 0.06, 0.02, brass, [0.12, DK + 0.5, -0.72 + 0.4]); for (const sd of [1, -1]) box(Bd, 0.025, 0.24, 0.02, slit, [sd * 0.44, DK + 0.8, -0.72], [0, PI / 2, 0]); box(Bd, 0.4, 0.025, 0.02, slit, [0, DK + 0.85, -0.72 + 0.335], [0.1, 0, 0]); }
  add(Bd, K.cyl(0.2, 0.2, 0.05, seg(14, 6)), cast, { pos: [0, DK + 1.02, -0.72] });
  add(Bd, K.cyl(0.11, 0.13, 0.16, seg(12, 6)), cast, { pos: [0.28, DK + 1.08, -0.92] });
  add(Bd, new THREE.CircleGeometry(0.095, seg(12, 6)), arc, { pos: [0.28, DK + 1.1, -0.84] });
  { const T = THREE, CS = 1.3; C.figCrew(K, 'cmdr', { name: 'cmdrF', pose: { uarmL: [-0.4, 0, 0.5], farmL: [-1.3, 0, 0], uarmR: [-0.4, 0, -0.5], farmR: [-1.3, 0, 0] }, ghost: LL2,
      m: new T.Matrix4().compose(new T.Vector3(0, 0.05 - 0.64 * CS * 0.7, 0), new T.Quaternion(), new T.Vector3(CS, CS, CS)) }); }
  // banners on poles at the four corners of the deck
  for (const [x, z] of [[0.95, 1.05], [-0.95, 1.05], [0.95, -1.15], [-0.95, -1.15]]) {
    Bd.rod([x, DK + 0.2, z], [x, DK + 1.55, z], 0.025, dark, { seg: LL2 ? 3 : 5 });
    add(Bd, LL2 ? new THREE.PlaneGeometry(0.4, 0.6).rotateY(PI / 2) : C.cbox(K, 0.006, 0.6, 0.4, 0), banner, { pos: [x, DK + 1.2, z - 0.21], side: 'double' });
    if (!LL2) add(Bd, K.cone ? K.cone(0.045, 0.12, 6) : K.cyl(0, 0.045, 0.12, 6), brass, { pos: [x, DK + 1.6, z] });
  }
  // ================================================================ the Great Bombard: barbette turntable, cradle, the mortar
  const Bb = C.part(K, 'bombard', {}, 'bomb'), Bt = C.part(K, 'bombard_barrel', {}, 'bbar');
  add(Bb, K.cyl(0.78, 0.82, 0.12, seg(28, 10)), cast, { pos: [0, 0.06, 0] });
  for (const sd of [1, -1]) {
    add(Bb, C.hull(THREE, [[sd * 0.55, 0.1, -0.55], [sd * 0.75, 0.1, -0.55], [sd * 0.55, 0.1, 0.5], [sd * 0.75, 0.1, 0.5], [sd * 0.55, TRUN + 0.25, -0.18], [sd * 0.75, TRUN + 0.25, -0.18], [sd * 0.55, TRUN + 0.25, 0.18], [sd * 0.75, TRUN + 0.25, 0.18]]), slag, {});
    add(Bb, K.cyl(0.16, 0.16, 0.24, seg(12, 6)), cast, { rot: [0, 0, PI / 2], pos: [sd * 0.66, TRUN, 0] });
    if (!LL2) add(Bb, C.cbox(K, 0.02, 0.4, 0.5, 0), tc, { pos: [sd * 0.765, 0.4, 0.05] });
  }
  if (!LL2) { add(Bb, K.cyl(0.24, 0.24, 0.05, seg(16, 6)), brass, { rot: [0, 0, PI / 2], pos: [0.78, TRUN, 0] }); for (let k = 0; k < (L0 ? 6 : 3); k++) { const a = k / (L0 ? 6 : 3) * PI; box(Bb, 0.02, 0.44, 0.03, brass, [0.8, TRUN, 0], [a, 0, 0]); } }
  // the mortar: a breech ring, the chase with its hoops, a bell mouth; the bore dark, the trunnion beam
  add(Bt, K.lathe([[0, -0.82], [0.32, -0.8], [0.46, -0.66], [0.5, -0.45], [0.5, 0.3], [0.44, 0.45], [0.44, 1.45], [0.5, 1.62], [0.6, 1.88], [0.62, 2.0],
    [0.4, 2.0], [0.36, 1.85]], seg(32, 8)), cast, { rot: [PI / 2, 0, 0] });
  add(Bt, new THREE.CircleGeometry(0.37, seg(20, 8)), M.custom({ name: 'bore', color: 0x080605, rough: 1 }), { pos: [0, 0, 1.86] });
  for (const z of (LL2 ? [0.6, 1.3] : [-0.2, 0.15, 0.6, 0.95, 1.3])) add(Bt, K.cyl(0.475, 0.475, 0.09, seg(28, 8), true), z === 0.6 || z === 1.3 ? tc : cast, { rot: [PI / 2, 0, 0], pos: [0, 0, z] });
  add(Bt, K.cyl(0.13, 0.13, 1.18, seg(12, 6)), dark, { rot: [0, 0, PI / 2] });
  if (!LL2) { add(Bt, C.cbox(K, 0.16, 0.12, 0.3, 0), brass, { pos: [0, 0.52, -0.2] }); add(Bt, K.cyl(0.05, 0.05, 0.4, 6), brass, { pos: [0.2, 0.48, -0.45], rot: [PI / 2, 0, 0] }); }
  if (L0) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; add(Bt, K.ball(0.025, 4, 3), dark, { pos: [Math.cos(a) * 0.5, Math.sin(a) * 0.5, -0.45] }); }
  add(C.part(K, 'bflash', {}, 'bfl'), K.ball(0.5, LL2 ? 6 : 8, LL2 ? 4 : 6), flash, { scale: [1.2, 1.2, 1.7] });
  // ================================================================ the sponsons: drums with twin autocannon, between the legs
  for (const [S, sd] of [['p', 1], ['s', -1]]) {
    const Sp = C.part(K, 'sponson_' + S, {}, 'sp' + S);
    add(Sp, K.cyl(0.36, 0.38, 0.55, seg(18, 7)), slag, {});
    add(Sp, new THREE.SphereGeometry(0.36, seg(18, 7), seg(6, 3), 0, TAU, 0, PI / 2), slag, { pos: [0, 0.27, 0], scale: [1, 0.4, 1] });
    add(Sp, K.cyl(0.39, 0.39, 0.06, seg(18, 7), true), tc, { pos: [0, 0.18, 0] });
    box(Sp, 0.3, 0.22, 0.12, cast, [0, 0.02, 0.36]);
    for (const dy of [0.065, -0.065]) {
      add(Sp, K.cyl(0.035, 0.035, 0.6, seg(8, 4)), dark, { rot: [PI / 2, 0, 0], pos: [0, dy, 0.68] });
      if (!LL2) add(Sp, K.cyl(0.05, 0.05, 0.12, seg(8, 4)), dark, { rot: [PI / 2, 0, 0], pos: [0, dy, 0.92] });
    }
    if (!LL2) box(Sp, 0.12, 0.02, 0.02, slit, [0, 0.12, 0.36]);
    add(C.part(K, 'spf_' + S, {}, 'spf' + S), K.ball(0.1, 5, 3), flash, { scale: [1.3, 1.6, 1.8] });
    // the sponson's ring on the hull
    add(Bd, K.cyl(0.4, 0.44, 0.12, seg(18, 7)), cast, { rot: [0, 0, sd * PI / 2], pos: [sd * (HW + 0.0), 2.15, SPON] });
  }
  // ================================================================ the flak ring aft: four barrels, a rail and two gunners
  const Fk = C.part(K, 'flak', {}, 'flak'), Fg = C.part(K, 'flak_guns', {}, 'flkg');
  add(Fk, K.cyl(0.5, 0.52, 0.1, seg(18, 7)), cast, { pos: [0, 0.05, 0] });
  add(Fk, K.cyl(0.12, 0.16, 0.4, seg(10, 5)), dark, { pos: [0, 0.25, 0.1] });
  if (!LL2) { add(Fk, new THREE.TorusGeometry(0.5, 0.015, 4, seg(20, 8)), steel, { rot: [PI / 2, 0, 0], pos: [0, 0.42, 0] }); for (let k = 0; k < 6; k++) { const a = PI * 0.15 + k / 5 * PI * 0.7; Fk.rod([Math.cos(a) * 0.5, 0.1, -Math.sin(a) * 0.5], [Math.cos(a) * 0.5, 0.42, -Math.sin(a) * 0.5], 0.012, steel, { seg: 3 }); } }
  box(Fg, 0.36, 0.2, 0.22, dark, [0, 0, 0]);
  for (let i = 0; i < 4; i++) if (!LL2 || i % 3 === 0) add(Fg, K.cyl(0.024, 0.024, 0.5, LL2 ? 4 : 6), dark, { rot: [PI / 2, 0, 0], pos: [(i - 1.5) * 0.08, 0, 0.32] });
  if (!LL2) box(Fg, 0.42, 0.3, 0.02, cast, [0, 0.05, 0.14], [-0.15, 0, 0]);
  add(C.part(K, 'fflash', {}, 'ffl'), K.ball(0.08, 5, 3), flash, { scale: [3, 1, 1.4] });
  { const T = THREE, CS = 1.3; for (const x of [0.25, -0.25]) C.figCrew(K, 'flak', { name: 'fg' + (x > 0 ? 'p' : 's'), pose: 'hold', ghost: LL2 || (x < 0 && !L0),
      m: new T.Matrix4().compose(new T.Vector3(x, 0.1, -0.22), new T.Quaternion(), new T.Vector3(CS, CS, CS)) }); }
  // ================================================================ the stacks either side of the tower, spark arrestors
  const St = C.part(K, 'stacks', {}, 'stk');
  for (const sd of [1, -1]) {
    add(St, K.cyl(0.2, 0.25, 1.9, seg(14, 6)), cast, { pos: [sd * 0.75, 0.95, 0] });
    add(St, K.cyl(0.26, 0.26, 0.1, seg(14, 6), true), tc, { pos: [sd * 0.75, 1.5, 0] });
    if (!LL2) add(St, K.lathe([[0.2, 0], [0.27, 0.12], [0.27, 0.28], [0.22, 0.3]], seg(14, 6)), dark, { pos: [sd * 0.75, 1.9, 0] });
    if (!LL2) add(St, K.cyl(0.27, 0.27, 0.01, seg(14, 6)), M.custom({ name: 'mesh', color: 0x1a1410, rough: 1 }), { pos: [sd * 0.75, 2.2, 0] });
    if (L0) for (let k = 0; k < 3; k++) add(St, K.cyl(0.255, 0.255, 0.03, 14, true), dark, { pos: [sd * 0.75, 0.3 + k * 0.45, 0] });
  }
  box(Bd, 0.5, 0.03, 0.35, ember, [0, DK + 0.035, -1.18]);
  // ================================================================ the legs
  for (let i = 0; i < 4; i++) {
    const Hp = C.part(K, 'hip' + i, {}, 'h' + i), Th = C.part(K, 'thigh' + i, {}, 't' + i), Sh = C.part(K, 'shin' + i, {}, 's' + i), Ft = C.part(K, 'foot' + i, {}, 'f' + i);
    // The legs are built heavy (about a third thicker than a strider's) so they look able to carry the citadel: the hip
    // drum under a curved armour skirt, a deep box-girder thigh with side plates, a great knee drum under a cop, a
    // tapering cast shin with a greave, the ankle drum and a broad splayed foot.
    // the hip: a drum socketed in the citadel's corner (its axis upright, it turns fore and aft), the thigh's clevis
    add(Hp, K.cyl(0.5, 0.55, 0.75, seg(18, 6)), cast, { pos: [-0.15, -0.05, 0] });
    add(Hp, K.cyl(0.56, 0.56, 0.07, seg(18, 7), true), tc, { pos: [-0.15, 0.28, 0] });
    if (!LL2) for (const s of [-1, 1]) box(Hp, 0.46, 0.5, 0.1, slag, [0.18, 0, s * 0.27]);
    add(Hp, K.cyl(0.2, 0.2, 0.66, seg(12, 6)), steel, { rot: [PI / 2, 0, 0] });
    if (!LL2) add(Hp, C.cbox(K, 0.26, 0.24, 0.34, 0), cast, { pos: [RA[0] - 0.02, RA[1] - 0.02, 0] });
    add(Hp, new THREE.CylinderGeometry(0.66, 0.7, 0.62, seg(14, 5), 1, true, PI / 2 - 0.85, 1.7), slag, { pos: [-0.15, -0.12, 0], side: LL2 ? 'front' : 'double' });
    if (!LL2) add(Hp, new THREE.CylinderGeometry(0.672, 0.672, 0.08, seg(14, 5), 1, true, PI / 2 - 0.85, 1.7), tc, { pos: [-0.15, 0.14, 0], side: 'double' });
    // the thigh: a deep box girder of plate from the hip to the knee, lightening holes glowing, side armour, the knee
    const tq = Math.atan2(K0[1], K0[0]), tl = L1;
    add(Th, C.hull(THREE, [[0, 0.3, 0.28], [0, 0.3, -0.28], [0, -0.3, 0.28], [0, -0.3, -0.28]]
      .concat([[0.12, -0.26], [0.12, 0.26], [-0.12, -0.26], [-0.12, 0.26]].map(([u, c]) => { const p = rot2([tl, u * 2], tq); return [p[0], p[1], c]; }))
      .concat([[-0.3, 0, 0.29], [-0.3, 0, -0.29], [0.3, 0, 0.29], [0.3, 0, -0.29]].map(([u, v, c]) => { const p = rot2([u, v], tq + PI / 2); return [p[0] + K0[0] * 0.5, p[1] + K0[1] * 0.5, c]; }))), slag, {});
    for (const s of [-1, 1]) {
      if (!LL2) { const p = rot2([tl * 0.48, 0], tq); add(Th, C.cbox(K, tl * 0.78, 0.56, 0.05, 0), slag, { pos: [p[0], p[1], s * 0.33], rot: [0, 0, tq] }); }
      if (!LL2) for (const k of [0.3, 0.62]) { const p = rot2([tl * k, 0], tq); add(Th, K.cyl(0.08, 0.08, 0.02, seg(10, 5)), k === 0.3 ? ember : dark, { rot: [PI / 2, 0, 0], pos: [p[0], p[1], s * 0.36] }); }
    }
    if (!LL2) { const p = rot2([tl * 0.5, 0.3], tq); add(Th, C.cbox(K, 0.6, 0.05, 0.44, 0), tc, { pos: [p[0], p[1], 0], rot: [0, 0, tq] }); }
    add(Th, K.cyl(0.42, 0.42, 0.66, seg(16, 5)), cast, { rot: [PI / 2, 0, 0], pos: [K0[0], K0[1], 0] });
    if (!LL2) add(Th, K.cyl(0.24, 0.24, 0.72, seg(12, 6)), steel, { rot: [PI / 2, 0, 0], pos: [K0[0], K0[1], 0] });
    if (!LL2) add(Th, new THREE.SphereGeometry(0.47, seg(14, 6), seg(6, 3), 0, TAU, 0, PI / 2), slag, { pos: [K0[0], K0[1] + 0.02, 0], scale: [1, 0.6, 0.78] });
    if (!LL2) add(Th, C.cbox(K, 0.2, 0.2, 0.3, 0), cast, { pos: [KA[0], KA[1], 0] });
    // the shin: a tapering cast column with a horn over the knee for the knee ram, a greave, bands, the ankle drum
    const sq = SA0;
    add(Sh, C.hull(THREE, [[-0.29, 0.15], [0.29, 0.15], [-0.29, -0.34], [0.29, -0.34]].flatMap(([u, v]) => [[u, v, 0.3], [u, v, -0.3]])
      .concat([[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].map(([u, c]) => { const p = rot2([L2 - 0.22, u], sq); return [p[0], p[1], c * 1.1]; }))), slag, {});
    add(Sh, C.hull(THREE, [[-0.08, 0.05, 0.16], [0.13, 0.05, 0.16], [-0.08, 0.05, -0.16], [0.13, 0.05, -0.16], [KH[0] - 0.07, KH[1] + 0.06, 0.13], [KH[0] + 0.09, KH[1] + 0.06, 0.13], [KH[0] - 0.07, KH[1] + 0.06, -0.13], [KH[0] + 0.09, KH[1] + 0.06, -0.13]]), cast, {});
    if (!LL2) { const p = rot2([L2 * 0.42, 0.25], sq); add(Sh, C.cbox(K, 0.08, 1.7, 0.52, 0), cast, { pos: [p[0], p[1], 0], rot: [0, 0, sq + PI / 2] });
      for (const k of [0.25, 0.5, 0.75]) { const q = rot2([L2 * k, 0], sq); add(Sh, K.cyl(0.25 - 0.03 * k, 0.25 - 0.03 * k, 0.06, seg(12, 6), true), k === 0.5 ? tc : dark, { pos: [q[0], q[1], 0], rot: [0, 0, sq + PI / 2], scale: [1.05, 1, 1.25] }); } }
    { const p = rot2([L2 - 0.1, 0], sq); add(Sh, K.cyl(0.3, 0.3, 0.54, seg(14, 5)), cast, { rot: [PI / 2, 0, 0], pos: [p[0], p[1], 0] }); }
    // the foot: the ankle ball, a broad pad, three splayed toes with cast claws capped in the owner's colour, a heel spur
    if (!LL2) add(Ft, K.ball(0.32, seg(12, 6), seg(8, 4)), steel, {});
    add(Ft, K.cyl(0.46, 0.6, 0.26, seg(16, 7), LL2), cast, { pos: [0, -ANK + 0.13, 0] });
    for (const a of (LL2 ? [-0.85, 0, 0.85] : [-0.85, 0, 0.85, PI])) {
      const len = a === PI ? 0.5 : 0.82, ca = Math.cos(a), sa = Math.sin(a), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
      add(Ft, C.hull(THREE, [[0.2, 0.26, 0.19], [0.2, 0.26, -0.19], [0.2, 0, 0.23], [0.2, 0, -0.23], [len, 0.13, 0.12], [len, 0.13, -0.12], [len, 0, 0.15], [len, 0, -0.15]]), slag, { q, pos: [0, -ANK, 0] });
      if (!LL2) add(Ft, C.hull(THREE, [[len - 0.02, 0.15, 0.13], [len - 0.02, 0.15, -0.13], [len - 0.02, 0, 0.16], [len - 0.02, 0, -0.16], [len + 0.24, 0, 0.03], [len + 0.24, 0, -0.03], [len + 0.16, 0.08, 0]]), a === PI ? dark : tc, { q, pos: [0, -ANK, 0] });
      if (!LL2 && a !== PI) Ft.rod([ca * 0.14, -ANK + 0.32, -sa * 0.14], [ca * (len - 0.12), -ANK + 0.16, -sa * (len - 0.12)], 0.04, steel, { seg: 4 });
    }
    // the rams: a fat cylinder with a gland, the piston rod out of it to its eye
    for (const [R, len, r] of [['ramT', 0.72, 0.13], ['ramK', 0.9, 0.12]]) {
      const Cy = C.part(K, R + i, {}, R + 'c' + i), Pn = C.part(K, R + i + 'p', {}, R + 'p' + i);
      add(Cy, K.cyl(r, r, len, seg(12, 6)), cast, { rot: [0, 0, PI / 2], pos: [len / 2 + 0.05, 0, 0] });
      if (!LL2) add(Cy, K.cyl(r * 1.2, r * 1.2, 0.06, seg(12, 6)), brass, { rot: [0, 0, PI / 2], pos: [len + 0.05, 0, 0] });
      add(Pn, K.cyl(r * 0.45, r * 0.45, 0.85, seg(8, 4)), steel, { rot: [0, 0, PI / 2], pos: [-0.42, 0, 0] });
      if (!LL2) add(Pn, K.cyl(r * 0.8, r * 0.8, 0.14, seg(8, 4)), dark, { rot: [PI / 2, 0, 0] });
    }
  }
  // ================================================================ lights, smoke, fire, muzzles
  K.light({ bone: 'hull', pos: hb([0, BEL + 0.7, HL + 0.6]), color: 0xff6a20, size: 2, day: 0.25, night: 1, flicker: 0.5, label: 'furnace ports' });
  K.light({ bone: 'hull', pos: hb([0, BEL + 0.65, -HL - 0.1]), color: 0xff6a20, size: 1.4, day: 0.1, night: 0.8, flicker: 0.5, label: 'stern grate' });
  K.light({ bone: 'hull', pos: hb([0.28, DK + 1.1, -0.8]), color: 0xe6f2ff, size: 1.8, day: 0.1, night: 1, label: 'arc lamp' });
  K.light({ bone: 'bflash', color: 0xffb060, size: 3, when: 'shot' });
  for (const sd of [1, -1]) {
    K.emit('smoke', { bone: 'stacks', pos: [sd * 0.75, 2.2, 0], rate: { idle: 3, walk: 6, attack: 7 }, life: 3.2, size: [0.35, 1.3], color: 0x1e1a18 });
    K.emit('muzzle', { bone: 'hull', pos: hb([sd * 0.33, BEL + 0.25, HL + 0.85]), dir: [sd * 0.3, -0.1, 1], when: 'shot', size: [0.3, 0.9], color: 0xff8030, weapon: 'flame' });
  }
  K.emit('sparks', { bone: 'stacks', pos: [0.75, 2.2, 0], rate: { walk: 2, attack: 4 }, life: 1.2, size: [0.03, 0.06], color: 0xffa040 });
  K.emit('muzzle', { bone: 'bflash', pos: [0, 0, 0.05], dir: [0, 0, 1], when: 'shot', size: [0.5, 1.4], color: 0xffd090, weapon: 'cannon' });
  for (const S of ['p', 's']) K.emit('muzzle', { bone: 'spf_' + S, dir: [0, 0, 1], when: 'shot', size: [0.12, 0.35], color: 0xfff0c0, weapon: 'autocannon' });
  K.emit('muzzle', { bone: 'fflash', dir: [0, 0, 1], when: 'shot', size: [0.1, 0.3], color: 0xfff0c0, weapon: 'mg' });
  K.emit('fire', { bone: 'hull', pos: hb([0, DK, 0.3]), rate: { death: 24 }, life: 2, size: [0.5, 1.4] });
  K.emit('smoke', { bone: 'hull', pos: hb([0, DK, 0]), rate: { death: 12 }, life: 3, size: [0.6, 1.8], color: 0x1e1a18 });
}
