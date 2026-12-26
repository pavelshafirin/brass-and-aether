// The Verdant Court's painted textures: every card, coat, weave and bark the parts library uses, painted once on a
// canvas and shared (the kit's `leaf` texture is the model). Colour textures are painted near-neutral where a part's
// hue comes from vertex colours or a dye, and in their real colours where the thing has one colour everywhere
// (feathers, straw). Alpha cards keep their colour in the see-through pixels so filtered edges show no dark fringe.
//
// Orientation: a CanvasTexture is flipped, so the canvas top is v = 1. Growth runs up the canvas: a hair's or a
// feather's root is at the bottom (v = 0) and its tip at the top (v = 1); a loft's v runs along its path, so fur
// painted this way lies from the head toward the tail.
import { clamp, lerp, smooth, fract, rng, hash, TAU } from './court_base.js';

const cache = {};
// (models bake in Web Workers, where there is no document: an OffscreenCanvas paints the same there)
function canvas(w, h = w) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function finish(c) { return c; }
// periodic value noise and fbm on a canvas grid
function vnoise(seed, period) {
  const R = rng(seed), g = new Float32Array(period * period).map(() => R());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const a = (i, j) => g[(((j % period) + period) % period) * period + (((i % period) + period) % period)];
    return lerp(lerp(a(xi, yi), a(xi + 1, yi), fx), lerp(a(xi, yi + 1), a(xi + 1, yi + 1), fx), fy);
  };
}
function fbm(n, x, y, oct = 4) { let v = 0, a = 0.5, s = 0; for (let i = 0; i < oct; i++) { v += a * n(x, y); s += a; x *= 2; y *= 2; a *= 0.5; } return v / s; }
// cellular noise (distance to nearest and second nearest feature point), periodic in a cols x rows grid
function cellular(seed, cols, rows) {
  const R = rng(seed), pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push([i + R(), j + R(), R()]);
  return (u, v) => {   // u in 0..cols, v in 0..rows
    let d1 = 9, d2 = 9, id = 0;
    const ci = Math.floor(u), cj = Math.floor(v);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, p = pts[(((j % rows) + rows) % rows) * cols + (((i % cols) + cols) % cols)];
      const x = p[0] + (i - (((i % cols) + cols) % cols)), y = p[1] + (j - (((j % rows) + rows) % rows));
      const d = Math.hypot(u - x, v - y);
      if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
    }
    return [d1, d2, id];
  };
}
function pix(ctx, W, H, fn) {
  const im = ctx.createImageData(W, H), d = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = fn(x / W, 1 - y / H, x, y), i = (y * W + x) * 4;
    if (typeof v === 'number') { d[i] = d[i + 1] = d[i + 2] = clamp(v) * 255; d[i + 3] = 255; }
    else { d[i] = clamp(v[0]) * 255; d[i + 1] = clamp(v[1]) * 255; d[i + 2] = clamp(v[2]) * 255; d[i + 3] = v.length > 3 ? clamp(v[3]) * 255 : 255; }
  }
  ctx.putImageData(im, 0, 0);
}
// the see-through pixels take the average colour of the opaque ones, so mipmaps and filtering do not fringe
function bleed(ctx, W, H) {
  const im = ctx.getImageData(0, 0, W, H), d = im.data; let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  if (n) { r /= n; g /= n; b /= n; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 0; }
  ctx.putImageData(im, 0, 0);
}
const rgb = (r, g, b, a = 1) => `rgba(${clamp(r) * 255 | 0},${clamp(g) * 255 | 0},${clamp(b) * 255 | 0},${a})`;
const grey = (v, a = 1) => rgb(v, v, v, a);

// ---------------------------------------------------------------- fur
// Hairs drawn one by one along +v: an agouti hair is pale at the root, banded light in the middle and dark at the tip,
// and the gaps between show the darker underfur. Colour (near-neutral luminance; the coat's hue is the vertex colour)
// and a bump with ridges along the hairs. dense: hairs per texture
function furPaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(bump ? 301 : 301);
  x.fillStyle = bump ? '#202020' : grey(0.5); x.fillRect(0, 0, S, S);
  x.lineCap = 'round';
  const N = 11000;
  for (let i = 0; i < N; i++) {
    const px = R() * S, py = R() * S, len = 16 + R() * 30, ang = (R() - 0.5) * 0.35, w = 0.9 + R() * 1.3, tone = 0.8 + R() * 0.4;
    const ex = px + Math.sin(ang) * len, ey = py - Math.cos(ang) * len, mx = (px + ex) / 2 + (R() - 0.5) * 4, my = (py + ey) / 2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (px + ox < -50 || px + ox > S + 50 || py + oy < -50 || py + oy > S + 50) continue;
      const g = x.createLinearGradient(px + ox, py + oy, ex + ox, ey + oy);
      if (bump) { g.addColorStop(0, grey(0.35)); g.addColorStop(0.5, grey(0.95 * tone)); g.addColorStop(1, grey(0.55)); }
      else { g.addColorStop(0, grey(0.7 * tone)); g.addColorStop(0.45, grey(0.78 * tone)); g.addColorStop(0.68, grey(1.0 * tone)); g.addColorStop(0.88, grey(0.55 * tone)); g.addColorStop(1, grey(0.35 * tone)); }
      x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(mx + ox, my + oy, ex + ox, ey + oy); x.stroke();
    }
  }
  return finish(c, { color: !bump });
}
// Locks for the shell cards: four cells side by side (u 0..0.25 is the first), each holding three to five locks. A
// lock is a bundle of fine hairs from a wide root that gather toward a soft tip; the hairs end at different heights so
// the lock frays out instead of coming to a point. Pale underfur at the root, the coat's tone along, darker tips.
function tuftPaint() {
  // a clump of long guard hair per cell: about a hundred fine hairs from roots spread across the cell's foot, drawn
  // together loosely toward a ragged tip; hairs at the sides are shorter, so the clump has no hard outline, and each
  // hair tapers to nothing. Near white: the coat's colour comes from the vertex colours (underfur at the root, the
  // guard hair's tone at the tip).
  const W = 512, H = 256, c = canvas(W, H), x = c.getContext('2d'), R = rng(311);
  x.clearRect(0, 0, W, H); x.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const x0 = k * 128, cx = x0 + 64 + (R() - 0.5) * 12, tipX = cx + (R() - 0.5) * 24;
    for (let i = 0; i < 110; i++) {
      const off = (R() - 0.5) * 2, rx = cx + off * 52, side = Math.abs(off);
      const reach = (0.45 + R() * 0.55) * (1 - side * side * 0.55);
      const ex = lerp(rx, tipX + off * 14, reach * 0.8) + (R() - 0.5) * 8, ey = lerp(H, 6, reach), mx = lerp(rx, ex, 0.5) + (R() - 0.5) * 10, my = lerp(H, ey, 0.5);
      const t = 0.85 + R() * 0.3, w = 0.8 + R() * 1.0;
      let px = rx, py = H + 2;
      for (let j = 1; j <= 4; j++) {
        const u = j / 4, qx = (1 - u) * (1 - u) * rx + 2 * u * (1 - u) * mx + u * u * ex, qy = (1 - u) * (1 - u) * (H + 2) + 2 * u * (1 - u) * my + u * u * ey;
        // (the hair's alpha falls along it to below the rig's cut (0.42) at the tip: with alpha to coverage the end
        // fades over a pixel or two instead of stopping square)
        x.globalAlpha = 1 - u * u * 0.7; x.strokeStyle = grey(t * (1 - u * 0.12)); x.lineWidth = w * (1.15 - u * 0.75);
        x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy;
      }
    }
  }
  x.globalAlpha = 1;
  bleed(x, W, H);
  return finish(c, { color: true, clamp: true });
}
// Shell fur: four density layers for the stacked shells of a coat (shell k of n uses layer floor(4 k / n)). Strands
// are short dabs stretched along v (the flow); each has a length, and a layer shows only the strands that reach its
// height, thinner the higher it is, so the coat thins to separate tips at its surface. Layer 0 is a dense undercoat.
function shellPaint(k) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(401), t = k / 4;
  x.clearRect(0, 0, S, S); x.lineCap = 'round';
  const N = 14000;
  for (let i = 0; i < N; i++) {
    const px = R() * S, py = R() * S, len = R(), tone = 0.8 + R() * 0.35, ln = 7 + R() * 9, ang = (R() - 0.5) * 0.5;
    if (len < t * 0.95 + (k ? 0.08 : -1)) continue;
    const w = (1.6 + R() * 1.4) * (1 - t * 0.55);
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const ax = px + ox, ay = py + oy; if (ax < -30 || ax > S + 30 || ay < -30 || ay > S + 30) continue;
      // three lengths of the strand, thinner and fainter toward the tip, so its end fades (soft under alpha to
      // coverage) instead of a square dab
      x.strokeStyle = grey(tone);
      for (let j = 0; j < 3; j++) { x.globalAlpha = [1, 0.72, 0.38][j]; x.lineWidth = w * [1, 0.8, 0.55][j]; x.beginPath(); x.moveTo(ax + Math.sin(ang) * ln * j / 3, ay - Math.cos(ang) * ln * j / 3); x.lineTo(ax + Math.sin(ang) * ln * (j + 1) / 3, ay - Math.cos(ang) * ln * (j + 1) / 3); x.stroke(); }
    }
  }
  x.globalAlpha = 1;
  bleed(x, S, S);
  return finish(c, { color: true });
}

