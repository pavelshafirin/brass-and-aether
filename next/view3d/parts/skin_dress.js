// The Concord's dress painted on one skin (view3d/parts/skin_figure.js; DESIGN.md section 9): one painter for every
// uniform, driven by a spec, the faces (a kind's own and the variants every kind shares), the hats cut to the head,
// and the cloth's hang (skin_figure's drape) that goes with the dress.
//
//   import * as SD from '../parts/skin_dress.js';
//   const DR = SD.dress({ ...spec });                   the painter and the cloth for figure({ cloth: DR.cloth, swell: DR.swell })
//   SF.skin(K, FG, lod, { name, paint: DR.paint })
//   SD.faces(K, FG, lod, kind)                          the face variants (shells over the face, shared layers)
//   meta.variants = SD.variants(kind)
//   SD.kepi(K, FG, lod) / SD.helmet(K, FG, lod, o)     hats; SD.headRing(FG, y) the head's section for one's own
//
// Every place is the base's at rest (tiles, the 0.61 figure, facing +z): the same for every kind, whatever its
// preset, so the heights below hold for all of them. spec (colours [r, g, b] 0..255, 'team' for the owner's colour):
//   coat: { col, collar, cuffs, hem, buttons (count, 0 none), straps (shoulder straps), rolled (sleeves rolled to the
//           elbow over a shirt of colour shirt), apron { col, top, hem } (a long apron over the front) }
//   trousers: colour; legs: { kind: 'gaiters' | 'puttees' | 'boots', top, col }; boots: colour
//   belt: colour or null; pouches: [x, ...] on the belt's front; strap: 'cross' | 'braces' | null, strapCol
//   pack: [x half-width, y0, y1] the shadow of a load on the back; face: the kind's own face (FACES)
//   cap: the height of the hat's line (its shadow), hair under it; extra(p, n, region, side, out): the kind's marks
import * as SF from './skin_figure.js';

const LM = SF.LM, EY = LM.eyeL.c[1], EX = Math.abs(LM.eyeL.c[0]), NOSE = LM.face.noseTip[0], MOUTH = LM.face.mouth ? LM.face.mouth[0] : NOSE - 0.009, CHIN = LM.face.chin[0];
export const Y = { belt: 0.338, beltW: 0.006, hem: 0.262, cuff: 0.3, collarLo: 0.504, collarHi: 0.523, gaiter: 0.118, boot: 0.048, cap: EY + 0.021, eye: EY };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const sm = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
export const gs = (d, w) => Math.exp(-(d / w) * (d / w));
export const band = (y, a, b, f = 0.002) => sm((y - a) / f) * sm((b - y) / f);
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function hash(x, y, z) { const h = Math.imul((x * 73856093) ^ (y * 19349663) ^ (z * 83492791), 2654435761); return ((h >>> 8) & 0xffff) / 65535; }
export function noise(p, f) { const q = p.map((v) => v * f), i = q.map(Math.floor), t = q.map((v, k) => sm(v - i[k])); let s = 0; for (let k = 0; k < 8; k++) { const dx = k & 1, dy = (k >> 1) & 1, dz = (k >> 2) & 1; s += hash(i[0] + dx, i[1] + dy, i[2] + dz) * (dx ? t[0] : 1 - t[0]) * (dy ? t[1] : 1 - t[1]) * (dz ? t[2] : 1 - t[2]); } return s; }
export const COL = {
  light: [214, 214, 220], navy: [40, 44, 62], cuff: [34, 40, 60], trousers: [44, 48, 62], gaiter: [92, 64, 40], puttee: [110, 100, 72], boot: [30, 26, 24],
  belt: [70, 46, 28], brass: [196, 152, 70], skin: [206, 150, 116], eye: [36, 26, 24], lip: [150, 84, 72], white: [226, 224, 214], drab: [104, 100, 70], leather: [74, 54, 38], brown: [96, 70, 46],
};

