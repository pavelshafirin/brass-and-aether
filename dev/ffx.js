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

// ---- One machine, many users of this tool. Each headless Firefox with a WebGL page holds hundreds of megabytes of
// graphics memory, and when the card's memory runs out the driver takes ordinary memory instead: on 24 Dec 2026 about
// a dozen helpers' browsers took all 8 GB of the card and 43 GB of RAM between them, the machine began to swap and
// Node itself crashed. So a browser is only started when one of a few slots is free and memory is not short; a caller
// that finds none waits its turn. Slots are folders under /tmp holding the owner's process id; a slot whose owner has
// died is taken over. FFX_SLOTS sets how many browsers may run at once (default 3); a number in the file "limit" in
// the slots folder overrides the default for every caller on the machine, read each time a slot is sought, so the
// limit can be changed while helpers run (the memory and graphics-card checks below still hold whatever it says).
const SLOT_DIR = path.join(os.tmpdir(), "ba-ffx-slots");
const slotLimit = () => {
  if (Number(process.env.FFX_SLOTS)) return Math.max(1, Number(process.env.FFX_SLOTS));
  try { const n = parseInt(fs.readFileSync(path.join(SLOT_DIR, "limit"), "utf8"), 10); if (n >= 1 && n <= 8) return n; } catch (e) { }
  return 3;
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
function memAvailableGB() {
  try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8")); return m ? Number(m[1]) / 1048576 : 99; } catch (e) { return 99; }
}
// Graphics memory is the scarcer thing: one test page was seen holding 6.3 GB of an 8 GB card for a minute (a film
// script calling the viewer 180 times). No new browser starts while less than 2.5 GB of the card is free; where there
// is no nvidia-smi the check is skipped.
function gpuFreeMB() {
  try {
    const o = require("child_process").execSync("nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader,nounits", { timeout: 4000, stdio: ["ignore", "pipe", "ignore"] }).toString().trim().split("\n")[0].split(",");
    const used = Number(o[0]), total = Number(o[1]);
    return (total > 0 && used >= 0) ? total - used : 1e9;
  } catch (e) { return 1e9; }
}
function trySlot() {
  fs.mkdirSync(SLOT_DIR, { recursive: true });
  for (let i = 0, n = slotLimit(); i < n; i++) {
    const d = path.join(SLOT_DIR, "slot-" + i), f = path.join(d, "pid");
    try { fs.mkdirSync(d); fs.writeFileSync(f, String(process.pid)); return d; } catch (e) {
      let owner = 0; try { owner = Number(fs.readFileSync(f, "utf8")); } catch (e2) { }
      let age = 0; try { age = Date.now() - fs.statSync(d).mtimeMs; } catch (e2) { }
      // a slot whose owner is gone (or that never got its pid file written) is free again
      if ((owner && !alive(owner)) || (!owner && age > 15000)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e2) { } i--; }
    }
  }
  return null;
}
async function takeSlot() {
  const t0 = Date.now();
  let told = false;
  for (;;) {
    if (memAvailableGB() >= 8 && gpuFreeMB() >= 2500) { const d = trySlot(); if (d) return d; }
    if (!told && Date.now() - t0 > 5000) { told = true; console.error("ffx: waiting for a free browser slot (" + slotLimit() + " at once) or for memory (" + memAvailableGB().toFixed(0) + " GB available, " + Math.min(99999, gpuFreeMB()).toFixed(0) + " MB of the graphics card free)..."); }
    if (Date.now() - t0 > 40 * 60000) throw new Error("ffx: no browser slot came free in 40 minutes");
    await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
  }
}
// A browser whose owning script was killed (a timeout, a stopped helper) lives on, re-parented to the session, holding
// graphics memory with no slot to its name: that is how the limit above leaked on its first evening. So the script
// kills its own browsers when it ends for any reason it can catch, and whoever next asks for a slot first reaps every
// headless test browser (a `ba-ffx-` profile with a remote debugging port: only this tool starts those) whose parent
// is no longer a Node process.
const liveFF = new Set();
const killMine = () => { for (const f of [...liveFF]) { try { f.kill("SIGKILL"); } catch (e) { } } liveFF.clear(); };
function reapOrphans() {
  let n = 0;
  try {
    for (const d of fs.readdirSync("/proc")) {
      if (!/^\d+$/.test(d)) continue;
      let cmd = "", st = "", pc = "";
      try { cmd = fs.readFileSync("/proc/" + d + "/cmdline", "utf8"); } catch (e) { continue; }
      if (!cmd.includes("--headless") || !cmd.includes("ba-ffx-") || !cmd.includes("--remote-debugging-port")) continue;
      try { st = fs.readFileSync("/proc/" + d + "/stat", "utf8"); } catch (e) { continue; }
      const ppid = Number(st.slice(st.lastIndexOf(")") + 2).split(" ")[1]);
      try { pc = fs.readFileSync("/proc/" + ppid + "/comm", "utf8").trim(); } catch (e) { }
      // (the main thread of Node is named "node" or "node-MainThread", by version)
      if (!pc.startsWith("node")) { try { process.kill(Number(d), "SIGKILL"); n++; } catch (e) { } }
    }
  } catch (e) { }
  return n;
}
// Old profiles. A profile is kept per port so a second run finds its models' bakes in IndexedDB (a warm start), and
// each grows to 0.3 - 1.5 GB of that storage. Nobody removed them: after two days of helpers on some 170 ports they
// held 23 GB and filled the owner's disk. So whoever launches a browser first removes every other port's profile
// that no running test browser uses and that has not been touched for PROFILE_KEEP_H hours.
const PROFILE_KEEP_H = 2;
function sweepProfiles(dir, own) {
  let n = 0;
  try {
    const live = new Set();
    for (const d of fs.readdirSync("/proc")) {
      if (!/^\d+$/.test(d)) continue;
      let cmd = ""; try { cmd = fs.readFileSync("/proc/" + d + "/cmdline", "utf8"); } catch (e) { continue; }
      const m = /ba-ffx-(\d+)/.exec(cmd); if (m && cmd.includes("--headless")) live.add("ba-ffx-" + m[1]);
    }
    for (const f of fs.readdirSync(dir)) {
      if (!/^ba-ffx-\d+$/.test(f) || f === own || live.has(f)) continue;
      const p = path.join(dir, f); let st; try { st = fs.statSync(p); } catch (e) { continue; }
      if (!st.isDirectory() || Date.now() - st.mtimeMs < PROFILE_KEEP_H * 3600e3) continue;
      try { fs.rmSync(p, { recursive: true, force: true }); n++; } catch (e) { }
    }
  } catch (e) { }
  return n;
}
const heldSlots = new Set();
const dropSlot = (d) => { if (d && heldSlots.delete(d)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { } } };
process.on("exit", () => { killMine(); for (const d of [...heldSlots]) dropSlot(d); });
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { killMine(); for (const d of [...heldSlots]) dropSlot(d); process.exit(130); });

