// The shared making of the Court's birds on the engine (view3d/models/roc.js, duskowl.js): the rig's skeleton
// (view3d/anim/winged.js) under a 'lift' bone of the model's own, the Court parts library's feather wings driven by
// the rig's wing pose bone for bone, dyed feathers for the owner's colour, and the pose. Read roc.js first: it is the
// reference bird, and these are its pieces, taken out so that the owl is made the same way.
import * as C from '../parts/court.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => mul(a, 1 / (len(a) || 1));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const V3 = { add, sub, mul, lerp3, len, norm, cross };
export function segDist(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a), L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9;
  const k = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L));
  return len(sub(ap, mul(ab, k)));
}
// the rig's joints at rest: H(bone) the head, T(bone) the tail; autoW(candidates, sharp): skin weights by distance to
// the candidate bones' segments, the best four kept
export function joints(SK) {
  const J = {}; for (const b of SK.bones) J[b.name] = b;
  const H = (n) => J[n].head, T = (n) => J[n].tail;
  const autoW = (cands, sharp = 6) => (i, x, y, z) => {
    const p = [x, y, z], ws = cands.map((n) => [n, 1 / Math.pow(segDist(p, H(n), T(n)) + 0.004, sharp)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = ws.reduce((a, w) => a + w[1], 0), o = {}; for (const [n, w] of ws) o[n] = w / s; return o;
  };
  return { J, H, T, autoW };
}

// ---------------------------------------------------------------- dyed feathers
// The owner's colour is worn as dyed feathers of the same shapes as the library's (its feather atlas, court.feather,
// redrawn as a layer of the model's own whose team mask is the feathers' coverage), so war-bands, painted edges and
// crests are feathers of the bird, not stripes laid over it. The albedo is a bright grey of the feathers: the shader
// multiplies the owner's colour by it, and the atlas itself is dark.
export function dyedLayer(K, name) {
  // (painted the right way up, as the rig reads layers since engine pass 2: the canvas's top row is v = 1)
  const flip = (ctx, S, c) => { ctx.drawImage(c, 0, 0, S, S); };
  return K.layer(name, {
    albedo: (ctx, S) => { ctx.clearRect(0, 0, S, S); ctx.filter = 'grayscale(1) brightness(2.2) contrast(0.9)'; flip(ctx, S, C.canvasOf('feather')); ctx.filter = 'none'; },
    height: (ctx, S) => { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S); ctx.filter = 'grayscale(1)'; flip(ctx, S, C.canvasOf('feather')); ctx.filter = 'none'; },
    team: (ctx, S) => { ctx.clearRect(0, 0, S, S); flip(ctx, S, C.canvasOf('feather')); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); ctx.globalCompositeOperation = 'source-over'; },
    alpha: true,
  });
}
// weights by the nearest of some segments [name, a, b] (model space), the best three
export function segW(segs, sharp = 4) {
  return (i, x, y, z) => {
    const p = [x, y, z], ws = segs.map(([n, a, b]) => [n, 1 / Math.pow(segDist(p, a, b) + 0.006, sharp)]).sort((u, v) => v[1] - u[1]).slice(0, 3);
    const t = ws.reduce((u, v) => u + v[1], 0), o = {}; for (const [n, w] of ws) o[n] = (o[n] || 0) + w / t; return o;
  };
}
// between two of some fan bones placed at xs (ascending), linearly (the library's own rule)
export function between(names, xs, x) {
  const n = xs.length; if (x <= xs[0]) return { [names[0]]: 1 }; if (x >= xs[n - 1]) return { [names[n - 1]]: 1 };
  let j = 0; while (x > xs[j + 1]) j++; const w = (x - xs[j]) / (xs[j + 1] - xs[j]); return { [names[j]]: 1 - w, [names[j + 1]]: w };
}
export const posOf = (K, n) => { const e = K.restWorld(n).elements; return [e[12], e[13], e[14]]; };
export const merge = (K, gs) => K.BGU.mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)));

