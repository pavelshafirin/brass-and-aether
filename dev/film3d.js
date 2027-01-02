// Films of the 3D game at real speed whatever the machine's load: the page runs on a virtual clock, one simulation
// tick and one drawn frame per 1/30 s of game time, a PNG screenshot of each frame, joined at 30 fps by ffmpeg.
//
// How: a script put into the page before its own (ffx.js preload) replaces the page's time sources: performance.now,
// Date.now, setTimeout / setInterval and requestAnimationFrame. Until the clock is frozen they pass through to the real
// ones (loading, shader warm-up and staging run at the machine's speed). Frozen, time moves only when this tool steps
// it: each step runs the timers that fall due in order (the simulation's tick loop among them: the page is made to
// run the simulation itself rather than in a Web Worker, so its clock is the virtual one too), then the frame's
// animation callbacks once with the frame's time (the view's mixers, effects, tracks and camera all read it), then
// the screenshot is taken. Nothing in the game knows; a frame that takes the machine a second still shows 1/30 s.
//
//   node dev/film3d.js --base http://127.0.0.1:8000/ --port 9504 --out /tmp/film [--name scene]
//        [--map CF] [--faction concord|court] [--ais 1] [--auto] [--dev] [--size 1280x720] [--query "?quality=high"]
//        [--eval js ...] [--settle 2] [--secs 8] [--zoom game|close|<n>] [--at x,y] [--follow js] [--night 1|0] [--tod hour]
//        [--caption text] [--keep 1] [--mp4 1]
//   --eval     run in the page before filming (repeatable, in order, on the real clock): stage a scene in a --dev game:
//              cmd({c:'dev', ai:false}); cmd({c:'dev', spawn:'behemoth', n:1, x, y, owner:G.me}); cmd({c:'dev',
//              as: 1, cmd:{c:'hold', ids:[...]}}) ...; the helpers FILM.near(kind, owner, x, y, r) (ids) and FILM.home
//              ([x, y] of your town hall) are there for it
//   --settle   game seconds run on the virtual clock after the staging and before the first frame kept
//   --secs     game seconds filmed (30 frames each)          --zoom  game (the game's own zoom), close (3x), or a number
//   --at x,y   centre the camera there (world px)            --follow  js giving [x, y] each frame (e.g.
//              "FILM.ent(12)": that unit's position) to keep it centred
//   --night 1  the night light, --night 0 the day light (forced: the map's own hour is otherwise kept, and snowy maps
//              are moonlit)   --tod day|dusk|night  the same for any hour   --caption  a line burnt into the top
//   --auto     a computer player drives your seat too (a real battle); without --dev the camera goes to the fighting
//   --keep 1   keep the PNG frames (default: deleted after encoding)       output: <out>/<name>.mp4 (H.264, 30 fps)
// As a module, for scripted scenes (the per-frame hook sees the page between frames):
//   const F = require("./film3d.js"); const f = await F.open({ base, port, map, dev: true });
//   await f.page("js"); await f.run(secs) (virtual time, no frames); await f.film(secs, { each: async (i) => ... });
//   await f.encode(out); await f.close();   f.frames is the list of PNG paths of the current take
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { startGame } = require("./play.js");
const FFMPEG = process.env.FFMPEG || path.join(process.env.HOME || "", "miniconda3/envs/ffmpeg/bin/ffmpeg");

