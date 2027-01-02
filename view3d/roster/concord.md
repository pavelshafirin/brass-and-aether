# Brass Concord: design sheets for the 3D roster

One sheet per Brass Concord kind (16 units, 16 buildings) and per Syndicate, Combine and neutral machine kind of the
co-op missions (13), so that several artists can model in parallel and still deliver one army built by one industrial
culture. Read `view3d/DESIGN.md` first: these sheets apply its design code and budgets to each kind. The faction
overview at the end (part G) defines the shared vocabulary and the sub-assemblies the sheets refer to by code
(**[BOIL-M]**, **[LAMP-G]**...): build those once, in the kit, before the kinds that use them.

Sources: `data.json` (every number below that is a game rule comes from it), the owner-approved 2D art and its
comments (`oblique/units_concord.js`, `oblique/bld_concord.js`, `oblique/units_court.js`, `oblique/bld_court.js`,
`render.js`), the two 3D demo models he liked (`view3d_demo/models/walker.js`, `foundry.js`), and his feedback in
`ba-review/factions/`. Where the sheet keeps something from the 2D art it says so ("2D:"), because he approved it;
where it departs, it says why.

## Conventions used in every sheet

* **Units and axes.** Tiles (1 tile = 2.5 m at the scale of the people: a Rifleman 0.70 tall is a 1.75 m man).
  Model frame as DESIGN.md: +z forward (a model faces south at `face` = south), y up, +x to the model's left (east
  when it faces south). Dimensions are length (z) x width (x) x height (y); "port" and "starboard" are the model's
  left and right.
* **Fit.** DESIGN.md: the body stays within 1.1 x `radius` of the centre. For long machines (hulls, envelopes, cars)
  this sheet reads the rule as: length up to 2 x 1.1 r along the axis, width about 1.2-1.3 r, the corners chamfered
  or rounded so the plan lies inside an ellipse of those axes. Barrels, rotors, fins, flags and sponson guns may
  reach past. Each size is checked in the size table (G.4).
* **Buildings.** Size n: footprint at most n - 0.3 square, bulk at most 0.65 n tall (2.8 at most); chimneys, masts,
  slim towers and see-through lattices may rise higher. To keep doors true to the units while the bulk stays low,
  storeys are compressed above the ground floor: a ground storey 0.85-1.0 (door 0.80 x 0.45 for one person), upper
  storeys 0.55-0.65 (windows 0.32 x 0.20), attics in the roof. A door a unit leaves by is sized for that unit
  (given in the sheet) and is never compressed.
* **Detail levels.** "LOD 0 / 1 / 2" as DESIGN.md's budget table. *Geometry* means modelled faces; *paint* means
  vertex colour and the tiling detail texture; *dropped* means gone. A line "LOD 1 = LOD 0 minus ..." lists what is
  removed or flattened. LOD 2 is also the shadow caster of LOD 1: keep every part that throws a telling shadow
  (stacks, barrels, rotor, legs).
* **Bones.** Named in `code` font; **(aim)** marks a bone that takes the per-instance aim yaw (turret, torso,
  cupola), **(elev)** an elevation driven by the clip, **(dist)** a bone driven by distance travelled (wheels,
  tracks, legs through `meta.stride`). Everything not named is rigid on its parent.
* **Timings** are `data.json`'s: `cd` (seconds between shots) sets the attack clip's length; `time` (build seconds)
  sets nothing in a unit clip but drives a building's construction stages; `speed` (tiles/s) with the stride sets
  the walk clip's rate.
* **Attack clips start at the shot** (phase 0 = the round leaves, the blow lands), as in the 2D art, so the engine
  can start the clip on the snapshot's shot event; recoil and reload follow, and the anticipation of the next shot is
  the end of the clip (the wind-up, the aim held still).
* **Team colour** ("TC") goes through the mask on the parts named; "TC-stripe" is a stripe of team colour between
  two thin brass beads, the Concord's standard edge marking (G.1).
* **Night** means the shared `night` uniform: "lit" parts are emissive, dim by day, strong at night; "fire" parts
  (fireboxes, furnaces, aether) glow at every hour.

## Contents

* A. Infantry: Engineer, Rifleman, Flame Trooper, Rocketeer, Field Surgeon, Marksman
* B. Ground machines: Clockwork Spider, Clockwork Mite, Steam Walker, Ironclad, Siege Mortar
* C. Aircraft: Gyrocopter, Transport Dirigible, Dreadnought Zeppelin, Skywatch Aerostat
* D. The boss: Landship
* E. Buildings: Town Hall, Tenement, Aether Pump, Barracks, Royal Academy, Steam Foundry, Heavy Foundry (refit),
  Engineering Works, Gatling Tower, Cannon Tower (conversion), Marksman Lodge, Aerodrome, Airship Dock, Observation
  Tower, Landmine, Landship Slipway
* F. Co-op kinds: the Syndicate dialect; Nightrail Engine, Aether Wagon, Gun Wagon, Courier Airship, Syndicate
  Blockhouse; Cinder Colossus, Cinder Hauler, Colossus Gantry, Ranging Tower, Aether Siphon, Forward Camp; neutral
  Bellwether Keep, Relic Engine
* G. Faction overview: G.1 shared vocabulary, G.2 silhouette line-up (`concord_lineup.svg`), G.3 shared
  sub-assemblies, G.4 size table, G.5 figures, G.6 where the data, the 2D art and the demo disagree

Diagrams beside this file: `concord_lineup.svg` (every unit to scale, side and top), `concord_mortar.svg`,
`concord_landship.svg` and `concord_gyro.svg` (three-views of the kinds hardest to get right).

# A. Infantry

All six are built on the shared humanoid rig (`models/rig_humanoid.js`) and share one body: the Concord trooper,
**[FIG-T]** (G.5): boots and gaiters, trousers, a coat cut to the kind, the standard head with a moustache. They
differ by what they wear and carry, and every kind has one silhouette-maker that stands out from the game camera
(shako, tanks, tube, bowler and white coat, long gun, wrench and load). Common to all:

* **Gait.** A jog at double time (2D: `OB.runFoot`): legs at about 1.45 cycles a second, so `meta.stride` (one full
  cycle, two steps) = speed / 1.45. Hips drop over the stance leg, the head stays level, carried kit bounces late.
* **Tonic** (Laudanum Tonic research, flag `fl & 32`; Rifleman, Flame Trooper, Rocketeer, Marksman, Surgeon): a
  shared overlay clip `quaff` (0.8 s: the vial uncorked from the belt, raised, drunk, tossed) and while it lasts the
  violet vial on the belt lit (fire class), a faint violet haze at the feet (fx). Each kind keeps a vial on its
  belt for it: a small brass-capped glass vial, LOD 0 geometry, LOD 1 a painted dot.
* **Death** ends on the ground in a pose that reads as a body from above (on back or front, limbs out); the corpse
  stays 6 s, then sinks (the engine's job).
* **Budget:** 4,000 / 1,000 / 300 triangles. At LOD 1 fingers, buttons, buckles and straps become paint; at LOD 2
  the figure is a skinned 8-sided body with the head, the hat and the one silhouette-maker kept as shapes.

---

## Engineer (`engineer`)

**1. Role.** The worker: mines coal and aether, constructs, repairs machines (`dmg` 4, wrench, `cd` 1.5). At a
glance: a stocky figure in team-coloured coveralls with a big brass wrench, and what he is carrying (a coal sack, a
glowing canister) or the work he is doing.

**2. Silhouette.** `radius` 0.30. 0.66 to the top of his cap: shorter and broader than a soldier, standing with a
slight stoop. Big forms: the coverall body and bib; a low leather cap with brass goggles pushed up on it and a
small **lamp** on its front; the tool belt (pouches, a hammer, a coil of wire); the wrench (0.34 long, brass jaws
0.08 across, iron handle) in the right hand. Loads on the back: a sack of coal (0.22 x 0.16 x 0.12, lumps showing at
its mouth over the left shoulder) or a brass-capped glass aether canister (0.09 diameter x 0.20) in a back frame.
Nothing tall on his head and no long gun: he never reads as a soldier.

**3. How it works.** He does four jobs and the sheet gives each its own tool so they make sense:
* *Coal*: a short miner's pick (haft 0.26) hangs from his belt; at a seam he swings it two-handed, chips fly
  (2D used the wrench for everything; a pick for coal passes "what does this do?").
* *Aether*: at the Aether Pump he works the draw-off cock with the wrench and holds the canister under it; the
  canister fills with light.
* *Building*: hammering home rivets and bolts with the wrench's back (a hammer poll on the wrench's head), sparks.
* *Repairing* a machine: the wrench turned on a nut in short pulls, sparks and a puff of steam from the machine.
* *Fighting*: an overhead blow with the wrench (`cd` 1.5).

**4. Parts by LOD.** LOD 0: [FIG-T] in coveralls (bib and straps, rolled sleeves over a brown shirt), tool belt
with three pouches, hammer and wire as geometry; cap, goggles (two brass rings and lenses), cap lamp; wrench, pick;
loads. LOD 1: pouches and wire painted, goggles one brass band, pick head and wrench kept (they read). LOD 2: body,
cap, wrench, load. Bones: rig + `tool_wrench`, `tool_pick` (each scaled to zero while unused), `load_coal`,
`load_aether` (scaled by the carry state), `cap_lamp` (light).

**5. Materials.** Coveralls TC (cloth, worn pale at the knees and seat, coal-black at the cuffs); shirt brown cloth;
cap and belt dark leather; wrench brass jaws on a dark-iron handle; soot smudges on the face and hands. TC share
from above: coverall shoulders and back, about 35 %.

**6. Animations.** `idle` (weight shifts, wipes his brow, looks at the wrench), `walk` (stride 1.93 at 2.8 t/s),
`walk_carry` (the same with the load: shoulders forward), `attack` (1.5 s: the blow lands at phase 0, then the
wrench is drawn back and wound up over the right shoulder for the next one, held there), `work_coal` (pick, 1.2 s a stroke), `work_aether`
(wrench on the cock, then holding the canister, 2 s loop), `work_build` (hammer blows 0.6 s apart, a spark on each),
`work_repair` (three short pulls and a pause, 1.6 s loop), `death` (crumples onto his side, wrench clattering out).
The client knows what he works on from his order's target kind; if the actors cannot tell, `work_build` serves all.

**7. Lights.** Cap lamp (lit: a small warm point, so a mining line of workers reads at night); the aether
canister (fire class, cyan); sparks on blows (fx).

**8. Risks.** Four work clips on a 1,000-triangle figure: keep the pick and wrench as simple, well-shaped forms.
At LOD 1 the load is what tells a carrying worker: keep it big and its colour clean (black sack, cyan canister).

---

## Rifleman (`rifleman`)

**1. Role.** Core ranged infantry that also shoots aircraft (`dmg` 8, range 5, `cd` 1.3, `targets: both`). Read:
the line of team-coloured coats under tall shakos, white crossbelts, long rifles; the volley-and-reload rhythm.

