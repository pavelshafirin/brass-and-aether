// The Mossback Behemoth (view3d/DESIGN.md section 9): outline D, the crag back with ox horns and a club tail and the
// saddle between two humps. One smooth hide lofted along the four-legged rig's rest skeleton (trunk, neck and head as
// one chain; the jaw, the pillar legs, the tail and the horns as chains of their own), a shell on the body bone built
// from its outline and humps (models/behemoth_art.js), and the paint in code on 512 pages: the hide (folded, cracked,
// pale in the folds, the feet crusted with earth), the head (an old rhinoceros's face: brow ridges, a small eye set
// under them, nostrils, a horny lip, moss on the brow) and the shell (bare horn on the ridges, moss in the hollows).
import * as QUAD from '../anim/quadruped.js';
import * as A from './behemoth_art.js';

const P = QUAD.PRESETS.behemoth, { BONE, SK, CHAINS, ISLANDS } = A, PI = Math.PI, TAU = 2 * PI;

// ------------------------------------------------------------------ clips, from the rig
// The game plays 'walk' by the distance walked at the speed in data.json (1.7 tiles/s): the rig's amble; its slow walk
// is baked as 'walkslow' for meta.gaits. 'attack' is the slam with the stamp at phase 0, 'ready' the pose it
// recovers into; 'cast_stomp' the ability's rearing stamp (the simulation's ["cast", id, "stomp"] event).
const SPEED = 1.7;
// The attack as the engine plays it (MODELS.md: its `hit` lands on the shot, 'ready' is held for the rest of the
// cooldown): the rig's attack loop played once from its ready phase round to it again (`from`: the rig phase the
// clip starts at), the blow at `hit` = 1 - from, in `k` of the cooldown, so the crouch shows between blows.
const CL = {
  idle: { rig: 'idle', seed: 0 }, idle_v1: { rig: 'idle', seed: 1 }, idle_v2: { rig: 'idle', seed: 2 },
  walk: { rig: QUAD.gaitFor(SPEED, P) }, walkslow: { rig: 'walk' },
  attack: { rig: 'attackSlam', from: QUAD.clipInfo('attackSlam', P).ready, k: 0.8 }, ready: { rig: 'attackSlam', hold: QUAD.clipInfo('attackSlam', P).ready }, cast_stomp: { rig: 'stomp' },
  hit: { rig: 'hit', seed: 0 }, hit_v1: { rig: 'hit', seed: 2 }, death: { rig: 'death', seed: 0 },
  turn_l: { rig: 'turnInPlace' }, rest: { rig: 'rest' }, sleep: { rig: 'sleep' }, lieDown: { rig: 'lieDown' }, getUp: { rig: 'getUp' },
};
// frames a second per clip (30 where not listed; a variant, idle_v1, as its clip): the fewest that keep the linear
// blend between baked frames within about 5% of the body's length of the true pose (node dev/anim_quadruped.js bake
// --model behemoth --target 0.05); idles at 6 or under, rests at 2, quick strikes and fast gaits at 30 or more
const FPS = { idle: 3, walk: 10, walkslow: 10, cast_stomp: 15, hit: 8, death: 6, turn_l: 8, rest: 2, sleep: 2, lieDown: 15, getUp: 15 };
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
// (the moment its chest strikes the ground, for the effects' thud)
clips.death.hit = QUAD.FALL_HIT;

export const meta = {
  // (MODELS.md idleLong: left alone, it lies down to rest (lieDown: the forequarters first, then the hind), then sleeps;
  // any activity gets it up again (getUp: front first), from its sleep too
  idleLong: [{ after: 30, enter: 'lieDown', loop: 'rest', exit: 'getUp' }, { after: 80, loop: 'sleep', exit: 'getUp', blend: 2, wake: 0.35 }],
  // 'rider': the howdah archers' draw, 0 at rest to 1 fully drawn (the drawing arm swings back along the line of the shot, about 150 degrees and
  // the archer leans back a little); the page sets it from the time since the riders last loosed (riderT): ease up to 1
  // over the draw, snap to 0 at the loose
  channels: ['rider'],
  drivers: [{ bone: 'drawL', channel: 'rider', axis: [0, 1, 0], rate: 2.6 }, { bone: 'drawR', channel: 'rider', axis: [0, 1, 0], rate: -2.6 },
    { bone: 'seatL', channel: 'rider', axis: [0, 0, 1], rate: 0.08 }, { bone: 'seatR', channel: 'rider', axis: [0, 0, 1], rate: -0.08 }],
  id: 'behemoth', name: 'Mossback Behemoth', kind: 'unit', faction: 'court', class: 'large', radius: 1.15, height: 1.6, speed: SPEED,
  stride: QUAD.stride(CL.walk.rig, P), clips,
  // (how far ahead of the centre the blow's head sweep reaches; the stamp's splash covers the rest)
  reach: P.attack.reach,
  gaits: [{ clip: 'walkslow', speed: P.gaits.walk.speed }, { clip: 'walk', speed: P.gaits.amble.speed }],
  aoPose: ['idle', 0],
};

