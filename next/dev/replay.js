// Re-runs a saved replay (the game's settings and every turn's commands: "Save Replay" in the game's menu or on its
// end screen, or the report saved after a desync) headless, and checks that the game comes out as recorded: the
// same hash at the same tick. A replay is the best bug report: it brings back the whole game exactly.
//   node dev/replay.js file.json [--dir path] [--until tick] [--dump id,id]
//   --until: stop at that tick and print a summary of the state there; --dump: print those entities' fields then
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const file = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));
if (!file) { console.error("usage: node dev/replay.js file.json [--dir path] [--until tick] [--dump id,id]"); process.exit(2); }
const DIR = path.resolve(opt("dir", path.join(__dirname, "..")));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(DIR, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
let rp = JSON.parse(fs.readFileSync(file, "utf8"));
if (rp.replay && rp.kind === "desync") {           // a desync report carries the replay of its side
  console.log(`a desync report (${rp.side}'s side): the games parted at tick ${rp.tick}; host hash ${rp.host_hash}` + (rp.guest_hash != null ? `, guest ${rp.guest_hash}` : ""));
  rp = rp.replay;
}
if (!rp || rp.v !== 1 || !rp.spec) { console.error("not a replay"); process.exit(2); }
const until = Number(opt("until", rp.ticks));
const turns = new Map(rp.log.map(([k, list]) => [k, list]));
const t0 = Date.now();
const g = globalThis.SIM.make_game(rp.spec, () => {}, () => {});
const slots = rp.spec.slots.map((s) => `${s.name} (${s.faction}${s.ai ? ", " + (s.level || "normal") + " AI" : ""})`).join(", ");
console.log(`map ${rp.spec.map}${rp.spec.coop ? " co-op " + rp.spec.coop : ""}${rp.spec.tutorial ? " tutorial" : ""}: ${slots}; ${rp.log.length} turns with commands, ${rp.ticks} ticks recorded`);
while (g.tick < until) g.step_turn(turns.get(g.tick + 1) || []);
const h = g.hash();
console.log(`played to tick ${g.tick} (${(g.tick / 30 / 60).toFixed(1)} min) in ${((Date.now() - t0) / 1000).toFixed(1)} s; hash ${h}` + (g.over ? "; the game is over" : ""));
if (opt("dump", null)) for (const id of opt("dump").split(",")) console.log(id, JSON.stringify(g.dump_state(id === "game" ? null : /^\d+$/.test(id) ? Number(id) : id), null, 1));
if (until === rp.ticks && rp.hash != null) {
  const ok = h === rp.hash;
  console.log(ok ? "replay: the game came out exactly as recorded" : `replay: DIFFERENT from the recording (recorded hash ${rp.hash})`);
  process.exit(ok ? 0 : 1);
}
