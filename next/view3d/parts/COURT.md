# Verdant Court parts library

`import * as C from '../parts/court.js'` inside a model's `build(K, { lod })` (view3d/MODELS.md). Every builder has
the shape **`part(K, o) -> { sockets, bones, ...pose data }`**:

* `o.bone` is the bone the part hangs on (default `root`). `o.pos`, `o.rot` and `o.scale` place it in that bone's
  frame, and `o.m` (a Matrix4) is applied first. Use `m: K.restWorld(bone).invert()` to give model-space coordinates.
  `o.bit` and `o.unless` tie the whole part to a variant bit. `o.variant` is each builder's own style option. `o.lod`
  overrides `K.lod`, and `o.name` prefixes the bones the part makes.
* `sockets` are points in the parent bone's frame; register the ones you need with `K.socket`. `bones` holds the
  names of the bones the part made. When a part moves, it also returns a plain object (`wing`, `tail`, `cloth`,
  `growth`, `hatch`) to keep in build()'s `data`, and the matching pose helper turns those bones from rest inside
  `pose()`.
* Soft parts take `o.weights(x, y, z) -> { bone: w }` in model space instead of `o.bone`. Give them the body's own
  weights so a coat or plumage bends with the skin under it.
* Every triangle is tallied under a `court.<builder>` label, so a budget overrun names the part.
* Materials are kit descriptors (`C.mats(K)`) over the Court's own detail layers (`court.*`, painted in
  court_tex.js, about 17 layers once all are used). Hue is in vertex colours. Team colour comes from descriptor
  `team`: dyes, blossom and tinted crystal.
* Every alpha-tested thing (fur locks, feathers, leaves, ferns, runes, sigils) is `alpha: 'cutout'`, the kind's second
  draw call. Nothing uses `blend`. Halos are `K.light`.

Gallery: `view3d/parts/gallery_court.html` (links to `viewer.html?m=../parts/gallery/court_*`). Sheets:
`node dev/parts_court.js [animal wings fey archer bay trunk misc] --out dir`. A sheet is `court_<model>_sheet.jpg`
(six views) or `_lods.jpg` (LOD 0/1/2 from the game camera and close).

## Coats and wings (court_creature.js) — sheet: animal, wings, misc

| Builder | Options | Sockets / bones / pose | Tris L0 / L1 / L2 (as in the gallery) |
|---|---|---|---|
| `coat(K, kind, o)` | `'wolf' 'grey' 'brown' 'boar' 'mantle' 'moth'`; seed, saddle, belly, legY, tone, extra | returns fn(x,y,z,nx,ny,nz) -> Color | — |
| `furCoat` | **the coat itself (shell fur)**: rings, weights or bone, coat, shells (5-6 / 3 / 0), length, lean (how far the tips lie back along the flow, 1.5), droop, under (underfur colour), tipDark (dark guard tips where the coat is dark), seg, steps, s | — | torso 5 shells of 12x16: 1,900 / 380 / 0; whole coat test 3,900 / 650 / 0 |
| `furBody` | rings (loft rings), coat, coatOpt, rep, seg, steps, up | — | torso about 1,300 / 300 / 110 |
| `furShell` | rings or path+radius, s:[s0,s1], around:[a0,a1], layers, length (n or fn), width, lift, flow, droop, rows, cols, color (hex or coat fn), tone, seed | — | ruff 9x9x3: about 1,300 / 160 / 50. Every shell on the coat test: 4,660 / 850 / 70 |
| `featherWing` | variant eagle/owl, side, arm [h,f,m], chord, primaries, secondaries, tint | shoulder, elbow, wrist, tip; bones humerus, forearm, hand, primaries[5], secondaries[4], tertials; `featherWingPose(P, wing, k, flap)` | one wing about 1,000 / 330 / 150 |
| `featherTail` | variant, length, feathers, tint | base; bones base, fan[5]; `featherTailPose(P, tail, k, lift)` | about 200 / 70 / 20 |
| `plumage` | rings, s, around, rows, cols, size, variant, tint, lift, flow | — | 10x12 rows: about 480 / 120 / 40 |
| `insectWing` | kind moth/hornet, span, side, tint | root, tip; bones fore, hind (or wing); `insectWingPose(P, w, beat)` | 30 to 100 |
| `membraneWing` | side, span, chord, fingers, tint, boneColor | shoulder, wrist, thumb, tips[]; bones base, humerus, forearm, finger0..3; `membraneWingPose(P, w, k, flap)` | about 1,100 / 400 / 200 |

## Fey figure (court_fey.js) — sheet: fey, archer

Joints are read from the skeleton (`K.restWorld`), and the bone names default to `C.HUMANOID` (view3d/anim/humanoid.js).
Limbs are skinned to their own bone and blended into the bone above near the joint.

