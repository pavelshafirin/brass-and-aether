// The Roc of the Verdant Court (view3d/roster/court.md, U11), second approach (view3d/DESIGN.md section 9): a golden
// eagle's outline (deep-chorded wings, seven long splayed fingers, a long wedge tail) with a white head, on the bird
// rig (view3d/anim/winged.js, preset 'roc'). Built shape first (L1: the outline chosen from three candidates), then
// one smooth skin carrying a painted picture (L3, L4):
//   * the body, neck and head are one loft from the rump to the cere, skinned with smooth blends from the tail's root
//     to the head; the legs are lofts from inside the belly to the feet; beak, brows, eyes and talons are accents
//   * each wing is a smooth cambered surface, an upper and an under skin, carrying a painted wing: three rows of
//     coverts, the secondaries, the inner primaries; only the secondaries' ragged tips are cut out of it
//   * the seven fingers (the outer primaries) and the tail fan are the only cards, alpha-cut blades
//   * four painted pages of 512 (the kit's layer size): body (and beak, legs, toes, brows), upper wing, underwing,
//     quills (primaries and tail). Paint order on each: region colours, feather strokes with a dark root and a light
//     tip (shingled from the tail forward, so each lies over the roots of the row behind), form shading, accents
// The first approach is kept in roc_v1.js (not loaded).
import * as W from '../anim/winged.js';
import * as BM from '../anim/bird_model.js';

const P0 = W.PRESETS.roc, SK = W.skeleton('roc'), FLY = P0.alt;
const ci = (c) => W.clipInfo(c, P0);
export const meta = {
  id: 'roc', name: 'Roc', kind: 'unit', faction: 'court', class: 'medium', radius: 0.7, height: 0.35,
  speed: 4.2, fly: FLY,
  // 'dye': the covert bar and the tail's bands in the owner's colour. Off in play (no actors.js entry sets it): birds
  // keep natural plumage and wear the owner's colour on the harness, cloth and pennants only; the bit stays for tests
  variants: ['dye'],
  attackClip: { ground: 'stoop', air: 'attack' },
  // (rates set by the bake error, `node dev/anim_winged.js bake`: each the lowest that keeps every joint within 7% of
  // the size of where the rig puts it; in the air the engine plays only fly, attack, hit and death, so idle is a short
  // glide for the viewer and the rig's extra clips are not baked)
  clips: {
    idle: { dur: ci('glide').dur, loop: true, fps: 6, rig: 'glide' },
    fly: { dur: ci('cruise').dur, loop: true, fps: 15 },
    attack: { dur: ci('attack').dur, loop: true, fps: 24, hit: ci('attack').hit },
    // (dive: where the engine starts the stoop on a diving pass, the wings snapping in from the glide at flying height,
    // 0.72 of the way through its entry: actors.js diveClip)
    stoop: { dur: ci('stoop').dur, loop: false, fps: 24, hit: ci('stoop').hit, dive: P0.stoopT.entry * 0.72 / ci('stoop').dur },
    hit: { dur: ci('hit').dur, loop: false, fps: 15 },
    death: { dur: ci('death').dur, loop: false, fps: 30 },
  },
  drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 1.0 }],
};
const CLIP = { idle: 'glide', fly: 'cruise', attack: 'attack', stoop: 'stoop', hit: 'hit', death: 'death' };
const { H, T } = BM.joints(SK), { add, sub, mul, lerp3, len, norm } = BM.V3;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const REV = 'r11';   // bump with any change to the painters (the page caches painted layers by name and source)

// ---- shared shape tables (geometry and painters read the same numbers) ----

