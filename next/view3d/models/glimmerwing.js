// The Glimmerwing of the Verdant Court (view3d/roster/court.md, U12): a great moon moth (Actias selene, the Indian moon moth,
// and the luna moth), air siege, its attack a cast of glowing wing-dust. A real moth's body plan:
//   * four scaled wings, the forewing falcate (its apex hooked back), the hindwing a rounded lobe drawn out into a long
//     tail with a paddle at its tip; pale sea-green, a maroon band along each forewing's leading edge that runs on
//     across the thorax as a collar, an eye-spot on each wing (maroon, yellow and black round a clear window, joined
//     to the leading edge on the forewing), a margin in the owner's colour, the tails flushing yellow and rose to their tips
//   * a furred white thorax, the maroon collar in front of it, a fat furred abdomen, small head with dark eyes, broad
//     feathered antennae, maroon legs folded under the body in flight
//   * the owner's colour (L6: never on the animal): a fey silk saddle-cloth over the thorax and two ribbons from it
//     trailing between the tails; and, the one exception, the wings' margins, dyed by the Court's glamour (the
//     saddle-cloth alone was a few pixels from the game camera, the big pale wings showed no owner)
// The wings are flat sheets over each wing's rectangle skinned to the rig's wing bones (view3d/anim/winged.js, the
// moth rig, preset 'glimmerwing'), the outline cut by the painted page's alpha; a paler underside on a second sheet.
import * as W from '../anim/winged.js';
import * as C from '../parts/court.js';
import * as BM from '../anim/bird_model.js';

const P0 = W.PRESETS.glimmerwing, SK = W.skeleton('glimmerwing'), FLY = P0.alt;
const ci = (c) => W.clipInfo(c, P0);
export const meta = {
  id: 'glimmerwing', name: 'Glimmerwing', kind: 'unit', faction: 'court', class: 'medium', radius: 0.85, height: 0.3,
  speed: 2.0, fly: FLY,
  // (rates set by the bake error, `node dev/anim_winged.js bake`: each the lowest that keeps every joint within 7% of
  // the size of where the rig puts it; in the air the engine plays only fly, attack, hit and death, so idle is the
  // hover for the viewer and the rig's extra clips are not baked)
  clips: {
    idle: { dur: ci('hover').dur, loop: true, fps: 8, rig: 'hover' },
    fly: { dur: ci('flap').dur, loop: true, fps: 12 },
    attack: { dur: ci('attack').dur, loop: true, fps: 20, hit: 0 },
    hit: { dur: ci('hit').dur, loop: false, fps: 40 },
    death: { dur: ci('death').dur, loop: false, fps: 30 },
  },
  drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 0.7 }, { bone: 'tail1L', channel: 'steer', axis: [0, 1, 0], rate: -0.5 }, { bone: 'tail1R', channel: 'steer', axis: [0, 1, 0], rate: -0.5 }],
};
const CLIP = { idle: 'hover', fly: 'flap', attack: 'attack', hit: 'hit', death: 'death' };
const { H, T, autoW } = BM.joints(SK), { add, sub, lerp3 } = BM.V3;
const REV = 'g5';

// ---- the wings' plan (model space, the left side; at rest at the rig's wing height), and each outline in its own
// rectangle's coordinates (a across from the root, b back from the rectangle's front; Bezier segments)
const WY = P0.hip + 0.05;
// forewing: the leading edge curving forward from the shoulder to the hooked apex, the outer margin concave back to
// the tornus, the inner margin lying over the hindwing; costa: the leading edge's own segments (painted maroon)
const FORE = { x0: 0.04, x1: 1.0, z0: 0.3, z1: -0.3, u0: 0, eye: [0.42, 0.46], er: 0.08,
  costa: [[0, 0.46], [0.22, 0.18, 0.55, 0.0, 0.86, 0.01]],
  out: [[0, 0.46], [0.22, 0.18, 0.55, 0.0, 0.86, 0.01], [0.98, 0.02, 1.03, 0.1, 0.92, 0.2], [0.8, 0.36, 0.72, 0.66, 0.55, 0.88], [0.36, 0.95, 0.12, 0.85, 0, 0.72]] };