// ------------------------------------------------------------------ skin weights from the rig's bones
function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9, t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
function weigher(names, bias = {}) {
  return (x, y, z) => {
    const p = [x, y, z], w = [];
    for (const n of names) { const b = BONE[n], d = segDist(p, b.head, b.tail) + 0.04; w.push([n, (bias[n] || 1) / (d * d * d * d)]); }
    w.sort((a, b) => b[1] - a[1]);
    const o = {}; for (const [n, v] of w.slice(0, 4)) o[n] = v;
    return o;
  };
}
const bodyW = weigher(['pelvis', 'spineH', 'spineF', 'chest', 'neck0', 'neck1', 'neck2', 'scapL', 'scapR', 'femL', 'femR'], { scapL: 0.3, scapR: 0.3, femL: 0.3, femR: 0.3 });
// the head takes over from the neck between two rings before the skull and just past its back (by place along the
// chain, so the nape does not step)
const NM = CHAINS.main.length - 1, NAPE = [(A.HEAD_AT - 1.6) / NM, (A.HEAD_AT + 1.0) / NM];
const mainW = (x, y, z, s) => {
  const k = s === undefined ? (z > 1.05 ? 1 : 0) : Math.max(0, Math.min(1, (s - NAPE[0]) / (NAPE[1] - NAPE[0])));
  const h = k * k * (3 - 2 * k); if (h >= 1) return { head: 1 };
  const o = bodyW(x, y, z); if (h <= 0) return o;
  let sum = 0; for (const n in o) sum += o[n];
  const out = {}; for (const n in o) out[n] = o[n] * (1 - h); out.head = (out.head || 0) + sum * h;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 4));
};
const W = { main: mainW, jaw: () => ({ jaw: 1 }), head: () => ({ head: 1 }), tail: weigher(['pelvis', 'tail0', 'tail1']), shell: () => ({ body: 1 }) };
for (const s of ['L', 'R']) {
  W['fore' + s] = weigher(['chest', 'scap' + s, 'hum' + s, 'rad' + s, 'metaF' + s, 'toeF' + s], { chest: 0.4 });
  W['hind' + s] = weigher(['pelvis', 'fem' + s, 'tib' + s, 'metaH' + s, 'toeH' + s], { pelvis: 0.4 });
}

