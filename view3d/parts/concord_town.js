// Brass Concord parts: what every Concord building model shares beyond its walls and roofs. The damage variants (one
// list, so every building breaks at the same thresholds), the construction stager (bones that the `build` clip
// raises, hoists and strikes by progress, in the Concord's manner: footings, walls rising inside a scaffold, the roof
// last, the scaffold struck), a cheap scaffold screen for whole facades, and the rectangular brick block (four walls
// with their openings). See concord_core.js for the builder conventions; models/hall.js and the other core buildings
// use these.
import { part, mats } from './concord_core.js';
import { wall, banner } from './concord_build.js';
const PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------- damage
// The sheets' damage "levels" 1..4 as variants switched on by the instance's damage (1 - hp / maxhp). Parts that break
// take `variant: 'dmgN'` (shown from that level) or `unless: 'dmgN'` (the whole one, gone from that level). Put these
// first in meta.variants (DMG.concat(your own)).
export const DMG = [
  { name: 'dmg1', damage: [0.2, 1] }, { name: 'dmg2', damage: [0.4, 1] }, { name: 'dmg3', damage: [0.6, 1] }, { name: 'dmg4', damage: [0.8, 1] },
];
// the variant names to show a damage level in a picture (viewer's --variants)
export const dmgNames = (lvl) => DMG.slice(0, lvl).map((d) => d.name).join(',');

// ---------------------------------------------------------------- construction
// A stager records bones whose parts appear in the build clip (phase = progress 0..1) and how:
//   sink(name, ...)   the parts rise out of the ground over [a, b] (walls going up course by course: the ground hides
//                     what is not yet laid, so windows are never squashed)
//   grow(name, ...)   scale up in y from the bone's origin over [a, b] (a roof's pitch rising as it is slated)
//   hoist(name, ...)  lowered into place from h above over [a, b] (a tank, a boiler, a dome, the beam)
//   pop(name, ...)    rise out of the ground (scale y from the bone's origin) over [a, b] (trim, lamps, kit)
//   strike(name, ...) shown only while a <= progress < b, going up and coming down over 5% of the build at each end
//                     (scaffold, the site's footings and pallets)
// Outside the build clip every stage bone is at rest (the finished building) and every strike bone hidden.
// stager(K) -> { sink, grow, hoist, pop, strike, list }; pass list to stagePose(P, clip, phase, list) in pose().
export function stager(K) {
  const list = [];
  const mk = (mode) => (name, a, b, o = {}) => {
    K.bone(name, { parent: o.parent || 'root', pos: o.pos || [0, 0, 0] });
    list.push({ name, mode, a, b, h: o.h || 0, dy: o.dy || 0 });
    return name;
  };
  return { list, sink: mk('sink'), grow: mk('grow'), hoist: mk('hoist'), pop: mk('pop'), strike: mk('strike'), spread: mk('spread') };
}
const HIDE = 1e-4;
export function stagePose(P, clip, phase, list) {
  const build = clip === 'build';
  for (const s of list) {
    const B = P.B[s.name]; if (!B) continue;
    if (!build) { if (s.mode === 'strike') B.scale.setScalar(HIDE); continue; }
    const k = clamp((phase - s.a) / Math.max(1e-3, s.b - s.a));
    // a strike (the site's fence, the scaffold) goes up over its first 5% of the build and comes down over its last,
    // rather than appearing and vanishing in one frame
    if (s.mode === 'strike') {
      if (phase < s.a || phase >= s.b) { B.scale.setScalar(HIDE); continue; }
      const e = Math.min(s.a <= 0 ? 1 : (phase - s.a) / 0.05, !(s.b < 1) ? 1 : (s.b - phase) / 0.05, 1);
      if (e < 1) B.scale.y = Math.max(0.02, ease(e));
      continue;
    }
    if (phase < s.a) { B.scale.setScalar(HIDE); continue; }
    // a pop (the yard's kit, a portcullis) rises out of the ground over its window instead of appearing at once
    if (s.mode === 'pop' && s.b > s.a) B.scale.y = Math.max(0.02, ease(k));   // (a pop given no end appears at a)
    if (s.mode === 'sink') B.position.y -= (1 - k) * s.dy;
    else if (s.mode === 'grow') B.scale.y = Math.max(0.02, ease(k));
    else if (s.mode === 'hoist') B.position.y += (1 - ease(k)) * s.h;
    // a spread (a plot's paving or trodden yard) is laid out from the middle across the ground
    else if (s.mode === 'spread') { const e = Math.max(0.02, ease(k)); B.scale.x = e; B.scale.z = e; }
  }
}