// the body loft, rump to cere: [z, y, rx, ry]. Heroic: a deep chest, a neck 1.3 times thick, a head about 1.35
// times an eagle's carried well forward
const BODY = [
  [-0.31, 0.468, 0.042, 0.03], [-0.25, 0.466, 0.075, 0.058], [-0.17, 0.463, 0.113, 0.096], [-0.07, 0.462, 0.146, 0.122],
  [0.02, 0.468, 0.156, 0.13], [0.1, 0.482, 0.146, 0.125], [0.165, 0.515, 0.097, 0.097], [0.225, 0.531, 0.116, 0.1, 2.6],
  [0.285, 0.533, 0.106, 0.095, 2.6], [0.335, 0.526, 0.078, 0.082], [0.375, 0.518, 0.05, 0.06], [0.402, 0.513, 0.04, 0.05],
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

// the eye: high on the side of the head under the brow (angle EYE_A above the side line, at EYE_Z)
const EYE_Z = 0.292, EYE_A = 0.4;

// the wing's planform, s 0..1 from inside the body to the end of the hand: x, leading edge z, chord
const WX0 = 0.05, WX1 = 0.5;
function plan(s) {
  const x = lerp(WX0, WX1, s);
  const le = 0.148 + 0.022 * Math.exp(-Math.pow((x - 0.43) / 0.08, 2)) - 0.05 * (1 - sm(0.05, 0.16, x));
  const ch = x < 0.27 ? lerp(0.4, 0.52, sm(0.05, 0.27, x)) : x < 0.44 ? lerp(0.52, 0.49, (x - 0.27) / 0.17) : lerp(0.49, 0.4, (x - 0.44) / 0.06);
  return { x, le, ch, te: le - ch };
}
// the fingers: blade lengths (the middle ones longest, as an eagle's), their bases spread along the hand's end
const FING = [0.29, 0.34, 0.36, 0.35, 0.32, 0.28, 0.23], FW = 0.074, SPLAY = 1.3;
// atlas regions (u0, v0, u1, v1) on the body page; the body loft fills v BV0..BV1 (head at the top)
const BV0 = 0.36, BV1 = 0.995;
const RG = { leg: [0, 0.19, 0.5, 0.345], toe: [0.5, 0.19, 0.75, 0.345], beak: [0.75, 0.19, 1, 0.345], brow: [0, 0.02, 0.25, 0.17] };
const QW = 0.09375, TU0 = 0.66;
// the pennants: from z0 (under the saddle cloth's hem) to z1, well past the tail's tip (-0.69); three bones each
// the shoulder cape (see build): spine angle th0 and shell scale k on the back, where it meets the wing (aJ of the way
// across), out to x1 on the wing; from zF (the chest) to zB over the back and cB of the chord on the wing; the roll
// over the leading edge (wrap ahead of it, dropping roll per unit); the lift off the skin (off); f0: where the wing's
// weights are whole (f1 of the way across); uS: the wing page's u where the cape leaves the body (its root: the scapulars)
const SHOULDER = { th0: 1.25, k: 1.025, aJ: 0.4, x1: 0.27, zF: 0.15, zB: -0.15, cB: 0.62, wrap: 0.035, roll: 0.55, off: 0.012, f1: 0.55, uS: 0.16, cols: 6, colsMin: 3, rows: 5, rowsMin: 2, far: { th0: 0.95, k: 0.995, zF: 0.13 } };
const PEN = { z0: -0.2, z1: -0.98, x: 0.05, y: 0.515 };   // the quill page: seven primary columns of 48 px, the tail from u 0.66

// ---- painting ----
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hx = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const css = (c, a = 1) => 'rgba(' + c.map((v) => Math.round(clamp(v, 0, 255))).join(',') + ',' + a + ')';
const mixc = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const scl = (a, k) => a.map((v) => v * k);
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
  c.fillStyle = Hm ? '#808080' : css(hx(0x2e1d12)); c.fillRect(0, 0, S, S);
  // the white of the head: above zW(u), lowest on the back (it runs down onto the shoulders), highest on the throat
  const top = (u) => 0.5 + 0.5 * Math.sin(2 * Math.PI * u);
  const zW = (u, j) => lerp(0.11, 0.2, Math.pow(top(u), 1.3)) + j;
  const WH0 = hx(0xcfc3a6), WH1 = hx(0xf0e6c8), BR0 = hx(0x22150c), BR1 = hx(0x6e4c30), BE0 = hx(0x1e120a), BE1 = hx(0x56382a);
  c.save(); c.beginPath(); c.rect(0, Y(BV1) - 2, S, Yd(0) - Y(BV1) + 4); c.clip();
  let row = 0;
  for (let d = -0.03; d < 1.03; row++) {
    const r = fineAt('d', clamp(d, 0, 1)), z = r.z, ku = S / r.circ;
    const sz = z > 0.2 ? 0.032 : z > 0.1 ? 0.042 : 0.056, nU = Math.max(8, Math.round(r.circ / (sz * 0.78)));
    for (let k = 0; k < nU; k++) {
      const u = (k + (row % 2) * 0.5 + (R() - 0.5) * 0.45) / nU, dj = d + (R() - 0.5) * sz * 0.35 / BL;
      const white = z + (R() - 0.5) * 0.05 > zW(u, 0), tp = top(u), sh = 0.85 + 0.3 * R();
      const c0 = white ? WH0 : mixc(BE0, BR0, tp), c1 = white ? WH1 : mixc(BE1, BR1, tp);
      const w = sz * ku * (white ? 1.0 : 1.15) * (0.9 + 0.25 * R()), h = sz * (white ? 1.9 : 1.5) * kv * (0.9 + 0.25 * R()), ang = (R() - 0.5) * 0.35;
      for (const dx of [-S, 0, S]) {
        if (Hm) quill(c, X(u) + dx, Yd(dj) - h * 0.1, w, h, ang, HGT.c0, HGT.c1, HGT.edge);
        else quill(c, X(u) + dx, Yd(dj) - h * 0.1, w, h, ang, css(scl(c0, sh)), css(scl(c1, sh)), css(scl(c0, 0.6), white ? 0.22 : 0.5));
      }
    }
    d += sz * 0.5 / BL;
  }
  for (let i = 0; i < 26; i++) {
    const u = R(), z = zW(u, 0) + 0.005 + R() * 0.03, d = fineAt('z', z).d, r = fineAt('z', z), w = 0.05 * S / r.circ * (0.9 + 0.4 * R()), h = 0.075 * kv * (0.85 + 0.4 * R()), an = (R() - 0.5) * 0.5;
    for (const dx of [-S, 0, S]) {
      if (Hm) { quill(c, X(u) + dx, Yd(d), w, h, an, HGT.c0, HGT.c1, HGT.edge); continue; }
      quill(c, X(u) + dx + 2, Yd(d) + 4, w * 1.05, h, an, 'rgba(40,28,18,0.0)', 'rgba(30,20,12,0.45)');
      quill(c, X(u) + dx, Yd(d), w, h, an, css(WH0), css(WH1), 'rgba(90,80,64,0.35)');
    }
  }
  if (!Hm) {
    // large form shading: dark belly, light back; shadow under the jaw, at the wing roots and round the tail's root
    c.globalCompositeOperation = 'multiply';
    const g = c.createLinearGradient(0, 0, S, 0);
    [[0, 200], [0.25, 255], [0.5, 200], [0.75, 112], [1, 200]].forEach(([k, v]) => g.addColorStop(k, css([v, v, v])));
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
    // accents: a dark socket round the eye, the yellow gape and the cere
    const de = fineAt('z', EYE_Z).d;
    for (const u of [EYE_A / (2 * Math.PI), 0.5 - EYE_A / (2 * Math.PI)]) {
      for (const dx of [-S, 0, S]) { c.save(); c.translate(X(u) + dx, Yd(de)); c.scale(0.045 * S, 0.032 * kv); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(18,12,8,1)'); q.addColorStop(0.6, 'rgba(30,22,16,0.85)'); q.addColorStop(1, 'rgba(60,50,40,0)'); c.fillStyle = q; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
    }
    const dG = fineAt('z', 0.31).d, dC = fineAt('z', 0.375).d;
    c.strokeStyle = css(hx(0xd8a024)); c.lineWidth = 0.012 * kv;
    for (const u of [0.985, 0.515]) { c.beginPath(); c.moveTo(X(u), Yd(dG)); c.quadraticCurveTo(X(u + (u > 0.9 ? 0.01 : -0.01)), Yd((dG + dC) / 2), X(u), Yd(1)); c.stroke(); }
    const cg = c.createLinearGradient(0, Yd(dC), 0, Yd(1)); cg.addColorStop(0, css(hx(0xc89020), 0)); cg.addColorStop(0.35, css(hx(0xd8a428))); cg.addColorStop(1, css(hx(0xe6b838)));
    c.fillStyle = cg; c.fillRect(0, Y(BV1) - 2, S, Yd(dC) - Y(BV1) + 2);
    for (const u of [0.17, 0.33]) { c.fillStyle = 'rgba(40,24,10,0.9)'; c.beginPath(); c.ellipse(X(u), Yd(0.985), 0.012 * S, 0.006 * kv, 0, 0, 7); c.fill(); }
  }
  c.restore();
  const rect = (r) => [X(r[0]), Y(r[3]), X(r[2]) - X(r[0]), Y(r[1]) - Y(r[3])];
  // the legs: feathered trousers ending in a ragged fringe at the ankle, then the bare yellow tarsus with its scutes
  { const [x, y, w, h] = rect(RG.leg), fA = LEGF;
    c.fillStyle = Hm ? '#808080' : css(hx(0xe2b83a)); c.fillRect(x, y, w, h);
    if (!Hm) { c.strokeStyle = 'rgba(150,100,20,0.8)'; c.lineWidth = 1.5; for (let yy = y + h * fA + 4; yy < y + h; yy += 5) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy + 1.5); c.stroke(); } }
    c.fillStyle = Hm ? '#808080' : css(hx(0x3a2616)); c.fillRect(x, y, w, h * fA * 0.8);
    for (let yy = y - 4; yy < y + h * fA; yy += 7) for (let xx = x - 6; xx < x + w + 6; xx += 12) {
      const k = R(), u0 = Hm ? null : mixc(hx(0x2a1a10), hx(0x3a2616), k), u1 = Hm ? null : mixc(hx(0x7a5838), hx(0x9a7a52), k);
      Hm ? quill(c, xx + R() * 6, yy, 14, 16 + 6 * R(), (R() - 0.5) * 0.3, HGT.c0, HGT.c1, HGT.edge) : quill(c, xx + R() * 6, yy, 14, 16 + 6 * R(), (R() - 0.5) * 0.3, css(u0), css(u1), 'rgba(20,12,6,0.5)');
    }
  }
  // the toes, yellow with scutes, into black talons with a shine
  { const [x, y, w, h] = rect(RG.toe), fC = TOEF;
    c.fillStyle = Hm ? '#909090' : css(hx(0xe6bc40)); c.fillRect(x, y, w, h * fC);
    if (!Hm) { c.strokeStyle = 'rgba(150,100,20,0.8)'; c.lineWidth = 1.5; for (let yy = y + 3; yy < y + h * fC; yy += 4.5) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke(); } }
    const g = c.createLinearGradient(x, 0, x + w, 0);
    if (Hm) { g.addColorStop(0, '#606060'); g.addColorStop(1, '#606060'); } else [[0, '#0e0c0a'], [0.22, '#5a5650'], [0.3, '#1a1714'], [0.75, '#0a0908'], [1, '#0e0c0a']].forEach(([k, col]) => g.addColorStop(k, col));
    c.fillStyle = g; c.fillRect(x, y + h * fC, w, h * (1 - fC));
  }
  // the beak: horn-yellow, paler at the hook, a dark line along the cutting edge
  { const [x, y, w, h] = rect(RG.beak);
    const g = c.createLinearGradient(0, y, 0, y + h);
    if (Hm) { g.addColorStop(0, '#9a9a9a'); g.addColorStop(1, '#b0b0b0'); } else [[0, '#d49a20'], [0.5, '#e8b830'], [0.85, '#f2d470'], [1, '#e8d8a0']].forEach(([k, col]) => g.addColorStop(k, col));
    c.fillStyle = g; c.fillRect(x, y, w, h);
    if (!Hm) { c.globalCompositeOperation = 'multiply'; const s = c.createLinearGradient(x, 0, x + w, 0); [[0, '#e0e0e0'], [0.25, '#ffffff'], [0.55, '#c8c8c8'], [0.62, '#5a4a30'], [0.66, '#b0b0b0'], [0.75, '#a0a0a0'], [0.84, '#b0b0b0'], [0.88, '#5a4a30'], [0.95, '#c8c8c8'], [1, '#e0e0e0']].forEach(([k, col]) => s.addColorStop(k, col)); c.fillStyle = s; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; }
  }
  // the brows: white feathers, shadowed underneath
  { const [x, y, w, h] = rect(RG.brow);
    c.fillStyle = Hm ? '#909090' : css(WH1); c.fillRect(x, y, w, h);
    for (let yy = y - 4; yy < y + h; yy += 6) for (let xx = x; xx < x + w; xx += 9) Hm ? quill(c, xx, yy, 10, 12, 0, HGT.c0, HGT.c1, HGT.edge) : quill(c, xx + R() * 4, yy, 10, 12, 0, css(WH0), css(WH1), 'rgba(80,70,60,0.4)');
    if (!Hm) { c.globalCompositeOperation = 'multiply'; const s = c.createLinearGradient(x, 0, x + w, 0); [[0, '#e8e8e8'], [0.25, '#ffffff'], [0.5, '#d0d0d0'], [0.75, '#707070'], [1, '#e8e8e8']].forEach(([k, col]) => s.addColorStop(k, col)); c.fillStyle = s; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; }
  }
}

