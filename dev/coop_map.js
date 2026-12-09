// Prints the co-op mission map as text with its rail lines, fortresses, outposts, posts and patrol beats, and checks
// it: no design errors from build_fixed_map, every rail tile on open ground or a bridge, every hostile building on
// flat open ground, every post by the line buildable, every fortress yard, outpost and post able to walk to both
// commanders' halls, and every patrol beat reachable from its fortress. On the siege map (CS) the lines are its roads
// (they may climb ramps onto higher ground), and each forward camp's and errand structure's site must be buildable.
//   node dev/coop_map.js [dir] [map id]        (default: this repo, CX)
// Legend: . ground (level 0), : level 1, ; level 2, # rock, ~ water, = bridge, ^ cliff, / ramp, f woods,
//         H hall site, v vent, c coal, S spire, = rail (shown as "+"), O hostile building, x fortress yard,
//         P a post's building site, r a patrol beat's point
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const a = process.argv.slice(2);
const dir = path.resolve(a[0] || path.join(__dirname, "..")), id = a[1] || "CX";
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game, MAPS, build_fixed_map } = globalThis.SIM;
const SIM_BLDS = globalThis.GAME_DATA.buildings;
const gm = build_fixed_map(id), S = MAPS[id].size;
const ch = new Array(S * S);
for (let i = 0; i < S * S; i++) {
  const t = gm.terrain[i], l = gm.level[i];
  ch[i] = t === 1 ? "#" : t === 2 ? "~" : t === 3 ? "^" : t === 4 ? "/" : t === 5 ? "f" : t === 6 ? "=" : l === 2 ? ";" : l === 1 ? ":" : ".";
}
for (const [k, ox, oy, w, h] of gm.res) for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) ch[y * S + x] = k === "vent" ? "v" : "c";
for (const [bx, by] of gm.bases) for (let y = Math.round(by - 2); y < by + 2; y++) for (let x = Math.round(bx - 2); x < bx + 2; x++) ch[y * S + x] = "H";
for (const [ox, oy] of gm.spires) for (let y = oy; y < oy + 2; y++) for (let x = ox; x < ox + 2; x++) ch[y * S + x] = "S";
const problems = gm.errors.slice();
// the mission itself: a game on the map (the director lays out the rails, outposts and spawn points)
let g = null;
try { g = new Game([["A", true, "concord"], ["B", true, "court"]], () => {}, () => {}, 1, id); } catch (e) { problems.push("game: " + (e && e.stack || e)); }
const co = g && g.coop;
if (co) {
  const info = co.map_info();
  for (const tr of info.tracks) {
    for (const [x, y] of tr.pts) {
      const tx = Math.floor(x / 32), ty = Math.floor(y / 32), t = gm.terrain[ty * S + tx];
      if (t !== 0 && t !== 6 && t !== 4) problems.push(`rail ${tr.name} crosses terrain ${t} at ${tx},${ty}`);
      else if (!".=+/".includes(ch[ty * S + tx]) && !(info.camps && ":;".includes(ch[ty * S + tx]))) problems.push(`rail ${tr.name} runs over '${ch[ty * S + tx]}' at ${tx},${ty}`);
      ch[ty * S + tx] = "+";
    }
  }
  // every hostile building on flat open ground (on a cliff or a ramp it would stand half over the edge, or shut
  // the way up), laid out at each level in turn, ending with the most: the fortresses have more towers at the harder ones)
  for (const lv of ["casual", "normal", "hard", "brutal"]) {
    co.set_level(lv);
    for (const e of g.ents.values()) if (e.is_bld && e.owner === co.foe) for (let y = e.oy; y < e.oy + e.h; y++) for (let x = e.ox; x < e.ox + e.w; x++) {
      if (gm.terrain[y * S + x] !== 0) problems.push(`${e.kind} at ${e.ox},${e.oy} (${lv}) stands on terrain ${gm.terrain[y * S + x]} at ${x},${y}`);
    }
  }
  for (const e of g.ents.values()) if (e.is_bld && e.owner === co.foe) for (let y = e.oy; y < e.oy + e.h; y++) for (let x = e.ox; x < e.ox + e.w; x++) {
    ch[y * S + x] = "O";
  }
  for (const st of info.sites) for (const [k, ox, oy] of st.blds) {
    if (!g.can_place(k, ox, oy, co.foe)) problems.push(`post ${k} at ${ox},${oy} cannot be built`);
    const s2 = SIM_BLDS[k].size;
    for (let y = oy; y < oy + s2; y++) for (let x = ox; x < ox + s2; x++) ch[y * S + x] = "P";
  }
  // (the siege: its forward camps' sites, and where its errands put up their structures)
  for (const st of info.camps || []) for (const [k, ox, oy] of st.blds) {
    if (!g.can_place(k, ox, oy, co.foe)) problems.push(`camp ${k} at ${ox},${oy} cannot be built`);
    for (let y = oy; y < oy + SIM_BLDS[k].size; y++) for (let x = ox; x < ox + SIM_BLDS[k].size; x++) ch[y * S + x] = "P";
  }
  for (const d of info.holds || []) {
    const [k, ox, oy] = d.bld;
    for (let y = oy; y < oy + SIM_BLDS[k].size; y++) for (let x = ox; x < ox + SIM_BLDS[k].size; x++) if (gm.terrain[y * S + x] !== 0) problems.push(`${k} at ${ox},${oy} stands on terrain ${gm.terrain[y * S + x]} at ${x},${y}`);
  }
  for (const rt of info.routes) for (const [x, y] of rt) ch[Math.floor(y / 32) * S + Math.floor(x / 32)] = "r";
  for (const [x, y] of info.spawns) ch[Math.floor(y) * S + Math.floor(x)] = "x";
  // each patrol beat from its fortress's yard, point to point
  info.fortresses.forEach((f, fi) => [0, 1].forEach((side) => {
    const rt = info.routes[fi * 2 + side];
    if (!rt) return;
    let [px, py] = f.yard;
    for (const [x, y] of rt) {
      const p = g.astar(Math.floor(px), Math.floor(py) + 1, Math.floor(x / 32), Math.floor(y / 32), 1e6);
      if (!p || !p.length) problems.push(`the ${f.name}'s patrol cannot walk from ${Math.round(px)},${Math.round(py)} to ${Math.round(x / 32)},${Math.round(y / 32)}`);
      px = x / 32; py = y / 32;
    }
  }));
  // walking distance from every spawn point and outpost to each hall
  const halls = [...g.ents.values()].filter((e) => e.is_bld && e.data.townhall);
  const from = info.spawns.map(([x, y]) => ["fortress yard", x * 32, y * 32]).concat(info.sites.map((st) => ["post", st.x * 32, st.y * 32])).concat((info.camps || []).map((st) => ["camp", st.x * 32, st.y * 32])).concat([...g.ents.values()].filter((e) => e.is_bld && e.owner === co.foe).map((e) => ["outpost " + e.kind, e.x, e.y + (e.h / 2 + 1) * 32]));
  for (const [nm, x, y] of from) for (const h of halls) {
    const p = g.astar(Math.floor(x / 32), Math.floor(y / 32), Math.floor(h.x / 32), Math.floor(h.y / 32) + 3, 1e6);
    if (!p || !p.length) problems.push(`${nm} at ${Math.round(x / 32)},${Math.round(y / 32)} cannot walk to the hall of player ${h.owner}`);
  }
}
const rows = [];
for (let y = 0; y < S; y++) rows.push(String(y).padStart(3) + " " + ch.slice(y * S, (y + 1) * S).join(""));
console.log("    " + Array.from({ length: S }, (_, x) => (x % 10 === 0 ? String(Math.floor(x / 10) % 10) : " ")).join(""));
console.log(rows.join("\n"));
console.log(problems.length ? "PROBLEMS:\n  " + [...new Set(problems)].join("\n  ") : "no problems");
