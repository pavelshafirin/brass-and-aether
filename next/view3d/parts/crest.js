// The two factions' crests, the one source of their artwork: the Brass Concord's is a brass cog round a red field with
// an aether flame and a crown of steam pipes; the Verdant Court's is a thorned vine wreath round a moonlit field with
// the sapling of the Heart Grove. The art is data in a 100 x 100 box (SVG's vocabulary: paths, circles, rounded rects,
// linear and radial gradients in each shape's own bounding box), and two things draw it:
//   crestMarkup(faction, size) -> SVG markup for the interface (logos.js puts it on the page as LOGO, for the lobby,
//     the Field Manual and the menu's Codex);
//   paintCrest(ctx, faction, x, y, w, h, o) -> the same art painted on a 2D canvas into the box x, y, w, h (a w != h box
//     draws it squeezed, for a cloth whose texture is stretched over a cloth of another shape: on the cloth it is round
//     again). It uses only what an OffscreenCanvas has, so the models' painted layers can call it in a worker.
// So the flags and banners on the models, the menu's flags and the interface cannot drift apart: change the art here.
// "random" (the lobby's choice) exists only as markup: a medallion with a question mark.
const TAU = Math.PI * 2;
const pt = (r, a) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
const P = (p) => `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`;
// a cog's outline: n teeth between radii ri and ro
function cog(n, ri, ro) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, s = TAU / n;
    d += `${i ? 'L' : 'M'}${P(pt(ri, a))} L${P(pt(ro, a + s * 0.12))} L${P(pt(ro, a + s * 0.42))} L${P(pt(ri, a + s * 0.54))} `;
  }
  return d + 'Z';
}
// thorns pointing out of a ring, and leaves along it
function thorns(n, r, len) {
  let d = '';
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.1; d += `M${P(pt(r - 1, a - 0.06))} L${P(pt(r + len, a + 0.05))} L${P(pt(r - 1, a + 0.08))} Z `; }
  return d;
}
function leaves(n, r) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.32, p = pt(r, a);
    out.push({ el: 'path', d: 'M0,0 C3,-3 3,-7 0,-10 C-3,-7 -3,-3 0,0 Z', fill: 'lgLeaf', tf: [+p[0].toFixed(2), +p[1].toFixed(2), +((a * 180) / Math.PI + 90).toFixed(2)] });
  }
  return out;
}
const brassRect = (x, y, w, h) => ({ el: 'rect', x, y, w, h, rx: 1, fill: 'lgBrass', stroke: '#3a2410', sw: 0.8 });
// gradients: [kind, geometry in the shape's box (linear x1 y1 x2 y2, radial cx cy r), stops]
const GRAD = {
  lgBrass: ['linear', [0, 0, 1, 1], [[0, '#fbe3a6'], [0.45, '#c9953f'], [1, '#6b4518']]],
  lgRed: ['radial', [0.5, 0.4, 0.6], [[0, '#b8402c'], [1, '#4a120c']]],
  lgAeth: ['radial', [0.5, 0.65, 0.5], [[0, '#e8fbff'], [0.5, '#7cc8ff'], [1, '#2a6aa8']]],
  lgNight: ['radial', [0.5, 0.35, 0.65], [[0, '#2e5a3a'], [1, '#0c1d14']]],
  lgBark: ['linear', [0, 0, 1, 1], [[0, '#b7a06a'], [1, '#4a3a1e']]],
  lgLeaf: ['linear', [0, 0, 0, 1], [[0, '#b9f08a'], [1, '#2f7a36']]],
};
export const CREST_ART = {
  concord: [
    { el: 'path', d: cog(16, 40, 48), fill: 'lgBrass', stroke: '#3a2410', sw: 1.2 },
    { el: 'circle', cx: 50, cy: 50, r: 34, fill: 'lgRed', stroke: '#3a2410', sw: 2 },
    { el: 'circle', cx: 50, cy: 50, r: 30.5, stroke: '#e8c27a', sw: 1, dash: [1.5, 3.2] },
    brassRect(31, 22, 5, 16), brassRect(47.5, 17, 5, 18), brassRect(64, 22, 5, 16),
    brassRect(29.5, 20, 8, 3), brassRect(46, 15, 8, 3), brassRect(62.5, 20, 8, 3),
    { el: 'path', d: 'M27,38 H73 L69,45 H31 Z', fill: 'lgBrass', stroke: '#3a2410', sw: 0.8 },
    { el: 'path', d: 'M50,47 C58,56 60,63 56,70 C53,75 47,75 44,70 C40,63 42,56 50,47 Z', fill: 'lgAeth', stroke: '#bfe8ff', sw: 0.8 },
    { el: 'path', d: 'M50,58 C53,62 54,66 51.5,69 C49.5,70.5 47.5,68.5 48,66 C48.5,63 49.5,61 50,58 Z', fill: '#fff', op: 0.8 },
    ...[[30, 62], [70, 62], [36, 74], [64, 74]].map(([cx, cy]) => ({ el: 'circle', cx, cy, r: 1.6, fill: '#e8c27a' })),
  ],
  court: [
    { el: 'path', d: thorns(14, 41, 7), fill: '#3c2c16' },
    { el: 'circle', cx: 50, cy: 50, r: 41, stroke: 'lgBark', sw: 6 },
    { el: 'circle', cx: 50, cy: 50, r: 41, stroke: '#2a1e0e', sw: 1, dash: [7, 5] },
    ...leaves(10, 41),
    { el: 'circle', cx: 50, cy: 50, r: 35, fill: 'lgNight', stroke: '#1a2e1c', sw: 1.5 },
    { el: 'path', d: 'M58,19 A12,12 0 1 0 70,35 A9.5,9.5 0 1 1 58,19 Z', fill: '#f4ecc8', op: 0.95 },
    ...[[34, 28, 0.9], [40, 22, 0.7], [29, 40, 0.6], [72, 48, 0.7]].map(([cx, cy, r]) => ({ el: 'circle', cx, cy, r, fill: '#d8f7ff' })),
    { el: 'path', d: 'M48,80 C48,70 47,62 49,54 C45,50 39,48 34,49 M49,57 C55,52 61,51 66,53 M49,64 C53,62 57,62 60,64', stroke: 'lgBark', sw: 3, cap: 'round' },
    { el: 'path', d: 'M44,81 C47,79 53,79 56,81 L58,84 H42 Z', fill: '#4a3a1e' },
    ...['M49,54 C44,46 45,38 50,32 C55,38 56,46 49,54 Z', 'M34,49 C28,47 25,42 26,37 C32,38 36,42 34,49 Z',
      'M66,53 C72,51 75,46 74,41 C68,42 64,46 66,53 Z', 'M60,64 C65,64 68,60 68,56 C63,56 60,60 60,64 Z'].map((d) => ({ el: 'path', d, fill: 'lgLeaf', stroke: '#173d1c', sw: 0.6 })),
    ...[[50, 40, 1.2], [30, 42, 1], [70, 46, 1]].map(([cx, cy, r]) => ({ el: 'circle', cx, cy, r, fill: '#e8ff9a' })),
  ],
};
// how far out each crest reaches from the centre of its box (the cog's teeth; the thorns' tips), for a backing or a margin
export const CREST_R = { concord: 48, court: 48 };
const RANDOM = `
    <circle cx="50" cy="50" r="44" fill="#1d1813" stroke="#8a7350" stroke-width="4"/>
    <path d="M50,6 A44,44 0 0 1 50,94" fill="none" stroke="#3f9d4b" stroke-width="4"/><path d="M50,94 A44,44 0 0 1 50,6" fill="none" stroke="#c0392b" stroke-width="4"/>
    <text x="50" y="66" text-anchor="middle" font-family="Georgia, serif" font-size="46" font-weight="bold" fill="#e8c27a">?</text>`;

