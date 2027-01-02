// The Field Manual: controls, how each faction plays, both tech trees, every research and a page for every unit (its
// numbers, where it comes from, what it beats and what beats it). Built from GAME_DATA the first time it opens, so
// costs and stats always match the game. It is one overlay on top of the page: the title menu opens it with its
// Field Manual button (menu.js), and a battle with ? or the Field Office's Field Manual button (game.js).
"use strict";
const MANUAL = (() => {
  const sheet = document.getElementById("howto");
  if (!sheet) return { open() {}, close() {}, isOpen: () => false };
  document.body.appendChild(sheet);                  // out of the lobby, so it shows over a battle as well
  sheet.classList.add("manual");                     // hidden (style.css) until something opens it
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
  // the strongest matchups, three a faction each way: from dev/duel.js matrix (equal cost, no research), ranked by
  // how much of the winner's army is left, with the intended counters above (ROLES) put first among close results.
  // Bosses only appear on each other's lists. Re-run the matrix and refresh this table after a balance change.
  const BEST = {
    engineer: { beats: [], loses: ["spider","gyro","veilblade"] },
    rifleman: { beats: ["sniper","gyro","rocketeer","thornweaver","glimmerwing","swarm"], loses: ["ironclad","flamer","walker","behemoth","sentinel"] },
    flamer: { beats: ["rifleman","rocketeer","sniper","sentinel","archer","veilblade"], loses: ["gyro","dreadnought","ironclad","swarm","roc","glimmerwing"] },
    rocketeer: { beats: ["mortar","walker","ironclad","thornweaver","veilblade"], loses: ["rifleman","gyro","dreadnought","swarm","roc","glimmerwing"] },
    surgeon: { beats: [], loses: ["veilblade"] },
    sniper: { beats: ["stormcaller","thornweaver","veilblade"], loses: ["rifleman","spider","walker","wolf","archer","spitter"] },
    spider: { beats: ["mortar","sniper","flamer","thornweaver","veilblade","sprig"], loses: ["gyro","dreadnought","ironclad","glimmerwing","swarm","roc"] },
    walker: { beats: ["gyro","flamer","spider","glimmerwing","roc","swarm"], loses: ["ironclad","rocketeer","dreadnought","stormcaller","sentinel","behemoth"] },
    ironclad: { beats: ["flamer","rifleman","walker","archer","thornweaver","veilblade"], loses: ["gyro","dreadnought","rocketeer","swarm","roc","glimmerwing"] },
    mortar: { beats: ["sniper","thornweaver"], loses: ["gyro","dreadnought","spider","swarm","roc","glimmerwing"] },
    gyro: { beats: ["flamer","spider","ironclad","sentinel","stormcaller","veilblade"], loses: ["walker","rifleman","spitter","archer","roc"] },
    dropship: { beats: [], loses: ["rifleman","walker","archer","spitter"] },
    dreadnought: { beats: ["flamer","spider","ironclad","sentinel","veilblade","wolf"], loses: ["gyro","roc","spitter"] },
    balloon: { beats: ["veilblade"], loses: ["rifleman","walker","archer","spitter"] },
    landship: { beats: ["flamer","walker","ironclad","sentinel","boar","thornweaver"], loses: ["rocketeer","swarm"] },
    sprig: { beats: [], loses: ["spider","gyro"] },
    archer: { beats: ["gyro","rocketeer","sniper","glimmerwing","swarm","roc"], loses: ["flamer","ironclad","walker","behemoth","sentinel","boar"] },
    sentinel: { beats: ["rocketeer","mortar","spider","wolf","veilblade","thornweaver"], loses: ["gyro","dreadnought","flamer","glimmerwing","swarm","roc"] },
    oracle: { beats: [], loses: ["rifleman","sniper","spider"] },
    stormcaller: { beats: ["walker","flamer","rocketeer","veilblade","sentinel","thornweaver"], loses: ["sniper","gyro","dreadnought","swarm","roc","glimmerwing"] },
    thornweaver: { beats: [], loses: ["rifleman","spider","sniper","stormcaller","spitter","wolf"] },
    veilblade: { beats: ["mortar","engineer","surgeon"], loses: ["gyro","dreadnought","flamer","stormcaller","swarm","roc"] },
    wolf: { beats: ["sniper","mortar","rocketeer","thornweaver","veilblade","stormcaller"], loses: ["gyro","dreadnought","rifleman","glimmerwing","behemoth","swarm"] },
    boar: { beats: ["rocketeer","sniper","spider","thornweaver","veilblade"], loses: ["gyro","dreadnought","ironclad","roc","glimmerwing","swarm"] },
    spitter: { beats: ["gyro","flamer","sniper","glimmerwing","roc","swarm"], loses: ["rifleman","ironclad","walker","stormcaller","sentinel","archer"] },
    swarm: { beats: ["flamer","ironclad","mortar","behemoth","sentinel","stormcaller"], loses: ["gyro","rifleman","walker","roc","archer","spitter"] },
    roc: { beats: ["flamer","ironclad","mortar","boar","swarm","glimmerwing"], loses: ["rifleman","walker","spitter","archer"] },
    glimmerwing: { beats: ["flamer","spider","ironclad","sentinel","wolf","boar"], loses: ["gyro","walker","rifleman","roc","archer","spitter"] },
    behemoth: { beats: ["flamer","rifleman","mortar","archer","wolf","veilblade"], loses: ["gyro","dreadnought","swarm","roc","glimmerwing"] },
    duskowl: { beats: [], loses: ["rifleman","walker","archer","spitter"] },
    dragon: { beats: ["ironclad","gyro","flamer","behemoth","sentinel","stormcaller"], loses: ["landship"] },
  };

  // ---- small builders ----
  // R.icon draws a unit at a scale set by its collision radius and a building by its footprint, so a small drawing
  // (the Sprig: a little floating sprite with a basket, an Engineer, a Rifleman) came out a speck beside a Boar or a
  // Glimmerwing. Here every unit and building picture is measured and drawn again so that what is painted fills about
  // the same share of its box (up to twice its own size); research and command icons already fill theirs.
  const fitted = (kind, col, px) => {
    const c = R.icon(kind, col, px), d = D();
    if (!d.units[kind] && !d.buildings[kind]) return c;
    let x0 = px, y0 = px, x1 = -1, y1 = -1;
    try {
      const a = c.getContext("2d").getImageData(0, 0, px, px).data;
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) if (a[(y * px + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    } catch (e) { return c; }
    if (x1 < 0) return c;
    const big = Math.max(x1 - x0 + 1, y1 - y0 + 1), z = Math.min(2, 0.86 * px / big);
    if (z < 1.08) return c;
    const n = Math.round(px * z), b = R.icon(kind, col, n), k = n / px;
    const cx = (x0 + x1 + 1) / 2 * k, cy = (y0 + y1 + 1) / 2 * k;
    const o = document.createElement("canvas"); o.width = o.height = px;
    o.getContext("2d").drawImage(b, Math.round(px / 2 - cx), Math.round(px / 2 - cy));
    return o;
  };
  const icon = (kind, faction, size = 40) => {
    try { const c = fitted(kind, COL[faction] || "#888", size * 2); const i = new Image(); i.src = c.toDataURL(); i.width = i.height = size; i.alt = ""; return i.outerHTML; }
    catch (e) { return `<span class="mIcoX" style="width:${size}px;height:${size}px"></span>`; }
  };
  const icoCache = {};
  // (keyed by which pictures R.icon gives: the 3D view's, made from the models (kindpics.js), or the 2D drawings)
  const ico = (kind, faction, size) => { const k = kind + size + (window.KPIC && KPIC.on() ? "/3d" : ""); return icoCache[k] || (icoCache[k] = icon(kind, faction, size)); };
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
    const d = D(), f = facOf(k), attr = d.units[k] && ROLES[k] ? `data-unit="${k}"` : d.buildings[k] && BLD(f).includes(k) ? `data-bld="${k}"` : "";
    return `<${attr ? "button type=\"button\"" : "span"} class="mChip ${f || ""}" ${attr}>${ico(k, f, 26)}<span>${esc(nameOf(k))}${extra}</span></${attr ? "button" : "span"}>`;
  };
  const BLD = (f) => Object.keys(D().buildings).filter((k) => D().buildings[k].faction === f && k !== "thornwall");
  // which building researches what
  let RESAT = null;
  const resAt = (r) => { if (!RESAT) { RESAT = {}; for (const [bk, b] of Object.entries(D().buildings)) for (const x of b.research || []) RESAT[x] = bk; } return RESAT[r]; };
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
      const byTag = (e.tag && (u.tags || []).includes(e.tag) && !(e.exclude && (u.tags || []).includes(e.exclude))) || (e.faction && e.faction === u.faction);
      const byList = (e.units || []).includes(k);
      const byText = !e.tag && !e.units && !e.faction && new RegExp(`\\b${u.name.replace(/s$/, "")}`, "i").test(r.desc || "");
      if (byTag || byList || byText || (rk === "proxFuses" && k === "rocketeer") || (rk === "skyRockets" && k === "gyro") || (rk === "flakTurret" && k === "dreadnought")) out.push(rk);
    }
    return out;
  }

  // what a research does to this unit, in its own numbers (a tiered research: all tiers)
  function effectOn(u, r) {
    const e = r.effect || {}, n = r.tiers || 1, out = [], num = (x) => +(+x).toFixed(2);
    const per = n > 1 ? " a tier" : "";
    if (e.dmgPct && u.dmg) out.push(`damage ${u.dmg} → <b>${num(u.dmg * (1 + (e.dmgPct * n) / 100))}</b> <small>(+${e.dmgPct}%${per})</small>`);
    const pl = e.plate && u.armor >= 3 ? 2 : 1;          // (armour research gives plate twice as much)
    if (e.armor) out.push(`armour ${u.armor} → <b>${u.armor + e.armor * pl * n}</b> <small>(+${e.armor * pl}${per})</small>`);
    if (e.hp) out.push(`health ${u.hp} → <b>${u.hp + e.hp}</b>`);
    if (e.speedPct) out.push(`speed ${u.speed} → <b>${num(u.speed * (1 + e.speedPct / 100))}</b> tiles/s`);
    if (e.range && u.range) out.push(`range ${u.range} → <b>${u.range + e.range}</b>`);
    if (e.splashPct && u.splash) out.push(`splash ${u.splash} → <b>${num(u.splash * (1 + e.splashPct / 100))}</b> tiles`);
    if (e.cdPct && u.cd) out.push(`attacks every ${u.cd}s → <b>${num(u.cd * (1 + e.cdPct / 100))}s</b>`);
    if (e.ap) out.push(e.ap === "full" ? "<b>pierces all armour</b>" : "<b>partly pierces armour</b>");
    if (e.energyStart && u.energy) out.push(`starting energy ${u.energy.start} → <b>${u.energy.start + e.energyStart}</b>`);
    if (e.energyRegenPct) out.push(`energy regained ${e.energyRegenPct}% faster`);
    return out.join(" · ");
  }

  // ---- the pages ----
  // what the sheet is called: the Court's battles read it as the Codex (dress, below)
  const bookName = () => sheet.dataset.faction === "court" ? "Codex" : "Field Manual";
  const KEYS = () => `
    <h3>Commanding your army</h3>
    <ul class="mKeys">
      <li><b>Left-click / drag</b> select · <b>Right-click</b> move, attack, mine, repair · <b>Right-click a friend</b> follow it</li>
      <li><b>A</b> attack-move · <b>S</b> stop · <b>H</b> hold position · <b>B</b> build (with workers) · <b>Shift</b> queue orders</li>
      <li><b>Ctrl+1–9</b> set group · <b>1–9</b> recall · <b>Shift+1–9</b> add · <b>Double-click</b> select all of a type on screen</li>
      <li><b>Tab</b> cycle which unit type's abilities are shown · <b>Q</b> select all of the selected types on screen (<b>Shift+Q</b> the whole map) · <b>Z</b> whole army · <b>\`</b> idle worker (Ctrl+\` all)</li>
      <li><b>Arrows / screen edge / middle-drag</b> scroll · <b>Wheel</b> zoom · <b>Space</b> last attack alert, else home</li>
      <li><b>Alt+drag</b> turn the view (3D) · <b>Shift+Space</b> or the compass by the minimap: reset</li>
      <li><b>Ctrl+F1–F8</b> save camera · <b>F1–F8</b> jump · <b>?</b> this ${bookName()} · <b>Esc</b> Field Office (menu, pause) · <b>Enter</b> chat · hold <b>Alt</b> for every health bar</li>
    </ul>`;
  function basics() {
    return `${KEYS()}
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
        harder (3 tiers), wear more armour (3 tiers; twice as much on units whose own armour is 3 or more) and learn abilities.</p>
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
          <li>Court buildings grow only on living <b>Bloom</b>. Heart Groves and Lanternshrooms spread it, and a Sprig can give itself to seed a patch for a while; where no source feeds it, Bloom withers.</li>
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
    court: { root: "heartgrove", side: ["lanternshroom"], parent: { mooneyrie: "eyrie", roost: "shrine" }, refit: { mooneyrie: "eyrie" } },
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
      const needs = [...extra.map(nameOf), ...(conv && conv.convert.requiresAny && !conv.convert.requiresAny.some((r) => anc.has(r)) ? [conv.convert.requiresAny.map(nameOf).join(" or ")] : []), ...(k === "mine" ? ["Pressure Mines"] : [])];
      const c = conv ? conv.convert.cost : b.cost;
      const us = unitsAt[k] || [];
      const also = extra.filter((r) => keys.includes(r) && r !== cfg.root);
      return `<div class="tNode ${f} ${cls}" data-bld="${k}" role="button" tabindex="0" title="Open the ${esc(b.name)} page"${also.length ? ` data-also="${also.join(" ")}"` : ""}>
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
  // draw the paths: down from a building, along a bar over its children, down into each child. The Concord's are
  // copper steam pipes with flanged joints and brass arrowheads; the Court's are vines with leaves and thorn tips. A
  // second requirement that is itself on the tree (the Dragon Roost's Moonlit Eyrie) gets a dashed link of its own.
  function wires(root) {
    for (const T of root.querySelectorAll(".tTree")) {
      const wrap = T.parentElement, svg = T.querySelector(".tWires"), court = T.dataset.f === "court";
      T.style.transform = ""; wrap.style.height = "";
      const tb = T.getBoundingClientRect();
      if (!tb.width) continue;
      svg.setAttribute("width", T.scrollWidth); svg.setAttribute("height", T.scrollHeight);
      let p = "", heads = "", joints = "", links = "";
      const pt = (r) => ({ cx: (r.left + r.right) / 2 - tb.left, top: r.top - tb.top, bot: r.bottom - tb.top, l: r.left - tb.left, r: r.right - tb.left });
      const head = (x, y) => court
        ? `<path d="M${x},${y} C${x - 9},${y - 6} ${x - 7},${y - 15} ${x},${y - 17} C${x + 7},${y - 15} ${x + 9},${y - 6} ${x},${y} Z" fill="#7fcf5a" stroke="#1d3a14" stroke-width="1.2"/>`
        : `<polygon points="${x - 8},${y - 11} ${x + 8},${y - 11} ${x},${y - 1}" fill="#f0c66e" stroke="#4a2c10" stroke-width="1.2"/>`;
      const joint = (x, y) => court ? `<circle cx="${x}" cy="${y}" r="3.2" fill="#9ad66a"/>` : `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2" fill="#b4733a" stroke="#3a200c" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="1.8" fill="#f3d28a"/>`;
      const leaf = (x, y, s) => `<path transform="translate(${x},${y}) rotate(${s * 50})" d="M0,0 C4,-3 4,-8 0,-11 C-4,-8 -4,-3 0,0 Z" fill="#5fae45" stroke="#1d3a14" stroke-width=".8"/>`;
      const nodes = {}; for (const N of T.querySelectorAll(".tNode")) nodes[N.dataset.bld] = pt(N.getBoundingClientRect());
      for (const S of T.querySelectorAll(".tSub")) {
        const kidsEl = S.querySelector(":scope > .tKids"); if (!kidsEl) continue;
        const a = pt(S.querySelector(":scope > .tNode").getBoundingClientRect());
        const kids = [...kidsEl.children].map((c) => pt(c.querySelector(":scope > .tNode").getBoundingClientRect()));
        const bar = Math.min(...kids.map((k) => k.top)) - 18;
        p += `M${a.cx},${a.bot} V${bar} `;
        if (kids.length > 1) { p += `M${Math.min(...kids.map((k) => k.cx))},${bar} H${Math.max(...kids.map((k) => k.cx))} `; for (const k of kids) joints += joint(k.cx, bar); }
        joints += joint(a.cx, bar);
        for (const k of kids) { p += `M${k.cx},${bar} V${k.top - 9} `; heads += head(k.cx, k.top - 1); if (court) joints += leaf(k.cx - 1, (bar + k.top) / 2, k.cx % 2 ? 1 : -1); }
        if (court) joints += leaf(a.cx, (a.bot + bar) / 2, 1);
      }
      for (const N of T.querySelectorAll(".tNode[data-also]")) {
        const b = nodes[N.dataset.bld];
        for (const src of N.dataset.also.split(" ")) {
          const a = nodes[src]; if (!a || !b) continue;
          // out of the side of the other requirement, round and in at the target's shoulder
          const fromR = a.cx < b.cx, x0 = fromR ? a.r : a.l, y0 = (a.top + a.bot) / 2, x1 = b.cx + (fromR ? -40 : 40), y1 = b.top;
          links += `<path d="M${x0},${y0} C${x0 + (fromR ? 60 : -60)},${y0} ${x1},${y1 - 70} ${x1},${y1 - 9}" class="tLink"/>` + head(x1, y1 - 1);
        }
      }
      const pipe = court
        ? `<path d="${p}" stroke="#1d3a14" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${p}" stroke="#6fbf4f" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${p}" stroke="#b6ec8a" stroke-width="1.2" fill="none" stroke-dasharray="2 9"/>`
        : `<path d="${p}" stroke="#3a200c" stroke-width="9" fill="none" stroke-linejoin="miter"/><path d="${p}" stroke="#b4733a" stroke-width="6" fill="none"/><path d="${p}" stroke="#f0b878" stroke-width="1.6" fill="none" opacity=".8"/>`;
      svg.innerHTML = `<g class="${court ? "court" : "concord"}">${pipe}${links}${joints}${heads}</g>`;
      // shrink to fit the sheet's width rather than scroll sideways
      const k = Math.min(1, (wrap.clientWidth - 4) / T.scrollWidth);
      // (the wrap's height is a border-box: its padding and edge go on top, or the last row is cut off)
      const cs = getComputedStyle(wrap), edge = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((a, q) => a + (parseFloat(cs[q]) || 0), 0);
      if (k < 1) { T.style.transform = `scale(${k})`; wrap.style.height = T.scrollHeight * k + edge + "px"; }
    }
  }
  const logo = (f, size) => (typeof LOGO === "function" ? LOGO(f, size) : "");
  // a faction's page: its crest and doctrine, then its tech tree, on a backdrop in its own style (style.css .fPage)
  function factionPage(f) {
    const [, lead, rest] = FACTION_TEXT[f].match(/<p class="mLead">([\s\S]*?)<\/p>([\s\S]*)/);
    return `<div class="fPage ${f}">
      <div class="fHead">${logo(f, 92)}<div><h3>${FNAME[f]}</h3><p class="mLead">${lead}</p></div></div>
      ${rest}
      <h3 class="fTreeHead">Tech tree</h3>
      <p class="mHint">Each path leads from a building to what it unlocks; a dashed one is a second requirement. Units stand under the building that unlocks them (with where they are made, if that is elsewhere). Click a building or a unit for its page; hover a research icon for what it does.</p>
      ${tree(f)}</div>`;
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
    const grid = (f) => `<h3 class="mFacH ${f}">${logo(f, 30)}${FNAME[f]}</h3><div class="mGrid">${UNITS(f).map((k) => `<button type="button" class="mCard ${f}" data-unit="${k}">${ico(k, f, 60)}<b>${esc(d.units[k].name)}</b><small>${esc(ROLES[k].role)}</small></button>`).join("")}</div>`;
    return `<p class="mHint">Open a unit for its numbers, where it comes from and its matchups against both factions.</p>${grid("concord")}${grid("court")}`;
  }
  function buildingsPage() {
    const d = D();
    const grid = (f) => `<h3 class="mFacH ${f}">${logo(f, 30)}${FNAME[f]}</h3><div class="mGrid">${BLD(f).map((k) => `<button type="button" class="mCard ${f}" data-bld="${k}">${ico(k, f, 60)}<b>${esc(d.buildings[k].name)}</b><small>${cost(d.buildings[k].cost, f)}</small></button>`).join("")}</div>`;
    return `<p class="mHint">Open a building for its numbers, what it needs, what it makes and what it unlocks.</p>${grid("concord")}${grid("court")}`;
  }
  function buildingPage(k) {
    const d = D(), B = d.buildings, b = B[k], f = b.faction, rows = [];
    const add = (a, v) => v !== "" && v != null && v !== false && rows.push(`<tr><th>${a}</th><td>${v}</td></tr>`);
    const made = Object.entries(B).find(([, x]) => x.convert && x.convert.to === k);
    add("Cost", made ? `${cost(made[1].convert.cost, f)} <small>(refit of a ${esc(made[1].name)})</small>` : cost(b.cost, f));
    add("Build time", `${made ? made[1].convert.time : b.time}s`);
    add("Health", b.hp);
    add("Armour", `${b.armor} <small>(takes ${Math.round(100 / (1 + 0.1 * b.armor))}% damage)</small>`);
    add("Size", `${b.size} × ${b.size} tiles`);
    add("Sight", `${b.sight} tiles${b.detect ? " · <b>detector</b>" : ""}${b.cloaked ? " · <b>cloaked</b>" : ""}`);
    if (b.supply) add("Supply", `+${b.supply}`);
    if (b.dmg) {
      add("Damage", `${b.dmg}${b.bonus ? " " + Object.entries(b.bonus).map(([t, v]) => `<small>+${v} vs ${t}</small>`).join(" ") : ""}`);
      add("Attack every", `${b.cd}s <small>(${(b.dmg / b.cd).toFixed(1)} damage a second)</small>`);
      add("Range", `${b.range} tiles`);
      add("Targets", b.targets === "both" ? "ground and air" : b.targets === "air" ? "air only" : "ground only");
      if (b.splash) add("Splash", `${b.splash} tiles`);
      if (b.ap) add("Piercing", b.ap === "full" ? "ignores armour" : "partly pierces armour");
    }
    const where = [b.needsBloom ? "on your Bloom" : "", b.onVent ? "on an aether vent" : "", b.townhall ? "3 tiles clear of coal and vents" : ""].filter(Boolean);
    if (where.length) add("Stands", where.join(", "));
    if (b.dropoff) add("Takes", "resources from workers");
    if (b.prodMult) add("Production", `${Math.round((1 / b.prodMult - 1) * 100) || 20}% faster`);
    const units = (u) => Object.keys(d.units).filter((x) => ROLES[x] && d.units[x].faction === f && u(d.units[x], x));
    const trains = [...(b.trains || []).filter((x) => ROLES[x]), ...(b.boss ? [b.boss] : []), ...(b.brood ? units((u) => u.charges) : [])];
    const unlocksB = BLD(f).filter((x) => (B[x].requires || []).includes(k) || (B[x].convert && (B[x].convert.requiresAny || []).includes(k)));
    const unlocksU = units((u) => (u.requires || []).includes(k));
    const unlocksR = Object.keys(d.upgrades).filter((r) => (d.upgrades[r].requires || []).includes(k));
    const need = [...(b.requires || []), ...(made ? [made[0]] : [])];
    const res = (b.research || []).map((rk) => { const r = d.upgrades[rk]; return `<div class="mRes">${ico(rk, f, 34)}<div><b>${esc(r.name)}</b>${r.tiers ? ` <small>(${r.tiers} tiers)</small>` : ""}<br><small>${cost(r.cost, f)} · ${r.time}s</small><p>${esc(r.desc)}</p></div></div>`; }).join("");
    const extra = [b.convert ? `<div class="mRes">${ico(b.convert.to, f, 34)}<div><b>${esc(b.convert.name)}</b><br><small>${cost(b.convert.cost, f)} · ${b.convert.time}s${b.convert.requiresAny ? " · needs " + b.convert.requiresAny.map(nameOf).join(" or ") : ""}</small><p>${esc(b.convert.desc)}</p></div></div>` : "",
      b.addon ? `<div class="mRes"><div><b>${esc(b.addon.name)}</b><p>${esc(b.addon.desc)}</p></div></div>` : ""].join("");
    return `<button type="button" class="dark small mBack">← Back</button>
      <div class="mUnitHead ${f}">${ico(k, f, 96)}<div><h3>${esc(b.name)}</h3><p class="mRole">${logo(f, 20)} ${FNAME[f]} · building</p><p class="mFrom">${need.length ? "Needs " + need.map((x) => chip(x)).join(" ") : "Needs nothing but workers"}</p></div></div>
      <p class="mDesc">${esc(b.desc)}</p>
      <div class="mCols two">
        <table class="mStats">${rows.join("")}</table>
        <div class="mVs">
          ${trains.length ? `<h4>Makes</h4><div class="mChips">${trains.map((x) => chip(x)).join("")}</div>` : ""}
          ${unlocksB.length || unlocksU.length ? `<h4>Unlocks</h4><div class="mChips">${[...unlocksB, ...unlocksU].map((x) => chip(x)).join("")}${unlocksR.length ? unlocksR.map((x) => chip(x)).join("") : ""}</div>` : ""}
          ${res || extra ? `<h4>Research and refits here</h4>${res}${extra}` : ""}
        </div>
      </div>`;
  }
  function unitPage(k) {
    const d = D(), u = d.units[k], f = u.faction, M = BEST[k] || { beats: [], loses: [] }, r = ROLES[k];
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
    // three a faction each way, the enemy's first; the towers it is made to break are listed after
    const list = (s) => ["concord", "court"].sort((a, b) => (a === f) - (b === f)).map((x) => { const l = s.filter((y) => facOf(y) === x); return l.length ? `<div class="mVsRow">${logo(x, 18)}${l.map((y) => chip(y)).join("")}</div>` : ""; }).join("") || `<span class="muted">—</span>`;
    const towers = (r.beats || []).filter((x) => TOWERS.includes(x));
    const ups = researchFor(k).map((rk) => { const x = d.upgrades[rk], fx = effectOn(u, x), at = resAt(rk);
      return `<div class="mRes">${ico(rk, f, 34)}<div><b>${esc(x.name)}</b>${x.tiers ? ` <small>(${x.tiers} tiers)</small>` : ""}<br><small>at ${at ? chip(at) : ""} · ${cost(x.cost, f)} · ${x.time}s</small>${fx ? `<p class="mFx">${fx}</p>` : ""}<p>${esc(x.desc)}</p></div></div>`; }).join("");
    return `<button type="button" class="dark small mBack">← Back</button>
      <div class="mUnitHead ${f}">${ico(k, f, 96)}<div><h3>${esc(u.name)}</h3><p class="mRole">${logo(f, 20)} ${esc(r.role)}</p><p class="mFrom">${origin(k)}${u.requires ? ` · needs ${u.requires.map((b) => (Array.isArray(b) ? b.map((x) => chip(x)).join(" or ") : chip(b))).join(" ")}` : ""}</p></div></div>
      <p class="mDesc">${esc(u.desc)}</p>
      ${(u.traits || []).length ? `<ul class="mTraits">${u.traits.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      <div class="mCols two">
        <table class="mStats">${rows.join("")}</table>
        <div class="mVs">
          <h4 class="good">Strong against</h4><div class="mChips">${list(M.beats)}${towers.length ? `<div class="mVsRow"><small>and towers:</small>${towers.map((y) => chip(y)).join("")}</div>` : ""}</div>
          <h4 class="bad">Countered by</h4><div class="mChips">${list(M.loses)}</div>
          ${r.note ? `<p class="mNote">${esc(r.note)}</p>` : ""}
          <p class="mHint">The three best matchups from each faction, at equal cost in a straight fight without research.</p>
        </div>
      </div>
      ${ups ? `<h4>Research that improves it</h4><div class="mCols two mUps">${ups}</div>` : ""}`;
  }

  // ---- the sheet ----
  const TABS = [["basics", "Basics"], ["concord", "Brass Concord"], ["court", "Verdant Court"], ["units", "Units"], ["buildings", "Buildings"], ["research", "Research"]];
  // where the reader is: a tab, and maybe a unit or building page opened from it. Back walks the pages opened since.
  let built = false, body = null, cur = { tab: "basics" }, hist = [];
  function build() {
    built = true;
    const close = sheet.querySelector("#howtoClose");
    sheet.innerHTML = "";
    sheet.classList.add("manual"); sheet.classList.remove("panel");
    sheet.innerHTML = `<div class="mSheet fpanel"><div class="mHead"><h2>Field Manual</h2><nav class="mTabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}">${k === "concord" || k === "court" ? logo(k, 20) : ""}${n}</button>`).join("")}</nav></div><div class="mBody" tabindex="0"></div></div>`;
    sheet.querySelector(".mHead").appendChild(close);
    body = sheet.querySelector(".mBody");
    const go = (st) => { hist.push(cur); render(st); };
    sheet.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tab]"), u = e.target.closest("[data-unit]"), bl = e.target.closest("[data-bld]"), back = e.target.closest(".mBack");
      if (t) { hist = []; render({ tab: t.dataset.tab }); }
      else if (u) go({ tab: cur.tab, unit: u.dataset.unit });
      else if (bl) go({ tab: cur.tab, bld: bl.dataset.bld });
      else if (back) render(hist.pop() || { tab: cur.tab });
      else if (e.target === sheet) MANUAL.close();
    });
    sheet.addEventListener("keydown", (e) => { const n = e.target.closest && e.target.closest(".tNode[data-bld]"); if (n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); n.click(); } });
    addEventListener("resize", () => sheet.classList.contains("open") && wires(body));
  }
  function render(st) {
    cur = st;
    const t = st.tab;
    for (const b of sheet.querySelectorAll("[data-tab]")) b.classList.toggle("on", b.dataset.tab === t), b.setAttribute("aria-selected", String(b.dataset.tab === t));
    // a faction's tab, or the page of one of its units or buildings, sits on that faction's backdrop
    const fac = st.unit ? D().units[st.unit].faction : st.bld ? D().buildings[st.bld].faction : t === "concord" || t === "court" ? t : "";
    body.className = "mBody" + (fac ? " " + fac : "");
    body.innerHTML = st.unit ? unitPage(st.unit) : st.bld ? buildingPage(st.bld) : t === "basics" ? basics() : t === "concord" || t === "court" ? factionPage(t) : t === "research" ? researchPage() : t === "buildings" ? buildingsPage() : unitsPage();
    body.scrollTop = 0;
    requestAnimationFrame(() => wires(body));
  }
  const show = (t) => { hist = []; render({ tab: t }); };
  // the sheet is dressed as the panels of the battle it is opened from (style.css: #howto[data-faction]): brass and
  // iron for the Concord, greenwood and moonstones for the Court, where it is the Codex
  const dress = () => {
    const g = document.getElementById("game"), f = (g && g.dataset.faction) === "court" ? "court" : "concord";
    if (sheet.dataset.faction === f) return;
    sheet.dataset.faction = f;
    const h = sheet.querySelector(".mHead h2"); if (h) h.textContent = f === "court" ? "Codex" : "Field Manual";
    sheet.setAttribute("aria-label", f === "court" ? "Codex" : "Field Manual");
    if (body && body.innerHTML && cur.tab === "basics" && !cur.unit && !cur.bld) render(cur);   // (its key list names the sheet)
  };
  // the lobby's button (menu.js) toggles the "open" class; anything that opens it lands here through the observer
  new MutationObserver(() => {
    if (!sheet.classList.contains("open")) return;
    if (!built) build();
    dress();
    if (!body.innerHTML) render(cur);
    requestAnimationFrame(() => wires(body));
  }).observe(sheet, { attributes: true, attributeFilter: ["class"] });
  return {
    open(t) { if (!built) build(); dress(); sheet.classList.add("open"); if (t) show(t); else if (!body.innerHTML) render(cur); sheet.querySelector(".mBody").focus(); },
    close() { sheet.classList.remove("open"); const b = document.getElementById("howtoBtn"); if (b) b.setAttribute("aria-expanded", "false"); },
    toggle(t) { this.isOpen() ? this.close() : this.open(t); },
    isOpen: () => sheet.classList.contains("open"),
  };
})();