// ------------------------------------------------------------------ geometry
function geom(K, pos, nor, uv, idx) {
  const T = K.THREE, g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData.keepNormals = true;
  return g;
}
// One island of a chain: rows along s, cols round (the seam column doubled for its UV); mirror: the right side's copy
function loft(K, isl, rows, cols, mat, weights, o = {}) {
  const ch = CHAINS[isl.chain], pos = [], nor = [], uv = [], idx = [], ss = [], mir = o.mirror ? -1 : 1;
  // the rows: evenly along the chain, or (o.dense: a weight along s) packed where the relief needs them
  const sAt = [];
  if (o.dense) {
    const N = 400, cum = [0]; for (let k = 1; k <= N; k++) cum.push(cum[k - 1] + o.dense(isl.s[0] + (isl.s[1] - isl.s[0]) * (k - 0.5) / N));
    for (let j = 0, k = 0; j <= rows; j++) { const want = cum[N] * j / rows; while (k < N && cum[k + 1] < want) k++; sAt.push(isl.s[0] + (isl.s[1] - isl.s[0]) * Math.min(1, (k + (want - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k])) / N)); }
  } else for (let j = 0; j <= rows; j++) sAt.push(isl.s[0] + (isl.s[1] - isl.s[0]) * j / rows);
  const P = [];
  for (let j = 0; j <= rows; j++) {
    const s = sAt[j];
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, q = A.surf(ch, s, A.angleOf(u)), t = A.uvOf(isl, s, u), d = o.relief ? A.relief(isl.chain, q.p, q.n) : 0;
      P.push([(q.p[0] + q.n[0] * d) * mir, q.p[1] + q.n[1] * d, q.p[2] + q.n[2] * d]); nor.push(q.n[0] * mir, q.n[1], q.n[2]); uv.push(t[0], t[1]); ss.push(s);
    }
  }
  // with relief the normals come from the moved surface itself (its folds must shade), turned the way the smooth one faced
  if (o.relief) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const at = (jj, ii) => P[Math.max(0, Math.min(rows, jj)) * (cols + 1) + (ii < 0 ? ii + cols : ii > cols ? ii - cols : ii)];
    const a0 = at(j, i - 1), a1 = at(j, i + 1), s0 = at(j - 1, i), s1 = at(j + 1, i), k = (j * (cols + 1) + i) * 3;
    const da = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], ds = [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]];
    let n = [da[1] * ds[2] - da[2] * ds[1], da[2] * ds[0] - da[0] * ds[2], da[0] * ds[1] - da[1] * ds[0]]; const l = Math.hypot(...n);
    if (!(l > 1e-12)) continue; n = n.map((v) => v / l);
    if (n[0] * nor[k] + n[1] * nor[k + 1] + n[2] * nor[k + 2] < 0) n = n.map((v) => -v);
    nor[k] = n[0]; nor[k + 1] = n[1]; nor[k + 2] = n[2];
  }
  for (const q of P) pos.push(...q);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    if (mir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i, x, y, z) => weights(x, y, z, ss[i]), { label: 'behemoth.' + (o.label || isl.chain) });
}
// The shell: spokes round by rings from the crown (t 0) to the rim (t 1), then a skirt turned in under the rim to
// meet the hide (the shell's thickness from the side); UVs from above (A.shellUV), the skirt on the rim's texels
function shell(K, spokes, rings, mat) {
  const pos = [], nor = [], uv = [], idx = [], row = spokes + 1;
  const ts = []; for (let j = 0; j <= rings; j++) ts.push(Math.pow(j / rings, 0.8));
  for (const t of ts) for (let i = 0; i <= spokes; i++) {
    const a = i / spokes * 360 - 180, p = A.shellAt(a, t), n = A.shellNormal(a, t), w = A.shellUV(p[0], p[2]);
    pos.push(...p); nor.push(...n); uv.push(w[0], w[1]);
  }
  for (const [k, dy] of [[0.95, 0.07], [0.86, 0.17]]) for (let i = 0; i <= spokes; i++) {
    const a = i / spokes * 360 - 180, p = A.shellAt(a, 1), w = A.shellUV(p[0], p[2]), cz = A.SHELL.cz;
    const q = [p[0] * k, p[1] - dy, cz + (p[2] - cz) * k], out = [p[0], 0, p[2] - cz], l = Math.hypot(out[0], out[2]) || 1;
    pos.push(...q); nor.push(out[0] / l * 0.8, -0.6, out[2] / l * 0.8); uv.push(w[0], w[1]);
  }
  const R = ts.length + 2;
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < spokes; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, c, b, b, c, d); }
  K.skin(geom(K, pos, nor, uv, idx), mat, () => ({ body: 1 }), { label: 'behemoth.shell' });
}
// An eye: small and deep, a dark amber-brown iris with a small pupil, a dull fleck of light at LOD 0, half sunk in its
// painted socket and half hidden under a heavy upper lid (a fold of the hide over it): an old, indifferent animal's
function eye(K, side, lod) {
  const T = K.THREE, E = A.EYE, mir = side === 'R' ? -1 : 1, d = new T.Vector3(E.d[0] * mir, E.d[1], E.d[2]);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), d), n = [E.n[0] * mir, E.n[1], E.n[2]];
  const c = [E.p[0] * mir - n[0] * E.r * 0.35, E.p[1] - n[1] * E.r * 0.35, E.p[2] - n[2] * E.r * 0.35], along = (k) => [c[0] + d.x * k, c[1] + d.y * k, c[2] + d.z * k];
  const seg = lod <= 0 ? [10, 7] : lod === 1 ? [7, 5] : [5, 3];
  const iris = K.M.custom({ name: 'behemoth.eye', color: 0x4a2c12, rough: 0.45, grime: 0, ao: 0.5 });
  K.mesh(new T.SphereGeometry(E.r, seg[0], seg[1]), iris, { bone: 'head', space: 'model', pos: c, q, scale: [1.2, 0.8, 0.8], label: 'behemoth.eyes' });
  if (lod <= 1) {
    const pupil = K.M.custom({ name: 'behemoth.pupil', color: 0x080605, rough: 0.35, grime: 0, ao: 0.5 });
    K.mesh(new T.SphereGeometry(E.r * 0.42, 6, 4), pupil, { bone: 'head', space: 'model', pos: along(E.r * 0.62), q, scale: [1.1, 0.8, 0.4], label: 'behemoth.eyes' });
    // the upper lid: a cap of hide over the top of the eye, drooping low
    const lid = K.M.custom({ name: 'behemoth.lid', color: 0x6d6657, rough: 0.92, grime: 0.4, ao: 0.6 });
    K.mesh(new T.SphereGeometry(E.r * 1.32, seg[0], 4, 0, Math.PI * 2, 0, Math.PI * 0.42), lid, { bone: 'head', space: 'model', pos: c, q: q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(0.55, 0, 0))), scale: [1.15, 1, 1], label: 'behemoth.eyes' });
  }
  if (lod <= 0) {
    const fleck = K.M.custom({ name: 'behemoth.fleck', color: 0xc8c0ae, emissive: 0xc8c0ae, glow: 0.12, night: 0.08, grime: 0, ao: 0 });
    K.mesh(new T.SphereGeometry(0.0028, 4, 3), fleck, { bone: 'head', space: 'model', pos: [along(E.r * 0.8)[0], along(0)[1] + E.r * 0.25, along(E.r * 0.8)[2]], label: 'behemoth.eyes', shadow: false });
  }
}

