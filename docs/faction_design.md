# Brass & Aether: faction redesign (phase 2 proposal)

Based on the phase-1 analysis (`/home/pavel/games/ba-review/factions/analysis.md`, game data at `2fec2d9`).
Design only: nothing in the game is changed by this commit. Numbers are starting values for the implementer.

Marks used below: **[proto]** = I measured it in a scratch copy of the game with the change patched in
(`dev/duel.js` / `dev/scen.js`, 4 reps, with the bench bug of section 0 fixed); **[calc]** = follows from the
damage and speed formulas; **[judgement]** = opinion, to be tested. Scores are as in `duel.js`: `+NN` = the
first-named side wins keeping NN% of its value; within ±20 is an even fight.
Implementation tags: **D** = data only (`data.json` + `data.js`), **S** = a sim mechanic in `sim_bundle.js`
(described), **C** = client work (button, indicator, effect), **A** = AI support, **Art** = new drawing.
**No new unit kind is proposed**, so no new unit art; the art needs are four ground or status effects.

## 0. Read this first: a bench bug changes one phase-1 finding

`giveUps` in `dev/duel.js` (line 118) and `dev/scen_lib.js` (line 99) hands a side every research whose `tag`
matches its units, whatever the faction. Court fey units are tagged `["infantry", "fey"]`, so at `--ups 1|2`
Archers, Thornspears, Veilblades and the casters received the Concord's Rifled Barrels, Brigandine Plate and
Veteran Drill **on top of** their own lines (+100% damage and +6 armour at ups 2 instead of +50% and +3).
Real games (`match.js`) are not affected. With the one-line fix (skip researches no building of the side's faction
offers), on unchanged game data **[proto]**:

| cell (ups 2) | phase 1 | with the fix |
|---|---|---|
| Rifle v Archer | -43 | **+38** |
| Walker v Archer | -71 | -23 |
| Walker v Rifle | -52 | -54 |
| Spider v Archer | -72 | -51 |
| Flamer v Archer | +12 | +47 |
| Boar v Archer | -53 (ups 1) | -30 |
| Rifle v Thornspear | (0 at ups 0) | +54 |
| Marksman v Thornweaver | -11 (ups 1) | +20 |

So "the late game collapses into Archers" is mostly an artefact. The real finding is narrower and still worth
fixing: **fully researched tier-1 riflemen (Tonic, Breech-Loaders, Veteran Drill, five weapon tiers) out-grow
machines and the Court's line**, and Archers do the same to Spiders and Walkers to a lesser degree. Every
phase-1 number taken with `--ups 1|2` (matrix2, roles at ups 1 and 2, comp2, caster_ups2, kite_ups1) needs a re-run
before it is used as a baseline. This is step 0 of the implementation order.

## 1. Design goals and core ideas

**Goals.** Every unit has one job nobody else does better. Each faction has two tech paths that *play*
differently and a few pieces in each that the other path wants in named situations. Counters come from
mechanics (speed, range, armour, slow, pierce, air), not from who has stacked more research. Both factions can
answer a rush and a raid without already having an army standing on the worker line.

**Seven core ideas.**

1. **Paths differ in how they fight, not in which roles they fill.** Concord: the *Regiment* trades cheap men
   at tempo; the *Engine* takes ground and never gives it back. Court: the *Fey Host* is a ranged, spell-driven
   line that fights on Bloom it brings along; the *Wild Brood* banks Hollow charges and floods the map with fast
   melee and flyers.
2. **A shared wing in each faction** that either path opens with one building: the Court's Moonwell and
   Heartwood Shrine, the Concord's Aerodrome. "Requires A **or** B" prerequisites make this possible.
