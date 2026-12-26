# view3d/env: the environment props

Every natural and neutral thing on a map, as static props for instancing: trees, undergrowth, rock, the two
resources, and built things nobody owns (bridges, the railway, fences, ruins, lamp posts, relics). One module per
family; three.js r180 through `kit.js` (the only import of the shared kit: repoint it there).

Look at them in `gallery.html` (served from the repo root: `view3d/env/gallery.html?family=trees&theme=snow`; a
forest test with 300 trees and their undergrowth from the game camera or at eye level, LOD by distance) and from the
command line with `node dev/env3d.js sheets|lod|forest|all` (contact sheets per theme and LOD, LOD comparisons at
the real switch distances and 1080p pixel size, the forest's triangles, draw calls and frame time).

## API

```js
import { FAMILIES, build, ENV, LOD_DIST, countTris } from './view3d/env/index.js';
const parts = build('trees', { kind: 'oak', variant: 2, lod: 1, theme: 'autumn', seed: 1, renderer });
// parts: [{ geometry, material, castShadow, wind, depthMaterial, cutout }], plus parts.lights for lit props
```

* `FAMILIES[f].meta.kinds`: `{ kind: { name, variants, themes?, size?, lift? } }`. `themes` lists where the kind
  belongs (absent: everywhere); `size` is the footprint in tiles for big things; `lift` is how far below the banks a
  bridge reaches.
* `build(family, { kind, variant, lod, theme, seed, renderer })`, cached per argument set. One entry per material,
  all parts of one material merged, so a prop is 1 to 6 draw calls; make one `InstancedMesh` per entry.
  `renderer` is only needed for tree LOD 2 (the impostor is baked on it; without one a private renderer is made).
* Units: 1 = one tile (32 map px), y up, the prop's foot (or a resource's footprint centre) at the origin.
* Per entry: `castShadow` (false for glow and vapour); `depthMaterial` (set it as the mesh's `customDepthMaterial`:
  it sways with the wind and cuts out leaves in the shadow map); `cutout: true` for alpha-cut and transparent
  materials: **set `mesh.userData.noAO = true` on those** (the GTAO pass of `view3d_demo/stage.js` draws depth and
  normals without alpha and would print black squares for every leaf card).
* `parts.lights`: `[{ pos, color, intensity, distance }]` in prop space (vents, lamp posts): WORLD places point lights
  at dusk and night (one per prop near the camera, or one for a group).
* `ENV`: shared uniforms. Set `ENV.uTime.value` (seconds) and `ENV.uNight.value` (0 day .. 1 night) every frame;
  `ENV.uWindDir` / `ENV.uWindStr` for the weather. Night drives every glow (vent cracks and crystals, lamp glass,
  volcanic ember seams): emissive = base x mix(day, night, uNight).
* `track(points, { theme, lod, deck })` (from `built.js`): ballast, sleepers and rails along a polyline of `[x, z]`
  tiles, on the ground or on a bridge deck at height `deck`. Same numbers as `R.rails`.
* `LOD_DIST = [16, 42]`: camera distance (tiles) where LOD 0 gives way to 1 and 1 to 2. At the game camera (55
  degrees down, about 25 tiles away) nearly everything on screen is LOD 1; LOD 0 is for zooming in.

## Loading (`prepare.js`)

Building a theme's props on the page costs 7 to 24 seconds (painting leaf, bark and ground atlases, baking tree
impostors). Do it once per map, before `scenery.js` asks for props:

```js
import { prepare } from './view3d/env/prepare.js';
const st = await prepare(theme, { renderer, lods: [1, 2], maxTex: { high: 1024, medium: 512, low: 256 }[tier],
  onProgress: (k) => bar(k) });                       // then build() returns the prepared props
```

The game's map build (`view3d/index.js`) wants exactly this, just before `scenery.prebuild` (`lods: [1, 2]`: LOD 0 is
for zooming in and is built when first needed, its textures already there). `maxTex` caps every texture's side for
the tier's graphics memory (a cut-out drops its top mips, the rest is box-filtered). `envMemory()` (from `index.js`)
says what the environment holds: textures by kind and the prepared geometry, in MB.