// ------------------------------------------------------------------ what grows on the shell
// A card: a quad from root along `ax` (length L) and across `wv` (width W), its cell of the alpha page; hanging
// cards are rooted at their top. weights: how the card's corners hang on the bones.
function cards(K, list, mat, weights, label) {
  const pos = [], nor = [], uv = [], idx = [], wl = [];
  for (const c of list) {
    const [x0, y0, x1, y1] = A.SPRITES[c.sprite], b = pos.length / 3, top = c.hang;
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
    const cuv = top ? [[x0, 1 - y0], [x1, 1 - y0], [x1, 1 - y1], [x0, 1 - y1]] : [[x0, 1 - y1], [x1, 1 - y1], [x1, 1 - y0], [x0, 1 - y0]];
    corners.forEach(([w, h], ci) => {
      const p = [0, 1, 2].map((i) => c.root[i] + c.wv[i] * w * c.W * (top ? 1 - 0.2 * h : 1 - 0.15 * h) + c.ax[i] * h * c.L);
      pos.push(...p); nor.push(...c.n); uv.push(...cuv[ci]); wl.push([c, h]);
    });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  if (!idx.length) return;
  K.skin(geom(K, pos, nor, uv, idx), mat, (i) => weights(...wl[i]), { label: 'behemoth.' + label, shadow: true });
}
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function growth(K, lod, mPlant, mBark) {
  const T = K.THREE, G = A.GROWTH, rnd = ((s) => () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296)(77);
  const onShell = (a, t) => ({ p: A.shellAt(a, t), n: A.shellNormal(a, t) });
  // the saplings: a crooked trunk on its sway bone (the root held by the body), two or three crossed crowns at its top
  const crowns = [];
  for (const s of G.saplings) {
    const B = BONE[s.bone], root = B.head, topP = [root[0], root[1] + s.h, root[2]], k = rnd() * 0.06;
    const pts = [root, [root[0] + k, root[1] + s.h * 0.4, root[2] - k * 0.5], [root[0] - k * 0.5, root[1] + s.h * 0.75, root[2] + k], topP];
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), lod <= 0 ? 8 : 4, 0.022, lod <= 0 ? 5 : 3, false);
    const [x0, y0, x1, y1] = A.SPRITES.bark, uvA = tube.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, x0 + (x1 - x0) * uvA.getY(i), 1 - y1 + (y1 - y0) * uvA.getX(i));
    K.skin(tube, mBark, (i, x, y) => { const h = Math.max(0, Math.min(1, (y - root[1]) / 0.12)); return h <= 0 ? { body: 1 } : h >= 1 ? { [s.bone]: 1 } : { body: 1 - h, [s.bone]: h }; }, { label: 'behemoth.plants' });
    const planes = lod <= 0 ? 3 : 2;
    for (let i = 0; i < planes; i++) {
      const th = i * PI / planes + rnd() * 0.3, wv = [Math.cos(th), 0, Math.sin(th)];
      crowns.push({ sprite: i % 2 ? 'crown2' : s.sprite, root: [topP[0], topP[1] - s.w * 0.55, topP[2]], ax: [0, 1, 0], wv, n: [0, 1, 0], L: s.w * 1.1, W: s.w, bone: s.bone });
    }
  }
  cards(K, crowns, mPlant, (c) => ({ [c.bone]: 1 }), 'plants');
  // ferns and grass in clumps, fronds arching out from the root over the shell
  const fr = [];
  const clump = (a, t, L, sprite, n, lift) => {
    const { p, n: nn } = onShell(a, t), e1 = nrm(crs(nn, [0, 0, 1])), e2 = crs(nn, e1);
    for (let i = 0; i < n; i++) {
      const th = (i + rnd() * 0.6) / n * TAU, out = [e1[0] * Math.cos(th) + e2[0] * Math.sin(th), e1[1] * Math.cos(th) + e2[1] * Math.sin(th), e1[2] * Math.cos(th) + e2[2] * Math.sin(th)];
      const ax = nrm([nn[0] * lift + out[0], nn[1] * lift + out[1] + 0.2, nn[2] * lift + out[2]]), wv = nrm(crs(ax, nn));
      fr.push({ sprite, root: p.map((v, k) => v - nn[k] * 0.01), ax, wv, n: nn, L: L * (0.8 + 0.4 * rnd()), W: L * 0.75 });
    }
  };
  const nF = lod <= 0 ? 5 : lod === 1 ? 3 : 0;
  if (nF) { for (const [a, t, L] of G.ferns) clump(a, t, L, rnd() < 0.5 ? 'fern' : 'fern2', nF, 0.9); for (const [a, t, L] of G.grass) clump(a, t, L, 'grass', Math.max(2, nF - 2), 1.6); }
  // the beards of moss hanging over the rim
  if (lod <= 1) for (const [a, L] of G.hang) {
    const { p } = onShell(a, 0.995), out = nrm([p[0], 0, p[2] - A.SHELL.cz]), wv = [out[2], 0, -out[0]];
    fr.push({ sprite: rnd() < 0.5 ? 'hang' : 'hang2', hang: true, root: [p[0] + out[0] * 0.01, p[1] + 0.01, p[2] + out[2] * 0.01], ax: nrm([out[0] * 0.25, -1, out[2] * 0.25]), wv, n: out, L, W: L * 0.8 });
  }
  cards(K, fr, mPlant, () => ({ body: 1 }), 'plants');
  // bracket fungi: shelves standing out of the shell's flanks in tiers
  if (lod <= 1) {
    const cap = K.M.custom({ name: 'behemoth.fungus', color: 0xc9a46a, rough: 0.8, grime: 0.4, ao: 0.6 });
    for (const [a, t, r] of G.fungi) for (let i = 0; i < (lod <= 0 ? 2 : 1); i++) {
      const { p, n } = onShell(a, t - i * 0.035), out = nrm([n[0], 0, n[2]]);
      const g = new T.SphereGeometry(r * (1 - i * 0.22), lod <= 0 ? 6 : 4, 2, 0, PI);
      K.mesh(g, cap, { bone: 'body', space: 'model', pos: [p[0] + out[0] * r * 0.2, p[1] - i * 0.03, p[2] + out[2] * r * 0.2], q: new T.Quaternion().setFromEuler(new T.Euler(0, Math.atan2(out[0], out[2]) - PI / 2, PI / 2 - 0.15)), scale: [0.35, 1, 1], label: 'behemoth.plants' });
    }
  }
}