// ---------------------------------------------------------------- the scaffold screen
// Scaffolding over a whole face, cheap enough to stand round a big building at every LOD: a see-through card of timber
// poles, ledgers and a brace (layer concord.scaf, one bay 0.6 wide and one lift 0.5 high a repeat), standing off the
// face, with a plank deck at every lift (boxes). The face runs along x from -w/2 to w/2 at z = 0, the scaffold out at
// z = off. o: { w, h, off (0.14), lift (0.5), decks (true) }.
export function scaffoldScreen(K, bone, o = {}) {
  const P = part(K, bone, o, 'scafScreen'), { THREE, m, lod } = P;
  scafLayer(K);
  const w = o.w || 2, h = o.h || 1, off = o.off === undefined ? 0.14 : o.off, lift = o.lift || 0.5;
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.6, uv.getY(i) * h / lift);
  P.add(g, scafMat(K), { pos: [0, h / 2, off + 0.06], uv: false });
  if (lod < 2) { const g2 = g.clone(); P.add(g2, scafMat(K), { pos: [0, h / 2, 0.03], uv: false }); }
  if (o.decks !== false) for (let y = lift; y < h + 0.01; y += lift) P.add(new THREE.BoxGeometry(w, 0.012, 0.1), m.wood, { pos: [0, y - 0.006, off] });
  return P.done({ w, h });
}
function scafLayer(K) {
  if (K._concordScaf) return; K._concordScaf = 1;
  K.layer('concord.scaf', { alpha: true, albedo: (ctx, S) => {
    ctx.clearRect(0, 0, S, S); ctx.strokeStyle = '#9a8264'; ctx.lineCap = 'butt';
    ctx.lineWidth = S * 0.035; ctx.beginPath(); for (const x of [S * 0.02, S * 0.52]) { ctx.moveTo(x, 0); ctx.lineTo(x, S); } ctx.stroke();
    ctx.lineWidth = S * 0.03; ctx.beginPath(); ctx.moveTo(0, S * 0.03); ctx.lineTo(S, S * 0.03); ctx.moveTo(0, S * 0.55); ctx.lineTo(S, S * 0.55); ctx.stroke();
    ctx.lineWidth = S * 0.02; ctx.beginPath(); ctx.moveTo(S * 0.02, S); ctx.lineTo(S * 0.52, S * 0.03); ctx.stroke();
    ctx.fillStyle = '#5a4a38'; for (const x of [S * 0.02, S * 0.52]) for (const y of [S * 0.03, S * 0.55]) ctx.fillRect(x - S * 0.03, y - S * 0.025, S * 0.06, S * 0.05);
  } });
}
let scafM = null;
function scafMat(K) { return scafM || (scafM = K.M.custom({ name: 'scaffold', color: 0xb09878, rough: 0.9, layer: 'concord.scaf', alpha: 'cutout', side: 'double', grime: 0.3 })); }

// ---------------------------------------------------------------- the block
// A rectangular block of walls (w along x, d along z, h tall, the origin at the middle of its foot): four walls of
// concord_build.js's wall() with their openings, the front's face at z = d/2 facing +z. o: { w, d, h, kind ('brick'),
// flat: the faces (names) whose windows are flat at LOD 0 too (window()'s o.flat),
// t (0.12), front / back / left / right: openings lists (as wall()'s, x measured along that face from its middle, seen
// from outside), strings, cornice, plinth, quoins }. The side walls fit between front and back. sockets: the front
// wall's (front.open0, ...), and top (the middle of the wall tops).
export function block(K, bone, o = {}) {
  const P = part(K, bone, { ...o, ghost: true }, 'block');
  const w = o.w || 2, d = o.d || 1, h = o.h || 1, t = o.t || 0.12;
  const base = { kind: o.kind, h, t, strings: o.strings, cornice: o.cornice, plinth: o.plinth, quoins: o.quoins, variant: o.variant, unless: o.unless };
  const faces = [
    ['front', w, [0, 0, d / 2], 0], ['back', w, [0, 0, -d / 2], PI],
    ['left', d - 2 * t, [w / 2, 0, 0], PI / 2], ['right', d - 2 * t, [-w / 2, 0, 0], -PI / 2],
  ];
  const sockets = {};
  for (const [nm, ww, pos, ry] of faces) {
    if (o[nm] === false) continue;
    const r = wall(K, bone, { ...base, name: P.prefix + '.' + nm, w: ww, quoins: nm === 'front' || nm === 'back' ? o.quoins : false, openings: (o[nm] || []).map((q) => (o.flat || []).includes(nm) && q.kind !== 'door' && q.fill !== false ? { ...q, fill: { ...(q.fill || {}), flat: true } } : q), m: P.M0.clone().multiply(new K.THREE.Matrix4().compose(new K.THREE.Vector3(...pos), new K.THREE.Quaternion().setFromEuler(new K.THREE.Euler(0, ry, 0)), new K.THREE.Vector3(1, 1, 1))) });
    for (const [k, v] of Object.entries(r.sockets)) sockets[nm + '.' + k] = v;
  }
  sockets.top = { bone: P.base, pos: new K.THREE.Vector3(0, h, 0).applyMatrix4(P.M0).toArray(), n: [0, 1, 0] };
  return { name: P.prefix, bone: P.base, sockets, bones: {}, info: { w, d, h } };
}

