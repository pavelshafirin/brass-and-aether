// The furniture of the town's open places (plan.js THINGS, P.things): on the square a granite memorial on its steps
// within railings, market stalls with striped covers and their goods, benches, a horse trough, the cabmen's shelter;
// at the camp's head the flagstaff, the cookhouse marquee with its stove and tables, the wagon lines; round the drill
// yard and the parade ground a border of whitewashed stones. Hundreds of small parts in one vertex-coloured mesh (one
// draw call, one shadow call), drawn from every view: from the home view these are what make the square a square.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { codexHit } from './plan.js';

export function makeSquare(ctx, P) {
  const H = ctx.heightAt, VG = [], _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  let R = 0.5; const rnd = () => (R = (R * 9301 + 49297) % 233280 / 233280 + 0.0001, R % 1);
  // a geometry in a thing's own frame (front to +z) put into the world: its place, the thing's yaw, then its own turn
  const put = (g, col, t, lx, ly, lz, yaw = 0, tilt = 0, roll = 0) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); _c.set(col); const n = g.attributes.position.count, cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.94 + rnd() * 0.06; cc.set([_c.r * k, _c.g * k, _c.b * k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    g.applyMatrix4(_m.compose(_p.set(lx, ly, lz), _q.setFromEuler(_e.set(tilt, yaw, roll, 'YXZ')), _s));
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw); g.applyMatrix4(_m.set(c, 0, s, t.x, 0, 1, 0, t.y, -s, 0, c, t.z, 0, 0, 0, 1)); VG.push(g); };
  const box = (t, col, w, h, d, x, y, z, yaw, tilt, roll) => put(new THREE.BoxGeometry(w, h, d), col, t, x, y, z, yaw, tilt, roll);
  const cyl = (t, col, r0, r1, h, x, y, z, seg = 8, tilt = 0, roll = 0) => put(new THREE.CylinderGeometry(r0, r1, h, seg), col, t, x, y, z, 0, tilt, roll);
  const GRANITE = 0x77736c, BRONZE = 0x4d5e48, IRON = 0x1d1e20, WOOD = 0x5e432c, PALE = 0x8a7a62, CANVAS = 0xc9bfa5;
  const B = {
    memorial(t) {
      // (grey granite a works town's soot has weathered, darkest on the cap: pale, it stood out of the square like a
      // plaster model)
      // three granite steps, the pedestal with its cornice and a bronze plaque each side, the tapering shaft and its cap
      [[1.6, 0], [1.3, 0.12], [1.0, 0.24]].forEach(([w, y]) => box(t, GRANITE, w, 0.12, w, 0, y + 0.06, 0));
      box(t, 0x817c74, 0.72, 0.9, 0.72, 0, 0.36 + 0.45, 0); box(t, GRANITE, 0.84, 0.09, 0.84, 0, 1.3, 0); box(t, GRANITE, 0.8, 0.08, 0.8, 0, 0.4, 0);
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; box(t, BRONZE, 0.4, 0.3, 0.02, Math.sin(a) * 0.37, 0.85, Math.cos(a) * 0.37, a); }
      put(new THREE.CylinderGeometry(0.15, 0.26, 2.0, 4, 1).rotateY(Math.PI / 4), 0x847f77, t, 0, 1.35 + 1.0, 0);
      put(new THREE.ConeGeometry(0.16, 0.24, 4).rotateY(Math.PI / 4), 0x67635d, t, 0, 3.47, 0);
      // the railings round it: square iron bars with a top rail, a gate on the north
      const r = 0.85;
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
        for (let u = -r; u < r - 0.01; u += 0.12) { if (k === 2 && Math.abs(u) < 0.22) continue; box(t, IRON, 0.018, 0.5, 0.018, c * u + s * r, 0.25, -s * u + c * r); }
        box(t, IRON, 2 * r, 0.025, 0.025, s * r, 0.46, c * r, a); box(t, IRON, 2 * r, 0.02, 0.02, s * r, 0.1, c * r, a); }
      for (const [x, z] of [[r, r], [r, -r], [-r, r], [-r, -r]]) box(t, IRON, 0.05, 0.6, 0.05, x, 0.3, z);
    },
    stall(t) {
      const cols = [[0x8a3a30, 0xd8ccb0], [0x3c5a3a, 0xd8ccb0], [0x4a5a6c, 0xdcd2bc]][t.c || 0], w = 1.1, d = 0.75;
      for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) box(t, WOOD, 0.035, z > 0 ? 0.95 : 1.15, 0.035, x, (z > 0 ? 0.95 : 1.15) / 2, z);
      // the counter on its trestles, the goods on it in their baskets and crates, more under it
      box(t, PALE, w - 0.05, 0.05, 0.5, 0, 0.55, 0.08); for (const x of [-0.4, 0.4]) box(t, WOOD, 0.04, 0.53, 0.42, x, 0.27, 0.08);
      const GOODS = [0x8a2a1c, 0x5a7a34, 0x8a6a40, 0xc0741c, 0x6a3a5a, 0xb8a040];
      for (let i = 0; i < 6; i++) { const x = -0.45 + i * 0.18, c = GOODS[(i + (t.c || 0) * 2) % GOODS.length]; box(t, 0x7a5a38, 0.16, 0.06, 0.2, x, 0.605, 0.12); box(t, c, 0.14, 0.04, 0.17, x, 0.655, 0.12); }
      for (let i = 0; i < 3; i++) box(t, 0x6a4e30, 0.22, 0.16, 0.18, -0.35 + i * 0.3, 0.08, -0.2 + rnd() * 0.1, rnd() * 0.3);
      // the cover: canvas in stripes from the back's height down to the front, a valance along the front
      const n = 8, sw = (w + 0.12) / n, slope = Math.atan2(0.2, d + 0.1);
      for (let i = 0; i < n; i++) { box(t, cols[i % 2], sw, 0.012, d + 0.16, -w / 2 - 0.06 + sw * (i + 0.5), 1.05, 0, 0, slope); box(t, cols[i % 2], sw, 0.12, 0.01, -w / 2 - 0.06 + sw * (i + 0.5), 0.9, d / 2 + 0.08); }
    },
    bench(t) {
      for (const x of [-0.36, 0.36]) { box(t, IRON, 0.035, 0.24, 0.3, x, 0.12, 0); box(t, IRON, 0.035, 0.26, 0.04, x, 0.36, -0.13, 0, -0.2); }
      for (let i = 0; i < 3; i++) box(t, WOOD, 0.8, 0.02, 0.07, 0, 0.245, -0.09 + i * 0.085);
      for (let i = 0; i < 2; i++) box(t, WOOD, 0.8, 0.07, 0.02, 0, 0.33 + i * 0.1, -0.13 - i * 0.02, 0, -0.2);
    },
    trough(t) { box(t, 0x857f74, 1.0, 0.36, 0.4, 0, 0.18, 0); box(t, 0x2a343a, 0.9, 0.02, 0.3, 0, 0.33, 0); box(t, 0x857f74, 0.12, 0.6, 0.12, 0.38, 0.3, -0.24); box(t, IRON, 0.03, 0.03, 0.12, 0.38, 0.5, -0.16); },
    shelter(t) {
      // a cabmen's shelter: a green-painted timber hut on wheels' worth of size, windows all round, a stove pipe
      const w = 0.75, d = 1.25, h = 0.95, G = 0x2c4632;
      box(t, G, w, h, d, 0, h / 2, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(t, 0x7a8a84, 0.01, 0.24, 0.24, s * (w / 2 + 0.003), 0.62, -0.38 + i * 0.38);
      box(t, 0x7a8a84, 0.22, 0.24, 0.01, 0.15, 0.62, d / 2 + 0.003); box(t, 0x22201c, 0.22, 0.55, 0.012, -0.17, 0.3, d / 2 + 0.003);
      for (const s of [-1, 1]) box(t, 0x3a3a3e, w / 2 + 0.14, 0.03, d + 0.16, s * (w / 4 + 0.05), h + 0.11, 0, 0, 0, -s * 0.5);
      cyl(t, IRON, 0.03, 0.03, 0.45, 0.15, h + 0.35, -0.35);
    },
    flagstaff(t) {
      box(t, 0x8a8680, 0.5, 0.12, 0.5, 0, 0.06, 0); cyl(t, 0xd8d4c8, 0.035, 0.055, 4.0, 0, 2.1, 0, 8);
      box(t, 0xd8d4c8, 0.9, 0.03, 0.03, 0, 3.3, 0); cyl(t, 0xb8a040, 0.06, 0.06, 0.08, 0, 4.13, 0, 8);
      // the colours hoisted, hanging slack in the light wind
      for (let i = 0; i < 4; i++) box(t, i % 2 ? 0x2a3a5c : 0x34446a, 0.006, 0.36, 0.14, 0.04, 3.78, 0.07 + i * 0.13, 0, 0, (i % 2 ? 0.08 : -0.06));
    },
    marquee(t) {
      // the cookhouse: a long ridge tent open on its front, the stove and its pipe inside, trestle tables and dixies
      const w = 2.9, d = 1.5, h = 0.6, rh = 0.55;
      box(t, CANVAS, w, h, 0.02, 0, h / 2, -d / 2); for (const s of [-1, 1]) box(t, CANVAS, 0.02, h, d, s * w / 2, h / 2, 0);
      const sl = Math.atan2(rh, d / 2), L = Math.hypot(rh, d / 2) + 0.06;
      for (const s of [-1, 1]) box(t, 0xbab094, w + 0.1, 0.015, L, 0, h + rh / 2, s * d / 4, 0, s * sl);
      for (const s of [-1, 1]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -d / 2, 0, 0, d / 2, 0, rh, 0], 3)); g.computeVertexNormals(); put(g, CANVAS, t, s * w / 2, h, 0); }
      for (const x of [-1.1, 0, 1.1]) box(t, WOOD, 0.04, h + rh, 0.04, x, (h + rh) / 2, 0);
      box(t, 0x2a2a2c, 0.55, 0.35, 0.4, -0.9, 0.175, -0.35); cyl(t, IRON, 0.035, 0.035, 1.1, -0.9, 0.9, -0.45);
      for (const x of [0.1, 0.9]) { box(t, PALE, 0.7, 0.04, 0.32, x, 0.42, 0.25); for (const u of [-0.28, 0.28]) box(t, WOOD, 0.03, 0.4, 0.28, x + u, 0.2, 0.25); }
      for (let i = 0; i < 4; i++) cyl(t, 0x1c1c1e, 0.07, 0.07, 0.12, -0.45 + i * 0.16, 0.06, 0.55, 10);
    },
    wagonlines(t) {
      // two general service wagons under their tilts, poles down, a hay stack and the water trough
      for (const x of [-1.3, 0.1]) {
        box(t, 0x3a4632, 1.0, 0.22, 0.55, x, 0.42, 0); put(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0xb3a98c, t, x, 0.53, 0);
        for (const u of [-0.35, 0.35]) for (const s of [-1, 1]) cyl(t, 0x2a2418, 0.2, 0.2, 0.04, x + u, 0.2, s * 0.3, 12, Math.PI / 2);
        box(t, WOOD, 0.9, 0.04, 0.04, x + 0.95, 0.06, 0, 0, 0, 0.05);
      }
      for (let i = 0; i < 6; i++) box(t, 0xb8a466, 0.34, 0.2, 0.22, 1.4 + (i % 3) * 0.36 - 0.36, 0.1 + Math.floor(i / 3) * 0.2, -0.1);
      box(t, 0x5a4430, 0.8, 0.22, 0.3, 1.5, 0.11, 0.35); box(t, 0x2a343a, 0.72, 0.01, 0.22, 1.5, 0.215, 0.35);
    },
  };
  for (const t of P.things || []) if (B[t.kind]) B[t.kind]({ ...t, y: H(t.x, t.z) });
  // whitewashed stones edging the drill yard and the parade ground, a gap wherever a road or path comes in
  for (const id of ['drill', 'parade']) { const q = P.reserves.find((r) => r.id === id); if (!q) continue;
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      const x0 = q.x + ax * q.w / 2, z0 = q.z + az * q.d / 2, x1 = q.x + bx * q.w / 2, z1 = q.z + bz * q.d / 2, L = Math.hypot(x1 - x0, z1 - z0);
      for (let s = 0; s < L; s += 0.55) { const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; if (P.roadGap(x, z) < 0.4) continue;
        // (field stones, not bricks: each a rough lump (its corners pulled in or out by where they are, so the faces still
        // meet) of its own size and turn, bedded a third into the ground, its limewash
        // old and grey-cream with the odd one gone dull: as clean white boxes in one even row, seen close from the Codex
        // behind a Rifleman, they read as a toy's building blocks)
        const w = 0.17 + rnd() * 0.08, h = 0.08 + rnd() * 0.05, d = 0.14 + rnd() * 0.07, g = new THREE.DodecahedronGeometry(0.5, 0), p = g.attributes.position;
        const sd = rnd() * 100; for (let i = 0; i < p.count; i++) { const hsh = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + sd) * 43758.5, k = 0.85 + (hsh - Math.floor(hsh)) * 0.3; p.setXYZ(i, p.getX(i) * w * k, p.getY(i) * h * k, p.getZ(i) * d * k); } g.computeVertexNormals();
        const lime = rnd() < 0.15 ? 0x9d978a : rnd() < 0.5 ? 0xbfb8a8 : 0xcdc6b4;
        put(g, lime, { x, y: H(x, z), z, yaw: Math.atan2(x1 - x0, z1 - z0) }, (rnd() - 0.5) * 0.08, h * 0.15, 0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3); } } }
  // the chapel's churchyard: headstones in rows facing east on the free ground round it, some leaning, a few crosses
  // and a chest tomb, lichen-grey and dark with age (never inside a road, a lot, a Codex circle)
  { const ch = (P.pieces || []).find((p) => p.id === 'chapel');
    if (ch) for (let gx = -5; gx <= 5; gx += 0.62) for (let gz = -5.5; gz <= 5.5; gz += 0.9) {
      const x = ch.x + gx + (rnd() - 0.5) * 0.12, z = ch.z + gz + (rnd() - 0.5) * 0.1; if (Math.abs(gx) < ch.d / 2 + 0.5 && Math.abs(gz) < ch.w / 2 + 0.5) continue;
      if (rnd() < 0.25 || P.roadGap(x, z, { pave: true }) < 0.35 || !P.freeOfBlocks(x, z, 0.35) || P.reserved(x, z) || codexHit(x, z, 0.3)) continue;
      const t = { x, y: H(x, z), z, yaw: Math.PI / 2 + (rnd() - 0.5) * 0.15 }, q = rnd(), c = [0x8a8a84, 0x6e6c66, 0x9a968c, 0x5a5a56][(rnd() * 4) | 0], lean = (rnd() - 0.5) * (rnd() < 0.3 ? 0.4 : 0.08);
      if (q < 0.1) { box(t, c, 0.36, 0.22, 0.6, 0, 0.11, 0); box(t, c, 0.4, 0.04, 0.64, 0, 0.24, 0); }
      else if (q < 0.25) { box(t, c, 0.05, 0.42, 0.05, 0, 0.21, 0, 0, lean); box(t, c, 0.05, 0.05, 0.22, 0, 0.32, 0, 0, lean); }
      else box(t, c, 0.06, 0.26 + rnd() * 0.18, 0.26, 0, 0.14, 0, 0, lean); } }
  const group = new THREE.Group(); group.name = 'square';
  if (VG.length) { const m = new THREE.Mesh(mergeGeometries(VG, false), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = true; m.name = 'square things'; group.add(m); }
  // the cookhouse stove's smoke, thin and grey
  const ck = (P.things || []).find((t) => t.kind === 'marquee'); if (ck && ctx.smoke) { const c = Math.cos(ck.yaw), s = Math.sin(ck.yaw), lx = -0.9, lz = -0.45; ctx.smoke.add(ck.x + lx * c + lz * s, H(ck.x, ck.z) + 1.5, ck.z - lx * s + lz * c, { rate: 1, life: 8, rise: 0.3, size: [0.06, 0.9], spread: 0.06, dark: 0.7, alpha: 0.12 }); }
  return { group };
}
