// Cloth against the body, clip by clip, without a browser: builds a kind in Node (a stub canvas for the painters), poses
// it with the model's own pose() exactly as the bake does, skins the cloth and the body on the CPU and, for every baked
// frame of every clip, counts the cloth's vertices inside the body (deeper than --tol under the posed skin, the quiver
// or other gear; against the nearest skin vertex and its normal), under the ground, and the largest stretch of a cloth
// edge against its rest length. A cloak that keeps off the body and stays one sheet prints zeros.
//   node dev/cloth3d.mjs [--kinds archer,stormcaller,oracle,sentinel,veilblade] [--lods 0,1] [--tol 0.004] [--clips a,b]
//        [--opts '{"cape":"long"}'] [--worst 6] [--dump clip@phase]
// Exit code 1 when a kind is over --max-in (default 0 vertices-frames) or --max-stretch (default 1.35).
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
const kinds = (o.kinds || 'archer,stormcaller,oracle,sentinel,veilblade').split(','), lods = (o.lods || '0,1').split(',').map(Number);
const TOL = +(o.tol || 0.004), WORST = +(o.worst || 6), CLOTH = new RegExp(o.cloth || 'hunterCape|capelet|briarCloak|hoodDown'), GEAR = /warQuiver|beltKit/;
let bad = 0;
for (const id of kinds) for (const lod of lods) {
  const mod = await import(ROOT + '/view3d/models/' + id + '.js'), K = KIT.builder(id, lod), options = o.opts ? JSON.parse(o.opts) : {};
  const built = mod.build(K, { lod, options }) || {};
  const bones = K.bones, idx = {}; bones.forEach((b, i) => { idx[b.name] = i; });
  const objs = bones.map((b) => { const ob = new THREE.Object3D(); ob.name = b.name; new THREE.Matrix4().fromArray(b.m.elements).decompose(ob.position, ob.quaternion, ob.scale); ob.userData.p0 = ob.position.clone(); ob.userData.q0 = ob.quaternion.clone(); ob.userData.s0 = ob.scale.clone(); return ob; });
  bones.forEach((b, i) => { if (b.parent != null) objs[idx[b.parent]].add(objs[i]); });
  const BN = {}; bones.forEach((b, i) => { BN[b.name] = objs[i]; });
  objs[0].updateMatrixWorld(true);
  const restInv = objs.map((ob) => ob.matrixWorld.clone().invert());
  const P = { B: BN, data: built.data, meta: mod.meta, K: KIT, world(n) { objs[0].updateMatrixWorld(true); return BN[n].matrixWorld.clone(); } };
  // the parts as vertex soups with four weights each: cloth, and what it must keep out of
  const soup = (parts) => {
    const pos = [], nor = [], bi = [], bw = [], edges = [], tris = [], part = [], names = [];
    for (const p of parts) {
      let g = p.geo; if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); }
      const A = g.attributes.position, N = g.attributes.normal, base = pos.length / 3, xf = p.type === 'mesh' && p.xf ? p.xf : null, v = new THREE.Vector3(), nn = new THREE.Vector3();
      const nm = xf ? new THREE.Matrix3().getNormalMatrix(xf) : null, bm = p.type === 'mesh' ? objs[idx[p.bone]].matrixWorld : null;
      names.push(src(p).replace(/[ ()]/g, '') + (names.length));
      for (let i = 0; i < A.count; i++) {
        part.push(names.length - 1);
        v.fromBufferAttribute(A, i); nn.fromBufferAttribute(N, i);
        if (p.type === 'skin' && p.xf) { v.applyMatrix4(p.xf); }
        if (p.type === 'mesh') { if (xf) { v.applyMatrix4(xf); nn.applyMatrix3(nm).normalize(); } v.applyMatrix4(bm); nn.transformDirection(bm); }
        pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z);
        let w = p.type === 'mesh' ? { [p.bone]: 1 } : typeof p.weights === 'function' ? p.weights(i, v.x, v.y, v.z) : null;
        if (!w && p.weights && p.weights.names) { w = {}; for (let j = 0; j < 4; j++) if (p.weights.weight[i * 4 + j] > 0) w[p.weights.names[p.weights.index[i * 4 + j]]] = p.weights.weight[i * 4 + j]; }
        const e = Object.entries(w || { root: 1 }).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, [, x]) => a + x, 0) || 1;
        for (let j = 0; j < 4; j++) { bi.push(e[j] ? idx[e[j][0]] : 0); bw.push(e[j] ? e[j][1] / s : 0); }
      }
      const I = g.index ? g.index.array : Array.from({ length: A.count }, (_, i) => i);
      for (let k = 0; k < I.length; k += 3) { const a = base + I[k], b = base + I[k + 1], c = base + I[k + 2]; edges.push(a, b, b, c, c, a); tris.push(a, b, c); }
    }
    return { n: pos.length / 3, pos: new Float32Array(pos), nor: new Float32Array(nor), bi, bw, edges, tris, part, names, out: new Float32Array(pos.length), on: new Float32Array(pos.length) };
  };
  const src = (p) => p.src || '';
  const clothParts = K.parts.filter((p) => p.geo && p.type === 'skin' && CLOTH.test(src(p)) && !p.variant);
  const bodyParts = K.parts.filter((p) => p.geo && ((p.type === 'skin' && /\.skin\)/.test(src(p))) || (p.type === 'mesh' && GEAR.test(src(p)))));
  if (!clothParts.length) { console.log(id, 'LOD', lod, ': no cloth parts'); continue; }
  const C = soup(clothParts), Bd = soup(bodyParts);
  const M = bones.map(() => new THREE.Matrix4());
  const skin = (S, normals) => {
    const e = M.map((m) => m.elements);
    for (let i = 0; i < S.n; i++) {
      const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2]; let ox = 0, oy = 0, oz = 0, nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < 4; j++) { const w = S.bw[i * 4 + j]; if (!w) continue; const m = e[S.bi[i * 4 + j]];
        ox += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); oy += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); oz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
        if (normals) { const a = S.nor[i * 3], b = S.nor[i * 3 + 1], c = S.nor[i * 3 + 2]; nx += w * (m[0] * a + m[4] * b + m[8] * c); ny += w * (m[1] * a + m[5] * b + m[9] * c); nz += w * (m[2] * a + m[6] * b + m[10] * c); } }
      S.out[i * 3] = ox; S.out[i * 3 + 1] = oy; S.out[i * 3 + 2] = oz;
      if (normals) { const l = Math.hypot(nx, ny, nz) || 1; S.on[i * 3] = nx / l; S.on[i * 3 + 1] = ny / l; S.on[i * 3 + 2] = nz / l; }
    }
  };
  // how deep each cloth vertex lies under the body's surface: the nearest body vertex within reach and its normal
  const depth = (dst) => {
    let inside = 0, deep = 0;
    for (let i = 0; i < C.n; i++) {
      const x = C.out[i * 3], y = C.out[i * 3 + 1], z = C.out[i * 3 + 2]; let bd = 1e9, bj = -1;
      for (let j = 0; j < Bd.n; j++) { const dy = Bd.out[j * 3 + 1] - y; if (dy > 0.06 || dy < -0.06) continue; const dx = Bd.out[j * 3] - x, dz = Bd.out[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < bd) { bd = d2; bj = j; } }
      let dp = 0;
      if (bj >= 0 && bd < 0.06 * 0.06) { const s = (x - Bd.out[bj * 3]) * Bd.on[bj * 3] + (y - Bd.out[bj * 3 + 1]) * Bd.on[bj * 3 + 1] + (z - Bd.out[bj * 3 + 2]) * Bd.on[bj * 3 + 2]; dp = s < 0 ? -s : 0; }
      if (dst) dst[i] = dp; else { const d = dp - C.rest[i]; if (d > TOL) { inside++; byPart[C.part[i]].in++; const wn = C.names[C.part[i]].replace(/\d+$/, '').replace('court.', '') + '>' + (Bd.part[bj] > 0 && Bd.names[Bd.part[bj]] && !/skin/.test(Bd.names[Bd.part[bj]]) ? Bd.names[Bd.part[bj]].replace(/\d+$/, '') : bones[Bd.bi[bj * 4]].name); where[wn] = (where[wn] || 0) + 1; if (d > deep) deep = d; } }
    }
    return { inside, deep };
  };
  M.forEach((m) => m.identity()); skin(C); skin(Bd, true); C.rest = new Float32Array(C.n); depth(C.rest);
  const restLen = new Float32Array(C.edges.length / 2);
  for (let k = 0; k < restLen.length; k++) { const a = C.edges[k * 2] * 3, b = C.edges[k * 2 + 1] * 3; restLen[k] = Math.hypot(C.pos[a] - C.pos[b], C.pos[a + 1] - C.pos[b + 1], C.pos[a + 2] - C.pos[b + 2]); }
  const byPart = C.names.map((n) => ({ n, in: 0, torn: 0, st: 1, ground: 0 }));
  let where = {};
  const rows = [], tot = { frames: 0, in: 0, deep: 0, ground: 0, stretch: 1, torn: 0 };
  const clips = Object.keys(mod.meta.clips).filter((n) => !(n === 'hit' && mod.meta.flinch === false) && (!o.clips || o.clips.split(',').includes(n)));
  for (const name of clips) {
    const c = mod.meta.clips[name], dur = c.dur || 1, n = Math.max(2, Math.min(480, c.frames || Math.round(dur * (c.fps || 30))));
    const r = { name, n, in: 0, inF: 0, deep: 0, deepAt: 0, ground: 0, gdeep: 0, stretch: 1, stAt: 0, torn: 0 };
    for (let k = 0; k < n; k++) {
      const phase = k / n;
      for (const ob of objs) { ob.position.copy(ob.userData.p0); ob.quaternion.copy(ob.userData.q0); ob.scale.copy(ob.userData.s0); }
      mod.pose(P, name, phase, { t: phase * dur, dur, phase, loop: !!c.loop, data: built.data, options });
      objs[0].updateMatrixWorld(true);
      for (let i = 0; i < bones.length; i++) M[i].multiplyMatrices(objs[i].matrixWorld, restInv[i]);
      skin(C); skin(Bd, true);
      const d = depth(); r.in += d.inside; if (d.inside) r.inF++; if (d.deep > r.deep) { r.deep = d.deep; r.deepAt = phase; }
      let g = 0; for (let i = 0; i < C.n; i++) { const y = C.out[i * 3 + 1]; if (y < -0.004) { g++; byPart[C.part[i]].ground++; if (-y > r.gdeep) r.gdeep = -y; } } r.ground += g;
      for (let e = 0; e < restLen.length; e++) { if (restLen[e] < 0.004) continue; const a = C.edges[e * 2] * 3, b = C.edges[e * 2 + 1] * 3, l = Math.hypot(C.out[a] - C.out[b], C.out[a + 1] - C.out[b + 1], C.out[a + 2] - C.out[b + 2]) / restLen[e]; if (l > r.stretch) { r.stretch = l; r.stAt = phase; } if (l > 1.35) { r.torn++; byPart[C.part[C.edges[e * 2]]].torn++; } if (l > byPart[C.part[C.edges[e * 2]]].st) byPart[C.part[C.edges[e * 2]]].st = l; }
      if (o.edges && o.edges === name + '@' + k) { const L = [];
        for (let e = 0; e < restLen.length; e++) { if (restLen[e] < 0.004) continue; const a = C.edges[e * 2], b = C.edges[e * 2 + 1], l = Math.hypot(C.out[a * 3] - C.out[b * 3], C.out[a * 3 + 1] - C.out[b * 3 + 1], C.out[a * 3 + 2] - C.out[b * 3 + 2]) / restLen[e]; L.push([l, a, b]); }
        L.sort((x, y) => y[0] - x[0]); const W = (i) => [0, 1, 2, 3].filter((j) => C.bw[i * 4 + j] > 0.01).map((j) => bones[C.bi[i * 4 + j]].name + ' ' + C.bw[i * 4 + j].toFixed(2)).join(','), Pp = (i) => [0, 1, 2].map((j) => (C.pos[i * 3 + j]).toFixed(3)).join(',');
        const seen = new Set(); let shown = 0; for (const [l, a, b] of L) { const key = C.names[C.part[a]] + Math.round(C.pos[a * 3] * 40) + ':' + Math.round(C.pos[a * 3 + 1] * 40); if (seen.has(key)) continue; seen.add(key); console.log(`  ${l.toFixed(2)}x ${C.names[C.part[a]]} [${Pp(a)}] ${W(a)}  --  [${Pp(b)}] ${W(b)}`); if (++shown >= +(o.n || 10)) break; }
        const hist = [1.35, 2, 3, 5].map((t) => t + 'x: ' + L.filter((x) => x[0] > t).length); console.log('  edges over', hist.join(', '), 'of', L.length); }
      if (o.dump && o.dump === name + '@' + k) { const by = {}; for (let i = 0; i < C.n; i++) { const y = C.out[i * 3 + 1]; if (y < -0.004) by.ground = (by.ground || 0) + 1; } console.log('dump', name, k, JSON.stringify(by)); }
    }
    r.where = Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k + ' ' + (v / n).toFixed(1)).join(', '); where = {};
    rows.push(r); tot.frames += n; tot.in += r.in; tot.ground += r.ground; tot.torn += r.torn; if (r.deep > tot.deep) tot.deep = r.deep; if (r.stretch > tot.stretch) tot.stretch = r.stretch;
  }
  console.log(`${id} LOD ${lod}: ${C.n} cloth vertices, ${tot.frames} frames: inside the body ${tot.in} vertex-frames (deepest ${tot.deep.toFixed(3)}), under the ground ${tot.ground}, edges over 1.35x ${tot.torn}, largest stretch ${tot.stretch.toFixed(2)}x`);
  if (o.parts) console.log('   by part: ' + byPart.map((b) => `${b.n} in ${b.in} ground ${b.ground} torn ${b.torn} stretch ${b.st.toFixed(2)}`).join(' | '));
  rows.sort((a, b) => (b.in / b.n + b.ground / b.n + b.torn / b.n) - (a.in / a.n + a.ground / a.n + a.torn / a.n));
  for (const r of rows.slice(0, WORST)) if (r.in + r.ground + r.torn > 0 || r.stretch > 1.2) console.log(`   ${r.name.padEnd(16)} ${String(r.n).padStart(3)} fr  inside ${(r.in / r.n).toFixed(1)}/fr in ${r.inF} fr, deepest ${r.deep.toFixed(3)} @${r.deepAt.toFixed(2)}  ground ${(r.ground / r.n).toFixed(1)}/fr (${r.gdeep.toFixed(3)})  torn ${(r.torn / r.n).toFixed(1)}/fr  stretch ${r.stretch.toFixed(2)}x @${r.stAt.toFixed(2)}` + (o.where ? '\n        ' + r.where : ''));
  if (tot.in > +(o['max-in'] || 0) || tot.stretch > +(o['max-stretch'] || 1.35) || tot.ground > 0) bad++;
}
process.exitCode = bad ? 1 : 0;
