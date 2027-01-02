// The Stinger Swarm of the Verdant Court (view3d/roster/court.md, U13): a living cloud of sixty-four small stinging insects
// as one unit (view3d/anim/winged.js, the swarm rig with p.cloud and p.mini: three layers by height, the ball breathing
// and a gust rippling through it, each insect darting and weaving round its own place; drawn out to a comet along its
// course in flight, drawn in tight over its prey to attack, a stream of them diving at each sting). [beasts8] The owner,
// 30 Dec: "stinger swarm wasps are way to big, we dont need to dispaly the whole swarm, it cam be small silluets or even
// dots": nine big hornets (0.44 long, a soldier's forearm) became forty-eight insects 0.1 drawn, each a small dark
// silhouette (head, thorax, a thread of a waist and a pointed amber-dark gaster: one loft) with a faint blur of wings
// either side, the blur tinted in the owner's colour (the one thing of the cloud that carries it). At the game camera
// they are specks: the cloud reads by its numbers, its motion and its shadow, a dappled patch of specks on the ground.
import * as W from '../anim/winged.js';
import * as BM from '../anim/bird_model.js';

export function make(PN) {
const P0 = W.PRESETS[PN], SK = W.skeleton(PN), FLY = P0.alt, N = P0.n;
// (each insect modelled at the rig's length, on its one bone)
const L = P0.len;
const ci = (c) => W.clipInfo(c, P0);
const meta = {
  id: PN, name: 'Stinger Swarm', kind: 'unit', faction: 'court', class: 'medium', radius: 0.4, height: 0.45,
  speed: 4.4, fly: FLY,
  // (its picture: cropped to the cloud's dense core, a dark knot with the nearest wasps large in front;
  // view3d/portraits.html)
  portrait: { clip: 'idle', ph: 0.3, zoom: 1.6 },
  // (rates set by the bake error, `node dev/anim_winged.js bake`: each keeps every insect within 7% of the cloud's
  // size of where the rig puts it; the dive and the fall need the high rates)
  clips: {
    idle: { dur: ci('idle').dur, loop: true, fps: 12 },
    fly: { dur: ci('flap').dur, loop: true, fps: 15 },
    attack: { dur: ci('attack').dur, loop: true, fps: 40, hit: 0 },
    hit: { dur: ci('hit').dur, loop: false, fps: 30 },
    death: { dur: ci('death').dur, loop: false, fps: 100 },
  },
};
const CLIP = { idle: 'idle', fly: 'flap', attack: 'attack', hit: 'hit', death: 'death' };
const { H } = BM.joints(SK), HR = H;

// the wing layer: the blur fan in its left half (a sector seen face on, thick at the two edges where a real wing
// dwells at each reversal)
function paintWings(ctx, S, mode) {
  ctx.clearRect(0, 0, S, S);
  const cx = 0.02 * S, cy = 0.5 * S, R = 0.47 * S;
  // a translucent fan: thin in the middle of the stroke, dense at its two ends (where a real wing dwells at each
  // reversal), a few faint streaks, soft toward the root and the rim
  const n = 90;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, a0 = (t0 - 0.5) * (Math.PI * 2 / 3), a1 = (t1 - 0.5) * (Math.PI * 2 / 3), edge = Math.pow(Math.abs((t0 + t1) / 2 - 0.5) * 2, 4);
    const al = (0.42 + 0.45 * edge) * (0.85 + 0.3 * ((i * 7919) % 13) / 13);   // (a pale blur: at the game camera each insect a pale fleck round a dark dot)
    const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    const col = mode === 'team' ? '255,255,255' : '246,236,212';
    g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(0.3, 'rgba(' + col + ',' + al + ')'); g.addColorStop(0.9, 'rgba(' + col + ',' + al + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1 + 0.005); ctx.closePath(); ctx.fill();
  }
}
// a wing blur either side: a sector of about 120 degrees (the stroke's sweep) out along x, lifted at dih radians (the
// wings beat above the back), n triangles round; uv on the blur's half of the wing page
function fanD(K, o, s, r, n, dih) {
  const pos = [...o], uv = [0.02, 0.5], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * (Math.PI * 2 / 3), dx = Math.cos(a) * r;
    pos.push(o[0] + dx * s, o[1] + dx * Math.tan(dih), o[2] + Math.sin(a) * r); uv.push(0.02 + Math.cos(a) * 0.47, 0.5 + Math.sin(a) * 0.47);
    if (i) idx.push(0, i, i + 1);
  }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// a closed tetrahedron from four points (a, b at the two ends, c, d either side, lifted): two faces seen from above
