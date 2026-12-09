# Adds (or refreshes) the co-op mission's own kinds at the END of the unit and building lists of data.json and
# data.js, keeping the two files identical. Run from the repo root:  python3 dev/coop_data.py
# (Edit the kinds here and run it again; everything else in the data files is left exactly as it is.)
import json
UNITS = {
    "engine": {"name": "Nightrail Engine", "faction": "syndicate", "cost": [400, 300], "supply": 6, "time": 1, "hp": 800, "armor": 3,
               "speed": 2.0, "radius": 1.4, "dmg": 5, "range": 5.5, "cd": 0.5, "sight": 9, "tags": ["mech", "heavy", "rail"],
               "hotkey": "", "weapon": "gatling", "targets": "both", "turret": True, "turretTurn": 5, "armoredAsBuilding": True, "unpushable": True, "rail": True,
               "desc": "The Syndicate's armoured aether locomotive. Wreck it and the whole train is lost; let it reach the far tunnel and it escapes.",
               "traits": ["Runs on rails: cannot be stopped, slowed or pushed", "Armoured like a building: siege weapons hit it at full strength", "Light gatling against anything close"]},
    "wagon": {"name": "Aether Wagon", "faction": "syndicate", "cost": [150, 150], "supply": 2, "time": 1, "hp": 350, "armor": 2,
              "speed": 2.0, "radius": 1.2, "dmg": 0, "sight": 6, "tags": ["mech", "heavy", "rail"],
              "hotkey": "", "armoredAsBuilding": True, "unpushable": True, "rail": True,
              "desc": "A tank wagon of smuggled aether. Crack it open before the train is gone and both commanders share the salvage.",
              "traits": ["Unarmed", "Destroyed: coal and aether for both commanders"]},
    "gunwagon": {"name": "Gun Wagon", "faction": "syndicate", "cost": [250, 150], "supply": 4, "time": 1, "hp": 500, "armor": 3,
                 "speed": 2.0, "radius": 1.2, "dmg": 18, "splash": 0.5, "range": 7, "cd": 2.2, "sight": 10, "tags": ["mech", "heavy", "rail"],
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
                 "speed": 0.55, "radius": 2.4, "dmg": 110, "splash": 2.0, "bonus": {"structure": 230}, "range": 12, "cd": 4.2, "sight": 20, "elevated": True,
                 "tags": ["mech", "heavy", "rail"], "hotkey": "", "weapon": "cannon", "targets": "ground", "ap": "light", "apCore": 0.6, "antiBuilding": True,
                 "turret": True, "turretTurn": 0.9, "armoredAsBuilding": True, "unpushable": True, "rail": True, "boss": True,
                 "weapons": [{"name": "Port Sponson", "weapon": "autocannon", "mount": [0.35, -1.15], "turret": 2.5, "rest": -1.5708, "range": 7, "dmg": 30, "splash": 0.7, "cd": 0.8, "targets": "ground", "ap": "light"},
                             {"name": "Starboard Sponson", "weapon": "autocannon", "mount": [0.35, 1.15], "turret": 2.5, "rest": 1.5708, "range": 7, "dmg": 30, "splash": 0.7, "cd": 0.8, "targets": "ground", "ap": "light"},
                             {"name": "Flak Battery", "weapon": "mg", "mount": [-1.5, 0], "turret": 4, "rest": 3.1416, "range": 8, "dmg": 12, "cd": 0.35, "targets": "both"},
                             {"name": "Port Furnace Vent", "weapon": "flame", "mount": [2.3, -0.3], "dir": -0.45, "arc": 0.8, "range": 3.2, "dmg": 10, "splash": 0.9, "bonus": {"infantry": 6, "plant": 8}, "cd": 0.3, "targets": "ground"},
                             {"name": "Starboard Furnace Vent", "weapon": "flame", "mount": [2.3, 0.3], "dir": 0.45, "arc": 0.8, "range": 3.2, "dmg": 10, "splash": 0.9, "bonus": {"infantry": 6, "plant": 8}, "cd": 0.3, "targets": "ground"}],
                 "desc": "The Cinder Combine's walking siege engine: a fortress on six iron legs carrying the Great Bombard, a mortar that throws shells the size of a cart at walls twelve tiles away. When it is finished it walks the Causeway to Bellwether Keep and does not stop.",
                 "traits": ["Boss: walks the Causeway and cannot be stopped, only destroyed", "Armoured like a building: siege weapons hit it at full strength",
                            "Great Bombard: long-range shells, double damage to buildings", "Autocannon sponsons either side, furnace vents at the prow, a flak battery aft"]},
    "hauler": {"name": "Cinder Hauler", "faction": "syndicate", "cost": [200, 100], "supply": 4, "time": 1, "hp": 700, "armor": 4,
               "speed": 1.5, "radius": 1.25, "dmg": 0, "sight": 7, "tags": ["mech", "heavy", "rail"], "hotkey": "", "armoredAsBuilding": True, "unpushable": True, "rail": True,
               "desc": "A tracked steam hauler on the Combine's supply roads, carrying parts and powder from its quarries to the Colossus. Each one that gets through makes the machine stronger.",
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
                    "desc": "A tall optical tower whose spotters are taking the range of Bellwether Keep for the Great Bombard. Left standing long enough, the Colossus opens fire on the Keep's guns from beyond their reach."},
    "siphon": {"name": "Aether Siphon", "faction": "syndicate", "cost": [300, 300], "time": 1, "hp": 1700, "armor": 4, "size": 3, "sight": 8,
               "buildable": False, "hotkey": "",
               "desc": "A drilling rig sunk into a hot aether spring, filling cells for the Colossus's ward. Left to fill them, the machine walks into battle behind a shield that soaks up shells."},
    "warcamp": {"name": "Forward Camp", "faction": "syndicate", "cost": [0, 0], "time": 45, "hp": 1800, "armor": 3, "size": 4, "sight": 10,
                "buildable": False, "hotkey": "",
                "desc": "A Combine war camp of tents, a field forge and a muster yard. While it stands it gathers a war band, which joins the final attack on the Keep."},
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
