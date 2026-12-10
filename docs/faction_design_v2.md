# Brass & Aether: faction redesign, round 2

Supersedes `docs/faction_design.md` (round 1). Design only: nothing in the game is changed by this commit.
Sources: the owner's two feedback notes (`owner_feedback_r1.md`, `owner_feedback_r2.md`), the battle lab and the
454-game report (`/home/pavel/games/ba-review/factions/r2/lab/findings.md`, `.../r2/games/findings.md`), phase 1
(`analysis.md`), and the prototypes of section 4.

Marks: **[test]** = from the two reports; **[proto]** = measured by me in a scratch copy of the simulation and data
(never the branch's files) with `dev/lab.js`, `dev/r2_sustain.js` (new) or `dev/r2_match.js`; **[calc]** = follows
from the formulas; **[judgement]** = opinion, to be tested. Lab scores: `+NN` = the first-named side wins keeping
NN% of its value; within ±20 is an even fight. Costs to build: **D** data, **S** sim, **C** client, **A** AI,
**Art** new drawing.

## Summary for the owner

The tests say the game is decided by one production wave at 7-8 minutes, by who has more bases at 10:00, and by
Riflemen. Your feedback says most units already have the right jobs, and that the computer players and my
measurements hide them. My prototypes agree with you more often than with the reports: Surgeons are worth 40% of
an army once it pauses 20 seconds between fights; a pack of unit changes moved no win rate until the computer
players' economy was touched. So this round changes **the frame the units play in** more than the units.

The biggest changes, in plain language:

1. **Fix the computer players first** (a stage of its own, before any unit verdict): Concord economy, regrouping
   to heal, casting, answering cloak and raids, scouting, building everything in the tree.
2. **Targeting and reactions**: units shoot what threatens them first and workers last; idle units shot from out
   of sight walk away together (18 of 20 Archers survive a Marksman ambush instead of 1 [proto]).
3. **Research is slower, dearer and flatter**: three weapon tiers, no stacking rifle researches, armour research
   counts double on plate, the big swings (Tonic, Thundering Charge, Whitworth) cost more and come later. With this
   alone mass Riflemen lose to Walkers, Ironclads, Flamers and Behemoths at every research level, and to storms
   until full research [proto].
4. **Greed exists, so rushes have something to punish**: a cheap, fragile Mining Camp / Sapling Grove as an early
   second base; towers cost more and are no longer a default.
5. **The map pays**: Relic Engines are held by troops, not workers, pay double and mend the holder's units
   between fights; Spires report the enemy's new tech buildings.
6. **Scouting tools**: a Signal Flare for the Concord (which also detects cloak), a Wisp for the Court, every
   tier-3 building announced, Brood Hollows that show their stored charges.
7. **The Concord sets up, the Court flows**: Ironclads go Hull-Down (+2 range, +3 armour, cannot move); Flame
   Troopers leave burning ground that melee must stand in; the Court regrows on its own Bloom and the Behemoth
   carries Bloom on its back.
8. **Mech and aircraft**: Gyros with Sky Rockets are the answer you intended, and they do answer Swarms and
   Glimmerwings (-84 to +23), but not Rocs, which exist to kill Gyros (-59). For Rocs I offer one optional stance,
   the Walker's Flak Brace (planted, long anti-air reach, half damage to ground): -59 to +37. No always-on gun.
9. **Stormcaller's Gathering Storm**: the same damage spread over five pulses that build, as you asked. Honest
   result: an ignored storm is as deadly as before and a perfect dodge still swings the fight; two more levers
   are listed.
10. **Rocketeer range 7.5**, **Spider Sabotage**, **Wolf Hamstring**, **Thornweaver's Briar Snare** (2 armour):
    every path gets a raider or a control piece with counterplay other than "build a tower".
11. **Late game demands a switch**: each capital unit is a question with a named answer in the *other* path, and
    one shared late building per faction keeps the switch possible.

Why it becomes more interesting: there is something to fight for from minute 2 (a camp to punish, a Relic to
hold), you can see what the enemy is doing in time to answer it, armies have to stop and mend (which makes room
for counter-attacks and comebacks), and no single unit or wave carries a faction.

What did not work in my tests, so you do not have to find out: a smaller Hollow bank and dearer Charge did not
dent the beast plan (79% with, 75% without); Boar armour made the Brood's lab advantage worse; the Oracle's
Healing Bloom and a 2-armour Snare do not pay for themselves in my benches; a
Warcraft-style upkeep tax bought comebacks at the price of longer, less decisive games (section 4.8). And one
number to keep in mind: giving the Concord AI 35% more income took it from 43% to 88% against the Court.

## 0. What this round keeps, drops and answers

**Round-1 decisions kept:** Airship Dock and Moonlit Roost stay as late buildings; Quillspire as the
Thornspitter's upgrade; three weapon tiers, the stacking researches removed, double armour research on plate; one
Court armour line; no Shelter; Barracks before Foundry; Thornweaver's second spell is an armour-reducing snare;
Marksman Lodge stays; Riflemen kiting Thornspears off Bloom stays.

**Round-2 feedback, point by point:**

| owner's point | where it lands |
|---|---|
| 1 targeting by threat | 3.1; [proto] 4.6 |
| 2 storm over time, ramping | 3.6 Stormcaller; [proto] 4.5 |
| 3 idle units walk away from unseen fire | 3.1; [proto] 4.6 |
| 4 cargo dies with its carrier | kept; the lab's "riders survive" idea is dropped |
| 5, 16 Veilblade a pure harasser; its kills are a response problem | unit unchanged; detection and response in 3.3 and 5 |
| 6, 13 Gyro a light harasser, anti-air after its upgrade; mech's air problem is solved by adding Gyros | 3.5; [proto] 4.2 |
| 7 Flamer | 3.4: it already beats fey infantry (+55); it had nothing against beasts. Burning ground [proto] 4.4 |
| 8, 14 Surgeons, healing between fights | you were right: +40 points of army over four fights [proto] 4.3. The fault is the AI and the bench |
| 9 Oracle and Thornweaver are supports | 3.6; Briar Snare [proto] 4.7; Oracle honest result in 4.3 |
| 10 swing research not cheap or early | 3.1 |
| 11 mass Riflemen weak to splash and armour | holds under the approved research rules [proto] 4.1 |
| 12 Rocketeers | 3.4 |
| 15 rushes punish greed | 3.2 |
| 17 casters unused is an AI issue | 5 |
| 18 tech switches hard but necessary late | 3.7 |
| 19 own suggestions and root causes | 2, 3.2, 3.3, 3.8 |

## 1. Vision

**Brass Concord: sets up.** It wins where it has had ten seconds to prepare: a Hull-Down Ironclad, a fire line,
mines, a Mortar with a spotter overhead. *Regiment* (infantry) is the tempo arm: cheap, replaced fast, strong for
ten seconds of Tonic, mended by Surgeons between fights, dead to splash and plate. *Engine* (machines) is the
ground-holding arm: few units, almost no losses when dug in, blind upwards, slow to move. *Sky* is the shared
wing either arm opens: Gyros are eyes, raiders and (upgraded) the escort that keeps Swarms off the machines.

**Verdant Court: flows.** It wins where it arrives first and where its Bloom is. *Fey Host* is a ranged line with
spells that decide where the enemy may stand (storm, snare, wall). *Wild Brood* banks Hollow charges and floods.
The Bloom is home ground in a real sense: faster, and wounds close on it. The Court is fragile where it has to
stand still on bare earth.

**Dynamics the game lacks and should have**

1. *An early game.* Something to gain and to lose between 2:00 and 6:00: a greedy second base, a Relic, a scout.
   [test: first real fight 6:40; no game of 454 decided before 10:00; one worker dies per side in five minutes.]
2. *A map that pays.* Places worth standing on. [test: contains change no income; Relics are 7% of income.]
3. *Reading the enemy.* Information in time to act. [test: tech buildings seen 2-6 minutes late.]
4. *Harassment with counterplay.* Every path has a raider; the answer is a response, not a default tower.
   [test: only cloaked raids pay; a tower and a few Riflemen stop the rest.]
5. *Combined arms.* Each path has a hole the other path or the shared wing fills. [test: Riflemen do 50-65% of
   Concord damage; every other Concord unit lowers a rifle army's score.]
6. *A rhythm of fight, fall back, mend, return.* [test: half of games end by attrition with no decisive battle;
   the AI never regroups; behind 1.5x at 10:00 wins 11%.]
7. *A late game that asks new questions.* Capital units that force a switch. [test: armies converge on two kinds;
   switches at 7:00 lose.]

## 2. Root causes: where I agree with the notes, and what I add

* **Measurement blind spots: agreed, and now measured.** In one 15-second fight a Surgeon is dead weight. Over
  four fights with 20 s between them, four Surgeons in a 2000 army turn "wiped by the third wave" into "40% alive
  after the fourth", healing 75% of the army's value [proto 4.3]. `dev/r2_sustain.js` is the new bench.
* **The AI never regroups: agreed.** It is the first item of stage 1.
* **The beast wave is a production mechanic: partly.** I cut the Hollow bank from 6 to 4 and made Thundering
  Charge dearer and later: beast plan 9 of 12 with the changes, 8 of 12 without [proto 4.8]. The bank is not the
  lever by itself.
* **My addition: the Concord AI's income is the wave's other half.** In Concord v Court games both sides have
  about 26 workers and two halls at 8:00, and the Court earns 2026 a minute against the Concord's 1464. The
  Concord's income then stays near 1500 from 8:00 to 15:00 while its workers go from 27 to 34 and its halls from
  two to three [proto, 36 games, after capping its workers]. `dev/econ.js` gives both factions about the same per
  saturated base (1272 v 1399), so this is not the factions' economies; it is how the Concord AI staffs coal and
  pumps and how late it moves workers to a new hall (main coal is 7200 and is mined out by about 9:00 at 940 a
  minute [calc]). With the Concord's income raised 35% in the scratch copy the Concord wins 88% (4.8).
  Until this is fixed, "Court 63%" measures the AI.
* **No greedy opening to punish: agreed.** The lab already shows a timing attack kills a defender who has half its
  army (0% held, 16 of 16 workers) and never one who has all of it [test, tempo]. Rushes work; greed is missing.
* **The Court lacks early splash and armour: half agreed.** With the approved research rules the Rifleman is
  already held even by Thornspears (-6 / -11 at research 0 / 2), beaten by storms, and at full research held by
  Boars (+61 → -1) [proto 4.1, 4.7]. What the Court lacks is those tools *before 6:00* against a rifle timing: the
  Stormcaller sits behind Moonwell and Sanctum. I move it. Boar armour 5 was tested and made things worse (4.7).
* **Harassment and casters are AI issues: agreed for the Veilblade and the Stormcaller**, whose effects are large
  when used. Not fully for Spider and Wolf raids, which lose to one tower by arithmetic (a Wolf has 36 health);
  they get a target other than the worker line (3.4, 3.6).
* **Where I disagree with the lab report:** the Ironclad pintle gun works too well to be a "specific" answer
  (Engine v Rocs -62 to +37 with no decision from the player [proto 4.2]); the Flamer and Surgeon "never earn a
  place" verdicts were bench artefacts; "riders should survive the Behemoth" is withdrawn.

## 3. The changes

### 3.1 Rules for every unit

| change | what | why | plays | cost |
|---|---|---|---|---|
| **Threat-first targeting** | `target_score`: first what can hurt *this* unit (and casters, healers); then other armed units; then workers; then buildings | owner 1; [test] attack-move shot workers as readily as soldiers | raids still kill workers when nothing defends them; a defended line is fought over, not farmed. An aircraft ignores ground-only units until they are all that is left | S: ten lines; A: none. [proto 4.6] |
| **Alarm** | an idle unit hit by something it cannot see or reach walks 5 tiles away from the shot, and takes idle friends within 4 tiles with it | owner 3; [test] 4 Marksmen killed 19 of 20 idle Archers | long-range pokes (Marksman, Mortar, Glimmerwing) move an army instead of deleting it; Hold Position overrides it | S: one branch in `damage`; C: none. [proto] 1 of 20 alive → 18 of 20 |
| **Weapon research** | 5 tiers → 3; cost 75/75 each → 100/100, 150/150, 200/200; time 54 → 75 s | approved; owner 10 | the third tier is a mid-game commitment | D; A research lists |
| **Armour research** | +1 a tier, +2 on units with base armour 3 or more; time 60 → 80 s | approved | plate keeps its meaning at full research | S one line (`stat_armor`) |
| **Removed** | Breech-Loaders, Veteran Drill, Moonsilver Arrows; Patient Hunter no longer pierces | approved | Riflemen and Archers stop out-growing their counters | D |
| **Swing research later and dearer** | Tonic 100/100, 84 s → 150/150, 110 s; Whitworth Sights needs the Lodge, 150/150; Thundering Charge 100/100, 60 s → 150/150, 90 s; Farsight needs the Shrine | owner 10 | the rifle timing with Tonic moves from about 4:30 to about 5:30; the charge wave from 6:30 to about 7:30 [calc]. Both stay strong; both can be scouted | D |
| **One Court armour line** | Barkskin at the Moonwell for every Court unit | approved | mixing paths costs one line less | D |
| **Either-or prerequisites** | `requires` entries may be lists (any one is enough) | shared late buildings, 3.7 | | S (`reqs_met`), C (requirement text) |

### 3.2 Economy and the early game: make greed, then punish it

*Idea from Age of Empires' mining camps and StarCraft's fast expansion.*

| change | what | why | plays | cost |
|---|---|---|---|---|
| **Mining Camp** (Concord) / **Sapling Grove** (Court) | a second-base starter: 200 coal / 175 aether (the Sprig as now), 40 s, 700 health, a drop-off with +4 supply; trains no workers. Upgrades in place to a full Town Hall / Heart Grove for 250 / 200, 45 s | the full hall is 400 and 76 s, so nobody expands before a second production building, and every default opening is rush-proof [test] | a camp at about 2:15 doubles coal by 4:00 and is a 700-health building with no army behind it. Eight Riflemen or twelve Wolves at 3:00 beat a defender with half their value every time [test, tempo 0%/16]. The greedy player must scout, wall with units, or pay for a tower | D (two buildings, a `convert`), C (two buttons), Art (small: the hall's first building stage), A (a `greedy` opening for both factions and a rush that looks for it) |
| **Towers are a choice** | Gatling Tower 125 coal, 31 s → 150 coal + 25 aether, 40 s; Thornspitter unchanged (it already costs a Sprig) | owner's note: a tower should delay tech. The Concord's first 25 aether is a Flamer or half a pump | AI stops building one at 2:54 by default and builds it on a sighting (stage 1) | D, A |
| **Relic and camp timing** | see 3.3: the first squad out at 2:30 has a Relic to take | early skirmishes of 4-8 units | | |

Counter-play to rushes stays what it is today: equal army at home holds every timing with no worker lost [test].
What changes is that being greedy is now tempting, and being safe is no longer free.

### 3.3 The map: objectives and scouting

*Ideas from Company of Heroes' territory points, Northgard's zones, StarCraft's Comsat and Xel'Naga towers,
Warcraft III's fountains.*

| change | what | why | plays | cost |
|---|---|---|---|---|
| **Relic Engines are held by troops** | captured by ground army units standing at it uncontested for 20 s (the Spire's rule), not by workers; lost the same way. Income 144 → 240 a minute (about four workers) | [test] 0.7 captures a game, 7% of income, no reason to stand anywhere | the first squads have somewhere to go; a contain *at a Relic* now pays; a raid on a Relic guard is a second kind of raid | S (reuse `update_neutral`'s Spire branch), C (capture ring), A (`relics_think` sends a squad, not Engineers) |
| **Aid Station** | the holder's ground units within 7 tiles of its Relic that have not been hit for 5 s mend 4 health a second (machines too) | owner 14: healing between fights is massive value; the map should hand it to whoever holds the middle | fight, fall back 10 tiles, return at full health while the enemy walks home. The counter is to follow up at once or take the Relic | S (five lines), C (a glow) |
| **Spire telegraph** | the Spire's holder also gets a message when an enemy finishes a tech building ("the enemy has built a Skyroot Eyrie") | [test] Eyrie seen in 5 of 12 games, Bower 6 minutes late | map control buys information; the answer is to contest the Spire | S (one message), C none |
| **Signal Flare** (Concord, Town Hall ability) | 50 coal, 75 s cooldown: 8 s of sight and cloak detection in a 7-tile circle anywhere | scouting; and mobile detection against Veilblades for a Concord without an Observation Tower in the right place (owner 5, 16: answer cloak with detection) | scan the enemy's tech at 3:00 instead of guessing; scan the worker line when Engineers die to nothing. Costs a Rifleman each time | S (a timed vision source and detector), C (button, flare effect), A, Art (small) |
| **Wisp** (Court, from a Lanternshroom) | 25 aether: a slow flying light, 30 health, sight 8, no attack, fades after 90 s | the Court's scout; the Oracle's Wisp Mark stays the army's eye | cheap enough to send every two minutes; any anti-air kills it | D (a unit), Art (small), A |
| **Announcements and tells** | every tier-3 building is announced like the Slipway (Dock, Lodge, Shrine, Moonlit Roost, Dragon Roost). A Brood Hollow shows its stored charges (cocoons) to anyone who sees it | [test] the beast wave is the first information the Concord gets about itself | a scout at 6:00 that counts 8 cocoons knows what is coming | C (cocoon count is already in the snapshot for the owner), S (messages) |

### 3.4 Brass Concord, unit by unit

Only changes are listed. "Role" follows the owner's intended roles.

| unit | change | role, and how it earns it | counter-play | cost |
|---|---|---|---|---|
| Rifleman | none | core ranged and anti-air; weak to splash and plate. Under 3.1's rules, at research 0 / 2: v Walker -46 / -34, v Ironclad -65 / -87, v Flamer -62 / -40, v Behemoth -81 / -87, v Archers with two Stormcallers -61 / -4 [proto] | | — |
| Flame Trooper | **Burning ground**: once a second its flame leaves a 1-tile patch that burns 4 s for 8 a second, ignoring armour, enemy ground units only; fire also scorches Bloom there for 20 s | owner 7. Today it does 21 a second to infantry and 5 to a beast (its bonus is infantry-only), so it beats the fey line (+55) and is useless against the Brood (-48). With fire: 25% Flamers in a rifle army v the Brood -19 → +15, v Boars -37 → -14, v the AI's beast mix -15 → +6; Flamers alone still lose to Boars (-9) [proto 4.4] | melee must fight in the fire or wait 4 s; ranged units and aircraft ignore it; the Court pulls back and re-engages beside it | D + S (a `fire` cloud at the target, the Dragon's Inferno code); C (reuse the Inferno ground fire); A (melee units step out of fire) |
| Rocketeer | range 6.5 → **7.5**, speed 2.4 → 2.5, +16 → **+24 to buildings**. The bonus to machines drops +24 → +12 and **Shaped Charges** (moved to the Academy alone, 150/150, 90 s) restores it and pierces fully | owner 12. It already kites: v Walker +48 → +86, v Ironclad +19 → +81 with stutter-step [proto]. The extra tile makes the same true against range-6 Ironclads without perfect timing | Spiders, Wolves, anything fast; a reload of 2.4 s | D |
| Field Surgeon | heals 8 a second in a fight and **16 when neither it nor the patient was hit for 5 s**; follows the nearest wounded infantry | owner 8, 14. +40 points of army over four fights with a 20 s pause, 0 with no pause [proto 4.3] | deny the pause: follow up, or raid while the army mends | D + S (two lines); A: regroup (5) |
| Marksman | none | caster and Spitter killer; Alarm (3.1) means it moves an idle army rather than farming it | | — |
| Clockwork Spider | **Clamp**: its bite slows the target 40% for 1.5 s. **Sabotage**: ordered onto a pump, Coal Roots, Tenement, Lanternshroom or production building it latches on for 4 s (cannot move or bite) and jams the building for 30 s: no income, no supply, no production | [test] never worth building: 6 workers a game and dead to one tower. A Spider under one Gatling Tower lives about 11 s [calc], long enough to jam one building | kill it during the 4 s: two units at home do it, a tower alone does not. Engineers repair the jam in 5 s | D + S (an order, a `jammed` timer on buildings), C (button, sparks), A |
| Steam Walker | speed 1.6 → **2.0**; optional **Flak Brace** (3.5) | armoured skirmisher and mobile anti-air | Thornspears, Spitters, Rocketeers | D (+ S for the stance) |
| Ironclad | **Hull-Down** (toggle, 1.5 s down, 1 s up): cannot move, +2 range (8), +3 armour, turret still turns | "takes ground and holds it". Defending Ironclads against the Brood: open field +2 → -27 for the attacker, a 4-tile choke -28 → -44, a bridge +4 → -21 [proto 4.2]; attacking with it gains nothing | go round; aircraft; Mortar-range units (Glimmerwing 9, Marksman 11); Snare | D + S (a stance: speed, range, armour), C (button, a dug-in pose: Art small), A (brace when defending) |
| Siege Mortar | none (its shells are a dodge check, which the lab rates as good play; Alarm makes it move armies) | siege, range 11 | | — |
| Gyrocopter | **fires while moving**. Sky Rockets unchanged (the upgrade is what makes it anti-air) | owner 6: light harasser; with Sky Rockets the Engine's escort (3.5) | Rocs, Archers, Riflemen, towers | D (`fireOnMove`) |
| Aerostat, Dirigible, Dreadnought, Landship | none; the Dock stays the Dreadnought's building | late-game questions (3.7) | | A only (5) |
| Engineer | **Fall Back** (one key on the Town Hall): workers within 10 tiles run to the nearest own tower or army unit and return when no enemy is within 8 tiles for 5 s | not Shelter: nobody is protected by it; it is the "workers flee towards the army" response as one key instead of a drag | raiders follow them into the tower's fire, or stay on the buildings | S (small), C (button), A |

### 3.5 Mech and anti-air: the answer

The owner's position: mech's weakness can be the sky, and Gyros fix it as combined arms. Tested at 2500 value,
research 1 (so Sky Rockets are in), the approved research rules, attack-move [proto]:

| Engine army | Rocs | Swarms | Rocs + Swarms | Court air mix | Glimmerwings | Brood + air |
|---|---|---|---|---|---|---|
| 5 Walkers, 3 Ironclads, 1 Mortar (today) | -64 | -84 | -78 | -70 | +74 | -48 |
| 4 Walkers, 3 Ironclads, **4 Gyros** | -59 | **+23** | -76 | -45 | +87 | -40 |
| 3 Ironclads, 2 Walkers, **6 Gyros** | -78 | +36 | -75 | -62 | +87 | -39 |
| 4 Walkers, 3 Ironclads, 4 Gyros, **Flak Brace** | **+37** | — | -31 | **+45** | — | -14 |
| the same, and Sky Rockets +12 to heavy flyers | +41 | — | +1 | +55 | — | +4 |
| (rejected) Ironclad pintle gun, no Gyros | +37 | -64 | -62 | +14 | +74 | -3 |

Reading: Gyros are the answer to Swarms and Glimmerwings and to nothing with Rocs in it, because the Roc is the
Court's Gyro-killer by design (16 Gyros v 11 Rocs: -61). So the web is: Swarms eat Ironclads, Gyros eat Swarms,
Rocs eat Gyros, and the Engine needs something on the ground for Rocs. Three ways to give it that:

* **A. Combined arms only (the owner's stated intent).** Rocs are answered by Walkers in number (60% Walkers: +34)
  or by borrowed Riflemen (+50). Costs nothing. The Engine stays the path that must mix; a Court that adds four
  Rocs to its Swarms beats any Engine and Gyro army that has not.
* **B. Walker Flak Brace (my recommendation).** A stance, 1.5 s to plant, 1 s to stand: the Walker cannot move,
  its guns reach aircraft at 8 tiles for double damage, and it does half damage to ground targets. It is "a
  specific anti-air for specific situations": it protects a place (a Hull-Down line, a Mortar battery, a base),
  not a moving army, and a planted Walker is a poor Walker against the Thornspears walking up to it. The Court
  answers by coming on the ground, or by going where the Walkers are not. From Brood War's Goliath range and
  StarCraft II's Thor and Cyclone lock.
* **C. Ironclad pintle gun.** Measured, and rejected: it needs no decision, and it removes the weakness instead of
  giving it an answer (the Ironclad-only army goes from -100 to -32 against Rocs).

Either way: Sky Rockets stay a research (150/100), the Dreadnought's Flak Turret stays a Dock research, and the AI
learns to add Gyros to a mech army when it sees flyers (5).

### 3.6 Verdant Court, unit by unit

| unit | change | role, and how it earns it | counter-play | cost |
|---|---|---|---|---|
| The Bloom | **Regrowth**: Court ground units on their own Bloom that have not been hit for 5 s regain 3 health a second | owner 14; the Court's "healer" is its ground. A Host that fights four waves on Bloom with 20 s between them keeps 45% instead of 24% [proto 4.3] | fight it off its Bloom; do not give it the 20 s; burn the Bloom (Flamers) | S (five lines), C (a shimmer) |
| Brood Hollow | bank and regrowth unchanged for now; cocoons visible (3.3) | the flood is the Brood's identity. Bank 6 → 4 changed nothing in whole games [proto 4.8]; it stays a tuning lever for after the AI stage | scout the cocoons; Hull-Down, fire, mines | C |
| Briar Archer, Thornspear, Veilblade, Roc, Swarm, Owl, Dragon | none (research rules of 3.1 apply) | Veilblade: a pure harasser that wins no fight (0.02-0.10 dealt per value even when seen [test]); the Concord's answers are the Flare, the Observation Tower and an AI that buys them | | — |
| Stormcaller | **Gathering Storm**: the strike becomes five pulses over 2.8 s carrying 15, 15, 20, 20 and 30% of 48 damage (radius 1.3 → 1.5), the first 0.4 s after the cast. Needs only the **Moonwell** (not the Sanctum) | owner 2; and the Court's splash arrives by about 3:00 instead of 5:00 for either path (the note on early splash) | walking out after the first pulse saves most of the damage; standing costs 48. Marksmen, Spiders, Gyros on the caster | D + S (three lines: several delayed strikes), C (a storm that darkens; the warning ring stays), A (cast on clumps) |
| Thornweaver | cost 150/200 → 100/150, supply 3 → 2; needs Moonwell + Sanctum **or** Den. **Grasping Roots** from the start, same size (2.5 tiles, 4 s), 125 → 100 energy. **Briar Snare** replaces Blight: what the Roots hold also loses **2 armour** for 8 s. Deep Roots (aircraft) stays a Shrine research | owner 9 and round 1's decision: control. Honest result (4.7): -2 armour is +11-13% damage on plate [calc] and no version earned its place in the lab's attack-move battles; its worth must come from the pin, to be judged with a casting AI | spread out; Marksmen; kill it first (it is the unit the Threat rule sends casters' enemies at) | D + S (one line in `roots`), C (reuse the corroded-armour flag), A (cast on plate and on kiters; Roots before anything else is already its habit) |
| Lumen Oracle | needs only the Moonwell; starts with 75 energy; **Healing Bloom needs no research** (75 energy, radius 3, 10 s) and is *Bloom*: speed and Regrowth for whoever stands on it; Wisp Mark and Thornwall unchanged | owner 9. Honest result: as a healer it does not pay against focused fire, with any numbers I tried (4.3). Its job is to bring home ground along (speed for a Brood attack, Regrowth for the pause after a fight) and sight (Wisp Mark). I would judge it on those in real games after the AI stage | Marksmen, raiders, burning the patch | D |
| Dire Wolf | **Hamstring**: a bite slows non-heavy ground units 30% for 1.5 s | [test] 0.25 dealt per value on raids. It gets a job nothing else in the Court has: catching what runs (workers falling back, kiting Riflemen, retreating wounded) | Flamers' fire, a formed line; the slow does not stack | D + S (one line in `fire`, the dormant `slow_t`) |
| Thornback Boar | none; armour 5 was tested and rejected (4.7) | charger | | — |
| Bog Spitter | 12 (+4 heavy) → 10 (+8 heavy), range 5 → 5.5 | round 1: it should not be a second Archer; best Court trader at 1.68 [test]. Brood v the 13 Concord armies at research 0: 11-1 → 7-2 [proto 4.9] | Riflemen, Archers | D |
| Mossback Behemoth | **Mossback**: Bloom grows 4 tiles round it as it walks and withers behind it | the beast that makes the fey better: Archers and Thornspears beside it are 30% faster and regrow between fights, away from home. Not measurable in the lab arena (Bloom is frozen there): [judgement] | Rocketeers; killing it takes the Bloom away | S (a unit as a Bloom source in `update_bloom`), C none |
| Glimmerwing, Moonlit Roost | unchanged | late siege that out-ranges towers (3.7) | | A |
| Thornspitter → Quillspire | approved conversion | | | D |

### 3.7 The late game: questions that force a switch

Owner 18: switching stays hard, and becomes necessary late. Each capital unit is a question whose best answer lies
outside the path that is most likely facing it; one shared late building per faction keeps the answer reachable.

| the question (arrives about) | it beats | the answer, and where it lives |
|---|---|---|
| Dreadnought (Dock, 12:00+) | every ground-only army; Swarms | Rocs and Spitters (Brood) or Quill Crowns and Deep Roots (Host): a fey player must open the Den or the Shrine |
| Landship (Slipway, 11:00+) | every ground army, towers | Swarms (Brood), Briar Snare + Archers (Host), Rocketeers with Shaped Charges in the mirror |
| Glimmerwings (Moonlit Roost, 11:00+) | towers, Hull-Down lines, Mortars | Gyros with Sky Rockets (Sky): a Regiment player must open the Aerodrome |
| Behemoths with Mossback (Shrine, 10:00+) | infantry lines, Walkers, towers | Rocketeers (Regiment), Ironclads Hull-Down, Gyros: an Engine player needs the Academy |
| Elder Dragon (Roost, 14:00+) | everything at equal cost but the Landship | Walkers braced, massed Rocketeers with Proximity Fuses, the Landship |

To keep switching possible: **Heartwood Shrine needs Sanctum or Den** (round 1; today a beast player builds a
Glade and a Sanctum at 46 and 52 supply only to reach it), **Aerodrome needs Foundry or Academy**, and the
announcements of 3.3 give the two minutes a switch takes. Switching *early* stays punished on purpose (bio → mech at
7:00 wins 17% [test]).

### 3.8 Considered and not proposed

* **Upkeep** (Warcraft III: income falls as supply rises), as a comeback lever. It works and makes games drag (4.8).
* **Ironclad pintle gun**: 3.5.
* **Removing the Surgeon, Aerostat or Flamer, or merging the Surgeon into the Dirigible** (a StarCraft II Medivac):
  attractive on round-2's first evidence, wrong after the sustain bench and the owner's roles.
* **Howdah riders surviving their Behemoth**: the owner's call.
* **Veilblade ambush strike**: it is a harasser; no.
* **Militia** (workers take up arms when raided): too close to Shelter in what it does to raids.
* **A new unit.** None is proposed. The gaps found are filled by stances and abilities on existing art.

## 4. Prototype results

Scratch copy (rebuild it with `node dev/r2_proto_sim.js . <scratch dir>`, which also writes the data patches):
the simulation with data-driven additions (stances, burning ground, slow on hit, roots that strip
armour, staged storms, Regrowth, unit-carried Bloom, threat targeting, alarm, upkeep, an income factor, a Concord
AI worker cap), each inert unless a data patch asks for it. Lab runs: 3-4 repetitions, attack-move unless said.
Whole games: the 36 Concord v Court games of the round-2 suite on CF, IE and RG (same seeds, all 12 strategy
pairings), hard AI, 20 minutes. **36 games move by ±8 points on noise alone.** The stances were prototyped as
automatic (the unit braces when a target for its braced gun is near), which understates a player's control.

### 4.1 The approved research rules alone
Composition matrix, 2500 value, 13 Concord armies v 13 Court armies [proto]; "now" is the lab's table [test].

| | now, research 2 | rules of 3.1, research 0 | rules of 3.1, research 2 |
|---|---|---|---|
| pure Riflemen, average | **+42** (beats 11, loses 1) | +9 (6 / 4) | **-1** (4 / 3) |
| Engine (Walkers, Ironclads, Mortar) | +23 | +18 | +23 |
| best Concord army | Riflemen | Engine | Ironclads + Mortars +26, Engine +23 |
| Brood (Wolf, Boar, Spitter) v the 13 Concord armies | 5 wins, 2 losses | 10 wins, 1 loss | **12 wins, 0 losses** |
| all Concord v all Court, average | about +5 | about -17 | about -11 |

So the approved rules end the rifle problem and expose the next one: with research flat, the Brood's core beats
every Concord army at even value, and the Concord's own tools against melee (Flamer, Hull-Down) matter.

### 4.2 Mech stances and anti-air
The table of 3.5, and for Hull-Down the lab's terrain bench (the Brood attacks an Engine army that waits;
+ = the attacker wins, without → with Hull-Down): open field +2 → **-27**, 4-tile choke -28 → **-44**, bridge
+4 → **-21**, up a ramp +11 → -7, behind towers -32 → -37; but the river case (both sides must cross) -25 → +12:
an automatic brace is wrong when the army has to move. The Engine attacking with it: no gain (open -22 → -23). It is a defender's tool, as meant.
Flak Brace in the lab's air table: Engine v Rocs -62 → -5, v the Court's air mix -69 → +29, 60% Walkers v Swarms
-54 → +46; with the pintle as well +59 / +35. Walker speed 2.0 made no difference in set battles.

### 4.3 Sustain (`node dev/r2_sustain.js`)
An army of 2000 meets four waves of 45% of its value; it stands still between waves.

| army | pause | without healers: alive after wave 4 | with | value healed |
|---|---|---|---|---|
| Riflemen ± 4 Surgeons | 0 s | 0% (dies in wave 4) | 0% | 48% |
| | 20 s | 0% | **40%** | 75% |
| Regiment ± 4 Surgeons | 20 s | 0% (dies in wave 3) | **47%** | 91% |
| Host on its Bloom, Regrowth 3/s | 0 s / 20 s | 24% | 28% / **45%** | 14% |
| Host ± 3 Oracles (today's Healing Bloom) | 20 s | 21% | 0% (dies in wave 3) | 3% |
| the same, Healing Bloom 50 energy, 8/s, 10 s | 20 s | 21% | 0% (dies in wave 4) | 12% |
| Engine ± 6 Engineers repairing | 20 s | 20% | 32% | 30% |

Surgeons pay as soon as there is a pause; nothing in today's AI ever pauses. The Oracle does not: Riflemen finish
wounded Archers rather than leave them to be healed, and three Oracles are 19% fewer fighters. A patch that is
also Bloom (speed, Regrowth) is what I propose instead of a bigger heal.

### 4.4 Burning ground
1 tile, 4 s, 8 a second, one patch a second for each Flamer; research 1; + = the Concord wins.

| | v Brood | v Wolves + Boars | v Boars | v Host | v Thornspears | v AI beast mix |
|---|---|---|---|---|---|---|
| 32 Riflemen + 9 Flamers, today | -19 | +42 | -37 | +22 | +58 | -15 |
| with burning ground | **+15** | +54 | -14 | +34 | +61 | +6 |
| 25 Flamers, today → with | -48 → -30 | +25 → +40 | -43 → -9 | +55 → +57 | +66 → +67 | -44 → -38 |

A stronger version (1.2 tiles, 5 s, 10 a second, a faster and tougher Flamer) made Flamers beat Boars alone (+26)
and was dropped. In whole games (4.8) the Flamer's dealt per made rose from 0.50 to 0.60.

### 4.5 Gathering Storm
Riflemen v Host with Stormcallers, 2500 value, lab micro bench: the Concord side attack-moves / dodges.

| storm | attack-move | dodging | swing |
|---|---|---|---|
| today: 50 at once after 1.4 s | -62 | +29 | 91 |
| 60 over five pulses (8-40%) | -52 | +28 | 80 |
| **48 over five pulses (15-30%), radius 1.5** | -52 | +25 | 78 |
| 44 over five pulses, first at 0.3 s | -54 | +20 | 74 |

The storm now hurts either way and most of it lands late, as asked, but the swing barely narrows: the dodging
script is perfect, and an ignored storm still kills a rifle clump because storms overlap. Next levers, untested:
a unit takes damage from one storm at a time, and total damage below a Rifleman's health (44 of 55) so an ignored
storm cripples and the Archers must finish. I would tune this with people, not scripts.

### 4.6 Targeting and Alarm
Alarm: 4 Marksmen at 10 tiles v 20 idle Archers, 40 s: 1 alive today; 6 if only the Archer that is hit moves;
**18** when idle friends within 4 tiles go with it. Threat-first targeting in the lab's timing attacks:
attackers stop
chasing workers while the defenders shoot them. 12 Wolves at 2:00 against a Concord with half their value at home:
today the Wolves kill 16 workers and all die ("held"); with threat-first they kill the defenders, then the workers
(0 of 4 held). 4 Boars + 6 Wolves against three quarters of their value with the workers pulled: held 100% → 0%.
Against an equal army nothing changes in 7 of 9 timings (0 workers lost); in two the defender loses more workers
(Spider timing 7 → 15), because its own soldiers no longer shoot the raiders on the workers first. So this rule
also sharpens the rush-against-greed side of 3.2, and stage 2 should add "defenders treat units attacking their
workers as threats".

### 4.7 Court control and armour
**Briar Snare: not earned yet.** Host of 2500 with two Thornweavers, attack-move, research 1 (+ = the Court wins):

| v | no Thornweaver | today's (Roots 2.5 tiles, Blight) | Snare, small (1.5 tiles, 3 s, -2 armour, cheaper) | Snare on full-size Roots (2.5, 4 s, cheaper) |
|---|---|---|---|---|
| Engine | -62 | -58 | -65 | -66 |
| Ironclads + Mortars | -64 | -49 | -66 | -66 |
| 14 Walkers | +42 | -16 | -17 | -16 |
| Riflemen | +16 | -11 | -29 | -27 |
| Riflemen + Walkers | +54 | +24 | +27 | +38 |

Two armour is +11% damage on an Ironclad and +13% on a Walker for 8 s [calc]; it does not pay for the fighters the
Thornweaver replaces, and it replaces a Blight that did more. Kiting Riflemen still gain against a Host with
Thornweavers of either kind (+43 today, +25 with the Snare). So with the owner's cap of "under 3", the Snare is
flavour on top of Roots, and the Thornweaver's worth has to come from the pin: holding kiters and aircraft for the
storm and the wolves, which an attack-move bench with a simple casting script does not show. I keep the proposal
(the owner's decision) and list it as question 6: judge it after the casting AI exists, and if it still does not
pay, make the snared area linger (8 s of -2 armour and a 30% slow for whatever stands in it) before raising the
number.

**Boar armour 5 (the "Court armour at tier 2" idea): not proposed.** Riflemen v Boars at 2500 value, research 0 / 2:
+61 / -1 with today's armour 3 → +37 / -18; Rifle army v Brood +42 / -11 → +32 / -27. It does not flip the early
fight and it deepens the Brood's late advantage (4.9). The Court's early answers to Riflemen are the storm at the
Moonwell and Thornspears.

### 4.8 Whole games

| 36 Concord v Court games | Concord wins | beast plan | fey | mixed | bio | mech | first real fight | 1.5x behind at 10:00 and won | base lead at 10:00 won |
|---|---|---|---|---|---|---|---|---|---|
| today [test, same games] | 35% | 88% | 79% | 29% | 56% | 39% | 7:00 | 2 of 28 | 90% |
| + Concord AI worker cap (12 a hall + 3 a pump, 34) | 42% | 75% | 67% | 33% | 72% | 44% | 6:50 | 4 of 25 | 79% |
| + unit pack: 3.1 research, burning ground, Flak Brace, storm, Regrowth, Hollow bank 4, dear Charge and Tonic | 43% | 79% | 58% | 33% | 72% | 44% | 7:00 | 3 of 24 | 76% |
| + upkeep (income x0.85 above 50 supply, x0.7 above 80) | 42% | 79% | 67% | 29% | 33% | 50% | 7:00 | **8 of 27** | 78% |
| unit pack + Concord income x1.35 (no upkeep) | **88%** | 25% | 0% | 13% | 83% | 100% | 6:30 | 1 of 25 | 80% |

Reading. (1) One AI fix moved the matchup as much as the whole unit pack did not: the pack's effect is inside the
noise, because the AI does not use what the pack offers (it does not brace on purpose, pause to mend, hold a fire
line, or scout the cocoons). (2) The beast plan survives a smaller bank and a later Charge. (3) Income decides this matchup. The x1.35 factor
overshot: it took the Concord from 0.72 of the Court's income at 8:00 (1474 v 2045) to 1.13 (2264 v 1994), and the
Concord went from 43% to 88%, mech from 4 of 9 to 9 of 9, with 22% of games over before 10:00. A swing of 45 points
for 40% more income says two things: the AI's economy must be right before any unit number is tuned, and at equal
income today's units probably favour the Concord, not the Court.
(4) Upkeep
does produce comebacks (8 of 27 sides 1.5x behind at 10:00 won, against 3 of 24) and costs decisiveness: 47% of
games undecided at 20:00 against 39%, endings by a decisive battle 25% against 42%. Not proposed; Regrowth, the Aid
Station and an AI that regroups aim at the same comebacks without taxing the leader.

### 4.9 The whole unit pack in the lab
The composition matrix again (13 v 13 armies, 2500 value) with everything prototyped at once: 3.1's rules, burning
ground, Flak Brace, the storm, Rocketeer range, Clamp, Hamstring, threat targeting, Alarm (and, as tested then, the
small Snare, Boar armour 5 and a 100/100 Stormcaller, none of which I propose).

| | 3.1 rules only (4.1), research 0 / 2 | whole pack, 0 / 2 | pack without Boar armour, Spitter at 10 (+8 heavy), 0 / 2 |
|---|---|---|---|
| all Concord v all Court, average | -17 / -11 | -11 / -6 | (beast columns only) |
| Brood (Wolf, Boar, Spitter): wins-losses v 13 Concord armies | 10-1 / 12-0 | 11-1 / 13-0 | **7-2** / 12-1 |
| AI beast mix | 6-2 / 7-0 | 4-1 / 6-1 | 3-6 / 6-2 |
| Boar + Spitter + Behemoth | 13-0 / 12-0 | 11-0 / 9-0 | 13-0 / 10-0 |
| Archers + Behemoths | 11-0 / 9-2 | 10-0 / 8-3 | 10-0 / 8-3 |
| Riflemen, average | +9 / -1 | +7 / -4 | |
| Engine, average | +18 / +23 | +22 / +31 | |

Honest reading: in set battles at even value the Court's beasts stay ahead after the pack. The Spitter change
helps at research 0; the armies with Behemoths lose to almost nothing in an attack-move bench, while in real games
the Behemoth deals 0.54 of its cost because it is late and slow [test]. And 4.8 says the same game swings 45 points
on income. So I do **not** propose beast stat cuts now: the lab's beast advantage and the AI's income gap must be
separated first (stage 1), and the first unit levers after that are the Behemoth's price (250/325) and the Hollow
bank, not the Boar.

## 5. AI changes (stage 1, before any unit verdict)

In the order I would do them; each names the fault it removes [test unless marked].

1. **Concord economy.** Worker target 12 a hall + 3 a pump, at most 34 (prototyped: +7 points). Then find why
   income stays near 1500 a minute from 8:00 to 15:00 with three halls [proto]: staffing of coal against pumps,
   transfer to a new hall when the main's coal runs out, expansion timing (second hall at 6:00 v the Court's 5:00).
   Gate: Concord income within 10% of the Court's at 8:00 and 12:00 with equal workers.
2. **Regroup to heal.** After a fight in which it lost more than a third of its value, or when under 60% health,
   the army falls back to its Surgeons / own Bloom / a held Relic / home and waits until 85% health or 30 s,
   unless the enemy is routed. This is what makes Surgeons, Regrowth, the Aid Station and repair measurable.
3. **Caster usage.** Storm on the densest group not containing its own melee; Roots and Snare on plate and on
   kiters; Thornweaver may cast its second spell first (today Roots at 125 energy always pre-empt Blight: 0 casts);
   Healing Bloom under the army when it attacks off Bloom; Thornwall across a choke when retreating; Snipe on
   casters; Tonic at contact. Gate: every spell cast at least once a game by the plans that own it.
4. **Answer cloak and raids.** Buy detection on the first cloaked sighting or the first worker lost to nothing
   (Observation Tower at the line, Flare when it exists); workers Fall Back; a detachment of the nearest army units
   worth 1.5x the raid responds while the rest holds. Gate: `f_veil_harass` kills under 8 workers a game (21.5).
5. **Scout more than once.** A scout at 2:00, 4:30 and every 3 minutes after (Flare, Wisp, Gyro, a Wolf), and
   adapt the mix on what is seen, not on what has already hit it.
6. **Build the whole tree.** Spiders (in the counter pool; Sabotage targets), Dirigible drops as a plan, Gyros
   added to a mech army when flyers are seen, Glimmerwings and Dreadnoughts as late answers of 3.7; bosses when
   affordable instead of at 10:00 and 60 supply.
7. **Stop the sinks.** At most two Aerostats and no automatic mites; Dusk Owls not re-hatched as detectors after
   two losses; no default tower at 2:54 (build on a sighting).
8. **Openings.** A greedy opening (camp first) and rushes that scout for it, for both factions; stances: Hull-Down
   when defending or holding, stand up to advance; Flak Brace when flyers are within 10 tiles and no ground
   enemy is within 6.
9. **Use burning ground and avoid it.** Step out of hostile fire (also the Dragon's Inferno, Mortar zones).

Only after gates 1-4 hold do the unit verdicts of the two round-2 reports get re-run.

## 6. Test plan and success criteria

**A. Whole games** (`dev/r2_match.js`, the 84-game Concord v Court suite, the mirrors, and the scripted plans).

| measure | today | target |
|---|---|---|
| Concord v Court | 38% / 63% | 45-55% each |
| every AI strategy | air 19%, mixed 34%, beast 84% | each 35-65% |
| scripted greedy opening v default; v a scripted rush | no such opening | greedy beats default ≥ 60%; the rush beats greedy ≥ 65%; default beats the rush ≥ 60% |
| first real fight; games decided before 10:00 | 6:40; 0% | ≤ 4:30; 5-15% |
| army units lost before 5:00, per side | about 1 worker | ≥ 300 value |
| Relic captures a game; share of income; fights within 10 tiles of a Relic | 0.7; 7%; not measured | ≥ 3; 10-15%; ≥ 30% of fights |
| 1.5x behind in army at 10:00 and won; base lead at 10:00 won | 11%; 83% | 20-30%; 65-75% |
| undecided at 20:00; games with a decisive battle | 39%; 28% | ≤ 25%; ≥ 45% |
| tech buildings seen within 90 s of finishing | Foundry 45% at +143 s, Eyrie 41%, Bower +6 min | ≥ 70% of tier-2 and tier-3 buildings |
| effective number of kinds in an army at 14:00 | mech 3.1, fey 3.6 | ≥ 4.5 for every plan; tier-1 ranged ≤ 45% of army value after 10:00 |
| switches at 12:00+ into the answer of 3.7 when the question is on the field (scripted) | not measured | the switch wins ≥ 50%; not switching ≤ 30%. A switch at 7:00 stays ≤ 35% |
| workers killed by raids a game, and the raider's plan's win rate | Veilblade 21.5 (63%), Gyro 12 (0%), Spider 6 (11%), Wolf 4.8 (17%) | every raider 6-14 workers or buildings jammed ≥ 90 s; each raid plan 40-60% |
| each combat unit: made in ≥ 30% of games of the plans listing it; dealt per made | Flamer 0.42, Ironclad 0.54, Stormcaller 0.49, Thornweaver 0.26, Behemoth 0.54 | ≥ 0.7, or its sustain / utility number below |

**B. Sustain and utility metrics** (new columns in `r2_match.js`; the owner's blind spots).

| metric | how | target |
|---|---|---|
| health healed, as value, per healer's cost | health gained from Surgeons, Healing Bloom, Regrowth, repair, Aid Station | Surgeon ≥ 1.5 per game in bio plans; Engineers' repair ≥ 0.5 |
| value saved | units healed from under 35% health that were alive 60 s later | reported per healer kind |
| damage soaked per cost | damage taken by a kind as value, over its cost (Thornspear, Boar, Ironclad, Behemoth) | line holders ≥ 1.5 |
| enemy fire denied | seconds x damage rate of enemy units rooted, walled off, slowed or forced out of a zone (fire, storm) | Thornweaver, Oracle and Flamer each ≥ 0.7 of their cost a game |
| time bought | seconds an attack on a base is delayed by towers, walls, Hull-Down lines | reported |
| army value preserved across a game | value alive at the end of each fight over value alive at its start, by plan | plans with healers ≥ 10 points above the same plan without |
| `dev/r2_sustain.js` | section 4.3's table | Surgeons ≥ +30 at a 20 s pause and ≤ +5 at none; Regrowth ≥ +15; repair ≥ +10 |

**C. Lab** (`dev/lab.js`), at research 0 **and** 2.

| check | today | target |
|---|---|---|
| composition matrix: any army's average | Riflemen +42; Brood 12-0 under the new rules | every army within ±25; none beats or loses to more than 9 of 13 |
| the counter web (`dev/duel.js roles`) keeps its sign from research 0 to 2 | 98 / 105 hold; four flip | all hold, none moves more than 30 |
| Riflemen v Walker, Ironclad, Flamer, Behemoth, storm | | ≤ -30 at both levels |
| `sub`: a quarter of a rifle army swapped for Flamers v the Brood; for Surgeons in `r2_sustain` | -25 to -31 for most swaps | each Concord unit is ≥ +15 in its named situation and ≤ +10 against a neutral army |
| `air`: Engine + Gyros v Swarms / Glimmerwings; v Rocs with and without the Walkers' answer | 3.5 | ≥ +20; Rocs ≤ -40 without, ≥ +20 with |
| `micro`: dodging a storm; kiting Rocketeers v machines; pulling back to mend | +91; +38..+62; -7..0 | +30..+60; ≥ +30; ≥ +15 over two fights |
| `terrain`: Hull-Down defending a choke; attacking with it | -28 → -44 [proto] | defender ≥ 15 better; attacker no better |
| `tempo`: a timing attack v a defender with half / all of its value; v a camp opening with and without a tower | 0% / 100% held | unchanged; the camp without a tower falls, with one holds ≥ 50% |
| `raid`: Spider Sabotage v a tower alone / a tower and two units | — | jams one building / jams none and dies |

**D. Regression**: `soak`, `bench`, `aiwatch suite` and `scen`, data identity, the tutorial, `dev/coop.js`.

## 7. Risks and open questions for the owner

1. **Mech and Rocs.** Gyros answer Swarms and Glimmerwings but lose to Rocs. Accept that the Engine must add
   Walkers or Riflemen against Rocs (A), or give the Walker the planted Flak Brace (B)? *I recommend B.*
2. **Mining Camp / Sapling Grove.** A cheap, fragile early second base, and a Gatling Tower that costs 25 aether.
   Wanted, or do you prefer an economic research at the hall as the "greed"? *I recommend the camp: it is on the
   map, so it can be scouted and attacked.*
3. **Relic Engines held by troops, paying 240 a minute and mending the holder's units.** Is a forward healing
   point welcome, or should the Relic stay income only? *I recommend the Aid Station: it is what makes holding the
   middle worth an army.*
4. **Gathering Storm.** The ramp alone does not make storms less decisive. May storms stop stacking, with the
   total at 44 (below a Rifleman's 55 health)? *I recommend yes.*
5. **The beast flood.** I would leave the Hollow bank at 6 until the Concord AI's income is fixed and the cocoons
   are visible, then re-measure. Agreed, or cut the bank now? *I recommend waiting.*
6. **Oracle and Thornweaver.** Neither support earned its cost in my benches (Healing Bloom against focused fire;
   a Snare of 2 armour). May both wait for the casting AI of stage 1 before any number changes, with the Oracle
   as "ground and sight" and the Thornweaver as "the pin"; and if the Snare still does not pay, may its area
   linger and slow instead of stripping 3? *I recommend yes to both.*

Risks: Regrowth plus Mossback may make a retreating Court impossible to finish (lever: 5 s → 8 s without damage);
Sabotage on production buildings may be too strong before 5:00 (lever: pumps, roots and supply only); Alarm may
let Marksmen herd armies (lever: one alarm per unit per 10 s); the camp may make three-base play standard by 5:00
on large maps (lever: one camp at a time); everything in 4.8 is AI-played and 36 games.

## 8. Implementation order

Each stage leaves the game playable; its gate must hold before the next.

| stage | content | gate |
|---|---|---|
| 0 | Instrumentation: sustain and utility columns (6B) in `r2_match.js`; `r2_sustain.js` in the check list; re-run today's baseline | numbers for every row of 6A and 6B on today's game |
| 1 | **AI fixes** of section 5, items 1-7, on today's units | income gate (5.1); Veilblade raids under 8 workers; every spell cast; Concord v Court re-measured. Then re-read both round-2 reports' unit verdicts |
| 2 | Rules of 3.1: targeting, Alarm, research pacing, one Court armour line, either-or prerequisites | 6C counter-web rows; matrix: Riflemen within ±25 |
| 3 | Sustain: Surgeon out-of-combat rate, Regrowth, Fall Back; AI regroup tuned | 6B sustain rows; 1.5x-behind comeback rate rises |
| 4 | Concord tools: burning ground, Hull-Down, Rocketeer, Spider Clamp and Sabotage, Gyro fire on the move; (Flak Brace after question 1) | 6C `sub`, `air`, `terrain`, `raid`; Brood no better than 9 of 13 in the matrix; mech ≥ 40% in games |
| 5 | Court tools: Gathering Storm, Stormcaller and Oracle at the Moonwell, Thornweaver and Briar Snare, Hamstring, Spitter, Mossback, Quill Crown | 6C `micro`; casters' utility rows of 6B; mixed plan ≥ 40% |
| 6 | Map and scouting: Relics held by troops, Aid Station, Spire telegraph, Flare, Wisp, announcements, cocoons | Relic and scouting rows of 6A |
| 7 | Early game: camps, tower cost, greedy and rush openings for the AI | greed / rush / default triangle of 6A; first fight ≤ 4:30 |
| 8 | Late game: shared Shrine and Aerodrome prerequisites, AI answers of 3.7 | switch rows of 6A |
| 9 | Full pass against section 6, tuning, then the texts: descriptions, AGENTS.md roles, `manual.js`, `ROLES` in `duel.js`, tutorial, co-op | all of section 6; 6D |