// ---------------------------------------------------------------- damage details
// a broken window: the dark room through the gone panes, two shards left, soot licking up the brick above
export function brokenPane(K, bone, [x, y, z], w, h, variant, lod) {
  const m = mats(K), THREE = K.THREE;
  K.mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.9), m.soot, { bone, pos: [x, y + h / 2, z - 0.006], variant, label: 'broken' });
  if (lod === 0) for (const s of [-1, 1]) { const sh = new THREE.Shape([[0, 0], [w * 0.25, 0], [0, h * 0.3]].map((p) => new THREE.Vector2(...p))); K.mesh(new THREE.ShapeGeometry(sh), m.glass, { bone, pos: [x + s * w * 0.42, y + (s > 0 ? h * 0.05 : h * 0.6), z - 0.004], rot: [0, s > 0 ? PI : 0, s > 0 ? 0 : 0], variant, label: 'broken' }); }
  if (lod < 2) K.mesh(new THREE.PlaneGeometry(w * 0.9, h * 0.5), m.sootStain, { bone, pos: [x, y + h * 1.2, z + 0.003], variant, label: 'broken' });
}
// a hole broken through a roof slope (the slope's centre at c, facing out along +z and up, tilt (0.5) radians back from
// upright: 1.3 for a shallow slope): dark inside, a few charred rafters across it; `unless` hides it again (a hole in a
// part that is itself gone near ruin)
export function roofHole(K, bone, c, r, variant, lod, tilt = 0.5, unless) {
  const m = mats(K), THREE = K.THREE;
  const sh = new THREE.Shape(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, k = 0.7 + 0.3 * Math.sin(i * 2.3); if (i) sh.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k * 0.7); else sh.moveTo(r * k, 0); }
  K.mesh(new THREE.ShapeGeometry(sh), m.soot, { bone, pos: c, rot: [-tilt, 0, 0], variant, unless, label: 'roof hole' });
  if (lod < 2) for (const dx of [-r * 0.4, r * 0.25]) K.mesh(K.box(0.02, 0.015, r * 1.3, 0), m.woodDark, { bone, pos: [c[0] + dx, c[1] + 0.01, c[2]], rot: [-tilt + Math.PI / 2, 0, 0], variant, unless, label: 'roof hole' });
}


// flags on their staffs (banner kind 'flag', named): each segment swings about the staff, a wave running out along it,
// `waves` whole periods a loop so the loop joins. P: the pose's bones; names: the flags' part names.
export function waveFlags(P, names, phase, waves = 2) {
  for (const nm of names) for (let k = 0; k < 8; k++) {
    const b = P.B[nm + '.flag' + k]; if (!b) break;
    b.rotation.y = 0.22 * Math.sin(phase * waves * Math.PI * 2 - k * 0.9) * (k ? 1 : 0.5);
  }
}

