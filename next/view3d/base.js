// Base meshes for living things: sculpted anatomy from free (CC0) sources, converted once by dev/basemesh.js into
// view3d/base/<name>.bin (cleaned, oriented, three LODs, skin weights to one of our rigs). This file loads one and
// hands a model's build() the body at the requested LOD, already bound to the rig's bone names; the model then dresses
// it with its own parts (fur, garments, gear) as before. Sources and licences: view3d/base/SOURCES.md.
//
//   import * as BASE from '../base.js';
//   const HM = await BASE.load('human_m');                    // top level of the model module (modules may await)
//   export function build(K, { lod }) {
//     ... make the rig's bones (BODY.bones, or the model's own) ...
//     const body = BASE.fitTo(HM, H.skeleton('archer').bones);   // optional: another preset's proportions
//     BASE.skin(K, body, { lod, mat: K.M.custom({...}), parts: ['skin'], color: (p, n, part) => [r, g, b] });
//     BASE.shell(K, body, { lod, select: (c, n) => c[1] > 0.56, offset: 0.006, mat: K.M.cloth() });   // a cap, a sleeve
//   }
//
// A base: { name, header (the file's record: source, licence, rig, skeleton, parts), bones (names), skeleton
// ([{ name, parent, head, tail }], the rest it was fitted to), lods: [{ pos: Float32Array (x3), uv, idx, bi, bw
// (Uint8 x4, weights sum 255), part (Uint8 a triangle: an index into parts, the source's parts and the garment zones
// cut on the full mesh), nrm (Float32 x3: the full sculpt's normals), tris, verts }], landmarks (header.landmarks) }.
//
// Fitting: fitTo(base, skeleton, o) moves every vertex by the blend (its own skin weights) of per-bone affine maps,
// each base bone onto the same-named bone of `skeleton` (turned, stretched along it, o.girth across it: number or
// { bone: k }), so one sculpt serves every preset of the rig (a taller, lighter fey; a heavier flamer). o.morph(p,
// part, i) -> p is applied after (pointed ears, a longer jaw). Results are cached per base and key.
const cache = new Map();

// ---------------------------------------------------------------- loading
function baseURL() { return new URL('./base/', import.meta.url); }
export async function load(name, o = {}) {
  if (cache.has(name)) return cache.get(name);
  const p = (async () => {
    let buf;
    if (typeof window === 'undefined' && typeof process !== 'undefined') {
      const fs = await import('fs'); const { fileURLToPath } = await import('url');
      buf = fs.readFileSync(fileURLToPath(new URL(name + '.bin', baseURL()))); buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } else {
      const r = await fetch(o.url || new URL(name + '.bin', baseURL())); if (!r.ok) throw new Error('base mesh ' + name + ': ' + r.status);
      buf = await r.arrayBuffer();
    }
    return decode(buf, name);
  })();
  cache.set(name, p);
  return p;
}
export function decode(buf, name = '?') {
  const dv = new DataView(buf), magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'BAMB') throw new Error('base mesh ' + name + ': not a base mesh file');
  const jl = dv.getUint32(8, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, jl))), at = 12 + jl;
  const mn = header.box.min, mx = header.box.max;
  const lods = header.lods.map((L) => {
    const q = new Uint16Array(buf, at + L.pos, L.verts * 3), pos = new Float32Array(L.verts * 3);
    for (let i = 0; i < q.length; i++) { const k = i % 3; pos[i] = mn[k] + (q[i] / 65535) * (mx[k] - mn[k]); }
    let uv = null;
    if (L.uv !== undefined) { const u = new Uint16Array(buf, at + L.uv, L.verts * 2); uv = new Float32Array(L.verts * 2); for (let i = 0; i < u.length; i++) uv[i] = u[i] / 65535; }
    const idx = L.idx32 ? new Uint32Array(buf, at + L.idx, L.tris * 3) : new Uint16Array(buf, at + L.idx, L.tris * 3);
    const out = { verts: L.verts, tris: L.tris, pos, uv, idx: Uint32Array.from(idx), bi: new Uint8Array(buf, at + L.bones, L.verts * 4).slice(), bw: new Uint8Array(buf, at + L.weights, L.verts * 4).slice(), part: new Uint8Array(buf, at + L.part, L.tris).slice() };
    out.key = weldKeys(out.pos, mn, mx);
    // the fine mesh's normals (octahedral bytes); a file without them gets the coarse mesh's own
    if (L.nrm !== undefined) { const o = new Int8Array(buf, at + L.nrm, L.verts * 2); out.nrm = new Float32Array(L.verts * 3); for (let i = 0; i < L.verts; i++) { const n = octDec(o[i * 2] / 127, o[i * 2 + 1] / 127); out.nrm.set(n, i * 3); } }
    else out.nrm = normals(out);
    return out;
  });
  return { name: header.name, header, bones: header.bones, skeleton: header.skeleton, parts: header.parts, landmarks: header.landmarks || {}, lods, bytes: buf.byteLength };
}
function octDec(x, y) {
  let z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * Math.sign(ox || 1); y = (1 - Math.abs(ox)) * Math.sign(y || 1); }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
