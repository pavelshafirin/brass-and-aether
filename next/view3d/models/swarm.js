// The Stinger Swarm of the Verdant Court (view3d/roster/court.md, U13): nine big hornets (Vespa crabro, or a larger fey cousin) as one unit, a ball of them
// sharing the cloud's motion (view3d/anim/winged.js, the swarm rig with p.cloud: three layers by height, the ball
// breathing and a gust rippling through it, each hornet darting round its own place; a teardrop along its course in
// flight; the attack a dive of the whole ball as a spear, front first, the stings thrust at the end). Each hornet: a
// big wide dull-ochre head, wide-set eyes and heavy mandibles that open for the sting, a matt chestnut and black
// thorax, a thread of a waist, a long pointed gaster of telescoping glossy rings, brown grading to dull yellow with
// narrow dark bands, its last two rings dipped in the owner's colour (insects have no harness), a visible sting,
// jointed legs (the front pairs tucked, the hind pair trailing), the wings as two faint amber fans, and a small
// ribbon in the owner's colour tied at the waist (the dipped tail alone is too small to read at the game camera).
import * as W from '../anim/winged.js';
import * as BM from '../anim/bird_model.js';

export function make(PN) {
const P0 = W.PRESETS[PN], SK = W.skeleton(PN), FLY = P0.alt, N = P0.n;
// (each hornet is modelled at the first cut's size, 0.16 long, on a skeleton of that size, and scaled up about its
// centre to the rig's: everything modelled scales together, and lands on the rig's bones, whose places along the
// hornet are proportional to its length)
const L = 0.16, SPAN = 0.2, G = P0.len / L, SKG = W.skeleton(Object.assign({}, P0, { len: L, span: SPAN }));
const ci = (c) => W.clipInfo(c, P0);
const meta = {
  id: PN, name: 'Stinger Swarm', kind: 'unit', faction: 'court', class: 'medium', radius: 0.4, height: 0.45,
  speed: 4.4, fly: FLY,
  // (rates set by the bake error, `node dev/anim_winged.js bake`: each keeps every hornet within 7% of the cloud's
  // size of where the rig puts it; the dive and the fall need the high rates)
  clips: {
    idle: { dur: ci('idle').dur, loop: true, fps: 12 },
    fly: { dur: ci('flap').dur, loop: true, fps: 12 },
    attack: { dur: ci('attack').dur, loop: true, fps: 40, hit: 0 },
    hit: { dur: ci('hit').dur, loop: false, fps: 20 },
    death: { dur: ci('death').dur, loop: false, fps: 60 },
  },
};
const CLIP = { idle: 'idle', fly: 'flap', attack: 'attack', hit: 'hit', death: 'death' };
const { H, T } = BM.joints(SKG), HR = BM.joints(SK).H, { add, sub, lerp3, len } = BM.V3;

// the wing layer: left half the blur fan (a sector seen face on: streaks from the root, thick at the two edges),
// right half one wing's membrane (clear with dark veins)
function paintWings(ctx, S, mode) {
  ctx.clearRect(0, 0, S, S);
  const cx = 0.02 * S, cy = 0.5 * S, R = 0.47 * S;
  // a translucent fan: thin in the middle of the stroke, dense at its two ends (where a real wing dwells at each
  // reversal), a few faint streaks, soft toward the root and the rim
  const n = 90;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, a0 = (t0 - 0.5) * (Math.PI * 2 / 3), a1 = (t1 - 0.5) * (Math.PI * 2 / 3), edge = Math.pow(Math.abs((t0 + t1) / 2 - 0.5) * 2, 4);
    const al = (0.12 + 0.4 * edge) * (0.85 + 0.3 * ((i * 7919) % 13) / 13);   // (a pale blur that shows the ball's shape on any ground)
    const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    const col = mode === 'team' ? '255,255,255' : '246,236,212';
    g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(0.3, 'rgba(' + col + ',' + al + ')'); g.addColorStop(0.9, 'rgba(' + col + ',' + al + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1 + 0.005); ctx.closePath(); ctx.fill();
  }
  if (mode === 'team') return;
  // the membrane
  const ox = 0.5 * S;
  ctx.fillStyle = 'rgba(214,160,70,0.42)'; ctx.beginPath(); ctx.moveTo(ox + 0.02 * S, 0.5 * S); ctx.bezierCurveTo(ox + 0.15 * S, 0.3 * S, ox + 0.4 * S, 0.3 * S, ox + 0.48 * S, 0.42 * S); ctx.bezierCurveTo(ox + 0.45 * S, 0.6 * S, ox + 0.2 * S, 0.62 * S, ox + 0.02 * S, 0.54 * S); ctx.fill();
  ctx.strokeStyle = 'rgba(60,34,12,0.95)'; ctx.lineWidth = S * 0.005;
  for (const [a, b, c, d] of [[0.02, 0.5, 0.46, 0.42], [0.02, 0.52, 0.34, 0.58], [0.1, 0.46, 0.3, 0.36], [0.2, 0.48, 0.4, 0.52]]) { ctx.beginPath(); ctx.moveTo(ox + a * S, b * S); ctx.lineTo(ox + c * S, d * S); ctx.stroke(); }
}
// a flat sector (the blur) or a quad (the membrane) in the plane of x (out along the stroke bone) and z
function fan(K, o, s, r, n, u0) {
  const pos = [...o], uv = [u0 + 0.02, 0.5], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * (Math.PI * 2 / 3);
    pos.push(o[0] + Math.cos(a) * r * s, o[1], o[2] + Math.sin(a) * r); uv.push(u0 + 0.02 + Math.cos(a) * 0.47, 0.5 + Math.sin(a) * 0.47);
    if (i) idx.push(0, i, i + 1);
  }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
