# Writing a model for the 3D view

A model is one ES module in `view3d/models/<id>.js`, where `<id>` is the kind's id in `data.json` (`walker`,
`heartgrove`...). It exports three things: `meta` (data), `build(K, { lod })` (the parts, once per level of
detail) and `pose(P, clip, phase, o)` (where the bones are at any moment of any clip). `rig.js` bakes it once at
load: it merges each LOD into one geometry, samples every clip into a bone texture and bakes occlusion and grime.
The game then draws every unit of that kind and LOD in one draw call. Nothing in the module runs per frame.

Look at a model: `view3d/viewer.html?m=<id>` in a browser, or `node dev/shot3d.js <id> sheet|lods|walk|strip|one
[--lod n] [--clip attack] [--aim 0.5] [--variants rails] [--built 0.5]` for pictures. Every problem the bake finds
(unknown bones, parts without a bone, budget overruns with the heaviest source lines, NaNs, a footprint too big or too small,
parts below the ground) is printed with the model's id; fix them all.

## A complete small example

```js
// view3d/models/lamppost.js: an iron lamp post whose lamp swings, lit at night
export const meta = {
  id: 'lamppost', name: 'Lamp post', kind: 'building', faction: 'concord', class: 'building-small',
  size: 1, radius: 0.5, height: 2.2,
  clips: {
    idle: { dur: 4, loop: true },               // every model needs idle
    work: { dur: 2, loop: true },               // buildings: shown while producing (snapshot flag 64)
    build: { dur: 1, loop: false },             // optional: construction, phase = progress 0..1
  },
  variants: ['banner'],                          // optional named parts an instance can show or hide
};

export function build(K, { lod }) {
  const M = K.M;
  K.bone('post');                                // parent defaults to the implicit 'root' bone
  K.bone('lamp', { parent: 'post', pos: [0, 2.0, 0.25] });
  K.at('post');                                  // the default bone for the parts that follow
  K.mesh(K.cyl(0.06, 0.09, 2.0, K.seg(12)), M.iron(), { pos: [0, 1.0, 0] });
  K.mesh(K.box(0.3, 0.12, 0.3, lod ? 0 : 0.02), M.stone(), { pos: [0, 0.06, 0] });
  if (lod < 2) K.mesh(K.torus(0.12, 0.015, 4, K.seg(16)), M.brass(), { pos: [0, 1.6, 0], rot: [Math.PI / 2, 0, 0] });
  K.mesh(K.box(0.3, 0.2, 0.02, 0), M.cloth(), { pos: [0, 1.3, 0.1], variant: 'banner' });   // only with the bit
  K.mesh(K.ball(0.1, K.seg(12), K.seg(8)), M.lamp(K.PAL.lamp, 0.1, 3), { bone: 'lamp' });
  K.light({ bone: 'lamp', color: K.PAL.lamp, size: 0.6, day: 0.05, night: 1 });
  K.emit('smoke', { bone: 'lamp', pos: [0, 0.12, 0], rate: { work: 2 }, life: 1.5, size: [0.05, 0.3] });
  K.socket('hook', { bone: 'post', pos: [0.3, 1.8, 0] });
}

export function pose(P, clip, phase, o) {
  const swing = clip === 'work' ? 0.25 : 0.05;
  P.B.lamp.rotation.x = swing * Math.sin(phase * Math.PI * 2);   // loops: whole cycles per clip, or it jumps
  if (clip === 'build') P.B.post.scale.y = Math.max(0.01, phase);  // grows as it is built
}
```

## meta

