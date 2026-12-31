// The prop registry: what each natural or neutral prop looks like. scenery.js places, instances, chunks and culls
// props from the map, and asks this registry for the meshes of a kind:
//   getProp(kind, { theme, variant, lod, seed }) -> [{ geometry, material, castShadow, depthMaterial, cutout, wind }]
//   (plus .lights: [{ pos, color, intensity, distance }] in prop space for props that glow)
// Every entry is a static merged mesh, drawn with one InstancedMesh per (chunk, entry). The builders are the
// environment art's (view3d/env, see its README); register(kind, fn) replaces one.
//
// Kinds and their variants (lod 0 near, 1 at the game camera, 2 far: trees are then two-triangle impostors):
//   tree     variant = species * 4 + v: species 0..12 as the 2D painter numbers them (render.js CROWN, env/trees.js
//            SPECIES_BY_NUMBER), v one of 4 shapes
//   under    undergrowth: variant = index into UNDER * 4 + v (bush, fern, grass, reeds, ...)
//   rock     variant = index into ROCKS * 4 + v (boulder, outcrop, scree, ...); 'cliff' likewise into CLIFFKIT
//   coal     variant = depletion stage 0 (full) .. 3 (worked out); 2 x 1 tiles, long side along x, centred
//   vent     variant = layout 0..2; 3 x 3 tiles, centred
//   bridges  one of a kind: buildBridge(material, theme, span, width, lod, rise) along x, deck top at y = 0.15, banks y = -rise
//   rails    one of a kind: railTrack(points, theme, lod) along a polyline of [x, z] tiles
import { FAMILIES, build, ENV, LOD_DIST } from './env/index.js';
import { SPECIES_BY_NUMBER } from './env/trees.js';
import { track } from './env/built.js';
import * as K from './kit.js';

export const UNDER = Object.keys(FAMILIES.undergrowth.meta.kinds);
export const ROCKS = ['boulder', 'outcrop', 'scree', 'standing', 'ring', 'pinnacle', 'basalt', 'crag'];
export const CLIFFKIT = ['ledge', 'cap', 'face', 'skirt'];
export { ENV, LOD_DIST, K, SPECIES_BY_NUMBER };
// does a kind of a family belong in a theme (env meta: themes absent = everywhere)
export function fits(family, kind, theme) { const m = FAMILIES[family].meta.kinds[kind]; return !!m && (!m.themes || m.themes.includes(theme)); }

let renderer = null;                           // (tree impostors are baked on the game's renderer)
export function setRenderer(r) { renderer = r; }

const builders = new Map(), cache = new Map();
export function register(kind, fn) { builders.set(kind, fn); for (const k of [...cache.keys()]) if (k.startsWith(kind + '|')) cache.delete(k); }
export function getProp(kind, o = {}) {
  const key = [kind, o.theme, o.variant | 0, o.lod | 0, o.seed | 0].join('|');
  if (!cache.has(key)) { const fn = builders.get(kind); cache.set(key, fn ? fn(K, o) : []); }
  return cache.get(key);
}
// every part built so far (index.js warmUp: each material drawn once, instanced and merged, before the clock)
export function builtParts() { const out = []; for (const parts of cache.values()) for (const p of parts) out.push(p); return out; }
export function isBuilt(kind, o = {}) { return cache.has([kind, o.theme, o.variant | 0, o.lod | 0, o.seed | 0].join('|')); }
export function hasProp(kind) { return builders.has(kind); }
export function buildProp(kind, o = {}) { const fn = builders.get(kind); return fn ? fn(K, o) : []; }

const lod3 = (l) => Math.max(0, Math.min(2, l | 0));
register('tree', (K, { theme, variant = 0, lod = 0, seed = 1 }) => {
  const kind = SPECIES_BY_NUMBER[Math.floor(variant / 4)] || 'broadleaf';
  return build('trees', { kind, variant: variant % 4, lod: lod3(lod), theme, seed, renderer });
});
register('under', (K, { theme, variant = 0, lod = 0, seed = 1 }) => build('undergrowth', { kind: UNDER[Math.floor(variant / 4)] || 'bush', variant: variant % 4, lod: lod3(lod), theme, seed }));
register('rock', (K, { theme, variant = 0, lod = 0, seed = 1 }) => build('rocks', { kind: ROCKS[Math.floor(variant / 4)] || 'boulder', variant: variant % 4, lod: lod3(lod), theme, seed }));
register('cliff', (K, { theme, variant = 0, lod = 0, seed = 1 }) => build('rocks', { kind: CLIFFKIT[Math.floor(variant / 4)] || 'skirt', variant: variant % 4, lod: lod3(lod), theme, seed }));
register('coal', (K, { theme, variant = 0, lod = 0 }) => build('resources', { kind: 'coal', variant, lod: lod3(lod), theme }));
register('vent', (K, { theme, variant = 0, lod = 0 }) => build('resources', { kind: 'vent', variant, lod: lod3(lod), theme }));
const BRIDGE_KIND = { wood: 'bridge_wood', stone: 'bridge_stone', iron: 'bridge_iron' };
// (sides: for each flank, z < 0 then z > 0, the stretch [x0, x1] along the span its parapet runs, or null for none: a
// flank with the bank beside it over part of the span gets its parapet only over the water: terrain.js)
export function buildBridge(material, theme, span, width, lod = 0, rise = 0, water, sides) {
  return build('built', { kind: BRIDGE_KIND[material] || 'bridge_stone', theme, span, width, rise, water, sides, lod: lod3(lod), seed: Math.round(span * 10 + width) });
}
export function railTrack(points, theme, lod = 1) { return track(points, { theme, lod }); }

// What an entry asks of the mesh that draws it: leaves cut out (and swaying) in the shadow map too (depthMaterial),
// and kept out of the occlusion pass's own normal render (cutout: noAO).
export function dress(mesh, part) {
  mesh.castShadow = part.castShadow !== false; mesh.receiveShadow = true;
  if (part.depthMaterial) mesh.customDepthMaterial = part.depthMaterial;
  if (part.cutout) mesh.userData.noAO = true;
  return mesh;
}
