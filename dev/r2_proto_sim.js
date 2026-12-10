// Round-2 faction design prototypes: builds a SCRATCH copy of the game with the prototype mechanics added to the
// simulation, and writes the data patches that switch them on. Nothing in the repository is changed.
//   node dev/r2_proto_sim.js <game dir> <scratch dir>
// writes <scratch>/sim_bundle.js (patched), <scratch>/data.json (unchanged copy) and <scratch>/pt/*.json. Then:
//   node dev/lab.js <scratch> matrix --patch <scratch>/pt/base2.json       (one patch; merge several by hand or
//   node dev/r2_sustain.js <scratch> --patch <scratch>/pt/heal.json         with scen_lib.merge)
//   dev/r2_match.js jobs take {simDir, dataDir} for whole games on a scratch copy.
// Every mechanic is inert unless the data asks for it: units.X.stance (automatic brace: Hull-Down, Flak Brace),
// units.X.burn (burning ground), units.X.slow (slow on hit), roots.shred (Briar Snare), lightning.ramp (Gathering
// Storm), units.X.walkBloom, factions.court.bloomRegen / bloomArmor, and rules.{plate, threat, flee, upkeep, inc,
// aiWorkers}. The replacements are tied to the text of sim_bundle.js at commit bf13591 and fail loudly if it moved.
const fs = require("fs"), path = require("path");
const SRC = path.resolve(process.argv[2] || path.join(__dirname, "..")), OUT = process.argv[3] && path.resolve(process.argv[3]);
if (!OUT || OUT === SRC) { console.error("usage: node dev/r2_proto_sim.js <game dir> <scratch dir>   (the scratch dir must not be the game dir)"); process.exit(1); }
fs.mkdirSync(path.join(OUT, "pt"), { recursive: true });
let s = fs.readFileSync(path.join(SRC, "sim_bundle.js"), "utf8");
function rep(a, b, all) {
  if (!s.includes(a)) throw new Error("missing: " + a.slice(0, 70));
  s = all ? s.split(a).join(b) : s.replace(a, () => b);
}
rep(`const FACTIONS = DATA["factions"];`, `const FACTIONS = DATA["factions"];\nconst RULES = DATA["rules"] || {};`);
// --- ent state
rep(`    this.shred = 0;\n    this.spd_f = 0.15;`, `    this.shred = 0;\n    this.braced = false; this.brace_t = 0; this.brace_idle = 0; this.burn_cd = 0; this.hit_tick = -9999;\n    this.spd_f = 0.15;`);
// --- stats
rep(`    return d * (1 + pct / 100.0) * this.roar_mult(e);`, `    return d * (1 + pct / 100.0) * this.roar_mult(e) * (e.braced && e.data.stance.dmgMult ? e.data.stance.dmgMult : 1);`);
rep(`    let a = (e.data["armor"] ?? 0) + sum(this._effects(e), (f) => f["armor"] ?? 0);`,
    `let a = (e.data["armor"] ?? 0) + sum(this._effects(e), (f) => f["armor"] ?? 0) * (RULES.plate && (e.data["armor"] ?? 0) >= 3 ? 2 : 1);
    if (e.braced && e.data.stance.armor) a += e.data.stance.armor;
    if (FACTIONS.court.bloomArmor && !e.is_bld && !e.air && e.data["faction"] === "court") {
      const bi = fdiv(e.y, T) * W + fdiv(e.x, T);
      if (0 <= bi && bi < W * H && this.bloom[bi] === e.owner + 1) a += FACTIONS.court.bloomArmor;
    }`);
