// Pictures of every unit and building kind from its real 3D model, for the 3D view's interface (command card, queue,
// selection portrait, group tabs, the Field Manual): renders view3d/portraits.html in headless Firefox and writes
// hud/kinds_L.webp, hud/kinds_S.webp (the atlases: colour cells above, team-paint cells below) and hud/kinds.json
// (the layout and each kind's source hash). hud/kinds.js draws from them.
//   node dev/portraits.js [--only walker,heartgrove] [--port 9441] [--base http://localhost:8311/]
//     --only re-renders those kinds and keeps every other kind's cell from the files already there.
//   node dev/portraits.js --check: renders nothing; lists the kinds whose picture was made from sources that have
//     changed since (a model, its rig or parts, kit.js, the baking half of rig.js, or the portrait page itself), or that
//     have no picture (exit 1 if any). Run it after merging model work, then regenerate with --only (or everything).
//   node dev/portraits.js --truth rrggbb --only walker --out dir: also writes the kind rendered for real in that team
//     colour (dir/<kind>-truth.png), to set beside the tinted picture.
// Needs the repository served over HTTP at --base (python3 -m http.server).
"use strict";
const fs = require("fs"), path = require("path");
const { launch } = require("./ffx.js");
const ROOT = path.join(__dirname, ".."), HUD = path.join(ROOT, "hud");
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { if (a[i] === "--check") { o.check = true; continue; } o[a[i].slice(2)] = a[i + 1]; i++; }
  const base = o.base || "http://localhost:8311/";
  const idxPath = path.join(HUD, "kinds.json"), old = fs.existsSync(idxPath) ? JSON.parse(fs.readFileSync(idxPath, "utf8")) : null;
  const b = await launch({ port: +(o.port || 9441), width: 400, height: 300 });
  const run = async (qs, secs) => {
    await b.goto(base + "view3d/portraits.html" + qs);
    let st = null;
    const t0 = Date.now();
    while (!st && Date.now() - t0 < secs * 1000) { await b.wait(500); st = await b.eval("window.ERR ? { err: window.ERR } : window.DONE ? 1 : null"); }
    if (!st) throw new Error("timed out");
    if (st.err) throw new Error(st.err);
  };
  try {
    if (o.check) {
      await run("?check" + (o.only ? "&only=" + o.only : ""), 300);
      const h = await b.eval("window.OUT.hashes"), stale = [];
      for (const [k, want] of Object.entries(h)) { const have = old && old.hash[k]; if (have !== want) stale.push(k); console.log((have === want ? "fresh " : "STALE ") + k.padEnd(16) + (have ? have + (have === want ? "" : " -> " + want) : "no picture")); }
      console.log(Object.keys(h).length + " kinds: " + (Object.keys(h).length - stale.length) + " fresh, " + stale.length + " stale" + (stale.length ? "  (node dev/portraits.js --only " + stale.join(",") + ")" : ""));
      process.exitCode = stale.length ? 1 : 0;
      return;
    }
    // (--only: render all the same layout, then keep the old cells of the kinds not asked for)
    await run("?" + (o.only ? "only=" + o.only : "") + (o.truth ? "&team=" + o.truth : "") + (o.raw ? "&raw" : ""), 1500);
    const R = await b.eval("(() => { const O = window.OUT; return { v: O.v, cols: O.cols, rows: O.rows, L: O.L, S: O.S, kinds: O.kinds, hashes: O.hashes, info: O.info, total: O.total }; })()");
    for (const [k, i] of Object.entries(R.info)) console.log(k.padEnd(16) + String(i.ms).padStart(6) + " ms   outline " + String(i.px).padStart(4) + " px" + (i.clipped ? "   CLIPPED at the render's edge" : "") + "   " + i.bw + "x" + i.bh + " core " + i.core + "   " + i.src);
    if (o.truth) {
      const out = o.out || "."; fs.mkdirSync(out, { recursive: true });
      for (const k of await b.eval("Object.keys(window.OUT.truth)")) { const u = await b.eval("window.OUT.truth[" + JSON.stringify(k) + "]"); if (u) { fs.writeFileSync(path.join(out, k + "-truth.png"), Buffer.from(u.split(",")[1], "base64")); console.log("wrote " + path.join(out, k + "-truth.png")); } }
      return;   // (a comparison only: the atlases are left as they are)
    }
    const L = await b.eval("window.OUT.atlasL"), S = await b.eval("window.OUT.atlasS");
    const ext = L.startsWith("data:image/webp") ? "webp" : "png";
    if (o.only) {
      // merge into the existing atlases: the page draws them in hud/kinds.js's layout
      if (!old) throw new Error("--only needs the full atlases first (run without --only)");
      const merged = await b.eval(`(async () => {
        const load = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
        const old = ${JSON.stringify(old)}, R = window.OUT, out = {};
        const all = Object.assign({}, old.kinds); let n = Object.keys(all).length;
        for (const k of Object.keys(R.kinds)) if (!(k in all)) all[k] = n++;
        const rows = Math.ceil(n / old.cols);
        for (const [which, cell] of [["L", old.L], ["S", old.S]]) {
          const prev = await load("../hud/kinds_" + which + "." + old.ext + "?" + Date.now()), now = await load(R["atlas" + which]);
          const c = document.createElement("canvas"); c.width = old.cols * cell; c.height = rows * cell * 2; const x = c.getContext("2d");
          x.fillStyle = "#000"; x.fillRect(0, rows * cell, c.width, rows * cell);
          for (const [k, i] of Object.entries(all)) {
            const fresh = k in R.kinds, si = fresh ? R.kinds[k] : old.kinds[k], src = fresh ? now : prev, srows = fresh ? R.rows : old.rows, scols = fresh ? R.cols : old.cols;
            const sx = (si % scols) * cell, sy = Math.floor(si / scols) * cell, dx = (i % old.cols) * cell, dy = Math.floor(i / old.cols) * cell;
            x.drawImage(src, sx, sy, cell, cell, dx, dy, cell, cell);
            x.drawImage(src, sx, (srows + Math.floor(si / scols)) * cell, cell, cell, dx, (rows + Math.floor(i / old.cols)) * cell, cell, cell);
          }
          const w = c.toDataURL("image/webp", 0.9); out[which] = w.startsWith("data:image/webp") ? w : c.toDataURL("image/png");
        }
        return { L: out.L, S: out.S, kinds: all, rows };
      })()`);
      // (a drawImage of a lossy cell re-encodes it once more: a small loss in the kept cells, acceptable for a refresh;
      // the full run without --only writes every cell fresh)
      Object.assign(R, { kinds: merged.kinds, rows: merged.rows, cols: old.cols });
      R.hashes = Object.assign({}, old.hash, R.hashes);
      write(merged.L, merged.S, R, ext);
    } else write(L, S, R, ext);
    console.log((o.only ? o.only.split(",").length : Object.keys(R.kinds).length) + " kinds rendered in " + R.total + " ms");
  } finally { await b.close(); }
  function write(L, S, R, ext) {
    let bytes = 0;
    for (const [n, u] of [["L", L], ["S", S]]) { const buf = Buffer.from(u.split(",")[1], "base64"); fs.writeFileSync(path.join(HUD, "kinds_" + n + "." + ext), buf); bytes += buf.length; console.log("wrote hud/kinds_" + n + "." + ext + "  " + (buf.length / 1024).toFixed(0) + " KB"); }
    // (stamp: the page asks for the atlases with it, so a browser never keeps an old pair)
    const idx = { v: R.v, stamp: Date.now().toString(36), ext, cols: R.cols, rows: R.rows, L: R.L, S: R.S, kinds: R.kinds, hash: R.hashes };
    fs.writeFileSync(idxPath, JSON.stringify(idx) + "\n");
    console.log("wrote hud/kinds.json; atlases " + (bytes / 1024).toFixed(0) + " KB in all");
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
