// The head as a smooth field, for the one-skin figures (view3d/parts/skin_figure.js): the sculpted CC0 head of
// human_body.bin / human_body_f.bin (Blender Studio's realistic male and female bodies; view3d/base/SOURCES.md), taken
// from the full sculpt at rest rather than from the simplified body, as its distance from a point inside the skull in
// every direction (a radial height map over the sphere of directions), with the eyes, the mouth's slit and the
// nostrils closed over. skin_figure.js rebuilds the head from it at each level of detail with as many triangles as it
// wants and the field's own smooth normals, so a coarse head is shaded like a smooth one and no hole or slit of the
// simplified sculpt shows as a black notch.
//
//   node dev/headfield.js            writes view3d/base/head_field.json (the man's and the woman's)
//
// What it does, per body: the source read and brought to the rig's rest exactly as dev/basemesh.js builds the body
// (the same heat weights and repose), its eyeballs kept (so the eye is a closed surface within the lids); from the
// centre O (the middle of the skull at the eyes' height) a ray in each direction of a grid (theta round the vertical,
// 0 at the face, +x the figure's left; phi up from the horizontal) and the FARTHEST crossing of the head's surface
// along it (so the slit of the lips, the nostrils' and ears' pockets are bridged); a morphological closing (fill the
// pits narrower than two cells: the nostrils, the eye's corners, the lips' line) and a slight blur. The head bone's
// share of the skin weight at each crossing is stored too (the rest is the neck's), so the rebuilt head bends at the
// neck as the body does.
"use strict";
const fs = require("fs"), path = require("path");
const B = require("./basemesh.js");
const ROOT = path.join(__dirname, "..");
const NT = 128, NP = 96, RMAX = 0.08;