3. **Borrowable pieces whose value is a mechanic, not a damage number** (so they need none of the other
   path's weapon research): Spider (slowing bite), Mortar (burning ground), Rocketeer (Star Shell, anti-air),
   Surgeon (free Tonic); Bog Spitter (armour corrosion), Boar (staggering charge), Oracle (portable healing
   Bloom), Thornweaver (Roots, Mist).
4. **Casters split by job.** Stormcaller = damage. Thornweaver = control (Roots, and a protective Mist in place of
   Blight). Oracle = sustain and ground (Healing Bloom from the start). Same tier, similar price.
5. **Mech becomes a positional army with fast edges** instead of a slow blob: Foundry straight off the Town Hall,
   Spiders as outriders that hold what they bite, faster Walkers with a real anti-air bonus, a Mortar that denies
   ground instead of missing.
6. **Research is flattened**: three weapon tiers instead of five, the stacking tier-1 extras removed, and armour
   research counts double on plated units, so a counter that holds at 0 research holds at full research.
7. **Shelter**: workers can take cover inside their hall, which then shoots. Raids cost income, not the worker line.

## 2. The factions

### 2.1 Brass Concord

**Identity.** An army of ranged firepower and engineering: it shoots from further and holds ground better than
the Court, repairs, mines, builds anywhere, and is slower than anything fey or feral. It wins by taking a
position the enemy must attack, and loses to being out-run and picked apart. (Speeds: every Concord ground unit
except the Spider stays slower than every Court tier-1 unit on Bloom; that is kept on purpose.)

```
Town Hall 400c ── Engineer 50c; Pressure Mines (100/100) → Landmine 25c; TO ARMS (shelter, new)
│  Tenement 100c, Aether Pump 75c
│  Gatling Tower 125c (Barracks or Foundry) → Cannon Tower +75/50 (no further requirement; ground splash)
│  Observation Tower 75/25 (Barracks or Foundry; detector)
│
├─ REGIMENT  Barracks 150c ── Rifleman 50c
│     └─ Royal Academy 150/50 ── Flame Trooper 75/25, Rocketeer 100/25 (Star Shell), Field Surgeon 50/50
│     │     research: Rifled Barrels x3, Brigandine Plate x3, Laudanum Tonic, Whitworth Sights, Proximity Fuses
│     └──── Marksman Lodge 200/100 ── Marksman 125/100; Ghillie Suits, Steel-Core, Shaped Charges, Greek Fire
│
├─ ENGINE    Steam Foundry 150/50 (needs only the Town Hall) ── Clockwork Spider 75/25, Steam Walker 125/50
│     └─ Engineering Works 150/100 ── Boilers x3, Riveted Plating x3, Governor Valves, Shrapnel Shells
│           ├─ refit Heavy Foundry +150/150 ── Ironclad 250/175, Siege Mortar 175/125
│           └─ Landship Slipway 400/250 + 450/350 ── Landship
│
└─ SKY (shared)  Aerodrome 200/150 (Foundry **or** Academy) ── Gyrocopter 100/50, Transport Dirigible 125/75,
                 Skywatch Aerostat 75/75; Sky Rockets; Dreadnought 400/300 (needs the Works; flak built in)
                 (Airship Dock removed)
```

**Regiment (infantry): tempo and trades.** Coal-heavy, cheap, replaced quickly from several Barracks. It attacks
in bursts: Tonic gives 10 s at speed 4.1 (faster than Archers off Bloom) and +50% fire rate, and a Surgeon nearby
makes the dose free. It wants many small fights and reinforcement; it dies to splash (lightning, Ironclads in the
mirror, Behemoths) and to anything that makes it stand still (Roots, Boar stagger). Micro: stutter-step, Tonic
timing, Star Shell before walking up a ramp, Snipe on casters.

**Engine (machines): position and attrition.** Aether-heavy, few units, almost no losses when it is played
right (phase 1: an Ironclad loses 115 value per game). Spiders take the map and hold stragglers in place; Walkers
(2.3, firing on the move) are the pickets and the anti-air; Ironclads are the anchor; Mortars set fire to the
ground the enemy must cross; mines cover the flanks; Engineers repair behind. It advances by leapfrogging and
is beaten by a specialised answer (Thornspears, corroding Spitters, Swarms on anything without Walkers), which
is why it wants infantry pieces.

**Sky (shared).** Either path opens it. Gyros raid, the Dirigible is the infantry's and the mech's mobility
(8 supply: eight Riflemen, or two Walkers and a Spider, or two Ironclads), the Aerostat is detection
for a whole army, the Dreadnought is the late capital ship.

**Cross-path borrowing (the situations are the tests in section 6).**

| The Regiment borrows | when | payoff (mechanic) |
|---|---|---|
| Spider (one Foundry, 150/50) | Archers or Wolves kite or run; raids on the line | 4.2 speed, bite slows 40% for 1.5 s: the fast unit holds the target for the rifles |
| Ironclad (already done by the AI's bio plan) | massed Thornspears / Archers / Boars | splash anchor the infantry stand behind |
| Mortar | a Thornspitter line, a ramp, Gloaming Mist | range 11; burning ground is not "an attack from afar", so Mist does not halve it |
| Walker | Swarm or Roc raids, small-arms attrition | armour 7, +50% damage to aircraft |
| **The Engine borrows** | | |
| Rocketeer with Proximity Fuses (Academy, no Lodge) | Rocs, Glimmerwings, Behemoths, the Dragon; walking up a ramp | 36-damage anti-air rockets at range 7; Star Shell gives sight and detection |
| Flame Trooper | Thornspears and Wolves on the machines (Thornspear v Walker +38, Flamer v Thornspear +77) | fires while walking, escorts at 2.9 |
| Rifleman screen | Swarms on Ironclads; coal piling up | cheap anti-air, soaks the first charge |
| Marksman | Spitters corroding the armour; casters | Snipe 150 kills a Spitter (110 hp) |

### 2.2 Verdant Court

**Identity.** The wood itself fights. The Bloom is home ground: Court units are 30% faster on it, Behemoths
regrow, buildings need it. The Court is strong where its Bloom is and must *bring Bloom with it* to attack (an
Oracle's Healing Bloom, a Sprig giving itself, a forward Lanternshroom). It is faster and more fragile than the
Concord, has the better scouts and raiders, and loses a standing shoot-out at range.

```
Heart Grove 350a ── Sprig 50a; Coal Roots 75a; SHELTER (new)
│  Lanternshroom 100a;  Thornspitter 25/75 (ground) → grow Quill Crown +25/50 = Quillspire (ground + air, detector)
│
├─ FEY HOST   Glade Court 150a ── Briar Archer 50a, Thornspear 75a; Patient Hunter*, Heartwood Hafts*  (*Sanctum)
│     └─ Starlit Sanctum 100/100 ── Silverthorn Tips x3, Farsight Runes; unlocks Stormcaller
│           └─ Nightshade Bower 100/100 ── Veilblade 100/75; Shadowdance
│
├─ WILD BROOD Brood Hollow 150a (6 charges, +1/14 s) ── Dire Wolf 60a/2, Thornback Boar 125a; Thundering Charge*  (*Den)
│     └─ Primal Den 100/100 ── Bog Spitter 50/50, Stinger Swarm 15/60; Feral Fury x3, Pack Instinct, Venom Glands
│           └─ Skyroot Eyrie 100/150 ── Dusk Owl 100/100, Roc 100/125
│
└─ THE OLD WOOD (shared)
      Moonwell 150a (Glade **or** Hollow) ── Lumen Oracle 50/75 (no further requirement),
            Thornweaver 100/150 (Sanctum **or** Den), Stormcaller 125/125 (Sanctum), Glimmerwing 175/175 (Shrine + Sanctum)
            research: Barkskin x3 (armour for **all** Court units), Wisp Lanterns
      Heartwood Shrine 150/200 (Sanctum **or** Den) ── Deep Roots, Gloaming Mist, Heartwood Sap;
            unlocks Mossback Behemoth 250/325 (at the Hollow, with the Den), Glimmerwing, Dragon Roost 200/600 (+ Eyrie)
      (Moonlit Roost conversion removed; Blightbloom, Bloomsong, Moonsilver Arrows removed)
```

**Fey Host: a ranged line and its spells.** Steady production from Glade queues. Thornspears hold, Archers
shoot, and the fight is decided by where the lightning, the Roots and the Healing Bloom land. It is the Court's
best army on its own ground and its worst at chasing: Riflemen kite Thornspears off Bloom (0 → +100). It has no
answer of its own to thick armour once Patient Hunter no longer pierces (see 3.2), no flyers before the Shrine,
and no detector that moves.

**Wild Brood: bank and flood.** A Hollow stores six charges and regains one every 14 s, so beasts arrive as a
pack, not a trickle. Wolves (4.4; 6.6 with Pack Instinct on Bloom) own the map, Boars break a line open, Swarms
and Rocs hit what cannot shoot up, the Behemoth ends games. It is all melee and claws: it must *connect*, so it
hates kiting, splash and a formed line, and it has no ranged anti-air before the Den.

**The Old Wood: shared.** One Moonwell (150a, from either production building) gives any Court player the
Oracle; the Thornweaver needs only the path's own tier-2 building. The Shrine is where the two paths meet at
tier 3, and it no longer forces a beast player through Glade → Sanctum to reach the Behemoth (the AI's beast plan
currently builds a Glade and a Sanctum at 46 and 52 supply for nothing else).

**Cross-path borrowing.**

| The Fey Host borrows | when | payoff (mechanic) |
|---|---|---|
| Bog Spitter (Hollow + Den) | Walkers, Ironclads, Dreadnoughts, the Landship | each hit strips 2 armour (to -6) for 8 s, for *every* attacker. Equal value [proto]: v 8 Walkers, 28 Archers **-52**, 22 Archers + 3 Spitters **-11** (ups 2: -46 → +28); v 3 Ironclads -65 → -36. Against 25 Riflemen the same swap *costs* 49 points (+17 → -32): a decision, not a default |
| Thornback Boar (Hollow) | attacking off Bloom; Riflemen or Flamers kiting the spears | charges at 2.2x speed and staggers (40% slow, 2.5 s) what it hits; Rifle v Boar kiting falls from +56 to -37 [proto, ups 1] |
| Stinger Swarm | Mortars, Ironclads without Walkers | fully piercing air melee |
| Dusk Owl / Roc (Eyrie) | mines, a camouflaged Marksman; Gyros, Dreadnoughts | moving detector and transport; air superiority |
| Behemoth | the late push | carries two Archers; splash and siege the fey lack |
| **The Wild Brood borrows** | | |
| Lumen Oracle (one Moonwell) | every attack away from home | Healing Bloom: a 3-tile patch of Bloom for 10 s: +30% speed (Wolves 5.7), 8 hp/s, Behemoth regrowth |
| Thornweaver (Moonwell + its own Den) | Riflemen kiting; Gyros and Dreadnoughts; a tower line | Roots pin kiters and (Deep Roots) drag aircraft to where wolves can bite; Mist halves ranged damage on the way in |
| Briar Archer (Glade) | Gyros before the Den; a base to hold while the pack is out | the cheapest anti-air in the game |
| Thornspear (Glade) | Spiders and Walkers at home | +3 against machines, holds without charges |

Stormcallers stay a fey-only piece on purpose: lightning strikes friend and foe, and a melee pack stands
exactly where it lands (phase 1: -44 beside Boars and Spitters). The Brood's splash is the Behemoth.

## 3. Unit by unit

Only changed values are listed; everything else stays as in `data.json`. "Why" names the phase-1 finding.

### 3.1 Rules that touch many units

| rule | old → new | why | needs |
|---|---|---|---|
| Weapon research | 5 tiers x 10% → **3 tiers x 10%** (all four lines) | flattens the late game; fewer dead clicks | D; AI research lists |
| Armour research | +1 per tier → +1, and **+2 on units whose base armour is 3 or more** (Boar, Walker, Ironclad, Dreadnought, Behemoth, Dragon, Landship) | a point of armour is worth +10% of *raw* health, so plated units gained half as much from a tier as unarmoured ones [calc: Walker +5.9% per tier, Archer +10%] | S: one line in `stat_armor`; upgrade text |
| Court armour | Barkskin Charms (fey) + Thick Hide (beast) → **one line, Barkskin, at the Moonwell**, for every Court unit | mixing fey and beasts no longer costs a second armour line | D: tag `court` on Court units, effect `{tag: "court", exclude: "worker"}` |
| Removed research | Breech-Loading Rifles, Veteran Drill, Moonsilver Arrows, Blightbloom, Bloomsong, Flak Turret | tier-1 stacking (first three); folded into the unit (last three) | D; AI lists |
| Patient Hunter | 1.5x empowered arrow that pierces light armour → 1.5x, **no pierce** | armour must mean something against small arms; the Court's answer to plate becomes the Spitter, the Thornspear, lightning and the Swarm | D (`empower.ap` removed) |
| Either-or prerequisites | — → an entry of `requires` may be a list: any one of them is enough | shared buildings | S: `reqs_met`; C: requirement text in the command card and manual; A: `reqs_met` is already what the AI calls |
| Shelter | — → hall ability, see 3.4 | worker-line defence | S, C, A |

With rules 1-5 in the scratch copy, at ups 0 → ups 2 **[proto]**: Walker v Archer +49 → +43; Walker v Rifle
+34 → +21; Flamer v Archer +69 → +52; Ironclad v Rifle +66 → +80; Rocketeer v Walker +52 → +64; Thornspear v
Walker +38 → +50; Rifle v Archer +15 → -21; Spider v Archer +20 → -28. The last two still move, by half as much
as before; they are in the test plan.

### 3.2 Brass Concord

| unit | old → new | job | why | needs |
|---|---|---|---|---|
| Engineer | + **To Arms**: takes cover in the Town Hall (3.4) | worker | can't escape any raider | S, C, A |
| Rifleman | stats unchanged (50c, 55 hp, 8 dmg / 1.3 s, range 5). Loses Breech-Loaders and Veteran Drill; keeps Tonic and Whitworth | core ranged, anti-air, best raid guard | at ups 2 it beat Walkers -54 and Thornspears +54 | D |
| Flame Trooper | hp 90 → **110**, speed 2.5 → **2.9**, range 2.2 → **2.5**, **fires while walking** (`fireOnMove`) | line-breaker and escort: burns whatever comes to it (Wolves, Thornspears, Boars' escorts) and pushes a ranged line back | kited to zero (Rifle v Flamer -67 → +100), 0.66 dealt per made. Speed 2.7 was not enough: kite still +86 at ups 0, -3 with Tonic [proto]; hence 2.9, above the Rifleman's 2.75 and below the Archer's 3.0 | D (check the flame effect with `fire_on_move`) |
| Rocketeer | + **Star Shell** (no research): fires a flare at a spot within 10 tiles; for 8 s the Concord sees 5 tiles round it, over cliffs, and detects cloaked units there; 40 s cooldown each. **Proximity Fuses** move to the Academy alone, 150/150 → 100/100 | anti-armour and razing; the army's eyes; researched anti-air | few heavy Court targets; infantry had no mobile detection (2 Veilblades: 6/16 workers in every case); spotters decide high ground (ramp -38 → +38) and the Concord's only one was the Aerostat | S: a `flares` list feeding vision and `detected_by`, cast through `cast()` (cooldown only); C: button + flare effect (**Art**: small); A: cast on a cloak threat and before a ramp |
| Field Surgeon | cost 75/50 → **50/50**, hp 60 → **75**, speed 2.6 → **2.75**, heal 8 → **12**/s; **infantry within 4 tiles of a Surgeon pay no health for Tonic** | sustain; makes Tonic free | no fight value (-47 v +23). Free Tonic for 14 Riflemen saves 140 hp = 2.5 Riflemen per dose for a 100-value unit [calc] | D + S: one check in the `tonic` command; A: keep Surgeons with the Tonic group |
| Marksman | unchanged; **Lodge 250/150 → 200/100** | caster and Spitter killer at range 11-12 | its job was tied to a dead caster. Now three casters are worth building and Snipe (150) kills a Spitter, an Oracle or a Thornweaver | D |
| Clockwork Spider | built from a Foundry that needs only the Town Hall; **Clamp**: its bite slows the target 40% for 1.5 s (the dormant `slow_t`) | outrider: scout, raider, and the tackler that holds a fast target for slower guns | never built by the AI; nothing else in the faction is fast. Archer v Spider kiting +29 → +18, Spider v Wolf -36 → -24 [proto] | D + S: one line in `fire` (`data.slow`); C: show the slow flag (bit 25 is already in the snapshot); A: build 2-4 in every plan, use as scouts and raid chasers |
| Steam Walker | speed 1.6 → **2.3**, **+3 damage to aircraft** (9 instead of 6) | armoured picket and the Engine's anti-air; fires on the move | "mobility-dead"; -100 of the whole mech line to air. Walker v Swarm +57 → +67, v Roc +67 → +77, v Gyro +77 → +86; kiting Thornspears +29 → +50 [proto] | D |
| Ironclad | speed 1.9 → **2.1**; still cannot shoot up | splash anchor | strong; the binary weakness to air is kept as the specialisation and answered by Walkers and borrowed Rocketeers | D |
| Siege Mortar | cost 200/150 → **175/125**, hp 160 → **180**, speed 1.6 → **2.0**, shell 60 → **35** (+30 to buildings), shell speed 6 → **9** tiles/s and **aimed ahead of a moving target**, **no friendly fire**, and the shell leaves **burning ground**: radius 1.4, 12 damage a second for 5 s, ground units only | ground denial at range 11, and siege | "dead outside sieges": shells missed anything that walked and hurt its own army. Walk-in: v Riflemen -55 → 0, v Thornspears -57 → -22, v Archers -41 → -40 [proto]: better, not yet enough: raise the burn to about 16/s and radius 1.6 next | D + S: lead in `fire` (target position + its velocity x flight time), a `kind: "fire"` cloud pushed at impact (the Dragon's Inferno cloud already does the burning); C: reuse the Inferno ground fire; A: mortars aim at the densest group; units leave burning ground |
| Gyrocopter | unchanged | air raider | fine | — |
| Transport Dirigible | unchanged; reachable from the Academy through the shared Aerodrome | drops; the slow army's shortcut | unmeasured: add a drop case to `aiwatch scen` | D; A: one drop plan |
| Skywatch Aerostat | cost 75/100 → **75/75**; reachable from the Academy | army detector, Mites | "fine unit, wrong place in the tree for infantry play" | D |
| Dreadnought | needs Aerodrome + Works (**Airship Dock removed**), **flak turret built in**, speed 1.4 → **1.6** | capital airship | rare (0.4 a game), -100 to Gyros without a research in a separate building | D; A: plan without the Dock |
| Landship | unchanged | boss | — | — |
| Steam Foundry | 150/100, needs Barracks → **150/50, needs the Town Hall** | second opening | "the Concord has a single tier-1 unit". The Concord now opens Barracks (Rifleman) or Foundry (Spider, Walker), as the Court opens Glade or Hollow | D; A: mech plan opens Foundry |
| Gatling / Observation Tower | need Barracks → Barracks **or** Foundry | defence for a Foundry opening | — | D |
| Cannon Tower | conversion 100/75 with Academy or Works → **75/50, no further requirement**; gains **splash 0.7** | the anti-pack tower: Wolves, Boars, massed Archers; Gatling stays the anti-air one | built by 4% of players | D |
| Aerodrome | needs Foundry → Foundry **or** Academy | shared wing | detection and drops for infantry | D |

### 3.3 Verdant Court

| unit | old → new | job | why | needs |
|---|---|---|---|---|
| Sprig | + takes cover in the Heart Grove (3.4) | worker | 4 Spiders kill 14/16; a guard of Archers saves 6 | S, C, A |
| Briar Archer | stats unchanged; Patient Hunter no longer pierces; Moonsilver removed | core ranged, cheapest anti-air | see 3.1 | D |
| Thornspear | unchanged | line holder, anti-machine and anti-beast | healthy | — |
| Lumen Oracle | cost 50/100 → **50/75**, supply 2 → **1**, hp 60 → **80**, speed 2.6 → **3.0**, starts with **75** energy; needs only the **Moonwell**; **Healing Bloom from the start**: 75 energy, radius 2.5 → **3**, 8 → **10 s**, 5 → **8** hp/s; Thornwall unchanged; Wisp Mark still researched (Wisp Lanterns 100/100 → 75/75) | sustain and portable home ground, for both paths | fight value -84. A patch now heals up to 80 hp on each unit in it and gives 30% speed for 10 s; one cast on 8 wounded units returns 640 hp for a 125-value unit [calc] | D; A: cast under the front line when fighting off Bloom |
| Stormcaller | lightning 50 → **56** damage, warning 1.4 → **1.2** s | burst area damage | 50 left a Rifleman (55 hp) on 5 hp; 56 x 1.3 / 1.15 = 63 still kills one at full research on both sides [calc]. Walk-in: v Riflemen -24 → +82, v Archers -41 → -9 [proto] | D |
| Thornweaver | cost 150/200 → **100/150**, supply 3 → **2**, hp 170 → **120**, attack 14 → **10**; energy max 250 → **200**, start 125 → **100**; needs Moonwell + (**Sanctum or Den**), not the Shrine. **Grasping Roots from the start**: 125 → **75** energy, range 7 → **8**, radius 2.5 → **2.0**, 4 → **3 s**. **Deep Roots** (Shrine, 150/200 → 100/100): Roots also drag aircraft down. **Blight removed**; in its place **Gloaming Mist** (Shrine, 150/150): 100 energy, range 8, radius 3, 8 s: your ground units inside take **half damage from any attack made from more than 2.5 tiles away** | control: pins kiters and aircraft, covers an approach | "dead tech" (0/22, 0.2 built a game, -68 in an army); Blight duplicated lightning. Roots were its unique part (kiting +100 → -12). Now it arrives with the Stormcaller, costs the same, and does none of the Stormcaller's job | D + S: a `kind: "mist"` zone and one check in `damage` (attacker known, target on the ground, attacker further than 2.5 tiles, target inside a Mist of its own side); cloud damage has no attacker, so fire is not halved; C: reuse the Blight cloud, recoloured (**Art**: small); A: Roots on the densest ranged group or on aircraft over the army; Mist on the melee front as it closes |
| Veilblade | unchanged | cloaked raider | works; the Concord now has Star Shells against it | — |
| Glimmerwing | called at the **Moonwell** (Shrine + Sanctum) instead of hatched (Moonlit Roost removed); cost 200/200 → **175/175**, speed 2.0 → **2.4** | the Fey Host's siege and only flyer: range 9 out-ranges every tower | 0.1 built a game behind a conversion in the other path's building | D; A: fey plan adds it after the Shrine |
| Dire Wolf | unchanged | raider, flanker | OK | — |
| Thornback Boar | armour 3 → **4**. **Thundering Charge** (still researched, 100/100) also **staggers**: every enemy ground unit within 1.2 tiles of the blow is slowed 40% for 2.5 s | the breaker: opens a line and holds it in place | failed against Archers (-27). Now [proto] v Archer -10 / +38 / +38 at ups 0 / 1 / 2, v Rifle +6 / +35 / +28, v Wolf +16 / +38, v Thornspear -44, Walker v Boar -11. An innate charge was tried and rejected: Boars then beat Riflemen +37 with no research, which would break the Concord's first three minutes | D + S: three lines in the charge branch of `fire` |
| Bog Spitter | damage 12 (+4 heavy) → **10 (+8 heavy)**, range 5 → **5.5**, still partly piercing; **Corrosion**: each hit strips 2 armour, to at most -6, for 8 s (the dormant `shred`). **Venom Glands**: full pierce (as now) and Corrosion to -10 | anti-armour and anti-air support; no longer a second archer | duplicate of the Archer; failed against the Dreadnought (-13). Now [proto, ups 0] v Dreadnought +11, v Walker +27, v Ironclad +12, v Flamer +56, v Boar +33, v Gyro +71; loses to Archers -37 and Riflemen -43. The gain when mixed in is in table 2.2 (Corrosion on the old Spitter's stats gave +15 v Walkers and +8 v Ironclads; the new one +41 and +29) | D (the mechanic exists); C: show corroded armour; A: hatch 1 per 6 army units when the enemy has machines |
| Stinger Swarm | unchanged | air anti-heavy | works | — |
| Roc | unchanged | air superiority | strong | — |
| Dusk Owl | unchanged | detector and transport | OK | — |
| Mossback Behemoth | needs Den + Shrine; the Shrine is reachable from the Den | capital beast | was forced through the fey buildings | D; A: beast plan drops Glade and Sanctum |
| Elder Dragon | Roost needs Shrine + Eyrie (was Shrine + Moonlit Roost) | boss | — | D |
| Moonwell | needs Glade → Glade **or** Hollow; researches Barkskin and Wisp Lanterns | shared | — | D |
| Heartwood Shrine | needs Sanctum → Sanctum **or** Den; Deep Roots, Gloaming Mist, Heartwood Sap | shared tier 3 | 9:17-10:11 in AI games, for one dead caster | D |
| Thornspitter / Quillspire | Quillspire no longer built directly: a Thornspitter **grows a Quill Crown** (+25/50, 20 s) and becomes a Quillspire that keeps its ground attack and adds the air attack and detection | one tower line: ground → ground + air + detector | Quillspire unused; it lost to every ground army | D (the Gatling → Cannon `convert` path); the Quillspire art is kept |

### 3.4 Shelter (both factions)

*To Arms* (Town Hall) / *Into the Grove* (Heart Grove), one hotkey on the hall, no cost, no research.
Workers within 10 tiles run to the hall and go inside (the transport `board` code; capacity 16, workers only),
remembering what they were gathering. While anyone is inside, the hall shoots: **3 damage per sheltered worker
(at most 12 counted), every 1.0 s, range 7, ground and air** (36 dps at most: about three Gatling Towers, which
phase 1 shows is not enough to *kill* a raid, only to make staying expensive). *All clear* (same key) sends
them back to their patches. If the hall dies they come out unhurt. Nothing is mined meanwhile: the raid still
costs income, as pulling workers does now, but no longer 10 of 16 workers.

Needs: S (order `shelter`, hall cargo, a gun scaled by occupants, resume gathering), C (button, a count badge on
the hall, the hall's shots), A (`worker_safety` calls it when raiders reach the line and no army is within reach;
all clear when they leave). One mechanic, two skins. A Court-only variant (Sprigs sinking into the Bloom,
cloaked, using the dormant `burrow`) is more flavourful but makes every Concord raid need a detector; see the
questions.

## 4. The counter web, and the ranked problems

### 4.1 Counter web (equal cost, attack-move unless noted; it must hold at ups 0 **and** ups 2)

| unit | beats | loses to | the mechanic that makes it so |
|---|---|---|---|
| Rifleman | Wolf, Rocketeer, Marksman, Spitter, every flyer but the Dragon; Thornspear and Flamer by kiting | Flamer and Thornspear that reach it, Boar with the Charge, Ironclad, Walker, Behemoth, lightning, burning ground | range 5, no armour |
| Flame Trooper | Rifleman, Archer, Thornspear, Wolf | Boar, Spitter, Walker, Ironclad, Spider, all air | splash + infantry bonus; range 2.5 |
| Rocketeer | Walker, Ironclad, Behemoth, Landship, towers; with Fuses Roc, Glimmerwing, Dreadnought | all cheap infantry, Wolf, Spider, Boar | 2.4 s reload, bonus by tag |
| Marksman | casters, Spitter, Glimmerwing (one shot at a time) | everything that reaches it | range 11, Snipe |
| Spider | Flamer, Rocketeer, Marksman, Mortar, casters, workers; holds Wolves and Archers for others | Thornspear, Boar, Walker, Ironclad, Wolf (alone) | 4.2 speed, slow |
| Walker | Rifleman, Archer, Flamer, Spider, Wolf, all aircraft | Thornspear, Spitter, Rocketeer, Ironclad, lightning; Boar even | armour 7 (13 at full research), +3 to air |
| Ironclad | every light ground unit, Walker, Boar | Rocketeer, Behemoth, Spitter packs, every aircraft | splash, armour; no anti-air |
| Mortar | towers, buildings, standing and advancing lines (with a screen) | anything that reaches it, air | range 11, burning ground |
| Gyro | ground-only units, Swarm, Glimmerwing, workers outside shelter | Rifleman, Archer, Walker, Spitter, Roc, towers | air, 4.6 |
| Dreadnought | ground-only units, Swarm | Roc, Spitter, Gyros with Sky Rockets, Walker and Rifleman masses | capital air |
| Archer | Rocketeer, Wolf, Spitter, every flyer but the Dragon | Flamer, Thornspear, Boar (with the Charge), Walker, Ironclad, Behemoth | fast, no pierce |
| Thornspear | Spider, Walker, Wolf, Boar, Rocketeer; Rifleman on Bloom, rooted or staggered | Flamer, Ironclad, lightning, Behemoth, all air; Rifleman kiting off Bloom | +3 machines, +2 beasts, range 1.4 |
| Oracle | — (sustain) | Marksman, raiders | Healing Bloom |
| Stormcaller | Thornspear, Flamer, Rifleman and Archer lines that stand or walk in | Wolf, Spider, Marksman, air; Walkers on the move | 56 area damage after 1.2 s |
| Thornweaver | — (control: makes kiters and aircraft lose) | everything alone | Roots, Mist |
| Veilblade | workers, casters, armies without a detector | everything once seen | cloak, blink |
| Glimmerwing | towers, buildings, ground-only units | all anti-air | range 9, air |
| Wolf | Rocketeer, Marksman, Mortar, Stormcaller, Spider; workers outside shelter | Rifleman, Archer, Flamer, Thornspear, Walker, Boar | 4.4, 25 dps per 100 |
| Boar | Flamer, Spider, Rocketeer, Wolf; Archer and Rifleman once it has the Charge | Thornspear, Spitter, Ironclad, Behemoth, all air | armour 4, charge, stagger |
| Spitter | Walker, Ironclad, Dreadnought, Flamer, Boar, Gyro, Roc, Swarm | Rifleman, Archer, Thornspear, lightning, Marksman | +8 heavy, Corrosion |
| Swarm | Ironclad, Mortar, Behemoth, Landship | anything that shoots up | full pierce, air |
| Roc | Gyro, Dreadnought, Glimmerwing, Swarm | Rifleman, Archer, Walker, Spitter | air superiority |
| Behemoth | every light ground unit, Walker, Ironclad, Boar, towers | Rocketeer, Swarm, every aircraft, Landship | splash, 720 hp |

Counters to each *path* as a whole, and the borrowed answer:

| path | natural predator | the path's own answer | the borrowed answer |
|---|---|---|---|
| Regiment | lightning, Behemoth, Boars with the Charge | spread and kite, Rocketeers, Tonic | Ironclad anchor, Spider tackle, Mortar fire |
| Engine | Swarm and Roc on Ironclads, Thornspears, corroding Spitters | Walkers (+3 air), mines, repair | Rocketeers with Fuses, Flamers, Marksmen, a Rifleman screen |
| Fey Host | Flamers that arrive, Ironclads, kiting off Bloom, Gyros on the casters | Roots + lightning, Thornwall, Healing Bloom | Spitters, Boars, Swarms, Rocs |
| Wild Brood | a formed rifle line, Flamers, Ironclads, Gyros before the Den | flood from several sides, Spitters, Swarms | Roots and Mist, Healing Bloom, Archers |

### 4.2 The ranked problems

1. **Dead casters.** Thornweaver: tier 2, 250 value, Roots from the start, Mist instead of Blight (3.3). Its
   job (control) no longer overlaps the Stormcaller's (damage); both paths can reach it. The Marksman has three
   worthwhile caster targets and the Spitter.
2. **Duplicate fey and beast cores.** The Spitter stops being an archer (loses to Archers -37, beats what
   Archers cannot scratch) and the Boar stops being a spear (a charger that staggers, loses to spears -44). The
   fey core is a ranged line with spells; the beast core is a melee flood. One armour line, a shared Moonwell
   and Shrine, and eight named borrowing cases (2.2).
3. **Binary, immobile mech; Mortar.** Foundry from the Hall; Walker 2.3 and +3 to air; Ironclad 2.1; Mortar 2.0
   with led shells and burning ground, no friendly fire; Spiders as fast edges. The Ironclad stays helpless
   against air on purpose; the *army* is not: 4 Walkers + 2 Ironclads v 6 Spitters + 12 Swarms moves from about
   even (+5 in the duel bench; -30 in phase 1's comp bench) to +38 at ups 0 [proto]. At ups 2 it is still -27
   (-32 before), so this is **not solved yet**: the next levers are a small splash on the Walker's shots at
   aircraft (0.5 tiles, Swarms fly bunched) and Proximity-Fuse Rocketeers in the mix (one try: +22, noisy).
4. **Worker-line defence; Concord detection.** Shelter (3.4). Star Shell on the Rocketeer (Academy, 1:50),
   the Aerostat reachable from the Academy, Observation Tower from a Foundry opening.
5. **Micro-check units with no counterplay.** Flamer: 2.9 and firing while it walks, so a stutter-stepping line
   is caught and only a retreating one escapes; Tonic makes it even (-3) [proto at 2.7]. Thornspear off Bloom: the
   owner now has Healing Bloom, Roots and the Boar's stagger at tier 1.5-2. Mortar: leads its target and burns the
   ground. Lightning: warning 1.2 s, and Roots at the same tier and price for the classic pin-and-strike.
6. **Supports with no fight value.** Surgeon: cheaper, heals 12/s, makes Tonic free. Oracle: 125 value,
   1 supply, Healing Bloom from the start with 60% more healing and Bloom speed.
7. **The Concord's lone tier-1 unit.** A Foundry opening: Spider and Walker without a Barracks; towers from
   either. The Flamer was considered for tier 1 and left at the Academy: it beats all four Court tier-1 units in
   a straight fight, which would force every Court player into Boars.
8. **The late game.** Mostly a bench artefact (section 0). What remains is fixed by 3.1: three weapon tiers,
   no Breech-Loaders / Veteran Drill / Moonsilver, double armour research on plate.
9. **Boar and Spitter counters failing.** Boar v Archer -27 → -10 / +38 / +38; Spitter v Dreadnought -13 → +11
   [proto].
10. **Unused buildings.** Airship Dock and Moonlit Roost removed; Quillspire becomes the Thornspitter's
    upgrade; Cannon Tower becomes a cheap anti-pack conversion; Lodge cheaper with a Marksman worth building;
    Shrine shared and holding three researches and three unlocks.

## 5. Early game, harassment and defence

### Brass Concord
* **Openings.** *Barracks first* (Rifleman 1:06) as now. *Foundry first* (new): Spider about 1:10, Walker about
  1:25, needs a pump at once (aether 25-50 a unit); weaker to an Archer or Thornspear rush until a tower is up,
  stronger on the map.
* **Against a rush.** Wolves: Riflemen (16 Wolves → 10 Riflemen -49) or Walkers (+48). Boars before the Den have
  no Charge: 4 Boars → 10 Riflemen was -42 and should stay at or below -25 with armour 4. Archers: Gatling Tower
  + Riflemen (-78). From a Foundry opening: Walkers beat Wolves and Archers, lose to Thornspears (-38), so add a
  tower (now from the Foundry) and fall back on it.
* **Against raids.** To Arms on the first sighting; Riflemen at the line still shut Wolves down completely (0/0);
  Spiders run raiders down and slow them. Veilblades: Observation Tower (75/25) at home, Star Shell with the army.
  Gyro-style air raids come later than the Gatling Tower.
* **Its own harassment.** Spiders from 1:10 (they force Shelter: income lost, not Sprigs), Gyros from about 2:50,
  Dirigible drops through the shared Aerodrome, mines on the Court's raid paths.

### Verdant Court
* **Openings.** Glade first (Archer, Thornspear 1:02) or Hollow first (Wolf 0:59, Boar 1:10) as now. The Moonwell
  after either gives an Oracle at about 1:50.
* **Against a rush.** Riflemen: Thornspears (-18), Boars (-42), or a Thornspitter with Archers (-54); Archers
  alone lose (+30) and that is kept: the Court must mix or plant. A Walker rush (new, about 1:40 at the Court's
  door): Thornspears (+38), a Thornspitter, Sprig Bloom under the fight. Flamers arrive from 1:50: Boars (+39),
  Spitters (+56), Archers kiting on Bloom (the Flamer's new speed is tuned so that this still works at home).
* **Against raids.** Into the Grove; Thornspears on the line (they beat Spiders +41 once the Sprigs are not
  dying); the Thornspitter. Gyros: Archers, the Quill Crown.
* **Its own harassment.** Wolves (they force To Arms), Veilblades from 2:04 (a detector or a Star Shell is now
  available to both Concord paths), Swarms and Rocs on Mortars and Ironclads, Owl drops.

## 6. Test plan (the success criteria)

Step 0 first: fix `giveUps` in both tools and re-run phase 1's `--ups` benches for a correct baseline. Update
`ROLES` in `dev/duel.js`, AGENTS.md and `manual.js` from table 4.1. "now" is phase 1 (ups values with the fix
where I re-ran them); a bare number is ups 0.

**A. `node dev/duel.js . roles` and `matrix --ups 0|2`**

| check | now | target |
|---|---|---|
| intended counters that hold (`roles`, ups 0, 1 and 2) | 98 / 105 | all, with the table of 4.1 |
| a counter cell keeps its sign between ups 0 and ups 2 (`matrix --diff`) | Walker v Rifle +39 → -54, Rifle v Thornspear 0 → +54, Spider v Archer +20 → -51, Walker v Archer +49 → -23 | no cell of 4.1 changes sign; none moves by more than 30 |
| Rifle v Archer, ups 0 / ups 2 | +15 / +38 | both within ±20 |
| Boar v Archer, ups 0 / 1 / 2 | -7 / -32 / -30 | ≥ -20 / ≥ +20 / ≥ +20 |
| Boar v Rifle, ups 0 | -25 | within ±20 |
| Spitter v Dreadnought | -13 | ≥ +10 |
| Archer v Spitter | +26 | ≥ +30 (the Spitter is not a second archer) |
| Thornspear v Boar | +47 | ≥ +30 |
| Stormcaller v Thornweaver | +86 | not a role any more; drop the cell from the comparison |
| Dreadnought v Gyro | -100 | ≥ -50 |
| Walker v Swarm / Roc | +57 / +67 | ≥ +55 both, at ups 0 and 2 |
| Ironclad v any flyer | -100 | stays -100 (intended) |
| `static`: Thornspitter with Quill Crown v equal-value Gyros | Quillspire loses to all ground | wins; still loses to twice its cost |

**B. `node dev/scen.js . kite` (also `--ups 1`, `--bloom`)**

| check | now (a-move → kite) | target |
|---|---|---|
| Rifle v Flamer | -67 → +100 | kite ≤ +40; with Tonic on both ≤ 0 |
| Archer v Flamer, off Bloom / on Bloom | -71 → +99 | ≤ +40 off Bloom; on Bloom still ≥ +60 (home ground) |
| Archer v Spider | -31 → +29 | kite ≤ +10 |
| Rifle v Boar, ups 1 (Charge) | +28 → +56 | kite ≤ 0 |
| Walker v Thornspear | -22 → +29 | kite ≥ +40 |
| Riflemen kiting 9 Thornspears + Thornweavers (new prices: 3 for the value of 2) | +76 → +64 | kiting gains nothing (kite ≤ a-move), and the army scores ≥ 20 better than the same value in Thornspears alone against kiting Riflemen |

**C. `scen.js harass`: add a `shelter` column**

| check | now (workers lost by 60 s, best cheap answer) | target with shelter |
|---|---|---|
| 10 Wolves v Concord | 16 (none), 13 (tower) | ≤ 3 lost; ≥ 3 Wolves dead if they stay 30 s |
| 4 Spiders v Court | 16, 16 | ≤ 3 lost |
| 2 Gyros v Court, 3 Flamers v Court | 16, 16 | ≤ 4 lost |
| 2 Veilblades v Concord, no detector | 16 | ≤ 4 lost; with one Star Shell: both Veilblades dead or gone |
| income lost while sheltered | — | no more than the "pull" column loses now |

**D. `scen.js defend --budget 500`**

| check | now | target |
|---|---|---|
| 4 Boars → 10 Riflemen | -42 | ≤ -25 |
| 16 Wolves → 10 Riflemen | -49 | unchanged ±10 |
| 10 Riflemen → 7 Thornspears / → Thornspitter + 7 Archers | -18 / -54 | unchanged ±10 |
| new: 4 Walkers → 7 Thornspears; → Thornspitter + 5 Thornspears | — | defender wins both (≤ -20) |
| new: 3 Walkers + 2 Spiders → 2 Hollows' first hatch (6 Wolves + 2 Boars) + Thornspitter | — | ≤ 0 |
| new: 10 Archers → Gatling + 3 Walkers (Foundry opening) | — | ≤ -30 |

**E. `scen.js splash` and `ramp`**

| check | now (clumped / spread / walk-in) | target |
|---|---|---|
| 3 Mortars + 6 Riflemen v Riflemen | +79 / +78 / -55 | walk-in ≥ +20; no damage to its own side in any case |
| 3 Mortars + 6 Riflemen v Thornspears / v Archers | walk-in -57 / -41 | ≥ 0 / ≥ -10 |
| 3 Stormcallers + 3 Thornspears v Riflemen / v Archers | walk-in -24 / -41 | ≥ +40 / ≥ -10 [proto: +82 / -9] |
| ramp, Rifle → Rifle, with a Rocketeer casting Star Shell as the only spotter | -38 without a spotter, +38 with | ≥ +20 |

**F. `scen.js caster` (support and caster value against the same value in fighters)**

| check | now | target |
|---|---|---|
| Archers + Thornspears + 2 Oracles v Rifle / Flamer / Surgeon | -84 (fighters -60) | Oracles within 10 of the fighters' score, and better on a field with no Bloom |
| the same + Thornweavers (same value) | -68 (fighters +60) | ≥ the fighters' score - 10; ≥ +30 better than fighters when the Concord side kites |
| the same + 2 Stormcallers | +65 (fighters -32) | stays ≥ +40 |
| Wolves + Boars + 2 Thornweavers v kiting Riflemen | — (new) | ≥ +30 better than the same value in Wolves and Boars |
| Wolves + Boars + 2 Oracles, fight off Bloom | — (new) | ≥ +15 better |
| 12 Riflemen + 2 Surgeons with Tonic v 14 Riflemen with Tonic | -47 v +23 | within 10 of each other in one fight; a new `sustain` mode (two fights 20 s apart against half the value each time): Surgeons ≥ +20 better in the second |
| Marksmen with an army v an army with casters | +42 v -27 | stays ≥ +30 better with Marksmen |

**G. `scen.js comp`: add a `borrow` list.** Each row is a pure-path army and the same value with a borrowed
piece, against the situation it is borrowed for and against a neutral army. **The borrowed version must be at
least 20 points better in its situation and no more than 10 better against the neutral army** (so it is a
decision, not a new default).

| pure → with | situation | neutral |
|---|---|---|
| 28 Archers → 22 Archers + 3 Spitters | 8 Walkers [proto: -52 → -11]; 3 Ironclads [proto: -65 → -36] | 25 Riflemen [proto: +17 → -32] |
| 12 Archers + 8 Thornspears → -4 Thornspears + 3 Boars (Charge) | kiting Riflemen off Bloom | Riflemen attack-moving on Bloom |
| Wolves + Boars → + 2 Thornweavers | kiting Riflemen; 6 Gyros (Deep Roots) | Thornspears |
| Wolves + Boars → + 2 Oracles | any fight off Bloom | a fight on Bloom |
| Wolves + Boars → + 8 Archers | 6 Gyros | Riflemen |
| 30 Riflemen → 24 Riflemen + 4 Spiders | Archers kiting; 10 Wolves that run after 10 s | Thornspears |
| Riflemen + Rocketeers → + 2 Mortars | Thornspitter line; Thornspears under Gloaming Mist | Wolves |
| 4 Walkers + 2 Ironclads → 3 Walkers + 2 Ironclads + 3 Rocketeers (Fuses) | 6 Spitters + 12 Swarms at ups 2 [proto: -27 without]; 5 Rocs | Archers |
| 4 Walkers + 2 Ironclads → + 4 Flamers for one Walker and change | 20 Thornspears | Archers |
| Walkers + Ironclads → + 2 Marksmen | Archers + 6 Spitters | Thornspears |

Existing comp matrix: no Concord row and no Court column averages beyond ±25 at ups 0 or ups 2 (now: Court F3
+64, F8 -59; Concord C1 -43); mech rows v F9 (Spitter + Swarm) ≥ -15 (now -30 / -52).

**H. `node dev/match.js . --games 48 --maps CF,IE,RG --matchups CF --minutes 25`** (after the AI work)

| check | now | target |
|---|---|---|
| faction wins | Concord 19, Court 28 | 20-28 each |
| by strategy | Concord mech 2/12, rush 3/12; Court mixed 8/16 | every strategy ≥ 35%; "mixed" plans not below the pure ones |
| built per game | Spider 0, Thornweaver 0.2, Glimmerwing 0.1, Dreadnought 0.4, Mortar 0.6, Surgeon 1.2, Stormcaller 1.3, Oracle 2.6 | every unit built in ≥ 30% of the games of the plans that list it; Thornweaver ≥ 1.5, Spider ≥ 3, Mortar ≥ 1.5 |
| dealt / made | Flamer 0.66, Thornweaver 0.26, Glimmerwing 0.48, Dreadnought 0.37, Swarm 0.53 | every combat unit ≥ 0.7 |
| tier-1 ranged share | Rifleman 56 and Archer 53 made a game | each ≤ 45% of its faction's army value made after minute 10 |
| timings | Shrine 9:17-10:11, Lodge about 11:00, Cannon Tower 4% | Shrine ≤ 8:00 in fey and beast plans; Cannon Tower or Quill Crown in ≥ 25% of games |

**I. Regression.** `node dev/soak.js . TF 4 10`, `node dev/bench.js`, `node dev/aiwatch.js suite` and `scen`
(cloaked raid, air raid, mines, drop: all still answered; add "raid with shelter available"), the data.json /
data.js identity check, the tutorial lessons (they use Riflemen, Walkers and the Barracks → Foundry order), and
`node dev/coop.js --seeds 4` (co-op AIs use the same plans; the Syndicate's own kinds are untouched).

## 7. Risks and open questions

**Risks**
* **Foundry-first Walker rush.** A Walker at about 1:25 with armour 7 against Court tier 1. Thornspears beat it
  (+38) and it walks at 2.3, but a Hollow-only opening has only Boars (even). Levers: Walker build time 32 → 38,
  or the Walker needs a Barracks *or* a Works. Test D covers it.
* **Shelter may kill early aggression altogether.** If a 36-dps hall plus a few defenders stops every small
  rush, lower the gun (2 per worker) or make it start 3 s after the first worker enters.
* **Corrosion stacks with everything**, including splash and lightning. If Spitter + Stormcaller erases mech,
  cap at -4 without Venom. The Spitter beating Walkers +27 without Venom [proto] is higher than intended (target
  about +10).
* **Burning ground and the AI.** A computer army that stands in fire loses to three Mortars. The AI needs a
  "step out of a hostile cloud" rule (it applies to the Dragon's Inferno too) before the Mortar numbers mean
  anything in `match.js`.
* **Mist is a new kind of rule** (damage depends on where the attacker stands). It must read at a glance: one
  visible cloud, one line of tooltip. If it does not, the fallback second spell is a plain one: *Briar Snare*,
  Roots at half radius that also strips 3 armour.
* **Stagger and Clamp both slow at tier 1-2.** `slow_t` does not stack (a flat 0.6), which keeps it bounded; do
  not add a third source.
* **Three weapon tiers** shorten the research game; total sink falls by 300 a line. Judged acceptable because
  the removed tiers were the ones that reshuffled counters. Alternative with the same end state: five tiers of 6%.
* **The Stormcaller against faster Walkers** flips at ups 2 in the prototype (+56 → -17): Walkers at 2.76 with
  Governors walk out of the 1.2 s warning. Either accept it (Roots first) or drop Walker from the Stormcaller's
  "beats" list. I propose the second.
* **My prototypes are attack-move duels and scripted kites on a flat field**, four repetitions, with the unit
  changes patched roughly. They show direction and rough size, not final balance. Nothing was run in `match.js`.
* **Text and teaching material**: unit descriptions, AGENTS.md's roles table, `manual.js` (`ROLES`, `BEST`, both
  faction pages and tree pages), the tutorial and co-op AIs all mention removed or moved pieces.

**Questions for the owner**
1. Removals: Airship Dock, Moonlit Roost, Blight, Bloomsong, Breech-Loaders, Veteran Drill, Moonsilver Arrows,
   weapon tiers 4-5, the Quillspire as a separate building. All drawn art stays in use except the Dock and the
   Moonlit Eyrie. Any of these you want kept?
2. One armour line for the whole Court (weapons stay split): yes, or keep two for symmetry with the Concord?
3. Shelter: the same mechanic for both factions (proposed), or the Court variant where Sprigs sink into the
   Bloom and are hidden, which makes detection part of every Concord raid?
4. Foundry without a Barracks: is a machine-only Concord opening wanted, or should the Concord always start
   from infantry?
5. Gloaming Mist: is a positional "ranged damage halved inside" zone welcome, or do you prefer the plainer
   fallback?
6. The Marksman Lodge stays as a small tier-3 building. Would you rather fold the Marksman and its researches
   into the Academy and remove the Lodge too?
7. Riflemen kiting Thornspears off Bloom (0 → +100) is left as the Concord's reward for micro, now answered by
   Roots, stagger and Healing Bloom rather than by a stat change. Agreed?

## 8. Order of implementation

Each stage is one or two commits, leaves the game playable, and names the tests that gate it.

0. **Bench fix and baseline.** `giveUps` by faction in `duel.js` and `scen_lib.js`; re-run matrix, roles, comp,
   caster and kite at ups 1-2. No game change. (Changes the reading of problem 8.)
1. **Research rules** (3.1 rows 1-5): tiers, removals, Patient Hunter, double armour on plate, one Court armour
   line. D + one sim line + AI research lists. Gate: test A "sign kept".
2. **Either-or prerequisites and the shared buildings**: `reqs_met`, Moonwell, Shrine, Aerodrome, Foundry, towers;
   remove Dock and Moonlit Roost; Glimmerwing to the Moonwell; Dreadnought with flak. D + S + C (requirement
   text) + AI build orders. Gate: `soak`, `aiwatch suite`, Shrine and Foundry timings in H.
3. **Court casters**: Thornweaver (Roots from the start, new price and place), Oracle, Stormcaller; remove Blight;
   AI casting for Roots and Healing Bloom. Gate: F, B (Thornweaver row).
4. **Court cores**: Spitter Corrosion, Boar armour and stagger; AI "mixed" plan rebuilt around the borrowing
   table; beast plan without Glade and Sanctum. Gate: A (Boar, Spitter rows), G (Court rows).
5. **Concord Engine**: Walker, Ironclad, Spider Clamp, Mortar (lead, burn, no friendly fire), the AI's Foundry
   opening, Spiders in every plan, stepping out of fire. Gate: E, B (Spider, Walker), G (Concord rows), H mech ≥ 35%.
6. **Concord Regiment**: Flamer, Surgeon and free Tonic, Star Shell, Proximity Fuses at the Academy, Lodge and
   Aerostat prices. Gate: B (Flamer rows), F (Surgeon), E (ramp), C (Veilblade row).
7. **Shelter** for both factions and `worker_safety`. Gate: C, D.
8. **Towers**: Quill Crown, Cannon Tower. Gate: A (`static`), H (built in ≥ 25%).
9. **Gloaming Mist** (after question 5). Gate: G (Mortar and Thornweaver rows), F.
10. **Full `match.js` pass and tuning** against H, then the texts: descriptions, AGENTS.md roles table,
    `manual.js`, `ROLES` in `duel.js`, tutorial and co-op checks (I).