// ---------------------------------------------------------------- feathers
// One atlas of real feathers, 8 columns x 2 rows of 128 x 512 cells: row 0 eagle, row 1 owl; columns: 0 primary
// (fingered: the inner vane notched, an emarginated tip), 1 outer primary (narrow), 2 secondary, 3 tertial,
// 4 greater covert, 5 lesser covert, 6 tail, 7 body contour. FEATHER_UV gives each cell's [u0, v0, u1, v1].
export const FEATHER = { primary: 0, outer: 1, secondary: 2, tertial: 3, covert: 4, lesser: 5, tail: 6, body: 7 };
export function featherUV(type, owl) { const c = FEATHER[type] ?? 0, r = owl ? 1 : 0; return [c / 8, (1 - r) / 2, (c + 1) / 8, (2 - r) / 2]; }
// the feather atlas in grey (a tint or the owner's colour gives it any colour; levelled bright as a layer) and its
// coverage, white where there is feather (the grey layer's team mask: a dyed feather is dyed all over)
function featherGreyPaint(mask) {
  const src = canvasOf('feather'), c = canvas(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); const im = x.getImageData(0, 0, src.width, src.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const g = mask ? 255 : d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722; d[i] = d[i + 1] = d[i + 2] = g; }
  x.putImageData(im, 0, 0); return c;
}
function featherPaint() {
  const W = 1024, H = 1024, c = canvas(W, H), x = c.getContext('2d'), R = rng(401);
  x.clearRect(0, 0, W, H);
  // shapes per column: length (of the cell), outer vane width, inner vane width, notch (emargination), tip roundness
  const SH = [
    { len: 0.96, wo: 0.20, wi: 0.42, notch: 0.42, round: 1.8 },
    { len: 0.98, wo: 0.13, wi: 0.34, notch: 0.50, round: 2.2 },
    { len: 0.78, wo: 0.30, wi: 0.47, notch: 0, round: 0.7 },
    { len: 0.66, wo: 0.38, wi: 0.47, notch: 0, round: 1.0 },
    { len: 0.52, wo: 0.42, wi: 0.47, notch: 0, round: 1.6 },
    { len: 0.34, wo: 0.47, wi: 0.47, notch: 0, round: 1.6 },
    { len: 0.92, wo: 0.40, wi: 0.47, notch: 0, round: 0.85 },
    { len: 0.30, wo: 0.47, wi: 0.47, notch: 0, round: 1.0 },
  ];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 8; col++) {
    const owl = row === 1, s = SH[col], cx = col * 128 + 64, y0 = row * 512 + 506, L = 500 * s.len, cw = 60;
    // vane half width at t (0 base .. 1 tip), outer (sd -1) or inner (sd 1)
    const vw = (t, sd) => {
      const w = (sd < 0 ? s.wo : s.wi) * cw * 2 * (owl ? 1.06 : 1);
      // the vane swells from the quill, keeps its width, and ends in a rounded cap about as long as the feather is wide
      let k = Math.pow(Math.sin(Math.min(1, t * 2.4 + 0.04) * Math.PI / 2), 0.7);
      const capL = Math.min(0.6, (s.wo + s.wi) * cw * 2 / L * s.round);
      if (t > 1 - capL) { const u = (t - (1 - capL)) / capL; k *= Math.sqrt(Math.max(0, 1 - u * u)); }
      // emarginated primaries: the vanes narrow past the notch, so the tips stand apart as fingers
      if (s.notch && sd > 0 && t > s.notch) k *= lerp(1, 0.5, smooth((t - s.notch) / 0.08));
      if (s.notch && sd < 0 && t > s.notch + 0.08) k *= lerp(1, 0.75, smooth((t - s.notch - 0.08) / 0.08));
      return Math.min(62, w * k);
    };
    const calamus = col === 7 ? 0.0 : 0.07;
    // colours: eagle dark umber with pale buff bases and a grey bloom on the inner vane; owl tawny with dark bars
    const base = owl ? [0.72, 0.56, 0.36] : [0.25, 0.18, 0.12], pale = owl ? [0.93, 0.86, 0.72] : [0.80, 0.70, 0.55], dark = owl ? [0.30, 0.20, 0.12] : [0.13, 0.09, 0.06];
    const colAt = (t, sd, a) => {
      let cc = base.slice();
      const baseMix = smooth((0.3 - t) / 0.3) * (col === 7 ? 0.9 : 0.75);
      cc = cc.map((v, i) => lerp(v, pale[i], baseMix));
      if (owl) { const bar = Math.sin(t * L / (col === 7 ? 18 : 30) * TAU + (sd > 0 ? 0.6 : 0)); if (bar > 0.35) cc = cc.map((v, i) => lerp(v, dark[i], 0.65)); if (sd > 0 && col < 4) cc = cc.map((v, i) => lerp(v, pale[i], 0.25)); }
      else { if (sd > 0 && col < 3) cc = cc.map((v, i) => lerp(v, 0.42, 0.25)); if (col === 6) { const bar = Math.sin(t * L / 40 * TAU); if (bar > 0.6) cc = cc.map((v) => v * 0.75); } if (col === 7) cc = cc.map((v, i) => lerp(v, pale[i], 0.2 * a)); }
      return cc;
    };
    x.save();
    // vane fill: barbs drawn from the rachis outward and toward the tip, dense, each with its own tone
    for (const sd of [-1, 1]) {
      const n = Math.round(L / 1.6);
      for (let i = 0; i < n; i++) {
        const t = calamus + (1 - calamus) * i / n, yy = y0 - t * L, w = vw(t, sd);
        if (w < 1) continue;
        const ang = (owl ? 0.95 : 0.75) + t * 0.25, ex = cx + sd * w, ey = yy - w / Math.tan(ang) * 0.9;
        const cc = colAt(t, sd, 1), tn = 0.85 + R() * 0.3, split = R() < (owl ? 0.01 : 0.025);
        if (split) continue;    // a gap between barbs: real vanes split here and there
        x.strokeStyle = rgb(cc[0] * tn, cc[1] * tn, cc[2] * tn, owl ? 0.9 : 1); x.lineWidth = 1.7;
        x.beginPath(); x.moveTo(cx, yy); x.quadraticCurveTo(cx + sd * w * 0.55, yy - w * 0.25, ex, ey); x.stroke();
        if (owl || col === 7) {   // a soft fringe: the barb ends fray into fine hairs
          x.strokeStyle = rgb(cc[0] * tn, cc[1] * tn, cc[2] * tn, 0.35); x.lineWidth = 1;
          x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex + sd * (3 + R() * 4), ey - 3 - R() * 3); x.stroke();
        }
      }
    }
    // downy base: fluffy afterfeather on contour feathers and coverts
    if (col >= 4) { for (let i = 0; i < 60; i++) { const t = R() * 0.25, yy = y0 - t * L, sd = R() < 0.5 ? -1 : 1; x.strokeStyle = rgb(pale[0], pale[1], pale[2], 0.5); x.lineWidth = 1; x.beginPath(); x.moveTo(cx, yy); x.lineTo(cx + sd * (10 + R() * 22), yy - 4 - R() * 10); x.stroke(); } }
    // rachis and calamus: pale, thick at the base and tapering
    for (let i = 0; i < 40; i++) {
      const t0 = i / 40, t1 = (i + 1) / 40;
      x.strokeStyle = owl ? rgb(0.92, 0.85, 0.72) : rgb(0.75, 0.66, 0.52); x.lineWidth = lerp(col === 7 ? 2.4 : 4.2, 0.8, t0);
      x.beginPath(); x.moveTo(cx, y0 - t0 * L * 0.985); x.lineTo(cx, y0 - t1 * L * 0.985); x.stroke();
    }
    x.restore();
  }
  bleed(x, W, H);
  return finish(c, { color: true, clamp: true });
}

