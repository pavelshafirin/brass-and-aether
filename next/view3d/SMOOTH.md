# Shimmer and grain in the 3D view: what causes them, what was done

The owner, after playing on a large screen (26 Dec): "there is a lot of flickering in many models, most tree leaves,
buildings, fences and others" and "most things look very grainy ... make things look smoother without increasing
computation complexity too much". This is the research behind the fix and the record of what it costs.

## How it was measured

`dev/shimmer3d.js` (its header has the details) holds a real game still, draws frames itself and reads them back:

* **pan**: the picture slid diagonally by 1/16 of a pixel a frame with time stopped (a slow scroll). Per pixel, the
  mean temporal second difference |f(t+1) - 2 f(t) + f(t-1)| / 2 over 32 frames. Content that slides smoothly, as the
  supersampled picture does, changes each pixel steadily; an aliased edge, a sparkling texel or a rail thinner than a
  pixel jumps as it crosses a sample. This is the crawl and shimmer seen while scrolling.
* **time**: the camera still, time running (wind in the leaves, water, flags, idling units): the same second
  difference over 24 frames. Smooth motion keeps it low; flicker raises it.
* **frozen**: the same frame drawn again and again: anything but 0 is noise made fresh each frame.
* **err, hf, acut** of a still frame against a supersampled reference of the same view (16 frames on a 4 x 4 grid of
  sub-pixel offsets averaged, each multisampled as the tier draws it: 16 to 64 samples a pixel). err is the mean
  difference (the grain: everything the frame has that the ideal picture has not); hf the frame's high-frequency
  energy (Laplacian) over the reference's (above 1: grain, sparkle, stair-steps; below 1: blur); acut the gradient on
  the reference's strongest edges, frame over reference (sharpness; 1 is the ideal picture's).

