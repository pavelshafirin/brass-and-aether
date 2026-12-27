// Brass & Aether: the game page's front door for the new menu (menu_next/a/). The menu starts no simulation: its
// Begin buttons put a small launch descriptor in this page's address (#launch=<JSON>, so a reload starts the same
// battle again) and this file plays the lobby for the player: it connects (game.js's connect()), sends the same lobby
// messages a player's clicks would (create, addAI, map, faction, aiLevel, team, handicap, coop, difficulty, start,
// tutorial, watch) and waits for the room to say it took them before it starts. Meanwhile it shows a quiet loading
// screen in the menu's glass, over the still of the place the player came from, until the battlefield is ready.
// Whatever the server refuses (a bad map code, too many commanders for the map) is said there with a way back.
// Online rooms live here too, since a live connection cannot cross a navigation: `host` opens a room and `join`
// enters a friend's by its code (an invite link, #join=CODE, comes straight here); the room screen is drawn from the
// server's room messages and sends the same messages as the old lobby's room panel.
// The descriptor is user-controlled input: unknown fields are ignored, every field is checked against a list or
// capped, and nothing from it is evaluated or written into the page as HTML (text nodes only).
// game.js calls in: LAUNCH.on / away / private, begin() from initLobby, msg(m) first in onMsg (true: handled here),
// say(text) from alertLobby, lost(why) when the connection closes, afterGame() from endGame, dropped.
"use strict";
const LAUNCH = (() => {
  const F = window.BA_FRONT || { door: "old" };
  const MENU = "menu_next/a/";
  const MODES = ["skirmish", "coop", "tutorial", "host", "join", "replay"];
  const STOPS = ["home", "skirmish", "online", "coop", "tutorial", "codex", "settings"];
  const SIDES = ["concord", "court", "random"], LEVELS = ["easy", "normal", "hard", "cheater"];
  const MISSIONS = ["CX", "CS"], DIFFS = ["casual", "normal", "hard", "brutal"];
  const FA = { concord: "Brass Concord", court: "Verdant Court", random: "Random" };
  const LV = { easy: "Easy", normal: "Normal", hard: "Hard", cheater: "Cheater (+20% income)" };
  const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

  // ---- the descriptor, cleaned: only known fields, each checked or capped
  const pick = (v, list, def) => (list.includes(v) ? v : def);
  const int = (v, lo, hi, def) => (Number.isInteger(v) && v >= lo && v <= hi ? v : def);
  // (a name as the lobby takes it: trimmed and at most 20 characters; control and direction-changing characters out)
  const bad = (k) => k < 32 || (k >= 0x7f && k < 0xa0) || (k >= 0x200b && k <= 0x200f) || (k >= 0x2028 && k <= 0x202e) || (k >= 0x2060 && k <= 0x2069) || k === 0xfeff;
  const str = (v, n) => (typeof v === "string" ? [...v.slice(0, 200)].filter((c) => !bad(c.codePointAt(0))).join("").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const cleanCode = (v) => { const c = str(v, 16).toUpperCase().replace(/^BA-?/, "").replace(/[^A-Z0-9]/g, "").slice(0, 8); return c; };
  const savedName = () => { try { return str(localStorage.getItem("ba_name") || "", 20); } catch (e) { return ""; } };
  function clean(d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    const mode = pick(d.mode, MODES, null);
    if (!mode) return null;
    const o = { mode, name: str(d.name, 20) || savedName() || "Commander" };
    o.side = pick(d.side, SIDES, "concord");
    o.look = pick(d.look, ["concord", "court"], o.side === "court" ? "court" : "concord");
    o.from = pick(d.from, STOPS, "home");
    o.hc = int(d.hc, 0, 50, 0); if (o.hc % 5) o.hc = 0;
    o.team = d.team == null ? null : int(d.team, 0, 5, null);
    o.color = d.color == null ? null : int(d.color, 0, COLORS.length - 1, null);       // (a palette index: the seat's colour)
    const mc = str(d.map, 14).toUpperCase();
    o.map = /^[A-Z]{2}(-\d{1,9})?$/.test(mc) ? mc : null;
    o.ai = (Array.isArray(d.ai) ? d.ai.slice(0, 5) : []).filter((a) => a && typeof a === "object" && !Array.isArray(a))
      .map((a) => ({ faction: pick(a.faction, SIDES, "concord"), level: pick(a.level, LEVELS, "normal"), team: a.team == null ? null : int(a.team, 0, 5, null), color: a.color == null ? null : int(a.color, 0, COLORS.length - 1, null) }));
    o.mission = pick(d.mission, MISSIONS, "CX");
    o.diff = pick(d.diff, DIFFS, "normal");
    o.coop = d.coop === true;
    o.room = str(d.room, 30);
    o.title = str(d.title, 40);            // (only ever shown as text: the loading screen's heading)
    o.code = cleanCode(d.code);
    o.replay = int(d.replay, 1, 1e9, null);
    o.lesson = int(d.lesson, 0, 11, 0);    // (the tutorial's lesson to begin at: the menu's Continue)
    // (dev/play.js --launch: a computer player drives the seat, and the development command; the server decides both)
    o.auto = d.auto === true; o.dev = d.dev === true;
    return o;
  }
  function read() {
    if (F.door === "join") {
      const m = /[#&]join=([A-Za-z0-9-]+)/.exec(location.hash);
      return clean({ mode: "join", code: m ? m[1] : "" });
    }
    const raw = location.hash.slice("#launch=".length);
    if (!raw || raw.length > 4000) return null;
    try { return clean(JSON.parse(decodeURIComponent(raw))); } catch (e) { return null; }
  }

  const api = {
    on: F.door === "launch" || F.door === "join",
    away: F.door === "away",
    private: false,          // a skirmish, co-op with an automaton, tutorial or replay: no online code is opened for it
    dropped: false,
  };
  if (!api.on) { api.begin = api.afterGame = api.lost = () => {}; api.msg = api.say = () => false; return api; }

  let D = null, st = "idle", room = null, played = null, want = null, timer = 0, armed = 0, lastRoomKey = "";
  const pend = new Set();
  const $ = (id) => document.getElementById(id);
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- the screen: a still of the place the player came from, under one glass card (loading, refusal or room)
  const root = $("launch");
  const still = (from, look) => (["skirmish", "online", "codex"].includes(from) ? `${from}-${look}` : from) + ".jpg";
  const bg = h("div", "lx-bg"), bar = h("header", "lx-bar"), card = h("section", "lx-card");
  const mark = h("a", "lx-mark"); mark.href = MENU; mark.append("Brass ", h("i", null, "&"), " Aether");
  const crumb = h("span", "lx-crumb");
  bar.append(mark, crumb);
  root.append(bg, bar, card);

  function frame(eyebrow, title) {
    card.className = "lx-card"; card.textContent = "";
    if (eyebrow) card.append(h("div", "lx-eyebrow", eyebrow));
    if (title) card.append(h("h2", "lx-title", title));
    return card;
  }
  function loading(eyebrow, title, line) {
    frame(eyebrow, title);
    card.classList.add("lx-load");
    card.append(h("p", "lx-line", line || ""), h("i", "lx-prog"));
    root.classList.remove("lx-gone");
  }
  const setLine = (t) => { const l = card.querySelector(".lx-line"); if (l) l.textContent = t; };
  function button(text, cls, fn) { const b = h("button", cls, text); b.type = "button"; b.onclick = fn; return b; }
  // a refusal: said in words, with the way back (and for a code that found no game, another try)
  function fail(text) {
    if (st === "away") return;
    clearTimeout(timer);
    st = "failed";
    const joining = D && D.mode === "join";
    frame(joining ? "Online" : "Could not begin", joining ? "No game joined" : "This battle could not begin");
    card.classList.add("lx-fail");
    card.append(h("p", "lx-err", text));
    const acts = h("div", "lx-acts");
    if (joining) {
      const f = joinForm(D.code);
      card.append(f);
    }
    acts.append(button("Back to the menu", joining ? "lx-ghost" : "lx-primary", home));
    card.append(acts);
    root.classList.remove("lx-gone");
    const b = card.querySelector("input, .lx-primary"); if (b) b.focus();
  }
  // the code (and name, if none is kept) for joining: from an invite link opened cold, or another try
  function joinForm(code) {
    const f = h("form", "lx-join");
    const nl = h("label", "lx-field"), ni = h("input"); ni.maxLength = 20; ni.value = D.name; ni.autocomplete = "nickname"; ni.spellcheck = false;
    nl.append(h("span", "lx-lab", "Your name"), ni);
    const cl = h("label", "lx-field"), ci = h("input"); ci.maxLength = 12; ci.value = code ? "BA-" + code : ""; ci.placeholder = "Game code, e.g. BA-7K3QX"; ci.spellcheck = false;
    cl.append(h("span", "lx-lab", "Game code"), ci);
    const go = h("button", "lx-primary", "Join"); go.type = "submit";
    const note = h("p", "lx-note");
    f.append(nl, cl, go, note);
    f.onsubmit = (e) => {
      e.preventDefault();
      const c = cleanCode(ci.value), n = str(ni.value, 20);
      if (!n) { note.textContent = "A commander needs a name: it is how your friend sees you."; return; }
      if (c.length < 4) { note.textContent = "A game code has at least four letters or figures, as in BA-7K3QX."; return; }
      D.name = n; D.code = c; join();
    };
    return f;
  }
  function hide() { root.classList.add("lx-gone"); }

  // ---- going home: the replay of a game just left is kept first (IndexedDB, game.js's RSTORE), then to the menu,
  // at the stop the player launched from
  async function home() {
    if (st === "away") return;
    st = "away";
    clearTimeout(timer);
    loading("", "Back to the menu", "");
    const t0 = performance.now();
    while ((NETX.wantAuto || pend.size) && performance.now() - t0 < 3000) await sleep(40);
    // (and the side just played, so the menu's places come back on that side, not on the one kept from before)
    const side = played === "concord" || played === "court" ? "&side=" + played : "";
    location.replace(MENU + "#at=" + (D ? D.from : "home") + side);
  }

  // ---- the start
  function begin() {
    D = read();
    // (sound: this page has had no click yet; audio.js starts it now where the browser allows, else at the first one)
    if (typeof SFX !== "undefined" && SFX.arrive) SFX.arrive();
    // (replays kept as the game goes: wait for them before leaving the page)
    const put = RSTORE.put;
    RSTORE.put = (rp) => { const p = put(rp); pend.add(p); p.catch(() => {}).finally(() => pend.delete(p)); return p; };
    if (typeof NET !== "undefined") { NET.pendingJoin = null; NET.onChange(() => { if (st === "room" && room && !G) drawRoom(room); }); }
    const look = D ? D.look : "concord";
    document.documentElement.dataset.side = look;
    // behind the card: the frame of the vale the player left (ui.js launch(), this tab only), or the place's still
    let shot = null;
    try { shot = sessionStorage.getItem("ba_launch_bg"); } catch (e) { }
    bg.style.backgroundImage = shot && shot.length < 3e6 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(shot) ? `url("${shot}")` : `url("${MENU}stills/${still(D ? D.from : "home", look)}")`;
    if (!D) { D = { mode: "skirmish", from: "home", name: savedName() || "Commander" }; fail("The menu's instructions for this battle could not be read. Go back to the menu and begin it again."); return; }
    $("nameInput").value = D.name;
    api.private = ["skirmish", "coop", "tutorial", "replay"].includes(D.mode);
    crumb.textContent = { skirmish: "Skirmish", coop: "Co-op", tutorial: "Tutorial", host: "Online", join: "Online", replay: "Replay" }[D.mode];
    if (D.mode === "join") {
      // an invite link opened cold, with no name kept: ask for the name first
      if (!savedName() || !D.code) { st = "failed"; frame("Online", "Join a friend’s game"); card.classList.add("lx-fail"); card.append(joinForm(D.code)); const a = h("div", "lx-acts"); a.append(button("Back to the menu", "lx-ghost", home)); card.append(a); card.querySelector("input").focus(); return; }
      join();
      return;
    }
    const title = D.title || { skirmish: "Skirmish", coop: D.mission === "CS" ? "The Siege of Bellwether" : "The Nightrail Run", tutorial: "The Training Grounds", host: "Your game", replay: "A replay" }[D.mode];
    loading(crumb.textContent, title, "Opening the field…");
    st = "hello";
    connect();
  }
  function join() {
    loading("Online", "Game BA-" + D.code, "Looking for game " + D.code + "…");
    $("nameInput").value = D.name;
    st = "room"; room = null;
    connect({ code: D.code, host: "BA-" + D.code });
  }

  // ---- what the server says
  function msg(m) {
    switch (m.t) {
      case "welcome":
        if (st === "hello") first();
        return false;
      case "room":
        room = m;
        if (st === "setup") configure(m);
        else if (st === "config") check(m);
        else if (st === "hostsetup") { hostSetup(m); st = "room"; drawRoom(m); }
        else if (st === "room" && !G) drawRoom(m);
        return false;
      case "msg":
        if (st === "setup" || st === "config" || st === "starting") { fail(m.text); return true; }
        if (st === "room" && !G) { roomSay(m.text, true); return true; }
        return false;
      case "chat":
        if (st === "room" && !G) chatLine(m);
        return false;
      case "start":
        // (the side this player has in the battle: random, or changed in an online room, may not be the menu's)
        played = (m.players && m.players[m.you] && m.players[m.you].faction) || played;
        begun();
        return false;
      case "kicked":
        if (!G) { fail(m.text || "The host removed you from the game."); return true; }
        return false;
    }
    return false;
  }
  function first() {
    if (D.mode === "skirmish") { send({ t: "create", name: (D.name + "’s battle").slice(0, 30) }); st = "setup"; }
    else if (D.mode === "coop") { send({ t: "coop", mission: D.mission }); st = "setup"; }
    else if (D.mode === "tutorial") { send(D.lesson ? { t: "tutorial", lesson: D.lesson } : { t: "tutorial" }); st = "starting"; }
    else if (D.mode === "host") { send(D.coop ? { t: "coop", mission: D.mission } : { t: "create", name: D.room || (D.name + "’s game").slice(0, 30) }); st = "hostsetup"; }
    else if (D.mode === "replay") {
      st = "starting";
      RSTORE.get(D.replay).then((rp) => {
        if (!rp) { fail("That replay is no longer kept in this browser (it keeps the last ten)."); return; }
        NETX.watchNext = true; send({ t: "watch", replay: rp });
      }, () => fail("Replays can't be read in this browser."));
    }
    timer = setTimeout(() => { if (st === "setup" || st === "starting" || st === "hostsetup") fail("The game did not answer. Go back to the menu and try again."); }, 15000);
  }
  // a skirmish or a co-op mission with an automaton: everything the room needs, in the order the server takes it
  // (the seats first, since a map the host has not picked follows their number; then the map; then each seat)
  function configure(r) {
    clearTimeout(timer);
    if (D.mode === "coop") {
      const ally = D.side === "court" ? "concord" : D.side === "concord" ? "court" : "random";
      const lv = (r.coop && r.coop.levels || []).map((x) => x[0]);
      const diff = lv.includes(D.diff) ? D.diff : "normal";
      send({ t: "faction", i: 0, faction: D.side });
      send({ t: "difficulty", level: diff });
      send({ t: "addAI" });
      send({ t: "faction", i: 1, faction: ally });
      if (D.color != null) send({ t: "color", i: 0, color: D.color });
      if (D.ai[0] && D.ai[0].color != null) send({ t: "color", i: 1, color: D.ai[0].color });
      want = { coop: true, diff, ally };
    } else {
      const n = 1 + D.ai.length, maps = r.maps || [];
      let id = null, code = null;
      if (D.map) {
        const L = D.map.slice(0, 2), mp = maps.find((x) => x.id === L);
        if (!mp) return fail(`No map has the letters ${L}. The maps are ${maps.map((x) => x.id).join(", ")}.`);
        if (D.map.length > 2) { if (mp.fixed) return fail(`${mp.name} is drawn by hand and has no numbered versions: its code is just ${mp.id}.`); code = D.map; }
        else id = L;
        if (mp.players < n) return fail(`${mp.name} has ${mp.players} starts and there are ${n} commanders. Remove one or choose a larger map.`);
      }
      const teams = [D.team].concat(D.ai.map((a) => a.team));
      if (n > 2 && teams.every((t) => t != null && t === teams[0])) return fail("Every commander is on one team, so there is nobody to fight. Put someone on another team or on none.");
      for (let k = 0; k < D.ai.length; k++) send({ t: "addAI" });
      if (code) send({ t: "map", code }); else if (id) send({ t: "map", id });
      send({ t: "faction", i: 0, faction: D.side });
      if (D.hc) send({ t: "handicap", i: 0, hc: D.hc });
      D.ai.forEach((a, k) => { send({ t: "faction", i: k + 1, faction: a.faction }); if (a.level !== "normal") send({ t: "aiLevel", i: k + 1, level: a.level }); });
      if (n > 2) teams.forEach((t, i) => { if (t != null) send({ t: "team", i, team: t }); });
      // (colours: only those chosen in the menu; the rest follow their seats)
      [D.color].concat(D.ai.map((a) => a.color)).forEach((c, i) => { if (c != null) send({ t: "color", i, color: c }); });
      want = { n, id, code, teams };
    }
    st = "config";
    timer = setTimeout(() => fail("The room did not take these settings. Go back to the menu and begin again."), 10000);
    check(r);
  }
  // the room as the server holds it, against what was asked: when they agree, begin
  function check(r) {
    const s = r.slots || [];
    if (!want) return;
    if (want.coop) {
      if (!r.coop || r.coop.mission !== D.mission || r.coop.diff !== want.diff || s.length !== 2) return;
      if (s[0].faction !== D.side || s[1].faction !== want.ally) return;
    } else {
      if (s.length !== want.n || s[0].faction !== D.side || (s[0].hc || 0) !== D.hc) return;
      for (let k = 0; k < D.ai.length; k++) { const q = s[k + 1]; if (!q.ai || q.faction !== D.ai[k].faction || (q.level || "normal") !== D.ai[k].level) return; }
      if (want.n > 2 && !r.mapTeams && want.teams.some((t, i) => (s[i].team ?? null) !== t)) return;
      if (want.id && r.map !== want.id) return;
      if (want.code && String(r.code || "").toUpperCase() !== want.code) return;
    }
    clearTimeout(timer);
    st = "starting";
    setLine("Calling the commanders…");
    send({ t: "start", auto: D.auto, dev: D.dev });
    timer = setTimeout(() => fail("The game did not begin. Go back to the menu and try again."), 15000);
  }
  // hosting: a co-op mission with a friend starts in co-op mode with the mission and difficulty chosen in the menu
  function hostSetup(r) {
    clearTimeout(timer);
    send({ t: "faction", i: 0, faction: D.side });
    if (D.color != null) send({ t: "color", i: 0, color: D.color });
    if (D.coop && r.coop) { const lv = (r.coop.levels || []).map((x) => x[0]); if (lv.includes(D.diff)) send({ t: "difficulty", level: D.diff }); }
  }
  // The game has begun: the screen stays up, with the page's own progress, until the battlefield is ready: the
  // server's clock is held until every page has loaded everything the game can show (game.js loadWait: all players'
  // rosters, the mission's kinds, the trees and rocks), then the 3-2-1 over the battlefield. A page that finished
  // first says whom it waits for.
  function begun() {
    clearTimeout(timer);
    st = "game";
    loading(crumb.textContent, card.querySelector(".lx-title") ? card.querySelector(".lx-title").textContent : "", "Preparing the battlefield…");
    if (room && (D.mode === "host" || D.mode === "join")) { const t = card.querySelector(".lx-title"); if (t) t.textContent = room.name; }
    const t0 = performance.now(), prog = card.querySelector(".lx-prog"), pct = h("span", "lx-pct");
    card.querySelector(".lx-line").before(pct);
    const watch = () => {
      if (st !== "game") return;
      if (!G) { if (performance.now() - t0 < 5000) requestAnimationFrame(watch); return; }
      // the bar: determinate once the page knows how far it is (game.js G.loadF)
      if (prog && G.loadF > 0) { prog.classList.add("lx-det"); prog.style.setProperty("--f", Math.min(1, G.loadF).toFixed(3)); pct.textContent = Math.floor(Math.min(1, G.loadF) * 100) + "%"; }
      if (G.countdown === "wait" && performance.now() - t0 < 90000) { const c = $("countdown").textContent; if (c) setLine(c); requestAnimationFrame(watch); return; }
      if (prog) prog.style.setProperty("--f", "1");
      pct.textContent = "100%";
      hide();
    };
    requestAnimationFrame(watch);
  }
  // a game over: home, unless the line was lost (game.js then tries once to rejoin, or calls lost())
  function afterGame() {
    if (api.dropped) { api.dropped = false; loading("Online", "The line was lost", "Trying to rejoin…"); st = "room"; return; }
    home();
  }
  function lost(why) {
    api.dropped = false;
    if (st === "away") return;
    fail(why || "The connection closed.");
  }
  // lobby words (a refusal in a room, a warning from online play)
  function say(text) {
    if (st === "room" && !G && room) { roomSay(text, true); return true; }
    if (st === "room" && !G) { setLine(text); return true; }
    return false;
  }

  // ---- the room screen (online): the same lobby as the menu's Play and Co-op panels: the commanders (each with its
  // colour, faction, team and skill or handicap in its row), the invite and the talk on the left, the map large on the
  // right, Leave and the host's Begin in the footer
  let roomEls = null, colorSent = false;
  const CNAMES = ["Red", "Blue", "Green", "Yellow", "Purple", "Teal"];
  const colorOf = (s, i) => COLORS[Number.isInteger(s.color) ? s.color : i] || COLORS[0];
  function drawRoom(r) {
    const host = r.host === r.you, co = r.coop || null;
    // (a colour chosen in the menu, for a guest: asked for once its seat is there)
    if (!colorSent && D && D.color != null) { const i = r.slots.findIndex((q) => q.cid === r.you); if (i >= 0) { colorSent = true; if (r.slots[i].color !== D.color) send({ t: "color", i, color: D.color }); } }
    if (!roomEls || !card.contains(roomEls.body)) {
      frame("", "");
      card.classList.add("lx-room");
      const head = h("div", "lx-roomhead"), body = h("div", "lx-roombody"), side = h("div", "lx-roomside"), main = h("div", "lx-roommain");
      const chat = h("div", "lx-chat"), log = h("div", "lx-log"), inp = h("input"); inp.maxLength = 200; inp.placeholder = "Say something… (Enter)";
      inp.onkeydown = (e) => { if (e.key === "Enter" && inp.value.trim()) { send({ t: "chat", text: inp.value.trim().slice(0, 200) }); inp.value = ""; } };
      chat.append(h("div", "lx-lab", "Talk"), log, inp);
      const status = h("p", "lx-status"), foot = h("footer", "lx-foot");
      body.append(main, side);
      main.append(h("div", "lx-roomfields"), chat);
      card.append(head, body, status, foot);
      roomEls = { head, body, main: main.firstChild, side, log, status, foot };
      lastRoomKey = "";
    }
    const E = roomEls;
    const t = card.querySelector(".lx-title") || h("h2", "lx-title");
    // the head: the room's name and how full it is
    E.head.textContent = "";
    const cur = (r.maps || []).find((x) => x.id === r.map), starts = co ? co.seats : cur ? cur.players : 2;
    t.textContent = r.name; E.head.append(h("div", "lx-eyebrow", co ? "Co-op mission" : "Multiplayer"), t, h("span", "lx-count", `${r.slots.length} of ${starts} ${co ? "commanders" : "starts"}`));
    E.main.textContent = "";
    // the invite: the code and a link to send (the host's page opens it to friends once PeerJS has a line)
    if (host) {
      const inv = h("div", "lx-invite");
      if (typeof NET === "undefined" || !NET.available) inv.append(h("span", "lx-bad", "Online play couldn't load here (the PeerJS library did not arrive): friends cannot join this game."));
      else if (!NET.code) inv.append(h("span", "lx-dim", "Opening your game to friends…"));
      else {
        inv.append(h("code", null, "BA-" + NET.code));
        const cp = button("Copy invite link", "lx-ghost", () => { const l = NET.inviteLink(); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => { cp.textContent = "Copied"; }, () => prompt("Invite link:", l)); });
        inv.append(cp);
      }
      E.main.append(field("Invite a friend", inv));
    }
    // the mode: the host's choice
    const mode = h("div", "lx-seg"); mode.setAttribute("role", "radiogroup"); mode.setAttribute("aria-label", "Mode");
    for (const [k, l] of [["versus", "Versus"], ["coop", "Co-op mission"]]) {
      const on = (co ? "coop" : "versus") === k, b = button(l, "", () => { if (!on && host) send({ t: "mode", mode: k }); });
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on)); b.disabled = !host && !on; mode.append(b);
    }
    E.main.append(field("Mode", mode));
    // the commanders
    const seats = h("div", "lx-seats"); seats.setAttribute("role", "list");
    const chosen = r.slots.map((s) => (s.colorSet ? s.color : null));
    r.slots.forEach((s, i) => {
      const mine = s.cid === r.you, edit = mine || (s.ai && host);
      const row = h("div", "lx-seat"); row.setAttribute("role", "listitem"); row.style.setProperty("--c", colorOf(s, i));
      const nm = h("div", "lx-nm"); nm.append(h("b", null, s.name));
      if (s.cid === r.host) nm.append(h("span", "lx-tag", "Host"));
      if (mine) nm.append(h("span", "lx-tag", "You"));
      if (s.ai) nm.append(h("span", "lx-tag dim", "Automaton"));
      // the colours: its own ringed; one another seat has chosen is taken
      const sw = h("div", "lx-sw"); sw.setAttribute("role", "radiogroup"); sw.setAttribute("aria-label", "Colour");
      COLORS.forEach((c, k) => {
        const taken = chosen.some((q, j) => j !== i && q === k), b = h("button"); b.type = "button"; b.style.setProperty("--s", c);
        b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(s.color === k)); b.title = CNAMES[k] + (taken ? " (taken)" : ""); b.setAttribute("aria-label", CNAMES[k]);
        b.disabled = !edit || taken; if (edit && !taken) b.onclick = () => send({ t: "color", i, color: k });
        sw.append(b);
      });
      nm.append(sw);
      if (s.ai && host) { const x = button("✕", "lx-x", () => send({ t: "kick", i })); x.title = x.ariaLabel = "Remove " + s.name; nm.append(x); }
      const cfg = h("div", "lx-cfg");
      const fa = s.faction || "concord";
      cfg.append(edit ? select("Faction", Object.entries(FA), fa, (v) => send({ t: "faction", i, faction: v })) : h("span", "lx-dim", FA[fa] || fa));
      if (s.ai) cfg.append(host ? select("Automaton skill", Object.entries(LV), s.level || "normal", (v) => send({ t: "aiLevel", i, level: v })) : h("span", "lx-dim", LV[s.level || "normal"]));
      else if (mine) { const o = []; for (let v = 0; v <= 50; v += 5) o.push([String(v), v ? `−${v}% health` : "No handicap"]); cfg.append(select("Handicap: your units have this much less health", o, s.hc || 0, (v) => send({ t: "handicap", i, hc: Number(v) }))); }
      else cfg.append(h("span", "lx-dim", s.hc ? `Handicap −${s.hc}%` : ""));
      if (!co && r.mapTeams) cfg.append(h("span", "lx-dim", "Team " + (r.mapTeams[i] + 1)));
      else if (!co && r.slots.length > 2) {
        const opts = [["", "No team"]]; for (let k = 0; k < starts; k++) opts.push([String(k), "Team " + (k + 1)]);
        cfg.append(edit ? select("Allies share vision and win together", opts, s.team == null ? "" : s.team, (v) => send({ t: "team", i, team: v === "" ? null : Number(v) })) : h("span", "lx-dim", s.team == null ? "No team" : "Team " + (s.team + 1)));
      }
      row.append(nm, cfg); seats.append(row);
    });
    if (co && r.slots.length < co.seats) { const row = h("div", "lx-seat open"); row.append(h("div", "lx-nm", "Open seat"), h("div", "lx-dim", "A friend can join it; or begin, and an automaton takes it.")); seats.append(row); }
    const add = button("+ Add automaton", "lx-ghost lx-add", () => send({ t: "addAI" }));
    add.disabled = r.slots.length >= (co ? co.seats : 6);
    E.main.append(field("Commanders", seats));
    if (host) E.main.append(add);
    // the map (versus) or the mission (co-op), with its picture, large
    E.side.textContent = "";
    const cv = h("canvas", "lx-map"); cv.width = cv.height = 720;
    if (r.preview) { try { R.mapPreview(cv, r.preview, { colors: r.slots.map(colorOf).concat(COLORS.slice(r.slots.length)), owner: mapOwners(r), tracks: co && co.tracks, roads: co && co.roads, marks: co && co.marks }); cv.onclick = () => showMapBig(room); cv.title = "Click for a larger map"; } catch (e) { console.warn(e); } }
    else { const g = cv.getContext("2d"); g.fillStyle = "#1c1e24"; g.fillRect(0, 0, 720, 720); g.fillStyle = "rgba(236,230,218,0.7)"; g.font = "italic 72px 'Noto Serif Display', serif"; g.textAlign = "center"; g.fillText("Uncharted", 360, 360); g.font = "32px 'Fira Sans', sans-serif"; g.fillText("a new land each battle", 360, 420); }
    E.side.append(cv);
    if (co) {
      if (host && co.missions && co.missions.length > 1) E.side.append(field("Mission", select("Mission", co.missions.map(([id, title]) => [id, title]), co.mission, (v) => send({ t: "mission", id: v }))));
      else E.side.append(h("h3", "lx-mtitle", co.title));
      E.side.append(field("Difficulty", host ? select("Difficulty", co.levels, co.diff, (v) => send({ t: "difficulty", level: v })) : h("b", null, (co.levels.find((l) => l[0] === co.diff) || ["", co.diff])[1])));
      const [goal, figs] = co.goal || ["", []];
      const gp = h("p", "lx-goal"); String(goal).split(/(\{\d+\})/).forEach((part) => { const mm = /^\{(\d+)\}$/.exec(part); gp.append(mm ? h("b", null, String(figs[+mm[1]])) : document.createTextNode(part)); });
      E.side.append(gp);
      const ul = h("ul", "lx-brief"); (co.brief || []).forEach((b) => ul.append(h("li", null, b))); E.side.append(ul);
    } else if (cur) {
      const kind = cur.teams ? "2 v 2" : cur.players === 2 ? "1 v 1" : cur.fixed ? cur.players + " players" : "up to " + cur.players + " players";
      if (host) {
        const sel = select("Map", r.maps.map((mp) => [mp.id, `${mp.name} (${mp.teams ? "2 v 2" : mp.players === 2 ? "1 v 1" : mp.fixed ? mp.players + " players" : "up to " + mp.players})`]), r.map, (v) => send({ t: "map", id: v }));
        [...sel.options].forEach((o, k) => { if (r.maps[k].players < r.slots.length) o.disabled = true; });
        E.side.append(field("Map", sel));
      } else E.side.append(h("h3", "lx-mtitle", cur.name));
      E.side.append(h("div", "lx-dim", kind + " · " + cur.players + " starts"));
      E.side.append(h("p", "lx-dim lx-mdesc", cur.desc + (cur.fixed ? "" : " A new map each battle.")));
    }
    // the footer: leave, and the host's Begin
    E.foot.textContent = "";
    E.foot.append(button("Leave", "lx-ghost", () => { leaveRoom(); home(); }));
    if (host) {
      const go = button(co ? "Begin mission" : "Begin battle", "lx-primary", () => {
        if (!co && r.slots.length < 2 && !armed) { armed = 1; go.textContent = "No opponent: press again to play alone"; roomSay("You have no opponent: nothing will attack you and the battle won’t end until you leave.", true); setTimeout(() => { armed = 0; if (go.isConnected) go.textContent = "Begin battle"; }, 5000); return; }
        armed = 0; send({ t: "start" });
      });
      E.foot.append(go);
    } else E.foot.append(h("span", "lx-dim", "Waiting for the host to begin…"));
    root.classList.remove("lx-gone");
  }
  function field(label, inner, note) { const f = h("div", "lx-field"); f.append(h("div", "lx-lab", label), inner); if (note) f.append(h("div", "lx-note", note)); return f; }
  function select(title, opts, value, onchange) {
    const s = h("select"); s.title = title; s.setAttribute("aria-label", title);
    for (const [k, v] of opts) { const o = h("option", null, v); o.value = k; if (String(value) === String(k)) o.selected = true; s.append(o); }
    s.onchange = () => onchange(s.value);
    return s;
  }
  function roomSay(text, bad) { if (!roomEls) { setLine(text); return; } roomEls.status.textContent = text; roomEls.status.classList.toggle("lx-bad", !!bad); }
  function chatLine(m) {
    if (!roomEls) return;
    const p = h("p"); const b = h("b", null, m.from + ": "); if (m.color) b.style.color = m.color; p.append(b, document.createTextNode(m.text)); roomEls.log.append(p);
    while (roomEls.log.children.length > 40) roomEls.log.firstChild.remove();
    roomEls.log.scrollTop = roomEls.log.scrollHeight;
  }

  Object.assign(api, { begin, msg, say, lost, afterGame, home });
  Object.defineProperty(api, "state", { get: () => st });
  return api;
})();
