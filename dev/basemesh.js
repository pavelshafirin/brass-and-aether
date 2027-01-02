// Base meshes for living things: turn a downloaded, sculpted mesh (OBJ or glTF / GLB; a .blend goes through
// dev/blend_export.py first, USD through dev/usd_export.py) into our own compact file view3d/base/<name>.bin, ready for a model's build():
//
//   node dev/basemesh.js build <name> [--src file] [--out dir]   convert one source (see SOURCES at the bottom)
//   node dev/basemesh.js probe <name> [--src file]               print the oriented mesh's size and limb sections,
//                                                                to place the source skeleton's joints by hand
//   node dev/basemesh.js list                                    the sources this tool knows
//
// What build does, in order:
//  1. read the source (OBJ: v / vt / f with groups and materials; glTF: every mesh node's triangles with its world
//     transform), keep the groups the source's entry asks for and tag each triangle with a part name (skin, eye, beak..);
//  2. orient and scale to our conventions: y up, facing +z, the figure's left at +x, units tiles, standing on y = 0;
//  3. weld by position (UV seams are kept as "wedges": one position, several UVs);
//  4. skin weights to one of OUR skeletons (view3d/anim/*.js) in the source's own pose, by bone heat (Baran and Popovic,
//     "Automatic rigging and animation of 3D characters", SIGGRAPH 2007): each vertex is heated by the nearest bone it can
//     see in a straight line through the inside of the body, and the heat diffuses over the surface (a cotangent
//     Laplacian solved per bone), so weights are smooth across joints and never leak between limbs that touch;
//  5. (after step 6: the full mesh is reposed first, then simplified at rest) three levels of detail by a quadric error simplifier (Garland and Heckbert 1997) with feature weights (a face
//     keeps its triangles while the back of the calf gives them up), boundary and UV-seam constraints, a link-condition
//     check (no non-manifold folds) and a flip check (no inverted triangles);
//  6. repose from the source's pose to the skeleton's rest (an A-pose's arms brought down to the rig's), by blending
//     per-bone affine maps (each source bone onto the rig's bone: turned, stretched along its length) with the weights;
//  7. write: positions and UVs quantised to 16 bits, indices, four bone indices and weights a vertex, the full mesh's
//     normal at each vertex (so a coarse level is shaded like the sculpt), a part id a triangle (garment zones cut on
//     the full mesh: their borders are constraint edges for the simplifier), landmarks (eye centres...), the
//     reference skeleton it was fitted to, and the source's record.
//
// No packages. Downloaded files are only read as data. The heavy steps (heat weights, simplification) run here, once;
// view3d/base.js only decodes, re-fits to another preset's proportions and hands the parts to K.skin.
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..");

// ------------------------------------------------------------------------------------------------ small vector math
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// distance from p to segment ab, and the parameter of the closest point
function segDist(p, a, b) {
  const ab = sub(b, a), l2 = dot(ab, ab), t = l2 > 1e-12 ? clamp(dot(sub(p, a), ab) / l2) : 0, c = add(a, mul(ab, t));
  return { d: len(sub(p, c)), t, c };
}
// the rotation (3x3, row-major) taking unit vector a onto unit vector b by the shortest arc
function rotFromTo(a, b) {
  const v = cross(a, b), c = dot(a, b);
  if (c < -0.999999) { // opposite: half a turn about any perpendicular
    let ax = cross(a, [1, 0, 0]); if (len(ax) < 1e-6) ax = cross(a, [0, 1, 0]); ax = norm(ax);
    return [2 * ax[0] * ax[0] - 1, 2 * ax[0] * ax[1], 2 * ax[0] * ax[2], 2 * ax[1] * ax[0], 2 * ax[1] * ax[1] - 1, 2 * ax[1] * ax[2], 2 * ax[2] * ax[0], 2 * ax[2] * ax[1], 2 * ax[2] * ax[2] - 1];
  }
  const k = 1 / (1 + c), [x, y, z] = v;
  return [x * x * k + c, x * y * k - z, x * z * k + y, y * x * k + z, y * y * k + c, y * z * k - x, z * x * k - y, z * y * k + x, z * z * k + c];
}
const m3v = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

// ------------------------------------------------------------------------------------------------ readers
// A read mesh: { pos: [x,y,z,...], uv: [u,v,...], faces: [{ v: [i..], t: [j..] | null, g: group, m: material }] }
function readOBJ(text) {
  const pos = [], uv = [], faces = []; let g = "", m = "";
  for (const raw of text.split("\n")) {
    const l = raw.trim(); if (!l || l[0] === "#") continue;
    const s = l.split(/\s+/);
    if (s[0] === "v") pos.push(+s[1], +s[2], +s[3]);
    else if (s[0] === "vt") uv.push(+s[1], +s[2]);
    else if (s[0] === "g" || s[0] === "o") g = s.slice(1).join(" ");
    else if (s[0] === "usemtl") m = s.slice(1).join(" ");
    else if (s[0] === "f") {
      const v = [], t = [];
      for (const c of s.slice(1)) {
        const q = c.split("/"); let a = parseInt(q[0], 10), b = q[1] ? parseInt(q[1], 10) : NaN;
        v.push(a < 0 ? pos.length / 3 + a : a - 1); t.push(Number.isNaN(b) ? -1 : b < 0 ? uv.length / 2 + b : b - 1);
      }
      faces.push({ v, t: t.every((x) => x >= 0) ? t : null, g, m });
    }
  }
  return { pos, uv, faces };
}
// glTF 2.0 (.gltf with its .bin beside it, or .glb): the triangles of every mesh node, in the scene's world space
function readGLTF(file) {
  const buf = fs.readFileSync(file); let json, bins = [];
  if (buf.readUInt32LE(0) === 0x46546c67) {
    let o = 12; while (o < buf.length) { const l = buf.readUInt32LE(o), t = buf.readUInt32LE(o + 4), d = buf.subarray(o + 8, o + 8 + l); if (t === 0x4e4f534a) json = JSON.parse(d.toString("utf8")); else if (t === 0x004e4942) bins.push(d); o += 8 + l; }
  } else { json = JSON.parse(buf.toString("utf8")); bins = (json.buffers || []).map((b) => fs.readFileSync(path.join(path.dirname(file), b.uri))); }
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], b = bins[bv.buffer || 0];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], C = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const stride = bv.byteStride || n * C.BYTES_PER_ELEMENT, off = (bv.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) { const at = b.byteOffset + off + k * stride + j * C.BYTES_PER_ELEMENT; const dv = new DataView(b.buffer, at, C.BYTES_PER_ELEMENT); out[k * n + j] = C === Float32Array ? dv.getFloat32(0, true) : C === Uint16Array ? dv.getUint16(0, true) : C === Uint32Array ? dv.getUint32(0, true) : C === Uint8Array ? dv.getUint8(0) : C === Int16Array ? dv.getInt16(0, true) : dv.getInt8(0); }
    if (a.normalized && C !== Float32Array) { const mx = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType]; for (let k = 0; k < out.length; k++) out[k] /= mx; }
    return out;
  };
  const mat = (n) => {
    if (n.matrix) { const m = n.matrix; return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], 0, 0, 0, 1]; }
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y - z * w) * sy, 2 * (x * z + y * w) * sz, tx, 2 * (x * y + z * w) * sx, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z - x * w) * sz, ty, 2 * (x * z - y * w) * sx, 2 * (y * z + x * w) * sy, (1 - 2 * (x * x + y * y)) * sz, tz, 0, 0, 0, 1];
  };
  const mm = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c]; return o; };
  const pos = [], uv = [], faces = [];
  const visit = (ni, parent) => {
    const n = json.nodes[ni], M = mm(parent, mat(n));
    if (n.mesh !== undefined) {
      const me = json.meshes[n.mesh];
      for (const pr of me.primitives) {
        if ((pr.mode ?? 4) !== 4) continue;
        const P = acc(pr.attributes.POSITION), T = pr.attributes.TEXCOORD_0 !== undefined ? acc(pr.attributes.TEXCOORD_0) : null, v0 = pos.length / 3, t0 = uv.length / 2;
        for (let k = 0; k < P.length; k += 3) { const x = P[k], y = P[k + 1], z = P[k + 2]; pos.push(M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]); }
        if (T) for (let k = 0; k < T.length; k += 2) uv.push(T[k], 1 - T[k + 1]);
        const I = pr.indices !== undefined ? acc(pr.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k);
        const mname = pr.material !== undefined && json.materials ? (json.materials[pr.material].name || "m" + pr.material) : "";
        for (let k = 0; k < I.length; k += 3) faces.push({ v: [v0 + I[k], v0 + I[k + 1], v0 + I[k + 2]], t: T ? [t0 + I[k], t0 + I[k + 1], t0 + I[k + 2]] : null, g: me.name || n.name || "", m: mname });
      }
    }
    for (const c of n.children || []) visit(c, M);
  };
  const scene = json.scenes[json.scene || 0];
  for (const r of scene.nodes) visit(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { pos, uv, faces };
}
function readSource(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".obj") return readOBJ(fs.readFileSync(file, "utf8"));
  if (ext === ".glb" || ext === ".gltf") return readGLTF(file);
  if (/^\.usd[zca]?$/.test(ext)) throw new Error("USD sources go through Blender first: blender -b --factory-startup --python dev/usd_export.py -- " + file + " out.obj [ratio]");
  throw new Error("unknown source format " + ext + " (OBJ, glTF or GLB; export a .blend with dev/blend_export.py, USD with dev/usd_export.py)");
}