rep(`    return (base + sum(this._effects(e), (f) => f["range"] ?? 0)) * T;`, `    return (base + sum(this._effects(e), (f) => f["range"] ?? 0) + (e.braced && e.data.stance.range ? e.data.stance.range : 0)) * T;`);
rep(`    if (e.root_t > 0) {\n      return 0.0;\n    }`, `    if (e.root_t > 0 || e.braced || e.brace_t > 0) {\n      return 0.0;\n    }`);
rep(`    if (e.slow_t > 0) {\n      s *= 0.6;\n    }`, `    if (e.slow_t > 0) {\n      s *= e.slow_f || 0.6;\n    }`);
// --- can_hit / aa_weapon: a braced unit's stance gun
rep(`    if (au && a.owner >= 0 && this.players[a.owner].ups.has(au.upgrade)) tg = "ground";\n    return`, `    if (au && a.owner >= 0 && this.players[a.owner].ups.has(au.upgrade)) tg = "ground";\n    if (a.braced && a.data.stance.aa) tg = "ground";\n    return`);
rep(`    const aa = u.data.aa;\n    const au = u.data.aaUp;`, `    if (u.braced && u.data.stance.aa) return u.data.stance.aa;\n    const aa = u.data.aa;\n    const au = u.data.aaUp;`);
// --- per-unit tick: stance, bloom regen out of combat
rep(`    if (u.root_t > 0) u.root_t -= DT;\n    if (u.bar_t > 0) u.bar_t -= DT; `, `    if (u.data.stance) this.stance_think(u, u.data.stance);
    if (u.burn_cd > 0) u.burn_cd -= DT;
    if (FACTIONS.court.bloomRegen && u.data.faction === "court" && !u.air && u.hp < u.maxhp && this.tick - u.hit_tick > 150) {
      const bi = Math.floor(u.y / T) * W + Math.floor(u.x / T);
      if (0 <= bi && bi < W * H && this.bloom[bi] === u.owner + 1) u.hp = Math.min(u.maxhp, u.hp + FACTIONS.court.bloomRegen * DT);
    }
    if (u.root_t > 0) u.root_t -= DT;\n    if (u.bar_t > 0) u.bar_t -= DT; `);
rep(`    t.hp -= dmg;\n    t.last_by = src_owner;`, `    t.hp -= dmg;\n    t.hit_tick = this.tick;\n    t.last_by = src_owner;`);
// --- stance logic (automatic in the prototype: braces when something its braced gun can reach is near and it has no
// plain move order; stands up 2 s after the last such target, or at once on a move order)
rep(`  can_engage(u, t) {`, `  stance_think(u, st) {
    if (u.brace_t > 0) { u.brace_t -= DT; if (u.brace_t <= 0) { u.braced = !u.braced; u.brace_idle = 0; } return; }
    if ((this.tick + u.id) % 6) return;
    const o = u.order ? u.order.t : null;
    let want = false;
    if (RULES.noStance) want = false;
    else if (o !== "move" && o !== "follow" && o !== "board") {
      const R = ((st.aa ? st.aa.range : (u.data.range ?? 0) + (st.range ?? 0))) * T;
      let air = 0, gnd = 0;
      for (const e of this.query(u.x, u.y, R + 2 * T)) {
        if (!this.hostile(u.owner, e.owner) || e.dead || e.hidden || e.owner < 0 || !this.visible_to(u.owner, e)) continue;
        const d = this.edge_dist(u, e);
        if (st.aa) { if (e.air && d <= R) air++; else if (!e.air && !e.is_bld && d <= this.stat_range(u) + T) gnd++; }
        else if (!e.air && d <= R && d >= (st.minBrace ?? 0) * T) gnd++;
      }
      want = st.aa ? air > 0 && air >= gnd : gnd > 0;
    }
    if (want) u.brace_idle = 0; else u.brace_idle += 6 * DT;
    if (want && !u.braced) u.brace_t = st.deploy ?? 1.5;
    else if (!want && u.braced && (o === "move" || u.brace_idle > (st.linger ?? 2))) u.brace_t = st.undeploy ?? 1;
  },

  can_engage(u, t) {`);
