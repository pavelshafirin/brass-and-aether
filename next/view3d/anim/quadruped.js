// The shared four-legged rig: skeletons, gaits and every clip of the game's beasts (Dire Wolf, Thornback Boar, Mossback
// Behemoth, Bog Spitter, and later mounts) as plain data and pure functions, so any engine can bake or play them.
//
//   skeleton(p)                 -> { bones: [{ name, parent, head: [x,y,z], tail: [x,y,z] }] }   rest pose, standing
//   CLIPS                       -> { name: { loop, kind, dur? } }       the clips the rig knows (clipInfo gives a preset's)
//   clipInfo(clip, p)           -> { dur, loop, stride, speed, gait }    seconds per cycle; tiles and tiles/s for gaits
//   stride(clip, p)             -> tiles travelled per cycle of a gait clip (0 for clips that stand)
//   gaitFor(speed, p)           -> the gait clip for a ground speed in tiles/s
//   pose(clip, phase, p, o)     -> { boneName: { q: [x,y,z,w], t: [x,y,z] } }
//   solve(clip, phase, p, o)    -> { local (as pose), world: { name: { p, q } }, feet: { LF: { contact, tip } ... } }
//   PRESETS                     -> wolf, boar, behemoth, toad
//
// Conventions. y is up, the animal faces +z, so its left side is +x; units are map tiles. Every bone's rest rotation
// is the identity: its rest pose is only where its head and tail are. A pose gives each bone a rotation q about its
// head and a translation t added to its rest offset from its parent's head, both in the parent's frame:
//   local = translate(head - parent.head + t) * rotate(q)
// Rotations: +x pitch puts a forward-pointing bone's tip down, +y yaw turns toward the animal's left (+x), +z roll
// puts the right side down.
//
// Phase is 0..1 over one cycle (loops) or over the whole clip (one-shots: attacks, hit, death). A gait clip is tied to
// distance: play it at phase = distance / stride(clip, p), and a planted paw stays exactly where it was put. The root
// bone never moves; the body sways, bobs and surges about it.
//
// o (per instance, optional): { seed (integer: idle choreography, small differences in carriage, so a pack does not
//   move as clones), look (head yaw in radians toward a target, spread over neck and head), tired (0..1: head low,
//   heavier breathing), wounded (0..1: limps on the left foreleg) }.
// An engine that bakes clips should bake a few seeds of the idle as separate clips and offset each instance's phase.
//
// pose() is pure: no clock, no state, no Math.random. Some clips need a look at their own whole cycle (how the body
// rides on its legs, how a tail swings behind the hips); that is computed once per preset and clip and memoised,
// which does not change any result.
//
// Where the numbers come from (each is also noted where it is used):
//  * Footfall order and limb phase: Hildebrand, "Symmetrical gaits of horses" (Science 150, 1965) and "Analysis of
//    asymmetrical gaits" (J Mammal 58, 1977). Walk: lateral sequence, the forefoot landing about a quarter cycle
//    after the hind foot of its side (dogs near 0.25, "singlefoot").
//  * Dog duty factors: walk about 0.58-0.64, trot about 0.42 (fluoroscopy of several breeds; Malinois 0.58 at
//    1.3 m/s walk, 0.42 at 2.3 m/s trot), Fischer & Lilje, "Dogs in Motion" (2011); Maes et al., "Steady locomotion
//    in dogs: temporal and associated spatial coordination patterns" (J Exp Biol 211, 2008).
//  * Gallop: dogs (and wolves) use a rotary gallop, the leading forelimb on the side opposite the leading hind limb;
//    hoofed runners a transverse gallop (lead on the same side). A gathered suspension follows the forelimbs, an
//    extended one (short or absent in dogs) the hind limbs. Hildebrand 1977; Walter & Carrier, "Ground forces
//    applied by galloping dogs" (J Exp Biol 210, 2007).
//  * Stride length: relative stride = 2.3 x Froude^0.3, gait changes at Froude ~0.5 (walk-trot) and ~2-3 (trot-
//    gallop): Alexander & Jayes, "A dynamic similarity hypothesis for the gaits of quadrupedal mammals" (J Zool 201,
//    1983).
//  * Elephants (the Behemoth): lateral sequence at every speed, limb phase drifting to 0.25, forelimb duty above the
//    hind, never a whole-body flight: Hutchinson et al., "The locomotor kinematics of Asian and African elephants"
//    (J Exp Biol 209, 2006).
//  * Toads: walking is a lateral-sequence diagonal-couplet gait (anuran walking: Ahn, Furrow & Biewener, J Exp Biol
//    207, 2004); a toad's repeated hop is a bound, landing on the hands, rotating over them and setting the feet down
//    to jump again: Reilly et al., "Conquering the world in leaps and bounds: hopping locomotion in toads is actually
//    bounding" (Funct Ecol 29, 2015).
//  * Limbs: proximal and distal segments of a three-segment mammal limb move nearly in parallel (the "pantograph"):
//    Fischer & Blickhan, "The tri-segmented limbs of therian mammals" (J Exp Zool 305A, 2006). Joint limits: dog
//    goniometry (Labradors), Jaegger, Marcellin-Little & Levine, Am J Vet Res 63, 2002 (see LIMITS).
//  * A wet dog shakes at about 4.5 Hz; frequency scales with mass^-0.22: Dickerson et al., "Wet mammals shake at
//    tuned frequencies to dry" (J R Soc Interface 9, 2012).

const PI = Math.PI, TAU = 2 * PI, D2R = PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const frac = (v) => v - Math.floor(v);
// a bump 0 -> 1 -> 0 between a and b, eased at both ends; with a hold it stays at 1 from a+i to b-o
const env = (x, a, i, o, b) => (x <= a || x >= b) ? 0 : x < a + i ? smooth((x - a) / i) : x > b - o ? smooth((b - x) / o) : 1;

// ---------------------------------------------------------------- vectors and quaternions ([x, y, z], [x, y, z, w])
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const vlerp = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const QI = [0, 0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const qAxis = (ax, a) => { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qConj = (q) => [-q[0], -q[1], -q[2], q[3]];
const qRot = (q, v) => {
  const u = [q[0], q[1], q[2]], w = q[3], c1 = cross(u, v), c2 = cross(u, c1);
  return [v[0] + 2 * (w * c1[0] + c2[0]), v[1] + 2 * (w * c1[1] + c2[1]), v[2] + 2 * (w * c1[2] + c2[2])];
};
const qNorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
// body orientation: roll about the spine, then pitch, then yaw
const qEuler = (pitch, yaw, roll) => qMul(qAxis(Y, yaw), qMul(qAxis(X, pitch), qAxis(Z, roll)));
function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  if (d > 0.9995) return qNorm(a.map((v, i) => lerp(v, b[i] * s, t)));
  const th = Math.acos(d), k0 = Math.sin((1 - t) * th) / Math.sin(th), k1 = Math.sin(t * th) / Math.sin(th) * s;
  return a.map((v, i) => v * k0 + b[i] * k1);
}
// rotation matrix (row-major 3x3) to quaternion
function qFromMat(m) {
  const [a, b, c, d, e, f, g, h, i] = m, tr = a + e + i;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; }
  return qNorm(q);
}
// the rotation taking a bone's rest direction and hinge axis onto new ones (no twist about the bone ever creeps in)
function qFrame(d0, n0, d1, n1) {
  const basis = (d, n) => { const a = norm(d); let b = sub(n, mul(a, dot(n, a))); if (len(b) < 1e-6) b = Math.abs(a[1]) < 0.9 ? cross(a, Y) : cross(a, X); b = norm(b); return [a, b, cross(a, b)]; };
  const R = basis(d0, n0), N = basis(d1, n1), m = new Array(9).fill(0);
  for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r * 3 + c] += N[k][r] * R[k][c];
  return qFromMat(m);
}
// a seeded hash in 0..1 (no Math.random anywhere: poses must repeat exactly)
// the pitch of a frame (its +z axis below the horizontal, radians)
function qPitch(q) { const y = 2 * (q[1] * q[2] - q[3] * q[0]), z = 1 - 2 * (q[0] * q[0] + q[1] * q[1]); return Math.atan2(-y, z); }
function hash(i, j = 0) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// a smooth curve through keys [[u, v], ...] (cubic Hermite with Catmull-Rom slopes, flat at the ends)
function keys(u, k) {
  const n = k.length;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (u > k[i + 1][0]) i++;
  const [u0, v0] = k[i], [u1, v1] = k[i + 1], h = u1 - u0, x = (u - u0) / h;
  const tg = (j) => (j <= 0 || j >= n - 1) ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]);
  const t0 = tg(i) * h, t1 = tg(i + 1) * h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}
// the same, closed over a loop of length 1 (the last key is the first again)
function keysLoop(u, k) {
  u = frac(u);
  const ext = [[k[k.length - 2][0] - 1, k[k.length - 2][1]], ...k, [k[1][0] + 1, k[1][1]]];
  let i = 1; while (u > ext[i + 1][0]) i++;
  const [u0, v0] = ext[i], [u1, v1] = ext[i + 1], h = u1 - u0, x = (u - u0) / h;
  const t0 = (ext[i + 1][1] - ext[i - 1][1]) / (ext[i + 1][0] - ext[i - 1][0]) * h, t1 = (ext[i + 2][1] - ext[i][1]) / (ext[i + 2][0] - ext[i][0]) * h;
  const x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}
// cubic Hermite between p0 and p1 with end slopes m0 and m1 (for the paw's swing)
const herm = (p0, p1, m0, m1, s) => { const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1; };
// sample a cyclic table (N values over phase 0..1) with linear interpolation
const cyc = (arr, ph) => { const n = arr.length, x = frac(ph) * n, i = Math.floor(x), k = x - i; return lerp(arr[i % n], arr[(i + 1) % n], k); };
const tab = (arr, ph) => { const n = arr.length - 1, x = clamp(ph) * n, i = Math.min(n - 1, Math.floor(x)), k = x - i; return lerp(arr[i], arr[i + 1], k); };

// Gravity in tiles/s^2. The game draws a Dire Wolf 0.48 tiles at the shoulder and a Rifleman 0.70 tall, so a tile is
// roughly 2 m; 9.81 m/s^2 is then 4.9 tiles/s^2. It sets how high a body flies for a given flight time and where the
// gaits change (Froude number).
export const G = 4.9;

// ---------------------------------------------------------------- gait patterns
// Per foot [touchdown phase, duty factor], the left hind landing at 0. Duty = the share of the cycle the foot is down.
// lift: swing height as a share of leg length; flex: how strongly the spine flexes up and down with the legs
// (gallop) and bend side to side (walk); vault: 1 for walking gaits (the body rides over stiff legs, highest at mid-
// stance), 0 for running ones (it sinks into the legs at mid-stance and flies between); carpus: how far the forepaw
// folds back in the swing (degrees); fpeak: when in the stance a foot pushes hardest (0..1 of the stance).
export const GAITS = {
  // lateral-sequence walk, limb phase 0.25, duty 0.60 hind / 0.63 fore (Hildebrand 1965; Maes et al. 2008: the
  // forelimbs carry about 60% of a dog's weight and stay down a little longer)
  walk: { feet: { LH: [0, 0.60], LF: [0.25, 0.63], RH: [0.5, 0.60], RF: [0.75, 0.63] }, lift: 0.16, vault: 1, flex: 0.3, bend: 1, carpus: 75, roll: 0.05, src: 'Hildebrand 1965; Maes et al. 2008' },
  // trot: diagonal pairs; the hind foot lands a little before its diagonal forefoot ("dissociated" trot,
  // Hildebrand 1965), duty 0.42 (Fischer & Lilje 2011), so two short flights per cycle
  trot: { feet: { LH: [0, 0.42], RF: [0.025, 0.42], RH: [0.5, 0.42], LF: [0.525, 0.42] }, lift: 0.22, vault: 0, flex: 0.25, bend: 0.4, carpus: 105, roll: 0.06, narrow: 0.6, src: 'Hildebrand 1965; Fischer & Lilje 2011' },
  // rotary gallop, right-hind lead, left-fore lead: LH, RH, RF, LF round the body; extended flight after the hind
  // push (short in dogs), gathered flight after the forelimbs (Hildebrand 1977; Walter & Carrier 2007)
  gallop: { feet: { LH: [0, 0.30], RH: [0.10, 0.30], RF: [0.44, 0.31], LF: [0.55, 0.31] }, lift: 0.30, vault: 0, flex: 1, bend: 0.15, carpus: 120, roll: 0.05, narrow: 0.45, fpeak: 0.45, src: 'Hildebrand 1977; Walter & Carrier 2007' },
  // transverse gallop (hoofed runners), lead on the right fore and hind: LH, RH, LF, RF (Hildebrand 1977)
  gallopT: { feet: { LH: [0, 0.32], RH: [0.11, 0.32], LF: [0.46, 0.33], RF: [0.57, 0.33] }, lift: 0.26, vault: 0, flex: 0.55, bend: 0.1, carpus: 100, roll: 0.06, narrow: 0.5, fpeak: 0.45, src: 'Hildebrand 1977' },
  // elephant amble: still lateral sequence, limb phase 0.25, duty below 0.5 behind but no whole-body flight; fore
  // duty above hind (Hutchinson et al. 2006)
  amble: { feet: { LH: [0, 0.50], LF: [0.25, 0.56], RH: [0.5, 0.50], RF: [0.75, 0.56] }, lift: 0.13, vault: 0.6, flex: 0.2, bend: 0.6, carpus: 45, roll: 0.06, src: 'Hutchinson et al. 2006' },
  // the slow elephant walk: limb phase about 0.22, duty 0.70 fore / 0.66 hind (Hutchinson et al. 2006)
  walkSlow: { feet: { LH: [0, 0.66], LF: [0.22, 0.70], RH: [0.5, 0.66], RF: [0.72, 0.70] }, lift: 0.11, vault: 1, flex: 0.2, bend: 0.8, carpus: 35, roll: 0.07, src: 'Hutchinson et al. 2006' },
  // a toad's walk: lateral sequence with diagonal couplets (limb phase ~0.38), slow, duty ~0.7 (Ahn et al. 2004)
  crawl: { feet: { LH: [0, 0.70], LF: [0.38, 0.72], RH: [0.5, 0.70], RF: [0.88, 0.72] }, lift: 0.18, vault: 0.5, flex: 0.2, bend: 1.4, carpus: 50, roll: 0.10, src: 'Ahn, Furrow & Biewener 2004' },
  // a toad's hop is a bound (Reilly et al. 2015): both feet push off together, a flight, the hands land, the body
  // rotates over them, the feet come down just after and push again. The feet stay down long (they sit).
  hop: { feet: { LH: [0.66, 0.54], RH: [0.67, 0.54], LF: [0.38, 0.34], RF: [0.39, 0.34] }, lift: 0.28, vault: 0, flex: 0.6, bend: 0, carpus: 40, roll: 0, fpeak: 0.8, src: 'Reilly et al. 2015' },
};
const LEGS = ['LF', 'RF', 'LH', 'RH'];
const SIDE = { L: 1, R: -1 };

// ---------------------------------------------------------------- presets
// Lengths in tiles, angles in degrees. Legs: seg = [upper, middle, lower (metapodial), toe]; dir = the rest angle of
// the first three from straight down, positive when the lower end is ahead (a dog's humerus slopes back, -36; its
// metacarpus forward, +18); toe = the toe's pitch below horizontal (a hoof stands steep). at = [x, z] of the hip or
// shoulder joint; track = x of the paw; scap / scapDir: the shoulder blade, hanging from its top down to the shoulder
// joint. Gaits name a pattern above and give the speed (tiles/s; the game's own speed for the fast one).
export const PRESETS = {
  // U8 (roster/court.md): 0.85 nose to rump, 0.48 at the withers, brisket at the elbow (0.26), hock 0.17, head 0.20,
  // tail 0.32 in 4 bones, a collar with two cloth streamers (2 bones each). Travels at the rotary gallop (4.4 tiles/s,
  // 1.7 tiles a cycle); trots when slowed below 2.2 (1.0 a cycle).
  wolf: {
    id: 'wolf', name: 'Dire Wolf', mass: 50, pad: 0.016, radius: 0.4,
    hind: { at: [0.06, -0.245], seg: [0.15, 0.16, 0.14, 0.04], dir: [22, -38, 9], toe: 6, track: 0.1, sacrum: [0.06, 0.02], foot: 'digit', panto: 0.8, liftK: 0.7 },
    fore: { at: [0.065, 0.175], scap: 0.14, scapDir: 30, seg: [0.135, 0.16, 0.075, 0.038], dir: [-34, -3, 6], toe: 4, track: 0.1, withers: [0.025, -0.03], foot: 'digit' },
    spine: { arch: 0.008, depth: 0.22, width: 0.07 },
    // carried as outline B of the second approach (DESIGN.md section 9): the neck low and forward, the head heroic
    // (1.2 of nature) with the nose down, the tail carried out behind in a slight sabre curve
    neck: { n: 2, len: 0.17, up: 12, base: [-0.03, 0.055] },
    head: { len: 0.2, pitch: 16, jaw: 0.13, ears: 0.085, earX: 0.044 },
    tail: { n: 4, len: 0.32, down: 28, curl: 8 },
    // gait clips: the pattern used, the speed it is drawn for, and the stride (tiles a cycle) from the design sheet
    // (dynamic similarity, Alexander & Jayes 1983, gives 0.7 / 1.2 / 1.8 for these: close)
    // (the trot is a loping one: the back works more than in a dog's trot)
    gaits: { walk: { use: 'walk', speed: 0.8, stride: 0.66 }, trot: { use: 'trot', speed: 2.0, stride: 1.0, flex: 0.55, stab: 0.3 }, gallop: { use: 'gallop', speed: 4.4, stride: 1.7, dutyK: 0.88 } },
    switch: [[1.1, 'walk'], [2.2, 'trot'], [99, 'gallop']],
    turn: { use: 'walk', deg: 90 },
    // the head is held level while the shoulders work under it (0 bolted to the chest, 1 still in the world)
    stab: 0.75, bounce: 1, lag: 1, tailRun: 0.9, earsRun: 0.6,
    // reach: how far ahead of its centre the striking part gets at the full extension of the attack (tiles; the
    // model's meta.reach, by which the view draws a melee unit toward its target through the attack)
    attack: { clip: 'attackBite', dur: 0.6, reach: 0.55 }, deathDur: 2.0, death: 'side', tailLag: 0.1,
    // the bite on the run (lungeBite, the engine's attack_move): two short galloping strides to the cooldown, drawn
    // at 3 tiles/s (a wolf runs down infantry at 2.4 to 3.2), the snap as the leading forepaw reaches to land, at 0.75
    // of the clip; carry: the head low and the jaws set between bites (the gallop with o.ready, ready_move)
    lunge: { clip: 'lungeBite', use: 'gallop', speed: 3.0, cycles: 2, hit: 0.75, at: 0.4, flex: 1, carry: { neck: 0.12, head: -0.06, jaw: 0.22, ears: 0.65, tail: 0.25 } },
    // the hit is a stagger (a step to catch itself), so it runs longer than a flinch; the breath shows from above
    hit: 'stagger', hitDur: 0.6, breath: 0.06,
    // each idle variant shows at least three different pieces of business that read from the game camera
    idle: { dur: 16, acts: ['look', 'sniff', 'shake', 'yawn', 'shift', 'ears', 'look', 'scratch', 'stretch'], plans: [['look', 'sniff', 'shake', 'ears'], ['stretch', 'scratch', 'look', 'yawn'], ['shift', 'look', 'sniff', 'shake']] }, tailWag: 1,
    extras: [
      // two cloth streamers from the collar, hanging back and down; they trail with a lag and lift at speed
      { name: 'streamerL0', parent: 'neck0', from: ['neck0', 0.35], off: [0.045, 0.02, 0], dir: [0.3, -0.5, -0.8], len: 0.07, kind: 'cloth' },
      { name: 'streamerL1', parent: 'streamerL0', chain: true, len: 0.07, kind: 'cloth' },
      { name: 'streamerR0', parent: 'neck0', from: ['neck0', 0.35], off: [-0.045, 0.02, 0], dir: [-0.3, -0.5, -0.8], len: 0.07, kind: 'cloth' },
      { name: 'streamerR1', parent: 'streamerR0', chain: true, len: 0.07, kind: 'cloth' },
    ],
  },
  // U9: 1.00 nose to rump, 0.56 at the shoulder hump, 0.44 at the croup, elbow at 0.24, head 0.30 carried low, short
  // legs on hooves. Travels at a quick trot (3.2, 1.2 tiles a cycle); charges at a transverse gallop (double speed,
  // 2.0 a cycle). Quill crest (3 bones, raised in the charge and the attack), saddle-cloth fringe (2, lagging).
  boar: {
    id: 'boar', name: 'Thornback Boar', mass: 180, pad: 0.012, radius: 0.48,
    // lying down and getting up (lieDown, getUp): front first both ways, as a pig does
    lie: { lieDown: 1.7, getUp: 1.1 },
    hind: { at: [0.085, -0.31], seg: [0.15, 0.135, 0.095, 0.05], dir: [24, -36, 14], toe: 50, track: 0.085, sacrum: [0.05, 0.02], foot: 'hoof', panto: 0.7, liftK: 0.75 },
    fore: { at: [0.11, 0.20], scap: 0.15, scapDir: 24, seg: [0.135, 0.13, 0.085, 0.05], dir: [-28, -2, 6], toe: 52, track: 0.1, withers: [0.04, -0.03], foot: 'hoof' },
    spine: { arch: 0.03, depth: 0.32, width: 0.17 },
    neck: { n: 2, len: 0.12, up: 8, base: [-0.07, 0.07] },
    head: { len: 0.30, pitch: 34, jaw: 0.17, ears: 0.075, earX: 0.06 },
    tail: { n: 2, len: 0.13, down: 72, curl: 0 },
    // (the charge is the gallop: head down, quills up; the back works more than a pig's would, so the run reads)
    gaits: { walk: { use: 'walk', speed: 0.9, stride: 0.62, lift: 0.13 }, trot: { use: 'trot', speed: 3.2, stride: 1.2, lift: 0.2, dutyK: 0.75, flex: 0.55 }, gallop: { use: 'gallopT', speed: 6.4, stride: 1.75, flex: 0.36, dutyK: 0.7, headDown: 0.3 } },
    switch: [[1.6, 'walk'], [4.6, 'trot'], [99, 'gallop']],
    turn: { use: 'walk', deg: 75 },
    stab: 0.55, bounce: 0.5, lag: 1.1, tailRun: 0.3, earsRun: 0.3, tailLag: 0.1,
    // the gore on the run (goreRun, the engine's attack_move): three trotting strides to the cooldown at 2.9 tiles/s
    // (it runs down infantry at 2.4 to 3.2), the toss as a forefoot plants; carry: the head down and the quills up
    // between blows (the trot with o.ready, ready_move)
    lunge: { clip: 'goreRun', use: 'trot', speed: 2.9, cycles: 3, hit: 0.75, at: 0.05, lift: 0.2, dutyK: 0.75, flex: 0.55, carry: { neck: 0.3, head: 0.1, jaw: 0.08, ears: 0.6, tail: 0.3, quill: 0.9 } },
    attack: { clip: 'attackGore', dur: 1.2, measure: 'gore', reach: 0.62 }, skid: { dur: 1.3, from: 6.4, brake: 0.45, turn: 180 }, deathDur: 1.9, death: 'kick', hit: 'brace', hitDur: 0.5, angry: true,
    // an angry idle: it roots, paws the ground, snorts and shakes its head; each variant has four pieces of business
    idle: { dur: 16, acts: ['root', 'snort', 'look', 'ears', 'headshake', 'shift', 'root', 'look', 'paw'], plans: [['root', 'paw', 'snort', 'headshake'], ['paw', 'look', 'root', 'snort'], ['headshake', 'root', 'ears', 'paw']] }, tailWag: 0.6,
    extras: [
      // the quill crest: three bones along the shield, raised by the state's quill amount
      { name: 'quill0', parent: 'chest', from: ['chest', 0.1], off: [0, 0.03, 0.06], dir: [0, 0.35, -1], len: 0.12, kind: 'quill' },
      { name: 'quill1', parent: 'chest', from: ['chest', 0.1], off: [0, 0.03, -0.06], dir: [0, 0.3, -1], len: 0.12, kind: 'quill' },
      { name: 'quill2', parent: 'spineF', from: ['spineF', 0.3], off: [0, 0.03, 0], dir: [0, 0.25, -1], len: 0.11, kind: 'quill' },
      { name: 'fringeL', parent: 'spineH', from: ['spineH', 0.5], off: [0.15, -0.12, 0], dir: [0.1, -1, 0], len: 0.06, kind: 'cloth' },
      { name: 'fringeR', parent: 'spineH', from: ['spineH', 0.5], off: [-0.15, -0.12, 0], dir: [-0.1, -1, 0], len: 0.06, kind: 'cloth' },
    ],
  },
  // U11: a giant tortoise's build: a rigid domed shell 2.0 long, 1.6 wide, crown 1.30; columnar legs (0.26 thick,
  // feet 0.32 wide) at the shell's corners; neck 3 bones, head 0.40 reaching 0.45 past the shell, tail 2. A slow
  // lateral-sequence amble (1.7 tiles/s, 1.7 a cycle), the shell rolling about 3 degrees. Howdah (rigid), two rider
  // seats and a pennant (2 lagging bones).
  behemoth: {
    id: 'behemoth', name: 'Mossback Behemoth', mass: 6000, pad: 0.03, radius: 1.15, shell: true,
    // pulling up from its amble to strike (haltState): braking over the simulation's 0.3 s settle, the hind feet
    // brought in under it to rear on
    halt: { dur: 0.55, brake: 0.3, gait: 'amble' },
    // lying down and getting up (lieDown, getUp): slow, the forequarters well ahead of the hind
    lie: { lieDown: 2.4, getUp: 1.9, downW: { F: [0.04, 0.5], H: [0.38, 0.96] }, upW: { F: [0.0, 0.5], H: [0.32, 0.96] } },
    hind: { at: [0.44, -0.62], seg: [0.38, 0.33, 0.09, 0.07], dir: [10, -6, 3], splay: [24, 0, 0], toe: 4, track: 0.60, sacrum: [0.30, -0.02], foot: 'pillar', panto: 0.4, pole: [0.25, 0, 1] },
    fore: { at: [0.46, 0.58], scap: 0.22, scapDir: 10, seg: [0.36, 0.35, 0.08, 0.07], dir: [-14, 0, 3], splay: [26, 0, 0], toe: 4, track: 0.62, withers: [0.22, -0.06], foot: 'pillar', pole: [0.25, 0.2, -1] },
    spine: { arch: 0.10, depth: 0.95, width: 0.80 },
    // (the model's outline D: a long neck carried up out of the shell's front, a heavy horned head, a long tail with
    // a club, so that from above the head, horns and tail show well past the shell)
    neck: { n: 3, len: 0.62, up: 18, base: [-0.42, 0.05] },
    head: { len: 0.56, pitch: 20, jaw: 0.3, ears: 0, earX: 0 },
    tail: { n: 2, len: 0.64, down: 30, curl: 10 },
    gaits: { walk: { use: 'walkSlow', speed: 0.9, stride: 1.2 }, amble: { use: 'amble', speed: 1.7, stride: 1.7, flex: 0, bend: 0 } },
    switch: [[1.25, 'walk'], [99, 'amble']],
    turn: { use: 'walkSlow', deg: 40 },
    stab: 0.5, bounce: 0.5, lag: 2.2, rigid: true, tailRun: 0.1, earsRun: 0,
    // (the blow reaches furthest with the head's sweep; the stomp's splash covers the rest)
    attack: { clip: 'attackSlam', dur: 1.8, measure: 'slam', reach: 1.55 }, deathDur: 3.4, death: 'building', thud: 0.03, hit: 'quake', hitDur: 1.0,
    // ([beasts6] it stood dead still from the game camera: deep slow breaths that lift the shell, a weight shift you
    // can see, the head swinging wider, and in every plan a shake that rattles the moss on its back)
    idle: { dur: 20, acts: ['chew', 'look', 'headlift', 'shift', 'chew', 'blink', 'look', 'shake'], plans: [['chew', 'look', 'shake', 'shift', 'headlift'], ['shift', 'headlift', 'chew', 'look', 'shake'], ['shake', 'look', 'chew', 'shift', 'headlift']] }, tailWag: 0.6,
    idleK: { breath: 2.4, sway: 2.2, head: 1.5 },
    extras: [
      // three saplings rooted on the shell (the front crag's left flank, its right flank, the rear crag's left), swaying
      // with the beast's motion and a slow wind (models/behemoth.js hangs their trunks and crowns on these)
      { name: 'plant0', parent: 'body', from: ['body', 0], off: [0.341, -0.045, 0.125], dir: [0, 1, 0], len: 0.45, kind: 'sway' },
      { name: 'plant1', parent: 'body', from: ['body', 0], off: [-0.176, 0.067, 0.274], dir: [0, 1, 0], len: 0.4, kind: 'sway' },
      { name: 'plant2', parent: 'body', from: ['body', 0], off: [0.173, 0.196, -0.295], dir: [0, 1, 0], len: 0.36, kind: 'sway' },
      // the howdah: a wicker platform lashed into the saddle between the crags (its deck's top at the bone's head), two
      // archers seated back to back looking out to either side, the banner's pole at the deck's rear left corner
      { name: 'howdah', parent: 'body', from: ['body', 0], off: [0, 0.25, 0.02], dir: [0, 1, 0], len: 0.3, kind: 'rigid' },
      { name: 'seatL', parent: 'howdah', from: ['howdah', 0], off: [0.11, 0, 0.0], dir: [1, 0, 0], len: 0.1, kind: 'rigid' },
      { name: 'seatR', parent: 'howdah', from: ['howdah', 0], off: [-0.11, 0, 0.0], dir: [-1, 0, 0], len: 0.1, kind: 'rigid' },
      // each archer's drawing arm, from its shoulder: turned per instance by the model's 'rider' channel (draw and loose)
      { name: 'drawL', parent: 'seatL', from: ['seatL', 0], off: [0, 0.2, 0], dir: [1, 0, 0], len: 0.08, kind: 'rigid' },
      { name: 'drawR', parent: 'seatR', from: ['seatR', 0], off: [0, 0.2, 0], dir: [-1, 0, 0], len: 0.08, kind: 'rigid' },
      { name: 'pennant0', parent: 'howdah', from: ['howdah', 0], off: [0.27, 0.58, -0.17], dir: [0, -0.15, -1], len: 0.22, kind: 'cloth' },
      { name: 'pennant1', parent: 'pennant0', chain: true, len: 0.22, kind: 'cloth' },
    ],
  },
  // U10: a giant marsh toad, sprawled: 0.80 long sitting, 0.62 wide at the hips, back at 0.34, the head up at 0.42,
  // knees out to about 0.45. Hops at 2.4 tiles/s (0.9 a hop, the body rising about 0.1), crawls below 1.2 (0.4 a cycle).
  // Throat sac and acid bladder are scale bones; eyes retract (they move down into the head).
  toad: {
    id: 'toad', name: 'Bog Spitter', mass: 120, pad: 0.012, radius: 0.42, sprawl: true,
    // settling and rising (lieDown, getUp): a squat, every leg folding at once, the hind a shade behind
    lie: { lieDown: 0.9, getUp: 0.6, downW: { F: [0.05, 0.85], H: [0.12, 0.95] }, upW: { F: [0.0, 0.8], H: [0.05, 0.9] } },
    // (the hind leg folded in a Z along the flank, seen from above: the thigh out to a knee past the hips, the shank
    // back and in to the heel beside the rump, the long foot forward and out; the forelegs' elbows out high and the
    // hands turned in, so the sitting toad is wider behind than in front, as a real one is)
    hind: { at: [0.13, -0.20], seg: [0.28, 0.24, 0.13, 0.17], dir: [35, -70, 85], splay: [78, -40, 45], toe: 0, track: 0.41, sacrum: [0.06, 0.04], foot: 'flat', panto: 0, pole: [0.85, 0.5, 0.3] },
    fore: { at: [0.12, 0.13], scap: 0.06, scapDir: 30, seg: [0.18, 0.12, 0.05, 0.06], dir: [-5, 10, 20], splay: [85, 25, -40], toe: 0, track: 0.29, withers: [0.025, -0.02], foot: 'hand', pole: [0.5, 0.4, -1] },
    spine: { arch: 0.02, depth: 0.2, width: 0.27 },
    neck: { n: 1, len: 0.05, up: 25, base: [-0.04, 0.03] },
    head: { len: 0.24, pitch: 6, jaw: 0.22, ears: 0, earX: 0 },
    tail: { n: 0, len: 0 },
    gaits: { walk: { use: 'crawl', speed: 0.6, stride: 0.4, lift: 0.08 }, hop: { use: 'hop', speed: 2.4, stride: 0.9, arc: 0.09, lift: 0.12 } },
    switch: [[1.2, 'walk'], [99, 'hop']],
    // (50 degrees a cycle: at 60 the forehand, planted far round to the side, reached full stretch just after lift-off
    // and its wrist snapped through)
    turn: { use: 'crawl', deg: 50, lift: 0.08 },
    stab: 0.3, bounce: 1, lag: 0.8, tailRun: 0, earsRun: 0, hopStretch: 0.93,
    // (each landing of the hop comes down heavily onto the hands and belly: thud)
    attack: { clip: 'attackSpit', dur: 1.15, measure: 'spit' }, deathDur: 2.2, death: 'back', thud: 0.03,
    idle: { dur: 16, acts: ['blink', 'shift', 'tongue', 'look', 'blink', 'tongue', 'look', 'croak'], plans: [['croak', 'blink', 'tongue', 'shift'], ['look', 'croak', 'shift', 'tongue'], ['tongue', 'shift', 'croak', 'blink']] }, tailWag: 0,
    extras: [
      { name: 'throat', parent: 'head', from: ['jaw', 0.45], off: [0, -0.02, 0], dir: [0, -1, 0], len: 0.04, kind: 'scale' },
      { name: 'bladder', parent: 'chest', from: ['spineF', 0.6], off: [0, 0.03, 0], dir: [0, 1, 0], len: 0.08, kind: 'scale' },
      { name: 'eyeL', parent: 'head', from: ['head', 0.3], off: [0.1, 0.07, 0], dir: [0, 1, 0], len: 0.04, kind: 'eye' },
      { name: 'eyeR', parent: 'head', from: ['head', 0.3], off: [-0.1, 0.07, 0], dir: [0, 1, 0], len: 0.04, kind: 'eye' },
    ],
  },
};