// ------------------------------------------------------------------------------------------------ the working mesh
// M = { P: Float64Array (welded positions), nv, F: Int32Array (3 a triangle), W: Int32Array (wedge a corner),
//       UV: Float64Array (2 a wedge), wv: Int32Array (wedge -> vertex), part: Uint8Array (a triangle), parts: [names] }
function buildMesh(src, S) {
  // which faces to keep, and their part
  const parts = ["skin"], partOf = (f) => { const p = S.part ? S.part(f.g, f.m) : "skin"; if (p === null) return -1; let i = parts.indexOf(p); if (i < 0) { i = parts.length; parts.push(p); } return i; };
  const keepF = src.faces.map((f) => ({ f, p: partOf(f) })).filter((x) => x.p >= 0);
  // orient: S.axes maps the source's axes onto ours ([[ax, sign] for our x, y, z]), then scale and place
  const ax = S.axes || [[0, 1], [1, 1], [2, 1]];
  const P0 = new Float64Array(src.pos.length / 3 * 3);
  for (let i = 0; i < src.pos.length / 3; i++) for (let k = 0; k < 3; k++) P0[i * 3 + k] = src.pos[i * 3 + ax[k][0]] * ax[k][1];
  // bounds of the kept vertices
  const used = new Uint8Array(src.pos.length / 3); for (const { f } of keepF) for (const v of f.v) used[v] = 1;
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < used.length; i++) if (used[i]) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P0[i * 3 + k]); mx[k] = Math.max(mx[k], P0[i * 3 + k]); }
  const sc = S.size.height ? S.size.height / (mx[1] - mn[1]) : S.size.length / (mx[2] - mn[2]);
  const cx = S.center ? S.center[0] : (mn[0] + mx[0]) / 2, cz = S.center ? S.center[2] : (mn[2] + mx[2]) / 2;
  for (let i = 0; i < used.length; i++) { P0[i * 3] = (P0[i * 3] - cx) * sc; P0[i * 3 + 1] = (P0[i * 3 + 1] - mn[1]) * sc; P0[i * 3 + 2] = (P0[i * 3 + 2] - cz) * sc; }
  // weld by position (quantised to a millionth of the size), then wedges = distinct (vertex, uv) pairs
  const q = (mx[1] - mn[1]) * sc * 1e-6 || 1e-9, key = new Map(), remap = new Int32Array(used.length).fill(-1), P = [];
  for (let i = 0; i < used.length; i++) {
    if (!used[i]) continue;
    const k = Math.round(P0[i * 3] / q) + "," + Math.round(P0[i * 3 + 1] / q) + "," + Math.round(P0[i * 3 + 2] / q);
    let j = key.get(k); if (j === undefined) { j = P.length / 3; key.set(k, j); P.push(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); }
    remap[i] = j;
  }
  const F = [], Wd = [], part = [], wkey = new Map(), UV = [], wv = [], hasUV = src.uv.length > 0 && keepF.every(({ f }) => f.t);
  const wedge = (v, t) => { const k = hasUV ? v + ":" + Math.round(src.uv[t * 2] * 1e5) + ":" + Math.round(src.uv[t * 2 + 1] * 1e5) : "" + v; let w = wkey.get(k); if (w === undefined) { w = wv.length; wkey.set(k, w); wv.push(v); UV.push(hasUV ? src.uv[t * 2] : 0, hasUV ? src.uv[t * 2 + 1] : 0); } return w; };
  for (const { f, p } of keepF) for (let k = 1; k + 1 < f.v.length; k++) {
    const c = [0, k, k + 1], v = c.map((j) => remap[f.v[j]]);
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    F.push(...v); Wd.push(...c.map((j, n) => wedge(v[n], f.t ? f.t[j] : 0))); part.push(p);
  }
  return { P: Float64Array.from(P), nv: P.length / 3, F: Int32Array.from(F), W: Int32Array.from(Wd), UV: Float64Array.from(UV), wv: Int32Array.from(wv), part: Uint8Array.from(part), parts, hasUV, scale: sc,
    // the source's coordinates to ours (for joints read off the source's own skeleton)
    toOurs: (q) => { const r = [0, 1, 2].map((k) => q[ax[k][0]] * ax[k][1]); return [(r[0] - cx) * sc, (r[1] - mn[1]) * sc, (r[2] - cz) * sc]; } };
}
const vget = (M, i) => [M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]];
function bounds(M) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < M.nv; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], M.P[i * 3 + k]); mx[k] = Math.max(mx[k], M.P[i * 3 + k]); }
  return { mn, mx };
}

