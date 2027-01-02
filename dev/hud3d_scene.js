// The HUD's console, both factions, as real models built with the game's kit and parts libraries, lit by the game's
// stage and rendered straight on (a long lens: near-orthographic) to images with alpha. Units: the layout is given in
// "u" (the HUD's CSS pixels before its scale, as in style.css), one tile = TU u.
import * as K from '../view3d/kit.js';
import * as RIG from '../view3d/rig.js';
import { makeStage, LIGHTS } from '../view3d/stage.js';
import * as CC from '../view3d/parts/concord.js';
import * as CT from '../view3d/parts/court.js';
const THREE = K.THREE, TU = 250;

// ---------------------------------------------------------------- the layout (u, y down, #hud's top-left at 0,0)
// The console is three pieces, each its own image: the minimap's frame (left), the command card's housing (right), and
// the deck between them, a strip that repeats every PERIOD u and slides down out of the way when nothing is selected
// (the page's compact mode). Every border is slender: the deck's rail 9 u, the frames 10 to 12 u.
export const PERIOD = 200;
export function layout(Wu = 1778) {
  const L = { Wu };
  L.mm = { x0: 10, y0: 12, x1: 190, y1: 192, r: 3 };       // the minimap's picture (#minimap 180 x 180)
  L.mmB = 12;                                               // its frame's width
  L.cmdX0 = Wu - 320;                                       // the command card's housing (#cmdcard 320 wide)
  L.cmdTop = 8;                                             // its top edge
  L.cmdIn = { x0: L.cmdX0 + 7, y0: 17 };                    // the inside of its frame: the keys' panel
  L.deck = { x0: 186, x1: L.cmdX0 + 14, top: 16, rail: 9 }; // the deck: its rail's top and depth
  L.sep = 55.5;                                             // a fine inlaid line under the group tabs (#groups 27..53)
  L.top = -24; L.bottom = 200;                              // what the images cover
  return L;
}
// the pieces' places in u (the console sheet is the three side by side: left, right, deck)
// (the crest is built at x 1000 of a console 2400 wide and laid by the page at the middle of the deck's rail)
export const PIECES = { left: { x0: 0, x1: 222 }, right: { w: 360 }, deck: { x0: 1000, w: 212 }, crest: { x0: 950, w: 100, cx: 1000 } };

