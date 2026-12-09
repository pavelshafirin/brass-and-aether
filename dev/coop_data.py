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
}
BLDS = {
    "blockhouse": {"name": "Syndicate Blockhouse", "faction": "syndicate", "cost": [300, 150], "time": 1, "hp": 1000, "armor": 4, "size": 3,
                   "sight": 10, "detect": 9, "dmg": 20, "bonus": {"mech": 8}, "range": 8, "cd": 1.6, "weapon": "cannon", "targets": "ground",
                   "ap": "light", "turn": 2.4, "buildable": False, "hotkey": "",
                   "desc": "The strongpoint of a Syndicate outpost by the line: a cannon casemate with a lookout that spots hidden units."},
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
