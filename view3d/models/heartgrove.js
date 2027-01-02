// The Heart Grove: the Verdant Court's seat. A great tree on flaring buttress roots, its bole twisted from fused
// stems, with the Wardens' hall grown into it: a pointed hollow for a great door (the owner's painted leaves swung
// open on a warm-lit hall), a gallery of living wood round the trunk on root brackets, two leaf-thatched chambers in
// the roots, a stair winding up to a platform in the fork, and above it a layered crown of separate leaf masses with
// the owner's blossom in clusters, two great banners hung from the lower limbs and smaller ones round the gallery.
// Old oak bark (the court's bark map coloured per vertex, deep furrows, heavy buttresses). Light is sparing and warm:
// the hall through the door, a row of the hall's windows over the gallery (two shuttered), the gallery's lanterns, a
// faint glow in the heart's hollow at night; frayed ground under it all. The owner's colour is on the blossom, the
// banners, the awnings and the chambers' eave bands (about a sixth of what the game camera sees).
//
// Ported from the look demo to the rig contract (MODELS.md). Nearly all of it is still wood and stone on the root
// bone; what moves has a bone of its own: the two door leaves (they swing a little wider while the grove works), the
// heart-light and each banner (a soft part, skinned between the root at its rod and a
// swinging bone, so it sways and bends). Construction is a clip of its own (build: the Court's cocoon, and the tree
// growing in it root, trunk, boughs, hall and leaves in turn, each on a bone of its own). The demo's painted canvases (banner, awning, the hall through the door, the
// blossom) are detail layers of this model's own, with a team channel where the owner's colour goes. The crown's
// leaves and blossom are see-through cards (the second draw call); halos are light data for the FX layer. The whole thing is squeezed into its 4 x 4 tile footprint (less a
// margin): roots, forecourt and the crown's masses all stay within FOOT of the centre.
import { layer } from '../kit.js';
import * as C from '../parts/court.js';
import { paintCrest } from '../parts/crest.js';

