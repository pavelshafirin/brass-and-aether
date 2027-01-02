// Nothing of the scenery right in front of the Codex's lens: for each kind of the Codex, at its first bearing, turned
// half way and all the way to either end of its arc, and from its highest eye, a grid of rays is cast from the lens through the open part of the window (the part the list
// and the card leave, muster.js freeRect), and whatever of the scene a ray meets much nearer than the kind itself (under
// NEAR of the way from the lens to the kind's place, half by default: the Ironclad's field wall stood at 39% of the way,
// under the foot of the picture, and 0.35 let it through) is reported: a trench's planks a few paces before the Ironclad filled
// the foot of its picture with brown slabs, and no other check looked there. The ground itself, the water, and what lies
// on the ground (under a hand's breadth above it, with no lower ground beside it) are not counted, nor what the Codex has
// faded out (drawn at no size, or a tree's copy dithered away, fade.js).
//   node menu_next/a/tools/nearlens.js [--base http://127.0.0.1:8367/] [--port 9590] [--kinds all|id,id] [--size 1366x768]
//        [--near 0.5] [--times]
//   --times: how long each view's rays took, and how many of the scene's meshes lay near enough to a ray to be tested
// Prints each kind with something near the lens (what, how near, at which bearing); exit code 1 if any.
"use strict";
const path = require("path");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), KINDS = arg("kinds", "all"), NEAR = +arg("near", 0.5);
const TIMES = process.argv.includes("--times"), T0 = Date.now();
const [W, H] = arg("size", "1366x768").split("x").map(Number);
// (in the page: the rays, and the nearest thing each meets that is not ground, water or lying on the ground.
// Cast against the whole scene each ray took half a second, four and a half minutes a kind: the land's height field, the
// grass and the town's merged blocks, hundreds of thousands of triangles, were tested by every ray though the ground is
// never counted and most of the rest lies far off the rays' short reach. So the scene is walked once a view: what is
// hidden, never counted (the ground, the water, the sky, light and air) or see-through is left out whole, and each
// remaining mesh is kept only for the rays that pass within its bounding sphere before they are NEAR of the way to the
// kind; each ray is then cast against those alone. What a ray meets first is the same as before, since what is left out
// was never counted)
const CAST = (near) => `(async () => { const THREE = await import('three'); const cam = STAGE.camera, fr = MUSTER.freeRect(), h = MUSTER.homes[UI.S.codexSel.replace('b:', '')];
  const a = h && (h.anchor || h), tx = a.x != null ? a.x : h.x, tz = a.z != null ? a.z : h.z, D = Math.hypot(cam.position.x - tx, cam.position.z - tz), rc = new THREE.Raycaster(), out = {}, far = D * ${near};
  const SKIP = /land|ground|terrain|water|river|sky|fog|mist|glow|smoke|shaft|backdrop/i, rays = [];
  for (let i = 0; i < 9; i++) for (const v of [0.07, 0.21, 0.36, 0.5, 0.64, 0.79, 0.9, 0.96, 0.99]) { const fx = fr.x0 + (fr.x1 - fr.x0) * (i + 0.5) / 9, fy = fr.y0 + (fr.y1 - fr.y0) * v;   // (closer at the foot, where the ground's things come nearest)
    rc.setFromCamera(new THREE.Vector2(fx * 2 - 1, 1 - fy * 2), cam); rays.push({ o: rc.ray.origin.clone(), d: rc.ray.direction.clone(), fx, fy, list: [] }); }
  const S = new THREE.Sphere(), V = new THREE.Vector3(); let meshes = 0, kept = 0;
  const walk = (o) => { if (!o.visible || SKIP.test(o.name || '')) return;
    if (o.isMesh && !(o.material && o.material.transparent && o.material.depthWrite === false)) { meshes++;
      if (o.isInstancedMesh || o.isSkinnedMesh) { o.computeBoundingSphere(); S.copy(o.boundingSphere); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); S.copy(o.geometry.boundingSphere); }
      S.applyMatrix4(o.matrixWorld); let any = 0;
      for (const r of rays) { const t = Math.min(far, Math.max(0, V.copy(S.center).sub(r.o).dot(r.d))); if (V.copy(r.d).multiplyScalar(t).add(r.o).distanceToSquared(S.center) <= S.radius * S.radius) { r.list.push(o); any = 1; } }
      kept += any; }
    for (const c of o.children) walk(c); };
  for (const c of STAGE.scene.children) walk(c);
  rc.near = 0; rc.far = far; rc.camera = cam;
  // (a forest's or a lawn's instanced mesh holds thousands of copies, and three.js tests every one against every ray; here
  // only the copies whose own sphere a ray passes near are tested, one by one as three.js does (a mesh of one copy, its
  // matrix the instance's), and a hit is reported on the instanced mesh itself. A copy the Codex has faded out of the line
  // of sight (fade.js: its instance colour's red is its fade, dithered away below one) is not counted: the wood's trees
  // between the lens and a Court kind are faded so, and they were seven of the nine things this check reported)
  const IM = new Map(), M4 = new THREE.Matrix4(), one = new THREE.Mesh(), gs = new THREE.Sphere();
  const inst = (o, r) => { let L = IM.get(o); if (!L) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); L = []; IM.set(o, L);
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M4); M4.premultiply(o.matrixWorld); gs.copy(o.geometry.boundingSphere).applyMatrix4(M4); if (gs.radius > 1e-6) L.push([i, gs.center.clone(), gs.radius]); } }
    const hits = []; one.geometry = o.geometry; one.material = o.material;
    for (const [i, c, rad] of L) { if (o.instanceColor && o.instanceColor.getX(i) < 0.05) continue; const t = Math.min(far, Math.max(0, V.copy(c).sub(r.o).dot(r.d))); if (V.copy(r.d).multiplyScalar(t).add(r.o).distanceToSquared(c) > rad * rad) continue;
      o.getMatrixAt(i, M4); one.matrixWorld.multiplyMatrices(o.matrixWorld, M4); const hh = []; one.raycast(rc, hh); for (const x of hh) { x.object = o; x.instanceId = i; hits.push(x); } }
    return hits; };
  // (and a big merged mesh that does not move, the furnishing's or the town's, hundreds of thousands of triangles tested
  // by every ray: its triangles are put once in a grid of two-tile cells over the plan (kept for the page, window.NLGRID),
  // and a ray tests only those in the cells its reach crosses)
  const G = window.NLGRID || (window.NLGRID = new WeakMap()), A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), P = new THREE.Vector3(), CS = 2;
  const big = (o) => !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry.attributes.position.count > 30000;
  const grid = (o) => { let g = G.get(o); if (g && g.m === o.matrixWorld.elements.join()) return g; const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count, cells = new Map(), W = [];
    for (let i = 0; i < pos.count; i++) W.push(A.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).clone());
    for (let t = 0; t < n; t += 3) { const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
      const x0 = Math.floor(Math.min(W[a].x, W[b].x, W[c].x) / CS), x1 = Math.floor(Math.max(W[a].x, W[b].x, W[c].x) / CS), z0 = Math.floor(Math.min(W[a].z, W[b].z, W[c].z) / CS), z1 = Math.floor(Math.max(W[a].z, W[b].z, W[c].z) / CS);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z; let L = cells.get(k); if (!L) cells.set(k, (L = [])); L.push(a, b, c); } }
    g = { m: o.matrixWorld.elements.join(), W, cells }; G.set(o, g); return g; };
  const bigHits = (o, r) => { const g = grid(o), seen = new Set(), out = [], steps = Math.ceil(far / (CS * 0.5)) + 1;
    for (let i = 0; i <= steps; i++) { P.copy(r.d).multiplyScalar(Math.min(far, i * CS * 0.5)).add(r.o); const cx = Math.floor(P.x / CS), cz = Math.floor(P.z / CS);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = (cx + dx) * 100003 + cz + dz; if (seen.has(k)) continue; seen.add(k); const L = g.cells.get(k); if (!L) continue;
        for (let j = 0; j < L.length; j += 3) { const q = rc.ray.intersectTriangle(g.W[L[j]], g.W[L[j + 1]], g.W[L[j + 2]], false, Cv); if (!q) continue; const d = Cv.distanceTo(r.o); if (d <= far) out.push({ distance: d, point: Cv.clone(), object: o }); } } }
    return out; };
  // (a cut-out's card met where its texture is clear is not met: the wood's leaf cards are big quads mostly clear between
  // their leaves, and a ray through the gaps of a crown beside the line of sight was reported as a tree at the lens. The
  // alpha is read from the texture's own data, at the hit's place on it, against the material's cut)
  const UVt = new THREE.Vector2(), clear = (hit) => { const m = [].concat(hit.object.material)[hit.face && hit.face.materialIndex || 0];
    if (!m || !(m.alphaTest > 0) || !m.map || !hit.uv) return false; const im = m.map.image; if (!im || !im.data || !im.width || !im.height) return false;
    const ch = im.data.length / (im.width * im.height); if (ch < 4) return false; UVt.copy(hit.uv); m.map.transformUv(UVt);
    const x = Math.min(im.width - 1, Math.max(0, Math.floor(UVt.x * im.width))), y = Math.min(im.height - 1, Math.max(0, Math.floor(UVt.y * im.height)));
    return im.data[(y * im.width + x) * ch + 3] / (im.data instanceof Float32Array ? 1 : 255) < m.alphaTest; };
  for (const r of rays) { if (!r.list.length) continue; rc.ray.origin.copy(r.o); rc.ray.direction.copy(r.d);
    const found = rc.intersectObjects(r.list.filter((o) => !(o.isInstancedMesh && o.count > 64) && !big(o)), false);
    for (const o of r.list) if (big(o)) found.push(...bigHits(o, r));
    for (const o of r.list) if (o.isInstancedMesh && o.count > 64) found.push(...inst(o, r).filter((x) => x.distance >= rc.near && x.distance <= rc.far));
    found.sort((p, q) => p.distance - q.distance);
    for (const hit of found) { if (clear(hit)) continue; const o = hit.object;
      // (lying on the ground: under a hand's breadth above the height field where it is, and not standing over lower ground
      // close by either. The second test is what a wall's coping at a shelf's edge, or a trench's revetment cut into the
      // field, needs: their tops lie flush with the ground on one side, so the first alone let the Ironclad's lens look
      // over a row of retaining walls filling the foot of its picture)
      const p = hit.point, g0 = HEIGHTAT(p.x, p.z); let gl = g0; for (let a = 0; a < 8; a++) gl = Math.min(gl, HEIGHTAT(p.x + Math.cos(a * 0.785) * 0.6, p.z + Math.sin(a * 0.785) * 0.6));
      if (p.y - g0 < 0.1 && p.y - gl < 0.25) continue; let n = [], q = o; while (q && n.length < 3) { n.push(q.name || q.type); q = q.parent; }
      const k = n.join(' < '), f = hit.distance / D; if (!out[k] || f < out[k][0]) out[k] = [f, [p.x, p.y, p.z].map((v) => +v.toFixed(1)), [+r.fx.toFixed(2), +r.fy.toFixed(2)]]; break; } }
  return { out, meshes, kept }; })()`;