// vertices that share a place (both sides of a UV seam) get one key, so normals and shells do not split there
function weldKeys(pos, mn, mx) {
  const m = new Map(), key = new Int32Array(pos.length / 3), s = 1e5 / Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2], 1e-9);
  for (let i = 0; i < key.length; i++) { const k = Math.round(pos[i * 3] * s) + ',' + Math.round(pos[i * 3 + 1] * s) + ',' + Math.round(pos[i * 3 + 2] * s); let j = m.get(k); if (j === undefined) { j = m.size; m.set(k, j); } key[i] = j; }
  return key;
}
function normals(L, pos = L.pos) {
  const nk = Math.max(...L.key) + 1, acc = new Float64Array(nk * 3), n = new Float32Array(L.verts * 3);
  for (let t = 0; t < L.tris; t++) {
    const a = L.idx[t * 3], b = L.idx[t * 3 + 1], c = L.idx[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;     // area-weighted
    for (const v of [a, b, c]) { const k = L.key[v]; acc[k * 3] += nx; acc[k * 3 + 1] += ny; acc[k * 3 + 2] += nz; }
  }
  for (let i = 0; i < L.verts; i++) { const k = L.key[i], x = acc[k * 3], y = acc[k * 3 + 1], z = acc[k * 3 + 2], l = Math.hypot(x, y, z) || 1; n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l; }
  return n;
}

// ---------------------------------------------------------------- fitting to another skeleton
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrmz = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function rotFromTo(a, b) {
  const v = cross(a, b), c = dot(a, b); if (c < -0.999999) return [-1, 0, 0, 0, 1, 0, 0, 0, -1];
  const k = 1 / (1 + c), [x, y, z] = v;
  return [x * x * k + c, x * y * k - z, x * z * k + y, y * x * k + z, y * y * k + c, y * z * k - x, z * x * k - y, z * y * k + x, z * z * k + c];
}
export function fitTo(base, skeleton, o = {}) {
  const key = (o.key || JSON.stringify(skeleton.map((b) => [b.name, b.head, b.tail]))) + '|' + JSON.stringify(o.girth || 1);
  base._fits = base._fits || new Map();
  if (base._fits.has(key)) return base._fits.get(key);
  const byName = Object.fromEntries(skeleton.map((b) => [b.name, b]));
  const maps = base.skeleton.map((sb) => {
    const rb = byName[sb.name] || sb, ds = sub(sb.tail, sb.head), dr = sub(rb.tail, rb.head), ls = Math.hypot(...ds), lr = Math.hypot(...dr);
    const g = typeof o.girth === 'number' ? o.girth : (o.girth && o.girth[sb.name]) || 1;
    return { R: ls > 1e-6 && lr > 1e-6 ? rotFromTo(nrmz(ds), nrmz(dr)) : [1, 0, 0, 0, 1, 0, 0, 0, 1], sh: sb.head, rh: rb.head, ax: ls > 1e-6 ? nrmz(ds) : [0, 1, 0], k: ls > 1e-6 && lr > 1e-6 ? lr / ls : 1, g };
  });
  const map = (m, p) => {
    const d = sub(p, m.sh), a = dot(d, m.ax), al = [m.ax[0] * a, m.ax[1] * a, m.ax[2] * a], ac = sub(d, al);
    const v = [al[0] * m.k + ac[0] * m.g, al[1] * m.k + ac[1] * m.g, al[2] * m.k + ac[2] * m.g], R = m.R;
    return [m.rh[0] + R[0] * v[0] + R[1] * v[1] + R[2] * v[2], m.rh[1] + R[3] * v[0] + R[4] * v[1] + R[5] * v[2], m.rh[2] + R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
  };
  const lods = base.lods.map((L) => {
    const pos = new Float32Array(L.pos.length), nrm = new Float32Array(L.pos.length), partOfV = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) for (let k = 0; k < 3; k++) partOfV[L.idx[t * 3 + k]] = L.part[t];
    for (let i = 0; i < L.verts; i++) {
      const p = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]]; let q = [0, 0, 0];
      for (let k = 0; k < 4; k++) { const w = L.bw[i * 4 + k] / 255; if (!w) continue; const r = map(maps[L.bi[i * 4 + k]], p); q = [q[0] + r[0] * w, q[1] + r[1] * w, q[2] + r[2] * w]; }
      if (o.morph) q = o.morph(q, base.parts[partOfV[i]], i, p);
      pos[i * 3] = q[0]; pos[i * 3 + 1] = q[1]; pos[i * 3 + 2] = q[2];
      // the normal turns with the blend of the bones' turns (stretch ignored: it changes a limb's length, not its facing)
      const n0 = [L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]]; let n = [0, 0, 0];
      for (let k = 0; k < 4; k++) { const w = L.bw[i * 4 + k] / 255; if (!w) continue; const R = maps[L.bi[i * 4 + k]].R; n = [n[0] + w * (R[0] * n0[0] + R[1] * n0[1] + R[2] * n0[2]), n[1] + w * (R[3] * n0[0] + R[4] * n0[1] + R[5] * n0[2]), n[2] + w * (R[6] * n0[0] + R[7] * n0[1] + R[8] * n0[2])]; }
      nrm.set(nrmz(n), i * 3);
    }
    const out = Object.assign({}, L, { pos, nrm }); if (o.morph) out.nrm = normals(out, pos); return out;
  });
  const fit = Object.assign({}, base, { lods, skeleton: skeleton.filter((b) => base.bones.includes(b.name)).map((b) => ({ name: b.name, parent: b.parent, head: b.head, tail: b.tail })) });
  base._fits.set(key, fit);
  return fit;
}