// ---------------------------------------------------------------- leaves
// One sprig card per species (512 square, see-through between the leaves), painted pale so the species tint and the
// per-card tint colour it: broadleaf (lobed oak), needle (pine tufts), strap (willow), gold (round aspen-like leaves
// on short stalks, tinted gold), violet (nightshade: pointed, wavy-edged, deep veins).
function leafShape(x, kind, len, w) {
  x.beginPath();
  if (kind === 'oak') {
    const pts = [];
    for (let i = 0; i <= 28; i++) { const t = i / 28, lobe = 0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 4.5)), prof = Math.sin(Math.PI * Math.pow(t, 0.8)) * (t < 0.15 ? t / 0.15 * 0.6 + 0.4 : 1); pts.push([t * len, -w * prof * lobe]); }
    x.moveTo(0, 0); for (const p of pts) x.lineTo(p[0], p[1]); for (let i = pts.length - 1; i >= 0; i--) { const t = i / 28, lobe = 0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 4.5 + 0.5)); x.lineTo(pts[i][0], -pts[i][1] / (0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 4.5))) * lobe); }
  } else if (kind === 'violet') {
    const N = 30; x.moveTo(0, 0);
    for (let sd of [-1, 1]) for (let i = 0; i <= N; i++) { const t = sd < 0 ? i / N : 1 - i / N, prof = Math.sin(Math.PI * Math.pow(t, 0.65)) * (1 + 0.08 * Math.sin(t * 30)); x.lineTo(t * len, sd * w * prof); }
  } else {
    x.moveTo(0, 0); x.bezierCurveTo(len * 0.25, -w, len * 0.7, -w * 0.85, len, 0); x.bezierCurveTo(len * 0.7, w * 0.85, len * 0.25, w, 0, 0);
  }
  x.closePath();
}
function leafPaint(kind) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(500 + kind.length * 7), leafs = [];
  x.clearRect(0, 0, S, S); x.lineCap = 'round';
  const twigC = '#6a5438';
  const twig = (x0, y0, x1, y1, w, every, size, spread) => {
    x.strokeStyle = twigC; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); const mx = (x0 + x1) / 2 + (R() - 0.5) * 30, my = (y0 + y1) / 2 + (R() - 0.5) * 10; x.quadraticCurveTo(mx, my, x1, y1); x.stroke();
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / every));
    for (let i = 1; i <= n; i++) { const k = i / n, px = (1 - k) * (1 - k) * x0 + 2 * k * (1 - k) * mx + k * k * x1, py = (1 - k) * (1 - k) * y0 + 2 * k * (1 - k) * my + k * k * y1, dir = Math.atan2(y1 - y0, x1 - x0); leafs.push([px, py, dir + (i % 2 ? 1 : -1) * spread * (0.8 + R() * 0.4) + (R() - 0.5) * 0.3, size * (0.75 + R() * 0.5), R()]); }
    leafs.push([x1, y1, Math.atan2(y1 - y0, x1 - x0) + (R() - 0.5) * 0.3, size, R()]);
  };
  if (kind === 'needle') {
    // pine: tufts of long needles at the ends of short shoots, a scaly twig
    const tuft = (px, py, dir, n, len) => { for (let i = 0; i < n; i++) { const a = dir + (R() - 0.5) * 2.2, l = len * (0.6 + R() * 0.5), L = 0.55 + R() * 0.45; x.strokeStyle = rgb(L * 0.85, L, L * 0.86); x.lineWidth = 1.6 + R(); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5, py + Math.sin(a) * l * 0.5 - 4, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } };
    const br = [[256, 500, 256, 60, 8], [256, 400, 90, 290, 5], [256, 380, 420, 270, 5], [256, 260, 110, 150, 4], [256, 240, 400, 130, 4], [256, 150, 180, 40, 3], [256, 140, 340, 50, 3]];
    for (const [a, b, cc, d, w] of br) { x.strokeStyle = '#5e4632'; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
    for (const [a, b, cc, d] of br) { const n = Math.round(Math.hypot(cc - a, d - b) / 30); for (let i = 1; i <= n; i++) { const k = i / n; tuft(lerp(a, cc, k), lerp(b, d, k), Math.atan2(d - b, cc - a) + (R() - 0.5), 26, 58); } }
  } else {
    const P = { oak: [26, 90, 0.85, 0.34], strap: [18, 120, 0.5, 0.11], gold: [22, 54, 1.1, 0.48], violet: [28, 96, 0.9, 0.36], broad: [26, 90, 0.85, 0.34] }[kind];
    const [every, size, spread, wk] = P;
    if (kind === 'strap') {
      // willow: long arching shoots that hang, narrow leaves pointing down along them
      for (let i = 0; i < 7; i++) { const x0 = 70 + i * 62 + (R() - 0.5) * 20; twig(x0, 10, x0 + (R() - 0.5) * 60, 470 + R() * 30, 3, every, size, spread); }
    } else {
      twig(256, 500, 250, 250, 7, every, size, spread); twig(250, 250, 262, 96, 5, every, size, spread);
      twig(254, 400, 120, 300, 4, every, size, spread); twig(254, 380, 400, 290, 4, every, size, spread); twig(252, 300, 110, 170, 4, every, size, spread); twig(252, 280, 410, 150, 4, every, size, spread);
      twig(256, 200, 170, 70, 3, every, size, spread); twig(258, 190, 350, 60, 3, every, size, spread);
      if (kind !== 'violet') { twig(250, 440, 110, 430, 3, every, size, spread); twig(258, 450, 400, 420, 3, every, size, spread); }
    }
    leafs.sort((p, q) => p[4] - q[4]);
    for (const [px, py, ang, len, d] of leafs) {
      const w = len * wk * (0.9 + R() * 0.2), Lm = 0.55 + d * 0.45, cc = (k) => rgb(Lm * k * 0.9, Lm * k, Lm * k * 0.78);
      x.save(); x.translate(px, py); x.rotate(ang);
      if (kind === 'gold') { x.strokeStyle = twigC; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(len * 0.25, 0); x.stroke(); x.translate(len * 0.25, 0); }
      const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, cc(0.8)); g.addColorStop(0.5, cc(1)); g.addColorStop(1, cc(0.88));
      x.fillStyle = g; leafShape(x, kind === 'broad' ? 'oak' : kind, len, w); x.fill();
      x.strokeStyle = cc(kind === 'violet' ? 0.5 : 0.68); x.lineWidth = 1.6; x.beginPath(); x.moveTo(2, 0); x.lineTo(len * 0.95, 0); x.stroke();
      x.lineWidth = 0.8; const nv = kind === 'strap' ? 0 : 5;
      for (let i = 1; i < nv; i++) for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(len * i * 0.18, 0); x.lineTo(len * (i * 0.18 + 0.14), sd * w * 0.62 * Math.sin(i * 0.7)); x.stroke(); }
      x.restore();
    }
  }
  bleed(x, S, S);
  return finish(c, { color: true, clamp: true });
}
// team blossom: five-petal flowers on a card, petals pale at the edge and deeper toward the heart (the material's
// colour is the team blossom colour), pale stamens
function blossomPaint() {
  const S = 256, c = canvas(S), x = c.getContext('2d'), R = rng(601);
  x.clearRect(0, 0, S, S);
  const flowers = [[128, 128, 62], [60, 70, 34], [196, 64, 36], [62, 196, 32], [198, 190, 38], [128, 36, 22], [32, 128, 20], [226, 128, 22]];
  for (const [fx, fy, r] of flowers) {
    const rot = R() * TAU;
    for (let p = 0; p < 5; p++) {
      const a = rot + p / 5 * TAU;
      x.save(); x.translate(fx, fy); x.rotate(a);
      const g = x.createRadialGradient(0, 0, r * 0.1, 0, 0, r); g.addColorStop(0, grey(0.55)); g.addColorStop(0.55, grey(0.85)); g.addColorStop(1, grey(1));
      x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(r * 0.55, -r * 0.55, r * 1.05, -r * 0.3, r, 0); x.bezierCurveTo(r * 1.05, r * 0.3, r * 0.55, r * 0.55, 0, 0); x.fill();
      x.strokeStyle = grey(0.6, 0.5); x.lineWidth = 0.8; x.beginPath(); x.moveTo(r * 0.1, 0); x.lineTo(r * 0.8, 0); x.stroke();
      x.restore();
    }
    for (let i = 0; i < 9; i++) { const a = R() * TAU, d = r * 0.18 * R(); x.fillStyle = rgb(1, 0.95, 0.7); x.beginPath(); x.arc(fx + Math.cos(a) * d, fy + Math.sin(a) * d, Math.max(1.2, r * 0.05), 0, TAU); x.fill(); }
  }
  bleed(x, S, S);
  return finish(c, { color: true, clamp: true });
}