// hindwing: a rounded lobe whose shoulder stands out behind the forewing's tornus (the notch between them), its back
// edge drawn into the long tail, fanned out and back, a broad paddle at the tip
const HIND = { x0: 0.03, x1: 0.75, z0: 0.0, z1: -1.1, u0: 0.5, eye: [0.6, 0.3], er: 0.075,
  out: [[0, 0.02], [0.3, 0.0, 0.6, 0.02, 0.75, 0.06], [0.92, 0.1, 1.0, 0.2, 0.95, 0.3], [0.92, 0.36, 0.88, 0.4, 0.84, 0.44],
    [0.86, 0.6, 0.93, 0.76, 0.95, 0.88], [0.98, 0.97, 0.88, 1.02, 0.83, 0.96], [0.76, 0.8, 0.72, 0.6, 0.66, 0.47], [0.55, 0.42, 0.3, 0.4, 0.18, 0.37], [0.06, 0.33, 0.0, 0.25, 0, 0.02]] };
const toModel = (Wg, a, b) => [Wg.x0 + a * (Wg.x1 - Wg.x0), WY, Wg.z0 + b * (Wg.z1 - Wg.z0)];
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---- the wing page: forewing on the left half, hindwing on the right; canvas y = 1 - v (the top row is v = 1)
const MARGIN = 26;   // the margin band's width on a 512 page (half of it shows: the stroke is clipped to the wing)
function paintWing(ctx, S, mode, under) {
  const R = rnd(9), k = S / 512, Hm = mode === 'height', Tm = mode === 'team';
  ctx.clearRect(0, 0, S, S);
  if (Hm) { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S); }
  if (Tm) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); }
  for (const Wg of [FORE, HIND]) {
    const fore = Wg === FORE, X = (a) => (Wg.u0 + a * 0.5) * S, Y = (b) => (1 - b) * S;
    const path = () => { ctx.beginPath(); const o = Wg.out; ctx.moveTo(X(o[0][0]), Y(o[0][1])); for (const c of o.slice(1)) ctx.bezierCurveTo(X(c[0]), Y(c[1]), X(c[2]), Y(c[3]), X(c[4]), Y(c[5])); ctx.closePath(); };
    const root = [X(0), Y(fore ? 0.25 : 0.1)];
    // the veins: from the root fanning to the margin (a moth's veins run from the cell to the edge)
    const vein = () => { const n = fore ? 10 : 8; for (let i = 0; i < n; i++) { const a = fore ? -0.95 + i * 0.17 : -1.35 + i * 0.16, L = S * (fore ? 0.55 : 0.5);
      ctx.beginPath(); ctx.moveTo(root[0], root[1]); ctx.quadraticCurveTo(root[0] + L * 0.45, root[1] - Math.sin(a) * L * 0.2, root[0] + Math.cos(a) * L, root[1] - Math.sin(a) * L * 1.4); ctx.stroke(); } };
    ctx.save(); path(); ctx.clip();
    // the owner's colour: the wings' margins only (MARGIN below), dyed by the Court's glamour; the rest of the animal
    // stays its own colours
    if (Tm) { ctx.strokeStyle = '#fff'; ctx.lineWidth = MARGIN * k; path(); ctx.stroke(); ctx.restore(); continue; }
    if (Hm) {
      for (let i = 0; i < 5000; i++) { ctx.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)'; ctx.fillRect(X(R()), R() * S, 2 * k, 1.2 * k); }
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.5 * k; vein();
      ctx.restore(); continue;
    }
    // the ground: sea-green near the body, paler lime toward the margins, the tails flushing yellow then rose
    const g = ctx.createRadialGradient(root[0], root[1], 0, root[0], root[1], S * 0.52);
    (under ? [[0, '#bcdcc6'], [0.45, '#d6e4d6'], [1, '#d0cce0']] : [[0, '#a2d2ac'], [0.3, '#c4e4c8'], [0.55, '#dcecd6'], [0.8, '#e0e2dc'], [1, '#d6d0e2']]).forEach(([q, c]) => g.addColorStop(q, c));
    ctx.fillStyle = g; ctx.fillRect(X(0), 0, S * 0.5, S);
    if (!fore) {
      const t = ctx.createLinearGradient(0, Y(0.5), 0, Y(1));
      t.addColorStop(0, 'rgba(240,200,210,0)'); t.addColorStop(0.35, 'rgba(236,180,196,0.55)'); t.addColorStop(0.75, 'rgba(214,130,160,0.85)'); t.addColorStop(1, 'rgba(150,50,86,0.95)');
      ctx.fillStyle = t; ctx.fillRect(X(0.5), Y(1), S * 0.5, Y(0.45) - Y(1));
    }
    // the scales: tiny tiles in rows round the root, each a shade lighter or darker
    for (let i = 0; i < 7000; i++) {
      const t = -1.6 + 3.2 * R(), r = R() * S * 0.6, x = root[0] + Math.cos(t) * r, y = root[1] - Math.sin(t) * r * 1.3;
      ctx.fillStyle = R() < 0.55 ? 'rgba(255,255,255,0.14)' : 'rgba(120,110,150,0.05)'; ctx.save(); ctx.translate(x, y); ctx.rotate(-t); ctx.fillRect(0, -1.2 * k, 3 * k, 2.4 * k); ctx.restore();
    }
    ctx.strokeStyle = under ? 'rgba(170,180,175,0.25)' : 'rgba(150,170,165,0.3)'; ctx.lineWidth = 1.6 * k; vein();
    // a faint wavy line across the wing beyond the eye-spot (the postmedial line)
    ctx.strokeStyle = 'rgba(150,140,170,0.35)'; ctx.lineWidth = 3 * k; ctx.beginPath();
    for (let i = 0; i <= 30; i++) { const u = i / 30, a = fore ? 0.62 + 0.1 * u : 0.7 - 0.25 * u, b = fore ? 0.05 + 0.85 * u : 0.05 + 0.4 * u, x = X(a + 0.015 * Math.sin(u * 20)), y = Y(b); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    // the forewing's leading edge: a maroon band (white-edged behind), as the collar across the thorax
    if (fore) {
      const c0 = Wg.costa, cpath = () => { ctx.beginPath(); ctx.moveTo(X(c0[0][0]), Y(c0[0][1])); const c = c0[1]; ctx.bezierCurveTo(X(c[0]), Y(c[1]), X(c[2]), Y(c[3]), X(c[4]), Y(c[5])); ctx.lineTo(X(1.05), Y(c[5])); };
      ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(226,222,232,0.9)'; ctx.lineWidth = 0.13 * S; cpath(); ctx.stroke();
      ctx.strokeStyle = under ? '#a06878' : '#5e2238'; ctx.lineWidth = 0.09 * S; cpath(); ctx.stroke();
      // the stalk joining the eye-spot to the leading edge
      ctx.strokeStyle = under ? '#a06878' : '#6a2840'; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.moveTo(X(Wg.eye[0] - 0.03), Y(0.12)); ctx.lineTo(X(Wg.eye[0]), Y(Wg.eye[1] - Wg.er * 1.1)); ctx.stroke();
    }
    // the eye-spot: a maroon rim, a yellow ring, a black crescent on the outer side, a clear pale window with a white
    // crescent (the window is where night light catches)
    const ex = X(Wg.eye[0]), ey = Y(Wg.eye[1]), rx = Wg.er * S * 0.5 * 1.2, ry = Wg.er * S * 1.1;
    const ell = (sx, sy, col, dx = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(ex + dx, ey, rx * sx, ry * sy, 0, 0, 7); ctx.fill(); };
    ell(1, 1, under ? '#9a6070' : '#6a2438'); ell(0.82, 0.84, '#e8c040'); ell(0.7, 0.72, '#141010', rx * 0.08); ell(0.55, 0.6, under ? '#e8eedc' : '#d8e8d0', -rx * 0.06);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.ellipse(ex - rx * 0.06, ey, rx * 0.42, ry * 0.46, 0, 2.2, 4.0); ctx.stroke();
    // the margin: a broad band in the owner's colour (painted pale here, the team mask tints it; it was a thin yellow
    // edge, and from the game camera the big white wings showed nothing of the owner)
    // (inside a thin darker line at the very edge, so the outline holds on snow)
    ctx.strokeStyle = under ? 'rgba(222,218,212,0.95)' : '#dcd8d2'; ctx.lineWidth = MARGIN * k; path(); ctx.stroke();
    ctx.strokeStyle = 'rgba(96,70,104,0.85)'; ctx.lineWidth = 2.5 * k; path(); ctx.stroke();
    ctx.restore();
  }
}

