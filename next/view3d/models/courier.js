// Courier Airship (the Nightrail Syndicate, co-op mission 1's bonus target): A fast semi-rigid packet:
// a slim pointed envelope of weathered doped linen in the Syndicate's grey, patched and stained, banded in the owner's colour, four times as long as it is wide, a dark iron keel girder along its
// belly, long cruciform fins edged in the owner's colour reaching well aft, a slim iron gondola close under the forward
// third with the strongroom amidships (a barred window glowing gold: the paymaster's lamp on coin and bullion), twin
// pusher screws on outriggers, a long pennant streaming from the tail. Told from the Transport Dirigible by its
// slimness, its long fins and its gold. The origin is the envelope's axis, flown at meta.fly (3.7).
// `fly`: a fast level glide with a slight yaw wobble, the screws turning. `death`: it noses down burning, shedding gold sparks.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const L = 2.1, R = 0.26, FLY = 3.7, GY = -R - 0.2, GL = 0.66, GZ = 0.3;
// the envelope's radius along its length (t 0 the tail .. 1 the nose): a pointed nose, a long taper aft
const radAt = (t) => R * (t > 0.7 ? Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) ** 0.8 : 0.12 + 0.88 * Math.sin(t / 0.7 * PI / 2) ** 0.7);

export const meta = {
  id: 'courier', name: 'Courier Airship', kind: 'unit', faction: 'syndicate', class: 'medium', radius: 0.95, height: 0.95,
  fly: FLY,
  clips: {
    idle: { dur: 4, loop: true, fps: 15 },
    fly: { dur: 2, loop: true, fps: 15 },
    death: { dur: 2.5, loop: false, fps: 30 },
  },
  drivers: [{ bone: 'rudder', channel: 'steer', axis: [0, 1, 0], rate: 0.5 }],
  channels: ['steer'],
};

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0, sp = clip === 'fly' ? 3 : 1;
  B.body.rotation.y = clip === 'fly' ? 0.02 * Math.sin(phase * TAU) : 0;
  B.body.position.y = 0.03 * Math.sin(t * 1.3);
  for (const S of ['l', 'r']) B['screw_' + S].rotation.z = (S === 'l' ? 1 : -1) * phase * TAU * 6 * sp;
  for (let i = 0; i < 4; i++) B['pen' + i].rotation.y = 0.25 * Math.sin(phase * TAU * 2 - i * 1.1) * (1 + i * 0.3);
  if (clip === 'death') { const f = smooth(phase); B.body.rotation.x = 0.5 * f; B.body.position.y -= 3.2 * f * f; B.body.rotation.z = 0.3 * f; }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // weathered doped linen in the Syndicate's grey, darker patches and stains, the owner's colour in bands
  const dope = C.dope(K, 0x8c8b86), patch = C.dope(K, 0x6e6d68), stain = C.dope(K, 0x55524c);
  const iron = M.plate({ color: 0x24221f, metal: 0.5, rough: 0.6 }), tc = m.paint;
  const gold = M.glow(0xffc040, 2.6, { night: 4.5 }), win = M.lamp(K.PAL.lamp, 0.1, 2), white = M.lamp(0xffffff, 0.3, 3);
  K.bone('body');
  K.bone('rudder', { parent: 'body', pos: [0, 0, -L / 2 + 0.2] });
  for (const [S, sd] of [['l', 1], ['r', -1]]) K.bone('screw_' + S, { parent: 'body', pos: [sd * 0.34, GY + 0.06, GZ - GL / 2 - 0.12] });
  K.bone('pen0', { parent: 'body', pos: [0, R * 0.12 + 0.3, -L / 2] });
  for (let i = 1; i < 4; i++) K.bone('pen' + i, { parent: 'pen' + (i - 1), pos: [0, 0, -0.16] });
  const Bd = C.part(K, 'body', {}, 'body');
  const add = (P, g, mat, t) => P.add(g, mat, { uv: false, ...t });
  // the envelope (a lathe along z), bands in the owner's colour at the nose and along it, the keel girder along its belly
  const prof = []; const n = seg(24, 10);
  for (let i = 0; i <= n; i++) { const t = i / n; prof.push([Math.max(1e-3, radAt(t)), -L / 2 + t * L]); }
  prof[0][0] = 1e-3; prof[n][0] = 1e-3;
  add(Bd, K.lathe(prof, seg(24, 8)), dope, { rot: [PI / 2, 0, 0] });
  for (const t of (L2 ? [0.845] : [0.845, 0.55, 0.25])) add(Bd, K.cyl(radAt(t + 0.015) + 0.006, radAt(t - 0.015) + 0.006, L * 0.03 * (t > 0.8 ? 2 : 1.3), seg(24, 8), true), tc, { rot: [PI / 2, 0, 0], pos: [0, 0, -L / 2 + t * L] });
  // the patches: replaced panels and doped-over repairs on the upper sides, a long stain run down from the valves
  if (!L2) for (const [t, a, w, h, mt] of [[0.62, 0.5, 0.16, 0.2, patch], [0.4, -0.7, 0.12, 0.14, patch], [0.7, -0.2, 0.1, 0.1, patch], [0.45, 0.25, 0.06, 0.34, stain], [0.33, 1.3, 0.14, 0.1, patch]]) {
    const r = radAt(t) + 0.004; add(Bd, C.cbox(K, w, 0.004, h, 0), mt, { pos: [Math.sin(a) * r, Math.cos(a) * r, -L / 2 + t * L], rot: [0, 0, -a] });
  }
  add(Bd, C.cbox(K, 0.05, 0.05, L * 0.8, 0), iron, { pos: [0, -R + 0.01, 0.02] });
  // the fins: long and swept, each a thin plate in the plane through the axis, edged in the owner's colour; the
  // upper and lower pair carry the rudder's hinged after part
  const finPts = (dir, prof, th) => { const [c, sn] = dir, nx = -sn, ny = c, out = []; for (const [r, z] of prof) for (const e of [-th, th]) out.push([c * r + nx * e, sn * r + ny * e, z]); return C.hull(THREE, out); };
  const z0 = -L / 2 + 0.78;
  for (let k = 0; k < 4; k++) {
    const a = k * PI / 2 + PI / 2, dir = [Math.cos(a), Math.sin(a)];
    add(Bd, finPts(dir, [[radAt(0.37) * 0.8, z0], [R + 0.2, z0 - 0.3], [R + 0.24, z0 - 0.62], [radAt(0.05), -L / 2 + 0.05]], 0.006), dope, {});
    add(Bd, finPts(dir, [[R + 0.19, z0 - 0.3], [R + 0.25, z0 - 0.3], [R + 0.25, z0 - 0.64], [R + 0.19, z0 - 0.64]], 0.008), tc, {});
    if (k % 2 === 0) add(C.part(K, 'rudder', {}, 'rd' + k), finPts(dir, [[radAt(0.05), 0.0], [R + 0.1, 0.0], [R + 0.08, -0.2], [radAt(0.02), -0.22]], 0.006), tc, {});
  }
  // the gondola: a slim iron car on struts, windows, the barred strongroom glowing gold, a bow lantern
  const Gd = C.hull(THREE, [[0.11, 0, GL / 2], [-0.11, 0, GL / 2], [0.12, 0, -GL / 2], [-0.12, 0, -GL / 2], [0.1, -0.2, GL / 2 - 0.08], [-0.1, -0.2, GL / 2 - 0.08], [0.1, -0.2, -GL / 2 + 0.05], [-0.1, -0.2, -GL / 2 + 0.05], [0, -0.06, GL / 2 + 0.08]]);
  add(Bd, Gd, iron, { pos: [0, GY + 0.1, GZ] });
  for (const z of [-0.15, 0.15]) for (const sd of [1, -1]) Bd.rod([sd * 0.08, GY + 0.1, GZ + z], [sd * 0.03, -R + 0.01, GZ + z * 1.2], 0.008, m.dark, { seg: 4 });
  for (const sd of [1, -1]) {
    add(Bd, C.cbox(K, 0.01, 0.06, 0.1, 0), gold, { pos: [sd * 0.118, GY, GZ] });
    if (!L2) for (const dz of [-0.03, 0, 0.03]) add(Bd, C.cbox(K, 0.012, 0.07, 0.008, 0), m.brass, { pos: [sd * 0.122, GY, GZ + dz] });
    for (const z of [0.18, -0.15]) add(Bd, C.cbox(K, 0.01, 0.04, 0.06, 0), win, { pos: [sd * 0.116, GY + 0.01, GZ + z] });
    // the outriggers and screws
    Bd.rod([sd * 0.1, GY + 0.04, GZ - GL / 2 + 0.05], [sd * 0.34, GY + 0.06, GZ - GL / 2 - 0.08], 0.01, m.dark, { seg: 4 });
    add(Bd, K.cyl(0.035, 0.03, 0.14, seg(10, 5)), iron, { rot: [PI / 2, 0, 0], pos: [sd * 0.34, GY + 0.06, GZ - GL / 2 - 0.04] });
    const Sc = C.part(K, 'screw_' + (sd > 0 ? 'l' : 'r'), {}, 'sc' + sd);
    for (let b = 0; b < 2; b++) add(Sc, C.cbox(K, 0.03, 0.24, 0.008, 0), m.walnut, { rot: [0, 0.3, b * PI] });
  }
  add(Bd, K.ball(0.025, 6, 4), white, { pos: [0, GY + 0.06, GZ + GL / 2 + 0.06] });
  // the pennant: four segments trailing from the tail
  for (let i = 0; i < 4; i++) add(C.part(K, 'pen' + i, {}, 'p' + i), C.cbox(K, 0.004, 0.06 - i * 0.01, 0.16, 0), tc, { pos: [0, 0, -0.08] });
  K.light({ bone: 'body', pos: [0, GY, GZ], color: 0xffc040, size: 0.7, day: 0.2, night: 1 });
  K.emit('fire', { bone: 'body', pos: [0, 0, 0], rate: { death: 18 }, life: 1.2, size: [0.15, 0.4] });
  // gold sparks streaming off the burning envelope's frame as it goes down
  K.emit('sparks', { bone: 'body', pos: [0, 0.1, 0.3], rate: { death: 24 }, life: 0.9, size: [0.03, 0.03], color: 0xffc040 });
}