// ---------------------------------------------------------------- bark (luminance; hue from vertex colour) + bump
// oak: deep vertical fissures between long plates; pine: broad flat plates with dark cracks; birch: white with
// horizontal lenticels and black blazes; yew: thin peeling strips.
function barkPaint(kind, bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d');
  const n = vnoise(700 + kind.length, 8), n2 = vnoise(710, 64), len = vnoise(730, 32);   // (made once: per pixel it cost 20 s)
  const cell = kind === 'pine' ? cellular(720, 5, 4) : cellular(721, 10, 3);
  pix(x, S, S, (u, v) => {
    const wu = u + (fbm(n, u * 4, v * 4, 3) - 0.5) * 0.12;
    if (kind === 'birch') {
      const lent = smooth(1 - Math.abs(fract(v * 22 + n(u * 3, v * 3) * 0.6) - 0.5) * 9) * smooth((len(u * 12, v * 22) - 0.62) * 8);
      const blaze = smooth((fbm(n, u * 3, v * 2, 4) - 0.68) * 10);
      const g = 0.92 - lent * 0.55 - blaze * 0.7 + (n2(u * 64, v * 16) - 0.5) * 0.08;
      return bump ? 0.6 - lent * 0.4 - blaze * 0.3 : g;
    }
    const [d1, d2] = kind === 'pine' ? cell(wu * 5, v * 4) : cell(wu * 10, v * 3);
    const crack = smooth(1 - (d2 - d1) / (kind === 'pine' ? 0.12 : 0.22));
    if (kind === 'yew') {
      const stripe = fract(wu * 18 + fbm(n, u * 2, v * 6, 3) * 2), peel = smooth((n(u * 18, v * 3) - 0.55) * 6);
      const g = 0.62 + (stripe - 0.5) * 0.25 + peel * 0.25 + (n2(u * 64, v * 8) - 0.5) * 0.12;
      return bump ? 0.5 + (stripe - 0.5) * 0.6 + peel * 0.3 : g;
    }
    const plate = 0.72 + (n2(u * 48, v * 12) - 0.5) * 0.22 + (fbm(n, u * 8, v * 8, 3) - 0.5) * 0.15;
    const g = lerp(plate, 0.18, crack);
    return bump ? lerp(0.75 + (n2(u * 48, v * 12) - 0.5) * 0.3, 0.0, crack) : g;
  });
  return finish(c, { color: !bump });
}
// fieldstone: granular rock with a few fine cracks (luminance + bump)
function rockPaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), n = vnoise(801, 16), n2 = vnoise(802, 128), cell = cellular(803, 6, 6);
  pix(x, S, S, (u, v) => {
    const [d1, d2] = cell(u * 6, v * 6), crack = smooth(1 - (d2 - d1) / 0.05) * 0.6;
    const g = 0.66 + (fbm(n, u * 16, v * 16, 4) - 0.5) * 0.3 + (n2(u * 128, v * 128) - 0.5) * 0.22 - crack * 0.3;
    return bump ? g - crack * 0.4 : g;
  });
  return finish(c, { color: !bump });
}
// worked living wood: straight grain with a few knots (luminance)
function grainPaint() {
  const S = 512, c = canvas(S), x = c.getContext('2d'), n = vnoise(811, 8), n2 = vnoise(812, 64);
  pix(x, S, S, (u, v) => { const w = u * 26 + fbm(n, u * 3, v * 2, 3) * 3; return 0.68 + Math.sin(w * TAU) * 0.08 + (n2(u * 64, v * 6) - 0.5) * 0.14; });
  return finish(c, { color: true });
}
// cloth: a plain weave (luminance) and its bump
function clothPaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), n = vnoise(821, 16), n2 = vnoise(822, 128);
  pix(x, S, S, (u, v, px, py) => {
    const a = Math.sin(px / 3 * Math.PI), b = Math.sin(py / 3 * Math.PI), wv = (px / 3 | 0) + (py / 3 | 0) & 1 ? a * a : b * b;
    const g = 0.78 + wv * 0.12 + (fbm(n, u * 16, v * 16, 3) - 0.5) * 0.14 + (n2(u * 128, v * 128) - 0.5) * 0.05;
    return bump ? 0.3 + wv * 0.6 : g;
  });
  return finish(c, { color: !bump });
}
// leather: pebbled grain, creases (luminance + bump in one: the bump reuses it)
function leatherPaint() {
  const S = 512, c = canvas(S), x = c.getContext('2d'), cell = cellular(831, 40, 40), n = vnoise(832, 8);
  pix(x, S, S, (u, v) => { const [d1, d2] = cell(u * 40, v * 40); return 0.6 + smooth((d2 - d1) * 3) * 0.25 + (fbm(n, u * 8, v * 8, 3) - 0.5) * 0.2; });
  return finish(c, { color: true });
}

