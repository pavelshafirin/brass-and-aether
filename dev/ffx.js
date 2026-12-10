// A tiny headless-Firefox driver (WebDriver BiDi over Node's built-in WebSocket, no packages): open a page, run
// JavaScript in it, take PNG screenshots. For looking at the real game or a dev page without a visible browser.
//
// As a command (steps run in the order given):
//   node dev/ffx.js <url> [--size 1440x900] [--port 9301] [--wait ms] [--eval "js"] [--shot out.png] [--console]
//   e.g. node dev/ffx.js http://localhost:8123/dev/terr.html?id=CF --wait 3000 --shot /tmp/cf.png --console
//   --eval prints the JSON of the expression's value (a promise is awaited); --console prints the page's console
//   --shot file.png[@x,y,w,h] clips to a viewport rectangle (CSS pixels)
// As a module:
//   const { launch } = require("./ffx.js");
//   const b = await launch({ port: 9301, width: 1440, height: 900 });
//   await b.goto(url); const v = await b.eval("1 + 1"); await b.shot("out.png", { x, y, width, height }); await b.close();
//   b.logs: the page's console lines so far;  b.click(x, y), b.key("a"), b.move(x, y): real input events
// Each concurrent user needs its own --port (the profile is kept per port). Firefox is a snap here, so its profile
// lives under ~/snap/firefox/common (the snap cannot read hidden folders); screenshots come back over the socket,
// so they can be written anywhere.
"use strict";
const { spawn } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");

