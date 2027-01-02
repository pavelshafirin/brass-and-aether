// The Dusk Owl of the Verdant Court (view3d/roster/court.md, U15): a barn owl, an air transport and detector. Built
// by the Roc's method (view3d/models/roc.js: one lofted skin from the rump to the neck, cambered wings with painted
// coverts and flight feathers, the primaries and the tail as alpha-cut blades, lofted legs; painted pages of 512)
// with the head of a CC0 photogrammetry scan of a barn owl (view3d/base/owlhead.bin by dev/basemesh.js from
// dev/usd_export.py's export; licence and source in view3d/base/SOURCES.md): the heart-shaped facial disc, its ridge
// down to the beak and the eye sockets are the sculpt's, about 400 triangles, its normals the fine scan's. The head
// is painted on a page of its own by an azimuthal projection about the face's axis: the disc is a heart in the middle
// of the page, the crown and nape round it, the seam at the back of the head, inside the body.
//   * a slim body, long broad rounded wings (span 1.87 tiles drawn), a short tail, legs feathered white
//   * golden buff above washed grey with fine dark-and-white dots, barred flight feathers; white beneath (the wings'
//     blades are two-faced: buff above, white below)
//   * the harness: a leather saddle pad, two girths and two wicker panniers slung low at the flanks under the wings;
//     the owner's colour on the saddle blanket, the girths and the panniers' covers, and dyed into the plumage as
//     war paint: a broad bar across each wing's coverts (lesser, median and greater) and two bands on the tail (26 Dec: from the game camera the
//     owl is almost all wing, and the blanket between them did not tell its side). Variant 'loaded' (from the
//     cargo count, actors.js): the covers shut and lashed; without it they hang open. The covers hinge on bones of
//     their own, so the 'load' and 'unload' clips swing them
import * as W from '../anim/winged.js';
import * as BM from '../anim/bird_model.js';
import * as C from '../parts/court.js';
import * as BASE from '../base.js';

const RAW = await BASE.load('owlhead');

const P0 = W.PRESETS.duskowl, SK = W.skeleton('duskowl'), FLY = P0.alt;
const ci = (c) => W.clipInfo(c, P0);
export const meta = {
  id: 'duskowl', name: 'Dusk Owl', kind: 'unit', faction: 'court', class: 'medium', radius: 0.7, height: 0.5,
  speed: 3.4, fly: FLY,
  variants: ['loaded'],
  // (rates set by the bake error, `node dev/anim_winged.js bake`: each the lowest that keeps every joint within 7% of
  // the size of where the rig puts it; in the air the engine plays only fly, attack, hit and death, so idle is a short
  // glide for the viewer and the rig's extra clips are not baked)
  clips: {
    idle: { dur: ci('glide').dur, loop: true, fps: 6, rig: 'glide' },
    fly: { dur: ci('cruise').dur, loop: true, fps: 10 },
    load: { dur: ci('load').dur, loop: false, fps: 12 },
    unload: { dur: ci('unload').dur, loop: false, fps: 12 },
    hit: { dur: ci('hit').dur, loop: false, fps: 15 },
    death: { dur: ci('death').dur, loop: false, fps: 40 },
  },
  drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 1.0 }],
};
const CLIP = { idle: 'glide', fly: 'cruise', load: 'load', unload: 'unload', hit: 'hit', death: 'death' };
const { H, T } = BM.joints(SK), { add, sub, mul, lerp3, len, norm } = BM.V3;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const REV = 's9';   // bump with any change to the painters (the page caches painted layers by name and source)

// ---- shared shape tables (geometry and painters read the same numbers) ----

// the body loft, rump to the face: [z, y, rx, ry, n]. A stocky deep body, no neck to see, a round head as wide as
// the shoulders (about 1.4 times an owl's), its front a shallow disc (the last rings close in quickly)
const BODY = [
  [-0.34, 0.472, 0.035, 0.028], [-0.29, 0.468, 0.07, 0.058], [-0.2, 0.462, 0.11, 0.098], [-0.1, 0.46, 0.13, 0.122],
  [0.0, 0.464, 0.136, 0.128], [0.08, 0.476, 0.13, 0.124], [0.15, 0.5, 0.118, 0.114], [0.21, 0.52, 0.105, 0.1],
  [0.26, 0.53, 0.09, 0.085], [0.29, 0.53, 0.05, 0.048], [0.3, 0.53, 0.015, 0.015],
];
function tableAt(Tb, t) {
  const n = Tb.length - 1, f = clamp(t * n, 0, n - 1e-9), i = Math.floor(f), k = f - i;
  const a = Tb[Math.max(0, i - 1)], b = Tb[i], c = Tb[i + 1], d = Tb[Math.min(n, i + 2)];
  return b.map((_, j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * k * k * k));
}
// a fine table along the body: arc length, so the painters place strokes at world size
const FINE = (() => {
  const out = []; let s = 0, prev = null;
  for (let i = 0; i <= 240; i++) { const r = tableAt(BODY.map((q) => [...q.slice(0, 4), q[4] || 2]), i / 240); if (prev) s += Math.hypot(r[0] - prev[0], r[1] - prev[1]); out.push({ t: i / 240, s, z: r[0], y: r[1], rx: r[2], ry: r[3], n: r[4] }); prev = r; }
  for (const f of out) { f.d = f.s / s; f.circ = Math.PI * (3 * (f.rx + f.ry) - Math.sqrt((3 * f.rx + f.ry) * (f.rx + 3 * f.ry))); }
  out.L = s; return out;
})();
const BL = FINE.L;
const fineAt = (key, val) => { let i = 0; while (i < FINE.length - 2 && FINE[i + 1][key] < val) i++; const a = FINE[i], b = FINE[i + 1], k = clamp((val - a[key]) / ((b[key] - a[key]) || 1), 0, 1); const o = {}; for (const q of ['t', 'd', 'z', 'y', 'rx', 'ry', 'circ', 'n']) o[q] = lerp(a[q], b[q], k); return o; };

// the eyes: forward, on the disc either side of the beak (x, y, z of the eyeball's centre), set a little into it
const EYE = [0.046, 0.542, 0.334], EYE_R = 0.0135;
// the disc's rim: the face begins in front of zD(u) (u round from the left side, 0.25 the crown): furthest forward
// over the crown (the brow), furthest back under the chin
const zD = () => 9;   // (no disc on the loft: the scanned head carries it)
// an eye's place on the body page (u, z)
const EYE_U = Math.atan2(EYE[1] - 0.53, EYE[0]) / (2 * Math.PI);

// the wing's planform, s 0..1 from inside the body to the end of the hand: x, leading edge z, chord
const WX0 = 0.05, WX1 = 0.58;
function plan(s) {
  const x = lerp(WX0, WX1, s);
  const le = 0.14 + 0.03 * Math.exp(-Math.pow((x - 0.46) / 0.09, 2)) - 0.07 * (1 - sm(0.05, 0.2, x));
  const ch = x < 0.27 ? lerp(0.46, 0.6, sm(0.05, 0.27, x)) : x < 0.48 ? lerp(0.6, 0.56, (x - 0.27) / 0.21) : lerp(0.56, 0.46, (x - 0.48) / 0.08);
  return { x, le, ch, te: le - ch };
}
// the shoulder cape (see build; the Roc's, inside the blanket's span here): spine angle th0 and shell scale k on the back, where it meets the wing (aJ of the way
// across), out to x1 on the wing; from zF (the chest) to zB over the back and cB of the chord on the wing; the roll
// over the leading edge (wrap ahead of it, dropping roll per unit); the lift off the skin (off); f0: where the wing's
// weights are whole (f1 of the way across); uS: the wing page's u where the cape leaves the body (its root: the scapulars)
const SHOULDER = { th0: 0.9, k: 1.02, aJ: 0.4, x1: 0.27, zF: 0.1, zB: -0.12, cB: 0.62, wrap: 0.035, roll: 0.55, off: 0.012, f1: 0.55, uS: 0.16, cols: 6, colsMin: 3, rows: 5, rowsMin: 2, far: { th0: 0.75, k: 0.995, zF: 0.08 } };
// the primaries: broad soft blades, the middle ones longest so the tip is round, little splayed (an owl's hand)
const FING = [0.21, 0.255, 0.275, 0.27, 0.25, 0.22], FW = 0.1, SPLAY = 0.7;
// atlas regions (u0, v0, u1, v1) on the body page; the body loft fills v BV0..BV1 (head at the top)
const BV0 = 0.36, BV1 = 0.995;
const RG = { leg: [0, 0.19, 0.5, 0.345], toe: [0.5, 0.19, 0.75, 0.345], beak: [0.75, 0.19, 1, 0.345], brow: [0, 0.02, 0.25, 0.17] };
const QW = 0.11, TU0 = 0.66;   // the quill page: six primary columns of 56 px, the tail from u 0.66
// the pennants: from z0 (under the saddle cloth's hem) to z1, well past the tail's tip (-0.69); three bones each

