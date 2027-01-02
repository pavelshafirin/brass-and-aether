// The Codex's table of its kinds' silhouettes (codexfits.js, read by muster.js tableFit): every Concord and Court kind
// opened in the Codex in one headless Firefox (dev/ffx.js) at the owner's window, its model loaded and its painted layers
// in, and its silhouette measured at its bearing as the Codex frames it (muster.sil), in the scene's units about its
// middle. With it the Codex frames a kind the moment it is picked, before its model has come, where it will stay (owner's
// note 193). Each entry carries a stamp of what it was measured from (the kind's baked model, or its data for a stand-in,
// and its lot and view in layout.js), so --check fails when a model or a lot changed and the table is stale.
//   node menu_next/a/tools/codexfits.js [--base http://127.0.0.1:8540/] [--port 9670] [--size 2560x1440] [--kinds a,b]
//   node menu_next/a/tools/codexfits.js --check
// --version n: the entries measured by a new rule (muster.js silEntry), every kind measured again and the table's
// FIT_VERSION set to n, so an entry of the old rule is never taken for current
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; if (v === undefined || v.startsWith("--")) o[a[i].slice(2)] = true; else { o[a[i].slice(2)] = v; i++; } }
const ROOT = path.join(__dirname, "..", "..", ".."), OUT = path.join(__dirname, "..", "codexfits.js");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data.json"), "utf8"));

// what an entry was measured from: the kind's baked model (or its data, for a stand-in) and its lot and view
// (kinds left to the live measure, muster.js fitAt: none. The Thornspear was, its entry thought wrong when dev/codexstage.js
// gave it 0.53 of the open part's height against 0.68 live; the entry was right, and the check had caught it lowering its
// spear across its body, which its idle does for an eighth of the time, in two of its five measures)
const LIVE = new Set([]);
const SHOWN = (() => { const t = fs.readFileSync(path.join(__dirname, "..", "muster.js"), "utf8"), lit = (name) => { const m = new RegExp("const " + name + " = (\\{[^}]*\\});").exec(t); return m ? Function("return " + m[1])() : {}; };
  return { clip: lit("SHOW_CLIP"), turn: lit("TURN") }; })();
// (the stamp: what the kind's framing depends on, its own and nothing shared. Its model's source, view3d/models/<id>.js,
// and every module that source reaches that no other Codex kind's does (its own rig or art file), whole-line comments
// left out as the bakery leaves them out; a stand-in's data; its lot and view in layout.js; and how muster.js shows it.
// Not the baked .bin, which was the stamp before: the bakery's hash covers kit.js and rig.js, so a change to either, or
// to a part shared by all the figures, rebaked every kind and made all 62 entries stale at once though hardly any
// outline had moved (staging, 1 Jan). A shared part that does move an outline is caught in the page, muster.js
// TABLE_OK, and by regenerating the table after such a change)
const V3D = path.join(ROOT, "view3d");
const clean = (f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
function reach(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file) || !file.startsWith(V3D) || file.includes(path.sep + "lib" + path.sep)) return seen;
  seen.add(file);
  for (const m of fs.readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) reach(path.resolve(path.dirname(file), m[1]), seen);
  return seen;
}
async function stamps() {
  const { ANCHORS } = await import(path.join(__dirname, "..", "layout.js"));
  const out = {}, kinds = [...Object.entries(DATA.units), ...Object.entries(DATA.buildings)].filter(([id, d]) => (d.faction === "concord" || d.faction === "court") && !LIVE.has(id));
  const files = {}, users = new Map();
  for (const [id] of kinds) { const m = path.join(V3D, "models", id + ".js"); files[id] = fs.existsSync(m) ? [...reach(m)] : null;
    for (const f of files[id] || []) users.set(f, (users.get(f) || 0) + 1); }
  for (const [id, d] of kinds) {
    const A = ANCHORS[id] || null, h = crypto.createHash("sha1");
    if (files[id]) for (const f of files[id].filter((f, i) => i === 0 || users.get(f) === 1).sort()) h.update(path.relative(ROOT, f) + "\n" + clean(f));
    else h.update("stand-in " + JSON.stringify([d.size, d.radius, d.tags]));
    h.update(JSON.stringify(A && [A.x, A.z, A.yaw, A.az, A.el, A.lens, A.fill, A.fly]));
    // (and how muster.js shows it, where it says: the clip it stands in and its turn to the camera; the Veilblade's
    // entry stayed current when she was put in her ready)
    if (SHOWN.clip[id] != null || SHOWN.turn[id] != null) h.update(JSON.stringify(["shown", SHOWN.clip[id] ?? null, SHOWN.turn[id] ?? null]));
    out[id] = h.digest("hex").slice(0, 12);
  }
  if (o.files) for (const [id] of kinds) console.log(id.padEnd(12), files[id] ? files[id].filter((f, i) => i === 0 || users.get(f) === 1).map((f) => path.relative(V3D, f)).join(" ") : "(stand-in)");
  return out;
}
const readTable = () => { if (!fs.existsSync(OUT)) return { v: 0, fits: {} }; const t = fs.readFileSync(OUT, "utf8");
  const v = +(/FIT_VERSION = (\d+)/.exec(t) || [0, 0])[1], m = /export const FITS = (\{[\s\S]*\});/.exec(t); return { v, fits: m ? JSON.parse(m[1]) : {} }; };

