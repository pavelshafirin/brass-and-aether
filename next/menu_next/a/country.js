// The country round the town, built from fields.js's plan: dry-stone walls (battered, with a coping of stones on
// edge, following the ground) and hedges (laid hawthorn, lumpy and uneven, a gap for a gate), gorse in clumps on the
// moor's edge and broken ground, some in flower, and the streams' water lying in the beds cut for them, catching the
// sky. Everything is instanced; only the walls cast shadows (the hedges' and the gorse's are lost in the grass).
import * as THREE from 'three';
import * as K from '../../view3d_demo/kit.js';
const TAU = Math.PI * 2;
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a wall's piece a tile long (z from -0.5 to 0.5), a unit high: battered faces and a coping of stones on edge
function wallGeo() {
  const S = [[-0.5, 0], [-0.36, 0.78], [-0.3, 0.8], [-0.22, 1], [0.22, 1], [0.3, 0.8], [0.36, 0.78], [0.5, 0]], pos = [], idx = [];
  for (const z of [-0.5, 0.5]) for (const [x, y] of S) pos.push(x, y, z);
  const n = S.length; for (let i = 0; i < n - 1; i++) { const a = i, b = i + 1, c = i + n, d = i + 1 + n; idx.push(a, b, c, b, d, c); }
  // (the ends, for where a wall stops at a gate)
  for (const o of [0, n]) for (let i = 1; i < n - 1; i++) o ? idx.push(o, o + i, o + i + 1) : idx.push(o, o + i + 1, o + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const g2 = g.toNonIndexed(); g2.computeVertexNormals();
  const uv = [], p = g2.attributes.position; for (let i = 0; i < p.count; i++) uv.push(p.getZ(i) + p.getX(i), p.getY(i)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g2;
}
// a lump of hedge or gorse: an icosahedron pushed in and out
export function blobGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, R = rnd(seed);
  const bumps = [...Array(12)].map(() => [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, 0.12 + R() * 0.22]);
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); let k = 0.85; for (const [x, y, z, a] of bumps) k += a * Math.max(0, v.x * x + v.y * y + v.z * z) ** 3; p.setXYZ(i, v.x * k, Math.max(-0.2, v.y * k), v.z * k); }
  // (welded first: unwelded, every facet had its own normal and the lumps read as cut stone, low-poly toys)
  const w = K.BGU.mergeVertices(g.deleteAttribute('normal').deleteAttribute('uv')); w.computeVertexNormals(); return w;
}
// stone and leaf textures: grey-brown gritstone blocks in courses; leaf speckle
function canvas(S, draw) { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; }

export function makeCountry(ctx, F) {
  const H = ctx.heightAt, R = rnd(77), group = new THREE.Group(); group.name = 'country';
  const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  const stoneT = canvas(128, (q, S) => { q.fillStyle = '#8a8478'; q.fillRect(0, 0, S, S); const Rq = rnd(5);
    for (let y = 0; y < S; y += 10 + Rq() * 6) { let x = -Rq() * 20; const h = 9 + Rq() * 6; while (x < S) { const w = 12 + Rq() * 22, v = 95 + Rq() * 70 | 0, gr = Rq() < 0.2 ? 20 : 0;
      q.fillStyle = `rgb(${v},${v - 4 + gr},${v - 12})`; q.fillRect(x + 1, y + 1, w - 2, h - 2); x += w; } } });
  // ---- walls and hedges, each run a dense line half a tile apart: a wall piece every tile, a hedge lump every half
  const walls = [], hedges = [];
  for (const w of F.walls) { const P = w.pts;
    if (w.kind === 'wall') for (let i = 0; i + 2 < P.length; i += 2) { const [x0, z0] = P[i], [x1, z1] = P[i + 2], y0 = H(x0, z0), y1 = H(x1, z1), L = Math.hypot(x1 - x0, z1 - z0);
      walls.push([(x0 + x1) / 2, (y0 + y1) / 2 - 0.04, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), -Math.atan2(y1 - y0, L), L + 0.04]); }
    else for (let i = 0; i < P.length; i += 2) { const [x, z] = P[i]; if (R() > 0.06) hedges.push([x + (R() - 0.5) * 0.15, H(x, z), z + (R() - 0.5) * 0.15]); } }
  { const g = wallGeo(), m = new THREE.MeshStandardMaterial({ map: stoneT, roughness: 0.95, color: 0x9a948a }), im = new THREE.InstancedMesh(g, m, walls.length), c = new THREE.Color();
    walls.forEach(([x, y, z, yaw, pitch, L], i) => { o.position.set(x, y, z); o.rotation.set(pitch, yaw, 0); o.scale.set(0.3, 0.34 + R() * 0.05, L); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      const v = 0.7 + R() * 0.35; im.setColorAt(i, c.setRGB(v, v * (0.97 + R() * 0.05), v * 0.92)); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); }
  // (hedges: hawthorn dark green, some lengths gone brown and thin, a holly darker; gorse olive, some of it in flower)
  const blob = blobGeo(3), leafM = new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff });
  const lumps = (list, colour, scale) => { if (!list.length) return; const im = new THREE.InstancedMesh(blob, leafM, list.length), c = new THREE.Color();
    list.forEach((p, i) => { const [sx, sy, sz] = scale(p); o.position.set(p[0], p[1] + sy * 0.55, p[2]); o.rotation.set(0, R() * TAU, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, colour(p, c)); });
    im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); };
  lumps(hedges, (p, c) => { const k = R(); return k < 0.12 ? c.setRGB(0.16, 0.12, 0.06) : k < 0.2 ? c.setRGB(0.04, 0.07, 0.035) : c.setRGB(0.07 + R() * 0.03, 0.11 + R() * 0.04, 0.045); }, () => [0.48 + R() * 0.14, 0.3 + R() * 0.14, 0.48 + R() * 0.14]);
  // (the gorse is forest.js's: view3d/env's bushes, which read as real scrub where these lumps read as pills)
  const gorse = [];
  lumps(gorse, (p, c) => p[4] && R() < 0.5 ? c.setRGB(0.26, 0.21, 0.035) : c.setRGB(0.055 + R() * 0.025, 0.065 + R() * 0.025, 0.028), (p) => [0.32 * p[3], 0.42 * p[3], 0.32 * p[3]]);
  // ---- the streams: a ribbon on the water in each bed, a little over its floor, dark and glassy so it shows the sky
  { const pos = [], idx = []; let base = 0;
    for (const s of F.streams) { for (let i = 0; i < s.length; i++) { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, [x, z, y, w] = s[i];
        for (const sd of [-1, 1]) pos.push(x - dz / L * w * sd, y + 0.05, z + dx / L * w * sd); }
      for (let i = 0; i < s.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } base += s.length * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x1d2826, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; group.add(mesh); }
  ctx.scene.add(group);
  return { group, walls: walls.length, hedges: hedges.length, gorse: gorse.length };
}