// Reshape a base by its own bones (L2's heroic proportions: a bigger head, thicker limbs, bigger paws): spec[bone] =
// { s: scale about the bone's head, a: along the bone only, c: across it only }, each vertex moved by the blend of its
// bones' scalings (its skin weights), so a joint stays whole. o.morph(q, part, i, p0) as fitTo's. Normals are rebuilt.
export function reshape(base, spec, o = {}) {
  const SKB = Object.fromEntries(base.skeleton.map((b) => [b.name, b]));
  const maps = base.bones.map((n) => {
    const b = SKB[n], e = spec[n]; if (!b || !e) return null;
    const ax = nrmz(sub(b.tail, b.head)), sa = e.a ?? e.s ?? 1, sc = e.c ?? e.s ?? 1, tr = e.t || [0, 0, 0];
    return (p) => { const d = sub(p, b.head), a = dot(d, ax), ac = [d[0] - ax[0] * a, d[1] - ax[1] * a, d[2] - ax[2] * a]; return [b.head[0] + ax[0] * a * sa + ac[0] * sc + tr[0], b.head[1] + ax[1] * a * sa + ac[1] * sc + tr[1], b.head[2] + ax[2] * a * sa + ac[2] * sc + tr[2]]; };
  });
  const lods = base.lods.map((L) => {
    const pos = new Float32Array(L.pos.length), partOfV = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) for (let k = 0; k < 3; k++) partOfV[L.idx[t * 3 + k]] = L.part[t];
    for (let i = 0; i < L.verts; i++) {
      const p = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]]; let q = [0, 0, 0], ws = 0;
      for (let k = 0; k < 4; k++) { const w = L.bw[i * 4 + k] / 255; if (!w) continue; const m = maps[L.bi[i * 4 + k]], r = m ? m(p) : p; q = [q[0] + r[0] * w, q[1] + r[1] * w, q[2] + r[2] * w]; ws += w; }
      q = ws ? q.map((x) => x / ws) : p;
      if (o.morph) q = o.morph(q, base.parts[partOfV[i]], i, p);
      pos.set(q, i * 3);
    }
    const out = Object.assign({}, L, { pos }); out.nrm = normals(out, pos); return out;
  });
  return Object.assign({}, base, { lods });
}