// ---------------------------------------------------------------- geometry helpers (u in, world out)
function mk(L) {
  const X = (x) => (x - L.Wu / 2) / TU, Y = (y) => (L.bottom - y) / TU, D = (d) => d / TU;
  const rr = (s, x0, y0, x1, y1, r) => {
    // a rounded rectangle path in world units (y up), counter-clockwise
    const a = X(x0), b = X(x1), c = Y(y1), d = Y(y0), q = Math.min(D(r), (b - a) / 2, (d - c) / 2);
    s.moveTo(a + q, c); s.lineTo(b - q, c); s.quadraticCurveTo(b, c, b, c + q); s.lineTo(b, d - q); s.quadraticCurveTo(b, d, b - q, d);
    s.lineTo(a + q, d); s.quadraticCurveTo(a, d, a, d - q); s.lineTo(a, c + q); s.quadraticCurveTo(a, c, a + q, c); return s;
  };
  // a slab: a rounded rect with holes, extruded `dep` u from z0 (u) toward the camera, its front edges rounded by bev
  const slab = (R, holes, z0, dep, bev = 0, segs = 3) => {
    const s = rr(new THREE.Shape(), R.x0, R.y0, R.x1, R.y1, R.r || 0);
    for (const h of holes || []) s.holes.push(rr(new THREE.Path(), h.x0, h.y0, h.x1, h.y1, h.r || 0));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, D(dep - 2 * bev)), bevelEnabled: bev > 0, bevelThickness: D(bev), bevelSize: D(bev), bevelSegments: segs, curveSegments: 10 });
    g.translate(0, 0, D(z0 + bev));
    return g;
  };
  const rod = (x0, y0, x1, y1, r, z) => {
    const len = Math.hypot(x1 - x0, y1 - y0), g = K.cyl(D(r), D(r), D(len), 16);
    const ang = Math.atan2(-(y1 - y0), x1 - x0);
    g.rotateZ(ang - Math.PI / 2); g.translate(X((x0 + x1) / 2), Y((y0 + y1) / 2), D(z));
    return g;
  };
  const at = (x, y, z) => [X(x), Y(y), D(z)];
  // a rod between two points given in u (x, y, z)
  const rod3 = (p, q, r, seg = 8) => {
    const a = new THREE.Vector3(...at(...p)), b = new THREE.Vector3(...at(...q)), len = a.distanceTo(b), g = K.cyl(D(r), D(r), len, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g;
  };
  // a moulding swept round a rounded rectangle R (u): prof is its section as [d, z] (u): d the distance outward from
  // R's edge (negative: inward), z the height toward the camera. The section is walked in order, so a bead, a cove or
  // an ogee is just its points; the loop's corners are arcs of R.r + d.
  const sweep = (R, prof, cseg = 8) => {
    const loop = [], r0 = R.r || 0, cx = [R.x1 - r0, R.x0 + r0, R.x0 + r0, R.x1 - r0], cy = [R.y1 - r0, R.y1 - r0, R.y0 + r0, R.y0 + r0];
    // corners in turn (u, y down): bottom-right, bottom-left, top-left, top-right; each an arc of normals
    for (let k = 0; k < 4; k++) for (let i = 0; i <= cseg; i++) { const a = (k * Math.PI) / 2 + (i / cseg) * (Math.PI / 2); loop.push([cx[k], cy[k], Math.cos(a), Math.sin(a)]); }
    // (a long loop is cut finer along its straight runs, so a section that changes along it has points to change at)
    const fine = [];
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L2 / (typeof prof === 'function' ? 3 : 1e9)));
      for (let j = 0; j < k; j++) { const f = j / k; fine.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2], a[3]]); }
    }
    const n = fine.length, sec = typeof prof === 'function' ? prof : () => prof, m = sec(0).length, pos = [], uv = [], idx = [];
    let along = 0, total = 0;
    for (let i = 0; i < n; i++) total += Math.hypot(fine[(i + 1) % n][0] - fine[i][0], fine[(i + 1) % n][1] - fine[i][1]);
    for (let i = 0; i < n; i++) {
      const [px, py, nx, ny] = fine[i];
      if (i) along += Math.hypot(px - fine[i - 1][0], py - fine[i - 1][1]);
      const pr = sec(along / total, along);
      for (let j = 0; j < m; j++) { const d = r0 + pr[j][0]; pos.push(X(px + nx * d), Y(py + ny * d), D(pr[j][1])); uv.push(along / TU, j / (m - 1) * 0.2); }
    }
    for (let i = 0; i < n; i++) { const a = i, b = (i + 1) % n; for (let j = 0; j < m - 1; j++) idx.push(a * m + j, b * m + j, b * m + j + 1, a * m + j, b * m + j + 1, a * m + j + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    // (face the camera: flip the winding if the section was walked the other way)
    const nz = g.attributes.normal; let sum = 0; for (let i = 0; i < nz.count; i++) sum += nz.getZ(i);
    if (sum < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  };
  // a height field over [x0, x1] x [y0, y1] (u) at `step`: fz(x, y) gives z (u), or null where there is a hole;
  // its uv runs v along x (so a wood grain runs along the piece), scaled by rep repeats a tile
  const field = (x0, y0, x1, y1, step, fz, rep = 4) => {
    const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, pos = [], uv = [], idx = [], Z = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = Math.min(x1, x0 + i * step), y = Math.min(y1, y0 + j * step), z = fz(x, y);
      Z.push(z); pos.push(X(x), Y(y), D(z === null ? 0 : z)); uv.push((y / TU) * rep, (x / TU) * rep);
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (Z[a] !== null && Z[c] !== null && Z[b] !== null) idx.push(a, c, b);
      if (Z[b] !== null && Z[c] !== null && Z[d] !== null) idx.push(b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return { X, Y, D, slab, rod, rod3, at, sweep, field };
}


// ---------------------------------------------------------------- shared pieces
const GLOW = 0x7dffcf;                // the Court's light: the cool green-teal of its groves and vents
const sweepRect = (R, d) => ({ x0: R.x0 - d, y0: R.y0 - d, x1: R.x1 + d, y1: R.y1 + d, r: (R.r || 0) + d });
// a frame's straight runs round a rectangle, for things set along it: [x, y, along-angle, outward nx, ny] every `step`
function along(R, step, skip = () => false) {
  const out = [];
  const run = (x0, y0, x1, y1, nx, ny) => { const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.floor(len / step)); for (let i = 0; i <= n; i++) { const f = i / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f; if (!skip(x, y)) out.push([x, y, Math.atan2(y1 - y0, x1 - x0), nx, ny]); } };
  run(R.x0 + R.r, R.y0, R.x1 - R.r, R.y0, 0, -1); run(R.x1, R.y0 + R.r, R.x1, R.y1 - R.r, 1, 0);
  run(R.x1 - R.r, R.y1, R.x0 + R.r, R.y1, 0, 1); run(R.x0, R.y1 - R.r, R.x0, R.y0 + R.r, -1, 0);
  return out;
}

// ---------------------------------------------------------------- the idle lamps (a lit one is a sprite the page lays over)
// the lamp is the small ornament on the command housing's upper left corner
export const LAMP = (L) => ({ x: L.cmdX0 + 3.5, y: L.cmdTop + 4.5, r: 7 });
function concordLamp(K, L, lit) {
  const G = mk(L), { x, y } = LAMP(L), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' });
  const brass = K.M.brass({ color: 0xe0b058, rough: 0.27, grime: 0.25 });
  mesh(K.cyl(G.D(5.6), G.D(6.2), G.D(2.4), 24).rotateX(Math.PI / 2).translate(...G.at(x, y, 0.6)), brass);
  mesh(K.ball(G.D(3.9), 18, 10).scale(1, 1, 0.7).translate(...G.at(x, y, 2)), lit ? K.M.glow(0xff5a2a, 2.4, { color: 0xff7040, rough: 0.15 }) : K.M.custom({ name: 'lampGlass', color: 0x6a1812, metal: 0.2, rough: 0.12, grime: 0 }));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; mesh(G.rod(x + Math.cos(a) * 4.6, y + Math.sin(a) * 4.6, x + Math.cos(a) * 1.2, y + Math.sin(a) * 1.2, 0.55, 4.4), brass); }
}
function courtLamp(K, L, lit) {
  const G = mk(L), { x, y } = LAMP(L), M = CT.mats(K), mesh = (g, mat, color) => K.mesh(g, mat, { bone: 'root', color });
  mesh(K.torus(G.D(5), G.D(1.1), 8, 28).translate(...G.at(x, y, 3)), M.moonsilver());
  mesh(K.ball(G.D(4.6), 18, 10).scale(1, 1, 0.7).translate(...G.at(x, y, 3.6)), lit ? M.glow(0xffc060, 2.4, 3) : M.glow(GLOW, 1.5, 2.5), lit ? 0xffc060 : GLOW);
}

// ---------------------------------------------------------------- Brass Concord: brass and riveted iron, slender
function concordMats(K) {
  return {
    iron: K.M.plate({ color: 0x4a4641, rough: 0.42, grime: 0.3, rep: [1, 1] }),
    brass: K.M.brass({ color: 0xe0b058, rough: 0.25, grime: 0.2 }),
    blued: K.M.steel({ color: 0x3a5486, rough: 0.24, grime: 0.2 }), steel: K.M.steel({ color: 0xb4b9c0, rough: 0.28, grime: 0.2 }),
    // the panels' backs: dark oxblood leather, calm under text
    hide: K.M.hide({ color: 0x2a1210, rough: 0.55, grime: 0.2, rep: [5, 5], bump: 0.6 }), enamel: K.M.paint(0x19150f, { metal: 0.2, rough: 0.4, grime: 0.15 }),
  };
}
// a fine bead along a frame's outer edge, a fillet round its inner edge (sections in [d, z]: d outward from the edge)
const C_OUTER = [[-2.6, -0.5], [-2.0, 1.0], [-1.1, 1.7], [-0.25, 1.0], [0.2, -4]];
const C_INNER = [[-0.5, -4], [0, 0.2], [0.6, 1.0], [1.4, 0.4], [1.8, -0.5]];
// a small brass rosette with a blued screw: the one ornament a corner carries
function rosette(K, G, m, x, y, r = 3.8) {
  const mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' });
  const pts = []; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = r * (i % 2 ? 0.78 : 1); pts.push([G.X(x) + Math.cos(a) * G.D(rr), G.Y(y) + Math.sin(a) * G.D(rr)]); }
  mesh(K.extrude(pts, G.D(1.2), G.D(0.4)).translate(0, 0, G.D(0.2)), m.brass);
  mesh(K.ball(G.D(r * 0.48), 14, 8).scale(1, 1, 0.5).translate(...G.at(x, y, 1.6)), m.blued);
}
// a corner bracket: a brass angle plate along both edges from a corner (sx, sy: which way its arms run), three rivets
function bracket(K, G, m, x, y, sx, sy, arm = 34, w = 8) {
  const mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), P = [], h = w / 2;
  for (const [a, b] of [[-h, -h], [arm, -h], [arm + 2, 0], [arm, h], [h, h], [h, arm], [0, arm + 2], [-h, arm]]) P.push([G.X(x + sx * a), G.Y(y + sy * b)]);
  if (sx * sy < 0) P.reverse();
  mesh(K.extrude(P, G.D(1.2), G.D(0.45)).translate(0, 0, G.D(1.1)), m.brass);
  // a fine engraved line inside its edge
  for (const [a0, b0, a1, b1] of [[h + 2, -h + 1.4, arm - 2, -h + 1.4], [-h + 1.4, h + 2, -h + 1.4, arm - 2]]) mesh(G.rod(x + sx * a0, y + sy * b0, x + sx * a1, y + sy * b1, 0.3, 1.5), m.iron);
  K.rivets([G.at(x + sx * (arm - 3), y, 2), G.at(x, y + sy * (arm - 3), 2), G.at(x + sx * (arm * 0.5), y, 2), G.at(x, y + sy * arm * 0.5, 2)], G.D(1.3), m.steel, { bone: 'root' });
}
// the crest at the middle of the deck's rail: a brass cog between two swept wings, a blued boss at its hub
function concordCrest(K, L) {
  const G = mk(L), m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), x = PIECES.crest.cx, y = L.deck.top + L.deck.rail / 2;
  mesh(K.gear(G.D(12), G.D(10.2), 16, G.D(2.4), 0).translate(...G.at(x, y, 1.6)), m.brass);
  mesh(K.cyl(G.D(7.5), G.D(7.5), G.D(1), 24).rotateX(Math.PI / 2).translate(...G.at(x, y, 2.6)), m.iron);
  mesh(K.ball(G.D(3.8), 16, 8).scale(1, 1, 0.5).translate(...G.at(x, y, 3.2)), m.blued);
  for (const sd of [-1, 1]) {
    const P = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; P.push([G.X(x + sd * (10 + 30 * t)), G.Y(y - 1 - 8 * Math.sin(t * 2.6) * (1 - t * 0.3))]); }
    for (let i = 10; i >= 0; i--) { const t = i / 10; P.push([G.X(x + sd * (10 + 30 * t)), G.Y(y + 4 - 3 * t)]); }
    if (sd < 0) P.reverse();
    mesh(K.extrude(P, G.D(1.1), G.D(0.4)).translate(0, 0, G.D(1.2)), m.brass);
    for (let k = 1; k <= 4; k++) mesh(G.rod(x + sd * (12 + 6 * k), y + 3 - 0.4 * k, x + sd * (15.5 + 6 * k), y - 4 - 0.8 * k, 0.4, 2), m.iron);
  }
}
function concordLeft(K, L) {
  const G = mk(L), m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), mm = L.mm, B = L.mmB;
  const O = sweepRect(mm, B);
  mesh(G.slab(O, [sweepRect(mm, 2.4)], -3.2, 3.6, 0.6), m.iron);
  mesh(G.sweep(O, C_OUTER), m.brass);
  // the bezel round the chart: a chamfer up from the glass to a bead
  mesh(G.sweep(mm, [[-0.6, -6], [0, -1], [0.7, 1.1], [1.6, 1.8], [2.6, 1.1], [3.0, -0.4]]), m.brass);
  // the glass's thin dark edge
  mesh(G.slab(sweepRect(mm, 0.8), [mm], -1.5, 1, 0), K.M.paint(0x050608, { rough: 0.1, grime: 0 }));
  for (const [x, y] of [[mm.x1 + 6.2, mm.y1 + 6.2], [mm.x0 - 6.2, mm.y1 + 6.2]]) rosette(K, G, m, x, y);
  // the top corners carry the craft: riveted brass brackets, a rosette in the left one, a pressure gauge in the right
  bracket(K, G, m, mm.x0 - 6.2, mm.y0 - 6.2, 1, 1);
  bracket(K, G, m, mm.x1 + 6.2, mm.y0 - 6.2, -1, 1);
  rosette(K, G, m, mm.x0 - 6.2, mm.y0 - 6.2, 4.6);
  CC.gauge(K, 'root', { size: G.D(27), pos: G.at(mm.x1 + 3, mm.y0 - 3, -1), value: 0.55 });
  // a few small rivets down the band's long sides, between the rosettes
  const pts = [];
  for (let y = mm.y0 + 30; y < mm.y1 - 20; y += 40) pts.push(G.at(mm.x1 + 6.2, y, 0.4), G.at(mm.x0 - 6.2, y, 0.4));
  for (let x = mm.x0 + 30; x < mm.x1 - 20; x += 40) pts.push(G.at(x, mm.y0 - 6.2, 0.4));
  K.rivets(pts, G.D(1.25), m.steel, { bone: 'root' });
}
function concordRight(K, L) {
  const G = mk(L), m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), W = L.Wu;
  const O = { x0: L.cmdX0, y0: L.cmdTop, x1: W + 40, y1: 260, r: 6 }, I = { x0: L.cmdIn.x0, y0: L.cmdIn.y0, x1: W + 30, y1: 250, r: 3 };
  mesh(G.field(I.x0 - 2, I.y0 - 2, W + 4, L.bottom + 4, 8, () => -4, 2), m.enamel);
  mesh(G.slab(O, [I], -3.2, 3.6, 0.6), m.iron);
  mesh(G.sweep(O, C_OUTER), m.brass);
  mesh(G.sweep(I, C_INNER), m.brass);
  const pts = [];
  for (let x = L.cmdX0 + 40; x < W; x += 40) pts.push(G.at(x, (O.y0 + I.y0) / 2, 0.4));
  for (let y = I.y0 + 30; y < L.bottom; y += 40) pts.push(G.at((O.x0 + I.x0) / 2, y, 0.4));
  K.rivets(pts, G.D(1.15), m.steel, { bone: 'root' });
  bracket(K, G, m, (O.x0 + I.x0) / 2, (O.y0 + I.y0) / 2, 1, 1);
  concordLamp(K, L, false);
}
// the deck: a slender iron rail with a brass bead along its top, over a leather panel with a fine brass inlay under the
// group tabs. Everything along it repeats every PERIOD u, so the page can lay it at any width.
function concordDeck(K, L) {
  const G = mk(L), m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), D = L.deck, y0 = D.top, y1 = D.top + D.rail;
  mesh(G.field(D.x0, y1 - 2, D.x1, L.bottom + 4, 8, () => -4, 2), m.hide);
  mesh(G.slab({ x0: D.x0, y0, x1: D.x1, y1 }, [], -3.2, 3.6, 0.6), m.iron);
  mesh(G.rod(D.x0, y0 + 1.1, D.x1, y0 + 1.1, 1.5, 0.4), m.brass);
  mesh(G.rod(D.x0, y1 + 0.2, D.x1, y1 + 0.2, 0.7, -3.4), m.brass);
  mesh(G.rod(D.x0, L.sep, D.x1, L.sep, 0.55, -5.4), m.brass);
  const pts = [];
  for (let x = Math.ceil(D.x0 / 40) * 40; x < D.x1; x += 40) pts.push(G.at(x, (y0 + 2.6 + y1) / 2, 0.4));
  K.rivets(pts, G.D(1.2), m.steel, { bone: 'root' });
}

