# Brass & Aether: guide for AI agents

A browser RTS (steampunk Brass Concord vs. fey Verdant Court), about 21,000 lines of plain JavaScript. There is
no build step, no package.json and no dependencies except PeerJS from a CDN for online play. The repository root
*is* the website: `index.html` loads the scripts directly. Read this first, then open only the part of a file you
need. Most files are long (`render.js` about 5,000 lines, `sim_bundle.js` about 9,500), so read them by line range
or `grep` for a method name.

## How it fits together

```
menu_next/a/ (the vale: the main menu, a 3D place; it starts no game)
                 │  Play / Begin: index.html#launch=<JSON descriptor>   (Return to the Vale: menu_next/a/#at=<stop>)
                 ▼
index.html ── config.js, data.js, local.js, p2p.js, audio.js, music.js, render.js, launch.js, game.js, tutorial.js   (the page / client)
                 │  JSON messages, as if over a WebSocket (LocalSocket in local.js)
                 ▼
worker.js ── data.json + sim_bundle.js                                                          (the server, in a Web Worker)
```

* **The front door.** The site's root opens the new menu (`menu_next/a/`, its README says how it is built): a script
  at the top of `index.html`'s head sends a plain visit there (`BA_FRONT.door`: `away`). The menu starts no
  simulation. Its Play and Begin buttons build a launch descriptor (mode `skirmish` | `coop` | `tutorial` | `host` |
  `join` | `replay`, side, map, computer players, mission, difficulty, lesson, room name, game code, the stop it came
  from) and open `index.html#launch=<JSON>`; `launch.js` checks every field again (it is user input), plays the
  lobby's messages for the player under a glass loading screen, shows refusals with the way back, and keeps the
  screen up until the battlefield is ready (alone in a game, until the models of the opening view are up:
  `openingWait` in `game.js`). Online rooms are drawn by `launch.js` on the game page too, and an invite link
  (`#join=CODE`) opens there. Leaving a game goes back to the menu at the stop it came from. `?lobby=old` keeps the
  old lobby (`menu.js`, the title screen in `index.html`), which the dev tools that click its buttons ask for.

* **The simulation is authoritative.** Every game rule lives in `sim_bundle.js` and runs in the worker at 30
  ticks per second. The page sends commands and draws the snapshots it gets back. It never decides game outcomes,
  so a gameplay change almost always belongs in `sim_bundle.js` and/or the data files, not in `game.js`.
* **Messages, page → sim:** `{c: "move" | "amove" | "attack" | "hold" | "stop" | "train" | "build" | "research" | ..., ids, x, y, tid, kind, q}`,
  handled in `Game.handle_cmd` (`sim_bundle.js`, section `game_b.js`). Lobby messages go through `LocalServer` (section `server.js`).
* **Messages, sim → page:** `{t: "s"}` snapshots (`Game.snapshot`: entities with packed flags `fl`, players and
  events `ev`), plus `msg`, `snd`, `start`, `over`, `lobby`, `room`, `chat`, `tut`. They are dispatched in
  `game.js` (`switch (m.t)` near the top, about line 215). Visual and sound effects come from the snapshot's events:
  `["shot", shooterId, weapon, x1, y1, x2, y2]`, `["boom", ...]`, `["die", ...]` and so on, handled in
  `handleEvent` in `game.js`. One field differs per player: `tr`, the enemy's tracks in the snow that player sees
  (below).