// The virtual clock, run in the page before its scripts. Kept as plain ES2019 so it runs in any realm the page opens.
const VCLOCK = `() => {
  if (window.__VC) return;
  const RP = performance.now.bind(performance), RD = Date.now, RST = window.setTimeout.bind(window), RCT = window.clearTimeout.bind(window),
    RRAF = window.requestAnimationFrame.bind(window), RCAF = window.cancelAnimationFrame.bind(window);
  // the simulation runs on the page (local.js's fallback) so that its tick loop is on this clock too
  const RW = window.Worker;
  if (RW) window.Worker = function (url, opt) { if (typeof url === "string" && /^(sim\\/)?worker\\.js$/.test(url)) throw new Error("film3d: simulation on the page"); return new RW(url, opt); };
  const V = window.__VC = { frozen: false, t: 0, off: 0, seq: 1, timers: new Map(), raf: new Map(), frame: 0 };
  const now = () => V.frozen ? V.t : RP() + V.off;
  performance.now = now;
  Date.now = () => Math.round(RD() + (now() - RP()));
  const arm = (id, r) => { r.real = RST(() => fire(id), Math.max(0, r.due - now())); };
  const fire = (id) => {
    const r = V.timers.get(id); if (!r) return;
    if (r.iv != null) { r.due += Math.max(1, r.iv); if (!V.frozen) arm(id, r); } else V.timers.delete(id);
    if (typeof r.fn === "function") r.fn.apply(window, r.args); else (0, eval)(String(r.fn));
  };
  const add = (fn, ms, args, iv) => { const id = V.seq++, r = { fn, args, due: now() + Math.max(0, +ms || 0), iv }; V.timers.set(id, r); if (!V.frozen) arm(id, r); return id; };
  const clear = (id) => { const r = V.timers.get(id); if (r) { if (r.real != null) RCT(r.real); V.timers.delete(id); } };
  window.setTimeout = (fn, ms, ...a) => add(fn, ms, a, null);
  window.setInterval = (fn, ms, ...a) => add(fn, ms, a, +ms || 0);
  window.clearTimeout = window.clearInterval = clear;
  window.requestAnimationFrame = (cb) => { const id = V.seq++, r = { cb }; V.raf.set(id, r); if (!V.frozen) r.real = RRAF(() => { if (V.raf.delete(id)) cb(now()); }); return id; };
  window.cancelAnimationFrame = (id) => { const r = V.raf.get(id); if (r) { if (r.real != null) RCAF(r.real); V.raf.delete(id); } };
  // one macrotask turn (MessageChannel, not a clamped timeout): lets promises, fetches and messages settle
  const turn = () => new Promise((res) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); res(); }; c.port2.postMessage(0); });
  V.freeze = () => {
    if (V.frozen) return V.t;
    V.t = now(); V.frozen = true;
    for (const r of V.timers.values()) if (r.real != null) { RCT(r.real); r.real = null; }
    for (const r of V.raf.values()) if (r.real != null) { RCAF(r.real); r.real = null; }
    return V.t;
  };
  V.thaw = () => {
    if (!V.frozen) return;
    V.off = V.t - RP(); V.frozen = false;
    for (const [id, r] of V.timers) arm(id, r);
    for (const [id, r] of V.raf) r.real = RRAF(() => { if (V.raf.delete(id)) r.cb(now()); });
  };
  // advance by ms: the timers due meanwhile in time order (each at its own time), then (draw) one animation frame
  V.step = async (ms, draw = true) => {
    const end = V.t + ms;
    for (let n = 0; n < 10000; n++) {
      let best = null, bid = 0;
      for (const [id, r] of V.timers) if (r.due <= end && (!best || r.due < best.due || (r.due === best.due && id < bid))) { best = r; bid = id; }
      if (!best) break;
      V.t = Math.max(V.t, best.due);
      try { fire(bid); } catch (e) { console.error(e); }
      await turn();
    }
    V.t = end;
    if (draw) {
      const list = [...V.raf]; V.raf.clear();
      for (const [, r] of list) { try { r.cb(V.t); } catch (e) { console.error(e); } }
      V.frame++;
      await turn();
    }
    return V.t;
  };
}`;