// ---------------------------------------------------------------- woven and laid
// wattle: rods woven over and under upright stakes (4 stakes, 8 rods to the texture); the rod bulges where it passes
// over a stake's face and dives behind the next. Colour and bump.
function wattlePaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), n = vnoise(901, 32), R = rng(902);
  const rows = 8, stakes = 4, tone = Array.from({ length: rows * 2 }, () => 0.8 + R() * 0.3);
  pix(x, S, S, (u, v) => {
    const r = Math.floor(v * rows), fv = fract(v * rows), su = u * stakes, si = Math.floor(su), fu = fract(su);
    // over (+1) or under (-1) at this stake, alternating by stake and by row
    const over = ((si + r) & 1) ? 1 : -1;
    // the rod's depth across the bay: a sine from over to under
    const depth = Math.cos(fu * Math.PI) * over;                  // +1 in front at fu=0 if over
    const rodY = Math.sin(fv * Math.PI);                          // round section
    const stakeW = Math.abs(fu - 0) < 0.07 || Math.abs(fu - 1) < 0.07;
    const front = depth * 0.5 + 0.5;
    if (stakeW && depth < 0) { const sx = Math.min(fu, 1 - fu) / 0.07; return bump ? 0.55 + Math.sqrt(1 - sx * sx) * 0.3 : 0.5 + Math.sqrt(Math.max(0, 1 - sx * sx)) * 0.2; }
    const grain = (n(u * 64, v * 8) - 0.5) * 0.18;
    if (bump) return clamp(rodY * (0.35 + front * 0.6) - (fv < 0.06 || fv > 0.94 ? 0.3 : 0));
    const g = (0.35 + rodY * 0.45) * (0.55 + front * 0.5) * tone[r] + grain;
    return [g * 1.02, g * 0.92, g * 0.78];
  });
  return finish(c, { color: !bump });
}
// leaf shingles: pointed leaf-shaped scales in staggered courses (6 across, 8 courses); each has a midrib and a
// shadow under its tip on the course below. Luminance (a dye tints it) and bump.
function shinglePaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(911);
  x.fillStyle = bump ? '#000' : grey(0.25); x.fillRect(0, 0, S, S);
  const rows = 8, cols = 6, h = S / rows, w = S / cols;
  for (let r = rows; r >= -1; r--) for (let cI = -1; cI <= cols; cI++) {
    const cx = (cI + (r & 1) * 0.5 + 0.5) * w, top = r * h - h * 0.55, bot = (r + 1) * h + h * 0.15, k = 0.8 + R() * 0.32;
    for (const ox of [-S, 0, S]) {
      const X = cx + ox;
      // shadow on the course below
      if (!bump) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.ellipse(X, bot + 4, w * 0.42, h * 0.2, 0, 0, TAU); x.fill(); }
      const g = x.createLinearGradient(0, top, 0, bot);
      if (bump) { g.addColorStop(0, grey(0.2)); g.addColorStop(1, grey(0.95)); }
      else { g.addColorStop(0, grey(0.45 * k)); g.addColorStop(0.7, grey(0.9 * k)); g.addColorStop(1, grey(0.78 * k)); }
      x.fillStyle = g; x.beginPath(); x.moveTo(X - w * 0.5, top); x.bezierCurveTo(X - w * 0.56, bot - h * 0.5, X - w * 0.2, bot - h * 0.05, X, bot);
      x.bezierCurveTo(X + w * 0.2, bot - h * 0.05, X + w * 0.56, bot - h * 0.5, X + w * 0.5, top); x.closePath(); x.fill();
      x.strokeStyle = bump ? grey(0.55) : grey(0.55 * k); x.lineWidth = 2; x.beginPath(); x.moveTo(X, top + h * 0.3); x.lineTo(X, bot - 3); x.stroke();
      x.lineWidth = 0.8; for (let i = 1; i < 4; i++) for (const sd of [-1, 1]) { const y = top + (bot - top) * (0.35 + i * 0.15); x.beginPath(); x.moveTo(X, y); x.lineTo(X + sd * w * 0.3, y - h * 0.18); x.stroke(); }
      // a peg near the top of every other shingle
      if ((cI + r) % 2 === 0 && !bump) { x.fillStyle = grey(0.35); x.beginPath(); x.arc(X, top + h * 0.62, 3, 0, TAU); x.fill(); }
    }
  }
  return finish(c, { color: !bump });
}
// thatch: straw laid in courses running down the slope (v up the slope); each course ends in a ragged butt edge with
// a shadow under it. Real straw colour (aged grey-gold), bump with it.
function thatchPaint(bump) {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(921), courses = 4;
  x.fillStyle = bump ? '#111' : rgb(0.32, 0.27, 0.18); x.fillRect(0, 0, S, S);
  x.lineCap = 'round';
  for (let k = courses; k >= 0; k--) {
    const butt = (k + 1) * S / courses;   // canvas y of the course's lower (butt) edge
    for (let i = 0; i < 2600; i++) {
      const px = R() * S, end = butt - R() * 10 - (Math.sin(px / 9) + 1) * 2, len = 40 + R() * 90, ang = (R() - 0.5) * 0.12;
      const t = 0.75 + R() * 0.4, aged = R() < 0.3 ? 0.75 : 1;
      x.strokeStyle = bump ? grey(0.4 + R() * 0.6) : rgb(0.78 * t * aged, 0.66 * t * aged, 0.42 * t * (aged < 1 ? 0.95 : 1));
      x.lineWidth = 1 + R() * 1.4;
      for (const ox of [-S, 0, S]) { x.beginPath(); x.moveTo(px + ox, end); x.lineTo(px + ox + Math.sin(ang) * len, end - Math.cos(ang) * len); x.stroke(); }
    }
    if (!bump) { const g = x.createLinearGradient(0, butt, 0, butt + 14); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, butt, S, 14); }
  }
  return finish(c, { color: !bump });
}
// leaf-scale lamellae laced in rows (for the armour's far levels of detail): luminance and bump
function lamellaPaint(bump) {
  const S = 256, c = canvas(S), x = c.getContext('2d'), R = rng(931), rows = 6, cols = 8, h = S / rows, w = S / cols;
  x.fillStyle = bump ? '#000' : grey(0.2); x.fillRect(0, 0, S, S);
  for (let r = 0; r <= rows; r++) for (let cI = -1; cI <= cols; cI++) {
    const X = (cI + (r & 1) * 0.5 + 0.5) * w, top = r * h - h * 0.15, bot = top + h * 1.05, k = 0.8 + R() * 0.3;
    const g = x.createLinearGradient(0, top, 0, bot); g.addColorStop(0, grey((bump ? 0.5 : 0.55) * k)); g.addColorStop(1, grey((bump ? 1 : 0.9) * k));
    x.fillStyle = g; x.beginPath(); x.moveTo(X - w * 0.46, top); x.lineTo(X + w * 0.46, top); x.quadraticCurveTo(X + w * 0.5, bot - h * 0.3, X, bot); x.quadraticCurveTo(X - w * 0.5, bot - h * 0.3, X - w * 0.46, top); x.fill();
    x.strokeStyle = grey(0.4); x.lineWidth = 1; x.beginPath(); x.moveTo(X, top + 4); x.lineTo(X, bot - 4); x.stroke();
  }
  // lacing: a cord along every row's top edge
  for (let r = 0; r <= rows; r++) { x.strokeStyle = bump ? grey(0.9) : grey(0.62); x.lineWidth = 2.5; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(0, r * h + 3); x.lineTo(S, r * h + 3); x.stroke(); }
  x.setLineDash([]);
  return finish(c, { color: !bump });
}