// The clips the rig knows. kind: gait (tied to distance), turn (tied to the turn), stand (loops in place), act
// (attacks: seamless loops that start and end on the held ready pose, so an engine can repeat one every cooldown;
// clipInfo gives the phase of the blow, `hit`), once (plays once and holds its last pose).
export const CLIPS = {
  idle: { kind: 'stand', loop: true }, rest: { kind: 'stand', loop: true }, sleep: { kind: 'stand', loop: true },
  sit: { kind: 'stand', loop: true }, sitDown: { kind: 'once', loop: false },
  lieDown: { kind: 'once', loop: false }, getUp: { kind: 'once', loop: false },
  walk: { kind: 'gait', loop: true }, trot: { kind: 'gait', loop: true }, gallop: { kind: 'gait', loop: true },
  amble: { kind: 'gait', loop: true }, hop: { kind: 'gait', loop: true }, turnInPlace: { kind: 'turn', loop: true },
  attackBite: { kind: 'act', loop: true }, attackGore: { kind: 'act', loop: true }, attackSlam: { kind: 'act', loop: true },
  attackSpit: { kind: 'act', loop: true }, stomp: { kind: 'once', loop: false }, hit: { kind: 'once', loop: false },
  // blows struck on the run (the engine's attack_move, played by time over one cooldown): the preset's run gait
  // (p.lunge) carries the legs and the body, the strike is laid over it (lungeState)
  lungeBite: { kind: 'act', loop: true, lunge: true }, goreRun: { kind: 'act', loop: true, lunge: true },
  death: { kind: 'once', loop: false }, skid: { kind: 'once', loop: false }, halt: { kind: 'once', loop: false },
  // the Behemoth's Stomp ordered on the walk: the halt's braking flowing straight into the rear (haltStompState)
  haltStomp: { kind: 'once', loop: false },
};
// when the blow lands in each attack (seconds from the clip's start, the ready pose)
// ... except the clips in FROM_START, played once from their start like a cast: the Behemoth's Stomp (the game rears
// it up for data stomp.delay s and puts the knock on the stamp; started at the stamp, as it was, the knock came first
// and the clip ended rearing up again)
const FROM_START = new Set(['stomp', 'haltStomp']);
// (haltStomp: its stamp on the game's data stomp.delay, 0.7 s, from the order that stopped the walk: HALT_STOMP)
const HALT_STOMP = { hit: 0.7, dur: 1.2 };
const HIT_AT = { attackBite: 0.2, attackGore: 0.48, attackSlam: 0.75, attackSpit: 0.32, stomp: 0.75, haltStomp: HALT_STOMP.hit };

// ---------------------------------------------------------------- skeleton
const memo = new WeakMap();
function cache(p) { let c = memo.get(p); if (!c) { c = new Map(); memo.set(p, c); } return c; }
function once(p, key, fn) { const c = cache(p); if (!c.has(key)) c.set(key, fn()); return c.get(key); }

// a segment's direction from its angle off straight down (forward positive) and its splay outward (side sign s)
function segDir(phi, splay, s) {
  const f = phi * D2R, o = (splay || 0) * D2R;
  return norm([Math.sin(o) * s, -Math.cos(f) * Math.cos(o), Math.sin(f) * Math.cos(o)]);
}
function toeDir(pitch, splay, s) { const t = pitch * D2R, o = (splay || 0) * D2R; return norm([Math.sin(o) * s * Math.cos(t), -Math.sin(t), Math.cos(o) * Math.cos(t)]); }

// the rest pose: every joint placed from the preset, standing on y = 0
function rig(p) {
  return once(p, 'rig', () => {
    const J = {}, bones = [], B = {};
    // a leg hung from its top joint; returns the joints top-down and the vertical drop from the top to the pads
    const leg = (L, s) => {
      const sp = L.splay || [0, 0, 0], d = L.dir.map((a, i) => segDir(a, sp[i], s)), t = toeDir(L.toe, sp[2] * 0.5, s);
      const j = [[0, 0, 0]];
      for (let i = 0; i < 3; i++) j.push(madd(j[i], d[i], L.seg[i]));
      j.push(madd(j[3], t, L.seg[3]));
      return { j, drop: -j[4][1] };
    };
    const hindR = leg(p.hind, 1), foreR = leg(p.fore, 1);
    const hipY = hindR.drop + p.pad;
    // the scapula hangs from its top: the shoulder joint is scap below it along scapDir (down and forward)
    const scapV = mul(segDir(p.fore.scapDir, 0, 1), p.fore.scap);
    const shY = foreR.drop + p.pad;
    const scapTopY = shY - scapV[1];
    for (const [S, s] of [['L', 1], ['R', -1]]) {
      const h = leg(p.hind, s), f = leg(p.fore, s);
      const hip = [p.hind.at[0] * s, hipY, p.hind.at[1]], sh = [p.fore.at[0] * s, shY, p.fore.at[1]];
      // lean each leg in so its paw lands on its track (x), spread down the leg by height
      const fit = (top, legj, track) => { const dx = track * s - (top[0] + legj[4][0]); return legj.map((q) => add(add(top, q), [dx * (-q[1]) / Math.max(1e-6, -legj[4][1]), 0, 0])); };
      J['H' + S] = fit(hip, h.j, p.hind.track);
      J['F' + S] = fit(sh, f.j, p.fore.track);
      J['scapTop' + S] = sub(J['F' + S][0], [scapV[0] * s, scapV[1], scapV[2]]);
    }
    const sacrum = [0, hipY + p.hind.sacrum[0], p.hind.at[1] + p.hind.sacrum[1]];
    const withers = [0, scapTopY + p.fore.withers[0], J.scapTopL[2] + p.fore.withers[1]];
    const mid = [0, (sacrum[1] + withers[1]) / 2 + p.spine.arch, (sacrum[2] + withers[2]) / 2];
    const neckBase = [0, withers[1] + p.neck.base[0], withers[2] + p.neck.base[1]];
    const nd = [0, Math.sin(p.neck.up * D2R), Math.cos(p.neck.up * D2R)];
    const hd = [0, -Math.sin(p.head.pitch * D2R), Math.cos(p.head.pitch * D2R)];
    const bone = (name, parent, head, tail) => { const b = { name, parent, head, tail }; bones.push(b); B[name] = b; return b; };
    bone('root', null, [0, 0, 0], [0, 0, 0.1]);
    bone('body', 'root', mid, add(mid, [0, -0.1 * p.spine.depth, 0]));
    bone('spineF', 'body', mid, withers);
    bone('chest', 'spineF', withers, neckBase);
    bone('spineH', 'body', mid, sacrum);
    const tailBase = add(sacrum, [0, -0.01 * p.spine.depth, -0.06 * p.spine.depth - 0.01]);
    bone('pelvis', 'spineH', sacrum, tailBase);
    bone('belly', 'body', add(mid, [0, -0.45 * p.spine.depth, 0]), add(mid, [0, -p.spine.depth, 0]));
    let prev = 'chest', at = neckBase;
    for (let i = 0; i < p.neck.n; i++) { const nx = madd(at, nd, p.neck.len / p.neck.n); bone('neck' + i, prev, at, nx); prev = 'neck' + i; at = nx; }
    const skull = at;
    bone('head', prev, skull, madd(skull, hd, p.head.len));
    const jd = [0, -Math.sin((p.head.pitch + 4) * D2R), Math.cos((p.head.pitch + 4) * D2R)];
    const jawAt = add(madd(skull, hd, p.head.len * 0.08), [0, -p.head.len * 0.12, 0]);
    bone('jaw', 'head', jawAt, madd(jawAt, jd, p.head.jaw));
    if (p.head.ears > 0) for (const [S, s] of [['L', 1], ['R', -1]]) {
      const e = add(skull, [p.head.earX * s, p.head.len * 0.13, p.head.len * 0.06]);
      bone('ear' + S, 'head', e, add(e, [p.head.ears * 0.25 * s, p.head.ears * 0.93, -p.head.ears * 0.25]));
    }
    prev = 'pelvis'; at = tailBase;
    for (let i = 0; i < p.tail.n; i++) {
      const a = (p.tail.down + (p.tail.curl || 0) * i) * D2R, nx = madd(at, [0, -Math.sin(a), -Math.cos(a)], p.tail.len / p.tail.n);
      bone('tail' + i, prev, at, nx); prev = 'tail' + i; at = nx;
    }
    for (const [S] of [['L'], ['R']]) {
      const f = J['F' + S], h = J['H' + S];
      bone('scap' + S, 'chest', J['scapTop' + S], f[0]);
      bone('hum' + S, 'scap' + S, f[0], f[1]); bone('rad' + S, 'hum' + S, f[1], f[2]);
      bone('metaF' + S, 'rad' + S, f[2], f[3]); bone('toeF' + S, 'metaF' + S, f[3], f[4]);
      bone('fem' + S, 'pelvis', h[0], h[1]); bone('tib' + S, 'fem' + S, h[1], h[2]);
      bone('metaH' + S, 'tib' + S, h[2], h[3]); bone('toeH' + S, 'metaH' + S, h[3], h[4]);
    }
    // extra bones the design asks for (streamers, quills, a howdah, a throat sac...): placed along a named bone,
    // or chained on from the previous one
    for (const e of p.extras || []) {
      let h, d;
      if (e.chain) { const pb = B[e.parent]; h = pb.tail; d = norm(sub(pb.tail, pb.head)); }
      else { const fb = B[e.from[0]]; h = add(vlerp(fb.head, fb.tail, e.from[1]), e.off || [0, 0, 0]); d = norm(e.dir); }
      bone(e.name, e.parent, h, madd(h, d, e.len)).extra = e;
    }
    for (const b of bones) b.off = b.parent ? sub(b.head, B[b.parent].head) : b.head.slice();
    // derived sizes used everywhere below
    const legLen = (L) => L.seg[0] + L.seg[1] + L.seg[2];
    const info = {
      hipH: hipY, shH: shY, L: withers[2] - sacrum[2], legH: legLen(p.hind), legF: legLen(p.fore),
      girdleZ: { F: J.FL[0][2], H: J.HL[0][2] }, tip: { LF: J.FL[4], RF: J.FR[4], LH: J.HL[4], RH: J.HR[4] },
      // the knee's rest bend, which side it lies on: the IK keeps each leg bending the way it was built
      bend: {},
    };
    for (const leg of LEGS) {
      const j = J[(leg[1] === 'F' ? 'F' : 'H') + leg[0]], d = norm(sub(j[2], j[0])), k = sub(j[1], j[0]);
      info.bend[leg] = norm(sub(k, mul(d, dot(k, d))));
    }
    return { bones, B, J, info, order: bones.map((b) => b.name) };
  });
}
export function skeleton(p) { const r = rig(p); return { bones: r.bones.map((b) => Object.assign({ name: b.name, parent: b.parent, head: b.head.slice(), tail: b.tail.slice() }, b.extra ? { kind: b.extra.kind } : {})) }; }

// ---------------------------------------------------------------- clip timing
function gaitOf(p, clip) {
  return once(p, 'gait:' + clip, () => {
    const pg = clip === 'turnInPlace' ? p.turn : CLIPS[clip] && CLIPS[clip].lunge ? p.lunge : p.gaits[clip];
    if (!pg) return null;
    const base = GAITS[pg.use], g = Object.assign({}, base, pg, { feet: Object.assign({}, base.feet) });
    // a kind whose legs are short for its stride keeps each foot down for less of the cycle (duty falls with speed:
    // about 0.25 in a dog's fast gallop, Hildebrand 1977); the footfall order and timing stay
    if (pg.dutyK) for (const k of Object.keys(g.feet)) g.feet[k] = [g.feet[k][0], g.feet[k][1] * pg.dutyK];
    const r = rig(p).info, h = r.hipH;
    if (clip === 'turnInPlace') {
      // turning on the spot: the walk's footfalls at a gentle cadence, the body turning deg per cycle
      const w = p.gaits.walk, s = stride('walk', p);
      g.speed = 0; g.stride = 0; g.turn = (p.turn.deg || 90) * D2R; g.dur = s / w.speed * 1.1;
      return g;
    }
    // a run under a blow (p.lunge): `cycles` strides in exactly one cooldown at the speed it is drawn for, so the clip
    // loops on itself from bite to bite while the chase goes on
    if (CLIPS[clip] && CLIPS[clip].lunge) { g.dur = p.attack.dur / pg.cycles; g.stride = pg.speed * g.dur; g.Fr = pg.speed * pg.speed / (G * h); return g; }
    // stride from dynamic similarity, relative stride = 2.3 Fr^0.3 (Alexander & Jayes 1983), unless the preset gives it
    const Fr = g.speed * g.speed / (G * h);
    g.stride = pg.stride || 2.3 * h * Math.pow(Fr, 0.3);
    g.dur = g.stride / g.speed; g.Fr = Fr;
    return g;
  });
}
// the preset with its run under a blow (p.lunge) drawn at another speed (the same clip baked at several speeds, so an
// engine can blend the two that bracket the unit's speed, as it does the gaits); one object per speed, so the rig's
// caches, kept per preset, hold for it
const LUNGE_AT = new WeakMap();
export function lungeAt(p, speed) {
  if (!p.lunge || !speed || speed === p.lunge.speed) return p;
  let m = LUNGE_AT.get(p); if (!m) LUNGE_AT.set(p, m = new Map());
  if (!m.has(speed)) m.set(speed, Object.assign({}, p, { lunge: Object.assign({}, p.lunge, { speed }) }));
  return m.get(speed);
}
export function stride(clip, p) { const g = CLIPS[clip] && CLIPS[clip].kind === 'gait' ? gaitOf(p, clip) : null; return g ? g.stride : 0; }
export function clipInfo(clip, p) {
  const c = CLIPS[clip]; if (!c) return null;
  if (c.lunge) { if (!p.lunge) return null; const g = gaitOf(p, clip); return { dur: p.attack.dur, loop: true, stride: 0, speed: p.lunge.speed, hit: p.lunge.hit, run: g.stride * p.lunge.cycles }; }
  if (c.kind === 'gait' || c.kind === 'turn') { const g = gaitOf(p, clip); return g ? { dur: g.dur, loop: true, stride: g.stride, speed: g.speed, gait: g.use, turn: g.turn || 0 } : null; }
  const dur = clip === 'idle' ? p.idle.dur : clip === 'rest' ? 12 : clip === 'sleep' ? 14 : clip === 'sit' ? 10 : clip === 'sitDown' ? 1.1
    : clip === 'lieDown' || clip === 'getUp' ? ((p.lie || {})[clip] || (clip === 'lieDown' ? 1.6 : 1.1))
    : clip === 'skid' ? p.skid.dur : clip === 'halt' ? p.halt.dur : clip === 'haltStomp' ? HALT_STOMP.dur : clip === 'hit' ? (p.hitDur || 0.4 * Math.pow(p.mass / 60, 0.12)) : clip === 'death' ? p.deathDur : clip === 'stomp' ? 1.25 : p.attack.dur;   // (the Stomp: its stamp at 0.75 s on the game's data stomp.delay, its settling on stomp.post)
  const o = { dur, loop: c.loop, stride: 0, speed: 0 };
  // (the skid carries the body on: the root's own motion, from rootMotion)
  if (clip === 'skid') { const e = rootMotion('skid', 1, p); o.dist = e.z; o.turn = e.yaw; o.speed = p.skid.from; }
  // (the halt carries the body on as it brakes: haltRoot)
  if (clip === 'halt' || clip === 'haltStomp') { o.dist = haltRoot(p, p.halt.dur); o.speed = gaitOf(p, p.halt.gait).speed; }
  // the blow at phase 0 (see stateOf); ready: the phase of the held ready pose, between the recovery and the wind-up
  if (HIT_AT[clip] !== undefined) { o.hit = 0; o.ready = 1 - HIT_AT[clip] / dur; }
  // (the Stomp is played once from its start, standing, to its stamp at hit and the settling after: FROM_START)
  if (FROM_START.has(clip)) { o.hit = HIT_AT[clip] / dur; delete o.ready; }
  return o;
}
// the gait for a ground speed: walk below Froude 0.5, trot (or amble) below ~2.5, gallop (or hop) above
// (Alexander & Jayes 1983), among the gaits the preset has
export function gaitFor(speed, p) {
  if (!(speed > 0.02)) return 'idle';
  // the design sheets set where each kind changes gait (tiles/s)
  if (p.switch) { for (const [v, c] of p.switch) if (speed < v && p.gaits[c]) return c; return p.switch[p.switch.length - 1][1]; }
  const Fr = speed * speed / (G * rig(p).info.hipH), has = (k) => !!p.gaits[k];
  if (has('hop')) return Fr < 1.2 ? 'walk' : 'hop';
  if (has('amble')) return Fr < 0.3 ? 'walk' : 'amble';
  if (Fr < 0.5 || !has('trot')) return 'walk';
  if (Fr < 2.5 || !has('gallop')) return 'trot';
  return 'gallop';
}
// the clips a preset has, in a useful order
export function clipsOf(p) {
  const c = ['idle', ...Object.keys(p.gaits), 'turnInPlace', p.attack.clip];
  if (p.id === 'behemoth') c.push('stomp');
  c.push('hit', 'death', 'rest', 'sleep');
  if (p.id === 'wolf') c.push('sitDown', 'sit');
  if (p.lie) c.push('lieDown', 'getUp');
  if (p.skid) c.push('skid');
  if (p.halt) c.push('halt');
  if (p.halt && p.id === 'behemoth') c.push('haltStomp');
  if (p.lunge) c.push(p.lunge.clip);
  return c;
}

