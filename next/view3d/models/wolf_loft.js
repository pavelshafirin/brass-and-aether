// The Dire Wolf, second approach (view3d/DESIGN.md section 9): outline B, "the maned hunter". One smooth skin lofted
// along the four-legged rig's rest skeleton (trunk, neck and head as one chain; the jaw, ears, legs and tail as
// chains of their own that grow out of it), carrying a coat painted in code on four detail pages (models/wolf_art.js:
// the shape, the coat as colour in the body's own space, the fur strokes and the alpha-cut tufts). No shell fur: the
// hair is in the paint, and the tufts stand only where they make the outline (ruff, mane, elbows, hocks, tail).
// The Dire Wolf in play is now models/wolf.js: the sculpted base mesh carrying this coat and these clips. This one
// (id wolf_loft) stays as their source and is not loaded by the game; the one before it, with shell fur, is wolf_v1.js.
import * as QUAD from '../anim/quadruped.js';
import * as A from './wolf_art.js';

const P = QUAD.PRESETS.wolf, { BONE, SK, CHAINS, ISLANDS, TUFTS } = A;
const PI = Math.PI;

// ------------------------------------------------------------------ clips, from the rig
// The game plays 'walk' by the distance walked at the speed in data.json (4.4 tiles/s), so 'walk' is the rig's gait
// for that speed, the gallop; the trot and the walk are baked under their own names for meta.gaits. 'attack' is the
// bite with the jaws shutting at phase 0 (the shot), 'ready' the crouch it recovers into (view3d/anim/README.md).
// hit_v1 staggers to the other side (seed 2), death_v1 is the second fall (the hindquarters first, onto the left side).
const SPEED = 4.4;
// The attack as the engine plays it (MODELS.md: its `hit` lands on the shot, 'ready' is held for the rest of the
// cooldown): the rig's attack loop played once from its ready phase round to it again (`from`: the rig phase the
// clip starts at), the blow at `hit` = 1 - from, in `k` of the cooldown, so the crouch shows between blows.
const CL = {
  // (two idles, not three, to keep the baked file under about 800 KB: the preset's second plan takes the third's play
  // bow (stretch), so the two between them show all the business but the weight shift; a pack differs by coat as well)
  idle: { rig: 'idle', seed: 0 }, idle_v1: { rig: 'idle', seed: 1 },
  walk: { rig: QUAD.gaitFor(SPEED, P) }, trot: { rig: 'trot' }, gallop: { rig: 'gallop' }, walkslow: { rig: 'walk' },
  attack: { rig: 'attackBite', from: QUAD.clipInfo('attackBite', P).ready, k: 0.75 }, ready: { rig: 'attackBite', hold: QUAD.clipInfo('attackBite', P).ready },
  hit: { rig: 'hit', seed: 0 }, hit_v1: { rig: 'hit', seed: 2 }, death: { rig: 'death', seed: 0 }, death_v1: { rig: 'death', seed: 1 }, sit: { rig: 'sit' }, sitDown: { rig: 'sitDown' }, stand: { rig: 'sitDown', reverse: true },
  turn_l: { rig: 'turnInPlace' }, rest: { rig: 'rest' }, sleep: { rig: 'sleep' },
  // blows on the move (MODELS.md attack_move, ready_move): the bite inside two galloping strides, one cooldown long
  // and seamless, so a chase of bite after bite plays it on without a fade; between bites the gallop itself (the same
  // legs, by the ground covered, so it changes with the plain gallop without a jump) with the head low and the jaws set
  // (attack_move is played by time, so its legs are right at one speed only: it is baked at three, _slow, itself and
  // _fast, listed in meta.moveStrikes for the engine to blend the two that bracket the unit's speed, as the gaits)
  attack_move: { rig: 'lungeBite' }, attack_move_slow: { rig: 'lungeBite', sp: 1.8 }, attack_move_fast: { rig: 'lungeBite', sp: 4.8 }, ready_move: { rig: 'gallop', o: { ready: 1 } },
};
// frames a second per clip (30 where not listed; a variant, idle_v1, as its clip): the fewest that keep the linear
// blend between baked frames within about 5% of the body's length of the true pose (node dev/anim_quadruped.js bake
// --model wolf --target 0.05); idles at 7 or under, rests at 2, quick strikes and fast gaits at 30 or more
const FPS = { idle: 7, trot: 20, attack_move: 40, attack_move_slow: 40, attack_move_fast: 40, walkslow: 12, hit: 15, death: 40, sit: 2, sitDown: 10, stand: 10, turn_l: 10, rest: 2, sleep: 2 };
// (the rig's clips by name, for dev/anim_quadruped.js bake)
export const RIGCLIPS = CL;
const clips = {};
for (const [name, c] of Object.entries(CL)) {
  const i = QUAD.clipInfo(c.rig, QUAD.lungeAt(P, c.sp)), fps = FPS[name.replace(/_v\d$/, '')] || 30;
  clips[name] = c.hold !== undefined ? { dur: 1, loop: true, frames: 2 } : { dur: i.dur * (c.k || 1), loop: !!i.loop && c.from === undefined, frames: Math.max(8, Math.min(240, Math.round(i.dur * fps))) };
  if (i.stride && c.hold === undefined) clips[name].dist = i.stride;
  if (i.turn) clips[name].turn = i.turn;
  if (i.hit !== undefined && c.hold === undefined) clips[name].hit = c.from !== undefined ? ((i.hit - c.from) % 1 + 1) % 1 : i.hit;
}

