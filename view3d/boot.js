// Brass & Aether, the 3D view: the small classic script that decides whether the 3D view is on and loads it.
// The view itself (view3d/index.js, three.js) is an ES module of a few megabytes, so it is fetched only when the 3D
// view is first chosen: with ?view=3d in the URL, from the remembered choice (localStorage "ba.view" = "3d", the
// same key the oblique view keeps "oblique" / "topdown" in), or with \ / Menu -> View, which now cycles top-down,
// oblique, 3D. Without WebGL2 the 3D choice is not offered and a remembered "3d" falls back to the oblique view.
//
// game.js asks V3B.on wherever a view matters (the frame, turning the mouse into a map point, picking, the minimap's
// camera frame); while the module loads or the map is being built the 2D view goes on drawing.
"use strict";
const V3B = (() => {
  // The view is kept under "ba.view.v2" since the 3D view became everyone's default (Dec 2026): the older "ba.view" was
  // written by every earlier version, also with a 2D view nobody had picked (the oblique view saved its state whenever
  // it changed), and a player coming back with it was put in a 2D view. Only a choice made since (the menu's
  // Settings, the backslash key or Menu -> View in a battle) is kept under the new key; "ba.view" is still written for oblique/view.js.
  const KEY = "ba.view", VKEY = "ba.view.v2", QKEY = "ba.q3d";
  const keep = (v) => { try { localStorage.setItem(VKEY, v); localStorage.setItem(KEY, v); } catch (e) { /* not remembered */ } };
  const q = new URLSearchParams(location.search);
  // WebGL2 or nothing (three.js r180 needs it). ?view3d=0 hides the choice, for testing the fallback.
  const ok = (() => {
    if (q.get("view3d") === "0") return false;
    try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2")); } catch (e) { return false; }
  })();
  let want = false;
  // With nothing chosen, the menu's doors (a battle it launched, a friend's invite link: index.html's BA_FRONT) open
  // in 3D. (The old lobby, which the dev tools use, keeps the 2D default.)
  const door = window.BA_FRONT && window.BA_FRONT.door;
  try {
    const kept = localStorage.getItem(VKEY);
    want = ok && (q.get("view") === "3d" || (q.get("view") == null && (kept === "3d" || (kept == null && (door === "join" || door === "launch")))));
    // (a 2D view chosen since: the oblique view reads its own key, so it is told which one)
    if (q.get("view") == null && (kept === "oblique" || kept === "topdown")) localStorage.setItem(KEY, kept);
  } catch (e) { want = ok && (q.get("view") === "3d" || (q.get("view") == null && (door === "join" || door === "launch"))); }
  // (?view=topdown / ?view=oblique pick a 2D view for this visit)
  let quality = "auto";
  try { quality = localStorage.getItem(QKEY) || "auto"; } catch (e) { /* default */ }
  // (?quality=high|medium|low|auto: that setting for this visit, not saved; for the dev tools' pictures of each tier)
  if (["auto", "high", "medium", "low"].includes(q.get("quality"))) quality = q.get("quality");
  // [qa9] Settings' Smoothing (the temporal pass, "ba.taa") and Sharpness ("ba.sharp", 0..1): ?taa= and ?sharp= say for
  // this visit; a change in Settings is saved and applied at once (no program is compiled: stage.js setTAA, setSharp)
  const num = (v) => (v != null && v !== "" && isFinite(+v) ? Math.max(0, Math.min(1, +v)) : null);
  let smooth = true, sharp = 0.35;
  try { smooth = localStorage.getItem("ba.taa") !== "0"; sharp = num(localStorage.getItem("ba.sharp")) ?? 0.35; } catch (e) { /* defaults */ }
  if (q.get("taa") != null) smooth = q.get("taa") !== "0";
  if (num(q.get("sharp")) != null) sharp = num(q.get("sharp"));
  let mod = null, loading = null, failed = false, game = null, ready = false, cv = null, lost = 0;
  const listeners = [];

  function canvas3d() {
    if (cv) return cv;
    cv = document.createElement("canvas");
    cv.id = "view3d";
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:none;pointer-events:none";
    const v = document.getElementById("view");
    v.parentNode.insertBefore(cv, v);              // under the 2D canvas, which stays on top for input and the HUD marks
    // A lost graphics context (a driver reset, the GPU's memory taken by another program): the 2D view takes over at
    // once, and the 3D one is built again on a fresh canvas when the context comes back, or after a few seconds
    // (a new canvas gets a new context); after three losses in a game the 2D view stays.
    const mine = cv;
    cv.addEventListener("webglcontextlost", (ev) => {
      ev.preventDefault();
      if (cv !== mine) return;
      ready = false; if (mod) mod.stop(); apply();
      cv.remove(); cv = null;
      if (!game || !want) return;
      const g = game;
      lost++;
      if (lost > 3) {
        if (typeof showMsg === "function") showMsg("The 3D view keeps losing its graphics context: showing the 2D view (\\ to try 3D again).", "bad");
        want = false; lost = 0; return;
      }
      if (typeof showMsg === "function") showMsg("The 3D view lost its graphics context: the 2D view is shown while it is rebuilt.", "bad");
      let done = false;
      const again = () => { if (done) return; done = true; if (game === g && want && !ready) begin(g); };
      mine.addEventListener("webglcontextrestored", again, { once: true });
      setTimeout(again, 3000);
    });
    return cv;
  }
  // The 3D view put away (a 2D view chosen, the game over, a new game): its canvas goes too, its graphics context
  // released at once, and the next start makes a fresh one. Disposing the stage frees the frame's targets, but the
  // map's meshes and textures would stay with a context kept for the next start (4 view switches held 650 MB more).
  function halt() {
    ready = false; if (mod) mod.stop();
    if (cv) {
      const c = cv; cv = null; c.remove();
      try { const gl = c.getContext("webgl2"), x = gl && gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); } catch (e) { /* the browser frees it with the canvas */ }
    }
    apply();
  }
  function load() {
    if (mod || loading || failed) return loading;
    loading = import(new URL("view3d/index.js", document.baseURI).href).then((m) => { mod = m.V3 || window.V3; return mod; }).catch((err) => {
      failed = true; loading = null;
      console.warn("3D view failed to load:", err);
      if (typeof showMsg === "function") showMsg("The 3D view could not start on this machine (" + (err && err.message || err) + ").", "bad");
      setWant(false);
      return null;
    });
    return loading;
  }
  // the page shows the 3D canvas only once the map is built and the first frame drawn
  function apply() {
    const on = api.on;
    if (cv) cv.style.display = on ? "block" : "none";
    const fl = document.getElementById("fogLayer");
    if (fl) fl.style.display = on ? "none" : "";                  // (3D: the fog is drawn into the picture)
    for (const f of listeners) f(on);
  }
  async function begin(G) {
    const m = await load();
    if (!m || game !== G || !want) return;
    try {
      await m.start(G, canvas3d(), { quality, progress: (f, what) => { if (api.onProgress) api.onProgress(f, what); } });
      if (game !== G || !want) return;
      ready = true; apply();
      if (m.setSmooth) { m.setSmooth(smooth); m.setSharp(sharp); }     // [qa9] (a choice made since the page loaded)
    } catch (err) {
      console.error(err); failed = true;
      if (typeof showMsg === "function") showMsg("The 3D view could not start: " + (err && err.message || err), "bad");
      setWant(false);
    }
  }
  function setWant(v) {
    v = !!v && ok && !failed;
    if (v === want && (!v || ready || loading)) { return; }
    want = v;
    if (want) keep("3d");
    if (!want) halt();
    else if (game) begin(game);
    else load();
  }
  const api = {
    get ok() { return ok; },
    get want() { return want; },
    get on() { return want && ready && !!mod; },
    get mod() { return mod; },
    get quality() { return quality; },
    onChange(f) { listeners.push(f); },
    // a new game: build its map in 3D if the 3D view is wanted
    // (resolves when the 3D map is built, or at once without it: the page tells the server it has loaded then)
    gameStart(G) {
      game = G; lost = 0; halt();
      if (!want) return Promise.resolve();
      // the 2D view underneath (drawn until the 3D one is ready, and the fallback) is the top-down one: the oblique
      // view's offsets (muzzles at height, lifted aircraft) are 2D-only; OV.on writes its choice, the 3D one is kept
      api.quiet = true; OV.on = false; api.quiet = false;
      try { localStorage.setItem(KEY, "3d"); } catch (e) { /* */ }
      return begin(G);
    },
    gameEnd() { game = null; halt(); },
    // \ and Menu -> View: top-down -> oblique -> 3D -> top-down. Returns the view's name.
    cycle() {
      if (want) { setWant(false); OV.on = false; keep("topdown"); return "topdown"; }
      if (!OV.on) { OV.on = true; keep("oblique"); return "oblique"; }
      if (!ok) { OV.on = false; return "topdown"; }
      api.quiet = true; OV.on = false; api.quiet = false;          // (the 3D view reads the map in top-down terms)
      setWant(true);
      return "3d";
    },
    name() { return want ? "3D" : OV.on ? "Oblique" : "Top-down"; },
    // the quality setting: "auto" (a short frame-time probe picks high, medium or low) or one of them
    setQuality(v) {
      quality = ["auto", "high", "medium", "low"].includes(v) ? v : "auto";
      try { localStorage.setItem(QKEY, quality); } catch (e) { /* */ }
      if (mod && ready) mod.setQuality(quality);
    },
    // [qa9] Smoothing on / off and Sharpness 0..1 (see above)
    get smooth() { return smooth; },
    get sharp() { return sharp; },
    setSmooth(on) {
      smooth = !!on;
      try { localStorage.setItem("ba.taa", smooth ? "1" : "0"); } catch (e) { /* */ }
      if (mod && ready && mod.setSmooth) mod.setSmooth(smooth);
    },
    setSharp(v) {
      if (num(v) == null) return;
      sharp = num(v);
      try { localStorage.setItem("ba.sharp", String(sharp)); } catch (e) { /* */ }
      if (mod && ready && mod.setSharp) mod.setSharp(sharp);
    },
    cycleQuality() { const L = ["auto", "high", "medium", "low"]; api.setQuality(L[(L.indexOf(quality) + 1) % L.length]); },
    qualityLabel() {
      const used = mod && ready ? mod.tier() : null;
      return "3D quality: " + quality[0].toUpperCase() + quality.slice(1) + (quality === "auto" && used ? " (" + used[0].toUpperCase() + used.slice(1) + ")" : "");
    },
    quiet: false,
  };
  // a remembered or asked-for 3D view: start fetching the module now, while the lobby is up
  if (want) load();
  return api;
})();
