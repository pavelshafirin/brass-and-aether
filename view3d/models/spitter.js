// The Bog Spitter (view3d/DESIGN.md section 9): outline S of view3d/anim/toad_outline.html, a great marsh toad drawn
// for plan view (the head as wide as the body at the jaw hinge, the eyes raised on its outline, the elbows out, the
// hind legs folded in a Z along the flanks, a hump toward the back). One wet, warty skin lofted along the four-legged
// rig's rest skeleton (the trunk and head as one chain; the jaw, the throat sac, the legs, the eye mounds, the glands
// and the brow horns as chains of their own: models/spitter_art.js), the paint in code on 512 pages (the body, the
// head and the gear), and the gear that carries the owner's colour (a keeper's cloth over the back and the left flank,
// a woven strap round the chest, a gourd of acid lashed on the hump). The throat sac rides the rig's throat bone,
// which swells it before each spit; the eyes ride the eye bones, which sink them as it blinks.
import * as QUAD from '../anim/quadruped.js';
import * as A from './spitter_art.js';

const P = QUAD.PRESETS.toad, { BONE, SK, CHAINS, ISLANDS } = A, PI = Math.PI;

// ------------------------------------------------------------------ clips, from the rig
// The game plays 'walk' by the distance walked at the speed in data.json (2.4 tiles/s): the rig's hop; the crawl is
// baked as 'walkslow' for meta.gaits. 'attack' is the gulp and spit with the glob leaving at phase 0, 'ready' the
// held gulp (throat full); 'attack_air' the same spat up at aircraft (35 degrees higher).
const SPEED = 2.4;
// The attack as the engine plays it (MODELS.md: its `hit` lands on the shot, 'ready' is held for the rest of the
// cooldown): the rig's attack loop played once from its ready phase round to it again (`from`: the rig phase the
// clip starts at), the blow at `hit` = 1 - from, in `k` of the cooldown, so the crouch shows between blows.
const CL = {
  idle: { rig: 'idle', seed: 0 }, idle_v1: { rig: 'idle', seed: 1 }, idle_v2: { rig: 'idle', seed: 2 },
  walk: { rig: QUAD.gaitFor(SPEED, P) }, walkslow: { rig: 'walk' },
  attack: { rig: 'attackSpit', from: QUAD.clipInfo('attackSpit', P).ready, k: 0.75 }, attack_air: { rig: 'attackSpit', aimUp: 1, from: QUAD.clipInfo('attackSpit', P).ready, k: 0.75 }, ready: { rig: 'attackSpit', hold: QUAD.clipInfo('attackSpit', P).ready },
  hit: { rig: 'hit', seed: 0 }, hit_v1: { rig: 'hit', seed: 2 }, death: { rig: 'death', seed: 0 },
  turn_l: { rig: 'turnInPlace' }, rest: { rig: 'rest' }, sleep: { rig: 'sleep' }, lieDown: { rig: 'lieDown' }, getUp: { rig: 'getUp' },
};
// frames a second per clip (30 where not listed; a variant, idle_v1, as its clip): the fewest that keep the linear
// blend between baked frames within about 5% of the body's length of the true pose (node dev/anim_quadruped.js bake
// --model spitter --target 0.05); idles at 6 or under, rests at 2, quick strikes and fast gaits at 30 or more
const FPS = { idle: 6, walk: 128, hit: 15, death: 22, turn_l: 85, rest: 2, sleep: 2, lieDown: 15, getUp: 15 };
// (the rig's clips by name, for dev/anim_quadruped.js bake)
export const RIGCLIPS = CL;
const clips = {};
for (const [name, c] of Object.entries(CL)) {
  const i = QUAD.clipInfo(c.rig, P), fps = FPS[name.replace(/_v\d$/, '')] || 30;
  clips[name] = c.hold !== undefined ? { dur: 1, loop: true, frames: 2 } : { dur: i.dur * (c.k || 1), loop: !!i.loop && c.from === undefined, frames: Math.max(8, Math.min(240, Math.round(i.dur * fps))) };
  if (i.stride && c.hold === undefined) clips[name].dist = i.stride;
  if (i.turn) clips[name].turn = i.turn;
  if (i.hit !== undefined && c.hold === undefined) clips[name].hit = c.from !== undefined ? ((i.hit - c.from) % 1 + 1) % 1 : i.hit;
}