// ---- A dead page. About once an hour the content process of a test browser segfaults inside libxul.so (the kernel log
// shows it: threads "Isolated Web Co", "DOM Worker", "TaskController"). Seen from a tool that used to be a riddle: the
// next command answered "System access is required", a check reported a visit that "never reported its first frame",
// or a command waited for an answer that would never come. Now every way of noticing it (the browsing context
// destroyed or replaced by about:tabcrashed, the socket closing, the browser exiting, the answer "System access is
// required" or "no such frame" to the next command) becomes one error whose message begins "TEST BROWSER CRASHED"
// and whose `code` is "PAGE_CRASHED". Node tools that do not catch it exit with code 75 and one line on stderr (the
// handler below); dev/retry.sh runs a check again once when it sees 75. `crashExit(err)` does that by hand for a tool
// that catches errors itself; `isCrash(err)` tests one.
const EX_CRASH = 75;
const isCrash = (e) => !!e && e.code === "PAGE_CRASHED";
let crashSaid = false;
function crashExit(e) {
  if (!crashSaid) { crashSaid = true; console.error(e && e.message || String(e)); }
  process.exit(EX_CRASH);
}
process.on("uncaughtExceptionMonitor", (e) => { if (isCrash(e)) crashExit(e); });
function crashError(why, url, upMs) {
  const e = new Error("TEST BROWSER CRASHED: " + why + "; page " + (url || "(none)") + "; browser up " + (upMs / 1000).toFixed(0) + " s. Run the check again (dev/retry.sh does that).");
  e.code = "PAGE_CRASHED"; e.url = url; e.upMs = upMs;
  return e;
}
// (an answer from a page that is gone: a command sent to a crashed tab gets one of these, or nothing)
const GONE_RE = /System access is required|privileged browsing context|no such frame|no such (?:window|browsing context)|Browsing context .*(?:discarded|not found)|tabcrashed|Actor.*destroyed|Conduits? .*(?:closed|destroyed)|connection closed/i;
// Time limit of one command (navigation, evaluation, screenshot, input). Ten minutes: no call in the tools takes more
// than a few minutes (dev/audio.js's offline renders, a film script's frames, a menu's cold first visit), and a page
// that is merely dead is caught by the crash detection long before; the limit is only the last resort against a page
// that is alive but never answers. FFX_CMD_TIMEOUT_S (seconds) or launch({ timeout: ms }) changes it for a whole run,
// and b.eval(expr, { timeout: ms }) / b.goto(url, { timeout: ms }) for one command.
const CMD_TIMEOUT_MS = (Number(process.env.FFX_CMD_TIMEOUT_S) || 600) * 1000;

