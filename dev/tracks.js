// Tracks in the snow (the tracks.js section of sim_bundle.js): plays a headless AI game on a snow map and checks,
// at every update a player is sent, that each track cell it gets is an enemy's mark on ground it sees at that moment,
// that every enemy mark it sees has been sent, and that a cell is resent only when it changed. Prints how many cells
// a player gets and how many bytes that adds to its snapshots.
//   node dev/tracks.js [dir] [map] [players] [minutes] [seed]      e.g. node dev/tracks.js . FB 4 8
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const a = process.argv.slice(2);
const dir = path.resolve(a[0] || path.join(__dirname, "..")), map = a[1] || "FB", n = Number(a[2] || 4), minutes = Number(a[3] || 8);
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = Number(a[4] || 7);
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game, AI, CourtAI } = globalThis.SIM;
const facs = ["concord", "court", "concord", "court", "concord", "court"];
const slots = [];
for (let i = 0; i < n; i++) slots.push(["AI" + i, true, facs[i], n === 4 ? (i < 2 ? 0 : 1) : null]);
const g = new Game(slots, () => {}, () => {}, Number(a[4] || 7), map);
g.ai = slots.map((s, i) => new (facs[i] === "court" ? CourtAI : AI)(g, i, "hard"));
if (!g.trk) { console.log(JSON.stringify({ map, error: "not a snow map: no tracks" })); process.exit(1); }
const tk = g.trk, ticks = minutes * 60 * 30;
let updates = 0, cells = 0, maxCells = 0, bytes = 0, bad = 0, missed = 0, resent = 0, marked = 0;
const lastSent = slots.map(() => new Map());
for (let t = 0; t < ticks && !g.over; t++) {
  g.step();
  if (g.tick % 2) continue;
  for (let p = 0; p < n; p++) {
    const tr = g.track_cells(p);
    if (tr === null && g.tick - tk.last[p] !== 0) continue;        // not this player's turn
    updates++;
    if (tr) {
      cells += tr.length / 2; maxCells = Math.max(maxCells, tr.length / 2); bytes += JSON.stringify(tr).length + 6;
      for (let k = 0; k < tr.length; k += 2) {
        const i = tr[k];
        // must be seen now, an enemy's, and not the same mark again
        if (g.vision[p][i] !== 1 || !g.hostile(p, tk.o[i])) { bad++; if (bad < 5) console.log("BAD", { p, i, vis: g.vision[p][i], o: tk.o[i] }); }
        if (lastSent[p].get(i) === tk.t[i]) resent++;
        lastSent[p].set(i, tk.t[i]);
      }
    }
    // everything an enemy marked that this player sees now has reached it
    for (const i of tk.live) {
      if (g.tick - tk.t[i] < 24 * 30 && g.vision[p][i] && g.hostile(p, tk.o[i]) && lastSent[p].get(i) !== tk.t[i]) missed++;
    }
  }
}
for (const i of tk.live) marked++;
const secs = g.tick / 30;
console.log(JSON.stringify({ map, n, minutes: +(secs / 60).toFixed(1), live_cells_at_end: marked, updates_per_player_s: +(updates / n / secs).toFixed(2),
  cells_per_player_s: +(cells / n / secs).toFixed(2), max_cells_in_one: maxCells, bytes_per_player_s: +(bytes / n / secs).toFixed(1),
  outside_vision_or_friendly: bad, resent, missed }));
process.exit(bad || missed || resent ? 1 : 0);
