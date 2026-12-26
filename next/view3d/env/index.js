// The environment props: one module per family, all with the same build(K, { kind, lod, seed, theme, variant })
// returning [{ geometry, material, castShadow, wind, depthMaterial }]. See README.md for the list per theme.
import * as trees from './trees.js';
import * as undergrowth from './undergrowth.js';
import * as rocks from './rocks.js';
import * as resources from './resources.js';
import * as built from './built.js';
import { ENV, THEMES, countTris, resetMats, impostorBatch } from './common.js';
import { dropPlaceholders, painted } from './tex.js';
export { ENV, THEMES, countTris, impostorBatch };
export const FAMILIES = { trees, undergrowth, rocks, resources, built };
export { LOD_DIST } from './lod.js';
// props made ready by prepare.js (in workers), by family and build options
export const PREPARED = new Map();
export const preparedKey = (family, o) => [family, o.kind, o.variant || 0, o.lod === undefined ? 1 : o.lod, o.theme || 'temperate', o.seed === undefined ? 1 : o.seed, o.span || 0, o.width || 0].join('|');
// (a tree's far level has two shapes per species, so variants 2 and 3 find 0 and 1's)
const farKey = (family, o) => family === 'trees' && (o.lod | 0) >= 2 && (o.variant | 0) >= 2 ? Object.assign({}, o, { variant: o.variant % 2 }) : o;
export function build(family, o) { return PREPARED.get(preparedKey(family, farKey(family, o))) || FAMILIES[family].build(null, o); }

// forget everything built (a worker switching between naming textures and using real ones)
export function resetAll() { for (const F of Object.values(FAMILIES)) F.reset(); resetMats(); dropPlaceholders(); }

// What the environment holds for the graphics card, in MB: every texture painted, decoded or baked (all are uploaded
// at loading, used or not), by kind (bark, leaf, impostor, ground...), and the geometry of the props prepared.
export function envMemory() {
  const MB = 1 / 1048576, by = {}, items = [];
  for (const t of painted()) {
    const w = t.image.width, h = t.image.height, mips = t.mipmaps && t.mipmaps.length ? t.mipmaps.reduce((a, m) => a + m.width * m.height, 0) / (w * h) : (t.generateMipmaps === false ? 1 : 4 / 3);
    const b = w * h * 4 * mips * MB, k = String(t.userData.key || t.name || '?'), g = k.startsWith('imp:') ? 'impostors' : k.split(/[:#.]/)[0];
    by[g] = (by[g] || 0) + b; items.push([k, +b.toFixed(2), w + 'x' + h]);
  }
  let geo = 0; const seen = new Set();
  for (const parts of PREPARED.values()) for (const p of parts) { if (seen.has(p.geometry)) continue; seen.add(p.geometry); for (const a of Object.values(p.geometry.attributes)) geo += a.array.byteLength; if (p.geometry.index) geo += p.geometry.index.array.byteLength; }
  items.sort((a, b) => b[1] - a[1]);
  const tex = Object.values(by).reduce((a, b) => a + b, 0);
  for (const k in by) by[k] = +by[k].toFixed(1);
  return { textures: +tex.toFixed(1), geometry: +(geo * MB).toFixed(1), by, top: items.slice(0, 15) };
}