// ------------------------------------------------------------------------------------------------ a BVH for ray tests
function buildBVH(M) {
  const nt = M.F.length / 3, ids = Int32Array.from({ length: nt }, (_, i) => i), cen = new Float64Array(nt * 3), lo = new Float64Array(nt * 3), hi = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = M.P[M.F[t * 3] * 3 + k], b = M.P[M.F[t * 3 + 1] * 3 + k], c = M.P[M.F[t * 3 + 2] * 3 + k];
    lo[t * 3 + k] = Math.min(a, b, c); hi[t * 3 + k] = Math.max(a, b, c); cen[t * 3 + k] = (a + b + c) / 3;
  }
  const nodes = [];
  const make = (s, e) => {
    const n = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], s, e, l: null, r: null };
    for (let i = s; i < e; i++) for (let k = 0; k < 3; k++) { n.lo[k] = Math.min(n.lo[k], lo[ids[i] * 3 + k]); n.hi[k] = Math.max(n.hi[k], hi[ids[i] * 3 + k]); }
    if (e - s > 8) {
      const ext = [0, 1, 2].map((k) => n.hi[k] - n.lo[k]), k = ext.indexOf(Math.max(...ext));
      const sub = Array.from(ids.subarray(s, e)).sort((a, b) => cen[a * 3 + k] - cen[b * 3 + k]); ids.set(sub, s);
      const m = (s + e) >> 1; n.l = make(s, m); n.r = make(m, e);
    }
    nodes.push(n); return n;
  };
  return { root: make(0, nt), ids };
}
// does the segment a->b cross the surface (ignoring triangles touching vertex `skip`, and hits near the ends)?
function segHits(M, B, a, b, skip) {
  const d = sub(b, a), L = len(d); if (L < 1e-9) return false;
  const dir = mul(d, 1 / L), inv = dir.map((x) => (Math.abs(x) < 1e-12 ? 1e12 : 1 / x));
  const stack = [B.root];
  while (stack.length) {
    const n = stack.pop();
    let t0 = 0, t1 = L;
    for (let k = 0; k < 3; k++) { let ta = (n.lo[k] - a[k]) * inv[k], tb = (n.hi[k] - a[k]) * inv[k]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) break; }
    if (t0 > t1) continue;
    if (n.l) { stack.push(n.l, n.r); continue; }
    for (let i = n.s; i < n.e; i++) {
      const t = B.ids[i], A = M.F[t * 3], Bv = M.F[t * 3 + 1], C = M.F[t * 3 + 2];
      if (A === skip || Bv === skip || C === skip) continue;
      const p0 = vget(M, A), e1 = sub(vget(M, Bv), p0), e2 = sub(vget(M, C), p0), pv = cross(dir, e2), det = dot(e1, pv);
      if (Math.abs(det) < 1e-14) continue;
      const tv = sub(a, p0), u = dot(tv, pv) / det; if (u < 0 || u > 1) continue;
      const qv = cross(tv, e1), v = dot(dir, qv) / det; if (v < 0 || u + v > 1) continue;
      const tt = dot(e2, qv) / det; if (tt > L * 0.002 && tt < L * 0.998) return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------------------------------------ bone heat weights
// bones: [{ name, h: [x,y,z], t: [x,y,z] }] in the mesh's (source) pose. o.fixed(part) -> bone name: parts bound
// rigidly (eyes on the head). o.only(i, p) -> [bone names] (optional: restrict a vertex's candidates, e.g. a side).
// Returns { names, idx: Uint8Array(4 nv), w: Float32Array(4 nv) }.
function heatWeights(M, bones, o = {}) {
  const nv = M.nv, nb = bones.length, B = buildBVH(M);
  // adjacency and the cotangent stiffness (symmetric), Voronoi-ish areas (a third of each triangle)
  const area = new Float64Array(nv), rows = Array.from({ length: nv }, () => new Map());
  const fixedPart = new Int16Array(nv).fill(-1);
  for (let t = 0; t < M.F.length / 3; t++) {
    const v = [M.F[t * 3], M.F[t * 3 + 1], M.F[t * 3 + 2]], p = v.map((i) => vget(M, i));
    const A = len(cross(sub(p[1], p[0]), sub(p[2], p[0]))) / 2;
    for (let k = 0; k < 3; k++) {
      area[v[k]] += A / 3;
      if (o.fixed) { const fb = o.fixed(M.parts[M.part[t]]); if (fb) fixedPart[v[k]] = bones.findIndex((b) => b.name === fb); }
      const i = v[k], j = v[(k + 1) % 3], m = v[(k + 2) % 3], e1 = sub(p[k], p[(k + 2) % 3]), e2 = sub(p[(k + 1) % 3], p[(k + 2) % 3]);
      const cot = Math.max(0, dot(e1, e2) / (len(cross(e1, e2)) || 1e-12)) / 2;   // clamped: obtuse angles would break positivity
      rows[i].set(j, (rows[i].get(j) || 0) + cot); rows[j].set(i, (rows[j].get(i) || 0) + cot);
      void m;
    }
  }
  // the heat source: the nearest bone each vertex can see
  const H = new Float64Array(nv), near = new Int16Array(nv), share = [];
  for (let i = 0; i < nv; i++) {
    const p = vget(M, i);
    if (fixedPart[i] >= 0) { near[i] = fixedPart[i]; H[i] = 1e3 / (area[i] || 1e-12); continue; }
    const cand = bones.map((b, k) => ({ k, ...segDist(p, b.h, b.t) })).filter((c) => !o.only || o.only(p, bones[c.k].name)).sort((a, b) => a.d - b.d);
    let best = null;
    for (const c of cand.slice(0, 6)) { if (c.d > cand[0].d * 2.5 + 1e-4) break; if (!segHits(M, B, p, c.c, i)) { best = c; break; } }
    if (!best) best = cand[0];
    near[i] = best.k; H[i] = 1 / Math.max(best.d * best.d, 1e-8);
  }
  // per bone: (K + A H) w = A H p, by conjugate gradients with a Jacobi preconditioner
  const nbr = rows.map((r) => Int32Array.from(r.keys())), cw = rows.map((r) => Float64Array.from(r.values()));
  const diagK = cw.map((c) => c.reduce((s, x) => s + x, 0));
  const AH = Float64Array.from(H, (h, i) => h * area[i]);
  const apply = (x, y) => { for (let i = 0; i < nv; i++) { let s = (diagK[i] + AH[i]) * x[i]; const n = nbr[i], c = cw[i]; for (let k = 0; k < n.length; k++) s -= c[k] * x[n[k]]; y[i] = s; } };
  const Wb = [];
  for (let b = 0; b < nb; b++) {
    const rhs = Float64Array.from(near, (k, i) => (k === b ? AH[i] : 0));
    if (!rhs.some((x) => x > 0)) { Wb.push(new Float64Array(nv)); continue; }
    const x = Float64Array.from(near, (k) => (k === b ? 1 : 0)), r = new Float64Array(nv), z = new Float64Array(nv), pp = new Float64Array(nv), Ap = new Float64Array(nv);
    apply(x, Ap); for (let i = 0; i < nv; i++) r[i] = rhs[i] - Ap[i];
    const Pd = Float64Array.from(diagK, (d, i) => 1 / (d + AH[i] || 1));
    for (let i = 0; i < nv; i++) { z[i] = r[i] * Pd[i]; pp[i] = z[i]; }
    let rz = 0; for (let i = 0; i < nv; i++) rz += r[i] * z[i];
    const r0 = Math.sqrt(rz) || 1;
    for (let it = 0; it < 600; it++) {
      apply(pp, Ap); let pAp = 0; for (let i = 0; i < nv; i++) pAp += pp[i] * Ap[i];
      const al = rz / (pAp || 1e-30); let rz2 = 0;
      for (let i = 0; i < nv; i++) { x[i] += al * pp[i]; r[i] -= al * Ap[i]; z[i] = r[i] * Pd[i]; rz2 += r[i] * z[i]; }
      if (Math.sqrt(rz2) < r0 * 1e-6) break;
      const be = rz2 / rz; rz = rz2; for (let i = 0; i < nv; i++) pp[i] = z[i] + be * pp[i];
    }
    Wb.push(x);
  }
  // keep the four largest, drop dust, normalise
  const idx = new Uint8Array(nv * 4), w = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    const l = []; for (let b = 0; b < nb; b++) if (Wb[b][i] > 0.01) l.push([b, Wb[b][i]]);
    l.sort((a, b) => b[1] - a[1]); const top = l.slice(0, 4); if (!top.length) top.push([near[i], 1]);
    const s = top.reduce((t, x) => t + x[1], 0);
    top.forEach(([b, x], k) => { idx[i * 4 + k] = b; w[i * 4 + k] = x / s; });
  }
  void share;
  return { names: bones.map((b) => b.name), idx, w };
}

// ------------------------------------------------------------------------------------------------ the simplifier
// Quadric error metric edge collapse. o: { importance(i, p, part) -> weight (default 1), boundaryW (penalty planes along
// open edges and UV seams, default 4), partEdges (the borders between parts are constraint edges too, so a garment
// zone keeps a clean edge at every level), lock(i, p) -> true to never move a vertex }. targets: triangle counts, largest
// first. Returns one { F, W, UV, P, nv, part } snapshot per target (positions are shared: P is the working array copy).
function simplify(M0, targets, o = {}) {
  const P = Float64Array.from(M0.P), nv = M0.nv, F = Int32Array.from(M0.F), Wd = Int32Array.from(M0.W), UV = Float64Array.from(M0.UV), wv = M0.wv;
  const nt = F.length / 3, alive = new Uint8Array(nt).fill(1);
  const Q = new Float64Array(nv * 10), vf = Array.from({ length: nv }, () => []), ver = new Uint32Array(nv), dead = new Uint8Array(nv);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vf[F[t * 3 + k]].push(t);
  const addQ = (i, a, b, c, d, wgt) => { const q = Q.subarray(i * 10, i * 10 + 10); q[0] += wgt * a * a; q[1] += wgt * a * b; q[2] += wgt * a * c; q[3] += wgt * a * d; q[4] += wgt * b * b; q[5] += wgt * b * c; q[6] += wgt * b * d; q[7] += wgt * c * c; q[8] += wgt * c * d; q[9] += wgt * d * d; };
  const imp = new Float64Array(nv).fill(1);
  if (o.importance) for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const i = F[t * 3 + k]; imp[i] = Math.max(imp[i] === 1 ? 0 : imp[i], o.importance(i, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], M0.parts[M0.part[t]])); }
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < nt; t++) {
    const a = pt(F[t * 3]), b = pt(F[t * 3 + 1]), c = pt(F[t * 3 + 2]), n = cross(sub(b, a), sub(c, a)), A = len(n) / 2; if (A < 1e-16) continue;
    const nn = mul(n, 1 / (2 * A)), d = -dot(nn, a);
    for (let k = 0; k < 3; k++) { const i = F[t * 3 + k]; addQ(i, nn[0], nn[1], nn[2], d, A * imp[i]); }
  }
  // open edges and UV seams: constraint edges. Each adds a plane through it, perpendicular to its face, to both ends.
  const ek = (a, b) => (a < b ? a * nv + b : b * nv + a), edgeFaces = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const e = ek(F[t * 3 + k], F[t * 3 + (k + 1) % 3]); let l = edgeFaces.get(e); if (!l) edgeFaces.set(e, (l = [])); l.push(t); }
  const cons = new Set(), consV = new Uint8Array(nv), bw = o.boundaryW ?? 4;
  const wedgeOf = (t, v) => { for (let k = 0; k < 3; k++) if (F[t * 3 + k] === v) return Wd[t * 3 + k]; return -1; };
  for (const [e, l] of edgeFaces) {
    const a = Math.floor(e / nv), b = e % nv;
    const seam = l.length === 2 && (wedgeOf(l[0], a) !== wedgeOf(l[1], a) || wedgeOf(l[0], b) !== wedgeOf(l[1], b) || (o.partEdges && M0.part[l[0]] !== M0.part[l[1]]));
    if (l.length !== 2 || seam) {
      cons.add(e); consV[a] = 1; consV[b] = 1;
      for (const t of l) {
        const p0 = pt(F[t * 3]), n = norm(cross(sub(pt(F[t * 3 + 1]), p0), sub(pt(F[t * 3 + 2]), p0))), ed = sub(pt(b), pt(a)), L = len(ed);
        const pn = norm(cross(ed, n)), d = -dot(pn, pt(a)), wgt = bw * L * L * Math.max(imp[a], imp[b]);
        addQ(a, pn[0], pn[1], pn[2], d, wgt); addQ(b, pn[0], pn[1], pn[2], d, wgt);
      }
    }
  }
  const locked = new Uint8Array(nv); if (o.lock) for (let i = 0; i < nv; i++) locked[i] = o.lock(i, pt(i)) ? 1 : 0;
  const qerr = (q, p) => { const [x, y, z] = p; return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]; };
  const nbrs = (i) => { const s = new Set(); for (const t of vf[i]) if (alive[t]) for (let k = 0; k < 3; k++) s.add(F[t * 3 + k]); s.delete(i); return s; };
  // the best collapse of edge (a, b): which end goes, and where to
  function plan(a, b) {
    const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[a * 10 + k] + Q[b * 10 + k];
    const ce = cons.has(ek(a, b)), opts = [];
    // v -> u: v may leave only if it is free, or the edge is itself a constraint edge; a locked vertex never moves
    const canGo = (v) => !locked[v] && (!consV[v] || ce);
    if (!consV[a] && !consV[b] && !locked[a] && !locked[b]) {
      // the optimal point, if the quadric is well conditioned and the point stays near the edge
      const A = [q[0], q[1], q[2], q[1], q[4], q[5], q[2], q[5], q[7]], det = A[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * A[7] - A[4] * A[6]);
      if (Math.abs(det) > 1e-18) {
        const r = [-q[3], -q[6], -q[8]];
        const x = (r[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (r[1] * A[8] - A[5] * r[2]) + A[2] * (r[1] * A[7] - A[4] * r[2])) / det;
        const y = (A[0] * (r[1] * A[8] - A[5] * r[2]) - r[0] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * r[2] - r[1] * A[6])) / det;
        const z = (A[0] * (A[4] * r[2] - r[1] * A[7]) - A[1] * (A[3] * r[2] - r[1] * A[6]) + r[0] * (A[3] * A[7] - A[4] * A[6])) / det;
        const pa = pt(a), pb = pt(b), s = segDist([x, y, z], pa, pb);
        if (s.d < len(sub(pb, pa)) * 0.5) opts.push({ keep: a, go: b, p: [x, y, z], tu: s.t });
      }
      opts.push({ keep: a, go: b, p: lerp3(pt(a), pt(b), 0.5), tu: 0.5 });
    }
    // tu: how far the kept vertex's UV moves toward the other's (0 when it stays where it is)
    if (canGo(b)) opts.push({ keep: a, go: b, p: pt(a), tu: 0 });
    if (canGo(a)) opts.push({ keep: b, go: a, p: pt(b), tu: 0 });
    let best = null;
    for (const c of opts) { c.cost = qerr(q, c.p); if (!best || c.cost < best.cost) best = c; }
    return best;
  }
  // a binary heap of [cost, a, b, verA, verB]
  const heap = [];
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const queue = (a, b) => { const c = plan(a, b); if (c) push([c.cost, a, b, ver[a], ver[b]]); };
  for (const e of edgeFaces.keys()) queue(Math.floor(e / nv), e % nv);
  let live = nt; const out = [], tg = targets.slice().sort((x, y) => y - x);
  const snap = () => {
    const keepT = []; for (let t = 0; t < nt; t++) if (alive[t]) keepT.push(t);
    out.push({ F: Int32Array.from(keepT.flatMap((t) => [F[t * 3], F[t * 3 + 1], F[t * 3 + 2]])), W: Int32Array.from(keepT.flatMap((t) => [Wd[t * 3], Wd[t * 3 + 1], Wd[t * 3 + 2]])), part: Uint8Array.from(keepT.map((t) => M0.part[t])), P: Float64Array.from(P), UV: Float64Array.from(UV), wv, nv, parts: M0.parts, hasUV: M0.hasUV });
  };
  while (tg.length && live <= tg[0]) { snap(); tg.shift(); }
  while (tg.length && heap.length) {
    const [, a, b, va, vb] = pop();
    if (dead[a] || dead[b] || ver[a] !== va || ver[b] !== vb) continue;
    const c = plan(a, b); if (!c) continue;
    const u = c.keep, v = c.go, p = c.p;
    // link condition: the vertices both are joined to must be exactly the third corners of the faces they share
    const shared = vf[v].filter((t) => alive[t] && (F[t * 3] === u || F[t * 3 + 1] === u || F[t * 3 + 2] === u));
    const nu = nbrs(u), nvv = nbrs(v); let common = 0; for (const x of nu) if (nvv.has(x)) common++;
    if (common !== shared.length || !shared.length) { ver[a]++; continue; }
    // wedges: the shared faces say which of v's wedges become which of u's; every wedge of v must be mapped
    const map = new Map();
    for (const t of shared) map.set(wedgeOf(t, v), wedgeOf(t, u));
    let ok = true;
    for (const t of vf[v]) if (alive[t] && !map.has(wedgeOf(t, v))) { ok = false; break; }
    // no triangle may flip or collapse to a sliver
    if (ok) for (const w of [u, v]) for (const t of vf[w]) {
      if (!alive[t] || shared.includes(t)) continue;
      const c3 = [0, 1, 2].map((k) => (F[t * 3 + k] === u || F[t * 3 + k] === v ? p : pt(F[t * 3 + k]))), o3 = [0, 1, 2].map((k) => pt(F[t * 3 + k]));
      const n0 = cross(sub(o3[1], o3[0]), sub(o3[2], o3[0])), n1 = cross(sub(c3[1], c3[0]), sub(c3[2], c3[0]));
      const l1 = len(n1); if (l1 < 1e-14 || dot(n0, n1) < 0.25 * len(n0) * l1) { ok = false; break; }
      // compactness: area against the squared edges (a needle is refused)
      const e2 = len(sub(c3[1], c3[0])) ** 2 + len(sub(c3[2], c3[1])) ** 2 + len(sub(c3[0], c3[2])) ** 2;
      if (l1 / e2 < 0.02) { ok = false; break; }
    }
    if (!ok) { ver[a]++; ver[b]++; continue; }
    // commit
    for (const t of shared) { alive[t] = 0; live--; }
    if (c.tu > 0 && map.size === 1) { const [wv_, wu_] = [...map][0]; for (let k = 0; k < 2; k++) UV[wu_ * 2 + k] += (UV[wv_ * 2 + k] - UV[wu_ * 2 + k]) * c.tu; }
    for (const t of vf[v]) if (alive[t]) { for (let k = 0; k < 3; k++) if (F[t * 3 + k] === v) { F[t * 3 + k] = u; Wd[t * 3 + k] = map.get(Wd[t * 3 + k]); } vf[u].push(t); }
    vf[u] = vf[u].filter((t) => alive[t]);
    for (const x of [u]) { P[x * 3] = p[0]; P[x * 3 + 1] = p[1]; P[x * 3 + 2] = p[2]; }
    for (let k = 0; k < 10; k++) Q[u * 10 + k] += Q[v * 10 + k];
    if (consV[v]) consV[u] = 1;
    for (const e of [...cons]) { const ea = Math.floor(e / nv), eb = e % nv; if (ea === v || eb === v) { cons.delete(e); const o2 = ea === v ? eb : ea; if (o2 !== u) cons.add(ek(u, o2)); } }
    dead[v] = 1; ver[u]++; ver[v]++;
    for (const x of nbrs(u)) queue(u, x);
    while (tg.length && live <= tg[0]) { snap(); tg.shift(); }
  }
  while (tg.length) { snap(); tg.shift(); }   // could not reach a target: the closest it got
  return out;
}