// ---- faces: a kind's own (on its page) and the variants (shells over the face, the same layers for every kind)
export const FACES = {
  moustache: { mo: 'walrus', hair: [58, 40, 30] },
  shaven: { mo: 'none', hair: [52, 38, 30], stubble: 0.12 },
  beard: { mo: 'walrus', beard: 1, hair: [70, 48, 32] },
  trim: { mo: 'trim', hair: [44, 32, 26] },
  ginger: { mo: 'trim', hair: [150, 84, 44], skin: [214, 162, 132], freckle: 1 },
  grey: { mo: 'walrus', beard: 0.7, hair: [148, 144, 138], skin: [196, 144, 114], lines: 1 },
};
const KIND_FACE = { rifleman: 'moustache', flamer: 'shaven', rocketeer: 'trim', surgeon: 'moustache', sniper: 'beard', engineer: 'beard' };
const SHELLS = ['ginger', 'grey'];
// each man gets one face (rig.js variantGroups): his kind's own twice as often as each of the others
export function variants(kind) { return SHELLS.map((s) => ({ name: 'face_' + s, group: 'face', weight: 1, none: 2 })); }
export function face(p, n, f, cap = Y.cap) {
  const [x, y, z] = p, ax = Math.abs(x), up = n[1], skin = f.skin || COL.skin;
  let c = skin, shade = 0.93 + 0.1 * up + 0.04 * n[2];
  // warm cheeks and nose, the shaven jaw a shade cooler (or the stubble darker)
  c = mix(c, [214, 132, 108], 0.35 * gs(Math.hypot(ax - 0.02, y - 0.556), 0.008) * (z > 0.02 ? 1 : 0));
  const jaw = sm((0.548 - y) / 0.008) * sm((ax - 0.012) / 0.01);
  c = mix(c, f.stubble ? mul(f.hair, 1.6) : [176, 136, 120], (f.stubble ? f.stubble * 2 : 0.3) * jaw);
  if (f.freckle) c = mix(c, [170, 96, 62], 0.35 * sm((noise(p, 1700) - 0.62) / 0.05) * gs(Math.hypot(ax - 0.016, y - 0.56), 0.012) * (z > 0.02 ? 1 : 0));
  // the hair, cropped: the back and the sides below the hat, short sideburns
  // (behind, the hairline rises from the nape toward the ears, so that it does not run down the side of the neck)
  const hair = Math.max(sm((y - 0.565) / 0.006) * sm((0.02 - z) / 0.006), sm((-0.008 - z) / 0.008) * sm((y - 0.535 - 0.5 * Math.max(0, ax - 0.008)) / 0.005),
    sm((ax - 0.036) / 0.004) * sm((0.018 - z) / 0.004) * sm((z + 0.004) / 0.004) * sm((y - 0.553) / 0.004));
  c = mix(c, mul(f.hair, 0.8 + 0.4 * noise(p, 900)), hair);
  // the hat's shadow, deepest right under its rim
  shade *= 1 - 0.42 * sm((y - (cap - 0.014)) / 0.014);
  const dx = ax - EX, dy = y - EY;
  if (z > 0.015) {
    // (a simple painted face, read at three times the game's size and close up alike: a clear dark eye under a defined
    // brow, a lighter lid line over it and a small catch-light, a mouth line with a touch of colour under it, light on
    // the cheekbone and shade under it; edges a texel or two wide, so nothing reads as a smudge)
    // the brow ridge's shadow over the eye (the sculpt's hollow does most of it)
    shade *= 1 - 0.12 * gs(dx, 0.011) * gs(dy - 0.004, 0.0045);
    // the cheekbone catching the light, the hollow under it and along the jaw a shade darker
    shade *= 1 + 0.06 * gs(ax - 0.018, 0.006) * gs(y - EY + 0.009, 0.003);
    shade *= 1 - 0.1 * gs(ax - 0.022, 0.006) * gs(y - NOSE + 0.006, 0.004);
    // the brow: a bar of the hair's colour, heavy at the inner end and tapering out, arched a little
    const bu = clamp((dx + 0.007) / 0.017), by = dy - 0.0088 - 0.0012 * Math.sin(Math.PI * bu), bt = 0.0011 - 0.0005 * bu;
    const brow = sm((bt - Math.abs(by)) / 0.0005) * sm((0.0095 - Math.abs(dx - 0.001)) / 0.0015);
    c = mix(c, mul(f.hair, 0.7), 0.9 * brow);
    if (f.lines) shade *= 1 - 0.12 * gs(dy + 0.002, 0.003) * gs(dx - 0.008, 0.003);                        // crow's feet
    // the eye: an almond, dark, its edge crisp; the lid line over it lighter; under it a hint of shadow
    const e = Math.sqrt((dx / 0.0042) ** 2 + ((dy + 0.0002) / 0.0017) ** 2);
    c = mix(c, [232, 196, 170], 0.45 * gs(dy - 0.0029, 0.0006) * sm((0.0045 - Math.abs(dx)) / 0.0015));
    shade *= 1 - 0.08 * gs(dy + 0.003, 0.001) * gs(dx, 0.004);
    c = mix(c, COL.eye, 0.95 * sm((1 - e) / 0.22));
    c = mix(c, [230, 224, 214], 0.75 * sm((0.0006 - Math.hypot(dx + 0.0009, dy - 0.0005)) / 0.0003));       // catch-light
    // the nose: its shadow underneath, the far side of its bridge
    shade *= 1 - 0.3 * gs(ax, 0.008) * gs(y - NOSE + 0.0045, 0.0028);
    shade *= 1 - 0.15 * gs(ax - 0.007, 0.004) * sm((EY - 0.004 - y) / 0.006) * sm((y - NOSE) / 0.004);
    // the beard, close and dark over the jaw and chin, its edge cut clean
    let mo = 0;
    if (f.beard) { const b = sm((NOSE - 0.006 - y) / 0.0012) * sm((z - 0.005) / 0.003) * (1 - gs(y - MOUTH + 0.001, 0.0016) * gs(ax, 0.008)); mo = Math.max(mo, f.beard * b); }
    // the moustache: a walrus drooping past the mouth's corners, or trimmed short; narrower than the jaw, edges clean
    if (f.mo !== 'none') {
      // (shaped, not a bar: a notch under the nose, full beside it, thinning and drooping toward the tips)
      const walrus = f.mo === 'walrus', W = walrus ? 0.0135 : 0.0105, u = clamp(ax / W);
      const droop = walrus ? 0.0034 * sm((u - 0.45) / 0.55) : 0.0006 * u, top = NOSE - 0.0028 - 0.0009 * gs(ax, 0.0012) - 0.0012 * u * u - droop;
      const bot = MOUTH + (walrus ? 0.0012 : 0.0022) - droop + 0.0008 * u * u;
      mo = Math.max(mo, sm((top - y) / 0.0006) * sm((y - bot) / 0.0005) * sm((W - ax) / 0.0012));
    }
    // (the hair darker at its lower edge and lighter on top, so a moustache or beard has a form, not a flat stain)
    const hc = mul(f.hair, 0.95 + 0.3 * noise(p, 1400) + 0.3 * up);
    c = mix(c, hc, mo);
    // the mouth: a dark line, a touch of colour on the lower lip, its shadow under it
    const mw = sm((0.0105 - ax) / 0.0025) * (1 - mo);
    c = mix(c, mul(COL.lip, 0.45), 0.85 * gs(y - MOUTH + 0.0004, 0.0007) * mw);
    c = mix(c, [176, 104, 92], 0.35 * gs(y - MOUTH + 0.0018, 0.001) * sm((0.008 - ax) / 0.002) * (1 - mo));
    shade *= 1 - 0.15 * gs(y - MOUTH + 0.0045, 0.002) * gs(ax, 0.008) * (1 - mo);
  }
  if (up < -0.3) shade *= 1 - 0.25 * sm((-0.3 - up) / 0.4);                                           // under the jaw
  return { c: mul(c, shade), team: 0, h: hair * 0.3 * (noise(p, 900) - 0.5) };
}
// the shells: the front of the face (brow to chin, the jaw's sides) a hair above the skin, shown by their variant bit
export function faces(K, FG, lod, kind, cap = Y.cap) {
  if (lod > 0) return;                                                    // (from LOD 1 on, the kind's own face: too small to tell)
  for (const s of SHELLS) {
    const f = FACES[s];
    SF.shell(K, FG, lod, { name: 'sf.face.' + s, variant: 'face_' + s, paint: (p, n) => face(p, n, f, cap),
      select: (p) => p[1] > 0.522 && p[1] < EY + 0.012 && p[2] > -0.004 });
  }
}

