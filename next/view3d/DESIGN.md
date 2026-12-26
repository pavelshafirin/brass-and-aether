# Brass & Aether in 3D: architecture and design code

This is the contract for everyone building the 3D game (branch `next`). Read it all before touching `view3d/`.
The 3D look demo that started this is kept in `view3d_demo/` as reference: its kit, lighting stage, four models,
scenery and film tool worked and were liked for their look, but its models are far too heavy to field by the
hundred and its animals move stiffly. This document says how the real thing differs.

## 1. What we are building

* The game drawn in real 3D with three.js (r180, WebGL2, vendored, no build step), as a third view beside the
  top-down and oblique 2D views, which stay as the fallback for machines without a capable GPU. The simulation, the
  commands, the HUD (DOM), the minimap and the sounds are unchanged: this is a view, like `oblique/`.
* The owner's bar: **realistic, well-made detail that makes sense** (moving parts visibly do a job, structures look
  buildable, animals move like animals), **polished**, and able to run a big battle on machines a little weaker than
  the development one (a GTX 1080).

### Performance targets (measure, do not guess)

| Tier | Machine it is for | What is on | Target |
|---|---|---|---|
| High | GTX 1070 / 1080 class and up | 4096 shadow map, ambient occlusion, bloom, full grass and props, LOD by distance | 60 fps at 1080p with 300 units and 60 buildings in view |
| Medium (default when unsure) | GTX 1050 / laptop GPUs / recent integrated | 2048 shadows, no ambient occlusion (baked vertex occlusion carries it), bloom, half grass, LOD pushed one step | 60 fps at 1080p, same battle |
| Low | old integrated | 1024 shadows or blob shadows, no post-processing, no grass, LOD pushed two steps, pixel ratio 0.75 | 30+ fps |

Budgets that follow from this, per frame at the default game zoom: at most about **1.5 million triangles** and
**400 draw calls** in the main pass on High (the shadow pass about half again, drawn with the next-coarser LOD).

## 2. Architecture

```
game.js (classic script) ── a few marked hooks ──► window.V3  (view3d/index.js, an ES module loaded on demand)
view3d/index.js    entry: V3.init / V3.frame / V3.pick / V3.resize / quality tiers / on-off      [WORLD]
view3d/stage.js    renderer, sun and shadows, sky, tone mapping, post-processing, quality tiers   [WORLD]
view3d/terrain.js  the map as a mesh: levels, cliffs, ramps, water, bridges, ground painting, fog  [WORLD]
view3d/camera.js   the RTS camera and the screen <-> ground mapping the client's input needs       [WORLD]
view3d/overlay.js  selection rings, health bars, rally lines, placement ghosts, range circles      [WORLD]
view3d/fx.js       shots, shells, explosions, spell effects, smoke, wrecks, decals                 [FX]
view3d/kit.js      model kit: palette, material descriptors, textures, geometry helpers            [RIG]
view3d/rig.js      instanced rigs: one draw call per kind and LOD, baked animation clips           [RIG]
view3d/actors.js   the roster: snapshot entities -> instances, clips, LOD, culling                 [RIG]
view3d/models/     one file per unit or building kind, plus shared rigs (humanoid, quadruped...)   [ART]
view3d/viewer.html one model on a plain stage; dev/shot3d.js takes its pictures                    [RIG]
```

Owners in brackets: only the owner edits a file. Ask through the lead for a change elsewhere.

**The seam.** `actors.js` exports `makeActors(stage, { heightAt })` returning
`{ sync(ents, now), update(now, dt, camera), preload(kinds), stats(), dispose() }`. `ents` is the client's own
entity list (what `game.js` already interpolates each frame: `x`, `y` in map pixels, `face`, `kind`, `owner`, flags,
`fireT` and the rest; see how `oblique/view.js` derives a pose from it). World units are **tiles**: x east, z south
(map y), y up; `heightAt(x, z)` is the ground's height in tiles. A model faces **+z** at `face` = south.

