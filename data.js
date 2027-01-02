window.GAME_DATA = {
 "tile": 32,
 "projSpeed": {
  "grenade": 9,
  "mortar": 6,
  "rocket": 13,
  "cannon": 18,
  "glimmer": 12
 },
 "resources": {
  "coal": {
   "name": "Coal",
   "desc": "Primary fuel. Mined by Engineers from coal seams."
  },
  "aether": {
   "name": "Aether",
   "desc": "Luminous vapour for advanced machinery. Requires an Aether Pump on a vent.",
   "courtName": "Aetherium"
  }
 },
 "units": {
  "engineer": {
   "name": "Engineer",
   "cost": [
    50,
    0
   ],
   "supply": 1,
   "time": 16,
   "hp": 45,
   "armor": 0,
   "speed": 2.8,
   "radius": 0.3,
   "dmg": 4.0,
   "range": 0.4,
   "cd": 1.5,
   "pre": 0.1,
   "post": 0.1,
   "sight": 7,
   "tags": [
    "infantry",
    "worker"
   ],
   "hotkey": "E",
   "desc": "Mines coal and aether, constructs buildings and repairs machinery.",
   "targets": "ground",
   "weapon": "wrench",
   "faction": "concord"
  },
  "rifleman": {
   "name": "Rifleman",
   "cost": [
    50,
    0
   ],
   "supply": 1,
   "time": 20,
   "hp": 55,
   "armor": 0,
   "speed": 2.75,
   "radius": 0.32,
   "dmg": 8.0,
   "range": 5,
   "cd": 1.3,
   "pre": 0.25,
   "post": 0.4,
   "sight": 9,
   "tags": [
    "infantry"
   ],
   "hotkey": "R",
   "weapon": "rifle",
   "desc": "Line infantry with breech-loading rifles. Slow, heavy shots: fire, step back, reload.",
   "targets": "both",
   "faction": "concord"
  },
  "flamer": {
   "name": "Flame Trooper",
   "cost": [
    75,
    25
   ],
   "supply": 2,
   "time": 26,
   "hp": 90,
   "armor": 2,
   "speed": 2.5,
   "radius": 0.4,
   "dmg": 1.5,
   "splash": 0.6,
   "bonus": {
    "infantry": 4.5
   },
   "range": 2.2,
   "cd": 0.28,
   "pre": 0.1,
   "post": 0.15,
   "sight": 8,
   "tags": [
    "infantry"
   ],
   "hotkey": "F",
   "weapon": "flame",
   "targets": "ground",
   "requires": [
    "academy"
   ],
   "desc": "Pressurised naphtha projector whose flame washes over everything round its target. Roasts packed infantry at close range (Riflemen, archers, Thornspears) and scatters wolves; machines, boars and anything that out-ranges it (Walkers, Bog Spitters, lightning) beat it. Cannot hit air.",
   "faction": "concord"
  },
  "rocketeer": {
   "name": "Rocketeer",
   "cost": [
    100,
    25
   ],
   "supply": 2,
   "time": 30,
   "hp": 130,
   "armor": 0,
   "speed": 2.4,
   "radius": 0.36,
   "dmg": 26,
   "bonus": {
    "mech": 24,
    "heavy": 38,
    "structure": 16
   },
   "range": 6.5,
   "cd": 2.4,
   "pre": 0.3,
   "post": 0.45,
   "sight": 10,
   "tags": [
    "infantry"
   ],
   "hotkey": "T",
   "weapon": "rocket",
   "requires": [
    "academy"
   ],
   "desc": "Fires long-range Congreve rockets: heavy bonus damage to machines and to heavy units (both against an Ironclad), partly piercing armour and ignoring the armour of buildings. The answer to Walkers, Ironclads, Behemoths, the Landship and structures. Slow to reload and weak against cheap infantry, wolves and spears, which overrun it. With Proximity Fuses (Royal Academy, late) they also shoot down aircraft; Shaped Charges make them pierce armour completely.",
   "targets": "ground",
   "faction": "concord",
   "ap": "light",
   "antiBuilding": true,
   "aa": {
    "dmg": 36,
    "range": 7,
    "cd": 2.4,
    "weapon": "rocket",
    "upgrade": "proxFuses"
   }
  },
  "surgeon": {
   "name": "Field Surgeon",
   "cost": [
    75,
    50
   ],
   "supply": 1,
   "time": 26,
   "hp": 60,
   "armor": 1,
   "speed": 2.6,
   "radius": 0.32,
   "dmg": 0,
   "heal": 8,
   "range": 4,
   "cd": 1,
   "sight": 9,
   "tags": [
    "infantry"
   ],
   "hotkey": "D",
   "requires": [
    "academy"
   ],
   "desc": "Tends wounded infantry nearby, fast enough to matter between volleys. Cannot attack.",
   "faction": "concord"
  },
  "sniper": {
   "name": "Marksman",
   "cost": [
    125,
    100
   ],
   "supply": 2,
   "time": 40,
   "hp": 90,
   "armor": 0,
   "speed": 2.4,
   "radius": 0.34,
   "dmg": 26,
   "bonus": {
    "infantry": 20
   },
   "range": 11,
   "cd": 2.5,
   "pre": 0.3,
   "post": 0.45,
   "sight": 12,
   "tags": [
    "infantry"
   ],
   "hotkey": "S",
   "weapon": "sniper",
   "targets": "both",
   "requires": [
    "lodge"
   ],
   "snipe": {
    "dmg": 150,
    "range": 12,
    "channel": 1.5,
    "cooldown": 16,
    "ap": "light",
    "apUp": {
     "upgrade": "steelcore",
     "ap": "full"
    }
   },
   "autoToggle": true,
   "desc": "Elephant-gun marksman with extreme range; hits ground and air, with a large bonus against infantry: the answer to casters, Veilblades and other costly foot troops, and useless in a brawl. Snipe (X): aim 1.5s, then 150 damage to a unit (not buildings) that partly pierces armour. Taking damage spoils the aim. Steel-Core Rounds make its rifle partly pierce armour and Snipe ignore it. Ghillie Suits unlock Camouflage (V). Auto-attack can be switched off (C).",
   "camo": {
    "duration": 15,
    "cooldown": 45,
    "research": "camo"
   },
   "faction": "concord"
  },
  "spider": {
   "name": "Clockwork Spider",
   "cost": [
    75,
    25
   ],
   "supply": 2,
   "time": 20,
   "hp": 140,
   "armor": 1,
   "speed": 4.2,
   "radius": 0.48,
   "dmg": 6.0,
   "bonus": {
    "infantry": 3
   },
   "range": 0.6,
   "cd": 0.55,
   "pre": 0.06,
   "post": 0.08,
   "sight": 10,
   "tags": [
    "mech"
   ],
   "hotkey": "C",
   "weapon": "melee",
   "desc": "Fast wind-up automaton. Shreds infantry and scouts the field.",
   "targets": "ground",
   "faction": "concord"
  },
  "walker": {
   "name": "Steam Walker",
   "cost": [
    125,
    50
   ],
   "supply": 3,
   "time": 32,
   "hp": 215,
   "armor": 7,
   "speed": 1.6,
   "radius": 0.55,
   "dmg": 6,
   "range": 5,
   "cd": 0.45,
   "pre": 0.15,
   "post": 0.25,
   "sight": 10,
   "tags": [
    "mech"
   ],
   "hotkey": "W",
   "weapon": "autocannon",
   "desc": "Two-legged boiler-driven war machine with twin autocannons. Thick plate against small arms: it wears down Riflemen, archers, wolves and aircraft, but armour-piercing weapons go through it (Rocketeers, Ironclads, lightning, venom) and Thornspears bring it down. Slow: quicker units can catch it or run rings round it.",
   "targets": "both",
   "faction": "concord"
  },
  "ironclad": {
   "name": "Ironclad",
   "cost": [
    250,
    175
   ],
   "supply": 4,
   "load": 8,
   "time": 64,
   "hp": 580,
   "armor": 8,
   "speed": 1.9,
   "radius": 1.1,
   "dmg": 42,
   "splash": 0.7,
   "range": 6,
   "cd": 1.4,
   "pre": 0,
   "post": 0,
   "sight": 10,
   "tags": [
    "mech",
    "heavy"
   ],
   "hotkey": "T",
   "weapon": "cannon",
   "requires": [
    "works"
   ],
   "desc": "Tracked land-battleship. Heavy armour and a shell-firing cannon in a rotating turret that keeps firing while the hull drives, forwards or in reverse; each shell strikes one target hard, and its small blast hurts only what stands right against the mark. Needs Rocketeers, heavy beasts or aircraft to stop it: it cannot shoot up. Slow to turn; drives forwards or in reverse, whichever is quicker.",
   "targets": "ground",
   "turn": 1.1,
   "reverse": true,
   "turret": true,
   "fireOnMove": true,
   "traits": [
    "Fires on the move"
   ],
   "turretTurn": 3.2,
   "faction": "concord",
   "ap": "light",
   "accel": 1.5,
   "splashFall": 1.5
  },
  "mortar": {
   "name": "Siege Mortar",
   "cost": [
    200,
    150
   ],
   "supply": 3,
   "time": 56,
   "hp": 160,
   "armor": 2,
   "speed": 1.6,
   "radius": 0.6,
   "dmg": 60,
   "splash": 1.4,
   "bonus": {
    "structure": 30
   },
   "range": 11,
   "minRange": 3,
   "cd": 4.5,
   "pre": 0.6,
   "post": 0.9,
   "sight": 11,
   "tags": [
    "mech",
    "heavy"
   ],
   "hotkey": "S",
   "weapon": "mortar",
   "requires": [
    "works"
   ],
   "desc": "Steam-hauled siege engine with a great mortar that outranges every tower. Shells land where they were aimed (a marker shows everyone) and hurt friend and foe alike; they do extra damage to buildings and ignore their armour, pierce armour completely right where they land and partly in the rest of the blast. Attack Ground (F): the nearest ready mortar fires one shell at a spot. Auto-attack can be switched off (C). Cannot fire up close, and helpless alone.",
   "targets": "ground",
   "faction": "concord",
   "groundAttack": true,
   "friendlyFire": true,
   "ap": "light",
   "apCore": 0.5,
   "antiBuilding": true,
   "autoToggle": true
  },
  "gyro": {
   "name": "Gyrocopter",
   "cost": [
    100,
    50
   ],
   "supply": 2,
   "time": 26,
   "hp": 120,
   "armor": 1,
   "speed": 4.6,
   "radius": 0.45,
   "dmg": 7,
   "range": 4,
   "cd": 0.7,
   "pre": 0.05,
   "post": 0.08,
   "sight": 10,
   "tags": [
    "mech",
    "air"
   ],
   "hotkey": "G",
   "weapon": "mg",
   "targets": "both",
   "desc": "Fast rotor craft with a pintle machine gun. With Sky Rockets it fires long-range rockets at aircraft instead, but only once it has stopped and steadied itself for half a second.",
   "faction": "concord",
   "aaUp": {
    "dmg": 20,
    "range": 6,
    "cd": 1.5,
    "weapon": "rocket",
    "upgrade": "skyRockets",
    "ap": "light",
    "aim": 0.5
   }
  },
  "dropship": {
   "name": "Transport Dirigible",
   "cost": [
    125,
    75
   ],
   "supply": 2,
   "time": 30,
   "hp": 220,
   "armor": 2,
   "speed": 2.8,
   "radius": 0.8,
   "dmg": 0,
   "sight": 9,
   "tags": [
    "mech",
    "air"
   ],
   "hotkey": "T",
   "capacity": 8,
   "desc": "Armoured blimp carrying up to 8 supply of ground units: one Ironclad fills it (it counts as 8). Right-click it with units, or right-click units with it, to load. Unload (F) at a spot, or click a passenger in the panel. Afterburner (B): a short burst of speed.",
   "faction": "concord",
   "boost": {
    "mult": 1.7,
    "duration": 4,
    "cooldown": 30
   }
  },
  "dreadnought": {
   "name": "Dreadnought Zeppelin",
   "cost": [
    400,
    300
   ],
   "supply": 6,
   "time": 80,
   "hp": 850,
   "armor": 5,
   "speed": 1.4,
   "radius": 1.3,
   "dmg": 50,
   "range": 6.5,
   "cd": 2.2,
   "pre": 0.4,
   "post": 0.7,
   "sight": 11,
   "tags": [
    "mech",
    "air",
    "heavy"
   ],
   "hotkey": "D",
   "weapon": "cannon",
   "targets": "ground",
   "ap": "light",
   "aa": {
    "dmg": 6.4,
    "range": 6,
    "cd": 0.45,
    "weapon": "mg",
    "turret": true,
    "upgrade": "flakTurret"
   },
   "requires": [
    "works",
    "dock"
   ],
   "desc": "Flying battleship. Its fixed bow cannon strikes one target at a time (no blast) and needs the ship turned toward the target. Research Flak Turret at the Airship Dock to add a dorsal anti-air gun that fires in any direction. Self-Destruct (D): explodes after 4s, hurting everything nearby, friend or foe.",
   "turn": 2.0,
   "faction": "concord",
   "accel": 1.4,
   "selfDestruct": {
    "fuse": 4,
    "dmg": 150,
    "radius": 3
   }
  },
  "balloon": {
   "name": "Skywatch Aerostat",
   "cost": [
    75,
    100
   ],
   "supply": 2,
   "time": 34,
   "hp": 140,
   "armor": 0,
   "speed": 2.4,
   "radius": 0.6,
   "dmg": 0,
   "sight": 11,
   "detect": 10,
   "tags": [
    "mech",
    "air"
   ],
   "hotkey": "B",
   "mites": {
    "max": 5,
    "cost": [
     25,
     0
    ],
    "time": 8
   },
   "desc": "Observation aerostat that detects invisible units and mines. Keeps up to 5 Clockwork Mites in play (stored or dropped): F assembles one (25 coal; right-click F to auto-assemble), D drops them. Mites last 40 seconds.",
   "faction": "concord"
  },
  "mite": {
   "name": "Clockwork Mite",
   "cost": [
    25,
    0
   ],
   "supply": 0,
   "time": 8,
   "hp": 40,
   "armor": 0,
   "speed": 3.6,
   "radius": 0.25,
   "dmg": 2.4,
   "range": 0.4,
   "cd": 0.7,
   "pre": 0.05,
   "post": 0.05,
   "sight": 6,
   "tags": [
    "mech"
   ],
   "weapon": "melee",
   "targets": "ground",
   "hotkey": "",
   "desc": "Tiny wind-up biting automaton, dropped from a Skywatch Aerostat. Runs down after 40 seconds.",
   "faction": "concord",
   "life": 40
  },
  "sprig": {
   "name": "Sprig",
   "faction": "court",
   "cost": [
    0,
    50
   ],
   "supply": 1,
   "time": 13,
   "hp": 40,
   "armor": 0,
   "speed": 2.9,
   "radius": 0.3,
   "dmg": 3.2,
   "range": 0.4,
   "cd": 1.3,
   "pre": 0.1,
   "post": 0.1,
   "sight": 7,
   "tags": [
    "infantry",
    "worker",
    "fey"
   ],
   "weapon": "melee",
   "targets": "ground",
   "hotkey": "S",
   "bloomseed": {
    "range": 0.5,
    "radius": 4,
    "duration": 50,
    "cooldown": 0
   },
   "desc": "Twig-and-moss sprite. Gathers Aetherium straight from vents (3 per vent is ideal) and coal from seams. Turns into the buildings it plants. Give to the Bloom (F): the Sprig sinks into the ground where it stands and grows a patch of Bloom 4 tiles round that lasts 50s, then withers."
  },
  "archer": {
   "name": "Briar Archer",
   "cost": [
    0,
    75
   ],
   "supply": 1.5,
   "time": 26,
   "hp": 90,
   "armor": 1,
   "speed": 3.0,
   "radius": 0.32,
   "dmg": 7.0,
   "range": 4.75,
   "cd": 0.95,
   "pre": 0.2,
   "post": 0.35,
   "sight": 9,
   "tags": [
    "infantry",
    "fey"
   ],
   "weapon": "thorn",
   "targets": "both",
   "hotkey": "R",
   "desc": "Elf archer with briar-thorn arrows. Quick shots at ground and air; a thorn-woven jerkin turns a little of every blow. Dearer and tougher than a Rifleman: a Court line is fewer bows, each worth more. Faster than Riflemen (more so on your Bloom) but a little shorter-ranged: pick the fights, don't trade evenly. With Patient Hunter (Glade Court), an archer that holds its fire for two shots' worth of time looses an empowered arrow for 1.5x damage from 2 tiles further off: hit from beyond reach, step back, hit again.",
   "faction": "court",
   "empower": {
    "idleCd": 2,
    "mult": 1.5,
    "research": "patientHunter",
    "range": 2
   },
   "noTracks": true,
   "mend": 1.5,
   "load": 1
  },
  "sentinel": {
   "name": "Thornspear",
   "cost": [
    0,
    110
   ],
   "supply": 1.5,
   "time": 28,
   "hp": 160,
   "armor": 2,
   "speed": 2.8,
   "radius": 0.34,
   "dmg": 9.5,
   "bonus": {
    "mech": 4.5,
    "beast": 3
   },
   "range": 1.4,
   "cd": 0.8,
   "pre": 0.2,
   "post": 0.3,
   "sight": 9,
   "tags": [
    "infantry",
    "fey"
   ],
   "weapon": "melee",
   "targets": "ground",
   "hotkey": "E",
   "desc": "Fey warrior with a long briar spear, dear and hardy (a Court line has fewer of them than the Concord has Riflemen): quick thrusts from just beyond arm's reach, with bonus damage to machines and beasts. It stops Spiders, Walkers, wolves and boars and holds the line for the archers; against Riflemen it is an even trade, and they can step back and shoot (it is a little slower than them off the Bloom). Flame, shells and lightning burn it down. Cannot hit air.",
   "faction": "court",
   "noTracks": true,
   "mend": 1.5,
   "load": 1
  },
  "oracle": {
   "name": "Lumen Oracle",
   "cost": [
    50,
    100
   ],
   "supply": 2,
   "time": 30,
   "hp": 60,
   "armor": 0,
   "speed": 2.6,
   "radius": 0.32,
   "dmg": 0,
   "range": 0,
   "cd": 1,
   "sight": 10,
   "tags": [
    "infantry",
    "fey"
   ],
   "hotkey": "E",
   "requires": [
    "sanctum"
   ],
   "desc": "Fey seer and support caster. Thornwall (F): a ring of briars about three tiles across that no ground unit can pass, friend or foe, for 8s; whoever stands there is pushed out, aircraft fly over it, and massive beasts and machines (Landship, Mossback Behemoth, a landed Dragon) trample it down. Nothing can attack it. Wisp Mark (W, researched at the Moonwell): marks an enemy unit and shows the area around it for 15s. Healing Bloom (B, researched at the Moonwell after Wisp Lanterns): grows a patch of Bloom that heals your ground units standing in it.",
   "faction": "court",
   "energy": {
    "max": 200,
    "start": 50,
    "regen": 0.7
   },
   "bloomheal": {
    "range": 7,
    "radius": 2.5,
    "duration": 8,
    "hps": 5,
    "energy": 75,
    "cooldown": 2,
    "research": "bloomsong"
   },
   "wispmark": {
    "range": 9,
    "radius": 4,
    "duration": 15,
    "energy": 25,
    "cooldown": 2,
    "research": "wispLanterns"
   },
   "thornwall": {
    "range": 8,
    "radius": 1.6,
    "duration": 8,
    "energy": 50,
    "cooldown": 2
   },
   "noTracks": true
  },
  "veilblade": {
   "name": "Veilblade",
   "cost": [
    100,
    75
   ],
   "supply": 2,
   "time": 32,
   "hp": 100,
   "armor": 1,
   "speed": 3.2,
   "radius": 0.34,
   "dmg": 23.0,
   "range": 0.6,
   "cd": 1.5,
   "pre": 0.15,
   "post": 0.25,
   "sight": 9,
   "tags": [
    "infantry",
    "fey"
   ],
   "weapon": "melee",
   "targets": "ground",
   "hotkey": "V",
   "requires": [
    "nightbower"
   ],
   "cloaked": true,
   "mirror": {
    "range": 8,
    "cooldown": 18
   },
   "desc": "Permanently cloaked raider from the Nightshade Bower: it preys on workers, casters and stragglers where the enemy has no detection, and loses a straight fight once it is seen. Mirror Step (V): blinks up to 8 tiles. Aimed further, into the dark or at a cliff, rock or water, it lands on the nearest open ground it can see towards the spot.",
   "faction": "court"
  },
  "stormcaller": {
   "name": "Stormcaller",
   "cost": [
    125,
    125
   ],
   "supply": 3,
   "time": 48,
   "hp": 70,
   "armor": 0,
   "speed": 2.2,
   "radius": 0.36,
   "sight": 11,
   "tags": [
    "infantry",
    "fey"
   ],
   "hotkey": "C",
   "requires": [
    "sanctum"
   ],
   "desc": "Druid of the storm. Call Lightning (L, 50 energy): after a 1.4s warning every player can see, a storm breaks over the spot and strikes five times in 1.6s, 44 damage in all, partly piercing armour: whoever walks out early takes less, whoever walks in takes some. Storms never stack: a unit is struck by one storm at a time. It hurts your own units too, but leaves buildings unharmed. Arrives with energy for one storm. Has no ordinary attack.",
   "faction": "court",
   "energy": {
    "max": 200,
    "start": 50,
    "regen": 0.75
   },
   "lightning": {
    "range": 10,
    "radius": 1.5,
    "dmg": 44,
    "delay": 1.4,
    "pulses": 5,
    "every": 0.4,
    "energy": 50,
    "cooldown": 1.5,
    "ap": "light",
    "friendlyFire": true,
    "noBuildings": true
   },
   "noTracks": true
  },
  "glimmerwing": {
   "name": "Glimmerwing",
   "cost": [
    200,
    200
   ],
   "supply": 4,
   "time": 56,
   "hp": 200,
   "armor": 1,
   "speed": 2.0,
   "radius": 0.85,
   "dmg": 24,
   "range": 9,
   "cd": 3.2,
   "pre": 0.5,
   "post": 0.8,
   "sight": 10,
   "tags": [
    "fey",
    "air"
   ],
   "weapon": "glimmer",
   "targets": "ground",
   "hotkey": "W",
   "requires": [
    "mooneyrie"
   ],
   "desc": "Great moth of the deep wood that lobs balls of witchfire from far away. Long-range siege: its witchfire partly pierces armour and ignores the armour of buildings; strong against buildings, but slow in the air, slow to fire, frail for its cost and unable to hit aircraft: Riflemen that close in bring it down. Hatched at Brood Hollows once the Skyroot Eyrie has become a Moonlit Eyrie.",
   "faction": "court",
   "ap": "light",
   "antiBuilding": true,
   "splash": 0.75,
   "bonus": {
    "structure": 34
   },
   "charges": 2
  },
  "wolf": {
   "name": "Dire Wolf",
   "cost": [
    0,
    60
   ],
   "supply": 1,
   "time": 19,
   "hp": 36,
   "armor": 0,
   "speed": 4.4,
   "radius": 0.4,
   "dmg": 4.5,
   "range": 0.4,
   "cd": 0.6,
   "pre": 0.06,
   "post": 0.08,
   "sight": 8,
   "tags": [
    "beast"
   ],
   "weapon": "bite",
   "targets": "ground",
   "hotkey": "F",
   "charges": 1,
   "pack": 2,
   "desc": "Fast, fragile pack hunters. One charge hatches two.",
   "faction": "court"
  },
  "boar": {
   "name": "Thornback Boar",
   "cost": [
    0,
    125
   ],
   "supply": 2,
   "time": 30,
   "hp": 200,
   "armor": 3,
   "speed": 2.8,
   "radius": 0.48,
   "dmg": 15,
   "range": 0.5,
   "cd": 1.2,
   "pre": 0.15,
   "post": 0.3,
   "sight": 8,
   "tags": [
    "beast"
   ],
   "weapon": "gore",
   "targets": "ground",
   "hotkey": "B",
   "charges": 1,
   "charge": {
    "bonus": 20,
    "cooldown": 10,
    "research": "boarCharge"
   },
   "desc": "Spiny, thick-hided brute: the Court's early front line, hatched from the start. Its hide shrugs off small arms, so it runs down archers, Flame Troopers, Spiders and Rocketeers; spears, acid and cannon stop it. With Thundering Charge (Brood Hollow) it charges at targets a few tiles away, closing in fast and hitting harder.",
   "faction": "court"
  },
  "spitter": {
   "name": "Bog Spitter",
   "cost": [
    50,
    50
   ],
   "supply": 2,
   "time": 32,
   "hp": 110,
   "armor": 1,
   "speed": 2.4,
   "radius": 0.42,
   "dmg": 11,
   "bonus": {
    "heavy": 7,
    "air": 7
   },
   "range": 5,
   "cd": 1.15,
   "pre": 0.2,
   "post": 0.35,
   "sight": 9,
   "tags": [
    "beast"
   ],
   "weapon": "acid",
   "targets": "both",
   "hotkey": "S",
   "charges": 1,
   "desc": "Giant marsh toad that spits acid at ground and air: the Court's sturdy ranged beast. Its acid partly pierces armour and does bonus damage to heavy units and aircraft: the answer to machines and aircraft, though plain archers or Riflemen out-shoot it. Venom Glands (Primal Den) make it pierce armour completely.",
   "faction": "court",
   "requires": [
    "den"
   ],
   "ap": "light"
  },
  "swarm": {
   "name": "Stinger Swarm",
   "cost": [
    15,
    60
   ],
   "supply": 1,
   "time": 24,
   "hp": 60,
   "armor": 0,
   "speed": 4.4,
   "radius": 0.4,
   "dmg": 4.0,
   "range": 1.2,
   "cd": 0.5,
   "pre": 0.05,
   "post": 0.05,
   "sight": 8,
   "tags": [
    "beast",
    "air"
   ],
   "weapon": "sting",
   "targets": "ground",
   "hotkey": "T",
   "charges": 1,
   "desc": "Cloud of giant hornets. Fast, cheap air raiders that only attack the ground; their stings ignore armour.",
   "faction": "court",
   "ap": "full",
   "requires": [
    "den"
   ]
  },
  "roc": {
   "name": "Roc",
   "cost": [
    100,
    125
   ],
   "supply": 3,
   "time": 48,
   "hp": 250,
   "armor": 2,
   "speed": 4.2,
   "radius": 0.7,
   "dmg": 9,
   "bonus": {
    "air": 44
   },
   "range": 0.7,
   "cd": 2.0,
   "pre": 0.3,
   "post": 0.3,
   "sight": 10,
   "tags": [
    "beast",
    "air",
    "heavy"
   ],
   "weapon": "talon",
   "targets": "both",
   "hotkey": "R",
   "requires": [
    "eyrie",
    "den"
   ],
   "desc": "Huge, fast raptor. Against ground targets it never hovers: it must make a diving pass through its target to strike with its talons, then circle round for another pass. Against aircraft it closes in and claws like any brawler, and that is where its strength lies: its talons tear aircraft apart (53 a strike) but only rake ground targets (9), though it comes round for the next pass quickly. Hatched at Brood Hollows (needs a Skyroot Eyrie and a Primal Den).",
   "faction": "court",
   "glide": {
    "turn": 2.4
   },
   "charges": 2
  },
  "behemoth": {
   "name": "Mossback Behemoth",
   "cost": [
    250,
    325
   ],
   "supply": 6,
   "time": 64,
   "hp": 720,
   "armor": 6,
   "speed": 1.7,
   "radius": 1.15,
   "dmg": 74,
   "splash": 1.0,
   "bonus": {
    "structure": 30,
    "mech": 36
   },
   "noBossBonus": true,
   "range": 1.0,
   "cd": 2.2,
   "pre": 1.0,
   "post": 0.8,
   "sight": 9,
   "tags": [
    "beast",
    "heavy"
   ],
   "weapon": "stomp",
   "targets": "ground",
   "hotkey": "G",
   "charges": 3,
   "requires": [
    "den",
    "shrine"
   ],
   "regen": 3,
   "desc": "Living hill of moss and muscle. Each blow is slow and heavy: it halts, rears for a second and brings it down, smashing an area, partly piercing armour and crushing machines (all but a Landship's hull). It ignores the armour of buildings and regenerates on Bloom. Bark Ward: the first hit it takes wraps it in living bark that soaks up to 160 damage for 2 seconds (then 30 seconds to regrow). Stomp (T): rears up and stamps, shaking the ground, hurting nearby enemy ground units and throwing back all but the heaviest. Up to 2 Briar Archers can climb onto its back and shoot from there (they can't climb down). Costs 3 charges.",
   "faction": "court",
   "antiBuilding": true,
   "stomp": {
    "radius": 2.6,
    "dmg": 22,
    "push": 2.2,
    "cooldown": 15,
    "delay": 0.7,
    "post": 0.45
   },
   "howdah": {
    "capacity": 2,
    "units": [
     "archer"
    ]
   },
   "barrier": {
    "absorb": 160,
    "duration": 2,
    "cooldown": 30
   },
   "traits": [
    "Bark Ward: absorbs 160 damage",
    "Massive: tramples Thornwalls"
   ],
   "ap": "light",
   "massive": true,
   "settle": 0.3,
   "turn": 2.4
  },
  "thornweaver": {
   "name": "Thornweaver",
   "cost": [
    150,
    200
   ],
   "supply": 3,
   "time": 60,
   "hp": 170,
   "armor": 1,
   "speed": 2.1,
   "radius": 0.5,
   "dmg": 14,
   "range": 6,
   "cd": 1.5,
   "pre": 0.25,
   "post": 0.4,
   "sight": 11,
   "tags": [
    "fey"
   ],
   "weapon": "thorn",
   "targets": "both",
   "hotkey": "T",
   "requires": [
    "shrine"
   ],
   "faction": "court",
   "energy": {
    "max": 250,
    "start": 125,
    "regen": 0.7
   },
   "roots": {
    "range": 7,
    "radius": 2.5,
    "duration": 4,
    "energy": 125,
    "cooldown": 2,
    "airResearch": "graspingRoots"
   },
   "blight": {
    "range": 8,
    "radius": 2.2,
    "duration": 8,
    "dps": 7,
    "energy": 100,
    "cooldown": 2,
    "research": "blightbloom"
   },
   "desc": "Ancient weaver of the deep wood. Grasping Roots (R, 125 energy, researched): vines root every enemy in an area for 4s and drag aircraft down to the ground, where anything can hit them. Blight (B, 100 energy, researched): a poison cloud that eats at every enemy inside it for 8s, ignoring armour. Heartwood Sap (Heartwood Shrine): starts with more energy and regains it 20% faster.",
   "noTracks": true
  },
  "duskowl": {
   "name": "Dusk Owl",
   "faction": "court",
   "cost": [
    100,
    100
   ],
   "supply": 2,
   "time": 32,
   "hp": 160,
   "armor": 1,
   "speed": 3.4,
   "radius": 0.7,
   "sight": 10,
   "tags": [
    "beast",
    "air"
   ],
   "capacity": 8,
   "hotkey": "D",
   "requires": [
    "eyrie"
   ],
   "veil": {
    "duration": 3,
    "cooldown": 25
   },
   "desc": "Silent great owl that carries up to 8 supply of units and sees invisible units nearby (detector). Veil (V): turns invisible for 3 seconds. Hatched at Brood Hollows once you have a Skyroot Eyrie.",
   "charges": 1,
   "detect": 8
  },
  "dragon": {
   "name": "Elder Dragon",
   "faction": "court",
   "cost": [
    200,
    1000
   ],
   "supply": 8,
   "time": 180,
   "hp": 2900,
   "armor": 6,
   "speed": 3.1,
   "radius": 1.1,
   "dmg": 28,
   "splash": 1.2,
   "bonus": {
    "air": 10
   },
   "range": 4,
   "cd": 1.2,
   "pre": 0.35,
   "post": 0.55,
   "sight": 11,
   "tags": [
    "beast",
    "air",
    "heavy"
   ],
   "weapon": "dragonfire",
   "targets": "both",
   "ap": "light",
   "turn": 2.6,
   "hotkey": "",
   "boss": true,
   "aura": {
    "radius": 6,
    "cdPct": 15
   },
   "flight": {
    "time": 1.6,
    "hotkey": "F"
   },
   "roar": {
    "radius": 6,
    "duration": 10,
    "cooldown": 35,
    "mult": 0.7,
    "hotkey": "R"
   },
   "inferno": {
    "length": 8,
    "spacing": 1.2,
    "radius": 1.3,
    "dps": 14,
    "duration": 5,
    "cooldown": 30,
    "ap": "light",
    "hotkey": "T",
    "speed": 6
   },
   "landed": {
    "armor": 10,
    "speed": 1.7,
    "dmg": 50,
    "splash": 1.4,
    "bonus": {},
    "range": 4.5,
    "cd": 2.2,
    "sight": 10,
    "weapon": "breath",
    "ap": "light",
    "targets": "ground",
    "turn": 2.0,
    "accel": 1.0,
    "aura": null
   },
   "traits": [
    "Boss: one at a time",
    "In the air: fire at ground and air (light piercing), allies nearby attack 15% faster, Inferno Sweep (burns friend and foe on the ground)",
    "Landed: armour 10, heavy fire breath (light piercing) (ground only), Roar",
    "Massive: tramples Thornwalls"
   ],
   "desc": "Hatched from a Dragon Roost fed with Sprigs. In the air it flies like the great airships, turning at its own pace, breathes fire at ground and air targets and quickens the attacks of allies nearby; Inferno Sweep (T) swoops up to 8 tiles toward a spot at twice its flying speed, setting the ground ablaze under it as it goes and burning every ground unit in its path for 5s, friend and foe alike (30s cooldown). Land (F) and it gains armour and a far stronger fire breath against ground targets, and can Roar (R) to weaken the attacks of every enemy close by; take off again to fly.",
   "massive": true
  },
  "landship": {
   "name": "Landship",
   "faction": "concord",
   "cost": [
    850,
    600
   ],
   "supply": 8,
   "load": 9,
   "time": 120,
   "hp": 3400,
   "armor": 10,
   "speed": 1.15,
   "radius": 1.45,
   "dmg": 85,
   "splash": 0.9,
   "bonus": {
    "structure": 85
   },
   "range": 4.5,
   "cd": 3.2,
   "pre": 0.5,
   "post": 0.8,
   "sight": 10,
   "tags": [
    "mech",
    "heavy"
   ],
   "weapon": "cannon",
   "targets": "ground",
   "ap": "full",
   "overdrive": {
    "radius": 7,
    "duration": 10,
    "cooldown": 45,
    "atkPct": 25,
    "speedPct": 15,
    "repair": 4,
    "hotkey": "F"
   },
   "turn": 0.55,
   "reverse": true,
   "accel": 2.5,
   "hotkey": "",
   "boss": true,
   "weapons": [
    {
     "name": "Port Flamethrower",
     "weapon": "flame",
     "mount": [
      0.1,
      -0.95
     ],
     "dir": -1.5708,
     "arc": 1.1,
     "range": 2.6,
     "dmg": 6,
     "splash": 0.8,
     "bonus": {
      "infantry": 4,
      "plant": 6
     },
     "cd": 0.3,
     "targets": "ground"
    },
    {
     "name": "Starboard Flamethrower",
     "weapon": "flame",
     "mount": [
      0.1,
      0.95
     ],
     "dir": 1.5708,
     "arc": 1.1,
     "range": 2.6,
     "dmg": 6,
     "splash": 0.8,
     "bonus": {
      "infantry": 4,
      "plant": 6
     },
     "cd": 0.3,
     "targets": "ground"
    },
    {
     "name": "Aft Anti-Air Turret",
     "weapon": "autocannon",
     "mount": [
      -0.8,
      -0.45
     ],
     "turret": 4.5,
     "rest": 3.1416,
     "range": 6.5,
     "dmg": 8,
     "cd": 0.6,
     "targets": "air",
     "ap": "light"
    },
    {
     "name": "Aft Anti-Air Turret",
     "weapon": "autocannon",
     "mount": [
      -0.8,
      0.45
     ],
     "turret": 4.5,
     "rest": 3.1416,
     "range": 6.5,
     "dmg": 8,
     "cd": 0.6,
     "targets": "air",
     "ap": "light"
    }
   ],
   "traits": [
    "Boss: one at a time",
    "Bow cannon: double damage to buildings, aimed by turning the hull",
    "Side flamethrowers cover only their own flank",
    "Two anti-air turrets aft",
    "Boiler Overdrive (E): allies nearby attack and move faster, machines repaired",
    "Massive: tramples Thornwalls"
   ],
   "desc": "A land battleship rolled out of a Landship Slipway: a slow, enormously armoured siege engine (only armour-piercing weapons really hurt it) that drives forwards or in reverse. Its great bow cannon (aimed by turning the whole hull) pierces all armour and does double damage to buildings; flamethrowers on each flank roast anything that swarms it, and two turrets aft shoot at aircraft. Boiler Overdrive (F): for 10s your units within 7 tiles attack 25% faster and move 15% faster, and machines among them are repaired (45s cooldown). Engineers can repair it.",
   "unpushable": true,
   "massive": true,
   "splashFall": 1
  },
  "engine": {
   "name": "Nightrail Engine",
   "faction": "syndicate",
   "cost": [
    400,
    300
   ],
   "supply": 6,
   "time": 1,
   "hp": 800,
   "armor": 3,
   "speed": 2.0,
   "radius": 1.4,
   "dmg": 5,
   "range": 5.5,
   "cd": 0.5,
   "pre": 0,
   "post": 0,
   "sight": 9,
   "tags": [
    "mech",
    "heavy",
    "rail"
   ],
   "hotkey": "",
   "weapon": "gatling",
   "targets": "both",
   "turret": true,
   "turretTurn": 5,
   "armoredAsBuilding": true,
   "unpushable": true,
   "rail": true,
   "desc": "The Syndicate's armoured aether locomotive. Wreck it and the whole train is lost; let it reach the far tunnel and it escapes.",
   "traits": [
    "Runs on rails: cannot be stopped, slowed or pushed",
    "Armoured like a building: siege weapons hit it at full strength",
    "Light gatling against anything close"
   ]
  },
  "wagon": {
   "name": "Aether Wagon",
   "faction": "syndicate",
   "cost": [
    150,
    150
   ],
   "supply": 2,
   "time": 1,
   "hp": 350,
   "armor": 2,
   "speed": 2.0,
   "radius": 1.2,
   "dmg": 0,
   "sight": 6,
   "tags": [
    "mech",
    "heavy",
    "rail"
   ],
   "hotkey": "",
   "armoredAsBuilding": true,
   "unpushable": true,
   "rail": true,
   "desc": "A tank wagon of smuggled aether. Crack it open before the train is gone and both commanders share the salvage.",
   "traits": [
    "Unarmed",
    "Destroyed: coal and aether for both commanders"
   ]
  },
  "gunwagon": {
   "name": "Gun Wagon",
   "faction": "syndicate",
   "cost": [
    250,
    150
   ],
   "supply": 4,
   "time": 1,
   "hp": 500,
   "armor": 3,
   "speed": 2.0,
   "radius": 1.2,
   "dmg": 18,
   "splash": 0.5,
   "range": 7,
   "cd": 2.2,
   "pre": 0,
   "post": 0,
   "sight": 10,
   "tags": [
    "mech",
    "heavy",
    "rail"
   ],
   "hotkey": "",
   "weapon": "cannon",
   "targets": "ground",
   "ap": "light",
   "turret": true,
   "turretTurn": 3.2,
   "aa": {
    "dmg": 7,
    "range": 7,
    "cd": 0.5,
    "weapon": "mg",
    "turret": true
   },
   "armoredAsBuilding": true,
   "unpushable": true,
   "rail": true,
   "desc": "An armoured wagon with a turret cannon and a flak mount, coupled to the later trains.",
   "traits": [
    "Cannon against ground targets, flak against aircraft",
    "Fires on the move"
   ]
  },
  "courier": {
   "name": "Courier Airship",
   "faction": "syndicate",
   "cost": [
    300,
    300
   ],
   "supply": 4,
   "time": 1,
   "hp": 900,
   "armor": 2,
   "speed": 1.7,
   "radius": 0.95,
   "dmg": 0,
   "sight": 9,
   "tags": [
    "mech",
    "air",
    "heavy"
   ],
   "hotkey": "",
   "rail": true,
   "desc": "A fast Syndicate packet carrying the paymaster's strongbox. It crosses the map once and is gone: bring it down for the bonus.",
   "traits": [
    "Unarmed aircraft: only anti-air weapons reach it",
    "Bonus objective"
   ]
  },
  "colossus": {
   "name": "Cinder Colossus",
   "faction": "syndicate",
   "cost": [
    3000,
    2000
   ],
   "supply": 30,
   "time": 1,
   "hp": 22000,
   "armor": 7,
   "speed": 0.55,
   "radius": 2.4,
   "dmg": 110,
   "splash": 2.0,
   "bonus": {
    "structure": 230
   },
   "range": 12,
   "cd": 4.2,
   "pre": 0,
   "post": 0,
   "sight": 20,
   "elevated": true,
   "tags": [
    "mech",
    "heavy",
    "rail"
   ],
   "hotkey": "",
   "weapon": "cannon",
   "targets": "ground",
   "ap": "light",
   "apCore": 0.6,
   "antiBuilding": true,
   "turret": true,
   "turretTurn": 0.9,
   "armoredAsBuilding": true,
   "unpushable": true,
   "rail": true,
   "boss": true,
   "turn": 0.4,
   "weapons": [
    {
     "name": "Port Sponson",
     "weapon": "autocannon",
     "mount": [
      0.35,
      -1.15
     ],
     "turret": 2.5,
     "rest": -1.5708,
     "range": 7,
     "dmg": 24,
     "splash": 0.5,
     "cd": 0.8,
     "targets": "ground",
     "ap": "light"
    },
    {
     "name": "Starboard Sponson",
     "weapon": "autocannon",
     "mount": [
      0.35,
      1.15
     ],
     "turret": 2.5,
     "rest": 1.5708,
     "range": 7,
     "dmg": 24,
     "splash": 0.5,
     "cd": 0.8,
     "targets": "ground",
     "ap": "light"
    },
    {
     "name": "Flak Battery",
     "weapon": "mg",
     "mount": [
      -1.5,
      0
     ],
     "turret": 4,
     "rest": 3.1416,
     "range": 8,
     "dmg": 12,
     "cd": 0.35,
     "targets": "both"
    },
    {
     "name": "Port Furnace Vent",
     "weapon": "flame",
     "mount": [
      2.3,
      -0.3
     ],
     "dir": -0.45,
     "arc": 0.8,
     "range": 3.2,
     "dmg": 8,
     "splash": 0.7,
     "bonus": {
      "infantry": 4,
      "plant": 5
     },
     "cd": 0.4,
     "targets": "ground"
    },
    {
     "name": "Starboard Furnace Vent",
     "weapon": "flame",
     "mount": [
      2.3,
      0.3
     ],
     "dir": 0.45,
     "arc": 0.8,
     "range": 3.2,
     "dmg": 8,
     "splash": 0.7,
     "bonus": {
      "infantry": 4,
      "plant": 5
     },
     "cd": 0.4,
     "targets": "ground"
    },
    {
     "name": "Siege Mortars",
     "module": "mortars",
     "mode": "lob",
     "weapon": "mortar",
     "mount": [
      -1.95,
      0.55
     ],
     "turret": 1.2,
     "rest": 3.1416,
     "range": 21,
     "minRange": 7,
     "dmg": 120,
     "bonus": {
      "structure": 140
     },
     "cd": 7.5,
     "salvo": 3,
     "gap": 0.45,
     "scatter": 0.6,
     "targets": "ground"
    },
    {
     "name": "Port Broadside Gun",
     "module": "skirts",
     "weapon": "broadside",
     "mount": [
      -0.55,
      -1.45
     ],
     "dir": -1.5708,
     "arc": 1.0,
     "range": 8,
     "dmg": 55,
     "splash": 0.6,
     "bonus": {
      "mech": 45,
      "heavy": 35,
      "beast": 25
     },
     "cd": 2.4,
     "targets": "ground",
     "ap": "full"
    },
    {
     "name": "Starboard Broadside Gun",
     "module": "skirts",
     "weapon": "broadside",
     "mount": [
      -0.55,
      1.45
     ],
     "dir": 1.5708,
     "arc": 1.0,
     "range": 8,
     "dmg": 55,
     "splash": 0.6,
     "bonus": {
      "mech": 45,
      "heavy": 35,
      "beast": 25
     },
     "cd": 2.4,
     "targets": "ground",
     "ap": "full"
    },
    {
     "name": "Rocket Racks",
     "module": "rockets",
     "mode": "salvo",
     "weapon": "rocket",
     "mount": [
      -0.45,
      0
     ],
     "turret": 1.6,
     "rest": 0,
     "range": 16,
     "minRange": 4,
     "dmg": 30,
     "splash": 1.0,
     "cd": 10,
     "salvo": 12,
     "gap": 0.1,
     "spread": 2.4,
     "lock": 0.9,
     "need": 4,
     "targets": "ground",
     "ap": "light"
    },
    {
     "name": "Arc Coil",
     "module": "arc",
     "mode": "chain",
     "weapon": "arc",
     "mount": [
      -0.35,
      -0.95
     ],
     "range": 6.5,
     "dmg": 55,
     "cd": 1.6,
     "jumps": 5,
     "jump": 3.2,
     "falloff": 0.85,
     "targets": "both",
     "ap": "full"
    }
   ],
   "modules": {
    "skirts": {
     "hp": 0.35,
     "armor": 3
    },
    "ward": {
     "duration": 4,
     "cooldown": 8
    },
    "censer": {
     "every": 1.6,
     "radius": 2.6,
     "duration": 9,
     "dps": 26,
     "slow": 0.8
    }
   },
   "desc": "The Cinder Combine's siege engine: a fortress of riveted plate and furnaces on four great track units, carrying the Great Bombard, a siege gun that throws shells the size of a cart at walls twelve tiles away. When it is finished it drives the Causeway to Bellwether Keep and does not stop.",
   "traits": [
    "Boss: drives the Causeway and cannot be stopped, only destroyed",
    "Armoured like a building: siege weapons hit it at full strength",
    "Great Bombard: long-range shells, double damage to buildings",
    "Autocannon sponsons either side, furnace vents at the prow, a flak battery aft"
   ]
  },
  "hauler": {
   "name": "Cinder Hauler",
   "faction": "syndicate",
   "cost": [
    200,
    100
   ],
   "supply": 4,
   "time": 1,
   "hp": 700,
   "armor": 4,
   "speed": 1.5,
   "radius": 1.25,
   "dmg": 0,
   "sight": 7,
   "tags": [
    "mech",
    "heavy",
    "rail"
   ],
   "hotkey": "",
   "armoredAsBuilding": true,
   "unpushable": true,
   "rail": true,
   "turn": 1.2,
   "desc": "A tracked steam hauler on the Combine's supply roads, carrying parts and powder from its quarries to the Colossus. Its cargo is bound for the Cinderworks.",
   "traits": [
    "Unarmed",
    "Keeps to its road: cannot be stopped or pushed, only destroyed"
   ]
  }
 },
 "buildings": {
  "hall": {
   "name": "Town Hall",
   "cost": [
    400,
    0
   ],
   "time": 76,
   "hp": 1500,
   "armor": 8,
   "size": 4,
   "supply": 12,
   "sight": 11,
   "trains": [
    "engineer"
   ],
   "dropoff": true,
   "hotkey": "C",
   "desc": "The civic heart of your settlement. Trains Engineers, receives resources and researches Pressure Mines. Fires a Signal Flare (F) anywhere: 8 s of sight and cloak detection in 7 tiles. Must stand 3 tiles clear of coal and vents.",
   "research": [
    "mines"
   ],
   "faction": "concord",
   "townhall": true,
   "flare": {
    "cost": [
     50,
     0
    ],
    "cooldown": 75,
    "duration": 8,
    "radius": 7,
    "hotkey": "F"
   }
  },
  "tenement": {
   "name": "Tenement",
   "cost": [
    100,
    0
   ],
   "time": 24,
   "hp": 400,
   "armor": 6,
   "size": 2,
   "supply": 8,
   "sight": 9,
   "hotkey": "T",
   "desc": "Housing for the workforce. Provides 8 supply. Its fire wardens and spare hands give buildings close by +1 armour and 20% faster production and research (the faint ring shows the area).",
   "faction": "concord",
   "aura": {
    "radius": 4,
    "armor": 1,
    "prod": 0.2
   }
  },
  "pump": {
   "name": "Aether Pump",
   "cost": [
    75,
    0
   ],
   "time": 28,
   "hp": 500,
   "armor": 6,
   "size": 3,
   "sight": 7,
   "onVent": true,
   "hotkey": "V",
   "desc": "Built on an Aether vent. Engineers extract Aether from it.",
   "faction": "concord"
  },
  "barracks": {
   "name": "Barracks",
   "cost": [
    150,
    0
   ],
   "time": 46,
   "hp": 1000,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "trains": [
    "rifleman",
    "flamer",
    "rocketeer",
    "surgeon",
    "sniper"
   ],
   "requires": [
    "hall"
   ],
   "hotkey": "B",
   "desc": "Raises infantry regiments. The heart of the Infantry doctrine.",
   "faction": "concord"
  },
  "academy": {
   "name": "Royal Academy",
   "cost": [
    150,
    50
   ],
   "time": 38,
   "hp": 750,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "research": [
    "infWeapons",
    "infArmor",
    "tonic",
    "longRifles",
    "greekFire",
    "proxFuses",
    "shapedCharges"
   ],
   "requires": [
    "barracks"
   ],
   "hotkey": "A",
   "desc": "Infantry doctrine. Unlocks Flame Troopers, Rocketeers, Surgeons and infantry research.",
   "faction": "concord"
  },
  "foundry": {
   "name": "Steam Foundry",
   "cost": [
    150,
    100
   ],
   "time": 48,
   "hp": 1250,
   "armor": 6,
   "size": 4,
   "sight": 9,
   "trains": [
    "spider",
    "walker"
   ],
   "requires": [
    "barracks"
   ],
   "hotkey": "F",
   "desc": "Forges war machines: Clockwork Spiders and Steam Walkers. Refit it as a Heavy Foundry (needs Engineering Works) to build Ironclads and Siege Mortars.",
   "faction": "concord",
   "convert": {
    "to": "heavyfoundry",
    "name": "Refit as Heavy Foundry",
    "cost": [
     150,
     150
    ],
    "time": 45,
    "hotkey": "R",
    "slot": 10,
    "requiresAny": [
     "works"
    ],
    "desc": "Add a heavy assembly bay and gantry crane: this Foundry can then build Ironclads and Siege Mortars, and builds everything 20% faster."
   }
  },
  "heavyfoundry": {
   "name": "Heavy Foundry",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 1500,
   "armor": 8,
   "size": 4,
   "sight": 9,
   "trains": [
    "spider",
    "walker",
    "ironclad",
    "mortar"
   ],
   "requires": [
    "barracks"
   ],
   "hotkey": "",
   "desc": "A Steam Foundry refitted with a heavy assembly bay: builds Ironclads and Siege Mortars as well as Spiders and Walkers, and works 20% faster.",
   "faction": "concord",
   "prodMult": 1.2,
   "counts": "foundry",
   "buildable": false
  },
  "works": {
   "name": "Engineering Works",
   "cost": [
    150,
    100
   ],
   "time": 38,
   "hp": 750,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "research": [
    "mechWeapons",
    "mechArmor",
    "governors",
    "shrapnel"
   ],
   "requires": [
    "foundry"
   ],
   "hotkey": "E",
   "desc": "Mechanised doctrine. Unlocks Ironclads, Siege Mortars and machine research.",
   "faction": "concord"
  },
  "tower": {
   "name": "Gatling Tower",
   "cost": [
    150,
    25
   ],
   "time": 40,
   "hp": 300,
   "armor": 3,
   "size": 2,
   "sight": 9,
   "dmg": 6.0,
   "range": 7,
   "cd": 0.45,
   "weapon": "gatling",
   "requires": [
    "barracks"
   ],
   "hotkey": "G",
   "desc": "Crank-driven gatling emplacement for base defence. Hits air and ground. Can be converted into a Cannon Tower once you have a Royal Academy or Engineering Works.",
   "targets": "both",
   "convert": {
    "to": "cannontower",
    "name": "Convert to Cannon Tower",
    "cost": [
     100,
     75
    ],
    "time": 30,
    "hotkey": "C",
    "requiresAny": [
     "academy",
     "works"
    ],
    "desc": "Swap the gatling for an armour-piercing cannon: heavy damage to machines and buildings, but no longer hits aircraft."
   },
   "faction": "concord",
   "turn": 4.0
  },
  "lodge": {
   "name": "Marksman Lodge",
   "cost": [
    250,
    150
   ],
   "time": 50,
   "hp": 700,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "requires": [
    "academy"
   ],
   "hotkey": "R",
   "desc": "Shooting club for the finest shots in the regiment. Unlocks the Marksman at the Barracks.",
   "research": [
    "camo",
    "steelcore"
   ],
   "faction": "concord"
  },
  "aerodrome": {
   "name": "Aerodrome",
   "cost": [
    200,
    150
   ],
   "time": 54,
   "hp": 1100,
   "armor": 6,
   "size": 4,
   "sight": 9,
   "requires": [
    "foundry"
   ],
   "hotkey": "D",
   "trains": [
    "gyro",
    "dropship",
    "dreadnought",
    "balloon"
   ],
   "desc": "Mooring mast and hangar. Builds Gyrocopters, Transport Dirigibles, and Skywatch Aerostats. Dreadnoughts also need an Airship Dock.",
   "faction": "concord",
   "research": [
    "skyRockets"
   ]
  },
  "watchtower": {
   "name": "Observation Tower",
   "cost": [
    75,
    25
   ],
   "time": 31,
   "hp": 300,
   "armor": 6,
   "size": 2,
   "sight": 16,
   "elevated": true,
   "requires": [
    "barracks"
   ],
   "hotkey": "W",
   "desc": "Tall stone lookout with a great telescope. Very long sight that sees over cliffs onto high ground, and detects invisible units. No weapons.",
   "detect": 12,
   "faction": "concord"
  },
  "mine": {
   "name": "Landmine",
   "cost": [
    25,
    0
   ],
   "time": 8,
   "hp": 20,
   "armor": 2,
   "size": 1,
   "sight": 2,
   "requiresResearch": "mines",
   "hotkey": "X",
   "dmg": 59.5,
   "splash": 1.4,
   "ap": "full",
   "desc": "Buried pressure mine, invisible to the enemy. Explodes when an enemy ground unit steps on it; the blast ignores armour.",
   "cloaked": true,
   "faction": "concord"
  },
  "cannontower": {
   "name": "Cannon Tower",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 500,
   "armor": 5,
   "size": 2,
   "sight": 10,
   "dmg": 24,
   "bonus": {
    "mech": 14,
    "heavy": 10,
    "structure": 8
   },
   "range": 9,
   "cd": 1.8,
   "weapon": "cannon",
   "targets": "ground",
   "buildable": false,
   "hotkey": "",
   "desc": "Armour-piercing cannon emplacement with the longest reach of any defence. Devastating against machines and heavy beasts; cannot hit aircraft.",
   "faction": "concord",
   "ap": "light",
   "turn": 2.2
  },
  "heartgrove": {
   "name": "Heart Grove",
   "faction": "court",
   "townhall": true,
   "cost": [
    0,
    350
   ],
   "time": 76,
   "hp": 1500,
   "armor": 8,
   "size": 4,
   "supply": 10,
   "sight": 11,
   "trains": [
    "sprig"
   ],
   "dropoff": true,
   "bloom": 14,
   "hotkey": "C",
   "desc": "The heart of a Court settlement: a great tree with the Wardens' hall grown into it. Grows Sprigs, spreads Bloom far around it, takes in Aetherium, and coal once it has grown Coal Roots.",
   "addon": {
    "name": "Grow Coal Roots",
    "cost": [
     0,
     75
    ],
    "time": 30,
    "hotkey": "C",
    "slot": 10,
    "desc": "Deep roots that take in coal: Sprigs can bring coal back to this Heart Grove. Everyone can see the blackened roots."
   }
  },
  "lanternshroom": {
   "name": "Lanternshroom",
   "faction": "court",
   "cost": [
    0,
    100
   ],
   "time": 25,
   "hp": 350,
   "armor": 6,
   "size": 2,
   "supply": 8,
   "sight": 9,
   "bloom": 6,
   "needsBloom": true,
   "hotkey": "T",
   "desc": "One enormous bioluminescent mushroom. Provides 8 supply, spreads Bloom around it and lights up the area."
  },
  "glade": {
   "name": "Glade Court",
   "cost": [
    0,
    150
   ],
   "time": 42,
   "hp": 900,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "G",
   "trains": [
    "archer",
    "sentinel"
   ],
   "desc": "A small forest palace where the fey warriors gather: trains Briar Archers and Thornspears, and researches their upgrades (Patient Hunter and Heartwood Hafts with a Starlit Sanctum). Veilblades come from a Nightshade Bower.",
   "faction": "court",
   "research": [
    "heartwoodBark",
    "patientHunter"
   ]
  },
  "moonwell": {
   "name": "Moonwell",
   "faction": "court",
   "cost": [
    0,
    150
   ],
   "time": 42,
   "hp": 800,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "F",
   "requires": [
    "glade"
   ],
   "trains": [
    "oracle",
    "stormcaller",
    "thornweaver"
   ],
   "research": [
    "wispLanterns",
    "bloomsong",
    "feyArmor"
   ],
   "desc": "A pool of moonlight where fey casters are called: Lumen Oracles, Stormcallers and Thornweavers. Researches the Oracles' Wisp Mark and, after it, Healing Bloom, and Barkskin Charms, the armour of every Court unit."
  },
  "sanctum": {
   "name": "Starlit Sanctum",
   "cost": [
    100,
    100
   ],
   "time": 42,
   "hp": 700,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "S",
   "requires": [
    "glade"
   ],
   "research": [
    "feyWeapons",
    "farsight"
   ],
   "desc": "Crystal shrine of the old stars. Unlocks the Oracle, Stormcaller and Glimmerwing, fey weapon research, and the Glade's and Nightshade Bower's upgrades.",
   "faction": "court"
  },
  "hollow": {
   "name": "Brood Hollow",
   "cost": [
    0,
    150
   ],
   "time": 40,
   "hp": 800,
   "armor": 6,
   "size": 3,
   "sight": 8,
   "needsBloom": true,
   "hotkey": "W",
   "brood": {
    "max": 6,
    "regen": 14
   },
   "desc": "A mossy cave where beasts are bred. Holds up to 6 Brood charges and regains one every 14s; hatching spends charges. Dire Wolves and Thornback Boars from the start; a Primal Den unlocks more, and the flyers come once you have a Skyroot Eyrie. Researches Thundering Charge. Can be given a rally point.",
   "faction": "court",
   "research": [
    "boarCharge"
   ]
  },
  "den": {
   "name": "Primal Den",
   "cost": [
    100,
    100
   ],
   "time": 42,
   "hp": 700,
   "armor": 6,
   "size": 3,
   "sight": 8,
   "needsBloom": true,
   "hotkey": "D",
   "requires": [
    "hollow"
   ],
   "research": [
    "beastWeapons",
    "packInstinct",
    "venomGlands"
   ],
   "desc": "Bone-strewn lair of the alpha. Unlocks the Bog Spitter, Stinger Swarm, Roc and Mossback Behemoth, and beast weapon research.",
   "faction": "court"
  },
  "eyrie": {
   "name": "Skyroot Eyrie",
   "faction": "court",
   "cost": [
    100,
    150
   ],
   "time": 48,
   "hp": 850,
   "armor": 6,
   "size": 3,
   "sight": 10,
   "needsBloom": true,
   "hotkey": "E",
   "requires": [
    "hollow"
   ],
   "desc": "Great nests high in a living tree. Lets your Brood Hollows hatch Dusk Owls, Rocs (with a Primal Den) and, once it becomes a Moonlit Eyrie, Glimmerwings.",
   "convert": {
    "to": "mooneyrie",
    "name": "Moonlit Eyrie",
    "cost": [
     150,
     150
    ],
    "time": 60,
    "hotkey": "R",
    "slot": 10,
    "requiresAny": [
     "sanctum"
    ],
    "desc": "Fey magic soaks into the Eyrie: your Brood Hollows can then hatch Glimmerwings. Needs a Starlit Sanctum."
   }
  },
  "mooneyrie": {
   "name": "Moonlit Eyrie",
   "faction": "court",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 950,
   "armor": 6,
   "size": 3,
   "sight": 10,
   "needsBloom": true,
   "hotkey": "",
   "requires": [
    "hollow"
   ],
   "desc": "A Skyroot Eyrie touched by fey magic: your Brood Hollows can hatch Glimmerwings as well as Rocs and Dusk Owls.",
   "counts": "eyrie",
   "buildable": false
  },
  "thornspitter": {
   "name": "Stormbough",
   "cost": [
    25,
    75
   ],
   "time": 31,
   "hp": 320,
   "armor": 3,
   "size": 2,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "B",
   "dmg": 11,
   "range": 7,
   "cd": 0.8,
   "weapon": "arc",
   "targets": "ground",
   "desc": "An old storm-struck tree grown round a standing stone. It strikes ground attackers with arcs of lightning.",
   "faction": "court"
  },
  "watcher": {
   "name": "Quillspire",
   "cost": [
    25,
    75
   ],
   "time": 31,
   "hp": 300,
   "armor": 3,
   "size": 2,
   "sight": 10,
   "needsBloom": true,
   "hotkey": "A",
   "dmg": 9,
   "range": 8,
   "cd": 0.8,
   "weapon": "spore",
   "targets": "air",
   "detect": 8,
   "desc": "A barbed living spire bristling with quills. Hurls volleys of spines at aircraft, and its many hidden eyes see invisible units and mines nearby (detector). Cannot hit ground units.",
   "faction": "court"
  },
  "dock": {
   "name": "Airship Dock",
   "faction": "concord",
   "cost": [
    150,
    150
   ],
   "time": 56,
   "hp": 900,
   "armor": 6,
   "size": 3,
   "sight": 8,
   "requires": [
    "aerodrome"
   ],
   "hotkey": "Z",
   "desc": "Gantry and gas-works for the great airships. Required for Dreadnought Zeppelins.",
   "research": [
    "flakTurret"
   ]
  },
  "shrine": {
   "name": "Heartwood Shrine",
   "faction": "court",
   "cost": [
    150,
    200
   ],
   "time": 75,
   "hp": 900,
   "armor": 8,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "X",
   "requires": [
    "sanctum"
   ],
   "research": [
    "graspingRoots",
    "blightbloom",
    "heartwoodSap"
   ],
   "desc": "A shrine grown in the heart of an ancient oak. Lets Moonwells call Thornweavers and teaches their great workings."
  },
  "nightbower": {
   "name": "Nightshade Bower",
   "faction": "court",
   "cost": [
    100,
    100
   ],
   "time": 50,
   "hp": 750,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "V",
   "requires": [
    "glade"
   ],
   "trains": [
    "veilblade"
   ],
   "research": [
    "shadowdance"
   ],
   "desc": "A hollow of nightshade and moonless shadow where the Veilblades are trained. Researches Shadowdance (needs a Starlit Sanctum)."
  },
  "roost": {
   "name": "Dragon Roost",
   "faction": "court",
   "cost": [
    200,
    600
   ],
   "time": 90,
   "hp": 1400,
   "armor": 6,
   "size": 3,
   "sight": 9,
   "needsBloom": true,
   "hotkey": "R",
   "requires": [
    "shrine",
    "mooneyrie"
   ],
   "boss": "dragon",
   "hatch": {
    "min": 8,
    "extra": 10,
    "time": 180,
    "fast": 90
   },
   "desc": "A great nest of living stone and thorn around a slumbering egg. Sacrifice Sprigs into it (right-click it with Sprigs): with 8 the Elder Dragon starts to hatch (3 minutes); up to 10 more hurry it, each a little less, down to 1.5 minutes. The Roost crumbles away when the Dragon comes out. One Dragon at a time; every player is warned when a Roost has grown."
  },
  "slipway": {
   "name": "Landship Slipway",
   "faction": "concord",
   "cost": [
    400,
    250
   ],
   "time": 75,
   "hp": 1800,
   "armor": 8,
   "size": 4,
   "sight": 9,
   "hotkey": "S",
   "requires": [
    "works"
   ],
   "boss": "landship",
   "complete": {
    "name": "Complete the Landship",
    "cost": [
     450,
     350
    ],
    "time": 120,
    "hotkey": "C",
    "desc": "Rivet on the armour, mount the guns and fire the boilers: after 2 minutes the Slipway rolls out the Landship (needs 8 free supply)."
   },
   "desc": "Gantries and a launching cradle for a land battleship. Once built, Complete the Landship (C) to finish the hull; the Slipway then becomes the Landship. One Landship at a time; every player is warned when a Slipway is finished."
  },
  "spire": {
   "name": "Ancient Spire",
   "faction": "neutral",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 1,
   "armor": 0,
   "size": 2,
   "sight": 2,
   "buildable": false,
   "hotkey": "",
   "neutral": true,
   "watch": {
    "radius": 1.6,
    "sight": 16
   },
   "desc": "An ancient watchtower. Whoever alone has units standing next to it sees far around it."
  },
  "relic": {
   "name": "Relic Engine",
   "faction": "neutral",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 1,
   "armor": 0,
   "size": 2,
   "sight": 3,
   "buildable": false,
   "hotkey": "",
   "neutral": true,
   "relic": {
    "time": 24,
    "income": 12,
    "every": 5
   },
   "desc": "An ancient engine. Workers capture it by working on it (more workers, faster; they are not used up). Whoever holds it gets a modest trickle of their main resource. Enemies can take it the same way."
  },
  "blockhouse": {
   "name": "Syndicate Blockhouse",
   "faction": "syndicate",
   "cost": [
    300,
    150
   ],
   "time": 1,
   "hp": 1000,
   "armor": 4,
   "size": 3,
   "sight": 10,
   "detect": 9,
   "dmg": 20,
   "bonus": {
    "mech": 8
   },
   "range": 8,
   "cd": 1.6,
   "weapon": "cannon",
   "targets": "ground",
   "ap": "light",
   "turn": 2.4,
   "buildable": false,
   "hotkey": "",
   "desc": "The strongpoint of a Syndicate outpost by the line: a cannon casemate with a lookout that spots hidden units."
  },
  "gantry": {
   "name": "Colossus Gantry",
   "faction": "neutral",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 1,
   "armor": 0,
   "size": 8,
   "sight": 2,
   "buildable": false,
   "hotkey": "",
   "neutral": true,
   "desc": "The Cinderworks' great gantry, where the Combine is riveting together its Colossus. Too deep inside the works to reach: spoil its supplies instead."
  },
  "rangefinder": {
   "name": "Ranging Tower",
   "faction": "syndicate",
   "cost": [
    300,
    200
   ],
   "time": 1,
   "hp": 1500,
   "armor": 4,
   "size": 3,
   "sight": 14,
   "detect": 8,
   "buildable": false,
   "hotkey": "",
   "desc": "A tall optical tower whose spotters are taking the range of Bellwether Keep."
  },
  "siphon": {
   "name": "Aether Siphon",
   "faction": "syndicate",
   "cost": [
    300,
    300
   ],
   "time": 1,
   "hp": 1700,
   "armor": 4,
   "size": 3,
   "sight": 8,
   "buildable": false,
   "hotkey": "",
   "desc": "A drilling rig sunk into a hot aether spring, filling cells with aether for the Cinderworks."
  },
  "warcamp": {
   "name": "Forward Camp",
   "faction": "syndicate",
   "cost": [
    0,
    0
   ],
   "time": 45,
   "hp": 1800,
   "armor": 3,
   "size": 4,
   "sight": 10,
   "buildable": false,
   "hotkey": "",
   "desc": "A Combine war camp of tents, a field forge and a muster yard. While it stands it gathers a war band."
  },
  "citadel": {
   "name": "Bellwether Keep",
   "faction": "neutral",
   "cost": [
    0,
    0
   ],
   "time": 1,
   "hp": 8000,
   "armor": 6,
   "size": 6,
   "sight": 12,
   "detect": 10,
   "dmg": 30,
   "bonus": {
    "mech": 12
   },
   "range": 9,
   "cd": 1.6,
   "weapon": "cannon",
   "targets": "ground",
   "ap": "light",
   "turn": 1.6,
   "buildable": false,
   "hotkey": "",
   "desc": "The old star fort at the head of Bellwether Pass, held by Castellan Brack's garrison. Its casemate guns cover the gate. If it falls, the mission is lost."
  }
 },
 "upgrades": {
  "infWeapons": {
   "name": "Rifled Barrels",
   "cost": [
    100,
    100
   ],
   "time": 75,
   "hotkey": "W",
   "effect": {
    "tag": "infantry",
    "exclude": "worker",
    "dmgPct": 10
   },
   "desc": "+10% damage per tier (3 tiers).",
   "tiers": 3
  },
  "infArmor": {
   "name": "Brigandine Plate",
   "cost": [
    100,
    100
   ],
   "time": 80,
   "hotkey": "A",
   "effect": {
    "tag": "infantry",
    "exclude": "worker",
    "armor": 1,
    "plate": true
   },
   "desc": "+1 armour per tier (3 tiers), +2 per tier on units whose own armour is 3 or more. Each armour point adds 10% to effective health (5 armour: a third less damage, 10 armour: half).",
   "tiers": 3
  },
  "tonic": {
   "name": "Laudanum Tonic",
   "cost": [
    150,
    150
   ],
   "time": 110,
   "hotkey": "T",
   "effect": {
    "ability": "tonic"
   },
   "desc": "Unlocks the Tonic ability (T): infantry sacrifice health for +50% speed and fire rate for 10s."
  },
  "longRifles": {
   "name": "Whitworth Sights",
   "cost": [
    150,
    150
   ],
   "time": 60,
   "hotkey": "S",
   "effect": {
    "units": [
     "rifleman",
     "rocketeer",
     "sniper"
    ],
    "range": 1
   },
   "desc": "+1 range for Riflemen, Rocketeers and Marksmen.",
   "requires": [
    "lodge"
   ]
  },
  "mechWeapons": {
   "name": "High-Pressure Boilers",
   "cost": [
    100,
    100
   ],
   "time": 75,
   "hotkey": "W",
   "effect": {
    "tag": "mech",
    "dmgPct": 10
   },
   "desc": "+10% damage per tier (3 tiers).",
   "tiers": 3
  },
  "mechArmor": {
   "name": "Riveted Plating",
   "cost": [
    100,
    100
   ],
   "time": 80,
   "hotkey": "A",
   "effect": {
    "tag": "mech",
    "armor": 1,
    "plate": true
   },
   "desc": "+1 armour per tier (3 tiers), +2 per tier on units whose own armour is 3 or more. Each armour point adds 10% to effective health (5 armour: a third less damage, 10 armour: half).",
   "tiers": 3
  },
  "governors": {
   "name": "Governor Valves",
   "cost": [
    100,
    100
   ],
   "time": 60,
   "hotkey": "G",
   "effect": {
    "tag": "mech",
    "speedPct": 20
   },
   "desc": "+20% machine movement speed."
  },
  "shrapnel": {
   "name": "Shrapnel Shells",
   "cost": [
    125,
    125
   ],
   "time": 72,
   "hotkey": "S",
   "effect": {
    "tag": "mech",
    "splashPct": 50
   },
   "desc": "+50% splash radius for Ironclads and Siege Mortars."
  },
  "mines": {
   "name": "Pressure Mines",
   "cost": [
    100,
    100
   ],
   "time": 54,
   "hotkey": "T",
   "effect": {},
   "desc": "Engineers can bury Landmines (B → L)."
  },
  "camo": {
   "name": "Ghillie Suits",
   "cost": [
    100,
    100
   ],
   "time": 72,
   "hotkey": "C",
   "effect": {},
   "desc": "Marksmen gain Camouflage (V): invisible for 15 seconds (45s cooldown)."
  },
  "feyWeapons": {
   "name": "Silverthorn Tips",
   "cost": [
    100,
    100
   ],
   "time": 75,
   "hotkey": "W",
   "effect": {
    "tag": "fey",
    "dmgPct": 10
   },
   "desc": "+10% damage per tier (3 tiers).",
   "tiers": 3
  },
  "feyArmor": {
   "name": "Barkskin Charms",
   "cost": [
    100,
    100
   ],
   "time": 80,
   "hotkey": "A",
   "effect": {
    "faction": "court",
    "exclude": "worker",
    "armor": 1,
    "plate": true
   },
   "desc": "Every Court unit, fey and beast: +1 armour per tier (3 tiers), +2 per tier on units whose own armour is 3 or more. Each armour point adds 10% to effective health (5 armour: a third less damage, 10 armour: half).",
   "tiers": 3
  },
  "farsight": {
   "name": "Farsight Runes",
   "cost": [
    75,
    100
   ],
   "time": 60,
   "hotkey": "F",
   "effect": {
    "units": [
     "archer",
     "stormcaller"
    ],
    "range": 1
   },
   "desc": "+1 range for Briar Archers and Stormcallers.",
   "requires": [
    "shrine"
   ]
  },
  "beastWeapons": {
   "name": "Feral Fury",
   "cost": [
    100,
    100
   ],
   "time": 75,
   "hotkey": "W",
   "effect": {
    "tag": "beast",
    "dmgPct": 10
   },
   "desc": "+10% damage per tier (3 tiers).",
   "tiers": 3
  },
  "packInstinct": {
   "name": "Pack Instinct",
   "cost": [
    100,
    75
   ],
   "time": 60,
   "hotkey": "F",
   "effect": {
    "tag": "beast",
    "speedPct": 15
   },
   "desc": "+15% beast movement speed."
  },
  "steelcore": {
   "name": "Steel-Core Rounds",
   "cost": [
    150,
    150
   ],
   "time": 90,
   "hotkey": "S",
   "effect": {
    "units": [
     "sniper"
    ],
    "ap": "light"
   },
   "desc": "Marksmen: rifle shots partly pierce armour, and Snipe ignores armour completely."
  },
  "skyRockets": {
   "name": "Sky Rockets",
   "cost": [
    150,
    100
   ],
   "time": 72,
   "hotkey": "R",
   "effect": {},
   "desc": "Gyrocopters attack aircraft with rockets: 20 damage, range 6, partly piercing armour. They must stop and hover for half a second to fire."
  },
  "flakTurret": {
   "name": "Flak Turret",
   "cost": [
    150,
    150
   ],
   "time": 84,
   "hotkey": "F",
   "effect": {},
   "desc": "Dreadnought Zeppelins mount a dorsal flak gun that shoots aircraft in any direction while the bow cannon fires."
  },
  "graspingRoots": {
   "name": "Deep Roots",
   "cost": [
    150,
    200
   ],
   "time": 90,
   "hotkey": "R",
   "effect": {},
   "desc": "Grasping Roots also drags aircraft down to the ground, where anything can hit them."
  },
  "blightbloom": {
   "name": "Blightbloom",
   "cost": [
    175,
    175
   ],
   "time": 90,
   "hotkey": "B",
   "effect": {},
   "desc": "Thornweavers learn Blight: a lingering poison cloud that ignores armour."
  },
  "wispLanterns": {
   "name": "Wisp Lanterns",
   "cost": [
    100,
    100
   ],
   "time": 60,
   "hotkey": "W",
   "effect": {},
   "desc": "Lumen Oracles learn Wisp Mark: mark an enemy unit and see everything around it for 15 seconds."
  },
  "bloomsong": {
   "name": "Bloomsong",
   "cost": [
    150,
    150
   ],
   "time": 80,
   "hotkey": "B",
   "requiresLevel": {
    "wispLanterns": 1
   },
   "effect": {},
   "desc": "Lumen Oracles learn Healing Bloom: a patch of Bloom that heals your ground units standing in it. Needs Wisp Lanterns first."
  },
  "shapedCharges": {
   "name": "Shaped Charges",
   "cost": [
    200,
    200
   ],
   "time": 110,
   "hotkey": "C",
   "requires": [
    "lodge"
   ],
   "requiresLevel": {
    "infArmor": 2
   },
   "effect": {
    "units": [
     "rocketeer"
    ],
    "ap": "full"
   },
   "desc": "Rocketeers' rockets pierce armour completely. Needs a Marksman Lodge and Brigandine Plate II."
  },
  "patientHunter": {
   "name": "Patient Hunter",
   "cost": [
    125,
    125
   ],
   "time": 70,
   "hotkey": "G",
   "requires": [
    "sanctum"
   ],
   "effect": {},
   "desc": "Briar Archers: an archer that holds its fire for two shots' worth of time (twice its reload) looses an empowered arrow for 1.5x damage from 2 tiles further off than her normal reach (a glowing arrow shows it is ready; normal arrows keep the normal reach). The answer to machines: hit, step back out of reach, hit again."
  },
  "venomGlands": {
   "name": "Venom Glands",
   "cost": [
    125,
    125
   ],
   "time": 70,
   "hotkey": "V",
   "effect": {
    "units": [
     "spitter"
    ],
    "ap": "full"
   },
   "desc": "Bog Spitters' poisoned acid pierces armour completely (without it, partly)."
  },
  "boarCharge": {
   "name": "Thundering Charge",
   "cost": [
    150,
    150
   ],
   "time": 90,
   "hotkey": "C",
   "requires": [
    "den"
   ],
   "effect": {},
   "desc": "Thornback Boars charge at targets a few tiles away: they close in at double speed and the first blow hits harder. Needs a Primal Den."
  },
  "heartwoodSap": {
   "name": "Heartwood Sap",
   "cost": [
    150,
    150
   ],
   "time": 80,
   "hotkey": "S",
   "effect": {
    "units": [
     "thornweaver"
    ],
    "energyStart": 60,
    "energyRegenPct": 20
   },
   "desc": "Thornweavers start with 60 more energy and regain energy 20% faster."
  },
  "proxFuses": {
   "name": "Proximity Fuses",
   "cost": [
    150,
    150
   ],
   "time": 80,
   "hotkey": "F",
   "requires": [
    "lodge"
   ],
   "effect": {},
   "desc": "Rocketeers can fire at aircraft."
  },
  "greekFire": {
   "name": "Greek Fire",
   "cost": [
    150,
    150
   ],
   "time": 80,
   "hotkey": "G",
   "requires": [
    "lodge"
   ],
   "effect": {
    "units": [
     "flamer"
    ],
    "dmgPct": 20,
    "splashPct": 30
   },
   "desc": "Flame Troopers: +20% damage and 30% wider splash."
  },
  "heartwoodBark": {
   "name": "Heartwood Hafts",
   "cost": [
    125,
    125
   ],
   "time": 80,
   "hotkey": "F",
   "requires": [
    "sanctum"
   ],
   "effect": {
    "units": [
     "sentinel"
    ],
    "hp": 25,
    "armor": 1
   },
   "desc": "Thornspears: +25 maximum health and +1 armour."
  },
  "shadowdance": {
   "name": "Shadowdance",
   "cost": [
    150,
    150
   ],
   "time": 80,
   "hotkey": "S",
   "requires": [
    "sanctum"
   ],
   "effect": {
    "units": [
     "veilblade"
    ],
    "cdPct": -20,
    "speedPct": 20
   },
   "desc": "Veilblades: attack 25% faster and move 20% faster."
  }
 },
 "factions": {
  "concord": {
   "name": "Brass Concord",
   "hall": "hall",
   "worker": "engineer",
   "main": "coal",
   "desc": "Victorian industry: steady production, artillery, machines and airships."
  },
  "court": {
   "name": "Verdant Court",
   "hall": "heartgrove",
   "worker": "sprig",
   "main": "aether",
   "bloomSpeed": 1.3,
   "desc": "Fey and beasts of the wild wood. Living Bloom ground, Sprigs that become buildings, Aetherium economy."
  }
 }
}
;
