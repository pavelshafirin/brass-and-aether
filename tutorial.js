// The tutorial's lessons (loaded after game.js). The player commands the Brass Concord against a small, scripted
// Verdant Court outpost (sim/tutorial.js) on the Training Grounds. The lessons run here, on the page, because they
// watch things only the page knows (the selection, control groups, the camera); they ask the simulation for the
// enemy's moves with cmd({c: "tut", ev}) and hear back through {t: "tut"} messages.
//   TUT.start() when a tutorial game starts · TUT.update() on the UI timer · TUT.event(m) · TUT.over(won) · TUT.stop()
//   TUT.hi(button): true for the command card button the current lesson points at (drawn highlighted)
//   TUT.drawWorld(ctx, now) / TUT.drawScreen(ctx, now): rings and arrows over what the lesson is about, and an arrow
//   at the screen's edge towards a place off screen
// The student's Engineers start idle: the first lessons select them and send them mining. Every lesson moves on by
// itself as soon as its order is given (a building placed, a unit queued), not when the work is finished; a reminder
// about supply cuts in whenever it is about to run out. Where a lesson needs a worker, one free Engineer is ringed
// (any will do). Short introductions (coal, supply, aether) ring the thing and light its counter, then move on.
"use strict";

const TUT = (() => {
  let step = -1, panel = null, sig = "", target = null, raidFrom = null, camStart = null, pingT = 0;
  const flags = {};
  const mine = (kind, built) => [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === kind && (!built || !(e.extra && e.extra.p != null)));
  const building = (kind) => mine(kind).find((e) => e.extra && e.extra.p != null);
  // ordered: standing, going up, or ordered and an Engineer still on the way (counted from the build orders sent)
  const orders = {};
  const placed = (kind) => Math.max(mine(kind).length, orders[kind] || 0);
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
  // a short introduction: points something out and moves on by itself after `secs` seconds
  const intro = (secs) => ({ enter: () => { flags.t0 = performance.now(); }, done: () => performance.now() - flags.t0 > secs * 1000 });

  // each lesson: title, text (short HTML), done() or goal() => [have, want], hint(), hi (the command card button to
  // light up), marks() (things in the world to ring), enter() when it starts, show() (a place to point at),
  // skip: false where skipping would break the story
  const STEPS = [
    { title: "Select an Engineer",
      text: () => `<b>Left-click</b> one of your Engineers.`,
      marks: () => mine("engineer").slice(0, 1),
      done: () => selected().some((e) => e.kind === "engineer") },
    { title: "Select them all",
      text: () => `Hold the left button and <b>drag a box</b> around all your Engineers.`,
      marks: () => mine("engineer"),
      done: () => selected().filter((e) => e.kind === "engineer").length >= 4 },
    { title: "Coal", ...intro(6), top: "rCoal",
      text: () => `These dark lumps are <b>coal</b>, your main resource. How much you have shows at the top right.`,
      marks: () => near("coal", 6) },
    { title: "Mine coal",
      text: () => `<b>Right-click</b> a coal patch. They mine it and carry the coal to the Town Hall.`,
      marks: () => near("coal", 3),
      done: () => (orders.mine && orders.mine.size >= 3) || mine("engineer").filter((e) => e.fl & 4).length >= 3 },
    { title: "The camera",
      text: () => `Move the camera with the ${key("arrow keys")}, the screen edge, or by dragging with the middle mouse button. ${key("Space")} jumps back home.`,
      enter: () => { camStart = { x: G.cam.x, y: G.cam.y }; },
      done: () => Math.hypot(G.cam.x - camStart.x, G.cam.y - camStart.y) > 6 * T },
    { title: "More Engineers",
      text: () => `Select the <b>Town Hall</b> and press ${key("E")}. Queue two.`,
      enter: () => { flags.eng0 = mine("engineer").length; },
      marks: () => unlessSelected("hall"),
      done: () => queued(hall(), "engineer") || mine("engineer").length > flags.eng0, hi: { train: "engineer" } },
    { title: "Supply", ...intro(6), top: "rSupply",
      text: () => `Every unit takes <b>supply</b>. Top right: supply used / supply you have. Tenements give more.` },
    { title: "Tenement",
      text: () => `Select an Engineer, press ${key("B")}, then ${key("T")}, and place a <b>Tenement</b>.`,
      marks: oneFree,
      done: () => placed("tenement") > 0, hi: { place: "tenement" } },
    { title: "Another Engineer",
      text: () => `That one is busy building. <b>Select a different Engineer.</b>`,
      marks: oneFree,
      done: () => freeSelected() },
    { title: "Barracks",
      text: () => `Press ${key("B")}, then ${key("B")}, and place a <b>Barracks</b>.`,
      marks: oneFree,
      done: () => placed("barracks") > 0, hi: { place: "barracks" } },
    { title: "Aether", ...intro(6), top: "rAether",
      text: () => `These glowing vents give <b>aether</b>, your second resource, for advanced units and buildings. Its count is next to coal.`,
      marks: () => near("vent", 3) },
    { title: "Aether Pump",
      text: () => `Select a free Engineer, press ${key("B")}, then ${key(hk("pump"))}, and click a vent.`,
      marks: () => oneFree().concat(near("vent", 1)),
      done: () => placed("pump") > 0, hi: { place: "pump" } },
    { title: "Pump crew",
      text: () => `<b>Right-click the pump</b> with one more Engineer.`,
      marks: () => mine("pump"),
      hint: () => progress("pump"),
      done: () => P().aether >= 25 || (orders.crew && orders.crew.size >= 1) || mine("pump").some((p) => mine("engineer").filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 3.5 * T).length >= 2) },
    { title: "Riflemen",
      text: () => `Select the <b>Barracks</b> and press ${key("R")}. Queue a few.`,
      marks: () => unlessSelected("barracks"),
      hint: () => progress("barracks") || stuck("rifleman"),
      done: () => mine("rifleman").length > 0 || mine("barracks").some((b) => queued(b, "rifleman")), hi: { train: "rifleman" } },
    { title: "Second Barracks",
      text: () => `Select <b>three or four Engineers</b>, press ${key("B")}, then ${key("B")}. They build it together, faster.`,
      marks: () => (selected().filter((e) => e.kind === "engineer").length >= 3 ? [] : mine("engineer").filter(free).slice(0, 4)),
      done: () => placed("barracks") >= 2, hi: { place: "barracks" } },
    { title: "Army",
      text: () => `Train <b>6 Riflemen</b>. To choose where they gather, select a Barracks and right-click the ground.`,
      goal: () => [mine("rifleman").length, 6],
      marks: () => unlessSelected("barracks"),
      hint: () => stuck("rifleman"), hi: { train: "rifleman" } },
    { title: "Control group",
      text: () => `Select your Riflemen and press ${key("Ctrl")}+${key("1")}. Then ${key("1")} selects them.`,
      marks: () => mine("rifleman"),
      done: () => (G.groups[1] || []).filter((id) => { const e = G.ents.get(id); return e && e.kind === "rifleman"; }).length >= 3 },
    { title: "Wolves!", skip: false,
      text: () => `Wolves are coming. Riflemen shoot whatever comes close. To go after them, press ${key("A")} and click.`,
      enter: () => { if (!flags.raid) { flags.raid = true; cmd({ c: "tut", ev: "raid" }); } },
      hint: () => (mine("rifleman").length === 0 ? "Your Riflemen are down. Train more." : ""),
      done: () => flags.raidOver, show: () => raidFrom },
    { title: "Royal Academy",
      text: () => `<b>Rocketeers</b> wreck buildings. They need a <b>Royal Academy</b>: a free Engineer, ${key("B")}, then ${key("A")}.`,
      marks: oneFree,
      hint: () => (P().aether < D.buildings.academy.cost[1] ? "Waiting for aether. Put another Engineer on the pump." : P().coal < D.buildings.academy.cost[0] ? "Waiting for coal. More Engineers mine faster." : ""),
      done: () => placed("academy") > 0, hi: { place: "academy" } },
    { title: "Rocketeers",
      text: () => `Select a <b>Barracks</b> and press ${key("K")}. Train <b>4 Rocketeers</b>.`,
      goal: () => [mine("rocketeer").length, 4],
      marks: () => unlessSelected("barracks"),
      hint: () => progress("academy") || stuck("rocketeer"), hi: { train: "rocketeer" } },
    { title: "Attack", skip: false,
      text: () => `Press ${key("Z")} to select your army, then ${key("A")}, and click the outpost. Destroy every building.`,
      enter: () => { if (!flags.target) { flags.target = true; cmd({ c: "tut", ev: "target" }); } },
      hint: () => (mine("rocketeer").length + mine("rifleman").length === 0 ? "Your army is gone. Train more and try again." : ""),
      done: () => false, show: () => target },
  ];

  // cuts in over any lesson after the first Tenement: supply about to run out with no Tenement going up
  const SUPPLY = { title: "Supply almost full", supply: true,
    text: () => `Build another <b>Tenement</b>: a free Engineer, ${key("B")}, then ${key("T")}.`,
    marks: oneFree, hi: { place: "tenement" } };
  const supplyLow = () => {
    const p = P();
    return step > 7 && step < STEPS.length && p.cap > 0 && p.cap < 200 && p.used + 3 >= p.cap && !building("tenement")
      && !(orders.tenement > mine("tenement").length && performance.now() - (orders.tenement_t || 0) < 20000);
  };
  const cur = () => (step >= 0 && step < STEPS.length ? (supplyLow() ? SUPPLY : STEPS[step]) : null);

  function go(i) {
    step = i;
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
      `<div class="tutBtns"><span class="tutStep">${s.supply ? "Supply" : `Lesson ${step + 1} of ${STEPS.length}`}</span>` +
      (sh ? `<button class="dark small" data-a="show">Show me</button>` : "") +
      (!s.supply && s.skip !== false ? `<button class="dark small" data-a="skip">Skip</button>` : "") +
      `<button class="dark small" data-a="leave">${flags.leaveArm ? "Click again to leave" : "Leave"}</button></div>`;
    if (html === sig) return;
    sig = html;
    panel.innerHTML = html;
    panel.classList.toggle("urgent", !!s.supply);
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
    start() {
      step = -1; target = raidFrom = camStart = null;
      for (const k in flags) delete flags[k];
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
      go(0);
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
      if (!panel || !G || G.countdown) return;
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
      if (m.ev === "raid") { raidFrom = { x: m.x, y: m.y }; SFX.play("alert", 0.8); showMsg("Court raiders sighted!", "bad"); }
      else if (m.ev === "raid_over") { flags.raidOver = true; raidFrom = null; }
      else if (m.ev === "target") target = { x: m.x, y: m.y };
      sig = "";
    },
    over(won) {
      if (!panel) return;
      step = STEPS.length;
      // the closing words go on the Victory / Defeat banner, and stay in the panel when the banner is closed
      let el = $("tutOver");
      if (!el) { el = document.createElement("div"); el.id = "tutOver"; $("overText").after(el); }
      panel.classList.remove("urgent");
      el.innerHTML = panel.innerHTML = won
        ? `<h3>Tutorial complete!</h3><p>The outpost is ash. Next, host a game and add an Automaton (start on Easy), or try the Verdant Court,
           which grows its buildings from its workers on living Bloom. The Field Manual on the first screen lists every hotkey.</p>`
        : `<h3>The base has fallen</h3><p>Don't worry: return to the Club and start the tutorial again. Keep your Riflemen together at home when the raiders come.</p>`;
    },
    // the command card button the current lesson points at: the building to place (or the Build button that opens the
    // build menu), or the unit to train
    hi(b) {
      const s = cur();
      if (!panel || !s || !s.hi || !b) return false;
      if (s.hi.place) return (b.act === "place" && b.kind === s.hi.place) || (b.act === "menu" && G.menu !== "build");
      if (s.hi.train) return b.act === "train" && b.kind === s.hi.train;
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
      const z = G.cam.z, sx = (x) => (x - G.cam.x) * z, sy = (y) => (y - G.cam.y) * z;
      for (const e of (flags.marked || []).slice(0, 6)) arrowDown(ctx, sx(e.x), sy(e.y) - (e.isBld || e.isRes ? e.h * T * 0.55 : 14) * z, now);
      const p = s.show && s.show();
      if (!p) return;
      const w = viewW() * z, h = (innerHeight - hudPx()) , x = sx(p.x), y = sy(p.y);
      const label = s === STEPS[STEPS.length - 1] ? "Court outpost" : "Wolves";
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