export const meta = {
  // (MODELS.md idleLong: left alone, it squats down to rest (lieDown), then sleeps; any activity gets it up again
  // (getUp), from its sleep too
  idleLong: [{ after: 25, enter: 'lieDown', loop: 'rest', exit: 'getUp' }, { after: 70, loop: 'sleep', exit: 'getUp', blend: 2, wake: 0.35 }],
  id: 'spitter', name: 'Bog Spitter', kind: 'unit', faction: 'court', class: 'medium', radius: 0.42, height: 0.45, speed: SPEED,
  stride: QUAD.stride(CL.walk.rig, P), clips,
  // the spit by what is spat at (actors.js attackOf): up at aircraft, 'attack_air'; without this the engine never chose it
  attackClip: { ground: 'attack', air: 'attack_air' },
  gaits: [{ clip: 'walkslow', speed: P.gaits.walk.speed }, { clip: 'walk', speed: P.gaits.hop.speed }],
  aoPose: ['idle', 0],
};

// ------------------------------------------------------------------ skin weights from the rig's bones
function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9, t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
function weigher(names, bias = {}, soft = 0.03) {
  return (x, y, z) => {
    const p = [x, y, z], w = [];
    for (const n of names) { const b = BONE[n], d = segDist(p, b.head, b.tail) + soft; w.push([n, (bias[n] || 1) / (d * d * d * d)]); }
    w.sort((a, b) => b[1] - a[1]);
    const o = {}; for (const [n, v] of w.slice(0, 4)) o[n] = v;
    return o;
  };
}
const bodyW = weigher(['pelvis', 'spineH', 'spineF', 'chest', 'neck0', 'humL', 'humR', 'femL', 'femR'], { humL: 0.25, humR: 0.25, femL: 0.3, femR: 0.3, spineF: 1.3, spineH: 1.3 }, 0.05);
// the head takes over from the chest across the notch behind the glands (z 0.13 to 0.2)
const mainW = (x, y, z) => {
  const k = Math.max(0, Math.min(1, (z - 0.13) / 0.07)), h = k * k * (3 - 2 * k);
  if (h >= 1) return { head: 1 };
  const o = bodyW(x, y, z); if (h <= 0) return o;
  let sum = 0; for (const n in o) sum += o[n];
  const out = {}; for (const n in o) out[n] = o[n] * (1 - h); out.head = (out.head || 0) + sum * h;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 4));
};
const W = { main: mainW, jaw: () => ({ jaw: 1 }), head: () => ({ head: 1 }), throat: (x, y, z) => (z < A.EYE.p[2] - 0.1 ? { throat: 0.6, jaw: 0.4 } : { throat: 1 }),
  gland: (x, y, z) => { const k = Math.max(0, Math.min(1, (z - 0.12) / 0.08)); return k >= 1 ? { head: 1 } : k <= 0 ? { chest: 1 } : { head: k, chest: 1 - k }; } };
for (const s of ['L', 'R']) {
  W['fore' + s] = weigher(['chest', 'hum' + s, 'rad' + s, 'metaF' + s, 'toeF' + s], { chest: 0.5 });
  W['hind' + s] = weigher(['pelvis', 'fem' + s, 'tib' + s, 'metaH' + s, 'toeH' + s], { pelvis: 0.5 });
}