| Builder | Options | Sockets / bones | Archer's share L0 / L1 / L2 |
|---|---|---|---|
| `feyBody` | bones, boots, skin, build slim/lithe/broad, head, hair crop/long/braid/none, hairColor, eyes, ears | back, belt, crown, eyes, hood | 1,580 / 380 / 112 |
| `feyHead` | bone, skin, hair, hairColor, eyes, ears, size | crown, eyes, hood | in feyBody |
| `leafScale` | bones, build, pieces [cuirass skirt pauldrons bracers greaves], color, trim | — | 1,000 / 230 / 44 |
| `feyBoots` | bones, color, cuff | — | 400 / 100 / 28 |
| `leafTrim` | bone, center, radius, count, size, species, tilt, axis | — | 2 per leaf |
| `feyBow` | bone (prop_L), string (bone), length, team | nock, top, bottom, rest; bones string | 360 / 110 / 36 |
| `thornArrow` | length, team | nock, tip | 60 / 20 |
| `quiver` | bone (pack), arrows, length, team | mouth | 160 / 70 / 32 |
| `feySpear` | head leaf/thorn, length | tip, butt | about 150 / 70 |
| `feyStaff` | head crook/forked/orb, gem, length, team | head (plus a K.light), butt | about 450 / 230 / 90 |
| `feySickle` | size | tip | about 100 / 50 |

The whole archer comes to **3,820 / 872 / 299**, inside the infantry budget of 4,000 / 1,000 / 300 (court_archer).

## Nature (court_nature.js) — sheet: trunk, misc

