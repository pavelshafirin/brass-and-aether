// The menu's own models (the town's houses and works, the wood's small things) baked once here and shipped in baked/,
// so a player's first visit reads them instead of baking forty models in the browser (unpackworker.js 'load' falls back
// to them when IndexedDB has none). Opens the menu in headless Firefox with an empty bake store, waits until every kind
// is in, and writes each kept bake as baked/<key>.bin and the hash it was made from in baked/manifest.json. Run it again
// after editing any of those models (a bake whose hash no longer matches is ignored: the browser bakes it as before).
//   node menu_next/a/tools/shipbakes.js [--base http://127.0.0.1:8367/] [--port 9590]
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), OUT = path.join(__dirname, "../baked");
const URL = BASE + "menu_next/a/index.html";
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