async function launch(opt = {}) {
  reapOrphans();
  const slot = await takeSlot(); heldSlots.add(slot);
  const port = opt.port || 9301, width = opt.width || 1440, height = opt.height || 900;
  const snapDir = path.join(os.homedir(), "snap/firefox/common");
  const prof = path.join(fs.existsSync(snapDir) ? snapDir : os.tmpdir(), "ba-ffx-" + port);
  sweepProfiles(path.dirname(prof), path.basename(prof));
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
    // extra preferences for one run: FFX_PREFS='{"layout.frame_rate":0}' (frames not held to the display's rate, for
    // timing) or '{"ui.prefersReducedMotion":1}'. The sound preference above is never overridden from here
    ...Object.entries((() => { try { return JSON.parse(process.env.FFX_PREFS || "{}"); } catch (e) { return {}; } })())
      .filter(([k]) => k !== "media.volume_scale").map(([k, v]) => 'user_pref(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + ');'),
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
  if (!ws) { ff.kill(); dropSlot(slot); throw new Error("Firefox did not open its remote port " + port + "\n" + err.slice(-600)); }
  liveFF.add(ff);
  const upAt = Date.now();
  let nextId = 1, closing = false, dead = null, ctx = null, url = "about:blank", cmdTimeout = opt.timeout || CMD_TIMEOUT_MS;
  const pending = new Map(), logs = [], crashHooks = [];
  // the first thing that shows the page is gone wins; every command waiting is failed with it, later ones fail at once
  const die = (why) => {
    if (dead || closing) return dead;
    dead = crashError(why, url, Date.now() - upAt);
    for (const [, [, rej, tm]] of pending) { clearTimeout(tm); rej(dead); }
    pending.clear();
    for (const f of crashHooks.splice(0)) { try { f(dead); } catch (e) { } }
    return dead;
  };
  ff.on("exit", (code, sig) => { liveFF.delete(ff); dropSlot(slot); die("the Firefox process ended (" + (sig ? "signal " + sig : "exit code " + code) + ")"); });
  ws.onclose = () => die("the connection to the browser closed");
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const [res, rej, tm] = pending.get(m.id); clearTimeout(tm); pending.delete(m.id);
      if (m.type === "error") {
        const msg = m.error + ": " + m.message;
        if (GONE_RE.test(msg)) die("a command was answered with \"" + msg.slice(0, 120) + "\"");
        rej(dead || new Error(msg));
      } else res(m.result);
    } else if (m.method === "browsingContext.contextDestroyed" && m.params && m.params.context === ctx) {
      die("the page's browsing context was destroyed");
    } else if ((m.method === "browsingContext.navigationCommitted" || m.method === "browsingContext.load" || m.method === "browsingContext.fragmentNavigated") && m.params && m.params.context === ctx) {
      if (/^about:tabcrashed/.test(m.params.url || "")) die("the page was replaced by about:tabcrashed");
      else if (m.params.url) url = m.params.url;         // (the page's own navigations too: location.assign, a reload)
    } else if (m.method === "log.entryAdded") {
      const p = m.params;
      logs.push("[" + p.level + "] " + (p.text || "") + (p.level === "error" && p.stackTrace && p.stackTrace.callFrames[0]
        ? "  @" + p.stackTrace.callFrames.slice(0, 3).map((f) => f.url.split("/").pop() + ":" + f.lineNumber).join(" < ") : ""));
    }
  };
  const send = (method, params, limit) => new Promise((res, rej) => {
    if (dead) return rej(dead);
    const id = nextId++, ms = limit || cmdTimeout;
    const tm = setTimeout(() => {
      pending.delete(id);
      const e = new Error("ffx: " + method + " got no answer in " + (ms / 1000).toFixed(0) + " s (page " + url + ", browser up " + ((Date.now() - upAt) / 1000).toFixed(0) + " s); the page is alive as far as the browser process goes. Raise the limit with FFX_CMD_TIMEOUT_S or { timeout: ms }.");
      e.code = "CMD_TIMEOUT"; rej(e);
    }, ms);
    pending.set(id, [res, rej, tm]);
    try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(tm); pending.delete(id); rej(die("the connection to the browser is gone") || e); }
  });
  await send("session.new", { capabilities: {} });
  await send("session.subscribe", { events: ["log.entryAdded", "browsingContext.contextDestroyed", "browsingContext.navigationCommitted", "browsingContext.load"] });
  const tree = await send("browsingContext.getTree", {});
  ctx = tree.contexts[0].context;
  await send("browsingContext.setViewport", { context: ctx, viewport: { width, height } }).catch(() => {});
  const b = {
    logs,
    async goto(u, o = {}) { url = u; await send("browsingContext.navigate", { context: ctx, url: u, wait: "complete" }, o.timeout); },
    // the crash error once the page is gone (null while it lives); onCrash(fn) calls fn(err) when it goes
    get crashed() { return dead; },
    onCrash(fn) { if (dead) fn(dead); else crashHooks.push(fn); },
    // run a script in every page this browser opens from now on, before the page's own scripts (a function's source
    // text, "() => { ... }"): dev/film3d.js puts the page on its virtual clock this way
    async preload(fnSource) { await send("script.addPreloadScript", { functionDeclaration: fnSource }); },
    // the value of a JavaScript expression in the page (promises are awaited); must be JSON-serialisable
    async eval(expr, o = {}) {
      const r = await send("script.evaluate", {
        expression: "(async () => JSON.stringify(await (" + expr + ")))()", target: { context: ctx }, awaitPromise: true, userActivation: true,
      }, o.timeout);
      if (r.type === "exception") {
        // (a crashed tab is replaced by a page of the browser's own: an evaluation that meets it can fail with a plain
        // "G is not defined" before the event telling of the crash has been read, so look before calling it a page error)
        if (!dead) { const t = await send("browsingContext.getTree", { root: ctx }, 5000).catch(() => null); const c = t && t.contexts && t.contexts[0]; if (c && /^about:tabcrashed/.test(c.url || "")) die("the page was replaced by about:tabcrashed"); }
        if (dead) throw dead;
      }
      if (r.type === "exception") throw new Error("page error: " + (r.exceptionDetails && r.exceptionDetails.text));
      return r.result.type === "string" ? JSON.parse(r.result.value) : undefined;
    },
    async shot(file, clip) {
      const p = { context: ctx, origin: "viewport" };
      if (clip) p.clip = { type: "box", x: clip.x, y: clip.y, width: clip.width, height: clip.height };
      const r = await send("browsingContext.captureScreenshot", p);
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    // (a pause that ends at once, with the crash error, if the page dies meanwhile)
    async wait(ms) { if (dead) throw dead; let tm, hook; await Promise.race([new Promise((r) => { tm = setTimeout(r, ms); }), new Promise((_, rej) => { hook = (e) => rej(e); crashHooks.push(hook); })]).finally(() => { clearTimeout(tm); const i = crashHooks.indexOf(hook); if (i >= 0) crashHooks.splice(i, 1); }); },
    // the page's viewport in CSS pixels (a layout check at several screen sizes in one browser)
    async viewport(width, height) { await send("browsingContext.setViewport", { context: ctx, viewport: { width, height } }); },
    async move(x, y) { await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) }] }] }); },
    async click(x, y, button = 0) {
      await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" },
        actions: [{ type: "pointerMove", x: Math.round(x), y: Math.round(y) }, { type: "pointerDown", button }, { type: "pause", duration: 40 }, { type: "pointerUp", button }] }] });
    },
    async drag(x1, y1, x2, y2) {
      await send("input.performActions", { context: ctx, actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" },
        actions: [{ type: "pointerMove", x: Math.round(x1), y: Math.round(y1) }, { type: "pointerDown", button: 0 }, { type: "pointerMove", x: Math.round(x2), y: Math.round(y2), duration: 150 }, { type: "pointerUp", button: 0 }] }] });
    },
    // raw WebDriver BiDi input sources (input.performActions), for what the helpers above do not cover: a held key, a
    // middle-button drag, the wheel ({ type: "wheel", id: "w", actions: [{ type: "scroll", x, y, deltaX: 0, deltaY }] })
    async act(sources) { await send("input.performActions", { context: ctx, actions: sources }); },
    async key(k) { await send("input.performActions", { context: ctx, actions: [{ type: "key", id: "k", actions: [{ type: "keyDown", value: k }, { type: "keyUp", value: k }] }] }); },
    async close() { closing = true; if (!dead) { try { await send("browser.close", {}, 5000); } catch (e) { } } try { ws.close(); } catch (e) { } setTimeout(() => { try { ff.kill(); } catch (e) { } dropSlot(slot); }, 300); },
  };
  return b;
}
module.exports = { launch, isCrash, crashExit, EX_CRASH };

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
  } catch (e) { if (isCrash(e)) { await b.close(); crashExit(e); } console.error(String(e && e.stack || e)); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();