// (after the view is turned, the menu's own clock is waited for, not the wall's: what comes between fades out over a
// quarter of a second of it; dev/codexstage.js the same)
const settle = async (b, s = 0.5) => { const t0 = await b.eval("FILM.now()"), w0 = Date.now(); await b.wait(200); while (Date.now() - w0 < 8000 && (await b.eval("FILM.now()")) - t0 < s) await b.wait(100); };
(async () => {
  const b = await launch({ port: PORT, width: W, height: H });
  let bad = 0;
  try {
    await b.goto(BASE + "menu_next/a/index.html?motion=reduced");
    let st = null; const t0 = Date.now();
    while (!st && Date.now() - t0 < 300000) { await b.wait(500); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    if (!st || st.err) throw new Error("the menu did not come up: " + (st ? st.err : "timed out"));
    const all = await b.eval(`fetch('../../data.json').then((r) => r.json()).then((d) => ['concord', 'court'].flatMap((f) => ['units', 'buildings'].flatMap((t) => Object.keys(d[t]).filter((k) => d[t][k].faction === f))))`);
    let ks = 0;
    for (const k of all) {
      if (KINDS !== "all" && !KINDS.split(",").includes(k)) continue; ks++;
      await b.eval(`UI.codexOpen('${k}')`);
      for (let i = 0; i < 40; i++) { if (await b.eval(`(() => { const h = MUSTER.homes['${k}']; return !!h && MUSTER.ready('${k}') && !!h.fitted; })()`)) break; await b.wait(500); }
      const arc = await b.eval(`MUSTER.orbit.arcOf('${k}')`) || [-1, 1];
      for (const [nm, daz, el] of [["first", 0, 0], ["left end", arc[0] * 0.95, 0], ["right end", arc[1] * 0.95, 0], ["left half", arc[0] * 0.5, 0], ["right half", arc[1] * 0.5, 0], ["first, high", 0, 0.35]]) {
        await b.eval(`MUSTER.orbit.set(${daz}, ${el})`); await settle(b);
        const t1 = Date.now(), R = await b.eval(CAST(NEAR)), r = R && R.out;
        if (TIMES) console.log(`  ${k} ${nm}: ${Date.now() - t1} ms, ${R.kept} of ${R.meshes} meshes near a ray`);
        for (const [what, [f, at, px]] of Object.entries(r || {})) { console.log(`${k} at its ${nm}: ${what} at ${(f * 100).toFixed(0)}% of the way to the kind, at ${at.join(',')} (window ${px.join(',')})`); bad++; }
      }
      await b.eval(`MUSTER.orbit.set(0, 0)`); await b.eval(`MUSTER.orbit.free()`);
    }
    console.log(`${bad} things near the lens over ${ks} kinds at six views each, in ${((Date.now() - T0) / 60000).toFixed(1)} minutes`);
    const err = await b.eval("window.ERR"); if (err) { console.log("page error:", err); bad++; }
  } finally { await b.close(); }
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
