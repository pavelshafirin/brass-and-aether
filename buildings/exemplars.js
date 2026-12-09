// Brass & Aether, building proposal: the two exemplars that set the bar for each faction.
// Each building is authored at its native footprint (size x 32 px) and scaled to s.
"use strict";
(() => {
  const K = B2, { TAU, OUT } = K;

  // ===================================== Town Hall (Concord, 4x4) =====================================
  // A steam-age civic hall: brick wings under slate, a stone pavilion with a cast-iron portico, a clock tower whose
  // glass face shows the gear train behind it, a verdigris dome, riveted copper boilers on the roofs feeding the
  // tower through flanged pipes, and two banded smokestacks.
  const HALL = {
    N: 128,
    stacks: [[18, -6], [110, -6]],                   // smokestack mouths (for smoke)
    clock: [64, 26, 9.5],                            // clock face centre and radius
    gear: [9, 92, 7.5],                              // the exposed flywheel on the west wing
  };
  function hallBody(g, col, s) {
    const N = HALL.N; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.38), brass = "#c99a4a", iron = "#3e3a36";
    K.yardConcord(g, N, col);
    // coal heap and crates in the yard corners
    heap(g, 108, 120, 9, 4, "#1c1a18", "#3c3632");
    crate(g, 12, 118, 7, 5); crate(g, 17, 121, 6, 4); barrel(g, 25, 121, 3, 5);
    // cast shadows (the whole mass, the tower, the stacks)
    K.castBox(g, 8, 34, 112, 110, 34, 0.3);
    K.castBox(g, 52, 10, 24, 74, 80, 0.22);
    // ---- smokestacks at the back corners: brick, iron bands, flared iron crowns ----
    for (const [x] of HALL.stacks) {
      K.cylinder(g, x, 44, 5.2, 50, "brick", { scale: 0.55, cap: "#1b1714" });
      for (const y of [6, 16, 26, 36]) bandRing(g, x, y, 5.4, iron);
      K.cylinder(g, x, -2, 6.4, 4, "iron", { scale: 0.5, cap: "#0c0a09" });
      K.ellipse(g, x, -6, 4.2, 1.6, "#060505");
    }
    // ---- the rear gallery: an iron-and-glass barrel vault over the assembly room, on a brick base ----
    K.wall(g, 22, 30, 84, 40, "brick", { scale: 0.6 });
    K.glassVault(g, 22, 8, 84, 30, 6, { ribs: 14 });
    for (const x of [22, 106]) { K.rrect(g, x - 2.5, 6, 5, 34, 1, "#3a3430", OUT, 0.7); K.circle(g, x, 6, 2.6, "#c99a4a", OUT, 0.6); }   // iron end piers with brass finials
    // ---- wings: brick, ashlar quoins and string courses, slate hip roofs ----
    for (const [x0, x1] of [[8, 50], [78, 120]]) {
      K.hip(g, x0, 34, x1 - x0, 76, 9, "slate", { tint: team, scale: 0.8, ridgeCol: "#2a2622" });
      K.wall(g, x0, 76, x1 - x0, 110, "brick", { scale: 0.7 });
      quoinsV(g, x0, 76, 110); quoinsV(g, x1 - 4, 76, 110);
      K.moulding(g, x0 - 1, 74.5, x1 - x0 + 2, 3, "#d8ccb0");         // cornice
      K.moulding(g, x0, 92, x1 - x0, 2, "#cfc2a4");                    // string course
      K.winRow(g, x0 + 4, 79, x1 - x0 - 8, 3, 5.5, 10, { arched: true, lintel: "#d8ccb0" });
      K.winRow(g, x0 + 4, 96, x1 - x0 - 8, 3, 5.5, 11, { arched: true });
      K.moulding(g, x0 - 1, 106, x1 - x0 + 2, 4, "#a89c84");           // plinth
      // brass cresting on the ridge
      for (let x = x0 + 12; x < x1 - 11; x += 3) K.line(g, x, 47.5, x, 44.5, brass, 0.8);
      K.line(g, x0 + 11, 44.8, x1 - 11, 44.8, brass, 0.8, "butt");
    }
    // roof boilers: riveted copper drums lying along each wing, a dome and a safety valve on top
    for (const [cx, flip] of [[29, 1], [99, -1]]) {
      drum(g, cx - 13, 50, 26, 7.5, "copper");
      K.dome(g, cx + flip * 6, 46.5, 3.2, 3.6, "#c9a050");
      K.line(g, cx - flip * 7, 46.5, cx - flip * 7, 41, "#5a4a3a", 1.4); K.circle(g, cx - flip * 7, 40.4, 1.6, "#d8b060", OUT, 0.5);
      K.gauge(g, cx, 53.5, 1.7);
      // pipe from the drum to the tower, with a valve wheel
      const tx = flip > 0 ? 52 : 76;
      K.pipe(g, cx + flip * 13, 52, tx, 52, 1.5, "#b07a3a", { flanges: 2 });
      valve(g, (cx + flip * 13 + tx) / 2, 52, 2.6);
    }
    // ---- clock tower, rising behind the pavilion ----
    const tx0 = 52, tx1 = 76;
    K.wall(g, tx0, 12, tx1 - tx0, 74, "brick", { scale: 0.6 });
    quoinsV(g, tx0, 12, 74); quoinsV(g, tx1 - 4, 12, 74);
    K.moulding(g, tx0 - 2, 9, tx1 - tx0 + 4, 3.5, "#d8ccb0");
    // the clock: brass bezel, glass over the gear train, numerals
    const [cx, cy, cr] = HALL.clock;
    K.circle(g, cx, cy, cr + 2.4, "#2a1e12");
    const bez = g.createLinearGradient(cx - cr, cy - cr, cx + cr, cy + cr); bez.addColorStop(0, "#ffe2a0"); bez.addColorStop(0.5, "#c99a4a"); bez.addColorStop(1, "#6a4a1c");
    K.circle(g, cx, cy, cr + 1.6, bez, OUT, 0.7);
    K.circle(g, cx, cy, cr, "#efe4c6");
    // gears seen through the dial's open centre
    K.circle(g, cx, cy, cr * 0.55, "#1d1610");
    gear(g, cx - 2, cy - 1.5, 3.6, 10, "#b8893c"); gear(g, cx + 2.6, cy + 2, 2.6, 8, "#8a6a2e"); gear(g, cx + 1.5, cy - 3.2, 1.8, 6, "#d8b060");
    const gl = g.createRadialGradient(cx - 3, cy - 3, 0, cx, cy, cr * 0.55); gl.addColorStop(0, "rgba(255,255,255,.35)"); gl.addColorStop(1, "rgba(255,255,255,0)"); K.circle(g, cx, cy, cr * 0.55, gl);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.line(g, cx + Math.cos(a) * cr * 0.7, cy + Math.sin(a) * cr * 0.7, cx + Math.cos(a) * cr * 0.92, cy + Math.sin(a) * cr * 0.92, "#2a2016", i % 3 ? 0.6 : 1.3, "butt"); }
    // belfry openings under the dome, louvred
    for (const x of [56, 65]) { K.win(g, x, 42, 6, 10, { arched: true, lit: false, frame: "#d8ccb0" }); for (let y = 47; y < 52; y += 1.6) K.line(g, x + 0.5, y, x + 5.5, y, "#5a4a3a", 0.6, "butt"); }
    // drum, dome and lantern
    K.cylinder(g, 64, 9, 11, 5, "ashlar", { scale: 0.5, cap: false });
    for (let i = -2; i <= 2; i++) K.line(g, 64 + i * 4.2, 4.5, 64 + i * 4.2, 9, "rgba(0,0,0,.3)", 0.6);
    K.dome(g, 64, 4, 12, 16, "copper", { ribs: 6, scale: 0.55 });
    K.cylinder(g, 64, -9, 3.2, 5, "#d8b060", { cap: "#a07830" });
    for (const x of [62, 64.6]) K.line(g, x, -13.2, x, -9.8, "#3a2a18", 0.6);
    K.cone(g, 64, -14, 3.6, 7, "copper", { scale: 0.4 });
    K.flagpole(g, 64, -20.5, 8);
    // ---- stone pavilion and portico ----
    K.wall(g, 44, 66, 40, 114, "ashlar", { scale: 0.7 });
    K.moulding(g, 42, 64, 44, 3.5, "#e2d8bc");
    // pediment with the Concord gear
    K.poly(g, [[46, 66], [64, 56], [82, 66]], "#e6dcc2", OUT, 0.8);
    K.poly(g, [[49, 65.2], [64, 58], [79, 65.2]], "rgba(0,0,0,.12)");
    gear(g, 64, 62.4, 3.4, 10, "#c99a4a"); K.circle(g, 64, 62.4, 1.3, col);
    K.line(g, 46, 66, 64, 56, "rgba(255,246,226,.6)", 0.8);
    // upper windows of the pavilion: a tall arched triplet
    K.win(g, 52, 71, 5.5, 12, { arched: true }); K.win(g, 61, 69, 6, 14, { arched: true }); K.win(g, 70.5, 71, 5.5, 12, { arched: true });
    K.moulding(g, 44, 86, 40, 2.6, "#e2d8bc");                        // entablature
    // the portico: steps, columns of cast iron with brass capitals, a glowing door
    K.rrect(g, 46, 112, 36, 3, 0.6, "#b0a690", OUT, 0.6); K.rrect(g, 43, 114.5, 42, 3, 0.6, "#9a907c", OUT, 0.6);
    K.door(g, 64, 112, 10, 20, { open: true, frame: "#c99a4a", steps: false });
    for (const x of [49, 56, 72, 79]) column(g, x, 89, 112, 2.2);
    // team banners between the outer columns
    K.banner(g, 50.5, 90, 4.6, 14, col, "gear"); K.banner(g, 73, 90, 4.6, 14, col, "gear");
    // ---- the flywheel on the west wing's end, and a pressure main down the wall ----
    const [gx, gy, gr] = HALL.gear;
    K.circle(g, gx + 1.2, gy + 1.4, gr + 1.2, "rgba(0,0,0,.3)");
    K.pipe(g, 4, 40, 4, 108, 1.4, "#9a6a34", { flanges: 4 });
    K.gauge(g, 4, 70, 2.1);
    // brass street lamps at the steps
    for (const x of [38, 90]) lampPost(g, x, 116, 15);
    // steam vent grating at the foot of the east wing
    K.rrect(g, 112, 108, 6, 3, 0.5, "#2a2622", OUT, 0.5); for (let x = 113; x < 118; x += 1.3) K.line(g, x, 108.3, x, 110.7, "#6a625a", 0.5, "butt");
    g.restore();
  }
  function hallAnim(g, col, s, t, x, smoke) {
    const N = HALL.N, k = s / N; g.scale(k, k);
    // clock hands
    const [cx, cy, cr] = HALL.clock, mh = t * 0.05, hh = mh / 12;
    K.line(g, cx, cy, cx + Math.sin(hh * TAU) * cr * 0.55, cy - Math.cos(hh * TAU) * cr * 0.55, "#1a120a", 1.4);
    K.line(g, cx, cy, cx + Math.sin(mh * TAU) * cr * 0.82, cy - Math.cos(mh * TAU) * cr * 0.82, "#1a120a", 0.9);
    K.circle(g, cx, cy, 0.9, "#c99a4a");
    // the flywheel turns while the hall works (and idles slowly otherwise)
    const [gx, gy, gr] = HALL.gear, work = (x.fl || 0) & 64;
    g.save(); g.translate(gx, gy); g.rotate(t * (work ? 1.6 : 0.35));
    flywheel(g, 0, 0, gr); g.restore();
    // lamps flicker
    for (const lx of [38, 90]) K.glow(g, lx, 100.5, 7 + Math.sin(t * 7 + lx) * 0.6, "#ffb860", 0.45);
    K.pennant(g, 64, -28.5, col, t, 11, 5);
    // smoke from the stacks, steam from the vent (negative intensity = steam)
    for (const [sx, sy] of HALL.stacks) smoke.push([sx * k, sy * k, work ? 1 : 0.55]);
    smoke.push([115 * k, 108 * k, -0.25]);
  }
  K.def("hall", { body: hallBody, anim: hallAnim, variant: () => "" });

  // ---- Concord parts used above (shared with the other Concord buildings through K.cp) ----
  function quoinsV(g, x, top, bot) { for (let y = top + 1; y < bot - 2; y += 6) { K.rrect(g, x, y, 4, 3.4, 0.3, "#d8ccb0", "rgba(40,30,20,.6)", 0.5); K.line(g, x + 0.4, y + 0.5, x + 3.6, y + 0.5, "rgba(255,250,235,.6)", 0.5, "butt"); } }
  function bandRing(g, x, y, r, c) { g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 2.2; g.stroke(); g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI); g.strokeStyle = c; g.lineWidth = 1.4; g.stroke(); for (let i = -2; i <= 2; i++) K.circle(g, x + i * r * 0.38, y + Math.sqrt(1 - (i * 0.38) ** 2) * r * 0.42, 0.45, "#b8a080"); }
  function gear(g, cx, cy, r, n, c) {
    K.gearShape(g, cx + 0.4, cy + 0.5, r, n, "rgba(0,0,0,.45)");
    const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); gr.addColorStop(0, K.shade(c, 0.45)); gr.addColorStop(0.5, c); gr.addColorStop(1, K.shade(c, -0.45));
    K.gearShape(g, cx, cy, r, n, gr); K.circle(g, cx, cy, r * 0.55, K.shade(c, -0.2)); K.circle(g, cx, cy, r * 0.22, "#1a1208");
  }
  function flywheel(g, cx, cy, r) {
    K.circle(g, cx, cy, r, null, "#2a2016", 2.6); K.circle(g, cx, cy, r, null, "#c99a4a", 1.6); K.circle(g, cx - 0.3, cy - 0.3, r - 0.2, null, "rgba(255,240,200,.5)", 0.5);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.line(g, cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, "#8a6a2e", 1.1); }
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; K.line(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a) * (r + 1.4), cy + Math.sin(a) * (r + 1.4), "#a07830", 1.1, "butt"); }
    K.circle(g, cx, cy, 1.8, "#d8b060", OUT, 0.5);
  }
  function drum(g, x, y, w, h, mat) {
    // a riveted boiler drum lying along x, seen from above-front: a lit top, end caps, rivet seams
    K.rrect(g, x + 1.5, y + h * 0.5 + 1.5, w, h * 0.55, h * 0.3, "rgba(0,0,0,.3)");
    g.save(); g.beginPath(); g.roundRect(x, y - h / 2, w, h, h / 2); g.clip();
    g.fillStyle = K.pat(g, mat, 0.5, x, y); g.fillRect(x, y - h / 2, w, h);
    const gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); gr.addColorStop(0, "rgba(255,240,210,.45)"); gr.addColorStop(0.35, "rgba(255,240,210,.05)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = gr; g.fillRect(x, y - h / 2, w, h); g.restore();
    K.rrect(g, x, y - h / 2, w, h, h / 2, null, OUT, 0.9);
    for (let i = 1; i < 4; i++) { const xx = x + w * i / 4; K.line(g, xx, y - h / 2 + 0.6, xx, y + h / 2 - 0.6, "rgba(40,20,10,.5)", 0.9, "butt"); for (let j = 0; j < 4; j++) K.circle(g, xx + 0.9, y - h / 2 + 1.3 + j * (h - 2.6) / 3, 0.42, "#f0d090"); }
  }
  function valve(g, x, y, r) { K.line(g, x, y, x, y - 2.8, "#3a3028", 1); K.circle(g, x, y - 3.2, r, null, "#7a1a10", 1.2); K.line(g, x - r, y - 3.2, x + r, y - 3.2, "#7a1a10", 0.8); K.line(g, x, y - 3.2 - r, x, y - 3.2 + r, "#7a1a10", 0.8); K.circle(g, x, y - 3.2, 0.6, "#d8b060"); }
  function column(g, x, top, bot, r) {
    const gr = g.createLinearGradient(x - r, 0, x + r, 0); gr.addColorStop(0, "#5a524a"); gr.addColorStop(0.3, "#8a8278"); gr.addColorStop(1, "#1e1a16");
    K.rrect(g, x - r, top + 2, r * 2, bot - top - 4, 0.5, gr, OUT, 0.6);
    for (let i = -1; i <= 1; i++) K.line(g, x + i * r * 0.5, top + 3, x + i * r * 0.5, bot - 3, "rgba(0,0,0,.25)", 0.4, "butt");
    K.rrect(g, x - r - 1, top, r * 2 + 2, 2.4, 0.5, "#d8b060", OUT, 0.5); K.rrect(g, x - r - 1, bot - 2.4, r * 2 + 2, 2.4, 0.5, "#b08a40", OUT, 0.5);
    K.contact(g, x - r, bot, r * 2, 2, 0.4);
  }
  function lampPost(g, x, y, h) {
    K.ellipse(g, x + 3, y + 1, 4, 1.2, "rgba(0,0,0,.3)");
    K.line(g, x, y, x, y - h, "#1e1a16", 1.6); K.line(g, x - 0.4, y, x - 0.4, y - h, "rgba(255,255,255,.25)", 0.4);
    K.rrect(g, x - 1.6, y - 2, 3.2, 2, 0.4, "#2a2420");
    K.rrect(g, x - 2.2, y - h - 4.5, 4.4, 5, 0.8, "#ffd890", OUT, 0.6);
    K.poly(g, [[x - 2.8, y - h - 4.5], [x, y - h - 7], [x + 2.8, y - h - 4.5]], "#c99a4a", OUT, 0.5);
    K.line(g, x, y - h - 4.5, x, y - h + 0.5, "#6a4a20", 0.4);
  }
  function heap(g, x, y, rx, ry, c0, c1) { const gr = g.createRadialGradient(x - rx * 0.3, y - ry, 0, x, y, rx); gr.addColorStop(0, c1); gr.addColorStop(1, c0); g.beginPath(); g.ellipse(x, y, rx, ry * 1.6, 0, Math.PI, 0); g.closePath(); g.fillStyle = gr; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.6; g.stroke(); for (let i = 0; i < 12; i++) K.circle(g, x - rx * 0.8 + K.hash(i, 1, 9) * rx * 1.6, y - K.hash(i, 2, 9) * ry * 1.3, 0.6, "rgba(160,160,170,.4)"); }
  function crate(g, x, y, w, h) { K.top(g, x, y - h - w * 0.4, w, y - h, "planks", { scale: 0.35 }); K.wall(g, x, y - h, w, y, "planks", { scale: 0.35, ao: false }); K.line(g, x, y - h, x + w, y, "rgba(40,24,12,.7)", 0.7); }
  function barrel(g, x, y, r, h) { K.cylinder(g, x, y, r, h, "planks", { scale: 0.3, cap: "#6a4a2a" }); for (const yy of [y - h * 0.25, y - h * 0.75]) bandRing(g, x, yy, r + 0.1, "#3a3430"); }
  K.cp = { quoinsV, bandRing, gear, flywheel, drum, valve, column, lampPost, heap, crate, barrel };

  // ===================================== Heart Grove (Court, 4x4) =====================================
  // The Court's heart: one immense living oak, its roots buttressing a hall that has grown into the trunk. A
  // moss-thatched hall wraps the foot, warm light spills from a door in the bole, lanterns hang from the boughs,
  // owner's-colour cloths drape from the branches, and a moonlit spring rises between the roots.
  const GROVE = { N: 128, lanterns: [[30, 56], [98, 50], [44, 28], [86, 24]], motes: 14 };
  function groveBody(g, col, s) {
    const N = GROVE.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the crown's shadow on the ground, then the trunk's
    K.ellipse(g, 84, 96, 48, 20, "rgba(6,10,4,.32)");
    // ---- great roots spreading over the plot ----
    const tint = "rgba(60,40,20,.15)";
    for (const [x0, y0, x1, y1, w, b] of [[52, 92, 10, 112, 12, -8], [76, 92, 120, 110, 12, 7], [58, 96, 34, 124, 9, -4], [72, 96, 94, 124, 9, 5], [50, 84, 6, 84, 8, -6], [80, 84, 124, 80, 8, 6]]) {
      K.limb(g, x0, y0, x1, y1, w, 1.5, b, { tint, scale: 0.55 });
    }
    // moss on the roots
    for (let i = 0; i < 18; i++) { const x = 14 + K.hash(i, 3, 5) * 100, y = 82 + K.hash(i, 4, 5) * 36; K.ellipse(g, x, y, 2.4, 1, "rgba(110,150,60,.55)"); }
    // ---- the Wardens' halls, grown rather than built: walls of living staves, domes of leaf scales on arching boughs ----
    for (const [cx, fl] of [[31, -1], [97, 1]]) {
      // stave wall: a low drum of upright living wood
      g.save(); g.beginPath(); g.moveTo(cx - 17, 90); g.lineTo(cx - 17, 102); g.ellipse(cx, 102, 17, 5, 0, Math.PI, 0, true); g.lineTo(cx + 17, 90); g.closePath(); g.clip();
      g.fillStyle = K.pat(g, "bark", 0.55, cx - 17, 88); g.fillRect(cx - 18, 86, 36, 22);
      g.fillStyle = "rgba(70,50,30,.25)"; g.fillRect(cx - 18, 86, 36, 22);
      for (let x = cx - 15; x < cx + 16; x += 4) K.line(g, x, 89, x, 108, "rgba(20,12,6,.55)", 0.8, "butt");
      const sh = g.createLinearGradient(cx - 17, 0, cx + 17, 0); sh.addColorStop(0, "rgba(255,230,190,.2)"); sh.addColorStop(0.5, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = sh; g.fillRect(cx - 18, 86, 36, 22);
      g.restore();
      g.beginPath(); g.moveTo(cx - 17, 90); g.lineTo(cx - 17, 102); g.ellipse(cx, 102, 17, 5, 0, Math.PI, 0, true); g.lineTo(cx + 17, 90); g.strokeStyle = "rgba(16,10,6,.85)"; g.lineWidth = 1; g.stroke();
      // a round moon window framed by a twisted branch, warm light behind
      K.circle(g, cx + fl * 3, 97, 4.6, "#3a2614");
      const mg = g.createRadialGradient(cx + fl * 3 - 1, 96, 0, cx + fl * 3, 97, 4); mg.addColorStop(0, "#fff0b8"); mg.addColorStop(1, "#d07a30"); K.circle(g, cx + fl * 3, 97, 3.6, mg);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.line(g, cx + fl * 3, 97, cx + fl * 3 + Math.cos(a) * 3.6, 97 + Math.sin(a) * 3.6, "rgba(60,36,16,.8)", 0.6); }
      K.circle(g, cx + fl * 3, 97, 4.4, null, "#6a4a2a", 1.4);
      // the dome and the boughs that hold it
      K.leafDome(g, cx, 90, 19, 20, { seed: cx * 7, pal: ["#24401a", "#365e22", "#4e8030", "#79a842", "#a8cc5c"] });
      for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.moveTo(cx + k * 19, 92); g.quadraticCurveTo(cx + k * 15, 72, cx + k * 4, 70.5); g.strokeStyle = "#3a2614"; g.lineWidth = 2; g.stroke(); g.strokeStyle = "rgba(255,220,170,.3)"; g.lineWidth = 0.6; g.stroke(); }
      K.circle(g, cx, 70.6, 2.2, "#6a4a2a", OUT, 0.5); K.crystal(g, cx, 70, 6, 2.6, "#9ff0e8");
      // mushrooms and ferns at the foot
      K.mushroom(g, cx - fl * 13, 108, 2.4, 3.4, "#d8a0e0"); K.mushroom(g, cx - fl * 10, 109.5, 1.6, 2.4, "#e8c0f0");
    }
    // ---- the trunk: a massive bole with a doorway grown into it ----
    K.trunk(g, 64, 104, 34, 72, { top: 22, scale: 0.75 });
    // burls and bark folds
    for (const [x, y, r] of [[54, 60, 3.5], [74, 48, 2.6], [70, 76, 3]]) { K.ellipse(g, x, y, r, r * 1.3, "rgba(30,20,10,.45)"); K.ellipse(g, x - 0.6, y - 0.8, r * 0.6, r * 0.8, "rgba(255,220,170,.12)"); }
    // glowing veins spiralling up the bole (they pulse in anim)
    g.save(); g.beginPath(); g.moveTo(64 - 27, 104); g.bezierCurveTo(64 - 17, 102, 64 - 17, 104 - 18, 64 - 11, 32); g.lineTo(64 + 11, 32); g.bezierCurveTo(64 + 17, 104 - 18, 64 + 17, 102, 64 + 27, 104); g.closePath(); g.clip();
    for (const [x0, ph] of [[50, 0], [62, 1.4], [76, 2.6]]) { g.beginPath(); for (let y = 100; y > 34; y -= 2) g.lineTo(x0 + Math.sin(y * 0.09 + ph) * 5 + (64 - x0) * (100 - y) / 140, y); g.strokeStyle = "rgba(120,255,220,.22)"; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = "rgba(200,255,240,.55)"; g.lineWidth = 0.7; g.stroke(); }
    g.restore();
    // door: a tall pointed opening, warm light, living arch of roots and a hanging cloth in the owner's colour
    const dg = g.createLinearGradient(0, 78, 0, 104); dg.addColorStop(0, "#ffe2a0"); dg.addColorStop(1, "#c86a28");
    g.beginPath(); g.moveTo(57, 104); g.lineTo(57, 88); g.quadraticCurveTo(57, 79, 64, 76); g.quadraticCurveTo(71, 79, 71, 88); g.lineTo(71, 104); g.closePath();
    g.fillStyle = "#2a1a0c"; g.fill(); g.save(); g.clip(); g.fillStyle = dg; g.fillRect(58, 77, 12, 27); K.glow(g, 64, 96, 10, "#ffd080", 0.5); g.restore();
    g.strokeStyle = "#3a2614"; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = "rgba(255,220,170,.25)"; g.lineWidth = 0.7; g.stroke();
    for (let i = 0; i < 5; i++) { const a = Math.PI + 0.35 + i * 0.6; K.rune(g, 64 + Math.cos(a) * 10.5, 88 + Math.sin(a) * 12, 1.5, "rgba(170,255,220,.85)", 40 + i); }
    // steps of living root and a moonlit spring
    K.ellipse(g, 64, 106, 9, 2.6, "#6a5030", OUT, 0.6); K.ellipse(g, 64, 105.4, 7, 1.8, "#8a6a44");
    K.ellipse(g, 64, 118, 10, 4, "#1c3a44", OUT, 0.7);
    const wg = g.createRadialGradient(61, 117, 0, 64, 118, 10); wg.addColorStop(0, "rgba(200,250,255,.85)"); wg.addColorStop(1, "rgba(60,140,170,.2)"); K.ellipse(g, 64, 118, 9, 3.4, wg);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; K.ellipse(g, 64 + Math.cos(a) * 11, 118 + Math.sin(a) * 4.6, 2.2, 1.3, "#8e8a7c", OUT, 0.4); }
    // ---- the boughs and the crown ----
    for (const [x1, y1, w0, b] of [[22, 40, 9, -6], [106, 36, 9, 6], [40, 18, 7, -3], [90, 14, 7, 4]]) K.limb(g, 64 + (x1 < 64 ? -6 : 6), 40, x1, y1, w0, 2.5, b, { scale: 0.6 });
    const pal = ["#1d3414", "#2e5020", "#45722c", "#6a9a3a", "#9cc458"];
    // back masses first, then front, lit from the top-left
    for (const [x, y, rx, ry, sd] of [[44, 6, 24, 14, 1], [86, 2, 26, 15, 2], [64, -6, 22, 12, 3], [18, 30, 18, 13, 4], [110, 26, 18, 13, 5], [64, 22, 30, 16, 6], [34, 44, 18, 11, 7], [96, 42, 18, 11, 8]]) {
      K.foliage(g, x, y, rx, ry, { seed: sd * 97, pal, leaf: 2.4, blossom: sd % 3 ? null : "rgba(255,236,250,.9)" });
    }
    // wisteria: drooping violet racemes and glowing seed pods along the crown's lower edge
    const W = K.rnd(41);
    for (let i = 0; i < 16; i++) {
      const x = 10 + W() * 108, y = 32 + W() * 20 + Math.abs(x - 64) * -0.15, L = 5 + W() * 6;
      const wc = i % 2 ? K.mix(col, "#2a1a30", 0.15) : "#7a4ab0";           // half the racemes bloom in the owner's colour
      for (let j = 0; j < L; j++) K.circle(g, x + Math.sin(j * 0.6) * 0.6, y + j * 1.1, 1.25 - j / L * 0.6, K.mix(wc, "#efe0ff", j / L));
    }
    // cloths in the owner's colour hanging from the low boughs
    for (const [x, y, w, h] of [[24, 46, 6.4, 20], [38, 49, 6.4, 18], [89, 44, 6.4, 19], [103, 47, 6.4, 20], [57, 56, 5, 15], [69, 56, 5, 15]]) K.banner(g, x, y, w, h, col, "leaf");
    // hanging lanterns (cords; the glass glows in anim)
    for (const [x, y] of GROVE.lanterns) { K.line(g, x, y - 7, x, y - 1.5, "#2a1a0c", 0.6); lantern(g, x, y, K.mix("#ffe8a0", col, 0.5)); }
    // ivy on the trunk
    K.vine(g, 50, 46, 22, 3); K.vine(g, 78, 44, 26, -3);
    g.restore();
  }
  function lantern(g, x, y, glass = "#ffe8a0") { K.poly(g, [[x - 2, y - 1.5], [x, y - 3.5], [x + 2, y - 1.5]], "#5a3a1a", OUT, 0.4); K.ellipse(g, x, y + 0.6, 2, 2.4, glass, OUT, 0.5); K.line(g, x - 2, y + 0.6, x + 2, y + 0.6, "rgba(90,60,20,.6)", 0.4); }
  function timberFrame(g, x, top, w, bot) {
    const c = "#4a3220";
    for (let xx = x; xx <= x + w; xx += 11) K.line(g, xx, top, xx, bot, c, 2.2, "butt");
    K.line(g, x, top + 1, x + w, top + 1, c, 2, "butt"); K.line(g, x, (top + bot) / 2, x + w, (top + bot) / 2, c, 1.6, "butt");
    for (let xx = x; xx + 11 <= x + w; xx += 22) { K.line(g, xx, (top + bot) / 2, xx + 11, top + 1, c, 1.2); K.line(g, xx + 11, top + 1, xx + 22, (top + bot) / 2, c, 1.2); }
  }
  function groveAnim(g, col, s, t, x, smoke) {
    const N = GROVE.N, k = s / N; g.scale(k, k);
    for (const [lx, ly] of GROVE.lanterns) K.glow(g, lx, ly + 0.5, 8 + Math.sin(t * 2.3 + lx) * 0.8, K.mix("#ffd070", col, 0.55), 0.6);
    K.glow(g, 64, 90, 16 + Math.sin(t * 1.4) * 1.5, "#ffc070", 0.28);
    K.glow(g, 64, 118, 14 + Math.sin(t * 0.9) * 1.2, "#a0f0ff", 0.3);
    // drifting motes of light
    for (let i = 0; i < GROVE.motes; i++) {
      const ph = t * 0.35 + i * 1.7, px = 20 + ((i * 37) % 90) + Math.sin(ph * 1.3) * 6, py = 20 + ((i * 53) % 80) - ((ph * 9) % 30) + Math.cos(ph) * 3;
      const a = 0.5 + 0.5 * Math.sin(t * 3 + i);
      K.glow(g, px, py, 3.2, i % 3 ? "#d8ff90" : "#9ff0ff", 0.55 * a); K.circle(g, px, py, 0.6, `rgba(250,255,220,${0.8 * a})`);
    }
  }
  K.def("heartgrove", { body: groveBody, anim: groveAnim });
  K.court = { lantern, timberFrame };
})();
