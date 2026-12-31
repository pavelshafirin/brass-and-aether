// What stands on the ground and holds it together: kerbstones along the pavements, the stone quay by the bridge with
// its mooring rings and bollards, duckboards across the camp's mud, manhole covers and drains in the streets, washing
// lines across the yards, and the pools of lamplight the street and house lamps throw on the setts (additive discs,
// stronger as night comes, so a wet street shines). All static: merged by material (merge.js) into a few draw calls.
import * as THREE from 'three';
import { mergeStaticSliced } from './merge.js';
import { bakeTex } from './bake.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { riverX, riverW, SITE, WATER_Y } from './layout.js';
import { PAVE, SHELF, FRONT } from './streets.js';
import { makeWires } from './wires.js';

// (async: between its parts, whenever 40 ms have gone, the page gets a frame; the menu's interface is up meanwhile)
export async function makeFurnish(ctx, city) {
  const pause = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  let tS = performance.now(); const slice = async () => { if (performance.now() - tS > 40) { await pause(); tS = performance.now(); } };
  const { heightAt: H } = ctx, group = new THREE.Group(); group.name = 'furnish';
  const R = rng(321);
  const stone = new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 0.88 }), kerb = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.55, metalness: 0.6 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.9 });
  // dressed and rubble stone for plinths and retaining walls, and brick for the yard walls: textures painted on the GPU
  // and laid on in world space (triplanar), so a wall of any length or height shows true-sized stones, with the stone's
  // own shading as its bump
  const stoneT = ctx.renderer ? bakeTex(ctx.renderer, 512, `vec2 p = uv * vec2(6.0, 12.0); float row = floor(p.y); p.x += hp(vec2(row, 7.0), 12.0) * 0.8 + mod(row, 2.0) * 0.5;
      vec2 f = fract(p), id = floor(p); float e = min(min(f.x, 1.0 - f.x) * 1.4, min(f.y, 1.0 - f.y)), st = sm(0.02, 0.1, e), h = hp(mod(id, vec2(6.0, 12.0)), 61.0), n = pf(uv, 32.0, 4);
      vec3 sc = mix(vec3(0.42, 0.39, 0.35), vec3(0.58, 0.54, 0.47), h) * (0.75 + n * 0.45); sc = mix(sc, vec3(0.27, 0.31, 0.2), sm(0.62, 0.8, pf(uv + 0.3, 8.0, 3)) * 0.6);
      c = vec4(mix(vec3(0.16, 0.15, 0.14), sc, st), 1.0);`) : null;
  const brickT = ctx.renderer ? bakeTex(ctx.renderer, 512, `vec2 p = uv * vec2(8.0, 24.0); float row = floor(p.y); p.x += mod(row, 2.0) * 0.5; vec2 f = fract(p), id = floor(p);
      float e = min(min(f.x, 1.0 - f.x) * 3.0, min(f.y, 1.0 - f.y)), st = sm(0.05, 0.16, e), h = hp(mod(id, vec2(8.0, 24.0)), 61.0), n = pf(uv, 32.0, 3);
      vec3 bc = mix(vec3(0.42, 0.2, 0.13), vec3(0.58, 0.32, 0.2), h) * (0.8 + n * 0.35); if (h > 0.9) bc *= 0.6;
      c = vec4(mix(vec3(0.42, 0.4, 0.36), bc, st) * mix(1.0, 0.55, sm(0.55, 0.85, pf(uv + 0.6, 4.0, 3))), 1.0);`) : null;
  const triplanar = (m, tex, k) => { if (!tex) return m; m.map = tex; m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW, vTN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW, vTN;').replace('#include <map_fragment>', `vec3 bw = pow(abs(vTN), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
        vec4 sampledDiffuseColor = texture2D(map, vTW.zy * ${k.toFixed(3)}) * bw.x + texture2D(map, vTW.xy * ${k.toFixed(3)}) * bw.z + texture2D(map, vTW.xz * ${k.toFixed(3)}) * bw.y;
        diffuseColor *= sampledDiffuseColor;`); };
    m.customProgramCacheKey = () => 'tri' + k; return m; };
  const plinthM = triplanar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), stoneT, 0.45);
  const brick = triplanar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, vertexColors: true }), brickT, 0.9), slate = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.75 });
  const dryM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide });
  const LINES = [];
  const box = (m, w, h, d, x, y, z, yaw = 0, cast = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = yaw; o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  // a brick box with its own shade of brick (old walls are never one colour)
  const bbox = (w, h, d, x, y, z, yaw) => { const o = box(brick, w, h, d, x, y, z, yaw); const g = o.geometry, n = g.attributes.position.count, cc = new THREE.Color().setHSL(0.03 + R() * 0.03, 0.35 + R() * 0.15, 0.22 + R() * 0.1), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.9 + R() * 0.1; col.set([cc.r * k, cc.g * k, cc.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return o; };
  const rope = new THREE.MeshStandardMaterial({ color: 0x8a7e68, roughness: 1 });
  const WASH = [0xe8e2d4, 0xd8d0c0, 0xc8d4dc, 0x9aa8c0, 0xb84a3a, 0xe0d0a0, 0x7a8a6a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide }));
  // every row on a plinth of dressed stone down to the ground (the street is levelled, the hill under the back is
  // not), a step at the front; behind it the yards: a back wall with a gate, party walls between the houses, and in
  // each yard a privy or a coal store against the back wall
  await slice();
  for (const r of city.rows) {
    if (!r.hx) continue; const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), P = (u, v) => [r.x + u * c + v * sn, r.z - u * sn + v * c];
    const y0 = r.y + 0.03, foot = Math.min(r.lo, y0) - 0.35, ph = y0 + 0.1 - foot;
    box(plinthM, 2 * r.hx + 0.08, ph, 2 * r.hz + 0.08, r.x, foot + ph / 2, r.z, r.yaw);
    { const [x, z] = P(0, r.hz + 0.1); box(plinthM, 2 * r.hx, 0.07, 0.2, x, y0 + 0.0, z, r.yaw, false); }
    const W = 1.1 * 1.15, n = Math.max(1, Math.round(2 * r.hx / W)), yd = 1.25, vb = -r.hz - yd;
    for (let i = 0; i < n; i++) { const u0 = -r.hx + i * 2 * r.hx / n, u1 = u0 + 2 * r.hx / n, um = (u0 + u1) / 2;
      // the back wall of this yard, with a gate in it
      for (const [a, b] of [[u0, um - 0.2], [um + 0.2, u1]]) { const [x, z] = P((a + b) / 2, vb), g = H(x, z); bbox(b - a, 0.5, 0.1, x, g + 0.2, z, r.yaw); }
      // the party wall
      if (i > 0) { const [x, z] = P(u0, -r.hz - yd / 2), g = Math.min(H(x, z), y0); bbox(0.08, 0.45, yd, x, g + 0.2, z, r.yaw); }
      // privy or coal store in the yard's far corner: a little brick shed with a slate lean-to roof
      if (R() < 0.75) { const uu = (i % 2 ? u1 - 0.3 : u0 + 0.3), [x, z] = P(uu, vb + 0.27), g = H(x, z), h = 0.55 + R() * 0.1;
        bbox(0.48, h, 0.42, x, g + h / 2, z, r.yaw); const ro = box(slate, 0.56, 0.04, 0.5, x, g + h + 0.03, z, r.yaw); ro.rotation.set(0, r.yaw, 0); ro.rotateX(-0.25); }
      // washing out in some yards: a line from the back wall to the house, sheets and shirts pegged along it
      if (R() < 0.3) { const [x0, z0] = P(um, vb + 0.05), [x1, z1] = P(um + (R() - 0.5) * 0.3, -r.hz - 0.05), gy = Math.min(H(x0, z0), y0) + 1.05, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
        LINES.push(x0, gy, z0, x1, gy, z1);
        for (let k = 0, d = 0.12; k < 6 && d < L - 0.15; k++) { const w = 0.12 + R() * 0.2, x = x0 + (x1 - x0) * (d + w / 2) / L, z = z0 + (z1 - z0) * (d + w / 2) / L, c = WASH[(R() * WASH.length) | 0];
          const o = box(c, 0.006, 0.14 + R() * 0.16, w, x, gy - 0.1, z, yaw + (R() - 0.5) * 0.15, true); o.position.y = gy - o.geometry.parameters.height / 2; d += w + 0.04; } }
    }
  }
  // retaining walls: each street stands on a shelf cut into the hill (streets.js); where the shelf ends, a wall of
  // rough stone holds the bank above it, or drops to the bank below, so the hill steps up in walls, not in raw slopes
  await slice();
  for (const S of city.streets || []) { if (S.flat) continue;
    for (let i = 0; i < S.pts.length; i += 2) { const p = S.pts[i], nx = p.tz, nz = -p.tx;
      for (const sd of [-1, 1]) { const x = p.x + sd * nx * (SHELF + 0.15), z = p.z + sd * nz * (SHELF + 0.15), yb = H(p.x + sd * nx * (SHELF + 1.3), p.z + sd * nz * (SHELF + 1.3));
        const lo = Math.min(p.y, yb) - 0.3, hi = Math.max(p.y, yb) + 0.3; if (hi - lo < 0.9) continue;
        const o = box(plinthM, 0.35, hi - lo, 1.04, x, (lo + hi) / 2, z, Math.atan2(nx, nz) + Math.PI / 2); o.castShadow = false;
        // a buttress every few yards on the low side, battered back toward the top, and a coping along the top
        const up = p.y > yb ? -sd : sd;   // (the buttress stands on the low ground, against the wall's face)
        if (i % 8 === 0) { const bx = x - up * nx * 0.32, bz = z - up * nz * 0.32, bo = box(plinthM, 0.35, (hi - lo) * 0.85, 0.45, bx, lo + (hi - lo) * 0.42, bz, Math.atan2(nx, nz) + Math.PI / 2); bo.rotation.z = 0; }
        box(plinthM, 0.45, 0.08, 1.04, x, hi + 0.04, z, Math.atan2(nx, nz) + Math.PI / 2, false); } } }
  // drystone walls: field boundaries on the valley floor along the railway, and up the slope between the line and the
  // cliff foot; rough stones of every size laid in courses with throughs and a row of copes on edge
  const wallPts = [], segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
  const dry = (pts) => { for (const p of pts) wallPts.push(p); for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    for (let d = 0; d < L; d += 0.28) { const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L, g = H(x, z);
      for (let c = 0; c < 3; c++) { const w = 0.22 + R() * 0.12, h = 0.12 + R() * 0.06, o = box(dryM, 0.34 - c * 0.07, h, w, x + (R() - 0.5) * 0.04, g + 0.06 + c * 0.13 + h / 2 - 0.05, z, yaw + (R() - 0.5) * 0.2, c === 0);
        const cc = new THREE.Color().setHSL(0.08 + R() * 0.05, 0.1 + R() * 0.08, 0.07 + R() * 0.06), n = o.geometry.attributes.position.count, col = new Float32Array(n * 3); for (let q = 0; q < n; q++) col.set([cc.r, cc.g, cc.b], q * 3); o.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      const co = box(dryM, 0.1, 0.16, 0.3, x, g + 0.47, z, yaw + Math.PI / 2 + (R() - 0.5) * 0.3, false); const n = co.geometry.attributes.position.count, cc2 = new THREE.Color().setHSL(0.09, 0.1, 0.05 + R() * 0.03), col = new Float32Array(n * 3); for (let q = 0; q < n; q++) col.set([cc2.r, cc2.g, cc2.b], q * 3); co.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); } } };
  const railX = (z) => { const r = ctx.PATHS && ctx.PATHS.rail; if (!r) return -11; let b = r[0]; for (const p of r) if (Math.abs(p.z - z) < Math.abs(b.z - z)) b = p; return b.x; };
  await slice();
  { const line = []; for (let z = -60; z <= 100; z += 2) { if (Math.abs(z - SITE.bridge.z) < 6 || Math.abs(z - SITE.pithead.z) < 9) { if (line.length > 1) dry(line); line.length = 0; continue; } line.push([railX(z) + 2.6, z]); } if (line.length > 1) dry(line); }
  // the goods siding beside the main line below the pithead: sleepers and rails (city.js puts the wagons and the coal on it)
  for (let z = -52; z <= -36; z += 0.45) { const x = railX(z) - 2.3; box(wood, 1.0, 0.06, 0.16, x, H(x, z) + 0.03, z, 0, false); }
  for (const sd of [-0.3, 0.3]) for (let z = -52; z < -36; z += 1) { const x = railX(z + 0.5) - 2.3 + sd; box(iron, 0.05, 0.07, 1.0, x, H(x, z + 0.5) + 0.09, z + 0.5, 0, false); }
  for (const z of [-64, -44, 46, 62, 84]) { const x0 = railX(z) - 2.4, pts = []; for (let x = x0; x > x0 - 9; x -= 1.5) pts.push([x, z + (R() - 0.5) * 0.4]); dry(pts); }
  // the allotments' fences: posts and two rails round each plot (ground.js chose them), a gap for the gate
  await slice();
  for (const a of city.allot || []) { const c = Math.cos(a.yaw), sn = Math.sin(a.yaw), P = (u, v) => [a.x + u * c + v * sn, a.z - u * sn + v * c];
    const edge = [[-a.w / 2, -a.d / 2], [a.w / 2, -a.d / 2], [a.w / 2, a.d / 2], [-a.w / 2, a.d / 2], [-a.w / 2, -a.d / 2]];
    for (let e = 0; e < 4; e++) { const [u0, v0] = edge[e], [u1, v1] = edge[e + 1], L = Math.hypot(u1 - u0, v1 - v0);
      for (let k = 0; k <= L; k += 0.9) { if (e === 0 && Math.abs(k - L / 2) < 0.5) continue; const [x, z] = P(u0 + (u1 - u0) * k / L, v0 + (v1 - v0) * k / L); box(wood, 0.05, 0.5, 0.05, x, H(x, z) + 0.22, z, 0); }
      for (const hh of [0.18, 0.38]) for (let k = 0; k < L; k += 0.9) { if (e === 0 && Math.abs(k + 0.45 - L / 2) < 0.5) continue; const kk = Math.min(k + 0.9, L), [x, z] = P(u0 + (u1 - u0) * (k + kk) / 2 / L, v0 + (v1 - v0) * (k + kk) / 2 / L);
        box(wood, kk - k, 0.035, 0.03, x, H(x, z) + hh, z, a.yaw + (e % 2 ? Math.PI / 2 : 0), false); } } }
  // gorse and bramble over the west bank's slopes (the talus under the cliff, the banks between the town's levels, the
  // cuttings): too steep to graze or build on, not so steep it is bare rock. Each clump a lumpy mound of small facets,
  // gorse dark green flecked with yellow flower, bramble darker and redder; instanced, two draw calls for thousands,
  // drawn at every distance (a bare slope reads as unfinished)
  await slice();
  { const built = new Set(); for (const r of city.rows) for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) built.add(Math.round(r.x / 1.4 + dx) + ',' + Math.round(r.z / 1.4 + dz));
    // (in clusters: a seed where the bank is broken, then a handful of clumps round it; more along the drystone walls,
    // where the plough never went; none on a footpath)
    const spots = [], foot = (ctx.PATHS && ctx.PATHS.foot) || [], onFoot = (x, z) => foot.some((pl) => pl.some(([px, pz], i) => i && segD(x, z, pl[i - 1][0], pl[i - 1][1], px, pz) < 0.7));
    const okAt = (x, z) => { const sl = Math.hypot(H(x + 0.5, z) - H(x - 0.5, z), H(x, z + 0.5) - H(x, z - 0.5)); return sl > 0.22 && sl < 1.6 && x < riverX(z) - riverW(z) - 1 && !built.has(Math.round(x / 1.4) + ',' + Math.round(z / 1.4)) && !onFoot(x, z); };
    for (let z = -110; z < 100; z += 3.2) for (let x = -108; x < 2; x += 3.2) { if (R() < 0.45) continue; const cx = x + (R() - 0.5) * 3, cz = z + (R() - 0.5) * 3; if (!okAt(cx, cz)) continue;
      const n = 2 + ((R() * 7) | 0), fl = R() < 0.65; for (let k = 0; k < n; k++) { const a = R() * 6.3, r = R() * 1.8, x2 = cx + Math.cos(a) * r, z2 = cz + Math.sin(a) * r; if (okAt(x2, z2)) spots.push([x2, z2, fl]); } }
    for (const [x, z] of wallPts) if (R() < 0.3) { const x2 = x + (R() - 0.5) * 1.2, z2 = z + (R() - 0.5) * 1.2; if (!onFoot(x2, z2)) spots.push([x2, z2, R() < 0.5]); }
    for (const fl of [true, false]) { const S = spots.filter((p) => p[2] === fl); if (!S.length) continue;
      // (a clump: three overlapping lumps, smooth-shaded, the colour broken up; gorse's flowers on its sunlit tops)
      const parts = [[0, 0, 0, 1], [0.55, -0.1, 0.25, 0.7], [-0.45, -0.1, -0.3, 0.75]].map(([ox, oy, oz, sc], pi) => { const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.78 + 0.4 * Math.abs(Math.sin(x * 6.1 + pi * 2 + 1.3) * Math.cos(z * 5.3 + y * 4.7));
          P.setXYZ(i, ox + x * k * sc, oy + Math.max(-0.25, y) * k * sc * 0.7, oz + z * k * sc); } g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g); });
      const geo = mergeGeometries(parts), P = geo.attributes.position, col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), h = Math.sin(P.getX(i) * 12.9 + P.getZ(i) * 7.1) * 0.5 + 0.5, sh = 0.5 + 0.5 * Math.min(1, (y + 0.3) / 0.9), f = fl && y > 0.25 && ((i * 7919) % 11 === 0);
        col.set(f ? [0.5, 0.38, 0.03] : fl ? [(0.03 + 0.03 * h) * sh, (0.06 + 0.03 * h) * sh, 0.02 * sh] : [(0.06 + 0.03 * h) * sh, (0.04 + 0.02 * h) * sh, 0.03 * sh], i * 3); }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
      // (the flattened bottoms leave triangles of no area, whose normals come out NaN: one NaN pixel and the bloom
      // spreads it over the whole picture, so they point up instead)
      { const N = geo.attributes.normal; for (let i = 0; i < N.count; i++) if (!(Math.abs(N.getX(i)) + Math.abs(N.getY(i)) + Math.abs(N.getZ(i)) > 0.5)) N.setXYZ(i, 0, 1, 0); }
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), S.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      S.forEach(([x, z], i) => { const w = 0.18 + R() * R() * 1.0; m4.compose(new THREE.Vector3(x, H(x, z) - 0.03, z), q.setFromEuler(e.set((R() - 0.5) * 0.3, R() * 6.3, (R() - 0.5) * 0.3)), new THREE.Vector3(w * (0.6 + R() * 0.9), w * (0.5 + R() * 0.7), w * (0.6 + R() * 0.9))); im.setMatrixAt(i, m4); });
      im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.name = fl ? 'gorse' : 'bramble'; group.add(im); } }
  // the weather on the houses' faces, a see-through layer laid over each front and back: soot from the stacks thick
  // under the eaves and running down in ragged tongues, rising damp green-black at the foot, rain streaks run from
  // the sills; each house its own stretch of the pattern. (The houses' walls are a handful of flat faces each, too
  // few points to carry it in their own colours.)
  const weatherT = ctx.renderer ? bakeTex(ctx.renderer, 512, `float n = pf(uv * vec2(6.0, 3.0), 6.0, 4), n2 = pf(uv * vec2(24.0, 1.0) + 0.3, 24.0, 3);
      float soot = sm(0.7, 0.98, uv.y + (n - 0.5) * 0.35 + (n2 - 0.5) * 0.25) * 0.9;
      float damp = sm(0.2, 0.02, uv.y + (n - 0.5) * 0.18) * 0.75;
      float col = floor(uv.x * 32.0), streak = step(0.72, hp(vec2(col, 3.0), 32.0)) * sm(0.35, 0.0, abs(fract(uv.x * 32.0) - 0.5) - 0.08) * sm(0.15, 0.7, uv.y) * (0.5 + 0.5 * n2);
      vec3 cs = mix(vec3(0.1, 0.11, 0.07), vec3(0.04, 0.035, 0.03), sm(0.3, 0.6, uv.y));
      c = vec4(cs, clamp(max(max(soot, damp), streak * 0.45), 0.0, 1.0));`) : null;
  if (weatherT) { const wm = new THREE.MeshStandardMaterial({ map: weatherT, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // (a wall is 0.12 thick, centred on the line hz: its face stands 0.07 out, and the layer just in front of it)
    const WALL = { terrace: 1.52, terraceB: 1.52, terrace4: 1.52, tenement: 2.72, shops: 2.12 };
    for (const r of city.rows) { if (!r.hx || !WALL[r.kind]) continue; const h = WALL[r.kind] * 1.15, y = r.y - 0.03 + h / 2;
      for (const sd of [1, -1]) { const g = new THREE.PlaneGeometry(2 * r.hx, h), uv = g.attributes.uv, off = R(); for (let i = 0; i < uv.count; i++) uv.setX(i, off + uv.getX(i) * r.hx * 0.12);
        const o = new THREE.Mesh(g, wm), v = sd * (r.hz + 0.075); o.position.set(r.x + v * Math.sin(r.yaw), y, r.z + v * Math.cos(r.yaw)); o.rotation.y = r.yaw + (sd < 0 ? Math.PI : 0); o.renderOrder = 1; group.add(o); } } }
  // the street's clutter, at the pavement's edge in front of some houses: barrels by a shop or a pub, a handcart tipped
  // on its legs, a horse trough of stone with water in it, a coal hole's iron lid; and cats on the yard walls behind
  const water = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.05, metalness: 0.2 }), fur = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 1 });
  const cylA = (m, r0, r1, h, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 10), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; group.add(o); return o; };
  await slice();
  for (const r of city.rows) { if (!r.hx || !r.street) continue; const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), P = (u, v) => [r.x + u * c + v * sn, r.z - u * sn + v * c], y = r.y + 0.03, q = R();
    if (q < 0.14) { for (let k = 0; k < 2 + (R() * 3 | 0); k++) { const [x, z] = P(-r.hx * 0.6 + k * 0.22, r.hz + 0.35 + (k % 2) * 0.05); cylA(wood, 0.085, 0.075, 0.24, x, y + 0.12, z); cylA(iron, 0.088, 0.088, 0.02, x, y + 0.18, z); cylA(iron, 0.082, 0.082, 0.02, x, y + 0.05, z); } }
    else if (q < 0.24) { const [x, z] = P(r.hx * 0.3, r.hz + 0.45); box(wood, 0.32, 0.12, 0.5, x, y + 0.2, z, r.yaw + 0.3).rotation.x = -0.25; for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 4, 12), wood); const [wx, wz] = P(r.hx * 0.3 + sd * 0.19, r.hz + 0.45); w.position.set(wx, y + 0.12, wz); w.rotation.y = r.yaw + 0.3 + Math.PI / 2; group.add(w); } }
    else if (q < 0.29) { const [x, z] = P(0, r.hz + 0.5); box(stone, 0.7, 0.26, 0.28, x, y + 0.13, z, r.yaw); box(water, 0.62, 0.01, 0.2, x, y + 0.235, z, r.yaw, false); }
    if (R() < 0.12) { const [x, z] = P((R() - 0.5) * r.hx, -r.hz - 1.25), g = H(x, z); box(fur, 0.12, 0.07, 0.05, x, g + 0.58, z, r.yaw + Math.PI / 2); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), fur); const [hx, hz] = P((R() - 0.5) * r.hx + 0.07, -r.hz - 1.25); hd.position.set(x + Math.cos(r.yaw) * 0.07, g + 0.63, z - Math.sin(r.yaw) * 0.07); group.add(hd); }
  }
  // steam from a few gratings in the streets (the town's drains are warm with the works' water)
  if (ctx.smoke) { let n = 0; for (const r of city.rows) { if (!r.street || n > 14 || R() > 0.06) continue; n++; const v = r.hz + PAVE + 0.9, x = r.x + v * Math.sin(r.yaw), z = r.z + v * Math.cos(r.yaw);
    box(iron, 0.3, 0.02, 0.3, x, H(x, z) + 0.01, z, r.yaw, false); ctx.smoke.add(x, H(x, z) + 0.05, z, { rate: 1.6, life: 3.5, rise: 0.25, size: [0.12, 0.9], spread: 0.15, dark: 0, alpha: 0.1 }); } }
  // kerbs: a line of dressed stones along the outer edge of each row's pavement, a step down to the cobbles
  await slice();
  for (const r of city.rows) {
    if (!r.hx) continue; const c = Math.cos(r.yaw), s = Math.sin(r.yaw), v = r.hz + PAVE;
    for (let u = -r.hx; u < r.hx; u += 0.62) { const x = r.x + (u + 0.31) * c + v * s, z = r.z - (u + 0.31) * s + v * c; box(kerb, 0.6, 0.12, 0.16, x, H(x, z) + 0.02, z, r.yaw, false); }
    // a drain at one end of the kerb, a manhole cover now and then in the street
    { const u = r.hx - 0.2, x = r.x + u * c + (v + 0.15) * s, z = r.z - u * s + (v + 0.15) * c; box(iron, 0.22, 0.02, 0.16, x, H(x, z) + 0.01, z, r.yaw, false); }
    if (R() < 0.3) { const u = (R() - 0.5) * r.hx, x = r.x + u * c + (v + 1.2) * s, z = r.z - u * s + (v + 1.2) * c; const o = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 14), iron); o.position.set(x, H(x, z) + 0.01, z); o.receiveShadow = true; group.add(o); }
    // washing on a line across the yard behind, now and then
    if (R() < 0.22) {
      const vb = -r.hz - 0.7, ax = r.x + (-r.hx * 0.6) * c + vb * s, az = r.z - (-r.hx * 0.6) * s + vb * c, bx = r.x + (r.hx * 0.6) * c + vb * s, bz = r.z - (r.hx * 0.6) * s + vb * c, y = Math.min(H(ax, az), H(bx, bz)) + 1.15;
      for (const [px, pz] of [[ax, az], [bx, bz]]) box(wood, 0.05, 1.25, 0.05, px, H(px, pz) + 0.6, pz);
      const L = Math.hypot(bx - ax, bz - az), g = new THREE.BufferGeometry(), pos = [], col = [];
      for (let k = 0.08; k < 0.92; k += 0.12 + R() * 0.06) {
        const x = ax + (bx - ax) * k, z = az + (bz - az) * k, w = 0.18 + R() * 0.16, h = 0.25 + R() * 0.25, cc = new THREE.Color().setHSL(R(), 0.25, 0.65 + R() * 0.2);
        const ux = (bx - ax) / L * w / 2, uz = (bz - az) / L * w / 2;
        pos.push(x - ux, y, z - uz, x + ux, y, z + uz, x + ux, y - h, z + uz, x - ux, y, z - uz, x + ux, y - h, z + uz, x - ux, y - h, z - uz); for (let q = 0; q < 6; q++) col.push(cc.r, cc.g, cc.b);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, cloth); m.castShadow = true; group.add(m);
    }
  }
  // the quay: a dressed-stone wall following the water's edge from below the water to the apron (land.js levels it),
  // a coping of big stones on top, iron rings let into the face, bollards along the edge, a flight of steps down to the
  // water, and what lies about on a working quay: barrels, crates, a coil of rope; a barge moored below
  await slice();
  { const qy = WATER_Y + 1.15, edge = (z) => riverX(z) - riverW(z) + 0.05;
    for (let z = 6; z < 44; z += 0.5) { const x0 = edge(z), x1 = edge(z + 0.5), L = Math.hypot(x1 - x0, 0.5), yaw = Math.atan2(x1 - x0, 0.5), x = (x0 + x1) / 2, zz = z + 0.25;
      if (Math.abs(zz - 31) < 0.8) { for (let k = 0; k < 6; k++) box(plinthM, 0.25, qy - WATER_Y + 0.4 - k * 0.22, L + 0.02, x + 0.15 + k * 0.25, (qy + WATER_Y - 1.2) / 2 - k * 0.11, zz, yaw); continue; }   // (the steps)
      box(plinthM, 0.6, qy - WATER_Y + 1.2, L + 0.02, x - 0.25, (qy + WATER_Y - 1.2) / 2, zz, yaw);
      box(plinthM, 0.75, 0.1, L + 0.01, x - 0.3, qy + 0.05, zz, yaw, false);
      if (Math.round(z * 2) % 8 === 0) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 5, 10), iron); ring.position.set(x + 0.06, qy - 0.35, zz); ring.rotation.y = Math.PI / 2 + yaw; group.add(ring); }
      if (Math.round(z * 2) % 13 === 0) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.4, 10), iron); b.position.set(x - 0.45, qy + 0.3, zz); b.castShadow = true; group.add(b); } }
    for (const [z, n] of [[12, 3], [17.5, 2], [37, 4]]) for (let k = 0; k < n; k++) { const x = edge(z) - 1.4 - (k % 2) * 0.24, zz = z + k * 0.2; cylA(wood, 0.1, 0.09, 0.3, x, qy + 0.15, zz); cylA(iron, 0.102, 0.102, 0.025, x, qy + 0.24, zz); }
    for (const [z, a] of [[14, 0.2], [14.5, 0.5], [39.5, -0.3]]) box(wood, 0.32, 0.26, 0.32, edge(z) - 1.6, qy + 0.13, z, a);
    // the barge: a long low hull with a dark cargo under a tarpaulin, riding at its ropes against the wall
    { const z = 37.5, x = edge(z) + 0.75, tarp = new THREE.MeshStandardMaterial({ color: 0x3a3528, roughness: 0.95 }); box(wood, 1.0, 0.45, 5.2, x, WATER_Y + 0.12, z, 0.04); box(tarp, 0.8, 0.2, 3.6, x, WATER_Y + 0.42, z, 0.04); } }
  // duckboards across the camp's mud: plank walks along the tent lines and out to the vehicle park
  if (city.camp) {
    const C = city.camp, walk = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0); for (let d = 0; d < L; d += 0.3) { const x = x0 + (x1 - x0) * d / L, z = z0 + (z1 - z0) * d / L; box(wood, 0.7, 0.05, 0.22, x, H(x, z) + 0.04, z, yaw, false); } };
    walk(C.x, C.z - 10, C.x, C.z + 9); walk(C.x - 7, C.z + 1, C.x + 7, C.z + 1);
    // the horse lines: posts and a picket rope, the ground under it churned
    // (the drill yard's flagstaff, town.js, is the camp's: the yard and the parade at the camp's head are kept clear,
    // so the horse lines stand at the west end by the wagons)
    for (let k = 0; k < 6; k++) { const x = C.x - 11.6, z = C.z - 9.5 + k * 1.4; box(wood, 0.06, 0.6, 0.06, x, H(x, z) + 0.3, z); }
    box(wood, 0.015, 0.015, 7.0, C.x - 11.6, H(C.x - 11.6, C.z - 6) + 0.55, C.z - 6, 0, false);
  }
  await slice();
  // ---- the shops and the washing: hundreds of small things, so built straight into one vertex-coloured mesh (one draw
  // call and one shadow call for all of them) rather than as meshes to be merged. vbox(colour, w, h, d, x, y, z, yaw,
  // tilt): a box turned by yaw, then tipped by tilt about its own x.
  const VG = [], _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4(), _c = new THREE.Color();
  const vgeo = (g, col, x, y, z, yaw = 0, tilt = 0) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); _c.set(col); const n = g.attributes.position.count, cc = new Float32Array(n * 3); for (let i = 0; i < n; i++) cc.set([_c.r, _c.g, _c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.applyMatrix4(_m4.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(tilt, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))); VG.push(g); };
  const vbox = (col, w, h, d, x, y, z, yaw, tilt) => vgeo(new THREE.BoxGeometry(w, h, d), col, x, y, z, yaw, tilt);
  // the shops: over each shop window a canvas awning in the shop's colours, let down against the low sun, and the
  // shop's goods out on the pavement under it: crates of apples, cabbages and potatoes, a sack, a barrel, a board.
  // (Units: a figure is 0.74 tall; the rows are drawn at 1.15, so their storey is 0.92 x 1.15.)
  await slice();
  { const SC = 1.15, GRs = 0.92 * SC, AW = [[0x7a2a22, 0xd8cfb8], [0x2c4a32, 0xd8cfb8], [0x3a5a8c, 0xe0d8c0], [0x6a5a2a, 0xd8cfb8], [0x4a2a40, 0xd8cfb8]];
    const PRODUCE = [0x9a2a1e, 0x5a7a2a, 0xa88a52, 0xc8701e, 0x6a3a5a, 0xb8a040], WOOD = 0x4a3a28, IRON = 0x24221f;
    for (const r of city.rows || []) { if (r.kind !== 'shops') continue;
      const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), n = 4, W = r.hx * 2 / n, P = (u, v) => [r.x + u * c + v * sn, r.z - u * sn + v * c], y0 = r.y + 0.03;
      for (let i = 0; i < n; i++) {
        const xh = -r.hx + W * (i + 0.5), flip = i % 2 ? -1 : 1, wx = xh + 0.18 * flip * W / 1.1, [ca, cb] = AW[(R() * AW.length) | 0];
        // the awning: six strips of two colours, sloping from under the fascia out over the pavement, a valance at its edge
        const aw = 0.62 * W / 1.1 * 1.25, out = 0.5, drop = 0.24, ang = Math.atan2(drop, out), L = Math.hypot(drop, out);
        for (let k = 0; k < 6; k++) { const u = wx - aw / 2 + aw * (k + 0.5) / 6, [x, z] = P(u, r.hz + out / 2); vbox(k % 2 ? cb : ca, aw / 6, 0.012, L, x, y0 + GRs - 0.17 - drop / 2, z, r.yaw, ang);
          const [vx, vz] = P(u, r.hz + out); vbox(k % 2 ? cb : ca, aw / 6, 0.07, 0.008, vx, y0 + GRs - 0.17 - drop - 0.035, vz, r.yaw); }
        for (const e of [-1, 1]) { const [x, z] = P(wx + e * aw / 2, r.hz + out / 2); vbox(IRON, 0.012, 0.012, L, x, y0 + GRs - 0.17 - drop / 2, z, r.yaw, ang); }
        // goods on the pavement, against the shop front under the awning (not every shop: a draper keeps them in)
        if (R() < 0.8) for (let k = 0; k < 3; k++) {
          const u = wx - 0.22 + k * 0.22 + (R() - 0.5) * 0.03, v = r.hz + 0.16 + (R() - 0.5) * 0.04, [x, z] = P(u, v), g = H(x, z), yaw = r.yaw + (R() - 0.5) * 0.12, q = R();
          if (q < 0.65) { vbox(WOOD, 0.2, 0.12, 0.15, x, g + 0.06, z, yaw); vbox(PRODUCE[(R() * PRODUCE.length) | 0], 0.18, 0.03, 0.13, x, g + 0.125, z, yaw);
            if (R() < 0.5) { vbox(WOOD, 0.2, 0.1, 0.15, x, g + 0.19, z, yaw + 0.1); vbox(PRODUCE[(R() * PRODUCE.length) | 0], 0.18, 0.03, 0.13, x, g + 0.245, z, yaw + 0.1); } }
          else if (q < 0.82) vgeo(new THREE.CylinderGeometry(0.085, 0.075, 0.22, 12), 0x6a4a2c, x, g + 0.11, z);
          else vbox(0xa8946a, 0.15, 0.2, 0.12, x, g + 0.1, z, yaw + 0.4);
        }
        // a board on the pavement edge for one shop in three: two boards leaning together
        if (R() < 0.33) { const [x, z] = P(xh - flip * 0.25, r.hz + 0.75), g = H(x, z); for (const e of [-1, 1]) vbox(0x2a2622, 0.2, 0.32, 0.012, x + sn * e * 0.03, g + 0.15, z + c * e * 0.03, r.yaw, e * 0.18); }
      }
    }
  }
  // the washing across the hill streets: a line from an upper window to the one opposite, sagging, with shirts, sheets
  // and smalls pegged out; every few houses along each street
  await slice();
  { const WC = [0xe8e2d4, 0xd8d0c0, 0xc8d4dc, 0x9aa8c0, 0xb84a3a, 0xe0d0a0, 0x7a8a6a];
    for (const S of city.streets || []) { if (!S.pts || S.pts.length < 8) continue;
      for (let i0 = 6; i0 < S.pts.length - 6; i0 += 10 + Math.floor(R() * 6)) { if (R() < 0.15) continue; const p = S.pts[i0], tx = p.tx, tz = p.tz, half = FRONT - 0.05, h = p.y + (0.92 + 0.45) * 1.15 + R() * 0.2;
        const ax = p.x + tz * half, az = p.z - tx * half, bx = p.x - tz * half, bz = p.z + tx * half, L = 2 * half, yaw = Math.atan2(bx - ax, bz - az), sag = 0.18;
        const at = (f) => [ax + (bx - ax) * f, h - sag * 4 * f * (1 - f), az + (bz - az) * f];
        for (let i = 0; i < 6; i++) LINES.push(...at(i / 6), ...at((i + 1) / 6));
        for (let f = 0.12; f < 0.88; f += 0.1 + R() * 0.06) { const w = 0.1 + R() * 0.16, [x, y, z] = at(f + w / L / 2), hh = 0.12 + R() * 0.18; vbox(WC[(R() * WC.length) | 0], w, hh, 0.006, x, y - hh / 2, z, yaw + Math.PI / 2 + (R() - 0.5) * 0.2); f += w / L; }
      } } }
  if (VG.length) { const m = new THREE.Mesh(mergeGeometries(VG, false), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'street things'; group.add(m); }
  // (the washing lines as ribbons that keep a pixel and a quarter and fade as they thin, wires.js: as boxes a
  // hundredth of a tile thick they broke into crawling dashes)
  const res = await mergeStaticSliced(group, [], pause);
  if (LINES.length) group.add(makeWires(LINES, { color: 0x8a7e68, width: 0.012, opacity: 0.85 }));
  await slice();
  // ---- pools of light on the ground: under every lamp low enough to throw one (small and warm, brightest under the
  // lamp), under each lit ground-floor window a faint spill on the pavement, and (ctx.lightPools) whatever else asks
  // for one: moonlight through a gap in the wood. Additive, stronger as night comes; x y z size, then r g b strength.
  const spots = [];
  for (const [x, y, z] of ctx.lampSpots || []) { const h = y - H(x, z); if (h < 4) spots.push([x, H(x, z) + 0.04, z, Math.min(1.5, 0.6 + h * 0.45), 1.0, 0.62, 0.28, 1]); }
  for (const r of city.rows) { if (!r.hx) continue; const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), W = 1.1 * 1.15, n = Math.max(1, Math.round(2 * r.hx / W));
    for (let i = 0; i < n; i++) { if (R() < 0.3) continue; const u = -r.hx + (i + 0.5) * 2 * r.hx / n + (i % 2 ? -0.28 : 0.28), v = r.hz + 0.32, x = r.x + u * c + v * sn, z = r.z - u * sn + v * c; spots.push([x, r.y + 0.06, z, 0.55, 1.0, 0.7, 0.36, 0.45]); } }
  for (const p of ctx.lightPools || []) spots.push(p);
  const N = spots.length, pg = new THREE.InstancedBufferGeometry(); pg.copy(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const po = new Float32Array(N * 4), pc = new Float32Array(N * 4); spots.forEach((p, i) => { po.set(p.slice(0, 4), i * 4); pc.set(p.slice(4, 8), i * 4); });
  pg.setAttribute('aP', new THREE.InstancedBufferAttribute(po, 4)); pg.setAttribute('aC', new THREE.InstancedBufferAttribute(pc, 4)); pg.instanceCount = N;
  const PU = { uI: { value: 0 }, uMoon: { value: 0 } };
  const pool = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms: PU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 aP, aC; varying vec2 vU; varying vec4 vC; void main(){ vU = position.xz * 2.0; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(aP.xyz + position * aP.w * 2.0, 1.0); }`,
    // (a lamp's pool falls off fast, as light from a point does, with a soft rim; the moon's patches (blue) fade out
    // slowly from their middle, and follow the moon: nothing by day, little at dusk)
    fragmentShader: `uniform float uI, uMoon; varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), k = vC.b > vC.r ? 2.0 : 5.0, a = (exp(-r * r * k) - exp(-k)) / (1.0 - exp(-k)) * vC.a * (vC.b > vC.r ? uMoon : uI); if (a < 0.002) discard; gl_FragColor = vec4(vC.rgb * a, a); }` }));
  pool.frustumCulled = false; pool.renderOrder = 1; group.add(pool);
  // (pools asked for once the kinds are in, the works' furnace mouths: a second draw of the same material)
  const more = [];
  const addPools = (sp) => { if (!sp.length) return; const g = new THREE.InstancedBufferGeometry(); g.copy(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const a = new Float32Array(sp.length * 4), c = new Float32Array(sp.length * 4); sp.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); c.set(p.slice(4, 8), i * 4); });
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = sp.length;
    const m = new THREE.Mesh(g, pool.material); m.frustumCulled = false; m.renderOrder = 1; group.add(m); more.push(m); };
  // ---- light thrown on the house fronts: every street lamp within a couple of tiles of a row lights the wall behind
  // it (a soft oval, brightest level with the lamp, fading up and out), and every lit ground-floor window sheds a glow
  // on the wall round itself and down to the pavement. Additive cards standing a hair off the wall, as the pools: no
  // real lights, one draw. x y z (the light's spot on the wall), yaw (the wall's outward normal), size, r g b strength.
  const walls = [];
  for (const [lx, ly, lz] of ctx.lampSpots || []) {
    for (const r of city.rows) { if (!r.hx) continue; const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), dx = lx - r.x, dz = lz - r.z, u = dx * c - dz * sn, v = dx * sn + dz * c;
      if (Math.abs(u) > r.hx + 0.3 || v < r.hz - 0.05 || v - r.hz > 2.6) continue;
      const d = v - r.hz, x = r.x + u * c + (r.hz + 0.03) * sn, z = r.z - u * sn + (r.hz + 0.03) * c;
      walls.push([x, ly - 0.15, z, Math.atan2(sn, c), 1.1 + d * 0.5, 1.0, 0.62, 0.3, 0.9 / (1 + d * d * 0.6)]); break; } }
  for (const r of city.rows) { if (!r.hx) continue; const c = Math.cos(r.yaw), sn = Math.sin(r.yaw), W = 1.1 * 1.15, n = Math.max(1, Math.round(2 * r.hx / W));
    for (let i = 0; i < n; i++) { if (R() < 0.45) continue; const u = -r.hx + (i + 0.5) * 2 * r.hx / n + (i % 2 ? -0.28 : 0.28), x = r.x + u * c + (r.hz + 0.03) * sn, z = r.z - u * sn + (r.hz + 0.03) * c;
      walls.push([x, r.y + 0.55, z, Math.atan2(sn, c), 0.6, 1.0, 0.68, 0.34, 0.5]); } }
  let wall = null;
  if (walls.length) {
    const NW = walls.length, wg = new THREE.InstancedBufferGeometry(); wg.copy(new THREE.PlaneGeometry(1, 1));
    const wa = new Float32Array(NW * 4), wb = new Float32Array(NW * 4), wc = new Float32Array(NW * 4);
    walls.forEach((p, i) => { wa.set(p.slice(0, 4), i * 4); wb.set([p[4], 0, 0, 0], i * 4); wc.set(p.slice(5, 9), i * 4); });
    wg.setAttribute('aP', new THREE.InstancedBufferAttribute(wa, 4)); wg.setAttribute('aS', new THREE.InstancedBufferAttribute(wb, 4)); wg.setAttribute('aC', new THREE.InstancedBufferAttribute(wc, 4)); wg.instanceCount = NW;
    wall = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: PU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `attribute vec4 aP, aS, aC; varying vec2 vU; varying vec4 vC; void main(){ vU = position.xy * 2.0; vC = aC;
        float s = aS.x; vec3 t = vec3(cos(aP.w), 0.0, -sin(aP.w));
        // (taller below the light than above: the light falls down the wall to the pavement)
        vec3 p = aP.xyz + t * position.x * s * 2.0 + vec3(0.0, (position.y < 0.0 ? 1.4 : 0.9) * position.y * s * 2.0, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uI; varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), a = (exp(-r * r * 4.0) - exp(-4.0)) / (1.0 - exp(-4.0)) * vC.a * uI * 1.4; if (a < 0.002) discard; gl_FragColor = vec4(vC.rgb * a, a); }` }));
    wall.frustumCulled = false; wall.renderOrder = 1; group.add(wall);
  }
  // detail(on): the street's furniture shown only when the camera is down among it; from the home views and across the
  // river a lamp post is a pixel wide, and the furniture's forty-odd draws (with their shadows) buy nothing there. The
  // pools of light stay.
  // (and its shadows only close among it: cast: false)
  const casts = new Map(); group.traverse((o) => { if (o.isMesh && o !== pool && o !== wall && !more.includes(o)) casts.set(o, o.castShadow); });
  let was = null;
  const detail = (on, cast = true) => { const k = on + '' + cast; if (k === was) return; was = k; for (const c of group.children) if (c !== pool && c !== wall && !more.includes(c)) c.visible = on; for (const [o, c] of casts) o.castShadow = c && cast; };
  return { group, merged: res, pools: N, detail, addPools, update(L) { PU.uI.value = 0.02 + L.night * 0.34; PU.uMoon.value = L.night * L.night * 0.16; } };
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