// one wing sheet: a grid over the wing's rectangle, skinned by where each vertex lies
function sheet(K, Wg, s, cols, rows, down, wt) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const a = i / cols, b = j / rows, p = toModel(Wg, a, b);
    // a little camber: the wing arches up across its chord and droops toward the tip
    p[1] += Math.sin(Math.min(1, b * 1.4) * Math.PI) * 0.035 * (1 - 0.5 * a) + 0.06 * (p[0] - 0.05) - 0.03 * a * a - (down ? 0.004 : 0);
    pos.push(p[0] * s, p[1], p[2]); uv.push(Wg.u0 + a * 0.5, b);
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const q = i * (rows + 1) + j, r = q + rows + 1;
    ((s > 0) !== !!down) ? idx.push(q, q + 1, r, r, q + 1, r + 1) : idx.push(q, r, q + 1, r, r + 1, q + 1);
  }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return { g, w: (i) => wt(pos[i * 3] * s, pos[i * 3 + 2]) };
}
const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// a strip along a path (ribbons): width w, lying flat (its face up)
function strip(K, pts, w) {
  const pos = [], idx = [];
  pts.forEach((p, i) => { pos.push(p[0] - w / 2, p[1], p[2], p[0] + w / 2, p[1], p[2]); if (i) { const q = 2 * i - 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } });
  const g = new K.THREE.BufferGeometry(), uv = [];
  pts.forEach((p, i) => uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1)));
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