// ---- painting ----
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hx = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const css = (c, a = 1) => 'rgba(' + c.map((v) => Math.round(clamp(v, 0, 255))).join(',') + ',' + a + ')';
const mixc = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const scl = (a, k) => a.map((v) => v * k);
// (the wing and quill painters keep the Roc's rows; their browns are turned into a great grey owl's greys by value)
let OWL_LIFT = 0;   // (raised while the underside is painted: an owl is pale beneath)
const owl = (c) => { const L = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], v = clamp(62 + OWL_LIFT + L * (0.95 - OWL_LIFT / 250), 0, 232), w = OWL_LIFT / 120; return [v * 1.12 + 6, v * lerp(0.9, 1.0, w), v * lerp(0.58, 0.94, w)]; };
const cso = (c, a = 1) => css(owl(c), a);
// one feather stroke: root at (x, y), tip h below it (rotated by ang: positive turns the tip toward -x), w wide;
// a gradient from a dark root to a light tip, a darker edge so neighbours separate
function quill(c, x, y, w, h, ang, c0, c1, edge, stops) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const g = c.createLinearGradient(0, 0, 0, h);
  if (stops) for (const [k, col] of stops) g.addColorStop(k, col); else { g.addColorStop(0, c0); g.addColorStop(1, c1); }
  c.beginPath(); c.moveTo(-w * 0.3, 0);
  c.bezierCurveTo(-w * 0.56, h * 0.42, -w * 0.52, h * 0.88, 0, h);
  c.bezierCurveTo(w * 0.52, h * 0.88, w * 0.56, h * 0.42, w * 0.3, 0); c.closePath();
  c.fillStyle = g; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = Math.max(1, w * 0.07); c.stroke(); }
  c.restore();
}
const HGT = { c0: 'rgb(60,60,60)', c1: 'rgb(200,200,200)', edge: 'rgba(0,0,0,0.4)' };

