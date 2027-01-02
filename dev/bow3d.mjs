// The bowstring against the bow, clip by clip, without a browser: builds the Archer in Node (a stub canvas for the
// painters), poses it with the model's own pose() as the bake does, skins the war bow's parts on the CPU and, for every
// baked frame of every clip, measures in the bow's own frame (the posed prop_L: limbs along z, the archer toward +y) where
// the string lies against the limbs. The limb's centre line and thickness come from the limb mesh's own rings, the
// string's from the string mesh's rings, sampled along each straight piece between them (a piece that cuts across a
// recurve's hook is caught even when its ends are clear). A string point beside a limb that lies on the target's side of
// the limb's centre line by more than the limb's half thickness is in front of, across or through the limb; a string
// point past the limb's tip along its line is outside the tip. A seated string prints zeros.
//   node dev/bow3d.mjs [--kind archer] [--lods 0,1] [--clips a,b] [--opts '{"cape":"long"}'] [--worst 6]
//        [--nock clip@frame,...: where the string's nock point is in the bow's frame then]
//        [--look out.jpg --at clip@phase,clip@phase ... [--red 1] [--tile 300]]   (pictures of the bow alone: whole, both
//        tips close, five views; --red paints the string red)
// Exit code 1 when any frame has a fault.
const ROOT = process.env.WT || new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const ctxStub = (S) => new Proxy({}, { get(t, k) {
  if (k === 'createImageData' || k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray((w || S) * (h || S) * 4), width: w || S, height: h || S });
  if (k === 'measureText') return () => ({ width: 1 });
  if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
  if (k in t) return t[k];
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { const c = ctxStub(this.width); c.canvas = this; return c; } };
const KIT = await import(ROOT + '/view3d/kit.js'), THREE = await import(ROOT + '/view3d/lib/three.module.js');
const o = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i]; }
const id = o.kind || 'archer', lods = (o.lods || '0,1').split(',').map(Number), WORST = +(o.worst || 6);
let bad = 0;

// a part's vertices skinned: rest positions (model space), four bone weights each
function soup(p, idx) {
  const g = p.geo, A = g.attributes.position, pos = new Float32Array(A.count * 3), bi = [], bw = [], v = new THREE.Vector3();
  for (let i = 0; i < A.count; i++) {
    v.fromBufferAttribute(A, i); if (p.xf) v.applyMatrix4(p.xf); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    let w = p.type === 'mesh' ? { [p.bone]: 1 } : typeof p.weights === 'function' ? p.weights(i, v.x, v.y, v.z) : null;
    if (!w && p.weights && p.weights.names) { w = {}; for (let j = 0; j < 4; j++) if (p.weights.weight[i * 4 + j] > 0) w[p.weights.names[p.weights.index[i * 4 + j]]] = p.weights.weight[i * 4 + j]; }
    const e = Object.entries(w || { root: 1 }).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, [, x]) => a + x, 0) || 1;
    for (let j = 0; j < 4; j++) { bi.push(e[j] ? idx[e[j][0]] : 0); bw.push(e[j] ? e[j][1] / s : 0); }
  }
  return { n: A.count, pos, bi, bw, out: new Float32Array(A.count * 3), p };
}
// the rings of a swept tube (seg + 1 vertices each, the first and last of a ring at the same place): their count and size
function rings(S) {
  const P = S.pos, same = (a, b) => Math.abs(P[a * 3] - P[b * 3]) + Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) + Math.abs(P[a * 3 + 2] - P[b * 3 + 2]) < 1e-6;
  let rs = 0; for (let i = 2; i < Math.min(S.n, 40); i++) if (same(0, i)) { rs = i + 1; break; }
  if (!rs) return null;
  // (a cap's rim repeats a ring's vertices: the rings end where one comes round again)
  let n = 0; while ((n + 1) * rs <= S.n && same(n * rs, n * rs + rs - 1) && !Array.from({ length: n }, (_, j) => j).some((j) => same(j * rs, n * rs) && same(j * rs + 1, n * rs + 1))) n++;
  return { rs, n };
}

