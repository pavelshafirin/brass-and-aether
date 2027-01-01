// Bridge crossing test: on every fixed map with bridges, a mixed group (riflemen, ironclads and a
// Landship, the widest body) is put down on one bank of each bridge and ordered across to the other bank and back.
// Reports, per bridge, how many made it and how long the last one took.
//   node dev/bridges.js            every map with bridges
//   node dev/bridges.js . CF IE    some maps (dir first)
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const args = process.argv.slice(2);
const dir = path.resolve(args[0] || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = 4242;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game, MAPS, FIXED_MAPS } = globalThis.SIM;
const T = GAME_DATA.tile, TICK = 30, BRIDGE = 6, WATER = 2;
const ids = args.length > 1 ? args.slice(1) : Object.keys(MAPS).filter((k) => MAPS[k].fixed && FIXED_MAPS[k] && (FIXED_MAPS[k].bridges || []).length);

function bridges(g, S) {
  // groups of joined bridge tiles: [{x, y, n}] (centre in tiles)
  const seen = new Uint8Array(S * S), out = [];
  for (let i = 0; i < S * S; i++) {
    if (seen[i] || g.terrain[i] !== BRIDGE) continue;
    const q = [i]; seen[i] = 1; let sx = 0, sy = 0;
    for (let h = 0; h < q.length; h++) {
      const j = q[h], x = j % S, y = (j / S) | 0; sx += x + 0.5; sy += y + 0.5;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (y + dy) * S + x + dx;
        if (x + dx >= 0 && y + dy >= 0 && x + dx < S && y + dy < S && !seen[k] && g.terrain[k] === BRIDGE) { seen[k] = 1; q.push(k); }
      }
    }
    out.push({ x: sx / q.length, y: sy / q.length, n: q.length });
  }
  return out;
}
// the way across: the direction in which the deck, walked both ways from its centre, ends on open ground soonest
function across(g, S, b) {
  let best = null;
  for (let a = 0; a < 180; a += 7.5) {
    const dx = Math.cos(a * Math.PI / 180), dy = Math.sin(a * Math.PI / 180), ends = [];
    for (const s of [1, -1]) {
      for (let r = 0; r < 40; r += 0.5) {
        const x = Math.floor(b.x + dx * s * r), y = Math.floor(b.y + dy * s * r);
        if (x < 0 || y < 0 || x >= S || y >= S) break;
        const t = g.terrain[y * S + x];
        if (t === WATER) break;
        if (t !== BRIDGE) { ends.push(r); break; }
      }
    }
    if (ends.length === 2 && (!best || ends[0] + ends[1] < best.len)) best = { dx, dy, len: ends[0] + ends[1], r1: ends[0], r2: ends[1] };
  }
  return best;
}
for (const id of ids) {
  const g = new Game([["A", false, "concord", 0], ["B", false, "court", 1]], () => {}, () => {}, 7, id);
  for (const e of [...g.ents.values()]) if (!e.is_res && (!e.is_bld || e.owner >= 2)) g.ents.delete(e.id);
  // (a co-op map's hostile seat goes, buildings and all, and its director with it: its tower posts by a bridge shot
  // members of the group, who then counted as left behind)
  g.coop = null;
  // (and with the director gone the ordinary rule would call the game over the moment the hostile seat has nothing
  // left, after which every order is refused: this is a walking test, nobody wins it)
  g.check_end = () => {};
  const S = MAPS[id].size, rows = [];
  for (const b of bridges(g, S)) {
    const w = across(g, S, b);
    if (!w) { rows.push(`  bridge at ${b.x.toFixed(0)},${b.y.toFixed(0)}: no way across found`); continue; }
    const res = [];
    for (const dir of [1, -1]) {
      // put the group down 7 tiles off the deck's end, send it 7 tiles past the other end
      const off = (r) => [(b.x + w.dx * dir * r) * T, (b.y + w.dy * dir * r) * T];
      const [fx, fy] = off(-(dir > 0 ? w.r2 : w.r1) - 7), [tx, ty] = off((dir > 0 ? w.r1 : w.r2) + 7);
      // each body on free ground of its own size, clear of the others (the biggest first, each at the free spot nearest
      // the start, on the start's own patch of ground), then a moment to settle: the test measures the crossing, not
      // big units dropped on the Riflemen's tiles untangling themselves
      const reg = g.local_region(fx, fy, 8), W = S, placed = [], made = new Map();
      for (const [kind, n] of [["landship", 1], ["ironclad", 3], ["rifleman", 12]]) for (let i = 0; i < n; i++) {
        const r = GAME_DATA.units[kind].radius * T, k = r >= 1.2 * T ? 3 : r >= 0.6 * T ? 2 : 1;
        let at = null;
        for (let rad = 0; rad < 8 * T && !at; rad += 4) {
          const steps = Math.max(1, Math.round(2 * Math.PI * rad / 4));
          for (let j = 0; j < steps && !at; j++) {
            const x = fx + Math.cos(2 * Math.PI * j / steps) * rad, y = fy + Math.sin(2 * Math.PI * j / steps) * rad;
            if (!reg.set.has(Math.floor(y / T) * W + Math.floor(x / T)) || !g.body_free(x, y, r, k)) continue;
            if (placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < p[2] + r + 4)) continue;
            at = [x, y];
          }
        }
        if (!at) throw new Error(`no room for ${kind} by the bridge at ${b.x},${b.y}`);
        placed.push([at[0], at[1], r]);
        (made.get(kind) || made.set(kind, []).get(kind)).push(g.spawn_unit(kind, 0, at[0], at[1]));
      }
      const us = [...made.get("rifleman"), ...made.get("ironclad"), ...made.get("landship")];
      for (let t = 0; t < TICK; t++) g.step();
      g.handle_cmd(0, { c: "move", ids: us.map((u) => u.id), x: tx, y: ty });
      let t = 0, last = -1;
      for (; t < 60 * TICK; t++) {
        g.step();
        if (us.every((u) => !u.order || Math.hypot(u.x - tx, u.y - ty) < 6 * T)) { last = t; break; }
      }
      const got = us.filter((u) => Math.hypot(u.x - tx, u.y - ty) < 8 * T).length;
      const ls = us[us.length - 1], lsOk = Math.hypot(ls.x - tx, ls.y - ty) < 8 * T;
      res.push(`${got}/${us.length} in ${last < 0 ? ">60" : (last / TICK).toFixed(1)}s${lsOk ? "" : " (Landship stuck)"}${us.some((u) => u.dead) ? ` (${us.filter((u) => u.dead).length} killed)` : ""}`);
      for (const u of us) g.ents.delete(u.id);
    }
    rows.push(`  bridge at ${b.x.toFixed(0)},${b.y.toFixed(0)} (${b.n} tiles, ${w.len.toFixed(0)} long): ${res.join("; back ")}`);
  }
  console.log(id + "\n" + rows.join("\n"));
}
