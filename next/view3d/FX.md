# view3d/fx.js: effects for the 3D view

Everything drawn in the 3D view that is not ground, unit or building: shots, shells and trails, impacts,
explosions, fire, smoke, steam, spells, statuses, deaths and wrecks, and ground marks. Files:

| File | What it holds |
|---|---|
| `view3d/fx.js` | `makeFx()`: presets, building blocks (flash, explosion, impact, debris...), one handler per sim event, per-weapon shots, entity-state effects, emitters, deaths |
| `view3d/fx/gpu.js` | The three GPU layers: instanced particles, terrain-following decals, ballistic debris chunks. All motion is in the vertex shaders |
| `view3d/fx/atlas.js` | The procedural textures: an 8x8 particle atlas (`TILE`) and a 4x4 decal atlas (`DTILE`), painted on canvases at start |
| `view3d/fx_gallery.html` | Every effect on a labelled grid, looped; game camera and close-up, day, dusk and night; stress test |
| `dev/fx3d.js` | Contact sheets, films and frame-cost measurements of the gallery through headless Firefox |

## Using it

```js
import { makeFx } from './fx.js';
const fx = makeFx(stage, { heightAt, surfaceAt, data: GAME_DATA });   // adds fx.group to stage.scene
// for each sim event in a snapshot:   fx.event(ev, ctx)
// every frame:                        fx.sync(entities, ctx); fx.update(gameTime, gameDt, camera); fx.shake(v)
// when the snapshot carries fd:       fx.fields(snapshot.fd)
```

* `stage`: the stage from `stage.js` (`scene`, `camera`, `light` (the current lighting preset), `sunDir`). Particles
  are lit from the preset's sun, sky and ground colours and fogged with `scene.fog`, so they follow day, dusk and night
  by themselves.
* `heightAt(x, z)`: ground height in tiles. `surfaceAt(x, z)`: `'grass' | 'earth' | 'dirt' | 'sand' | 'snow' | 'mud' |
  'rock' | 'ash' | 'bloom' | 'water'` (anything else is earth). It colours dust and clods, gives splashes on water,
  and picks where prints are left.
* `data`: `GAME_DATA` (units and buildings: radius, size, faction, tags, weapon, abilities). Defaults to
  `window.GAME_DATA`.
* `parent`: an `Object3D` to add `fx.group` to, instead of `stage.scene`.

### `ctx`: what effects ask the client (all optional except `ent`)