for (const lod of lods) {
  const mod = await import(ROOT + '/view3d/models/' + id + '.js'), K = KIT.builder(id, lod), options = o.opts ? JSON.parse(o.opts) : {};
  const built = mod.build(K, { lod, options }) || {};
  const bones = K.bones, idx = {}; bones.forEach((b, i) => { idx[b.name] = i; });
  const objs = bones.map((b) => { const ob = new THREE.Object3D(); ob.name = b.name; new THREE.Matrix4().fromArray(b.m.elements).decompose(ob.position, ob.quaternion, ob.scale); ob.userData.p0 = ob.position.clone(); ob.userData.q0 = ob.quaternion.clone(); ob.userData.s0 = ob.scale.clone(); return ob; });
  bones.forEach((b, i) => { if (b.parent != null) objs[idx[b.parent]].add(objs[i]); });
  const BN = {}; bones.forEach((b, i) => { BN[b.name] = objs[i]; });
  objs[0].updateMatrixWorld(true);
  const restInv = objs.map((ob) => ob.matrixWorld.clone().invert());
  const P = { B: BN, data: built.data, meta: mod.meta, K: KIT, world(n) { objs[0].updateMatrixWorld(true); return BN[n].matrixWorld.clone(); } };
  const bowParts = K.parts.filter((p) => p.geo && /warBow/.test(p.src || '') && !p.variant);
  const strP = bowParts.find((p) => p.mat && /glow|string/.test(p.mat.name || '') ), limbP = bowParts.filter((p) => p.mat && /warhorn/.test(p.mat.name)).sort((a, b) => b.geo.attributes.position.count - a.geo.attributes.position.count)[0];
  if (!strP || !limbP) { console.log(id, 'LOD', lod, ': no bow string or limb found'); bad++; continue; }
  const ALL = bowParts.map((p) => soup(p, idx)), Sx = ALL[bowParts.indexOf(strP)], Lx = ALL[bowParts.indexOf(limbP)];
  const rS = rings(Sx), rL = rings(Lx);
  const M = bones.map(() => new THREE.Matrix4());
  const skin = (S) => {
    const e = M.map((m) => m.elements);
    for (let i = 0; i < S.n; i++) {
      const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2]; let ox = 0, oy = 0, oz = 0;
      for (let j = 0; j < 4; j++) { const w = S.bw[i * 4 + j]; if (!w) continue; const m = e[S.bi[i * 4 + j]];
        ox += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); oy += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); oz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]); }
      S.out[i * 3] = ox; S.out[i * 3 + 1] = oy; S.out[i * 3 + 2] = oz;
    }
  };
  // a ring's centre and (for the limb) its half thickness along the bow's y, in the bow's frame
  const toBow = new THREE.Matrix4(), tv = new THREE.Vector3();
  const centres = (S, R) => { const out = [];
    for (let r = 0; r < R.n; r++) { let cx = 0, cy = 0, cz = 0; const ys = [];
      for (let k = 0; k < R.rs - 1; k++) { const i = r * R.rs + k; tv.set(S.out[i * 3], S.out[i * 3 + 1], S.out[i * 3 + 2]).applyMatrix4(toBow); cx += tv.x; cy += tv.y; cz += tv.z; ys.push([tv.y, tv.z]); }
      const m = R.rs - 1; out.push({ x: cx / m, y: cy / m, z: cz / m, pts: ys }); }
    return out; };
  // the limb's centre line in (z, y), each half from the grip out; per point its half thickness across the line
  const limbLine = (C) => {
    const mid = C.reduce((b, c, i) => (Math.abs(c.z) < Math.abs(C[b].z) ? i : b), 0);
    const halves = [C.slice(mid).map((c) => c), C.slice(0, mid + 1).reverse()];
    return halves.map((H) => H.map((c, i) => {
      const a = H[Math.max(0, i - 1)], b = H[Math.min(H.length - 1, i + 1)], tz = b.z - a.z, ty = b.y - a.y, tl = Math.hypot(tz, ty) || 1;
      const sg = Math.sign(H[H.length - 1].z - H[0].z) || 1, nz = -ty / tl * sg, ny = tz / tl * sg;
      let ht = 0; for (const [py, pz] of c.pts) ht = Math.max(ht, Math.abs((pz - c.z) * nz + (py - c.y) * ny));
      return { z: c.z, y: c.y, nz, ny, tz: tz / tl, ty: ty / tl, ht };
    }));
  };
  // a string point against the nearer limb: signed offset along the limb's normal (+ toward the archer), how far
  // outside the limb's last ring along its line, and how far it is from the limb at all
  const against = (Lh, z, y) => {
    let best = null;
    for (const H of Lh) for (let i = 0; i + 1 < H.length; i++) {
      const a = H[i], b = H[i + 1], dz = b.z - a.z, dy = b.y - a.y, l2 = dz * dz + dy * dy || 1e-12;
      let t = ((z - a.z) * dz + (y - a.y) * dy) / l2; const past = i + 2 === H.length && t > 1 ? t - 1 : 0; t = Math.max(0, Math.min(1, t));
      const cz = a.z + dz * t, cy = a.y + dy * t, d = Math.hypot(z - cz, y - cy);
      if (!best || d < best.d) { const nz = a.nz + (b.nz - a.nz) * t, ny = a.ny + (b.ny - a.ny) * t, ht = a.ht + (b.ht - a.ht) * t;
        best = { d, s: (z - cz) * nz + (y - cy) * ny, ht, past: past * Math.sqrt(l2), u: (i + t) / (H.length - 1) }; }
    }
    return best;
  };
  const measure = () => {
    toBow.copy(objs[idx['prop_L']].matrixWorld).invert();
    const Lh = limbLine(centres(Lx, rL)), Cs = centres(Sx, rS);
    { const c = Cs[Cs.length >> 1]; measure.nock = [c.x, c.y, c.z]; }
    let worst = 0, past = 0, where = null, lift = 1;
    for (let r = 0; r + 1 < Cs.length; r++) for (let k = 0; k <= 8; k++) {
      const t = k / 8, z = Cs[r].z + (Cs[r + 1].z - Cs[r].z) * t, y = Cs[r].y + (Cs[r + 1].y - Cs[r].y) * t, b = against(Lh, z, y);
      if (!b || b.d > 4 * b.ht + 0.02) continue;
      const f = -b.s - b.ht; if (f > worst) { worst = f; where = 'limb ' + (z > 0 ? 'top' : 'bottom') + ' at ' + b.u.toFixed(2) + ' of its length'; }
      if (b.past > past) past = b.past;
      if (r > 0 && r + 2 < Cs.length) lift = Math.min(lift, b.s - b.ht);
    }
    return { worst, past, where, lift };
  };
  if (o.look) { await look(o.look, { K, objs, idx, M, restInv, P, built, mod, ALL, skin, options, lod }); continue; }
  const clips = Object.keys(mod.meta.clips).filter((n) => !o.clips || o.clips.split(',').includes(n));
  const rows = []; let tot = { frames: 0, bad: 0, worst: 0, past: 0, at: '' };
  for (const name of clips) {
    const c = mod.meta.clips[name], dur = c.dur || 1, n = Math.max(2, Math.min(480, c.frames || Math.round(dur * (c.fps || 30))));
    const r = { name, n, bad: 0, worst: 0, past: 0, at: 0, where: '' };
    for (let k = 0; k < n; k++) {
      const phase = k / n;
      for (const ob of objs) { ob.position.copy(ob.userData.p0); ob.quaternion.copy(ob.userData.q0); ob.scale.copy(ob.userData.s0); }
      mod.pose(P, name, phase, { t: phase * dur, dur, phase, loop: !!c.loop, data: built.data, options });
      objs[0].updateMatrixWorld(true);
      for (let i = 0; i < bones.length; i++) M[i].multiplyMatrices(objs[i].matrixWorld, restInv[i]);
      skin(Sx); skin(Lx);
      const m = measure();
      if (m.worst > 1e-4 || m.past > 1e-4) r.bad++;
      if (m.worst > r.worst) { r.worst = m.worst; r.at = phase; r.where = m.where; }
      if (m.past > r.past) r.past = m.past;
      if (o.nock && o.nock.split(',').includes(name + '@' + k)) { const R = rL, e = (r) => { let x = 0, y = 0, z = 0; for (let j = 0; j < R.rs - 1; j++) { const i = r * R.rs + j; x += Lx.out[i * 3]; y += Lx.out[i * 3 + 1]; z += Lx.out[i * 3 + 2]; } return [x, y, z].map((v) => (v / (R.rs - 1)).toFixed(3)).join(','); };
        console.log('   the string\'s nock in the bow\'s frame at', name + '@' + k, measure.nock.map((x) => x.toFixed(3)).join(', '), '; the tips in the model', e(R.n - 1), '|', e(0)); }
      // (drawn, the string should come back in the bow's plane: its nock's angle out of that plane)
      if (measure.nock[1] > 0.12) tot.plane = Math.max(tot.plane || 0, Math.atan2(Math.abs(measure.nock[0]), measure.nock[1]) * 180 / Math.PI);
      tot.lift = Math.min(tot.lift === undefined ? 1 : tot.lift, m.lift);
    }
    rows.push(r); tot.frames += n; tot.bad += r.bad; if (r.worst > tot.worst) { tot.worst = r.worst; tot.at = r.name + '@' + r.at.toFixed(2) + ' (' + r.where + ')'; } tot.past = Math.max(tot.past, r.past);
  }
  console.log(`${id} LOD ${lod}: string ${rS ? rS.n : '?'} rings, limb ${rL ? rL.n : '?'} rings; ${tot.frames} frames, ${tot.bad} with the string in front of or across a limb or past a tip; deepest ${(tot.worst * 1000).toFixed(1)} mm-tiles past the limb's centre line beyond its half thickness ${tot.at ? 'at ' + tot.at : ''}, furthest past a tip ${(tot.past * 1000).toFixed(1)}; the string's centre at least ${(tot.lift * 1000).toFixed(1)} off the limb's surface on the archer's side (its seat in the tips' nocks left out); drawn, the nock at most ${(tot.plane || 0).toFixed(1)} deg out of the bow's plane`);
  rows.sort((a, b) => b.worst - a.worst);
  for (const r of rows.slice(0, WORST)) if (r.bad) console.log(`   ${r.name.padEnd(10)} ${String(r.n).padStart(3)} fr, ${r.bad} bad, deepest ${(r.worst * 1000).toFixed(1)} @${r.at.toFixed(2)} ${r.where}, past a tip ${(r.past * 1000).toFixed(1)}`);
  if (tot.bad) bad++;
}
process.exitCode = bad ? 1 : 0;