**2. Silhouette.** `radius` 0.32. 0.70 to the top of the shako (the head 0.60). Big forms: the coatee (2D: a redcoat
in the owner's colour) with navy facings, plastron and cuffs; white crossbelts making an X on chest and back; the
knapsack with a grey blanket roll across its top; the bell-topped shako (0.11 tall, a brass plate, a pompom); the
rifle, 0.50 long. Tallest headgear of the infantry and the only straight long gun carried upright: told from the
Marksman (kneels, longer scoped gun, drab coat, soft cap) and the Engineer (no gun, stoops).

**3. How it works.** A single-shot breech-loader of the Martini-Henry kind: a lever behind the trigger guard drops
the breech block; the spent case flips out; a cartridge comes from the pouch on the right front of the belt and is
thumbed in; the lever is raised, which cocks it. That gives the reload its visible steps. Firing at aircraft the
rifle is raised steeply (an `attack_air` variant of the same clip, the torso leaning back).

**4. Parts by LOD.** LOD 0: coat with skirts and tails, plastron with two rows of buttons, crossbelts with a brass
plate where they cross, belt and cartridge pouch, knapsack, blanket roll, canteen, shako with plate, cords and
pompom; rifle: stock, barrel with two bands, lever, sling, foresight. LOD 1: buttons, cords, plate become paint; the
lever stays as a shape (it moves). LOD 2: body, shako, rifle, pack. Bones: rig + `rifle` (held, `elev` for
air targets), `lever`, `case` (ejected, scaled to zero after), `flash`.

**5. Materials.** Coat TC (cloth, paler at the seams), facings navy, crossbelts off-white buff leather (scuffed),
trousers dark grey with a TC welt, black boots with a dull shine, brass buttons and plate, walnut stock, steel barrel.
TC share from above: shoulders, back of the coat and the shako's top band, about 40 %.

**6. Animations.** `idle` (ordered arms: the rifle grounded at his right foot; shifts, adjusts his shako), `walk`
(at port arms, stride 1.90 at 2.75 t/s), `attack` 1.3 s: f 0 the shot (kick: shoulders back, muzzle up 6 degrees,
flash, a puff of white powder smoke that hangs, fx), 0.15 s a half step back, 0.3 lever down and the case out, 0.55
hand to the pouch, 0.8 cartridge in, 0.95 lever up, 1.05-1.3 back to the aim and held still; `attack_air` the same
with the rifle at 45-60 degrees; `quaff`; `death` (shot, staggers, falls onto his back, rifle beside him).

**7. Lights.** Muzzle flash on the `flash` bone (fx draws the shot and smoke from the muzzle point).

**8. Risks.** Twenty of these in a block is the commonest sight in a Concord army: keep LOD 1 strictly under 1,000
and make sure the white X and the shako survive it. Rifle and hands must not pass through the body in the reload.

---

## Flame Trooper (`flamer`)

**1. Role.** Anti-infantry splash at close range (range 2.2, `cd` 0.28, splash 0.6, bonus vs infantry), armour 2.
Read: a bulky pale figure with two tall copper tanks rising past his head and a lance with a burning pilot light.

**2. Silhouette.** `radius` 0.40: the broadest of the infantry. 0.72 to the top of the hood; the tanks rise to 0.86.
Big forms: a sooted pale asbestos-cloth greatcoat to the knee (2D); a short shoulder cape in TC; the back-pack of
two copper fuel tanks (0.09 diameter x 0.38, banded in TC, valve wheels on their domes) with a smaller steel
pressure bottle between them; the hose looped from the pack to a long lance (0.42); a heavy hood round a gas mask
with round glass eyes and a filter canister at the chin. No other infantryman is pale or has anything above his
head.

**3. How it works.** Compressed air in the steel bottle (charged at the Academy's compressor) presses naphtha out of
the two copper tanks through a regulator on the pack (a gauge and a valve wheel) and down the armoured hose. At the
lance a grip valve opens the flow; at the nozzle a small pilot flame, fed by its own thin pipe, lights the jet. The
pilot always burns: the tell, by day and at night. Greek Fire (research) changes nothing in the model; the fx
burns whiter.

**4. Parts by LOD.** LOD 0: coat with split skirts, cape, hood and mask (eyepieces, filter), gauntlets; tanks with
domes, valve wheels, bands; bottle; regulator gauge; hose as a swept tube with brass ferrules; lance with grip
valve, heat shield and nozzle. LOD 1: valve wheels and ferrules painted, hose 6-sided; tanks stay round (they are
the silhouette). LOD 2: body, tank pair as one shape, lance. Bones: rig + `lance` (held), `pilot` (flame sprite
anchor), `nozzle` (jet emitter), `hose_a`, `hose_b` (two skinned segments so the hose follows the lance).

**5. Materials.** Coat off-white cloth, heavily sooted from the hem up and round the cuffs; hood the same; mask dark
leather with brass-rimmed glass eyes; tanks copper with TC bands; bottle grey steel; hose black rubber with brass
ferrules. TC share from above: cape and tank bands, about 30 % (the pale coat itself is part of his read).

**6. Animations.** `idle` (lance held across the body, a glance down at the gauge, the pilot flame flickering),
`walk` (stride 1.72 at 2.5 t/s: heavier, shorter, the tanks lagging), `attack` 0.28 s loop: braced, lance at the
hip, a slow sweep of plus and minus 8 degrees over 1.1 s across the loop; the jet emitter on while attacking, the
last frame of a burst holds only the pilot. `quaff`. `death`: a tank ruptures (a burst of flame from the back, fx),
he pitches forward; the tanks stay on the body, split.

**7. Lights.** Pilot flame (fire class, small orange point at the nozzle); mask eyes (lit faintly orange in the
attack, reflecting the fire); jet (fx).

**8. Risks.** The hose must not pass through the arm as the lance sweeps: two skinned segments plus a looped slack.
At LOD 1 the tank pair must stay clearly above the head.

---

## Rocketeer (`rocketeer`)

**1. Role.** Anti-armour and anti-building (`dmg` 26 with large bonuses vs mech, heavy, structure; range 6.5;
`cd` 2.4; with Proximity Fuses also aircraft). Read: a trooper with a long brass tube on his right shoulder and a
rack of red-nosed rockets on his back.

**2. Silhouette.** `radius` 0.36. 0.70 to the top of his aviator helmet. Big forms: a TC tunic with a leather
jerkin over the shoulders (the launcher rubs there); a riveted brass launch tube (0.55 long, 0.08 bore, flared
venturi cone at the back, a folding leaf sight on its left side, a grip and trigger under it, a shoulder pad); a back
rack holding three rockets nose-up (red noses showing over his right shoulder); a leather aviator helmet, goggles on
the brow. The tube crossing the shoulder and sticking out both ends is his silhouette: nothing else carries a weapon
that way.

**3. How it works.** Spin-stabilised rockets of the Hale pattern (no guide stick, which suits a tube): a sheet-iron
case with a red-painted warhead, three canted vanes in the exhaust that spin it. The tube is loaded from behind: the
venturi cone is hinged and swings aside, the rocket slides in, the cone closes. Pulling the trigger drops a hammer on
the rocket's cap through a port; the rocket burns out in the tube, so the backblast blows out of the venturi and the
firer barely recoils. Proximity Fuses: a small brass fuse cap on each rocket's nose (optional variant: the noses
in the back rack turn brass); Shaped Charges: a copper cone nose (optional variant).

**4. Parts by LOD.** LOD 0: tube with three bands, rivet lines, venturi with hinge, sight, grip and trigger, sling;
rack with three rockets (vanes visible); tunic, jerkin, belt, helmet with goggles and chin strap. LOD 1: rivets and
vanes painted, rocket noses kept (red reads). LOD 2: body, tube, the rack as one block. Bones: rig + `tube` (on the
shoulder, `elev` for aircraft up to 60 degrees), `venturi` (hinge), `rocket_hand` (the round being loaded, scaled to
zero when inside), `flash`, `blast` (backblast emitter).

**5. Materials.** Tunic TC, jerkin brown leather, tube brass with darker bands and soot round both ends, rockets
sheet iron with red noses, helmet dark leather, goggles brass. TC share from above about 35 % (tunic shoulders and
back, partly hidden by the rack: paint the rack's straps TC too).

**6. Animations.** `idle` (tube on the shoulder pointing up, or grounded), `walk` (stride 1.66 at 2.4 t/s, the tube
sloped up and back), `attack` 2.4 s: f 0 launch (a shove of the shoulder, the blast cone out of the venturi, fx),
0.3 lowers the tube, 0.5 reaches over his left shoulder to the rack, 0.9 swings the venturi open, 1.1-1.5 slides the
rocket in, 1.6 closes, 1.8-2.4 shoulders and aims, held still; `attack_air` the same at 45-60 degrees; `quaff`;
`death` (falls to his side, the tube tumbling away).

**7. Lights.** Muzzle and venturi flash (fx from the `flash` and `blast` bones).

**8. Risks.** The backblast cone must never point through a neighbour in a block: keep the tube high and sloped so
the venturi points up and back. The rack must read as three rounds, not one lump, at LOD 1.

---

## Field Surgeon (`surgeon`)

**1. Role.** Support: heals infantry nearby (8 hp/s, range 4, `cd` 1), no weapon. Read: the only white figure with a
black bowler and a beaked mask, a satchel, and a green glow in his hand while healing.

**2. Silhouette.** `radius` 0.32. 0.72 to the bowler's crown. Big forms: a long white coat to the shins (2D) with
a TC tabard over it front and back bearing a white cross; a TC armband; a brass-buckled leather satchel on a
strap; a dark leather mask with round green-glass goggles and a short beak (the filter); a black bowler with a TC
band; the atomiser pistol holstered on the right hip. The white coat and the bowler are his read.

**3. How it works.** The "aether injector" heals at four tiles, so it is an atomiser, not a needle: a brass pistol
with a glowing green vial on top and a rubber squeeze bulb under the grip. Squeezing the bulb draws the tincture
from the vial and throws a fine glowing mist toward the patient (fx draws the stream and motes; the model gives the
nozzle point and the bulb's pumping). The satchel holds spare vials; one is changed now and then in the idle.

**4. Parts by LOD.** LOD 0: coat with skirts, tabard, armband, belt, satchel with buckle and strap, holster; mask
with goggles, beak, straps; bowler with band; atomiser: barrel, vial, bulb, nozzle. LOD 1: buckles and straps
painted; beak and goggles kept as shapes. LOD 2: body, bowler, satchel. Bones: rig + `atomiser` (held or
holstered), `bulb` (squeeze: scale), `vial` (glow), `nozzle` (emitter).

**5. Materials.** Coat off-white linen, stained at the hem and cuffs (blood-brown, sparingly); tabard TC with the
white cross; mask and satchel dark leather; bowler black felt; atomiser brass, vial glass with green tincture. TC
share from above: tabard shoulders, bowler band, armband, about 30 %; the white coat makes up the rest of his read.

**6. Animations.** `idle` (hands clasped behind, looks round at the wounded), `walk` (stride 1.79 at 2.6 t/s, the
satchel bouncing), `heal` (`fl & 64`, 1 s loop: the atomiser held out toward the patient (aim yaw), the bulb pumped
twice, the vial pulsing), `quaff`, `death` (crumples forward onto his knees, then down; the vial spills a green
smear, fx).

**7. Lights.** The vial (fire class, green, brighter while healing); the nozzle's mist (fx).

**8. Risks.** The green must not be confused with the Court's fey green: keep it a yellow-green tincture in a glass,
small and bright, never a halo round the figure.

---

## Marksman (`sniper`)

**1. Role.** Range 11 caster-killer (`dmg` 26 + 20 vs infantry, `cd` 2.5); Snipe (aim 1.5 s, 150 damage);
Camouflage (cloaked 15 s). Read: a figure kneeling behind a very long scoped gun on a bipod; in a game, the red
aiming ray of a Snipe.

**2. Silhouette.** `radius` 0.34. 0.70 standing, 0.48 kneeling (his fighting pose). Big forms: a long drab-green
field coat with an Inverness shoulder cape in TC tweed; a TC scarf and sash; a deerstalker cap; the elephant gun,
0.70 long, with a brass telescope 0.36 long on two mounts along its top, a muzzle brake and a folding bipod. The
longest gun in the faction, held low: told from the Rifleman by the kneel, the scope's brass tube and the soft cap.

**3. How it works.** A heavy bolt-action rifle: after each shot the bolt is lifted, drawn back (the case flies),
pushed home and turned down. The bipod's legs fold up along the barrel on the march and swing down when he kneels.
The telescope's objective faces the target; during a Snipe it shows a red glint (the game's telegraph, kept from the
2D art) and fx draws the thin red ray from it. Steel-Core Rounds change nothing visible. Camouflage (`fl & 1<<16`):
a ghillie cape of leaves and grass strips over the hat and shoulders (a separate mesh, scaled up in a short
throw-on clip); the engine draws a cloaked unit translucent for its owner.

**4. Parts by LOD.** LOD 0: coat, cape, scarf ends, sash, belt with cartridge loops, deerstalker with tied flaps;
gun: stock with cheek piece, action with bolt handle, barrel, muzzle brake with side ports, telescope with lens caps
and mounts, bipod legs, sling; ghillie cape. LOD 1: cartridge loops and mounts painted; telescope, brake and bipod
kept. LOD 2: kneeling body, gun, cap. Bones: rig + `gun` (held), `bolt`, `bipod_l`, `bipod_r`, `scope_glint`,
`flash`, `ghillie` (scale 0 when not camouflaged).

**5. Materials.** Coat drab olive cloth, cape TC tweed (paint with a fine check in the detail texture), scarf TC,
cap brown tweed, gun walnut and blued steel, telescope brass. TC share from above: the cape covers the shoulders and
back, about 35 %.

**6. Animations.** `idle` (standing, gun sloped on the shoulder, scanning with a hand over the eyes), `walk` (stride
1.66 at 2.4 t/s, gun on the shoulder), `kneel` (0.5 s into the firing position, bipod down; the attack starts from
it), `attack` 2.5 s: f 0 the shot (heavy kick: shoulders thrown back, the muzzle jumps 10 degrees, a great flash and
a long drifting cloud from the brake's side ports, fx), 0.5-1.3 bolt worked (lift, back, the case out, home, down),
1.3-2.5 settles back to the aim, still; `snipe` (`fl & 256`, 1.5 s: motionless on the aim, breathing slowed, the
glint lit; then the shot uses the attack clip's f 0); `camo_on` (0.6 s: the ghillie thrown over), `death` (thrown
back by the hit, the gun falling across him).

**7. Lights.** Scope glint (lit only during Snipe, red); muzzle flash (fx).

**8. Risks.** A 0.70 gun on a 0.48 kneeling figure must not clip the ground: the bipod sets the height. The ghillie
cape must look like a loose net of strips, not a bush on legs.

# B. Ground machines

Two families, and the difference shows: **clockwork** (Spider, Mite) runs on a wound mainspring: no fire, no
smoke, no stack; its tells are a turning key, a spinning fan-fly governor and red glass eyes. **Steam** (Walker,
Ironclad, Mortar, and the Landship in D) carries a firebox and a boiler: a stack that smokes, a glowing firebox
door or grate, a safety valve and a whistle, steam lines to what moves. Every steam machine has a visible crew
place (a viewport, a visor, a cupola, a cab).

---

## Clockwork Spider (`spider`)

**1. Role.** Fast raider and infantry shredder (speed 4.2, the fastest Concord ground unit; `dmg` 6 + 3 vs
infantry, `cd` 0.55, melee). Read: a low brass-and-colour dome scuttling on six legs, two red eyes.

**2. Silhouette.** `radius` 0.48. Body 0.50 long x 0.42 wide; dome top 0.42 at rest; belly 0.16 off the ground;
feet on a ring of radius 0.46 (within 0.53). Big forms: the dome (front two-thirds a TC enamelled carapace plate
between brass ribs, the rear third brass with the copper spring wheel on top and the key behind); a riveted iron
waist band (2D) from which the six legs spring; the iron snout with two red glass eyes and a pair of steel
mandibles. Low, wide and leggy: from the camera a disc with a fringe of legs. The Mite is a third of its size with
four legs; nothing else Concord is that low.

**3. How it works.** A mainspring in a barrel under the dome, wound at the Foundry through the square key at the
rear, drives a gear train to a central crankshaft with two throws 180 degrees apart: each throw drives one tripod
(front-left, middle-right, rear-left / front-right, middle-left, rear-right) through cranks and rods into the leg
roots, so three feet are always down. The copper wheel on the back is the barrel's great wheel, turning as the
spring runs out; a pawl clicks over its ratchet. A small four-vaned **fan-fly** (the governor striking clocks use)
spins on a post beside it, a blur when the spider runs, slow at rest: it is what holds the speed even. The
mandibles are snapped shut by a cam and a spring of their own.

**4. Parts by LOD.** LOD 0: dome with ribs and carapace plate (rivets at the rib edges), spring wheel with spokes
and ratchet, pawl, fan-fly, key, waist band with six hip drums, legs of three segments each (coxa drum, femur as a
riveted iron beam, tibia tapering to a steel point with a rubber-shod pad), snout with eyes and mandibles, a maker's
plate. LOD 1: rivets and maker's plate painted; legs 6-sided, mandibles one shape each; wheel a disc with painted
spokes. LOD 2: dome, band, six two-segment legs, eyes as paint. Bones: `body` (bob, pitch), `leg_{1..6}_{a,b,c}`
(dist, solved per foot), `mand_l`, `mand_r`, `wheel` (slow turn), `fly` (spin by speed), `key`.

**5. Materials.** Carapace TC (paint, chips showing brass at the rib edges); ribs and rear dome brass, polished
where it rubs; wheel copper; legs dark iron, bright steel at the points; eyes red glass (lit). TC share from above
about 40 % (the carapace is most of what the camera sees).

**6. Animations.** `idle` (crouched, legs shifting one at a time, snout sweeping, mandibles twitching; the fly slow),
`walk` (a tripod run: three steps of each tripod a second at speed, `meta.stride` = 1.40 per full cycle at 4.2 t/s;
the body skims level with a small roll toward the planted tripod), `attack` 0.55 s: phase 0 the bite lands (it has
sprung forward 0.12 off the hind pair, the front pair reared, mandibles shut), 0.15-0.45 settles back, jaws open,
crouches for the next; `death` (the legs fold under, the mainspring bursts out of the dome as a loose coil, the
wheel spins off, sparks, fx).

**7. Lights.** Eyes (lit, red; flare brighter on the bite). No smoke.

**8. Risks.** Six legs at three cycles a second without foot slide is the hardest gait in the faction: solve each
foot to a planted point, and test on the moving ground grid. Keep the legs thick enough to survive LOD 1.

---

## Clockwork Mite (`mite`)

**1. Role.** A tiny biter dropped by the Skywatch Aerostat (`dmg` 2.4, `cd` 0.7, lives 40 s). Read: a cat-sized
team-coloured bug darting about in fours and fives.

**2. Silhouette.** `radius` 0.25. 0.34 long x 0.22 wide x 0.15 tall. Big forms: a domed shell all in TC (2D),
four skittering legs, one red eye in an iron snout, two pincers, a small key behind. Told from the Spider by size,
leg count, the single eye and the all-colour shell.

**3. How it works.** The Spider's mechanism in small: a spring, two cranks for diagonal leg pairs (a trot), a cam
for the pincers. It runs down: over its last 5 seconds the key slows, then stops. It is dropped curled into a ball
(legs tucked under the shell) from the Aerostat's rack and opens on landing.

**4. Parts by LOD.** (Infantry class budget.) LOD 0: shell with a rim bead, four two-segment legs, snout, eye,
pincers, key. LOD 1: legs one segment with a bend, key painted. LOD 2: shell and eye. Bones: `body`, `leg_{1..4}_
{a,b}` (dist), `pin_l`, `pin_r`, `key`.

**5. Materials.** Shell TC over brass (the rim bright brass); legs dark iron; eye red glass. TC about 70 % from above.

**6. Animations.** `idle` (jittery: turns in place, taps), `walk` (a diagonal trot, stride 0.60 at 3.6 t/s: six
cycles a second, a blur of feet), `attack` 0.7 s: phase 0 the nip (lunged 0.06 forward), back and ready; `drop`
(0.6 s: curled, it tumbles, lands with a bounce and unfolds: the engine drops it from the Aerostat's rack point);
`death` (when killed or run down: the key stops, the legs splay, a pop of sparks, fx; it lies on its back).

**7. Lights.** The eye (lit, red, fading over the last 5 s of its life).

**8. Risks.** The drop needs the engine to animate a fall from the Aerostat's height to the ground (an offset in y
for 0.6 s); agree with the rig owner how a spawn from altitude is played.

---

## Steam Walker (`walker`)

**1. Role.** Armoured skirmisher and mobile anti-air (armour 7, twin autocannons `dmg` 6, range 5, `cd` 0.45,
fires on the move, `targets: both`). Read: a round copper boiler on two tall bird legs, guns at its sides, its hull
turning toward the target while it walks.

**2. Silhouette.** `radius` 0.55. Keep the approved demo model (`view3d_demo/models/walker.js`, the stills in
`ba-review/3d-demo/`) and scale it to DESIGN.md's height: **1.45 to the hull top**, the stack's mouth at 1.80. The
demo stands about 1.85 to the hull top, so scale it by 0.78 (hull 0.66 across, guns 0.36 out from the centre each
side). Big forms: the copper boiler-hull (a squat egg, wider than tall) with the TC cowl over its brow and pauldrons
over the gun mounts; the round brass viewport with the goggled driver behind; the iron stack with a spark-arrester
crown; two reverse-jointed legs (thigh, shin, metatarsal) with rams across each joint and three-toed clawed feet;
the two autocannons with drums above them. The tallest Concord ground unit short of the Landship: a ball on stilts.

**3. How it works.** (Demo, kept.) A coal firebox behind the hull (iron door with glowing slots) heats the boiler;
steam goes down copper lines round the flanks to the hips and through valves to a ram across each joint, cylinder
and rod sliding over each other as the leg bends. The hull rides on a brass slewing ring on the pelvis, so it turns
toward the target while the legs keep walking (the sim's `turret` angle; full circle, so it can walk away and fire
back). Each gun is fed from the drum above it by a chute; it fires, recoils inside its perforated cooling jacket and
throws the spent case out sideways. One driver sits behind the viewport and fires both guns; he climbs in by a
roof hatch behind the cowl (add it: a hinged riveted lid with a grab handle, and rungs on the right thigh).
The safety valve and whistle on the boiler's shoulders, a sight glass and a gauge at the back, steam wisps from the
valve wheel.

**4. Parts by LOD.** LOD 0 as the demo (about 9,000 once its rivets are trimmed to the edges the camera sees). LOD 1:
rivets, the maker's plate, the grab rail, the sight glass and the clevis cheeks become paint; hoses 6-sided; drums
and jackets kept (they read); about 2,500. LOD 2: hull, stack, two legs of three boxes, two gun cylinders. Bones
(demo): `hull` (aim: yaw on the slewing ring; bob, roll, lean from the walk), `thigh_l/r`, `shin_l/r`, `meta_l/r`,
`foot_l/r` (dist), the ram cylinders and rods (re-aimed between anchors each frame: bake them as bones solved in
the pose function), `gun_l/r` (elev for aircraft, up to 70 degrees), `barrel_l/r` (recoil), `flash_l/r`,
`case_l/r`.

**5. Materials.** Hull copper (polished on the brow, dulled and streaked with verdigris low down), cowl, pauldrons
and leg greaves TC paint, belly and legs dark iron, rams brass and steel, drums brass, jackets steel. TC share from
above about 35 % (cowl and pauldrons), as in the demo's stills.

**6. Animations.** `idle` (breathing on its springs, the hull turning slowly to look, steam from the valve),
`walk` (stride 1.50, the demo's: 1.07 cycles a second at 1.6 t/s; duty 0.55, the hull bobbing and rolling toward
the planted leg), `attack` 0.45 s: guns alternate, so each gun's cycle is 0.9 s: phase 0 the left gun fires (barrel
back 0.05, flash, case out, the hull kicks 1 degree), 0.45 the right; plays over `walk` when firing on the move
(upper-body clip blended over the legs: the guns and hull only); `death` (the boiler bursts in a cloud of steam,
fx; the walker slumps forward onto its knees, the stack bent).

**7. Lights.** Firebox door slots (fire, breathing), viewport glass (lit), a small headlamp under the cowl's brow
(add one: lit, warm), muzzle flashes; smoke from the stack (thicker when walking), steam wisps from the valve and the
knees as a foot plants.

**8. Risks.** The demo's height must come down without making the legs spindly: shorten the legs more than the hull
if needed (hull 0.66 across, hip at 0.98). Its speed in `meta` (2.2) is the demo's, not the game's (1.6): reset it.

---

## Ironclad (`ironclad`)

**1. Role.** Main battle tank: armour 8, a turret cannon (`dmg` 40, splash 0.7, range 6, `cd` 2.0), ground only.
Read: a long riveted tracked hull with a domed brass turret and a long gun, slow to turn.

**2. Silhouette.** `radius` 1.1. 2.20 long x 1.36 wide x 1.20 to the turret roof (DESIGN.md), the commander's cupola
to 1.32; the gun reaches 0.55 past the bow. Big forms: two heavy track units (0.30 wide, 0.55 tall) under iron
fenders; the hull between them, its sloped glacis in front and the engine deck behind; the domed turret (0.80
across, set a little forward of centre) with its mantlet and gun. A low, long box with a dome: wider and lower than
anything but the Landship, and only one turret.

**3. How it works.** A locomotive-type boiler lies lengthwise in the rear hull, fired from the back (the stoker's
firebox door glows through a grate in the rear plate between two red tail lamps); twin exhausts in perforated heat
shields with spark arresters rise at the rear corners. A two-cylinder engine under the deck drives a cross shaft
to the **drive sprockets at the rear**; it steers by clutch and brake on each side (skid steering), so the tracks
can run at different speeds or opposite ways to turn on the spot. Each track runs over six road wheels on bogie
arms, back over two return rollers, round the toothed sprocket behind and the idler in front (the idler on a
tensioning screw). The turret turns on a geared ring driven by a small steam motor and worm (fast: 3.2 rad/s). The
gun is a quick-firer with a hydraulic recoil buffer: the barrel slides back in its sleeve and a spring runs it out.
Crew of five: driver (visor in the glacis, under an armoured hood), commander (cupola with vision blocks; head out of
combat, down in a fight), gunner and loader in the turret, stoker at the back. Entry by the turret hatch and the
cupola; shells are racked round the turret basket. Stowage tells the story of a crew living on it: toolbox, spare
links, pick and shovel, tow cable, a pennant on the aerial (2D).

**4. Parts by LOD.** LOD 0: track belts of linked plates (geometry on the top run and the faces the camera sees;
the links run by UV scroll: one per-instance parameter per track), sprockets with teeth, idlers, 12 road wheels
with bolted hubs, 4 return rollers, bogie arms, fenders with mudguards, glacis with visor, vision blocks, two caged
headlamps, tow hooks, deck plates with seams, grilles, engine hatch, filler cap, lifting eyes, exhausts with
shields and arresters, rear plate with grate and lamps; turret dome with two rivet rows, band, mantlet, coax gun,
periscope, whistle, stowage bin, cupola and hatch lid, commander figure (head and shoulders), gun with sleeve,
bands and muzzle brake; stowage; aerial and pennant. LOD 1: rivets, grilles, vision blocks, hinges, tools painted;
road wheels as discs, 4 of 6 visible per side; tracks a smooth belt with painted links; about 5,000. LOD 2: hull,
two track boxes, turret, gun. Bones: `hull` (rock and pitch on the suspension, from accel and the shot), `turret`
(aim), `gun` (small elev wobble), `barrel` (recoil), `sprocket_l/r`, `idler_l/r`, `wheels_l/r` (dist; separate
sides so a turn can run them apart), `cupola_lid`, `commander` (raised or lowered), `pennant` (sway), `flash`.

**5. Materials.** Hull and turret base riveted plate; upper deck plates TC (paint, scuffed bare at the hatch and
along the walkways); fenders iron with a TC-stripe along their outer edge (2D); turret brass-domed with a TC band and
a TC roundel on its roof (an air-recognition mark, so friendly airships do not shell it: it also carries the team
colour where the camera sees most); tracks dark iron, polished on the contact faces; mud and dust caked up to the
fenders, soot round the exhausts. TC share from above about 35 %.

**6. Animations.** `idle` (engine ticking over: a faint shudder of the hull, exhaust puffs, the commander looking
round, the turret drifting a few degrees), `move` (tracks and wheels from distance: sprocket radius 0.20, so
1.5 turns a second at 1.9 t/s; reverse runs them backward; turning on the spot runs the sides apart), `attack` 2.0
s: phase 0 the shot: the barrel slams back 0.20 into its sleeve, the turret kicks back on its ring, the hull rocks
2 degrees away from the aim and the mantlet noses up, a flash and a smoke ring (fx); 0.15-0.7 the barrel runs out,
the hull settles with one small rebound; 0.9 the commander ducks and rises; 1.2-2.0 held, the gun steady. `death`:
the ammunition goes up, the turret is thrown 1-2 tiles up and lands askew on the deck or beside the hull, the
hull burns; the wreck (hull with the turret off, tracks broken) stays for the fx's wreck time.

**7. Lights.** Two caged headlamps on the glacis (lit, with short narrow beams at night, fx), red tail lamps (lit,
faint), the rear grate and the gaps of the firebox door (fire), the driver's visor (lit, faint); exhaust smoke from
both pipes, heavier when moving and after a shot; a whistle of steam now and then.

**8. Risks.** Track belts are expensive: model the belt as one continuous strip with a link texture and add real
links only on the top run at LOD 0. Ask the rig owner for per-side track speeds (turning on the spot looks wrong
without them).

---

## Siege Mortar (`mortar`)

**1. Role.** Siege artillery: range 11 (out-ranges every tower), minimum range 3, `dmg` 60, splash 1.4, `cd` 4.5,
Attack Ground; helpless alone. Read: a low, crouched two-legged gun carriage whose great short barrel points steeply
at the sky when it fights. See `concord_mortar.svg`.

**2. Silhouette.** `radius` 0.60. Hull 1.20 long x 0.62 wide x 0.30 deep, carried low: hull top 0.72 (half the
Walker's height). Two short, thick legs set wide (feet 0.50 either side of the centre line, broad round pads) with
knees forward. The gun: a banded barrel 1.10 long and 0.22 across (thick and short: a siege mortar, not a field
gun) on trunnions just behind the middle of the hull; on the march it lies along the spine nearly level, its muzzle
brake 0.20 past the bow; in a fight it rises to 45-70 degrees, the muzzle up to 1.55. A horizontal copper boiler
across the rear with a short stack. From above: a cross of the gun along a narrow body and two wide feet; from the
side: low and long, and in a fight the only Concord unit with a barrel pointing at the sky. Told from the Walker
(tall, round, guns at its sides) by its low box hull and the one big gun along its back.

**3. How it works.** The boiler at the rear drives the legs through rams as on the Walker (the same rams and
clevises, **[RAM]**, one size up), but the legs are built for weight, not reach: a short thigh and shin, knee
forward, and under each foot a spade-toed pad. Two **trail spades** fold under the hull's rear; when it stops to
fight they drop and bite into the ground, as field guns' trails do, because the recoil of this gun would push the
machine back on its feet. The gun sits in a cradle on trunnions; a toothed elevating arc on the cradle meshes with
a pinion turned by a small steam motor (its exhaust puffs as the gun rises). The machine turns its whole body to aim
(no turret). It loads at a fixed low angle like a real heavy gun: after each shot the barrel comes down to 10
degrees, the loader on the open rear deck swings the brass breech block aside, rams a shell from the ready rack (six
shells upright in a rack behind the breech, under a hinged lid), closes it, and the arc winds the barrel back up.
The driver sits in an armoured cab at the hull's front with a vision slit; the loader works in the open behind a
low shield on the deck.

**4. Parts by LOD.** LOD 0: hull with TC flank plates and a riveted deck, cab with slit and roof hatch, boiler with
bands, dome, safety valve and stack, legs with rams, knee drums and pads, trail spades on their hinges, cradle,
trunnions and brackets, elevating arc and pinion motor, barrel with three hoops, brass breech block, slotted muzzle
brake, shell rack and lid, loader figure, steam lines. LOD 1: rivets, rack lid hinges, pinion motor details
painted; the arc kept (it moves and reads); loader simplified to [FIG-T] LOD 1. LOD 2: hull, legs, gun. Bones:
`hull`, legs `thigh_l/r`, `shin_l/r`, `foot_l/r` (dist), rams, `spades` (deploy), `cradle` (elev, by the clip and a
per-instance elevation parameter if the rig offers one: elevation grows with range from 45 to 70 degrees), `barrel`
(recoil), `breech` (swing), `shell` (the round being rammed, scaled to zero after), `loader` (a figure with a short
clip of its own), `flash`.

**5. Materials.** Hull riveted plate; TC flank plates and cab roof; legs dark iron, rams brass; barrel dark iron
with brass hoops and a brass breech; boiler copper; the muzzle brake sooted black; the deck worn bright round the
breech. TC share from above about 30 % (flank plates, cab roof, the shield on the loader's deck).

**6. Animations.** `idle` (crouched, the boiler ticking, steam from the safety valve, the loader leaning on the
shield), `walk` (stride 1.10 at 1.6 t/s: a heavy short step, 1.45 cycles a second, the hull pitching a little; a hiss
of steam from the knee as each foot plants, 2D), `deploy` 0.5 s (entered when it starts attacking: it squats, the
spades drop and dig, the barrel winds up; `undeploy` the reverse when it moves off), `attack` 4.5 s: phase 0 the
shell leaves (the whole machine squats 0.05 on the blast, the barrel slams back 0.18 along its bore, fire and
smoke from the brake's slots, steam from the knees and the safety valve, fx), 0.4 runs out; 0.8-1.6 the barrel
winds down to 10 degrees; 1.7 the breech swings aside, 1.9-2.5 a shell lifted from the rack and rammed, 2.6 breech
closed; 2.8-3.8 the barrel winds back up to the firing elevation; 3.8-4.5 held. `death`: the legs buckle, the
boiler bursts, the barrel drops onto the deck.

**7. Lights.** Firebox glow through the boiler's rear door (fire), the cab's vision slit (lit), muzzle flash; smoke
from the stack, steam from the valve, knees and pinion motor.

**8. Risks.** The game's description calls it a "crawling siege engine" while both 2D views draw a two-legged
walker; this sheet keeps the approved walker but makes it read as a crouched gun carriage (see G.6). The legs must
not look like a short Walker: wide stance, round pads, low hull and the trail spades are what separate them.

# C. Aircraft

Shared rules for the four Concord aircraft (and the Courier in F):
* **Cruise height.** Nothing has decided it yet; this sheet proposes that the lowest part of every aircraft clears
  2.8 (the tallest building bulk) so nothing flies through a roof: Gyrocopter skids at 2.8 (body centre 3.0),
  Aerostat basket 2.9 (envelope centre 3.9), Transport Dirigible gondola 3.0 (envelope centre 3.65), Dreadnought
  gondola 3.0 (hull centre 3.95), Courier 3.2 (envelope centre 3.65). Each model is built around its own centre
  and `meta.alt` gives that height; the rig owner may lower them all together if the screen offset from the ground
  position is too much (then chimneys and masts are the only things they cross).
* **Lift and power.** Airships float on hydrogen made at the Airship Dock's gasworks (the Aerodrome keeps tanks of
  it); every Concord aircraft burns **aether spirit** in a light flash boiler, which is why they cost aether and why
  their exhaust is a thin blue-white vapour, not coal smoke. The Aerostat is the exception: it is lifted by aether
  vapour itself (it costs 100 aether), and its envelope glows faintly at night.
* **Idle in the air** is never still: a slow bob of 0.03-0.06 and a little roll, props or rotor always turning.
  Aircraft never land in the game; the dying clip ends in a wreck on the ground (the engine moves it from cruise
  height to the ground over the clip).
* **Shadow**: the LOD 2 shape, cast on the ground by the sun as usual.

---

## Gyrocopter (`gyro`)

**1. Role.** Fast air raider (speed 4.6) with a chin machine gun (`dmg` 7, range 4, `cd` 0.7, hits ground and air);
with Sky Rockets it fires rockets at aircraft (`dmg` 20, range 6, `cd` 1.5) after hovering still for 0.5 s. Read:
a small egg cab under a spinning rotor disc, nose down, a long banded tail boom. See `concord_gyro.svg`.

**2. Silhouette.** `radius` 0.45. Cab 0.46 long x 0.32 wide x 0.34 tall; with the boom 0.98 long overall; main
rotor 1.10 across (it may reach past the radius); 0.56 tall from skids to rotor hub. Big forms: the egg-shaped cab
with a glass bubble at the front; the rotor mast and two-bladed rotor; stub wings either side of the cab with
rocket rails; the engine pod behind the cab; the boom with a fin and a tail rotor; two skids. Told from every other
aircraft at once: the only one without an envelope, the smallest, and the only one that flies nose-down.

**3. How it works.** It hovers to fire its rockets, so the rotor is **powered** (a true autogyro cannot hover):
the flash-boiler turbine in the pod behind the cab drives the rotor mast through a bevel gearbox under the hub, and
a shaft along the boom to the tail rotor, which cancels the torque. The rotor head shows how it is flown: a
swashplate under the hub, two pitch links up to the blade roots, flapping hinges; the whole disc tilts forward in
flight, which is why it flies nose-down. The pilot sits in the bubble on the stick; the machine gun on a chin pintle
swings 20 degrees either way on a linkage from his sight; its ammunition box is on its left, cases fall from the
right. Sky Rockets: two rockets on rails under each stub wing, fired electrically from the cockpit; the empty rail
is refilled in the clip (a reload rack in the wing root: keep it simple, the rocket's bone scales back in).

**4. Parts by LOD.** LOD 0: cab with frames and rivets, bubble with glazing bars, pilot (head, goggles, TC scarf
streaming back), stick, rotor hub, swashplate, pitch links, two blades with brass tips, mast fairing, gearbox,
engine pod with three exhaust stubs and a cooling grille, stub wings with rails and four rockets, chin gun with
ammunition box, boom with three TC bands, fin, tail rotor and its gearbox, skids with cross tubes. LOD 1: rivets,
grille, linkage painted; pilot a head and shoulders; rotor a blurred disc card (translucent, TC tips as a ring) plus
the two blades at low speed only; about 2,500. LOD 2: cab, boom, a disc. Bones: `body` (pitch nose-down with speed,
bank in turns, bob), `rotor` (spin: always), `tail_rotor` (spin), `gun` (aim: plus or minus 20 degrees, elev),
`flash`, `rocket_{1..4}` (scaled to zero when fired, back after the cooldown), `scarf` (flutter).

**5. Materials.** Cab paint mixed brass and TC (2D: tinted with the owner's colour) with brass frames, bubble glass,
boom TC bands on dark iron, blades varnished wood with TC tips, engine pod iron with soot round the stubs, skids
steel. TC share from above about 35 % (cab top, boom bands, blade tips through the disc).

**6. Animations.** `fly` (rotor at full speed, body nose-down 12 degrees at cruise, 4 degrees in a hover, banking
into turns), `attack` 0.7 s: phase 0 a short burst (three flashes over 0.15 s, cases falling), the gun's pintle
following the aim; `attack_rocket` 1.5 s: `steady` first (0.5 s: the nose comes up level, the hover, the sim's aim
time), phase 0 a rocket leaves its rail with a puff of backblast, the body jolts back 2 degrees; `death` (smoke from
the pod, the tail rotor stops, it spins round the mast while falling, crashes and rolls onto its side; the blades
snap on impact).

**7. Lights.** A small brass landing lamp under the nose (lit), a red lamp on the fin tip (lit), the pod's exhausts
(fire, faint blue), muzzle flash; a thin vapour trail from the stubs.

**8. Risks.** Whether the rockets show before Sky Rockets is researched needs a flag: the 2D art only knew when the
last shot was a rocket. Ask for an upgrade bit in the snapshot like the Dreadnought's flak turret (`fl & 1<<18`); until
then draw the rails empty and show the rockets only in `attack_rocket`.

---

## Transport Dirigible (`dropship`)

**1. Role.** Transport: carries 8 supply of ground units (an Ironclad alone fills it), no weapon, Afterburner
(speed x1.7 for 4 s). Read: a fat canvas blimp with two pusher propellers and a timber gondola with lit windows.

**2. Silhouette.** `radius` 0.80. Envelope 1.76 long x 0.62 across (a blunt nose, a long taper aft); gondola 0.72
long x 0.28 wide x 0.24 tall slung 0.08 under it; total height 0.98. Big forms: the envelope in its rigging net with
a TC nose cap and two TC bands; cruciform tail fins in TC; two pusher propellers on outriggers from the gondola; the
gondola itself. Told from the Dreadnought (2.9 long, iron-grey, rigid, gun under its nose) by its size, soft canvas,
blunt shape and the propellers beside the gondola rather than on the hull; from the Aerostat by being long, not
round.

**3. How it works.** A non-rigid airship: a rubberised cotton envelope holds its shape by pressure. Inside it two
ballonets (air bags) are kept full by **air scoops**: a short canvas tube behind each propeller, catching its wash
and leading up into the envelope's belly (a real blimp detail, and a part that plainly does something). Battens
stiffen the nose (the TC nose cap is the batten cover). The gondola hangs from the net's catenary cables. Two
flash-boiler engines sit in the outrigger nacelles and drive the pusher propellers; the rudders and elevators on
the fins are hinged and move when it turns and climbs. Infantry ride inside (their faces at the windows); they go
in and out through a belly hatch on a rope ladder. Machines ride **slung** under the gondola in a cradle of four
cables from a winch in its floor: an Ironclad does not fit inside anything this size, and a sling is how it would be
done. Afterburner: aether is injected straight into the burners; the exhausts throw blue flame, the propellers blur
and a trail of steam streams back.

**4. Parts by LOD.** LOD 0: envelope (24 segments round, 20 along) with net lines as geometry on the upper half, the
nose cap with battens, two bands, fins with rudders and elevators on hinges, air scoops, rigging cables, gondola
with planked sides and brass trim, six windows, a door, belly hatch with ladder, nacelles with exhausts and
four-bladed propellers, a searchlight under the gondola's nose, mooring lines coiled at the nose. LOD 1: net and
battens painted, rigging as 4 cables, windows painted with lit glass, propellers as blurred disc cards; about 2,500.
LOD 2: envelope, gondola, fins. Bones: `body` (bob, pitch, roll), `prop_l/r` (spin; faster under Afterburner),
`rudder`, `elevator` (by turn and climb), `hatch`, `ladder` (unrolled during a load or unload), `winch` (the sling
cradle's height), `sling` (anchor of the slung machine).

**5. Materials.** Envelope pale doped canvas (cream, darker at the seams, oil-stained under the nacelles); nose cap,
bands and fins TC; gondola varnished timber with brass trim, iron armour plates on its lower sides (the "armoured"
of the description, armour 2); nacelles iron; props wood. TC share from above about 33 %.

**6. Animations.** `fly` (slow bob, the props turning, the fins trimming), `boost` (`fl & 1<<28`, 4 s: props a blur,
flames, the body pitched 3 degrees nose-down), `load` and `unload` (1 s: the hatch drops open and the ladder
unrolls, then rolls up; when the cargo is a machine the winch lowers the sling instead), `death` (the envelope tears
along its top, gas burns off in a sheet of flame (fx), it folds in the middle and falls; the wreck is the gondola on
its side under the burning rags of the envelope).

**7. Lights.** Gondola windows (lit), the searchlight under its nose (lit, a cone sweeping the ground ahead at
night, fx), red and green running lamps on the gondola's port and starboard corners, exhaust (fire, faint blue).

**8. Risks.** Showing the cargo needs the client's knowledge of what is aboard (it has it for its own transports;
for enemies only the count, if at all): faces at the windows by count are cheap; a slung machine would be the
machine's own model at the `sling` point (an engine feature to agree on). Hide nothing worse than that: an Ironclad
inside the gondola is impossible.

---

## Dreadnought Zeppelin (`dreadnought`)

**1. Role.** Capital airship: armour 5, 850 hp; a fixed bow cannon (`dmg` 50, splash 0.9, range 6.5, `cd` 2.2) aimed
by turning the ship (turn 2.0); with Flak Turret research a dorsal anti-air gun (`cd` 0.45, turret); Self-Destruct
(4 s fuse, 150 damage in 3 tiles). Read: a long iron-grey armoured airship with team bands, a heavy two-deck
gondola, and a gun under its chin.

**2. Silhouette.** `radius` 1.30. Hull 2.86 long x 0.96 across, total height 1.42 with the gondola and fins; four
engine nacelles: two on the flanks amidships, two pushers astern. The gondola 1.10 long x 0.38 wide x 0.34 tall, two
decks, under the forward half. Big forms: the rigid riveted hull with three TC bands; four big fins; the four
nacelles on braced pylons; the gondola; the chin casemate with its gun; (researched) the dorsal flak turret. The
largest Concord aircraft by far and the only metal one.

**3. How it works.** A **rigid** airship: ring frames and longitudinal girders under an outer skin of thin riveted
plates (the armour), gas cells inside. The four engines are flash-boiler turbines in nacelles that mechanics reach
along the pylons; the pylons are braced with struts, and each nacelle has a radiator under it (condensing the
exhaust steam back to water, which an airship cannot afford to lose). The bridge is the upper deck of the gondola
(raked windows, lit); the lower deck is the crew and ammunition deck (portholes, lit; no dummy guns: the 2D's gun
ports fire nothing, so they become portholes). The **bow cannon** is fixed in a casemate under the nose (elevation
only, on a toothed arc), because the sim aims it by turning the hull; shells come to it by a hoist from the lower
deck along the keel walkway. The **flak turret** (research) sits on the spine on a pedestal, twin barrels behind a
curved TC shield, reached from the keel by a ladder shaft (its hatch on the spine); it turns freely. Self-Destruct:
klaxon lamps along the hull flash red while the fuse burns and fires break out from the vents.

**4. Parts by LOD.** LOD 0: hull with plate seams, rivet rows on the visible upper flanks, 3 bands, the crest (TC
shield with a brass gear) and brass name board on both flanks, spine walkway with a hatch and ventilator cowls;
fins with ribs, brass leading edges, rudder and elevator hinges, running lamps; four nacelles (cowling rings,
radiator, exhaust stubs, four-bladed propeller) on braced pylons; gondola with bridge windows, portholes, TC stripe,
railed roof, open stern gallery, searchlight, rigging cables; chin casemate with gun, recoil sleeve and brake; flak
turret (pedestal, shield, twin barrels, two ammunition drums); 6 klaxon lamps. LOD 1: rivets, crest detail, name
board, railings painted; nacelles simpler; props as disc cards; about 5,000. LOD 2: hull, fins, gondola, nacelles as
cylinders. Bones: `body`, `prop_{1..4}`, `rudder`, `elevator`, `gun` (elev), `barrel` (recoil), `flash`, `flak`
(aim, scaled to zero without the research: the snapshot gives `fl & 1<<18`), `flak_guns` (elev), `flak_flash`,
`klaxons` (lit by the fuse state).

**5. Materials.** Hull iron-grey riveted plate (paint-weathered, streaked with soot from the exhausts and rust at the
seams); bands, fins and flak shield TC; brass trim, leading edges and fittings; gondola iron with a TC stripe and
brass window frames. TC share from above about 33 %.

**6. Animations.** `fly` (slow and heavy: a long bob of 0.05 over 4 s; banks into turns), `attack` 2.2 s: phase 0
the bow gun fires (barrel back 0.15, flash and a smoke ring, the whole ship pitches up 1.5 degrees and recovers over
1.2 s), held; `attack_flak` 0.45 s on the flak turret only (twin flashes alternating); `self_destruct` (4 s: klaxons
blinking twice a second, fires breaking out at the nacelles and vents, smoke; then the fx's blast), `death` (the hull
breaks its back amidships and both halves fall in flames, the gondola tearing free; the wreck is a broken skeleton of
girders on the ground, burning).

**7. Lights.** Bridge windows and portholes (lit), searchlight under the bridge (lit, sweeping cone at night),
running lamps (red port, green starboard, lit), klaxons (red, only during Self-Destruct), exhausts (fire, faint
blue), muzzle flashes.

**8. Risks.** At 2.86 x 0.96 it is the biggest thing in the air: keep LOD 1 at 5,000 by cutting the nacelles hard,
not the hull's silhouette. Make sure the bow gun reads as fixed (a casemate, no ring) so its hull-turning behaviour
looks right.

---

## Skywatch Aerostat (`balloon`)

**1. Role.** Detector (detects cloaked units and mines within 10) and dropper of up to 5 Clockwork Mites; no
weapon. Read: a round team-gored balloon with a glowing lens on its crown and a small basket underneath.

**2. Silhouette.** `radius` 0.60. Envelope a slightly pear-shaped sphere 1.00 across and 1.05 tall; the basket 0.30
x 0.30 x 0.18 hung 0.32 under the envelope's load ring; total height 1.55. Big forms: the gored envelope; the brass
crown with the aether lens; the load ring and its ropes; the wicker basket with the observer and his telescope; the
pusher propeller and rudder behind the basket; the mite rack under the basket. The only round aircraft, and the
tallest for its width.

**3. How it works.** The envelope is filled with aether vapour, which lifts and glows faintly (seen at night through
the fabric, strongest under the crown). The crown valve vents it to descend; the lens on top of the valve is the
aether lantern that shows the hidden (fantasy, but placed where the gas is). The observer in the basket keeps a
brass telescope with an aether-ground objective on the ground below. A small engine on the basket's back drives the
pusher propeller; a canvas rudder on a boom steers (a free balloon could not go where it is sent). The **mite rack**
is a ring of five claws under the basket floor, each holding a mite curled up; when a mite is assembled (25 coal, 8
s) the observer winds it on a little bench at the rail and clips it into an empty claw; to drop, the claws open.

**4. Parts by LOD.** LOD 0: envelope of 12 gores with seams, load ring, crown, lens, 12 ropes, basket (woven: detail
texture, rim and floor rails), observer, telescope on a pivot, engine, propeller, rudder boom, rack with five claws and
the mites in them (the Mite's LOD 1 model), ballast sacks on the rim, a lamp on the rail. LOD 1: 8 ropes, lens and
crown simpler, mites the Mite's LOD 2; about 2,500. LOD 2: envelope, basket. Bones: `body` (bob and a slow sway of
the basket against the envelope), `basket` (swings on its ropes, lags behind turns), `prop`, `rudder`, `scope` (a
slow sweep), `observer`, `claw_{1..5}` (open), `mite_{1..5}` (scaled to zero when empty or dropped).

**5. Materials.** Envelope gores alternating TC and cream canvas (2D); brass crown and load ring; the lens pale
cyan glass; ropes hemp; basket wicker with leather rims; propeller wood. TC share from above about 50 % (the camera
sees mostly the envelope).

**6. Animations.** `fly` (bob, the basket swaying behind), `assemble` (8 s, while a mite is being made if the
snapshot says so: the observer bent over the bench), `drop` (0.4 s: the claws holding mites open, the mites fall; the
engine spawns the Mites, which play their own `drop` clip), `death` (the envelope rips and deflates over 0.8 s, the
basket falls, the aether flares out in a cyan burst, fx).

**7. Lights.** Lens (fire class, cyan, always), the envelope's glow (fire class, very faint, only visible at dusk
and night), the basket lamp (lit), the propeller engine's exhaust (fire, faint).

**8. Risks.** A glowing envelope must stay faint or every Aerostat becomes a moon. The mite count per claw needs the
snapshot's mite count (the 2D had it: `m0`..`m5`).

# D. The boss

## Landship (`landship`)

**1. Role.** The Concord's boss, one at a time: 3,400 hp, armour 10, speed 1.15, turn 0.55, drives forward or in
reverse; a bow cannon aimed by turning the hull (`dmg` 85, double vs buildings, pierces all armour, range 4.5, `cd`
3.2); a flamethrower on each flank (`cd` 0.3, arc 1.1 rad each side); two anti-air turrets aft (`cd` 0.6); Boiler
Overdrive (E: 10 s aura). Read: a warship's hull on four great track units, two banded funnels smoking, a
gunhouse on the foredeck. See `concord_landship.svg`.

**2. Silhouette.** `radius` 1.45. 3.20 long x 1.86 wide over the fenders. Heights: track units 0.62, deck 1.02,
gunhouse roof 1.48, bridge roof 1.72, funnel mouths 2.35, mast truck 2.70 (slim). Big forms: four track units, two a
side (fore and aft, a gap amidships under the boiler room); the flared hull with tumblehome above the fenders (2D:
so the plating and strake face the camera); the ram plough at the bow; on deck from bow to stern: the gunhouse, the
bridge with its mast, the boiler casing with two funnels, the aft deckhouse with the two anti-air turrets either
side; sponsons on the flanks amidships. Weapon mounts follow `data.json` (tiles, x forward, y to starboard): the
flamethrower heads at (0.10, plus and minus 0.95), on sponsons just proud of the hull side; the anti-air turrets at
(-0.80, plus and minus 0.45) on the aft deck. Twice the Ironclad's length, with funnels and a mast: nothing else on
the ground is shaped like a ship.

**3. How it works.** Four marine boilers under the casing (their furnace ports glowing through grates along the
casing's sides, stokers' skylight on top) feed two engines in the aft engine room (skylight on the aft deckhouse).
The engines drive all four track units through shafts and a central gearbox: each unit has a drive sprocket at its
outer end, an idler at its inner end, five spoked road wheels and two return rollers. The **fore pair of track
units pivots** on king-pins (a few degrees, as the crawler-transporters steer their trucks): with skid steering on
top, that is how a hull this long turns at all, and it gives the slow turn a visible cause. The **bow gun** is a
fixed piece in an armoured gunhouse (no traverse ring: the sim aims it by turning the ship; elevation only, on an
arc); it recoils into a hydraulic sleeve; shells come up a hoist from the magazine below. The **flamethrowers** are
fed from naphtha tanks under the sponsons by pumps off the main engine: domed mounts with a fuel-fed gun and a copper
nozzle, a blue pilot flame (2D). The **anti-air turrets** are brass domes with twin autocannons, each turning on its
own ring. **Overdrive**: the safety valves are screwed down and the boilers forced: ports white-hot, steam roaring
from the valves and the funnel tops. Crew show it is manned: an officer on the bridge wing, a lookout in the crow's
nest; hatches and ladders up the hull side. Naval habits come with it: hawse anchors on the bow (used to winch it out
of a ditch), two ship's boats under canvas on davits (2D; the crew's way out at a river), an ensign aft.

**4. Parts by LOD.** LOD 0: four track units (link belts, sprockets, idlers, 20 road wheels, 8 return rollers), the
fore pair on visible king-pin bearings; fenders with tread plate and TC stripe; skirt armour plates in TC; ram plough
with teeth and hazard stripes; hull plating with sheer strake, brass beading, portholes, seams and rivet rows; deck
planking with iron margins, railings; gunhouse (armoured box with sloped face, TC roundel on the roof, rangefinder
ears, commander's cupola, brass mantlet, gun with sleeve and slotted brake); bridge (windows, wings, running lamps,
searchlight, rangefinder, officer); mast (crow's nest with lookout, yard, wireless aerial, pennant); boiler casing
(ports and grates, skylight, cowl ventilators, safety valves); two funnels with ladders, TC bands, steam pipe and
whistle; aft deckhouse with skylight; two anti-air turrets; two sponsons with flamethrower heads; lifeboats on
davits; anchors; stowage (tool chest, oil drums, spare links, cable reel); ensign. LOD 1: rivets, beading, railings,
planks, ladders, stowage painted; road wheels discs; tracks as belts; figures removed except the officer's
silhouette; about 5,000 (ask for the boss allowance below). LOD 2: hull, four track blocks, gunhouse, bridge,
funnels. Bones: `hull` (rock on the shot, sway on its suspension), `bogie_fl/fr` (yaw: steering, from the turn rate),
track drive bones per unit (dist; sides separate), `gun` (elev), `barrel` (recoil), `flame_p/s` (aim within their
arcs), `aa_p/s` (aim) with `aa_guns_p/s` (elev), `flash_*`, `searchlight` (sweep), `pennant`, `ensign` (sway).

**5. Materials.** Hull riveted plate in dark iron with a TC sheer strake under the deck edge; skirts TC; deck timber
planks (pale, scrubbed) with iron margins; gunhouse and bridge riveted plate with TC roofs; funnels dark steel with
TC bands and soot-black tops under brass rims; brass mantlet, turrets, cowls, fittings; plough iron with TC hazard
stripes; mud to the fenders, soot down the funnels and casing. TC share from above about 30 % (strake, skirts' top
edges, roofs, funnel bands, roundel).

**6. Animations.** `idle` (engines idling: funnel smoke, a shudder, the searchlight sweeping at night, the lookout
turning), `move` (tracks from distance, sprocket radius 0.24; the fore bogies steering into turns; the hull swaying
slowly on its suspension; heavier smoke), `attack` 3.2 s: phase 0 the bow gun fires: the barrel slams back 0.25, the
gunhouse jolts, the whole hull rocks back on its aft track ends (bow up 2 degrees) and down, a flash, a smoke ring and
a blast of dust off the ground ahead (fx); 0.2-1.0 runs out and settles; held. The mounts fire independently on top
of any clip: `flame_p/s` 0.3 s loops (the pilot always burning), `aa_p/s` 0.6 s (two barrels alternating);
`overdrive` 10 s (valves blowing, white-hot ports, steam from the funnel tops and flanks, the hull trembling);
`death` (the boilers burst amidships: a white flash, the gunhouse blown off and crashing down askew on a fender, the
funnels toppling, the hull breaking its back at the boiler room and burning; this wreck stays longest of all).

**7. Lights.** Furnace ports and grates (fire, brighter under Overdrive), portholes and bridge windows (lit), port
red and starboard green running lights on the bridge wings, the searchlight on the bridge roof (lit, sweeping the
ground ahead at night), the stern lamp, pilot flames (fire, blue), muzzle flashes; funnel smoke (two plumes), steam
at the safety valves and whistles.

**8. Risks.** The biggest model in the faction and on the screen when it appears: a boss allowance of about 24,000 /
8,000 / 2,500 triangles is worth asking for (one on the map at a time). The front bogies' steering needs the turn
rate; the mounts need their own aim per instance (four aimed bones plus the hull): check the rig supports five aims
or bake the mounts' rest poses and drive only the two flamethrowers live. The ship's boats are kept because the 2D
art had them, but they are the weakest answer on the model to "what does this do?": if the owner prefers, two
stowed bridging ramps on the same davits do the same work for the silhouette.

# E. Buildings

What every Concord building shares (the 2D art's rules, carried into 3D):
* **Look.** Soot-dark red brick with cream stone dressings (plinth, string courses, cornice, quoins, sills,
  keystones), roofs of slate **in the owner's colour** (the team colour mixed about 40 % toward slate grey, as the
  demo foundry does), riveted iron and brass, copper boilers, banded stacks, gauges and red valve wheels, gas lamps,
  a cobbled yard inside a dressed-stone kerb with a **TC line along its front**. The roofs carry the shape and the
  team colour; the south (front, +z) facade carries the detail; the north back is plain. TC share from above: the
  roofs, about 35-45 % of what the camera sees.
* **Doors.** A unit leaves by a door on the south face, sized for the largest kind it makes (given per sheet); the
  door opens (a bone) for the 1.5 s the unit walks out. Personnel doors 0.80 x 0.45.
* **Working** (`st.active`: producing or researching): the machinery runs, the smoke thickens, the yard comes to
  life. **Idle**: lamps, a little smoke, a flag; nothing churning.
* **Construction** (scaffold, no crane, per-building order; the owner's choice): the plot staked out with string
  lines, footing trenches dug and filled with dressed stone; walls rising course by course inside a timber scaffold
  **[SCAF]** (standards, ledgers, plank decks every 0.5, braces, a ladder up the front, a gin wheel and its hoist
  bucket at the top), openings left dark; stacks on their own clock; iron frames and machinery set piece by piece from
  the ground up; roof timbers (rafters, purlins), then slates laid from the eaves up; glass; trim and fittings; the
  yard laid last; the scaffold struck all at once at completion (a puff of dust). Two figures on site at most (a
  bricklayer on the top deck, a foreman at a brazier). In 3D: a per-instance **build height** (a clip plane through
  the walls, with the fresh-mortar top course drawn on it) plus **stage bones** that scale each sheet's own stages
  in at their clock, and the shared scaffold model sized to the walls' plan. Each sheet lists its stages as
  fractions of `time`.
* **Damage** (four levels at 80 / 60 / 40 / 20 % health, as in the 2D art; damage is on the features, not a texture
  smeared over): 1 slates gone in patches, a few windows broken (dark, shards), soot over openings; 2 a hole through
  a roof with charred rafters across it and smoke from it, cracks from the openings, a banner torn; 3 a stack broken
  part way up (its crown gone), pipes bent and burst, more holes, small fires, the moving machinery stopped or
  jammed; 4 a breach in a wall, rubble heaps at the walls' feet, most windows dark, fire in two or three places. In
  3D each level is a set of **damage bones**: the intact pieces (crowns, glass, banners, slates) scaled out, the
  broken ones (stumps, holes with rafters, rubble heaps) scaled in.
* **Destruction**: the roofs fall in, walls collapse to stubs 0.3-0.6 high round a rubble heap that fills the
  footprint, stacks topple (the direction away from the camera, so they do not cover the fight), fires and smoke for
  a few seconds; the rubble stays as a decal plus low geometry for the engine's wreck time.
* **Night.** Windows lit warm (lamp colour, [WIN]), gas lamps lit ([LAMP-G]), furnaces and fireboxes glowing at every
  hour, aether cyan at every hour. Windows go dark as they break.
* **Budget:** size 1-2: 14,000 / 4,000 / 1,200; size 3-4: 30,000 / 8,000 / 2,500. LOD 1 turns cornices, dentils,
  glazing bars, rivets, slates' edges and clutter into the detail texture and vertex paint; LOD 2 keeps the masses,
  the roof shapes, stacks and the one signature feature of each building.

---

## Town Hall (`hall`)

**1. Role.** The civic heart (size 4, 1,500 hp, armour 8): trains Engineers, receives coal and aether, researches
Pressure Mines, fires the Signal Flare. Read: the biggest Concord building, a cream stone pavilion and clock tower
rising out of red brick wings, a verdigris dome.

**2. Silhouette.** Footprint 3.70 square. Bulk 2.60: the wings (two storeys, eaves 1.70, mansard to 2.25), the
pavilion (a storey higher: eaves 2.05, its mansard to 2.60). The clock tower (0.62 square, slim) rises from the
pavilion's roof to the dial at 2.95 and the dome's finial at 3.45. Big forms: two brick wings either side of a
cream ashlar pavilion; the clock tower and dome; a columned portico on the pavilion's front; a glazed iron barrel
vault over the council chamber across the back; two copper boilers on the wing roofs, piped into the tower; two
banded stacks at the back corners (to 3.3). Told from every other building by the tower and dome on the centre line.

**3. How it works.** Coal the Engineers bring is tipped through **coal-hole covers** (round iron lids in the
cobbles) along the yard's east and west edges into cellar bunkers; a bucket elevator in a timber casing up the back
of each wing, worked by the yard engine, lifts it to the two boilers on the wing roofs. Aether is emptied at a brass
**receiving manifold** under a small glazed canopy on the west side into a strongroom tank (a glowing sight glass).
The boilers' steam heats the settlement (mains along the front on brackets) and drives the clock's winding gear in
the tower (the great dial shows its gear train through glazed segments) and the shift whistle. The yard engine is a
horizontal mill engine with a brass flywheel in a railed pit at the east end of the front (2D). Engineers leave by
the portico's double door (0.90 tall x 0.60 wide, panelled, TC). The Signal Flare is fired from a brass flare mortar
on the tower's gallery (a puff and a rising flare, fx).

**4. Parts by LOD.** LOD 0: wings with 2 storeys of sash windows ([WIN]), dormers on the south slopes, dressings;
pavilion with rusticated ground floor, tall arched windows between engaged columns, banners; portico (steps, four
columns, entablature, pediment with the TC gear); clock tower (brick with quoins, four dials with gear-train
glazing, gallery and flare mortar, louvres) and the verdigris dome on copper ribs with finial; glazed vault with iron
ribs and ridge; boilers with bands, domes, gauges, valve wheels, steam mains; stacks [STACK-R]; yard engine and
flywheel pit; coal-holes, manifold canopy, gas lamps, coal heap, barrels; elevator casings. LOD 1: glazing bars,
dentils, rivets, lamps' cages painted; dormers kept; columns 8-sided; about 8,000. LOD 2: wings, pavilion, tower and
dome, vault, stacks. Bones: `door` (opens), `hands` (clock: real time or game time), `flywheel`, `crank`, `rod`
(the engine), `elevator` (bucket chain: UV scroll), `flag`, `mortar` (flare: recoil), damage and stage bones.

**5. Materials.** Brick (soot-dark at the top, damp at the foot), cream ashlar, slate TC on the mansards (the
pavilion's darker), verdigris dome with copper ribs, brass dial rings, copper boilers, cast-iron vault ribs, glass.
TC share from above about 40 %.

**6. Animations.** `idle` (flywheel slow, clock, flag, smoke from one stack), `working` (training or researching:
flywheel at speed, elevator running, both stacks smoking, a steam puff from the whistle when an Engineer is done),
`flare` (the mortar's puff), `door` (opens for an Engineer). **Construction** (76 s): plot and footings 0-0.1;
wing and pavilion walls 0.1-0.5; the tower rises out of the pavilion 0.45-0.7; vault ribs 0.5-0.6, glazing
0.6-0.7; roof timbers and slates 0.55-0.8; boilers hoisted onto the wing roofs 0.75-0.85; dome ribs then skin and the
finial 0.85-0.95; trim, lamps, yard 0.95-1. **Damage**: the clock stops at level 2 (hands hanging at 3), the dome
holed at 3, a boiler ruptured and venting at 3, the tower's top broken at 4. **Destruction**: the tower falls back
across the vault.

**7. Lights.** Wing and pavilion windows (lit), the dials lit from behind (lit), the council chamber's lamps glowing
through the vault (lit), gas lamps at the portico, boiler fireboxes (fire), smoke from two stacks, steam from the
boilers' valves and the whistle.

**8. Risks.** The tower at 3.45 is the tallest Concord masonry: keep it slim (0.62) so units behind it stay seen.
The drop-off points must be on the sides where workers actually arrive (the sim drops off at the nearest edge):
coal-holes on all four yard edges if the camera shows workers stopping at the back.

---

## Tenement (`tenement`)

**1. Role.** Housing (8 supply); its fire wardens and spare hands give buildings within 4 tiles +1 armour and 20 %
faster work. Read: a narrow tall brick block with a TC mansard, an iron fire escape and washing in the yard.

**2. Silhouette.** Footprint 1.70 square (the block 1.30 wide x 1.0 deep at the back of the plot, the yard in
front). Bulk 1.30: ground storey 0.50, upper storey 0.45 to the eaves at 0.95, a mansard to the flat lead top at 1.30
with two dormers (three storeys of windows). Above it: chimney stacks with pots along the back to 1.55, a timber
water tank on an iron trestle at the back corner (top 1.60, the trestle see-through). Big forms: the brick block,
the mansard, the fire escape zig-zagging down the front, the tank. The smallest Concord building with windows on
three levels: a slice of a city street.

**3. How it works.** Workers live here: lit windows, smoking chimney pots, washing on a line from the fire escape to
a pole. The fire wardens' kit is what the aura means: the rooftop **water tank** feeds a **hose reel** by the door
(a standpipe from the tank down the side wall); a **fire bell** on a post in the yard. The fire escape is two iron
landings and a stair, bolted to the front. The door (0.55 x 0.32: no unit leaves) under a stone hood.

**4. Parts by LOD.** LOD 0: walls with stone sills and a string course, six sash windows, two dormers, door and hood,
mansard with slates and flashing, chimneys with pots, tank (staves and hoops) and trestle, fire escape (landings,
railings, stair), standpipe, hose reel, bell post, washing line with 5 garments, a gas lamp, a handcart, a cat on the
wall (one triangle budget item that makes it a home). LOD 1: railings and garments simplified, glazing painted;
about 4,000. LOD 2: block, mansard, tank, fire escape as a slab. Bones: `washing` (flap), `bell` (swing, rare),
damage and stage bones.

**5. Materials.** Sooty brick, cream sills, TC slate mansard, lead top, iron fire escape (black, rust at the
bolts), timber tank (dark, wet streaks under it), cloth washing (white, grey, one TC shirt). TC share about 40 %.

**6. Animations.** `idle` (washing flapping, smoke from pots, a window lit or unlit at random at night), no working
state. **Construction** (24 s): footings 0-0.1, walls 0.1-0.55, chimneys 0.45-0.65, roof 0.55-0.8, the fire escape
bolted on 0.8-0.9, the tank hoisted last 0.9-1. **Damage**: washing torn down at 2, the tank holed and pouring at 3
(a water stream, fx), the fire escape hanging off one bolt at 4. **Destruction**: the block folds forward into the
yard.

**7. Lights.** Windows (lit, a few dark at random), the lamp by the door, smoke from the pots.

**8. Risks.** Its storeys are the most compressed in the faction (0.45-0.50): keep windows small and the door short
and the eye reads three floors; never add a unit-sized door.

---

## Aether Pump (`pump`)

**1. Role.** Built on an aether vent (size 3); Engineers draw aether from it. Read: a nodding beam on an A-frame
over a glowing well-head, a big glass globe of cyan light.

**2. Silhouette.** Footprint 2.70 square. Bulk 1.95: the engine house (brick, 0.9 x 0.9, eaves 0.9, its stack to
2.2) at the back-left; the A-frame (iron lattice legs, see-through) with its bearing at 1.45 and the beam rocking
between 1.1 and 1.9; the receiver globe (0.6 across on a brass stand, top 1.4) at the back-right; the brass well-head
over the vent at the front-centre (0.6 across, 0.6 tall). Told from everything by the nodding beam.

**3. How it works.** A pumpjack, the oil field's beam pump: the steam engine in the engine house turns a crank and
flywheel just outside its front wall; two **pitman arms** from the crank pull down the rear end of the walking
beam, which rocks on its bearing on the A-frame; its front end carries an iron **horse-head**, and a wire bridle from
the horse-head works the **pump rod** up and down into the well-head capped over the vent. The drawn aether rises
through a pipe to the receiver globe, where it glows, and down a second pipe to a **draw-off manifold** with three
brass cocks at the front: the Engineers fill their canisters there (they stand at the front edge). A sight glass,
gauges and a valve wheel on the well-head. Filled canisters wait on a handcart. When the vent runs dry (variant
"d"): the beam stops at rest, the globe and sight glass are dark, the canisters empty.

**4. Parts by LOD.** LOD 0: the vent's stone ring (part of the ground, kept while building), well-head with rivets
and a TC band, sight glass, gauges, valve wheel; A-frame with four lattice legs and cross-bracing; beam (riveted
box girder) with the horse-head, bridle, rod; crank, flywheel, pitman arms, crank pit; engine house with a door, two
windows, slate roof TC, stack; globe on its stand, pipes with flanges; manifold with cocks; handcart with canisters;
lamp; coal heap for the engine. LOD 1: lattice as textured cards with alpha (or 4 solid legs with painted lattice),
rivets painted; about 8,000. LOD 2: house, A-frame, beam, globe, well-head. Bones: `beam` (rock), `pitman`,
`crank`, `flywheel`, `rod`, damage and stage bones; `dry` (scales the glows out).

**5. Materials.** Iron frame (dark, rust at the joints), brass well-head with TC band, glass globe filled with cyan
light, brick and TC slate on the house. TC share from above about 30 % (house roof, well-head band, the beam
painted TC along its top flange: add it, the beam is what the eye follows).

**6. Animations.** `working` (a stroke every 2.4 s, crank and flywheel steady, the rod plunging, the globe pulsing
on each stroke, a shimmer over the vent), `dry` (still). **Construction** (28 s): footings and engine house walls
0-0.4, the A-frame's legs 0.3-0.6, the beam lifted onto them 0.6-0.75, the globe and pipes 0.75-0.9, the well-head
capped and the rod hung 0.9-1; the vent glows throughout. **Damage**: the globe cracked and leaking light at 2, the
beam seized (stops) at 3, the horse-head fallen at 4. **Destruction**: the A-frame buckles and the beam falls across
the well-head; the vent shows again.

**7. Lights.** Globe, sight glass and vent (fire class, cyan), the engine house's firebox door and windows (fire /
lit), the lamp; smoke from the house's stack.

**8. Risks.** The beam's stroke must clear the A-frame and the well-head at both ends of its swing: lay out the
linkage from a real pumpjack (crank radius 0.18, pitman 0.9, beam 1.6, horse-head arc radius 0.45).

---

## Barracks (`barracks`)

**1. Role.** Trains the infantry (Rifleman, Flame Trooper, Rocketeer, Field Surgeon, Marksman). Read: a fortified
brick depot between two round crenellated towers, a gatehouse with a clock over a portcullis, a sanded drill square.

**2. Silhouette.** Footprint 2.70 square. The block (2.2 wide x 1.0 deep across the back of the plot, eaves 1.05,
TC mansard to 1.55) between two round towers (0.55 across, crenellated tops at 1.75, the east one carrying a
searchlight); the stone gatehouse in the middle projecting forward (0.8 wide, parapet at 1.85, siren post to 2.1); the
drill square in front fills the front half of the plot. Big forms: towers, gatehouse, mansard block, the open square.
Told from the Academy (smooth cream stone, hipped roof, dome) by its brick, the towers' crenellations and the open
square.

**3. How it works.** Recruits enter from the back and are drilled on the square; trained units march out through the
**portcullis** under the gatehouse (opening 0.95 tall x 0.70 wide: a Flame Trooper's tanks at 0.86 pass; it is
raised by a chain to a windlass inside, so it lifts 0.3 s before a unit comes out and drops after). The drill clock
over the arch times the drill (2D). The square's kit: a rifle rack, ammunition boxes and a powder keg, two straw
butts with painted rings on easels at the back of the range, two practice dummies on posts (2D). The armoury door
with crossed rifles on the west wing. The 2D's field gun on the square is **dropped**: the Concord has no field gun
in its roster, and a gun on the square would be read as one; sandbags stay at the corner.

**4. Parts by LOD.** LOD 0: block with two rows of windows, dressings, mansard with dormers, chimneys; towers with
arrow slits, crenellations, corbelled bartizan caps; gatehouse (rusticated arch, portcullis grid, clock with
dial, parapet with merlons, banners TC, siren on a post); square (sand surface, rifle rack with 6 rifles, boxes,
keg, butts, dummies), armoury door, sandbags, lamps. LOD 1: merlons kept (they are the read), rifles in the rack one
card, glazing painted; about 8,000. LOD 2: block, towers, gatehouse, square slab. Bones: `portcullis` (lift),
`hands`, `searchlight` (sweep at night), `dummy_1/2` (rock), `colours` (flag), damage and stage bones.

**5. Materials.** Brick, cream stone gatehouse, TC slate mansard and tower caps, iron portcullis (black), sand
(pale), straw, timber rack, TC banners. TC share about 40 %.

**6. Animations.** `idle` (flag, clock, searchlight sweeping at night only), `working` (training: the dummies rock
in turn on their posts as if struck in bayonet drill, the colours flying; the portcullis lifts for each unit; the
siren gives a short wail at night when a unit is done (sound)), **Construction** (46 s): footings 0-0.1, block and
tower walls 0.1-0.5, the gatehouse 0.3-0.6, chimneys 0.5-0.65, roofs 0.6-0.85, portcullis hung 0.85-0.9, the
square's kit and the siren last. **Damage**: dummies knocked flat at 2, the searchlight knocked out at 3, a tower's
crenellations broken at 3, the gatehouse's parapet breached at 4. **Destruction**: towers fall outward, the block
collapses onto the square's back edge.

**7. Lights.** Windows (lit), the gatehouse lamps either side of the arch (lit), the searchlight (lit, sweeping at
night), the clock face (lit).

**8. Risks.** Figures drilling on the square looked silly beside real units in 2D (`bld_concord.js` says so): keep
the square empty of men; let the dummies and the portcullis carry the work.


---

## Royal Academy (`academy`)

**1. Role.** Infantry doctrine (size 3): unlocks Flame Troopers, Rocketeers, Surgeons; researches infantry weapons
and armour, Tonic, Whitworth Sights, Greek Fire, Proximity Fuses, Shaped Charges. Read: a cream stone hall with a
columned portico and a green observatory dome on its roof.

**2. Silhouette.** Footprint 2.70 square. A cream ashlar block 2.3 wide x 1.5 deep (ground storey 0.85, upper 0.65,
eaves 1.50) under a hipped TC slate roof to 1.95; the observatory drum and verdigris dome (0.70 across) on the roof's
centre, rising to 2.35 (slim). On the west roof slope a brass orrery on a plinth; on the east a glazed lantern. A
low **laboratory wing** at the back-east with a tall thin fume flue (to 2.4). Hedges and urns along the front. Told
from the Barracks (brick, towers, open square) and the Town Hall (two materials, a tower) by being all pale stone,
symmetrical, with one round dome.

**3. How it works.** The academy teaches gunnery and surveying: the observatory's brass refractor (on a mount turning
in the drum, its shutter slit open to the south) and the orrery are its instruments; the laboratory wing is where
the researches happen: a fume flue with a cowl breathes coloured smoke while it works (orange for Greek Fire, white
otherwise). A **proving stand** in the east yard (a short rail on trestles behind a sandbag traverse) fires a test
rocket up the rail every 20 s while a rocket research runs (Proximity Fuses, Shaped Charges). The portico's door
(0.85 x 0.5) is for people; it makes no units.

**4. Parts by LOD.** LOD 0: two storeys of tall sash windows with architraves, portico (steps, four columns,
entablature, pediment with the TC arms), door, hipped roof with dormers and chimneys, drum with pilasters, dome with
ribs and shutter leaves, refractor, orrery (sun and five planets on arms), lantern, laboratory wing with flue,
proving stand, hedges, urns, lamps. LOD 1: architraves and dentils painted, orrery as three planets, glazing painted;
about 8,000. LOD 2: block, roof, drum and dome, flue. Bones: `refractor` (slow sweep), `orrery` (planets turn),
`shutter`, `rocket` (proving stand), damage and stage bones.

**5. Materials.** Cream ashlar (clean, a little soot under the cornice), TC slate, verdigris dome with copper ribs,
brass instruments, clipped dark-green hedges, gravel. TC share about 35 %; the pale stone is its read.

**6. Animations.** `idle` (lamps, a slow refractor), `working` (research: the orrery turning, the refractor sweeping,
the flue smoking, the test rocket when it applies), **Construction** (38 s): footings 0-0.1, walls 0.1-0.5, chimneys
0.45-0.6, roof 0.5-0.75, drum and dome 0.75-0.9, the instruments and lantern 0.9-1. **Damage**: the refractor jammed
at 2 and gone at 4, the orrery stopped at 2, the dome holed at 3, portico columns broken at 4.

**7. Lights.** Tall windows (lit, both storeys), the observatory's slit (lit, warm inside), lamps along the front, the
proving stand's rocket (fx).

**8. Risks.** An observatory on an infantry academy needs its story told by the laboratory and the proving stand:
without them the building reads as a university, not a doctrine building.

---

## Steam Foundry (`foundry`)

**1. Role.** Builds the war machines (size 4): Clockwork Spiders and Steam Walkers; refits into the Heavy Foundry.
Read: a brick casting hall with a glowing arched furnace door, an iron-ribbed vault bay beside it, tall stacks and a
riveted cupola furnace behind.

**2. Silhouette.** Keep the approved demo model (`view3d_demo/models/foundry.js`, the stills in
`ba-review/3d-demo/`): it is the 3D reference for this building and has the owner's approval; the 2D's sawtooth
roof is not carried over. Footprint 3.70 square: the casting hall on the west (1.9 wide x 2.05 deep, eaves 1.55,
ridge 2.30, TC slate with a glazed lantern along the ridge), its gable to the front round the great arched furnace
door; the assembly bay on the east (1.45 wide, an iron-ribbed barrel vault TC-plated with a glazed crown); two brick
stacks (square and round, to 3.6) and the cupola furnace behind; the engine yard in front. **Change from the demo**:
raise the bay's vault from a crown of 1.70 to **2.30** (its door 1.30 wide x 1.95 tall) so a Steam Walker at
DESIGN.md's height (1.80 to its stack) walks out of it.

**3. How it works.** (Demo, kept.) Pig iron and coke go up the **cupola furnace's** charging gallery (a riveted
drum on a brick hearth with a spark arrester); iron is tapped from its spout into ladles and carried into the hall,
where it is cast (the glow through the furnace door, a crucible and ladle inside it). Parts go through to the bay,
where the machine is assembled on a **cradle** under a hoist chain and walks or scuttles out along the rails through
the roller shutter. The yard's vertical boiler drives a horizontal mill engine whose flywheel and flyball governor
turn at the front (it powers the hall's line shafting, blower and hoist). Banners TC either side of the furnace door;
gauges and a valve wheel on a board.

**4. Parts by LOD.** As the demo (its triangle count must come down to 30,000 / 8,000 / 2,500: the demo is a
showpiece far over budget). LOD 1: grime decals become vertex paint, window glazing and the roof's skylight bars
painted, the gutters and downpipes dropped, the cupola's rivet rows painted, the stock piles merged; the furnace door,
the walker-on-the-cradle, the flywheel, the stacks and the cupola kept. LOD 2: hall, bay, two stacks, cupola. Bones
(demo): `flywheel`, `crank`, `rod`, `crosshead`, `governor`, `vents` (two turbine ventilators on the vault), `flag`,
`shutter` (rolls up for a unit), `cradle_hook` (the hoist), plus a **work-piece** bone set: the cradle shows the kind
in production if the client knows it (a Walker or a Spider frame half built; otherwise the Walker frame of the demo).

**5. Materials.** Brick with rubbed-brick arches, stone dressings, TC slate (banded courses of TC and grey, as the
demo), TC vault plates, iron, brass, copper, soot round every opening. TC share about 40 %.

**6. Animations.** `idle` (furnace breathing low, one stack smoking, flywheel slow), `working` (furnace bright,
sparks from the cupola, a pour into the ladle every 10 s, welding arcs on the work-piece in bursts, flywheel at
speed, both stacks smoking, vents spinning), `shutter` (rolls up 0.6 s before a unit walks out). **Construction**
(48 s): footings 0-0.1, hall walls 0.1-0.45 while the cupola goes up as an iron drum on its hearth 0.2-0.5; the
charging gallery hung 0.5-0.6; stacks 0.3-0.65; the hall's roof 0.5-0.75; the bay's vault ribs 0.6-0.8 then plates
and glazing 0.8-0.9; the yard engine and fittings 0.9-1. **Damage**: windows and skylights broken at 1, a vault
plate torn away at 2, a stack broken at 3, the furnace door's glow gone and the flywheel stopped at 4.

**7. Lights.** Furnace door and the tap (fire, at every hour), windows and lantern (lit), gas lamps; smoke from the
stacks and cupola, sparks from the cupola, steam from the engine.

**8. Risks.** Cutting the demo to budget without losing what he liked: the furnace door, the walker on its cradle, the
banded TC roof and the stacks. Do that first and measure.

---

## Heavy Foundry (`heavyfoundry`): the refit

**1. Role.** The Steam Foundry refitted (45 s, Engineering Works needed): builds Ironclads and Siege Mortars too, 20 %
faster. Read: the same foundry with an **armoured bay** in TC with hazard-striped doors under a lattice gantry crane
carrying a hull plate, and a fourth, taller stack (2D).

**2. Silhouette.** As the Steam Foundry, with the east bay replaced: a box bay of riveted armour plate (1.65 wide,
walls 1.95, a flat roof at 2.20 with a raised clerestory) under a **gantry crane** (four lattice legs at the bay's
corners to 2.55, two box girders, a travelling bridge with a trolley and a hull plate on its hook); a fourth stack (a
riveted iron one, to 3.9). Door: **1.60 wide x 1.95 tall** (an Ironclad is 1.36 wide; a Walker still comes out),
two leaves striped TC and black. Told from the Steam Foundry at once by the gantry's lattice above the bay.

**3. How it works.** Heavy hulls are too big for the hoist chain: the gantry crane runs the length of the bay and out
over the yard, lifting armour plates from the yard's stack and setting them on the hull in the bay. The fourth stack
serves a new rolling-mill furnace for armour plate inside the bay. The refit: the hall keeps working; the vault's
plates, then its ribs, come down (first 40 % of the refit), the new bay's walls and gantry go up in a scaffold (40-90
%), the stack last; the scaffold comes down; a burst of steam and sparks at the end (2D's `refitDone`).

**4. Parts by LOD.** The new parts (the rest is the foundry's): bay walls with plate seams and rivets, striped doors
on top-hung rollers, clerestory, gantry legs (lattice: alpha cards at LOD 1), girders, travelling bridge, trolley,
hook and hull plate, yard plate stack, the iron stack. Bones: `bridge` (travels), `trolley`, `hook` (raises and lowers
the plate), `doors` (slide apart), refit stage bones.

**5. Materials.** Bay plates TC (heavy, scuffed bare at the doors), hazard stripes TC and black on the doors, gantry
iron with a TC girder face, the plate on the hook bare steel. TC share about 45 %.

**6. Animations.** `working` (the foundry's, plus the crane: the bridge runs out over the yard, the plate is lifted
and carried in, 12 s a cycle), `doors` (slide apart 0.8 s before a heavy unit rolls out), `refit` (45 s, as above).
**Damage** as the foundry, plus the crane jammed with its plate hanging askew at 3.

**7. Lights.** As the foundry, plus a red warning lamp on the trolley (lit) and the rolling mill's glow through the
clerestory (fire).

**8. Risks.** The gantry must not hide the bay's door from the camera: keep its girders high (2.4-2.55) and its legs
at the bay's back corners and the yard's front corners.

---

## Engineering Works (`works`)

**1. Role.** Machine doctrine (size 3): unlocks Ironclads and Siege Mortars and the Landship Slipway; researches
machine weapons and armour, Governor Valves, Shrapnel Shells. Read: a brick workshop with a big brass gear train on
its front and a Tesla coil arcing beside it.

**2. Silhouette.** Footprint 2.70 square. The workshop (2.0 wide x 1.6 deep, eaves 1.15, TC slate roof to 1.80 with a
glazed ridge lantern) on the west and middle; on its front the gear train (three meshing brass wheels, the biggest
0.75 across) beside a roller door; the **dynamo house** (0.7 square, riveted iron roof) at the front-right carrying
the Tesla coil on a mast (a copper-wound column 0.16 across, its brass toroid at 2.45: slim); racks of glass jars on
the roof. A spider prototype hanging from a hoist frame in the yard. Told from the Academy and Barracks by the gears
and the coil.

**3. How it works.** A steam engine in a lean-to at the back drives the shop's **line shafting**; the gear train on
the front wall carries the drive up into the shop (seen through the open roller door: belts down from the shafting
to lathes and a steam hammer). The same engine belts a **dynamo** in the dynamo house, which charges the racks of
**Leyden jars** on the roof (the glass jars: real capacitors) that feed the experimental coil; it arcs while the
works researches. The spider prototype swings on its hoist chain: the Governor Valves are fitted to it.

**4. Parts by LOD.** LOD 0: walls with tall windows, roller door (half up), the shop's interior just inside the door
(two lathes, belts, a hammer), gear train with spokes and a bearing bracket, ridge lantern, jar racks (12 jars),
lean-to with engine and stack, dynamo house with hazard stripes, coil mast, windings, toroid, hoist frame with the
prototype (the Spider's LOD 1 model without legs' motion), crates, lamps. LOD 1: interior reduced to a dark opening
with one belt, jars as one strip, windings painted; about 8,000. LOD 2: shop, dynamo house, coil, gear disc. Bones:
`gear_{1..3}` (turn), `belt` (UV scroll), `prototype` (sway), `door`, damage and stage bones.

**5. Materials.** Brick, TC slate, brass gears, copper windings, glass jars, iron dynamo house with TC and black
hazard stripes, the coil's toroid polished brass. TC share about 35 %.

**6. Animations.** `idle` (gears slow, a crackle at the coil's top now and then), `working` (gears at speed, the coil
arcing to the toroid and to a grounding rod, jars glowing faintly, the prototype twitching its legs), **Construction**
(38 s): footings 0-0.1, shop walls 0.1-0.5, dynamo house 0.3-0.55, roof 0.5-0.75, the coil wound up its mast
0.7-0.9 with the toroid last, the gear train and jar racks 0.85-1. **Damage**: jars shattered at 2, the coil spitting
short arcs at 3, the prototype fallen off its hook at 4.

**7. Lights.** Coil arcs (fire class, blue-white, fx flashes), jars (fire, faint), windows and lantern (lit), the
lean-to's firebox, smoke from its stack.

**8. Risks.** The coil is a bloom magnet: keep its arcs thin and brief (the owner wants bloom subtle).


---

## Gatling Tower (`tower`)

**1. Role.** Base defence (size 2, 300 hp): a crank-driven gatling, `dmg` 6, range 7, `cd` 0.45, hits air and ground,
turns at 4.0 rad/s. Converts into a Cannon Tower. Read: a low round brick bastion with a TC parapet and a big brass
six-barrel gun on top.

**2. Silhouette.** Footprint 1.70 square. A round brick drum 1.35 across on a battered fieldstone plinth (0.15), an
iron band at 0.6, the armoured parapet (TC) to 0.95; on the deck the gun mount: ring 0.6 across, gun shield to 1.20,
the barrels 0.55 long at 1.05, the Broadwell drum on top to 1.32 (the turret may top the 1.30 bulk by that much). Big forms: the drum, the parapet ring, the gun
under its shield. Round and brassy where the Cannon Tower is square and dark.

**3. How it works.** A real Gatling: six barrels round a central shaft, turned by a crank through a gear in the
breech casing; each barrel fires once per turn as its lock passes the bottom; the **Broadwell drum** on top drops
cartridges into the feed by gravity, its columns indexed round by hand. Here the crank is turned by a small steam
motor fed from the **copper boiler** behind the gun (2D), which also drives the traverse through a worm onto the
ring; a gunner sits on a seat behind the shield with the traverse wheel and the firing lever. Spare drums in an
ammunition locker on the deck; the door at the drum's foot (0.80 x 0.45, oak, iron studs) and a ladder inside up to a
deck hatch.

**4. Parts by LOD.** LOD 0: plinth, brick drum with an iron band and rivets, two loopholes, door with lamp,
parapet with rim and inner face, deck planks; ring mount, breech casing, crank and gear, six barrels with two brass
bands, muzzle plate, drum magazine, shield with rivets, the gun's lamp (a small brass searchlight clamped to the
shield, 2D), gunner on his seat, boiler, locker, sandbags at the foot. LOD 1: rivets, planks, studs painted; barrels
as one 6-lobed cylinder with painted grooves; about 4,000. LOD 2: drum, parapet, gun block. Bones: `turret` (aim:
ring, shield, gun, gunner, boiler and locker together), `gun` (elev: up to 70 degrees for aircraft), `barrels` (spin
while firing), `drum` (indexes a column every 2 s of firing), `lamp` (with the gun), `flash`, damage and stage bones.

**5. Materials.** Brick, fieldstone, iron band, TC parapet (paint, chipped by bullet strikes), brass gun and drum,
copper boiler. TC share about 40 % (the parapet ring is what the camera sees).

**6. Animations.** `idle` (the gun drifting, the gunner looking about), `attack` 0.45 s loop: barrels spinning, a
flash at the bottom barrel's muzzle on each shot, a stream of spent cases over the side, the boiler puffing; held
aim between bursts. The lamp: dim and short at idle, bright and long while firing (2D's lesson from night fights).
**Construction** (40 s): plinth 0-0.1, the drum course by course 0.1-0.6, deck joists and planks 0.6-0.7, parapet
0.7-0.85, the gun mounted 0.85-1. **Damage**: parapet holed at 2, the boiler punctured and venting at 3, the shield
torn at 4 (the gun keeps firing until destroyed). **Conversion** to Cannon Tower: see the next sheet.

**7. Lights.** The gun's lamp (lit, beam fx), the door lamp (lit), loopholes (lit, faint), the boiler's firebox
(fire), muzzle flashes.

**8. Risks.** At 0.45 s a shot the flash and cases are constant in a fight: keep the flash small and the cases few.

---

## Cannon Tower (`cannontower`): the conversion

**1. Role.** The Gatling Tower converted (30 s; Academy or Works needed): an armour-piercing cannon, `dmg` 24 with
bonuses vs machines, heavy and buildings, range 9 (the longest of any defence), `cd` 1.8, turns at 2.2, ground only;
500 hp, armour 5. Read: a square dark stone bastion with cut corners and an iron cupola with one long gun.

**2. Silhouette.** Footprint 1.70 square. The 2D draws a different tower (square, dressed stone, corners cut); the
conversion makes sense of it: **a square casing of dressed stone with cut corners is built round the brick drum**
to carry the cannon's weight and recoil, 1.50 across, its top at 0.90 with a low parapet; on the gun deck an
armoured iron **cupola** (0.75 across, a low dome to 1.30) with the long rifled gun (0.95 long, reaching 0.55 past the
cupola). A **shell hoist** climbs the south-east face. Told from the Gatling Tower by square versus round, dark
versus brass, and one long gun.

**3. How it works.** A breech-loading rifled gun in a turning cupola; two **hydraulic recoil cylinders** above the
barrel take the recoil, springs run it out; a muzzle brake. Shells come up the hoist (a cage on rails up the face, a
winch at the top) from the magazine in the drum, the old Gatling's locker now holding them. The pyramid of shot in the
yard is the ready store. The gunners are inside the cupola (a vision slit, a roof hatch).

**4. Parts by LOD.** LOD 0: plinth, stone casing with cut corners, belted in riveted iron with a TC-stripe, gun
loops, the door (kept from the Gatling Tower), deck with flagstones and the cupola's brass race, cupola with rivets and
slit, the gun with recoil cylinders and brake, hoist rails, cage and winch, shot pyramid, lantern by the door.
LOD 1: rivets and flagstones painted; about 4,000. LOD 2: casing, cupola, gun. Bones: `turret` (aim), `gun` (elev,
small), `barrel` (recoil), `cage` (rides the hoist down after each shot and back up), `flash`, damage and stage bones.

**5. Materials.** Dark dressed stone, iron belt with a TC-stripe, a TC band round the cupola's skirt and a TC
roundel on its roof (the cupola's top is what the camera sees), iron cupola, steel gun. TC share about 35 %.

**6. Animations.** `idle`, `attack` 1.8 s: phase 0 the shot (barrel back 0.15, the cupola rocks, a flash and smoke
ring), 0.2-0.6 runs out, 0.4-1.2 the hoist cage goes down and comes up with a shell, held. **Conversion** (30 s): a
scaffold round the drum (0-0.1), the gatling and its shield lifted out by the gin wheel (0.1-0.3), the stone casing
built round the drum course by course (0.25-0.7), the cupola's race and the cupola (0.7-0.9), the gun and hoist
(0.9-1); a burst of steam and sparks as the kind changes. **Damage**: casing chipped and cracked at 1-2, the hoist
broken off at 3, the cupola's roof holed at 4.

**7. Lights.** Lantern by the door (lit), the cupola's slit (lit, faint), muzzle flash.

**8. Risks.** The conversion has no `refitBody` in the 2D art; in 3D it needs construction-style stage bones on the
target kind (ask the rig owner to support refits for towers as for the foundry).

---

## Marksman Lodge (`lodge`)

**1. Role.** The marksmen's shooting club (size 3): unlocks the Marksman at the Barracks; researches Ghillie Suits
and Steel-Core Rounds (and gates Whitworth Sights, Greek Fire, Proximity Fuses, Shaped Charges at the Academy). Read:
a half-timbered hunting lodge with a steep TC roof, a lattice lookout with a green cap, a covered firing gallery and a
lawn with running targets.

**2. Silhouette.** Footprint 2.70 square. The lodge (1.5 x 1.1 at the back-left: brick ground floor 0.85, timber-framed
upper storey to the eaves at 1.40, steep roof ridged along x to 1.95, a chimney); the lookout at the back-right (four
lattice legs to a deck at 1.9, a verdigris cap to 2.35, slim); the firing gallery along the east side (posts and an
iron pent roof in TC to 0.9); the lawn across the front with the target rail. Told from everything by its timber
framing and the lawn.

**3. How it works.** Marksmen practise from the gallery at targets on **clockwork carriages** running along a rail
across the lawn (a spring motor at one end winds a cable, the targets run and return); one of the men at the rail
fires now and then. The lookout's brass stereo **rangefinder** (a long tube with two end windows on a pivot) is
where ranges are called for the lawn. Antlers over the door and a weathercock on the ridge.

**4. Parts by LOD.** LOD 0: brick ground floor, timber framing with plaster infill, leaded windows, door with
antlers, roof with dormer and chimney, weathercock; lookout legs, bracing, deck, rail, cap, rangefinder; gallery
(back wall, posts, pent roof, bunting TC, two marksmen at the rail, a rifle rack); lawn, rail, two targets on
carriages, the spring motor, a lamp. LOD 1: framing painted on flat walls, bunting a strip; about 8,000. LOD 2:
lodge, roof, lookout, gallery roof. Bones: `target_1/2` (run), `cock` (weathercock), `marksman` (a fire pose now and
then), `rangefinder` (sweep), damage and stage bones.

**5. Materials.** Brick, dark oak framing, lime plaster, TC slate roof, verdigris cap, TC pent roof and bunting, green
lawn (a mown stripe texture), white targets with black rings. TC share about 40 %.

**6. Animations.** `idle` (weathercock, smoke), `working` (research: the targets running, a shot every 4 s from the
gallery with a puff of smoke, the rangefinder turning), **Construction** (50 s): footings 0-0.1, ground floor 0.1-0.35,
the lookout's legs 0.2-0.5, timber frame of the upper storey 0.35-0.55 then infill 0.55-0.65, roof 0.6-0.8, the
lookout's deck and cap 0.7-0.85, the gallery posts then its roof 0.8-0.95, the rail and targets last. **Damage**: the
weathercock bent at 2 and gone at 4, the gallery roof down at 3.

**7. Lights.** Windows (lit), the gallery's lamps (lit), the target rail's lamp, muzzle puffs.

**8. Risks.** The only timber-framed Concord building: keep its brick ground floor and TC roof so it stays in the
family.

---

## Aerodrome (`aerodrome`)

**1. Role.** Builds aircraft (size 4): Gyrocopters, Transport Dirigibles, Skywatch Aerostats, and Dreadnought
Zeppelins (with an Airship Dock); researches Sky Rockets. Read: a long barrel-vault hangar with a sunburst fanlight
over great doors, a lattice mooring mast with a dirigible riding at it.

**2. Silhouette.** Footprint 3.70 square. The hangar on the west (2.25 wide x 3.40 deep: the deepest building, so a
Dreadnought fits inside), a riveted barrel vault slated TC with a glazed crown, the crown at 2.55; its brick front
framing the doors and the fanlight. The east strip (1.3 wide): the **mooring mast** (four lattice legs tapering to a
mooring head at 2.40, a red lamp on top, 2.6), its winch at the foot; two hydrogen tanks (horizontal, on saddles) with
gauges; a small brick office with a windsock. The **moored dirigible**: the Transport Dirigible's own model (its LOD 1)
in the owner's colours, nose at the mooring head, lying south along the east strip. The flagged apron with a painted
landing ring in front of the doors. Told from every building by the vault and the moored airship.

**3. How it works.** Aircraft are assembled in the hangar and leave through the **great doors** (1.85 wide x 1.75
tall: the Dreadnought's hull is 0.96 across and its fins span about 1.5; the doors are sliding leaves on a top rail,
TC-striped), then rise from the apron. Gas comes from the hydrogen tanks by hoses. The mooring mast holds a ship by
its nose cone so it can weathervane round the mast; the winch hauls it down. While a Gyrocopter is built one stands on
the apron warming its rotor (2D).

**4. Parts by LOD.** LOD 0: vault with ribs and plate seams, glazed crown, front gable with brick piers, sunburst
fanlight, doors on rails; back wall; mast legs, bracing, ladder, mooring head, winch, cable; tanks with saddles,
gauges, valve wheels; office with windows and door; windsock on a pole; apron flags and ring; lamps; the moored
dirigible (its own model). LOD 1: lattice as alpha cards, fanlight painted, rib rivets painted; about 8,000 plus the
dirigible's LOD 1. LOD 2: vault, front, mast as a tapered prism, dirigible LOD 2. Bones: `doors` (slide), `windsock`,
`mast_lamp` (blink), `winch`, `moored` (the ship's slow swing round the mast), `gyro` (a gyro LOD 1 on the apron,
scaled in while one is being built, rotor spinning), damage and stage bones.

**5. Materials.** TC slate vault, glass crown, brick front with cream dressings, iron lattice, white hydrogen tanks
with red valves, flagstone apron with a painted white ring. TC share about 45 % (the vault is huge from above).

**6. Animations.** `idle` (windsock, the moored ship turning slowly, lamp blinking at night), `working` (doors ajar,
light from inside, the gyro warming on the apron if a gyro is in production, hoses hissing), `doors` (open 1 s before
an aircraft rolls out). **Construction** (54 s): footings 0-0.1, low side walls and the front 0.1-0.4, the vault's ribs
0.35-0.6 then its skin 0.6-0.8 while the mast rises in lifts 0.3-0.8 and its head last, tanks and office 0.8-0.95,
the dirigible arrives and moors at 1 (it floats in). **Damage**: crown glass gone at 1, vault holed at 2, the
dirigible casts off and drifts away at 3 (it is not there at 3 and 4), the mast leaning at 4.

**7. Lights.** Hangar windows and the glow through the doors (lit), mast lamp (red, blinking, lit), apron lamps
(lit), the moored ship's windows.

**8. Risks.** The moored dirigible is a second model inside a building: share the instance pool with real
dirigibles; it must not be pickable as a unit.

---

## Airship Dock (`dock`)

**1. Role.** Gantry and gasworks for the great airships (size 3): required for the Dreadnought; researches the Flak
Turret. Read: a gasholder in a lattice frame, two gantries over a half-built airship hull in its cradle.

**2. Silhouette.** Footprint 2.70 square. The **gasholder** at the back-left (a riveted bell 0.85 across rising out of
a brick water tank, in a lattice guide frame of six columns to 1.95); a **retort house** at the back-right (brick, TC
slate, a short stack to 2.3); between and in front of them two lattice **gantries** (to 1.95) with a walkway truss and
a travelling crane across their heads; in the **cradle** between them an airship hull 2.2 long (the stern half
skinned in silver doped fabric with a TC band, the bow bare ring frames and girders). The gas main along the front
with red valve wheels. Told from the Aerodrome by the gasholder and the open skeleton hull.

**3. How it works.** Hydrogen is made in the retort house by passing steam over red-hot iron (the iron-steam process:
the furnace glows through the retort doors) and stored under the **gasholder bell**, which floats in its water tank
and rises and falls in the guide frame as gas is made and drawn (a real gasworks' clearest moving part). The gas main
runs from the holder to the hull's cells by hoses slung in loops. The hull in the cradle is a Dreadnought's frame:
the dock builds frames and gas cells; the finished frames go to the Aerodrome for the ship (the sim trains the
Dreadnought there). Riggers on the walkway, a welder at the bow frame (2D).

**4. Parts by LOD.** LOD 0: tank, bell with rivet rows, guide frame with girders; retort house with doors, stack;
gantries, walkway truss, crane with a girder on its hook; cradle trestles; the hull (ring frames, stringers, the
skinned stern with its band and a fin); gas main, valve wheels, hoses; stores (canvas rolls, girders, a gas cylinder
cart); figures (welder, two riggers). LOD 1: lattices as alpha cards, figures one, the bow frames simplified to 5
rings; about 8,000. LOD 2: holder, house, gantries as slabs, hull. Bones: `bell` (rises 0-0.5 over a working cycle),
`crane`, `hook`, `welder` (with sparks fx), damage and stage bones.

**5. Materials.** Iron (bell painted dark grey, rust at the rivets), brick, TC slate, silver fabric with a TC band,
aluminium-grey girders, red valve wheels. TC share about 30 %; add a TC band round the gasholder's crown (the
camera sees its top).

**6. Animations.** `idle` (bell slowly sinking), `working` (research: the bell rising, the crane moving a girder,
welding sparks at the bow, the retort glowing), **Construction** (56 s): footings 0-0.1, the tank's rings and the
guide frame 0.1-0.45, the retort house 0.2-0.6, the gantries 0.4-0.7, the cradle and the first frames of the hull
0.7-0.9, the gas main last. **Damage**: the bell holed and gas hissing (fx) at 2, the crane jammed at 3, the hull's
skin burning at 4.

**7. Lights.** Retort doors (fire), office/retort windows (lit), gantry lamps (lit), welding (fx).

**8. Risks.** Two skeletons (guide frame, hull) and two lattices on a size-3 budget: use alpha-card lattices at LOD
1 and keep the hull's frames few and bold.


---

## Observation Tower (`watchtower`)

**1. Role.** Sight 16 over cliffs, detects cloaked units within 12, no weapon (size 2). Read: a tall slim tapering
stone tower with an iron gallery, a glazed room and a green dome, a great brass telescope at the rail.

**2. Silhouette.** Footprint 1.70 square. The shaft of cream ashlar on a fieldstone footing, 0.80 across at the base
tapering to 0.66 at the gallery (2.05), so slim that it may rise past the bulk rule (DESIGN.md: slim towers may);
the gallery ring 1.05 across on corbelled iron brackets; the glazed observation room to 2.45; brass drum and
verdigris dome to 2.75, finial and anemometer to 2.95. Behind it the little dynamo house (0.6 square, lean-to TC slate
to 0.7). Big forms: the shaft, the gallery ring, the dome, the telescope. The tallest thin thing in a Concord base,
told from the Town Hall's tower by standing alone on its own plot and by the gallery ring.

**3. How it works.** A keeper climbs the stair inside (arched windows climb the shaft with it) to the observation
room; on the gallery the **great telescope** on a pedestal and yoke sweeps the country; what he sees goes by
**telegraph**: the dynamo in the little house behind (driven by a small engine, its stack smoking) powers the
telegraph sounder and the room's arc lamp, and the wire runs on a pole to the plot's edge. A copper **speaking tube**
up the east side reaches the door below. Oak door 0.80 x 0.45 under a stone arch at the top of three steps; the
owner's banner over it.

**4. Parts by LOD.** LOD 0: footing, shaft with string course, iron bands, TC paint round the neck, arched windows,
slits, door with lamp and banner, speaking tube with clips; brackets, deck, brass railing; room with brass mullions;
drum, dome on copper ribs with its slit, finial, anemometer; telescope (tube, dew shield, finder, eyepiece, yoke,
pedestal), keeper; dynamo house, dynamo and flywheel, stack, telegraph pole, flagpole. LOD 1: railing as a card,
mullions painted, anemometer dropped, keeper a silhouette; about 4,000. LOD 2: shaft, gallery disc, dome, telescope.
Bones: `scope` (yaw sweep, slow; elev small), `anemometer` (spin), `flywheel`, `flag`, damage and stage bones.

**5. Materials.** Cream ashlar, fieldstone, iron bands, TC paint band round the neck and on the gallery's deck edge,
verdigris dome, brass telescope (glinting), TC slate on the dynamo house. TC share is lower than most (about 25 %):
add a TC canvas awning on the gallery's rail on the side away from the telescope if review finds it weak.

**6. Animations.** `idle` (always: the telescope sweeping 180 degrees over 20 s and back, the lens glinting, the
anemometer turning, the flag), **Construction** (31 s): footing 0-0.1, the shaft course by course 0.1-0.6 in a tall
narrow scaffold, brackets and the gallery deck 0.6-0.7, the room's frame then glass 0.7-0.8, the dome's ribs then its
skin 0.8-0.9, railing and fittings, the telescope last. **Damage** (2D): cracks and soot, panes out (1-2), the railing
going (2), the deck burning and the dome holed (3), a breach in the shaft and the telescope jammed nose-down, then torn
off and lying across the gallery (4); the anemometer stops.

**7. Lights.** The observation room (lit, the arc lamp: whiter than gas light), the climbing windows (lit), the door
lamp, the lens glint (a moving highlight), the dynamo house's stack smoke.

**8. Risks.** At 2.95 it can hide units behind it: keep the shaft slim and the gallery open (railing, not walls).

---

## Landmine (`mine`)

**1. Role.** A buried pressure mine (1x1, 20 hp): 59.5 damage in 1.4 tiles to enemy ground units, ignores armour;
invisible to enemies. Read (for its owner): a brass pressure cap in a patch of turned earth, a tiny blinking lamp.

**2. Silhouette.** A disc of disturbed earth 0.55 across, slightly mounded (0.03); in it a brass ring 0.22 across
flush with the soil and the pressure cap (0.10 across) with three short prongs standing 0.04 proud. Nothing else.

**3. How it works.** A pressure plate on a spring over a percussion fuse; the three prongs take the foot; the arming
lamp is a tiny glass bead lit by a chemical cell so the sappers can find their own mines at night.

**4. Parts by LOD.** LOD 0: earth patch (a decal plus a low mound), ring, cap, prongs, lamp bead; about 300. LOD 1:
the patch and the cap; LOD 2: the patch decal. Bones: `lamp` (blink).

**5. Materials.** Turned dark earth, brass ring (dulled with dirt), a TC-painted cap so the owner reads it as his.

**6. Animations.** `idle` (the lamp blinks once every 2 s). **Construction** (8 s): an Engineer digs (a hole 0-0.4), sets
the mine (0.4-0.7), rakes earth over it (0.7-1). **Destruction**: the fx's blast; a crater decal.

**7. Lights.** The arming bead (lit, red, tiny).

**8. Risks.** The engine draws it only for its owner (cloaked); do not give it a shadow.

---

## Landship Slipway (`slipway`)

**1. Role.** Boss building (size 4, 1,800 hp, announced to every player when finished): "Complete the Landship"
(120 s) turns it into the Landship. Read: a long granite way between two lattice gantries, an erecting shop with a
glowing forge along the back, a landship hull growing in the cradle.

**2. Silhouette.** Footprint 3.70 square. The **way** along z (3.4 long x 2.0 wide, granite kerbs, a planked floor on
keel blocks, sloping 1 degree to the front); the **erecting shop** across the back (brick, 3.4 wide x 0.8 deep, TC
slate roof to 1.6, its forge's glow through big arched openings); two **lattice gantries** along the way's sides (legs
to 2.55, a bridge crane spanning them); at the front-left the donkey engine and a forge. Big forms: the gantries'
lattice frame over the way, the shop, the hull in the cradle. Told from the Heavy Foundry (a bay with a gantry over a
small yard) by the open way and the ship-sized hull.

**3. How it works.** A real slipway's workflow on land: the bridge crane (its trolley running along the girders)
lifts plates and frames from the shop to the hull; the donkey engine (a small vertical boiler and winch) works the
crane's ropes; riveters on the hull. The **Landship under construction** is the Landship's own model with its stage
bones (shared, not a second model): 1 tracks and keel laid, 2 ribs raised, 3 hull plated, 4 superstructure on, 5 the
gunhouse, funnels and mast (2D's variants `1`..`5` from the production queue). When it completes, the slipway is
replaced by the Landship standing where the hull was (the cradle and gantries vanish with a burst of steam and dust
over 1 s: agree the hand-over with the rig owner).

**4. Parts by LOD.** LOD 0: kerbs, planked way, keel blocks, rails of the cradle; gantry legs (lattice), girders,
bridge, trolley, hook and plate; shop with openings, forge glow, roof, stack; donkey engine, forge, lamps, plate stack,
rivet forge brazier, a capstan at the head of the way. LOD 1: lattice as alpha cards, plates in the stack merged;
about 8,000 plus the Landship stage model's LOD 1. LOD 2: way, gantries as two slabs, shop, hull. Bones: `bridge`,
`trolley`, `hook`, `donkey` (flywheel), damage and stage bones; the hull's own stage bones (`hull_stage` 0..5).

**5. Materials.** Granite, oiled planks, iron lattice with a TC face on the girders, brick shop with TC slate, the
hull's bare steel turning to painted Landship colours at stage 3. TC share about 35 %.

**6. Animations.** `idle` (the forge's glow, smoke), `working` (Complete the Landship: the crane cycling plates every
10 s, riveting sparks on the hull, the hull advancing through its five stages), **Construction** (75 s): footings and
the way's kerbs 0-0.2, the shop 0.15-0.55, the gantries in lifts 0.3-0.8, the bridge crane hoisted 0.8-0.9, cradle and
keel blocks last. **Damage**: the crane jammed with its plate askew at 3, a gantry leg buckled at 4.

**7. Lights.** Forge glow in the shop and at the front-left (fire), riveting sparks (fx), lamps on the gantry feet,
the shop's windows (lit).

**8. Risks.** The hand-over from slipway to Landship happens in one tick in the sim (the building becomes the unit):
the rig must place the Landship exactly where the stage-5 hull stood, or it will jump.

# F. Co-op kinds: the Syndicate dialect, and two neutral places

## F.0 The dialect

The co-op enemies are Concord-born industry gone bad, so they share the Concord's construction (rivets, boilers,
stacks, lattices, the same kit materials and sub-assemblies) and break its manners. An artist should be able to tell
a Syndicate machine from a Concord one by these rules alone:

| | Brass Concord | Syndicate dialect |
|---|---|---|
| Plate | Even riveted plate, painted, clean seams | Unpainted or black-leaded boiler plate, **doubler patches** riveted over old holes in a different tone, hammered edges, chains instead of rods where a chain will do |
| Masonry | Brick with cream stone dressings | **Poured stone** (concrete with board-form lines and pour seams), sandbags, corrugated iron, timber shoring |
| Brass | Polished trim, bezels, bands, beads | Almost none: dark **gunmetal** fittings; brass only where it works (bearings, valves) |
| Team colour | Even TC panels with brass beads | TC slapped on: **diagonal hazard bands**, a crude stencilled number (white) on every car and building, a painted cab |
| Light | Warm gas and lamp light, amber | Harsh **arc / carbide lamps** (blue-white) in caged reflectors, red signal lamps; aether cyan in raw glass |
| Shapes | Domes, arches, curves, ornament | Wedges, sloped plates, boxes, ploughs, nothing for show |
| Cloth | Banners and bunting | Tarpaulins lashed down, sacking, a torn pennant |

Two enemies speak it, and differ in their material:
* **Nightrail Syndicate** (mission 1, seat colour violet): aether smugglers on rails. Black-leaded iron, **cyan aether
  glowing through pipes and sight glasses**, arc lamps, armoured trains and a fast courier airship.
* **Cinder Combine** (mission 2, seat colour orange): quarry-and-foundry barons. Raw cast iron and slag-grey plate,
  **ember-orange light in seams and ports** (their furnaces run hot and leak), tracked haulers, tarpaulins, a hexapod
  fortress.

Neutral places use neither: **Bellwether Keep** is an old star fort of pale limestone held by an allied garrison;
the **Relic Engine** is ancient bronze and stone, older than any faction.

---

## Nightrail Engine (`engine`)

**1. Role.** The armoured aether locomotive that heads each train (800 hp, armour 3, armoured like a building; light
gatling `dmg` 5, `cd` 0.5, range 5.5, both, cupola turning at 5.0). Wreck it and the train is lost. Read: a black
armoured tank engine with a plough, a blazing headlamp, cyan pipes and a gatling cupola on the cab.

**2. Silhouette.** `radius` 1.4. 2.80 long x 1.05 wide (the rails' gauge is 0.47, from `R.rails`; the body overhangs
it like a real engine); boiler top 1.30, chimney to 1.75, cab roof 1.50, cupola to 1.85. Big forms: the wedge plough
at the front, the boiler with smokebox, chimney and dome, side tanks along the boiler, the armoured cab with its
cupola, three driving wheels a side under armoured valances. Cars couple 0.45 apart (the sim spaces them by their
radii plus 0.45): buffers and a chain coupling at each end, 0.2 long. Taller and longer than a Walker, black where
Concord machines are painted.

**3. How it works.** A **tank engine** (water in side tanks, fuel in a bunker behind the cab, no tender, so it is one
car): the firebox burns aether spirit (a blue-white glow through the firebox door and the ashpan), the boiler's steam
goes to two outside cylinders behind the plough; **Walschaerts valve gear** on each side: the piston rod and
crosshead drive the main rod to the middle driving wheel, coupling rods link all three; the eccentric rod, expansion
link, radius rod and combination lever work the valve (every rod moves; lay it out from a real 0-6-0). Aether feed
pipes from the bunker run along the boiler, glowing. The **plough** is armour, not a snow plough: it sweeps the line.
The **gatling cupola** sits on the cab roof, turned by a motor off the boiler; the gunner is inside. The crew look
out of slits in the cab's armour. Headlamp: an arc lamp in a caged reflector on the smokebox door.

**4. Parts by LOD.** LOD 0: plough with TC hazard bands, buffers, coupling; smokebox with door and headlamp, chimney,
dome, safety valves, whistle; boiler with bands; side tanks with doubler patches and a stencilled number; cylinders,
valve gear (each rod), driving wheels with spokes and counterweights, valances; cab with slits, roof hatch, cupola
(six barrels, drum feed); bunker with aether canisters; pipes. LOD 1: spokes painted on discs, valve gear reduced to
main rod, coupling rod and radius rod, patches painted; about 5,000. LOD 2: body, cab, cupola, wheels as two slabs.
Bones: `wheels` (dist; wheel radius 0.22), `rods_l/r` (solved from the wheel angle), `cupola` (aim), `barrels`
(spin), `flash`, `smoke` anchor.

**5. Materials.** Black-leaded boiler plate, gunmetal fittings, TC (violet) on the cab sides and plough bands, white
stencils, cyan aether in glass pipes, rust at the patches. TC share from above about 30 % (paint the cab roof TC).

**6. Animations.** `move` (always on the rails: wheels and rods from distance, a chuff of exhaust from the chimney
four times per wheel turn, steam from the cylinder cocks at low speed), `attack` 0.5 s loop on the cupola (barrels
spinning, flashes, cases rattling off the cab roof), `death` (the boiler bursts in a white column of steam and cyan
flame, the cab crushed, the engine tips off the rails onto its side; the train's cars stop behind it).

**7. Lights.** Headlamp (lit, harsh white beam down the line, fx), firebox and ashpan (fire, blue-white), aether pipes
(fire, cyan), red tail lamps on the bunker (lit), cupola muzzle flash; chimney smoke (grey-white, aether burns clean)
and steam.

**8. Risks.** Valve gear is unforgiving: rods that do not stay connected through a wheel turn will be seen at close
zoom. Solve them from the wheel angle in the pose function, not by hand.

---

## Aether Wagon (`wagon`)

**1. Role.** A tank wagon of smuggled aether (350 hp, unarmed); cracked open it gives salvage to both commanders.
Read: a long riveted barrel on a flat car, glowing cyan through its sight glasses.

**2. Silhouette.** `radius` 1.2. 2.40 long x 1.00 wide x 1.25 tall. Big forms: the barrel (0.80 across, 2.0 long,
domed ends) strapped to an underframe on two four-wheeled bogies; brass filler hatches and a railed catwalk on top;
buffers and couplings. Told from the Gun Wagon (box, turret) by the round barrel.

**3. How it works.** The barrel holds liquid aether under pressure: banded straps tie it down to timber saddles on
the frame; sight glasses (vertical glass tubes in guards) show the level; filler hatches and a relief valve on top;
a drain cock underneath. Bogies with leaf springs and axle boxes; a hand-brake wheel at one end.

**4. Parts by LOD.** LOD 0: barrel with seam bands and rivets, TC bands, four sight glasses, two hatches, relief
valve, catwalk with rail, saddles and straps, underframe, two bogies (four wheels, springs, axle boxes), brake wheel,
buffers, couplings, stencils. LOD 1: rivets, catwalk rail painted; about 3,500. LOD 2: barrel and frame. Bones:
`bogie_f/r` (wheels by distance; yaw on curves), `slosh` (the glow in the glasses wobbling on starts and stops).

**5. Materials.** Dark iron barrel, TC bands, cyan glass, timber saddles. TC share about 30 %.

**6. Animations.** `move` (wheels), `death` (the barrel splits along a seam: a fountain of cyan aether and a burst of
light, fx; the wagon sags on its frame; the wreck keeps a glowing pool).

**7. Lights.** Sight glasses (fire, cyan), a red lamp at the back of the last car (lit).

**8. Risks.** None special; keep it a plain, heavy thing so the engine and gun wagon stand out in the train.

---

## Gun Wagon (`gunwagon`)

**1. Role.** An armoured wagon with a turret cannon (`dmg` 18, splash 0.5, range 7, `cd` 2.2, turning 3.2) and a flak
mount (`dmg` 7, `cd` 0.5) that fire on the move. Read: a sloped armoured box on a car with a turret and twin skyward
barrels at the back.

**2. Silhouette.** `radius` 1.2. 2.40 long x 1.05 wide; box roof at 1.15, turret top 1.55, flak barrels to 1.70.
Big forms: the armoured box with sloped ends and a raised fighting deck, the turret (0.7 across) forward of centre with
its cannon, the flak mount aft, two bogies. Told from the Engine (boiler, chimney) and the Wagon (barrel) by its box.

**3. How it works.** Crew inside the box (firing slits along the sides); the turret turns on a ring by hand-cranked
gearing helped by a motor off a small donkey boiler in the box (a short exhaust pipe at the back); the cannon recoils
into a sleeve. The **flak mount** is a twin gun on an open pedestal behind a shield, its gunner standing; it swings
onto aircraft independently. Ammunition in lockers under the deck.

**4. Parts by LOD.** LOD 0: box plates with doubler patches and slits, TC hazard bands, stencils; turret with rivets,
mantlet, cannon, vision slit; flak pedestal, shield, twin barrels, gunner; exhaust pipe; bogies, buffers, couplings.
LOD 1: slits painted, gunner simplified; about 4,000. LOD 2: box, turret, flak block. Bones: `bogie_f/r`, `turret`
(aim), `barrel` (recoil), `flak` (aim), `flak_guns` (elev), `flash_*`.

**5. Materials.** Black-leaded plate, violet TC bands and turret roof, white stencils, gunmetal. TC share about 30 %.

**6. Animations.** `move`, `attack` 2.2 s (phase 0 cannon shot, recoil 0.12, the car rocks on its springs, run-out,
held), `attack_flak` 0.5 s loop, `death` (an ammunition explosion opens the box from inside; the turret lifted and
dropped askew).

**7. Lights.** Firing slits (lit, faint), a red tail lamp, muzzle flashes.

**8. Risks.** Two aim bones plus wheels: fine for the rig, but test the flak mount's swing does not hit the turret's
barrel.

---

## Courier Airship (`courier`)

**1. Role.** A fast Syndicate packet carrying the paymaster's strongbox across the map once: unarmed, 900 hp, a bonus
target. Read: a slim, pointed pale airship with long fins and a gold glow in its gondola.

**2. Silhouette.** `radius` 0.95. Envelope 2.10 long x 0.50 across (four times as long as wide: the Concord dirigible
is under three), a pointed nose and a long taper to cruciform fins that reach well aft; a slim gondola 0.65 long close
under the forward third; twin pusher screws on outriggers; a long pennant streaming from the tail; total height 0.95.
Told from the Transport Dirigible by its slimness, the long fins and the gold.

**3. How it works.** A semi-rigid: a keel girder along the envelope's belly carries the gondola and the engines (a
**keel** is visible as a dark spine under the envelope). Two aether engines drive the screws. The **strongbox** sits
in an armoured compartment in the gondola's middle, seen through a barred window, glowing gold (a lamp on the paymaster's
desk lighting coin and bullion: let the glow come from inside, not from the box itself). A bow lantern, cabin windows.

**4. Parts by LOD.** LOD 0: envelope with seams and TC edges on the fins, keel, gondola with windows, barred strongroom
window, door, engines and screws, lantern, pennant. LOD 1: seams painted, screws as discs; about 3,500. LOD 2:
envelope, fins, gondola. Bones: `body`, `screw_l/r`, `rudder`, `pennant` (a travelling wave).

**5. Materials.** Pale doped fabric, fins edged violet (TC), a dark iron keel and gondola, brass only on the
strongroom's bars. TC share about 25 % (fins and a band at the nose).

**6. Animations.** `fly` (a fast, level glide; a slight yaw wobble), `death` (falls burning; the strongbox's glow
spills as a shower of gold sparks as it hits, fx).

**7. Lights.** Strongroom window (fire class, gold, always), cabin windows (lit), bow lantern (lit, white), running
lamps.

**8. Risks.** It is only seen once per game: it must read in one look as a prize, so keep the gold glow strong and
its outline unlike anything Concord.

---

## Syndicate Blockhouse (`blockhouse`)

**1. Role.** The strongpoint of a Syndicate outpost (size 3, 1,000 hp, armour 4): a cannon casemate (`dmg` 20 + 8 vs
machines, range 8, `cd` 1.6, turning 2.4) with a lookout that spots hidden units (detect 9). Read: a low concrete box
with sandbags, an iron cupola gun and a lamp mast.

**2. Silhouette.** Footprint 2.70 square: the casemate 2.4 x 2.0, walls 0.85 tall on a battered foot, a flat roof
slab with sandbags round its edge; the iron **cupola** (0.8 across) at the roof's centre-front to 1.30 with its cannon;
the lookout **lamp mast** at a back corner (a lattice pole to 2.3 with a caged arc lamp); a flag. Told from the Cannon
Tower (a tall square stone tower) by being low, poured, sandbagged.

**3. How it works.** Poured stone with board-form lines and pour seams, gun loops along the front, an iron door at the
side; the cannon in a turning cupola (the Cannon Tower's gun, lower and heavier); the lookout lamp on its mast sweeps
the ground (the detection: a harsh white beam) and a spotter stands at its foot behind sandbags.

**4. Parts by LOD.** LOD 0: casemate with foot, pour lines, loops, door, TC stripe round its brow, roof slab with an
iron plate and sandbags, cupola with rivets and band, cannon, mast, lamp cage, spotter, flag, stencilled number.
LOD 1: pour lines and sandbag seams painted; about 6,000. LOD 2: box, cupola, mast. Bones: `turret` (aim),
`barrel` (recoil), `lamp` (sweep), `flag`, `flash`, damage bones (chips and shell scars, 2D).

**5. Materials.** Grey concrete, rust-streaked iron, hessian sandbags, violet TC stripe and cupola band, white stencil.

**6. Animations.** `idle` (lamp sweep), `attack` 1.6 s (shot, recoil, run-out), damage (pockmarks and cracks,
sandbags burst, the mast bent at 4), destruction (the slab cracks and drops; the cupola sits askew on the rubble).

**7. Lights.** Arc lamp (lit, white beam), gun loops lit from inside (lit, faint), muzzle flash.

**8. Risks.** None special.

---

## Cinder Colossus (`colossus`)

**1. Role.** The Combine's boss: a fortress on six legs (22,000 hp, armour 7, armoured like a building, speed 0.55)
walking the Causeway to the Keep. The **Great Bombard** (`dmg` 110, splash 2.0, range 12, `cd` 4.2, turret 0.9);
autocannon sponsons each flank (`cd` 0.8); a flak battery aft (`cd` 0.35); furnace vents at the prow (flame, `cd` 0.4).
Read: a vast octagonal iron citadel on six insect legs, ember light in its seams, a squat mortar on its back.

**2. Silhouette.** `radius` 2.4: the largest thing in the game. The citadel 3.6 long x 2.7 wide (an elongated
octagon), its belly at 1.25, its deck at 2.35; the Bombard's turntable on the deck, the mortar's mouth to 3.3; twin
stacks aft to 3.9. Six legs from hips along the citadel's sides, feet on an ellipse within 2.6 of the centre. Weapon
mounts follow `data.json` (x forward, y to starboard, tiles): sponsons at (0.35, plus and minus 1.15), the flak
battery at (-1.5, 0), the furnace vents at (2.3, plus and minus 0.3) either side of a ram on the prow. Nothing else is
on six legs.

**3. How it works.** The Combine's furnaces are its heart: a bank of furnaces behind the **prow** (two glowing ports
and the vents either side of the ram: they blow the furnaces' fire forward when anything comes close) raise steam for
a **hydraulic** leg system: pumps drive rams in each leg (hip, knee and ankle rams, like the Walker's but massive), in
a **tripod gait**: legs 1, 4, 5 (front-left, middle-right, rear-left) swing while 2, 3, 6 stand, as the 2D art does.
The **Great Bombard** is a short, fat siege mortar with hoops and a bell mouth on a turntable (turned by a rack and
pinion off the hydraulics, slowly: 0.9 rad/s); it loads at a fixed angle from a shell lift that rises from the
citadel's magazine through a hatch beside it (each shell the size of a cart: the lift's cage shows one). Sponsons
are drums with twin autocannons on the flanks; the flak battery is four short barrels on a ring aft. Stacks and the
furnace grate aft of the turntable. Banners on poles at the citadel's corners. Crew: gunners visible in the open
flak battery, a commander's armoured cab at the front of the deck.

**4. Parts by LOD.** LOD 0: citadel plates with doubler patches and seams lit from behind (ember emissive in the seam
grooves), prow with ports, vents and ram, deck plating, turntable, Bombard with hoops and bell mouth, shell lift,
cab, sponsons (drums, twin guns), flak ring (four barrels), stacks, grate, banners, six legs (each: hip drum, thigh,
knee drum, shin, ankle, splayed foot pad with three toes) with rams and hoses. LOD 1: patches and rivets painted,
rams reduced to one per leg segment, hoses dropped; LOD 2: citadel, Bombard, stacks, six two-box legs. Bones:
`body` (bob and roll with the gait), 18 leg bones (dist), rams solved, `bombard` (aim), `bombard_barrel` (elev,
recoil), `lift`, `sponson_p/s` (aim), `flak` (aim), `vent_p/s` (flame emitters), `banners`. A **construction stage**
parameter (shared with the Colossus Gantry): keel and leg struts, plating, turret, furnaces lit.

**5. Materials.** Raw cast iron and slag-grey plate, ember-orange light in the seams and ports, orange (TC) hazard
bands on the citadel's sides and the Bombard's hoops, banners in TC, soot everywhere. TC share from above about 25 %;
the ember glow does the rest.

**6. Animations.** `walk` (a slow tripod gait: stride about 2.0 per full cycle at 0.55 t/s, so a cycle every 3.6 s;
each step lands with a shudder of the citadel and a puff of dust, fx), `attack` (Bombard) 4.2 s: phase 0 the shell
leaves (a huge flash and smoke ring, the citadel dips 0.08 on its legs, the barrel recoils 0.3), 0.8-1.8 the barrel
lowers to the loading angle, 1.8-2.8 the lift rises and the shell is rammed, 2.8-4.2 the barrel rises to the firing
angle, held; the sponsons, flak and vents fire independently; `ward` (when the Siphon's ward is on: fx draws a
shield shell; the model's seams brighten); `death` (furnaces burst through the prow, legs buckle in turn, the citadel
crashes down and burns: the wreck stays for the rest of the mission).

**7. Lights.** Seams and ports (fire, ember orange, pulsing with the furnaces), vents' flames, arc lamps on the
cab, muzzle flashes; heavy black smoke from both stacks.

**8. Risks.** The hardest model in the roster: six legs, five weapon mounts, a turret, and a size that the large-unit
budget cannot carry. Agree a boss budget (about 30,000 / 10,000 / 3,000) and the number of aim bones before
modelling. A hexapod must not read as a spider: keep the legs short and pillar-like (the citadel high and heavy, the
legs a quarter of its length), not long and arched.

---

## Cinder Hauler (`hauler`)

**1. Role.** A tracked steam tractor carrying parts and powder to the Colossus along the Combine's roads (700 hp,
armour 4, unarmed). Read: a squat tracked tractor with a stack, towing nothing, its bed piled with plates and crates
under a TC tarpaulin.

**2. Silhouette.** `radius` 1.25. 2.50 long x 1.40 wide; cab roof 1.25, stack 1.65, load to 1.10. Big forms: two
plain tracks, a vertical boiler and cab at the front, the cargo bed behind with stacked armour plates and crates under
a half-lashed tarpaulin. Told from the Ironclad (turret, long gun) by having no turret and a load on its back.

**3. How it works.** A vertical boiler (like a steam wagon's) behind the front plate drives a two-cylinder engine
under the cab, chain drive to the rear sprockets; the tracks are plain, with fewer road wheels than the Ironclad's
(four) and no skirts. A driver and a stoker in the open-backed cab. The load: armour plates strapped in a stack,
powder kegs and crates, the tarpaulin lashed over half.

**4. Parts by LOD.** LOD 0: tracks (sprocket, idler, four road wheels), chain drive, boiler, stack with a spark cage,
cab, two figures, bed with stakes, plates, crates, kegs, tarpaulin with ropes. LOD 1: chain and ropes painted,
figures dropped; about 4,000. LOD 2: tracks, cab, load. Bones: track and wheel bones (dist), `tarp` (flutter).

**5. Materials.** Slag-grey plate, ember glow at the firebox, orange TC tarpaulin and cab panels, timber bed.

**6. Animations.** `move` (tracks, a puff from the stack each engine stroke), `death` (the powder in the load goes up:
a big blast, the plates thrown, the tractor burning).

**7. Lights.** Firebox (fire), an arc headlamp (lit), stack sparks.

**8. Risks.** Keep it visibly a supply tractor: if it reads as a tank, players will think it fights.

---

## Colossus Gantry (`gantry`)

**1. Role.** The Cinderworks' great gantry (size 8, neutral, unreachable) where the Colossus is riveted together;
the mission's clock in the world. Read: two lattice towers over a cradle with the Colossus growing in it.

**2. Silhouette.** Footprint 7.70 square. The **cradle**: scorched flagstones, cradle rails, a dark ramp at the front
where the machine walks out. Two **lattice towers** either side (to 4.2: see-through, as DESIGN.md allows), a
**travelling crane** on girders between their heads, chains hanging. Inside the cradle the Colossus model at its
construction stage (`extra.pg` 0..1; above 1, launched: the cradle empty, the chains hanging loose).

**3. How it works.** The crane lifts plates and leg sections from stacks along the sides to the hull; riveting gangs
work on scaffold decks round the hull (simple decks on trestles); forges glow at the towers' feet; a winding engine
house at the back works the crane.

**4. Parts by LOD.** LOD 0: floor, rails, towers (lattice), girders, crane bridge and trolley, chains, decks, plate
stacks, forges, winding house. LOD 1: lattice alpha cards; plus the Colossus stage model. Bones: `bridge`, `trolley`,
`hook`, `chains`.

**5. Materials.** The Combine's: slag-grey iron, ember forges, orange TC on the crane's girder face. The building is
neutral (unowned grey in the game's terms), so its TC is fixed orange paint, not the team mask.

**6. Animations.** `working` until launch (crane cycling, sparks at the work front), `launched` (still, chains
swinging slowly).

**7. Lights.** Forges (fire), arc lamps on the towers (lit), sparks (fx).

**8. Risks.** At 7.7 tiles it dominates the north of its map: keep the towers' lattice light so the Colossus inside
reads.

---

## Ranging Tower (`rangefinder`)

**1. Role.** A tall optical tower (size 3, 1,500 hp; sight 14, detect 8) whose spotters take the range of the Keep for
the Bombard. Read: a riveted lattice tower on a concrete pad, a cabin on top with a long brass rangefinder.

**2. Silhouette.** Footprint 2.70 square: a concrete pad, four lattice legs leaning in to a cabin platform at 2.3 (the
lattice see-through); the cabin (0.8 x 0.6, an iron box with a slit window, TC band) to 2.75; the **rangefinder** (a
tube 1.2 long with an end window at each end) on a pivot on the cabin roof; a **heliograph** (a mirror on a short mast)
at the cabin's back corner. A ladder up one leg. Told from the Observation Tower (stone, dome) by its lattice.

**3. How it works.** A coincidence rangefinder: the two end windows take the same view from 1.2 apart; the spotter
lines up the two images and reads the range. The heliograph flashes the ranges back to the Cinderworks in Morse (a
mirror tilted by a key).

**4. Parts by LOD.** LOD 0: pad, legs and K-bracing, ladder, platform, cabin, rangefinder, heliograph, a spotter,
TC band, stencil. LOD 1: lattice as alpha cards; about 6,000. LOD 2: four legs, cabin, tube. Bones: `finder` (a slow
sweep across the pass), `mirror` (flashes now and then).

**5. Materials.** Iron lattice, concrete, orange TC band and the cabin roof, a brass tube (the one brass part in the
dialect: an instrument).

**6. Animations.** `idle` (sweep, heliograph flash every 5 s: a bright glint, fx), damage (cabin holed, the tube
bent), destruction (the lattice buckles at one leg and the tower falls sideways, away from the camera).

**7. Lights.** Cabin slit (lit), heliograph glint, a red lamp at the top (lit).

**8. Risks.** The cabin is bulk high up on a size-3 plot: keep it small.

---

## Aether Siphon (`siphon`)

**1. Role.** A drilling rig sunk into a hot aether spring (size 3, 1,700 hp), filling cells for the Colossus's ward.
Read: a timber derrick over a glowing bore, a nodding beam, two tanks filling with cyan light.

**2. Silhouette.** Footprint 2.70 square: the **derrick** (a four-legged pyramid of timber and iron, 0.9 at its foot,
to 2.5, see-through) over the bore at the centre-back; a **walking beam on a Samson post** in front of it; the
engine shed and band wheel to the side; two upright **cells** (tanks 0.5 across, 1.2 tall) banded in TC with sight
glasses at the front corners. Told from the Concord Aether Pump (iron A-frame pumpjack, globe, brick house) by the
derrick and the timber Samson post: the cruder, older drilling-rig pattern.

**3. How it works.** An early oil-field cable-tool rig: a steam engine in the shed turns a big timber **band wheel**
by a belt; a crank on the band wheel rocks the walking beam on its Samson post; the beam's other end works the sucker
rod down the bore. The derrick hoists the drill string (stood in a corner). The spring's glow lights the bore. Pipes to
the cells; the cells fill (the sight glasses' cyan rising with the errand's progress if the client has it).

**4. Parts by LOD.** LOD 0: derrick legs and girts, crown block, the drill string, Samson post, beam, sucker rod,
band wheel, belt, crank, shed with stack, cells with bands and glasses, pipes, a pool of light at the bore. LOD 1:
derrick as alpha cards; about 6,000. LOD 2: derrick, shed, cells. Bones: `beam`, `band_wheel`, `crank`, `rod`,
`fill` (the glow level).

**5. Materials.** Rough timber, iron straps, orange TC bands on the cells, cyan aether, steam.

**6. Animations.** `working` (a stroke every 3 s, the band wheel turning, the cells' glow pulsing), destruction (a
cell bursts in cyan light, the derrick falls).

**7. Lights.** Bore and cells (fire, cyan), shed firebox (fire), an arc lamp on the derrick (lit).

**8. Risks.** None special; do not copy the Aether Pump's parts (they must look like a different, older rig).

---

## Forward Camp (`warcamp`)

**1. Role.** A Combine war camp (size 4, 1,800 hp, built by Combine engineers in 45 s) that musters a war band of
mercenaries (riflemen, Thornspears, archers, walkers, boars...) for the final attack. Read: a ring of sharpened stakes
round three striped tents, a forge glowing in the middle, a standard.

**2. Silhouette.** Footprint 3.70 square: a palisade of sharpened stakes (0.5 tall, leaning out) round the plot with a
gap at the front; three ridge tents (1.0 x 0.7, ridge 0.65) striped TC; a field forge (stone hearth, bellows, anvil)
in the middle; a rack of rifles and a rack of spears (the band is mixed, Concord and Court mercenaries alike); the
war band's **standard** on a tall pole (to 2.2); a muster yard in front, trampled.

**3. How it works.** Recruits arrive and are armed at the racks; the forge mends their kit; they assemble in the yard
(the sim spawns them three tiles in front). Construction by Combine engineers: the stakes go in first, tents pitched,
the forge built, the standard raised last.

**4. Parts by LOD.** LOD 0: stakes, tents with guy ropes and pegs, forge with bellows and anvil, racks, standard,
crates and kegs, a cook fire. LOD 1: ropes painted; about 6,000. LOD 2: tents, palisade ring, standard. Bones:
`standard` (flutter), `bellows`, stage bones (45 s build), damage (tents torn and burning).

**5. Materials.** Canvas striped orange (TC) and dun, rough timber, stone hearth, ember glow.

**6. Animations.** `working` (bellows pumping, forge sparks, the standard flying), construction (stakes 0-0.3, tents
0.3-0.7, forge 0.6-0.9, standard 0.9-1), destruction (tents burn, stakes scattered).

**7. Lights.** Forge and cook fire (fire), lanterns on the tent poles (lit).

**8. Risks.** The 2D's spears are explained by the mixed band; keep the camp martial and makeshift, not tribal.

---

## Bellwether Keep (`citadel`)

**1. Role.** The allied star fort at the head of Bellwether Pass (neutral, size 6, 8,000 hp, armour 6, detect 10)
with its casemate gun "Prudence" (`dmg` 30 + 12 vs machines, range 9, `cd` 1.6, turning 1.6). If it falls the
mission is lost. Read: a low pale star-shaped bastioned wall round a yard, a round keep in the middle with a big gun on
top, the garrison's colours.

**2. Silhouette.** Footprint 5.70 square: the **star trace** (eight points, a low battered wall 0.9 tall with a
parapet and an earth rampart behind it), the yard, the garrison's sheds against the wall, the **keep** (a round tower
1.6 across, crenellated top at 2.2) in the middle, Prudence on its roof (a heavy gun on a turntable behind a shield, to
2.6), the colours on a tall staff (to 3.6). Told from every Concord building by its pale old stone and its plan.

**3. How it works.** An old fort (bastions so every wall face is covered by fire from the next point) brought up to
date: Prudence is a modern breech-loader on a hydraulic turntable on the keep's roof; shells come up a lift inside the
keep. Gate in the south curtain (1.0 wide) with an iron-studded door. The garrison (teal colours, `#1fa3a0`) has its
sheds, a well, a stack of shot.

**4. Parts by LOD.** LOD 0: star wall with string course, embrasures, sentry boxes at the points, rampart, gate,
sheds, well, keep with crenellations and slits, Prudence (gun, shield, turntable), staff and colours, a few garrison
figures on the walls. LOD 1: embrasures painted, figures dropped; about 10,000 (ask: a size-6 building has no
budget row). LOD 2: star, keep, gun. Bones: `prudence` (aim), `barrel` (recoil), `colours`, damage bones (walls
breached at the points, the keep's top broken).

**5. Materials.** Pale limestone weathered grey-green at the foot, turf on the rampart, the garrison's teal on the
colours, the gun's shield and the sentry boxes' doors (fixed paint: it is neutral).

**6. Animations.** `idle` (colours), `attack` 1.6 s (shot, recoil, smoke), damage (four stages: chips, breaches at
two points, the keep's crenellations gone, fires in the yard), destruction (the keep collapses: the mission's end).

**7. Lights.** Windows and slits in the keep (lit), lanterns at the gate (lit), muzzle flash.

**8. Risks.** The ally's colour is fixed teal, not a mask colour: confirm with the rig owner how a neutral building
gets its colour.

---

## Relic Engine (`relic`)

**1. Role.** An ancient engine (neutral, size 2) that workers capture by working on it (24 s); whoever holds it gets a
trickle of their main resource. Read: unowned, a grey overgrown machine-shrine; held, its core glowing in the holder's
colour.

**2. Silhouette.** Footprint 1.70 square (2D): a stone cradle (0.6 across, 0.3 tall) holding a **bronze core** (a
sphere 0.5 across) between two weathered stone pylons (0.3 square, 0.75 tall, lintel stones on top); a great studded
**ring** (0.9 across) girdling the core on two pivots; a piston at the back (a bronze cylinder, rod and crosshead);
vines and moss over everything. Bulk 0.95.

**3. How it works.** Older than either faction: no boilers, no rivets, cast bronze and fitted stone. Held, it works:
the ring turns slowly on its pivots, its studs lighting one after another, the piston nods, motes rise from the core
as it yields. Unowned, everything is still and dark. Captured: workers of any faction work on it (the Engineer's
`work_build` serves).

**4. Parts by LOD.** LOD 0: cradle, pylons with carved bands, lintels, core with engraved lines, ring with 16 studs,
pivots, piston, vines (a few hanging cards), moss (paint), fallen stones. LOD 1: vines painted; about 4,000. LOD 2:
pylons, core, ring. Bones: `ring` (turn), `piston` (nod), `glow` (the held colour on the core and studs).

**5. Materials.** Green-bronze with verdigris, weathered pale stone, moss, vines. The holder's colour appears only as
light (unowned: none), so the relic needs a "held colour" per-instance value through the TC mask on the glowing parts.

**6. Animations.** `idle` (unowned: still), `held` (the ring turning once a minute, studs lighting in sequence, the
piston nodding every 5 s, motes, fx), `capture` (while workers work: the core flickering, growing brighter with the
capture's progress if known).

**7. Lights.** Core and studs (fire class, the holder's colour, only when held).

**8. Risks.** It must never read as Concord or Court: no brick, no rivets, no leaves of the Court's kind; old bronze,
stone and plain moss.

# G. Faction overview

## G.1 The shared vocabulary

These details appear on many kinds and must be **identical** across them (same proportions, same materials, built
once in the kit, scaled only where a sheet says). From the game camera they are what makes forty-five models one
army.

* **Rivets.** Round heads 0.012 across (on vehicles; 0.02 on buildings), pitch 0.045, in single rows 0.02 in from a
  plate's edge, double rows at butt straps. Geometry only along edges the camera sees at LOD 0 (top edges, the
  front, the south facade); elsewhere and at LOD 1 they are the plate texture's bump.
* **Plate.** Riveted plate in panels about 0.30 x 0.20 on vehicles, 0.5 x 0.35 on buildings; seams a dark line with a
  slight lap. Painted plate (TC or iron-grey) chips to bare metal at edges, hatches and steps.
* **TC-stripe.** The Concord's edge marking: a stripe of team colour 0.03-0.05 wide between two brass beads (half
  round, 0.008), along fenders, parapets, skirts, building kerbs. Hazard bands (TC and black diagonals, 0.06 wide) only
  on things that move and can hurt: ploughs, crane hooks, bay doors, the dynamo house.
* **Lamps.** [LAMP-B], the bullseye lamp of machines: a brass cylinder 0.05 across, a domed glass front, a conical
  hood with a vent and a wire cage over the glass on ground vehicles. [LAMP-G], the gas lamp of buildings: a cast-iron
  post 0.55 tall with a fluted foot and a cross-arm (for the lamplighter's ladder), a four-pane lantern with a domed
  cap and finial. Both lit with the same warm lamp colour.
* **Stacks.** [STACK-F] on machines: an iron flue with two brass collars, a flared crown and a spark-arrester of
  crossed hoops over a soot-black mouth (the walker demo's). [STACK-R], round brick building stack: iron hoops every
  0.3, a corbelled crown with an iron band; [STACK-S] square brick stack with a corbelled cap; [STACK-I] riveted iron
  stack with guy wires (works and refits). [FUNNEL] for the Landship only: an oval steel funnel with a TC band, a
  ladder and a whistle.
* **Windows.** [WIN], the sash window: an opening 0.20 x 0.32 (upper storeys) or 0.24 x 0.45 (ground and civic) with
  a stone sill and drip, a gauged brick arch with a keystone (brick buildings) or an architrave (ashlar), glazing bars
  in 2 x 3 panes, glass that is dark and reflective by day and lit warm at night. Industrial arched windows (foundry,
  works) use cast-iron glazing of many small panes. Broken: dark, shards in the corners, soot above.
* **Doors.** People: 0.80 x 0.45, planked and ledged with strap hinges (works) or panelled (civic), in TC paint. Unit
  doors per sheet, always on the south face, with a visible way of opening (portcullis, roller shutter, sliding
  leaves, double doors).
* **Railings.** Iron stanchions 0.40 high at 0.30 pitch with ball tops, a brass top rail and a middle rail. On
  vehicles 0.25 high. Same section everywhere.
* **Gauges and valves.** A gauge: brass bezel 0.05 across, cream face, black needle, a red sector. A valve wheel:
  red-painted, five spokes, 0.06 across (0.10 on buildings). A sight glass: a vertical glass tube between two brass
  cocks with a guard rod.
* **Pipes.** Copper, with a brass flange at every joint and bend (flanges 1.6 x the pipe's diameter), held off walls by
  iron brackets every 0.4; steam mains lagged in pale canvas with brass bands.
* **Banners and flags.** TC cloth with a brass gear emblem (the Concord's), hung from brass rods or poles that could
  hold them; pennants on aerials; the same gear on pediments, the Dreadnought's crest and the Landship's ensign.
* **Paint scheme.** Large colour fields in TC (armour plates, roofs, coats, envelopes), structural dark iron, brass
  for fittings and trim, copper for boilers and pipes, cream stone and red brick for buildings. TC is the kit's paint,
  slightly desaturated and weathered at the edges; never flat. Wear: soot above fires and stacks, rust at seams and
  bolts on iron, verdigris low on copper, mud up to the fenders and gaiters.
* **Smoke and steam.** Coal smoke (grey-black) only from stacks over a coal fire; white steam from valves, whistles,
  cylinder cocks, knees; thin blue-white vapour from aether burners (aircraft); no smoke at all from clockwork.
* **Crew.** Every steam machine shows its crew place: [FIG-C] (G.5) at a viewport, visor, cupola, cab or rail.

## G.2 Silhouette line-up

See `concord_lineup.svg`: every Concord unit to scale from the side (aircraft at their proposed cruise height, with
the 2.8 building cap drawn) and from above (with the 1.1 x radius circle dashed). In words, from small to large:

* **Infantry (0.66-0.86 tall)** stand apart by one feature each: Engineer, stooped, no hat height, a load on his back;
  Rifleman, the tall shako; Flame Trooper, broad, pale, two tanks over his head; Rocketeer, a long tube across the
  shoulder; Surgeon, the white coat and bowler; Marksman, kneeling behind the longest gun.
* **Mite (0.15)** and **Spider (0.42)**: low discs with legs; the Mite tiny with four, the Spider wide with six.
* **Siege Mortar (0.72 hull, barrel to 1.55)**: a low long box between two wide feet, the barrel along its back or
  pointing at the sky.
* **Steam Walker (1.45 hull, 1.80 stack)**: a ball on stilts, guns at its sides.
* **Ironclad (1.20, 2.20 long)**: a long low box with a dome and a long gun.
* **Landship (2.35 funnels, 3.20 long)**: a ship on four tracks.
* In the air: **Gyrocopter** (a small egg under a disc, nose down), **Aerostat** (a round coloured ball with a basket),
  **Transport Dirigible** (a fat cream cigar with two propellers beside its gondola), **Dreadnought** (a long iron-grey
  hull with three bands and four nacelles).
* Buildings, by roof: hall (tower and dome), tenement (a narrow tall block), pump (a nodding beam), barracks
  (crenellated towers), academy (a dome on a hipped roof), foundry (stacks and vault; heavy: the gantry), works
  (gears and a coil), gatling tower (round, brass gun), cannon tower (square, cupola), lodge (timber gables, lawn),
  aerodrome (a long vault and an airship at a mast), dock (a gasholder and a skeleton hull), observation tower (slim
  shaft and dome), slipway (gantries over a way).

## G.3 Sub-assemblies to build once

Build these in the kit (`view3d/kit.js` and shared model files), each with its LOD 0 / 1 / 2 forms, before the
kinds that use them. Codes as used in the sheets.

| Code | What | Used by |
|---|---|---|
| [BOIL-S] | Small boiler: copper barrel 0.25 across with two bands, dome, safety valve, gauge, firebox door | Gatling Tower, Mortar, Hauler (vertical), Tower's traverse engine, donkey engines |
| [BOIL-M] | Medium boiler 0.45 across: bands, manhole, sight glass, stays, dome, whistle | Walker (as its hull: special), Ironclad (internal, its rear plate), Hall's roof boilers, pump house, dynamo houses |
| [BOIL-L] | Large locomotive/marine boiler 0.65-0.8 across, smokebox, ring seams | Nightrail Engine, Landship casing, Foundry yard boiler |
| [STACK-F], [STACK-R], [STACK-S], [STACK-I], [FUNNEL] | Stacks (G.1) in three heights each | Every steam kind |
| [ENGINE-H] | Horizontal mill engine: cylinder on its bed, slide bars, crosshead, connecting rod, crank, flywheel, flyball governor | Foundry, Town Hall yard, Works lean-to, pump house |
| [FLY] | Spoked flywheel in three sizes (0.3, 0.5, 0.8) | Hall, Foundry, Pump, Watchtower dynamo, Slipway donkey |
| [GEAR] | Spur gears with true teeth, three sizes; bevel pair | Works facade, Spider back wheel, rotor gearbox, turret rings |
| [RAM] | Hydraulic/steam ram: brass cylinder, steel rod, clevis at each end with pin and cheeks (walker demo) in two sizes | Walker, Mortar, Colossus, crane gantries |
| [WHEEL-R] | Road wheel: dished disc, bolted hub, tyre, two sizes (0.13, 0.17) | Ironclad, Landship (spoked variant), Hauler |
| [TRACK] | Track unit: sprocket (toothed), idler with tensioner, bogie arms, return rollers, link belt with UV-scrolled link texture; parametric length | Ironclad, Landship (x4), Hauler |
| [WHEEL-T] | Rail wheels: spoked driver with counterweight (0.45), carrying/bogie wheel (0.24); four-wheel bogie with leaf springs and axle boxes | Engine, Wagon, Gun Wagon |
| [BARREL-A] | Autocannon: perforated cooling jacket, two-baffle brake, drum magazine with feed chute | Walker, Landship AA, Colossus sponsons |
| [BARREL-C] | Cannon: tube with bands, recoil sleeve (or twin cylinders), slotted muzzle brake, breech, three lengths | Ironclad, Cannon Tower, Dreadnought, Landship, Gun Wagon, Blockhouse, Keep |
| [GATLING] | Six barrels, breech casing, crank, Broadwell drum | Gatling Tower, Nightrail Engine cupola |
| [RIFLE] | The infantry rifle (Martini-type with lever) and its sling; the Marksman's gun is its own | Rifleman, Mortar's loader slung, crew |
| [PROP] | Propellers: 2-blade wood, 4-blade wood with brass tips; their blurred disc card | Gyro (tail), Dirigible, Dreadnought, Aerostat, Courier |
| [ENV] | Envelope builder: a lofted profile with gores, seams, net lines, bands; fins with ribs and hinged surfaces | Dirigible, Dreadnought (rigid variant), Aerostat (round), Courier |
| [LATTICE] | Lattice leg/girder: two chords with K-bracing, tapering; geometry at LOD 0, alpha card at LOD 1 | Aerodrome mast, Dock, Heavy Foundry gantry, Slipway, Lodge lookout, Pump A-frame, Ranging Tower, Gantry |
| [WIN], [LAMP-G], [LAMP-B] | Windows, lamps (G.1) | All buildings, machines |
| [ROOF] | Roof builders: gable, hip, mansard (with dormers), barrel vault (riveted, glazed crown), sawtooth, lean-to; slate courses in TC with banded courses option | All buildings |
| [WALL] | Brick wall with dressings (plinth, string course, cornice, quoins), ashlar variant, timber-frame variant | All buildings |
| [SCAF] | Scaffold: standards, ledgers, putlogs, plank decks per 0.5 lift, braces, ladder, gin wheel and bucket; parametric to a wall plan; plus footing trenches, string lines, brick pallet, mortar tub, brazier, two site figures | Construction of every Concord building, refits, conversions |
| [RUBBLE] | Rubble heaps and wall stubs for damage 4 and destruction, in brick, stone and concrete | All buildings |
| [FIG-T], [FIG-C], [FIG-S] | Figures (G.5) | Infantry, crews, building figures |
| [YARD] | Cobbled yard with kerb and TC line, ruts, drains; plus clutter: barrels, crates, coal heap, sandbags | All Concord buildings |
| [GAUGE], [VALVE], [PIPE] | G.1 | Everywhere |

## G.4 Size table

Checked against `data.json`. "Fit" is DESIGN.md's 1.1 x radius; long bodies are read as length at most 2 x 1.1 r,
width about 1.2-1.3 r, corners rounded (the conventions at the top).

| Kind | radius | 1.1 r | Body (L x W x H) | Tallest part | Fit |
|---|---|---|---|---|---|
| Engineer | 0.30 | 0.33 | 0.30 x 0.32 x 0.66 | wrench / load | yes |
| Rifleman | 0.32 | 0.35 | 0.30 x 0.34 x 0.70 | shako 0.70 | yes (rifle past) |
| Flame Trooper | 0.40 | 0.44 | 0.40 x 0.44 x 0.72 | tanks 0.86 | yes; tanks over the infantry height class on purpose |
| Rocketeer | 0.36 | 0.40 | 0.32 x 0.36 x 0.70 | tube 0.78 | yes (tube past) |
| Field Surgeon | 0.32 | 0.35 | 0.30 x 0.34 x 0.72 | bowler | yes |
| Marksman | 0.34 | 0.37 | 0.45 x 0.34 x 0.48 kneeling | 0.70 standing | yes (gun past) |
| Clockwork Spider | 0.48 | 0.53 | 0.50 x 0.42 x 0.42, feet ring 0.46 | dome 0.42 | yes |
| Clockwork Mite | 0.25 | 0.28 | 0.34 x 0.22 x 0.15 | 0.15 | yes |
| Steam Walker | 0.55 | 0.61 | hull 0.66 across, feet within 0.45 | stack 1.80 (hull 1.45) | yes (guns 0.36 out + drums) |
| Ironclad | 1.10 | 1.21 | 2.20 x 1.36 x 1.20 | cupola 1.32 | yes (track ends round, corners 1.25) |
| Siege Mortar | 0.60 | 0.66 | 1.20 x 0.62 hull, feet at 0.62 | barrel 1.55 in a fight | yes (barrel past) |
| Gyrocopter | 0.45 | 0.50 | 0.98 x 0.32 x 0.56 | rotor 1.10 across | yes (rotor past) |
| Transport Dirigible | 0.80 | 0.88 | 1.76 x 0.62 x 0.98 | | yes (fins past) |
| Dreadnought | 1.30 | 1.43 | 2.86 x 0.96 x 1.42 | | yes |
| Skywatch Aerostat | 0.60 | 0.66 | 1.00 x 1.00 x 1.55 | | yes |
| Landship | 1.45 | 1.60 | 3.20 x 1.86 x 2.35 | mast 2.70 | length yes; the track units' outer corners reach about 1.70: accepted for a ship's plan (sprocket and idler ends are round) |
| Nightrail Engine | 1.40 | 1.54 | 2.80 x 1.05 x 1.75 | cupola 1.85 | yes (corners 1.49) |
| Aether Wagon | 1.20 | 1.32 | 2.40 x 1.00 x 1.25 | | yes (corners 1.30) |
| Gun Wagon | 1.20 | 1.32 | 2.40 x 1.05 x 1.55 | flak 1.70 | yes (corners 1.31) |
| Courier Airship | 0.95 | 1.05 | 2.10 x 0.50 x 0.95 | | yes (fins past) |
| Cinder Colossus | 2.40 | 2.64 | 3.60 x 2.70 citadel, feet within 2.60 | stacks 3.90 | yes |
| Cinder Hauler | 1.25 | 1.38 | 2.50 x 1.30 x 1.25 | stack 1.65 | yes (round track ends, corners 1.40) |

| Building | size | footprint max / used | bulk cap / used | Rising higher (slim or see-through) |
|---|---|---|---|---|
| Town Hall | 4 | 3.70 / 3.70 | 2.60 / 2.60 | clock tower 0.62 square to 3.45; stacks 3.3 |
| Tenement | 2 | 1.70 / 1.70 | 1.30 / 1.30 | chimneys 1.55; tank on trestle 1.60 (the tank is not slim: keep it small) |
| Aether Pump | 3 | 2.70 / 2.70 | 1.95 / 1.45 (+ beam to 1.9) | A-frame lattice; stack 2.2 |
| Barracks | 3 | 2.70 / 2.70 | 1.95 / 1.85 | siren post 2.1 |
| Royal Academy | 3 | 2.70 / 2.70 | 1.95 / 1.95 | observatory dome 0.70 across to 2.35 (check in review); flue 2.4 |
| Steam Foundry | 4 | 3.70 / 3.40 | 2.60 / 2.30 | stacks 3.6 |
| Heavy Foundry | 4 | 3.70 / 3.40 | 2.60 / 2.30 | gantry lattice 2.55; iron stack 3.9 |
| Engineering Works | 3 | 2.70 / 2.70 | 1.95 / 1.80 | coil 2.45 |
| Gatling Tower | 2 | 1.70 / 1.35 | 1.30 / 0.95 | gun to 1.32 |
| Cannon Tower | 2 | 1.70 / 1.50 | 1.30 / 0.90 | cupola to 1.30 |
| Marksman Lodge | 3 | 2.70 / 2.70 | 1.95 / 1.95 | lookout lattice 2.35 |
| Aerodrome | 4 | 3.70 / 3.70 | 2.60 / 2.55 | mast lattice 2.6; moored dirigible top about 2.4 |
| Airship Dock | 3 | 2.70 / 2.70 | 1.95 / 1.95 | stack 2.3 |
| Observation Tower | 2 | 1.70 / 1.05 | 1.30 / shaft | slim tower to 2.95 (DESIGN.md allows slim towers; review it) |
| Landmine | 1 | 0.70 / 0.55 | 0.65 / 0.04 | |
| Landship Slipway | 4 | 3.70 / 3.40 | 2.60 / 1.60 | gantries 2.55; the stage hull to 2.35 (mast 2.7 at stage 5) |
| Syndicate Blockhouse | 3 | 2.70 / 2.40 | 1.95 / 1.30 | lamp mast 2.3 |
| Ranging Tower | 3 | 2.70 / 2.70 | 1.95 / lattice | cabin 0.8 x 0.6 at 2.3-2.75 (bulk up high: keep small) |
| Aether Siphon | 3 | 2.70 / 2.70 | 1.95 / 1.20 | derrick lattice 2.5 |
| Forward Camp | 4 | 3.70 / 3.70 | 2.60 / 0.65 | standard 2.2 |
| Colossus Gantry | 8 | 7.70 / 7.70 | 2.80 / 1.0 | lattice towers 4.2; the Colossus stage model to 3.9 |
| Bellwether Keep | 6 | 5.70 / 5.70 | 2.80 / 2.60 | colours staff 3.6 |
| Relic Engine | 2 | 1.70 / 1.00 | 1.30 / 0.95 | |

## G.5 Figures

* [FIG-T], the trooper: the humanoid rig at 0.70 (head to 0.60), with the Concord head (a moustache on most, clean
  shaven on some, the face a little weathered), boots, gaiters and trousers; coats per kind. One mesh, swapped parts.
* [FIG-C], the crewman: head and shoulders (or a whole figure at LOD 0 where he stands in the open: the mortar's
  loader, the gatling gunner, the Landship's officer and lookout) in a navy coat with a TC collar, a peaked cap or a
  leather cap with brass goggles; rigid or with a two-bone torso, about 300 triangles at LOD 0, 60 at LOD 1.
* [FIG-S], the static building figure: bricklayer, foreman, keeper, rigger, welder, marksman at the rail; one pose each,
  baked into the building at LOD 0 only (two at most on a building: more read as clutter, the 2D art learned).

## G.6 Where the game's data, the 2D art and the 3D demo disagree

1. **Siege Mortar.** `data.json` calls it a "crawling siege engine"; both 2D views draw a two-legged artillery walker.
   The sheet keeps the approved walker and makes it read as a crouched gun carriage (low hull, wide feet, trail
   spades); the description's word could change to "lumbering".
2. **Steam Walker's height.** DESIGN.md: 1.45 to the hull top; the demo stands about 1.85. The demo's `meta.speed`
   (2.2) is not the game's (1.6). Scale the model by about 0.78 and reset the speed.
3. **Foundry bay door.** The demo foundry's bay crown (1.70) is lower than a Walker at DESIGN height (1.80): raise it
   to 2.30. The demo is also far over the building budget.
4. **Bow guns.** The Landship's bow cannon and the Dreadnought's are aimed by turning the hull in the sim (no turret),
   while the 2D art puts the Landship's in a gunhouse that "kicks on its ring" and the Dreadnought's "in a turret under
   the nose". The sheets make both fixed (elevation only), so the hull-turning reads right.
5. **The Dreadnought's gun deck.** The 2D art shows barrels in gun ports along the gondola; no such weapon exists in
   the data. The sheet turns them into portholes.
6. **Where the Dreadnought is built.** The data trains it at the Aerodrome (needing a Dock); the 2D Dock shows an
   airship being built in its cradle. The sheets keep both: the Dock builds frames, the Aerodrome's hangar (made deep
   enough, 3.4) launches the ship.
7. **Transport capacity.** "One Ironclad fills it" cannot be shown inside a gondola 0.72 long; the sheet slings machines
   under it.
8. **Gyrocopter.** The name suggests an autogyro, but it must hover to fire Sky Rockets, so its rotor is powered (as
   the 2D's tail rotor already implies). Sky Rockets' rails have no state in the snapshot (only the last shot's
   weapon): a research flag like the Dreadnought's is needed to show them.
9. **Barracks field gun.** The 2D drill square has a field gun; the Concord has no field-gun unit, so it is dropped.
10. **Rocketeer.** The description says "Congreve rockets" (stick-guided, fired from frames); a shoulder tube needs
    stickless spin-stabilised rockets (the Hale pattern), which the sheet draws. The name can stay.
11. **Engineer's tools.** The 2D uses the wrench for every job; the sheet adds a pick for coal.
12. **Forward Camp.** The top-down art's "rack of spears" looked out of place for an industrial enemy until one reads
    its war band in the data (riflemen, Thornspears, archers, boars: mercenaries of both factions); the sheet racks
    rifles and spears.
13. **Cannon Tower.** The 2D draws it as a different tower (square stone) from the Gatling Tower (round brick) with no
    conversion art; the sheet explains the conversion as a stone casing built round the brick drum.
14. **Neutral colours.** The Keep's garrison has a fixed colour (teal) and the Relic burns in its holder's colour:
    both need a colour path that is not the owner's team mask.



## G.7 The lead's decisions (binding for artists)

* **Boss and giant budgets:** Landship 24,000 / 8,000 / 2,500; Cinder Colossus 30,000 / 10,000 / 3,000 (one on the map
  at most). Buildings of size 6 to 8 (Bellwether Keep, Colossus Gantry): 45,000 / 14,000 / 4,000.
* **Heights past the bulk cap:** the Observation Tower (2.95), the Town Hall's clock tower (3.45) and the Academy's
  dome (2.35) are accepted as slim features. The Tenement's water tank must be made slim or lowered.
* **Siege Mortar:** stays the two-legged walker of the approved art, built as the sheet says so it cannot be taken
  for a short Steam Walker.
* **Steam Walker:** 1.45 to the hull top; its walk is tied to the game's speed in `data.json`, not the demo's.
* **Foundry bay door:** crown at 2.30 so a Walker passes under it.
* **Fixed bow guns** on the Landship and the Dreadnought, as the simulation aims them with the hull.
* **Flying heights** (body centre above the ground, tiles; every aircraft clears the 2.8 building bulk): Stinger
  Swarm 3.0, Gyrocopter 3.1, Roc 3.3, Dusk Owl 3.4, Glimmerwing 3.5, Transport Dirigible 3.6, Skywatch Aerostat 3.8,
  Elder Dragon 3.9, Dreadnought 4.1, Courier Airship 3.7. This replaces the lower figures in `court.md` F7 / F9.
  Every flyer draws a clear shadow on the ground under it; selection rings and health bars sit at the unit.
* **Slung cargo** under the Transport Dirigible and what a cradle shows being built are engine features to be
  decided with the rig's author; model the mounts (hooks, cradle rails) now and leave them empty.
* **Sky Rockets** needs a research flag in the snapshot: asked of the simulation's owner. Until it exists, model the
  rocket rails as a separate part that can be hidden.
* **Period of the Concord's soldiers (the owner, 24 Dec): late nineteenth century, and no tall hats.** Every Concord
  person looks like the 1870s to 1890s, not the Napoleonic wars: a LOW cap (a kepi or soft field cap with a band in
  the team colour; specialists may wear a low helmet, goggles, a hood or a surgeon's cap, never a shako, bearskin or
  tall helmet); a plain single-breasted tunic with a stand collar in the team colour, five buttons, shoulder straps;
  a waist belt with two ammunition pouches (no white crossbelts); a haversack and water bottle on slings, a rolled
  blanket or greatcoat worn horseshoe-fashion across the body or strapped above a small pack; dark trousers into
  canvas gaiters or puttees over ankle boots; a breech-loading rifle of the period (single shot, lever or bolt, about
  0.45 tiles long) with a bayonet scabbard on the belt. Moustaches are welcome. Where a unit sheet above describes a
  shako, crossbelts or a Napoleonic cut, this replaces it. This overrides the earlier pace note too: the pace rule is
  the humanoid rig's (about one full cycle a second), not 1.45 cycles a second.
