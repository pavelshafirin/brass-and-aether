// Brass & Aether — browser client: lobby, networking, input, rendering loop, HUD.
"use strict";
const T = 32;
const $ = (id) => document.getElementById(id);
let D = null;          // game data (data.json)
let ws = null;
let me = { id: null, name: "" };
let G = null;          // current game state
let roomState = null;

// data.json, or data.js already loaded (the standalone folder opened straight from disk, where fetch is blocked)
(window.GAME_DATA ? Promise.resolve(window.GAME_DATA) : fetch("data.json").then((r) => r.json())).then((j) => { D = window.GAME_DATA = j; initLobby(); });

// =====================================================================================
// Networking + lobby
// =====================================================================================
function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

// ---- lobby decoration: meshing gear trains either side of the title
function lobbyGears() {
  const trains = [];
  for (const id of ["gearsL", "gearsR"]) {
    const cv = $(id); if (!cv) continue;
    const ctx = cv.getContext("2d");
    const right = id === "gearsR";
    // a chain of gears where each one meshes with the previous (centre distance = sum of pitch radii)
    const spec = right ? [[30, 0], [18, 0.5], [26, -0.9], [14, -0.2], [22, 0.6]] : [[30, 0], [18, -0.5], [26, 0.9], [14, 0.2], [22, -0.6]];
    const gears = [];
    let x = right ? 34 : cv.width - 34, y = cv.height / 2, dir = right ? 1 : -1;
    spec.forEach(([r, turn], i) => {
      if (i > 0) {
        const p = gears[i - 1], dist = (p.r + r) * 0.9;
        const ang = (right ? 0 : Math.PI) + turn;
        x = p.x + Math.cos(ang) * dist; y = p.y + Math.sin(ang) * dist;
      }
      gears.push({ x, y, r, teeth: Math.round(r / 2.6), speed: 0, phase: 0 });
    });
    // gear ratios: neighbouring gears turn opposite ways, small ones faster
    gears[0].speed = 0.5;
    for (let i = 1; i < gears.length; i++) {
      gears[i].speed = -gears[i - 1].speed * gears[i - 1].teeth / gears[i].teeth;
      gears[i].phase = Math.PI / gears[i].teeth;
    }
    trains.push({ ctx, cv, gears, right });
  }
  const cols = [R.C.brass, R.C.copper, "#a8843c", R.C.brassDark, R.C.copper];
  // the Verdant Court's side: curling, swaying vines with leaves, buds and drifting motes
  function vines(ctx, cv, t) {
    const H = cv.height;
    const stems = [[8, H / 2, 0, 1], [20, H / 2 + 22, 0.5, 0.75], [14, H / 2 - 26, -0.4, 0.7]];
    for (const [x0, y0, bend, sc] of stems) {
      let x = x0, y = y0, a = bend * 0.3;
      const pts = [[x, y]];
      for (let k = 0; k < 22; k++) { a += Math.sin(k * 0.55 + t * 0.6 + bend * 4) * 0.22; x += Math.cos(a) * 9 * sc; y += Math.sin(a) * 9 * sc; pts.push([x, y]); }
      ctx.lineCap = "round";
      for (let k = 1; k < pts.length; k++) R.line(ctx, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], k < 8 ? "#3e5a26" : "#5a7a34", Math.max(1.2, 5 * sc * (1 - k / pts.length)));
      for (let k = 2; k < pts.length; k += 2) {
        const [px, py] = pts[k], side = k % 4 ? 1 : -1, la = Math.atan2(pts[k][1] - pts[k - 1][1], pts[k][0] - pts[k - 1][0]) + side * (1 + Math.sin(t * 1.4 + k) * 0.15);
        ctx.save(); ctx.translate(px, py); ctx.rotate(la);
        const L = 11 * sc * (1 - k / 30);
        ctx.fillStyle = k % 6 ? "#5f9a3c" : "#7ab84a"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(L * 0.5, -L * 0.45, L, 0); ctx.quadraticCurveTo(L * 0.5, L * 0.45, 0, 0); ctx.fill();
        R.line(ctx, 0, 0, L * 0.85, 0, "rgba(30,50,20,.5)", 0.8);
        ctx.restore();
        if (k % 6 === 0) { const g = 0.6 + 0.4 * Math.sin(t * 2 + k); R.circle(ctx, px, py - 4, 3.2, "#c98cf0", "#7a3fa0", 0.8); R.circle(ctx, px, py - 4, 7, `rgba(220,170,255,${0.18 * g})`); }
      }
      const [ex, ey] = pts[pts.length - 1]; R.circle(ctx, ex, ey, 2, "#9ad070");
    }
    for (let i = 0; i < 8; i++) { const life = (t * 0.15 + i / 8) % 1; R.circle(ctx, 20 + ((i * 53) % 190), H - life * H, 1.6, `rgba(190,255,200,${Math.sin(life * Math.PI) * 0.8})`); }
  }
  function draw(now) {
    if ($("lobby").classList.contains("hidden")) { requestAnimationFrame(draw); return; }
    const t = now / 1000;
    for (const { ctx, cv, gears, right } of trains) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (right) { vines(ctx, cv, t); continue; }
      gears.forEach((g, i) => R.gear(ctx, g.x, g.y, g.r, g.teeth, g.phase + t * g.speed, cols[i % cols.length], "rgba(40,25,10,.55)"));
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

function initLobby() {
  if (LAUNCH.away) return;                 // (handing over to the new menu: nothing to start here)
  if (!LAUNCH.on) lobbyGears();
  let saved = "";
  try { saved = localStorage.getItem("ba_name") || ""; } catch (e) { }
  $("nameInput").value = saved;
  $("connectBtn").onclick = () => connect();
  $("tutorialBtn").onclick = () => startTutorial();
  $("coopBtn").onclick = () => startCoopRoom();
  $("nameInput").onkeydown = (e) => { if (e.key === "Enter") connect(); };
  $("createBtn").onclick = () => send({ t: "create", name: $("roomName").value.trim() });
  $("addAIBtn").onclick = () => send({ t: "addAI" });
  $("startBtn").onclick = (ev) => {
    if (roomState && roomState.slots.length < 2 && !roomState.coop) {
      // no opponent: warn once, second click starts a sandbox game
      const b = ev.currentTarget;
      if (!b.dataset.armed) {
        b.dataset.armed = "1"; b.textContent = "No opponent! Click again to play alone";
        $("soloWarn").classList.remove("hidden");
        setTimeout(() => { delete b.dataset.armed; b.textContent = "Commence Battle"; $("soloWarn").classList.add("hidden"); }, 5000);
        return;
      }
      delete b.dataset.armed; b.textContent = "Commence Battle"; $("soloWarn").classList.add("hidden");
    }
    send({ t: "start" });
  };
  $("leaveBtn").onclick = () => { leaveRoom(); showPanel("browser"); };
  for (const id of ["lobbyChatIn", "roomChatIn"]) {
    $(id).onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) { send({ t: "chat", text: e.target.value.trim() }); e.target.value = ""; } };
  }
  $("overBtn").onclick = () => {
    $("over").classList.add("hidden");
    if (G && !G.over) leaveRoom();
    endGame();
  };
  $("watchBtn").onclick = () => { $("over").classList.add("hidden"); };
  $("menuBtn").onclick = () => toggleMenu();
  $("mResume").onclick = () => toggleMenu(false);
  $("mManual").onclick = () => { toggleMenu(false); MANUAL.open(); };
  $("mPause").onclick = () => { if (soloGame()) toggleMenu(false, true); else { send({ t: "pause" }); toggleMenu(false); } };
  $("mSettings").onclick = () => menuPage("settings");
  // (the settings are changed in the middle of a battle: their button goes straight back to it, Escape to the menu)
  $("mBack").onclick = () => toggleMenu(false);
  $("mFull").onclick = () => { goFullscreen(); toggleMenu(false); };
  $("mLock").onclick = () => { LOCK.setPref(!LOCK.pref); toggleMenu(true); };
  $("mLockSpeed").oninput = (e) => { LOCK.setSpeed(+e.target.value); $("mLockSpeedV").textContent = "×" + LOCK.speed.toFixed(2); };
  $("mPtrInfo").onclick = () => { PTR.set(!PTR.on); toggleMenu(true); };
  $("mView").onclick = () => { V3B.cycle(); toggleMenu(true); };                                   // view3d: top-down, oblique, 3D
  $("mQ3d").onclick = () => { V3B.cycleQuality(); toggleMenu(true); };                              // view3d
  $("mLight").onclick = () => { LIGHT.cycleQuality(); toggleMenu(true); };
  // [qa9] the 3D picture's smoothing and its sharpening, at once and saved (view3d/boot.js)
  $("mSmooth").onclick = () => { V3B.setSmooth(!V3B.smooth); toggleMenu(true); };
  $("mSharp").oninput = (e) => { V3B.setSharp(+e.target.value); };
  $("mBars").onclick = () => { BARS.mode = BARS.MODES[(BARS.MODES.indexOf(BARS.mode) + 1) % BARS.MODES.length]; try { localStorage.setItem("ba.hpbars", BARS.mode); } catch (e) {} toggleMenu(true); };
  $("mVol").value = SFX.volume;
  $("mVol").oninput = (e) => { SFX.setVolume(+e.target.value); };
  // two-step confirmation inside the menu (native confirm() popups are blocked in some browsers)
  $("mSurrender").onclick = (ev) => {
    if (!G || G.defeated || G.over) return;
    // close the menu first: against Automatons the open menu pauses the game, and a paused game takes no orders
    confirmClick(ev.currentTarget, "Surrender", () => { toggleMenu(false); cmd({ c: "surrender" }); });
  };
  $("mLeave").onclick = (ev) => {
    if (!G) return;
    const leave = () => { leaveRoom(); toggleMenu(false); endGame(); };
    if (G.defeated || G.over) leave();
    else confirmClick(ev.currentTarget, "Leave Game", leave);
  };
  // sent by the new menu (or an invite link): launch.js drives the lobby's messages itself, under its own screen
  if (LAUNCH.on) LAUNCH.begin();
  else if (saved) connect();
  // online games hosted by others viewing the page come and go: keep the list current
  if (typeof NET !== "undefined") {
    NET.onChange(() => { if (ws && !ws.remote && !roomState) renderRooms(lastRooms); if (roomState && !G) renderRoom(roomState); });
    NET.onwarn = (t) => alertLobby(t);
    if (NET.p2p) {
      // standalone edition: friends join with the host's game code (or its invite link)
      $("p2pJoin").classList.remove("hidden");
      const join = () => { const c = NET.cleanCode($("joinCode").value); if (c.length >= 4) connect({ code: c, host: "BA-" + c }); };
      $("joinCodeBtn").onclick = join;
      $("joinCode").onkeydown = (e) => { if (e.key === "Enter") join(); };
    }
  }
}

// the tutorial runs on our own in-browser server: ask it straight away if we're connected to it, else connect first
let tutPending = false;
function startTutorial() {
  roomState = null;
  if (ws && !ws.remote && ws.readyState === 1 && me.id != null) {
    if (typeof NET !== "undefined") NET.unadvertise();
    send({ t: "tutorial" });
    return;
  }
  tutPending = true;
  connect();
}

function connect(online) {
  const name = $("nameInput").value.trim() || "Commander";
  try { localStorage.setItem("ba_name", name); } catch (e) { }
  $("connStatus").textContent = online ? "Joining " + online.host + "'s game…" : "Connecting…";
  if (ws) { ws.onclose = null; try { ws.close(); } catch (e) { } }
  if (typeof NET !== "undefined" && !online) NET.unadvertise();
  roomState = null;
  // online: a guest seat in someone else's game (net.js); otherwise our own in-browser server, or the Python server
  ws = online ? NET.connect(online, name) : window.LOCAL_SIM ? new LocalSocket() : new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  $("netStatus").textContent = online ? `Joining ${online.host}'s game…` : "";
  if (online) ws.onstatus = (t) => { $("netStatus").textContent = t; };
  ws.onopen = () => send({ t: "hello", name });
  ws.onmessage = (ev) => {
    const m = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
    if (ev.fv && m.fv) m.fv.g = ev.fv;          // a snapshot's sight grid comes beside its text (local.js)
    onMsg(m);
  };
  ws.onclose = (ev) => {
    const inGame = !!G;
    if (LAUNCH.on) LAUNCH.dropped = true;    // (endGame below is the line going, not the player leaving)
    if (G) endGame();
    if (online) {
      const why = (ev && ev.reason) || "Disconnected from the game.";
      // lost in the middle of a game: try once to rejoin it (the host gives the seat back, with the game as it is now)
      if (inGame && !online.retried && !/dropped you/.test(why)) { online.retried = true; $("connStatus").textContent = why + " Trying to rejoin…"; LAUNCH.say(why + " Trying to rejoin…"); setTimeout(() => connect(online), 2000); return; }
      if (LAUNCH.on) { LAUNCH.lost(why); return; }
      connect(); alertLobby(why); return;    // back to our own lobby
    }
    if (LAUNCH.on) { LAUNCH.lost("The game's simulation stopped."); return; }
    $("connStatus").textContent = "Disconnected from the server.";
    showPanel("connect");
  };
}
// An order's answer before the game's. Online every command waits for the input delay, and drawing units ahead of the
// host's positions there (tried) made them swing about whenever their path turned, so online the ordered units only
// turn to face the click at once, until the game's answer shows them moving; everything drawn stays where the game
// says it is.
// Alone the wait is short but still felt: the next tick (up to 33 ms) and the drawing clock's margin behind the newest
// snapshot (clockStep, about 45 ms) before the first step shows: 60-110 ms from the click, more in long frames. So
// alone a unit also starts to creep at once, along the straight line to where the game will send it (its own spot
// in the group, as spread_goals in the simulation keeps a compact group's shape), at its speed (units start at full
// speed in the game too), easing off as it nears a third of a tile ahead (so it never stops short of the game's
// answer with a jolt). Once the game's own positions show it moving,
// that small lead is let go only as the unit goes on (a quarter of each step it makes: it looks a little slower for a
// moment, and does not step back unless the game's way leaves backward); if the game does not move it (refused, already there, a Stop), the lead slides
// back at 3 px a second, too slowly to be seen. The units' true positions are not
// touched: only where they are drawn (e.x, e.y after SNAPENTS.place), so nothing in the game itself can differ.
const PRED = { MAX: 10, GIVE: 0.25, SLIDE: 3, WAIT: 0.4 };
function predictMove(ids, wx, wy) {
  if (!G || !ws) return;
  const alone = !ws.remote && !G.ld, now = performance.now();
  const us = [];
  for (const id of ids) {
    const e = G.ents.get(id);
    if (!e || e.isBld || e.owner !== G.me || !(D.units[e.kind].speed > 0) || (e.fl & 16)) continue;
    us.push(e);
  }
  // each unit's own goal, as the simulation will pick it for a compact group (spread_goals): the formation kept,
  // squeezed round the click; a loose group packs round the click, which the line to the click itself serves well
  const n = us.length;
  let cx = 0, cy = 0; for (const e of us) { cx += e.tx ?? e.x; cy += e.ty ?? e.y; }
  cx /= n || 1; cy /= n || 1;
  let spread = 0; for (const e of us) spread = Math.max(spread, Math.hypot((e.tx ?? e.x) - cx, (e.ty ?? e.y) - cy));
  const keep = n > 1 && spread < 5 * T && Math.hypot(wx - cx, wy - cy) > spread + T, f = Math.min(0.8, Math.sqrt(n) * 0.55 * T / Math.max(spread, 1));
  for (const e of us) {
    const sx = e.tx ?? e.x, sy = e.ty ?? e.y;
    const gx = keep ? wx + (sx - cx) * f : wx, gy = keep ? wy + (sy - cy) * f : wy;
    const old = e.pred, d = Math.hypot(gx - sx, gy - sy);
    // (a body that turns slowly, data turn: the Behemoth, the Ironclad, the Landship, turns where it stands before it
    // sets off more than 0.45 rad off its way, so it neither swings to the click at once nor creeps ahead then)
    const turn = !!D.units[e.kind].turn, off = Math.abs(Math.atan2(Math.sin(Math.atan2(gy - sy, gx - sx) - (e.face || 0)), Math.cos(Math.atan2(gy - sy, gx - sx) - (e.face || 0))));
    e.pred = { tx: gx, ty: gy, t0: now, creep: alone && d > T && (e.air || lineOpen(sx, sy, gx, gy)) && !(turn && off > 0.45), turn, sx, sy, ux: (gx - sx) / (d || 1), uy: (gy - sy) / (d || 1),
      ox: old ? old.ox || 0 : 0, oy: old ? old.oy || 0 : 0, bx: old ? old.ox || 0 : 0, by: old ? old.oy || 0 : 0, go: false, lt: now, still: !(Math.hypot(e.vx || 0, e.vy || 0) > 0.3 * D.units[e.kind].speed * T) };
  }
}
// whether the straight way is open ground as far as this player knows (else the game's path leaves another way, round
// the cliff, water or building, and a start along the straight line would be taken back)
function lineOpen(x0, y0, x1, y1) {
  const b = G.blocked, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (T / 2));
  for (let i = 1; i <= n; i++) {
    const tx = Math.floor((x0 + (x1 - x0) * i / n) / T), ty = Math.floor((y0 + (y1 - y0) * i / n) / T);
    if (tx < 0 || ty < 0 || tx >= G.w || ty >= G.h) return false;
    const v = b[ty * G.w + tx];
    if (v && v !== 4 && v !== 6) return false;          // (ramps and bridges are walked; rock, water, cliffs, woods, buildings not)
  }
  return true;
}
// a Stop or Hold Position: any lead the drawn units have is let go (gently, as when the game moves them)
function predictStop(ids) { for (const id of ids || []) { const e = G && G.ents.get(id); if (e && e.pred) { e.pred.creep = false; e.pred.go = true; } } }
function predict(e, now) {
  now = performance.now();                  // (the click's own clock: a frame's time can be from before the click)
  const p = e.pred, t = Math.max(0, now - p.t0) / 1000, dt = Math.max(0, Math.min(0.1, (now - p.lt) / 1000)), spd = (D.units[e.kind].speed || 0) * T;
  p.lt = now;
  // the game's answer: its own drawn position moving off along the way (or a while without one)
  const vx = e.vx || 0, vy = e.vy || 0, v = Math.hypot(vx, vy), dx = p.tx - e.x, dy = p.ty - e.y, d = Math.hypot(dx, dy) || 1;
  // (a unit that stood still: walking off at a fair pace any way, as it may round a wall; an idle unit's shuffles
  // are slower than that)
  const answered = v > 0.3 * spd && (p.still || (vx * dx + vy * dy) / (v * d) > 0.5) || (e.x - p.sx) * p.ux + (e.y - p.sy) * p.uy > 0.5;
  if (!p.go && (answered || t > (p.creep ? PRED.WAIT : Math.min(1, (G.predLag || 0.3) + 0.3)))) { p.go = true; p.gt = now; p.f0 = p.pf; }
  if (!p.go && p.creep) {
    // (on top of what is left of an order's lead just before, fading: a quick second click never jumps a unit back)
    const k = PRED.MAX * (1 - Math.exp(-spd * t / PRED.MAX)), f = Math.exp(-dt / 0.3);
    p.bx *= f; p.by *= f;
    p.ox = p.bx + p.ux * k; p.oy = p.by + p.uy * k;
  } else if (p.ox || p.oy) {
    // let go of the lead: a part of the game's own step this frame, and a slow slide
    const L = Math.hypot(p.ox, p.oy), step = p.px == null ? 0 : Math.hypot(e.x - p.px, e.y - p.py);
    const k = Math.max(0, L - step * PRED.GIVE - PRED.SLIDE * dt) / L;
    p.ox *= k; p.oy *= k;
    if (L * k < 0.05) p.ox = p.oy = 0;
  }
  p.px = e.x; p.py = e.y;
  e.x += p.ox; e.y += p.oy;
  if (!p.go) { if (!p.turn && Math.hypot(p.tx - e.x, p.ty - e.y) > 4) e.face = Math.atan2(p.ty - e.y, p.tx - e.x); p.pf = e.face; }
  else if (p.f0 != null && now - p.gt < 150) {
    // the facing handed back over a few frames, not in one: the game's way can leave at another angle than the click's
    let da = e.face - p.f0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    e.face = p.f0 + da * (now - p.gt) / 150;
  }
  if (p.go && !p.ox && !p.oy && now - p.gt >= 150) e.pred = null;
}
// leaving a room: a guest goes back to its own in-browser lobby
function leaveRoom() {
  if (G && !G.over) NETX.autoSave();          // (asked before leaving: the answer comes ahead of the leave)
  roomState = null;
  send({ t: "leave" });
  if (ws && ws.remote) setTimeout(() => connect(), 300);
}

function showPanel(which) {
  for (const p of ["connect", "browser", "roomPanel"]) $(p).classList.toggle("hidden", p !== which);
  if (which !== "roomPanel") titleMood(null);          // out of a room: the title scene goes back to its usual night
}
// The title scene (menu.js) follows the room: sunny when every opponent is an Easy automaton or a handicapped
// commander, darker toward the erupting mountain with the handicap you set yourself.
function titleMood(r) {
  if (!window.TitleScene) return;
  const me = r ? r.slots.findIndex((s) => s.cid === r.you) : -1;
  if (me < 0) { window.TitleScene.setMood(false, 0); return; }
  const mine = r.slots[me];
  const ally = (i) => (r.mapTeams ? r.mapTeams[i] === r.mapTeams[me] : r.slots.length > 2 && mine.team != null && r.slots[i].team === mine.team);
  const foes = r.slots.filter((s, i) => i !== me && !ally(i));
  const easy = foes.length > 0 && foes.every((s) => (s.ai ? (s.level || "normal") === "easy" : (s.hc || 0) > 0));
  window.TitleScene.setMood(easy, mine.hc || 0);
}
// a unit's full health on the page: its data less its owner's lobby handicap (the sim's unit_maxhp, without research)
function hpMul(owner) { const p = G && G.players && G.players[owner]; return p && p.hc ? 1 - p.hc / 100 : 1; }

function onMsg(m) {
  if (LAUNCH.on && LAUNCH.msg(m)) return;     // (the new menu's front door: a refusal while it sets up a room is its own)
  switch (m.t) {
    case "welcome":
      me.id = m.id; me.name = m.name; showPanel("browser");
      if (tutPending && !ws.remote) { tutPending = false; send({ t: "tutorial" }); break; }
      if (coopPending && !ws.remote) { coopPending = false; send({ t: "coop" }); break; }
      // opened from an invite link: join that game once we're in our own lobby
      if (typeof NET !== "undefined" && NET.pendingJoin && !ws.remote) { const c = NET.pendingJoin; NET.pendingJoin = null; setTimeout(() => connect({ code: c, host: "BA-" + c }), 200); }
      break;
    case "lobby":
      if (!roomState) { showPanel("browser"); if (typeof NET !== "undefined" && !ws.remote) NET.unadvertise(); }
      renderRooms(m.rooms); break;
    case "room":
      roomState = m; if (!G) { showPanel("roomPanel"); renderRoom(m); }
      // hosting in the browser edition: show the game to everyone else viewing this page
      if (typeof NET !== "undefined" && !ws.remote && ws.openRemote && m.host === m.you && !LAUNCH.private)
        NET.advertise({ id: m.id, name: m.name, host: me.name, n: m.slots.length, started: !!m.started }, ws);
      break;
    case "start": startGame(m); if (typeof NET !== "undefined" && NET.hosting) NET.update({ started: true }); if (ws && ws.gm) ws.gm.retried = false; break;
    case "s": {
      // every snapshot keeps its rows, even with no game on the page; a new game's first one is made whole
      SNAPENTS.take(m, () => send({ t: "snapd", full: 1 }));
      if (G) { snapIn(m.d && !G.snapWhole ? SNAPENTS.whole(m) : m); G.snapWhole = true; }
    } break;
    case "msg":
      if (G) {
        if (showMsg(m.text, m.good ? "good" : "bad"))
          SFX.message(m, G.faction);                            // a boss is coming, a building done, research, a refusal...
      } else alertLobby(m.text);
      break;
    case "snd": if (G && m.k === "ready") SFX.ready(m.kind, G.faction); break;
    case "tut": TUT.event(m); break;
    case "chat": addChat(m); SFX.play("chat"); break;
    case "replay": NETX.onReplay(m); break;           // (online play extras: the end of this file)
    case "desync": NETX.onDesync(m); break;
    case "over": if (G) {
      NETX.autoSave();
      G.overSecs = m.secs;                               // the clock stops where the result card's battle length says
      gameOver(m.winners ? (m.winners.includes(G.me) ? G.me : (m.winners.length ? m.winners[0] : -1)) : m.winner); showStats(m);
      if (m.coop) coopOver(m);
      if (TUT.active()) TUT.over(m.winners ? m.winners.includes(G.me) : m.winner === G.me);
    } break;
  }
}
function alertLobby(text) { if (LAUNCH.on && LAUNCH.say(text)) return; $("connStatus").textContent = text; addChat({ from: "Club", text }); }

let lastRooms = [];
function renderRooms(rooms) {
  lastRooms = rooms;
  const el = $("roomList");
  el.innerHTML = "";
  // games hosted by other people viewing this page (online, through net.js)
  const online = typeof NET !== "undefined" && ws && !ws.remote ? NET.games() : [];
  for (const gm of online) {
    const d = document.createElement("div");
    d.className = "roomItem online";
    d.innerHTML = `<span>${esc(gm.name)} <span class="muted">hosted by ${esc(gm.host)} (${gm.n}/4${gm.started ? ", in battle" : ""})</span></span>`;
    if (!gm.started && gm.n < 4) {
      const b = document.createElement("button"); b.className = "brass small"; b.textContent = "Join";
      b.onclick = () => connect(gm); d.appendChild(b);
    }
    el.appendChild(d);
  }
  if (!rooms.length && !online.length) el.innerHTML = '<p class="muted">No engagements yet. Host one!' +
    (typeof NET !== "undefined" && NET.available ? (NET.p2p ? " To play with a friend, one of you hosts and sends the other the game code or invite link." : " Games hosted by anyone else viewing this page appear here too.") : "") + "</p>";
  for (const r of rooms) {
    const d = document.createElement("div");
    d.className = "roomItem";
    d.innerHTML = `<span>${esc(r.name)} <span class="muted">(${r.n}/4${r.started ? ", in battle" : ""})</span></span>`;
    if (!r.started && r.n < 4) {
      const b = document.createElement("button"); b.className = "brass small"; b.textContent = "Join";
      b.onclick = () => send({ t: "join", id: r.id }); d.appendChild(b);
    }
    el.appendChild(d);
  }
}
const COLORS = ["#c0392b", "#2e6fd8", "#3f9d4b", "#d9a21b", "#8e4fc2", "#1fa3a0"];
const MAX_SEATS = 6;
const LV_NAMES = { easy: "Easy", normal: "Normal", hard: "Hard", cheater: "Cheater (+20% income)" };
const FA_NAMES = { concord: "Brass Concord", court: "Verdant Court", random: "Random" };
function optSelect(title, opts, value, onchange) {
  const sel = document.createElement("select"); sel.className = "lvl"; if (title) sel.title = title;
  for (const [k, v] of opts) { const o = document.createElement("option"); o.value = k; o.textContent = v; if (String(value) === String(k)) o.selected = true; sel.appendChild(o); }
  sel.onchange = () => onchange(sel.value);
  return sel;
}
function tagEl(text, cls) { const t = document.createElement("span"); t.className = "tag" + (cls ? " " + cls : ""); t.textContent = text; t.title = text; return t; }
function renderRoom(r) {
  $("roomTitle").textContent = r.name;
  const host = r.host === r.you;
  const cur = (r.maps || []).find((x) => x.id === r.map);
  const maxTeams = cur ? cur.players : 2;
  $("roomCount").textContent = `${r.slots.length} of ${maxTeams} starts`;
  const el = $("slots"); el.innerHTML = "";
  // one row per seat, its settings in columns: faction, team, then handicap (commanders) or skill (automatons)
  r.slots.forEach((s, i) => {
    const mine = s.cid === r.you, mayEdit = mine || (s.ai && host);
    const d = document.createElement("div"); d.className = "slot"; d.setAttribute("role", "listitem"); d.style.borderColor = COLORS[Number.isInteger(s.color) ? s.color : i];
    const who = document.createElement("div"); who.className = "who";
    who.innerHTML = `<span class="nm" title="${esc(s.name)}">${esc(s.name)}</span>` + (s.cid === r.host ? '<span class="tag role">HOST</span>' : "") +
      (s.ai ? '<span class="tag role">AI</span>' : "") + (mine ? '<span class="tag role">YOU</span>' : "");
    d.appendChild(who);
    // the faction, with its crest beside it (logos.js)
    const fa = document.createElement("span"); fa.className = "faPick"; fa.innerHTML = typeof LOGO === "function" ? LOGO(s.faction || "concord", 26) : "";
    fa.appendChild(mayEdit ? optSelect("Faction", Object.entries(FA_NAMES), s.faction || "concord", (v) => send({ t: "faction", i, faction: v }))
      : tagEl(FA_NAMES[s.faction || "concord"]));
    d.appendChild(fa);
    // teams: fixed by seat on a team map; otherwise as many as the map has starts (3+ seats; no team = free for all)
    if (r.mapTeams) d.appendChild(tagEl(`Team ${r.mapTeams[i] + 1}`, `team${r.mapTeams[i]}`));
    else if (r.slots.length > 2 && mayEdit) {
      const opts = [["", "No team"]]; for (let k = 0; k < maxTeams; k++) opts.push([String(k), `Team ${k + 1}`]);
      const ts = optSelect("Allies share vision and win together", opts, s.team == null ? "" : s.team, (v) => send({ t: "team", i, team: v === "" ? null : Number(v) }));
      d.appendChild(ts);
    } else if (r.slots.length > 2 && s.team != null) d.appendChild(tagEl(`Team ${s.team + 1}`, `team${s.team}`));
    else d.insertAdjacentHTML("beforeend", '<span class="none">—</span>');
    if (s.ai) {
      d.appendChild(host ? optSelect("Automaton skill", Object.entries(LV_NAMES), s.level || "normal", (v) => send({ t: "aiLevel", i, level: v }))
        : tagEl(LV_NAMES[s.level || "normal"]));
    } else if (mine) {
      // handicap: each commander sets their own (up to half their units' health)
      const opts = []; for (let v = 0; v <= 50; v += 5) opts.push([String(v), v ? `−${v}% health` : "No handicap"]);
      d.appendChild(optSelect("Handicap: your units have this much less health", opts, s.hc || 0, (v) => send({ t: "handicap", i, hc: Number(v) })));
    } else if (s.hc) d.appendChild(tagEl(`Handicap −${s.hc}%`, "hc"));
    else d.insertAdjacentHTML("beforeend", '<span class="none">—</span>');
    if (s.ai && host) {
      const b = document.createElement("button"); b.className = "kick"; b.textContent = "✕"; b.title = b.ariaLabel = `Remove ${s.name}`;
      b.onclick = () => send({ t: "kick", i }); d.appendChild(b);
    } else d.appendChild(document.createElement("span"));        // (keeps the last column, where ✕ goes)
    el.appendChild(d);
  });
  // the map: its picture, the host's choice (maps too small for the seats are greyed out), what it is
  const mr = $("mapRow"); mr.innerHTML = "";
  const mapKind = (mp) => (mp.teams ? "2v2" : mp.players === 2 ? "1v1" : mp.fixed ? `${mp.players} players` : `up to ${mp.players}`);
  if (cur) {
    if (host) {
      const ms = optSelect("Map", r.maps.map((mp) => [mp.id, `${mp.name} (${mapKind(mp)})`]), r.map, (v) => send({ t: "map", id: v }));
      [...ms.options].forEach((o, k) => { if (r.maps[k].players < r.slots.length) o.disabled = true; });
      mr.appendChild(ms);
    } else mr.insertAdjacentHTML("beforeend", `<span class="mapname">${esc(cur.name)} <small class="muted">(${mapKind(cur)})</small></span>`);
    const ds = document.createElement("p"); ds.className = "muted small";
    ds.textContent = cur.desc + (cur.fixed ? "" : " A fresh map each game.");
    mr.appendChild(ds);
  }
  drawMapPreview(r);
  // standalone edition: the host's game code and invite link to send to friends
  const pc = $("p2pCode");
  if (typeof NET !== "undefined" && NET.p2p && host) {
    pc.classList.remove("hidden");
    const code = NET.code;
    if (!code) pc.textContent = "Opening your game to friends…";
    else {
      pc.innerHTML = `Friends join with the code <b>BA-${esc(code)}</b> or `;
      const b = document.createElement("button"); b.className = "dark small"; b.textContent = "Copy invite link";
      b.onclick = () => { const l = NET.inviteLink(); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => { b.textContent = "Copied!"; }).catch(() => prompt("Invite link:", l)); };
      pc.appendChild(b);
    }
  } else pc.classList.add("hidden");
  $("addAIBtn").style.display = host ? "" : "none";
  $("startBtn").style.display = host ? "" : "none";
  $("addAIBtn").disabled = r.slots.length >= MAX_SEATS;      // (a seat past the map's starts moves the room to a bigger map)
  coopRoom(r);                             // the Versus / Co-op control, and a co-op room's briefing
  titleMood(r);
}
// The room's map picture: a miniature painting of the map in its theme (R.mapPreview, from the server's preview) with
// each seat's start in its colour. A click opens a large view with a legend. The Uncharted Wilds have none: unexplored
// until played.
function mapOwners(r) {
  // starts: whose is whose by the map's seating for this many seats (lobby teams may move allies next to each other)
  const pv = r.preview, seats = pv.seats && (pv.seats[r.slots.length] || (r.slots.length === 1 ? [0] : null)), owner = new Map();
  if (seats) seats.forEach((st, p) => owner.set(st, p));
  return owner;
}
function drawMapPreview(r) {
  const cv = $("mapPreview"), blank = $("mapBlank"), pv = r.preview;
  blank.hidden = !!pv;
  cv.style.imageRendering = "auto";        // (no zoom cursor or tooltip: the large view is there for a click, unadvertised)
  cv.onclick = pv ? () => showMapBig(roomState || r) : null;
  if (!pv) { cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); cv.setAttribute("aria-label", "No preview: the map is unexplored"); if (mapBig) mapBig.remove(); return; }
  // sharp on any screen: one canvas pixel per device pixel of its box
  const px = Math.round((cv.clientWidth || 264) * (window.devicePixelRatio || 1));
  if (cv.width !== px || cv.height !== px) cv.width = cv.height = px;
  R.mapPreview(cv, pv, { colors: r.slots.map((s, i) => COLORS[Number.isInteger(s.color) ? s.color : i]).concat(COLORS.slice(r.slots.length)), owner: mapOwners(r), tracks: r.coop && r.coop.tracks, roads: r.coop && r.coop.roads, marks: r.coop && r.coop.marks });
  cv.setAttribute("aria-label", `Map preview: ${pv.starts.length} starts`);
  if (mapBig && mapBig.isConnected) showMapBig(r);       // the large view follows the room
}
// the large view: the same painting as big as the window allows, with the map's name and what the markers mean
let mapBig = null;
function showMapBig(r) {
  if (!r || !r.preview) return;
  if (!mapBig) {
    mapBig = document.createElement("div");
    mapBig.style.cssText = "position:fixed;inset:0;z-index:900;display:grid;place-content:center;justify-items:center;gap:10px;background:rgba(6,4,2,.88);cursor:zoom-out";
    mapBig.innerHTML = '<canvas role="img" style="display:block;border:1px solid #000;box-shadow:0 0 0 1px #c39a45aa,0 8px 40px #000"></canvas><div style="font:15px var(--f-body,serif);color:#cdbb96;display:flex;gap:6px 20px;flex-wrap:wrap;justify-content:center;align-items:center;max-width:92vw"></div>';
    mapBig.onclick = () => mapBig.remove();
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && mapBig.isConnected) mapBig.remove(); });
  }
  const cur = r.maps && r.maps.find((mp) => mp.id === r.map), cv = mapBig.firstChild;
  const css = Math.max(264, Math.min(innerWidth - 40, innerHeight - 110, 880)), px = Math.round(css * (window.devicePixelRatio || 1));
  cv.style.width = cv.style.height = css + "px";
  if (cv.width !== px) cv.width = cv.height = px;
  R.mapPreview(cv, r.preview, { colors: r.slots.map((s, i) => COLORS[Number.isInteger(s.color) ? s.color : i]).concat(COLORS.slice(r.slots.length)), owner: mapOwners(r), tracks: r.coop && r.coop.tracks, roads: r.coop && r.coop.roads, marks: r.coop && r.coop.marks });
  cv.setAttribute("aria-label", `Map: ${cur ? cur.name : r.map}`);
  const key = (mark, text) => `<span style="white-space:nowrap">${mark} ${text}</span>`;
  mapBig.lastChild.innerHTML = `<b style="font:700 17px var(--f-display,serif);letter-spacing:.06em;color:#e8c46a">${esc(cur ? cur.name : "")}</b>`
    + key('<span style="display:inline-block;width:13px;height:13px;border-radius:50%;background:#c0392b;border:2px solid #fff;vertical-align:-3px"></span>', "start")
    + key('<span style="display:inline-block;width:14px;height:9px;border-radius:50%;background:#24232a;border:1px solid #a9a6b4;vertical-align:-1px"></span>', "coal")
    + key('<span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:#7fd4ff;box-shadow:0 0 6px #7fd4ff;vertical-align:-1px"></span>', "aether vent")
    + key('<span style="color:#e4ebff">&#9650;</span>', "Ancient Spire")
    + key('<span style="color:#c070ff">&#11042;</span>', "Relic Engine")
    // (a siege mission's places, drawn by R.mapPreview from room.coop.marks)
    + (r.coop && r.coop.marks && r.coop.marks.length ? key('<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#1fa3a0;border:1px solid #e9fffc;vertical-align:-2px"></span>', "the Keep")
      + key('<span style="display:inline-block;width:14px;height:10px;background:#7a3a12;border:1px solid #ffe2b0;vertical-align:-1px"></span>', "the Cinderworks")
      + key('<span style="color:#ef7d1a">&#9650;</span>', "errand sites") : "");
  if (!mapBig.isConnected) document.body.appendChild(mapBig);
}
function addChat(m) {
  const target = G ? $("chatlog") : (roomState ? $("roomChat") : $("lobbyChat"));
  const d = document.createElement("div");
  d.innerHTML = `<b style="color:${m.color || "#ecd08a"}">${esc(m.from)}:</b> ${esc(m.text)}`;
  target.appendChild(d);
  target.scrollTop = target.scrollHeight;
  if (G) { setTimeout(() => d.remove(), 15000); while (target.children.length > 8) target.firstChild.remove(); }
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }

// =====================================================================================
// Game setup
// =====================================================================================
const canvas = $("view");
const ctx = canvas.getContext("2d");
// The fog of war is its own layer over the view (#fogLayer: one pixel per tile, which the browser's compositor
// stretches and smooths, placed with the camera every frame), and what goes over the fog (the tutorial's and a
// co-op mission's markers, the selection box, the order's label) is drawn on #overLayer. Stretching the fog over the
// whole view on the page's own canvas cost as much as drawing the ground. ?foglayer=0 draws it on the canvas.
const fogLayer = $("fogLayer"), overLayer = $("overLayer"), octx = overLayer.getContext("2d");
const FOG_DOM = !/[?&]foglayer=0\b/.test(location.search);
if (!FOG_DOM) { fogLayer.style.display = "none"; overLayer.style.display = "none"; }
const mm = $("minimap");
const mctx = mm.getContext("2d");

function showCountdown(text, small) {
  const el = $("countdown");
  el.classList.toggle("hidden", !text);
  el.classList.toggle("small", !!small);
  el.textContent = text;
  if (text && !small) { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
}
// hud: the HUD is dressed after the faction played: style.css #game[data-faction] styles the panels' contents, and
// hudframes.js paints the frames round them (brass bezels on japanned plate, or a living branch round heartwood)
function hudTheme(fac) {
  $("game").dataset.faction = fac;
  HUDFRAME.setFaction(fac);
}
function startGame(m) {
  NETX.newGame();
  send({ t: "snapd", on: 1 });   // snapshots as deltas from here (snapents.js; the simulation's own copy on this machine)
  FB.reset();
  LIGHT.reset();           // (the lighting setting "auto" starts at full again)
  if (mapBig) mapBig.remove();
  $("lobby").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("over").classList.add("hidden");
  $("chatlog").innerHTML = "";
  const w = m.w, h = m.h;
  const terrain = new Uint8Array(w * h), levels = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { terrain[i] = m.terrain.charCodeAt(i) - 48; levels[i] = m.levels.charCodeAt(i) - 48; }
  G = {
    w, h, terrain, levels, players: m.players, me: m.you, seed: m.seed, zoom: 1.12, cams: {}, defeated: false, paused: null,
    blind: !!(m.map && m.map.blind), mapInfo: m.map || null,
    faction: (m.players[m.you] && m.players[m.you].faction) || "concord", bloom: new Uint8Array(w * h), bloomTrue: new Uint8Array(w * h), bloomVer: 0,
    ents: new Map(), sel: new Set(), groups: {}, lastGroup: { d: -1, t: 0 },
    cam: { x: 0, y: 0, z: 1 }, camInit: false,
    vis: new Uint8Array(w * h), visAir: new Uint8Array(w * h), explored: new Uint8Array(w * h),
    // where nothing may be placed, as this player knows it: worked out when read (placing a building, the 3D
    // view's scenery), at most once a snapshot, rather than for every snapshot
    _blocked: new Uint8Array(w * h), blockedDirty: true,
    get blocked() { if (this.blockedDirty) { this.blockedDirty = false; computeBlocked(); } return this._blocked; },
    ghosts: new Map(), razed: new Set(), patrols: new Map(), particles: [], shots: [], decals: [], dying: [], markers: [], pings: [], targets: [], beams: [], bolts: [], storms: [], fields: [], subIdx: 0,
    mode: null, menu: "main", pl: null, tick: 0, snapT: 0, over: false,
    keys: {}, mouse: { x: innerWidth / 2, y: innerHeight / 2, in: false, canvas: false }, drag: null, pan: null, lastClick: { t: 0, id: 0 },
    lastAttackAlert: -99999, hover: null, cardSig: "", idleIdx: 0, hallIdx: 0,
  };
  G.hz = m.hz || 20; window.BA_STEP = 1000 / G.hz;      // game ticks per second (the transports pace snapshots by it)
  G.theme = m.map && m.map.theme;
  OV.setMapTod(G.theme, m.map && m.map.id);   // the oblique view's hour: dusk and night are lit (oblique/lighting.js)
  TRACKS.reset(G);                          // tracks in the snow (tracks.js): snow maps only
  // the oblique view bakes ahead what each player can field (in spare frame time): your own units first, then the
  // others' units, then your buildings, so the first sight of a kind does not stall a frame
  {
    const list = [], seats = G.players.map((p, i) => [p, i]).filter(([p]) => p && p.faction);
    seats.sort((a, b) => (b[1] === G.me) - (a[1] === G.me));
    for (const [p, i] of seats) for (const k in D.units) if (D.units[k].faction === p.faction) list.push([k, myColor(i), false]);
    const mine = G.players[G.me];
    if (mine) for (const k in D.buildings) if (D.buildings[k].faction === mine.faction) list.push([k, myColor(G.me), true, (D.buildings[k].size || 2) * T]);
    OV.prebakeKinds(list);
  }
  // (in the 3D view the 2D ground is not painted at the start: on a big map that was a 2.5 to 5.6 s block on the
  // page and 64 MB or more kept for a picture nobody sees. A stand-in of one pixel holds its place; the real one is
  // painted by the worker the first time a 2D view draws the ground (drawGround), or at once on a map the minimap
  // cannot draw without it)
  if (V3B.want && w === h) { G.terrainCanvas = document.createElement("canvas"); G.terrainCanvas.width = G.terrainCanvas.height = 1; G.terrainLazy = true; }
  else paintTerrain(true);
  terrainWorker();
  const built3d = V3B.gameStart(G);         // view3d: the map built in 3D if the 3D view is chosen                         // (started now: ready for the first switch of view)
  coopStart(m);                            // a co-op mission: its rails onto the ground, its objective panel
  // minimap layers: full-colour terrain (inside vision) over a greyed-out copy (outside vision)
  const mk = () => { const c = document.createElement("canvas"); c.width = c.height = 200; return c; };
  // (painted like the lobby's map picture: scaling the big terrain canvas down to 200 px comes out speckled and flat)
  G.mmColor = mk(); G.mmColor.getContext("2d").drawImage(w === h ? R.minimap(200, w, terrain, levels, m.map && m.map.theme) : G.terrainCanvas, 0, 0, 200, 200);
  G.mmGray = mk();
  { const gc = G.mmGray.getContext("2d"); gc.drawImage(G.mmColor, 0, 0);
    const id = gc.getImageData(0, 0, 200, 200), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 0.62; d[i] = l; d[i + 1] = l * 0.97; d[i + 2] = l * 0.92; }
    gc.putImageData(id, 0, 0); }
  G.mmTmp = mk();
  G.visCanvas = document.createElement("canvas"); G.visCanvas.width = w; G.visCanvas.height = h;
  G.visCtx = G.visCanvas.getContext("2d"); G.visImg = G.visCtx.createImageData(w, h);
  G.unexCanvas = document.createElement("canvas"); G.unexCanvas.width = w; G.unexCanvas.height = h;
  G.unexCtx = G.unexCanvas.getContext("2d"); G.unexImg = G.unexCtx.createImageData(w, h);
  G.fogCanvas = document.createElement("canvas"); G.fogCanvas.width = w; G.fogCanvas.height = h;
  G.fogCtx = G.fogCanvas.getContext("2d");
  G.fogImg = G.fogCtx.createImageData(w, h);
  if (FOG_DOM) {
    fogLayer.width = w; fogLayer.height = h; fogLayer.style.width = w + "px"; fogLayer.style.height = h + "px";
    fogLayer.style.visibility = "hidden"; fogLayer.at = "";            // (shown once the first fog is in it)
  }
  // the Court's main resource is Aetherium, so it goes first in the top bar
  const resC = $("rCoal").parentElement, resA = $("rAether").parentElement;
  if (G.faction === "court") { resC.parentElement.insertBefore(resA, resC); resA.title = "Aetherium (main resource)"; resC.title = "Coal (tech resource)"; }
  else { resC.parentElement.insertBefore(resC, resA); resC.title = "Coal (main resource)"; resA.title = "Aether (tech resource)"; }
  hudTheme(G.faction);
  G.bloomCanvas = document.createElement("canvas"); G.bloomCanvas.width = w; G.bloomCanvas.height = h;
  G.bloomCtx = G.bloomCanvas.getContext("2d"); G.bloomImg = G.bloomCtx.createImageData(w, h);
  for (const [id, k] of [["icoCoal", "coal"], ["icoAether", "aether"], ["icoSupply", "supply"]]) {
    const c = $(id).getContext("2d"); c.clearRect(0, 0, 22, 22); c.drawImage(R.resIcon(k, 22), 0, 0);
  }
  resize();
  toggleMenu(false);
  $("pauseBanner").classList.add("hidden");
  // the server holds the clock until everyone has loaded, then counts down from 3
  G.countdown = "wait";
  G.loadF = 0;                              // (how far the loading has come, 0..1, for the old lobby's line; the front door's bar has its own steps, launch.js)
  showCountdown("Preparing the battlefield…", true);
  V3B.onProgress = (f, what) => { G.loadF = Math.max(G.loadF || 0, 0.25 * f); if (G.countdown === "wait") showCountdown("Preparing the battlefield… " + Math.round(f * 100) + "% (" + what + ")", true); };   // view3d
  if (m.tutorial) TUT.start(m.lesson || 0); else TUT.stop();
  MUSIC.setState("game");
  const g0 = G;
  G.loadT0 = performance.now(); G.loadDone = 0;
  Promise.resolve(built3d).catch(() => {}).then(() => loadWait(g0)).then(() => { if (G === g0) send({ t: "ready" }); });   // view3d: after the 3D map is built
  if (!loopRunning) { loopRunning = true; requestAnimationFrame(frame); }
  prewarmBuildings();
}
// The whole battlefield before the clock (view3d; owner's note of 26 Dec: "load the models before the game begins").
// The 3D ground is up in seconds, but the models of every kind the game can show (all players' factions' whole
// rosters, a mission's own kinds, the map's neutral works) and the theme's trees and rocks come after it, and a
// battle that began then showed stand-ins and popping trees, and stalled when a new kind first appeared. So every
// page, in every game, tells the server it has loaded only when all of it is in (V3.opening().done), or after
// LOAD_CAP ms, so a slow machine still gets in; the server holds the clock for everyone meanwhile (its own cap is a
// little longer, server.js) and shows the others whom they wait for. Only when the ticks begin changes: the
// simulation is the same.
const LOAD_CAP = 44000;
function openingState() {
  if (!V3B.want || !V3B.on || !V3B.mod || !V3B.mod.opening) return null;
  return V3B.mod.opening();
}
// The one question the gate asks: a promise that settles when the view is wholly prepared for play: the 3D view's
// own V3.prepare (every model, the mission's kinds, the neutrals and the props, the detail layers and the shaders'
// warm-up). The bar is fed meanwhile by openingState (V3.opening's f, which counts the warm-up's share).
function viewReady(g0) {
  // (the view's own promise, V3.prepare: every model, the detail layers and the shaders' warm-up; or this game over,
  // or the 3D view given up)
  return new Promise((res) => {
    let asked = false;
    const p = () => {
      if (G !== g0 || !V3B.want) return res();
      if (!asked && V3B.mod && V3B.mod.prepare) { asked = true; V3B.mod.prepare().then(res, res); }
      setTimeout(p, 100);
    };
    p();
  });
}
// a line for the loading screen: what is still coming
function openingLine() {
  const o = openingState();
  if (!o) return "";
  if (o.done) return G && G.waitNames && G.waitNames.length ? "Waiting for " + G.waitNames.join(", ") + "…" : "Ready.";
  if (o.warming || o.layers) return "Preparing the shaders…";
  if (!o.props) return "Growing the trees and setting the rocks… " + Math.round(o.fP * 100) + "%";
  if (o.nM) return "Bringing in the models: " + o.dM + " of " + o.nM;
  return "Bringing in the models…";
}
function loadWait(g0) {
  let over = false;
  // the bar and the line under it, while the view gets ready
  const show = () => {
    if (over || G !== g0) return;
    const o = openingState();
    if (o) {
      // the ground was the first quarter; the props and every model the rest (as the view counts them)
      G.loadF = Math.max(G.loadF || 0, 0.25 + 0.75 * Math.min(1, o.f));
      if (G.countdown === "wait") showCountdown(openingLine(), true);
    }
    setTimeout(show, 100);
  };
  show();
  // (the cap covers the fetching only: at the cap, what is in is still warmed before the page says it is ready, V3.warmNow,
  // so the battle never opens on a burst of shader compiles)
  const cap = new Promise((res) => setTimeout(res, LOAD_CAP)).then(() => (G === g0 && V3B.want && V3B.mod && V3B.mod.warmNow ? V3B.mod.warmNow() : null)).catch(() => {});
  return Promise.race([viewReady(g0), cap]).then(() => { over = true; if (G === g0) { G.loadF = 1; G.loadDone = performance.now(); } });
}
// The ground: painted once per game, and again when the view changes (the oblique view paints the faces of cliffs
// that face the camera as walls and stands its trees up; oblique/view.js lends the painter the trees), when the
// lighting setting changes how the ground is graded at dusk and night, or the time of day is cycled. In the oblique
// view the trees are also listed by tile, so the ones standing in front of a unit or a building can be drawn again
// over it (G.treeAt). A co-op mission's rails and roads go onto whichever ground is painted.
// Painting a whole map takes 2-4 s on a software renderer: done on the page in play, it froze the game for that
// long on every view switch and lighting change. So in play it is painted by a worker (oblique/terrain_worker.js:
// the same painter into an OffscreenCanvas, back as an ImageBitmap) while the page goes on drawing the ground it
// has, and the last two grounds painted are kept, so switching back is instant. Only the game's first ground is
// painted here, before play (sync), or here whenever the worker is unavailable (?terrainworker=0 turns it off).
const TW = { w: null, ready: false, failed: false, id: 0, waiting: false };
// (and the oblique buildings' sprites are baked off the page too, by view.js's worker: OV.drawBuilding)
OV.bldWorker = true;
function terrainWorker() {
  if (TW.failed) return null;
  if (!TW.w) {
    try {
      if (typeof Worker !== "function" || typeof OffscreenCanvas !== "function" || /[?&]terrainworker=0\b/.test(location.search)) throw new Error("not available");
      TW.w = new Worker("oblique/terrain_worker.js");
      TW.w.onmessage = (ev) => {
        const m = ev.data;
        if (m.ready) { TW.ready = true; if (TW.waiting) { TW.waiting = false; if (G) paintTerrain(); } }
        else if (m.failed) terrainFail(m.failed);
        else terrainDone(m);
      };
      TW.w.onerror = (ev) => { ev.preventDefault && ev.preventDefault(); terrainFail(ev.message || "worker error"); };
    } catch (err) { terrainFail(String(err && err.message || err)); return null; }
  }
  return TW.w;
}
function terrainFail(why) {
  if (TW.failed) return;
  TW.failed = true; TW.ready = false;
  if (why !== "not available") console.warn("terrain worker off, painting on the page:", why);
  if (TW.w) { try { TW.w.terminate(); } catch (e) {} TW.w = null; }
  if (TW.waiting || TW.pending) { TW.waiting = false; TW.pending = null; if (G) paintTerrain(true); }
}
// which ground the view wants now: the view and the grade (dusk and night, oblique only)
function terrainKey() {
  const ob = OV.on, c = ob ? LIGHT.groundRatio() : null;
  return (ob ? "ob" : "td") + "|" + (c ? c.join(",") : "");
}
function treeIndex(trees) {
  if (!trees) return null;
  const at = new Map();
  for (const tr of trees) {
    const k = Math.floor(tr.y / T) * G.w + Math.floor(tr.x / T);
    let l = at.get(k); if (!l) at.set(k, l = []); l.push(tr);
  }
  return at;
}
function useTerrain(key, t) {
  G.terrainCanvas = t.cv; G.terrainView = key[0] === "o"; G.treeAt = t.treeAt; G.terrainKey = key;
  const keep = G.terrainKeep;
  keep.delete(key); keep.set(key, t);
  for (const [k, o] of keep) {
    if (keep.size <= 2) break;
    keep.delete(k);
    if (o.cv !== G.terrainCanvas && typeof o.cv.close === "function") o.cv.close();       // (an ImageBitmap's memory)
  }
}
function paintTerrain(sync) {
  G.terrainLazy = false;
  const key = terrainKey(), keep = G.terrainKeep || (G.terrainKeep = new Map());
  if (keep.has(key)) { useTerrain(key, keep.get(key)); return; }
  const w = !sync && G.terrainCanvas && terrainWorker();
  if (w) {
    if (!TW.ready) { TW.waiting = true; return; }
    const ob = OV.on, c = ob ? LIGHT.groundRatio() : null, co = G.coop && G.coop.info;
    TW.pending = { id: ++TW.id, key, game: G };
    w.postMessage({ id: TW.id, w: G.w, h: G.h, T, ter: G.terrain, lev: G.levels, seed: G.seed, theme: G.theme, ob, C: OB.C,
      tracks: co && co.tracks || null, roads: co && co.roads || null, grade: c ? OB.css(c) : null });
    return;
  }
  const ob = OV.on, cv = R.terrain(G.w, G.h, T, G.terrain, G.levels, G.seed, G.theme, ob ? { oblique: true, tree: OV.terrainTree, C: OB.C } : null);
  if (G.coop) { R.rails(cv, G.coop.info.tracks, T, G.terrain, G.w); if (G.coop.info.roads) R.roads(cv, G.coop.info.roads, T); }
  // the oblique view at dusk or night: the ground (and its trees) lit a little darker than what stands on it, graded
  // once here rather than every frame (oblique/lighting.js)
  if (ob) LIGHT.gradeCanvas(cv);
  useTerrain(key, { cv, treeAt: ob ? treeIndex(cv.trees) : null });
}
// a ground from the worker: kept, and shown if it is still the one the view wants
function terrainDone(m) {
  const p = TW.pending;
  if (!p || m.id !== p.id || p.game !== G || !G) return;
  TW.pending = null;
  if (m.err) { console.warn("terrain worker:", m.err); terrainFail(m.err); return; }
  const cv = m.bm;
  if (m.glow) { cv.glow = m.glow; if (m.cells) m.glow.cells = m.cells; }
  cv.trees = m.trees;
  OV.seedTrees(m.trees2);
  const t = { cv, treeAt: p.key[0] === "o" ? treeIndex(m.trees) : null };
  if (p.key === terrainKey()) useTerrain(p.key, t);
  else { G.terrainKeep.set(p.key, t); paintTerrain(); }      // (the view moved on meanwhile: paint what it wants now)
}
// The ground on screen, kept at the view's own scale. Drawing the whole ground scaled to the view every frame was a
// third of a frame on a software renderer (a scaled or sub-pixel blit filters every pixel it writes), the lava's
// pulsing glow over it another third. So the ground is cut into tiles of GTILE device pixels, each painted once at
// the view's scale, glow included, and drawn at whole pixels (a plain copy). The glow pulses between GLOW_LO and
// GLOW_HI: a tile with glow in it is kept twice, with the glow added at each, and the bright copy is laid over the
// dim one at the pulse's strength (a mix of the two is the glow added at that strength). The tiles are the same
// pixels the direct drawing gave. They are dropped when the ground, the zoom or the pixel ratio changes; while the
// zoom eases, and for a tile not made yet (a few are made a frame, the ones round the view in spare time), that part
// is drawn directly as before. ?groundcache=0 turns it off.
const GTILE = 512, GLOW_LO = 0.45, GLOW_HI = 0.7, GTILE_MAX = 64;          // (64 tiles: 64 MB)
const GC = { src: null, ver: -1, K: 0, tiles: new Map(), cells: null, made: 0, direct: 0, off: /[?&]groundcache=0\b/.test(location.search) };
const glowAt = (now) => 0.575 + 0.125 * Math.sin(now / 1400);
// which 64 px cells of the map have any glow in them (tiles without any keep one copy): sent by the terrain worker
// with the ground, or worked out here once
function glowCells(gl) {
  if (gl.cells) return gl.cells;
  try {
    const c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
    const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
    return (gl.cells = R.glowCellsOf(g.getImageData(0, 0, gl.width, gl.height).data, gl.width, gl.height, gl.width / (G.w * T)));
  } catch (e) { return null; }
}
function groundTile(i, j, K, MW, MH) {
  const src = G.terrainCanvas, gl = src.glow, w = Math.min(GTILE, MW - i * GTILE), h = Math.min(GTILE, MH - j * GTILE);
  const mw = G.w * T, mh = G.h * T;
  // the tile's map rect, 2 px wider so the filtering at its edge sees the same neighbours as a whole-view draw
  const x0 = Math.max(0, i * GTILE / K - 2), y0 = Math.max(0, j * GTILE / K - 2);
  const x1 = Math.min(mw, (i * GTILE + w) / K + 2), y1 = Math.min(mh, (j * GTILE + h) / K + 2);
  const mk = () => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.setTransform(K, 0, 0, K, -i * GTILE, -j * GTILE);
    g.drawImage(src, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    return [c, g];
  };
  const [cv, g] = mk();
  let hi = null;
  if (gl) {
    const cells = GC.cells, gs = gl.width / mw;
    let any = !cells;
    if (cells) for (let cy = Math.max(0, Math.floor(y0 / 64) - 1); !any && cy <= Math.min(cells.h - 1, Math.floor(y1 / 64) + 1); cy++)
      for (let cx = Math.max(0, Math.floor(x0 / 64) - 1); cx <= Math.min(cells.w - 1, Math.floor(x1 / 64) + 1); cx++) if (cells.bits[cy * cells.w + cx]) { any = true; break; }
    if (any) {
      const hg = mk()[1];
      for (const [c2, a] of [[g, GLOW_LO], [hg, GLOW_HI]]) {
        c2.globalCompositeOperation = "lighter"; c2.globalAlpha = a;
        c2.drawImage(gl, x0 * gs, y0 * gs, (x1 - x0) * gs, (y1 - y0) * gs, x0, y0, x1 - x0, y1 - y0);
      }
      hi = hg.canvas;
    }
  }
  return { cv, hi, used: 0 };
}
// draw the ground in view. ctx is in the world transform: scale K, translated by whole device pixels (tx, ty).
// Returns false when the caller is to draw it directly instead (while the zoom eases).
function drawGround(ctx, K, tx, ty, now) {
  const src = G.terrainCanvas;
  if (G.zoomT != null || GC.off) return false;
  if (GC.src !== src || GC.ver !== (G.terrainVer || 0) || GC.K !== K) {
    GC.tiles.clear(); GC.src = src; GC.ver = G.terrainVer || 0; GC.K = K;
    GC.cells = src.glow ? glowCells(src.glow) : null;
  }
  const MW = Math.ceil(G.w * T * K), MH = Math.ceil(G.h * T * K), NI = Math.ceil(MW / GTILE), NJ = Math.ceil(MH / GTILE);
  const i0 = Math.max(0, Math.floor(-tx / GTILE)), j0 = Math.max(0, Math.floor(-ty / GTILE));
  const i1 = Math.min(NI - 1, Math.floor((canvas.width - tx - 1) / GTILE)), j1 = Math.min(NJ - 1, Math.floor((canvas.height - ty - 1) / GTILE));
  const t0 = performance.now(), glowA = src.glow ? (glowAt(now) - GLOW_LO) / (GLOW_HI - GLOW_LO) : 0;
  let made = 0;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const key = j * 4096 + i;
    let t = GC.tiles.get(key);
    // (made a few a frame: at least one, more while it is quick)
    if (!t && (made === 0 || performance.now() - t0 < 4)) { t = groundTile(i, j, K, MW, MH); GC.tiles.set(key, t); made++; GC.made++; }
    if (t) {
      t.used = now;
      ctx.drawImage(t.cv, tx + i * GTILE, ty + j * GTILE);
      if (t.hi && glowA > 0.002) { ctx.globalAlpha = Math.min(1, glowA); ctx.drawImage(t.hi, tx + i * GTILE, ty + j * GTILE); ctx.globalAlpha = 1; }
    } else {
      // not made yet: this part directly, as the whole view used to be drawn
      GC.direct++;
      ctx.setTransform(K, 0, 0, K, tx, ty);
      const x0 = i * GTILE / K, y0 = j * GTILE / K, x1 = Math.min(G.w * T, (i + 1) * GTILE / K), y1 = Math.min(G.h * T, (j + 1) * GTILE / K);
      ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      if (src.glow) {
        const gl = src.glow, gs = gl.width / (G.w * T);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = glowAt(now);
        ctx.drawImage(gl, x0 * gs, y0 * gs, (x1 - x0) * gs, (y1 - y0) * gs, x0, y0, x1 - x0, y1 - y0);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  ctx.restore();
  // spare time: the ring round the view, so a pan doesn't wait for its tiles; and never more than GTILE_MAX kept
  if (!made && performance.now() - t0 < 3) {
    ring: for (let j = Math.max(0, j0 - 1); j <= Math.min(NJ - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(NI - 1, i1 + 1); i++) {
      const key = j * 4096 + i;
      if (!GC.tiles.has(key)) { const t = groundTile(i, j, K, MW, MH); t.used = now; GC.tiles.set(key, t); GC.made++; break ring; }
    }
  }
  // (a tile with glow counts twice: it is kept twice)
  let held = 0; for (const t of GC.tiles.values()) held += t.hi ? 2 : 1;
  if (held > GTILE_MAX) {
    const old = [...GC.tiles].sort((a, b) => a[1].used - b[1].used);
    for (let k = 0; k < old.length && held > GTILE_MAX; k++) { held -= old[k][1].hi ? 2 : 1; GC.tiles.delete(old[k][0]); }
  }
  return true;
}
// switching the view mid-game: repaint the ground (the baked sprites are kept: switching back is then instant, not a
// minute of re-baking; they are the same at the same zoom)
OV.onChange((on) => {
  if (!G) return;
  if (!G.terrainLazy) paintTerrain();        // (a 3D start's 2D ground is still to be painted at the first 2D frame)
  if (V3B.quiet) return;                     // view3d: the 3D view turned the oblique one off under it
  showMsg(on ? "Oblique view (\\ for top-down)." : "Top-down view (\\ for oblique).", "");
});
// the lighting setting changing between full and the lighter modes grades the ground differently: repaint it once
LIGHT.onGradeChange(() => { if (G && OV.on && !G.terrainLazy) paintTerrain(); });
function prewarmBuildings() {
  // Each building's detailed body is baked the first time it is drawn (10-30 ms for the big ones), which would hitch
  // the frame where a new kind first goes up. Bake every player's faction buildings in their colour now, one per
  // timer slice while the countdown runs, at the screen's own scale so the bakes are the ones play will use.
  if (typeof B2 === "undefined") return;
  const g = document.createElement("canvas").getContext("2d"), z = devicePixelRatio * ((G.cam && G.cam.z) || 1);
  const jobs = [], game = G;
  for (const p of G.players) {
    if (!p || !p.faction) continue;
    for (const [k, b] of Object.entries(D.buildings)) if (b.faction === p.faction && B2.has(k)) jobs.push([k, p.color, b.size * T]);
  }
  const step = () => {
    if (G !== game || !jobs.length) return;
    const [k, col, s] = jobs.shift();
    g.setTransform(z, 0, 0, z, 0, 0); R.building(g, k, col, s, 0, { face: 0, fl: 0 });
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

function endGame() {
  V3B.gameEnd();                            // view3d
  TUT.stop();
  MUSIC.setState("title");
  showCountdown("", false);
  LOCK.release();
  G = null;
  toggleMenu(false);
  $("game").classList.add("hidden");
  if (LAUNCH.on) { LAUNCH.afterGame(); return; }      // back to the new menu, or (the line lost) its own screen
  $("lobby").classList.remove("hidden");
  if (roomState) { showPanel("roomPanel"); renderRoom(roomState); }
  else showPanel("browser");
}

// end-of-game summary table under the Victory/Defeat banner
function showStats(m) {
  let el = $("overStats");
  if (!el) { el = document.createElement("div"); el.id = "overStats"; $("overText").after(el); }
  if (!m.stats) { el.innerHTML = ""; return; }
  const mm = Math.floor(m.secs / 60), ss = String(m.secs % 60).padStart(2, "0");
  el.innerHTML = `<p class="muted">Battle length ${mm}:${ss}</p><table><tr><th></th><th>Coal mined</th><th>Aether mined</th><th>Units built</th><th>Destroyed</th><th>Lost</th></tr>` +
    m.stats.map((p) => `<tr><td><span class="swatch" style="background:${p.color}"></span>${esc(p.name)} <span class="muted">${p.faction === "court" ? "Verdant Court" : "Brass Concord"}</span></td>` +
      `<td>${p.mined[0]}</td><td>${p.mined[1]}</td><td>${p.made}</td><td>${p.killed}</td><td>${p.lost}</td></tr>`).join("") + `</table>`;
}
function gameOver(winner) {
  G.over = true;
  const won = winner === G.me;
  if (!G.defeated) SFX.stinger(won ? "victory" : winner < 0 ? null : "defeat");
  $("overText").textContent = won ? "Victory!" : (winner < 0 ? "Stalemate" : "Defeat");
  $("overText").className = won ? "won" : (winner < 0 ? "even" : "lost");   // (style.css colours each in the faction's palette)
  $("overBtn").textContent = "Back to the menu";
  $("watchBtn").classList.add("hidden");
  $("over").classList.remove("hidden");
  LOCK.release();
}
function showDefeat() {
  G.defeated = true;
  SFX.stinger("defeat");
  $("overText").textContent = "Defeat";
  $("overText").className = "lost";
  $("overBtn").textContent = "Leave Battle";
  $("watchBtn").classList.remove("hidden");
  $("over").classList.remove("hidden");
  LOCK.release();
  G.sel.clear();
}
function confirmClick(btn, label, fn) {
  if (btn.dataset.armed) {
    delete btn.dataset.armed; btn.textContent = label; fn();
    return;
  }
  btn.dataset.armed = "1";
  btn.textContent = "Click again to confirm";
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = label; } }, 3000);
}
// against Automatons only (one human), opening the menu holds the game still
function soloGame() { return !!(G && G.players && G.players.filter((p) => !p.ai).length === 1); }
// the Field Office has two pages: the main one and Settings (Escape goes back one level)
function menuPage(page) {
  $("menuMain").classList.toggle("hidden", page !== "main");
  $("menuSettings").classList.toggle("hidden", page !== "settings");
  SFX.play("click", 0.7);
}
function toggleMenu(show, keepPaused) {
  const el = $("menu");
  if (show === undefined) show = el.classList.contains("hidden");
  const was = !el.classList.contains("hidden");
  if (show && !was) { $("menuMain").classList.remove("hidden"); $("menuSettings").classList.add("hidden"); }
  el.classList.toggle("hidden", !show);
  if (G && !G.over && soloGame() && was !== show) send({ t: "menu", open: show, keep: !!keepPaused });
  if (show && G) {
    const mi = G.mapInfo;
    const allies = G.players.filter((p, i) => isFriend(i)).map((p) => p.name);
    $("mapInfo").textContent = !mi ? "" : `Map: ${mi.name} (${mi.teams ? "2v2" : mi.players === 2 ? "1v1" : `${mi.players} players`})` +
      (mi.blind ? ` · code ${mi.code} (enter it in the lobby to play this exact map again)` : "") + (allies.length ? ` · Allied with ${allies.join(", ")}` : "");
    // against computer players the open menu already holds the game: this button closes the menu and leaves it paused
    // (the Paused banner shows; Esc, F10 or the Pause key resumes)
    $("mPause").textContent = !soloGame() && G.paused ? "Resume Game" : "Pause Game";
    $("mPause").title = soloGame() ? "Close the menu and keep the game paused. Esc (twice: the menu, then back) or the Pause key resumes." : "";
    $("mPause").disabled = G.over;
    $("mSurrender").disabled = G.defeated || G.over;
    $("mManual").textContent = (G.faction === "court" ? "Codex" : "Field Manual") + " (?)";   // (the Court's is the Codex: manual.js)
    $("mFull").textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen (unlocks all hotkeys)";
    $("mLock").textContent = "Keep cursor inside the game: " + (LOCK.pref ? "On" : "Off");
    // (said in the menu, since it decides how the pointer feels: the lock's pointer is drawn by the game and can only
    // follow the hand a frame late; the system's own never trails, and needs no lock in full screen)
    $("mLockNote").textContent = LOCK.pref
      ? "On: the pointer cannot leave the game, so the view scrolls at every edge, even beside a second screen. The game then draws the pointer itself, and it can lag behind your hand a little, more in a big battle. Recommended: Off, and play in Fullscreen."
      : "Off (recommended): the pointer is your system's own and never lags. Play in Fullscreen and the screen's edges scroll the view. With a second screen beside this one the pointer can cross onto it: the view then scrolls only a moment and waits for it to come back.";
    $("mLockSpeed").value = LOCK.speed; $("mLockSpeedV").textContent = "×" + LOCK.speed.toFixed(2);
    $("mLockSpeed").disabled = !LOCK.pref; $("mLockSpeedL").classList.toggle("off", !LOCK.pref);
    $("mPtrInfo").textContent = "Pointer readout: " + (PTR.on ? "On" : "Off");
    $("mView").textContent = "View: " + V3B.name() + " (\\)";                                         // view3d
    $("mQ3d").textContent = V3B.qualityLabel(); $("mQ3d").classList.toggle("hidden", !V3B.want);         // view3d
    // [qa9] (the sharpening is the smoothing pass's: without it the slider has nothing to do)
    $("mSmooth").textContent = "Smoothing: " + (V3B.smooth ? "On" : "Off"); $("mSmooth").classList.toggle("hidden", !V3B.want);
    $("mSharp").value = V3B.sharp; $("mSharp").disabled = !V3B.smooth; $("mSharpL").classList.toggle("hidden", !V3B.want);
    $("mSharpL").classList.toggle("off", !V3B.smooth);
    $("mLight").textContent = LIGHT.label();
    $("mBars").textContent = "Health bars: " + BARS.LABEL[BARS.mode];
    LOCK.release();   // use the real cursor inside menus (sliders etc.)
  }
}
function goFullscreen() {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  document.documentElement.requestFullscreen().then(() => {
    // Keyboard Lock lets the page receive Ctrl+1..9, Ctrl+W etc. instead of the browser
    if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(() => { });
  }).catch(() => showMsg("Fullscreen was blocked by the browser.", "bad"));
}

// UI scale: the HUD is designed for a 1000px-tall screen and scaled to the display, so it always
// covers the same share of the screen; the world zoom scales the same way.
let UIK = 1;
function resize() {
  UIK = Math.max(0.55, Math.min(2.6, Math.min(innerHeight / 1000, innerWidth / 1250)));
  document.documentElement.style.setProperty("--k", UIK);
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  if (FOG_DOM) { overLayer.width = canvas.width; overLayer.height = canvas.height; overLayer.dirty = false; }
  if (G) { G.cam.z = UIK * G.zoom; clampCam(); }
}
function hudPx() { return 184 * UIK; }   // (the console's deck starts 16 px below #hud's top: hudframes.js, hud3d_scene.js layout)
resize();
addEventListener("resize", () => { if (G) resize(); });

// =====================================================================================
// Snapshots
// =====================================================================================
function isWorker(e) { const i = D.units[e.kind]; return !!(i && i.tags.includes("worker")); }
function isTownHall(e) { const i = D.buildings[e.kind]; return !!(i && i.townhall); }
function entInfo(kind) { return D.units[kind] || D.buildings[kind] || null; }
function myColor(o) { return o >= 0 && G.players[o] ? G.players[o].color : "#999999"; }
// teams (2v2): an ally is another player on our team; allies share vision and are never attacked by right-click
function isAlly(o) {
  if (o === G.me) return true;
  const a = G.players[o], me = G.players[G.me];
  return !!(a && me && a.team != null && a.team === me.team);
}
function isFriend(o) { return o !== G.me && isAlly(o); }        // an ally, not ourselves

// Smooth motion: the page shows the game a moment behind the simulation, on the simulation's own clock. Snapshots
// (30 a second) wait in G.sq until the drawing clock G.kR (in game ticks) reaches their tick, and
// are applied then (positions, flags, health, events, removals, fog, all at once, so what is drawn agrees with
// itself); between the last applied snapshot and the next waiting one every unit is drawn at the point on the line
// between them that the clock has reached, and turned likewise. The clock runs at the game's speed, just far enough
// behind the newest snapshot that the next one has nearly always arrived when it is needed (clockStep: the least
// lead seen over the last two seconds, so the uneven arrival of snapshots and the page's own long frames never show
// as a unit stopping and lurching). It only eases (8% faster, up to 25% slower) toward where it should be, and only
// jumps after a pause or a long stall. When a snapshot is late after all, units carry on along their last velocity
// for up to two ticks. The lead this costs, about two snapshot intervals plus the page's longest frames, is what
// G.lead reports (ms).
function snapIn(m) {
  const q = G.sq || (G.sq = []);
  G.newK = Math.max(G.newK ?? m.k, m.k);
  // before the first frame, or with no frames drawn (a hidden tab), or a backlog: straight in
  if (!G.loop || q.length > 24) { while (q.length) onSnap(q.shift()); onSnap(m); G.pOff = null; return; }
  q.push(m);
}
function clockStep(now, rdt) {
  const hz = G.hz || 30, wall = now * hz / 1000, q = G.sq || [];
  if (G.newK == null) return G.tick || 0;
  // [qa10] paused, or waiting for a player who fell behind: the game stands still, and so does the clock, just where
  // it was (held back to the newest snapshot, every unit carried on a little stepped back once). Left running, it kept
  // reaching past the last snapshot, carried every moving unit on along its velocity, then jumped back by the 8-tick
  // rule below: units in motion rocked back and forth all through a pause (owner's note 124). It runs on again from
  // the same tick when a snapshot that is neither paused nor stalled comes in, with its window of leads begun afresh
  // (the pause's ever-shrinking leads would otherwise read as a two-second jump back).
  const still = (m) => !!(m.pz || m.lw);
  if ((G.paused || G.lagHeld) && !q.some((m) => !still(m))) {
    if (G.kHold == null) G.kHold = G.kR ?? G.newK;
    while (q.length && (G.lastK == null || q[0].k <= G.kHold || q[0].k <= G.lastK)) onSnap(q.shift());
    G.leadWin = null; G.kR = G.kHold;
    return G.kHold;
  }
  if (G.kHold != null) { G.pOff = G.kHold - wall; G.kHold = null; }
  const lead = G.newK - wall, win = G.leadWin || (G.leadWin = []);
  win.push(now, lead);
  while (win.length > 2 && win[0] < now - 2000) win.splice(0, 2);
  let least = Infinity; for (let i = 1; i < win.length; i += 2) if (win[i] < least) least = win[i];
  const want = least - 0.25;
  if (G.pOff == null || Math.abs(want - G.pOff) > 8) G.pOff = want;
  else { const d = rdt * hz / 1000, err = want - G.pOff; G.pOff += Math.max(-0.25 * d, Math.min(0.08 * d, err)); }
  const kR = G.kR = wall + G.pOff;
  // apply what the clock has reached (and at once anything at a tick already shown: a pause, the countdown)
  while (q.length && (G.lastK == null || q[0].k <= kR || q[0].k <= G.lastK)) onSnap(q.shift());
  G.lead = Math.round((G.newK - kR) * 1000 / hz);
  return kR;
}
function onSnap(m) {
  const now = performance.now();
  G.tick = m.k; G.pl = m.p; G.me = m.you;
  const cd = m.wait ? "wait" : m.cd || 0;
  G.waitNames = m.wait || null;           // (whom the server still waits for: the loading screen names them)
  if (cd === "wait" && G.countdown === "wait" && G.loadDone && m.wait && m.wait.length) showCountdown("Waiting for " + m.wait.map(esc).join(", ") + " to load…", true);
  if (cd !== G.countdown) {
    const was = G.countdown;
    G.countdown = cd;
    if (cd === "wait") showCountdown(G.loadDone ? "Waiting for " + m.wait.map(esc).join(", ") + " to load…" : openingLine() || "Preparing the battlefield…", true);
    else if (cd) { showCountdown(String(cd), false); SFX.play("count"); }
    else if (was) {
      showCountdown("", false);
      SFX.play("go");
      showMsg(G.faction === "court" ? "The battle begins. Drink Aetherium, grow Coal Roots and raise your host!" : "The battle begins. Mine coal, pump aether and choose your doctrine!", "good");
      // (the tip waits until the opening announcements have gone: three lines at once reached down over the base)
      if (!document.fullscreenElement) setTimeout(() => G && showMsg("Tip: Menu → Fullscreen lets Ctrl+number group hotkeys work in every browser.", ""), 9000);
    }
  }
  if (m.fv && m.fv.g) fogView(m.fv);
  if (m.bl) decodeBloom(m.bl);
  NETX.lag(m);                                       // waiting for a player who fell behind (online)
  G.lagHeld = !!m.lw;                                // (the drawing clock holds meanwhile: clockStep)
  if (m.ld) G.ld = m.ld;                             // input delay and turn buffer (online): how long FB waits
  if ((m.pz || null) !== G.paused) {
    G.paused = m.pz || null;
    const pb = $("pauseBanner");
    pb.classList.toggle("hidden", !G.paused);
    pb.innerHTML = G.paused ? "Paused<small>by " + esc(G.paused) + " · Menu (Esc) to resume</small>" : "";
  }
  if (!G.defeated && !G.defeatPending && !G.over && m.p[G.me] && !m.p[G.me].alive) { G.defeatPending = true; setTimeout(() => G && !G.over && showDefeat(), 600); }
  // entities hit by their own side since the last snapshot (you attacking your own building): no alert for those
  const ownHit = new Set();
  for (const ev of m.ev) if (ev[0] === "ff") ownHit.add(ev[1]);
  // the entities (snapents.js: a whole snapshot or a delta, to the same effect)
  const gone = G.gone = SNAPENTS.patch(G.ents, m, {
    now, hz: G.hz || 30, me: G.me, D, info: entInfo, hpMul, visible: isVisible, ownHit, attacked: underAttack,
    debris, built: consDone, refit: refitDone, anim: () => Math.random() * 5,
  });
  for (const id of gone.keys()) G.sel.delete(id);
  // a unit that has gone aboard a transport (or onto a howdah) leaves the selection that moment: it is not drawn, and
  // the command card must not offer its buttons (the simulation would refuse its orders anyway: handle_cmd)
  for (const id of G.sel) { const e = G.ents.get(id); if (e && carried(e)) { G.sel.delete(id); G.cardSig = ""; G.panelSig = ""; } }
  // [windup] the snapshots' stride in ticks (2 alone, 1 online): a wind-up's release is timed by it (handleEvent)
  if (G.lastK != null && m.k > G.lastK) G.kStep = Math.min(4, m.k - G.lastK);
  G.snapT = now; G.lastK = m.k;
  if (m.co) coopSnap(m.co);
  if (G.coop && G.coop.st && G.coop.st.md) siegeModules(G.coop.st);
  if (m.fd) thornFields(m.fd, now);
  if (m.fd && V3B.on) V3B.mod.fields(m.fd);   // view3d: the Thornwalls for the 3D effects
  for (const ev of m.ev) handleEvent(ev);
  computeFog();
  TRACKS.fromSnap(m, G, isAlly);            // tracks in the snow: ours from our units, the enemy's from m.tr (tracks.js)
  G.blockedDirty = true;                    // (computeBlocked on the next read of G.blocked)
  if (!G.camInit) {
    const hall = [...G.ents.values()].find((e) => isTownHall(e) && e.owner === G.me);
    if (hall) { centerOn(hall.x, hall.y); G.camInit = true; }
  }
}

// Bloom arrives run-length encoded: [owner+1, count, owner+1, count, ...]
function decodeBloom(rle) {
  const key = rle.join();
  if (key === G.bloomKey) return;          // unchanged resend: don't rebuild the big Bloom canvases
  G.bloomKey = key;
  const b = G.bloomTrue;
  let i = 0;
  for (let k = 0; k < rle.length; k += 2) { b.fill(rle[k], i, i + rle[k + 1]); i += rle[k + 1]; }
  refreshBloom(true);
}
// What Bloom we know of: our own everywhere, anyone else's only where we see it now (or as we last saw it)
function refreshBloom(force) {
  const t = G.bloomTrue, b = G.bloom, vis = G.vis, mine = G.me + 1;
  let changed = !!force && G.bloomVer === 0;
  for (let j = 0; j < b.length; j++) {
    const v = t[j];
    if ((vis[j] || v === mine || b[j] === mine) && b[j] !== v) { b[j] = v; changed = true; }
  }
  if (!changed) return;
  // mask image used to draw the Bloom: alpha where any Bloom is, tinted toward its owner's colour
  const px = G.bloomImg.data;
  for (let j = 0; j < b.length; j++) {
    const o = b[j];
    if (!o) { px[j * 4 + 3] = 0; continue; }
    const c = parseInt(myColor(o - 1).slice(1), 16);
    px[j * 4] = ((c >> 16) & 255) * 0.25 + 70 * 0.75; px[j * 4 + 1] = ((c >> 8) & 255) * 0.25 + 40 * 0.75; px[j * 4 + 2] = (c & 255) * 0.25 + 120 * 0.75;
    px[j * 4 + 3] = 255;
  }
  G.bloomCtx.putImageData(G.bloomImg, 0, 0);
  G.bloomVer++;
}
function computeBlocked() {
  // only what this player knows: terrain, resources, own buildings, and enemy buildings seen now or remembered
  const b = G._blocked;
  b.set(G.terrain);
  const mark = (ox, oy, w, h) => { for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) b[y * G.w + x] = 3; };
  for (const e of G.ents.values()) {
    if (!(e.isBld || e.isRes) || e.kind === "pump" || e.kind === "mine") continue;
    if (e.isBld && e.owner !== G.me && !entVisible(e)) continue;
    mark(e.ox, e.oy, e.w, e.h);
  }
  for (const g of G.ghosts.values()) if (g.kind !== "pump") mark(g.ox, g.oy, g.w, g.w);
  if (G.coop) coopBlocked(b);              // co-op: the rails
}

// the server's line-of-sight circles (sim los_circle): offsets nearest first, each with the offset one step back
// towards the centre; a tile is hidden when woodland lies anywhere along that chain
const LOS = new Map();
function losCircle(r) {
  let c = LOS.get(r);
  if (!c) {
    const ri = Math.ceil(r), pts = [];
    for (let dy = -ri; dy <= ri; dy++) for (let dx = -ri; dx <= ri; dx++) if (dx * dx + dy * dy <= r * r) pts.push([dx, dy]);
    pts.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
    const at = new Map(pts.map(([dx, dy], k) => [dx * 1000 + dy, k]));
    const offs = new Int16Array(pts.length * 2), par = new Int32Array(pts.length);
    pts.forEach(([dx, dy], k) => {
      offs[2 * k] = dx; offs[2 * k + 1] = dy;
      const d = Math.hypot(dx, dy);
      par[k] = d < 1.5 ? -1 : at.get(Math.round(dx * (d - 1) / d) * 1000 + Math.round(dy * (d - 1) / d));
    });
    c = { offs, par, hid: new Uint8Array(pts.length) };
    LOS.set(r, c);
  }
  return c;
}
const FOREST_T = 5;
function forestNear(tx, ty, r) {
  const { w, h, terrain } = G;
  if (!G.forestSat) {
    const W1 = w + 1, f = G.forestSat = new Int32Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += terrain[y * w + x] === FOREST_T ? 1 : 0; f[(y + 1) * W1 + x + 1] = f[y * W1 + x + 1] + row; } }
  }
  const x0 = Math.max(0, tx - r), y0 = Math.max(0, ty - r), x1 = Math.min(w - 1, tx + r), y1 = Math.min(h - 1, ty + r);
  if (x0 > x1 || y0 > y1) return false;
  const W1 = w + 1, f = G.forestSat;
  return f[(y1 + 1) * W1 + x1 + 1] - f[y0 * W1 + x1 + 1] - f[(y1 + 1) * W1 + x0] + f[y0 * W1 + x0] > 0;
}

// Our sight as the simulation has it: our worker sends it after each vision pass (every few ticks), snapshot field
// fv = {k, w, h} with a grid beside it, a byte a tile: 1 seen, 2 seen from the air, 4 explored (fog_view in
// sim_bundle.js). Once it has come, the fog is drawn from it, and only when it comes, not worked out here.
function fogView(fv) {
  const g = fv.g, n = G.w * G.h;
  if (fv.w !== G.w || fv.h !== G.h || g.length !== n) return;
  if (!G.simVis) { G.simVis = new Uint8Array(n); G.simAir = new Uint8Array(n); }
  const v = G.simVis, a = G.simAir, ex = G.explored;
  for (let i = 0; i < n; i++) { const b = g[i]; v[i] = b & 1; a[i] = (b >> 1) & 1; if (b & 4) ex[i] = 1; }
  G.simVisNew = true;
}
function computeFog() {
  const { w, h, vis, explored } = G;
  if (G.simVis) {
    // the simulation's sight: it changes every few ticks, and the fog pictures and the remembered buildings only
    // then (or on defeat)
    if (!G.simVisNew && G.fogDef === G.defeated && G.fogSoft) return;
    G.simVisNew = false; G.fogDef = G.defeated;
    if (G.defeated) { vis.fill(1); G.visAir.fill(1); } else { vis.set(G.simVis); G.visAir.set(G.simAir); }
  } else localSight();
  G.fogVer = (G.fogVer || 0) + 1;           // (the 3D view's fog texture eases toward a new one only then)
  fogPictures();
  fogGhosts();
}
// The simulation's height rule for sight (sight_levels in sim_bundle.js): a unit on a ramp sees from the highest level
// next to it (eye), and ground within 1.5 tiles of a ramp is open to the ramp's own level (need), so a line at the
// top of a ramp is seen from the slope below it.
const RAMP_T = 4, CLIFF_T = 3;
function sightLevels() {
  if (G.sightLv) return G.sightLv;
  const { w, h, terrain: ter, levels: level } = G, eye = Uint8Array.from(level), need = Uint8Array.from(level);
  for (let i = 0; i < w * h; i++) {
    if (ter[i] !== RAMP_T) continue;
    const x = i % w, y = (i - x) / w, lv = level[i];
    for (let ny = Math.max(0, y - 1); ny < Math.min(h, y + 2); ny++) for (let nx = Math.max(0, x - 1); nx < Math.min(w, x + 2); nx++) eye[i] = Math.max(eye[i], level[ny * w + nx]);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {        // (the sim's circle(1.5): the 3 x 3 square)
      const px = x + dx, py = y + dy;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const j = py * w + px;
      if (level[j] > lv && ter[j] !== CLIFF_T) need[j] = Math.min(need[j], lv);
    }
  }
  return (G.sightLv = { eye, need });
}
// Our sight worked out on the page: only before the simulation's sight arrives (the countdown, and a game page
// rejoined in lockstep until the next vision pass), since every seat is sent its sight grid. The same rules as
// update_vision in sim_bundle.js: the height rule above, woodland, two tiles point-blank whatever the height. (The
// simulation also shows, for 2 s, a unit that shoots one of ours from out of sight; the page has no record of that, and
// by then the simulation's grid has come.)
function localSight() {
  const { w, h, vis } = G;
  vis.fill(G.defeated ? 1 : 0);
  G.visAir.fill(G.defeated ? 1 : 0);
  const visAir = G.visAir;
  const lev = G.levels, { eye, need } = sightLevels();
  for (const e of G.ents.values()) {
    if (!isAlly(e.owner) || G.defeated || (e.fl & 16)) continue;   // our own and our allies' sight (not from inside a transport or a mine: update_vision)
    const info = entInfo(e.kind);
    const sr = (e.isBld && e.extra && e.extra.p !== undefined) ? 4 : info.sight;
    const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T);
    const ul = (e.air || info.elevated) ? 9 : eye[Math.max(0, Math.min(h - 1, ty)) * w + Math.max(0, Math.min(w - 1, tx))];
    const r2 = sr * sr;
    // same rules as the server: you only see ground at or below your own height (as sightLevels opens it), and not
    // past woodland
    if (ul < 9 && forestNear(tx, ty, Math.ceil(sr))) {
      const { offs, par, hid } = losCircle(sr), ter = G.terrain;
      for (let k = 0; k < par.length; k++) {
        const x = tx + offs[2 * k], y = ty + offs[2 * k + 1];
        let hd = 0;
        if (par[k] >= 0) {
          const p = par[k], px = tx + offs[2 * p], py = ty + offs[2 * p + 1];
          hd = hid[p] || (px >= 0 && px < w && py >= 0 && py < h && ter[py * w + px] === FOREST_T && lev[py * w + px] >= ul) ? 1 : 0;
        }
        hid[k] = hd;
        if (x >= 0 && x < w && y >= 0 && y < h) { visAir[y * w + x] = 1; if (!hd && need[y * w + x] <= ul) vis[y * w + x] = 1; }
      }
      continue;
    }
    for (let y = Math.max(0, ty - sr); y <= Math.min(h - 1, ty + sr); y++) {
      for (let x = Math.max(0, tx - sr); x <= Math.min(w - 1, tx + sr); x++) {
        const dx = x - tx, dy = y - ty;
        if (dx * dx + dy * dy <= r2) { visAir[y * w + x] = 1; if (need[y * w + x] <= ul) vis[y * w + x] = 1; }
      }
    }
  }
  // point-blank: an enemy on the ground within two tiles (edge to edge) of one of our ground units is seen
  if (!G.defeated) {
    const ours = [], theirs = [];
    for (const e of G.ents.values()) {
      if (e.isBld || e.isRes || e.air || e.owner == null || e.owner < 0 || (e.fl & 16)) continue;
      (isAlly(e.owner) ? ours : theirs).push(e);
    }
    if (ours.length && theirs.length) for (const o of theirs) for (const e of ours) {
      if (Math.hypot(e.x - o.x, e.y - o.y) - (e.r || 0) - (o.r || 0) > 2 * T) continue;
      const ox = Math.floor(o.x / T), oy = Math.floor(o.y / T);
      if (ox >= 0 && ox < w && oy >= 0 && oy < h) { vis[oy * w + ox] = 1; visAir[oy * w + ox] = 1; }
      break;
    }
  }
  // extra sight the server grants: Ancient Spires we hold, and units under our Wisp Mark
  const reveal = (cx, cy, sr) => {
    const tx = Math.floor(cx / T), ty = Math.floor(cy / T), r2 = sr * sr;
    for (let y = Math.max(0, ty - sr); y <= Math.min(h - 1, ty + sr); y++) for (let x = Math.max(0, tx - sr); x <= Math.min(w - 1, tx + sr); x++) {
      if ((x - tx) ** 2 + (y - ty) ** 2 <= r2) { vis[y * w + x] = 1; G.visAir[y * w + x] = 1; }
    }
  };
  const nowF = performance.now();
  for (const e of G.ents.values()) {
    if (e.isBld && e.extra && e.extra.ctrl != null && isAlly(e.extra.ctrl) && D.buildings[e.kind].watch) reveal(e.x, e.y, D.buildings[e.kind].watch.sight);
    if (e.markUntil > nowF && e.markBy != null && isAlly(e.markBy)) reveal(e.x, e.y, 4);
  }
}
function fogPictures() {
  const { w, h, vis, explored } = G;
  refreshBloom(false);
  const px = G.fogImg.data;
  const unseen = G.blind ? 255 : 175;               // blind maps: unexplored ground is pitch black
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    if (vis[i]) explored[i] = 1;
    px[i * 4] = 10; px[i * 4 + 1] = 10; px[i * 4 + 2] = 16;     // a cool, slightly blue dark: night over what you can't see
    const a = vis[i] ? 0 : explored[i] ? 120 : unseen;
    px[i * 4 + 3] = a; sum = (sum * 31 + a + i) | 0;
  }
  // the soft fog the view draws: the tile mask softened by a [1 2 1] blur across tiles, which the view stretches
  // with smoothing, so the edge of sight is a smooth gradient rather than tile steps (redone only when what you see
  // has changed). (It was a canvas blur filter on a copy at 4 px per tile: 10-25 ms on the page's thread every
  // snapshot while anything moved, as much as drawing the frame.)
  if (sum !== G.fogSum) {
    G.fogSum = sum;
    G.fogCtx.putImageData(G.fogImg, 0, 0);
    if (!G.fogSoft) {
      G.fogBlurCv = FOG_DOM ? fogLayer : document.createElement("canvas"); G.fogBlurCv.width = w; G.fogBlurCv.height = h;
      G.fogBlurImg = G.fogBlurCv.getContext("2d").createImageData(w, h); G.fogTmp = new Float32Array(w * h);
    }
    const bp = G.fogBlurImg.data, tmp = G.fogTmp;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      tmp[i] = (px[(i - (x > 0 ? 1 : 0)) * 4 + 3] + 2 * px[i * 4 + 3] + px[(i + (x < w - 1 ? 1 : 0)) * 4 + 3]) * 0.25;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      bp[i * 4] = 10; bp[i * 4 + 1] = 10; bp[i * 4 + 2] = 16;
      bp[i * 4 + 3] = (tmp[i - (y > 0 ? w : 0)] + 2 * tmp[i] + tmp[i + (y < h - 1 ? w : 0)]) * 0.25;
    }
    G.fogBlurCv.getContext("2d").putImageData(G.fogBlurImg, 0, 0);
    G.fogSoft = G.fogBlurCv;
    if (FOG_DOM) fogLayer.style.visibility = "visible";
  }
  // minimap masks: where we currently see (colour), and where we've never been (darkened)
  const vp = G.visImg.data, up = G.unexImg.data;
  for (let i = 0; i < w * h; i++) {
    vp[i * 4 + 3] = vis[i] ? 255 : 0;
    up[i * 4 + 3] = explored[i] ? 0 : G.blind ? 255 : 70;
  }
  G.visCtx.putImageData(G.visImg, 0, 0);
  G.unexCtx.putImageData(G.unexImg, 0, 0);
}
function fogGhosts() {
  // remembered enemy buildings
  for (const e of G.ents.values()) {
    if (e.isBld && !isAlly(e.owner) && isVisible(e.x, e.y) && !G.razed.has(e.id)) G.ghosts.set(e.id, { kind: e.kind, owner: e.owner, x: e.x, y: e.y, ox: e.ox, oy: e.oy, w: e.w, extra: e.extra });
  }
  for (const [id, g] of G.ghosts) if (!G.ents.has(id) && isVisible(g.x, g.y)) G.ghosts.delete(id);
}
function isVisible(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx < 0 || ty < 0 || tx >= G.w || ty >= G.h) return false;
  return G.vis[ty * G.w + tx] === 1;
}
function isExplored(tx, ty) { return tx >= 0 && ty >= 0 && tx < G.w && ty < G.h && G.explored[ty * G.w + tx] === 1; }
function entVisible(e) {
  if (isAlly(e.owner)) return !(e.fl & 16);         // ours and our allies' (cloaked ones too)
  if (e.isRes || e.neutral) return !G.blind || isExplored(Math.floor(e.x / T), Math.floor(e.y / T));   // blind maps: only once scouted
  // invisible (cloaked units, buried mines) unless one of our detectors reveals them
  if ((e.fl & (1 << 16)) && !(e.det & (1 << G.me))) return false;
  // a player with no town hall for a minute is shown to its enemies (the server's expose_check)
  if (G.pl && G.pl[e.owner] && G.pl[e.owner].ex) return true;
  if (e.air) { const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T); return tx >= 0 && ty >= 0 && tx < G.w && ty < G.h && G.visAir[ty * G.w + tx] === 1; }
  if (e.isBld) { if (isVisible(e.x, e.y)) return true; for (let y = e.oy; y < e.oy + e.h; y++) for (let x = e.ox; x < e.ox + e.w; x++) if (G.vis[y * G.w + x]) return true; return false; }   // (asked for every building every frame: no array made for it)
  return !(e.fl & 16) && isVisible(e.x, e.y);
}

function underAttack(e) {
  const now = performance.now();
  MUSIC.excite(0.1, "hurt");
  const [sx, sy] = toScreen(e.x, e.y);
  const onScreen = sx > 0 && sy > 0 && sx < innerWidth && sy < innerHeight - hudPx();
  // [qa7] one fight going on at one place is announced every 25 s, not every 9 (a raid on the base said so four
  // times in half a minute); a hit somewhere else is still announced after 9 s
  const la = G.lastAlertAt, same = la && Math.hypot(la[0] - e.x, la[1] - e.y) < 12 * T;
  if (!onScreen && now - G.lastAttackAlert > (same ? 25000 : 9000)) {
    G.lastAttackAlert = now; G.lastAlertAt = [e.x, e.y];
    SFX.play(e.isBld || isWorker(e) ? "alarm_base" : "alarm_army");
    showMsg((isWorker(e) ? "Your workers are under attack!" : (e.isBld ? "Your base is under attack!" : "Your forces are under attack!")) + " (Space to look)", "bad");
    G.pings.push({ x: e.x, y: e.y, t: now });
  }
  // the newest place you were hit off screen, for Space; a red flash on the minimap where it happened
  if (!onScreen) {
    if (!G.alert || now - G.alert.t > 3000 || Math.hypot(G.alert.x - e.x, G.alert.y - e.y) > 6 * T) G.alert = { x: e.x, y: e.y, t: now };
    if (!G.hitMarks) G.hitMarks = [];
    if (!G.hitMarks.some((h) => now - h.t < 900 && Math.abs(h.x - e.x) < 3 * T && Math.abs(h.y - e.y) < 3 * T)) G.hitMarks.push({ x: e.x, y: e.y, t: now });
  }
}

// =====================================================================================
// Effects
// =====================================================================================
function addP(p) { if (G.particles.length < 900) G.particles.push(p); }
function smoke(x, y, size, dark, vx, vy) {
  addP({ type: "smoke", x, y, vx: (vx || 0) + (Math.random() - 0.5) * 8, vy: (vy || -10) + (Math.random() - 0.5) * 6, life: 0, max: 1.8 + Math.random() * 1.5,
    r: size * (0.6 + Math.random() * 0.5), gr: size * 1.2, col: dark ? [45, 40, 38] : [150, 145, 140] });
}
// a damaged building's smoke (both views): a thin, faint thread, a little darker and fuller the worse the damage
// (k 0..0.6), kept light so a burning base still reads but doesn't drown a fight
function hurtSmoke(x, y, k) {
  const g = 150 - k * 160;
  addP({ type: "smoke", x: x + (Math.random() - 0.5) * 3, y, vx: (Math.random() - 0.5) * 5 + 2, vy: -12 + (Math.random() - 0.5) * 4, life: 0, max: 1.6 + Math.random() * 1.0,
    r: 2 + k * 4, gr: 4 + k * 9, col: [g, g - 4, g - 8], a: 0.24 + k * 0.4 });
}
function steam(x, y) {
  addP({ type: "smoke", x, y, vx: (Math.random() - 0.5) * 10, vy: -14, life: 0, max: 1.2, r: 3, gr: 8, col: [200, 245, 240] });
}
function sparks(x, y, n, col) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * R.TAU, s = 40 + Math.random() * 120;
    addP({ type: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.2 + Math.random() * 0.3, col: col || "255,210,120" });
  }
}
// chunks thrown up by a hit or a blast, falling back under gravity (z is the height above the ground)
function debris(x, y, n, col) {
  if (!isVisible(x, y)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * R.TAU, s = 20 + Math.random() * 50;
    addP({ type: "debris", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, z: 2, vz: 60 + Math.random() * 90, life: 0, max: 1.2,
      r: 1 + Math.random() * 1.6, col: col || (Math.random() < 0.5 ? "#4a3a2a" : "#7a6a55"), spin: Math.random() * 6 });
  }
}
// a scorch mark on the ground that fades over half a minute
function scorch(x, y, r) { if (G.decals.length < 220) G.decals.push({ x, y, r, t: performance.now(), life: 26000, kind: "scorch", seed: Math.random() * 100 }); }
// a little camera shake for big blasts close to the view (stronger the bigger and closer)
function shake(x, y, amount) {
  const cx = G.cam.x + viewW() / 2, cy = G.cam.y + viewH() / 2;
  const d = Math.hypot(x - cx, y - cy) / Math.max(viewW(), viewH());
  if (d > 0.9) return;
  G.shake = Math.min(9, Math.max(G.shake || 0, amount * (1 - d)));
}
function explosion(x, y, r) {
  addP({ type: "flash", x, y, life: 0, max: 0.25, r: r * 1.3 });
  if (isVisible(x, y)) LIGHT.flash(x, y - 6, y, 26 + r * 2.6, "#ffa050", r >= 20 ? 1.4 : 0.6, r >= 20 ? 380 : 160);   // (none under fog)
  addP({ type: "ring", x, y, life: 0, max: 0.35, r: r * 1.6 });
  if (r >= 12) { scorch(x, y, Math.min(60, r * 0.9)); debris(x, y, Math.min(8, 2 + r / 8)); }
  if (r >= 30) shake(x, y, r / 12);
  for (let i = 0; i < Math.min(18, 4 + r / 4); i++) {
    const a = Math.random() * R.TAU, s = Math.random() * r * 2;
    addP({ type: "fire", x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.4 + Math.random() * 0.4, r: 3 + Math.random() * r * 0.3 });
  }
  for (let i = 0; i < Math.min(10, 2 + r / 6); i++) smoke(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r, 4 + r * 0.25, true);
  sparks(x, y, Math.min(14, 3 + r / 5));
}
// volume falls off with distance from the centre of the screen; silent if well off-screen
function spatial(x, y) {
  const cx = G.cam.x + viewW() / 2, cy = G.cam.y + viewH() / 2;
  const d = Math.hypot(x - cx, y - cy) / Math.max(viewW(), viewH());
  return d > 1.4 ? 0 : Math.max(0.12, 1 - d * 0.75);
}
function sfxAt(name, x, y, size) {
  const a = V3B.on && V3B.mod.axes ? V3B.mod.axes() : null;
  if (a) {                                  // view3d: placed across and down the turned screen, from the middle of the view
    const dx = x - (G.cam.x + viewW() / 2), dy = y - (G.cam.y + viewH() / 2);
    return SFX.at(name, 0.5 + (dx * a.right[0] + dy * a.right[1]) / viewW(), 0.5 + (dx * a.down[0] + dy * a.down[1]) / viewH(), size);
  }
  SFX.at(name, (x - G.cam.x) / viewW(), (y - G.cam.y) / viewH(), size);
}
// The Behemoth's Bark Ward while it is up: a shell of glowing bark plates and leaves round the beast, brighter when a
// hit lands on it (its strength drops), thinning as it is worn down, sealing in when raised.
function drawWard(e, t, now) {
  const [left, , , max] = e.ab.ward, f = Math.max(0.15, left / (max || 1));
  if (e.wardLeft != null && left < e.wardLeft) e.wardHitT = now;
  e.wardLeft = left;
  const hit = e.wardHitT ? Math.max(0, 1 - (now - e.wardHitT) / 220) : 0;
  const seal = e.wardT ? Math.min(1, (now - e.wardT) / 250) : 1;
  const rx = e.r * (1.55 - 0.25 * (1 - seal)), ry = rx * 0.78, cx = e.x, cy = e.y - e.r * 0.25;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, rx * 0.55, cx, cy, rx);
  g.addColorStop(0, "rgba(140,220,110,0)");
  g.addColorStop(0.8, `rgba(150,225,120,${0.10 + 0.12 * f + 0.25 * hit})`);
  g.addColorStop(1, `rgba(220,240,170,${0.25 + 0.3 * f + 0.4 * hit})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, R.TAU); ctx.fill();
  // plates: overlapping bark scales round the rim, gaps opening as the ward is worn down
  const n = 14;
  for (let k = 0; k < n; k++) {
    if (k / n > f + 0.2 && (k * 7) % n > n * f) continue;
    const a = k / n * R.TAU + t * 0.25, px = cx + Math.cos(a) * rx * 0.93, py = cy + Math.sin(a) * ry * 0.93;
    ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = `rgba(${150 + 80 * hit},${120 + 80 * hit},${70 + 40 * hit},${0.55 + 0.3 * f})`;
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.2, ry * 0.11, 0, 0, R.TAU); ctx.fill();
    ctx.strokeStyle = `rgba(190,245,140,${0.5 + 0.4 * hit})`; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = `rgba(200,250,160,${0.35 + 0.35 * f + 0.3 * hit})`; ctx.lineWidth = 1.5 + 1.5 * hit;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, R.TAU); ctx.stroke();
  ctx.restore();
}
// The oblique view's ends of a shot: o, the muzzle as drawn (the art's marked point in 3D; for top-down art its
// marked muzzle, else a little out along the aim at about chest height; lifted with an aircraft); t, the point
// it hits (the target's body, raised by its height); hz, that raise (kept by a homing shot as its target moves).
function obShot(shooter, w, x1, y1, x2, y2, tid) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  let o = null;
  const m = shooter && OV.muzzle(shooter, w, myColor(shooter.owner), x1, y1, x2, y2);
  const td = !m && tdMuzzle(shooter, w);                 // top-down art lies flat: its own marked muzzle, lifted with an aircraft
  if (m) o = [m[0], m[1] - m[2] * OB.C];
  else if (td) o = [td[0], td[1] - OV.lift(shooter)];
  else {
    const z = shooter ? (shooter.isBld ? shooter.w * T * 0.5 : Math.max(6, (shooter.r || 8) * 0.7)) + OV.lift(shooter) / OB.C : 8;
    o = [x1 + Math.cos(ang) * 12, y1 + Math.sin(ang) * 12 - z * OB.C];
  }
  let te = tid != null ? G.ents.get(tid) : null;
  if (!te) for (const e of G.ents.values()) if (!e.isRes && Math.abs(e.x - x2) < 3 && Math.abs(e.y - y2) < 3) { te = e; break; }
  const hz = te ? OV.hitZ(te) * OB.C : 0;
  return { o, t: [x2, y2 - hz], hz };
}
// The top-down view's muzzle: the point the unit's art marks at its weapon's tip (R.muzzleOf, in the unit's frame),
// turned and slanted as the unit is drawn (scale, facing, the turret's angle to the hull, R.TILT). Null for a weapon
// the art doesn't mark (melee, a secondary turret, a building): the caller falls back to a point out along the aim.
function tdMuzzle(e, w) {
  const d = e && D.units[e.kind];
  if (!d || w !== d.weapon || !R.muzzleOf) return null;
  const p = R.muzzleOf(e.kind, e.turret != null ? e.turret - e.face : 0);
  if (!p) return null;
  const sc = R.unitScale(e.kind), c = Math.cos(e.face), s = Math.sin(e.face), x = p[0] * sc, y = p[1] * sc;
  return [e.x + c * x - s * y, e.y + (s * x + c * y) * R.TILT];
}
// a weapon's muzzle light: radius (map px), colour, strength, how long it lasts (ms)
const MUZZLE_LIGHT = {
  rifle: [38, "#ffc070", 0.85, 90], gatling: [32, "#ffc878", 0.6, 70], mg: [30, "#ffc878", 0.55, 70], autocannon: [44, "#ffb860", 0.9, 100],
  cannon: [80, "#ffb050", 1.3, 170], mortar: [60, "#ffb050", 1.1, 160], rocket: [44, "#ffb060", 0.8, 140], grenade: [30, "#ffb060", 0.6, 100],
  sniper: [40, "#ffd890", 0.8, 100], snipe: [64, "#fff0c8", 1.1, 160], flame: [70, "#ff9040", 1.1, 220],
  thorn: [24, "#b8ff70", 0.45, 110], acid: [28, "#b0ff60", 0.55, 120], spore: [24, "#ffe0a0", 0.45, 110], chain: [36, "#d8a8ff", 0.7, 140],
  glimmer: [40, "#d0a8ff", 0.8, 180], arc: [56, "#d8ccff", 0.9, 150],
};
// a big hit (cannon and mortar shells, a bow gun, dragon fire, lightning, a stomp, a blast): what it hits flashes bright
// for an instant (e.hitT: hitFlash, drawUnitBody). Small arms don't light their target up (the owner's call).
function bigHit(x, y, r, tid) {
  const now = performance.now();
  if (tid != null) { const t = G.ents.get(tid); if (t && !t.isRes) t.hitT = now; }
  for (const e of G.ents.values()) {
    if (e.isRes || e.isBld && !e.w) continue;
    const rr = r + (e.isBld ? e.w * T * 0.5 : e.r || 8);
    if (Math.abs(e.x - x) < rr && Math.abs(e.y - y) < rr && Math.hypot(e.x - x, e.y - y) < rr && entVisible(e)) e.hitT = now;
  }
}
// Thornwalls (snapshot.fd: [id, x, y, r, ms left, ms in all, owner], sent when the list changes): kept with the page's
// own clock (born, end) so they grow and wither smoothly between messages
function thornFields(fd, now) {
  const old = new Map(G.fields.map((f) => [f.id, f]));
  G.fields = fd.map(([id, x, y, r, left, dur, owner]) => ({ id, x, y, r, dur, owner, end: now + left, born: old.has(id) ? old.get(id).born : now - (dur - left) }));
}
function handleEvent(ev) {
  // (a building dies once: a second 'die' for the same building, seen in play now and then, replayed its whole
  // collapse in the 3D view over an intact model of it a few seconds after the first)
  if (ev[0] === "die" && D.buildings[ev[2]]) { if (G.razed.has(ev[1])) return; G.razed.add(ev[1]); }
  if (V3B.on) V3B.mod.event(ev);            // view3d: the 3D view's effects
  if (ev[0] === "coop") return coopEvent(ev);
  const now = performance.now();
  if (ev[0] === "wind") {
    // [windup] an attack's wind-up begins: ["wind", attacker, target (-1: the ground), ticks until the release]. The
    // 3D view plays the attack clip so that its blow lands on the release (view3d/actors.js windClip): windK is the
    // drawing clock's tick (G.kR) at which the release's snapshot will be applied, windRel its time (ms), kept on that
    // clock each frame (frame loop). A snapshot carries every tick since the last one (two alone), so the wind-up may
    // have begun a tick before this one, and its release's snapshot be one later or earlier: the release is expected at
    // the mean of where it can fall (alone, a wind-up of an odd number of ticks lands a tick either side of it: the
    // blow drawn up to 33 ms off; the earliest place instead was two ticks off half the time). No shot by then and a
    // little after: it was called off (a move order), and the view lets the clip go.
    const e = G.ents.get(ev[1]);
    if (e) {
      const n = ev[3], s = G.kStep || 1, hz = G.hz || 30;
      let lag = 0; for (let i = 0; i < s; i++) lag += Math.ceil((n - i) / s) * s;
      e.windT = now; e.windK = G.tick + lag / s; e.windRel = now + (e.windK - (G.kR ?? G.tick)) * 1000 / hz;
      e.windMs = n * 1000 / hz; e.windTg = ev[2];
    }
    return;
  }
  if (ev[0] === "shot") {
    // (the Colossus's broadside guns, a module of its, sound and look like any cannon on the 2D views)
    const [, aid, w0, x1, y1, x2, y2] = ev, w = w0 === "broadside" ? "cannon" : w0;
    if (w === "mortar") {
      const dist0 = Math.hypot(x2 - x1, y2 - y1);
      G.targets.push({ x: x2, y: y2, t0: now, dur: Math.max(150, dist0 / (6 * T) * 1000) });
    }
    if (!isVisible(x1, y1) && !isVisible(x2, y2)) return;
    const shooter = G.ents.get(aid);
    const sdat = shooter && D.units[shooter.kind];
    if (sdat && sdat.aa && sdat.aa.turret && w === sdat.aa.weapon && w !== sdat.weapon) { shooter.aaT = now; shooter.aaA = Math.atan2(y2 - y1, x2 - x1); }   // a free anti-air turret (Dreadnought flak) swings onto its mark
    else if (shooter) shooter.fireT = now;                     // drives recoil / muzzle-flash animations
    // riders on a Behemoth's back shoot from the beast's position while hidden: animate the howdah archers
    if (!shooter || (shooter.fl & 16)) for (const b of G.ents.values()) if (b.kind === "behemoth" && Math.abs(b.x - x1) < T * 0.8 && Math.abs(b.y - y1) < T * 0.8) { b.riderT = now; break; }
    // a unit's or a defence's own attack sound for its main weapon when it has one (atk_<kind> in audio.js), else
    // the weapon's (towers are buildings: their data is in D.buildings, so without this they only ever had the
    // weapon's generic shot)
    const wdat = sdat || (shooter && D.buildings[shooter.kind]);
    const own = shooter && wdat && w === wdat.weapon && SFX.has && SFX.has("atk_" + shooter.kind) ? "atk_" + shooter.kind : null;
    sfxAt(own || (shooter && shooter.kind === "engineer" ? "wrench" : shooter && shooter.kind === "veilblade" ? "blade" : w), x1, y1);
    if (w === "lightning") return;
    if (w === "dragonfire" || w === "breath") { bossBreath(aid, w, x1, y1, x2, y2); return; }
    const ang = Math.atan2(y2 - y1, x2 - x1);
    // where the shot leaves and lands as drawn: at(d) is the muzzle (top-down: the art's marked muzzle, effects a
    // little beyond it, or d px out along the aim for unmarked art; the oblique
    // view: the art's marked muzzle in 3D, or a fallback height), hit is the target point (the oblique view: raised
    // to the middle of the target's body, so tracers meet what they hit)
    const ob = OV.on ? obShot(shooter, w, x1, y1, x2, y2, ev[7]) : null;
    const td = ob ? null : tdMuzzle(shooter, w);
    const at = (d) => ob ? ob.o : td ? [td[0] + Math.cos(ang) * (d - 12) * 0.25, td[1] + Math.sin(ang) * (d - 12) * 0.25] : [x1 + Math.cos(ang) * d, y1 + Math.sin(ang) * d];
    const hx = ob ? ob.t[0] : x2, hy = ob ? ob.t[1] : y2;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    // the muzzle's flash lights its surroundings for an instant (dusk and night, oblique view: lighting.js); not from
    // a shooter hidden in the fog
    const ml = MUZZLE_LIGHT[w];
    if (ml && isVisible(x1, y1)) { const [mx, my] = at(14); LIGHT.flash(mx, my, y1 + 4, ml[0], ml[1], ml[2], ml[3]); }
    // (the shells and casts this view draws flying, at the simulation's own speeds, data projSpeed)
    const spd = w === "grenade" || w === "mortar" || w === "rocket" || w === "cannon" || w === "glimmer" ? D.projSpeed[w] : 0;
    if (spd) {
      const dur = Math.max(0.15, dist / (spd * T));
      const [ox, oy] = ob ? ob.o : td || [x1, y1], arc = w === "mortar" || w === "grenade" || w === "glimmer";   // (lobbed shots land on the ground)
      G.shots.push({ w, x1: ox, y1: oy, x2: arc ? x2 : hx, y2: arc ? y2 : hy, t0: now, dur: dur * 1000, ang, tid: ev[7], hz: ob && !arc ? ob.hz : 0 });      // tid: a homing orb follows it
      if (w === "mortar" || w === "cannon") { const [mx, my] = at(16); for (let i = 0; i < 4; i++) smoke(mx, my, 5, false); }
    } else if (w === "arc") {
      // a quick forked bolt across the ground (the Stormbough): drawn with a new jag twice in its 150 ms, sparks,
      // a flick of light and a small scorch where it lands, and a light at the target too at dusk and night
      const [ox, oy] = at(10);
      G.shots.push({ w, x1: ox, y1: oy, x2: hx, y2: hy, t0: now, dur: 150, seed: Math.random() * 1000 });
      sparks(hx, hy, 9, "225,215,255");
      addP({ type: "impact", x: hx, y: hy, life: 0, max: 0.12, r: 6 });
      if (isVisible(x2, y2)) LIGHT.flash(hx, hy - 4, y2, 56, "#c8b8ff", 1, 160);
      scorch(x2, y2, 8);
    } else if (w === "flame") {
      for (let i = 0; i < 7; i++) {
        const f = 0.2 + Math.random() * 0.9, sp = 60 + Math.random() * 60;
        addP({ type: "fire", x: at(14)[0], y: at(14)[1], vx: Math.cos(ang + (Math.random() - 0.5) * 0.4) * sp * 1.6, vy: Math.sin(ang + (Math.random() - 0.5) * 0.4) * sp * 1.6, life: 0, max: 0.35 + f * 0.25, r: 3 + f * 4 });
      }
      if (Math.random() < 0.4) smoke(x2, y2, 4, true);
    } else if (["melee", "wrench", "bite", "gore", "sting", "talon", "stomp"].includes(w)) {
      if (w === "stomp") { explosion(x2, y2, 14); bigHit(x2, y2, T, ev[7]); }
      sparks(hx + (Math.random() - 0.5) * 6, hy + (Math.random() - 0.5) * 6, 3);
    } else {
      const dur = w === "snipe" ? 450 : w === "sniper" ? 220 : w === "autocannon" ? 110 : ["thorn", "acid", "chain", "spore"].includes(w) ? 160 : 70;
      const [ox, oy] = at(12);
      G.shots.push({ w, x1: ox, y1: oy, x2: hx + (Math.random() - 0.5) * (w.startsWith("snipe") ? 0 : 8), y2: hy + (Math.random() - 0.5) * (w.startsWith("snipe") ? 0 : 8), t0: now, dur, ang });
      if (w === "snipe" || w === "sniper") { const [mx, my] = at(22); for (let i = 0; i < 4; i++) smoke(mx, my, 4, false, Math.cos(ang) * 20, Math.sin(ang) * 20); sparks(hx, hy, w === "snipe" ? 10 : 4, "255,255,255"); }
      if (w === "autocannon") sparks(hx, hy, 2);
      // every bullet: a muzzle flare where it leaves and a hot flick where it lands (thorns and spit: a green splash)
      const fey = ["thorn", "acid", "chain", "spore"].includes(w);
      if (!fey && w !== "rifle") addP({ type: "flash", x: at(14)[0], y: at(14)[1], life: 0, max: 0.06, r: w === "autocannon" ? 6 : 4 });
      addP({ type: "impact", x: hx + (Math.random() - 0.5) * 6, y: hy + (Math.random() - 0.5) * 6, life: -dur / 1000 * 0.8, max: 0.12, r: w === "autocannon" || w === "sniper" ? 4 : 2.5 });
      if (fey) { const c = w === "acid" ? "170,255,80" : w === "chain" ? "230,170,255" : "170,230,110"; sparks(hx, hy, 2, c); }
      if (w === "rifle") {
        // black-powder puff: a proper rifle volley
        const [mx, my] = at(16);
        for (let i = 0; i < 3; i++) smoke(mx, my, 3.5, false, Math.cos(ang) * 18, Math.sin(ang) * 18 - 6);
        addP({ type: "flash", x: mx, y: my, life: 0, max: 0.08, r: 6 });
      }
    }
  } else if (ev[0] === "boom") {
    const [, x, y, r] = ev;
    if (isVisible(x, y)) { explosion(x, y, r); sfxAt("boom", x, y, r); if (r >= 20) bigHit(x, y, r); }
  } else if (ev[0] === "blight") {
    const [, x, y, r, dur] = ev;
    G.decals.push({ x, y, r, t: now, life: dur, kind: "blight" });
    if (isVisible(x, y)) sfxAt("blight", x, y);
  } else if (ev[0] === "bloomheal") {
    const [, x, y, r, dur] = ev;
    G.decals.push({ x, y, r, t: now, life: dur, kind: "bloomheal" });
    if (isVisible(x, y)) sfxAt("bloomheal", x, y);
  } else if (ev[0] === "cast") {
    const e = G.ents.get(ev[1]);
    if (e) { e.fireT = now; e.castT = now; e.castAb = ev[2] || null; }   // casting flourish on the caster (castT, castAb: the oblique art's pose for that cast)
  } else if (ev[0] === "mark") {
    const [, id, dur, by] = ev;
    const e = G.ents.get(id);
    if (e) { e.markUntil = now + dur; e.markBy = by; if (entVisible(e)) sfxAt("mark", e.x, e.y); }
  } else if (ev[0] === "warn") {
    const [, x, y, r, dur] = ev;
    G.targets.push({ x, y, t0: now, dur, r, col: ev[5] || "lightning" });     // (ev[5] "fire": the Colossus's rocket salvo)
  } else if (ev[0] === "storm") {
    // Call Lightning: the storm cloud over the spot, from the warning to its last pulse (R.stormCloud, R.stormGround)
    const [, x, y, r, warn, dur] = ev;
    G.storms.push({ x, y, r, t0: now, warn, dur, boltT: 0 });
  } else if (ev[0] === "bolt") {
    // one of a storm's pulses: a bolt out of its cloud somewhere inside it (k: which pulse; the first lands hardest)
    const [, x, y, k] = ev;
    let s = null;
    for (const q of G.storms) if (Math.hypot(q.x - x, q.y - y) <= q.r + 4 && (!s || Math.hypot(q.x - x, q.y - y) < Math.hypot(s.x - x, s.y - y))) s = q;
    if (s) s.boltT = now;
    if (isVisible(x, y)) {
      G.bolts.push({ x, y, t0: now, seed: Math.random() * 1000, sx: s ? s.x : x, sy: s ? s.y : y });
      sfxAt("bolt", x, y); addP({ type: "flash", x, y, life: 0, max: k ? 0.2 : 0.3, r: k ? 16 : 34 });
      bigHit(s ? s.x : x, s ? s.y : y, s ? s.r : 30);
      LIGHT.flash(x, y - 60, y, k ? 150 : 190, "#c8d8ff", k ? 1.1 : 1.6, 320);
    }
  } else if (ev[0] === "heal") {
    const [, a, b] = ev;
    const ea = G.ents.get(a), eb = G.ents.get(b);
    if (ea && eb && entVisible(ea)) { G.beams.push({ a, b, t0: now, col: "120,255,150" }); sfxAt("heal", eb.x, eb.y); }
  } else if (ev[0] === "chain") {
    const [, x1, y1, x2, y2] = ev;
    if (isVisible(x1, y1) || isVisible(x2, y2)) { G.shots.push({ w: "chainArc", x1, y1, x2, y2, t0: now, dur: 220 }); sfxAt("chain", x2, y2); }
  } else if (ev[0] === "fieldup" || ev[0] === "fieldbreak" || ev[0] === "fieldgone") {
    // a Thornwall springs up, is trampled by something massive, or withers away (the field itself: G.fields)
    const [kind, x, y, r] = ev;
    if (!isVisible(x, y)) return;
    const n = kind === "fieldbreak" ? 26 : kind === "fieldup" ? 14 : 8;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * R.TAU, rr = r * (0.85 + Math.random() * 0.25), sp = kind === "fieldbreak" ? 40 + Math.random() * 60 : 10 + Math.random() * 25;
      addP({ type: "spark", x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12, life: 0, max: kind === "fieldbreak" ? 0.8 : 0.6,
             col: kind === "fieldup" ? (i % 2 ? "190,255,170" : "120,190,80") : (i % 2 ? "120,96,50" : "90,110,50") });
    }
    if (kind === "fieldbreak") { for (let i = 0; i < 5; i++) { const a = Math.random() * R.TAU; smoke(x + Math.cos(a) * r, y + Math.sin(a) * r, 4, false, 0, -8); } sfxAt("die_thornwall", x, y); }
    else if (kind === "fieldup") sfxAt("b_thornwall", x, y);
  } else if (ev[0] === "entangle") {
    const [, x, y, r] = ev;
    if (isVisible(x, y)) { G.decals.push({ x, y, r, t: now, life: 4000, kind: "vines" }); sfxAt("entangle", x, y); }
  } else if (ev[0] === "blink") {
    const [, x1, y1, x2, y2] = ev;
    for (const [x, y] of [[x1, y1], [x2, y2]]) if (isVisible(x, y)) { for (let i = 0; i < 10; i++) { const a = Math.random() * R.TAU; addP({ type: "spark", x, y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0, max: 0.4, col: "200,160,255" }); } sfxAt("blink", x, y); }
  } else if (ev[0] === "morph") {
    const [, x, y] = ev;
    // the oblique view: the Sprig that just gave itself (to a building or to the Bloom) sinks into the ground there
    if (OV.on && G.gone) {
      let best = null, bd = 3.5 * T;
      for (const g of G.gone.values()) if (g.kind === "sprig" && Math.hypot(g.x - x, g.y - y) < bd) { best = g; bd = Math.hypot(g.x - x, g.y - y); }
      if (best && OV.hasUnit("sprig")) G.dying.push(Object.assign({}, best, { deathT: now, morph: true, fl: 0 }));
    }
    if (isVisible(x, y)) {
      for (let i = 0; i < 14; i++) { const a = Math.random() * R.TAU, sp = 30 + Math.random() * 60; addP({ type: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.6, col: Math.random() < 0.5 ? "140,230,120" : "200,150,255" }); }
      sfxAt("morph", x, y);
    }
  } else if (ev[0] === "drop") {
    const [, x, y] = ev;
    if (isVisible(x, y)) { for (let i = 0; i < 4; i++) smoke(x, y, 4, false); sfxAt("mitedrop", x, y); }
  } else if (ev[0] === "flare") {
    // Signal Flare: a star climbs from the hall, bursts over the spot and drifts down, lighting a circle (the sim
    // lights the same circle for its owner: sight and cloak detection for flare.duration seconds)
    const [, hid, x, y, r, dur, owner] = ev, h = G.ents.get(hid), now = performance.now();
    if (owner !== G.me && !isVisible(x, y)) return;
    G.decals.push({ kind: "flare", x, y, r: r * T, t: now, life: dur * 1000, hx: h ? h.x : x, hy: h ? h.y - 30 : y, rise: 600 });
    sfxAt("rocket", x, y);
  } else if (["roar", "touch", "flight", "sacrifice", "emerge", "inferno", "overdrive"].includes(ev[0])) {
    bossEvent(ev);                                             // boss units (Dragon, Landship)
  } else if (ev[0] === "ward" || ev[0] === "wardbreak") {
    // Bark Ward raised (a ring of leaves and bark closing in) or splintered (shards and chips flying out)
    const e = G.ents.get(ev[1]);
    if (!e || !isVisible(e.x, e.y)) return;
    const up = ev[0] === "ward", r = e.r * 1.5;
    if (up) e.wardT = now; else e.wardBreakT = now;
    sfxAt(ev[0], e.x, e.y);
    for (let i = 0; i < (up ? 16 : 22); i++) {
      const a = i / (up ? 16 : 22) * R.TAU + Math.random() * 0.3, sp = up ? -40 : 90 + Math.random() * 70;
      addP({ type: "spark", x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r * 0.7, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - (up ? 0 : 20), life: 0, max: up ? 0.45 : 0.7,
        col: up ? (i % 2 ? "150,230,110" : "230,200,120") : (i % 3 ? "170,120,60" : "200,240,150") });
    }
  } else if (ev[0] === "die") {
    const [, id, kind, x, y, owner] = ev;
    if (D.units[kind] && D.units[kind].boss) bossDied(kind, owner);
    // a building seen to die is never remembered again: its entity may stay in the list a few snapshots after the
    // event, and fogGhosts would put its intact memory back, which the 3D view then drew over its collapse
    if (D.buildings[kind]) { G.razed.add(id); G.ghosts.delete(id); }
    if (!isVisible(x, y) && owner !== G.me) return;
    // the oblique view: a unit with oblique art plays its death pose where it fell (drawn in the depth-sorted pass)
    const was = G.gone && G.gone.get(id);
    if (OV.on && was && !was.isBld && !was.isRes && OV.hasUnit(kind)) G.dying.push(Object.assign({}, was, { deathT: now, fl: 0, x, y }));
    const info = entInfo(kind);
    sfxAt(SFX.death(kind), x, y, info && (info.size || info.radius));
    if (D.buildings[kind]) {
      const s = info.size * T;
      shake(x, y, 3 + info.size * 1.3);
      scorch(x, y, s * 0.75);
      for (let i = 0; i < 3; i++) debris(x + (Math.random() - 0.5) * s * 0.5, y + (Math.random() - 0.5) * s * 0.4, 4, i % 2 ? "#6a5a48" : "#3a3028");
      for (let i = 0; i < 6; i++) setTimeout(() => G && explosion(x + (Math.random() - 0.5) * s * 0.7, y + (Math.random() - 0.5) * s * 0.7, 26), i * 120);
      G.decals.push({ x, y, r: s * 0.55, t: now, kind: "rubble", s });
      G.ghosts.delete(id);
    } else if (kind === "landship" || kind === "dragon") {
      // a boss leaves a proper wreck that smoulders and fades over about 80 s (the decal "wreck", drawn in the decals
      // pass of the frame); the oblique view keeps showing the last frame of the death pose it has just played
      if (kind === "landship") explosion(x, y, 18 + info.radius * 20); else for (let i = 0; i < 3; i++) smoke(x, y, 3, false);
      const ent = OV.on && OV.hasUnit(kind) ? Object.assign({}, was || { id, kind, owner }, { x, y, deathT: 1, fl: kind === "dragon" ? 1 << 23 : 0, air: false, alt: 0, lightK: 0.35 }) : null;
      G.decals.push({ x, y, r: 70, t: now, kind: "wreck", wk: kind, life: WRECK_LIFE, face: was ? was.face || 0 : 0, col: myColor(owner), seed: Math.random() * 100, ent });
    } else if (info && info.tags.includes("mech")) {
      explosion(x, y, 18 + info.radius * 20);
      G.decals.push({ x, y, r: info.radius * T * 1.2, t: now, kind: "scrap" });
    } else {
      for (let i = 0; i < 3; i++) smoke(x, y, 3, false);
      G.decals.push({ x, y, r: 7, t: now, kind: "fallen", col: myColor(owner), face: Math.random() * 6 });
    }
  }
}

// =====================================================================================
// Camera & input
// =====================================================================================
function viewW() { return innerWidth / G.cam.z; }
function viewH() { return innerHeight / G.cam.z; }
function clampCam() {
  if (V3B.on && V3B.mod.clampCam && V3B.mod.clampCam()) return;   // view3d: from the turned 3D view's footprint
  const c = G.cam;
  const M = 260;   // dead zone so the map edge can be brought toward the middle of the screen
  c.x = Math.max(-M, Math.min(G.w * T - viewW() + M, c.x));
  c.y = Math.max(-M, Math.min(G.h * T - viewH() + hudPx() / c.z + M, c.y));
}
function centerOnRaw(x, y) { G.cam.x = x - viewW() / 2; G.cam.y = y - (innerHeight - hudPx()) / 2 / G.cam.z; }
function centerOn(x, y) { centerOnRaw(x, y); clampCam(); }
function toWorld(mx, my) { if (V3B.on) return V3B.mod.toWorld(mx, my); return [G.cam.x + mx / G.cam.z, G.cam.y + my / G.cam.z]; }    // view3d: the ground under the pixel
// map px -> screen px (on the ground)
function toScreen(x, y) { if (V3B.on) return V3B.mod.toScreen(x, y); return [(x - G.cam.x) * G.cam.z, (y - G.cam.y) * G.cam.z]; }  // view3d

function entAt(wx, wy) {
  let best = null, bd = 1e9;
  // the oblique view: whatever was drawn under the cursor, front-most first (aircraft where they fly, a unit by its
  // body, a building by its walls and roof); a pump sits on its vent, so the pump wins. Nothing drawn there: the
  // ground rules below (a resource's or building's footprint).
  if (V3B.on) {                                     // view3d: what is drawn under the screen point that gave (wx, wy)
    const e = V3B.mod.pickEnt(wx, wy, (o) => o.isRes || entVisible(o));
    if (e !== undefined) return e;
  }
  if (OV.on) {
    const e = OV.pick(wx, wy, (o) => G.ents.get(o.id) === o && (o.isRes || entVisible(o)));
    if (e && e.kind === "vent") { const p = [...G.ents.values()].find((o) => o.kind === "pump" && o.ox === e.ox && o.oy === e.oy && entVisible(o)); if (p) return p; }
    if (e) return e;
  }
  for (const e of G.ents.values()) {
    if (!e.air || !entVisible(e)) continue;
    const d = Math.hypot(e.x - wx, e.y - wy);
    if (d < e.r + 4 && d < bd) { best = e; bd = d; }
  }
  if (best) return best;
  for (const e of G.ents.values()) {
    if (e.isBld || e.isRes || e.air) continue;
    if (!entVisible(e)) continue;
    const d = Math.hypot(e.x - wx, e.y - wy);
    if (d < e.r + 4 && d < bd) { best = e; bd = d; }
  }
  if (best) return best;
  for (const e of G.ents.values()) {
    if (!(e.isBld || e.isRes)) continue;
    if (e.isBld && !entVisible(e)) continue;
    if (wx >= e.ox * T && wx < (e.ox + e.w) * T && wy >= e.oy * T && wy < (e.oy + e.h) * T) {
      // a pump sits on its vent: prefer the pump
      if (e.kind === "vent") { best = best || e; continue; }
      return e;
    }
  }
  return best;
}

// a right-click meant for boarding: one's own transport near the cursor, picked generously (its body as drawn, its
// ground spot and shadow below it, and a margin round both), ahead of whatever ground unit stands under it, when the
// selection holds someone who could board. Only the exact model used to count, and a click just under a hovering Dusk
// Owl hit an Oracle or the ground and became a move (play-test, Dec 2026).
function transportAt(sx, sy, wx, wy) {
  const sel = mySelected();
  if (!sel.some((e) => !e.isBld && !e.air)) return null;
  let best = null, bd = 1e9;
  for (const e of G.ents.values()) {
    const d = e.owner === G.me && !e.isBld && e.air && D.units[e.kind] && D.units[e.kind].capacity;
    if (!d || !entVisible(e) || !sel.some((u) => !u.isBld && !u.air && u.id !== e.id)) continue;
    let dist, reach;
    if (V3B.on && V3B.mod.screenAt) {
      // on screen: from the ground spot up through the body (and a little over it), with a margin of the body's size
      const g = toScreen(e.x, e.y), b = V3B.mod.screenAt(e);
      if (!b) continue;
      const rx = toScreen(e.x + e.r, e.y), rpx = Math.hypot(rx[0] - g[0], rx[1] - g[1]);
      const tx = b[0] + (b[0] - g[0]) * 0.6, ty = b[1] + (b[1] - g[1]) * 0.6;
      const vx = tx - g[0], vy = ty - g[1], L2 = vx * vx + vy * vy || 1;
      const k = Math.max(0, Math.min(1, ((sx - g[0]) * vx + (sy - g[1]) * vy) / L2));
      dist = Math.hypot(sx - (g[0] + vx * k), sy - (g[1] + vy * k)); reach = rpx + 18;
    } else { dist = Math.hypot(e.x - wx, e.y - wy); reach = e.r + 18; }
    if (dist < reach && dist < bd) { bd = dist; best = e; }
  }
  return best;
}

let mmDrag = false;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => { if (G && !(e.target && e.target.tagName === "INPUT")) e.preventDefault(); }, true);
// track the pointer over the whole window (also over the HUD) so edge scrolling works on every edge
function onMouseMove(ev) {
  if (MANUAL.isOpen()) return;                       // reading the Field Manual: no edge scrolling under it
  if (!G) return;
  if (ev.isTrusted) PTR.moved(ev);                   // (the readout's count: ?cursorinfo)
  G.mouse.x = ev.clientX; G.mouse.y = ev.clientY; G.mouse.in = true; G.mouse.out = null;
  G.mouse.canvas = ev.target === canvas;
  if (G.drag) { G.drag.x1 = ev.clientX; G.drag.y1 = ev.clientY; }
  if (G.turn) turnMove(ev.clientX - G.turn.lx, ev.clientY - G.turn.ly, ev.clientX, ev.clientY);
  if (G.pan) {
    if (G.pan.g && V3B.on) V3B.mod.dragTo(G.pan.g, ev.clientX, ev.clientY);   // view3d: the grabbed ground stays under the cursor
    else {
      G.cam.x = G.pan.cx - (ev.clientX - G.pan.x) / G.cam.z;
      G.cam.y = G.pan.cy - (ev.clientY - G.pan.y) / G.cam.z;
    }
    clampCam();
  }
  if (mmDrag) { const [wx, wy] = mmWorld(ev); centerOn(wx, wy); }
}
addEventListener("mousemove", onMouseMove);
// view3d: an Alt+drag under way: past a few pixels it turns the view (right: the camera swings round so the near ground
// follows the hand; down: steeper), with the cursor hidden. With the cursor locked the pointer's own movement drives it
// and the drawn cursor stays where the drag began (LOCK below)
function turnMove(dx, dy, x, y) {
  const t = G.turn;
  if (x != null) { t.lx = x; t.ly = y; }
  if (!t.moved && (x == null || Math.hypot(x - t.x, y - t.y) > 4)) { t.moved = true; turnCursor(true); }
  if (t.moved) V3B.mod.turn(dx, dy);
}
// view3d: the compass on the minimap's corner, shown in the 3D view only: its needle turned as north lies on the screen
// (the camera's yaw: at -20 degrees north is 20 degrees right of straight up); a click sets the view back
function compass() {
  const el = $("compass"), v = V3B.on && V3B.mod.view ? V3B.mod.view() : null;
  if (el.classList.contains("hidden") === !!v) el.classList.toggle("hidden", !v);
  if (!v) return;
  const r = Math.round(-v.yaw * 10) / 10;
  if (el.rot !== r) { el.rot = r; $("compassNeedle").setAttribute("transform", `rotate(${r})`); }
}
$("compass").onclick = (ev) => { ev.preventDefault(); if (V3B.on && V3B.mod.resetTurn) V3B.mod.resetTurn(); };
function turnCursor(on) { canvas.style.cursor = on ? "none" : ""; const v = $("vcursor"); if (v) v.style.visibility = on ? "hidden" : ""; }
// If the cursor can't be locked (e.g. embedded browsers), leaving the window through an edge keeps
// scrolling that way until the pointer comes back, like a trapped cursor pushing on the edge; in full screen, out
// through a side only for OUT_MS (frameWork)
const OUT_MS = 600;
document.documentElement.addEventListener("mouseleave", (ev) => {
  if (!G || LOCK.locked) return;
  G.mouse.in = false;
  const m = G.mouse, M = 70;
  // which way it went: by where the event says it left (a fast pointer leaves from well inside: at 60 moves a second
  // the last one seen can be a hundred pixels from the edge, and the view then did not scroll at all), else by the
  // last place it was seen
  const side = (v, max) => (v <= M ? -1 : v >= max - M ? 1 : 0);
  const ex = ev.clientX, ey = ev.clientY, has = Number.isFinite(ex) && Number.isFinite(ey) && (ex <= 0 || ey <= 0 || ex >= innerWidth - 1 || ey >= innerHeight - 1);
  const dx = side(has ? ex : m.x, innerWidth), dy = side(has ? ey : m.y, innerHeight);
  m.out = dx || dy ? { dx, dy, t: performance.now() } : null;
});
addEventListener("blur", () => { if (G) { G.mouse.in = false; G.mouse.out = null; } });
canvas.addEventListener("mouseleave", () => { if (G) G.mouse.canvas = false; });
function onCanvasDown(ev) {
  if (!G) return;
  if (ev.isTrusted) LOCK.request(ev.clientX, ev.clientY);
  hideTip();
  // view3d: Alt and a drag (the left button, or the right or middle where the desktop takes Alt+left) turns the 3D view.
  // Nothing happens until the pointer moves; let go without moving and the click does what it does without Alt
  if (V3B.on && V3B.mod.turn && ev.altKey && !G.turnReplay) { G.turn = { x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, b: ev.button, ev, moved: false }; ev.preventDefault(); return; }
  const [wx, wy] = toWorld(ev.clientX, ev.clientY);
  if (ev.button === 1) { G.pan = { x: ev.clientX, y: ev.clientY, cx: G.cam.x, cy: G.cam.y, g: V3B.on && V3B.mod.grab ? V3B.mod.grab(ev.clientX, ev.clientY) : null }; ev.preventDefault(); return; }   // view3d: (g)
  if (ev.button === 2) {
    if (G.mode) { G.mode = null; return; }
    // (an enemy right under the cursor is still attacked, even beside one's own transport)
    const t0 = entAt(wx, wy), tr = t0 && !t0.isRes && t0.owner >= 0 && !isAlly(t0.owner) ? null : transportAt(ev.clientX, ev.clientY, wx, wy);
    smartCommand(wx, wy, tr || t0, ev.shiftKey);
    return;
  }
  if (ev.button !== 0) return;
  if (G.mode && G.mode.type === "build") { placeBuilding(wx, wy, ev.shiftKey); return; }
  if (G.mode && G.mode.type === "target") { targetCommand(G.mode.cmd, wx, wy, entAt(wx, wy), ev.shiftKey); if (!ev.shiftKey) G.mode = null; else if (G.mode) G.mode.shifted = true; return; }
  G.drag = { x0: ev.clientX, y0: ev.clientY, x1: ev.clientX, y1: ev.clientY };
}
canvas.addEventListener("mousedown", onCanvasDown);
function onMouseUp(ev) {
  if (!G) return;
  mmDrag = false;
  if (G.turn) {                                       // view3d: the end of an Alt+drag (or a plain Alt+click, done now)
    const t = G.turn;
    if (ev.button !== t.b) return;
    G.turn = null; turnCursor(false);
    if (t.moved) return;
    G.turnReplay = true; try { onCanvasDown(t.ev); } finally { G.turnReplay = false; }
  }
  if (ev.button === 1) G.pan = null;
  if (ev.button !== 0 || !G.drag) return;
  const d = G.drag; G.drag = null;
  if (Math.abs(d.x1 - d.x0) < 5 && Math.abs(d.y1 - d.y0) < 5) clickSelect(ev);
  else boxSelect(d, ev.shiftKey);
}
addEventListener("mouseup", onMouseUp);
const GIVE_UP = 260;     // [qa8] ms over which a wheel zoom gives up holding the cursor's ground that the edge limit forbids
function onWheel(ev) {
  if (!G) return;
  ev.preventDefault();
  // the frame loop eases the zoom toward this, keeping the point under the cursor in place
  G.zoomT = Math.max(0.55, Math.min(1.7, (G.zoomT ?? G.zoom) * (ev.deltaY > 0 ? 0.88 : 1.13)));
  G.zoomAt = [ev.clientX, ev.clientY];
}
canvas.addEventListener("wheel", onWheel, { passive: false });

function clickSelect(ev) {
  const [wx, wy] = toWorld(ev.clientX, ev.clientY);
  const e = entAt(wx, wy);
  const now = performance.now();
  if (!e) { if (!ev.shiftKey) setSel([]); return; }
  const dbl = now - G.lastClick.t < 350 && G.lastClick.id === e.id;
  G.lastClick = { t: now, id: e.id };
  if ((dbl || ev.ctrlKey) && e.owner === G.me) {
    const list = [...G.ents.values()].filter((o) => o.owner === G.me && famKind(o) === famKind(e) && onScreen(o) && !(o.fl & 16));
    setSel(ev.shiftKey ? [...G.sel, ...list.map((o) => o.id)] : list.map((o) => o.id));
  } else if (ev.shiftKey && e.owner === G.me) {
    if (G.sel.has(e.id)) G.sel.delete(e.id); else G.sel.add(e.id);
    G.menu = "main";
  } else {
    setSel([e.id]);
  }
}
function onScreen(e) {
  if (V3B.on) return V3B.mod.onScreen(e);           // view3d
  const sx = (e.x - G.cam.x) * G.cam.z, sy = (e.y - G.cam.y) * G.cam.z;
  return sx > -10 && sy > -10 && sx < innerWidth + 10 && sy < innerHeight - hudPx() + 10;
}
function boxSelect(d, add) {
  const [ax, ay] = toWorld(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1));
  const [bx, by] = toWorld(Math.max(d.x0, d.x1), Math.max(d.y0, d.y1));
  // (the oblique view: by where each was drawn, so a tall unit or an aircraft is caught where you see it)
  const inBox = (e, pad) => {
    if (V3B.on) return V3B.mod.inScreenBox(e, d, pad);          // view3d: by where it is drawn on the screen
    const c = OV.on && OV.center(e);
    if (c) return c[0] + pad * 0.5 >= ax && c[0] - pad * 0.5 <= bx && c[1] + pad * 0.5 >= ay && c[1] - pad * 0.5 <= by;
    return e.x + pad >= ax && e.x - pad <= bx && e.y + pad >= ay && e.y - pad <= by;
  };
  let list = [...G.ents.values()].filter((e) => e.owner === G.me && !e.isBld && !(e.fl & 16) && inBox(e, e.r));
  if (!list.length) list = [...G.ents.values()].filter((e) => e.owner === G.me && e.isBld && inBox(e, e.w * T / 2));
  if (!list.length && !add) list = [...G.ents.values()].filter((e) => !e.isRes && entVisible(e) && inBox(e, 8)).slice(0, 1);
  setSel(add ? [...G.sel, ...list.map((e) => e.id)] : list.map((e) => e.id));
}
// A unit hidden inside a transport, a howdah or a building (fl bit 16) that is not a worker in a mine or a pump: it
// cannot be selected, picked or ordered until it comes out. (A gatherer inside is hidden for a moment and comes out
// by itself; one already selected stays so, and an order calls it out: set_order in sim_bundle.js.)
function carried(e) { return !e.isBld && !!(e.fl & 16) && !(Array.isArray(e.extra) && e.extra.some((o) => o[0] === "g")); }
function setSel(ids) {
  G.subIdx = 0;
  G.sel = new Set(ids.filter((id) => { const e = G.ents.get(id); return !e || !carried(e); }).slice(0, 60));
  G.menu = "main";
  G.mode = null;
  selSound();
}
// a short sound for the top (active) unit of the selection only: engines, gear, footsteps, growls, chimes
function selSound() {
  const mine = mySelected(), units = mine.filter((e) => !e.isBld);
  const pool = units.length ? units : mine.filter((e) => !(e.extra && e.extra.p !== undefined));
  const k = pool.length && activeKind(pool);
  if (!k) return;
  const now = performance.now();
  if (now - (G.selSndT || 0) < 120) return;
  G.selSndT = now;
  const info = entInfo(k);
  SFX.select(k, info && info.tags, !!D.buildings[k], G.faction);
}
function selected() { return [...G.sel].map((id) => G.ents.get(id)).filter(Boolean); }
function mySelected() { return selected().filter((e) => e.owner === G.me); }

function marker(x, y, col, silent) { G.markers.push({ x, y, col, t: performance.now() }); if (!silent) orderSound(col); }
function markerEnt(e, col) { G.markers.push({ ent: e.id, col, t: performance.now() }); orderSound(col); }
// the answer to an order from the top unit of the selection: "attack!" for a red marker, "yes" for the rest, a flag for a rally point
function orderSound(col) {
  const mine = mySelected(), units = mine.filter((e) => !e.isBld), k = units.length ? activeKind(units) : null, info = k && entInfo(k);
  SFX.order(k, info && info.tags, col === "#ff5040" ? "atk" : "mov", !units.length);
}
function cmd(m) { if (m.c === "stop" || m.c === "hold") predictStop(m.ids); send(Object.assign({ t: "cmd" }, m)); }

function smartCommand(wx, wy, t, shift) {
  const q = !!shift;
  const sel = mySelected();
  if (!sel.length) return;
  const units = sel.filter((e) => !e.isBld);
  if (!units.length) {
    const blds = sel.filter((e) => e.isBld && (D.buildings[e.kind].trains || D.buildings[e.kind].brood));   // Brood Hollows rally too
    if (blds.length) { cmd({ c: "move", ids: blds.map((e) => e.id), x: wx, y: wy, tid: t ? t.id : null }); marker(wx, wy, "#ecd08a"); FB.rally(blds, wx, wy); }
    return;
  }
  const ids = units.map((e) => e.id);
  const engs = units.filter((e) => isWorker(e)).map((e) => e.id);
  const others = units.filter((e) => !isWorker(e)).map((e) => e.id);
  if (t && !t.isRes && t.owner >= 0 && !isAlly(t.owner)) {
    cmd({ c: "attack", ids, tid: t.id, q }); markerEnt(t, "#ff5040"); return;
  }
  // an ally's unit: follow it (never attack it); an ally's building: just move there
  if (t && isFriend(t.owner) && !t.isBld) { cmd({ c: "move", ids, x: t.x, y: t.y, tid: t.id, q }); markerEnt(t, "#7fd0ff"); return; }
  const hd = t && t.owner === G.me && D.units[t.kind] && D.units[t.kind].howdah;
  if (hd && units.some((e) => hd.units.includes(e.kind))) {
    cmd({ c: "board", ids: units.filter((e) => hd.units.includes(e.kind)).map((e) => e.id), tid: t.id, q }); markerEnt(t, "#7fff7f");
    return;
  }
  if (t && t.owner === G.me && D.units[t.kind] && D.units[t.kind].capacity && units.some((e) => !e.air && e.id !== t.id)) {
    cmd({ c: "board", ids: units.filter((e) => !e.air && e.id !== t.id).map((e) => e.id), tid: t.id, q }); marker(t.x, t.y, "#7fff7f");
    return;
  }
  if (t && engs.length && t.owner === G.me && t.isBld && D.buildings[t.kind].hatch && !(t.extra && t.extra.p !== undefined)) {
    // Sprigs right-clicked onto their Dragon Roost are sacrificed into it
    cmd({ c: "sacrifice", ids: engs, tid: t.id, q }); markerEnt(t, "#b46cff");
    if (others.length) cmd({ c: "move", ids: others, x: wx, y: wy, q });
    return;
  }
  if (t && engs.length && t.kind === "relic") {
    // workers capture a Relic Engine by working on it
    cmd({ c: "capture", ids: engs, tid: t.id, q }); markerEnt(t, "#ecd08a");
    if (others.length) cmd({ c: "move", ids: others, x: wx, y: wy, q });
    return;
  }
  if (t && engs.length && (t.kind === "coal" || t.kind === "vent" || (t.kind === "pump" && t.owner === G.me))) {
    let tid = t.id;
    let pt = t;
    if (t.kind === "vent" && G.faction !== "court") { const p = [...G.ents.values()].find((e) => e.kind === "pump" && e.ox === t.ox && e.oy === t.oy); if (p) { tid = p.id; pt = p; } }
    // one's own pump still being built: the Engineers finish it (a gather would be refused and leave the site idle)
    const site = pt.kind === "pump" && pt.owner === G.me && !!pt.extra && pt.extra.p !== undefined;
    cmd({ c: site ? "repair" : "gather", ids: engs, tid, q }); marker(t.x, t.y, site ? "#ecd08a" : "#5ff3e0");
    if (others.length) cmd({ c: "move", ids: others, x: wx, y: wy, q });
    return;
  }
  // only Engineers build and repair: a Court building grows on its own once its Sprig has turned into it, so Sprigs
  // right-clicked onto one simply walk there
  if (t && engs.length && t.owner === G.me && t !== units[0] && needsRepair(t) && units.some((e) => e.kind === "engineer")) {
    cmd({ c: "repair", ids: engs, tid: t.id, q }); marker(t.x, t.y, "#ecd08a");
    if (others.length) cmd({ c: "move", ids: others, x: wx, y: wy, q });
    return;
  }
  if (t && t.owner === G.me && !t.isBld && !t.isRes) { cmd({ c: "move", ids, x: t.x, y: t.y, tid: t.id, q }); markerEnt(t, "#7fff7f"); return; }
  cmd({ c: "move", ids, x: wx, y: wy, q }); marker(wx, wy, "#7fff7f");
  if (!q) predictMove(ids, wx, wy);
}
function needsRepair(t) {
  if (t.isBld) return (t.extra && t.extra.p !== undefined) || t.hp < t.maxhp;
  return D.units[t.kind].tags.includes("mech") && t.hp < t.maxhp;
}
function targetCommand(c, wx, wy, t, shift) {
  const q = !!shift;
  const sel = mySelected();
  const ids = sel.map((e) => e.id);
  if (c === "snipe") {
    if (t && !t.isRes && !t.isBld && t.owner >= 0) { cmd({ c: "snipe", ids, tid: t.id, q }); markerEnt(t, "#ff5040"); }
    else { SFX.play("error"); showMsg("Snipe needs an enemy unit as its target.", "bad"); }
    return;
  }
  if (c === "ground") { cmd({ c: "ground", ids, x: wx, y: wy, q }); marker(wx, wy, "#ff5040"); return; }
  if (c === "patrol") {
    cmd({ c: "patrol", ids, x: wx, y: wy, q }); marker(wx, wy, "#ffd060");
    // (the snapshot gives a patrol's far end only, like an attack-move's: the 3D view draws the way back to where
    // each unit set out from this note, view3d/overlay.js)
    for (const id of ids) { const e = G.ents.get(id); if (e) G.patrols.set(id, { x: Math.round(wx), y: Math.round(wy), ox: e.x, oy: e.y }); }
    return;
  }
  if (c === "wispmark") {
    if (t && !t.isRes && !t.isBld && t.owner >= 0 && !isAlly(t.owner)) { cmd({ c, ids, x: wx, y: wy, tid: t.id, q }); markerEnt(t, "#9fd0ff"); }
    else { SFX.play("error"); showMsg("Wisp Mark needs an enemy unit you can see.", "bad"); }
    return;
  }
  if (["entangle", "mirror", "lightning", "roots", "blight", "bloomheal", "thornwall", "inferno", "flare"].includes(c)) {
    cmd({ c, ids, x: wx, y: wy, q }); marker(wx, wy, { entangle: "#8fe07a", mirror: "#b46cff", lightning: "#9fc4ff", roots: "#8fe07a", blight: "#b8d860", bloomheal: "#9ee07a", thornwall: "#c8a060", inferno: "#ff8040", flare: "#ffd27a" }[c]); return;
  }
  if (c === "sacrifice") {
    if (t && t.owner === G.me && t.isBld && D.buildings[t.kind].hatch) { cmd({ c: "sacrifice", ids, tid: t.id, q }); markerEnt(t, "#b46cff"); }
    else { SFX.play("error"); showMsg("Choose your Dragon Roost.", "bad"); }
    return;
  }
  if (c === "unload") {
    // [qa8] armed while something was aboard, clicked (on the map or the minimap) once all had left: say so, as the
    // button does, rather than fly off with nothing (a queued one may yet have passengers by then)
    if (!q && !mySelected().some((e) => D.units[e.kind] && D.units[e.kind].capacity && ((e.fl >> 9) & 15) > 0)) { SFX.play("error"); showMsg("Nothing to unload.", "bad"); return; }
    cmd({ c: "unload", ids, x: wx, y: wy, q }); marker(wx, wy, "#7fff7f"); return;
  }
  if (c === "convert") return;
  if (c === "amove") {
    // any unit or building under the cursor is attacked, your own included (even one of the selected units), but
    // not an ally's: over those it is an attack-move
    if (t && !t.isRes && t.owner >= 0 && !isFriend(t.owner)) { cmd({ c: "attack", ids, tid: t.id, q }); markerEnt(t, "#ff5040"); }
    else { cmd({ c: "amove", ids, x: wx, y: wy, q }); marker(wx, wy, "#ff5040"); if (!q) predictMove(ids, wx, wy); }
  } else if (c === "move") { cmd({ c: "move", ids, x: wx, y: wy, q }); marker(wx, wy, "#7fff7f"); if (!q) predictMove(ids, wx, wy); }
  // [qa7] an aimed Gather or Repair on the wrong thing (or on the minimap, which has no target) said nothing at all
  else if (c === "gather") { if (t && (t.isRes || t.kind === "pump")) smartCommand(wx, wy, t, shift); else { SFX.play("error"); showMsg("Gather needs a resource as its target.", "bad"); } }
  else if (c === "repair") { if (t && t.owner === G.me) { cmd({ c: "repair", ids, tid: t.id, q }); marker(t.x, t.y, "#ecd08a"); } else { SFX.play("error"); showMsg("Repair needs one of your own buildings or machines as its target.", "bad"); } }
  else if (c === "rally") { cmd({ c: "move", ids, x: wx, y: wy, tid: t ? t.id : null }); marker(wx, wy, "#ecd08a"); FB.rally(mySelected().filter((e) => e.isBld), wx, wy); }
}

function placementOrigin(kind, wx, wy) {
  const s = D.buildings[kind].size;
  if (D.buildings[kind].onVent) {
    let best = null, bd = 1e9;
    for (const e of G.ents.values()) if (e.kind === "vent") { const d = Math.hypot(e.x - wx, e.y - wy); if (d < bd) { bd = d; best = e; } }
    if (best && bd < 3 * T) return [best.ox, best.oy];
  }
  return [Math.round(wx / T - s / 2), Math.round(wy / T - s / 2)];
}
function canPlace(kind, tx, ty) {
  const d = D.buildings[kind], s = d.size;
  if (tx < 0 || ty < 0 || tx + s > G.w || ty + s > G.h) return false;
  if (d.onVent) {
    const v = [...G.ents.values()].find((e) => e.kind === "vent" && e.ox === tx && e.oy === ty);
    return !!v && ![...G.ents.values()].some((e) => e.kind === "pump" && e.ox === tx && e.oy === ty && (e.owner === G.me || entVisible(e)));
  }
  for (let y = ty; y < ty + s; y++) for (let x = tx; x < tx + s; x++) {
    if (G.blocked[y * G.w + x]) return false;
    const bl = G.bloom[y * G.w + x];
    if (bl && bl !== G.me + 1 && G.faction === "court") return false;
    if (d.needsBloom && bl !== G.me + 1) return false;
    if (kind === "mine" && [...G.ents.values()].some((e) => e.kind === "mine" && e.ox === x && e.oy === y && (e.owner === G.me || entVisible(e)))) return false;
  }
  if (d.townhall) {
    for (const e of G.ents.values()) if (e.isRes && tx - 3 < e.ox + e.w && e.ox - 3 < tx + s && ty - 3 < e.oy + e.h && e.oy - 3 < ty + s) return false;
  }
  return true;
}
function placeBuilding(wx, wy, keep) {
  const kind = G.mode.kind;
  const [tx, ty] = placementOrigin(kind, wx, wy);
  if (!canPlace(kind, tx, ty)) {
    SFX.play("error");
    showMsg(D.buildings[kind].onVent ? "Aether Pumps must be built on an Aether vent." : D.buildings[kind].needsBloom ? "Court buildings must grow on your own Bloom." : "Cannot build there.", "bad");
    return;
  }
  const s = D.buildings[kind].size;
  const engs = mySelected().filter((e) => isWorker(e));
  if (!engs.length) { G.mode = null; return; }
  const cx = (tx + s / 2) * T, cy = (ty + s / 2) * T;
  engs.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  let eng;
  if (keep && engs.length > 1) {
    // shift-queueing with several workers: each new site goes to whoever has the fewest builds lined up,
    // so 3 workers and 6 sites -> one each, then one more each
    G.mode.load = G.mode.load || Object.fromEntries(engs.map((e) => [e.id, (Array.isArray(e.extra) ? e.extra.filter((o) => o[0] === "b").length : 0)]));
    eng = engs.reduce((best, e) => ((G.mode.load[e.id] ?? 0) < (G.mode.load[best.id] ?? 0) ? e : best), engs[0]);
    G.mode.load[eng.id] = (G.mode.load[eng.id] ?? 0) + 1;
  } else {
    // prefer a worker that isn't already busy building; a single-worker shift-chain keeps using the same one
    eng = (G.mode.eng && G.ents.get(G.mode.eng)) || engs.find((e) => !(e.fl & 64)) || engs[0];
  }
  cmd({ c: "build", ids: [eng.id], kind, tx, ty, q: keep });
  FB.site(kind, cx, cy);
  SFX.play("place_" + (G.faction === "court" ? "court" : "concord"));
  if (keep) { G.mode.eng = engs.length > 1 ? null : eng.id; G.mode.placed = G.mode.shifted = true; }
  marker(cx, cy, "#ecd08a", true);
  if (!keep) { G.mode = null; G.menu = "main"; }
}

// keyboard
addEventListener("keydown", (ev) => {
  if (!G) return;
  // the Field Manual (the Court's Codex) over the battle takes the keyboard while it is open; ? opens and closes it,
  // and Escape closes it (menu.js only closes the lobby's old how-to sheet)
  if (ev.key === "?" && !(document.activeElement && document.activeElement.tagName === "INPUT")) { ev.preventDefault(); MANUAL.toggle(); return; }
  if (MANUAL.isOpen()) { if (ev.key === "Escape") { ev.preventDefault(); MANUAL.close(); } return; }
  const chat = $("chatIn");
  if (document.activeElement === chat) {
    if (ev.key === "Enter") { if (chat.value.trim()) send({ t: "chat", text: chat.value.trim() }); chat.value = ""; chat.classList.add("hidden"); chat.blur(); }
    else if (ev.key === "Escape") { chat.value = ""; chat.classList.add("hidden"); chat.blur(); }
    return;
  }
  if (document.activeElement && document.activeElement.tagName === "INPUT" && document.activeElement.type !== "range") return;
  const k = ev.key, code = ev.code;
  const ctrl = ev.ctrlKey || ev.metaKey;
  if (k === "Alt") { G.keys.Alt = true; ev.preventDefault(); return; }        // held: every health bar shows
  if (k === "Shift") G.keys.Shift = true;                                      // held: queued orders show
  if (k === "Escape" && !$("menu").classList.contains("hidden") && !$("menuSettings").classList.contains("hidden")) { ev.preventDefault(); menuPage("main"); return; }
  if (k === "F10" || (k === "Escape" && !$("menu").classList.contains("hidden"))) { ev.preventDefault(); toggleMenu(); return; }
  if (k === "F9") { ev.preventDefault(); G.netInfo = !G.netInfo; return; }
  if (code === "Backslash" && !ctrl && !ev.altKey && ev.shiftKey) {     // (testing) the oblique view's hour: day, dusk, night, the map's own
    ev.preventDefault(); const f = OV.cycleTod(); if (!G.terrainLazy) paintTerrain(); showMsg("Time of day: " + OV.tod + (f ? " (forced; Shift+\\ again to change)" : " (the map's own)"), ""); return;
  }
  if (code === "Backslash" && !ctrl && !ev.altKey) { ev.preventDefault(); V3B.cycle(); return; }     // top-down / oblique / 3D view (view3d)
  if (k === "Pause") { send({ t: "pause" }); return; }
  // camera locations: Ctrl+F1..F8 (or Shift+F1..F8) saves, F1..F8 jumps
  const fk = /^F([1-8])$/.exec(k);
  if (fk) {
    ev.preventDefault();
    const n = +fk[1];
    const v3 = V3B.on && V3B.mod.view ? V3B.mod.view() : null;     // view3d: (a turned 3D view is saved with the place)
    if (ctrl || ev.shiftKey) { G.cams[n] = [G.cam.x + viewW() / 2, G.cam.y + (innerHeight - hudPx()) / 2 / G.cam.z, v3 && v3.yawT, v3 && v3.pitchT]; showMsg("Camera F" + n + " saved.", "good"); }
    else if (G.cams[n]) { if (v3 && G.cams[n][2] != null) V3B.mod.setView(G.cams[n][2], G.cams[n][3]); centerOn(G.cams[n][0], G.cams[n][1]); }
    else showMsg("Press Ctrl+F" + n + " (or Shift+F" + n + ") to save this camera spot.", "");
    return;
  }
  if (!$("menu").classList.contains("hidden")) return;
  if (k === "Enter") { chat.classList.remove("hidden"); chat.focus(); ev.preventDefault(); return; }
  if (k.startsWith("Arrow")) { G.keys[k] = true; ev.preventDefault(); return; }
  // Escape: out of a placement or targeting mode, else back out of a sub-card, else the card's own Escape button
  // (Cancel Last on a building's queue, Cancel Construction on a site), as their tooltips say
  if (k === "Escape") {
    if (G.mode) G.mode = null;
    else if (G.menu !== "main") G.menu = "main";
    else { const btn = currentButtons().find((b) => b && b.hotkey === "Escape" && (b.act === "cancel" || b.act === "cancelBuild")); if (btn) pressButton(btn, ev.shiftKey); else toggleMenu(); }   // (nothing to back out of: the menu, as F10, which is far from the left hand)
    return;
  }
  // a command-card hotkey of the current selection always wins over the camera and selection keys below
  // (Q, Z, Space, Backspace, `, Tab and the digits), whatever key the data gives a command
  if (!ctrl && !ev.altKey) {
    const btn = currentButtons().find((b) => b && b.hotkey && b.hotkey !== "Escape" && b.hotkey.toLowerCase() === k.toLowerCase());
    if (btn) { ev.preventDefault(); pressButton(btn, ev.shiftKey); return; }
  }
  if (code === "Backquote") { ev.preventDefault(); selectIdleEngineer(ctrl); return; }
  if (k === "Tab") { ev.preventDefault(); G.subIdx = (G.subIdx || 0) + 1; G.cardSig = ""; selSound(); return; }
  // Q: every unit of the selected kinds on the screen, as a double-click or Ctrl+click on a unit does (owner's note
  // 116: from all over the map it pulled in far-off guards and workers); Shift+Q: from the whole map
  if ((k === "q" || k === "Q") && !ctrl) {
    const kinds = new Set(mySelected().map(famKind)), all = ev.shiftKey;
    if (kinds.size) { setSel([...G.ents.values()].filter((e) => e.owner === G.me && kinds.has(famKind(e)) && !(e.fl & 16) && (all || onScreen(e))).map((e) => e.id)); return; }
  }
  if ((k === "z" || k === "Z") && !ctrl) { setSel(myArmy().map((e) => e.id)); return; }
  // view3d: the view's own direction and tilt again (Shift+Space, in reach of the left hand; Alt+Backspace as before)
  if ((k === "Backspace" && ev.altKey) || (k === " " && ev.shiftKey)) { ev.preventDefault(); if (V3B.on && V3B.mod.resetTurn) V3B.mod.resetTurn(); return; }
  if (k === " " || k === "Backspace") {
    ev.preventDefault();
    // Space jumps to the latest attack alert (again: the one before), Backspace (or Space with none) to your halls
    const al = k === " " && G.alert && performance.now() - G.alert.t < 15000 ? G.alert : null;
    if (al) { centerOn(al.x, al.y); G.alert = null; G.pings.push({ x: al.x, y: al.y, t: performance.now(), col: "255,220,120" }); return; }
    const halls = [...G.ents.values()].filter((e) => e.owner === G.me && isTownHall(e));
    if (halls.length) { const h = halls[G.hallIdx++ % halls.length]; centerOn(h.x, h.y); }
    return;
  }
  // control groups — use the physical key so Shift+1 isn't read as "!"
  const dm = /^Digit([0-9])$/.exec(code) || /^Numpad([0-9])$/.exec(code);
  if (dm) {
    const d = +dm[1];
    ev.preventDefault();
    G.lastDigitDown = { code, t: performance.now() };
    if (ctrl || ev.altKey) { setGroup(d); return; }
    if (ev.shiftKey) {
      G.groups[d] = [...new Set([...(G.groups[d] || []), ...[...G.sel].filter((id) => { const e = G.ents.get(id); return e && e.owner === G.me; })])];
      showMsg("Added to group " + d + ".", "good");
      return;
    }
    // (a member aboard a transport stays in the group, and is selected with it again once it is set down; while
    // it rides, recalling the group neither selects it nor centres on it. A group wholly aboard selects nothing)
    const all = (G.groups[d] || []).filter((id) => G.ents.has(id));
    const ids = all.filter((id) => !carried(G.ents.get(id)));
    if (all.length && !ids.length) { setSel([]); showMsg("Group " + d + " is aboard a transport.", ""); return; }
    if (ids.length) {
      const now = performance.now();
      if (G.lastGroup.d === d && now - G.lastGroup.t < 400) {
        const es = ids.map((id) => G.ents.get(id));
        centerOn(es.reduce((a, e) => a + e.x, 0) / es.length, es.reduce((a, e) => a + e.y, 0) / es.length);
      }
      G.lastGroup = { d, t: now };
      setSel(ids);
    }
    return;
  }
});
function setGroup(d) {
  G.groups[d] = [...G.sel].filter((id) => { const e = G.ents.get(id); return e && e.owner === G.me; });
  showMsg("Group " + d + " set (" + G.groups[d].length + ").", "good");
}
addEventListener("keyup", (ev) => {
  if (!G) return;
  G.keys[ev.key] = false;
  if (ev.key === "Alt") ev.preventDefault();          // (else the browser's menu bar opens on letting go of Alt)
  // some hosts swallow the Ctrl+digit keydown but still deliver the keyup
  const dm = /^Digit([0-9])$/.exec(ev.code);
  if (dm && (ev.ctrlKey || ev.metaKey) && !(G.lastDigitDown && G.lastDigitDown.code === ev.code && performance.now() - G.lastDigitDown.t < 1500)) setGroup(+dm[1]);
  if (ev.key === "Shift") endShiftMode();
});
// Releasing Shift ends a chain of Shift-clicked orders (placements, attack-moves, patrols, area abilities): the armed
// command stays armed only while Shift is held. The orders already queued stay in the units' queues.
function endShiftMode() {
  const m = G && G.mode;
  if (!m || !(m.shifted || m.placed)) return;
  G.mode = null;
  if (m.type === "build") G.menu = "main";
}
addEventListener("blur", () => { if (G) { endShiftMode(); G.keys = {}; if (G.turn) { G.turn = null; turnCursor(false); } } });

function idleWorkers() { return [...G.ents.values()].filter((e) => e.owner === G.me && isWorker(e) && !(e.fl & (1 | 16 | 64 | 4 | 8))); }
function myArmy() { return [...G.ents.values()].filter((e) => e.owner === G.me && !e.isBld && !isWorker(e) && !(e.fl & 16)); }
function selectIdleEngineer(all) {
  const idle = idleWorkers();
  if (!idle.length) { showMsg(G.faction === "court" ? "No idle Sprigs." : "No idle Engineers.", ""); return; }
  if (all) { setSel(idle.map((e) => e.id)); return; }
  const e = idle[G.idleIdx++ % idle.length];
  setSel([e.id]); centerOn(e.x, e.y);
}
// The pictures R.icon gives changed (the 3D view's pictures loaded, or the view switched: kindpics.js): draw every
// panel that shows one again
if (window.KPIC) KPIC.onChange = () => { if (G) { G.cardSig = ""; G.panelSig = ""; } for (const id of ["quick", "groups"]) if ($(id)) $(id).dataset.sig = ""; for (const c of document.querySelectorAll("#quick canvas")) c.dataset.k = ""; };
// the idle-worker and army buttons over the minimap, with their counts (the idle one glows while anyone idles)
function renderQuick() {
  const idle = idleWorkers().length, army = myArmy().length;
  const sig = idle + "," + army + G.faction;
  const q = $("quick");
  if (q.dataset.sig === sig) return;
  q.dataset.sig = sig;
  for (const [id, n, kind] of [["idleBtn", idle, G.faction === "court" ? "sprig" : "engineer"], ["armyBtn", army, G.faction === "court" ? "sentinel" : "rifleman"]]) {
    const b = $(id), c = b.querySelector("canvas");
    if (c.dataset.k !== kind) { c.dataset.k = kind; const x = c.getContext("2d"); x.clearRect(0, 0, 48, 48); x.drawImage(R.icon(kind, myColor(G.me), 48), 0, 0); }
    b.querySelector("b").textContent = n;
    b.classList.toggle("none", !n);
  }
  $("idleBtn").classList.toggle("alert", idle > 0);
}
$("idleBtn").onclick = (ev) => { if (G) selectIdleEngineer(ev.ctrlKey || ev.metaKey); };
$("armyBtn").onclick = () => { if (G) setSel(myArmy().map((e) => e.id)); };

// =====================================================================================
// Cursor lock: keeps the mouse inside the game window so screen-edge scrolling works when windowed.
// While locked the OS cursor is hidden; we move a drawn cursor with the mouse deltas and
// re-dispatch every mouse event to whatever element sits under that drawn cursor.
// =====================================================================================
const LOCK = (() => {
  // (off unless turned on: while locked the pointer is #vcursor, drawn by the page, and a page can only show it with
  // its next frame; unlocked it is the system's own cursor (CURSORS), which waits for nothing. Full screen keeps the
  // pointer on the screen's edges for scrolling anyway, and a pointer leaving a window still scrolls that way: m.out.
  // The owner plays with the lock on, for edge scrolling, and "cursor is slow when it's kept in game" (Dec 2026): in a
  // big battle a frame took 20-45 ms and the drawn cursor was shown at the end of it. So everything on the way from the mouse to the drawn cursor is kept off that path: the move handler places it
  // and tells the game where it is, nothing more; what is under it is looked up once a frame; and while frames are
  // long the frame's work waits until the cursor has been painted (PACE below).)
  let pref = false, locked = false, x = 0, y = 0, hoverEl = null, downEl = null, lastEl = null, faked = false;
  // the drawn cursor's own speed: its travel per count of mouse movement, times this. The browser's movement under a
  // lock should be the desktop's own (as far as is known, Firefox on X11 re-centres the real pointer and reports how
  // far it got, and on Wayland passes on the compositor's accelerated motion; unadjustedMovement, the raw kind, is
  // never asked for), so 1 should match the desktop's pointer. Not measured: a headless browser cannot lock a pointer.
  // The setting is for where it does not match
  let speed = 1, fx = 0, fy = 0;
  // (30 Dec) until then the new menu saved this option as on for everyone who opened it, whatever they had chosen, so
  // a stored "1" says nothing about the player's wish: it is put back to off once (ba_lock_v2 marks that it was done;
  // the menu does the same, whichever page opens first), and only a choice made after that counts
  try { if (localStorage.getItem("ba_lock_v2") !== "1") { localStorage.setItem("ba_lock", "0"); localStorage.setItem("ba_lock_v2", "1"); } } catch (e) { }
  try { pref = localStorage.getItem("ba_lock") === "1"; } catch (e) { }
  try { const v = parseFloat(localStorage.getItem("ba_lock_speed")); if (v >= 0.4 && v <= 3) speed = v; } catch (e) { }
  const cur = $("vcursor");
  function request(cx, cy) {
    if (!pref || locked || !canvas.requestPointerLock) return;
    x = fx = cx; y = fy = cy;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { });
    } catch (e) { }
  }
  // (the dev tools' pretended lock ends a moment later, as a real one does: the click that opened a menu is still ours)
  function release() { if (faked) setTimeout(() => { if (faked) setLocked(false); }, 0); if (document.pointerLockElement) document.exitPointerLock(); }
  function setPref(v) {
    pref = v;
    try { localStorage.setItem("ba_lock", v ? "1" : "0"); } catch (e) { }
    if (!v) release();
  }
  function setSpeed(v) {
    speed = Math.max(0.4, Math.min(3, +v || 1));
    try { localStorage.setItem("ba_lock_speed", String(speed)); } catch (e) { }
  }
  let warned = false, told = false;
  document.addEventListener("pointerlockerror", () => {
    if (G && !warned) { warned = true; showMsg("This browser won't lock the cursor here. Use Menu → Fullscreen to keep it on screen.", ""); }
  });
  function setLocked(on) {
    locked = on; faked = false;
    cur.classList.toggle("hidden", !locked);
    if (locked) { fx = x; fy = y; lastEl = null; place(); }
    // (said once: the setting may have been saved long ago, or by the menu's old default, and it changes how the
    // pointer feels)
    if (locked && G && !told) { told = true; showMsg("The pointer is kept inside the game window and drawn by the game. Menu → Settings turns that off.", ""); }
    else if (hoverEl) { if (hoverEl.onmouseleave) hoverEl.onmouseleave(); hoverEl = null; }
  }
  document.addEventListener("pointerlockchange", () => setLocked(document.pointerLockElement === canvas));
  // (whole pixels: the cursor's art stays crisp; the position itself keeps its fractions, so a slow hand at a speed
  // below 1 still gets there)
  function place() { cur.style.transform = `translate(${x}px, ${y}px)`; }
  let moveQueued = false;
  function under() {
    const el = document.elementFromPoint(x, y);
    return el || document.body;
  }
  function fake(src, el) {
    return { clientX: x, clientY: y, button: src.button || 0, buttons: src.buttons || 0, deltaY: src.deltaY || 0,
      shiftKey: !!src.shiftKey, ctrlKey: !!src.ctrlKey, altKey: !!src.altKey, metaKey: !!src.metaKey,
      target: el, isTrusted: false, preventDefault() { }, stopPropagation() { } };
  }
  function hover(el) {
    const h = el.closest ? (el.closest(".cbtn, .qitem, .mcell, .grp, button") || el) : el;
    if (h !== hoverEl) {
      if (hoverEl && hoverEl.onmouseleave) hoverEl.onmouseleave();
      hoverEl = h;
      if (h.onmouseenter) h.onmouseenter();
    }
    cur.classList.toggle("hover", h !== el || !!(el.closest && el.closest("button")));
  }
  // Intercept the real (locked) events in the capture phase and drive the game directly from the drawn
  // cursor position. Calling our handlers ourselves works the same in every browser, unlike re-dispatching events.
  for (const type of ["mousemove", "mousedown", "mouseup", "wheel", "contextmenu", "click", "auxclick", "dblclick"]) {
    addEventListener(type, (ev) => {
      if (!locked || !(ev.isTrusted || (faked && type === "mousemove"))) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      if (type === "mousemove" && G && G.turn && G.turn.moved) { PTR.moved(ev); turnMove(ev.movementX, ev.movementY); return; }   // view3d: (turning)
      if (type === "mousemove") {
        fx = Math.max(0, Math.min(innerWidth - 1, fx + ev.movementX * speed));
        fy = Math.max(0, Math.min(innerHeight - 1, fy + ev.movementY * speed));
        x = Math.round(fx); y = Math.round(fy);
        place();
        PTR.moved(ev);
        // the game hears where the pointer is at once (the frame that follows reads it: the hover ring, the selection
        // box, edge and drag scrolling; it used to hear a frame later, from the callback below). What element is under
        // the cursor changes only as it crosses the interface's edges: looked up once a frame, the last one stands in
        onMouseMove(fake(ev, lastEl || canvas));
        // (a turn of the view has just begun: the cursor goes back to where the drag started and waits there)
        if (G && G.turn && G.turn.moved) { x = fx = G.turn.x; y = fy = G.turn.y; place(); }
        if (!moveQueued) { moveQueued = true; requestAnimationFrame(() => { moveQueued = false; if (!locked) return; const el = lastEl = under(); hover(el); if (G) G.mouse.canvas = el === canvas; }); }
        return;
      }
      const el = lastEl = under();
      const f = fake(ev, el);
      hover(el);
      if (type === "mousedown") {
        downEl = el;
        if (el === canvas) onCanvasDown(f);
        else if (el === mm) onMinimapDown(f);
      } else if (type === "mouseup") {
        onMouseUp(f);
        if (ev.button === 0 && downEl && el !== canvas && el !== mm && (downEl === el || downEl.contains(el) || el.contains(downEl))) {
          const target = el.closest("button, .cbtn, .qitem, .mcell, .grp, select, input") || el;
          // keep Shift/Ctrl, so e.g. Shift-clicking a portrait in the selection panel removes that unit
          target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: ev.shiftKey, ctrlKey: ev.ctrlKey, altKey: ev.altKey, metaKey: ev.metaKey }));
        }
        downEl = null;
      } else if (type === "wheel") { if (el === canvas) onWheel(f); }
      else if (type === "contextmenu") { const g = el.closest && el.closest(".grp, .cbtn"); if (g && g.oncontextmenu) g.oncontextmenu(f); }
    }, { capture: true, passive: false });
  }
  return { request, release, setPref, setSpeed, get pref() { return pref; }, get locked() { return locked; }, get speed() { return speed; },
    // for the dev tools only (a headless browser's page never has the focus a real lock needs): the locked mode with no
    // lock under it, so the browser's own mouse events, and a tool's made-up ones, drive the drawn cursor as a locked
    // pointer's would
    dev(on, cx, cy) { if (on) { x = cx ?? x; y = cy ?? y; } faked = false; setLocked(!!on); faked = !!on; },
    setTarget(t) { if (!locked) return; cur.classList.toggle("target", t === "attack"); cur.classList.toggle("tmove", t === "move" || t === "patrol" || t === "rally" || t === "gather" || t === "repair"); cur.classList.toggle("tability", t === "ability"); } };
})();

// =====================================================================================
// The pointer's timing: what the frame loop does for the drawn cursor (PACE), and the readout (PTR, ?cursorinfo)
// =====================================================================================
// A page shows what it draws once per frame, in this order: mouse moves are handed over, the frame callback runs, and
// then the page is painted. The game's frame is that callback, so the drawn cursor (LOCK) was painted only after the
// frame's work: 20-45 ms late in a big battle, measured, on top of the frame it had waited for. While the pointer is
// locked and frames are long, the frame's work is therefore put off until just after the paint (a message to
// ourselves): the cursor goes to the screen with the position it had a millisecond ago, then the world is drawn, and
// that picture is shown with the next paint, which is when the long frame would have shown it anyway (the paint
// follows the work at once: the display's tick it missed is still waiting). Frames shorter than the display's own
// interval are left in the callback, where they reach the screen a tick sooner. Nothing changes while the pointer is
// the system's own: that one never waits for the page.
const PACE = (() => {
  const ch = new MessageChannel();
  let job = null, half = null, cost = 0, costA = 0, costB = 0, late = false, aT = 0, lastT = 0, iv = 1000 / 60, ivWin = Infinity, ivT = 0, wholeT = 0;
  const ease = (v, x) => v + (x - v) * 0.1;
  // the cost of a whole frame, done in one go: whether frames are long is judged by these only (a frame's parts
  // done apart cost a little more each, the scene's buffers waiting on the picture just shown, and counting them
  // kept a 13 ms frame split for good once it had begun). While frames are split, one in two seconds is done whole.
  function settle(a, z) {
    cost = ease(cost, z - a); wholeT = z;
    // (on above 15 ms, a frame that misses a 60 Hz tick; off again below 12, so it does not flap about the mark)
    late = late ? cost > 12 : cost > 15;
  }
  // the whole frame at once (in the frame callback, or in one task after the paint); its two parts timed apart
  function run(now, inTask) {
    const a = performance.now();
    const h = frameWork(now, true), m = performance.now();
    if (h) frameShow(h[0], h[1]);
    const z = performance.now();
    if (h) { costA = ease(costA, m - a); costB = ease(costB, z - m); }
    settle(a, z);
    PTR.frame(a, z, inTask);
  }
  // Whether to split this frame (and so paint the pointer twice in it). Not by default: measured in a 200-unit fight
  // with the pointer kept inside (headless Firefox, four sizes and qualities), every split frame cost the world far
  // more than the paint between: each part waits for the next display tick, and the parts run slower apart (the scene's
  // buffers wait on the picture just shown). At 2560x1440 High the pointer moved 40 times a second instead of 29, but
  // the world was drawn 19 times instead of 29; at 1280x720 High 58 and 30 instead of 48 and 48. So by default the drawn
  // pointer moves at the world's own steady rate, painted fresh (under 2 ms old: the work comes after the paint).
  // ?cursorsplit=1 splits every long frame, ?cursorsplit=auto only where the display's ticks say the split is free.
  function wantSplit() {
    if (!PACE.split || !V3B.on || !V3B.mod.frameA || !costA || !costB) return false;
    if (PACE.split === 1) return true;
    if (performance.now() - wholeT > 2000) return false;
    // (each part starts just after a paint, a millisecond or two into a display tick)
    const n = (x) => Math.ceil((x + 2) / iv - 0.05), extra = (n(costA) + n(costB) - n(costA + costB)) * iv;
    return extra <= 0.2 * (costA + costB);
  }
  ch.port1.onmessage = () => {
    const j = job; job = null;
    if (!j || !G) { half = null; return; }
    if (j.part === "all") { run(j.now, true); return; }
    if (j.part === "A") {
      aT = performance.now();
      half = frameWork(j.now, true);
      const m = performance.now();
      if (half) costA = ease(costA, m - aT);
      else { settle(aT, m); PTR.frame(aT, m, true); }       // (no 3D view: the frame was whole)
      return;
    }
    const h = half; half = null;
    if (!h) return;
    const b = performance.now();
    frameShow(h[0], h[1]);
    const z = performance.now();
    costB = ease(costB, z - b);
    PTR.frame(aT, z, true);
  };
  return {
    // one tick of the frame loop: true if the work was put off (or is still waiting from a tick before)
    tick(now) {
      // the display's own interval: the shortest gap between two ticks in the last few seconds (kept while every gap
      // is long: a slow stretch says nothing about the screen)
      if (lastT) { const g = now - lastT; if (g > 3) ivWin = Math.min(ivWin, g); }
      lastT = now;
      if (now - ivT > 4000) { if (ivWin < 25) iv = ivWin; ivWin = Infinity; ivT = now; }
      if (job) { PTR.painted(); return true; }
      if (half) { job = { part: "B" }; ch.port2.postMessage(0); PTR.painted(); return true; }   // the second part, after this paint
      if (!(late && LOCK.locked) || PACE.off) { run(now, false); return false; }
      job = { now, part: wantSplit() ? "A" : "all" }; ch.port2.postMessage(0); PTR.painted();
      return true;
    },
    off: /[?&]cursorfirst=0\b/.test(location.search),         // (for comparing the two orders: dev tools)
    split: (() => { const m = /[?&]cursorsplit=(1|auto)\b/.exec(location.search); return m ? (m[1] === "1" ? 1 : "auto") : 0; })(),
    get deferred() { return late && LOCK.locked && !PACE.off; }, get cost() { return cost; },
    get splitting() { return late && LOCK.locked && !PACE.off && wantSplit(); },
    get parts() { return [Math.round(costA), Math.round(costB), +iv.toFixed(1)]; },
  };
})();
// The readout (?cursorinfo on the game page's address, or Menu → Settings → Pointer readout; kept for the next visit):
// a few lines in the top left corner, in plain words, for a player to read back when the pointer feels wrong: which
// pointer is in force, frames, mouse moves, how long a move waits before the page can show anything for it, and how
// long an order waits. Its numbers are gathered whether it shows or not (a handful of additions per frame).
const PTR = (() => {
  let on = false, el = null, lastShow = 0, pend = 0, lastStart = 0;
  try { on = localStorage.getItem("ba_cursorinfo") === "1"; } catch (e) { }
  { const m = /[?&]cursorinfo(?:=([01]))?\b/.exec(location.search); if (m) { on = m[1] !== "0"; try { localStorage.setItem("ba_cursorinfo", on ? "1" : "0"); } catch (e) { } } }
  const W = 5000;                                   // the readout looks back this far (ms)
  const gaps = [], waits = [], moves = [];          // [time, value] pairs, flat; moves: times
  const trim = (a, t, n) => { let i = 0; while (i < a.length && a[i] < t - W) i += n; if (i) a.splice(0, i); };
  function wait(t) { if (pend) { waits.push(t, t - pend); pend = 0; } }
  function show(t) {
    if (!el) { el = document.createElement("div"); el.id = "ptrInfo"; $("game").appendChild(el); }
    trim(gaps, t, 2); trim(waits, t, 2); trim(moves, t, 1);
    const span = Math.min(W, t - (gaps[0] ?? t)) || 1;
    let worst = 0; for (let i = 1; i < gaps.length; i += 2) worst = Math.max(worst, gaps[i]);
    let ws = 0, wm = 0; for (let i = 1; i < waits.length; i += 2) { ws += waits[i]; wm = Math.max(wm, waits[i]); }
    const wn = waits.length / 2, ld = G.ld, hz = G.hz || 30, online = ld ? Math.round((ld[0] + ld[1]) * 1000 / hz) : 0;
    const full = !!document.fullscreenElement;
    const mode = LOCK.locked ? `drawn by the game (kept inside, speed ${LOCK.speed.toFixed(2)})${PACE.deferred ? (PACE.splitting ? ", painted before and halfway through the frame" : ", painted before the frame") : ""}`
      : LOCK.pref ? "the system's (kept inside is ON: starts with your next click on the battlefield)" : "the system's own";
    el.textContent = `Pointer: ${mode}\n`
      + `Keep cursor inside: ${LOCK.pref ? "on" : "off"} · locked now: ${LOCK.locked ? "yes" : "no"} · full screen: ${full ? "yes" : "no"} · window ${innerWidth}x${innerHeight}\n`
      + `Frames: ${Math.round(gaps.length / 2 / span * 1000)} a second, the longest wait between two in 5 s: ${Math.round(worst)} ms (a frame's work: ${Math.round(PACE.cost)} ms)\n`
      + `Mouse: ${Math.round(moves.length / span * 1000)} moves a second · ${LOCK.locked ? "the drawn pointer" : "what the game draws for a move (ring, box)"} waits ${wn ? Math.round(ws / wn) : "?"} ms (at worst ${Math.round(wm)}) for the page, then for the screen\n`
      + `Orders: ${online ? "" : "units set off at the click (drawn a step ahead), "}the game's own answer seen about ${Math.round(1500 / hz + online + (G.lead || 0) + (gaps.length ? span / gaps.length : 0))} ms after the click (${online ? `online delay ${online}, ` : ""}the picture runs ${G.lead || 0} ms behind the game)`;
  }
  return {
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem("ba_cursorinfo", on ? "1" : "0"); } catch (e) { } if (el) el.classList.toggle("hidden", !on); },
    // a real mouse move (from onMouseMove, or from LOCK while it holds the pointer)
    moved(ev) { const t = performance.now(); moves.push(t); if (!pend) pend = Math.min(t, ev.timeStamp || t); if (moves.length > 6000) moves.splice(0, 3000); },
    // the page is about to be painted with the pointer's news but without this frame's work (PACE)
    painted() { wait(performance.now()); },
    // a frame's work, from a to z; inTask: done after the paint, so the moves waited only for the paint
    frame(a, z, inTask) {
      if (lastStart) gaps.push(a, a - lastStart);
      lastStart = a;
      if (!inTask) wait(z);
      if (gaps.length > 4000) gaps.splice(0, 2000);
      if (waits.length > 4000) waits.splice(0, 2000);
      if (on && G && z - lastShow > 500) { lastShow = z; show(z); }
    },
  };
})();

// =====================================================================================
// Cursors. The pointer over the battlefield is the operating system's own (a hardware cursor): it moves with the
// mouse at once, whatever the page is doing. A cursor drawn by the page (the locked mode's #vcursor, or anything on a
// canvas) can only move when the page draws a frame, a frame or two behind the hand, and more while a frame is long:
// "the cursor lags behind the motion" (owner, Dec 2026). So the game's cursor art is handed to the browser as CSS
// cursors, made here once from the same shapes, each at 1x and 2x (image-set: sharp on high-density screens), at most
// 32 CSS px (larger ones are refused or drawn in software by some browsers). frameScreen picks the state each frame.
// =====================================================================================
const CURSORS = (() => {
  // [size, hotspot x, y, svg body (drawn in a size x size box)]
  const ARROW = (fill, extra = "") => [26, 2, 2, `<path d='M2 2 L2 21 L7 16 L11 24 L14.5 22.5 L10.5 14.5 L18 14.5 Z' fill='${fill}' stroke='#241608' stroke-width='1.6' stroke-linejoin='round'/><path d='M4 5.5 L4 16 L7 13' fill='none' stroke='#fff6' stroke-width='1'/>${extra}`];
  const RETICLE = (c) => `<circle cx='15' cy='15' r='9' fill='none' stroke='#241608' stroke-width='4'/><circle cx='15' cy='15' r='9' fill='none' stroke='${c}' stroke-width='2'/><path d='M15 1v8M15 21v8M1 15h8M21 15h8' stroke='#241608' stroke-width='4'/><path d='M15 2v7M15 21v7M2 15h7M21 15h7' stroke='${c}' stroke-width='2'/>`;
  const MOVE = (c, k) => `<path d='M15 3l4 6h-8zM15 27l4-6h-8zM3 15l6 4v-8zM27 15l-6 4v-8z' fill='${c}' stroke='${k}' stroke-width='1.5' stroke-linejoin='round'/><circle cx='15' cy='15' r='2.2' fill='${c}' stroke='${k}'/>`;
  const ART = {
    arrow: ARROW("#ecd08a"),                                                                      // the game's own arrow
    select: ARROW("#fff3c8"),                                // over something to select
    foe: ARROW("#ff9a80"),                                                                        // over an enemy, nothing to send
    attack: [30, 15, 15, RETICLE("#ff6a4a")],                                                     // attack, attack-move, snipe, fire at ground
    move: [30, 15, 15, MOVE("#7dff6a", "#142a0a")],                                               // move, unload
    patrol: [30, 15, 15, `<path d='M6.5 12a9 9 0 0 1 16-4' fill='none' stroke='#142a0a' stroke-width='4.5'/><path d='M6.5 12a9 9 0 0 1 16-4' fill='none' stroke='#7dff6a' stroke-width='2.2'/><path d='M23.5 18a9 9 0 0 1-16 4' fill='none' stroke='#142a0a' stroke-width='4.5'/><path d='M23.5 18a9 9 0 0 1-16 4' fill='none' stroke='#7dff6a' stroke-width='2.2'/><path d='M25 3l-1 8-7-3zM5 27l1-8 7 3z' fill='#7dff6a' stroke='#142a0a' stroke-width='1.2' stroke-linejoin='round'/><circle cx='15' cy='15' r='2' fill='#7dff6a' stroke='#142a0a'/>`],
    rally: [28, 6, 26, `<path d='M6 26V3' stroke='#241608' stroke-width='3.6' stroke-linecap='round'/><path d='M6 26V3' stroke='#d8c8a0' stroke-width='1.6' stroke-linecap='round'/><path d='M7 4q6-2 12 1t8 0v9q-3 2-8-1t-12 1z' fill='#ecd08a' stroke='#241608' stroke-width='1.4' stroke-linejoin='round'/>`],
    gather: [30, 15, 15, MOVE("#5ff3e0", "#0b2422")],                                             // send workers to coal or aether
    repair: [30, 15, 15, `<circle cx='15' cy='15' r='10' fill='none' stroke='#241608' stroke-width='4'/><circle cx='15' cy='15' r='10' fill='none' stroke='#ecd08a' stroke-width='2'/><path d='M10 20l7-7M16.5 9.5a3.5 3.5 0 1 0 4 4l-2-.5-1.5-1.5z' fill='#ecd08a' stroke='#241608' stroke-width='1.2' stroke-linejoin='round' stroke-linecap='round'/>`],
    ability: [30, 15, 15, `<circle cx='15' cy='15' r='10' fill='none' stroke='#101c30' stroke-width='4'/><circle cx='15' cy='15' r='10' fill='none' stroke='#90c8ff' stroke-width='2' stroke-dasharray='4 2.3'/><circle cx='15' cy='15' r='3' fill='#d8ecff' stroke='#101c30'/>`],
    build: ARROW("#ecd08a", "<rect x='15' y='16' width='9' height='9' rx='1' fill='#8fe07a' stroke='#142a0a' stroke-width='1.4'/>"),   // placing: the ghost says where
    nobuild: ARROW("#ecd08a", "<path d='M16 17l7 7M23 17l-7 7' stroke='#241608' stroke-width='4' stroke-linecap='round'/><path d='M16 17l7 7M23 17l-7 7' stroke='#ff6a4a' stroke-width='2' stroke-linecap='round'/>"),
  };
  // what the browser shows if it cannot use an image (an old browser, a refused image)
  const SYS = { arrow: "default", select: "pointer", foe: "default", attack: "crosshair", move: "crosshair", patrol: "crosshair", rally: "crosshair", gather: "crosshair", repair: "crosshair", ability: "crosshair", build: "default", nobuild: "not-allowed" };
  const url = (n, k) => { const [S, , , body] = ART[n]; return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${S * k}' height='${S * k}' viewBox='0 0 ${S} ${S}'>${body}</svg>`)}")`; };
  let css = "";
  for (const n of Object.keys(ART)) {
    const [, hx, hy] = ART[n], at = `${hx} ${hy}, ${SYS[n]}`;
    // (three spellings, the last one a browser understands wins: a plain image, then Chromium's and the standard
    // image-set, whose 2x image is the same shape drawn at twice the pixels)
    css += `#view.c-${n}, #view.c-${n}:active { cursor: ${url(n, 1)} ${at}; cursor: -webkit-image-set(${url(n, 1)} 1x, ${url(n, 2)} 2x) ${at}; cursor: image-set(${url(n, 1)} 1x, ${url(n, 2)} 2x) ${at}; }\n`;
  }
  // panning with the middle button, and the camera's turn (Alt + drag): the system's own hands
  css += "#view.c-pan { cursor: grabbing; }\n";
  const st = document.createElement("style"); st.id = "ba-cursors"; st.textContent = css; document.head.appendChild(st);
  return { states: Object.keys(ART).concat(["pan"]) };
})();
// The cursor for this frame: an order being aimed (G.mode), a building being placed, a pan, else what the mouse is
// over and what a right-click there would do with the selection (smartCommand)
function cursorState() {
  if (G.pan) return "pan";
  const md = G.mode;
  if (md && md.type === "build") { const pl = G.mouse.canvas && typeof placementOrigin === "function" ? placementOrigin(md.kind, ...toWorld(G.mouse.x, G.mouse.y)) : null; return pl && !canPlace(md.kind, pl[0], pl[1]) ? "nobuild" : "build"; }
  const tc = md && md.type === "target" ? md.cmd : null;
  if (tc === "amove" || tc === "snipe" || tc === "ground") return "attack";
  if (tc === "move" || tc === "unload") return "move";
  if (tc === "patrol") return "patrol";
  if (tc === "rally") return "rally";
  if (tc === "gather") return "gather";
  if (tc === "repair") return "repair";
  if (tc) return "ability";
  const h = G.hover;
  if (!h) return "arrow";
  const sel = mySelected(), units = sel.filter((e) => !e.isBld);
  if (!h.isRes && h.owner >= 0 && !isAlly(h.owner)) return units.length ? "attack" : "foe";
  if (units.some(isWorker)) {
    if (h.isRes || (h.kind === "pump" && h.owner === G.me)) return "gather";
    if (h.owner === G.me && needsRepair(h) && units.some((e) => e.kind === "engineer") && h !== units[0]) return "repair";
  }
  return "select";
}

// minimap
mm.addEventListener("contextmenu", (e) => e.preventDefault());
function onMinimapDown(ev) {
  if (!G) return;
  const [wx, wy] = mmWorld(ev);
  // [qa7] a right-click on the minimap while a building is being placed cancels the placement, as on the ground; it
  // used to fall through to smartCommand and send the selected worker walking there instead
  if (ev.button === 2 && G.mode && G.mode.type === "build") { G.mode = null; return; }
  if (ev.button === 2) { if (G.mode && G.mode.type === "target") { targetCommand(G.mode.cmd, wx, wy, null, ev.shiftKey); G.mode = null; } else smartCommand(wx, wy, null, ev.shiftKey); return; }
  if (ev.button === 0 && G.mode && G.mode.type === "target") { targetCommand(G.mode.cmd, wx, wy, null, ev.shiftKey); if (!ev.shiftKey) G.mode = null; else if (G.mode) G.mode.shifted = true; return; }
  mmDrag = true; centerOn(wx, wy);
}
mm.addEventListener("mousedown", onMinimapDown);
function mmWorld(ev) {
  const r = mm.getBoundingClientRect();
  return [((ev.clientX - r.left) / r.width) * G.w * T, ((ev.clientY - r.top) / r.height) * G.h * T];
}

// =====================================================================================
// Command card
// =====================================================================================
function costOk(cost) { const p = G.pl && G.pl[G.me]; return p && p.coal >= cost[0] && p.aether >= cost[1]; }
function hasBuilding(kind) { return [...G.ents.values()].some((e) => e.owner === G.me && (e.kind === kind || (D.buildings[e.kind] && D.buildings[e.kind].counts === kind)) && !(e.extra && e.extra.p !== undefined)); }
// a requirement entry that is a list is met by any one of its buildings (either-or)
function reqsMet(reqs) { return (reqs || []).every((r) => (Array.isArray(r) ? r.some(hasBuilding) : hasBuilding(r))); }
function reqsText(reqs) { return (reqs || []).map((r) => (Array.isArray(r) ? r.map((x) => D.buildings[x].name).join(" or ") : D.buildings[r].name)).join(", "); }

// Subgroups: with mixed selections the command card shows one unit type's abilities at a time; Tab cycles.
function subKinds(units) {
  return [...new Set(units.map(famKind))].sort(kindOrder);
}
// a building's family: an upgraded building (Heavy Foundry) goes with its base (Foundry) for selection and orders
function famKind(e) { return (e.isBld && D.buildings[e.kind] && D.buildings[e.kind].counts) || e.kind; }
// selection order: casters (units with energy) first, so their spells are the default command card; then data order
function kindOrder(a, b) {
  if (!G.korder) G.korder = Object.keys(D.units).concat(Object.keys(D.buildings));
  const ca = D.units[a] && D.units[a].energy ? 0 : 1, cb = D.units[b] && D.units[b].energy ? 0 : 1;
  return ca - cb || G.korder.indexOf(a) - G.korder.indexOf(b);
}
function activeKind(units) { const ks = subKinds(units); return ks.length ? ks[(G.subIdx || 0) % ks.length] : null; }
function activeUnits(units) { const k = activeKind(units); return k ? units.filter((e) => famKind(e) === k) : units; }
// with only buildings selected (possibly several types), Tab picks whose command card is shown
function activeBld(sel) {
  const blds = sel.filter((e) => e.isBld), k = activeKind(blds);
  // the card of the family's most capable member (a Heavy Foundry's card has everything a Foundry's has, and more)
  const n = (e) => (D.buildings[e.kind].trains || []).length;
  const of = blds.filter((e) => famKind(e) === k).sort((a, b) => n(b) - n(a));
  return of.find((e) => !(e.extra && e.extra.p !== undefined)) || of[0] || null;
}
const ROMAN = ["", "I", "II", "III", "IV", "V"];
// best (lowest) remaining cooldown of an ability across the selected units: [remaining, total]
function abilCd(units, key) {
  let best = null;
  for (const e of units) { const a = e.ab && e.ab[key]; if (a && (!best || a[0] < best[0])) best = a; }
  return best;
}

// ---- boss units (Court Dragon, Concord Landship): buttons, panel lines, events and drawing hooks
function bossOnWay(kind) {
  // the server's one-per-player rule as far as the client can see it (the server has the final word)
  return [...G.ents.values()].some((e) => e.owner === G.me && (e.kind === kind || (e.isBld && D.buildings[e.kind].boss === kind)));
}
function myRoost() { return [...G.ents.values()].find((e) => e.owner === G.me && e.isBld && D.buildings[e.kind].hatch && !(e.extra && e.extra.p !== undefined)); }
function bossBuildSlot(slots) {
  const k = G.faction === "court" ? "roost" : "slipway", d = D.buildings[k], taken = bossOnWay(d.boss);
  slots[G.faction === "court" ? 13 : 9] = { kind: k, icon: R.icon(k, myColor(G.me)), hotkey: d.hotkey, name: d.name, cost: d.cost, desc: d.desc, reqs: d.requires,
    locked: !reqsMet(d.requires) || taken, taken, poor: !costOk(d.cost), act: "place" };
}
function bossUnitButtons(slots, act, ad) {
  if (ad.flight) {
    const landed = act.every((e) => e.fl & (1 << 23)), busy = act.some((e) => e.ab && e.ab.flight);
    slots[7] = { kind: landed ? "takeoffCmd" : "landCmd", icon: R.icon(landed ? "takeoffCmd" : "landCmd"), hotkey: ad.flight.hotkey, name: landed ? "Take Off" : "Land", act: "flight", locked: busy, busy,
      desc: landed ? `Take to the air (${ad.flight.time}s): fire at ground and air targets, faster flight, and allies within ${ad.aura.radius} tiles attack ${ad.aura.cdPct}% faster.`
        : `Settle on the ground (${ad.flight.time}s): armour ${ad.landed.armor}, a far stronger fire breath against ground targets (range ${ad.landed.range}, wide splash) and Roar. It can't hit aircraft there.` };
  }
  if (ad.roar) {
    const landed = act.some((e) => (e.fl & (1 << 23)) && !(e.ab && e.ab.flight));
    slots[8] = { kind: "roarCmd", icon: R.icon("roarCmd"), hotkey: ad.roar.hotkey, name: "Roar", act: "roar", cd: abilCd(act, "roar"),
      desc: `Landed only. Every enemy within ${ad.roar.radius} tiles deals ${Math.round((1 - ad.roar.mult) * 100)}% less damage for ${ad.roar.duration}s.`,
      landed, locked: !landed || !act.some((e) => !(e.ab && e.ab.roar && e.ab.roar[0] > 0)) };
  }
  if (ad.inferno) {
    // shown only while airborne (not landed, not in a landing / take-off transition)
    const inf = ad.inferno, flying = act.filter((e) => !(e.fl & (1 << 23)) && !(e.ab && e.ab.flight));
    if (flying.length) slots[9] = { kind: "infernoCmd", icon: R.icon("infernoCmd"), hotkey: inf.hotkey, name: "Inferno Sweep", act: "target", cmd: "inferno", cd: abilCd(flying, "inferno"),
      desc: `In the air only. The Dragon swoops up to ${inf.length} tiles toward the spot, setting the ground ablaze: the fire burns every ground unit in it, yours and your allies' as well as the enemy's, for ${inf.duration}s (${inf.dps} damage a second). ${inf.cooldown}s cooldown.`,
      locked: !flying.some((e) => !(e.ab && e.ab.inferno && e.ab.inferno[0] > 0)) };
  }
  if (ad.overdrive) {
    const od = ad.overdrive;
    slots[7] = { kind: "overdriveCmd", icon: R.icon("overdriveCmd"), hotkey: od.hotkey, name: "Boiler Overdrive", act: "overdrive", cd: abilCd(act, "overdriveCd"),
      desc: `For ${od.duration}s, your units within ${od.radius} tiles attack ${od.atkPct}% faster and move ${od.speedPct}% faster, and machines among them are repaired ${od.repair} health a second. ${od.cooldown}s cooldown.`,
      locked: !act.some((e) => !(e.ab && e.ab.overdriveCd && e.ab.overdriveCd[0] > 0)) };
  }
  if ((ad.tags || []).includes("worker") && G.faction === "court" && myRoost()) {
    slots[8] = { kind: "sacrificeCmd", icon: R.icon("sacrificeCmd"), hotkey: "X", name: "Sacrifice to the Roost", act: "target", cmd: "sacrifice",
      desc: "Send Sprigs into your Dragon Roost (or right-click the Roost with them). 8 start the hatching; up to 10 more hurry it." };
  }
}
function bossBldButtons(slots, b, d) {
  if (d.complete && !(b.extra && b.extra.q)) {
    const cp = d.complete, u = D.units[d.boss];
    slots[0] = { kind: "completeCmd", icon: R.icon(d.boss, myColor(G.me)), hotkey: cp.hotkey, name: cp.name, cost: cp.cost, time: cp.time, supply: u.supply, desc: cp.desc,
      poor: !costOk(cp.cost), act: "complete", stats: u };
  }
}
function bossInfo(e) {
  // a landed dragon shows its landed stats
  const i = entInfo(e.kind);
  return i && i.landed && (e.fl & (1 << 23)) ? Object.assign({}, i, i.landed) : i;
}
function bossSig(e) { return e.extra && e.extra.sp !== undefined ? [e.extra.sp, e.extra.ht] : (e.fl & ((1 << 23) | (1 << 30))) + (e.ab && e.ab.flight ? 1 : 0); }
function bossPanel(e, info) {
  let h = "";
  const x = e.extra;
  if (info.hatch && x && x.sp !== undefined) {
    const hd = info.hatch, sp = x.sp;
    h += `<div class="selstats">Sprigs given: ${sp} / ${hd.min}${sp > hd.min ? ` (+${sp - hd.min} of ${hd.extra} extra)` : ""}</div>`;
    if (x.ht >= 0) h += `<div class="selstats">Hatching ${x.hx}% · ${Math.floor(x.ht / 60)}:${String(x.ht % 60).padStart(2, "0")} left</div><div class="hpbar prog"><div style="width:${x.hx}%"></div></div>`;
    else h += `<div class="selstats">${hd.min - sp} more Sprig${hd.min - sp > 1 ? "s" : ""} to start the hatching</div>`;
  }
  if (info.flight) h += `<div class="selstats">${e.ab && e.ab.flight ? ((e.fl & (1 << 23)) ? "Taking off…" : "Landing…") : (e.fl & (1 << 23)) ? "Landed" : "On the wing"}</div>`;
  if (e.fl & (1 << 30)) h += `<div class="selstats" style="color:#f08060">Shaken by a Roar: deals less damage</div>`;
  return h;
}
function bossDraw(e) {
  // hands the boss's state to the art (turrets, gun timers, flight phase, hatching), plus a few particles
  const info = entInfo(e.kind);
  if (!info || !info.boss || !R.setBoss) return;
  const now = performance.now(), dt = Math.min(0.1, (now - (e.bossT || now)) / 1000);
  e.bossT = now;
  R.setBoss(e, (now - (G.snapT || now)) / 1000);
  if (OV.on && OV.hasUnit(e.kind)) return;                     // (oblique art draws its own funnel smoke and nostril embers at their height)
  if (e.kind === "landship" && Math.random() < dt * ((e.fl & 1) ? 9 : 3)) {
    const cs = Math.cos(e.face), sn = Math.sin(e.face);
    for (const sy of [-5, 5]) smoke(e.x - 14 * cs - sy * sn, e.y - 14 * sn + sy * cs - 3, 4.5, true, -cs * 8, -16);     // the two funnels
  }
  if (e.kind === "dragon" && (e.fl & (1 << 23)) && Math.random() < dt * 1.5) {
    smoke(e.x + Math.cos(e.face) * e.r * 1.1, e.y + Math.sin(e.face) * e.r * 1.1, 2.5, true, Math.cos(e.face) * 6, -8);      // smoke curling from the nostrils
  }
}
function bossBreath(aid, w, x1, y1, x2, y2) {
  const big = w === "breath", ang = Math.atan2(y2 - y1, x2 - x1), sh = G.ents.get(aid);
  let mx = x1 + Math.cos(ang) * (sh && sh.r ? sh.r * 0.95 : 30), my = y1 + Math.sin(ang) * (sh && sh.r ? sh.r * 0.95 : 30) - (sh && sh.air ? 6 : 0);
  const om = OV.on && sh && OV.muzzle(sh, w, myColor(sh.owner), x1, y1, x2, y2);       // the oblique view: from the jaws as drawn
  if (om) { mx = om[0]; my = om[1] - om[2] * OB.C; }
  const dist = Math.hypot(x2 - mx, y2 - my), n = big ? 22 : 11;
  for (let i = 0; i < n; i++) {
    const f = Math.random(), tt = 0.28 + Math.random() * 0.18, spr = (Math.random() - 0.5) * (big ? 0.5 : 0.3);
    const sp = dist / tt * (0.75 + Math.random() * 0.35);
    addP({ type: "fire", x: mx, y: my, vx: Math.cos(ang + spr) * sp, vy: Math.sin(ang + spr) * sp, life: 0, max: tt + 0.2 + f * 0.2, r: (big ? 5 : 3.5) + f * (big ? 7 : 4) });
  }
  if (isVisible(x1, y1)) LIGHT.flash(mx, my, y1, big ? 110 : 70, "#ff9040", 1.2, 420);
  setTimeout(() => {
    if (!G) return;
    addP({ type: "flash", x: x2, y: y2, life: 0, max: 0.2, r: big ? 36 : 20 });
    bigHit(x2, y2, big ? 40 : 24); if (isVisible(x2, y2)) LIGHT.flash(x2, y2 - 8, y2, big ? 150 : 90, "#ff9040", 1.4, 450);
    for (let i = 0; i < (big ? 4 : 2); i++) smoke(x2 + (Math.random() - 0.5) * 20, y2 + (Math.random() - 0.5) * 16, big ? 7 : 4, true);
  }, 260);
  sfxAt("flame", x1, y1); if (big) sfxAt("stomp", x2, y2);
}
// soft round sprites made once and drawn scaled (no gradients built per frame): scorched earth and a fire glow
const bossSprites = {};
function bossSprite(kind) {
  if (bossSprites[kind]) return bossSprites[kind];
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const c = cv.getContext("2d"), g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  if (kind === "scorch") { g.addColorStop(0, "rgba(28,16,10,.62)"); g.addColorStop(0.7, "rgba(40,22,12,.45)"); g.addColorStop(1, "rgba(40,22,12,0)"); }
  else if (kind === "glow") { g.addColorStop(0, "rgba(255,230,140,.75)"); g.addColorStop(0.35, "rgba(255,140,40,.5)"); g.addColorStop(0.8, "rgba(200,60,10,.18)"); g.addColorStop(1, "rgba(160,40,0,0)"); }
  else { g.addColorStop(0, "rgba(255,190,100,0)"); g.addColorStop(0.75, "rgba(255,170,80,.08)"); g.addColorStop(0.97, "rgba(255,190,110,.2)"); g.addColorStop(1, "rgba(255,190,110,0)"); }   // "pressure": the overdrive area
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return (bossSprites[kind] = cv);
}
function bossDecal(d, now, dt) {
  if (d.kind === "fireground") {
    // a burning patch: scorched ground, a flickering glow and licking flames, fading out as the fire dies
    const age = now - d.t - d.delay; if (age < 0) return;
    const left = d.life - d.delay - age, a = Math.min(1, age / 200, left / 900), r = d.r, ft = now / 1000;
    ctx.globalAlpha = Math.min(1, age / 150); ctx.drawImage(bossSprite("scorch"), d.x - r * 1.1, d.y - r * 1.1, r * 2.2, r * 2.2);
    const fl = 0.75 + 0.25 * Math.sin(ft * 13 + d.seed) * Math.sin(ft * 7.3 + d.seed * 2);
    ctx.globalAlpha = a * fl; ctx.drawImage(bossSprite("glow"), d.x - r, d.y - r, r * 2, r * 2);
    ctx.globalAlpha = a;
    for (let k = 0; k < 6; k++) {                                       // flame tongues, each flickering on its own beat
      const ang = d.seed * 3 + k * 2.4, dd = r * (0.15 + (k % 3) * 0.25), fx = d.x + Math.cos(ang) * dd, fy = d.y + Math.sin(ang) * dd * 0.8;
      const h = (6 + (k % 2) * 4) * (0.6 + 0.4 * Math.sin(ft * 9 + k * 1.9 + d.seed)) * (0.5 + 0.5 * a), w = 2.6 + (k % 2);
      ctx.beginPath(); ctx.moveTo(fx - w, fy); ctx.quadraticCurveTo(fx - w * 0.6, fy - h * 0.6, fx + Math.sin(ft * 5 + k) * 1.5, fy - h); ctx.quadraticCurveTo(fx + w * 0.6, fy - h * 0.6, fx + w, fy); ctx.closePath();
      ctx.fillStyle = k % 3 ? "rgba(255,130,30,.85)" : "rgba(255,210,90,.9)"; ctx.fill();
    }
    if (left > 600 && isVisible(d.x, d.y)) {
      if (Math.random() < dt * 4) addP({ type: "fire", x: d.x + (Math.random() - 0.5) * r, y: d.y + (Math.random() - 0.5) * r * 0.8, vx: 0, vy: -24, life: 0, max: 0.45, r: 3 + Math.random() * 2 });
      if (Math.random() < dt * 1.2) smoke(d.x + (Math.random() - 0.5) * r, d.y - 4, 4, true, 0, -16);
    }
  } else if (d.kind === "inferno") {
    // the swoop: a broad fiery streak racing from start to end, its head white-hot, then cooling and fading
    const age = now - d.t, head = Math.min(1, age / d.sweep), fade = age < d.sweep ? 1 : Math.max(0, 1 - (age - d.sweep) / (d.life - d.sweep));
    const hx = d.x1 + (d.x2 - d.x1) * head, hy = d.y1 + (d.y2 - d.y1) * head;
    ctx.lineCap = "round";
    for (const [w, col] of [[26, `rgba(200,50,10,${0.25 * fade})`], [15, `rgba(255,120,30,${0.45 * fade})`], [6, `rgba(255,220,120,${0.7 * fade})`]]) {
      ctx.beginPath(); ctx.moveTo(d.x1, d.y1); ctx.lineTo(hx, hy); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
    }
    ctx.lineCap = "butt";
    if (head < 1) {
      ctx.globalAlpha = 1; ctx.drawImage(bossSprite("glow"), hx - 30, hy - 30, 60, 60);
      R.circle(ctx, hx, hy, 6, "rgba(255,250,220,.9)");
      if (isVisible(hx, hy)) for (let i = 0; i < 3; i++) { const a = Math.random() * R.TAU, s = 20 + Math.random() * 50; addP({ type: "fire", x: hx, y: hy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0, max: 0.4 + Math.random() * 0.3, r: 4 + Math.random() * 5 }); }
    }
  } else if (d.kind === "overdrive") {
    // the pressure wave: a hot white ring rolling out to the edge of the overdrive's reach, with a shimmer inside
    const f = (now - d.t) / d.life, rr = d.r * (0.15 + 0.85 * Math.sqrt(f));
    ctx.globalAlpha = 1 - f;
    R.circle(ctx, d.x, d.y, rr, "rgba(255,200,130,.10)", "rgba(255,240,210,.9)", 4 * (1 - f) + 1);
    R.circle(ctx, d.x, d.y, rr * 0.8, null, "rgba(220,240,240,.5)", 2);
  }
}
// Boiler Overdrive while it lasts (ab.overdrive = [remaining, total]): the reach drawn round the landship as a brass gauge ring
// with a draining pressure arc, and a warm glow under the owner's (and allies') units inside it. Drawn under the units.
function overdriveAuras(units, t) {
  const spec = D.units.landship && D.units.landship.overdrive;
  if (!spec) return;
  const team = (a, b) => a === b || !!(G.players[a] && G.players[b] && G.players[a].team != null && G.players[a].team === G.players[b].team);
  for (const ls of units) {
    const od = ls.kind === "landship" && ls.ab && ls.ab.overdrive;
    if (!od || !(od[0] > 0) || od[1] > spec.duration + 0.5) continue;              // a longer timer would be the cooldown, not the boost
    const r = spec.radius * T, k = od[0] / od[1], pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.drawImage(bossSprite("pressure"), ls.x - r, ls.y - r, r * 2, r * 2);
    ctx.save(); ctx.translate(ls.x, ls.y);
    ctx.setLineDash([10, 6]); ctx.lineDashOffset = -t * 20; ctx.strokeStyle = `rgba(236,190,110,${0.45 + 0.2 * pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, R.TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,230,170,.75)"; ctx.lineWidth = 3.5;                // the remaining pressure, draining anticlockwise
    ctx.beginPath(); ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + R.TAU * k); ctx.stroke();
    ctx.restore();
    for (const u of units) {
      if (u === ls || !team(u.owner, ls.owner) || Math.hypot(u.x - ls.x, u.y - ls.y) > r) continue;
      R.ellipse(ctx, u.x, u.y + 2, u.r + 4, (u.r + 4) * 0.72, `rgba(255,170,70,${0.12 + 0.06 * pulse})`, `rgba(255,200,120,${0.35 + 0.2 * pulse})`, 1);
    }
    if (Math.random() < 0.25 && isVisible(ls.x, ls.y)) { const a = Math.random() * R.TAU; steam(ls.x + Math.cos(a) * r * Math.random(), ls.y + Math.sin(a) * r * Math.random()); }
  }
}
// Signal Flare: the star's climb from the hall (d.rise ms), then its burst and slow fall over the spot, lighting a
// soft circle the size of what it reveals, which dims as the flare burns down
function flareDecal(d, now) {
  const age = now - d.t;
  if (age < d.rise) {
    const f = age / d.rise, x = d.hx + (d.x - d.hx) * f, y = d.hy + (d.y - 90 - d.hy) * f - Math.sin(f * Math.PI) * 120;
    R.circle(ctx, x, y, 3, "#fff4d0");
    R.circle(ctx, x, y, 7, "rgba(255,210,120,.35)");
    return;
  }
  const f = Math.min(1, (age - d.rise) / Math.max(1, d.life - d.rise)), glow = (1 - f) * (0.85 + 0.15 * Math.sin(now / 70));
  const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
  g.addColorStop(0, `rgba(255,236,180,${0.22 * glow})`); g.addColorStop(0.7, `rgba(255,210,130,${0.1 * glow})`); g.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  R.circle(ctx, d.x, d.y, d.r, null, `rgba(255,220,150,${0.35 * glow})`, 1.2);
  const sy = d.y - 90 * (1 - f) - 6;            // the star itself drifts down as it burns
  // at dusk and night (the oblique view's light map) the star lights the ground it reveals
  if (typeof LIGHT !== "undefined" && LIGHT.active && LIGHT.active()) LIGHT.add(d.x, sy, d.y, d.r * 1.1, "#ffe6b0", 0.75 * glow, { dyn: true });
  R.line(ctx, d.x, sy - 10, d.x, sy, `rgba(220,220,220,${0.4 * glow})`, 1);
  R.circle(ctx, d.x, sy, 9, `rgba(255,220,140,${0.4 * glow})`);
  R.circle(ctx, d.x, sy, 3.5, `rgba(255,250,225,${glow})`);
}
function bossEvent(ev) {
  const k = ev[0];
  if (k === "roar") {
    const [, id, x, y, r] = ev, e = G.ents.get(id);
    if (e) e.roarT = performance.now();
    if (isVisible(x, y)) { sfxAt("roar", x, y); for (let i = 0; i < 18; i++) { const a = i / 18 * R.TAU; addP({ type: "spark", x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 16, vx: Math.cos(a) * r * 1.6, vy: Math.sin(a) * r * 1.3, life: 0, max: 0.6, col: "255,150,90" }); } }
  } else if (k === "inferno") {
    // Inferno Sweep: a streak of fire races along the dragon's swoop and leaves burning ground behind it. The sim's fire
    // clouds lie along that line (data inferno.spacing apart, inferno.radius across, inferno.duration long), so the
    // client lays the same patches from the event, each catching light as the streak passes over it
    const [, id, x1, y1, x2, y2] = ev, sp = (D.units.dragon && D.units.dragon.inferno) || {};
    const len = Math.hypot(x2 - x1, y2 - y1), sweep = sp.speed ? len / (sp.speed * T) * 1000 : 650, now = performance.now();   // (the streak keeps pace with the Dragon: data inferno.speed)
    const e = G.ents.get(id); if (e) e.fireT = now;
    G.decals.push({ kind: "inferno", x: (x1 + x2) / 2, y: (y1 + y2) / 2, span: len / 2, x1, y1, x2, y2, t: now, life: sweep + 1100, sweep });
    const n = Math.max(1, Math.round(len / ((sp.spacing || 1.2) * T)) + 1), dur = (sp.duration || 5) * 1000;
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0.5, delay = f * sweep;
      G.decals.push({ kind: "fireground", x: x1 + (x2 - x1) * f, y: y1 + (y2 - y1) * f, r: (sp.radius || 1.3) * T, t: now, delay, life: dur + delay, seed: i * 1.7 + x1 * 0.01 });
    }
    if (isVisible(x1, y1) || isVisible(x2, y2)) { sfxAt("flame", x1, y1); setTimeout(() => G && sfxAt("flame", x2, y2), sweep * 0.7); }
  } else if (k === "overdrive") {
    // Boiler Overdrive: the landship vents a ring of steam and a pressure wave rolls out to the edge of its reach
    const [, id, x, y, r] = ev;
    const e = G.ents.get(id); if (e) e.odT = performance.now();
    G.decals.push({ kind: "overdrive", x, y, r, span: r, t: performance.now(), life: 900 });
    if (isVisible(x, y)) {
      for (let i = 0; i < 22; i++) { const a = i / 22 * R.TAU + Math.random() * 0.2, sp = 50 + Math.random() * 40; addP({ type: "smoke", x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 14, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 8, life: 0, max: 0.9 + Math.random() * 0.6, r: 5, gr: 14, col: [215, 235, 235] }); }
      addP({ type: "flash", x, y, life: 0, max: 0.2, r: 30 });
      sparks(x, y, 10, "255,190,110");
      sfxAt("overdrive", x, y);
    }
  } else if (k === "touch") {
    const [, id, x, y, r] = ev;
    if (isVisible(x, y)) { for (let i = 0; i < 10; i++) { const a = i / 10 * R.TAU; smoke(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.45, 5, false, Math.cos(a) * 30, Math.sin(a) * 22 - 4); } sfxAt("touchdown", x, y); }
  } else if (k === "flight") {
    const e = G.ents.get(ev[1]);
    if (e && entVisible(e)) sfxAt("takeoff", e.x, e.y);
  } else if (k === "sacrifice") {
    const [, bid, x, y] = ev, b = G.ents.get(bid);
    if (b && isVisible(x, y)) {
      for (let i = 0; i < 12; i++) { const f = Math.random(); addP({ type: "spark", x, y, vx: (b.x - x) * (1.2 + f) + (Math.random() - 0.5) * 50, vy: (b.y - y) * (1.2 + f) - 30 * f, life: 0, max: 0.7, col: Math.random() < 0.5 ? "150,240,120" : "220,160,255" }); }
      sfxAt("sacrifice", x, y);
    }
  } else if (k === "emerge") {
    const [, id, kind, x, y] = ev;
    if (isVisible(x, y)) {
      explosion(x, y, 30); sfxAt(kind === "dragon" ? "emerge_dragon" : "emerge_landship", x, y);
      for (let i = 0; i < 24; i++) { const a = Math.random() * R.TAU, s = 60 + Math.random() * 120; addP({ type: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.8, col: kind === "dragon" ? "235,225,190" : "255,200,120" }); }
      for (let i = 0; i < 10; i++) smoke(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 50, 8, kind !== "dragon");
    }
  }
}
// How long a boss's wreck lasts: it lies there at full strength for the first WRECK_HOLD ms, then fades to nothing
// (smoke thinning and the fires dying down with it). The oblique view plays the death pose for the first 1.6 s.
const WRECK_LIFE = 82000, WRECK_HOLD = 24000, WRECK_DELAY = 1500;
function drawWreck(d, now, dt) {
  const age = now - d.t, fade = age < WRECK_HOLD ? 0 : (age - WRECK_HOLD) / (WRECK_LIFE - WRECK_HOLD), sec = age / 1000;
  const heat = Math.max(0, 1 - sec / 55) * (1 - fade), obl = !!d.ent && OV.on;
  // the ground it fell on: scorched earth round it, wider than the hull
  ctx.globalAlpha = Math.min(1, age / 700) * (1 - fade) * 0.85;
  const sp = R.scorchSprite(d.seed), sr = d.r * 1.7;
  ctx.drawImage(sp, d.x - sr, d.y - sr * 0.8, sr * 2, sr * 1.6);
  ctx.globalAlpha = (obl ? Math.min(1, Math.max(0, (age - WRECK_DELAY + 300) / 500)) : Math.min(1, age / 500)) * (1 - fade);
  if (obl) {
    // the last frame of the death pose, laid on the ground under the units: never picked, selected or boxed
    d.ent.lightK = 0.35 * (1 - fade);
    ctx.save(); ctx.translate(d.x, d.y);
    R.wreck(ctx, d.wk, d.col, d.face, d.seed, Math.min(1, Math.max(0, (sec - 12) / 60)), heat, now / 1000, true);     // what lies round it on the ground
    ctx.restore();
    const al = ctx.globalAlpha;
    ctx.globalAlpha = al * 0.28; OV.drawUnitShadow(ctx, d.ent, now); ctx.globalAlpha = al;
    OV.drawUnit(ctx, d.ent, d.col, now);
  } else {
    ctx.save(); ctx.translate(d.x, d.y);
    R.wreck(ctx, d.wk, d.col, d.face, d.seed, Math.min(1, Math.max(0, (sec - 12) / 60)), heat, now / 1000);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (!isVisible(d.x, d.y)) return;
  // thin smoke from the hull or carcass (higher on the screen in the oblique view: it rises from the wreck, not the ground)
  const k = (1 - fade) * (0.35 + 0.65 * heat), lift = obl ? 16 : 0, rr = d.wk === "dragon" ? 34 : 44;
  if (age > 600 && Math.random() < dt * 3.2 * k) smoke(d.x + (Math.random() - 0.5) * rr, d.y - lift + (Math.random() - 0.5) * rr * 0.4, 4 + Math.random() * 3, true, 3, -9);
  // embers at dusk and night (the day hides them), and the glow of the fires on the ground round it
  if (typeof LIGHT !== "undefined" && LIGHT.active() && heat > 0.03) {
    if (Math.random() < dt * 5 * heat) addP({ type: "spark", x: d.x + (Math.random() - 0.5) * rr * 1.4, y: d.y - lift * 0.5 + (Math.random() - 0.5) * rr * 0.5, vx: (Math.random() - 0.5) * 14, vy: -14 - Math.random() * 18, life: 0, max: 0.9 + Math.random() * 0.8, col: Math.random() < 0.5 ? "255,150,60" : "255,200,110" });
    LIGHT.add(d.x, d.y - 3, d.y - 2, 70, "#ff7a30", 0.5 * heat * (0.85 + 0.15 * Math.sin(now / 90 + d.x)), { glow: false });
  }
}
function bossDied(kind, owner) {
  const who = G.players[owner] ? G.players[owner].name : "";
  showMsg(owner === G.me ? `Your ${D.units[kind].name} has fallen!` : `${who}'s ${D.units[kind].name} has fallen!`, isAlly(owner) ? "bad" : "good");
  SFX.play("alert", 0.7);
}
function bossWeakGlyph(e, t) {
  // shaken by a Roar: a small cracked red fang mark above the unit
  const x = e.x, y = e.y - e.r - 9 + Math.sin(t * 4 + e.id) * 1.2;
  R.circle(ctx, x, y, 5, "rgba(60,10,8,.75)", "rgba(255,110,80,.9)", 1);
  ctx.beginPath(); ctx.moveTo(x - 2.5, y - 2.5); ctx.lineTo(x, y + 3); ctx.lineTo(x + 2.5, y - 2.5); ctx.strokeStyle = "#ffd0b0"; ctx.lineWidth = 1.2; ctx.stroke();
}

function currentButtons() {
  if (!G) return [];
  const sel = mySelected();
  const slots = new Array(15).fill(null);
  if (!sel.length) return slots;
  const units = sel.filter((e) => !e.isBld);
  const p = G.pl ? G.pl[G.me] : { ups: [], res: [] };
  if (units.length) {
    const hasEng = units.some((e) => isWorker(e));
    if (G.menu === "build" && hasEng) {
      // row 1: economy/defence, row 2: infantry doctrine, row 3: mechanised doctrine
      const layout = G.faction === "court" ? { heartgrove: 0, lanternshroom: 1, thornspitter: 3, watcher: 4, glade: 5, moonwell: 6, sanctum: 7, shrine: 8, nightbower: 9, hollow: 10, den: 11, eyrie: 12 }
        : { hall: 0, tenement: 1, pump: 2, tower: 3, watchtower: 4, barracks: 5, academy: 6, lodge: 7, mine: 8, foundry: 10, works: 11, aerodrome: 12, dock: 13 };
      for (const [k, i] of Object.entries(layout)) {
        const d = D.buildings[k];
        const needRes = d.requiresResearch && !p.ups.includes(d.requiresResearch) ? D.upgrades[d.requiresResearch].name + " (Town Hall)" : null;
        slots[i] = { kind: k, icon: R.icon(k, myColor(G.me)), hotkey: d.hotkey, name: d.name, cost: d.cost, desc: d.desc,
          reqs: d.requires, needRes, locked: !reqsMet(d.requires) || !!needRes, poor: !costOk(d.cost), act: "place" };
      }
      bossBuildSlot(slots);            // Dragon Roost / Landship Slipway
      slots[14] = { kind: "back", icon: R.icon("back"), hotkey: "Escape", name: "Back", act: "back" };
      return slots;
    }
    slots[0] = { kind: "move", icon: R.icon("move"), hotkey: "W", name: "Move", desc: "Move to a location, ignoring enemies.", act: "target", cmd: "move" };
    slots[1] = { kind: "stop", icon: R.icon("stop"), hotkey: "S", name: "Stop", desc: "Drop every order, the queued ones too, stand still and stop shooting the current target: not for 6 seconds, unless it attacks. Other enemies that come into range are still fought.", act: "stop" };   // [qa7] it had no tooltip text
    slots[2] = { kind: "hold", icon: R.icon("hold"), hotkey: "H", name: "Hold Position", desc: "Stay put and fire only at enemies in range.", act: "hold" };
    slots[3] = { kind: "attack", icon: R.icon("attack"), hotkey: "A", name: "Attack", desc: "Attack a target, or attack-move: engage anything met on the way.", act: "target", cmd: "amove" };
    if (units.some((e) => !isWorker(e))) slots[4] = { kind: "patrolCmd", icon: R.icon("patrolCmd"), hotkey: "E", name: "Patrol", desc: "Walk back and forth between here and the chosen spot, attacking enemies met on the way.", act: "target", cmd: "patrol" };
    const act = activeUnits(units);
    const ak = activeKind(units), ad = D.units[ak] || {};
    if (hasEng && (ad.tags || []).includes("worker")) {
      const court = G.faction === "court";
      slots[5] = { kind: "gather", icon: R.icon("gather"), hotkey: "G", name: "Gather",
        desc: court ? "Drink Aetherium straight from a vent (3 Sprigs per vent is ideal) or mine coal." : "Mine coal, or extract aether from your Aether Pump.", act: "target", cmd: "gather" };
      if (!court) slots[6] = { kind: "repair", icon: R.icon("repair"), hotkey: "R", name: "Repair", desc: "Repair machines and buildings, or resume construction.", act: "target", cmd: "repair" };
      slots[10] = { kind: "build", icon: R.icon("build"), hotkey: "B", name: court ? "Grow" : "Build",
        desc: court ? "Choose a building. The Sprig walks there and turns into it." : "Open the construction menu.", act: "menu" };
    }
    if (ad.groundAttack) slots[6] = { kind: "groundCmd", icon: R.icon("groundCmd"), hotkey: "F", name: "Attack Ground", desc: "Fire one shell at a spot on the ground: the nearest ready mortar in the selection takes the shot. Press again for the next mortar.", act: "target", cmd: "ground", cd: abilCd(act, "shot") };
    if (ad.autoToggle) {
      const on = act.some((e) => !(e.fl & (1 << 22)));
      slots[10] = { kind: "autoCmd", icon: R.icon("autoCmd"), hotkey: "C", name: on ? "Auto-Attack: On" : "Auto-Attack: Off", auto: on, act: "autoatk",
        desc: "Toggle whether these units open fire by themselves. When off they only shoot at targets you order them to attack (attack-move still engages)." };
    }
    if (ad.stomp) slots[7] = { kind: "stompCmd", icon: R.icon("stompCmd"), hotkey: "T", name: "Stomp", act: "stomp", cd: abilCd(act, "stomp"), locked: !act.some((e) => !(e.ab && e.ab.stomp && e.ab.stomp[0] > 0)),
      desc: `Shake the ground: enemy ground units within ${ad.stomp.radius} tiles take ${ad.stomp.dmg} damage and all but heavy ones are thrown back. ${ad.stomp.cooldown}s cooldown.` };
    if (ad.bloomseed && G.faction === "court") slots[7] = { kind: "bloomSeedCmd", icon: R.icon("bloomSeedCmd"), hotkey: "F", name: "Give to the Bloom", act: "bloomseed",
      desc: `One Sprig sinks into the ground where it stands and grows a patch of Bloom ${ad.bloomseed.radius} tiles round. It lasts ${ad.bloomseed.duration}s, then withers. The Sprig is used up.` };
    // energy casts: available when some selected caster has the energy (and the research, where needed)
    const energyOk = (cost) => act.some((e) => e.ab && e.ab.energy && e.ab.energy[0] >= cost);
    const castBtn = (key, slot, icon, hotkey, name, desc) => {
      const sp = ad[key]; if (!sp) return;
      const where = sp.research && Object.values(D.buildings).find((bd) => (bd.research || []).includes(sp.research));
      const needRes = sp.research && !p.ups.includes(sp.research) ? D.upgrades[sp.research].name + (where ? " (" + where.name + ")" : "") : null;
      slots[slot] = { kind: icon, icon: R.icon(icon), hotkey, name, desc: desc + (sp.energy ? ` Costs ${sp.energy} energy.` : ""), act: "target", cmd: key,
        cd: abilCd(act, key), needRes, locked: !!needRes, poor: !needRes && sp.energy && !energyOk(sp.energy) };
    };
    if (ad.entangle) castBtn("entangle", 7, "entangleCmd", "R", "Entangle", `Roots every enemy ground unit within ${ad.entangle.radius} tiles for ${ad.entangle.duration}s. Range ${ad.entangle.range}.`);
    if (ad.bloomheal) castBtn("bloomheal", 5, "bloomCmd", "B", "Healing Bloom", `Grows a patch of Bloom ${ad.bloomheal.radius} tiles across that heals your units inside by ${ad.bloomheal.hps} a second for ${ad.bloomheal.duration}s. The Bloom then slowly withers. Range ${ad.bloomheal.range}.`);
    if (ad.wispmark) castBtn("wispmark", 6, "markCmd", "G", "Wisp Mark", `Marks an enemy unit: you see everything within ${ad.wispmark.radius} tiles of it for ${ad.wispmark.duration}s. Range ${ad.wispmark.range}.`);
    if (ad.thornwall) castBtn("thornwall", 8, "wallCmd", "F", "Thornwall", `Raises a ring of briars ${ad.thornwall.radius} tiles in radius that no ground unit can pass (yours too) for ${ad.thornwall.duration}s; units standing there are pushed out to the nearer side. Aircraft fly over it, nothing can attack it, and massive units (Landship, Mossback Behemoth, a landed Dragon) trample it. Range ${ad.thornwall.range}.`);
    if (ad.lightning) { const lt = ad.lightning, np = lt.pulses || 1; castBtn("lightning", 5, "lightningCmd", "C", "Call Lightning", `After a ${lt.delay}s warning every player can see, a storm strikes everything within ${lt.radius} tiles, friend and foe, ${np > 1 ? `${np} times over ${Math.round((np - 1) * (lt.every || 0.5) * 10) / 10}s` : "once"} (${lt.dmg} damage in all; walk out to take less). Storms don't stack: a unit is struck by one storm at a time. Buildings are spared. Range ${lt.range}.`); }
    if (ad.roots) castBtn("roots", 7, "rootsCmd", "R", "Grasping Roots", `Roots every enemy ground unit within ${ad.roots.radius} tiles for ${ad.roots.duration}s. With Deep Roots (Heartwood Shrine) aircraft are caught too and dragged to the ground, where anything can hit them.`);
    if (ad.blight) castBtn("blight", 8, "blightCmd", "X", "Blight", `A poison cloud ${ad.blight.radius} tiles across eats at every enemy inside for ${ad.blight.duration}s, ignoring armour.`);
    if (ad.mirror) slots[7] = { kind: "mirrorCmd", icon: R.icon("mirrorCmd"), hotkey: "V", name: "Mirror Step", desc: `Blink up to ${ad.mirror.range} tiles. Aimed further, into the dark or at a cliff, rock or water, it lands on the nearest open ground you can see towards the spot.`, act: "target", cmd: "mirror", cd: abilCd(act, "mirror"), locked: !act.some((e) => !(e.ab && e.ab.mirror && e.ab.mirror[0] > 0)) };
    if (ad.burrow) {
      const under = act.every((e) => e.fl & (1 << 18));
      slots[7] = { kind: "burrowCmd", icon: R.icon("burrowCmd"), hotkey: "B", name: under ? "Surface" : "Burrow", desc: "Tunnel underground: invisible unless detected, slower, can't attack. The first bite after surfacing does double damage.", act: "burrow" };
    }
    if (ad.boost) slots[8] = { kind: "boostCmd", icon: R.icon("boostCmd"), hotkey: "B", name: "Afterburner", desc: `+70% speed for ${ad.boost.duration}s.`, act: "boost", cd: abilCd(act, "boost"), locked: !act.some((e) => !(e.ab && e.ab.boost && e.ab.boost[0] > 0)) };
    if (ad.veil) slots[8] = { kind: "veilCmd", icon: R.icon("veilCmd"), hotkey: "V", name: "Veil", desc: `Turns invisible for ${ad.veil.duration} seconds (${ad.veil.cooldown}s cooldown). Detectors still see it.`, act: "veil", cd: abilCd(act, "veil"), locked: !act.some((e) => !(e.ab && e.ab.veil && e.ab.veil[0] > 0)) };
    if (ad.selfDestruct) slots[9] = { kind: "sdCmd", icon: R.icon("sdCmd"), hotkey: "X", name: "Self-Destruct", desc: `Explodes after ${ad.selfDestruct.fuse} seconds, dealing heavy damage to everything nearby, friend or foe.`, act: "selfdestruct", cd: abilCd(act, "fuse") };
    if (act.some((e) => D.units[e.kind].capacity)) {
      const load = act.reduce((a, e) => a + ((e.fl >> 9) & 15), 0);
      slots[7] = { kind: "unload", icon: R.icon("unload"), hotkey: "F", name: "Unload", desc: "Fly to a spot and set down all passengers, one at a time. Click a passenger in the panel to drop just that one. (Load by right-clicking the dirigible with ground units, or right-clicking a unit with the dirigible.)",
        act: "target", cmd: "unload", locked: load === 0 };
    }
    if (act.some((e) => e.kind === "sniper")) {
      const ready = act.some((e) => e.kind === "sniper" && (e.fl & 128));
      slots[8] = { kind: "snipe", icon: R.icon("snipe"), hotkey: "X", name: "Snipe", desc: D.units.sniper.desc, act: "target", cmd: "snipe", locked: !ready, busy: !ready, cd: abilCd(act, "snipe") };
      const hasCamo = p.ups.includes("camo"), camoReady = act.some((e) => e.kind === "sniper" && (e.fl & (1 << 17)));
      slots[9] = { kind: "camoCmd", icon: R.icon("camoCmd"), hotkey: "V", name: "Camouflage", desc: "Marksmen turn invisible for 15 seconds (45s cooldown). Detectors (Observation Towers, Skywatch Aerostats, Quillspires, Dusk Owls) still see them.",
        act: "camo", locked: !camoReady, busy: hasCamo && !camoReady, needRes: hasCamo ? null : D.upgrades.camo.name + " (Marksman Lodge)", cd: hasCamo ? abilCd(act, "camo") : null };
    }
    if (act.some((e) => D.units[e.kind].mites)) {
      const mt = D.units.balloon.mites;
      // (Mites stored: fl bits 13-15; how many are queued: ab.mite[2])
      const miteQ = (e) => (e.ab && e.ab.mite && e.ab.mite[2]) || 0;
      const stored = act.reduce((a, e) => a + ((e.fl >> 13) & 7), 0), queued = act.reduce((a, e) => a + miteQ(e), 0);
      const full = act.every((e) => !D.units[e.kind].mites || ((e.fl >> 13) & 7) + miteQ(e) >= mt.max);
      slots[7] = { kind: "miteCmd", icon: R.icon("miteCmd"), hotkey: "F", name: "Assemble Clockwork Mite", cost: mt.cost,
        desc: `Build a mite inside the aerostat (${mt.time}s each, up to ${mt.max}). Stored: ${stored}, in progress: ${queued}. Right-click to toggle auto-assembly.`,
        act: "mite", locked: full, poor: !costOk(mt.cost), auto: act.some((e) => D.units[e.kind].mites && (e.fl & (1 << 27))), autoAct: "miteauto", cd: abilCd(act, "mite") };
      slots[8] = { kind: "dropCmd", icon: R.icon("dropCmd"), hotkey: "R", name: "Drop Mites", desc: "Release all stored mites onto the ground below.", act: "drop", locked: stored === 0 };
    }
    bossUnitButtons(slots, act, ad);     // Dragon: Land / Take Off, Roar; Sprigs: Sacrifice to the Roost
    // shown whatever unit type the card is on: it stims every rifleman, flame trooper and rocketeer selected
    if (p.ups.includes("tonic") && units.some((e) => ["rifleman", "flamer", "rocketeer"].includes(e.kind))) {
      slots[11] = { kind: "tonicCmd", icon: R.icon("tonicCmd"), hotkey: "T", name: "Laudanum Tonic", desc: "Every selected rifleman, flame trooper and rocketeer loses 10–20 health but gains +50% speed and fire rate for 10 seconds.", act: "tonic" };
    }
    return slots;
  }
  // buildings: the active building type's card (Tab cycles through the selected types)
  const b = activeBld(sel);
  if (!b) return slots;
  const d = D.buildings[b.kind];
  const constructing = b.extra && b.extra.p !== undefined;
  if (constructing) {
    slots[14] = { kind: "cancel", icon: R.icon("cancel"), hotkey: "Escape", name: "Cancel Construction", desc: "Demolish and refund 75%.", act: "cancelBuild" };
    return slots;
  }
  if (d.dmg && d.range) {
    slots[1] = { kind: "stop", icon: R.icon("stop"), hotkey: "S", name: "Stop", desc: "Stop shooting the current target: not for 6 seconds, unless it attacks. The defence still fires at any other enemy that comes near.", act: "stop" };
    slots[3] = { kind: "attack", icon: R.icon("attack"), hotkey: "A", name: "Attack", desc: "Pick a target for this defence to focus.", act: "target", cmd: "amove" };
  }
  if (d.brood) {
    const hol = sel.filter((e) => e.kind === b.kind && !(e.extra && e.extra.p !== undefined));
    const best = Math.max(0, ...hol.map((e) => (e.extra && e.extra.ch) || 0));
    const beasts = Object.keys(D.units).filter((k) => D.units[k].charges);
    beasts.forEach((k, i) => {
      const u = D.units[k];
      slots[i] = { kind: k, icon: R.icon(k, myColor(G.me)), hotkey: u.hotkey, name: u.name + (u.pack > 1 ? ` ×${u.pack}` : ""), cost: u.cost, supply: u.supply * (u.pack || 1),
        charges: u.charges, desc: u.desc, reqs: u.requires, locked: !reqsMet(u.requires), poor: !costOk(u.cost) || best + 1e-6 < u.charges, act: "hatch", stats: u };
    });
  }
  (d.trains || []).forEach((k, i) => {
    const u = D.units[k];
    slots[i] = { kind: k, icon: R.icon(k, myColor(G.me)), hotkey: u.hotkey, name: u.name, cost: u.cost, supply: u.supply, desc: u.desc,
      reqs: u.requires, locked: !reqsMet(u.requires), poor: !costOk(u.cost), act: "train", stats: u };
  });
  const rbase = d.brood ? 10 : d.trains ? 5 : 0;           // a Hollow's beasts fill the first rows
  // research needing another research's level first (requiresLevel: {upgrade: tier}) shows locked with what it needs
  const lvlOf = (k) => (D.upgrades[k].tiers ? ((p.lv && p.lv[k]) || 0) : (p.ups.includes(k) ? 1 : 0));
  const lvlNeed = (u) => Object.keys(u.requiresLevel || {}).filter((k) => lvlOf(k) < u.requiresLevel[k])
    .map((k) => D.upgrades[k].name + (D.upgrades[k].tiers ? " " + ROMAN[u.requiresLevel[k]] : "")).join(", ") || null;
  (d.research || []).forEach((k, i) => {
    const u = D.upgrades[k];
    if (u.tiers) {
      const lv = (p.lv && p.lv[k]) || 0;
      if (lv >= u.tiers) return;
      const cost = u.cost.map((c) => Math.floor(c * (1 + 0.5 * lv)));
      slots[rbase + i] = { kind: k, icon: R.icon(k), hotkey: u.hotkey, name: `${u.name} ${ROMAN[lv + 1]}`, cost, desc: u.desc + ` Now: tier ${lv}/${u.tiers}.`,
        locked: p.res.includes(k), poor: !costOk(cost), act: "research", busy: p.res.includes(k) };
      return;
    }
    if (p.ups.includes(k)) return;
    const needLvl = lvlNeed(u);
    slots[rbase + i] = { kind: k, icon: R.icon(k), hotkey: u.hotkey, name: u.name, cost: u.cost, desc: u.desc, reqs: u.requires, needRes: needLvl,
      locked: p.res.includes(k) || !reqsMet(u.requires) || !!needLvl, poor: !costOk(u.cost), act: "research", busy: p.res.includes(k) };
  });
  if (d.addon && !(b.fl & (1 << 20)) && !(b.extra && b.extra.q && b.extra.q.some((q) => q[0] === b.kind))) {
    slots[d.addon.slot || 10] = { kind: "addonCmd", icon: R.icon("addonCmd"), hotkey: d.addon.hotkey, name: d.addon.name, cost: d.addon.cost, time: d.addon.time, desc: d.addon.desc,
      poor: !costOk(d.addon.cost), act: "addon" };
  }
  if (d.flare) {
    // Signal Flare: each Town Hall has its own cooldown; the button is ready while any selected hall is
    const fl = d.flare, cd = abilCd(sel.filter((e) => e.kind === b.kind && !(e.extra && e.extra.p !== undefined)), "flare");
    slots[10] = { kind: "flareCmd", icon: R.icon("flareCmd"), hotkey: fl.hotkey, name: "Signal Flare", cost: fl.cost, act: "target", cmd: "flare", cd,
      desc: `Fire a flare over any spot on the map: for ${fl.duration}s you see ${fl.radius} tiles round it, cloaked units and mines included. ${fl.cooldown}s cooldown (each Town Hall has its own).`,
      poor: !costOk(fl.cost), locked: !(cd && cd[0] <= 0) };
  }
  // refit: offered while any selected member of the family can still be refitted (and isn't busy)
  const refitter = sel.find((e) => e.isBld && famKind(e) === famKind(b) && D.buildings[e.kind].convert && !(e.extra && (e.extra.q || e.extra.p !== undefined)));
  if (refitter) {
    const cv = D.buildings[refitter.kind].convert, ok = cv.requiresAny.some(hasBuilding);
    slots[cv.slot || 0] = { kind: "convert", icon: R.icon(cv.to, myColor(G.me)), hotkey: cv.hotkey, name: cv.name, cost: cv.cost, time: cv.time, desc: cv.desc,
      needAny: ok ? null : cv.requiresAny, locked: !ok, poor: !costOk(cv.cost), act: "convert" };
  }
  if (d.boss) bossBldButtons(slots, b, d);          // Complete the Landship
  if (d.trains || d.brood) slots[13] = { kind: "rally", icon: R.icon("rally"), hotkey: "X", name: "Set Rally Point", desc: "New units gather here. Rally workers onto a resource to start gathering automatically.", act: "target", cmd: "rally" };
  if (b.extra && b.extra.q) slots[14] = { kind: "cancel", icon: R.icon("cancel"), hotkey: "Escape", name: "Cancel Last", desc: "Cancel the last item in the queue (full refund).", act: "cancel" };
  return slots;
}

// shift: queue the order after the ones already given (as with shift-clicks on the map)
// [qa8] one wording for a missing research, as the simulation says it ("Requires X research."), with where to get it
function needResMsg(nr) { const m = /^(.*) \(([^)]*)\)$/.exec(nr); return m ? `Requires ${m[1]} research (${m[2]}).` : `Requires ${nr} research.`; }
function pressButton(b, shift = false) {
  SFX.play("click", 0.7);
  FB.press(b);
  const sel = mySelected();
  const ids = sel.map((e) => e.id), q = !!shift;
  if (b.act === "target") {
    if (b.needRes) { SFX.play("error"); showMsg(needResMsg(b.needRes), "bad"); return; }
    if (b.poor && ["entangle", "lightning", "roots", "blight", "bloomheal", "wispmark", "thornwall"].includes(b.cmd)) { SFX.play("error"); showMsg("Not enough energy.", "bad"); return; }
    if (b.poor && b.cmd === "flare") { SFX.play("error"); showMsg("Not enough coal.", "bad"); return; }
    if (b.locked) { SFX.play("error"); showMsg(b.cd ? b.name + " is not ready yet." : "Nothing to unload.", "bad"); return; }
    G.mode = { type: "target", cmd: b.cmd };
  }
  else if (b.act === "stop") cmd({ c: "stop", ids });
  else if (b.act === "hold") cmd({ c: "hold", ids, q });
  else if (b.act === "tonic") cmd({ c: "tonic", ids });
  else if (b.act === "camo") {
    if (b.needRes) { SFX.play("error"); showMsg(needResMsg(b.needRes), "bad"); return; }
    if (b.locked) { SFX.play("error"); showMsg("Camouflage is not ready yet.", "bad"); return; }
    cmd({ c: "camo", ids });
  }
  else if (b.act === "mite") { if (b.locked) { SFX.play("error"); showMsg(`Each aerostat can only have ${D.units.balloon.mites.max} mites at once (counting those already dropped).`, "bad"); return; } cmd({ c: "mite", ids }); }
  else if (b.act === "drop") { if (b.locked) { SFX.play("error"); showMsg("No mites stored.", "bad"); return; } cmd({ c: "drop", ids }); }
  else if (b.act === "menu") G.menu = "build";
  else if (b.act === "back") { G.menu = "main"; G.mode = null; }
  else if (b.act === "place") {
    const d = D.buildings[b.kind];
    if (!reqsMet(d.requires)) { SFX.play("error"); showMsg("Requires " + reqsText(d.requires) + ".", "bad"); return; }
    if (b.taken) { SFX.play("error"); showMsg(`Only one ${D.units[d.boss].name} at a time (counting one on the way).`, "bad"); return; }
    if (b.needRes) { SFX.play("error"); showMsg(needResMsg(b.needRes), "bad"); return; }
    if (!costOk(d.cost)) { SFX.play("error"); showMsg(G.pl[G.me].coal < d.cost[0] ? "Not enough coal." : "Not enough aether.", "bad"); return; }
    G.mode = { type: "build", kind: b.kind };
  } else if (b.act === "train") {
    const u = D.units[b.kind];
    if (!reqsMet(u.requires)) { showMsg("Requires " + reqsText(u.requires) + ".", "bad"); return; }
    const bl = sel.filter((e) => e.isBld && (D.buildings[e.kind].trains || []).includes(b.kind));
    cmd({ c: "train", ids: bl.map((e) => e.id), kind: b.kind });
    FB.queue(bl, b.kind);
  } else if (b.act === "research") {
    if (b.needRes && !b.busy) { SFX.play("error"); showMsg(needResMsg(b.needRes), "bad"); return; }
    cmd({ c: "research", ids, kind: b.kind });
    FB.queue(sel.filter((e) => e.isBld), b.kind);
  }
  else if (b.act === "autoatk") cmd({ c: "autoatk", ids: activeUnits(sel.filter((e) => !e.isBld)).map((e) => e.id) });
  else if (b.act === "bloomseed") {
    // one Sprig per press: an idle or empty-handed one if there is one
    const sp = activeUnits(sel.filter((e) => !e.isBld && D.units[e.kind] && D.units[e.kind].bloomseed));
    const pick = sp.find((e) => !(e.fl & 12)) || sp[0];
    if (pick) cmd({ c: "bloomseed", ids: [pick.id], x: pick.x, y: pick.y });
  }
  else if (b.act === "hatch") {
    if (b.locked) { SFX.play("error"); showMsg("Requires " + reqsText(b.reqs) + ".", "bad"); return; }
    cmd({ c: "hatch", ids: sel.filter((e) => D.buildings[e.kind] && D.buildings[e.kind].brood).map((e) => e.id), kind: b.kind });
  }
  else if (b.act === "complete") { const ab = activeBld(sel); if (ab) cmd({ c: "complete", ids: [ab.id] }); }
  else if (["burrow", "boost", "selfdestruct", "veil", "flight", "roar", "stomp", "overdrive"].includes(b.act)) {
    // [qa8] the same words as the simulation's refusals. [qa7] say why: a flying Dragon's Roar (or one still settling) was "Not ready yet." with its cooldown run down
    if (b.locked) { SFX.play("error"); showMsg(b.busy ? "Wait: it is still taking off or landing." : b.act === "roar" && !b.landed ? "The Dragon can only Roar while landed." : b.name + " is not ready yet.", "bad"); return; }
    cmd({ c: b.act, ids: activeUnits(sel.filter((e) => !e.isBld)).map((e) => e.id) });
  }
  else if (b.act === "addon") { const ab = activeBld(sel); if (ab) cmd({ c: "addon", ids: [ab.id] }); }
  else if (b.act === "cancel" || b.act === "cancelBuild") { const ab = activeBld(sel); if (ab) cmd({ c: "cancel", ids: [ab.id] }); }
  else if (b.act === "convert") {
    const ab = sel.find((e) => e.isBld && D.buildings[e.kind].convert && famKind(e) === activeKind(sel.filter((o) => o.isBld))), cv = ab && D.buildings[ab.kind].convert;
    if (!cv) return;
    if (b.locked) { SFX.play("error"); showMsg("Requires " + cv.requiresAny.map((r) => D.buildings[r].name).join(" or ") + ".", "bad"); return; }
    const free = sel.filter((e) => e.kind === ab.kind && !(e.extra && e.extra.q));
    if (free.length) cmd({ c: "convert", ids: [free[0].id] });
  }
  G.cardSig = "";
}

function renderCard() {
  const btns = currentButtons();
  const sig = btns.map((b) => b ? b.kind + b.name + (b.locked ? "L" : "") + (b.poor ? "P" : "") + (b.auto ? "A" : "") + (b.cd && b.cd[0] > 0 ? Math.ceil(b.cd[0]) : "") + (G.mode && G.mode.cmd === b.cmd ? "a" : "") + (TUT.hi(b) ? "T" : "") : "-").join(",") + G.me;
  if (sig === G.cardSig) return;
  G.cardSig = sig;
  const el = $("cmdcard");
  el.innerHTML = "";
  btns.forEach((b) => {
    const d = document.createElement("div");
    if (!b) { el.appendChild(d); return; }
    d.className = "cbtn" + (b.locked ? " locked" : b.poor ? " poor" : "") + (G.mode && b.cmd && G.mode.cmd === b.cmd ? " active" : "");
    const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(b.icon, 0, 0);
    d.appendChild(c);
    if (b.hotkey && b.hotkey.length === 1) { const h = document.createElement("span"); h.className = "hk"; h.textContent = b.hotkey; d.appendChild(h); }
    const bt = b.time != null ? b.time : (b.act === "train" || b.act === "hatch") && D.units[b.kind] ? D.units[b.kind].time : b.act === "place" && D.buildings[b.kind] ? D.buildings[b.kind].time : b.act === "research" && D.upgrades[b.kind] ? D.upgrades[b.kind].time : null;
    if (bt) { const s = document.createElement("span"); s.className = "bt"; s.textContent = Math.round(bt) + "s"; d.appendChild(s); }
    if (b.locked) { const l = document.createElement("span"); l.className = b.busy ? "lock busy" : "lock"; l.textContent = b.busy ? "…" : ""; d.appendChild(l); }   // (style.css draws the padlock)
    if (b.cd && b.cd[0] > 0) {
      // clock-style sweep showing how much of the cooldown is left, plus the seconds remaining
      const f = Math.min(1, b.cd[0] / b.cd[1]);
      const m = document.createElement("div"); m.className = "cdmask"; m.style.background = `conic-gradient(rgba(0,0,0,.7) ${f * 360}deg, transparent 0)`;
      d.appendChild(m);
      const tx = document.createElement("span"); tx.className = "cdtext"; tx.textContent = Math.ceil(b.cd[0]); d.appendChild(tx);
      if (b.locked) { const l = d.querySelector(".lock"); if (l) l.remove(); }
    }
    if (b.auto) d.classList.add("autocast");
    if (TUT.hi(b)) d.classList.add("tuthi");             // the button the tutorial's current lesson points at
    if (b.autoAct) d.oncontextmenu = (ev) => { ev.preventDefault(); cmd({ c: b.autoAct, ids: mySelected().map((e) => e.id) }); };
    d.onclick = (ev) => pressButton(b, ev.shiftKey);
    d.dataset.fb = FB.key(b);
    d.onmouseenter = () => showTip(d, b);
    d.onmouseleave = hideTip;
    el.appendChild(d);
  });
}
function showTip(el, b) {
  const tip = $("tooltip");
  const p = G.pl ? G.pl[G.me] : null;
  let h = `<b>${esc(b.name)}</b>` + (b.hotkey && b.hotkey.length === 1 ? ` <span class="muted">[${b.hotkey}]</span>` : "");
  if (b.charges) h += `<div class="cost"><span style="color:#d9a6ff">✦ ${b.charges} Brood charge${b.charges > 1 ? "s" : ""}</span></div>`;
  // how long it takes to train / build / research (before Tenement or Heavy Foundry speed-ups)
  let tm = b.time;
  if (tm == null) {
    if ((b.act === "train" || b.act === "hatch") && D.units[b.kind]) tm = D.units[b.kind].time;
    else if (b.act === "place" && D.buildings[b.kind]) tm = D.buildings[b.kind].time;
    else if (b.act === "research" && D.upgrades[b.kind]) { const up = D.upgrades[b.kind], lv = (p && p.lv && p.lv[b.kind]) || 0; tm = up.tiers ? up.time * (1 + 0.2 * lv) : up.time; }
  }
  if (b.cost) {
    const aeName = G.faction === "court" ? "Aetherium" : "aether";
    h += `<div class="cost">` + (b.cost[0] || !b.cost[1] ? `<span class="${p && p.coal < b.cost[0] ? "no" : ""}">⬢ ${b.cost[0]} coal</span>` : "") +
      (b.cost[1] ? `<span class="${p && p.aether < b.cost[1] ? "no" : ""}" style="color:#7ff">◆ ${b.cost[1]} ${aeName}</span>` : "") +
      (b.supply ? `<span>⌂ ${b.supply}</span>` : "") + (tm ? `<span class="tm">⏱ ${Math.round(tm)}s</span>` : "") + `</div>`;
  } else if (tm) h += `<div class="cost"><span class="tm">⏱ ${Math.round(tm)}s</span></div>`;
  if (b.stats) {
    const s = b.stats;
    h += `<div class="desc">HP ${s.hp} · Armour ${s.armor}` + (s.dmg ? ` · Dmg ${s.dmg}${s.splash ? " (splash)" : ""} · Range ${s.range}` : "") + (s.heal ? ` · Heals ${s.heal}/s` : "") + `</div>`;
  }
  if (b.desc) h += `<div>${esc(b.desc)}</div>`;
  if (b.needRes) h += `<div style="color:#ff8a6a">Requires research: ${esc(b.needRes)}</div>`;
  if (b.needAny) h += `<div style="color:#ff8a6a">Requires: ${b.needAny.map((r) => D.buildings[r].name).join(" or ")}</div>`;
  if (b.reqs && !reqsMet(b.reqs)) h += `<div style="color:#ff8a6a">Requires: ${reqsText(b.reqs)}</div>`;
  if (b.taken) { const bn = D.units[D.buildings[b.kind].boss].name; h += `<div style="color:#ff8a6a">One ${esc(bn)} at a time: yours is alive, or a ${esc(b.name)} of yours is already standing for it.</div>`; }
  if (b.cd) h += `<div class="muted">Cooldown ${b.cd[1]}s${b.cd[0] > 0 ? " · ready in " + Math.ceil(b.cd[0]) + "s" : " · ready"}</div>`;
  if (b.autoAct) h += `<div class="muted">Right-click: auto-assemble ${b.auto ? "ON" : "off"}</div>`;
  if (b.busy && !b.cd) h += `<div class="muted">Researching…</div>`;
  tip.innerHTML = h;
  tip.classList.remove("hidden");
  // above the whole command card, not just above the key: a tip over the card's upper rows hid the keys beside the
  // one pointed at (and on the right it stays clear of the screen's edge)
  const r = el.getBoundingClientRect(), card = el.closest("#cmdcard");
  const W0 = innerWidth / UIK, top = card ? Math.min(r.top, card.getBoundingClientRect().top) : r.top;
  tip.style.left = Math.max(8, Math.min(W0 - tip.offsetWidth - 10, r.left / UIK - 120)) + "px";
  tip.style.top = Math.max(4, top / UIK - tip.offsetHeight - 8) + "px";
}
function hideTip() { $("tooltip").classList.add("hidden"); }

// =====================================================================================
// Selection panel / top bar
// =====================================================================================
// ---- single selection: stats with buffs (green +x) and debuffs (red −x), and the unit's special traits
// research effects that apply to e (same matching as the sim's _effects), each tagged with its name for the tooltip
function panelEffects(e, info) {
  const P = G.pl ? G.pl[e.owner] : null, tags = info.tags || [];
  if (!P) return [];
  return P.ups.map((u) => [u, 1]).concat(Object.entries(P.lv || {})).filter(([u, lv]) => D.upgrades[u] && lv > 0).map(([u, lv]) => {
    const up = D.upgrades[u], f = up.effect || {}, o = { _n: up.name + (up.tiers ? " " + ROMAN[lv] : "") };
    for (const k in f) o[k] = typeof f[k] === "number" ? f[k] * lv : f[k];
    return o;
  }).filter((f) => (f.units && f.units.includes(e.kind)) || (f.tag && tags.includes(f.tag) && !tags.includes(f.exclude))
    || (f.faction && !e.isBld && info.faction === f.faction && !tags.includes(f.exclude)));
}
// a friendly entity of one of these kinds within r pixels (auras the snapshot doesn't flag: Tenements, a flying dragon)
function friendNear(e, test, r) {
  for (const o of G.ents.values()) if (o !== e && o.owner === e.owner && test(o) && Math.hypot(o.x - e.x, o.y - e.y) <= r + (e.isBld ? e.w * T / 2 : 0)) return o;
  return null;
}
const AP_NAME = { light: "light", full: "full" }, AP_RANK = { none: 0, light: 1, full: 2 };
function panelAp(e, info, w) {
  // the sim's stat_ap: best of the weapon's own piercing, a research that upgrades it (apUp) and research effects
  const P = G.pl ? G.pl[e.owner] : null, src = w || info;
  let best = AP_RANK[src.ap] ? src.ap : "none";
  if (src.apUp && P && P.ups.includes(src.apUp.upgrade) && AP_RANK[src.apUp.ap] > AP_RANK[best]) best = src.apUp.ap;
  if (!w) for (const f of panelEffects(e, info)) if (AP_RANK[f.ap] > AP_RANK[best]) best = f.ap;
  return best;
}
function unitStats(e, info) {
  const effs = panelEffects(e, info), fl = e.fl || 0;
  const sum = (k) => effs.reduce((a, f) => a + (f[k] || 0), 0), from = (k) => effs.filter((f) => f[k]).map((f) => f._n);
  const base = info;
  const rows = [];
  const row = (k, b, buf, fin, up, dn, extra) => rows.push({ k, b, buf, fin, up: up.filter(Boolean), dn: dn.filter(Boolean), extra: extra || "" });
  const hm = e.isBld ? 1 : hpMul(e.owner), hcPct = Math.round((1 - hm) * 100);
  const buffed = (info.hp || 0) + sum("hp"), maxhp = Math.max(1, Math.round(buffed * hm));
  row("Health", info.hp, buffed, maxhp, from("hp"), hcPct ? [`Handicap −${hcPct}%`] : [], "");
  // armour: research, a Tenement next door (buildings); acid shred takes it away (amount not sent: flagged only)
  const ten = e.isBld && friendNear(e, (o) => o.isBld && D.buildings[o.kind] && D.buildings[o.kind].aura && !(o.extra && o.extra.p !== undefined), 4 * T + T);
  const tenA = ten ? D.buildings[ten.kind].aura.armor : 0;
  const armR = effs.reduce((a, f) => a + (f.armor || 0) * (f.plate && (base.armor || 0) >= 3 ? 2 : 1), 0);   // (plate: twice)
  row("Armour", base.armor || 0, (base.armor || 0) + armR + tenA, (base.armor || 0) + armR + tenA, from("armor").concat(ten ? ["Tenement"] : []), fl & (1 << 26) ? ["Shredded by acid"] : []);
  if (base.dmg) {
    const roar = Object.values(D.units).find((u) => u.roar), rm = (fl & (1 << 30)) && roar ? roar.roar.mult : 1;
    const buf = base.dmg * (1 + sum("dmgPct") / 100);
    const bonus = base.bonus && Object.keys(base.bonus).length ? " (+" + Object.entries(base.bonus).map(([k, v]) => v + " vs " + k).join(", ") + ")" : "";
    row("Damage", base.dmg, buf, buf * rm, from("dmgPct"), rm < 1 ? ["Shaken by a Roar"] : [], bonus);
    if (base.cd) {
      // attacks per minute: faster is better, so research / Tonic / a dragon's aura show as green +
      const drag = !e.isBld && friendNear(e, (o) => { const d = D.units[o.kind]; return d && d.aura && d.aura.cdPct && !(o.fl & (1 << 23)); }, 99999);
      const dA = drag && Math.hypot(drag.x - e.x, drag.y - e.y) <= D.units[drag.kind].aura.radius * T ? D.units[drag.kind].aura : null;
      let cd = base.cd * (1 + sum("cdPct") / 100);
      if (dA) cd /= 1 + dA.cdPct / 100;
      if (fl & 32) cd /= 1.5;
      row("Attacks/min", 60 / base.cd, 60 / cd, 60 / cd, from("cdPct").concat(dA ? [entInfo(drag.kind).name + "'s presence"] : [], fl & 32 ? ["Laudanum Tonic"] : []), []);
    }
    if (base.range) row("Range", base.range, base.range + sum("range"), base.range + sum("range"), from("range"), []);
    if (base.splash) row("Splash", base.splash, base.splash * (1 + sum("splashPct") / 100), base.splash * (1 + sum("splashPct") / 100), from("splashPct"), []);
  }
  if (info.heal) row("Heals/s", info.heal, info.heal, info.heal, [], []);
  if (base.speed && !e.isBld) {
    const up = from("speedPct");
    let buf = base.speed * (1 + sum("speedPct") / 100);
    if (fl & 32) { buf *= 1.5; up.push("Laudanum Tonic"); }
    if ((fl & (1 << 28)) && info.boost) { buf *= info.boost.mult; up.push("Afterburner"); }
    if ((fl & (1 << 18)) && info.charge) { buf *= 2.2; up.push("Charging"); }
    if (info.faction === "court" && !e.air && G.bloomTrue) {
      const i = Math.floor(e.y / T) * G.w + Math.floor(e.x / T);
      if (G.bloomTrue[i] === e.owner + 1) { buf *= D.factions.court.bloomSpeed || 1.2; up.push("Own Bloom"); }
    }
    let fin = buf; const dn = [];
    if (fl & (1 << 25)) { fin *= 0.6; dn.push("Slowed"); }
    if ((fl & (1 << 18)) && info.burrow) { fin *= info.burrow.speed; dn.push("Burrowed"); }
    if (fl & (1 << 24)) { fin = 0; dn.push("Entangled"); }
    row("Speed", base.speed, buf, fin, up, dn);
  }
  return rows;
}
function fmtStat(v) { return String(Math.round(v * 10) / 10); }
function statsHtml(e, info) {
  return unitStats(e, info).map((r) => {
    const up = r.buf - r.b, dn = r.fin - r.buf;
    const pre = r.k === "Health" ? `${e.hp} / ` : "";
    const tip = (r.up.length ? "Buffs: " + r.up.join(", ") : "") + (r.dn.length ? (r.up.length ? " · " : "") + "Debuffs: " + r.dn.join(", ") : "");
    // shred: armour lost but the amount isn't known here
    const dnTxt = Math.abs(dn) > 0.04 ? `<em class="dn">−${fmtStat(-dn)}</em>` : r.dn.length && r.k === "Armour" ? `<em class="dn">−?</em>` : "";
    return `<span class="st"${tip ? ` title="${esc(tip)}"` : ""}><i>${r.k}</i> <b>${pre}${fmtStat(r.b)}</b>${
      up > 0.04 ? `<em class="up">+${fmtStat(up)}</em>` : up < -0.04 ? `<em class="dn">−${fmtStat(-up)}</em>` : ""}${dnTxt}${r.extra ? `<small>${esc(r.extra)}</small>` : ""}</span>`;
  }).join("");
}
const AP_TXT = { light: "Armour piercing (light): armour counts half against it", full: "Armour piercing (full): ignores armour" };
const WPN_NAME = { aa: "Anti-air gun", aaUp: "Anti-air rockets", snipe: "Snipe", lightning: "Call Lightning", stomp: "Stomp", blight: "Blight" };
function traitsHtml(e, info, inline) {
  const P = G.pl ? G.pl[e.owner] : null, chips = [];
  const chip = (txt, tip, cls) => chips.push(`<span class="trait${cls ? " " + cls : ""}" title="${esc(tip)}">${esc(txt)}</span>`);
  if (!e.isBld && info.dmg) {
    const ap = panelAp(e, info);
    if (ap !== "none") chip("Piercing: " + AP_NAME[ap], AP_TXT[ap], "ap");
    else if (info.pierce) chip("Partly piercing", "Its attacks ignore part of the target's armour.", "ap");
  }
  for (const [k, n] of Object.entries(WPN_NAME)) {
    const w = info[k];
    if (!w || typeof w !== "object") continue;
    const have = !w.upgrade || (P && P.ups.includes(w.upgrade));
    const ap = panelAp(e, info, w);
    if ((k === "aa" || k === "aaUp") && w.dmg) chip(n + (have ? "" : " (research)"), `${n}: ${w.dmg} damage, range ${w.range}` + (w.upgrade ? ` · needs ${D.upgrades[w.upgrade] ? D.upgrades[w.upgrade].name : w.upgrade}` : "") + (ap !== "none" ? " · " + AP_TXT[ap] : ""), have ? "" : "dim");
    else if (ap !== "none") chip(n + ": piercing " + AP_NAME[ap], n + " · " + AP_TXT[ap], "ap");
  }
  if (info.antiBuilding) chip("Anti-building", "Ignores the armour of buildings (and of anything armoured like one).", "ap");
  if (info.armoredAsBuilding) chip("Armoured like a building", "Anti-building attacks ignore its armour.");
  if ((info.tags || []).includes("heavy")) chip("Heavy", "Big and heavy: can't be shoved aside (e.g. by a Behemoth's Stomp).");
  if (info.detect) chip("Detector " + info.detect, `Reveals cloaked, burrowed and camouflaged enemies within ${info.detect} tiles.`, "det");
  if (info.cloaked) chip("Cloaked", "Permanently invisible: enemies need a detector to see or hit it.");
  // [qa9] what all its weapons can target: the Landship's aft turrets, a Rocketeer's or Dreadnought's anti-air weapon
  // (and a researched one) hit air though the main attack does not; the chip said "Ground only" beside them
  if (!e.isBld && info.dmg && info.targets) {
    const tg = new Set([info.targets]);
    for (const w of info.weapons || []) if (w.targets) tg.add(w.targets);
    for (const k of ["aa", "aaUp"]) { const w = info[k]; if (w && typeof w === "object" && w.dmg && (!w.upgrade || (P && P.ups.includes(w.upgrade)))) tg.add("air"); }
    const both = tg.has("both") || (tg.has("ground") && tg.has("air"));
    chip(both ? "Hits ground & air" : info.targets === "air" ? "Hits air only" : "Ground only", both && info.targets !== "both" ? `Its main attack hits ${info.targets} only; its other weapons hit ${info.targets === "air" ? "ground" : "air"}.` : "What its attacks can target.");
  }
  for (const t of info.traits || []) chip(t, t, "txt");
  // temporary states
  const fl = e.fl || 0;
  if (info.empower && (fl & (1 << 21))) chip("Empowered shot ready", `The next arrow deals ×${info.empower.mult} damage${info.empower.ap ? " and pierces " + info.empower.ap + " armour" : ""}${info.empower.range ? ", and flies " + info.empower.range + " tiles further" : ""}.`, "buff");
  if (fl & 32) chip("Tonic", "Laudanum Tonic: faster movement and attacks.", "buff");
  if (fl & (1 << 25)) chip("Slowed", "Moves 40% slower.", "debuff");
  if (fl & (1 << 24)) chip("Entangled", "Held in place by roots.", "debuff");
  if (fl & (1 << 26)) chip("Shredded", "Acid has eaten away some armour.", "debuff");
  if (e.ab && e.ab.ward) {
    const [left, cd] = e.ab.ward;
    if (left > 0) chip(`Bark Ward up: ${left} left`, "Living bark soaks up damage for a moment.", "buff");
    else if (cd > 0) chip(`Bark Ward regrows in ${Math.ceil(cd)}s`, "The next hit after it has regrown raises it again.", "");
  }
  if (fl & (1 << 30)) chip("Roared at", "Shaken by a Roar: deals less damage.", "debuff");
  if (!chips.length) return "";
  // a few short tags ride at the end of the stats line; only a long list, or a trait in words, gets the column of its
  // own beside it (one or two tags alone in that wide column floated in the middle of the panel: play-test, Dec 2026)
  if (inline && chips.length <= 3 && !chips.some((c) => c.includes('class="trait txt"'))) return `<span class="seltraits inline">${chips.join("")}</span>`;
  return `<div class="seltraits">${chips.join("")}</div>`;
}
// what the single-selection stats depend on beyond the entity itself: research, temporary states, auras
function panelBuffSig(sel) {
  if (sel.length !== 1 || sel[0].isRes) return "";
  const e = sel[0], info = entInfo(e.kind);
  return info ? "|" + JSON.stringify(unitStats(e, bossInfo(e)).map((r) => [r.buf, r.fin, r.up.length, r.dn.length])) + (e.fl & (32 | (1 << 21) | (1 << 24) | (1 << 25) | (1 << 26) | (1 << 30)))
    + (e.ab && e.ab.ward ? "w" + (e.ab.ward[0] > 0 ? e.ab.ward[0] : -Math.ceil(e.ab.ward[1])) : "") : "";
}
function renderPanel() {
  const el = $("selinfo");
  const sel = selected().filter((e) => e.isRes || entVisible(e) || e.owner === G.me);
  // rebuild only when what it shows changes: replacing the elements under a press swallows the click
  const sig = JSON.stringify(sel.map((e) => [e.id, e.kind, Math.ceil(e.hp / (e.maxhp || 1) * 20), e.extra && e.extra.p, e.extra && e.extra.q && e.extra.q.map((q) => [q[0], Math.floor(q[1] / 5)]),
    e.extra && e.extra.qw, e.extra && e.extra.cc && e.extra.cc.length, e.extra && e.extra.ch != null && Math.floor(e.extra.ch * 4), e.ab && e.ab.cargo && e.ab.cargo.length,
    e.ab && e.ab.energy && Math.floor(e.ab.energy[0] / 5), e.fl & (128 | 256 | (1 << 16) | (1 << 17) | (1 << 18) | (15 << 9) | (7 << 13)), e.ab && e.ab.mite && e.ab.mite[2], e.isRes && e.hp, bossSig(e)])) + "|" + G.subIdx + "|" + G.faction + FB.sig() + panelBuffSig(sel);
  if (sig === G.panelSig) return;
  G.panelSig = sig;
  el.innerHTML = "";
  if (!sel.length) {
    el.innerHTML = G.faction === "court"
      ? `<div class="selmain"><div class="selname">The wood awaits, Warden</div>
      <div class="desc">Send Sprigs to drink Aetherium from the glowing vents (3 per vent) and a few to mine coal. Select a Sprig and press <b>B</b> to grow a building: the Sprig becomes it.
      Court buildings must stand on your <b>Bloom</b>; it spreads from the Heart Grove and Lanternshrooms, and a Sprig can give itself to seed more (F). Your units move ${Math.round(((D.factions.court.bloomSpeed || 1.2) - 1) * 100)}% faster on Bloom.</div></div>`
      : `<div class="selmain"><div class="selname">Awaiting orders, Commander</div>
      <div class="desc">Select Engineers and press <b>B</b> to build. Right-click coal to mine. Build an Aether Pump on a glowing vent to harvest Aether.
      Barracks → Royal Academy leads to the <b>Infantry</b> doctrine; Barracks → Steam Foundry → Engineering Works leads to the <b>Mechanised</b> doctrine.</div></div>`;
    return;
  }
  if (sel.length === 1) {
    const e = sel[0];
    const info = e.isRes ? null : bossInfo(e);          // (a landed dragon shows its landed stats)
    const col = myColor(e.owner);
    const por = document.createElement("canvas"); por.className = "portrait"; por.width = por.height = 96;
    const pc = por.getContext("2d");
    if (e.isRes) {
      pc.translate(48, 48);
      if (e.kind === "coal") R.coal(pc, 0, 0, 1, performance.now() / 1000, 1); else R.vent(pc, 0, 0, 1, performance.now() / 1000);
    } else if (window.KPIC && KPIC.on() && KPIC.has(e.kind)) pc.drawImage(R.icon(e.kind, col, 84), 6, 7);   // (a picture from the model, kept inside the round frame)
    else pc.drawImage(R.icon(e.kind, col, 96), 0, 0);
    el.appendChild(por);
    const m = document.createElement("div"); m.className = "selmain";
    let traits = "";
    if (e.isRes) {
      m.innerHTML = `<div class="selname">${e.kind === "coal" ? "Coal Seam" : "Aether Vent"}</div><div class="selstats">Remaining: ${e.hp}</div>
        <div class="desc">${e.kind === "coal" ? D.resources.coal.desc : D.resources.aether.desc}</div>`;
    } else {
      const owner = G.players[e.owner];
      let h = `<div class="selname">${esc(info.name)} <span class="muted" style="color:${col}">— ${esc(owner ? owner.name : "")}</span>` +
        (isFriend(e.owner) ? ` <span class="tag ally">Ally</span>` : "") + `</div>`;
      h += `<div class="hpbar"><div style="width:${Math.min(100, 100 * e.hp / e.maxhp).toFixed(1)}%"></div></div><div class="selstats">${statsHtml(e, info)}`;
      if (e.ab && e.ab.energy) h += `<span class="st energy"><i>Energy</i> <b>${e.ab.energy[0]} / ${e.ab.energy[1]}</b></span>`;
      traits = traitsHtml(e, info, true);
      if (traits.startsWith('<span class="seltraits inline">')) { h += traits; traits = ""; }
      h += `</div>`;
      if (info.capacity && e.owner === G.me) h += `<div class="selstats">Cargo: ${(e.fl >> 9) & 15} / ${info.capacity} supply</div>`;
      if (info.mites && e.owner === G.me) {
        const mq = (e.ab && e.ab.mite && e.ab.mite[2]) || 0;
        h += `<div class="selstats">Mites stored: ${(e.fl >> 13) & 7} / ${info.mites.max}${mq ? " (+" + mq + " queued)" : ""}${e.fl & (1 << 27) ? " · auto-assembling" : ""}</div>`;
        const mp = e.ab && e.ab.mite;
        if (mp) h += `<div class="selstats">Assembling mite</div><div class="hpbar prog"><div style="width:${(100 * (1 - mp[0] / mp[1])).toFixed(0)}%"></div></div>`;
      }
      if (e.ab && e.ab.life) h += `<div class="selstats">Runs down in ${Math.ceil(e.ab.life[0])}s</div>`;
      if (info.brood && e.extra && e.owner === G.me) {
        const ch = e.extra.ch || 0;
        h += `<div class="selstats">Brood charges: ${Math.floor(ch)} / ${info.brood.max}</div><div class="charges">${
          Array.from({ length: info.brood.max }, (_, i) => `<span class="pip"><i style="width:${Math.max(0, Math.min(1, ch - i)) * 100}%"></i></span>`).join("")}</div>`;
      }
      h += bossPanel(e, info);                                  // Roost hatching, dragon flight state, Roar debuff
      if ((e.fl & (1 << 16)) && e.owner === G.me) h += `<div class="selstats">Invisible</div>`;
      if (e.kind === "sniper" && e.owner === G.me) h += `<div class="selstats">${e.fl & 256 ? "Aiming…" : e.fl & 128 ? "Snipe ready (X)" : "Snipe recharging"}</div>`;
      if (e.isBld && e.extra && e.extra.qw && e.owner === G.me) h += `<div class="selstats" style="color:#f08060">Paused: waiting for supply</div>`;
      if (e.isBld && e.extra && e.extra.p !== undefined) h += `<div class="selstats">Under construction: ${e.extra.p}%</div>`;
      else if (!e.isBld || !(e.extra && e.extra.q)) {
        const busy = e.owner === G.me && ((e.ab && e.ab.cargo && e.ab.cargo.length) || (e.extra && e.extra.cc && e.extra.cc.length));
        if (!busy) h += `<div class="desc" title="${esc(info.desc)}">${esc(info.desc)}</div>`;          // the passenger / cocoon row needs the room
      }
      m.innerHTML = h;
      const fbq = e.isBld && e.owner === G.me ? FB.queued(e) : [];
      if (e.isBld && ((e.extra && e.extra.q) || fbq.length) && e.owner === G.me) {
        const q = document.createElement("div"); q.className = "queue";
        ((e.extra && e.extra.q) || []).forEach(([k, pct], i) => {
          const it = document.createElement("div"); it.className = "qitem"; it.title = "Click to cancel";
          const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(R.icon(k, col), 0, 0);
          it.appendChild(c);
          if (i === 0) { const b = document.createElement("div"); b.className = "bar"; b.style.width = pct + "%"; it.appendChild(b); }
          it.onclick = () => cmd({ c: "cancel", ids: [e.id], i });
          q.appendChild(it);
        });
        // asked for, not yet in the game's queue (it takes the input delay to get there): shown at once, faded
        for (const k of fbq) {
          const it = document.createElement("div"); it.className = "qitem pending"; it.title = "Queued";
          const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(R.icon(k, col), 0, 0);
          it.appendChild(c); q.appendChild(it);
        }
        m.appendChild(q);
      }
    }
    el.appendChild(m);
    if (traits) el.insertAdjacentHTML("beforeend", traits);
    const cargo = e.owner === G.me && e.ab && e.ab.cargo;
    if (cargo && cargo.length) {
      const q = document.createElement("div"); q.className = "queue";
      for (const [uid, k] of cargo) {
        const it = document.createElement("div"); it.className = "qitem"; it.title = "Click to unload " + D.units[k].name;
        const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(R.icon(k, myColor(G.me)), 0, 0); it.appendChild(c);
        it.onclick = () => cmd({ c: "unloadone", ids: [e.id], uid });
        q.appendChild(it);
      }
      m.appendChild(q);
    }
    const cc = e.owner === G.me && e.extra && e.extra.cc;
    if (cc && cc.length) {
      const q = document.createElement("div"); q.className = "queue";
      cc.forEach(([k, pct], i) => {
        const it = document.createElement("div"); it.className = "qitem cocoon"; it.title = "Cocoon: " + D.units[k].name + " (click the last one to cancel)";
        const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(R.icon(k, myColor(G.me)), 0, 0); it.appendChild(c);
        const b = document.createElement("div"); b.className = "bar"; b.style.width = pct + "%"; it.appendChild(b);
        if (i === cc.length - 1) it.onclick = () => cmd({ c: "cancel", ids: [e.id] });
        q.appendChild(it);
      });
      m.appendChild(q);
    }
    fitPanel(el);
    return;
  }
  const grid = document.createElement("div"); grid.className = "multigrid";
  const mine = sel.filter((e) => e.owner === G.me), mineU = mine.filter((e) => !e.isBld);
  const pool = mineU.length ? mineU : mine;                  // Tab cycles unit types, or building types if there are no units
  const actK = activeKind(pool);
  const multi = subKinds(pool).length > 1;
  const sorted = sel.slice().sort((a, b) => kindOrder(a.kind, b.kind));        // casters first, like the command card
  for (const e of sorted) {
    const c = document.createElement("div"); c.className = "mcell" + (famKind(e) === actK && multi ? " active" : ""); c.title = entInfo(e.kind).name + " · click: remove from selection · Shift-click: select only this · Ctrl-click: only this type";
    const cv = document.createElement("canvas"); cv.width = cv.height = 48; cv.getContext("2d").drawImage(R.icon(e.kind, myColor(e.owner)), 0, 0);
    c.appendChild(cv);
    const f = e.hp / e.maxhp;
    const hp = document.createElement("div"); hp.className = "hp"; hp.style.background = `linear-gradient(90deg, ${f > 0.6 ? "#6c6" : f > 0.3 ? "#dc5" : "#d54"} ${f * 100}%, #000 0)`;
    c.appendChild(hp);
    const q = e.owner === G.me && e.extra && (e.extra.q || e.extra.cc);       // each selected building's own production
    if (q && q.length) {
      const pb = document.createElement("div"); pb.className = "qprog"; pb.style.width = (q[0][1] || 0) * 0.36 + "px"; c.appendChild(pb);
      const n = document.createElement("div"); n.className = "qn"; n.textContent = q.length; c.appendChild(n);
    }
    c.onclick = (ev) => {
      // click: drop it from the selection · Shift-click: select just it · Ctrl-click: keep only its type
      if (ev.ctrlKey || ev.metaKey) setSel([...G.sel].filter((id) => { const o = G.ents.get(id); return o && o.kind === e.kind; }));
      else if (ev.shiftKey) setSel([e.id]);
      else { G.sel.delete(e.id); G.cardSig = ""; G.panelSig = ""; }
    };
    grid.appendChild(c);
  }
  el.appendChild(grid);
  fitGrid(el, grid, sorted.length);
}
// The middle panel is 147 px of the HUD's 1000 design px, whatever the window (the HUD scales with it). A crowded one
// (a Brood Hollow with a queue, charges and a long description; a caster with cargo or cocoons) steps down through
// tighter styles (#selinfo.fit1..3 in style.css: a smaller portrait and type, tighter rows, the description cut to
// two lines and then one, in full in its tooltip) until nothing is past the panel's edge.
function panelFits(el) {
  const r = el.getBoundingClientRect(), pad = 0.75;
  for (const c of el.querySelectorAll("*")) {
    if (!c.offsetWidth && !c.offsetHeight) continue;
    const b = c.getBoundingClientRect();
    if (b.bottom > r.bottom + pad || b.right > r.right + pad) return false;
  }
  return true;
}
function fitPanel(el) {
  for (const c of ["", "fit1", "fit2", "fit3"]) {
    el.classList.remove("fit1", "fit2", "fit3");
    if (c) el.classList.add(c);
    if (panelFits(el)) return;
  }
}
// a big selection: the cells shrink (40 px down to 16) until all of them fit the panel, rows and columns
function fitGrid(el, grid, n) {
  el.classList.remove("fit1", "fit2", "fit3");
  const w = grid.clientWidth || 600, h = Math.max(30, el.clientHeight - 6);
  let s = 40;
  while (s > 16 && Math.floor(w / (s + 3)) * Math.floor(h / (s + 3)) < n) s--;
  grid.style.setProperty("--mc", s + "px");
}
function renderGroups() {
  const el = $("groups");
  const parts = [];
  for (let d = 1; d <= 10; d++) {
    const n = d % 10;
    const ids = (G.groups[n] || []).filter((id) => G.ents.has(id));
    let top = null;
    if (ids.length) {
      const kinds = {};
      for (const id of ids) { const k = G.ents.get(id).kind; kinds[k] = (kinds[k] || 0) + 1; }
      top = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0][0];
    }
    const on = ids.length > 0 && ids.length === G.sel.size && ids.every((id) => G.sel.has(id));
    parts.push([n, top, ids.length, on]);
  }
  const sig = JSON.stringify(parts);
  if (sig === el.dataset.sig) return;
  el.dataset.sig = sig;
  el.innerHTML = "";
  for (const [n, top, cnt, on] of parts) {
    const b = document.createElement("div"); b.className = "grp" + (on ? " on" : "") + (cnt ? "" : " empty");
    b.title = cnt ? "Group " + n + " (click to select, right-click to replace with selection)" : "Empty group " + n + ": click to put the current selection here";
    b.innerHTML = `<span>${n}</span>`;
    if (top) { const c = document.createElement("canvas"); c.width = c.height = 48; c.getContext("2d").drawImage(R.icon(top, myColor(G.me)), 0, 0); b.appendChild(c); b.insertAdjacentHTML("beforeend", `<span>${cnt}</span>`); }
    b.onclick = () => { if (cnt) setSel((G.groups[n] || []).filter((id) => G.ents.has(id))); else if (G.sel.size) setGroup(n); };
    b.oncontextmenu = (ev) => { ev.preventDefault(); if (G.sel.size) setGroup(n); };
    el.appendChild(b);
  }
}
// online games: a small lamp for the connection (good / laggy / reconnecting, details in its tooltip), and the full
// technical read-out only for testing: ?netdebug in the address, or F9 (a play-test found the read-out, then on for
// every guest, looked like a debugging overlay left in the game)
function renderNet() {
  const el = $("netInfo");
  if (G.netInfo === undefined) G.netInfo = /[?&]netdebug\b/.test(location.search);
  let txt = "";
  if (ws && ws.remote && ws.stats) { const s0 = ws.stats(); G.predLag = ((s0.rtt || 450) + s0.buffer) / 1000; }
  renderNetLamp();
  if (G.netInfo && ws && ws.remote && ws.stats) {
    const s = ws.stats();
    txt = `Online (${s.direct ? "direct link" : "via claude.ai"}) · orders reach the host in ${s.rtt || "?"} ms (round trip) · ${s.ups} updates/s · smoothing ${s.buffer} ms · freezes (>300 ms) in the last 30 s: ${s.stalls}, worst ${s.worst} ms · link: ${s.rtc}`;
  } else if (G.netInfo && typeof NET !== "undefined" && NET.hostStats()) {
    const s = NET.hostStats();
    txt = `Hosting ${s.guests} guest${s.guests === 1 ? "" : "s"} (${s.direct} on a direct link: ${s.rtc}) · ${s.ups} updates/s · ${s.kb} KB per update over ${s.lanes} lane${s.lanes === 1 ? "" : "s"}`;
  }
  el.classList.toggle("hidden", !txt);
  el.textContent = txt;
}
function renderNetLamp() {
  const el = $("netLamp");
  if (!el) return;
  let st = null, tip = "";
  const waiting = !!G.netWait;                                 // the game is held for a player who fell behind (NETX.lag)
  if (ws && ws.remote && ws.stats) {
    const s = ws.stats();
    if (s.rtc !== "connected" || ws.closed) { st = "down"; tip = "The link to the host is down: reconnecting…"; }
    else {
      // what a player feels: in a lockstep game an order is carried out after the input delay (s.buffer, ms), which
      // grows with the round trip; at 4 ticks (133 ms) on a good link
      const feel = s.lockstep ? s.buffer : s.rtt || 0;
      const lag = waiting || feel > 280 || (s.rtt || 0) > 350 || s.stalls >= 3 || s.worst > 800;
      st = lag ? "lag" : "ok";
      tip = `${lag ? "Laggy" : "Connected"}: orders are carried out ${feel} ms after you give them (round trip ${s.rtt || "?"} ms)` + (s.stalls ? `, ${s.stalls} freeze${s.stalls === 1 ? "" : "s"} in the last 30 s` : "");
    }
  } else if (typeof NET !== "undefined" && NET.hostStats && NET.hostStats()) {
    const s = NET.hostStats();
    if (s.guests > 0 || waiting) {
      st = waiting ? "lag" : "ok";
      tip = waiting ? "Waiting for a player whose game has fallen behind" : `Hosting ${s.guests} guest${s.guests === 1 ? "" : "s"}: all connected`;
    }
  }
  const label = { ok: "Online", lag: waiting ? "Waiting" : "Laggy", down: "Reconnecting" }[st] || "";
  const key = st + label + tip;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.classList.toggle("hidden", !st);
  el.classList.toggle("lag", st === "lag");
  el.classList.toggle("down", st === "down");
  el.querySelector("span").textContent = label;
  el.title = tip + " (F9: details)";
}
function renderTop() {
  renderNet();
  const p = G.pl && G.pl[G.me];
  if (!p) return;
  $("rCoal").textContent = p.coal;
  $("rAether").textContent = p.aether;
  $("rSupply").textContent = p.used + "/" + p.cap;
  $("rSupply").parentElement.classList.toggle("warn", p.used >= p.cap && p.cap < 200);
  $("rSupply").parentElement.style.setProperty("--f", p.cap ? Math.min(1, p.used / p.cap).toFixed(3) : 0);     // hud: the supply gauge
  // hud: the console's idle lamp (lit while a finished production building of ours has nothing queued), the supply
  // dial (in the red when supply is used up), and the deck lowered out of the way while nothing is selected
  if (typeof HUDFRAME !== "undefined") {
    let idle = false;
    for (const e of G.ents.values()) {
      if (e.owner !== G.me || !e.isBld || !e.extra || e.extra.p !== undefined) continue;
      const b = D.buildings[e.kind];
      if (b && b.trains && b.trains.length && !(e.extra.q && e.extra.q.length)) { idle = true; break; }
    }
    HUDFRAME.setState({ idle, capped: p.used >= p.cap && p.cap < 200, empty: !selected().length });
  }
  const s = G.overSecs != null ? G.overSecs : Math.floor(G.tick / (G.hz || 30));
  $("clock").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
// A line already on screen is not stacked again: the same text arriving while it shows (two buildings grown on the
// same tick, a refusal the page and the simulation both report, a warning repeated) refreshes that banner and counts
// it ("x2") instead. Returns false for such a repeat, so its sound is not played twice either.
function showMsg(text, cls) {
  const box = $("msgs");
  for (const o of box.children) {
    if (o._text !== text || o._gone) continue;
    o._n = (o._n || 1) + 1; o.textContent = text + "  \u00d7" + o._n;
    clearTimeout(o._timer); o._timer = msgFade(o);
    return false;
  }
  const d = document.createElement("div"); d.textContent = text; d._text = text; if (cls) d.className = cls;
  box.appendChild(d);
  while (box.children.length > 3) box.firstChild.remove();
  d._timer = msgFade(d);
  return true;
}
function msgFade(d) { return setTimeout(() => { d._gone = true; d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 3200); }

// =====================================================================================
// Rendering
// =====================================================================================
let lastFrame = performance.now(), uiTimer = 0;
let loopRunning = false;
// Wisp Mark: a pale blue eye hovering over a marked unit, seen by everyone who can see the unit
function markGlyph(e, t) {
  const y = e.y - unitTop(e) - 12 + Math.sin(t * 3 + e.id) * 2;
  R.circle(ctx, e.x, y, 9, "rgba(140,200,255,.18)");
  R.ellipse(ctx, e.x, y, 7, 4, "rgba(225,240,255,.85)", "rgba(80,130,200,.9)", 1);
  R.circle(ctx, e.x, y, 2.4, "#3a7ad0");
  R.ellipse(ctx, e.x, e.y + 2, e.r + 5, (e.r + 5) * 0.72, null, `rgba(150,210,255,${0.45 + 0.25 * Math.sin(t * 5)})`, 1.2);
}
// Tenement aura rings: a ring for every one of your Tenements filled a built-up base with overlapping circles, so
// they show only while a Tenement is being placed (all of yours, faint, to see where the new one's reach falls) or
// for a selected Tenement (when at most three are selected: a whole row selected would be the carpet again). The
// ring is thin and faint; the one being placed is drawn a little clearer (auraRing's hl). Shared by the 3D overlay.
function auraShown(e) {
  if (G.mode && G.mode.type === "build" && D.buildings[G.mode.kind] && D.buildings[G.mode.kind].aura) return true;
  if (!G.sel.has(e.id)) return false;
  let n = 0;
  for (const id of G.sel) { const o = G.ents.get(id); if (o && o.isBld && D.buildings[o.kind] && D.buildings[o.kind].aura && ++n > 3) return false; }
  return true;
}
// a Tenement's reach: a soft ring round it (hl: the one being placed, brighter, with a pulsing edge)
const auraGrads = new Map();
function auraRing(x, y, rr, hl, t) {
  // the soft fill (and the faint dashed ring) is a sprite made once per radius, look and scale, drawn at whole device
  // pixels: filling a gradient disc this size cost a millisecond or two a frame per Tenement
  const K = ctx.getTransform().a, key = rr + (hl ? "h" : "") + K;
  let sp = auraGrads.get(key);
  if (!sp) {
    const n = Math.ceil(rr * K) + 2, cv = document.createElement("canvas"); cv.width = cv.height = 2 * n;
    const g = cv.getContext("2d"); g.setTransform(K, 0, 0, K, n, n);
    const gr = g.createRadialGradient(0, 0, rr * (hl ? 0.35 : 0.55), 0, 0, rr);
    if (hl) { gr.addColorStop(0, "rgba(236,208,138,0)"); gr.addColorStop(0.8, "rgba(236,208,138,.13)"); gr.addColorStop(1, "rgba(236,208,138,.24)"); }
    else { gr.addColorStop(0, "rgba(236,208,138,0)"); gr.addColorStop(0.85, "rgba(236,208,138,.07)"); gr.addColorStop(1, "rgba(236,208,138,0)"); }
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr, 0, R.TAU); g.fill();
    if (!hl) { g.setLineDash([3, 9]); g.strokeStyle = "rgba(236,208,138,.22)"; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, rr, 0, R.TAU); g.stroke(); }
    if (auraGrads.size > 24) auraGrads.clear();
    auraGrads.set(key, sp = { cv, n });
  }
  const m = ctx.getTransform();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(sp.cv, Math.round(x * m.a + m.e) - sp.n, Math.round(y * m.d + m.f) - sp.n);
  ctx.restore();
  if (hl) {
    ctx.strokeStyle = `rgba(250,222,150,${0.62 + 0.18 * Math.sin(t * 3)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, R.TAU); ctx.stroke();
  }
}
// selection colours: your own green, an ally's blue, everyone else's red
function selCol(e) { return e.owner === G.me ? "#7dff6a" : isFriend(e.owner) ? "#6cf" : "#ff5a4a"; }
// a selected building: bright corner brackets round its footprint on the ground, over a soft dark edge
function selFootprint(e, col, t) {
  const x0 = e.ox * T - 3, y0 = e.oy * T - 3, w = e.w * T + 6, h = e.h * T + 6, L = Math.min(18, w * 0.28);
  ctx.save();
  ctx.lineCap = "round";
  for (const [lw, c] of [[4, "rgba(0,0,0,.5)"], [2, col]]) {
    ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) {
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, w, h);
  ctx.restore();
}
// a unit that just lost health flashes bright for a moment: the same drawing again, added on top of itself
// (only while the flash lasts, so a big fight costs a few extra draws, not double)
function hitFlash(e, col, now, t) {
  const f = e.hitT ? (now - e.hitT) / 130 : 1;
  if (f >= 1 || f < 0 || D.units[e.kind].boss) return;          // (a boss's art needs its state handed over again)
  if ((G.flashN = (G.flashN || 0) + 1) > 24) return;              // a budget per frame for huge battles
  const a = ctx.globalAlpha, op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a * 0.55 * (1 - f);
  R.unit(ctx, e.kind, col, e.anim + e.id, e.fl, t + e.id * 0.37, e.turret != null ? e.turret - e.face : 0);
  ctx.globalCompositeOperation = op; ctx.globalAlpha = a;
}
// Health bars, by default, only where they tell something (the owner's choice after a big fight drew a lattice of
// bars): a unit's bar shows while it is hurt, selected (in a selection of 20 or fewer) or under the cursor, or for
// everything while Alt is held; once healed to full it stays a moment, then fades. A building's bar shows while it is
// hurt, selected, hovered or going up, as before. Settings (and the in-game menu) can switch to "All always" or to the old rule for everyone. (The key is
// ba.hpbars: the old ba.bars had "all" saved by every visit to the menu's settings, so the new default would never
// have reached anyone.) showBar returns the bar's opacity, 0 for none.
// Three choices, ba.hpbars = "enemy" (the default: enemy units' bars always, ours and our allies' as above), "all" or
// "sel" (only hurt, selected or hovered, the choice made before). The old default was stored as "hurt": it reads as
// the new default.
const BARS = { MODES: ["enemy", "all", "sel"], LABEL: { enemy: "Enemies always, mine when hurt", all: "All always", sel: "Only when hurt or selected" },
  mode: (() => { try { const v = localStorage.getItem("ba.hpbars"); return v === "all" || v === "sel" ? v : "enemy"; } catch (e) { return "enemy"; } })() };
const BAR_HOLD = 1500, BAR_FADE = 700;         // ms a unit's bar stays after it is healed to full, then fades out
function showBar(e) {
  if (BARS.mode === "all" || G.hover === e || G.keys.Alt) return 1;
  if (BARS.mode === "enemy" && !e.isBld && e.owner >= 0 && e.owner !== G.me && !isAlly(e.owner) && !e.isRes) return 1;
  if (e.isBld) return e.hp < e.maxhp || G.sel.has(e.id) || (e.extra && e.extra.p !== undefined) ? 1 : 0;
  const now = performance.now();
  if (e.hp < e.maxhp) { e._hurtT = now; return 1; }
  if (G.sel.has(e.id) && G.sel.size <= 20) return 1;
  if (!e._hurtT) return 0;
  const a = 1 - (now - e._hurtT - BAR_HOLD) / BAR_FADE;
  return a >= 1 ? 1 : a > 0 ? a : 0;
}
// a unit's bar height: thin (2 px; 3 for big units), so a crowd of them is a light hatching, not a lattice; buildings 4
function barH(e) { return e.isBld ? 4 : e.r > 0.65 * T ? 3 : 2; }
// a range ring on the ground: a soft fill fading to a dashed rim
function rangeRing(x, y, r, rgb, a) {
  ctx.save();
  ctx.fillStyle = `rgba(${rgb},${0.05 * a})`; ctx.beginPath(); ctx.arc(x, y, r, 0, R.TAU); ctx.fill();
  ctx.setLineDash([7, 5]); ctx.lineDashOffset = -performance.now() / 120;
  ctx.strokeStyle = `rgba(${rgb},${0.6 * a})`; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}
// ---- the bodies of buildings and units, shared by the top-down drawing and the oblique view's depth-sorted pass
// (oblique/view.js). A kind with oblique art is drawn by OV in the oblique view; every other kind keeps its top-down
// art (render.js, buildings/*.js), so the oblique view works before all the art is there.
function drawBld(e, now, t, dt) {
  const obArt = OV.on && OV.hasBld(e.kind);
  const s = e.w * T, col = e.neutral ? (e.extra && e.extra.ctrl != null ? myColor(e.extra.ctrl) : "#8a8a8a") : myColor(e.owner);
  ctx.save(); ctx.translate(e.ox * T, e.oy * T);
  const cons = e.extra && e.extra.p !== undefined;
  if (cons && now > (e.hamT || 0) && entVisible(e)) { e.hamT = now + 350 + Math.random() * 900; sfxAt(D.buildings[e.kind].faction === "court" ? "build_court" : "build_concord", e.x, e.y); }   // hammering / growing
  if (cons && obArt) {
    ctx.restore();
    const r = OV.drawBuilding(ctx, e, col, now, { cons: e.extra.p / 100 });
    if (r) { e._box = r[0]; return; }
    // (its oblique sprite still being baked off the page: the top-down construction for the moment)
    ctx.save(); ctx.translate(e.ox * T, e.oy * T);
    e._box = [e.ox * T - s * 0.32, e.oy * T - s * 0.9, (e.ox + e.w) * T + s * 0.55, (e.oy + e.h) * T + s * 0.22];
  }
  if (cons) {
    const p = e.extra.p / 100;
    ctx.save(); ctx.beginPath(); ctx.rect(-60, s - (s * 2.2) * p, s + 120, (s * 2.2) * p + 10); ctx.clip();
    R.building(ctx, e.kind, col, s, t, { face: e.face, fl: e.fl });
    ctx.restore();
    ctx.globalAlpha = 0.25; R.building(ctx, e.kind, col, s, 0, { face: 0, fl: 0 }); ctx.globalAlpha = 1;
    if (D.buildings[e.kind].faction !== "court") R.scaffold(ctx, s, p);
    else for (let i = 0; i < 3; i++) R.circle(ctx, s * (0.2 + 0.3 * i), s - 6 - Math.sin(t * 3 + i) * 3, 3, "rgba(170,240,150,.7)");
  } else {
    if (e.fl & (1 << 16)) ctx.globalAlpha = e.owner === G.me ? 0.5 : 0.35 + 0.2 * Math.sin(t * 8);
    R.setShotAge(OV.shotAgeOf(e, performance.now())); bossDraw(e);
    // fl 64 = producing / researching (not while paused for supply): each building shows its own working cue;
    // qk / qp: what it is making and how far along; wl: a temporary building's remaining life (Thornwall grows / withers)
    let wq = e.extra && e.extra.q && !e.extra.qw ? e.extra.q[0] : null;
    // a refit in progress (the conversion at the front of its queue: a Foundry into a Heavy Foundry): drawn as the
    // new building going up in the old one's place (refitTopDown here, OV's drawRefit in the oblique view)
    const cvt = D.buildings[e.kind] && D.buildings[e.kind].convert, rf = wq && cvt && wq[0] === cvt.to ? { to: cvt.to, p: wq[1] / 100 } : null;
    // an upgrade under way (research, an addon, or a conversion the oblique art has no refit drawing of): upgradeFx
    const q0 = e.extra && e.extra.q && !e.extra.qw ? e.extra.q[0] : null;
    const up = q0 && isAlly(e.owner) && (D.upgrades[q0[0]] || q0[0] === e.kind || (rf && OV.on && OV.hasBld(e.kind) && !(OB.BUILDINGS[rf.to] && OB.BUILDINGS[rf.to].refitBody))) ? q0 : null;
    if (rf) wq = null;                                  // (not a unit on the assembly floor)
    // (oblique art whose sprite is still being baked off the page: the top-down art for the moment)
    let em = obArt ? obBuilding(e, col, now, wq, rf) : null;
    const flat = !em;
    if (OV.on && flat) e._box = [e.ox * T - s * 0.32, e.oy * T - s * 0.9, (e.ox + e.w) * T + s * 0.55, (e.oy + e.h) * T + s * 0.22];   // (top-down art: buildings/kit.js PAD)
    if (flat) em = R.building(ctx, e.kind, col, s, t + e.id, { face: e.face, fl: (e.fl & ~(rf ? 64 : 0)) | (wq ? 64 : 0), ch: e.extra && e.extra.ch, cc: e.extra && e.extra.cc, dry: e.extra && e.extra.dry,
      cp: e.extra && e.extra.cp, cc2: e.extra && e.extra.cpp != null ? myColor(e.extra.cpp) : undefined, qk: wq ? wq[0] : undefined, qp: wq ? wq[1] : 0, wl: e.extra && e.extra.wl,
      sa: e.fireT ? (performance.now() - e.fireT) / 1000 : 99, boss: e.extra,
        pg: e.kind === "gantry" && G.coop && G.coop.st ? (G.coop.st.col != null ? 2 : G.coop.st.pg / 1000) : undefined });
    R.setShotAge(99);
    if (rf && flat) refitTopDown(e, col, s, t, dt, rf);
    if (rf) refitWork(e, rf, now);
    ctx.globalAlpha = 1;
    for (const [px, py, inten, kind] of em) {
      if (kind === "spark" || kind === "ember") { if (Math.random() < inten * dt * 5) sparks(e.ox * T + px, e.oy * T + py, kind === "ember" ? 1 : 2, kind === "ember" ? "255,140,60" : "255,225,170"); }
      else if (kind === "hurtsmoke") { if (Math.random() < inten * dt * 5) hurtSmoke(e.ox * T + px, e.oy * T + py, inten); }
      else if (inten < 0) { if (Math.random() < -inten * dt * 30) steam(e.ox * T + px, e.oy * T + py); }
      else if (Math.random() < inten * dt * 5) smoke(e.ox * T + px, e.oy * T + py, 5 * inten + 2, inten > 0.9, 4, -14);
    }
    if (up && !(rf && flat)) upgradeFx(e, s, t, up[1] / 100);
    if (!(!flat && OB.BUILDINGS[e.kind].dmgArt)) bldDamage(e, s, dt);      // (oblique art that draws its own damage: README)
  }
  ctx.restore();
}
// a refit, top-down (ctx at the building's corner): the new building rises inside the old from the ground up, as a
// building does while it is built, inside a timber scaffold (Concord) or a ring of motes (Court) that goes at the
// end, with welding flashes and sparks at the rising edge
function refitTopDown(e, col, s, t, dt, rf) {
  const p = Math.max(0, Math.min(1, rf.p)), h = s * 2.2 * Math.max(0.03, p), court = D.buildings[rf.to].faction === "court";
  ctx.save(); ctx.beginPath(); ctx.rect(-60, s - h, s + 120, h + 10); ctx.clip();
  R.building(ctx, rf.to, col, s, t + e.id, { face: e.face, fl: 0 });
  ctx.restore();
  if (court) { for (let i = 0; i < 4; i++) R.circle(ctx, s * (0.15 + 0.23 * i), s - h * 0.4 - Math.sin(t * 3 + i) * 3, 3, "rgba(170,240,150,.7)"); return; }
  if (p < 0.95) { ctx.globalAlpha = Math.min(1, (0.95 - p) * 12); R.scaffold(ctx, s, Math.min(1, p * 1.2 + 0.15)); ctx.globalAlpha = 1; }
  if (p < 0.95 && Math.random() < dt * 6 && entVisible(e)) {
    const x = e.ox * T + s * (0.15 + Math.random() * 0.7), y = e.oy * T + s - Math.min(h, s * 0.95) * (0.3 + Math.random() * 0.7);
    sparks(x, y, 3, "200,225,255"); LIGHT.add(x, y, y + 8, 30, "#b0d0ff", 0.6);
  }
}
// a building working on an upgrade (research, an addon, a conversion without refit art of its own), both views, on
// its roof (ctx at its corner; p: how far along). Concord: a pair of brass gears turning over a furnace glow that
// breathes with the work, a puff of steam at every turn of the big gear. Court: a ring of glyphs lighting in turn
// round a heart of green light, motes drifting up from it. A thin arc round it fills as the work goes on. Kept small
// and soft so a base full of research stays calm; only the owner and allies see it (it gives the research away).
function upgradeFx(e, s, t, p) {
  const court = D.buildings[e.kind].faction === "court", x = s / 2, r = Math.max(6.5, Math.min(10, s * 0.1));
  const y = OV.on ? Math.min(s * 0.3, -bldOver(e) + 10 + r) : s * 0.3, wx = e.ox * T + x, wy = e.oy * T + y;
  const br = 0.5 + 0.5 * Math.sin(t * R.TAU * 0.7), vis = entVisible(e);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.3);
  g.addColorStop(0, court ? `rgba(170,255,150,${0.36 + 0.2 * br})` : `rgba(255,150,50,${0.3 + 0.2 * br})`);
  g.addColorStop(1, court ? "rgba(120,220,120,0)" : "rgba(255,110,30,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.3, 0, R.TAU); ctx.fill();
  if (court) {
    for (let i = 0; i < 6; i++) {                                     // the glyphs, lit in turn
      const a = t * 0.6 + i * R.TAU / 6, gx = x + Math.cos(a) * r * 1.45, gy = y + Math.sin(a) * r * 0.8, k = Math.max(0, Math.sin(t * 3.2 - i * 1.05));
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(a + i);
      ctx.strokeStyle = `rgba(215,255,180,${0.45 + 0.55 * k})`; ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(0, -2.2); ctx.lineTo(0, 2.2); ctx.moveTo(-1.5, -1 + (i % 3)); ctx.lineTo(1.5, -0.2 - (i % 2)); ctx.stroke();
      ctx.restore();
    }
    for (let j = 0; j < 5; j++) {                                     // motes drifting up
      const u = (t * 0.45 + j / 5) % 1, mx = x + Math.sin(j * 2.1 + t * 1.3) * r * 0.9, my = y + r * 0.4 - u * r * 3;
      R.circle(ctx, mx, my, 1.3, `rgba(220,255,190,${Math.sin(u * Math.PI) * 0.9})`);
    }
    R.circle(ctx, x, y, 2.4 + br * 0.9, "rgba(235,255,210,.95)");
  }
  ctx.restore();
  if (!court) {
    R.gear(ctx, x - r * 0.3, y, r, 10, t * 1.4, "#c8a040", "#5a3c14");
    R.gear(ctx, x + r * 0.95, y - r * 0.5, r * 0.62, 7, -t * 1.4 * 10 / 7 + 0.25, "#dcc070", "#5a3c14");
    if (vis && t > (e._upT || 0)) { e._upT = t + R.TAU / 1.4 / 2; steam(wx - r * 0.3, wy - r * 0.9); }   // a puff every half turn
  }
  // how far along: a thin arc round it
  ctx.strokeStyle = court ? "rgba(200,255,170,.85)" : "rgba(255,225,150,.9)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.9, court ? r * 1.15 : r * 1.9 * (OV.on ? 0.8 : 1), 0, -Math.PI / 2, -Math.PI / 2 + R.TAU * Math.max(0.02, p)); ctx.stroke();
  if (vis) LIGHT.add(wx, wy, wy + 10, 46, court ? "#a8ffa0" : "#ffa040", 0.35 + 0.25 * br);
}
// a refit's work sounds while it goes on (both views), as a building's hammering while it is built
function refitWork(e, rf, now) {
  if (now > (e.hamT || 0) && entVisible(e)) { e.hamT = now + 500 + Math.random() * 1100; sfxAt(D.buildings[rf.to].faction === "court" ? "build_court" : "build_concord", e.x, e.y); }
}
// a building finished (onSnap: its construction progress gone), in both views: a Concord building's scaffold is struck
// all at once, so a puff of dust round its foot and planks and poles dropping off where the scaffold stood
function consDone(e) {
  if (!D.buildings[e.kind] || D.buildings[e.kind].faction !== "concord" || e.kind === "mine" || !entVisible(e)) return;
  const s = e.w * T, x0 = e.ox * T, y1 = (e.oy + e.h) * T, up = OV.on ? s * 0.75 : s * 0.35;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * R.TAU, x = e.x + Math.cos(a) * s * 0.55, y = e.y + Math.sin(a) * s * 0.42 + (OV.on ? s * 0.1 : 0);
    addP({ type: "smoke", x, y, vx: Math.cos(a) * 22, vy: Math.sin(a) * 14 - 4, life: 0, max: 1.1 + Math.random() * 0.6, r: 3.5 + Math.random() * 2.5, gr: 12, col: [176, 156, 122], a: 0.5 });
  }
  for (let i = 0; i < 14; i++) {
    const x = x0 + s * (0.05 + Math.random() * 0.9), y = y1 - Math.random() * 4;
    addP({ type: "debris", x, y, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 10, z: up * (0.3 + Math.random() * 0.7), vz: 10 + Math.random() * 30, life: 0, max: 1.3,
      r: 1.4 + Math.random() * 1.2, col: Math.random() < 0.6 ? "#a07a48" : "#5a3e22", spin: Math.random() * 6 });
  }
}
// its last moment, in both views: the kind has changed (onSnap) and the new part stands, with a burst of steam,
// sparks and dust round it and a flash of light
function refitDone(e) {
  if (!entVisible(e)) return;
  const s = e.w * T, x0 = e.ox * T, y0 = e.oy * T - (OV.on ? s * 0.25 : 0);
  for (let i = 0; i < 14; i++) steam(x0 + s * (0.2 + Math.random() * 0.75), y0 + s * (0.2 + Math.random() * 0.7));
  for (let i = 0; i < 4; i++) sparks(x0 + s * (0.3 + Math.random() * 0.6), y0 + s * (0.3 + Math.random() * 0.6), 6, "255,220,150");
  for (let i = 0; i < 5; i++) smoke(x0 + s * Math.random(), e.oy * T + s * (0.6 + Math.random() * 0.4), 7, false, (Math.random() - 0.5) * 20, -10);
  LIGHT.flash(e.x, e.y, e.y + s / 2, s * 1.2, "#ffd8a0", 0.8, 600);
  sfxAt(D.buildings[e.kind].faction === "court" ? "morph" : "build_concord", e.x, e.y);
}
// an oblique building drawn by OV: its live overlays' emitters come back as [x, y, intensity] relative to its corner
function obBuilding(e, col, now, wq, rf) {
  ctx.restore();
  if (e.fl & (1 << 16)) ctx.globalAlpha = e.owner === G.me ? 0.5 : 0.35 + 0.2 * Math.sin(now / 1000 * 8);
  const r = OV.drawBuilding(ctx, e, col, now, { work: !!wq || !!(e.fl & 64), refit: rf });
  ctx.save(); ctx.translate(e.ox * T, e.oy * T);
  if (!r) return null;                                  // (not baked yet: drawBld draws the top-down art)
  const [box, em] = r;
  e._box = box;
  // (sparks and embers fly as sparks, not puffs of smoke: [x, y, intensity, kind])
  return em.map(([x, y, kind, n]) => [x - e.ox * T, y - e.oy * T, kind === "steam" ? -(n || 0.6) : (n || 0.6), kind]);
}
// damage: soot on the walls below two-thirds health, a smoking fire below half, a blaze below a quarter (in the
// oblique view the fires sit on the front wall, which is where the eye looks for them)
// How whole a building is (0..1). A site is given a tenth of its health when placed and the rest as it is built, so it
// is measured against the health it would have had nobody hurt it: an untouched site shows no damage, an attacked one
// does (view3d/health.js does the same for the 3D view; progress is rounded to a percent, hence the 0.6 of slack).
function bldWhole(e) {
  if (!e.maxhp) return 1;
  const p = e.extra && e.extra.p != null && e.extra.p < 100 ? e.extra.p : null;
  return Math.max(0, Math.min(1, e.hp / (p == null ? e.maxhp : e.maxhp * (0.1 + 0.9 * Math.max(0, p - 0.6) / 100))));
}
function bldDamage(e, s, dt) {
  // damage: soot on the walls below two-thirds health, a smoking fire below half, a blaze below a quarter;
  // the burning spots are fixed per building so the fire sits somewhere instead of wandering over it
  const hf = bldWhole(e);
  if (hf < 0.66 && !e.neutral && e.kind !== "mine") {
    const n = hf < 0.25 ? 3 : hf < 0.45 ? 2 : 1, sp = R.scorchSprite(e.id);
    ctx.globalAlpha = Math.min(0.85, (0.66 - hf) * 2.2);
    for (let i = 0; i < n; i++) {
      const fx = s * (0.25 + 0.5 * ((e.id * 0.37 + i * 0.41) % 1)), fy = s * (0.35 + 0.4 * ((e.id * 0.61 + i * 0.29) % 1)), rr = s * 0.22;
      ctx.drawImage(sp, fx - rr, fy - rr, rr * 2, rr * 1.6);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < n; i++) {
      const fx = e.ox * T + s * (0.25 + 0.5 * ((e.id * 0.37 + i * 0.41) % 1)), fy = e.oy * T + s * (0.35 + 0.4 * ((e.id * 0.61 + i * 0.29) % 1)) - (OV.on ? bldOver(e) * 0.5 : 0);
      // (kept light: a thin thread of smoke and a small fire, more of them the worse it is, not a pall over the base)
      if (Math.random() < dt * (hf < 0.25 ? 2.6 : hf < 0.5 ? 2 : 1.1)) hurtSmoke(fx, fy - 6, hf < 0.25 ? 0.55 : hf < 0.5 ? 0.4 : 0.25);
      if (hf < 0.5 && Math.random() < dt * (hf < 0.25 ? 4.5 : 2)) addP({ type: "fire", x: fx + (Math.random() - 0.5) * 4, y: fy - 4, vx: (Math.random() - 0.5) * 5, vy: -18, life: 0, max: 0.3 + Math.random() * 0.2, r: hf < 0.25 ? 2.4 : 1.8 });
      if (hf < 0.5) LIGHT.add(fx, fy - 6, fy + 6, hf < 0.25 ? 46 : 34, "#ff9a40", (hf < 0.25 ? 0.7 : 0.5) * (0.85 + 0.15 * Math.sin(performance.now() / 70 + i * 2)));   // (dusk and night: the fire lights the walls round it)
    }
  }
}
// how far a building rises above its footprint's back edge on screen (map px at zoom 1): what its labels, bars and
// pick box clear in the oblique view
function bldOver(e) {
  if (!OV.on) return 0;
  // (oblique art: from the top of what it drew, its opaque pixels, so a bar sits just clear of every roof; the sprite's
  // box has room above the art and differs from kind to kind)
  const top = OV.hasBld(e.kind) && e._obT ? OV.bldTop(e) : null;
  if (top != null) return Math.max(0, e.oy * T - top);
  if (e._box) return Math.max(0, e.oy * T - e._box[1] - 8);
  return e.w * T * (OV.hasBld(e.kind) ? 0.9 : 0.75);
}
// the worker-count tag over a hall: workers on coal and on aether against how many saturate each, centred on cx, cy
// (screen or map px of the current transform). The resource marks are drawn as shapes of a known width: as text
// glyphs (U+2B22, U+25C6) they came from whatever fallback font the system had, drawn wider than measured, and the
// coal mark covered the first digit. Also used by the 3D view's overlay (view3d/overlay.js).
function satTag(ctx, cx, cy, sat) {
  const parts = [];
  if (sat[1]) parts.push([0, sat[0], sat[1], "#e6e0d4"]);
  if (sat[3]) parts.push([1, sat[2], sat[3], "#8ff"]);
  if (!parts.length) return;
  ctx.save();
  ctx.font = "bold 12px Cinzel, serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  const IW = 11, GAP = 4, SEP = 10;            // the mark's width, mark to digits, between the two counts
  const items = parts.map(([ic, n, full, c]) => { const txt = n + "/" + full; return { ic, txt, c, st: n > full ? "#ffb060" : n === full ? "#9f9" : "#fff", w: IW + GAP + ctx.measureText(txt).width }; });
  const w = items.reduce((a, it) => a + it.w, 0) + SEP * (items.length - 1);
  let x = Math.round(cx - w / 2); const y = Math.round(cy);
  R.rrect(ctx, x - 6, y - 9, w + 12, 18, 5, "rgba(15,12,8,.72)", "rgba(236,208,138,.5)", 1);
  for (const it of items) {
    const mx = x + IW / 2;
    ctx.beginPath();
    if (it.ic === 0) for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; ctx[k ? "lineTo" : "moveTo"](mx + Math.cos(a) * 5.4, y + Math.sin(a) * 5.4); }   // a coal lump: a hexagon
    else { ctx.moveTo(mx, y - 5.6); ctx.lineTo(mx + 4.6, y); ctx.lineTo(mx, y + 5.6); ctx.lineTo(mx - 4.6, y); }                                                     // aether: a crystal
    ctx.closePath(); ctx.fillStyle = it.c; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.stroke();
    ctx.fillStyle = it.st; ctx.fillText(it.txt, x + IW + GAP, y + 0.5);
    x += it.w + SEP;
  }
  ctx.restore();
}
// a hall's counts for its tag (null for none). A Heart Grove without its Coal Roots has no coal count: its Sprigs
// cannot bring coal there yet, and the "0/12" it showed read as if workers at the seams were not being counted.
function hallSat(e) {
  const sat = e.owner === G.me && e.extra && e.extra.sat;
  if (!sat) return null;
  const d = D.buildings[e.kind];
  return d && d.addon && !(e.fl & (1 << 20)) ? [0, 0, sat[2], sat[3]] : sat;
}
function satLabels(blds) {
  for (const e of blds) {
    const sat = hallSat(e);
    if (!sat || (!sat[1] && !sat[3])) continue;
    satTag(ctx, e.x, e.oy * T - (OV.on ? bldOver(e) + 24 : 34), sat);           // (clear of the health bar over the roof)
  }
}
// a unit's body (top-down art, or the oblique sprite), with its cloak shimmer and hit flash; to: the context (the
// oblique view's silhouettes draw it into a scratch canvas)
function drawUnitBody(ctx, e, col, now, t, flash) {
  if (OV.on && OV.hasUnit(e.kind)) {
    if (e.ab) { bossDraw(e); if (R.setBoss) R.setBoss(null); }   // (a boss's flight phase: e.alt, its height)
    if (e.fl & (1 << 16)) ctx.globalAlpha = e.owner === G.me ? 0.4 : 0.3 + 0.2 * Math.sin(t * 9 + e.id);
    if ((e.fl & (1 << 19)) && e.owner === G.me && !D.units[e.kind].mites) ctx.globalAlpha = 0.55;
    const b = OV.drawUnit(ctx, e, col, now);
    if (flash && e.hitT && now - e.hitT < 130 && (G.flashN = (G.flashN || 0) + 1) <= 24) {
      const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= 0.4 * (1 - (now - e.hitT) / 130);
      OV.drawUnit(ctx, e, col, now); ctx.globalCompositeOperation = op;
    }
    ctx.globalAlpha = 1;
    return b;
  }
  const ly = OV.lift(e);
  if (ly) { ctx.save(); ctx.translate(0, -ly); }
  ctx.save(); ctx.translate(e.x, e.y); ctx.scale(1, R.TILT); ctx.rotate(e.face);      // (seen at the same slant as the buildings)
  const sc = R.unitScale(e.kind);
  ctx.scale(sc, sc);
  if (e.fl & (1 << 16)) {
    ctx.globalAlpha = e.owner === G.me ? 0.4 : 0.3 + 0.2 * Math.sin(t * 9 + e.id);
    ctx.translate(Math.sin(t * 13 + e.id) * 0.8, 0);
  }
  if ((e.fl & (1 << 19)) && e.owner === G.me && !D.units[e.kind].mites) ctx.globalAlpha = 0.55;      // your own decoys look ghostly (only to you)
  R.setShotAge(OV.shotAgeOf(e, performance.now())); bossDraw(e);
  if (e.kind === "behemoth") R.setRiderAge(e.riderT ? (performance.now() - e.riderT) / 1000 : 99);
  R.unit(ctx, e.kind, col, e.anim + e.id, e.fl, t + e.id * 0.37, e.turret != null ? e.turret - e.face : 0);
  if (flash) hitFlash(e, col, now, t);
  R.setShotAge(99);
  ctx.restore();
  if (ly) ctx.restore();
  ctx.globalAlpha = 1;
  return null;
}
// what is drawn over a ground unit after its body: marks, status glyphs, its ward, exhaust and sparks
function unitAfter(e, t, now, dt) {
  if (e.markUntil > now) markGlyph(e, t);
  if (e.fl & (1 << 16)) R.ellipse(ctx, e.x, e.y, e.r * 1.4, e.r * 1.1, null, `rgba(170,220,255,${0.25 + 0.15 * Math.sin(t * 6)})`, 1);
  if (e.fl & (1 << 24)) for (let k = 0; k < 6; k++) { const a = k / 6 * R.TAU + t; R.line(ctx, e.x + Math.cos(a) * e.r * 0.4, e.y + Math.sin(a) * e.r * 0.4, e.x + Math.cos(a + 0.6) * (e.r + 5), e.y + Math.sin(a + 0.6) * (e.r + 5), "rgba(90,170,60,.9)", 2); }
  if (e.fl & (1 << 25)) R.ellipse(ctx, e.x, e.y + 3, e.r + 3, (e.r + 3) * 0.5, null, "rgba(120,200,255,.6)", 1.2);
  if (e.fl & (1 << 26)) R.circle(ctx, e.x + e.r * 0.6, e.y - e.r * 0.6, 2.5, "rgba(170,255,80,.9)");
  if (e.fl & (1 << 30)) bossWeakGlyph(e, t);
  if (e.ab && e.ab.ward && e.ab.ward[0] > 0) drawWard(e, t, now);
  // exhaust
  if ((e.kind === "walker" || e.kind === "ironclad" || e.kind === "mortar") && Math.random() < dt * ((e.fl & 1) ? 7 : 1.5)) {
    const back = e.kind === "walker" ? -5 : e.kind === "mortar" ? -14 : -16;
    smoke(e.x + Math.cos(e.face) * back, e.y + Math.sin(e.face) * back, 3.5, e.kind === "ironclad", -Math.cos(e.face) * 10, -14);
  }
  if (isWorker(e) && (e.fl & 64) && Math.random() < dt * 5) sparks(e.x + Math.cos(e.face) * 10, e.y + Math.sin(e.face) * 10, 1);
}
// a unit's top on screen above its ground point (map px at zoom 1): where its health bar and glyphs go
function unitTop(e) { return OV.on ? OV.topOf(e) : e.r * (e.air ? 1.25 : 1.05); }

// ---- the oblique view's ground layer: buildings, ground units, resources with oblique art and the trees standing
// in front of any of them, drawn back to front by the ground y of their front edge (a building's footprint front, a
// unit's feet). Units a building hides show through it as a silhouette in their owner's colour. Every drawn thing
// leaves a screen box for picking (OV.pick) in drawing order.
// an aircraft's shadow in the oblique view: thrown from its flying height along the light (OB.SHX / SHY), its own
// shape for oblique art, else an oval of its size ringed faintly in its owner's colour
function obAirShadow(e, now) {
  if (OV.hasUnit(e.kind)) { ctx.globalAlpha = 0.26; OV.drawUnitShadow(ctx, e, now); ctx.globalAlpha = 1; return; }
  const a = OV.alt(e), x = e.x + a * OB.SHX, y = e.y + a * OB.SHY * OB.S;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, OB.S); ctx.rotate(e.face);
  R.ellipse(ctx, 0, 0, e.r * 0.95, e.r * 0.8, "rgba(0,0,0,.24)", myColor(e.owner) + "80", 1.2);
  ctx.restore();
}
function bldMask(c, b, now) {
  const col = myColor(b.owner);
  if (OV.hasBld(b.kind)) { OV.drawBuilding(c, b, col, now, { mask: true }); return; }
  c.save(); c.translate(b.ox * T, b.oy * T); R.building(c, b.kind, col, b.w * T, 0, { face: b.face, fl: 0 }); c.restore();
}
let TREE_OLD = /[?&]treeredraw=old\b/.test(location.search);       // (let: dev tools compare in one frame)
function obliquePass(blds, ground, now, t, dt, vis) {
  const items = [];
  for (const e of blds) items.push([(e.oy + e.h) * T - 0.5, 0, e]);
  for (const e of ground) {
    const col = myColor(e.owner);
    // on the ground first, under every body: shadow, owner ring, selection / hover ring
    R.unitDecor(ctx, e, col, { sel: G.sel.has(e.id) ? selCol(e) : null, hover: G.hover === e, ring: !(e.fl & (1 << 16)) || e.owner === G.me });
    if (OV.hasUnit(e.kind)) { ctx.globalAlpha = e.fl & (1 << 16) ? 0.1 : 0.28; OV.drawUnitShadow(ctx, e, now); ctx.globalAlpha = 1; }   // (the sprite is solid black)
    items.push([e.y, 1, e]);
  }
  for (const e of G.ents.values()) if (e.isRes && OV.hasProp(e.kind) && vis(e.x, e.y, 60)) items.push([(e.oy + e.h) * T - 1, 2, e]);
  // the fallen, playing their death poses (then gone; the ground keeps its usual mark)
  G.dying = G.dying.filter((e) => now - e.deathT < 1600);
  for (const e of G.dying) if (vis(e.x, e.y, 60)) items.push([e.y, 4, e]);
  // trees: the terrain already shows them; one that stands in front of something drawn here (south of it, its
  // sprite over that thing's box) is drawn again over it: only the part over those boxes (tr.cl), unless zoomed in
  // far enough that the crisper redrawn part would show its edge against the terrain's copy. (A fight at a forest's
  // edge has hundreds of such trees: drawn whole, they cost more than the units.) A tree drawn again covers the trees
  // in front of it where it is drawn, so those are drawn again there too: the trees are taken north to south (a
  // tree's region is then complete before the ones in front of it are found from it), each passing on the region it
  // is drawn in (its clip, or its whole sprite). (?treeredraw=old: as before, where a tree passed on a box worked out
  // as if it were a unit, which came out NaN: every tree in the three rows south of it was taken, a chain through
  // whole forests when zoomed out, drawn clipped to nothing.)
  if (G.treeAt) {
    const seen = new Set(), part = G.cam.z * devicePixelRatio <= 1.3;
    const find = (e, y, b, pad, add) => {
      const x0 = Math.floor((e.isBld || e.isRes ? e.ox * T : e.x - 20) / T) - 1, x1 = Math.floor((e.isBld || e.isRes ? (e.ox + e.w) * T : e.x + 20) / T) + 1;
      const y0 = Math.floor(y / T), y1 = y0 + 2;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        const l = G.treeAt.get(ty * G.w + tx); if (!l) continue;
        for (const tr of l) {
          if (tr.y <= y) continue;
          const tb = OV.treeBox(tr);
          if (tb && (tb[0] > b[2] + pad || tb[2] < b[0] - pad || tb[1] > b[3] + pad || tb[3] < b[1] - pad)) continue;      // (not over it)
          const cl = tb && part ? [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad] : null;
          if (!seen.has(tr)) { seen.add(tr); tr.cl = cl; add(tr); }
          else if (tr.cl) { if (cl) { tr.cl[0] = Math.min(tr.cl[0], cl[0]); tr.cl[1] = Math.min(tr.cl[1], cl[1]); tr.cl[2] = Math.max(tr.cl[2], cl[2]); tr.cl[3] = Math.max(tr.cl[3], cl[3]); } else tr.cl = null; }
        }
      }
    };
    const box = (e) => e.isBld || e.isRes ? [e.ox * T - 2, (e.oy - (e.isBld ? 2 : 1.5)) * T, (e.ox + e.w) * T + 2, (e.oy + e.h) * T] : OV.unitBox(e, e.x, e.y);
    if (TREE_OLD) {
      for (const [y, k, e] of items) find(e, y, box(e), 4, (tr) => items.push([tr.y, 3, tr]));
    } else {
      // (a binary heap of the trees found, by y)
      const heap = [];
      const push = (tr) => {
        let i = heap.push(tr) - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (heap[p].y <= tr.y) break; heap[i] = heap[p]; i = p; }
        heap[i] = tr;
      };
      const pop = () => {
        const top = heap[0], last = heap.pop();
        if (heap.length) {
          let i = 0;
          for (;;) { const l = 2 * i + 1, r = l + 1; let m = i, my = last.y; if (l < heap.length && heap[l].y < my) { m = l; my = heap[l].y; } if (r < heap.length && heap[r].y < my) m = r; if (m === i) break; heap[i] = heap[m]; i = m; }
          heap[i] = last;
        }
        return top;
      };
      for (const [y, , e] of items) find(e, y, box(e), 4, push);
      while (heap.length) {
        const tr = pop();
        items.push([tr.y, 3, tr]);
        const b = tr.cl || OV.treeBox(tr);
        if (b) find(tr, tr.y, b, 0, push);
      }
    }
  }
  items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const drawn = [];
  for (const it of items) {
    const [, k, e] = it;
    if (k === 0) {
      drawBld(e, now, t, dt);
      const top = e._box ? Math.min(e._box[1], e.oy * T) : e.oy * T - bldOver(e);
      OV.addBox(e, e.ox * T, top, (e.ox + e.w) * T, (e.oy + e.h) * T);
      drawn.push(it);
    } else if (k === 1) {
      const col = myColor(e.owner);
      drawUnitBody(ctx, e, col, now, t, true);
      unitAfter(e, t, now, dt);
      const b = OV.unitBox(e, e.x, e.y);
      OV.addBox(e, b[0], b[1], b[2], b[3]);
      drawn.push(it);
    } else if (k === 2) {
      const b = OV.drawProp(ctx, e.kind, e.kind === "coal" ? Math.max(1, Math.ceil(3 * e.hp / e.maxhp)) : 0, e.x, (e.oy + e.h) * T - 2, 1);
      OV.addBox(e, e.ox * T, Math.min(b[1], e.oy * T), (e.ox + e.w) * T, (e.oy + e.h) * T);
    } else if (k === 4) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (1600 - (now - e.deathT)) / 400));
      if (e.air) obAirShadow(e, now);
      OV.drawUnit(ctx, e, myColor(e.owner), now);
      ctx.globalAlpha = 1;
    } else OV.drawTree(ctx, e, e.cl);
  }
  // what is drawn over the scene after it (and after the light, which must not dim it): the worker counts over your
  // halls, and units hidden behind a building drawn after them as a flat silhouette in the owner's colour where the
  // building covers them (a budget per frame: a crowd behind a wall needs only a few to be read)
  return () => obSilhouettes(blds, drawn, now, t);
}
function obSilhouettes(blds, drawn, now, t) {
  satLabels(blds);
  let n = 0;
  const m = ctx.getTransform();
  for (let i = 0; i < drawn.length && n < 40; i++) {
    const [y, k, u] = drawn[i];
    if (k !== 1 || (u.fl & (1 << 16) && u.owner !== G.me)) continue;
    const ub = OV.unitBox(u, u.x, u.y);
    for (let j = i + 1; j < drawn.length; j++) {
      const [, k2, b] = drawn[j];
      if (k2 !== 0 || !b._box || b.ox * T > ub[2] || (b.ox + b.w) * T < ub[0]) continue;
      if (!OV.hasBld(b.kind) && !(b._box)) continue;
      const bb = [b.ox * T - 2, b._box[1], (b.ox + b.w) * T + 2, (b.oy + b.h) * T];
      const col = myColor(u.owner);
      if (OV.silhouette(ctx, m, ub, bb, col, (c) => drawUnitBody(c, u, col, now, t, false), (c) => bldMask(c, b, now), 0.6)) { n++; break; }
    }
  }
}
// ---- shots, aircraft, beams, particles (frame() calls them in an order that depends on the light, see there)
// the shots and projectiles in flight. (Their light on the ground comes from lighting.js; the tracers themselves are
// kept faint, the owner's wish: the flash and the light they throw should read, not a bright line.)
function drawShots(now) {
  // a cannon shell landing flashes what it hits, and lights it (a shell with splash also gets the sim's blast)
  G.shots = G.shots.filter((s) => {
    if (now - s.t0 < s.dur) return true;
    if (s.w === "cannon" && isVisible(s.x2, s.y2 + (s.hz || 0))) { bigHit(s.x2, s.y2 + (s.hz || 0), 10, s.tid); LIGHT.flash(s.x2, s.y2, s.y2 + (s.hz || 0), 64, "#ffa050", 1.1, 240); }
    return false;
  });
  for (const s of G.shots) {
    const p = (now - s.t0) / s.dur;
    if (s.tid != null) { const te = G.ents.get(s.tid); if (te) { s.x2 = te.x; s.y2 = te.y - (s.hz || 0); } }     // homing: follows its target (at its height)
    if (s.w === "glimmer") {
      // Glimmerwing witchfire: a lobbed, flickering orb with a sparkling trail
      const x = s.x1 + (s.x2 - s.x1) * p, y = s.y1 + (s.y2 - s.y1) * p, hh = Math.sin(p * Math.PI) * 40;
      R.ellipse(ctx, x, y, 4, 2.5, "rgba(0,0,0,.25)");
      const g = ctx.createRadialGradient(x, y - hh, 1, x, y - hh, 8);
      g.addColorStop(0, "rgba(255,255,230,.8)"); g.addColorStop(0.35, "rgba(190,255,150,.6)"); g.addColorStop(1, "rgba(120,60,200,0)");
      R.circle(ctx, x, y - hh, 8, g);
      if (Math.random() < 0.8) addP({ type: "smoke", x: x + (Math.random() - 0.5) * 6, y: y - hh, vx: 0, vy: -6, life: 0, max: 0.6, r: 1.5, gr: 3, col: [200, 255, 170] });
    } else if (s.w === "arc") {
      // two jags in its life (a new one at half way): few, large jags so the bolt has a shape, one strong fork toward
      // the ground and two short dying branches; a soft violet glow round a pale core (lighter blending, so many at
      // once brighten but the alphas stay low)
      const a = 1 - p * 0.5, k = p < 0.5 ? 0 : 1;
      let sd = s.seed + k * 97; const rnd = () => { sd = (sd * 9301 + 49297) % 233280; return sd / 233280 - 0.5; };
      const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1), n = Math.max(3, Math.min(6, Math.round(L / 40))), j = Math.min(30, 8 + L * 0.12);
      const pts = [[s.x1, s.y1]];
      for (let i = 1; i < n; i++) { const f = i / n, w = j * Math.sin(f * Math.PI); pts.push([s.x1 + (s.x2 - s.x1) * f + rnd() * w * 2, s.y1 + (s.y2 - s.y1) * f + rnd() * w * 2]); }
      pts.push([s.x2, s.y2]);
      const lines = [pts];
      const branch = (p0, len, segs) => { const b = [p0]; let q = p0; for (let i = 0; i < segs; i++) { q = [q[0] + rnd() * len, q[1] + (rnd() + 0.6) * len * 0.7]; b.push(q); } return b; };
      lines.push(branch(pts[1 + Math.floor((rnd() + 0.5) * Math.max(1, n / 2))], 22, 3));
      for (let b = 0; b < 2; b++) lines.push(branch(pts[1 + Math.floor((rnd() + 0.5) * (n - 1))], 10, 2));
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineJoin = "round"; ctx.lineCap = "round";
      for (const [col, wd] of [[`rgba(140,110,255,${0.22 * a})`, 12], [`rgba(190,170,255,${0.4 * a})`, 6], [`rgba(250,248,255,${0.95 * a})`, 3]]) {
        lines.forEach((ln, li) => { ctx.beginPath(); ctx.moveTo(ln[0][0], ln[0][1]); for (let i = 1; i < ln.length; i++) ctx.lineTo(ln[i][0], ln[i][1]);
          ctx.strokeStyle = col; ctx.lineWidth = wd * (li === 0 ? 1 : li === 1 ? 0.7 : 0.4); ctx.stroke(); });
      }
      // the knot where it leaves and the flash where it lands
      for (const [x, y, r] of [[s.x1, s.y1, 9], [s.x2, s.y2, 12]]) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); g.addColorStop(0.4, `rgba(200,180,255,${0.5 * a})`); g.addColorStop(1, "rgba(140,110,255,0)"); R.circle(ctx, x, y, r, g); }
      ctx.restore();
    } else if (s.w === "chainArc") {
      const a = 1 - p; ctx.beginPath(); ctx.moveTo(s.x1, s.y1);
      for (let k = 1; k < 6; k++) { const f = k / 6; ctx.lineTo(s.x1 + (s.x2 - s.x1) * f + (Math.random() - 0.5) * 10, s.y1 + (s.y2 - s.y1) * f + (Math.random() - 0.5) * 10); }
      ctx.lineTo(s.x2, s.y2); ctx.strokeStyle = `rgba(230,170,255,${a * 0.75})`; ctx.lineWidth = 1.8; ctx.stroke();
    } else if (["thorn", "acid", "chain", "spore"].includes(s.w)) {
      const a = (1 - p) * 0.6, col = { thorn: "150,230,90", acid: "170,255,80", chain: "230,170,255", spore: "255,230,160" }[s.w];
      const hx = s.x1 + (s.x2 - s.x1) * Math.min(1, p * 1.3), hy = s.y1 + (s.y2 - s.y1) * Math.min(1, p * 1.3);
      R.line(ctx, s.x1 + (s.x2 - s.x1) * Math.max(0, p * 1.3 - 0.25), s.y1 + (s.y2 - s.y1) * Math.max(0, p * 1.3 - 0.25), hx, hy, `rgba(${col},${a})`, s.w === "acid" ? 2.4 : 1.4);
    } else if (s.w === "snipe" || s.w === "sniper") {
      const a = (1 - p) * 0.6;
      R.line(ctx, s.x1, s.y1, s.x2, s.y2, s.w === "snipe" ? `rgba(255,255,255,${a})` : `rgba(255,240,180,${a * 0.8})`, s.w === "snipe" ? 2 : 1.2);
    } else if (s.w === "rifle" || s.w === "gatling" || s.w === "autocannon" || s.w === "mg") {
      const a = (1 - p) * 0.5;
      R.line(ctx, s.x1 + (s.x2 - s.x1) * Math.max(0, p - 0.3), s.y1 + (s.y2 - s.y1) * Math.max(0, p - 0.3), s.x1 + (s.x2 - s.x1) * Math.min(1, p + 0.4), s.y1 + (s.y2 - s.y1) * Math.min(1, p + 0.4),
        `rgba(255,${s.w === "autocannon" ? 190 : 230},140,${a})`, s.w === "autocannon" ? 1.6 : 1);
    } else {
      const x = s.x1 + (s.x2 - s.x1) * p, y = s.y1 + (s.y2 - s.y1) * p;
      const arc = s.w === "mortar" ? 90 : s.w === "grenade" ? 22 : 0;
      const hgt = Math.sin(p * Math.PI) * arc;
      if (arc) R.ellipse(ctx, x, y, 3, 2, "rgba(0,0,0,.35)");
      if (s.w === "rocket") {
        const wob = Math.sin(p * 30) * 2;
        ctx.save(); ctx.translate(x, y + wob); ctx.rotate(s.ang);
        R.rrect(ctx, -6, -1.5, 10, 3, 1, "#8a6a2a"); R.circle(ctx, -7, 0, 2, "rgba(255,180,80,.6)");
        ctx.restore();
        if (Math.random() < 0.7) addP({ type: "smoke", x: x - Math.cos(s.ang) * 8, y: y - Math.sin(s.ang) * 8, vx: 0, vy: -4, life: 0, max: 0.8, r: 2, gr: 6, col: [190, 185, 175] });
      } else if (s.w === "seed") {
        const hh = Math.sin(p * Math.PI) * 70;
        R.ellipse(ctx, x, y, 3, 2, "rgba(0,0,0,.3)");
        R.circle(ctx, x, y - hh, 4, "#7a4bb8", "rgba(220,180,255,.9)", 1.2);
      } else if (s.w === "cannon") {
        // a glowing shot with a hot streak behind it and a wisp of smoke
        const bx = x - Math.cos(s.ang) * 16, by = y - Math.sin(s.ang) * 16;
        R.line(ctx, bx, by, x, y, "rgba(255,190,90,.18)", 3); R.line(ctx, x - Math.cos(s.ang) * 8, y - Math.sin(s.ang) * 8, x, y, "rgba(255,235,170,.45)", 1.3);
        R.circle(ctx, x, y, 3, "#2a2420", "rgba(255,179,71,.6)", 1);
        if (Math.random() < 0.35) addP({ type: "smoke", x: bx, y: by, vx: 0, vy: -4, life: 0, max: 0.6, r: 1.5, gr: 4, col: [170, 165, 160] });
      } else {
        R.circle(ctx, x, y - hgt, s.w === "mortar" ? 4.5 : 2.6, "#1a1a1a", "#555", 1);
        if (s.w === "grenade" || s.w === "mortar") R.circle(ctx, x + 1, y - hgt - 2, 1.2, "#ffcc55");
      }
    }
  }
}
// aircraft fly above everything on the ground
function drawAir(air, now, t, dt) {
  for (const e of air) {
    const col = myColor(e.owner);
    e.anim += dt;
    let bob = Math.sin(t * 1.6 + e.id) * 1.5, jx = 0;
    const fuse = e.ab && e.ab.fuse, sd = fuse && D.units[e.kind].selfDestruct;
    if (sd) {
      // self-destruct countdown: a pulsing blast ring on the ground, a shaking hull, klaxons, fire and smoke
      const left = Math.max(0, fuse[0]), k = 1 - left / fuse[1], pulse = 0.5 + 0.5 * Math.sin(t * (8 + k * 22));
      const rr = sd.radius * T;
      ctx.save();
      ctx.fillStyle = `rgba(255,40,20,${0.08 + 0.18 * k * pulse})`; ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, R.TAU); ctx.fill();
      ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 40;
      ctx.strokeStyle = `rgba(255,70,40,${0.55 + 0.45 * pulse})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, R.TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,200,80,${0.8 * pulse})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, rr * (1 - k) + 6, 0, R.TAU); ctx.stroke();
      ctx.font = "bold 18px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "#000"; ctx.fillStyle = pulse > 0.5 ? "#ff5a3a" : "#ffd27a";
      ctx.strokeText(left.toFixed(1), e.x, e.y - e.r - 30); ctx.fillText(left.toFixed(1), e.x, e.y - e.r - 30);
      ctx.restore();
      bob += (Math.random() - 0.5) * 5 * k; jx = (Math.random() - 0.5) * 5 * k;
      if (Math.random() < dt * (6 + 20 * k)) smoke(e.x + (Math.random() - 0.5) * e.r * 1.6, e.y + (Math.random() - 0.5) * e.r, 5, true, 0, -10);
      if (Math.random() < dt * (4 + 16 * k)) sparks(e.x + (Math.random() - 0.5) * e.r * 1.6, e.y + (Math.random() - 0.5) * e.r, 3);
      if (!e.klaxT || now - e.klaxT > 900 - 600 * k) { e.klaxT = now; sfxAt("klaxon", e.x, e.y); }
    }
    // an aircraft's selection ring sits round it at its own height (over the ground units it flies above)
    const asel = G.sel.has(e.id) ? selCol(e) : G.hover === e ? "rgba(255,255,255,.55)" : null;
    // (the oblique view: drawn at its flying height over its ground point, picked where it is drawn)
    const ly = OV.lift(e);
    if (asel) { R.ellipse(ctx, e.x, e.y - ly + bob + 2, e.r + 3, (e.r + 3) * 0.75, null, "rgba(0,0,0,.5)", 3.4); R.ellipse(ctx, e.x, e.y - ly + bob + 2, e.r + 3, (e.r + 3) * 0.75, null, asel, 1.8); }
    if (OV.on) { const b = OV.unitBox(e, e.x, e.y); OV.addBox(e, b[0], b[1], b[2], b[3]); }
    if (OV.on && OV.hasUnit(e.kind)) {
      drawUnitBody(ctx, e, col, now, t, true);
      if (e.markUntil > now) markGlyph(e, t);
      continue;
    }
    ctx.save(); ctx.translate(e.x + jx, e.y - ly + bob); ctx.scale(1, R.TILT); ctx.rotate(e.face);
    if (e.kind === "roc" && (e.fl & (1 << 18))) ctx.scale(0.86, 0.86);
    R.setShotAge(OV.shotAgeOf(e, performance.now())); bossDraw(e);
    if (e.aaT) {
      // the anti-air turret turns quickly toward its mark (angle kept relative to the hull), back to the bow when idle
      const goal = now - e.aaT < 4000 ? e.aaA - e.face : 0; if (e.aaRel == null) e.aaRel = 0;
      const da = Math.atan2(Math.sin(goal - e.aaRel), Math.cos(goal - e.aaRel));
      e.aaRel += Math.max(-dt * 9, Math.min(dt * 9, da));
      R.setAim(e.aaRel, (now - e.aaT) / 1000);
    }
    R.unit(ctx, e.kind, col, e.anim + e.id, e.fl, t + e.id * 0.37, e.turret != null ? e.turret - e.face : 0);
    hitFlash(e, col, now, t);
    R.setShotAge(99); if (e.aaT) R.setAim(0, 99);
    if (sd && Math.sin(t * 18) > 0) {                         // flashing red warning lamps along the hull
      for (const lx of [-e.r * 0.8, 0, e.r * 0.8]) { R.circle(ctx, lx, 0, 7, "rgba(255,40,20,.35)"); R.circle(ctx, lx, 0, 3, "#ff3a1a", "#fff", 0.8); }
    }
    ctx.restore();
    if (e.markUntil > now) markGlyph(e, t);
    if (e.kind !== "gyro" && D.units[e.kind].tags.includes("mech") && Math.random() < dt * 2) smoke(e.x - Math.cos(e.face) * e.r * 1.2, e.y - Math.sin(e.face) * e.r * 1.2, 3, false, -Math.cos(e.face) * 8, -6);
  }
}
// what the shots in flight, the heal beams and the arcs light this frame (dusk and night): shells, rockets and orbs
// light the ground under them as they go; nothing in the fog
function effectLights(now) {
  for (const s of G.shots) {
    const p = (now - s.t0) / s.dur;
    if (p < 0 || p >= 1) continue;
    const x = s.x1 + (s.x2 - s.x1) * p, y = s.y1 + (s.y2 - s.y1) * p;
    if (s.w === "glimmer") { const hh = Math.sin(p * Math.PI) * 40; if (isVisible(x, y)) LIGHT.add(x, y - hh, y, 52, "#c8ffa8", 0.75); }
    else if (s.w === "cannon" || s.w === "rocket") { const gy = y + (s.hz || 12); if (isVisible(x, gy)) LIGHT.add(x, y, gy, s.w === "cannon" ? 34 : 28, "#ffb050", 0.55, { glow: false }); }
    else if (s.w === "arc" && isVisible(s.x2, s.y2)) for (const f of [0.15, 0.5, 0.85]) LIGHT.add(s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f - 6, s.y1 + (s.y2 - s.y1) * f, 44, "#d0c4ff", 0.6 * (1 - p));
    else if (s.w === "chainArc" && isVisible(s.x2, s.y2)) LIGHT.add(s.x2, s.y2 - 8, s.y2, 44, "#d8a8ff", 0.7 * (1 - p));
  }
  for (const b of G.beams) {
    const eb = G.ents.get(b.b), a = 1 - (now - b.t0) / 450;
    if (eb && a > 0 && entVisible(eb)) LIGHT.add(eb.x, eb.y - 10, eb.y, 36, "#a0ffb0", 0.55 * a, { glow: false });
  }
}
// heal beams and lightning bolts
function drawBeams(now) {
  G.beams = G.beams.filter((b) => now - b.t0 < 450);
  for (const b of G.beams) {
    const ea = G.ents.get(b.a), eb = G.ents.get(b.b); if (!ea || !eb) continue;
    const a = 1 - (now - b.t0) / 450;
    R.line(ctx, ea.x, ea.y, eb.x, eb.y, `rgba(${b.col},${0.55 * a})`, 3); R.line(ctx, ea.x, ea.y, eb.x, eb.y, `rgba(230,255,230,${0.8 * a})`, 1);
    R.circle(ctx, eb.x, eb.y, eb.r + 4, `rgba(${b.col},${0.18 * a})`, `rgba(${b.col},${0.7 * a})`, 1.2);
  }
  // storm clouds (top-down: low over the spot and thinner, so the units under it still show; the oblique view: higher)
  const sh = OV.on ? 150 : 30;
  for (const s of G.storms) if (isVisible(s.x, s.y)) R.stormCloud(ctx, s, now, sh, OV.on ? 1 : 0.7);
  G.bolts = G.bolts.filter((b) => now - b.t0 < 350);
  for (const b of G.bolts) {
    // out of the cloud (from its middle, wandering) down to where it strikes
    const a = 1 - (now - b.t0) / 350;
    const top = (b.sy != null ? b.sy : b.y) - sh, x0 = (b.sx != null ? b.sx : b.x) + Math.sin(b.seed) * 14, h = b.y - top;
    ctx.beginPath(); let px = x0, py = top; ctx.moveTo(px, py);
    for (let k = 1; k <= 8; k++) { px = x0 + (b.x - x0) * k / 8 + (Math.sin(b.seed + k * 7.3) * 12) * (1 - k / 8); py = top + k * h / 8; ctx.lineTo(px, py); }
    ctx.strokeStyle = `rgba(200,220,255,${a})`; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.2; ctx.stroke();
  }
}
// particles: pass 0 moves and draws them all; pass 1 moves them all and draws those the light map lights (smoke,
// debris); pass 2 draws the ones that make their own light (fire, sparks, flashes, rings, impacts) over the light map
const LIT_PARTS = new Set(["smoke", "debris"]);
function debrisFall(p, dt) { p.vz -= 260 * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz = -p.vz * 0.3; p.vx *= 0.5; p.vy *= 0.5; } }
function drawParticles(dt, vis, pass) {
  const parts = G.particles, upd = pass !== 2;
  let w = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (upd) {
      p.life += dt;
      if (p.life >= p.max) continue;
      parts[w++] = p;
    }
    if (p.life < 0) continue;                                  // (a delayed one: a bullet's impact waits for the tracer)
    if (upd) { p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; }
    if (!vis(p.x, p.y, 30)) continue;
    if (pass && (pass === 1) !== LIT_PARTS.has(p.type)) continue;
    const f = p.life / p.max;
    if (p.type === "smoke") {
      p.vx *= 0.98;
      R.circle(ctx, p.x, p.y, p.r + p.gr * f, `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${(p.a || 0.45) * (1 - f)})`);
    } else if (p.type === "fire") {
      p.vx *= 0.9; p.vy *= 0.9;
      R.circle(ctx, p.x, p.y, p.r * (1 - f * 0.5), `rgba(255,${150 + 100 * (1 - f) | 0},${60 * (1 - f) | 0},${0.85 * (1 - f)})`);
    } else if (p.type === "spark") {
      R.line(ctx, p.x, p.y, p.x - p.vx * 0.03, p.y - p.vy * 0.03, `rgba(${p.col},${1 - f})`, 1.3);
    } else if (p.type === "flash") {
      R.circle(ctx, p.x, p.y, p.r * (0.6 + f), `rgba(255,240,200,${0.7 * (1 - f)})`);
    } else if (p.type === "ring") {                          // a blast's shock ring racing out along the ground
      R.ellipse(ctx, p.x, p.y, p.r * (0.3 + f), p.r * (0.3 + f) * 0.8, null, `rgba(255,230,180,${0.5 * (1 - f)})`, 2.5 * (1 - f) + 0.5);
    } else if (p.type === "debris") {
      if (upd) debrisFall(p, dt);
      const a = 1 - Math.max(0, f - 0.7) / 0.3;
      ctx.globalAlpha = a; ctx.fillStyle = p.col;
      ctx.fillRect(p.x - p.r, p.y - p.z - p.r * 0.6, p.r * 2, p.r * 1.2);
      ctx.globalAlpha = 1;
    } else if (p.type === "impact") {                        // a bullet hitting: a hot pin-prick and a short flare
      R.circle(ctx, p.x, p.y, p.r * (0.7 - f * 0.35), `rgba(255,${230 - 80 * f | 0},150,${0.5 * (1 - f)})`);
    }
  }
  if (upd) parts.length = w;
}
// the second part of a 3D frame (frameWork): the scene drawn (unless done already), then the screen part over it
function frameShow(now, dt, drawn) {
  if (!G || !V3B.on) return;
  if (!drawn) V3B.mod.frameB(now, dt);
  const dragBox = G.drag && (Math.abs(G.drag.x1 - G.drag.x0) > 4 || Math.abs(G.drag.y1 - G.drag.y0) > 4);
  frameScreen(now, dt, ctx, dragBox, TUT.active() || !!G.coop || dragBox || (G.mode && G.mode.type === "target"));
}
// The walk clock of a ground unit, from the ground it is drawn covering (not from time or its nominal speed), so its
// legs, treads and wheels keep pace with it whatever slows or speeds it: a crowd, a slow, an attack-move halt,
// the Bloom, Stim, a late snapshot. e.walk: ground covered in the oblique art's real px (a tile north-south is 1 / S
// real px per map px), the oblique walk phase is e.walk / stride; e.anim: the top-down art's clock, seconds at its
// nominal speed; e.wv: the drawn speed (real px/s), smoothed over a tenth of a second.
function walked(e, dt) {
  const dx = e.x - (e.wx ?? e.x), dy = e.y - (e.wy ?? e.y);
  e.wx = e.x; e.wy = e.y;
  let d = Math.hypot(dx, dy), dr = Math.hypot(dx, dy / OB.S);
  if (d > 2 * T) d = dr = 0;                             // a jump (blink, unload, seen again): not walked
  e.walk = (e.walk || 0) + dr;
  const sp = ((D.units[e.kind] && D.units[e.kind].speed) || 2) * T;
  e.anim += d / sp;
  if (dt > 0) e.wv = (e.wv || 0) + (dr / dt - (e.wv || 0)) * Math.min(1, dt / 0.1);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!G) return;
  PACE.tick(now);                           // (the frame's work: now, or just after the paint while the drawn cursor needs it)
}
// The frame's work. With split set (PACE) and the 3D view up, only its first part: the game brought to the drawing
// clock and the scene updated; it returns what frameShow, the second part (the picture drawn, the screen part), needs.
function frameWork(now, split) {
  G.loop = true;
  compass();                                // view3d
  const rdt = Math.max(0, Math.min(1000, now - lastFrame)), dt = Math.min(0.05, rdt / 1000);
  lastFrame = now;
  G.flashN = 0;
  const t = now / 1000;
  // camera scroll: eases in over a quarter of a second (a nudge to the edge moves the view a little, holding it
  // there pans at full speed) and eases out when released
  const m = G.mouse;
  const edge = (m.in || LOCK.locked) && !mmDrag && !G.drag && !G.turn && document.hasFocus();
  // (a full-screen game's pointer gone out through a side is on another screen, as on a desk of two side by side: the
  // view scrolls only for a moment then, not until it comes back. Out through the top, it is over the browser's own
  // bar that slides down in full screen, and the view goes on scrolling up as from the edge itself)
  const out = !LOCK.locked && m.out && document.hasFocus() && !(m.out.dx && document.fullscreenElement && now - m.out.t > OUT_MS) ? m.out : null;
  const px = (G.keys.ArrowRight || (edge && m.x >= innerWidth - 5) || (out && out.dx > 0) ? 1 : 0) - (G.keys.ArrowLeft || (edge && m.x <= 4) || (out && out.dx < 0) ? 1 : 0);
  const py = (G.keys.ArrowDown || (edge && m.y >= innerHeight - 5) || (out && out.dy > 0) ? 1 : 0) - (G.keys.ArrowUp || (edge && m.y <= 4) || (out && out.dy < 0) ? 1 : 0);
  const pv = G.panV || (G.panV = [0, 0]), acc = Math.min(1, dt * 7);
  pv[0] += (px - pv[0]) * (px ? acc : Math.min(1, dt * 14)); pv[1] += (py - pv[1]) * (py ? acc : Math.min(1, dt * 14));
  if (Math.abs(pv[0]) < 0.01 && !px) pv[0] = 0;
  if (Math.abs(pv[1]) < 0.01 && !py) pv[1] = 0;
  if (pv[0] || pv[1]) {
    const sp = 1100 * dt / G.zoom, a = V3B.on && V3B.mod.axes ? V3B.mod.axes() : null;   // view3d: along the turned screen's axes
    if (a) { G.cam.x += (pv[0] * a.right[0] + pv[1] * a.down[0]) * sp; G.cam.y += (pv[0] * a.right[1] + pv[1] * a.down[1]) * sp; }
    else { G.cam.x += pv[0] * sp; G.cam.y += pv[1] * sp; }
  }
  // smooth zoom toward the wheel's target, about the point under the cursor
  // [qa8] view3d: the ground under the cursor is held from the first frame of a wheel step until the camera has
  // settled (its height follows the land a moment after the zoom ends, which moved the ground under the cursor by up
  // to 20 px). zoomPlan says where the step ends and how far the TARGET zoom's edge limit moves that end; that
  // correction is eased in over GIVE_UP ms (a forbidden hold is given up smoothly, never as a jump), and the limit is
  // soft meanwhile: clamping each frame by the zoom of the moment pulled the camera by up to 70 px near the edges.
  // Any other move of the camera (keys, a drag, the minimap) ends the hold; after it, the limit stays a little soft
  // while the camera rests (camRest), so the few px the limit's sampling differs by at the new spot are not pulled.
  let P = G.zoomPlan;
  if (P && (P.cx !== G.cam.x || P.cy !== G.cam.y || P.cz !== G.cam.z || pv[0] || pv[1] || (G.zoomT == null && now > P.until))) P = G.zoomPlan = null;
  if (G.zoomT != null || P) {
    const [ax, ay] = G.zoomAt || [innerWidth / 2, innerHeight / 2], v3 = V3B.on && V3B.mod.grab && V3B.mod.zoomPlan;
    const [wx0, wy0] = v3 ? [0, 0] : toWorld(ax, ay);
    if (v3 && G.zoomT != null && (!P || P.zT !== G.zoomT || P.ax !== ax || P.ay !== ay)) {
      const g = V3B.mod.grab(ax, ay);
      P = G.zoomPlan = g ? { g, zT: G.zoomT, ax, ay, t0: now, d: V3B.mod.zoomPlan(g, ax, ay, UIK * G.zoomT) } : null;
    }
    if (G.zoomT != null) {
      G.zoom += (G.zoomT - G.zoom) * Math.min(1, dt * 16);
      if (Math.abs(G.zoomT - G.zoom) < 0.002) { G.zoom = G.zoomT; G.zoomT = null; }
    }
    if (P) {
      const k = Math.min(1, (now - P.t0) / GIVE_UP), f = k * k * (3 - 2 * k);
      const ox = G.cam.x + innerWidth / 2 / G.cam.z, oy = G.cam.y + (innerHeight - hudPx()) / 2 / G.cam.z;
      G.cam.z = UIK * G.zoom; centerOnRaw(ox, oy); V3B.mod.dragTo(P.g, ax, ay);   // (any turn of the camera)
      G.cam.x += P.d[0] * T * f; G.cam.y += P.d[1] * T * f;
      if (G.zoomT != null || k < 1) P.until = now + 500;
      V3B.mod.clampCam(G.zoomT != null || k < 1 ? 1 : 0.02);
      P.cx = G.cam.x; P.cy = G.cam.y; P.cz = G.cam.z; G.camRest = [G.cam.x, G.cam.y, G.cam.z];
    } else if (v3) { const g3 = V3B.mod.grab(ax, ay), ox = G.cam.x + innerWidth / 2 / G.cam.z, oy = G.cam.y + (innerHeight - hudPx()) / 2 / G.cam.z; G.cam.z = UIK * G.zoom; centerOnRaw(ox, oy); V3B.mod.dragTo(g3, ax, ay); clampCam(); }
    else { G.cam.z = UIK * G.zoom; G.cam.x = wx0 - ax / G.cam.z; G.cam.y = wy0 - ay / G.cam.z; clampCam(); }
  } else if (G.camRest && V3B.on && V3B.mod.clampCam && G.camRest[0] === G.cam.x && G.camRest[1] === G.cam.y && G.camRest[2] === G.cam.z) V3B.mod.clampCam(0.02);
  else { G.camRest = null; clampCam(); }
  // the game as of the drawing clock (clockStep): snapshots applied up to it, then every unit placed between the last
  // applied snapshot and the next waiting one (or carried on along its velocity for up to two ticks if that is late)
  const hz = G.hz || 30, kR = clockStep(now, rdt), nq = G.sq && G.sq[0];
  for (const e of G.ents.values()) {
    if (e.isRes) continue;
    SNAPENTS.place(e, nq, kR, hz, R.TAU);       // (snapents.js)
    if (e.windK != null) { if (kR < e.windK + 15) e.windRel = now + (e.windK - kR) * 1000 / hz; else e.windK = null; }   // [windup] (handleEvent)
    if (e.isBld) continue;
    if (e.pred) predict(e, now);            // (before walked: the legs keep pace with a predicted start too)
    if (!e.air) walked(e, Math.min(0.25, rdt / 1000));
  }
  const [mwx, mwy] = toWorld(m.x, m.y);
  G.hover = m.in && m.canvas ? entAt(mwx, mwy) : null;
  if (V3B.on) {                             // view3d: the world drawn in 3D (view3d/index.js); the screen part is shared
    // the lists the 2D world drawing below prunes as it goes: this branch returns before it, so they are pruned here
    // (else a Mortar's warning ring, a storm or an order marker stayed on the 3D ground for the rest of the game)
    G.decals = G.decals.filter((d) => now - d.t < (d.life || 30000));
    G.targets = G.targets.filter((m) => now - m.t0 < m.dur);
    G.storms = G.storms.filter((s) => now - s.t0 < s.warn + s.dur + 800);
    G.markers = G.markers.filter((mk) => now - mk.t < (mk.ent ? 700 : 500));
    if (split && V3B.mod.frameA) { if (!V3B.mod.frameA(now, dt)) return [now, dt]; V3B.mod.frameB(now, dt); frameShow(now, dt, true); return null; }
    V3B.mod.frame(now, dt);
    frameShow(now, dt, true);
    return null;
  }
  if (V3B.want) {                           // view3d: wanted but not up yet (its ground still loading on a slow or
    // busy machine): a plain dark field with a note, never the 2D map below (a player saw the old top-down art for
    // most of a minute and then one game turned into another). V3B.want goes false if the 3D view fails for good,
    // and the 2D views take over
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0d11"; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const k = devicePixelRatio * (typeof UIK === "number" ? UIK : 1);
    ctx.fillStyle = "rgba(226,214,186,0.85)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = Math.round(18 * k) + "px Georgia, serif";
    ctx.fillText("Preparing the battlefield\u2026", ctx.canvas.width / 2, ctx.canvas.height * 0.42);
    return;
  }

  if (G.terrainLazy) paintTerrain();        // (the first 2D frame after a start in 3D: its ground painted now, by the worker)
  const dpr = devicePixelRatio, z = G.cam.z, ft0 = performance.now();
  if (OV.on) { OV.beginFrame(z * dpr); OV.beginBoxes(); }
  const lit = LIGHT.begin(now);           // the oblique view lit by the hour (lighting.js): not by day, not top-down
  let obAfter = null;
  // camera shake from a big blast nearby: a quick decaying jitter of the whole world layer (screen pixels)
  let shx = 0, shy = 0;
  if (G.shake > 0.05) { shx = (Math.random() - 0.5) * G.shake * 2; shy = (Math.random() - 0.5) * G.shake * 2; G.shake *= Math.exp(-dt * 9); } else G.shake = 0;
  // the world layer is moved by whole device pixels (at most half a pixel off the camera): the ground's tiles are
  // then plain copies (drawGround), and the fog layer goes exactly with it
  const K = z * dpr, wtx = Math.round((-G.cam.x * z + shx) * dpr), wty = Math.round((-G.cam.y * z + shy) * dpr);
  const vx0 = G.cam.x, vy0 = G.cam.y, vw = viewW(), vh = viewH();
  const sx = Math.max(0, vx0), sy = Math.max(0, vy0);
  const sw = Math.min(G.w * T, vx0 + vw) - sx, sh = Math.min(G.h * T, vy0 + vh) - sy;
  // the dark beyond the map's edge (only when the view reaches past it: the ground covers the rest)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (wtx > 0 || wty > 0 || wtx + G.w * T * K < canvas.width + 1 || wty + G.h * T * K < canvas.height + 1) { ctx.fillStyle = "#0b0806"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(K, 0, 0, K, wtx, wty);
  if (sw > 0 && sh > 0 && !drawGround(ctx, K, wtx, wty, now)) {
    ctx.drawImage(G.terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    // volcanic maps: the terrain's glow layer (lava, embers, hot cracks) laid over it additively, slowly pulsing
    if (G.terrainCanvas.glow) {
      const gl = G.terrainCanvas.glow, gs = gl.width / (G.w * T);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = glowAt(now);
      ctx.drawImage(gl, sx * gs, sy * gs, sw * gs, sh * gs, sx, sy, sw, sh);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
  }
  const vis = (x, y, pad) => x + pad > vx0 && x - pad < vx0 + vw && y + pad > vy0 && y - pad < vy0 + vh;

  // Bloom: a luminous living net and wash laid over the ground, outlined by a rim on its true edge, with rising spore
  // motes (drawn under buildings and units; only the part on screen, as the layer is as big as the map)
  if (G.bloomVer && G.terrainCanvas.width > 1) {     // (not over the 3D start's stand-in ground: its tint is the ground's)
    if (G.bloomDrawn !== G.bloomVer) { G.bloomDrawn = G.bloomVer; G.bloomLayer = R.bloomLayer(G.bloomCanvas, G.w, G.h, T, G.seed, G.terrainCanvas); }
    if (sw > 0 && sh > 0) R.bloomDraw(ctx, G.bloomLayer, T, sx, sy, sw, sh, now);
  }
  // tracks in the snow: on the ground, under the decals, units and their shadows (tracks.js)
  TRACKS.draw(ctx, [vx0, vy0, vw, vh], { now: (G.tick || 0) * 1000 / (G.hz || 30), lit, trees: OV.on ? G.treeAt : null });
  // decals
  G.decals = G.decals.filter((d) => now - d.t < (d.life || 30000));
  for (const d of G.decals) {
    if (!vis(d.x, d.y, 80 + (d.span || 0))) continue;
    const a = Math.max(0, 1 - (now - d.t) / (d.life || 30000));
    ctx.globalAlpha = a;
    if (d.kind === "fireground" || d.kind === "inferno" || d.kind === "overdrive") { bossDecal(d, now, dt); ctx.globalAlpha = 1; continue; }
    if (d.kind === "flare") { ctx.globalAlpha = 1; flareDecal(d, now); continue; }
    if (d.kind === "scorch") {
      ctx.globalAlpha = Math.min(1, a * 1.6) * 0.85;
      const sp = R.scorchSprite(d.seed);
      ctx.drawImage(sp, d.x - d.r, d.y - d.r * 0.8, d.r * 2, d.r * 1.6);
    } else if (d.kind === "rubble") {
      R.ellipse(ctx, d.x, d.y, d.r, d.r * 0.85, "rgba(30,24,18,.7)");
      for (let i = 0; i < 14; i++) { const hx = Math.sin(i * 12.9 + d.x) * d.r * 0.7, hy = Math.cos(i * 7.3 + d.y) * d.r * 0.6; R.rrect(ctx, d.x + hx, d.y + hy, 6 + (i % 3) * 3, 4 + (i % 2) * 3, 1, i % 3 ? "#5b2619" : "#4a4a4f"); }
    } else if (d.kind === "bloomheal") {
      // Healing Bloom: a soft green glow with drifting petals and rising motes
      ctx.globalAlpha = Math.min(1, a * 4);
      const g = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.r);
      g.addColorStop(0, "rgba(170,255,150,.32)"); g.addColorStop(0.8, "rgba(110,220,110,.16)"); g.addColorStop(1, "rgba(110,220,110,0)");
      R.ellipse(ctx, d.x, d.y, d.r, d.r * 0.85, g);
      R.ellipse(ctx, d.x, d.y, d.r, d.r * 0.85, null, `rgba(190,255,170,${0.35 + 0.2 * Math.sin(now / 300)})`, 1.5);
      for (let k = 0; k < 10; k++) {
        const life = ((now / 1800) + k / 10) % 1, ang = k * 2.39;
        R.circle(ctx, d.x + Math.cos(ang) * d.r * 0.7 * ((k % 4) / 4 + 0.2), d.y + Math.sin(ang) * d.r * 0.55 * ((k % 4) / 4 + 0.2) - life * 18, 1.6, `rgba(220,255,200,${0.8 * (1 - life)})`);
      }
    } else if (d.kind === "blight") {
      // Blight: a murky poison cloud kept inside its true radius, with a clearly drawn, faintly glowing rim
      // (sickly green over violet) and puffs rolling along the edge, so you can see exactly where it bites
      ctx.globalAlpha = Math.min(1, a * 3);
      const bt = now / 1000;
      ctx.save(); ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, R.TAU); ctx.clip();
      const bg = ctx.createRadialGradient(d.x, d.y, d.r * 0.1, d.x, d.y, d.r);
      bg.addColorStop(0, "rgba(70,80,30,.38)"); bg.addColorStop(0.75, "rgba(80,60,80,.3)"); bg.addColorStop(1, "rgba(120,160,50,.42)");
      ctx.fillStyle = bg; ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
      for (let k = 0; k < 7; k++) {
        const ang = k * 2.4 + bt / 2.4, rr = d.r * (0.2 + (k % 3) * 0.24);
        const px = d.x + Math.cos(ang) * rr, py = d.y + Math.sin(ang) * rr * 0.85;
        const g = ctx.createRadialGradient(px, py, 2, px, py, d.r * 0.5);
        g.addColorStop(0, "rgba(150,170,70,.36)"); g.addColorStop(1, "rgba(90,60,90,0)");
        R.circle(ctx, px, py, d.r * 0.5, g);
      }
      ctx.restore();
      for (let k = 0; k < 14; k++) {                                       // puffs rolling round the edge
        const ang = k / 14 * R.TAU + bt * 0.25 * (k % 2 ? 1 : -1), wob = Math.sin(bt * 1.7 + k * 1.3);
        const px = d.x + Math.cos(ang) * d.r * (0.97 + wob * 0.03), py = d.y + Math.sin(ang) * d.r * (0.97 + wob * 0.03);
        R.circle(ctx, px, py, d.r * (0.11 + 0.03 * wob), k % 3 ? "rgba(130,165,60,.28)" : "rgba(120,80,130,.26)");
      }
      ctx.lineWidth = 5; ctx.strokeStyle = `rgba(170,230,80,${0.16 + 0.06 * Math.sin(bt * 3)})`; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, R.TAU); ctx.stroke();   // soft glow
      ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(200,250,110,.75)"; ctx.setLineDash([9, 4]); ctx.lineDashOffset = -bt * 8;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, R.TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(150,90,170,.6)"; ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 2.5, 0, R.TAU); ctx.stroke();
      for (let k = 0; k < 6; k++) { const life = ((now / 1600) + k / 6) % 1; R.circle(ctx, d.x + Math.sin(k * 3.7) * d.r * 0.6, d.y + Math.cos(k * 2.1) * d.r * 0.5 - life * 14, 1.8, `rgba(200,220,110,${0.7 * (1 - life)})`); }
    } else if (d.kind === "vines") {
      for (let k = 0; k < 14; k++) { const a = k / 14 * R.TAU, r1 = d.r * (0.3 + (k % 3) * 0.25); ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.quadraticCurveTo(d.x + Math.cos(a + 0.5) * r1 * 0.6, d.y + Math.sin(a + 0.5) * r1 * 0.6, d.x + Math.cos(a) * r1, d.y + Math.sin(a) * r1); ctx.strokeStyle = "rgba(80,160,50,.8)"; ctx.lineWidth = 2; ctx.stroke(); }
    } else if (d.kind === "wreck") {
      drawWreck(d, now, dt);
      ctx.globalAlpha = 1; continue;
    } else if (d.kind === "scrap") {
      // a machine's wreck: a charred hulk with buckled plates, embers and a thread of smoke for its first seconds
      const age = (now - d.t) / 1000;
      R.ellipse(ctx, d.x, d.y, d.r, d.r * 0.8, "rgba(20,16,12,.6)");
      R.rrect(ctx, d.x - d.r * 0.55, d.y - d.r * 0.35, d.r * 1.1, d.r * 0.7, 3, "#2a2622", "#0e0c0a", 1);
      for (let i = 0; i < 6; i++) R.line(ctx, d.x + Math.sin(i * 3.1) * d.r * 0.6, d.y + Math.cos(i * 2.3) * d.r * 0.5, d.x + Math.sin(i * 3.1 + 1) * d.r * 0.6, d.y + Math.cos(i * 2.3 + 1) * d.r * 0.5, i % 2 ? "#6e5a3a" : "#4a4a50", 2);
      if (age < 6) {
        const k = 1 - age / 6;
        for (let i = 0; i < 3; i++) R.circle(ctx, d.x + Math.sin(i * 2.7) * d.r * 0.3, d.y + Math.cos(i * 1.9) * d.r * 0.2, 1.6, `rgba(255,${120 + 60 * Math.sin(now / 90 + i) | 0},40,${0.8 * k})`);
        if (Math.random() < dt * 5 * k) smoke(d.x, d.y - 3, 3 + d.r * 0.15, true, 2, -14);
        if (isVisible(d.x, d.y)) LIGHT.add(d.x, d.y - 4, d.y, 30 + d.r, "#ff8a3a", 0.55 * k * (0.85 + 0.15 * Math.sin(now / 80 + d.x)), { glow: false });
      }
    } else {
      // a fallen soldier or beast: a dark stain, a sprawled body in its owner's colour, a dropped weapon
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.face);
      R.ellipse(ctx, 1, 1, 9, 6, "rgba(50,16,12,.45)");
      R.ellipse(ctx, 0, 0, 5.5, 3.4, d.col, "rgba(0,0,0,.55)", 0.8);
      R.circle(ctx, 5.5, 0.5, 2.4, "#3a2a1e", "rgba(0,0,0,.5)", 0.6);
      R.line(ctx, -5, 2.5, 2, 6, "#4a3826", 1.4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // incoming mortar shells: a glowing ring on the ground that tightens as the shell falls
  G.targets = G.targets.filter((m) => now - m.t0 < m.dur);
  for (const m of G.targets) {
    if (!vis(m.x, m.y, 60)) continue;
    const f = (now - m.t0) / m.dur, R0 = 1.4 * T;
    const pulse = 0.5 + 0.5 * Math.sin(now / 90);
    const lc = m.col === "lightning";
    R.circle(ctx, m.x, m.y, m.r || R0, lc ? `rgba(120,160,255,${0.12 + 0.08 * pulse})` : `rgba(255,120,60,${0.1 + 0.08 * pulse})`, lc ? `rgba(170,200,255,${0.6 + 0.3 * pulse})` : `rgba(255,170,90,${0.55 + 0.3 * pulse})`, 1.6);
    R.circle(ctx, m.x, m.y, (m.r || R0) * (1 - f) + 3, null, lc ? "rgba(220,235,255,.85)" : "rgba(255,230,160,.8)", 1.4);
    R.line(ctx, m.x - 7, m.y, m.x + 7, m.y, "rgba(255,200,120,.8)", 1.2); R.line(ctx, m.x, m.y - 7, m.x, m.y + 7, "rgba(255,200,120,.8)", 1.2);
  }
  // storms breaking: their mark on the ground, under the units (the cloud goes over them in drawBeams)
  G.storms = G.storms.filter((s) => now - s.t0 < s.warn + s.dur + 800);
  for (const s of G.storms) if (vis(s.x, s.y, s.r + 20) && isVisible(s.x, s.y)) R.stormGround(ctx, s, now);
  // Thornwalls (force fields, not entities: snapshot.fd), standing on the ground under the units in both views
  for (const f of G.fields) if (now < f.end + 50 && vis(f.x, f.y, f.r + 30) && isVisible(f.x, f.y)) R.thornField(ctx, f, now, OV.on);
  // resources
  for (const e of G.ents.values()) {
    if (!e.isRes || !vis(e.x, e.y, 60) || (OV.on && OV.hasProp(e.kind))) continue;     // (oblique art: in the depth-sorted pass)
    if (e.kind === "coal") R.coal(ctx, e.x, e.y, Math.min(1, e.hp / e.maxhp), t, e.id);
    else R.vent(ctx, e.x, e.y, Math.min(1, e.hp / e.maxhp), t);
  }
  // remembered enemy buildings in fog
  ctx.globalAlpha = 0.75;
  for (const [id, g] of G.ghosts) {
    const live = G.ents.get(id);
    if (live && entVisible(live)) continue;
    if (!vis(g.x, g.y, g.w * T)) continue;
    if (OV.on && OV.hasBld(g.kind)) { OV.drawBuilding(ctx, { kind: g.kind, ox: g.ox, oy: g.oy, w: g.w, id: id, face: 0 }, myColor(g.owner), now, { ghost: true }); continue; }
    ctx.save(); ctx.translate(g.ox * T, g.oy * T);
    R.building(ctx, g.kind, myColor(g.owner), g.w * T, 0, { face: 0, fl: 0 });
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // selection marks under buildings (a unit's ring is drawn with its shadow, R.unitDecor)
  for (const id of G.sel) {
    const e = G.ents.get(id);
    if (!e || !e.isBld || !entVisible(e)) continue;
    selFootprint(e, selCol(e), t);
  }
  if (G.hover && G.hover.isBld && !G.sel.has(G.hover.id) && entVisible(G.hover)) selFootprint(G.hover, "rgba(255,255,255,.5)", t);
  // the reach of a selected or hovered defence (yours gold, anyone else's red; fainter with more than three selected,
  // as in the 3D overlay)
  const defSel = selected().filter((e) => e.isBld && D.buildings[e.kind] && D.buildings[e.kind].range).length;
  for (const e of new Set([...selected(), G.hover])) {
    if (!e || !e.isBld || !entVisible(e) || (e.extra && e.extra.p !== undefined)) continue;
    const rg = D.buildings[e.kind] && D.buildings[e.kind].range;
    if (rg) rangeRing(e.x, e.y, rg * T, isAlly(e.owner) ? "255,220,120" : "255,90,70", G.sel.has(e.id) ? (defSel > 3 && G.hover !== e ? 0.4 : 1) : 0.6);
  }
  // buildings
  const blds = [...G.ents.values()].filter((e) => e.isBld && vis(e.x, e.y, e.w * T) && entVisible(e)).sort((a, b) => a.y - b.y);
  // a faint ring round your own Tenements marks where their armour / production bonus reaches (only you see it),
  // while one is placed or selected (auraShown)
  for (const e of blds) {
    const au = D.buildings[e.kind].aura;
    if (!au || e.owner !== G.me || (e.extra && e.extra.p !== undefined) || !auraShown(e)) continue;
    auraRing(e.x, e.y, au.radius * T, false, t);
  }
  if (!OV.on) for (const e of blds) drawBld(e, now, t, dt);
  // over your town halls: workers on each resource / how many saturate it
  if (!OV.on) satLabels(blds);
  // units
  const allUnits = [...G.ents.values()].filter((e) => !e.isBld && !e.isRes && vis(e.x, e.y, 60) && entVisible(e)).sort((a, b) => a.y - b.y);
  const units = allUnits;
  const air = allUnits.filter((e) => e.air);
  overdriveAuras(allUnits, t);                                  // Landship Boiler Overdrive: its reach and the glow under units inside
  // aircraft shadows are drawn on the ground before ground units
  for (const e of air) {
    const low = (e.kind === "roc" && (e.fl & (1 << 18)) ? 0.35 : 1) * (e.alt ?? 1);   // diving / a dragon landing: shadow closes in under it
    if (OV.on) obAirShadow(e, now);
    else R.airShadow(ctx, e, myColor(e.owner), low);            // its shape on the ground, ringed in the owner's colour
  }
  if (!OV.on) for (const e of allUnits.filter((e) => !e.air)) {
    const col = myColor(e.owner);
    // shadow, owner ring (not round an enemy's cloaked unit), selection / hover ring
    R.unitDecor(ctx, e, col, { sel: G.sel.has(e.id) ? selCol(e) : null, hover: G.hover === e, ring: !(e.fl & (1 << 16)) || e.owner === G.me });
    drawUnitBody(ctx, e, col, now, t, true);
    unitAfter(e, t, now, dt);
  }
  else obAfter = obliquePass(blds, allUnits.filter((e) => !e.air), now, t, dt, vis);
  // shots, aircraft, beams and bolts, particles. In the oblique view at dusk and at night (lighting.js) the light map
  // goes over what is lit (the sorted pass, aircraft, smoke and debris) and what makes its own light is drawn after it
  // (tracers and shells, beams, bolts, fire, sparks, flashes); otherwise in the usual order
  if (!lit) {
    drawShots(now);
    drawAir(air, now, t, dt);
    drawBeams(now);
    drawParticles(dt, vis, 0);
    obAfter && obAfter();
  } else {
    drawAir(air, now, t, dt);
    drawParticles(dt, vis, 1);
    effectLights(now);
    LIGHT.apply(ctx, { glow: G.terrainCanvas.glow, mapW: G.w * T, mapH: G.h * T, view: [vx0, vy0, vw, vh] });
    drawShots(now);
    drawBeams(now);
    drawParticles(dt, vis, 2);
    obAfter && obAfter();
  }

  // production bubbles over your own working buildings
  for (const e of blds) {
    if (e.owner !== G.me || !e.extra || !e.extra.q || !e.extra.q.length) continue;
    const [k, pct] = e.extra.q[0];
    // on the building's top-right corner (clear of the worker count over halls and of the health bar)
    const bx = (e.ox + e.w) * T - 8, by = e.oy * T + 16 - (OV.on ? bldOver(e) : 0);
    R.circle(ctx, bx, by, 13, "rgba(20,14,8,.85)", "rgba(236,208,138,.5)", 1.2);
    ctx.beginPath(); ctx.arc(bx, by, 13, -Math.PI / 2, -Math.PI / 2 + R.TAU * pct / 100);
    ctx.strokeStyle = "#8fe07a"; ctx.lineWidth = 3; ctx.stroke();
    ctx.drawImage(R.icon(k, myColor(G.me), 48), bx - 10, by - 10, 20, 20);
    if (e.extra.q.length > 1) {
      ctx.font = "bold 10px Cinzel, serif"; ctx.fillStyle = "#ffe9a8"; ctx.strokeStyle = "#000"; ctx.lineWidth = 3;
      ctx.strokeText("+" + (e.extra.q.length - 1), bx + 11, by + 12); ctx.fillText("+" + (e.extra.q.length - 1), bx + 11, by + 12);
    }
  }
  // health bars
  // (on everything, or only while hurt, selected or hovered: see showBar)
  for (const e of [...blds, ...units]) {
    const ba = showBar(e);
    if (!ba) continue;
    const f = e.hp / e.maxhp, cons = e.isBld && e.extra && e.extra.p !== undefined;
    const bw = e.isBld ? Math.round(e.w * T * 0.62) : Math.round(Math.max(18, Math.min(60, e.r * 2.3)));
    const top = e.isBld ? e.oy * T - 10 - bldOver(e) : e.y - unitTop(e) - 10 + (e.air ? Math.sin(t * 1.6 + e.id) * 1.5 : 0);
    const en = e.ab && e.ab.energy && e.owner === G.me ? e.ab.energy[0] / e.ab.energy[1] : 0;
    ctx.globalAlpha = ba; R.hpBar(ctx, e.x, top, bw, f, e.maxhp, en, barH(e), e.isBld ? bldWhole(e) : null); ctx.globalAlpha = 1;
    if (cons) { ctx.fillStyle = "rgba(10,8,6,.8)"; ctx.fillRect(e.x - bw / 2 - 1, top + 5, bw + 2, 4); ctx.fillStyle = "#ecd08a"; ctx.fillRect(e.x - bw / 2, top + 6, bw * e.extra.p / 100, 2); }
  }
  // sites just placed, until the game's own plan for them shows (the input delay)
  for (const st of FB.sites()) {
    const sz = D.buildings[st.kind].size * T;
    ctx.setLineDash([6, 4]); ctx.strokeStyle = "rgba(236,208,138,.85)"; ctx.lineWidth = 1.5; ctx.strokeRect(st.x - sz / 2, st.y - sz / 2, sz, sz); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(236,208,138,.08)"; ctx.fillRect(st.x - sz / 2, st.y - sz / 2, sz, sz);
  }
  for (const e of G.ents.values()) {
    if (e.owner !== G.me || !isWorker(e) || G.sel.has(e.id) || !Array.isArray(e.extra)) continue;
    for (const [c, x, y, kind] of e.extra) {
      if (c !== "b" || !kind) continue;
      const sz = D.buildings[kind].size * T;
      ctx.setLineDash([6, 4]); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.5; ctx.strokeRect(x - sz / 2, y - sz / 2, sz, sz); ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
  }
  // queued orders of selected units: green = move, red = attack, cyan = gather, gold = repair/build
  const ORDER_COL = { m: "rgba(110,255,110,.75)", a: "rgba(255,80,60,.8)", g: "rgba(95,243,224,.7)", r: "rgba(236,208,138,.8)", b: "rgba(236,208,138,.8)" };
  // (for a big selection only while Shift is held, as when queueing more orders: dozens of lines are just noise)
  const showOrders = G.keys.Shift || G.sel.size <= 12;
  for (const e of showOrders ? mySelected() : []) {
    if (e.isBld || !Array.isArray(e.extra) || !e.extra.length) continue;
    let px = e.x, py = e.y;
    ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 70;          // the dashes march toward the next waypoint
    for (const [c, x, y, kind] of e.extra) {
      R.line(ctx, px, py, x, y, ORDER_COL[c] || "#fff", 1.4);
      px = x; py = y;
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    for (const [c, x, y, kind] of e.extra) {
      if (c === "b" && kind) {
        const sz = D.buildings[kind].size * T;
        ctx.strokeStyle = ORDER_COL.b; ctx.lineWidth = 1.5; ctx.strokeRect(x - sz / 2, y - sz / 2, sz, sz);
        ctx.fillStyle = "rgba(236,208,138,.08)"; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      } else R.circle(ctx, x, y, 3, ORDER_COL[c] || "#fff");
    }
  }
  // rally lines
  for (const e of mySelected()) {
    const rp = e.isBld ? FB.rallyOf(e) : null;
    if (rp) {
      const [rx, ry] = rp;
      // a marching dashed line from the building to a flag in your colour planted at the rally point
      ctx.setLineDash([6, 6]); ctx.lineDashOffset = -now / 60;
      R.line(ctx, e.x, e.y, rx, ry, "rgba(0,0,0,.45)", 3); R.line(ctx, e.x, e.y, rx, ry, "rgba(236,208,138,.85)", 1.5);
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      R.ellipse(ctx, rx, ry, 7, 4, "rgba(0,0,0,.3)", "rgba(236,208,138,.8)", 1.2);
      R.line(ctx, rx, ry, rx, ry - 20, "#2a2018", 2.2); R.line(ctx, rx, ry, rx, ry - 20, "#d8c8a0", 1);
      const wv = Math.sin(now / 180) * 1.5;
      ctx.beginPath(); ctx.moveTo(rx, ry - 20); ctx.quadraticCurveTo(rx + 6, ry - 21 + wv, rx + 12, ry - 17 + wv); ctx.lineTo(rx + 12, ry - 11 + wv);
      ctx.quadraticCurveTo(rx + 6, ry - 15 + wv, rx, ry - 12); ctx.closePath();
      ctx.fillStyle = myColor(G.me); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  // command markers
  G.markers = G.markers.filter((mk) => now - mk.t < (mk.ent ? 700 : 500));
  for (const mk of G.markers) {
    if (!mk.ent) continue;
    const e = G.ents.get(mk.ent); if (!e) continue;
    const f = (now - mk.t) / 700, rr = (e.isBld ? e.w * T * 0.62 : e.r + 6) * (1.25 - f * 0.25);
    R.ellipse(ctx, e.x, e.isBld ? e.y : e.y + 2, rr, rr * 0.8, null, mk.col, 2.5 * (1 - f) + 0.5);
  }
  // a ground order: a ring closing in with four chevrons pointing at the spot (an attack order adds a cross)
  for (const mk of G.markers) {
    if (mk.ent) continue;
    const f = (now - mk.t) / 500, rr = 14 * (1 - f) + 4, a = 1 - f * f;
    ctx.globalAlpha = a;
    R.ellipse(ctx, mk.x, mk.y, rr, rr * 0.7, null, "rgba(0,0,0,.45)", 3.5);
    R.ellipse(ctx, mk.x, mk.y, rr, rr * 0.7, null, mk.col, 1.8);
    for (let k = 0; k < 4; k++) {
      const an = k * Math.PI / 2 + Math.PI / 4, cx = mk.x + Math.cos(an) * (rr + 5), cy = mk.y + Math.sin(an) * (rr + 5) * 0.7;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(an + 0.7) * 4, cy + Math.sin(an + 0.7) * 3); ctx.lineTo(cx - Math.cos(an) * 3, cy - Math.sin(an) * 2.1); ctx.lineTo(cx + Math.cos(an - 0.7) * 4, cy + Math.sin(an - 0.7) * 3);
      ctx.strokeStyle = mk.col; ctx.lineWidth = 1.8; ctx.stroke();
    }
    if (mk.col === "#ff5040") { R.line(ctx, mk.x - 4, mk.y - 3, mk.x + 4, mk.y + 3, mk.col, 2); R.line(ctx, mk.x + 4, mk.y - 3, mk.x - 4, mk.y + 3, mk.col, 2); }
    ctx.globalAlpha = 1;
  }
  // placement ghost
  if (G.mode && G.mode.type === "build" && m.in && m.canvas) {
    const kind = G.mode.kind, s = D.buildings[kind].size;
    const [tx, ty] = placementOrigin(kind, mwx, mwy);
    const ok = canPlace(kind, tx, ty);
    if (D.buildings[kind].aura) auraRing((tx + s / 2) * T, (ty + s / 2) * T, D.buildings[kind].aura.radius * T, true, t);   // where the new Tenement's bonus will reach
    // Court buildings grow only on their owner's Bloom: round the cursor each free tile of it is marked (a faint
    // square, fading with distance), so exactly where the building may stand reads at a glance
    if (D.buildings[kind].needsBloom) {
      const RAD = 7, cx = tx + s / 2, cy = ty + s / 2, mine = G.me + 1;
      ctx.lineWidth = 1;
      for (let y = Math.max(0, Math.floor(cy - RAD)); y < Math.min(G.h, Math.ceil(cy + RAD)); y++) for (let x = Math.max(0, Math.floor(cx - RAD)); x < Math.min(G.w, Math.ceil(cx + RAD)); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), j = y * G.w + x;
        if (d > RAD || G.bloom[j] !== mine || G.blocked[j]) continue;
        const a = Math.min(1, 1.4 * (1 - d / RAD));
        ctx.fillStyle = `rgba(150,255,180,${0.12 * a})`; ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
        ctx.strokeStyle = `rgba(200,255,210,${0.4 * a})`; ctx.strokeRect(x * T + 2.5, y * T + 2.5, T - 5, T - 5);
      }
    }
    ctx.globalAlpha = 0.55;
    if (OV.on && OV.hasBld(kind)) OV.drawBuilding(ctx, { kind, ox: tx, oy: ty, w: s, id: 0, face: 0 }, myColor(G.me), now, { ghost: true });
    else { ctx.save(); ctx.translate(tx * T, ty * T); R.building(ctx, kind, myColor(G.me), s * T, t, { face: 0, fl: 0 }); ctx.restore(); }
    ctx.globalAlpha = 1;
    for (let y = ty; y < ty + s; y++) for (let x = tx; x < tx + s; x++) {
      let free = kind === "pump" ? ok : (x >= 0 && y >= 0 && x < G.w && y < G.h && !G.blocked[y * G.w + x]);
      if (free) { const bl = G.bloom[y * G.w + x]; if ((bl && bl !== G.me + 1 && G.faction === "court") || (D.buildings[kind].needsBloom && bl !== G.me + 1)) free = false; }
      if (free && D.buildings[kind].townhall) {
        for (const r of G.ents.values()) if (r.isRes && x >= r.ox - 3 && x < r.ox + r.w + 3 && y >= r.oy - 3 && y < r.oy + r.h + 3) { free = false; break; }
      }
      ctx.fillStyle = free ? "rgba(80,255,80,.22)" : "rgba(255,60,40,.35)";
      ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
    }
    if (D.buildings[kind].range) rangeRing((tx + s / 2) * T, (ty + s / 2) * T, D.buildings[kind].range * T, "255,220,120", 1);
  }
  // map edge
  ctx.strokeStyle = "#000"; ctx.lineWidth = 6; ctx.strokeRect(-3, -3, G.w * T + 6, G.h * T + 6);
  // fog: its layer placed with the world (whole device pixels, as the canvas), or drawn here (?foglayer=0)
  if (FOG_DOM) {
    const at = `matrix(${T * z},0,0,${T * z},${wtx / dpr},${wty / dpr})`;
    if (fogLayer.at !== at) { fogLayer.at = at; fogLayer.style.transform = at; }
  } else {
    ctx.imageSmoothingEnabled = true;
    // only the tiles on screen (plus a margin so the smoothed edge stays right)
    const fx = Math.max(0, Math.floor(vx0 / T) - 1), fy = Math.max(0, Math.floor(vy0 / T) - 1);
    const fw = Math.min(G.w, Math.ceil((vx0 + vw) / T) + 1) - fx, fh = Math.min(G.h, Math.ceil((vy0 + vh) / T) + 1) - fy;
    if (fw > 0 && fh > 0) ctx.drawImage(G.fogSoft || G.fogCanvas, fx, fy, fw, fh, fx * T, fy * T, fw * T, fh * T);
  }
  // over the fog: on the canvas over the fog layer (cleared when anything was drawn on it), or on this one
  const dragBox = G.drag && (Math.abs(G.drag.x1 - G.drag.x0) > 4 || Math.abs(G.drag.y1 - G.drag.y0) > 4);
  const topNeed = TUT.active() || !!G.coop || dragBox || (G.mode && G.mode.type === "target");
  let top = ctx;
  if (FOG_DOM) {
    top = octx;
    if (topNeed || overLayer.dirty) { octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, overLayer.width, overLayer.height); overLayer.dirty = topNeed; }
    // (an empty layer is hidden: the compositor would still blend all of it over the screen every frame)
    if (overLayer.shown !== topNeed) { overLayer.shown = topNeed; overLayer.style.visibility = topNeed ? "visible" : "hidden"; }
    octx.setTransform(K, 0, 0, K, wtx, wty);
  }
  if (topNeed) {
    TUT.drawWorld(top, now);                // the tutorial's rings round what a lesson is about
    coopDrawWorld(top, now);                // a co-op mission's markers
  }
  if (OV.on) OV.endBoxes();
  { const fms = performance.now() - ft0, st = OV.frameTime(fms); if (lit) LIGHT.watch(st, OV.baking, performance.now()); }
  if (OV.on) OV.bakeAhead();                // (what the frame left of its bake budget goes to baking ahead)  // (the world layer's cost, both views: OV.timing() in the console)

  frameScreen(now, dt, top, dragBox, topNeed);
}
// the frame's screen-space part, in every view: the drag box, the tutorial's and a mission's pointers, the cursor,
// the target mode's label, the minimap and the HUD
function frameScreen(now, dt, top, dragBox, topNeed) {
  const dpr = devicePixelRatio, m = G.mouse;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  top.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (dragBox) {
    const d = G.drag;
    top.fillStyle = "rgba(120,255,120,.08)"; top.strokeStyle = "#7f7"; top.lineWidth = 1;
    top.fillRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
    top.strokeRect(Math.min(d.x0, d.x1) + 0.5, Math.min(d.y0, d.y1) + 0.5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
  }
  if (topNeed) {
    TUT.drawScreen(top, now);               // and its arrows
    coopDrawScreen(top, now);               // a co-op mission's pointers and objective panel
  }
  // cursor: the system's own pointer, drawn by the operating system wherever the mouse is (CURSORS: the game's art as
  // CSS cursors), its shape chosen here once a frame from what the mouse is over and the order being given
  const cur = cursorState();
  const cls = "c-" + cur;
  if (canvas.className !== cls) canvas.className = cls;
  LOCK.setTarget(cur);
  if (G.mode && G.mode.type === "target") {
    top.font = "bold 13px Cinzel, serif"; top.fillStyle = "#ffe9a8"; top.strokeStyle = "#000"; top.lineWidth = 3;
    const label = { move: "Move", amove: "Attack", patrol: "Patrol", gather: "Gather", repair: "Repair", rally: "Rally", snipe: "Snipe", unload: "Unload", ground: "Attack Ground", entangle: "Entangle", mirror: "Mirror Step", lightning: "Call Lightning", roots: "Grasping Roots", blight: "Blight", sacrifice: "Sacrifice to the Roost", inferno: "Inferno Sweep", thornwall: "Thornwall" }[G.mode.cmd] || "";
    top.strokeText(label, m.x + 14, m.y + 22); top.fillText(label, m.x + 14, m.y + 22);
  }

  drawMinimap(now);
  uiTimer += dt;
  if (uiTimer > 0.15) { uiTimer = 0; renderTop(); renderPanel(); renderGroups(); renderQuick(); TUT.update(); }
  renderCard();
}

// The minimap: the map, vision, resources, remembered buildings and every dot change only with a snapshot, so they
// are drawn into G.mmBase when one is applied (or the selection changed), and each frame copies that and adds what
// moves on its own (blinking hit marks, pings, a mission's marks, the camera's frame).
function drawMinimap(now) {
  const s = 200 / (G.w * T);
  const selK = G.sel.size + ":" + (G.sel.size ? G.sel.values().next().value : 0);
  // the picture of the map, vision and every dot: redrawn for new snapshots at most four times a second (about
  // 3 ms each time; every snapshot was 15 a second), and at once when the selection or the Bloom changes
  if (!G.mmBase || (G.mmK !== G.lastK && !(now - G.mmT < 250)) || G.mmSel !== selK || G.mmBloom !== G.bloomVer) {
    G.mmK = G.lastK; G.mmSel = selK; G.mmBloom = G.bloomVer; G.mmT = now;
    if (!G.mmBase) { G.mmBase = document.createElement("canvas"); G.mmBase.width = G.mmBase.height = 200; }
    minimapBase(G.mmBase.getContext("2d"), s);
  }
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.drawImage(G.mmBase, 0, 0);
  minimapLive(now, s);
}
// The Bloom on the minimap: its colour over the ground, and a pale rim a pixel wide just outside its edge, so its
// extent reads at that size (redrawn only when the Bloom changes, then one copy per minimap)
function minimapBloom() {
  if (G.mmBloomC && G.mmBloomV === G.bloomVer) return G.mmBloomC;
  if (!G.mmBloomC) { G.mmBloomC = document.createElement("canvas"); G.mmBloomC.width = G.mmBloomC.height = 200; }
  G.mmBloomV = G.bloomVer;
  const g = G.mmBloomC.getContext("2d"), m = G.bloomCanvas;
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.imageSmoothingEnabled = true;
  g.clearRect(0, 0, 200, 200);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(m, dx, dy, 200, 200);    // grown by a pixel...
  g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(255,236,255,.5)"; g.fillRect(0, 0, 200, 200);
  g.globalCompositeOperation = "destination-out"; g.drawImage(m, 0, 0, 200, 200);                    // ...less itself: the rim
  g.globalCompositeOperation = "destination-over"; g.globalAlpha = 0.6; g.drawImage(m, 0, 0, 200, 200);
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  return G.mmBloomC;
}
function minimapBase(mctx, s) {
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, 200, 200);
  mctx.imageSmoothingEnabled = true;
  // greyed map everywhere, full colour only where we currently have vision
  mctx.drawImage(G.mmGray, 0, 0);
  const tc = G.mmTmp.getContext("2d");
  tc.globalCompositeOperation = "source-over";
  tc.clearRect(0, 0, 200, 200);
  tc.drawImage(G.mmColor, 0, 0);
  tc.globalCompositeOperation = "destination-in";
  tc.imageSmoothingEnabled = true;
  tc.drawImage(G.visCanvas, 0, 0, 200, 200);
  tc.globalCompositeOperation = "source-over";
  mctx.drawImage(G.mmTmp, 0, 0);
  mctx.drawImage(G.unexCanvas, 0, 0, 200, 200);
  if (G.bloomVer) mctx.drawImage(minimapBloom(), 0, 0);
  for (const e of G.ents.values()) {
    if (!e.isRes || !entVisible(e)) continue;                  // blind maps: only resources already scouted
    mctx.fillStyle = e.kind === "coal" ? "#111" : "#5ff3e0";
    mctx.fillRect(e.ox * T * s, e.oy * T * s, Math.max(2, e.w * T * s), Math.max(2, e.h * T * s));
  }
  // enemy buildings we've seen before but can't see now
  for (const [id, g] of G.ghosts) {
    const live = G.ents.get(id);
    if (live && entVisible(live)) continue;
    const x = g.ox * T * s, y = g.oy * T * s, sz = g.w * T * s;
    mctx.globalAlpha = 0.75; mctx.fillStyle = myColor(g.owner); mctx.fillRect(x, y, sz, sz);
    mctx.globalAlpha = 1; mctx.strokeStyle = "rgba(255,255,255,.55)"; mctx.lineWidth = 0.8; mctx.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
  }
  for (const e of G.ents.values()) {
    if (e.isRes || !entVisible(e)) continue;
    if (e.kind === "relic") { (G.relicMM || (G.relicMM = new Map())).set(e.id, { x: e.x, y: e.y, ctrl: e.extra && e.extra.ctrl != null ? e.extra.ctrl : null }); continue; }
    mctx.fillStyle = e.neutral ? (e.extra && e.extra.ctrl != null ? myColor(e.extra.ctrl) : "#b080e0") : myColor(e.owner);
    if (e.isBld) {
      mctx.fillRect(e.ox * T * s, e.oy * T * s, e.w * T * s, e.h * T * s);
      mctx.strokeStyle = isFriend(e.owner) ? "#d8f0ff" : "#000"; mctx.lineWidth = 0.6; mctx.strokeRect(e.ox * T * s, e.oy * T * s, e.w * T * s, e.h * T * s);   // allies' outlined light
    } else {
      // a unit: a dot in its owner's colour on a dark backing so it reads on any ground (aircraft a little larger)
      const r = Math.max(2.2, e.r * s * 1.4) + (e.air ? 0.8 : 0);
      const c = mctx.fillStyle;
      mctx.fillStyle = "rgba(0,0,0,.7)"; mctx.fillRect(e.x * s - r / 2 - 0.6, e.y * s - r / 2 - 0.6, r + 1.2, r + 1.2);
      mctx.fillStyle = c; mctx.fillRect(e.x * s - r / 2, e.y * s - r / 2, r, r);
      if (G.sel.has(e.id)) { mctx.fillStyle = "rgba(255,255,255,.85)"; mctx.fillRect(e.x * s - 0.6, e.y * s - 0.6, 1.2, 1.2); }
    }
  }
  // Relic Engines: a mark of their own over everything (the owner: "too unnoticable on the minimap"; a 2 x 2 tile square
  // was three pixels of yellow): a diamond in a dark ring, amber while nobody holds it, the holder's colour once held;
  // where it was last seen, a little dimmer while out of sight
  // (5.2 px across on any map was lost among the orange vents of a volcanic map: a little larger, and a pale hairline
  // outside the dark ring so it holds on dark ground as well as on snow)
  if (G.relicMM) for (const [id, r] of G.relicMM) {
    const live = G.ents.get(id), seen = live && entVisible(live), x = r.x * s, y = r.y * s, R = 6.2;
    mctx.globalAlpha = seen ? 1 : 0.7;
    mctx.beginPath(); mctx.arc(x, y, R + 2.4, 0, Math.PI * 2); mctx.lineWidth = 0.8; mctx.strokeStyle = "rgba(255,240,200,.55)"; mctx.stroke();
    mctx.beginPath(); mctx.arc(x, y, R + 2, 0, Math.PI * 2); mctx.fillStyle = "rgba(0,0,0,.6)"; mctx.fill();
    mctx.lineWidth = 1.2; mctx.strokeStyle = r.ctrl != null ? myColor(r.ctrl) : "#ffd060"; mctx.beginPath(); mctx.arc(x, y, R, 0, Math.PI * 2); mctx.stroke();
    mctx.beginPath(); mctx.moveTo(x, y - R * 0.7); mctx.lineTo(x + R * 0.55, y); mctx.lineTo(x, y + R * 0.7); mctx.lineTo(x - R * 0.55, y); mctx.closePath();
    mctx.fillStyle = r.ctrl != null ? myColor(r.ctrl) : "#ffc840"; mctx.fill(); mctx.lineWidth = 0.8; mctx.strokeStyle = "#1a1208"; mctx.stroke();
    mctx.globalAlpha = 1;
  }
}
function minimapLive(now, s) {
  // where you are being hit off screen: a red square blinking for two seconds
  if (G.hitMarks) {
    G.hitMarks = G.hitMarks.filter((h) => now - h.t < 2000);
    for (const h of G.hitMarks) {
      if (Math.floor((now - h.t) / 160) % 2) continue;
      mctx.fillStyle = "rgba(255,60,40,.9)"; mctx.fillRect(h.x * s - 3.5, h.y * s - 3.5, 7, 7);
      mctx.strokeStyle = "#fff"; mctx.lineWidth = 1; mctx.strokeRect(h.x * s - 4, h.y * s - 4, 8, 8);
    }
  }
  G.pings = G.pings.filter((p) => now - p.t < 3000);
  for (const p of G.pings) {
    // (a ping is stamped with performance.now() while a frame's own now is the frame's start, earlier by a long frame:
    // a negative age gave a negative radius, which arc() throws on)
    const f = (Math.max(0, now - p.t) % 1000) / 1000;
    mctx.beginPath(); mctx.arc(p.x * s, p.y * s, 4 + f * 14, 0, Math.PI * 2);
    mctx.strokeStyle = `rgba(${p.col || "255,70,50"},${1 - f})`; mctx.lineWidth = 2; mctx.stroke();
  }
  if (G.coop) coopMinimap(now, s);
  if (V3B.on) { V3B.mod.minimapFrame(mctx, s); return; }          // view3d: the ground the 3D camera shows
  mctx.strokeStyle = "#fff"; mctx.lineWidth = 1;
  mctx.strokeRect(G.cam.x * s, G.cam.y * s, viewW() * s, (innerHeight - hudPx() + 10) / G.cam.z * s);
}

// =====================================================================================
// Co-op missions (the sim's coop.js section): the room's mode control and briefing, then in the game the objective
// panel, announcements, minimap pings, the pointer toward the current event, the rails, and the mission result.
// The sim sends: start.coop (title, level, rail lines), snapshot.co (counters and timers, when they change),
// events ["coop", "say" | "ping", ...] and over.coop (the result). Nothing here decides anything.
// =====================================================================================
// ping colours by kind: a run, a raid leaving a fortress, the courier, a patrol setting out, a post the Syndicate's
// engineers are on their way to fortify, and results
const CO_COL = { train: "255,196,84", wave: "255,84,60", bonus: "120,222,255", patrol: "255,150,90", post: "200,150,255", bad: "255,84,60", good: "150,240,130",
  obj: "255,170,60", soon: "255,224,130", colossus: "255,110,40" };      // (the last three: the siege's errands and its machine)
const coClock = (ticks) => { const s = Math.max(0, Math.ceil(ticks / ((G && G.hz) || 30))); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

// ---- lobby: the title menu's entry, and the room panel in co-op mode
let coopPending = false;
function startCoopRoom() {
  if (roomState) { if (roomState.host === roomState.you) send({ t: "mode", mode: "coop" }); return; }
  if (ws && !ws.remote && ws.readyState === 1 && me.id != null) { send({ t: "coop" }); return; }
  coopPending = true;
  connect();
}
function coopRoom(r) {
  const host = r.host === r.you, co = r.coop || null;
  // Versus / Co-op: the host's choice, shown to everyone
  const row = $("modeRow"); row.innerHTML = "";
  for (const [mode, label, title] of [["versus", "Versus", "Commanders fight each other, alone or in teams"], ["coop", "Co-op Mission", "Two allied commanders against a scripted enemy, with objectives to complete together"]]) {
    const b = document.createElement("button"); b.type = "button";
    const on = (co ? "coop" : "versus") === mode;
    b.className = "modebtn" + (on ? " on" : ""); b.textContent = label; b.title = title; b.setAttribute("aria-pressed", String(on));
    b.disabled = !host && !on;
    if (host) b.onclick = () => { if (!on) send({ t: "mode", mode }); };
    row.appendChild(b);
  }
  $("roomPanel").classList.toggle("coop", !!co);
  const brief = $("coopBrief"), notes = $("coopNotes"), start = $("startBtn");
  brief.classList.toggle("hidden", !co); notes.classList.toggle("hidden", !co);
  if (!co) { brief.innerHTML = notes.innerHTML = ""; if (!start.dataset.armed) start.textContent = "Commence Battle"; return; }
  start.textContent = "Begin Mission";
  $("soloWarn").classList.add("hidden");
  $("roomCount").textContent = `${r.slots.length} of ${co.seats} commanders`;
  $("addAIBtn").disabled = r.slots.length >= co.seats;
  // the second seat while it is empty
  if (r.slots.length < co.seats) {
    const d = document.createElement("div"); d.className = "slot open"; d.setAttribute("role", "listitem"); d.style.borderColor = COLORS[r.slots.length];
    d.innerHTML = `<div class="who"><span class="nm">Open seat</span></div><span class="muted opennote">a friend can join it, or an Automaton takes it${host ? " (+ Automaton, or just begin)" : ""}</span>`;
    $("slots").appendChild(d);
  }
  $("mapRow").innerHTML = `<span class="mapname">${esc(co.map)} <small class="muted">(co-op)</small></span>`;
  // beside the map: the mission, its difficulty and the objective in a line; under the seats: the briefing
  brief.innerHTML = `<h3>${esc(co.title)}</h3>`;
  // which mission (when there is more than one): the host's choice
  if (co.missions && co.missions.length > 1) {
    const mr = document.createElement("div"); mr.className = "codiff";
    mr.insertAdjacentHTML("beforeend", "<span>Mission</span>");
    mr.appendChild(host ? optSelect("Mission", co.missions.map(([id, title]) => [id, title]), co.mission, (v) => send({ t: "mission", id: v }))
      : tagEl(co.title));
    brief.appendChild(mr);
  }
  const dr = document.createElement("div"); dr.className = "codiff";
  dr.insertAdjacentHTML("beforeend", "<span>Difficulty</span>");
  dr.appendChild(host ? optSelect("Mission difficulty", co.levels, co.diff, (v) => send({ t: "difficulty", level: v }))
    : tagEl((co.levels.find((l) => l[0] === co.diff) || ["", co.diff])[1]));
  brief.appendChild(dr);
  const [goal, figs] = co.goal || ["Destroy {0} trains. The mission fails if {1} get through.", [co.need, co.lose]];
  brief.insertAdjacentHTML("beforeend", `<p class="coobj">${esc(goal).replace(/\{(\d+)\}/g, (m, i) => `<b>${esc(String(figs[i]))}</b>`)}</p>` +
    `<p class="small foe"><span class="swatch" style="background:${esc(co.color)}"></span>Against the ${esc(co.enemy)}</p>`);
  notes.innerHTML = `<h3>Briefing</h3><ul>` + co.brief.map((t) => `<li>${esc(t)}</li>`).join("") + `</ul>`;
  // (the rail lines are painted into the map picture itself: R.mapPreview with tracks, so the large view has them too)
  if (r.preview) $("mapPreview").setAttribute("aria-label", co.roads && co.roads.length
    ? "Mission map: Bellwether Keep at the south end of the pass, the Cinderworks at the north end, the Causeway between them; the commanders' bases on the plateaus either side"
    : "Mission map: the two commanders share a plateau in the middle; rail lines run past it to the north and south, each watched by a Syndicate fortress at the map's edge");
}

// ---- the game
function coopStart(m) {
  const co = m.coop || null;
  $("coopPanel").classList.toggle("hidden", !co);
  $("coopSay").innerHTML = "";
  $("coopVoice").classList.add("hidden");
  if (!co) return;
  G.coop = { info: co, st: null, pings: [], hudT: 0, rail: new Uint8Array(G.w * G.h) };
  coopFoldSetup();
  if (co.kind === "siege") { siegeStart(co); siegeHud(); return; }
  // no building on or beside the rails (the sim's rule, CoopDirector.rail)
  for (const tk of co.tracks) for (let i = 0; i + 1 < tk.pts.length; i++) {
    const [x0, y0] = tk.pts[i], [x1, y1] = tk.pts[i + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10);
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
      for (let ty = Math.floor(y / T - 1.4); ty <= Math.floor(y / T + 1.4); ty++) for (let tx = Math.floor(x / T - 1.4); tx <= Math.floor(x / T + 1.4); tx++) {
        if (tx >= 0 && ty >= 0 && tx < G.w && ty < G.h && Math.hypot((tx + 0.5) * T - x, (ty + 0.5) * T - y) <= 1.5 * T) G.coop.rail[ty * G.w + tx] = 1;
      }
    }
  }
  R.rails(G.terrainCanvas, co.tracks, T, G.terrain, G.w);         // (paintTerrain repaints them after a view change)
  G.terrainVer = (G.terrainVer || 0) + 1;                         // (the ground's cached tiles are stale)
  coopHud();
}
function coopBlocked(b) { const r = G.coop.rail; for (let i = 0; i < r.length; i++) if (r[i]) b[i] = 3; }
function coopSnap(co) {
  const c = G.coop; if (!c) return;
  c.st = co;
  // trains and the courier are tougher than their kind's data says: the sim tells their real full health
  for (const [id, hp] of co.hp) { const e = G.ents.get(id); if (e) e.maxhp = hp; }
}
function coopEvent(ev) {
  const c = G.coop; if (!c) return;
  if (ev[1] === "voice") return siegeVoice(ev[2], ev[3]);
  if (ev[1] === "say") {
    const [, , text, cls] = ev, box = $("coopSay");
    const d = document.createElement("div"); d.className = cls || "info"; d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 800); }, cls === "info" ? 7000 : 5500);
    SFX.play(cls === "warn" ? "alert" : cls === "good" ? "complete" : cls === "bad" ? "error" : "click", cls === "warn" ? 0.7 : 0.6);
  } else if (ev[1] === "ping") {
    c.pings.push({ x: ev[2], y: ev[3], kind: ev[4], t: performance.now(), dur: (ev[5] || 6) * 1000 });
  }
}
// the things the mission wants looked at right now: [x, y, kind, label, entity or null, direction]
function coopTargets() {
  if (G.coop && G.coop.info.kind === "siege") return siegeTargets();
  const c = G.coop, st = c && c.st, out = [];
  if (!st || G.over) return out;
  for (const [id, , , no] of st.tr) { const e = G.ents.get(id); if (e) out.push([e.x, e.y, "train", "Train " + no, e]); }
  if (st.w) for (const [ti, dir] of st.w) {
    const p = c.info.tracks[ti].pts, q = dir > 0 ? p[0] : p[p.length - 1];
    out.push([q[0], q[1], "train", coClock(st.nt - G.tick), null, dir]);
  }
  if (st.b[2] != null) { const e = G.ents.get(st.b[2]); if (e) out.push([e.x, e.y, "bonus", "Courier", e]); }
  return out;
}
// The objectives panel at the top left is folded and unfolded by the small button in its title (remembered in
// localStorage "ba_coop_fold"), and on a short window (under COOP_SHORT px, as 1280x720) it is condensed by itself
// (style.css #coopPanel.compact): the Siege's panel took 240 x 410 px of a 720 p battlefield (play-test, Dec 2026).
// Condensed, the Siege keeps the Colossus, the Keep, every errand on one line with the note of only the errand under
// way; the Nightrail Run drops its pips.
// Folded, either keeps the title, the timers and what is under way now.
const COOP_SHORT = 820;
function coopFoldSetup() {
  const el = $("coopPanel");
  let f = false; try { f = localStorage.getItem("ba_coop_fold") === "1"; } catch (e) { /* not kept */ }
  el.classList.toggle("folded", f);
  // (on the press, not the click: the panel's HTML is rewritten whenever a timer in it ticks, and a button replaced
  // between press and release gets no click)
  el.onpointerdown = (ev) => {
    if (!ev.target.closest(".cofold") || ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    const on = !el.classList.contains("folded"); el.classList.toggle("folded", on);
    try { localStorage.setItem("ba_coop_fold", on ? "1" : "0"); } catch (e) { /* not kept */ }
    if (G && G.coop) G.coop.hudHtml = "";
  };
}
const coopFoldBtn = () => `<button class="cofold" type="button" title="Fold or unfold the objectives" aria-label="Fold or unfold the objectives">${$("coopPanel").classList.contains("folded") ? "\u25B8" : "\u25BE"}</button>`;
function coopHud() {
  $("coopPanel").classList.toggle("compact", innerHeight < COOP_SHORT);
  if (G.coop.info.kind === "siege") { siegeHud(); coopHudMenu(G.coop.info); return; }
  const c = G.coop, co = c.info, st = c.st, el = $("coopPanel");
  const pips = (n, of, cls) => `<span class="pips ${cls}">` + Array.from({ length: of }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("") + "</span>";
  let h = `<div class="cotitle">${esc(co.title)}<span><i class="lvl">${esc(co.levelName)}</i>${coopFoldBtn()}</span></div>`;
  const d = st ? st.d : 0, x = st ? st.x : 0, b = st ? st.b : [0, 0, null, 0, 0];
  h += `<div class="coobj main${d >= co.need ? " done" : ""}"><b>Destroy the Nightrail trains</b><em>${d} / ${co.need}</em>${pips(d, co.need, "good")}</div>`;
  h += `<div class="coobj esc${x ? " hot" : ""}"><b>Trains that got through</b><em>${x} / ${co.lose}</em>${pips(x, co.lose, "bad")}</div>`;
  h += `<div class="coobj bonus${b[2] != null ? " live" : ""}"><b>Bonus: bring down the courier airship</b><em>${b[0]} / ${co.bonusOf}</em>` +
    (b[2] != null ? `<small>crossing now: ${coClock(b[3] - G.tick)} left</small>` : b[4] ? "<small>approaching…</small>" : b[1] >= co.bonusOf ? "" : "<small>watch for it</small>") + "</div>";
  if (st) {
    for (const [id, ti, dir, no] of st.tr) {
      const e = G.ents.get(id), f = e ? Math.max(0, Math.min(1, e.hp / (e.maxhp || 1))) : 0;
      h += `<div class="cotrain"><b>Train ${no}</b> ${esc(co.tracks[ti].name)}, ${dir > 0 ? "eastbound" : "westbound"}<span class="bar"><i style="width:${Math.round(f * 100)}%"></i></span></div>`;
    }
    const where = st.w ? st.w.map(([ti, dir]) => `${esc(co.tracks[ti].name)} from the ${dir > 0 ? "west" : "east"}`).join(" · ") : "";
    if (!G.over) h += `<div class="conext${st.w ? " warn" : ""}">${st.w ? (st.w.length > 1 ? "Trains" : "Train") + " in" : "Next train in"} <b>${coClock(st.nt - G.tick)}</b>${where ? `<small>${where}</small>` : ""}</div>`;
  }
  if (h !== c.hudHtml) { c.hudHtml = h; el.innerHTML = h; }
  coopHudMenu(co);
}
function coopHudMenu(co) {
  // a commander whose base has fallen sees "Defeat" from the ordinary rules: in a mission it isn't over
  if (G.defeated && !G.over && $("overText").textContent === "Defeat") { $("overText").textContent = "Your base has fallen"; $("watchBtn").textContent = "Watch the Mission"; }
  // (and the menu's map line would call the two-commander map a duel)
  const mi = $("mapInfo"); if (mi.textContent.includes("(1v1)")) mi.textContent = mi.textContent.replace("(1v1)", `(co-op mission, ${co.levelName})`);
}
function coopMinimap(now, s) {
  if (G.coop.info.kind === "siege") return siegeMinimap(now, s);
  const c = G.coop;
  // the rail lines, always (they are on the map before anything is explored)
  for (const tk of c.info.tracks) {
    for (const [w, col, dash] of [[2.6, "rgba(0,0,0,.55)", []], [1.2, "rgba(240,224,180,.9)", [3, 3]]]) {
      mctx.beginPath(); tk.pts.forEach(([x, y], i) => (i ? mctx.lineTo(x * s, y * s) : mctx.moveTo(x * s, y * s)));
      mctx.lineWidth = w; mctx.strokeStyle = col; mctx.setLineDash(dash); mctx.stroke();
    }
    mctx.setLineDash([]);
  }
  c.pings = c.pings.filter((p) => now - p.t < p.dur);
  for (const p of c.pings) {
    const f = (Math.max(0, now - p.t) % 1200) / 1200, col = CO_COL[p.kind] || CO_COL.train;   // (age >= 0: see minimapLive)
    mctx.beginPath(); mctx.arc(p.x * s, p.y * s, 3 + f * 13, 0, Math.PI * 2);
    mctx.strokeStyle = `rgba(${col},${1 - f})`; mctx.lineWidth = 2; mctx.stroke();
  }
  for (const [x, y, kind, , e, dir] of coopTargets()) {
    const col = CO_COL[kind], bl = 0.65 + 0.35 * Math.sin(now / 160);
    mctx.save(); mctx.translate(x * s, y * s);
    if (e) { mctx.rotate(Math.PI / 4); mctx.fillStyle = `rgba(${col},${bl})`; mctx.strokeStyle = "#000"; mctx.lineWidth = 1; mctx.fillRect(-3.5, -3.5, 7, 7); mctx.strokeRect(-3.5, -3.5, 7, 7); }
    else {
      // a tunnel the next train comes out of: an arrow pointing the way it will run
      mctx.scale(dir, 1); mctx.fillStyle = `rgba(${col},${bl})`; mctx.strokeStyle = "#000"; mctx.lineWidth = 1;
      mctx.beginPath(); mctx.moveTo(-2, -6); mctx.lineTo(9, 0); mctx.lineTo(-2, 6); mctx.closePath(); mctx.fill(); mctx.stroke();
    }
    mctx.restore();
  }
}
function coopDrawWorld(ctx, now) {
  const c = G.coop; if (!c) return;
  if (c.info.kind === "siege") return siegeDrawWorld(ctx, now);
  const st = c.st;
  // an announced run: chevrons running out of the tunnel along the line, and the countdown over it
  if (st && st.w && !G.over) for (const [ti, dir] of st.w) {
    const p = c.info.tracks[ti].pts, n = p.length;
    for (let k = 0; k < 7; k++) {
      const i = Math.min(n - 2, 1 + k * 2), a = dir > 0 ? p[i] : p[n - 1 - i], b = dir > 0 ? p[i + 1] : p[n - 2 - i];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), ph = ((now / 140 - k) % 7 + 7) % 7, al = ph < 2 ? 1 - ph / 2 : 0.15;
      ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(-9, -15); ctx.lineTo(7, 0); ctx.lineTo(-9, 15);
      ctx.strokeStyle = `rgba(${CO_COL.train},${0.25 + 0.75 * al})`; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
      ctx.restore();
    }
    const q = dir > 0 ? p[0] : p[n - 1];
    ctx.font = "bold 22px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "#000"; ctx.fillStyle = `rgb(${CO_COL.train})`;
    const txt = coClock(st.nt - G.tick);
    ctx.strokeText(txt, q[0] + dir * 40, q[1] - 46); ctx.fillText(txt, q[0] + dir * 40, q[1] - 46);
    ctx.textAlign = "left";
  }
  for (const p of c.pings) {
    const f = (Math.max(0, now - p.t) % 1200) / 1200, col = CO_COL[p.kind] || CO_COL.train;   // (age >= 0: see minimapLive)
    R.ellipse(ctx, p.x, p.y, 20 + f * 60, (20 + f * 60) * 0.7, null, `rgba(${col},${0.9 * (1 - f)})`, 3);
  }
  // the objective itself: a gold bracket round a live engine and the courier
  // (unseen in the fog, its place is still marked: scouts report where it is, not what guards it)
  for (const [x, y, kind, label, e] of coopTargets()) {
    if (!e) continue;
    const seen = entVisible(e), r = e.r + 10 + 2 * Math.sin(now / 200), col = `rgba(${CO_COL[kind]},${seen ? 0.9 : 0.75})`, cy = y - (e.air ? 26 : 0);
    ctx.strokeStyle = col; ctx.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x, cy, r, k * Math.PI / 2 + 0.35, k * Math.PI / 2 + 1.22); ctx.stroke(); }
    if (!seen) {
      ctx.beginPath(); ctx.moveTo(x, cy - 9); ctx.lineTo(x + 9, cy); ctx.lineTo(x, cy + 9); ctx.lineTo(x - 9, cy); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = "bold 14px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "#000"; ctx.fillStyle = col;
      ctx.strokeText(label, x, cy - r - 8); ctx.fillText(label, x, cy - r - 8); ctx.textAlign = "left";
    }
  }
}
function coopDrawScreen(ctx, now) {
  const c = G.coop; if (!c) return;
  if (now - c.hudT > 200) { c.hudT = now; coopHud(); }
  if (c.voice) siegeVoiceStep(now);
  // an arrow at the edge of the view toward each thing that is off screen
  const vw = innerWidth, vh = innerHeight - hudPx(), cx0 = vw / 2, cy0 = vh / 2 + 16, z = G.cam.z;
  for (const [x, y, kind, label] of coopTargets()) {
    const [sx, sy] = toScreen(x, y);
    if (sx > 30 && sx < vw - 30 && sy > 50 && sy < vh - 20) continue;
    const dx = sx - cx0, dy = sy - cy0, k = Math.min((vw / 2 - 54) / Math.max(1, Math.abs(dx)), (vh / 2 - 70) / Math.max(1, Math.abs(dy)));
    const px = cx0 + dx * k, py = cy0 + dy * k, ang = Math.atan2(dy, dx), col = CO_COL[kind], pul = 1 + 0.08 * Math.sin(now / 150);
    ctx.save(); ctx.translate(px, py);
    ctx.save(); ctx.rotate(ang); ctx.scale(pul, pul);
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath();
    ctx.fillStyle = `rgba(${col},.95)`; ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = "bold 13px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "#000"; ctx.fillStyle = `rgb(${col})`;
    const ty = Math.sin(ang) > 0.5 ? -22 : 30, hw = ctx.measureText(label).width / 2 + 6;
    const tx = Math.min(vw - hw - px, Math.max(hw - px, 0));                 // (a long label kept inside the view)
    ctx.strokeText(label, tx, ty); ctx.fillText(label, tx, ty);
    ctx.restore();
  }
  ctx.textAlign = "left";
}
// the end of the mission: the banner, then what happened and what each commander did
function coopOver(m) {
  if (m.coop.kind === "siege") { siegeOver(m); if (G.coop) coopHud(); return; }
  const c = m.coop, el = $("overStats");
  $("overText").textContent = c.won ? "Mission Complete" : "Mission Failed";
  $("overText").className = c.won ? "won" : "lost";
  const mm = Math.floor(m.secs / 60), ss = String(m.secs % 60).padStart(2, "0");
  const cell = (label, val, cls) => `<div class="cocell${cls ? " " + cls : ""}"><b>${val}</b><span>${label}</span></div>`;
  el.innerHTML = `<p class="cowhy">${esc(c.why)}</p><p class="muted">${esc(c.title)} · ${esc(c.level)} · ${mm}:${ss}</p>` +
    `<div class="cogrid">` + cell("trains destroyed", `${c.destroyed} / ${c.need}`, c.won ? "good" : "") + cell("got through", `${c.escaped} / ${c.lose}`, c.escaped ? "bad" : "") +
    cell("courier airships", `${c.bonus} / ${c.bonusOf}`, c.bonus ? "good" : "") + cell("outposts destroyed", `${c.outposts} / ${c.outpostsOf}`) +
    cell("posts razed", c.posts || 0) + (c.forts ? cell("fortresses broken", `${c.forts} / ${c.fortsOf}`, "good") : "") +
    cell("wagons salvaged", c.wagons) + cell("raids faced", c.waves) + cell("hostiles destroyed", c.foes) + `</div>` +
    `<table><tr><th></th><th>Trains wrecked</th><th>Coal mined</th><th>Aether mined</th><th>Units built</th><th>Destroyed</th><th>Lost</th></tr>` +
    m.stats.map((p, i) => `<tr><td><span class="swatch" style="background:${p.color}"></span>${esc(p.name)} <span class="muted">${p.faction === "court" ? "Verdant Court" : "Brass Concord"}</span></td>` +
      `<td>${c.trains[i] || 0}</td><td>${p.mined[0]}</td><td>${p.mined[1]}</td><td>${p.made}</td><td>${p.killed}</td><td>${p.lost}</td></tr>`).join("") + `</table>`;
  $("coopSay").innerHTML = "";
  coopHud();
}

// ---- the Siege of Bellwether (the sim's SiegeDirector): start.coop.kind is "siege". Its panel (the Colossus's
// progress, the Combine's errands with their timers and how they stand), the Castellan's voice (a portrait panel with
// her lines in turn), the roads, and the result. What a carried-out errand does is not explained anywhere: the
// Colossus simply comes out carrying it. snapshot.co here: pg (built, per mille), ta (the tick it marches), ob (an
// errand each: [state 0 wait / 1 live / 2 spoiled / 3 carried out, start tick, end tick, n1, n2, n3, lead]), col
// ([id, % of the Causeway walked, halted, ward left] once it marches), keep ([id, hp, max]), md (the modules the
// Colossus carries, once it marches: the 3D model's variant bits of the same names, siegeModules).
const coHz = () => (G && G.hz) || 30;
// the Colossus's modules on its model: e.variants (view3d/actors.js reads it), set after every snapshot (an enemy
// lost to the fog comes back as a new entity)
function siegeModules(st) {
  const e = st.col && st.col !== -1 ? G.ents.get(st.col[0]) : null;
  if (e && e.variants !== st.md) e.variants = st.md;
}
const SG_ICON = { hold: "▲", convoy: "■", camp: "⚑" };
function siegeStart(co) {
  const c = G.coop;
  c.voice = { q: [], cur: null };
  // no building on or beside the roads (the sim's rule: SiegeDirector.set_level marks w + 0.5 tiles either side)
  for (const rd of co.roads) for (let i = 0; i + 1 < rd.pts.length; i++) {
    const [x0, y0] = rd.pts[i], [x1, y1] = rd.pts[i + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8), r = rd.w + 0.5;
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
      for (let ty = Math.floor(y / T - r); ty <= Math.floor(y / T + r); ty++) for (let tx = Math.floor(x / T - r); tx <= Math.floor(x / T + r); tx++) {
        if (tx >= 0 && ty >= 0 && tx < G.w && ty < G.h && Math.hypot((tx + 0.5) * T - x, (ty + 0.5) * T - y) <= r * T) c.rail[ty * G.w + tx] = 1;
      }
    }
  }
  R.roads(G.terrainCanvas, co.roads, T);
  G.terrainVer = (G.terrainVer || 0) + 1;
  const v = $("coopVoice");
  v.classList.remove("hidden", "on");
  v.querySelector(".nm").textContent = co.speaker;
  v.querySelector(".ti").textContent = co.speakerTitle;
  v.querySelector(".ln").textContent = "";
}
// the Castellan speaks: one line at a time, each held long enough to read (shorter while others wait)
function siegeVoice(text, mood) {
  const v = G.coop.voice;
  v.q.push({ text, mood: mood || "calm", tick: G.tick });
  if (v.q.length > 4) v.q.splice(0, v.q.length - 4);
}
function siegeVoiceStep(now) {
  const v = G.coop.voice, el = $("coopVoice");
  if (v.cur && now > v.cur.end) { v.cur = null; if (!v.q.length) el.classList.remove("on"); }
  while (v.q.length && G.tick - v.q[0].tick > 25 * coHz()) v.q.shift();      // (news that has gone stale)
  if (!v.cur && v.q.length) {
    const ln = v.q.shift(), hold = Math.max(4500, ln.text.length * 62) * (v.q.length ? 0.7 : 1);
    v.cur = { ...ln, t0: now, end: now + hold };
    el.classList.add("on");
    el.dataset.mood = ln.mood;
    el.querySelector(".ln").textContent = "";
    SFX.play(ln.mood === "alarm" ? "alert" : "click", 0.35);
  }
  const cur = v.cur, cv = el.querySelector("canvas");
  if (!cur && !el.classList.contains("on")) return;
  const shown = cur ? Math.min(cur.text.length, Math.floor((now - cur.t0) / 22)) : 0, ln = el.querySelector(".ln");
  if (cur && ln.textContent.length !== shown) ln.textContent = cur.text.slice(0, shown);
  // the portrait, a little under 20 times a second (her mouth moves while the line is still being written out)
  if (!v.drawT || now - v.drawT > 50) {
    v.drawT = now;
    const px = Math.round(cv.clientWidth * (window.devicePixelRatio || 1)) || 92;
    if (cv.width !== px) cv.width = cv.height = px;
    const talking = cur && shown < cur.text.length;
    R.portrait(cv.getContext("2d"), px, now / 1000, cur ? cur.mood : "calm", talking ? Math.abs(Math.sin(now / 75)) : 0);
  }
}
// the things the mission wants looked at right now: the Colossus, an errand under way, an errand about to begin
function siegeTargets() {
  const c = G.coop, st = c && c.st, co = c && c.info, out = [];
  if (!st || G.over) return out;
  if (st.col && st.col !== -1) { const e = G.ents.get(st.col[0]); if (e) out.push([e.x, e.y, "colossus", "The Colossus", e]); }
  st.ob.forEach((r, i) => {
    const o = co.objs[i];
    if (r[0] === 1) {
      let e = null;
      if (o.kind === "hold") e = G.ents.get(r[4]);
      else if (o.kind === "convoy") e = G.ents.get(r[6]);
      else if (o.kind === "camp" && r[5] >= 0) e = G.ents.get(r[5]);
      if (e) out.push([e.x, e.y, "obj", o.name, e]);
      else out.push([o.x, o.y, "obj", o.name, null]);
    } else if (r[0] === 0 && r[1] - G.tick <= co.warn * coHz()) out.push([o.x, o.y, "soon", `${o.name} ${coClock(r[1] - G.tick)}`, null]);
  });
  return out;
}
function siegeHud() {
  const c = G.coop, co = c.info, st = c.st, el = $("coopPanel");
  const bar = (f, cls) => `<span class="bar ${cls || ""}"><i style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></span>`;
  let h = `<div class="cotitle">${esc(co.title)}<span><i class="lvl">${esc(co.levelName)}</i>${coopFoldBtn()}</span></div>`;
  if (!st) { if (h !== c.hudHtml) { c.hudHtml = h; el.innerHTML = h; } return; }
  // the machine: how far it is built and when it marches; then, once out, its hull and how far it has walked
  const col = st.col && st.col !== -1 ? G.ents.get(st.col[0]) : null;
  if (st.col == null) {
    const left = st.ta - G.tick, soon = left < 60 * coHz();
    h += `<div class="sgcol${soon ? " warn" : ""}"><b>The Colossus</b><em>${Math.round(st.pg / 10)}% built</em>${bar(st.pg / 1000, "build")}` +
      `<small>marches on the Keep in <b>${coClock(left)}</b></small></div>`;
  } else if (col) {
    const f = col.hp / (col.maxhp || 1);
    h += `<div class="sgcol live"><b>Destroy the Colossus</b><em>${Math.round(f * 100)}%</em>${bar(f, "hull")}` +
      (st.col[3] > 0 ? `<small class="ward">Aether Ward up: ${st.col[3]} to break</small>` : "") +
      `<small>${st.col[2] ? "<b>in range of the Keep: shelling it</b>" : `on the Causeway, ${st.col[1]}% of the way`}</small></div>`;
  }
  if (st.keep) {
    const f = st.keep[1] / st.keep[2];
    h += `<div class="sgkeep${f < 0.5 ? " hot" : ""}"><b>${esc(co.keepName)}</b><em>${Math.round(f * 100)}%</em>${bar(f, "keep")}</div>`;
  }
  // the errands: what each one is, when, and how it stands
  h += `<div class="sghead">The Combine's errands</div>`;
  // (the next errand to begin: its note stays when the panel is condensed or folded)
  let nx = -1; st.ob.forEach((r, i) => { if (r[0] === 0 && (nx < 0 || r[1] < st.ob[nx][1])) nx = i; });
  st.ob.forEach((r, i) => {
    const o = co.objs[i], [s, t0, t1, n1, n2, n3] = r;
    let stat = "", note = "", cls = ["wait", "live", "won", "lost"][s] + (i === nx ? " next" : "");
    if (s === 0) {
      const left = t0 - G.tick;
      // [qa9] (a clock time reads "at 3:44": bare, it read as a countdown that stood still, then turned into "in 0:13")
      stat = left <= co.warn * coHz() ? `in ${coClock(left)}` : `at ${coClock(t0)}`;
      if (left <= co.warn * coHz()) cls += " soon";
    } else if (s === 1) {
      if (o.kind === "hold") { stat = coClock(t1 - G.tick); note = `<small>raze it before the timer runs out${n1 >= 0 ? `: ${n1}% left` : ""}</small>`; }
      else if (o.kind === "convoy") { stat = `${n1} on the road`; note = `<small>${n2} wrecked, ${n3} through</small>`; }
      else { stat = n1 === 2 ? `band ${n2}` : n1 === 1 ? "building" : "marching"; note = `<small>${n1 ? "raze the camp" : "stop the engineers"}${n1 === 2 ? ": it is mustering a war band" : ""}</small>`; }
    } else if (s === 2) stat = "spoiled";
    else stat = o.kind === "convoy" ? `${n3} of ${n1 + n2 + n3} through` : "carried out";
    h += `<div class="sgobj ${cls}"><i>${SG_ICON[o.kind] || ""}</i><b>${esc(o.name)} <span>${esc(o.where)}</span></b><em>${stat}</em>${note}</div>`;
  });
  if (h !== c.hudHtml) { c.hudHtml = h; el.innerHTML = h; }
}
function siegeMinimap(now, s) {
  const c = G.coop;
  c.info.roads.forEach((rd, i) => {
    for (const [w, col] of i ? [[2.4, "rgba(0,0,0,.45)"], [1.1, "rgba(200,160,110,.85)"]] : [[3.6, "rgba(0,0,0,.55)"], [2, "rgba(236,226,196,.95)"]]) {
      mctx.beginPath(); rd.pts.forEach(([x, y], j) => (j ? mctx.lineTo(x * s, y * s) : mctx.moveTo(x * s, y * s)));
      mctx.lineWidth = w; mctx.strokeStyle = col; mctx.stroke();
    }
  });
  c.pings = c.pings.filter((p) => now - p.t < p.dur);
  for (const p of c.pings) {
    const f = (Math.max(0, now - p.t) % 1200) / 1200, col = CO_COL[p.kind] || CO_COL.train;   // (age >= 0: see minimapLive)
    mctx.beginPath(); mctx.arc(p.x * s, p.y * s, 3 + f * 13, 0, Math.PI * 2);
    mctx.strokeStyle = `rgba(${col},${1 - f})`; mctx.lineWidth = 2; mctx.stroke();
  }
  for (const [x, y, kind, , e] of siegeTargets()) {
    const col = CO_COL[kind], bl = 0.65 + 0.35 * Math.sin(now / 160);
    mctx.save(); mctx.translate(x * s, y * s); mctx.fillStyle = `rgba(${col},${bl})`; mctx.strokeStyle = "#000"; mctx.lineWidth = 1;
    if (kind === "colossus") { mctx.beginPath(); mctx.arc(0, 0, 5.5, 0, Math.PI * 2); mctx.fill(); mctx.stroke(); }
    else if (e) { mctx.rotate(Math.PI / 4); mctx.fillRect(-3.5, -3.5, 7, 7); mctx.strokeRect(-3.5, -3.5, 7, 7); }
    else { mctx.beginPath(); mctx.arc(0, 0, 4, 0, Math.PI * 2); mctx.stroke(); mctx.strokeStyle = `rgba(${col},${bl})`; mctx.lineWidth = 2; mctx.stroke(); }
    mctx.restore();
  }
}
function siegeDrawWorld(ctx, now) {
  const c = G.coop, st = c.st;
  for (const p of c.pings) {
    const f = (Math.max(0, now - p.t) % 1200) / 1200, col = CO_COL[p.kind] || CO_COL.train;   // (age >= 0: see minimapLive)
    R.ellipse(ctx, p.x, p.y, 20 + f * 60, (20 + f * 60) * 0.7, null, `rgba(${col},${0.9 * (1 - f)})`, 3);
  }
  // the minute before it marches: chevrons running out of the gantry down the Causeway
  if (st && st.col == null && st.ta - G.tick < 60 * coHz() && !G.over) {
    const p = c.info.roads[0].pts;
    for (let k = 0; k < 9; k++) {
      const i = Math.min(p.length - 2, 1 + k * 2), a = p[i], b = p[i + 1];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), ph = ((now / 140 - k) % 9 + 9) % 9, al = ph < 2 ? 1 - ph / 2 : 0.15;
      ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(9, 0); ctx.lineTo(-12, 22);
      ctx.strokeStyle = `rgba(${CO_COL.colossus},${0.25 + 0.75 * al})`; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
      ctx.restore();
    }
  }
  for (const [x, y, kind, label, e] of siegeTargets()) {
    const col = `rgba(${CO_COL[kind]},.9)`;
    if (e) {
      const seen = entVisible(e), r = e.r + 10 + 2 * Math.sin(now / 200);
      ctx.strokeStyle = col; ctx.lineWidth = 2.5;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x, y, r, k * Math.PI / 2 + 0.35, k * Math.PI / 2 + 1.22); ctx.stroke(); }
      if (seen) continue;
    } else {
      // a site where an errand is about to begin (or one whose crew is still unseen): a dashed ring and its name
      ctx.setLineDash([10, 8]); R.ellipse(ctx, x, y, 70, 49, null, col, 2.5); ctx.setLineDash([]);
    }
    ctx.font = "bold 15px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "#000"; ctx.fillStyle = col;
    ctx.strokeText(label, x, y - 62); ctx.fillText(label, x, y - 62); ctx.textAlign = "left";
  }
}
function siegeOver(m) {
  const c = m.coop, el = $("overStats");
  $("overText").textContent = c.won ? "Mission Complete" : "Mission Failed";
  $("overText").className = c.won ? "won" : "lost";
  const mm = Math.floor(m.secs / 60), ss = String(m.secs % 60).padStart(2, "0");
  const cell = (label, val, cls) => `<div class="cocell${cls ? " " + cls : ""}"><b>${val}</b><span>${label}</span></div>`;
  const spoiled = c.objs.filter((o) => o[2] === "won").length;
  el.innerHTML = `<p class="cowhy">${esc(c.why)}</p><p class="muted">${esc(c.title)} · ${esc(c.level)} · ${mm}:${ss}</p>` +
    `<div class="cogrid">` + cell("errands spoiled", `${spoiled} / ${c.objs.length}`, spoiled ? "good" : "") +
    cell("Bellwether Keep", c.keep + "%", c.keep ? "good" : "bad") + (c.col >= 0 ? cell(c.col ? "Colossus hull left" : "the Colossus", c.col ? c.col + "%" : "destroyed", c.col ? "bad" : "good") : "") +
    cell("raids faced", c.waves) + cell("hostiles destroyed", c.foes) + `</div>` +
    `<p class="sgerr">` + c.objs.map(([name, where, st, frac]) => `<span class="${st}">${esc(name)} ${esc(where)}: ${st === "won" ? "spoiled" : st === "lost" ? (frac < 100 ? `${frac}% got through` : "carried out") : "never begun"}</span>`).join("") + `</p>` +
    `<table><tr><th></th><th>Coal mined</th><th>Aether mined</th><th>Units built</th><th>Destroyed</th><th>Lost</th></tr>` +
    m.stats.map((p) => `<tr><td><span class="swatch" style="background:${p.color}"></span>${esc(p.name)} <span class="muted">${p.faction === "court" ? "Verdant Court" : "Brass Concord"}</span></td>` +
      `<td>${p.mined[0]}</td><td>${p.mined[1]}</td><td>${p.made}</td><td>${p.killed}</td><td>${p.lost}</td></tr>`).join("") + `</table>`;
  $("coopSay").innerHTML = "";
}

// =====================================================================================
// Online play: lockstep extras (the waiting banner, desync reports, replays)
// =====================================================================================
// Online games run on every player's machine from the same commands (see p2p.js and the server.js section of
// sim_bundle.js). The page hardly notices: its own worker makes its snapshots. What it adds: a banner while the game
// waits for a player who has fallen behind (the host may drop them after a while), a report to save when two
// machines' games disagree, and replays (the settings and every command: dev/replay.js re-runs one and checks it),
// saved from the menu or the end screen and watched from the lobby.
// =====================================================================================
// Instant feedback: what a click shows before the game has it
// =====================================================================================
// Online games are lockstep: a command takes effect a few ticks after the click (the input delay) on every machine,
// the host's own too. Everything the player sees or hears that the page can know by itself happens at the click:
// selection, the order marker and the unit's spoken answer (marker, orderSound), units turning to the click
// (predictMove), the button pressed, and here: a unit or research queued shows in the building's queue at once
// (faded until the game's queue has it; if the game refuses, it says why and the faded one goes), a rally flag moves
// at once, and a placed building's site stays marked until the worker's plan shows it. FB.life() is how long to wait
// for the game's answer: the delay and the turn buffer (snapshot ld) and a margin.
const FB = {
  q: [],                   // {bids, kind, t, want}: queued, not yet in a building's queue
  rp: new Map(),           // building id -> {x, y, t}: a rally point set, not yet in the snapshots
  st: [],                  // {kind, x, y, t}: building sites placed
  life() { const ld = G && G.ld; return ((ld ? ld[0] + ld[1] : 0) + 4) * (1000 / 30) + 250; },
  qlen(e) { return (e && e.extra && Array.isArray(e.extra.q) ? e.extra.q.length : 0); },
  queue(blds, kind) {
    if (!blds.length) return;
    const bids = blds.map((e) => e.id), now = performance.now();
    FB.prune();          // [qa7] (else an earlier press the game already has counted twice: its want was never met)
    const before = FB.q.filter((p) => p.bids.join() === bids.join()).length;
    FB.q.push({ bids, kind, t: now, want: bids.reduce((a, id) => a + FB.qlen(G.ents.get(id)), 0) + before + 1 });
    G.panelSig = null;
  },
  // what to show as queued on building e: those asked for it and not yet arrived (or refused: gone after life())
  prune() {
    const now = performance.now(), life = FB.life();
    FB.q = FB.q.filter((p) => now - p.t < life && p.bids.reduce((a, id) => a + FB.qlen(G.ents.get(id)), 0) < p.want);
  },
  queued(e) {
    FB.prune();
    return FB.q.filter((p) => p.bids[0] === e.id || (p.bids.includes(e.id) && !G.sel.has(p.bids[0]))).map((p) => p.kind);
  },
  // [qa7] pruned here, every frame the panel is checked: pruned only while the panel was rebuilt, a faded item that the
  // game refused or had already taken stayed on show until something else changed the panel
  sig() { if (FB.q.length) FB.prune(); return FB.q.length ? "|fb" + FB.q.length : ""; },
  rally(blds, x, y) { const now = performance.now(); for (const e of blds) FB.rp.set(e.id, { x, y, t: now }); },
  rallyOf(e) {
    const p = FB.rp.get(e.id), r = e.extra && e.extra.r;
    if (p) {
      if (performance.now() - p.t < FB.life() && !(r && Math.abs(r[0] - p.x) < 2 && Math.abs(r[1] - p.y) < 2)) return [p.x, p.y];
      FB.rp.delete(e.id);
    }
    return r || null;
  },
  site(kind, x, y) { FB.st.push({ kind, x, y, t: performance.now() }); },
  sites() { const now = performance.now(), life = FB.life() + 150; FB.st = FB.st.filter((s) => now - s.t < life); return FB.st; },
  // the command card's button, pressed (by a click or its hotkey)
  key(b) { return [b.act, b.kind, b.cmd, b.name].join("|"); },
  press(b) {
    const k = FB.key(b), el = [...document.querySelectorAll("#cmdcard .cbtn")].find((d) => d.dataset.fb === k);
    if (!el) return;
    el.classList.remove("pressed"); void el.offsetWidth; el.classList.add("pressed");
    setTimeout(() => el.classList.remove("pressed"), 160);
  },
  reset() { FB.q = []; FB.rp.clear(); FB.st = []; },
};

// replays kept in this browser: IndexedDB "brass-aether", store "replays" ({id, date, map, names, ticks, rp}), ten at most
const RSTORE = {
  KEEP: 10,
  db() {
    if (!RSTORE._db) RSTORE._db = new Promise((res, rej) => {
      const rq = indexedDB.open("brass-aether", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("replays", { keyPath: "id", autoIncrement: true });
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
    return RSTORE._db;
  },
  async tx(mode, f) {
    const db = await RSTORE.db();
    return new Promise((res, rej) => { const t = db.transaction("replays", mode), st = t.objectStore("replays"); let out; Promise.resolve(f(st, (v) => { out = v; })).catch(rej); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); });
  },
  req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async put(rp) {
    const names = (rp.spec.slots || []).map((s) => s.name).join(", ");
    await RSTORE.tx("readwrite", async (st) => {
      st.add({ date: rp.date || Date.now(), map: rp.spec.map, names, ticks: rp.ticks, rp });
      const keys = await RSTORE.req(st.getAllKeys());
      for (const k of keys.slice(0, Math.max(0, keys.length - RSTORE.KEEP))) st.delete(k);
    });
  },
  // newest first, without the replays themselves
  async list() {
    const all = await RSTORE.tx("readonly", async (st, out) => out(await RSTORE.req(st.getAll())));
    return all.map(({ id, date, map, names, ticks }) => ({ id, date, map, names, ticks })).reverse();
  },
  async get(id) { return RSTORE.tx("readonly", async (st, out) => out(((await RSTORE.req(st.get(id))) || {}).rp || null)); },
};

const NETX = {
  // a file for the player to keep: JSON, downloaded at once
  download(name, obj) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  stamp() { return new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-"); },
  file(rp) { return `brass-aether-replay-${(rp && rp.spec && rp.spec.map) || "game"}-${NETX.stamp()}.json`; },
  wantReplay: false, wantAuto: false, last: null, autoDone: false, watching: false, watchNext: false,
  // the Save Replay buttons: the one kept at the game's end if there is one, else the game so far
  saveReplay() {
    if (G && G.over && NETX.last) { NETX.download(NETX.file(NETX.last), NETX.last); return; }
    NETX.wantReplay = true; send({ t: "replay" });
  },
  newGame() { NETX.last = null; NETX.autoDone = false; NETX.watching = NETX.watchNext; NETX.watchNext = false; },
  // Every real game is kept as a replay at its end, or when the player leaves it (not the tutorial, not a replay
  // being watched, not a game of under ten seconds): the last ten, in this browser (IndexedDB). Replays are the bug
  // report format: the lobby's Recent Replays lists them to watch or save as a file.
  autoSave() {
    if (NETX.autoDone || NETX.watching || (typeof TUT !== "undefined" && TUT.active())) return;
    NETX.autoDone = true; NETX.wantAuto = true;
    send({ t: "replay" });
  },
  onReplay(m) {
    if (NETX.wantAuto) {
      NETX.wantAuto = false;
      const rp = m.replay;
      if (rp && rp.spec && !rp.spec.tutorial && rp.ticks >= 300) { NETX.last = rp; RSTORE.put(rp).catch((e) => console.warn("replay not kept", e)); }
    }
    if (!NETX.wantReplay) return;
    NETX.wantReplay = false;
    if (!m.replay) { if (G) showMsg("No replay to save.", "bad"); else alertLobby("No replay to save."); return; }
    NETX.download(NETX.file(m.replay), m.replay);
  },
  // the lobby's list of the replays kept
  async recent(box) {
    box.innerHTML = "";
    let list = [];
    try { list = await RSTORE.list(); } catch (e) { box.textContent = "Replays can't be kept in this browser."; return; }
    if (!list.length) { box.textContent = "No replays kept yet: every game you finish or leave is kept here (the last ten)."; return; }
    for (const it of list) {
      const row = document.createElement("div"); row.style.cssText = "display:flex;gap:6px;align-items:center;margin:3px 0";
      const t = document.createElement("span"); t.style.flex = "1";
      t.textContent = `${new Date(it.date).toLocaleString()} · ${it.map} · ${it.names} · ${Math.round(it.ticks / 30 / 60)} min`;
      const w = document.createElement("button"); w.className = "dark small"; w.textContent = "Watch";
      w.onclick = async () => { const rp = await RSTORE.get(it.id); if (ws && ws.remote) { alertLobby("Leave the online game first, then watch the replay."); return; } if (rp) { NETX.watchNext = true; send({ t: "watch", replay: rp }); } };
      const sv = document.createElement("button"); sv.className = "dark small"; sv.textContent = "Save";
      sv.onclick = async () => { const rp = await RSTORE.get(it.id); if (rp) NETX.download(NETX.file(rp), rp); };
      row.append(t, w, sv); box.appendChild(row);
    }
  },
  // a desync: a chat line with a button to save the report (the settings, the command log and both hashes)
  onDesync(m) {
    NETX.lastDesync = m.report;
    console.warn("desync report", m.report);
    const target = G ? $("chatlog") : $("lobbyChat");
    if (!target) return;
    const d = document.createElement("div");
    d.innerHTML = `<b style="color:#ff8a6a">Desync:</b> the games parted at tick ${esc(m.report.tick)}. `;
    const b = document.createElement("button"); b.className = "dark small"; b.textContent = "Save report";
    b.onclick = () => NETX.download(`brass-aether-desync-${m.report.side}-${NETX.stamp()}.json`, m.report);
    d.appendChild(b); target.appendChild(d);
    setTimeout(() => d.remove(), 60000);
  },
  // the waiting banner (snapshot.lw: whom the game waits for; lwd: the host may drop them now)
  lag(m) {
    let el = $("lagBanner");
    const key = m.lw ? m.lw.join(",") + (m.lwd ? "!" : "") : "";
    if ((el && el.dataset.key) === key || (!el && !key)) return;
    if (!el) {
      el = document.createElement("div"); el.id = "lagBanner"; el.className = "hidden";
      el.style.cssText = "position:absolute;left:50%;top:22%;transform:translateX(-50%);z-index:30;padding:10px 18px;background:rgba(20,14,8,.85);border:1px solid #b08d4a;border-radius:6px;color:#ecd08a;font:16px Cinzel,serif;text-align:center;pointer-events:auto";
      $("game").appendChild(el);
    }
    el.dataset.key = key;
    el.classList.toggle("hidden", !key);
    G.netWait = !!key;
    if (!key) { el.innerHTML = ""; return; }
    el.innerHTML = "Waiting for " + m.lw.map(esc).join(", ") + "…<br><small>their game has fallen behind</small>";
    if (m.lwd && roomState && roomState.host === roomState.you) {
      const b = document.createElement("button"); b.className = "dark small"; b.textContent = "Drop them";
      b.style.marginTop = "6px";
      b.onclick = () => send({ t: "drop" });
      el.appendChild(document.createElement("br")); el.appendChild(b);
    }
  },
  // the lobby's "Watch a replay" and the menu's "Save replay" (added here: the page's markup is shared)
  init() {
    const row = $("roomName") && $("roomName").parentElement;
    if (row && !$("watchReplayBtn")) {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json"; inp.style.display = "none";
      const b = document.createElement("button"); b.id = "watchReplayBtn"; b.className = "dark small"; b.textContent = "Watch a Replay";
      b.title = "Play back a saved replay (seen as the first commander saw it)";
      b.onclick = () => inp.click();
      inp.onchange = () => {
        const f = inp.files && inp.files[0];
        inp.value = "";
        if (!f) return;
        f.text().then((t) => {
          let rp; try { rp = JSON.parse(t); } catch (e) { alertLobby("That file isn't a replay."); return; }
          if (!rp || rp.v !== 1 || !rp.spec) { alertLobby("That file isn't a replay."); return; }
          if (ws && ws.remote) { alertLobby("Leave the online game first, then watch the replay."); return; }
          NETX.watchNext = true;
          send({ t: "watch", replay: rp });
        });
      };
      row.appendChild(b); row.appendChild(inp);
      const rb = document.createElement("button"); rb.id = "recentReplaysBtn"; rb.className = "dark small"; rb.textContent = "Recent Replays";
      const box = document.createElement("div"); box.id = "recentReplays"; box.className = "hidden";
      box.style.cssText = "flex-basis:100%;max-height:220px;overflow:auto;font-size:13px;margin-top:4px";
      rb.onclick = () => { box.classList.toggle("hidden"); if (!box.classList.contains("hidden")) NETX.recent(box); };
      row.appendChild(rb); row.appendChild(box);
    }
    const leave = $("mLeave");
    if (leave && !$("mReplay")) {
      const b = document.createElement("button"); b.id = "mReplay"; b.className = "dark"; b.textContent = "Save Replay";
      b.title = "Save this game so far (settings and every command) as a file: it can be watched again, and it is the best bug report";
      b.onclick = () => { NETX.saveReplay(); };
      leave.parentElement.insertBefore(b, leave);
    }
    const over = $("watchBtn");
    if (over && !$("overReplay")) {
      const b = document.createElement("button"); b.id = "overReplay"; b.className = "dark"; b.textContent = "Save Replay";
      b.onclick = () => NETX.saveReplay();
      over.parentElement.insertBefore(b, over);
    }
  },
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => NETX.init()); else NETX.init();