// the wing pages: u along the span (s), v across the chord (the leading edge at the top, v(c) = 0.98 - 0.96 c).
// Rows from the trailing edge forward, each row's tips over the roots of the one behind
function paintWing(c, S, side, mode, dye) {
  const Tm = mode === 'team', Hm = mode === 'height' || Tm, R = rnd(side === 'top' ? 21 : 37), top = side === 'top';
  const X = (s) => s * S, Yc = (cc) => (0.02 + 0.96 * cc) * S, kx = S / (WX1 - WX0);
  const ang = (s) => -0.55 * s * s + 0.08 * (1 - s);
  c.clearRect(0, 0, S, S);
  c.fillStyle = Tm ? '#000' : Hm ? '#808080' : css(hx(top ? 0x2c1e14 : 0x3a2c22)); c.fillRect(0, 0, S, Yc(0.86));
  const row = (ca, cb, wW, s0, s1, cols, o = {}) => {
    const step = wW * (o.dense || 0.72) / (WX1 - WX0);
    for (let s = s0 + R() * step * 0.5; s < s1; s += step * (0.85 + 0.3 * R())) {
      if (o.gap && R() < o.gap) continue;
      const a = ca + (R() - 0.5) * (o.ja || 0.02), b = cb - (o.tipJ ? R() * o.tipJ : (R() - 0.5) * 0.02);
      const w = wW * kx * (0.95 + 0.2 * R()), h = (b - a) * 0.96 * S, an = ang(s) + (R() - 0.5) * 0.08, k = R();
      if (Tm) { const q = dye && o.dyed ? '#fff' : '#000'; quill(c, X(s), Yc(a), w, h, an, q, q, null); continue; }
      if (Hm) { quill(c, X(s), Yc(a), w, h, an, HGT.c0, HGT.c1, HGT.edge); continue; }
      // (dyed: the feathers painted pale and neutral, so the owner's colour laid over them keeps their light and dark)
      if (dye && o.dyed) { quill(c, X(s), Yc(a), w, h, an, css(mixc(hx(0xc0bab2), hx(0xcac4bc), k)), css(mixc(hx(0xf8f4ee), hx(0xfffcf8), k)), 'rgba(110,100,90,0.5)'); continue; }
      const [c0, c1, e] = cols(s, k);
      quill(c, X(s), Yc(a), w, h, an, null, null, e, typeof c0 === 'string' ? [[0, c0], [1, c1]] : c0);
    }
  };
  if (top) {
    // the secondaries (and the inner primaries on the hand), dark, their tips the ragged trailing edge
    row(0.5, 1.0, 0.046, -0.02, 1.02, (s, k) => [[[0, css(mixc(hx(0x4a3626), hx(0x3e2c1e), k))], [0.55, css(hx(0x34261a))], [0.86, css(hx(0x2a1e15))], [1, css(hx(0x1a130d))]], null, 'rgba(8,5,3,0.55)'], { tipJ: 0.04, gap: 0.05 });
    // greater coverts: brown with a pale fringe at the tip
    row(0.34, 0.62, 0.052, -0.02, 1.02, (s, k) => [[[0, css(hx(0x2e2016))], [0.75, css(mixc(hx(0x5e4430), hx(0x6e5038), k))], [1, css(hx(0x9a7a52))]], null, 'rgba(10,6,3,0.5)']);
    // median coverts
    row(0.22, 0.44, 0.044, -0.02, 0.97, (s, k) => [css(hx(0x33241a)), css(mixc(mixc(hx(0x86643e), hx(0x9a7448), k), hx(0x4e3828), sm(0.4, 0.85, s))), 'rgba(12,8,4,0.45)'], { dyed: true });
    // lesser coverts: the eagle's tawny bar, small scales in several rows
    for (let ca = 0.2; ca >= 0.04; ca -= 0.05) row(ca, ca + 0.1, 0.032, -0.02, 0.92, (s, k) => [css(hx(0x4a3420)), css(mixc(mixc(hx(0xa88050), hx(0xc09a62), k), hx(0x5a4030), sm(0.35, 0.8, s))), 'rgba(30,18,8,0.4)'], { dense: 0.75, dyed: true });
    // marginal coverts along the leading edge: small and dark
    row(-0.03, 0.07, 0.024, -0.02, 1.02, (s, k) => [css(hx(0x241810)), css(hx(0x5a4028)), 'rgba(0,0,0,0.3)'], { dense: 0.8 });
    // the scapulars over the wing's root: body feathers, big and brown
    row(-0.05, 0.55, 0.075, -0.04, 0.12, (s, k) => [css(hx(0x2a1a10)), css(mixc(hx(0x6a4a30), hx(0x7a5838), k)), 'rgba(10,6,3,0.5)'], { dense: 0.6 });
  } else {
    // from below: pale grey flight feathers with dark bars and a dark trailing band, dark chocolate coverts
    row(0.42, 1.0, 0.046, -0.02, 1.02, (s, k) => [css(mixc(hx(0x9a8e80), hx(0x8a7e72), k)), css(hx(0x7a6e62)), 'rgba(30,24,18,0.5)'], { tipJ: 0.04, gap: 0.05 });
    if (!Hm) {
      c.save(); c.globalCompositeOperation = 'source-atop';
      for (const [a, b, al] of [[0.56, 0.59, 0.35], [0.66, 0.69, 0.35], [0.76, 0.79, 0.35], [0.88, 1.0, 0.7]]) { c.fillStyle = 'rgba(28,20,14,' + al + ')'; c.fillRect(0, Yc(a), S, Yc(b) - Yc(a) + (b >= 1 ? S : 0)); }
      c.restore();
    }
    row(0.28, 0.52, 0.05, -0.02, 1.02, (s, k) => [css(hx(0x24160e)), css(mixc(hx(0x5a3e2a), hx(0x6a4a32), k)), 'rgba(8,5,3,0.5)']);
    for (let ca = 0.2; ca >= 0.04; ca -= 0.06) row(ca, ca + 0.12, 0.036, -0.02, 0.98, (s, k) => [css(hx(0x1e120a)), css(mixc(hx(0x3e2a1c), hx(0x4e3424), k)), 'rgba(0,0,0,0.35)']);
    row(-0.04, 0.5, 0.07, -0.04, 0.1, (s, k) => [css(hx(0x1e120a)), css(hx(0x4a3020)), 'rgba(0,0,0,0.4)'], { dense: 0.6 });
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
function paintQuills(c, S, mode, dye) {
  const Tm = mode === 'team', Hm = mode === 'height' || Tm, R = rnd(53);
  c.clearRect(0, 0, S, S);
  for (let k = 0; k < 7; k++) {
    const x0 = k * QW * S, w = QW * S, sx = x0 + w * 0.42, L = S * 0.985, em = k < 5 ? 0.52 : 1;
    const pth = () => { c.beginPath(); c.moveTo(x0 + w * 0.08, 0); c.lineTo(x0 + w * 0.03, L * 0.3); c.lineTo(x0 + w * 0.02, L * em * 0.95);
      c.quadraticCurveTo(x0 + w * 0.04, L * (em + 0.06), x0 + w * 0.12, L * Math.min(1, em + 0.08)); c.lineTo(x0 + w * 0.1, L * 0.88); c.quadraticCurveTo(x0 + w * 0.14, L * 1.0, sx, L * 1.0); c.quadraticCurveTo(x0 + w * 0.86, L * 1.0, x0 + w * 0.92, L * 0.86);
      c.lineTo(x0 + w * 0.96, L * 0.4); c.lineTo(x0 + w * 0.97, L * 0.05); c.lineTo(x0 + w * 0.9, 0); c.closePath(); };
    pth();
    const g = c.createLinearGradient(0, 0, 0, L);
    if (Tm) { g.addColorStop(0, '#000'); g.addColorStop(1, '#000'); } else if (Hm) { g.addColorStop(0, '#606060'); g.addColorStop(1, '#a0a0a0'); } else [[0, '#4a3a2c'], [0.3, '#3a2c20'], [0.6, '#22180f'], [1, '#100b07']].forEach(([q, col]) => g.addColorStop(q, col));
    c.fillStyle = g; c.fill();
    if (!Hm) {
      c.save(); pth(); c.clip();
      c.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = L * 0.12; y < L * 0.6; y += L * 0.09) c.fillRect(x0, y, w, L * 0.03);   // faint grey bars
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(sx, 0, w, L);                                                         // the inner vane a shade darker
      c.restore();
      c.strokeStyle = 'rgba(120,104,84,0.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sx, 0); c.quadraticCurveTo(sx - 1, L * 0.5, sx + 1, L * 0.96); c.stroke();
      pth(); c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1.5; c.stroke();
    } else { c.strokeStyle = '#d0d0d0'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, L * 0.96); c.stroke(); }
  }
  const x0 = TU0 * S, Wt = S - x0, n = 12;
  const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2));   // outer first
  for (const i of order) {
    const a = (i + 0.5) / n * 2 - 1, cx = x0 + (i + 0.5) / n * Wt, w = Wt / n * 1.45, L = S * (0.985 - 0.17 * Math.abs(a));
    const pth = () => { c.beginPath(); c.moveTo(cx - w * 0.4, 0); c.lineTo(cx - w * 0.5, L * 0.85); c.quadraticCurveTo(cx - w * 0.45, L, cx, L); c.quadraticCurveTo(cx + w * 0.45, L, cx + w * 0.5, L * 0.85); c.lineTo(cx + w * 0.4, 0); c.closePath(); };
    pth();
    const g = c.createLinearGradient(0, 0, 0, L);
    // (dye: the tail's light bands widened, painted pale, and the owner's colour laid over them)
    const BANDS = dye ? [[0, '#3a2a1e'], [0.2, '#3a2a1e'], [0.24, '#c4beb6'], [0.34, '#fcf8f2'], [0.38, '#34261a'], [0.45, '#34261a'], [0.49, '#c4beb6'], [0.6, '#fcf8f2'], [0.64, '#2c2018'], [0.72, '#22180f'], [1, '#140e09']]
      : [[0, '#3a2a1e'], [0.22, '#3a2a1e'], [0.27, '#6e5e4c'], [0.33, '#3a2a1e'], [0.42, '#6a5a48'], [0.48, '#34261a'], [0.57, '#665644'], [0.63, '#30241a'], [0.72, '#5e5040'], [0.78, '#22180f'], [1, '#140e09']];
    if (Tm) (dye ? [[0, '#000'], [0.2, '#000'], [0.235, '#fff'], [0.345, '#fff'], [0.375, '#000'], [0.45, '#000'], [0.485, '#fff'], [0.605, '#fff'], [0.635, '#000'], [1, '#000']] : [[0, '#000'], [1, '#000']]).forEach(([q, col]) => g.addColorStop(q, col));
    else if (Hm) { g.addColorStop(0, '#707070'); g.addColorStop(1, '#a8a8a8'); }
    else BANDS.forEach(([q, col]) => g.addColorStop(q, col));
    c.fillStyle = g; c.fill();
    c.strokeStyle = Tm ? '#000' : Hm ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.55)'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = Tm ? '#000' : Hm ? '#d0d0d0' : 'rgba(130,112,90,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, L * 0.95); c.stroke();
  }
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
// (the dye's half pages: see build)
const half = (c, S, x, y, w, fn) => { c.save(); c.beginPath(); c.rect(x, y, w, S / 2); c.clip(); c.clearRect(x, y, w, S / 2); c.translate(0, y); c.scale(1, 0.5); fn(); c.restore(); };
const topPage = (c, S, m) => { c.clearRect(0, 0, S, S); half(c, S, 0, 0, S, () => paintWing(c, S, 'top', m)); half(c, S, 0, S / 2, S, () => paintWing(c, S, 'top', m, true)); };
const quillPage = (c, S, m) => { paintQuills(c, S, m); const x = TU0 * S - 1; half(c, S, x, 0, S - x, () => paintQuills(c, S, m)); half(c, S, x, S / 2, S - x, () => paintQuills(c, S, m, true)); };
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