// ---------------------------------------------------------------- signs and glyphs (white on see-through)
// the rune alphabet: 16 angular glyphs on a 4 x 4 atlas, cut strokes (one look on stones, wood, gems and bands)
function runePaint() {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(1001), cs = S / 4;
  x.clearRect(0, 0, S, S); x.strokeStyle = '#fff'; x.lineCap = 'square'; x.lineJoin = 'miter';
  for (let i = 0; i < 16; i++) {
    const ox = (i % 4) * cs + cs * 0.22, oy = Math.floor(i / 4) * cs + cs * 0.12, w = cs * 0.56, h = cs * 0.76;
    x.lineWidth = cs * 0.075;
    x.beginPath(); x.moveTo(ox + w * 0.5, oy); x.lineTo(ox + w * 0.5, oy + h);      // the stave
    const strokes = 1 + Math.floor(R() * 3);
    for (let s = 0; s < strokes; s++) {
      const y0 = oy + h * (0.1 + R() * 0.6), side = R() < 0.5 ? -1 : 1, kind = Math.floor(R() * 3);
      if (kind === 0) { x.moveTo(ox + w * 0.5, y0); x.lineTo(ox + w * 0.5 + side * w * 0.45, y0 + h * 0.22); }
      else if (kind === 1) { x.moveTo(ox + w * 0.5, y0); x.lineTo(ox + w * 0.5 + side * w * 0.45, y0 - h * 0.2); x.lineTo(ox + w * 0.5, y0 - h * 0.4); }
      else { x.moveTo(ox + w * 0.05, y0); x.lineTo(ox + w * 0.95, y0 + h * 0.18 * side); }
    }
    x.stroke();
  }
  return finish(c, { color: true, clamp: true });
}
// the Court sigil: a pale seed with a two-leaf sprout, in a ring (white on see-through)
function sigilPaint() {
  const S = 256, c = canvas(S), x = c.getContext('2d');
  x.clearRect(0, 0, S, S); x.fillStyle = '#fff'; x.strokeStyle = '#fff';
  x.lineWidth = 14; x.beginPath(); x.arc(128, 128, 104, 0, TAU); x.stroke();
  x.lineWidth = 4; x.beginPath(); x.arc(128, 128, 86, 0, TAU); x.stroke();
  x.beginPath(); x.ellipse(128, 160, 30, 40, 0, 0, TAU); x.fill();                     // the seed
  x.lineWidth = 7; x.beginPath(); x.moveTo(128, 124); x.quadraticCurveTo(122, 96, 130, 66); x.stroke();   // the shoot
  for (const sd of [-1, 1]) { x.save(); x.translate(128, 84); x.rotate(sd * 0.9 - 0.1); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(14, -16, 40, -16, 52, 0); x.bezierCurveTo(40, 14, 14, 14, 0, 0); x.fill(); x.restore(); }
  x.globalCompositeOperation = 'destination-out'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 128); x.lineTo(128, 194); x.stroke();
  return finish(c, { color: true, clamp: true });
}