// the body page: the body loft (u around from the left side over the back, v along), then legs, toes, beak, brows
function paintBody(c, S, mode) {
  const Hm = mode === 'height', R = rnd(11), X = (u) => u * S, Y = (v) => (1 - v) * S;
  const Yd = (d) => Y(BV0 + d * (BV1 - BV0)), kv = S * (BV1 - BV0) / BL;
  c.fillStyle = Hm ? '#808080' : css(hx(0xb8864a)); c.fillRect(0, 0, S, S);
  // the facial disc: in front of zD(u). Grey-brown above, pale grey below, the disc pale grey
  const top = (u) => 0.5 + 0.5 * Math.sin(2 * Math.PI * u);
  const zW = (u, j) => zD(u) + j;
  const WH0 = hx(0xd8d2c8), WH1 = hx(0xfcf8f0), BR0 = hx(0x8a6434), BR1 = hx(0xd8a860), BE0 = hx(0xe0d8cc), BE1 = hx(0xfffcf4);
  c.save(); c.beginPath(); c.rect(0, Y(BV1) - 2, S, Yd(0) - Y(BV1) + 4); c.clip();
  let row = 0;
  for (let d = -0.03; d < 1.03; row++) {
    const r = fineAt('d', clamp(d, 0, 1)), z = r.z, ku = S / r.circ;
    const sz = z > 0.27 ? 0.022 : z > 0.14 ? 0.034 : 0.05, nU = Math.max(8, Math.round(r.circ / (sz * 0.78)));
    for (let k = 0; k < nU; k++) {
      const u = (k + (row % 2) * 0.5 + (R() - 0.5) * 0.45) / nU, dj = d + (R() - 0.5) * sz * 0.35 / BL;
      const white = z + (R() - 0.5) * 0.008 > zW(u, 0), tp = top(u), sh = 0.85 + 0.3 * R();
      const c0 = white ? WH0 : mixc(BE0, BR0, tp), c1 = white ? WH1 : mixc(BE1, BR1, tp);
      const w = sz * ku * (white ? 1.0 : 1.15) * (0.9 + 0.25 * R()), h = sz * (white ? 1.9 : 1.5) * kv * (0.9 + 0.25 * R()), ang = (R() - 0.5) * 0.35;
      for (const dx of [-S, 0, S]) {
        if (Hm) quill(c, X(u) + dx, Yd(dj) - h * 0.1, w, h, ang, HGT.c0, HGT.c1, HGT.edge);
        else quill(c, X(u) + dx, Yd(dj) - h * 0.1, w, h, ang, css(scl(c0, sh)), css(scl(c1, sh)), css(scl(c0, 0.6), white ? 0.22 : 0.5));
      }
    }
    d += sz * 0.5 / BL;
  }
  if (!Hm) {
    // large form shading (light: a barn owl's white belly stays white from below); shadow under the jaw, at the wing roots and round the tail's root
    c.globalCompositeOperation = 'multiply';
    const g = c.createLinearGradient(0, 0, S, 0);
    [[0, 235], [0.25, 255], [0.5, 235], [0.75, 225], [1, 235]].forEach(([k, v]) => g.addColorStop(k, css([v, v, v])));
    c.fillStyle = g; c.fillRect(0, Y(BV1), S, Yd(0) - Y(BV1));
    const blot = (u, z, ru, rz, v, rim = 255) => {
      const d = fineAt('z', z).d, x = X(u), y = Yd(d), rx = ru * S, ry = rz * kv;
      for (const dx of [-S, 0, S]) { c.save(); c.translate(x + dx, y); c.scale(rx, ry); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, css([v, v, v])); q.addColorStop(1, css([rim, rim, rim])); c.fillStyle = q; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
    };
    blot(0.75, 0.2, 0.16, 0.06, 120);                                    // under the jaw
    for (const u of [0.07, 0.43]) blot(u, 0.06, 0.06, 0.16, 105);         // the wing roots (armpits)
    blot(0.25, -0.27, 0.3, 0.05, 150);                                    // the rump under the tail coverts
    c.globalCompositeOperation = 'screen';
    blot(0.25, 0.27, 0.12, 0.06, 34, 0);                                  // light on the crown (screen: black adds nothing)
    c.globalCompositeOperation = 'source-over';
    // the owl's marks. Back and crown: fine dark streaks and pale spots; belly: dark streaks; the disc: fine
    // concentric bars round the eyes (rings of the loft: lines of constant z), its dark rim at zD(u), white brows
    // meeting over the beak, the white bib under the chin with its dark centre, the eyes' dark sockets
    const at = (u, z) => [X(u), Yd(fineAt('z', clamp(z, -0.27, 0.355)).d)];
    for (let i = 0; i < 900; i++) {
      const u = R(), z = lerp(-0.26, 0.3, R()), tp = top(u);
      if (z > zD(u) - 0.004) continue;
      const [x, y] = at(u, z);
      for (const dx of [-S, 0, S]) {
        if (tp > 0.45) { c.fillStyle = 'rgba(150,150,150,' + (0.25 + 0.25 * R()) + ')'; c.beginPath(); c.ellipse(x + dx, y, 4 + 4 * R(), 2.5 + 2 * R(), 0, 0, 7); c.fill(); c.fillStyle = 'rgba(30,26,22,0.8)'; c.fillRect(x + dx, y - 1, 2, 2); c.fillStyle = 'rgba(250,248,242,0.9)'; c.fillRect(x + dx + 1.5, y - 1, 1.6, 1.6); }
        else if (tp < 0.35 && R() < 0.4) { c.fillStyle = 'rgba(60,46,32,0.7)'; c.beginPath(); c.arc(x + dx, y, 1.2, 0, 7); c.fill(); }
      }
    }
    c.lineWidth = 1.2;
    for (let z = 0.3; z < 0.352; z += 0.009) { c.strokeStyle = 'rgba(60,50,40,' + (0.16 + 0.12 * R()) + ')'; c.beginPath(); for (let u = 0; u <= 1.001; u += 0.01) { if (z < zD(u)) { c.moveTo(X(u), at(u, z)[1]); continue; } c.lineTo(X(u), at(u, z)[1] + Math.sin(u * 60) * 0.6); } c.stroke(); }
    c.strokeStyle = 'rgba(28,22,18,0.9)'; c.lineWidth = 0.011 * kv; c.beginPath();
    for (let u = 0; u <= 1.001; u += 0.01) { const [x, y] = at(u, zD(u) + 0.004); u ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    // the eyes' sockets: dark round blots on the disc, and the white brows from the inner corners up over the beak
    for (const u of [EYE_U, 0.5 - EYE_U]) for (const dx of [-S, 0, S]) {
      const [x, y] = at(u, EYE[2] + 0.004); c.save(); c.translate(x + dx, y); c.scale(0.05 * S, 0.016 * kv);
      const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(14,10,8,1)'); q.addColorStop(0.65, 'rgba(26,20,16,0.85)'); q.addColorStop(1, 'rgba(26,20,16,0)');
      c.fillStyle = q; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
    }
    c.strokeStyle = 'rgba(240,236,228,0.95)'; c.lineCap = 'round'; c.lineWidth = 0.012 * kv;
    for (const s of [1, -1]) { const u0 = s > 0 ? EYE_U + 0.03 : 0.5 - EYE_U - 0.03; c.beginPath(); c.moveTo(...at(u0, EYE[2] - 0.004)); c.quadraticCurveTo(...at(lerp(u0, 0.25, 0.5), 0.352), ...at(0.25 + s * 0.012, 0.354)); c.stroke(); }
    for (const s of [1, -1]) { const [x, y] = at(0.75 + s * 0.05, 0.3); c.fillStyle = 'rgba(238,234,226,0.95)'; c.beginPath(); c.ellipse(x, y, 0.055 * S, 0.012 * kv, 0, 0, 7); c.fill(); }
    { const [x, y] = at(0.75, 0.302); c.fillStyle = 'rgba(20,16,12,0.9)'; c.beginPath(); c.ellipse(x, y, 0.012 * S, 0.008 * kv, 0, 0, 7); c.fill(); }
  }
  c.restore();
  const rect = (r) => [X(r[0]), Y(r[3]), X(r[2]) - X(r[0]), Y(r[1]) - Y(r[3])];
  // the legs: feathered trousers ending in a ragged fringe at the ankle, then the bare yellow tarsus with its scutes
  { const [x, y, w, h] = rect(RG.leg), fA = 1.02;   // (feathered all the way down)
    c.fillStyle = Hm ? '#808080' : css(hx(0xe2b83a)); c.fillRect(x, y, w, h);
    if (!Hm) { c.strokeStyle = 'rgba(150,100,20,0.8)'; c.lineWidth = 1.5; for (let yy = y + h * fA + 4; yy < y + h; yy += 5) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy + 1.5); c.stroke(); } }
    c.fillStyle = Hm ? '#808080' : css(hx(0xe8e0d4)); c.fillRect(x, y, w, h * fA * 0.8);
    for (let yy = y - 4; yy < y + h * fA; yy += 7) for (let xx = x - 6; xx < x + w + 6; xx += 12) {
      const k = R(), u0 = Hm ? null : mixc(hx(0xd8d0c4), hx(0xe8e0d4), k), u1 = Hm ? null : mixc(hx(0xfaf6ee), hx(0xffffff), k);
      Hm ? quill(c, xx + R() * 6, yy, 14, 16 + 6 * R(), (R() - 0.5) * 0.3, HGT.c0, HGT.c1, HGT.edge) : quill(c, xx + R() * 6, yy, 14, 16 + 6 * R(), (R() - 0.5) * 0.3, css(u0), css(u1), 'rgba(20,12,6,0.5)');
    }
  }
  // the toes, yellow with scutes, into black talons with a shine
  { const [x, y, w, h] = rect(RG.toe), fC = TOEF;
    c.fillStyle = Hm ? '#909090' : css(hx(0xe8e0d4)); c.fillRect(x, y, w, h * fC);
    if (!Hm) { c.strokeStyle = 'rgba(120,112,100,0.6)'; c.lineWidth = 1.5; for (let yy = y + 3; yy < y + h * fC; yy += 4.5) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke(); } }
    const g = c.createLinearGradient(x, 0, x + w, 0);
    if (Hm) { g.addColorStop(0, '#606060'); g.addColorStop(1, '#606060'); } else [[0, '#0e0c0a'], [0.22, '#5a5650'], [0.3, '#1a1714'], [0.75, '#0a0908'], [1, '#0e0c0a']].forEach(([k, col]) => g.addColorStop(k, col));
    c.fillStyle = g; c.fillRect(x, y + h * fC, w, h * (1 - fC));
  }
  // the beak: horn-yellow, paler at the hook, a dark line along the cutting edge
  { const [x, y, w, h] = rect(RG.beak);
    const g = c.createLinearGradient(0, y, 0, y + h);
    if (Hm) { g.addColorStop(0, '#9a9a9a'); g.addColorStop(1, '#b0b0b0'); } else [[0, '#6a6458'], [0.5, '#8a8270'], [0.85, '#b4ac94'], [1, '#c8c0a8']].forEach(([k, col]) => g.addColorStop(k, col));
    c.fillStyle = g; c.fillRect(x, y, w, h);
    if (!Hm) { c.globalCompositeOperation = 'multiply'; const s = c.createLinearGradient(x, 0, x + w, 0); [[0, '#e0e0e0'], [0.25, '#ffffff'], [0.55, '#c8c8c8'], [0.62, '#5a4a30'], [0.66, '#b0b0b0'], [0.75, '#a0a0a0'], [0.84, '#b0b0b0'], [0.88, '#5a4a30'], [0.95, '#c8c8c8'], [1, '#e0e0e0']].forEach(([k, col]) => s.addColorStop(k, col)); c.fillStyle = s; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; }
  }
  // the brows: white feathers, shadowed underneath
  { const [x, y, w, h] = rect(RG.brow);
    c.fillStyle = Hm ? '#909090' : css(hx(0x8a8478)); c.fillRect(x, y, w, h);
    for (let yy = y - 4; yy < y + h; yy += 6) for (let xx = x; xx < x + w; xx += 9) Hm ? quill(c, xx, yy, 10, 12, 0, HGT.c0, HGT.c1, HGT.edge) : quill(c, xx + R() * 4, yy, 10, 12, 0, css(hx(0x5a544a)), css(hx(0xd8d4cc)), 'rgba(60,54,46,0.35)');
    if (!Hm) { c.globalCompositeOperation = 'multiply'; const s = c.createLinearGradient(x, 0, x + w, 0); [[0, '#e8e8e8'], [0.25, '#ffffff'], [0.5, '#d0d0d0'], [0.75, '#707070'], [1, '#e8e8e8']].forEach(([k, col]) => s.addColorStop(k, col)); c.fillStyle = s; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; }
  }
}

