// Props on the map: where they stand (from the map data, as the 2D painter places them), instanced per chunk and
// entry, culled by chunk, at LOD 1 ([trees6]: the whole view one kind; trees two-triangle impostors only past FAR_LOD,
// and as every tree's shadow). What each prop looks like comes from the registry (props.js, the environment art).
// Resources (coal seams, aether vents) are entities: they follow the snapshot and show how much is left. Near the
// camera, on High and Medium, the open ground gets tufts of grass and small stones.
import * as THREE from 'three';
import { sendChanged } from './upload.js';
import { getProp, isBuilt, dress, fits, railTrack, UNDER, ROCKS, CLIFFKIT, LOD_DIST } from './props.js';
import { impostorBatch } from './env/index.js';
const FAR_LOD = 150;           // [trees6] (tiles, camera to chunk) where trees become impostors: only a low camera's horizon
import { CH, Q, FOREST, ROCK, CLIFF, WATER, BRIDGE, GROUND } from './terrain.js';

const T = 32;
// species by level and a stand noise u (render.js THEMES[...].trees)
const SPECIES = {
  temperate: (L, u) => L === 0 ? (u < 0.6 ? 0 : u < 0.94 ? 1 : 10) : L === 1 ? (u < 0.78 ? 2 : u < 0.95 ? 3 : 10) : (u < 0.7 ? 4 : 5),
  autumn: (L, u) => L === 0 ? (u < 0.5 ? 3 : u < 0.74 ? 9 : u < 0.9 ? 0 : 7) : L === 1 ? (u < 0.55 ? 3 : u < 0.86 ? 9 : 7) : (u < 0.6 ? 4 : u < 0.85 ? 3 : 7),
  snow: (L, u) => L === 0 ? (u < 0.6 ? 6 : u < 0.85 ? 7 : 5) : L === 1 ? (u < 0.75 ? 6 : 7) : (u < 0.9 ? 6 : 5),
  desert: (L, u) => L === 0 ? (u < 0.6 ? 11 : 12) : L === 1 ? (u < 0.25 ? 11 : u < 0.85 ? 12 : 7) : (u < 0.7 ? 12 : 7),
  volcanic: (L, u) => L === 0 ? (u < 0.45 ? 8 : 9) : L === 1 ? (u < 0.6 ? 8 : 9) : (u < 0.85 ? 8 : 9),
};
// rocks on outcrops, by theme
const OUTCROP = { temperate: ['boulder', 'boulder', 'outcrop'], autumn: ['boulder', 'outcrop'], snow: ['boulder', 'crag'], desert: ['boulder', 'outcrop', 'pinnacle'], volcanic: ['basalt', 'boulder'] };
// undergrowth at a wood's edge, and scattered on open ground
const EDGE = { temperate: ['bush', 'bush', 'fern', 'grass', 'flowers', 'mushrooms', 'log', 'stump'], autumn: ['bush', 'fern', 'grass', 'mushrooms', 'log', 'stump'],
  snow: ['bush', 'bush', 'log', 'stump'], desert: ['bush', 'grass', 'cactus', 'stump'], volcanic: ['bush', 'grass', 'log', 'stump'] };
const OPEN = { temperate: ['grass', 'grass', 'bush', 'flowers'], autumn: ['grass', 'bush'], snow: ['bush'], desert: ['grass', 'bush', 'cactus'], volcanic: ['grass', 'bush'] };
// (snow: no tufts, only the small stones; a drift is a large thing and in hundreds reads as rubble)
// over cliffs' lips: [share of the cliff tiles, kinds]
const LIP = { temperate: [0.7, ['grass', 'grass', 'grass', 'fern']], autumn: [0.6, ['grass', 'grass', 'fern']], snow: [0.0, []], desert: [0.12, ['grass']], volcanic: [0.18, ['grass']] };
const TUFT = { temperate: 'grass', autumn: 'grass', snow: null, desert: 'grass', volcanic: 'grass' };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (i, j, s) => { let k = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + s * 97) | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// (every prop is placed by its instance matrices in groups at the origin: no object's own matrix needs working out
// each frame, but the lights', which move to the nearest vents)
const still = (g) => g.traverse((o) => { if (!o.isLight) o.matrixAutoUpdate = false; });
const pick = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))];

