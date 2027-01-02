# Person-shaped models on the humanoid rig

`view3d/anim/humanoid.js` is the motion of every person-shaped unit of both factions: the skeleton, the proportions,
the props' handling points and a pure `pose(clip, phase, kind, o)` for every clip. A model in `view3d/models/<id>.js`
(MODELS.md) takes its bones and its motion from it and adds only its own surfaces. `view3d/models/rifleman.js` is the
worked example; read it next to this page. It makes the rig's bones and the dressed body with
`view3d/parts/body.js` (`BODY.figure(K, { kind, tunic, trousers, ... })`; its API is documented at the top of that file),
then adds its gear from the parts library (`periodKit`, `rifle`) on those bones.

## The kinds and their presets

Pass the unit's kind id to the rig: `skeleton('rifleman')`, `pose('attack', u, 'rifleman')`. The kind picks a body
preset (proportions, gait character) and an action set (the weapon, work and idle clips), and carries the unit's
`speed` and `cd` from `data.json`.

| Kind id | Preset | Action set | Notes |
|---|---|---|---|
| `rifleman` | soldier | rifle | breech-loader on the `gun` bone, lever on `action` |
| `rocketeer` | soldier | rocket | tube on `gun`, venturi hinge on `action`, the round in `prop_L` |
| `surgeon` | soldier | medic | atomiser in `prop_R`; heal is the attack clip |
| `flamer` | heavy | flame | lance on `gun`; tanks on `pack` |
| `engineer` | engineer | engineer | wrench in `prop_R`, pick on `gun`, sack on `gun` in `run_carry` |
| `sniper` | marksman | sniper | long gun on `gun`, bolt on `action` |
| `archer` | archer | bow | bow in `prop_L`, string bone `string`, arrow bone `arrow` |
| `sentinel` | spearman | spear | spear on `gun`, pennant and mantle chains |
| `oracle` | caster | oracle | staff in `prop_R`, lantern on `lantern_1`, `lantern_2` |
| `stormcaller` | caster | storm | forked staff in `prop_R` |
| `veilblade` | assassin | blades | reverse-grip blades in `prop_L`, `prop_R`, scarf chains |

The Thornweaver is the giant spider of the approved art and is not on this rig.

## Building the skeleton