async function rigSkeleton(S) {
  const lib = await import(path.join(ROOT, "view3d/anim", S.rig.lib + ".js"));
  const sk = lib.skeleton(S.rig.preset);
  return sk.bones.filter((b) => S.rig.bones.includes(b.name)).map((b) => ({ name: b.name, parent: b.parent, h: b.head.slice(), t: b.tail.slice() }));
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

async function field(name) {
  const S = B.SOURCES[name], M = B.buildMesh(B.readSource(S.file), S), rig = await rigSkeleton(S), J = S.joints(rig, M);
  const HW = B.heatWeights(M, J, { fixed: S.fixed, only: S.only });
  M.P = B.repose(M.P, M.nv, HW.idx, HW.w, B.boneMaps(J, rig, S.fit || {}));
  const hi = HW.names.indexOf("head"), wHead = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (HW.idx[v * 4 + k] === hi) w += HW.w[v * 4 + k]; return w; };
  const ni = HW.names.indexOf("neck"), wHN = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (HW.idx[v * 4 + k] === hi || HW.idx[v * 4 + k] === ni) w += HW.w[v * 4 + k]; return w; };
  const P = (v) => [M.P[v * 3], M.P[v * 3 + 1], M.P[v * 3 + 2]];
  // the head's triangles (above the collar), and the centre: the skull's middle at the eyes' height
  const tris = [];
  let x0 = 1, x1 = -1, z0 = 1, z1 = -1, top = 0;
  for (let t = 0; t < M.F.length / 3; t++) {
    const v = [M.F[t * 3], M.F[t * 3 + 1], M.F[t * 3 + 2]], p = v.map(P);
    // (only the head's and the neck's own surface: a ray grazing down the neck's side must not reach the shoulders)
    if (Math.max(p[0][1], p[1][1], p[2][1]) < 0.495 || v.every((q) => wHN(q) < 0.5)) continue;
    tris.push([v, p]);
    for (const q of p) { top = Math.max(top, q[1]); if (Math.abs(q[1] - 0.572) < 0.003) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); } }
  }
  const O = [0, 0.566, +((z0 + z1) / 2 - 0.004).toFixed(4)];
  // the farthest crossing along each ray (Moller-Trumbore, both faces)
  const R = new Float32Array(NT * NP), W = new Float32Array(NT * NP), ok = new Uint8Array(NT * NP);
  for (let j = 0; j < NP; j++) {
    const ph = -Math.PI / 2 + Math.PI * j / (NP - 1), cp = Math.cos(ph), sp = Math.sin(ph);
    for (let i = 0; i < NT; i++) {
      const th = -Math.PI + 2 * Math.PI * i / NT, d = [Math.sin(th) * cp, sp, Math.cos(th) * cp];
      let best = -1, bw = 0;
      for (const [v, p] of tris) {
        const e1 = sub(p[1], p[0]), e2 = sub(p[2], p[0]), h = cross(d, e2), a = dot(e1, h); if (Math.abs(a) < 1e-14) continue;
        const f = 1 / a, s = sub(O, p[0]), u = f * dot(s, h); if (u < 0 || u > 1) continue;
        const q = cross(s, e1), w = f * dot(d, q); if (w < 0 || u + w > 1) continue;
        const tt = f * dot(e2, q); if (tt > best) { best = tt; bw = (1 - u - w) * wHead(v[0]) + u * wHead(v[1]) + w * wHead(v[2]); }
      }
      if (best > 0 && best < RMAX) { R[j * NT + i] = best; W[j * NT + i] = bw; ok[j * NT + i] = 1; }
    }
  }
  // closing: fill pits narrower than about two cells (max filter, then min filter), then a slight blur; theta wraps,
  // phi is clamped; cells with no crossing (straight down the neck) are left out of every filter
  const at = (A, i, j) => A[Math.max(0, Math.min(NP - 1, j)) * NT + ((i % NT) + NT) % NT];
  const okAt = (i, j) => at(ok, i, j);
  const filt = (A, fn, init) => { const out = new Float32Array(A.length); for (let j = 0; j < NP; j++) for (let i = 0; i < NT; i++) { if (!ok[j * NT + i]) continue; let m = init; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (okAt(i + di, j + dj)) m = fn(m, at(A, i + di, j + dj)); out[j * NT + i] = m; } return out; };
  let F = filt(filt(R, Math.max, 0), Math.min, 1);
  const blur = (A) => { const out = new Float32Array(A.length); for (let j = 0; j < NP; j++) for (let i = 0; i < NT; i++) { if (!ok[j * NT + i]) continue; let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (okAt(i + di, j + dj)) { const w = (di ? 0.5 : 1) * (dj ? 0.5 : 1); s += at(A, i + di, j + dj) * w; n += w; } out[j * NT + i] = s / n; } return out; };
  F = blur(F);
  // the closing must never move the surface inward (it cannot) or far outward (a bridged slit, not a bridged gap
  // between the ear and the skull's back: those are wanted too); the blur may shave a little off a sharp ridge
  const r16 = new Uint16Array(NT * NP), w8 = new Uint8Array(NT * NP);
  for (let k = 0; k < NT * NP; k++) { r16[k] = ok[k] ? Math.max(1, Math.round(F[k] / RMAX * 65535)) : 0; w8[k] = Math.round(Math.max(0, Math.min(1, W[k])) * 255); }
  console.log(name + ": " + tris.length + " head triangles, centre " + O.join(", ") + ", crown " + top.toFixed(4) + ", " + ok.reduce((a, b) => a + b, 0) + " of " + NT * NP + " rays hit");
  return { O, r: Buffer.from(r16.buffer).toString("base64"), w: Buffer.from(w8).toString("base64") };
}

(async () => {
  const out = { note: "dev/headfield.js: the head's radial field over the sphere of directions from O (theta -pi..pi round the vertical, 0 the face, +x left; phi -pi/2..pi/2), r as u16 of rmax, the head bone's weight as u8; 0 where no ray met the head", nt: NT, np: NP, rmax: RMAX,
    m: await field("human_m"), f: await field("human_f") };
  const file = path.join(ROOT, "view3d/base/head_field.json");
  fs.writeFileSync(file, JSON.stringify(out));
  console.log("wrote " + file + ": " + fs.statSync(file).size + " bytes");
})();