// ================================================================ the plot
// A building owns its whole footprint in play (nothing else can stand there), so it is drawn owning it: the ground of
// the plot paved or trodden out to k (0.92) of the footprint square (its edges reach about 0.95), edged all round by a kerb and a boundary, with a
// gap for the gate on the front (+z). o: { size (tiles), k, ground: 'setts' | 'flags' | 'gravel' | 'earth', edge:
// 'rail' (cast-iron railings on a low plinth) | 'wall' (a low brick wall with copings) | 'fence' (a timber paling) |
// 'kerb' (only the kerb), gate (width of the gap in the front edge, 0 for none), gateX (its centre), edgeBone (the
// bone the boundary stands on, so it can go up late in construction; the ground stays on `bone`, the cleared plot),
// skip: ['front', 'back', 'left', 'right'] (edges a building's own walls already make), posts (false: none), leaves
// (false: no gate leaves), corners (false: no corner posts), flag (false: none), flagAt [x, z], flagPole, flagW, flagH }.
export function plot(K, bone, o = {}) {
  const P = part(K, bone, o, 'plot'), { THREE, m, lod } = P, M = K.M;
  const S = (o.size || 2) * (o.k || 0.92), h = S / 2, gate = o.gate === undefined ? S * 0.3 : o.gate, gx = o.gateX || 0;
  const G = {
    setts: [m.setts, 2.5], flags: [M.stone({ color: 0xb8b0a0, layer: 'concord.ashlar', bump: 1 }), 1.2],
    gravel: [M.custom({ name: 'plotGravel', color: 0xb0a48c, rough: 1, layer: 'rough', bump: 2 }), 2],
    earth: [M.custom({ name: 'plotEarth', color: 0x7a6a52, rough: 1, layer: 'rough', bump: 2 }), 2],
  }[o.ground || 'setts'];
  // the ground: one plane a hair above the terrain, its texture in tiles. On a building site (o.stager: the model's
  // stager) it is laid out from the middle while the building goes up, over o.lay of the build (default 20 to 55%), so
  // an early site stands on the map's own ground: laid from the first frame, every Concord site began as a hard-edged
  // square slab of paving or bare earth, on snow, sand and ash alike
  const g = new THREE.PlaneGeometry(S, S); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * S * G[1], uv.getY(i) * S * G[1]);
  if (o.stager) { const lay = o.lay || [0.2, 0.55], gb = o.stager.spread((o.name || 'plot') + 'Ground', lay[0], lay[1], { parent: bone }); K.mesh(g, G[0], { bone: gb, pos: [0, 0.003, 0], rot: [-PI / 2, 0, 0], label: 'plot ground' }); }
  else P.add(g, G[0], { pos: [0, 0.003, 0], rot: [-PI / 2, 0, 0], uv: false });
  const eb = o.edgeBone || bone, skip = o.skip || [], edge = o.edge || 'kerb';
  // the four sides as runs (x0, z0) -> (x1, z1), the front split round the gate
  const runs = [];
  if (!skip.includes('back')) runs.push([[-h, -h], [h, -h]]);
  if (!skip.includes('left')) runs.push([[-h, -h], [-h, h]]);
  if (!skip.includes('right')) runs.push([[h, -h], [h, h]]);
  if (!skip.includes('front')) { if (gate > 0) { runs.push([[-h, h], [gx - gate / 2, h]]); runs.push([[gx + gate / 2, h], [h, h]]); } else runs.push([[-h, h], [h, h]]); }
  const box = (a, b, y, hh, t, mat) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.02) return;
    K.mesh(K.box(L, hh, t, 0), mat, { bone: eb, pos: [(a[0] + b[0]) / 2, y + hh / 2, (a[1] + b[1]) / 2], rot: [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0], label: 'plot ' + edge });
  };
  const posts = (a, b, step, y, hh, t, mat) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= n; i++) { const k = i / n; K.mesh(K.box(t, hh, t, 0), mat, { bone: eb, pos: [a[0] + (b[0] - a[0]) * k, y + hh / 2, a[1] + (b[1] - a[1]) * k], label: 'plot ' + edge }); }
  };
  for (const [a, b] of runs) {
    // (walls, kerbs and railings in their natural stone, brick and dark iron: a coloured edge all round reads from the
    // game camera as a board-game tile; the owner's colour goes on the gate, the piers' caps, the corner posts and a flag)
    if (edge === 'wall') { box(a, b, 0, 0.16, 0.06, m.brick); if (lod < 2) box(a, b, 0.16, 0.025, 0.08, m.ashlar); }
    else if (lod < 2) {
      box(a, b, 0, edge === 'kerb' ? 0.03 : 0.06, 0.05, edge === 'kerb' ? m.stone : m.fieldstone);
      if ((edge === 'rail' || edge === 'fence') && lod < 2) {
        // the railing or paling: its top rail in the owner's colour (rail) or timber, and the bars as one thin dark
        // panel (from above a railing is a line; bars one by one cost a hundred boxes round a big plot), posts at LOD 0
        const mat = edge === 'rail' ? m.dark : m.wood, top = edge === 'rail' ? 0.24 : 0.2;
        box(a, b, top, 0.016, 0.02, mat);
        box(a, b, 0.06, top - 0.06, 0.006, edge === 'rail' ? m.dark : m.woodDark);
        if (lod === 0 && o.posts !== false) posts(a, b, 0.6, 0.06, top - 0.04, 0.025, mat);
      }
    }
  }
  // gate piers either side of the gap (rails and walls)
  if (gate > 0 && edge !== 'kerb' && !skip.includes('front') && (lod < 2 || edge === 'wall')) for (const s of [-1, 1]) {
    const x = gx + s * gate / 2;
    K.mesh(K.box(0.09, 0.32, 0.09, 0), edge === 'fence' ? m.wood : m.brick, { bone: eb, pos: [x, 0.16, h], label: 'plot gate' });
    if (lod < 2) K.mesh(K.box(0.11, 0.03, 0.11, 0), m.paint, { bone: eb, pos: [x, 0.335, h], label: 'plot gate' });
    // the gate's leaves, painted, swung half open inward
    if (lod === 0 && o.leaves !== false) { const lw = gate / 2 - 0.05; K.mesh(K.box(lw, 0.2, 0.015, 0), m.paint, { bone: eb, pos: [x - s * Math.cos(1.1) * lw / 2, 0.14, h - Math.sin(1.1) * lw / 2], rot: [0, s * 1.1, 0], label: 'plot gate' }); }
  }
  // painted posts at the corners (LOD 0 and 1)
  if (lod < 2 && o.corners !== false) for (const [x, z] of [[-h, -h], [h, -h], [-h, h], [h, h]].map(([x, z]) => [x - Math.sign(x) * 0.03, z - Math.sign(z) * 0.03])) {
    K.mesh(K.box(0.07, 0.3, 0.07, 0), m.paint, { bone: eb, pos: [x, 0.15, z], label: 'plot post' });
    if (lod === 0) K.mesh(K.box(0.09, 0.025, 0.09, 0), m.ashlar, { bone: eb, pos: [x, 0.31, z], label: 'plot post' });
  }
  // a flag on the front-left corner (o.flag false: none; o.flagAt [x, z] to move it); its bones '<name>Flag.flag0..'
  if (o.flag !== false) {
    const fa = o.flagAt || [-h, h];
    banner(K, eb, { kind: 'flag', pole: o.flagPole || 0.75, w: o.flagW || 0.32, h: o.flagH || 0.2, segments: 3, pos: [fa[0], 0.3, fa[1]], name: (o.name || 'plot') + 'Flag', unless: 'dmg4' });
  }
  return P.done();
}