function quad(K, o, s, w, h) {
  const p = [[0, -h / 2], [w, -h / 2], [w, h / 2], [0, h / 2]].map(([x, z]) => [o[0] + x * s, o[1], o[2] + z]);
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute([0.5, 0.62, 1, 0.62, 1, 0.38, 0.5, 0.38], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals(); return g;
}

function build(K, { lod }) {
  const M = K.M, S = (n, min) => K.seg(n, min);
  BM.bones(K, SK, HR);
  // the real animal's colours: a dull ochre head, a chestnut-brown and black thorax of fine matt hair, the gaster
  // brown at its base grading to dull yellow, narrow dark wavy bands at the rings' edges; the chitin glossy (hard
  // highlights on the head and the gaster), the thorax matt
  const face = M.custom({ name: 'swarm.face', color: 0x9a7634, rough: 0.28, layer: 'rough', bump: 0.2 });
  const black = M.custom({ name: 'swarm.black', color: 0x1c120a, rough: 0.3, layer: 'rough', bump: 0.2 });
  const brown = M.custom({ name: 'swarm.thorax', color: 0x3a1e10, rough: 0.85, layer: 'fur', bump: 1.0 });
  const rust = M.custom({ name: 'swarm.chestnut', color: 0x6e3418, rough: 0.6, layer: 'fur', bump: 0.6 });
  const legM = M.custom({ name: 'swarm.leg', color: 0x5a2c14, rough: 0.4, layer: 'rough', bump: 0.2 });
  const gast = [0x5e2e16, 0x7a4a1e, 0x9a7630, 0xa88634, 0xae8c38].map((c, k) => M.custom({ name: 'swarm.gaster' + k, color: c, rough: 0.25, layer: 'rough', bump: 0.2 }));
  const eyeM = M.custom({ name: 'swarm.eye', color: 0x22140c, rough: 0.15 });
  const dyed = M.custom({ name: 'swarm.band', color: 0xffffff, team: 1, rough: 0.3 });
  const lay = K.layer('swarm.wings', { albedo: (c, S) => paintWings(c, S, 'albedo'), team: (c, S) => paintWings(c, S, 'team'), alpha: true });
  // (the blur is the one blended part: a cut-out fan reads as straws, not a blur. It shimmers in the owner's colour,
  // a fey glamour on the wings: from above the pale fans are most of what the camera sees of the swarm, and with the
  // ribbons alone the cloud showed no owner at the game camera)
  const blur = M.custom({ name: 'swarm.blur', color: 0xffffff, layer: lay, alpha: 'blend', side: 'double', team: 0.85, rough: 0.3, grime: 0, ao: 0 });
  const memb = blur;   // (the resting membrane is see-through amber with dark veins: blended with the blur)
  const ell = (r, sx, sy, sz, w, h) => { const g = K.ball(r, w, h); g.scale(sx, sy, sz); return g; };
  const nH = N;
  for (let i = 0; i < nH; i++) {
    const hb = 'h' + i, gb = hb + 'g', c = H(hb), at = (d) => add(c, d);
    // (the nine are not clones: each a little bigger or smaller and lighter or darker)
    const sz = [1, 0.92, 1.08, 0.96, 1.04, 0.9, 1.1, 0.98, 1.02, 0.94, 1.06, 1][i % 12], tone = [0xffffff, 0xf0e8e0, 0xfff4ea, 0xe8dcd0, 0xfffaf4, 0xf4ece4, 0xe0d4c8, 0xfff0e0, 0xf8f0e8][i % 9];
    const mesh0 = K.mesh;
    K.mesh = (g, m, o) => { const p = (o && o.pos) || [0, 0, 0]; g = g.clone(); if (o && (o.pos || o.rot || o.q)) { g.applyMatrix4(K.xform(o)); } g.translate(-c[0], -c[1], -c[2]); g.scale(sz * G, sz * G, sz * G); g.translate(c[0], c[1], c[2]); void p; return mesh0.call(K, g, m, { bone: o.bone, space: 'model', shadow: o.shadow, color: m === blur || m === dyed ? undefined : tone }); };
    if (lod === 2) {
      // a spindle of body and one blur card
      K.mesh(K.loft([{ p: at([0, 0, L * 0.4]), rx: 0.012, ry: 0.012 }, { p: at([0, 0, 0]), rx: 0.022, ry: 0.022 }, { p: at([0, -0.01, -L * 0.5]), rx: 0.004, ry: 0.004 }], { seg: 4 }), gast[2], { bone: hb, space: 'model' });
      K.mesh(fan(K, H(hb + 'wL'), 1, SPAN * 0.5, 2, 0), blur, { bone: hb + 'wL', space: 'model', shadow: false });
      K.mesh(fan(K, H(hb + 'wR'), -1, SPAN * 0.5, 2, 0), blur, { bone: hb + 'wR', space: 'model', shadow: false });
      K.mesh = mesh0; continue;
    }
    // the head: big and wide, dull ochre, the compound eyes wide-set on its sides (dark, notched like a C), heavy
    // mandibles on their own bones (they open for the sting), elbowed antennae
    const hc = at([0, 0.004, L * 0.31]), hm = (S2) => hb + 'm' + S2;
    K.mesh(ell(0.023, 1.15, 1.0, 0.75, S(10, 6), S(7, 4)), face, { bone: hb, space: 'model', pos: hc });
    if (lod === 0) K.mesh(ell(0.017, 1.3, 0.6, 0.8, 6, 3), rust, { bone: hb, space: 'model', pos: add(hc, [0, 0.014, -0.006]) });
    for (const s of [1, -1]) {
      K.mesh(ell(0.012, 0.55, 1.55, 1.05, S(7, 4), S(5, 3)), eyeM, { bone: hb, space: 'model', pos: add(hc, [0.0255 * s, 0.004, 0.0]) });
      K.mesh(K.cone(0.0065, 0.022, S(5, 3)), lod === 0 ? legM : black, { bone: hm(s > 0 ? 'L' : 'R'), space: 'model', pos: add(hc, [0.01 * s, -0.019, 0.012]), rot: [2.0, 0, 0.55 * s] });
      if (lod === 0) {
        const a0 = add(hc, [0.008 * s, 0.014, 0.014]), a1 = add(a0, [0.006 * s, 0.02, 0.006]), a2 = add(a1, [0.016 * s, 0.006, 0.036]);
        K.mesh(K.tube([a0, a1, a2], 0.0022, { seg: 3, radial: 3 }), black, { bone: hb, space: 'model' });
      }
    }
    // the thorax: black and chestnut, matt with fine hair; the waist behind it a true thread
    K.mesh(ell(0.025, 1, 0.95, 1.3, S(9, 5), S(6, 4)), brown, { bone: hb, space: 'model', pos: at([0, 0.002, L * 0.06]) });
    if (lod === 0) for (const s of [1, -1]) K.mesh(ell(0.009, 1, 0.45, 1.7, 5, 3), rust, { bone: hb, space: 'model', pos: at([0.011 * s, 0.022, L * 0.07]) });
    const g0 = H(gb), g1 = T(gb), gl = (k) => lerp3(g0, g1, k);
    K.mesh(K.cyl(0.0024, 0.0024, 0.02, 3), black, { bone: gb, space: 'model', pos: gl(-0.04), q: K.qUp(sub(g1, g0)) });
    // a small ribbon in the owner's colour tied at the waist, its two ends streaming back: the dipped tail alone is a
    // few pixels at the game camera, the knot and ends catch the eye on every body of the cloud
    if (lod < 2) {
      const w0 = gl(0.03);
      K.mesh(K.cyl(0.0095, 0.0095, 0.008, S(6, 4)), dyed, { bone: gb, space: 'model', pos: w0, q: K.qUp(sub(g1, g0)) });
      // (the ends lie over the top of the gaster, where the camera above sees them)
      if (lod === 0) for (const s of [1, -1]) {
        const k0 = add(w0, [0.004 * s, 0.009, 0]), t1 = add(gl(0.16), [0.007 * s, 0.021, 0]), t2 = add(gl(0.3), [0.012 * s, 0.026, 0]);
        K.mesh(K.tube([k0, t1, t2], 0.003, { seg: 2, radial: 3 }), dyed, { bone: gb, space: 'model' });
      }
    }
    // the gaster: long, pointed, telescoping rings (each ring's front tucked under the one before, a narrow dark band
    // at its back edge), brown at the base grading to dull yellow; the owner's colour only on the last two rings
    // before the sting (a dipped tail); the sting at the tip
    const rings = [[0.0, 0.13, 0.008, 0.02], [0.11, 0.3, 0.019, 0.026], [0.27, 0.46, 0.025, 0.026], [0.43, 0.61, 0.025, 0.022], [0.58, 0.76, 0.022, 0.016], [0.73, 0.89, 0.016, 0.009], [0.86, 1.0, 0.009, 0.0025]];
    const ringM = [gast[0], gast[1], gast[2], gast[3], gast[4], dyed, dyed], seg = S(6, 4);
    if (lod < 2) rings.forEach(([k0, k1, r0, r1], j) => {
      K.mesh(K.loft([{ p: gl(k0), rx: r0, ry: r0 * 0.9 }, { p: gl((k0 + k1) / 2), rx: (r0 + r1) / 2 * 1.06, ry: (r0 + r1) / 2 * 0.95 }, { p: gl(k1), rx: r1, ry: r1 * 0.9 }], { seg, caps: j === rings.length - 1 }), ringM[j], { bone: gb, space: 'model' });
      // (the dark band: a thin ring at the back edge)
      if (lod === 0 && j > 0 && j < 5) K.mesh(K.loft([{ p: gl(k1 - 0.025), rx: r1 * 1.07, ry: r1 * 0.97 }, { p: gl(k1), rx: r1 * 1.02, ry: r1 * 0.92 }], { seg, caps: false }), black, { bone: gb, space: 'model' });
    });
    K.mesh(K.cone(0.0024, 0.026, 3), black, { bone: gb, space: 'model', pos: gl(1.06), q: K.qUp(sub(g1, g0)) });
    // legs with joints (coxa, femur, tibia, a hooked tarsus), held as a flying hornet holds them: the front two pairs
    // folded forward under the thorax, the hind pair trailing back and down
    if (lod === 0) for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
      const hind = k === 2, cx = at([0.01 * s, -0.016, L * (0.12 - 0.08 * k)]);
      const fe = add(cx, hind ? [0.018 * s, -0.012, -0.016] : [0.014 * s, -0.014, 0.004]);
      const ti = add(fe, hind ? [0.006 * s, -0.024, -0.04] : [-0.004 * s, -0.008, 0.02 - 0.006 * k]);
      const ta = add(ti, hind ? [0.002 * s, -0.012, -0.026] : [-0.002 * s, -0.008, 0.01]), hook = add(ta, [0, -0.005, hind ? -0.003 : 0.004]);
      // (three segments drawn: the femur from the coxa under the thorax, the tibia, the tarsus bent to its hook)
      for (const [p0, p1, r] of [[cx, fe, 0.0028], [fe, ti, 0.0024], [ti, hook, 0.0017]]) K.mesh(K.cyl(r, r * 0.85, len(sub(p1, p0)), 3), legM, { bone: hb, space: 'model', pos: lerp3(p0, p1, 0.5), q: K.qUp(sub(p1, p0)) });
    }
    // the wings: the blur fans, and at LOD 0 a faint membrane at one point of each stroke
    for (const [Sd, s] of [['L', 1], ['R', -1]]) {
      const wb = hb + 'w' + Sd, o = H(wb);
      K.mesh(fan(K, o, s, SPAN * 0.45, lod === 0 ? 6 : 3, 0), blur, { bone: wb, space: 'model', shadow: false });
      if (lod === 0) K.mesh(quad(K, add(o, [0, 0.002, 0]), s, SPAN * 0.5, SPAN * 0.22), memb, { bone: wb, space: 'model', shadow: false });
    }
    K.mesh = mesh0;
  }
  return { data: {} };
}

function pose(P, clip, phase, o) {
  BM.birdPose(P, W.pose(CLIP[clip] || 'idle', phase, PN, { seed: (o && o.seed) || 0, alt: FLY }), (o && o.data) || P.data || {}, { fly: FLY, pmap: [], smap: [] });
}
return { meta, build, pose };
}
// (written out, not destructured: the bakery finds a kind's model by the text "export const meta" in its file, and a
// destructured export left the Swarm drawn as a stand-in)
const M = make('swarm');
export const meta = M.meta, build = M.build, pose = M.pose;