// ------------------------------------------------------------------------------------------------ fitting to a skeleton
// The rig's skeleton (rest) and the source's joints (where the same bones lie in the source mesh's own pose).
async function rigSkeleton(S) {
  const lib = await import(path.join(ROOT, "view3d/anim", S.rig.lib + ".js"));
  // (S.rig.over: preset fields of our own, for a source whose proportions the preset's cannot take without stretching;
  //  the model passes the same preset to the rig)
  let pr = S.rig.preset; if (lib.PRESETS && typeof pr === "string" && lib.PRESETS[pr]) pr = lib.PRESETS[pr];
  if (S.rig.over) pr = Object.assign({}, pr, S.rig.over);
  const sk = S.rig.lib === "quadruped" || S.rig.lib === "winged" || S.rig.lib === "crawler" ? lib.skeleton(pr) : lib.skeleton(S.rig.preset);
  return sk.bones.filter((b) => S.rig.bones.includes(b.name)).map((b) => ({ name: b.name, parent: b.parent, h: b.head.slice(), t: b.tail.slice() }));
}
// per-bone affine maps, source bone -> rig bone: turned by the shortest arc, stretched along the bone by the length
// ratio (o.girth: across it). Returns [{ R (3x3), sh, rh, k, g, ax }] in the order of `rig`.
function boneMaps(src, rig, o = {}) {
  return rig.map((rb, i) => {
    const sb = src[i], ds = sub(sb.t, sb.h), dr = sub(rb.t, rb.h), ls = len(ds), lr = len(dr);
    const R = ls > 1e-6 && lr > 1e-6 ? rotFromTo(norm(ds), norm(dr)) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
    return { R, sh: sb.h, rh: rb.h, ax: ls > 1e-6 ? norm(ds) : [0, 1, 0], k: ls > 1e-6 && lr > 1e-6 ? lr / ls : 1, g: (o.girth && o.girth[rb.name]) || o.girthAll || 1 };
  });
}
function mapPoint(m, p) {
  const d = sub(p, m.sh), a = dot(d, m.ax), along = mul(m.ax, a), across = sub(d, along);
  return add(m.rh, m3v(m.R, add(mul(along, m.k), mul(across, m.g))));
}
function repose(P, nv, idx, w, maps) {
  const out = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let q = [0, 0, 0];
    for (let k = 0; k < 4; k++) { const ww = w[i * 4 + k]; if (ww > 0) q = add(q, mul(mapPoint(maps[idx[i * 4 + k]], p), ww)); }
    out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2];
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ output
// .bin layout: "BAMB" u32 version, u32 json length, json (utf8, padded to 4), then the arrays the json's lods list
// by byte offset: pos u16 x3 (quantised over json.box), uv u16 x2 (0..1), idx u16|u32, bones u8 x4, weights u8 x4 (sum
// 255), part u8 a triangle, nrm i8 x2 (octahedral: the fine mesh's normal at the vertex).
function writeBin(file, header, lods) {
  const chunks = [], off = { n: 0 }, put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const at = off.n; chunks.push(b); off.n += b.length; const pad = (4 - (b.length % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off.n += pad; } return at; };
  header.lods = lods.map((L) => {
    const r = { verts: L.nv, tris: L.idx.length / 3, pos: put(L.pos), idx: put(L.idx), idx32: L.idx instanceof Uint32Array, bones: put(L.bi), weights: put(L.bw), part: put(L.part), nrm: put(L.nrm) };
    if (L.uv) r.uv = put(L.uv);
    return r;
  });
  const js = Buffer.from(JSON.stringify(header)), jpad = (4 - (js.length % 4)) % 4, head = Buffer.alloc(12);
  head.write("BAMB", 0, "ascii"); head.writeUInt32LE(1, 4); head.writeUInt32LE(js.length + jpad, 8);
  const all = Buffer.concat([head, js, Buffer.alloc(jpad, 32), ...chunks]);
  fs.writeFileSync(file, all);
  return { bytes: all.length, gz: zlib.gzipSync(all, { level: 9 }).length };
}
// compact one LOD: drop unused wedges, quantise; weights and normals from the fine mesh (normals oct-encoded, 2 bytes)
function packLOD(L, box, at) {
  const used = new Int32Array(L.wv.length).fill(-1), list = [];
  for (const w of L.W) if (used[w] < 0) { used[w] = list.length; list.push(w); }
  const n = list.length, pos = new Uint16Array(n * 3), uv = L.hasUV ? new Uint16Array(n * 2) : null, bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), nrm = new Int8Array(n * 2);
  const q = (v, k) => Math.round(clamp((v - box.mn[k]) / (box.mx[k] - box.mn[k])) * 65535);
  list.forEach((w, j) => {
    const v = L.wv[w], p = [L.P[v * 3], L.P[v * 3 + 1], L.P[v * 3 + 2]];
    for (let k = 0; k < 3; k++) pos[j * 3 + k] = q(p[k], k);
    if (uv) { uv[j * 2] = Math.round(clamp(L.UV[w * 2]) * 65535); uv[j * 2 + 1] = Math.round(clamp(L.UV[w * 2 + 1]) * 65535); }
    const f = at(v, p), ws = f.w; let left = 255, big = 0;
    for (let k = 0; k < 4; k++) { bi[j * 4 + k] = ws.i[k]; const b = Math.floor(ws.w[k] * 255); bw[j * 4 + k] = b; left -= b; if (ws.w[k] > ws.w[big]) big = k; }
    bw[j * 4 + big] += left;
    const o = octEnc(f.n); nrm[j * 2] = o[0]; nrm[j * 2 + 1] = o[1];
  });
  const idx = n > 65535 ? new Uint32Array(L.W.length) : new Uint16Array(L.W.length);
  for (let i = 0; i < L.W.length; i++) idx[i] = used[L.W[i]];
  return { nv: n, pos, uv, idx, bi, bw, part: L.part, nrm };
}
// octahedral normal encoding (two signed bytes)
function octEnc(n) {
  const l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / l, y = n[1] / l;
  if (n[2] < 0) { const ox = x; x = (1 - Math.abs(y)) * Math.sign(ox || 1); y = (1 - Math.abs(ox)) * Math.sign(y || 1); }
  return [Math.round(clamp(x, -1, 1) * 127), Math.round(clamp(y, -1, 1) * 127)];
}
// smooth vertex normals of a welded mesh (area-weighted)
function vertexNormals(P, nv, F) {
  const N = new Float64Array(nv * 3);
  for (let t = 0; t < F.length / 3; t++) {
    const a = F[t * 3], b = F[t * 3 + 1], c = F[t * 3 + 2], pa = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
    const n = cross(sub([P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], pa), sub([P[c * 3], P[c * 3 + 1], P[c * 3 + 2]], pa));
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v * 3 + k] += n[k];
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
  return N;
}

