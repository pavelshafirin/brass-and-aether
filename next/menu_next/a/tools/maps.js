// Writes menu_next/a/maps.json: every versus map's name, players, description and a 64 x 64 picture of its terrain
// (one letter a cell: g ground by level 0-2, w water, b bridge, f forest, r rock or cliff, l lava), starts, coal
// patches and vents, from the game's own map builder, for the menu's map picker. Run after a map changes:
//   node menu_next/a/tools/maps.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..", "..", "..");
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(root, "data.json"), "utf8"));
vm.runInThisContext(fs.readFileSync(path.join(root, "sim_bundle.js"), "utf8"));
const S = globalThis.SIM, out = [], N = 64;
for (const [id, m] of Object.entries(S.MAPS)) {
  if (m.coop || id === "TU") continue;
  const e = { id, name: m.name, players: m.players || 2, teams: !!m.teams, fixed: !!m.fixed, desc: m.desc || "", theme: S.map_theme(id, 0) };
  if (m.fixed) {
    const g = S.build_fixed_map(id), sz = m.size; let cells = "";
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = Math.floor((y + 0.5) / N * sz) * sz + Math.floor((x + 0.5) / N * sz), t = g.terrain[i];
      cells += t === 2 ? (e.theme === "volcanic" ? "l" : "w") : t === 6 ? "b" : t === 5 ? "f" : t === 1 || t === 3 ? "r" : String(Math.min(2, g.level[i]));
    }
    Object.assign(e, { size: sz, cells, starts: g.starts.map(([x, y]) => [+(x / sz).toFixed(3), +(y / sz).toFixed(3)]), res: g.res.map(([k, x, y, w, h]) => [k === "vent" ? 1 : 0, +((x + w / 2) / sz).toFixed(3), +((y + h / 2) / sz).toFixed(3)]) });
  }
  out.push(e);
}
fs.writeFileSync(path.join(__dirname, "..", "maps.json"), JSON.stringify(out));
console.log("wrote maps.json: " + out.map((m) => m.id + " " + m.theme).join(", "));