| Field | Meaning |
|---|---|
| `id`, `name` | the kind id (as in `data.json`) and a display name |
| `kind` | `'unit'` or `'building'` |
| `faction` | `'concord'`, `'court'`, ... |
| `class` | the triangle budget row: `infantry`, `infantry-fine` (the Court's people: LOD 0 up to 7000 for the close view), `medium`, `large`, `boss`, `giant` (the Colossus), `building-small`, `building-large`, `building-huge` (size 6-8) (see `KIT.BUDGET`, DESIGN.md) |
| `radius`, `size` | the simulation's radius (units) or size (buildings), tiles: a building fills its plot out to 0.92 .. 0.96 of its square: the bake warns over 0.98 and under 0.85 (its wider side) |
| `height` | tiles, to the top of the body (as the design code gives it) |
| `scale` | optional: the bake scales the whole posed model by this (author at any size, ship at the design code's) |
| `stride` | tiles per walk cycle, authored units (before `scale`) |
| `clips` | `{ name: { dur (s), loop, frames or fps, dist } }`. `idle` is required. Others the roster plays: `walk` (by ground covered: `dist` tiles per cycle, so the pace follows the game's speed in `data.json`; `dur` is unused), `fly`, `attack` (one cooldown; phase from the last shot), `cast` / `cast_<ability>`, `death` (one-shot), `work`, `build` (phase = construction progress), `refit` (phase = refit progress). Variants of any clip: `X_v1`, `X_v2`, ... beside `X` (`idle_v1`, `death_v2`); each instance keeps one of them (chosen by its seed) whenever it enters that state, so a crowd does not breathe in step or fall alike. A one-shot variant runs its own `dur`; variants of `attack` and `walk` should keep the base's `dur` and `dist`, as the shot and the ground set their phase. `hit` (one-shot) is blended in over whatever plays when the entity is hit (`e.hitT`), rising and falling over its `dur`, in a slot of its own (driver channels 10 and 11), so a hit during a change of clip cuts neither; a kind with more than 10 channels has no such slot and the hit borrows the clip blend. `events: [{ at, name, bone, pos }]` on a clip: as an instance's phase passes `at`, `onEvent(entity, name, { clip, x, y, z ... })` (the `makeActors` option) and the effects layer's `clipEvent(name, info)` are called (instances on screen only). Every clip's length is the model's own `dur`. Motion rigs add: `attack.hit` (the blow's phase: it lands on the shot, and the wind-up of the next one starts so it would land when the cooldown is up) with a looping `ready` clip held between shots; `turn_l` / `turn_r` carrying `turn` (radians the body turns over one play, + counter-clockwise seen from above), played while the unit turns in place, as fast as its facing turns (no root yaw in their frames). Death clips (`death`, `death_v1`, `deathLanded`, ...) get a `hit` too where the model gives none: the phase at which the body touches down (within 5% of its whole fall of where it ends, by its bones' mean height: `RIG.deathTouch`); the effects read it there. `X_dmg` beside any clip: played instead of it once damage reaches `meta.damagedAt` (default 0.5). `research` beside `work` for buildings. A cast clip (`cast`, `cast_<ability>`) with a `hit` (the phase of its release) is timed on the cast event: the simulation announces a cast when it takes effect, so the clip starts already `lead` s (default 0.1) short of its `hit` and fades in over 0.08 s, the release landing just after the effect appears and the follow-through playing whole; where the game itself waits after the event (data `<ability>.delay`: the Stormcaller's storm breaks 1.4 s after his call) the release is put on that instead, and only the part of the wind-up that does not fit before it is skipped. A cast clip without `hit` plays from its start at the event Blows on the move: `attack_move` (a one-stride lunge with its own `hit`) is played instead of `attack` for a shot the unit fires while moving (chosen with the shot and kept to its end, not cut short as a standing blow is when the unit sets off; any attack clip `X` may have its `X_move`), and `ready_move` (looping, with `dist` like `walk`: its phase is the ground covered) is held between shots while the unit moves and the next shot is due (within the cooldown and 0.4 s), the next lunge's wind-up starting so that its `hit` lands when the cooldown is up; without them a moving unit plays its gait between blows. `attack_move` is played by time (its `hit` lands on the shot), so its legs match the ground at one speed only: a model may bake it at several speeds and list them in `meta.moveStrikes: [{ clip, speed }]` (tiles/s, e.g. `attack_move_slow`, `attack_move`, `attack_move_fast`, all with the same `dur`, `hit` and `loop`); the engine blends the two entries that bracket the unit's drawn speed at the same phase, weight (v − s0) / (s1 − s0) clamped at the ends, as it blends `gaits`. `attack_hold`: see `attackHold` |
| `states` | `{ state: { enter, loop, exit } }`: a state the roster derives (`attack`, `walk`, `idle`, `work`...) played as a sequence: `enter` once, then `loop` (at the state's own phase), and `exit` once on leaving; 'ready' counts as the attack (the Marksman: `attack: { enter: 'kneel', loop: 'attack_kneel', exit: 'stand' }`) |
| `gaits` | motion rigs: `[{ clip, speed }]` by speed (tiles/s). A moving unit blends the two gaits that bracket its speed on one shared phase (ground covered over the blended stride, from each clip's `dist`), in place of `walk` |
| `aim` | shorthand: bones turned about their own up axis by the channel `aim` (face minus the turret's angle); an entry may be `{ bone, share }` (that bone takes `share` of the angle) |
| `drivers` | `[{ bone, channel, axis: [x, y, z] in the bone's frame (default up), rate (default 1) }]`: bones turned per instance by a channel (see below) |
| `aimMax` | optional, radians: the most the `aim` channels (`aim`, `aim0`..) turn either way. A neck or a hull gun that cannot look behind: a target past it is looked toward as far as it goes (the Dragon's neck) |
| `channels` | optional order of the channel names (at most 12); otherwise the order drivers use them |
| `variants` | up to 24 names, or `{ name, damage: [lo, hi], built: [lo, hi], upgrade: id }` (on automatically in that range or with that research), or `{ name, group, weight, none }` (a variant group, below) |
| `variantGroups` | optional `[{ name, bits: [null, 'a', 'b'], weights: [2, 1, 1] }]`: mutually exclusive bits, one per entity (`null`: none of them), the same as `group` on the variants |
| `pitchLim` | `[lo, hi]` radians: the drawn range of the `pitch` channel (the actor layer clamps to it), where the gun clears its own parapet or hull; a mark outside it is shot from the muzzle at the limit (the Gatling Tower: [-0.139, 1.22]) |
| `fly` | flyers: body centre above the ground, tiles (concord.md G.7); every flyer gets a ground shadow. The model's origin is drawn at that height, so its ground is `fly` below the origin: the bake's below-the-ground warning measures from there (at rest, and for every clip but `death` by its lowest bone pivot), and a flyer needs no `walk` clip. Clips may leave the flying height (a stoop, a fall): the culling sphere covers every clip's frames, so nothing more is needed. A flyer that lands (the Elder Dragon: clips `land` and `takeOff` both present) is a *lander*: its clips carry the body between the sky and the ground, so it is always placed at `fly` x its bake `scale` x its drawn scale (its feet then meet the ground in its ground clips, and it flies that much higher), and the engine reads ground or air from the snapshot (`fl` bit 23 landed, bit 29 held down): on the ground it plays `idle` / `walk` / its attack clip and never the flying `hit` flinch, dies with `deathLanded` if it has one; `land` / `takeOff` play over the simulation's transition (`ab.flight`) or as one-shots when roots drag it down or let go. Any other flyer held down by roots is eased to the ground until its lowest point touches, and back up. Dying, every flyer with a `death` clip is placed as a lander is (`fly` x `scale` x drawn scale), so a death clip that falls `fly` of the model's own units ends on the ground at any drawn scale, and the effects layer's `fall` does not drop it as well |
| `attackClip` | `{ ground, air }`: the clip played for an attack by whether the target flies (a Roc: `{ ground: 'stoop', air: 'attack' }`). Chosen at each shot and kept until the next, so a long one-shot (a 3.5 s stoop) is not swapped halfway. The target counts as flying by the shot event's own end point (the drawn unit nearest it, when the event is this shot's), else by `e.aimAir` when the client sets it (a choice made with neither known is made again over the next few frames), else the `targetAir(e)` option of `makeActors`, else `e.aimH` over 1.5 tiles. Give the clip a `hit` phase (as `attack.hit`) to have its blow land on the shot; without one the clip starts at the shot |
| `attackHold` | `true`: a continuous attack (the Flame Trooper's jet). While the shots keep coming (no further apart than the cooldown and 0.15 s; a pause longer than the cooldown and 0.4 s starts a new burst) the clip `attack_hold` (looping; else `attack`, wrapped) plays as one burst, moving or not, its phase running on from the burst's first shot (its `hit` on that shot) instead of restarting at each; after the last shot `ready` is held a second (standing), then the unit stands at ease |
| `windSeg` | `{ w0, first }`: an attack clip that winds up at its end (see actors.js WIND_SEG): `w0` the phase where the wind-up starts (held between shots); `first` a clip of its own (with a `hit`) played for a wind-up begun from an idle, out of a fight (the Briar Archer's `drawIn`: up out of her crouch and drawing in one movement). |
| `flinch` | `false`: the kind never plays its `hit` clip (the owner, 30 Dec: no animations on damage taken). Keep the clip baked if the kind has a `via`: they share a blend slot. |
| `idleLong` | optional `[{ after, enter, loop, exit, blend, wake }]`: what a unit does when left alone (a beast that sits, lies down, sleeps). It is calm from the last time it moved, fired, cast, worked, had an order or was hit; each stage begins `after` s into the calm, times 0.8 .. 1.3 by the instance's seed so a pack settles one by one, and plays `enter` once, then its looping `loop` (in place of the idle). A stage without `enter` fades in over `blend` s (default 1). On any activity the stage's `exit` plays first (from where `enter` got to, if it was still sitting down), run through in 0.4 s when the unit is already walking (the simulation does not wait for it) and in 0.15 s when it is hit or fires; a stage without `exit` is left over a `wake` s crossfade (default 0.5), and an exit that does not begin from the loop's own pose fades in over it. The Dire Wolf: `[{ after: 20, enter: 'sitDown', loop: 'sit', exit: 'stand' }, { after: 60, loop: 'sleep', exit: 'stand', blend: 1.5, wake: 0.35 }]` (it stands up from its sleep too) |
| `trackWidth` | tracked or wheeled units: tiles between the sides (for `trackL` / `trackR`) |
| `treadRate` | tracked units: detail repeats per tile of belt, the `rep[1]` of their `M.tread` (default 1) |
| `trackWrap` | tiles (default 64) at which `trackL`, `trackR` and `walk` wrap back to 0, so a long game never runs them out of float precision. A wheel whose circumference divides it (2 pi r times a whole number = `trackWrap`) never jumps at the wrap; a scrolling tread needs a texture repeat that divides it |
| `aoPose` | optional `[clip, phase]` the occlusion is baked in (default the idle's first frame) |

## build(K, { lod })

Called for LOD 0, 1 and 2; every call must make **the same bones in the same order**. LOD 0 is the close zoom, LOD 1
what the default game camera shows (the one that matters), LOD 2 far zoom and the shadow of LOD 1. Drop small parts
and lower segment counts as `lod` rises (`K.seg(n, min)` does the counts: 1, 0.5, 0.28 of n).

**The hero level** (`lod: -1`, optional): a model with `meta.hero: true` is also built with `lod = -1` when something
asks for it explicitly (the menu's close-ups: `actors.hero(kind)`; the viewer: `?hero=1`; `node dev/shot3d.js <id>
--hero 1`), never by the game camera. Budget: three times LOD 0's. Same bones; `K.seg` gives 1.8 of n. It is baked
lazily the first time it is asked for, cached as a kind of its own (`<id>##hero`), and drawn in LOD 0's place with the
ordinary LOD 1 and 2 under it. Code written as `lod === 0 ? fine : coarse` treats -1 as coarse: a model that offers
a hero level writes `lod <= 0` for LOD 0's detail and `lod < 0` for what only the hero level has (a sculpted head).

* **Bones:** `K.bone(name, { parent = 'root', pos, rot | q })` is the bone's rest transform in its parent. The rest
  pose should be the idle pose; parts are placed at rest.
* **Rigid parts:** `K.mesh(geometry, material, { bone, pos, rot | q, scale, m, space: 'bone' | 'model', color,
  shadow, variant, unless, label })`. Geometry is in the bone's frame unless `space: 'model'`. A part may take both
  `variant` and `unless` (shown while its variant is on and the other off: a dock's skins `k2` unless `k4`): the bake gives
  the pair a bit of its own, `'k2&!k4'`, appended to the variants (it counts toward the 24), set by the actor layer.
* **Soft parts** (hoses, cloth, a body bending): `K.skin(geometry, material, weights)` with geometry in model space
  at rest and `weights(i, x, y, z) -> { bone: w, ... }` (up to four bones; normalised), or a ready
  `{ names, index, weight }`.
* **Cards and scatter:** `K.cards(items, M.leaves(), o)` (crossed quads, 3 / 2 / 1 planes by LOD; LOD 2's single plane faces out of the crown and up, so the high game camera never sees it edge-on (`face: false` keeps it turned at random); the cutout
  material is the kind's second draw call), `K.scatter(geo, mat, items, o)`, `K.rivets(points, size, mat, o)`.
  Cutout parts (cards, fur locks, feathers, shell fur) keep the normal they were given on their back faces too, so
  give a card the normal of the mass it belongs to (out from the crown's or the coat's centre) and it shades as part
  of it. Their edges: alpha to coverage on High and Medium (the stage's 4x multisampling shares a one-pixel ramp of
  the albedo's alpha round 0.42 among the samples: soft fur and feather edges, fine strands on shell fur), a dither
  of the same ramp on Low (no multisampling; `actors` sets it from the tier, `RIG.setCutoutMode('a2c' | 'dither' |
  'hard')` by hand), and a hard cut at 0.42 in the shadow map at every tier.
* **Geometry helpers:** `K.box(w, h, d, bevel)` (a bevel gives a 44-triangle chamfer; `seg >= 2` a true rounded box,
  expensive), `K.cyl`, `K.ball`, `K.cone`, `K.torus`, `K.lathe(profile, seg)`, `K.tube(points, r, o)`,
  `K.loft(rings, o)`, `K.gear`, `K.extrude`, `K.qUp(dir)`.
* **Materials** come only from `K.M` (descriptors, not three.js materials): `brass copper steel iron darkIron plate
  paint(color?) brick stone slate wood bark leaf moss fur hide bone cloth(color?) rubber soot glow(color, strength)
  lamp(color, day, night) glass leaves tread(side) custom`, each taking overrides (`{ rough, metal, bump, rep, team,
  grime, ao, flicker, sheen, alpha, side, flat, teamGlow, tread }`). `sheen` (0..1, sixteen steps) is velvet: the
  surface brightens where it turns away from the eye, in proportion to the light on it (fur 0.5, moss 0.35, cloth
  0.3 by default; it costs nothing where it is 0, the same at every tier). `team` (0..1) is how much of the owner's colour
  replaces the colour; `M.paint()` is full team paint. The shader makes any team colour a weathered paint of that
  hue: full saturation, its value held to a middling paint (luminance at most 0.15, no channel above 0.45, so a
  red stays red in full sun instead of turning salmon), darker in cavities and duller in broad patches. Colour
  team parts with that in mind; do not pre-darken them.
* **Light in the owner's colour:** `teamGlow: true` on an emissive material (the Court's lanterns, seed pods,
  glowing sigils): the light takes the owner's hue and the material's `emissive` sets only its brightness (use
  white for full strength). A light given as data (`K.light({ team: true })`) is the FX layer's to tint the same way.
* **Treads:** `K.M.tread('L' | 'R', o)` (dark iron links, the `links` layer) scrolls its detail along v with the
  channel `trackL` (the +x side; models face +z) or `trackR`. Make the belt's v the distance along it in tiles,
  increasing forward along the ground run, list both channels in `meta.channels`, and set `meta.treadRate` to the
  material's `rep[1]`: the links then stand still on the ground as the unit drives. The roster wraps the channels
  at 64 tiles (`meta.trackWrap`); a whole `treadRate x trackWrap` keeps the wrap invisible. Wheels and sprockets
  turn by drivers on the same channels (`rate: 1 / radius`). `view3d/models/test.js` has a pair.
* **Detail layers of your own:** `K.layer(name, { albedo, height, team, rough, alpha })`, each a function drawing a
  512 px canvas; the team channel (white) marks where the owner's colour goes. Paint the right way up: the canvas's
  top row is the texture's v = 1 (the top of a part with ordinary UVs), as with any image. At most 255 layers in all
  (`KIT.MAX_LAYERS`; a vertex keeps its layer in a byte). A page's texture arrays hold only the layers it has
  registered (the models it imported), at about 2.7 MB of video memory each, so the cap costs nothing until used.
* **A creature's painted coat: up to four pages.** A living unit paints its skin on at most four 512 px layers of its
  own (trunk, head, legs, wings ...), each an ordinary `K.layer` named `<id>.<page>`, painted from each texel's place
  and normal on the body so the pattern runs across the seams between pages (the Dire Wolf's coat is the example).
  No separate atlas path: the pages sit in the shared detail arrays. Video memory per page (colour + bump/roughness/
  team slices, with mipmaps): 2.8 MB on High (512), 0.7 MB on Medium and Low (drawn at 256); four pages are 11.2 MB on
  High and 2.8 MB below. The bake counts each kind's layers and own pages (`dev/bake3d.js` prints `layers n, own pages
  m`; the viewer and shot3d show a warning, and the page logs one, for a kind with more than four).
* **Alpha-cut layers keep their coverage at a distance.** For a layer with `alpha: true` the page makes its own mip
  levels (view3d/cutmips.js): each level's alpha is scaled until as many texels pass the cut (0.42) as on the full-size
  layer, so thin primaries, tails and tufts on cards do not fade out at LOD 2. Nothing to do in the model; the viewer's
  `?covmips=0` (`shot3d --covmips 0`) shows the GPU's plain mipmaps to compare.
* **Lights and emitters as data** (FX draws them): `K.light({ bone, pos, color, size, day, night, flicker, when:
  'always' | 'shot' | 'work' | 'research', team })`, `K.emit(type, { bone, pos, dir, rate: n | { state: n }, life,
  speed, spread, rise, size: [a, b], color, color2, alpha, when, team })`. `team: true` (or 0..1, how far) takes the
  owner's colour.
* **Lights and emitters as state.** Both take the conditions of `meta.variants`, and all that are given must hold:
  `damage: [lo, hi]` (0 whole .. 1 destroyed), `built: [lo, hi]` (construction 0..1), `upgrade: id` (the owner has
  researched it), `variant: name` (on only while that variant bit is) and / or `unless: name`. Their strength (a light's
  brightness, an emitter's rate) can follow the clip that plays, `curve: { clipOrState: [k0, k1, ...], default:
  [...] }` (values spread evenly over the phase, looped for a looping clip), and a driver channel, `channel: name`
  with `base` and `chRate` (k = base + chRate x value, clamped 0..1). A light or emitter on a bone that a clip
  scales fades with it and is off at scale 0 (`scaled: false` to ignore). **On a building, lights and emitters are
  off while it is under construction** unless they give a `built` range of their own (`built: [0, 1]` for one that
  burns throughout, `[0, 0.99]` for a builders' brazier) or a `damage` range (a hurt building site still smokes).
  Examples: a lantern hung on the scaffold, `K.light({ bone: 'pole', built: [0, 0.99] })`; a forge glow that pulses with the work clip, `curve: {
  work: [0.4, 1, 0.6, 1] }`; a fire on the roof from half damage, `K.emit('fire', { damage: [0.5, 1], ... })`.
  The viewer gates them the same way (its `damage`, `built`, `variants` and clip).
* **Sockets:** `K.socket(name, { bone, pos })`: where cargo, riders or a cradle's work go (see below).

## LOD 2

LOD 2 is drawn only when the model's bounding sphere is under about 32 px high on screen (a far zoom, a lower quality
tier, a small window) and as the shadow caster of LOD 1. At that size a player reads two things: the outline and the
patches of colour. So LOD 2 is LOD 1 seen from far away, not a simpler model:

* **The same outline as LOD 1.** Drawn at the switch size from the game camera, LOD 1 and LOD 2 should give the same
  silhouette. Spend LOD 2's triangles on what makes the outline: round bodies stay round (an eight-sided hull, not a
  four-sided one), a stack keeps its flared crown, gun barrels keep their muzzle brake, feet keep their toes (a flat
  three-toed outline is cheaper than a block and reads better), a vault keeps its curve and its arched ends, a
  ventilator is a drum, never a spike.
* **The same colour blocking as LOD 1.** Every patch of colour LOD 1 shows from above stays, with the same material:
  a gun's dark lid, brass bands and collars, the light band of a spring sleeve, the stone ring round a hut's foot, an
  awning over a lit door, a glow in a doorway. A part that vanishes leaves the colour of whatever is behind it, which
  is usually wrong (a hut's lit wall where LOD 1 showed grey stone).
* **Nothing spent inside the outline.** What lies flat on a surface becomes a flat shape facing out
  (`new THREE.ShapeGeometry`, `CircleGeometry`, `PlaneGeometry`: a plate, a greave, a door at the back, a skylight's
  glass); what is a pixel proud of a surface of its own colour goes (pilasters, buttresses, brick on brick); thinner
  than a pixel goes (hand rails, tie rods); caps hidden inside a joint go (`caps: false`).
* **Flush glass is matt.** A window that LOD 1 recesses into the wall is flush at LOD 2; give it a dark, rough glass
  without day glow, or it mirrors the sky and turns bright where LOD 1 is dark.
* **Baked colours come from LOD 0.** The bake carries LOD 0's occlusion and grime to LOD 1 and 2 by nearest vertex, so
  LOD 2 is not flatter or lighter than LOD 1; keep materials identical to LOD 1 for that to hold.

Check it on the viewer's LOD sheet (`node dev/shot3d.js <id> lods`): its bottom row shows LOD 1 and LOD 2 side by
side at the switch size, pixel for pixel, enlarged, and their difference amplified four times, with the mean
difference and the count of pixels that differ by more than 24 levels. Aim for a dark difference image with no shape
in it; what remains should be noise on leaves and edges, not a part.

## pose(P, clip, phase, o)

A pure function: set `P.B[bone].position / quaternion / rotation / scale` for `clip` at `phase` (0..1; loops must
end where they begin). `o = { t (s into the clip), dur, phase, loop, data }`; `P.world(bone)` gives a bone's
model-space matrix as posed so far (for IK). Bones start each sample at rest, so set what moves. Scale a bone to 0
to hide what hangs on it (muzzle flashes, a spent case between shots). It is only ever called at bake time.

Damage and construction reach the pose in three ways, none needing a second copy of the geometry: the **`damage`
and `built` channels** (0..1) drive bones like any channel (`drivers: [{ bone: 'roof', channel: 'damage', axis:
[1, 0, 0], rate: 0.25 }]`: the roof sags as the building is hurt); **damaged clips**, `X_dmg` beside any clip `X`,
played instead of it from `meta.damagedAt` (default 0.5) on (`idle_dmg`, `work_dmg`: a limp, a broken crane's
stutter); and parts shown or hidden by a **variant with a damage range** (`meta.variants: [{ name: 'broken',
damage: [0.6, 1] }]`, `K.mesh(..., { variant: 'broken' })`).

Buildings play `work` while they produce and **`research`** while they research (when the model has one; else
`work`). The roster knows which from `e.research` (or the `researching(e)` option of `makeActors`); lights and
emitters may say `when: 'research'`, and an emitter's `rate.research` falls back to `rate.work`.

## Models on a shared rig (view3d/anim/)

People, beasts, fliers and crawlers share motion rigs: `anim/humanoid.js`, `anim/quadruped.js`, `anim/winged.js`
and `anim/crawler.js`. They have no engine in them. `skeleton(p)` gives the bones, each with its head and tail in model
space (y up, facing +z, in tiles, every rest rotation the identity). `pose(clip, phase, p, o)` gives each bone a
`{ q, t, s? }` in its parent's frame: local = T(head - parent.head + t) x R(q) x S(s), where `s` is a number or
`[x, y, z]` (uneven scale lights right: skinned normals go through the inverse transpose). Such a model does not write bones or poses of its own. It says which rig and preset it uses, and hangs
its skin and parts on the rig's bones:

```js
import * as QUAD from '../anim/quadruped.js';
import { fromRig } from '../kit.js';
const R = fromRig(QUAD, 'wolf', { clips: { stand: { from: 'sitDown', reverse: true } } });
export const meta = { id: 'wolf', kind: 'unit', class: 'medium', radius: 0.3, height: 0.5, clips: R.clips, gaits: R.gaits };
export function build(K, { lod }) { R.bones(K); /* parts and skins on the rig's bone names */ }
export const pose = R.pose;
```

`view3d/models/rigtest_quad.js` and `rigtest_human.js` are complete examples: mannequins of rods on every bone.

**What fromRig bakes. This is the contract actors.js plays.** Each clip in `meta.clips` has `{ dur, loop, frames }`,
plus the fields below where they apply.

* **Idles.**
  * `idle`, `idle_v1` ... `idle_v{n-1}` (`idles: n`, default 3) are idle variants. The humanoid rig's variants are
    `idle:k`; the other rigs vary their idle with `seed: k`.
  * actors.js picks one for each instance by its seed and offsets its phase.
  * Idles are baked at 15 frames a second by default (`idleFps`).
* **Gaits.**
  * Every gait the preset has is baked under the rig's own name, with `dist` (tiles one cycle covers, from
    `stride(clip, p)`). The wolf has walk, trot and gallop; the toad walk and hop; a humanoid walk and run.
  * `meta.gaits = [{ clip, speed }]` lists them in ascending speed. `speed` is the tiles/s at which that gait looks
    right: the rig's own figure, or stride / duration.
  * `walk` is always the slowest gait.
  * actors.js blends the two gaits that bracket the unit's speed, each with phase = distance / its `dist`.
* **Attack and ready.**
  * `attack` carries `hit`, the phase 0..1 at which the blow lands or the shot leaves.
  * `ready` is the pose held between blows: the rig's own `ready` clip where it has one (humanoids), or else the
    attack held still at its ready phase (quadruped attacks start and end on it).
  * actors.js plays `ready` while it waits for the cooldown, and starts `attack` so that `hit` falls on the shot.
* **Turning in place.**
  * `turn_l` (and `turn_r` where the rig has it) carry `turn`: the radians the body turns over one play of the
    clip, + = left (counter-clockwise seen from above).
  * Any yaw of the rig's root is stripped from the baked frames, so the facing stays with the instance. actors.js
    turns the instance by `turn` per play and plays the clip at phase = angle turned / |turn|.
  * Neither rig yaws its root today; the strip is a safeguard.
  * A rig with a turn one way only gets the other as its mirror image: `turn_r = { from: turn_l, mirror: true }`
    (each bone takes its partner's motion, `fooL` / `fooR`, `foo_l` / `foo_r`, `foo.L` / `foo.R`, reflected in the
    body's middle plane; `turn` changes sign). `mirror: true` works on any clip.
* **Other clips.** `death`, and `fly` for winged rigs (`cruise`, or `flap` where a preset has no cruise).

**Options.**

* `clips: { name: 'rigClip' | { from, seed, o, fps, loop, reverse, mirror, hold, hit, turn } | null }` adds clips or
  replaces the defaults; `null` drops one.
  * `reverse: true` bakes the clip played backwards as a clip of its own, so standing up is sitting down reversed.
    `hit` and `turn` are mirrored with it.
  * `hold: phase` bakes one pose held still.
* `fps` (default 30), `idleFps` (default 15), `with` (preset fields to override) and `o` (inputs passed to every pose
  call, such as `{ tired: 0.5 }`).

**Bones.**

* The rig's `root` becomes the kit's root. Every other bone keeps its name, so a part goes on `{ bone: 'head' }` and
  a skin weights `head`, `neck` and so on.
* A bone the rig scales (a toad's throat sac) scales everything on it.
* The skinned normal is the skin matrix times the normal, normalised later by three.js. That is exact for uniform
  scale and only approximate for strongly non-uniform scale.
* **Sockets** (`K.socket`) can sit on rig bones like any other.

**Per-instance inputs.** The rigs take continuous per-instance inputs (`look`, `aimYaw`, `bank`, `climb`). Baked
clips cannot carry these. Turn them with drivers instead (`meta.drivers` on the rig's bones, fed by channels), or
bake a few values as separate clips.

**Cloth on the humanoid rig: the cloak chain and the cape.** `parts/court_hunt.js` `hunterCape(F, o)` lays a cape or
a mantle on a figure and skins it; `anim/humanoid.js` swings it.

* The cloak hangs on two chains of three links each, `cloak_L1..3` and `cloak_R1..3`, made by `hunterCape` when the
  kind's rig set has none. Each tick of a pose, `cloak()` hangs each link by gravity (a little with its parent), lets
  the clip stream or sway it (`clothLag` in an action set: the cloak answering a jolt a beat late), then pushes it out
  of capsules round the trunk, the hips, the thighs and the shins (`cloakColliders`, `cloakPush`; radii in `CLOAK_R`,
  set so that the rest pose touches none), only up and back, never sideways through a leg, and lays a link that
  would end under the ground along it (`floor`). A link keeps its parent's turn about its own line, so the two sides
  stay one sheet when the chest turns.
* The cape's weights (`wts` in `hunterCape`) are one smooth field: the chest at the collar and down the middle of the
  back, the clavicles over the shoulders, the upper arm at the shoulder's point (`armRide`) and down a short mantle's
  flap (`armFollow`), the chain link by link below the shoulder blades, and where the cloth lies on the skin an
  average of the skin's own weights round the point. `weights: 'v8'` gives a cape the weights it had before that
  field (the skin's weights under each vertex by a ray, two links of the chain): the Oracle's, Thornspear's and
  Veilblade's capes are cut for those, and the smooth field put them inside the body more often.
* `pin: [{ a, b, r }]`: capsules in the rest pose (the model's frame) for something strapped on over the cape, a quiver
  or a pack. Under them the cloth keeps to the chest and does not swing through the strapped thing; it swings free from
  their edges. The Archer pins her cloak under her quiver, its line taken from `BOW_QUIVER`.
* Measure with `node dev/cloth3d.mjs --kinds a,b [--parts 1] [--edges clip@frame]` (cloth vertices inside the body
  or under the ground, edges stretched past 1.35x, per clip and per part) and `node dev/joints3d.mjs` (joint angles
  past what a body can do).
* The war bow (`court_war.js warBow`: `length`, `nock`, `draw` and `flex`, how far the rig pulls the string and turns
  the limbs at the full draw, so the string is made to leave the belly where it will then): measure the string against
  the limbs with `node dev/bow3d.mjs` (every frame of every clip: string points on the target's side of a limb, past a
  tip, how far it stays off the belly, how far the drawn string leaves the bow's plane; `--look out.jpg --at
  clip@phase,... [--red 1]` draws the bow alone, whole and both tips close, without a browser).

**The Archer's quiver and arrow** (`BOW_QUIVER` in `anim/humanoid.js`: `pos`, `rot` in the pack bone's frame, `len` of
the quiver, `arrow` the arrow's length, `out` how far the arrows stand above its mouth; all times the prop scale). The
model builds the quiver (`warQuiver`), its standing arrows and the cloak's `pin` from it, and the shot reaches into
it: the string hand takes the next arrow by the shaft above the mouth, draws it out forward over the shoulder, turns
it onto the line of the shot and lays it on the string (`bowShot`, timeline `BOW_T`). Change the quiver there and
the model and the clip follow; keep `len + out` about `arrow`, or the arrows float in it or sink.

**Imports.** A model imports only relative paths (`../kit.js`, `../anim/...`), never the bare `three`: models are
also baked in workers, which have no import map. Use `K.THREE` for three.js.

## What an instance carries (per frame, from actors.js)

* place, facing, team colour, opacity (cloaked units are faint, corpses fade);
* the clip for its state: a cast plays `cast_<ability>` (the ability's name as the snapshot gives it), falling back to `cast`;
* two clips and a blend (a new clip fades in over 0.2 s), and the hit reaction in a third slot;
* `built` (a rising cut, unless the model has a `build` clip: the walls glow along the cut, the inside faces of
  a building show dark through the opening; floors and ledges under the cut stay unlit), `damage` (scorch patches),
  `flash` (a hit);
* **12 driver channels.** The roster fills the standard ones: `aim`, `aim0`..`aim4` (face minus `e.turret` /
  `e.turrets[i]`; for an entity with no turret, the angle from its facing to what it shoots at, from `e.aimX`, `e.aimY` (map px) or the `aimAt(e)` option, held for a cooldown after the shot, eased back to 0. The game sets neither today (only the stress page does), so in play a turretless unit's `aim` stays 0 and it shoots along its facing, which the simulation turns to its target); a kind with a free anti-air turret, data `aa.turret`, turns it from its flak shots alone (`e.aaT` / `e.aaA`, set by game.js's shot handler instead of `fireT`) on `meta.aaChannel`, else `aim0` when the model has that channel (the gun wagon: its main gun on `aim`), else `aim` and `pitch` (the Dreadnought); a flak shot plays `attack_flak` when the model has it. A kind with secondary weapons (data `weapons`: the Landship, the Colossus) plays `attack` on its main weapon's shots only, and `attack_<weapon>` (`attack_flame`, `attack_autocannon`) on that weapon's when the model has the clip; other weapons' shots restart no clip), `pitch` (`e.pitch`: in the game index.js sets it from the main gun's target, `e.tgt`, for the kinds the snapshot sends a target for; else the elevation to `e.aimX` / `e.aimY`, `e.aimH` tiles high), `pitch0`.. (`e.pitches[i]`), `trackL` / `trackR` (tiles each side has
  covered, wrapped at `meta.trackWrap`; give the wheel driver `rate: 1 / wheelRadius`), `steer` (turn rate, rad), `turn` (the turn rate itself in rad/s, + counter-clockwise seen from above, smoothed over about 0.25 s and held to 8 either way: a skirt, cape or tail driven by it with a small `rate` lags a turn and swings out after it), `walk` (tiles walked, wrapped the same way), `climb` (vertical speed, tiles/s, + up, at most 3 either way: `e.climb` when the client gives it, else measured from the drawn height and eased like `steer`; a flyer's pitch into a climb, with a driver `rate` turning tiles/s into radians), `damage` (0 whole .. 1 destroyed; a building site by the damage it has taken, not by its rising health: `view3d/health.js`), `built` (construction 0..1); any
  other name comes from the kind's entry in `INSTANCE` (below), else the `channels(e, name)` option of `makeActors`. Several bones may share a channel, each with
  its own `rate`, and a bone may take several drivers (a yaw and a pitch); a bone may sit under at most four drivers in
  all, counting its own (`rig.MAX_CHAIN`). For a person's aim: `aim: [{ bone: 'spine', share: 0.35 }, { bone: 'chest',
  share: 0.45 }, { bone: 'neck', share: 0.1 }, { bone: 'head', share: 0.1 }]` takes all four, so a pitch must then go
  on fewer yaw bones (say yaw on chest 0.8 and head 0.2, pitch on spine 0.3 and chest 0.7);
* **24 variant bits**, by name from `e.variants`, the `variants(e)` option, or the conditions in `meta.variants`.
* **Variant groups** (faces, later skin tones, helmets, packs): bits of which an entity shows exactly one (or none, if
  the group has a `null` choice), picked by weight from a hash of its id, so a man keeps his face for life and every
  machine draws the same one. Declare them with `group: 'face'` (and `weight`, default 1; `none`: the weight of
  showing none of them) on the variants, or `meta.variantGroups`. A bit of a group named by `e.variants` or the
  option replaces the pick. In use: the Concord infantry's faces (`SD.variants(kind)` of view3d/parts/skin_dress.js: the
  kind's own painted face, or a ginger or a grey one, the own face twice as often as each other). The budget counts what one instance can draw: of a group's parts only its heaviest choice, of
  a loose bit the heavier of its on and off parts (hidden parts collapse in the vertex shader and cost no pixels); the
  bake report and the viewer print that count and the full one beside it when they differ.

**Per-instance values from the game** (`INSTANCE` in `actors.js`): one table, by game kind, of how an entity feeds a
model's own channels and variant bits. `mortar: { ch: { range: (e, c) => ... } }` feeds the channel `range`;
`hollow: { vb: { c1: (e) => e.extra.ch >= 1, ... } }` sets the bit `c1` when the function returns true. `c` gives
`c.data` (the kind's `data.json` entry), `c.ent(id)` (another entity) and `c.a` (the actor; keep state in `c.a.st`,
e.g. `crank()`, a value turned toward its goal at a steady rate). `atk: (e, c) => clip` picks the attack clip at each
new shot instead of `attack` and `meta.attackClip` (a name the model lacks plays `attack`): the Gyrocopter plays
`rockets` at an aircraft once Sky Rockets is fitted (`fl` bit 18). Read what the snapshot carries (`e.fl`, `e.extra`,
`e.ab`, `e.tgt`) or the client keeps (`e.shotX` / `e.shotY` / `e.shotT`: where the last shot went, kept by
`actors.event(ev)`). A new need is one line there; a name the model does not declare is skipped. In use: the Siege
Mortar's `range` (0 at `minRange` .. 1 at `range`, from its target or its last shell, held between shots) and the Brood
Hollow's `c1`..`c6` (stored brood charges, `extra.ch`: a full pod per charge, a husk for each spent one). The viewer
runs the same entries on a made-up entity: `viewer.html?ent={"extra":{"ch":4}}`, `shot3d --ent '{"shotX":352,"shotY":0}'`.

`clip: (e, c) => name | [name, ms] | { clip, phase } | null` plays a kind's own state clip ahead of walking, flying and attacking: a
name is held (looped) while returned, `[name, started]` plays a one-shot once (`c.now` is the frame's time, state in
`c.a.st`). In use: the Aerostat's `assemble`, the Dirigible's `load` / `unload` / `boost` and the Dusk Owl's
`load` / `unload`. The Aerostat's `cast_drop` is set by the `drop` event (the carrier nearest where it was sent).

**The snapshot's flag bits a model may rely on** (`fl`, packed in `snapshot()`, section game_d.js of sim_bundle.js;
line numbers as of this writing). The meaning of bits 18 and 21 depends on the kind:

| Bits | Kind | Meaning | Set by (sim_bundle.js) |
|---|---|---|---|
| 0 | any unit | moved this tick | `if (e.moved) fl \|= 1` |
| 9..12 | transports | cargo load (supply, at most 15) | 6226 `fl \|= min(15, cargo_load(e)) << 9` |
| 18 | burrowers, chargers, divers | burrowed / charging / diving | 6227 |
| 18 | kinds with an `aaUp` or `aa.upgrade`, not `mites` | the research's anti-air weapon fitted (Gyrocopter Sky Rockets, Dreadnought flak, Rocketeer fuses) | 6230 |
| 13..15 | kinds with `mites` (Aerostat) | Mites on the rack (0..5) | `(e.mites << 13)` |
| 20 | kinds with `mites` | a Mite being made (how many are queued: `ab.mite[2]`, the entity's abilities) | `e.mite_q > 0 ? 1 << 20` |
| 27 | kinds with `mites` | auto-assembly on | `e.auto ? 1 << 27` |
| 18 | Dreadnought | the Flak Turret fitted: the `flak` bit; its flak shots (the `aa` weapon, by the shot event's weapon) play `attack_flak` | 6230 |
| `ab.fuse` | Dreadnought | `[seconds left, fuse]` while self-destructing: `self_destruct` at phase 1 - left / fuse | 6187 (`abil_state`) |
| `extra.sp`, `hx`, `ht` | Dragon Roost | Sprigs given, hatching %, seconds left (-1 before it starts): runes r1..r8, cracks k1..k5, `hatching`, then `hatch` once when `ht` goes back to -1 from hx 90 or more | `boss_extra()` (game_e.js), put in the snapshot by `Object.assign(extra, this.boss_extra(e))` |
| `extra.ctrl` | neutral buildings (Ancient Spire, Relic Engine) | the player holding it: the Spire's `held` bit and clip, and the holder's colour on the model | `if (e.ctrl != null) extra.ctrl = e.ctrl` |
| 19 | any unit | an illusion | 6232 |
| 21 | Briar Archer (`empower`) | empowered arrow nocked | 6239 |
| 22 | any unit | auto-attack switched off | 6240 |
| 23 | bosses | the Dragon landed | 6883 (`boss_flags`) |
| 24, 25, 26 | any unit | rooted, slowed, shredded | 6233..6235 |
| 28 | any unit | Afterburner / boost running (`boost_t`) | 6236 |
| 29 | any unit | grounded (`ground_t`), or a boss on the ground | 6231, 6884 |
| 30 | bosses | weakened by a Roar | 6881 |
| 18 | Court town halls (buildings) | embers: coal mined lately | the building branch below 6240 |

Bits 18 and 21 are shared between kinds as above; a kind never has two meanings at once. (Until the Aerostat's Mites
moved to 13..15 and 20, they sat in 18..23 and clashed with bits 21, 22 and 23.)

A building is always drawn at face 0: the simulation turns an armed building's `face` to its gun's bearing
(`b.face = ta` in the tower update), which the aim channel shows on the turret while the body stays as built.
**Armed buildings** play their attack clip as units do (a shot's clip takes precedence over work and idle; not while
under construction or refitting), aim from where their last shot went (the simulation sends no target for buildings),
and lights with `when: 'shot'` show for 0.06 s after each shot whatever clip plays. The effects layer asks
`fxCtx.hasClip(kind, name)` (a real model's clip) and `fxCtx.ownFlash(id)` (the shot's own clip plays now).

**Drawn off the simulated place.** A melee kind declares `meta.reach` (tiles ahead of its centre its blow reaches,
as drawn); the simulation keeps bodies apart and counts a melee hit from further, so during a blow the body is drawn
toward its target until the reach lands on the target's surface (its centre less its data radius): eased in over the
wind-up (the clip's `hit` phase; for a blow at phase 0, the last 0.25 s before the next one) and back over the settle,
at most 0.6 tile, never past another unit's centre. A kind with a `skid` clip skids when its facing swings by more
than 120 degrees within a quarter second of running at 0.7 of its speed: the clip plays once and the body follows its
own travel and turn (the model's `export function rootMotion(clip, u) -> { x (left), z (forward), yaw (+ left) }`,
in tiles and radians from where it began, else the clip's `dist` eased out and `turn` eased in), then eases back to
the simulated place over 0.4 s. Selection rings, health bars and effects' ground marks stay on the simulated place;
the shadow follows the body.

A hatched beast unfolds from 0.6 of its size to full over 0.3 s, with a little overshoot, from the moment its cocoon
splits: fx.js matches the cocoon to the new unit (its one place for that, `extra.cc`) and calls `ctx.hatched(id, 0.3)`.
The scale rides in the instance's seed (`RIG.instanceSeed`). The effects layer also gets `ctx.deathDur(id)`, the length
of the death clip the instance plays (variant and damaged version included). Aircraft are drawn turning slower than
the simulation turns them; everything tied to the model (muzzles, clip events, turret and aim channels) uses the drawn
facing, shots still go to the real target, and selection rings and bars follow the entity, not its facing.

A building's state for its clips, lights and emitters (`work`, `research`, `idle`) comes from its queue: working while
a finished building's queue runs and is not waiting for supply (`extra.q`, `extra.qw`), hatches (`extra.cc`) or refits
(`extra.cv`); `research` when the item in hand is an upgrade; idle while under construction. The viewer and shot3d set
`built`, `damage`, `state` and `variants` independently (`--state work`); a building's state defaults to its clip's
(`work` for the work clip, `research` for research, else idle), and damage and built also switch the variants of
their ranges, as in the game.

A bone may take two drivers of different channels, e.g. a flyer's body banking by `steer` about z and pitching by
`climb` about x: `drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1] }, { bone: 'lift', channel: 'climb',
axis: [1, 0, 0], rate: -0.15 }]` (they apply in the order listed).

Sockets: `actors.socket(id, name)` gives a socket's `{ x, y, z, yaw }` in the world for an instance drawn this frame.
An entity with `e.attach = { to: id, socket: name }` is drawn there (one frame behind its carrier); a cradle shows a
kind being built the same way, with that kind's `build` clip.

Dropped units (the Aerostat's Mites): the carrier puts a socket named `rack` (or `rack0`, `rack1`, ... for several
drop points, used in turn) where the drop leaves the hull. The dropped kind's `drop` clip (one-shot) carries the whole
fall itself: it starts with the unit `o.dropH` tiles above its ground origin (`dropH`, a bake-time model option, so one
height per kind: the rack's height, default the Aerostat's `meta.fly` less the rack's drop below its centre) and
lands at the origin by the clip's end. The client spawns the entity at the ground point under the rack (from
`actors.socket(carrierId, 'rack')`, which also places the drop's effects) and sets `e.dropT` (ms, the spawn time):
actors plays `drop` once from then, before anything else. **What the game really does:** the simulation does not
spawn Mites under the carrier. On a drop it puts each one at once on free ground in a 3 x 3 block of tiles round the
carrier's tile (so up to about 1.5 tiles out, more when those tiles are taken) and sends `["drop", x, y, n]` (the
carrier's place). actors.js takes that event (`actors.event`): a Mite that appears within 3 tiles of it in the next
second gets `e.dropT` and is drawn moving in a straight line from under the carrier to its landing place over the
clip's fall (until `clips.drop.land`, the phase it touches down, default 0.55), while the clip carries the height. So
the clip falls straight down from `DROP_H` and lands at its origin, as now; the horizontal part is the code's.

Emitters and lights in the game: when `makeActors` is given the effects layer (`opt.fx`, view3d/fx.js), each
emitter becomes an fx emitter that follows its bone (`smoke` on a unit becomes `exhaust`, on a building `chimney`;
`steam`, `sparks`, `dust`, `fire`, `embers`, `motes`, `fireflies` as named; `fairy` becomes motes at up to six of its
`points`); its `rate` follows the state (`idle`, `walk`, `attack`, `work`, `death`), `burst: { every, for }` switches it
on for `for` seconds of every `every`, `night: true` runs it only after dusk, `team` (true: the owner's colour; a number: how far toward it) tints it, as it does a light's glow. Emitters with `when: 'shot'` or of type `muzzle` are the muzzles fx.js asks for (`ctx.muzzle(id, weapon)`); give each a `weapon` (data.json's weapon name: the Landship's
`cannon`, `flame`, `autocannon`, the Dreadnought's `cannon` and `mg`) and a shot leaves from those of its own weapon (all of
them when none is tagged or none match); several of one weapon take turns. Lights are drawn by the actor layer's glow sprites (fx.js has none); `real` and `range` are not drawn yet.
`actors.fxCtx({ visible, me, isAlly })` gives fx.js the `ctx` it asks for, and `actors.died(id, timing)` takes the
death timing `fx.died()` returns.

Units are drawn `unitScale` (default 1.15) larger than authored; buildings are not. Author to the design code's
sizes exactly.

## Baking, caching and baked files

A model is baked once and then reused: nothing in this section changes how a model is written, but it sets two rules.

* **Import only relative paths** (`../kit.js`, `../anim/quadruped.js`), never the bare `'three'`: models, `kit.js` and
  `rig.js` also run in the bake workers, which have no import map. Use `K.THREE` for three.js classes.
* **Keep `meta`, `build` and `pose` free of page state** (no `document`, no `window`): they run in a worker. Detail
  layers may be registered with `K.layer` at file load or in `build`; their painters run later, on the page, only when
  the layer is drawn (in a worker they never run).

Where a kind comes from (`view3d/bakery.js`, used by `actors.js` and the viewer):

1. `view3d/baked/<id>.bin`, written by `node dev/bake3d.js` (every model, and a stand-in for every kind without one),
   used when its hash matches the current sources;
2. IndexedDB (this browser baked the same sources before);
3. a pool of Web Workers (`bakeworker.js`) running `rig.bakeData`, the result then kept in IndexedDB.

The hash covers the contents of the model file, every module it imports by a relative path and everything those
import in turn (its rig in `view3d/anim/`, the parts libraries in `view3d/parts/`), `kit.js`, `rig.js` and
`rig.BAKE_VERSION`. Change any of them and the next load bakes afresh; run `node dev/bake3d.js` and commit
`view3d/baked/` before merging a model change, or players bake it in their browsers.

Painted detail layers are cached by layer name, valid while both the painter's own source and the contents of every
library module the model loads (all of the above but the model file) are unchanged: a fix in `parts/court_tex.js`
repaints every Court layer on the next load. A painter's helpers must therefore live in the painter itself or in a
library module, not elsewhere in the model file. An entry under an old key is overwritten, so the cache stays small.
Until a layer's pixels reach the page (painted in a worker on a cold load) its slice holds the layer's mean colour,
which the bake stores with the kind (`layerMean`), so a model draws in its own palette's mid-tone meanwhile, never white.

Before painting, a layer is looked up in `view3d/baked/layers/`, written by `node dev/layers3d.js` (lossless WebP files
of every layer the roster registers, 16.5 MB, and a manifest): an entry whose painters' sources and every file its kinds
load are unchanged is decoded in a bake worker instead, so a first visit paints nothing. After a merge run
`node dev/bake3d.js --check` first (the layers tool needs fresh baked files), then `node dev/layers3d.js --check`, and
write what it lists with `--only`; a stale entry is never drawn, only painted as before. `?paintlayers` skips them.

URL flags on any page: `?nobin` and `?nocache` skip the files and the cache (for measuring), `?clearcache` empties the
cache first (the console says `[bakery] cache cleared`, the viewer's status line says where the kind came from and
"(cache cleared)"), `?workers=n` sizes the pool. `getBakery().clear()` empties it from a page.

Clips cost video memory by frames x bones: each bone takes 48 bytes a frame, plus 32 for each driver over it (a
Wolf's 1500 frames of 39 bones: 2.7 MB). Long looping idles are the big users: give them `fps: 10` to 15 (the shader
interpolates between frames) rather than 30.

Baked occlusion is cast from LOD 0 only (8 rays per vertex cell, smoothed over the mesh's edges); LOD 1 and LOD 2 take
each vertex's occlusion and grime from the nearest LOD 0 vertex facing the same way, so the LODs carry the same baked
colour. `meta.aoPose = [clip, phase]` chooses the pose it is cast in (default the idle's first frame).