// ------------------------------------------------------------------------------------------------ build
async function build(name, args) {
  const S = SOURCES[name]; if (!S) throw new Error("no source named " + name + " (node dev/basemesh.js list)");
  const t0 = Date.now(), file = args.src || S.file;
  const src = readSource(file), M = buildMesh(src, S);
  const T = { read: Date.now() - t0 };
  console.log(name + ": " + M.nv + " vertices, " + M.F.length / 3 + " triangles after welding; parts " + M.parts.join(", ") + (M.hasUV ? "; UVs " + M.wv.length + " wedges" : "; no UVs"));
  // 1. weights in the source's own pose, on the full mesh
  const rig = await rigSkeleton(S), srcJ = S.joints(rig, M);
  let t = Date.now();
  const HW = heatWeights(M, srcJ, { fixed: S.fixed, only: S.only });
  T.weights = Date.now() - t;
  // 2. the full mesh brought to the rig's rest (an A-pose's arms down, the source's proportions to the rig's)
  const maps = boneMaps(srcJ, rig, S.fit || {});
  M.P = repose(M.P, M.nv, HW.idx, HW.w, maps);
  // 3. landmarks the models need (eye centres...), measured on the full mesh at rest; then parts to drop (the source's
  //    eyeballs, replaced by the kit's) and the garment zones, cut on the full mesh so their borders are clean lines
  const landmarks = S.landmarks ? S.landmarks(M, HW) : {};
  if (S.regions) {
    for (let t2 = 0; t2 < M.F.length / 3; t2++) {
      const c = [0, 1, 2].map((k) => (M.P[M.F[t2 * 3] * 3 + k] + M.P[M.F[t2 * 3 + 1] * 3 + k] + M.P[M.F[t2 * 3 + 2] * 3 + k]) / 3);
      // the triangle's dominant bone (the largest summed weight over its corners)
      const bw = {}; for (let k = 0; k < 3; k++) { const v = M.F[t2 * 3 + k]; for (let q = 0; q < 4; q++) { const nm = HW.names[HW.idx[v * 4 + q]]; bw[nm] = (bw[nm] || 0) + HW.w[v * 4 + q]; } }
      const bone = Object.entries(bw).sort((a, b) => b[1] - a[1])[0][0];
      const r = S.regions(c, M.parts[M.part[t2]], bone, landmarks); if (r === undefined) continue;
      let i = M.parts.indexOf(r); if (i < 0) { i = M.parts.length; M.parts.push(r); } M.part[t2] = i;
    }
  }
  if (S.drop) {
    const keep = []; for (let t2 = 0; t2 < M.F.length / 3; t2++) if (!S.drop.includes(M.parts[M.part[t2]])) keep.push(t2);
    M.F = Int32Array.from(keep.flatMap((t2) => [M.F[t2 * 3], M.F[t2 * 3 + 1], M.F[t2 * 3 + 2]])); M.W = Int32Array.from(keep.flatMap((t2) => [M.W[t2 * 3], M.W[t2 * 3 + 1], M.W[t2 * 3 + 2]])); M.part = Uint8Array.from(keep.map((t2) => M.part[t2]));
  }
  const FN = vertexNormals(M.P, M.nv, M.F);
  // 4. levels of detail. UVs (and the seams they constrain) are kept for the first S.uvLods levels (default all) and
  //    zone borders for the first S.zoneLods (default all); the coarser levels are simplified again from the full mesh
  //    without them, so they can spend their few triangles on the shape
  t = Date.now();
  const uvL = S.uvLods ?? S.lods.length, zL = S.zoneLods ?? S.lods.length, lods = [];
  const groups = []; S.lods.forEach((n, k) => { const key = (k < uvL ? "u" : "") + (k < zL ? "z" : ""); let g = groups.find((x) => x.key === key); if (!g) groups.push((g = { key, ks: [] })); g.ks.push(k); });
  for (const g of groups) {
    const uvOn = g.key.includes("u"), Mg = uvOn ? M : Object.assign({}, M, { W: Int32Array.from(M.F), UV: new Float64Array(M.nv * 2), wv: Int32Array.from({ length: M.nv }, (_, i) => i), hasUV: false });
    const res = simplify(Mg, g.ks.map((k) => S.lods[k]), { importance: S.importance, boundaryW: S.boundaryW, lock: S.lock, partEdges: g.key.includes("z") });
    g.ks.forEach((k, j) => { lods[k] = res[j]; });
  }
  T.simplify = Date.now() - t;
  // 5. each LOD vertex takes the weights and the normal of the fine vertex nearest it (most did not move; the moved
  //    ones sit on the fine surface), so a coarse face is shaded with the sculpt's own normals
  const grid = new Map(), cell = 0.02 * (S.size.height || S.size.length);
  const gk = (c) => c[0] + "," + c[1] + "," + c[2], cellOf = (p) => p.map((x) => Math.floor(x / cell));
  const alive = new Uint8Array(M.nv); for (const v of M.F) alive[v] = 1;
  for (let i = 0; i < M.nv; i++) if (alive[i]) { const k = gk(cellOf(vget(M, i))); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i); }
  const nearest = (p) => {
    let best = -1, bd = 1e9; const c = cellOf(p);
    for (let r = 1; best < 0 && r < 8; r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { const l = grid.get(gk([c[0] + x, c[1] + y, c[2] + z])); if (l) for (const i of l) { const d = len(sub(vget(M, i), p)); if (d < bd) { bd = d; best = i; } } }
    return best;
  };
  let box = { mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9] };
  for (const L of lods) for (const v of L.F) for (let k = 0; k < 3; k++) { box.mn[k] = Math.min(box.mn[k], L.P[v * 3 + k]); box.mx[k] = Math.max(box.mx[k], L.P[v * 3 + k]); }
  box = { mn: box.mn.map((x) => x - 1e-4), mx: box.mx.map((x) => x + 1e-4) };
  // The normal is the fine normals' mean over a disc as wide as the coarse vertex's own edges (S.normalBlur of their
  // mean length): a coarse face interpolates normals that vary as fast as its own size allows, so the sculpt's small
  // forms (folds, the lids' edges) do not print the coarse triangles into the shading as facets.
  const blur = S.normalBlur ?? 0.6;
  const out = lods.map((L) => {
    const el = new Float64Array(L.P.length / 3), ec = new Float64Array(L.P.length / 3);
    for (let t2 = 0; t2 < L.F.length; t2 += 3) for (let k = 0; k < 3; k++) { const a = L.F[t2 + k], b = L.F[t2 + (k + 1) % 3], d = len(sub(vget(L, a), vget(L, b))); el[a] += d; ec[a]++; el[b] += d; ec[b]++; }
    return packLOD(L, box, (v, p) => {
      const j = len(sub(p, vget(M, v))) < 1e-9 ? v : nearest(p), nj = [FN[j * 3], FN[j * 3 + 1], FN[j * 3 + 2]];
      const R = blur * (ec[v] ? el[v] / ec[v] : 0); let n = nj;
      if (R > 1e-4) {
        const c = cellOf(p), rc = Math.ceil(R / cell); n = [0, 0, 0];
        for (let x = -rc; x <= rc; x++) for (let y = -rc; y <= rc; y++) for (let z = -rc; z <= rc; z++) { const l = grid.get(gk([c[0] + x, c[1] + y, c[2] + z])); if (l) for (const i of l) {
          const d = len(sub(vget(M, i), p)); if (d > R) continue; const fi = [FN[i * 3], FN[i * 3 + 1], FN[i * 3 + 2]]; if (dot(fi, nj) < 0.2) continue;
          const w = 1 - d / R; n = [n[0] + fi[0] * w, n[1] + fi[1] * w, n[2] + fi[2] * w]; } }
        n = len(n) > 1e-9 ? norm(n) : nj;
      }
      return { w: { i: HW.idx.subarray(j * 4, j * 4 + 4), w: HW.w.subarray(j * 4, j * 4 + 4) }, n };
    });
  });
  const header = {
    name, source: S.record, rig: { lib: S.rig.lib, preset: S.rig.preset, over: S.rig.over }, bones: HW.names,
    skeleton: rig.map((b) => ({ name: b.name, parent: b.parent, head: b.h.map((x) => +x.toFixed(5)), tail: b.t.map((x) => +x.toFixed(5)) })),
    parts: M.parts, landmarks, box: { min: box.mn, max: box.mx }, hasUV: M.hasUV, notes: S.notes || "",
  };
  const dir = args.out || path.join(ROOT, "view3d/base"); fs.mkdirSync(dir, { recursive: true });
  const r = writeBin(path.join(dir, name + ".bin"), header, out);
  T.total = Date.now() - t0;
  console.log("  wrote view3d/base/" + name + ".bin: " + r.bytes + " bytes (" + r.gz + " gzipped); LODs " + out.map((L) => L.idx.length / 3 + " tris / " + L.nv + " verts").join(", ") + "; times (ms) " + JSON.stringify(T));
  return { header, r, T };
}