// ------------------------------------------------------------------ the howdah and the owner's colours (L6)
// UVs of a geometry squeezed into one cell of the plants page (or onto one texel of it: a flat colour)
function toCell(g, name, at) {
  const [x0, y0, x1, y1] = A.SPRITES[name];
  if (!g.attributes.uv) { g.setAttribute('uv', new g.attributes.position.constructor(new Float32Array(g.attributes.position.count * 2), 2)); at = at || [0.5, 0.5]; }
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (at) uv.setXY(i, x0 + (x1 - x0) * at[0], 1 - (y0 + (y1 - y0) * at[1]));
    else uv.setXY(i, x0 + (x1 - x0) * uv.getX(i), 1 - y1 + (y1 - y0) * uv.getY(i));
  }
  return g;
}
// A girth strap round the shell and under the belly at z: a ribbon laid just outside whatever it crosses (the shell,
// then from the rim straight down onto the barrel), its width along z; returns the rim crossings for the drops
function girth(K, z, width, mat, lod) {
  const N = lod <= 0 ? 40 : lod === 1 ? 28 : 16, C = [0, 0.95, z], pts = [], rims = [];
  const inside = (x, y) => {
    const sy = A.shellY(x, z); if (sy !== null && y <= sy + 0.004 && y >= 0.74) return true;
    const ry = y > 0.88 ? 0.31 : 0.47; return (x / 0.52) ** 2 + ((y - 0.88) / ry) ** 2 <= 1;
  };
  for (let i = 0; i <= N; i++) {
    const th = i / N * 2 * PI, dx = Math.cos(th), dy = Math.sin(th);
    let r = 0; for (let k = 0.05; k < 1.4; k += 0.004) if (inside(C[0] + dx * k, C[1] + dy * k)) r = k;
    pts.push([C[0] + dx * (r + 0.014), C[1] + dy * (r + 0.014), z, dx, dy]);
  }
  // the rim crossing on each side: the outermost point of the shell's part
  for (const sg of [1, -1]) { let best = null; for (const q of pts) if (Math.sign(q[0]) === sg && A.shellY(q[0] * 0.98, z) !== null && (!best || Math.abs(q[0]) > Math.abs(best[0]))) best = q; if (best) rims.push(best); }
  const pos = [], nor = [], uv = [], idx = [], [x0, y0, x1, y1] = A.SPRITES.strap;
  let L = 0; const len = [0]; for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); len.push(L); }
  pts.forEach((q, i) => { for (const w of [-0.5, 0.5]) { pos.push(q[0], q[1], q[2] + w * width); nor.push(q[3], q[4], 0); uv.push(x0 + (x1 - x0) * (w + 0.5), 1 - y1 + (y1 - y0) * (len[i] / L)); } });
  for (let i = 0; i < pts.length - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  K.skin(geom(K, pos, nor, uv, idx), mat, () => ({ body: 1 }), { label: 'behemoth.harness' });
  return rims;
}
// A seated archer of the Court (a stand-in until the Court's one-skin people exist, as the Concord's crew figures):
// plain solids, about 300 triangles, kneeling and looking out to its side, a bow held up in front, hooded and cloaked
// in the owner's colour. In the model's rest space about its seat bone's head; f: the way it faces (+1 left, -1 right)
function archer(K, bone, mat, lod) {
  const T = K.THREE, B = BONE[bone], o = B.head, f = B.tail[0] > o[0] ? 1 : -1, sg = lod <= 0 ? 7 : 5;
  const P = (dx, dy, dz = 0) => [o[0] + f * dx, o[1] + dy, o[2] + dz];
  const flat = (g, at) => toCell(g, 'dress', at), TUNIC = [0.25, 0.25], CLOAK = [0.75, 0.25], HOOD = [0.5, 0.62], SKIN = [0.25, 0.88], WOOD = [0.75, 0.88];
  const put = (g, at, pos, q, scale) => K.mesh(flat(g, at), mat, { bone, space: 'model', pos, q, scale, label: 'behemoth.archers' });
  const seg = (a, b, r0, r1, at) => { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Lg = d.length(); put(new T.CylinderGeometry(r1, r0, Lg, sg, 1, false), at, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); };
  if (lod >= 2) { seg(P(0, 0.02), P(0.005, 0.25), 0.08, 0.035, CLOAK); put(new T.SphereGeometry(0.045, 5, 3), HOOD, P(0.01, 0.29)); return; }
  put(new T.SphereGeometry(0.085, sg, 4), TUNIC, P(0.03, 0.035), null, [1.15, 0.45, 0.95]);                 // the folded legs
  seg(P(0, 0.04), P(0.01, 0.22), 0.06, 0.05, TUNIC);                                                       // the body
  seg(P(-0.005, 0.1), P(0.005, 0.25), 0.075, 0.03, CLOAK);                                                 // the cloak, muted moss
  put(new T.SphereGeometry(0.04, sg, 5), SKIN, P(0.012, 0.285), null, [0.9, 1, 0.9]);                       // the head
  put(new T.SphereGeometry(0.047, sg, 5, 0, PI * 2, 0, PI * 0.62), HOOD, P(-0.004, 0.292), new T.Quaternion().setFromEuler(new T.Euler(0, 0, f * 0.35)));
  seg(P(0.0, 0.2, 0.045), P(0.14, 0.17, 0.03), 0.018, 0.015, TUNIC);                                       // the bow arm, out in front
  // the drawing arm, on its own bone (drawL / drawR, turned by the 'rider' channel): at rest its hand on the string by
  // the bow; drawn, swung back past the chest to the ear
  const dput = (g, at, pos, q) => K.mesh(flat(g, at), mat, { bone: 'draw' + bone.slice(4), space: 'model', pos, q, label: 'behemoth.archers' });
  { const a = P(0.0, 0.2, 0.0), b = P(0.12, 0.19, 0.025), d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Lg = d.length();
    dput(new T.CylinderGeometry(0.015, 0.018, Lg, sg, 1, false), TUNIC, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); }
  const bow = new T.CatmullRomCurve3([P(0.13, -0.02, 0.03), P(0.17, 0.08, 0.03), P(0.18, 0.17, 0.03), P(0.17, 0.26, 0.03), P(0.13, 0.36, 0.03)].map((p) => new T.Vector3(...p)));
  K.mesh(flat(new T.TubeGeometry(bow, lod <= 0 ? 10 : 6, 0.007, 3, false), WOOD), mat, { bone, space: 'model', label: 'behemoth.archers' });
}
function howdah(K, lod, mGear, mCloth, mBark) {
  const T = K.THREE, H = BONE.howdah.head, Lq = (a, b, c) => (lod <= 0 ? a : lod === 1 ? b : c);
  const on = (g, mat, pos, q) => K.mesh(g, mat, { bone: 'howdah', space: 'model', pos, q, label: 'behemoth.howdah' });
  // the deck: woven wicker on a frame of poles, lashed into the saddle
  on(toCell(K.box(0.62, 0.05, 0.4, 0.015), 'wicker'), mGear, [H[0], H[1] - 0.025, H[2]]);
  const corners = [[0.29, 0.18], [-0.29, 0.18], [-0.29, -0.18], [0.29, -0.18]];
  for (const [x, z] of corners) on(toCell(new T.CylinderGeometry(0.013, 0.016, 0.2, Lq(5, 4, 3)), 'bark'), mBark, [H[0] + x, H[1] + 0.1, H[2] + z]);
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4], Lr = Math.hypot(bx - ax, bz - az);
    on(toCell(new T.CylinderGeometry(0.011, 0.011, Lr, Lq(5, 3, 3)), 'bark'), mBark, [H[0] + (ax + bx) / 2, H[1] + 0.19, H[2] + (az + bz) / 2], new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(bx - ax, 0, bz - az).normalize()));
  }
  // the side panels in the owner's colour, hanging from the rail over the deck's edge
  const panels = [];
  for (const sg of [1, -1]) panels.push({ sprite: 'panel', hang: true, root: [H[0] + sg * 0.3, H[1] + 0.195, H[2]], ax: [sg * 0.12, -1, 0], wv: [0, 0, sg], n: [sg, 0, 0], L: 0.3, W: 0.38 });
  for (const sg of [1, -1]) panels.push({ sprite: 'panel', hang: true, root: [H[0], H[1] + 0.195, H[2] + sg * 0.19], ax: [0, -1, sg * 0.12], wv: [-sg, 0, 0], n: [0, 0, sg], L: 0.26, W: 0.6 });
  cards(K, panels, mCloth, () => ({ howdah: 1 }), 'howdah');
  // the banner's pole and the banner streaming from its top on the pennant bones
  const pb = BONE.pennant0.head, top = [pb[0], pb[1] + 0.04, pb[2]];
  on(toCell(new T.CylinderGeometry(0.011, 0.014, top[1] - H[1], Lq(5, 4, 3)), 'bark'), mBark, [pb[0], (top[1] + H[1]) / 2, pb[2]]);
  const cols = [BONE.pennant0.head, BONE.pennant1.head, BONE.pennant1.tail], bones = ['pennant0', 'pennant0', 'pennant1'], [x0, y0, x1, y1] = A.SPRITES.banner;
  const pos = [], nor = [], uv = [], idx = [], wb = [];
  cols.forEach((c, i) => { for (const [dy, v] of [[0, 0], [-0.2, 1]]) { pos.push(c[0], c[1] + dy + 0.02, c[2]); nor.push(1, 0, 0); uv.push(x0 + (x1 - x0) * (i / 2), 1 - (y0 + (y1 - y0) * v)); wb.push(i === 1 ? { pennant0: 0.5, pennant1: 0.5 } : { [bones[i]]: 1 }); } });
  for (let i = 0; i < 2; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
  K.skin(geom(K, pos, nor, uv, idx), mCloth, (i) => wb[i], { label: 'behemoth.howdah' });
  archer(K, 'seatL', mGear, lod); archer(K, 'seatR', mGear, lod);
}

