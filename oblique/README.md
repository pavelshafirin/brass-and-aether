# The oblique view: art API

A second way to draw the game, in the 3/4 "side view" of StarCraft I: the camera looks down at 50 degrees from the
south, so walls facing south are seen, roofs are foreshortened, units and buildings stand up. It is a view only: the
simulation, the map and the camera are the same as top-down. Switch with **`\`** or Menu → *View* (remembered in
`localStorage["ba.view"]`); top-down stays the default.

Every kind without oblique art is drawn with its top-down art, so the view always works and art can be added one kind
at a time. This file is for the agents and people who draw that art.

| File | What goes there |
|---|---|
| `core.js` | `OB`: the pen (3D primitives that project, shade, outline, depth-sort, texture), colours, palette, materials, decoration helpers, foliage, the registry. Read its comments for every option. |
| `view.js` | `OV`: the game side. Baking and caching sprites, poses from snapshot state, muzzles, picking, silhouettes, the height budget, the time of day (`OV.tod`), timing. Art files never need it. |
| `lighting.js` | `LIGHT`: dusk and night. The light map, the art's `lights(st)`, the game's flashes, rims on units (see Light) |
| `units_concord.js` | Brass Concord units |
| `units_court.js` | Verdant Court units, the bosses (Dragon, Landship) and the co-op Syndicate kinds |
| `bld_concord.js` | Brass Concord buildings |
| `bld_court.js` | Verdant Court buildings, the neutral and Syndicate buildings |
| `props.js` | Trees, coal seams, aether vents |

Load order (`index.html`, `dev/oblique_bench.html`): `buildings/*.js` (its textures are reused), `core.js`, the art
files, `props.js`, `view.js`, `lighting.js`, then `game.js`.

## The projection

* **Ground is drawn 1:1 with the map.** A point on the ground at map (x, y) is on screen where it is top-down; that is
  why the terrain, fog, Bloom, decals, rings, range circles, the minimap and the camera are unchanged.
* **Height rises up the screen.** The "real" world behind the art is the map with its y axis stretched by 1 / S: a
  point (x, y_real, z) is drawn at map (x, y_real · S − z · C), with S = sin 50° ≈ 0.766 and C = cos 50° ≈ 0.643
  (`OB.S`, `OB.C`). One tile across is 32 real px; one tile deep is 32 / S ≈ 41.8 real px; 1 real px of height is
  0.643 screen px.
* **Facing.** A map facing `face` (radians, 0 = east, the game's `e.face`) is the real yaw `OB.yawOf(face)`. Units
  are baked in 16 map directions; `s.dir` 0..15 (0 = east, 4 = south toward the viewer, 8 = west, 12 = north).
* **Light** comes from the upper left, high: `OB.L` = (−0.62, −0.34, 0.71) normalised. West faces are lit, south faces a
  little darker, east faces dark. Shadows fall right and slightly down (`OB.SHX`, `OB.SHY` per unit of height). Every
  primitive is lit for you (`OB.lit(colour, n·L)`); don't paint your own light direction.
* **Outlines**: every primitive gets a thin dark outline of its own colour (`o.ol` to change, `false` for none), as
  the top-down art does.

## The pen (`OB.Pen`, core.js)

You draw with `p`, already set up: its transform is a stack (`p.push()`, `p.pop()`, `p.tr(x, y, z)`, `p.rz(yaw)`,
`p.ry(pitch)`, `p.rx(roll)`, `p.sc(k)`); primitives are queued and drawn back to front when the frame is flushed.

| Primitive | Use |
|---|---|
| `ell(x, y, z, rx, ry, rz, col, o)`, `ball(...)` | bodies, heads, boilers, domes of foliage; `o.clip` a slab, `o.mat` a texture, `o.spec` metal/glass, `o.emit` unlit |
| `band(...)` | a stripe round an ellipsoid (belts, saddle-cloths, seams) |
| `cap(x0, y0, z0, x1, y1, z1, r, col, o)` | limbs, barrels, poles, trunks; `o.r1` taper |
| `chain(pts, r0, r1, col, o)` | tails, roots, bows, vines |
| `seg(...)` | strings, wires, struts (a line of width w) |
| `box(x, y, z, hx, hy, hz, col, o)` | anything boxy; `o.decor` per face `{f, b, e, w, t}` drawn in face coordinates; `o.mat`, `o.ao`, `o.bevel`, `o.spec`, `o.cols` |
| `poly(pts, col, o)` | any flat face; `o.frame` + `o.decor(ctx, pass, facing)` paint on it |
| `vcyl(x, y, z0, z1, r, col, o)`, `cone`, `dome` | towers, chimneys, tanks; `o.decor(ctx, at, pass)` paints round the wall |
| `walls(plan, z0, z1, col, decor, o)` | the walls of a building round a plan (clockwise from above) |
| `hip(plan, ins, z0, z1, col, decor, o)`, `gable(...)` | roofs |
| `glow`, `flash`, `puffs`, `at(x, y, z, fn)` | light, muzzle flashes, smoke and steam, any 2D drawing at a 3D point |
| `mark(name, x, y, z)` | a named point (muzzles, launch points): see Muzzles |
| `emit(kind, x, y, z, n)` | (buildings' `live`) ask the game for lasting smoke (`"smoke"`) or steam (`"steam"`) particles there |

`o.dp` / `o.db` adjust the depth sort when two pieces overlap wrongly. A building's flat ground (a `poly` with every point
below z 0.8: a yard, a plot, a path) is baked into a ground layer under the rest, with the shadow, and graded like the
terrain at dusk and night, so it is not lit brighter than the ground round it (`o.gnd: false` keeps a flat piece with
the body). Decoration is painted in two passes: `pass 0`
under the light (paint, texture, windows' frames), `pass 1` over it (lamplight, glowing runes).

**Materials** (`o.mat`): `"brick"`, `"ashlar"`, `"fieldstone"`, `"slate"`, `"copper"`, `"iron"`, `"planks"`,
`"cobbles"`, `"thatch"`, `"bark"`, `"moss"`, `"earth"`, `"wicker"`, `"grain"`, `"fibre"`, `"leaf"`, `"brass"`, `"scales"`
(most are the top-down buildings' own textures from `buildings/kit.js`, so both views share one look), or
`{ name, scale, rot, a, tint, ta, mode }` (e.g. `{ name: "slate", tint: col }` for a roof in the owner's colour).
**Palette**: `OB.PAL` (brass, copper, iron, brick, stone, slate, wood, leaf, bark, moss, aether, ...), the same names as
the top-down art; `OB.sh(c, k)` lighter / darker; `OB.mix`. **Decoration**: `OB.DECO.win`, `banner`, `rivets`, `plate`,
`louvres`, `rune`, `gear`. **Foliage**: `OB.foliage(p, x, y, z, r, palette, seed)` with `OB.LEAF` palettes.

**Player colour**: `s.col` / `st.col`. Use it as the top-down art does: coats and cloaks, armour plates, roofs, banners,
saddle-cloths, pennants. A unit must read as its owner's from any facing.

## Units: `OB.unit(kind, def)`

Local frame: **x forward, y to the unit's right, z up**, real px, origin on the ground under the unit (the sim's
position). `draw(p, s)` is called once per baked frame (16 facings × every frame of every pose × owner colours ×
zoom steps), never per game frame, so detail is cheap at run time; keep frame counts modest (bake time).

| Field | Meaning |
|---|---|
| `draw(p, s)` | the art. `s = { pose, f (0..1 through the pose), i, n, t (seconds into the pose), col, dir, yaw, v (variant) }`; `OB.pose(s)` turns it into `{ mv, ph, fire, aim, cast, dead, fly, t }` |
| `sc` | scale applied before drawing (the sample units are modelled ~20 px tall and scaled 1.1–1.3) |
| `top` | the model's height (real px, before `sc`): health bars, glyphs, the pick box |
| `hit` | where shots aimed at it land (real px above its ground point, before `sc`; default 0.55 × top) |
| `w` | half width of the sprite (map px; default from the unit's radius) |
| `box` | `{ up, dn, w }`: map px added to the sprite canvas above, below and to each side. Art outside the canvas is cut off, and a wing raised on the far side reaches as far up the screen as it is long, so check every facing and frame of every pose (wings, tails, a gun pointing away, a cast's flash) and widen it to fit |
| `alt` | aircraft: flying height (real px). The view lifts it, throws its shadow and puts its pick box there. 46 is the shared default. |
| `stride` | ground covered per walk cycle, in real px at `sc` (a number, or `stride(e)` for a gait that changes, e.g. a charge): the walk phase is the ground the unit is drawn covering (`e.walk`, real px, foreshortening undone) over it, so feet don't slide at any speed. For a `stepFoot` gait it is 4 × the step's reach × `sc`; for a sinusoidal leg swing 4 × its amplitude × `sc` (check with the foot-tracking script in the review notes) |
| `poses` | `{ name: { n: frames, dur: seconds, loop } }` (defaults: idle 4 × 2.4 s loop, walk 8 loop, attack 4 × 0.3 s, death 6 × 0.9 s, any other name: a cast) |
| `weapons` | `{ weaponName: markName }`: which mark each weapon fires from (default `"muzzle"`) |
| `variant(e)` | extra state baked as separate sprites: a turret's angle to the hull (`ironclad`), a mode (`boar` charging); `e.obW` is the weapon of the unit's latest shot (set when its muzzle is asked for) |
| `over` | `{ variant: "back front top" }`: variants that are not baked as a whole new set of sprites but laid over the plain body (a worker's load). The art sets `p.part = "back"` (or `"front"`, `"top"`) round what only that variant draws and back to `null` after; the view bakes those parts alone (cheap) and draws "back" behind the body when the unit faces the viewer and over it when it faces away, "front" over it facing the viewer, "top" always over it. Lights given inside a part are not used. |
| `castPose` | the pose a cast plays (default `"cast"` or the first non-standard pose) |
| `casts` | `{ abilityName: poseName }`: a pose per ability (the sim's `cast` event names it: `e.castAb`), e.g. `{ thornwall: "wall", bloomheal: "bloom" }` |
| `poses.morph` | played instead of `death` when a Sprig gives itself to a building or to the Bloom (`e.morph`) |
| `state(e, now)` | optional: `{ pose, f }` or null, the art's own choice of pose from the entity's state, tried first (bosses: a roar, a take-off, which of several guns fired); `t0` (ms, when the pose began) lets a one-off pose be cut short when the unit sets off, like an attack or a cast (see Poses) |
| `muzzleAt(e, weapon, x1, y1, x2, y2)` | optional: `[x, y, z]` (map point and height) or null, for art with several guns that turn on their own (the shot's ends say which fired) |
| `live(p, s)` | optional per-frame drawing over the sprite (`s.now`, `s.e`); use sparingly |
| `lights(s)` | optional: the unit's lights at dusk and night (see Light), in its local frame; `s` as for `live` (pose, `f`, `t`, `col`, `dir`, `v`, `now`, `e`) |

**Poses and timing** (view.js `unitState`):
* `idle`: a slow loop (breathing, a flag, a rotor).
* `walk`: while the unit moves (`fl & 1`) and is drawn moving faster than a crawl (`e.wv`, real px/s); the phase is
  `e.walk / stride` (`OV.walkPhase`). `e.walk` and `e.wv` are kept by `walked()` in `game.js` from the drawn position,
  so a unit slowed by a crowd, a slow or a turn walks slower and its legs with it. Aircraft use `fly` if defined.
* `attack`: **f = 0 is the moment the shot leaves** (the sim's `shot` event sets `e.fireT`): draw the flash, the kick,
  the bowstring released, the jaws closing there, then recover over `dur`. Until the weapon's cooldown has passed the
  unit holds the attack pose's last frame (aiming), so draw that as the ready stance.
* casts: the `cast` event sets `e.castT`; the cast pose plays once.
* **setting off**: a unit that starts moving after an attack or a cast began (a move order straight after a shot or a
  spell) doesn't finish the pose in place: its rest runs out over 0.15 s (`HURRY`, view.js `hurry`) and the walk takes
  over. A unit already moving when it fired plays the pose through. Draw only the body's motion in a pose and leave
  what it throws off (flashes, smoke, projectiles, rings) to the game's effects, which run on regardless. The top-down
  art sees the same through the shot age (`OV.shotAgeOf`).
* `death`: plays where the unit fell (the client keeps the corpse 1.6 s, fading), then the ground keeps the usual mark.

**Muzzles**: in the attack pose call `p.mark("muzzle", x, y, z)` at the weapon's tip (and another name per extra weapon,
mapped in `weapons`). The game draws every tracer, rocket, thorn and flash from that 3D point, in every facing, so
shots line up with the art by construction. Shots aimed at a unit land at its `hit` height. The bench shows marks as
red dots.

**State flags** the art can show (as a `variant`): `fl & (1 << 18)` charging (boar) / diving (roc) / burrowed,
`fl & 32` stimmed, `fl & (1 << 24)` rooted, `fl & (1 << 25)` slowed, `e.turret - e.face` a turret's angle. Cloaked
units are drawn translucent by the view; hit flashes, selection rings, health bars and status glyphs are the game's.

## Buildings: `OB.building(kind, def)`

Local frame: **origin at the footprint's north-west corner on the ground, x east (0..n), y south (0..D = n / S real px),
z up**; n = size × 32. `st = { col, n, s (tiles), D, t, work, fl, face, since, hp, e }`.

| Field | Meaning |
|---|---|
| `body(p, st)` | the static building, baked once per owner colour (and zoom step), with its shadow |
| `live(p, st)` | drawn every frame over the body: flags, clock hands, glows, things in front of the turret; `p.emit("smoke" | "steam", x, y, z, n)` for chimney smoke |
| `turret: { at: [x, y, z], r, h, draw(p, ts), attack: { n, dur } }` | a part that turns (`e.face`) baked per direction and drawn between body and live; its frame: x toward the target; `ts = { pose: "idle" | "attack", f, col }`; mark its `"muzzle"` |
| `consBody(p, st)` | optional: the building under construction at progress `st.p` (0..1, rounded to the nearest 1/20), baked per step with its shadow and drawn in place of the body while it is built (see Construction) |
| `cons(p, st)` | optional construction drawing, live every frame (`st.p` 0..1 exact, `st.pq` the step the `consBody` sprite under it was baked at, `st.hz` the height reached; `lights(st)` is not called while building, use `p.light` in `consBody` / `cons`): over the `consBody` sprite if there is one (the scaffold's moving parts, sparks, dust, motes); without `consBody`, the whole construction look; default (neither): Concord scaffolding with a hoist, Court vines and lights, over the body revealed from the ground up |
| `lights(st)` | optional: the building's lights (see Light); `st` as for `live`, plus `dmg` and `aim` |
| `dmgArt` | `true` if `body` / `live` draw the damage themselves (`st.dmg`): the game then lays no soot, fire or smoke of its own over the building |
| `h` | rough height (real px) for the construction reveal and the sprite size |
| `tall` | a slim tower held to the tower budget |
| `hit` | where shots aimed at it land (real px) |
| `muzzle: [x, y, z]` | a fixed muzzle for a building without a turret |

The game puts a building's health bar and production bubble just above the top of what it drew (its opaque pixels).

**The building's state** `st`: `col` (owner), `n` (footprint px), `s` (tiles), `D` (depth, real px), `stage` (`"done"` or
`"cons"`), `p` (construction 0..1), `hz` (construction: the height cap now), `dmg` (0..4, see Damage), `hp` (0..1 exact),
`e` (the entity, null while baking); in `live` / `lights` also `t` (seconds, offset per building), `work` (producing),
`fl`, `face` (the turret's map facing), **`aim`** (the turret's facing as a yaw in the building's local frame, real
radians: `OB.yawOf(face)`, the angle its turret is drawn at), `since` (seconds since its last shot), `extra`.

**Construction.** With `consBody`, the view bakes `consBody(p, st)` at each of 21 steps (`st.p` = 0, 0.05, ... 1, the
key includes the step; `st.stage === "cons"`, `st.hz` the height cap for that step), lazily, and draws the step's
sprite while the building goes up; `cons(p, st)` (if any) is drawn live over it with the exact progress. A step not yet
baked shows the latest baked step below it until the frame's bake budget reaches it.

**Refits.** A building converted into another kind (data `convert`: the Steam Foundry into a Heavy Foundry; the sim
keeps the conversion in the queue, then changes the kind with no event) is drawn by the *target* kind's
`refitBody(p, st)` (`st.stage === "refit"`, `st.p` the refit's progress in 21 steps, baked like construction, key
`br|`) with `refit(p, st)` live over it, and the old kind's `live` overlay meanwhile. `bld_concord.js` builds both
with `refitOf` / `refitLiveOf` from `{ keep, from, to, scaf }`: the parts that stay, the old part taken down through the
stage pen, the new part raised in a scaffold. A target without `refitBody` (a tower's) is drawn as the old building until
the kind changes. When the kind changes, `game.js` (`refitDone`) gives a burst of steam
and sparks. Top-down, `refitTopDown` in `game.js` does the same with the top-down art and `R.scaffold`.

**Damage.** `body(p, st)` is baked once per damage bucket reached (lazily): `st.dmg` = 0 at 80 % health or more, 1 from
60 %, 2 from 40 %, 3 from 20 %, 4 below 20 % (`st.hp` is a representative fraction while baking). `live` and `lights`
get the same `st.dmg` and the exact `st.hp`. Set `dmgArt: true` once the art draws its damage: until then the game lays
its old overlay (soot, fire and smoke at < 66 / 50 / 25 % health) over it. Buildings remembered in the fog are drawn at
`dmg` 0. The selection footprint, range
rings, health bar and production bubble too.

## Light (dusk and night: `lighting.js`)

**Time of day.** `OV.tod` is `"day"`, `"dusk"` or `"night"`, from the map's theme (`OV.TOD_THEME`: temperate and desert by
day, autumn and volcanic at dusk, snow at night; `OV.TOD_MAP` by map id: the co-op Nightrail Junction at night). For
testing: `?tod=night` in the URL (game or bench), or **Shift+\\** in the game (day, dusk, night, back to the map's own).
By day nothing is lit and nothing costs anything; the art must read in daylight as it is.

**At dusk and at night** a light map (a buffer at a quarter of the screen) holds the hour's ambient light plus every
light: a pool on the ground under it and a smaller glow at its own height, so a lamp lights the wall it hangs on and the
units beside it. It is multiplied over the world; then each source glows (a small additive spot at the light's point)
and every unit gets a rim of light on its edge toward the strongest light near it (or the low sun at dusk, the moon at
night). The ground is lit a little darker than buildings and units, so the whole model keeps a moonlit fill at night.
Emissive paint in the sprite (lit windows, glowing orbs, a furnace mouth) stays the art's job: draw it bright, the light
map dims it with everything else and the light you give it brings it back.

**Two ways to give light.** (1) **`p.light(x, y, z, r, col, a, { night, cone, glow })`** in any drawing (`body`,
`consBody`, a turret's `draw`, a unit's `draw`, `live`, `cons`, a prop's `draw`): recorded like a mark and baked with
the sprite, so it costs nothing to look up and follows the frame, the facing and the pen's transform exactly (a row of
lit windows in a body, a maw that glows as the jaw opens, a furnace door in one frame of a pose). The best choice for
everything that belongs to a frame of the art. (2) **`lights(st)`** on the def, called every frame, for light that
changes faster than the baked frames (a sweeping searchlight, a flicker, a turret's aim): the same fields as below.

**`lights(st)`** (buildings, units; props too: `lights({ v, t })`) returns an array of lights in the def's local frame,
real px, like the body (units: x forward, y right, z up, before `sc`; an aircraft's `alt` is added for you):

| Field | Meaning |
|---|---|
| `x, y, z` | where the light is |
| `r` | radius, real px (a window 20-30, a door or lamp 30-50, a furnace 50-80) |
| `col` | colour, `"#rrggbb"` |
| `a` | strength 0..1 (more than 1 saturates the pool) |
| `night` | `true`: shows only after dark (windows, small lamps; half strength at dusk); `false`: always (furnaces, aether, magic) |
| `cone` | optional spotlight `{ yaw, spread, len }`: yaw in the def's local frame (radians; a building's turret: `st.aim`), half-angle `spread` (radians), `len` (real px): a wedge of light on the ground from under the lamp |
| `glow` | `false`: no source glow drawn at the point (the light only lights) |

Called every frame for what is drawn (only what is in sight: nothing behind the fog lights anything), so keep it cheap:
a few lights, no allocation beyond the array. Flicker with `st.t`. A light under a roof or behind a wall still lights
what is round it, so put lamps where they can be seen.

**What the game lights** (`game.js`): muzzle flashes, shells and orbs in flight, blasts, burning buildings and wrecks,
lightning, lava (`LIGHT.add(x, y, groundY, r, col, a)` for this frame, `LIGHT.flash(...)` for one that fades). Tracers,
fire, sparks and flashes are drawn after the light map, so they stay bright; the projectiles themselves are kept faint.

**Cost and quality.** `LIGHT.timing()` in the console (ms per frame, lights painted, rims, `quality` and `level`, and `part`: ms
in the light map, the multiply over the screen, the source glows, the rims). The menu's **Lighting** button cycles
Auto, Full, Simple and Off (`localStorage["ba.light"]`; in code `LIGHT.setQuality(...)`); it matters only at dusk and
night in the oblique view, by day nothing runs:

* **Full**: the light map and its full-screen multiply, as above.
* **Simple**: no light map and no multiply. The ground is graded once into the terrain (as in Full), buildings, units
  and props are drawn from copies of their sprites graded by the hour's ambient colour (`LIGHT.sprite`, made once per
  sprite), and over them go small additive pools under the stronger lights, the source glows (lamps, windows,
  searchlight beams), flashes (muzzle, blast, bolt) and the unit rims. Fog rules are unchanged (only what is drawn
  gives light). Not drawn: cone pools on the ground and the lava's own light.
* **Off**: the same grading and nothing drawn per frame; no lights are gathered. Day is unchanged.
* **Auto** (the default): Full, and when the steady frame time (frames that baked nothing, as `OV.timing()` keeps it)
  stays above 40 ms for 5 s it drops to Simple, and later to Off if it stays slow. It never climbs back within a game
  (`LIGHT.reset()` at the start of the next). The button shows the level in use: "Lighting: Auto (Simple)".

Measured in headless (software-rendered) Firefox at 1440x900 on a busy 4-player night game: Full spends about 3-5 ms
a frame in the light (it was 6.5-9 before the map was kept, see below); Simple about 3 ms; Off none.
Lights off the screen are skipped; the ground's darkening is baked into the terrain once, not drawn every frame.

**The multiply, kept.** Drawing the light map and stretching it over the whole screen with smoothing was most of
Full's cost (the stretch alone ~4-5 ms a frame on a software canvas; the multiply itself about 1 ms). Now the map and
its stretched copy are kept, and the copy is multiplied over the world in one 1:1 draw. While the view stands still,
this frame's lights are compared with the last frame's: each light that appeared, went or changed (moved, flickered,
faded) marks its box dirty, and only those boxes of the map are drawn again and only the tiles round them stretched
again (usually a few percent of the screen). When the view moves, the map is drawn whole and read back (small), and
the tiles with any light in them are stretched while the rest are filled with the ambient colour (or, with light
nearly everywhere, the map is stretched straight onto the screen as before). The pixels are those of drawing and
stretching the whole map, within one level of rounding (`LIGHT.timing()`: `litTiles`, `redoTiles`, `partial`).
`?lighttiles=0` in the URL (or `LIGHT.tiles = false`) draws and stretches the whole map every frame, as before.

## The height budget

The owner's rule: buildings must not hide what stands behind them. **Nothing may rise more than 1 tile (32 screen px)
above its footprint's back (north) edge**; a slim 2×2 tower (`tall`) may reach **1.75 tiles, within the middle half of
its width** (the rest still 1 tile). In real px at the back edge that is 49.8 px of height (87 px for a tower);
further forward a part may be taller by its depth: screen rise = z · C − y · S. **Trees** rise at most 1 tile above the
north edge of their forest tile (the terrain painter caps them). **Cliff faces** stay on their cliff tiles (which are
unwalkable): a face toward the camera is a wall painted inside the band, a face away from it is hidden by its rim.
Units are never hidden for long anyway: a unit behind a building shows through it as a silhouette in its owner's
colour, and clicks pick what is drawn in front.

Check: `dev/oblique_bench.html?show=buildings` draws the budget lines over each building (yellow: back edge, red: the
limit) and prints the measured rise; `node dev/oblique_budget.js --base http://localhost:8000/` measures every
building (baked body + turret in all 16 directions, column by column), the trees, and the cliff check, and exits 1 if
an oblique building is over.

## Checking art

* `dev/oblique_bench.html?show=units&kind=rifleman`: the top-down art, 16 facings, every pose's frames (two owners,
  two facings), muzzles as red dots. `?show=buildings`, `?show=battle` (a little battlefield with cliff, ramp, water,
  forest and both factions shooting from their muzzles), `?show=budget`, `?show=fallback` (what is still top-down).
  `?z=2` scale, `?tod=dusk` / `?tod=night` (the switch at the top): every picture lit as the game lights it (the art's
  `lights`, rims, damage buckets and construction steps included). Screenshot with `node dev/ffx.js "<url>" --size 1600x1200 --wait 3000 --shot out.png`.
* `node dev/oblique_play.js --base http://localhost:8000/ --map CF --ais 3 --secs 300 --out /tmp/ob`: a real game,
  screenshots of the same moment in both views, frame times (`OV.timing()`: top-down, oblique, top-down again),
  console errors; `--coop normal` plays the co-op mission instead.
* In the game: `OV.timing()` in the console: world-layer ms per frame (`avg`, `p95`), `steady` (the same less the
  time spent baking in each frame: the drawing's own cost), `bakeFrames`, `bakes` / `bakeMs`, `forced` (bakes with
  nothing to stand in, over the budget: should stay near 0), `ahead` / `queued` (baking ahead), `top` (bakes by kind),
  sprites and megapixels held. Measure after a minute or two of play: the first minute is mostly baking.

## Checklist per kind

1. Recognisable as the same unit / building as its top-down art (silhouette, materials, colours, details), in all 16
   facings; the owner's colour readable from every side.
2. Detail on a par with the top-down buildings (`buildings/*.js`): textures (`o.mat`), bevels, rivets, windows,
   lamplight, glints; not flat-shaded blobs.
3. Poses: `idle`, `walk` (or `fly`), `attack` with f 0 = the shot and a held aim, each ability the kind casts, `death`.
   The attack and cast poses must show what the sim does (below): a volley, a lunge, a spit, a raised staff, a stomp.
4. `p.mark("muzzle", ...)` at the weapon's tip in the attack pose (one per weapon); check the red dots in the bench.
5. `top`, `hit`, `sc`, `stride` (feet must not slide), `alt` for aircraft.
6. Buildings: within the height budget (`dev/oblique_budget.js`); live overlays for what moves; a turret marks its
   muzzle; construction reads from the ground up.
7. Bake cost: `OV.timing().bakeMs` after a minute of play; frames × 16 × colours add up (an 8-frame walk is plenty).

## Who draws what (kinds, weapons, abilities)

Worked examples already in: units `rifleman`, `walker`, `ironclad`, `gyro`, `archer`, `wolf`, `boar`, `glimmerwing`;
buildings `hall`, `tower`, `heartgrove`, `thornspitter`; props `tree`, `coal`, `vent`. Raise them to the final level
of detail as you go; everything else is still top-down.

**1. Concord units** (`units_concord.js`):
engineer (wrench; mines, builds, repairs: a working pose with sparks), rifleman, flamer (flame: a spray from the
nozzle), rocketeer (rocket, also at aircraft), surgeon (heals infantry nearby: a heal pose), sniper (sniper; Snipe:
a long aimed shot, Camouflage: still and hidden), spider (melee), walker, ironclad (turret), mortar (mortar: lobbed,
range 11), gyro (mg; Sky Rockets research), dropship (Boost: speed burst; carries units), dreadnought (bow cannon +
flak turret `aa` weapon `mg`; Self-Destruct: klaxons and fire), balloon (detector; drops Clockwork Mites), mite.

**2. Court units, bosses and co-op kinds** (`units_court.js`):
sprig (melee; gathers; Bloomseed: gives itself to the Bloom), archer (Empower), sentinel (melee spear thrusts),
oracle (Bloom Heal, Wisp Mark, Thornwall: three casts), veilblade (melee, always cloaked; Mirror: decoys), stormcaller
(Call Lightning after a warning), glimmerwing, wolf, boar (Charge), spitter (acid at ground and air), swarm (sting, air,
melee), roc (talon; dives through ground targets: `fl & (1 << 18)`), behemoth (stomp splash; Howdah: archers riding
it shoot; Barrier), thornweaver (thorn; Grasping Roots, Blight), duskowl (transport, detector; Veil), dragon (boss:
dragonfire, flies with momentum, Flight / landing, Roar, Inferno, breath when landed), landship (boss: cannon,
Boiler Overdrive aura); Syndicate trains: engine (gatling), wagon, gunwagon (turret cannon + flak), courier (airship).

**3. Concord buildings** (`bld_concord.js`): hall, tenement, pump (sits on a vent), barracks, academy, foundry,
heavyfoundry, works, tower, lodge, aerodrome, watchtower, mine (1×1, hidden from enemies), cannontower, dock, slipway.

Props (`OB.prop(kind, { draw, live, liveBake, box, shadowA })`): `live(p, st)` is drawn every frame over the sprite;
with `liveBake: { n, period }` it is instead baked with the sprite into n frames of a loop of `period` seconds
(`live(p, { v, t, layer })` is called for layer `"add"`, glows added onto the sprite, then `"over"`), so a prop's
moving parts cost one drawImage a frame. The aether vent does this.

**4. Court buildings, neutral and Syndicate buildings, props** (`bld_court.js`, `props.js`): heartgrove,
lanternshroom, bulb (1×1), glade, moonwell, sanctum, hollow, den, eyrie, mooneyrie, thornspitter, watcher (Quillspire,
spore), shrine, nightbower, thornwall (temporary, grows and withers: `extra.wl`), roost; neutral spire, relic;
Syndicate blockhouse (cannon); props tree (13 species, see `props.js`), coal, vent, and anything else that stands on
the map.

## How the game uses it (for reference)

`game.js` calls `OV` only where something has height: `frame()` merges buildings, ground units, resources with
oblique art and the trees in front of them into one pass sorted by the ground y of their front edge
(`obliquePass`), draws silhouettes of units hidden behind buildings, lifts aircraft by `alt · C` with their shadow
on the ground, raises health bars, glyphs and production bubbles to the drawn top, and records every drawn box so
`entAt` and box selection pick what is drawn (front to back, aircraft first). `handleEvent` takes each shot's origin
from the shooter's muzzle (`OV.muzzle`) and its end at the target's `hit` height. `paintTerrain()` repaints the
ground for the view (`R.terrain(..., { oblique: true, tree })`). Sprites are baked at a scale that is a power of √2 at
or above the screen's and kept in a least-recently-used cache, one per zoom step: a step the zoom leaves is kept
(all steps together within the same ~96 MB, the step left longest ago going first), so zooming out and back in finds
its sprites baked, and the prop sprites baked at their own scale (the trees drawn again over what stands behind them)
go along from step to step (`?zoomcache=0`: a step's sprites dropped on leaving it, as before). Unit sprites and shadows, and buildings' bodies,
construction and refit steps, are baked off the page's thread by `bake_worker.js` (the same art files in a Web Worker
with OffscreenCanvas, results as ImageBitmaps; `?bakeworker=0` turns it off, and it is off where Worker or
OffscreenCanvas is missing; a building's roof holes and opaque top come back with it, and a construction site's
survey is redone on the page, which only records). A building with nothing of it baked yet is drawn with its
top-down art for the moment (`OV.drawBuilding` returns null). Turrets, props and the rest are baked on the page,
lazily, a few milliseconds' worth per frame. The ground itself is painted by `terrain_worker.js` whenever it changes
in play (a switch of view, the lighting setting, the time of day: 2-4 s of painting), while the page goes on drawing
the ground it had; the last two grounds are kept, so switching back is instant (`?terrainworker=0` paints on the
page). A sprite
not baked yet is stood in for by one that is (frame 0 of the pose, idle, the next facing, the plain variant, a
lighter damage bucket, an earlier construction step, the same sprite from before the last zoom step, or what the unit
was drawn as a moment ago); with the worker on, a unit with nothing at all to stand in is drawn with its top-down art
for the frame or two its sprite takes, never by a bake on the page's thread. Without the worker, a bake past the
budget happens only when nothing at all can stand in. A queue bakes ahead with what a frame leaves (at most 3
ms) and in idle time: every player's units (idle in 16 facings, then the walk) and your buildings, queued at the
start; any unit kind and colour seen for the first time. Shadows are baked from fewer frames (one for idle and attack,
every other one of a walk). Pen faces only a few pixels across skip their texture and decor, and a band takes as many
segments as its size needs: most of a small unit's bake is its finish. `lights(st)` is asked about ten times a second
per entity, not every frame.

**Ground marks** (tracks in the snow, `tracks.js`) need nothing from the art: they are ground decals in map
coordinates, drawn over the terrain before the depth-sorted pass (so under every unit, shadow and ring), with the
trees that stand in front of them (`G.treeAt`, `OV.drawTree`) cut out of them, and inked at dusk and night through
`LIGHT.groundRatio()` like the terrain, so under the light map they keep their contrast with the ground.