// ------------------------------------------------------------------------------------------------ probe
async function probe(name, args) {
  const S = SOURCES[name], src = readSource(args.src || S.file), M = buildMesh(src, S), b = bounds(M);
  console.log(name + ": " + M.nv + " vertices, " + M.F.length / 3 + " triangles; parts " + M.parts.join(", ") + "; box " + b.mn.map((x) => x.toFixed(3)) + " .. " + b.mx.map((x) => x.toFixed(3)));
  // horizontal sections: at each height the x extent and the z extent of the vertices within a thin band
  const H = b.mx[1], rows = 24;
  for (let r = rows; r >= 0; r--) {
    const y = H * r / rows, band = H / rows / 2, xs = [], zs = [];
    for (let i = 0; i < M.nv; i++) if (Math.abs(M.P[i * 3 + 1] - y) < band) { xs.push(M.P[i * 3]); zs.push(M.P[i * 3 + 2]); }
    if (!xs.length) continue;
    const pos = xs.filter((x) => x > 0).sort((a, c) => a - c);
    console.log("  y " + y.toFixed(3) + "  x " + Math.min(...xs).toFixed(3) + ".." + Math.max(...xs).toFixed(3) + "  z " + Math.min(...zs).toFixed(3) + ".." + Math.max(...zs).toFixed(3) + "  +x clusters " + clusters(pos, H * 0.015).map((c) => c[0].toFixed(3) + "-" + c[1].toFixed(3)).join(" "));
  }
  if (S.probe) S.probe(M);
}
function clusters(s, gap) { const out = []; for (const x of s) { const l = out[out.length - 1]; if (l && x - l[1] < gap) l[1] = x; else out.push([x, x]); } return out; }