// ---------------------------------------------------------------- SVG
const isGrad = (p) => p && p[0] !== '#';
function svgArt(fac, id) {
  const art = CREST_ART[fac], used = new Set();
  for (const e of art) for (const p of [e.fill, e.stroke]) if (isGrad(p)) used.add(p);
  let defs = '';
  for (const g of used) {
    const [kind, q, stops] = GRAD[g], st = stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
    defs += kind === 'linear' ? `<linearGradient id="${g}${id}" x1="${q[0]}" y1="${q[1]}" x2="${q[2]}" y2="${q[3]}">${st}</linearGradient>`
      : `<radialGradient id="${g}${id}" cx="${q[0]}" cy="${q[1]}" r="${q[2]}">${st}</radialGradient>`;
  }
  const paint = (p) => (isGrad(p) ? `url(#${p}${id})` : p);
  let body = '';
  for (const e of art) {
    let a = e.el === 'path' ? `d="${e.d}"` : e.el === 'circle' ? `cx="${e.cx}" cy="${e.cy}" r="${e.r}"` : `x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.rx || 0}"`;
    a += ` fill="${e.fill ? paint(e.fill) : 'none'}"`;
    if (e.stroke) a += ` stroke="${paint(e.stroke)}" stroke-width="${e.sw}"`;
    if (e.dash) a += ` stroke-dasharray="${e.dash.join(' ')}"`;
    if (e.cap) a += ` stroke-linecap="${e.cap}"`;
    if (e.op != null) a += ` opacity="${e.op}"`;
    if (e.tf) a += ` transform="translate(${e.tf[0]},${e.tf[1]}) rotate(${e.tf[2]})"`;
    body += `<${e.el} ${a}/>`;
  }
  return `<defs>${defs}</defs>${body}`;
}
// gradient ids are shared by every copy on the page; each copy gets its own suffix so a hidden one can't blank another
let nMark = 0;
export function crestMarkup(fac, size = 28) {
  const art = CREST_ART[fac] ? svgArt(fac, 'L' + nMark++) : RANDOM, cls = CREST_ART[fac] ? fac : 'random';
  return `<svg class="logo ${cls}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${art}</svg>`;
}

