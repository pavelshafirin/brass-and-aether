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
//   boots: SD.figure puts them on (SF.skin draws them after the skin, LOD 0; { boots: false } in its options leaves them off)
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
  // a woman's (the Field Surgeon's, 27 Dec: "make the surgeon female"): no stubble or jaw shadow, the hair drawn back from
  // a centre parting over the ears and pinned up under the cap, darker lashes, the lips' colour fuller
  lady: { mo: 'none', hair: [66, 42, 30], skin: [218, 166, 138], lady: 1 },
};
const KIND_FACE = { rifleman: 'moustache', flamer: 'shaven', rocketeer: 'trim', surgeon: 'moustache', sniper: 'beard', engineer: 'beard' };
const SHELLS = ['ginger', 'grey'];
// each man gets one face (rig.js variantGroups): his kind's own twice as often as each of the others
export function variants(kind) { return SHELLS.map((s) => ({ name: 'face_' + s, group: 'face', weight: 1, none: 2 })); }
export function face(p, n, f, cap = Y.cap) {
  if (f.lady) return ladyFace(p, n, f, cap);
  const [x, y, z] = p, ax = Math.abs(x), up = n[1], skin = f.skin || COL.skin;
  let c = skin, shade = 0.93 + 0.1 * up + 0.04 * n[2];
  // warm cheeks and nose, the shaven jaw a shade cooler (or the stubble darker)
  c = mix(c, [214, 132, 108], (f.lady ? 0.3 : 0.35) * gs(Math.hypot(ax - 0.02, y - 0.556), 0.008) * (z > 0.02 ? 1 : 0));
  const jaw = sm((0.548 - y) / 0.008) * sm((ax - 0.012) / 0.01);
  if (!f.lady) c = mix(c, f.stubble ? mul(f.hair, 1.6) : [176, 136, 120], (f.stubble ? f.stubble * 2 : 0.3) * jaw);
  else shade *= 1 - 0.1 * jaw;                                    // [concord6] (hers: the jaw's line by a little shade)
  if (f.freckle) c = mix(c, [170, 96, 62], 0.35 * sm((noise(p, 1700) - 0.62) / 0.05) * gs(Math.hypot(ax - 0.016, y - 0.56), 0.012) * (z > 0.02 ? 1 : 0));
  // the hair, cropped: the back and the sides below the hat, short sideburns
  // (behind, the hairline rises from the nape toward the ears, so that it does not run down the side of the neck)
  let hair = Math.max(sm((y - 0.565) / 0.006) * sm((0.02 - z) / 0.006), sm((-0.008 - z) / 0.008) * sm((y - 0.535 - 0.5 * Math.max(0, ax - 0.008)) / 0.005),
    sm((ax - 0.036) / 0.004) * sm((0.018 - z) / 0.004) * sm((z + 0.004) / 0.004) * sm((y - 0.553) / 0.004));
  // (a woman's: drawn back from the brow under the cap's rim, parted in the middle, and over the tops of the ears)
  if (f.lady) hair = Math.max(hair * sm((y - 0.548) / 0.004), sm((y - (cap - 0.013 + 0.004 * Math.min(1, ax / 0.03))) / 0.002) * (1 - 0.8 * gs(x, 0.0012) * sm((z - 0.02) / 0.004)),
    sm((ax - 0.03) / 0.004) * sm((0.03 - z) / 0.004) * sm((y - 0.559) / 0.004));   // ([concord6] the lobes show under it)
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
    const bu = clamp((dx + 0.007) / 0.017), by = dy - 0.0088 - 0.0012 * Math.sin(Math.PI * bu), bt = (0.0011 - 0.0005 * bu) * (f.lady ? 0.85 : 1);
    const brow = sm((bt - Math.abs(by)) / 0.0005) * sm((0.0095 - Math.abs(dx - 0.001)) / 0.0015);
    c = mix(c, mul(f.hair, 0.7), 0.9 * brow);
    if (f.lines) shade *= 1 - 0.12 * gs(dy + 0.002, 0.003) * gs(dx - 0.008, 0.003);                        // crow's feet
    // the eye: an almond, dark, its edge crisp; the lid line over it lighter; under it a hint of shadow
    const e = Math.sqrt((dx / 0.0042) ** 2 + ((dy + 0.0002) / 0.0017) ** 2);
    c = mix(c, [232, 196, 170], 0.45 * gs(dy - 0.0029, 0.0006) * sm((0.0045 - Math.abs(dx)) / 0.0015));
    shade *= 1 - 0.08 * gs(dy + 0.003, 0.001) * gs(dx, 0.004);
    c = mix(c, COL.eye, 0.95 * sm((1 - e) / 0.22));
    if (f.lady) c = mix(c, [40, 26, 22], 0.85 * gs(dy - 0.0019, 0.0007) * sm((0.0052 - Math.abs(dx + 0.0005)) / 0.0012));   // the lashes
    // [concord6] hers, finer: the lid's crease over the eye, a lash flick at the outer corner
    if (f.lady) { shade *= 1 - 0.16 * gs(dy - 0.0043 - 0.0006 * Math.cos(dx / 0.005), 0.0007) * gs(dx, 0.0045); c = mix(c, [40, 26, 22], 0.7 * gs(dx - 0.0052, 0.0009) * gs(dy - 0.0024 - 0.25 * (dx - 0.0045), 0.0006)); }
    c = mix(c, [230, 224, 214], 0.75 * sm((0.0006 - Math.hypot(dx + 0.0009, dy - 0.0005)) / 0.0003));       // catch-light
    // the nose: its shadow underneath, the far side of its bridge
    shade *= 1 - 0.3 * gs(ax, 0.008) * gs(y - NOSE + 0.0045, 0.0028);
    shade *= 1 - 0.15 * gs(ax - 0.007, 0.004) * sm((EY - 0.004 - y) / 0.006) * sm((y - NOSE) / 0.004);
    // [concord6] hers: light down the bridge, the nostrils' wings
    if (f.lady) { shade *= 1 + 0.09 * gs(x, 0.0022) * gs(y - 0.5655, 0.005); c = mix(c, [120, 70, 60], 0.45 * gs(ax - 0.0038, 0.0011) * gs(y - NOSE + 0.0033, 0.0009)); }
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
    c = mix(c, f.lady ? [184, 92, 88] : [176, 104, 92], (f.lady ? 0.6 : 0.35) * gs(y - MOUTH + 0.0018, 0.001) * sm((0.008 - ax) / 0.002) * (1 - mo));
    shade *= 1 - 0.15 * gs(y - MOUTH + 0.0045, 0.002) * gs(ax, 0.008) * (1 - mo);
    // [concord6] hers: the upper lip's colour, a bow in the middle
    if (f.lady) c = mix(c, [168, 82, 80], 0.5 * gs(y - MOUTH - 0.0011 + 0.0005 * gs(ax - 0.0025, 0.0015), 0.0008) * sm((0.0072 - ax) / 0.0018));
  }
  if (up < -0.3) shade *= 1 - 0.25 * sm((-0.3 - up) / 0.4);                                           // under the jaw
  return { c: mul(c, shade), team: 0, h: hair * 0.3 * (noise(p, 900) - 0.5) };
}
// A woman's face (the Field Surgeon's), painted for the face page of its own (skin_figure.js FACE PAGE: about 4,800
// texels a tile across, 6,300 up; an eye some 40 by 16 texels) and modelled by her sculpt (models/surgeon.js FACE).
// 30 Dec, the owner: "the face looks a bit too round and undetailed"; the earlier paint, made for the head's island,
// was smudges at this size, and its shadow under the nose and round the mouth read as a moustache and stubble. So:
// clean skin with gentle form shading only (the geometry and the sun do the rest; nothing dark under the nose or round
// the mouth and chin), eyes with whites, an iris, a pupil and a catch-light under an upper lash line and a lid's
// crease, slim arched brows, the nose drawn by light down its bridge and soft wings and nostrils, lips with their own
// shape and colour, a blush along the cheekbone, and the hair drawn back from a centre parting over the tops of the
// ears in strands with a sheen, up into the knot under the cap's back (a mesh, the model's).
// Features are in base space about the landmarks; every edge is soft over a quarter of a texel's worth or more.
const LIP = { s: 0.5505, u: 0.5532, l: 0.5476, w: 0.0088 };        // the lips' parting, upper and lower edges, half width
export function ladyFace(p, n, f, cap = Y.cap) {
  const [x, y, z] = p, ax = Math.abs(x), up = n[1], fr = sm((z - 0.006) / 0.012);   // fr: on the front of the head
  // (the skin's paint depends on the place only, not on the normal: under the jaw the head's island holds the jaw's
  //  underside and the neck behind it at the same texels, and a shade by the normal drew the one's edges on the other;
  //  the light on the model shades the forms)
  let c = f.skin || COL.skin, shade = 0.98;
  // skin: a faint warmth and grain
  c = mix(c, [226, 168, 144], 0.25 * (noise(p, 2600) - 0.5));
  // under the jaw and the neck below it a little darker, by height (the jaw's underside and the neck share it)
  shade *= 1 - 0.1 * sm((0.5365 - y) / 0.005);
  // ---- form shading, soft and light
  const sx = x >= 0 ? 1 : -1, dx = ax - EX, dy = y - EY;
  shade *= 1 + 0.05 * gs(ax, 0.014) * gs(y - 0.5835, 0.005) * fr;                                 // the forehead's light
  shade *= 1 - 0.09 * gs(dx + 0.0005, 0.0075) * gs(dy - 0.0028, 0.0032) * fr;                       // under the brow's ridge
  shade *= 1 + 0.07 * gs(x, 0.0017) * band(y, 0.5605, 0.5712, 0.0025) * fr;                       // light down the nose's bridge
  shade *= 1 + 0.05 * gs(Math.hypot(x, y - 0.5594), 0.0016) * fr;                                // its tip
  shade *= 1 - 0.07 * gs(ax - 0.0056, 0.0022) * band(y, 0.5590, 0.5705, 0.002) * fr;              // its sides
  shade *= 1 + 0.05 * gs(ax - 0.0195, 0.006) * gs(y - 0.5650, 0.0028) * fr;                       // the cheekbones' light
  shade *= 1 - 0.05 * gs(ax - 0.0185, 0.006) * gs(y - 0.5555, 0.0035) * fr;                       // under them, a little
  shade *= 1 - 0.07 * gs(x, 0.0055) * gs(y - 0.5459, 0.0011) * fr;                                // under the lower lip
  shade *= 1 + 0.05 * gs(Math.hypot(x * 0.8, y - 0.5408), 0.0028) * fr;                            // the chin's light
  // ---- the cheeks' colour along the cheekbone, rising toward the temple
  c = mix(c, [228, 142, 128], 0.2 * gs(ax - 0.0195, 0.0065) * gs(y - 0.5605 - 0.35 * (ax - 0.0195), 0.0034) * fr);
  // a touch of warmth on the nose's tip and the chin
  c = mix(c, [224, 150, 130], 0.12 * (gs(Math.hypot(x, y - 0.5592), 0.002) + gs(Math.hypot(x, y - 0.5405), 0.0028)) * fr);
  // ---- the eye (each side): an almond tilted up a little to its outer corner, the white, the iris and pupil with a
  // catch-light, the upper lid's lash line with a flick out at the corner, its crease above, the lower lid's rim
  const EW = 0.0044, ty = dy - 0.045 * dx, q = clamp(1 - (dx / EW) ** 2);
  const yU = 0.0019 * Math.pow(clamp(1 - ((dx + 0.0006) / (EW + 0.0006)) ** 2), 0.7), yL = -0.0013 * Math.pow(clamp(1 - ((dx - 0.0005) / (EW + 0.0005)) ** 2), 0.9);
  if (z > 0.012 && Math.abs(dx) < 0.0095 && dy > -0.006 && dy < 0.0095) {
    c = mix(c, [206, 148, 128], 0.18 * band(ty, yU, yU + 0.0013, 0.0004) * sm((EW + 0.0006 - Math.abs(dx)) / 0.0012));   // the lid, warmer
    shade *= 1 - 0.13 * gs(ty - yU - 0.0014 - 0.0002 * q, 0.00032) * sm((EW + 0.0004 - Math.abs(dx)) / 0.0012);       // its crease
    shade *= 1 - 0.05 * gs(ty - yL + 0.0012, 0.0008) * gs(dx, 0.004);                                                    // under the eye
    const inE = sm((yU - ty) / 0.00022) * sm((ty - yL) / 0.00022) * sm((EW - Math.abs(dx)) / 0.0003);
    if (inE > 0) {
      // the white, darker toward its corners and under the lid's shadow; the iris (hazel, its rim darker, streaked),
      // the pupil, the catch-light from above toward the light (the same side on both eyes)
      let e = mul([234, 228, 222], (0.78 + 0.22 * gs(dx, 0.0032)) * (1 - 0.28 * sm((ty - yU + 0.0008) / 0.0007)));
      const ix = dx - 0.0001, iy = dy - 0.0001, r = Math.hypot(ix, iy);
      if (r < 0.0021) {
        const a = Math.atan2(iy, ix), st = 0.8 + 0.35 * noise([Math.cos(a) * 9, Math.sin(a) * 9, r * 900], 1);
        let ir = mul(mix([104, 84, 56], [70, 82, 60], sm((r - 0.0006) / 0.001)), st);
        ir = mix(ir, [44, 32, 26], sm((r - 0.0013) / 0.0004));                                            // the rim
        ir = mul(ir, 1 - 0.3 * sm((ty - yU + 0.0009) / 0.0008));                                           // the lid's shadow
        ir = mix(ir, [14, 11, 11], sm((0.00068 - r) / 0.00015));                                           // the pupil
        e = mix(e, ir, sm((0.00172 - r) / 0.00018));
      }
      e = mix(e, [250, 248, 244], sm((0.00032 - Math.hypot(x - sx * EX + 0.0006, iy - 0.0006)) / 0.00012));   // catch-light
      c = mix(c, e, inE); shade = mix([shade, 0, 0], [1, 0, 0], inE)[0];
    }
    // the lashes on the upper lid's edge, fuller outward, a flick out at the corner; the lower lid's rim and lashes
    const lw = 0.0002 + 0.00016 * sm((dx + 0.001) / 0.004);
    const lash = Math.max(gs(ty - yU - 0.00008, lw) * sm((EW + 0.0002 - Math.abs(dx)) / 0.0003),
      gs(ty - 0.00045 - 0.55 * (dx - EW + 0.0004), 0.00022) * band(dx, EW - 0.0006, EW + 0.0014, 0.0003));
    c = mix(c, [34, 24, 22], 0.92 * lash);
    c = mix(c, [214, 158, 148], 0.35 * gs(ty - yL + 0.00012, 0.00014) * sm((EW - Math.abs(dx)) / 0.0006));
    c = mix(c, [96, 70, 62], 0.35 * gs(ty - yL + 0.0003, 0.00016) * sm((EW - 0.0008 - Math.abs(dx - 0.0008)) / 0.0008));
    c = mix(c, [214, 128, 122], 0.45 * gs(Math.hypot(dx + EW - 0.0003, ty + 0.0002), 0.00035));            // the inner corner
    // the brow: slim, from a rounded inner end rising to an arch two thirds out, then tapering down
    const bu = (dx + 0.0062) / 0.0142, rise = bu < 0.64 ? sm(bu / 0.64) : 1 - 0.75 * sm((bu - 0.64) / 0.36);
    const yB = 0.0062 + 0.0018 * rise - 0.0002 * dx / 0.005, bt = 0.00058 * (1 - bu) + 0.0003 * bu;
    const brow = sm((bt - Math.abs(dy - yB)) / 0.00016) * sm(bu / 0.07) * sm((1 - bu) / 0.1);
    c = mix(c, mul(f.hair, 0.95 + 0.3 * noise([dx * 9000 + dy * 3000, dy * 1500, 2], 1)), 0.88 * brow);
  }
  // ---- the nose's wings and nostrils: a soft crease round each wing, the nostrils small and soft
  shade *= 1 - 0.1 * gs(Math.hypot(ax - 0.0046, (y - 0.5574) * 1.25) - 0.0025, 0.0004) * sm((ax - 0.0036) / 0.001) * sm((y - 0.5552) / 0.001) * fr;
  c = mix(c, [132, 80, 72], 0.4 * gs(Math.hypot((ax - 0.0031) / 1.4, y - 0.5562), 0.00036) * fr);
  // ---- the lips: the upper with its bow, the lower fuller and lighter, the parting a fine line, corners lifted a little
  const lu = clamp(ax / LIP.w), ys = LIP.s + 0.00035 * lu * lu;
  const yu = LIP.u + 0.0003 * gs(ax - 0.0022, 0.0014) - 0.0004 * gs(ax, 0.0008) - 0.0022 * Math.pow(lu, 2.5), yl = LIP.l + 0.0026 * Math.pow(clamp(ax / (LIP.w - 0.0008)), 2.4);
  const edge = sm((LIP.w - ax) / 0.0006) * fr;
  const upL = sm((yu - y) / 0.00022) * sm((y - ys) / 0.00012) * edge, loL = sm((ys - y) / 0.00012) * sm((y - yl) / 0.00025) * edge;
  if (upL + loL > 0) {
    c = mix(c, mix([184, 98, 98], [170, 88, 90], sm((y - ys) / 0.0012)), 0.8 * upL);
    c = mix(c, mul([200, 112, 108], 1 + 0.12 * gs(Math.hypot(x * 0.5, y - LIP.l - 0.0012), 0.0008)), 0.8 * loL);
  }
  shade *= 1 + 0.06 * gs(y - yu - 0.0003, 0.0003) * edge * sm((0.0045 - ax) / 0.001);                   // the upper lip's edge catches light
  c = mix(c, [112, 58, 58], 0.75 * gs(y - ys, 0.00016) * sm((LIP.w + 0.0002 - ax) / 0.0005) * fr);           // the parting
  shade *= 1 - 0.08 * gs(Math.hypot(ax - LIP.w - 0.0002, y - ys - 0.0001), 0.0006) * fr;                 // the corners
  // ---- the ears: a little warmer, the bowl darker
  if (ax > 0.026 && z < 0.014) { c = mix(c, [222, 148, 132], 0.25); shade *= 1 - 0.14 * gs(Math.hypot(y - 0.566, z + 0.001), 0.0032) * sm((ax - 0.029) / 0.002); }
  // ---- the hair: drawn back from a centre parting, lower at the temples and over the ears' tops, up from the nape at
  // the back into the knot; strands follow the way it is combed, a sheen across them, the edge a little uneven
  const yH = 0.5866 - 0.0032 * sm(ax / 0.012) - 0.0075 * sm((ax - 0.011) / 0.015);
  const yN = 0.5465 + 0.45 * Math.max(0, ax - 0.006), back = sm((-0.002 - z) / 0.008);
  const wisp = 0.0005 * (noise([ax * 2400, z * 2400, 5], 1) - 0.5);
  const hair = sm((y - (yH + (yN - yH) * back) - wisp) / 0.00045);
  if (hair > 0) {
    const sAcross = (y - yH) * (1 - back) + ax * 0.6 * back;
    const n1 = noise([sAcross * 5200, (ax + z) * 380, 0.5], 1), n2 = noise([sAcross * 14000, (ax + z) * 900, 9.5], 1);
    const st = 0.8 + 0.2 * n1 + 0.32 * (n2 - 0.5);
    let hc = mul(f.hair, st);
    hc = mix(hc, [158, 118, 88], 0.4 * gs(up - 0.45, 0.22) * (0.4 + 0.6 * n1));                           // the sheen
    const part = gs(x, 0.00045) * sm((z - 0.006) / 0.004) * sm((y - yH - 0.0006) / 0.0004);              // the parting
    hc = mix(hc, [176, 128, 108], 0.85 * part);
    c = mix(c, hc, hair);
  }
  // the cap's shadow on the forehead and the hair, close under its rim
  shade *= 1 - 0.22 * sm((y - (cap - 0.007)) / 0.007);
  return { c: mul(c, shade), team: 0, h: hair * 0.4 * (noise([(y - yH) * 2600, ax * 120, 0.5], 1) - 0.5) + 0.15 * (upL + loL) };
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
  // the collar's top: Y.collarHi, or the coat's own (coat.collarHi at the throat, coat.collarBack more at the nape: a
  // stand collar sits higher behind than in front)
  const collarTop = (p) => (coat.collarHi === undefined ? Y.collarHi : coat.collarHi + (coat.collarBack || 0) * (1 - Math.cos(Math.atan2(p[0], p[2] + 0.006))) / 2);
  function paint(p, n, region, side) {
    const [x, y, z] = p, ax = Math.abs(x), up = n[1], CH = collarTop(p);
    let c, team = 0, h = 0, shade = 0.9 + 0.1 * up + 0.04 * n[2];
    if (region === 'head' && y > CH + 0.002) return S.head ? S.head.paint(p, n) : face(p, n, F0, S.cap);   // (S.head: a designed head, face.js)
    // [faces10] (under a designed head the collar's top passes into the neck's skin over a few texels, not at one
    //  height: there the neck is the head's own grid, finely painted, and a hard line round it showed every texel's step)
    const toFace = S.head && region === 'head' ? sm((y - CH - 0.0006) / 0.0014) : 0;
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
    if (toFace > 0) { const f = S.head.paint(p, n); out.c = mix(out.c, f.c, toFace); out.team *= 1 - toFace; out.h = out.h * (1 - toFace) + (f.h || 0) * toFace; }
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
    if (coat.collar && y > 0.49 && y < collarTop(p) + 0.002) d = Math.max(d, 0.0035 * sm((0.031 - Math.hypot(p[0], p[2] + 0.006)) / 0.002) * sm((collarTop(p) - y) / 0.003));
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
// o.low: the Rifleman's, a low forage cap, its crown just clearing the head (30 Dec: an ordinary soldier, no tall hat)
export function kepi(K, FG, lod, o = {}) {
  const THREE = K.THREE, M = K.M, R = headRing(FG, o.line || Y.cap), sg = lod === 0 ? 16 : lod === 1 ? 9 : 5, b0 = R.y - 0.003, bh = o.low ? 0.014 : 0.017, ch = R.top - b0 + (o.low ? 0.006 : 0.014);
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

// ---- boots (fig22). The base's foot is bare: its forefoot a slab about a hundredth of a tile thick over modelled toes,
// some thirty corners a foot, so painted dark it read as a bare dark foot, and raising its corners into a toe box only
// made a lumpy one. So each foot wears a boot of its own: a closed form (a last with a flat sole, a toe box, an instep
// and a heel, joined smoothly to a short shaft round the ankle) laid over the skin's foot, its top just over the painted
// edge of the gaiter or the boot's leg, moved by the same bones as the skin under it (each corner takes the blended
// weights of the skin's nearest corners), and the skin's foot drawn in a little under it so no corner of it comes out
// in any pose. All in base space at rest (both feet by |x|, +x the left), carried to the fitted figure by the affine
// map that best carries the skin's own foot there.
// (fig23) The same machinery makes the Court's footwear (skin_court.js): a form is a set of numbers (SHOE below), the
// Concord's boot the first of them. w, ball: the foot's half width at the heel and what the ball adds; h, drop: the
// instep's height over the sole and how far it falls to the toe; len: the foot's middle and half length along z; cx:
// the foot's middle across (and its shift toward the ball); shaft: [x, half width, half length, z] round the ankle;
// top: the shaft's top; point: how much the width narrows toward the toe (0 a round toe); upturn: how far the toe's tip
// rises off the ground (tiles); ey: the exponent of the foot's section up and down (3, flat over the toes; lower is
// rounder); warp: rays closer toward the toe (an exponent, 1.3); rim: the top's corners on a clean ring; welt: the height over the sole line below which a face is the sole's; under: how far
// the skin's foot is drawn in under it ({ k, cx, lift }); res: the grid of rays, [around, up].
export const SHOE = {
  boot: { top: Y.boot + 0.004, w: 0.0135, ball: 0.0055, h: 0.046, drop: 0.028, len: [0.019, 0.049], cx: [0.036, 0.006], shaft: [0.034, 0.0168, 0.0175, -0.0085], point: 0, upturn: 0, welt: 0.0045, under: { k: 0.82, cx: 0.038, lift: 0.012 }, res: [9, 7] },
};
const SOLE = (z) => -0.017 + clamp((z + 0.015) / 0.07) * 0.017;          // (the sole line: the base's heel sits lower)
const BOOT_TOP = SHOE.boot.top;
// the sole line of a form: the base's, raised toward a turned toe's tip
const soleOf = (S, z) => SOLE(z) + (S.upturn ? S.upturn * clamp((z - (S.len[0] + S.len[1] - 0.026)) / 0.026) ** 2 : 0);
export function shoeSdf(S, x, y, z) {
  const ys = soleOf(S, z), T = S.top;
  // the foot: a rounded box (a superellipsoid) from the heel to the toe, fuller across the ball, lower toward the toe
  const u = clamp((z + 0.03) / 0.1), cx = S.cx[0] + S.cx[1] * sm(u * 1.6);
  const hw = (S.w + S.ball * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7) * (1 - (S.point || 0) * sm((u - 0.62) / 0.38));
  const top = ys + S.h - S.drop * sm((z - 0.0) / 0.06), cy = (ys + top) / 2, hh = (top - ys) / 2;
  const fz = (z - S.len[0]) / S.len[1], fx = (x - cx) / hw, fy = (y - cy) / hh;
  const foot = (Math.pow(Math.abs(fx), 2.6) + Math.pow(Math.abs(fy), S.ey || 3) + Math.pow(Math.abs(fz), 2.4)) ** (1 / 2.6) - 1;
  // the shaft: round the ankle, from the heel up to its top
  const [sx, sw, sl, sz] = S.shaft;
  const shaft = Math.max(Math.hypot((x - sx) / sw, (z - sz) / sl) - 1, (y - T) / 0.016, (ys - y) / 0.02);
  const k = 0.35, h = clamp(0.5 + 0.5 * (shaft - foot) / k);
  const d = shaft * (1 - h) + foot * h - k * h * (1 - h);                   // (a smooth union: the instep runs into the shaft)
  return Math.max(d, (ys - 0.0015 - y) / 0.02, (y - T) / 0.016);
}
// the skin's foot drawn in under the footwear: toward its middle below its top, fading out above it
export function underOf(S) {
  const U = S.under, T = S.top;
  return (p, wf, lod = 0) => {
    if (lod > 0) return null;
    const ax = Math.abs(p[0]), s = Math.sign(p[0]) || 1, k = U.k + (1 - U.k) * sm((p[1] - (T - 0.008)) / 0.008);
    if (k >= 0.999 || (wf <= 0.02 && p[1] > T)) return null;
    const ys = SOLE(p[2]) + U.lift, cx = U.cx;
    return [s * (cx + (ax - cx) * k), p[1] < ys ? p[1] + (ys - p[1]) * (1 - k) * 0.5 : ys + (p[1] - ys) * k, p[2]];
  };
}
export const footUnder = underOf(SHOE.boot);
// the corners of a form: a sphere about its middle, each ray out to where the form's field crosses 0
function shoeGeo(THREE, S) {
  const [cols, rows] = S.res, C = [0.0375, 0.016, 0.008], pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    // (S.warp: the rays round laid closer toward the toe, where the form turns fastest)
    const tt = 2 * i / cols - 1, ph = -Math.PI / 2 + Math.PI * j / rows, th = S.warp ? Math.PI * Math.sign(tt) * Math.abs(tt) ** S.warp : 2 * Math.PI * i / cols, d = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)];
    let a = 0, b = 0.13; for (let it = 0; it < 30; it++) { const m = (a + b) / 2; if (shoeSdf(S, C[0] + d[0] * m, C[1] + d[1] * m, C[2] + d[2] * m) < 0) a = m; else b = m; }
    const q = [C[0] + d[0] * a, C[1] + d[1] * a, C[2] + d[2] * a];
    // (S.rim: a corner on the top's cap is carried out to the shaft's edge, so that the top ends in a clean ring and no
    // corner of a kept face lies inside the leg)
    if (S.rim && q[1] > S.top - 0.0008) {
      const h = [q[0] - S.shaft[0], q[2] - S.shaft[3]], l = Math.hypot(h[0], h[1]) || 1, y = S.top - 0.0004; let lo = 0, hi = 0.05;
      for (let it = 0; it < 26; it++) { const m = (lo + hi) / 2; if (shoeSdf(S, S.shaft[0] + h[0] / l * m, y, S.shaft[3] + h[1] / l * m) < 0) lo = m; else hi = m; }
      q[0] = S.shaft[0] + h[0] / l * lo; q[1] = y; q[2] = S.shaft[3] + h[1] / l * lo;
    }
    pos.push(...q);
  }
  // (faces on the top's cap, inside the leg, are left out: no one sees them)
  // (nor the poles' slivers: at the rows next to the poles one triangle of each quad has two corners on the pole itself)
  const cap = (v) => pos[v * 3 + 1] > S.top - 0.0008, tri = (a, b, c) => { if (!(cap(a) && cap(b) && cap(c))) idx.push(a, b, c); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * (cols + 1) + i, r = q + cols + 1; if (j > 0) tri(q, r, q + 1); if (j < rows - 1) tri(q + 1, r, r + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
// a thong wound round the shaft (S.thong { turns, y0, y1, w, n }): a narrow band a hair off the form, descending as it
// goes round, so that it never crosses itself; its corners as a strip of quads, outward faces only
function thongGeo(THREE, S) {
  const T = S.thong, [sx, , , sz] = S.shaft, pos = [], idx = [], n = T.n || 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = 2 * Math.PI * T.turns * t + (T.a0 || 0), y = T.y0 + (T.y1 - T.y0) * t, d = [Math.sin(a), 0, Math.cos(a)];
    for (const dy of [T.w / 2, -T.w / 2]) {
      let lo = 0, hi = 0.06; for (let it = 0; it < 26; it++) { const m = (lo + hi) / 2; if (shoeSdf(S, sx + d[0] * m, y + dy, sz + d[2] * m) < 0) lo = m; else hi = m; }
      const r = lo + 0.0008; pos.push(sx + d[0] * r, y + dy, sz + d[2] * r);
    }
  }
  for (let i = 0; i < n; i++) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
// the affine map (least squares) that carries the skin's foot at rest from base space to the figure's model space
function footMap(m, side, top = BOOT_TOP) {
  const A = Array.from({ length: 4 }, () => Array(4).fill(0)), Bm = Array.from({ length: 4 }, () => Array(3).fill(0));
  for (let i = 0; i < m.p0.length / 3; i++) {
    const p = [m.p0[i * 3], m.p0[i * 3 + 1], m.p0[i * 3 + 2], 1]; if (p[1] > top + 0.012 || p[0] * side <= 0.012) continue;
    for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) A[r][c] += p[r] * p[c]; for (let c = 0; c < 3; c++) Bm[r][c] += p[r] * m.position[i * 3 + c]; }
  }
  // (solve A X = B by Gauss-Jordan; X is 4 x 3)
  for (let c = 0; c < 4; c++) { let pv = c; for (let r = c + 1; r < 4; r++) if (Math.abs(A[r][c]) > Math.abs(A[pv][c])) pv = r; [A[c], A[pv]] = [A[pv], A[c]]; [Bm[c], Bm[pv]] = [Bm[pv], Bm[c]];
    const f = A[c][c]; for (let k = 0; k < 4; k++) A[c][k] /= f; for (let k = 0; k < 3; k++) Bm[c][k] /= f;
    for (let r = 0; r < 4; r++) if (r !== c) { const g = A[r][c]; for (let k = 0; k < 4; k++) A[r][k] -= g * A[c][k]; for (let k = 0; k < 3; k++) Bm[r][k] -= g * Bm[c][k]; } }
  return (p) => [0, 1, 2].map((c) => p[0] * Bm[0][c] + p[1] * Bm[1][c] + p[2] * Bm[2][c] + Bm[3][c]);
}
// o: { col (the upper's colour), form (a SHOE entry, the boot by default), mats: { upper, sole, thong } (kit
// descriptors in place of the Concord's leather), outline }
export function boots(K, FG, lod, o = {}) {
  const THREE = K.THREE, m = FG.lods[Math.min(2, Math.max(0, lod))], M = K.M, S = o.form || SHOE.boot;
  // (LOD 0 only: at the game camera a foot is a few pixels and the infantry's LOD 1 budget, 1,000, has no room for them)
  if (lod >= 1) return;
  const col = o.col || COL.boot, hex = (c) => (c[0] << 16) | (c[1] << 8) | c[2], MT = o.mats || {};
  const flat = o.outline ? M.custom({ name: 'outline', color: 0x050505, rough: 1 }) : null;
  const upper = flat || MT.upper || M.custom({ name: 'boot.leather', color: hex(col), rough: 0.42, layer: 'mottle', bump: 0.6, grime: 0.6, ao: 0.6, noRim: true });
  const sole = flat || MT.sole || M.custom({ name: 'boot.sole', color: 0x3c2c20, rough: 0.9, grime: 1, ao: 0.6, noRim: true });
  const base = shoeGeo(THREE, S), P = base.attributes.position, thong = S.thong ? thongGeo(THREE, S) : null;
  for (const side of [1, -1]) {
    const map = footMap(m, side, S.top), cand = [];
    for (let i = 0; i < m.p0.length / 3; i++) if (m.p0[i * 3 + 1] < S.top + 0.02 && m.p0[i * 3] * side > 0.012) cand.push(i);
    // the weights: the skin's four nearest corners' (at rest, base space), blended by inverse square distance
    const weigh = (q, jn, wt) => {
      const nr = cand.map((i) => [i, (m.p0[i * 3] - q[0]) ** 2 + (m.p0[i * 3 + 1] - q[1]) ** 2 + (m.p0[i * 3 + 2] - q[2]) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 4);
      const acc = new Map();
      for (const [i, d2] of nr) { const w0 = 1 / (d2 + 1e-7); for (let k = 0; k < 4; k++) { const w = m.weights[i * 4 + k]; if (w > 0) acc.set(m.joints[i * 4 + k], (acc.get(m.joints[i * 4 + k]) || 0) + w * w0); } }
      const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), tot = top.reduce((t, x) => t + x[1], 0);
      for (let k = 0; k < 4; k++) { jn.push(top[k] ? top[k][0] : 0); wt.push(top[k] ? top[k][1] / tot : 0); }
    };
    const pos = [], jn = [], wt = [], soleTri = [], upTri = [];
    for (let v = 0; v < P.count; v++) { const q = [P.getX(v) * side, P.getY(v), P.getZ(v)]; pos.push(...map(q)); weigh(q, jn, wt); }
    const I = base.index.array;
    for (let t = 0; t < I.length; t += 3) {
      // (the sole: faces whose corners all lie on the sole line or just over it, a darker, rougher welt and sole)
      const low = [0, 1, 2].every((k) => { const v = I[t + k]; return P.getY(v) - soleOf(S, P.getZ(v)) < S.welt; });
      const tri = side < 0 ? [I[t], I[t + 1], I[t + 2]] : [I[t], I[t + 2], I[t + 1]];
      (low ? soleTri : upTri).push(...tri);
    }
    for (const [ix, mat] of [[upTri, upper], [soleTri, sole]]) {
      if (!ix.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
      K.skin(g, mat, { names: m.bones, index: Uint8Array.from(jn), weight: Float32Array.from(wt) }, { label: 'boots' });
    }
    if (thong) {
      const TP = thong.attributes.position, tp = [], tj = [], tw = [], ti = [];
      for (let v = 0; v < TP.count; v++) { const q = [TP.getX(v) * side, TP.getY(v), TP.getZ(v)]; tp.push(...map(q)); weigh(q, tj, tw); }
      const I2 = thong.index.array; for (let t = 0; t < I2.length; t += 3) ti.push(...(side < 0 ? [I2[t], I2[t + 2], I2[t + 1]] : [I2[t], I2[t + 1], I2[t + 2]]));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); g.setIndex(ti); g.computeVertexNormals();
      K.skin(g, flat || MT.thong || upper, { names: m.bones, index: Uint8Array.from(tj), weight: Float32Array.from(tw) }, { label: 'boots.thong' });
    }
  }
}
// what a figure needs to wear a form: the skin's foot drawn in (SF.figure's morph), the corners under it (FG.hidden)
export function wear(S) { return { morph: underOf(S), hidden: (p) => p[1] < S.top - 0.006 && Math.abs(p[0]) > 0.01 }; }

// ---- the heroic figure of a kind in its dress (DESIGN.md L2): at the game camera bulk is legibility, so each figure
// covers at least the area the older built-up models did: the rig's preset with shoulders 1.05 and the stance 1.12
// wide (humanoid.js `stance`), the head 1.22 times on it (and 1.3 times the base's, the hats fitted to it), legs
// 0.95, limbs about a third thicker than the base, hands 1.2 and feet 1.15-1.2 times
export function figure(kind, DR, o = {}) {
  const H0 = SF.presetOf(kind);
  const FG = SF.figure({
    preset: Object.assign({ preset: kind, h: H0.h * 1.04, head: H0.head * 1.22, leg: H0.leg * 0.95, shoulder: (H0.shoulder || 1) * 1.08, stance: 1.15 }, o.preset || {}),
    girth: Object.assign({ uarm_L: 1.4, uarm_R: 1.4, farm_L: 1.34, farm_R: 1.34, thigh_L: 1.38, thigh_R: 1.38, shin_L: 1.34, shin_R: 1.34, pelvis: 1.18, spine: 1.24, chest: 1.2, neck: 1.2 }, o.girth || {}),
    scale: { head: { s: 1.3 }, hand_L: { s: 1.2 }, hand_R: { s: 1.2 }, foot_L: { a: 1.15, c: 1.2, t: [0, 0.004, 0] }, foot_R: { a: 1.15, c: 1.2, t: [0, 0.004, 0] }, toe_L: { c: 1.2, t: [0, 0.004, 0.006] }, toe_R: { c: 1.2, t: [0, 0.004, 0.006] } },
    swell: DR.swell, fist: 1, cloth: DR.cloth, build: o.build, morph: o.boots === false ? null : footUnder,
    fey: o.fey, sculpt: o.sculpt, headRes: o.headRes,          // [concord6] a face's own modelling (the Surgeon's)
    // [faces8] a designed head (face.js, the dress's `head`): its form, its hair's mass, its mesh
    face: DR.spec.head || undefined, hair: DR.spec.head ? DR.spec.head.hair : undefined,
    facePage: DR.spec.head ? DR.spec.head.page : o.facePage,                                        // the face on a page of its own at LOD 0 (skin_figure.js FACE PAGE)
  });
  SF.FIGURES.set(kind, { FG, DR });
  // (the boots go on with the skin: SF.skin calls each of FG.addOns after it)
  if (o.boots !== false) { FG.addOns = [(K, F, lod, so) => boots(K, F, lod, { col: DR.spec.boots, outline: so.outline })];
    // (the skin's foot inside the boot, below its top by a little more than the skin's own corners lie apart there)
    FG.hidden = wear(SHOE.boot).hidden; }
  return FG;
}
// L1's flat black: every material the build asks for from here on
// ([court6] mark: the capes (court_hunt.js hunterCape) in flat magenta on the black figure, for measuring how much of
// the shoulders they cover: viewer.html opts={"outline":2})
export function outline(K, mark = false) { const M0 = K.M, black = () => M0.custom({ name: 'outline', color: 0x050505, rough: 1 }); K.M = new Proxy(M0, { get: (t, k) => (typeof t[k] === 'function' ? black : t[k]) }); if (mark) K._capeMark = M0.custom({ name: 'capemark', color: 0xff00ff, rough: 1 }); }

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
