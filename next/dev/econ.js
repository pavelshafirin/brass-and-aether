// Income bench: what N workers bring in per minute at a main base, for both factions, with nobody else playing.
//   node dev/econ.js [dir] [map]
// Concord: Engineers on the main's coal, then with a few on Aether Pumps. Court: Sprigs on the main's vents, then with
// a few on coal (Coal Roots grown). Workers are spawned by the hall and sent out, and three minutes are measured after
// one minute of settling in. Use it to judge worker payback, saturation and what an expansion is worth.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.resolve(process.argv[2] || path.join(__dirname, "..")), map = process.argv[3] || "CF";
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = 7;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const T = GAME_DATA.tile;

function run(fac, nMain, nOther) {
  const g = new Game([["A", false, fac, null], ["B", false, fac, null]], () => {}, () => {}, 7, map);
  g.check_end = () => {};
  const p = g.players[0];
  const hall = [...g.ents.values()].find((e) => e.owner === 0 && e.is_bld);
  const near = (e) => Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T;
  const ws = () => [...g.ents.values()].filter((e) => e.owner === 0 && !e.is_bld);
  const coal = [...g.ents.values()].filter((e) => e.kind === "coal" && near(e));
  const vents = [...g.ents.values()].filter((e) => e.kind === "vent" && near(e));
  const worker = GAME_DATA.factions[fac].worker;
  while (ws().length < nMain + nOther) g.spawn_unit(worker, 0, hall.x + (Math.random() - 0.5) * 60, hall.y + 3.2 * T);
  let other = [];
  if (fac === "concord") {
    const pumps = vents.map((v) => g.place_building("pump", 0, v.ox, v.oy, true));
    const all = ws();
    other = all.slice(0, nOther);
    g.assign_gather(all.slice(nOther), coal[0]);
    other.forEach((u, i) => g.assign_gather([u], pumps[i % pumps.length]));
  } else {
    hall.addon = true;                                   // Coal Roots
    const all = ws();
    other = all.slice(0, nOther);
    all.slice(nOther).forEach((u, i) => g.assign_gather([u], vents[i % vents.length]));
    if (other.length) g.assign_gather(other, coal[0]);
  }
  for (let t = 0; t < 60 * 30; t++) g.step();
  const m0 = p.mined.slice();
  for (let t = 0; t < 180 * 30; t++) g.step();
  return { coal: (p.mined[0] - m0[0]) / 3, aether: (p.mined[1] - m0[1]) / 3, patches: coal.length, vents: vents.length };
}

for (const fac of ["concord", "court"]) {
  const main = fac === "concord" ? "coal" : "vents", oth = fac === "concord" ? "pumps" : "coal";
  console.log(`\n${fac} on ${map}: workers on ${main} + on ${oth} -> income per minute (coal / aether), per worker`);
  for (const [a, b] of [[6, 0], [8, 0], [10, 0], [12, 0], [14, 0], [16, 0], [20, 0], [10, 2], [12, 3], [12, 4], [12, 6], [16, 4], [16, 6]]) {
    const r = run(fac, a, b);
    console.log(`  ${String(a).padStart(2)} + ${b}:  ${r.coal.toFixed(0).padStart(4)} / ${r.aether.toFixed(0).padStart(4)}   total ${(r.coal + r.aether).toFixed(0).padStart(4)}  = ${((r.coal + r.aether) / (a + b)).toFixed(1)} per worker   (${r.patches} coal patches, ${r.vents} vents at the main)`);
  }
}