// --- fire: slow on hit, burning ground, roots that strip armour
rep(`    const sh = a.data.shred;\n    if (truthy(sh) && !t.is_bld && t.owner >= 0) {`, `    const sl = w == null ? a.data.slow : null;
    if (sl && !t.is_bld && t.owner >= 0 && !t.air && !(sl.notHeavy && (t.data.tags ?? []).includes("heavy"))) { t.slow_t = Math.max(t.slow_t, sl.duration); t.slow_f = sl.factor ?? 0.6; }
    const bn = w == null ? a.data.burn : null;
    if (bn && a.burn_cd <= 0 && !t.air) {
      a.burn_cd = bn.every ?? 1;
      this.clouds.push({ x: t.x, y: t.y, r: bn.radius * T, t: bn.duration, dps: bn.dps * this.stat_dmg_mult(a), owner: a.owner, kind: "fire", ap: bn.ap ?? "full" });
    }
    const sh = a.data.shred;\n    if (truthy(sh) && !t.is_bld && t.owner >= 0) {`);
rep(`          e.root_t = spec.duration;\n          e.path = [];\n          e.path_goal = null;\n          if (e.air) {                  // dragged`,
    `          e.root_t = spec.duration;\n          if (spec.shred) { e.shred = Math.max(e.shred, spec.shred.armor); e.shred_t = spec.shred.duration; }\n          e.path = [];\n          e.path_goal = null;\n          if (e.air) {                  // dragged`);
// --- Bloom carried by a unit (the Behemoth's mossy back)
rep(`      const r = e.is_bld ? e.data.bloom : null;\n      if (!r || !e.done || e.dead) continue;`, `      const r = e.is_bld ? e.data.bloom : (e.data && e.data.walkBloom ? e.data.walkBloom : null);\n      if (!r || (e.is_bld && !e.done) || e.dead || e.hidden) continue;\n      if (!e.is_bld) e.bloom_r = r;`);
// --- upkeep (Warcraft III): income falls as supply used rises
rep(`          p.coal += u.carry * p.mult;\n          p.mined[0] += u.carry * p.mult;`, `          const uk = this.upkeep(p);\n          p.coal += u.carry * p.mult * uk;\n          p.mined[0] += u.carry * p.mult * uk;`);
rep(`          p.aether += u.carry * p.mult;\n          p.mined[1] += u.carry * p.mult;`, `          const uk = this.upkeep(p);\n          p.aether += u.carry * p.mult * uk;\n          p.mined[1] += u.carry * p.mult * uk;`);
rep(`  can_engage(u, t) {`, `  upkeep(p) {
    const uk = RULES.upkeep;
    if (RULES.inc && RULES.inc[p.faction]) return RULES.inc[p.faction];
    if (!uk) return 1;
    for (const [sup, f] of uk) if (p.used <= sup) return f;
    return uk[uk.length - 1][1];
  },

  can_engage(u, t) {`);
// --- relic income by rule (objective prototype)
// --- AI: the Concord's worker count (fault found by the games report)
rep(`    if (count(mine, e => e.kind === "hall") < 2) want = Math.min(want, 12 + 3 * Math.min(2, pumps.length));`,
    `    if (RULES.aiWorkers) want = Math.min(want, RULES.aiWorkers[0] * halls.length + 3 * pumps.length, RULES.aiWorkers[1]);\n    if (count(mine, e => e.kind === "hall") < 2) want = Math.min(want, 12 + 3 * Math.min(2, pumps.length));`);

// --- Stormcaller: a storm that builds (owner): spec.ramp = [[time, share of the damage], ...]
rep(`      this.projectiles.push({ t: spec.delay, tid: null, x: x, y: y, dmg: spec.dmg * this.stat_dmg_mult(u), extra: 0,
                              splash: spec.radius * T, owner: u.owner, w: "lightning", air: false,`, `      for (const [rt, rf] of (spec.ramp || [[spec.delay, 1]])) this.projectiles.push({ t: rt, tid: null, x: x, y: y, dmg: spec.dmg * rf * this.stat_dmg_mult(u), extra: 0,
                              splash: spec.radius * T, owner: u.owner, w: "lightning", air: false,`);

