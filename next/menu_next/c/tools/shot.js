// Stills of the muster scene (tools/scene.html) or of the whole menu (index.html) from headless Firefox.
//   node menu_next/c/tools/shot.js scene --f concord --p home --t 14 --out f.png [--q high] [--port 9491] [--eval js]
//   node menu_next/c/tools/shot.js bench --f concord --p home
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
(async () => {
  const a = process.argv.slice(2), mode = a[0] || "scene", o = {};
  for (let i = 1; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const base = o.base || "http://localhost:8323/", [w, h] = (o.size || "1920x1080").split("x").map(Number);
  const b = await launch({ port: +o.port || 9491, width: w, height: h });
  try {
    if (mode === "menu") {
      // the whole menu: --shots f:page[:codexIndex],...  (each shot: the side, the page, then the clock run on 8 s)
      await b.goto(base + "menu_next/c/index.html?film=1&q=" + (o.q || "high") + (o.still ? "&still=1" : ""));
      let st = null;
      for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.MENU && window.MENU.ready ? 1 : null"); }
      if (o.eval) console.log(JSON.stringify(await b.eval(o.eval)));
      let t = +(o.t || 14);
      for (const sh of (o.shots || "concord:home").split(",")) {
        const [f, p, ci] = sh.split(":");
        await b.eval(`(() => { MENU.frame(${t}); if (document.documentElement.dataset.faction !== '${f}') MENU.side('${f}'); MENU.go('${p}'); ${ci !== undefined ? `MENU.codex(${ci});` : ""} document.documentElement.classList.remove('crossing'); return 1; })()`);
        t += p === 'coop' ? 5.5 : 8; await b.eval(`MENU.frame(${t})`); await b.wait(600);
        await b.eval(`(() => { document.documentElement.classList.remove('crossing'); MENU.frame(${t + 0.01}); return 1; })()`); await b.wait(150);
        const out = path.join(o.out, `menu-${f}-${p}${ci !== undefined ? "-" + ci : ""}.png`); await b.shot(out); console.log("wrote", out);
      }
      for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
      return;
    }
    await b.goto(base + "menu_next/c/tools/scene.html?f=" + (o.f || "concord") + "&p=" + (o.p || "home") + "&t=" + (o.t || 14) + "&q=" + (o.q || "high") + "&w=" + w + "&h=" + h);
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); process.exitCode = 2; return; }
    if (o.eval) console.log(JSON.stringify(await b.eval(o.eval)));
    if (mode === "bench") { console.log("ms/frame", await b.eval("T.bench(" + (o.n || 60) + ")"), JSON.stringify(await b.eval("S.info()"))); }
    else { const shots = (o.shots || ((o.f || "concord") + ":" + (o.p || "home") + ":" + (o.t || 14))).split(",");
      for (const s of shots) { const [f, p, t, ci] = s.split(":"); await b.eval(`T.shot('${f}','${p}',${t},${ci === undefined ? -1 : ci})`); await b.wait(100);
        const out = shots.length > 1 || fs.existsSync(o.out) && fs.statSync(o.out).isDirectory() ? path.join(o.out, `${f}-${p}${ci !== undefined ? '-' + ci : ''}.png`) : o.out; await b.shot(out); console.log("wrote", out); } }
    const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
  } finally { await b.close(); }
})();