// ---------------------------------------------------------------- canvas
// A path's commands (the art uses absolute M L H V C A Z only) as a list, for its Path2D and its bounding box.
function parsePath(d) {
  const out = [], re = /([MLHVCAZ])([^MLHVCAZ]*)/g; let m;
  while ((m = re.exec(d))) out.push([m[1], (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number)]);
  return out;
}
// the tight box of a path (a cubic's extremes where its derivative is zero), as SVG measures an objectBoundingBox
function pathBox(d) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, cx = 0, cy = 0;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  const cubicEx = (a, b, c, e) => {   // roots of the derivative of a cubic Bezier in one coordinate, within 0..1
    const A = -a + 3 * b - 3 * c + e, B = 2 * (a - 2 * b + c), C = b - a, r = [];
    if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-9) r.push(-C / B); } else { const q = B * B - 4 * A * C; if (q >= 0) { const s = Math.sqrt(q); r.push((-B + s) / (2 * A), (-B - s) / (2 * A)); } }
    return r.filter((t) => t > 0 && t < 1);
  };
  const bez = (t, a, b, c, e) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e; };
  for (const [c, n] of parsePath(d)) {
    if (c === 'M' || c === 'L') for (let i = 0; i < n.length; i += 2) add(cx = n[i], cy = n[i + 1]);
    else if (c === 'H') add(cx = n[0], cy); else if (c === 'V') add(cx, cy = n[0]);
    else if (c === 'C') for (let i = 0; i < n.length; i += 6) {
      const xs = [cx, n[i], n[i + 2], n[i + 4]], ys = [cy, n[i + 1], n[i + 3], n[i + 5]];
      add(xs[3], ys[3]);
      for (const t of cubicEx(...xs)) x0 = Math.min(x0, bez(t, ...xs)), x1 = Math.max(x1, bez(t, ...xs));
      for (const t of cubicEx(...ys)) y0 = Math.min(y0, bez(t, ...ys)), y1 = Math.max(y1, bez(t, ...ys));
      cx = xs[3]; cy = ys[3];
    } else if (c === 'A') add(cx = n[5], cy = n[6]);   // (an arc's own bulge is left out: no arc in the art takes a gradient)
  }
  return [x0, y0, x1 - x0, y1 - y0];
}
const boxOf = (e) => (e.el === 'circle' ? [e.cx - e.r, e.cy - e.r, 2 * e.r, 2 * e.r] : e.el === 'rect' ? [e.x, e.y, e.w, e.h] : pathBox(e.d));
function shapeOf(e) {
  const p = new Path2D();
  if (e.el === 'circle') p.arc(e.cx, e.cy, e.r, 0, TAU);
  else if (e.el === 'rect') {
    const r = Math.min(e.rx || 0, e.w / 2, e.h / 2), { x, y, w, h } = e;
    p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r); p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath();
  } else return new Path2D(e.d);
  return p;
}
// a linear gradient given in a w x h box, as one in the art's own space: SVG maps the box's unit square onto the shape's
// box, so the gradient's bands keep the slant they have in the unit square (not square to the line between its ends)
function linearIn(ctx, q, [bx, by, bw, bh]) {
  const dx = q[2] - q[0], dy = q[3] - q[1], L = dx * dx + dy * dy || 1, vx = dx / (L * bw), vy = dy / (L * bh), vv = vx * vx + vy * vy || 1;
  const sx = bx + q[0] * bw, sy = by + q[1] * bh;
  return ctx.createLinearGradient(sx, sy, sx + vx / vv, sy + vy / vv);
}
// paint one element's fill or stroke with a gradient (radial ones in a box that is not square are drawn stretched with
// the box, clipped to the shape, as SVG draws them)
function gradPaint(ctx, e, shape, key, mask) {
  const p = e[key];
  if (mask) { ctx.fillStyle = ctx.strokeStyle = mask; return key === 'fill' ? ctx.fill(shape) : ctx.stroke(shape); }
  if (!isGrad(p)) { if (key === 'fill') { ctx.fillStyle = p; ctx.fill(shape); } else { ctx.strokeStyle = p; ctx.stroke(shape); } return; }
  const [kind, q, stops] = GRAD[p], b = boxOf(e);
  const addStops = (g) => { for (const [o, c] of stops) g.addColorStop(o, c); return g; };
  if (kind === 'linear') { const g = addStops(linearIn(ctx, q, b)); if (key === 'fill') { ctx.fillStyle = g; ctx.fill(shape); } else { ctx.strokeStyle = g; ctx.stroke(shape); } return; }
  if (key === 'fill' && Math.abs(b[2] - b[3]) > 1e-6) {
    ctx.save(); ctx.clip(shape); ctx.transform(b[2], 0, 0, b[3], b[0], b[1]);
    ctx.fillStyle = addStops(ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[2])); ctx.fillRect(0, 0, 1, 1); ctx.restore(); return;
  }
  const cx = b[0] + q[0] * b[2], cy = b[1] + q[1] * b[3], g = addStops(ctx.createRadialGradient(cx, cy, 0, cx, cy, q[2] * b[2]));
  if (key === 'fill') { ctx.fillStyle = g; ctx.fill(shape); } else { ctx.strokeStyle = g; ctx.stroke(shape); }
}
// paintCrest(ctx, faction, x, y, w, h, o): the crest's art into the box (x, y, w, h). o.mask: a colour to paint every
// shape in instead (the crest's silhouette, for a team mask or a shadow). The canvas's state is left as it was.
export function paintCrest(ctx, fac, x, y, w, h, o = {}) {
  const art = CREST_ART[fac]; if (!art) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 100, h / 100);
  ctx.lineJoin = 'miter'; ctx.miterLimit = 4;
  for (const e of art) {
    const shape = shapeOf(e);
    ctx.save();
    if (e.tf) { ctx.translate(e.tf[0], e.tf[1]); ctx.rotate((e.tf[2] * Math.PI) / 180); }
    if (e.op != null && !o.mask) ctx.globalAlpha = e.op;
    if (e.fill) gradPaint(ctx, e, shape, 'fill', o.mask);
    if (e.stroke) {
      ctx.lineWidth = e.sw; ctx.lineCap = e.cap || 'butt'; ctx.setLineDash(e.dash && !o.mask ? e.dash : []);
      gradPaint(ctx, e, shape, 'stroke', o.mask);
    }
    ctx.restore();
  }
  ctx.restore();
}