export const meta = {
  id: 'heartgrove', name: 'Heart Grove', kind: 'building', faction: 'court', class: 'building-large', size: 4,
  radius: 1.85, height: 4.9,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    work: { dur: 3, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  // n-wing: the item in hand's progress (0..1, actors' 'queue' channel) opens the bud on the crown
  channels: ['queue'],
  drivers: [0, 1, 2, 3, 4, 5].map((i) => { const a = (i + 0.5) / 6 * Math.PI * 2; return { bone: 'petal' + i, channel: 'queue', axis: [Math.cos(a), 0, -Math.sin(a)], rate: 1.05 }; }),
};
// where the bud sits: on the top of the crown (the highest mass, MASS[0]), seen from every side and from above
const BUD = [-0.2, 4.84, -0.3];

const TAU = Math.PI * 2;
const FOOT = 1.83;                        // half the footprint the model may fill (size / 2 less a margin)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const cf = (v, m = FOOT) => clamp(v, -m, m);

// ---------------------------------------------------------------- the trunk's shape (shared by build and pose)
// The bole's axis wanders a little; its radius at height y and angle a (0 = the front, +z; pi/2 = +x) is a smooth
// profile plus twisting flutes (the stems it grew from), buttress fins down to the ground, knots and hollows, and the
// pointed hollow of the great door cut into its front.
const axis = (y) => [0.05 * Math.sin(y * 1.3), -0.28 + 0.05 * Math.sin(y * 0.9 + 1)];
const PROF = [[-0.1, 1.08], [0, 1.06], [0.25, 0.92], [0.6, 0.8], [1.0, 0.74], [1.6, 0.69], [2.1, 0.68], [2.5, 0.74], [2.75, 0.66], [2.9, 0.42], [2.98, 0.02]];
const prof = (y) => {
  if (y <= PROF[0][0]) return PROF[0][1];
  for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][0]) { const [y0, r0] = PROF[i - 1], [y1, r1] = PROF[i], k = (y - y0) / (y1 - y0); return lerp(r0, r1, (1 - Math.cos(k * Math.PI)) / 2); }
  return 0.02;
};
const wrap = (d) => ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
const BUT = [[0.8, 0.5, 1.05], [-0.82, 0.52, 1.1], [1.4, 0.66, 1.35], [-1.45, 0.62, 1.25], [2.05, 0.6, 1.2], [-2.1, 0.66, 1.3], [2.7, 0.52, 1.05], [-2.75, 0.55, 1.1]];
const KNOT = [[1.05, 1.0, 0.08, 0.12], [-1.0, 2.05, 0.07, 0.1], [2.4, 1.6, 0.09, 0.14], [-2.3, 0.85, 0.08, 0.12], [0.85, 2.25, 0.07, 0.1], [3.1, 2.0, 0.08, 0.12], [-1.7, 1.55, 0.06, 0.09], [-1.55, 2.3, -0.16, 0.08], [2.75, 1.15, -0.14, 0.07]];
const DOOR = { w: 0.32, sh: 0.62, top: 1.12, plane: 0.5 };
const archY = (s) => DOOR.sh + (DOOR.top - DOOR.sh) * Math.pow(Math.max(0, 1 - Math.abs(s) / DOOR.w), 0.55);
const HOLLOW = { a: 0, y: 2.0, rx: 0.15, ry: 0.21 };
function trunkR(a, y, o = {}) {
  const rb = prof(y), tw = a + y * 0.5, top = 1 - smooth((y - 2.6) / 0.4);
  let r = rb;
  r += (0.075 * Math.pow(0.5 + 0.5 * Math.cos(6 * tw + 0.7), 3) + 0.035 * Math.pow(0.5 + 0.5 * Math.cos(11 * tw + 2), 4) + 0.02 * Math.pow(0.5 + 0.5 * Math.cos(19 * tw + 4 + Math.sin(y * 7) * 0.6), 2) - 0.03) * top;
  for (const [b, amp, h] of BUT) {
    if (y > h) continue;
    const s = wrap(a - b - y * 0.12) * rb, w = 0.09 + 0.1 * (y / h);
    r += amp * Math.pow(1 - y / h, 2.2) * Math.exp(-(s / w) * (s / w));
  }
  // deep furrows in the old bark, running up the bole and twisting a little with it (fading out near the door)
  r -= 0.022 * Math.pow(Math.abs(Math.sin(a * 23 + y * 0.9 + 0.6 * Math.sin(y * 3 + a * 5))), 0.35) * (o.noDoor ? 1 : 1 - smooth((0.45 - Math.abs(wrap(a))) / 0.1) * smooth((1.3 - y) / 0.1)) * top;
  for (const [b, ky, amp, w] of KNOT) { const s = wrap(a - b) * rb, d = (s * s + (y - ky) * (y - ky)) / (w * w); r += amp * Math.exp(-d); }
  if (!o.noDoor) {
    const s = wrap(a) * rb;
    const inDoor = smooth((DOOR.w - Math.abs(s)) / 0.03) * smooth((archY(s) - y) / 0.03);
    // (the back of the hollow is flat, so the lit hall behind the door can be one panel)
    if (inDoor > 0) r = lerp(r, DOOR.plane / Math.max(0.3, Math.cos(a)), inDoor);
    // the hollow of the heart-light, with a swollen lip round it
    const hs = s / HOLLOW.rx, hy = (y - HOLLOW.y) / HOLLOW.ry, hd = Math.sqrt(hs * hs + hy * hy);
    r += 0.05 * Math.exp(-((hd - 1.1) * (hd - 1.1)) * 12) - 0.2 * smooth((1 - hd) / 0.12);
  }
  return r;
}
const onT = (a, y, d = 0, o) => { const r = trunkR(a, y, o) + d, [x, z] = axis(y); return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
const ND = { noDoor: true };
const rD = prof(0.5), aW = DOOR.w / rD;
// the door leaves' hinges and how far they stand open at rest
const doorRest = (sd) => { const h = onT(sd * aW * 1.02, 0, 0, ND); return { pos: [h[0], 0, h[2]], yaw: sd * (0.6 + aW) }; };
const HEART = onT(0, HOLLOW.y, -0.09, ND);
// the gallery round the trunk and the high deck in the fork
const GY = 1.3, gA0 = -1.95, gA1 = 1.95, gAx = axis(GY), GW = 0.42;
const garc = (a, r, y) => [gAx[0] + Math.sin(a) * r, y, gAx[1] + Math.cos(a) * r];
const PY = 2.45, pAx = axis(PY), pA0 = 1.25, pA1 = TAU - 1.25;
const parc = (a, r, y) => [pAx[0] + Math.sin(a) * r, y, pAx[1] + Math.cos(a) * r];
// the banners: top centre of the rod, yaw, width, length, sway phase and amplitude
const BAN = [];
for (const a of [-1.3, -0.68, 0.68, 1.3]) { const p = garc(a, 0.68 + GW + 0.04, GY - 0.02); BAN.push({ p, yaw: a, w: 0.22, l: 0.75, ph: a * 2, amp: 0.1 }); }
for (const sd of [-1, 1]) BAN.push({ p: [sd * 0.64, 1.1, 1.2], yaw: 0, w: 0.2, l: 0.66, ph: sd, amp: 0.13 });
BAN.push({ p: [-1.2, 2.62, 0.72], yaw: 0.25, w: 0.36, l: 1.3, ph: 2, amp: 0.12 }, { p: [1.24, 2.7, 0.8], yaw: -0.25, w: 0.36, l: 1.25, ph: 3, amp: 0.12 });
for (const a of [1.5, -1.5]) { const p = parc(a, 1.1, PY + 0.2); BAN.push({ p, yaw: a, w: 0.16, l: 0.55, ph: a * 3, amp: 0.12 }); }

// the crown's masses of leaves: centre, radii, boughs (module level: the growth has a bone for each)
const MASS = [
  { c: [0.0, 3.95, -0.85], r: [1.2, 0.75, 0.75], nb: 7 },
  { c: [-0.2, 4.45, -0.3], r: [0.8, 0.5, 0.65], nb: 7 },
  { c: [-1.1, 3.5, -0.3], r: [0.7, 0.58, 0.75], nb: 6 },
  { c: [-1.3, 2.85, 0.5], r: [0.45, 0.38, 0.5], nb: 4 },
  { c: [1.15, 3.6, -0.22], r: [0.7, 0.6, 0.75], nb: 6 },
  { c: [1.32, 2.95, 0.55], r: [0.45, 0.38, 0.5], nb: 4 },
  { c: [0.35, 3.68, 0.5], r: [0.75, 0.5, 0.55], nb: 5 },
];

// ---------------------------------------------------------------- the motion
// Idle (6 s): the banners sway. Work (3 s): the doors swing wider and back and the banners swell a little more. Every motion repeats a whole number of times per loop.
// The banners are heavy cloth (the owner found them "wobbling too fast", 26 Dec: they swung at 0.7 and 1.3 Hz idle and
// 2 and 4 Hz at work): one slow swell a loop from the rod (0.17 Hz idle, 0.33 at work) with a little of its octave, the
// lower half (its own bone) lagging it and carrying the only quick motion, a small ripple of 3 to 5 a loop and a slight
// twist; each banner's phase and ripple count its own, so neighbours are never in step.
// Build (phase = construction progress): the shared cocoon rises over the plot and opens (growthPose); within it the
// roots spread out over the footprint, the trunk rises out of the ground, slender at first and thickening as it
// climbs, the boughs unfold from the fork and the crown leafs out as they open, mass after mass, the lowest first; last
// the Court dresses the grown tree: the hall's woodwork, chambers, lanterns and banners, then the hanging vines.
// (each growing part grows about its own point: c the point, s the scale, given per axis)
function gScale(b, c, s) { b.scale.set(...s); b.position.set(c[0] * (1 - s[0]), c[1] * (1 - s[1]), c[2] * (1 - s[2])); }
const FORK = [axis(2.75)[0], 2.75, axis(2.75)[1]], BASE = [axis(0)[0], 0, axis(0)[1]];
function growPose(P, phase) {
  const B = P.B, d = P.data, tiny = 0.001, k = C.growthTime(phase), s = (a, b) => smooth((k - a) / (b - a));
  C.growthPose(P, d.growth, phase);
  if (B.bud) B.bud.scale.setScalar(tiny);           // (the working bud: never while it grows)
  // roots crawl outward from the trunk's foot, flat at first
  const r = s(0.45, 0.62); gScale(B.gRoots, BASE, [Math.max(tiny, 0.25 + 0.75 * r), Math.max(tiny, r), Math.max(tiny, 0.25 + 0.75 * r)]);
  const yd = s(0.5, 0.66); gScale(B.gYard, BASE, [Math.max(tiny, 0.6 + 0.4 * yd), Math.max(tiny, yd), Math.max(tiny, 0.6 + 0.4 * yd)]);
  // the trunk: up first, then out
  const up = s(0.48, 0.72), thick = s(0.5, 0.8);
  gScale(B.gTrunk, BASE, [Math.max(tiny, 0.35 + 0.65 * thick), Math.max(tiny, up), Math.max(tiny, 0.35 + 0.65 * thick)]);
  // the boughs unfold from the fork once the trunk has nearly its height: drawn in at first, then spreading out
  // (in the trunk's frame; nothing of them shows before, so no bare twigs stick out of a half-grown trunk)
  const ub = s(0.7, 0.86), sp = ub < 0.02 ? tiny : ub;
  gScale(B.gLimbs, FORK, [Math.max(tiny, Math.pow(sp, 1.2)), Math.max(tiny, sp), Math.max(tiny, Math.pow(sp, 1.2))]);
  // the crown leafs out as the boughs open, mass by mass from the lowest
  const order = MASS.map((m, i) => i).sort((a, b) => MASS[a].c[1] - MASS[b].c[1]);
  order.forEach((i, n) => { const l = s(0.73 + n * 0.02, 0.83 + n * 0.02), m = MASS[i]; gScale(B['gLeaf' + i], m.c, [Math.max(tiny, l), Math.max(tiny, l), Math.max(tiny, l)]); });
  // and last the Court dresses the grown tree: the hall's woodwork, chambers, lanterns and banners, then the vines
  const hl = s(0.86, 0.97); gScale(B.gHall, [0, 1.2, -0.28], [Math.max(tiny, hl), Math.max(tiny, hl), Math.max(tiny, hl)]);
  const vn = s(0.93, 1.0); gScale(B.gVines, FORK, [Math.max(tiny, vn), Math.max(tiny, vn), Math.max(tiny, vn)]);
  // the doors stand shut while it grows, and are hung once the trunk has its girth, with the hall's woodwork (on the
  // trunk's bone they rose with it from the ground, two full-size leaves standing in the slender young stem)
  const dr = s(0.84, 0.95);
  for (const [sd, sn] of [[-1, 'L'], [1, 'R']]) { B['door' + sn].rotation.set(0, doorRest(sd).yaw, 0); B['door' + sn].scale.setScalar(Math.max(tiny, dr)); }
  BAN.forEach((b, i) => B['ban' + i].rotation.set(0.06, b.yaw, 0, 'YXZ'));
}
export function pose(P, clip, phase) {
  if (clip === 'build') return growPose(P, phase);
  P.B[P.data.growth.cocoon].scale.setScalar(0.001); P.B[P.data.growth.roots].scale.setScalar(0.001);
  const B = P.B, work = clip === 'work', w = TAU * phase;
  // n-wing: the bud on the crown shows only while the grove works, breathing a little (its petals open by the drivers)
  if (B.bud) { if (!work) B.bud.scale.setScalar(0.001); else B.bud.scale.setScalar(1.6 * (1 + 0.05 * Math.sin(w * 2))); }   // (larger than the crown's blossoms, to read at the game camera)
  for (const [sd, s] of [[-1, 'L'], [1, 'R']]) {
    const r = doorRest(sd), open = work ? 0.28 * (0.5 - 0.5 * Math.cos(w)) : 0.02 * Math.sin(w * 2);
    B['door' + s].rotation.set(0, r.yaw + sd * open, 0); B['door' + s].scale.setScalar(1);
  }
  BAN.forEach((b, i) => {
    const amp = b.amp * (work ? 1.2 : 1), r = work ? 3 + (i % 2) : 3 + (i % 3);
    const a = amp * (0.8 * Math.sin(w + b.ph) + 0.2 * Math.sin(w * 2 + b.ph * 1.7)) + 0.06;
    B['ban' + i].rotation.set(a, b.yaw, 0, 'YXZ');
    B['banT' + i].rotation.set(0.45 * amp * Math.sin(w + b.ph - 0.9) + 0.03 * Math.sin(w * r + b.ph * 2.3), 0, 0.025 * Math.sin(w * (r - 1) + b.ph * 1.3));
  });
}

// ---------------------------------------------------------------- the painted layers (shared by every grove)
// Each painter draws in one of two modes: 'albedo' (colours; the owner's colour is painted white or grey) and 'team'
// (white exactly where the owner's colour goes). The canvases are 512 x 512 and the parts' UVs cover them 0..1.
const GOLD = '#e2bf5c', CREAM = '#f2e6c8';
function bannerPaint(c, S, mode) {
  const A = mode === 'albedo', team = (k = 1) => A ? `rgb(${255 * k | 0},${255 * k | 0},${255 * k | 0})` : '#fff', not = (col) => A ? col : '#000';
  const w = S, h = S;
  if (!A) { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); }       // (white outside the cloth, as for the blossom)
  c.save(); c.scale(w / 128, h / 512);
  const W = 128, H = 512;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(W / 2, H * 0.84); c.lineTo(0, H); c.closePath();
  c.fillStyle = team(); c.fill();
  c.save(); c.clip();
  c.strokeStyle = not(GOLD); c.lineWidth = 7; c.beginPath(); c.moveTo(9, 0); c.lineTo(9, H); c.moveTo(W - 9, 0); c.lineTo(W - 9, H); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(0, H - 6); c.lineTo(W / 2, H * 0.84 - 6); c.lineTo(W, H - 6); c.stroke();
  c.fillStyle = team(0.55); c.fillRect(0, 0, W, 34); c.fillStyle = not(GOLD); c.fillRect(0, 34, W, 5);
  // the Court's crest (crest.js, the interface's art) on a pale roundel: the cloth is painted in a 128 x 512 box and
  // hung about 0.29 as wide as long, so a box unit across is 1.16 units down on the cloth, and the crest is drawn that
  // much taller here to be round there
  const cx = W / 2, cy = 150, dW = 96, dH = dW * 4 * 0.29;
  c.beginPath(); c.ellipse(cx, cy, dW * 0.53, dH * 0.53, 0, 0, TAU); c.fillStyle = not('#e6dcc0'); c.fill();
  c.lineWidth = 2; c.strokeStyle = not('#4a3a22'); c.stroke();
  paintCrest(c, 'court', cx - dW / 2, cy - dH / 2, dW, dH, A ? {} : { mask: '#000' });
  c.fillStyle = not(CREAM);
  for (let i = 0; i < 4; i++) { const y = 240 + i * 46; c.beginPath(); c.moveTo(cx, y - 14); c.quadraticCurveTo(cx + 13, y, cx, y + 14); c.quadraticCurveTo(cx - 13, y, cx, y - 14); c.fill(); }
  c.restore(); c.restore();
}
function awningPaint(c, S, mode) {
  const A = mode === 'albedo';
  if (!A) { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); }       // (white outside the cloth, as for the blossom)
  const w = S, h = S;
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? (A ? '#eadcb8' : '#000') : '#fff'; c.fillRect(i * w / 8, 0, w / 8 + 0.5, h * 0.8); }
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? (A ? '#eadcb8' : '#000') : '#fff'; c.beginPath(); c.ellipse((i + 0.5) * w / 8, h * 0.8, w / 16, w / 16 * 0.5 * h / w * 2, 0, 0, Math.PI); c.fill(); }
  c.fillStyle = A ? GOLD : '#000'; c.fillRect(0, h * 0.74, w, 10);
}
// the hall seen through the great door: lamplight on a stair winding up inside the trunk, a rug on the floor
function hallPaint(c, S) {
  const w = S, h = S;
  const g = c.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.55, h * 0.6);
  g.addColorStop(0, '#ffe2a0'); g.addColorStop(0.35, '#e09040'); g.addColorStop(0.75, '#5a2a10'); g.addColorStop(1, '#1e0c04');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    const y = h * 0.86 - i * h * 0.085, x = w * (0.5 + 0.32 * Math.sin(i * 0.7 - 0.6)), sw = w * 0.26;
    c.fillStyle = 'rgba(40,18,6,0.85)'; c.beginPath(); c.ellipse(x, y, sw / 2, 10, Math.sin(i * 0.7) * 0.25, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,214,150,0.6)'; c.fillRect(x - sw * 0.4, y - 10, sw * 0.8, 4);
    c.fillStyle = 'rgba(40,18,6,0.7)'; c.fillRect(x - 3 + sw * 0.4 * Math.sign(Math.cos(i)), y, 6, h * 0.08);
  }
  c.strokeStyle = 'rgba(30,14,4,0.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.3, 0); c.lineTo(w * 0.3, h * 0.27); c.stroke();
  const lg = c.createRadialGradient(w * 0.3, h * 0.3, 1, w * 0.3, h * 0.3, 60); lg.addColorStop(0, '#fffbe8'); lg.addColorStop(0.3, 'rgba(255,220,140,0.9)'); lg.addColorStop(1, 'rgba(255,180,90,0)');
  c.fillStyle = lg; c.fillRect(w * 0.3 - 70, h * 0.3 - 70, 140, 140);
  c.fillStyle = '#8a3020'; c.beginPath(); c.moveTo(w * 0.2, h); c.lineTo(w * 0.32, h * 0.9); c.lineTo(w * 0.68, h * 0.9); c.lineTo(w * 0.8, h); c.fill();
  c.strokeStyle = GOLD; c.lineWidth = 5; c.beginPath(); c.moveTo(w * 0.27, h * 0.97); c.lineTo(w * 0.35, h * 0.92); c.lineTo(w * 0.65, h * 0.92); c.lineTo(w * 0.73, h * 0.97); c.stroke();
}
// a spray of five-petalled flowers on see-through ground; the petals take the owner's colour
function blossomPaint(c, S, mode) {
  const A = mode === 'albedo', R = rngOf(3), k = S / 256;
  // (the mask is white round the flowers too: the see-through ground is cut away anyway, and black there would
  // bleed into the petals' edges in the smaller mip levels and fade them to pink)
  if (!A) { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); }
  for (let i = 0; i < 70; i++) {
    const x = (26 + R() * 204) * k, y = (26 + R() * 204) * k, r = (13 + R() * 11) * k, a0 = R() * TAU;
    if (Math.hypot(x - 128 * k, y - 128 * k) > 104 * k - r) continue;
    for (let j = 0; j < 5; j++) { const a = a0 + j / 5 * TAU; c.fillStyle = A ? (j % 2 ? '#f0f0f0' : '#ffffff') : '#fff'; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, TAU); c.fill(); }
    c.fillStyle = A ? '#e8d070' : '#000'; c.beginPath(); c.arc(x, y, r * 0.22, 0, TAU); c.fill();
  }
  if (A) {   // see-through pixels take the petal colour, so the filtered edges show no dark fringe
    const im = c.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) { d[i] = d[i + 1] = d[i + 2] = 235; }
    c.putImageData(im, 0, 0);
  }
}
// The layers are registered when this file loads, not in build(): rig.js uploads the texture arrays before it runs
// build(), so a layer first made there would be missing from them on the first bake (its index would read another
// layer's pixels).
const banL = layer('heartgrove.banner', { albedo: (c, S) => bannerPaint(c, S, 'albedo'), team: (c, S) => bannerPaint(c, S, 'team'), alpha: true });
const awnL = layer('heartgrove.awning', { albedo: (c, S) => awningPaint(c, S, 'albedo'), team: (c, S) => awningPaint(c, S, 'team'), alpha: true });
const hallL = layer('heartgrove.hall', { albedo: (c, S) => hallPaint(c, S) });
const bloomL = layer('heartgrove.blossom', { albedo: (c, S) => blossomPaint(c, S, 'albedo'), team: (c, S) => blossomPaint(c, S, 'team'), alpha: true });
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function build(K, { lod }) {
  const T = K.THREE, M = K.M, L0 = lod === 0, L1 = lod <= 1, L2 = lod === 2;
  // LOD 2 (see MODELS.md, "LOD 2"): LOD 1's outline and colour blocking. The galleries' hand rails (thinner than a
  // pixel there, and without their posts) go; their triangles buy the stone rings round the chambers' feet, which
  // are what shows below the eaves from above, the round spring and the stepping stones as flat stones.
  const pick = (a, b, c) => [a, b, c][lod];
  const R = K.rng(7);

  // ---------------------------------------------------------------- materials

  // old oak bark the Shrine's way: the court's bark map, coloured per vertex (grey ridges, dark furrows, moss low down)
  const CM = C.mats(K), oakC = C.barkColor(K, { species: 'oak', moss: 0.4, seed: 7 });
  const barkM = CM.bark('oak', [1, 1]), rootM = CM.bark('oak', [1, 1]);
  const paintBark = (g) => { C.paintVC(K, g, oakC); return g; };
  const woodM = M.wood({ color: 0x8a6440 });
  const twigM = M.bark({ color: 0x6e5034, bump: 2 });
  const stoneM = M.stone({ color: 0xa09684 });
  const mossM = M.moss();
  const thatchM = M.slate({ color: 0x9aa84a });
  const goldM = M.brass({ color: 0xd8b050 });
  const darkM = M.soot({ color: 0x1a0e08 });
  const fungM = M.bone({ color: 0xa87a4c });
  const vineM = M.leaf({ color: 0x55703a });
  const ironM = M.darkIron();
  const panelM = M.custom({ name: 'panel', color: 0x7a5a3e, layer: 'plank', rough: 0.65, metal: 0.05, bump: 1.5 });
  const shingleM = M.leaf({ color: 0xffffff, rough: 0.85, side: 'double', bump: 2, layer: 'mottle' });
  const doorM = M.custom({ name: 'door', color: 0x9a7452, layer: 'plank', rough: 0.7, metal: 0.05, bump: 2 }), bandM = M.custom({ name: 'band', color: 0xffffff, emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 0.85, layer: 'plank', rough: 0.8, bump: 1 });
  const hallM = M.lamp(0xffc070, 0.25, 1.5);                 // the chambers' lit doors
  const winM = M.lamp(0xffcf7a, 0.1, 1.6), shutM = M.wood({ color: 0x6a4c30 });
  const runeM = M.custom({ name: 'rune', color: 0x3a3428, rough: 0.9, emissive: 0xffc070, glow: 0, night: 0.15 });   // runes cut into the stones, a trace of warm light in them at night
  const capM = M.custom({ name: 'toadcap', color: 0xa86a40, rough: 0.7 });   // the toadstools' natural caps
  const doorHallM = M.custom({ name: 'hall', color: 0x000000, rough: 0.9, layer: hallL, emissive: 0xffffff, glow: 0.9, night: 2.4, flicker: 0.08, grime: 0, ao: 0 });
  // (the demo's pods glowed in a tint of the owner's colour; the kit's glow has one fixed colour, so the pods are
  // painted in the owner's colour and glow a soft warm white over it)
  const podM = M.custom({ name: 'pod', color: 0xffffff, team: 0.75, rough: 0.45, emissive: 0xffffff, teamGlow: true, glow: 0.1, night: 0.45, grime: 0, ao: 0.4 });   // glows in the owner's hue
  const heartM = M.glow(0xffc070, 0.05, { night: 0.9, color: 0x3a2412, rough: 0.5 });
  const waterM = M.custom({ name: 'water', color: 0x16221e, rough: 0.06, metal: 0.2, grime: 0, ao: 0.5 });
  const clothM = M.custom({ name: 'banner', color: 0xffffff, emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 1, layer: banL, rough: 0.9, alpha: 'cutout', side: 'double', grime: 0.3 });
  const awnM = M.custom({ name: 'awning', color: 0xffffff, emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 1, layer: awnL, rough: 0.9, alpha: 'cutout', side: 'double', grime: 0.3 });
  const leafM = M.leaves({ color: 0xffffff }), creamM = M.custom({ name: 'blossomCream', color: 0xc8a878, team: 0, layer: bloomL, rough: 0.6, alpha: 'cutout', side: 'double', grime: 0, ao: 0.5 });
  const bloomM = M.custom({ name: 'blossom', color: 0xffffff, team: 1, layer: bloomL, rough: 0.6, alpha: 'cutout', side: 'double', grime: 0, ao: 0.5 });
  const flowerM = M.custom({ name: 'flower', color: 0xffffff, rough: 0.7, grime: 0, ao: 0.5 });

  // ---------------------------------------------------------------- bones (doors, heart, banners); parts default to root
  // The growth (the build clip) has a bone for each thing that grows in its turn: the roots, the yard, the trunk (the
  // doors and the heart ride on it), the hall's woodwork and chambers (the banners ride on it), the boughs (on the
  // trunk) and each mass of leaves (on the boughs). They all rest at the model's origin, so parts are placed in model
  // space as before; the pose grows each about its own point (gScale).
  for (const b of ['gRoots', 'gYard', 'gTrunk', 'gHall']) K.bone(b);
  K.bone('gLimbs', { parent: 'gTrunk' }); K.bone('gVines', { parent: 'gLimbs' });
  MASS.forEach((m, i) => K.bone('gLeaf' + i, { parent: 'gLimbs' }));
  for (const [sd, s] of [[-1, 'L'], [1, 'R']]) { const r = doorRest(sd); K.bone('door' + s, { parent: 'gTrunk', pos: r.pos, rot: [0, r.yaw, 0] }); }
  K.bone('heart', { parent: 'gTrunk', pos: HEART });
  BAN.forEach((b, i) => { K.bone('ban' + i, { parent: 'gHall', pos: b.p, rot: [0, b.yaw, 0] }); K.bone('banT' + i, { parent: 'ban' + i, pos: [0, -0.5 * b.l, 0] }); });
  // n-wing: the bud the grove grows a new Sprig in, shown only while it works (pose): it swells out of the top of the
  // crown, glowing in the owner's hue, and its six petals open with the work in hand (the 'queue' channel's drivers)
  K.bone('bud', { parent: 'gLeaf0', pos: BUD });
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; K.bone('petal' + i, { parent: 'bud', pos: [Math.sin(a) * 0.12, 0.02, Math.cos(a) * 0.12], rot: [0, a, 0] }); }
  // the cocoon the Court grows every building under (court_craft.js); it opens round the rising trunk
  const growth = C.growthCocoon(K, { w: 3.3, d: 3.2, h: 1.55, roots: pick(12, 8, 0), seed: 41, lod: Math.min(2, lod + 1), pos: [0, 0, -0.15] }).growth;
  K.at('root');
  // (bark is coloured per vertex: every piece of the oak's wood is painted as it is added)
  const add = (geo, mat, o = {}) => K.mesh(mat === barkM || mat === rootM ? paintBark(geo) : geo, mat, o);

  // a tube with as many segments as its length and thickness need (thin twigs and cords stay cheap)
  const tb = (pts, r, o = {}) => {
    let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    if (o.closed) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], pts[0][2] - pts[pts.length - 1][2]);
    const step = (o.step || 0.09) * pick(1, 2, 4), rad = o.radial || (r < 0.015 ? 3 : r < 0.03 ? 4 : r < 0.05 ? 5 : 6);
    return K.tube(pts, r, { closed: o.closed, seg: Math.max(o.closed ? 6 : 2, Math.min(o.maxSeg || 40, Math.ceil(L / step))), radial: Math.max(3, rad - lod) });
  };
  // a smooth lumpy solid (stones, moss cushions, burls): a noise-dented icosphere with soft normals
  const n3 = (seed) => { const Rn = K.rng(seed), w = []; for (let i = 0; i < 5; i++) w.push([(Rn() - 0.5) * 6, (Rn() - 0.5) * 6, (Rn() - 0.5) * 6, Rn() * TAU, 0.5 / (1 + i * 0.6)]); return (x, y, z) => w.reduce((v, [a, b, c, ph, amp]) => v + Math.sin(a * x + b * y + c * z + ph) * amp, 0); };
  function lump(c, r, detail, seed, bump = 0.25, flatBottom = 0) {
    let g = new T.IcosahedronGeometry(1, Math.max(0, detail)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = K.BGU.mergeVertices(g);
    const nz = n3(seed), p = g.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + bump * nz(x * 1.7, y * 1.7, z * 1.7);
      let yy = y * d; if (flatBottom && yy < -flatBottom) yy = -flatBottom + (yy + flatBottom) * 0.2;
      p.setXYZ(i, c[0] + x * d * r[0], c[1] + yy * r[1], c[2] + z * d * r[2]); uv.push(Math.atan2(z, x) / TAU * 2 + 0.5, y + 0.5);
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return g;
  }
  // a grid surface from rows of points (decks, cloth): rows[j][i] = [x, y, z], uvs uv(i, j)
  function sheet(rows, uvf) {
    const nv = rows.length, nu = rows[0].length, pos = [], uv = [], idx = [];
    rows.forEach((row, j) => row.forEach((p, i) => { pos.push(...p); uv.push(...uvf(i, j)); }));
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------- the trunk
  K.at('gTrunk');
  {
    // (a column and a ring fewer than before at LOD 0 and 2: their triangles went to the growth's cocoon)
    // (a column and a ring fewer than before at LOD 0 and 2: their triangles went to the growth's cocoon)
    // Samples crowd where the shape is busiest: round the front (the door and the heart's hollow) twice as close as
    // at the back, and extra rings through the hollow (up close only).
    const NU = pick(43, 26, 14), NY = pick(22, 16, 8), ys = [], rows = [], warp = pick(0.5, 0.35, 0);
    for (let i = 0; i <= NY; i++) ys.push(3.0 * Math.pow(i / NY, 1.15));
    if (L0) { for (let y = 1.72; y < 2.3; y += 0.065) ys.push(y); ys.sort((a, b) => a - b); }
    const ang = (i) => { const a = i / NU * TAU - Math.PI; return a - warp * Math.sin(a); };
    ys.forEach((y) => { const row = []; for (let i = 0; i <= NU; i++) row.push(onT(ang(i), y)); rows.push(row); });
    // (the bark map is not seamless up its length: its seams fall behind the gallery and above the fork)
    const g = sheet(rows, (i, j) => [(ang(i) + Math.PI) / TAU * 4, (ys[j] - 1.27) * 0.55]);
    // the seam column is doubled: give both copies one normal so no crease shows
    const N = g.attributes.normal, W = NU + 1;
    for (let j = 0; j < ys.length; j++) { const a = j * W, b = a + NU; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    add(g, barkM);
  }
  // burls swelling out of the bole, moss cushions on its shaded side, the dark insides of the knot-holes
  if (L0) {
    for (const [a, y, r] of [[-1.0, 1.05, 0.13], [2.2, 0.85, 0.16], [1.75, 2.1, 0.12], [-2.05, 2.25, 0.14], [3.05, 1.75, 0.12]]) add(lump([0, 0, 0], [r, r * 1.25, r * 0.6], pick(1, 0), Math.round(a * 100 + y * 10), 0.3), barkM, { pos: onT(a, y, -r * 0.25, ND), rot: [0, a, 0] });
    for (const [a, y, w, h] of [[2.8, 0.45, 0.26, 0.2], [3.05, 1.35, 0.2, 0.3], [-2.6, 0.65, 0.24, 0.18], [2.4, 1.95, 0.18, 0.22], [-2.9, 1.6, 0.2, 0.26], [1.6, 0.3, 0.2, 0.12], [-1.2, 0.35, 0.2, 0.12]]) add(lump([0, 0, 0], [w, h, 0.03], 0, Math.round(a * 50 + y * 20), 0.35), mossM, { pos: onT(a, y, 0.0, ND), rot: [0, a, 0] });
    for (const [a, y] of [[-1.55, 2.3], [2.75, 1.15]]) add(K.ball(0.07, pick(8, 5), pick(6, 4)), darkM, { pos: onT(a, y, -0.1, ND), scale: [1, 1.3, 0.5], rot: [0, a, 0] });
  }

  // ---------------------------------------------------------------- roots
  K.at('gRoots');
  // great roots leaving each buttress and crawling out over the footprint, smaller ones between, flat underneath
  const rootLoft = (pts, r0, r1, mat = rootM, flat = 0.5) => add(K.loft(pts.map((p, i) => { const k = i / (pts.length - 1); return { p, rx: lerp(r0, r1, k) * (1 + 0.15 * Math.sin(i * 2.3)), ry: lerp(r0, r1, k) * 0.8, flat }; }), { seg: pick(6, 4, 3), vRep: 1.2 }), mat);
  const rootTips = [];
  for (const [b, amp] of BUT) {
    const L = 0.75 + amp * 1.1, out = [], s = Math.sign(b) || 1, n = pick(6, 4, 2);
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = b + s * 0.25 * k * k, r = 0.75 + L * k, [x0, z0] = axis(0);
      out.push([cf(x0 + Math.sin(a) * r, FOOT - 0.06), 0.32 * Math.pow(1 - k, 1.6) + 0.03, cf(z0 + Math.cos(a) * r, FOOT - 0.06)]);
    }
    rootLoft(out, 0.17, 0.035);
    rootTips.push(out[out.length - 1], out[Math.max(0, out.length - 3)]);
  }
  for (let i = 0; i < 10; i++) {
    const b = -Math.PI + (i + 0.5) / 10 * TAU, s = R() < 0.5 ? -1 : 1, L = 0.9 + R() * 0.6;
    if (Math.abs(wrap(b)) < 0.5) continue;
    const out = [];
    for (let k = 0; k <= 4; k++) { const u = k / 4, a = b + s * 0.3 * u + Math.sin(u * 5 + i) * 0.05, r = 0.85 + L * u, [x0, z0] = axis(0); out.push([cf(x0 + Math.sin(a) * r, FOOT - 0.04), 0.06 * (1 - u) + 0.02, cf(z0 + Math.cos(a) * r, FOOT - 0.04)]); }
    if (L0) rootLoft(out, 0.075, 0.02, twigM);
    rootTips.push(out[4]);
  }

  // ---------------------------------------------------------------- the forecourt: ground, steps, path, spring, stones
  K.at('gYard');
  C.groundPatch(K, { r: [1.8, 1.76], color: 0x6e6448, seed: 21, lod });
  const [dx0, dz0] = axis(0), doorZ = dz0 + prof(0.3) - 0.04;
  // worn stone steps rising to the door: rough slabs laid in three curved courses, moss in the joints
  for (const [i, [r, h]] of [[0.62, 0.06], [0.5, 0.12], [0.38, 0.18]].entries()) {
    if (L2) { add(K.box(0.62 - i * 0.08, h, 0.16, 0), stoneM, { pos: [dx0, h / 2, doorZ - 0.06 + r * 0.5] }); continue; }
    const n = 3 + (i < 2 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * (1.9 / n), p = [dx0 + Math.sin(a) * r * 0.62, h / 2, doorZ - 0.06 + Math.cos(a) * r * 0.5];
      add(lump(p, [0.17, h / 2 + 0.012, 0.12], pick(1, 0), 40 + i * 7 + k, 0.18, 0.5), stoneM);
    }
    if (L0) add(lump([dx0 + (i - 1) * 0.22, h + 0.005, doorZ + r * 0.42], [0.06, 0.018, 0.04], 0, 60 + i, 0.4), mossM);
  }
  // the threshold slab inside the hollow, stepping stones down to the edge of the footprint
  add(lump([dx0, 0.1, doorZ - 0.14], [0.32, 0.11, 0.22], pick(1, 0, 0), 71, 0.1, 0.6), stoneM);
  for (const [i, [x, z]] of [[0.02, 1.3], [-0.12, 1.5], [0.06, 1.68]].entries()) {
    if (L1) add(lump([x, 0.02, z], [0.15, 0.045, 0.12], pick(1, 0, 0), 80 + i, 0.2, 0.4), stoneM);
    else add(new T.CircleGeometry(1, 6).rotateX(-Math.PI / 2), stoneM, { pos: [x, 0.05, z], scale: [0.15, 1, 0.12], rot: [0, i, 0] });
  }
  // a spring in a ring of stones at the front right, lit from below
  const SPR = [0.98, 1.36];
  add(K.cyl(0.27, 0.27, 0.02, pick(20, 12, 8)), waterM, { pos: [SPR[0], 0.07, SPR[1]] });
  if (!L0) add(K.torus(0.31, 0.06, 3, pick(0, 12, 8)), stoneM, { pos: [SPR[0], 0.05, SPR[1]], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.8] });
  else for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; add(lump([SPR[0] + Math.cos(a) * 0.31, 0.05, SPR[1] + Math.sin(a) * 0.31], [0.09, 0.06 + 0.03 * K.hash(i, 3), 0.075], 0, 90 + i, 0.3, 0.5), stoneM); }
  if (L0) {
    for (let i = 0; i < 5; i++) add(K.cyl(0.004, 0.009, 0.25 + 0.1 * K.hash(i, 5), 3, true), vineM, { pos: [SPR[0] + 0.3 + 0.03 * i, 0.15, SPR[1] - 0.18 + 0.05 * i], rot: [0.1 * (i - 2), 0, 0.15 * (i - 2)] });
    add(K.cyl(0.05, 0.05, 0.004, 8), vineM, { pos: [SPR[0] - 0.08, 0.082, SPR[1] + 0.05] });
    add(K.ball(0.025, 6, 4), fungM, { pos: [SPR[0] - 0.08, 0.09, SPR[1] + 0.05] });
  }
  // two standing stones at the front left, carved with runes that glow
  const STONES = [[-1.0, 1.5, 0.55, 0.3], [-1.45, 1.05, 0.42, 0.9]];
  for (const [x, z, h, ry] of STONES) {
    const rings = [], nr = pick(5, 3, 2); for (let i = 0; i <= nr; i++) { const k = i / nr; rings.push({ p: [0, k * h, 0], rx: 0.13 * (1 - k * k * 0.55), ry: 0.08 * (1 - k * k * 0.5), n: 2.6 }); }
    rings[nr].rx = 0.04; rings[nr].ry = 0.03;
    add(K.loft(rings, { up: [0, 0, 1], seg: pick(8, 6, 4) }), stoneM, { pos: [x, 0, z], rot: [0, ry, 0] });
    if (L1) for (let k = 0; k < 3; k++) add(K.box(0.07, 0.016, 0.012, 0), runeM, { pos: [x + Math.sin(ry) * 0.085, 0.14 + k * 0.1, z + Math.cos(ry) * 0.085], rot: [0, ry, (k % 2 ? 0.6 : -0.6)] });
    if (L0) add(K.ball(0.06, 6, 4), mossM, { pos: [x, h * 0.8, z], scale: [1.4, 0.5, 1.2] });
  }

  // ---------------------------------------------------------------- the great door
  K.at('gTrunk');
  // the hall within: a warm glowing back with the dark shapes of a stair winding up inside it (a painted layer)
  {
    const sh = [], na = pick(16, 8, 5); for (let i = 0; i <= na; i++) { const s = -DOOR.w + i / na * DOOR.w * 2; sh.push([s * 0.95, archY(s) - 0.02]); }
    sh.push([DOOR.w * 0.95, 0], [-DOOR.w * 0.95, 0]);
    const g = K.extrude(sh, 0.02), P3 = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P3.count; i++) uv.setXY(i, P3.getX(i) / 0.64 + 0.5, P3.getY(i) / 1.15);
    const [x0, z0] = axis(0.5);
    add(g, doorHallM, { pos: [x0, 0, z0 + DOOR.plane + 0.012] });
  }
  // braided root-pillars up the sides of the hollow into a pointed arch, a team crystal for keystone
  {
    const path = (sd, off) => { const pts = [], n = pick(16, 10, 6); for (let i = 0; i <= n; i++) { const u = i / n, s = sd * (DOOR.w + 0.035) * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45), y = u < 0.55 ? u / 0.55 * DOOR.sh : archY(s / (DOOR.w + 0.035) * DOOR.w) + 0.035; const a = s / rD + off * 0.07 * Math.sin(u * 18); pts.push(onT(a, Math.max(0.02, y + off * 0.02 * Math.cos(u * 18)), 0.035 + off * 0.03 * Math.cos(u * 18), ND)); } return pts; };
    for (const sd of [-1, 1]) { add(tb(path(sd, 1), 0.045, { step: 0.1, radial: 4 }), twigM); if (L0) add(tb(path(sd, -1), 0.04, { step: 0.1, radial: 4 }), rootM); }
    const top = onT(0, DOOR.top + 0.1, 0.06, ND);
    add(lump([0, 0, 0], [0.07, 0.09, 0.05], 0, 361, 0.2), woodM, { pos: top });
    if (L1) add(tb([onT(-0.12, DOOR.top + 0.02, 0.04, ND), top, onT(0.12, DOOR.top + 0.02, 0.04, ND)], 0.018), goldM);
    if (L0) for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const p = onT(sd * (DOOR.w + 0.11) / rD, 0.18 + k * 0.13, 0.012, ND); add(K.box(0.05, 0.014, 0.01, 0), runeM, { pos: p, rot: [0, sd * (DOOR.w + 0.11) / rD, (k % 2 ? 0.7 : -0.7) * sd] }); }
  }
  // the door leaves, painted in the owner's colour, carved with a gilt vine, swung open against the trunk (each on its
  // own bone, at its hinge)
  const leafShape = [], nls = pick(10, 6, 4); for (let i = 0; i <= nls; i++) { const x = i / nls * (DOOR.w - 0.01); leafShape.push([x, archY(DOOR.w - x) - 0.01]); }
  leafShape.reverse(); leafShape.push([0, 0.02], [DOOR.w - 0.01, 0.02]);
  for (const [sd, s] of [[-1, 'L'], [1, 'R']]) {
    // (mirrored by coordinates, not by a negative scale, which would turn the faces inside out)
    const mx = (x) => -sd * x, bone = 'door' + s, W = DOOR.w - 0.01;
    add(K.extrude(leafShape.map(([x, y]) => [mx(x), y]), 0.04, L0 ? 0.006 : 0, 1), doorM, { bone });
    if (!L1) continue;
    // a dark wooden frame round it, two raised panels in a lighter coat, the gilt vine, iron strap hinges, a ring pull
    if (L0) add(tb(leafShape.map(([x, y]) => [mx(x), y, 0.024]), 0.014), twigM, { bone });
    add(K.extrude([[mx(0.05), 0.07], [mx(W - 0.04), 0.07], [mx(W - 0.04), 0.34], [mx(0.05), 0.34]], 0.014, L0 ? 0.006 : 0, 1), panelM, { pos: [0, 0, 0.026], bone });
    const up = []; for (let i = 0; i <= pick(8, 4); i++) { const x = 0.05 + i / pick(8, 4) * (W - 0.09); up.push([mx(x), Math.max(0.5, archY(DOOR.w - x) - 0.07)]); }
    up.push([mx(W - 0.04), 0.41], [mx(0.05), 0.41]);
    add(K.extrude(up, 0.014, L0 ? 0.006 : 0, 1), panelM, { pos: [0, 0, 0.026], bone });
    if (!L0) continue;
    const vine = []; for (let i = 0; i <= 6; i++) { const k = i / 6; vine.push([mx(W * 0.52 + 0.04 * Math.sin(k * 8)), 0.45 + k * 0.42, 0.042]); }
    add(tb(vine, 0.007), goldM, { bone });
    for (let i = 1; i < 6; i += 2) { const [x, y] = vine[i], o = i % 4 === 1 ? 1 : -1; add(K.ball(0.018, 5, 3), goldM, { pos: [x + mx(o * 0.025), y, 0.042], scale: [1.4, 0.7, 0.4], rot: [0, 0, -sd * o * 0.5], bone }); }
    for (const y of [0.2, 0.55]) {
      add(K.box(0.2, 0.026, 0.01, 0), ironM, { pos: [mx(0.1), y, 0.03], bone });
      const sc = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * 4.2, r = 0.026 * (1 - i / 9); sc.push([mx(0.2 + Math.sin(a) * r), y + Math.cos(a) * r - 0.026, 0.03]); }
      add(tb(sc, 0.005), ironM, { bone });
    }
    add(K.torus(0.03, 0.006, 3, 10), ironM, { pos: [mx(W - 0.06), 0.33, 0.046], bone });
  }

  // ---------------------------------------------------------------- the gallery round the trunk
  K.at('gHall');
  const gR = (a) => trunkR(a, GY, ND) - 0.08;
  {
    // the deck: a ring of planks on the trunk, a living-wood rim round its edge
    const NA = pick(40, 20, 10), rows = [[], [], [], []];
    for (let i = 0; i <= NA; i++) { const a = gA0 + (gA1 - gA0) * i / NA, ri = gR(a), ro = 0.68 + GW; [[ri, GY], [ro, GY], [ro, GY - 0.06], [ri, GY - 0.06]].forEach(([r, y], k) => rows[k].push(garc(a, r, y))); }
    // (rows go outward then down, columns round: wound to face up and out)
    const g = sheet(rows, (i, j) => [[0, 1, 1.1, 1.3][j], i / NA * 6]);
    const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    g.computeVertexNormals();
    add(g, woodM);
    const rim = [], rail = [], rail2 = [], n = pick(24, 14, 8);
    for (let i = 0; i <= n; i++) { const a = gA0 + (gA1 - gA0) * i / n; rim.push(garc(a, 0.68 + GW + 0.01, GY - 0.03)); rail.push(garc(a, 0.68 + GW - 0.03, GY + 0.24 + 0.015 * Math.sin(i * 2.1 * 24 / n))); rail2.push(garc(a, 0.68 + GW - 0.03, GY + 0.12 + 0.02 * Math.sin(i * 1.3 + 1))); }
    add(tb(rim, 0.04, { maxSeg: 40, radial: 4 }), twigM);
    if (L1) add(tb(rail, 0.022, { maxSeg: 40, radial: 3 }), twigM);
        const np = pick(16, 8, 0);
    for (let i = 0; i <= np && np; i++) { const a = gA0 + (gA1 - gA0) * i / np, p = garc(a, 0.68 + GW - 0.03, GY + 0.12); add(K.cyl(0.016, 0.02, 0.26, pick(5, 4), true), twigM, { pos: p, rot: [0.08 * Math.sin(i * 3), 0, 0.08 * Math.cos(i * 2)] }); if (L0 && i % 4 === 0) add(K.ball(0.03, 6, 4), goldM, { pos: [p[0], GY + 0.26, p[2]] }); }
    // root brackets curving up out of the trunk under the deck
    if (L0) for (const a of [-1.6, -0.95, -0.42, 0.42, 0.95, 1.6]) add(tb([onT(a, GY - 0.55, -0.05, ND), garc(a, gR(a) + 0.12, GY - 0.3), garc(a, 0.68 + GW - 0.05, GY - 0.06)], 0.045), rootM);
  }
  // round windows in the trunk over the gallery, more down at the chambers' level, framed in twisted wood
  // (a row of the hall's windows just over the gallery, uneven in size and height, two shuttered; low ones by the
  // chambers. Never a pair either side of the heart's hollow: that read as a face)
  const WINS = [[-1.25, 1.58, 0.075, false], [-0.72, 1.62, 0.07, true], [0.38, 1.56, 0.08, false], [0.86, 1.6, 0.065, false], [1.35, 1.57, 0.07, true], [-1.25, 0.9, 0.075, false], [1.3, 0.95, 0.075, false], [2.6, 1.7, 0.07, true], [-2.5, 1.65, 0.07, false]];
  for (const [a, y, r, shut] of WINS) {
    const p = onT(a, y, 0.005, ND), q = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, a, 0, 'YXZ'));
    // (q turns a lathe's axis, y, onto the trunk's outward normal at the window)
    if (L0) add(K.lathe([[r + 0.04, -0.03], [r + 0.045, 0.025], [r, 0.035], [r, -0.07]], 10), twigM, { pos: p, q });
    const back = new T.Vector3(0, -1, 0).applyQuaternion(q).multiplyScalar(L0 ? 0.045 : -0.01);
    // the pane: a disc facing out of the trunk
    add(new T.CircleGeometry(r, pick(10, 7, 5)), shut ? shutM : winM, { pos: [p[0] + back.x, p[1] + back.y, p[2] + back.z], q: new T.Quaternion().setFromEuler(new T.Euler(0, a, 0)) });
    if (L0) {
      for (const k of [0, 1]) add(K.box(r * 2, 0.012, 0.014, 0), twigM, { pos: p, q: new T.Quaternion().setFromEuler(new T.Euler(0, a, k * Math.PI / 2, 'YXZ')) });
      const out = new T.Vector3(Math.sin(a), 0, Math.cos(a));
      add(K.box(r * 2.3, 0.025, 0.07, 0), woodM, { pos: [p[0] + out.x * 0.02, p[1] - r - 0.04, p[2] + out.z * 0.02], rot: [0, a, 0] });
    }
  }

  // ---------------------------------------------------------------- the heart-light in its hollow (it pulses: its own bone)
  add(new T.IcosahedronGeometry(0.08, 0), heartM, { bone: 'heart', scale: [0.85, 1.25, 0.85] });
  if (L0) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, h = HEART; add(tb([[h[0] + Math.cos(a) * 0.14, h[1] - 0.17, h[2] - 0.05], [h[0] + Math.cos(a) * 0.08, h[1] - 0.06, h[2] + 0.02], [h[0] + Math.cos(a) * 0.02, h[1], h[2]]], 0.012), twigM); }

  // ---------------------------------------------------------------- chambers nestled in the roots
  // Two round chambers of woven wattle on root sills, under leaf-thatch domes whose tips curl over, each with a
  // lit door and window, a team band round the eaves and a crystal finial.
  const HUTS = [[-1.2, 0.62, 0.36], [1.21, 0.52, 0.37]];   // (drawn in from the demo's, to keep the roofs inside the footprint)
  const SHC = [0x7e8a3a, 0x6a7a30, 0x8f8838, 0x5e7030, 0x9a8240, 0x7a6a34, 0x88903c];
  // a roof leaf: a pointed lozenge, cupped along its midrib (four triangles)
  const leafSh = (() => {
    const P0 = [[0, -0.08], [0.05, 0.0], [0, 0.075], [-0.05, 0.0], [0, -0.005]];
    const pos = [], uv = []; for (const [x, y] of P0) { pos.push(x, y, -7 * x * x + 0.25 * Math.max(0, -y) - (x === 0 && y > -0.01 && y < 0 ? 0.01 : 0)); uv.push(x * 5 + 0.5, y * 5 + 0.5); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex([4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0]); g.computeVertexNormals(); return g;
  })();
  for (const [hx, hz, hr] of HUTS) {
    const wallH = 0.4;
    add(K.cyl(hr, hr * 1.06, wallH, pick(22, 14, 8), true), woodM, { pos: [hx, wallH / 2, hz] });
    // the wattle: stakes and woven bands
    const ns = pick(14, 7, 0);
    for (let i = 0; i < ns; i++) { const a = i / ns * TAU; add(K.cyl(0.018, 0.022, wallH + 0.04, 4, true), twigM, { pos: [hx + Math.sin(a) * (hr + 0.012), wallH / 2, hz + Math.cos(a) * (hr + 0.012)] }); }
    if (L0) for (const y of [0.12, 0.3]) { const pts = [], n = pick(22, 14); for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = hr + 0.02 + 0.012 * Math.sin(i * Math.PI); pts.push([hx + Math.sin(a) * rr, y + 0.01 * Math.sin(i * 1.7), hz + Math.cos(a) * rr]); } add(tb(pts, 0.016, { closed: true, maxSeg: n, radial: 3 }), rootM); }
    // the roof: rows of big overlapping leaves laid like shingles over a thatch dome, curling to a point at the top
    const R0 = hr + 0.16, y0 = wallH - 0.04, H = 0.58;
    // (a bell: steep at the eaves, swelling, then drawn up to the curled point)
    const bell = (v) => [R0 * Math.pow(1 - v, 0.85) * (1 + 0.12 * Math.sin(Math.PI * v)), y0 + H * (v + 0.15 * Math.sin(Math.PI * v) * (1 - v))];
    const dome = (v, off = 0) => { const [r, y] = bell(v), [r2, y2] = bell(Math.min(1, v + 0.01)), [r1, y1] = bell(Math.max(0, v - 0.01)), phi = Math.atan2(y2 - y1, r1 - r2); return { r: r + Math.sin(phi) * off, y: y + Math.cos(phi) * off, phi }; };
    const under = [], nu = pick(8, 6, 4); for (let i = 0; i <= nu; i++) { const d = dome(i / nu, -0.015); under.push([Math.max(0.001, d.r), d.y]); }
    add(K.lathe(under, pick(18, 12, 8)), L0 ? thatchM : M.leaf({ color: 0x6c7832, bump: 5 }), { pos: [hx, 0, hz] });
    if (L0) {
      const shingles = [], rowsN = 5, dv = 0.88 / rowsN, sz = 1.6;
      for (let j = 0; j < rowsN; j++) {
        const v = j * dv, d = dome(v + dv / 2, 0.008 + j * 0.002 * 10 / rowsN), n = Math.max(5, Math.round(TAU * d.r / (0.07 * sz)));
        for (let i = 0; i < n; i++) {
          const a = (i + (j % 2) * 0.5) / n * TAU + K.hash(i, j) * 0.1;
          shingles.push({ p: [hx + Math.sin(a) * d.r, d.y, hz + Math.cos(a) * d.r], r: [d.phi - Math.PI / 2 - 0.1 - K.hash(i, j + 5) * 0.15, a, (K.hash(i, j + 3) - 0.5) * 0.6], o: 'YXZ', s: sz * (0.95 + K.hash(i, j + 7) * 0.4) * (1 - v * 0.35), c: SHC[Math.floor(K.hash(i * 7, j) * SHC.length)] });
        }
      }
      K.scatter(leafSh, shingleM, shingles);
      const tip = []; for (let i = 0; i <= 4; i++) { const k = i / 4; tip.push({ p: [hx + 0.14 * k * k, y0 + H - 0.1 + 0.22 * k - 0.12 * k * k * k, hz - 0.02 * k], r: 0.06 * (1 - k * 0.85) }); }
      add(K.loft(tip, { up: [0, 0, 1], seg: pick(6, 4) }), thatchM);
    }
    if (L0) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, pts = []; for (let k = 0; k <= 4; k++) { const d = dome(k / 5, 0.045); pts.push([hx + Math.sin(a) * d.r, d.y, hz + Math.cos(a) * d.r]); } add(tb(pts, 0.012, { maxSeg: 8 }), twigM); }
    // the band in the owner's colour round the eaves
    const band = [], nb = pick(24, 14, 8); for (let i = 0; i < nb; i++) { const a = i / nb * TAU; band.push([hx + Math.sin(a) * (R0 + 0.005), y0 + 0.05 + 0.012 * Math.sin(i * 4 * 32 / nb), hz + Math.cos(a) * (R0 + 0.005)]); }
    add(tb(band, 0.025, { closed: true, maxSeg: nb, radial: 4 }), bandM);
    // the lit door facing out, with a little team awning, and two round windows
    const fa = Math.atan2(hx * 0.3, 1) + (hx < 0 ? 0.15 : -0.15);
    const dp = [hx + Math.sin(fa) * (hr + 0.005), 0, hz + Math.cos(fa) * (hr + 0.005)];
    const dsh = [], nd = pick(10, 6, 4); for (let i = 0; i <= nd; i++) { const u = i / nd * Math.PI; dsh.push([Math.cos(u) * 0.09, 0.2 + Math.sin(u) * 0.08]); } dsh.push([-0.09, 0.0], [0.09, 0.0]);
    add(K.extrude(dsh, 0.02), hallM, { pos: dp, rot: [0, fa, 0] });
    if (L0) { const fr = dsh.slice(0, nd + 1).map(([x, y]) => [x, y, 0]); fr.unshift([0.09, 0, 0]); fr.push([-0.09, 0, 0]); add(tb(fr, 0.016), twigM, { m: new T.Matrix4().compose(new T.Vector3(...dp), new T.Quaternion().setFromEuler(new T.Euler(0, fa, 0)), new T.Vector3(1, 1, 1)), pos: [0, 0, 0.012] }); }
    {
      // (kept at LOD 2: from above the awning, not the lit door under it, is what shows)
      const aw = new T.CylinderGeometry(0.16, 0.16, 0.22, pick(10, 6, 4), 1, true, -0.85, 1.7);
      // (the cloth's UVs: round its arc across, down its height)
      add(aw, awnM, { m: new T.Matrix4().compose(new T.Vector3(dp[0], 0.35, dp[2]), new T.Quaternion().setFromEuler(new T.Euler(0, fa, 0)), new T.Vector3(1, 1, 1)), rot: [1.05, 0, 0], pos: [0, 0.02, 0] });
    }
    if (L0) for (const sa of [0.9, -0.9]) {
      const wa = fa + sa, wp = [hx + Math.sin(wa) * (hr + 0.02), 0.25, hz + Math.cos(wa) * (hr + 0.02)];
      add(K.cyl(0.05, 0.05, 0.02, 10), winM, { pos: wp, q: new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, wa, 0, 'YXZ')) });
      add(K.torus(0.058, 0.012, 3, 10), twigM, { pos: wp, rot: [0, wa, 0] });
    }
    add(K.cyl(hr + 0.1, hr + 0.14, 0.06, pick(18, 12, 8), L2), stoneM, { pos: [hx, 0.03, hz] });
    if (L2) add(new T.RingGeometry(hr - 0.02, hr + 0.1, 8, 1).rotateX(-Math.PI / 2), stoneM, { pos: [hx, 0.06, hz] });   // (its top, the part that shows)
  }
  // a root arching from the trunk over to each chamber
  for (const [hx, hz] of HUTS) {
    const s = Math.sign(hx), from = onT(s * 1.0, 0.95, -0.05, ND);
    add(tb([from, [from[0] + s * 0.25, 1.05, from[2] + 0.12], [hx - s * 0.18, 0.85, hz - 0.12], [hx - s * 0.05, 0.75, hz - 0.08]], 0.06, { step: 0.08 }), rootM);
  }

  // ---------------------------------------------------------------- the stairs and the platform in the fork
  // a stair from the ground at the right rear up to the gallery, and on from the gallery's left end round the back
  // of the trunk to a deck in the fork
  const stairs = (a0, a1, y0, y1, n) => {
    for (let i = 0; i < n; i++) {
      if (L2 && i % 2) continue;
      const k = (i + 0.5) / n, a = lerp(a0, a1, k), y = lerp(y0, y1, k), r = trunkR(a, y, ND), [x, z] = axis(y);
      const p = [x + Math.sin(a) * (r + 0.12), y, z + Math.cos(a) * (r + 0.12)];
      add(K.box(0.28, L2 ? 0.08 : 0.04, L2 ? 0.2 : 0.13, 0), woodM, { pos: p, rot: [0, a, 0] });
      if (L0) { const b = onT(a, Math.max(0.03, y - 0.2), -0.04, ND); add(tb([b, [lerp(b[0], p[0], 0.6), y - 0.07, lerp(b[2], p[2], 0.6)], [p[0], y - 0.03, p[2]]], 0.022), rootM); }
    }
  };
  stairs(2.95, 2.05, 0.06, GY - 0.04, 11);
  stairs(-2.05, -3.1, GY + 0.06, 2.4, 9);
  {
    // the high deck: round the back and sides of the trunk, open at the front so the heart-light shows
    const NA = pick(30, 16, 8), rows = [[], [], [], []], pr = (a) => trunkR(a, PY, ND) - 0.1, po = 1.08;
    for (let i = 0; i <= NA; i++) { const a = lerp(pA0, pA1, i / NA); [[pr(a), PY], [po, PY], [po, PY - 0.06], [pr(a), PY - 0.06]].forEach(([r, y], k) => rows[k].push(parc(a, r, y))); }
    const g = sheet(rows, (i, j) => [[0, 1, 1.1, 1.3][j], i / NA * 6]);
    const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    g.computeVertexNormals();
    add(g, woodM);
    const rim = [], rail = [], n = pick(18, 10, 6);
    for (let i = 0; i <= n; i++) { const a = lerp(pA0, pA1, i / n); rim.push(parc(a, po + 0.01, PY - 0.03)); rail.push(parc(a, po - 0.03, PY + 0.22 + 0.015 * Math.sin(i * 2.7))); }
    add(tb(rim, 0.038, { maxSeg: 32, radial: 4 }), twigM);
    if (L1) add(tb(rail, 0.02, { maxSeg: 32, radial: 3 }), twigM);
    const np = pick(12, 6, 0); for (let i = 0; i <= np && np; i++) { const a = lerp(pA0, pA1, i / np), p = parc(a, po - 0.03, PY + 0.11); add(K.cyl(0.014, 0.018, 0.23, 4, true), twigM, { pos: p }); }
    if (L1) for (let i = 0; i < 4; i++) { const a = lerp(pA0 + 0.4, pA1 - 0.4, i / 3); add(tb([onT(a, PY - 0.6, -0.05, ND), parc(a, pr(a) + 0.15, PY - 0.3), parc(a, po - 0.05, PY - 0.06)], 0.04), rootM); }
  }
  // striped awnings over the gallery's two sides, on crooked poles from the rail
  for (const sd of [-1, 1]) {
    // cloth stretched from the trunk to two poles, sagging between them and down its middle, a scalloped valance
    const a0 = sd > 0 ? 0.8 : -1.46, a1 = a0 + 0.66, NU = pick(10, 6, 3), NV = pick(5, 3, 2), rows = [];
    for (let j = 0; j <= NV; j++) {
      const row = [];
      for (let i = 0; i <= NU; i++) {
        const u = i / NU, a = lerp(a0, a1, u), sag = Math.sin(Math.PI * u), v = Math.min(1, j / (NV - 1));
        let r, y;
        if (j < NV) { r = lerp(trunkR(a, GY + 0.62, ND) - 0.03, 1.14, v); y = lerp(GY + 0.64, GY + 0.4, v) - 0.06 * sag * Math.sin(Math.PI * v * 0.85) - 0.02 * sag * v; }
        else { r = 1.15; y = GY + 0.4 - 0.02 * sag - 0.1; }
        row.push([gAx[0] + Math.sin(a) * r, y, gAx[1] + Math.cos(a) * r]);
      }
      rows.push(row);
    }
    add(sheet(rows, (i, j) => [i / NU * 2, j < NV ? 1 - Math.min(1, j / (NV - 1)) * 0.75 : 0]), awnM);
    if (L0) add(tb([0, 0.25, 0.5, 0.75, 1].map((u) => { const a = lerp(a0, a1, u); return [gAx[0] + Math.sin(a) * 1.14, GY + 0.4 - 0.02 * Math.sin(Math.PI * u) + 0.005, gAx[1] + Math.cos(a) * 1.14]; }), 0.008), goldM);
    if (L1) for (const a of [a0 + 0.02, a1 - 0.02]) add(tb([garc(a, 1.07, GY), garc(a, 1.1, GY + 0.22), garc(a, 1.14, GY + 0.42)], 0.016), twigM);
  }

  // ---------------------------------------------------------------- the crown: boughs, branches, twigs and leaves
  K.at('gLimbs');
  // The trunk divides at the fork into great boughs, one under each mass of the crown; each bough sends out branches
  // towards the mass's outer shell, each branch splits into twigs, and the leaf cards sit where the twigs end, so the
  // foliage hangs on real wood with gaps between the masses for the hall, the lanterns and the boughs to show. The
  // masses are drawn in from the demo's (which overhung the footprint) and every card is kept inside it.
  const fork = [axis(2.75)[0], 2.75, axis(2.75)[1]];
  const V = (p) => new T.Vector3(...p);
  // a tapering limb along a smoothed path, with a slight twist and swellings at intervals (knots)
  function limb(pts, r0, r1, seg, mat = barkM, draw = true) {
    const curve = new T.CatmullRomCurve3(pts.map(V)), L = curve.getLength(), n = Math.max(2, Math.min(12, Math.ceil(L / pick(0.22, 0.3, 0.45)))), rings = [];
    for (let k = 0; k <= n; k++) { const u = k / n; rings.push({ p: curve.getPoint(u).toArray(), r: lerp(r0, r1, Math.pow(u, 0.85)) * (1 + 0.1 * Math.max(0, Math.sin(k * 2.7 + r0 * 40))), twist: u * 1.2 }); }
    if (draw) add(K.loft(rings, { seg, vRep: 1.4 }), mat);
    return curve;
  }
  const RB = K.rng(33), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const leaves = [], hangs = [], vineTops = [], fairy = [];
  const LEAFC = [0x6a9038, 0x5a8034, 0x8aa444, 0xa8b04c], AUTC = [0xc8962e, 0xd8b048];
  for (const [mi, m] of MASS.entries()) {
    const [cx, cy, cz] = m.c, [rx, ry, rz] = m.r, big = m.nb > 5;
    // the bough: out of the fork, curving up and out to the mass's heart
    const hd = Math.hypot(cx - fork[0], cz - fork[2]) || 1, s = [fork[0] + (cx - fork[0]) / hd * 0.3, fork[1] - 0.25, fork[2] + (cz - fork[2]) / hd * 0.3];
    const e = [cx * 0.92, cy - ry * 0.25, cz * 0.92], low = cy < 3.1;
    const mid = [lerp(s[0], e[0], 0.45), lerp(s[1], e[1], 0.5) + (low ? 0.16 : -0.12), lerp(s[2], e[2], 0.45)];
    const bough = limb([s, mid, e], big ? 0.32 : 0.24, 0.07, pick(7, 5, 3));
    for (let b = 0; b < m.nb; b++) {
      // a branch leaves the bough's outer half heading for a point on the shell (mostly up and out)
      const u = 0.35 + 0.65 * (b + 0.5) / m.nb, p0 = bough.getPoint(u).toArray();
      const th = b / m.nb * TAU + RB() * 0.8 + mi, el = -0.25 + RB() * 1.0;
      const d = unit([Math.cos(th) * Math.cos(el), Math.sin(el) + 0.25, Math.sin(th) * Math.cos(el)]);
      const tgt = [cx + d[0] * rx * 0.8, cy + d[1] * ry * 0.9, cz + d[2] * rz * 0.85];
      const q = [lerp(p0[0], tgt[0], 0.72), lerp(p0[1], tgt[1], 0.72), lerp(p0[2], tgt[2], 0.72)];
      const bm = [lerp(p0[0], q[0], 0.5) + (RB() - 0.5) * 0.12, lerp(p0[1], q[1], 0.5) + 0.06 + (RB() - 0.5) * 0.08, lerp(p0[2], q[2], 0.5) + (RB() - 0.5) * 0.12];
      const br = limb([p0, bm, q], 0.085 * (1.1 - u * 0.4), 0.03, pick(4, 3, 3), barkM, L0 || (L1 && b % 2 === 0));
      if (d[1] < 0.15) vineTops.push(br.getPoint(0.8).toArray());
      if (d[1] < 0.3 && cz + d[2] * rz > -0.6) { const hp = br.getPoint(0.55).toArray(); hangs.push([hp[0], hp[1], hp[2], Math.min(hp[1] - 0.3, cy - ry - 0.3)]); }
      // twigs: two or three from the branch's end, one from its middle, each crowned with leaves
      const nt = 3 + (RB() < 0.5 ? 1 : 0);
      for (let k = 0; k < nt; k++) {
        const from = k === 0 ? br.getPoint(0.55).toArray() : q;
        const d2 = unit([d[0] + (RB() - 0.5) * 1.1, d[1] + (RB() - 0.3) * 0.9, d[2] + (RB() - 0.5) * 1.1]), L = 0.22 + RB() * 0.2;
        const end = [from[0] + d2[0] * L, from[1] + d2[1] * L, from[2] + d2[2] * L];
                if (L0) add(K.loft([{ p: from, r: 0.024 }, { p: end, r: 0.008 }], { seg: 3, caps: false }), twigM);
        // leaf clusters: on the twig's tip and along it; the owner's blossom on twigs that face the sky
        const bloom = d2[1] > 0.05 && (b * 3 + k + mi) % 3 !== 1;
        const nl = 3 + (RB() < 0.5 ? 1 : 0);
        for (let l = 0; l < nl; l++) {
          const w = l === 0 ? 1 : 0.35 + RB() * 0.65;
          const p = [lerp(from[0], end[0], w) + (RB() - 0.5) * 0.16, lerp(from[1], end[1], w) + (RB() - 0.4) * 0.12, lerp(from[2], end[2], w) + (RB() - 0.5) * 0.16];
          leaves.push({ p, s: 0.42 + RB() * 0.3, bloom: bloom && l < 2, autumn: !bloom && mi === 2 && b === 1, mi });
        }
      }
    }
  }
  // the leaves: see-through cards (fewer and bigger further away); the owner's blossom as cards over them
  {
    const every = pick(1, 2, 4), grow = pick(1, 1.38, 1.85), cards = [], blooms = [], cream = [];
    leaves.forEach((it, n) => {
      if (n % 4 === 0) { const c = MASS[it.mi].c, d = unit([it.p[0] - c[0], it.p[1] - c[1], it.p[2] - c[2]]); fairy.push([cf(it.p[0] + d[0] * 0.22), it.p[1] + d[1] * 0.22, cf(it.p[2] + d[2] * 0.22)]); }
      if (n % every) return;
      const s = it.s * grow, lim = FOOT - 0.72 * s, p = [cf(it.p[0], lim), it.p[1], cf(it.p[2], lim)];
      cards.push({ p, s, mi: it.mi, ctr: MASS[it.mi].c, c: it.autumn ? AUTC[n % 2] : LEAFC[(n * 7 + (it.p[1] > MASS[it.mi].c[1] ? 1 : 0) * (n % 2) * 2) % 4] });
      if (it.bloom) { const bs = (0.72 + (n % 5) * 0.04) * grow * (L2 ? 1.15 : 1), bl = FOOT - 0.72 * bs; (n % 28 === 3 ? cream : blooms).push({ p: [cf(p[0], bl), p[1] + 0.1, cf(p[2], bl)], mi: it.mi, s: bs, c: [0xffffff, 0xeeeeee, 0xdddddd][n % 3] }); }
    });
    // (each mass's cards on its own bone, so the masses leaf out one after another; seeds as one set of cards had)
    MASS.forEach((m, mi) => {
      const of = (arr) => arr.filter((c) => c.mi === mi);
      if (of(cards).length) K.cards(of(cards), leafM, { center: [0, 3.6, -0.2], radius: 1.0, seed: 5 + mi * 101, bone: 'gLeaf' + mi });
      if (of(blooms).length) K.cards(of(blooms), bloomM, { center: [0, 3.6, -0.2], radius: 1.0, seed: 9 + mi * 101, bone: 'gLeaf' + mi });
      if (of(cream).length) K.cards(of(cream), creamM, { center: [0, 3.6, -0.2], radius: 1.0, seed: 11 + mi * 101, bone: 'gLeaf' + mi });
    });
  }
  // vines and moss curtains hanging from the lower branches, and wisteria racemes among them
  K.at('gVines');
  if (L0) {
    const flo = [], RV = K.rng(61), WIS = [0x6a4aa8, 0x8a68c8, 0xa888e0, 0xcab0f4], fg = new T.OctahedronGeometry(0.028, 0), per = 8;
    vineTops.forEach((t, i) => {
      if (i % 3 === 2) {
        const len = 0.3 + RV() * 0.25;
        if (L0) add(K.cyl(0.004, 0.004, len, 3, true), twigM, { pos: [t[0], t[1] - len / 2, t[2]] });
        for (let k = 0; k < per; k++) { const u = k / (per - 1), a = k * 2.4, rr = 0.035 * (1 - u * 0.65); flo.push({ p: [t[0] + Math.cos(a) * rr, t[1] - len * u, t[2] + Math.sin(a) * rr], s: (1 - u * 0.5) * pick(1, 1.4), r: [RV(), RV(), RV()], c: WIS[Math.min(3, Math.floor(u * 4))] }); }
      } else {
        const len = 0.35 + RV() * 0.5, pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push([t[0] + 0.04 * Math.sin(u * 4 + i), t[1] - len * u, t[2] + 0.04 * Math.cos(u * 3 + i)]); }
        add(tb(pts, 0.01), vineM);
        if (L0) for (let k = 1; k <= 4; k++) add(lump(pts[k], [0.035, 0.05, 0.035], 0, 800 + i * 5 + k, 0.3), vineM);
      }
    });
    K.scatter(fg, flowerM, flo);
  }

  // ---------------------------------------------------------------- lanterns, seed-pods, mushrooms, fungus, flowers
  K.at('gHall');
  function lantern(x, y, z, len) {
    if (L0) add(K.cyl(0.006, 0.006, len, 3, true), twigM, { pos: [x, y - len / 2, z] });
    const ly = y - len;
    if (L0) add(K.cyl(0.02, 0.065, 0.05, 8, true), goldM, { pos: [x, ly - 0.02, z] });
    add(K.lathe(L2 ? [[0.01, -0.13], [0.055, -0.08], [0.035, 0]] : [[0.01, -0.13], [0.04, -0.12], [0.055, -0.08], [0.05, -0.03], [0.035, 0]], pick(8, 5, 4)), winM, { pos: [x, ly - 0.04, z] });
    if (L0) { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; add(K.cyl(0.004, 0.004, 0.12, 3, true), goldM, { pos: [x + Math.cos(a) * 0.052, ly - 0.105, z + Math.sin(a) * 0.052] }); } add(K.cone(0.02, 0.04, 5), goldM, { pos: [x, ly - 0.2, z], rot: [Math.PI, 0, 0] }); }
    K.light({ pos: [x, ly - 0.1, z], color: 0xffc870, size: 0.4, day: 0.03, night: 0.8, flicker: 0.1 });
  }
  for (const a of [-1.3, -0.3, 0.3, 1.3]) { const p = garc(a, 0.68 + GW - 0.06, GY - 0.06); lantern(p[0], p[1], p[2], 0.12); }
  // a lantern post either side of the head of the path (the banners hang from them)
  for (const sd of [-1, 1]) {
    const x = sd * 0.74, z = 1.2;
    add(tb([[x, 0, z], [x + sd * 0.03, 0.5, z], [x - sd * 0.02, 0.95, z + 0.02], [x - sd * 0.16, 1.16, z]], 0.03, { step: 0.08 }), twigM);
    if (L0) add(K.ball(0.06, 6, 4), mossM, { pos: [x, 0.03, z], scale: [1.4, 0.5, 1.4] });
  }
  // toadstools in clusters on the roots, fungus shelves on the trunk
  K.at('gYard');
  const RM = K.rng(91), mush = [];
  for (let c = 0; c < 9; c++) {
    const tip = rootTips[(c * 3 + 1) % rootTips.length], n = 3 + (c % 3);
    for (let i = 0; i < n; i++) { const p = [cf(tip[0] * 0.92 + (RM() - 0.5) * 0.22, FOOT - 0.06), 0.03, cf(tip[2] * 0.92 + (RM() - 0.5) * 0.22, FOOT - 0.06)], s = 0.6 + RM() * 0.8; mush.push({ p: [p[0], 0.06 * s, p[2]], s, r: [(RM() - 0.5) * 0.3, 0, (RM() - 0.5) * 0.3] }); }
  }
  if (L0) {
    const cap = K.cone(0.055, 0.05, pick(6, 5)), stem = new T.CylinderGeometry(0.012, 0.016, 0.06, 3, 1, true);
    cap.translate(0, 0.025, 0);
    stem.translate(0, -0.03, 0);
    K.scatter(cap, capM, L0 ? mush : mush.filter((_, i) => i % 2 === 0));
    if (L0) K.scatter(stem, fungM, mush);
    const fungus = [];
    for (const [a, y, n] of [[1.7, 0.75, 4], [-2.2, 1.25, 3], [2.5, 2.35, 3], [-0.95, 2.55, 3], [3.0, 0.6, 3]]) for (let i = 0; i < n; i++) {
      const aa = a + (i - n / 2) * 0.09, yy = y + i * 0.07 * (i % 2 ? 1 : -1), s = 0.8 + 0.4 * K.hash(i, n);
      fungus.push({ p: onT(aa, yy, -0.02, ND), r: [0, aa, 0], s: [s, s * 0.5, s] });
    }
    K.scatter(new T.CylinderGeometry(0.09, 0.1, 0.035, pick(6, 4), 1, false, -Math.PI / 2, Math.PI), fungM, fungus, { bone: 'gTrunk' });
  }
  // flowers at the root tips: little heads in the owner's colour, cream and lilac
  if (L0) {
    const fl = [], cols = [0xffffff, 0xfff2c8, 0xffd0d0, 0xd8c0ff], RF = K.rng(55), nf = pick(44, 20);
    for (let i = 0; i < nf; i++) { const tip = rootTips[i % rootTips.length], p = [cf(tip[0] + (RF() - 0.5) * 0.4, FOOT - 0.05), 0.04 + RF() * 0.03, cf(tip[2] + (RF() - 0.5) * 0.4, FOOT - 0.05)]; fl.push({ p, s: 0.8 + RF() * 0.6, r: [0, RF() * 6, 0], c: cols[i % 4] }); }
    const head = new T.CylinderGeometry(0.035, 0.01, 0.02, 5, 1, true);
    K.scatter(head, flowerM, fl.filter((_, i) => i % 4 !== 0));
    K.scatter(head, M.paint({ rough: 0.7, metal: 0, layer: 'none', bump: 0 }), fl.filter((_, i) => i % 4 === 0));
  }
  // moss over the root crowns and the buttresses' feet
  K.at('gRoots');
  if (L0) for (let i = 0; i < 16; i++) { const a = -Math.PI + i / 16 * TAU + 0.1, p = onT(a, 0.12, -0.04, ND); if (Math.abs(wrap(a)) < 0.5) continue; add(lump(p, [0.2, 0.08, 0.2], 0, 700 + i, 0.35), mossM); }

  // ---------------------------------------------------------------- the banners (soft: the hall's bone at the rod, a swinging bone below)
  K.at('gHall');
  BAN.forEach((b, n) => {
    const BU = pick(2, 1, 1), BV = pick(8, 4, 2), bone = 'ban' + n, rows = [];
    for (let j = 0; j <= BV; j++) {
      const v = j / BV, row = [];
      for (let i = 0; i <= BU; i++) { const u = i / BU - 0.5; row.push([u * b.w * (1 - 0.1 * v), -v * b.l, 0.025 * v * v]); }
      rows.push(row);
    }
    const g = sheet(rows, (i, j) => [i / BU, 1 - j / BV]);
    const m = new T.Matrix4().compose(new T.Vector3(...b.p), new T.Quaternion().setFromEuler(new T.Euler(0, b.yaw, 0)), new T.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    // the weight of the swinging bones grows down the cloth: the rod's edge stays put, the upper half goes over to the
    // banner's bone, the lower half to its tail bone (which hangs from it), so the tails swing furthest and ripple alone
    K.skin(g, clothM, (i) => { const v = Math.floor(i / (BU + 1)) / BV, o = {};
      if (v <= 0.5) { const w = Math.pow(v / 0.5, 0.8); o.gHall = 1 - w; o[bone] = w; } else { const w = Math.pow((v - 0.5) / 0.5, 1.2); o[bone] = 1 - w; o['banT' + n] = w + 0.0001; }
      return o; });
    // the rod
    add(K.cyl(0.012, 0.012, b.w + 0.08, pick(5, 4, 3), L2), twigM, { pos: b.p, rot: [0, b.yaw, Math.PI / 2], order: 'YXZ' });
  });

  // ---------------------------------------------------------------- the bud (n-wing: the grove at work)
  // (no calyx and bent-card petals: the crown has the model's budget already; LOD 2 shows only the bud's light)
  if (lod < 2) {
    // the petals: long cupped shields of living bark-green outside and the owner's colour within, closed into a bud
    // over the glowing heart (a petal stands up from its foot, its hollow toward the bud's axis); a calyx of leaves
    // (none: see above)
    const petM = M.custom({ name: 'budPetal', color: 0xffffff, team: 0.92, rough: 0.55, emissive: 0xffffff, teamGlow: true, glow: 0.12, night: 0.6, side: 'double', grime: 0, ao: 0.6 });
    const coreM = M.custom({ name: 'budCore', color: 0xfff2c8, emissive: 0xfff0c0, glow: 2.2, night: 2.6, grime: 0, ao: 0 });   // (a warm white heart, not the owner's colour: it must stand out against a crown of team blossom)
    const pu = 1, pv = 1;   // (the crown has the model's whole budget already: a petal is a bent card)
    for (let i = 0; i < 6; i++) {
      const g = new T.PlaneGeometry(1, 1, pu, pv), pa = g.attributes.position;
      for (let k = 0; k < pa.count; k++) {
        const u = pa.getX(k), v = pa.getY(k) + 0.5, wdt = 0.27 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.95)) * (1 - 0.35 * v);
        // up the petal (y), curling in toward the axis near the tip (-z: the bone looks out along +z), cupped across
        pa.setXYZ(k, u * wdt * 2, v * 0.74, -0.18 * v * v - 0.1 * Math.cos(u * Math.PI) * Math.sin(v * Math.PI));
      }
      g.computeVertexNormals();
      add(g, petM, { bone: 'petal' + i });
    }
    add(new T.OctahedronGeometry(0.17, 0), coreM, { bone: 'bud', pos: [0, 0.26, 0], scale: [1, 1.35, 1] });
  }
  // the bud's light: soft, in the owner's hue, growing as the Sprig in it is readied; spirit lights circle the crown
  K.light({ bone: 'bud', pos: [0, 0.2, 0], color: 0xfff0c8, size: 2.6, day: 1.1, night: 1.4, when: 'work', channel: 'queue', base: 0.45, chRate: 0.55, curve: { work: [0.85, 1, 0.85, 1] }, label: 'the bud' });
  K.light({ bone: 'gLeaf0', pos: [0.1, 3.9, 0.1], color: 0xffffff, team: true, size: 3.2, day: 0.12, night: 0.3, when: 'work', curve: { work: [0.7, 1, 0.7, 1, 0.7, 1] }, label: 'crown aglow' });
  K.emit('motes', { bone: 'gLeaf0', pos: [0.05, 3.95, 0.05], area: [3.0, 0.9, 2.8], rate: { idle: 0, work: 16 }, life: 3.2, speed: 0.1, spread: 0.5, rise: 0.22, size: [0.09, 0.03], color: 0xfff6d0, color2: 0xd8ffd0, team: 0.5, label: 'spirit lights' });
  K.emit('motes', { bone: 'bud', pos: [0, 0.25, 0], area: [0.2, 0.2, 0.2], rate: { idle: 0, work: 16 }, life: 2.6, speed: 0.25, spread: 0.5, rise: 0.45, size: [0.12, 0.04], color: 0xfff0b0, label: 'from the bud' });
  K.emit('fireflies', { bone: 'gYard', pos: [0, 0.5, 0.6], area: [2.6, 0.6, 1.4], rate: { idle: 0, work: 3 }, life: 4, size: [0.03, 0.02], color: 0xe8ffb0, label: 'yard' });
  // ---------------------------------------------------------------- fey lights (data for the FX layer)
  K.light({ bone: 'heart', pos: [0, 0, 0.08], color: 0xffc070, size: 0.6, day: 0, night: 0.5 });
  K.light({ pos: [dx0, 0.55, doorZ - 0.1], color: 0xffb860, size: 1.1, day: 0.1, night: 1.1 });
  K.light({ pos: [dx0, 0.55, doorZ - 0.1], color: 0xffd090, size: 0.9, day: 0.2, night: 0.8, when: 'work' });
  for (const [a, y, r, shut] of WINS) if (!shut && y > 1.4) K.light({ pos: onT(a, y, 0.06, ND), color: 0xffcf7a, size: 0.3, day: 0, night: 0.7 });
  return { data: { growth } };
}