// --- targeting: what threatens the shooter first (owner). Armed non-workers that can hit this unit, then other
// armed units, then workers, then buildings. RULES.threat switches it on.
rep(`    const threat = (!e.is_bld && (e.data.dmg ?? 0) > 0) || (e.is_bld && e.data.dmg && e.done);
    const base = threat ? 0 : (!e.is_bld ? 300 : 900);`, `    let threat = (!e.is_bld && (e.data.dmg ?? 0) > 0) || (e.is_bld && e.data.dmg && e.done);
    let base = threat ? 0 : (!e.is_bld ? 300 : 900);
    if (RULES.threat) {
      const worker = !e.is_bld && (e.data.tags ?? []).includes("worker");
      const armed = threat || (!e.is_bld && (e.data.energy || e.data.heal));
      base = e.is_bld ? (threat && this.can_engage(e, u) ? 0 : 900) : worker ? 600 : !armed ? 300 : this.can_engage(e, u) || e.data.energy || e.data.heal ? 0 : 150;
    }`);
// --- an idle unit shot by something it cannot see walks away from the shot (owner)
rep(`    t.hp -= dmg;\n    t.hit_tick = this.tick;`, `    t.hp -= dmg;
    if (RULES.flee && attacker && attacker.id != null && !t.is_bld && !t.order && t.target == null && t.hp > 0 && (t.data.speed ?? 0) > 0 && this.tick - (t.flee_tick ?? -999) > 45
        && (!this.visible_to(t.owner, attacker) || !this.can_engage(t, attacker) || this.edge_dist(t, attacker) > this.stat_sight(t))) {
      const d = Math.hypot(t.x - attacker.x, t.y - attacker.y) || 1;
      t.flee_tick = this.tick;
      for (const f of [t].concat(RULES.flee > 1 ? this.query(t.x, t.y, 4 * T).filter((f) => f !== t && f.owner === t.owner && !f.is_bld && !f.dead && !f.order && f.target == null && (f.data.speed ?? 0) > 0) : [])) {
        f.flee_tick = this.tick;
        this.set_order(f, { t: "move", x: Math.max(2 * T, Math.min((W - 2) * T, f.x + (t.x - attacker.x) / d * 5 * T)), y: Math.max(2 * T, Math.min((H - 2) * T, f.y + (t.y - attacker.y) / d * 5 * T)) });
      }
    }
    t.hit_tick = this.tick;`);


