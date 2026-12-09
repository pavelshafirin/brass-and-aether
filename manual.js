// The Field Manual: controls, how each faction plays, both tech trees, every research and a page for every unit (its
// numbers, where it comes from, what it beats and what beats it). Built from GAME_DATA the first time it opens, so
// costs and stats always match the game. It is one overlay on top of the page: the title menu opens it with its
// Field Manual button (menu.js), and a battle with ? or the Field Office's Field Manual button (game.js).
"use strict";
const MANUAL = (() => {
  const sheet = document.getElementById("howto");
  if (!sheet) return { open() {}, close() {}, isOpen: () => false };
  document.body.appendChild(sheet);                  // out of the lobby, so it shows over a battle as well
  const D = () => window.GAME_DATA;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const COL = { concord: "#c0392b", court: "#3f9d4b" };
  const FNAME = { concord: "Brass Concord", court: "Verdant Court" };

  // ---- what each unit is for, and its matchups at equal cost (checked by dev/duel.js roles; the same table as in
  // AGENTS.md). Each side of a matchup is also read the other way round: "A beats B" puts A under B's "beaten by".
  const ALL_AIR = ["gyro", "dropship", "balloon", "roc", "glimmerwing", "swarm", "duskowl"];
  const GROUND_ONLY = ["flamer", "spider", "ironclad", "mortar", "sentinel", "wolf", "boar", "behemoth", "veilblade"];
  const TOWERS = ["tower", "cannontower", "thornspitter", "watcher"];
  const ROLES = {
    engineer: { role: "Worker: mines coal and aether, builds and repairs machines", loses: ["spider", "gyro", "veilblade"] },
    rifleman: { role: "Core ranged infantry, anti-air", beats: ["rocketeer", "sniper", ...ALL_AIR, "wolf", "oracle", "stormcaller", "thornweaver"], loses: ["flamer", "ironclad", "walker", "behemoth", "mortar"] },
    flamer: { role: "Anti-infantry splash", beats: ["rifleman", "archer", "sentinel", "wolf"], loses: ["spider", "walker", "ironclad", "boar", "spitter", "stormcaller", "gyro", "roc", "glimmerwing", "swarm", "dreadnought"] },
    rocketeer: { role: "Anti-armour, anti-building", beats: ["walker", "ironclad", "behemoth", "landship", ...TOWERS], loses: ["rifleman", "archer", "sentinel", "wolf", "spider", "boar"] },
    surgeon: { role: "Support: heals infantry nearby, 8 health a second", note: "Cannot attack: keep it behind the line, away from raiders." },
    sniper: { role: "Range-11 caster killer (Snipe)", beats: ["stormcaller", "oracle", "thornweaver", "veilblade", "glimmerwing"], loses: ["spider", "wolf"], note: "Useless in a brawl: anything that reaches it wins." },
    spider: { role: "Fast raider, anti-infantry melee", beats: ["flamer", "rocketeer", "sniper", "mortar", "oracle", "stormcaller", "thornweaver", "engineer", "sprig"], loses: ["walker", "sentinel", "boar", "ironclad"] },
    walker: { role: "Armoured skirmisher, mobile anti-air", beats: ["rifleman", "archer", "flamer", "spider", "wolf", ...ALL_AIR, "dreadnought"], loses: ["rocketeer", "ironclad", "sentinel", "stormcaller", "spitter"] },
    ironclad: { role: "Main battle tank, splash", beats: ["rifleman", "flamer", "spider", "archer", "sentinel", "wolf", "boar", "walker"], loses: ["rocketeer", "behemoth", "spitter", "gyro", "dreadnought", "roc", "glimmerwing", "swarm"] },
    mortar: { role: "Siege, range 11", beats: [...TOWERS], loses: ["spider", "wolf", "swarm", "gyro", "roc", "glimmerwing"], note: "Outranges every tower and wrecks standing clumps; helpless against anything that gets close, or air." },
    gyro: { role: "Air raider; Sky Rockets against aircraft", beats: [...GROUND_ONLY, "swarm", "glimmerwing", "engineer", "sprig"], loses: ["rifleman", "walker", "archer", "spitter", "roc", "tower", "watcher"] },
    dropship: { role: "Transport: carries 8 supply of ground units", note: "Unarmed. Afterburner (B) for a dash." },
    dreadnought: { role: "Capital airship (Flak Turret for anti-air)", beats: [...GROUND_ONLY], loses: ["roc", "gyro", "walker", "spitter"] },
    balloon: { role: "Detector; drops Clockwork Mites", note: "Sees cloaked units and mines. Keep it over your army, out of reach of anti-air." },
    landship: { role: "Boss: siege engine and tank", beats: ["ironclad", "walker", "behemoth", "boar", "sentinel", "flamer", "dragon"], loses: ["rocketeer", "swarm"], note: "Beats every ground army at equal cost; slow enough to walk away from." },
    sprig: { role: "Worker: gathers Aetherium and coal, becomes the buildings it plants", loses: ["spider", "gyro"] },
    archer: { role: "Core ranged, fast, anti-air", beats: ["rocketeer", ...ALL_AIR, "wolf", "spitter"], loses: ["flamer", "ironclad", "walker", "sentinel", "boar", "behemoth"] },
    sentinel: { role: "Line holder, bonus against machines and beasts", beats: ["spider", "walker", "wolf", "boar", "spitter", "rocketeer"], loses: ["flamer", "ironclad", "stormcaller", "behemoth", "gyro", "dreadnought"] },
    oracle: { role: "Support: Thornwall, Healing Bloom, Wisp Mark", loses: ["sniper", "spider"], note: "No attack of its own." },
    stormcaller: { role: "Area burst (lightning, partly armour-piercing)", beats: ["sentinel", "flamer", "walker"], loses: ["wolf", "spider", "sniper", "gyro"], note: "Best against clumps behind a front line." },
    thornweaver: { role: "Crowd control: Grasping Roots and Blight", loses: ["spider", "sniper"], note: "Makes a fight, but loses everything alone." },
    veilblade: { role: "Cloaked assassin", beats: ["engineer", "surgeon", "sniper"], loses: ["balloon", "watchtower", "watcher"], note: "Loses everything once a detector sees it." },
    wolf: { role: "Fast swarm raider", beats: ["rocketeer", "sniper", "mortar", "stormcaller", "spider"], loses: ["flamer", "rifleman", "archer", "sentinel", "walker", "boar"] },
    boar: { role: "Armoured charger", beats: ["flamer", "spider", "rocketeer", "wolf"], loses: ["sentinel", "archer", "ironclad", "spitter", "behemoth", "gyro", "roc"] },
    spitter: { role: "Ranged anti-air and anti-armour", beats: ["gyro", "dropship", "balloon", "roc", "glimmerwing", "swarm", "duskowl", "dreadnought", "flamer", "boar", "walker", "ironclad", "behemoth"], loses: ["rifleman", "archer", "sentinel", "stormcaller"], note: "Against Walkers, Ironclads and Behemoths it needs Venom Glands." },
    swarm: { role: "Air melee, pierces all armour, ground only", beats: ["ironclad", "mortar", "behemoth", "landship"], loses: ["rifleman", "archer", "walker", "spitter", "gyro", "roc", "tower", "watcher"] },
    roc: { role: "Air superiority, diving raider", beats: ["gyro", "dreadnought", "glimmerwing", "swarm"], loses: ["rifleman", "archer", "walker", "spitter"] },
    glimmerwing: { role: "Air siege, range 9", beats: [...TOWERS, "flamer", "spider", "ironclad", "mortar", "sentinel", "wolf", "boar", "behemoth"], loses: ["rifleman", "archer", "walker", "spitter", "roc", "gyro", "sniper"] },
    behemoth: { role: "Capital beast: splash, siege, tank", beats: ["rifleman", "flamer", "archer", "sentinel", "wolf", "walker", "ironclad", "boar", ...TOWERS], loses: ["rocketeer", "swarm", "gyro", "dreadnought", "roc", "glimmerwing", "landship"] },
    duskowl: { role: "Detector and transport (8 supply)", note: "Veil (V) hides it for 3 seconds." },
    dragon: { role: "Boss: flying splash", beats: ["rifleman", "archer", "ironclad", "behemoth", "gyro", "roc"], loses: ["landship", "walker", "spitter", "rocketeer"], note: "Beats everything at equal cost but the Landship; masses of Walkers, Spitters or fully upgraded Riflemen or Rocketeers only narrowly lose." },
  };
  // the reverse reading: A in B.beats means B in A.loses (unless that pair is already the other way round)
  let MATCH = null;
  function matchups() {
    if (MATCH) return MATCH;
    MATCH = {};
    const get = (k) => (MATCH[k] = MATCH[k] || { beats: new Set(), loses: new Set() });
    for (const [k, r] of Object.entries(ROLES)) { for (const b of r.beats || []) get(k).beats.add(b); for (const l of r.loses || []) get(k).loses.add(l); }
    for (const [k, r] of Object.entries(ROLES)) {
      for (const b of r.beats || []) if (ROLES[b] && !get(b).beats.has(k)) get(b).loses.add(k);
      for (const l of r.loses || []) if (ROLES[l] && !get(l).loses.has(k)) get(l).beats.add(k);
    }
    return MATCH;
  }

  // ---- small builders ----
  const icon = (kind, faction, size = 40) => {
    try { const c = R.icon(kind, COL[faction] || "#888", size * 2); const i = new Image(); i.src = c.toDataURL(); i.width = i.height = size; i.alt = ""; return i.outerHTML; }
    catch (e) { return `<span class="mIcoX" style="width:${size}px;height:${size}px"></span>`; }
  };
  const icoCache = {};
  const ico = (kind, faction, size) => icoCache[kind + size] || (icoCache[kind + size] = icon(kind, faction, size));
  const nameOf = (k) => { const d = D(); return (d.units[k] || d.buildings[k] || d.upgrades[k] || {}).name || k; };
  const facOf = (k) => { const d = D(); const x = d.units[k] || d.buildings[k]; return x ? x.faction : upFaction()[k]; };
  let UPF = null;
  const upFaction = () => { if (!UPF) { UPF = {}; for (const [bk, b] of Object.entries(D().buildings)) for (const r of b.research || []) UPF[r] = b.faction; } return UPF; };
  const resName = (f) => (f === "court" ? "Aetherium" : "Aether");
  const cost = (c, f) => {
    if (!c) return "";
    const out = [];
    if (c[0]) out.push(`<span class="mCoal">${c[0]}</span> coal`);
    if (c[1]) out.push(`<span class="mAeth">${c[1]}</span> ${resName(f)}`);
    return out.join(" · ") || "free";
  };
  const chip = (k, extra = "") => {
    const d = D(), isUnit = !!(d.units[k] && ROLES[k]), f = facOf(k);
    return `<${isUnit ? "button type=\"button\"" : "span"} class="mChip ${f || ""}" ${isUnit ? `data-unit="${k}"` : ""}>${ico(k, f, 26)}<span>${esc(nameOf(k))}${extra}</span></${isUnit ? "button" : "span"}>`;
  };
  const UNITS = (f) => Object.keys(D().units).filter((k) => D().units[k].faction === f && ROLES[k]);

  // where a unit comes from
  function origin(k) {
    const d = D(), u = d.units[k];
    if (k === "landship") return `Rolled out of a ${chip("slipway")} (one at a time)`;
    if (k === "dragon") return `Hatched from a ${chip("roost")} fed with Sprigs (one at a time)`;
    if (k === "mite") return `Dropped by a ${chip("balloon")}`;
    const at = Object.keys(d.buildings).filter((b) => (d.buildings[b].trains || []).includes(k) && d.buildings[b].faction === u.faction);
    if (at.length) return "Trained at " + at.map((b) => chip(b)).join(" ");
    if (u.charges) return `Hatched at a ${chip("hollow")} for ${u.charges} Brood charge${u.charges > 1 ? "s" : ""}${u.pack ? ` (one hatching gives ${u.pack})` : ""}`;
    return "";
  }
  // the research that changes a unit
  function researchFor(k) {
    const d = D(), u = d.units[k], out = [];
    for (const [rk, r] of Object.entries(d.upgrades)) {
      if (upFaction()[rk] !== u.faction) continue;
      const e = r.effect || {};
      const byTag = e.tag && (u.tags || []).includes(e.tag) && !(e.exclude && (u.tags || []).includes(e.exclude));
      const byList = (e.units || []).includes(k);
      const byText = !e.tag && !e.units && new RegExp(`\\b${u.name.replace(/s$/, "")}`, "i").test(r.desc || "");
      if (byTag || byList || byText || (rk === "proxFuses" && k === "rocketeer") || (rk === "skyRockets" && k === "gyro") || (rk === "flakTurret" && k === "dreadnought")) out.push(rk);
    }
    return out;
  }

  // ---- the pages ----
  const KEYS = `
    <h3>Commanding your army</h3>
    <ul class="mKeys">
      <li><b>Left-click / drag</b> select · <b>Right-click</b> move, attack, mine, repair · <b>Right-click a friend</b> follow it</li>
      <li><b>A</b> attack-move · <b>S</b> stop · <b>H</b> hold position · <b>B</b> build (with workers) · <b>Shift</b> queue orders</li>
      <li><b>Ctrl+1–9</b> set group · <b>1–9</b> recall · <b>Shift+1–9</b> add · <b>Double-click</b> select all of a type on screen</li>
      <li><b>Tab</b> cycle which unit type's abilities are shown · <b>Q</b> select all of the selected types · <b>Z</b> whole army · <b>\`</b> idle worker (Ctrl+\` all)</li>
      <li><b>Arrows / screen edge / middle-drag</b> scroll · <b>Wheel</b> zoom · <b>Space</b> last attack alert · <b>Backspace</b> home</li>
      <li><b>Ctrl+F1–F8</b> save camera · <b>F1–F8</b> jump · <b>?</b> this Field Manual · <b>F10</b> Field Office (menu, pause) · <b>Enter</b> chat · hold <b>Alt</b> for every health bar</li>
    </ul>`;
  function basics() {
    return `${KEYS}
    <h3>How a battle works</h3>
    <div class="mCols">
      <div><h4>Economy</h4><p>Both sides live on two resources: <b>coal</b> from seams and <b>aether</b> (the Court calls it Aetherium) from vents.
        Workers gather them and carry them back to a Town Hall or Heart Grove. Each faction leans on a different one: the Concord's
        basics cost coal, the Court's cost Aetherium. You start with 50 of your main resource.</p>
        <h4>Supply</h4><p>Every unit takes supply; Tenements and Lanternshrooms give 8 each (halls a little more), up to <b>200</b>. When
        you run out, production pauses until you build more.</p></div>
      <div><h4>Damage and armour</h4><p>A unit hits for its <b>damage</b> every <b>cooldown</b> seconds, plus a <b>bonus</b> against some tags
        (infantry, mech, heavy, beast...). <b>Armour</b>: damage taken = 1 / (1 + 0.1 × armour), so every point is +10% effective health
        (5 armour: a third less damage, 10: half). <b>Partly piercing</b> attacks count half the armour; <b>fully piercing</b> ones ignore it;
        some siege weapons ignore the armour of buildings. <b>Splash</b> hurts everything in an area, each victim by its own tags.</p></div>
      <div><h4>Air, detection, abilities</h4><p>Many units hit only the ground: check <b>Targets</b> on a unit's page. Aircraft fly over cliffs
        and water. <b>Cloaked</b> units (Veilblades, Marksmen in camouflage, landmines) can only be hit where a <b>detector</b> sees them:
        Observation Towers, Aerostats, Quillspires, Dusk Owls. Casters spend <b>energy</b>, which refills slowly. Research makes units hit
        harder (5 tiers), wear more armour (3 tiers) and learn abilities.</p>
        <h4>Bosses</h4><p>Each side has one: the Concord's <b>Landship</b> and the Court's <b>Elder Dragon</b>. One at a time, and every player
        is warned while it is being made.</p></div>
    </div>`;
  }
  const FACTION_TEXT = {
    concord: `
      <p class="mLead">Victorian industry: steady production, artillery, machines and airships. Engineers build everything, anywhere.</p>
      <div class="mCols">
        <div><h4>Economy</h4><ul>
          <li><b>Engineers</b> mine coal from seams and work <b>Aether Pumps</b> built on vents. Coal pays for almost everything basic; aether for advanced tech.</li>
          <li><b>Tenements</b> give 8 supply, and buildings near one get +1 armour and work 20% faster.</li>
          <li>A <b>Town Hall</b> must stand 3 tiles clear of coal and vents; it trains Engineers and researches Pressure Mines (Engineers then bury invisible Landmines).</li></ul></div>
        <div><h4>Two doctrines</h4><ul>
          <li><b>Infantry</b>: Barracks → Royal Academy (Flame Troopers, Rocketeers, Surgeons, infantry research) → Marksman Lodge (Marksmen, late upgrades).</li>
          <li><b>Machines</b>: Steam Foundry (Spiders, Walkers) → Engineering Works → refit the Foundry as a <b>Heavy Foundry</b> (Ironclads, Mortars, 20% faster) → Aerodrome (gyros, airships) → Airship Dock (Dreadnoughts).</li>
          <li>Blend both: rifles and rockets in front of walkers and tanks is the classic line.</li></ul></div>
        <div><h4>Defence and the boss</h4><ul>
          <li><b>Gatling Towers</b> hit air and ground; convert one to a <b>Cannon Tower</b> (longest reach, ground only) with an Academy or Works. Observation Towers see far and detect.</li>
          <li>Machines can be <b>repaired</b> by Engineers; infantry is healed by Field Surgeons.</li>
          <li>The <b>Landship Slipway</b> (after the Works) is finished by Completing the Landship: it then rolls out as the boss.</li></ul></div>
      </div>`,
    court: `
      <p class="mLead">Fey and beasts of the wild wood: living Bloom ground, Sprigs that become buildings, an Aetherium economy.</p>
      <div class="mCols">
        <div><h4>Economy and the Bloom</h4><ul>
          <li><b>Sprigs</b> drink Aetherium straight from the vents (3 to a vent is ideal) and dig coal, which the Court spends on tech. A Heart Grove takes coal only once it has grown <b>Coal Roots</b>.</li>
          <li>Court buildings grow only on living <b>Bloom</b>. Heart Groves, Lanternshrooms and <b>Bloom Bulbs</b> spread it; if a Bulb dies, the Bloom it fed withers.</li>
          <li>Court ground units move <b>30% faster</b> on their own Bloom, and Behemoths regenerate on it. A Sprig can also give itself to the Bloom (F) for a patch that lasts 50s.</li></ul></div>
        <div><h4>Sprigs become the buildings</h4><ul>
          <li>A Sprig that plants a building turns into it, so every building costs a worker: grow more Sprigs than you think.</li>
          <li><b>Lanternshrooms</b> give 8 supply, spread Bloom and light the area.</li>
          <li><b>Fey</b> are called one by one: archers and spears at the Glade Court, casters at the Moonwell, Veilblades at the Nightshade Bower.</li></ul></div>
        <div><h4>Beasts and the boss</h4><ul>
          <li><b>Brood Hollows</b> hold up to 6 charges and regain one every 14s; hatching spends them, so beasts come in bursts. Wolves and Boars from the start; a Primal Den and a Skyroot Eyrie unlock the rest.</li>
          <li>Casters (Oracle, Stormcaller, Thornweaver) spend energy on area spells; several are researched first.</li>
          <li>Feed 8 Sprigs into a <b>Dragon Roost</b> to hatch the <b>Elder Dragon</b> (3 minutes; up to 10 more Sprigs hurry it to 1.5).</li></ul></div>
      </div>`,
  };

  // the tech tree, drawn top-down like a family tree: the hall at the top, each building under the one that unlocks
  // it, square arrows down each path. Under every building: the units it unlocks (with where they are made, when that is
  // somewhere else) and its research as small icons. Buildings that only need a hall stand beside it, as in a legend.
  const TREE = {
    concord: { root: "hall", side: ["tenement", "pump", "mine"], parent: { heavyfoundry: "works", cannontower: "tower", mine: "hall" }, refit: { heavyfoundry: "foundry", cannontower: "tower" } },
    court: { root: "heartgrove", side: ["lanternshroom", "bulb"], parent: { mooneyrie: "eyrie", roost: "shrine" }, refit: { mooneyrie: "eyrie" } },
  };
  function tree(f) {
    const d = D(), B = d.buildings, cfg = TREE[f];
    const keys = Object.keys(B).filter((k) => B[k].faction === f && !["thornwall"].includes(k) && (B[k].buildable !== false || cfg.refit[k]));
    const parentOf = (k) => cfg.parent[k] || ((B[k].requires || []).filter((r) => B[r])[0]) || (k === cfg.root || cfg.side.includes(k) ? null : cfg.root);
    const kids = {}; for (const k of keys) { const p = parentOf(k); if (p && k !== cfg.root && !cfg.side.includes(k)) (kids[p] = kids[p] || []).push(k); }
    // depth, for placing each unit under the deepest building it needs
    const depth = {}; const dep = (k) => depth[k] ?? (depth[k] = k === cfg.root || !parentOf(k) ? 0 : dep(parentOf(k)) + 1); keys.forEach(dep);
    const unitsAt = {};
    for (const [uk, u] of Object.entries(d.units)) {
      if (u.faction !== f || !ROLES[uk]) continue;
      const trainer = Object.keys(B).find((b) => (B[b].trains || []).includes(uk) && B[b].faction === f) || (u.charges ? "hollow" : null);
      const boss = Object.keys(B).find((b) => B[b].boss === uk);
      const reqs = (u.requires || []).filter((r) => B[r]);
      let at = boss || (reqs.length ? reqs.reduce((a, r) => (dep(r) > dep(a) ? r : a), reqs[0]) : trainer);
      if (!at) continue;
      if (at === "heavyfoundry" || (trainer === "heavyfoundry" && !reqs.length)) at = "heavyfoundry";
      (unitsAt[at] = unitsAt[at] || []).push([uk, trainer && trainer !== at ? trainer : null, reqs.filter((r) => r !== at)]);
    }
    const node = (k, cls = "") => {
      const b = B[k], parent = parentOf(k);
      const anc = new Set(); for (let q = parent; q; q = parentOf(q)) anc.add(q);            // already on the path above it
      const extra = (b.requires || []).filter((r) => B[r] && !anc.has(r));
      const refit = cfg.refit[k] ? `refit of ${esc(nameOf(cfg.refit[k]))}` : "";
      const conv = Object.values(B).find((x) => x.convert && x.convert.to === k);
      const needs = [...extra.map(nameOf), ...(conv && conv.convert.requiresAny ? [conv.convert.requiresAny.map(nameOf).join(" or ")] : []), ...(k === "mine" ? ["Pressure Mines"] : [])];
      const c = conv ? conv.convert.cost : b.cost;
      const us = unitsAt[k] || [];
      return `<div class="tNode ${f} ${cls}" data-b="${k}">
        <div class="tHead">${ico(k, f, 40)}<div><b>${esc(b.name)}</b><small>${cost(c, f)}</small>${refit ? `<small class="tNote">${refit}</small>` : ""}${needs.length ? `<small class="tNote">+ ${esc(needs.join(", "))}</small>` : ""}</div></div>
        ${us.length ? `<div class="tUnits">${us.map(([u, from]) => `<button type="button" class="tUnit" data-unit="${u}">${ico(u, f, 24)}<span>${esc(d.units[u].name)}${from ? `<em>at ${esc(nameOf(from))}</em>` : ""}</span></button>`).join("")}</div>` : ""}
        ${(b.research || []).length || b.addon ? `<div class="tRes">${(b.research || []).map((r) => `<span title="${esc(nameOf(r))}: ${esc(d.upgrades[r].desc)}">${ico(r, f, 22)}</span>`).join("")}${b.addon ? `<span class="tAddon" title="${esc(b.addon.desc)}">${esc(b.addon.name)}</span>` : ""}</div>` : ""}
      </div>`;
    };
    // nested markup that mirrors the tree; the layout pass below places it
    const sub = (k) => `<div class="tSub" data-k="${k}">${node(k)}${(kids[k] || []).length ? `<div class="tKids">${kids[k].map(sub).join("")}</div>` : ""}</div>`;
    return `<div class="tWrap"><div class="tTree" data-f="${f}"><svg class="tWires"></svg>
      <div class="tTop"><div class="tSide"><div class="tSideHead">Beside the hall</div>${cfg.side.map((k) => node(k, "small")).join("")}</div>${sub(cfg.root)}</div></div></div>`;
  }
  // draw the square arrows: down from a building, along a bar over its children, down into each child
  function wires(root) {
    for (const T of root.querySelectorAll(".tTree")) {
      const wrap = T.parentElement, svg = T.querySelector(".tWires");
      T.style.transform = ""; wrap.style.height = "";
      const tb = T.getBoundingClientRect();
      if (!tb.width) continue;
      svg.setAttribute("width", T.scrollWidth); svg.setAttribute("height", T.scrollHeight);
      const col = T.dataset.f === "court" ? "#7fbf6a" : "#d98a3a";
      let p = "";
      const pt = (r) => ({ cx: (r.left + r.right) / 2 - tb.left, top: r.top - tb.top, bot: r.bottom - tb.top });
      for (const S of T.querySelectorAll(".tSub")) {
        const kidsEl = S.querySelector(":scope > .tKids"); if (!kidsEl) continue;
        const a = pt(S.querySelector(":scope > .tNode").getBoundingClientRect());
        const kids = [...kidsEl.children].map((c) => pt(c.querySelector(":scope > .tNode").getBoundingClientRect()));
        const bar = Math.min(...kids.map((k) => k.top)) - 16;
        p += `M${a.cx},${a.bot} V${bar}`;
        if (kids.length > 1) p += ` M${Math.min(...kids.map((k) => k.cx))},${bar} H${Math.max(...kids.map((k) => k.cx))}`;
        for (const k of kids) p += ` M${k.cx},${bar} V${k.top - 7}`;
        p += " ";
        for (const k of kids) p += `<polygon points="${k.cx - 7},${k.top - 9} ${k.cx + 7},${k.top - 9} ${k.cx},${k.top - 1}" fill="${col}"/>`;
      }
      const lines = p.replace(/<polygon[^>]*\/>/g, ""), heads = (p.match(/<polygon[^>]*\/>/g) || []).join("");
      svg.innerHTML = `<path d="${lines}" stroke="${col}" stroke-width="4" fill="none" stroke-linejoin="round"/>${heads}`;
      // shrink to fit the sheet's width rather than scroll sideways
      const k = Math.min(1, (wrap.clientWidth - 4) / T.scrollWidth);
      if (k < 1) { T.style.transform = `scale(${k})`; wrap.style.height = T.scrollHeight * k + "px"; }
    }
  }
  function factionPage(f) {
    return `<h3>${FNAME[f]}</h3>${FACTION_TEXT[f]}<p><button type="button" class="dark small" data-tree="${f}">See the ${FNAME[f]} tech tree →</button></p>`;
  }
  function treePage(f) {
    return `<div class="tPick">${["concord", "court"].map((x) => `<button type="button" class="${x}${x === f ? " on" : ""}" data-tree="${x}">${FNAME[x]}</button>`).join("")}</div>
      <p class="mHint">Each arrow leads from a building to what it unlocks. Units are listed under the building that unlocks them (and where they are made, if that is elsewhere); click one to open its page. Hover a research icon for what it does.</p>${tree(f)}`;
  }
  function researchPage() {
    const d = D();
    const col = (f) => {
      const rows = [];
      for (const [bk, b] of Object.entries(d.buildings)) if (b.faction === f) for (const rk of b.research || []) {
        const r = d.upgrades[rk], needs = [...(r.requires || []).map(nameOf), ...Object.entries(r.requiresLevel || {}).map(([k, l]) => `${nameOf(k)} ${["", "I", "II", "III"][l] || l}`)];
        rows.push(`<div class="mRes">${ico(rk, f, 34)}<div><b>${esc(r.name)}</b>${r.tiers ? ` <small>(${r.tiers} tiers)</small>` : ""}<br><small>at ${esc(b.name)} · ${cost(r.cost, f)} · ${r.time}s${needs.length ? " · needs " + esc(needs.join(", ")) : ""}</small><p>${esc(r.desc)}</p></div></div>`);
      }
      return `<div><h3>${FNAME[f]}</h3>${rows.join("")}</div>`;
    };
    return `<p class="mHint">Tiered research (weapons, armour) is bought again for each tier, each dearer than the last.</p><div class="mCols two">${col("concord")}${col("court")}</div>`;
  }
  function unitsPage() {
    const d = D();
    const grid = (f) => `<h3>${FNAME[f]}</h3><div class="mGrid">${UNITS(f).map((k) => `<button type="button" class="mCard ${f}" data-unit="${k}">${ico(k, f, 48)}<b>${esc(d.units[k].name)}</b><small>${esc(ROLES[k].role)}</small></button>`).join("")}</div>`;
    return `<p class="mHint">Open a unit for its numbers, where it comes from and its matchups against both factions.</p>${grid("concord")}${grid("court")}`;
  }
  function unitPage(k) {
    const d = D(), u = d.units[k], f = u.faction, M = matchups()[k] || { beats: new Set(), loses: new Set() }, r = ROLES[k];
    const tags = u.tags || [];
    const rows = [];
    const add = (a, b) => b !== "" && b != null && rows.push(`<tr><th>${a}</th><td>${b}</td></tr>`);
    add("Cost", cost(u.cost, f) + (u.charges ? ` · ${u.charges} Brood charge${u.charges > 1 ? "s" : ""}` : ""));
    add("Supply", u.supply);
    if (u.time && !u.charges) add("Build time", `${u.time}s`);
    add("Health", u.hp + (u.regen ? " (regenerates on Bloom)" : ""));
    add("Armour", `${u.armor} <small>(takes ${Math.round(100 / (1 + 0.1 * u.armor))}% damage)</small>`);
    if (u.dmg) {
      const bonus = u.bonus ? " " + Object.entries(u.bonus).map(([t, v]) => `<small>+${v} vs ${t}</small>`).join(" ") : "";
      add("Damage", `${u.dmg}${bonus}${u.pack ? "" : ""}`);
      add("Attack every", `${u.cd}s <small>(${(u.dmg / u.cd).toFixed(1)} damage a second)</small>`);
      add("Range", u.range < 1 ? "melee" : `${u.range} tiles${u.minRange ? ` <small>(not closer than ${u.minRange})</small>` : ""}`);
    }
    if (u.aa) add("Anti-air weapon", `${u.aa.dmg} every ${u.aa.cd}s, range ${u.aa.range}${u.aa.upgrade ? ` <small>(with ${esc(nameOf(u.aa.upgrade))})</small>` : ""}`);
    add("Targets", u.targets === "both" ? "ground and air" : u.targets === "ground" ? "ground only" : u.targets === "air" ? "air only" : "cannot attack");
    if (u.splash) add("Splash", `${u.splash} tiles`);
    if (u.ap || u.antiBuilding) add("Piercing", [u.ap === "full" ? "ignores armour" : u.ap === "light" ? "partly pierces armour" : "", u.antiBuilding ? "ignores the armour of buildings" : ""].filter(Boolean).join("; "));
    if (u.heal) add("Heals", typeof u.heal === "object" ? `${u.heal.hps || u.heal.rate || ""} a second` : u.heal);
    if (u.energy) add("Energy", `${u.energy.start} of ${u.energy.max}, +${u.energy.regen} a second`);
    if (u.capacity) add("Carries", `${u.capacity} supply of units`);
    add("Speed", `${u.speed} tiles/s${f === "court" && !tags.includes("air") ? " <small>(+30% on Bloom)</small>" : ""}`);
    add("Sight", `${u.sight} tiles${u.detect ? " · <b>detector</b>" : ""}${u.cloaked ? " · <b>cloaked</b>" : ""}`);
    add("Kind", tags.join(", "));
    const list = (s) => [...s].filter((x) => ROLES[x] || TOWERS.includes(x)).sort((a, b) => (facOf(a) === f) - (facOf(b) === f)).map((x) => chip(x)).join("") || `<span class="muted">—</span>`;
    const ups = researchFor(k);
    return `<button type="button" class="dark small mBack">← All units</button>
      <div class="mUnitHead ${f}">${ico(k, f, 96)}<div><h3>${esc(u.name)}</h3><p class="mRole">${esc(r.role)}</p><p class="mFrom">${origin(k)}${u.requires ? ` · needs ${u.requires.map((b) => chip(b)).join(" ")}` : ""}</p></div></div>
      <p class="mDesc">${esc(u.desc)}</p>
      ${(u.traits || []).length ? `<ul class="mTraits">${u.traits.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      <div class="mCols two">
        <table class="mStats">${rows.join("")}</table>
        <div class="mVs">
          <h4 class="good">Strong against</h4><div class="mChips">${list(M.beats)}</div>
          <h4 class="bad">Countered by</h4><div class="mChips">${list(M.loses)}</div>
          ${r.note ? `<p class="mNote">${esc(r.note)}</p>` : ""}
          <p class="mHint">At equal cost, in a straight fight. Both factions' units are listed.</p>
          ${ups.length ? `<h4>Research that changes it</h4><div class="mChips">${ups.map((x) => chip(x)).join("")}</div>` : ""}
        </div>
      </div>`;
  }

  // ---- the sheet ----
  const TABS = [["basics", "Basics"], ["concord", "Brass Concord"], ["court", "Verdant Court"], ["tree", "Tech Tree"], ["units", "Units"], ["research", "Research"]];
  let built = false, body = null, tab = "basics", unit = null, treeF = "concord";
  function build() {
    built = true;
    const close = sheet.querySelector("#howtoClose");
    sheet.innerHTML = "";
    sheet.classList.add("manual"); sheet.classList.remove("panel");
    sheet.innerHTML = `<div class="mSheet panel"><div class="mHead"><h2>Field Manual</h2><nav class="mTabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}">${n}</button>`).join("")}</nav></div><div class="mBody" tabindex="0"></div></div>`;
    sheet.querySelector(".mHead").appendChild(close);
    body = sheet.querySelector(".mBody");
    sheet.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tab]"), u = e.target.closest("[data-unit]"), back = e.target.closest(".mBack"), tr = e.target.closest("[data-tree]");
      if (tr) { treeF = tr.dataset.tree; show("tree"); }
      else if (t) show(t.dataset.tab);
      else if (u) { show("units", u.dataset.unit); }
      else if (back) show("units");
      else if (e.target === sheet) MANUAL.close();
    });
    addEventListener("resize", () => sheet.classList.contains("open") && wires(body));
  }
  function show(t, u = null) {
    tab = t; unit = u;
    for (const b of sheet.querySelectorAll("[data-tab]")) b.classList.toggle("on", b.dataset.tab === t), b.setAttribute("aria-selected", String(b.dataset.tab === t));
    body.innerHTML = t === "basics" ? basics() : t === "concord" || t === "court" ? factionPage(t) : t === "tree" ? treePage(treeF) : t === "research" ? researchPage() : u ? unitPage(u) : unitsPage();
    body.scrollTop = 0;
    requestAnimationFrame(() => wires(body));
  }
  // the lobby's button (menu.js) toggles the "open" class; anything that opens it lands here through the observer
  new MutationObserver(() => {
    if (!sheet.classList.contains("open")) return;
    if (!built) build();
    if (!body.innerHTML) show(tab, unit);
    requestAnimationFrame(() => wires(body));
  }).observe(sheet, { attributes: true, attributeFilter: ["class"] });
  return {
    open(t) { if (!built) build(); sheet.classList.add("open"); if (t || !body.innerHTML) show(t || tab, t ? null : unit); sheet.querySelector(".mBody").focus(); },
    close() { sheet.classList.remove("open"); const b = document.getElementById("howtoBtn"); if (b) b.setAttribute("aria-expanded", "false"); },
    toggle(t) { this.isOpen() ? this.close() : this.open(t); },
    isOpen: () => sheet.classList.contains("open"),
  };
})();