// ================================================================ ruin
// Damage that reads from the game camera: loud by 35 % health, near ruin by 15 % (damage 0.65 and 0.85, so the
// variants dmg3 from 0.6 and dmg4 from 0.8). o: { fires: [[x, y, z], ...] (points on the roof, the first ones burning
// from dmg3, the rest from dmg4), size (the plot, tiles: scorch marks and fallen debris on its ground), seed, floor (where a roof burns off
// at dmg4: the height its heaps lie at, the walls' inside, instead of the fire's own (and a small heap there); a number, or one per
// fire, null for none) }.
// From dmg3: fire and black smoke at the first fires, scorch marks spreading over the plot, debris; from dmg4: every
// fire, collapsed black heaps where the roof fell in at each fire, charred rafters standing out of them.
export function ruin(K, bone, o = {}) {
  const P = part(K, bone, o, 'ruin'), { THREE, m, lod } = P, M = K.M, R = K.rng(o.seed || 11), F = o.fires || [], S = (o.size || 2) * 0.46;
  const char = M.custom({ name: 'ruinChar', color: 0x141210, rough: 1, layer: 'rough', bump: 3 });
  const ember = M.glow(0xff5a1a, 0.8, { night: 2, color: 0x2a1008 });
  const early = Math.max(1, Math.ceil(F.length / 2));
  F.forEach((p, i) => {
    const dmg = i < early ? [0.6, 1] : [0.8, 1];
    K.emit('fire', { bone, pos: [p[0], p[1] + 0.05, p[2]], rate: 10, damage: dmg, life: 1.0, size: [0.18, 0.55], label: 'ruin fire' });
    K.emit('smoke', { bone, pos: [p[0], p[1] + 0.2, p[2]], rate: 3, damage: dmg, life: 5, size: [0.2, 1.0], speed: 0.25, rise: 0.25, color: 0x2a2624, label: 'ruin smoke' });
    K.light({ bone, pos: [p[0], p[1] + 0.2, p[2]], color: 0xff8a3a, size: 1.2, day: 0.5, night: 1.4, flicker: 1, damage: dmg });
    // the roof fallen in: a heap of charred timber and slate, embers glowing in it, rafters standing out of it. Only a
    // fire given a floor (o.floor: where a roof fell in) gets the full heap; a fire without one burns on whatever is at
    // its point and gets a small one (a big flattened black heap there floated over a yard or a roof as a black slab);
    // a floor of null: none
    if (lod === 2) return;
    const fl = o.floor === undefined ? undefined : Array.isArray(o.floor) ? o.floor[i] : o.floor;
    if (fl === null) return;
    // (the small heap, and any heap past the closest level of detail, is the coarse 20-triangle lump: three fine ones
    // put the Foundry over its budget)
    const big = fl !== undefined, hr = big ? 0.42 : 0.2, g = new THREE.IcosahedronGeometry(hr, big && lod === 0 ? 1 : 0), gp = g.attributes.position;
    for (let k = 0; k < gp.count; k++) { const j = 0.8 + 0.35 * R(); gp.setXYZ(k, gp.getX(k) * 1.1 * j, Math.max(-0.02, gp.getY(k)) * 0.5 * j, gp.getZ(k) * 0.9 * j); }
    g.computeVertexNormals();
    const q = [p[0], big ? fl : p[1], p[2]];
    P.add(g, char, { pos: q, rot: [0, R() * 3, 0], variant: 'dmg4', uv: false });
    P.add(new THREE.CircleGeometry(hr * 0.35, 6).rotateX(-Math.PI / 2), ember, { pos: [q[0], q[1] + hr * 0.46, q[2]], variant: 'dmg4', uv: false });
    if (lod === 0) for (let k = 0; k < 3; k++) P.add(new THREE.BoxGeometry(0.035, 0.4, 0.035), char, { pos: [p[0] + (R() - 0.5) * 0.3, q[1] + 0.12, p[2] + (R() - 0.5) * 0.3], rot: [(R() - 0.5) * 1.4, 0, (R() - 0.5) * 1.4], variant: 'dmg4' });
  });
  // scorch on the plot's ground (from dmg3), and more of it (dmg4)
  if (lod < 2) for (let i = 0; i < 6; i++) {
    const a = R() * Math.PI * 2, rr = Math.min(0.35, S * 0.25) * (0.7 + R() * 0.3), r = (S - rr * 1.4) * (0.75 + R() * 0.25), g = new THREE.CircleGeometry(rr, lod === 0 ? 9 : 6).rotateX(-Math.PI / 2).scale(1.4, 1, 0.8);
    P.add(g, char, { pos: [Math.cos(a) * r, 0.007 + i * 0.0005, Math.sin(a) * r], rot: [0, R() * 3, 0], variant: i < 3 ? 'dmg3' : 'dmg4' });
  }
  return P.done();
}

