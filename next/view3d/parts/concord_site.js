// Brass Concord parts: the ground round buildings and building sites. The yard ([YARD]: setts, kerbs, the team-colour
// line, cart ruts, drains) and its clutter (crates, barrels, a coal heap, sandbags), the scaffold kit ([SCAFFOLD]:
// standards, ledgers, putlogs, plank decks every lift, braces, a ladder, a gin wheel with its bucket), the site kit
// (footing trenches, string lines, a brick pallet, a mortar tub, a brazier) and the ruins (rubble, a broken wall stub).
// See concord_core.js for the builder conventions.
import { SPEC, part, cbox, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ [YARD]
// A yard of granite setts with a stone kerb round it, the team-colour line painted along the kerb in front of the
// doors, two cart ruts worn in toward the door, and iron drain grates. Lies on y = 0 (a few millimetres proud).
// o: { w (x, 2), d (z, 1.4), kerb (true), line (true: along the +z edge), ruts (x of the rut pair's middle, or false),
// drains ([[x, z], ...]) }.
export function yard(K, bone, o = {}) {
  const P = part(K, bone, o, 'yard'), { THREE, m, lod } = P;
  const w = o.w || 2, d = o.d || 1.4, y = 0.006;
  P.add(new THREE.BoxGeometry(w, y * 2, d), m.setts, { pos: [0, 0, 0], uv: SPEC.uv.setts });
  if (o.kerb !== false) {
    const kw = 0.05, kh = 0.025;
    for (const sz of [-1, 1]) P.add(cbox(K, w + kw, kh, kw, lod === 0 ? 0.004 : 0), m.stone, { pos: [0, kh / 2, sz * (d / 2 + kw / 2)] });
    for (const sx of [-1, 1]) P.add(cbox(K, kw, kh, d, lod === 0 ? 0.004 : 0), m.stone, { pos: [sx * (w / 2 + kw / 2), kh / 2, 0] });
  }
  if (o.line !== false) P.add(new THREE.PlaneGeometry(w - 0.1, 0.035), m.paint, { pos: [0, y + 0.0015, d / 2 - 0.06], rot: [-PI / 2, 0, 0] });
  if (o.ruts !== false && lod < 2) for (const s of [-1, 1]) P.add(new THREE.PlaneGeometry(0.06, d * 0.9), m.soot, { pos: [(o.ruts || 0) + s * 0.16, y + 0.001, 0], rot: [-PI / 2, 0, 0], color: 0x9a9a9a });
  for (const [x, z] of o.drains || [[w * 0.35, d * 0.3]]) {
    P.add(new THREE.BoxGeometry(0.1, 0.004, 0.1), m.dark, { pos: [x, y + 0.002, z] });
    if (lod === 0) for (let i = -2; i <= 2; i++) P.add(new THREE.BoxGeometry(0.008, 0.003, 0.09), m.soot, { pos: [x + i * 0.018, y + 0.0045, z] });
  }
  return P.done();
}

// ================================================================ clutter
// A wooden crate, its boards and battens, stencilled lid; o: { size ([w, h, d], [0.16, 0.12, 0.12]) }.
export function crate(K, bone, o = {}) {
  const P = part(K, bone, o, 'crate'), { THREE, m, lod } = P, [w, h, d] = o.size || [0.16, 0.12, 0.12];
  P.add(new THREE.BoxGeometry(w, h, d), m.wood, { pos: [0, h / 2, 0], uv: SPEC.uv.wood * 2 });
  if (lod < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add(new THREE.BoxGeometry(0.014, h + 0.002, 0.014), m.woodDark, { pos: [sx * (w / 2 - 0.006), h / 2, sz * (d / 2 - 0.006)] });
  if (lod === 0) for (const sz of [-1, 1]) P.add(new THREE.BoxGeometry(w * 0.9, 0.014, 0.004), m.woodDark, { pos: [0, h / 2, sz * (d / 2 + 0.002)], rot: [0, 0, sz * 0.5] });
  return P.done();
}
// An iron-hooped barrel (or o.drum: a steel oil drum with rolled hoops), standing or (o.lying) on its side.
export function barrel(K, bone, o = {}) {
  const P = part(K, bone, o, 'barrel'), { THREE, m, lod } = P, h = o.h || 0.15, r = o.r || 0.055, sg = P.seg(14, 6);
  const rot = o.lying ? [PI / 2, 0, 0] : [0, 0, 0], y0 = o.lying ? r : h / 2;
  if (o.drum) P.add(K.cyl(r, r, h, sg), m.red, { pos: [0, y0, 0], rot });
  else P.add(K.lathe([[r * 0.85, -h / 2], [r, -h * 0.2], [r * 1.02, 0], [r, h * 0.2], [r * 0.85, h / 2], [0, h / 2]], sg), m.oak, { pos: [0, y0, 0], rot, uv: false });
  if (lod < 2) for (const k of (o.drum ? [-0.3, 0.3] : [-0.38, -0.15, 0.15, 0.38])) { const rr = o.drum ? r * 1.02 : r * (1 - Math.abs(k) * 0.35) + 0.002; P.add(new THREE.TorusGeometry(rr, 0.003, 3, sg), m.dark, { pos: [0, y0, 0], rot: o.lying ? [0, 0, 0] : [PI / 2, 0, 0], m: o.lying ? new THREE.Matrix4().makeTranslation(0, 0, k * h) : new THREE.Matrix4().makeTranslation(0, k * h, 0) }); }
  return P.done();
}
// A heap of coal (or o.stone: broken stone; o.sand), a lumpy mound with a few big lumps on it. o: { r (0.25), h (0.14) }.
export function heap(K, bone, o = {}) {
  const P = part(K, bone, o, 'heap'), { THREE, m, lod } = P, r = o.r || 0.25, h = o.h || 0.14;
  const mat = o.stone ? m.fieldstone : o.sand ? K.M.custom({ name: 'sand', color: 0xc8b48a, rough: 1, layer: 'rough', bump: 3 }) : K.M.custom({ name: 'coal', color: 0x202022, rough: 0.55, metal: 0.25, layer: 'rough', bump: 6 });
  const R = K.rng(o.seed || 7), n = P.seg(14, 6), g = new THREE.SphereGeometry(1, n, Math.max(3, n >> 1), 0, TAU, 0, PI / 2), p = g.attributes.position, nz = K.noise2(5, 8);
  for (let i = 0; i < p.count; i++) { const k = 0.85 + nz(p.getX(i) * 3 + 4, p.getZ(i) * 3 + 4) * 0.3; p.setXYZ(i, p.getX(i) * r * k, p.getY(i) * h * k, p.getZ(i) * r * k); }
  g.computeVertexNormals(); P.add(g, mat, { uv: false });
  if (lod === 0) for (let i = 0; i < 10; i++) { const a = R() * TAU, d = R() * r * 0.8, y = h * Math.sqrt(Math.max(0, 1 - (d / r) ** 2)); P.add(new THREE.IcosahedronGeometry(0.02 + R() * 0.02, 0), mat, { pos: [Math.cos(a) * d, y * 0.9, Math.sin(a) * d], rot: [R() * 3, R() * 3, 0] }); }
  return P.done();
}
// A wall of sandbags: rows of stuffed bags along x, each row offset by half a bag. o: { length (0.6), rows (3),
// curve (bend of the line, radians) }.
export function sandbags(K, bone, o = {}) {
  const P = part(K, bone, o, 'sandbags'), { THREE, m, lod } = P, L = o.length || 0.6, rows = o.rows || 3, bw = 0.12, bh = 0.045, bd = 0.07;
  const R = K.rng(o.seed || 3), bag = lod === 2 ? new THREE.BoxGeometry(1, 1, 1) : K.box(1, 1, 1, 0.3);
  if (lod === 2) { P.add(new THREE.BoxGeometry(L, rows * bh, bd), m.canvas, { pos: [0, rows * bh / 2, 0] }); return P.done(); }
  for (let j = 0; j < rows; j++) { const n = Math.round(L / bw) - (j % 2); for (let i = 0; i < n; i++) { const x = -L / 2 + bw * (i + 0.5 + (j % 2) * 0.5); P.add(bag, m.canvas, { pos: [x, bh * (j + 0.5), (R() - 0.5) * 0.01], scale: [bw * 0.98, bh, bd * (1 - j * 0.08)], rot: [0, (R() - 0.5) * 0.1, (R() - 0.5) * 0.06], color: 0xf0e8d8 + Math.round(R() * 6) }); } }
  return P.done();
}

// ================================================================ [SCAFFOLD]
// A putlog scaffold against a wall face (the wall's face at z = 0, the scaffold toward +z): standards (poles) every
// bay, ledgers along each lift, putlogs from the ledgers into the wall, plank decks, cross braces on the face, a ladder
// up the end, and a gin wheel on a pole over the top lift with its rope and bucket. o: { w (along x, 2), h (top lift,
// 1.5), lift (0.5), bay (0.5), out (standards from the wall, 0.25), decks ('all' | number of lifts boarded),
// gin (true) }. bones: bucket (slides y: pose(B, k) hoists it, k 0 ground to 1 top). sockets: deck0.. (a figure's
// place on each lift), gin (the wheel).
export function scaffold(K, bone, o = {}) {
  const P = part(K, bone, o, 'scaffold'), { THREE, m, lod } = P;
  const w = o.w || 2, H = o.h || 1.5, lift = o.lift || 0.5, bay = o.bay || 0.5, out = o.out || 0.25, pr = 0.012;
  const nb = Math.max(1, Math.round(w / bay)), nl = Math.max(1, Math.round(H / lift)), pole = m.woodDark;
  const xs = []; for (let i = 0; i <= nb; i++) xs.push(-w / 2 + w * i / nb);
  for (const x of xs) P.rod([x, 0, out], [x, H + 0.3, out], pr, pole, { seg: P.seg(6, 3) });
  for (let l = 1; l <= nl; l++) {
    const y = l * lift;
    P.rod([xs[0] - 0.05, y, out + 0.015], [xs[nb] + 0.05, y, out + 0.015], pr * 0.9, pole, { seg: P.seg(6, 3) });
    if (lod < 2) for (const x of xs) P.rod([x + 0.02, y + 0.02, out + 0.04], [x + 0.02, y + 0.02, -0.03], pr * 0.8, pole, { seg: 4 });
    // the deck: three planks laid on the putlogs; the top lift has a guard rail and toe board
    const boarded = o.decks === undefined || o.decks === 'all' || l <= o.decks;
    if (boarded) for (let k = 0; k < (lod === 2 ? 1 : 3); k++) P.add(new THREE.BoxGeometry(w + 0.08, 0.012, lod === 2 ? out : out / 3 - 0.008), m.wood, { pos: [0, y + 0.038, lod === 2 ? out / 2 : out / 6 + k * out / 3], uv: SPEC.uv.wood * 2 });
    if (boarded) P.sock('deck' + (l - 1), [w * 0.2, y + 0.044, out * 0.5]);
  }
  if (lod < 2) {
    P.rod([xs[0], H + 0.25, out + 0.015], [xs[nb], H + 0.25, out + 0.015], pr * 0.8, pole, { seg: 4 });
    for (let i = 0; i < nb; i += 2) P.rod([xs[i], 0.05, out + 0.03], [xs[Math.min(nb, i + 2)], Math.min(H, lift * 2.2), out + 0.03], pr * 0.7, pole, { seg: 4 });
  }
  // the ladder up the right end
  if (lod < 2) {
    const lx = xs[nb] + 0.12, lw = 0.1;
    for (const s of [-1, 1]) P.rod([lx + s * lw / 2, 0, out + 0.1], [lx + s * lw / 2, Math.min(H + 0.25, lift * nl + 0.25), out - 0.02], 0.007, m.wood, { seg: 4 });
    for (let y = 0.1; y < lift * nl; y += lod === 0 ? 0.08 : 0.16) { const zz = out + 0.1 - (0.12 * y / (lift * nl + 0.25)); P.rod([lx - lw / 2, y, zz], [lx + lw / 2, y, zz], 0.004, m.wood, { seg: 3 }); }
  }
  // the gin wheel: a pole out over the top, the wheel, the rope down to the bucket
  if (o.gin !== false) {
    const gx = xs[0] + 0.25, gy = H + 0.28, gz = out + 0.35;
    P.rod([gx, gy, out], [gx, gy, gz + 0.04], pr, pole, { seg: P.seg(6, 3) });
    P.add(K.cyl(0.05, 0.05, 0.015, P.seg(12, 6)), m.dark, { pos: [gx, gy - 0.05, gz], rot: [0, 0, PI / 2] });
    const bucket = P.pivot('bucket', [gx, 0.0, gz]);
    P.add(K.cyl(0.045, 0.035, 0.07, P.seg(10, 5)), m.dark, { at: bucket, pos: [0, 0.035, 0] });
    if (lod < 2) P.add(new THREE.TorusGeometry(0.04, 0.003, 3, 8, PI), m.dark, { at: bucket, pos: [0, 0.07, 0] });
    // the rope from the wheel down to the bucket at rest (the bucket's bone carries the rope's lower part: it hangs
    // between the wheel and the bucket wherever the bucket is, scaled by the pose)
    const rope = P.pivot('rope', [gx + 0.05, gy - 0.05, gz]);
    P.add(new THREE.CylinderGeometry(0.003, 0.003, 1, 3, 1, true).translate(0, -0.5, 0), m.rope, { at: rope, scale: [1, gy - 0.16, 1] });
    if (lod < 2) P.rod([gx - 0.05, gy - 0.05, gz], [gx - 0.05, 0.3, gz + 0.1], 0.003, m.rope, { seg: 3, open: true });
    P.sock('gin', [gx, gy - 0.05, gz]);
    return P.done({ pose: (B, k = 0) => { const lift = (gy - 0.2) * K.clamp(k); move.slide(B, bucket.bone, 'y', lift); const sc = B[rope.bone]; if (sc) sc.scale.y = Math.max(0.05, (gy - 0.16 - lift) / (gy - 0.16)); } });
  }
  return P.done();
}

// ================================================================ the site kit
// Things on a building site, by o.what: 'trench' (a footing trench: dark slot with spoil heaped along it; o.w, o.d),
// 'strings' (pegs at the corners of o.w x o.d with string lines between), 'pallet' (bricks stacked on a pallet),
// 'tub' (a mortar tub with a shovel in it), 'brazier' (an iron basket of coals on legs, glowing, with a light and smoke).
export function site(K, bone, o = {}) {
  const what = o.what || 'pallet', P = part(K, bone, o, 'site_' + what), { THREE, m, lod } = P;
  const w = o.w || 1, d = o.d || 0.7;
  if (what === 'trench') {
    for (const [x, z, lx, lz] of [[0, -d / 2, w, 0.1], [0, d / 2, w, 0.1], [-w / 2, 0, 0.1, d], [w / 2, 0, 0.1, d]]) {
      P.add(new THREE.PlaneGeometry(lx, lz), m.soot, { pos: [x, 0.004, z], rot: [-PI / 2, 0, 0] });
      if (lod < 2) P.add(K.box(lx * (lx > lz ? 1 : 0.6) + 0.04, 0.04, lz * (lz > lx ? 1 : 0.6) + 0.04, lod === 0 ? 0.015 : 0), K.M.custom({ name: 'spoil', color: 0x6a5a44, rough: 1, layer: 'rough', bump: 4 }), { pos: [x + (lz > lx ? Math.sign(x) * 0.1 : 0), 0.02, z + (lx > lz ? Math.sign(z) * 0.1 : 0)] });
    }
  } else if (what === 'strings') {
    const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (const [x, z] of c) P.add(new THREE.BoxGeometry(0.015, 0.08, 0.015), m.wood, { pos: [x, 0.04, z] });
    if (lod < 2) for (let i = 0; i < 4; i++) { const [x0, z0] = c[i], [x1, z1] = c[(i + 1) % 4]; P.rod([x0, 0.07, z0], [x1, 0.07, z1], 0.0015, m.clothWhite, { seg: 3, open: true }); }
  } else if (what === 'pallet') {
    P.add(new THREE.BoxGeometry(0.24, 0.025, 0.18), m.wood, { pos: [0, 0.0125, 0] });
    const nh = lod === 2 ? 1 : 4;
    P.add(new THREE.BoxGeometry(0.22, 0.12, 0.16), m.brick, { pos: [0, 0.085, 0], uv: SPEC.uv.brick * 3 });
    if (lod === 0) for (let i = 0; i < nh; i++) P.add(new THREE.BoxGeometry(0.05, 0.016, 0.025), m.brick, { pos: [-0.06 + i * 0.04, 0.153, 0.02 * (i % 2)], rot: [0, i * 0.3, 0] });
  } else if (what === 'tub') {
    P.add(K.lathe([[0, 0], [0.09, 0], [0.11, 0.06], [0.105, 0.06], [0.085, 0.006], [0, 0.006]], P.seg(14, 6)), m.dark);
    P.add(new THREE.CircleGeometry(0.1, P.seg(14, 6)), m.mortar, { pos: [0, 0.045, 0], rot: [-PI / 2, 0, 0] });
    if (lod < 2) { P.rod([0.02, 0.04, 0], [0.12, 0.2, 0.05], 0.006, m.wood, { seg: 4 }); P.add(new THREE.BoxGeometry(0.05, 0.004, 0.06), m.steel, { pos: [0.01, 0.05, -0.01], rot: [0.2, 0.3, 0] }); }
  } else if (what === 'brazier') {
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; P.rod([Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07], [Math.cos(a) * 0.05, 0.12, Math.sin(a) * 0.05], 0.005, m.dark, { seg: 3 }); }
    P.add(K.cyl(0.07, 0.05, 0.08, P.seg(10, 6), true), m.dark, { pos: [0, 0.16, 0], side: 'double' });
    P.add(K.ball(0.055, P.seg(10, 5), P.seg(6, 3)), m.fire, { pos: [0, 0.17, 0], scale: [1, 0.6, 1] });
    P.light([0, 0.24, 0], { color: K.PAL.fire, size: 0.8, day: 0.2, night: 1.2, flicker: 0.6 });
    P.emit('smoke', [0, 0.25, 0], [0, 1, 0], { rate: 1.5, life: 2, size: [0.05, 0.25] });
  }
  return P.done();
}

// ================================================================ ruins
// Rubble: a spill of broken brick, a few stone blocks, a broken beam, scattered over a patch o.r (0.4) across.
export function rubble(K, bone, o = {}) {
  const P = part(K, bone, o, 'rubble'), { THREE, m, lod } = P, r = o.r || 0.4, R = K.rng(o.seed || 11);
  const n = lod === 0 ? 16 : lod === 1 ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, s = 0.03 + R() * 0.05, mat = R() < 0.7 ? m.brick : m.stone;
    P.add(lod > 0 ? new THREE.BoxGeometry(s * 2, s, s * 1.4) : new THREE.DodecahedronGeometry(s, 0), mat, { pos: [Math.cos(a) * d, s * 0.55, Math.sin(a) * d], rot: [0, R() * 3, (R() - 0.5) * 0.3], scale: [1.4, 0.7, 1] });
  }
  if (lod < 2) P.add(new THREE.BoxGeometry(r * 1.3, 0.035, 0.04), m.woodDark, { pos: [0, 0.05, r * 0.2], rot: [0.1, R() * 3, 0.25] });
  if (o.dust !== false) P.add(new THREE.CircleGeometry(r * 1.1, P.seg(16, 6)), K.M.custom({ name: 'dust', color: 0x8a7a66, rough: 1 }), { pos: [0, 0.004, 0], rot: [-PI / 2, 0, 0] });
  return P.done();
}
// A broken wall stub: the wall builder's bay, its top knocked into a ragged line (the height falls and rises at random
// between o.h and o.low), with rubble at its foot. o: { w (1), h (0.5), low (0.15), t, kind }.
export function wallStub(K, bone, o = {}) {
  const P = part(K, bone, o, 'wallStub'), { THREE, m, lod } = P, w = o.w || 1, h = o.h || 0.5, lo = o.low || 0.15, t = o.t || 0.12, R = K.rng(o.seed || 5);
  const n = lod === 0 ? 12 : lod === 1 ? 6 : 3, s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0);
  for (let i = n; i >= 0; i--) { const x = -w / 2 + w * i / n, k = Math.abs(Math.sin(i * 1.7 + (o.seed || 5))); s.lineTo(x, lo + (h - lo) * (0.3 + 0.7 * k) * (0.8 + R() * 0.2)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t);
  P.add(g, o.kind === 'ashlar' ? m.stone : m.brick);
  P.add(cbox(K, w + 0.02, 0.1, t + 0.02, 0), m.stone, { pos: [0, 0.05, -t / 2] });
  P.sub(rubble, P.at([0, 0, 0.15]), { r: Math.min(0.35, w * 0.4) }, 'rubble');
  return P.done();
}