// make a diamond, two below close it; each face wound outward (the materials draw one side)
function tet(K, a, b, c, d) {
  const P = [a, b, c, d], idx = [], m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
  for (const f of [[0, 2, 3], [1, 3, 2], [0, 1, 2], [0, 3, 1]]) {
    const [p, q, r] = f.map((i) => P[i]), u = q.map((v, k) => v - p[k]), v = r.map((w, k) => w - p[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    idx.push(...(n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) + n[2] * (p[2] - m[2]) >= 0 ? f : [f[0], f[2], f[1]]));
  }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

function build(K, { lod }) {
  const M = K.M;
  BM.bones(K, SK, HR);
  // [beasts8, second pass] the lead, 30 Dec: at the game camera the first cloud was "a scatter of thin grey specks":
  // solid dark bodies, matt (a sheen read grey from above), with one band of amber across the gaster; the blur a
  // little denser and fully in the owner's colour, so friend and foe differ
  const body = M.custom({ name: 'swarm.body', color: 0x0e0704, rough: 0.75, layer: 'rough', bump: 0.1, grime: 0, ao: 0.2 });
  const gast = M.custom({ name: 'swarm.gaster', color: 0x24160a, rough: 0.6, layer: 'rough', bump: 0.1, grime: 0, ao: 0.2 });
  const band = M.custom({ name: 'swarm.band', color: 0xb8760e, rough: 0.45, layer: 'rough', bump: 0.1, grime: 0, ao: 0.2 });
  const lay = K.layer('swarm.wings.b8', { albedo: (c, S) => paintWings(c, S, 'albedo'), team: (c, S) => paintWings(c, S, 'team'), alpha: true });
  const blur = M.custom({ name: 'swarm.blur', color: 0xffffff, layer: lay, alpha: 'blend', side: 'double', team: 1, rough: 0.3, grime: 0, ao: 0 });
  // (per level: points round the body and the rings kept of the profile; the ends are points too fine to show a hole,
  // so no caps. About 64 triangles an insect close, 34 at the middle level, 10 at the far one (two closed
  // tetrahedra, the fore body and the gaster, and a blade of blur either side), sixty-four insects within the medium
  // class's budget at every level)
  const seg = [4, 3, 3][lod];
  for (let i = 0; i < N; i++) {
    const hb = 'h' + i, c = H(hb);
    // (no two alike: each a little bigger or smaller)
    const sz = [1, 0.9, 1.1, 0.95, 1.05, 0.85, 1.12, 0.97, 1.02, 0.92][i % 10] * L, at = (z, y = 0, x = 0) => [c[0] + x * sz, c[1] + y * sz, c[2] + z * sz];
    const ring = (z, y, r) => ({ p: at(z, y), r: r * sz });
    const opt = { bone: hb, space: 'model' };
    if (lod === 2) {
      // far: the fore body a dark diamond, the gaster an amber one, a single blade of blur either side
      K.mesh(tet(K, at(0.5, 0), at(0, 0.01), at(0.22, 0.16, 0.22), at(0.22, 0.16, -0.22)), body, opt);
      K.mesh(tet(K, at(0.02, 0), at(-0.64, -0.1), at(-0.24, 0.12, 0.22), at(-0.24, 0.12, -0.22)), band, opt);
      for (const s of [1, -1]) K.mesh(fanD(K, at(0.16, 0.18), s, 0.95 * sz, 1, 0.3), blur, { ...opt, shadow: false });
      continue;
    }
    // the fore body, head to waist: a round head, a narrow neck, the deep thorax, the waist a thread
    const F = [ring(0.5, 0, 0.06), ring(0.4, 0, 0.14), ring(0.29, 0, 0.1), ring(0.14, 0.01, 0.23), ring(0, 0.01, 0.06)];
    K.mesh(K.loft(lod === 0 ? F : [F[0], F[3], F[4]], { seg, caps: false }), body, opt);
    // the gaster: long and pointed, hanging a little, the sting at its tip; dark, a band of amber across its widest part
    const G0 = ring(0, 0, 0.06), G1 = ring(-0.14, -0.02, 0.21), G2 = ring(-0.3, -0.04, 0.22), G3 = ring(-0.62, -0.1, 0.015);
    K.mesh(K.loft([G0, G1], { seg, caps: false }), gast, opt);
    K.mesh(K.loft([G1, G2], { seg, caps: false }), band, opt);
    K.mesh(K.loft([G2, G3], { seg, caps: false }), gast, opt);
    // the wings' blur from the top of the thorax, lifted in a shallow V
    for (const s of [1, -1]) K.mesh(fanD(K, at(0.16, 0.18), s, 0.95 * sz, lod === 0 ? 4 : 2, 0.3), blur, { ...opt, shadow: false });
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