All in 8-bit levels of the picture as shown, over the whole frame and per class of thing under the pixel (terrain,
leaf cards, bark and branches, grass, rocks, props, buildings and their cut-out parts, units, water; found by hiding
each in turn). Scenes: a Concord base (fences, rails, windows), a Court base (its trees and cut-out leaves), a wood,
cliffs and a ramp (CF's cliff lies next to the staged fight, so those two views overlap), water, a 110-unit fight;
maps CF, FB (snow, at night), TF; 1920 x 1080 and 2560 x 1440, device pixel ratio 1; High, Medium and Low. The fog of
war is off while measuring (a smooth grade; it would only hide half of each scene).

## What causes it, ranked

Measured on the code before the change, each suspect switched off in turn (CF, High, 1920 x 1080; pan per class):

1. **Detail finer than a pixel inside surfaces, not the edges of triangles.** The leaves painted on leaf cards and
   the bark of thin branches (pan 1.7 and 2.6 in a wood, 2.5 and 2.9 by the water), slates, bricks, window bars and
   fence rails on buildings (1.6), grass blades (1.2), the ground's painted detail and the cliffs' strata (0.4 over
   the whole ground, but it is 70-85 % of the screen). Multisampling only smooths triangle edges: no MSAA, 2, 4 and 8
   samples gave buildings 1.80, 1.79, 1.63 and 1.36, leaves 1.66, 1.99, 1.73 and 1.61; eight samples (twice the cost
   of High's four) cut building shimmer by a sixth and did nothing for leaves.
2. **Ambient occlusion on foliage.** The screen-space occlusion (High) is worked out from the depth buffer, and the
   depth of a canopy of cut-out leaves changes from pixel to pixel and from frame to frame in the wind: with it off,
   a wood's leaf shimmer fell from 1.73 to 0.97, bark from 2.6 to 1.8, and the flicker with time running (the "leaves
   flickering" on a still camera) from 0.87 to 0.23 on leaves, 1.17 to 0.28 on bark. Off a wood it is small.
3. **The ground's detail normal map** (`uDetail`, terrain.js): a third of the ground's grain (err 1.75 to 1.19 with it
   off); the cliffs' procedural strata and cracks add crawl on cliff faces (bright on the heat maps).
4. **Low**: no multisampling, a 0.75 render scale and Bayer-dithered cut-outs: everything above, plus the screen-door
   of the dither.
5. Not causes (no measurable change when switched off): bloom, the shadow maps' filtering, the tone mapping, the fog
   of war pass. Nothing is noisy frame to frame on a frozen picture (frozen 0.000 before the change): there is no
   dither or film grain in the game's chain. (The menu's own finish pass adds a moving film grain on purpose; it is
   not part of the game view.) Texture minification was checked on the leaves (their mip chain forced one level
   blurrier): no change, as expected once the shimmer is inside the cards' coverage, not in their colour.

The grain the owner saw ("very grainy") is the same thing at rest: against the supersampled picture every surface
had about a third more high-frequency energy than it should (hf 1.31 to 1.51 per class), the speckle of detail
sampled once per pixel.

## What was chosen: a temporal pass (TAA), in `stage.js`

Each frame the camera is moved by a different fraction of a pixel (8 offsets of a Halton 2, 3 sequence), and the
frame is blended into a running history moved to where the camera now sees it (reprojected through the depth). A
still picture converges to the average of many samples in every pixel (the supersampled look); a scrolling one keeps
it instead of crawling. It is the one remedy that reaches the cause (detail inside surfaces) everywhere at once, at a
fixed cost per pixel independent of the scene, so it is on every tier (Low: see "Low" below). What makes it fit
this game:

* **Units are left out of it.** There are no per-object motion vectors (a second skinning of every vertex to know
  last frame's pose costs more than the pass), so units are drawn without the offset (rig.js `uJit`) and mark their
  pixels in the alpha channel; the pass takes no history there, nor where a unit stood the frame before, so there is
  no ghost and no trail: a unit is exactly what it was before, multisampled.
* **See-through things are drawn after it** (smoke, sparks, muzzle flashes, glows, decals, cloaked units, placement
  ghosts: transparent materials, points, lines), from their own layer, against the scene's depth: a one-frame flash
  keeps its full strength and nothing transparent smears. Water stays in (it is part of the ground).
* **Ambient occlusion is laid on before it**, from the same offset depth, so its noise is averaged too (cause 2):
  wood leaves' flicker with the clock running fell from 0.79 to 0.08, and switching the occlusion off under the pass
  measured no better (0.35 against 0.31). It is not laid on units (they take no history, and the occlusion around
  them changed from frame to frame); their own baked occlusion stays.
* **A still camera converges and then holds.** When the view has not moved (the camera's matrices are compared on
  the CPU), the history is read at the pixel itself, its share falls to 1/34 over 32 frames, and a pixel that has
  converged and agrees with this frame (its own value, or its 3 x 3 mean) is then kept to the bit, and stays kept
  while it stays inside this frame's box and near that mean: tested afresh each frame, an edge without multisampling
  (Low) passed on some offsets and failed on others, and flickered. Held still past 48 frames (converged and kept),
  the offset stops, and Low's dither pattern with it: what still changes with the clock (a flag, a lamp, a leaf) is
  then drawn steadily, as without the pass, instead of through a new offset each frame, which flickered at its edges
  (a wood's leaves 0.22 to 0.13, Low's buildings 0.14 to 0.09). (Giving such pixels a smaller share instead, where
  the change looked like the offset's noise, made swaying leaves lag and flicker more: rejected.) The history is kept in 32-bit floats: in 16-bit ones
  the GPU's truncation on every write crept a still picture a level or two darker over a second.
* The history is clipped to the colours of each pixel's neighbourhood this frame (variance clipping in YCoCg, 1.25
  standard deviations), so anything that changes (a building going up, a tree falling, the fog lifting) replaces the
  history instead of ghosting; its share grows with its age (1/2, 1/3, ... down to 1/26), so a still picture
  converges instead of carrying a fixed tenth of each frame's sampling noise.
* Each frame's samples are weighted by their distance from the pixel's steady centre (a Gaussian close to
  Blackman-Harris), the history is read with a Catmull-Rom filter, and the result is sharpened a little (0.1) on the
  way to the screen, never in the history: the still picture keeps the reference's edge sharpness. While the camera
  moves the sharpening rises to 0.3 and eases back when it stops; that extra goes no further than the brightest or
  darkest of the pixel and its four neighbours, so a hard edge (a selection ring, a roof against the ground) has no
  halo while the camera moves. (The still sharpening is not clamped so: clamped, it sharpened no fine texture at all,
  whose detail is all peaks and troughs; held still at 0.1 its overshoot is a tenth of an edge's contrast.)
* The selection rings and marks painted on the ground (they move with their units) keep only a short history, and
  with the camera still 8 frames: a ring that moves is clipped and starts young anyway, and a standing one (a
  building's owner ring, its yard's outline) no longer shows the offset's wobble.
* Health and construction bars are drawn on the 2D canvas over the picture, not through the pass.
* The cut-outs Low dithers move their 4 x 4 pattern each frame, so the pass averages the screen-door into an edge.

## Results

`node dev/shimmer3d.js`, merged `next` without these changes against with them, default camera unless named,
1920 x 1080 unless named. Pan: flicker under a 1/16 pixel a frame scroll (lower is better); still: error of the held
picture against a 4 x 4 supersampled one; time: flicker with the clock running and the camera still.

| Scene, tier | pan, whole frame | buildings | leaves | ground still error | buildings still error |
|---|---|---|---|---|---|
| Concord base, High | 0.50 to 0.25 (2.0x) | 1.51 to 0.34 (4.5x) | 1.79 to 0.37 (4.9x) | 1.76 to 0.62 | 3.60 to 2.25 |
| Concord base, Medium | 0.50 to 0.25 (2.0x) | 1.16 to 0.36 (3.2x) | 1.43 to 0.41 (3.5x) | 1.82 to 0.59 | 3.58 to 1.59 |
| Concord base, Low | 0.54 to 0.27 (2.0x) | 1.41 to 0.60 (2.4x) | | 1.68 to 0.61 | 5.41 to 2.51 |
| Court base, High (cut-out walls 1.58 to 0.33, 4.9x) | 0.50 to 0.25 (2.0x) | 1.07 to 0.27 (4.0x) | 1.69 to 0.34 (5.0x) | 1.66 to 0.60 | 2.52 to 2.10 |
| Court base, Medium | 0.49 to 0.25 (2.0x) | 0.79 to 0.31 (2.5x) | 1.28 to 0.37 (3.5x) | 1.72 to 0.55 | 2.93 to 1.33 |
| Court base, Low | 0.55 to 0.26 (2.1x) | 1.01 to 0.52 (1.9x) | | 1.61 to 0.58 | 4.64 to 2.11 |
| Wood, High (bark 5.9x) | 1.26 to 0.31 (4.1x) | | 1.74 to 0.37 (4.7x) | 1.24 to 0.47 | |
| Wood, Medium (bark 4.2x) | 0.47 to 0.20 (2.3x) | | 1.48 to 0.39 (3.8x) | 1.25 to 0.44 | |
| Wood, pitch 35, High | 0.74 to 0.24 (3.1x) | | 2.54 to 0.47 (5.4x) | 1.29 to 0.47 | |
| Base, pitch 35, High | 0.56 to 0.26 (2.2x) | 1.26 to 0.35 (3.6x) | 1.87 to 0.37 (5.0x) | 1.79 to 0.67 | 3.13 to 2.18 |
| Night wood (FB), High | 0.83 to 0.24 (3.5x) | | 3.93 to 0.76 (5.1x) | 0.53 to 0.31 | |
| Court base (TF), High | 0.41 to 0.20 (2.0x) | 1.29 to 0.30 (4.3x) | 1.84 to 0.38 (4.9x) | 1.17 to 0.42 | 3.19 to 2.41 |
| Court base, 2560 x 1440, High | 0.46 to 0.24 (1.9x) | 0.88 to 0.26 (3.4x) | 1.67 to 0.33 (5.1x) | 1.34 to 0.52 | 2.19 to 2.05 |
| Fight, High | 0.59 to 0.36 (1.6x) | 1.56 to 0.34 (4.5x) | | 1.72 to 0.68 | 3.70 to 2.57 |

With the clock running and the camera still, a wood's whole-frame flicker fell from 0.52 to 0.05 (leaves 0.79 to
0.08, bark 0.92 to 0.15) and the Court's cut-out walls from 0.77 to 0.18. Sharpness (acutance against the
reference, 1 = as sharp): 1.11 before (aliasing reads as false sharpness), 0.98 after when still and 1.00 to 1.05
while panning. A held picture with nothing changing differs from frame to frame by 0.01 to 0.03 levels (0.07 where
units are animating in view).

Units are what they were: no history, so their pan flicker stays (1.3 before and after in a fight), and nothing
moving smears or trails. The see-through things (tracers, flashes, smoke) are drawn after the pass at full strength.

### Cost

Measured in one page, in a fight at 1920 x 1080, the pass switched on and off 24 times in turn (30 frames each, the
GPU waited for each frame), the median of the paired differences, on a desktop shared with other jobs:

| Tier | frame with the pass off | on | the pass costs (middle half of the pairs) |
|---|---|---|---|
| High | 9.3 ms | 8.2 ms | about 0 (-0.8; -1.2 to 0.0): the occlusion and fog it replaces in the chain cost the same |
| Medium | 9.3 ms | 10.1 ms | 0.4 ms (-0.2 to 0.9) |
| Low | 6.5 ms | 7.5 ms | 1.3 ms (0.7 to 1.5): nothing else in Low's chain to share the cost with |

`dev/fight3d.js` on the same busy machine could not resolve differences this size (its frame times varied by 5 to
20 ms between runs). Draw calls: three full-screen passes more (the pass, its copy to the screen and the copy under
the see-through things) and the see-through layer drawn as its own pass. Memory: two 32-bit history targets and a
16-bit late target, 83 MB at a 1920 x 1080 render size (half floats where 32-bit ones cannot be filtered: 50 MB),
less by the square of the render scale. Programs: three (the pass, its copy and the copy that leads the post chain),
made with the battle's profile (`buildPasses`, the build-once chain) and compiled in its warm-up frame behind the
loading bar; a tier step or `setTAA` only switches passes on and off, and the targets are resized in place.

## Rejected, and why

* **More MSAA** (8 samples on High, 4 on Medium): it only smooths triangle edges; 8 samples cut building shimmer by a
  sixth, nothing on leaves, for about double the multisample cost.
* **Filtering harder at the source** (leaf textures a mip level blurrier, the cliffs' strata band-limited): each
  touches one cause, blurs close views, and the first did nothing measurable on leaves. One was kept: the ground's
  detail normal is faded where its texels shrink under a pixel (`uDetBand` 0.65 in `terrain.js`, by the texel
  footprint, so a close view keeps it all); ground still-frame error 0.79 to 0.62 on top of the pass. The terrain
  shader (the scenery helper's) has two marked edits, `[smooth: n-prof]`: that one, and the ground marks' alpha.
  The same fade was then given to the bump relief of units and buildings (`rig.js` `uBumpBand`) and of rocks and
  props (`env/common.js`, one marked edit): their slopes, taken one pixel apart, sparkled, and under the pass changed
  so much from one offset to the next that rock edges were clipped and never settled (High, held frame: rocks 2.45
  to 2.12, props 1.15 to 0.67, buildings 1.46 to 1.33; rocks' flicker with the clock running 0.028 to 0.007).
* **A sharper level of detail for textures under the pass** (bias -0.5, as often paired with TAA): buildings' held
  frame got worse (1.46 to 2.01): the finer level's own grain is more than the pass averages away at 32 frames.
* **A narrower reconstruction filter** (Gaussian 3.2 instead of 2.29) or **stronger still sharpening** (0.2):
  sharper than the reference (acutance 1.03 and 1.11) with more flicker while panning, and no less error.
* **Fading the occlusion by how rough the depth is** (to spare leaf cards): it added flicker under the pass (leaf
  0.20 to 0.39) instead of removing it.
* **Correcting the 16-bit history's truncation by half a step** instead of 32-bit history: it worked here but
  depends on how a GPU rounds.
* **A longer still history (250 frames)**: what is animated while the camera is still (leaves in the wind, water,
  smoke behind the pass) boiled more; 32 frames and a restart when the camera stops are enough.
* **Turning ambient occlusion off in woods**: it fixed the leaf flicker but lost the canopy's depth; under the
  temporal pass its noise is averaged instead.
* **FXAA / SMAA (post-process edge AA)**: they find edges in the finished picture and blur along them; they do not
  see detail inside surfaces and cannot stop it crawling (they are stateless), and they soften text-like detail.
* **Supersampling (render scale above 1)**: does what the temporal pass does, at 2.25 to 4 times the pixel cost.
* **A fixed history share (0.9)**: it left a tenth of each frame's sampling noise in every frame, a boil on a still
  picture (frozen 0.36); the growing share converges.

## After merging next (7170fa1): the second round

Measured again with `next` itself (7170fa1, no pass) as the "before", High and Medium on CF (the first table above
was against an older `next`, whose content differed):

| Scene, tier | buildings pan | buildings, held frame | leaves pan | rocks, held frame | ground, held frame |
|---|---|---|---|---|---|
| Concord base, High | 1.07 to 0.44 (2.4x) | 2.83 to 1.68 | 1.93 to 0.39 (5.0x) | 1.90 to 2.13 | 1.76 to 0.57 |
| Concord base, Medium | 1.15 to 0.33 (3.5x) | 3.58 to 1.59 | 1.46 to 0.38 (3.8x) | 2.20 to 2.24 | 1.77 to 0.57 |
| Court base, 2560 x 1440, High (cut-out walls 4.1x) | 0.87 to 0.24 (3.6x) | 2.17 to 1.46 | 1.89 to 0.37 (5.1x) | 1.62 to 1.91 | 1.33 to 0.46 |
| Wood, High | | | 1.77 to 0.38 (4.6x) | 2.12 to 4.43 | 1.24 to 0.43 |

(These "after" figures are from before the settle below; the settle changes only a still view's frames after 48.)

### Low

On Low (no multisampling, 0.75 render scale) the pass's offset made the edges of buildings and rocks near anything
animated flicker with a still camera: buildings 0.02 levels without it, 0.17 with it at first, 0.09 after the lock's
hysteresis, the still ground marks' history and the settle (Concord base, clock running). With it Low's pan flicker
is cut 2.8x (buildings) and its held-frame error halved. Switching it off on Low was tried and taken back: with the
pass off on Low, 45 shader programs were compiled after the clock (the scenery's, twice, 5 to 8 s into the game) and
the scenery took 50 s instead of 21 s to prepare (dev/hitch3d.js; cause not found). So Low keeps the pass, and its
remaining flicker near animated things is the first thing left to do.

## What still shimmers

* **Not done in this round**: Court buildings on Medium (2.8x of 3x), Concord buildings at High (2.4x pan against
  the new `next`; roofs' held frame 1.7x of 2x), rocks' held frame (1.9 to 2.1 on High, worse in woods: 2.1 to 4.4,
  where it is mostly softness, sharpness 0.94), and a measured check that the still sharpening (0.1, not clamped)
  leaves no visible halo on the ground marks' lines.

* **Units** flicker as before (by design: no history without motion vectors). Their still-frame error against the
  reference reads higher (about 3 to 5) because the jittered world around them converges and they do not.
* **Rocks and props** come out slightly worse on a still frame than before (rocks 1.9 to 2.5 on High) and pick up a
  faint flicker with the clock running (0.00 to 0.03-0.06): the history's clip lets small changes through on their
  shaded, high-contrast faces. Invisible at 100% in the films; visible in the 300% crops as a faint softening.
* **Leaves in a wood, still**: error against the reference 3.9 to 4.5 on High: leaves sway in the wind while the
  camera is still, so the pass cannot converge them and its clip leaves a little noise.
* **The still 300% crops are a little softer than the supersampled reference** on fine detail (window frames, roof
  tiles), acutance 0.98; at 100% the difference is hard to see.
* Building pan flicker is cut 2.4x on Low and 1.9x for the Court's buildings on Low, short of the 3x target there;
  High and Medium meet it everywhere measured but for Court buildings on Medium (2.5x).

**27 Dec, the owner's verdict:** "smoother, but looks blurry". The still sharpening went from 0.1 to 0.35 (`?sharp=` tries other values; `?taa=0` switches the pass off). The acutance figures above were taken at 0.1; the ground also reads softer than before because its fine relief fades under a pixel (`uDetBand`), which sharpening does not bring back.

## 30 Dec: the late draw checked, marks not sharpened past their neighbours, the cloak haze

* **`dev/late3d.js`** checks the see-through things drawn after the pass by their pixels, so a broken late draw (28
  Dec: a shadow hook left it a camera seeing no layer, and every cloaked unit, shot, arrow, smoke and glow vanished
  under the pass) cannot pass silently again. Each kind is staged in a development game and one frame is drawn four
  ways with the clock held: with the pass and without, each with the thing and without it. What it adds in its region
  must be there without the pass and at least half as much with it. (The occlusion is off for those four frames:
  without the pass it is laid on after a cloaked unit's or a fading body's depth and shades the ground round it.)
* **Young pixels are sharpened only inside their neighbours' range.** The still sharpening (0.35) is not clamped, so
  fine texture keeps its crispness; but a mark painted on the ground (a selection ring, an order line) has a short
  history, and on its thin bright line the overshoot was a dark halo each side. A pixel whose stored age says it is a
  mark (age 1 while the camera moves, at most 9 while it is still) or ground just uncovered is now clamped as the
  moving extra is. For the few frames after the camera stops every pixel is young and is held so; then the converged
  ones (age 33) take the full sharpening again.
* **The cloak haze** (an enemy's undetected cloaked unit, seen as a faint shimmer only) is laid on in the pass's copy
  to the screen, so it never enters the history; without the pass, in the fog pass. See `HAZE_GLSL` in stage.js.