// ---------------------------------------------------------------- Verdant Court: living greenwood and silvered vine
function courtMats(K) {
  const M = CT.mats(K);
  // (the vine is a warm silver-green: the units' cool moonsilver read bluish against the console's dark green)
  return {
    M, green: M.polished([1, 1]), silver: K.M.custom({ name: 'court.hudSilver', color: 0xc9d6ae, metal: 1, rough: 0.3, layer: 'metal', bump: 0.25, grime: 0.3 }), leaf: K.M.custom({ name: 'hudLeaf', color: 0xffffff, rough: 0.55, grime: 0, sheen: 0.2 }),
    stone: M.glow(GLOW, 1.5, 2.5), back: K.M.hide({ color: 0x050d08, rough: 0.75, grime: 0.15, rep: [5, 5], bump: 0.5 }), thorn: K.M.custom({ name: 'hudThorn', color: 0x2a3326, rough: 0.4, grime: 0 }),
  };
}
const WOOD = 0x52633a, WOODL = 0x93a865, BACK = 0xffffff, LEAVES = [0x6f9e44, 0x5a8c3c, 0x86b452, 0x4e7d3a];
// a young leaf: a pointed oval with a fold down its middle, `len` u long, pointing at angle a (radians, screen: 0 right,
// -pi/2 up), its stalk at (x, y), lifted z
function leaf(K, G, c, x, y, z, a, len, tint) {
  const w = len * 0.42, pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([t * len, Math.sin(Math.PI * Math.pow(t, 0.8)) * w * 0.5]); }
  for (let i = 11; i > 0; i--) { const t = i / 12; pts.push([t * len, -Math.sin(Math.PI * Math.pow(t, 0.8)) * w * 0.5]); }
  const g = K.extrude(pts.map(([u, v]) => [G.D(u), G.D(v)]), G.D(0.35), G.D(0.15), 1);
  // (the fold: the two halves tilted up from the midrib)
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + Math.abs(P.getY(i)) * 0.5 + Math.sin(Math.PI * Math.min(1, P.getX(i) / G.D(len))) * G.D(0.8));
  g.computeVertexNormals();
  g.rotateZ(-a).translate(...G.at(x, y, z));
  K.mesh(g, c.leaf, { bone: 'root', color: tint });
  // its midrib, a hair of paler green
  const ca = Math.cos(a), sa = Math.sin(a);
  K.mesh(G.rod3([x, y, z + 0.9], [x + ca * len * 0.85, y + sa * len * 0.85, z + 1.2], 0.22, 4), c.leaf, { bone: 'root', color: 0xc8e090 });
}
// a moonstone in a silver cup, glowing softly
function stone(K, G, c, x, y, z, r = 2.4) {
  K.mesh(K.torus(G.D(r + 0.5), G.D(0.7), 8, 24).translate(...G.at(x, y, z)), c.silver, { bone: 'root' });
  K.mesh(K.ball(G.D(r), 16, 10).scale(1, 1, 0.75).translate(...G.at(x, y, z + 0.4)), c.stone, { bone: 'root', color: GLOW });
}
// a tendril: a fine silver spiral curling from (x, y) toward angle a
function tendril(K, G, c, x, y, z, a, len, turn = 1) {
  const P = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, r = len * (1 - 0.7 * t), ang = a + turn * t * 4.4, s = len * t * 0.9;
    P.push(G.at(x + Math.cos(a) * s + Math.cos(ang + turn * 1.57) * (len - r) * 0.5, y + Math.sin(a) * s + Math.sin(ang + turn * 1.57) * (len - r) * 0.5, z));
  }
  K.mesh(K.tube(P, G.D(0.38), { seg: 48, radial: 5 }), c.silver, { bone: 'root' });
}
// a greenwood rail from x0 to x1 at y, a silver vine wound round it (its turns, thorns and leaves keyed to x, so a rail
// repeats every PERIOD u)
function vineRail(K, G, c, x0, x1, y, r, o = {}) {
  K.mesh(G.rod(x0, y, x1, y, r, -r * 0.4), c.M.wood([1, 1]), { bone: 'root', color: 0x4a5a32 });
  // (its shadow line on whatever lies under it)
  K.mesh(G.rod(x0, y + r * 0.9, x1, y + r * 0.9, r * 0.5, -r * 1.5), c.thorn, { bone: 'root', color: 0x060806 });
  // a paler grain line along its lit upper side
  K.mesh(G.rod(x0, y - r * 0.55, x1, y - r * 0.55, r * 0.18, r * 0.3), c.green, { bone: 'root', color: WOODL });
  const pitch = 25, Rh = r + 0.4, P = [];
  for (let x = x0; x <= x1; x += 1.5) { const ph = (2 * Math.PI * x) / pitch; P.push(G.at(x, y - Rh * Math.sin(ph), -r * 0.4 + Rh * Math.cos(ph))); }
  K.mesh(K.tube(P, G.D(1.0), { seg: P.length * 2, radial: 6 }), c.silver, { bone: 'root' });
  if (o.bare) return;
  // where the vine crosses the top: thorns, and every so often a pair of young leaves and a curl
  for (let x = Math.ceil(x0 / pitch) * pitch; x < x1; x += pitch) {
    const k = ((Math.round(x) % PERIOD) + PERIOD) % PERIOD, xc = x + pitch / 4, h = K.hash(k, 7);
    K.mesh(K.cone(G.D(0.6), G.D(2.2), 6).translate(...G.at(xc, y - Rh - 1, -r * 0.4)), c.thorn, { bone: 'root' });
    if (k % 50 === 0) {
      leaf(K, G, c, xc, y - Rh, 0.8, -Math.PI / 2 - 0.7 - 0.3 * h, 8.5 + 2 * h, LEAVES[(k / 50) % 4]);
      leaf(K, G, c, xc + 1, y - Rh, 0.6, -Math.PI / 2 + 0.6 + 0.2 * h, 6.5 + 1.5 * h, LEAVES[(k / 50 + 1) % 4]);
    }
    if (k === 100) tendril(K, G, c, xc + 4, y - Rh, 0.4, -0.5, 5, -1);
  }
}
// a greenwood frame round R: a slender rounded moulding (width wd), a silver vine weaving along its crown with a finer
// strand crossing it, young leaves sprouting from it every so often and a thorn here and there
function vineFrame(K, G, c, R, wd, o = {}) {
  K.mesh(G.sweep(R, [[-0.6, -6], [0, -1], [1.2, 1.2], [wd * 0.3, 2.9], [wd * 0.55, 3.4], [wd * 0.8, 2.6], [wd, 0.6], [wd + 0.3, -5]]), c.green, { bone: 'root', color: WOOD });
  // the fine silver fillet at the opening
  K.mesh(G.sweep(R, [[-0.4, -3], [0, 0.5], [0.5, 1.4], [1.0, 0.9], [1.2, -0.5]]), c.silver, { bone: 'root' });
  // (the vine's swing grows and shrinks along it, so it never reads as a cable)
  const swing = (s) => 0.55 + 0.45 * Math.sin(s * 0.043 + 1.3) * Math.sin(s * 0.017);
  for (const [k, rr] of [[0, 0.95], [1, 0.45]]) K.mesh(G.sweep(R, (t, s) => {
    const ph = s * (2 * Math.PI / (k ? 17 : 29)) + k * 2, d = wd * 0.55 + wd * 0.3 * swing(s + k * 40) * Math.sin(ph), z = 3.6 + 0.9 * Math.cos(ph);
    return [[d - rr, z - 0.3], [d - rr * 0.4, z + rr * 0.6], [d + rr * 0.4, z + rr * 0.6], [d + rr, z - 0.3]];
  }), c.silver, { bone: 'root' });
  const mid = sweepRect(R, wd * 0.55);
  let i = 0;
  for (const [x, y, a, nx, ny] of along(mid, o.leafStep || 70, o.skip)) {
    const h = K.hash(i++, 13), out = Math.atan2(ny, nx), side = i % 2 ? 1 : -1;
    if (h < 0.75) leaf(K, G, c, x, y, 3.8, out + side * (0.9 + 0.3 * h), 7 + 3 * h, LEAVES[i % 4]);
    else K.mesh(K.cone(G.D(0.55), G.D(2.4), 6).rotateZ(-out - Math.PI / 2).translate(...G.at(x + nx * wd * 0.3, y + ny * wd * 0.3, 3.4)), c.thorn, { bone: 'root' });
  }
}
// a corner's sprig: three young leaves fanned outward from a corner, with a moonstone set where they spring from
function cornerSprig(K, G, c, x, y, a, seed, gem = true) {
  for (let i = 0; i < 3; i++) leaf(K, G, c, x, y, 3.6, a + (i - 1) * 0.6, 8.5 + 2 * K.hash(seed, i), LEAVES[(seed + i) % 4]);
  if (gem) stone(K, G, c, x, y, 4.4, 3);
}
// a blossom: five pale petals round a gold heart
function blossom(K, G, c, x, y, z, r, rot, tint = 0xf4e6ee) {
  for (let i = 0; i < 5; i++) {
    const a = rot + i * Math.PI * 2 / 5, P = [];
    for (let j = 0; j <= 10; j++) { const t = j / 10 * Math.PI; P.push([G.D(r * 0.5 * (1 - Math.cos(t))), G.D(r * 0.32 * Math.sin(t))]); }
    const g = K.extrude(P, G.D(0.3), G.D(0.12), 1);
    const Q = g.attributes.position; for (let k = 0; k < Q.count; k++) Q.setZ(k, Q.getZ(k) + Q.getX(k) * 0.25);
    g.computeVertexNormals(); g.rotateZ(-a).translate(...G.at(x, y, z));
    K.mesh(g, c.leaf, { bone: 'root', color: tint });
  }
  K.mesh(K.ball(G.D(r * 0.22), 10, 6).translate(...G.at(x, y, z + 0.6)), c.leaf, { bone: 'root', color: 0xe8c050 });
}
// a corner's cluster: a fan of young leaves round a larger glowing moonstone, two or three blossoms, a curl; it breaks
// the frame's outline a little, toward `a` (screen radians)
function cluster(K, G, c, x, y, a, seed, gem = 5.4) {
  const n = 7;
  for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5, h = K.hash(seed, i); leaf(K, G, c, x + Math.cos(a + t * 2.6) * 2, y + Math.sin(a + t * 2.6) * 2, 4 + h, a + t * 2.8, 12 + 6 * h * (1 - Math.abs(t)), LEAVES[(seed + i) % 4]); }
  for (let i = 0; i < 3; i++) { const b = a + (i - 1) * 1.1 + 0.3, d = Math.max(gem, 4) + 6 + 3 * K.hash(seed, 9 + i); blossom(K, G, c, x + Math.cos(b) * d, y + Math.sin(b) * d, 6.4, i === 1 ? 4.8 : 3.8, seed + i, i === 2 ? 0xe8f4ee : 0xf4e6ee); }
  tendril(K, G, c, x + Math.cos(a - 1.5) * (gem + 6), y + Math.sin(a - 1.5) * (gem + 6), 5, a - 1.2, 6, 1);
  if (gem) stone(K, G, c, x, y, 6, gem);
}
// the crest at the middle of the deck's rail: two sprigs crossed under a moonstone
function courtCrest(K, L) {
  const G = mk(L), c = courtMats(K), x = PIECES.crest.cx, y = L.deck.top + L.deck.rail / 2;
  for (const sd of [-1, 1]) {
    const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16; P.push(G.at(x - sd * (22 - 44 * t), y + 7 - 16 * t + 5 * t * t, 3 + 1.5 * Math.sin(Math.PI * t))); }
    K.mesh(K.tube(P, G.D(1.6), { seg: 40, radial: 8 }), c.green, { bone: "root", color: WOOD });
    for (let k = 0; k < 4; k++) { const t = 0.3 + k * 0.17, px = x - sd * (22 - 44 * t), py = y + 7 - 16 * t + 5 * t * t; leaf(K, G, c, px, py, 4.6, (k % 2 ? -1 : 1) * 0.9 + (sd > 0 ? -Math.PI * 0.3 : -Math.PI * 0.7), 10 + k, LEAVES[k % 4]); }
  }
  blossom(K, G, c, x - 11, y - 8, 6.5, 4, 0.4); blossom(K, G, c, x + 11, y - 8, 6.5, 4, 1.1);
  stone(K, G, c, x, y - 3, 6.5, 5.2);
}
function courtLeft(K, L) {
  const G = mk(L), c = courtMats(K), mm = L.mm, B = L.mmB;
  // a dark backing under the frame, so the game view never shows between its strands
  K.mesh(G.slab(sweepRect(mm, B - 1), [sweepRect(mm, 1)], -4, 2), c.back, { bone: 'root', color: BACK });
  vineFrame(K, G, c, Object.assign({}, mm, { r: 4 }), B, { skip: (x, y) => y > 196 || x < 2 || (y < 30 && (x < 30 || x > 170)) });
  cluster(K, G, c, mm.x0 + 16, mm.y0 - 5, -Math.PI / 2 - 0.3, 1);   // (on the frame's top edge, not at the corner: its leaves reach 20 u, and the screen's edge is 10 u away)
  cluster(K, G, c, mm.x1 + 4.5, mm.y0 - 4.5, -Math.PI * 0.25, 5);
  stone(K, G, c, mm.x1 + 4.5, mm.y1 + 4.5, 4.4, 3); stone(K, G, c, mm.x0 - 4.5, mm.y1 + 4.5, 4.4, 3);
  // where the deck's rail meets the frame: a cushion of moss, a leaf, a curl
  CT.mossCushion(K, { pos: G.at(mm.x1 + 11, L.deck.top + 3, 1), r: G.D(5), h: G.D(2.4), seed: 3 });
  leaf(K, G, c, mm.x1 + 13, L.deck.top + 1, 2.4, -0.5, 6, LEAVES[2]);
  tendril(K, G, c, mm.x1 + 12, L.deck.top - 1, 2, -1.2, 5, 1);
}
function courtRight(K, L) {
  const G = mk(L), c = courtMats(K), W = L.Wu, I = { x0: L.cmdIn.x0 + 1, y0: L.cmdIn.y0 + 1, x1: W + 30, y1: 260, r: 4 };
  K.mesh(G.field(I.x0 - 2, I.y0 - 2, W + 4, L.bottom + 4, 8, () => -4, 2), c.back, { bone: 'root', color: BACK });
  vineFrame(K, G, c, I, 8.6, { skip: (x, y) => x > W - 6 || y > 196 || (x < L.cmdX0 + 30 && y < L.cmdTop + 30), leafStep: 74 });
  // the lamp sits in the upper left corner; a sprig and a curl where the deck's rail comes in
  const lp = LAMP(L);
  cluster(K, G, c, lp.x, lp.y, -Math.PI * 0.75, 7, 0);
  CT.mossCushion(K, { pos: G.at(L.cmdX0 - 3, L.deck.top + 3, 1), r: G.D(5), h: G.D(2.4), seed: 9 });
  leaf(K, G, c, L.cmdX0 - 4, L.deck.top + 1, 2.4, -Math.PI + 0.5, 6, LEAVES[0]);
  tendril(K, G, c, L.cmdX0 - 2, L.deck.top - 1, 2, -Math.PI + 1.0, 5, -1);
  courtLamp(K, L, false);
}
function courtDeck(K, L) {
  const G = mk(L), c = courtMats(K), D = L.deck;
  K.mesh(G.field(D.x0, D.top + 4, D.x1, L.bottom + 4, 8, () => -4, 2), c.back, { bone: 'root', color: BACK });
  // a shadow line under the rail, then the rail itself
  vineRail(K, G, c, D.x0, D.x1, D.top + D.rail / 2, D.rail / 2 - 0.4);
  // the fine silver line under the tabs, with a dewdrop every PERIOD
  K.mesh(G.rod(D.x0, L.sep, D.x1, L.sep, 0.45, -5.2), c.silver, { bone: 'root' });
  for (let x = Math.ceil(D.x0 / PERIOD) * PERIOD + 100; x < D.x1; x += PERIOD) stone(K, G, c, x, L.sep, -4.6, 1.8);
}