// ================================================================ block-out kit
// Plain masses for a building's first block-out from the game camera (before any detail): boxes, cylinders, a
// lattice leg, each on a bone with an optional variant ('alt' marks the second idea of a two-variant block-out).
export function blockKit(K, lod) {
  const THREE = K.THREE;
  const opt = (o) => { const r = { bone: o.bone || 'root', label: o.label || 'block' }; if (o.rot) r.rot = o.rot; if (o.variant) r.variant = o.variant; if (o.unless) r.unless = o.unless; if (o.side) r.side = o.side; return r; };
  return {
    box: (w, h, d, mat, pos, o = {}) => K.mesh(K.box(w, h, d, 0), mat, { ...opt(o), pos: [pos[0], pos[1] + (o.base === false ? 0 : h / 2), pos[2]] }),
    cyl: (r0, r1, h, mat, pos, o = {}) => K.mesh(K.cyl(r1, r0, h, o.seg || (lod === 2 ? 8 : 16), o.open), mat, { ...opt(o), pos: [pos[0], pos[1] + h / 2, pos[2]] }),
    // a straight member from a to b (a lattice leg or girder drawn as a slim box)
    bar: (a, b, t, mat, o = {}) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
      const g = K.box(t, L, t, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.clone().add(B).multiplyScalar(0.5).toArray());
      return K.mesh(g, mat, opt(o));
    },
    // four legs of a lattice tower: from the corners of a square (half side b) at y0 to one (half side h) at y1
    tower4: (x, z, b, h, y0, y1, t, mat, o = {}) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const A = new THREE.Vector3(x + sx * b, y0, z + sz * b), B = new THREE.Vector3(x + sx * h, y1, z + sz * h), d = B.clone().sub(A), L = d.length();
      K.mesh(K.box(t, L, t, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.clone().add(B).multiplyScalar(0.5).toArray()), mat, opt(o)); } },
  };
}