`barkColor`, `barkLimb` (path, r, species oak/pine/birch/yew/silver/dead/moon, knots, burls, moss, lichen, stub; sockets base, tip,
along(t)), `rootFoot` (r, roots, reach, height; sockets top, roots), `buttress` (r, n, height, reach, thick),
`leafCards` (species broad/needle/strap/gold/violet, items or crown {center, radius, count, size}, damage; K.cards
sways in the wind; `bit` / `unless` now reach the cards), `blossom` (team amount, crown, size; also takes `bit` / `unless`), `mossCushion`, `fieldstone` (size, moss, lichen, sink),
`moonstone` (form block/slab/menhir, runes), `fern`, `toadstool` (count, cap, height, glow; caps team-dyed, gills
glow), `bracketFungus`, `crystal` (count, height, color, team 0..1), `stickNest` (r, h, eggs, egg, down, silver: a raptor's nest of sticks, about 900 / 260 / 40). Ground: `groundPatch` (r, color, seed) and `groundTrail` (path, w): worn ground whose coverage frays out into the terrain at a ragged, speckled edge (layers `court.plot`, `court.trail`, cutout): never a flat base plate. The old oak's foot with a 160-card crown comes
to about 9,000 / 2,700 / 900.

## Woven and laid work, lights, cloth, damage (court_craft.js) — sheet: bay, misc

`lashing`; `wattle` (w, h, stakes, arc, daub, peeled; LOD 0 weaves every rod, about 6,000 for a 0.55 by 0.62 panel,
so keep it for close views; LOD 1 is a painted panel with real stakes, about 250); `leafShingle` (form cone/dome/
gable/skirt, team-dyed, curl, lite (flat two-step leaves of one column over a painted roof, for small cones such as
the Glade's towers); sockets apex, eave; a cone of r 0.82 is 12,200 / 1,600 / 320); `thatch` (cone/gable,
courses); `lantern` (kind amber/wisp/violet, size, cord, cracked; a K.light at the bead; bones swing; sockets hang,
light); `banner` (w, h, tail, sigil, border, cords; bones cloth[3]; `clothPose(P, cloth, ph, wind)`); `ribbon`;
`emblem` (carved); `runeStone`; `runeGem` (K.light); `yard` (size, lights, door, lightsBone: a bone of the model's own for the standing lights, so a growth clip can
bring them last; sockets lights, door, path);
`growthCocoon` (`growthPose(P, growth, k)` scales the cocoon and roots bones; pass `lod: lod + 1`, it is only seen
half the build); `hatchCocoon` (`hatchPose(P, hatch,
k)`); damage kit `dmgKit` = brokenBough, sapSplit, tornCloth (cloth chain), litter, embers; `barkCharm` (tier 1-3).

### How the coat is built (second pass)

Three layers, each still reading when the next is gone:
1. **The painted skin** (`furBody` with `coat()`) carries the pattern: the saddle, the pale chest, belly and legs, a
   dark muzzle and ear backs, agouti mottling. At LOD 2 (no shells) it is the whole coat.
2. **Shell fur** (`furCoat`): copies of the skin pushed out along the normal. Each is cut against one of four
   strand-density layers (`court.shell0..3`, thinner and sparser toward the top, layer 0 a dense undercoat). They
   lean back along the flow and droop, run from pale warm underfur at the roots to the coat's colour and dark guard
   tips, and cast no shadow (in the shadow map they would black out the skin and each other). The fur materials take
   little baked occlusion for the same reason.
3. **Long hair** (`furShell`): many thin cards, each a clump of a hundred fine tapering hairs with shorter hairs at
   the sides (no solid outline). Use them only where the coat is long: ruff, mane, breeches, tail brush, belly fringe.
Sheets: `before_animal_sheet.jpg` / `after_animal_sheet.jpg`, `after_animal_lods.jpg`, and fur on / off
(`after_animal_close.jpg`, `after_animal_close_bare.jpg`; variant `bare` on court_animal hides the shells and cards).

## What the rig lacks (for the rig's author)

1. **Card normals on the back face.** For two-sided cutout parts, three.js flips the normal on back faces
   (`normal *= faceDirection` in normal_fragment_begin), and the rig keeps that. Fur locks and feathers carry the
   body's normal (`keepNormals`), and the parts wind every card so its front faces that normal (`faceOut`), but seen
   from behind a lock is lit as if it faced into the body. Ask: under `RIG_CUTOUT`, do not flip the normal for
   back faces (or flip it only when a per-vertex flag says so). K.cards leaves have the same problem.
2. **A soft sheen (velvet term)** for fur, moss, felt and cloth, for example
   `outgoingLight += diffuse * pow(1 - |N·V|, 2.2) * k`, with k from a material field (`sheen` 0..1). Without it the
   body fur reads smooth and a little plastic from the game camera. The demo patch used k 0.6 for fur, 0.35 for moss
   and dyed cloth, 0.25 for linen and feathers.
3. **Alpha to coverage** (or a dithered alpha below the 0.42 cut) for cutout parts. Shell fur fakes the thinning
   with four layers of different density, because the cut is fixed. With coverage, each shell's strands would also
   soften at their edges, and long hair would not break into hard lines at game distance. A per-part alpha threshold
   would let one density layer serve every shell height.
4. **No flow-direction attribute is needed.** The hair runs along each surface's uv v, which the builders lay along
   the flow.

## Known weak points

* The fur from the game camera reads as a grey body with a shaggy ruff; up close the lock cards look jagged
  (point 3 above), and the body skin is smooth without a sheen.
* Spread primaries still read a little like a comb from below. A folded wing is compact; the coverts' pale bases
  show at the leading edge.
* The fey figure is simple (mitten hands, a cap of hair, tube limbs). It is good for its budget, not for close-ups.
* Painting the detail layers costs about 15 s of page time the first time all of them are used (per-pixel JS
  painters). Bake the canvases to PNG before the game loads them.
* The yard's team tint is gone, because vertex colours cannot carry the owner's colour. Tinted plot edges need a
  team-masked layer.
* The woven wattle and individual leaf shingles at LOD 0 are heavy (see above): use them on one hero building, not
  on every hut.

## Building budgets (after the Lanternshroom, Glade and Moonwell)

The library's defaults were lightened for buildings: `fieldstone` subdivides by size, `toadstool` keeps 2 stems at
LOD 1 and 1 at LOD 2, `lantern` is a bead alone at LOD 2, `rootFoot` has no roots at LOD 2 and 60% of them at LOD 1,
`banner` is 6 by 8 quads at LOD 0 and has no border beyond it, `moonstone` menhirs lose rows by LOD. The heaviest
pieces left in a building are `barkLimb` (about 1,500 a trunk at LOD 0) and LOD 0 shingle courses.

## The hunters' kit (court_hunt.js) — the five Court people

What the Briar Archer, Thornspear, Lumen Oracle, Stormcaller and Veilblade carry (the Thornweaver is a great spider,
built on the many-legged rig, not one of them) and wear over the body.
Since the owner's review of 24 Dec (DESIGN.md section 9) a figure is one continuous skin with its clothes painted
on, so this is only the true add-ons, rigid or on cloth bones. The clothes themselves (tunic, jerkin, leggings and
wraps, bracers, belts, the Thornspear's bark lames and greaves, the casters' robes, war paint) are flat colour and
pattern sheets for the painter: `gallery/court_paint.html`, the five front and back in three team colours, with
notes and swatches. Hunters' gear, hand-made and worn: wool, hide, bark, horn, antler, cord, a steel knife. No brass,
no glowing jewellery; the only light is the Oracle's seed-lantern. Women: the Archer, the Oracle and the Veilblade.

`C.hunter(K, unit, { figure, hood })` builds one whole figure (bones, a STAND-IN body dressed with body.js's
garments until the painted skins exist, and the kit) and returns body.js's F; keep `F.huntCloth` in build()'s data
and call `C.hunterPose(P, unit, clip, phase, data)` in pose(): the rig's pose, then the cloth bones the kind's set
lacks swung from rest (hanging, streaming back in a run). `figure: (FIG) => BH.figure(K, lod, options, FIG)` puts
the Court's sculpted heads on (the library does not import base_head.js itself). `hood: 'up' | 'down'` raises the
hood or throws it back (defaults: Veilblade up, Archer, Thornspear and Oracle down). `C.HUNTERS`,
`C.hunterPreset(unit)`, `C.hunterClips(unit)`. Gallery:
`gallery/court_hunt_<unit>.js` (`opts={"hood":"up"}`).

| Builder | What | Options | Tris L0 / L1 / L2 |
|---|---|---|---|
| `hunterCape(F, o)` | cape, cloak, mantle or capelet from the shoulders, rounded over them from a collar row, open or closed at the front, the hem cut into ragged tongues; one-sided outside and lining (another cloth, often the team's); on the rig's cloak chains (made if missing) | len, span (deg), off, drop, spread, rag, zones [{u0,u1,t0,t1,mat}], lining, cols, seed | 240 / 72 / 8; returns { surf(u, t, lift), weights } |
| `hoodUp(F, o)` | the hood raised: a cowl standing out over the pointed ears, its point lying back, lined (rigid on head) | mat, lining, size, ears | 160 / 50 / 16 |
| `hoodDown(F, o)` | the hood thrown back: rolled at the nape, its crown on the shoulder blades | mat | 128 / 48 / 0 |
| `beltKit(F, o)` | leather pouches with flaps, horn toggle, a sash's two tails (skirt_L) | y, pouches, sash (mat) | 40-100 / 16-40 / 0 |
| `antlers(F, o)` | stag's antlers on a hide cap, hawk feathers behind (Stormcaller) | span | 458 / 130 / 24 |
| `briarCirclet(F)` | twisted briar round the brow (unused for now) | | 198 / 54 / 0 |
| `leafCamo(F, o)` | leaf cards over a cape and a raised hood (Veilblade) | cape, hood, n | 188 / 60 / 0 |
| `briarCloak(F, o)` | thorny briar stems running down a cape, leafing (unused for now) | cape, n | 400 / 120 / 0 |
| `chainBand(F, o)` | a band of cloth on a chain of the rig's cloth bones (the scarf's ends) | chain, root, w, mat, side, off, taper, lod2 | 2 x 4 a bone |
| `thornSpear(K, o)` | ash spear, blackthorn spike bound with sinew, two lesser thorns, dyed ribbon (on `gun`) | scale, ribbon | 240 / 146 / 24 |
| `barkShield(K, o)` | round shield, dyed hide face on a withy rim, bark back, wooden boss (on farm_L) | pos, rot, r, face | 258 / 120 / 24 |
| `casterStaff(K, o)` | `lantern` living birch branch with sprouting leaves; `scarred` charred lightning-split bough with a pale scar, forked, hawk feathers; `thorn` two blackthorn stems twisted, thorns left on. Two dyed ribbons each (on prop_R) | kind, scale, ribbon | 182 / 78 / 18; 352 / 130 / 40; 348 / 120 / 40 |
| `seedLantern(K, F)` | withy cage with a glowing seed on the rig's lantern bones, a K.light | | 206 / 100 / 30 |
| `curvedKnife(K, o)` | reversed-grip curved steel knife, antler grip wrapped in cord (prop_L / prop_R) | scale | 96 / 56 / 20 each |

The bow, nocked arrow and quiver are court_fey's `feyBow` (on the rig's `string` bone), `thornArrow` (on `arrow`, not
at LOD 2) and `quiver`. `C.huntMats(K)`: `wool(hex, thin)`, `dyed(amount, thin)`, `hide(hex)`, `wraps(hex)`,
`steel()` (colour in the descriptor; one-sided unless `thin`).

Budgets: the kit alone per figure at LOD 0 / 1 / 2: Archer 1,014 / 318 / 76, Thornspear 910 / 394 / 56, Oracle
840 / 318 / 56, Stormcaller 1,358 / 403 / 82, Veilblade 888 / 318 / 56, inside the
2,500 / 600 / 150 or so the painted skin leaves of the infantry class's 4,000 / 1,000 / 300. (On the stand-in body the totals are 3,100 to 3,800 at LOD 0; the casters run over at LOD 2 only
because of body.js's robe shell, which the painted skin removes.)
