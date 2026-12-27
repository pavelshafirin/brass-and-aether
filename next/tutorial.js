// The tutorial's lessons (loaded after game.js). The player commands the Brass Concord against a small, scripted
// Verdant Court outpost (sim/tutorial.js) on the Training Grounds. The lessons run here, on the page, because they
// watch things only the page knows (the selection, control groups, the camera); they ask the simulation for the
// enemy's moves with cmd({c: "tut", ev}) and hear back through {t: "tut"} messages.
//   TUT.start(lesson) when a tutorial game starts · TUT.update() on the UI timer · TUT.event(m) · TUT.over(won) · TUT.stop()
// How far the player has come is kept in localStorage "ba_tut" ({ at: the furthest lesson reached, from 0; n: how many
// lessons there are; done: true once the outpost fell; t: when}), for the menu's Tutorial page, which offers to
// continue from there. A game begun at a later lesson (the start message's `lesson`) has its world set up by the
// simulation as the earlier lessons would have left it (sim tutorial.js lesson_start).
//   TUT.hi(button): true for the command card button the current lesson points at (drawn highlighted)
//   TUT.drawWorld(ctx, now) / TUT.drawScreen(ctx, now): rings and arrows over what the lesson is about, and an arrow
//   at the screen's edge towards a place off screen
// The student's Engineers start idle: the first lesson selects them and sends them mining. Every lesson asks for one
// thing to do (selecting what does it is part of the same lesson) and moves on by itself as soon as its order is carried
// out (a building's site laid down, a unit queued), not when the work is finished. A building only placed does not count
// yet: its Engineer may be sent elsewhere before reaching the spot, and the next lesson ("right-click the pump") then
// spoke of a site that was never made (play-test, Dec 2026); while it walks there the lesson says so, and if the order
// is dropped it asks for the building again. A reminder about supply cuts in whenever it is
// about to run out, and one about a building left unfinished whenever nobody is building it (its Engineer given another
// job, or killed): otherwise a student who sent the Tenement's builder off to the next lesson's Barracks waited for
// ever on a Tenement at 5% (play-test, Dec 2026). Where a lesson needs a worker, one free Engineer is ringed (any will
// do: one not building); a lesson about a resource lights its counter at the top.
"use strict";