// ================================================================ near ruin (damage 0.8 on: variant dmg4)
// The pieces that break a building's outline at 15 % health. Each is a damage variant (variant 'dmg4' unless o.variant
// says otherwise), paired in the model with `unless: 'dmg4'` on what it replaces (a roof, a stack, a lantern), so an
// intact building draws none of it and the budget counts only the heavier of the two.
const charMat = (K) => K.M.custom({ name: 'ruinChar', color: 0x141210, rough: 1, layer: 'rough', bump: 3 });
// a straight member a to b, t thick, as a box (P.add's frame)
function beam(P, a, b, t, mat, o) {
  const THREE = P.THREE, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = new THREE.BoxGeometry(t, L, t).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.clone().add(B).multiplyScalar(0.5).toArray());
  P.add(g, mat, o);
}

// charred(K, bone, o): a roof burnt off its walls. Seen from above, the inside: a black floor of fallen, burnt stuff
// just under the wall heads, the wall heads scorched; standing over it the trusses, black, some burnt off short, a
// stub of the ridge. The trusses span d (z) and stand along w (x). o: { w, d, pos (the centre at the eaves), rot,
// pitch (degrees, 40), n (trusses), seed, variant, inset (the walls' thickness: the floor sits inside them) }.
export function charred(K, bone, o = {}) {
  const P = part(K, bone, { ...o, variant: o.variant || 'dmg4' }, 'charred'), { THREE, lod } = P, R = K.rng(o.seed || 7);
  const ch = charMat(K), w = o.w || 1, d = o.d || 1, rise = d / 2 * Math.tan((o.pitch || 40) * Math.PI / 180), n = o.n || Math.max(2, Math.round(w / 0.3));
  const ins = o.inset === undefined ? 0.03 : o.inset;
  P.add(new THREE.PlaneGeometry(w - ins * 2, d - ins * 2).rotateX(-Math.PI / 2), ch, { pos: [0, -0.05, 0], uv: false });
  // the wall heads, burnt black on their tops
  for (const s of [-1, 1]) { P.add(new THREE.PlaneGeometry(w, ins * 2 + 0.02).rotateX(-Math.PI / 2), ch, { pos: [0, 0.004, s * (d / 2 - ins)], uv: false }); P.add(new THREE.PlaneGeometry(ins * 2 + 0.02, d).rotateX(-Math.PI / 2), ch, { pos: [s * (w / 2 - ins), 0.004, 0], uv: false }); }
  const t = lod === 2 ? 0.045 : 0.03, nn = lod === 2 ? Math.min(n, 3) : n;
  for (let i = 0; i < nn; i++) {
    const x = -w / 2 + w * (i + 0.5) / nn, k = R();
    // whole, or one rafter burnt through and the other left leaning, or only the tie beam's stub
    if (k < 0.45) { beam(P, [x, 0, -d / 2 + ins], [x, rise, 0], t, ch); beam(P, [x, 0, d / 2 - ins], [x, rise, 0], t, ch); if (lod < 2) beam(P, [x, 0.01, -d / 2 + ins], [x, 0.01, d / 2 - ins], t * 0.8, ch); }
    else if (k < 0.8) { const s = R() < 0.5 ? -1 : 1, f = 0.5 + R() * 0.3; beam(P, [x, 0, s * (d / 2 - ins)], [x + (R() - 0.5) * 0.1, rise * f, s * (d / 2 - ins) * (1 - f)], t, ch); }
    else if (lod < 2) beam(P, [x, 0.01, -d / 2 + ins], [x, 0.04, (R() - 0.3) * d * 0.4], t * 0.8, ch);
  }
  // a stub of the ridge over the first trusses
  if (lod < 2) beam(P, [-w / 2 + w * 0.5 / nn, rise, 0], [-w / 2 + w * Math.min(1.6, nn - 0.4) / nn, rise - 0.03, 0], t, ch);
  return P.done();
}