| Member | Returns | Used for |
|---|---|---|
| `ent(id)` | `{ x, z, y, h, r, face }` in tiles: the drawn model's position, base height, height, radius, facing (radians, direction (cos, sin) in x, z) | where a shooter, target or casualty is (its kind, owner and whether it is a building are taken from the list `sync` gives, so `ent` need not return them) |
| `muzzle(id, weapon)` | `[x, y, z]`: the weapon's muzzle in the world | where a shot starts (else the top of the model, toward the target) |
| `target(x, z, tid)` | `{ y, mat: 'metal' \| 'stone' \| 'wood' \| 'fey' \| 'flesh' \| 'earth', air }` | impact height and what it is made of (sparks, chips, splinters, motes, dust) |
| `visible(x, z)` | bool | fog of war: effects under fog are not spawned |
| `color(owner)` | `0xrrggbb` | team colour in debris, wrecks, research flourishes |
| `me`, `isAlly(owner)` | | allied-only flourishes (research, rally), the sniper's aim seen by its owner |
| `hasEmitters(kind)` | bool | when a model declares its own exhaust or chimney, fx.js leaves out its fallback |
| `hasClip(kind, name)` | bool | (wanted) a model with a `build` clip grows itself: no growth mound |
| `ownFlash(id)` | bool | (wanted) the shooter's model shows its own shot flash on this shot (its attack clip is playing): the arc leaves out its muzzle knot |
| `died(id, timing)` | | the `die` event hands the timing `died()` returned to the model layer (`actors.died`) |
| `hatched(id, delay)` | | a beast fx.js saw hatching: the model layer unfolds it from `delay` s on (actors.fxCtx) |
| `deathHit(id)` | seconds | (wanted from actors.fxCtx) when the death clip the instance plays touches down: its meta `clips.<clip>.hit` phase times its length (death, death_vN, death_dmg, deathLanded). Every landing (dust kick, clods, heavy landing, a flyer's crash blast and wreck, the Dragon's and the Colossus's fall) is put there; without it the old guesses (`LAND` for flyers, six tenths of the clip for bodies) |
| `deathDur(id)` | seconds | (actors.fxCtx gives it) the length of the death clip the model plays, its variant and damaged version included: the body's landing (dust kick, clods, the ground mark) is put at six tenths of it and the fade after it; without it 0.45 s is assumed |

### Calls

| Call | What it does |
|---|---|
| `event(ev, ctx)` | One sim event, the same arrays `game.js`'s `handleEvent` reads (table below). |
| `sync(ents, ctx)` | The client's entity list (snapshot entities, positions as drawn). Drives burning buildings, construction and research, status marks, exhaust fallbacks, the sniper's aim, fuses and auras, prints in snow and mud, Court hall embers. |
| `fields(fd)` | The snapshot's Thornwall list. |
| `update(t, dt, camera)` | Game time in seconds (pauses with the game), the frame's share of it, the camera for facing. Runs emitters and timed effects and uploads what changed. Effects are timed by `t`, so a frame can be drawn at any time. |
| `shake(out)` | This frame's camera shake in tiles (a Vector3 to add to the camera). Only the largest blasts and boss deaths make one, and it is slight. |
| `died({ id, kind, owner, x, z, y, h, face })` | A death, as from the `die` event (which calls it). Returns the timing the model engine should follow, see "Deaths". |
| `explosion(x, y, z, r, o)`, `impact(x, y, z, mat, size)`, `bloom(x, z, r, dur)`, `ping(x, z, kind, dur)`, `marker(x, z, col, attack)` | Direct calls for the client and model engine (tiles). `marker` is the move / attack-move order marker. |
| `track(x, z, heading, tile, size, surf)`, `decal(tile, x, z, size, rot, life, o)` | Ground marks (for `tracks.js`: prints, ruts, treads by `DTILE`). A print is styled by the ground under it (`surfaceAt`, `surf` only as a fallback): in snow a soft, shallow, slightly blue shadow; in mud dark and lasting; in dirt, sand and ash faint. While the client lays prints, fx.js lays none of its own. |
| `hatch(x, z, scale, owner, flyer)` | A beast hatching from a cocoon of its size (0.5 for a wolf to 2 for the Behemoth). fx.js calls it itself: a Brood Hollow's queue (`extra.cc`) losing a cocoon and a hatched kind of that owner appearing near it within 2 s. It then calls `ctx.hatched(id, 0.3)` (actors.fxCtx), and the model layer unfolds the beast from 0.6 of its size to full from the split on (the one place a hatch is detected is here). |
| `emitters.add(spec)` / `.remove(h)` | Persistent emitters declared by models, below. |
| `setQuality('high' \| 'medium' \| 'low')`, `quality`, `setWind(x, z)` | Tiers (below); one wind (tiles/s) for all smoke. |
| `stats()` | `{ tier, drawCalls, particles, particleCap, frameSlots, decals, debris, born, emitters, timed, uploaded, drawn: { particles, decals, debris }, triangles }`: `drawCalls` counts only the layers drawn this frame, `drawn` the instances drawn, `triangles` theirs |
| `clear()` | Removes every effect and emitter, and restarts the clock at 0 (a new game or a replay seek). |
| `dispose()` | |

### Emitters (declared by models)

`fx.emitters.add({ kind, x, y, z, rate, scale, dir, col, get })` returns a handle: `h.set(x, y, z)`, `h.rate = n`,
`h.on = false`, `fx.emitters.remove(h)`. With `get: () => [x, y, z]` it follows a moving part (return null to pause).
Emitters only run while their spot is visible. Kinds: `chimney`, `smoke`, `steam`, `steamjet` (needs `dir`),
`exhaust`, `furnace` (glow and sparks), `torch`, `fire`, `embers`, `sparks`, `motes` (fey), `fireflies`, `hurtsmoke`,
`dust`. Damage smoke and fire on buildings (below two thirds, a half and a quarter of health) come from `sync()`,
at spots spread over the roof by building size; a model may declare its own `fire`/`hurtsmoke` points instead.

### Deaths

`died()` (and the `die` event) spawns the death and returns how the model should go:

| Kind | Effect | Returned to the model engine |
|---|---|---|
| machines (walker, ironclad, mortar, spider...) | boiler burst: flash, steam jet, bolts and plates as ballistic debris that bounce, scorch, a smouldering wreck mark with oil (its hot glow brief and faint: strong and long, it lay round every wreck as an orange disc) | `{ sink: [1.5, 2], wreck: true, hold }`: the blackened hull is gone into the ground 3.5 s after the death; its scorch and oil stay `hold` s |
| aircraft (gyro, dropship, dreadnought, balloon, courier) | smoke trail as it falls, blast and a heavy landing (dust ring, turf, ground shock) where its own death clip brings it down (`LAND`: the share of the clip at which each touches the ground; the engine does not drop it as well, which buried it) | `{ sink: [landing + 1, 2], wreck: true, hold }` |
| creatures, soldiers, fey | no gore: a dust kick and clods where the body lands (six tenths into the death clip, `ctx.deathDur`, else 0.45 s; a flyer at its `LAND` share), a heavy landing for big bodies (the Behemoth), a dropped weapon that tumbles and lies there (soldiers), leaves and petals (Court), feathers (birds), motes (fey), a faint ground mark | `{ fade: [delay, 2] }`: the body lies 7 s (beasts 8; a big one, the Behemoth's, 1.5) after it lands, then fades over 2 s |
| Landship, Colossus | blasts bursting out of the top and sides of the hull over two seconds (`long`: their fire lasts longer), the boiler, a heavy landing, fires on the hull until it sinks, a wreck mark | `{ sink: [landing + 0.8, 2.5], wreck: true, hold: 80 }` |
| Elder Dragon | in the air its clip falls and touches down half way (meta `death.hit`), 3.3 tiles on along its heading: a smoke and ember trail down to there, a heavy landing and the wreck mark there; landed ('deathLanded') it slumps where it stands | `{ sink: [landing + 1, 2.5], wreck: true, hold: 80 }` |
| buildings | the building comes down by its own model (rig.js `rigCollapse`, driven by `collapse`): a lurch, then along a jagged line low on its walls everything above folds over and drops part after part (see below for how long), walls mostly outward, the roof and the middle crushed into the shell, a building of footprint 2 broken off low and falling over as one piece, away from the camera; a crown of leaf cards (a Court building's) is never folded: it comes apart in clumps that drop, shrink and are gone, a sixth left lying as litter, with a burst of falling leaves, and the bare boughs stand a moment before they go, the fallen wood weathered pale, never black; a hot flash and sparks (Concord) or a crack of splinters (Court) as the top lets go; dust scaled to the footprint, the Court's thinner; holes are torn in what fell, most along the break, and its insides show; its lights and emitters go out. Once down it does not stand about (the owner: units walked through the big wrecks): it blackens as it falls, then settles into the ground and fades with a last low skirt of dust (`fadeSink`), the fall quick (1.8 s for footprint 2, 2.3 s for a Town Hall or a Heart Grove) and everything standing gone 3 s after the death for the small and 4 s for the largest (the owner's 3-4 s). With it: the first blow (blasts inside a Concord building; a green flash and motes for the Court's), in three waves as the parts land pieces thrown off the walls in the building's materials, muted and dusty (bright brick-red and pale chips read as confetti), sparks and small tongues of fire in the shell (Concord) or splinters, bark, green then dead leaves (Court), dust thrown out of the foot (`collapseDust`); what stays is flat: a rubble decal (dusty brown-grey, never red splats) and a scorch for about a minute, a few low pieces no taller than the grass, embers and a thin wisp of smoke dying out in about 20 s | `{ collapse: [0.05, secs], sink: [hold, secs], fadeSink: true, burn: [share, secs], rubble: true }`: the model's built channel is 1 + the collapse's progress (rig.js), its damage 1 + burn (the wreck's soot) |

## How it is made

* **Particles**: one instanced quad mesh, one draw call, premultiplied alpha so lit smoke (alpha), glows (additive:
  alpha 0) and fire share it. Fire (`add: 2`) lays its bright core on like paint, so it covers what is behind it (a
  flame on a blue roof stays orange) and only its dim halo adds light. Smoke is lit by the stage's sun, sky and ground
  colours with a floor of sky and moonlight (never black at night; over snow, by how much of the ground in view is snow, the light from below is a pale cold bounce instead of the hour's olive earth, or dust off snow was olive underneath), brighter on its sun side; smoke over a fire
  (flag 16) is lit orange from below while young. Flashes are capped at brightness 4 and keep their colour. A colour given to one particle (`c0`) holds over its life unless its preset fades between two colours (before, it drifted to the preset's own: a white bolt turned yellow); `fin` and `fout` may be given per particle too. Each particle is written once at birth (position, velocity, birth time, life, sizes,
  gravity, drag, wind, colours, fade in/out, ground height, flags) and moved in the vertex shader. Modes:
  camera-facing, velocity-aligned streak (tracers, sparks, arrows with a fixed length), flat on the ground, upright
  (flames), beam segment, wall panel. Whole effects are written at once with future birth times (a shell's flight,
  trail and blast), so nothing is timed on the CPU. Slots are handed out in blocks of 256, the lowest free block
  first, and only the blocks up to the highest live one are drawn (an idle field draws a few hundred quads, nothing
  at all when no effect is alive); when the layer is full the block that dies soonest is overwritten. Only the written
  slots are uploaded. A small per-frame block at its start holds statuses, auras and fields that follow units.
* **Battle smoke budget**: smoke, soot and damage smoke born in the last few seconds are counted (`smokeLoad`, halving every 1.5 s; `stats().smokeLoad`); past `SMOKE_BUDGET` each new puff is thinner and shorter-lived (down to 40 % and 55 %), so a big fight no longer stands under one grey cloud (a violet haze at night) that hid it.
* **Decals**: instanced 4x4-cell quads that follow the ground (heights sampled at spawn), lit, with an ember glow that
  cools. Scorches, craters, oil, acid, wreck marks, rubble, prints, ruts, Bloom flowers.
* **Debris**: instanced chunks (MeshStandardMaterial, patched): ballistic flight with spin, one bounce, rest, sink.
  Colour, metalness and heat per chunk (hot bolts glow then cool).
* **Cocoons** (`fx/cocoon.js`): five shell petals of woven roots per cocoon, one instanced mesh, moved by matrices:
  they swell out of the ground, split open on their hinges and sink back. Bark and soil colours; light only in the
  seams (a dim grey emissive map), tinted by the instance colour. The hatching (Brood Hollow spawn) glows in the
  owner's colour. The Court's growth over a plot under construction is a low mound (about a third of the building's
  height) with a faint warm seam glow, never the owner's colour, that rises over the first half and parts and sinks
  over the second while the building comes up through its cut. Kinds whose model has a `build` clip grow
  themselves and get no mound (`ctx.hasClip(kind, 'build')`; without it a list in fx.js).
* Decals and debris are drawn the same way, in blocks of 64, up to the highest live block.
* Soft particles fade against the ground plane (`gy`) only: no depth texture is read. A soft billboard stands on the
  ground (its centre lifted by half its upright extent, which shrinks as the camera looks down), and its fade is scaled
  the same way: from the game's camera low dust otherwise sank half under the terrain and faded out. Dust raised off
  the ground is paler than the ground (`paleDust`), or it does not show from above. Fire and flashes feed the bloom
  with values over 1; there are no real lights (a glowing ground pool stands in for the light of a blast).

## Quality tiers

| Tier | Spawn multiplier | Particles | Decals | Debris | Soft fade |
|---|---|---|---|---|---|
| high | 1 | 24576 | 4096 | 2048 | yes |
| medium | 0.7 | 16384 | 3072 | 1024 | yes |
| low | 0.42 | 8192 | 1536 | 512 | no |

Three draw calls in all (particles, decals, debris), plus one shadow-pass call for the debris.

## Everything the 2D client draws, and where it is now

Sources: `game.js` (Effects section: `addP`, `smoke`, `hurtSmoke`, `steam`, `sparks`, `debris`, `scorch`, `shake`,
`explosion`, `MUZZLE_LIGHT`, `bigHit`, `handleEvent`; boss section: `bossBreath`, `bossDecal`, `overdriveAuras`,
`flareDecal`, `bossEvent`, `drawWreck`, `bossDied`; `drawBld`: construction, `upgradeFx`, emitters, `bldDamage`;
`unitAfter`: statuses, exhaust, worker sparks; `drawShots`, `drawAir`, `effectLights`, `drawBeams`, decals, rings,
`stormGround`, `thornField`, markers, `coopEvent`), `tracks.js`. Weapons from `data.json`. Gallery cell numbers in
brackets. Ticked: done in `fx.js`. "Elsewhere": belongs to another part of the 3D view.

### Shots, by weapon

The sim's `shot` events carry only where the shot aims (the glimmer alone adds the target's id), so `shot()` looks up
the entity standing there (`aimedAt`) for the hit's height and material; before that every hit was put at the ground
under the target as 'earth'.

A shot's muzzle flash, tracer and hit marks are scaled by the shooter's drawn size (`drawScale` in
`view3d/drawscale.js`, over the 1.15 they were tuned at), so infantry fire grows with the figures and the Ironclad's
shrinks a little; buildings and capital units keep theirs. Explosions and ground shocks are sized by the weapon's
splash radius (a rocket 0.5 tiles, tank shells 0.6 to 1.1 by the gun's splash, a mortar about 1.1, a mine 1.4). A blast
is crisp and short: a white-hot core for a few frames, a fireball of billows that roll up and burn from yellow to deep
red in a third of a second, each leaving its soot where it burnt out (lit by the fire from below, then by the sun on
one side), tongues of fire, sparks and debris on arcs, a thin pale shock ring racing out over the ground (and a
fainter second one for big blasts), a low skirt of dust that settles within a second, and a scorch (a crater for a big
one) that stays. Smoke thins within one or two seconds; long brown billows hid the fight. A delayed blast shakes the
camera when it lands. Dust off tracks and feet is low, pale, in the ground's colour and thrown back along the way the
unit goes.

| Weapon (units) | 2D | 3D | |
|---|---|---|---|
| rifle (rifleman) | tracer, muzzle flash | small arms at their size: a pin of flame at the barrel and a small puff, a hair-thin pale streak (`bullet`) at about 110 tiles a second, on screen two or three frames, a tick of dust or a spark where it hits, a wisp and a thrown case through the reload (the glowing tracer at 45 tiles a second read as a shell, twenty of them as a light show) [1] | x |
| arc (the Thornspitter, any shooter) | forked bolt, two jags in 150 ms, sparks, small scorch, light at dusk and night | forked white-blue bolt from the muzzle, redrawn once (0.15 s), one fork, muzzle glow (left out when `ctx.ownFlash(id)` says the model flashes there itself), small flash, sparks, light pool, small glowing scorch; about 40 particles a shot | x |
| gatling (gatling tower, engine) | tracer bursts | rapid thin warm streaks (`bullet`), a little smoke, casings [2] | x |
| mg (gyro, dreadnought AA, gunwagon AA) | tracers | tracers up and down, air hits; the big machines' guns at aircraft (Dreadnought, Landship, Colossus, gun wagon: `FLAK`) fire flak instead: tracers and hard flashes with black balls of smoke bursting round the aircraft, not on it [3] | x |
| autocannon (walker) | heavy tracer, small blast | streak pairs a little thicker and warmer than a rifle's, casings, a small bright burst where each lands [4] | x |
| cannon (ironclad, dreadnought, landship, gunwagon, colossus, cannon tower, blockhouse, citadel) | shell, blast, scorch, shake | barrel blast cone and dust, shell with trail, blast, crater; the Landship's main gun also rocks the ground under its bow (a ground shock, no stones, no scuff); towers' shells burst a little bigger. The Colossus's Great Bombard (`bombard`) is the biggest shot in the game: a long tongue of fire and a cone of smoke out of the barrel, a pressure ring racing over the ground under it, a large shell with a thick trail, a blast of radius 2.2 with a column of earth, a crater, a ground shock and a wide slow ring rolling out, and a shake when it lands [5, 19] | x |
| mortar (mortar) | arcing shell, target ring, blast | a tall cough of smoke out of the tube and dust shoved out round it, the lobbed shell on a thin pale thread that lingers (the arc seen from above), a ring closing on where it falls, a blast, a column of earth thrown up and falling back in clods (`earthColumn`), dust left hanging, a crater [6] | x |
| rocket (rocketeer, gyro Sky Rockets) | rocket with trail | back-blast out of the tube's rear (a flash, a cone of smoke, dust driven back along the ground), the wobbling rocket with its exhaust flame, a dense white trail that swells and drifts about two seconds; a shaped burst: a small blast and a jet of fire and sparks driven on along the rocket's flight [7] | x |
| sniper; snipe (marksman) | line, red line for Snipe | the plain shot: a small sharp crack, a hair-thin vapour line gone in about half a second, a thin streak; Snipe (the ability) keeps its heavier line, flash and sparks; aim laser while aiming [8] | x |
| flame (flamer, Landship and Colossus flamers) | flame cone, burning ground | a jet of burning fuel: a narrow white-yellow rod out of the nozzle (streaks along their flight) breaking up into rolling tongues, orange to deep red, black soot boiling off the far half, a faint wavering of hot air over it (a pale wisp: there is no screen-space distortion), tongues standing where it lands, a scorched patch that glows a moment; the machines' flamers half again as big [9] | x |
| thorn (archer, thornweaver, thornspitter, a Behemoth's riders) | thorn line | arrows / thorns in flight: a thin shaft half a tile long (no glow, no motes trailing the archers' arrows), shown at about 11 tiles a second in a visible arc with a faint pale line behind, sticking 0.45 to 1.4 s by what they hit, splinters; riders' arrows leave the Behemoth's howdah [10, 11] | x |
| acid (spitter) | green glob | a compact lit glob of dark saturated bog-green (`glob`) with a small glowing heart, a short trail of drips; a small wet splash of dark green drops, a little fume, an acid stain (on a ground unit, now and then a smaller pool at its feet), and on armour a sizzle of steam and glints for about two seconds (the old big additive pale-green ball read washed out) [12] | x |
| spore (watcher) | spore line | spore puff cloud [13] | x |
| glimmer (glimmerwing) | witchfire orb | the moon moth's cast: a loose drifting cloud of its wing motes (#e0ffe8 to white) in a pale shimmering haze, that settles over the target and hangs there about a second and a half with a little of its haze (by day the motes larger and brighter and the haze denser and a cooler mint, or the cast vanished against bright ground), with a soft flash and ring where it bites (no burst); the wings' own motes are the model's emitters [14] | x |
| melee, bite, gore, talon, sting, wrench (spider, mite, sprig, sentinel, veilblade, wolf, boar, roc, swarm, engineer) | slash marks, sparks | slash streaks, sparks or dust by material, wrench sparks; the Boar's gore as two tusk strokes rising, a heavy hit, a ground shock and earth thrown back from its forefeet; the Thornspear's thrust as a pale line driven along the spear into the target; the hornet Swarm's stings as nine pinpricks one after another at the spear's point (sparks off armour), each after a short dark dart down the dive, no projectile; a blow lands on the near side of the target's body; the Veilblade's cut held a third of a second as two crossing strokes over the target, with a torn shadow [15, 16, 19] | x |
| dragonfire, breath (dragon) | fire breath, burning ground | a jet of fire lasting most of a second (0.8 s, landed 0.95 s), its root read from the model's `muzzle` socket at every step: white-hot rod, rolling tongues, soot, fire standing and burning ground where it lands; Inferno Sweep a band two patches wide [17, 33] | x |
| stomp (behemoth) | shock ring, dust | ground shock (`groundShock`): a dust ring racing out to the weapon's splash radius, low rolling dust, a brief warm ground flash (stronger by night), pebbles and turf, a long low scuff along the blow, a shake; on the event, which the actors put on the clip's `hit` phase [18, 19] | x |
| lightning (stormcaller) | bolt | the storm's event: a thin forked bolt from `STORM_H` (9) tiles up, brightest at the ground and fading out upward, its start and its one fork kept inside the storm's circle; a narrow core, a narrow soft glow, a re-strike at 0.11 s; a brief small flash, a small cold spot of light and a thin ring racing to the storm's edge where it lands, a few sparks, a scorch that fades in a few seconds. No light over the whole scene, no shake (the owner: it took the whole screen) [22] | x |
| chain (chain event) | arc | jagged arc between targets [47] | x |
| grenade, seed (2D only) | arcs | the lob is there for them if they come back | x |

### Events

| Event | 3D | |
|---|---|---|
| `shot` | per weapon, above | x |
| `boom` | explosion by radius: flash, fireball, sparks and debris, dust ring and shock, smoke, scorch / crater, shake when large [19]; on water a splash [21] | x |
| `die` | deaths, above [36-40] | x |
| `blight` | sickly cloud, spores and stain [25] | x |
| `bloomheal`, `heal` | healing bloom of light and petals (its pool of light dimmed by night), heal beams [26] | x |
| `bloomseed` | flowers spreading on the ground [27] | x |
| `cast` | casting flourish (runes, gear) at the caster | x |
| `mark` | a brief ring of pale light closing on the target, then the wisp over it (state, below) [30] | x |
| `warn`, `storm`, `bolt` | Call Lightning has **no cloud** (the owner's call: by day it read as smoke, at night a dark disc hid the units under it). Nothing is drawn over the units but the bolts (see the lightning weapon above), each kept to the storm's circle. The area: a thin ring of soft cold spots laid on the ground at its edge (each at the ground's own height), pulsing over the warning, flaring as a bolt strikes, brighter at night; the ground dark and wet inside; thin rain from just over head height with splashes, static crackling low. `warn` draws nothing (the storm comes in the same snapshot) [22] | x |
| `fieldup`, `fieldbreak`, `fieldgone` (and snapshot `fd`) | Thornwall: a thicket of real briar (`fx/briar.js`, one instanced mesh of a clump of six thick, thorned, arched woody stems) filling the field's whole disc from `fd` (a rim leaning out, the inside on a spiral), dark and with no owner's colour (it blocks everyone), rising from the middle out with soil thrown off its edge (no glow), swaying; trampled, the briar in the massive unit's path is crushed flat along its heading and the rest bent aside; sagging and browning as it withers; by night its bark and leaves give back more of the moon's light (`night(k)`), or it read as a black hole with the units round it [23] | x |
| `entangle` | roots rising, a thin ring of fey light running out to the edge, a few motes; each rooted unit held in vines lit as the ground is, with a faint pulse of green in them and leaves (the glows dimmed by night: added light, they made every rooted unit a lamp) [24] | x |
| `blink`, `morph`, `drop`, `sacrifice` | fey flash and motes, cocoon burst, dust of a drop, sacrifice burst [28] | x |
| `flare` | signal flare: rising star, a soft dim pool of light (dimmer by night: brighter, it lay as a flat beige disc), smoke [29] | x |
| `roar`, `touch`, `flight`, `emerge` | roar ring, touchdown and take-off dust, emerging earth [32] | x |
| `inferno` | Inferno Sweep: fire along the line, burning ground [33] | x |
| `overdrive` | Boiler Overdrive: hot ring, steam [34] | x |
| `stomp` | the Behemoth's slam: the ground shock at the ability's reach, then the wide ring [18] | x |
| `ward`, `wardbreak` | Bark Ward plates, breaking into splinters [31] | x |
| `ff`, `bossnote` | not visual (sound and messages) | - |
| `coop` `ping` | co-op ping ring on the ground [47]; the announcement text and pointer are HUD | x |

### State from entities (`sync`)

| State | 3D | |
|---|---|---|
| construction (`extra.p`) | scaffold dust and sparks (Concord), growing motes (Court); finished: struck scaffold or last growth [42] | x |
| research / refit (`upgradeFx`) | gear (Concord) or rune (Court) turning over the building, allies only [42] | x |
| building damage (<66% soot, <50% fire, <25% blaze) | smoke, then fire with tongues and embers, then blaze [41] | x |
| Court hall embers (`fl` 1<<18 on a building) | embers | x |
| building emitters (2D `emitters`: spark, ember, hurtsmoke, steam) | model-declared emitters [43, 44] | x |
| rooted (`fl` 1<<24), slowed (1<<25), shred (1<<26), tonic (32), roar-weakened (1<<30), empower (1<<21) | vines, frost ring, shred mark, tonic sparkle, weakened glyph, empower glow [30] | x |
| cloaked (`fl` 1<<16) | a soft ring and motes of pale light round the outline; the model's own transparency belongs to the model shader | x (part elsewhere) |
| transport load (`fl` bits 9-12) dropping | the downdraught's ring of pale dust and blown leaves under the Dusk Owl as it sets a unit down | x |
| a massive beast walking (`massive`, not a machine) | a footfall each stride, left and right in turn: pale dust and turf thrown out past the body | x |
| snipe aiming (fl 256) | aim laser | x |
| marked | Wisp Mark: a wisp of pale blue light bobbing over the unit with three motes circling it, and two thin rings on the ground turning opposite ways (lines, not a fill: a soft ring of light under it read as a white plate) | x |
| Dreadnought self-destruct fuse (`ab.fuse`) | blast-radius ring, flashing lamp, smoke and sparks [35] | x |
| Dreadnought self-destruct (`boom` at a Dreadnought whose fuse runs: `selfDestruct`) | the biggest blast after the bosses' ends: a field-lighting flash, a chain of blasts along the hull, a great fireball rolling up into a standing black cloud, a pressure ring over the ground at its reach and a slower ring of dust, plates and burning pieces raining down, a wide scorch, a hard shake; the hull falls burning by its death clip trailing fire and smoke, blasts again where it lands and leaves a smoke column guttering over 25 s [35] | x |
| Landship overdrive (`ab.overdrive`) | hot ring and steam while it lasts [34] | x |
| Bark Ward (`ab.ward`) | bark plates round the unit [31] | x |
| exhaust (walker, ironclad, mortar), worker sparks and motes | fallback puffs unless the model declares emitters | x |
| prints (`tracks.js`: boots, paws, hooves, wheel ruts, tread ruts, walker feet, spider legs, great pads) | prints in snow, mud and sand, fading in 24 s [45, 46] | x |
| flying machines below half health (`drawAir`) | smoke trail and sparks | x |

### Ground marks and the rest

| 2D | 3D | |
|---|---|---|
| scorch, crater | `groundMark()`: soft irregular patches with no rings or rays (the old pit-and-rim crater read as a manhole lid), about half the old size and darkness, tinted by the ground (soot on grass and earth, a notch stronger on grass where its own mottling hid them; a dark blue-grey wet melt on snow laid on a wider pale slush rim; pale ash on rock and ash, tan on sand, none on water), shells 20 to 40 s, buildings 90 s; a spot holding `MARK_CAP` (3) live marks takes no more [5, 19] | x |
| rubble, wreck, scrap, fallen | rubble decal (a ragged heap with the ground showing between the pieces, tinted by the ground: dusted on snow, darker on basalt) and settled debris; wreck mark with oil [38-40] | x |
| bloomheal / bloom flowers, blight, vines | decals [25-27] | x |
| burning ground (boss fireground, inferno) | fire patches with glowing scorch [17, 33] | x |
| mortar / warn target rings | ground rings [6, 22] | x |
| command markers (move chevrons, attack cross) | `marker()` [47] | x |
| muzzle light, effect lights | glow sprites and ground light pools (no real lights) | x |
| camera shake | `shake()` | x |
| rally lines, selection circles, HUD pings | overlay and HUD | elsewhere |

Totals: 20 weapon rows, 19 event rows (17 visual), 15 state rows, 9 mark rows: 61 visual rows, 60 done, 1 split with the
model shader (cloak), 1 elsewhere (rally lines and selection: overlay).

## Checking it

* `view3d/fx_gallery.html`: URL options `w, h, light (day|dusk|night), view (grid|game|close), cell, solo, tier,
  stress=1, still=1, labels=0`. Buttons for the same, and Stress (a 300-unit battle: 210 shots, 6 deaths a second,
  a building every 6 s).
* `node dev/fx3d.js sheet --view game|close --light day|dusk|night --cells 0-7 --times 0.1,0.5,1.5,3`: one row per
  cell (that cell alone), one column per time after it fires.
* `node dev/fx3d.js grid --t 6 --size 1920x1080`, `node dev/fx3d.js video --cell 4 --view close --secs 6 [--stress 1]`.
* `node dev/fx3d.js measure --size 1920x1080`: numbers that do not depend on machine load, in the stress battle at
  the game camera, per tier: particles alive, overdraw (layers of particles over the mean pixel, counted on the GPU,
  hidden ones included), draw calls added by the effects, bytes uploaded per update. Last run (High): 4,700 particles,
  overdraw 0.6 screens (peak 1.0), 4 draw calls, 30 KB per update; Medium 3,500 / 0.46 / 23 KB; Low 2,200 / 0.39 / 18 KB.
* `node dev/fx3d.js bench --size 1920x1080`: frame cost with and without effects per tier in the stress battle, fx CPU
  time, draw calls. Headless Firefox on a shared machine is noisy: read the interleaved medians and the CPU time.