// ---------------------------------------------------------------- the top bar
export function barLayout(n = 5) {
  // counters' rectangles in u relative to the bar's top-left (as style.css sets them): the five counters' widths (the
  // last is the menu button); left of them the supply dial (Concord) or moonstone (Court)
  const ws = [96, 96, 112, 64, 104], B = { gauges: [], w: 0, h: 44, gy0: 7, gy1: 35, dial: { x: 34, y: 21, d: 24 } };
  let x = 64;
  for (const w of ws.slice(0, n)) { B.gauges.push({ x0: x, y0: B.gy0, x1: x + w, y1: B.gy1 }); x += w + 18; }
  B.w = x + 4; return B;
}
function buildConcordBar(K, B, o = {}) {
  const L = { Wu: B.w, bottom: B.h }, G = mk(L), m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' });
  if (o.only === 'dial') { CC.gauge(K, 'root', { size: G.D(B.dial.d), pos: G.at(B.dial.x, B.dial.y, -6), value: o.value }); return {}; }
  const bd = { x0: 6, y0: -40, x1: B.w + 40, y1: B.h - 2, r: 8 };
  mesh(G.slab(bd, B.gauges.map((g) => ({ x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, r: 4 })), -3.2, 3.6, 0.6), m.iron);
  mesh(G.sweep(bd, C_OUTER), m.brass);
  for (const g of B.gauges) mesh(G.sweep(Object.assign({ r: 4 }, g), [[-0.4, -4], [0, 0.4], [0.9, 1.3], [1.8, 1.5], [2.6, 0.8], [3, -1]]), m.brass);
  const pts = []; for (let k = 1; k < B.gauges.length; k++) pts.push(G.at((B.gauges[k - 1].x1 + B.gauges[k].x0) / 2, (B.gy0 + B.gy1) / 2, 0.4));
  K.rivets(pts, G.D(1.3), m.steel, { bone: 'root' });
  rosette(K, G, m, 12.5, B.h - 8.5, 2.8);
  CC.gauge(K, 'root', { size: G.D(B.dial.d), pos: G.at(B.dial.x, B.dial.y, -6), value: 0.2 });
  return {};
}
function buildCourtBar(K, B, o = {}) {
  const L = { Wu: B.w, bottom: B.h }, G = mk(L), c = courtMats(K), mesh = (g, mat, color) => K.mesh(g, mat, { bone: 'root', color });
  const gem = (lit) => { K.mesh(K.torus(G.D(6), G.D(1), 8, 28).translate(...G.at(B.dial.x, B.dial.y, 0)), c.silver, { bone: 'root' }); mesh(K.ball(G.D(5.2), 20, 14).scale(0.9, 1, 0.65).translate(...G.at(B.dial.x, B.dial.y, 0.6)), lit ? c.M.glow(0xff8a5a, 2.2, 3) : c.stone, lit ? 0xff8a5a : GLOW); };
  if (o.only === 'dial') { gem(o.value > 0.5); return {}; }
  const bd = { x0: 10, y0: -40, x1: B.w + 40, y1: B.h - 6, r: 14 };
  mesh(G.slab(bd, B.gauges.map((g) => Object.assign({ r: 8 }, g)), -4, 2), c.back, BACK);
  for (const g of B.gauges) mesh(G.sweep(Object.assign({ r: 8 }, g), [[-0.4, -3], [0, 0.4], [0.6, 1.4], [1.3, 1.0], [1.7, -0.5]]), c.silver);
  // the bough along the bar's foot, curling up at its head round the moonstone
  vineRail(K, G, c, 30, B.w + 40, B.h - 5.5, 3.6);
  const P = []; for (let i = 0; i <= 20; i++) { const a = Math.PI * 0.5 + i / 20 * Math.PI * 1.35; P.push(G.at(B.dial.x + Math.cos(a) * 9.5, B.dial.y + 4 + Math.sin(a) * 9.5 * 1.1, -1.4)); }
  P.reverse(); P.push(G.at(36, B.h - 5.5, -1.4));
  mesh(K.tube(P, G.D(3.0), { seg: 60, radial: 10 }), c.green, WOOD);
  cornerSprig(K, G, c, B.dial.x - 10, B.dial.y - 6, -Math.PI * 0.8, 2, false);
  gem(false);
  return {};
}