// ---------------------------------------------------------------- edge pieces
// Cards on the outline (DESIGN.md L4: primaries, tail fan, ruff, mane, tufts): flat alpha-cut blades, each a strip of
// o.seg segments from its root p along d (unit) for len tiles, wid wide along w (unit, across the blade), bending by
// bend (a vector, tiles at the tip, growing with the square of the distance along), textured by uv [u0, v0, u1, v1]
// (u across, v from root to tip) and skinned by wt ({ bone: w }, or (x, y, z) -> { bone: w }). One skinned geometry
// for all of them (use a double-sided cutout material).
export function cards(K, list, mat, o = {}) {
  if (!list.length) return null;
  const THREE = K.THREE, seg = o.seg ?? 2, pos = [], nor = [], uv = [], idx = [], wts = [];
  for (const c of list) {
    const n = nrmz(cross(c.w, c.d)), base = pos.length / 3, [u0, v0, u1, v1] = c.uv || [0, 0, 1, 1], bend = c.bend || [0, 0, 0];
    for (let i = 0; i <= seg; i++) {
      const s = i / seg, b2 = s * s, taper = 1 - (c.taper ?? 0) * s;
      for (const side of [-0.5, 0.5]) {
        const q = [0, 1, 2].map((k) => c.p[k] + c.d[k] * c.len * s + c.w[k] * c.wid * side * taper + bend[k] * b2);
        pos.push(...q); nor.push(...n); uv.push(side < 0 ? u0 : u1, v0 + (v1 - v0) * s);
        wts.push(typeof c.wt === 'function' ? c.wt(q[0], q[1], q[2]) : c.wt);
      }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return K.skin(g, mat, (i) => wts[i], { label: o.label || 'base.cards', shadow: o.shadow });
}

// ---------------------------------------------------------------- handing parts to the kit
// the triangles of the chosen parts (names, or a function (partName) -> bool), with o.select(centroid, normal, part, triangle)
// -> bool to cut a region (a cap's crown, a sleeve), as one indexed geometry with position, normal, uv, color, and
// the skin weights in the kit's ready form
function extract(K, base, o) {
  const L = base.lods[Math.min(o.lod | 0, base.lods.length - 1)], THREE = K.THREE;
  const okPart = typeof o.parts === 'function' ? o.parts : o.parts ? (n) => o.parts.includes(n) : () => true;
  const tri = [];
  for (let t = 0; t < L.tris; t++) {
    const pn = base.parts[L.part[t]]; if (!okPart(pn)) continue;
    if (o.select) {
      const a = L.idx[t * 3], b = L.idx[t * 3 + 1], c = L.idx[t * 3 + 2];
      const cen = [0, 1, 2].map((k) => (L.pos[a * 3 + k] + L.pos[b * 3 + k] + L.pos[c * 3 + k]) / 3), nn = nrmz([0, 1, 2].map((k) => L.nrm[a * 3 + k] + L.nrm[b * 3 + k] + L.nrm[c * 3 + k]));
      if (!o.select(cen, nn, pn, t)) continue;
    }
    tri.push(t);
  }
  const remap = new Map(), pos = [], nor = [], uv = [], col = [], idx = [], wi = [], ww = [], vlist = [];
  const off = o.offset || 0;
  for (const t of tri) for (let k = 0; k < 3; k++) {
    const v = L.idx[t * 3 + k]; let j = remap.get(v);
    if (j === undefined) {
      j = vlist.length; remap.set(v, j); vlist.push(v);
      let p = [L.pos[v * 3], L.pos[v * 3 + 1], L.pos[v * 3 + 2]]; const n = [L.nrm[v * 3], L.nrm[v * 3 + 1], L.nrm[v * 3 + 2]];
      const d = typeof off === 'function' ? off(p, n) : off;
      if (d) p = [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
      pos.push(...p); nor.push(...n);
      if (o.uv) { const u = o.uv(p, n); uv.push(u[0], u[1]); } else if (L.uv) uv.push(L.uv[v * 2], L.uv[v * 2 + 1]);
      if (o.color) { const c = o.color(p, n, base.parts[L.part[t]], v); col.push(c[0], c[1], c[2]); }
      for (let q = 0; q < 4; q++) { wi.push(L.bi[v * 4 + q]); ww.push(L.bw[v * 4 + q] / 255); }
    }
    idx.push(j);
  }
  // o.rim: the shell's open edge turned back down to the body (its thickness), so a cap or a cuff does not read as
  // paper floating off the skin. Each border edge (used by one chosen triangle) gets a quad from the offset edge to
  // the same edge at o.rimIn (tiles off the body: a little inside it, default -0.001), facing away from the shell.
  if (o.rim && off) {
    // (edges are counted by place, not by vertex: both sides of a UV seam are one edge, not a border)
    const kk = (j) => L.key[vlist[j]], ec = new Map(), ek = (a, b) => { a = kk(a); b = kk(b); return a < b ? a + ':' + b : b + ':' + a; };
    for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const e = ek(idx[i + k], idx[i + (k + 1) % 3]); ec.set(e, (ec.get(e) || 0) + 1); }
    const low = new Map(), rimIn = o.rimIn ?? -0.001;
    const lowOf = (j, dir) => {
      let q = low.get(j); if (q !== undefined) return q;
      const v = vlist[j], p = [L.pos[v * 3], L.pos[v * 3 + 1], L.pos[v * 3 + 2]], n = [L.nrm[v * 3], L.nrm[v * 3 + 1], L.nrm[v * 3 + 2]];
      q = pos.length / 3; low.set(j, q);
      pos.push(p[0] + n[0] * rimIn, p[1] + n[1] * rimIn, p[2] + n[2] * rimIn); nor.push(...dir);
      if (uv.length) uv.push(uv[j * 2], uv[j * 2 + 1]);
      if (col.length) col.push(col[j * 3] * 0.6, col[j * 3 + 1] * 0.6, col[j * 3 + 2] * 0.6);
      for (let k = 0; k < 4; k++) { wi.push(wi[j * 4 + k]); ww.push(ww[j * 4 + k]); }
      return q;
    };
    const n0 = idx.length;
    for (let i = 0; i < n0; i += 3) for (let k = 0; k < 3; k++) {
      const a = idx[i + k], b = idx[i + (k + 1) % 3]; if (ec.get(ek(a, b)) !== 1) continue;
      const pa = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], pb = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], na = [nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]];
      const d = nrmz(cross(na, sub(pb, pa))), out = [-d[0], -d[1], -d[2]];   // n x e points into the triangle
      const a0 = lowOf(a, out), b0 = lowOf(b, out);
      idx.push(a, b0, b, a, a0, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData.keepNormals = true;
  return { g, weights: { names: base.bones, index: Uint8Array.from(wi), weight: Float32Array.from(ww) }, vlist, L };
}
// the body itself: K.skin of the chosen parts. o: { lod, mat, parts, select, color(p, n, part, v) -> [r, g, b] (linear,
// multiplies the material's colour), uv(p, n) -> [u, v] (else the source's UVs), label, shadow, variant, unless }
export function skin(K, base, o = {}) {
  const e = extract(K, base, o);
  if (!e.vlist.length) return null;
  return K.skin(e.g, o.mat, e.weights, { label: o.label || 'base.' + base.name, shadow: o.shadow, variant: o.variant, unless: o.unless });
}
// a shell over a region of the body (a cap, a sleeve, a collar, a coat): the region's triangles pushed out along the
// normals by o.offset (tiles, or (p, n) -> tiles), skinned with the body's own weights so it moves with it. Same
// options as skin, and o.rim (true: close the open edge back down to the body, see extract) and o.rimIn.
export function shell(K, base, o = {}) { return skin(K, base, Object.assign({ label: 'base.shell' }, o)); }
// points on the body, for placing gear: the vertices of a region with their normals (rest pose)
export function points(base, lod, select) {
  const L = base.lods[lod], out = [];
  for (let i = 0; i < L.verts; i++) { const p = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], n = [L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]]; if (!select || select(p, n)) out.push({ p, n, i }); }
  return out;
}
// the body's extent along y at a height band (a quick section: centre and half widths), for fitting rings of gear
export function section(base, lod, y, band = 0.004, select) {
  const pts = points(base, lod, (p) => Math.abs(p[1] - y) < band && (!select || select(p)));
  if (!pts.length) return null;
  const xs = pts.map((q) => q.p[0]), zs = pts.map((q) => q.p[2]);
  const mnx = Math.min(...xs), mxx = Math.max(...xs), mnz = Math.min(...zs), mxz = Math.max(...zs);
  return { c: [(mnx + mxx) / 2, y, (mnz + mxz) / 2], rx: (mxx - mnx) / 2, rz: (mxz - mnz) / 2, n: pts.length };
}