// The skid and wheel-round (p.skid: { dur, from: the speed it brakes from, brake: seconds, turn: degrees }): a
// charger overshoots, brakes with its forelegs braced out in front and its hooves sliding, then wheels round on its
// forehand to face back. The body travels: rootMotion gives the root's place and facing at phase u, in the frame it
// started in (x left, z forward, yaw positive to the left); an engine moves the unit by it (or the page does).
export function rootMotion(clip, u, p) {
  if (clip !== 'skid' || !p.skid) return { x: 0, z: 0, yaw: 0 };
  const k = p.skid, t = clamp(u) * k.dur, tb = k.brake, v0 = k.from, f = rig(p).info.girdleZ.F;
  const sl = t < tb ? v0 * t - 0.5 * (v0 / tb) * t * t : 0.5 * v0 * tb;
  const yaw = (k.turn || 180) * D2R * smooth((t - tb * 0.9) / (k.dur - tb - 0.25));
  // (it pivots about its forehand: the shoulders stay where they are while the hindquarters swing round)
  return { x: -f * Math.sin(yaw), z: sl + f - f * Math.cos(yaw), yaw };
}
function skidState(p, u, o) {
  const r = rig(p), info = r.info, Lb = info.L, st = standState(p), k = p.skid, T = k.dur, t = clamp(u) * T, tb = k.brake;
  const pose = (tt) => rootMotion('skid', tt / T, p);
  const toWorld = (P, v) => { const c = Math.cos(P.yaw), sn = Math.sin(P.yaw); return [P.x + v[0] * c + v[2] * sn, v[1], P.z - v[0] * sn + v[2] * c]; };
  const toRoot = (P, w) => { const c = Math.cos(P.yaw), sn = Math.sin(P.yaw), dx = w[0] - P.x, dz = w[2] - P.z; return [dx * c - dz * sn, w[1], dx * sn + dz * c]; };
  const brake = env(t, 0, 0.08, 0.25, tb + 0.05), wheel = env(t, tb * 0.8, 0.15, 0.2, T - 0.2), settle = env(t, T - 0.3, 0.1, 0.25, T + 0.2);
  // braking: the haunches drop and the chest rears back against the forelegs, the head comes up; then the wheel:
  // the spine bends into the turn, the head leads it round, the body leans out; then a snort, head low again
  st.body.pitch = -0.14 * brake + 0.03 * settle; st.body.y = -0.05 * Lb * brake - 0.02 * Lb * wheel; st.hipPitch = 0.16 * brake;
  st.body.roll = -0.08 * wheel; st.spine.bend = 0.3 * wheel; st.spine.flex = 0.1 * brake;
  st.neck.pitch = -0.2 * brake + 0.25 * settle + 0.1 * wheel; st.neck.yaw = 0.55 * wheel; st.head.yaw = 0.25 * wheel; st.head.pitch = -0.1 * brake;
  st.ears.L = [-0.2 * brake + 0.4 * wheel, 0]; st.ears.R = [-0.2 * brake + 0.4 * wheel, 0]; st.quill = 1 - 0.4 * smooth((t - T + 0.4) / 0.4);
  st.jaw = 0.25 * brake + 0.3 * env(t, T - 0.2, 0.04, 0.12, T);
  st.tailBase = { pitch: 0.4 * brake, yaw: -0.4 * wheel };
  // the feet: braced out in front and sliding with the body while it brakes (not planted); then each steps round,
  // planted between its steps on the ground (fixed in the world), ending in the standing stance
  const braced = (leg) => add(info.tip[leg], [0, 0, (leg[1] === 'F' ? 0.2 : 0.07) * Lb]);
  // (the hindquarters swing furthest round the forehand, so the hind feet take five quick steps to the forefeet's
  // three; the left and right feet of a pair alternate)
  const sc = T / 1.3, P = pose(t), steps = {};
  for (const leg of LEGS) {
    const fore = leg[1] === 'F', n = fore ? 3 : 5, w0 = (fore ? 0.48 : 0.42) * sc, w1 = (fore ? 1.16 : 1.12) * sc, per = (w1 - w0) / n, off = leg[0] === 'R' ? per * 0.5 : 0;
    steps[leg] = []; for (let i = 0; i < n; i++) steps[leg].push([w0 + off + i * per, w0 + off + i * per + per * 0.6]);
  }
  for (const leg of LEGS) {
    const ls = st.legs[leg], S = steps[leg];
    if (t < S[0][0]) {
      // planting the brace (a quick step out in front), then sliding with the body
      const a = info.tip[leg], b = braced(leg), q = smooth(t / 0.1);
      ls.tip = [a[0], p.pad + 0.04 * Lb * Math.sin(PI * clamp(t / 0.1)), lerp(a[2], b[2], q)];
      ls.contact = false; ls.meta = leg[1] === 'F' ? p.fore.dir[2] * D2R - 0.25 * brake : null; ls.toe = -0.2 * brake;
      continue;
    }
    // anchors: where the foot is set down at the end of each step, in the world (the root's pose a little later)
    // (set down where the body will be halfway through the stance that follows, so it drifts as little either way)
    const anchor = (i) => i < 0 ? toWorld(pose(S[0][0]), braced(leg)) : toWorld(pose(i === S.length - 1 ? T : Math.min(T, (S[i][1] + S[i + 1][0]) / 2)), info.tip[leg]);
    let w = null;
    for (let i = 0; i < S.length; i++) {
      const [a, b] = S[i];
      if (t < a) { w = anchor(i - 1); ls.contact = true; break; }
      if (t < b) { const q = (t - a) / (b - a), A = anchor(i - 1), B = anchor(i); w = [lerp(A[0], B[0], smooth(q)), p.pad + 0.07 * Lb * Math.sin(PI * q), lerp(A[2], B[2], smooth(q))]; ls.contact = false; ls.swing = q; ls.toe = 0.3 * Math.sin(PI * q); break; }
    }
    if (!w) { w = anchor(S.length - 1); ls.contact = true; }
    ls.tip = toRoot(P, [w[0], ls.contact ? p.pad : w[1], w[2]]);
    if (!ls.contact) ls.tip[1] = w[1];
  }
  return st;
}

// The halt (p.halt: { dur, brake, gait }): a heavy beast pulling up from its gait to stand, begun at the gait's phase
// o.phase0 (an engine bakes a few and starts the nearest, so the first frame is the gait's own pose). The body brakes
// evenly over `brake` s (haltRoot: the root's travel, forward; the engine draws the body on by it), the gait carried
// on by the ground covered so the planted feet stay put and the swinging ones land; a foot that would lift meanwhile
// stays down. Then the hind feet are brought in under it (the trailing one first), as a beast about to rear sets
// them; the fore feet stay where they landed. The weight carries forward over the forelegs as it brakes (the chest
// dips, the head nods on) and settles back (a dip of the whole body), so the stop reads as mass, not a cut.
export function haltRoot(p, t) {
  const k = p.halt, v = gaitOf(p, k.gait).speed, tb = k.brake;
  return t < tb ? v * (t - t * t / (2 * tb)) : v * tb / 2;
}
function haltPlan(p, ph0, o, stomp) {
  return once(p, (stomp ? 'haltStomp' : 'halt') + ph0, () => {
    // per foot, in the ground's frame (the root's at t = 0; z forward): where it is planted (W), and its step (from A
    // at t0 to B at t1) home, under the stopped body
    const k = p.halt, g = gaitOf(p, k.gait), tb = k.brake, N = 48, r = rig(p).info, Lb = r.L, S = haltRoot(p, tb), plan = {};
    const at = (t) => gaitState(p, k.gait, ph0 + haltRoot(p, t) / g.stride, o, null, true);
    const home = (leg) => [r.tip[leg][0], p.pad, r.tip[leg][2] + S];
    const G0 = at(0), late = [];
    for (const leg of LEGS) {
      const l0 = G0.legs[leg], W = [l0.tip[0], l0.contact ? p.pad : l0.tip[1], l0.tip[2]];
      // (the gait's next change for this foot while it brakes: a swinging one lands, a planted one would lift)
      let tc = -1;
      for (let i = 1; i <= N && tc < 0; i++) { const t = tb * i / N; if (at(t).legs[leg].contact !== l0.contact) tc = t; }
      if (!l0.contact) {
        // in the air at the stop: its swing goes on, but comes down under the body rather than a stride ahead
        plan[leg] = { A: W, t0: 0, t1: Math.max(stomp ? 0.1 : 0.16, tc < 0 ? tb : tc), B: home(leg), air: true };
      } else if (tc >= 0) {
        // a trailing foot the gait was about to lift: it steps up under the body as it would have
        plan[leg] = { A: W, t0: tc, t1: tc + 0.24, B: home(leg) };
      } else {
        plan[leg] = { A: W, t0: 9, t1: 9, B: W };
        const off = Math.hypot(W[0] - home(leg)[0], W[2] - home(leg)[2]);
        // squared up after: the hind feet, which it rears on, whenever they are off their place; a forefoot too when
        // the stride left it more than a little ahead or behind (a short corrective step in the halt's last third:
        // [sync5] the forefeet stood a tenth of a tile apart, one ahead of the other, through the blow that followed)
        if (off > 0.04 * Lb) late.push({ leg, z: W[2] - home(leg)[2], hind: leg[1] === 'H' });
      }
    }
    // the hind feet first, the one furthest back first
    late.sort((a, b) => (b.hind - a.hind) || (a.z - b.z));
    if (stomp) {
      // (before a Stomp the hind feet are set under it while it brakes, the forefeet still bearing the weight, so both
      // are down for the rear (plan.lift); the forefeet lift where they are and the rear sets them square. A foot in
      // the air from the stride comes down soon, by 0.2 s; a trailing hind foot the stride was about to lift is placed
      // with the others, as early as it can be)
      for (const leg of LEGS) if (plan[leg].air) plan[leg].t1 = Math.min(plan[leg].t1, 0.2);
      for (const leg of ['LH', 'RH']) { const P = plan[leg]; if (P.air) continue; else if (P.t1 < 9) { P.t0 = P.t1 = 9; P.B = P.A; late.unshift({ leg, z: -9, hind: true }); } }
      // ([sync6] a hind foot in the air from the stride comes down by HS_AIR_HIND s when the other hind foot still has
      // to be set under it: that one then steps during the brake, while only a forefoot is still landing, and slower
      // (HS_STEP), not squeezed into 0.13 s between the landings and the rear, where it read as a skip; its planted
      // feet slipped up to 0.031 tile over the clip, now 0.008)
      let early = false;
      if (late.some((L) => L.hind)) for (const leg of ['LH', 'RH']) if (plan[leg].air && plan[leg].t1 > HS_AIR_HIND) { plan[leg].t1 = HS_AIR_HIND; early = true; }
      // (a hind foot is set under it as early as it can be with no more than two feet off the ground at once, as in the
      // amble itself, and done before the lift; one that does not fit is set under it after the stamp, the forefeet down)
      const up = (t) => LEGS.filter((l) => plan[l].t1 < 9 && t > plan[l].t0 - 0.01 && t < plan[l].t1 + 0.01).length;
      let after = HALT_STOMP.hit + 0.1;
      for (const L of late) {
        if (!L.hind) continue;
        // (0.13 s; HS_STEP when that time was made for it above and it fits, the earliest it can start)
        const P = plan[L.leg]; let t0 = 0.03, ok = false, D = 0;
        for (const d of early ? [HS_STEP, 0.13] : [0.13]) {
          for (t0 = 0.03; t0 + d <= HALT_STOMP_LIFT_MAX - 0.02; t0 += 0.01) { let n = 0; for (let x = t0; x <= t0 + d; x += 0.01) n = Math.max(n, up(x)); if (n <= 1) { ok = true; break; } }
          if (ok) { D = d; break; }
        }
        if (ok) { P.t0 = t0; P.t1 = t0 + D; } else { P.t0 = after; P.t1 = after + 0.22; after += 0.14; }
        P.B = home(L.leg);
      }
      // (the rear lifts the forefeet once the hind feet are down: at HALT_STOMP_LIFT, a little later when the stride
      // left two feet in the air and a hind one still has to be set under it)
      plan.lift = HALT_STOMP_LIFT;
      for (const leg of ['LH', 'RH']) if (plan[leg].t1 < HALT_STOMP.hit) plan.lift = Math.max(plan.lift, plan[leg].t1 + 0.02);
      // (a forefoot left trailing, which the body would pull out of reach as it brakes, goes up first, as soon as no more
      // than one other foot is in the air: plan[leg].lift)
      for (const leg of ['LF', 'RF']) {
        const P = plan[leg]; P.lift = plan.lift;
        if (P.air || P.A[2] - home(leg)[2] > -0.12 * Lb) continue;
        for (let t = 0.12; t < plan.lift; t += 0.01) { let n = 0; for (let x = t; x <= plan.lift; x += 0.01) n = Math.max(n, up(x)); if (n <= 1) { P.lift = t; break; } }
      }
      return plan;
    }
    let t0 = tb * 0.45;
    for (const L of late) {
      const P = plan[L.leg];
      if (L.hind) { P.t0 = Math.max(t0, 0.06); P.t1 = P.t0 + 0.22; t0 = P.t0 + 0.1; }
      else { P.t0 = Math.max(t0, k.dur * 2 / 3 - 0.01); P.t1 = Math.min(P.t0 + 0.17, k.dur - 0.01); t0 = P.t0 + 0.1; }
      P.B = home(L.leg);
    }
    return plan;
  });
}
function haltState(p, u, o) {
  // (o.tSec: the time itself, past the halt's end too, for haltStompState's steps after the stamp)
  const k = p.halt, T = k.dur, t = o && o.tSec != null ? o.tSec : clamp(u) * T, tb = k.brake, g = gaitOf(p, k.gait), r = rig(p).info, Lb = r.L;
  const ph0 = frac((o && o.phase0) || 0), s = haltRoot(p, t), stomp = !!(o && o.stompPlan), plan = haltPlan(p, ph0, o, stomp);
  const G = gaitState(p, k.gait, ph0 + haltRoot(p, Math.min(t, tb)) / g.stride, o, null, true), st = standState(p);
  // from the gait's carriage to the standing one as it brakes
  const w = smooth(t / (tb + 0.12)), mixN = (a, b) => (a || 0) + ((b || 0) - (a || 0)) * w;
  for (const f of ['x', 'y', 'z', 'pitch', 'yaw', 'roll']) st.body[f] = mixN(G.body[f], 0);
  for (const f of ['flex', 'bend', 'twist']) st.spine[f] = mixN(G.spine[f], 0);
  st.neck = { pitch: mixN(G.neck.pitch, 0), yaw: mixN(G.neck.yaw, 0) };
  st.head = { pitch: mixN(G.head.pitch, 0), yaw: mixN(G.head.yaw, 0), roll: 0, level: mixN(G.head.level, 0) };
  st.jaw = mixN(G.jaw, 0); st.tailBase = { pitch: mixN((G.tailBase || {}).pitch, 0), yaw: mixN((G.tailBase || {}).yaw, 0) };
  if (G.ears) st.ears = G.ears;
  // the weight: on over the forelegs while it brakes, then down and back as it settles
  // (before a Stomp the rear takes the weight back instead: no settle, no nod; haltStompState)
  const brake = env(t, 0, tb * 0.5, 0.2, tb + 0.2), settle = stomp ? 0 : env(t, tb * 0.7, 0.1, 0.2, T + 0.05);
  st.body.z += (stomp ? 0.01 : 0.035) * Lb * brake; st.body.pitch += 0.05 * brake; st.body.y -= 0.018 * Lb * settle;
  if (!stomp) { st.neck.pitch += 0.12 * env(t, tb * 0.3, 0.15, 0.25, T); st.head.pitch -= 0.06 * env(t, tb * 0.5, 0.12, 0.2, T); }
  st.spine.flex += 0.04 * settle;
  for (const leg of LEGS) {
    const P = plan[leg], ls = st.legs[leg];
    if (P.air) {
      // the swing it was in, eased onto its new landing place (its height carries on from where it was)
      const q = clamp(t / P.t1), e = smooth(q), A = P.A, B = P.B;
      ls.tip = [lerp(A[0], B[0], e), lerp(A[1], B[1], e) + 0.05 * Lb * Math.sin(PI * q) * (1 - q * 0.3), lerp(A[2], B[2], e)];
      ls.contact = q >= 1; if (q < 1) { ls.swing = q; ls.toe = 0.3 * Math.sin(PI * q); }
    } else {
      stepTo(ls, P.A, P.B, t, P.t0, P.t1, 0.05 * Lb);
      if (t <= P.t0 || t >= P.t1) { ls.contact = true; ls.tip[1] = p.pad; }
    }
    ls.tip = [ls.tip[0], ls.tip[1], ls.tip[2] - s];
  }
  return st;
}

// The Stomp ordered on the walk (haltStomp, baked at the halt's stride phases as halt is): the halt's braking with its
// feet planted, the hind feet set under the body meanwhile (haltPlan's stomp timing), and the rear begun as the brake
// ends (HALT_STOMP_LIFT) with no stand between, so it flows from stride to stamp in one movement. The upper body is
// the Stomp's own (attackState 'stomp', its clock shifted so its stamp falls on HALT_STOMP.hit, its rear re-timed to
// lift at HALT_STOMP_LIFT) over the halt's carriage; the forefeet lift from wherever the stride planted them and come
// down square under the shoulders on the stamp, so no corrective step is needed after.
const HALT_STOMP_LIFT = 0.28, HALT_STOMP_LIFT_MAX = 0.38;
const HS_AIR_HIND = 0.12, HS_STEP = 0.16;     // s: haltPlan's stomp: an air hind foot down by, and the other's step then
// the Behemoth's blow (attackSlam): how far ahead the forefeet come down and the shoulders go on, of the body's length
const SLAM_STEP = 0.2, SLAM_SURGE = 0.1;
function haltStompState(p, u, o) {
  const T = HALT_STOMP.dur, t = clamp(u) * T, r = rig(p).info;
  const sh = HIT_AT.stomp - HALT_STOMP.hit, top = 1.55, h = HIT_AT.stomp, ts = t + sh, lift = haltPlan(p, frac((o && o.phase0) || 0), o, true).lift + sh;
  const st = haltState(p, 0, Object.assign({}, o, { stompPlan: true, tSec: t }));
  // (the rear in the Stomp's own time: the weight still forward on the forelegs as it brakes, then up from the lift)
  const REAR = [[0, 0], [lift - 0.08, -0.05], [lift, 0], [h - 0.15, top], [h - 0.08, top * 1.02], [h, 0], [h + 0.08, -0.06], [h + 0.3, 0], [1.25, 0]];
  const S = attackState(p, 'stomp', clamp(ts / 1.25), Object.assign({}, o, { stompRear: REAR }));
  const R = Math.max(0, keys(ts, REAR));
  for (const f of ['y', 'z', 'pitch']) st.body[f] += S.body[f];
  st.hipPitch = (st.hipPitch || 0) + (S.hipPitch || 0);
  st.neck.pitch += S.neck.pitch; st.head.pitch += S.head.pitch; st.head.level = Math.max(st.head.level || 0, S.head.level * smooth(t / 0.3));
  st.jaw = Math.max(st.jaw || 0, S.jaw); st.tailBase = { pitch: (st.tailBase.pitch || 0) + S.tailBase.pitch, yaw: st.tailBase.yaw || 0 };
  // the forefeet: from where the halt has them (planted, or landing from the stride) up and across to their place
  // under the shoulders, as high as the Stomp lifts them, set down there on the stamp
  const plan = haltPlan(p, frac((o && o.phase0) || 0), o, true);
  for (const leg of ['LF', 'RF']) {
    const ls = st.legs[leg], a = ls.tip, sg = SIDE[leg[0]], hm = [r.tip[leg][0], p.pad, r.tip[leg][2]], lf = plan[leg].lift + sh;
    if (ts < lf) continue;
    // (a trailing forefoot lifted early (plan lift) is held a little up until the rear takes it)
    const q = smooth(clamp((ts - lf) / (h - 0.12 - lf))), Rl = Math.max(R, lf < lift - 0.005 ? 0.15 * smooth(clamp((ts - lf) / 0.08)) * (1 - smooth(clamp((ts - h + 0.1) / 0.1))) : 0), air = Rl > 0.005;
    ls.tip = [lerp(a[0], hm[0], q) + sg * 0.03 * R, air ? p.pad + 0.35 * Rl : p.pad, lerp(a[2], hm[2], q) + 0.12 * r.legF * R];
    ls.contact = !air; ls.meta = p.fore.dir[2] * D2R - 0.5 * Rl; ls.toe = 0.2 * Rl;
  }
  return st;
}