// Small parts merged. A draw call costs the frame about the same however little it draws (measured in the staged
// fight: 120 prop draws hidden saved 5 to 7 ms of a loaded machine's frame, while drawing them with one instance each
// saved nothing), and most prop batches in a view are small: a shape of ground cover, a toadstool, a log or a sapling
// with one to ten instances. So a part of at most MERGE_V vertices is not drawn instanced: all such parts of one
// material in view are one plain mesh in world space, one draw call for the lot. Each chunk's share is worked out once
// (vertices placed by the instances' matrices, normals by their normal matrices) and kept, so a new set of chunks in
// view only copies the kept arrays into the mesh (made in full every time, this cost 8 ms a change of view on a busy
// machine). aOrigin, each vertex's instance position, keeps the wind's phase per plant (env/common.js).
let MERGE_V = 400;
const _nm = new THREE.Matrix3(), _m4 = new THREE.Matrix4();
function mergeable(part) {
  const a = part.geometry.attributes;
  // (not see-through materials: three.js sorts those by each object's place, and a merged mesh's is the map's corner)
  if (!a.position || a.aPlane || a.aImpI || part.geometry.morphAttributes.position || part.material.transparent) return false;
  for (const k in a) if (a[k].isInterleavedBufferAttribute || a[k].isInstancedBufferAttribute) return false;
  return true;
}
const small = (part) => part.geometry.attributes.position.count <= MERGE_V && mergeable(part);
// items: [{ part, ps }] (ps: the instances, each with its matrix p.m), all of one material: its arrays in world space,
// { names, A: { name: typed array }, size, norm, org, idx (from 0), nV, nI }
function mergeArrays(items) {
  const first = items[0].part.geometry, names = Object.keys(first.attributes);
  let V = 0, I = 0;
  for (const { part, ps } of items) { const g = part.geometry, n = g.attributes.position.count; V += n * ps.length; I += (g.index ? g.index.count : n) * ps.length; }
  const A = {}, size = {}, norm = {};
  for (const k of names) { const a = first.attributes[k]; A[k] = new a.array.constructor(V * a.itemSize); size[k] = a.itemSize; norm[k] = a.normalized; }
  const org = new Float32Array(V * 3), idx = new Uint32Array(I);
  let v0 = 0, i0 = 0;
  for (const { part, ps } of items) {
    const g = part.geometry, GA = g.attributes, n = GA.position.count, gi = g.index ? g.index.array : null, ni = gi ? gi.length : n;
    for (const p of ps) {
      const m = p.m; _nm.getNormalMatrix(_m4.fromArray(m)); const N = _nm.elements;
      for (const k of names) {
        const src = GA[k], sz = size[k], d = A[k], o = v0 * sz;
        if (!src || src.itemSize !== sz) continue;                     // (absent here: left at zero)
        const s = src.array;
        if (k === 'position') for (let i = 0, j = 0; i < n; i++, j += 3) { const x = s[j], y = s[j + 1], z = s[j + 2]; d[o + j] = m[0] * x + m[4] * y + m[8] * z + m[12]; d[o + j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; d[o + j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
        else if (k === 'normal') for (let i = 0, j = 0; i < n; i++, j += 3) { const x = s[j], y = s[j + 1], z = s[j + 2], a = N[0] * x + N[3] * y + N[6] * z, b = N[1] * x + N[4] * y + N[7] * z, c = N[2] * x + N[5] * y + N[8] * z, l = Math.sqrt(a * a + b * b + c * c) || 1; d[o + j] = a / l; d[o + j + 1] = b / l; d[o + j + 2] = c / l; }
        else d.set(s.length === n * sz ? s : s.subarray(0, n * sz), o);
      }
      for (let i = 0, j = v0 * 3; i < n; i++, j += 3) { org[j] = m[12]; org[j + 1] = m[13]; org[j + 2] = m[14]; }
      if (gi) for (let i = 0; i < ni; i++) idx[i0 + i] = gi[i] + v0; else for (let i = 0; i < ni; i++) idx[i0 + i] = v0 + i;
      v0 += n; i0 += ni;
    }
  }
  return { names, A, size, norm, org, idx, nV: V, nI: I };
}
// The pools live on the GPU (WebGL2 buffers of our own, three.GLBufferAttribute), and what is in them stays there.
// Every piece (a chunk's share of one material at a level, a seam's or vent's parts) is written once, straight from
// its own arrays (bufferSubData; the page keeps no copy), into its own place in the vertex buffers, with its indices
// into a second index buffer that is never drawn, the master. What a mesh draws is a third buffer, the draw indices:
// a change of view copies the indices of the pieces now in view from the master into it, one after another, on the
// GPU (copyBufferSubData), and draws that many. So a change of view sends nothing to the GPU and allocates nothing on
// the page, however far the camera jumped. (The pools before kept only the view and its neighbours: a piece that left
// was parked, put out when room was wanted, and written again when it came back; a jump to a far corner wrote and
// uploaded the new view, 4 to 16 MB in a frame over the frames after, 40 to 90 ms of scenery.update a jump on a busy
// machine, dev/hitch3d.js --scenario jumps. Now every chunk's pieces are written while the map loads, prepare().)
// Writes use the COPY_WRITE_BUFFER binding, which three.js never touches (an ELEMENT_ARRAY_BUFFER bind would change
// whatever vertex array is bound).
let GL = null;
const GLT = (gl, A) => (A === Float32Array ? gl.FLOAT : A === Uint32Array ? gl.UNSIGNED_INT : A === Int32Array ? gl.INT : A === Uint16Array ? gl.UNSIGNED_SHORT
  : A === Int16Array ? gl.SHORT : A === Uint8Array ? gl.UNSIGNED_BYTE : gl.BYTE);
let ZERO = new Uint8Array(1 << 16), SCR = new Uint32Array(1 << 14);
const zeros = (n) => { if (ZERO.length < n) ZERO = new Uint8Array(n * 2); return ZERO.subarray(0, n); };
function glBuf(gl, bytes) { const b = gl.createBuffer(); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.bufferData(gl.COPY_WRITE_BUFFER, Math.max(4, bytes), gl.DYNAMIC_DRAW); return b; }
// an index buffer: WebGL2 types a buffer by the first target it is bound to, and one first bound to a copy target can
// never be an index buffer (its draws fail, INVALID_OPERATION), so it is first bound as one, with no vertex array bound
// (the bound vertex array keeps its index buffer) and the one three.js had bound put back
function glIndexBuf(gl, bytes) {
  const b = gl.createBuffer(), vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
  gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Math.max(4, bytes), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, b);    // (as glBuf leaves it: bound for writing)
  return b;
}
// (the pools made and grown, their bytes on the GPU, and what went up to them: resStats.pools)
const poolStats = { made: 0, grown: 0, MB: 0, upMB: 0, pieces: 0, copies: 0 };
// a pool: its vertex buffers (attribute name -> { b, sz, bpe, A, norm }), the master and draw index buffers, room for
// cv vertices and ci indices, and its pieces by key (slots: { v, i, cv, ci, nI })
function makePool(gl, f, cv, ci) {
  const P = { cv, ci, topV: 0, topI: 0, freeV: [], freeI: [], slots: new Map(), att: {}, mib: null, dib: null, drawn: null, offs: [], drawI: 0, vb: 12 };
  const add = (k, A, sz, norm) => { P.att[k] = { A, sz, norm, bpe: A.BYTES_PER_ELEMENT, b: glBuf(gl, cv * sz * A.BYTES_PER_ELEMENT) }; };
  for (const k of f.names) add(k, f.A[k].constructor, f.size[k], f.norm[k]);
  add('aOrigin', Float32Array, 3, false);
  for (const k of f.names) P.vb += P.att[k].sz * P.att[k].bpe;
  P.mib = glIndexBuf(gl, ci * 4); P.dib = glIndexBuf(gl, ci * 4);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
  poolStats.made++; poolStats.MB += poolBytes(P) / 1048576;
  return P;
}
const poolBytes = (P) => { let b = P.ci * 8; for (const k in P.att) b += P.cv * P.att[k].sz * P.att[k].bpe; return b; };
// the geometry three.js draws: attributes over the pool's buffers, the draw indices (made again when the buffers
// change, so its vertex-array state is set up anew)
// (the hitch recorder, view3d/hitch.js, when the page has ?hitch: an update's parts timed under their own names)
const hp = (name, ms) => { const H = globalThis.HITCH; if (H && H.part) H.part('v3.scenery.' + name, ms); };
const BIG = new THREE.Sphere(new THREE.Vector3(), 1e7);
function poolGeo(gl, P) {
  const g = new THREE.BufferGeometry();
  for (const k in P.att) { const a = P.att[k]; g.setAttribute(k, new THREE.GLBufferAttribute(a.b, GLT(gl, a.A), a.sz, a.bpe, P.cv, a.norm)); }
  g.setIndex(new THREE.GLBufferAttribute(P.dib, gl.UNSIGNED_INT, 1, 4, P.ci));
  g.boundingSphere = BIG;            // (never culled by its bounds: the meshes are not frustum-culled, and there is no array to measure)
  g.userData.pool = P;
  g.setDrawRange(0, P.drawI);
  return g;
}
// grown in place to cv / ci: new buffers, the old contents copied over on the GPU, the old buffers let go
function growPool(gl, geo, P, cv, ci) {
  const R = gl.COPY_READ_BUFFER, W = gl.COPY_WRITE_BUFFER;
  for (const k in P.att) {
    const a = P.att[k], nb = glBuf(gl, cv * a.sz * a.bpe);
    gl.bindBuffer(R, a.b); gl.copyBufferSubData(R, W, 0, 0, P.topV * a.sz * a.bpe);
    a.old = a.b; a.b = nb;
  }
  const nm = glIndexBuf(gl, ci * 4); gl.bindBuffer(R, P.mib); gl.copyBufferSubData(R, W, 0, 0, P.topI * 4);
  const nd = glIndexBuf(gl, ci * 4); gl.bindBuffer(R, P.dib); gl.copyBufferSubData(R, W, 0, 0, P.drawI * 4);
  gl.bindBuffer(R, null); gl.bindBuffer(W, null);
  const om = P.mib, od = P.dib; P.mib = nm; P.dib = nd;
  poolStats.MB -= poolBytes(P) / 1048576; P.cv = cv; P.ci = ci; poolStats.MB += poolBytes(P) / 1048576;
  // (the old geometry's buffers: three.js deletes those it has seen at dispose; any it never drew, here)
  geo.dispose();
  for (const k in P.att) { gl.deleteBuffer(P.att[k].old); P.att[k].old = null; }
  gl.deleteBuffer(om); gl.deleteBuffer(od);
  poolStats.grown++;
  return poolGeo(gl, P);
}
// a range taken from a free list (first fit), or from the top of the pool, or null; and given back (joining its free
// neighbours: left apart, the free room is cut into pieces too small for a new one)
function take(P, free, n, top, cap) {
  for (let k = 0; k < free.length; k++) { const r = free[k]; if (r[1] >= n) { const o = r[0]; r[0] += n; r[1] -= n; if (!r[1]) free.splice(k, 1); return o; } }
  return P[top] + n <= P[cap] ? (P[top] += n) - n : null;
}
function give(P, free, o, n, top) {
  if (!n) return;
  free.push([o, n]);
  free.sort((a, b) => a[0] - b[0]);
  for (let k = free.length - 1; k > 0; k--) { const a = free[k - 1], b = free[k]; if (a[0] + a[1] === b[0]) { a[1] += b[1]; free.splice(k, 1); } }
  const l = free[free.length - 1]; if (l && l[0] + l[1] === P[top]) { P[top] = l[0]; free.pop(); }
}
// (the bytes a piece costs to write: its vertices in every attribute, its origins and its indices)
const pieceBytes = (P, q) => q.nV * P.vb + q.nI * 4;
// a piece (mergeArrays' result) written under key: in its own place again when it fits there (a chunk's cover taken
// away under a building is a smaller piece of the same chunk), else a new place. Returns the geometry (a new one when
// the pool had to grow, else geo).
function poolPut(geo, P, key, q) {
  const gl = GL, W = gl.COPY_WRITE_BUFFER;
  let sl = P.slots.get(key);
  if (sl && (q.nV > sl.cv || q.nI > sl.ci)) { poolFree(P, key); sl = null; }
  if (!sl) {
    let v = take(P, P.freeV, q.nV, 'topV', 'cv'), i = v == null ? null : take(P, P.freeI, q.nI, 'topI', 'ci');
    if (v == null || i == null) {
      if (v != null) give(P, P.freeV, v, q.nV, 'topV');
      // (no room: the pool grows on the GPU, by half again at least)
      geo = growPool(gl, geo, P, Math.max(Math.ceil(P.cv * 1.5), P.topV + q.nV * 2), Math.max(Math.ceil(P.ci * 1.5), P.topI + q.nI * 2));
      v = take(P, P.freeV, q.nV, 'topV', 'cv'); i = take(P, P.freeI, q.nI, 'topI', 'ci');
    }
    sl = { v, i, cv: q.nV, ci: q.nI, nI: 0 }; P.slots.set(key, sl);
  }
  for (const k in P.att) {
    if (k === 'aOrigin') continue;
    const a = P.att[k]; gl.bindBuffer(W, a.b);
    if (q.A[k] && q.size[k] === a.sz) gl.bufferSubData(W, sl.v * a.sz * a.bpe, q.A[k]); else gl.bufferSubData(W, sl.v * a.sz * a.bpe, zeros(q.nV * a.sz * a.bpe));
  }
  gl.bindBuffer(W, P.att.aOrigin.b); gl.bufferSubData(W, sl.v * 12, q.org);
  if (SCR.length < q.nI) SCR = new Uint32Array(q.nI * 2);
  const X = SCR.subarray(0, q.nI); for (let k = 0; k < q.nI; k++) X[k] = q.idx[k] + sl.v;
  gl.bindBuffer(W, P.mib); gl.bufferSubData(W, sl.i * 4, X);
  gl.bindBuffer(W, null);
  sl.nI = q.nI;
  // (a piece written again in its place may have fewer indices: the draw indices are copied anew at the next draw)
  P.drawn = null;
  poolStats.pieces++; poolStats.upMB += pieceBytes(P, q) / 1048576;
  return geo;
}
function poolFree(P, key) {
  const sl = P.slots.get(key); if (!sl) return;
  P.slots.delete(key); give(P, P.freeV, sl.v, sl.cv, 'topV'); give(P, P.freeI, sl.i, sl.ci, 'topI');
}
// what a mesh draws: the pieces of keys (all in the pool), their indices copied from the master one after another
// (from the first that differs from the last time: the same view copies nothing)
function poolDraw(geo, P, keys) {
  const d = P.drawn; let k = 0;
  if (d) { while (k < keys.length && k < d.length && keys[k] === d[k]) k++; if (k === keys.length && k === d.length) return; }
  const gl = GL, R = gl.COPY_READ_BUFFER, W = gl.COPY_WRITE_BUFFER;
  let off = k ? P.offs[k - 1] + P.slots.get(keys[k - 1]).nI : 0;
  gl.bindBuffer(R, P.mib); gl.bindBuffer(W, P.dib);
  for (let j = k; j < keys.length; j++) {
    const sl = P.slots.get(keys[j]);
    P.offs[j] = off;
    if (sl.nI) { gl.copyBufferSubData(R, W, sl.i * 4, off * 4, sl.nI * 4); off += sl.nI; poolStats.copies++; }
  }
  gl.bindBuffer(R, null); gl.bindBuffer(W, null);
  P.drawn = keys.slice(); P.drawI = off; P.offs.length = keys.length;
  geo.setDrawRange(0, off);
}

// The batched impostors' shadow (after env/common.js impDepth): the card turned to the light's own direction (the
// sun's shadow camera is orthographic and stands near the box it covers, so turning to its position, as a perspective
// eye wants, skewed the cards far from the box's middle) and stretched along its up axis by cos(light's elevation) /
// cos(the views' 50 degrees): the views are baked from 50 degrees up, and with that stretch the shadow of every point
// on the trunk's line (its foot, its top) falls where the real tree's does, so a low dusk sun throws long shadows.
function impDepth(mat, push) {
  const U = mat.userData.U, d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.5 });
  d.onBeforeCompile = (sh) => {
    sh.uniforms.uImp = U.uImp;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPlane; attribute vec4 aImpI; uniform vec4 uImp; varying float vImpF; varying vec2 vImpUV;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat3 eM = mat3(modelMatrix);
          vec4 eI = aImpI, eC = vec4(0.0, eI.y, 0.0, 1.0);
          eC = modelMatrix * (instanceMatrix * eC); eM = eM * mat3(instanceMatrix);
          mat3 R3 = mat3(normalize(eM[0]), normalize(eM[1]), normalize(eM[2]));
          vec3 zc = isOrthographic ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : normalize(cameraPosition - eC.xyz);
          vec3 xc = normalize(cross(vec3(0.0, 1.0, 0.0), zc)), yc = cross(zc, xc);
          float eK = clamp(length(zc.xz) / ${Math.cos(50 * Math.PI / 180).toFixed(4)}, 0.6, 2.2);
          vec3 wp = eC.xyz + (xc * aPlane.x + yc * aPlane.y * eK) * eI.x * length(eM[0]);
          #ifdef IMP_PUSH
          // (a far tree is itself an impostor, a card facing the eye: its shadow card, through the same centre, would
          // darken the half of it away from the light, which the baked view has shaded already. Pushed back along the
          // light's ray, which moves no shadow on the ground, but not so far that the foot's shadow goes underground.)
          wp -= zc * min(eI.x, eI.y * zc.y * 0.9) * length(eM[0]);
          #endif
          mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;
          vec3 zo = transpose(R3) * zc;
          vImpF = floor(mod(atan(zo.x, zo.z) / 6.2831853 * uImp.z + uImp.z, uImp.z) + 0.5);
          vImpUV = aPlane.xy * 0.5 + 0.5; vImpUV.y = (eI.z + vImpUV.y) / uImp.w;
        }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uImp; varying float vImpF; varying vec2 vImpUV;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vec2((mod(vImpF, uImp.z) + vImpUV.x) / uImp.z, vImpUV.y));');
  };
  if (push) d.defines = { IMP_PUSH: '' };
  d.customProgramCacheKey = () => 'dimp-scenery' + (push ? '-push' : '');
  return d;
}