const TUT = (() => {
  let step = -1, panel = null, sig = "", target = null, camStart = null, pingT = 0;
  const flags = {};
  const mine = (kind, built) => [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === kind && (!built || !(e.extra && e.extra.p != null)));
  const building = (kind) => mine(kind).find((e) => e.extra && e.extra.p != null);
  // build orders sent (counted in cmd below), and the Engineers still walking to a site of a kind (their order points
  // in the snapshot: ["b", x, y, kind] for a building not yet begun)
  const orders = {};
  const onTheWay = (kind) => mine("engineer").filter((e) => Array.isArray(e.extra) && e.extra.some((o) => o[0] === "b" && o[3] === kind)).length;
  // placed: standing, going up, or an Engineer still on the way to lay it down
  const placed = (kind) => mine(kind).length + onTheWay(kind);
  // what a building lesson says under its text: on the way, or the order dropped before a site was made
  const siteHint = (kind) => {
    if (mine(kind).length) return "";
    const n = D.buildings[kind].name;
    // (the order reaches the snapshot a moment after the click)
    if (onTheWay(kind) || performance.now() - (orders[kind + "_t"] || -1e9) < 1500) return `The Engineer is on the way to lay down the ${n}.`;
    if (orders[kind]) return `The Engineer never started the ${n}: place it again.`;
    return "";
  };
  const queued = (b, kind) => !!(b && b.extra && b.extra.q && b.extra.q.some((q) => q[0] === kind));
  const selected = () => [...G.sel].map((id) => G.ents.get(id)).filter(Boolean);
  const P = () => (G.pl && G.pl[G.me]) || { coal: 0, aether: 0, used: 0, cap: 0 };
  const key = (k) => `<kbd>${k}</kbd>`;
  const hk = (kind) => (D.buildings[kind] || D.units[kind]).hotkey;
  const hall = () => mine("hall")[0];
  // a free Engineer: one not off building something (the sim flags builders with the sign bit)
  const free = (e) => e.kind === "engineer" && !(e.fl & (1 << 31));
  const freeSelected = () => selected().some(free);
  // one free Engineer to point at (the same one while it stays free), unless the player already has one selected;
  // any Engineer the player picks will do
  const oneFree = () => {
    if (freeSelected()) return [];
    let e = flags.pick != null && G.ents.get(flags.pick);
    if (!e || !free(e)) { const h = hall(), fr = mine("engineer").filter(free); e = h ? nearest(fr, h.x, h.y, 1)[0] : fr[0]; flags.pick = e ? e.id : null; }
    return e ? [e] : [];
  };
  const progress = (kind) => { const b = building(kind); return b ? `${D.buildings[kind].name}: ${b.extra.p}%` : ""; };
  const nearest = (list, x, y, n) => list.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, n);
  // what usually holds a new player up, said while it does
  const stuck = (unit) => {
    const p = P(), u = D.units[unit];
    if (p.used + u.supply > p.cap && p.cap < 200) return "";       // (the supply reminder takes over)
    if (p.coal < u.cost[0]) return "Waiting for coal. More Engineers mine faster.";
    if (p.aether < u.cost[1]) return "Waiting for aether. Put another Engineer on the pump.";
    return "";
  };
  const near = (kind, n) => { const h = hall(); return h ? nearest([...G.ents.values()].filter((e) => e.isRes && e.kind === kind), h.x, h.y, n) : []; };
  const unlessSelected = (kind) => (selected().some((e) => e.kind === kind) ? [] : mine(kind));
  // the Barracks to point at: none while one is selected or already training
  const idleBarracks = () => (selected().some((e) => e.kind === "barracks") ? [] : mine("barracks").filter((b) => !(b.extra && b.extra.q)));

  // each lesson: title, text (short HTML), done() or goal() => [have, want], hint(), hi (the command card button to
  // light up, or a function giving it), marks() (things in the world to ring), enter() when it starts, show() (a place to point at),
  // skip: false where skipping would break the story
  const STEPS = [
    { title: "Mine coal", top: "rCoal",
      text: () => `Select your Engineers: drag a box around them with the left button. Then <b>right-click a coal patch</b>. Your coal shows at the top right.`,
      marks: () => mine("engineer").filter((e) => !(e.fl & 4) && !(orders.mine && orders.mine.has(e.id))).concat(near("coal", 3)),
      done: () => (orders.mine && orders.mine.size >= 3) || mine("engineer").filter((e) => e.fl & 4).length >= 3 },
    { title: "The camera",
      text: () => `Move the camera with the ${key("arrow keys")}, the screen edge, or by dragging with the middle mouse button; the wheel zooms. ${key("Backspace")} jumps back home. In the 3D view, hold ${key("Alt")} and drag to turn the view; ${key("Alt+Backspace")} turns it back.`,
      enter: () => { camStart = { x: G.cam.x, y: G.cam.y }; },
      done: () => Math.hypot(G.cam.x - camStart.x, G.cam.y - camStart.y) > 6 * T },
    { title: "More Engineers",
      text: () => `Select the <b>Town Hall</b> and press ${key(hk("engineer"))}. Queue two.`,
      enter: () => { flags.eng0 = mine("engineer").length; },
      marks: () => unlessSelected("hall"),
      done: () => queued(hall(), "engineer") || mine("engineer").length > flags.eng0, hi: { train: "engineer" } },
    { title: "Tenement", top: "rSupply",
      text: () => `Units need <b>supply</b> (top right). Select an Engineer, press ${key("B")}, then ${key(hk("tenement"))}, and place a <b>Tenement</b> for more. That Engineer stays to build it.`,
      marks: oneFree,
      hint: () => siteHint("tenement"),
      done: () => mine("tenement").length > 0, hi: { place: "tenement" } },
    { title: "Barracks",
      text: () => `Leave the first Engineer building. Select <b>another</b> one, press ${key("B")}, then ${key(hk("barracks"))}, and place a <b>Barracks</b>.`,
      marks: oneFree,
      hint: () => siteHint("barracks"),
      done: () => mine("barracks").length > 0, hi: { place: "barracks" } },
    { title: "Aether Pump", top: "rAether",
      text: () => `Glowing vents give <b>aether</b>. Select a free Engineer (not a builder), press ${key("B")}, then ${key(hk("pump"))}, and click a vent.`,
      marks: () => oneFree().concat(near("vent", 1)),
      hint: () => siteHint("pump"),
      done: () => mine("pump").length > 0, hi: { place: "pump" } },
    { title: "Pump crew",
      text: () => `Select one more Engineer and <b>right-click the pump</b>.`,
      marks: () => oneFree().concat(mine("pump")),
      hint: () => progress("pump"),
      done: () => P().aether >= 25 || (orders.crew && orders.crew.size >= 1) || mine("pump").some((p) => mine("engineer").filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 3.5 * T).length >= 2) },
    { title: "Riflemen",
      text: () => `Select the <b>Barracks</b> and press ${key("R")}. Queue a few.`,
      marks: () => unlessSelected("barracks"),
      hint: () => progress("barracks") || stuck("rifleman"),
      done: () => mine("rifleman").length > 0 || mine("barracks").some((b) => queued(b, "rifleman")), hi: { train: "rifleman" } },
    { title: "Army",
      text: () => `Train <b>5 Riflemen</b>. To choose where they gather, select the Barracks and right-click the ground.`,
      goal: () => [mine("rifleman").length, 5],
      marks: idleBarracks,
      hint: () => progress("barracks") || stuck("rifleman"), hi: { train: "rifleman" } },
    { title: "Royal Academy",
      enter: () => { if (!flags.raid) { flags.raid = true; cmd({ c: "tut", ev: "raid" }); } },
      // placed: more Riflemen while it goes up (the Rocketeers lesson waits until it stands)
      text: () => (placed("academy") > 0
        ? `While the Academy goes up, train more <b>Riflemen</b> at the Barracks.`
        : `Select a free Engineer, press ${key("B")}, then ${key(hk("academy"))}, and place a <b>Royal Academy</b>. It unlocks Rocketeers, which wreck buildings.`),
      marks: () => (placed("academy") > 0 ? idleBarracks() : oneFree()),
      hint: () => (placed("academy") > 0 ? progress("academy") || siteHint("academy")
        : orders.academy ? siteHint("academy") : P().aether < D.buildings.academy.cost[1] ? "Waiting for aether. Put another Engineer on the pump." : P().coal < D.buildings.academy.cost[0] ? "Waiting for coal. More Engineers mine faster." : ""),
      done: () => mine("academy", true).length > 0,
      hi: () => (placed("academy") > 0 ? { train: "rifleman" } : { place: "academy" }) },
    { title: "Rocketeers",
      text: () => `Select the <b>Barracks</b> and press ${key(hk("rocketeer"))} to train Rocketeers until you have <b>4</b>. A Barracks queues five at most: add more as it empties.`,
      goal: () => [mine("rocketeer").length, 4],
      marks: idleBarracks,
      // (the Riflemen of the lesson before may still fill the queue: "Queue is full." on the fourth press, said here)
      hint: () => (mine("barracks").length && mine("barracks").every((b) => b.extra && b.extra.q && b.extra.q.length >= 5) ? "The queue is full. Add the rest when a soldier steps out." : stuck("rocketeer")),
      hi: { train: "rocketeer" } },
    { title: "Attack", skip: false,
      text: () => `Press ${key("Z")} to select your army, then ${key("A")}, and click the outpost. Destroy every building.`,
      enter: () => { if (!flags.target) { flags.target = true; cmd({ c: "tut", ev: "target" }); } },
      hint: () => (mine("rocketeer").length + mine("rifleman").length === 0 ? "Your army is gone. Train more and try again." : ""),
      done: () => false, show: () => target },
  ];

  const TENEMENT = STEPS.findIndex((s) => s.title === "Tenement");
  // cuts in over any lesson after the first Tenement: supply about to run out with no Tenement going up
  const SUPPLY = { title: "Supply almost full", supply: true, cut: "Supply", urgent: true,
    text: () => `Build another <b>Tenement</b>: a free Engineer, ${key("B")}, then ${key("T")}.`,
    marks: oneFree, hi: { place: "tenement" } };
  const supplyLow = () => {
    const p = P();
    return step > TENEMENT && step < STEPS.length && p.cap > 0 && p.cap < 200 && p.used + 3 >= p.cap && !building("tenement")
      && !(orders.tenement > mine("tenement").length && performance.now() - (orders.tenement_t || 0) < 20000);
  };
  // cuts in over any lesson (ahead of the supply reminder, which an unfinished Tenement keeps quiet): a building of the
  // student's that nobody has been building for LEFT_MS. Its builders are the Engineers whose order (the snapshot's
  // order points, extra) is to build it or to repair it (right-clicking a site sends a repair).
  const LEFT_MS = 3000, leftSince = new Map();
  const onIt = (e, b) => Array.isArray(e.extra) && e.extra[0] && (e.extra[0][0] === "b" || e.extra[0][0] === "r") && Math.abs(e.extra[0][1] - b.x) < T && Math.abs(e.extra[0][2] - b.y) < T;
  let leftAt = 0, leftLast = null;
  const leftSite = () => {
    const now = performance.now();
    if (now - leftAt < 200) return leftLast && G.ents.get(leftLast.id) || null;   // (asked many times a frame)
    leftAt = now;
    const engs = mine("engineer");
    let worst = null;
    for (const b of [...G.ents.values()]) {
      if (b.owner !== G.me || !b.isBld || !(b.extra && b.extra.p != null)) continue;
      if (engs.some((e) => onIt(e, b))) { leftSince.delete(b.id); continue; }
      if (!leftSince.has(b.id)) leftSince.set(b.id, now);
      if (now - leftSince.get(b.id) > LEFT_MS && (!worst || leftSince.get(b.id) < leftSince.get(worst.id))) worst = b;
    }
    for (const id of leftSince.keys()) if (!G.ents.has(id)) leftSince.delete(id);
    return (leftLast = worst);
  };
  const SITE = { title: "", cut: "Unfinished", urgent: true,
    text: () => { const b = flags.site, n = b ? D.buildings[b.kind].name : "building";
      return `Your <b>${n}</b> stands at ${b && b.extra ? b.extra.p : 0}% and nobody is building it: an Engineer given another job leaves its building. Select an Engineer and <b>right-click the ${n}</b> to finish it.`; },
    marks: () => (flags.site ? [flags.site] : []).concat(oneFree()),
    show: () => flags.site, label: () => (flags.site ? D.buildings[flags.site.kind].name : "") };
  const cur = () => {
    if (step < 0 || step >= STEPS.length) return null;
    const b = leftSite();
    if (b) { flags.site = b; SITE.title = D.buildings[b.kind].name + " left unfinished"; return SITE; }
    flags.site = null;
    return supplyLow() ? SUPPLY : STEPS[step];
  };

  // the player's progress, for the menu (see the top of this file)
  const KEY = "ba_tut";
  function kept() { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function keep(at, done) {
    const v = kept();
    const o = { at: Math.max(Number.isInteger(v.at) ? v.at : 0, at), n: STEPS.length, done: !!(v.done || done), t: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* not kept */ }
  }

  function go(i) {
    step = i;
    if (step < STEPS.length) keep(step, false);
    sig = "";
    const s = STEPS[step];
    if (s && s.enter) s.enter();
    if (s) SFX.play("research", 0.5);
    G.cardSig = "";
  }

  function render() {
    const s = cur();
    if (!panel || !s) return;
    const g = s.goal ? s.goal() : null, h = s.hint ? s.hint() : "", sh = s.show ? s.show() : null;
    const html = `<h3>${s.title}</h3><p>${s.text()}</p>` +
      (g ? `<div class="tutBar"><i style="width:${Math.min(100, (100 * g[0]) / g[1])}%"></i><span>${Math.min(g[0], g[1])} / ${g[1]}</span></div>` : "") +
      (h ? `<p class="tutHint">${h}</p>` : "") +
      `<div class="tutBtns"><span class="tutStep">${s.cut || `Lesson ${step + 1} of ${STEPS.length}`}</span>` +
      (sh ? `<button class="dark small" data-a="show">Show me</button>` : "") +
      (!s.cut && s.skip !== false ? `<button class="dark small" data-a="skip">Skip</button>` : "") +
      `<button class="dark small" data-a="leave">${flags.leaveArm ? "Click again to leave" : "Leave"}</button></div>`;
    if (html === sig) return;
    sig = html;
    panel.innerHTML = html;
    panel.classList.toggle("urgent", !!s.urgent);
    // the resource counter a lesson talks about glows
    for (const id of ["rCoal", "rAether", "rSupply"]) { const el = $(id); if (el) el.parentElement.classList.toggle("tuthi", s.top === id); }
    for (const b of panel.querySelectorAll("button")) b.onclick = () => act(b.dataset.a);
  }

  function act(a) {
    const s = cur();
    if (a === "skip") go(step + 1);
    else if (a === "show" && s && s.show && s.show()) { const p = s.show(); centerOn(p.x, p.y); }
    else if (a === "leave") {
      // two clicks, so a stray one doesn't throw the lesson away
      if (!flags.leaveArm) { flags.leaveArm = true; setTimeout(() => { flags.leaveArm = false; sig = ""; }, 4000); }
      else { leaveRoom(); endGame(); return; }
    }
    render();
  }

  // a bouncing arrow pointing down at (x, y) on screen, with an optional label above it
  function arrowDown(ctx, x, y, now, label) {
    const b = Math.sin(now / 160) * 5;
    ctx.save();
    ctx.translate(x, y - 10 + b);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-13, -16); ctx.lineTo(-5, -16); ctx.lineTo(-5, -32); ctx.lineTo(5, -32); ctx.lineTo(5, -16); ctx.lineTo(13, -16); ctx.closePath();
    ctx.fillStyle = "#ffd760"; ctx.strokeStyle = "#3a2405"; ctx.lineWidth = 2.5; ctx.fill(); ctx.stroke();
    if (label) {
      ctx.font = "bold 15px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "#000"; ctx.fillStyle = "#ffe9a8";
      ctx.strokeText(label, 0, -40); ctx.fillText(label, 0, -40);
    }
    ctx.restore();
  }

  return {
    start(from) {
      step = -1; target = camStart = null;
      for (const k in flags) delete flags[k];
      from = Number.isInteger(from) && from > 0 && from < STEPS.length ? from : 0;
      // (begun past the Academy lesson: its raid is not sent; the student's side comes set up from the simulation)
      if (from > STEPS.findIndex((s) => s.title === "Royal Academy")) flags.raid = true;
      for (const k in orders) delete orders[k];
      // watch the build orders going out (game.js's cmd), so placing a building is enough to move on
      if (!cmd.tut) {
        const send0 = cmd;
        cmd = (m) => {
          // (only one the player can pay for: the game turns the others down)
          const c = m && m.c === "build" && D.buildings[m.kind] && D.buildings[m.kind].cost;
          if (panel && c && P().coal >= c[0] && P().aether >= c[1]) { orders[m.kind] = Math.max(orders[m.kind] || 0, mine(m.kind).length) + 1; orders[m.kind + "_t"] = performance.now(); }
          // Engineers sent to a pump (to help build it or to pump) or to coal, by id
          const tg = m && m.tid != null && G.ents.get(m.tid);
          const to = tg && (tg.kind === "pump" && tg.owner === G.me ? "crew" : tg.isRes && tg.kind === "coal" ? "mine" : null);
          if (panel && to && m.ids) for (const id of m.ids) { const e = G.ents.get(id); if (e && e.kind === "engineer") (orders[to] || (orders[to] = new Set())).add(id); }
          return send0(m);
        };
        cmd.tut = true;
      }
      panel = document.createElement("div");
      panel.id = "tutPanel";
      $("ui").appendChild(panel);
      $("ui").classList.add("tut");
      G.tutorial = true;
      go(from);
      render();
    },
    stop() {
      if (panel) panel.remove();
      $("ui").classList.remove("tut");
      for (const id of ["rCoal", "rAether", "rSupply"]) { const el = $(id); if (el) el.parentElement.classList.remove("tuthi"); }
      const el = $("tutOver");
      if (el) el.remove();
      panel = null; step = -1;
    },
    active() { return !!panel && step >= 0; },
    update() {
      if (!panel || !G) return;
      // (under the Victory / Defeat banner the closing words are on the banner: the panel shows them again only once
      // the banner is closed, not twice at once)
      panel.classList.toggle("hidden", !$("over").classList.contains("hidden"));
      if (G.countdown) return;
      const s = STEPS[step];
      // (lessons check what exists, so one done ahead of time is passed straight away)
      if (s && ((s.done && s.done()) || (s.goal && (() => { const g = s.goal(); return g[0] >= g[1]; })()))) go(step + 1);
      // keep the lesson's marker flashing on the minimap
      const now = performance.now(), mk = cur() && cur().show && cur().show();
      if (mk && now - pingT > 2800) { pingT = now; G.pings.push({ x: mk.x, y: mk.y, t: now }); }
      render();
    },
    event(m) {
      if (!G) return;
      if (m.ev === "target") target = { x: m.x, y: m.y };
      sig = "";
    },
    over(won) {
      if (!panel) return;
      step = STEPS.length;
      if (won) keep(STEPS.length - 1, true);
      // the closing words go on the Victory / Defeat banner, and stay in the panel when the banner is closed
      let el = $("tutOver");
      if (!el) { el = document.createElement("div"); el.id = "tutOver"; $("overText").after(el); }
      panel.classList.remove("urgent");
      el.innerHTML = panel.innerHTML = won
        ? `<h3>Tutorial complete!</h3><p>The outpost is ash. Next, fight a skirmish: from the menu choose <b>Play</b>, set its Automaton (the
           computer commander) to Easy and press <b>Begin battle</b>. Or play the Verdant Court, which grows its buildings from its workers on
           living Bloom. In battle ${key("?")} opens the Field Manual with every hotkey; the menu's Codex lists them under Basics.</p>`
        : `<h3>The base has fallen</h3><p>Don't worry: go back to the menu, where the Tutorial panel offers to continue from this lesson. Keep your Riflemen together at home when the raiders come.</p>`;
    },
    // the command card button the current lesson points at: the building to place (or the Build button that opens the
    // build menu), or the unit to train
    hi(b) {
      const s = cur();
      const h = s && (typeof s.hi === "function" ? s.hi() : s.hi);
      if (!panel || !h || !b) return false;
      if (h.place) return (b.act === "place" && b.kind === h.place) || (b.act === "menu" && G.menu !== "build");
      if (h.train) return b.act === "train" && b.kind === h.train;
      return false;
    },
    // rings round what the lesson is about, with an arrow over each (world space)
    drawWorld(ctx, now) {
      const s = cur();
      if (!panel || !s) return;
      const list = s.marks ? s.marks() : [];
      const f = (Math.sin(now / 180) + 1) / 2, z = G.cam.z;
      for (const e of list) {
        const r = (e.isBld || e.isRes ? Math.max(e.w, e.h) * T * 0.62 : (e.r || 10) + 7) + f * 4;
        R.ellipse(ctx, e.x, e.y + (e.isBld || e.isRes ? 0 : 2), r, r * 0.78, null, `rgba(255,215,96,${0.55 + f * 0.45})`, 3.5 / Math.max(0.5, z));
      }
      flags.marked = list;
    },
    // arrows in screen space: over each ringed thing, and towards the place the lesson points at (at the screen's
    // edge while it is off screen)
    drawScreen(ctx, now) {
      const s = cur();
      if (!panel || !s) return;
      const z = G.cam.z;   // (map to screen through toScreen, which knows the 3D view)
      const p = s.show && s.show();
      // (over a building, clear of its production bubble, which sits up to 39px above the roof; the place the lesson
      // shows gets its own labelled arrow below, not a second one here)
      for (const e of (flags.marked || []).slice(0, 6)) { if (p && e.id != null && e.id === p.id) continue; const q = e.isBld ? toScreen(e.x, e.oy * T - 42) : toScreen(e.x, e.y); arrowDown(ctx, q[0], e.isBld ? q[1] : q[1] - (e.isRes ? e.h * T * 0.55 : 14) * z, now); }
      if (!p) return;
      const w = viewW() * z, h = (innerHeight - hudPx()) , [x, y] = toScreen(p.x, p.y);
      const label = s.label ? s.label() : "Court outpost";
      if (x > 30 && x < w - 30 && y > 60 && y < h - 20) { arrowDown(ctx, x, y - 20, now, label); return; }
      // off screen: an arrow on the edge, pointing the way
      const cx = w / 2, cy = h / 2, a = Math.atan2(y - cy, x - cx);
      const k = Math.min((w / 2 - 50) / Math.max(1e-6, Math.abs(Math.cos(a))), (h / 2 - 60) / Math.max(1e-6, Math.abs(Math.sin(a))));
      const ex = cx + Math.cos(a) * k, ey = cy + Math.sin(a) * k, b = Math.sin(now / 160) * 6;
      ctx.save();
      ctx.translate(ex + Math.cos(a) * b, ey + Math.sin(a) * b); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(4, -18); ctx.lineTo(4, -8); ctx.lineTo(-22, -8); ctx.lineTo(-22, 8); ctx.lineTo(4, 8); ctx.lineTo(4, 18); ctx.closePath();
      ctx.fillStyle = "#ffd760"; ctx.strokeStyle = "#3a2405"; ctx.lineWidth = 3; ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.font = "bold 15px Cinzel, serif"; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "#000"; ctx.fillStyle = "#ffe9a8";
      const lx = ex - Math.cos(a) * 46, ly = ey - Math.sin(a) * 34 + 5;
      ctx.strokeText(label, lx, ly); ctx.fillText(label, lx, ly);
      ctx.textAlign = "left";
    },
  };
})();