// ---------------------------------------------------------------- the solver: a body state -> bone transforms
// A state says where the body is and how it bends, where each paw should be, and how the head, tail and ears sit:
//   body: { x, y, z (offsets of the mid-back from rest), pitch, yaw, roll }
//   spine: { flex (+: back rounds up), bend (+: concave on the left), twist (+: chest rolls right of the hips) }
//   chestRoll, hipRoll, hipPitch, belly (drop of the belly, tiles)
//   neck: { pitch, yaw }, head: { pitch, yaw, roll, level (0..1 of world-levelling) }, jaw (0..1 open)
//   ears: { L: [back, out], R } (positive: laid back, turned out), tail: [{ pitch, yaw }] per bone, tailBase:
//   { pitch (positive raises the tail), yaw }, quill (0..1 raised), throat, bladder (swelling), blink (0..1),
//   extra: { boneName: { pitch, yaw, roll, t, s } }
//   legs: { LF: { tip: [x,y,z] in the root frame, toe (pitch, rad), meta (lower segment's angle, rad, or null for
//           the leg's own rule), yaw (paw heading), contact (bool), free (0..1: hang limp from the body), loose } }
function solveState(p, S) {
  const R = rig(p), Bn = R.B, W = {}, P = {}, out = {};
  const setLocal = (name, q, t) => {
    const b = Bn[name]; if (!b) return;
    q = q || QI; t = t || [0, 0, 0];
    const pw = b.parent ? W[b.parent] : QI, pp = b.parent ? P[b.parent] : [0, 0, 0];
    W[name] = qMul(pw, q); P[name] = add(pp, qRot(pw, add(b.off, t))); out[name] = { q, t };
  };
  const setWorld = (name, wq, pos) => {
    const b = Bn[name]; if (!b) return;
    const pw = W[b.parent], pp = P[b.parent], ci = qConj(pw);
    const q = qNorm(qMul(ci, wq));
    let t = [0, 0, 0];
    if (pos) { t = sub(qRot(ci, sub(pos, pp)), b.off); if (len(t) < 1e-7) t = [0, 0, 0]; }
    W[name] = wq; P[name] = pos || add(pp, qRot(pw, b.off)); out[name] = { q, t };
  };
  const bd = S.body || {}, sp = S.spine || {};
  setLocal('root');
  setLocal('body', qEuler(bd.pitch || 0, bd.yaw || 0, bd.roll || 0), [bd.x || 0, bd.y || 0, bd.z || 0]);
  const flex = sp.flex || 0, bend = sp.bend || 0, tw = sp.twist || 0;
  // the spine bends at the mid-back: the front half pitches down and the back half up for a rounded back
  setLocal('spineF', qMul(qAxis(Y, bend * 0.5), qMul(qAxis(X, flex * 0.5), qAxis(Z, tw * 0.5))));
  setLocal('chest', qMul(qAxis(Z, (S.chestRoll || 0) + tw * 0.5), qAxis(X, flex * 0.25)));
  setLocal('spineH', qMul(qAxis(Y, bend * 0.5), qMul(qAxis(X, -flex * 0.5), qAxis(Z, -tw * 0.5))));
  setLocal('pelvis', qMul(qAxis(Z, (S.hipRoll || 0) - tw * 0.5), qAxis(X, (S.hipPitch || 0) - flex * 0.25)));
  setLocal('belly', QI, [0, -(S.belly || 0), (S.bellyZ || 0)]);
  const feet = {};
  for (const leg of LEGS) feet[leg] = legIK(p, R, leg, S.legs[leg], W, P, setLocal, setWorld);
  // neck and head: the neck takes what the head asks for; the head is held level in the world by S.head.level
  const nn = p.neck.n, nk = S.neck || {}, hk = S.head || {};
  for (let i = 0; i < nn; i++) setLocal('neck' + i, qMul(qAxis(Y, (nk.yaw || 0) / nn), qAxis(X, (nk.pitch || 0) / nn)));
  const nParent = nn ? 'neck' + (nn - 1) : 'chest';
  const free = qMul(W[nParent], qMul(qAxis(Y, hk.yaw || 0), qMul(qAxis(X, hk.pitch || 0), qAxis(Z, hk.roll || 0))));
  // the level head: the heading of the body (yaw only) and the head's own pitch, as if the chest had not pitched
  const fw = qRot(W.body, Z), yawB = Math.atan2(fw[0], fw[2]);
  const lev = qMul(qAxis(Y, yawB + (bd.levelYaw || 0)), qMul(qAxis(Y, (nk.yaw || 0) + (hk.yaw || 0)), qMul(qAxis(X, (hk.pitch || 0) + (nk.pitch || 0) * 0.6), qAxis(Z, hk.roll || 0))));
  setWorld('head', qSlerp(free, lev, clamp(hk.level || 0)));
  setLocal('jaw', qAxis(X, (S.jaw || 0) * (p.id === 'toad' ? 30 : 38) * D2R), S.jawT || null);
  if (p.head.ears > 0) for (const s of ['L', 'R']) { const e = (S.ears && S.ears[s]) || [0, 0]; setLocal('ear' + s, qMul(qAxis(Z, -e[1] * SIDE[s]), qAxis(X, -e[0]))); }
  for (let i = 0; i < p.tail.n; i++) { const t = (S.tail && S.tail[i]) || { pitch: 0, yaw: 0 }; setLocal('tail' + i, qMul(qAxis(Y, t.yaw), qAxis(X, t.pitch))); }
  // extra bones: a rotation (pitch, yaw, roll about the bone's head, in its parent's frame), a translation and a scale
  for (const e of p.extras || []) {
    const x = (S.extra && S.extra[e.name]) || {};
    setLocal(e.name, qMul(qAxis(Y, x.yaw || 0), qMul(qAxis(X, x.pitch || 0), qAxis(Z, x.roll || 0))), x.t || null);
    if (x.s) out[e.name].s = x.s;
  }
  return { local: out, W, P, feet };
}

// One leg. The paw is put where the state asks; the lower segment (metacarpus or metatarsus) is set by its own rule
// (an angle schedule for the forefoot; for the hind foot it follows the thigh, the pantograph of Fischer & Blickhan
// 2006); the upper two segments are a two-bone IK from the shoulder or hip to the wrist or hock, bending toward the
// leg's pole (elbow back, stifle forward, a toad's knee out to the side). A foreleg first swings its shoulder blade:
// about 40% of a dog's forelimb protraction happens at the scapula.
function legIK(p, R, leg, ls, W, P, setLocal, setWorld) {
  const s = leg[0], sg = SIDE[s], fore = leg[1] === 'F', L = fore ? p.fore : p.hind, gird = fore ? 'chest' : 'pelvis';
  const J = R.J[(fore ? 'F' : 'H') + s], seg = L.seg;
  let tip = ls.tip.slice();
  const gw = W[gird];
  // a limp leg (death, lying) is placed in the girdle's own frame and is not tied to the ground
  if (ls.free > 0) {
    const rel = ls.freeTip || sub(J[4], [0, 0, 0]);
    const wt = add(P[gird], qRot(gw, sub(rel, Bn(R, gird).head)));
    tip = vlerp(tip, wt, ls.free);
    // a limp leg rests on the ground, never in it
    if (tip[1] < p.pad + 0.02 * L.seg[0]) tip[1] = p.pad + 0.02 * L.seg[0];
    tip[1] += ls.freeLift || 0;
  }
  const gfw = qRot(gw, Z), gup = qRot(gw, Y);
  // scapula: turns with the leg's reach, about its top
  if (fore) {
    const top = add(P.chest, qRot(gw, sub(R.B['scap' + s].head, R.B.chest.head)));
    const v = qRot(qConj(gw), sub(tip, top)), v0 = sub(J[4], R.B['scap' + s].head);
    const a = Math.atan2(v[2], -v[1]) - Math.atan2(v0[2], -v0[1]);
    const ka = clamp(a, -1.2, 1.2) * (p.id === 'toad' ? 0.2 : 0.42) + (ls.scap || 0);
    setLocal('scap' + s, qAxis(X, -ka));
  }
  const Sj = fore ? add(P['scap' + s], qRot(W['scap' + s], R.B['hum' + s].off)) : add(P.pelvis, qRot(gw, R.B['fem' + s].off));
  // the paw's heading follows the body unless told; the toe pitches below horizontal by its rest angle plus roll-off
  const heading = ls.yaw !== undefined ? ls.yaw : Math.atan2(gfw[0], gfw[2]);
  const splay = (L.splay ? L.splay[2] : 0) * D2R * sg;
  const fwd = [Math.sin(heading + splay * 0.5), 0, Math.cos(heading + splay * 0.5)];
  const toeP = L.toe * D2R + (ls.toe || 0);
  const tdir = norm(add(mul(fwd, Math.cos(toeP)), [0, -Math.sin(toeP), 0]));
  // never let the ball of the foot dip under the ground when the toe curls
  const minTip = p.pad + Math.max(0, -Math.sin(toeP)) * seg[3];
  if (tip[1] < minTip) tip[1] = minTip;
  let B = sub(tip, mul(tdir, seg[3]));
  // the leg's pole: where its knee or elbow points, in the girdle's frame
  const pole0 = L.pole ? [L.pole[0] * sg, L.pole[1], L.pole[2]] : fore ? [0.12 * sg, 0.35, -1] : [0.1 * sg, -0.25, 1];
  const pole = norm(qRot(gw, pole0));
  const L1 = seg[0], L2 = seg[1], L3 = seg[2], Lmax = L1 + L2;
  const r0 = L.dir.map((d) => d * D2R);
  let phi3 = ls.meta !== undefined && ls.meta !== null ? ls.meta : r0[2], Wj, K, reach = 0, slack = 0;
  const left = [Math.cos(heading), 0, -Math.sin(heading)], spl = L.splay ? Math.tan(L.splay[2] * D2R * 0.6) : 0;
  const lowDir = (ph) => norm(add(add(mul(fwd, Math.sin(ph)), [0, -Math.cos(ph), 0]), mul(left, sg * spl)));
  // the lower segment either has a world angle (ls.meta), or follows the segment above it: the hind foot's
  // metatarsus keeps its angle to the thigh (pantograph), the forefoot's metacarpus is set relative to the forearm
  // (ls.metaRel: the carpus's bend, + forward); both are found by a few fixed-point passes
  const rel = fore && ls.metaRel !== undefined;
  if (rel) phi3 = r0[1] + ls.metaRel;
  const iters = ls.meta === null || ls.meta === undefined || rel ? 12 : 1;
  for (let it = 0; it < iters; it++) {
    const d3 = lowDir(phi3);
    Wj = sub(B, mul(d3, L3));
    let dv = sub(Wj, Sj), D = len(dv);
    const dn = norm(dv);
    // a swinging paw that the body has carried out of reach (the girdle rides high in a suspension) is drawn in
    // toward the shoulder or hip instead: the leg folds rather than locking out straight in the air
    // (faded out at lift-off and touchdown, so a planted paw never jumps)
    const sw = ls.swing === undefined ? 0.5 : ls.swing, cutAt = 0.92 + 0.1 * Math.max(1 - smooth(sw / 0.12), smooth((sw - 0.85) / 0.15));
    if (!ls.contact && !(ls.free > 0) && D > Lmax * cutAt) { const cut = D - Lmax * cutAt; B = sub(B, mul(dn, cut)); Wj = sub(Wj, mul(dn, cut)); D -= cut; dv = sub(Wj, Sj); }
    reach = D / Lmax;
    // soft reach: past 95% of full extension the leg straightens ever more slowly and stops at 98.5%, so a knee or
    // elbow never snaps straight (or past the 160-165 degrees a dog's joints open to)
    // (a tortoise's or elephant's pillar legs stand nearly straight: they straighten further)
    const pil = L.foot === 'pillar', Ds = Lmax * (pil ? 0.97 : 0.95), Dx = Lmax * (pil ? 0.999 : 0.985);
    if (D > Ds) { const D2 = Ds + (Dx - Ds) * (1 - Math.exp(-(D - Ds) / (Dx - Ds))); slack = D - D2; D = D2; }
    const Dmin = Math.abs(L1 - L2) + 0.08 * Lmax; if (D < Dmin) { slack = D - Dmin; D = Dmin; }
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), b = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    let m = sub(pole, mul(dn, dot(pole, dn)));
    // (a leg folded so far that it points along its pole, a toad's hind leg drawn up in the hop, would have its knee
    // whip round the pole: there the rig's rest bend takes over, smoothly)
    { const bd = qRot(gw, R.info.bend[leg]), bm = sub(bd, mul(dn, dot(bd, dn))), w = 1 - smooth(Math.min(1, len(m) / 0.45)); if (w > 0) m = add(m, mul(bm, w * 1.5)); }
    if (len(m) < 1e-4) m = qRot(gw, R.info.bend[leg]);
    m = norm(m);
    K = add(add(Sj, mul(dn, a)), mul(m, b));
    Wj = add(Sj, mul(dn, D));
    // the hind foot's pantograph: the metatarsus keeps its angle to the thigh
    // (not after the last pass, so the paw lands exactly where the last solve put it)
    // (the forearm's angle is taken in the same frame lowDir uses, the paw's heading and the vertical, not the
    // girdle's, which pitches with the body)
    if (rel && it < iters - 1) { const fa = sub(Wj, K); phi3 = Math.atan2(dot(fa, fwd), -fa[1]) + ls.metaRel; }
    if (!fore && it < iters - 1 && (ls.meta === null || ls.meta === undefined)) {
      const th = sub(K, Sj), f1 = Math.atan2(dot(th, gfw), -dot(th, gup));
      phi3 = r0[2] + (L.panto || 0) * (f1 - r0[0]) + (ls.metaAdd || 0);
    }
  }
  // where the paw really ends up (if the leg could not reach, the paw comes up short)
  let d3 = lowDir(phi3);
  // hinge axis for the frames
  const n = norm(cross(sub(K, Sj), sub(Wj, K))), J0 = J, nr = norm(cross(sub(J0[1], J0[0]), sub(J0[2], J0[1])));
  const nn = len(n) > 1e-6 ? n : qRot(gw, nr);
  // a limp leg (the body may be on its side, where "down" means nothing to the leg) bends its wrist or hock about
  // the leg's own hinge: the carpus a little folded, the hock half bent, the toes curled
  let td = tdir;
  if (ls.free > 0) {
    const fa = norm(sub(Wj, K)), bend = fore ? -0.45 : 0.75;
    const dl = qRot(qAxis(nn, bend), fa), tl = qRot(qAxis(nn, bend + (fore ? -0.5 : 0.6)), fa);
    d3 = norm(vlerp(d3, dl, ls.free)); td = norm(vlerp(tdir, tl, ls.free));
  }
  const Bp = add(Wj, mul(d3, L3)), Tp = add(Bp, mul(td, seg[3]));
  // a limp paw whose wrist, ball or toe ends up under the ground is solved again with its target raised by that much
  if (ls.free > 0 && !ls.again) { const low = Math.min(Wj[1], Bp[1], Tp[1]) - p.pad; if (low < -1e-4) return legIK(p, R, leg, Object.assign({}, ls, { tip: [ls.tip[0], ls.tip[1], ls.tip[2]], freeLift: -low, again: true }), W, P, setLocal, setWorld); }
  const names = fore ? ['hum', 'rad', 'metaF', 'toeF'] : ['fem', 'tib', 'metaH', 'toeH'];
  const pts = [Sj, K, Wj, Bp, Tp];
  for (let i = 0; i < 4; i++) {
    const d0 = sub(J0[i + 1], J0[i]), d1 = sub(pts[i + 1], pts[i]);
    setWorld(names[i] + s, qFrame(d0, nr, d1, nn));
  }
  return { tip: Tp, want: tip, contact: !!ls.contact, reach, slack, joints: pts };
}
const Bn = (R, n) => R.B[n];

// ---------------------------------------------------------------- the gaits
// Where each paw is in the root frame at a phase. A planted paw moves back at exactly the body's speed (the root
// travels stride tiles per cycle), so it stays put on the ground; a swinging paw follows a Hermite curve whose end
// slopes match that same speed, so lift-off and touchdown are smooth and the paw comes in with a little retraction.
function footPlan(p, g, leg, phase, o) {
  const r = rig(p).info, fore = leg[1] === 'F', sg = SIDE[leg[0]], L = fore ? p.fore : p.hind;
  const [td, duty0] = g.feet[leg];
  const lim = o && o.wounded && leg === 'LF' ? 1 - 0.25 * o.wounded : 1;
  const duty = duty0 * lim;
  const u = frac(phase - td), S = g.stride, Th = g.turn || 0;
  const narrow = 1 - (1 - (g.narrow || 1)) * 0.6;
  const tip0 = r.tip[leg];
  // the stance is centred a little ahead of the shoulder and behind the hip, as dogs stand (and further at speed)
  const ctr = (L.ctr !== undefined ? L.ctr : fore ? 0.015 : -0.01) * (fore ? r.legF : r.legH) + (fore ? 0.0 : -(L.ctrS !== undefined ? L.ctrS : 0.04)) * S * duty;
  const A = [tip0[0] * (fore ? narrow : narrow * 0.92), 0, tip0[2] + ctr];
  const pad = p.pad, legLen = fore ? r.legF : r.legH;
  // position along the stance, s from -0.5 (touchdown) to 0.5 (lift-off)
  const at = (sx) => { if (Th) { const a = -Th * sx * duty, c = Math.cos(a), sn = Math.sin(a); return [A[0] * c + A[2] * sn, 0, -A[0] * sn + A[2] * c]; } return [A[0], 0, A[2] - S * duty * sx]; };
  if (u < duty) {
    const k = u / duty, pnt = at(k - 0.5);
    // the paw rolls off its toe over the last fifth of the stance
    const roll = smooth((k - 0.78) / 0.22);
    return { tip: [pnt[0], pad, pnt[2]], contact: true, k, roll, swing: -1, u, duty };
  }
  const sw = (u - duty) / (1 - duty), a = at(0.5), b = at(-0.5);
  let x, z;
  if (Th) {
    const ra = Math.hypot(A[0], A[2]), a0 = Math.atan2(a[0], a[2]), a1 = Math.atan2(b[0], b[2]), vel = Th * duty * (1 - duty) / duty;
    let d = a1 - a0; while (d > PI) d -= TAU; while (d < -PI) d += TAU;
    const ang = herm(a0, a0 + d, -Th * (1 - duty), -Th * (1 - duty), sw);
    x = Math.sin(ang) * ra; z = Math.cos(ang) * ra; void vel;
  } else {
    // the paw leaves the ground still moving back with it, but folds up and stops within a few hundredths of a cycle
    // (it is not flung on backward, which would pull the leg straight); it comes in to land at ground speed
    const m = -S * (1 - duty);
    z = herm(a[2], b[2], m * 0.35, m, sw); x = lerp(a[0], b[0], sw);
  }
  // the swing height: up quickly, then a long reach forward and a soft set-down
  const H = (g.lift || 0.15) * legLen * (fore ? 1 : 0.85) * (o && o.liftK || 1) * (L.liftK || 1);
  const yk = Math.pow(Math.sin(PI * Math.pow(sw, 0.8)), 1.3);
  return { tip: [x, pad + H * yk, z], contact: false, k: sw, roll: 0, swing: sw, u, duty };
}

// The leg schedule (lower segment and toe) from where the paw is in its step.
function legState(p, g, leg, f, o) {
  const fore = leg[1] === 'F', L = fore ? p.fore : p.hind, r0 = L.dir[2] * D2R;
  const ls = { tip: f.tip, contact: f.contact, swing: f.contact ? undefined : f.swing };
  const foot = L.foot, cf = (g.carpus || 60) * D2R;
  // how far the heel lifts (metapodial turns) and the toe pitches as the foot rolls off at the end of the stance
  const rollMeta = fore ? (foot === 'hand' ? 0.8 : 0.5) : foot === 'flat' ? 1.3 : 0.18;
  const rollToe = foot === 'hoof' ? 0.5 : foot === 'pillar' ? 0.35 : foot === 'flat' ? 0.9 : 0.75;
  const panto = !fore && foot !== 'flat', rel0 = fore ? (L.dir[2] - L.dir[1]) * D2R : 0;
  if (f.contact) {
    // planted: the metapodial loads (a dog's carpus sinks a little at mid-stance), then the heel rises as the toe rolls
    const load = Math.sin(PI * f.k);
    if (panto) { ls.meta = null; ls.metaAdd = -f.roll * rollMeta; }
    // the carpus bends forward under load (a dog's normal carpal hyperextension in stance, 10-25 degrees)
    else if (fore) ls.metaRel = rel0 + (foot === 'pillar' ? 0.03 : 0.08) * load - f.roll * rollMeta;
    else ls.meta = r0 - f.roll * rollMeta;
    ls.toe = f.roll * rollToe;
  } else {
    // swing: everything starts where the roll-off left it (no pop at lift-off) and arrives at the touchdown pose (no
    // pop at landing). Between, the wrist folds the paw back and up and opens it again to reach for the ground; the
    // hock folds with the thigh (pantograph) and a little more; the toes curl
    const s = f.swing, back = 1 - smooth(s / (fore ? 0.85 : 0.5));
    const fold = Math.pow(Math.sin(PI * clamp(s / 0.8)), 1.2);
    // (the hock flexes at once after lift-off, so the paw flips up instead of the leg locking straight behind, and
    // opens only as the paw lands: a hind leg reaching forward never locks its hock straight in the air)
    const foldH = Math.pow(Math.sin(PI * Math.pow(s, 0.65)), 0.6);
    if (panto) { ls.meta = null; ls.metaAdd = -rollMeta * back + 0.5 * foldH * cf / (100 * D2R); }
    else if (fore) ls.metaRel = rel0 - rollMeta * back - cf * fold;
    else ls.meta = r0 - rollMeta * back - 0.4 * fold;
    ls.toe = rollToe * (1 - smooth(s / 0.3)) + (foot === 'hoof' ? 0.3 : 0.6) * Math.sin(PI * clamp(s / 0.85));
  }
  return ls;
}

// The body over a gait cycle: how high each girdle rides, how the body surges and sways, how it rolls, how the
// spine flexes and bends. Computed once per preset and clip from the footfalls: each planted leg pushes with a
// half-sine force (its share of the weight); the force acts along the leg, so it brakes early in the stance and
// drives late; the motion follows by integrating twice round the cycle. Walking gaits ride over the legs instead
// (vaulting), and both lower the girdles wherever a planted leg could not reach.
const NS = 160;
function gaitBody(p, clip) {
  return once(p, 'body:' + clip, () => {
    const g = gaitOf(p, clip), r = rig(p).info, T = g.dur, dt = T / NS;
    const yF = new Float64Array(NS), yH = new Float64Array(NS), sz = new Float64Array(NS), sx = new Float64Array(NS);
    const rollF = new Float64Array(NS), rollH = new Float64Array(NS), fz = new Float64Array(NS), bz = new Float64Array(NS);
    const aF = new Float64Array(NS), aH = new Float64Array(NS), az = new Float64Array(NS), ax = new Float64Array(NS);
    const mF = 0.6, mH = 0.4;   // dogs carry about 60% of their weight on the forelimbs
    const shape = (k) => { const pk = g.fpeak || 0.5, a = pk / (1 - pk); return Math.pow(Math.sin(PI * Math.pow(k, Math.log(0.5) / Math.log(pk))), 1) * (a > 0 ? 1 : 1); };
    // the mean of each leg's force shape over its stance, to scale the forces to carry the weight
    let meanS = 0; for (let i = 0; i < 200; i++) meanS += shape((i + 0.5) / 200) / 200;
    for (let i = 0; i < NS; i++) {
      const ph = i / NS; let FvF = 0, FvH = 0, Fz = 0, Fx = 0, lL = { F: 0, H: 0 }, lR = { F: 0, H: 0 };
      const pl = {}; for (const leg of LEGS) pl[leg] = footPlan(p, g, leg, ph);
      for (const leg of LEGS) {
        const f = pl[leg], fore = leg[1] === 'F';
        if (!f.contact) continue;
        const m = fore ? mF : mH, Fv = shape(f.k) / meanS * m * G / (2 * f.duty);
        const gz = r.girdleZ[fore ? 'F' : 'H'], hgt = fore ? r.shH : r.hipH;
        fore ? FvF += Fv : FvH += Fv;
        Fz += Fv * (gz - f.tip[2]) / hgt;
        Fx += Fv * (-f.tip[0]) / hgt;
        (leg[0] === 'L' ? lL : lR)[fore ? 'F' : 'H'] += Fv;
      }
      aF[i] = FvF / mF - G; aH[i] = FvH / mH - G; az[i] = Fz; ax[i] = Fx;
      const w = G * 0.5;
      rollF[i] = (lL.F - lR.F) / (lL.F + lR.F + w * mF); rollH[i] = (lL.H - lR.H) / (lL.H + lR.H + w * mH);
      fz[i] = (pl.LF.tip[2] + pl.RF.tip[2]) / 2 - (pl.LH.tip[2] + pl.RH.tip[2]) / 2;
      bz[i] = (pl.LF.tip[2] - pl.LH.tip[2]) - (pl.RF.tip[2] - pl.RH.tip[2]);
    }
    const integ2 = (a) => { const m = a.reduce((s, v) => s + v, 0) / NS, v = new Float64Array(NS), y = new Float64Array(NS); let c = 0; for (let i = 0; i < NS; i++) { c += (a[i] - m) * dt; v[i] = c; } const mv = v.reduce((s, x) => s + x, 0) / NS; c = 0; for (let i = 0; i < NS; i++) { c += (v[i] - mv) * dt; y[i] = c; } const my = y.reduce((s, x) => s + x, 0) / NS; return y.map((x) => x - my); };
    const yF0 = integ2(aF), yH0 = integ2(aH), z0 = integ2(az), x0 = integ2(ax);
    const run = (1 - (g.vault || 0)) * (p.bounce || 1);
    for (let i = 0; i < NS; i++) { yF[i] = yF0[i] * run; yH[i] = yH0[i] * run; sz[i] = z0[i] * run * 0.8; sx[i] = x0[i] * 0.5; }
    const mfz = fz.reduce((s, v) => s + v, 0) / NS;
    const flex = new Float64Array(NS), bend = new Float64Array(NS);
    // the spine rounds when the fore and hind paws come together under the body (gathered) and stretches when
    // they reach apart (extended); it bends to the side whose paws are closer. Amplitudes: a galloping dog's
    // lumbar spine swings through about 30 degrees, a walking dog's trunk bends 5-10 degrees to each side.
    let mx = 1e-9, mb = 1e-9; for (let i = 0; i < NS; i++) { mx = Math.max(mx, Math.abs(fz[i] - mfz)); mb = Math.max(mb, Math.abs(bz[i])); }
    for (let i = 0; i < NS; i++) { flex[i] = -(g.flex || 0) * 0.28 * (fz[i] - mfz) / mx; bend[i] = -(g.bend || 0) * 0.1 * bz[i] / mb; }
    const B = { yF, yH, sz, sx, rollF: rollF.map((v) => v * (g.roll || 0.05)), rollH: rollH.map((v) => v * (g.roll || 0.05)), flex: smoothC(flex, 4), bend: smoothC(bend, 6), dipF: new Float64Array(NS), dipH: new Float64Array(NS) };
    // a walking body rides up over each planted leg (vault) and dips where its legs are spread: solve the pose,
    // see how far each girdle must come down for its planted legs to keep a natural bend, and lower it smoothly
    const comfort = g.vault ? 0.92 : 0.93;
    for (let pass = 0; pass < 4; pass++) {
      const need = { F: new Float64Array(NS), H: new Float64Array(NS) };
      for (let i = 0; i < NS; i++) {
        const st = gaitState(p, clip, i / NS, {}, B, true), res = solveState(p, st);
        for (const leg of LEGS) {
          const f = res.feet[leg]; if (!st.legs[leg].contact) continue;
          const gk = leg[1], j = f.joints, D = len(sub(j[2], j[0])), Lm = (gk === 'F' ? p.fore : p.hind).seg[0] + (gk === 'F' ? p.fore : p.hind).seg[1];
          const over = D - Lm * comfort; if (over <= 0) continue;
          const vy = Math.max(0.35 * D, j[0][1] - j[2][1]);
          need[gk][i] = Math.max(need[gk][i], over * D / vy);
        }
      }
      for (const gk of ['F', 'H']) { const d = smoothC(dilateC(need[gk], 10), 5), arr = gk === 'F' ? B.dipF : B.dipH; for (let i = 0; i < NS; i++) arr[i] += d[i] * 1.05; }
    }
    return B;
  });
}
function smoothC(a, w) { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, ws = 0; for (let j = -2 * w; j <= 2 * w; j++) { const k = Math.exp(-(j * j) / (2 * w * w)); s += a[(i + j + n * 4) % n] * k; ws += k; } o[i] = s / ws; } return o; }
function dilateC(a, w) { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let j = -w; j <= w; j++) m = Math.max(m, a[(i + j + n) % n]); o[i] = m; } return o; }