export function build(K, { lod }) {
  const M = K.M, THREE = K.THREE, Sg = (n, min) => K.seg(n, min);
  K.bone('lift');
  for (const b of SK.bones) {
    if (b.name === 'root') continue;
    const parent = b.parent === 'root' ? 'lift' : b.parent, ph = b.parent === 'root' ? [0, 0, 0] : H(b.parent);
    K.bone(b.name, { parent, pos: sub(b.head, ph) });
  }
  for (const [Sd, sd] of [['L', 1], ['R', -1]]) for (let a = 0; a < 3; a++) {
    const z = lerp(PEN.z0, PEN.z1, a / 3), zp = a ? lerp(PEN.z0, PEN.z1, (a - 1) / 3) : 0;
    K.bone('pen' + a + Sd, { parent: a ? 'pen' + (a - 1) + Sd : 'tailBase', pos: a ? [0, 0, z - zp] : sub([sd * PEN.x, PEN.y, z], H('tailBase')) });
  }
  // (the dye costs no page of its own: the wing's upper page and the tail's part of the quill page hold the plain paint
  // in their top half and the dyed paint, pale with a team mask, in their bottom half; each variant's mesh reads its
  // half, v squeezed to 0.5 .. 1 or 0 .. 0.5)
  const vHalf = (g, lo) => { const g2 = g.clone(), uv = g2.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (lo ? 0 : 0.5) + 0.5 * uv.getY(i)); return g2; };
  const pg = (name, fn, alpha, team) => K.layer('roc.' + name + '.' + REV, Object.assign({ albedo: (c, S) => fn(c, S, 'albedo'), height: (c, S) => fn(c, S, 'height') }, alpha ? { alpha: true } : {}, team ? { team: (c, S) => fn(c, S, 'team') } : {}));
  const lBody = pg('body', paintBody), lTop = pg('wingTop', topPage, true, true);
  const mTop = M.custom({ name: 'roc.wingTop', color: 0xffffff, layer: lTop, alpha: 'cutout', side: lod >= 2 ? 'double' : 'front', rough: 0.95, bump: 0.7, grime: 0, ao: 0.7 });
  const lUnder = pg('wingUnder', (c, S, m) => paintWing(c, S, 'under', m), true), lQuill = pg('quill', quillPage, true, true);
  const mBody = M.custom({ name: 'roc.body', color: 0xffffff, layer: lBody, rough: 0.95, bump: 0.7, grime: 0, ao: 0.8 });
  const mUnder = M.custom({ name: 'roc.wingUnder', color: 0xffffff, layer: lUnder, alpha: 'cutout', side: 'front', rough: 0.95, bump: 0.5, grime: 0, ao: 0.7 });
  const mQuill = M.custom({ name: 'roc.quill', color: 0xffffff, layer: lQuill, alpha: 'cutout', side: 'double', rough: 0.9, bump: 0.4, grime: 0, ao: 0.7 });
  // the beak and talons: the same page, without baked occlusion (the mandibles shade each other into mud)
  const mHorn = M.custom({ name: 'roc.horn', color: 0xffffff, layer: lBody, rough: 0.45, bump: 0.3, grime: 0, ao: 0 });
  // team colour (L6), a quarter to a third of the bird from above: the covert bar and the tail's bands dyed (pages
  // painted pale there, with a team mask), and a hunting harness: a saddle cloth over the back, a breast cloth, a girth
  // with a brass ring, two pennants trailing over the tail
  const mTopD = M.custom({ name: 'roc.wingTopDye', color: 0xffffff, layer: lTop, team: 1, alpha: 'cutout', side: lod >= 2 ? 'double' : 'front', rough: 0.95, bump: 0.7, grime: 0, ao: 0.7 });
  const mQuillD = M.custom({ name: 'roc.quillDye', color: 0xffffff, layer: lQuill, team: 1, alpha: 'cutout', side: 'double', rough: 0.9, bump: 0.4, grime: 0, ao: 0.7 });
  const mCloth = M.custom({ name: 'roc.cloth', color: 0xffffff, team: 1, rough: 0.9, layer: 'rough', bump: 0.5, sheen: 0.3, side: 'double', grime: 0.3 }), mStrap = M.custom({ name: 'roc.strap', color: 0x3a2416, rough: 0.7, layer: 'rough', bump: 0.6 }), mBrass = M.brass();
  const mEye = M.custom({ name: 'roc.eye', color: 0xd89a1c, rough: 0.12, grime: 0, ao: 0 });
  const mPupil = M.custom({ name: 'roc.pupil', color: 0x080606, rough: 0.1, grime: 0, ao: 0 });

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

  // ---- the head's accents: a heavy hooked beak (its hook shows from above and in profile), brows, eyes ----
  const hS = Sg(8, 3);
  const beakP = [[[0, 0.523, 0.378], 0.043, 0.052], [[0, 0.524, 0.425], 0.037, 0.047], [[0, 0.517, 0.470], 0.029, 0.038], [[0, 0.498, 0.505], 0.019, 0.025], [[0, 0.472, 0.518], 0.011, 0.014], [[0, 0.448, 0.508], 0.004, 0.005]];
  K.mesh(loftUV(K, beakP.map(([p, rx, ry]) => ({ p, rx, ry, flat: 0.45 })), { seg: hS, caps: true }, RG.beak), mHorn, { bone: 'head', space: 'model', label: 'beak' });
  const jawP = [[[0, 0.487, 0.365], 0.034, 0.02], [[0, 0.483, 0.420], 0.027, 0.016], [[0, 0.480, 0.465], 0.016, 0.01], [[0, 0.480, 0.485], 0.006, 0.004]];
  K.mesh(loftUV(K, jawP.map(([p, rx, ry]) => ({ p, rx, ry })), { seg: hS, caps: true }, RG.beak), mHorn, { bone: 'jaw', space: 'model', label: 'beak' });
  const fe = fineAt('z', EYE_Z), eyeAt = (s) => [s * fe.rx * Math.cos(EYE_A) * 0.93, fe.y + fe.ry * Math.sin(EYE_A) * 0.93, EYE_Z];
  for (const s of [1, -1]) {
    if (lod < 2) {
      const brow = [[[s * 0.07, 0.585, 0.225], 0.016, 0.009], [[s * 0.094, 0.588, 0.27], 0.03, 0.012], [[s * 0.092, 0.578, 0.315], 0.026, 0.011], [[s * 0.066, 0.562, 0.35], 0.012, 0.006]];
      K.mesh(loftUV(K, brow.map(([p, rx, ry]) => ({ p, rx, ry })), { seg: Sg(6, 4), caps: true }, RG.brow), mBody, { bone: 'head', space: 'model', label: 'brow' });
    }
    const e = eyeAt(s), r = 0.021;
    if (lod < 2) K.mesh(K.ball(r, Sg(8, 5), Sg(6, 4)), mEye, { bone: 'head', space: 'model', pos: e, label: 'eye' });
    if (lod < 2) K.mesh(K.ball(r * 0.5, 6, 5), mPupil, { bone: 'head', space: 'model', pos: add(e, [s * r * 0.62, r * 0.18, r * 0.42]), label: 'eye' });
  }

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
      const { g } = grid(K, cols, rowsW, (a, b) => { const c = Math.pow(b, 1.5); return { p: surf(a, c, sd, under), uv: [a, 0.98 - 0.96 * c] }; }, under ? -1 : 1);
      if (under) K.skin(g, mUnder, (i, x) => wWt(x, Sd), { label: 'wing' });
      else { K.skin(vHalf(g, false), mTop, (i, x) => wWt(x, Sd), { label: 'wing', unless: 'dye' }); K.skin(vHalf(g, true), mTopD, (i, x) => wWt(x, Sd), { label: 'wing', variant: 'dye' }); }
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
      K.mesh(g, mQuill, { bone: 'prim' + k + Sd, space: 'model', label: 'fingers' });
    });
    // the shoulder: the scapulars and the marginal coverts as one feathered cape over the join. Its inner edge lies on
    // the back under the saddle cloth, its outer edge on the wing's upper skin out to SHO.x1, and its front row rolls
    // over the leading edge down onto the breast, so the wing's root has no free edge. Each point blends from the
    // body to the wing's own weights over the back (f), so from the join out it moves with the wing's skin under it:
    // when the arm rises the part on the back lifts a little with it, a feathered slope from under the cloth into the
    // wing, and folded in the stoop the cape lies on the folded wing instead of crossing the cloth (a real bird's
    // scapulars and coverts cover the join the same way, and the muscle under them rounds the shoulder from the front)
    {
      // (at the far level the cloth and the body are coarse, so the cape starts lower on the back and lies closer to
      // it, or its corners show through the cloth's front edge)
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
        return { p, uv: [u0, 0.98 - 0.96 * clamp(lerp(-0.02, SHO.cB, b), 0, 1)] };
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
      K.skin(vHalf(g, false), mTop, cw, { label: 'shoulder', unless: 'dye' }); K.skin(vHalf(g, true), mTopD, cw, { label: 'shoulder', variant: 'dye' });
    }
  }

  // ---- the tail: one fan, skinned across the outer feathers' bones, its wedge and ragged tips cut out ----
  {
    const tc = Sg(8, 3), tr = Sg(3, 1), t0 = H('tail');
    const { g } = grid(K, tc, tr, (a, b) => { const x = (a * 2 - 1); return { p: [x * lerp(0.055, 0.2, b), t0[1] + 0.012 * (1 - x * x) - 0.004 * b, -0.22 - 0.47 * b], uv: [TU0 + a * (1 - TU0), 1 - b * 0.99] }; }, 1);
    const tw = (i, x) => { const k = clamp(Math.abs(x) / 0.2, 0, 1); return x > 0 ? { tail: 1 - k, tailFL: k } : { tail: 1 - k, tailFR: k }; };
    K.skin(vHalf(g, false), mQuill, tw, { label: 'tail', unless: 'dye' }); K.skin(vHalf(g, true), mQuillD, tw, { label: 'tail', variant: 'dye' });
  }

  // ---- the legs: feathered trousers into bare yellow tarsi, big toes and talons ----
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
  // ---- the hunting harness: a saddle cloth over the back between the wings, a broad cloth on the
  // breast, a leather girth with a brass ring, two long pennants trailing over the tail ----
  {
    const shell = (z, th, k) => { const r = fineAt('z', clamp(z, -0.3, 0.6)); return [Math.cos(th) * r.rx * k, r.y + Math.sin(th) * r.ry * k, z]; };
    const cols = Sg(16, 8), rws = Sg(6, 3);
    // (z0f: the rear edge per column, so the saddle cloth's hem is scalloped and the breast cloth's comes to a point)
    const cloth = (t0, t1, z0f, z1, k, label) => { const { g } = grid(K, cols, rws, (a, b) => ({ p: shell(lerp(z0f(a), z1, b), lerp(t0, t1, a), k), uv: [a, b] }), 1); g.computeVertexNormals(); K.skin(g, mCloth, (i, x, y, z) => along(z), { label }); };
    // (the saddle cloth, scalloped; at the far level a little further off the back, as its coarse faces cut inside
    // the curve and the raised wing's root showed through at the shoulder)
    cloth(0.3, Math.PI - 0.3, (a) => -0.21 - 0.045 * Math.abs(Math.sin(a * Math.PI * 4)), 0.15, lod >= 2 ? 1.11 : 1.08, 'harness');
    if (lod < 2) {   // (seen from below, close and in the strike; dropped at the far level)
      cloth(-Math.PI + 0.3, -0.3, (a) => -0.24 + 0.14 * Math.abs(a * 2 - 1), 0.24, 1.12, 'harness');                // the breast cloth: an apron down the belly to a point between the legs
      const zg = 0.16, gr = [];
      for (const dz of [-0.014, 0.014]) { const r = fineAt('z', zg + dz); gr.push({ p: [0, r.y, zg + dz], rx: r.rx * 1.12, ry: r.ry * 1.12 }); }
      K.skin(K.loft(gr, { seg: Sg(16, 8), caps: false }), mStrap, (i, x, y, z) => along(z), { label: 'harness' });
      const rg = fineAt('z', zg);
      K.mesh(K.torus(0.024, 0.007, 6, 10), mBrass, { bone: 'chest', space: 'model', pos: [0, rg.y + rg.ry * 1.13, zg], rot: [Math.PI / 2, 0, 0], label: 'harness' });
    }
    // the pennants: long, wide streamers from the cloth's rear corners trailing well past the tail, each on a chain of
    // three bones of its own (PEN) that pose() ripples, so they flutter
    const nP = Sg(9, 3);
    for (const [Sd, sd] of [['L', 1], ['R', -1]]) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= nP; i++) {
        const t = i / nP, z = lerp(PEN.z0, PEN.z1, t), x = sd * (PEN.x - 0.01 * t), y = PEN.y - 0.06 * t * t, w = 0.1 * (1 - 0.6 * t);
        pos.push(x - w / 2, y, z, x + w / 2, y, z); uv.push(0, 1 - t, 1, 1 - t);
        if (i) { const q = (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      K.skin(g, mCloth, (i, x, y, z) => { const f = clamp((PEN.z0 - z) / (PEN.z0 - PEN.z1), 0, 1) * 3, a = Math.min(2, Math.floor(f)), k = sm(0.6, 1, f - a); const o = { ['pen' + a + Sd]: 1 - (a < 2 ? k : 0) }; if (a < 2 && k > 0) o['pen' + (a + 1) + Sd] = k; return o; }, { label: 'harness' });
    }
  }
  return { data: {} };
}