// ------------------------------------------------------------------------------------------------ the sources
// Each entry: file (the downloaded or exported source, in the scratch folder: never committed), record (what goes
// into the file and into view3d/base/SOURCES.md), part(group, material) -> part name or null (drop), axes, size,
// rig { lib, preset, bones }, joints(rig, M) -> the rig's bones placed in the source pose, fixed(part) -> a bone for
// rigid parts, importance(i, p, part) -> simplification weight, lods (triangle targets), fit (girth...).
const SCR = process.env.BASEMESH_SRC || "/tmp/claude-1000/s/470347171009/scratchpad/n/anat/obj";
const HUMAN_BONES = ["pelvis", "spine", "chest", "neck", "head", "clav_L", "uarm_L", "farm_L", "hand_L", "thigh_L", "shin_L", "foot_L", "toe_L", "clav_R", "uarm_R", "farm_R", "hand_R", "thigh_R", "shin_R", "foot_R", "toe_R"];
// a human's joints from landmarks: { bone: head, 'bone#tail': tail }, left side only (mirrored to the right); a bone's
// tail is its first child's head unless given
function humanJoints(L) {
  return (rig) => {
    const J = {};
    for (const [k, v] of Object.entries(L)) { J[k] = v; const m = k.match(/^(.*)_L(#tail)?$/); if (m) J[m[1] + "_R" + (m[2] || "")] = [-v[0], v[1], v[2]]; }
    return rig.map((b) => {
      const kid = rig.find((c) => c.parent === b.name), t = J[b.name + "#tail"] || (kid && J[kid.name]);
      if (!J[b.name] || !t) throw new Error("no source joint for bone " + b.name);
      return { name: b.name, h: J[b.name], t };
    });
  };
}
// joints carried over from another source with the same topology (Blender's realistic male and female bodies share
// theirs): each joint moves by the mean displacement of the first source's vertices round it, so the hand-placed
// joints of one serve every body made from the same base
function transferJoints(fromName, radius = 0.03) {
  return (rig, M) => {
    const S0 = SOURCES[fromName], M0 = buildMesh(readSource(S0.file), S0), J0 = S0.joints(rig, M0);
    if (M0.nv !== M.nv) throw new Error("transferJoints: " + fromName + " has " + M0.nv + " vertices, this source " + M.nv);
    const move = (q) => {
      let d = [0, 0, 0], ws = 0;
      for (let i = 0; i < M0.nv; i++) { const r = len(sub(vget(M0, i), q)); if (r > radius) continue; const w = 1 - r / radius; d = add(d, mul(sub(vget(M, i), vget(M0, i)), w)); ws += w; }
      return ws ? add(q, mul(d, 1 / ws)) : q;
    };
    return J0.map((j) => ({ name: j.name, h: move(j.h), t: move(j.t) }));
  };
}
// joints given in the source's own coordinates (its armature's joints, say): { bone: [head, tail] }, each a point or a
// function (M, rig) -> point in OUR coordinates (a landmark found on the mesh: the nose's tip; an offset of the rig's)
function sourceJoints(map) {
  return (rig, M) => rig.map((b) => {
    const e = map[b.name]; if (!e) throw new Error("no source joint for bone " + b.name);
    const f = (q) => (typeof q === "function" ? q(M, rig) : M.toOurs(q));
    return { name: b.name, h: f(e[0]), t: f(e[1]) };
  });
}
const SOURCES = {};
module.exports = { SOURCES, transferJoints, sourceJoints, readSource, buildMesh, simplify, heatWeights, boneMaps, repose, build, probe, HUMAN_BONES, humanJoints };
require("./basemesh_sources.js")(module.exports);

// ------------------------------------------------------------------------------------------------ CLI
if (require.main === module) (async () => {
  const a = process.argv.slice(2), cmd = a[0], name = a[1], args = {};
  for (let i = 2; i < a.length; i++) if (a[i].startsWith("--")) { args[a[i].slice(2)] = a[i + 1]; i++; }
  if (cmd === "list" || !cmd) { for (const [k, s] of Object.entries(SOURCES)) console.log(k.padEnd(14) + s.record.what + " (" + s.record.licence + ", " + s.record.author + ")"); return; }
  if (cmd === "build") { for (const n of name === "all" ? Object.keys(SOURCES) : [name]) await build(n, args); return; }
  if (cmd === "probe") return probe(name, args);
  console.log("usage: node dev/basemesh.js list | build <name|all> | probe <name>");
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