// how steadily the head is carried in a clip: the preset's, unless the gait sets its own (a trot nods more)
function stabOf(p, clip) { const g = CLIPS[clip] && CLIPS[clip].kind === 'gait' && p.gaits[clip]; return g && g.stab !== undefined ? g.stab : p.stab; }
function seedVar(o, k, a) { const s = (o && o.seed) | 0; return (hash(s, k) * 2 - 1) * a; }

function gaitState(p, clip, phase, o, Bpre, noSecondary) {
  const g = gaitOf(p, clip), r = rig(p).info, B = Bpre || gaitBody(p, clip);
  const legs = {};
  for (const leg of LEGS) legs[leg] = legState(p, g, leg, footPlan(p, g, leg, phase, o), o);
  const yF = cyc(B.yF, phase) - cyc(B.dipF, phase), yH = cyc(B.yH, phase) - cyc(B.dipH, phase);
  const Lg = r.girdleZ.F - r.girdleZ.H;
  const tired = (o && o.tired) || 0, wounded = (o && o.wounded) || 0;
  const turnYaw = g.turn ? 0 : 0;
  const st = {
    body: { y: (yF + yH) / 2, z: cyc(B.sz, phase), x: cyc(B.sx, phase), pitch: -Math.atan2(yF - yH, Lg), yaw: cyc(B.bend, phase) * -0.3 + turnYaw, roll: (cyc(B.rollF, phase) + cyc(B.rollH, phase)) * 0.5 },
    spine: { flex: cyc(B.flex, phase), bend: cyc(B.bend, phase), twist: cyc(B.rollF, phase) - cyc(B.rollH, phase) },
    legs, belly: 0,
  };
  // the head stays nearly level and looks ahead (wolves carry it low and forward at speed)
  const fast = clamp((g.Fr || 0) / 4);
  const hv = seedVar(o, 3, 0.06);
  st.neck = { pitch: (0.1 + 0.25 * fast + 0.35 * tired) + hv, yaw: (o && o.look ? o.look * 0.45 : 0) };
  st.head = { pitch: -0.06 * fast + 0.15 * tired - hv * 0.5, yaw: (o && o.look ? o.look * 0.55 : 0), level: stabOf(p, clip), roll: 0 };
  st.jaw = 0.12 * fast + 0.35 * tired + 0.05 * Math.max(0, Math.sin(TAU * phase * 2)) * fast;
  // a limp: the head nods up as the sore foot takes weight (the classic head-nod lameness sign)
  if (wounded) { const f = legs.LF; st.neck.pitch -= wounded * 0.25 * (f.contact ? Math.sin(PI * clamp(frac(phase - g.feet.LF[0]) / g.feet.LF[1])) : 0); }
  // carriage at speed: a running wolf's tail comes out level behind it and its ears lie back; a charging boar
  // raises its quills
  const run = clamp((g.speed || 0) / ((p.gaits.gallop || p.gaits.hop || p.gaits.amble || g).speed || 1));
  st.tailBase = { pitch: (p.tailRun || 0) * run * run, yaw: 0 };
  st.ears = { L: [(p.earsRun || 0) * run, 0], R: [(p.earsRun || 0) * run, 0] };
  st.quill = clip === 'gallop' ? 1 : 0;
  // the heavy footfall of a huge beast: each foot lands with a jolt the whole body takes (a sharp dip, 0.03 s in,
  // and a nod),
  // so the ground seems to shake; the head swings low from side to side with the stride
  if (p.thud) {
    let dip = 0;
    for (const leg of LEGS) { const f = footPlan(p, g, leg, phase, o); if (f.contact) { const tk = f.k * f.duty * g.dur; dip += (leg[1] === 'F' ? 1 : 0.8) * (tk < 0.03 ? smooth(tk / 0.03) : Math.exp(-Math.pow((tk - 0.03) / 0.09, 2))); } }
    st.body.y -= p.thud * r.L * dip; st.neck.pitch += 0.6 * p.thud * dip; st.belly = (st.belly || 0) - 0.5 * p.thud * r.L * dip;
    if (p.shell) { st.neck.pitch += 0.12; st.neck.yaw += 0.15 * Math.sin(TAU * phase + 0.6); st.head.yaw += 0.08 * Math.sin(TAU * phase + 0.2); }
  }
  // (a charge is run with the head down, tusks forward)
  if (g.headDown) { st.neck.pitch += g.headDown; st.head.pitch -= 0.3 * g.headDown; }
  // a hop's flight: the feet thrust and the body sails up and over (Reilly et al. 2015: the hands catch it)
  if (g.arc) { const k = clamp((frac(phase) - 0.06) / 0.4); st.body.y += g.arc * Math.sin(PI * k); }
  // p.hopStretch (a toad): just after the push-off the hind legs trail fully stretched out behind, feet pointed, so
  // from above the hop is a long arrow (about twice the sitting length) between the sitting eggs; they fold up again
  // to land under the body
  if (g.arc && p.hopStretch) {
    const k = env(frac(phase), 0.215, 0.06, 0.16, 0.48), reach = p.hopStretch * (p.hind.seg[0] + p.hind.seg[1] + p.hind.seg[2] + p.hind.seg[3]);
    if (k > 0) for (const leg of ['LH', 'RH']) {
      const sg = SIDE[leg[0]], ls = legs[leg], dy = -0.22 * reach, dx = 0.12 * reach, dz = -Math.sqrt(Math.max(0, reach * reach - dy * dy - dx * dx));
      const tgt = [sg * (p.hind.at[0] + dx), r.hipH + st.body.y + dy, p.hind.at[1] + st.body.z + dz];
      ls.tip = vlerp(ls.tip, tgt, k); ls.meta = lerp(ls.meta === null || ls.meta === undefined ? p.hind.dir[2] * D2R : ls.meta, -75 * D2R, k); ls.metaAdd = (ls.metaAdd || 0) * (1 - k); ls.toe = (ls.toe || 0) * (1 - k);
    }
    st.body.pitch -= 0.12 * k;
  }
  // o.ready (0..1): the run of a beast closing on its mark between blows (the engine's ready_move): the same legs and
  // body, so it can change with the plain run at any moment without a jump of the legs, but the head carried low and
  // straight at the mark, the jaws set, the ears flat (p.lunge.carry: { neck, head, jaw, ears, tail } added)
  if (o && o.ready && p.lunge) {
    const k = o.ready, c = p.lunge.carry || {};
    st.neck.pitch += k * (c.neck || 0); st.head.pitch += k * (c.head || 0); st.head.level = lerp(st.head.level, 1, 0.5 * k);
    st.jaw = lerp(st.jaw, c.jaw || 0, k); st.neck.yaw = 0; st.head.yaw = 0;
    st.ears = { L: [lerp(st.ears.L[0], c.ears || 0, k), 0], R: [lerp(st.ears.R[0], c.ears || 0, k), 0] };
    st.tailBase = { pitch: st.tailBase.pitch + k * (c.tail || 0), yaw: 0 };
    if (c.quill !== undefined) st.quill = Math.max(st.quill || 0, c.quill * k);
  }
  if (!noSecondary) secondary(p, clip, phase, st, o);
  return st;
}

// ---------------------------------------------------------------- secondary motion (tail, ears, belly, head bob)
// Damped springs driven by how the hips, chest and head accelerate. For loops the spring runs over several cycles
// and keeps the last (so the loop is seamless); for one-shots it starts at rest. The springs' stiffness scales with
// size (a behemoth's belly and tail swing slowly, a wolf's ears flick fast).
function drive(p, clip, o) {
  const key = 'sec:' + clip + ':' + ((o && o.seed) | 0) + ':' + ((o && o.tired) || 0) + ':' + ((o && o.wounded) || 0) + ':' + ((o && o.ready) || 0);
  return once(p, key, () => {
    const info = clipInfo(clip, p), loop = info.loop, T = info.dur, n = loop ? NS : Math.max(40, Math.round(T * 60));
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ph = loop ? i / n : i / (n - 1), st = stateOf(p, clip, ph, o, true), res = solveState(p, st);
      pts.push({ h: res.P.pelvis, c: res.P.chest, b: res.P.body, hd: res.P.head, wb: res.W.body, wp: res.W.pelvis, wh: res.W.head, nb: res.P[p.neck.n ? 'neck0' : 'head'], pP: qPitch(res.W.pelvis), hP: qPitch(res.W.head) });
    }
    const dt = loop ? T / n : T / (n - 1), sp = info.speed || 0;
    // world velocity adds the root's own travel (constant) so only the bobbing and surging matter
    const acc = (get, i) => { const a = get(pts[(i - 1 + n) % n]), b = get(pts[i]), c = get(pts[(i + 1) % n]); if (!loop && (i === 0 || i === n - 1)) return [0, 0, 0]; return mul(add(sub(a, mul(b, 2)), c), 1 / (dt * dt)); };
    const lag = p.lag || 1, sc = Math.pow(p.mass / 60, 0.12);
    const springs = {
      tailP: { w: 9 / lag, z: 0.35, src: (i) => -acc((q) => q.h, i)[1] * 0.012 * sc },
      tailY: { w: 8 / lag, z: 0.3, src: (i) => acc((q) => q.h, i)[0] * 0.02 * sc },
      ear: { w: 16 / lag, z: 0.25, src: (i) => -acc((q) => q.hd, i)[1] * 0.006 * sc },
      belly: { w: 11 / lag, z: 0.3, src: (i) => -acc((q) => q.b, i)[1] * 0.0009 * Math.pow(p.mass / 60, 0.3) },
      headB: { w: 10 / lag, z: 0.5, src: (i) => -acc((q) => q.c, i)[1] * 0.004 },
    };
    const outp = {};
    for (const [k, sdef] of Object.entries(springs)) {
      const res = new Float64Array(n); let x = 0, v = 0;
      const cycles = loop ? 6 : 1, sub = 8, h = dt / sub;
      for (let c = 0; c < cycles; c++) for (let i = 0; i < n; i++) {
        const f = sdef.src(i);
        for (let s = 0; s < sub; s++) { const a = sdef.w * sdef.w * (f - x) - 2 * sdef.z * sdef.w * v; v += a * h; x += v * h; }
        res[i] = x;
      }
      outp[k] = res;
    }
    // the head is carried steady: the neck takes up most of the head's bob (a running wolf's head hardly rises and
    // falls while its shoulders work), by pitching against it; for gaits only (elsewhere the bob is meant)
    const hdY = new Float64Array(n), kind = CLIPS[clip].kind;
    if (kind === 'gait' || kind === 'turn') {
      const m = pts.reduce((s, q) => s + q.hd[1], 0) / n, lever = Math.max(0.05, p.neck.len + p.head.len * 0.3), stab = stabOf(p, clip);
      for (let i = 0; i < n; i++) hdY[i] = stab * (pts[i].hd[1] - m) / lever;
    }
    outp.hdY = hdY;
    outp.pP = Float64Array.from(pts, (q) => q.pP); outp.hP = Float64Array.from(pts, (q) => q.hP); outp.hY = Float64Array.from(pts, (q) => q.hd[1]); outp.T = T;
    outp.n = n; outp.loop = loop; void sp;
    return outp;
  });
}
function secondary(p, clip, phase, st, o) {
  const d = drive(p, clip, o), get = (a, ph) => d.loop ? cyc(a, ph) : tab(a, ph);
  const nt = p.tail.n, lagPh = d.loop ? 0.06 : 0.04;
  st.tail = st.tail || [];
  const base = st.tailBase || {};
  for (let i = 0; i < nt; i++) {
    const prev = st.tail[i] || { pitch: 0, yaw: 0 };
    const ph = phase - lagPh * i * (d.loop ? 1 : 0.5);
    const w = (i + 1) / nt;
    st.tail[i] = {
      pitch: prev.pitch + clamp(get(d.tailP, ph), -0.6, 0.6) * (0.5 + w * 0.5) + (base.pitch || 0) * (i === 0 ? 1 : 0.2),
      yaw: prev.yaw + clamp(get(d.tailY, ph), -0.6, 0.6) * (0.4 + w * 0.6) + (base.yaw || 0) / nt,
    };
  }
  // inertia: the tail and the ears keep the way the hips and the head were pointing a moment ago (p.tailLag
  // seconds, more along the tail), so they trail every pitch of the body visibly (L5: a lag of 0.1 s or more)
  if (p.tailLag && d.T > 0) {
    const L = p.tailLag, dP = (k) => get(d.pP, phase - L * k / d.T) - get(d.pP, phase);
    let done = 0;
    for (let i = 0; i < nt; i++) { const want = clamp(dP(1 + 0.35 * i), -0.6, 0.6) * 0.9; st.tail[i].pitch += want - done; done = want; }
    // (the ears trail the head's turns and its rise and fall: they flop back as it drops, forward as it rises)
    const dH = -clamp(get(d.hP, phase - L * 1.2 / d.T) - get(d.hP, phase), -0.5, 0.5) * 1.2 + clamp((get(d.hY, phase - L * 1.2 / d.T) - get(d.hY, phase)) / (0.08 * rig(p).info.L), -0.5, 0.5);
    st.ears = st.ears || { L: [0, 0], R: [0, 0] };
    st.ears.L = [st.ears.L[0] + dH, st.ears.L[1]]; st.ears.R = [st.ears.R[0] + dH, st.ears.R[1]];
  }
  const e = clamp(get(d.ear, phase - 0.02), -0.5, 0.5);
  st.ears = st.ears || { L: [0, 0], R: [0, 0] };
  st.ears.L = [st.ears.L[0] + e, st.ears.L[1]]; st.ears.R = [st.ears.R[0] + e * 0.9, st.ears.R[1]];
  st.belly = (st.belly || 0) + clamp(get(d.belly, phase), -0.05, 0.05) * rig(p).info.L * 4;
  st.neck = st.neck || { pitch: 0, yaw: 0 };
  st.neck.pitch += clamp(get(d.headB, phase - 0.03), -0.15, 0.15) * (1 - stabOf(p, clip)) + clamp(get(d.hdY, phase), -0.5, 0.5);
  // the extra bones: cloth trails (swings back with the drag of running, flutters, follows the body with a lag),
  // quills rise, sacs swell, eyes blink
  const info = clipInfo(clip, p), sp = info.speed || 0, T = info.dur;
  st.extra = st.extra || {};
  for (const e of p.extras || []) {
    const x = st.extra[e.name] = st.extra[e.name] || {};
    if (e.kind === 'cloth') {
      const i = e.chain ? 1 : 0, ph = phase - 0.05 * (i + 1);
      // flutter: whole cycles of a loop (seamless), or seconds in a one-shot
      const fl = d.loop ? Math.sin(TAU * Math.max(1, Math.round(T * 5)) * ph + i) : Math.sin(TAU * 5 * ph * T + i);
      // the drag lifts the cloth toward the horizontal behind, never past it: at most its own droop below the
      // horizontal at rest (a chain link takes its parent's), most of it by a gallop
      const own = e.dir || ((p.extras.find((f) => f.name === e.parent) || {}).dir) || [0, -0.5, -0.8];
      const droop = Math.asin(clamp(-own[1] / Math.hypot(own[0], own[1], own[2]), 0, 1));
      x.pitch = (x.pitch || 0) + droop * clamp(sp / 5, 0, 0.85) * (i ? 0.4 : 1) - clamp(get(d.tailP, ph), -0.5, 0.5) * 0.6 + fl * (0.06 + 0.03 * sp);
      x.roll = (x.roll || 0) + clamp(get(d.tailY, ph), -0.5, 0.5) * 1.5 + fl * 0.05;
    } else if (e.kind === 'sway') {
      // a sapling: it leans against the body's swing a moment late (the tail's lagging motion, as its drag) and rocks
      // slowly in the wind (whole cycles of a loop, so seamless)
      const k = Number(e.name.slice(-1)) || 0, ph = phase - 0.04 * (k + 1);
      const fl = d.loop ? Math.sin(TAU * Math.max(1, Math.round(T * 0.7)) * ph + k * 1.7) : Math.sin(TAU * 0.7 * ph * T + k * 1.7);
      x.pitch = (x.pitch || 0) - clamp(get(d.tailP, ph), -0.5, 0.5) * 0.8 + fl * 0.05;
      x.roll = (x.roll || 0) + clamp(get(d.tailY, ph), -0.5, 0.5) * 1.1 + Math.cos(TAU * ph * (d.loop ? Math.max(1, Math.round(T * 0.5)) : 0.5 * T) + k) * 0.035;
    } else if (e.kind === 'quill') {
      const k = Number(e.name.slice(-1)) || 0;
      x.pitch = (x.pitch || 0) + (st.quill || 0) * (0.75 - 0.12 * k);
    } else if (e.kind === 'scale') {
      const a = e.name === 'throat' ? (st.throat || 0) : (st.bladder || 0);
      // (a toad's vocal sac balloons out to the sides and in front of the chin, so a full one shows past the head's
      // outline from above: wider than it is deep, so the gulp reads from the game's camera)
      x.s = e.name === 'throat' ? [1 + a * 2.0, 1 + a * 1.3, 1 + a * 1.0] : [1 + a, 1 + a * 0.7, 1 + a];
    } else if (e.kind === 'eye') {
      x.t = [0, -(st.blink || 0) * 0.035, 0];
    }
  }
}

// ---------------------------------------------------------------- standing clips
// The standing paw positions (rest), planted, and a calm body: the base every standing clip adds to.
function standLegs(p) {
  const r = rig(p).info, legs = {};
  for (const leg of LEGS) legs[leg] = { tip: r.tip[leg].slice(), contact: true, meta: leg[1] === 'F' ? p.fore.dir[2] * D2R : null, toe: 0 };
  return legs;
}
function standState(p) {
  return { body: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 }, spine: { flex: 0, bend: 0, twist: 0 }, legs: standLegs(p),
    neck: { pitch: 0, yaw: 0 }, head: { pitch: 0, yaw: 0, roll: 0, level: 0 }, jaw: 0, ears: { L: [0, 0], R: [0, 0] }, tail: [], belly: 0,
    tailBase: { pitch: 0, yaw: 0 }, extra: {} };
}
// a step of one paw from a to b over [t0, t1] (seconds or phase), lifting h; planted before and after
function stepTo(ls, a, b, t, t0, t1, h) {
  if (t <= t0) { ls.tip = a.slice(); return; }
  if (t >= t1) { ls.tip = b.slice(); return; }
  const k = (t - t0) / (t1 - t0), e = smooth(k);
  ls.tip = [lerp(a[0], b[0], e), a[1] + h * Math.sin(PI * k), lerp(a[2], b[2], e)];
  ls.contact = false; ls.swing = k; ls.toe = 0.4 * Math.sin(PI * k);
  if (ls.meta !== null && ls.meta !== undefined) ls.meta -= 0.9 * Math.sin(PI * k); else ls.metaAdd = -0.4 * Math.sin(PI * k);
}