// ---- the dress
export function dress(spec) {
  const S = Object.assign({ belt: COL.belt, pouches: [], strap: null, strapCol: COL.belt, cap: Y.cap, face: 'moustache', boots: COL.boot, trousers: COL.trousers }, spec);
  const coat = Object.assign({ col: 'team', collar: COL.navy, cuffs: COL.cuff, hem: Y.hem, buttons: 5, straps: true }, spec.coat || {});
  const legs = Object.assign({ kind: 'gaiters', top: Y.gaiter, col: COL.gaiter }, spec.legs || {});
  const F0 = FACES[S.face] || FACES.moustache;
  const colOf = (c) => (c === 'team' ? [COL.light, 1] : [c, 0]);
  const cuffTop = coat.rolled ? 0.37 : Y.cuff + 0.016, cuffLo = coat.rolled ? 0.355 : Y.cuff - 0.004;
  function paint(p, n, region, side) {
    const [x, y, z] = p, ax = Math.abs(x), up = n[1];
    let c, team = 0, h = 0, shade = 0.9 + 0.1 * up + 0.04 * n[2];
    if (region === 'head' && y > Y.collarHi + 0.002) return face(p, n, F0, S.cap);
    const sleeve = region === 'arm', rNeck = Math.hypot(x, z + 0.006);
    let cloth = 'coat';
    if (sleeve && y < cuffLo) cloth = 'skin';
    else if (sleeve && y < cuffTop) cloth = coat.rolled ? 'shirt' : 'cuff';
    else if (y > 0.5 && rNeck < 0.031 && !sleeve) cloth = coat.collar ? 'collar' : 'coat';
    else if (y > coat.hem || sleeve) cloth = 'coat';
    else if (y > legs.top) cloth = 'trousers';
    else if (y > Y.boot || legs.kind === 'boots') cloth = legs.kind === 'boots' ? 'boot' : 'legs';
    else cloth = 'boot';
    if (cloth === 'skin') { c = COL.skin; shade *= 0.95; }
    else if (cloth === 'shirt') c = coat.shirt || COL.white;
    else if (cloth === 'cuff') [c, team] = colOf(coat.cuffs || coat.col);
    else if (cloth === 'collar') [c, team] = colOf(coat.collar);
    else if (cloth === 'coat') [c, team] = colOf(coat.col);
    else if (cloth === 'trousers') [c, team] = colOf(S.trousers);
    else if (cloth === 'legs') {
      c = legs.col;
      if (legs.kind === 'gaiters' && Math.abs(Math.atan2(z, (x - 0.033 * Math.sign(x)) * Math.sign(x)) - 1.3) < 0.08 && Math.abs(((y - Y.boot) / 0.022) % 1 - 0.5) < 0.12) c = COL.brass;
      if (legs.kind === 'puttees') { shade *= 0.88 + 0.12 * sm(Math.abs(((y * 150 + Math.atan2(z, x - 0.033 * Math.sign(x)) * 0.3) % 1) - 0.5) * 4); h += 0.3; }
    } else c = S.boots;
    const coatish = cloth === 'coat' && !sleeve;
    // folds: few and large, at the waist, the elbows and the knees; the rest shaded only by its own hang
    if (coatish && y < Y.belt) { const a = Math.atan2(x, z); shade *= 0.95 + 0.05 * Math.sin(a * 5 + 1); h += 0.15 * Math.sin(a * 5 + 1); }
    if (coatish && S.belt) shade *= 1 - 0.15 * band(y, Y.belt - Y.beltW - 0.01, Y.belt - Y.beltW, 0.004);
    if (region === 'trunk' && ax > 0.055 && y > 0.43 && y < 0.5) shade *= 1 - 0.2 * sm((ax - 0.055) / 0.02) * band(y, 0.43, 0.49, 0.015);
    if (sleeve) {
      const el = gs(y - 0.384, 0.008), front = sm((z + 0.004) / 0.008);
      shade *= 1 - 0.18 * el * front; h -= 0.3 * el * front;
      if (ax < 0.07 && y > 0.43) shade *= 0.9;
    }
    if (region === 'leg') shade *= 1 - 0.15 * gs(y - 0.178, 0.01) * sm((-z + 0.002) / 0.008);
    // the edges between two cloths: a level line with a thin shadow on the lower cloth, under the upper one
    const edge = (y0, w, k) => 1 - k * sm((y - (y0 - w)) / (w * 0.5)) * sm((y0 - y) / 0.0006);
    if (cloth !== 'coat' && !sleeve && y < coat.hem) shade *= edge(coat.hem, 0.004, 0.45);
    if (region === 'leg' && y < legs.top && legs.kind !== 'boots') shade *= edge(legs.top, 0.0035, 0.5);
    if (region === 'leg' && y < Y.boot && legs.kind !== 'boots') shade *= edge(Y.boot, 0.003, 0.35);
    if (sleeve && y < cuffTop) shade *= edge(cuffTop, 0.003, 0.4);
    if (sleeve && y < cuffLo) shade *= edge(cuffLo, 0.004, 0.45);
    if (coatish && y > 0.49) shade *= 1 - 0.45 * sm((0.037 - rNeck) / 0.003) * sm((rNeck - 0.031) / 0.0006);
    // the apron, over the front from the chest down
    if (coat.apron && !sleeve && region !== 'head' && z > 0 && y < coat.apron.top && y > coat.apron.hem) {
      const w = 0.07 + (coat.apron.top - y) * 0.15, inA = sm((w - ax) / 0.004);
      if (inA > 0.5) { c = coat.apron.col; team = 0; shade = (0.9 + 0.1 * up + 0.04 * n[2]) * (0.95 + 0.05 * Math.sin(x * 300)); }
      else if (ax < w + 0.004 && cloth === 'coat') shade *= 0.75;
    }
    // the belt and its pouches, the straps, the buttons, the shoulder straps, a load's shadow on the back
    if (S.belt && !sleeve && y > Y.belt - Y.beltW && y < Y.belt + Y.beltW && ax < 0.13) {
      c = S.belt; team = 0; shade = 0.85 + 0.25 * up;
      if (z > 0.02 && ax < 0.008) { c = COL.brass; shade = 1.1; }
    }
    if (S.belt && region === 'trunk' && z > 0.0) for (const px of S.pouches) {
      if (Math.abs(x - px) < 0.016 && y > Y.belt - Y.beltW - 0.018 && y < Y.belt + Y.beltW + 0.004) {
        c = S.belt; team = 0; shade = (y > Y.belt + Y.beltW) ? 1.15 : 0.8 + 0.15 * up; if (Math.abs(x - px) > 0.014) shade *= 0.7; h += 0.5;
      }
    }
    if (region === 'trunk') {
      const lines = S.strap === 'cross' ? [[0.055, 0.5, -0.07, 0.34]] : S.strap === 'braces' ? [[0.04, 0.5, 0.04, 0.34], [-0.04, 0.5, -0.04, 0.34]] : [];
      for (const [x0, y0, x1, y1] of lines) {
        const dx = x1 - x0, dy = y1 - y0, t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), d = Math.abs((x - x0) * dy - (y - y0) * dx) / Math.hypot(dx, dy);
        if (t > -0.1 && t < 1.05 && d < 0.0065 && !(S.belt && y < Y.belt + Y.beltW && y > Y.belt - Y.beltW)) { c = S.strapCol; team = 0; shade = 0.9 + 0.2 * up; h += 0.4; }
        else if (t > -0.1 && t < 1.05 && d < 0.0095) shade *= 0.8;
      }
      if (coatish && coat.buttons && z > 0.03 && ax < 0.007) for (let i = 0; i < coat.buttons; i++) { const by = 0.488 - i * 0.03; if (Math.hypot(x, y - by) < 0.0036) { c = COL.brass; team = 0; shade = 1.15 + 6 * (y - by); h += 0.6; } }
      if (coat.straps && y > 0.49 && ax > 0.03 && ax < 0.075 && Math.abs(z + 0.004) < 0.012 && up > 0.6) { c = coat.collar || COL.navy; team = 0; shade = 1; }
      if (S.pack && z < -0.02) {
        const [hw, y0, y1] = S.pack, inx = hw - ax, iny = Math.min(y - y0, y1 - y);
        if (inx > -0.01 && iny > -0.012) shade *= 1 - 0.35 * sm((inx + 0.01) / 0.012) * sm((iny + 0.012) / 0.012);
      }
    }
    const out = { c, team, h, shade, cloth };
    if (S.extra) S.extra(p, n, region, side, out);
    out.c = mul(out.c, out.shade * (0.94 + 0.1 * noise(p, 220)));
    return { c: out.c, team: out.team, h: out.h };
  }
  // the hang that goes with it, and the steps of the same skin (collar, belt, cuffs, the legs' tops)
  const cloth = {
    tunic: { top: 0.46, belt: Y.belt, hem: coat.hem, flare: spec.flare ?? (coat.hem < 0.24 ? 0.14 : 0.1) },
    trousers: { top: 0.3, bottom: legs.kind === 'boots' ? legs.top : legs.top, bag: 0.003 },
    sleeves: { top: 0.47, bottom: cuffTop - 0.004 },
  };
  function swell(p) {
    const y = p[1], ax = Math.abs(p[0]); let d = 0;
    if (coat.collar && y > 0.49 && y < Y.collarHi + 0.002) d = Math.max(d, 0.0035 * sm((0.031 - Math.hypot(p[0], p[2] + 0.006)) / 0.002) * sm((Y.collarHi - y) / 0.003));
    if (S.belt && ax < 0.12) d = Math.max(d, 0.0018 * band(y, Y.belt - Y.beltW, Y.belt + Y.beltW, 0.0015));
    if (!coat.rolled && ax > 0.055 && y > Y.cuff - 0.01 && y < Y.cuff + 0.02) d = Math.max(d, 0.0028 * band(y, Y.cuff - 0.004, Y.cuff + 0.016, 0.002));
    if (coat.rolled && ax > 0.055 && y > 0.35 && y < 0.375) d = Math.max(d, 0.0035 * band(y, 0.355, 0.37, 0.002));
    if (y < 0.2 && legs.kind !== 'boots') d = Math.max(d, 0.0026 * band(y, legs.top - 0.02, legs.top, 0.003));
    if (y < 0.2 && legs.kind === 'boots') d = Math.max(d, 0.003 * band(y, legs.top - 0.03, legs.top, 0.002));
    return d;
  }
  return { paint, cloth, swell, face: F0, spec: S };
}