* **Online play is lockstep** (`p2p.js`, the server.js section's top comment): every player's machine runs the same
  simulation from the same commands, and only commands cross the network. The host's worker is the relay and the
  clock: it orders each tick's commands into a turn and sends the turns to the guests, whose own workers
  (`LockstepClient`) step their copy and make their page's snapshots. A command is due a few ticks after the click
  (the input delay, everyone's, the host's too), measured from the guests' heartbeats (`ls_beat`, `adapt_delay`);
  guests send commands on both data channels until acknowledged. Because of the delay, everything the page can show
  by itself happens at the click ("Instant feedback" in `game.js`: markers, voices, queued items, rally flags, placed
  sites, button presses): keep new commands that way. Hashes are compared every second; on a desync, or when a guest
  who lost the connection rejoins (same code and name), the guest gets the host's whole game, serialized by the
  host's archivist (a second copy of the game in a nested worker, `worker.js`) so the host never stops for it. This
  only works because the simulation is deterministic: read "Determinism" before changing `sim_bundle.js`.

## File map

| File | What it is |
|---|---|
| `sim_bundle.js` | The whole simulation, AI, tutorial opponent and lobby server. See the section list below. |
| `data.json` | All game data: units, buildings, upgrades, factions, resources. The sim reads it in the worker. |
| `data.js` | **The same data** as `window.GAME_DATA = {...}` for the page. **Keep the two identical** (see Gotchas). |
| `snapents.js` | Snapshots onto the page's entity map `G.ents` (whole or delta), and where each entity is drawn between snapshots (`place`). Shared by the 2D and 3D views; `dev/snapdelta.js` runs it in Node. |
| `game.js` | Client: lobby, game setup, snapshot handling, effects, camera and input, command card (the buttons), selection panel, rendering loop. Sections are marked with `// ====` banners. |
| `render.js` | `R`: procedural canvas art for terrain, units, buildings, icons. `R.unit(...)`, `R.building(...)`, `R.icon(...)`. One drawing function per unit or building kind. |
| `audio.js` | `SFX`: synthesized Web Audio sounds, no sound files, and the mix (effects / interface / music buses, limiter, reverb). See "New or changed sound". |
| `music.js` | `MUSIC`: the score, written as data (theme, chords, sections, orchestration) and synthesized live. Title, calm and battle arrangements, victory and defeat cues. See "Music". |
| `tracks.js` | `TRACKS`: tracks in the snow on the page: ours from our units' positions, the enemy's from the snapshot's `tr`, drawn into small chunk canvases under everything (both views). |
| `kindpics.js` | `KPIC`: in the 3D view, R.icon's pictures of units and buildings come from `hud/kinds_*.webp`, rendered from the 3D models by `dev/portraits.js` and tinted to the owner's colour on the page. |
| `hudframes.js` | `HUDFRAMES`: paints the in-game panels' frames (brass and steel for the Concord, bark and cord for the Court) on canvases behind the HUD, once per size; loaded before `game.js`. Nothing it draws may overlap the minimap picture, the command card or the selection panel's content. |
| `snapents.js` | The page's entity store: applies whole snapshots and deltas (`{d: 1, e, rm, n}`, only the changed rows; same-machine pages only) to `G.ents` and places entities between snapshots. Check with `node dev/snapdelta.js`. |
| `tutorial.js` | Page side of the tutorial lessons (`TUT`). Its scripted opponent is the `tutorial.js` section of `sim_bundle.js`. The furthest lesson reached is kept in localStorage `ba_tut` for the menu, which can begin a tutorial at a later lesson (`{t: "tutorial", lesson}`: the sim sets the student's base up as the earlier lessons would have left it). |
| `launch.js` | `LAUNCH`: the game page's front door for the new menu: reads the launch descriptor (`#launch=`), runs the lobby for the player, the loading screen, refusals, and the online room screen in the menu's style. game.js calls into it (`LAUNCH.begin`, `msg`, `say`, `lost`, `afterGame`). |
| `menu_next/a/` | The main menu ("the vale"): a 3D valley whose places are the menu's pages (Skirmish, Online, Co-op, Tutorial, Codex, Settings). Its own README. Settings the game also has are kept in the game's own localStorage keys. |
| `local.js` | `LocalSocket`: starts `worker.js` (or runs the sim on the page if workers are unavailable). A guest in an online game starts one too, for its own copy of the game. |
| `worker.js` | Hosts `LocalServer` instances from `sim_bundle.js` for the page and for remote players (the lockstep relay for them; `{remote: true}`). |
| `p2p.js`, `config.js` | Online play (PeerJS / WebRTC) and its STUN/TURN servers. `p2p.js` routes the lockstep messages (turns on both data channels, big ones deflated in pieces) and has a test switch, `?netsim=RTT,JITTER,LOSS`. |
| `style.css` | Lobby, HUD and panel styles. |
| `dev/` | Headless test tools (`bench.js`, `soak.js`), not loaded by the game. |

### `sim_bundle.js` sections

The file says "Generated by tools/build_web.py from public/sim/*.js. Do not edit." **That generator and those
source files are not in this repository** (nor the original Python `game.py`/`ai.py`/`server.py` it was ported
from), **so edit `sim_bundle.js` directly.** Keep the `// ---- name.js` section headers, and add new subsystems as
a new section. Game methods are spread over several sections with `Object.assign(Game.prototype, {...})`, so a
method may be defined far from `class Game`. Find one with `grep -n "  method_name(" sim_bundle.js`.

| Section | Contents |
|---|---|
| `helpers.js` | Python-style helpers: `fdiv` (//), `pmod` (%), `sq`, `sum`, `minBy`, `first`, `count`, `cmp`, `teq`, seeded `Rand` (each game's stream is `game.rng`; the global `random` is the lobby's), `DM` (deterministic maths: see Determinism) |
| `game_a.js` | Constants (`T` = 32 px per tile, `TICK` = 30, `DT` = 1/30 s, `P20(n)`: a 20-tick-era interval in ticks), map generation, `Ent`, `Player`, `Game` constructor, stats (`stat_speed`, `stat_dmg`, `stat_range`, `stat_armor`, `_effects`), spatial hash (`build_hash`, `query`), pathfinding (`astar`, `compute_path`, `line_clear`), `move_to`, `try_move`, `set_order`, `finish`, `give` |
| hand-designed maps | `MAPS`, `MAP_ALIAS`, `DEFAULT_MAP`, the fixed map layouts |
| `game_b.js` | `handle_cmd` (every player command), `spread_goals` (group move formations), `can_place` |
| `game_c.js` | `step` (the per-tick loop), `update_supply`, `update_building` (production queues), vision and fog, `update_unit` (the order state machine), targeting, abilities (`cast`, `stomp`, `snipe`), transports |
| `game_d.js` | `fire`, projectiles, splash, `damage`, armor, gathering, building and repair, `separate` (hard body collision), `cleanup`, `check_end` (with `expose_check`: a player with no finished town hall for 60 s is shown to every enemy, all but what is cloaked, until it has one again; snapshot `p[i].ex`, drawn by `entVisible` in `game.js`), `snapshot` |
| `game_e.js` | Boss units (Court Dragon, Concord Landship) and their buildings |
| `tracks.js` | Tracks in the snow: a coarse per-tile record of who walked where, and `track_cells(pidx)`, the enemy cells a player sees now (snapshot field `tr`) |
| `storms.js` | The Stormcaller's Call Lightning: `call_storm` (from `cast`), `update_storms` (pulses; a unit is struck by one storm a pulse, `e.storm_nx`), `storm_over` (for the AI) |
| `fields.js` | The Oracle's Thornwall, a force field and not an entity: `raise_field` (from `cast`), `update_fields` (time, trampling by `massive` / `rail` units, pushing out), `field_push`, pathing (`field_soft` extra tile cost, `field_line_clear`), `fields_snap` (`snapshot.fd`, sent on change). Hooks: `step` (after `separate()`), `compute_path`, `move_to`'s straight-line check, `snapshot` |
| `orca.js` | Local avoidance for ground units (ORCA, after RVO2), who gives way to whom, arrival-by-contact for group moves, following, routing round walls of units |
| `ai.js` | `AI` (Concord) and `CourtAI`: computer players that play through `handle_cmd` like humans |
| `tutorial.js` | The tutorial's scripted enemy |
| `coop.js` | Co-op missions: the mission map (`CX`), `COOP_MISSIONS` / `COOP_LEVELS`, the `CoopDirector` (trains, waves, bonus target, objective, win and loss) and the allied computer players (`CoopAI`, `CoopCourtAI`) |
| `coop_siege.js` | The second mission, the Siege of Bellwether: its map (`CS`), `SIEGE_LEVELS` / `SIEGE_FX` / `SIEGE_LINES`, and `SiegeDirector extends CoopDirector` (the Colossus, the errands, the Keep, the Castellan's lines) |
| `det.js` | `Game.hash()` (the state hash every machine must agree on; lockstep play compares `RollHash`, the same state hashed a thirtieth per tick by `hash_slice` and checked once a second), `hash_parts()` and `dump_state()` for finding where two machines differ, `HASH_SKIP` (caches and presentation left out) |
| `server.js` | `LocalServer`: lobby and rooms, `game_spec` (a game's settings, chance settled) and `make_game` (the Game and its AIs from them), runs the tick loop, sends snapshots |

### Movement in one paragraph

Each tick, `step()` calls `orca_begin()` (snapshots every ground unit's position and velocity, and the velocity each
walker *meant* to walk at), then each unit's `update_unit` → `move_to` turns its path into a preferred velocity, and
`orca_velocity` picks the nearest safe velocity. `orca_yield()` lets idle units, heavy ones included, step aside for
friends (planning against where the walker means to go, `ORCA_TAU_YIELD` ahead), and `separate()` resolves remaining
body overlap. Rules: Hold Position, working units and the unpushable Landship never move aside; enemies never give
way to each other (in `separate()` whoever moved into the other last, on its own legs or shoved there by its own
side, is put back: `mv_tick`); walkers don't slow for idle friends (who step aside), except that they share the
avoidance with a friend far heavier than themselves; a followed unit is never pushed by its followers; a big unit in
a fight doesn't make way for small friends who are fighting too. Two friends on different orders jammed nose to nose:
the lighter backs off for a moment (`head_on`, `gw_t`). Group moves stop by contact with already-arrived units of the
same order (`order.g`). Aircraft and gathering workers skip avoidance. Paths treat units that never step aside (Hold
Position, working, rooted, the Landship) as costly tiles widened by the walker's own radius (`unit_wall_tiles`,
`WALL_COST`), so walls of holders are walked round from the start; enemies join in once a unit has run into them
(`avoid_t`). An idle unit pushed off its spot (more than `home_slack`) walks back to it once the traffic has passed
(`idle_home` → `home_step`, giving way to everyone, waiting rather than walking off; it gives up if it stops getting
closer). Melee units reach a few pixels past their range (`attack`), since they never shove an enemy to get in. Tune
with the constants at the top of the `orca.js` section, then check with `dev/bench.js`: `holdwall`, `holdgap` and
`pushreturn`, the pass-through scenarios (`node dev/bench.js . pass`: groups through idle clumps of every weight on
open ground, gaps, real ramps and bridges, with how far the clump was shoved, whether it went back, ping-pong) and the
melee ones (`node dev/bench.js . melee`: how far defenders were moved by enemy bodies, must be 0).

### Co-op missions in one paragraph

A map flagged `coop` in `MAPS` (registered from the `coop.js` section, hidden from the versus list) makes the `Game`
constructor append a hostile third seat with no base and create `game.coop`, a `CoopDirector`. The director is
called from `Game.step`, `check_end`, `snapshot`, `start_msg` and `can_place` (one line each, all marked `coop.js`).
It moves the trains itself along the rail lines (units of the kinds `engine`, `wagon`, `gunwagon`, on Hold Position,
placed by distance each tick), runs the Syndicate from two fortresses at the map's edges (raids, patrols along the lines, builder
parties that put up and rebuild tower posts; only each fortress's own garrison reacts to attacks), guards the far
bases with small outposts, orders everything as ordinary units of the hostile player through `handle_cmd`, and
decides the end by the objective. The page gets `start.coop`, `snapshot.co` (only when it
changes), events `["coop", "say" | "ping", ...]` and `over.coop`; its side is the "Co-op missions" section at the
end of `game.js` (lobby mode control, objective panel, pings, pointer, result) plus `R.rails` and the train art in
`render.js`. A room is put in co-op mode with `{t: "mode", mode: "coop"}` and `{t: "difficulty", level}` (host only,
`coop_lobby` in the `server.js` section; `{t: "mission", id}` picks among the missions). The mission's own kinds are appended to the data files by
`python3 dev/coop_data.py` (edit them there). Tune with `COOP_LEVELS` (which also scales fortresses, patrols and
builder parties), `coop_run` and `coop_wave`, then `node dev/coop.js`.

Each mission is an entry in `COOP_MISSIONS` keyed by its map; `director` (a `CoopDirector` subclass) and `levels`
replace the defaults. The Siege of Bellwether (`CS`, `SiegeDirector`): the Combine builds a Colossus (a boss unit)
for `assault` seconds and meanwhile runs `objectives` (hold a structure for a time, convoys of haulers along the
supply roads, forward camps); each one carried out adds to the final attack through `plan()` (`SIEGE_FX`), then the
Colossus walks the Causeway and shells Bellwether Keep (a fourth seat, the garrison). The page's side is the
"Siege of Bellwether" part of the co-op section in `game.js` (`siege*`: panel, voice, targets, result), `R.roads`,
`R.portrait` and the siege kinds' art in `render.js` (see `dev/siege_art.html`); `start.coop.kind` is `"siege"`, the
Castellan speaks through `["coop", "voice", text, mood]` events. Tune with `SIEGE_LEVELS` and `SIEGE_FX`, then
`node dev/coop.js --mission CS` with `--force all|half|none|110000` (errands spoiled or carried out without a fight;
a mask gives 1 for each errand spoiled, in order; a camp carried out sends its full band with the Colossus).

## Units and data

* Distances in data are **tiles**, in the sim **pixels** (`T` = 32 px per tile). `speed` is tiles/s (`stat_speed`
  returns px/s), `radius` and `range` are tiles, `cd` is seconds between shots, `time` is build seconds.
* Damage: `dmg` per shot, `bonus` per tag of whatever is hit (each splash victim by its own tags, scaled by damage
  research like `dmg`), `splash` radius in tiles (full damage within half of it and half beyond, or, with `splashFall`,
  falling as (1 - d / radius) ^ splashFall from the middle: the Ironclad's small, steep blast). Armour: damage taken = 1 / (1 + 0.1 × armour) (`armor_mult`), so
  every point is +10% effective health; `ap: "light"` halves the armour that counts, `"full"` ignores it, and
  `antiBuilding` ignores the armour of buildings. Upgrades are mostly `dmgPct` / percentage effects (`_effects`).
* `weapon` names the projectile or visual type and the default sound (`rifle`, `flame`, `autocannon`, `cannon`,
  `thorn`, ...). Visuals by weapon are in `handleEvent` (`game.js`) and the shot drawing in its rendering section.
* Attack cycle: `pre` (wind-up before the blow or shot leaves; the unit stands, a move order calls it off) and `post`
  (recovery after it; a new order waits) in seconds, both inside `cd` (`strike` / `atk_step`; the page gets `["wind", id, tid, ticks]`).
  `settle` (the Behemoth): a striker that arrives walking first stands that long before the wind-up (and its wind event) begins.
* Court foot soldiers (Briar Archer, Thornspear) are dearer and tougher than the Concord's: 1.5 supply each (value per
  supply as before, so the computer players' supply-based sizes still mean the same strength), `load` 1 in transports,
  and `mend` 1.5 (Healing Bloom mends them that much faster). At equal cost a Court line has about two thirds of the
  bodies of a Concord one. An Archer's empowered arrow (Patient Hunter, `empower`) flies `empower.range` tiles past
  her normal reach (`stat_range` while it is nocked).
* `massive: true` (Landship, Mossback Behemoth, Elder Dragon; the Syndicate's rail kinds count too) tramples a
  Thornwall it walks into (`fields.js`).
* `turn` (rad/s) gives a body a turn rate; everything else turns at once. Ground: Ironclad 1.1 (`turret`, `reverse`),
  Landship 0.55 (`reverse`), Mossback Behemoth 2.4; the Siege of Bellwether's Colossus 0.4 (its Great Bombard is a
  `turret`) and Hauler 1.2, turned round the roads' bends by the `SiegeDirector`. Air: Dreadnought 2.0, Elder Dragon
  2.6. A ground one stands and turns when more than 0.45 rad off its way (`steer`), and one without `turret` strikes
  only when facing its mark within 0.15 rad (a melee one with a wind-up: 0.6, the wind-up turning it the rest;
  `attack`), keeps the mark it is turning to (`turning_to`) and strikes nothing behind it at the release. The 3D view draws these at the simulation's facing (`HEAVY_TURN_TAU` in
  `view3d/actors.js`) and eases only the instant turners' bodies.
* A unit's id (`"walker"`, `"sentinel"`, ...) can differ from its display `name` ("Steam Walker", "Thornspear").
  `grep '"name"'` in `data.json` to map one to the other.

## Unit roles and counters

What each unit is for, at equal cost (checked by `node dev/duel.js . roles`; keep its `ROLES` table in step).
Small arms (rifles, arrows, gatlings, bites) are held off by armour; `ap` and tag bonuses are the anti-armour tools.

| Unit (id) | Role | Beats | Loses to |
|---|---|---|---|
| Rifleman | core ranged, anti-air | rocketeer, marksman, all aircraft but the Dragon, wolf, casters | flamer, ironclad, walker, behemoth, splash (even with the boar) |
| Flame Trooper (flamer) | anti-infantry splash | rifleman, archer, thornspear, wolf (just) | spider, walker, ironclad, boar, spitter, lightning, air |
| Rocketeer | anti-armour, anti-building | walker, ironclad, behemoth, landship, towers | any cheap infantry, wolf, spider, boar |
| Field Surgeon | heals infantry (8 a second) | | |
| Marksman (sniper) | range 11 caster killer (Snipe) | stormcaller, oracle, thornweaver, veilblade, glimmerwing | anything that reaches it |
| Clockwork Spider | fast raider, anti-infantry melee | flamer, rocketeer, marksman, mortar, casters, workers | walker, thornspear, boar, ironclad |
| Steam Walker | armoured skirmisher, mobile anti-air | rifleman, archer, flamer, spider, wolf, all aircraft | rocketeer, ironclad, thornspear, lightning, venom (even with the boar) |
| Ironclad | main battle tank, small blast that falls off fast (`splashFall`), quick-firing | all light ground, walker | rocketeer, behemoth, venom spitter, every aircraft |
| Siege Mortar | siege, range 11; shells lead a moving target a little, with scatter (`MORTAR_LEAD`, ...) | towers and buildings (untouched), standing clumps | everything that gets close (equal-cost Riflemen, Archers, Wolves keep about half), air |
| Gyrocopter | air raider; Sky Rockets against aircraft | ground-only units, swarm, glimmerwing, workers | rifleman, walker, archer, spitter, roc, towers |
| Dreadnought | capital airship, bow cannon hits one target (no splash; Flak Turret for AA) | all ground-only units | roc, gyro, walker and spitter masses |
| Aerostat (balloon), Observation Tower | detectors | | |
| Landship | boss: siege and tank | every ground army, the Dragon | rocketeer, stinger swarm, narrowly Bog Spitters with Venom; slow enough to walk away from |
| Briar Archer | core ranged, fast, anti-air; dear and tough; empowered shot from 2 tiles further | rocketeer, aircraft but the Dragon, wolf | flamer, ironclad, walker, thornspear, boar, behemoth |
| Thornspear (sentinel) | line holder, bonus vs machines and beasts; dear and tough | spider, walker, wolf, boar, spitter, rocketeer | flamer, ironclad, lightning, behemoth, air |
| Lumen Oracle | support: Thornwall force field, heal, mark | | marksman, raiders |
| Stormcaller | area damage in pulses (storms never stack, light piercing) | clumps behind a front line (as support: 10 Archers + 2 Stormcallers about match 20 Archers) | wolf, spider, marksman, air, and any army on its own |
| Thornweaver | crowd control (roots, blight) | supports; roots pin aircraft with Deep Roots | everything alone |
| Veilblade | cloaked assassin | workers, casters, anything without a detector | everything once detected |
| Dire Wolf | fast swarm raider | rocketeer, marksman, mortar, stormcaller, spider | flamer, rifleman, archer, thornspear, walker, boar |
| Thornback Boar | armoured charger | flamer, spider, rocketeer, wolf (even with rifleman and walker) | thornspear, massed archers, ironclad, spitter, behemoth, air |
| Bog Spitter | ranged anti-air and anti-armour | all aircraft, flamer, boar; walker, ironclad, behemoth with Venom (and narrowly the Landship) | rifleman, archer, thornspear, lightning |
| Stinger Swarm | air melee, pierces all armour, ground only | ironclad, mortar, behemoth, landship | anything that shoots up |
| Roc | air superiority, diving raider | gyro, dreadnought, glimmerwing, swarm | rifleman, archer, walker, spitter |
| Glimmerwing | air siege, range 9 | buildings, towers, ground-only units | all anti-air |
| Mossback Behemoth | capital beast: splash, siege, tank; slow heavy blows (settle, 1 s wind-up) | all light ground, walker, ironclad (its +36 against machines), boar, towers | rocketeer, stinger swarm, every aircraft; the Landship only narrowly now (dev/duel.js matrix: 3 Behemoths beat one Landship, but on 19% more value) |
| Dusk Owl, Quillspire | detectors (owl: transport) | | |
| Elder Dragon | boss: flying splash | everything at equal cost but the Landship | narrowly: walker, spitter, upgraded rifleman or rocketeer masses |

Static defence beats its own cost in basic troops (about three quarters of it survive) and loses to twice its cost;
Mortars and Marksmen out-range it, Glimmerwings and Behemoths break it. Gatling Tower: air and light ground; Cannon
Tower: machines and heavy beasts; Stormbough (id `thornspitter`, an old storm-struck tree that strikes with lightning arcs): ground; Quillspire: air and detection. Known soft spots (100 of 102
`roles` rows hold): Flame Troopers lose to small packs of unresearched Wolves (they hold at the largest test size and with
research), Briar Archers beat Bog Spitters clearly only with research (+28; +9 without, so the row is not in `ROLES`),
and a lone caster army proves little in an attack-move test (Marksmen beat Thornweavers only without
research; the
Stormcaller has no rows: the owner decided its storms are support for a mixed army, not an army of their own). Research is flat on purpose (three weapon tiers; armour research counts double on units with 3 or more
armour), so fully researched Riflemen no longer outgrow Walkers and plate.

## Recipes

* **Change a unit's stats:** edit it in `data.json` **and** `data.js` the same way, then check they still match
  (see Gotchas). Description text (`desc`, `traits`) lives there too.
* **New or changed sound:** add a function to `defs` in `audio.js` (helpers: `noise`, `tone`, `bell`, `metal`, `wood`,
  `pluck`, `voice`, `horn`, `flute`, `whistle`, `clank`, `hiss`, ...; `noise(t, dur, filterType, f0, f1, gain, q, attack)`).
  A unit's own attack sound is `atk_<unitId>` and is used automatically for its main weapon. Otherwise the weapon's
  name is played. A unit's voice is one function in `voices` with three moods (selected, move order, attack order),
  which become `sel_<unitId>`, `mov_<unitId>` and `chg_<unitId>`. Building sounds are `b_<buildingId>`, deaths
  `die_<family or unitId>` (`SFX.death` picks). Battlefield sounds go through `sfxAt(name, x, y)` in `game.js`
  (`SFX.at`: pan, distance, and they heat up the music); interface sounds through `SFX.play`. Add a `MIN_GAP` entry
  for anything that fires fast and a `POLY` entry for anything long. Then run `node dev/audio.js levels` and paste
  the `LEVEL` table it prints into `audio.js`: loudness is set by that measured table, not by the numbers in the recipe.
* **Music:** everything musical in `music.js` is data at the top: `TH` (the theme's phrases), `PROG` (chord
  progressions), `PAT` / `CELL` (plucked patterns and string ostinato cells), `LAYER` (the instrument groups and
  their loudness) and `FORMS` (the sections of the title and in-game arrangements with their orchestration). The
  in-game arrangement cross-fades each layer between its calm and battle level by `MUSIC.intensity`, which
  `MUSIC.excite()` raises (called from `SFX.at` for combat sounds and from `underAttack` in `game.js`). Listen and
  measure with `dev/audio.html`.
* **Unit or building look:** its drawing function in `render.js` (search for the kind id). Animations read
  timestamps the client sets from events (for example `fireT` on a shot).
* **New command:** a button in the command card (`game.js`, section "Command card", `slots[...]`, sent with
  `cmd({c: ...})`), plus a branch in `handle_cmd` (`sim_bundle.js`). Validate everything server-side, because guests
  in online games send the same messages.
* **New order behaviour:** `update_unit` in the `game_c.js` section dispatches on `u.order.t`.
* **AI behaviour:** the `ai.js` section. The AI only acts through `this.cmd({...})`, the same commands as a player.
  `think()` first asks `concede_think` (a computer player surrenders a lost game: after 12:00, an army under a sixth
  of the enemy's and its economy broken, for 45 s; never in co-op, on a person's seat or with an ally alive), then runs economy, build order, production (with `caster_need`: a minimum of the plan's `casters`; the Court keeps at most `COURT_CASTER_CAP` of each caster, `CourtAI.caster_cap`), then
  `detection` and `flare_think` (the Concord's Signal Flare: over shown cloak at home, and every 3 minutes at the enemy's
  tech), `worker_safety` (workers run from raids, and fight Veilblades a detector shows), `army_control` (which calls
  `regroup_think`: an attacking army stops to mend after a costly fight), `harass_think`, `drop_think` (Dropship raids
  for plans with `drops`) and `micro`. What each level does is in `LEVELS` and `SKILL`. `LEVELS` `mass` is the smallest
  main attack by game minute (`mass_ok`: also near the cap, with an edge, after timers, against a spent enemy; the army
  waits in a gather area that grows with it, `gather_r`); `probe` (Normal's first under-size wave) and `spare` (Hard: no town halls before 11:30). Units with an entry in
  `ai.role` (scout, raid, flee, wounded, det, drop, shell, or any tag of your own such as `"script"`) are left alone by the
  army orders. A subclass can override
  `attack_target(cx, cy)` (where the army goes: returns `{x, y}`) and `defend_point(thr, able)` (where it defends:
  returns `[x, y]`). `hunt_think` sends a strike group after an exposed enemy's last buildings whatever else the army
  is doing, and hunting parties once every enemy is beaten (`finish_check`). `behind()` puts army and a tower before greed (and holds the
  expansion) while the enemy army it saw outweighs its own, or a scout saw a rush (`rush_seen`: three Barracks or
  Glades on one hall before 6:00). Hit from beyond its reach while not attacking (`outranged`: a seen enemy of range
  7.5 or more with nothing of ours in reach of it, or `Player.shelled`, set in `damage` by unseen units of range 8 or
  more), after `SKILL` `shell_react` seconds the body under fire closes with the guns if it outweighs what was seen
  about them (supply and `est_power`), else, at home and only when the army itself is hit, steps back out of their reach (to ground walked to from home,
  off the mining lines; with no such place it closes after all) and moves the rally there for 25 s (`rp_off`, read by
  `rally_point`; buildings still keep clear of the rally's own place, `_rp_base`); defending, it only closes, or sends
  a strike group of the nearest (those already fighting too) if it outweighs the guns' escort. When nothing of that
  answers, a squad of the nearest ground troops goes after unseen guns (role `det`, 25 s), but only guns within reach
  of its buildings or the rally and only a squad half again what was seen about them. A defence that
  outweighs the attack by a third goes on through it to guns standing back from it (`stat.through`). Workers whose
  halls are all worked out of their main resource go to the nearest patch within 100 tiles with no known enemy
  building by it (`far_res`; an easy player only every 20 s). Otherwise (no body under fire) a squad of the nearest
  troops goes where the shells came from. Against cloaked raiders: the first detector at a base stands where it sees
  the mining line of the main resource (`line_mid`, `line_spot`, `line_uncovered`; squeezed in with `spot_loose` when
  the base is full), workers flee unseen killers to a finished detector, losses to them (`Player.ghost`, after `SKILL`
  `ghost_wait`) keep an easy player's attention for 45 s, and a second raid brings a gun tower to that line. Above easy each game picks an
  opening from `game.rng` (`this.opening`, set in `tac_init`): standard (half the games), greedy (second base on an
  early timer, no blind minimum army before 6:00) or aggressive (a timing push at 10-14 army supply by 4:30, workers
  capped at 13 and no second base until it goes: `open_cap`). A hard player that scouts a second enemy hall before
  4:30 answers with an early push (`greed_seen`). Check a change with `node dev/aiwatch.js suite` and `node dev/aiwatch.js scen` (see below).

## Determinism

Online games run the simulation on every player's machine from the same commands (lockstep), so `sim_bundle.js`
must give **bit-identical** results in every browser from the same settings and commands. Rules for anyone editing it:

* **No engine-dependent maths.** `Math.sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `hypot` (and `tan`, `asin`, `**`, ...)
  may differ in the last bit between V8 and SpiderMonkey. Use `DM.sin`, `DM.cos`, `DM.atan2`, `DM.exp`, `DM.log`,
  `DM.pow`, `DM.hypot` (two arguments) and `sq(x)` for `x ** 2`. `+ - * /`, `Math.sqrt`, `floor`, `ceil`, `round`,
  `trunc`, `abs`, `min`, `max`, `imul` and `fround` are exact everywhere and fine.
* **Randomness only from the game's stream**: `this.rng` in Game methods, `this.g.rng` in the computer players and
  the director (`.random()`, `.uniform`, `.randint`, `.choice`, `.choices`, `.shuffle`). Never `Math.random` or the
  global `random` (the lobby's). Cosmetic draws (a bolt's spot) use the stream too: every machine draws them alike.
* **No clocks or outside state in the game**: no `Date.now` / `performance.now` (measuring only), timers, the DOM,
  the locale (`localeCompare`), or anything about one viewer. The game advances only by `step()`, and everything a
  player does reaches it as a command through `handle_cmd`.
* **Order must follow from the game alone.** Maps, Sets and object keys iterate in insertion order (the same
  everywhere, given the same code), sorts are stable in both engines; a comparator must not return `NaN` or depend
  on anything but the items. Don't key decisions on object identity or on a cache's state.
* **The snapshot must not change the game.** Each machine takes snapshots at its own pace: `snapshot()` and
  `track_cells()` may only touch presentation state (`events`, `bloom_dirty`, the director's `dirty` / `sent`, the
  tracks' per-viewer memory), which `HASH_SKIP` leaves out of the hash.
* **New state is hashed automatically** (every field of Game, Ent, the AIs and the director). If you add a cache or a
  presentation-only field, add it to `HASH_SKIP` / `HASH_SKIP_AI` (det.js section) with a reason.
* A game is built from its settings by `make_game(spec)` (server.js section; the host settles random factions and the
  random seed `rseed` in `game_spec`), so a new lobby setting that changes the game belongs in the spec.

Check with `node dev/det.js`: `lint` (forbidden calls outside a short allow-list), `twice` (every scenario twice in
Node, once taking snapshots every tick and once never, hashes compared every tick) and `ff` (Node against headless
Firefox through `dev/ffx.js`, every 30 ticks), over fixed and generated maps, two to six players, both factions, all
levels, the co-op missions and the tutorial, 10 game minutes each (`--minutes`, `--only name,...`). On a difference
it names the first tick, the entities or parts that differ and the fields with both values.

## Checking your work

1. `node --check <file>.js` for syntax.
2. `data.json` and `data.js` identical:
   `python3 -c "import json;a=json.load(open('data.json'));s=open('data.js').read();print(a==json.loads(s[s.index('{'):s.rindex('}')+1]))"`
3. For any change to `sim_bundle.js`: `node dev/det.js` (see Determinism).
4. `node dev/soak.js . TF 4 10`: a 10-minute, 4-player AI game. It must finish without an exception or `nan > 0`.
   `avg_ms` is the cost per tick (budget 33 ms).
5. `node dev/bench.js`: movement scenarios (crossing groups, blobs, hold lines, enemy lines, following, ...).
   Run it on the previous commit too (`git worktree add /tmp/prev HEAD~1 && node dev/bench.js /tmp/prev`) and
   compare.
6. For a change to healing, repair, sustain or the AI's regrouping: `node dev/r2_sustain.js` (an army meets four waves
   with pauses between them, with and without its healers; compare with the previous commit). `dev/check.sh` runs a
   short version.
7. For a change to the computer players or unit balance: whole games with `dev/r2_match.js` and `dev/r2_report.js`
   (see Dev tools), compared with the same jobs on the previous commit.
8. In a browser: `python3 -m http.server 8000` in the repo root, open `http://localhost:8000/`: the vale opens;
   Play starts a skirmish at once, the places' Begin buttons the rest. Watch the console of both pages (the menu's,
   and the game page it opens). `http://localhost:8000/?lobby=old` is the old lobby (Connect → Create room → Add AI →
   Start). Headless: `node dev/play.js --launch ...` starts its game through a launch descriptor, as the menu does
   (see Dev tools). (Opening `index.html` from disk also works, through `data.js` and the on-page fallback.) The dev
   tools load `sim_bundle.js` with `vm.runInThisContext` after setting `globalThis.GAME_DATA`, and you can do the
   same in your own scratch scripts.

## Dev tools (in `dev/`, need Node 20+; nothing to install)

* `node dev/det.js [lint|twice|serial|ff]`: the determinism checks (see Determinism); `serial` saves each scenario
  mid-game, restores it in a fresh process and checks the copy's whole future against the original's.
* `node dev/lockstep.js [suite|latency]`: online play headless: a host and guests, each a separate copy of the
  simulation, on a simulated network (latency, jitter, loss, reordering) and a virtual clock, with bots clicking in
  the human seats. Hashes on every machine must agree every second; the suite adds a forced desync (detected and
  resynced), a stalled guest (the game waits; dropped after 20 s), a guest leaving and one reconnecting, co-op, six
  seats. `latency` measures the delay from a click to its command applied on the clicker's machine.
  `node dev/lockstep_ff.js --base http://127.0.0.1:PORT/`: the same in two real headless Firefoxes over PeerJS and
  WebRTC (needs the internet), with replays played back afterwards.
* `node dev/replay.js file.json`: plays back a saved replay (or a desync report) headless and checks that the game
  comes out at the recorded hash. "Save Replay" is in the game's menu and on its end screen; "Watch a Replay" in the
  lobby. A replay is the best bug report: attach one. Every online game and every game against computer players
  is also kept by itself when it ends or the player leaves it (the last ten, in the browser's IndexedDB: the
  lobby's "Recent Replays" watches or saves them; `RSTORE` / `NETX.autoSave` in `game.js`). `dev/det_run.js` is the part that runs
  a game (shared by Node and `dev/det_worker.js` in the browser), `dev/det.html` the page it drives in Firefox.
* `node dev/soak.js . TF 4 10 [seed]`: a headless AI game (about 2 s per game minute for two players).
* `node dev/bench.js`: movement scenarios.
* `node dev/aiwatch.js suite|scen|ladder|run ...`: the computer players under watch. `suite` plays AI games on every
  map and ranks what went wrong (stuck units and where, their unit-seconds apart from workers waiting at a busy patch, idle armies, damage from aircraft or cloaked units never
  answered, time to anti-air and detectors, idle workers, supply blocks, float, bad building spots, stalemates);
  `scen` scripts an opponent (air raid, cloaked raid, mines, a massed unit, a turtle, a drop, a boss, guns that outrange the army at its rally: `shell` with an escort the defence answers, `outrange` with
  none, for `outranged` itself) against the AI
  in seat 0 and prints pass / fail with numbers; `ladder` gives win rates between levels; `run --verbose` traces one
  game. Its header lists the options. Tick cost there is CPU time, so it holds on a busy machine.
* `node dev/duel.js . table | duel A B | matrix | roles | static`: unit balance. Equal-cost (or `--supply`) armies
  attack-moved into each other on a flat field with a simple ability script, with `--ups 0|1|2` research. `matrix`
  is every combat unit against every other (`--json` / `--diff` to compare runs), `roles` checks the intended
  counters (the `ROLES` table in the tool, the same as "Unit roles and counters" above), `static` is armies against
  towers and time to raze buildings, `table` is cost efficiency. Results near ±20 are close fights that flip with
  army size; read them as even.
* `node dev/match.js . --games 24 --maps CF,IE,FB --matchups CF --minutes 20 --json out.json`: whole AI-vs-AI games
  in parallel: win rates by faction, map and strategy, game length, economy and army over time, tech timings, and
  per unit kind what was made, lost and dealt. `--report out.json` reprints a saved (even unfinished) run.
* `node dev/r2_match.js . --jobs-file jobs.json --out out.json --jobs 6`: whole AI games (or a scripted plan from
  `dev/r2_scripts.js` in a seat) with a 10 s timeline, who hurt whom, worker and building losses, tech and scouting
  timings, casts, and the sustain and utility measures (healing by source and value saved, damage soaked, enemy fire
  denied, attacks on bases, fights, Relics, cloak and detection). `node dev/r2_report.js out.json [--brief 1]` prints
  the report and the summary of `docs/faction_design_v2.md` section 6. `node dev/r2_sustain.js`: healing across
  several fights; `node dev/lab.js`: the composition battle lab.
* `node dev/portraits.js [--only a,b]`: the 3D view's pictures of every unit and building (`hud/kinds_L.webp`, `kinds_S.webp`,
  `kinds.json`) rendered from the models in headless Firefox; `--check` lists the kinds whose model changed since their
  picture was made (run it after merging model work). `dev/kindpics.html` is their contact sheet.
* `node dev/econ.js . CF`: income per minute of N workers on a main base, both factions.
* `node dev/casters.js [names]`: the Court casters' scripted checks, PASS / FAIL with numbers: storms (one storm, two or
  three on one spot not hitting harder, a second one later, walking out, walking in) and the Thornwall force field
  (`block` a gap, `walkround`, `path`, `pushout`, `massive`, `air`, `ground`, `aicast`: the Court AI's casting, `snap`).
* `node dev/ffx.js <url> --wait 2000 --eval "js" --shot out.png --console`: headless Firefox (no packages: WebDriver
  BiDi over Node's WebSocket). Opens a page, evaluates JavaScript in it, takes PNG screenshots, prints the console.
  Also a module (`launch()` → `goto`, `eval`, `shot`, `click`, `drag`, `key`). Each concurrent user needs its own
  `--port`.
* `node dev/film3d.js --base http://localhost:8000/ --port 9504 --dev --eval "js" --secs 8 --zoom game|close --follow
  "FILM.ent(id)" [--night 1] --out dir`: films at real speed whatever the load: the page on a virtual clock (one tick, one
  frame, one PNG per 1/30 s; ffmpeg joins them). As a module for scripted scenes (`open`, `page`, `run`, `film`, `encode`).
* `node dev/play.js --base http://localhost:8000/ --map CF --ais 1 --auto --secs 120 --shot out.png`: starts a real
  game in headless Firefox and screenshots it. `--auto` makes a hard computer player drive your own seat too (the
  server's `start` message takes `auto: true`), so the page shows a real battle. `--eval` runs in the page as soon
  as the game has started, before the `--secs` wait, so what it stages is in the screenshot: an expression or
  statements (`--dev --eval 'cmd({c: "dev", spawn: "ironclad", n: 3})'`; `G` is the client's game state, `G.cam`
  the camera, `send()` / `cmd()` talk to the sim). Without `--launch` it drives the old lobby (it adds `lobby=old`
  to the address itself); with `--launch` it opens the game page with a launch descriptor, as the menu's Begin does
  (`--level` for the computer players). A descriptor may carry `auto` and `dev` for this; the server honours both
  only in a game with one human seat and no remote players (`game_spec`), never online.
* **The development command**, for filming and testing units the computer players rarely build:
  `{c: "dev", give: {coal, aether}}` (capped at 100,000 a go), `{c: "dev", spawn: kind, n, x, y, owner}` (n up to 50,
  any seat, at x, y in px, or without them 4 tiles right of and below that seat's town hall's centre; a boss only with `boss: true`), `{c: "dev", research: id}`
  (every tier at once), `{c: "dev", ai: false}` (the computer players stand down; `true` wakes them) and `{c: "dev", as: seat, cmd: {...}}`
  (an ordinary command given as another seat: how a test stages a fight the computer player would walk away from). Sent like any command (`cmd({...})` on the page). It works only in a development game: the
  start message asks for it (`{t: "start", dev: true}`, `node dev/play.js --dev`), and the server grants it itself
  (`game_spec`) only to a room with exactly one human seat and no remote players, never a tutorial; the Game takes it
  as `opts.dev` and accepts the command from that one human seat (`dev_cmd`). Everything else, a guest's, a second
  human's or a computer seat's, or in a game without the flag, is refused and counted (`game.dev_refused`). Guests
  send the same messages, so keep it that way. `node dev/devcmd.js` checks it.
* `node dev/maps.js [dir] [ids] [--out dir]`: builds every fixed map (or `WL --seed n`), prints its errors and
  design numbers (open ground, bases, rush distance, distance to each expansion, distinct attack routes and their
  narrowest width, bridge levels) and writes a PNG of each layout to look at. `dev/mapview.html?id=CF` paints a
  whole map with the real terrain painter (screenshot it with `dev/ffx.js`). `node dev/bridges.js` walks a mixed
  group with a Landship over every bridge of every fixed map and back.
* `node dev/coop.js --seeds 4 [--mission CS]`: the co-op mission headless with two allied computer players at each difficulty
  (win or loss, trains destroyed and escaped, bonus, time, tick cost); `--one normal 3 --log` prints one game's
  announcements and a line per train. `node dev/coop_room.js`: the co-op lobby rules with two clients and a third
  knocking. `node dev/coop_map.js [. CS]`: the mission map as text, with its checks. `node dev/coop_shots.js --port 9315
  --base http://localhost:8105/ --out /tmp/coop --level casual`: plays it in headless Firefox and takes screenshots.
* `node dev/audio.js --base http://localhost:8000/ sfx sizes music layers seam drift mix live`: measures the sounds
  and the music without ears (offline renders in headless Firefox: peak, loudness, spectrum, clipping, loop seams,
  tempo drift, node counts); `levels` prints the `LEVEL` table for `audio.js`; `wav <dir>` writes the music and
  contact sheets of the effects as WAV files. `dev/audio.html` opened in a browser is a sound board: every sound
  on a button, the music's arrangements and an intensity slider.
* `globalThis.SIM` also exports `Tutorial, MAPS, FIXED_MAPS, build_fixed_map, gen_map, map_theme, map_code` for
  tools that load `sim_bundle.js` with `vm.runInThisContext` (see the top of `dev/soak.js`).

## Gotchas

* **`data.js` must match `data.json`.** The page uses one and the simulation the other, so a change to only one
  makes tooltips disagree with what happens in play.
* The sim keeps the Python port's style: `snake_case`, `fdiv`/`pmod` for `//`/`%`, `truthy()`. Follow it inside
  `sim_bundle.js`. The client files use camelCase.
* Comments explain *why*, in plain sentences, and the code relies on them. Keep that style, and update a comment
  when you change what it describes.
* Snapshots are compact on purpose: flags are bits in `fl`, coordinates rounded. If the page needs new state,
  add it to `snapshot()` sparingly (each player's own worker makes them, up to 30 a second, and hands them to its
  page; a snapshot only reads the game, see Determinism). An entity is `[id, kind, owner, x, y, hp, face, fl, extra,
  det, tface, ab, tgt]`. What the art (both views) reads for aiming and variants:
  * `tface`: the turret's heading, for kinds with `turret` or `fireOnMove` (the Gun Wagon, the Ironclad). `tgt` (the
    page's `e.tgt`): the main gun's target id, for kinds drawn aiming (a turret, several guns, an anti-air gun); the
    3D view takes the barrels' pitch from it, with its own flight heights (`FLY` in `view3d/actors.js`).
  * Kinds with several guns (`weapons`: the Landship, the Cinder Colossus): `ab.wa` each mount's heading relative to
    the hull, `ab.wt` each mount's target id (pitch as above), `ab.wf` seconds since each fired (the main gun first).
  * `fl` bit 18 on a unit with a research-given anti-air gun: fitted (the Dreadnought's flak turret, the
    Gyrocopter's Sky Rockets, the Rocketeer's proximity fuses). Those guns keep no heading or target of their own:
    aim them by their shot events (`["shot", id, weapon, ...]` with the anti-air weapon).
  * Deltas: a page on the same machine as its snapshots' maker (every page now: the host's and each guest's own
    worker) asks for them with `{t: "snapd", on: 1}` at the start of a game. Then a snapshot's `e` holds only the
    rows that changed since the snapshot before, `rm` the ids gone, `d: 1` marks it and `n` numbers it; a whole one
    comes every 5 seconds and when the page asks (`{t: "snapd", full: 1}`, sent if a number is skipped). The page
    keeps every row (`SNAPENTS` in `snapents.js`), so nothing that reads `G.ents` sees a difference; anything that
    reads a snapshot's `e` directly must go through `SNAPENTS` (`index`, `whole`). Events in `ev` are as before:
    each snapshot carries those since the last one. `node dev/snapdelta.js` checks over whole games that a page
    applying deltas ends up with exactly the entities of one applying whole snapshots.
  * Buildings: `extra.q` what the queue is making, `[kind, % done]`, the one in hand first (units, research, the
    Slipway's Landship: what to show in a Foundry's cradle or on the slipway); `extra.cv = [kind, % done]` a refit or
    conversion under way (Foundry to Heavy Foundry, Gatling to Cannon Tower, Skyroot Eyrie to Moonlit Eyrie); `extra.p` %
    built while under construction; `extra.r` the rally point.
* **Tracks in the snow** (snow maps only). The sim keeps, per tile, the last mark of a ground unit (tick, owner,
  heading, style, size, wear, where in the tile). The server adds `snap.tr = g.track_cells(i)` to each player's own
  snapshot: at most every `TRACK_SEND` ticks, only cells an enemy marked, only where that player sees the ground now,
  only when new or changed (`[tile, packed, ...]`, packing in the section's header; usually absent, ~60 bytes a second
  per player). The page draws its own and its allies' tracks from their positions, so never send those. They fade over
  `TRACK_LIFE` (24 s; `LIFE` in `tracks.js`, keep the two equal). Cloaked units, aircraft, rail cars and units with `noTracks` (the Court's fey on foot) leave none.
  `node dev/tracks.js . FB 4 8` checks that no player is ever sent a cell outside its vision; `node dev/soak.js . FB
  4 10 99 --snap` measures snapshot sizes.
* **The simulation must be deterministic** (online play is lockstep): no `Math.random`, `Math.sin` and the like,
  clocks or snapshot side effects in `sim_bundle.js`. See Determinism, and run `node dev/det.js`.
* Up to six players: `MAX_SLOTS` (server.js section), `COLORS` in both `sim_bundle.js` and `game.js`, and each map's
  `seats` by player count. A fixed map is checked by `build_fixed_map` (unreachable bases, narrow main roads,
  resources off open ground): `gen_map` throws on any of its `errors`, so build a new or changed map once (load
  `sim_bundle.js` with `build_fixed_map` added to the `SIM` export) and fix every error. `rot6` (`rot3`) maps are drawn
  for one 60 (120) degree wedge; turned tiles round unevenly, so leave gaps a tile or two wider than on mirrored
  maps. Rivers are `water` polylines with `bridges` laid across them (a bridge at least 5 tiles wide, 6-7 where it
  crosses on a slant); water is never painted inside a base's, ramp's or structure's keep circle, so keep rivers
  clear of those or they get an unplanned ford.
* **The pointer** (`game.js`: `LOCK`, `PACE`, `PTR`, `CURSORS`). Unlocked, the pointer is the system's own, with the
  game's art as CSS cursors on `#view` (`CURSORS`, class `c-<state>` chosen once a frame): it never waits for the page.
  "Keep cursor inside the game" (`ba_lock`, off unless chosen; the menu's Settings and the game's write the same key)
  locks the pointer and the game draws `#vcursor` itself, which a page can only show with its next paint. So nothing
  heavy goes on the way from a mouse move to that cursor: the move handler places it and tells the game where it is,
  and while frames are long `PACE` puts the frame's work off until just after the paint (`frame` → `PACE.tick` →
  `frameWork`; measured in a 200-unit fight: the cursor's age at the paint from 18 ms, at worst 65, to under 2).
  The frame can also run as two tasks with a paint between (`frameWork(now, true)` → view3d `frameA`, then
  `frameShow` → `frameB`; `?cursorsplit=1|auto`, `PACE.wantSplit`), so the cursor moves twice in a long frame; off
  by default, as measured it cost the world's frame rate a third for that.
  `?cursorinfo` (or Menu → Settings → Pointer readout) shows the readout `PTR` keeps: which pointer, frames, moves,
  waits. A headless browser cannot lock a pointer (its page never has the focus): `LOCK.dev(true, x, y)` is the locked
  mode with no lock under it, for tools.
* **An order's answer.** Alone, the worker sends a snapshot every tick (the drawing clock's margin is a snapshot
  interval and a bit), and a moved unit starts to creep toward its goal on the page at the click (`predictMove`,
  `predict`: drawn positions only, at most 10 px ahead, let go as the game's own motion arrives). Online, units only
  turn to the click until the game's answer. Measure with a click test, not by eye: the order's tick, the snapshot's
  arrival, the first frame drawing it moved.
* `config.js` holds the TURN relay settings used for online play. Leave it alone unless asked.
* The rework lives on the `rework` branch; `main` is what GitHub Pages serves, so don't push to it unless the owner
  asks. Keep one commit per coherent change, with a message that says what changed in the game.