// what the page needs for staging and for the per-frame camera, installed once the game is up
const HELPERS = `(() => {
  const F = window.FILM = window.FILM || {};
  F.near = (k, owner, x, y, r = 220) => [...G.ents.values()].filter((e) => !e.isBld && e.kind === k && e.owner === owner && Math.hypot(e.x - x, e.y - y) < r).map((e) => e.id);
  F.ent = (id) => { const e = G.ents.get(id); return e ? [e.x, e.y] : null; };
  const h = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld && D.buildings[e.kind] && D.buildings[e.kind].townhall);
  F.home = h ? [h.x, h.y] : [G.cam.x, G.cam.y];
  // a caption line at the top of the picture (and under it what a watched unit's attack is doing: its wind-up, the
  // shot, a called-off wind-up, with how long ago, so a viewer can check the timing frame by frame)
  F.cap = (t, sub) => {
    let d = document.getElementById('filmCap');
    if (!d) { d = document.createElement('div'); d.id = 'filmCap'; d.style.cssText = 'position:fixed;left:0;top:0;right:0;z-index:99999;background:rgba(0,0,0,.6);color:#fff;font:17px monospace;padding:6px 10px;pointer-events:none;white-space:pre'; document.body.appendChild(d); }
    d.textContent = t + (sub ? '\\n' + sub : ''); d.style.display = t ? '' : 'none';
  };
  F.watch = (id) => {
    F.wid = id; F.wlog = [];
    if (!F.hooked) { F.hooked = 1; const h0 = handleEvent; window.handleEvent = handleEvent = function (ev) { if (F.wid != null && ev[1] === F.wid && /^(wind|unwind|shot|cast|stomp)$/.test(ev[0])) F.wlog.push([ev[0] === 'shot' ? 'SHOT/BLOW' : ev[0] === 'wind' ? 'wind-up' : ev[0] === 'unwind' ? 'called off' : ev[0], performance.now()]); return h0(ev); }; }
    if (!F.ticker) { F.ticker = document.createElement('div'); F.ticker.style.cssText = 'position:fixed;left:0;bottom:0;right:0;z-index:99999;background:rgba(0,0,0,.55);color:#ffd890;font:16px monospace;padding:5px 10px;pointer-events:none'; document.body.appendChild(F.ticker); }
    const tick = () => { const t = performance.now(); F.ticker.textContent = F.wid == null ? '' : F.wlog.filter((l) => t - l[1] < 2500).slice(-4).map((l) => l[0] + ' ' + ((t - l[1]) / 1000).toFixed(2) + ' s ago').join('   |   '); F.ticker.style.display = F.ticker.textContent ? '' : 'none'; requestAnimationFrame(tick); };
    if (!F.tickOn) { F.tickOn = 1; requestAnimationFrame(tick); }
  };
  F.look = (x, y, z) => { if (z != null) { G.zoomT = null; G.zoomPlan = null; G.zoom = z; G.cam.z = UIK * z; } centerOn(x, y); };
  return 1; })()`;

