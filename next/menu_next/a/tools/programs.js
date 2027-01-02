// The kit's big shader programs, as the menu's scene compiles them, shipped in baked/programs-<quality>.json: boot.js
// hands them to warmworker.js, which compiles them on a canvas of its own while the scene is built, so the page's own
// compile of each later finds it done (two to six seconds each on a first visit otherwise, the page frozen meanwhile).
// Opens the menu at each quality with ?links (linkwatch.js) and keeps the sources of every program of the kit's
// materials (cache key 'ba-rig', their shadow casters' too). Run it again after a change to the kit's shaders (view3d/rig.js, kit.js), to three.js,
// to the menu's lights or to how it patches the kit's materials (main.js patchRig); --check says whether they still match.
//   node menu_next/a/tools/programs.js [--base http://127.0.0.1:8367/] [--port 9590] [--q high,medium,low] [--check]
"use strict";
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const { launch, crashExit } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), OUT = path.join(__dirname, "../baked"), CHECK = process.argv.includes("--check");
const hash = (s) => crypto.createHash("sha1").update(s.vs + "\n--\n" + s.fs).digest("hex").slice(0, 12);
(async () => {
  const b = await launch({ port: PORT, width: 1280, height: 720 });
  let bad = 0;
  b.onCrash(crashExit);       // (a crashed test browser: the line "TEST BROWSER CRASHED ...", exit code 75, see dev/ffx.js)
  try {
    for (const q of arg("q", "high,medium,low").split(",")) {
      await b.goto(BASE + `menu_next/a/index.html?q=${q}&links=1&nowarm=1&motion=reduced`);
      let st = null; const t0 = Date.now();
      while (Date.now() - t0 < 600000) { await b.wait(1000); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); if (st) break; }
      if (!st || st.err) throw new Error(q + ": the menu did not come up: " + (st ? st.err : "timed out"));
      const progs = (await b.eval("LINKSRC(0, STAGE.renderer, /ba-rig/)")).filter((p) => p.vs && p.fs);
      const file = path.join(OUT, `programs-${q}.json`);
      if (CHECK) {
        const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).programs : [];
        const have = new Set(old.map(hash)), now = progs.map(hash), miss = progs.filter((p, i) => !have.has(now[i]));
        console.log(`${q}: ${progs.length} programs, ${miss.length ? miss.length + " not shipped (" + miss.map((p) => p.name).join(", ") + "): run tools/programs.js" : "all shipped"}`);
        bad += miss.length;
      } else {
        fs.writeFileSync(file, JSON.stringify({ q, made: new Date().toISOString().slice(0, 10), programs: progs.map((p) => ({ name: p.name, vs: p.vs, fs: p.fs })) }));
        console.log(`${file}: ${progs.length} programs (${progs.map((p) => p.name).join(", ")}), ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
      }
    }
  } finally { await b.close(); }
  if (bad) process.exitCode = 1;
})();
