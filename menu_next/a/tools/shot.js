// Screenshots of the menu prototype from headless Firefox (dev/ffx.js), for working on it without a screen.
//   node menu_next/a/tools/shot.js [--seq "name=js;..." --dir out --settle ms] [--q query] [--out file.png] [--port 9481] [--size 1920x1080] [--eval js] [--wait ms]
"use strict";
const path = require("path");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const [w, h] = (o.size || "1920x1080").split("x").map(Number);
  const b = await launch({ port: +o.port || 9481, width: w, height: h });
  try {
    await b.goto((o.base || "http://localhost:8321/") + "menu_next/a/index.html" + (o.q ? "?" + o.q : ""));
    let st = null;
    for (let i = 0; i < 1200 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, boot: window.BOOT_MS } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    if (o.eval) console.log(JSON.stringify(await b.eval(o.eval)));
    if (o.wait) await b.wait(+o.wait);
    // --seq "name=js;name2=js2" --dir out: run each snippet, let the page settle, take a picture of each
    if (o.seq) for (const part of o.seq.split(';')) { const k = part.indexOf('='), name = part.slice(0, k), js = part.slice(k + 1);
      const r = await b.eval(js); if (r !== undefined && r !== null) console.log(name, JSON.stringify(r)); await b.wait(+o.settle || 2500); await b.shot(path.join(o.dir || '.', name + '.png')); console.log('wrote ' + name); }
    if (o.out) { await b.shot(o.out); console.log("wrote " + o.out + " boot " + Math.round(st.boot) + " ms"); }
    for (const l of b.logs) if (o.logs ? new RegExp(o.logs).test(l) : /error|warn/i.test(l)) console.log(l);
    const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
  } finally { await b.close(); }
})();