// ------------------------------------------------------------------ build
export const LAYERS_USED = { hide: A.layerName('hide'), head: A.layerName('head'), shell: A.layerName('shell') };
export function build(K, { lod }) {
  const L = Math.max(0, lod), Lq = (a, b, c) => (L <= 0 ? a : L === 1 ? b : c);
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  for (const page of ['hide', 'head', 'shell']) K.layer(A.layerName(page), { albedo: A.paintAlbedo(page), height: A.paintHeight(page), team: A.paintTeam(page) });
  const mat = (page, o = {}) => K.M.custom(Object.assign({ name: 'behemoth.' + page, color: 0xffffff, rough: 0.88, layer: A.layerName(page), team: 1, bump: 2, grime: 0.3 }, o));
  const mHide = mat('hide'), mHead = mat('head'), mShell = mat('shell', { rough: 0.95, bump: 3 });
  K.layer(A.layerName('plants'), { albedo: A.paintPlants, alpha: true, team: A.paintPlantsTeam });
  const mGear = K.M.custom({ name: 'behemoth.gear', color: 0xffffff, rough: 0.85, layer: A.layerName('plants'), team: 1, grime: 0.3 });
  const mCloth = K.M.custom({ name: 'behemoth.cloth', color: 0xffffff, rough: 0.9, layer: A.layerName('plants'), team: 1, alpha: 'cutout', side: 'double', sheen: 0.3, grime: 0.25 });
  const mPlant = K.M.custom({ name: 'behemoth.plant', color: 0xffffff, rough: 0.85, layer: A.layerName('plants'), alpha: 'cutout', side: 'double', sheen: 0.2, grime: 0.1 });
  const mBark = K.M.custom({ name: 'behemoth.bark', color: 0xffffff, rough: 0.9, layer: A.layerName('plants'), grime: 0.2 });

  // (the trunk's rows packed at the great folds, which are real relief at LOD 0 and 1)
  const foldDense = (s) => { const z = A.surf(CHAINS.main, s, 0).p[2]; let w = 1; for (const [z0] of A.FOLDZ) w += 3 * Math.exp(-(((z - z0) / 0.07) ** 2)); return w; };
  loft(K, ISLANDS.trunk, Lq(36, 20, 8), Lq(24, 14, 8), mHide, W.main, { label: 'trunk', relief: L <= 1, dense: L <= 1 ? foldDense : null });
  loft(K, ISLANDS.head, Lq(24, 12, 6), Lq(24, 14, 8), mHead, W.main, { label: 'head' });
  loft(K, ISLANDS.jaw, Lq(8, 4, 2), Lq(14, 8, 5), mHead, W.jaw, { label: 'jaw' });
  loft(K, ISLANDS.nhorn, Lq(7, 4, 2), Lq(9, 6, 4), mHead, W.head, { label: 'horns' });
  for (const side of ['L', 'R']) {
    const m = side === 'R';
    eye(K, side, L);
    loft(K, ISLANDS.horn, Lq(11, 7, 4), Lq(8, 6, 4), mHead, W.head, { mirror: m, label: 'horns' });
    loft(K, ISLANDS.fore, Lq(22, 12, 6), Lq(13, 9, 6), mHide, W['fore' + side], { mirror: m, label: 'legs', relief: L <= 0 });
    loft(K, ISLANDS.hind, Lq(22, 12, 6), Lq(13, 9, 6), mHide, W['hind' + side], { mirror: m, label: 'legs', relief: L <= 0 });
  }
  loft(K, ISLANDS.tail, Lq(14, 8, 5), Lq(11, 8, 5), mHide, W.tail, { label: 'tail' });
  shell(K, Lq(48, 28, 14), Lq(14, 7, 4), mShell);
  growth(K, L, mPlant, mBark);
  // the harness: two girth straps round the shell and the belly, either side of the howdah, a drop hanging from each
  // where it crosses the rim; the howdah with its panels, banner and archers
  const drops = [];
  for (const z of [0.2, -0.32]) for (const r of girth(K, z, 0.16, mGear, L)) drops.push({ sprite: 'drop', hang: true, root: [r[0] + Math.sign(r[0]) * 0.012, r[1], z], ax: [Math.sign(r[0]) * 0.15, -1, 0], wv: [0, 0, Math.sign(r[0])], n: [Math.sign(r[0]), 0, 0], L: 0.42, W: 0.22 });
  if (L <= 1) cards(K, drops, mCloth, () => ({ body: 1 }), 'harness');
  howdah(K, L, mGear, mCloth, mBark);
  // the soles, for effects (earth falling from a foot as it lifts, dust where it lands): footFL, footFR, footHL, footHR,
  // on the toe bones at the ground under the pad
  for (const [f, b] of [['FL', 'toeFL'], ['FR', 'toeFR'], ['HL', 'toeHL'], ['HR', 'toeHR']]) K.socket('foot' + f, { bone: b, pos: [0, -0.03, 0] });
}