export function pose(P, clip, phase, o) {
  const out = W.pose(CLIP[clip] || 'idle', phase, 'roc', { seed: 0, alt: FLY });
  for (const n in out) {
    const B = P.B[n === 'root' ? 'lift' : n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    B.position.set(p0.x + t[0], p0.y + t[1] - (n === 'root' ? FLY : 0), p0.z + t[2]);
  }
  // the pennants flutter: a travelling wave down each chain, side to side and a little up and down, a whole number of
  // waves in the clip so loops close; faster in the stoop's rush
  const dur = meta.clips[clip] ? meta.clips[clip].dur : 1, hz = clip === 'stoop' || clip === 'attack' ? 3.2 : 2.2, cyc = Math.max(1, Math.round(dur * hz)), w = phase * cyc * Math.PI * 2;
  for (const [Sd, sd] of [['L', 1], ['R', -1]]) for (let a = 0; a < 3; a++) {
    const B = P.B['pen' + a + Sd]; if (!B) continue;
    const yaw = (0.1 + 0.06 * a) * Math.sin(w - a * 1.1 + (sd > 0 ? 0 : 1.7)), pit = (0.04 + 0.03 * a) * Math.sin(w * 2 - a * 1.3 + sd);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pit / 2), sp = Math.sin(pit / 2);
    B.quaternion.set(sp * cy, cp * sy, -sp * sy, cp * cy);
  }
}
// the painters, for the dev tools (a picture of the atlas)
export const PAGES = { body: (c, S, m) => paintBody(c, S, m), wingTop: topPage, wingTopTeam: (c, S) => topPage(c, S, 'team'), wingUnder: (c, S, m) => paintWing(c, S, 'under', m), quill: quillPage, quillTeam: (c, S) => quillPage(c, S, 'team') };
