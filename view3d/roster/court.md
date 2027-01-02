# Verdant Court: design sheets for the 3D roster

One sheet per Court kind, for the artists who model them in `view3d/models/`. Read `view3d/DESIGN.md` first (scale,
budgets, the two languages, team colour, motion); this document applies it kind by kind. The faction overview at the
end (section F) defines the shared vocabulary and the sub-assemblies named here in brackets, such as `[feyBow]` or
`[furShell]`: build those once and use them everywhere, so a leaf, a lantern or a banner is the same object on every
kind.

**Conventions.** Sizes in tiles (1 tile = 1 world unit; a Rifleman is 0.70 tall). Models face +z, stand on y = 0.
"Length" is nose to rump (or tip to tail) along z, "width" across x, "height" from the ground. `r` is the sim radius
from `data.json`; the body that touches the ground fits within 1.1 r of the centre. LOD budgets are the DESIGN.md
classes: **inf** (4,000 / 1,000 / 300), **med** (9,000 / 2,500 / 700), **large** (16,000 / 5,000 / 1,500), **bld-s**
(size 1-2: 14,000 / 4,000 / 1,200), **bld-l** (size 3-4: 30,000 / 8,000 / 2,500). Clip timings come from `data.json`
(`cd` = seconds between attacks; for an attack clip f 0 is the instant the shot or blow lands, as in the oblique view,
and the last frame is the held "ready" stance until the next). "Team" means the per-instance owner colour through the
mask; "dye" is how the Court wears it (section F2). Rig names are the shared motion rigs being written in
`view3d/anim/`: `humanoid.js`, `quadruped.js`, `winged.js`, `crawler.js`.

**What the owner has already said, which every sheet obeys.**
* Court buildings need *more player colour and Concord-level detail*: every building carries team colour on about a
  third of what is seen from above (dyed leaf shingles, cloth, blossom, painted hides, tinted crystal), and its craft
  is shown (lashings, pegs, weave, carved frames) as carefully as the Concord shows rivets and flanges.
* Living things must *live*: the first 3D wolf was stiff, smooth and plastic, and too big. Creatures get real anatomy
  under the skin, broken silhouettes (fur and feather cards on the edges, never a smooth shell), rough non-specular
  coats with colour variation, and motion with weight, lag and idle life. They keep to the sizes in this document.
* Kept from the approved 2D art: every silhouette and signature feature below (the floating Sprig, the spider
  Thornweaver, the tortoise Behemoth with its howdah, the Roc's diving passes, the large, detailed Elder Dragon);
  Court construction as a shared growth cocoon for the first half and the building's own emergence after; damage
  shown on the features (wilting and bare boughs, split bark bleeding sap, cracked crystal, torn cloth); night glows.
* The Bloom never dominates: no coloured edge, subtle even streaks (sheet B17).

Contents: **U** units (U1 Sprig to U16 Elder Dragon), **B** buildings (B1 Heart Grove to B18 Thornwall), **F**
faction overview (vocabulary, line-up, size table, sub-assemblies, data disagreements). Diagram:
`view3d/roster/court_lineup.svg` (every unit to scale, side and top).

---

# U. Units

## U1. Sprig (`sprig`): worker. r 0.30, inf, speed 2.9

**1. Role.** The Court's worker: gathers Aetherium at vents and coal at seams, carries it home in a back basket, gives
itself to buildings and to the Bloom. Read at a glance: *small, hooded, floating, a basket hump, no legs*; loaded or
empty (glow or lumps in the basket).

**2. Silhouette.** A child-sized wood spirit hovering on a tapering root-wisp: total height 0.46 (crest tip). Bead of
light 0.04 above the ground, wisp rising to the body's base at 0.12; body (a pear of bark, 0.16 wide, 0.13 deep)
0.12-0.29; head in the hood 0.29-0.40; leaf crest to 0.46. Basket on the back 0.15 wide x 0.16 tall x 0.10 deep, its
rim level with the head. Big forms: hood-and-cape cone, body pear, basket block, trailing wisp. Its whole footprint is
0.30 across; nothing reaches the ground but the light pool. Unlike any fey (0.70, legged, upright) it is two-thirds
smaller and leans forward over a single point.

**3. How it lives.** Bark-skinned body with a paler belly of fresh green wood and moss tufts at the shoulders; arms
are twigs with three-fingered root hands (two joints and a wrist). The face is carved-looking wood, two bright eyes,
no mouth, set back in the hood's mouth. The hood and cape are felted moss-wool in dye (section F2), stitched at the
crown, the cape reaching the hips. The basket is real wicker [wattle weave, fine]: stakes and woven rods, a rim
wrapped in withy, two plaited straps over the shoulders. It carries a little sickle [feySickle]: a horn-handled hook
blade of moonsilver, hung from a cord on the right hip, used for hacking coal and for fighting. It floats: no legs, a
hand's breadth over the ground, leaning into its way. Rig: `humanoid.js` upper half only ("floater" option): pelvis,
spine 2, neck, head, two 3-bone arms (shoulder, elbow, wrist), a 4-bone wisp chain hanging from the pelvis, the basket
rigid on spine 2, the sickle on the right hand.

**4. Parts by LOD.** LOD 0: hood with a stitched seam and a folded brim, cape split at the back for the basket straps,
individual crest leaves (5 cards), the woven basket as geometry (stakes and 3 rows), straps, sickle, finger joints,
moss tufts as 6 small cards, the wisp as a twisted tapering tube with a green shoot. LOD 1: hood and cape one skin;
crest 3 cards; basket a tapered box with the weave in the texture and a modelled rim; sickle a blade card and handle;
hands as mitts. LOD 2: hood cone, body, basket box, wisp as one tapering strip, no sickle. Loads are a hidden part
per state: 4 coal lumps (darkIron, rough) or 3 aether crystal shards (glow) sitting in the basket mouth.

**5. Materials and colour.** Bark (barkDark on the back, bark on the front), belly leafLight, moss tufts, hood and
cape team dye (40% of the top view: the hood's crown and the cape's shoulders are what the camera sees), basket wicker
(wood, straw-pale), sickle moonsilver, horn handle bone. Variation per instance: bark tone +-8%, crest leaf tint from
three leaf tints.

**6. Animation.** Speed 2.9; built 13 s. *Float* (move): one slow bob and sway per 2.4 tiles of way (about 1.2 a
second at full speed), leaning 12 degrees into the way, the wisp trailing and swinging opposite the body, the cape's
hem lagging. *Idle* (2.2 s loop): bob 0.02, looks about, adjusts a basket strap, now and then turns full round.
*Work* (at a seam, fl 64): hacks with the sickle twice and gathers with the left hand into the basket over the
shoulder (1.4 s loop); at a vent it holds both hands into the vent's vapour and the light streams into the basket.
*Carry*: same clips, the load shows. *Attack* (cd 1.3): sickle raised behind the shoulder, swung across at f 0,
recovered by 0.5 s. *Build / morph* (gives itself to a building or the Bloom): roots grow from the wisp's tip into the
ground, the body sinks into them in a swirl of green light (1.0 s), leaving the growth seed (B-series construction).
*Hit*: jolts back, crest shivers. *Death*: crumbles into leaves and motes, the hood falls empty and fades (0.9 s).

**7. Lights.** Bead of light at the wisp's tip (fey green-white, a soft pool 0.3 across on the ground, always on);
eyes (two fey points, brighter at night); aether load (aether cyan, small).

**8. Risks.** At 0.46 it is the smallest Court unit: the hood must stay big and the colour clean, or it vanishes in
grass. The floating needs its ground light and a soft contact shadow under the body; a hard shadow under nothing looks
like a bug. Dozens of Sprigs mill at a vent: offset the bob phase per instance.

## U2. Briar Archer (`archer`): core ranged, air and ground. r 0.32, inf, speed 3.0

**1. Role.** The Court's main shooter. Read: *a slim upright figure with a tall bow, a hooded cloak in team colour, a
quiver on the back*; drawing or loosing.

**2. Silhouette.** Height 0.71 (hood crown), slim: shoulders 0.17, hips 0.13; fey proportion of 8 heads (head 0.088,
long legs, inseam 0.36). Bow 0.62 long held upright in the left hand, its top limb rising above the hood when drawn.
Quiver 0.30 long on the back, slanting from the left hip to above the right shoulder, fletchings showing. Cloak to
mid-calf, split for walking. Differs from the Thornspear (long diagonal spear, crest helm, heavier shoulders), the
Oracle (robe to the ground, staff and lantern) and the Veilblade (crouched, dark, a scarf trailing).

**3. How it lives.** Fey ranger kit that someone could wear: a fitted jerkin of oiled leather with leaf-scale
lamellae laced over the chest [leafScale]; a leaf pauldron on the left (bow) shoulder only; a hooded cloak in dye,
leaf-trimmed at the hem [leafTrim]; leather bracer on the bow arm, a shooting glove on the right; belt with a pouch
and a knife; leggings and soft wrapped boots [feyBoots]. The bow [feyBow]: a yew recurve, sapwood pale on the back,
heartwood dark on the belly, horn nocks, a grip wrapped in cord, a linen string. Arrows: ash shafts with a briar thorn
for a head lashed into the split shaft, fletched with red and white feathers (the 2D art's look). Draw: three fingers
under the nock, to the corner of the mouth. Rig: `humanoid.js`, fey proportions; extra bones: bow (in the left hand),
string centre (follows the right hand while drawing, snaps back to the brace line at the loose), arrow (on the right
hand until the loose), cloak 2 x 2 chain (left/right back panels), hood tip 1.

**4. Parts by LOD.** LOD 0: head [feyHead] with ears and hair braid under the hood, lamellae as small plates, laces,
belt, pouch, knife, bracer, fletchings, separate quiver arrows (8). LOD 1: one skin for body and clothes, cloak and
hood as one cloth surface; lamellae in the texture; bow as a curved strip with a string line; quiver a tube with a
fletching card on top. LOD 2: body, cloak shell, bow strip.

**5. Materials and colour.** Leather (hide, darkened), leaf lamellae (leafDark, a little sheen), cloak and hood team
dye (35% of the top view; the hood's crown and the cloak's shoulders and back), linen shirt cuffs, yew (wood, two
tones), horn nocks (bone), fletching red/white. Skin: fey pale with a cool undertone, three tints per instance; hair
three tints (ash-blond, copper, black).

**6. Animation.** *Run* (speed 3.0, faster on the Bloom): a light, upright fey run with a short flight phase, 1.4
tiles per cycle (about 2.1 cycles a second); the bow held low in the left hand, the cloak streaming. *Idle*: weight
shifts, a glance along the bow, plucks the string, scans with a hand at the brow, ear twitch. *Attack* (cd 0.95): at f
0 the string snaps forward, the bow hand rolls a little with the follow-through; 0.05-0.30 the right hand goes back
over the shoulder to the quiver; 0.30-0.50 brings an arrow down and nocks it; 0.50-0.80 draws to the cheek; held
there (the ready frame). Against aircraft the same with the torso leaning back (aim pitch on the spine). *Patient
Hunter* (fl bit 21): after 1.9 s held at full draw the nocked arrow's head shines moonsilver; loosing it adds a flash
at the bow. *Riding the Behemoth*: a seated-in-howdah variant of idle and attack (from the knees up). *Hit*: flinch
and half step. *Death* (fey): sags to the knees, fades into rising petals and motes (0.9 s), no corpse.

**7. Lights.** None by day. Empowered arrowhead (moon, small); eyes faint fey at night.

**8. Risks.** At LOD 1 the bow is a thin line: model it 0.012 wide so it does not shimmer, and let the arrow streak
be the effect's job. The draw must not pass the string through the head or the hood.

## U3. Thornspear (`sentinel`): line holder, melee spear. r 0.34, inf, speed 2.65

**1. Role.** The Court's front line against beasts and machines. Read: *a long spear on the diagonal, a crested bark
helm, a team mantle on broad shoulders*.

**2. Silhouette.** Height 0.72 to the helm's brow, 0.78 to the tip of the thorn crest; broader than the Archer:
shoulders 0.20 with pauldrons both sides. Spear 1.20 long (longer than the fey is tall), sloped forward at 35 degrees
on the march so the point leads by 0.5; grounded upright at rest, butt by the right foot. Short mantle to the waist.
Differs from the Archer by the spear's long line, the crest and the wider shoulders; from the Stormcaller (antlers,
robe, slower) by its fitted legs and the crest's single ridge.

**3. How it lives.** Leaf-scale armour: hardened bark and leaf scales laced in overlapping rows on a leather jerkin to
the hips [leafScale, bark-hard variant], bark pauldrons, bark greaves over wrapped boots, a bark helm shaped like a
seed husk with a crest of thorns down the ridge and cheek guards, the face in shadow with fey eyes. Short mantle in dye
over the shoulders. Spear [feySpear]: an ash haft, a moonsilver leaf-shaped blade 0.16 long with a sinew-bound socket
(the 2D art's brass collar becomes moonsilver, see F5), a pennant in dye just below the blade (0.12 x 0.06, two
tails), a butt spike. Held two-handed: right hand at the butt third, left hand forward. Rig: `humanoid.js`; spear on
the right hand with the left hand IK'd to it, pennant 2-bone chain, mantle 2 bones.

**4. Parts by LOD.** LOD 0: scale rows as geometry on chest and skirt, laces, greaves' straps, crest thorns (7),
helm cheek guards, pennant with tails, spear socket binding. LOD 1: armour skin with the scales in the texture,
crest a fin of 3 thorns, spear a 6-sided haft and a two-faced blade, pennant one card. LOD 2: body, helm with crest
fin, spear line.

**5. Materials and colour.** Bark armour (bark, varnished: roughness 0.7), leaf scales (leafDark), mantle and pennant
team dye (30% from above: the mantle is a broad shoulder yoke; add a dyed sash over the scales' lower rows to reach
it), ash haft (wood pale), blade moonsilver. *Heartwood Hafts* researched: the haft turns red-brown heartwood with a
faint amber grain line, the greaves gain a second plate (one free per-instance flag, section F6).

**6. Animation.** *Run* (2.65): steady and grounded, spear sloped, 1.3 tiles per cycle. *Idle*: spear grounded,
weight on the back foot, rolls the shoulders, checks the blade, looks round. *Attack* (cd 0.80, range 1.4): from guard
(spear level at the hip, point forward), f 0 the spear driven out with a lunge of the front foot to full reach (the
point 1.30 from the centre: drive the arms and the step, not only the arms), 0.08-0.30 back to guard, 0.30-0.70 drawn
back ready (held). *Hit*: braces. *Death* (fey): drops to one knee on the grounded spear, fades into petals.

**7. Lights.** Eyes in the helm (fey, faint by day, bright at night: a pair of points under the brow is its night
signature).

**8. Risks.** The spear is long and thin: it must not clip through neighbours' bodies in a packed line (raise the
march slope rather than shorten it). The thrust must reach visibly toward the target or the range reads false.

## U4. Lumen Oracle (`oracle`): support caster. r 0.32, inf, speed 2.6

**1. Role.** Support: Thornwall, Wisp Mark, Healing Bloom. No attack. Read: *a pale robed figure to the ground, a
tall crook-staff with a lantern hanging from its hook, a team stole and capelet*.

**2. Silhouette.** Height 0.70 (cowl crown), robe a bell to the ground 0.26 across at the hem. Staff 0.95 tall in the
right hand with a hook at the top from which a hooded lantern hangs on a cord 0.08 below the hook (its glass at 0.82).
Differs from the Stormcaller (dark team robe, fur hump, antlers, forked staff) by its pale robe and the hanging light.

