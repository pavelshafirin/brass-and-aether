// Brass & Aether, oblique view: the part that knows the game. It decides whether the oblique view is on, bakes what
// the art files registered (OB.unit / OB.building / OB.prop, see oblique/core.js and README.md) into sprites at the
// screen's scale, picks each unit's pose and frame from its snapshot state, gives the game the 3D muzzle point of
// every shot, records where everything was drawn so clicks and box selection hit what you see (front to back), draws
// the player-coloured silhouettes of units hidden behind buildings, and measures how far each building, tree and
// cliff rises above what stands behind it (the height budget). game.js calls it; nothing here changes the game.
//
// The map is drawn exactly as in the top-down view (ground 1:1, same camera); only things with height differ: they
// rise from their ground point by z * C (OB.C) screen px per real px of height. Kinds with no oblique art yet are
// drawn with the top-down art (render.js / buildings/*.js), so the game always works in both views.
"use strict";
const OV = (() => {
  const { S, C, TAU } = OB;
  const T = 32, DIRS = 16;
  const KEY = "ba.view";
  // the oblique view is the game's default look; a player who switched to top-down (\ or the menu) keeps it
  let on = true;
  try { on = localStorage.getItem(KEY) !== "topdown"; } catch (e) { /* storage blocked: the default */ }
  const listeners = [];
  function setOn(v) {
    v = !!v;
    if (v === on) return;
    on = v;
    try { localStorage.setItem(KEY, on ? "oblique" : "topdown"); } catch (e) { /* not remembered */ }
    for (const f of listeners) f(on);
  }

  // ---------------------------------------------------------------- time of day
  // A map's hour comes from its theme (snowy maps are moonlit, autumn and volcanic ones at dusk, the rest by day), or
  // from TOD_MAP by map id; lighting.js lights the world by it. A debug override: ?tod=day|dusk|night in the URL, or
  // Shift+\ in the game (OV.cycleTod: day, dusk, night, back to the map's own).
  const TODS = ["day", "dusk", "night"];
  const TOD_THEME = { temperate: "day", desert: "day", autumn: "dusk", volcanic: "dusk", snow: "night" };
  const TOD_MAP = { CX: "night" };
  let todMap = "day", todForce = null;
  try { const q = new URLSearchParams(location.search).get("tod"); if (TODS.includes(q)) todForce = q; } catch (e) { /* no URL */ }
  function setMapTod(theme, id) { todMap = TOD_MAP[id] || TOD_THEME[theme] || "day"; return todMap; }
  function cycleTod() { const i = todForce ? TODS.indexOf(todForce) + 1 : 0; todForce = i < TODS.length ? TODS[i] : null; return todForce; }
  function setTod(t) { todForce = TODS.includes(t) ? t : null; }

  // an art def's optional hook that threw: logged once per kind and hook, the frame goes on without it
  const artErrs = new Set();
  function artError(kind, hook, err) { const k = kind + "." + hook; if (artErrs.has(k)) return; artErrs.add(k); console.error("oblique art " + k + ":", err); }

  // ---------------------------------------------------------------- data helpers
  const D = () => window.GAME_DATA;
  const udata = (k) => D().units[k];
  const bdata = (k) => D().buildings[k];
  const hasUnit = (k) => !!OB.UNITS[k];
  const hasBld = (k) => !!OB.BUILDINGS[k];
  const hasProp = (k) => !!OB.PROPS[k];
  // flying height of an aircraft (real px): its art's `alt`, else one shared height so top-down art flies too
  const AIR_ALT = 46;
  function alt(e) {
    const d = OB.UNITS[e.kind];
    let a = d && d.alt != null ? d.alt : AIR_ALT;
    if (e.alt != null) a *= e.alt;                     // a landing dragon (the client eases e.alt toward 0)
    if (e.kind === "roc" && (e.fl & (1 << 18))) a *= 0.45;      // a diving roc swoops low
    return a;
  }
  // how far above its ground point (screen px at zoom 1) an aircraft is drawn (0 for ground units or top-down view)
  const lift = (e) => on && e && e.air ? alt(e) * C : 0;
  // the screen height of a unit's model (top of the head / turret / sail) above its ground point, at zoom 1
  function topOf(e) {
    const d = OB.UNITS[e.kind];
    if (d && on) return (d.top || 24) * (d.sc || 1) * C + lift(e);
    return e.r * (e.air ? 1.25 : 1.05) + lift(e);
  }
  // the height (real px) a shot aimed at e should hit: about the middle of its body
  function hitZ(e) {
    if (!e) return 0;
    if (e.isBld) { const d = OB.BUILDINGS[e.kind]; return d && d.hit != null ? d.hit : 14; }
    const d = OB.UNITS[e.kind];
    const body = d ? (d.hit != null ? d.hit : (d.top || 24) * 0.55) * (d.sc || 1) : Math.max(8, e.r * 0.9);
    return body + (e.air ? alt(e) : 0);
  }

  // ---------------------------------------------------------------- baking
  // Sprites are baked at a scale K (canvas px per map px) that is a power of sqrt(2) at or above the screen's scale
  // (devicePixelRatio x zoom): zooming within a step never re-bakes, crossing one drops the cache and the kinds on
  // screen re-bake lazily, a few per frame (BAKE_MS), the rest drawn from the nearest frame already baked.
  // Bake spikes are kept off the frame three ways: (1) a sprite not baked yet falls back to one that is (another frame
  // of the pose, the idle pose, the next facing, a lighter damage bucket, an earlier construction step, the same
  // sprite from before the last zoom step), and is baked only within the frame's budget; a bake is forced only when
  // nothing at all can stand in. (2) A queue bakes ahead, with what the frame leaves of the budget (and in idle time):
  // each unit kind and colour seen gets its idle pose in all 16 facings, then its walk; the game queues every
  // player's faction at the start (prebakeKinds). (3) A unit's shadow is baked from fewer frames than its body.
  // Each zoom step's cache is kept when the zoom leaves it (while memory allows: the steps not in use go first,
  // the one left longest ago first), so zooming out and back in again finds its sprites baked. A prop sprite whose key
  // names its own scale ("p|kind|v|k": the trees drawn again over what stands behind them, baked at 2 whatever the
  // zoom) is the same at every step and goes along. (?zoomcache=0: each step's cache dropped on leaving, as before.)
  let K = 0;
  let cache = newCache();                  // key -> sprite { cv, ax, ay (anchor, canvas px), k, marks, emits, px (pixels) }
  let old = null;                          // the cache from before the last zoom step: stand-ins, drawn rescaled
  const steps = new Map();                 // K -> that step's cache (the current one included), the least recent first
  const KEEP_STEPS = !(typeof location !== "undefined" && /[?&]zoomcache=0\b/.test(location.search));
  const MAX_PIXELS = 24e6;                 // ~96 MB of sprite canvases at most, all kept steps together; the least recently used go first
  function newCache() { const c = new Map(); c.px = 0; return c; }       // (px: the pixels of the sprites it holds)
  const keptPx = () => { let n = 0; for (const c of steps.values()) n += c.px; return n; };
  const BAKE_MS = 6;                       // ms of baking per frame before falling back to frames already baked
  let spent = 0, baked = 0;
  const stats = { bakes: 0, bakeMs: 0, wMs: 0, forced: 0, flat: 0, pre: 0, frames: 0, drawMs: 0, byKind: {}, slow: [] };
  function setScale(z) {
    const want = Math.pow(2, Math.ceil(Math.log2(Math.max(0.25, z)) * 2 - 0.05) / 2);
    if (want !== K) {
      const had = K, prev = cache; K = want;
      if (had) old = prev;
      if (!KEEP_STEPS) steps.clear();
      const back = steps.get(want);
      steps.delete(want);
      cache = back || newCache();
      steps.set(want, cache);
      // (the props baked at their own scale, shared: counted in the step they were baked in until it goes; those
      // from before the first frame, the terrain's trees, here)
      if (KEEP_STEPS) for (const [k, v] of prev) if (k[0] === "p" && k[1] === "|" && !cache.has(k)) { cache.set(k, v); if (!had) cache.px += v.cv.width * v.cv.height; }
      seen.clear(); lastBld.clear(); bakerClear();
    }
  }
  function beginFrame(z) { setScale(z); spent = 0; baked = 0; bakerFlush(); }
  function canBake() { return spent < BAKE_MS; }
  // a sprite from the cache, null when it is not baked and the frame's budget is spent (the caller falls back), or
  // undefined: bake it now. Forced (nothing else can stand in) with the budget spent: the same sprite from before the
  // last zoom step if there is one, else baked (counted in stats.forced).
  function lookup(key, force) {
    const sp = get(key);
    if (sp) return sp;
    if (canBake()) return undefined;
    if (!force) return null;
    if (ahead) return undefined;                                   // (baking ahead: its own time budget)
    const o = old && old.get(key);
    if (o) return o;
    stats.forced++;
    return undefined;
  }
  function put(key, sp) {
    const kk = key.slice(0, key.indexOf("|", key.indexOf("|") + 1)), bk = stats.byKind[kk] || (stats.byKind[kk] = { n: 0, ms: 0 });
    bk.n++; bk.ms += sp.ms || 0;
    if (sp.ms > 50 && sp.cv.getContext && stats.slow.length < 30) stats.slow.push(key + " " + Math.round(sp.ms));   // (timing(): slow bakes on the page)
    cache.set(key, sp); cache.px += sp.cv.width * sp.cv.height;
    if (key[0] === "b" && key[1] === "|") lastBld.set(key.replace(GRADE_TAIL, ""), sp);
    if (!KEEP_STEPS && old && cache.px > MAX_PIXELS * 0.5) old = null;
    if (KEEP_STEPS && keptPx() > MAX_PIXELS) {
      // the other steps first, the one left longest ago first (a shared prop sprite moves to this step's count)
      for (const [k2, c2] of steps) {
        if (keptPx() <= MAX_PIXELS * 0.8) break;
        if (c2 === cache) continue;
        for (const [kk, v] of c2) if (cache.get(kk) === v && kk[0] === "p") cache.px += v.cv.width * v.cv.height;
        steps.delete(k2);
        if (old === c2) old = null;
      }
    }
    if (cache.px > MAX_PIXELS) for (const [k, v] of cache) { if (cache.px <= MAX_PIXELS * 0.8) break; cache.delete(k); cache.px -= v.cv.width * v.cv.height; }
    return sp;
  }
  function get(key) { const sp = cache.get(key); if (sp) { cache.delete(key); cache.set(key, sp); } return sp; }
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  // run a drawing into a fresh canvas of w x h map px around the anchor (ax, ay map px from its top-left) at scale k
  function bake(w, h, ax, ay, k, draw, mode) {
    const t0 = performance.now();
    const cv = canvas(w * k, h * k), g = cv.getContext("2d");
    g.lineJoin = "round";
    const p = new OB.Pen(g, k, ax * k, ay * k, mode);
    draw(p, g);
    if (mode !== "shadow") p.flush();
    const dt = performance.now() - t0;
    spent += dt; baked++; stats.bakes++; stats.bakeMs += dt;
    return { cv, ax: ax * k, ay: ay * k, k, marks: p.marks, emits: p.emits, lights: p.lights.length ? p.lights : null, ms: dt };
  }

  // ---------------------------------------------------------------- the baker off the page's thread
  // Unit sprites are most of the baking (16 facings x every frame of every pose x every owner's colour, a few ms each
  // for a big kind), and baked on the page they took whole frames from the game when a battle brought new kinds and
  // poses on screen: units slid along in a stand-in pose and the frame rate dipped just when it mattered. So they
  // are baked in a worker (oblique/bake_worker.js: the same art files, drawn into OffscreenCanvas) and come back as
  // ImageBitmaps a frame or two later; meanwhile the unit is drawn with the nearest sprite already baked (spriteFor's
  // stand-ins) or, the very first moment a kind is seen, with its top-down art, never with a stall. Buildings, props
  // and the bench's own bakes stay on the page. Without workers or OffscreenCanvas (or with ?bakeworker=0 in the
  // URL) everything is baked on the page, within the frame's budget, as before.
  const DIR = (() => { try { return document.currentScript.src.replace(/[^/]*$/, ""); } catch (e) { return "oblique/"; } })();
  const BW = { bld: false, w: null, ready: false, failed: null, gen: 0, out: [], pending: new Map(), bad: new Set(), sent: 0, got: 0, ms: 0, late: 0 };
  const BW_MAX = 600;                     // jobs in flight at most (bake-ahead stops feeding the worker past it)
  function startBaker() {
    if (BW.w || BW.failed) return;
    try {
      if (typeof Worker !== "function" || typeof OffscreenCanvas !== "function" || /[?&]bakeworker=0\b/.test(location.search)) throw new Error("not available");
      const w = BW.w = new Worker(DIR + "bake_worker.js");
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.ready) { BW.ready = true; return; }
        if (m.failed) { bakerFail(m.failed); return; }
        for (const r of m.res || []) {
          BW.pending.delete(r.key);
          if (r.gen !== BW.gen) continue;                           // (baked for the scale before the last zoom step)
          if (r.err) { BW.bad.add(r.key); artError(r.key.split("|")[1], "draw", r.err); continue; }
          BW.got++; BW.ms += r.ms;
          const sp = { cv: r.bm, ax: r.ax, ay: r.ay, k: r.k, marks: r.marks, emits: r.emits, lights: r.lights, ms: r.ms, pose: r.key.split("|")[r.key[1] === "s" ? 3 : 4] };
          if (r.otop != null) sp.otop = r.otop;                       // (a building's opaque top: bldTop)
          if (!cache.has(r.key)) put(r.key, sp);
          if (r.holes && OB.CONCORD_HOLES) OB.CONCORD_HOLES.set(r.holes[0], r.holes[1]);   // (where a damaged roof smokes)
          stats.bakes++; stats.wMs += r.ms;
        }
      };
      w.onerror = (ev) => { if (ev.preventDefault) ev.preventDefault(); bakerFail(ev.message || "worker error"); };
    } catch (err) { BW.failed = String(err.message || err); }
  }
  function bakerFail(why) {
    BW.failed = why; BW.ready = false; BW.pending.clear(); BW.out.length = 0;
    try { BW.w && BW.w.terminate(); } catch (e) { /* gone */ }
    console.warn("oblique view: baking on the page (" + why + ")");
  }
  function bakerClear() { BW.gen++; BW.pending.clear(); BW.out.length = 0; if (BW.w && BW.ready) BW.w.postMessage({ clear: 1, gen: BW.gen }); }
  // the jobs asked for this frame go to the worker in one message
  function bakerFlush() {
    if (!BW.out.length || !BW.ready) return;
    BW.w.postMessage({ jobs: BW.out }); BW.sent += BW.out.length; BW.out = [];
  }
  const useBaker = (key) => BW.ready && !BW.bad.has(key);
  // ask the worker for a unit sprite (or its shadow, or an overlay part): now (a unit on screen needs it) or ahead
  function bakeLater(key, kind, col, dir, st, v, o, soon) {
    const had = BW.pending.get(key);
    if (had !== undefined && (had || !soon)) return;
    if (!soon && BW.pending.size >= BW_MAX) return false;
    BW.pending.set(key, !!soon);
    const d = OB.UNITS[kind], [hw, up, dn] = ubox(d), a = d.alt || 0, shadow = o === "shadow";
    const sx = (up / C + a) * OB.SHX;
    BW.out.push(shadow
      ? { key, kind, w: hw * 2 + sx, h: dn + hw + (up / C + a) * OB.SHY * S, ax: hw, ay: hw, k: K, alt: a, yaw: yawOfDir(dir), st: drawState(d, "#000", dir, st, v), mode: "shadow", now: !!soon, gen: BW.gen }
      : { key, kind, w: hw * 2, h: up + dn + a * C, ax: hw, ay: up + a * C, k: K, alt: a, yaw: yawOfDir(dir), st: drawState(d, col, dir, st, v), only: o || undefined, now: !!soon, gen: BW.gen });
    return true;
  }
  startBaker();

  // ---------------------------------------------------------------- units
  // quantise a map facing to one of 16 screen directions; returns [dir, yaw (real)]
  function dirOf(face) { const d = ((Math.round(face / (TAU / DIRS)) % DIRS) + DIRS) % DIRS; return d; }
  const yawOfDir = (d) => OB.yawOf(d * TAU / DIRS);
  // the size of a unit's sprite canvas around its ground point (map px at zoom 1): [half width, up, down]. Art that
  // reaches past it is cut off, so a kind whose wings or tail swing out beyond its height (a wing raised on the far
  // side reaches as far up the screen as it is long) widens it with def.box { up, dn, w } (check every facing and frame:
  // the art review's box check)
  function ubox(d) {
    const u = udata(d.kind) || { radius: 0.5 }, sc = d.sc || 1, r = d.w != null ? d.w : Math.max(16, u.radius * T * 1.9) * sc;
    const up = (d.top || 30) * sc * C + 18 + (d.box && d.box.up || 0);
    return [r + 10 + (d.box && d.box.w || 0), up, r * S + 10 + (d.box && d.box.dn || 0)];
  }
  const POSE_DEF = { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 8, loop: true }, attack: { n: 4, dur: 0.3 }, death: { n: 6, dur: 0.9 }, cast: { n: 4, dur: 0.6 } };
  function poseOf(d, name) { const p = d.poses && d.poses[name]; return Object.assign({}, POSE_DEF[name] || POSE_DEF.cast, p); }
  // which pose and frame a unit shows now: attacking (for `dur` after a shot), casting (after a cast event), walking
  // (phase from the distance it has walked), or idle (a slow loop). Returns { pose, i (frame), f (0..1), n }
  const STD = { idle: 1, walk: 1, attack: 1, death: 1, fly: 1 };
  // the pose a cast (an ability) plays: def.castPose, or "cast", or the first pose that is none of the standard ones
  function castPose(d) {
    if (d._cast !== undefined) return d._cast;
    let c = d.castPose || (d.poses && d.poses.cast ? "cast" : null);
    if (!c && d.poses) for (const k in d.poses) if (!STD[k]) { c = k; break; }
    return (d._cast = c);
  }
  // which pose and frame a unit shows now: dying (e.deathT, a corpse the game keeps for the length of the pose),
  // casting (after a cast event), attacking (for the pose's `dur` after a shot, then holding the aim until the
  // weapon's cooldown has passed), walking (phase from the distance walked), flying (a loop) or idle (a slow loop).
  // Returns { pose, i (frame), f (0..1), n, dur }
  // Art may add (README): poses.morph (a Sprig giving itself: e.morph), casts { abilityName: poseName } (the cast
  // event names the ability: e.castAb), and state(e, now) -> { pose, f } or null, its own choice of pose from the
  // entity's state (bosses: a roar, a take-off, which gun fired), tried before the usual ones.
  function unitState(e, d, now) {
    if (e.deathT) { const nm = e.morph && d.poses && d.poses.morph ? "morph" : "death", P = poseOf(d, nm); return frameOf(nm, P, Math.min(0.999, (now - e.deathT) / 1000 / P.dur)); }
    if (d.state) {
      const r = d.state(e, now), P = r && poseOf(d, r.pose);
      // (a state that names when its pose began, r.t0, is hurried along like any attack or cast when the unit sets off)
      const f = r && (P.loop ? ((r.f % 1) + 1) % 1 : r.t0 != null ? hurry(e, Math.max(0, r.f), r.t0, now) : Math.max(0, r.f));
      if (r && (P.loop || f < 1)) return frameOf(r.pose, P, P.loop ? f : Math.min(0.999, f));
    }
    const sinceShot = e.fireT ? (now - e.fireT) / 1000 : 99;
    const cname = e.castT && d.poses ? (d.casts && e.castAb && d.casts[e.castAb]) || castPose(d) : null;
    if (cname) { const P = poseOf(d, cname), f = hurry(e, (now - e.castT) / 1000 / P.dur, e.castT, now); if (f < 1) return frameOf(cname, P, f); }
    const A = poseOf(d, "attack"), moving = walking(e);
    if (sinceShot < A.dur) { const f = hurry(e, sinceShot / A.dur, e.fireT, now); if (f < 1) return frameOf("attack", A, f); }
    const u = udata(e.kind);
    if (!moving && sinceShot < (u && u.cd || 1) + 0.4) return frameOf("attack", A, 0.999);      // holding the aim
    if (moving || (e.air && d.poses && d.poses.fly)) {
      const name = e.air && d.poses && d.poses.fly ? "fly" : "walk", P = poseOf(d, name);
      const f = name === "fly" ? ((now / 1000 + e.id * 0.37) / (P.dur || 0.8)) % 1 : walkPhase(e, strideOf(d, e));
      return frameOf(name, P, f);
    }
    const I = poseOf(d, "idle");
    return frameOf("idle", I, ((now / 1000 + e.id * 0.61) / I.dur) % 1);
  }
  // Walking: the sim says the unit moves (fl & 1) and it is drawn moving (e.wv, game.js walked(): the drawn speed in
  // real px/s), so a unit held fast in a crowd stands rather than treading the air. The phase is the ground it has
  // been drawn covering (e.walk, real px) over the art's stride, so the feet keep pace with it at any speed.
  const WALK_MIN = 5;                     // real px/s: below this a unit "moving" in the sim is drawn standing
  const walking = (e) => !!(e.fl & 1) && (e.wv == null || e.wv > WALK_MIN);
  // Setting off. A unit sent away straight after a shot or a cast doesn't finish the swing, the recoil, the stomp or
  // the cast in place: once it is moving after the pose began, the rest of the pose runs out fast (over HURRY s) and
  // the walk (or the flight) takes over. A unit already on the move when it fired or cast (shooting on the run, a
  // flier's pass, a landship's broadside) plays the pose through as before. What the pose threw off (flashes, smoke,
  // sparks, shots, rings and marks on the ground) is drawn by the game apart from the body and runs on where it is.
  // Both views: the oblique poses here (unitState, and an art state that names its start, r.t0), the top-down art
  // through the age of the latest shot (shotAgeOf, game.js R.setShotAge).
  const HURRY = 0.15;
  // when e set off (ms; 0 while it stands), noted whenever it is asked
  function setOff(e, now) { if (!e.isBld && walking(e)) { if (!e.mvT) e.mvT = now; } else e.mvT = 0; return e.mvT; }
  // f (0..1 through a pose begun at t0, ms) hurried along: as it is unless the unit set off after t0, then reaching
  // the end (1: over) HURRY s after it set off
  function hurry(e, f, t0, now) {
    const m = setOff(e, now);
    if (!m || m < t0) return f;
    const k = (now - m) / 1000 / HURRY;
    return k >= 1 ? 1 : f + (1 - f) * k;
  }
  // seconds since the latest shot or cast as the top-down art should see them: run on the same way, past every
  // swing, recoil and flourish (99) once the unit has been on its way HURRY s
  function shotAgeOf(e, now) {
    if (!e.fireT) return 99;
    const a = (now - e.fireT) / 1000, m = setOff(e, now);
    if (!m || m < e.fireT) return a;
    const k = (now - m) / 1000 / HURRY;
    return k >= 1 ? 99 : a + k / (1 - k) * 0.4;
  }
  const strideOf = (d, e) => (typeof d.stride === "function" ? d.stride(e) : d.stride) || 24;
  const walkPhase = (e, stride) => ((((e.walk || 0) / stride + (e.id || 0) * 0.13) % 1) + 1) % 1;
  function frameOf(pose, P, f) { const i = P.loop ? Math.floor(f * P.n) % P.n : Math.min(P.n - 1, Math.floor(f * P.n)); return { pose, i, f: P.n > 1 ? (P.loop ? i / P.n : i / (P.n - 1)) : 0, n: P.n, dur: P.dur || 1 }; }
  function variantOf(d, e) { return d.variant && e ? String(d.variant(e)) : ""; }
  // Overlays (README: `over`): a variant listed in def.over is not baked as a whole new set of sprites; the plain body
  // is drawn and the variant's own parts (what the art draws with p.part set: a carried load) are baked apart, small
  // and cheap, and laid with it: "back" behind the body when it faces the viewer and over it when it faces away,
  // "front" over it facing the viewer (hidden facing away), "top" always over it.
  const overOf = (d, v) => v && d.over && d.over[v] ? d.over[v] : null;
  const bodyVar = (d, v) => overOf(d, v) ? "" : v;
  const facesViewer = (dir) => dir > 0 && dir < DIRS / 2;          // (1 .. 4 south, toward the viewer .. 7)
  function overSprite(kind, col, dir, st, v, part) {
    const key = "uo|" + kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v + "|" + part;
    if (useBaker(key)) { const c = get(key); if (!c) bakeLater(key, kind, col, dir, st, v, part, true); return c || null; }
    let sp = lookup(key, false);
    if (sp !== undefined) return sp;
    const d = OB.UNITS[kind], [hw, up, dn] = ubox(d), a = d.alt || 0;
    sp = bake(hw * 2, up + dn + a * C, hw, up + a * C, K, (p) => {
      p.only = part;
      p.tr(0, 0, a); p.rz(yawOfDir(dir)); if (d.sc) p.sc(d.sc);
      d.draw(p, drawState(d, col, dir, st, v));
    });
    return put(key, sp);
  }
  // draw a unit's overlay parts that go before (when = 0) or after (1) its body
  function drawOver(ctx, d, kind, col, dir, st, v, when, X, Y) {
    const parts = overOf(d, v); if (!parts) return;
    const fv = facesViewer(dir);
    for (const part of parts.split(" ")) {
      const w = part === "back" ? (fv ? 0 : 1) : part === "front" ? (fv ? 1 : -1) : 1;
      if (w !== when) continue;
      const sp = overSprite(kind, col, dir, st, v, part);
      if (sp) ctx.drawImage(sp.cv, X - sp.ax / sp.k, Y - sp.ay / sp.k, sp.cv.width / sp.k, sp.cv.height / sp.k);
    }
  }
  // the state handed to a unit's draw(p, s): which pose, how far through it, its owner's colour, the facing
  function drawState(d, col, dir, st, v) {
    return { pose: st.pose, f: st.f, i: st.i, n: st.n, t: st.f * (st.dur || 1), col, dir, yaw: yawOfDir(dir), v, air: !!d.alt };
  }
  function unitSprite(kind, col, dir, st, v, force) {
    const key = "u|" + kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v;
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    const d = OB.UNITS[kind], [hw, up, dn] = ubox(d), a = d.alt || 0;
    sp = bake(hw * 2, up + dn + a * C, hw, up + a * C, K, (p) => {
      p.tr(0, 0, a); p.rz(yawOfDir(dir)); if (d.sc) p.sc(d.sc);
      d.draw(p, drawState(d, col, dir, st, v));
    });
    sp.pose = st.pose;
    return put(key, sp);
  }
  // a unit's shadow (colour-blind), thrown from its flying height onto the ground under it
  function unitShadow(kind, dir, st, v, force) {
    const key = "us|" + kind + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v;
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    const d = OB.UNITS[kind], [hw, up, dn] = ubox(d), a = d.alt || 0, sx = (up / C + a) * OB.SHX;
    sp = bake(hw * 2 + sx, dn + hw + (up / C + a) * OB.SHY * S, hw, hw, K, (p) => {
      p.tr(0, 0, a); p.rz(yawOfDir(dir)); if (d.sc) p.sc(d.sc);
      d.draw(p, drawState(d, "#000", dir, st, v));
    }, "shadow");
    return put(key, sp);
  }
  // the sprite to show for e now, falling back to frame 0 of the pose, then to idle, when the bake budget is spent
  // (fallbacks without baking: frame 0 of the pose, the idle pose, the next facings, the plain variant)
  function spriteFor(e, col, now, shadow) {
    const d = OB.UNITS[e.kind], dir = dirOf(e.face || 0), ov = variantOf(d, e), v = bodyVar(d, ov);
    let st = unitState(e, d, now);
    if (!shadow) noteSeen(e.kind, col);
    // a shadow changes little from frame to frame: one frame for idle and attack, every other one of a walk
    if (shadow && (st.pose === "idle" || st.pose === "attack") && st.i) st = Object.assign({}, st, { i: 0, f: 0 });
    else if (shadow && st.n >= 6 && (st.pose === "walk" || st.pose === "fly") && st.i % 2) st = Object.assign({}, st, { i: st.i - 1, f: (st.i - 1) / st.n });
    const f = shadow ? (k, c, dr, s, vv, force) => unitShadow(k, dr, s, vv, force) : unitSprite;
    const key = shadow ? "us|" + e.kind + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v : "u|" + e.kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v;
    const async = useBaker(key);
    let sp = async ? get(key) : f(e.kind, col, dir, st, v, false);
    if (!sp && async) bakeLater(key, e.kind, col, dir, st, v, shadow ? "shadow" : "", true);
    if (!sp) {
      // stand-ins, nearest first: another frame of the same pose and facing (a walk keeps walking), its first frame,
      // the idle pose, the next facings, the plain variant, the same sprite from before the last zoom step
      const I0 = { pose: "idle", i: 0, f: 0, n: poseOf(d, "idle").n, dur: poseOf(d, "idle").dur };
      const tries = [];
      if (st.n > 1 && st.pose !== "death") for (const k of [-1, 1, -2, 2, -3, 3, 4]) { const i = st.i + k; if (i >= 0 && i < st.n || (st.pose === "walk" || st.pose === "fly")) tries.push([dir, Object.assign({}, st, { i: ((i % st.n) + st.n) % st.n }), v]); }
      tries.push([dir, Object.assign({}, st, { i: 0, f: 0 }), v], [dir, I0, v]);
      for (const k of [1, -1, 2, -2]) tries.push([(dir + k + DIRS) % DIRS, st, v], [(dir + k + DIRS) % DIRS, I0, v]);
      if (v) tries.push([dir, st, ""], [dir, I0, ""]);
      if (st.pose !== "walk" && poseOf(d, "walk").n) tries.push([dir, { pose: "walk", i: 0, f: 0 }, v]);
      for (const [dr, s2, vv] of tries) if ((sp = cached(shadow, e.kind, col, dr, s2, vv))) break;
      if (!sp && old) sp = old.get(key) || null;
      // last, what this unit was drawn as a moment ago (a held frame reads as nothing; a change of art does not)
      const last = shadow ? e._obSh : e._obSp;
      if (!sp && last && last[0] === e.kind && now - last[2] < 1500) sp = last[1];
    }
    if (sp) { if (shadow) e._obSh = [e.kind, sp, now]; else e._obSp = [e.kind, sp, now]; }
    if (!sp && !async) sp = f(e.kind, col, dir, st, v, true);
    if (!sp) stats.flat++;
    return { sp, st, dir, d, ov: ov !== v ? ov : "" };
  }
  function cached(shadow, kind, col, dir, st, v) {
    return get(shadow ? "us|" + kind + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v : "u|" + kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v);
  }

  // an entity's lights(st), asked a few times a second rather than every frame (the list is in its local frame, so it
  // still follows the entity; a flicker or a sweep steps at that rate, which reads the same in the dark)
  const LIGHTS_MS = 90;
  function lightsOf(e, now, fn) {
    if (e._lk === e.kind && now - e._lt < LIGHTS_MS) return e._ll;
    e._lk = e.kind; e._lt = now + ((e.id || 0) % 7) * 9; e._ll = fn();   // (staggered by id: not all on one frame)
    return e._ll;
  }

  // ---------------------------------------------------------------- baking ahead
  const preHi = [], preLo = [], preBg = [], seen = new Set();          // (seen: idle, then walk; the start's list last)
  const AHEAD_MS = 3;                      // ms a frame gives to baking ahead at most (more in idle time)
  let ahead = false;
  // a unit kind in a colour seen for the first time: its idle pose (and shadow) in every facing soon, its walk later
  // (the plain variant only: variants such as a turret's angle or a cargo come and go, and baking every one of them
  // ahead would fill the memory with sprites never shown)
  function noteSeen(kind, col) {
    const key = kind + "|" + col, v = "";
    if (seen.has(key)) return;
    seen.add(key);
    const d = OB.UNITS[kind]; if (!d) return;
    const W = poseOf(d, d.alt && d.poses && d.poses.fly ? "fly" : "walk");
    idleAhead(kind, col, preHi);
    const wn = d.alt && d.poses && d.poses.fly ? "fly" : "walk";
    for (let i = 0; i < W.n; i++) for (let dir = 0; dir < DIRS; dir++) {
      const s = frameOf(wn, W, (i + 0.5) / W.n);
      preLo.push(() => aheadUnit(kind, col, dir, s, v, !(i % 2)));
    }
    // and the first frame of its attack (the shot's own frame) in every facing: a unit opens fire within seconds
    const A = poseOf(d, "attack"), s0 = frameOf("attack", A, 0);
    for (let dir = 0; dir < DIRS; dir++) preLo.push(() => aheadUnit(kind, col, dir, s0, v, true));
  }
  function idleAhead(kind, col, q) {
    const d = OB.UNITS[kind]; if (!d) return;
    const s0 = frameOf("idle", poseOf(d, "idle"), 0);
    for (let dir = 0; dir < DIRS; dir++) q.push(() => aheadUnit(kind, col, dir, s0, "", true));
  }
  // a sprite (and its shadow) baked ahead: by the worker when it runs (false: it has enough in hand, try again
  // later), else here and now
  function aheadUnit(kind, col, dir, s, v, withShadow) {
    const key = "u|" + kind + "|" + col + "|" + dir + "|" + s.pose + "|" + s.i + "|" + v, skey = "us|" + kind + "|" + dir + "|" + s.pose + "|" + s.i + "|" + v;
    if (useBaker(key)) {
      if (!cache.has(key) && bakeLater(key, kind, col, dir, s, v, "", false) === false) return false;
      if (withShadow && !cache.has(skey)) bakeLater(skey, kind, col, dir, s, v, "shadow", false);
      return true;
    }
    unitSprite(kind, col, dir, s, v, true); if (withShadow) unitShadow(kind, dir, s, v, true);
    return true;
  }
  // a building's body baked ahead: by the worker when it is on (false: not yet started, or enough in hand: later)
  function aheadBld(kind, col, n) {
    if (BW.bld && !BW.ready && !BW.failed) return false;
    const key = "b|" + kind + "|" + col + "|" + n + "||0" + gradeKey(), d = OB.BUILDINGS[kind];
    if (bldAsync(key)) return cache.has(key) || bldLater(key, kind, "body", n, Object.assign(bldState(d, null, col, n), { v: "", dmg: 0, hp: 1 }), false);
    bldSprite(kind, col, n, "", true, 0);
    return true;
  }
  // every unit and building a player could field (the game calls it at the start): [[kind, col, isBuilding, size]]
  function prebakeKinds(list) {
    for (const [kind, col, isBld, n] of list) {
      if (isBld) { if (OB.BUILDINGS[kind]) preBg.push(() => aheadBld(kind, col, n)); }
      else if (OB.UNITS[kind]) idleAhead(kind, col, preBg);         // (its walk once it is seen)
    }
  }
  // the queue's turn: what the frame left of its bake budget (game.js calls it after drawing), never past a share of
  // the sprite memory
  function bakeAhead(ms) {
    const n0 = stats.pre, until = performance.now() + (ms == null ? Math.max(0, Math.min(AHEAD_MS, BAKE_MS - spent)) : ms);
    ahead = true;
    while ((preHi.length || preLo.length || preBg.length) && performance.now() < until && cache.px < MAX_PIXELS * 0.6) {
      const q = preHi.length ? preHi : preLo.length ? preLo : preBg, job = q.shift();
      let r;
      try { r = job(); stats.pre++; } catch (err) { /* (a kind's art error shows when it is drawn) */ }
      if (r === false) { q.unshift(job); break; }
    }
    ahead = false;
    bakerFlush();
    return stats.pre - n0;
  }
  if (typeof requestIdleCallback === "function") {
    const idle = (dl) => { if (on && K) { while ((preHi.length || preLo.length || preBg.length) && dl.timeRemaining() > 3 && cache.px < MAX_PIXELS * 0.6) if (!bakeAhead(2)) break; } requestIdleCallback(idle, { timeout: 500 }); };
    requestIdleCallback(idle, { timeout: 500 });
  }
  // draw a unit's oblique sprite with its ground point at (x, y) map px (the ctx is in the world transform). The
  // shadow goes in drawUnitShadow, before every body (so no shadow falls across a unit in front).
  function drawUnit(ctx, e, col, now, x, y) {
    const { sp, st, d, dir, ov } = spriteFor(e, col, now, false);
    const ly = lift(e) - alt(e) * C * (d.alt ? 1 : 0);     // art with its own `alt` is baked at that height
    const bob = e.air ? Math.sin(now / 1000 * 1.6 + e.id) * 1.5 : 0;
    const X = x == null ? e.x : x, Y = (y == null ? e.y : y) - (e.air ? ly : 0) + bob;
    if (!sp) return drawFlat(ctx, e, col, now, X, (y == null ? e.y : y) - lift(e) + bob, st);
    if (ov) drawOver(ctx, d, e.kind, col, dir, st, ov, 0, X, Y);
    ctx.drawImage(lightSprite(sp.cv), X - sp.ax / sp.k, Y - sp.ay / sp.k, sp.cv.width / sp.k, sp.cv.height / sp.k);
    if (ov) drawOver(ctx, d, e.kind, col, dir, st, ov, 1, X, Y);
    let ls = null;
    const lstate = () => ls || (ls = Object.assign(drawState(d, col, dir, st, variantOf(d, e)), { now: now / 1000, e }));
    let liveLights = null;
    if (d.live) {
      const p = new OB.Pen(ctx, 1, X, Y - (d.alt ? d.alt * C : 0), "lit");
      p.rz(yawOfDir(dirOf(e.face || 0))); if (d.sc) p.sc(d.sc);
      d.live(p, lstate());
      p.flush();
      if (p.lights.length) liveLights = p.lights;
    }
    // its light (lighting.js): the lights baked with the sprite (p.light), its live overlay's and its def's lights(s),
    // and its sprite for a rim; once a frame (not again for a hit flash or a silhouette); a cloaked unit's lights are
    // faint and it gets no rim (that would give it away)
    if (typeof LIGHT !== "undefined" && LIGHT.active() && LIGHT.once(e)) {
      const cloaked = e.fl & (1 << 16), lk = e.lightK == null ? (cloaked ? 0.3 : 1) : e.lightK, dim = (list) => lk !== 1 ? list.map((l) => Object.assign({}, l, { a: (l.a == null ? 1 : l.a) * lk })) : list;
      const flat = { x: X, y: Y - bob, yaw: 0, sc: 1, z0: 0, own: e.id, bob };
      if (sp.lights) LIGHT.addLocal(dim(sp.lights), flat);
      if (liveLights) LIGHT.addLocal(dim(liveLights), Object.assign({}, flat, { z0: d.alt || 0 }));
      if (d.lights) {
        let list = null;
        try { list = lightsOf(e, now, () => d.lights(lstate())); } catch (err) { artError(e.kind, "lights", err); }
        if (list) LIGHT.addLocal(dim(list), { x: X, y: Y - bob, yaw: yawOfDir(dirOf(e.face || 0)), sc: d.sc || 1, z0: d.alt || 0, own: e.id, bob });
      }
      if (!cloaked && e.lightK == null) LIGHT.unit(sp, X - sp.ax / sp.k, Y - sp.ay / sp.k, sp.cv.width / sp.k, sp.cv.height / sp.k, X, Y - (topOf(e) - lift(e)) * 0.5 - (d.alt ? d.alt * C : 0), e.id);
    }
    e._ov = { sp, st };
    return [X - sp.ax / sp.k, Y - sp.ay / sp.k, X - sp.ax / sp.k + sp.cv.width / sp.k, Y - sp.ay / sp.k + sp.cv.height / sp.k];
  }
  // a unit whose kind has no sprite baked at all yet (the moment it is first seen, while the worker bakes): its
  // top-down art, standing up at the same slant as the top-down view draws it, rather than a stall
  function drawFlat(ctx, e, col, now, X, Y, st) {
    const sc = R.unitScale(e.kind), r = e.r || 10;
    ctx.save(); ctx.translate(X, Y - r * 0.4); ctx.scale(1, R.TILT); ctx.rotate(e.face || 0); ctx.scale(sc, sc);
    try { R.unit(ctx, e.kind, col, (e.anim || 0) + e.id, e.fl, now / 1000 + e.id * 0.37, e.turret != null ? e.turret - e.face : 0); } catch (err) { artError(e.kind, "flat", err); }
    ctx.restore();
    e._ov = { sp: null, st };
    return [X - r * 1.2, Y - r * 2, X + r * 1.2, Y + r * 0.8];
  }
  function drawUnitShadow(ctx, e, now) {
    const { sp, d } = spriteFor(e, "#000", now, true);
    if (!sp) return;
    const ly = e.air && !d.alt ? alt(e) : 0;              // top-down-height fallback: shift by the shared altitude
    const X = e.x + ly * OB.SHX, Y = e.y + ly * OB.SHY * S;
    ctx.drawImage(sp.cv, X - sp.ax / sp.k, Y - sp.ay / sp.k, sp.cv.width / sp.k, sp.cv.height / sp.k);
  }

  // ---------------------------------------------------------------- muzzles
  // A frame's marks without baking it (the worker bakes): from its sprite if it is baked, else the art run once
  // through a pen that is never flushed (nothing is painted; p.mark records the points), kept per kind, facing and
  // frame (marks are the same in every colour)
  const MARKS = new Map();
  let markCtx = null;
  function marksOf(kind, col, dir, st, v) {
    const sp = get("u|" + kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v);
    if (sp) return sp.marks;
    const mk = kind + "|" + dir + "|" + st.pose + "|" + st.i + "|" + v;
    let m = MARKS.get(mk);
    if (m) return m;
    const d = OB.UNITS[kind], [hw, up] = ubox(d), a = d.alt || 0;
    if (!markCtx) markCtx = canvas(1, 1).getContext("2d");
    const p = new OB.Pen(markCtx, K || 1, hw * (K || 1), (up + a * C) * (K || 1));
    p.tr(0, 0, a); p.rz(yawOfDir(dir)); if (d.sc) p.sc(d.sc);
    d.draw(p, drawState(d, col, dir, st, v));
    m = p.marks;
    if (MARKS.size > 4000) MARKS.clear();
    MARKS.set(mk, m);
    return m;
  }
  // Where a shot leaves: the art marks a named point (p.mark("muzzle", x, y, z)) in the frame its attack starts
  // from; `weapons` maps a weapon name to a mark name ("muzzle" by default). Returns [x, y, z]: the map point under
  // the muzzle and its height (real px), or null (no oblique art: the caller uses the top-down muzzle).
  // Art with several guns that turn on their own may answer itself: muzzleAt(e, weapon, x1, y1, x2, y2) -> [x, y, z]
  // or null (the shot's ends tell it which gun fired and where it aims).
  function muzzle(e, weapon, col, x1, y1, x2, y2) {
    if (!on || !e) return null;
    if (e.isBld) return bldMuzzle(e, weapon);
    const d = OB.UNITS[e.kind]; if (!d) return null;
    e.obW = weapon;                                    // the weapon of its latest shot, for art whose variant shows it
    if (d.muzzleAt) { const r = d.muzzleAt(e, weapon, x1, y1, x2, y2); if (r) return r; }
    const name = (d.weapons && d.weapons[weapon]) || "muzzle", dir = dirOf(e.face || 0), v = bodyVar(d, variantOf(d, e));
    const P = poseOf(d, "attack"), st = frameOf("attack", P, 0);
    const marks = useBaker("u|" + e.kind + "|" + (col || "#888") + "|" + dir + "|attack|0|" + v) ? marksOf(e.kind, col || "#888", dir, st, v) : unitSprite(e.kind, col || "#888", dir, st, v, true).marks;
    let m = marks[name] || marks.muzzle;
    if (!m) return null;
    const w = m.w, a = d.alt || 0, ex = e.air && !d.alt ? alt(e) : 0;
    return [e.x + w[0], e.y + w[1] * S, w[2] + ex + (a ? 0 : 0)];
  }

  // ---------------------------------------------------------------- buildings
  // A building's local frame: origin at the footprint's north-west corner on the ground, x east (0..n), y south
  // (0..D, D = n / S real px: the footprint is n map px deep), z up. Its sprite is anchored at that corner.
  function bldBox(d, n) { const D = n / S; return { pl: 14 + (d.pad && d.pad.l || 0), pr: 14 + Math.max(16, (d.h || 60) * OB.SHX * 0.6) + (d.pad && d.pad.r || 0), up: (d.h || 60) * C + 20, dn: 10, D }; }
  function bldState(d, e, col, n) { return { col, n, s: n / T, D: n / S, t: 0, stage: "done", p: 1, v: "", dmg: 0, e }; }
  // damage, baked in buckets (README: Damage): 0 at 80 % health or more, 1 from 60 %, 2 from 40 %, 3 from 20 %, 4 below
  const lightSprite = (cv) => typeof LIGHT !== "undefined" ? LIGHT.sprite(cv) : cv;      // (lighting.js: graded for the lighter modes)
  const dmgOf = (hp) => hp >= 0.8 ? 0 : hp >= 0.6 ? 1 : hp >= 0.4 ? 2 : hp >= 0.2 ? 3 : 4;
  // bake a building drawing (body, or consBody at a step) with its shadow under it: the shadow first, flattened onto
  // the ground at the building's own alpha, then the drawing over it
  // The ground the art lays flat (a yard, a plot: pen polys on the ground) is drawn into a layer of its own under the
  // rest, with the shadow, and at dusk and night graded like the terrain (lighting.js: the ground is lit darker than
  // what stands on it), so a yard is not brighter than the ground round it. The grade is part of the sprite's key.
  const gradeNow = () => typeof LIGHT !== "undefined" && LIGHT.groundRatio() || null;
  let gkFor = null, gkMemo = "";
  function gradeKey() {
    const f = (typeof LIGHT !== "undefined" ? LIGHT.gradeKey() : "") + (todForce || todMap);
    if (f !== gkFor) { gkFor = f; const c = gradeNow(); gkMemo = c ? "|g" + c.map(Math.round).join(",") : ""; }
    return gkMemo;
  }
  function bakeBld(d, n, st, fn) {
    const B = bldBox(d, n);
    return bake(n + B.pl + B.pr, n + B.up + B.dn, B.pl, B.up, Math.min(K, 3), (p, g) => {
      const W = g.canvas.width, H = g.canvas.height, gc = canvas(W, H), gg = gc.getContext("2d");
      gg.lineJoin = "round";
      const sc = canvas(W, H), sg = sc.getContext("2d");
      fn(new OB.Pen(sg, p.k, p.ox, p.oy, "shadow"), Object.assign({}, st, { shadow: true }));
      gg.globalAlpha = d.shadowA == null ? 0.3 : d.shadowA; gg.drawImage(sc, 0, 0); gg.globalAlpha = 1;
      p.gctx = gg;
      fn(p, st);
      p.flush();
      const c = gradeNow();
      if (c) {
        const out = canvas(W, H), og = out.getContext("2d");
        og.drawImage(gc, 0, 0); og.globalCompositeOperation = "multiply"; og.fillStyle = OB.css(c); og.fillRect(0, 0, W, H);
        og.globalCompositeOperation = "destination-in"; og.drawImage(gc, 0, 0);
        g.save(); g.globalCompositeOperation = "destination-over"; g.drawImage(out, 0, 0); g.restore();
      } else { g.save(); g.globalCompositeOperation = "destination-over"; g.drawImage(gc, 0, 0); g.restore(); }
    });
  }
  // (force: bake it now if it must be; with the worker on, it is asked for and null comes back until it arrives, unless
  // force is "sync": a measurement that needs the pixels now)
  function bldSprite(kind, col, n, v, force, dmg) {
    dmg = dmg || 0;
    const key = "b|" + kind + "|" + col + "|" + n + "|" + v + "|" + dmg + gradeKey(), d = OB.BUILDINGS[kind];
    const st = () => Object.assign(bldState(d, null, col, n), { v, dmg, hp: [1, 0.7, 0.5, 0.3, 0.1][dmg] });
    if (bldAsync(key, force)) return bldAsk(key, kind, "body", n, st());
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    sp = bakeBld(d, n, st(), (p, s2) => d.body(p, s2));
    return put(key, sp);
  }
  // Buildings by the worker too (game.js sets OV.bldWorker; the art benches bake on the page): a big hall's body or a
  // construction step takes 50-200 ms to bake, a whole frame or more, so on the page it hitched the game wherever a
  // building was first seen, damaged or put up. Meanwhile drawBuilding shows the nearest step or bucket it has, and
  // with none at all returns null and the game draws the building's top-down art for the moment.
  const bldAsync = (key, force) => BW.bld && force !== "sync" && useBaker(key);
  function bldLater(key, kind, fn, n, st, soon) {
    const had = BW.pending.get(key);
    if (had !== undefined && (had || !soon)) return true;
    if (!soon && BW.pending.size >= BW_MAX) return false;
    BW.pending.set(key, !!soon);
    const d = OB.BUILDINGS[kind], B = bldBox(d, n), c = gradeNow(), s2 = Object.assign({}, st);
    delete s2.e;
    BW.out.push({ key, bld: fn, kind, w: n + B.pl + B.pr, h: n + B.up + B.dn, ax: B.pl, ay: B.up, k: Math.min(K, 3), st: s2, grade: c ? OB.css(c) : null, now: !!soon, gen: BW.gen });
    return true;
  }
  function bldAsk(key, kind, fn, n, st) {
    const sp = get(key);
    if (sp) return sp;
    bldLater(key, kind, fn, n, st, true);
    // meanwhile the same from before the last zoom step, or (a body) the same in the grade before the light changed
    return (old && old.get(key)) || (key[1] === "|" && lastBld.get(key.replace(GRADE_TAIL, ""))) || null;
  }
  const lastBld = new Map(), GRADE_TAIL = /\|g[\d,.-]+$/;
  // a damaged body: this bucket's sprite, else (out of bake budget) a lighter bucket already baked, else baked now
  function bldSpriteDmg(kind, col, n, v, dmg) {
    let sp = bldSprite(kind, col, n, v, false, dmg);
    for (let k = dmg - 1; !sp && k >= 0; k--) sp = get("b|" + kind + "|" + col + "|" + n + "|" + v + "|" + k + gradeKey());
    return sp || bldSprite(kind, col, n, v, true, dmg);
  }
  // construction, baked in steps (README: Construction): consBody(p, st) at st.p rounded to the nearest 1/20
  const CONS_STEPS = 20;
  function consSprite(kind, col, n, step, force) {
    const key = "bc|" + kind + "|" + col + "|" + n + "|" + step + gradeKey();
    const d = OB.BUILDINGS[kind], hz = Math.min((d.h || 60) * step / CONS_STEPS, (BUDGET.hall * T + 6 * S) / C - 6);
    const st = Object.assign(bldState(d, null, col, n), { stage: "cons", p: step / CONS_STEPS, hz });
    if (bldAsync(key, force)) return bldAsk(key, kind, "consBody", n, st);
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    sp = bakeBld(d, n, st, (p, s2) => d.consBody(p, s2));
    return put(key, sp);
  }
  // a refit, baked in steps like construction: the target kind's refitBody(p, st) at st.p (README: Refits)
  function refitSprite(to, col, n, step, force) {
    const key = "br|" + to + "|" + col + "|" + n + "|" + step + gradeKey(), d = OB.BUILDINGS[to];
    const st = Object.assign(bldState(d, null, col, n), { stage: "refit", p: step / CONS_STEPS });
    if (bldAsync(key, force)) return bldAsk(key, to, "refitBody", n, st);
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    sp = bakeBld(d, n, st, (p, s2) => d.refitBody(p, s2));
    return put(key, sp);
  }
  // A building being converted into another kind (the sim's conversion in its queue; o.refit = { to, p (0..1) }) whose
  // target has a refitBody: that at this step, and its refit(p, st) live drawing over it. The old building's live
  // overlay (its smoke, its furnace) and baked lamps go on meanwhile. Returns as drawBuilding. (A conversion into a
  // kind without refitBody, a tower's, is drawn as the old building until the kind changes: its gun works on.)
  function drawRefit(ctx, e, col, now, o, d, n, v, X, Y) {
    const to = o.refit.to, dt = OB.BUILDINGS[to], r = Math.max(0, Math.min(1, o.refit.p)), emits = [];
    const lit = typeof LIGHT !== "undefined" && LIGHT.active() && LIGHT.once(e);
    const st = Object.assign(bldState(dt, e, col, n), { stage: "refit", p: r, t: now / 1000 + (e.id || 0), work: !!o.work, fl: e.fl || 0, face: e.face || 0,
      aim: OB.yawOf(e.face || 0), since: 99, extra: e.extra, hp: 1, dmg: 0, from: e.kind });
    const overlay = (fn, s2) => {
      const p = new OB.Pen(ctx, 1, X, Y, "lit");
      try { fn(p, s2); } catch (err) { artError(to, "refit", err); }
      p.flush();
      for (const m of p.emits) emits.push([X + m.w[0], Y + m.w[1] * S - m.w[2] * C, m.kind, m.n]);
      if (lit && p.lights.length) LIGHT.addLocal(p.lights, { x: X, y: Y, own: e.id });
    };
    const step = Math.round(r * CONS_STEPS);
    let sp = refitSprite(to, col, n, step, false), used = step;
    for (let k = step - 1; !sp && k >= 0; k--) { sp = get("br|" + to + "|" + col + "|" + n + "|" + k + gradeKey()); used = k; }
    if (!sp) { sp = refitSprite(to, col, n, step, true); used = step; }
    if (!sp) return null;
    st.pq = used / CONS_STEPS;
    ctx.drawImage(lightSprite(sp.cv), X - sp.ax / sp.k, Y - sp.ay / sp.k, sp.cv.width / sp.k, sp.cv.height / sp.k);
    const x0 = X - sp.ax / sp.k, y0 = Y - sp.ay / sp.k;
    e._obT = [sp, y0, null, 0];
    if (lit && sp.lights) LIGHT.addLocal(sp.lights, { x: X, y: Y, own: e.id });
    // the part that stays keeps its lamps (the old body's baked lights, when that sprite is at hand)
    const ob = get("b|" + e.kind + "|" + col + "|" + n + "|" + v + "|0" + gradeKey());
    if (lit && ob && ob.lights) LIGHT.addLocal(ob.lights, { x: X, y: Y, own: e.id });
    if (d.live) overlay((p, s2) => d.live(p, s2), Object.assign({}, st, { stage: "done", p: 1 }));
    if (dt.refit) overlay((p, s2) => dt.refit(p, s2), st);
    return [[x0, y0, x0 + sp.cv.width / sp.k, y0 + sp.cv.height / sp.k], emits];
  }
  function bldTurret(kind, col, dir, st, force) {
    const key = "bt|" + kind + "|" + col + "|" + dir + "|" + st.pose + "|" + st.i;
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    const d = OB.BUILDINGS[kind], tu = d.turret, r = tu.r || 24, up = (tu.h || 30) * C + 14;
    sp = bake(r * 2 + 8, up + r * S + 8, r + 4, up, Math.min(K, 3), (p) => {
      p.rz(yawOfDir(dir));
      tu.draw(p, { pose: st.pose, f: st.f, i: st.i, col, dir, yaw: yawOfDir(dir) });
    });
    if (st.pose === "attack" && st.i === 0) turretMarks.set(kind + "|" + dir, sp.marks);
    return put(key, sp);
  }
  const turretMarks = new Map();          // "kind|dir" -> the marks of its attack's first frame (the same in every colour)
  // where a building's turret sits on screen (map px), from its local [x, y, z]
  const turretAt = (e, tu) => [e.ox * T + tu.at[0], e.oy * T + tu.at[1] * S - tu.at[2] * C];
  function turretState(e, d, now) {
    const P = Object.assign({ n: 3, dur: 0.25 }, d.turret.attack), since = e.fireT ? (now - e.fireT) / 1000 : 99;
    return since < P.dur ? frameOf("attack", P, since / P.dur) : { pose: "idle", i: 0, f: 0, n: 1 };
  }
  function bldMuzzle(e, weapon) {
    const d = OB.BUILDINGS[e.kind]; if (!d) return null;
    if (d.turret) {
      // (the marks of the first frame of its attack, from whichever colour baked it: no bake just for a muzzle)
      const dir = dirOf(e.face || 0);
      let mk = turretMarks.get(e.kind + "|" + dir);
      if (!mk) mk = bldTurret(e.kind, "#888", dir, frameOf("attack", Object.assign({ n: 3, dur: 0.25 }, d.turret.attack), 0), true).marks;
      const m = mk.muzzle; if (!m) return null;
      return [e.ox * T + d.turret.at[0] + m.w[0], e.oy * T + (d.turret.at[1] + m.w[1]) * S, d.turret.at[2] + m.w[2]];
    }
    if (d.muzzle) return [e.ox * T + d.muzzle[0], e.oy * T + d.muzzle[1] * S, d.muzzle[2]];
    return null;
  }
  // draw a building's oblique art at its footprint (ctx in the world transform). o: { cons: 0..1 progress while it is
  // built, t: seconds, work: producing, ghost: placement preview or a building remembered in the fog, mask: its body
  // and turret only, no live overlay or light (a silhouette's mask) }. Returns
  // [box, emitters (map points)], or null when nothing of it is baked yet (the worker has it in hand: the game draws
  // the top-down art meanwhile).
  function drawBuilding(ctx, e, col, now, o) {
    o = o || {};
    const d = OB.BUILDINGS[e.kind], n = (e.w || bdata(e.kind).size) * T, v = variantOf(d, e);
    // (a site by the damage it has taken, not by its rising health: game.js bldWhole)
    const hp = typeof bldWhole === "function" ? bldWhole(e) : e.maxhp ? Math.max(0, Math.min(1, e.hp / e.maxhp)) : 1, dmg = o.ghost ? 0 : dmgOf(hp);
    const X = e.ox * T, Y = e.oy * T;
    const cons = o.cons;
    if (cons != null) {
      // being built: the art's consBody baked at this step, its live cons() over it; or (no consBody) the finished body
      // shown from the ground up to the progress over a faint ghost of it, and the faction's scaffold or growth
      const hz = Math.min((d.h || 60) * cons, (BUDGET.hall * T + 6 * S) / C - 6);
      const st = Object.assign(bldState(d, e, col, n), { stage: "cons", p: cons, t: now / 1000, hz, hp, dmg });
      if (d.consBody) {
        const step = Math.round(Math.max(0, Math.min(1, cons)) * CONS_STEPS);
        let sp = consSprite(e.kind, col, n, step, false), used = step;
        for (let k = step - 1; !sp && k >= 0; k--) { sp = get("bc|" + e.kind + "|" + col + "|" + n + "|" + k + gradeKey()); used = k; }
        if (!sp) { sp = consSprite(e.kind, col, n, step, true); used = step; }
        if (!sp) return null;                                                             // (the worker has it in hand)
        st.pq = used / CONS_STEPS;                                                        // the step the body shown was baked at
        const w = sp.cv.width / sp.k, h = sp.cv.height / sp.k, x0 = X - sp.ax / sp.k, y0 = Y - sp.ay / sp.k;
        ctx.drawImage(lightSprite(sp.cv), x0, y0, w, h);
        if (!o.mask) e._obT = [sp, y0, null, 0];
        const lit = typeof LIGHT !== "undefined" && LIGHT.active() && LIGHT.once(e);
        if (lit && sp.lights) LIGHT.addLocal(sp.lights, { x: X, y: Y, own: e.id });
        if (d.cons) {
          const p = new OB.Pen(ctx, 1, X, Y, "lit"); try { d.cons(p, st); } catch (err) { artError(e.kind, "cons", err); } p.flush();
          if (lit && p.lights.length) LIGHT.addLocal(p.lights, { x: X, y: Y, own: e.id });
        }
        return [[x0, y0, x0 + w, y0 + h], []];
      }
      const sp = bldSprite(e.kind, col, n, v, false) || bldSprite(e.kind, col, n, v, true);
      if (!sp) return null;
      const w = sp.cv.width / sp.k, h = sp.cv.height / sp.k, x0 = X - sp.ax / sp.k, y0 = Y - sp.ay / sp.k;
      const footY = Y + n, topY = y0, cut = footY - (footY - topY) * Math.max(0.08, cons);
      ctx.save(); ctx.globalAlpha *= 0.22; ctx.drawImage(sp.cv, x0, y0, w, h); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(x0 - 2, cut, w + 4, h); ctx.clip(); ctx.drawImage(sp.cv, x0, y0, w, h); ctx.restore();
      const p = new OB.Pen(ctx, 1, X, Y, "lit");
      // (the scaffold rises with the work, never above the height budget at its back)
      if (d.cons) d.cons(p, st); else consDefault(p, st, hz, bdata(e.kind) && bdata(e.kind).faction);
      p.flush();
      return [[x0, y0, x0 + w, y0 + h], []];
    }
    if (o.refit && !o.ghost && !o.mask && OB.BUILDINGS[o.refit.to] && OB.BUILDINGS[o.refit.to].refitBody) {
      const r = drawRefit(ctx, e, col, now, o, d, n, v, X, Y);
      if (r) return r;                                              // (else the old building until its steps arrive)
    }
    const sp = o.ghost ? (bldSprite(e.kind, col, n, v, false) || bldSprite(e.kind, col, n, v, true)) : bldSpriteDmg(e.kind, col, n, v, dmg);
    if (!sp) return null;
    const w = sp.cv.width / sp.k, h = sp.cv.height / sp.k, x0 = X - sp.ax / sp.k, y0 = Y - sp.ay / sp.k;
    ctx.drawImage(lightSprite(sp.cv), x0, y0, w, h);
    const emits = [];
    if (!o.mask) e._obT = [sp, y0, null, 0];
    if (o.mask) {                                                   // (a silhouette's mask: the body and turret only)
      if (d.turret) {
        const dir = dirOf(e.face || 0), ts = bldTurret(e.kind, col, dir, turretState(e, d, now), false) || bldTurret(e.kind, col, dir, { pose: "idle", i: 0, f: 0, n: 1 }, false);
        if (ts) { const [tx, ty] = turretAt(e, d.turret); ctx.drawImage(ts.cv, tx - ts.ax / ts.k, ty - ts.ay / ts.k, ts.cv.width / ts.k, ts.cv.height / ts.k); }
      }
      return [[x0, y0, x0 + w, y0 + h], emits];
    }
    // its light (lighting.js): what the body, the turret and the live overlay drew with p.light, and lights(st)
    const lit = !o.ghost && typeof LIGHT !== "undefined" && LIGHT.active() && LIGHT.once(e);
    if (lit && sp.lights) LIGHT.addLocal(sp.lights, { x: X, y: Y, own: e.id });
    if (d.turret) {
      const st = turretState(e, d, now), dir = dirOf(e.face || 0);
      const ts = bldTurret(e.kind, col, dir, st, false) || bldTurret(e.kind, col, dir, { pose: "idle", i: 0, f: 0, n: 1 }, true);
      const [tx, ty] = turretAt(e, d.turret);
      ctx.drawImage(lightSprite(ts.cv), tx - ts.ax / ts.k, ty - ts.ay / ts.k, ts.cv.width / ts.k, ts.cv.height / ts.k);
      e._obT[2] = ts; e._obT[3] = ty - ts.ay / ts.k;
      if (lit && ts.lights) LIGHT.addLocal(ts.lights, { x: X + d.turret.at[0], y: Y + d.turret.at[1] * S, z0: d.turret.at[2], own: e.id });
    }
    if ((d.live || (lit && d.lights)) && !o.ghost) {
      // the state live() and lights() see: aim, the turret's facing as a yaw in the building's frame (real radians,
      // the frame its turret is drawn in), whether or not it has a turret
      const st = Object.assign(bldState(d, e, col, n), { t: now / 1000 + (e.id || 0), work: !!o.work, fl: e.fl || 0, face: e.face || 0,
        aim: OB.yawOf(e.face || 0), since: e.fireT ? (now - e.fireT) / 1000 : 99, extra: e.extra, hp, dmg });
      if (d.live) {
        const p = new OB.Pen(ctx, 1, X, Y, "lit");
        d.live(p, st);
        p.flush();
        for (const m of p.emits) emits.push([X + m.w[0], Y + m.w[1] * S - m.w[2] * C, m.kind, m.n]);
        if (lit && p.lights.length) LIGHT.addLocal(p.lights, { x: X, y: Y, own: e.id });
      }
      if (lit && d.lights) {
        let list = null;
        try { list = lightsOf(e, now, () => d.lights(st)); } catch (err) { artError(e.kind, "lights", err); }
        if (list) LIGHT.addLocal(list, { x: X, y: Y, yaw: 0, sc: 1, own: e.id });
      }
    }
    return [[x0, y0, x0 + w, y0 + h], emits];
  }
  // generic construction: Concord timber scaffolding with planks and a hoist, Court roots and vines climbing a
  // trellis of light; hp: the height (real px) built so far
  function consDefault(p, st, hp, fac) {
    const n = st.n, D = st.D, t = st.t, x0 = 3, x1 = n - 3, y0 = 6, y1 = D - 3, top = Math.max(8, hp + 4);
    if (fac === "court") {
      for (let i = 0; i < 7; i++) {
        const u = (i + 0.5) / 7, x = x0 + (x1 - x0) * u, h = top * (0.6 + 0.4 * Math.sin(i * 2.1 + t * 0.8) ** 2);
        p.chain([[x, y1, 0], [x + Math.sin(i) * 4, y1 - 3, h * 0.5], [x + Math.sin(i * 1.7) * 3, y1 - 6, h]], 1.6, 0.4, OB.PAL.bark);
        p.glow(x, y1 - 6, h, 6, "#a8f0a0", 0.35 + 0.2 * Math.sin(t * 3 + i));
      }
      return;
    }
    const wood = "#8a6a3e";
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const y of [y0, y1]) p.cap(x, y, 0, x, y, top, 0.9, wood);
    for (let z = 10; z < top; z += 12) {
      p.cap(x0, y1, z, x1, y1, z, 0.7, wood); p.cap(x0, y0, z, x1, y0, z, 0.6, wood);
      p.box((x0 + x1) / 2, y1 + 2, z + 0.5, (x1 - x0) / 2, 2.2, 0.5, "#b08a56", { ol: "rgba(40,28,14,.6)" });
    }
    p.cap(x0, y1, 0, x1, y1, Math.min(top, 30), 0.5, wood);                       // a brace
    const hx = x1 - 6, hz = top + 4;
    p.cap(hx, y1 - 4, top, hx, y1 - 4, hz + 6, 0.8, wood); p.cap(hx, y1 - 4, hz + 6, hx - 10, y1 - 4, hz + 6, 0.7, wood);
    const sw = Math.sin(t * 1.3) * 2;
    p.seg(hx - 10, y1 - 4, hz + 6, hx - 10 + sw, y1 - 4, hz - 6, "#2a2018", 0.4);
    p.box(hx - 10 + sw, y1 - 4, hz - 8, 2.5, 2.5, 2, OB.PAL.brick);
  }

  // ---------------------------------------------------------------- props (resources, trees)
  function propSprite(kind, v, k, force) {
    const key = "p|" + kind + "|" + v + "|" + k;
    let sp = lookup(key, force);
    if (sp !== undefined) return sp;
    const d = OB.PROPS[kind], b = d.box || [40, 60, 20];
    sp = bake(b[0] * 2, b[1] + b[2], b[0], b[1], k, (p, g) => {
      if (!d.noShadow) {
        const sc = canvas(g.canvas.width, g.canvas.height), sg = sc.getContext("2d");
        d.draw(new OB.Pen(sg, p.k, p.ox, p.oy, "shadow"), { v, shadow: true });
        g.save(); g.globalAlpha = d.shadowA == null ? 0.28 : d.shadowA; g.drawImage(sc, 0, 0); g.restore();
      }
      d.draw(p, { v });
    });
    return put(key, sp);
  }
  // a frame of a prop's baked live loop: its sprite with the live drawing over it at that moment (the "add" layer, its
  // glows, added; then the "over" layer), or null (not baked yet and no budget left: the plain sprite this frame)
  function propFrame(kind, v, i, base) {
    const key = "pl|" + kind + "|" + v + "|" + i;
    let sp = lookup(key, false);
    if (sp !== undefined) return sp;
    const d = OB.PROPS[kind], L = d.liveBake, t = i / L.n * L.period;
    sp = bake(base.cv.width / base.k, base.cv.height / base.k, base.ax / base.k, base.ay / base.k, base.k, (p, g) => {
      g.drawImage(base.cv, 0, 0);
      p.sort = false;
      for (const layer of ["add", "over"]) { d.live(p, { v, t, layer }); p.flush(); }
    });
    sp.lights = base.lights;
    return put(key, sp);
  }
  // (out of bake budget: the prop's sprite from another zoom step, drawn rescaled, before a bake past the budget)
  function propOther(kind, v) {
    if (!KEEP_STEPS) return null;
    for (const k2 of steps.keys()) { const sp = k2 !== K && cache.get("p|" + kind + "|" + v + "|" + k2); if (sp) return sp; }
    return null;
  }
  // a prop's sprite drawn with its ground point at (x, y), scaled by s
  function drawProp(ctx, kind, v, x, y, s) {
    const base = propSprite(kind, v, K, false) || propOther(kind, v) || propSprite(kind, v, K, true);
    s = s || 1;
    // a prop's moving parts (an aether vent's pulse and vapour): with liveBake { n, period } baked into n frames of a
    // loop (live(p, { v, t, layer }) draws layer "add", the glows, and "over", the rest), else drawn every frame
    const d = OB.PROPS[kind];
    const sp = d && d.liveBake && base.k === K ? propFrame(kind, v, Math.floor((performance.now() / 1000 % d.liveBake.period) / d.liveBake.period * d.liveBake.n) % d.liveBake.n, base) || base : base;
    ctx.drawImage(lightSprite(sp.cv), x - sp.ax / sp.k * s, y - sp.ay / sp.k * s, sp.cv.width / sp.k * s, sp.cv.height / sp.k * s);
    if (d && d.live && !d.liveBake) { const p = new OB.Pen(ctx, s, x, y, "lit"); d.live(p, { v, t: performance.now() / 1000 }); p.flush(); }
    // and its light (a vent's glow), if the art gives one (p.light in its drawing, or lights({ v, t }))
    if (d && sp.lights && typeof LIGHT !== "undefined" && LIGHT.collecting()) LIGHT.addLocal(sp.lights, { x, y, yaw: 0, sc: s });
    if (d && d.lights && typeof LIGHT !== "undefined" && LIGHT.collecting()) {
      let list = null;
      try { list = d.lights({ v, t: performance.now() / 1000 }); } catch (err) { artError(kind, "lights", err); }
      if (list) LIGHT.addLocal(list, { x, y, yaw: 0, sc: s });
    }
    return [x - sp.ax / sp.k * s, y - sp.ay / sp.k * s, x + (sp.cv.width - sp.ax) / sp.k * s, y + (sp.cv.height - sp.ay) / sp.k * s];
  }
  // the terrain painter's tree in the oblique view (R.terrain calls it through opts.tree): species sp, variant v,
  // drawn into the terrain canvas at 1 px per map px; cap: the most screen px it may rise above its ground point
  function terrainTree(g, px, py, r0, sp, v, cap) {
    const kind = "tree";
    if (!OB.PROPS[kind]) return null;
    const vv = sp + ":" + v;
    const s = Math.min(r0 / 11, cap ? cap / treeHeight(vv) : 9);
    const sprite = propSprite(kind, vv, 2, true);
    g.drawImage(sprite.cv, px - sprite.ax / 2 * s, py - sprite.ay / 2 * s, sprite.cv.width / 2 * s, sprite.cv.height / 2 * s);
    return s;
  }
  // a tree the terrain painted, drawn again over something behind it (game.js: obliquePass)
  // cl: [x0, y0, x1, y1] (map px), only the part of it inside that box (what it stands in front of)
  function drawTree(ctx, tr, cl) {
    if (tr.s == null) { R.obTree(ctx, tr, false); return; }
    const sprite = propSprite("tree", tr.sp + ":" + tr.v, 2, true), s = tr.s;
    // (at dusk and night graded like the terrain it was painted into, so it doesn't brighten when drawn again)
    const cv = typeof LIGHT !== "undefined" && LIGHT.active() ? LIGHT.gradeSprite(sprite.cv) : sprite.cv;
    const x0 = tr.x - sprite.ax / 2 * s, y0 = tr.y - sprite.ay / 2 * s, w = sprite.cv.width / 2 * s, h = sprite.cv.height / 2 * s;
    if (!cl) { ctx.drawImage(cv, x0, y0, w, h); return; }
    const a = Math.max(x0, cl[0]), b = Math.max(y0, cl[1]), c = Math.min(x0 + w, cl[2]), d = Math.min(y0 + h, cl[3]);
    if (c <= a || d <= b) return;
    const k = cv.width / w;                                              // sprite px per map px
    ctx.drawImage(cv, (a - x0) * k, (b - y0) * k, (c - a) * k, (d - b) * k, a, b, c - a, d - b);
  }
  // the map box of a terrain tree's sprite as drawTree draws it, or null (no oblique tree art)
  function treeBox(tr) {
    if (tr.s == null) return null;
    if (tr.box) return tr.box;
    const sprite = propSprite("tree", tr.sp + ":" + tr.v, 2, true), s = tr.s, x0 = tr.x - sprite.ax / 2 * s, y0 = tr.y - sprite.ay / 2 * s;
    return (tr.box = [x0, y0, x0 + sprite.cv.width / 2 * s, y0 + sprite.cv.height / 2 * s]);
  }
  const treeH = {};
  // tree sprites the ground painter's worker baked (oblique/terrain_worker.js, as propSprite and treeHeight do): kept,
  // so the trees drawn again over what stands behind them need not be baked on the page
  function seedTrees(list) {
    for (const t of list || []) {
      const key = "p|tree|" + t.vv + "|" + t.k;
      if (!cache.has(key)) put(key, { cv: t.bm, ax: t.ax, ay: t.ay, k: t.k, ms: 0 });
      if (treeH[t.vv] == null) treeH[t.vv] = t.h;
    }
  }
  // a tree variant's height above its ground point (screen px at zoom 1), measured from its sprite's opaque pixels
  function treeHeight(vv) {
    if (treeH[vv] != null) return treeH[vv];
    const sp = propSprite("tree", vv, 2, true), top = opaqueTop(sp.cv, 0, sp.cv.width);
    return (treeH[vv] = (sp.ay - top) / 2);
  }
  // the screen y (map px) of the top of what a building last drew (its body and turret, opaque pixels), or null: where
  // the game puts its health bar and production bubble, just clear of the roof
  const spTop = (sp) => sp.otop != null ? sp.otop : (sp.otop = opaqueTop(sp.cv, 0, sp.cv.width) / sp.k);
  function bldTop(e) {
    const b = e._obT; if (!b) return null;
    let y = b[1] + spTop(b[0]);
    if (b[2]) y = Math.min(y, b[3] + spTop(b[2]));
    return y;
  }
  // the first row from the top with an opaque pixel in columns x0..x1 of a canvas
  function opaqueTop(cv, x0, x1) {
    if (!cv.getContext) { const c = canvas(cv.width, cv.height); c.getContext("2d").drawImage(cv, 0, 0); cv = c; }   // (an ImageBitmap)
    const g = cv.getContext("2d"), w = Math.max(1, Math.floor(x1 - x0)), d = g.getImageData(Math.floor(x0), 0, w, cv.height).data;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) return y;
    return cv.height;
  }

  // ---------------------------------------------------------------- picking
  // Every frame the game records where it drew each entity (a screen-space box in map px, in drawing order); a click
  // goes to the front-most box under it, aircraft first (they are drawn last). Boxes are trimmed to the body: a
  // unit's box is its model's width and height, a building's its footprint plus what rises above its back edge.
  let boxes = [], next = [];
  function beginBoxes() { next = []; }
  function addBox(e, x0, y0, x1, y1) { next.push([e, x0, y0, x1, y1]); }
  function endBoxes() { boxes = next; }
  // a unit's pick box from its ground point and model size
  function unitBox(e, x, y) {
    const d = OB.UNITS[e.kind], hw = Math.max(e.r + 3, d && d.w ? d.w * 0.6 : 0), top = topOf(e) + 2, ly = lift(e);
    return [x - hw, y - top, x + hw, y - ly + Math.max(4, e.r * 0.6)];
  }
  function pick(wx, wy, filter) {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const [e, x0, y0, x1, y1] = boxes[i];
      if (wx >= x0 && wx <= x1 && wy >= y0 && wy <= y1 && (!filter || filter(e))) return e;
    }
    return null;
  }
  // where an entity was last drawn: the centre of its box (for box selection), or null
  function center(e) {
    for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i][0] === e) { const b = boxes[i]; return [(b[1] + b[3]) / 2, (b[2] + b[4]) / 2, b]; }
    return null;
  }

  // ---------------------------------------------------------------- occlusion: silhouettes of hidden units
  // A unit drawn before (behind) a building whose drawn box overlaps it shows through as a flat silhouette in its
  // owner's colour, only where the building covers it (StarCraft II style). drawFn(c) draws the unit into context c
  // in the world transform; bldFn(c) draws the building's body the same way.
  let scratch = null;
  function silhouette(ctx, m, ub, bb, col, drawFn, bldFn, a) {
    const x0 = Math.max(ub[0], bb[0]), y0 = Math.max(ub[1], bb[1]), x1 = Math.min(ub[2], bb[2]), y1 = Math.min(ub[3], bb[3]);
    if (x1 <= x0 || y1 <= y0) return false;
    const sx = m.a, W = Math.ceil((x1 - x0) * sx) + 2, H = Math.ceil((y1 - y0) * sx) + 2;
    if (W > 600 || H > 600) return false;
    if (!scratch) scratch = canvas(64, 64);
    if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(W, scratch.width); scratch.height = Math.max(H, scratch.height); }
    const c = scratch.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.setTransform(sx, 0, 0, sx, -x0 * sx, -y0 * sx);
    drawFn(c);
    c.globalCompositeOperation = "source-in"; c.fillStyle = col; c.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    c.globalCompositeOperation = "destination-in"; bldFn(c);
    c.globalCompositeOperation = "source-over";
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a == null ? 0.55 : a;
    ctx.drawImage(scratch, 0, 0, W, H, x0 * sx + m.e, y0 * sx + m.f, W, H);
    ctx.restore();
    return true;
  }

  // ---------------------------------------------------------------- the height budget
  // No building may rise more than BUDGET.hall tiles above its footprint's back (north) edge, so what stands behind
  // it stays in sight; a slim tower may reach BUDGET.tower tiles, but only within the middle BUDGET.towerW of its
  // width. A tree may rise at most BUDGET.tree tiles above the north edge of its forest's last tile (trees inside a
  // wood, over other forest tiles, may be taller). A cliff's face stays on its cliff tiles (they are unwalkable).
  const BUDGET = { hall: 1.0, tower: 1.75, towerW: 0.5, tree: 1.0 };
  // measure a building kind's sprite (static body + turret in every direction): returns { over (tiles, worst column
  // anywhere), overSide (tiles, worst column outside the middle), area (screen area above the back edge, in
  // footprint areas), limit, ok }
  function measure(kind, col) {
    const d = OB.BUILDINGS[kind], b = bdata(kind); if (!d || !b) return null;
    const n = b.size * T, k = 2, sp = bldSprite(kind, col || "#c0392b", n, "", "sync");
    let cv = sp.cv;
    if (!cv.getContext) { const c = canvas(cv.width, cv.height); c.getContext("2d").drawImage(cv, 0, 0); cv = c; }   // (from the worker)
    const g = cv.getContext("2d"), data = g.getImageData(0, 0, cv.width, cv.height).data;
    const back = sp.ay, x0 = Math.round(sp.ax), x1 = Math.round(sp.ax + n * sp.k), tall = !!d.tall;
    const tops = [];
    for (let x = x0; x < x1; x++) { let y = 0; while (y < back && data[(y * cv.width + x) * 4 + 3] <= 40) y++; tops.push(y); }
    if (d.turret) {
      for (let dir = 0; dir < DIRS; dir++) {
        const ts = bldTurret(kind, col || "#c0392b", dir, { pose: "idle", i: 0, f: 0, n: 1 }, true);
        const tg = ts.cv.getContext("2d").getImageData(0, 0, ts.cv.width, ts.cv.height).data;
        const tx = (d.turret.at[0]) * sp.k / sp.k, ty = d.turret.at[1] * S - d.turret.at[2] * C;     // map px from the corner
        for (let cx = 0; cx < ts.cv.width; cx++) for (let cy = 0; cy < ts.cv.height; cy++) {
          if (tg[(cy * ts.cv.width + cx) * 4 + 3] <= 40) continue;
          const mx = tx + (cx - ts.ax) / ts.k, my = ty + (cy - ts.ay) / ts.k, col2 = Math.round(mx * sp.k);
          if (col2 >= 0 && col2 < tops.length) { const yy = Math.round(sp.ay + my * sp.k); if (yy < tops[col2]) tops[col2] = yy; }
          break;
        }
      }
    }
    const sk = sp.k;
    let over = 0, overSide = 0, area = 0;
    tops.forEach((y, i) => {
      const o = Math.max(0, back - y) / sk / T, u = (i + 0.5) / tops.length;
      over = Math.max(over, o); area += Math.max(0, back - y) / sk;
      if (Math.abs(u - 0.5) > BUDGET.towerW / 2) overSide = Math.max(overSide, o);
    });
    area = area / sk / (n * n) * sk;
    const ok = tall ? over <= BUDGET.tower + 1e-6 && overSide <= BUDGET.hall + 1e-6 : over <= BUDGET.hall + 1e-6;
    return { kind, over: +over.toFixed(2), overSide: +overSide.toFixed(2), area: +area.toFixed(2), limit: tall ? BUDGET.tower : BUDGET.hall, tall, ok };
  }
  // the same for a fallback (top-down art) building, drawn the way the oblique view draws it, for comparison
  function measureFallback(kind) {
    const b = bdata(kind); if (!b || typeof R === "undefined") return null;
    const n = b.size * T, k = 2, cv = canvas(n * 2.4 * k, n * 2.6 * k), g = cv.getContext("2d");
    const ox = n * 0.7, oy = n * 1.4;
    g.setTransform(k, 0, 0, k, ox * k, oy * k);
    try { R.building(g, kind, "#c0392b", n, 0, { face: 0, fl: 0 }); } catch (e) { return null; }
    const top = [];
    const data = g.getImageData(0, 0, cv.width, cv.height).data;
    let over = 0;
    for (let x = Math.round(ox * k); x < Math.round((ox + n) * k); x++) { let y = 0; while (y < oy * k && data[(y * cv.width + x) * 4 + 3] <= 40) y++; over = Math.max(over, (oy * k - y) / k / T); top.push(y); }
    return { kind, over: +over.toFixed(2), fallback: true };
  }

  // ---------------------------------------------------------------- frame timing (an in-page timer for checks)
  // (steady: the frame less what it spent baking, so the drawing's own cost shows apart from bake spikes)
  const ft = { n: 0, sum: 0, max: 0, hist: [], st: [], bakeF: 0 };
  function frameTime(ms) {
    ft.n++; ft.sum += ms; ft.max = Math.max(ft.max, ms); ft.hist.push(ms); if (ft.hist.length > 600) ft.hist.shift();
    const st = Math.max(0, ms - spent);
    ft.st.push(st); if (ft.st.length > 600) ft.st.shift(); if (baked) ft.bakeF++;
    return st;
  }
  function timing(reset) {
    const qs = (a) => { const h = a.slice().sort((x, y) => x - y); return (p) => h.length ? +h[Math.min(h.length - 1, Math.floor(h.length * p))].toFixed(2) : 0; };
    const q = qs(ft.hist), qn = qs(ft.st), avgS = ft.st.length ? ft.st.reduce((a, b) => a + b, 0) / ft.st.length : 0;
    const by = Object.entries(stats.byKind).sort((a, b) => b[1].ms - a[1].ms).slice(0, 8).map(([k, v]) => k + ":" + v.n + "/" + v.ms.toFixed(0) + "ms");
    const out = { frames: ft.n, avg: ft.n ? +(ft.sum / ft.n).toFixed(2) : 0, p50: q(0.5), p95: q(0.95), max: +ft.max.toFixed(2),
      steady: { avg: +avgS.toFixed(2), p50: qn(0.5), p95: qn(0.95) }, bakeFrames: ft.bakeF,
      bakes: stats.bakes, bakeMs: +stats.bakeMs.toFixed(1), forced: stats.forced, flat: stats.flat, ahead: stats.pre, slow: stats.slow.slice(),
      worker: BW.ready ? { sent: BW.sent, got: BW.got, ms: +BW.ms.toFixed(0), pending: BW.pending.size } : BW.failed || "starting", queued: preHi.length + preLo.length + preBg.length, top: by,
      sprites: cache.size, mpx: +(cache.px / 1e6).toFixed(1), keptMpx: +(keptPx() / 1e6).toFixed(1), steps: [...steps.keys()], K };
    if (reset) { ft.n = 0; ft.sum = 0; ft.max = 0; ft.hist = []; ft.st = []; ft.bakeF = 0; stats.bakes = 0; stats.bakeMs = 0; stats.wMs = 0; stats.forced = 0; stats.flat = 0; stats.pre = 0; stats.byKind = {}; stats.slow.length = 0; BW.sent = 0; BW.got = 0; BW.ms = 0; }
    return out;
  }

  return {
    get on() { return on; }, set on(v) { setOn(v); }, toggle() { setOn(!on); return on; }, onChange(f) { listeners.push(f); },
    get tod() { return todForce || todMap; }, get todForced() { return todForce; }, setMapTod, cycleTod, setTod, TODS, TOD_THEME, TOD_MAP,
    dmgOf, CONS_STEPS, consSprite, refitSprite, artError, drawState,
    S, C, DIRS, BUDGET, AIR_ALT,
    hasUnit, hasBld, hasProp, alt, lift, topOf, hitZ, dirOf, yawOfDir,
    beginFrame, get K() { return K; }, setScale, walkPhase, walking, hurry, shotAgeOf, strideOf, unitSprite, unitShadow, unitState, spriteFor, drawUnit, drawUnitShadow, muzzle,
    bldSprite, bldTurret, drawBuilding, bldTop, consDefault, propSprite, drawProp, terrainTree, seedTrees, drawTree, treeBox, treeHeight, opaqueTop,
    beginBoxes, addBox, endBoxes, unitBox, pick, center, silhouette,
    measure, measureFallback, frameTime, get baking() { return baked > 0; }, timing, clear() { cache.clear(); cache.px = 0; steps.clear(); if (K) steps.set(K, cache); old = null; seen.clear(); preHi.length = 0; preLo.length = 0; preBg.length = 0; },
    prebakeKinds, bakeAhead, set bldWorker(v) { BW.bld = !!v; },
    get boxes() { return boxes; },
  };
})();
