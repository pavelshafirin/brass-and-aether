# Brass Concord parts library

Every recurring sub-assembly of the Concord and Syndicate kinds (view3d/roster/concord.md, G.3) built once, as a
parametric builder with three levels of detail, named sockets and its moving sub-parts as bones. Import it from a
model (`import * as C from '../parts/concord.js'`) and call builders inside `build(K, { lod })`. The vocabulary of G.1
(rivet size and pitch, railing heights, lamp, gauge and valve sizes, window and door openings) is the `SPEC` table in
`concord_core.js`; the paint scheme is `mats(K)` there. Dress of the people follows G.7 (late nineteenth century,
low caps, no crossbelts).

## The contract

```
C.name(K, bone, o) -> { name, bone, sockets, bones, pose?, drive?, info: { tris } }
```

* `K`: the model builder (view3d/kit.js); the LOD is `K.lod`. Every builder is called at every LOD and makes the same
  bones at each (the rig demands it); a part dropped at a LOD is built as a ghost (bones and sockets, no meshes).
* `bone`: a bone name, or a socket returned by another part (`{ bone, pos, n, q }`): the new part then stands on that
  point with its axis (`o.axis`: 'y' default, 'z' or 'x') along the socket's direction, turned `o.spin` about it.
* `o.pos`, `o.rot`, `o.q` place it further in that frame; `o.m` (a Matrix4) is premultiplied (use it to scale a part,
  for example a rifle to the rig's prop scale). `o.name` prefixes the part's bones: give two guns two names.
* `sockets`: named points (`{ bone, pos, n }`, in that bone's frame) where other parts go.
* `bones`: the moving sub-parts by role (`{ barrel: 'gunL.barrel' }`), each a bone whose rest is the idle position.
  (Where a builder below says `moving.x`, it means `bones.x`.)
* `pose(B, ...)`: moves those bones (call it from the model's `pose()` with `P.B`; bones start each sample at rest).
* `drive`: `meta.drivers` entries for wheels that turn with a channel (`trackL` / `trackR`).
* Every mesh is labelled with the part's name, so a budget overrun at bake names the heavy part.
* Tracks: the belt is ONE band of geometry with V running along it; `info.scroll` (V per tile travelled) and
  `info.pitch` are for the rig's UV-scroll channel.

Detail layers the kit does not have are registered by the library with `K.layer`: `concord.bond` (English bond),
`concord.track` (track links), `concord.disc` (a spinning propeller), `concord.veil` (gauge glass), `concord.lattice`
(girder cards at LOD 1 and 2), `concord.banner.<kind>.<aspect>` (cloth with the team mask and the crest of crest.js, one layer per cloth shape).

## Builders

### Plant: boilers, stacks, fittings, pipes (`concord_mech.js`)

**`gauge(K, bone, o)`**: [GAUGE] A pressure gauge: a brass case and bezel, a cream face with a red sector and ticks, a black needle on a hub. Faces +z; the origin is the back of the case. o: { size: 'veh' | 'bld' | diameter, stem: length of a stem pipe down from the case's foot with a siphon loop (0: none) }. moving.needle turns about z; pose(v) sets it, v 0..1 (1 in the red).

**`valveWheel(K, bone, o)`**: [VALVE] A valve handwheel, red with five spokes, on its spindle; with o.body 'globe' the valve itself: a cast body on the pipe (along x through the origin) with flanged ends, a bonnet and gland, the wheel on top. Axis +y. o: { size: 'veh' | 'bld' | diameter, body: 'globe' | 'none', pipe: pipe radius }. moving.wheel turns about y.

**`sightGlass(K, bone, o)`**: A sight glass (water gauge): a glass tube between two brass cocks standing off a wall (the wall is z = 0, the glass toward +z), guard rods round the glass, a drain cock below. The water stands at o.level (0..1). o: { length }.

**`safetyValve(K, bone, o)`**: A safety valve, standing on +y from the origin (set it on a boiler's top). o.type: 'lever' (the weighted lever of small boilers, the walker demo's), 'ramsbottom' (two columns under a lever held by a spring: locomotives and large boilers), 'pop' (a brass bonnet: machines). sockets.steam is where the blow-off steam leaves.

**`whistle(K, bone, o)`**: A steam whistle: a valve on a stem, a pull lever, the brass bell and its cap. Stands on +y from the origin.

**`boiler(K, bone, o)`**: A boiler. size 's' (0.25 across, upright by default: a vertical boiler on a cast firebox base, stack from the crown), 'm' (0.45 across, lying along z on two saddles: the firing end with its door, gauge and glass at -z, a short smokebox at +z under the stack), 'l' (0.72 across, locomotive type: smokebox and door at +z, ring-seamed barrel, dome, Belpaire firebox at -z with the Ramsbottom valves on it). o: { size, orient 'v' | 'h', radius, length, skin: 'copper' | 'paint' (TC) | 'grey' | 'iron', bands (count), dome, safety, whistle, gauge, glass, manhole, stays, saddles (false to leave them to the hull) } sockets: stack (smoke uptake: where a stack's base sits), dome, safety, whistle, gauge, glass, firebox (door centre), steam (takeoff on the dome), smokebox (l: door centre), feet (array). The fittings are built by default; pass false to leave a socket empty.

**`stack(K, bone, o)`**: type 'F' the machine flue (iron, two brass collars, flared crown, spark arrester of crossed hoops over a soot-black mouth; o.seat: the radius of a barrel lying along z under it, so the base flange sits on the curve), 'R' the round brick building stack (iron hoops every 0.3, corbelled crown with an iron band), 'S' the square brick stack (string course, corbelled cap, coping), 'I' the riveted iron stack with guy wires (works and refits), 'FUNNEL' the Landship's oval steel funnel (raked, TC band, soot-black top, whistle and steam pipe aft, ladder). o: { type, height: 'short' | 'mid' | 'tall' | number, radius, guys (I: count), guyR (anchor radius), tc (band) } sockets: top (the mouth: where smoke leaves), base.

**`pipe(K, bone, o)`**: A pipe along a polyline of points: copper (or o.mat), elbows turned at each corner with a flange at either end of each bend, flanges along straight runs every o.joint (0.6), held off a wall by iron brackets every 0.4 when o.wall gives the wall's outward normal (the brackets run from the pipe back along -normal by o.standoff). o.lagged wraps it in pale canvas with brass bands (steam mains). o: { points, r (0.017 machines, 0.028 buildings), mat, wall, standoff, lagged, joint }. sockets: a (first point), b (last point).

### Motion: flywheels, gears, rams, mill engine (`concord_motion.js`)

**`flywheel(K, bone, o)`**: A spoked flywheel: a rim of T section, elliptical spokes (curved on the big wheel, as cast ones are, so they cool without cracking), a hub with its key; on two A-frame bearing stands with brass caps when o.stands (default). The wheel turns about z (it stands in the xy plane); with stands its axis is at y = R + 0.04, without them at the origin. o: { size: 0.3 | 0.5 | 0.8 (diameter), spokes, width (rim face), stands, shaft (length) } moving.wheel (turns about z, shaft included); pose(angle). sockets: axis, shaftA / shaftB (ends), beltTop.

**`gear(K, bone, o)`**: A spur gear: o: { size: 's' | 'm' | 'l' (12, 24, 48 teeth) or teeth, module, thick, web: 'arms' | 'solid', bore, mat }. Axis z through the origin. moving.gear (everything that turns); pose(angle). info.pitch: the pitch radius.

**`bevelPair(K, bone, o)`**: A bevel pair: two toothed cones meeting at right angles (a rotor gearbox, a governor drive, a turret's traverse). The cones' apex is the origin; gear A's shaft runs along -z, gear B's along -x. o: { teethA, teethB, module, face }. moving.gearA (turns about z), moving.gearB (about x); pose(angle of A) turns B at the ratio.

**`ram(K, bone, o)`**: A hydraulic or steam ram (the walker demo's): a brass cylinder with a dark end cap, a bolted gland and a hose union, a bright steel rod, a clevis with cheeks and a pin at each end. The cylinder is built along +y from its anchor and the rod along -y from its own; pose(a, b) sets both from the two anchor points (in the parent's frame), the rod sliding in the cylinder. o: { size: 's' | 'l', closed (anchor-to-anchor length when shut), stroke, radius, from, to (the two anchors at rest, in the part's frame) }. moving.cyl (at anchor a), moving.rod (at anchor b). info: minLen, maxLen.

**`engineH(K, bone, o)`**: The horizontal mill engine: a single cylinder lagged in timber under brass bands with its valve chest and steam inlet, a cast bed on a stone foundation carrying the slide bars, the crosshead and piston rod sliding between them, the connecting rod to a disc crank on the end of the shaft, the shaft in its main bearing and an outboard pedestal with the flywheel between them, and the flyball governor belted from a pulley on the shaft (it throttles the steam: a rod runs from it to the valve chest). Layout: the crankshaft runs along z at x = 0, y = h (flywheel radius + 0.05); the cylinder lies toward -x in the plane z = 0.03; the flywheel at z = -0.2. o: { bore (cylinder radius 0.085), stroke (0.16), rod (0.34), fly (flywheel diameter 0.5) }. moving: flywheel, crank, conrod, crosshead, governor, ballL, ballR. pose(phase, speed01): phase 0..1 one turn of the crank (turning at constant speed: phase = t * rpm / 60), speed01 opens the governor's balls. sockets: steamIn (valve chest), exhaust (under the cylinder), beltTop (flywheel's top).

### Running gear: road wheels, tracks, rail wheels, bogies (`concord_running.js`)

**`roadWheel(K, bone, o)`**: A road wheel: a dished steel disc with a bolted hub and a steel tyre (o.spoked: six spokes, the Landship's), turning about x through the origin. o: { size: 0.13 | 0.17 (diameter, default 0.17), width, spoked }. moving.wheel; pose(angle).

**`track(K, bone, o)`**: A track unit lying along z on the ground: the toothed drive sprocket at the back (-z), the idler at the front raised clear of the ground on its tensioning screw, n road wheels in pairs on bogies under leaf springs, return rollers under the top run, an inner side frame carrying it all, a fender with mudguards and the TC-stripe along its outer edge, and the link belt round everything. The belt follows the convex hull of the wheels, as a real track does. o: { length (sprocket-to-idler centres, 1.7), width (0.30), sprocket (radius 0.2), idler (0.17), wheels (6), wheel (road wheel diameter 0.17), rollers (2), side: 1 (the unit's outer side is +x) | -1, fender, pitch (0.07) } The belt is one band of geometry (outer face, edges, inner face) whose v runs along the track: one texture holds four links, and the link pitch is rounded so a whole number of textures goes round, so scrolling v by dist x info.scroll moves the links round without a seam (the rig's UV-scroll channel). Bones: sprocket, idler, wheel0.., roller0.. (each turns about x). drive: meta.drivers entries for all of them on o.channel (trackL for a track on the +x side, trackR for -x), each at 1 / its radius. pose(B, dist) turns them all for a pose of its own. sockets: frame (where the hull's side sits), fender (top), sprocket, idler.

**`railWheel(K, bone, o)`**: A rail wheel turning about x through its centre: o.type 'driver' (0.45 across, 14 spokes, a crescent counterweight opposite the crank boss and its pin) or 'carry' (0.24, 8 spokes); flanged tyre (flange on the -x side: mirror the wheel for the other rail), rim, hub, axle stub. o: { type, size, crank (the pin's throw, 0.1) }. moving.wheel; pose(angle). sockets: crankPin (on the moving wheel, for the coupling and connecting rods).

**`bogie(K, bone, o)`**: A four-wheel bogie for rail cars: two axles of carrying wheels, plate side frames outside the wheels with axle boxes, a leaf spring over each axle box hung on links, a bolster across the middle with the centre pivot the car body turns on, brake blocks. The rails run along z, `gauge` apart (0.57, standard gauge at the game's scale); the origin is between the rails on the rail top. o: { gauge, wheelbase (0.55), wheel (diameter 0.24) }. moving: bogie (the whole; it turns on its pivot), axle0, axle1 (turn about x). pose(dist, yaw). sockets: pivot.

### Arms: guns, mounts, rifles, rockets, hand tools (`concord_arms.js`)

**`autocannon(K, bone, o)`**: The autocannon of the Walker (and the Landship's anti-air, the Colossus's sponsons): a copper receiver with its lid, side plate and ejection port, a breech block with cocking handle, a drum magazine above and behind on a feed chute, a ring sight; the barrel in a perforated cooling jacket with a two-baffle muzzle brake. o: { scale (1: the Walker's, barrel tip 0.55 ahead of the trunnion), drum: 'top' | 'none', side: 1 | -1 (the receiver's offset to +x or -x of the trunnion) }. moving.barrel (recoil: slides -z), moving.drum (indexes about x). pose(recoil01, drumTurn). sockets: muzzle, ejection (where spent cases fly out), trunnion.

**`cannon(K, bone, o)`**: A cannon: a tapered tube with reinforcing hoops over the chamber, a breech ring with an interrupted-screw block and its lever, trunnions on a cradle, and the recoil system: o.recoil 'sleeve' (the barrel slides back inside a sleeve on the cradle, the Ironclad's quick-firer) or 'twin' (two buffer cylinders over the barrel, rods to the breech ring); o.brake 'slotted' (a slotted brake) | 'swell' (a muzzle swell) | 'none'. o: { length: 'short' (0.45) | 'mid' (0.7) | 'long' (1.0) | number (tube length ahead of the trunnion), bore (0.03), recoil, brake, travel (recoil length) }. moving.barrel (the tube and breech: slides -z); pose(recoil01). sockets: muzzle, breech, trunnion.

**`gatling(K, bone, o)`**: A real Gatling: six barrels round a central shaft, held by a muzzle plate and a middle plate, entering the brass breech casing; a crank on the right turning them through the casing's gears; the Broadwell drum on top dropping cartridges into the feed hopper by gravity (its twenty columns indexed round by hand); trunnions on the casing. o: { length (barrels 0.55), crankSide: 1 | -1, drum (true) }. moving.barrels (spin about z), moving.crank (about x), moving.drum (indexes about y). pose(turns, drumIndex): turns of the barrel cluster (the crank turns at 4 to 1). sockets: muzzle (the bottom barrel's, where it fires), trunnion, crank (the handle).

**`gunMount(K, bone, o)`**: A ring mount for a gun: a fixed base ring toothed on its outside (the traverse worm bites on it), the turntable with two yoke cheeks carrying the trunnions, a gunner's seat and the traverse handwheel behind, and optionally a curved gun shield with a sight slot. o: { radius (0.3), height (trunnion height above the ring, 0.3), shield (true), seat (true), shieldTC (paint the shield's face in the team colour) }. moving.turret (aim: turns about y); pose(yaw). sockets: trunnion (on the turret: put a gun's origin here), seat (a crewman), base.

**`rifle(K, bone, o)`**: Frames follow view3d/anim/humanoid.js's PROPS (rifle, longgun, launcher, lance, wrench, pick): the origin is the prop bone, the grips and muzzles where the clips expect them. Barrels are blued iron (M.iron), not bright steel, which reads blue and glossy from above. The infantry rifle, a Martini-type breech-loader: walnut butt with a brass butt plate, the steel receiver box with its lever behind the trigger guard (the lever drops the block), the forestock with two bands, barrel, foresight, ladder rear sight and a leather sling hanging between its swivels. o.long gives the Marksman's: a heavier barrel, 0.70 long, a brass telescope along its left side, a cheek piece. Origin: the right hand on the wrist of the stock. Its length is the rig's at prop scale 1 (0.51): built into a figure of the rig's soldier preset (0.61 tall) with o.m = a uniform scale of preset.h / 0.7 it is 0.445 tiles, the length G.7 asks for. o: { length (0.51; long 0.70), long, sling (true) }. moving.lever (turns about x at its front pivot; pose(open01)). sockets: muzzle, fore (left hand), butt (the shoulder), grip (origin), slingA / slingB.

**`haleRocket(K, bone, o)`**: A Hale rocket: a sheet-iron case with a cast head, and three curved vents at the tail that spin it (no stick). Along +z from its tail at the origin. o: { length (0.14), radius (0.016) }.

**`rocketTube(K, bone, o)`**: The Rocketeer's shoulder tube, for Hale rockets: an iron tube with a flared blast cone behind, two brass bands, a leather shoulder pad, a pistol grip with a percussion lock and trigger, a folding front sight. Origin: on the tube's axis above the pistol grip (PROPS.launcher); the tube runs over the shoulder along +z. o: { length (0.55) }. moving.rocket (a Hale rocket in the tube, its nose at the muzzle: hide it after the shot). sockets: muzzle, breech, shoulder, fore.

**`rocketRack(K, bone, o)`**: A Congreve rocket rack (the Gyrocopter's Sky Rockets, launch frames): o.count troughs side by side on a cradle that elevates, each a V channel carrying a stick-guided Congreve rocket: an iron case with a conical head, its guide stick running back from the case. o: { count (4), length (trough length 0.3), spacing (0.05) }. moving.cradle (elevation about x), moving.rocket0.. (each rocket: hide or slide it off on firing). Hide the whole root when the research is not done. sockets: front0.. (each trough's mouth).

**`flameLance(K, bone, o)`**: The flame lance: a copper pipe with two walnut grips, a valve lever under the rear grip, a brass nozzle cone, and the pilot burner beside the nozzle whose flame burns at every hour; the hose leaves from its rear. Origin: the right hand on the rear grip, pointing +z. o: { length (0.285: the nozzle at 0.34) }. sockets: nozzle (where the flame leaves), pilot (the pilot light), hose (where the hose from the tank pack joins), fore (left hand).

**`tankPack(K, bone, o)`**: The tank pack: two tall copper fuel tanks with domed ends rising past the wearer's head, the small pressure bottle between them, a brass manifold with a valve wheel and gauge, all on a harness frame with shoulder straps. Origin: the middle of the wearer's back at the shoulder blades; the pack stands out along -z and rises along +y. o: { height (0.42: tank tops at about 0.86 on a 0.60 figure whose back is at 0.45) }. sockets: hose (manifold outlet), gauge.

**`revolver(K, bone, o)`**: The officer's revolver (Landship's officer, the Marksman's sidearm): frame, cylinder, barrel, bird's-head grip. Origin: the grip; muzzle +z. sockets: muzzle.

**`wrench(K, bone, o)`**: The Engineer's wrench: an iron handle 0.34 long, brass jaws 0.08 across with the adjusting screw, a hammer poll on the back of the head (he hammers rivets home with it). Origin: the hand, near the handle's end; the handle runs along +z to the head at 0.24 (PROPS.wrench), the jaws open toward +x. sockets: head (the striking face), jaws.

**`pick(K, bone, o)`**: The miner's pick for coal: an ash haft 0.26 long and an iron head with a point and a chisel blade. Origin: the right hand at the origin, the haft along +z to the head at 0.1 (PROPS.pick), the point downward (-y).

### Air: propellers, envelopes, rigging (`concord_air.js`)

**`propeller(K, bone, o)`**: A propeller turning about z (thrust along +z): o.blades 2 (laminated wood) or 4 (wood with brass-sheathed tips), twisted blades of an airfoil section widest at two thirds of the span, a bolted hub with a domed nut, and the blurred disc card shown in place of the blades when it spins fast. o: { blades, radius (0.2), pitch (twist at the root, rad) }. bones: hub (turns about z), blades, disc (the card). pose(B, angle, spin01): turns the hub and shows the blades (spin01 under 0.5) or the disc; the rest shows both, so call it in every clip. Or bind hub to a driver and hide one of the two with a variant.

**`envelope(K, bone, o)`**: An airship envelope. shape 'cigar' (the Dirigible and Courier: a streamlined body of gores along z, nose +z), 'rigid' (the Dreadnought: a polygonal hull of flat panels between longitudinal girders, with ring girders), 'round' (the Aerostat: a balloon on a vertical axis, netted over its crown, with its load ring underneath). o: { shape, length (z), radius, gores (count: seams), cloth: 'cream' | 'tc' | 'grey', bands: [fractions of the length from the tail] in team colour, fins (4 | 3 | 0), finSize, battens (nose stiffeners), gondola: { z0, z1, drop (gondola rail height below the envelope's bottom), w } for the suspension lines, bridles (per side) } sockets: bridles (array of points along the catenary line on each side), nose, tail, top, belly, engineL / engineR (outrigger points at the widest station), gondolaRails (array, when gondola is given), finTips. moving: rudder, elevator (the hinged surfaces; rotate about the hinge's own axis), for 'round': none.

**`rigging(K, bone, o)`**: Rigging: thin lines between pairs of points (stays, guys, suspension). o: { lines: [[a, b], ...], r (0.002), mat }. At LOD 1 lines thinner than 0.003 are kept as 3-sided strands; at LOD 2 they are dropped.

### Buildings: windows, doors, lamps, walls, roofs, girders, rails, ladders, banners (`concord_build.js`)

**`window(K, bone, o)`**: A window in its opening. type 'sash': the 6-over-6 sash window (G.1's "2 x 3 panes" a sash: two sashes of three panes across and two up), a painted frame, the lower sash in front, the meeting rail, glazing bars; 'arched': the works' iron window with a round head, a grid of iron bars and radial bars in the head; 'casement': two leaves of four panes. o: { type, size: 'upper' | 'ground' | [w, h], broken (0..1: share of panes gone), frame (paint), sill (a stone sill of its own, when not set in a wall that has one) }. Glass glows at night. sockets: top (above the head, for a lamp or a keystone), sill.

**`door(K, bone, o)`**: A door in its opening (leaf set back 0.02 in the reveal). type 'ledged' (boarded, with ledges and braces: sheds, yards), 'panelled' (four fielded panels, painted in the owner's colour, brass knob and letter plate), 'double' (two panelled leaves under a fanlight), 'shutter' (a rolling iron shutter that rolls up into its box), 'sliding' (a boarded door hung on a top rail by two rollers, sliding to the left), 'portcullis' (an iron grid that rises). o: { type, w, h (defaults: SPEC.door for people's doors; 0.7 x 0.9 double; 1.0 x 1.1 for the big ones), step (a stone step, true for people's doors) }. bones: leaf (ledged, panelled: hinged on the left, turns about y), leafL, leafR (double), shutter / slider / grid (slide). pose(B, open01). sockets: top (above the head), inside (behind it, where a unit coming out appears).

**`lampG(K, bone, o)`**: The gas lamp: one lantern (a glazed square head that tapers down to its cup, corner posts, a pyramid roof with a finial, the lit mantle inside) in two sizes, mounted on a post (a fluted cast base, a tapering column, a collar, the lamplighter's ladder bar) or on a wall bracket (a scrolled iron arm from a back plate). o: { mount: 'post' | 'wall' | 'head', size: 1 | 'small' (0.6), height (the post's height to the lantern's cup: SPEC.lampG) }. Lights a lamp (K.light) at night. sockets: head (the lantern's cup), light.

**`lampB(K, bone, o)`**: The bullseye lamp of machines: a brass drum, a domed back, the lens at the front under a hood, on a yoke and a foot. Points +z. o: { size (body diameter, SPEC.lampB), yoke (true) }. Lights a small lamp. sockets: lens, foot.

**`wall(K, bone, o)`**: A wall bay: brick in English bond (kind 'brick'), ashlar ('ashlar') or a timber frame with rendered infill ('timber'), with its dressings: a stone plinth, string courses, a cornice, quoins at the ends; and openings, each with its head (a gauged flat arch of rubbed brick with a keystone, a round arch, or a stone lintel) and sill, filled with a window or door from this file unless fill is false. o: { w (along x, 2), h (0.92), t (thickness 0.12), kind, plinth (0.1 high, true), strings ([heights]), cornice (true), quoins (true), openings: [{ x, y, w, h, kind: 'window' | 'door', head: 'gauged' | 'arch' | 'lintel', fill: options for window() / door() (type, broken...) or false }] } sockets: open0.. (each opening's bottom centre on the face: what fill went there), top (the middle of the wall top, where a roof sits), face (the middle of the face, normal +z), ends (at x = -w/2 and w/2).

**`roof(K, bone, o)`**: Roofs over a w (x) by d (z) plan, the origin at the middle of the wall tops. type: 'gable' (ridge along x, brick gable ends), 'hip', 'mansard' (a steep lower slope with dormers, a shallow hipped top), 'vault' (a riveted iron barrel vault along x with rib bands and a glazed crown), 'sawtooth' (n teeth along z, glass facing -z), 'leanto' (one slope falling to +z). o: { type, w, d, pitch (degrees, 35), overhang (0.06), tc (slates in the owner's colour, true), banded (bands of team colour across grey slate), gables (true: brick gable ends), dormers (count each side, mansard), teeth (sawtooth: 3), gutters (true) }. sockets: ridge (the ridge's middle), downpipe0.. (gutter outlets, pointing down: hang a pipe from each), chimney0/1 (on the ridge at a quarter from each end), apex (gable tops).

**`lattice(K, bone, o)`**: A lattice girder from a to b (part frame): two chords of angle iron with Warren diagonals between them ('flat', the web in the plane through a-b and o.up), or four chords with a web on each face ('box', crane jibs and towers). LOD 0: every bar as geometry. LOD 1 and 2: the chords as bars, each web as one see-through card painted with the diagonals (the cheap girder). o: { a, b, depth (chord to chord, 0.16), width (box: 0.16), section, up ([0, 1, 0]), bar (0.012), mat }.

**`railing(K, bone, o)`**: A railing along a polyline (points on the deck, y = 0 the deck): stanchions at the pitch with ball tops, a top rail and a mid rail. o: { points, height (SPEC.rail.bld; o.veh: SPEC.rail.veh), pitch }. LOD 2: the top rail and the end posts.

**`ladder(K, bone, o)`**: An iron ladder: two flat stiles and round rungs every 0.06, from y = 0 to height, against a wall behind it (-z). o: { height (1), width (0.14), cage (hoops from 0.5 up, for tall stacks), standoff (0.04) }. sockets: top.

**`emblem(K, bone, o)`**: The Concord's gear: a brass toothed ring round a disc of team colour with a brass hub, on a dark backing plate. Faces +z. o: { size (diameter 0.2), teeth (12) }. For gables, gates, the Bellwether's banner.

**`banner(K, bone, o)`**: A banner (o.kind 'hang': hung from a bar on a bracket off a wall, falling in a few soft folds to a swallowtail) or a flag on a staff ('flag': a pole with a ball finial, the flag a strip of bones that wave). Both in team colour with the brass gear on them and a cream border. o: { kind, w (0.3), h (0.5 hanging; 0.24 flag), pole (flag staff height 1.2), segments (flag bones, 5) }. bones: flag0.. (each turns about y: pose(B, t) waves them in a travelling wave).

### Yards and sites: setts, clutter, scaffold, site kit, ruins (`concord_site.js`)

**`yard(K, bone, o)`**: A yard of granite setts with a stone kerb round it, the team-colour line painted along the kerb in front of the doors, two cart ruts worn in toward the door, and iron drain grates. Lies on y = 0 (a few millimetres proud). o: { w (x, 2), d (z, 1.4), kerb (true), line (true: along the +z edge), ruts (x of the rut pair's middle, or false), drains ([[x, z], ...]) }.

**`crate(K, bone, o)`**: A wooden crate, its boards and battens, stencilled lid; o: { size ([w, h, d], [0.16, 0.12, 0.12]) }.

**`barrel(K, bone, o)`**: An iron-hooped barrel (or o.drum: a steel oil drum with rolled hoops), standing or (o.lying) on its side.

**`heap(K, bone, o)`**: A heap of coal (or o.stone: broken stone; o.sand), a lumpy mound with a few big lumps on it. o: { r (0.25), h (0.14) }.

**`sandbags(K, bone, o)`**: A wall of sandbags: rows of stuffed bags along x, each row offset by half a bag. o: { length (0.6), rows (3), curve (bend of the line, radians) }.

**`scaffold(K, bone, o)`**: A putlog scaffold against a wall face (the wall's face at z = 0, the scaffold toward +z): standards (poles) every bay, ledgers along each lift, putlogs from the ledgers into the wall, plank decks, cross braces on the face, a ladder up the end, and a gin wheel on a pole over the top lift with its rope and bucket. o: { w (along x, 2), h (top lift, 1.5), lift (0.5), bay (0.5), out (standards from the wall, 0.25), decks ('all' | number of lifts boarded), gin (true) }. bones: bucket (slides y: pose(B, k) hoists it, k 0 ground to 1 top). sockets: deck0.. (a figure's place on each lift), gin (the wheel).

**`site(K, bone, o)`**: Things on a building site, by o.what: 'trench' (a footing trench: dark slot with spoil heaped along it; o.w, o.d), 'strings' (pegs at the corners of o.w x o.d with string lines between), 'pallet' (bricks stacked on a pallet), 'tub' (a mortar tub with a shovel in it), 'brazier' (an iron basket of coals on legs, glowing, with a light and smoke).

**`rubble(K, bone, o)`**: Rubble: a spill of broken brick, a few stone blocks, a broken beam, scattered over a patch o.r (0.4) across.

**`wallStub(K, bone, o)`**: A broken wall stub: the wall builder's bay, its top knocked into a ragged line (the height falls and rises at random between o.h and o.low), with rubble at its foot. o: { w (1), h (0.5), low (0.15), t, kind }.

### People: FIG-T, FIG-C, FIG-S (`concord_figures.js`)

**`figT(K, bone, o)`**: The trooper: the humanoid skeleton's bones (named as in humanoid.js, prefixed by o.prefix), each piece skinned to the bones it bends with. Use it as the body of an infantry model: the clips (humanoid.pose) drive these bones. o: { kind (a key of DRESS: rifleman, engineer...), preset (humanoid preset or unit id, default the kind), hat, clean (no moustache), prefix ('') }. Returns bones: every humanoid bone's name; sockets: gun, prop_L, prop_R, pack (to hang the weapons and packs of concord_arms.js on).

**`figS(K, bone, o)`**: a static figure posed once by forward kinematics on the humanoid skeleton and baked rigid onto one bone (LOD 0 only unless o.always; a ghost at LOD 1 and 2). o: { pose (a key of POSES: stand, bricklayer, foreman, keeper, rigger, welder, marksman; or { bone: [Euler], prop }), kind (a key of DRESS), props (true) }.

**`figC(K, bone, o)`**: The crewman. As a bust (default): head and shoulders in a navy coat with a team-colour collar and a peaked cap (or o.hat 'leather': the leather cap and brass goggles), rigid on its bone, the shoulders' base at the origin: set it in a viewport, cupola or cab. About 300 triangles at LOD 0 and 60 at LOD 1. o.whole: a whole standing figure (as figS, kept at every LOD) for the crews that stand in the open. o: { hat, whole, pose, kind ('crew' | 'officer') }.

## Gallery entries and triangles

Measured by `node dev/parts_concord.js --table` (each entry baked as a small model; triangles at LOD 0 / 1 / 2).
Contact sheets: `node dev/parts_concord.js --out DIR --light both` writes `parts_<sheet>_day.jpg` and `_dusk.jpg`
(rows: LOD 0, 1, 2 from three quarters, and LOD 1 from the game camera beside a 0.70 figure). Live view:
`view3d/parts/gallery_concord.html`, `?one=<id>` for one entry.

| Sheet | Entry | What | LOD 0 | LOD 1 | LOD 2 |
|---|---|---|---:|---:|---:|
| plant | `boiler_s` | boiler S (vertical) | 2628 | 699 | 370 |
| plant | `boiler_m` | boiler M | 4048 | 1267 | 548 |
| plant | `boiler_l` | boiler L (locomotive) | 7912 | 1719 | 684 |
| plant | `stack_F` | stack F (machine) | 1196 | 248 | 78 |
| plant | `stack_R` | stack R (round brick) | 688 | 376 | 176 |
| plant | `stack_S` | stack S (square brick) | 144 | 144 | 96 |
| plant | `stack_I` | stack I (iron, guyed) | 1298 | 384 | 174 |
| plant | `funnel` | funnel (Landship) | 2556 | 420 | 132 |
| plant | `gauge` | gauge (vehicle size) | 420 | 129 | 48 |
| plant | `valve` | valve handwheel (vehicle size) | 380 | 148 | 108 |
| plant | `fittings` | globe valve, sight glass, Ramsbottom, whistle, lever valve | 2688 | 880 | 700 |
| plant | `pipe_veh` | pipe (vehicle: 0.3 copper with two bends) | 424 | 116 | 40 |
| plant | `pipe` | pipes (building: copper on brackets, lagged) | 2868 | 732 | 80 |
| motion | `flywheel_s` | flywheel 0.3 on stands | 1800 | 718 | 344 |
| motion | `flywheel_l` | flywheel 0.8 on stands | 2108 | 840 | 376 |
| motion | `gears` | spur gears 48 / 24 / 12 meshed, bevel pair | 5672 | 2008 | 256 |
| motion | `ram_s` | ram S (half open) | 1160 | 156 | 102 |
| motion | `ram_l` | ram L, lying | 1064 | 156 | 102 |
| motion | `engineH` | horizontal mill engine (phase 0.15) | 4236 | 1782 | 992 |
| motion | `roadWheel` | road wheels 0.17, 0.13, spoked | 1816 | 452 | 72 |
| motion | `track` | track unit (Ironclad) | 9540 | 2624 | 480 |
| motion | `railWheels` | rail wheels: driver, carrying | 1420 | 908 | 296 |
| motion | `bogie` | four-wheel bogie | 4284 | 1788 | 612 |
| arms | `autocannon` | autocannon (Walker) | 1640 | 292 | 132 |
| arms | `cannon_short` | cannon short, sleeve recoil, slotted brake | 1172 | 452 | 156 |
| arms | `cannon_mid` | cannon mid, twin buffers | 1152 | 506 | 196 |
| arms | `cannon_long` | cannon long, muzzle swell | 1268 | 458 | 180 |
| arms | `gatling` | Gatling with Broadwell drum | 1624 | 780 | 208 |
| arms | `mount` | cannon on a ring mount with shield | 4108 | 920 | 344 |
| arms | `rifle` | rifle (Martini) | 432 | 268 | 80 |
| arms | `longRifle` | Marksman rifle with telescope | 784 | 536 | 96 |
| arms | `rocketTube` | Hale rocket tube | 560 | 292 | 110 |
| arms | `rocketRack` | Congreve rocket rack (4) | 528 | 304 | 304 |
| arms | `flame` | flame lance and tank pack | 1004 | 688 | 320 |
| arms | `tools` | revolver, wrench, pick | 736 | 660 | 164 |
| air | `prop2` | propeller, 2 blades (wood) | 608 | 204 | 142 |
| air | `prop4` | propeller, 4 blades (brass tips) | 1088 | 324 | 214 |
| air | `propDisc` | propeller spinning (blur disc) | 1088 | 324 | 214 |
| air | `envelope` | envelope, cigar (Dirigible) | 7338 | 1916 | 318 |
| air | `rigid` | envelope, rigid (Dreadnought) | 6376 | 2344 | 484 |
| air | `balloon` | balloon (Aerostat) | 5576 | 1456 | 168 |
| build | `window_sash` | sash window 6-over-6 (upper) | 178 | 122 | 2 |
| build | `windows` | ground sash, iron arched, casement, broken | 708 | 473 | 19 |
| build | `door_panel` | panelled door | 550 | 106 | 26 |
| build | `door_double` | double door with fanlight | 1123 | 221 | 61 |
| build | `doors` | ledged (half open), shutter, sliding, portcullis | 3168 | 608 | 516 |
| build | `lampG` | gas lamp on its post | 336 | 216 | 88 |
| build | `lamps` | gas lamp: small post, wall bracket; bullseye lamp | 910 | 573 | 230 |
| build | `lampB` | bullseye lamp (vehicle) | 302 | 141 | 66 |
| build | `wall_bay` | wall bay: brick, window over door, quoins, plinth, cornice | 2638 | 562 | 78 |
| build | `walls` | ashlar with round arches; timber frame | 1740 | 932 | 100 |
| build | `roof_gable` | gable roof 2 x 1.4, TC slate, brick gables | 216 | 144 | 36 |
| build | `roofs` | hip (banded), lean-to, mansard with dormers | 976 | 768 | 110 |
| build | `roofs2` | barrel vault with glazed crown; sawtooth | 3466 | 962 | 98 |
| build | `lattice` | lattice girders: flat, box (LOD 1/2 cards) | 1920 | 106 | 106 |
| build | `railing` | railing (building) round a corner | 816 | 132 | 60 |
| build | `ladder` | ladder with cage | 908 | 544 | 156 |
| build | `banner` | banner on its bracket | 320 | 152 | 24 |
| build | `flag` | flag on its staff, emblem | 840 | 650 | 44 |
| site | `yard` | yard: setts, kerb, TC line, ruts, drain | 266 | 78 | 74 |
| site | `clutter` | crates, barrels, drum, coal heap, sandbags | 2342 | 1359 | 210 |
| site | `scaffold` | scaffold kit with gin wheel | 740 | 540 | 158 |
| site | `sitekit` | trench, string lines, pallet, mortar tub, brazier | 686 | 465 | 226 |
| site | `ruins` | rubble, broken wall stub | 1996 | 804 | 140 |
| figures | `figT` | FIG-T: rifleman, kepi, full marching order (skinned to the humanoid skeleton) | 2870 | 1196 | 382 |
| figures | `figT2` | FIG-T: engineer, field cap | 1778 | 780 | 238 |
| figures | `figT3` | FIG-T: surgeon, surgeon's cap | 1668 | 724 | 224 |
| figures | `figC` | FIG-C: crew busts (cap, leather and goggles), officer whole | 3358 | 1221 | 441 |
| figures | `figS` | FIG-S: bricklayer, foreman, keeper, rigger, welder, marksman | 11696 | 60 | 12 |
| assembled | `as_boiler` | boiler M with stack F on its socket, gauge, firebox | 5244 | 1515 | 626 |
| assembled | `as_tracks` | track units under a hull block | 19124 | 5292 | 1004 |
| assembled | `as_mount` | Gatling on a ring mount with shield | 4640 | 1248 | 396 |
| assembled | `as_wall` | wall bay with window, door, lamp, downpipe, roof | 3218 | 1054 | 286 |
| assembled | `as_site` | scaffolded wall going up, bricklayer on the deck | 5266 | 945 | 310 |

Budget checks (LOD 1, parts only): a Steam Walker's kit (two autocannon, four small rams, stack F, two bullseye
lamps, gauge, valve, two pipes) 2,247 of 2,500; a Barracks' kit (14 sash windows, two doors, two gas lamps, two gable
roofs, four wall bays, stack S, two railings, two banners, a yard) 5,793 of 8,000.