// ---------------------------------------------------------------- shell fur on a base mesh
// The Court library's furCoat (parts/court_creature.js) grows its shells on a lofted body (rings); a sculpted body has
// no rings, so this grows the same shells on the base mesh itself: copies of the chosen region pushed out along the
// normal, leaning along o.flow(p, n) -> [x, y, z] (the direction the hair lies), drooping a little, alpha-tested
// against the library's strand layers (M.shell0..3), coloured by the library's coat pattern (C.coat), skinned with
// the body's weights. o: { lod, mats (the library's mats(K)), coat (fn(x, y, z, nx, ny, nz) -> THREE.Color), under
// (hex), shells (6 / 3 / 0 by LOD), length (tiles, or (p, n) -> tiles), lean, droop, rep, uv(p, n) -> [u, v] (strand
// layout; a projection is needed: the source's UV islands differ in scale), parts, select, tipDark }
export function fur(K, base, o = {}) {
  const lod = o.lod | 0, n = o.shells ?? [6, 3, 0][lod]; if (!n) return [];
  const THREE = K.THREE, M = o.mats, under = new THREE.Color(o.under ?? 0xd6c8ae), lean = o.lean ?? 1.2, droop = o.droop ?? 0.3, out = [];
  const lenF = typeof o.length === 'function' ? o.length : () => o.length ?? 0.02;
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    const e = extract(K, base, Object.assign({}, o, {
      offset: null,
      color: (p, nn) => { const c = o.coat(p[0], p[1], p[2], nn[0], nn[1], nn[2]); const m = under.clone().lerp(c, Math.min(1, Math.max(0, t * 1.7 - 0.1))); const dk = (o.tipDark ?? 0.5) * Math.max(0, (t - 0.7) / 0.3) * Math.max(0, Math.min(1, 1.2 - (m.r + m.g + m.b) * 1.1)); const sh = (0.7 + 0.38 * t) * (1 - dk); return [m.r * sh, m.g * sh, m.b * sh]; },
    }));
    const P = e.g.attributes.position, N = e.g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)], nn = [N.getX(i), N.getY(i), N.getZ(i)], L = lenF(p, nn) * t;
      let f = o.flow ? o.flow(p, nn) : [0, 0, -1]; const d = dot(f, nn); f = [f[0] - nn[0] * d, f[1] - nn[1] * d, f[2] - nn[2] * d];
      P.setXYZ(i, p[0] + nn[0] * L + f[0] * L * lean, p[1] + nn[1] * L + f[1] * L * lean - droop * L * t, p[2] + nn[2] * L + f[2] * L * lean);
    }
    out.push(K.skin(e.g, M.shell(Math.min(3, Math.floor((k - 1) / n * 4)), o.rep || [1, 1]), e.weights, { label: 'base.fur', shadow: false }));
  }
  return out;
}
// triangle and byte counts, for reports
export function stats(base) { return { bytes: base.bytes, lods: base.lods.map((L) => ({ tris: L.tris, verts: L.verts })) }; }