// breach(K, bone, o): a wall fallen out: on the wall's face (its centre at o.pos; the face looks along +z, turned by
// o.rot) a jagged black opening w wide from its foot o.y0 up through the wall head (h above the foot), the floors'
// ends across it (charred joists at the heights in o.floors, from the foot, some sagging), and the fallen brick heaped
// at the wall's foot below it. o: { w, h, y0, floors, seed, variant, rubble (false: none) }.
export function breach(K, bone, o = {}) {
  const P = part(K, bone, { ...o, variant: o.variant || 'dmg4' }, 'breach'), { THREE, m, lod } = P, R = K.rng(o.seed || 5);
  const ch = charMat(K), w = o.w || 0.6, h = o.h || 1, y0 = o.y0 || 0.15;
  // the opening: a ragged U, its sides stepping out as brick does when it falls, open at the top
  const pts = [], nS = lod === 2 ? 2 : 5;
  for (let i = 0; i <= nS; i++) pts.push([-w / 2 * (0.55 + 0.45 * i / nS) - (i % 2) * 0.04, y0 + (h - y0) * i / nS + (i ? R() * 0.05 : 0)]);
  pts.push([-w / 2 - 0.02, h + 0.02], [w / 2 + 0.02, h + 0.02]);
  for (let i = nS; i >= 0; i--) pts.push([w / 2 * (0.5 + 0.5 * i / nS) + (i % 2) * 0.04, y0 + (h - y0) * i / nS + 0.06 + (i ? R() * 0.05 : 0)]);
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  P.add(new THREE.ShapeGeometry(sh), ch, { pos: [0, 0, 0.013], uv: false });
  // the floors' ends: joists across the gap, one in two sagging into it
  for (const [i, y] of (o.floors || []).entries()) {
    const sag = i % 2 ? 0.25 : 0;
    P.add(new THREE.BoxGeometry(w * 0.85, 0.045, 0.1), m.woodDark, { pos: [0, y, 0.04], rot: [0, 0, sag * (R() < 0.5 ? 1 : -1)] });
    if (lod === 0) for (let k = 0; k < 3; k++) P.add(new THREE.BoxGeometry(0.03, 0.03, 0.16), ch, { pos: [-w * 0.3 + k * w * 0.3, y + 0.03, 0.07], rot: [0.2 * (R() - 0.5), 0, 0] });
  }
  P.done();
  if (o.rubble !== false) rubbleHeap(K, bone, { pos: o.pos, rot: o.rot, at: [0, 0, 0.25], r: Math.min(0.5, w * 0.6), h: Math.min(0.3, h * 0.25), seed: o.seed, variant: o.variant || 'dmg4', name: (o.name || 'breach') + 'Heap' });
}

// rubbleHeap(K, bone, o): a heap of fallen brick and slate, a low lumpy mound r across and h high (brick-coloured with
// black char through it), at o.pos (+ o.at in the turned frame).
export function rubbleHeap(K, bone, o = {}) {
  const P = part(K, bone, { ...o, variant: o.variant || 'dmg4' }, 'heap'), { THREE, m, lod } = P, R = K.rng((o.seed || 3) + 17);
  const r = o.r || 0.35, h = o.h || 0.18, at = o.at || [0, 0, 0];
  const g = new THREE.IcosahedronGeometry(1, lod === 0 ? 1 : 0); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * r * (0.85 + R() * 0.3), Math.max(-0.05, y) * h, p.getZ(i) * r * 0.7 * (0.85 + R() * 0.3)); }
  g.computeVertexNormals();
  P.add(g, m.brick, { pos: at });
  if (lod < 2) P.add(g.clone().scale(0.7, 1.08, 0.7), charMat(K), { pos: [at[0] + r * 0.2, at[1], at[2]] });
  return P.done();
}

// stump(K, bone, o): a stack or turret shot off: the stump left standing (o.h, radius o.r, of o.mat), its broken top
// ragged and black inside, the rest lying where it fell (a length of it along o.fall [dx, dz] from the foot, when given).
// o: { pos (the foot), r, h, mat, fall, fallLen, seg, variant }.
export function stump(K, bone, o = {}) {
  const P = part(K, bone, { ...o, variant: o.variant || 'dmg4' }, 'stump'), { THREE, m, lod } = P, R = K.rng(o.seed || 9);
  const r = o.r || 0.1, h = o.h || 0.5, mat = o.mat || m.brick, seg = lod === 2 ? 6 : o.seg || 10;
  P.add(new THREE.CylinderGeometry(r, r * 1.02, h, seg, 1, true), mat, { pos: [0, h / 2, 0], side: 'double' });
  // the ragged top: teeth of the wall left standing round the rim, the flue black inside
  if (lod < 2) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + R(), th = 0.04 + R() * 0.12; P.add(new THREE.BoxGeometry(r * 0.7, th, r * 0.35), mat, { pos: [Math.cos(a) * r * 0.85, h + th / 2, Math.sin(a) * r * 0.85], rot: [0, -a + Math.PI / 2, 0] }); }
  P.add(new THREE.CircleGeometry(r * 0.95, seg).rotateX(-Math.PI / 2), charMat(K), { pos: [0, h - 0.02, 0], uv: false });
  if (o.fall) {
    const L = o.fallLen || h, [dx, dz] = o.fall, a = Math.atan2(dx, dz);
    P.add(new THREE.CylinderGeometry(r, r, L, seg).rotateX(Math.PI / 2), mat, { pos: [dx, r * 0.9, dz], rot: [0, a, 0] });
  }
  return P.done();
}