// ---------------------------------------------------------------- rendering
let stage = null;
// (lit like a product photograph: a strong warm key from the upper left, a broad sky fill, the studio's environment for
// the metals to reflect, and two lights of our own: a low rim from the right that picks out every edge facing it, and
// a soft cool fill from the front so no face drops to black)
const LIGHT = Object.assign({}, LIGHTS.day, { sunDir: [-0.55, 0.62, 0.56], sun: 0xfff0da, sunI: 4.2, hemiI: 1.5, sky: 0xdfe6f0, ground: 0x6c6254, env: 1.2, hazeK: 0, exposure: 1.25 });
const RIM = { color: 0xffe2bc, i: 2.6, dir: [1, 0.16, 0.2] }, FILL = { color: 0xcad6ff, i: 0.9, dir: [-0.25, -0.3, 1] };
function kindFor(id, build) {
  return RIG.bakeKind({
    meta: { id, name: id, kind: 'part', class: 'giant', clips: { idle: { dur: 1, loop: true, frames: 2 } } },
    build: (Kb) => { build(Kb); return { data: {} }; }, pose: () => {},
  });
}
// render a kind into w x h pixels covering world rect [x0, x1] x [y0, y1] (tiles), with alpha
function shoot(kind, w, h, wx0, wx1, wy0, wy1) {
  if (!stage) stage = makeStage(document.getElementById('view'), { w, h, shadowBox: 6, tier: 'high' });
  stage.setSize(w, h);
  if (stage.dome) stage.dome.visible = false;
  stage.setLight(LIGHT);
  if (!stage.hudLights) {
    stage.hudLights = [RIM, FILL].map((o) => { const l = new THREE.DirectionalLight(o.color, o.i); l.position.set(...o.dir).multiplyScalar(40); stage.scene.add(l, l.target); return l; });
  }
  const main = RIG.makeBatch(kind, 0, 'main'), shad = RIG.makeBatch(kind, 0, 'shadow');
  stage.scene.add(main.group, shad.group);
  const detach = RIG.attachShadows(stage, [shad.group]);
  for (const b of [main, shad]) { b.begin(); b.push(0, 0, 0, 0, RIG.frameOf(kind, 'idle', 0), 0, 0, 0, new THREE.Color(K.PAL.concord), 1, 1, 0, 0, 0.37, null); b.end(); }
  const fov = 0.6, hh = (wy1 - wy0) / 2, dist = hh / Math.tan(fov * Math.PI / 360);
  const cx = (wx0 + wx1) / 2, cy = (wy0 + wy1) / 2;
  stage.camera.near = dist - 5; stage.camera.far = dist + 5;
  stage.look({ target: [cx, cy, 0], az: 0, el: 0, dist, fov, shadowAt: [cx, cy, 0] });
  stage.camera.near = dist - 5; stage.camera.far = dist + 5; stage.camera.updateProjectionMatrix();
  const grab = (bg) => {
    stage.scene.background = new THREE.Color(bg); stage.render(false);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(stage.renderer.domElement, 0, 0, w, h);
    return x.getImageData(0, 0, w, h);
  };
  const A = grab(0x000000), Bw = grab(0xffffff);
  stage.scene.remove(main.group, shad.group); detach(); main.dispose(); shad.dispose();
  // alpha from the difference over black and over white (the background's own output values measured in a corner)
  const a = A.data, b = Bw.data, o = new ImageData(w, h), od = o.data;
  const bk = [a[0], a[1], a[2]], wt = [b[0], b[1], b[2]];
  for (let i = 0; i < a.length; i += 4) {
    let al = 0;
    for (let k = 0; k < 3; k++) al += 1 - (b[i + k] - a[i + k]) / Math.max(1, wt[k] - bk[k]);
    al = Math.max(0, Math.min(1, al / 3));
    od[i + 3] = al * 255;
    for (let k = 0; k < 3; k++) od[i + k] = al > 0.004 ? Math.min(255, Math.max(0, (a[i + k] - bk[k] * (1 - al)) / al)) : 0;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(o, 0, 0);
  return c;
}

// the plain piece of deck (u, in a console 400 u wider than 1778): between the rail's fittings and the nameplate, 12 u
// longer than the 200 u the page steps by, for the cross-fade into the next piece

// ---------------------------------------------------------------- the portrait's frame (the page lays it round the picture)
export const FRAME = { d: 100, pad: 9 };    // the opening (the portrait with its own thin border), and the frame round it
function buildFrame(K, fac) {
  const L = { Wu: FRAME.d, bottom: FRAME.d }, G = mk(L), R = { x0: 0, y0: 0, x1: FRAME.d, y1: FRAME.d, r: FRAME.d / 2 }, c = FRAME.d / 2;
  if (fac === 'court') {
    const cm = courtMats(K);
    vineFrame(K, G, cm, R, 7.5);
    cornerSprig(K, G, cm, c + 26, FRAME.d - 1, Math.PI * 0.15, 3, false);
    stone(K, G, cm, c, FRAME.d + 3.6, 4.2, 2.6);
  } else {
    const m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' });
    mesh(G.sweep(R, [[-0.5, -6], [0, -1], [0.8, 0.8], [1.8, 1.4], [2.8, 0.8], [3.2, 0.2], [6.4, 0.2], [6.8, 1.2], [7.6, 1.7], [8.4, 1.1], [8.8, -4]]), m.brass);
    mesh(G.sweep(R, [[3.0, -2], [3.2, -0.2], [6.4, -0.2], [6.6, -2]]), m.iron);
    for (const a of [45, 135, 225, 315]) { const x = c + Math.cos(a * Math.PI / 180) * (c + 4.8), y = c + Math.sin(a * Math.PI / 180) * (c + 4.8); mesh(K.ball(G.D(1.8), 12, 8).scale(1, 1, 0.5).translate(...G.at(x, y, 1.2)), m.blued); }
  }
}

// ---------------------------------------------------------------- the panels' frame (style.css border-image)
// Every page-drawn panel round a game (the result dialogs, the menu, tooltips, the co-op and tutorial panels) wears this
// frame: the console's own band and corner ornament round a square opening of d u, the image reaching pad u past the
// opening for the ornaments. The page cuts it with border-image: corners `corner` u from the image's edge, and the four
// straight runs between them repeat, so everything along a run (rivets, the vine's turns, leaves) has a period that
// divides the run (d + 2 pad - 2 corner = 96 u): rivets and leaves every 48 u, the vine's turns every 32 and 16 u.
export const PANEL = { d: 128, pad: 24, corner: 40, band: 10 };
function buildPanel(K, fac) {
  const P = PANEL, d = P.d, L = { Wu: d, bottom: d }, G = mk(L), x0 = P.corner - P.pad, per = d + 2 * P.pad - 2 * P.corner;
  // a point on a side at coordinate t (along it) and distance `out` outward of the opening's edge
  const SIDES = [(t, o) => [t, -o], (t, o) => [d + o, t], (t, o) => [t, d + o], (t, o) => [-o, t]];
  const NORM = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const CORNERS = [[0, 0, -1, -1], [d, 0, 1, -1], [d, d, 1, 1], [0, d, -1, 1]];
  if (fac === 'court') {
    const c = courtMats(K), wd = 9, R = { x0: 0, y0: 0, x1: d, y1: d, r: 4 };
    K.mesh(G.slab(sweepRect(R, wd - 1), [sweepRect(R, 1)], -4, 2), c.back, { bone: 'root', color: BACK });
    K.mesh(G.sweep(R, [[-0.6, -6], [0, -1], [1.2, 1.2], [wd * 0.3, 2.9], [wd * 0.55, 3.4], [wd * 0.8, 2.6], [wd, 0.6], [wd + 0.3, -5]]), c.green, { bone: 'root', color: WOOD });
    K.mesh(G.sweep(R, [[-0.4, -3], [0, 0.5], [0.5, 1.4], [1.0, 0.9], [1.2, -0.5]]), c.silver, { bone: 'root' });
    // the silver vine on the moulding's crown: a strand and a finer one crossing it, their swing keyed to the coordinate
    // along the side (so a run repeats); they end where the sides meet, under the corners' sprigs
    for (const side of SIDES) for (const [k, rr, pitch] of [[0, 0.95, 32], [1, 0.45, 16]]) {
      const pts = [];
      for (let t = -wd * 0.5; t <= d + wd * 0.5; t += 0.75) {
        const ph = 2 * Math.PI * (t - x0) / pitch + k * 2, sw = 0.55 + 0.45 * Math.sin(2 * Math.PI * (t - x0) / per + 1.3 + k);
        const [x, y] = side(t, wd * 0.55 + wd * 0.3 * sw * Math.sin(ph));
        pts.push(G.at(x, y, 3.7 + 0.9 * Math.cos(ph)));
      }
      K.mesh(K.tube(pts, G.D(rr), { seg: pts.length, radial: 5 }), c.silver, { bone: 'root' });
    }
    // two young leaves a run, on alternate sides of the vine, and a thorn between
    SIDES.forEach((side, si) => {
      const out = Math.atan2(NORM[si][1], NORM[si][0]);
      for (let t = x0 + per / 4; t < d + P.pad - P.corner; t += per / 2) {
        const j = Math.round((t - x0 - per / 4) / (per / 2)) % 2, [x, y] = side(t, wd * 0.55), sd = j ? 1 : -1;
        leaf(K, G, c, x, y, 3.8, out + sd * 1.0, 7.5 + j * 1.5, LEAVES[(si + j) % 4]);
        const [tx, ty] = side(t + per / 4, wd * 0.85);
        K.mesh(K.cone(G.D(0.55), G.D(2.2), 6).rotateZ(-out - Math.PI / 2).translate(...G.at(tx, ty, 3.2)), c.thorn, { bone: 'root' });
      }
    });
    // each corner: a moonstone where three young leaves spring outward, and a blossom either side
    CORNERS.forEach(([cx, cy, sx, sy], i) => {
      const x = cx + sx * wd * 0.5, y = cy + sy * wd * 0.5, a = Math.atan2(sy, sx);
      for (let k = 0; k < 3; k++) leaf(K, G, c, x, y, 4.2, a + (k - 1) * 0.62, 8 + 2 * K.hash(i, k), LEAVES[(i + k) % 4]);
      for (const sd of [-1, 1]) blossom(K, G, c, x + Math.cos(a + sd * 1.05) * 8.5, y + Math.sin(a + sd * 1.05) * 8.5, 6, 3.4, i + sd, sd > 0 ? 0xe8f4ee : 0xf4e6ee);
      stone(K, G, c, x, y, 5, 2.4);
    });
  } else {
    const m = concordMats(K), mesh = (g, mat) => K.mesh(g, mat, { bone: 'root' }), B = P.band, R = { x0: 0, y0: 0, x1: d, y1: d, r: 3 }, O = sweepRect(R, B);
    mesh(G.slab(O, [sweepRect(R, 0.4)], -3.2, 3.6, 0.6), m.iron);
    mesh(G.sweep(O, C_OUTER), m.brass);
    mesh(G.sweep(R, C_INNER), m.brass);
    const pts = [];
    SIDES.forEach((side) => { for (let t = x0 + per / 4; t < d + P.pad - P.corner; t += per / 2) pts.push(G.at(...side(t, B / 2), 0.4)); });
    K.rivets(pts, G.D(1.2), m.steel, { bone: 'root' });
    // each corner: a riveted brass angle with a blued screw at its heel
    for (const [cx, cy, sx, sy] of CORNERS) { const x = cx + sx * B / 2, y = cy + sy * B / 2; bracket(K, G, m, x, y, -sx, -sy, 15, 6); mesh(K.ball(G.D(1.9), 14, 8).scale(1, 1, 0.5).translate(...G.at(x, y, 2.4)), m.blued); }
  }
}
function panelShot(fac, s) {
  const F = PANEL, G = mk({ Wu: F.d, bottom: F.d }), w = F.d + 2 * F.pad;
  return shoot(kindFor('hudpanel.' + fac, (Kb) => buildPanel(Kb, fac)), Math.round(w * s), Math.round(w * s), G.X(-F.pad), G.X(F.d + F.pad), G.Y(F.d + F.pad), G.Y(-F.pad));
}

// a canvas scaled by k (k 0.5: the 1x image from the 2x one)
function scaled(c, k) {
  const o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k);
  const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o;
}
function row(cs) {
  const o = document.createElement('canvas'); o.width = cs.reduce((a, c) => a + c.width, 0); o.height = Math.max(...cs.map((c) => c.height));
  let x = 0; for (const c of cs) { o.getContext('2d').drawImage(c, x, 0); x += c.width; } return o;
}
const BUILD = { concord: { left: concordLeft, right: concordRight, deck: concordDeck, crest: concordCrest }, court: { left: courtLeft, right: courtRight, deck: courtDeck, crest: courtCrest } };
// one piece of the console, [x0, x1) of a console Wu wide, from L.top to L.bottom, at s px per u
function piece(fac, what, Wu, x0, x1, s) {
  const L = layout(Wu), G = mk(L);
  return shoot(kindFor('hud' + what + '.' + fac + Wu, (Kb) => BUILD[fac][what](Kb, L)), Math.round((x1 - x0) * s), Math.round((L.bottom - L.top) * s), G.X(x0), G.X(x1), G.Y(L.bottom), G.Y(L.top));
}

