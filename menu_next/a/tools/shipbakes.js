// The menu's own models (the town's houses and works, the wood's small things) baked once here and shipped in baked/,
// so a player's first visit reads them instead of baking forty models in the browser (unpackworker.js 'load' falls back
// to them when IndexedDB has none). Opens the menu in headless Firefox with an empty bake store, waits until every kind
// is in, and writes each kept bake as baked/<key>.bin and the hash it was made from in baked/manifest.json. Run it again
// after editing any of those models (a bake whose hash no longer matches is ignored: the browser bakes it as before).
//   node menu_next/a/tools/shipbakes.js [--base http://127.0.0.1:8367/] [--port 9590]
//   --check: write nothing and open no browser; say which shipped bakes are stale (their hash is not the one the model
//        files on disk give now, computed here as the page computes it: rigs.js / unpackworker.js srcHash) and exit 1 if
//        any is, naming them. They went stale for several batches unnoticed, each first visit baking those models in the
//        browser. The hash names each file by its path below the repository's root, so it is the same at any origin and
//        under any sub-path; --base only matters to the shipping run
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), OUT = path.join(__dirname, "../baked");
const URL = BASE + "menu_next/a/index.html", ROOT = path.join(__dirname, "../../..");
// (the page's srcHash, over the files on disk: the model file and everything it imports, each named by its path below
// the repository's root, as the page names them: no origin, no sub-path. The URLs here are only for resolving imports)
const SITE = "http://site.invalid/", rel = (u) => u.slice(SITE.length);
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
function crawl(u, seen) { if (seen.has(u)) return; let t = ""; try { t = fs.readFileSync(path.join(ROOT, decodeURIComponent(new globalThis.URL(u).pathname)), "utf8"); } catch (e) { /* (the page reads a missing file as empty) */ }
  seen.set(u, t); const re = new RegExp(IMPORT.source, "g"); let m; while ((m = re.exec(t))) crawl(new globalThis.URL(m[1] || m[2], u).href, seen); }
function srcHash(url, ver) { const seen = new Map(); crawl(url, seen); let a = 2166136261, b = 5381; const s = "v" + ver + [...seen.keys()].sort().map((k) => rel(k) + seen.get(k)).join("");
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
if (process.argv.includes("--check")) {
  const man = JSON.parse(fs.readFileSync(path.join(OUT, "manifest.json"), "utf8"));
  const ver = +/BAKE_VERSION\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(ROOT, "view3d/rig.js"), "utf8"))[1];
  // (a bake's key does not say which file it came from: every model module the menu loads bakes from is a candidate,
  // and a bake is fresh when one of them hashes to what it was made from)
  const srcs = ["menu_next/a/models", "view3d/models"].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith(".js")).map((f) => SITE + d + "/" + f));
  const now = new Set(srcs.map((u) => srcHash(u, ver))), stale = [];
  for (const [k, v] of Object.entries(man)) { if (k.startsWith("_")) continue; const [h, key] = String(v).split("|"); if (key !== k || !now.has(h) || !fs.existsSync(path.join(OUT, k + ".bin"))) stale.push(k); }
  const n = Object.keys(man).filter((k) => !k.startsWith("_")).length;
  console.log(stale.length ? `${stale.length} of ${n} shipped bakes stale: ${stale.join(", ")}; run node menu_next/a/tools/shipbakes.js` : `${n} shipped bakes, all fresh`);
  process.exit(stale.length ? 1 : 0);
}
const DUMP = `new Promise((res) => { const r = indexedDB.open('ba-menu-bake', 1); r.onupgradeneeded = () => r.result.createObjectStore('kinds');
  r.onsuccess = () => { const out = {}, st = r.result.transaction('kinds', 'readonly').objectStore('kinds'), c = st.openCursor();
    c.onsuccess = () => { const q = c.result; if (!q) { res(out); return; } const b = new Uint8Array(q.value.bytes.buffer || q.value.bytes); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      out[q.key] = { h: q.value.h, b64: btoa(s) }; q.continue(); }; }; r.onerror = () => res({}); })`;
(async () => {
  const b = await launch({ port: PORT, width: 1280, height: 720 });
  try {
    await b.goto(URL);
    await b.eval("new Promise((res) => { const q = indexedDB.deleteDatabase('ba-menu-bake'); q.onsuccess = q.onerror = q.onblocked = () => res(1); })");
    await b.goto("about:blank"); await b.goto(URL + "?q=high");
    const t0 = Date.now(); let st = null;
    while (Date.now() - t0 < 600000) { await b.wait(1000); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); if (st) break; }
    if (!st || st.err) throw new Error("the menu did not come up: " + (st ? st.err : "timed out"));
    await b.eval("window.RIGS.settled ? window.RIGS.settled() : 1"); await b.wait(3000);
    const recs = await b.eval(DUMP);
    fs.mkdirSync(OUT, { recursive: true });
    for (const f of fs.readdirSync(OUT)) if (f.endsWith(".bin")) fs.unlinkSync(path.join(OUT, f));
    const man = {}; let bytes = 0;
    for (const [k, v] of Object.entries(recs).sort()) { const buf = Buffer.from(v.b64, "base64"); fs.writeFileSync(path.join(OUT, k + ".bin"), buf); man[k] = v.h; bytes += buf.length; }
    fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(man, null, 1) + "\n");
    console.log(`${Object.keys(man).length} bakes, ${(bytes / 1048576).toFixed(2)} MB, in ${OUT}`);
  } finally { await b.close(); }
})();