export function makeScenery(stage, terrain, map, opt = {}) {
  GL = stage.renderer.getContext();
  const { w, h, ter, lev } = map, theme = terrain.theme, F = terrain.F, heightAt = terrain.heightAt;
  const group = new THREE.Group(); group.name = 'scenery'; stage.scene.add(group);
  const R = rng((map.seed | 0) + 17), ns = (map.seed | 0) % 997;
  const nxC = Math.ceil(w / CH), nzC = Math.ceil(h / CH);
  const placed = Array.from({ length: nxC * nzC }, () => []);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : y * w + x;
  const put = (kind, variant, x, z, rot, s, sy = s, y = heightAt(x, z), sx = s, lean = 0) =>
    placed[Math.min(nzC - 1, Math.max(0, Math.floor(z / CH))) * nxC + Math.min(nxC - 1, Math.max(0, Math.floor(x / CH)))].push({ kind, variant, x, z, y, rot, s, sy, sx, lean });
  const forAt = (x, z) => { const i = Math.round(x * Q), j = Math.round(z * Q); return F.forB[Math.max(0, Math.min(F.nh - 1, j)) * F.nw + Math.max(0, Math.min(F.nw - 1, i))]; };
  const sp = SPECIES[theme] || SPECIES.temperate, ui = (k) => Math.max(0, UNDER.indexOf(k));
  let nTrees = 0, nUnder = 0;
  // trees: up to two to a forest tile (thinner toward the wood's edge), species in stands
  // (volcanic woods: crimson ashwood and charred snags mixed tree by tree rather than in stands, more gaps, a wider
  // spread of heights, and most crowns of the darker, scorched variants with the ember-bright one as an accent: as
  // stands of even, closed red crowns they read from the game camera as one flat red mass)
  const volc = theme === 'volcanic';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (ter[y * w + x] !== FOREST) continue;
    for (let q = 0; q < 2; q++) {
      const px = x + 0.25 + q * 0.5 + (R() - 0.5) * 0.4, pz = y + 0.5 + (R() - 0.5) * 0.8, f = forAt(px, pz);
      if (f < 0.45 || R() < (f < 0.8 ? 0.45 : volc ? 0.3 : 0.12)) continue;
      const u = Math.min(1, Math.max(0, (vnoise(px / 3.4, pz / 3.4, ns + 63) - 0.5) * 1.5 + 0.5)) * 0.72 + R() * 0.28;
      if (volc) {
        let k = sp(Math.min(2, lev[y * w + x]), u); if (R() < (k === 9 ? 0.3 : 0.1)) k = k === 8 ? 9 : 8;
        const r = R(), v = k !== 9 ? (r * 4) | 0 : r < 0.12 ? 2 : r < 0.37 ? 0 : r < 0.7 ? 1 : 3, s = (k === 9 ? 0.72 + R() * 0.4 : 0.8 + R() * 0.5) * (f < 0.7 ? 0.85 : 1);
        put('tree', k * 4 + v, px, pz, R() * Math.PI * 2, s, s * (0.8 + R() * 0.45), heightAt(px, pz) - 0.05);
      } else {
        const s = (0.8 + R() * 0.4) * (f < 0.7 ? 0.85 : 1);
        put('tree', sp(Math.min(2, lev[y * w + x]), u) * 4 + ((R() * 4) | 0), px, pz, R() * Math.PI * 2, s, s * (0.9 + R() * 0.2), heightAt(px, pz) - 0.05);
      }
      nTrees++;
    }
  }
  // undergrowth: thick along a wood's edge, sparse on open ground; reeds along some stretches of bank
  const edge = (EDGE[theme] || EDGE.temperate).filter((k) => fits('undergrowth', k, theme)), open = (OPEN[theme] || OPEN.temperate).filter((k) => fits('undergrowth', k, theme));
  const reeds = fits('undergrowth', 'reeds', theme) && terrain.PT.water === 'water';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = ter[y * w + x];
    if (t !== GROUND) continue;
    const px = x + 0.2 + R() * 0.6, pz = y + 0.2 + R() * 0.6, f = forAt(px, pz);
    let wet = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = at(x + dx, y + dy); if (u >= 0 && ter[u] === WATER) wet = true; }
    // (round desert water nearly all the way: an oasis is ringed with reeds; elsewhere along some stretches)
    if (wet && reeds && vnoise(x / 5, y / 5, ns + 5) > (theme === 'desert' ? 0.28 : 0.45) && R() < 0.85) { put('under', ui('reeds') * 4 + ((R() * 3) | 0), px, pz, R() * 6.3, 0.8 + R() * 0.4); nUnder++; continue; }
    // (no bush or tuft standing in the water where a pool's drawn shore wanders over the edge of its bank tile)
    if (wet && heightAt(px, pz) > terrain.groundY(px, pz) + 0.02) continue;
    if (f > 0.12 && f < 0.6 && edge.length && R() < 0.55) { put('under', ui(pick(edge, R())) * 4 + ((R() * 4) | 0), px, pz, R() * 6.3, 0.7 + R() * 0.5); nUnder++; continue; }
    if (open.length && vnoise(x / 6, y / 6, ns + 9) > 0.62 && R() < 0.18) { put('under', ui(pick(open, R())) * 4 + ((R() * 4) | 0), px, pz, R() * 6.3, 0.6 + R() * 0.5); nUnder++; }
  }
  // (ground cover on open ground goes when a building's site is laid over it: see cover() below)
  for (const L of placed) for (const p of L) if (p.kind === 'under') p.g = true;
  // rock: boulders and outcrops on rock tiles; the cliff kit along cliff lines (a rubble skirt at the foot, a rim cap
  // at the top), turned so it faces down the slope
  const outc = OUTCROP[theme] || OUTCROP.temperate, ri = (k) => Math.max(0, ROCKS.indexOf(k)), ci = (k) => CLIFFKIT.indexOf(k);
  // (what hangs over a cliff's lip, by theme, and on what share of the cliff tiles)
  const lipK = ((L) => L && L[1].length ? L : null)(LIP[theme] && [LIP[theme][0], LIP[theme][1].filter((k) => fits('undergrowth', k, theme))]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = ter[y * w + x];
    // (a mass of rock where cliff tiles lie far from any ground: terrain_field.js's deepR)
    if (t === ROCK || (F.deepR && F.deepR[y * w + x])) {
      if (R() < 0.6) { const s = 0.7 + R() * 0.7; put('rock', ri(pick(outc, R())) * 4 + ((R() * 3) | 0), x + 0.3 + R() * 0.4, y + 0.3 + R() * 0.4, R() * 6.3, s, s * (0.75 + R() * 0.4)); }
    } else if (t === CLIFF) {
      let bx = 0, bz = 0; const L0 = lev[y * w + x];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = at(x + dx, y + dy); if (u >= 0 && lev[u] < L0) { bx += dx; bz += dy; } }
      const l = Math.hypot(bx, bz); if (l < 0.5) continue;
      bx /= l; bz /= l;
      const rot = Math.atan2(bx, bz), v3 = () => (R() * 3) | 0, j = () => R() - 0.5;
      // The face itself is the ground's mesh, bedded and jointed by the ground shader, its rim the turf breaking off
      // over bare soil. On it: one or two shelves of the beds standing proud of the face (strata ledges, sunk into it
      // so only their front shows, never above the rim: the rim caps and jointed columns read from the game camera as
      // a row of loose boulders, a field wall round every plateau); the ground's cover hanging over the lip; a talus
      // of fallen stone along the foot. (No shelves on snow: there they read as blue slates stacked on the white.)
      const tx = x + 0.5, tz = y + 0.5, fx = tx + bx * 0.75, fz = tz + bz * 0.75, rx = tx - bx * 0.6, rz = tz - bz * 0.6;
      const foot = heightAt(fx, fz), top = heightAt(rx, rz), hgt = Math.max(0.4, top - foot);
      const cx = -bz, cz = bx;
      // (where along the fall line the face stands at a height: from the rim down to the foot)
      const faceAt = (yy) => { let t0 = 0, t1 = 1; for (let it = 0; it < 12; it++) { const tm = (t0 + t1) / 2; if (heightAt(rx + (fx - rx) * tm, rz + (fz - rz) * tm) > yy) t0 = tm; else t1 = tm; } return (t0 + t1) / 2; };
      for (let k = 0, n = hgt < 0.8 || theme === 'snow' || R() < 0.3 ? 0 : R() < 0.4 ? 2 : 1; k < n; k++) {
        const yy = foot + hgt * (n === 2 ? (k ? 0.68 : 0.32) : 0.35 + R() * 0.3) + j() * 0.08, t = faceAt(yy), sl = j() * 0.5;
        const px = rx + (fx - rx) * t - bx * (0.26 + R() * 0.08) + cx * sl, pz = rz + (fz - rz) * t - bz * (0.26 + R() * 0.08) + cz * sl;
        put('cliff', ci('ledge') * 4 + v3(), px, pz, rot + j() * 0.25, 0.8 + R() * 0.3, 0.9 + R() * 0.4, yy - 0.12, 0.55 + R() * 0.25, j() * 0.1);
      }
      if (lipK && R() < lipK[0]) {
        // (cover over the lip: tufts leaning out over the edge, set just below the rim on the face)
        const t = faceAt(top - 0.1 - R() * 0.06), sl = j() * 0.8, px = rx + (fx - rx) * t + cx * sl, pz = rz + (fz - rz) * t + cz * sl, sz = 0.5 + R() * 0.35;
        put('under', ui(pick(lipK[1], R())) * 4 + ((R() * 4) | 0), px, pz, rot + j() * 0.6, sz, sz * (0.8 + R() * 0.3), heightAt(px, pz) - 0.05, sz, 0.5 + R() * 0.5);
        nUnder++;
      }
      for (let k = 0, n = R() < 0.35 ? 0 : 1 + ((R() * 1.6) | 0); k < n; k++) {
        const sx = fx + bx * R() * 0.5 + cx * j() * 1.2, sz = fz + bz * R() * 0.5 + cz * j() * 1.2;
        put('cliff', ci('skirt') * 4 + v3(), sx, sz, rot + j() * 0.8, 0.45 + R() * 0.35, 0.35 + R() * 0.35, heightAt(sx, sz) - 0.06, 0.35 + R() * 0.25);
      }
    }
  }
  // the waterline broken here and there: a few stones half in the water, tufts of grass leaning out over it, in runs
  // set by low noise, so a pool's edge is not an even ring (its own random stream: the rest stays where it was)
  if (terrain.PT.water === 'water' && F.wsd) {
    const R2 = rng((map.seed | 0) + 29), nw = F.nw, stone = ri('boulder'), tuft = fits('undergrowth', 'grass', theme) ? ui('grass') : -1;
    for (let j = 2; j < F.nh - 2; j += 2) for (let i = 2; i < nw - 2; i += 2) {
      const q = j * nw + i, d = F.wsd[q];
      if (d < -0.15 || d > 0.06 || F.mBr[q] > 0 || F.flowK[q] > 0.3) continue;
      const px = i / Q + (R2() - 0.5) * 0.3, pz = j / Q + (R2() - 0.5) * 0.3, n = vnoise(px / 2.6, pz / 2.6, ns + 71), r = R2();
      const gx = F.wsd[q + 1] - F.wsd[q - 1], gz = F.wsd[q + nw] - F.wsd[q - nw], rot = Math.atan2(gx, gz);
      if (n > 0.6 && r < 0.45) {
        const sc = 0.16 + R2() * 0.2;
        const it = { kind: 'rock', variant: stone * 4 + ((R2() * 3) | 0), x: px, z: pz, y: heightAt(px, pz) - sc * 0.25, rot: R2() * 6.3, s: sc, sy: sc * (0.5 + R2() * 0.3), sx: sc * (0.8 + R2() * 0.4), lean: 0, g: true };
        placed[Math.min(nzC - 1, Math.max(0, Math.floor(pz / CH))) * nxC + Math.min(nxC - 1, Math.max(0, Math.floor(px / CH)))].push(it);
      } else if (n < 0.38 && tuft >= 0 && d < -0.04 && r < 0.4) {
        const sz = 0.45 + R2() * 0.3;
        put('under', tuft * 4 + ((R2() * 4) | 0), px, pz, rot + (R2() - 0.5) * 0.6, sz, sz * (0.8 + R2() * 0.3), heightAt(px, pz) - 0.04, sz, 0.45 + R2() * 0.4);
        nUnder++;
      }
    }
    for (const L of placed) for (const p of L) if (p.kind === 'under') p.g = true;
  }
  // the instances: per chunk and level of detail, one InstancedMesh per entry
  const o = new THREE.Object3D();
  // leaves are cut out by alpha-to-coverage, which needs a multisampled picture: without one (Low) it prints as
  // pixel noise, so there they are cut at a plain threshold
  let msaa = true;
  const a2c = (m) => { if (!m || !m.alphaTest) return; if (m.userData.a2c === undefined) m.userData.a2c = m.alphaToCoverage; const v = m.userData.a2c && msaa; if (m.alphaToCoverage !== v) { m.alphaToCoverage = v; m.needsUpdate = true; } };
  const instance = (list, lod, into) => {
    const byKey = new Map();
    for (const p of list) { const k = p.kind + '|' + p.variant; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(p); }
    for (const ps of byKey.values()) for (const part of getProp(ps[0].kind, keyOf(ps[0], lod))) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, ps.length);
      ps.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.lean || 0, p.rot, 0, 'YXZ'); o.scale.set(p.sx, p.sy, p.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      dress(im, part); a2c(im.material); if (lod === 2) im.castShadow = im.castShadow && ps[0].kind !== 'tree';
      im.computeBoundingSphere(); into.add(im);
    }
  };
  // Ground cover under buildings: a bush or a tuft standing inside a footprint went only when the finished building
  // hid it, and stood up through the scaffolding of its site meanwhile. So, twice a second, the tiles of open ground
  // taken by a building (or its site, the moment it is laid) are compared with the last look; the chunks that changed
  // drop their cover there, and the grass near the camera is laid again.
  const cov = new Uint8Array(w * h); let covAt = 0;
  // (only the tiles that have ground cover are looked at: the whole map's open ground, every half second, was 10 to
  // 20 ms of scenery.update on a busy machine)
  let covT = null;
  function cover() {
    if (!opt.blocked) return;
    if (!covT) { const ts = new Set(); for (const L of placed) for (const p of L) if (p.g) { const t = Math.floor(p.z) * w + Math.floor(p.x); if (ter[t] === GROUND) ts.add(t); } covT = Int32Array.from(ts); }
    let ch = null;
    for (const t of covT) {
      const x = t % w, y = (t - x) / w;
      const b = opt.blocked(x, y) ? 1 : 0;
      if (b !== cov[t]) { cov[t] = b; (ch || (ch = new Set())).add(Math.min(nzC - 1, Math.floor(y / CH)) * nxC + Math.min(nxC - 1, Math.floor(x / CH))); }
    }
    if (!ch) return;
    for (const k of ch) { const c = chunkAt[k]; c.mg = null; c.ig = null; for (const p of c.list) if (p.g) p.cov = cov[Math.floor(p.z) * w + Math.floor(p.x)] === 1; }
    selSig = ''; near.at = null;
  }
  const chunks = placed.map((list, ci2) => {
    const cx = ((ci2 % nxC) + 0.5) * CH, cz = (Math.floor(ci2 / nxC) + 0.5) * CH;
    const c = { list, cx, cz, cy: heightAt(cx, cz), k: ci2 };
    return c;
  });
  const chunkAt = chunks.slice();
  // (a level is built the first time a chunk needs it: most of a map is only ever seen far off. A tree's far
  // impostor is baked on the GPU and its near model is big, about a second each on a slow machine: the props a level
  // lacks are built a few at a time between frames (queue), and the chunk shows its middle level until they are in.
  // Far off, two shapes of each species are enough.)
  const keyOf = (p, lod) => ({ theme, variant: lod === 2 && p.kind === 'tree' ? p.variant & ~2 : p.variant, lod });
  const queue = new Map();
  const lacks = (c, lod) => {
    let n = 0;
    for (const p of c.list) { const o = keyOf(p, lod); if (!isBuilt(p.kind, o)) { queue.set(p.kind + '|' + o.variant + '|' + lod, [p.kind, o]); n++; } }
    return n > 0;
  };
  // Draw calls: the props of every chunk in view are gathered into one InstancedMesh per (kind, shape, level,
  // material) for the whole picture, refilled only when the set of chunks in view or their levels change (a chunk is
  // culled against the camera's frustum with a margin, so a tree just outside still throws its shadow in). Only
  // what is big enough to matter throws a shadow: trees but their impostors, rocks, cliff faces and rim caps.
  for (const c of chunks) for (const p of c.list) { o.position.set(p.x, p.y, p.z); o.rotation.set(p.lean || 0, p.rot, 0, 'YXZ'); o.scale.set(p.sx, p.sy, p.s); o.updateMatrix(); p.m = o.matrix.toArray(new Float32Array(16)); }
  const batches = new Map(), batchGroup = new THREE.Group(); batchGroup.name = 'props'; group.add(batchGroup);
  // Trees throw their shadows as impostors (imp below), never with their models: a wood's leaf cards were a third of
  // the shadow pass's triangles. Rocks and cliff pieces drawn at the near or middle level throw the shadow of their far
  // level (a quarter of the triangles; a shadow shows an outline, not the facets), drawn in the shadow pass only.
  const casts = (kind, variant, lod) => kind === 'tree' ? false : kind === 'rock' ? true : kind === 'cliff' ? CLIFFKIT[Math.floor(variant / 4)] !== 'skirt' : false;
  const shadBatches = new Map(), shadGroup = new THREE.Group(); shadGroup.name = 'prop-shadows'; group.add(shadGroup);
  if (stage.shadowOnly) stage.shadowOnly(shadGroup);
  // one batch set: per (kind, shape, level) an InstancedMesh per material, grown as needed; role 'main' draws (and
  // casts if casts() says so), role 'shadow' only casts
  // (each batch's parts share one matrix buffer, and only the instances in use are sent: a tree's three to five parts
  // each had their own copy, written and uploaded at every fill)
  function fillSet(by, set, into, role) {
    for (const b of set.values()) b.used = false;
    for (const [k, e] of by) {
      let b = set.get(k);
      if (!b || b.cap < e.n) {
        if (b) for (const im of b.ims) { into.remove(im); im.dispose(); }
        const cap = Math.max(16, 1 << Math.ceil(Math.log2(e.n * 1.3)));
        const parts = getProp(e.kind, e.o).filter((part) => role === 'main' || part.castShadow !== false);
        const M = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); M.setUsage(THREE.DynamicDrawUsage);
        b = { cap, parts, M, ims: parts.map((part) => {
          const im = new THREE.InstancedMesh(part.geometry, part.material, 1); im.instanceMatrix = M;
          dress(im, part); a2c(im.material);
          if (role === 'main') im.castShadow = im.castShadow && e.lod === 2 && casts(e.kind, e.o.variant, e.lod);
          else { im.castShadow = true; im.receiveShadow = false; }
          im.matrixAutoUpdate = false; im.frustumCulled = false; into.add(im); return im;
        }) };
        set.set(k, b);
      }
      b.used = true;
      let any = false;
      b.ims.forEach((im, j) => {
        if (small(b.parts[j])) { im.visible = false; return; }      // (in the merged meshes: fillMergedSet)
        im.count = e.n; im.visible = true; any = true;
      });
      if (any) { const A = b.M.array; let o = 0; for (const seg of e.segs) { A.set(seg, o); o += seg.length; } b.M.clearUpdateRanges(); b.M.addUpdateRange(0, e.n * 16); b.M.needsUpdate = true; }
    }
    for (const b of set.values()) if (!b.used) for (const im of b.ims) im.visible = false;
  }
  // A chunk's instanced props at a level, kept on it (c.ig[lod]): per batch key its kind, build options and the
  // instances' matrices in one array, for the drawn props and for the far-level shadows of a nearer chunk's casters;
  // and its trees' impostor entries. A fill copies these arrays whole: worked out prop by prop at each fill (a map
  // lookup and a matrix copy each), a jump's fill was 10 to 30 ms on a busy machine. Made again when the chunk's cover
  // changes (cover) or a level's props are built later (only once all are built is it kept).
  function chunkInst(c, lod) {
    const got = c.ig && c.ig[lod]; if (got) return got;
    const by = new Map(), shad = new Map(), trees = []; let whole = true;
    const push = (map, p, L) => { const ko = keyOf(p, L), k = p.kind + '|' + ko.variant + '|' + L; let e = map.get(k); if (!e) map.set(k, e = { kind: p.kind, o: ko, lod: L, ps: [] }); e.ps.push(p); };
    for (const p of c.list) {
      if (p.cov) continue;
      // every far tree in the one impostor batch; a nearer tree's shadow from its impostor, in the shadow pass only
      if (imp && p.kind === 'tree') { trees.push(p); if (lod === 2) continue; }
      push(by, p, lod);
      if (lod < 2 && p.kind !== 'tree' && casts(p.kind, p.variant, 2)) { if (isBuilt(p.kind, keyOf(p, 2))) push(shad, p, 2); else whole = false; }
    }
    const pack = (map) => { for (const e of map.values()) { const M = new Float32Array(e.ps.length * 16); e.ps.forEach((p, i) => M.set(p.m, i * 16)); e.M = M; e.ps = null; } return map; };
    const out = { by: pack(by), shad: pack(shad), trees };
    if (whole) (c.ig || (c.ig = [])) [lod] = out;
    return out;
  }
  // A chunk's small parts at a level, by material (MERGE_V): role 'main' as fill() draws them, 'shadow' the far
  // level's casters of a nearer chunk. Map mk -> { part, cast, items: Map part -> { part, ps } }, and whether every
  // prop was built.
  function chunkGroups(c, lod, role) {
    const by = new Map(); let whole = true;
    for (const p of c.list) {
      if (p.cov) continue;
      if (role === 'main' && imp && p.kind === 'tree' && lod === 2) continue;           // (the impostors)
      if (role === 'shadow' && !(p.kind !== 'tree' && casts(p.kind, p.variant, 2))) continue;
      const L = role === 'shadow' ? 2 : lod, ko = keyOf(p, L);
      if (!isBuilt(p.kind, ko)) { whole = false; continue; }
      for (const part of getProp(p.kind, ko)) {
        if (!small(part) || (role === 'shadow' && part.castShadow === false)) continue;
        const cast = role === 'shadow' || (part.castShadow !== false && L === 2 && casts(p.kind, ko.variant, L));
        const mk = part.material.uuid + (cast ? '|c' : '') + (part.depthMaterial ? '|' + part.depthMaterial.uuid : '');
        let g = by.get(mk); if (!g) by.set(mk, g = { part, cast, items: new Map() });
        let it = g.items.get(part); if (!it) g.items.set(part, it = { part, ps: [] }); it.ps.push(p);
      }
    }
    return { by, whole };
  }
  // A chunk's merge at a level, written into the pools (poolPut) and kept on the chunk as what it holds there:
  // c.mg[role + lod] = Map mk -> { part, cast, n (its vertices) }; the arrays are let go once they are on the GPU.
  // Only once every prop is built is it kept (else made again next time).
  const mergedMeshes = { main: new Map(), shadow: new Map() };
  const meshOf = (role, mk, part, cast, into) => {
    const set = mergedMeshes[role]; let m = set.get(mk);
    if (!m) {
      m = dress(new THREE.Mesh(new THREE.BufferGeometry(), part.material), part);
      m.castShadow = cast; m.receiveShadow = role === 'main'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'merged:' + part.material.name;
      m.visible = false; into.add(m); set.set(mk, m);
    }
    return m;
  };
  function chunkMerge(c, lod, role, into, room = null) {
    const key = role + lod, got = c.mg && c.mg[key];
    if (got) return got;
    const { by, whole } = chunkGroups(c, lod, role), out = new Map(), pk = c.k + '|' + key;
    for (const [mk, g] of by) {
      const q = mergeArrays([...g.items.values()]);
      const m = meshOf(role, mk, g.part, g.cast, into);
      if (q.nV) {
        if (!m.geometry.userData.pool) { const r = room && room.get(mk); const P = makePool(GL, q, r ? r[0] : Math.max(16384, q.nV * 8), r ? r[1] : Math.max(49152, q.nI * 8)); m.geometry.dispose(); m.geometry = poolGeo(GL, P); }
        m.geometry = poolPut(m.geometry, m.geometry.userData.pool, pk, q);
      }
      out.set(mk, { part: g.part, cast: g.cast, n: q.nV, bytes: q.nV ? pieceBytes(m.geometry.userData.pool, q) : 0 });
    }
    if (whole) (c.mg || (c.mg = {}))[key] = out;
    return out;
  }
  // the merged meshes of a role for the chunks in view: each draws the pieces of its material in those chunks, its
  // draw indices copied on the GPU (poolDraw). A chunk's merge not yet in the pools (only the far level, past
  // FAR_LOD, and a chunk whose cover changed under a building: every chunk's nearer level is put in while the map
  // loads, prepare) is made while the frame's time for it lasts (budget: MERGE_MS, nearest chunks first); meanwhile
  // the chunk shows its other level if that is in.
  function fillMergedSet(chunksAt, role, into, budget = null) {
    const by = new Map();
    for (const [c, lod] of chunksAt) {
      let key = role + lod, mg = c.mg && c.mg[key];
      if (!mg) {
        if (budget && budget.t0 == null) budget.t0 = performance.now();
        if (budget && (performance.now() - budget.t0 > MERGE_MS || budget.bytes <= 0)) {
          budget.short = true;
          const alt = role + (lod === 1 ? 2 : 1); mg = c.mg && c.mg[alt]; if (!mg) continue; key = alt;
        } else {
          mg = chunkMerge(c, lod, role, into);
          if (budget) for (const e of mg.values()) budget.bytes -= e.bytes;
        }
      }
      const pk = c.k + '|' + key;
      for (const [mk, e] of mg) { if (!e.n) continue; let l = by.get(mk); if (!l) by.set(mk, l = []); l.push(pk); }
    }
    for (const [mk, m] of mergedMeshes[role]) {
      const keys = by.get(mk), P = m.geometry.userData.pool;
      if (!keys || !P) { m.visible = false; continue; }
      poolDraw(m.geometry, P, keys); m.visible = P.drawI > 0;
    }
  }
  // the merged meshes filled; a chunk's merge not in the pools yet is made a few a frame (fillMergedSet's budget), the
  // rest in the frames after (mergeLeft, update()), nearest chunks first
  const MERGE_BYTES = 512 << 10, MERGE_MS = 4;
  let mergeLeft = null;
  function fillMergesBudgeted(sel) {
    // (nearest first while a chunk's merge is still to be made; else in the chunks' own order, so the draw indices of
    // a view that changed a little are mostly in place already: poolDraw copies from the first piece that differs)
    const missing = sel.some(([c, lod]) => !(c.mg && c.mg['main' + lod]) || (lod < 2 && !c.mg['shadow' + lod]));
    const near1 = sel.slice().sort(missing ? (a, b) => a[0].d - b[0].d : (a, b) => a[0].k - b[0].k), bud = { bytes: MERGE_BYTES, short: false };
    fillMergedSet(near1, 'main', batchGroup, bud);
    fillMergedSet(near1.filter(([, lod]) => lod < 2), 'shadow', shadGroup, bud);
    mergeLeft = bud.short ? sel : null;
  }
  // Every chunk's nearer level and its far casters, written into the pools while the map loads, so a jump of the
  // camera anywhere finds them all there. The room each pool needs is counted first (no arrays made), so each is
  // made once at its size, with a little spare for the far level and cover changes.
  async function prepare(tick) {
    // (the cover under the buildings standing at the start taken away first: else every base's chunks were merged
    // and written again the first time they were seen)
    cover(); covAt = performance.now();
    const t0 = performance.now(), need = { main: new Map(), shadow: new Map() };
    for (const c of chunks) for (const role of ['main', 'shadow']) {
      const { by } = chunkGroups(c, 1, role);
      for (const [mk, g] of by) {
        let r = need[role].get(mk); if (!r) need[role].set(mk, r = [0, 0]);
        for (const { part, ps } of g.items.values()) { const ge = part.geometry, n = ge.attributes.position.count; r[0] += n * ps.length; r[1] += (ge.index ? ge.index.count : n) * ps.length; }
      }
    }
    for (const role of ['main', 'shadow']) for (const r of need[role].values()) { r[0] = Math.max(16384, Math.ceil(r[0] * 1.15)); r[1] = Math.max(49152, Math.ceil(r[1] * 1.15)); }
    let ts = performance.now(), i = 0;
    for (const c of chunks) {
      chunkInst(c, 1);
      chunkMerge(c, 1, 'main', batchGroup, need.main);
      chunkMerge(c, 1, 'shadow', shadGroup, need.shadow);
      if (tick) { ++i; tick(i / chunks.length, i, chunks.length); }
      if (performance.now() - ts > 12) { await new Promise((r) => setTimeout(r, 0)); ts = performance.now(); }
    }
    // (the instanced batches made once at the size of the whole map's props, and the impostors' at every tree: made
    // at the size of the first view, a batch grew when a bigger one came into view, a new buffer of up to a megabyte
    // sent in that frame)
    fill(chunks.filter((c) => c.list.length).map((c) => [c, 1]));
    if (imp) impMesh('main', nTrees);
    selSig = '';
    prepStats.ms = Math.round(performance.now() - t0); prepStats.MB = +poolStats.MB.toFixed(1); prepStats.upMB = +poolStats.upMB.toFixed(1);
  }
  const prepStats = { ms: 0, MB: 0, upMB: 0 };
  function fill(sel) {
    let t = performance.now(); const lp = (n) => { const u = performance.now(); hp(n, u - t); t = u; };
    const by = new Map(), shad = new Map();
    const add = (map, src) => { for (const [k, e] of src) { let g = map.get(k); if (!g) map.set(k, g = { kind: e.kind, o: e.o, lod: e.lod, n: 0, segs: [] }); g.segs.push(e.M); g.n += e.M.length >> 4; } };
    const got = sel.map(([c, lod]) => chunkInst(c, lod));
    let nImp = 0, nSh = 0;
    if (imp) { sel.forEach(([, lod], i) => { if (lod === 2) nImp += got[i].trees.length; else nSh += got[i].trees.length; }); impMesh('main', nImp); impMesh('shad', nSh); nImp = 0; nSh = 0; }
    sel.forEach(([, lod], i) => {
      const g = got[i];
      if (imp) for (const p of g.trees) { if (lod === 2) imp.main.put(nImp++, p.mm, p.imp); else imp.shad.put(nSh++, p.ms, p.imp); }
      add(by, g.by); add(shad, g.shad);
    });
    lp('fill.sort');
    fillSet(by, batches, batchGroup, 'main'); lp('fill.batches');
    fillSet(shad, shadBatches, shadGroup, 'shadow'); lp('fill.shadows');
    fillMergesBudgeted(sel); lp('fill.merged');
    // (only what changed: the chunks keep their order, so a refill mostly rewrites what the buffers already hold; the
    // whole buffers went up at every refill)
    if (imp) { imp.main.count = nImp; imp.shad.count = nSh; for (const m of [imp.main, imp.shad]) if (m.count) { sendChanged(m.instanceMatrix, m.count * 16); const a = m.geometry.attributes.aImpI; sendChanged(a, m.count * a.itemSize); } }
    lp('fill.imp');
  }
  // The impostors of the map's trees, batched (env impostorBatch: every species' far views in one atlas, one draw call):
  // the far trees drawn (and their shadows), and the shadows of all nearer trees, cast by a second mesh that is shown
  // to the shadow pass only (stage.shadowOnly). The views are baked from 50 degrees up, the height of the sun by day and
  // at night, so an impostor's shadow has the tree's own outline; its own depth material turns it to the light's
  // direction and stretches it for a low sun (impDepth below). A near tree of a shape that has no far build of its own
  // (far off there are two shapes per species, of four) throws the shadow of its sibling, scaled to its height.
  let imp = null;
  const impG = new THREE.Group(); impG.name = 'tree-shadows'; group.add(impG);
  if (stage.shadowOnly) stage.shadowOnly(impG);
  function makeImp() {
    const parts = new Set(), m4 = new THREE.Matrix4(), hgt = new Map();
    const top = (kind, o) => { const k = kind + '|' + o.variant + '|' + o.lod; if (!hgt.has(k)) { let y = 0; for (const pt of getProp(kind, o)) { pt.geometry.computeBoundingBox(); y = Math.max(y, pt.geometry.boundingBox.max.y); } hgt.set(k, y || 1); } return hgt.get(k); };
    for (const c of chunks) for (const p of c.list) {
      if (p.kind !== 'tree') continue;
      const far = getProp('tree', keyOf(p, 2)), ip = far.find((q) => q.material && q.material.userData && q.material.userData.spec && q.material.userData.spec.f && q.material.userData.spec.f.imp);
      if (!ip) return;                    // (no impostors on this machine: trees keep their own shadows)
      p.imp = ip; parts.add(ip);
      const k = Math.max(0.75, Math.min(1.35, top('tree', keyOf(p, 1)) / top('tree', { theme, variant: p.variant & ~2, lod: 1 })));
      p.mm = new THREE.Matrix4().fromArray(p.m); p.ms = p.mm.clone().multiply(m4.makeScale(k, k, k));
    }
    if (!parts.size) return;
    const B = impostorBatch('scenery:' + theme, [...parts]);
    imp = { B, main: null, shad: null, depth: { main: impDepth(B.material, true), shad: impDepth(B.material, false) } };
  }
  function impMesh(role, n) {
    const old = imp[role]; if (old && old.cap >= n) return;
    if (old) { old.parent.remove(old); old.dispose(); }
    const cap = Math.max(64, 1 << Math.ceil(Math.log2(Math.max(1, n) * 1.3)));
    const m = imp.B.mesh(cap); m.cap = cap; m.frustumCulled = false; m.receiveShadow = true; m.customDepthMaterial = imp.depth[role];
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0;
    if (role === 'shad') { m.receiveShadow = false; impG.add(m); } else batchGroup.add(m);
    imp[role] = m;
  }
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), cbox = new THREE.Box3();
  let selSig = '', fillAt = 0, fillGen = 0;
  const FILL_EVERY = 1000;
  function drain(budget) {
    const t0 = performance.now();
    for (const [k, [kind, o]] of queue) { getProp(kind, o); queue.delete(k); if (performance.now() - t0 > budget) break; }
  }
  // (the middle level too comes in over the first frames, nearest the camera first, rather than holding up the map)
  // rails along a mission's lines
  for (const tr of map.tracks || []) {
    const parts = railTrack(tr.pts.map(([x, y]) => [x / T, y / T]), theme, 1);
    for (const part of parts) { const m = dress(new THREE.Mesh(part.geometry, part.material), part); group.add(m); }
  }
  // follow the ground under the rails: the track is laid flat at y = 0, so each vertex is lifted to the ground there
  group.children.forEach((m) => {
    if (!m.isMesh || m.userData.lifted) return;
    const p = m.geometry.attributes.position; m.geometry = m.geometry.clone(); const q = m.geometry.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, p.getY(i) + heightAt(p.getX(i), p.getZ(i)));
    q.needsUpdate = true; m.geometry.computeBoundingSphere(); m.userData.lifted = true;
  });

  // resources: every seam and vent seen, instanced together by kind and stage (a seam is swapped to its next stage as
  // it runs down), refilled only when one appears, goes or changes stage; a vent's light at dusk and night. Of a coal
  // seam only the rock (its bank, the mouth, the spoil) throws a shadow: it shares the vents' rock material, so the
  // shadow pass draws it in the same call.
  const res = new Map(), lights = [], resG = new THREE.Group(), resB = new Map(); resG.name = 'resources'; group.add(resG);
  // (always in the scene, dark when unused: the count of lights is part of every lit shader program, so lamps coming
  // on at dusk made three.js remake them all mid-game, a freeze of a second to tens of seconds on a busy machine)
  // (?ventlamps=0: none, to measure what they cost)
  const NLAMP = typeof location !== 'undefined' && /[?&]ventlamps=0\b/.test(location.search) ? 0 : 6;
  for (let i = 0; i < NLAMP; i++) { const L = new THREE.PointLight(0x6ae8ff, 0, 4.5, 2); group.add(L); lights.push(L); }
  // (only the seams and vents in view, or near enough to throw a shadow into it: drawn for the whole map they were
  // 94k triangles in 20 draws, and 35k more in the shadow pass, at a fight's default zoom)
  const resSph = new THREE.Sphere(); let resSig = '';
  // (drawn merged by material, mergeArrays above, whatever their size: a view of a base held some twenty draws of one
  // to nine instances each, a vent's five parts in each of its three shapes; merged they are about ten. Refilled only
  // when a seam or vent comes into view, leaves it or changes stage, into the meshes kept by material, which upload
  // only the seams new to them (fillMerged's pool); see syncResources for what counts as a change.)
  const slow = {};
  const resMerged = new Map(), resStats = { fills: 0, added: 0, gone: 0, stage: 0, view: 0, held: 0, pools: poolStats, slow };
  // A seam's or vent's small parts (mergeable), merged by material and written into the pools once, under its own key
  // (r.uid), when it is first seen, in view or not (resPut, a few a frame, nearest first: a jump then finds them in);
  // r.mq: mk -> { part, cast, n }. A seam that changes stage or goes gives its room back (resFree).
  let resUid = 0;
  const resCast = (r, part) => part.castShadow !== false && (r.kind !== 'coal' || /^rock:/.test(part.material.name));
  function resPut(r) {
    if (r.mq) return 0;
    if (!r.m) { o.position.set(r.x, r.y, r.z); o.rotation.set(0, r.rot, 0); o.scale.set(1, 1, 1); o.updateMatrix(); r.m = o.matrix.toArray(new Float32Array(16)); }
    const by = new Map(); let bytes = 0;
    for (const part of getProp(r.kind, { theme, variant: r.stage, lod: 1 })) {
      if (!mergeable(part)) continue;
      const cast = resCast(r, part), mk = part.material.uuid + (cast ? '|c' : '') + (part.depthMaterial ? '|' + part.depthMaterial.uuid : '');
      let g = by.get(mk); if (!g) by.set(mk, g = { part, cast, items: [] }); g.items.push({ part, ps: [r] });
    }
    r.mq = new Map();
    for (const [mk, g] of by) {
      const q = mergeArrays(g.items);
      if (q.nV) {
        let m = resMerged.get(mk);
        if (!m) {
          m = dress(new THREE.Mesh(poolGeo(GL, makePool(GL, q, Math.max(16384, q.nV * 24), Math.max(49152, q.nI * 24))), g.part.material), g.part);
          a2c(m.material); m.castShadow = g.cast; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.name = 'merged:' + g.part.material.name;
          resG.add(m); resMerged.set(mk, m);
        }
        const P = m.geometry.userData.pool; bytes += pieceBytes(P, q);
        m.geometry = poolPut(m.geometry, P, r.uid, q);
      }
      r.mq.set(mk, { part: g.part, cast: g.cast, n: q.nV });
    }
    return bytes;
  }
  function resFree(r) {
    if (!r || !r.mq) return;
    for (const mk of r.mq.keys()) { const m = resMerged.get(mk); if (m && m.geometry.userData.pool) poolFree(m.geometry.userData.pool, r.uid); }
    r.mq = null;
  }
  function fillResources() {
    resStats.fills++;
    const by = new Map();
    for (const r of res.values()) {
      r.filled = r.inView;
      if (!r.inView) continue; const k = r.kind + '|' + r.stage; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    for (const b of resB.values()) for (const im of b.ims) im.visible = false;
    const merge = new Map();
    for (const [k, rs] of by) {
      const parts = getProp(rs[0].kind, { theme, variant: rs[0].stage, lod: 1 });
      for (const r of rs) resPut(r);
      let b = resB.get(k);
      if (!b || b.cap < rs.length) {
        if (b) for (const im of b.ims) { resG.remove(im); im.dispose(); }
        const cap = Math.max(8, 1 << Math.ceil(Math.log2(rs.length * 1.3)));
        b = { cap, ims: parts.map((part) => { const im = new THREE.InstancedMesh(part.geometry, part.material, cap); dress(im, part); a2c(im.material); im.castShadow = resCast(rs[0], part); im.frustumCulled = false; resG.add(im); return im; }) };
        resB.set(k, b);
      }
      b.ims.forEach((im, j) => {
        if (mergeable(parts[j])) { im.visible = false; return; }      // (in the merged meshes, resPut)
        rs.forEach((r, i) => im.instanceMatrix.array.set(r.m, i * 16));
        im.count = rs.length; im.instanceMatrix.needsUpdate = true; im.visible = true;
      });
      for (const r of rs) for (const [mk, e] of r.mq) if (e.n) { let l = merge.get(mk); if (!l) merge.set(mk, l = []); l.push(r.uid); }
    }
    for (const [mk, m] of resMerged) {
      const keys = merge.get(mk), P = m.geometry.userData.pool;
      if (!keys) { m.visible = false; continue; }
      poolDraw(m.geometry, P, keys); m.visible = P.drawI > 0;
    }
  }
  // What remade the merged seams and vents over and over (dev/hitch3d.js: 6,771 merged geometries thrown away and
  // uploaded whole in a 10-minute game, about 6 GB): a seam missing from the list for a frame or two (the page's fog
  // and the snapshot's disagree for a moment at the edge of sight, and a seam seen there is dropped and comes back)
  // counted as gone and new again, and every seam crossing the edge of the view while the camera scrolled. Now a seam
  // must be missing for RES_GONE ms to go; one in view stays in until it is RES_OUT tiles outside it (it comes in at
  // RES_IN, before it shows); changes are gathered for at least RES_EVERY ms (RES_VIEW for a seam only coming into or
  // leaving the margin); and the meshes are pools (fillMerged): a refill writes and uploads only the seams new to the
  // view or changed in stage, the others keep their place. resStats counts the refills and why.
  const VENT_FULL = 2250, VENT_LOW = 0.3;   // [n-fx] (sim_bundle.js VENT_AMOUNT)
  const RES_GONE = 3000, RES_IN = 10, RES_OUT = 20, RES_EVERY = 250, RES_VIEW = 1000, RES_PUT = 256 << 10;
  let resDirty = false, resView = false, resAt = -1e9;
  function syncResources(ents) {
    const seen = new Set(), tNow = performance.now(); let dirty = false;
    for (const e of ents) {
      if (!e.isRes) continue;
      seen.add(e.id);
      const coal = e.kind === 'coal';
      // (a seam's variant is its depletion stage, plus 4 x its layout, plus 16 for half of them: mirrored end for end.
      // The layout steps round the four with the seam's tile, so neighbours in a base's row or arc differ)
      const tx = e.x >> 5, ty = e.y >> 5, lay = (tx + 2 * ty + ((map.seed | 0) & 3)) & 3;
      // [n-fx] (a vent's variant: its layout, by id, plus 3 x its stage: full, low under VENT_LOW of what it began with,
      // spent at nothing left. Measured against the sim's VENT_AMOUNT, not the first amount seen: maxhp is the amount
      // when the page first saw it, and a vent first scouted half drunk would read as full)
      const frac = Math.max(0, Math.min(1, e.hp / (coal ? e.maxhp : Math.max(e.maxhp, VENT_FULL))));
      const stageN = coal ? (frac > 0.67 ? 0 : frac > 0.33 ? 1 : frac > 0.02 ? 2 : 3) + lay * 4 + (hash(tx, ty, 77) < 0.5 ? 16 : 0) : e.id % 3 + 3 * (e.hp <= 0 ? 2 : frac < VENT_LOW ? 1 : 0);
      const r = res.get(e.id);
      if (r) { r.seenAt = tNow; r.frac = frac; }
      if (r && r.stage === stageN) continue;
      const x = e.x / T, z = e.y / T, parts = getProp(e.kind, { theme, variant: stageN, lod: 1 });
      resFree(r);
      res.set(e.id, { uid: ++resUid, kind: e.kind, stage: stageN, light: parts.lights && parts.lights[0], x, z, y: heightAt(x, z), rot: (coal && e.h > e.w ? Math.PI / 2 : 0) + (coal ? (hash(tx, ty, 78) - 0.5) * 0.22 : 0), g: { position: { y: heightAt(x, z) } }, seenAt: tNow, frac, inView: r ? r.inView : false });
      if (r) resStats.stage++; else resStats.added++;
      dirty = true;
    }
    // [n-fx] (a coal seam is taken off the map when its last coal is dug, so its worked-out stage never showed and the
    // seam simply vanished: one that goes while it was down to its last third (r.frac) stays as the worked-out mine,
    // boarded up, no heap: it reads as empty. It is low, and walked over as the open ground it now is.)
    for (const [id, r] of res) if (!seen.has(id) && !r.dead) {
      if (tNow - r.seenAt <= RES_GONE) { resStats.held++; continue; }
      if (r.kind === 'coal' && r.frac < 0.2) { const st = r.stage - (r.stage % 4) + 3; resFree(r); r.dead = true; r.stage = st; r.m = null; const parts = getProp('coal', { theme, variant: st, lod: 1 }); r.light = parts.lights && parts.lights[0]; }
      else { resFree(r); res.delete(id); }
      dirty = true; resStats.gone++;
    }
    let sig = '', need = false;
    for (const [id, r] of res) {
      resSph.center.set(r.x, r.y + 1, r.z); resSph.radius = r.inView ? RES_OUT : RES_IN; r.inView = frustum.intersectsSphere(resSph); if (r.inView) sig += id + ',';
      // (one on screen that the meshes lack: filled at once; the margin's comings and goings wait for RES_VIEW)
      if (r.inView && !r.filled) { resSph.radius = 3; if (frustum.intersectsSphere(resSph)) need = true; }
    }
    if (sig !== resSig) { resSig = sig; resView = true; }
    if (dirty) resDirty = true;
    if ((resDirty || (resView && (need || tNow - resAt >= RES_VIEW))) && tNow - resAt >= RES_EVERY) {
      if (!resDirty) resStats.view++;
      resDirty = false; resView = false; resAt = tNow; const tf = performance.now(); fillResources(); still(resG); hp('resources.fill', performance.now() - tf);
    }
    // (the seams and vents not yet in the pools, seen but out of view, put in a few a frame, RES_PUT bytes: the whole
    // map's are there a second or two after they are first seen, so a jump to a far base writes none of them)
    let bud = RES_PUT; const tp = performance.now();
    for (const r of res.values()) if (!r.mq) { bud -= resPut(r); if (bud <= 0) break; }
    if (bud < RES_PUT) hp('resources.put', performance.now() - tp);
  }
  function placeLights(cam, night) {
    const near = [...res.values()].filter((r) => r.light).sort((a, b) => Math.hypot(a.x - cam.tx, a.z - cam.tz) - Math.hypot(b.x - cam.tx, b.z - cam.tz));
    lights.forEach((L, i) => {
      const r = near[i];
      if (!r || night <= 0.05) { L.intensity = 0; return; }
      const lp = r.light.pos; L.position.set(r.x + lp[0], r.g.position.y + lp[1], r.z + lp[2]);
      L.color.set(r.light.color); L.intensity = r.light.intensity * night; L.distance = r.light.distance;
    });
  }

  // (a group laid again: its instanced meshes let go of their instance buffers. clear() alone left each one's buffer
  // on the GPU and in three's attribute map: the meshes laid round the camera and the Bloom's plants, again and again
  // over a match)
  function dropAll(g) { for (const m of g.children) if (m.isInstancedMesh) m.dispose(); g.clear(); }
  // near the camera: grass tufts and small stones on the open ground, laid out again when the focus moves on
  const tuftKind = TUFT[theme] && fits('undergrowth', TUFT[theme], theme) ? TUFT[theme] : null;
  const near = { group: new THREE.Group(), at: null, on: true, density: 1 };
  group.add(near.group);
  // (the meshes are kept and filled again, one per part of each tuft or stone shape, the parts of a shape sharing one
  // matrix buffer, grown when a lay holds more, and only the matrices in use sent: laid as new meshes each time, a
  // jump or a scroll of five tiles made a few dozen instanced meshes and their buffers, 12-14 ms of scenery.update on
  // a busy machine, dev/hitch3d.js --scenario jumps)
  const nearB = new Map();
  function growNear(b) {
    const cap = Math.max(64, b.cap * 2), M = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
    M.setUsage(THREE.DynamicDrawUsage);
    if (b.M) M.array.set(b.M.array.subarray(0, b.n * 16));
    for (const im of b.ims) { near.group.remove(im); im.dispose(); }
    b.ims = getProp(b.kind, { theme, variant: b.variant, lod: 1 }).map((part) => {
      const im = new THREE.InstancedMesh(part.geometry, part.material, 1); im.instanceMatrix = M; im.count = 0;
      dress(im, part); a2c(im.material); im.castShadow = false; im.frustumCulled = false; im.matrixAutoUpdate = false; near.group.add(im); return im;
    });
    b.cap = cap; b.M = M;
  }
  // one tuft or stone: its matrix (turned about y, scaled) written straight into its shape's buffer
  function nearPut(kind, variant, x, y, z, rot, sx, sy, sz) {
    const k = kind + '|' + variant; let b = nearB.get(k);
    if (!b) nearB.set(k, b = { kind, variant, cap: 0, n: 0, M: null, ims: [] });
    if (b.n >= b.cap) growNear(b);
    const c = Math.cos(rot), sn = Math.sin(rot), A = b.M.array, i = b.n++ * 16;
    A[i] = c * sx; A[i + 1] = 0; A[i + 2] = -sn * sx; A[i + 3] = 0; A[i + 4] = 0; A[i + 5] = sy; A[i + 6] = 0; A[i + 7] = 0;
    A[i + 8] = sn * sz; A[i + 9] = 0; A[i + 10] = c * sz; A[i + 11] = 0; A[i + 12] = x; A[i + 13] = y; A[i + 14] = z; A[i + 15] = 1;
  }
  function layNear(tx, tz) {
    near.at = [tx, tz];
    for (const b of nearB.values()) b.n = 0;
    const RAD = 22;
    if (near.on) for (let y = Math.max(0, Math.floor(tz - RAD)); y < Math.min(h, tz + RAD); y++) for (let x = Math.max(0, Math.floor(tx - RAD)); x < Math.min(w, tx + RAD); x++) {
      const t = ter[y * w + x];
      if (t !== GROUND || (opt.blocked && opt.blocked(x, y)) || F.mWat[Math.round(y * Q) * F.nw + Math.round(x * Q)] > 0) continue;
      const pat = vnoise(x / 4.5, y / 4.5, ns + 31);
      const n = Math.round((pat * 3 - 0.6) * near.density);
      for (let k = 0; tuftKind && k < n; k++) {
        const u = hash(x * 7 + k, y * 13, ns), v = hash(x * 3, y * 5 + k, ns + 1), px = x + u, pz = y + v, s = 0.45 + hash(x, y + k, ns + 2) * 0.4;
        // (not where a bridge's deck lies over the ground: the walkable surface is the deck there, and a tuft set on it
        // grew out of the planks or the iron)
        const hy = heightAt(px, pz);
        if (hy > terrain.groundY(px, pz) + 0.06) continue;
        nearPut('under', ui(tuftKind) * 4 + ((hash(x + k, y, 9) * 4) | 0), px, hy - 0.02, pz, u * 6.3, s, s, s);
      }
      if (hash(x, y, ns + 3) < 0.07 * near.density) {
        const px = x + hash(x, y, 4), pz = y + hash(y, x, 5), s = 0.12 + hash(x, y, 6) * 0.14;
        nearPut('rock', ri('boulder') * 4 + ((hash(x, y, 7) * 4) | 0), px, heightAt(px, pz) - s * 0.3, pz, hash(x, y, 8) * 6.3, s, s * 0.7, s);
      }
    }
    for (const b of nearB.values()) {
      for (const im of b.ims) { im.count = b.n; im.visible = b.n > 0; }
      if (b.n) { b.M.clearUpdateRanges(); b.M.addUpdateRange(0, b.n * 16); b.M.needsUpdate = true; }
    }
  }

  // everything the map's props will need, built during the loading screen (a tree species' first model and each
  // impostor take a large fraction of a second: done here, not as hitches in play); tick(fraction) between items
  async function prebuild(tick) {
    const want = new Map();
    const add = (kind, o) => { const k = kind + '|' + o.variant + '|' + o.lod; if (!want.has(k) && !isBuilt(kind, o)) want.set(k, [kind, o]); };
    for (const c of chunks) for (const p of c.list) for (const lod of [1, 2]) add(p.kind, keyOf(p, lod));
    for (let v = 0; v < 4; v++) { if (tuftKind) add('under', { theme, variant: ui(tuftKind) * 4 + v, lod: 1 }); add('rock', { theme, variant: ri('boulder') * 4 + v, lod: 1 }); }
    // (and what can appear later without a chunk asking: every stage of a coal seam and layout of a vent, the Bloom's
    // plants: so their materials are among those the battle's warm-up compiles, index.js warmUp)
    for (let v = 0; v < 4; v++) add('coal', { theme, variant: v, lod: 1 });
    for (let v = 0; v < 9; v++) add('vent', { theme, variant: v, lod: 1 });   // [n-fx] (three layouts at three stages)
    for (const k of bloomKinds) for (let v = 0; v < 3; v++) add('under', { theme, variant: ui(k) * 4 + v, lod: 1 });
    let i = 0;
    // (several to a slice of the page's time: yielding after every one, the loading waited a frame or more per prop,
    // hundreds of them, ten to twenty seconds on a busy machine)
    let t0 = performance.now();
    for (const [kind, o] of want.values()) {
      getProp(kind, o); ++i; tick(0.8 * i / want.size, i, want.size, 'props');
      if (performance.now() - t0 > 12) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
    }
    makeImp(); selSig = ''; for (const c of chunks) { c.mg = null; c.ig = null; }   // (far trees now impostors: the kept merges go)
    await prepare((f, n, m) => tick(0.8 + 0.2 * f, n, m, 'chunks'));
  }
  // the Bloom's ground cover: moss-loving plants on the Court's living ground (small flowers that glow a little at
  // night where the theme has them, ferns, toadstools, grass), laid again soon after the Bloom changes. Each plant
  // grows and shrinks with its tile's eased presence (terrain's bloomCur, view3d/bloom.js), so the plants come in with
  // the spreading Bloom and go with it, never all at once: a tile is laid while it has the Bloom or is still fading.
  const bloomG = new THREE.Group(); group.add(bloomG);
  // (where the theme has no flowers or ferns, a sparse scatter of small bushes; never the snow theme's drifts or ice)
  const bloomKinds = ['flowers', 'fern', 'mushrooms', 'flowers'].filter((k) => fits('undergrowth', k, theme));
  if (!bloomKinds.length) bloomKinds.push('bush');
  // (bushes, where the theme has nothing smaller: few, and on snow fewer still, where each is a dark speck on the white)
  const bloomK = bloomKinds[0] === 'bush' ? (theme === 'snow' ? 0.035 : 0.06) : 0.16;
  let bloomArr = null, bloomAt = 0, bloomDirty = false, bloomCur = null, bloomPl = [];
  // a plant's size by its tile's presence: it starts once the tile is a third in, full by the time it is all there
  function growBloom(force) {
    if (!bloomCur) return;
    for (const [im, ps] of bloomPl) {
      let ch = force;
      ps.forEach((p, i) => {
        const k = Math.min(1, Math.max(0, (bloomCur[p.ti] - 0.3) / 0.6)), e = k * k * (3 - 2 * k);
        if (!force && p.k === e) return; p.k = e; ch = true;
        o.position.set(p.x, p.y - (1 - e) * 0.1, p.z); o.rotation.set(0, p.rot, 0, 'YXZ'); o.scale.set(p.sx * e + 1e-4, p.sy * e + 1e-4, p.s * e + 1e-4); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      });
      // (only the plants that changed go up: sendChanged)
      if (ch) sendChanged(im.instanceMatrix, ps.length * 16);
    }
  }
  function layBloom() {
    dropAll(bloomG); bloomDirty = false; bloomPl = [];
    if (!bloomArr || !bloomKinds.length) return;
    const list = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!(bloomArr[y * w + x] || (bloomCur && bloomCur[y * w + x] > 0.002)) || ter[y * w + x] !== GROUND || (opt.blocked && opt.blocked(x, y))) continue;
      if (hash(x, y, 71) > bloomK) continue;
      const px = x + 0.15 + hash(x, y, 72) * 0.7, pz = y + 0.15 + hash(y, x, 73) * 0.7, s = (bloomKinds[0] === 'bush' ? 0.35 : 0.45) + hash(x, y, 74) * 0.3;
      list.push({ kind: 'under', variant: ui(pick(bloomKinds, hash(x, y, 75))) * 4 + ((hash(x, y, 76) * 3) | 0), x: px, z: pz, y: heightAt(px, pz) - 0.02, rot: hash(x, y, 77) * 6.3, s, sy: s, sx: s, ti: y * w + x });
    }
    // [n-fx] the fringe: by a Bloom tile's side that faces open ground, now and then a small plant (toadstools and
    // flowers, where the theme has them) somewhere in the outer part of the tile, so the rim the ground's shader draws
    // (view3d/bloom.js) has a few plants in it. (Two to a side, each the same fifth of a tile in, they stood in rows
    // along the tiles' sides: from the game camera a dotted line round the patch, an interface line, not growth.)
    const frK = bloomKinds.filter((k) => k !== 'bush' && k !== 'fern');
    if (frK.length) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!bloomArr[i] || ter[i] !== GROUND || (opt.blocked && opt.blocked(x, y))) continue;
      for (const [dx, dy, sd] of [[1, 0, 1], [-1, 0, 2], [0, 1, 3], [0, -1, 4]]) {
        const j = i + dy * w + dx; if (bloomArr[j] || ter[j] !== GROUND) continue;
        const n = hash(x, y, 80 + sd) < 0.4 ? 1 : 0;
        for (let k = 0; k < n; k++) {
          const t = 0.15 + hash(x * 3 + k, y, 90 + sd) * 0.7, inset = 0.25 + hash(x, y * 3 + k, 95 + sd) * 0.55;
          const px = dx ? x + 0.5 + dx * (0.5 - inset) : x + t, pz = dy ? y + 0.5 + dy * (0.5 - inset) : y + t, s = 0.24 + hash(x + k, y, 99 + sd) * 0.14;
          list.push({ kind: 'under', variant: ui(pick(frK, hash(x + k, y, 101 + sd))) * 4 + ((hash(x, y + k, 102 + sd) * 3) | 0), x: px, z: pz, y: heightAt(px, pz) - 0.02, rot: hash(x, y, 103 + sd + k) * 6.3, s, sy: s * 0.8, sx: s, ti: i });
        }
      }
    }
    instance(list, 1, bloomG); still(bloomG);
    bloomG.traverse((m) => { if (m.isInstancedMesh) m.castShadow = false; });
    // (each mesh's plants in instance()'s order, for growing them: the same grouping by kind and shape)
    const byKey = new Map();
    for (const p of list) { const k = p.kind + '|' + p.variant; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(p); }
    const groups = [...byKey.values()]; let gi = 0, left = 0;
    for (const im of bloomG.children) { if (!left) { left = getProp(groups[gi][0].kind, keyOf(groups[gi][0], 1)).length; gi++; } left--; bloomPl.push([im, groups[gi - 1]]); }
    growBloom(true);
  }
  return {
    nTrees, nUnder, prebuild, prepStats,
    setBloom(arr) { bloomArr = arr; bloomDirty = true; },
    // each frame: the Bloom's eased presence per tile, and whether it is changing
    bloomGrow(cur, busy) { bloomCur = cur; if (busy) growBloom(false); },
    update(cam, ents, camera, night = 0) {
      // the level of detail of each chunk by its distance from the camera ([trees6] see below)
      const p = camera.position;
      for (const c of chunks) c.d = Math.max(0, Math.hypot(c.cx - p.x, c.cy - p.y, c.cz - p.z) - CH * 0.7);
      if (queue.size || !chunks.settled) { chunks.sort((a, b) => a.d - b.d); queue.clear(); }   // (nearest first)
      camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const sel = []; let sig = '', need = false;
      for (const c of chunks) {
        if (!c.list.length) continue;
        // (with a margin and some give both ways: a chunk joins the meshes half a chunk before its box comes into view,
        // and leaves a whole chunk past it; it changes level of detail a tenth past the line; and the meshes are filled
        // at most once in FILL_EVERY ms, unless a chunk on screen is missing from them (a jump of the camera). Without
        // it, a scrolling camera crossed a chunk's edge or a level's line every few frames, and each crossing refilled
        // and uploaded every merged mesh in view, megabytes a time: dev/hitch3d.js counted 19 GB of buffer uploads in
        // a 10-minute game)
        const pad = c.inSel ? 3 + CH : 3 + CH / 2;
        cbox.min.set(c.cx - CH / 2 - pad, c.cy - 4, c.cz - CH / 2 - pad); cbox.max.set(c.cx + CH / 2 + pad, c.cy + 10, c.cz + CH / 2 + pad);
        if (!frustum.intersectsBox(cbox)) { c.inSel = false; continue; }
        // (one on screen that the meshes lack: filled at once; else the changes wait for FILL_EVERY)
        if (c.filled !== fillGen) { cbox.min.set(c.cx - CH / 2 - 3, c.cy - 4, c.cz - CH / 2 - 3); cbox.max.set(c.cx + CH / 2 + 3, c.cy + 10, c.cz + CH / 2 + 3); if (frustum.intersectsBox(cbox)) need = true; }
        // [trees6] every chunk in view at LOD 1, at every zoom and on every tier, but those past FAR_LOD (the
        // horizon of a low, zoomed-out camera, trees a few pixels tall). LOD 2 by distance made the far trees
        // impostors and LOD 0 the nearest chunks: from the game camera a wood was a patchwork of two or three kinds
        // that disagreed in colour, light and outline (the impostors 64 pixels a view, darker, smeared), and each
        // zoom step moved the seams through it (owner's note 92). Real LOD 1 trees to the far zoom cost about a
        // million more triangles on High and no measurable frame time (dev/env3d.js forest, the 1080p game at the
        // farthest zoom); LOD 0 stays for the gallery and the menu. The impostors still throw every tree's shadow.
        const d = c.d, l0 = c.inSel ? c.lod : -1, far = FAR_LOD * (l0 === 2 ? 0.9 : 1.1);
        let lod = d < far ? 1 : 2;
        c.inSel = true; c.lod = lod;
        if (!c.ok || !c.ok[lod]) { if (lacks(c, lod)) lod = lod !== 1 && (c.ok && c.ok[1] || !lacks(c, 1)) ? 1 : -1; if (lod >= 0) (c.ok || (c.ok = []))[lod] = true; }
        if (lod < 0) continue;
        sel.push([c, lod]); sig += c.cx + ',' + c.cz + ':' + lod + ';';
      }
      // (each part's time when it is long, in resStats.slow: what a long scenery.update was, for dev/hitch3d.js)
      let tp = performance.now();
      const lap = (name) => { const t = performance.now(), ms = t - tp; tp = t; hp(name, ms); if (ms > 6) { const e = slow[name] || (slow[name] = [0, 0, 0]); e[0]++; e[1] = Math.max(e[1], Math.round(ms)); e[2] += Math.round(ms); } };
      lap('select');
      if (performance.now() - covAt > 500) { covAt = performance.now(); cover(); lap('cover'); }
      if (sig !== selSig && (need || !selSig || performance.now() - fillAt > FILL_EVERY)) {
        selSig = sig; fillAt = performance.now(); fillGen++; for (const [c] of sel) c.filled = fillGen; fill(sel); lap('fill');
      } else if (mergeLeft) { fillMergesBudgeted(mergeLeft); lap('merge left'); }  // (its new meshes are made still as they are made)
      if (queue.size) { drain(6); lap('drain'); }
      chunks.settled = !queue.size;
      if (!near.at || Math.hypot(cam.tx - near.at[0], cam.tz - near.at[1]) > 5) { layNear(cam.tx, cam.tz); lap('layNear'); }
      if (bloomDirty && performance.now() - bloomAt > 400) { bloomAt = performance.now(); layBloom(); lap('layBloom'); }
      syncResources(ents); lap('resources');
      placeLights(cam, night);
    },
    resStats,
    // (the merge limit, for measuring: 0 draws every batch instanced as before)
    get mergeV() { return MERGE_V; }, set mergeV(v) { if (v !== MERGE_V) for (const c of chunks) c.mg = null; MERGE_V = v; selSig = ''; },
    setTier(TT) {
      msaa = TT.msaa > 0; group.traverse((m) => { if (m.material) a2c(m.material); }); selSig = '';
      near.on = TT.grass > 0; near.density = TT.grass || 0; near.lodK = TT.lod === 0 ? 1 : TT.lod === 1 ? 0.8 : 0.6; near.at = null;
    },
    dispose() { stage.scene.remove(group); group.traverse((m) => { if (m.isInstancedMesh) m.dispose(); }); },
  };
}