async function launch(opt = {}) {
  const port = opt.port || 9301, width = opt.width || 1440, height = opt.height || 900;
  const snapDir = path.join(os.homedir(), "snap/firefox/common");
  const prof = path.join(fs.existsSync(snapDir) ? snapDir : os.tmpdir(), "ba-ffx-" + port);
  fs.mkdirSync(prof, { recursive: true });
  fs.writeFileSync(path.join(prof, "user.js"), [
    'user_pref("remote.prefs.recommended", true);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    'user_pref("browser.aboutwelcome.enabled", false);',
    'user_pref("media.autoplay.default", 0);',
    'user_pref("media.autoplay.blocking_policy", 0);',
    // test browsers stay silent: the sound still runs (Web Audio clocks, analysers and offline renders are untouched,
    // so dev/audio.js measures the same), only the output to the speakers is scaled to nothing. FFX_SOUND=1 to listen.
    // (written either way: a pref set once stays in the profile)
    'user_pref("media.volume_scale", "' + (process.env.FFX_SOUND === "1" ? "1.0" : "0.0") + '");',
    'user_pref("dom.min_background_timeout_value", 4);',
    'user_pref("layout.css.devPixelsPerPx", "1");',
    'user_pref("browser.cache.disk.enable", false);',                // (pages and scripts under work change between runs:
    'user_pref("browser.cache.memory.enable", false);',              //  never serve a stale copy from the profile)
  ].join("\n"));
  const ff = spawn(opt.bin || "firefox", ["--headless", "--no-remote", "--profile", prof, "--remote-debugging-port=" + port,
    "--width=" + width, "--height=" + height, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  ff.stderr.on("data", (d) => { err += d; });
  // wait for the socket
  let ws = null;
  for (let i = 0; i < 100 && !ws; i++) {
    await new Promise((r) => setTimeout(r, 200));
    ws = await new Promise((res) => {
      const s = new WebSocket("ws://127.0.0.1:" + port + "/session");
      s.onopen = () => res(s); s.onerror = () => res(null);
    });
  }
  if (!ws) { ff.kill(); throw new Error("Firefox did not open its remote port " + port + "\n" + err.slice(-600)); }
  let nextId = 1;
  const pending = new Map(), logs = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const [res, rej] = pending.get(m.id); pending.delete(m.id);
      if (m.type === "error") rej(new Error(m.error + ": " + m.message)); else res(m.result);
    } else if (m.method === "log.entryAdded") {
      const p = m.params;
      logs.push("[" + p.level + "] " + (p.text || "") + (p.level === "error" && p.stackTrace && p.stackTrace.callFrames[0]
        ? "  @" + p.stackTrace.callFrames.slice(0, 3).map((f) => f.url.split("/").pop() + ":" + f.lineNumber).join(" < ") : ""));
    }
  };
  const send = (method, params) => new Promise((res, rej) => { const id = nextId++; pending.set(id, [res, rej]); ws.send(JSON.stringify({ id, method, params })); });
  await send("session.new", { capabilities: {} });
  await send("session.subscribe", { events: ["log.entryAdded"] });
  const tree = await send("browsingContext.getTree", {});
  const ctx = tree.contexts[0].context;
  await send("browsingContext.setViewport", { context: ctx, viewport: { width, height } }).catch(() => {});
  const b = {
    logs,
    async goto(url) { await send("browsingContext.navigate", { context: ctx, url, wait: "complete" }); },
    // the value of a JavaScript expression in the page (promises are awaited); must be JSON-serialisable
    async eval(expr) {
      const r = await send("script.evaluate", {
        expression: "(async () => JSON.stringify(await (" + expr + ")))()", target: { context: ctx }, awaitPromise: true, userActivation: true,
      });
      if (r.type === "exception") throw new Error("page error: " + (r.exceptionDetails && r.exceptionDetails.text));
      return r.result.type === "string" ? JSON.parse(r.result.value) : undefined;
    },
    async shot(file, clip) {
      const p = { context: ctx, origin: "viewport" };
      if (clip) p.clip = { type: "box", x: clip.x, y: clip.y, width: clip.width, height: clip.height };
      const r = await send("browsingContext.captureScreenshot", p);
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    async wait(ms) { await new Promise((r) => setTimeout(r, ms)); },
    async move(x, y) { await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) }] }] }); },
    async click(x, y, button = 0) {
      await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" },
        actions: [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button }, { type: "pause", duration: 40 }, { type: "pointerUp", button }] }] });
    },
    async drag(x1, y1, x2, y2) {
      await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" },
        actions: [{ type: "pointerMove", x: Math.round(x1), y: Math.round(y1) }, { type: "pointerDown", button: 0 }, { type: "pointerMove", x: Math.round(x2), y: Math.round(y2), duration: 150 }, { type: "pointerUp", button: 0 }] }] });
    },
    async key(k) { await send("input.performActions", { context: ctx, actions: [{ type: "key", id: "k", actions: [{ type: "keyDown", value: k }, { type: "keyUp", value: k }] }] }); },
    async close() { try { await send("browser.close", {}); } catch (e) { } try { ws.close(); } catch (e) { } setTimeout(() => { try { ff.kill(); } catch (e) { } }, 300); },
  };
  return b;
}
module.exports = { launch };

if (require.main === module) (async () => {
  const a = process.argv.slice(2);
  if (!a.length) { console.log("usage: node dev/ffx.js <url> [--size WxH] [--port N] [--wait ms] [--eval js] [--shot file.png[@x,y,w,h]] [--console]"); return; }
  const url = a[0];
  let size = [1440, 900], port = 9301;
  for (let i = 1; i < a.length; i++) { if (a[i] === "--size") size = a[i + 1].split("x").map(Number); if (a[i] === "--port") port = Number(a[i + 1]); }
  const b = await launch({ port, width: size[0], height: size[1] });
  let code = 0;
  try {
    await b.goto(url);
    for (let i = 1; i < a.length; i++) {
      const v = a[i + 1];
      if (a[i] === "--wait") { await b.wait(Number(v)); i++; }
      else if (a[i] === "--eval") { console.log(JSON.stringify(await b.eval(v))); i++; }
      else if (a[i] === "--shot") {
        const [file, box] = v.split("@"); let clip;
        if (box) { const [x, y, w, h] = box.split(",").map(Number); clip = { x, y, width: w, height: h }; }
        await b.shot(file, clip); i++;
      }
      else if (a[i] === "--console") console.log(b.logs.join("\n"));
      else if (a[i] === "--size" || a[i] === "--port") i++;
    }
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();