// ---------------------------------------------------------------- wings and cards
// moth wing (fore wing on the left half, hind wing on the right): dusty scales in bands, a glowing eyespot, dark veins,
// a fringe of hair-scales at the edge. Pale neutral tones; the material tints it. Alpha in the outline.
function mothPaint() {
  const W = 512, H = 256, c = canvas(W, H), x = c.getContext('2d'), n = vnoise(1101, 32), R = rng(1102);
  x.clearRect(0, 0, W, H);
  const wing = (ox, fore) => {
    // outline: root at the left middle, the wing sweeping right
    x.save(); x.translate(ox, 0);
    x.beginPath();
    if (fore) { x.moveTo(8, 120); x.bezierCurveTo(60, 20, 180, 8, 248, 30); x.bezierCurveTo(250, 110, 210, 190, 150, 210); x.bezierCurveTo(90, 200, 40, 160, 8, 136); }
    else { x.moveTo(8, 110); x.bezierCurveTo(80, 60, 200, 70, 240, 130); x.bezierCurveTo(230, 200, 160, 246, 100, 236); x.bezierCurveTo(50, 220, 20, 170, 8, 128); }
    x.closePath(); x.save(); x.clip();
    const im = x.getImageData(ox, 0, 256, H), d = im.data;
    for (let py = 0; py < H; py++) for (let px = 0; px < 256; px++) {
      const u = px / 256, v = py / H, i = (py * 256 + px) * 4;
      const r = Math.hypot(u - 0.03, v - 0.5), band = Math.sin(r * 26 + fbm(n, u * 4, v * 4, 3) * 4);
      let g = 0.72 + band * 0.08 + (fbm(n, u * 32, v * 32, 2) - 0.5) * 0.2;
      const eye = Math.hypot(u - (fore ? 0.62 : 0.55), v - (fore ? 0.45 : 0.6));
      if (eye < 0.1) g = eye < 0.045 ? 1.0 : eye < 0.07 ? 0.25 : 0.9;
      if (r > 0.82) g *= 0.6;
      d[i] = g * 245; d[i + 1] = g * 240; d[i + 2] = g * 225; d[i + 3] = 255;
    }
    x.putImageData(im, ox, 0);
    x.restore();
    // veins from the root
    x.strokeStyle = 'rgba(60,50,40,0.55)'; x.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; x.beginPath(); x.moveTo(10, 125); x.quadraticCurveTo(80 + Math.cos(a) * 60, 125 + Math.sin(a) * 60, 10 + Math.cos(a) * 260, 125 + Math.sin(a) * 200); x.stroke(); }
    // fringe of hair scales just outside the edge
    x.strokeStyle = 'rgba(200,190,170,0.6)'; x.lineWidth = 1;
    x.restore();
  };
  wing(0, true); wing(256, false);
  // keep only the wing outlines' alpha (veins outside the outline are clipped away)
  const im = x.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) d[i + 3] = 0;
  x.putImageData(im, 0, 0);
  bleed(x, W, H);
  return finish(c, { color: true, clamp: true });
}
// hornet wing: clear membrane with dark veins (alpha low between the veins); and a motion-blur disc
function hornetPaint() {
  const W = 256, H = 128, c = canvas(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(220,225,230,0.28)'; x.beginPath(); x.moveTo(4, 64); x.bezierCurveTo(60, 10, 200, 14, 250, 50); x.bezierCurveTo(240, 90, 120, 110, 4, 72); x.fill();
  x.strokeStyle = 'rgba(40,30,20,0.9)'; x.lineWidth = 1.6;
  for (const [a, b, cc, d] of [[4, 64, 240, 48], [4, 66, 180, 86], [30, 58, 150, 30], [60, 62, 200, 70], [100, 50, 130, 90], [150, 34, 170, 80]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
  return finish(c, { color: true, clamp: true });
}
function blurPaint() {
  const S = 128, c = canvas(S), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(230,235,240,0.05)'); g.addColorStop(0.6, 'rgba(230,235,240,0.22)'); g.addColorStop(0.9, 'rgba(230,235,240,0.3)'); g.addColorStop(1, 'rgba(230,235,240,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return finish(c, { color: true, clamp: true });
}
// leathery wing membrane: fine wrinkles across, veins branching out from the arm (luminance)
function membranePaint() {
  const S = 512, c = canvas(S), x = c.getContext('2d'), n = vnoise(1201, 16), n2 = vnoise(1202, 128);
  pix(x, S, S, (u, v) => { const wr = Math.sin((v * 60 + fbm(n, u * 4, v * 4, 3) * 8) * Math.PI) * 0.06; return 0.7 + wr + (n2(u * 128, v * 128) - 0.5) * 0.1; });
  x.strokeStyle = 'rgba(40,20,20,0.35)'; x.lineCap = 'round'; const R = rng(1203);
  const vein = (x0, y0, a, l, w, d) => { if (d > 4 || l < 10) return; const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2 + (R() - 0.5) * 20, (y0 + y1) / 2, x1, y1); x.stroke(); vein(x1, y1, a - 0.4 - R() * 0.3, l * 0.7, w * 0.7, d + 1); vein(x1, y1, a + 0.4 + R() * 0.3, l * 0.7, w * 0.7, d + 1); };
  for (let i = 0; i < 6; i++) vein(R() * S, S, -Math.PI / 2 + (R() - 0.5) * 0.6, 120, 3, 0);
  return finish(c, { color: true });
}
// a fern frond: a curved rachis with paired pinnae that shorten to the tip (see-through card, pale)
function fernPaint() {
  const W = 256, H = 512, c = canvas(W, H), x = c.getContext('2d'), R = rng(1301);
  x.clearRect(0, 0, W, H);
  const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([128 + Math.sin(t * 2) * 18 * t, 506 - t * 490]); }
  x.strokeStyle = rgb(0.55, 0.6, 0.4); x.lineWidth = 4; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke();
  for (let i = 4; i < 40; i++) {
    const t = i / 40, [px, py] = pts[i], len = 112 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - t * 0.3);
    for (const sd of [-1, 1]) {
      const a = sd > 0 ? -0.45 : Math.PI + 0.45, L = 0.6 + R() * 0.35;
      x.save(); x.translate(px, py); x.rotate(a);
      for (let k = 0; k < 10; k++) { const kk = k / 10, w = 7 * (1 - kk * 0.7); x.fillStyle = rgb(L * 0.8, L, L * 0.7); x.beginPath(); x.ellipse(len * kk + 4, 0, w * 0.75, w, 0, 0, TAU); x.fill(); }
      x.strokeStyle = rgb(L * 0.6, L * 0.75, L * 0.5); x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke();
      x.restore();
    }
  }
  bleed(x, W, H);
  return finish(c, { color: true, clamp: true });
}
// moss tuft fringe: a band of tiny upright fronds (for cushion edges and hanging moss), pale green-grey
function mossPaint() {
  const W = 512, H = 128, c = canvas(W, H), x = c.getContext('2d'), R = rng(1401);
  x.clearRect(0, 0, W, H); x.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const px = R() * W, h = 20 + R() * 90 * (0.5 + 0.5 * Math.sin(px / 40 + R())), L = 0.45 + R() * 0.5;
    x.strokeStyle = rgb(L * 0.85, L, L * 0.62); x.lineWidth = 1 + R() * 1.5;
    x.beginPath(); x.moveTo(px, H); x.quadraticCurveTo(px + (R() - 0.5) * 12, H - h * 0.5, px + (R() - 0.5) * 16, H - h); x.stroke();
    if (R() < 0.3) { x.fillStyle = rgb(L, L * 1.05, L * 0.7); x.beginPath(); x.arc(px + (R() - 0.5) * 16, H - h, 1.6, 0, TAU); x.fill(); }
  }
  for (const ox of [-W, W]) x.drawImage(c, ox, 0);
  bleed(x, W, H);
  return finish(c, { color: true, clamp: false });
}
// leaf litter: dead leaves on see-through ground (oak shapes, browns), and twigs
function litterPaint() {
  const S = 512, c = canvas(S), x = c.getContext('2d'), R = rng(1501);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const px = 40 + R() * 432, py = 40 + R() * 432, a = R() * TAU, len = 34 + R() * 36, L = 0.5 + R() * 0.5;
    x.save(); x.translate(px, py); x.rotate(a);
    x.fillStyle = rgb(0.62 * L, 0.44 * L, 0.24 * L); leafShape(x, R() < 0.6 ? 'oak' : 'broad', len, len * 0.3); x.fill();
    x.strokeStyle = rgb(0.4 * L, 0.28 * L, 0.15 * L); x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke();
    x.restore();
  }
  x.strokeStyle = '#4a3828'; x.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const px = 60 + R() * 392, py = 60 + R() * 392, a = R() * TAU, l = 40 + R() * 70; x.lineWidth = 2 + R() * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  // a soft round edge so the card does not show its square
  const im = x.getImageData(0, 0, S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const r = Math.hypot(xx - S / 2, y - S / 2) / (S / 2); if (r > 0.92) d[(y * S + xx) * 4 + 3] = 0; }
  x.putImageData(im, 0, 0);
  bleed(x, S, S);
  return finish(c, { color: true, clamp: true });
}
// a soft round glow (halos) and a hard-edged sap streak run (for split bark)
function glowPaint() {
  const S = 128, c = canvas(S), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return finish(c, { color: true, clamp: true });
}

