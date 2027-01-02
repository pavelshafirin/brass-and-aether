// Brass & Aether: the console along the bottom of the in-game screen and the instrument bar at the top.
//
// The bottom of the screen is a slender console per faction: the minimap in a fine frame on the left, the command card
// in a framed housing on the right, and between them a deck, a thin rail over a calm dark panel that carries the
// group tabs and the selection. Nothing painted ever lies over the panels' content; the content sits on the panels.
//
// The pieces are real 3D models (dev/hud3d_scene.js: the game's parts and light, a straight-on camera) rendered by
// dev/hud3d.js --pack to hud/*.webp at 1x (1.08 px per u) and 2x, and laid out here on canvases under #ui:
// * Brass Concord: blackened riveted iron edged with a fine brass bead, a brass bezel round the chart, a small rosette
//   with a blued screw at each corner, oxblood leather and dark enamel behind the panels, a red pilot lamp.
// * Verdant Court: slender greenwood mouldings with a silvered vine weaving along them, young leaves and thorns, moss
//   where the rail meets the frames, moonstones glowing in the Court's green-teal at the corners, deep forest-green
//   panels. A few motes of the same light drift along the rail (a small canvas; none under prefers-reduced-motion).
// When nothing is selected the deck slides down until only its rail and the group tabs show (setState({ empty })),
// and the play field gets the room; the selection panel (#centre) moves with it through the #hud.compact rule.
//
// Units: the HUD is laid out in "u" (one CSS pixel of #ui before its --k scale). The canvases are drawn at
// s = UIK x devicePixelRatio device pixels per u and placed on whole device pixels. The layout this assumes is in
// style.css (#mmWrap, #groups, #selinfo, #cmdcard, #topbar paddings, all marked "hud:") and in hud3d_scene.js
// (layout, barLayout, PIECES, LAMP): keep the three in step.
"use strict";
const HUDFRAME = (() => {
  const IM = {
    H: 224, top: -24,                                    // the console sheet's height and its top (u, above #hud)
    left: { sx: 0, w: 222 },                             // the minimap's frame, laid at x 0
    right: { sx: 222, w: 360 },                          // the command housing, laid against the right edge
    deck: { sx: 582, w: 212, step: 200, fade: 12, x1: 306 },   // a period of the deck; it ends x1 u from the right edge
    crest: { sx: 794, w: 100 },                           // the crest laid at the middle of the deck's rail
    panel: { x0: 202, y0: 25, dx1: 320 },                // the deck's panel: from x0 to dx1 u before the right edge
    card: { dx0: 313, y0: 17, key: 52, gap: 8, pad: [16, 22] },   // the command housing's panel and its key grid
    compact: 143,                                        // how far the deck drops when nothing is selected (u)
    lamp: { dx: 323.5, y0: 5.5, w: 14 },                 // the idle lamp: from the right edge, from #hud's top, its size
    bar: { gx: 64, gy: 7, w: 660, h: 56, top: -8 },      // the bar: its first counter's corner, its size, its top
    dial: { x0: 18, y0: 5, w: 32 },                      // the supply dial / moonstone (bar u)
    sprites: { lamp1: 14, dial0: 28, dial1: 60 },        // x (u) in the sprite strip: the lit lamp, the dial low and in the red
    rail: { y: 20.5 }, sep: 55.5,                        // the deck's rail and the line under the tabs (u)
    stones: [[5.5, 7.5, 18], [194.5, 7.5, 18], [194.5, 196.5, 9], [5.5, 196.5, 9]],   // the Court's moonstones: x, y, halo (u)
  };
  const imgs = {};          // "<what>_<fac>@<1|2>" -> { img, ok, bad }
  function img(what, f, sc) {
    const k = what + "_" + f + "@" + sc;
    if (!imgs[k]) {
      const e = { img: new Image(), ok: false, bad: false };
      e.img.onload = () => { e.ok = true; for (const fr of frames) fr.key = ""; schedule(); };
      e.img.onerror = () => { e.bad = true; for (const fr of frames) fr.key = ""; schedule(); };
      e.img.src = "hud/" + k + (what === "sprites" ? ".png" : ".webp");
      imgs[k] = e;
    }
    return imgs[k];
  }
  // the image set for a scale (device px per u): 1x up to 1.25, 2x above
  const scaleOf = (s) => (s > 1.25 ? 2 : 1);

  // ---------------------------------------------------------------- the canvases
  let fac = null, layer = null;
  const state = { idle: false, capped: false, empty: false };
  const marks = {};          // the lit lamp and the supply dial: small canvases over the big ones
  const frames = [];         // { id, cv, key, org }: the deck (under), the console's two housings, the bar
  let motes = null;          // the Court's drifting motes
  const still = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function ensure() {
    if (layer) return;
    const game = document.getElementById("game"), ui = document.getElementById("ui");
    layer = document.createElement("div"); layer.id = "hudFrames";
    game.insertBefore(layer, ui);
    for (const id of ["deck", "console", "bar"]) {
      const cv = document.createElement("canvas");
      cv.className = "hudFrame" + (id === "deck" ? " hudDeck" : ""); cv.setAttribute("aria-hidden", "true"); cv.style.display = "none";
      layer.appendChild(cv);
      frames.push({ id, cv, key: "" });
    }
    if (window.ResizeObserver) for (const id of ["hud", "mmWrap", "selinfo", "cmdcard", "topbar"]) { const el = document.getElementById(id); if (el) new ResizeObserver(() => schedule()).observe(el); }
    addEventListener("resize", schedule);
    if (still.addEventListener) still.addEventListener("change", schedule);
  }
  let queued = false;
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; update(); }); }

  function update() {
    if (!fac || !layer) return;
    const dpr = window.devicePixelRatio || 1, k = (typeof UIK !== "undefined" ? UIK : 1), s = k * dpr, sc = scaleOf(s);
    const hidden = document.getElementById("game").classList.contains("hidden");
    for (const f of frames) {
      const el = document.getElementById(f.id === "bar" ? "topbar" : "hud"), r = el.getBoundingClientRect();
      if (hidden || r.width < 2 || r.height < 2) { f.cv.style.display = "none"; f.key = ""; continue; }
      const I = img(f.id === "bar" ? "bar" : "console", fac, sc);
      if (I.ok) paint(f, I.img, sc, r, k, dpr, s);
      else if (I.bad) plain(f, r, k, dpr, s);       // (no pictures: plain thin frames, so the HUD still reads)
    }
    marksPaint(sc, k, dpr);
    compact();
    motesRun();
  }
  // a canvas sized and placed over device pixels [L, R) x [T, B)
  function place(f, L, T, R, B, dpr) {
    const cv = f.cv, st = cv.style;
    cv.width = R - L; cv.height = B - T;
    st.display = ""; st.left = L / dpr + "px"; st.top = T / dpr + "px"; st.width = (R - L) / dpr + "px"; st.height = (B - T) / dpr + "px";
    const x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; return x;
  }
  // draw sheet piece [sx, sx + w) (u) at console x dx (u), its first `fade` u faded in over what is there
  function piece(x, sheet, si, sx, w, dx, fade, P) {
    const { s, ox, oy } = P, pw = Math.round(w * s), ph = Math.round(IM.H * s), dxp = Math.round(ox + dx * s), dyp = Math.round(oy + IM.top * s);
    if (!fade) { x.drawImage(sheet, sx * si, 0, w * si, IM.H * si, dxp, dyp, pw, ph); return; }
    const t = document.createElement("canvas"); t.width = pw; t.height = ph;
    const c = t.getContext("2d");
    c.drawImage(sheet, sx * si, 0, w * si, IM.H * si, 0, 0, pw, ph);
    // (destination-in clears whatever the fill does not cover, so the ramp runs the whole width, opaque after the fade)
    const g = c.createLinearGradient(0, 0, pw, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(Math.min(1, fade * s / pw), "#000"); g.addColorStop(1, "#000");
    c.globalCompositeOperation = "destination-in"; c.fillStyle = g; c.fillRect(0, 0, pw, ph);
    x.drawImage(t, dxp, dyp);
  }
  function paint(f, im, sc, r, k, dpr, s) {
    const si = sc * 1.08, Wu = r.width / k;
    let L, T, R, B, key, draw;
    if (f.id !== "bar") {
      L = 0; R = Math.ceil(innerWidth * dpr); B = Math.ceil(innerHeight * dpr); T = Math.max(0, Math.floor((r.top + (IM.top - 6) * k) * dpr));
      key = [f.id, fac, sc, s.toFixed(4), T, R, B, Math.round(Wu * 4), Math.round(r.left * 4)].join(",");
      draw = (x) => {
        const P = { s, ox: r.left * dpr - L, oy: r.top * dpr - T };
        // a soft shade round every piece, so it sits on the game view
        x.shadowColor = "rgba(0,0,0,.55)"; x.shadowBlur = 5 * s; x.shadowOffsetX = 1 * s; x.shadowOffsetY = 1.5 * s;
        if (f.id === "deck") {
          // the deck repeats every period, from under the minimap's frame to under the command housing (and no further,
          // or its leaves would show over the housing's top)
          // (laid on a canvas of its own first, so the shade goes round the whole deck and not round each period)
          const D = IM.deck, end = Wu - D.x1, t = document.createElement("canvas"); t.width = R - L; t.height = B - T;
          const c = t.getContext("2d"); c.imageSmoothingQuality = "high";
          for (let px = 0; px < end; px += D.step) piece(c, im, si, D.sx, Math.min(D.w, end + 8 - px), px, px ? D.fade : 0, P);
          const mid = (IM.panel.x0 + Wu - IM.panel.dx1) / 2;
          piece(c, im, si, IM.crest.sx, IM.crest.w, mid - IM.crest.w / 2, 0, P);
          c.globalCompositeOperation = "destination-in"; c.fillRect(0, 0, Math.round(P.ox + (Wu - 314) * s), B - T);
          x.drawImage(t, 0, 0);
          x.shadowColor = "transparent";
          dress(x, P, IM.panel.x0, IM.panel.y0, Wu - IM.panel.dx1, 200 + 4, true);
          if (fac === "court") halos(x, P, [[mid, IM.rail.y - 3, 16]]);
          // (the Court's dewdrops on the line under the tabs give a little light round them)
          if (fac === "court") halos(x, P, [...Array(Math.ceil(Wu / D.step)).keys()].map((n) => [100 + n * D.step, IM.sep, 6]).filter(([u]) => u > 200 && u < Wu - 330));
          x.shadowColor = "transparent";
        } else {
          piece(x, im, si, IM.left.sx, IM.left.w, 0, 0, P);
          piece(x, im, si, IM.right.sx, IM.right.w, Wu - IM.right.w, 0, P);
          // (nothing of the frame over the chart: its rounded corners would hide the map's corners)
          const m = document.getElementById("minimap").getBoundingClientRect(), x0 = Math.ceil(m.left * dpr - L), y0 = Math.ceil(m.top * dpr - T);
          x.shadowColor = "transparent"; x.clearRect(x0, y0, Math.floor(m.right * dpr - L) - x0, Math.floor(m.bottom * dpr - T) - y0);
          // (the Court's moonstones at the chart's corners glow a little past themselves)
          if (fac === "court") halos(x, P, [...IM.stones, [Wu - 316.5, 12.5, 14]]);
          // the command housing's panel, and a faint socket for every key, so an empty card is not a blank board
          dress(x, P, Wu - IM.card.dx0, IM.card.y0, Wu + 2, 200 + 4, false);
          sockets(x, P, Wu);
        }
        f.org = { x: r.left, y: r.top, k, Wu };
      };
    } else {
      const g0 = [...document.querySelectorAll("#topbar .res, #topbar #menuBtn")].find((e) => e.offsetParent !== null);
      if (!g0) return;
      const q = g0.getBoundingClientRect(), x0 = q.left - IM.bar.gx * k, y0 = q.top - IM.bar.gy * k;
      L = Math.max(0, Math.floor(x0 * dpr)); T = 0; R = Math.ceil(innerWidth * dpr); B = Math.ceil((y0 + (IM.bar.top + IM.bar.h + 6) * k) * dpr);
      key = ["bar", fac, sc, s.toFixed(4), L, R, B, Math.round(x0 * 4), Math.round(y0 * 4)].join(",");
      draw = (x) => {
        x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 5 * s; x.shadowOffsetY = 1.5 * s;
        x.drawImage(im, 0, 0, im.width, im.height, Math.round(x0 * dpr - L), Math.round((y0 + IM.bar.top * k) * dpr - T), Math.round(IM.bar.w * s), Math.round(IM.bar.h * s));
        f.org = { x: x0, y: y0, k };
      };
    }
    if (key === f.key) return;
    f.key = key; f.img = true;
    draw(place(f, L, T, R, B, dpr));
  }
  // soft light round the Court's stones: [x, y, r] in console u
  function halos(x, P, list) {
    const sp = glow(), { s, ox, oy } = P;
    x.save(); x.globalCompositeOperation = "lighter"; x.globalAlpha = 0.5;
    for (const [u, v, r] of list) x.drawImage(sp, ox + (u - r) * s, oy + (v - r) * s, 2 * r * s, 2 * r * s);
    x.restore();
  }
  // A panel's dressing over the rendered back, in [x0, x1) x [y0, y1) (console u): a gentle vignette; on the Court's
  // a deeper green-black, a faint pattern of leaf veins and a soft teal light rising from the bottom edge; on the
  // Concord's a stitched line inside the frame. (Drawn here, where it can run the panel's whole width.)
  let veins = null;
  function veinTile(s) {
    if (veins && veins.s === s) return veins.c;
    const T = 220, c = document.createElement("canvas"); c.width = c.height = Math.round(T * s);
    const x = c.getContext("2d"); x.scale(s, s); x.lineCap = "round";
    let q = 7; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    // a few leaves' worth of veins, wrapped round the tile so it repeats without a seam
    for (let n = 0; n < 6; n++) {
      const cx = rnd() * T, cy = rnd() * T, a = rnd() * 6.28, L = 60 + rnd() * 70;
      for (const [ox, oy] of [[0, 0], [-T, 0], [T, 0], [0, -T], [0, T]]) {
        const bx = cx + ox, by = cy + oy, ex = bx + Math.cos(a) * L, ey = by + Math.sin(a) * L;
        x.strokeStyle = "rgba(150,235,195,.075)"; x.lineWidth = 1.1;
        x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo((bx + ex) / 2 + Math.sin(a) * 8, (by + ey) / 2 - Math.cos(a) * 8, ex, ey); x.stroke();
        x.lineWidth = 0.6; x.strokeStyle = "rgba(150,235,195,.05)";
        for (let k = 1; k < 7; k++) {
          const t = k / 7, px = bx + (ex - bx) * t, py = by + (ey - by) * t, sl = (1 - t) * 22 + 6;
          for (const sd of [-1, 1]) { const b = a + sd * 0.8; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(b) * sl * 0.6, py + Math.sin(b) * sl * 0.6, px + Math.cos(a + sd * 0.45) * sl, py + Math.sin(a + sd * 0.45) * sl); x.stroke(); }
        }
      }
    }
    veins = { s, c }; return c;
  }
  function dress(x, P, x0, y0, x1, y1, deck) {
    const { s, ox, oy } = P, X = (u) => ox + u * s, Y = (v) => oy + v * s, w = (x1 - x0) * s, h = (y1 - y0) * s;
    if (w <= 0) return;
    x.save(); x.beginPath(); x.rect(X(x0), Y(y0), w, h); x.clip();
    if (fac === "court") {
      x.fillStyle = "rgba(1,7,4,.5)"; x.fillRect(X(x0), Y(y0), w, h);
      const pat = x.createPattern(veinTile(s), "repeat"); pat.setTransform(new DOMMatrix().translate(ox, oy));
      x.fillStyle = pat; x.fillRect(X(x0), Y(y0), w, h);
      const g = x.createLinearGradient(0, Y(200), 0, Y(200 - 70)); g.addColorStop(0, "rgba(70,230,175,.16)"); g.addColorStop(1, "rgba(70,230,175,0)");
      x.fillStyle = g; x.fillRect(X(x0), Y(y0), w, h);
    } else {
      // the stitching: a dark hole line under a pale thread, 6 u inside the frame
      const run = (sx, sy, ex, ey) => { for (const [c, d] of [["rgba(0,0,0,.7)", 0.6], ["rgba(226,192,128,.8)", 0]]) { x.strokeStyle = c; x.lineWidth = 1.3 * s; x.setLineDash([3.2 * s, 2.2 * s]); x.beginPath(); x.moveTo(X(sx) + d * s, Y(sy) + d * s); x.lineTo(X(ex) + d * s, Y(ey) + d * s); x.stroke(); } };
      const i = 6.5;
      if (deck) { run(x0 + i, y0 + i, x1 - i, y0 + i); run(x0 + i, y0 + i, x0 + i, y1); run(x1 - i, y0 + i, x1 - i, y1); }
      else { run(x0 + i, y0 + i, x1, y0 + i); run(x0 + i, y0 + i, x0 + i, y1); }
      x.setLineDash([]);
      // a little of the lamps' warmth on the leather from above
      const g = x.createLinearGradient(0, Y(y0), 0, Y(y0 + 60)); g.addColorStop(0, "rgba(255,190,110,.07)"); g.addColorStop(1, "rgba(255,190,110,0)");
      x.fillStyle = g; x.fillRect(X(x0), Y(y0), w, h);
    }
    // the vignette: every edge a shade darker
    const e = 26 * s;
    for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of [[X(x0), 0, X(x0) + e, 0, X(x0), Y(y0), e, h], [X(x1), 0, X(x1) - e, 0, X(x1) - e, Y(y0), e, h], [0, Y(y0), 0, Y(y0) + e, X(x0), Y(y0), w, e], [0, Y(200), 0, Y(200) - e, X(x0), Y(200) - e, w, e]]) {
      const g = x.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, "rgba(0,0,0,.38)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(rx, ry, rw, rh);
    }
    x.restore();
  }
  // a faint socket for each of the command card's keys (the keys stand over them)
  function sockets(x, P, Wu) {
    const { s, ox, oy } = P, C = IM.card, court = fac === "court", r = court ? [11 * s, 5 * s, 11 * s, 5 * s] : 6 * s;
    x.save();
    for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
      const u = Wu - 320 + C.pad[0] + col * (C.key + C.gap), v = C.pad[1] + row * (C.key + C.gap), px = ox + u * s, py = oy + v * s, k = C.key * s;
      x.beginPath(); x.roundRect(px, py, k, k, r); x.fillStyle = "rgba(0,0,0,.32)"; x.fill();
      x.save(); x.clip();
      x.lineWidth = 3 * s; x.strokeStyle = "rgba(0,0,0,.45)"; x.beginPath(); x.roundRect(px - 1 * s, py - 1 * s, k + 1 * s, k + 1 * s, r); x.stroke();
      x.restore();
      x.lineWidth = 1 * s; x.strokeStyle = court ? "rgba(170,255,220,.09)" : "rgba(255,214,150,.09)"; x.beginPath(); x.roundRect(px + 0.5 * s, py + 0.5 * s, k - 1 * s, k - 1 * s, r); x.stroke();
    }
    x.restore();
  }
  // the fallback when the pictures cannot be had: a thin rail and dark panels in the faction's colours
  function plain(f, r, k, dpr, s) {
    const key = ["p", f.id, fac, s.toFixed(4), Math.round(r.left), Math.round(r.top), Math.round(r.width)].join(",");
    if (key === f.key) return;
    f.key = key; f.img = false;
    const L = Math.floor(r.left * dpr), T = Math.floor(r.top * dpr), x = place(f, L, T, Math.ceil(r.right * dpr), Math.ceil(r.bottom * dpr), dpr);
    const court = fac === "court", back = court ? "#0d1812" : "#1c1210", line = court ? "#8fb27a" : "#c9a050", Wu = r.width / k;
    x.scale(s, s);
    if (f.id === "bar") { x.fillStyle = back; x.fillRect(0, 0, Wu, r.height / k); x.fillStyle = line; x.fillRect(0, r.height / k - 2, Wu, 1.5); return; }
    const rect = (x0, y0, x1, y1) => { x.fillStyle = back; x.fillRect(x0, y0, x1 - x0, y1 - y0); x.strokeStyle = line; x.lineWidth = 1.5; x.strokeRect(x0 + 0.75, y0 + 0.75, x1 - x0 - 1.5, y1 - y0); };
    if (f.id === "deck") rect(190, 16, Wu - 310, 220); else { rect(0, 2, 202, 220); rect(Wu - 320, 8, Wu + 4, 220); }
  }
  // the lit idle lamp and the supply dial over the pictures, switched by setState (sprites_<fac>@n.png)
  function marksPaint(sc, k, dpr) {
    if (!layer || !fac) return;
    const S = img("sprites", fac, sc), con = frames[1], bar = frames[2];
    for (const id of ["lamp", "dial"]) {
      let m = marks[id];
      if (!m) { m = marks[id] = document.createElement("canvas"); m.className = "hudFrame"; m.setAttribute("aria-hidden", "true"); layer.appendChild(m); }
      const fr = id === "lamp" ? con : bar, on = id === "lamp" ? state.idle : true;
      if (!S.ok || !fr.img || !fr.org || fr.cv.style.display === "none" || !on) { m.style.display = "none"; continue; }
      const si = sc * 1.08, o = fr.org, sx = id === "lamp" ? IM.sprites.lamp1 : state.capped ? IM.sprites.dial1 : IM.sprites.dial0;
      const w = id === "lamp" ? IM.lamp.w : IM.dial.w, ux = id === "lamp" ? o.Wu - IM.lamp.dx : IM.dial.x0, uy = id === "lamp" ? IM.lamp.y0 : IM.dial.y0;
      const px = Math.round(w * k * dpr);
      if (m.width !== px) { m.width = m.height = px; }
      const x = m.getContext("2d"); x.clearRect(0, 0, px, px); x.drawImage(S.img, sx * si, 0, w * si, w * si, 0, 0, px, px);
      Object.assign(m.style, { display: "", left: o.x + ux * k + "px", top: o.y + uy * k + "px", width: px / dpr + "px", height: px / dpr + "px" });
    }
  }
  // compact: the deck (and the motes on its rail) drop by IM.compact u; #hud.compact moves the selection with them
  function compact() {
    const hud = document.getElementById("hud"), on = state.empty, k = typeof UIK !== "undefined" ? UIK : 1;
    if (hud) hud.classList.toggle("compact", on);
    const tf = on ? `translateY(${(IM.compact * k).toFixed(2)}px)` : "";
    frames[0].cv.style.transform = tf;
    if (motes) motes.cv.style.transform = tf;
  }

  // ---------------------------------------------------------------- the Court's motes
  // A handful of soft lights drifting along the deck's rail: one small canvas over it, drawn about 30 times a second
  // while the Court's console shows, never under prefers-reduced-motion.
  let glowSprite = null;
  function glow() {
    if (glowSprite) return glowSprite;
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(230,255,244,1)"); g.addColorStop(0.18, "rgba(150,255,214,.75)"); g.addColorStop(0.5, "rgba(90,240,190,.22)"); g.addColorStop(1, "rgba(60,220,170,0)");
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); return (glowSprite = c);
  }
  function motesRun() {
    const want = fac === "court" && !still.matches && frames[0].img && frames[0].cv.style.display !== "none";
    if (!want) { if (motes) { cancelAnimationFrame(motes.raf); motes.cv.remove(); motes = null; } return; }
    if (!motes) {
      const cv = document.createElement("canvas"); cv.className = "hudFrame hudDeck"; cv.setAttribute("aria-hidden", "true");
      layer.insertBefore(cv, frames[1].cv);
      motes = { cv, raf: 0, last: 0, list: [], key: "" };
      for (let i = 0; i < 16; i++) motes.list.push({ x: Math.random(), y: Math.random(), v: 0.006 + Math.random() * 0.012, ph: Math.random() * 6.28, life: Math.random() });
      const tick = (t) => {
        motes.raf = requestAnimationFrame(tick);
        if (t - motes.last < 33 || document.hidden) return;
        const dt = Math.min(0.1, (t - (motes.last || t)) / 1000); motes.last = t;
        motesDraw(dt, t / 1000);
      };
      motes.raf = requestAnimationFrame(tick);
    }
    // over the rail, from the minimap's frame to the command housing, 44 u tall
    const o = frames[0].org, dpr = window.devicePixelRatio || 1;
    if (!o) return;
    const k = o.k, x0 = o.x + 196 * k, w = (o.Wu - 196 - 322) * k, y0 = o.y + (IM.rail.y - 26) * k, h = 44 * k;
    const key = [x0, w, y0, h, dpr].map((v) => v.toFixed(1)).join(",");
    if (key !== motes.key) {
      motes.key = key; motes.k = k; motes.dpr = dpr;
      motes.cv.width = Math.round(w * dpr); motes.cv.height = Math.round(h * dpr);
      Object.assign(motes.cv.style, { left: x0 + "px", top: y0 + "px", width: w + "px", height: h + "px" });
    }
  }
  function motesDraw(dt, t) {
    const c = motes.cv, x = c.getContext("2d"), W = c.width, H = c.height, u = motes.k * motes.dpr, sp = glow();
    x.clearRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    for (const m of motes.list) {
      // each drifts along the rail and a little up and down, fades in and out over its life, and is born again
      m.x += m.v * dt * 1.3; m.life += dt / (6 + m.v * 300);
      if (m.life > 1 || m.x > 1.02) { m.x = Math.random(); m.y = Math.random(); m.life = 0; m.v = 0.006 + Math.random() * 0.012; }
      const a = Math.sin(Math.PI * m.life), px = m.x * W, py = H * (0.18 + 0.5 * m.y) + Math.sin(t * 0.9 + m.ph) * 3 * u, r = (2.6 + 2 * a) * u;
      x.globalAlpha = 0.8 * a * a;
      x.drawImage(sp, px - r * 2, py - r * 2, r * 4, r * 4);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  }

  function setState(o) {
    let ch = false;
    for (const k in o) if (k in state && state[k] !== !!o[k]) { state[k] = !!o[k]; ch = true; }
    if (ch && fac) { const dpr = window.devicePixelRatio || 1, k = typeof UIK !== "undefined" ? UIK : 1; marksPaint(scaleOf(k * dpr), k, dpr); compact(); }
  }
  function setFaction(f) {
    ensure();
    if (f !== fac) { fac = f; for (const fr of frames) fr.key = ""; }
    schedule();
  }
  return { setFaction, setState, update: schedule, get images() { return frames.map((f) => !!f.img); }, get frames() { return frames; }, get busy() { return false; }, get state() { return state; } };
})();