## 3. How a model becomes cheap: the pipeline

A model is written the way the demo's were (code, with the kit), but it does not hand the engine a tree of meshes.
It hands over **parts bound to bones, at three levels of detail, and pose functions**; the engine does the rest:

1. **One draw call per kind and LOD.** Every part of a model is merged into one geometry. Materials are not
   separate draw calls: the kit's material calls (`M.brass()`, `M.paint()`, `M.bark()`...) return *descriptors* that
   the bake writes into per-vertex attributes (base colour, roughness, metalness, emissive, team-colour mask, which
   tiling detail texture) and one shared shader reads them. Tiling detail textures live in one texture array.
2. **Instancing.** All units of a kind and LOD are one `InstancedMesh`. Per instance: position, facing, team
   colour, clip A, clip B, blend, phase, aim yaw, a few free parameters.
3. **Animation is baked.** Pose functions are pure functions (`pose(clip, phase) -> bone transforms`). At load the
   engine samples each clip into a bone-matrix texture; in play the vertex shader skins from that texture, so an
   animated unit costs the CPU nothing. Aim (turrets, torsos) is a per-instance yaw applied to flagged bones.
4. **Level of detail is authored, not decimated.** `build(K, { lod })` is called with `lod` 0, 1, 2. The author
   drops small parts and lowers segment counts as `lod` rises (procedural models make this one `if`). LOD 0 is for
   close zoom, LOD 1 is what the default game camera shows, LOD 2 is far zoom and the shadow of LOD 1.
5. **Occlusion and grime are baked** into vertex colours at bake time, so a model reads well with post-processing off.

### Triangle budgets (per instance)

| Class | Examples | LOD 0 | LOD 1 (the one that matters) | LOD 2 |
|---|---|---|---|---|
| Infantry, small creatures | Rifleman, Archer, Sprig, Mite | 4,000 | 1,000 | 300 |
| Medium units | Walker, Wolf, Boar, Spider, Gyro | 9,000 | 2,500 | 700 |
| Large units | Ironclad, Behemoth, Dreadnought, bosses | 16,000 | 5,000 | 1,500 |
| Buildings, size 1-2 | towers, Tenement | 14,000 | 4,000 | 1,200 |
| Buildings, size 3-4 | Barracks, Foundry, Heart Grove | 30,000 | 8,000 | 2,500 |
| Bosses | Landship, Elder Dragon (Colossus a quarter more) | 24,000 | 8,000 | 2,500 |
| Buildings, size 6-8 | Bellwether Keep, Colossus Gantry | 45,000 | 14,000 | 4,000 |

Leaf cards, smoke and glow sprites are counted. A model over budget is sent back.

## 4. The design code (how things must look)

**Scale.** One unit is one tile. The simulation's `radius` (tiles, `data.json`) is the collision circle and the
model must respect it: everything that touches the ground or forms the body fits within **1.1 x radius** of the
centre (tails, barrels, wings, banners may reach a little past). Heights: infantry 0.65-0.72 (a Rifleman is 0.70);
a Dire Wolf (radius 0.4) is 0.85 long nose to rump and 0.48 at the shoulder; a Steam Walker (0.55) stands 1.45 to
the hull top; an Ironclad (1.1) is 2.2 long and 1.2 tall. A building of `size` n fills at most n - 0.3 tiles
square, its bulk no taller than 0.65 x n (2.8 at most) so units behind it stay visible; chimneys, masts and tree
crowns may rise higher but stay slim or see-through.

**Drawn size.** Author every model to the scale rule exactly. The engine draws units (not buildings) larger or
smaller than authored by a draw scale per kind, from a short table by class in `view3d/drawscale.js`, so how large
units read against buildings and each other is tuned there without touching a model:

| Class | Scale | Kinds |
|---|---|---|
| People and small creatures | 1.5 | the Concord infantry and Engineer, the Court's people and Sprig, Dire Wolf, Mite |
| Clockwork Spider | 1.3 | |
| Medium machines and creatures | 1.1 | Walker, Mortar, Gyrocopter, Aerostat, Dropship, Boar, Spitter, Dusk Owl, Glimmerwing, Swarm, Roc, Thornweaver, the co-op Courier |
| Ironclad | 0.9 | |
| Capital ships and bosses | 1.15 | Dreadnought, Landship, Behemoth, Elder Dragon, Colossus, the rail cars |

Why: with every model fitted to its simulation radius and one scale for all, drawn sizes followed collision radii,
which are balance and stay as they are. Riflemen were specks beside their Barracks, and an Ironclad (radius 1.1) was
three quarters of the Landship's length. People are now large and chunky for their footprints, in the manner of
Warcraft III, yet still stand inside their selection rings. The Ironclad sits inside its own ring, a little over two
Riflemen long. The Landship is about twice the Ironclad's length and the Dreadnought is the largest thing in the
air. The values were chosen from side-by-side pictures of the same staged scenes, a line-up, a mixed army standing
and fighting, and a base, at the default zoom. Selection rings keep to the simulation radius: they show the real
footprint. Health bars, picking heights, muzzles and effects follow the drawn figure. The Landship's hull is wider
than its ring at any uniform scale; it is not scaled unevenly. A kind missing from the table takes its class from its
data: a boss or rail car is capital, a heavy or large one medium, anything else a small one.

**Realism over toy.** Believable proportions, believable construction. Nothing reads as a bare primitive: a
cylinder is a boiler only once it has bands, a manhole, a gauge and stays. But detail is spent where the camera
looks: the top and the south-facing sides get geometry; undersides and hidden backs get none. At LOD 1 small
detail moves from geometry into the vertex-painted colour and the detail texture.

**Details make sense.** Every moving part does a visible job: a piston drives a crank that turns a wheel; a ram
spans the joint it bends; smoke comes from where a fire is; a belt feeds a gun; a banner hangs from something that
could hold it; a door is big enough for what comes out of it. Structures stand the way real ones do (walls on
footings, roofs on walls, bracing where spans are long). If a part has no function, remove it or give it one.

**Two languages.**
* *Brass Concord*: Victorian industry. Brick, dressed stone, slate, riveted iron plate, brass and copper fittings,
  timber, glass with glazing bars. Machines show their works: boilers, stacks, pistons, gears, pipes with flanges.
  Warm lamp and furnace light.
* *Verdant Court*: living architecture and beasts of an old forest. Bark, root, leaf, moss, bone, woven withy,
  stone and crystal. Things are grown, bound and carved, never bolted. Cool fey light (green-white, moon blue) with
  warm lanterns.
* Neutral and Syndicate kinds get their own muted iron-and-tarpaulin language later.

**Team colour** is one per-instance colour applied through the mask: large painted panels, cloth, banners, war
paint. It must identify the owner from the game camera at LOD 1 (a third of the top-visible surface is a good
aim) without flooding the model: paint is slightly desaturated and weathered at the edges, never a flat pure hue.

**Materials** come only from the kit, so metal looks like the same metal everywhere. Contrast them: bright
against dark, rough against polished. Wear belongs where hands, feet, weather and soot would put it.

**Light.** Everything that would give light does (windows, lamps, fireboxes, eyes, fey lights): dim by day, strong
at dusk and night, driven by one `night` uniform. No model carries its own real light source.

**Motion.** Weight first: ease in and out, anticipation before a strike, follow-through after, secondary parts
lag. Feet never slide: the walk clip is tied to distance through `meta.stride`. Machines move mechanically
(constant-speed cranks, sliding rods); animals move like animals:
* build animal gaits on the shared rigs (`models/rig_quadruped.js`, `rig_humanoid.js`, `rig_bird.js`), which carry
  correct footfall orders (walk: four-beat lateral sequence; trot: diagonal pairs; gallop: gathered and extended
  suspension), a flexing spine, a head that stays level while the body bobs, tail and ears that follow late;