const PAINT = {
  fur: () => furPaint(false), furB: () => furPaint(true), tuft: tuftPaint,
  shell0: () => shellPaint(0), shell1: () => shellPaint(1), shell2: () => shellPaint(2), shell3: () => shellPaint(3), feather: featherPaint, featherG: () => featherGreyPaint(false), featherGT: () => featherGreyPaint(true),
  leaf_broad: () => leafPaint('oak'), leaf_needle: () => leafPaint('needle'), leaf_strap: () => leafPaint('strap'),
  leaf_gold: () => leafPaint('gold'), leaf_violet: () => leafPaint('violet'), blossom: blossomPaint,
  bark_oak: () => barkPaint('oak', false), bark_oakB: () => barkPaint('oak', true), bark_pine: () => barkPaint('pine', false), bark_pineB: () => barkPaint('pine', true),
  bark_birch: () => barkPaint('birch', false), bark_birchB: () => barkPaint('birch', true), bark_yew: () => barkPaint('yew', false), bark_yewB: () => barkPaint('yew', true),
  rock: () => rockPaint(false), rockB: () => rockPaint(true), grain: grainPaint, cloth: () => clothPaint(false), clothB: () => clothPaint(true), leather: leatherPaint,
  wattle: () => wattlePaint(false), wattleB: () => wattlePaint(true), shingle: () => shinglePaint(false), shingleB: () => shinglePaint(true),
  thatch: () => thatchPaint(false), thatchB: () => thatchPaint(true), lamella: () => lamellaPaint(false), lamellaB: () => lamellaPaint(true),
  rune: runePaint, sigil: sigilPaint, moth: mothPaint, hornet: hornetPaint, blur: blurPaint, membrane: membranePaint,
  fern: fernPaint, moss: mossPaint, litter: litterPaint, glow: glowPaint,
};
export const TEX_NAMES = Object.keys(PAINT);
// the painted canvas of one texture (cached; the canvas top is v = 1)
export function canvasOf(name) { return cache[name] || (cache[name] = PAINT[name]()); }
// The Court's detail layers for the rig (K.layer): albedo from a painter, height from its bump twin (name + 'B') or
// another painter, and alpha for cards. The rig's layers are 512 x 512 with the first row at v = 0, so each canvas
// is scaled to fit and turned upside down (the painters draw with v = 1 at the top, as a CanvasTexture shows it).
//   lay(K, 'fur') -> 'court.fur'; o: { height: painter name | null, alpha, team: painter name (its red = team mask),
//   heightFrom: 'albedo' (use the colour painter's brightness as height) }
const LAYER_DEF = {
  fur: { height: 'furB' }, tuft: { alpha: true, heightFrom: 'albedo' }, shell0: { alpha: true }, shell1: { alpha: true }, shell2: { alpha: true }, shell3: { alpha: true }, feather: { alpha: true, heightFrom: 'albedo' }, featherG: { alpha: true, height: 'feather', team: 'featherG' },
  leaf_broad: { alpha: true }, leaf_needle: { alpha: true }, leaf_strap: { alpha: true }, leaf_gold: { alpha: true }, leaf_violet: { alpha: true },
  blossom: { alpha: true }, bark_oak: {}, bark_pine: {}, bark_birch: {}, bark_yew: {}, rock: {}, grain: { heightFrom: 'albedo' },
  cloth: {}, leather: { heightFrom: 'albedo' }, wattle: {}, shingle: {}, thatch: {}, lamella: {}, rune: { alpha: true }, sigil: { alpha: true },
  moth: { alpha: true }, hornet: { alpha: true }, blur: { alpha: true }, membrane: { heightFrom: 'albedo' }, fern: { alpha: true },
  moss: { alpha: true, heightFrom: 'albedo' }, litter: { alpha: true }, glow: { alpha: true },
};
// (the rig now reads a layer the right way up: the canvas's top row is the top of the texture, so no flip here; the
// function's name changed with that so that layers cached from the flipped painter are painted afresh)
function drawLayer(ctx, S, c, mode) {
  ctx.save(); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, S, S); ctx.restore();
  // grey by hand (a canvas filter is not there on every OffscreenCanvas)
  if (mode === 'grey') { const im = ctx.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722; d[i] = d[i + 1] = d[i + 2] = g; } ctx.putImageData(im, 0, 0); }
}
// lift a neutral colour layer so its mean brightness is `target` (the painters draw around mid grey; the rig multiplies
// the layer into the vertex colour in linear light, so a mid-grey layer would darken every part to a quarter)
function level(ctx, S, target) {
  const im = ctx.getImageData(0, 0, S, S), d = im.data; let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += (d[i] + d[i + 1] + d[i + 2]) / 765; n++; }
  const k = Math.min(3, target / Math.max(0.05, sum / Math.max(1, n)));
  for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, d[i] * k); d[i + 1] = Math.min(255, d[i + 1] * k); d[i + 2] = Math.min(255, d[i + 2] * k); }
  ctx.putImageData(im, 0, 0);
}
// thicken a card's coverage (the rig cuts at alpha 0.42 without alpha-to-coverage, so fine hair would fall apart)
function fill(ctx, S, k) {
  const im = ctx.getImageData(0, 0, S, S), d = im.data;
  for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * k);
  ctx.putImageData(im, 0, 0);
}
const NEUTRAL = { featherG: 0.6, fur: 0.74, tuft: 0.8, bark_oak: 0.8, bark_pine: 0.8, bark_birch: 0.85, bark_yew: 0.8, rock: 0.82, grain: 0.84, cloth: 0.86, leather: 0.8, wattle: 0.8, shingle: 0.82, thatch: 0.8, lamella: 0.84, moss: 0.8, membrane: 0.8 };
export function lay(K, name) {
  const full = 'court.' + name, d = LAYER_DEF[name] || {};
  const hName = d.height !== undefined ? d.height : (PAINT[name + 'B'] ? name + 'B' : null);
  return K.layer(full, {
    albedo: (ctx, S) => { drawLayer(ctx, S, canvasOf(name)); if (NEUTRAL[name]) level(ctx, S, NEUTRAL[name]); if (d.fill) fill(ctx, S, d.fill); },
    height: hName ? (ctx, S) => drawLayer(ctx, S, canvasOf(hName), 'grey') : d.heightFrom ? (ctx, S) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); drawLayer(ctx, S, canvasOf(name), 'grey'); } : undefined,
    team: d.team ? (ctx, S) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); drawLayer(ctx, S, canvasOf(d.team + 'T')); } : undefined,
    alpha: !!d.alpha,
  });
}