export const API = {
  // every image the page uses for one faction, at 2x (s2 pixels per u) and 1x (half that): the console sheet (the
  // minimap's frame, the command housing and a PERIOD of the deck side by side, see PIECES), the bar, the sprites
  // (lamp off, lamp lit, dial low, dial in the red) and the portrait's frame. Returns { name: dataURL } and the numbers.
  pack(fac, o = {}) {
    const s = o.s || 2.16, q = o.q || 0.9, out = {}, enc = (c) => c.toDataURL('image/webp', q), P = PIECES;
    const left = piece(fac, 'left', 1778, P.left.x0, P.left.x1, s);
    const right = piece(fac, 'right', 1778, 1778 - P.right.w, 1778, s);
    const deck = piece(fac, 'deck', 2400, P.deck.x0, P.deck.x0 + P.deck.w, s);
    const crest = piece(fac, 'crest', 2400, P.crest.x0, P.crest.x0 + P.crest.w, s);
    const sheet = row([left, right, deck, crest]);
    const B = barLayout(), GB = mk({ Wu: B.w, bottom: B.h }), bw = B.w + 30;
    const bar = shoot(kindFor('hudbar.' + fac, (Kb) => (fac === 'court' ? buildCourtBar : buildConcordBar)(Kb, B)), Math.round(bw * s), Math.round((B.h + 12) * s), GB.X(0), GB.X(bw), GB.Y(B.h + 4), GB.Y(-8));
    const sp = [[0, 'lamp'], [1, 'lamp'], [0.2, 'dial'], [0.66, 'dial']].map(([v, w]) => API.sprite(fac, w, v, { s, canvas: true }));
    const F = FRAME, GF = mk({ Wu: F.d, bottom: F.d }), fw = F.d + 2 * F.pad;
    const frame = shoot(kindFor('hudframe.' + fac, (Kb) => buildFrame(Kb, fac)), Math.round(fw * s), Math.round(fw * s), GF.X(-F.pad), GF.X(F.d + F.pad), GF.Y(F.d + F.pad), GF.Y(-F.pad));
    const sprites = row(sp.map((r) => r.canvas)), panel = panelShot(fac, s);
    for (const [n, c] of [['console', sheet], ['bar', bar], ['sprites', sprites], ['portrait', frame], ['panel', panel]]) {
      out[n + '@2'] = n === 'sprites' ? c.toDataURL('image/png') : enc(c);
      out[n + '@1'] = n === 'sprites' ? scaled(c, 0.5).toDataURL('image/png') : enc(scaled(c, 0.5));
    }
    return { files: out, meta: { s2: s, pieces: P, top: layout().top, bar: { w: bw, h: B.h + 12, top: -8, gauges: B.gauges }, sprites: sp.map((r) => ({ x0: r.x0, y0: r.y0, w: r.w, h: r.h })), frame: { d: F.d, pad: F.pad }, panel: PANEL } };
  },
  // one piece for a look: what 'left' | 'right' | 'deck' | 'bar'; returns a PNG data URL
  console(fac, o = {}) {
    const s = o.s || 1.08, what = o.what || 'left', P = PIECES;
    let c;
    if (what === 'bar') { const B = barLayout(), GB = mk({ Wu: B.w, bottom: B.h }), bw = B.w + 30; c = shoot(kindFor('hudbar.' + fac, (Kb) => (fac === 'court' ? buildCourtBar : buildConcordBar)(Kb, B)), Math.round(bw * s), Math.round((B.h + 12) * s), GB.X(0), GB.X(bw), GB.Y(B.h + 4), GB.Y(-8)); }
    else if (what === 'panel') c = panelShot(fac, s);
    else if (what === 'frame') { const F = FRAME, GF = mk({ Wu: F.d, bottom: F.d }), fw = F.d + 2 * F.pad; c = shoot(kindFor('hudframe.' + fac, (Kb) => buildFrame(Kb, fac)), Math.round(fw * s), Math.round(fw * s), GF.X(-F.pad), GF.X(F.d + F.pad), GF.Y(F.d + F.pad), GF.Y(-F.pad)); }
    else c = what === 'left' ? piece(fac, 'left', 1778, P.left.x0, P.left.x1, s) : what === 'right' ? piece(fac, 'right', 1778, 1778 - P.right.w, 1778, s) : what === 'crest' ? piece(fac, 'crest', 2400, P.crest.x0, P.crest.x0 + P.crest.w, s) : piece(fac, 'deck', 2400, P.deck.x0, P.deck.x0 + P.deck.w, s);
    return { png: c.toDataURL('image/png'), w: c.width, h: c.height };
  },
  // the two-state pieces the page switches: 'lamp' (idle production: lit) and 'dial' (supply: v 0.2 low, 0.66 in the
  // red / the moonstone teal or burning red). Returns the canvas and its rectangle in the console's or the bar's u.
  sprite(fac, what, v, o = {}) {
    const s = o.s || 1.08;
    if (what === 'lamp') {
      const L = layout(o.Wu || 1778), { x, y, r } = LAMP(L), G = mk(L);
      const kind = kindFor('hudlamp.' + fac + v, (Kb) => (fac === 'court' ? courtLamp : concordLamp)(Kb, L, !!v));
      const w = Math.round(2 * r * s), c = shoot(kind, w, w, G.X(x - r), G.X(x + r), G.Y(y + r), G.Y(y - r));
      return { png: o.canvas ? null : c.toDataURL('image/png'), canvas: o.canvas ? c : null, x0: x - r, y0: y - r, w: 2 * r, h: 2 * r, s };
    }
    const B = barLayout(), G = mk({ Wu: B.w, bottom: B.h }), r = B.dial.d / 2 + 4, { x, y } = B.dial;
    const kind = kindFor('huddial.' + fac + v, (Kb) => (fac === 'court' ? buildCourtBar : buildConcordBar)(Kb, B, { only: 'dial', value: v }));
    const w = Math.round(2 * r * s), c = shoot(kind, w, w, G.X(x - r), G.X(x + r), G.Y(y + r), G.Y(y - r));
    return { png: o.canvas ? null : c.toDataURL('image/png'), canvas: o.canvas ? c : null, x0: x - r, y0: y - r, w: 2 * r, h: 2 * r, s };
  },
};