// the wing pages: u along the span (s), v across the chord (the leading edge at the top, v(c) = 0.98 - 0.96 c).
// Rows from the trailing edge forward, each row's tips over the roots of the one behind
function paintWing(c, S, side, mode, dye) {
  const Tm = mode === 'team', Hm = mode === 'height' || Tm, R = rnd(side === 'top' ? 21 : 37), top = side === 'top';
  OWL_LIFT = top ? 0 : 175;
  const X = (s) => s * S, Yc = (cc) => (0.02 + 0.96 * cc) * S, kx = S / (WX1 - WX0);
  const ang = (s) => -0.55 * s * s + 0.08 * (1 - s);
  c.clearRect(0, 0, S, S);
  c.fillStyle = Tm ? '#000' : Hm ? '#808080' : cso(hx(top ? 0x2c1e14 : 0x3a2c22)); c.fillRect(0, 0, S, Yc(0.86));
  const row = (ca, cb, wW, s0, s1, cols, o = {}) => {
    const step = wW * (o.dense || 0.72) / (WX1 - WX0);
    for (let s = s0 + R() * step * 0.5; s < s1; s += step * (0.85 + 0.3 * R())) {
      if (o.gap && R() < o.gap) continue;
      const a = ca + (R() - 0.5) * (o.ja || 0.02), b = cb - (o.tipJ ? R() * o.tipJ : (R() - 0.5) * 0.02);
      const w = wW * kx * (0.95 + 0.2 * R()), h = (b - a) * 0.96 * S, an = ang(s) + (R() - 0.5) * 0.08, k = R();
      if (Tm) { const q = dye && o.dyed ? '#fff' : '#000'; quill(c, X(s), Yc(a), w, h, an, q, q, null); continue; }
      if (Hm) { quill(c, X(s), Yc(a), w, h, an, HGT.c0, HGT.c1, HGT.edge); continue; }
      // (dyed: the feathers painted pale and neutral, so the owner's colour laid over them keeps their light and dark)
      if (dye && o.dyed) { quill(c, X(s), Yc(a), w, h, an, cso(mixc(hx(0xc0bab2), hx(0xcac4bc), k)), cso(mixc(hx(0xf8f4ee), hx(0xfffcf8), k)), 'rgba(110,100,90,0.5)'); continue; }
      const [c0, c1, e] = cols(s, k);
      quill(c, X(s), Yc(a), w, h, an, null, null, e, typeof c0 === 'string' ? [[0, c0], [1, c1]] : c0);
    }
  };
  if (top) {
    // the secondaries (and the inner primaries on the hand), dark, their tips the ragged trailing edge
    row(0.5, 1.0, 0.046, -0.02, 1.02, (s, k) => [[[0, cso(mixc(hx(0x4a3626), hx(0x3e2c1e), k))], [0.55, cso(hx(0x34261a))], [0.86, cso(hx(0x2a1e15))], [1, cso(hx(0x1a130d))]], null, 'rgba(8,5,3,0.55)'], { tipJ: 0.04, gap: 0.05 });
    // greater coverts: brown with a pale fringe at the tip
    row(0.34, 0.62, 0.052, -0.02, 1.02, (s, k) => [[[0, cso(hx(0x2e2016))], [0.75, cso(mixc(hx(0x5e4430), hx(0x6e5038), k))], [1, cso(hx(0x9a7a52))]], null, 'rgba(10,6,3,0.5)'], { dyed: true });
    // median coverts
    row(0.22, 0.44, 0.044, -0.02, 0.97, (s, k) => [cso(hx(0x33241a)), cso(mixc(mixc(hx(0x86643e), hx(0x9a7448), k), hx(0x4e3828), sm(0.4, 0.85, s))), 'rgba(12,8,4,0.45)'], { dyed: true });
    // lesser coverts: the eagle's tawny bar, small scales in several rows
    for (let ca = 0.2; ca >= 0.04; ca -= 0.05) row(ca, ca + 0.1, 0.032, -0.02, 0.92, (s, k) => [cso(hx(0x4a3420)), cso(mixc(mixc(hx(0xa88050), hx(0xc09a62), k), hx(0x5a4030), sm(0.35, 0.8, s))), 'rgba(30,18,8,0.4)'], { dense: 0.75, dyed: true });
    // marginal coverts along the leading edge: small and dark
    row(-0.03, 0.07, 0.024, -0.02, 1.02, (s, k) => [cso(hx(0x241810)), cso(hx(0x5a4028)), 'rgba(0,0,0,0.3)'], { dense: 0.8 });
    // the scapulars over the wing's root: body feathers, big and brown
    row(-0.05, 0.55, 0.075, -0.04, 0.12, (s, k) => [cso(hx(0x2a1a10)), cso(mixc(hx(0x6a4a30), hx(0x7a5838), k)), 'rgba(10,6,3,0.5)'], { dense: 0.6 });
  } else {
    // from below: pale grey flight feathers with dark bars and a dark trailing band, dark chocolate coverts
    row(0.42, 1.0, 0.046, -0.02, 1.02, (s, k) => [cso(mixc(hx(0x9a8e80), hx(0x8a7e72), k)), cso(hx(0x7a6e62)), 'rgba(30,24,18,0.5)'], { tipJ: 0.04, gap: 0.05 });
    if (!Hm) {
      c.save(); c.globalCompositeOperation = 'source-atop';
      for (const [a, b, al] of [[0.56, 0.59, 0.35], [0.66, 0.69, 0.35], [0.76, 0.79, 0.35], [0.88, 1.0, 0.7]]) { c.fillStyle = 'rgba(28,20,14,' + al + ')'; c.fillRect(0, Yc(a), S, Yc(b) - Yc(a) + (b >= 1 ? S : 0)); }
      c.restore();
    }
    row(0.28, 0.52, 0.05, -0.02, 1.02, (s, k) => [cso(hx(0x24160e)), cso(mixc(hx(0x5a3e2a), hx(0x6a4a32), k)), 'rgba(8,5,3,0.5)']);
    for (let ca = 0.2; ca >= 0.04; ca -= 0.06) row(ca, ca + 0.12, 0.036, -0.02, 0.98, (s, k) => [cso(hx(0x1e120a)), cso(mixc(hx(0x3e2a1c), hx(0x4e3424), k)), 'rgba(0,0,0,0.35)']);
    row(-0.04, 0.5, 0.07, -0.04, 0.1, (s, k) => [cso(hx(0x1e120a)), cso(hx(0x4a3020)), 'rgba(0,0,0,0.4)'], { dense: 0.6 });
  }
  if (!Hm) {
    // an owl's wing: the flight feathers barred across (soft dark bands from feather to feather), the coverts spotted
    c.save(); c.globalCompositeOperation = 'source-atop';
    for (let k = 0; k < 5; k++) { const cc = (top ? 0.6 : 0.52) + k * 0.075; c.fillStyle = top ? 'rgba(24,20,16,0.42)' : 'rgba(60,54,46,0.22)'; c.beginPath(); c.moveTo(0, Yc(cc)); for (let s = 0; s <= 1.001; s += 0.02) c.lineTo(X(s), Yc(cc + 0.01 * Math.sin(s * 37) + 0.04 * s)); for (let s = 1; s >= -0.001; s -= 0.02) c.lineTo(X(s), Yc(cc + 0.026 + 0.01 * Math.sin(s * 37 + 1) + 0.04 * s)); c.closePath(); c.fill(); }
    if (top) for (let i = 0; i < 260; i++) { const s = R(), cc = 0.02 + 0.5 * R(); c.fillStyle = 'rgba(236,232,222,' + (0.45 + 0.4 * R()) + ')'; c.beginPath(); c.ellipse(X(s), Yc(cc), 2.2 + 1.5 * R(), 1.6 + R(), 0, 0, 7); c.fill(); }
    c.restore();
  }
  if (!Hm) {
    // form shading: the leading edge's roll catches light on top and darkens below; the root a little in the body's
    // shadow (lightly: the root shows when the wing is raised, and the shoulder cape covers it at rest)
    c.save(); c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(0, 0, 0, S);
    (top ? [[0, 'rgba(255,240,220,0.14)'], [0.08, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']] : [[0, 'rgba(0,0,0,0.35)'], [0.12, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]).forEach(([k, col]) => g.addColorStop(k, col));
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    const r = c.createLinearGradient(0, 0, X(0.16), 0); r.addColorStop(0, 'rgba(0,0,0,' + (top ? 0.12 : 0.3) + ')'); r.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = r; c.fillRect(0, 0, X(0.16), S);
    c.restore();
  }
}

// the quill page: seven primaries (columns of QW, base at the top), then the tail (u from TU0): twelve feathers as
// strips that the fan spreads, the middle ones longest (the wedge), banded grey-brown with a dark tip
function paintQuills(c, S, mode, dye, under) {
  const Tm = mode === 'team', Hm = mode === 'height' || Tm, R = rnd(53);
  c.clearRect(0, 0, S, S);
  for (let k = 0; k < 6; k++) {
    const x0 = k * QW * S, w = QW * S, sx = x0 + w * 0.42, L = S * 0.985, em = 1;
    const pth = () => { c.beginPath(); c.moveTo(x0 + w * 0.08, 0); c.lineTo(x0 + w * 0.03, L * 0.3); c.lineTo(x0 + w * 0.02, L * em * 0.95);
      c.quadraticCurveTo(x0 + w * 0.04, L * (em + 0.06), x0 + w * 0.12, L * Math.min(1, em + 0.08)); c.lineTo(x0 + w * 0.1, L * 0.88); c.quadraticCurveTo(x0 + w * 0.14, L * 1.0, sx, L * 1.0); c.quadraticCurveTo(x0 + w * 0.86, L * 1.0, x0 + w * 0.92, L * 0.86);
      c.lineTo(x0 + w * 0.96, L * 0.4); c.lineTo(x0 + w * 0.97, L * 0.05); c.lineTo(x0 + w * 0.9, 0); c.closePath(); };
    pth();
    const g = c.createLinearGradient(0, 0, 0, L);
    if (Tm) { g.addColorStop(0, '#000'); g.addColorStop(1, '#000'); } else if (Hm) { g.addColorStop(0, '#606060'); g.addColorStop(1, '#a0a0a0'); } else (under ? [[0, '#fcfaf4'], [0.7, '#f0ece4'], [1, '#e8e2d8']] : [[0, '#d8b47c'], [0.3, '#c8a068'], [0.7, '#b89058'], [0.94, '#d0b080'], [1, '#e8d4b0']]).forEach(([q, col]) => g.addColorStop(q, col));
    c.fillStyle = g; c.fill();
    if (!Hm) {
      c.save(); pth(); c.clip();
      c.fillStyle = under ? 'rgba(120,112,104,0.16)' : 'rgba(90,80,70,0.45)'; for (let y = L * 0.16; y < L * 0.92; y += L * 0.13) c.fillRect(x0, y, w, L * 0.045);   // faint grey bars
      c.fillStyle = under ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.25)'; c.fillRect(sx, 0, w, L);                                                         // the inner vane a shade darker
      c.restore();
      c.strokeStyle = 'rgba(120,104,84,0.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sx, 0); c.quadraticCurveTo(sx - 1, L * 0.5, sx + 1, L * 0.96); c.stroke();
      pth(); c.strokeStyle = under ? 'rgba(80,70,60,0.35)' : 'rgba(0,0,0,0.6)'; c.lineWidth = 1.5; c.stroke();
    } else { c.strokeStyle = '#d0d0d0'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, L * 0.96); c.stroke(); }
  }
  const x0 = TU0 * S, Wt = S - x0, n = 12;
  const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));   // outer first
  for (const i of order) {
    const a = (i + 0.5) / n * 2 - 1, cx = x0 + (i + 0.5) / n * Wt, w = Wt / n * 1.6, L = S * (0.985 - 0.1 * a * a);
    const pth = () => { c.beginPath(); c.moveTo(cx - w * 0.4, 0); c.lineTo(cx - w * 0.5, L * 0.85); c.quadraticCurveTo(cx - w * 0.45, L, cx, L); c.quadraticCurveTo(cx + w * 0.45, L, cx + w * 0.5, L * 0.85); c.lineTo(cx + w * 0.4, 0); c.closePath(); };
    pth();
    const g = c.createLinearGradient(0, 0, 0, L);
    // (dye: the tail's light bands widened, painted pale, and the owner's colour laid over them)
    const BANDS = under ? [[0, '#f4f0e8'], [1, '#fcfaf4']] : dye ? [[0, '#3a2a1e'], [0.2, '#3a2a1e'], [0.24, '#c4beb6'], [0.34, '#fcf8f2'], [0.38, '#34261a'], [0.45, '#34261a'], [0.49, '#c4beb6'], [0.6, '#fcf8f2'], [0.64, '#2c2018'], [0.72, '#22180f'], [1, '#140e09']]
      : [[0, '#b88c50'], [0.16, '#b88c50'], [0.2, '#e0c08c'], [0.3, '#b08448'], [0.36, '#dcbc88'], [0.46, '#a87c44'], [0.52, '#d8b884'], [0.62, '#a07440'], [0.68, '#d4b480'], [0.78, '#9a703c'], [0.86, '#d0b07c'], [1, '#e8d4b0']];
    if (Tm) (dye ? [[0, '#000'], [0.2, '#000'], [0.235, '#fff'], [0.345, '#fff'], [0.375, '#000'], [0.45, '#000'], [0.485, '#fff'], [0.605, '#fff'], [0.635, '#000'], [1, '#000']] : [[0, '#000'], [1, '#000']]).forEach(([q, col]) => g.addColorStop(q, col));
    else if (Hm) { g.addColorStop(0, '#707070'); g.addColorStop(1, '#a8a8a8'); }
    else BANDS.forEach(([q, col]) => g.addColorStop(q, col));
    c.fillStyle = g; c.fill();
    c.strokeStyle = Tm ? '#000' : Hm ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.55)'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = Tm ? '#000' : Hm ? '#d0d0d0' : 'rgba(130,112,90,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, L * 0.95); c.stroke();
  }
}

