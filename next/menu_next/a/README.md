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

| Key | Page | Place | What the panel does |
|---|---|---|---|
| | Home | high over the valley | wordmark, Play (a skirmish at once with the last settings, Enter or P), the six places as a list and as pins on the view; hover leans the view to the place |
| 1 | Skirmish | the commander's knoll: map table, telescope, bell tent, a flag in your colours | your side (Concord, Court, random), map list with an atlas drawing of each map (from `maps.json`), large map, a map code field (CF, WL-48213), commanders (automaton skill, teams over two seats, handicap, add and remove), warning when alone, Begin battle |
| 2 | Online | Concord: the telegraph office on the cliff edge; Court: the moonwell | name, host (a room name) or join by code (with the game's code rules); the room itself (code and invite link, mode, seats, map, chat, leave, start) opens on the game page, which keeps the connection |
| 3 | Co-op | the tunnel cutting, where the Nightrail comes out (a train runs when you arrive) | both missions with their briefing, difficulty with what it means, ally (automaton or a friend, which opens an online room), side, Begin |
| 4 | Tutorial | the drill yard, a squad marching | the twelve lessons, Begin or Continue |
| 5 | Codex | every unit and building of `data.json` has a home in the vale (`muster.js`: the Concord's infantry on the parade by the camp, machines in the gun park, aircraft at the mast, buildings along Foundry Lane; the Court's units at the bank and the tree line, its buildings in glades; the Syndicate's trains in the sidings); the camera goes there, close and at eye level, from a side no model or trunk blocks | Basics (controls, the sides, damage), Concord, Court, Syndicate, Buildings (all four owners), Research; a card with cost, health, armour, speed, range, damage, supply, build time from `data.json`, its role, what it beats and what beats it |
| 6 | Settings | the engineers' workbench, under the lamp | name, view, lighting, health bars, cursor lock, fullscreen, three volumes and music on/off, menu motion (travel or cut), scene detail |

Everywhere: the commander's name is edited where it is shown, in the top bar. Whatever is refused (an empty name, a bad
map or game code, more commanders than starts, everyone on one team) is said under the control that was used and in
a toast. There is no public room list to wait on: games are joined by code. Esc goes back (closing a dialog first), `F` swaps allegiance (the light, the flag, the Online place and the
Skirmish view follow), `M` the music, 1 to 6 and the arrow keys on the home page, arrows in the Codex. The breadcrumb
names the place; the wordmark returns home.

## Interface language and why

* **Place names in an italic display serif (Noto Serif Display Italic), everything else in Fira Sans.** The menu is a
  map you walk: an atlas names its features in italic serif, so the places, the wordmark and the unit names on their
  cards read as named things in the world. Fira Sans (Book, Medium, SemiBold) is plain, very legible at small sizes
  over a moving picture, and has a condensed cut (SemiBold) for the small capital labels, so labels stay short
  without shrinking. Both are OFL and ship in `fonts/` (copied from the system's fonts): no web requests.
* **Dark clear glass, hairlines, one accent.** The panels are 74% ink with a blur, a 1 px rule and a soft shadow,
  no textures, plates or rivets: the scene is the decoration, so the interface does not compete with it. The one
  accent colour is the allegiance's light: lamp brass for the Concord, moon green for the Court.
* **Panels dock beside their place.** Every stop is composed with its subject in the left part of the frame (the
  camera's view offset puts the focal point at 36% of the width where a panel is on the right), so nothing that
  matters is under a panel; the Codex keeps the unit between its list and its card.
* **The camera is the transition.** Moving between pages is a short eased flight (1.1 to 3.4 s by distance, rising
  in an arc over long ways), interruptible: a new choice mid-way bends the path from wherever the camera is. Panels
  come in when the camera is most of the way there. With reduced motion (the system setting, or Settings) the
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
glass loading screen standing on the frame of the vale the player left (kept in `sessionStorage` `ba_launch_bg`),
shows any refusal with the way back, and holds until the battlefield is up. Online rooms live on the game page too
(an invite link, `#join=CODE`, opens there directly). Return to the Vale and Leave Game come back here with
`#at=<stop>`. The settings the game has too are kept in its own keys (`ba_name`, `ba_vol`, `ba_vol_ui`,
`ba_vol_music`, `ba_music`, `ba.view`, `ba.light`, `ba.bars`, `ba_lock`); the menu's own state is `ba_menu_next`.
Recent battles (Skirmish, beside Begin) lists the replays the game keeps in IndexedDB to watch or save, and opens a
replay file.