// ------------------------------------------------------------------ geometry
function geom(K, pos, nor, uv, idx) {
  const T = K.THREE, g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData.keepNormals = true;
  return g;
}
// One island of a chain: rows along s, cols round (the seam column doubled for its UV); mirror: the right side's copy.
// relief: the big warts raised along the surface's normal, and the normals then taken from the raised surface
function loft(K, isl, rows, cols, mat, weights, o = {}) {
  const ch = CHAINS[isl.chain], nor = [], uv = [], idx = [], mir = o.mirror ? -1 : 1, P0 = [];
  const rel = o.relief ? A.RELIEF[isl.chain] || 0 : 0;
  for (let j = 0; j <= rows; j++) {
    const s = isl.s[0] + (isl.s[1] - isl.s[0]) * j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, q = A.surf(ch, s, A.angleOf(u)), t = A.uvOf(isl, s, u), d = rel ? rel * A.bigWart(q.p, q.n) : 0;
      P0.push([(q.p[0] + q.n[0] * d) * mir, q.p[1] + q.n[1] * d, q.p[2] + q.n[2] * d]); nor.push(q.n[0] * mir, q.n[1], q.n[2]); uv.push(t[0], t[1]);
    }
  }
  if (rel) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const at = (jj, ii) => P0[Math.max(0, Math.min(rows, jj)) * (cols + 1) + (ii < 0 ? ii + cols : ii > cols ? ii - cols : ii)];
    const a0 = at(j, i - 1), a1 = at(j, i + 1), s0 = at(j - 1, i), s1 = at(j + 1, i), k = (j * (cols + 1) + i) * 3;
    const da = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], ds = [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]];
    let n = [da[1] * ds[2] - da[2] * ds[1], da[2] * ds[0] - da[0] * ds[2], da[0] * ds[1] - da[1] * ds[0]]; const l = Math.hypot(...n);
    if (!(l > 1e-12)) continue; n = n.map((v) => v / l);
    if (n[0] * nor[k] + n[1] * nor[k + 1] + n[2] * nor[k + 2] < 0) n = n.map((v) => -v);
    nor[k] = n[0]; nor[k + 1] = n[1]; nor[k + 2] = n[2];
  }
  const pos = []; for (const q of P0) pos.push(...q);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    if (mir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i, x, y, z) => weights(x, y, z), { label: 'spitter.' + (o.label || isl.chain) });
}
// UVs of a geometry squeezed into one cell of the gear page
function toCell(g, name, at) {
  const [x0, y0, x1, y1] = A.SPRITES[name], uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (at) uv.setXY(i, x0 + (x1 - x0) * at[0], 1 - (y0 + (y1 - y0) * at[1]));
    else uv.setXY(i, x0 + (x1 - x0) * uv.getX(i), 1 - y1 + (y1 - y0) * uv.getY(i));
  }
  return g;
}
// An eye: a gold ball with a level pupil, turned to look out and a little forward and up, on its eye bone (which sinks
// it as the toad blinks); a dull glint at LOD 0
function eye(K, side, lod, mEye) {
  const T = K.THREE, E = A.EYE, g = side === 'R' ? -1 : 1, c = [E.p[0] * g, E.p[1], E.p[2]];
  const look = new T.Vector3(g * 0.8, 0.45, 0.4).normalize();
  // the sphere's +y pole (the pupil's centre, v 0) turned to look; then turned about the look so the pupil lies level
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), look);
  const seg = lod <= 0 ? [12, 8] : lod === 1 ? [8, 6] : [5, 3];
  const geo = toCell(new T.SphereGeometry(E.r, seg[0], seg[1]), 'eye');
  K.mesh(geo, mEye, { bone: side === 'R' ? 'eyeR' : 'eyeL', space: 'model', pos: c, q, label: 'spitter.eyes' });
  if (lod <= 0) {
    const gl = K.M.custom({ name: 'spitter.glint', color: 0xd8d0b8, emissive: 0xd8d0b8, glow: 0.15, night: 0.1, grime: 0, ao: 0 });
    K.mesh(new T.SphereGeometry(0.004, 4, 3), gl, { bone: side === 'R' ? 'eyeR' : 'eyeL', space: 'model', pos: [c[0] + look.x * E.r * 0.95 - g * 0.004, c[1] + look.y * E.r * 0.95 + 0.006, c[2] + look.z * E.r * 0.95], label: 'spitter.eyes', shadow: false });
  }
}
// The keeper's cloth: a felt blanket laid over the hump and down the left flank (small: the back's warts show past it
// from behind), trailing off behind the rump with
// its corner lifted; laid on the body's surface (a little off it), sagging past the rump. u across from the left hem
// (low on the flank) over the top to the right edge; v from the front edge back
function cloth(K, lod, mat) {
  const nu = lod <= 0 ? 16 : lod === 1 ? 8 : 4, nv = lod <= 0 ? 14 : lod === 1 ? 7 : 3, pos = [], nor = [], uv = [], idx = [], ws = [];
  const [cx0, cy0, cx1, cy1] = A.SPRITES.cloth, sMain = (z) => { let lo = 0, hi = A.HEAD_AT / (CHAINS.main.length - 1); for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (A.surf(CHAINS.main, m, PI / 2).p[2] < z) lo = m; else hi = m; } return (lo + hi) / 2; };
  const wfn = W.main;
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, z = 0.05 - v * 0.34;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, a = -0.35 + u * 1.95;   // from low on the left flank over the top to just past the spine
      let p, n;
      if (z > -0.23) { const q = A.surf(CHAINS.main, sMain(z), a); p = q.p; n = q.n; }
      // past the rump it hangs: down over the rump and a little back, its left corner lowest
      else { const q = A.surf(CHAINS.main, sMain(-0.23), a), k = -0.23 - z; p = [q.p[0] * (1 - k * 1.2), q.p[1] - k * (1.4 - 0.5 * u), -0.23 - k * 0.35 + 0.02 * Math.sin(u * PI * 3) * k]; n = q.n; }
      // (off the skin by a little more over the warts; the left hem hangs a touch away from the flank)
      const off = 0.012 + 0.016 * Math.max(0, 0.3 - u);
      pos.push(p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off); nor.push(...n);
      uv.push(cx0 + (cx1 - cx0) * u, 1 - (cy0 + (cy1 - cy0) * v)); ws.push(wfn(p[0], p[1], Math.max(p[2], -0.25)));
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  // the felt's thickness (as the Wolf's blanket): an underside a little in, wound inward with inward normals, so the
  // cloth is a closed sheet of two one-sided faces (the material is not double-sided, which the rig would draw as
  // two coincident copies). The underside carries no emblem: its uv rests on the cloth's plain leather border
  const th = 0.008, nf = (nu + 1) * (nv + 1), P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], N = (k) => [nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]];
  const [ex, ey] = [cx0 + (cx1 - cx0) * 0.01, 1 - (cy0 + (cy1 - cy0) * 0.5)];
  for (let k = 0; k < nf; k++) { const p = P(k), n = N(k); pos.push(p[0] - n[0] * th, p[1] - n[1] * th, p[2] - n[2] * th); nor.push(-n[0], -n[1], -n[2]); uv.push(ex, ey); ws.push(ws[k]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = nf + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  // the edges round the border (at LOD 0: further off the edge is a pixel)
  if (lod <= 0) {
    const ring = [];
    for (let i = 0; i <= nu; i++) ring.push(i); for (let j = 1; j <= nv; j++) ring.push(j * (nu + 1) + nu);
    for (let i = nu - 1; i >= 0; i--) ring.push(nv * (nu + 1) + i); for (let j = nv - 1; j >= 0; j--) ring.push(j * (nu + 1));
    for (let k = 0; k < ring.length - 1; k++) {
      const r0 = ring[k], r1 = ring[k + 1], p0 = P(r0), p1 = P(r1), n0 = N(r0), e = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const m = [e[1] * n0[2] - e[2] * n0[1], e[2] * n0[0] - e[0] * n0[2], e[0] * n0[1] - e[1] * n0[0]], l = Math.hypot(...m) || 1, nn = m.map((c) => c / l);
      const base = pos.length / 3;
      for (const [q, w] of [[p0, ws[r0]], [p1, ws[r1]], [P(nf + r0), ws[r0]], [P(nf + r1), ws[r1]]]) { pos.push(...q); nor.push(...nn); uv.push(ex, ey); ws.push(w); }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3, base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i) => ws[i], { label: 'spitter.gear' });
}
// A band round the body at z (a woven strap in the owner's colour), laid on the skin
function band(K, z, width, mat, lod) {
  const N = lod <= 0 ? 28 : lod === 1 ? 16 : 6, pos = [], nor = [], uv = [], idx = [], ws = [], [x0, y0, x1, y1] = A.SPRITES.strap;
  const sAt = (zz) => { let lo = 0, hi = A.HEAD_AT / (CHAINS.main.length - 1); for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (A.surf(CHAINS.main, m, 0).p[2] < zz) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (let i = 0; i <= N; i++) for (const w of [-0.5, 0.5]) {
    const q = A.surf(CHAINS.main, sAt(z + w * width), A.angleOf(i / N)), p = [q.p[0] + q.n[0] * 0.01, q.p[1] + q.n[1] * 0.01, q.p[2] + q.n[2] * 0.01];
    pos.push(...p); nor.push(...q.n); uv.push(x0 + (x1 - x0) * (w + 0.5), 1 - y1 + (y1 - y0) * (i / N)); ws.push(W.main(...p));
  }
  for (let i = 0; i < N; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i) => ws[i], { label: 'spitter.gear' });
}
// The gourd of acid on the hump, lying back and to the right, stoppered, lashed in the owner's colour; it rides the
// rig's bladder bone (which swells it a little with the breath: the acid working)
function gourd(K, lod, mat, mWood) {
  const T = K.THREE, prof = [[0.0, 0.0], [0.018, 0.004], [0.02, 0.02], [0.016, 0.035], [0.03, 0.05], [0.05, 0.075], [0.058, 0.1], [0.055, 0.125], [0.04, 0.145], [0.0, 0.155]];
  const pf = lod >= 2 ? [prof[0], prof[3], prof[6], prof[8], prof[9]] : prof;
  const g = toCell(new T.LatheGeometry(pf.map(([r, y]) => new T.Vector2(r, y)), lod <= 0 ? 12 : lod === 1 ? 8 : 5), 'gourd');
  // (the lathe's v runs up its profile: turned so v 0 is the stopper)
  const at = [-0.08, 0.41, -0.11], dir = new T.Vector3(0.3, -0.15, -1).normalize();
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().negate());
  const base = new T.Vector3(...at).addScaledVector(dir, 0.08);
  K.mesh(g, mat, { bone: 'bladder', space: 'model', pos: [base.x, base.y, base.z], q, label: 'spitter.gear' });
  if (lod <= 0) K.mesh(toCell(new T.CylinderGeometry(0.009, 0.011, 0.02, 6), 'wood'), mWood, { bone: 'bladder', space: 'model', pos: [base.x + dir.x * -0.155, base.y + dir.y * -0.155, base.z + dir.z * -0.155], q, label: 'spitter.gear' });
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const L = Math.max(0, lod), Lq = (a, b, c) => (L <= 0 ? a : L === 1 ? b : c);
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  for (const page of A.PAGES) K.layer(A.layerName(page), { albedo: A.paintAlbedo(page), height: A.paintHeight(page), rough: A.paintRough(page) });
  K.layer(A.layerName('gear'), { albedo: A.paintGearAlbedo, team: A.paintGearTeam });
  // wet skin: smooth and shining where the paint's roughness is low, the warts bumped by the height page
  const skinMat = (page) => K.M.custom({ name: 'spitter.' + page, color: 0xffffff, rough: 0.62, layer: A.layerName(page), bump: 2.2, grime: 0.15, sheen: 0.15 });
  const mBody = skinMat('body'), mHead = skinMat('head');
  const mGear = K.M.custom({ name: 'spitter.gear', color: 0xffffff, rough: 0.85, layer: A.layerName('gear'), team: 1, grime: 0.3, sheen: 0.25 });
  const mGourd = K.M.custom({ name: 'spitter.gourd', color: 0xffffff, rough: 0.6, layer: A.layerName('gear'), team: 1, grime: 0.3 });
  const mEye = K.M.custom({ name: 'spitter.eye', color: 0xffffff, rough: 0.12, layer: A.layerName('gear'), grime: 0, ao: 0.6 });
  const mWood = K.M.custom({ name: 'spitter.wood', color: 0xffffff, rough: 0.9, layer: A.layerName('gear'), grime: 0.3 });

  loft(K, ISLANDS.trunk, Lq(30, 14, 6), Lq(30, 16, 8), mBody, W.main, { label: 'trunk', relief: L <= 1 });
  loft(K, ISLANDS.head, Lq(20, 10, 4), Lq(30, 18, 8), mHead, W.main, { label: 'head' });
  loft(K, ISLANDS.jaw, Lq(8, 4, 2), Lq(20, 12, 6), mHead, W.jaw, { label: 'jaw' });
  loft(K, ISLANDS.throat, Lq(8, 5, 2), Lq(14, 10, 5), mHead, W.throat, { label: 'throat' });
  for (const side of ['L', 'R']) {
    const m = side === 'R', mw = (f) => (m ? (x, y, z) => f(-x, y, z) : f);
    const glandW = mw(W.gland);
    loft(K, ISLANDS.fore, Lq(16, 8, 4), Lq(10, 6, 4), mBody, W['fore' + side], { mirror: m, label: 'legs' });
    loft(K, ISLANDS.hind, Lq(22, 10, 5), Lq(12, 7, 4), mBody, W['hind' + side], { mirror: m, label: 'legs', relief: L <= 0 });
    loft(K, ISLANDS.gland, Lq(8, 5, 2), Lq(10, 7, 4), mHead, glandW, { mirror: m, label: 'glands' });
    loft(K, ISLANDS.mound, Lq(6, 4, 2), Lq(10, 7, 4), mHead, W.head, { mirror: m, label: 'eyes' });
    if (L <= 1) loft(K, ISLANDS.horn, Lq(5, 3, 2), Lq(6, 5, 4), mHead, W.head, { mirror: m, label: 'horns' });
    eye(K, side, L, mEye);
  }
  cloth(K, L, mGear);
  band(K, 0.105, 0.04, mGear, L);
  gourd(K, L, mGourd, mWood);
  K.socket('muzzle', { bone: 'head', pos: A.MOUTH });
}

// ------------------------------------------------------------------ pose: the rig's, onto the bones
export function pose(Pz, clip, phase) {
  const c = CL[clip] || CL.idle;
  const ph = c.hold !== undefined ? c.hold : c.from !== undefined ? ((c.from + phase) % 1 + 1) % 1 : c.reverse ? 1 - phase : phase;
  const res = QUAD.pose(c.rig, ph, P, { seed: c.seed || 0, aimUp: c.aimUp || 0 });
  for (const name in res) {
    const b = Pz.B[name], v = res[name]; if (!b) continue;
    if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
    if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
    if (v.s) { if (typeof v.s === 'number') b.scale.multiplyScalar(v.s); else b.scale.set(b.scale.x * v.s[0], b.scale.y * v.s[1], b.scale.z * v.s[2]); }
    if (clip === 'turn_l' && name === 'root' && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; q.multiply(new Pz.K.THREE.Quaternion(0, -q.y / n, 0, q.w / n)); }
  }
}