// The idle: a long loop of breathing, weight shifting and small business, laid out by the seed in slots so that
// ten wolves standing together do different things at different times. Everything is periodic in the loop.
function idleState(p, phase, o) {
  const T = clipInfo('idle', p).dur, t = frac(phase) * T, u = t / T, Lb = rig(p).info.L;
  const seed = ((o && o.seed) | 0) + 1, st = standState(p), toad = p.id === 'toad', big = p.mass > 1000;
  const tired = (o && o.tired) || 0;
  // breathing: a whole number of breaths per loop (a resting dog ~20 a minute, a big beast fewer; faster tired)
  const nb = Math.max(2, Math.round(T * (big ? 0.18 : toad ? 0.45 : 0.33) * (1 + tired * 1.5)));
  // ([beasts6] p.idleK: { breath, sway, head }, how much larger a kind's breathing, weight shifts and head wander are
  // drawn: the Behemoth's, true to its mass, read as standing dead still from the game camera)
  const IK = p.idleK || {};
  const br = Math.sin(TAU * nb * u), brA = (p.breath || 0.035) * (1 + 0.6 * tired) * Lb * (IK.breath || 1);
  st.belly = -brA * 0.5 * (1 + br);
  // (the chest rises with each breath too: from above the flanks swell and the back lifts)
  st.body.y = brA * (big ? 0.3 : 0.45) * br;
  // weight shifts: a slow figure over the legs (one sway per loop, two pitches), small; a big beast leans more
  const ws = (k, a) => Math.sin(TAU * k * u + seed * 1.7 + a), sw = (big ? 1.3 : 1) * (IK.sway || 1);
  st.body.x = 0.012 * Lb * ws(1, 0) * sw; st.body.z = 0.01 * Lb * ws(2, 1) * Math.sqrt(sw); st.body.roll = -0.025 * ws(1, 0.4) * sw; st.body.pitch = 0.012 * ws(2, 2) * Math.sqrt(sw);
  st.body.y += -0.008 * Lb * (1 + ws(2, 0.3)) - tired * 0.02 * Lb;
  // the head wanders: keys every few seconds, picked by the seed, closing on itself
  const nk = Math.round(T / 2.6), hk = [], pk = [];
  for (let i = 0; i <= nk; i++) { const j = i % nk; hk.push([i / nk, (hash(seed, 100 + j) * 2 - 1) * 0.45]); pk.push([i / nk, (hash(seed, 200 + j) * 2 - 1) * 0.12]); }
  const hw = IK.head || 1;
  st.neck.yaw = keysLoop(u, hk) * 0.5 * (toad ? 0.3 : 1) * hw; st.head.yaw = keysLoop(u, hk) * 0.6 * (toad ? 0.3 : 1) * hw;
  st.neck.pitch = keysLoop(u, pk) * hw + 0.1 * tired; st.head.pitch = -keysLoop(u, pk) * 0.4;
  if (toad) st.body.yaw = keysLoop(u, hk) * 0.15;
  st.head.level = 0.3;
  st.jaw = toad ? 0 : 0.08 * tired * (0.5 + 0.5 * br);
  // the toad's throat pumps all the time (buccal pumping, about twice a second); its bladder glows with the breath
  if (toad) { st.throat = 0.12 * (0.5 + 0.5 * Math.sin(TAU * Math.round(T * 2) * u)); st.bladder = 0.04 * (0.5 + 0.5 * br); }
  // ears turn now and then, independently
  st.ears.L = [0.12 * Math.sin(TAU * 3 * u + seed), 0.3 * Math.sin(TAU * 2 * u + seed * 2.1)];
  st.ears.R = [0.12 * Math.sin(TAU * 3 * u + seed * 1.3 + 1), 0.3 * Math.sin(TAU * 2 * u + seed * 0.7 + 2)];
  st.tailBase = { pitch: (p.tailWag ? -0.05 : 0), yaw: 0.12 * Math.sin(TAU * 2 * u + seed) * (p.tailWag || 0) };
  // an angry beast (the boar) stands with its head low and its quills half up, the tail lashing, and snorts now and
  // then between its pieces of business
  if (p.angry) {
    st.neck.pitch += 0.15; st.head.pitch += 0.05; st.quill = 0.3 + 0.1 * Math.sin(TAU * 3 * u + seed);
    st.tailBase.yaw *= 2.2; st.body.y -= 0.01 * Lb;
  }
  // the business: one act per slot (idlePlan)
  for (const a of idlePlan(p, seed - 1)) idleAct(p, st, a.act, t - a.t0, a.side, a.span, Lb);
  return st;
}
// The idle's fidgets for an instance seed: one act per slot of about 4 s, { act, t0 (s), side, span (s) }. A kind
// may give its own schedules per seed (p.idle.plans: lists of acts, the seed picking one), so each variant shows
// distinct business; otherwise the acts are drawn from p.idle.acts.
export function idlePlan(p, seed0 = 0) {
  const T = p.idle.dur, seed = seed0 + 1, acts = p.idle.acts, plans = p.idle.plans;
  const plan = plans ? plans[((seed0 % plans.length) + plans.length) % plans.length] : null;
  const slots = plan ? plan.length : Math.max(3, Math.round(T / 4)), sl = T / slots, out = [];
  for (let k = 0; k < slots; k++) {
    const act = plan ? plan[k] : acts[Math.floor(hash(seed, 7 + k) * acts.length)];
    out.push({ act, t0: k * sl + sl * 0.1 + hash(seed, 50 + k) * sl * 0.15, side: hash(seed, 60 + k) < 0.5 ? 1 : -1, span: sl * 0.8 });
  }
  return out;
}
function idleAct(p, st, act, tl, side, span, Lb) {
  if (tl < 0 || tl > span) return;
  // bigger animals do everything more slowly (time scales roughly with mass^0.15)
  const slow = Math.pow(p.mass / 50, 0.15);
  if (act === 'look') {
    // a long look to one side: neck and head turn together, the body follows a little
    const e = env(tl, 0, 0.5 * slow, 0.6 * slow, span * 0.9);
    st.neck.yaw += side * 0.5 * e; st.head.yaw += side * 0.55 * e; st.body.yaw += side * 0.05 * e; st.neck.pitch -= 0.12 * e;
    st.ears.L[1] -= 0.2 * e * side; st.ears.R[1] += 0.2 * e * side;
  } else if (act === 'sniff' || act === 'root') {
    // head down to the ground near a forepaw, quick small nose bobs (a boar roots: two shoves of the snout)
    const e = env(tl, 0, 0.6 * slow, 0.6 * slow, span * 0.75);
    st.neck.pitch += 0.85 * e; st.head.pitch += 0.25 * e; st.neck.yaw += side * 0.15 * e; st.body.z -= 0.01 * Lb * e;
    if (act === 'root') { const sh = env(tl, 0.9, 0.15, 0.35, 1.5) + env(tl, 1.7, 0.15, 0.35, 2.3); st.body.z += 0.05 * Lb * sh; st.head.pitch -= 0.35 * sh; st.body.y -= 0.02 * Lb * sh; }
    else st.head.pitch += 0.04 * e * Math.sin(TAU * 6 * tl) * smooth((tl - 0.6) / 0.3);
  } else if (act === 'shake' || act === 'headshake') {
    // a wet-dog shake: about 4.5 Hz for a dog, slower for bigger animals (f ~ mass^-0.22, Dickerson et al. 2012);
    // the head leads, the trunk follows, the legs brace. A boar only shakes its head.
    const f = 4.5 * Math.pow(p.mass / 25, -0.22), dur = (act === 'shake' ? 1.1 : 0.7) * slow, e = env(tl, 0.2, 0.25, 0.35, 0.2 + dur);
    const w = Math.sin(TAU * f * (tl - 0.2)), body = act === 'shake' ? 1 : 0.15;
    st.head.roll += 0.5 * w * e; st.neck.yaw += 0.25 * Math.sin(TAU * f * (tl - 0.2) + 0.6) * e;
    st.body.roll += 0.12 * Math.sin(TAU * f * (tl - 0.25)) * e * body; st.spine.twist += 0.18 * Math.sin(TAU * f * (tl - 0.27)) * e * body;
    st.chestRoll = (st.chestRoll || 0) + 0.1 * w * e * body;
    st.body.y -= 0.015 * Lb * env(tl, 0, 0.2, 0.3, 0.3 + dur) * body;
    st.ears.L[0] += 0.4 * w * e; st.ears.R[0] -= 0.4 * w * e;
    st.tailBase.yaw += 0.6 * Math.sin(TAU * f * (tl - 0.35)) * e * body;
  } else if (act === 'yawn') {
    // head lifts and draws back, the jaw opens wide and slowly, ears go back
    const e = env(tl, 0, 0.7 * slow, 0.6 * slow, 2.2 * slow);
    st.neck.pitch -= 0.3 * e; st.head.pitch -= 0.35 * e; st.jaw = Math.max(st.jaw, 1.1 * env(tl, 0.3, 0.6, 0.5, 2.0 * slow));
    st.ears.L[0] += 0.5 * e; st.ears.R[0] += 0.5 * e; st.body.z -= 0.01 * Lb * e;
  } else if (act === 'shift') {
    // one foot steps a little and, later, back: the body's weight moves onto the other three first
    const leg = p.id === 'toad' ? (side > 0 ? 'LH' : 'RH') : (side > 0 ? 'LF' : 'RF'), ls = st.legs[leg], a = ls.tip.slice(), b = add(a, [side * 0.015 * Lb, 0, 0.06 * Lb]);
    const T1 = 0.4 * slow, pre = env(tl, 0, 0.3, 0.3, T1 + 0.6) + env(tl, span * 0.55, 0.3, 0.3, span * 0.55 + T1 + 0.6);
    st.body.x -= side * 0.02 * Lb * pre;
    if (tl < span * 0.5) stepTo(ls, a, b, tl, 0.3, 0.3 + T1, 0.05 * Lb); else stepTo(ls, b, a, tl, span * 0.55 + 0.3, span * 0.55 + 0.3 + T1, 0.05 * Lb);
  } else if (act === 'ears') {
    // a quick ear flick (or two), the head cocks
    const f = (x) => Math.exp(-Math.pow((tl - x) / 0.05, 2));
    const e = f(0.4) + f(0.65) + f(1.7);
    (side > 0 ? st.ears.L : st.ears.R)[0] += 0.7 * e; (side > 0 ? st.ears.L : st.ears.R)[1] += 0.4 * e;
    st.head.roll += side * 0.18 * env(tl, 0.2, 0.3, 0.4, 2.2);
  } else if (act === 'scratch') {
    // a hind paw comes up and scratches behind the ear while the dog leans on the other three
    const leg = side > 0 ? 'LH' : 'RH', ls = st.legs[leg], e = env(tl, 0, 0.5, 0.5, 2.4);
    const r = rig(p), sh = r.J['F' + (side > 0 ? 'L' : 'R')][0];
    const a = ls.tip.slice(), up = [a[0] + side * 0.06 * Lb, sh[1] * 0.36 + 0.02 * Math.sin(TAU * 5 * tl), sh[2] - 0.42 * Lb];
    // (the back rounds and the pelvis tucks under, so the thigh can come that far forward)
    st.body.x -= side * 0.03 * Lb * e; st.body.roll += side * 0.1 * e; st.body.y -= 0.04 * Lb * e; st.hipPitch = (st.hipPitch || 0) - 0.55 * e; st.spine.bend += side * 0.2 * e;
    ls.tip = vlerp(a, up, e); ls.contact = e < 0.01; ls.toe = 0.6 * e; ls.metaAdd = 0.3 * e;
    st.neck.yaw += side * 0.6 * e; st.neck.pitch += 0.25 * e; st.head.roll += side * 0.35 * e; st.head.yaw += side * 0.3 * e;
    (side > 0 ? st.ears.L : st.ears.R)[0] += 0.3 * e;
  } else if (act === 'stretch') {
    // the play-bow stretch: forepaws walk forward, the chest sinks between them, the rump stays up, then back
    const e = env(tl, 0.5, 0.8, 0.8, 3.0);
    for (const leg of ['LF', 'RF']) { const ls = st.legs[leg], a = ls.tip.slice(), b = add(a, [0, 0, 0.14 * Lb]); if (tl < 2.0) stepTo(ls, a, b, tl, leg === 'LF' ? 0.1 : 0.35, leg === 'LF' ? 0.45 : 0.7, 0.04 * Lb); else stepTo(ls, b, a, tl, leg === 'LF' ? 2.4 : 2.65, leg === 'LF' ? 2.75 : 3.0, 0.04 * Lb); }
    st.body.pitch += 0.3 * e; st.body.y -= 0.06 * Lb * e; st.body.z += 0.05 * Lb * e; st.spine.flex -= 0.15 * e;
    st.neck.pitch -= 0.35 * e; st.head.pitch -= 0.1 * e; st.jaw = Math.max(st.jaw, 0.6 * env(tl, 1.0, 0.4, 0.4, 2.1));
    st.tailBase.pitch -= 0.4 * e;
  } else if (act === 'paw') {
    // pawing the ground: the head goes low, a forefoot reaches forward and scrapes back along the ground, twice, and a
    // snort; the weight is on the other three legs
    const leg = side > 0 ? 'LF' : 'RF', ls = st.legs[leg], a = ls.tip.slice(), e = env(tl, 0.2, 0.3, 0.4, 2.3);
    const fwd = add(a, [0, 0, 0.07 * Lb]), back = add(a, [0, 0, -0.05 * Lb]);
    for (const [t0, t1, t2] of [[0.35, 0.55, 0.85], [1.0, 1.2, 1.5]]) {
      if (tl >= t0 && tl < t1) { const k = (tl - t0) / (t1 - t0); ls.tip = [a[0], a[1] + 0.06 * Lb * Math.sin(PI * k), lerp(a[2], fwd[2], smooth(k))]; ls.contact = false; ls.metaRel = undefined; ls.toe = 0.4 * Math.sin(PI * k); }
      else if (tl >= t1 && tl < t2) { const k = (tl - t1) / (t2 - t1); ls.tip = [a[0], a[1], lerp(fwd[2], back[2], k)]; ls.contact = false; ls.toe = -0.2; }
    }
    // (between the scrapes and after the last the paw is lifted back to where it stood, so it never jumps there)
    for (const [t0, t1] of [[0.85, 1.0], [1.5, 1.75]]) if (tl >= t0 && tl < t1) { const k = (tl - t0) / (t1 - t0); ls.tip = [a[0], a[1] + 0.03 * Lb * Math.sin(PI * k), lerp(back[2], a[2], smooth(k))]; ls.contact = false; }
    st.neck.pitch += 0.3 * e; st.head.pitch += 0.1 * e; st.body.x -= SIDE[leg[0]] * 0.015 * Lb * e; st.body.z -= 0.015 * Lb * e;
    st.ears.L[0] += 0.3 * e; st.ears.R[0] += 0.3 * e; st.quill = (st.quill || 0) + 0.3 * e;
    const k = Math.exp(-Math.pow((tl - 1.85) / 0.08, 2)); st.belly -= 0.03 * Lb * k; st.neck.pitch -= 0.15 * k;
  } else if (act === 'snort') {
    // a snort: the flanks jump, the head jerks up and down once
    const k = Math.exp(-Math.pow((tl - 0.5) / 0.07, 2)) + 0.6 * Math.exp(-Math.pow((tl - 0.95) / 0.07, 2));
    st.belly -= 0.03 * Lb * k; st.neck.pitch -= 0.2 * k; st.head.pitch += 0.15 * k; st.ears.L[0] -= 0.2 * k; st.ears.R[0] -= 0.2 * k;
  } else if (act === 'chew') {
    // chewing: the jaw grinds slowly a few times, the head bobbing a little with it
    const e = env(tl, 0, 0.4, 0.4, span * 0.8), c = 0.5 + 0.5 * Math.sin(TAU * 1.1 * tl);
    st.jaw = Math.max(st.jaw, 0.35 * c * e); st.neck.pitch += 0.05 * c * e; st.head.yaw += 0.04 * Math.sin(TAU * 0.55 * tl) * e;
  } else if (act === 'headlift') {
    // the head comes up high, looks, and goes back down low
    const e = env(tl, 0, 1.2, 1.2, span * 0.85);
    st.neck.pitch -= 0.45 * e; st.head.pitch += 0.15 * e; st.head.yaw += side * 0.2 * e;
  } else if (act === 'blink') {
    // slow blinks (a toad's eyes sink into the head as it blinks)
    const b = Math.exp(-Math.pow((tl - 0.6) / 0.08, 2)) + Math.exp(-Math.pow((tl - 2.1) / 0.08, 2));
    st.blink = Math.max(st.blink || 0, b); st.head.pitch += 0.03 * b;
  } else if (act === 'croak') {
    // a croak: three deep pulses of the throat sac, ballooning out under the jaw, the body lifting a little and
    // the flanks pumping with each, the head raised
    const e = env(tl, 0.2, 0.25, 0.3, 2.0);
    let k = 0; for (const c of [0.6, 1.05, 1.5]) k += Math.exp(-Math.pow((tl - c) / 0.11, 2));
    st.throat = (st.throat || 0) + 1.1 * k; st.body.y += 0.012 * Lb * k; st.belly -= 0.01 * Lb * k;
    st.neck.pitch -= 0.12 * e; st.head.pitch -= 0.06 * e; st.bladder = (st.bladder || 0) + 0.04 * k;
  } else if (act === 'tongue') {
    // a tongue flick at a fly: head turns and lifts, the mouth snaps open and shut in a tenth of a second
    const e = env(tl, 0.2, 0.3, 0.4, 1.6), m = Math.exp(-Math.pow((tl - 0.9) / 0.05, 2));
    st.neck.pitch -= 0.15 * e; st.head.yaw += side * 0.2 * e; st.body.yaw += side * 0.12 * e; st.jaw = Math.max(st.jaw, 0.9 * m);
  }
}

// Sitting on the haunches (after a while of idling): the hind legs folded flat with the hocks on the ground, the
// rump down, the front up on straight forelegs; breathes and looks about. sitDown goes from standing to this
// (play it backwards to stand up).
function sitPose(p, k, st) {
  const r = rig(p), info = r.info, Lb = info.L, e = smooth(k);
  st.body.pitch = -0.48 * e; st.body.y = -0.22 * info.hipH * e; st.body.z = -0.13 * Lb * e; st.hipPitch = (st.hipPitch || 0) + 0.2 * e;
  st.spine.flex = 0.06 * e;
  for (const s of ['L', 'R']) {
    const hl = st.legs[s + 'H'], h0 = r.J['H' + s], sg = SIDE[s];
    hl.tip = vlerp(hl.tip, [h0[4][0] + sg * 0.02, p.pad, h0[0][2] + 0.28 * Lb], e); hl.contact = e < 0.01 || e > 0.99;
    hl.meta = lerp(p.hind.dir[2] * D2R, 70 * D2R, e); hl.toe = -0.05 * e;
    // the forepaws stay put; the forelegs straighten as the chest comes up over them
    const fl = st.legs[s + 'F'], f0 = fl.tip.slice(), fb = add(f0, [0, 0, -0.1 * Lb]);
    if (k < 1) stepTo(fl, f0, fb, k, s === 'L' ? 0.3 : 0.45, s === 'L' ? 0.55 : 0.7, 0.04 * Lb); else fl.tip = fb;
    fl.meta = p.fore.dir[2] * D2R - 0.05 * e;
  }
  st.neck.pitch -= 0.4 * e; st.head.pitch += 0.25 * e; st.tailBase.pitch += 0.6 * e;
}
function sitState(p, phase, o, down) {
  const st = standState(p);
  if (down) {
    // the hind end goes down first, the forelegs walk back a little to stay under the chest
    const k = clamp(phase);
    sitPose(p, keys(k, [[0, 0], [0.15, 0.08], [0.75, 0.95], [0.88, 1.02], [1, 1]]), st);
    st.neck.pitch += 0.15 * Math.sin(PI * k);
    return st;
  }
  sitPose(p, 1, st);
  const T = clipInfo('sit', p).dur, u = frac(phase), seed = ((o && o.seed) | 0) + 5;
  const br = Math.sin(TAU * Math.round(T * 0.33) * u);
  st.belly = -0.01 * rig(p).info.L * (1 + br); st.body.y += 0.003 * br;
  const nk = 4, hk = []; for (let i = 0; i <= nk; i++) hk.push([i / nk, (hash(seed, 400 + (i % nk)) * 2 - 1) * 0.6]);
  st.neck.yaw = keysLoop(u, hk) * 0.5; st.head.yaw = keysLoop(u, hk) * 0.5; st.head.level = 0.4;
  st.ears.L = [0.1 * Math.sin(TAU * 3 * u + seed), 0.3 * Math.sin(TAU * 2 * u)]; st.ears.R = [0.1 * Math.sin(TAU * 3 * u + 1), 0.3 * Math.sin(TAU * 2 * u + seed)];
  st.tailBase.yaw = 0.3;
  return st;
}

// Lying down and getting up (lieDown, getUp: the engine's idleLong enter and exit round 'rest'), from the stand to
// the rest's own pose at its phase 0 and back. The two ends go down one after the other: a beast lies down front
// first (the forelegs fold, the carpus going under, the chest comes down onto them, then the hindquarters sink and
// roll onto a haunch) and gets up front first too (it heaves the chest up onto straight forelegs, then the hind end
// rises). p.lie: { lieDown, getUp } durations and the two ends' windows, fore and hind, as shares of the clip; a
// squatting kind (the toad) gives the same window to both, so it settles all at once.
function lieDownState(p, u, o, up) {
  const r = rig(p), info = r.info, Lb = info.L, J = r.J, L = p.lie || {}, st = standState(p), L1 = lieState(p, 0, o, false);
  const W = up ? (L.upW || { F: [0.0, 0.55], H: [0.35, 0.95] }) : (L.downW || { F: [0.05, 0.55], H: [0.4, 0.95] });
  // kF, kH: how far each end is down (1 lying), eased; rising runs them back from 1 to 0
  const ease = (w) => { const k = smooth((u - w[0]) / (w[1] - w[0])); return up ? 1 - k : k; };
  const kF = ease(W.F), kH = ease(W.H);
  const toad = p.id === 'toad', shell = !!p.shell, depth = p.spine.depth;
  const hipDrop = info.hipH - depth * (toad ? 0.55 : shell ? 0.45 : 0.78), shDrop = info.shH - depth * (toad ? 0.75 : shell ? 0.5 : 0.95);
  const yF = -shDrop * kF, yH = -hipDrop * kH, Lg = info.girdleZ.F - info.girdleZ.H, both = kF * kH;
  st.body.y = (yF + yH) / 2; st.body.pitch = lerp(-Math.atan2(yF - yH, Lg), L1.body.pitch, both);
  st.hipRoll = (L1.hipRoll || 0) * kH; st.belly = (L1.belly || 0) * both;
  for (const s of ['L', 'R']) {
    const fl = st.legs[s + 'F'], hl = st.legs[s + 'H'], f1 = L1.legs[s + 'F'], h1 = L1.legs[s + 'H'];
    // (the far leg a little behind the near one, so the two do not fold as one)
    const dF = s === 'L' ? 0 : 0.06, kf = clamp(kF + (up ? dF : -dF) * Math.sin(PI * kF)), kh = clamp(kH + (up ? dF : -dF) * Math.sin(PI * kH));
    // the forepaw: lifted a little and carried forward to where it lies; the carpus folds under in the middle
    const fold = Math.sin(PI * kf);
    fl.tip = vlerp(fl.tip, f1.tip, smooth(kf)); fl.tip[1] += 0.06 * info.legF * fold;
    fl.contact = kf < 0.02 || kf > 0.98;
    if (toad || shell) fl.meta = lerp(p.fore.dir[2] * D2R, f1.meta, kf) - 0.4 * fold;
    else { fl.meta = undefined; fl.metaRel = lerp((p.fore.dir[2] - p.fore.dir[1]) * D2R, f1.metaRel, kf) - 0.9 * fold; }
    fl.toe = lerp(0, f1.toe || 0, kf) + 0.3 * fold;
    // the hind paw slides out to its lying place, the hock folding flat
    const hf = Math.sin(PI * kh);
    hl.tip = vlerp(hl.tip, h1.tip, smooth(kh)); hl.tip[1] += 0.04 * info.legH * hf;
    hl.contact = kh < 0.02 || kh > 0.98;
    hl.meta = lerp(p.hind.dir[2] * D2R, h1.meta, kh); hl.toe = lerp(0, h1.toe || 0, kh);
  }
  void J; void Lb;
  // the head: down and forward to balance as the chest goes down (up as it heaves itself up), then the rest's carriage
  const heave = Math.sin(PI * kF) * (1 - 0.5 * kH);
  st.neck.pitch = lerp(0, L1.neck.pitch, both) + (up ? -0.25 : 0.3) * heave; st.head.pitch = lerp(0, L1.head.pitch, both) + (up ? 0.1 : -0.1) * heave;
  st.neck.yaw = L1.neck.yaw * both; st.head.yaw = L1.head.yaw * both; st.head.level = lerp(0.3, L1.head.level || 0, both);
  st.ears = { L: [L1.ears.L[0] * both, L1.ears.L[1] * both], R: [L1.ears.R[0] * both, L1.ears.R[1] * both] };
  st.tailBase = { pitch: (L1.tailBase.pitch || 0) * kH, yaw: (L1.tailBase.yaw || 0) * kH };
  if (L1.throat !== undefined) st.throat = L1.throat * both;
  return st;
}
// lying down: rest (head up, looking about) and sleep (curled, head down); both breathe slowly
function lieState(p, phase, o, sleep) {
  const r = rig(p), info = r.info, J = r.J, T = clipInfo(sleep ? 'sleep' : 'rest', p).dur, u = frac(phase), Lb = info.L;
  const seed = ((o && o.seed) | 0) + 3, st = standState(p), toad = p.id === 'toad', shell = !!p.shell;
  const depth = p.spine.depth, hipDrop = info.hipH - depth * (toad ? 0.55 : shell ? 0.45 : 0.78), shDrop = info.shH - depth * (toad ? 0.75 : shell ? 0.5 : 0.95);
  // the girdles come down until the chest and belly (a tortoise: its plastron) rest on the ground
  st.body.y = -(hipDrop + shDrop) / 2;
  st.body.pitch = -Math.atan2(-shDrop + hipDrop, info.L) * 0.6;
  st.hipRoll = toad || shell ? 0 : (sleep ? 0.35 : 0.22);
  // forelegs reach forward along the ground (sphinx); hind legs fold flat beside the belly
  for (const s of ['L', 'R']) {
    const sg = SIDE[s], fl = st.legs[s + 'F'], hl = st.legs[s + 'H'], f0 = J['F' + s], h0 = J['H' + s];
    fl.tip = [f0[4][0] * (toad ? 1 : shell ? 1.15 : 0.9), p.pad, f0[0][2] + (toad ? 0.12 : shell ? 0.35 : 0.55) * info.legF * (sleep ? 0.8 : 1)];
    if (toad || shell) fl.meta = (toad ? 60 : 50) * D2R; else fl.metaRel = 0.08;
    fl.toe = -0.05;
    hl.tip = [h0[4][0] + sg * (shell ? 0.15 : 0.3) * depth, p.pad, h0[0][2] + (toad ? 0.1 : shell ? -0.05 : 0.3) * info.legH];
    hl.meta = (toad ? 85 : shell ? 60 : 52) * D2R; hl.toe = 0;
  }
  const nb = Math.max(2, Math.round(T * (sleep ? 0.2 : 0.28))), br = Math.sin(TAU * nb * u);
  st.belly = -0.012 * Lb * (1 + br); st.body.y += 0.004 * Lb * br;
  if (toad) st.throat = 0.1 * (0.5 + 0.5 * Math.sin(TAU * Math.round(T * (sleep ? 1 : 2)) * u));
  if (sleep) {
    // the head down on the forepaws, turned a little; the tail wrapped round
    st.neck.pitch = shell ? 0.4 : 0.75; st.head.pitch = 0.3; st.neck.yaw = 0.25; st.head.yaw = 0.15; st.spine.bend = shell ? 0 : 0.2;
    st.ears.L = [0.6, -0.2]; st.ears.R = [0.6, 0.2];
    st.tailBase = { pitch: 0.4, yaw: 0.9 };
    st.blink = 1; st.head.level = 0;
  } else {
    const nk = 5, hk = []; for (let i = 0; i <= nk; i++) hk.push([i / nk, (hash(seed, 300 + (i % nk)) * 2 - 1) * 0.5]);
    st.neck.yaw = keysLoop(u, hk) * 0.5; st.head.yaw = keysLoop(u, hk) * 0.5; st.neck.pitch = -0.05; st.head.level = 0.5;
    st.ears.L = [0.1 * Math.sin(TAU * 4 * u), 0.2 * Math.sin(TAU * 3 * u + seed)]; st.ears.R = [0.1 * Math.sin(TAU * 4 * u + 1), 0.2 * Math.sin(TAU * 2 * u + seed)];
    st.tailBase = { pitch: 0.35, yaw: 0.4 + 0.1 * Math.sin(TAU * 2 * u) };
  }
  return st;
}