**3. How it lives.** A seer in a long linen robe, undyed cream, belted with a cord; a capelet over the shoulders and a
broad stole hanging to the knees front and back, both team dye, embroidered with the Court sigil in pale thread [sigil];
a pale cowl with a thin gold circlet over the brow; bare hands with silver rings. The staff [feyStaff, crook]: a
pale birch-wood staff grown into a hook, bound with gold wire under the hook. The lantern [seedLantern, lumen]: a
hooded cage of woven withy round a glass bead in which a wisp of light lives. Rig: `humanoid.js`; robe front and back
panels 2 bones each (driven by the legs' swing, they hide the feet), lantern 2-bone pendulum on the hook, stole 2 x 2.

**4. Parts by LOD.** LOD 0: cowl folds, circlet, stole fringe, embroidered sigil as texture, rings, staff hook and
wire binding, lantern cage strips. LOD 1: robe-and-cowl one skin, stole and capelet one dyed layer, staff with hook,
lantern a bead and hood. LOD 2: bell robe, cowl, staff line, lantern bead.

**5. Materials and colour.** Linen (cloth, cream, rough 0.95), team dye on capelet and stole (35% from above: the
capelet is the largest surface the camera sees), gold circlet and wire (brass recoloured pale gold), birch staff (bark
pale with dark lenticels), lantern withy and glass (glow fey).

**6. Animation.** *Walk* (2.6): a gliding walk, robe swaying, lantern swinging behind the staff's beat, 1.2 tiles a
cycle. *Idle*: looks into the lantern, raises it to see, turns it; the robe breathes. Casts (0.7 s each, the sim's
cast event names which): *Thornwall* ("wall"): staff lifted and driven down into the ground at f 0.35, briars burst
at the target (effect); *Healing Bloom* ("bloom"): both arms and the lantern raised high, a ring of blossoms opening at
her feet (effect); *Wisp Mark* ("wisp"): lantern thrust forward, a wisp leaves it (the wisp is the effect, launched
from the lantern's bone). *Death*: sinks into the robe, which settles empty and fades into petals.

**7. Lights.** The lantern: fey green-white, a soft pool 0.8 across that moves with it, strongest at night; brighter
for 0.5 s at each cast.

**8. Risks.** A robe that hides the feet must still show the walk: give the hem a clear step-swing and a little
lift. The lantern's swing must stay clear of the staff and the body at every frame.

## U5. Veilblade (`veilblade`): cloaked raider. r 0.34, inf, speed 3.2

**1. Role.** A permanently cloaked assassin that preys on workers and casters. Read (when revealed, and through the
view's cloak shimmer): *a low, crouched dark figure, two curved blades, a long team scarf streaming behind*.

**2. Silhouette.** Standing height 0.68, but it moves and fights crouched at 0.56, the torso pitched forward 30
degrees. Scarf 0.60 long streaming back from the neck, two blades 0.24 each held reverse grip along the forearms.
Differs from every other fey by the low crouch, the dark body and the long horizontal streak of the scarf.

**3. How it lives.** Dark close-fitting leathers in charcoal-violet, quilted on the torso, wrapped forearms and shins,
split-toe soft boots for silent steps; a hood and a pale moonsilver half-mask (smooth, eye slits, no mouth); the scarf
in team dye, wound twice round the neck and hood with both ends free. Two blades [feySickle, long variant]: curved
moonsilver blades with wrapped grips and no guards, carried reverse grip, edges outward. A belt with little pouches,
a cord across the chest. Rig: `humanoid.js` with a crouch offset; scarf 2 chains of 4 bones each, hood tip.

**4. Parts by LOD.** LOD 0: quilting, wraps, mask with eye slits, pouches, scarf as two twisting strips. LOD 1: body
skin, mask, scarf one strip, blades as curved cards with thickness. LOD 2: crouched body, scarf strip.

**5. Materials and colour.** Leather (hide, very dark violet-grey, rough 0.8), mask moonsilver (polished: the one
bright metal on it), team scarf (it must be 25-30% of the top view: make it wide, 0.07, and long), blades moonsilver.
The view draws it translucent with a cold shimmer on its edges (shared cloak effect, not modelled).

**6. Animation.** *Run* (3.2; Shadowdance +20%): a low prowling run, long strides near the ground, 1.6 tiles a cycle,
the scarf streaming flat. *Idle*: crouched, flipping a blade, head turning in sharp stops like a cat; occasionally
rises to full height to look. *Attack* (cd 1.5): blades drawn back (anticipation 0.15 s before), at f 0 scissored
across the front in two crossing arcs, a half spin through 0.3 s, back to the crouch, held. *Mirror Step* (cast
"blink", cooldown 18): dissolves into a swirl of violet motes at the start (0.15 s) and re-forms at the landing (0.25
s, motes converging, the scarf last). *Death*: falls forward, the mask drops, fades into violet motes.

**7. Lights.** Eye slits (violet points, night); the blink's motes (effect).

**8. Risks.** It is seen translucent most of the time: silhouette and the scarf must carry it, not texture. Keep the
blades short enough that the crouched run does not drag them through the ground.

## U6. Stormcaller (`stormcaller`): area caster (Call Lightning). r 0.36, inf, speed 2.2

**1. Role.** Calls a storm on an area; no ordinary attack. Read: *a heavy-shouldered robed druid in team colour with
a fur mantle, an antler crown, a forked staff crackling at its head*.

**2. Silhouette.** Height 0.70 to the crown of the head, antlers to 0.86, spreading 0.32 across (the widest head of
any fey). Robe in team dye to the ankles, 0.28 across the hem; a grey wolf-fur mantle humping over the shoulders.
Forked staff 0.92 tall, the two tines curling round a storm-glass. Differs from the Oracle by colour (dark team robe
vs pale), the fur hump and the antlers; from the Thornspear by the robe and staff.

**3. How it lives.** A druid of the storm: a heavy wool robe in dye, belted with a braided leather belt hung with
bone charms; a wolf-skin mantle with the head-skin at the back of the neck [furShell, short]; an antler headdress on a
hide cap (two shed stag antlers, five tines each, lashed with sinew); bare forearms painted with jagged lightning
lines in pale blue; the staff [feyStaff, forked]: a lightning-scarred ash limb, split at the top into two tines
lashed apart, holding a cloudy storm-glass crystal in which sparks crawl. Rig: `humanoid.js`; robe panels as the
Oracle's, mantle tail 1 bone, staff on the right hand.

**4. Parts by LOD.** LOD 0: antler tines as tapered tubes, lashings, fur mantle as 3 shell layers with an edge of
tip cards, charms, belt braid, staff tines and crystal facets. LOD 1: antlers as two forked strips with thickness,
fur as one shell plus an edge card row, robe one skin. LOD 2: robe bell, hump, antler fork as one card pair, staff.

**5. Materials and colour.** Robe team dye (the largest dyed area of any fey: 45% from above with the mantle grey
over the shoulders, which is fine for a caster), fur (furGrey with furPale tips), antler (bone, darker at the base),
ash staff (wood, scorched black at the fork), crystal (glass-grey, glow moon-blue inside).

**6. Animation.** *Walk* (2.2): slow and heavy, the staff planted every other step like a walking stick, 1.0 tile a
cycle. *Idle*: leans on the staff, lifts the face to the wind, sparks crawl between the tines. *Call Lightning* (cast
"call", the 1.4 s warning): 0-0.4 s staff swept up overhead in both hands, 0.4-1.4 s held aloft as arcs gather round
the antlers and the robe whips, eyes kindling; at 1.4 s (the strike) the staff is flung down toward the mark; 1.4-3.0
s the five pulses (every 0.4 s) are effects while it holds the staff out, then settles. *Death* (fey): falls to its
knees, the antlers drop, fades into petals and sparks.

**7. Lights.** Storm-glass (moon-blue, flickering, always faintly on); during the cast the glass and the eyes blaze
white-blue with a pool 1.2 across. Farsight Runes researched: a band of runes glows on the headdress (small).

**8. Risks.** The antlers' spread is the identity and must survive LOD 2; keep them out of the staff's path in the
cast. Do not make the robe the same hue as the Oracle's stole in every team colour: the Oracle's cream robe must
dominate hers.

## U7. Thornweaver (`thornweaver`): crowd control (Grasping Roots, Blight; thorn shot). r 0.50, med, speed 2.1

**1. Role.** An ancient sentient spider, the Court's late caster: roots enemies in an area, poisons them, flings
thorns at ground and air (range 6). Read: *eight bent legs round a big bark-plated abdomen with a glowing team
hourglass, a web strung between the raised forelegs*.

**2. Silhouette.** Leg span 1.10 across (fits 1.1 r), body length 0.80 (chelicerae to spinnerets). Cephalothorax 0.30
long, 0.26 wide, top at 0.30; abdomen 0.46 long, 0.38 wide, 0.30 tall, its top at 0.48 (the highest point but the
knees and the raised forelegs). Leg knees (the femur-patella joints) peak at 0.50, feet planted in a ring of radius
0.50. Forelegs (pair 1) raised to 0.70 holding the web between their tips (a 0.3 x 0.25 web, see-through). The only
eight-legged Court kind: nothing else has a ring of knees.

**3. How it lives.** Real spider anatomy (an orb-weaver's, scaled up and made ancient): prosoma with the eight legs on
coxae round its edge, a carapace shield; eight eyes in two rows (two big medial eyes forward), pedipalps, chelicerae
with folded fangs under the face; a narrow pedicel to the opisthosoma; spinnerets at the rear with silk threads
trailing. Each leg: coxa, trochanter, femur, patella, tibia, metatarsus, tarsus with two claws; the knee is high and
the foot far out. The carapace and the abdomen's top are bark plates (old, cracked, lichened), the leg segments
dark chitin with bark grain, moss cushions on some knees and a few ferns on the abdomen's back: it is old enough for
things to grow on it. A thread of team dye is wound round two segments of each leg, and the abdomen's top carries a
folium (the leaf-shaped band real orb-weavers have) in team dye with a glowing hourglass sigil in the middle. Gait:
the alternating tetrapod of real spiders (L1 R2 L3 R4, then the others), but with the forelegs raised for the web,
it walks on six (pairs 2-4) in an alternating tripod; the forelegs reach down only in the run. Rig: `crawler.js`
with 8 legs of 4 bones (femur, patella+tibia, metatarsus, tarsus; coxa fixed), body 2 bones (prosoma, abdomen on
the pedicel), chelicerae 2, pedipalps 2 x 2, web 4 corner bones on the foreleg tips, spinneret thread 3-bone chain.

**4. Parts by LOD.** LOD 0: leg segments as tapered tubes with joint knuckles, setae as hair cards along the tibiae
(a fringe on each, 2 cards), eyes as 8 domes, fangs, plates on the abdomen as geometry with ferns (3 cards) and moss
cushions, the web as a strand mesh (radial and spiral strands, emissive). LOD 1: legs as 6-sided tubes, eyes as a
painted glow patch with 2 domes, abdomen one shape with plates in the texture, web a single alpha card. LOD 2:
abdomen and prosoma, legs as 8 bent strips, no web.

**5. Materials and colour.** Bark plates (bark with lichen spots), chitin (barkDark, rough 0.6: slight sheen only on
the joints), moss, team folium and leg threads (30% from above: the abdomen is the biggest surface seen; make the
folium cover half its top), hourglass glow in team-tinted light, eyes pale fey green, silk pale (glow, faint).

**6. Animation.** *Walk* (2.1): tripod gait on six legs, the body steady and low, a small sway of the abdomen, 0.7
tiles a cycle (3 steps a second per tripod); the forelegs keep the web up and sway. *Idle*: slow; adjusts the web,
taps a foreleg, the abdomen pulses with breath, palps groom the fangs. *Attack* (thorn, cd 1.5): 0.6 s before, the web
brightens as power gathers; at f 0 it flares and thorns are flung from it (the muzzle is the web's centre). *Grasping
Roots* (cast "roots"): rears on the back legs, forelegs spread, the web blazes green (0.8 s). *Blight* (cast
"blight"): crouches, the abdomen glows violet-brown, spores puff from the spinnerets (0.8 s). *Hit*: legs draw in a
little. *Death*: legs curl in under the body (the real death curl), it settles and fades into motes (1.2 s).

**7. Lights.** Eyes (fey green, the brightest point at night), hourglass (team-tinted, pulsing slowly), web strands
(fey, brighter as it gathers). Heartwood Sap researched: the hourglass pulses faster.

**8. Risks.** Spider legs in a crowd: 8 x 4 bones and IK in a baked clip is fine, but the feet must not slide; tie the
tripod to `meta.stride`. Avoid a "toy" look: no shiny chitin, plenty of grime and growth on it. Some players dislike
spiders: keep it old and dignified (slow, deliberate motion), not twitchy.

## U8. Dire Wolf (`wolf`): fast pack raider (bite). r 0.40, med, speed 4.4 (two per charge)

**1. Role.** Cheap, fast and fragile raiders that hunt in pairs. Read: *a lean grey wolf with team war-paint stripes
across the back and a team collar with streamers*, galloping low.

**2. Silhouette.** 0.85 nose to rump, 0.48 at the shoulder (withers), tail 0.32 more (hanging at rest, out behind at
the gallop), head 0.20 long, chest 0.14 wide, depth of chest 0.22 (brisket at elbow height, 0.26). Long legs, the
body a narrow deep wedge, waist tucked up behind the ribs. Differs from the Boar (heavier, lower, wedge head, plates
and quills, smaller tail), from the Spitter (squat and wide) by its height and leanness.

**3. How it lives.** Real wolf anatomy (DESIGN.md's figures): digitigrade, the elbow tucked against the brisket, the
hock high (0.17), long pasterns; narrow keel-like chest, high withers just over the croup, a straight back, a long
muzzle with a strong stop, erect triangular ears. The coat is the identity: agouti grey with a pale ruff from the
throat to the chest and behind the cheeks, a dark saddle down the spine to the tail, pale legs and belly, dark tail
tip, dark rims on the ears. The coat lies along the body from the nose back; the ruff stands out and down; hackles
along the neck rise in the attack. War paint (team): three chevrons over the loin, claw marks on each shoulder, a
blaze down the face, two bands on the tail; a braided bark collar with two team cloth streamers and a fey seed bead.
How the coat must be built (the first wolf was "smooth and plastic"): the body is a skinned surface carrying a
painted fur flow (`furB` bump and a flow-aligned colour map with darker tips), the silhouette is broken by
[furShell] cards skinned with the body: ruff (3 shell layers stepping out and down, tip cards on the outer edge),
cheek tufts, hackles (a row of 6 short cards along the neck crest), the tail brush (4 crossed cards along the tail
bones), feathering at the back of the forelegs and the breeches of the thighs, a belly fringe. Rough 0.95, no
specular highlight, a faint sheen at grazing angles. Rig: `quadruped.js`, digitigrade canid proportions: spine 3,
neck 2, head, jaw, ears 2 x 1, tail 4, forelimb (scapula, humerus, radius, metacarpus, paw), hindlimb (femur, tibia,
metatarsus, paw), streamers 2 x 2.

**4. Parts by LOD.** LOD 0: as above, about 6,000 tris; teeth and tongue in the open jaw, whiskers no (paint them).
LOD 1 (2,500, the one that matters): body skin 1,200, fur cards: ruff 2 layers, hackles, tail brush 3 cards, breeches;
collar and streamers 150. LOD 2: body 400, ruff 1 card ring, tail 1 card, streamers 1.

**5. Materials and colour.** Fur (furGrey, furPale ruff and legs, furDark saddle), nose and lips black, eyes amber
with a fey rim, claws dark horn; team war paint and streamers (30% from above: the chevrons must run across the
whole back, 0.04 wide, so the paint reads as bands from the camera, as the demo's did), bark collar. Per instance:
coat tone (grey, grey-brown, pale grey) and paint pattern offset.

**6. Animation.** The wolf's travel gait is the trot, its fast gait the rotary gallop. *Gallop* (speed 4.4, Pack
Instinct +15%): rotary gallop with two suspension phases (gathered after the hind push, extended after the fore
push), the spine flexing and extending through 20 degrees, the head steady and low, ears back, tail out level;
1.7 tiles per cycle (2.6 cycles a second). *Trot* (when slowed in a crowd, below 2.2): diagonal pairs, the back level,
the head low, 1.0 tile a cycle. *Idle*: breathing (ribs and flanks), sniffing the ground, ear flicks, head turns to
sounds, a shake, a stretch now and then; after 8 s of idle it sits on its haunches (and stands up when ordered).
*Attack* (bite, cd 0.6): a crouch (0.15 s before), lunge, jaws snap shut at f 0 (the teeth glint), it jerks its head
back and gathers to spring again (held). *Hit*: flinch sideways with a lowered head. *Death*: tumbles onto its side
in the direction of travel, legs folding, a last breath; the body stays 1.6 s.

**7. Lights.** Eyes: amber with a fey green rim, faint by day, strong at night (the tapetum shine of a real wolf: a
point of light either side of the muzzle when facing the camera). Fey seed on the collar, small.

**8. Risks.** The owner's three complaints: too big (keep 0.85 / 0.48), stiff (the spine must flex, the head must
stay steady while the body bobs, ears and tail lag), plastic (no smooth shells, no shine, break every edge). Two wolves
per charge and fast: many on screen, so LOD 1 is the budget to respect.

## U9. Thornback Boar (`boar`): armoured charger (gore). r 0.48, med, speed 3.2

**1. Role.** The Court's early heavy front line: shrugs off small arms, gores, and charges (Thundering Charge). Read:
*a low, heavy, wedge-headed boar with a shield of bark plates bristling with pale quills over the shoulders, tusks,
a team saddle-cloth over the loin*.

**2. Silhouette.** 1.00 nose to rump (fits 1.1 r = 0.53 either side), 0.56 at the shoulder (the hump), 0.44 at the
croup: the body slopes down to the back. Quills rise from the shoulder shield to 0.70. Width 0.36 at the shoulders.
Short legs (elbow at 0.24), big wedge head 0.30 long carried low, tusks curling up 0.08 past the lips. Short tail
with a tuft. Differs from the Wolf by its mass, the forward-heavy wedge and the quill crest; from the Behemoth by size
and the absence of a shell.

**3. How it lives.** A wild boar's real build: massive forequarters and neck, a shoulder "shield" of thick skin (real
boars have it; here it is grown into overlapping bark plates, five rows from behind the ears to mid-back), a mane of
stiff bristles along the spine (here pale thorn-quills, 0.10-0.14 long, set in the plate joints and lying back when
calm, rising when it charges), a long wedge head with a flat disc snout, small eyes, upright ears, lower tusks
curving up and out, whetted against the upper ones. Coat: coarse dark bristle (bump and colour flow, black on the
crest, grizzled brown on the flanks, paler snout). The saddle-cloth: a felted team dye cloth over the loin, behind
the plates, with a cream fringe, held by a girth strap of braided bark fibre; plus team paint along the plates'
edges. Rig: `quadruped.js`, suid proportions (short legs, unguligrade on two hoof-toes with dewclaws): spine 3, neck,
head, jaw, ears, tail 2, quill crest 3 bones (raise / lower the quill field), saddle-cloth fringe 2.

**4. Parts by LOD.** LOD 0: each plate geometry with a lip, 30 quills, tusks, hoof cleft and dewclaws, fringe tassels,
bristle cards along the belly and the mane at the neck. LOD 1: the shield a sculpted shell with plate edges, quills as
12 cross cards (2 tris each side), cloth as a draped layer, bristle edge cards on the crest. LOD 2: body, shield, a
quill fin, cloth.

**5. Materials and colour.** Hide (hide, dark grizzled), plates (bark, varnished darker, the edge painted team),
quills (bone, dark tips), tusks (bone, yellowed), hooves dark horn; team saddle-cloth and plate edges (30% from above).

**6. Animation.** *Trot* (3.2): diagonal pairs, short quick steps, the head bobbing a little, 1.2 tiles a cycle (2.7 a
second). *Charge* (fl bit 18, double speed, Thundering Charge): head low, quills raised, a flat-out transverse gallop
2.0 tiles a cycle, dirt kicked up behind. *Idle*: roots the snout in the ground (two pushes), snorts (the flanks jump),
tail swishes, ear flicks, shakes the head. *Attack* (gore, cd 1.2): head lowered 0.2 s before, at f 0 the tusks rip
upward and sideways in a toss, 0.4 s recover, held head-low. *Hit*: braces, a grunt toss. *Death*: falls on its side,
legs kicking once, the quills flatten.

**7. Lights.** None (a beast); eyes only a faint wet glint at night.

**8. Risks.** The plates over the shoulder must bend with the neck and the spine without opening gaps: bind each row
to a different blend of neck and spine bones. The quills must not look like a hedgehog's: they are few, long and
lying back.

## U10. Bog Spitter (`spitter`): ranged anti-air and anti-armour beast (acid). r 0.42, med, speed 2.4

**1. Role.** A giant marsh toad that spits acid at ground and air. Read: *a squat, wide, warty toad with a glowing
green acid bladder between its shoulders and team chevrons down its back*.

**2. Silhouette.** 0.80 long sitting (snout to rump), 0.62 wide (the hips spread), head up at 0.42 sitting, back at
0.34; the broad flat head 0.40 wide, as wide as the body. Hind legs folded beside the body (the knees out to 0.46 from
the centre, within 1.1 r). The widest, flattest Court beast; differs from the Boar and the Wolf by its sprawl and from
the Behemoth by size and no shell.

**3. How it lives.** A real toad's build: a broad, flat skull with bony crests over the eyes, big bulging eyes with
horizontal pupils and a golden iris, large parotoid glands behind the eyes (in real toads the poison glands; here
swollen with acid and joined by a translucent dorsal acid bladder between the shoulders, 0.20 x 0.16, veined, glowing
green); a wide mouth line, a throat (gular) pouch that pumps with breathing; dry warty skin, the warts bigger on the
back; short forelimbs with four toes turned inward; powerful hind legs folded in a Z when sitting, webbed toes. Team
war paint: broad chevrons down the back and a stripe along each flank (painted earth pigment, a little flaked); a
woven reed girth band behind the forelegs with a team cloth knot. Rig: `quadruped.js` with the sprawl option
(humerus and femur abducted 60 degrees, elbows and knees out), body 2 bones, head, jaw, throat sac (scale bone),
bladder (scale bone), eyes 2 (retract on a swallow), hind legs 4 bones (femur, tibiofibula, tarsus, foot).

**4. Parts by LOD.** LOD 0: warts as geometry on the back (displaced surface), toes, eyelids, bladder with veins,
tongue for the idle flick. LOD 1: warts as normal/bump in the texture with displaced silhouette bumps on the back, toes
merged in 3, bladder a glowing dome. LOD 2: body, folded legs as lumps, bladder.

**5. Materials and colour.** Skin (hide, mottled olive and bog-brown, belly pale yellow-grey; roughness 0.7 with a
faint wet sheen only near the mouth and the eyes), warts darker, eyes golden; team chevrons and flank stripes (30% from
above: the chevrons cross the whole back); bladder translucent green (glow fey-acid). Venom Glands researched: the acid
turns yellow-green with violet veins (one free per-instance flag).

**6. Animation.** Toads walk and hop. *Move* (2.4): a chain of low hops, 0.9 tiles per hop (just over a body length),
2.7 a second; the hind legs thrust and extend fully, the forelegs catch the landing, the body rises 0.12. Below 1.2
tiles/s it walks (a slow lateral-sequence crawl, 0.4 tiles a cycle). *Idle*: the throat pumps (2 Hz flutter), blinks,
shifts its feet, a tongue flick at a passing fly (once in 6 s), the bladder's light breathes. *Attack* (acid, cd 1.15):
at f 0 the head lifts, the mouth gapes and the glob leaves it (muzzle at the mouth) in a spray of drops; 0.2-1.0 s the
throat swells and the bladder brightens as the next glob is worked up (the held frame: throat full, bladder bright).
Against air the head tilts up 35 degrees. *Hit*: squats flat. *Death*: rolls onto its back, legs splayed, the bladder
bursting in a green splash (effect), the light dying.

**7. Lights.** Bladder (acid green, a pool 0.5 across at night), parotoids (faint), eyes golden glint.

**8. Risks.** The hop is fast for a toad at game speed; keep it low and long, not bouncy. The sprawled legs must keep
their feet planted between hops.

## U11. Mossback Behemoth (`behemoth`): capital beast (stomp; Bark Ward; carries 2 Archers). r 1.15, large, speed 1.7

**1. Role.** The Court's living tank and siege beast: splash blows, Stomp, Bark Ward, regenerates on Bloom, carries
two Archers in a howdah. Read: *a hill of moss on legs: a domed mossy shell, a horned head on a thick neck, a team
howdah on top*.

**2. Silhouette.** Shell 2.0 long, 1.60 wide, its crown at 1.30; head and neck reach 0.45 past the shell's front
(head 0.40 long), tail 0.25 past the back: 2.50 overall, all within 1.1 r except the head's tip. Legs at the shell's
four corners, columns 0.26 thick, feet 0.32 wide. Howdah on the crown: a platform 0.70 x 0.55 with rails to 1.62 and a
pennant pole to 2.0. The biggest ground beast; its domed shell and howdah are unlike anything else.

**3. How it lives.** A giant tortoise's build (the Galapagos tortoise: domed carapace, elephantine legs, a long
neck) with a horned beast's head. Carapace of hexagonal scutes (a vertebral row, two costal rows, marginal scutes
round the rim, each with growth rings), grown over with moss cushions, ferns, a few heather tufts and two saplings,
moss hanging in curtains off the rim; it is so old the forest grows on it. Plastron (underside) pale and flat, hidden.
Legs: columnar, covered in big overlapping scales, five blunt toenails; the forelegs flattened and armoured on the
front. Neck: thick, folds of hide, retractable a little; head: a beaked snout (like a snapping turtle's), small dark
eyes, two horns sweeping forward from the brow, war paint in team on the brow and down the snout. The howdah: a
lashed platform of poles and woven withy on a felt pad, held by girth ropes running round the shell's rim to pegs
grown into the marginal scutes, a team caparison cloth over the crown hanging to the costal scutes with tassels,
corner posts and a rail, a team pennant on a pole. Bark Ward: plates of living bark grow over the head, neck and
legs for 2 s (a separate skinned layer that scales up from zero and back). Rig: `quadruped.js`, graviportal
proportions (straight columnar legs, short pasterns, an amble, no trot): spine 2 (the shell rigid on them), neck 3,
head, jaw, tail 2, howdah rigid, two rider seats (attach points for the Archers' seated clips), pennant 2.

**4. Parts by LOD.** LOD 0: scutes as raised plates with rings, moss as displaced cushions plus 40 fern and heather
cards, saplings, curtains of hanging moss (cards), leg scales as geometry, howdah poles, lashings, tassels. LOD 1:
shell as one sculpted dome with scute edges, moss cushions as low lumps, 12 fern cards, hanging moss 6 cards, legs
smooth with scale texture, howdah platform, posts, cloth. LOD 2: dome, legs, head, howdah box, cloth.

**5. Materials and colour.** Scutes (bark/horn: hide darkened, rough 0.85), moss (moss, two greens), ferns (leaf), skin
(hide, grey-olive), horns (bone, dark at the base), beak (horn); team: caparison, pennant, war paint, and team-blossomed
heather tufts across the moss [blossom] (together 30% of the top view: the caparison covers the crown's middle third,
the blossom patches scatter over the rest). Regenerating on Bloom: the moss brightens (a per-instance parameter).

**6. Animation.** *Walk* (1.7): a slow lateral-sequence amble on pillar legs (each foot lifted, swung and planted
flat), the shell rolling 3 degrees side to side, the head swinging low; 1.7 tiles a cycle (1.0 a second). *Idle*:
chews, lifts and lowers the head, blinks slowly, shifts weight from side to side, the moss curtains sway. *Attack*
(stomp, cd 1.8, splash): the forequarters rise (the shell tilting back 12 degrees, forelegs lifted 0.35) and are held
there as the ready frame, slam down at f 0 (dust ring, clods: effect), settle 0.5 s. *Stomp* ability (cast "stomp",
cooldown 15): the same blow, higher (0.55) and harder, the head thrown up. *Bark Ward*: bark plates grow over it in
0.3 s, crack off at 2 s. *Hit*: barely moves; a head toss. *Death*: sinks onto its belly (legs folding outward), rolls
10 degrees, the moss greys; the archers fade out of the howdah.

**7. Lights.** Small: fey motes rising from the moss when regenerating; the howdah may hang one [seedLantern].

**8. Risks.** Riders must sit in the howdah at every frame of the amble and the stomp (their seats are bones of the
howdah). The legs must look like they carry 720 hp of weight: wide feet, no tiptoe. The shell must read as alive
(moss, plants), not as a rock.

## U12. Glimmerwing (`glimmerwing`): air siege (glimmer, lobbed witchfire). r 0.85, med, speed 2.0

**1. Role.** A great moth that lobs witchfire at ground targets and buildings from range 9; slow, frail, cannot hit
air. Read: *the broadest slow wings in the air, banded in team colour with glowing eye-spots, long trailing hindwing
tails, a green glow under its head*.

**2. Silhouette.** Wingspan 2.10 (forewing 0.95 long each side), body 0.55 long (head to abdomen tip), thorax 0.16
thick; hindwing tails trailing 0.40 behind the body (the luna moth's long tails: its silhouette signature from above
and against the sky). Feathered antennae 0.20 long sweeping forward-up. Flies at 1.7 (proposal for actors.js). Unlike
the Roc and the Owl (feathered, a head and a tail) it is all wing, four broad overlapping panels; unlike the Swarm it
is one big thing.

**3. How it lives.** A giant silk moth (Saturniidae: the luna, atlas and polyphemus moths): a stout furred body, a
cream ruff behind the head, a thorax of dense pile, a ringed abdomen; two pairs of broad wings that overlap and beat
together (no hook-and-eye coupling; the hindwing's base lies under the forewing), covered in scales (dusty, matte,
never shiny); bipectinate (feather-like) antennae; big dark compound eyes; no working mouth. Pattern: dusky violet
ground, a band of team dye across each forewing and the hindwing's margin (dyed scales, a little faded at the edge),
an eye-spot on each wing (a glowing ring with a dark pupil: real polyphemus moths flash these), pale fringes on the
wing edges, a darker vein lattice. The witchfire sac: a silk pouch (its own cocoon silk, woven by the fey) held in the
two front pairs of legs below the head, in which green witchfire churns. Moth legs are weak, so the pouch is light,
slung on a silk cord round the thorax as well as held. Rig: `winged.js`, insect option (four wing bones per side
pair: forewing root, forewing mid, hindwing root, hindwing mid; one beat drives both with the hindwing lagging 0.05 of
a cycle), body 3 (thorax, abdomen 2), head, antennae 2 x 2, legs: front pair 2 x 2 holding the sac, sac bone, tails 2
x 2 (lagging chains).

**4. Parts by LOD.** LOD 0: wings as subdivided surfaces with a scalloped fringe (alpha), vein relief in the normal
map, fur on the thorax as 2 shell layers with edge cards, antennae as feather cards (each a rachis with combs), legs
3 pairs, the sac with silk strands. LOD 1: each wing 1 bending surface of 12 quads (alpha fringe), body with one fur
shell, antennae as 2 cards, the sac a glowing ball with a cord. LOD 2: four wing quads with the painted pattern, body
spindle, sac glow sprite.

**5. Materials and colour.** Wings (a scale texture: matte, fine noise, violet-grey ground, cream fringe), team bands
(35% of the top view: the forewings' bands are the biggest dyed surfaces in the Court's air), eye-spots (emissive
rings in fey moon-blue), body fur (furPale cream rings on furDark), witchfire (glow, witch-green).

**6. Animation.** *Fly* (2.0): slow, deep, heavy beats (1.2 a second; the wing tips travel 100 degrees), the body
rising on each downstroke and dipping on the upstroke, the tails trailing in an S, an occasional glide of half a
second with the wings held level. *Hover / idle*: the same beat, slower, the body bobbing and the tails swinging.
*Attack* (cd 3.2): 0-0.5 s rears (body pitched up 25 degrees) with a big downstroke, the sac flares at f 0 as the shot
leaves it (the muzzle is the sac), the beat calms over 0.6 s, the sac slowly refills and brightens to the held frame.
*Hit*: a stalled flutter, the body dropping 0.1. *Death*: spirals down, the wings crumpling and dissolving into motes of
light from the edges inward; falls 1.7 over 1.4 s.

**7. Lights.** Eye-spots (moon-blue, faint by day, bright at night: four lit rings are its night signature), the sac
(witch-green, a pool on the ground 1.0 across under it at night).

**8. Risks.** Thin wing surfaces seen edge-on at the top of the beat: give them a little thickness at the leading edge
and a darker underside so they never vanish. Wing beats and the four-panel overlap must not let the hindwing pass
through the forewing at any frame.

## U13. Stinger Swarm (`swarm`): air raider, ground only (sting, ignores armour). r 0.40, med, speed 4.4

**1. Role.** A cheap, fast cloud of giant hornets that stings ground targets through any armour. Read: *a buzzing knot
of amber-and-black hornets with team-tinted wing blurs*, low over the ground.

**2. Silhouette.** A cloud 0.80 across and 0.45 tall, centred at 1.05 above the ground (the lowest flier). Nine
hornets, each 0.16 long (a crow-sized hornet: giant, but small enough that nine make a cloud), wingspan 0.20. The cloud
changes shape: a loose ball when idle, a stream of hornets strung out 1.2 long behind the leaders when moving, a
lunging spear when striking. Nothing else is many small things.

**3. How it lives.** Real hornet anatomy (Vespa): a head with big kidney-shaped compound eyes, three ocelli, strong
mandibles, elbowed antennae; a thorax (mesosoma) with three pairs of legs and two pairs of membranous wings (the pair
hooked together in flight); a narrow waist (petiole) and a banded gaster (amber and black, the stinger at the tip).
Each wears a dyed band round the gaster (team), and the wing blur is drawn as two translucent discs per hornet tinted
toward team colour, which is what gives the cloud its colour from above. Rig: `winged.js`, swarm option: one bone per
hornet (9) with position and facing from the baked clip, the wing blur discs scaling with each hornet; no bones within
a hornet below LOD 0 (at LOD 0 a gaster bone curls the stinger forward in the strike).

**4. Parts by LOD.** LOD 0: each hornet 300 tris (head, thorax, gaster segments, legs as lines, wing blur discs plus two
membrane wing cards visible at rest). LOD 1: each hornet 160 (head, thorax, gaster, two blur cards), 9 hornets.
LOD 2: 6 hornets of 40 tris each (a body spindle and one blur card) plus a faint haze card for the cloud.

**5. Materials and colour.** Chitin amber (copper recoloured amber, rough 0.45: the one sleek, slightly glossy creature
of the Court, as real hornets are), black bands, eyes dark brown; team dyed gaster band and the wing-blur tint (25-30%
of the cloud's area from above). A faint haze card in team colour at LOD 1 and 2 under the cloud (alpha 0.15).

**6. Animation.** All clips are cloud choreography baked per hornet. *Idle* (hover): hornets circle the centre on
tilted orbits (2 to 3 s a lap, each at its own phase), darting in short straight bursts and hanging still between
them, as real hornets do; never a smooth merry-go-round. *Move* (4.4): the cloud strings out behind three leaders,
the rest weaving to keep up, each hornet pitched forward. *Attack* (sting, cd 0.5): half the hornets (alternating
halves each attack) dart forward and down at the target, stinging at f 0 (gaster curled under), and swirl back by
0.4 s. *Hit*: one hornet tumbles and rejoins. *Death*: the hornets scatter outward and drop, spinning, to the ground
(1.0 s).

**7. Lights.** None. (The buzz is a sound.)

**8. Risks.** Nine bones per instance is cheap, but the cloud's choreography is the whole look: it must not loop
visibly (make the idle loop 6 s with non-repeating orbits). The hornets are small: shape and colour must read through
the motion, so keep their bodies chunky and the bands broad.

## U14. Roc (`roc`): air superiority, diving raider (talon). r 0.70, med, speed 4.2

**1. Role.** A huge fast raptor: tears aircraft apart in a brawl, rakes ground targets only in diving passes. Read:
*a great eagle with a white head, broad brown wings with a team war-band and fingered tips*, in a dive with talons
forward.

**2. Silhouette.** Wingspan 3.00, body 1.30 beak to tail tip (head 0.22, tail 0.40, fanned to 0.45 wide), body 0.30
wide. Broad rectangular wings with seven long separated primaries ("fingers") at each tip: the eagle signature. Cruise
height 1.45 (proposal), diving down to 0.4 over its target. Unlike the Owl (round head, short tail, rounded wings, no
fingers) and the Dragon (bat wings, long neck and tail, far bigger).

**3. How it lives.** An eagle's anatomy (a sea eagle's white head on a golden eagle's frame): a hooked yellow beak, a
heavy brow over amber eyes, the head and neck white; the body and wing coverts dark brown, the flight feathers darker
with grey bars; feathered "trousers" to the tarsus and bare yellow feet with four great black talons (three forward,
one back). Wing structure as a real bird's: humerus, forearm, hand; the primaries on the hand (10, the outer 7
separated at the tips), secondaries along the forearm, the alula at the wrist, coverts in rows over the bases. War
regalia (team): a dyed war-band across the coverts of each wing (the middle third of the span), a dyed band across
the tail, a braid of war-plumes tied behind the head with a team cord, a team ribbon round each ankle. Rig:
`winged.js`, bird option: body, neck 2, head, beak (gape), tail fan (spread and pitch), each wing: humerus, forearm,
hand, primaries fan (spread), alula; legs: thigh, tarsus, foot grip (open/closed).

**4. Parts by LOD.** Feathers as layered card groups [featherGroups], not a smooth wing. LOD 0: 10 primary cards per
wing, a secondaries strip of 12 overlapping cards, 3 rows of covert strips, the alula, tail fan of 12 cards, body
contour feather shell with edge cards at the breast and the trousers, talons as geometry. LOD 1: 7 primary cards per
wing (the fingers must survive), secondaries one card strip with a feathered trailing edge (alpha), coverts painted
on one surface, tail fan of 5 cards, body skin with 1 edge-card shell. LOD 2: wing as 2 panels with the fingers in
an alpha edge, tail one card, body.

**5. Materials and colour.** Feathers (a feather texture: barbs and rachis in the normal map, matte, dark brown with a
paler edge to each covert, grey-barred primaries), head white (bone-white, never pure), beak and feet yellow (horn),
talons black; team war-bands on the wings and tail (30% of the top view).

**6. Animation.** *Fly* (4.2): powerful slow beats (1.4 a second, wings sweeping 90 degrees) alternating with long
glides on flat wings with the fingers spread and curling upward; the tail twists and fans to steer. It turns in
banked arcs (glide turn 2.4 rad/s), the bank up to 35 degrees. *Dive pass* (fl bit 18, variant "d", against ground):
wings swept back and half folded (a stoop), body stretched, then 0.3 s before the target the wings flare, the feet
swing forward with talons wide (f 0 the rake), and it pulls up with big beats; circles back for the next pass. *Air
brawl* (against aircraft, cd 2.0): hangs on fast flaring beats, body upright, talons thrown forward to rake at f 0.
*Idle* (hovering in place): slow circling glide over the spot, never a stationary hover. *Hit*: a jolt, feathers fly
(effect). *Death*: folds and tumbles out of the sky, wings flailing, 1.2 s.

**7. Lights.** None but the eyes' glint at night.

**8. Risks.** The fingered tips are its identity at the game camera; they must survive LOD 1. Banking must turn the
whole body, not just the wings. Feather cards at grazing view must not flicker (fade by angle).

## U15. Dusk Owl (`duskowl`): air transport (8 supply) and detector; Veil. r 0.70, med, speed 3.4

**1. Role.** Carries up to 8 supply of troops, sees cloaked units, can turn invisible for 3 s. Read: *a round-headed,
tufted great owl with huge amber eyes, broad rounded grey-violet wings, a team harness slinging wicker panniers*.

**2. Silhouette.** Wingspan 2.60, body 0.95 long (owls are stubby: tail 0.22), body 0.42 wide (the plumage makes it
look stout), head 0.30 across, round, with two ear tufts. Wings broad and round-tipped, no separated fingers. Two
wicker panniers 0.30 long x 0.20 deep hang side by side under the belly behind the feet. Cruise height 1.55
(proposal). Unlike the Roc (white head, long tail, fingered wings) and the Glimmerwing (insect).

**3. How it lives.** A great owl's anatomy (the Eurasian eagle-owl): a big round head with a flat facial disc rimmed
in dark feathers, ear tufts, huge forward eyes with amber irises (the detector: they glow), a small hooked beak hidden
in the facial feathers; dense soft plumage mottled grey-violet with dark bars (a moth-like, velvety surface); broad
rounded wings with a comb-like serrated leading edge on the outer primary and a soft fringe on the trailing edge (the
real features of silent flight); feathered legs to the toes, dark talons. The harness: a braided breast-collar and a
girth band behind the wings in team dye, from which the two panniers hang by short straps on either side of the keel,
close under the body so the wings' downstroke clears them; heads of passengers (fey or beast ears) show over the
rims, up to 4 (one per 2 supply). Rig: `winged.js`, bird option (as the Roc, plus head turn 180 degrees and facial
disc), panniers 2 bones (swing), passenger heads as 4 hideable attachments.

**4. Parts by LOD.** LOD 0: as the Roc's feather groups but with rounded outer primaries and a velvety surface;
facial disc as a dish with a rim of short cards; ear tufts as 3 cards each; panniers woven geometry; passenger heads.
LOD 1: 5 primary cards per wing (rounded), coverts and secondaries in one surface with an alpha fringe, face disc and
eyes, tufts 1 card each, panniers boxes with a weave texture. LOD 2: wings 2 panels, body, head, panniers as one box.

**5. Materials and colour.** Feathers (grey-violet ground, dark bars, cream belly with streaks), eyes amber (glow),
beak dark horn; team: harness, pannier rims, a dyed band across each wing's coverts (30% from above: the wings' bands
carry most of it). Veil (fl bit 16): the view draws it translucent with mist wisps (shared cloak effect).

**6. Animation.** *Fly* (3.4): slow, deep, silent beats (1.0 a second) broken by glides, the head held dead level
and steady while the body moves (owls stabilise their heads). *Idle* (hovering in place): slow circling glides, the
head turning far round to look. *Load / unload*: lands is not needed (the sim loads in the air); the panniers sway and
the heads appear or vanish with a small puff of feathers. *Veil* (3 s, cooldown 25): wisps of mist peel off the wings.
*Hit*: a jolt, a puff of down. *Death*: falls with the wings half open, 1.2 s.

**7. Lights.** Eyes (amber, the detector: always faintly lit, strong at night, a pair of lamps); a [seedLantern] on
the harness at the breast, small.

**8. Risks.** The cargo is a fiction: 8 supply in two panniers. Keep the panniers big enough to look plausible (and
the heads small). If the panniers look wrong under a bird, the alternative is one woven gondola held in the talons
(see F7); decide once and keep it.

## U16. Elder Dragon (`dragon`): the Court's boss. r 1.10, large (boss: ask the lead for 1.5x), speed 3.1 air / 1.7 landed

**1. Role.** The biggest thing in the air: fire at ground and air with splash, an aura that quickens allies, Inferno
Sweep; landed, a heavy fire breath and Roar. Read: *a vast dark dragon with team-coloured wing membranes and a team
sail down its back*; in the air or on four legs with folded wings.

**2. Silhouette.** Wingspan 5.20 (the owner approved "about five and a half tiles" for the recently enlarged 2D art;
5.2 keeps it under the Dreadnought's length plus a little), nose to tail tip 4.60: head 0.60, neck 1.00, torso (chest
to hips) 1.50, tail 1.50 to a two-lobed spade 0.35 wide. Torso 0.70 wide at the chest. Landed: shoulder height 1.00,
head raised to 1.80 on the S of the neck, wings folded along the flanks to 1.70. The torso fits the radius; the neck,
tail and wings reach past it, as wings and tails may. In the air at 2.0 (proposal). Unlike the Roc (feathered, short
neck), unlike everything.

**3. How it lives.** Six limbs, so the anatomy must explain itself: the wings are a third pair on a deep keel of chest
muscle (like a bird's) above the forelegs' shoulders, the wing roots just behind the withers. Wing: a bat's (a long
arm, forearm and four long fingers with the membrane between them in panels, a scalloped trailing edge, a hooked claw
on the thumb at the wrist), the membrane reaching from the last finger down to the flank in front of the hind legs.
Head: long, two pairs of horns swept back (the great pair 0.45 long, the lesser 0.25), a nose horn, brow ridges over
ember eyes, cheek frills (membrane on horn spines), a hinged jaw with rows of teeth and smoke curling from the
nostrils. Scales: smoke-dark on top (warmed toward team colour: team darkened 60%), big transverse belly plates paler,
small scales on the joints, larger ridged scales on the back; a sail of membrane in team dye between horn-spines from
the crown down the back and half the tail. Legs: forelegs strong with clawed hands, hind legs digitigrade with three
great toes forward and a dewclaw; in flight the hind legs trail and the forelegs tuck. Rig: `winged.js` dragon option
plus `quadruped.js` for the landed gait on the same skeleton: spine 5, neck 5, head, jaw, tail 8, sail follows spine
and tail, each wing: humerus, forearm, wrist, 4 fingers x 2, thumb claw; legs 4 x 4. About 70 bones.

**4. Parts by LOD.** LOD 0 (16,000 x 1.5): scales as relief normal maps over a sculpted body, belly plates as geometry,
spines as geometry along the back and tail, membrane with panel seams and the scallops cut, teeth, horns with growth
rings in the normal map, claws. LOD 1: belly plates and back spines geometry, membrane panels with alpha scallops,
teeth as two strips, horns 6-sided. LOD 2: body, wings as 3 panels each, tail, horns as cards.

**5. Materials and colour.** Scales (a scale texture: overlapping, matte with a faint sheen on the ridges; smoke-dark
with team warmth), belly plates (bone-grey), horns and claws (bone, dark at the tips), membrane team dye on dark
(translucent: the light through it glows warmer), sail team. Team is 35-40% from above (the wings are most of what the
camera sees). Wounded (per the 2D art's damage notes, optional): torn membrane holes in the last health quarter.

**6. Animation.** *Fly* (3.1, with momentum): 12-frame beat, wings half folded on the upstroke (wrist bent, fingers
swept back), driven down spread, the body lifting on each downstroke; between, glides. *Turning* (from the heading's
rate): banks up to 30 degrees into the turn, head leading round, tail swinging wide. *Fire* (dragonfire, cd 1.2): the
head thrust down, the maw opens and glows, fire pours from the jaws at f 0 (the muzzle is the mouth, every facing).
*Inferno Sweep* (E): a long low pass, fire pouring for 1.6 s, wings beating hard. *Take-off / landing* (flight time
1.6 s each): fast beats, legs reaching for the ground or pushing off, a dust ring (effect). *Landed walk* (1.7): a
heavy lateral-sequence walk on four legs, wings folded back, the tail sweeping. *Landed breath* (cd 2.2): a longer
heave, the chest swelling (0.6 s) before the flame. *Roar* (R): rears up on the hind legs, jaws wide, wings flung up
and spread (1.2 s). *Idle* (air): slow beats and glides on the spot, circling; (landed) the head sways, smoke from the
nostrils, the tail tip twitches, wings shift. *Death*: crashes down, the wings crumpling; the wreck (crumpled wings,
bones showing through torn membrane, smouldering, embers at night) stays about 80 s as in the 2D view.

**7. Lights.** Eyes (ember, always lit); the maw (fire orange, a pool 2.0 across that grows as the jaw opens);
the throat and chest seams glow through the belly plates for 0.5 s before each landed breath.

**8. Risks.** Over budget by nature: get an explicit boss budget from the lead (one at a time, so 1.5x large is
affordable). The wing membrane must stay attached to the flank through every clip, and the folded wings must not pass
through the legs in the landed walk. The neck and tail reach far past the radius: check against the Landship in the
viewer.

---

# B. Buildings

## B0. What every Court building shares (read once; each sheet lists only what differs)

**Language.** Grown, bound and carved, never bolted (DESIGN.md). Living wood keeps its bark and its growth form:
trunks flare into buttress roots where they meet the ground, limbs taper and fork, wounds roll into callus lips.
What the fey *made* is shown as craft: woven wattle walls on stakes, leaf-shingle roofs pegged in courses, lashings
of withy and sinew, carved door frames with gilt vines, dry-stone footings and steps with moss in the joints, glass
beads for lanterns, moonsilver and pale gold for the few metal parts (F1). Each building has *one* living form that
gives its silhouette (a tree, a mushroom, a pool, a crystal, a hill, a skull, a plant) and the fey work grown into it.

**Footprint and height.** Size n fills at most n - 0.3 square; the bulk no taller than 0.65 n (size 2: 1.30, size 3:
1.95, size 4: 2.60). Tree crowns, spires, finials and crystals may rise higher if slim or see-through (leaf cards
with gaps, glass): each sheet gives both numbers.

**The yard** (from the 2D art, toned down): the building stands on a plot of trampled moss and earth over its
footprint, with a ring of 6-10 standing lights round its sides and front: [toadstool] clusters with team-dyed caps and
[runeGem]s on little stone plinths. The plot's moss is tinted toward the team colour near its rim; there is **no
bright rim line** (the owner's rule for the Bloom applies here too). Paths of stepping stones lead to the doors.

**Team colour, a third of the top view.** Each sheet says where: leaf-shingle roofs and awnings dyed in team, cloth
(banners, drapes, veils, ribbons), team blossom [blossom] in crowns and on moss, tinted crystal, painted hides. Dye
is slightly desaturated and weathered (F2), never a flat sticker.

**Construction** (Warcraft III night-elf manner, as in the 2D view). Over the build time: 0-50%, the shared growth
form [growthCocoon]: pale roots crawl over the plot from the seed the Sprig sank into, and a cocoon of woven roots and
vines rises to about 60% of the building's bulk height, its seams glowing in team colour with the seed's light, motes
drawn inward. 50-100%: the cocoon peels open from the front and sinks back into the earth while the building's own
parts grow out of it in a sensible order: roots and trunk or footing first, then the main walls or limbs, then
roofs and crowns filling in (leaf cards scale up from their twigs), then flowers, cloth, lanterns and lights. At 100%
a short flourish: a ring of light runs over the plot and a burst of motes rises. Each sheet lists its emergence order.
Technically: parts carry a growth key (0..1 start and end of their growth in the second half); the baked building
uses a per-instance "grown" parameter that scales each part from its base (one geometry, no rebuild).

**Damage** by health (DESIGN-wide buckets: 80 / 60 / 40 / 20%), shown on the building's features [dmgKit]: leaves
brown and thin, then patches of bare dead twigs; bark splits and bleeds glowing amber sap; crystals and lantern glass
crack and dim; cloth tears and hangs in strips; pods split; fallen branches and leaf litter gather round the foot;
glows gutter. Below 20%, embers in split wood and a thread of smoke. Each sheet lists its damage features.
Technically: per-vertex damage thresholds in the bake (a part shown, browned or hidden above a threshold).

**Death** (shared, 2.5 s): the crown or roof wilts brown in a second, structure sags and leans, living wood cracks
and sinks back into the ground in a burst of leaves and fading motes; a low mound of dead roots, bark and litter
remains (a decal and a low mesh) and fades over 20 s.

**Lights.** Every Court building has warm [seedLantern]s (lamp amber, night only) and its own cool fey glow (always
faintly on, strong at night). The yard's rune-gems glow in the team tint.

**Budget.** bld-l (size 3-4) 30,000 / 8,000 / 2,500; bld-s (size 1-2) 14,000 / 4,000 / 1,200. Leaf cards are counted:
a crown is 250-400 cards at LOD 0, 120 at LOD 1, a few big clump cards at LOD 2. The 3D demo's Heart Grove looked
right but was several times too heavy; it is the reference for look, not for cost.

## B1. Heart Grove (`heartgrove`): town hall, size 4. bld-l. Build 76 s

**1. Role.** The Court's seat: grows Sprigs, takes in Aetherium (and coal with Coal Roots), spreads Bloom 14 tiles.
Read: *the biggest tree on the map with a lit door in its trunk, a gallery round it, two thatched huts in its roots, a
crown with team blossom*.

**2. Silhouette.** Footprint 3.7 x 3.7. Trunk 1.3 across at the base, flaring into five buttress roots that run to the
footprint's edge; bulk (trunk, gallery, huts) to 2.6; the crown above it, 3.4 across, its top at 3.6, built as four
separate leaf masses with gaps (see-through between them, so units behind still show). Two round huts 0.8 across
nestle in the roots at front left and front right. The approved 3D demo model is the reference (look and layout).

**3. How it works.** A great oak-like tree whose bole is twisted from fused stems (fluted, burled). In its front, a
pointed hollow 0.55 wide and 0.95 tall between braided root-pillars is the great door: team-painted door leaves swung
open on a warm-lit hall, a team crystal keystone, worn stone steps rising to it. A gallery of living wood rings the
trunk at 1.4: a plank deck on root brackets grown out of the bole, a twig railing, team awnings, lanterns; round
windows above it. The two huts: wattle walls on root sills under domes of overlapping leaf shingles in team dye with
curled tips, each with a door and a window. A root bridge arches from the trunk to each hut. A spring in a ring of
stones before the steps (the Aetherium drop: Sprigs empty their light into it). The crown: great boughs out of the
fork, branches, twigs, and the leaf cards where twigs end (real wood visible between masses), team blossom on the
sky-facing twigs, wisteria and glowing team pods hanging below. Sprigs float out of the great door when grown; they
drop Aetherium into the spring and coal at the Coal Roots. *Grow Coal Roots* (addon, 30 s): two of the buttress roots
on the right side swell and blacken, splitting open into a coal-black root bin crusted with coal (a glint of embers
in it), visible to all.

**4. Parts by LOD.** LOD 0: as the demo but within 30,000 (instance the shingles, the planks and the leaf cards; keep
door detail, hinges as withy loops, carved frame). LOD 1: trunk with flutes in the normal map, buttresses, door with
leaves and steps, gallery deck as one ring with a railing strip, huts with shingle domes (shingles in the texture,
the curled tip modelled), crown as 4 masses of 30 cards each with 3 visible boughs, banners, pods. LOD 2: trunk,
huts, a crown of 8 clump cards, banners.

**5. Materials and colour.** Bark (bark, barkDark in the flutes), living wood decks (wood, worn), stone steps (stone,
mossed), shingles team dye, door leaves team paint with a gilt vine, banners [banner] team on four limbs and the
gallery, awnings team stripes, blossom team, pods team-tinted glow. Team from above: blossom over the crown and the
hut roofs carry it (35%).

**6. Animation.** Idle: the crown sways (shared wind), banners wave, pods swing, fireflies. At work (growing a Sprig):
the door's light swells and a Sprig of light takes shape in the doorway before it floats out (0.8 s). Growth
emergence: buttress roots and bole, then the boughs, the huts' walls, gallery, roofs, crown masses filling, blossom,
banners and lanterns. Damage: crown wilts in patches, banners tear, a hut roof sheds shingles, bark splits by the
door, pods split. Death: shared, the crown last.

**7. Lights.** Hall through the door (lamp, strong), round windows, lanterns on the gallery (lamp), pods (team-tinted
fey), the spring (aether cyan from below), fairy lights in the crown, fireflies (fey). The heart-light in a hollow of
the trunk pulses slowly (fey).

**8. Risks.** The demo's main problem was cost. The crown must stay see-through enough that units behind the tree
read; keep its lowest leaves above 2.0 behind the trunk.

## B2. Lanternshroom (`lanternshroom`): supply (8), size 2. bld-s. Build 25 s

**1. Role.** Supply and light; spreads Bloom 6. Read: *one huge glowing mushroom with a house in its stem*.

**2. Silhouette.** Footprint 1.7. Stem 0.55 across, slightly bulbous at the foot (0.70), rising to the cap; cap 1.60
across, a low dome, its top at 1.30 (the bulk limit: a mushroom cap is opaque, so it may not rise higher). A frilled
ring (annulus) on the stem at 0.55. Unlike the Bloom Bulb (small, a translucent onion) and the Quillspire (a tall cone).

**3. How it works.** A real mushroom's form (a parasol or fly agaric scaled up: a stem with a skirt-like ring, a cap
with warts and radiating gills beneath) lived in: a round door at the stem's foot (0.30 wide x 0.45, a Sprig's
size) with a carved frame and a step; two round windows up the stem; a team sash tied round the stem above the ring,
its ends hanging. The cap's underside: gills radiating, glowing cyan; seed-lanterns hung from the rim on cords (6).
Clusters of small glowing toadstools and moss round the foot. It houses Sprigs (supply), nothing comes out.

**4. Parts by LOD.** LOD 0: cap dome with warts (geometry), gill fins (48 thin radial quads), annulus frill, door with
frame, windows, sash, lanterns, foot toadstools (12). LOD 1: cap with warts in the normal map and 12 modelled warts,
gills as one ribbed cone, ring, door, sash, 6 lanterns, 5 toadstools. LOD 2: stem, cap, ring.

**5. Materials and colour.** Stem (a pale fibrous fungus texture: bone with fine vertical streaks, rough 0.8), cap: a
crown of team colour fading through dark to a deep indigo margin (the cap's middle half is the team area: 35% from
above), warts pale and faintly glowing, gills cyan glow, sash team, lantern glass amber.

**6. Animation.** Idle: the cap's glow pulses slowly, spores drift up from the gills' edge, the lanterns swing a
little. Growth emergence: the foot swells from the ground, the stem rises with the cap folded tight against it
(like a real button mushroom), then the cap opens outward (the "veil" tears and leaves the ring), then the door and
windows and lanterns. Damage: the cap's margin tears and droops in wedges, warts drop, gills dim, cracks run up the
stem bleeding light; at the worst the cap sags to one side. Death: the cap slumps over and the whole mushroom
collapses into a melting heap that sinks (fungi rot quickly).

**7. Lights.** Gills (aether-cyan, the strongest Court supply light: a pool 3.0 across at night, it "lights up the
area"), warts (faint), lanterns (lamp), windows (lamp), foot toadstools (fey).

**8. Risks.** A cap 1.6 wide and opaque hides units under it at the edge of the footprint; keep its margin at 1.1 or
higher.

## B3. Bloom Bulb (`bulb`): Bloom spreader, size 1. bld-s (aim at a third of it). Build 10 s

**1. Role.** A cheap seed-bulb sown by a Heart Grove that spreads Bloom 7 tiles; if it dies the Bloom it fed withers.
Read: *a small glowing violet bulb in a rosette of broad leaves*.

**2. Silhouette.** Footprint 0.7. A rosette of 7 broad leaves 0.35 long lying out flat and curling up at the tips;
the bulb 0.32 across, 0.45 tall, its furled bud tip at 0.62.

**3. How it works.** A real bulb's form (an onion's or a lily's): fleshy scales layered round a core, a papery outer
skin split in places; here translucent rose-violet with glowing veins and a heartbeat of light inside; the tip a
furled bud in team colour. Pale root threads spread from its base into the moss and fade into the Bloom.

**4. Parts by LOD.** LOD 0: bulb with scale layers (2 nested shells: outer translucent), veins in the emissive map,
bud with 4 furled petals, 7 leaves with midribs, root threads (decal). LOD 1: bulb one shell, bud, 7 leaves. LOD 2:
bulb and 4 leaves.

**5. Materials and colour.** Bulb (glass-like translucent rose-violet over an emissive core), leaves (leaf, waxy), team
on the leaves' midribs and rims and the bud (35% from above).

**6. Animation.** Idle: a heartbeat every 1.6 s (the bulb swells 4% and its light peaks), leaves lift slightly.
Growth: the rosette unfolds, the bulb swells, the bud forms. Damage: leaves brown and wilt, the skin splits and bleeds
light, the bud droops. Death: the bulb collapses inward and the light goes out; the leaves flop flat.

**7. Lights.** The bulb's heartbeat (fey rose-violet, a pool 1.2 across at night).

## B4. Glade Court (`glade`): barracks (Archers, Thornspears), size 3. bld-l. Build 42 s

**1. Role.** A small forest palace where fey warriors gather and train; researches Heartwood Hafts and Patient
Hunter. Read: *a pointed gothic arch of two braided trunks with a glowing rose window and a gold leaf spire, two
small tower-trees flanking it, a warriors' yard*.

**2. Silhouette.** Footprint 2.7. The central hall: two trunks rising from the back corners of a 1.4-wide hall and
braiding into a pointed arch at 1.9 (bulk limit 1.95); the spire of gold leaf scales on top, slim, to 2.7. Two
tower-trees at the front left and right, 0.45 across, with their own slim spires to 2.2. Bough bridges link the
towers to the hall at 1.3. Distinct from the Heart Grove (one massive tree) and the Bower (a dome) by its vertical,
symmetrical gothic front.

**3. How it works.** Living gothic: the hall's walls are a lattice of living stems trained in diamonds (like pleached
or espaliered trees, real crafts), filled with wattle and daub behind; the roof between the arching trunks is leaf
shingles in team dye; the front has a rose window of leaf tracery (living stems radiating from a centre, glazed with
thin amber horn panes) over a tall door (0.50 wide x 0.95 tall, room for a Thornspear with its spear sloped), carved
frame, team curtain drawn back. The tower-trees: hollow trunks with round amber windows and crystal finials, leaf-
shingle cones. Bough bridges hung with [seedLantern]s. The warriors' yard in front: a straw archery butt with arrows
in it, a rack of thornspears and bows, two team banners on poles. Warriors walk out of the door.

**4. Parts by LOD.** LOD 0: lattice stems as geometry, wattle behind, rose window tracery, horn panes, shingles
(instanced, ~600), spire scales, towers with windows, bridges with lanterns, yard props. LOD 1: lattice as a cut-out
alpha panel over the wall, rose window as a disc with tracery in alpha, shingle roof with the courses in the texture
and modelled eaves, spires as scaled cones, yard butt and rack simplified. LOD 2: hall, two trunks, spires, towers.

**5. Materials and colour.** Bark trunks, lattice (bark, paler young wood), daub (a warm clay-ochre), shingles team dye,
spire gold leaf (brass recoloured gold, matte, rough 0.6), horn panes (amber glow), banners and curtain team. Team from
above: the hall roof and banners (35%).

**6. Animation.** Idle: the spire's leaf-scales shimmer, banners wave, lanterns swing. At work (training): the door
glows and a warrior of light takes shape in it; arrows fly into the butt now and then (one every 3 s, from the
door). Researching: the rose window brightens. Growth emergence: the two trunks rise and braid, the towers, then the
lattice walls, roof shingles in courses from the eaves up, the spires, the window, the yard and banners. Damage: the
spire loses scales, shingles fall leaving holes, the rose window's panes crack dark, bark splits, banners tear.

**7. Lights.** Door (lamp, strong), rose window (amber), tower windows (amber), finials (fey), lanterns (lamp).

## B5. Moonwell (`moonwell`): caster hall (Oracle, Stormcaller, Thornweaver), size 3. bld-l. Build 42 s

**1. Role.** A pool of moonlight where fey casters are called; researches Wisp Lanterns, Bloomsong, Barkskin Charms.
Read: *a round silver pool in a ring of moonstone under two silver birches bowed into a crescent arch with an orb*.

**2. Silhouette.** Footprint 2.7. The pool 1.8 across within a coping of carved moonstone blocks, low (0.2). Two
silver birches at the back bow toward each other into a crescent arch, meeting at 1.9 above the pool's far side; a
moon-orb 0.25 across hangs where they meet. Two silver willows weep behind, crowns to 2.2 (see-through: strap-leaf
cards hanging in curtains). Six moonstone menhirs (0.5-0.8 tall) stand round the coping. The only Court building that
is low and open in the middle.

**3. How it works.** The pool is the door: casters rise out of the water (a figure of light ascending at the pool's
middle and stepping onto the coping), the Thornweaver crawling out over the stones. The coping: dry-laid moonstone
blocks with carved crescents, a mosaic ring of team-tinted moon-glass set into the top course. The birches' bark is
white with dark lenticels, bound together where they meet by a woven withy collar from which the orb hangs. Lilies
on the water, their blossoms in team. The two front menhirs wound with team cloth; others with team-dyed cord.

**4. Parts by LOD.** LOD 0: coping blocks (geometry, 24), carvings, menhirs with runes, birches with bark detail and
fine branches, willows with 200 strap cards, lily pads (instanced) and blossoms, the orb with its collar. LOD 1:
coping as one ring with block joints in the texture, menhirs, birches as two arching limbs with 40 leaf cards each,
willows as 30 curtain cards, 8 lily pads with blossoms. LOD 2: ring, pool disc, arch, willow clumps.

**5. Materials and colour.** Moonstone (pale blue-white stone, slight sheen), birch (bark white), willow leaves (silver-
green), water (dark mirror with moon reflection: an emissive disc with a ripple normal), team: the mosaic ring, cloth on
the menhirs, the lily blossoms, ribbons on the birches (30% from above).

**6. Animation.** Idle: the pool shimmers, the orb glows and turns slowly, willow curtains sway, lilies drift. At work:
the water brightens and rings spread; the caster rises. Researching: a faint shaft of moonlight falls on the pool.
Growth emergence: coping stones heave up out of the earth, the pool fills with light, the birches grow and bow, the
willows, the menhirs, lilies, the orb last. Damage: the birches' leaves drop, the willows thin, the coping cracks and
blocks tilt, the orb cracks and dims, the cloth tears, the water darkens.

**7. Lights.** Pool (moon-blue, from below; the strongest), orb (moon), lily blossoms (fey), menhir runes (team tint).

## B6. Starlit Sanctum (`sanctum`): tech (Silverthorn Tips, Farsight Runes), size 3. bld-l. Build 42 s

**1. Role.** Crystal shrine of the old stars that unlocks the Court's higher units and research. Read: *a great
crystal spire in team tint breaking out of a stepped moonstone dais, ringed by standing stones*.

**2. Silhouette.** Footprint 2.7. A stepped round dais of three courses (to 0.45), with a star-chart inlay on its top;
the great crystal spire bursting from the dais's middle, leaning slightly, 0.45 across, its point at 2.7 (slim,
translucent); lesser prisms of ice-blue and lilac round it to 1.4. A ring of eight mossy menhirs (0.6-1.0) round the
dais's foot. The Court's crystal silhouette: no tree, no foliage but moss.

**3. How it works.** Shaped stone and grown crystal: the dais of dressed moonstone courses (dry-laid, mossed in the
joints), its top an inlay of silver lines and star-points (the chart); the crystals pushed up from below (the dais is
cracked where they broke out, real geology: a geode's cluster). The menhirs carved with star-runes, roots grown over
two of them. The team cloth runs down the front steps and hangs from the two front stones. No door: it is a shrine;
the research happens in the crystal.

**4. Parts by LOD.** LOD 0: crystal prisms with facets (n-sided, pointed), cracked dais blocks, inlay, menhirs with
carved runes, moss, cloth. LOD 1: 1 great and 8 lesser prisms, dais as three rings, menhirs, cloth. LOD 2: spire,
dais, ring of stone blocks.

**5. Materials and colour.** Crystal: the great spire team-tinted glass (translucent, inner light), the lesser ice-blue
and lilac; moonstone; menhirs fieldstone with moss; inlay moonsilver; cloth team. Team from above: the spire's facets
and the cloth (30%; the spire is viewed down its length, so make its top facets broad).

**6. Animation.** Idle: the crystals' inner light breathes, shards of crystal float and turn above the spire's tip,
constellations glint round it. Researching: the stars wheel faster, light runs up the spire. Growth emergence: the
dais courses rise, cracks open, crystals push up (lesser first, then the spire), menhirs heave up, cloth. Damage:
crystals crack (dark fracture lines, chips missing), lesser prisms snap off and lie on the dais, glow dims, menhirs
tilt.

**7. Lights.** Spire (team-tinted, inner light), lesser prisms (moon-blue, lilac), star inlay (fey points), menhir runes.

**8. Risks.** A translucent crystal 2.7 tall must not hide units behind: keep it slim and see-through.

## B7. Brood Hollow (`hollow`): beast hatchery (6 Brood charges, one every 14 s), size 3. bld-l. Build 40 s

**1. Role.** Where beasts are bred: hatches every Court beast and flyer by spending charges; researches Thundering
Charge. Read: *a mossy hill with a dark cave mouth, glowing cocoons inside, six brood pods in a nest on the
threshold, a team totem*.

**2. Silhouette.** Footprint 2.7. A rounded hill of moss over rock to 1.6, its mouth facing south: an arch 1.1 wide x
0.75 high fringed with hanging roots. Great roots crawl down its flanks. On top, a wattle brood-fence ring hung with
team-dyed hides and a totem pole (to 2.2, slim). The threshold nest 0.9 across lies in front of the mouth. A hill
with a hole: unlike the Den (skull and ribs) and the Eyrie (a tree).

**3. How it works.** Rock (boulders, a cave of real limestone form with a rounded overhang) under thick moss
cushions, ferns and shelf fungi; the mouth dark inside, silk cocoons hanging in it (they glow as they ripen). Six brood
pods in a woven twig nest on the threshold show the charges: full pods glow, the refilling one is dim, spent ones are
split husks. **Where beasts come out:** creatures do not walk out of the cave (a Behemoth is 2.5 long and 1.75 tall,
a Roc spans 3): each hatching plays at the spawn point as a cocoon the size of the creature that swells out of the
ground and splits, and the beast unfolds from it (shared [hatchCocoon] effect, scaled from 0.5 for a wolf to 2.0 for
the Behemoth; flyers shake out their wings and take off). The pods spent in the nest burst at the same moment, so
the link is clear. The totem: a carved post painted in team with beast faces (wolf, boar, toad, roc).

**4. Parts by LOD.** LOD 0: boulders and moss cushions (displaced), roots, 30 fern cards, 10 shelf fungi, hanging root
fringe (cards), cocoons (5), nest, 6 pods, fence stakes and woven rods, hides, totem carved. LOD 1: hill as one
sculpted mesh with moss and rock in the texture, roots, 10 ferns, fringe 4 cards, cocoons 3, nest and pods, fence as
an alpha ring, 3 hides, totem. LOD 2: hill, mouth, nest disc, totem.

**5. Materials and colour.** Rock (stone, rough), moss, roots (bark), fungi (bone, tan), cocoons (silk: pale
translucent, glow), pods (team-tinted translucent, glow), hides (hide with team-painted designs), totem (wood, team
paint), team heather [blossom] on the hill's moss. Team from above: hides, heather and pods (30%).

**6. Animation.** Idle: cocoons sway and pulse, pods glow; a pod refills over 14 s (dim to bright). At work
(hatching): the cocoons pulse fast, a pod bursts. Researching: the totem's paint glows. Growth emergence: the rock
heaves up, the hill's moss spreads, the mouth opens, roots creep down, then fence, hides, totem, nest and pods.
Damage: moss browns in patches, ferns wilt, cocoons tear, hides tear, the totem cracks, rocks slip off the hill.

**7. Lights.** Cocoons and pods (fey, team-tinted for the pods), glowing toadstools in the mouth, a faint glow
deep inside the cave.

**8. Risks.** The hatch effect replaces a door: agree with the FX owner (`fx.js`) and the actors owner that a newly
spawned beast appears inside its cocoon for 0.8 s.

## B8. Primal Den (`den`): beast tech (Feral Fury, Pack Instinct, Venom Glands), size 3. bld-l. Build 42 s

**1. Role.** The alpha's lair: unlocks the higher beasts and beast research. Read: *a colossal horned skull as a
doorway, giant ribs arching over a lodge of team-painted hides behind it*.

**2. Silhouette.** Footprint 2.7. The skull of a colossal horned beast (1.2 long, 0.8 tall to the brow, horns
sweeping up and forward to 1.5) lies at the front with its jaws as the door (0.6 wide x 0.55). Behind, six giant ribs
arch over a lodge 1.6 long, the ribs to 1.9; a mossy crag at the back left to 1.6. The only Court building made of
bone.

**3. How it works.** The lodge is a real hide tent built the way such things are made: the ribs (sunk into the
ground and lashed at the crown to a ridge-bone) as the frame, hides stitched together with sinew and laced over them,
smoke-blackened at a vent at the top, the hides painted with team designs (alternating dyed and natural panels). The
skull's brow is painted with team war paint, its eye sockets dark. Around: bones litter the trampled ground, a drying
frame of poles holds a stretched painted hide, a claw-scored post hung with teeth on cords, a stone fire ring with a
smouldering fire.

**4. Parts by LOD.** LOD 0: skull with teeth, horn rings, sutures; ribs; hide panels with stitching and lacing; crag
with moss; bones (instanced, 20); drying frame; post with teeth; fire ring and logs. LOD 1: skull, horns, ribs as
6 bent tubes, the lodge as one hide shell with seams in the texture, crag, 8 bones, frame, post, fire. LOD 2: skull,
horns, lodge, crag.

**5. Materials and colour.** Bone (bone, weathered with green lichen in the creases), hides (hide, team paint on half
the panels: 35% from above with the drying hide), sinew lacing (pale), crag (stone and moss), fire (glow fire), ash.

**6. Animation.** Idle: smoke rising from the lodge's vent and the fire, eyes burning dimly in the jaws' dark. At
work (researching): the sockets flare. Growth emergence: the crag heaves up, the skull rises out of the earth as if
unearthed, the ribs push up and curve over, hides lace on, then the yard's bones, frame, post, fire. Damage: hides tear
and flap, a rib cracks and leans, a horn snaps off, the fire spreads to embers in the hides at the worst.

**7. Lights.** Eyes in the jaws (fire orange, flaring at work), the fire (fire), a glow through the hides near the vent.

## B9. Skyroot Eyrie (`eyrie`): flyer tech, size 3. bld-l. Build 48 s

**1. Role.** Lets Brood Hollows hatch Dusk Owls and (with a Primal Den) Rocs; converts into the Moonlit Eyrie. Read:
*a great wind-bent nesting tree on a knoll of rock, its crown in flat tiers with huge nests on them*.

**2. Silhouette.** Footprint 2.7. A knoll of rock 0.6 high; the trunk 0.5 across leaning and winding up from it; the
crown in three flat tiers (like a cedar of Lebanon or an old Scots pine: broad, layered shelves, which real eagles use
for their nests), the lowest at 1.3, the top at 2.6, spreading 2.6 wide; each tier carries a woven nest (0.7 across,
0.25 deep) with eggs. The tiers are see-through (needle cards with gaps). Unlike the Heart Grove's round broadleaf
crown, its silhouette is horizontal shelves.

**3. How it works.** The tree's roots grip and split the rock (real: roots in rock cracks). Nests are built the way
eagles build them: big sticks woven into a platform, lined with moss and down; here the fey have bound them to the
tiers with withy lashings and hung team banners from the limbs under them. An owl-hole in the bole with eyes in it, a
lantern at the trunk's foot, a rope ladder of withy up to the lowest tier. Nothing comes out of it (the flyers hatch at
Hollows); a parent bird wheels round the crown while it works.

**4. Parts by LOD.** LOD 0: trunk with flaking bark, limbs to each tier, 300 needle-cluster cards, nests with sticks
(instanced), eggs, banners (3), owl-hole, ladder, rock with roots. LOD 1: trunk, limbs, 3 tier pads of 30 cards each,
nests as woven bowls, banners, rock. LOD 2: trunk, 3 tier cards, nests.

**5. Materials and colour.** Bark (a pine's: plated, red-brown, barkDark in the cracks), needles (leafDark, blue-green),
nests (wood sticks, moss lining), eggs (cream speckled), banners team, team down in the nest linings and team blossom
vines climbing the trunk [blossom]. Team from above: the nest linings and banners (30%: the nests are big and seen from
above, so their linings carry the colour).

**6. Animation.** Idle: tiers sway, banners wave, eyes blink in the owl-hole. At work: a parent bird (a small Roc
silhouette, 0.8 span) wheels round the crown, the great nest's egg glows. Growth emergence: the rock knoll, trunk,
limbs, tiers filling, nests woven, eggs, banners. Damage: needles brown, a tier drops a nest (it lies at the foot),
eggs broken, banners torn, bark splits.

**7. Lights.** Lantern (lamp), eyes in the owl-hole (amber), the egg at work (fey).

## B10. Moonlit Eyrie (`mooneyrie`): the Eyrie after the Moonlit Roost conversion (60 s). bld-l

**1. Role.** As the Eyrie, and lets Hollows hatch Glimmerwings. Read: *the same tiered tree turned silver, a captured
moon in its crown, glowing cocoons on silk, crystals bursting from the knoll*.

**2. Silhouette.** The Eyrie's exactly (same skeleton and tiers) plus a moon-orb 0.4 across held in the top tier,
moth cocoons (0.3 long) hanging on silk threads from the lower tiers, moonstone crystals bursting from the knoll to
0.9, a small moon-pool at the knoll's foot.

**3. How it works.** The same tree soaked through with fey magic: silver bark, blue-silver needles, pearl eggs in the
nests (owl eggs), moth cocoons (Glimmerwing chrysalises) spun on silk. **Refit sequence** (convert 60 s, baked as a
progress parameter): silvering creeps from the roots up the trunk and out along each tier (a moving boundary in the
vertex colours), crystals push out of the knoll, the cocoons are spun down on threads, the orb swells into being in
the top tier last.

**4. Parts by LOD.** As the Eyrie, plus the orb, 5 cocoons on threads (LOD 1: 3), crystals (prism kit), the pool.

**5. Materials and colour.** Silver bark (bark tinted pale silver-grey, slight sheen), needles blue-silver, pearl eggs,
cocoons (silk, glow), crystals (moonstone glass), banners team as before, plus the cocoon threads' glow in team tint.

**6. Animation.** Idle: the orb's light breathes, cocoons twist on their threads, motes. At work: as the Eyrie.
Damage: as the Eyrie plus cracked crystals, dimmed orb, fallen cocoons.

**7. Lights.** The orb (moon, the strongest), cocoons (fey), pool (moon), crystals.

## B11. Thornspitter (`thornspitter`): ground defence tower (thorn, range 7, cd 0.8), size 2. bld-s. Build 31 s

**1. Role.** A rooted thorn-cannon plant against ground attackers. Read: *a rosette of huge serrated leaves round a
twisted briar stalk topped by an armoured seed-pod head with a flared toothed gullet that turns to aim*.

**2. Silhouette.** Footprint 1.7. A rosette of 8 great thorn-edged leaves (0.8 long) spread low (to 0.4); a twisted
briar stalk 0.18 thick rising to 1.2; the head: an armoured seed-pod 0.45 long on leafy sepals, its gullet (a flared
trumpet 0.25 across, thorn-toothed) pointing along the aim; head top at 1.5 (a slim tower: allowed above 1.30).

**3. How it works.** A real plant's logic, pushed: the head is a seed-pod that fires its seeds explosively (the
sandbox tree, Hura crepitans, flings its seeds at 70 m/s by bursting its pod; the squirting cucumber squirts its seeds
from a pressurised fruit), here reloading continuously: the pod swells and the gullet spits a volley of thorns. The
gullet's form follows a pitcher plant's mouth (a rolled rim with teeth). The stalk is a woody briar cane twisted from
three canes, with hooked thorns; the turret bone is at the top of the stalk (the head and the upper stalk turn; the
stalk below bends to it). Sap veins glow team. Spent thorns litter the ground round it. Team banners on two thorn-
posts at the yard's front.

**4. Parts by LOD.** LOD 0: leaves with thorn teeth (geometry), midribs, canes with thorns (instanced), sepals, the pod
in armour plates (like a pine cone's scales), the gullet's teeth, spent thorns, banners. LOD 1: leaves as bent cards
with alpha teeth, stalk one twisted tube, pod with 8 plate rows, gullet cone, 2 banners. LOD 2: rosette, stalk, head.

**5. Materials and colour.** Leaves (leafDark, waxy, the rims and midribs team: 35% from above with the banners),
canes (bark, green-brown), thorns (bone tipped dark), pod plates (bark, varnished, edges team), gullet inside dark red,
sap veins team glow.

**6. Animation.** Turret (aim yaw on the head bone and a bend in the stalk). Idle: the leaves stir, the head sways and
"sniffs" in a slow arc. Attack (cd 0.8): the pod swells (0.15 s), at f 0 the gullet spits (the muzzle at the gullet's
mouth), the head recoils 0.05, the pod shrinks. Growth emergence: rosette unfolds, canes twist up, the head swells and
the gullet opens, then banners. Damage: leaves brown and tatter, the pod's plates split bleeding sap, the stalk
cracks and leans, the head droops. Death: the stalk snaps and the head falls.

**7. Lights.** Sap veins (team-tinted, faint), a flash of green-gold in the gullet for a moment after each volley.

## B12. Quillspire (`watcher`): anti-air tower (spore, range 8, cd 0.8) and detector (8), size 2. bld-s. Build 31 s

**1. Role.** Hurls volleys of quills at aircraft; its eyes see cloaked units. Read: *a tall barbed cone of overlapping
scales with glowing amber slit eyes, crowned by a quiver of long quills cocked at the sky*.

**2. Silhouette.** Footprint 1.7. A bulb-footed cone (0.8 across at the bulb, 0.25 at the top) of overlapping bark
scales, each tipped with a spine, rising to 2.0, clawed roots gripping the earth round its foot; the crown: a bundle
of 12 quills (0.6 long) splaying upward, the bundle leaning 25 degrees toward its target, the tips to 2.5 (a slim
tower). The tallest and slimmest Court building; distinct from the Thornspitter (low rosette and a turning head).

**3. How it works.** Its form is a cycad's trunk or a monkey-puzzle's armoured stem (spirally overlapping scale-leaves
with spines) grown into a spire; spiral seams between the scale rows glow team. Amber slit eyes (6) open between the
scales on all sides and scan (it is a detector: the eyes are the readable feature). The crown is the turret: the
quill bundle leans toward the target; a volley looses the outer quills, which regrow from stubs over the next 0.8 s
(scaled from 0). Roots like claws clutch the ground.

**4. Parts by LOD.** LOD 0: scales (instanced, ~200) with spines, eyes with lids, quills with barbs and bands, roots.
LOD 1: cone with scales in the normal map and modelled spine tips on the silhouette rows (60), eyes, 12 quills, 5
roots. LOD 2: cone, quill bundle, roots.

**5. Materials and colour.** Bark scales (bark, dark, tips bone), seams team glow, eyes amber, quills (bone with a dark
band and a hardened dark tip; the quills' fletching-like vanes team: 30% from above with the seams), roots bark.

**6. Animation.** Turret: the quill bundle leans toward the aim. Idle: eyes open and close in turn, slowly scanning
(each eye's lid a bone); when a cloaked unit is near (detecting), all eyes open and track. Attack (cd 0.8): the
bundle cocks back 0.1 s, at f 0 a volley leaves (the muzzle is the bundle's tip), the stubs regrow. Growth
emergence: roots grip, the bulb swells, the cone rises in rings of scales, the eyes open, the quills grow last.
Damage: scales fall away leaving raw wood, eyes close or bleed sap, quills snap, the spire leans.

**7. Lights.** Eyes (amber, its night signature), seams (team, faint), crown flare after a volley.

## B13. Heartwood Shrine (`shrine`): high tech (Deep Roots, Blightbloom, Heartwood Sap), size 3. bld-l. Build 75 s

**1. Role.** A shrine grown in an ancient oak; lets Moonwells call Thornweavers. Read: *an old, broad, stag-headed oak
split open in a tall glowing amber vesica, ribbons in team colour hanging thick from its low boughs*.

**2. Silhouette.** Footprint 2.7. A squat, immensely old bole 1.3 across, hollowing; the vesica (a pointed oval split)
in its front, 0.5 wide x 1.2 tall; the crown low and broad, gold-leaved, 2.6 across, its top at 1.95, with bare
silver dead limbs (stag-headed) rising through it to 2.4 (slim). Low boughs spread sideways to the footprint's edge at
1.1. Distinct from the Heart Grove (taller, a hall, round crown) by its squatness, the split and the antler-like dead
limbs.

**3. How it works.** Real ancient oak features: a hollowing bole, burrs, a stag-headed crown (old oaks lose their top
limbs, which stand bare and silvered while a lower crown keeps growing), and wound callus (woundwood) rolled into
thick lips round the split. Inside the split, the heartwood glows amber, its growth rings alive with light round an
altar stone on which a heart-seed floats. Runes cut round the opening. The low boughs hung with team ribbons like a
real clootie (wishing) tree: dozens of strips of cloth tied on, hanging in curtains. Two moss-cairn lanterns (dry-
stone cairns with a lantern in a niche) at the path. Mistletoe clumps in the crown with pale berries.

**4. Parts by LOD.** LOD 0: bole with burrs and fissures, callus lips, glowing ring-grain inside (emissive texture),
altar and seed, crown 250 gold leaf cards, dead limbs, 80 ribbons (instanced cards, 2 bones of sway), cairns, runes.
LOD 1: bole, lips, inside panel, 100 leaf cards, 3 dead limbs, 30 ribbon cards, cairns. LOD 2: bole, crown clumps,
dead limbs, a ribbon curtain card each side.

**5. Materials and colour.** Bark (deeply fissured, grey-brown, mossy), heartwood (red-amber, emissive grain), dead
limbs (silver-grey weathered wood), leaves (old gold), ribbons team (and some faded natural), cairn stone. Team from
above: the ribbon curtains along all the low boughs (30%; make them dense, the crown is gold otherwise).

**6. Animation.** Idle: ribbons stir, the heart-seed floats and turns, the heartwood's light breathes. Researching:
runes kindle one after another up the heartwood, light leaks through bark fissures, motes rise from the seed. Growth
emergence: bole rises, splits open, lips roll, the crown fills, the dead limbs, ribbons tied on last. Damage: gold
leaves fall, ribbons tear and fall, the split cracks wider bleeding sap, a low bough breaks and lies on the ground.

**7. Lights.** Heartwood (amber, strong, a pool 2.0 across in front at night), seed (fey), runes (amber), cairn
lanterns (lamp).

## B14. Nightshade Bower (`nightbower`): Veilblade hall (Shadowdance), size 3. bld-l. Build 50 s

**1. Role.** A hollow of shadow where Veilblades are trained. Read: *a tall pointed dome of violet-black leaves on bent
thorn ribs, a silver crescent on top, a dark doorway behind a team veil, violet mist on the ground*.

**2. Silhouette.** Footprint 2.7. A pointed dome (like an onion dome drawn up into a point) 2.2 across at the base,
its top at 1.95, the silver crescent finial to 2.35. Two dark trees behind it (slim, to 2.4). Thorn posts with
lanterns at the front corners. A dome among the Court's trees and towers.

**3. How it works.** Built as a real bender (bent-pole) structure: long black-thorn poles bent over and lashed at the
crown, cross-hoops lashed round them, then thatched with overlapping violet-black leaves (nightshade and dark ivy)
pegged in courses; nightshade stars and belladonna bells climb the ribs, pale moonflowers glow on the vines. The
doorway (0.5 wide x 0.95) is moonless shadow (a black-violet emissive-less pocket) behind a veil of team gauze hung
from the door hoop, eyes glinting inside. Witch-light lanterns of violet fire hang from thorn posts. Violet mist pools
on the ground round it. Veilblades walk out through the veil.

**4. Parts by LOD.** LOD 0: ribs and hoops as geometry with lashings, leaf thatch (instanced, ~800), vines with
flowers, the veil (cloth, 2 bones), crescent, lanterns, posts, trees. LOD 1: dome shell with the leaf courses in the
texture and modelled course edges, 6 ribs, veil, crescent, 2 lanterns, trees as clumps. LOD 2: dome, crescent, trees.

**5. Materials and colour.** Leaves (violet-black, slight sheen), thorn ribs (barkDark), lashings (team-dyed cord bands
round the ribs at each hoop), veil team gauze (translucent), the lowest two courses of thatch dyed team (dark team, as
nightshade dye would be), crescent moonsilver, moonflowers (pale glow). Team from above: the dyed lower courses and the
rib bands (30%).

**6. Animation.** Idle: the mist drifts, lanterns' violet fire flickers, the veil stirs, eyes blink inside. At work:
the veil parts and a shadow-figure gathers in the doorway. Researching: runes circle the crescent. Growth emergence:
the ribs rise and bend over, hoops lash on, thatch courses climb from the ground to the crown, vines and flowers,
crescent, veil, lanterns. Damage: leaves fall and show the ribs, a rib snaps outward, the veil tears, flowers wither,
the crescent tilts.

**7. Lights.** Witch-light lanterns (violet), moonflowers (pale fey), crescent (moon), eyes inside (violet points).

## B15. Dragon Roost (`roost`): boss building, size 3. bld-l. Build 90 s; hatch 180 s (down to 90)

**1. Role.** A nest round a slumbering egg; fed with Sprigs (8 to start, up to 10 more), it hatches the Elder Dragon
and crumbles. Announced to every player. Read: *a ring of eight standing stones bound with briars round a great nest
holding a dark scaled egg veined in team colour*.

**2. Silhouette.** Footprint 2.7. A mossy mound to 0.4; eight standing stones (0.9-1.4, the front ones lower) in a
ring of 2.4, roots grown over them and briars binding them together; in the middle a bowl of woven thorn branches and
stone shards 1.3 across, rim at 0.7; the egg 0.75 wide x 1.10 tall, its top at 1.6.

**3. How it works.** A great nest of living stone and thorn: the stones are old menhirs the roots of the Court have
seized, bands of team cloth round them, each carved with a rune that lights for each Sprig given. The egg: dark, big
scales (like the Dragon's), veined in team light, breathing a slow warmth (it swells 2% every 3 s). Sprigs given beyond
the first 8 circle the egg as wisps. Sprigs file in between the stones to the nest. **Hatching** (ht >= 0, progress
hx): the egg glows, wobbles harder, cracks open in stages (5 baked crack stages), light leaking through the cracks;
at the end the shell bursts, the stones topple outward and the roost crumbles into a ring of rubble and broken briars
as the Dragon unfolds and takes off (a 3 s set piece; the Dragon appears in the burst).

**4. Parts by LOD.** LOD 0: stones with carved runes and moss, roots over them, briar canes (instanced thorns), nest
branches (instanced), stone shards, egg with scale relief and 5 crack stages, cloth bands. LOD 1: stones, 3 roots,
briar canes as 8 tubes, nest bowl with branches in the texture and 20 modelled sticks on the rim, egg, bands. LOD 2:
stones, bowl, egg.

**5. Materials and colour.** Stone (fieldstone, mossed), roots (bark), briars (barkDark, thorns bone), nest (wood),
egg (scales smoke-dark, team veins glow), bands team cloth. Team from above: the egg's veins, the bands and team
blossom on the briars (30%).

**6. Animation.** Idle: the egg breathes, runes glow for Sprigs given, wisps circle. Hatching: crack stages, glow
rising, wobble. Growth emergence: mound, stones heaving up, roots climbing them, briars binding, nest woven, egg rising
into it last. Damage: stones crack and lean, briars brown, the nest burns at the edges, the egg's veins dim (the egg is
never broken by damage). Death: shared, the stones topple.

**7. Lights.** Egg veins (team-tinted, warm), runes (amber, one per Sprig), wisps (fey), cracks while hatching (fire
white-gold).

## B16. Ancient Spire (`spire`): neutral watchtower, size 2. bld-s. Not built

**1. Role.** An ancient ruin: whoever alone has units next to it sees far around it. Read: *a slender old obelisk
holding a crystal lens in a bronze claw*; grey when unheld, burning in the holder's colour when held.

**2. Silhouette.** Footprint 1.7. A stepped plinth of three courses (to 0.3, 1.5 square); a four-sided obelisk 0.40
at the base tapering to 0.25, to 2.2; a bronze claw of four talons holding a crystal lens 0.3 across at its top (to
2.6). Slim enough to rise above 1.3.

**3. How it works.** Neutral, older than both factions (its own weathered language: neither Court nor Concord):
pale limestone blocks, worn soft at the arrises, bands of old bronze (green verdigris) clamping the courses, glyphs
climbing the faces in a spiral, moss and ivy creeping up the foot, a crack down one face patched with bronze. The lens
in the claw. Units stand round the plinth (watch radius 1.6).

**4. Parts by LOD.** LOD 0: blocks with chipped arrises, bronze bands with studs, carved glyphs (normal map plus
emissive), claw talons, lens facets, ivy cards. LOD 1: obelisk, bands, claw, lens, plinth courses. LOD 2: obelisk,
plinth, lens.

**5. Materials and colour.** Stone (pale, weathered), bronze (copper with verdigris), lens (glass), moss and ivy.
Unheld: the lens and glyphs dark grey (#8a8a8a per the 2D view). Held: lens and glyphs glow in the holder's colour.
Team colour lives only in the light (correct for a neutral).

**6. Animation.** Held: the lens turns slowly and a pale beacon rises from it with pulses of sight every 2 s. No
construction, no damage stages beyond chips and a darker crack (it cannot be destroyed by play: hp 1 and neutral).

**7. Lights.** The lens and glyphs (holder colour, strong at night), the beacon (a soft vertical beam sprite).

## B17. The Bloom (Court ground cover; not a kind but drawn by `terrain.js`)

**1. Role.** The Court's living ground: buildings may only stand on it, Court units are faster on it. Read: *ground
that is subtly alive*, without ever dominating the map. Owner's rules: **never dominant, no coloured edge, subtle even
streaks.**

**2. Look.** A fine mycelial net of pale streaks laid evenly over the ground (thin, branching veins at about 6-10 per
tile, no clumps, no big blotches), slightly lifting the ground's green-ness and lushness (grass a touch fuller and
darker on it), very sparse tiny pale flowers (1 per 2 tiles) and moss cushions at the foot of Court buildings only.
The streaks take a neutral fey colour (pale silver-green), not the team colour. At the edge the net simply thins out
over about half a tile: no rim line, no glow, no tendrils. On snow and sand the streaks darken to a teal ink so they
stay visible (as in the 2D note) but at the same low contrast.

**3. Legibility without an edge.** The placement ghost (`overlay.js`) shows where building is allowed when a Court
building is being placed; that, not a rim, answers "where is my Bloom". By default the net's contrast is low (about
10% over the ground's own variation).

**4. Detail by distance.** One tiling mask texture (the net), cut out by the per-tile strength, coloured per tile by the
ground; no geometry. At night the veins glow very faintly fey green, with a few rising spore motes per screen (not per
tile).

**5. Life.** A very slow pulse of light along the veins (a wave travelling outward from the Heart Grove and Bulbs every
8 s, 5% brightness), only visible at night. Healing Bloom (the Oracle's patch) is an effect over it, not the Bloom.

**6. Risks.** The 2D top-down layer (render.js) draws an owner-tinted rim; the owner has since asked for none. Do not
port that rim.

## B18. Thornwall (the Oracle's spell growth; owned by `fx.js`, drawn as a model)

**1. Role.** A round thicket of briars 3.2 across (a solid force field of radius 1.6, `raise_field` in the sim) that
no ground unit can pass for 8 s; whoever stood there is pushed out. Read: *a dome of thorny canes heaving out of the
earth*.

**2. Look.** Gnarled briar canes (the Thornspitter's cane kit) twisting up through a lattice of arching bramble stems,
densest and highest (0.8) round the rim and lower (0.5) over the middle, hooked thorns, serrated leaves, wild roses in
team colour, sap glowing along the canes; built as a rim of 8 arc segments plus a middle tangle, so it reads as a
closed round barrier. Stages over its life: heaving up out of torn earth (0.4 s), full, browning and shedding (last
2 s), drooping and sinking back (0.5 s). Massive kinds (Behemoth, Landship, landed Dragon) trample it: the segments
they cross flatten.

**3. Note.** The 2D oblique art drew it as a 2x2 building; the sim's spell is a disc of radius 1.6 (the description
calls it a ring). Model the disc at its true size.

---

# F. Faction overview

## F1. Shared vocabulary (identical on every kind)

| Element | What it is, everywhere |
|---|---|
| **Bark** | Kit `bark` with ridges along the growth; barkDark in fissures; moss on the shaded (north) side and in crotches; lichen spots on the old (Shrine, Thornweaver, Behemoth scutes). Never smooth: limbs taper, fork, swell at knots, flare into roots. |
| **Living wood (worked)** | Where the fey shaped a tree: grain visible, edges rounded by growth, never sawn. Decks are planks *grown* flat (rounded edges, bark at their sides). |
| **Leaf** | Card sets in five species, one look each: broadleaf (oak-like, Heart Grove, Glade), needle tiers (Eyrie), strap (willow, Moonwell), gold (Shrine), violet-black (Bower). Two or three tints per mass, browning with damage. |
| **Moss** | Kit `moss`: cushions as displaced lumps with a soft edge card, never flat paint alone; hanging moss as curtains of cards. |
| **Stone** | Fieldstone dry-laid with moss in the joints (footings, steps, cairns); moonstone (pale blue-white, carved: Moonwell, Sanctum); never mortared brick. |
| **Woven wall** | Wattle: upright stakes, rods woven through in rows, the rim wrapped; daub (warm ochre clay) behind it on halls. Same weave texture on baskets and panniers. |
| **Shingle** | Leaf shingles: big overlapping leaf-shaped scales pegged in courses on a roof or dome, tips curling at the ridge; dyed in team on roofs (the Court's "painted roof"). |
| **Lashing** | Withy or sinew bindings at every joint of poles and ribs (three turns and a frap); hinges are withy loops; pegs are wooden. No nails, bolts or rivets. |
| **Metal** | Only moonsilver (pale cool silver, polished on edges, for blades and fittings) and pale gold (circlets, wire, gilt carving, the Glade's spire). No brass, no iron. |
| **Lantern** | [seedLantern]: a glass bead the size of a fist (0.05) in a withy cage, hung on a cord, warm amber at night; the lumen variant holds a fey wisp (green-white). |
| **Rune** | Angular carved strokes cut into stone or wood, glowing amber (shrines) or team tint (yard gems); the same alphabet everywhere (one rune atlas). |
| **Banner** | [banner]: a peeled withy rod across the top, hung from a cord or a bough, team cloth with a swallow-tail, a pale border and the Court sigil (a pale seed with a sprout, in a ring); waves on one shared cloth clip. |
| **Fey armour** | Leaf-scale lamellae laced in rows on leather (Archer light, Thornspear bark-hard), bark plates for pauldrons and greaves; moonsilver only on blade edges and masks. |
| **Fey cloth** | Linen (cream, Oracle), wool (dyed, Stormcaller), felted moss-wool (Sprig hoods), gauze (Bower veil). Hems weighted, folds hanging. |
| **War paint** | Earth pigment in team on beasts: chevrons, bands, claw marks, a blaze; matte, slightly flaked, following the body's form (wraps round, not stuck on). |
| **Fey glow** | Fey green-white (`fey`), moon blue (`moon`), warm lamp amber (`lamp`), aether cyan (`aether`); kind-specific: witch-green (Glimmerwing, Spitter acid), violet (Bower, Veilblade), heartwood amber (Shrine), ember (Dragon). |
| **Fey death** | People: sag and fade into rising petals and motes, no corpse. Beasts: fall and lie 1.6 s. Buildings: wilt, sag, sink, leave a mound (B0). |

## F2. Team colour on the Court

Team is worn, grown or painted, never plated: **dye** (cloth, hides, shingles, cord) is the team colour desaturated
about 15% and darkened about 10%, with the fibre's texture showing through and lighter where it is worn (hems, ridges,
edges); **blossom** (crowns, heather on moss, briars, lily) is the team colour lifted toward pale at the petal edges;
**tinted crystal and glow** (Sanctum spire, pods, hourglass, egg veins, yard gems) mix the team colour with the fey
glow. Every kind's sheet names where its third of the top view comes from. Check each in red, blue and yellow: blue
must not vanish into the moon light and yellow must not read as the gold of the Glade and the Shrine (keep the gold
parts small or deepen them toward bronze if yellow fails).

## F3. Silhouette line-up (see `court_lineup.svg`)

From the side, smallest to largest, each one a different shape:
* **Sprig** (0.46): a hooded drop over a trailing wisp; no legs. The only floating ground unit.
* **Veilblade** (0.56 crouched): a low forward-pitched figure with a long horizontal scarf streak.
* **Briar Archer** (0.71): slim and upright, a tall bow on the left, a quiver diagonal on the back.
* **Lumen Oracle** (0.70, staff 0.95): a bell-shaped robe to the ground and a hooked staff with a hanging lantern.
* **Thornspear** (0.78 with crest): upright, broader shoulders, a 1.2 spear on the diagonal far past its height.
* **Stormcaller** (0.86 with antlers): a robe, a humped fur mantle, wide antlers, a forked staff.
* **Bog Spitter** (0.42 high, 0.80 long, 0.62 wide): a low flat wedge, wider than tall.
* **Dire Wolf** (0.48 at the shoulder, 0.85 long): tall-legged and lean, a level back, a tail.
* **Thornweaver** (0.50 knees, 1.10 span): a ring of bent legs round a big abdomen, forelegs raised with a web.
* **Thornback Boar** (0.56, quills 0.70, 1.0 long): forward-heavy, a wedge head low, a spiny shoulder crest.
* **Mossback Behemoth** (1.30 shell, 1.62 rails, 2.5 long): a domed hill on four columns with a howdah.
* Fliers, from above: **Swarm** a loose knot of nine dots (0.8); **Glimmerwing** a four-panel moth with trailing tails
  (2.1 span); **Dusk Owl** a round-headed broad-winged bird with a short tail (2.6); **Roc** long rectangular wings with
  fingered tips and a long fanned tail (3.0); **Elder Dragon** bat wings with fingers and a long neck and tail (5.2).
* Pairs that could be confused and what separates them: Archer / Thornspear (bow vertical vs spear diagonal, crest);
  Oracle / Stormcaller (pale robe and lantern vs dark team robe, fur hump, antlers); Wolf / Boar (lean tall vs heavy
  low, crest); Owl / Roc (round head, short tail, round tips vs white head, long tail, fingers); Lanternshroom / Bulb
  (size, opaque cap vs translucent onion); Thornspitter / Quillspire (low rosette with a turning head vs tall cone with
  a quill crown); Heart Grove / Eyrie / Shrine (round broadleaf crown with a hall vs flat needle tiers with nests vs a
  squat split gold oak with antler limbs).

## F4. Size table (tiles; r from `data.json`; "fits" = the body within 1.1 r)

| Kind | r | 1.1 r | Length | Width | Height | Fits | Class | Air height |
|---|---|---|---|---|---|---|---|---|
| Sprig | 0.30 | 0.33 | 0.20 | 0.24 | 0.46 | yes | inf | |
| Briar Archer | 0.32 | 0.35 | 0.20 | 0.24 (bow 0.62 tall) | 0.71 | yes | inf | |
| Thornspear | 0.34 | 0.37 | 0.22 (spear 1.20) | 0.26 | 0.72 (crest 0.78) | body yes; spear reaches past (a weapon) | inf | |
| Lumen Oracle | 0.32 | 0.35 | 0.26 hem | 0.26 | 0.70 (staff 0.95) | yes | inf | |
| Veilblade | 0.34 | 0.37 | 0.30 crouched | 0.24 | 0.56 crouched / 0.68 | yes; scarf past | inf | |
| Stormcaller | 0.36 | 0.40 | 0.28 hem | 0.32 antlers | 0.70 (antlers 0.86) | yes | inf | |
| Thornweaver | 0.50 | 0.55 | 0.80 body | 1.10 legs | 0.50 (forelegs 0.70) | yes | med | |
| Dire Wolf | 0.40 | 0.44 | 0.85 (+0.32 tail) | 0.18 | 0.48 | yes; tail past | med | |
| Thornback Boar | 0.48 | 0.53 | 1.00 | 0.36 | 0.56 (quills 0.70) | yes | med | |
| Bog Spitter | 0.42 | 0.46 | 0.80 | 0.62 | 0.42 | yes | med | |
| Mossback Behemoth | 1.15 | 1.27 | 2.50 (shell 2.0) | 1.60 | 1.30 (howdah 1.62, pole 2.0) | yes; snout tip just past | large | |
| Glimmerwing | 0.85 | 0.94 | 0.55 (+0.40 tails) | 2.10 span | 0.16 body | wings past | med | 1.7 |
| Stinger Swarm | 0.40 | 0.44 | cloud 0.80 | 0.80 | cloud 0.45 | yes | med | 1.05 |
| Roc | 0.70 | 0.77 | 1.30 | 3.00 span | 0.30 body | wings past | med | 1.45 (dives to 0.4) |
| Dusk Owl | 0.70 | 0.77 | 0.95 | 2.60 span | 0.42 body (+ panniers 0.20) | wings past | med | 1.55 |
| Elder Dragon | 1.10 | 1.21 | 4.60 (torso 1.50) | 5.20 span | landed 1.00 shoulder, 1.80 head | torso yes; neck, tail, wings past | large x1.5 | 2.0 |

| Building | size | fill | bulk max | bulk here | slim / see-through parts | Class |
|---|---|---|---|---|---|---|
| Heart Grove | 4 | 3.7 | 2.60 | 2.6 trunk, gallery, huts | crown masses to 3.6 | bld-l |
| Lanternshroom | 2 | 1.7 | 1.30 | 1.30 cap | none | bld-s |
| Bloom Bulb | 1 | 0.7 | 0.65 | 0.62 | none | bld-s |
| Glade Court | 3 | 2.7 | 1.95 | 1.9 arch | spire 2.7, tower spires 2.2 | bld-l |
| Moonwell | 3 | 2.7 | 1.95 | 0.8 stones | birch arch 1.9, willows 2.2 | bld-l |
| Starlit Sanctum | 3 | 2.7 | 1.95 | 1.4 prisms | crystal spire 2.7 | bld-l |
| Brood Hollow | 3 | 2.7 | 1.95 | 1.6 hill | totem 2.2 | bld-l |
| Primal Den | 3 | 2.7 | 1.95 | 1.9 ribs | horns 1.5 | bld-l |
| Skyroot / Moonlit Eyrie | 3 | 2.7 | 1.95 | 1.3 knoll, trunk | tiers 1.3-2.6 (needle cards) | bld-l |
| Thornspitter | 2 | 1.7 | 1.30 | 0.4 rosette | stalk and head 1.5 | bld-s |
| Quillspire | 2 | 1.7 | 1.30 | 0.9 bulb | cone 2.0, quills 2.5 | bld-s |
| Heartwood Shrine | 3 | 2.7 | 1.95 | 1.95 crown | dead limbs 2.4 | bld-l |
| Nightshade Bower | 3 | 2.7 | 1.95 | 1.95 dome | crescent 2.35, trees 2.4 | bld-l |
| Dragon Roost | 3 | 2.7 | 1.95 | 1.6 egg, stones 1.4 | none | bld-l |
| Ancient Spire | 2 | 1.7 | 1.30 | 0.3 plinth | obelisk 2.2, lens 2.6 | bld-s |

## F5. Sub-assemblies to build once and share

| Name | Used by | Contents |
|---|---|---|
| `feyBody` / `feyHead` | all six fey + riders | the humanoid mesh at fey proportions (8 heads), three skin tints, ears, eyes (glow channel), four hair styles; clothing layers fitted to it |
| `leafScale` | Archer, Thornspear | laced lamellae panel, light and bark-hard variants |
| `feyBoots`, `leafTrim` | fey | wrapped soft boots; a strip of small leaves along a hem |
| `feyBow` + quiver + thorn arrow | Archer, Behemoth riders | yew recurve with horn nocks and string bones; quiver; arrow (also the projectile model) |
| `feySpear` | Thornspear (rack props in the Glade) | ash haft, moonsilver leaf blade, socket binding, pennant |
| `feyStaff` | Oracle (crook), Stormcaller (forked) | one grown-staff generator with two heads |
| `feySickle` | Sprig (sickle), Veilblade (long blades) | hooked moonsilver blade, wrapped grip |
| `seedLantern` | buildings, Oracle, Owl, Behemoth | bead in a withy cage on a cord; amber, lumen, violet (witch-light) variants |
| `banner`, `ribbon`, `sigil` | buildings, Thornspear pennant | team cloth on the shared wave clip; the sigil texture |
| `furShell` + fur flow texture | Wolf, Stormcaller mantle, Glimmerwing body, Boar bristles | 2-4 skinned shell layers with tip cards on the outer edge; flow-aligned colour and bump |
| `featherGroups` | Roc, Owl, Roost parent bird | primary fan (separate cards), secondary strip, covert rows, tail fan; eagle (fingered) and owl (rounded, fringed) variants |
| `insectWing` | Glimmerwing, Swarm | scaled moth wing surface with fringe; hornet membrane card and blur disc |
| `membraneWing` | Dragon | fingered bat wing with panel membrane and scalloped edge |
| `barkLimb`, `rootFoot`, `buttress` | every tree building, Thornspitter canes, Roost roots | tapering limb along a path with knots and bark; root flare where wood meets ground |
| `leafCards` (5 species), `blossom` | trees, Behemoth, Hollow, Roost | foliage cards on the kit's wind sway; team blossom cards |
| `mossCushion`, `fieldstone`, `moonstone`, `fern`, `toadstool`, `bracketFungus` | every building | ground dressing |
| `crystal` (prism cluster, tintable) | Sanctum, Moonlit Eyrie, Heart Grove keystone, Spire lens | n-sided pointed prisms, faceted, inner light |
| `wattle`, `leafShingle`, `thatch` | Heart Grove huts, Glade, Bower, Hollow fence, baskets, panniers | woven panel; pegged shingle courses (team dye) |
| `runeStone`, `runeGem`, `yard` | buildings | menhir with a rune; gem on a plinth; the yard plot and its ring |
| `growthCocoon`, `dmgKit` | every building | the shared first-half growth form; wilting, split bark with sap, torn cloth, cracked glass, litter |
| `hatchCocoon` (fx) | Brood Hollow hatches | a cocoon sized to the beast that splits open at the spawn point |
| `barkCharm` | every Court unit but the Sprig (Barkskin Charms excludes workers) | a small carved bark charm on a cord; tier 1 one charm, tier 2 two plus a bracer, tier 3 a bark gorget |
| motes, spores, mist, petals (fx) | everything fey | shared particle looks |

## F6. Upgrades that show (one small per-instance "upgrade bits" field, if the rig allows)

Barkskin Charms (every Court unit but the Sprig, 3 tiers): [barkCharm] on fey and a bark charm braided into beasts' collars or
harness. Silverthorn Tips (fey weapons, 3 tiers) and Feral Fury (beasts, 3 tiers): no geometry; a slightly brighter
weapon edge / war paint per tier. Heartwood Hafts (Thornspear), Venom Glands (Spitter), Patient Hunter (Archer, the
glowing arrow is a state), Farsight Runes (Archer and Stormcaller: a glowing rune band), Heartwood Sap (Thornweaver:
faster hourglass pulse), Grow Coal Roots (Heart Grove addon geometry), Moonlit Roost (the Eyrie's refit). If the rig
cannot carry per-instance upgrade bits, drop all but Coal Roots and the Moonlit Eyrie (those are real state).

## F7. Decisions the lead should confirm

1. **Hatching instead of doors at the Brood Hollow** (B7): a hatch cocoon at the spawn point (needs `fx.js` and
   `actors.js`). The alternative, a cave mouth big enough for a Behemoth and a Roc, breaks the height budget.
2. **Dusk Owl cargo** (U15): twin panniers slung close under the belly (as the 2D art), or one gondola in the talons.
3. **Elder Dragon budget** (U16): 1.5x the large class at every LOD, as the one boss on the field.
4. **Flying heights** proposed in F4 (Swarm 1.05, Roc 1.45, Owl 1.55, Glimmerwing 1.7, Dragon 2.0) for `actors.js`.
5. **Fey run cadence**: units move about four times faster for their size than real people; a real cadence would make
   legs blur. Proposed: about 2 cycles a second with long strides and a flight phase (Archer 1.4 tiles a cycle); the
   rig owner should set one rule for all humanoids.
6. **No brass on the Court** (F1): the 2D Thornspear's brass collar becomes moonsilver.
7. **Upgrade visuals** (F6) need one per-instance field.

## F8. Where the data and the 2D art disagree (or the owner's newer word overrides the art)

* **Bloom edge**: `render.js` (top-down) draws the Bloom with an owner-tinted rim, glow and tendrils; the owner now
  wants no coloured edge and subtle even streaks (B17). The 3D must not port the rim.
* **Thornwall**: the oblique art draws a 2x2 building with a remaining-life variant; the sim makes it a force field
  (`raise_field`, a disc of radius 1.6, not a building), and the unit's text calls it "a ring about three tiles
  across". Model the 3.2-wide disc (B18).
* **Thornweaver**: `data.json` calls it an "ancient weaver of the deep wood", tags it `fey` (not `beast`) and has it
  called at the Moonwell with the fey casters; both 2D arts make it a giant spider. Kept as the spider (approved);
  it crawls out of the Moonwell's pool, and as `fey` it takes Silverthorn Tips, not Feral Fury: dress it with fey
  marks (the team thread, the sigil), not beast war paint.
* **Moonlit naming**: the conversion is named "Moonlit Roost" in `data.json` (`eyrie.convert.name`), the result
  "Moonlit Eyrie" (`mooneyrie`), and the owner's notes call the late building "Moonlit Roost": one thing, two names.
* **Brood Hollow outputs**: the data hatches the Behemoth (3 charges) and three flyers there, but the 2D art's cave
  mouth is a small dark arch with no room for them (see F7.1).
* **Glimmerwing's source**: the Sanctum's text says it unlocks the Glimmerwing, while `glimmerwing.requires` is
  `mooneyrie` only (which needs a Sanctum through the conversion): consistent in play, misleading in the text.
* **Dusk Owl**: carries 8 supply; the oblique shows at most 4 passenger heads. Fine as a convention (one head per 2
  supply), but say so in its tooltip if players are confused.
* **Thornspear**: the 2D art gives it a "brass collar" on the spear; brass is the Concord's material (F7.6).
* **Sizes**: the oblique sprites are drawn 1.1-1.35 times larger than the 3D scale rule (an Archer 33 px tall, about
  1.0 tile); the 3D follows DESIGN.md's heights, so units will look smaller against buildings than in 2D.
* **Elder Dragon's span** (5.5 in the 2D comment) against radius 1.1: allowed for wings, but the landed dragon's tail
  and neck reach 2.3 past the radius; the sim's collision will not match the model there.


## F9. The lead's decisions on F7 (binding for artists)

* **Brood Hollow output:** a hatching cocoon at the spawn point, as proposed; the Hollow's mouth stays a den for the
  small beasts only. The cocoon is a shared effect (`fx.js` draws it, `actors.js` asks for it).
* **Dusk Owl cargo:** two panniers slung close under the belly, as in the approved 2D art.
* **Elder Dragon budget:** 1.5 times the large class at every level of detail (there is one on the map at most).
* **Flying heights:** raised so every aircraft clears the 2.8 building bulk; the figures are in `concord.md` G.7
  (Swarm 3.0, Roc 3.3, Owl 3.4, Glimmerwing 3.5, Dragon 3.9, body centre above the ground).
* **Running pace:** one rule for every person-shaped unit of both factions, set by the humanoid rig: about two steps
  a second with long strides at the unit's `speed`; the rig's `stride()` decides, artists do not.
* **No brass on the Court:** moonsilver and pale gold only.
* **Upgrade visuals:** kept; the rig carries a small per-instance field for them.
* **Thornweaver:** stays the ancient giant spider of the approved art, on the crawler rig, moving slowly and
  deliberately (not a twitchy spider, and not clockwork like the Concord's).
* **Drawn size:** models are authored to the scale rule exactly. The engine applies one global unit draw scale
  (a setting, default about 1.15, as the 2D views draw units a little over their collision size) so the owner can tune
  how large units read against buildings without any model changing.
