// Brass & Aether, oblique view demos: the page. Topic tabs, the shared controls (play, slider, ground theme, time of
// day, faction, lights), one animated card per option (only the cards on screen are drawn), and the tools the
// screenshots and frame-cost numbers come from (DEMO.sheet, DEMO.bench). Touch-friendly: buttons and sliders only.
"use strict";
const DEMO = (() => {
  const { T, clamp } = DM;
  const topics = [];
  const Q = new URLSearchParams(location.search);
  const state = { topic: Q.get("topic") || "cons_concord", theme: "temperate", tod: 0, v: 0, playing: !Q.has("still"), faction: "concord", lights: true, t: 0 };
  const THEMES = [["temperate", "Temperate"], ["autumn", "Autumn"], ["snow", "Snow"], ["volcanic", "Volcanic"], ["desert", "Desert"]];
  const TODS = [[0, "Day"], [0.55, "Dusk"], [1, "Night"]];
  const topicOf = (id) => topics.find((t) => t.id === id);

  // ------------------------------------------------------------------ a card: one option drawn on its own canvas
  class Card {
    constructor(topic, opt, cv) {
      this.topic = topic; this.opt = opt; this.cv = cv; this.g = cv.getContext("2d"); this.parts = new DM.Parts(); this.slots = new Map();
      this.lb = new DM.LightBuf(); this.mem = {}; this.lastV = null; this.on = true; this.visible = true;
    }
    size(Z) { this.Z = Z; }
    // draw the scene at slider value v, card time t (s), dt since the last frame
    frame(v, t, dt, o) {
      o = o || {};
      const topic = this.topic, sc = topic.scene(Object.assign({}, state, o)), Z = this.Z, g = this.g;
      const kr = clamp(Math.round(Z * 2) / 2, 1, 3);
      OV.setScale(Z);
      if (this.lastV != null && v < this.lastV - 0.3 && topic.kind !== "lighting") { this.parts.clear(); this.mem = {}; }
      this.lastV = v;
      const tod = o.tod != null ? o.tod : state.tod, theme = o.theme || state.theme;
      const c = {
        g, Z, v, t, dt, tod, theme, sc, parts: this.parts, lights: [], card: this, mem: this.mem, opt: this.opt, on: o.on != null ? o.on : (this.on && state.lights),
        rec: (b) => b.fb || !OB.BUILDINGS[b.kind] ? DM.recordFallback(b.kind, b.col, kr) : DM.record(b.kind, b.col, kr, b.dir),
        slot: (b) => { let s = this.slots.get(b.key || b.kind + b.ox); if (!s) this.slots.set(b.key || b.kind + b.ox, s = {}); return s; },
      };
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      g.fillStyle = "#1c1a17"; g.fillRect(0, 0, this.cv.width, this.cv.height);
      g.setTransform(Z, 0, 0, Z, -sc.x0 * Z, -sc.y0 * Z); g.lineJoin = "round";
      const terr = DM.terrain(sc, theme);
      g.drawImage(terr, 0, 0);
      if (terr.glow) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.575 + 0.125 * Math.sin(t / 1.4); g.drawImage(terr.glow, 0, 0, sc.w * T, sc.h * T); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
      if (dt > 0) this.parts.step(Math.min(dt, 0.1));
      this.opt.draw(c);
      if (topic.kind !== "lighting" && tod > 0.05 && typeof LIT !== "undefined") LIT.post(c, "map");
      return c;
    }
  }
  // draw buildings and units of a scene back to front (by the ground y of their front edge); fb(b) draws a building,
  // fu(u) a unit (default: the unit as it stands)
  function world(c, fb, fu) {
    const items = [];
    for (const b of c.sc.blds) items.push([(b.oy + c.rec(b).size) * T, () => fb(b)]);
    for (const u of c.sc.units || []) items.push([u.y, () => { const r = fu ? fu(u) : DM.unit(c.g, u, c.t); u._r = r; }]);
    items.sort((a, b) => a[0] - b[0]);
    for (const [, f] of items) f();
  }

  // ------------------------------------------------------------------ the page
  let cards = [];
  const el = (tag, cls, txt, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
  function buttons(parent, list, cur, set) {
    const row = el("div", "seg", null, parent);
    for (const [val, label] of list) {
      const b = el("button", val === cur() ? "on" : "", label, row);
      b.onclick = () => { set(val); for (const x of row.children) x.classList.toggle("on", x === b); };
    }
    return row;
  }
  function build() {
    const top = document.getElementById("top"), main = document.getElementById("cards");
    const bar = document.getElementById("bar");
    top.innerHTML = ""; main.innerHTML = ""; bar.innerHTML = "";
    const topic = topicOf(state.topic);
    buttons(el("div", "row tabs", null, top), topics.map((t) => [t.id, t.tab]), () => state.topic, (v) => { state.topic = v; const tp = topicOf(v); state.v = tp.start != null ? tp.start : 0; if (tp.kind === "lighting") state.tod = 1; build(); });
    const ctl = el("div", "row", null, bar);
    const play = el("button", "play", state.playing ? "Pause" : "Play", ctl);
    play.onclick = () => { state.playing = !state.playing; play.textContent = state.playing ? "Pause" : "Play"; };
    const sl = el("input", "slider", null, ctl); sl.type = "range"; sl.min = 0; sl.max = 1000;
    const lab = el("span", "val", "", ctl);
    const sv = () => topic.kind === "lighting" ? state.tod : state.v;
    sl.value = Math.round(sv() * 1000);
    sl.oninput = () => { state.playing = false; play.textContent = "Play"; const v = sl.value / 1000; if (topic.kind === "lighting") state.tod = v; else state.v = topic.range ? clamp(v, topic.range[0], topic.range[1]) : v; };
    state.sync = () => { if (document.activeElement !== sl) sl.value = Math.round(sv() * 1000); lab.textContent = topic.label(sv()); };
    const r2 = el("div", "row small", null, top);
    el("span", "lbl", "Ground", r2); buttons(r2, THEMES, () => state.theme, (v) => { state.theme = v; });
    if (topic.kind !== "lighting") { const r3 = el("div", "row small", null, top); el("span", "lbl", "Time", r3); buttons(r3, TODS, () => state.tod, (v) => { state.tod = v; }); }
    else { const r3 = el("div", "row small", null, top); el("span", "lbl", "Time", r3); buttons(r3, TODS, () => -1, (v) => { state.tod = v; state.playing = false; play.textContent = "Play"; }); el("span", "lbl", "Lights", r3); buttons(r3, [[true, "On"], [false, "Off"]], () => state.lights, (v) => { state.lights = v; for (const c of cards) { c.on = v; if (c.btn) c.btn.textContent = "Lighting: " + (v ? "on" : "off"); } }); }
    if (topic.factions) { const r4 = el("div", "row small", null, top); el("span", "lbl", "Faction", r4); buttons(r4, [["concord", "Brass Concord"], ["court", "Verdant Court"]], () => state.faction, (v) => { state.faction = v; for (const c of cards) c.slots.clear(); }); }
    const intro = el("div", "intro", null, main); intro.innerHTML = topic.intro;
    cards = [];
    const W = Math.min(main.clientWidth || 360, 760), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { for (const e of es) { const c = cards.find((k) => k.cv === e.target); if (c) c.visible = e.isIntersecting; } }) : null;
    for (const opt of topic.options) {
      if (opt.hide) continue;
      const box = el("div", "card" + (opt.current ? " cur" : ""), null, main);
      const h = el("div", "head", null, box);
      el("span", "tag", opt.tag || opt.id.toUpperCase(), h); el("span", "name", opt.name, h);
      el("div", "idea", opt.idea, box);
      const sc = topic.scene(state), cv = el("canvas", null, null, box);
      const Z = W / sc.vw * dpr;
      cv.width = Math.round(sc.vw * Z); cv.height = Math.round(sc.vh * Z); cv.style.width = "100%";
      const card = new Card(topic, opt, cv); card.size(Z); cards.push(card);
      if (topic.kind === "lighting" && !opt.off) { const b = el("button", "toggle", "Lighting: on", box); card.btn = b; b.onclick = () => { card.on = !card.on; b.textContent = "Lighting: " + (card.on ? "on" : "off"); }; }
      const ft = el("div", "cost", null, box); ft.innerHTML = opt.cost;
      if (io) io.observe(cv);
    }
    if (topic.outro) { const o = el("div", "intro", null, main); o.innerHTML = topic.outro; }
  }
  let last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    const topic = topicOf(state.topic); if (!topic) return;
    state.t += dt;
    if (state.playing) {
      if (topic.kind === "lighting") { state.cyc = ((state.cyc || 0) + dt / 20) % 1; state.tod = 0.5 - 0.5 * Math.cos(state.cyc * Math.PI * 2); }
      else {
        const L = topic.loop, total = L.dur + L.hold;
        state.ph = ((state.ph == null ? 0 : state.ph) + dt) % total;
        const u = Math.min(1, state.ph / L.dur);
        state.v = L.from + (L.to - L.from) * u;
      }
    }
    if (state.sync) state.sync();
    for (const c of cards) if (c.visible) c.frame(state.v, state.t, dt);
  }

  // ------------------------------------------------------------------ sheets (screenshots) and frame cost
  // render options of a topic at the topic's sheet frames into one canvas: a row per option, a column per frame;
  // returns a PNG data URL. frames: [{ v, tod, on, theme, label, warm }]
  function sheet(topicId, optIds, o) {
    o = o || {};
    const topic = topicOf(topicId), opts = optIds ? topic.options.filter((x) => optIds.includes(x.id)) : topic.options.filter((x) => !x.hide);
    const frames = o.frames || topic.sheet, Z = o.z || 2, st = Object.assign({}, state, o.state || {});
    const sc = topic.scene(st), fw = Math.round(sc.vw * Z), fh = Math.round(sc.vh * Z), pad = 8, head = 34, rowH = fh + 38;
    const out = DM.canvas(pad + frames.length * (fw + pad), head + opts.length * rowH + pad), og = out.getContext("2d");
    og.fillStyle = "#211e1a"; og.fillRect(0, 0, out.width, out.height);
    og.font = "bold 20px sans-serif"; og.fillStyle = "#f4e6c0"; og.fillText(o.title || topic.title, pad, 24);
    opts.forEach((opt, r) => {
      const y = head + r * rowH;
      og.font = "bold 17px sans-serif"; og.fillStyle = "#ffd890"; og.fillText((opt.tag || opt.id.toUpperCase()) + "  " + opt.name, pad, y + 20);
      frames.forEach((f, i) => {
        const cv = DM.canvas(fw, fh), card = new Card(topic, opt, cv); card.size(Z);
        const fs = Object.assign({}, st, f.state || {});
        const warm = f.warm != null ? f.warm : topic.warm || 2.5, dt = 1 / 30, steps = Math.round(warm / dt);
        const t0 = (f.t != null ? f.t : 10) - warm;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps, v = f.v == null ? 0 : f.ramp ? f.v - f.ramp * (1 - u) : f.v;
          const opt2 = { tod: f.tod != null ? f.tod : fs.tod, theme: f.theme || fs.theme, on: f.on != null ? f.on : true, faction: fs.faction };
          if (s === steps || s % 3 === 0 || true) card.frame(Math.max(topic.kind === "lighting" ? 0 : -1, v), t0 + s * dt, dt, opt2);
        }
        og.drawImage(cv, pad + i * (fw + pad), y + 28);
        og.font = "15px sans-serif"; og.fillStyle = "rgba(0,0,0,.55)"; const lw = og.measureText(f.label).width;
        og.fillRect(pad + i * (fw + pad) + 4, y + 32, lw + 10, 21); og.fillStyle = "#fff"; og.fillText(f.label, pad + i * (fw + pad) + 9, y + 48);
      });
    });
    return out.toDataURL("image/png");
  }
  // frame cost: the topic's busy scene drawn n times per option at zoom 1 (a desktop view); ms per frame, and the
  // extra over the topic's baseline option
  function bench(topicId, n, o) {
    o = o || {};
    const topic = topicOf(topicId), res = {};
    for (const opt of topic.options) {
      const sc = topic.busy(Object.assign({}, state, o.state || {})), cv = DM.canvas(sc.vw, sc.vh), card = new Card(Object.assign({}, topic, { scene: () => sc }), opt, cv);
      card.size(o.z || 1);
      const fo = Object.assign({ tod: o.tod != null ? o.tod : 1, theme: "temperate", on: true }, o.frame || {});
      for (let i = 0; i < 20; i++) card.frame(o.v != null ? o.v : 0.4, 5 + i / 30, 1 / 30, fo);      // warm up (sprites, smoke)
      const t0 = performance.now();
      for (let i = 0; i < (n || 60); i++) card.frame(o.v != null ? o.v : 0.4, 6 + i / 30, 1 / 30, fo);
      cv.getContext("2d").getImageData(0, 0, 1, 1);
      res[opt.id] = +((performance.now() - t0) / (n || 60)).toFixed(2);
    }
    const base = res[topic.baseline];
    const extra = {}; for (const k in res) extra[k] = +(res[k] - base).toFixed(2);
    return { ms: res, extra, baseline: topic.baseline };
  }

  window.addEventListener("load", () => {
    build();
    if (!Q.has("nolive")) requestAnimationFrame(loop);
    let rw = window.innerWidth;
    window.addEventListener("resize", () => { if (Math.abs(window.innerWidth - rw) > 40) { rw = window.innerWidth; build(); } });
  });
  return { topics, topic: (d) => topics.push(d), state, world, sheet, bench, Card, build };
})();