export const meta = {
  id: 'wolf_loft', name: 'Dire Wolf (lofted)', kind: 'unit', faction: 'court', class: 'medium', radius: 0.4, height: 0.5, speed: SPEED,
  reach: 0.55,                                          // tiles ahead of the centre the bite reaches (actors.js: the lunge)
  stride: QUAD.stride(CL.walk.rig, P), clips,
  // (the nose at the bite's full lunge, on the model's shortened muzzle: the view's melee lunge closes the gap
  // between this and the target's surface)
  reach: P.attack.reach,
  moveStrikes: [{ clip: 'attack_move_slow', speed: 1.8 }, { clip: 'attack_move', speed: 3.0 }, { clip: 'attack_move_fast', speed: 4.8 }],
  gaits: [{ clip: 'walkslow', speed: P.gaits.walk.speed }, { clip: 'trot', speed: P.gaits.trot.speed }, { clip: 'walk', speed: P.gaits.gallop.speed }],
  aoPose: ['idle', 0],
};

// ------------------------------------------------------------------ the painted pages
// Four 512 pages (together the 1024 atlas of the brief): the trunk and neck; the head, jaw and ears; the legs and
// tail; the tufts (alpha). The team channel marks the war paint on the shoulders.
const LAYER = {};
for (const page of ['trunk', 'head', 'legs']) LAYER[page] = A.layerName(page);
export const LAYERS_USED = LAYER;

// ------------------------------------------------------------------ skin weights from the rig's bones
// A bone's weight falls with the fourth power of the distance to its segment; each chain listens only to the bones
// of its own mass, so a foreleg never follows the neck.
function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9, t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
function weigher(names, bias = {}) {
  return (x, y, z) => {
    const p = [x, y, z], w = [];
    for (const n of names) { const b = BONE[n], d = segDist(p, b.head, b.tail) + 0.014; w.push([n, (bias[n] || 1) / (d * d * d * d)]); }
    w.sort((a, b) => b[1] - a[1]);
    const o = {}; for (const [n, v] of w.slice(0, 4)) o[n] = v;
    return o;
  };
}
// the trunk follows the shoulder blades and thighs a little at its sides (so the leg tops never poke through in the
// gallop), and its underside in the middle hangs on the belly bone (it breathes and swings)
const bodyW = weigher(['pelvis', 'spineH', 'spineF', 'chest', 'neck0', 'neck1', 'scapL', 'scapR', 'femL', 'femR'], { scapL: 0.35, scapR: 0.35, femL: 0.35, femR: 0.35 });
// the head takes over from the neck from two rings before the skull to just past its back (by place along the chain, not by distance:
// the skull's back would otherwise follow the neck and the head turn under it, a step at the nape)
const NAPE = [(A.HEAD_AT - 2.5) / (CHAINS.main.length - 1), (A.HEAD_AT + 1.2) / (CHAINS.main.length - 1)];
const mainW = (x, y, z, s) => {
  const k = s === undefined ? (z > 0.3 ? 1 : 0) : Math.max(0, Math.min(1, (s - NAPE[0]) / (NAPE[1] - NAPE[0])));
  const h = k * k * (3 - 2 * k); if (h >= 1) return { head: 1 };
  const o = bodyW(x, y, z); if (h <= 0) return o;
  let sum = 0; for (const n in o) sum += o[n];
  const out = {}; for (const n in o) out[n] = o[n] * (1 - h); out.head = (out.head || 0) + sum * h;
  // at most four bones: drop the weakest
  const e = Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 4); return Object.fromEntries(e);
};
const W = {
  main: (x, y, z, s) => {
    const o = mainW(x, y, z, s), k = 0.6 * Math.max(0, Math.min(1, (0.36 - y) / 0.06)) * Math.max(0, 1 - Math.abs(z + 0.06) / 0.14);
    if (k <= 0) return o;
    let sum = 0; for (const n in o) sum += o[n];
    const out = {}; for (const n in o) out[n] = o[n] * (1 - k); out.belly = sum * k;
    return out;
  },
  jaw: () => ({ jaw: 1 }),
  tail: weigher(['pelvis', 'tail0', 'tail1', 'tail2', 'tail3']),
};
for (const s of ['L', 'R']) {
  W['fore' + s] = weigher(['chest', 'scap' + s, 'hum' + s, 'rad' + s, 'metaF' + s, 'toeF' + s], { chest: 0.4 });
  W['hind' + s] = weigher(['pelvis', 'fem' + s, 'tib' + s, 'metaH' + s, 'toeH' + s], { pelvis: 0.4 });
  W['ear' + s] = weigher(['head', 'ear' + s], { head: 0.5 });
}

