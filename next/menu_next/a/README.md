# The river line: a main menu you travel through

A new main menu for Brass & Aether: one continuous place, the border river where the two powers face each other in a
pause in hostilities, and every page of the menu is a spot in it. The layout is the owner's choice of 29 Dec
(concept A of the grey-box demos): the river is the front. On the west bank the Brass Concord's earthworks, gun park
(field guns and machines under tarpaulins, pointed across), observation post and a pontoon bridgehead left half-built;
behind them its town climbs the slope on a grid of streets (the High Street running down through the square to the
bridge, cross streets, terrace streets of workers' rows, the station and rail yard on the line, the works and
gasholders at the north edge, the camp, drill yard and parade ground to the south, the airfield on the ridge). The old
stone bridge between the banks is broken. On the east bank the Verdant Court's thorn palisade and watch-trees, and the
wood deepening behind them, the old road carrying on from the bridge through the stone ring to the Heart Grove.

`plan.js` is the site plan (see "The plan" below); `layout.js` keeps the older names the scene's parts read.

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
| | (home) | the river line from over the east bank, both banks, the bridge and the town's streets; always the Concord's view | nothing: the column alone |
| 1 | Play | the broken bridge and the gun park from the Concord's bank (Court: the war-glade) | the skirmish lobby: your faction, the commanders (one row each: colour, faction, skill or handicap, team), the maps as thumbnails, the chosen map large with its starts, name, size and players, a map number for the generated map only, Recent battles, Begin battle |
| 2 | Multiplayer | the telegraph office (Court: the moonwell) | name, host (a room name) or join by code; the room itself opens on the game page (launch.js), in the same lobby layout |
| 3 | Co-op missions | the rail yard and goods shed (Court: the stone ring) | mission, faction, difficulty, ally (automaton or a friend, which opens an online room), the two commanders with their colours, the briefing, Begin |
| 4 | Tutorial | the drill yard (Court: the training ring) | the twelve lessons, Begin or Continue |
| 5 | Codex | each kind in its own place in the world (muster.js) | Basics; Brass Concord; Verdant Court. A faction's tab: its description, then Units, Buildings and Research (only the two playable factions' kinds) as a list in a column of its own beside the menu column (a row a kind: its portrait from the game's atlas `hud/kinds_L.webp`, its name and role; Up/Down step through it); the kind's card with the numbers in a panel at the right edge (folds with its chevron or F, remembered), so the kind on show has the view between the two; under 1200 px wide the card goes under the list. `node menu_next/a/tools/codexlist.js` measures the list at three window sizes and tries its keys, click and wheel |
| 6 | Settings | the workshop (Court: the loom) | name, view (3D by default), lighting, health bars, cursor lock, fullscreen, volumes, music, camera travel or cut, time of day, scene detail |

A faction chosen in a lobby swaps the place behind the panel with a short dim (`cams.go(stop, now, { cut: true })`),
not a flight, and the panel stays up. Seat colours: a seat's own choice, else its seat's colour, else the first free
one (`ui.js seatColors`, the same rule as the server's `seat_colors`). Once the menu is idle it fetches the battle's
files (baked models, their detail layers, the scenery's textures) into the browser's cache (`window.PREFETCH`).

## The Codex's view

Each kind stands in its place in the world, one entry a kind in `layout.js` `ANCHORS`, made of two tables: the plan's lots (`plan.js` `CODEX_LOTS`: its place, facing, the radius it needs clear, a flyer's height, the caption, and `piece`, the set piece standing there, which `muster.js` puts away while the kind is shown, `city.js` `pieces`) and the Codex's views (`layout.js` `CODEX_VIEWS`: first bearing and eye height, chosen with `dev/codexstage.js --search`, and the arc the view may turn through, `--arcs`). Read by `muster.js`. The places: the Town Hall on the square, the Barracks and the Lodge by the drill yard, the soldiers on the parade ground, the foundries and the Works in the works, aircraft over the airfield, towers on the earthworks, heavy machines on the river flats; the Court's buildings in their clearings, beasts in the war-glade and the pen, flyers at the roost trees, the Dragon at its roost.
The list and the card are panels of their own on either side, so the kind is framed in the view between them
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
* **The camera is the transition.** Moving between pages is a short eased flight by one rule (`plan.js` `TRAVEL`:
  0.5 s and a second for every 90 tiles of the way, between 0.6 and 1.6 s, on the least arc over the way that keeps a
  tile and a half clear of the ground, the water and every building; farther than 150 tiles a half-second dissolve
  instead), interruptible: a new choice mid-way bends the path from wherever the camera is. Panels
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

A loading screen stands until the live menu is ready, and none when it is ready at once (owner's note 196: never the
still picture first with the live scene swapped in after it). `index.html` loads `boot.js`, which needs only `ui.js`
and `content.js` (no three.js, no models): it reads `data.json` and `maps.json`, makes the column and every panel
(hidden until the scene comes), and only then imports `main.js`, the scene. The loading screen (`.loading`: the title's
lettering, the two crests, a bar and the step named under it) is the whole game's: `loading.css` and `loading.js`
(`window.LOADING`: `set`, `what`, `reset`, `show`, `hide`, `cover`, `leave`) are linked by this page and by the game
page, each of which has the same few lines of markup (marked TWIN), so the battle's loading screen is this one. Leaving
one page for the other (Begin; Back to the menu) fades it in over the page (`cover`) and the next page opens with it
already up from its first paint (`sessionStorage` `ba_ld_cont`, read by a line in each page's head; the crests kept in
`ba_crests`): one screen going on, never a frame of anything else. A page's head also holds the screen's dark ground
inline, so a frame drawn before the style sheets never shows its words unstyled. Opened by itself it waits a grace of
0.3 s unseen, so a menu ready at once opens with no screen flashing up; the bar fills by the build's real steps, each weighted by the time it
took on this browser's last load (`ba_menu_load`, else the measured defaults in `STEPW`), the land, the furnishing, the
landmarks' models and the compiling moving it through their own shares as they go. When the first frame is drawn
`reveal()` waits for the frames to come steadily (eight in a row within half as long again as their median, 1.4 s at
most), keeps a screen that has shown up at least 0.5 s, then fades it off the live view with the interface in 0.4 s;
`window.READY` is set once it has gone. Back from a battle the same. Without WebGL2 the stills are the whole menu, shown
when the data is in; if the scene fails to build, the menu falls back to them the same way (`stillMenu` in `boot.js`,
said in the console). `node tools/loadcheck.js` opens the menu cold and warm and fails if a still picture ever shows
with WebGL2, the bar goes back, or the screen outstays the first frame by 2 s.
The scene's steps are sliced so the interface keeps answering: the land, the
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
timeline; `window.GAPS` every gap between frames over 50 ms. `node menu_next/a/tools/firstvisit.js --base ... --port ...` times a first visit (an empty
profile and an empty graphics-driver shader cache) and a second one at each quality: the still, the live scene, the
last freeze, the programs linked, bytes and peak memory, with the load average. On a first visit the twelve kit
programs' links in the worker are the long pole (about 100 s at load 30, five to twelve seconds each; Firefox links
every context's programs one after another, so nothing else compiles meanwhile); on a second visit, with the driver's
cache warm, the land and the page's own compiling are.

## Day and night

The light runs a whole day in three minutes (owner's note 93; Settings, Time of day: Cycle, the default, or an hour
pinned). The three hours of before (day, dusk, night) and a dawn are keys on a loop (`stage.js` `CYCLE_KEYS`,
`cycleLook`): between two keys every number and colour of the look is blended with an ease that rests at each key,
the sun turns from the east at dawn round to the west at dusk, the moon travels over the night, and where the light
that casts the shadows hands over between sun and moon it fades to nothing, turns and comes back, so no shadow jumps.
The loop starts at the hour of the player's clock (the hour the no-WebGL2 menu's still, `stills/home-<hour>.webp`, shows). Lamps,
windows and the kit's lit panes come on one by one as the light fails and go out one by one at dawn (each draws its
moment from where it is: `fx.js` `makeLamps`, `main.js` `patchRig`, the glow points in `fx.js`), with no light added
or taken away, so nothing is compiled as they switch. A lamp's pool on the setts and its light on the wall behind come
on with the lamp itself (furnish.js gives each pool the lamp's place and draws the same moment); about a quarter of the
kit's windows stay dark all night and the rest burn brighter or dimmer (`patchRig`). `?cycle=<seconds>` sets the loop's length (30 for films at six
times the speed, 0 to hold); `SETCYCLE(u)` and `CYCLE()` in the console put the loop where you want it and say where
it is.

## The plan

`plan.js` is plain JavaScript (no three.js), shared by the scene and by Node. It holds the river (`riverX`, `riverW`,
`riverBend`: a meander with its width changing, a channel toward the outer bank, shallows and a gravel bar on the
inner), the land before anything is built (`natural`: the floodplain, three river terraces whose edges wander and push
out in spurs, the ridge, the hills, two streams' gullies) and the height field with the streets, yards and the line
graded into it (cut and fill: a street levels its carriageway, pavements and the row in front of the yards, and
`furnish.js` holds the shelf's edge with a retaining wall where it is steep). Then the street network (`ROAD_DEFS`:
kind main | street | road | track | path | rail, carriageway and pavement widths), the open places (`RESERVES`), the set
pieces (`PIECES`, each with the model `city.js` puts there), the rows of houses laid on lots along the streets (fronts
to the pavement, end gables to the side streets at corners, a ginnel every two or three rows, the floor at the higher
end of the front so no door is buried, a plinth down to the ground where the street falls away), the lamps (in rows at
the kerb and at the corners of every junction the network finds), the telegraph poles, the camp, the routes that move
(`life.js` walks them: people on pavements, carts in their lane, patrols on their own bank, Sprigs on the wood's
paths), the camera's stops (`STOPS`), the Court's places (`COURT`) and the Codex's zones (`CODEX_ZONES`). `layout.js` `ANCHORS` is the
Codex's table, one row per kind (62): spot, facing, the clear radius the kind needs and a caption; `check.mjs --codex`
measures each spot (`clearRadius`: out to the first footprint, lamp, post, Court structure or ground above the eye at
every bearing) against it.

`check()` walks every route every half tile against every footprint, lamp, pole and fire (people 0.17 tiles clear,
carts 0.5, the train 1.0) and every lamp, pole and footprint against every carriageway: `node menu_next/a/tools/check.mjs`
(`--all` every conflict, `--travel` the travel times between the stops) must print `0 conflicts`. In the page
`CHECK()` runs it and `?check` draws every route with a red post at each conflict. `PLAN` is the plan.

## The country

`fields.js` (plain JavaScript, read by Node too) plans the country round the town from the plan's land: enclosed
fields below the head dyke (`moorLevel`) on the ridge and the north hills, each with its use and colour (pasture, hay
meadow, rough grazing, a ploughed strip), their boundaries (dry-stone walls higher up, hedges lower down, a gap for a
gate), hedgerow trees, small woods down the hollows, gorse and scrub on the moor's edge, lone thorns on the moor, and
the streams traced from springs down the steepest way to the river or the town's edge (`cutStreams` cuts their beds
into the height field before the ground is made). `land.js` paints the fields and the moor into the ground (`tUse`)
and plants the trees, `forest.js` the scrub (as view3d/env bushes), `country.js` builds the walls, hedges and the
streams' water. The ridge's and the north hills' form (spurs, tors, gritstone benches, the quarry, the hill over the
tunnel) is `plan.js` `natural`; the spoil tips are `deadland.js`'s.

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
(`models/wood.js`). The townsfolk on the pavements are the menu's own (`models/folk.js`: a townswoman and a
townsman built on the game's figure parts and infantry motion; their rig key is their export's name, so the bake worker
finds them); soldiers walk only on the patrols, the camp, the yard and the front. The train (the game's rail kinds, in
a railway livery) runs out of the tunnel, brakes to a stand at the station for sixteen seconds and pulls away
(`life.js`; `TRAIN.atStation()` puts it at the platform for pictures); the menu opens with it standing there.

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
`../../index.html#launch=<JSON>`. There `launch.js` checks every field again, plays the lobby's messages under the
menu's own loading screen (no still picture), its bar moving by the battle's steps (`BSTEPS`: the page, the room, the
land's heights and its ground, the trees, the models counted one by one, the last touches, the other players, the
frames settling; each weighted by its time on this browser's last battle, `ba_battle_load`, and between two counts by
the time taken), shows any refusal with the way back on a card on the same dark ground, and holds until the
battlefield is up and drawing steadily. Online rooms live on the game page too
(an invite link, `#join=CODE`, opens there directly). Back to the menu and Leave Game come back here with
`#at=<stop>`. The settings the game has too are kept in its own keys (`ba_name`, `ba_vol`, `ba_vol_ui`,
`ba_vol_music`, `ba_music`, `ba.view`, `ba.light`, `ba.bars`, `ba_lock`); the menu's own state is `ba_menu_next`.
Recent battles (Skirmish, beside Begin) lists the replays the game keeps in IndexedDB to watch or save, and opens a
replay file.
