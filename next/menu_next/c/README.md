# Concept C: The Muster

A main menu that stands you on the ground among your own side's troops at first light. The camera is at eye level in
the chosen faction's camp, people and machines are at work around you, and across the valley the other side's lamps and
smoke are already up. Each page of the menu is somewhere in that camp, so choosing a page walks the camera there.
Switching sides flies the camera up out of one camp, across the misty valley and down into the other, while the light
changes from one morning to the other.

Open `menu_next/c/index.html` through the web server (it needs `../../view3d_demo/lib` and `../../data.js`).

## Why it looks the way it does

* **A place, not a backdrop.** Everything in the scene has a job: an engineer stokes the donkey boiler that feeds the
  Walker's hose while another oils its knee, riflemen fall in by the brazier while their sergeant walks the line,
  recruits drill (and one is always late), a runner carries forms to the officer, a telegraphist taps the key. In the
  Court, a handler crouches to calm a restless wolf, archers file out of the grove, owls leave and come back to their
  roost, Thornspears lean on their spears. Every movement is a function of time with a start and an end, so it loops
  without visible seams.
* **Two mornings.** The Concord gets warm, smoky industrial light (amber sun, low haze, soot plumes, light through
  smoke). The Court gets a cool, misty forest dawn (green-grey air, lanterns, light shafts through trees). The light,
  fog and colour grade change with the camera during a side switch.
* **Type and light, no plates.** The old menu painted metal panels. This one sets plain, confident type on a soft
  scrim over the left third and leaves the scene whole on the right. Headings use a condensed face (Bahnschrift, DIN,
  Fira Sans Condensed or Roboto Condensed, whichever the system has), body text uses the system face, and codes and
  stats use a monospace face. No web fonts are loaded. Each side has one accent colour (brass amber for the Concord,
  fey green for the Court), and the whole interface switches with the side.
* **Play is the one big thing.** It is visible on the first screen and starts a skirmish as the side you are
  standing with, against an Automaton on Copperfen. Its subtitle shows what you will get.

## Pages and camera framings

| Page | Where the camera goes (Concord / Court) | What it does |
|---|---|---|
| Home | The Walker being stoked and oiled / the wolf handler at the grove | Play, entries, commander name, music |
| Skirmish (the room) | The rifle line falling in, the Foundry behind / the archers and the wolves | Seats (faction, team, handicap, Automaton skill, remove), + Automaton (up to 6), map list (maps too small for the seats are disabled, the map follows the seat count until you pick one), map plate drawn from the game's own map builder in a worker, large map view with a legend, room chat, start with the two-click solo warning and the server's refusals |
| Online | The signal office and telegraph poles / the owl roost | Join by code (cleaned as the game does), host with a name, invite code and copy link, open games (with an honest empty state), lobby chat; invite links `#join=CODE` open this page |
| Co-op | The ridge edge over the valley railway, where a (stand-in) Syndicate train passes as the page opens | Mission (Nightrail Run, Siege of Bellwether), difficulty, objective, enemy, commanders with an open seat or Automaton, briefing, map plate |
| Tutorial | Recruits drilling / archers at the butts | The twelve lessons, start |
| Codex | Each unit of the line-up steps forward and turns to the camera | Units (stats from `data.js`, beats and loses to, stand-in marked), buildings, research, keys |
| Settings | The quartermaster's wagon / the seed keeper | Picture quality, reduced motion, interface size, the game's sound, music, view, lighting, health bar and cursor lock settings (same localStorage keys), fullscreen |

Keys: Enter or P plays, O C T M S open the pages, F switches side, Esc goes back (it also closes the large map),
and the up and down arrows move between entries (in the Codex they move through the units). Every page has a back
link.

Reduced motion (the system setting, or the menu's own) cuts between framings behind a short fade and stops the camera
drift. `?q=high|medium|low` sets the picture quality. Without WebGL2 (or with `?still=1`), the same interface stands
over a still picture of the matching page (`stills/`). `#perf` shows the frame time.

## Files

`index.html`, `menu.css`, `app.js` (the interface), `scene.js` (the valley, the air, the camera rig, the train),
`stage.js` (renderer, height fog, dawn presets, post), `land.js` (terrain, grass, river, rails, forest),
`concord.js`, `court.js` (the two camps and their life), `figure.js` (stand-in people, one skinned mesh each),
`props.js`, `life.js`, `bake.js` (merging static props, instancing the forest), `cast.js` (the unit registry: id to
model), `ui/mapworker.js` and `ui/mapart.js` (map plates), `tools/` (scene-only page, stills, bench, film).

## What remains

* **Stand-ins.** Only the Walker, Dire Wolf, Foundry and Heart Grove are real models. The people are jointed
  mannequins, machines without models are under tarpaulins, and the owls and train are simple shapes. All are marked
  `STAND-IN` in code, and the Codex marks units without a model. `cast.js` is the single place to swap in models as
  they come.
* **Mock interface.** Nothing is sent to the game's server: rooms, codes, joins and chat follow the server's rules
  locally. Wiring it to `LocalSocket` and `NET` means replacing the mock state in `app.js` with the `room`, `lobby`
  and `msg` messages. The co-op mission texts are copied from `sim_bundle.js` because `COOP_MISSIONS` is not exported.
* **No sound.** The music button and sliders store the settings but do not play anything.
* **Frame time.** This was measured only in headless Firefox, which is far slower than a real browser here. See the
  report.
* The far side of the valley reads as lights and smoke rather than detail. The Concord co-op overlook is hazy, and
  the Court camp is still sparse in places.