// ---------------------------------------------------------------- cards
// a feather card from base a toward direction d (in the wing's plane, normal ~up), length L, half width w, with a
// slight droop along its length; returns { pos, uv } for a strip of n segments
export function cardGeo(K, a, d, L, w, o = {}) {
  const n = o.n || 3, up = o.up || [0, 1, 0], dd = norm(d), side = norm(cross(up, dd)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const v = i / n, c = add(add(a, mul(dd, L * v)), mul(up, -(o.droop || 0) * L * v * v + (o.lift || 0)));
    pos.push(...add(c, mul(side, -w)), ...add(c, mul(side, w)));
    const cc = o.cell || [0, 0, 1, 1], vv = (o.v0 || 0) + ((o.v1 === undefined ? 1 : o.v1) - (o.v0 || 0)) * v, cv = cc[1] + (cc[3] - cc[1]) * vv;
    uv.push(cc[0], cv, cc[2], cv);
    if (i < n) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// the rig's wing bones: their motion goes onto the library wing's bones instead, so the models do not make them
export const WINGB = /^(hum|fore|hand|prim\d|sec\d|alula|tert)[LR]$/;

// ---------------------------------------------------------------- bones
// 'lift' (the rig's root goes on it: the engine places the model's origin at the flying height, so the rig's root
// motion is carried here, shifted down by it), then the rig's skeleton without its wing bones
export function bones(K, SK, H) {
  K.bone('lift');
  for (const b of SK.bones) {
    if (b.name === 'root' || WINGB.test(b.name)) continue;
    const parent = b.parent === 'root' ? 'lift' : b.parent, ph = b.parent === 'root' ? [0, 0, 0] : H(b.parent);
    K.bone(b.name, { parent, pos: sub(b.head, ph) });
  }
}

// ---------------------------------------------------------------- one wing
// featheredWing(K, B, o): the library's feather wing at one shoulder (variant 'eagle' | 'owl'), with the rig's arm
// lengths and the preset's chord; a feathered sleeve over the inner arm and marginal coverts along it; o.band: dyed
// coverts over the middle third of the half-span; o.paint: dyed war-paint along the outer arm's leading edge.
//   B: { SK, P0, H, T, lod }; o: { Sd, s, variant, tint, pmap (the rig's finger for each library primary fan bone),
//   frac (how far each library primary fan bone turns toward its finger at rest), band, paint, mats: { dyed,
//   marginal, plum, dye } }. Returns the library's wing record (with pRest), to keep in build()'s data.
export function featheredWing(K, B, o) {
  const { P0, H, T, lod } = B, Sd = o.Sd, s = o.s, S = (n, min) => K.seg(n, min), cell = (t) => C.featherUV(t, o.variant === 'owl');
  const sh = H('hum' + Sd), arm = [len(sub(H('fore' + Sd), sh)), len(sub(H('hand' + Sd), H('fore' + Sd))), len(sub(T('hand' + Sd), H('hand' + Sd)))];
  // rest-direction turns for the primaries: from the library's (straight back) to the rig's fingers (fanned out)
  // (the inner fan bones only part of the way: their feathers lie back along the hand's trailing edge and fill it,
  // as an eagle's inner primaries do, while the outer ones fan out as the fingers); the library bakes them into its
  // fan bones' rest (pRest), and closed: true makes it close the wing (see below)
  const pRest = o.pmap.map((n, j) => { const d = sub(T(n + Sd), H(n + Sd)); return Math.atan2(-d[0], -d[2]) * o.frac[j]; });
  const w = C.featherWing(K, { bone: 'body', pos: sub(sh, H('body')), side: s, variant: o.variant, name: 'wing' + Sd, arm, chord: P0.chord, tint: o.tint,
    pRest, closed: true, mat: o.mats.wing, grey: o.grey, lining: o.mats.lining, underColor: o.underColor,
    // (the library multiplies the lining by under and the tint: with a lining material of our own its colour decides)
    under: o.under ?? (o.mats.lining ? 0xffffff : undefined) });
  w.wing.pRest = pRest;
  const wb = w.wing, [h, f, m] = arm, ch = P0.chord, fo = posOf(K, wb.forearm), hu = posOf(K, wb.humerus), ha = posOf(K, wb.hand), tip = add(ha, [m * s, 0, 0]);
  // the war-band: dyed coverts over the middle third of the half-span (the sheet's war-band): the outer forearm's
  // coverts and the hand's primary coverts, in two overlapping rows laid over the library's own (above its lesser
  // row, so nothing hides them), each swinging with the fan bones that bracket its root
  if (o.band) {
    const half = Math.abs(sh[0]) + h + f + m + P0.chord, u0 = half / 3 - Math.abs(sh[0]), u1 = half * 2 / 3 - Math.abs(sh[0]);
    const sX = [0, 1, 2, 3].map((j) => 0.03 + (f * 0.98 - 0.03) * j / 3), pX = [0, 1, 2, 3, 4].map((j) => 0.02 + (m * 0.98 - 0.02) * Math.pow(j / 4, 0.85));
    const gF = [], gH = [], rows = lod === 0 ? [[0.5, 0.052, 0.06], [0.34, 0.064, 0.16]] : [[0.46, 0.06, 0.1]];
    const per = lod === 0 ? 0.042 : lod === 1 ? 0.07 : 0.12;
    rows.forEach(([lk, y, zk], r) => {
      for (let u = u0 + per * (0.5 + 0.5 * r); u < u1; u += per) {
        const cl = ch * lk / 0.52, onHand = u > h + f, x = onHand ? u - h - f : u - h, base = add(onHand ? ha : fo, [x * s, y, ch * zk * (onHand ? 0.7 : 1)]);
        (onHand ? gH : gF).push([cardGeo(K, base, [onHand ? s * 0.12 : 0, 0, -1], cl * (onHand ? 0.9 : 1), cl * 0.15, { cell: cell('covert'), n: 1, droop: 0.01 }), x]);
      }
    });
    for (const [gs, bones, xs] of [[gF, wb.secondaries, sX], [gH, wb.primaries, pX]]) if (gs.length)
      K.skin(merge(K, gs.map((e) => e[0])), o.mats.dyed, (i) => between(bones, xs, gs[Math.floor(i / 6)][1]), { label: 'war-band' });
  }
  // the marginal coverts: small feathers laid back over the arm from the shoulder to the wrist, so the library's
  // arm (a bare padded tube) reads as the feathered front of a wing; the paint goes over their front half
  if (lod < 2) {
    const aR = ch * 0.08, pts = [[hu, fo, 0.15, 1, 0.06, 0.16], [fo, ha, 0, 1, 0.16, 0.14], [ha, tip, 0, 0.55, 0.12, 0.08]], g = [], wts = [];
    const step = lod === 0 ? 0.028 : 0.05, rowsN = lod === 0 ? 3 : 2;
    for (const [A, B, k0, k1, z0, z1] of pts) {
      const L = len(sub(B, A)), seg = segW([[wb.humerus, hu, fo], [wb.forearm, fo, ha], [wb.hand, ha, tip]], 6);
      for (let r = 0; r < rowsN; r++) for (let d = (r % 2) * step * 0.5; d < L * (k1 - k0); d += step) {
        // (rooted on the top of the tube, front row first, each lying back and a little down over the one behind)
        const k = k0 + d / L, c = lerp3(A, B, k), z = A[2] + ch * (z0 + (z1 - z0) * k) + aR * (0.6 - 0.5 * r), y = c[1] + 0.01 + aR * (1.0 - 0.15 * r) + 0.004 * r;
        g.push(cardGeo(K, [c[0], y, z], [s * 0.25, -0.1, -1], 0.07 + 0.014 * r, 0.02, { cell: cell('lesser'), n: 1 }));
        wts.push(seg(0, c[0], y, z));
      }
    }
    K.skin(merge(K, g), o.mats.marginal, (i) => wts[Math.floor(i / 6)], { label: 'marginal coverts' });
  }
  // a feathered sleeve over the inner arm (the body's plumage surface, a hair over the library's tube), from the
  // shoulder to where the paint begins (not at LOD 2: too small to see, and the budget is tight)
  if (lod < 2) {
    const aR = ch * 0.08, pth = [[hu, 0.02, 0.01, 0.0, 1.4], [hu, h * 0.5, 0.012, 0.12, 1.25], [hu, h, 0.01, 0.16, 1.1], [fo, f * 0.25, 0.012, 0.17, 1.12], [fo, f * 0.52, 0.012, 0.18, 1.05]];
    const sel = lod === 2 ? [0, 2, 4] : [0, 1, 2, 3, 4];
    K.skin(K.loft(sel.map((i) => { const [o, x, y, z, r] = pth[i]; return { p: add(o, [x * s, y + 0.002, ch * z]), rx: aR * r * 1.08, ry: aR * r * 0.64 }; }), { seg: S(8, 4) }), o.mats.plum,
      segW([[wb.humerus, hu, fo], [wb.forearm, fo, ha], [wb.hand, ha, tip]], 6), { label: 'arm plumage' });
  }
  // war-paint on the leading edge: a dyed coat (if the kind wears it) over the front of the arm from the middle of the forearm to the
  // middle of the hand, following the library's own arm sweep (its path and radius, a hair larger)
  if (o.paint) {
    const aR = ch * 0.08, pth = [[fo, f * 0.5, 0.012, 0.18, 1.05], [fo, f * 0.78, 0.011, 0.16, 0.96], [fo, f, 0.01, 0.14, 0.9], [ha, m * 0.3, 0.009, 0.12, 0.78], [ha, m * 0.6, 0.007, 0.085, 0.6]];
    const sel = lod === 2 ? [0, 2, 4] : [0, 1, 2, 3, 4];
    K.skin(K.loft(sel.map((i) => { const [o, x, y, z, r] = pth[i]; return { p: add(o, [x * s, y + 0.002, ch * z]), rx: aR * r * 1.06, ry: aR * r * 0.62 }; }), { seg: S(8, 4) }), o.mats.dye,
      segW([[wb.humerus, hu, fo], [wb.forearm, fo, ha], [wb.hand, ha, tip]], 6), { label: 'leading-edge paint' });
  }
  // ---- closing the wing (a spread wing is one surface: no daylight between the feather groups from above, below or
  // behind): the library builds it with closed: true (the underwing lining on the arm and fan bones, scapulars and
  // tertials over the whole humerus, fillers over the wrist, coverts crossing the wrist and overlapping by a third)
  return w.wing;
}

// ---------------------------------------------------------------- pose
const yawQ = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// birdPose(P, out, D, o): the rig's pose (out) onto the model: the root onto 'lift' shifted down by the flying
// height, the wing bones onto the library wings' bones (o.pmap, o.smap), the tail fan, the forward toes' spread
export function birdPose(P, out, D, o) {
  const FLY = o.fly, PMAP = o.pmap, SMAP = o.smap;
  const set = (bn, r) => { const B = P.B[bn]; if (!B || !r) return; B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]); const p0 = B.userData.p0; B.position.set(p0.x + r.t[0], p0.y + r.t[1], p0.z + r.t[2]); };
  for (const n in out) {
    if (WINGB.test(n)) continue;
    const B = P.B[n === 'root' ? 'lift' : n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    // (the rig flies its root at alt - hip; the model's origin is the body centre at the flying height)
    B.position.set(p0.x + t[0], p0.y + t[1] - (n === 'root' ? FLY : 0), p0.z + t[2]);
  }
  // the rig's wing pose onto the library wing's bones
  for (const Sd of ['L', 'R']) {
    const w = D.wings && D.wings[Sd]; if (!w) continue;
    set(w.humerus, out['hum' + Sd]); set(w.forearm, out['fore' + Sd]); set(w.hand, out['hand' + Sd]);
    // (the fan bones rest turned by pRest, built into them by the library: the rig's turn goes on top of that rest)
    w.primaries.forEach((b, j) => { const r = out[PMAP[j] + Sd] || { q: [0, 0, 0, 1], t: [0, 0, 0] }, B = P.B[b], q0 = B && B.userData.q0; set(b, { q: q0 ? qmul(r.q, [q0.x, q0.y, q0.z, q0.w]) : r.q, t: [0, 0, 0] }); });
    w.secondaries.forEach((b, j) => { const r = out[SMAP[j] + Sd]; if (r) set(b, { q: r.q, t: [0, 0, 0] }); });
    if (out['tert' + Sd]) set(w.tertials, { q: out['tert' + Sd].q, t: [0, 0, 0] });
  }
  // the forward toes spread as the rig opens the foot (its 'toe' bone pitched up out of the clench) and close as it
  // clenches: from 0.12 rad either side to 0.5 in the strike
  for (const Sd of ['L', 'R']) {
    const q = out['toe' + Sd] ? out['toe' + Sd].q : [0, 0, 0, 1], ang = 2 * Math.atan2(q[0], q[3]), open = Math.max(0, Math.min(1, (ang + 1.1) / 1.3)), sg = Sd === 'L' ? 1 : -1;
    ['a', 'c'].forEach((c, j) => set('toe' + Sd + c, { q: yawQ((j ? 1 : -1) * sg * (0.12 + 0.38 * open)), t: [0, 0, 0] }));
  }
  // the tail fan opens with the rig's spread (the yaw of its outer tail bones)
  if (D.tail && out.tailFL) {
    const yl = 2 * Math.asin(Math.max(-1, Math.min(1, out.tailFL.q[1]))), yr = 2 * Math.asin(Math.max(-1, Math.min(1, out.tailFR.q[1])));
    const across = 0.86 + yl - yr;                                // the rig's fan at rest is 0.86 rad across
    D.tail.fan.forEach((b, j) => set(b, { q: yawQ(-(j / 4 - 0.5) * (across - 0.8)), t: [0, 0, 0] }));
  }
}

// A plain greyscale copy of the parts library's feather atlas with no team mask: for a bird whose plumage must take
// a colour the library's own (tinted, tawny for the owl) feathers cannot reach, the material's colour sets it.
export function greyLayer(K, name) {
  // (painted the right way up, as the rig reads layers since engine pass 2: the canvas's top row is v = 1)
  const flip = (ctx, S, c) => { ctx.drawImage(c, 0, 0, S, S); };
  return K.layer(name, {
    albedo: (ctx, S) => { ctx.clearRect(0, 0, S, S); ctx.filter = 'grayscale(1) brightness(2.2) contrast(1.1)'; flip(ctx, S, C.canvasOf('feather')); ctx.filter = 'none'; },
    height: (ctx, S) => { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S); ctx.filter = 'grayscale(1)'; flip(ctx, S, C.canvasOf('feather')); ctx.filter = 'none'; },
    alpha: true,
  });
}
// tiles(K, rings, o): small feather cards laid like roof tiles over a loft's surface (rings along z, as K.loft takes
// them), each pointing back along the body (o.flow -1) and lying a little off the surface, the rows overlapping. The
// same idea as the library's plumage, but returning a geometry for any material (so a model can colour its own).
// o: { s: [s0, s1] along the rings, around: [a0, a1] (0 = +x, PI / 2 = up), rows, cols, size, width (of size), lift,
// cell, seed, out (push the cards out by this much), dir (a function (p, n, t) giving the card's direction) }
export function tiles(K, rings, o = {}) {
  const n = rings.length, [s0, s1] = o.s || [0, 1], [a0, a1] = o.around || [-Math.PI, Math.PI], rows = o.rows || 8, cols = o.cols || 12;
  let seed = o.seed || 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (s) => { const f = Math.min(n - 1.0001, Math.max(0, s * (n - 1))), i = Math.floor(f), k = f - i, A = rings[i], B = rings[i + 1];
    return { p: lerp3(A.p, B.p, k), rx: A.rx + (B.rx - A.rx) * k, ry: A.ry + (B.ry - A.ry) * k, t: norm(sub(B.p, A.p)), drx: (B.rx - A.rx) / (len(sub(B.p, A.p)) || 1) }; };
  const gs = [];
  for (let i = rows - 1; i >= 0; i--) for (let j = 0; j < cols; j++) {
    const s = s0 + (s1 - s0) * (i + 0.5 + (R() - 0.5) * 0.4) / rows, a = a0 + (a1 - a0) * (j + 0.5 + (i % 2) * 0.5 + (R() - 0.5) * 0.3) / cols, r = at(s);
    const c = Math.cos(a), sn = Math.sin(a), out = o.out || 0.004;
    const nrm = norm([c / r.rx, sn / r.ry, -r.drx]), p = add(add(r.p, [c * r.rx, sn * r.ry, 0]), mul(nrm, out));
    let d = o.dir ? o.dir(p, nrm, r.t) : mul(r.t, -1);
    d = norm(add(sub(d, mul(nrm, dot(d, nrm))), mul(nrm, o.lift ?? 0.12)));
    const L = (o.size || 0.06) * (0.85 + R() * 0.3);
    gs.push(cardGeo(K, sub(p, mul(d, L * 0.15)), d, L, L * (o.width || 0.32), { cell: o.cell, n: o.n || 1, up: nrm }));
  }
  return merge(K, gs);
}