// ---- the head where a hat goes: the skin's ring at a height of the base (fitted, at rest), and the crown's top
export function headRing(FG, y0 = Y.cap) {
  const m = FG.lods[0]; let n = 0, y = 0, x1 = 0, z0 = 1, z1 = -1, top = 0;
  for (let i = 0; i < m.p0.length / 3; i++) if (m.p0[i * 3 + 1] > 0.53) top = Math.max(top, m.position[i * 3 + 1]);
  for (const { p } of SF.slice(FG, y0)) { n++; y += p[1]; x1 = Math.max(x1, Math.abs(p[0])); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  return { y: y / n, rx: x1, rz: (z1 - z0) / 2, cz: (z1 + z0) / 2, top };
}
// a tube on the head's ellipse: rings [height above y0, scale, lean forward], closed on top or not
function tube(THREE, R, y0, rings, cap, sg, g = 1.06) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, sg, rings.length - 1, !cap), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const ring = rings[Math.round((P.getY(i) + 0.5) * (rings.length - 1))];          // (y runs -0.5 at the foot to 0.5)
    P.setXYZ(i, P.getX(i) * (R.rx * g + 0.001) * ring[1], y0 + ring[0], R.cz + ring[2] + P.getZ(i) * (R.rz * g + 0.001) * ring[1]);
  }
  geo.computeVertexNormals(); return geo;
}
function peak(THREE, R, y0, sg, depth = 0.026, droop = 0.45, g = 1.06, w = 0.95) {
  const pk = new THREE.CylinderGeometry(1, 1, 0.003, sg, 1, false, -Math.PI / 2, Math.PI), P = pk.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = Math.max(0, P.getZ(i)), y = P.getY(i), zz = z * depth; P.setXYZ(i, x * (R.rx * g + 0.001) * w, y0 + y - zz * droop, R.cz + R.rz * g * 0.82 + zz); }
  pk.computeVertexNormals(); return pk;
}
const put = (K, geo, mat) => K.mesh(geo, mat, { bone: 'head', space: 'model', pos: [0, 0, 0], label: 'hat' });
// the kepi: its band on the skull at the cap line (no gap, no hair under the front), the crown leaning forward, the
// peak over the eyes, a brass badge
export function kepi(K, FG, lod, o = {}) {
  const THREE = K.THREE, M = K.M, R = headRing(FG, o.line || Y.cap), sg = lod === 0 ? 16 : lod === 1 ? 9 : 5, b0 = R.y - 0.003, bh = 0.017, ch = R.top - b0 + 0.014;
  put(K, tube(THREE, R, b0, [[0, 1, 0], [bh, 1, 0]], false, sg), M.cloth({ team: 1, rough: 0.85 }));
  put(K, tube(THREE, R, b0, [[bh - 0.001, 0.99, 0], [ch, 0.92, 0.012]], true, sg), M.cloth(o.crown || 0x1b2238, { rough: 0.9 }));
  put(K, peak(THREE, R, b0 + 0.002, sg), M.custom({ name: 'kepi.peak', color: 0x111111, rough: 0.35 }));
  if (lod === 0) K.mesh(K.ball(0.0045, 6, 4), M.brass({ rough: 0.4 }), { bone: 'head', space: 'model', pos: [0, b0 + bh * 0.5, R.cz + R.rz * 1.06 + 0.002], scale: [1, 1, 0.4], label: 'hat' });
  return R;
}
// a close leather helmet (the flame trooper's, the rocketeer's): a dome down to the cap line, ear flaps, a neck flap
// behind (o.flap), goggles pushed up on the brow (o.goggles: 'brow' | 'eyes' | false)
export function helmet(K, FG, lod, o = {}) {
  const THREE = K.THREE, M = K.M, R = headRing(FG, o.line || Y.cap - 0.004), sg = lod === 0 ? 14 : lod === 1 ? 8 : 4, b0 = R.y - 0.002, ch = R.top - b0 + 0.006;
  const leather = M.hide({ color: o.col || 0x33261d, rough: 0.55 }), dark = M.hide({ color: 0x1e1712, rough: 0.5 });
  const rings = lod === 0 ? [[0, 1.0, 0], [ch * 0.45, 1.02, 0], [ch * 0.8, 0.82, 0.002], [ch, 0.35, 0.004]] : [[0, 1.0, 0], [ch * 0.6, 0.98, 0], [ch, 0.4, 0.003]];
  put(K, tube(THREE, R, b0, rings, true, sg, 1.05), leather);
  if (o.flap !== false && lod < 2) {
    // the neck flap: the back half of a short skirt from the helmet's rim
    const geo = new THREE.CylinderGeometry(1, 1.12, 0.03, sg, 1, true, Math.PI * 0.55, Math.PI * 0.9), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * (R.rx * 1.06), b0 - 0.013 + P.getY(i), R.cz + P.getZ(i) * (R.rz * 1.06));
    geo.computeVertexNormals(); put(K, geo, M.custom({ ...leather, side: 'double' }));
  }
  if (o.goggles && lod < 2) {
    const gy = o.goggles === 'eyes' ? FG.lods[0] && eyeY(FG) : b0 + 0.012, gz = R.cz + R.rz * 1.04 + 0.004;
    for (const s of [-1, 1]) {
      K.mesh(K.cyl(0.0085, 0.0085, 0.008, lod === 0 ? 8 : 5, true), M.brass({ rough: 0.4 }), { bone: 'head', space: 'model', pos: [s * 0.013, gy, gz], rot: [Math.PI / 2 - 0.3, 0, 0], label: 'goggles' });
      if (lod === 0) K.mesh(new THREE.CircleGeometry(0.0075, 8), M.glass({ color: 0x3a2a18 }), { bone: 'head', space: 'model', pos: [s * 0.013, gy, gz + 0.0045], label: 'goggles' });
    }
    if (lod === 0) put(K, tube(THREE, R, gy - 0.003, [[0, 1.04, 0], [0.006, 1.04, 0]], false, sg), dark);
  }
  return R;
}
// the left eye's place on the fitted figure at rest (for spectacles, goggles)
export function eyeAt(FG) { return SF.headMap(FG)(SF.headSurface(FG, LM.eyeL.c)); }
function eyeY(FG) { const c = SF.slice(FG, EY, (q) => q[2] > 0.025); return c.reduce((a, { p }) => a + p[1], 0) / c.length; }