// ------------------------------------------------------------------ pose: the rig's, onto the bones
export function pose(Pz, clip, phase) {
  const c = CL[clip] || CL.idle;
  const ph = c.hold !== undefined ? c.hold : c.from !== undefined ? ((c.from + phase) % 1 + 1) % 1 : c.reverse ? 1 - phase : phase;
  const res = QUAD.pose(c.rig, ph, P, { seed: c.seed || 0 });
  for (const name in res) {
    const b = Pz.B[name], v = res[name]; if (!b) continue;
    if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
    if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
    if (v.s) { if (typeof v.s === 'number') b.scale.multiplyScalar(v.s); else b.scale.set(b.scale.x * v.s[0], b.scale.y * v.s[1], b.scale.z * v.s[2]); }
    if (clip === 'turn_l' && name === 'root' && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; q.multiply(new Pz.K.THREE.Quaternion(0, -q.y / n, 0, q.w / n)); }
  }
  // dying, the howdah breaks loose as the beast rolls onto its side: torn half out of its lashings it slews and tips
  // the other way, hanging off the shell (its archers go with it)
  if (clip === 'death' && Pz.B.howdah) {
    const k = Math.min(1, Math.max(0, (phase - QUAD.FALL_HIT) / 0.3)), s = k * k * (3 - 2 * k), H = Pz.B.howdah;
    H.rotateZ(-0.55 * s); H.rotateY(0.35 * s); H.rotateX(0.2 * s); H.position.x += 0.12 * s; H.position.y -= 0.06 * s;
    throwRiders(Pz, phase);
  }
}
// the archers thrown clear as the beast goes over: lifted out of their seats as it starts to topple, they fly out past
// the howdah's edge, the far one further and later, turning over, and land on the ground beside it, lying as they
// fell. Placed in model space and put back into their seats' frames, so they start exactly where they sat (the
// beast's roll carries the howdah down to its left, so they land past it on that side; without this the right-hand
// one was rolled into the ground under the shell, the left one pinned under the howdah).
const THROW = { seatL: { t0: 0.24, t1: 0.52, out: [-0.2, 0, 0.16], up: 0.16, spin: 1 }, seatR: { t0: 0.28, t1: 0.6, out: [-0.34, 0, -0.14], up: 0.22, spin: -1 } };
function throwRiders(Pz, phase) {
  const T = Pz.K.THREE;
  for (const name in THROW) {
    const B = Pz.B[name], c = THROW[name]; if (!B || phase <= c.t0) continue;
    const k = Math.min(1, (phase - c.t0) / (c.t1 - c.t0));
    const seat = Pz.world(name), par = Pz.world('howdah'), hw = new T.Vector3().setFromMatrixPosition(par);
    const p0 = new T.Vector3(), q0 = new T.Quaternion(), sc = new T.Vector3(); seat.decompose(p0, q0, sc);
    // (where it lands: past the howdah as it is now, on the ground; the flight an arc over the straight line)
    const land = new T.Vector3(hw.x + c.out[0], 0.05, hw.z + c.out[2]);
    const e = k * k * (3 - 2 * k), pos = p0.clone().lerp(land, e); pos.y += c.up * 4 * k * (1 - k);
    // turning over in the air, to lie flat at the end: its head out away from the beast along the ground (its up axis
    // laid level, pointing out past the howdah), turned about that axis onto its back or side. (The turn was a fixed
    // Euler triple before, which left the right-hand archer's up axis 55 degrees from the vertical: from the game
    // camera it landed still sitting, and the left one head-down in the ground)
    const lay = new T.Vector3(-0.95, 0, 0.3 * c.spin).normalize();
    const lie = new T.Quaternion().setFromAxisAngle(lay, c.spin * 1.2).multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), lay));
    const q = q0.clone().slerp(lie, e);
    const local = new T.Matrix4().copy(par).invert().multiply(new T.Matrix4().compose(pos, q, sc));
    local.decompose(B.position, B.quaternion, new T.Vector3());
  }
}