export function build(K, { lod }) {
  const M = K.M, S = (n, min) => K.seg(n, min);
  BM.bones(K, SK, H);
  const lay = K.layer('glimmerwing.wing.' + REV, { albedo: (c, S) => paintWing(c, S, 'albedo'), height: (c, S) => paintWing(c, S, 'height'), team: (c, S) => paintWing(c, S, 'team'), alpha: true });
  // (the dust: the scales give back a faint green light at night)
  // (fig22: the wing's ground was painted near pure white, albedo about 1, with a strong sheen and a white glow: under the
  // dusk and night exposure the broad flat sheet, lit face-on or at a grazing angle over its whole face, went to a blank
  // white shape with a bloom halo. Now a pale luna green at most about 0.75, half the sheen, and a glow that is green and
  // weaker, so the eye-spots, veins and margin still read in moonlight)
  const mTop = M.custom({ name: 'glimmerwing.wing', color: 0xffffff, team: 1, layer: lay, alpha: 'cutout', side: lod === 2 ? 'double' : 'front', rough: 0.6, sheen: 0.45, bump: 0.4, grime: 0, ao: 0.15, emissive: 0xb0ffc8, glow: 0.03, night: 0.14 });
  const layU = K.layer('glimmerwing.under.' + REV, { albedo: (c, S) => paintWing(c, S, 'albedo', true), height: (c, S) => paintWing(c, S, 'height', true), team: (c, S) => paintWing(c, S, 'team', true), alpha: true });
  const mUnder = M.custom({ name: 'glimmerwing.under', color: 0xffffff, team: 1, layer: layU, alpha: 'cutout', side: 'front', rough: 0.65, sheen: 0.35, bump: 0.3, grime: 0, ao: 0.15, emissive: 0xb0ffc8, glow: 0.02, night: 0.09 });
  const furW = M.custom({ name: 'glimmerwing.fur', color: 0xf0eee4, rough: 1, layer: 'fur', bump: 1.6 });
  const furA = M.custom({ name: 'glimmerwing.abdomen', color: 0xf0eadc, rough: 1, layer: 'fur', bump: 1.4 });
  const furM = M.custom({ name: 'glimmerwing.collar', color: 0x6a2840, rough: 1, layer: 'fur', bump: 1.4 });
  const legM = M.custom({ name: 'glimmerwing.leg', color: 0x8a3c56, rough: 0.9, layer: 'fur', bump: 1 });
  const comb = K.layer('glimmerwing.comb', { alpha: true, albedo: (c, S) => {
    c.clearRect(0, 0, S, S); c.strokeStyle = '#c8a860'; c.lineCap = 'round';
    c.lineWidth = S * 0.04; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, 0); c.stroke();
    c.lineWidth = S * 0.028;
    for (let i = 0; i < 22; i++) { const v = 0.03 + i / 24, y = (1 - v) * S, L = S * 0.48 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.5) * (1 - 0.7 * v);
      for (const sd of [1, -1]) { c.beginPath(); c.moveTo(S / 2, y); c.lineTo(S / 2 + sd * L, y - L * 0.5); c.stroke(); } }
  } });
  const ant = M.custom({ name: 'glimmerwing.antenna', color: 0xffffff, layer: comb, alpha: 'cutout', side: 'double', rough: 1, grime: 0 });
  // (the compound eyes: dark, glossy and finely faceted, a moth's great domes)
  const eyeM = M.custom({ name: 'glimmerwing.eye2', color: 0x241a1c, rough: 0.22, layer: 'mottle', bump: 0.5 });
  const palpM = M.custom({ name: 'glimmerwing.palp', color: 0xc8b8a4, rough: 1, layer: 'fur', bump: 1.2 });
  const spot = M.glow(0xd8ffc0, 0.15, { night: 1.6 });
  // the owner's colour: fey silk
  const fringeL = K.layer('glimmerwing.fringe', { alpha: true, albedo: (c, S) => {
    // threads along u (down the fringe): canvas x is u; v runs along the edge
    c.clearRect(0, 0, S, S); c.fillStyle = '#ffffff'; c.fillRect(0, 0, S * 0.18, S);
    for (let i = 0; i < 40; i++) { const y = (i + 0.5) / 40 * S; c.fillRect(0, y - S * 0.006, S * (0.8 + 0.2 * ((i * 7) % 5) / 5), S * 0.012); }
  } });
  const mFringe = M.custom({ name: 'glimmerwing.fringe', color: 0xffffff, team: 1, layer: fringeL, alpha: 'cutout', side: 'double', rough: 0.85, sheen: 0.4, grime: 0 });
  const mCloth = M.custom({ name: 'glimmerwing.cloth', color: 0xffffff, team: 1, rough: 0.85, layer: 'rough', bump: 0.4, sheen: 0.4, side: 'double', grime: 0.1 });

  // ---- the wings
  const cF = [16, 8, 4][lod], rF = [8, 4, 2][lod];
  for (const [Sd, s] of [['L', 1], ['R', -1]]) {
    const xm = H('fwT' + Sd)[0] * s;
    const fw = (x, z) => { const k = sm(xm - 0.12, xm + 0.12, x); return { ['fw' + Sd]: 1 - k, ['fwT' + Sd]: k }; };
    const hm = H('hwT' + Sd)[0] * s, t1 = H('tail1' + Sd)[2], t2 = H('tail2' + Sd)[2];
    const hw = (x, z) => {
      const kt = sm(t1 + 0.06, t1 - 0.06, z), k2 = sm(t2 + 0.06, t2 - 0.06, z), kx = sm(hm - 0.1, hm + 0.1, x), o = {};
      const wing = 1 - kt; o['hw' + Sd] = wing * (1 - kx); o['hwT' + Sd] = wing * kx + 1e-4; o['tail1' + Sd] = kt * (1 - k2) + 1e-4; o['tail2' + Sd] = kt * k2 + 1e-4; return o;
    };
    for (const down of lod === 2 ? [false] : [false, true]) {
      const a = sheet(K, FORE, s, cF, rF, down, fw), b = sheet(K, HIND, s, Math.round(cF * 0.6), Math.round(rF * 2), down, hw);
      K.skin(a.g, down ? mUnder : mTop, a.w, { label: down ? 'forewing under' : 'forewing' });
      K.skin(b.g, down ? mUnder : mTop, b.w, { label: down ? 'hindwing under' : 'hindwing' });
    }
    // the eye-spots' windows: a faint lit disc over each, bright at night
    if (lod < 2) for (const Wg of [FORE, HIND]) {
      const p = toModel(Wg, Wg.eye[0], Wg.eye[1]), rx = Wg.er * 0.5 * 1.2 * 0.5 * (Wg.x1 - Wg.x0) * 2, rz = Wg.er * 1.1 * 0.6 * Math.abs(Wg.z1 - Wg.z0);
      const g = K.ball(1, 8, 4); g.scale(rx, 0.003, rz);
      const wts = Wg === FORE ? fw(p[0], p[2]) : hw(p[0], p[2]), b0 = Object.keys(wts).reduce((x, y) => (wts[x] > wts[y] ? x : y));
      K.mesh(g, spot, { bone: b0, space: 'model', pos: [p[0] * s, p[1] + 0.004, p[2]], shadow: false });
    }
    // the costa: a little thickness along the forewing's leading edge so the wing never vanishes edge-on
    if (lod < 2) {
      const cb = (t) => { const c = FORE.costa, u = 1 - t, q = (k) => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[1][k + 2] + t * t * t * c[1][k + 4]; return [q(0), q(1)]; };
      const pts = [0.02, 0.3, 0.6, 0.85, 1].map((t) => { const [a, b] = cb(t), p = toModel(FORE, a, b + 0.01); p[1] += 0.06 * (p[0] - 0.05); return [p[0] * s, p[1] + 0.004, p[2]]; });
      K.skin(K.tube(pts, 0.008, { seg: S(10, 5), radial: 4 }), furM, (i, x, y, z) => fw(x * s, z), { label: 'costa' });
    }
  }
  // ---- the body: fat and densely furred, white, about a fifth of the span long: a thick round thorax with the maroon
  // collar of long hair in front of it, a fat abdomen tapering behind
  const bodyW = autoW(['body', 'abd1', 'abd2'], 6), hp = P0.hip;
  const th = [[-0.09, 0.07], [-0.06, 0.115], [-0.01, 0.135], [0.04, 0.13], [0.085, 0.1], [0.105, 0.06]].map(([z, r]) => ({ p: [0, hp, z], rx: r, ry: r * 0.95 }));
  K.skin(K.loft(lod === 2 ? [th[0], th[2], th[4], th[5]] : th, { seg: S(16, 6) }), furW, bodyW, { label: 'thorax' });
  // (the pile: long and dense, standing out and lying back; off the top, where the saddle-cloth lies)
  if (lod < 2) C.furShell(K, { weights: (x, y, z) => bodyW(0, x, y, z), rings: th, s: [0.02, 0.98], around: [2.4, 7.0], layers: 3, length: 0.05, width: 0.016, lift: 0.6, droop: 0.2, flow: 'back', rows: 9, cols: 14, color: 0xf6f4ee, seed: 4 });
  // the collar: a thick ruff of maroon fur across the front of the thorax, joining the forewings' leading edges
  const col = [{ p: [0, hp + 0.004, 0.08], rx: 0.115, ry: 0.11 }, { p: [0, hp + 0.004, 0.105], rx: 0.1, ry: 0.095 }, { p: [0, hp + 0.002, 0.125], rx: 0.07, ry: 0.065 }];
  K.skin(K.loft(col, { seg: S(14, 6) }), furM, bodyW, { label: 'collar' });
  // the abdomen: fat and furred, faintly ringed, tapering to a blunt tip
  const ab = [[-0.07, 0.09], [-0.14, 0.11], [-0.23, 0.105], [-0.31, 0.085], [-0.38, 0.05], [-0.42, 0.015]].map(([z, r], i) => ({ p: [0, hp - 0.015 - 0.05 * (i / 5) * (i / 5), z], rx: r, ry: r * 0.9 }));
  K.skin(K.loft(lod === 2 ? [ab[0], ab[2], ab[4], ab[5]] : ab, { seg: S(14, 5) }), furA, bodyW, { label: 'abdomen' });
  if (lod < 2) C.furShell(K, { weights: (x, y, z) => bodyW(0, x, y, z), rings: ab, s: [0, 0.92], layers: 2, length: 0.035, width: 0.014, lift: 0.45, droop: 0.2, flow: 'path', rows: 10, cols: 12, color: 0xf0eee2, seed: 8 });
  // ---- the head: furred white, tucked under the collar, two big dark eyes, the broad feathered antennae
  {
    const hc = [0, hp - 0.01, 0.16];
    K.mesh(K.ball(0.058, S(12, 6), S(9, 5)), furW, { bone: 'head', space: 'model', pos: hc, scale: [1.1, 0.95, 0.9] });
    if (lod < 2) C.furShell(K, { bone: 'head', path: [add(hc, [0, 0, -0.03]), add(hc, [0, 0, 0.04])], radius: 0.05, s: [0, 1], around: [0.2, 2.9], layers: 2, length: 0.025, width: 0.012, lift: 0.6, droop: 0.1, flow: 'back', rows: 3, cols: 8, color: 0xf6f4ee, seed: 9 });
    // a moth's face: the furred frons between two great domed eyes on the sides of the head, a tuft between the
    // antennae, two shaggy palps jutting forward under it and the proboscis coiled beneath
    K.mesh(K.ball(0.03, S(8, 5), S(6, 4)), furW, { bone: 'head', space: 'model', pos: add(hc, [0, -0.008, 0.05]), scale: [1.1, 1.15, 0.7], label: 'frons' });
    K.mesh(K.ball(0.026, S(8, 4), S(6, 3)), furM, { bone: 'head', space: 'model', pos: add(hc, [0, 0.045, 0.012]), scale: [1.4, 0.7, 1.1], label: 'tuft' });
    for (const s of [1, -1]) {
      K.mesh(K.ball(0.04, S(12, 6), S(9, 5)), eyeM, { bone: 'head', space: 'model', pos: add(hc, [0.05 * s, 0.002, 0.02]), scale: [0.85, 1.05, 1.05], label: 'eye' });
      K.mesh(K.cone(0.016, 0.06, S(6, 4)).rotateX(Math.PI / 2 + 0.5), palpM, { bone: 'head', space: 'model', pos: add(hc, [0.014 * s, -0.04, 0.07]), label: 'palp' });
      if (!lod) K.mesh(K.ball(0.01, 5, 4), furW, { bone: 'head', space: 'model', pos: add(hc, [0.016 * s, -0.026, 0.06]) });
      const Sd = s > 0 ? 'L' : 'R', a0 = H('ant1' + Sd), a2 = T('ant2' + Sd);
      const aw = autoW(['ant1' + Sd, 'ant2' + Sd], 6), d = sub(a2, a0);
      // (two combs crossed in a shallow V along the shaft, as the real antenna's two rows of branches)
      const g = (lod === 2 ? [0] : [-0.5, 0.5]).map((r) => BM.cardGeo(K, a0, d, BM.V3.len(d) * 1.1, 0.075, { cell: [0, 0, 1, 1], n: lod ? 2 : 5, up: [r * s, 1, -0.25], droop: -0.05 }));
      K.skin(BM.merge(K, g), ant, aw, { label: 'antennae' });
    }
  }
  if (!lod) {
    // the coiled proboscis: a dark watch-spring under the face
    const hc = [0, hp - 0.01, 0.16], pts = [];
    for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 3.2, r = 0.022 * (1 - i / 18); pts.push(add(hc, [0, -0.052 + Math.cos(a) * r, 0.055 + Math.sin(a) * r])); }
    K.mesh(K.tube(pts, 0.0035, { seg: 14, radial: 4 }), legM, { bone: 'head', space: 'model', label: 'proboscis' });
  }
  // ---- legs: three pairs, maroon and furred, folded under the body in flight
  if (lod < 2) for (const Sd of ['L', 'R']) for (let k = 0; k < 3; k++) for (const bn of ['fem' + k + Sd, 'tib' + k + Sd]) {
    const a = H(bn), b = T(bn), d = sub(b, a), L = BM.V3.len(d);
    K.mesh(K.cyl(0.003, 0.005, L, S(5, 3)), legM, { bone: bn, space: 'model', pos: lerp3(a, b, 0.5), q: K.qUp(d) });
  }
  // ---- the owner's colour: a fey silk saddle-cloth over the thorax and two ribbons from it trailing between the tails
  {
    // draped silk: caught behind the head on the collar's back, laid over the thorax and the start of the abdomen
    // and falling down the flanks in soft folds, its back hem hanging lower than its front, so it reads as a cloth
    // thrown over the back and not a cap on the head; a fringe of threads hangs from the side edges
    const n = lod ? 6 : 12, m = lod ? 2 : 5, z0 = 0.0, z1 = -0.24, A = 1.6;
    const at = (i, j) => {
      const u = i / n, v = j / m, side = Math.abs(2 * u - 1), a = Math.PI / 2 + A * (2 * u - 1) * (0.8 + 0.25 * v), zz = z0 + (z1 - z0) * v;
      const ring = zz > -0.07 ? Math.max(0, 1 - Math.pow(zz / 0.12, 2)) : Math.max(0, 1 - Math.pow((zz + 0.07) / 0.3, 2)) * 0.7;
      const fold = (lod ? 0 : 0.006) * Math.sin(u * Math.PI * 9) * side * (0.4 + v);
      const r = 0.135 * Math.sqrt(ring) * (zz > -0.07 ? 1 : 1.15) + 0.016 + 0.01 * side + fold, sag = side > 0.6 ? 0.03 * (0.5 + v) * (side - 0.6) / 0.4 : 0;
      return [Math.cos(a) * r, hp + Math.sin(a) * r * 0.95 - sag - (zz < -0.07 ? 0.02 : 0), zz];
    };
    const g = new K.THREE.BufferGeometry(), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { pos.push(...at(i, j)); uv.push(i / n, j / m); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j, r = q + m + 1; idx.push(q, r, q + 1, r, r + 1, q + 1); }
    g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, mCloth, { bone: 'body', space: 'model', label: 'saddle-cloth' });
    // the fringe: a band of threads hanging from each side's lower edge (a strip of alpha-cut card, threads painted)
    if (lod < 2) for (const i of [0, n]) {
      const fp = [], fu = [], fi = [];
      for (let j = 0; j <= m; j++) { const p = at(i, j), dn = 0.03; fp.push(...p, p[0] * 1.08, p[1] - dn, p[2]); fu.push(0, j / m, 1, j / m); if (j) { const q = 2 * j - 2; fi.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
      const f = new K.THREE.BufferGeometry(); f.setAttribute('position', new K.THREE.Float32BufferAttribute(fp, 3)); f.setAttribute('uv', new K.THREE.Float32BufferAttribute(fu, 2)); f.setIndex(fi); f.computeVertexNormals();
      K.mesh(f, mFringe, { bone: 'body', space: 'model', label: 'saddle-cloth' });
    }
    for (const s of [1, -1]) {
      const pts = []; const N = lod === 2 ? 4 : 9;
      for (let i = 0; i <= N; i++) { const u = i / N, z = -0.07 - 0.62 * u, top = u < 0.5 ? hp + 0.07 - 0.06 * u : hp + 0.04 - 0.1 * (u - 0.5);
        pts.push([s * (0.03 + 0.03 * u) + 0.015 * Math.sin(u * 7 + s), top, z]); }
      K.skin(strip(K, pts, 0.04), mCloth, (i) => { const z = pts[Math.floor(i / 2)][2]; return z > -0.2 ? { abd1: 1 } : { abd2: 1 }; }, { label: 'ribbons' });
    }
  }
  // the dust: fine bright motes shed from the forewings' outer halves, a few as it hovers, a drifting cloud of them in
  // the attack (the projectile, the old witchfire, is drawn to match: a drifting cloud of the same motes)
  for (const Sd of ['L', 'R']) K.emit('motes', { bone: 'fwT' + Sd, pos: [0, 0, -0.15], rate: { attack: 36, idle: 1.5 }, life: 1.6, radius: 0.35, scale: 0.25, col: 0xe0ffe8, color: 0xe0ffe8, color2: 0xffffff });
  return { data: {} };
}

export function pose(P, clip, phase, o) {
  BM.birdPose(P, W.pose(CLIP[clip] || 'idle', phase, 'glimmerwing', { seed: 0, alt: FLY }), (o && o.data) || P.data || {}, { fly: FLY, pmap: [], smap: [] });
}
export const PAGES = { wing: (c, S, m) => paintWing(c, S, m), under: (c, S, m) => paintWing(c, S, m, true) };