// ---- pictures of the bow alone (a small CPU rasteriser: flat colours by material, one sun), five views of the whole bow
// and of each tip close, in the bow's own frame, plus the game's high camera on the whole bow; one row per pose
async function look(out, C) {
  const { objs, idx, M, restInv, P, built, mod, ALL, skin, options } = C, bones = C.K.bones;
  const fs = await import('fs'), { execFileSync } = await import('child_process');
  const COL = (m) => { const n = (m && m.name) || ''; return /glow|string/.test(n) ? (o.red ? [220, 30, 30] : [240, 236, 222]) : /warbone/.test(n) ? [222, 210, 182] : /sinew/.test(n) ? [120, 100, 72] : /leather/.test(n) ? [70, 52, 40] : /warhorn/.test(n) ? [214, 196, 156] : [150, 140, 120]; };
  const S = +(o.tile || 300), poses = (o.at || 'ready@0').split(','), cols = 7, buf = Buffer.alloc(cols * S * poses.length * S * 3);
  const lin = (c) => Math.pow(c / 255, 2.2), enc = (c) => 255 * Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2), nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  poses.forEach((ps, row) => {
    const [name, ph] = ps.split('@'), c = mod.meta.clips[name], dur = c.dur || 1, phase = +ph;
    for (const ob of objs) { ob.position.copy(ob.userData.p0); ob.quaternion.copy(ob.userData.q0); ob.scale.copy(ob.userData.s0); }
    mod.pose(P, name, phase, { t: phase * dur, dur, phase, loop: !!c.loop, data: built.data, options });
    objs[0].updateMatrixWorld(true);
    for (let i = 0; i < bones.length; i++) M[i].multiplyMatrices(objs[i].matrixWorld, restInv[i]);
    const bw = objs[idx['prop_L']].matrixWorld, toBow = bw.clone().invert(), tris = [];
    for (const S0 of ALL) { skin(S0); const g = S0.p.geo, I = g.index ? g.index.array : Array.from({ length: S0.n }, (_, i) => i), col = COL(S0.p.mat);
      for (let k = 0; k < I.length; k += 3) { const T = []; for (let j = 0; j < 3; j++) { const i = I[k + j]; T.push([S0.out[i * 3], S0.out[i * 3 + 1], S0.out[i * 3 + 2]]); } tris.push({ P: T, col }); } }
    // views in the bow's frame (x across, y toward the archer, z up the bow): [az about the bow's z from +x (side), el,
    // centre in the bow's frame (z), half width shown]
    const bp = (v) => new THREE.Vector3(...v).applyMatrix4(bw), bd = (v) => new THREE.Vector3(...v).transformDirection(bw);
    let zt = 0, zb = 0, yt = 0, yb = 0; for (const T of tris) for (const p of T.P) { const q = new THREE.Vector3(...p).applyMatrix4(toBow); if (q.z > zt) { zt = q.z; yt = q.y; } if (q.z < zb) { zb = q.z; yb = q.y; } }
    const V = [['side', 0, 0, 0, (zt - zb) * 0.56, 0.03], ['tip, side', 0, 0, zt - 0.045, 0.08, yt + 0.03], ['tip, 3/4 front', -50, 12, zt - 0.045, 0.08, yt + 0.03], ['tip, front (target)', -90, 5, zt - 0.045, 0.08, yt + 0.03], ['tip, archer\'s side', 90, 5, zt - 0.045, 0.08, yt + 0.03], ['low tip, side', 0, 0, zb + 0.045, 0.08, yb + 0.03], ['game camera', null]];
    V.forEach(([lab, az, el, zc, half, yc], col) => {
      let fwd, up, ctr, sc;
      if (az === null) { const a = -20 * Math.PI / 180, e = 55 * Math.PI / 180; fwd = nz([-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)]); const c = bp([0, 0, 0]); ctr = [c.x, c.y, c.z]; up = [0, 1, 0]; sc = S / (2 * (zt - zb) * 0.6); }
      else { const A = az * Math.PI / 180, E = el * Math.PI / 180, d = [Math.cos(A) * Math.cos(E), Math.sin(A) * Math.cos(E), Math.sin(E)], w = bd(d.map((x) => -x)); fwd = [w.x, w.y, w.z]; const u = bd([0, 0, 1]); up = [u.x, u.y, u.z]; const c = bp([0, yc, zc]); ctr = [c.x, c.y, c.z]; sc = S / (2 * half); }
      const right = nz([fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]]), upv = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], L = nz([-0.4, 0.8, 0.45]), img = new Float32Array(S * S * 3).fill(0), Z = new Float32Array(S * S).fill(1e9);
      for (let k = 0; k < S * S; k++) { img[k * 3] = 92; img[k * 3 + 1] = 104; img[k * 3 + 2] = 118; }
      for (const T of tris) {
        const X = [], Y = [], D = [];
        for (const p of T.P) { const q = [p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]]; X.push(S / 2 + dot(q, right) * sc); Y.push(S / 2 - dot(q, upv) * sc); D.push(dot(q, fwd)); }
        const den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(den) < 1e-9) continue;
        const u = T.P[1].map((x, q) => x - T.P[0][q]), w = T.P[2].map((x, q) => x - T.P[0][q]); let n = nz([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
        if (dot(n, fwd) > 0) n = n.map((x) => -x);
        const lit = 0.32 + 0.1 * n[1] + 0.8 * Math.max(0, dot(n, L)), c = T.col.map((v) => enc(lin(v) * lit));
        const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(S - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(S - 1, Math.ceil(Math.max(...Y)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, a = ((Y[1] - Y[2]) * (px - X[2]) + (X[2] - X[1]) * (py - Y[2])) / den, b = ((Y[2] - Y[0]) * (px - X[2]) + (X[0] - X[2]) * (py - Y[2])) / den, cc = 1 - a - b;
          if (a < 0 || b < 0 || cc < 0) continue; const d = a * D[0] + b * D[1] + cc * D[2], kk = y * S + x; if (d >= Z[kk]) continue; Z[kk] = d;
          img[kk * 3] = c[0]; img[kk * 3 + 1] = c[1]; img[kk * 3 + 2] = c[2];
        }
      }
      const X0 = col * S, Y0 = row * S;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let q = 0; q < 3; q++) buf[((Y0 + y) * cols * S + X0 + x) * 3 + q] = Math.round(img[(y * S + x) * 3 + q]);
      // a label: a dark bar at the top-left (the text goes in the file name list printed below)
      for (let y = 0; y < 4; y++) for (let x = 0; x < S; x++) for (let q = 0; q < 3; q++) buf[((Y0 + y) * cols * S + X0 + x) * 3 + q] = 30;
    });
  });
  const ppm = out.replace(/\.\w+$/, '.ppm');
  fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${cols * S} ${poses.length * S}\n255\n`), buf]));
  const FF = process.env.FFMPEG || process.env.HOME + '/miniconda3/envs/ffmpeg/bin/ffmpeg';
  execFileSync(FF, ['-loglevel', 'error', '-y', '-i', ppm, '-q:v', '3', out]); fs.unlinkSync(ppm);
  console.log('wrote', out, ': rows', poses.join(' | '), '; columns: side, top tip side, top tip 3/4 front, top tip front (target side), top tip archer\'s side, bottom tip side, game camera');
}