// ---------------------------------------------------------------- attacks, hit, death
// Attacks are written from the held ready pose and back to it (so the engine can repeat one every cooldown), the
// blow at HIT_AT seconds; stateOf turns them so they play from the blow (phase 0). Anticipation (crouch, wind up) just before it, a fast strike, a slower recovery into the ready pose.
function attackState(p, clip, u, o) {
  const st = standState(p), r = rig(p).info, Lb = r.L, legs = st.legs, T = clipInfo(clip, p).dur, t = u * T, h = HIT_AT[clip];
  const aimUp = (o && o.aimUp) || 0;
  if (clip === 'attackBite') {
    // Read from above: ready (a little gathered, ears half back); the wind-up, 23% of the clip: the weight goes back
    // and down, the head drops, the ears flatten; the strike in 0.05 s: the body stretches low and forward, the
    // forepaws reach, the neck thrusts out with the nose up and the jaws wide, the tail goes straight out behind; the
    // jaws shut on the hit; the lunge runs on past its reach (overshoot), swings back past the ready and settles.
    const w = keys(t, [[0, 0], [0.08, 0.7], [0.14, 1], [0.152, 0.97], [h - 0.008, 0], [T, 0]]);
    const L = keys(t, [[0, 0], [0.142, -0.06], [0.152, -0.05], [h - 0.01, 0.93], [h, 1], [h + 0.05, 1.1], [h + 0.2, -0.14], [h + 0.31, 0.02], [T, 0]]);
    const Lp = Math.max(0, L), ready = 0.35;
    st.body.z = Lb * (-0.07 * w + 0.24 * L); st.body.y = -Lb * (0.03 * ready + 0.06 * w + 0.04 * Lp);
    st.body.pitch = 0.05 * w + 0.09 * Lp; st.hipPitch = 0.12 * w - 0.04 * Lp;
    st.spine.flex = 0.06 * ready + 0.12 * w - 0.1 * Lp;
    st.neck.pitch = 0.12 * ready + 0.5 * w + 0.1 * Lp; st.head.pitch = -0.1 * ready - 0.15 * w - 0.35 * Lp;
    st.head.level = 0.15;
    st.jaw = keys(t, [[0, 0.06], [0.12, 0.12], [0.16, 0.55], [h - 0.012, 1.15], [h, 0.04], [h + 0.04, 0.12], [h + 0.12, 0.35], [h + 0.26, 0.08], [T, 0.06]]);
    // the head jerks with the bite (a worrying shake), the ears flat through the wind-up and the strike
    st.neck.yaw = 0.12 * Math.sin(TAU * 7 * (t - h)) * env(t, h, 0.02, 0.12, h + 0.2);
    const flat = 0.35 + 0.65 * Math.max(w, Lp);
    st.ears.L = [flat, 0]; st.ears.R = [flat, 0];
    // the forepaws reach out in the strike and come back in the settle; the hind paws stay planted and drive
    for (const leg of ['LF', 'RF']) { const a = legs[leg].tip, b = add(a, [0, 0, 0.38 * Lb]), dl = leg === 'LF' ? 0 : 0.015; if (t < h + 0.1) stepTo(legs[leg], a, b, t, 0.14 + dl, h + dl, 0.07 * Lb); else stepTo(legs[leg], b, a, t, h + 0.14 + dl, h + 0.3 + dl, 0.04 * Lb); }
    // the hind paws drive to the end of the strike, then hop up behind the lunge (so the legs never stretch past
    // straight) and step back in the settle
    for (const leg of ['LH', 'RH']) { const a = legs[leg].tip, b = add(a, [0, 0, 0.12 * Lb]), dl = leg === 'LH' ? 0 : 0.02; if (t < h + 0.12) stepTo(legs[leg], a, b, t, h - 0.03 + dl, h + 0.07 + dl, 0.035 * Lb); else stepTo(legs[leg], b, a, t, h + 0.2 + dl, h + 0.33 + dl, 0.03 * Lb); }
    st.tailBase = { pitch: -0.25 * w + 0.75 * Lp, yaw: 0 };
  } else if (clip === 'attackGore') {
    // ready: head low, quills half up. The wind-up, 22% of the clip: the weight rocks back onto the haunches, the
    // head drops lower and draws in, ears flat, quills up. The strike, under 0.1 s: the hind legs drive the body
    // forward, the head thrusts in low and the tusks rip up and to the side at the hit (the toss), the forefeet
    // stepping in; the toss runs on past its top (overshoot), the head swings back down past the ready, settles
    // and the boar steps back into its stance, head low again.
    const ready = 0.35;
    const w = keys(t, [[0, 0], [h - 0.32, 0], [h - 0.14, 0.85], [h - 0.06, 1], [h - 0.03, 0.55], [h + 0.02, 0], [T, 0]]);
    const D = keys(t, [[0, 0], [h - 0.32, 0], [h - 0.06, -0.3], [h - 0.01, 1], [h + 0.08, 1.15], [h + 0.3, 0.3], [h + 0.5, -0.08], [h + 0.62, 0], [T, 0]]);
    const toss = keys(t, [[0, 0], [h - 0.03, 0], [h + 0.04, 1], [h + 0.1, 1.12], [h + 0.22, 0.3], [h + 0.34, -0.18], [h + 0.5, 0.03], [h + 0.6, 0], [T, 0]]);
    const Dp = Math.max(0, D);
    st.body.z = 0.16 * Lb * D; st.body.y = -Lb * (0.03 * ready + 0.06 * w + 0.02 * Dp);
    // (the toss is thrown up and across, the head swinging a head's width to the right, the hindquarters kicking up
    // behind it: from the game camera, high above and behind, a sideways throw reads where a forward one does not)
    const tp = Math.max(0, toss);
    st.body.pitch = -0.06 * w + 0.07 * Dp + 0.1 * tp; st.hipPitch = 0.14 * w - 0.04 * Dp - 0.12 * tp;
    st.body.yaw = -0.08 * toss; st.body.roll = 0.08 * toss; st.body.x = -0.03 * Lb * toss;
    st.spine.flex = 0.1 * w - 0.06 * Dp; st.spine.bend = -0.15 * toss;
    st.neck.pitch = 0.15 * ready + 0.4 * w + 0.15 * Dp - 0.7 * toss; st.head.pitch = 0.1 * ready + 0.3 * w - 0.55 * toss;
    st.neck.yaw = -0.32 * toss; st.head.yaw = -0.12 * toss; st.head.roll = -0.6 * toss; st.head.level = 0;
    st.jaw = 0.1 * w + 0.35 * Math.max(0, toss);
    st.ears.L = [0.3 + 0.6 * w, 0]; st.ears.R = [0.3 + 0.6 * w, 0]; st.quill = 0.4 + 0.6 * Math.max(w, Dp, toss);
    for (const leg of ['LF', 'RF']) { const a = legs[leg].tip, b = add(a, [0, 0, 0.2 * Lb]), dl = leg === 'LF' ? 0 : 0.03; if (t < h + 0.2) stepTo(legs[leg], a, b, t, h - 0.08 + dl, h + 0.05 + dl, 0.06 * Lb); else stepTo(legs[leg], b, a, t, h + 0.38 + dl, h + 0.62 + dl, 0.04 * Lb); }
    for (const leg of ['LH', 'RH']) { const a = legs[leg].tip, b = add(a, [0, 0, 0.15 * Lb]), dl = leg === 'LH' ? 0 : 0.04; if (t < h + 0.25) stepTo(legs[leg], a, b, t, h + 0.0 + dl, h + 0.16 + dl, 0.1 * Lb); else stepTo(legs[leg], b, a, t, h + 0.45 + dl, h + 0.7 + dl, 0.03 * Lb); }
    st.tailBase = { pitch: 0.6 * tp - 0.2 * w, yaw: 0.4 * toss };
  } else if (clip === 'attackSlam') {
    // The Behemoth's blow, from standing (the ready pose). [beasts6] 30 Dec, the owner: "behemoth attack is too subtle
    // looks like it's doing nothing": everything here is sized to read from the game camera, 24 tiles off and above.
    // The wind-up (0.1 to 0.45 s): the weight rocks back onto the haunches and the forequarters rear (the shell
    // tilting back about 24 degrees, the forefeet 0.7 up and reaching), the neck drawn back and up with the head cocked
    // to the left, the tail lifting to balance; then the top held, trembling, to h - 0.1 ([sync2] 31 Dec: 0.2 s of it,
    // the clip's windHold, which the engine stretches to fill a longer wind-up in data, so the stop reads: the owner
    // found the attack "basically instant ... requiring no stops"). The strike in 0.1 s: the forefeet crash down and the neck drives the horned head down and across
    // to the right at the target. The mass takes the blow: the shell drops well past its rest and bounces, rocks side to
    // side (a damped roll, three swings) and the head runs on past its mark. The recovery: it hauls the head
    // up, blows, and settles square into its stance (by h + 0.95) before it can walk on.
    const rear = keys(t, [[0, 0], [0.1, 0], [0.38, 0.92], [0.45, 1], [h - 0.1, 1.04], [h - 0.03, 0.5], [h, 0], [T, 0]]), Rr = Math.max(0, rear);
    const thump = keys(t, [[0, 0], [h, 0], [h + 0.06, 1], [h + 0.18, -0.45], [h + 0.32, 0.2], [h + 0.48, -0.06], [h + 0.65, 0], [T, 0]]);
    const S = keys(t, [[0, 0], [0.1, 0], [0.42, -1], [h - 0.08, -1.08], [h + 0.02, 1], [h + 0.1, 1.2], [h + 0.45, 0.35], [h + 0.75, 0.05], [h + 0.95, 0], [T, 0]]);
    const up = Math.max(0, -S), dn = Math.max(0, S), dt = t - h;
    // (the rock of the mass after the blow: a damped roll, about 2 swings a second, gone in 0.8 s; a tremble at the top)
    const rock = dt > 0 ? Math.exp(-dt / 0.28) * Math.sin(TAU * 2.1 * dt) : 0, quiver = 0.012 * Math.sin(TAU * 9 * t) * env(t, 0.38, 0.05, 0.05, h - 0.03);
    st.body.pitch = -0.42 * rear + 0.06 * thump + quiver; st.body.z = -0.07 * Lb * Rr; st.body.y = 0.05 * Lb * Rr - 0.09 * Lb * thump; st.hipPitch = 0.22 * Rr;
    // (the sweep is wide: from the game camera, behind and above, the shell hides a head that stays in front of it, so
    // the head must clear the shell's rim, out to the left as it cocks and across to the right as it strikes)
    st.body.roll = 0.06 * S + 0.07 * rock; st.body.yaw = -0.07 * S; st.body.x = 0.02 * Lb * rock;
    st.neck.pitch = -0.62 * up + 0.8 * dn + 0.15 * thump; st.neck.yaw = -0.62 * S; st.head.pitch = -0.3 * up + 0.35 * dn; st.head.yaw = -0.3 * S; st.head.roll = -0.15 * S; st.head.level = 0;
    // (the jaw: a bellow at the top of the rear, then the blow; a snort as it settles)
    st.jaw = 0.7 * env(t, 0.25, 0.15, 0.2, h - 0.02) + 0.3 * env(t, h + 0.05, 0.1, 0.25, h + 0.5) + 0.25 * env(t, h + 0.4, 0.1, 0.15, h + 0.75);
    // [sync5] the reach of the blow, from planted hind feet (the owner: the lunge "slides" the body; the engine no longer
    // draws the whole beast toward its target, meta.rooted): the forefeet, up in the rear, come down a long step
    // ahead (SLAM_STEP) with the shoulders thrown on after them (SLAM_SURGE), the hind feet where they were; in the
    // recovery each forefoot is lifted and set back under the shoulders in turn, the body drawn back with them
    const fwd = keys(t, [[0, 0], [0.3, 0], [h - 0.03, 1], [h + 0.5, 1], [h + 0.86, 0], [T, 0]]);
    st.body.z += SLAM_SURGE * Lb * fwd;
    for (const leg of ['LF', 'RF']) {
      const a = legs[leg].tip, sg = SIDE[leg[0]], dl = leg === 'LF' ? 0 : 0.14, t0 = h + 0.5 + dl, t1 = t0 + 0.22;
      const back = clamp((t - t0) / (t1 - t0)), st0 = t < h ? fwd : 1 - smooth(back);
      legs[leg].tip = [a[0] + sg * 0.05 * Rr, p.pad + 0.7 * Rr + 0.07 * Lb * Math.sin(PI * back), a[2] + 0.2 * r.legF * Rr + SLAM_STEP * Lb * st0];
      legs[leg].contact = Rr < 0.005 && (back <= 0 || back >= 1); legs[leg].meta = p.fore.dir[2] * D2R - 0.8 * Rr; legs[leg].toe = 0.3 * Rr + 0.25 * Math.sin(PI * back);
    }
    st.tailBase = { pitch: -0.45 * Rr + 0.5 * Math.max(0, thump), yaw: 0.25 * rock };
  } else if (clip === 'stomp') {
    // the slam: ready with the forequarters reared (the shell tilted back about 12 degrees, the forefeet 0.35 up),
    // down hard at the hit, the ground takes the weight (a dip and a little rebound), settles 0.5 s, rears again.
    // The Stomp ability starts standing, rears higher (0.55) and throws the head up.
    const big = clip === 'stomp', top = big ? 1.55 : 1;
    const rear = o && o.stompRear ? keys(t, o.stompRear) : big ? keys(t, [[0, 0], [0.12, -0.08], [h - 0.15, top], [h - 0.08, top * 1.02], [h, 0], [h + 0.08, -0.06], [h + 0.3, 0], [T, 0]])
      : keys(t, [[0, 1], [h - 0.06, 1.02], [h, 0], [h + 0.08, -0.06], [h + 0.5, 0], [h + 0.62, 0], [T - 0.25, 1], [T, 1]]);
    const R = Math.max(0, rear), thump = env(t, h, 0.03, 0.3, h + 0.45);
    st.body.pitch = -0.21 * rear; st.body.z = -0.04 * Lb * R; st.body.y = 0.04 * Lb * R - 0.03 * Lb * thump;
    st.hipPitch = 0.12 * R;
    st.neck.pitch = 0.25 * R - (big ? 0.5 : 0) * env(t, h - 0.3, 0.2, 0.2, h + 0.4) + 0.2 * thump; st.head.pitch = 0.1 * R + 0.15 * thump; st.head.level = 0.2;
    st.jaw = 0.4 * env(t, h - 0.25, 0.15, 0.15, h + 0.2);
    for (const leg of ['LF', 'RF']) {
      const a = legs[leg].tip, sg = SIDE[leg[0]];
      legs[leg].tip = [a[0] + sg * 0.03 * R, p.pad + 0.35 * R, a[2] + 0.12 * r.legF * R];
      legs[leg].contact = R < 0.005; legs[leg].meta = p.fore.dir[2] * D2R - 0.5 * R; legs[leg].toe = 0.2 * R;
    }
    st.tailBase = { pitch: -0.2 * R, yaw: 0 };
  } else if (clip === 'attackSpit') {
    // The gulp and spit, from the held ready frame (throat full, bladder bright). The wind-up, 24% of the clip: a
    // gulp: the toad squats back, the head dips and draws in, the eyes sink as it swallows, the throat swells to its
    // fullest and the bladder flares. The strike, in a twentieth of a second: the head is thrown up and forward with
    // the body behind it, the mouth gapes and the glob leaves; the throat empties at once. The head runs on up past
    // its mark (35 degrees more against aircraft), the mouth hangs open, then all settles; from 0.2 s after the shot
    // the throat pumps itself full again in three swells as the next glob is worked up.
    const g = keys(t, [[0, 0], [0.04, 0], [h - 0.06, 1], [h - 0.03, 1.05], [h, 0], [T, 0]]);
    const fire = keys(t, [[0, 0], [h - 0.03, 0], [h + 0.02, 1], [h + 0.1, 1.15], [h + 0.3, 0.2], [h + 0.45, -0.08], [h + 0.6, 0], [T, 0]]);
    const fp = Math.max(0, fire);
    const refill = smooth((t - h - 0.2) / (T - h - 0.35)), pump = refill > 0 && refill < 1 ? 0.15 * Math.sin(PI * 3 * refill) ** 2 : 0;
    const full = t < h ? 1 : refill;
    st.body.z = Lb * (-0.05 * g + 0.06 * fp); st.body.y = Lb * (-0.035 * g + 0.03 * fp); st.body.pitch = 0.06 * g - (0.12 + 0.25 * aimUp) * fp;
    st.neck.pitch = 0.3 * g - (0.25 + 0.3 * aimUp) * fp; st.head.pitch = 0.15 * g - (0.25 + 0.3 * aimUp) * fp;
    st.jaw = keys(t, [[0, 0], [h - 0.03, 0], [h + 0.01, 1.15], [h + 0.15, 0.9], [h + 0.4, 0.1], [h + 0.5, 0], [T, 0]]);
    st.throat = 0.15 + 0.55 * full + 0.45 * g + pump; st.bladder = 0.06 * full + 0.06 * g;
    st.blink = 0.9 * Math.exp(-Math.pow((t - (h - 0.12)) / 0.06, 2));
  }
  return st;
}
// Blows on the run (the engine's attack_move: chosen when the beast is moving at its shot, played by time from the
// shot, its blow at clipInfo().hit). The legs and the body are the preset's run (p.lunge: a gait drawn at `speed`,
// `cycles` strides to the cooldown), in the stride phase that puts the blow at `at` of a stride (the leading forepaw
// reaching to land, the body stretched out); the head, neck, jaws and tail strike over it. One cooldown long and
// seamless, so a chase of blow after blow plays one clip with no fade between, and it carries the same head and
// jaws as the run between blows (o.ready) at both of its ends.
function lungeState(p, clip, u, o) {
  const L = p.lunge, T = p.attack.dur, H = L.hit, Lb = rig(p).info.L;
  const st = gaitState(p, clip, frac(u * L.cycles + L.at - H * L.cycles), Object.assign({}, o, { ready: 1 }), null, true);
  // t: seconds from the blow, -T/2 .. T/2 (everything below is back to nothing at both ends, so the loop is seamless)
  const t = (frac(u - H + 0.5) - 0.5) * T, c = L.carry || {};
  if (clip === 'lungeBite') {
    // the gather (a quarter second before the bite): the forequarters sink and the head draws back on a neck held up
    // and cocked (not dropped: on top of the run's low carriage a dropped head dipped below the chest, a nod), the
    // muzzle tucked on the mark and the ears flat; the strike
    // in a twentieth of a second: the neck thrusts out level with the jaws wide, the body surging into
    // it; the jaws shut on the blow, the head worries the hold (a shake), and it all eases back into the run
    const w = keys(t, [[-0.3, 0], [-0.17, 0.75], [-0.1, 1], [-0.06, 0.4], [-0.025, 0], [0.3, 0]]);
    const S = keys(t, [[-0.3, 0], [-0.1, 0], [-0.06, 0.25], [-0.012, 0.95], [0, 1], [0.04, 1.08], [0.14, 0.25], [0.22, -0.08], [0.3, 0]]), Sp = Math.max(0, S);
    st.body.z += Lb * (0.14 * S - 0.03 * w); st.body.y -= Lb * (0.03 * w); st.body.pitch += 0.04 * w + 0.05 * Sp;
    st.neck.pitch += -0.1 * w - (0.1 + c.neck) * Sp; st.head.pitch += 0.1 * w - (0.14 + c.head) * Sp; st.head.level = lerp(st.head.level, 0.1, Math.max(w, Sp));
    // (the gape held wide for a tenth of a second before the snap: shorter, it falls between the baked frames and
    // never reads from the game's camera)
    st.jaw = keys(t, [[-0.3, c.jaw], [-0.2, c.jaw], [-0.13, 1.2], [-0.02, 1.3], [0, 0.05], [0.04, 0.12], [0.12, 0.3], [0.22, c.jaw], [0.3, c.jaw]]);
    st.neck.yaw = 0.13 * Math.sin(TAU * 7 * t) * env(t, 0, 0.02, 0.1, 0.2);
    const flat = c.ears + (1 - c.ears) * Math.max(w, Sp);
    st.ears = { L: [flat, 0], R: [flat, 0] };
    st.tailBase.pitch += 0.5 * Sp - 0.15 * w;
  } else if (clip === 'goreRun') {
    // the charging gore: the head goes down and in as the boar drives (the quills up), the tusks rip up and across at
    // the blow (the toss, thrown to the right as the standing gore's), the head comes down again into the charge
    const w = keys(t, [[-0.6, 0], [-0.35, 0.3], [-0.12, 1], [-0.04, 0.5], [0.01, 0], [0.6, 0]]);
    const D = keys(t, [[-0.6, 0], [-0.12, 0], [-0.01, 1], [0.08, 1.1], [0.3, 0.25], [0.45, -0.05], [0.6, 0]]), Dp = Math.max(0, D);
    const toss = keys(t, [[-0.6, 0], [-0.03, 0], [0.04, 1], [0.1, 1.12], [0.22, 0.3], [0.34, -0.15], [0.48, 0.02], [0.6, 0]]), tp = Math.max(0, toss);
    st.body.z += Lb * (0.03 * D - 0.02 * w); st.body.y -= Lb * 0.03 * w; st.body.pitch += -0.04 * w + 0.02 * Dp - 0.02 * tp;
    st.body.yaw += -0.06 * toss; st.body.roll += 0.07 * toss; st.spine.bend += -0.12 * toss;
    st.neck.pitch += 0.3 * w + 0.1 * Dp - 0.75 * toss; st.head.pitch += 0.2 * w - 0.55 * toss;
    st.neck.yaw = -0.32 * toss; st.head.yaw = -0.12 * toss; st.head.roll = (st.head.roll || 0) - 0.6 * toss; st.head.level = lerp(st.head.level, 0, Math.max(w, tp));
    st.jaw = lerp(c.jaw, 0.1 * w + 0.4 * tp + c.jaw, 1);
    const flat = c.ears + (1 - c.ears) * w;
    st.ears = { L: [flat, 0], R: [flat, 0] }; st.quill = 1;
    st.tailBase.pitch += 0.6 * tp - 0.2 * w; st.tailBase.yaw += 0.4 * toss;
  }
  return st;
}
function hitState(p, u, o) {
  // a flinch: a jolt back and aside, the head jerks away, the ears flatten; fast in, slower out. A toad squats flat;
  // the Behemoth barely moves (a toss of the head)
  const st = standState(p), Lb = rig(p).info.L, side = hash((o && o.seed) | 0, 9) < 0.5 ? 1 : -1;
  if (p.hit === 'stagger') return staggerState(p, u, st, Lb, side);
  if (p.hit === 'brace') return braceState(p, u, st, Lb, side);
  if (p.hit === 'quake') return quakeState(p, u, st, Lb, side);
  const e = keys(u, [[0, 0], [0.12, 1], [0.35, 0.6], [1, 0]]), k = p.shell ? 0.25 : 1;
  st.body.z = -0.05 * Lb * e * k; st.body.x = side * 0.025 * Lb * e * k; st.body.roll = side * 0.08 * e * k; st.body.y = -0.03 * Lb * e * k;
  st.spine.bend = side * 0.15 * e * k; st.neck.yaw = -side * 0.35 * e; st.neck.pitch = 0.25 * e - (p.shell ? 0.5 * e : 0); st.head.roll = side * 0.2 * e;
  st.ears.L = [0.8 * e, 0]; st.ears.R = [0.8 * e, 0]; st.jaw = 0.2 * e; st.tailBase = { pitch: -0.3 * e, yaw: 0 }; st.quill = e;
  if (p.id === 'toad') { st.body.y = -0.08 * Lb * e; st.blink = e; st.neck.pitch = 0.2 * e; }
  return st;
}
// The wolf's stagger: the blow knocks the body aside and back (fast: 0.06 s), the head snaps away with a yelp, the
// ears flat and the tail clamped; the forequarters lurch further than the hips, so the fore paw on the far side and
// then the hind one step out wide to catch the weight; it recovers over the rest, steps back in under itself and
// ends with a quick shake of the head (whole clip p.hitDur).
function staggerState(p, u, st, Lb, side) {
  const T = clipInfo('hit', p).dur, t = u * T, legs = st.legs;
  const e = keys(t, [[0, 0], [0.06, 1], [0.16, 0.85], [0.3, 0.45], [0.48, 0.1], [T, 0]]);
  const lurch = keys(t, [[0, 0], [0.08, 0.6], [0.18, 1], [0.3, 0.7], [0.5, 0.1], [T, 0]]);
  st.body.x = -side * Lb * (0.05 * e + 0.05 * lurch); st.body.z = -0.06 * Lb * e; st.body.y = -0.04 * Lb * e;
  st.body.roll = -side * (0.14 * e + 0.06 * lurch); st.body.yaw = side * 0.12 * e; st.body.pitch = 0.04 * lurch;
  st.spine.bend = side * 0.22 * e; st.spine.flex = 0.1 * e;
  st.neck.yaw = side * 0.5 * e; st.neck.pitch = 0.2 * e - 0.15 * lurch; st.head.roll = side * 0.3 * e;
  st.head.yaw = side * 0.2 * e + 0.25 * Math.sin(TAU * 9 * (t - 0.42)) * env(t, 0.42, 0.03, 0.08, 0.56);
  st.jaw = keys(t, [[0, 0], [0.04, 0.9], [0.14, 0.5], [0.3, 0], [T, 0]]);
  const flat = Math.max(e, 0.3 * lurch); st.ears.L = [0.9 * flat, 0.2 * flat]; st.ears.R = [0.9 * flat, -0.2 * flat];
  st.tailBase = { pitch: -0.5 * e, yaw: 0 };
  // the far side is where the body lurches (-side in x): its paws step out to catch it, then back in
  const far = side > 0 ? 'R' : 'L', out = [-side * 0.11 * Lb, 0, 0.02 * Lb];
  for (const [leg, t0, h] of [[far + 'F', 0.07, 0.05], [far + 'H', 0.13, 0.04]]) {
    const a = legs[leg].tip, b = add(a, leg[1] === 'F' ? out : mul(out, 0.7));
    if (t < 0.32) stepTo(legs[leg], a, b, t, t0, t0 + 0.13, h * Lb); else stepTo(legs[leg], b, a, t, 0.36 + (leg[1] === 'H' ? 0.05 : 0), 0.5 + (leg[1] === 'H' ? 0.05 : 0), 0.03 * Lb);
  }
  return st;
}
// The boar's brace: it takes the blow on its shield, planting its forefeet and leaning into it, then tosses its
// head with a grunt (jaw open, quills up) and shakes it off.
function braceState(p, u, st, Lb, side) {
  const T = clipInfo('hit', p).dur, t = u * T, legs = st.legs;
  const e = keys(t, [[0, 0], [0.05, 1], [0.15, 0.7], [0.4, 0.15], [T, 0]]);
  const toss = keys(t, [[0, 0], [0.1, 0], [0.2, 1], [0.32, 0.3], [T, 0]]);
  st.body.z = -0.045 * Lb * e; st.body.x = -side * 0.02 * Lb * e; st.body.y = -0.035 * Lb * e; st.body.roll = -side * 0.06 * e; st.body.pitch = -0.06 * e;
  st.hipPitch = 0.08 * e; st.spine.bend = side * 0.08 * e;
  st.neck.pitch = 0.25 * e - 0.45 * toss; st.head.pitch = 0.1 * e - 0.4 * toss; st.neck.yaw = side * 0.2 * e - side * 0.25 * toss; st.head.roll = side * 0.25 * toss;
  st.jaw = 0.6 * toss; st.quill = Math.max(e, toss); st.ears.L = [0.7 * e, 0]; st.ears.R = [0.7 * e, 0]; st.tailBase = { pitch: 0.4 * toss, yaw: 0 };
  // a hind foot skids back under the shove and is set again
  const hl = legs[(side > 0 ? 'R' : 'L') + 'H'], a = hl.tip, b = add(a, [0, 0, -0.05 * Lb]);
  if (t < 0.25) stepTo(hl, a, b, t, 0.03, 0.12, 0.015 * Lb); else stepTo(hl, b, a, t, 0.3, 0.45, 0.03 * Lb);
  return st;
}
// The Behemoth's quake: too heavy to be knocked about, it takes the blow through the whole frame. The body gives a
// short way and the shell rocks (it shudders twice, dying away), the saplings whip; the head swings round toward the
// blow with a bellow (jaw wide, neck up), then tosses down; the near forefoot lifts and stamps down again to take the
// weight back, and the tail swings (whole clip p.hitDur, 1.0 s).
function quakeState(p, u, st, Lb, side) {
  const T = clipInfo('hit', p).dur, t = u * T, legs = st.legs;
  const e = keys(t, [[0, 0], [0.06, 1], [0.2, 0.55], [0.5, 0.15], [T, 0]]);
  const shud = Math.sin(TAU * 5.5 * t) * env(t, 0.03, 0.02, 0.15, 0.6);
  const bell = keys(t, [[0, 0], [0.08, 0.2], [0.22, 1], [0.45, 0.85], [0.62, 0.2], [T, 0]]);
  const toss = keys(t, [[0, 0], [0.45, 0], [0.6, 1], [0.75, 0.3], [T, 0]]);
  st.body.x = -side * 0.03 * Lb * e; st.body.z = -0.025 * Lb * e; st.body.y = -0.025 * Lb * e + 0.006 * Lb * shud;
  st.body.roll = -side * (0.05 * e + 0.025 * shud); st.body.pitch = 0.02 * shud - 0.03 * e; st.body.yaw = side * 0.04 * e;
  st.neck.yaw = side * 0.45 * bell; st.neck.pitch = -0.3 * bell + 0.35 * toss; st.head.yaw = side * 0.15 * bell; st.head.pitch = -0.15 * bell + 0.2 * toss; st.head.roll = side * 0.15 * bell;
  st.jaw = keys(t, [[0, 0], [0.12, 0.1], [0.25, 1], [0.48, 0.8], [0.62, 0.1], [T, 0]]);
  st.tailBase = { pitch: 0.2 * e, yaw: side * 0.5 * keys(t, [[0, 0], [0.12, 1], [0.35, -0.5], [0.6, 0.2], [T, 0]]) };
  st.blink = keys(t, [[0, 0], [0.04, 1], [0.12, 1], [0.2, 0], [T, 0]]);
  // the forefoot on the side of the blow lifts as the body gives, then stamps down where it was
  const near = side > 0 ? 'LF' : 'RF', a = legs[near].tip;
  stepTo(legs[near], a, add(a, [0, 0, 0.02 * Lb]), t, 0.12, 0.42, 0.12 * Lb);
  return st;
}
// Death, by the kind's style. side: the legs give, the body tips onto its right side, sliding on with its momentum,
// hits the ground with a small rebound, the head comes down last. kick: the same and one kick of the legs. back (the
// toad): over onto its back, legs splayed. belly (the Behemoth): it sinks onto its plastron, the legs folding out,
// and rolls a little. The last pose holds (phase 1).
// Two variants of the side falls, by the seed (death, death_v1): 0, the forelegs go first, the chest ploughs down
// with the forepaws sliding out in front, and it rolls onto its right side; 1, the hindquarters go first (it sits
// back hard), then it topples over onto its left side (a kick-style fall: the same as 0, onto the left side). Both
// end with a rebound, one last breath and stillness.
function deathState(p, u, o) {
  const r = rig(p), info = r.info, J = r.J, st = standState(p), Lb = info.L, style = p.death || 'side';
  const spineY = r.B.body.head[1];
  if (style === 'building') return fallState(p, u, o, st);
  if (style === 'belly') {
    const sink = keys(u, [[0, 0], [0.15, 0.1], [0.55, 0.9], [0.62, 1.03], [0.7, 0.99], [1, 1]]);
    const drop = info.hipH - p.spine.depth * 0.38;
    st.body.y = -drop * sink; st.body.roll = 0.17 * smooth((u - 0.35) / 0.4); st.body.pitch = 0.06 * sink;
    for (const leg of LEGS) {
      const ls = st.legs[leg], sg = SIDE[leg[0]], a = ls.tip;
      ls.tip = [a[0] + sg * 0.55 * (leg[1] === 'F' ? info.legF : info.legH) * smooth(u / 0.6), p.pad, a[2] + (leg[1] === 'F' ? 0.15 : -0.1) * Lb * smooth(u / 0.6)];
      // (the feet slide out under the weight: not planted)
      if (leg[1] === 'F') ls.metaRel = (p.fore.dir[2] - p.fore.dir[1]) * D2R + 0.25 * smooth(u / 0.6); else ls.meta = p.hind.dir[2] * D2R + 0.9 * smooth(u / 0.6);
      ls.contact = u < 0.02 || u > 0.78;
    }
    st.neck.pitch = 0.6 * smooth((u - 0.3) / 0.5); st.head.pitch = 0.2 * smooth((u - 0.5) / 0.4); st.neck.yaw = 0.2 * smooth((u - 0.5) / 0.5);
    st.jaw = 0.3 * smooth((u - 0.6) / 0.3); st.tailBase = { pitch: 0.5 * sink, yaw: 0 };
    return st;
  }
  // (the boar's short legs fold too far sitting back: it falls forelegs first either way, onto either side)
  const back = style === 'back', odd = ((o && o.seed) | 0) % 2, v = style === 'side' ? odd : 0, m = !back && odd ? -1 : 1;
  const buckle = keys(u, [[0, 0], [0.18, 0.45], [0.4, 1], [1, 1]]);
  // the fall accelerates like a toppling body (ease-in), then a little rebound
  const fall = u < 0.18 ? 0 : u < 0.5 ? Math.pow((u - 0.18) / 0.32, 2) : 1 + 0.06 * Math.sin(PI * clamp((u - 0.5) / 0.12)) * (u < 0.62 ? 1 : 0);
  const over = back ? smooth((u - 0.5) / 0.25) : 0;
  const roll = (PI / 2) * 0.95 * fall + (PI / 2) * 1.05 * over;
  const halfW = p.spine.width;
  // on its side the spine rests at about the body's half width above the ground; on its back, on the ground
  const lieY = lerp(halfW * 1.05, 0.03, over) - spineY;
  // (the last breath: the flank lifts once after the body has come to rest)
  const breath = back ? 0 : env(u, 0.8, 0.05, 0.1, 0.95);
  st.body.y = lerp(-0.25 * (info.hipH + info.shH) / 2 * buckle, lieY, smooth(fall)) + 0.012 * Lb * breath;
  st.body.x = -0.5 * p.spine.depth * smooth(fall) * (1 - over) * m;
  st.body.z = (back ? 0.05 : v ? 0.08 : 0.22) * Lb * smooth(u / 0.6);
  st.body.roll = roll * m;
  // (which end goes first: the chest dips forward, or the hips drop back)
  st.body.pitch = (back ? 0.08 : v ? -0.2 : 0.18) * buckle * (1 - fall); st.hipPitch = v ? 0.15 * buckle * (1 - fall) : 0;
  st.belly = -0.015 * Lb * breath;
  st.spine.flex = (back ? -0.05 : 0.2) * smooth(fall); st.spine.bend = -0.1 * fall * m;
  // the head: hangs as the legs go, then lies on the ground, stretched out
  const headDown = keys(u, [[0, 0], [0.2, 0.4], [0.55, 0.6], [0.68, 1.05], [0.75, 0.97], [1, 1]]);
  st.neck.pitch = (v ? -0.25 * buckle : 0.5 * headDown) * (1 - fall) - 0.1 * fall; st.head.pitch = 0.2 * headDown; st.neck.yaw = -0.35 * fall * (1 - over) * m; st.head.roll = 0.3 * fall * m;
  st.head.level = 0;
  st.jaw = 0.35 * keys(u, [[0, 0], [0.3, 0.6], [0.7, 0.3], [1, 0.25]]) + 0.15 * breath;
  st.ears.L = [0.7, 0.3]; st.ears.R = [0.7, -0.3];
  st.tailBase = { pitch: 0.3 * fall, yaw: 0.2 * fall * m };
  st.quill = -0.3 * fall; st.blink = smooth((u - 0.6) / 0.3);
  // legs: planted while buckling, then limp, half bent, hanging from the girdles (a toad's splay out); a boar's kick
  // (the legs go limp as the body drops, so they slide out from under it instead of folding up beneath it)
  const limp = smooth((u - 0.18) / 0.3), kick = style === 'kick' ? env(u, 0.7, 0.04, 0.12, 0.88) : 0;
  for (const leg of LEGS) {
    const fore = leg[1] === 'F', j = J[(fore ? 'F' : 'H') + leg[0]], ls = st.legs[leg], sg = SIDE[leg[0]], up = sg * m > 0;
    const top = j[0], tip = j[4];
    // the twitch: the upper hind leg kicks feebly once after the last breath
    const tw = !back && !fore && up ? env(u, 0.88, 0.03, 0.06, 0.97) : 0;
    const rel = back ? [tip[0] + sg * 0.15 * Lb, lerp(tip[1], top[1], 0.45), tip[2] + (fore ? 0.05 : -0.15) * Lb]
      // on its side (the ground is the girdle's -x, or +x for the second variant): the lower legs stretch out along
      // the ground, the upper ones lie across them, a little more bent and further forward or back, never standing
      // up in the air
      : [up ? -0.01 * Lb * m : tip[0] - 0.04 * Lb * m, lerp(tip[1], top[1], (up ? 0.45 : 0.35) * (fore ? 0.3 : 1) - 0.25 * kick), tip[2] + (fore ? 0.14 : -0.08 - 0.15 * kick - 0.06 * tw) * Lb * (up ? 1 : 0.55)];
    // while the legs give, the first pair to go slides out: the forepaws forward under a falling chest, the hind paws
    // forward under the hips as it sits back
    const go = !back && (v ? !fore : fore) ? 0.14 * Lb * buckle * (1 - limp) : 0;
    if (go) ls.tip = add(ls.tip, [0, 0, go]);
    // (the forelegs give at once and reach out in front as the chest comes down, rather than folding up under it,
    // which would close the shoulder past what it can)
    if (fore && !back) ls.tip = add(ls.tip, [0, 0, 0.45 * Lb * smooth(u / 0.45)]);
    const lp = fore && !back ? smooth((u - 0.05) / 0.25) : limp;
    ls.free = lp; ls.freeTip = rel; ls.contact = lp < 0.05 && !go; ls.meta = fore ? p.fore.dir[2] * D2R - 0.5 * lp : null; ls.toe = 0.4 * lp;
    if (!fore) ls.metaAdd = 0.45 * limp;
  }
  // [beasts6] the Bog Spitter's death throe (an earlier review: its death was weak): struck, it rears up gagging, head
  // thrown back, jaws wide, the throat ballooning and the bladder flaring as the last glob chokes it; it goes over onto
  // its back with a bounce, and there the legs kick at the air, slower and weaker, the throat sagging empty
  if (p.id === 'toad') {
    const gag = env(u, 0, 0.08, 0.14, 0.34), kickT = env(u, 0.62, 0.04, 0.12, 0.97), fade = 1 - smooth((u - 0.62) / 0.36);
    st.body.pitch -= 0.45 * gag; st.body.y += 0.06 * Lb * gag; st.neck.pitch -= 0.7 * gag; st.head.pitch -= 0.35 * gag;
    st.jaw = Math.max(st.jaw, 1.1 * gag); st.throat = 0.2 + 1.1 * gag * (0.85 + 0.15 * Math.sin(u * 90)); st.bladder = 0.15 * gag;
    st.body.y += 0.03 * Lb * Math.max(0, Math.sin(PI * clamp((u - 0.68) / 0.1)));
    for (const leg of LEGS) {
      const ls = st.legs[leg], fore = leg[1] === 'F', ph = u * (fore ? 26 : 21) + (leg[0] === 'L' ? 0 : 1.7) + (fore ? 0.9 : 0);
      if (ls.freeTip) ls.freeTip = add(ls.freeTip, [0, 0.12 * Lb * kickT * fade * Math.max(0, Math.sin(ph)), (fore ? 0.05 : -0.08) * Lb * kickT * fade * Math.sin(ph)]);
    }
  }
  return st;
}