async function open(o = {}) {
  const b = await startGame({ base: o.base || "http://127.0.0.1:8000/", query: o.query || "?view=3d", map: o.map || "CF", ais: o.ais ?? 1,
    faction: o.faction || "concord", aiFaction: o.aiFaction, auto: !!o.auto, dev: o.dev !== false && !o.auto ? true : !!o.dev, launch: true,
    size: o.size || "1280x720", port: +(o.port || 9504), level: o.level, preload: VCLOCK });
  // the view and its kinds loaded, and the clock running
  let ok = 0;
  for (let i = 0; i < 600 && ok < 3; i++) { ok = (await b.eval("!!(window.__VC && typeof G !== 'undefined' && G && G.tick > 20 && typeof V3B !== 'undefined' && V3B.mod && V3B.mod.S && V3B.mod.S.actors)")) ? ok + 1 : 0; await b.wait(400); }
  if (!ok) throw new Error("the 3D game did not come up: " + b.logs.filter((l) => /error/i.test(l)).slice(0, 3).join(" | "));
  if (!(await b.eval("!!(window.SIM && window.SIM.LocalServer)"))) throw new Error("the simulation is not on the page: its clock would be the real one");
  await b.eval(HELPERS);
  const f = {
    b, frames: [], dir: o.out || "/tmp/film3d", n: 0,
    // js in the page: an expression (its value), or statements (their `return`, else 1)
    page: (js) => b.eval(`(() => { ${/[;\n]|^\s*(const|let|for|if|return)\b/.test(js) ? js + (/\breturn\b/.test(js) ? "" : "\nreturn 1;") : "return (" + js + ");"} })()`),
    freeze: () => b.eval("__VC.freeze()"),
    thaw: () => b.eval("(__VC.thaw(), 1)"),
    // game seconds on the virtual clock without keeping frames (frames are still drawn: the view keeps up)
    async run(secs) { await f.freeze(); for (let i = 0; i < Math.round(secs * 30); i++) await b.eval("__VC.step(1000 / 30)"); },
    // a take: secs of game time, one PNG per frame; each(i) runs before frame i is drawn (camera, orders, captions)
    async film(secs, opt = {}) {
      await f.freeze();
      fs.mkdirSync(f.dir, { recursive: true });
      const take = path.join(f.dir, "frames_" + (opt.name || o.name || "film")); fs.mkdirSync(take, { recursive: true });
      for (const x of fs.readdirSync(take)) if (x.endsWith(".png")) fs.unlinkSync(path.join(take, x));
      f.frames = [];
      const N = Math.round(secs * 30);
      for (let i = 0; i < N; i++) {
        if (opt.each) await opt.each(i);
        await b.eval("__VC.step(1000 / 30)");
        const file = path.join(take, String(i).padStart(5, "0") + ".png");
        await b.shot(file);
        f.frames.push(file);
        if (opt.after) await opt.after(i);
      }
      return take;
    },
    // the take joined at 30 fps; a caption burnt in if given
    encode(out, opt = {}) {
      const take = path.dirname(f.frames[0]);
      const vf = ["scale=trunc(iw/2)*2:trunc(ih/2)*2"];
      if (opt.caption) vf.unshift(`drawbox=x=0:y=0:w=iw:h=34:color=black@0.55:t=fill,drawtext=text='${opt.caption.replace(/[':\\]/g, " ")}':x=10:y=9:fontsize=18:fontcolor=white`);
      const r = spawnSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(take, "%05d.png"), "-vf", vf.join(","),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", String(opt.crf || 18), "-preset", "medium", out], { stdio: "inherit" });
      if (r.status !== 0) throw new Error("ffmpeg failed");
      if (!opt.keep) { for (const x of f.frames) try { fs.unlinkSync(x); } catch (e) { } try { fs.rmdirSync(take); } catch (e) { } }
      return out;
    },
    // the light forced to an hour (day, dusk, night), whatever the map's own: a snowy map is moonlit by its theme, so
    // turning "to night" only when it was not night left a snowy map's "day" take at night too. Returns the hour shown.
    async tod(t) { return f.page(`OV.setTod(${JSON.stringify(t)}); if (!G.terrainLazy && typeof paintTerrain === 'function') paintTerrain(); return OV.tod`); },
    async night(on = true) { return f.tod(on ? "night" : "day"); },
    close: () => b.close(),
  };
  return f;
}
module.exports = { open, VCLOCK };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), o = { evals: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i].replace(/^--/, "");
    if (k === "auto" || k === "dev") o[k] = !(a[i + 1] && !a[i + 1].startsWith("--") && a[i + 1] === "0") && (a[i + 1] && !a[i + 1].startsWith("--") ? (i++, true) : true);
    else if (k === "eval") o.evals.push(a[++i]); else o[k] = a[++i];
  }
  const name = o.name || "film", out = o.out || "/tmp/film3d";
  const f = await open({ ...o, out, name });
  try {
    // (each staging step given a moment: units spawned or ordered show on the page a snapshot later)
    for (const js of o.evals) { console.log("eval: " + JSON.stringify(await f.page(js)).slice(0, 200)); await f.b.wait(700); }
    const hour = o.tod || (o.night === "1" ? "night" : o.night === "0" ? "day" : null);
    if (hour) console.log("time of day: " + await f.tod(hour));
    const Z = o.zoom === "close" ? 3 : o.zoom && o.zoom !== "game" ? +o.zoom : null;
    if (o.at) { const [x, y] = o.at.split(",").map(Number); await f.page(`FILM.look(${x}, ${y}, ${Z})`); }
    else if (Z) await f.page(`const c = [G.cam.x + innerWidth / 2 / G.cam.z, G.cam.y + (innerHeight - hudPx()) / 2 / G.cam.z]; FILM.look(c[0], c[1], ${Z})`);
    await f.run(+(o.settle ?? 1));
    await f.film(+(o.secs || 8), { name, each: o.follow ? async () => { await f.page(`const p = ${o.follow}; if (p) FILM.look(p[0], p[1], ${Z}); return 1`); } : null });
    const file = f.encode(path.join(out, name + ".mp4"), { caption: o.caption, keep: o.keep === "1" });
    console.log("wrote " + file + " (" + f.frames.length + " frames, " + (f.frames.length / 30).toFixed(1) + " s)");
    for (const l of f.b.logs) if (/^\[error\]/.test(l)) console.log("console: " + l.slice(0, 300));
  } finally { await f.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