// ---- the scanned head's page: u, v = 0.5 + r (cos a, sin a), r = (angle off the face's axis) / pi / 2, a = the angle
// round it (0: the bird's left, up: the crown). The disc is a heart about r < 0.17 (a cleft over the beak, a point
// at the chin), a golden rim round it, the crown and nape buff washed grey with fine dark-and-white dots, the throat
// white; the eyes' dark patches, a pale horn beak on the ridge
const HC = [0.0125, 0.535, 0.24];
function headUV(p) { const d = [p[0] - HC[0], p[1] - HC[1], p[2] - HC[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, th = Math.acos(clamp(d[2] / l, -1, 1)), a = Math.atan2(d[1], d[0]), r = th / Math.PI * 0.5; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; }
const discR = (a) => 0.142 + 0.012 * Math.sin(a) - 0.04 * Math.exp(-Math.pow((a - Math.PI / 2) / 0.22, 2)) + 0.03 * Math.exp(-Math.pow((a + Math.PI / 2) / 0.35, 2));
function paintHead(c, S, mode) {
  const Hm = mode === 'height', R = rnd(77), X = (u) => u * S, Y = (v) => (1 - v) * S, P = (r, a) => [X(0.5 + r * Math.cos(a)), Y(0.5 + r * Math.sin(a))];
  c.fillStyle = Hm ? '#808080' : '#c8964e'; c.fillRect(0, 0, S, S);
  if (Hm) return;
  // the throat and the lower sides white, the crown buff: by the angle round
  for (let i = 0; i < 4000; i++) {
    const a = R() * 2 * Math.PI, r = 0.15 + R() * 0.36, [x, y] = P(r, a), lowr = Math.sin(a) < -0.35;
    c.fillStyle = lowr ? 'rgba(250,246,238,0.9)' : R() < 0.5 ? 'rgba(160,160,158,0.35)' : 'rgba(214,160,90,0.5)';
    c.beginPath(); c.ellipse(x, y, 5 + 5 * R(), 3 + 3 * R(), a, 0, 7); c.fill();
    if (!lowr && R() < 0.25) { c.fillStyle = 'rgba(30,24,20,0.8)'; c.fillRect(x, y, 2, 2); c.fillStyle = 'rgba(255,255,250,0.9)'; c.fillRect(x + 2, y, 2, 2); }
  }
  // the disc: white, faintly warm toward the eyes, its golden rim with a dark edge
  const disc = (k) => { c.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * 2 * Math.PI, [x, y] = P(discR(a) * k, a); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); };
  disc(1.075); c.fillStyle = '#9a6030'; c.fill();
  disc(1.04); c.fillStyle = '#c88a44'; c.fill();
  disc(1.0); c.fillStyle = '#f8f2ea'; c.fill();
  for (const s of [1, -1]) {
    const [x, y] = P(0.075, s > 0 ? 0 : Math.PI);
    c.fillStyle = '#120e0c'; c.beginPath(); c.ellipse(x, y, 0.026 * S, 0.022 * S, 0, 0, 7); c.fill();
  }
  // the ridge between the discs: white feathers down to a pale horn beak
  c.fillStyle = '#e4cdb4'; c.beginPath(); c.ellipse(X(0.5), Y(0.45), 0.012 * S, 0.03 * S, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(150,120,100,0.6)'; c.lineWidth = 1.5; c.stroke();
}

// ---- geometry helpers ----
// remap a loft's UVs into a rectangle of a page: u around into u0..u1, v along (normalised by vOf(ring) or by
// length) into v1 (first ring) .. v0 (last ring), or the other way with up
function loftUV(K, rings, o, rect, vOf, up) {
  const g = K.loft(rings, o), uv = g.attributes.uv, seg = o.seg || 12, Wn = seg + 1, n = rings.length;
  let vmax = 0; for (let i = 0; i < n * Wn; i++) vmax = Math.max(vmax, uv.getY(i));
  const RV = [...Array(n).keys()].map((i) => (vOf ? vOf(i) : uv.getY(i * Wn) / (vmax || 1))), [u0, v0, u1, v1] = rect, ringV = (i) => RV[i];
  const V = (f) => (up ? v0 + f * (v1 - v0) : v1 - f * (v1 - v0));
  for (let i = 0; i < uv.count; i++) {
    if (i < n * Wn) { const r = Math.floor(i / Wn); uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), V(ringV(r))); }
    else { const capR = i < n * Wn + Wn + 1 ? 0 : n - 1, k = (i - n * Wn) % (Wn + 1); uv.setXY(i, u0 + (u1 - u0) * Math.min(1, k / seg), V(ringV(capR))); }
  }
  return g;
}
// a grid surface from a function (i/cols, j/rows) -> { p, uv }; flipped so its faces look toward +want (y)
// (one page for the wing's two faces, L4: the upper paint in its top half, the under paint in its bottom half)
const wingPage = (c, S, m) => { c.clearRect(0, 0, S, S); half(c, S, 0, () => paintWing(c, S, 'top', m, true)); half(c, S, S / 2, () => { paintWing(c, S, 'under', m);
  // (white beneath: a pale wash over the under paint, so it reads white in the shade under the wing)
  if (m === 'albedo') { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(252,249,242,0.55)'; c.fillRect(0, 0, S, S); c.restore(); } }); };
const half = (c, S, y, fn) => { c.save(); c.beginPath(); c.rect(0, y, S, S / 2); c.clip(); c.clearRect(0, y, S, S / 2); c.translate(0, y); c.scale(1, 0.5); fn(); c.restore(); };
const quillPage = (c, S, m) => { c.clearRect(0, 0, S, S); half(c, S, 0, () => paintQuills(c, S, m, true)); half(c, S, S / 2, () => paintQuills(c, S, m, false, true)); };
function grid(K, cols, rows, fn, want) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { const q = fn(i / cols, j / rows); pos.push(...q.p); uv.push(...q.uv); }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const P = (k) => pos.slice(k * 3, k * 3 + 3), e1 = sub(P(rows + 1), P(0)), e2 = sub(P(1), P(0));
  const ny = e1[2] * e2[0] - e1[0] * e2[2];
  if (Math.sign(ny) !== Math.sign(want)) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  const g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return { g, pos };
}
// the leg and toe paths (rest pose, model space) and where along them the trousers and the talons begin
function legPath(Sd) {
  const hip = add(H('thigh' + Sd), [0, 0.02, 0]), knee = H('shin' + Sd), ank = H('tars' + Sd), ft = T('tars' + Sd);
  return [[hip, 0.062], [lerp3(hip, knee, 0.5), 0.07], [knee, 0.068], [lerp3(knee, ank, 0.5), 0.06], [lerp3(knee, ank, 0.9), 0.05], [lerp3(ank, ft, 0.06), 0.028], [lerp3(ank, ft, 0.55), 0.025], [ft, 0.024]];
}
const arcF = (pts, upto) => { let a = 0, t = 0; for (let i = 1; i < pts.length; i++) { const l = len(sub(pts[i], pts[i - 1])); t += l; if (i <= upto) a += l; } return a / t; };
const LEGF = arcF(legPath('L').map((r) => r[0]), 4) + 0.02;
const TOE_L = [0.085, 0.1, 0.085, 0.07], CLAW = [[0.022, -0.004], [0.038, -0.018], [0.042, -0.042]];
function toePts(ft, d, L) {
  const tip = add(ft, mul(d, L));
  return [[ft, 0.02], [add(ft, mul(d, L * 0.5)), 0.018], [tip, 0.015], ...CLAW.map(([f, dy], i) => [add(add(tip, mul(d, f)), [0, dy, 0]), [0.012, 0.0075, 0.0015][i]])];
}
const TOEF = arcF(toePts([0, 0, 0], [0, 0, 1], 0.1).map((r) => r[0]), 2) + 0.03;

// a blade as two one-sided faces: the upper one (v squeezed into the page's top half, the buff paint) facing up, the
// under one (the bottom half, white) wound the other way, so each side shows its own paint and neither is lit from
// behind (one double-sided blade showed the buff paint, dark, from below)
// (mirrored: a blade whose front face looks down, as the left wing's fingers are built)
function twoFaced(g, mirrored) {
  const out = [];
  for (const lo of [false, true]) {
    const g2 = g.clone(), uv = g2.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (lo ? 0 : 0.5) + 0.5 * uv.getY(i));
    if (lo !== !!mirrored) { const ix = g2.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g2.index.needsUpdate = true; }
    // (the two faces stood 1.5 mm apart along their normals: coplanar, the one drawn last would win from both sides
    // wherever the blade is drawn double-sided, as alpha-cut blades are at the far level)
    g2.computeVertexNormals();
    { const P = g2.attributes.position, N = g2.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + 0.0015 * N.getX(i), P.getY(i) + 0.0015 * N.getY(i), P.getZ(i) + 0.0015 * N.getZ(i)); P.needsUpdate = true; }
    out.push([g2, lo]);
  }
  return out;
}

export function build(K, { lod }) {
  const M = K.M, THREE = K.THREE, Sg = (n, min) => K.seg(n, min);
  K.bone('lift');
  for (const b of SK.bones) {
    if (b.name === 'root') continue;
    const parent = b.parent === 'root' ? 'lift' : b.parent, ph = b.parent === 'root' ? [0, 0, 0] : H(b.parent);
    K.bone(b.name, { parent, pos: sub(b.head, ph) });
  }
  const pg = (name, fn, alpha, team) => K.layer('duskowl.' + name + '.' + REV, Object.assign({ albedo: (c, S) => fn(c, S, 'albedo'), height: (c, S) => fn(c, S, 'height') }, alpha ? { alpha: true } : {}, team ? { team: (c, S) => fn(c, S, 'team') } : {}));
  const lBody = pg('body', paintBody), lTop = pg('wing', wingPage, true, true);
  const mTop = M.custom({ name: 'duskowl.wingTop', color: 0xffffff, team: 1, layer: lTop, alpha: 'cutout', side: lod >= 2 ? 'double' : 'front', rough: 0.95, bump: 0.7, grime: 0, ao: 0.7 });
  const lUnder = lTop, lQuill = pg('quill', quillPage, true, true);
  const mBody = M.custom({ name: 'duskowl.body', color: 0xffffff, layer: lBody, rough: 0.95, bump: 0.7, grime: 0, ao: 0.8 });
  const mUnder = M.custom({ name: 'duskowl.wingUnder', color: 0xffffff, layer: lUnder, alpha: 'cutout', side: 'front', rough: 0.95, bump: 0.5, grime: 0, ao: 0.7 });
  const mQuill = M.custom({ name: 'duskowl.quill', color: 0xffffff, team: 1, layer: lQuill, alpha: 'cutout', side: 'front', rough: 0.9, bump: 0.4, grime: 0, ao: 0.7 });
  // the beak and talons: the same page, without baked occlusion (the mandibles shade each other into mud)
  const mHorn = M.custom({ name: 'duskowl.horn', color: 0xffffff, layer: lBody, rough: 0.45, bump: 0.3, grime: 0, ao: 0 });
  // team colour (L6): the saddle blanket, the panniers' covers and the straps; the baskets wicker. (The blanket was
  // leather: from the game camera the owl's back is most of what shows of the harness, and the owner's colour on
  // the thin girths alone did not read)
  const CM = C.mats(K), mWicker = CM.wattle([2, 1]), mPad = M.custom({ name: 'duskowl.pad', color: 0xe8e2d8, team: 1, rough: 0.9, layer: 'rough', bump: 0.6, sheen: 0.3, grime: 0.4 });
  const mCloth = M.custom({ name: 'duskowl.cloth', color: 0xffffff, team: 1, rough: 0.9, layer: 'rough', bump: 0.5, sheen: 0.3, side: 'double', grime: 0.3 }), mStrap = M.custom({ name: 'duskowl.strap', color: 0x3a2416, rough: 0.7, layer: 'rough', bump: 0.6 }), mBrass = M.brass();
  const mEye = M.custom({ name: 'duskowl.eye', color: 0xd89a1c, rough: 0.12, grime: 0, ao: 0 });
  const mPupil = M.custom({ name: 'duskowl.pupil', color: 0x080606, rough: 0.1, grime: 0, ao: 0 });

  // ---- the body, neck and head: one loft, skinned along its length with smooth blends ----
  const nR = Sg(24, 8), segB = 2 * Sg(10, 4);
  const rings = [], vs = [];
  for (let i = 0; i < nR; i++) { const t = i / (nR - 1), f = fineAt('t', t); rings.push({ p: [0, f.y, f.z], rx: f.rx, ry: f.ry, n: f.n }); vs.push(f.d); }
  const bodyG = loftUV(K, rings, { seg: segB, caps: true }, [0, BV0, 1, BV1], (i) => vs[i], true);
  const AN = [['tailBase', -0.22], ['body', -0.02], ['chest', 0.1], ['neck1', 0.15], ['neck2', 0.19], ['head', 0.225]];
  const along = (z) => {
    if (z <= AN[0][1]) return { [AN[0][0]]: 1 };
    for (let i = 0; i < AN.length - 1; i++) if (z <= AN[i + 1][1]) { const k = sm(AN[i][1], AN[i + 1][1], z); return { [AN[i][0]]: 1 - k, [AN[i + 1][0]]: k }; }
    return { head: 1 };
  };
  K.skin(bodyG, mBody, (i, x, y, z) => along(z), { label: 'body' });

  // ---- the head: the scan, rigid on the head bone, its own page by the azimuthal projection (see paintHead); the
  // eyes dark and glossy (a barn owl's), small balls set into the scan's sockets ----
  const lHead = K.layer('duskowl.head.' + REV, { albedo: (c, S) => paintHead(c, S, 'albedo'), height: (c, S) => paintHead(c, S, 'height') });
  BASE.skin(K, RAW, { lod, mat: M.custom({ name: 'duskowl.head', color: 0xffffff, layer: lHead, rough: 0.95, bump: 0.5, grime: 0, ao: 0.6 }), uv: headUV, label: 'head' });
  if (lod < 2) for (const s of [1, -1]) K.mesh(K.ball(0.017, Sg(8, 5), Sg(6, 4)), mPupil, { bone: 'head', space: 'model', pos: [HC[0] + s * 0.05, 0.534, 0.326], label: 'eye' });

  // ---- the wings: an upper and an under skin over the planform, cambered, skinned across the arm ----
  const cols = Sg(18, 5), rowsW = Sg(7, 3), Y0 = H('humL')[1];
  const surf = (s, c, sd, under) => {
    const pl = plan(s), camber = 0.03 * (1 - 0.5 * s) * Math.sin(Math.PI * c), th = lerp(0.042, 0.012, s);
    const thick = th * Math.sqrt(c) * Math.pow(1 - c, 1.3) / 0.345, y = Y0 + camber + (under ? -0.35 : 0.65) * thick - 0.025 * s * s;
    return [pl.x * sd, y, pl.le - pl.ch * c];
  };
  const wWt = (x, Sd) => {
    // (the joints' distances out from the middle: the right wing's joints lie at negative x, and read signed they put
    // every point of that wing past the wrist, so the whole right wing rode on the hand as one rigid plate, tearing
    // away from the shoulder in every stroke)
    const ax = Math.abs(x), eb = Math.abs(H('hum' + Sd)[0]), el = Math.abs(H('fore' + Sd)[0]), wr = Math.abs(H('hand' + Sd)[0]);
    // (the root: the wing's surface where it leaves the body follows the body, and takes up the humerus's turn over
    // the next 0.09 out, a short soft shoulder; ending at the body's surface, the root swung its trailing edge out of
    // the flank with the arm's twist and sweep, up to 0.05-0.1 of the model's units in a wingbeat and a stoop)
    const kb = sm(eb - 0.01, eb + 0.09, ax), ke = sm(el - 0.03, el + 0.03, ax), kw = sm(wr - 0.025, wr + 0.025, ax);
    const o = { body: 1 - kb, ['hum' + Sd]: kb * (1 - ke), ['fore' + Sd]: ke * (1 - kw), ['hand' + Sd]: kw };
    for (const k in o) if (o[k] < 1e-4) delete o[k];
    return o;
  };
  for (const [Sd, sd] of [['L', 1], ['R', -1]]) {
    for (const under of lod >= 2 ? [false] : [false, true]) {
      const { g } = grid(K, cols, rowsW, (a, b) => { const c = Math.pow(b, 1.5); return { p: surf(a, c, sd, under), uv: [a, (under ? 0 : 0.5) + 0.5 * (0.98 - 0.96 * c)] }; }, under ? -1 : 1);
      if (under) K.skin(g, mUnder, (i, x) => wWt(x, Sd), { label: 'wing' });
      else K.skin(g, mTop, (i, x) => wWt(x, Sd), { label: 'wing' });
    }
    // the fingers: blades on the primaries' bones, bases spread along the hand's end inside the wing, splayed
    const pe = plan(1), nb = Sg(4, 1);
    FING.forEach((L, k) => {
      const a = P0.fan[k] * SPLAY, cz = lerp(pe.le - 0.02, pe.te + 0.05, k / 6), up = 0.06 * (1 - k / 6), bk = 0.22 * (1 - k / 6);
      const dir = (t) => { const b = a - bk * t * t; return [Math.cos(b) * sd, 0, Math.sin(b)]; }, d = dir(0), n = [-d[2], 0, d[0]];
      const base = [(WX1 - 0.05) * sd, Y0 + 0.012 - 0.025 - 0.0025 * k, cz], wK = FW * (k === 0 ? 0.8 : 1);
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= nb; i++) {
        const t = i / nb, c = add(base, add(mul(lerp3(d, dir(t), 0.5), L * t), [0, (up - 0.02) * t * t, 0])), dt = dir(t), nt = [-dt[2], 0, dt[0]];
        for (const [j, f] of [[0, -0.5], [1, 0], [2, 0.5]]) { const p = add(c, mul(nt, f * wK * sd)); p[1] += j === 1 ? 0.005 : 0; pos.push(...p); uv.push(k * QW + QW * (j / 2), 1 - t * 0.99); }
        if (i) { const q = (i - 1) * 3; idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4, q + 1, q + 4, q + 2, q + 2, q + 4, q + 5); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      for (const [gg] of twoFaced(g, sd > 0)) K.mesh(gg, mQuill, { bone: 'prim' + k + Sd, space: 'model', label: 'fingers' });
    });
    // the shoulder: the scapulars and the marginal coverts as one feathered cape over the join. Its inner edge lies on
    // the back under the saddle blanket, its outer edge on the wing's upper skin out to SHO.x1, and its front row rolls
    // over the leading edge down onto the breast, so the wing's root has no free edge. Each point blends from the
    // body to the wing's own weights over the back (f), so from the join out it moves with the wing's skin under it:
    // when the arm rises the part on the back lifts a little with it, a feathered slope from under the blanket into the
    // wing, and folded in the stoop the cape lies on the folded wing instead of crossing the blanket (a real bird's
    // scapulars and coverts cover the join the same way, and the muscle under them rounds the shoulder from the front)
    {
      // (at the far level the blanket and the body are coarse, so the cape starts lower on the back and lies closer to
      // it, or its corners show through the blanket's edge)
      const SHO = lod >= 2 ? Object.assign({}, SHOULDER, SHOULDER.far) : SHOULDER;
      const ca = Sg(SHO.cols, SHO.colsMin), cb = Sg(SHO.rows, SHO.rowsMin);
      const cape = (a, b) => {
        // across (a): over the back from the spine to where the wing leaves the body, then along the wing's upper skin
        const z0 = lerp(SHO.zF, SHO.zB, b), r0 = fineAt('z', z0);
        const thJ = Math.asin(clamp((Y0 + 0.012 - r0.y) / (r0.ry * SHO.k), -1, 1)), xJ = Math.cos(thJ) * r0.rx * SHO.k;
        let p, u0;
        if (a <= SHO.aJ) { const th = lerp(SHO.th0, thJ, sm(0, 1, a / SHO.aJ) * 0.5 + 0.5 * a / SHO.aJ); p = [Math.cos(th) * r0.rx * SHO.k * sd, r0.y + Math.sin(th) * r0.ry * SHO.k, z0]; u0 = SHO.uS * a / SHO.aJ; }
        else {
          const u = (a - SHO.aJ) / (1 - SHO.aJ), x = lerp(xJ, SHO.x1, u); u0 = lerp(SHO.uS, (x - WX0) / (WX1 - WX0), sm(0, 0.5, u));
          const pl = plan((x - WX0) / (WX1 - WX0)), zW = lerp(pl.le + SHO.wrap, pl.le - SHO.cB * (1 - 0.45 * u) * pl.ch, b), c = (pl.le - zW) / pl.ch;
          const on = surf((x - WX0) / (WX1 - WX0), clamp(c, 0, 1), sd, false);
          // (ahead of the leading edge the front rows roll down over it, toward the breast; the lift off the skin tapers
          // toward the outer edge, where the cape is welded to the wing, and toward the rear hem, which lies flush; the hem
          // curves forward toward the outer edge, so the cape ends in a rounded lobe on the wing, not a square step)
          const roll = c < 0 ? -c * pl.ch : 0;
          p = [x * sd, on[1] + SHO.off * (1 - 0.6 * u) * (1 - 0.6 * b * b) - roll * SHO.roll * (1 - 0.5 * u), zW];
          // (blend the wing part's front into the body's front edge near the join, so the roll meets the chest)
          const kz = 1 - sm(0, 0.35, u); p[2] = lerp(p[2], z0, kz * (1 - b)); p[1] = lerp(p[1], r0.y + Math.sin(thJ) * r0.ry * SHO.k, kz * 0.5);
        }
        return { p, uv: [u0, 0.5 + 0.5 * (0.98 - 0.96 * clamp(lerp(-0.02, SHO.cB, b), 0, 1))] };
      };
      const { g } = grid(K, ca, cb, cape, 1);
      const cw = (i, x, y, z) => {
        const w = wWt(x, Sd);
        // (f: how much of the wing's own weighting a point takes, from none at the spine to all a little past the join)
        const f = sm(0, SHO.f1, capeA[i]), o = {};
        for (const k in w) o[k] = (o[k] || 0) + f * w[k];
        o.body = (o.body || 0) + (1 - f);
        for (const k in o) if (o[k] < 1e-4) delete o[k];
        return o;
      };
      const capeA = []; for (let i = 0; i <= ca; i++) for (let j = 0; j <= cb; j++) capeA.push(i / ca);
      K.skin(g, mTop, cw, { label: 'shoulder' });
    }
  }

  // ---- the tail: one fan, skinned across the outer feathers' bones, its wedge and ragged tips cut out ----
  {
    const tc = Sg(8, 3), tr = Sg(3, 1), t0 = H('tail');
    const { g } = grid(K, tc, tr, (a, b) => { const x = (a * 2 - 1); return { p: [x * lerp(0.08, 0.17, b), t0[1] + 0.012 * (1 - x * x) - 0.004 * b, -0.27 - 0.24 * b], uv: [TU0 + a * (1 - TU0), 1 - b * 0.99] }; }, 1);
    const tw = (i, x) => { const k = clamp(Math.abs(x) / 0.2, 0, 1); return x > 0 ? { tail: 1 - k, tailFL: k } : { tail: 1 - k, tailFR: k }; };
    for (const [gg] of twoFaced(g)) K.skin(gg, mQuill, tw, { label: 'tail' });
  }

  // ---- the legs: feathered to the toes, dark talons ----
  for (const Sd of ['L', 'R']) {
    const P = legPath(Sd), kn = H('shin' + Sd)[1], an = H('tars' + Sd)[1];
    K.skin(loftUV(K, P.map(([p, r]) => ({ p, rx: r, ry: r })), { seg: Sg(10, 3), up: [0, 0, 1], caps: true }, RG.leg), mBody, (i, x, y) => {
      const k1 = sm(kn - 0.03, kn + 0.03, y), k2 = sm(an - 0.02, an + 0.02, y);
      const o = { ['thigh' + Sd]: k1 * k2, ['shin' + Sd]: (1 - k1) * k2, ['tars' + Sd]: 1 - k2 };
      for (const k in o) if (o[k] < 1e-4) delete o[k];
      return o;
    }, { label: 'leg' });
    const ft = T('tars' + Sd), d0 = norm(sub(T('toe' + Sd), H('toe' + Sd))), dh = norm(sub(T('hallux' + Sd), H('hallux' + Sd)));
    const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
    const toes = [[rotY(d0, 0.5), TOE_L[0], 'toe'], [d0, TOE_L[1], 'toe'], [rotY(d0, -0.5), TOE_L[2], 'toe'], [dh, TOE_L[3], 'hallux']];
    for (const [d, L, b] of toes) {
      if (lod >= 2 && (b === 'hallux' || d !== d0)) continue;   // (at the far level one toe a foot: the feet are tucked in flight)
      const pts = toePts(ft, d, L).filter((_, i) => lod < 2 || i === 0 || i === 2 || i === 5);
      K.mesh(loftUV(K, pts.map(([p, r]) => ({ p, rx: r, ry: r * 0.9 })), { seg: Sg(5, 3), caps: true }, RG.toe), mHorn, { bone: b + Sd, space: 'model', label: 'feet' });
    }
  }
  // ---- the harness: a saddle blanket in the owner's colour over the back between the wings, two girths in the owner's colour, and two
  // wicker panniers slung low at the flanks under the wings on short straps (bones panL / panR, they swing late).
  // 'loaded': each pannier's cover down and lashed; otherwise the cover hangs open down its outer side ----
  {
    const shell = (z, th, k) => { const r = fineAt('z', clamp(z, -0.27, 0.35)); return [Math.cos(th) * r.rx * k, r.y + Math.sin(th) * r.ry * k, z]; };
    const cols = Sg(12, 5), rws = Sg(4, 2);
    { const { g } = grid(K, cols, rws, (a, b) => ({ p: shell(lerp(-0.12, 0.1, b), lerp(0.55, Math.PI - 0.55, a), 1.05), uv: [a, b] }), 1); g.computeVertexNormals(); K.skin(g, mPad, (i, x, y, z) => along(z), { label: 'harness' }); }
    for (const zg of lod < 2 ? [-0.07, 0.06] : [0.0]) {
      const gr = [];
      for (const dz of [-0.011, 0.011]) { const r = fineAt('z', zg + dz); gr.push({ p: [0, r.y, zg + dz], rx: r.rx * 1.07, ry: r.ry * 1.07 }); }
      K.skin(K.loft(gr, { seg: Sg(16, 8), caps: false }), mCloth, (i, x, y, z) => along(z), { label: 'harness' });
    }
    for (const [Sd, sd] of [['L', 1], ['R', -1]]) {
      const bx = sd * 0.165, by = 0.39, bz = -0.01, BW = 0.07, Hh = 0.095, D = 0.17, on = { bone: 'pan' + Sd, space: 'model' };
      const bv = lod >= 2 ? 0 : 1;   // (plain boxes at the far level: a chamfer is 44 triangles, a box 12)
      K.mesh(K.box(BW, Hh, D, 0.02 * bv), mWicker, Object.assign({ pos: [bx, by, bz], label: 'panniers' }, on));
      // the strap from the basket up under the wing to the pad's edge
      if (lod < 2) K.mesh(K.box(0.012, 0.11, 0.022, 0), mCloth, Object.assign({ pos: [bx - sd * 0.02, by + 0.075, bz], rot: [0, 0, sd * 0.35], label: 'panniers' }, on));
      // the cover, on its hinge along the basket's outer top edge (bone lid, P0.lid): shut and lashed when loaded,
      // hanging open down the outer side when empty; the same cover at the two ends of the lid's turn (W.LID_OPEN),
      // so the load and unload clips swing one into the other
      const hinge = [sd * P0.lid.x, P0.lid.y, P0.lid.z], cw = BW + 0.012;
      const cover = () => {
        const gs = [K.box(cw, 0.012, D + 0.012, 0.004 * bv)];
        if (lod < 2) for (const dz of [-0.045, 0.045]) { const l = K.box(cw + 0.004, 0.016, 0.012, 0); l.translate(0, 0, dz); gs.push(l); }
        for (const g of gs) g.translate(-sd * cw / 2, 0.006, 0);
        return gs;
      };
      for (const g of cover()) K.mesh(g, mCloth, { bone: 'lid' + Sd, space: 'model', pos: hinge, label: 'panniers', variant: 'loaded' });
      for (const g of cover()) K.mesh(g, mCloth, { bone: 'lid' + Sd, space: 'model', pos: hinge, rot: [0, 0, -sd * W.LID_OPEN], label: 'panniers', unless: 'loaded' });
    }
  }
  return { data: {} };
}

export function pose(P, clip, phase, o) {
  const out = W.pose(CLIP[clip] || 'idle', phase, 'duskowl', { seed: 0, alt: FLY });
  for (const n in out) {
    const B = P.B[n === 'root' ? 'lift' : n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    B.position.set(p0.x + t[0], p0.y + t[1] - (n === 'root' ? FLY : 0), p0.z + t[2]);
  }
}
// the painters, for the dev tools (a picture of the atlas)
export const PAGES = { head: (c, S, m) => paintHead(c, S, m), body: (c, S, m) => paintBody(c, S, m), wing: wingPage, quill: quillPage };