* legs bend at every joint and take weight (the stance leg compresses, the hip drops over a lifted leg);
* an idle animal breathes, shifts weight, looks, scratches: it is never a statue.

**Readability.** From the game camera every kind must be told from every other of its faction by silhouette and
by its colour blocking alone. Check each model in the viewer's game-camera tile beside its neighbours.

## 4b. Design sheets

Every kind has a written design sheet in `view3d/roster/` (`court.md`, `concord.md`): silhouette and dimensions, how
it works, parts by level of detail, materials and team colour, animations with timings, lights and emitters. Model
from the sheet; where the sheet and this document disagree, this document wins; where you must depart from a sheet,
say so in your report.

## 5. Review checklist (the lead and the reviewers use this; so should you)

1. Triangles and draw calls within budget at every LOD; LOD 1 reads the same as LOD 0 from the game camera.
2. Fits its radius and height class; stands on y = 0; faces +z.
3. No bare primitives, no floating or intersecting parts, no inside-out faces, no z-fighting, no texture seams.
4. Every moving part has a job; nothing moves through anything else at any point of any clip.
5. Clips: idle, walk (no foot slide, checked against a moving ground grid), attack (anticipation, strike, recovery
   timed to the weapon's cooldown in `data.json`), death, plus what the kind needs (cast, gather, build, fly).
6. Team colour clear at LOD 1 from the game camera in red, blue and yellow.
7. Day, dusk and night all look right; lights come up at night.
8. Looks like one game beside the approved models (walker, foundry): same materials, same level of wear.

## 9. Living things, second approach (24 Dec, after the owner's review of the first creatures)

The owner's verdict on the first birds and animals: "you add finer details and more polygons, but the shapes still
end up looking poor ... got to be smarter and more creative about designing them. I think a lot of it comes from
nicer textures and animations." His reference is how lively Warcraft III's Hippogryph, Dragonhawk Rider and the
Huntress's panther look at a few hundred triangles. We do not copy their designs and we want more resolution than
that; we copy what makes them work. This section replaces the earlier practice for every living unit (birds, beasts,
insects, the Dragon) and for riders' mounts. Machines and buildings keep their rules.

**Why the first creatures failed**
1. *Shape.* They were anatomically thin and assembled from many small pieces, so from the game camera they dissolve
   into specks and stair-steps. The reference models are five to eight big masses with a bold outline drawn for a
   camera overhead.
2. *Surface.* Feathers and fur were modelled as hundreds of identical cards over a fine noise texture. The reference
   paints them on a smooth, simple mesh with strong light and dark: the best piece we have made so far is the
   Glimmerwing's upper wing, and it is exactly that, a flat shape with a painted picture.
3. *Motion.* Ours is correct and small. Theirs is exaggerated and never stops.
4. *Character.* Theirs carry saddles, barding, paint and riders; team colour is a big clear shape.

**The rules**
* **L1. Outline first.** Before any detail, block the creature out in under 400 flat-black triangles and render it
  from the game camera at its real size beside a Rifleman, in three poses (rest, mid-move, attack). If it is not
  recognisable as that animal in black at that size, redesign. This sheet is the first thing delivered.
* **L2. Heroic proportions, real anatomy.** Joints where the animal has them; then push: head 1.25-1.4 times nature,
  neck and limbs about 1.3 times thicker, paws, talons and beaks about 1.4 times, eyes 1.5 times in a dark socket
  with a catch-light. A flyer's span fits its footprint and the wing's chord is broadened so the wing reads as a
  wing, with five to seven fat primaries. No cartoon faces: heroic, not toy.
* **L3. One skin.** Body, neck, head and limbs are one continuous surface (rings lofted along the spine and limbs,
  smooth normals across every join, blended at shoulders and hips), about 1,500-2,500 triangles at LOD 0. No visible
  primitives, no seams. The rest of the budget goes to the head, the feet and the edge pieces of L4. A living unit
  should use about 60% of its class budget; quality comes from shape, paint and motion.
* **L4. Painted, not modelled.** One painted atlas per creature (1024 square, all LODs), painted in code on a canvas
  as a `K.layer` with UVs from the loft (around, along). Paint in this order: region colours; large form shading
  (dark below, light above, painted shadow in armpits, under the jaw, between feather tracts and muscle groups);
  feather or fur groups as overlapping rounded strokes, each with a dark root and a light tip, large enough to see
  at 64 px; then a few crisp accents (beak and cere, eye ring, claws, scars). Check it in grey at 64 px: three clear
  masses of light, middle and dark. Geometry cards only on the outline: the primaries as single alpha-cut blades, the
  tail fan, a ragged trailing edge, crest and ruff, mane, tail and hock tufts. Shell fur only at the hero level.
* **L5. Motion with numbers.** Flight: the body travels at least 12% of its length against the wings each beat; wing
  tips sweep at least 100 degrees; the wrist folds at least 35 degrees on the upstroke; the tail counter-pitches; the
  head stays level; glides between bursts of beats; up to 35 degrees of bank into a turn. Running: at least 15 degrees
  of flex at the loin, a suspended phase, head bob; ears, tail and mane lag by 0.1 s or more. Attack: wind-up for
  20-25% of the clip, the strike in under 10%, follow-through with overshoot, then settle. Idle: breathing visible
  from the game camera, and at least three fidgets (look round, shake, preen or sniff or paw) chosen per instance.
* **L6. Team colour in big shapes.** A saddle cloth, barding, a harness with pennants, war paint or a dyed crest:
  a quarter to a third of what the camera sees. Never a thin collar.
* **L7. Judged where it is played.** Every report leads with a six-second film from the game camera at 1080p (move,
  turn, attack, idle) beside a Rifleman, a 64 px thumbnail, and the grey check. Close views come after.

**Court buildings** (same review: the Brood Hollow and Primal Den "look very comical toy like"). Rule: real materials
at real size and no props standing in for architecture. No giant skull for a door, no dome with a fence and a totem
on top, no glowing cartoon eyes. Take the form from the place itself: a fallen giant trunk, a root cave under a
leaning tree, a rock overhang, wattle and hide lean-tos, a bone midden; uneven, weathered, quiet in colour, with the
team colour on cloth and paint. Give scale with doors, steps, racks and tools sized to a person.

### People are living things too (24 Dec, late: the owner on the human and elf figures)

His words: "the faces still look very poor. we dont need to try to make them very detailed when looking from the
side. the human/elf models are very disjointed, does not look whole, with awkward connection between various parts.
they dont need to be very detailed up close, but should look like one coherent design without obvious
discontinuities, prominent issues, and with decent motion."

So rules L1 to L7 apply to every soldier, worker and caster, and the way the first figures were made (a body, with
garment shells measured round it, a separate head, hands and boots, each its own piece) is given up, because the
joins between those pieces are exactly what he sees.
* **One skin, clothes painted on.** A figure is one continuous mesh from boots to crown: the sculpted human base
  reshaped to heroic proportions (head about 1.2 times nature, broader shoulders, larger hands and feet, slightly
  shorter legs), with the uniform painted on its atlas (tunic, trousers, belts, buttons, collar, cuffs, boots,
  the face), not laid over it as shells. No part of the body is a separate object, so nothing can poke through
  and no seam can open at the neck, wrist, waist or ankle in any pose.
* **Few add-ons, all rigid or cloth:** headgear, pack and pouches, weapon, a cloak or cape or coat skirt with cloth
  bones, a quiver, a staff. Each sits on the skin with a painted contact shadow.
* **Faces are simple and painted:** a clear brow, eye and mouth shadow that read from the game camera and hold up
  as a calm, plain face in a close view. No eyeballs as geometry, no modelled lips; do not chase detail there.
* **Motion decides it:** the figure is judged walking, running, turning, firing, reloading and dying in a film from
  the game camera before any close view; weight shifts over the standing leg, shoulders counter the hips, the head
  leads turns, hands stay on the weapon.