// The Behemoth's death, which falls like a building: a shudder and the head sags; the front left leg buckles at the
// knee and the shell tips toward it; then the other knees go and the mass comes down accelerating onto its chest
// (FALL_HIT of the clip: the effects' thud), the legs splaying out from under it; it does not stop there but rolls on
// over onto its left side, its legs lifting off the ground on the far side, rocks once and lies; the head and neck
// come down last with a thud of their own; one last breath, stillness. (Before, it settled on its plastron rolled
// 10 degrees and stood nearly upright for its first three seconds.)
export const FALL_HIT = 0.42;
function fallState(p, u, o, st) {
  const r = rig(p), info = r.info, J = r.J, Lb = info.L;
  const drop = info.hipH - p.spine.depth * 0.38;
  const lean = keys(u, [[0, 0], [0.06, 0], [0.2, 1], [0.26, 1.08], [1, 1]]);
  // the fall: ease-in (like a toppling wall), from 0.24 to the impact at FALL_HIT, a bounce, then the roll
  const f0 = 0.24, fall = u < f0 ? 0 : u < FALL_HIT ? Math.pow((u - f0) / (FALL_HIT - f0), 2) : 1 - 0.05 * Math.sin(PI * clamp((u - FALL_HIT) / 0.08));
  const roll = smooth((u - FALL_HIT - 0.04) / 0.26), rock = 0.04 * Math.sin(PI * clamp((u - FALL_HIT - 0.3) / 0.1));
  const shud = 0.015 * Lb * Math.sin(TAU * 7 * u) * env(u, 0.02, 0.03, 0.06, 0.12);
  // (rolled onto its side the body's centre stands a little higher than on its chest: its flank is wider than its keel is deep)
  st.body.y = -0.12 * drop * lean - (drop - 0.12 * drop) * clamp(fall, 0, 1.2) + 0.12 * drop * roll + shud;
  st.body.roll = 0.09 * lean * (1 - fall) + 0.17 * fall + 0.8 * roll + rock; st.body.pitch = 0.08 * lean * (1 - fall) + 0.04 * fall - 0.03 * roll;
  // the legs: the front left knee gives first (its foot slides out), the others as the mass falls; they splay out
  // from under the shell, limp, and lie beside it; once it rolls the far legs swing up off the ground
  for (const leg of LEGS) {
    const fore = leg[1] === 'F', ls = st.legs[leg], sg = SIDE[leg[0]], j = J[(fore ? 'F' : 'H') + leg[0]], L = fore ? info.legF : info.legH;
    const give = leg === 'LF' ? smooth((u - 0.06) / 0.18) : smooth((u - 0.22) / 0.16);
    const rel = [j[4][0] + sg * 0.3 * L, lerp(j[4][1], j[0][1], 0.45 + 0.2 * roll), j[4][2] + (fore ? 0.18 : -0.15) * L];
    ls.free = give; ls.freeTip = rel; ls.contact = give < 0.05; ls.meta = fore ? p.fore.dir[2] * D2R - 0.3 * give : null; ls.toe = 0.2 * give;
    if (!fore) ls.metaAdd = 0.3 * give;
  }
  const headDown = keys(u, [[0, 0], [0.06, 0.3], [0.24, 0.45], [FALL_HIT, 0.55], [0.56, 1.05], [0.62, 0.97], [1, 1]]);
  st.neck.pitch = 0.6 * headDown; st.head.pitch = 0.25 * headDown; st.neck.yaw = 0.25 * smooth((u - 0.5) / 0.3); st.head.level = 0;
  const breath = env(u, 0.88, 0.04, 0.07, 0.98);
  st.body.y += 0.01 * Lb * breath; st.jaw = 0.3 * smooth((u - 0.7) / 0.15) + 0.2 * breath; st.blink = smooth((u - 0.85) / 0.1);
  st.tailBase = { pitch: 0.5 * fall, yaw: 0.2 * fall };
  return st;
}

function stateOf(p, clip, phase, o, noSecondary) {
  const c = CLIPS[clip]; if (!c) throw new Error('unknown clip ' + clip);
  // the attacks are authored from the ready pose (blow at HIT_AT seconds) but played, like every rig library's
  // looping attack, with the blow at phase 0 (view3d/anim/README.md, "The moment of the blow")
  if (HIT_AT[clip] !== undefined && !FROM_START.has(clip)) phase = (phase + HIT_AT[clip] / clipInfo(clip, p).dur) % 1;
  let st;
  if (c.kind === 'gait') { if (!p.gaits[clip]) throw new Error(p.id + ' has no ' + clip); st = gaitState(p, clip, phase, o, null, true); }
  // turning on the spot: walking footfalls with the paws stepping round the body's centre (the engine turns the
  // root by clipInfo().turn radians per cycle, positive to the left). The head leads: the neck and head are turned
  // well into the turn and the eyes look further, the shoulders follow (the spine bends into it), the hips come
  // round last; the head swings on a little ahead of each fore step, so the turn reads as led by the nose
  else if (c.kind === 'turn') {
    st = gaitState(p, 'turnInPlace', phase, o, null, true);
    const g = gaitOf(p, 'turnInPlace'), lead = 0.5 + 0.5 * Math.sin(TAU * 2 * (phase - g.feet.LF[0]) + 0.9);
    st.neck.yaw += 0.42 + 0.1 * lead; st.head.yaw += 0.3 + 0.08 * lead; st.head.level = Math.max(st.head.level, 0.6);
    if (!p.sprawl && !p.shell) { st.spine.bend += 0.14; st.body.yaw = (st.body.yaw || 0) + 0.06; }
    st.ears.L = [st.ears.L[0] - 0.15, st.ears.L[1] + 0.25]; st.ears.R = [st.ears.R[0] - 0.15, st.ears.R[1] - 0.1];
  }
  else if (clip === 'idle') st = idleState(p, phase, o);
  else if (clip === 'rest' || clip === 'sleep') st = lieState(p, phase, o, clip === 'sleep');
  else if (clip === 'sit' || clip === 'sitDown') st = sitState(p, phase, o, clip === 'sitDown');
  else if (clip === 'lieDown' || clip === 'getUp') st = lieDownState(p, clamp(phase), o, clip === 'getUp');
  else if (clip === 'hit') st = hitState(p, clamp(phase), o);
  else if (clip === 'death') st = deathState(p, clamp(phase), o);
  else if (clip === 'skid') st = skidState(p, clamp(phase), o);
  else if (clip === 'halt') st = haltState(p, clamp(phase), o);
  else if (clip === 'haltStomp') st = haltStompState(p, clamp(phase), o);
  else if (c.lunge) st = lungeState(p, clip, frac(phase), o);
  else st = attackState(p, clip, c.loop ? frac(phase) : clamp(phase), o);
  if (o && o.look && c.kind !== 'gait') { st.neck.yaw += o.look * 0.45; st.head.yaw += o.look * 0.55; }
  if (!noSecondary) secondary(p, clip, phase, st, o);
  return st;
}

export function solve(clip, phase, p, o = {}) {
  const st = stateOf(p, clip, phase, o, false), res = solveState(p, st), world = {};
  for (const k of Object.keys(res.P)) world[k] = { p: res.P[k], q: res.W[k] };
  const feet = {};
  for (const leg of LEGS) feet[leg] = { contact: !!st.legs[leg].contact, tip: res.feet[leg].tip, want: res.feet[leg].want, reach: res.feet[leg].reach, joints: res.feet[leg].joints };
  return { local: res.local, world, feet };
}
export function pose(clip, phase, p, o = {}) { return solve(clip, phase, p, o).local; }

// Anatomical joint ranges (interior angle between the segments, degrees) of a dog, from goniometry of Labrador
// Retrievers (Jaegger, Marcellin-Little & Levine 2002): flexion .. extension. Carpus extension past 180 is the
// normal dorsal "hyperextension" of the wrist. Used by dev/anim_quadruped.js to check every clip.
export const LIMITS = { shoulder: [57, 165], elbow: [36, 165], carpus: [32, 196], hip: [50, 162], stifle: [42, 162], tarsus: [39, 164] };
// columnar (graviportal) legs, an elephant's or a giant tortoise's, stand and walk with the elbow and knee nearly
// straight (an elephant's stifle opens to about 175 degrees in stance, Hutchinson et al. 2006): the dog's
// extension limits do not hold for them
export const LIMITS_PILLAR = Object.assign({}, LIMITS, { elbow: [36, 178], stifle: [42, 178], tarsus: [39, 172] });
// the interior angles of a solved leg (for the checks): [shoulder or hip, elbow or stifle, carpus or tarsus]
export function jointAngles(res, p, leg) {
  const f = res.feet[leg], j = f.joints, fore = leg[1] === 'F', s = leg[0];
  const ang = (a, b, c) => { const u = norm(sub(a, b)), v = norm(sub(c, b)); return Math.acos(clamp(dot(u, v), -1, 1)) / D2R; };
  // the wrist is measured signed in the body's side plane: 180 straight, above 180 bent forward (the normal
  // dorsal "hyperextension" of a standing dog's carpus), below it folded back
  const fw = qRot(res.world[fore ? 'chest' : 'pelvis'].q, Z), up = qRot(res.world[fore ? 'chest' : 'pelvis'].q, Y);
  const pitchOf = (v) => Math.atan2(dot(v, fw), -dot(v, up));
  let top;
  if (fore) top = ang(res.world['scap' + s].p, j[0], j[1]);
  // the hip: between the pelvis's long axis (forward and up about 25 degrees, toward the ilium) and the thigh
  else { const pw = res.world.pelvis.q, il = qRot(pw, [0, 0.42, 0.906]); top = ang(add(j[0], il), j[0], j[1]); }
  const mid = ang(j[0], j[1], j[2]);
  let low;
  // (measured about the elbow's own hinge axis, the plane the wrist bends in, so a leg brought in under the body at
  // the gallop does not read as a bent wrist)
  if (fore) {
    const a = sub(j[2], j[1]), b = sub(j[3], j[2]);
    let hn = cross(sub(j[1], j[0]), a); if (len(hn) < 1e-6) hn = qRot(res.world.chest.q, X); hn = norm(hn);
    // the wrist bending forward (the way the elbow does not fold) reads above 180, folding back below it
    const sgn = dot(cross(a, b), hn), d = Math.atan2(sgn, dot(a, b)) / D2R;
    low = 180 + d;
  }
  else low = ang(j[1], j[2], j[3]);
  return [top, mid, low];
}
export const _internal = { rig, gaitOf, footPlan, stateOf, solveState, qRot, qMul, qConj, LEGS };