(async () => {
  const st = await stamps(), tab = readTable(), T0 = Date.now();
  // (--stamps: each kind's stamp as it is now, for comparing two trees)
  if (o.stamps) { console.log(JSON.stringify(st)); return; }
  if (o.check) {
    // (stale: its model or its lot changed since it was measured, or it was measured by an older rule (FIT_VERSION); the
    // page still behaves with a stale entry, muster.js frame: it measures the kind live and bends the camera's move to it)
    const bad = [], why = {};
    for (const [id, s] of Object.entries(st)) { const e = tab.fits[id]; const w = !e ? "missing" : e.stamp !== s ? "model, lot or how it is shown changed" : e.v !== tab.v ? "measured by an older rule" : null; if (w) { bad.push(id); (why[w] = why[w] || []).push(id); } }
    console.log(`codex fits: ${Object.keys(st).length - bad.length} of ${Object.keys(st).length} kinds measured and current` + (bad.length ? ": " + Object.entries(why).map(([w, l]) => `${w}: ${l.join(", ")}`).join("; ") : ""));
    if (bad.length) console.log(`fix (a web server on the repository's root at --base; about ${Math.ceil(bad.length * 2 / 60)} min): node menu_next/a/tools/codexfits.js --base http://127.0.0.1:8540/ --port 9670` + (bad.length < Object.keys(st).length ? ` --kinds ${bad.join(",")}` : ""));
    process.exitCode = bad.length ? 1 : 0; return;
  }
  const { launch } = require(path.join(ROOT, "dev", "ffx.js"));
  const BASE = o.base || "http://127.0.0.1:8540/", [W, H] = (o.size || "2560x1440").split("x").map(Number);
  const NV = o.version ? +o.version : null;
  if (NV && o.kinds) { console.log("--version measures every kind: leave out --kinds"); process.exitCode = 2; return; }
  const ids = o.kinds ? o.kinds.split(",") : Object.keys(st);
  const b = await launch({ port: +o.port || 9670, width: W, height: H });
  const fits = Object.assign({}, tab.fits), fail = []; for (const k of LIVE) delete fits[k];
  try {
    await b.goto(BASE + "menu_next/a/index.html?time=day&motion=reduced");
    let up = null; for (let i = 0; i < 2400 && !(up && up.live); i++) { await b.wait(250); up = await b.eval("window.ERR ? { err: window.ERR } : { live: document.body.classList.contains('live') && !!window.MUSTER }"); if (up.err) break; }
    if (!up || !up.live) { console.log("PAGE ERROR:", up && up.err || "the scene never came up"); process.exitCode = 2; return; }
    const FV = await b.eval("import('/menu_next/a/codexfits.js').then((m) => m.FIT_VERSION)");
    for (const id of ids) {
      if (!st[id]) { fail.push(id + ": not a Concord or Court kind"); continue; }
      await b.eval(`(UI.setSide('${DATA.units[id] ? DATA.units[id].faction : DATA.buildings[id].faction}'), UI.codexOpen('${id}'), 1)`);
      // (its model in, and every painted layer on the page: measured before them a kind's cut-outs are missing)
      let ok = false; for (let i = 0; i < 240 && !ok; i++) { await b.wait(250); ok = await b.eval(`import('/view3d/rig.js').then((R) => MUSTER.ready('${id}') && R.detailReady())`); }
      if (!ok) { fail.push(id + ": its model or its layers never came"); continue; }
      await b.wait(400);
      const e = await b.eval(`MUSTER.sil('${id}')`);
      if (!e) { fail.push(id + ": no silhouette"); continue; }
      e.v = NV || FV; e.stamp = st[id]; fits[id] = e;
      const t = await b.eval(`(() => { const f = MUSTER.tableFit('${id}'); return f ? f.d : null; })()`);
      console.log(`${id.padEnd(12)} live d ${e.live.d.toFixed(3)}  table d ${t == null ? "(not used: bearing or version)" : t.toFixed(3) + "  " + ((t / e.live.d - 1) * 100).toFixed(1) + "%"}${e.noAct ? "  (no action)" : ""}`);
    }
    for (const l of b.logs) if (/error/i.test(l)) console.log("console: " + l.slice(0, 200));
  } finally { await b.close(); }
  const keys = Object.keys(fits).sort();
  const body = keys.map((k) => { const e = Object.assign({}, fits[k]); delete e.live; return "  " + JSON.stringify(k) + ": " + JSON.stringify(e); }).join(",\n");
  fs.writeFileSync(OUT, "// The Codex's kinds measured at their bearings, in the scene's units about each one's middle: made by\n" +
    "// tools/codexfits.js at " + W + "x" + H + ", do not edit (muster.js tableFit; --check says when a model or a lot changed).\n" +
    "export const FIT_VERSION = " + (NV || tab.v || 1) + ";\nexport const FITS = {\n" + body + "\n};\n");
  console.log(`wrote ${OUT}: ${keys.length} kinds, ${ids.length} measured in ${((Date.now() - T0) / 1000).toFixed(0)} s` + (fail.length ? `; FAILED ${fail.join("; ")}` : ""));
  if (fail.length) process.exitCode = 1;
})();