* Geometry is built, atlases painted (OffscreenCanvas) and impostors baked (a WebGL renderer on an OffscreenCanvas)
  in a pool of module workers (`worker.js`, which loads the ES modules itself: workers have no import map). The
  page only makes the three.js objects and uploads the textures (`renderer.initTexture`).
* Textures are taken, in order, from memory, from IndexedDB (`ba-env-props`, keyed by key and a hash of `tex.js`,
  `trees.js` and `common.js`, so a change to a painter or a tree invalidates them), from `baked/` (when
  `baked/manifest.json` exists and its version matches), and only then painted or baked. Whatever was made is put in
  IndexedDB.
* `node dev/env3d.js prebake` writes every theme's atlases and impostors to `baked/` (painted colour as JPEG,
  impostors and every alpha as PNG; about 10 MB for all five themes). Rerun it after changing a painter or a tree;
  a stale `baked/` is ignored by version, not used wrongly.
* At most four workers by default (the game's terrain and model workers run at the same time); `workers: n` to
  choose.
* `node dev/env3d.js prepare --themes temperate --modes cold,cache,files` times the three paths;
  `node dev/env3d.js load` times the old main-thread way.

## Draw calls

* Far levels have fewer variants (a tree's LOD 2 has two per species): key instanced meshes by the array `build()`
  returns, not by the variant asked for, and the variants that share a build share a mesh.
* `impostorBatch(key, parts)` (from `index.js`): every impostor of a theme in one material (the views of all species
  stacked in one atlas), so all far trees are one draw call and one shadow call. `B.mesh(n)` gives an InstancedMesh
  for n trees and `mesh.put(i, matrix, part)` places one, `part` being the impostor entry of its LOD 2 build.
  `forest.js` shows the whole pattern.
* Low plants (grass, flowers, fern, mushrooms, reeds, drifts) cast no shadow at LOD 1 and 2.

## The elders (the Court's old forest)

Four giant species in `trees.js` (form `giant`): `elder_buttress` (a fluted column on plank buttresses, a crown
nine tiles across), `elder_split` (two or three stems out of one fused bole, a cleft between them), `elder_leaning`
(leaning hard, roots torn up behind, a weeping crown) and `elder_ghost` (dead, bleached white, twisted, limbs snapped
off). 14 to 21 tiles tall, the trunk two to four tiles across, moss hanging in veils, creepers. Two variants each,
three LODs like every tree (the far one an impostor at 160 px a view). Their meta says `rare: true`: they are left out
of a theme's ordinary set and of `prepare` unless asked (`themeItems(theme, { rare: true })` or `items`). Look at
them beside a Heart Grove and Riflemen in `giants.html` (`node dev/env3d.js giants`).

## Shader needs (all in `common.js` `envMat`, a patch on MeshStandardMaterial)

* **wind**: vertex sway from attribute `aWind` (x: sway in tiles, y: leaf flutter); phase from the instance's
  position, so instanced trees do not sway in step. Shader only, nothing on the CPU.
* **snow**: white on upward faces by the theme's snow amount (`snowUniform(theme)`, 0..1), ragged by noise.
* **tri**: world-space triplanar colour and bump (rock, masonry): needs no UVs, holds at any scale and stretch, and
  makes a cliff and its fallen boulders share one grain. **strata**: bands across world height on top of it. WORLD's
  cliffs should use `rockMat(theme, { strata: true })` from `rocks.js` so the cliff kit matches its terrain.
* **imp**: the tree impostor (LOD 2): one quad turned to the eye showing the nearest of 8 views baked at 50 degrees
  elevation (albedo and object-space normals, so it is lit like the tree), dithered between neighbouring views.
* **glow**: emissive raised at night.
* Foliage uses alpha-to-coverage (`antialias: true` or MSAA render targets keep its edges soft).

## Budgets (triangles, measured by `node dev/env3d.js sheets`)

| | LOD 0 | LOD 1 | LOD 2 |
|---|---|---|---|
| trees | 450-5,700 (cap 6,000) | 200-700 | 2 (impostor) |
| undergrowth | 40-900 | 20-300 | 10-100 |
| rocks | 300-2,400 | about half | about a fifth |
| resources | coal 540-1,560, vent 4,900-5,100 | coal 300-560, vent 1,000-1,050 | 140-240 |
| built | bridges 500-1,700, small things 50-2,000 | about half | about a fifth |

## Props per theme (the spec)

Trees follow the 2D game's species (`SPECIES_BY_NUMBER` in `trees.js` maps render.js `CROWN` numbers 0-12 to kinds).

| | temperate | autumn | snow | desert | volcanic |
|---|---|---|---|---|---|
| trees | lime (broadleaf), oak, birch, willow, cherry in blossom, Scots pine, spruce | oak in autumn, crimson ashwood, lime, birch, bare tree, pine | snow-laden spruce, spruce, bare tree, bare birch | date palm, umbrella thorn, bare (dead) tree | charred snag (ember seams), crimson ashwood |
| undergrowth | bush, ferns, tall grass, reeds, wild flowers, toadstools, log, stump | russet bush, bracken, grass, reeds, toadstools, log, stump | bare bush with snow, dry grass, snow drift, ice slabs, log, stump | grey scrub, dry grass, reeds (oasis), cactus (saguaro, barrel), stump | ash-grey scrub, dry grass, charred log and stump |
| rock | boulder, outcrop, scree, standing stones, stone ring, pinnacle, cliff kit | as temperate | grey granite, icy crag, standing stones, ring, cliff kit | red sandstone: boulder, outcrop, pinnacle, standing stone, cliff kit | basalt columns, dark boulders, scree, cliff kit |
| resources | coal seam (4 stages), aether vent (3 layouts) | same | same, snow on top | same, sandstone | same, basalt |
| built | timber trestle or stone arch bridge, fences (rail, picket, drystone), milestone, signpost, cairn, ruins, lamp posts, cog, pipe, cart wheel | + bones | iron girder or stone bridge, railway, tunnel portal (co-op Nightrail Junction), + bones | stone arch bridge, railway and tunnel (co-op Bellwether Pass), bones | iron girder bridge, bones |

Kinds by family:

* **trees**: `broadleaf oak autumn_oak birch willow blossom crimson thorn bare snag spruce snow_spruce pine palm`,
  4 variants each. Recursive branching inside a crown envelope, real bark per species (painted colour and bump),
  leaf cards from a painted atlas (sprigs close up, clumps at LOD 1), roots, moss and ivy.
* **undergrowth**: `bush fern grass reeds flowers mushrooms log stump drift ice cactus`.
* **rocks**: `boulder outcrop scree standing ring pinnacle basalt crag` and the cliff kit `ledge cap face skirt`
  (unit pieces two tiles long along x: WORLD scales and repeats them along its cliff lines). Also exports
  `chunk()` (a fractured rock) and `rockMat()`.
* **resources**: `coal` (variant = depletion stage: 0 full, 1 two thirds, 2 a third, 3 worked out; 2 x 1 tiles,
  long side along x), `vent` (3 x 3 tiles, luminous vapour animated in the shader).
* **built**: `bridge_wood bridge_stone bridge_iron` (`o.span`, `o.width` in tiles; deck top 0.15, river bed -1.3,
  iron trusses 1.0 clear above the deck), `rail` (straight, curve, on a deck), `tunnel` (bore 1.5 x 1.4),
  `fence` (rail, picket, drystone wall), `milestone`, `ruin`, `lamp` (standing, leaning, fallen), `cog pipe wheel bones`.

## Known gaps

* Theme palettes are graded per kind; a full side-by-side grading pass against WORLD's terrain is still to do.
* Bridges are fixed pieces for a straight crossing; slanted crossings need WORLD to rotate them (the maps' bridges
  are all straight segments).