// ------------------------------------------------------------------ the loft
// One island of a chain: rows along s, cols round; the column at the seam is doubled for its UV. mirror: the right
// side's copy of a chain drawn for the left (x turned over, the winding too, the same pixels of the atlas).
function loft(K, isl, rows, cols, mat, weights, o = {}) {
  const T = K.THREE, ch = CHAINS[isl.chain], pos = [], nor = [], uv = [], idx = [], ss = [], mir = o.mirror ? -1 : 1;
  for (let j = 0; j <= rows; j++) {
    const s = isl.s[0] + (isl.s[1] - isl.s[0]) * j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, q = A.surf(ch, s, A.angleOf(u)), t = A.uvOf(isl, s, u);
      pos.push(q.p[0] * mir, q.p[1], q.p[2]); nor.push(q.n[0] * mir, q.n[1], q.n[2]); uv.push(t[0], t[1]); ss.push(s);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    if (mir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData.keepNormals = true;
  K.skin(g, mat, (i, x, y, z) => weights(x, y, z, ss[i]), { label: 'wolf.' + (o.label || isl.chain) });
}

// ------------------------------------------------------------------ the tufts
// A tuft is one card (two at LOD 0 for the big ones, crossed) rooted just under the skin, leaning out of it along the
// fur's flow and lit with the body's normal at its root, so it reads as the coat breaking the outline, not as a leaf.
function tufts(K, list, mat, lod) {
  const T = K.THREE;
  for (const tf of list) {
    const ch = CHAINS[tf.chain], q = A.surf(ch, tf.s, tf.a), cell = TUFTS[tf.sprite], mir = tf.mirror ? -1 : 1;
    const n = q.n, fl = A.flow(tf.part || tf.chain, q.p, q.n, q.t);
    // the card's long axis: along the flow, lifted out of the skin by `lift` (0 lies flat, 1 stands straight out)
    const lift = tf.lift === undefined ? 0.45 : tf.lift;
    let ax = [fl[0] * (1 - lift) + n[0] * lift, fl[1] * (1 - lift) + n[1] * lift, fl[2] * (1 - lift) + n[2] * lift];
    if (tf.dir) ax = tf.dir;
    const al = Math.hypot(...ax); ax = ax.map((v) => v / al);
    const planes = tf.cross && lod <= 0 ? 2 : 1, pos = [], nor = [], uv = [], idx = [];
    for (let k = 0; k < planes; k++) {
      // the card's width: across the flow in the skin's plane, or (the crossed one) along the normal
      let wv = k === 0 ? [ax[1] * n[2] - ax[2] * n[1], ax[2] * n[0] - ax[0] * n[2], ax[0] * n[1] - ax[1] * n[0]] : n;
      const wl = Math.hypot(...wv) || 1; wv = wv.map((v) => v / wl);
      const root = q.p.map((v, i) => v - n[i] * 0.006), L = tf.len, Wd = tf.wid, b = pos.length / 3;
      const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]], cuv = [[cell[0], 1 - cell[3]], [cell[2], 1 - cell[3]], [cell[2], 1 - cell[1]], [cell[0], 1 - cell[1]]];
      corners.forEach(([w, h], ci) => {
        const p = [0, 1, 2].map((i) => root[i] + wv[i] * w * Wd * (1 - 0.3 * h) + ax[i] * h * L);
        pos.push(p[0] * mir, p[1], p[2]); nor.push(n[0] * mir, n[1], n[2]); uv.push(cuv[ci][0], cuv[ci][1]);
      });
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.userData.keepNormals = true;
    const wf = tf.mirror ? W[tf.w.replace('L', 'R')] || W[tf.w] : W[tf.w];
    // tinted with the coat where it grows (the sprites are neutral), a little lighter: the tips catch the light
    const cc = A.coat(tf.part || tf.chain, q.p, q.n, tf.s, tf.a).c.map((v) => Math.min(1, v * (tf.light || 1.12)));
    const hex = (Math.round(cc[0] * 255) << 16) | (Math.round(cc[1] * 255) << 8) | Math.round(cc[2] * 255);
    K.skin(g, mat, (i, x, y, z) => wf(x, y, z), { label: 'wolf.tufts', shadow: lod <= 0, color: hex });
  }
}
// where the tufts stand (on the left; the paired ones are mirrored). s along the chain, a round it (-PI/2 under,
// 0 the left side, PI/2 the top)
function tuftList(lod) {
  const out = [], both = (t) => { out.push(t); out.push(Object.assign({}, t, { mirror: true })); };
  const n = (a, b, c) => (lod <= 0 ? a : lod === 1 ? b : c);
  const mainS = (k) => k / (CHAINS.main.length - 1);
  // the mane: one continuous crest of overlapping clumps along the spine from the nape to behind the withers, lying
  // back, silver-grey (a pale ridge from above, standing out of the dark cape)
  const nm = n(12, 7, 4);
  for (let i = 0; i < nm; i++) {
    const k = 11.6 - i * (5.8 / (nm - 1)), sz = 1 - 0.3 * i / nm;
    out.push({ chain: 'main', part: 'main', s: mainS(k), a: PI / 2 + (i % 2 ? 0.12 : -0.12), sprite: i % 2 ? 'dark' : 'dark2', len: 0.085 * sz, wid: 0.08 * sz, lift: 0.25, w: 'main', light: 1.3 });
  }
  // the ruff: pale clumps round the sides and throat of the neck, sweeping back over the join of the head and neck
  const nr = n(4, 3, 2);
  for (let i = 0; i < nr; i++) both({ chain: 'main', part: 'main', s: mainS(10.6 - i * 0.5), a: -0.95 + i * (1.6 / Math.max(1, nr - 1)), sprite: i % 2 ? 'pale' : 'pale2', len: 0.08, wid: 0.08, lift: 0.22, w: 'main' });
  if (lod <= 1) out.push({ chain: 'main', part: 'main', s: mainS(9.0), a: -PI / 2, sprite: 'pale', len: 0.08, wid: 0.08, lift: 0.3, w: 'main' });
  // the cheek ruffs: flaring wide and back behind the jaw, so that from the front the head is a wide wedge
  for (let i = 0; i < n(3, 2, 1); i++) both({ chain: 'main', part: 'head', s: A.headS(-0.02 + i * 0.06), a: -0.5 + i * 0.22, sprite: i % 2 ? 'pale2' : 'pale', len: 0.048 - i * 0.006, wid: 0.045, dir: [0.55, -0.25 + i * 0.1, -0.8], w: 'main' });
  // elbows and hocks: a feather of hair at the back of each; breeches at the back of the thighs
  if (lod <= 1) {
    both({ chain: 'fore', s: 0.3, a: -PI / 2, sprite: 'grey', len: 0.045, wid: 0.045, lift: 0.4, w: 'foreL' });
    both({ chain: 'hind', s: 0.52, a: -PI / 2, sprite: 'grey2', len: 0.04, wid: 0.04, lift: 0.4, w: 'hindL' });
    both({ chain: 'hind', s: 0.17, a: -PI / 2 + 0.4, sprite: 'grey', len: 0.065, wid: 0.065, lift: 0.25, w: 'hindL' });
  }
  // the tail's brush: clumps all round it, the dark tip a crown of its own (the chain runs from the tip)
  const nt = n(6, 4, 2);
  for (let i = 0; i < nt; i++) {
    const s = 0.1 + 0.7 * i / Math.max(1, nt - 1);
    for (const a of lod <= 0 ? [-0.5, PI / 2, PI + 0.5] : [0, PI]) out.push({ chain: 'tail', part: 'tail', s, a, sprite: s < 0.3 ? 'tip' : 'tail', len: 0.085, wid: 0.075, lift: 0.2, w: 'tail' });
  }
  return out;
}

// ------------------------------------------------------------------ the ears and eyes
// An ear: a tall cupped triangle on the corner of the skull (A.EAR), its front hollow (the middle set back from the
// edges), a leather thickness with a rim between the faces; all on the ear bone, so it turns with the mood.
function ear(K, side, mat, lod) {
  const T = K.THREE, E = A.EAR, mir = side === 'R' ? -1 : 1, rows = lod <= 0 ? 6 : lod === 1 ? 4 : 2, cols = lod <= 0 ? 6 : lod === 1 ? 4 : 2;
  const fwd = [0.34, 0, 0.94], d = E.dir, sideV = (() => { const c = [d[1] * fwd[2] - d[2] * fwd[1], d[2] * fwd[0] - d[0] * fwd[2], d[0] * fwd[1] - d[1] * fwd[0]]; const l = Math.hypot(...c); return c.map((v) => v / l); })();
  const back = [sideV[1] * d[2] - sideV[2] * d[1], sideV[2] * d[0] - sideV[0] * d[2], sideV[0] * d[1] - sideV[1] * d[0]].map((v) => -v);
  const isl = ISLANDS.ear.rect, U = (f, u) => [isl[0] + (isl[2] - isl[0]) * (f ? u * 0.5 : 0.5 + u * 0.5)], V = (v) => 1 - (isl[3] - (isl[3] - isl[1]) * v);
  const pos = [], nor = [], uv = [], idx = [];
  const put = (p, n, u, v) => { pos.push(p[0] * mir, p[1], p[2]); nor.push(n[0] * mir, n[1], n[2]); uv.push(u, v); return pos.length / 3 - 1; };
  const at = (u, v, face) => {   // u -1..1 across, v 0..1 up
    const hw = E.w * Math.pow(1 - v, 0.85), cup = E.cup * (1 - u * u) * (1 - 0.6 * v), th = face ? 0 : E.thick * (1 - 0.7 * v);
    return [0, 1, 2].map((i) => E.base[i] + d[i] * E.h * v + sideV[i] * u * hw + back[i] * (cup + th));
  };
  const grid = (face) => {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols * 2 - 1, v = j / rows, p = at(u, v, face);
      // the front faces forward and a little in to the hollow; the back faces back
      const n = face ? [-back[0] - sideV[0] * u * 0.4, -back[1], -back[2] - sideV[2] * u * 0.4] : back;
      put(p, n, U(face, i / cols)[0], V(v));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = base + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, e = c + 1;
      if ((face ? 1 : -1) * mir > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e);
    }
    return base;
  };
  const f0 = grid(true), b0 = grid(false);
  // the rim: the two side edges joined (dark, from the rim of either face's paint)
  for (const i of [0, cols]) for (let j = 0; j < rows; j++) {
    const a = f0 + j * (cols + 1) + i, b = f0 + (j + 1) * (cols + 1) + i, c = b0 + j * (cols + 1) + i, e = b0 + (j + 1) * (cols + 1) + i;
    if ((i === 0 ? 1 : -1) * mir > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData.keepNormals = true;
  K.skin(g, mat, () => ({ ['ear' + side]: 1 }), { label: 'wolf.ears' });
}
// An eye: an amber dome set in the painted socket, looking ahead, a round black pupil on it and (at LOD 0) a speck
// of a catch-light; 1.5 times nature, so it reads at the game's distance
function eye(K, side, lod) {
  const T = K.THREE, E = A.EYE, mir = side === 'R' ? -1 : 1, d = new T.Vector3(E.d[0] * mir, E.d[1], E.d[2]);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), d), at = (k) => [E.p[0] * mir + d.x * k, E.p[1] + d.y * k, E.p[2] + d.z * k];
  const seg = lod <= 0 ? [12, 8] : lod === 1 ? [8, 5] : [5, 3];
  const amber = K.M.custom({ name: 'wolf.eye', color: 0xe9a43a, rough: 0.18, grime: 0, ao: 0.3, emissive: 0x6a3a08, glow: 0.15, night: 0.5 });
  const black = K.M.custom({ name: 'wolf.pupil', color: 0x070605, rough: 0.12, grime: 0, ao: 0.3 });
  K.mesh(new T.SphereGeometry(0.0155, seg[0], seg[1]), amber, { bone: 'head', space: 'model', pos: at(-0.009), q, scale: [1, 1, 0.55], label: 'wolf.eyes' });
  K.mesh(new T.SphereGeometry(0.0075, seg[0], seg[1]), black, { bone: 'head', space: 'model', pos: at(-0.0005), q, scale: [1, 1, 0.45], label: 'wolf.eyes' });
  if (lod <= 0) {
    const glint = K.M.custom({ name: 'wolf.glint', color: 0xffffff, emissive: 0xffffff, glow: 0.8, night: 0.8, grime: 0, ao: 0 });
    K.mesh(new T.SphereGeometry(0.0025, 5, 3), glint, { bone: 'head', space: 'model', pos: [at(0.0015)[0], at(0.0015)[1] + 0.0045, at(0.0015)[2]], label: 'wolf.eyes', shadow: false });
  }
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const L = Math.max(0, lod), Lq = (a, b, c) => (L <= 0 ? a : L === 1 ? b : c);
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  for (const page of ['trunk', 'head', 'legs']) K.layer(LAYER[page], { albedo: A.paintAlbedo(page), team: A.paintTeam(page) });
  K.layer(A.layerName('tufts'), { albedo: A.paintTufts, alpha: true });
  const coat = (page) => K.M.custom({ name: 'wolf.' + page, color: 0xffffff, rough: 0.92, layer: LAYER[page], team: 1, sheen: 0.35, grime: 0.25 });
  const mTrunk = coat('trunk'), mHead = coat('head'), mLegs = coat('legs');
  const mTuft = K.M.custom({ name: 'wolf.tuft', color: 0xffffff, rough: 0.95, layer: A.layerName('tufts'), alpha: 'cutout', side: 'double', sheen: 0.35, grime: 0.2 });

  // the trunk and neck, the head (the same chain: their islands meet on one ring)
  loft(K, ISLANDS.trunk, Lq(26, 14, 8), Lq(18, 12, 7), mTrunk, W.main, { label: 'trunk' });
  loft(K, ISLANDS.head, Lq(16, 8, 5), Lq(18, 12, 7), mHead, W.main, { label: 'head' });
  loft(K, ISLANDS.jaw, Lq(5, 3, 2), Lq(10, 6, 4), mHead, W.jaw, { label: 'jaw' });
  for (const side of ['L', 'R']) {
    const m = side === 'R';
    ear(K, side, mHead, L);
    eye(K, side, L);
    loft(K, ISLANDS.fore, Lq(16, 9, 5), Lq(10, 7, 5), mLegs, W['fore' + side], { mirror: m, label: 'legs' });
    loft(K, ISLANDS.hind, Lq(18, 10, 6), Lq(10, 7, 5), mLegs, W['hind' + side], { mirror: m, label: 'legs' });
  }
  loft(K, ISLANDS.tail, Lq(8, 5, 3), Lq(8, 6, 4), mLegs, W.tail, { label: 'tail' });
  tufts(K, tuftList(L), mTuft, L);
}

// ------------------------------------------------------------------ pose: the rig's, onto the bones
export function pose(Pz, clip, phase) {
  const c = CL[clip] || CL.idle;
  const ph = c.hold !== undefined ? c.hold : c.from !== undefined ? ((c.from + phase) % 1 + 1) % 1 : c.reverse ? 1 - phase : phase;
  const res = QUAD.pose(c.rig, ph, QUAD.lungeAt(P, c.sp), Object.assign({ seed: c.seed || 0 }, c.o));
  for (const name in res) {
    const b = Pz.B[name], v = res[name]; if (!b) continue;
    if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
    if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
    if (v.s) { if (typeof v.s === 'number') b.scale.multiplyScalar(v.s); else b.scale.set(b.scale.x * v.s[0], b.scale.y * v.s[1], b.scale.z * v.s[2]); }
    // the turn in place's yaw belongs to the instance's facing (the engine turns it by clip.turn): keep the swing
    if (clip === 'turn_l' && name === 'root' && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; q.multiply(new Pz.K.THREE.Quaternion(0, -q.y / n, 0, q.w / n)); }
  }
}