// ---- the heroic figure of a kind in its dress (DESIGN.md L2): at the game camera bulk is legibility, so each figure
// covers at least the area the older built-up models did: the rig's preset with shoulders 1.05 and the stance 1.12
// wide (humanoid.js `stance`), the head 1.22 times on it (and 1.3 times the base's, the hats fitted to it), legs
// 0.95, limbs about a third thicker than the base, hands 1.2 and feet 1.15-1.2 times
export function figure(kind, DR, o = {}) {
  const H0 = SF.presetOf(kind);
  return SF.figure({
    preset: Object.assign({ preset: kind, h: H0.h * 1.04, head: H0.head * 1.22, leg: H0.leg * 0.95, shoulder: (H0.shoulder || 1) * 1.08, stance: 1.15 }, o.preset || {}),
    girth: Object.assign({ uarm_L: 1.4, uarm_R: 1.4, farm_L: 1.34, farm_R: 1.34, thigh_L: 1.38, thigh_R: 1.38, shin_L: 1.34, shin_R: 1.34, pelvis: 1.18, spine: 1.24, chest: 1.2, neck: 1.2 }, o.girth || {}),
    scale: { head: { s: 1.3 }, hand_L: { s: 1.2 }, hand_R: { s: 1.2 }, foot_L: { a: 1.15, c: 1.2, t: [0, 0.004, 0] }, foot_R: { a: 1.15, c: 1.2, t: [0, 0.004, 0] }, toe_L: { c: 1.2, t: [0, 0.004, 0.006] }, toe_R: { c: 1.2, t: [0, 0.004, 0.006] } },
    swell: DR.swell, fist: 1, cloth: DR.cloth,
  });
}
// L1's flat black: every material the build asks for from here on
export function outline(K) { const M0 = K.M, black = () => M0.custom({ name: 'outline', color: 0x050505, rough: 1 }); K.M = new Proxy(M0, { get: (t, k) => (typeof t[k] === 'function' ? black : t[k]) }); }

