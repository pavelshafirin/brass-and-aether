// The tutorial's lessons (loaded after game.js). The player commands the Brass Concord against a small, scripted
// Verdant Court outpost (sim/tutorial.js). The lessons run here, on the page, because they watch things only the page
// knows (the selection, control groups, the camera); they ask the simulation for the enemy's moves with
// cmd({c: "tut", ev}) and hear back through {t: "tut"} messages.
//   TUT.start() when a tutorial game starts · TUT.update() on the UI timer · TUT.event(m) · TUT.over(won) · TUT.stop()
//   TUT.hi(button): true for the command card button the current lesson points at (drawn highlighted)
"use strict";

const TUT = (() => {
  let step = -1, panel = null, sig = "", target = null, raidFrom = null, camStart = null, pingT = 0;
  const flags = {};
  const mine = (kind, built) => [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === kind && (!built || !(e.extra && e.extra.p != null)));
  const building = (kind) => mine(kind).find((e) => e.extra && e.extra.p != null);
  const selected = () => [...G.sel].map((id) => G.ents.get(id)).filter(Boolean);
  const P = () => (G.pl && G.pl[G.me]) || { coal: 0, aether: 0, used: 0, cap: 0 };
  const key = (k) => `<kbd>${k}</kbd>`;
  // under construction: "Barracks: 40%"; not started yet: a reminder of the keys
  const progress = (kind, keys) => {
    const b = building(kind);
    return b ? `${D.buildings[kind].name} going up: ${b.extra.p}%` : `Select an Engineer, then ${keys}`;
  };
  // supply or money is what usually holds a new player up: say so while it does
  const stuck = (unit) => {
    const p = P(), u = D.units[unit];
    if (p.used + u.supply > p.cap && p.cap < 200) return building("tenement") ? "Supply is full: a Tenement is on its way." : `<b class="warn">Supply is full!</b> Build another Tenement (${key("B")} ${key("T")}).`;
    if (p.coal < u.cost[0]) return "Waiting for coal… more Engineers mine faster.";
    if (p.aether < u.cost[1]) return "Waiting for aether… put three Engineers on each Aether Pump, or build a second pump on another vent.";
    return "";
  };

  // money piling up while one building trains: suggest a second one
  const spare = (kind) => (P().coal >= 300 && P().aether >= D.buildings[kind].cost[1] + 50 && mine(kind).length < 2
    ? `You have resources to spare: a second ${D.buildings[kind].name} would train twice as fast (${key("B")} ${key(D.buildings[kind].hotkey)}).` : "");

  // each lesson: text (HTML), done() (or a Continue button with cont), optional goal() => [have, want], hint(), hi
  // (a command card button to point at), enter() when it starts, skip: false where skipping would break the story
  const STEPS = [
    { title: "Welcome, Commander", cont: true, skip: false,
      text: () => `You lead the <b>Brass Concord</b>: coal, steam and brass. Across the fen lies an outpost of the <b>Verdant Court</b>, the fey and their beasts.
        This tutorial teaches you to run a base, raise an army, and burn that outpost to the ground.<br><span class="muted">The game holds still while the menu (${key("F10")}) is open.</span>` },
    { title: "Look around",
      text: () => `Move the camera with the ${key("arrow keys")}, by pushing the mouse against the edge of the screen, or by dragging with the middle mouse button.
        Click the minimap (bottom left) to jump anywhere, and roll the mouse wheel to zoom. ${key("Space")} brings you back to your Town Hall.`,
      enter: () => { camStart = { x: G.cam.x, y: G.cam.y }; },
      done: () => camStart && Math.hypot(G.cam.x - camStart.x, G.cam.y - camStart.y) > 8 * T },
    { title: "Select a unit",
      text: () => `Find your <b>Engineers</b>, the workers beside your Town Hall (${key("Space")} takes you there). <b>Left-click</b> one to select it.
        Its details appear at the bottom, and its orders on the right.`,
      done: () => selected().some((e) => e.kind === "engineer") },
    { title: "Select a group",
      text: () => `Now hold the left mouse button and <b>drag a box</b> around several Engineers to select them all at once.`,
      done: () => selected().filter((e) => e.kind === "engineer").length >= 3 },
    { title: "Coal", cont: true,
      text: () => `Your Engineers are already <b>mining coal</b>: watch the coal counter at the top right climb. Coal pays for nearly everything the Concord builds.
        To put Engineers to work, select them and <b>right-click</b> a coal patch (the dark lumps beside your Town Hall).` },
    { title: "More workers",
      text: () => `More Engineers dig more coal. <b>Click your Town Hall</b> and press ${key("E")} (or click the Engineer button on the right) to train one.
        You can queue several. Train <b>3 more Engineers</b>.`,
      enter: () => { flags.eng0 = mine("engineer").length; },
      goal: () => [mine("engineer").length - flags.eng0, 3], hi: { train: "engineer" } },
    { title: "Aether",
      text: () => `The Concord's second resource is <b>aether</b>, pumped from the glowing vents near your base. Select an Engineer, press ${key("B")} to open the build menu,
        then ${key("P")} for an <b>Aether Pump</b>, and click on a vent.`,
      done: () => mine("pump").length > 0, hint: () => "", hi: { place: "pump" } },
    { title: "Pump it",
      text: () => `When the pump is finished, the Engineer who built it starts pumping. Put <b>two more Engineers</b> on it: select them and right-click the pump
        (three per pump is ideal). Collect <b>25 aether</b>.`,
      goal: () => [Math.min(25, P().aether), 25], hint: () => (mine("pump", true).length ? "" : progress("pump", `${key("B")} ${key("P")}`)) },
    { title: "Supply",
      text: () => `See the third counter at the top: <b>supply</b>, used / available. Every unit takes supply, and your Town Hall provides 12.
        Build a <b>Tenement</b> (${key("B")} then ${key("T")}) for 8 more. Tenements also make buildings around them tougher and quicker.`,
      done: () => mine("tenement", true).length > 0, hint: () => progress("tenement", `${key("B")} ${key("T")}`), hi: { place: "tenement" } },
    { title: "Barracks",
      text: () => `Infantry trains at a <b>Barracks</b>. Build one near your Town Hall: select an Engineer, ${key("B")} then ${key("B")}.
        Tip: more Engineers on one building finish it faster, at a price (right-click the building site with them).`,
      done: () => mine("barracks", true).length > 0, hint: () => progress("barracks", `${key("B")} ${key("B")}`), hi: { place: "barracks" } },
    { title: "Raise an army",
      text: () => `Select the Barracks and train <b>Riflemen</b> with ${key("R")}. Train <b>8 Riflemen</b>.
        With the Barracks selected, <b>right-click the ground</b> to set a rally point where new soldiers gather.`,
      goal: () => [mine("rifleman").length, 8], hint: () => stuck("rifleman") || spare("barracks"), hi: { train: "rifleman" } },
    { title: "Control groups", cont: true,
      text: () => `Select all your Riflemen (drag a box, or <b>double-click</b> one to take every Rifleman on screen) and press ${key("Ctrl")}+${key("1")}
        to make them <b>group 1</b>. From now on, ${key("1")} selects them, and pressing it twice moves the camera to them.
        <span class="muted">If your browser grabs Ctrl+1, use Menu → Fullscreen first.</span>`,
      done: () => (G.groups[1] || []).filter((id) => { const e = G.ents.get(id); return e && e.kind === "rifleman"; }).length >= 4 },
    { title: "Raiders!", skip: false,
      text: () => `Court raiders are coming${raidFrom ? " (marked on the minimap)" : ""}! Keep your Riflemen <b>together</b> near your base.
        To fight: select them, press ${key("A")}, then click the ground. They <b>attack-move</b>, fighting everything on the way. Right-clicking an enemy attacks it.`,
      enter: () => { if (!flags.raid) { flags.raid = true; cmd({ c: "tut", ev: "raid" }); } },
      done: () => flags.raidOver, show: () => raidFrom },
    { title: "Raid repelled!", cont: true,
      text: () => `Well fought! Riflemen are cheap and quick to train, but the outpost is guarded by a <b>Thornspitter</b> that outranges them.
        Time to bring in the machines.` },
    { title: "Steam Foundry",
      text: () => `Build a <b>Steam Foundry</b> (${key("B")} then ${key("F")}). It costs 150 coal and 100 aether, so keep your Engineers pumping.`,
      done: () => mine("foundry", true).length + mine("heavyfoundry", true).length > 0,
      hint: () => (P().aether < 100 && !building("foundry") ? "Waiting for aether… three Engineers per pump." : progress("foundry", `${key("B")} ${key("F")}`)), hi: { place: "foundry" } },
    { title: "War machines",
      text: () => `Select the Foundry and build <b>3 Steam Walkers</b> (${key("W")}): armoured walking guns that shrug off arrows and thorns,
        and keep firing while they walk. Each takes 3 supply.`,
      goal: () => [mine("walker").length, 3], hint: () => stuck("walker") || spare("foundry"), hi: { train: "walker" } },
    { title: "Destroy the outpost", skip: false,
      text: () => `The Court outpost is marked on your minimap. Press ${key("Z")} to select your <b>whole army</b>, press ${key("A")}, and click the marked spot
        on the minimap. Let the Steam Walkers lead: they can take the Thornspitter's thorns. Destroy <b>every Court building</b> to win.`,
      enter: () => { if (!flags.target) { flags.target = true; cmd({ c: "tut", ev: "target" }); } },
      done: () => false, show: () => target },
  ];

  function go(i) {
    step = i;
    sig = "";
    const s = STEPS[step];
    if (s && s.enter) s.enter();
    if (s) SFX.play("research", 0.5);
    G.cardSig = "";
  }

  function render() {
    const s = STEPS[step];
    if (!panel || !s) return;
    const g = s.goal ? s.goal() : null, h = s.hint ? s.hint() : "", sh = s.show ? s.show() : null;
    const html = `<div class="tutStep">Lesson ${step + 1} of ${STEPS.length}</div><h3>${s.title}</h3><p>${s.text()}</p>` +
      (g ? `<div class="tutBar"><i style="width:${Math.min(100, (100 * g[0]) / g[1])}%"></i><span>${Math.min(g[0], g[1])} / ${g[1]}</span></div>` : "") +
      (h ? `<p class="tutHint">${h}</p>` : "") +
      `<div class="tutBtns">` + (s.cont ? `<button class="brass small" data-a="next">Continue</button>` : "") +
      (sh ? `<button class="dark small" data-a="show">Show me</button>` : "") +
      (!s.cont && s.skip !== false ? `<button class="dark small" data-a="skip">Skip</button>` : "") +
      `<button class="dark small" data-a="leave">${flags.leaveArm ? "Click again to leave" : "Leave tutorial"}</button></div>`;
    if (html === sig) return;
    sig = html;
    panel.innerHTML = html;
    for (const b of panel.querySelectorAll("button")) b.onclick = () => act(b.dataset.a);
  }

  function act(a) {
    const s = STEPS[step];
    if (a === "next" || a === "skip") go(step + 1);
    else if (a === "show" && s && s.show && s.show()) { const p = s.show(); centerOn(p.x, p.y); }
    else if (a === "leave") {
      // two clicks, so a stray one doesn't throw the lesson away
      if (!flags.leaveArm) { flags.leaveArm = true; setTimeout(() => { flags.leaveArm = false; sig = ""; }, 4000); }
      else { leaveRoom(); endGame(); return; }
    }
    render();
  }

  return {
    start() {
      step = -1; target = raidFrom = camStart = null;
      for (const k in flags) delete flags[k];
      panel = document.createElement("div");
      panel.id = "tutPanel";
      $("ui").appendChild(panel);
      G.tutorial = true;
      go(0);
      render();
    },
    stop() {
      if (panel) panel.remove();
      const el = $("tutOver");
      if (el) el.remove();
      panel = null; step = -1;
    },
    active() { return !!panel && step >= 0; },
    update() {
      if (!panel || !G || G.countdown) return;
      const s = STEPS[step];
      // (a lesson with a Continue button may still finish by itself, like making the control group)
      if (s && ((s.done && s.done()) || (s.goal && (() => { const g = s.goal(); return g[0] >= g[1]; })()))) go(step + 1);
      // keep the lesson's marker flashing on the minimap
      const now = performance.now(), mk = STEPS[step] && STEPS[step].show && STEPS[step].show();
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
      el.innerHTML = panel.innerHTML = won
        ? `<h3>Tutorial complete!</h3><p>The outpost is ash, and you know the basics of command. Next, host a game and add an Automaton (start on Easy),
           or try the Verdant Court, which grows its buildings from its workers on living Bloom. The Field Manual on the first screen lists every hotkey.</p>`
        : `<h3>The base has fallen</h3><p>Don't worry: return to the Club and start the tutorial again. Keep your Riflemen together and train all 8 before the raid.</p>`;
    },
    // the command card button the current lesson points at: the building to place (or the Build button that opens the
    // build menu), or the unit to train
    hi(b) {
      const s = STEPS[step];
      if (!panel || !s || !s.hi || !b) return false;
      if (s.hi.place) return (b.act === "place" && b.kind === s.hi.place) || (b.act === "menu" && G.menu !== "build");
      if (s.hi.train) return b.act === "train" && b.kind === s.hi.train;
      return false;
    },
  };
})();