fs.writeFileSync(path.join(OUT, "sim_bundle.js"), s);
fs.copyFileSync(path.join(SRC, "data.json"), path.join(OUT, "data.json"));
// the data patches used in docs/faction_design_v2.md, section 4
const PATCHES = {
 "base2": {
  "rules": {
   "plate": true
  },
  "upgrades": {
   "infWeapons": {
    "tiers": 3
   },
   "mechWeapons": {
    "tiers": 3
   },
   "feyWeapons": {
    "tiers": 3
   },
   "beastWeapons": {
    "tiers": 3
   }
  },
  "buildings": {
   "academy": {
    "research": [
     "infWeapons",
     "infArmor",
     "tonic",
     "longRifles",
     "greekFire",
     "proxFuses",
     "shapedCharges"
    ]
   },
   "glade": {
    "research": [
     "heartwoodBark",
     "patientHunter"
    ]
   }
  },
  "units": {
   "archer": {
    "empower": {
     "ap": null
    }
   }
  }
 },
 "aifix": {
  "rules": {
   "aiWorkers": [
    12,
    34
   ]
  }
 },
 "mech_flak": {
  "units": {
   "walker": {
    "stance": {
     "aa": {
      "dmg": 24,
      "range": 8,
      "cd": 0.45,
      "weapon": "autocannon"
     },
     "dmgMult": 0.5,
     "deploy": 1.5,
     "undeploy": 1,
     "linger": 2
    }
   }
  }
 },
 "mech_hull": {
  "units": {
   "ironclad": {
    "stance": {
     "range": 2,
     "armor": 3,
     "deploy": 1.5,
     "undeploy": 1,
     "linger": 2
    }
   }
  }
 },
 "mech_pintle": {
  "units": {
   "ironclad": {
    "aa": {
     "dmg": 8,
     "range": 5.5,
     "cd": 0.6,
     "weapon": "mg"
    }
   }
  }
 },
 "flame": {
  "units": {
   "flamer": {
    "burn": {
     "radius": 1.0,
     "duration": 4,
     "dps": 8,
     "every": 1.0,
     "ap": "full"
    }
   }
  }
 },
 "storm2": {
  "units": {
   "stormcaller": {
    "lightning": {
     "dmg": 48,
     "radius": 1.5,
     "ramp": [
      [
       0.4,
       0.15
      ],
      [
       1.0,
       0.15
      ],
      [
       1.6,
       0.2
      ],
      [
       2.2,
       0.2
      ],
      [
       2.8,
       0.3
      ]
     ]
    }
   }
  }
 },
 "rocket": {
  "units": {
   "rocketeer": {
    "range": 7.5,
    "speed": 2.5,
    "bonus": {
     "mech": 24,
     "heavy": 30,
     "structure": 24
    }
   }
  }
 },
 "snare": {
  "units": {
   "thornweaver": {
    "cost": [
     100,
     150
    ],
    "supply": 2,
    "energy": {
     "max": 200,
     "start": 100,
     "regen": 0.7
    },
    "roots": {
     "radius": 1.5,
     "energy": 75,
     "duration": 3,
     "shred": {
      "armor": 2,
      "duration": 8
     }
    },
    "blight": null
   }
  }
 },
 "snare2": {
  "units": {
   "thornweaver": {
    "cost": [
     100,
     150
    ],
    "supply": 2,
    "energy": {
     "max": 200,
     "start": 100,
     "regen": 0.7
    },
    "roots": {
     "radius": 2.5,
     "energy": 100,
     "duration": 4,
     "shred": {
      "armor": 2,
      "duration": 8
     }
    },
    "blight": null
   }
  }
 },
 "boar": {
  "units": {
   "boar": {
    "armor": 5
   }
  }
 },
 "spit": {
  "units": {
   "spitter": {
    "dmg": 10,
    "bonus": {
     "heavy": 8
    },
    "range": 5.5
   }
  }
 },
 "misc": {
  "units": {
   "spider": {
    "slow": {
     "duration": 1.5,
     "factor": 0.6
    }
   },
   "wolf": {
    "slow": {
     "duration": 1.5,
     "factor": 0.7,
     "notHeavy": true
    }
   },
   "stormcaller": {
    "cost": [
     100,
     100
    ]
   }
  },
  "rules": {
   "threat": true,
   "flee": 2
  }
 },
 "threat": {
  "rules": {
   "threat": true
  }
 },
 "heal": {
  "factions": {
   "court": {
    "bloomRegen": 3
   }
  },
  "units": {
   "oracle": {
    "cost": [
     50,
     75
    ],
    "energy": {
     "max": 200,
     "start": 100,
     "regen": 0.8
    },
    "bloomheal": {
     "energy": 50,
     "hps": 8,
     "duration": 10,
     "radius": 3
    }
   }
  }
 },
 "wave": {
  "buildings": {
   "hollow": {
    "brood": {
     "max": 4,
     "regen": 14
    }
   }
  },
  "upgrades": {
   "boarCharge": {
    "cost": [
     150,
     150
    ],
    "time": 90
   },
   "tonic": {
    "cost": [
     150,
     150
    ],
    "time": 90
   }
  },
  "factions": {
   "court": {
    "bloomRegen": 3
   }
  }
 },
 "upkeep": {
  "rules": {
   "upkeep": [
    [
     50,
     1
    ],
    [
     80,
     0.85
    ],
    [
     999,
     0.7
    ]
   ]
  }
 },
 "inc": {
  "rules": {
   "inc": {
    "concord": 1.35
   }
  }
 },
 "gyro_h": {
  "units": {
   "gyro": {
    "aaUp": {
     "bonus": {
      "heavy": 12
     }
    }
   }
  }
 }
};
for (const [k, v] of Object.entries(PATCHES)) fs.writeFileSync(path.join(OUT, "pt", k + ".json"), JSON.stringify(v));
console.log("scratch game written to " + OUT + " (" + Object.keys(PATCHES).length + " patches in pt/)");