`skeleton(kind)` returns `{ bones: [{ name, parent, head, tail }], index, preset }`, parents before children, in model
space (tiles, y up, facing +z, the figure's left is +x, standing on y = 0). Every bone's rest rotation is the
identity. Make one `K.bone` per rig bone, in the same order, with `pos` = its head minus its parent's head and no
rotation (skip `root`: the contract makes it). Extra bones of the model's own (a spent case, a flash) go after them.
The skeleton is the same at every LOD.

Statures are to the crown of the head (a Rifleman 0.61); hats, hoods and antlers bring them to the design sheets'
heights. The engine draws units 1.15 larger; author at the rig's size.

## Posing

`pose(clip, phase, kind, o)` returns `{ bone: { q: [x, y, z, w], t: [x, y, z] } }`: per bone, a local rotation and a
translation added to its rest offset. In the model's `pose(P, clip, phase, o)`:

```js
const out = H.pose(rigClip, phase, 'rifleman', { seed: 0 });
for (const n in out) {
  const B = P.B[n]; if (!B) continue;
  B.quaternion.set(...out[n].q);
  B.position.set(B.userData.p0.x + out[n].t[0], B.userData.p0.y + out[n].t[1], B.userData.p0.z + out[n].t[2]);
}
```

The rig is pure (no clock, no randomness), so it bakes. Bones the rig does not set are at rest.

`o`: `seed` (picks the idle and death variant when the clip name has none), `aimYaw`, `aimPitch` (radians; see Aim).
The run accepts `carry` and `bound` (how the weapon is carried and how much flight and lean the run has); a model can
pass them from the `data` its `build()` returns, as `rifleman.js` does.

## Which rig clip for which game state

| Game state (the roster's clip) | Rig clip | Timing |
|---|---|---|
| `idle` | `idle:0`, `idle:1`, `idle:2` | 16 s loop; three variants, each a different plan of shifts, looks and one gesture |
| `walk` (any move) | `run` | one cycle = `stride('run', kind)` tiles: give the model's walk clip `dist` = that, `dur` = `clipInfo('run', kind).dur` |
| `attack` | `attack` | one cooldown (`cd`); the shot or blow is at phase `clipInfo('attack').ev` (0 for guns: the roster's phase 0 is the shot); the flamer's is 4 cd long |
| holding the aim | `ready` (or `attack` at phase 0) | |
| `cast`, `cast_<ability>` | `cast_wall`, `cast_bloom`, `cast_wisp` (Oracle, 0.7 s); `cast_call` (Stormcaller, 3 s); `snipe` (Marksman, 1.5 s); `blink` (Veilblade, 0.4 s) | `clipInfo` gives `dur` and `ev` |
| `work` | Engineer: `work_coal` (pick, 1.2 s), `work_build` (0.6 s), `work_repair` (1.6 s), `work_aether` (2 s), `weld` (3 s); Surgeon: `tend` (kneeling) | |
| carrying | Engineer: `run_carry` (the run with a sack) | same pace as `run` |
| `hit` | `hit` (0.5 s) | not played by the roster yet |
| `death` | `death:0` crumple, `death:1` spun, `death:2` thrown back (Concord, 2.2 s, end on the ground); fey kinds sag to the knees in 1.2 s and fade | |
| Marksman positions | `kneel` (0.5 s), `prone_ready`, `prone_attack` | |
| turning on the spot | `turn_l`, `turn_r` (0.9 s) | |

`clipsFor(kind)` lists every clip a kind has; `clipInfo(clip, kind)` gives `{ dur, loop, ev }`.

## The pace rule

Every person-shaped unit runs (game units move about four times faster for their size than people):
`cadence(kind)` = clamp(1.04 + 0.1 × (speed − 2.6), 0.95, 1.2) × the preset's cadK cycles a second (about two steps
a second), and `stride('run', kind)` = speed / cadence tiles a cycle (2.0 to 2.9). The model's walk clip must use
exactly these (the roster plays the walk by ground covered), or the feet slide.

## Where things attach

* **`gun`** (child of `chest`): the two-handed weapon (rifle, rocket tube, lance, long gun, spear, pick, the
  engineer's sack). Its frame: origin at the trigger hand's grip, +z along the barrel, +y the weapon's top. The rig
  moves it in every clip (aim, recoil, reload, carry, the drop in a death), so a gun mesh needs no motion of its own.
  **`action`** (child of `gun`): the lever, bolt or venturi.
* **`prop_L`, `prop_R`** (children of the hands): one-handed props, at the centre of the palm; +z along the thumb
  (the handle's axis), +y toward the wrist. Bow, staff, wrench, atomiser, blades.
* **`pack`** (child of `chest`): knapsack, tanks, rack, quiver; it lags and bounces in the run.
* **`string`** (bow string centre), **`arrow`**, cloth chains (`cloak_L1/2`, `cloak_R1/2`, `hood`, `mantle_1/2`,
  `pennant_1/2`, `stole_F1/2`, `stole_B1/2`, `scarf_A1-4`, `scarf_B1-4`, `lantern_1/2`), the robe's `skirt_F/B/L/R`
  (and `skirt_F2`, `skirt_B2`): skin cloth to them.
* `PROPS[name]` gives each prop's handling points in its frame (grips, butt, muzzle, breech, nock, point, top), in
  tiles for a figure 0.70 tall: multiply by the kind's height / 0.7. A mesh may be longer than the points (a 0.50
  rifle runs past the muzzle point) but the grips must be where they are, or the hands are off the weapon.

## Aim

The rig turns the upper body toward a target when `aimYaw` / `aimPitch` are given: yaw shared spine 0.35, chest
0.45, neck 0.1, head 0.1; pitch spine 0.3, chest 0.7; at most 70 degrees of yaw and 40 of pitch; pelvis and legs
take none. In the baked contract a bone can take one driver and sit under at most two driven bones, so a model can
give only a part of this to the engine (for example yaw drivers on `spine` and `chest`); the unit itself turns for
the rest.

## Events

`events(clip, phase, kind)` gives what a clip shows besides bones, for effects (a gun's shot is not an event: it is the
attack clip's `ev`); Rocketeer `blast`, `rocketInHand`, `rocketLoaded`, `venturi`; Surgeon `bulb`, `vial`; Flame Trooper `jet`,
`pilot`; Engineer `show` (which tools are visible), `sparks`, `steam`, `fill`; Archer `arrow`, `draw`; Oracle
`lanternGlow`; Stormcaller `gather`, `strike`, `whip`; Veilblade `dissolve`, `form`; fey deaths `fade`. In the baked
contract most of these become emitters with `when: 'shot'`, or bones scaled to nothing outside their window (as
`rifleman.js` does with the spent case).

## Checking a model's motion

`node dev/anim_humanoid.js checks --preset <kind>` measures the rig itself (foot slide, ground, knee and elbow
limits, hands on the grips, stride). `node dev/shot3d.js <id> sheet|lods|strip|walk` shows the model through the
real pipeline; `walk` slides the ground at the game's speed, so feet that slide on the model show there.

# Four-legged models on the quadruped rig

`view3d/anim/quadruped.js` is the motion of the Court's four-legged units: the skeleton, the proportions and a pure
`pose(clip, phase, preset, o)` for every clip. Its gaits are tied to distance (a cycle is `stride(gait, p)` tiles),
the legs are solved to planted paws, and the extra bones (cloth, quills, sacs, eyes, a howdah) move with the body.
`view3d/models/wolf.js` is the worked example; read it next to this page. `view3d/anim/preview_quadruped.html` shows
any preset with plain shapes, and `dev/anim_quadruped.js check` measures every clip (foot slide, paws below ground,
joint angles against a dog's range, head steadiness, loop seams).

## The kinds and their presets

`PRESETS[id]` is the body; pass the preset object to `skeleton`, `pose`, `clipInfo`, `stride`, `gaitFor`.

| Unit (data.json id) | Preset | Speed | Gait at that speed (`gaitFor`) | Attack clip, `dur` (= `cd`), ready phase | Extras |
|---|---|---|---|---|---|
| Dire Wolf (`wolf`) | `wolf` | 4.4 | `gallop` (rotary, 1.70 tiles a cycle) | `attackBite`, 0.6 s, 0.667 | `streamerL0/L1`, `streamerR0/R1` (cloth) |
| Thornback Boar (`boar`) | `boar` | 3.2 | `trot` (1.20); `gallop` is its 6.4 charge | `attackGore`, 1.2 s, 0.600 | `quill0..2` (quill), `fringeL/R` (cloth) |
| Mossback Behemoth (`behemoth`) | `behemoth` | 1.7 | `amble` (1.70) | `attackSlam`, 1.8 s, 0.911; `stomp` 1.8 s, 0.583 | `howdah`, `seatL/R` (rigid), `pennant0/1` (cloth) |
| Bog Spitter (`spitter`) | `toad` | 2.4 | `hop` (0.90) | `attackSpit`, 1.15 s, 0.913 | `throat`, `bladder` (scale), `eyeL/R` (eye) |

`clipsOf(p)` lists a preset's clips; `clipInfo(clip, p)` gives `{ dur, loop, stride, speed, gait, turn, hit, ready }`.

## Building on the rig

`skeleton(p).bones` is `{ name, parent, head, tail, kind? }` in model space (tiles, y up, facing +z, every rest
rotation the identity). Make each one a kit bone at `head - parent.head` and hang the surfaces on them in model space
(`K.skin` with weights from the distance to the bones, as `wolf.js` does). `pose()` returns per bone `{ q, t, s }`:
a local rotation, a translation added to the rest offset and, for the scale extras, a per-axis scale.

## Which rig clip for which game state

| Game state | Rig clip | Notes |
|---|---|---|
| `idle` | `idle` with `o.seed` 0, 1, 2 | 12 to 16 s, each seed a different plan of shifts, looks, sniffs, a scratch or a yawn; bake each as `idle`, `idle_v1`, `idle_v2` and pick by the instance's seed |
| moving | the gait `gaitFor(speed, p)`, played by distance | `walk.dist` = `stride(gait, p)`; the slower gaits under their own names with `meta.gaits: [{ clip, speed }]` (the wolf: `walkslow` 0.8, `trot` 2.0, `walk` = gallop 4.4) |
| attacking | the attack clip, looped while the shots come | the blow at phase 0 (`hit` = 0, the convention of every rig library), so the sim's shot lines up; the ready crouch is at `clipInfo().ready`: hold that pose between blows (the wolf bakes it as `ready`) |
| attacking on the move | `p.lunge.clip`: `lungeBite` (wolf), `goreRun` (boar); between blows the run gait with `o.ready = 1` | the engine's `attack_move` / `ready_move`: the preset's run (`p.lunge`: `use`, `speed`, `cycles` strides to the cooldown) with the blow laid over it, one cooldown long and seamless, `hit` = `p.lunge.hit` (late in the clip, so the engine's next wind-up starts early and a chase plays one clip); `o.ready` changes only the head, jaws, ears, tail and quills, never the legs, so the run and its ready version swap without a jump |
| hit | `hit` | 0.4 s flinch, scaled by mass |
| death | `death` | ends on the ground; the toad on its back |
| idle for 8 s | `sitDown`, then `sit` (wolf) | stand up by playing `sitDown` backwards (the wolf bakes it as `stand`); the other kinds `rest` (lying) and `sleep`, entered by `lieDown` and left by `getUp` (presets with `p.lie`: boar, behemoth, toad; front first both ways, the toad a squat), which end and start on `rest` at phase 0 |
| turning on the spot | `turnInPlace` | `clipInfo().turn` radians a cycle; take the root's yaw out and let the instance's facing turn |

## The extras and their lag

* **cloth** (streamers, fringes, pennant): a two-link chain. It trails toward the horizontal behind as the gait's
  speed rises (never past it), flutters at about 5 Hz, and follows the tail's swing a twentieth of a cycle late per
  link. The lag is in the clip, so baked clips keep it; nothing runs at play time.
* **quill**: rises with the attack and when alarmed (the boar's crest).
* **scale**: the toad's throat and bladder swell; this needs per-bone scale in the bone texture.
* **eye**: the toad's blink (a short drop of the lid bone).
* **rigid** (howdah and seats): ride the spine with no motion of their own.

## What the engine needs (requests)

1. **Hold the ready pose.** `actors.js` holds `attack` at phase 0 between shots, which is the blow itself (jaws shut,
   tusks up). Hold the model's `ready` clip when it has one (or `attack` at `clips.attack.ready`).
2. **Gait by speed.** `actors.js` plays one `walk` for every speed. A unit slowed by a crowd, or braking to stop,
   should play the gait for its speed from `meta.gaits` (each by its own `dist`), cross-fading the two neighbours
   with the batch's frame blend (`push(..., frameA, frameB, blend)`) over the upper third of the gap between their
   speeds. `view3d/anim/pack_film.html` does exactly this.
3. **Sit and stand.** No sit state: after 8 s idle play `sitDown` then hold or loop `sit`, and on a move order play
   `stand` (`sitDown` reversed) before the gait. Needs a per-instance idle timer.
4. **Idle variants.** Pick `idle`, `idle_v1`, `idle_v2` by the instance's seed.
5. **Per-bone scale.** `rig.js` must keep `pose()`'s `s` in the baked bone matrices (the toad's throat and bladder).
6. **Reverse playback.** Not needed in the engine if models bake the reversed clip under its own name (`stand`).
7. **Look and aim.** A wolf turning its head to its target is not expressible as a baked clip; it needs a neck yaw
   channel driven per instance.
# Winged creatures: `winged.js`

`view3d/anim/winged.js` is the motion of the Roc, the Dusk Owl, the Glimmerwing, the Elder Dragon and the Stinger
Swarm. It has the same contract as the humanoid rig (read the file's header): `skeleton(kind)`, `pose(clip, phase,
kind, o)` (local `{q, t}` per bone against an identity rest), `CLIPS`, `PRESETS`, `clipDur`, `fk`, and
`clipInfo(clip, kind)`. `view3d/models/roc.js` is the worked example.

## Kinds, rigs and presets

| Kind id | Rig | Flies at (body centre) | Notes |
|---|---|---|---|
| `roc` | bird | 3.3 | span 3.0, seven finger primaries on bones `prim0..6L/R`, beats 1.4 a second, stoops to `p.low` 0.45 |
| `duskowl` | bird | 3.4 | a barn owl: span 1.62, long broad rounded wings, slim body, panniers `panL`, `panR` with hinged covers `lidL`, `lidR` (`p.lid`; `load`, `unload` clips) |
| `glimmerwing` | moth | 3.5 | a moon moth: fore and hind wings, long twisting tails (`tailX`, `tailZ`, `tailTwist`), legs tucked (`tuck`), the dust cast by the wings (`cast`), a deep hover (`deepHover`), perches on six legs |
| `dragon` | dragon | 3.9 | a lean arrowhead: body at `scale` 1.25, span 7.5, six limbs (four legs and two wings), four wing fingers, shoulder `shX` `shY`, legs set out by `legW` with elbows and knees out (IK poles), standing low on `hip` (0.5), neck `neckK`, skull `headL`, tail `tail` (2.6) carried off the ground near it by `tailCarry`; in flight the forelegs fold under the chest and the hind legs back along the tail; landed the wings fold long by `foldA` with the wrists raised above the shoulders as the top line, and held forward in the glide by `glideSweep`, `glideFlex`; a heavy beat (`fwd`, `tipDn`, `upClose`, `cup`); in the glide the neck and tail snake slowly in counter-phase and the body rises and falls (`snake`); the attack's neck darts forward at the flame (the model's `aim` channel on `neck3` turns it toward the target); the landed breath rears the neck through the end of the loop and throws it forward level at phase 0; the landed death lies on one wing (`deathWingSide`, `deathWingElev`); lands and walks (stride `p.stride`) |
| `swarm` | swarm | 3.0 | nine hornets in a ball, one rig (below); mandible bones (`mand`), the cloud (`cloud`) |

## Clips to game states

| Game state (actors.clipOf) | bird | moth | dragon | swarm |
|---|---|---|---|---|
| idle (in the air, still) | `idle` (circling glide, never a hover) | `idle` | `idle` | `idle` |
| moving (`fly`) | `cruise` (beats then a glide) | `flap` | `cruise` | `flap` |
| attack | `attack` (air brawl) or `stoop` (ground target, a whole pass) | `attack` | `attack`; landed `breath` | `attack` |
| cast | | | `sweep` (Inferno Sweep), `roar` | |
| hit | `hit` | `hit` | `hit` | `hit` |
| death | `death` | `death` | `death` | `death` |
| extras | `glide`, `bank`, `flap`, `hover`, `dive`, `pullOut`, `takeOff`, `land`, `perch` | `glide`, `bank`, `hover`, `takeOff`, `land`, `perch` | `flap`, `bank`, `hover`, `dive`, `walk`, `perch`, `land` | |

## The moment of the blow

Every rig library says when a clip's blow lands the same way: `clipInfo(clip, kind)` returns `{ dur, loop, stride,
hit, ev, hits }`. `hit` is the phase of the blow, the shot leaving, a cast's release or a landing; `ev` is the same
number under the humanoid rig's name; `hits` lists every blow when a cycle has more than one (the swarm stings at
`[0, 0.5]`). Looping attacks put the blow at phase 0, so the engine's "phase = time since the shot / duration" lines
up with the sim's shot event. One-shot clips put it where it falls (the Roc's `stoop` rakes at 0.68, `pullOut` at
0.3; deaths give the impact).

## The inputs `alt`, `bank`, `climb` and how to feed them

* `alt`: the body centre's height above the ground. The rig flies its root at `alt - p.hip`. The engine already lifts
  a flyer to `meta.fly`, so a model poses with `o.alt = meta.fly` and moves the root down by `meta.fly` (roc.js does
  this on its `lift` bone). Clips that leave the flying height (stoop, death, land) then drop below the model's
  origin by up to `meta.fly`, down to the ground.
* `bank` (radians, + rolls right): driven through a channel, not baked. A model adds one bone of its own between the
  contract's root and the rig's root (`lift` in roc.js) and gives it a driver from the standard `steer` channel
  about its forward axis. `actors.js` makes `steer` 0.3 times the turn rate, clamped to 0.6, positive when the nose
  turns to the creature's right (yaw = pi/2 - face); `{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 1 }`
  then dips the inner (right) wing and rolls the Roc up to 0.6 rad, the sheet's 35 degrees. The rig's own banking detail (the inner wing a little
  flexed, the tail twisted) is not reproduced this way; baking `bank` at -0.6, 0 and +0.6 and blending would give
  it, at three times the bone texture. The `bank` clip shows it in the viewer.
* `climb` (-1..1, vertical speed over flight speed): not fed today. There is no standard channel for it; the stoop
  and pullOut clips carry their own pitch. If the engine wants birds to pitch when climbing, it needs a `climb`
  channel and a pitch driver (axis `[1, 0, 0]`) on the same `lift` bone; a bone takes only one driver, so that means
  a second bone of the model's own under `lift`.
* `speed`, `look`, `seed`: baked at their defaults (1, 0, 0). Instances differ by the engine's per-instance time
  offset.

## The swarm's nine hornets

One rig for the whole cloud: `root`, then for each hornet `h0` .. `h8` (the body, its head toward +z), `h<i>g` (the
gaster, which pumps when stinging), `h<i>wL`, `h<i>wR` (the wings) and, with `p.mand`, `h<i>mL`, `h<i>mR` (the
mandibles, which open in the attack). With `p.cloud` the nine sit in a tight ball (`ballR` 0.4, `ballH` 0.15) of three
layers by height on a golden-angle spiral; the ball breathes (`breathe`) and drifts as one, each layer sways, and
each hornet darts round its own place on its own rhythm (speed correlation between hornets about 0.1). In flight the
ball draws out into a teardrop along its course; the attack is a dive of the whole ball as a spear, front first, the
stings staggered in time by rank so they do not all meet at the peak; a hit scatters the ball and it regathers; death
drops the hornets one after another. A model makes nine hornet meshes, one per `h<i>`. Losses within the swarm are
not modelled (the sim has one unit).

## Attachments

* The owl's panniers: bones `panL`, `panR` under the body, hanging plumb and lagging the body's pitch, roll and bob.
  A model hangs the panniers' meshes on them; a carried unit's socket goes on `body`.
* The Mite's drop from the Aerostat: the Mite's `drop` clip (crawler.js, below) starts it curled at `o.dropH` above
  the ground (3.8 by default: the Aerostat's rack) and lands it at `hit` 0.55. The Aerostat should give a `rack`
  socket; the engine starts the Mite's `drop` under it when the sim spawns one. If the Aerostat's height differs,
  bake `drop` with that `dropH`.

## Feathers: the Roc on the parts library

`roc.js` builds its wings, tail and body plumage with the Court parts library (`featherWing` 'eagle',
`featherTail`, `plumage`), but not the library's pose (`featherWingPose`: one fold amount and a raise at the
shoulder cannot make a real wingbeat: no lag along the span, no pronation, no fold on the upstroke, no fingers).
Instead the rig's pose drives the library's bones one for one: humerus, forearm and hand take `hum`, `fore`,
`hand`; the five primary fan bones take `prim6, prim5, prim3, prim1, prim0` (turned from the library's rest, feathers
straight back, toward the rig's fanned fingers, the inner ones only part of the way so they fill the hand's
trailing edge); the four secondary fan bones take `sec1, sec1, sec0, sec0`; the tertial bone takes `tert`. The rig's
own wing bones are not made. The tail's five fan bones open with the rig's tail spread. The Dusk Owl can do the same
with the 'owl' variant.

# Many-legged walkers: `crawler.js`

`view3d/anim/crawler.js` is the motion of the Clockwork Spider, the Clockwork Mite, the Cinder Colossus, the
Thornweaver and the legless Sprig, on the same contract (`skeleton`, `pose`, `CLIPS`, `PRESETS`, `clipDur`,
`clipInfo`, `stride`, `fk`) plus `events(clip, phase, kind, o)`.

## Kinds and presets

| Kind id | Gait | Speed, stride (tiles) | Notes |
|---|---|---|---|
| `spider` | tripod, crisp | 4.2, 1.4 | six legs `leg_1..6_a..c`, mandibles `mand_l/r`, clockwork `wheel`, `fly`, `key`; bite lunges 0.06 and stabs both fore legs |
| `mite` | trot, crisp | 3.6, 0.6 | four legs, pins `pin_l/r`, `key`; `windDown` over its last 5 s; `drop` |
| `colossus` | tripod, crisp, slow | 0.55, 2.0 | six pillar legs, `bombard` and `bombard_barrel`, `lift`, sponsons, `flak`, vents, `banners`; `ward` |
| `thornweaver` | tetrapod, soft | 2.1, 1.0 | eight legs of four bones, the fore pair raised holding the web (`web0..`), abdomen and spinnerets `spin1..3`, chelicerae, palps; casts `roots`, `blight` |
| `sprig` | floats | 2.9, 2.4 per bob | no legs |

Leg bones are `leg_<n>_<a|b|c|d>` from the hip outward; odd `n` on the left (+x), even on the right, 1 and 2 at the
front. The Thornweaver's stride is 1.0, not the sheet's 0.7: about two steps a second at 2.1 tiles/s instead of
three, so it reads slow and deliberate (agreed with the lead; noted in the preset).

## Clips to game states

| Game state | Clip | Notes |
|---|---|---|
| idle | `idle` | long and seeded (12 to 16 s) |
| walk | `walk` (`run` where a kind has one) | feet planted: a foot moves back through the body's frame at exactly the walking speed, so `meta.clips.walk.dist` must be `stride` |
| attack | `attack` | phase 0 the blow, the wind-up at the loop's end (`clipInfo('attack').hit` = 0) |
| hit | `hit` | |
| death | `death` | Colossus 4 s, its leg pairs buckling in turn |
| cast | `ward` (Colossus), `roots`, `blight` (Thornweaver) | `hit` the release |
| special | `windDown`, `drop` (Mite), Sprig `work`, `morph` | |

## Events

`events(clip, phase, kind)` gives what a clip shows besides bones: `eye` (the clockwork eyes' light, fading in the
wind-down), `glow` (the Thornweaver's web), `spores` (Blight's spray), `ward` (the Colossus's seams under the ward),
`burst` (its furnaces bursting in death), `recoil` and `lift` (the Bombard), `sparks` (the clockwork deaths). In the
baked contract these become emitters or emissive layers with a time window.

## Checking

`node dev/anim_winged.js checks` measures every winged and crawling kind (wingbeat frequency, tip excursion,
downstroke share, fold, body bob, foot slide, feet down, IK shortfall, loop seams); `shots` and `films` render
strips and videos of the rigs by themselves. `node dev/shot3d.js roc sheet|lods|strip` shows the Roc through the
real pipeline; flyers are drawn at `meta.fly`.
