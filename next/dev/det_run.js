// The game-running half of dev/det.js, loaded both by Node (after sim_bundle.js, through vm) and by dev/det_worker.js
// in a browser's Web Worker, so V8 and SpiderMonkey run exactly the same code. DET.run(spec, opt) builds a game with
// SIM.make_game from its settings and steps it, recording the state hash; see dev/det.js for the options.
"use strict";
(function (root) {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  // opt: ticks; every (hash each n ticks); snap (take the page's snapshot each n ticks, 0 never: snapshots must not
  // change the game); from / to (record every tick's hash between them, to find the first that differs); parts
  // (ticks to record hash_parts at); dump ({tick: [ids or null/"ai"/"coop"]}: dump_state at those ticks);
  // save (a tick: serialize the game there, as JSON text in out.saved, with the time it took); load (such a text:
  // start from it instead of building the game; ticks still counts from the start of the game)
  function run(spec, opt) {
    const SIM = root.SIM;
    let g;
    const out0 = {};
    if (opt.load) {
      const a = now();
      g = SIM.Game.deserialize(JSON.parse(opt.load), () => {}, () => {});
      out0.load_ms = now() - a;
      out0.loaded_hash = g.hash();
    } else g = SIM.make_game(spec, () => {}, () => {});
    const out = Object.assign({ hashes: [], fine: [], parts: {}, dumps: {}, ms: 0, hash_ms: 0, ticks: 0, over: false, units: 0 }, out0);
    const every = opt.every || 1, snap = opt.snap || 0, np = g.players.length;
    const want_parts = new Set(opt.parts || []), dumps = opt.dump || {};
    const look = (t) => {
      if (want_parts.has(t)) out.parts[t] = g.hash_parts();
      if (dumps[t]) out.dumps[t] = dumps[t].map((id) => [id, g.dump_state(id)]);
    };
    look(g.tick);
    for (let t = g.tick + 1; t <= opt.ticks; t++) {
      const a = now();
      g.step();
      const b = now();
      out.ms += b - a;
      if (snap && g.tick % snap === 0) {
        g.snapshot();
        for (let i = 0; i < np; i++) g.track_cells(i);
      }
      if (g.tick % every === 0 || g.over) {
        const c = now();
        out.hashes.push([g.tick, g.hash()]);
        out.hash_ms += now() - c;
      }
      if (opt.from != null && g.tick >= opt.from && g.tick <= opt.to) out.fine.push([g.tick, g.hash()]);
      look(g.tick);
      if (opt.save === g.tick) {
        const a = now(), blob = g.serialize(), b = now(), txt = JSON.stringify(blob);
        out.save_ms = b - a; out.json_ms = now() - b; out.saved = txt; out.saved_hash = g.hash();
      }
      if (t % 600 === 0) { let u = 0; for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.dead) u++; out.units = Math.max(out.units, u); }
      if (g.over) { out.over = true; break; }
    }
    out.ticks = g.tick;
    out.final = g.hash();
    return out;
  }
  root.DET = { run };
})(typeof self !== "undefined" ? self : globalThis);
