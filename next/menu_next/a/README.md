# The border at dusk: a main menu you travel through

A prototype of a new main menu for Brass & Aether. It shares nothing with the current `menu.js`: one continuous
place, the frontier valley of Wealdmere at dusk, and every page of the menu is a spot in it. The Brass Concord's
works town stands on the western ridge (`city.js`: the game's own Town Hall on its square, Barracks by the drill
yard, Tenements stepping up the ridge, Aether Pumps on the slopes, a second Foundry in the works quarter, a vehicle
park of Ironclads, Walkers and a Siege Mortar, soldiers round the camp's fires; and, from the Concord parts library, terraces, tenements and
shops with lit windows and smoking chimneys, a mill with its stacks, gasholders, cranes and coal heaps, an army camp of
bell tents with cook fires, a gun park of field guns and Walkers and Ironclads under tarpaulins, the airship mast with
its moored dirigible, the telegraph office, the drill yard, the engineers' workshop); the Verdant Court's old wood
rises across the river (`forest.js`, the environment props' trees with their impostors, crowded to the water, with
reeds at the margin; `models/ancient.js`, giant old oaks, split oaks and dead white trees standing forward at the
water; `watchers.js`, what watches the town from it: still archers among the trunks and on boughs,
eyes in the dark, glints and breath that give the archers away on a second look, a wolf moving behind the ferns, a
shape that crosses a gap between the trunks and is gone, a curtain of dark a few trees in, mist in layers, shafts of
light, will-o'-the-wisps, a ring of standing stones with a faint light, a spider's web and a cocoon, rune-stones,
toadstool rings, fallen trunks with fungi and lanterns; the Bloom creeps to the bank; from the Court's side the Heart Grove and its lit paths); the
Nightrail Syndicate's line runs up the valley under the cliff and into a tunnel. The sun has set behind the ridge, so
the Concord stands against the afterglow and the forest faces the moonrise.

Open `menu_next/a/index.html` from a web server at the repository root (`python3 -m http.server`). `?q=low` is the
light version (no post-processing, a third fewer trees, half the grass and figures, 1024 shadows, pixel ratio 0.85).
Without WebGL2 (or with `?nogl=1`) the same interface runs over still pictures from `stills/`.

## Page map

The menu is a column on the left (the wordmark, six entries, the commander's name and the music); each entry opens
its panel on the right at once while the camera travels behind it to the entry's place, which is only a backdrop
(owner's notes of 26 Dec: buttons off the scene and into a plain column, nothing waits for the camera). The subject of
each place is framed in the middle of what the column and the panel leave open (`ui.focusX()`, used by `main.js`
`goStop`), at any window size. Everything is sized in rem from a root size that follows the window (`style.css`).

| Key | Entry | Place behind it | What the panel does |
|---|---|---|---|
| | (home) | the valley from the south, always the Concord's view | nothing: the column alone |
| 1 | Play | the commander's knoll (Court: the war-glade) | the skirmish lobby: your faction, the commanders (one row each: colour, faction, skill or handicap, team), the maps as thumbnails, the chosen map large with its starts, name, size and players, a map number for the generated map only, Recent battles, Begin battle |
| 2 | Multiplayer | the telegraph office (Court: the moonwell) | name, host (a room name) or join by code; the room itself opens on the game page (launch.js), in the same lobby layout |
| 3 | Co-op missions | the tunnel cutting | mission, faction, difficulty, ally (automaton or a friend, which opens an online room), the two commanders with their colours, the briefing, Begin |
| 4 | Tutorial | the drill yard (Court: the training ring) | the twelve lessons, Begin or Continue |
| 5 | Codex | each kind in its own place in the world (muster.js) | Basics; Brass Concord; Verdant Court. A faction's tab: its description, then Units, Buildings and Research (only the two playable factions' kinds); the kind's card with the numbers in the same panel under the list (folds with its chevron or I, remembered), so the kind on show has the whole view between the column and the panel |
| 6 | Settings | the workshop (Court: the loom) | name, view (3D by default), lighting, health bars, cursor lock, fullscreen, volumes, music, camera travel or cut, time of day, scene detail |

A faction chosen in a lobby swaps the place behind the panel with a short dim (`cams.go(stop, now, { cut: true })`),
not a flight, and the panel stays up. Seat colours: a seat's own choice, else its seat's colour, else the first free
one (`ui.js seatColors`, the same rule as the server's `seat_colors`). Once the menu is idle it fetches the battle's
files (baked models, their detail layers, the scenery's textures) into the browser's cache (`window.PREFETCH`).

## The Codex's view

Each kind stands in its place in the world, one entry a kind in `layout.js` `ANCHORS` (its place, facing, first bearing and eye height, the radius it needs clear, a flyer's height, the caption, and the arc the view may turn through; read by `muster.js`: the Concord's soldiers on the drill yard, machines in the gun
park and on the proving ground, aircraft over the airfield, buildings on Foundry Lane; the Court's people at the
forest's edge, beasts at the edge and in the Grove's clearing, fliers over the Grove, buildings half into the wood's
edge). The card is in the list's panel, so the kind is framed in the whole view between the column and the panel
(`ui.freeRect()`), centred and filling about 0.7 of it, by its measured silhouette (never by hand-set sizes, so a
changed model frames itself). The player turns the view round it (drag, Left/Right, Shift+Up/Down, double-click back;
`muster.orbit`): framed from every bearing from a table of silhouette fits round it, blended; whatever comes between is
faded out over a quarter of a second and back in as the view turns (`fade.js`: trees and ferns by a dithered
fade carried in their instance colour, figures and props by their opacity, the mist's clearing eased; never popped); what never fades (the town's walls, hills, rock) is kept out of the line by the kind's arc: dragged to an end the turn gives a little and springs back, a thin gauge under the view shows the arc and where the view is in it while turning, and the eye is kept out of the ground (`orbitStop`); `--arcs` measures each kind's arc for `ANCHORS` (seen at least 0.9 and centred from the lowest and the highest eye; run it after moving a place);
the key and rim lights and the backdrop (`codexstage.js`: dark for the Court, darker and cooler by day, pale for the
Concord) turn with the camera. A unit is framed on the mean of its idle's poses, with their reach kept in the picture;
an action that would take it a sixth smaller is not played in the Codex (measured, so a changed model decides for
itself); a flat kind (the Pressure Mine) lies on a pale apron lit low. `node dev/codexstage.js` measures every kind (seen, centred, filling, standing out, and never under the
column, the panel or the card) at each window size and hour, `--orbit` over 12 bearings at two heights, `--search`
picks each kind's first bearing (`VIEWS`).

## Interface language and why

* **Place names in an italic display serif (Noto Serif Display Italic), everything else in Fira Sans.** The menu is a
  map you walk: an atlas names its features in italic serif, so the places, the wordmark and the unit names on their
  cards read as named things in the world. Fira Sans (Book, Medium, SemiBold) is plain, very legible at small sizes
  over a moving picture, and has a condensed cut (SemiBold) for the small capital labels, so labels stay short
  without shrinking. Both are OFL and ship in `fonts/` (copied from the system's fonts): no web requests.
* **Dark clear glass, hairlines, one accent.** The panels are 74% ink with a blur, a 1 px rule and a soft shadow,
  no textures, plates or rivets: the scene is the decoration, so the interface does not compete with it. The one
  accent colour is the allegiance's light: lamp brass for the Concord, moon green for the Court.
* **Panels stand on the right, the column on the left.** The camera's view offset puts each place's subject in the
  middle of the open part between them, so nothing that matters is under the interface.
* **The camera is the transition.** Moving between pages is a short eased flight (1.1 to 3.4 s by distance, rising
  in an arc over long ways), interruptible: a new choice mid-way bends the path from wherever the camera is. Panels
  come in at once (a 0.12 s fade), whatever the camera is doing. With reduced motion (the system setting, or Settings) the
  camera cuts behind a 0.15 s dim.

## Measurements

`window.BENCH(n)` in the page gives the whole frame cost (scene, camera and interface, synchronised with the GPU by
a pixel read each frame) and `window.PROF()` the parts. Measured in headless Firefox at 1920x1080 on the GTX 1080
(shared with other work, load 7 to 40): home 73 ms mean, Skirmish 82, Codex 58, Online (moonwell) 46; `?q=low` home
42 ms. In the same conditions view3d_demo's own bench (one model on a small ground) takes 45 to 74 ms, so the
headless capture path dominates these numbers and they are not a frame rate: the menu costs about what the demo does.
The home view on High (24 Dec, after the move to the new kit) draws 555 calls and 1.15 M triangles in a whole frame,
the shadow pass included (`window.COUNT()`; `window.COST()` splits it by part: forest 90 calls, rigs 93, the demo
kit's town 74, rail 54, valley 34, the remaining demo figures 32). Graphics memory (`window.GPUMEM()`, after
`view3d/gpumem.js`, with shared vertex buffers counted once): High 1280x720 about 265 MB, 1920x1080 about 327 MB
(the frame's multisampled target is 135 MB of it), Medium (`?q=medium`: one 1024 shadow map, no multisampling)
1280x720 about 180 MB. One shadow map: 2048 on High. Boot about 28 s on a loaded machine with the bake cache warm.

## Start-up

The interface comes first and the scene arrives behind it. `index.html` loads `boot.js`, which needs only `ui.js` and
`content.js` (no three.js, no models): it reads `data.json` and `maps.json`, puts the column and every panel up over a
still of the home view at the hour (`stills/home-<hour>.webp`, made by `tools/stills.js`; back from a battle, the frame
the player left), and only then imports `main.js`, the scene. Until the scene's first frame is drawn the interface's
scene hooks are quiet stand-ins (`window.MENU_BOOT.api`): every page works, Begin launches a battle (the game's own
loading screen takes over), and the Codex's text is there; the camera goes to whatever page is open when the scene
comes, and the still fades out over it. The scene's steps are sliced so the interface keeps answering: the land, the
street furniture and the merges give the page a frame every 40 ms (`makeLand`, `makeFurnish`, `mergeStaticSliced`),
and before the first frame every material's program is compiled and linked, and every texture sent, a slice at a time
(`warmUp` in `main.js`: the link waited for in its slice, since the driver links lazily and the wait otherwise came
all at once in the first frame). The kit's eight big programs (its opaque, cut-out and glass materials, for buildings
and for units) took two to six seconds each to link on a first visit, the whole page frozen meanwhile, since Firefox
links on the page's behalf and nothing else of it moves until the link is done: they are compiled first in a worker
on a canvas of its own (`warmworker.js`, from `baked/programs-<quality>.json`, made by `tools/programs.js`; run it
again after a change to the kit's shaders, to three.js, to the menu's lights or to `patchRig`, `--check` says whether
the shipped ones still match), and the page's own compile of each then takes about 40 ms. Firefox links every
context's programs one after another, so whatever of the page waits on the card meanwhile waits for the worker's link
in hand: the worker starts (`warm.start`, `boot.js`) as soon as the renderer is made, the textures the build paints on
the card are painted only once it has done (`bake.js` `deferBakes`, `runBakes`), and `warmUp` compiles nothing until
then. `?links` times every program's link (`linkwatch.js`: `window.LINKS`,
`LINKREPORT(STAGE.renderer, STAGE.scene)`; `?links=slow` also every call that held the page over 100 ms), and
`?nowarm` starts without the worker. The see-through things drawn after the temporal pass are lit by the same lights
as everything else (every light is on their layer), so they need no programs of their own. Nor does the Codex: its framing and its check draw the rigs with the scene's lights, cut at the ground by a depth-only sheet rather than by clipping planes, into targets marked as the scene's own (on Low the canvas: `muster.js` `asScene`), so opening it links nothing (`?links`). The loading bar at the window's foot (`.bootbar`, owner's note 57) says what is
being made and how far: each step of the build has a weight (`STEPW` in `main.js`, the share of the load it took on a
first visit) and the compiling moves the bar through its own share as it goes.

The menu's own models (the town's, the wood's) are shipped baked in `baked/` (`tools/shipbakes.js`, about 22 MB): a
first visit reads them instead of baking forty models in the browser; each is used only while its hash matches the
model files (`baked/manifest.json`), so after editing a model run `node menu_next/a/tools/shipbakes.js` again or that
model is baked in the browser as before. The console's `boot menu <step> <ms>` lines and `window.BOOT` give the
timeline; `window.GAPS` every gap between frames over 50 ms.

## Day and night

The light runs a whole day in three minutes (owner's note 93; Settings, Time of day: Cycle, the default, or an hour
pinned). The three hours of before (day, dusk, night) and a dawn are keys on a loop (`stage.js` `CYCLE_KEYS`,
`cycleLook`): between two keys every number and colour of the look is blended with an ease that rests at each key,
the sun turns from the east at dawn round to the west at dusk, the moon travels over the night, and where the light
that casts the shadows hands over between sun and moon it fades to nothing, turns and comes back, so no shadow jumps.
The loop starts at the hour of the player's clock, whose still (`stills/home-<hour>.webp`) the page opened on. Lamps,
windows and the kit's lit panes come on one by one as the light fails and go out one by one at dawn (each draws its
moment from where it is: `fx.js` `makeLamps`, `main.js` `patchRig`, the glow points in `fx.js`), with no light added
or taken away, so nothing is compiled as they switch. `?cycle=<seconds>` sets the loop's length (30 for films at six
times the speed, 0 to hold); `SETCYCLE(u)` and `CYCLE()` in the console put the loop where you want it and say where
it is.

## The ground

`ground.js` makes the ground a designed surface: tiling detail textures painted on the GPU with their height in alpha
(cobbles, setts, flagstones, camp mud, leaf litter, cinder) and two masks painted from the town's own plan once it is
built (streets, pavements in front of every row and the quay, the square, the camp's mud, the works' cinder, damp
and wear at the foot of every wall, litter in the wood and bare earth under the giants, standing water). `land.js`
blends them over its grass, dirt and rock, bump-maps the blended height and lets puddles go glassy so the sky and the
lamps show in them; grass is taken off wherever people walk. `furnish.js` adds what stands on it: kerbstones, drains
and manhole covers, washing lines across the yards, the stone quay with its rings and bollards, duckboards across the
camp, and pools of lamplight under the lamps.

## Models

`cast.js` stays the one registry of kinds: `RIG_MODELS` points a unit or building id at a model module for the new
kit (`view3d/rig.js`), which `rigs.js` draws instanced, at three levels of detail chosen by size on screen, with
shadows only near the camera's target. The Steam Walker, Dire Wolf, Roc, Rifleman, Steam Foundry and Heart Grove are
the real models from `view3d/models/`, the Briar Archer the parts gallery's (marked unfinished). Every other kind is
the kit's stand-in (`view3d/actors.js`: a capsule for a unit, a block for a building), and its Codex card says so.
Point an id in `RIG_MODELS` at a new model module and the Codex shows it in its place. The town's buildings and
machines are model modules too (`models/houses.js`, `models/works.js`), as are the wood's small things
(`models/wood.js`). The walking figures of `life.js` are still the demo kit's.

## What remains

* Wired (see "The front door" below). The Tutorial page shows the lesson progress the game keeps (`ba_tut`, written by
  `tutorial.js`) and begins at the lesson picked (the descriptor's `lesson`; the simulation sets the base up for it).
* Real models for the stand-ins and for the rest of the roster; the Codex's showing places then show them.
* The Concord's houses and works are simple boxes with good light; they want the roster's building art.
* Bloom ground and the cliff's rock want another pass; the tutorial's yard reads empty when the squad is on its far
  side.
* Touch and narrow screens: the layout stacks under 900 px but has not been tried on a phone.
* `tools/maps.js` regenerates `maps.json` from the game's maps; `tools/shot.js` and `tools/film.js` take the pictures
  and the tour film.

## The front door

The site's root (`/`, the game's `index.html`) hands over to this menu at once, from a script at the top of its head;
`?lobby=old` keeps the old lobby there (the dev tools that click its buttons ask for it). The menu starts no
simulation: Play and every Begin build a launch descriptor (`ui.js` `launch()`: mode `skirmish` | `coop` | `tutorial` |
`host` | `join` | `replay`, the name, side, map or map code, computer players with level, faction and team, handicap,
co-op mission, difficulty and ally, room name, game code, replay id, the stop it came from) and open
`../../index.html#launch=<JSON>`. There `launch.js` checks every field again, plays the lobby's messages under a
glass loading screen standing on the frame of the menu screen the player left (kept in `sessionStorage` `ba_launch_bg`),
shows any refusal with the way back, and holds until the battlefield is up. Online rooms live on the game page too
(an invite link, `#join=CODE`, opens there directly). Back to the menu and Leave Game come back here with
`#at=<stop>`. The settings the game has too are kept in its own keys (`ba_name`, `ba_vol`, `ba_vol_ui`,
`ba_vol_music`, `ba_music`, `ba.view`, `ba.light`, `ba.bars`, `ba_lock`); the menu's own state is `ba_menu_next`.
Recent battles (Skirmish, beside Begin) lists the replays the game keeps in IndexedDB to watch or save, and opens a
replay file.
