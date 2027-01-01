// Materials of the Court parts: the kit's descriptors (K.M.custom) on the Court's own detail layers (court_tex.js
// lay()). Hue lives in vertex colours (Batch.add's `color`; the bake multiplies them into the descriptor's colour),
// so most materials are white over a neutral detail layer; metals, glows and feathers carry their own colour.
// The owner's colour is the descriptor's `team` (F2: dye on cloth, shingles, cord and hide; blossom; tinted crystal):
// the rig desaturates it a little and wears it where the occlusion is.
//
// Everything alpha-tested (leaves, feathers, fur locks, ferns, moss fringes, runes, sigils) is alpha: 'cutout' and
// so drawn in the kind's second draw call. Nothing here is 'blend' (a third call): the hornet's wing blur and the
// lantern halo are left to FX (K.light) instead.
import { lay } from './court_tex.js';
import { paintCrest } from './crest.js';

const cache = new WeakMap();
function crestLayer(K) {
  return K.layer('court.crest', { alpha: true, albedo: (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.49, 0, Math.PI * 2); ctx.fillStyle = '#e6dcc0'; ctx.fill();
    ctx.lineWidth = S * 0.012; ctx.strokeStyle = '#4a3a22'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.482, 0, Math.PI * 2); ctx.stroke();
    paintCrest(ctx, 'court', S * 0.05, S * 0.05, S * 0.9, S * 0.9);
  } });
}
export function mats(K) {
  if (cache.has(K)) return cache.get(K);
  const C = (name, o) => K.M.custom(Object.assign({ name: 'court.' + name, color: 0xffffff }, o));
  const L = (n) => lay(K, n);
  const card = (name, layer, o = {}) => C(name, Object.assign({ layer: L(layer), alpha: 'cutout', side: 'double', rough: 0.85, grime: 0, ao: 0.6 }, o));
  const M = {
    // ---- wood
    // bark by species: 'oak' (default), 'pine', 'birch', 'yew'; rep: detail repeats per unit of the sweep's uv
    bark: (sp = 'oak', rep = [1, 1]) => (sp = sp === 'dead' || sp === 'moon' ? 'oak' : sp === 'silver' ? 'birch' : sp, C('bark_' + sp, { layer: L('bark_' + sp), bump: 5, rough: 0.95, rep })),
    // the growth cocoon's husk: root bark over packed loam, two-sided (a peeled petal shows its inside), its seams warm
    // with the barest glow (next to none by day, a faint ember at night)
    husk: (rep = [2, 3]) => C('husk', { color: 0xa08a5c, layer: L('bark_yew'), bump: 3, rough: 1, rep, side: 'double', emissive: 0xc0703a, glow: 0, night: 0.025 }),
    // worked living wood, grain along v
    wood: (rep = [1, 1]) => C('wood', { layer: L('grain'), bump: 1.2, rough: 0.75, rep }),
    // polished yew or ash for bows and hafts
    polished: (rep = [1, 4]) => C('polished', { layer: L('grain'), bump: 0.4, rough: 0.45, rep }),
    horn: () => C('horn', { rough: 0.4, layer: 'rough', bump: 0.3 }),
    bone: () => C('bone', { rough: 0.55, layer: 'rough', bump: 0.6 }),
    // ---- ground
    moss: (rep = [1, 1]) => C('moss', { layer: L('fur'), bump: 3, rough: 1, rep, grime: 0.4, sheen: 0.35 }),
    earth: (rep = [4, 4]) => C('earth', { layer: L('rock'), bump: 2, rough: 1, rep }),
    rock: (rep = 1) => C('rock', { layer: L('rock'), bump: 3, rough: 0.92, rep: [rep, rep] }),
    // moonstone: pale blue-white, fine grained, a soft polish on carved faces
    moonstone: () => C('moonstone', { layer: L('rock'), bump: 0.6, rough: 0.42, rep: [0.5, 0.5], grime: 0.3 }),
    // ---- craft
    leather: (rep = 2) => C('leather', { layer: L('leather'), bump: 1.2, rough: 0.72, rep: [rep, rep] }),
    linen: (rep = 4) => C('linen', { layer: L('cloth'), bump: 0.8, rough: 0.95, rep: [rep, rep], side: 'double', sheen: 0.3 }),
    cord: () => C('cord', { layer: L('cloth'), rough: 0.95, rep: [1, 6] }),
    wattle: (rep = [1, 1]) => C('wattle', { layer: L('wattle'), bump: 4, rough: 0.9, rep }),
    thatch: (rep = [1, 1]) => C('thatch', { layer: L('thatch'), bump: 4, rough: 1, rep, side: 'double' }),
    daub: () => C('daub', { layer: L('rock'), bump: 2, rough: 1, rep: [2, 2] }),
    lamella: (rep = [1, 1]) => C('lamella', { layer: L('lamella'), bump: 2, rough: 0.6, rep }),
    // ---- metal (the Court's only two)
    moonsilver: () => C('moonsilver', { color: 0xd4dae2, metal: 1, rough: 0.24, layer: 'metal', bump: 0.25, grime: 0.3 }),
    gold: () => C('gold', { color: 0xd2ad5a, metal: 1, rough: 0.38, layer: 'metal', bump: 0.2, grime: 0.3 }),
    // ---- the owner's colour
    // dye(kind): 'cloth' | 'shingle' | 'hide' | 'cord' | 'roof'; amount: how much of it (F2: dyes are the owner's colour)
    // (dyed things keep a little of the owner's colour at night, a faint glow in its hue, so yellow does not go olive)
    dye: (kind = 'cloth', rep, amount = 1) => {
      if (kind === 'shingle') return C('dyeShingle', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: amount, layer: L('grain'), rough: 0.7, side: 'double', rep: rep || [1, 1] });
      if (kind === 'hide') return C('dyeHide', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: amount, layer: L('leather'), bump: 1, rough: 0.8, rep: rep || [2, 2] });
      if (kind === 'cord') return C('dyeCord', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: amount, layer: L('cloth'), rough: 0.95, rep: rep || [1, 6] });
      if (kind === 'roof') return C('dyeRoof', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: amount, layer: L('shingle'), bump: 3, rough: 0.75, side: 'double', rep: rep || [1, 1] });
      return C('dye', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: amount, layer: L('cloth'), bump: 0.8, rough: 0.92, side: 'double', rep: rep || [4, 4], sheen: 0.3 });
    },
    // team blossom: petals in the owner's colour, a faint glow at night
    blossom: (amount = 0.85) => card('blossom', 'blossom', { team: amount, rough: 0.7, emissive: 0xfff0e8, glow: 0.02, night: 0.25 }),
    // ---- cards
    leaf: (sp = 'broad', color = 0xffffff) => card('leaf_' + sp, 'leaf_' + sp, { color, rough: sp === 'violet' ? 0.55 : 0.75 }),
    fern: () => card('fern', 'fern', { rough: 0.8 }),
    mossCard: () => card('mossCard', 'moss', { rough: 1, sheen: 0.35 }),
    litter: () => card('litter', 'litter', { rough: 0.95 }),
    // feathers: the painted atlas in its own colours; { grey: true } the same atlas in grey, for a tint of any colour;
    // { team: amount } grey feathers dyed in the owner's colour (the layer's team mask is the feathers' coverage)
    feather: (o = {}) => (o.grey || o.team
      ? card('featherG' + (o.team ? 'T' + o.team : ''), 'featherG', { rough: 0.78, bump: 0.6, ao: 0.8, team: o.team || 0, sheen: 0.15 })
      : card('feather', 'feather', { rough: 0.78, bump: 0.6, ao: 0.8, sheen: 0.15 })),
    tuft: () => card('tuft', 'tuft', { rough: 1, bump: 0.8, ao: 0.3, grime: 0.1, sheen: 0.5 }),
    // shell fur: layer k of four density layers (court_tex shellPaint)
    shell: (k, rep = [8, 12]) => card('shell' + k, 'shell' + k, { rough: 1, ao: 0.3, grime: 0.1, rep, sheen: 0.5 }),
    moth: () => card('moth', 'moth', { rough: 0.9 }),
    // a hornet's wing: clear, veined; the beat's blur is left to FX
    hornet: () => card('hornet', 'hornet', { rough: 0.2, ao: 0 }),
    membrane: () => C('membrane', { layer: L('membrane'), bump: 1.5, rough: 0.7, side: 'double' }),
    // ---- coats
    // body fur: hair painted along the surface's v (the loft's path) with its bump; rough, no shine but the velvet sheen.
    // rep: detail tiles round and along (keep the hairs 0.02-0.04 tiles long on a wolf)
    // (little baked occlusion: the shells over it would black it out, since the occlusion rays hit them)
    fur: (rep = [3, 6]) => C('fur', { layer: L('fur'), bump: 3, rough: 1, rep, ao: 0.4, grime: 0.15, sheen: 0.5 }),
    skin: () => C('skin', { rough: 0.62, layer: L('leather'), bump: 0.25, rep: [6, 6] }),
    hair: (rep = [2, 2]) => C('hair', { layer: L('fur'), bump: 2, rough: 0.55, rep }),
    // ---- light (night-driven by the rig)
    glow: (color, day = 1, night = 3, o = {}) => K.M.glow(color, day, Object.assign({ night }, o)),
    // a lantern bead: warm glass with its own light (the halo is a K.light)
    bead: (color) => K.M.glow(color, 0.6, { night: 3.2, color: 0x2a2014, rough: 0.15 }),
    // carved runes: dark by day, lit at night; a cutout decal on the stone
    rune: (color, day = 0.35, night = 2.6) => card('rune', 'rune', { color: 0x000000, emissive: color, glow: day, night, rough: 0.6, ao: 0 }),
    sigil: (color = 0xf0e6c8) => card('sigil', 'sigil', { color, rough: 0.8 }),
    // the Court's crest (crest.js, the same art as the interface's) painted on a pale linen roundel with a dark seam:
    // a round card for banners, its own colours (the roundel parts it from the owner's colour on any player's cloth)
    crest: () => C('crest', { layer: crestLayer(K), alpha: 'cutout', side: 'double', rough: 0.9, grime: 0, ao: 0.6 }),
    // crystal: faceted, lit from within (team: 0..1 of the owner's colour)
    crystal: (color, team = 0) => C('crystal', { color, team, rough: 0.08, emissive: color, glow: 0.3, night: 1.6, flat: true, grime: 0, ao: 0.3 }),
  };
  cache.set(K, M);
  return M;
}