// A base in the format of body.js's supplied meshes (BODY.figure(K, { supplied: { head, body } })): { lod0, lod1,
// lod2 } of { position, index, normal, uv, bones, joints, weights }, the triangles of the parts parts(name) accepts
// (all by default). Positions are the rig's rest as baked (fitTo first for another preset).
// o.select(centroid, normal, part, triangle, lod) -> false leaves a triangle out (as in skin).
export function meshSet(base, parts, o = {}) {
  const ok = typeof parts === 'function' ? parts : parts ? (n) => parts.includes(n) : () => true, set = {};
  base.lods.forEach((L, k) => {
    const remap = new Map(), position = [], normal = [], uv = [], joints = [], weights = [], index = [];
    for (let t = 0; t < L.tris; t++) {
      if (!ok(base.parts[L.part[t]])) continue;
      if (o.select) {
        const a = L.idx[t * 3], b = L.idx[t * 3 + 1], c = L.idx[t * 3 + 2];
        const cen = [0, 1, 2].map((k) => (L.pos[a * 3 + k] + L.pos[b * 3 + k] + L.pos[c * 3 + k]) / 3), nn = nrmz([0, 1, 2].map((k) => L.nrm[a * 3 + k] + L.nrm[b * 3 + k] + L.nrm[c * 3 + k]));
        if (!o.select(cen, nn, base.parts[L.part[t]], t, k)) continue;
      }
      for (let c = 0; c < 3; c++) {
        const v = L.idx[t * 3 + c]; let j = remap.get(v);
        if (j === undefined) {
          j = remap.size; remap.set(v, j);
          for (let q = 0; q < 3; q++) { position.push(L.pos[v * 3 + q]); normal.push(L.nrm[v * 3 + q]); }
          if (L.uv) uv.push(L.uv[v * 2], L.uv[v * 2 + 1]);
          for (let q = 0; q < 4; q++) { joints.push(L.bi[v * 4 + q]); weights.push(L.bw[v * 4 + q] / 255); }
        }
        index.push(j);
      }
    }
    set['lod' + k] = { position, index, normal, uv: L.uv ? uv : undefined, bones: base.bones, joints, weights };
  });
  return set;
}
