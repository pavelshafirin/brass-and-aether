# Adds (or refreshes) the co-op mission's own kinds at the END of the unit and building lists of data.json and
# data.js, keeping the two files identical. Run from the repo root:  python3 dev/coop_data.py
# (Edit the kinds here and run it again; everything else in the data files is left exactly as it is.)
import json
UNITS = {
    "engine": {"name": "Nightrail Engine", "faction": "syndicate", "cost": [400, 300], "supply": 6, "time": 1, "hp": 800, "armor": 3,
               "speed": 2.0, "radius": 1.4, "dmg": 5, "range": 5.5, "cd": 0.5, "pre": 0, "post": 0, "sight": 9, "tags": ["mech", "heavy", "rail"],
               "hotkey": "", "weapon": "gatling", "targets": "both", "turret": True, "turretTurn": 5, "armoredAsBuilding": True, "unpushable": True, "rail": True,
               "desc": "The Syndicate's armoured aether locomotive. Wreck it and the whole train is lost; let it reach the far tunnel and it escapes.",
               "traits": ["Runs on rails: cannot be stopped, slowed or pushed", "Armoured like a building: siege weapons hit it at full strength", "Light gatling against anything close"]},
    "wagon": {"name": "Aether Wagon", "faction": "syndicate", "cost": [150, 150], "supply": 2, "time": 1, "hp": 350, "armor": 2,
              "speed": 2.0, "radius": 1.2, "dmg": 0, "sight": 6, "tags": ["mech", "heavy", "rail"],
              "hotkey": "", "armoredAsBuilding": True, "unpushable": True, "rail": True,
              "desc": "A tank wagon of smuggled aether. Crack it open before the train is gone and both commanders share the salvage.",
              "traits": ["Unarmed", "Destroyed: coal and aether for both commanders"]},
    "gunwagon": {"name": "Gun Wagon", "faction": "syndicate", "cost": [250, 150], "supply": 4, "time": 1, "hp": 500, "armor": 3,
                 "speed": 2.0, "radius": 1.2, "dmg": 18, "splash": 0.5, "range": 7, "cd": 2.2, "pre": 0, "post": 0, "sight": 10, "tags": ["mech", "heavy", "rail"],
                 "hotkey": "", "weapon": "cannon", "targets": "ground", "ap": "light", "turret": True, "turretTurn": 3.2,
                 "aa": {"dmg": 7, "range": 7, "cd": 0.5, "weapon": "mg", "turret": True},
                 "armoredAsBuilding": True, "unpushable": True, "rail": True,
                 "desc": "An armoured wagon with a turret cannon and a flak mount, coupled to the later trains.",
                 "traits": ["Cannon against ground targets, flak against aircraft", "Fires on the move"]},
    "courier": {"name": "Courier Airship", "faction": "syndicate", "cost": [300, 300], "supply": 4, "time": 1, "hp": 900, "armor": 2,
                "speed": 1.7, "radius": 0.95, "dmg": 0, "sight": 9, "tags": ["mech", "air", "heavy"], "hotkey": "", "rail": True,
                "desc": "A fast Syndicate packet carrying the paymaster's strongbox. It crosses the map once and is gone: bring it down for the bonus.",
                "traits": ["Unarmed aircraft: only anti-air weapons reach it", "Bonus objective"]},
    # ---- the Siege of Bellwether (map CS): the Cinder Combine's war machine and its supply haulers
    # (the Great Bombard fires a homing "cannon" shell, not a "mortar": a mortar's shell lands as splash only, and
    # splash finds a large building once for every hash cell it spans, so the Keep would take each shell several times)
    "colossus": {"name": "Cinder Colossus", "faction": "syndicate", "cost": [3000, 2000], "supply": 30, "time": 1, "hp": 22000, "armor": 7,
                 "speed": 0.55, "radius": 2.4, "dmg": 110, "splash": 2.0, "bonus": {"structure": 230}, "range": 12, "cd": 4.2, "pre": 0, "post": 0, "sight": 20, "elevated": True,
                 "tags": ["mech", "heavy", "rail"], "hotkey": "", "weapon": "cannon", "targets": "ground", "ap": "light", "apCore": 0.6, "antiBuilding": True,
                 "turret": True, "turretTurn": 0.9, "armoredAsBuilding": True, "unpushable": True, "rail": True, "boss": True,
                 # (its hull turns at turn rad/s: the SiegeDirector walks it round the Causeway's bends no faster; the Great
                 # Bombard has its own turret)
                 "turn": 0.4,
                 # the base armament first; then the modules the SiegeDirector may bolt on for a game (coop_siege.js
                 # section: SIEGE_MODULES, pick_modules), each weapon marked with its module and silent without it. The
                 # weapons' order is fixed (the snapshot's ab.wa / wt / wf and the 3D model's aim channels follow it).
                 "weapons": [{"name": "Port Sponson", "weapon": "autocannon", "mount": [0.35, -1.15], "turret": 2.5, "rest": -1.5708, "range": 7, "dmg": 24, "splash": 0.5, "cd": 0.8, "targets": "ground", "ap": "light"},
                             {"name": "Starboard Sponson", "weapon": "autocannon", "mount": [0.35, 1.15], "turret": 2.5, "rest": 1.5708, "range": 7, "dmg": 24, "splash": 0.5, "cd": 0.8, "targets": "ground", "ap": "light"},
                             {"name": "Flak Battery", "weapon": "mg", "mount": [-1.5, 0], "turret": 4, "rest": 3.1416, "range": 8, "dmg": 12, "cd": 0.35, "targets": "both"},
                             {"name": "Port Furnace Vent", "weapon": "flame", "mount": [2.3, -0.3], "dir": -0.45, "arc": 0.8, "range": 3.2, "dmg": 8, "splash": 0.7, "bonus": {"infantry": 4, "plant": 5}, "cd": 0.4, "targets": "ground"},
                             {"name": "Starboard Furnace Vent", "weapon": "flame", "mount": [2.3, 0.3], "dir": 0.45, "arc": 0.8, "range": 3.2, "dmg": 8, "splash": 0.7, "bonus": {"infantry": 4, "plant": 5}, "cd": 0.4, "targets": "ground"},
                             {"name": "Siege Mortars", "module": "mortars", "mode": "lob", "weapon": "mortar", "mount": [-1.95, 0.55], "turret": 1.2, "rest": 3.1416, "range": 21, "minRange": 7, "dmg": 120, "bonus": {"structure": 140}, "cd": 7.5, "salvo": 3, "gap": 0.45, "scatter": 0.6, "targets": "ground"},
                             {"name": "Port Broadside Gun", "module": "skirts", "weapon": "broadside", "mount": [-0.55, -1.45], "dir": -1.5708, "arc": 1.0, "range": 8, "dmg": 55, "splash": 0.6, "bonus": {"mech": 45, "heavy": 35, "beast": 25}, "cd": 2.4, "targets": "ground", "ap": "full"},
                             {"name": "Starboard Broadside Gun", "module": "skirts", "weapon": "broadside", "mount": [-0.55, 1.45], "dir": 1.5708, "arc": 1.0, "range": 8, "dmg": 55, "splash": 0.6, "bonus": {"mech": 45, "heavy": 35, "beast": 25}, "cd": 2.4, "targets": "ground", "ap": "full"},
                             {"name": "Rocket Racks", "module": "rockets", "mode": "salvo", "weapon": "rocket", "mount": [-0.45, 0], "turret": 1.6, "rest": 0, "range": 16, "minRange": 4, "dmg": 30, "splash": 1.0, "cd": 10, "salvo": 12, "gap": 0.1, "spread": 2.4, "lock": 0.9, "need": 4, "targets": "ground", "ap": "light"},
                             {"name": "Arc Coil", "module": "arc", "mode": "chain", "weapon": "arc", "mount": [-0.35, -0.95], "range": 6.5, "dmg": 55, "cd": 1.6, "jumps": 5, "jump": 3.2, "falloff": 0.85, "targets": "both", "ap": "full"}],
                 # the modules that are not guns: the Heart Cage's ward (a barrier like the Behemoth's Bark Ward, the
                 # level's SIEGE_LEVELS ward its strength) and the Blight Censer's miasma (a patch dropped behind and
                 # beside the machine every `every` s: dps to the enemy on the ground inside, slowing them)
                 "modules": {"skirts": {"hp": 0.35, "armor": 3}, "ward": {"duration": 4, "cooldown": 8},
                             "censer": {"every": 1.6, "radius": 2.6, "duration": 9, "dps": 26, "slow": 0.8}},
                 "desc": "The Cinder Combine's siege engine: a fortress of riveted plate and furnaces on four great track units, carrying the Great Bombard, a siege gun that throws shells the size of a cart at walls twelve tiles away. When it is finished it drives the Causeway to Bellwether Keep and does not stop.",
                 "traits": ["Boss: drives the Causeway and cannot be stopped, only destroyed", "Armoured like a building: siege weapons hit it at full strength",
                            "Great Bombard: long-range shells, double damage to buildings", "Autocannon sponsons either side, furnace vents at the prow, a flak battery aft"]},
    "hauler": {"name": "Cinder Hauler", "faction": "syndicate", "cost": [200, 100], "supply": 4, "time": 1, "hp": 700, "armor": 4,
               "speed": 1.5, "radius": 1.25, "dmg": 0, "sight": 7, "tags": ["mech", "heavy", "rail"], "hotkey": "", "armoredAsBuilding": True, "unpushable": True, "rail": True, "turn": 1.2,
               "desc": "A tracked steam hauler on the Combine's supply roads, carrying parts and powder from its quarries to the Colossus. Its cargo is bound for the Cinderworks.",
               "traits": ["Unarmed", "Keeps to its road: cannot be stopped or pushed, only destroyed"]},
}
BLDS = {
    "blockhouse": {"name": "Syndicate Blockhouse", "faction": "syndicate", "cost": [300, 150], "time": 1, "hp": 1000, "armor": 4, "size": 3,
                   "sight": 10, "detect": 9, "dmg": 20, "bonus": {"mech": 8}, "range": 8, "cd": 1.6, "weapon": "cannon", "targets": "ground",
                   "ap": "light", "turn": 2.4, "buildable": False, "hotkey": "",
                   "desc": "The strongpoint of a Syndicate outpost by the line: a cannon casemate with a lookout that spots hidden units."},
    # ---- the Siege of Bellwether
    "gantry": {"name": "Colossus Gantry", "faction": "neutral", "cost": [0, 0], "time": 1, "hp": 1, "armor": 0, "size": 8, "sight": 2, "buildable": False, "hotkey": "", "neutral": True,
               "desc": "The Cinderworks' great gantry, where the Combine is riveting together its Colossus. Too deep inside the works to reach: spoil its supplies instead."},
    "rangefinder": {"name": "Ranging Tower", "faction": "syndicate", "cost": [300, 200], "time": 1, "hp": 1500, "armor": 4, "size": 3, "sight": 14, "detect": 8,
                    "buildable": False, "hotkey": "",
                    "desc": "A tall optical tower whose spotters are taking the range of Bellwether Keep."},
    "siphon": {"name": "Aether Siphon", "faction": "syndicate", "cost": [300, 300], "time": 1, "hp": 1700, "armor": 4, "size": 3, "sight": 8,
               "buildable": False, "hotkey": "",
               "desc": "A drilling rig sunk into a hot aether spring, filling cells with aether for the Cinderworks."},
    "warcamp": {"name": "Forward Camp", "faction": "syndicate", "cost": [0, 0], "time": 45, "hp": 1800, "armor": 3, "size": 4, "sight": 10,
                "buildable": False, "hotkey": "",
                "desc": "A Combine war camp of tents, a field forge and a muster yard. While it stands it gathers a war band."},
    "citadel": {"name": "Bellwether Keep", "faction": "neutral", "cost": [0, 0], "time": 1, "hp": 8000, "armor": 6, "size": 6, "sight": 12, "detect": 10,
                "dmg": 30, "bonus": {"mech": 12}, "range": 9, "cd": 1.6, "weapon": "cannon", "targets": "ground", "ap": "light", "turn": 1.6,
                "buildable": False, "hotkey": "",
                "desc": "The old star fort at the head of Bellwether Pass, held by Castellan Brack's garrison. Its casemate guns cover the gate. If it falls, the mission is lost."},
}
d = json.load(open("data.json"))
for k, v in UNITS.items():
    d["units"].pop(k, None)
    d["units"][k] = v
for k, v in BLDS.items():
    d["buildings"].pop(k, None)
    d["buildings"][k] = v
s = json.dumps(d, indent=1, ensure_ascii=False) + "\n"
open("data.json", "w").write(s)
open("data.js", "w").write("window.GAME_DATA = " + s + ";\n")
print("ok", len(s))
