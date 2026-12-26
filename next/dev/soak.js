// AI-vs-AI soak test: plays a whole game headless with computer players and reports time per tick, unit count and
// any NaN positions. A thrown error stops it with a stack trace.
//   node dev/soak.js [dir] [map] [players] [minutes] [seed] [--snap]     e.g. node dev/soak.js . TF 4 15 7
// --snap: also build the snapshot every other tick as the server does (outside the tick timing) and report its mean
// JSON size per player, and the share of it that is snow tracks (snap_B, tracks_B).
// Maps: see MAPS in sim_bundle.js (CF, IE, TF, HX, ...). Players 2, 4 (two teams of two) or up to 6 (free-for-all, on HX).
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const snapOpt = process.argv.includes("--snap");
const a = process.argv.slice(2).filter((x) => x !== "--snap");
const dir = path.resolve(a[0] || path.join(__dirname, "..")), map = a[1] || "CF", np = a[2] || "2", minutes = a[3] || "10", seedArg = a[4];
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = Number(seedArg || 99);
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const n = Number(np);
const facs = ["concord", "court", "concord", "court", "concord", "court"];      // (six seats: a free-for-all)
const slots = [];
for (let i = 0; i < n; i++) slots.push(["AI" + i, true, facs[i], n === 4 ? (i < 2 ? 0 : 1) : null]);
const g = new Game(slots, () => {}, () => {}, Number(seedArg || 99), map);
const { AI, CourtAI } = globalThis.SIM;
g.ai = slots.map((s, i) => new (facs[i] === "court" ? CourtAI : AI)(g, i, "hard"));
const ticks = Number(minutes) * 60 * 30;
let worst = 0, total = 0, maxUnits = 0, snapB = 0, trB = 0, snapN = 0;
const t0 = Date.now(), cpu0 = process.cpuUsage();
for (let t = 0; t < ticks; t++) {
  const a = process.hrtime.bigint();
  g.step();
  const ms = Number(process.hrtime.bigint() - a) / 1e6;
  total += ms; if (ms > worst) worst = ms;
  if (snapOpt && g.tick % 2 === 0) {
    const snap = g.snapshot(), base = JSON.stringify(snap).length;
    for (let i = 0; i < n; i++) {
      const tr = g.track_cells ? g.track_cells(i) : null;
      const b = tr ? JSON.stringify(tr).length + 6 : 0;
      snapB += base + b; trB += b; snapN++;
    }
  }
  if (t % 300 === 0) {
    let u = 0; for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.dead) u++;
    maxUnits = Math.max(maxUnits, u);
  }
  if (g.over || g.winner != null) break;
}
let nan = 0;
for (const e of g.ents.values()) if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) nan++;
const alive = g.players.map((p) => Math.round(p.killed || 0) + "/" + Math.round(p.lost || 0));
console.log(JSON.stringify({ map, n, ticks: g.tick, avg_ms: (total / g.tick).toFixed(3), cpu_ms: (process.cpuUsage(cpu0).user / 1000 / g.tick).toFixed(3), worst_ms: worst.toFixed(1), maxUnits, nan, ...(snapOpt ? { snap_B: Math.round(snapB / snapN), tracks_B: +(trB / snapN).toFixed(1) } : {}), killed_lost: alive, wall_s: ((Date.now() - t0) / 1000).toFixed(1) }));