// Skirts that move (coats, robes: the rig's skirt bones). humanoid.js sets each panel from where the thigh behind it
// points now, so a skirt swung as one stiff bell with the legs. Here each panel is moved late, toward where the rig had
// it a little earlier in the cycle, and its swing a little larger; a panel's lower bone (skirt_F2 / _B2, where the rig
// has one) trails the upper panel's own movement, so the hem whips after it. Only for the looping clips (the stride and
// the stand): a one-shot clip has no "earlier" before its start. Call after the rig's pose is set on the bones:
//   SD.skirtSwing(P, H, rc, phase, P0)     (H: anim/humanoid.js, rc: the rig clip's name, P0: the figure's preset)
// The turn's lag needs the engine's help: baked clips cannot know the instance is turning (see the report).
export function skirtSwing(P, H, rc, phase, P0, o = {}) {
  if (!/^(run|walk|jog|idle)/.test(rc)) return;
  const wrap = (u) => ((u % 1) + 1) % 1, lag = o.lag ?? 0.07, k = o.gain ?? 1.3;
  const A = H.pose(rc, wrap(phase - lag), P0, { seed: 0 }), Bq = H.pose(rc, wrap(phase - lag * 2.2), P0, { seed: 0 });
  let Qc = null;
  for (const n of ['skirt_F', 'skirt_B', 'skirt_L', 'skirt_R']) {
    const b = P.B[n]; if (!b || !A[n]) continue;
    Qc = Qc || b.quaternion.constructor;
    const late = new Qc(...A[n].q), q = b.quaternion.clone().slerp(late, 0.55);
    // the swing a little larger: the angle from rest times k
    const w = Math.max(-1, Math.min(1, q.w)), ang = 2 * Math.acos(Math.abs(w));
    if (ang > 1e-4) { const s = Math.sin(ang / 2), na = Math.min(ang * k, 1.4) * Math.sign(w || 1), ax = [q.x / s, q.y / s, q.z / s]; q.set(ax[0] * Math.sin(na / 2), ax[1] * Math.sin(na / 2), ax[2] * Math.sin(na / 2), Math.cos(na / 2)); }
    b.quaternion.copy(q);
  }
  // the lower bones: the upper panel's recent turn (later frame against earlier), applied again below it
  for (const [n2, n] of [['skirt_F2', 'skirt_F'], ['skirt_B2', 'skirt_B']]) {
    const b2 = P.B[n2]; if (!b2 || !A[n] || !Bq[n] || !Qc) continue;
    const d = new Qc(...Bq[n].q).invert().multiply(new Qc(...A[n].q));
    b2.quaternion.multiply(new Qc().slerp(d, o.whip ?? 0.9));
  }
}
