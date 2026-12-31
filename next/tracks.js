// Brass & Aether: tracks in the snow, the page's side (the simulation's is the tracks.js section of sim_bundle.js).
//
// Ground units crossing snow (the snow theme's open ground and ramps) leave marks that fade over LIFE: boots, paws,
// hooves, wheel and track ruts, the Walker's three-toed feet, a spider's leg tips, the Behemoth's great pads, each
// scaled to the walker. Where many have passed lately the tile is trodden into a lane instead of a carpet of prints.
//
// Where they come from: our own and our allies' units are tracked here from their positions in each snapshot; an
// enemy's tracks only come from the simulation (snapshot field `tr`), and only for ground the player sees at the
// time, so a scout finds what passed while it was away, and nothing is learnt about ground nobody watches. Both go
// into one coarse record per tile (the time it was marked; heading, style, size, wear and where in the tile it was
// crossed, packed as the simulation packs them).
//
// Drawing: the map is cut into chunks of CH x CH tiles, each with its own small canvas holding its marks, made only
// where there are marks and dropped once they have faded. A chunk is redrawn from the record when it gets new marks
// (at most every DIRTY_GAP) and about once a second while on screen as its marks fade, within BUDGET ms a frame;
// the frame itself only draws the chunks on screen, one drawImage each, over the terrain and under everything else
// (in the oblique view too: the ground is drawn 1:1 with the map; trees standing in front are cut out of the chunk).
// At dusk and night the ink is graded like the terrain (LIGHT.groundRatio), so the marks keep their contrast.
// The 3D view reads the same record (_cells) and lays its own prints, at each kind's stride and size, only zoomed in and
// never on the Court's Bloom (view3d/fx.js trackCell, FEET).
"use strict";
const TRACKS = (() => {
  const T = 32, CH = 4, LIFE = 24000, HOLD = 0.15, REFRESH = 2000, DIRTY_GAP = 400, BUDGET = 2, WEAR_MS = 6000;
  // mark styles (as the simulation's TRACK_KIND / track_style: keep the two alike): 0 boots, 1 paws, 2 hooves,
  // 3 wheel ruts, 4 track ruts, 5 the Walker's feet, 6 spider legs, 7 great pads
  const KIND = { wolf: 1, spitter: 1, boar: 2, mortar: 3, ironclad: 4, landship: 4, walker: 5, spider: 6, mite: 6, behemoth: 7, dragon: 7 };
  function code(kind) {
    const d = D.units[kind];
    if (!d) return -1;
    const tg = d.tags || [];
    // (a kind that can land, the Dragon, is judged per frame by the caller: e.air is false once it is on the ground)
    if ((tg.includes("air") && !d.flight) || tg.includes("rail") || d.noTracks) return -1;     // (noTracks: the light-footed fey)
    const st = kind in KIND ? KIND[kind] : tg.includes("infantry") || tg.includes("fey") ? 0 : tg.includes("beast") ? 1 : 4;
    return st * 8 + Math.max(0, Math.min(7, Math.round((d.radius || 0.3) * 5)));
  }
  // per style: the print's length (map px at size 2), its stride along the line, how far left and right of the line
  // the feet fall, and how it is drawn (prints alternate sides; ruts run on both sides at once)
  const STYLE = [
    { len: 5.4, stride: 8, lat: 2.2 },                    // boots
    { len: 4.4, stride: 7.5, lat: 2.3 },                 // paws
    { len: 4.6, stride: 8.5, lat: 2.6 },                 // hooves
    { rut: 0.62, w: 2.2 },                                // wheel ruts
    { rut: 0.6, w: 0.34, tread: true },                   // track ruts (w: of the radius)
    { len: 6.5, stride: 12, lat: 2.8 },                  // the Walker's feet
    { len: 1.8, stride: 5, lat: 4.2, legs: true },       // spider legs
    { len: 7.5, stride: 15, lat: 6 },                    // great pads
  ];

  let on = false, W = 0, H = 0, snow = null, tm = null, ta = null, tu = null;
  let boost = 1;                         // the marks a little stronger under the light map (dusk, night), which flattens them
  const NIGHT = 1.45;
  let chunks = [], CW = 0, CHN = 0, scale = 1, inkKey = null, sweepT = 0, zoomSeen = 0, zoomT = 0;
  const MAXS = 4;                        // the largest scale a chunk is drawn at (closer in, it is drawn scaled up)
  const pool = [];
  const stats = { n: 0, ms: 0, renders: 0, renderMs: 0, chunks: 0 };

  // ---------------------------------------------------------------- sprites (a white mask, tinted per hour)
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const U = 18, SZ = 44;                 // print masks: SZ px square, U px to one print length
  function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(SZ / 2 + x * U, SZ / 2 + y * U, rx * U, ry * U, 0, 0, Math.PI * 2); g.fill(); }
  const SHAPE = [
    (g) => { ell(g, 0.16, 0, 0.5, 0.21); ell(g, -0.42, 0.01, 0.19, 0.18); },
    (g) => { ell(g, -0.12, 0, 0.3, 0.33); ell(g, 0.32, -0.13, 0.12, 0.1); ell(g, 0.32, 0.13, 0.12, 0.1); ell(g, 0.17, -0.38, 0.1, 0.1); ell(g, 0.17, 0.38, 0.1, 0.1); },
    (g) => { ell(g, 0.04, -0.15, 0.36, 0.12); ell(g, 0.04, 0.15, 0.36, 0.12); },
    null, null,
    (g) => {
      ell(g, -0.36, 0, 0.2, 0.19);
      g.lineWidth = 0.13 * U; g.lineCap = "round";
      for (const [x, y] of [[0.55, -0.42], [0.72, 0], [0.55, 0.42]]) { g.beginPath(); g.moveTo(SZ / 2 - 0.25 * U, SZ / 2); g.lineTo(SZ / 2 + x * U, SZ / 2 + y * U); g.stroke(); }
    },
    (g) => { ell(g, 0, 0, 0.5, 0.42); },
    (g) => { ell(g, -0.14, 0, 0.42, 0.46); ell(g, 0.4, -0.2, 0.15, 0.13); ell(g, 0.4, 0.2, 0.15, 0.13); ell(g, 0.22, -0.5, 0.13, 0.12); ell(g, 0.22, 0.5, 0.13, 0.12); },
  ];
  let MASK = null, SPR = null;
  function masks() {
    MASK = SHAPE.map((f) => {
      if (!f) return null;
      const c = mk(SZ, SZ), g = c.getContext("2d");
      g.filter = "blur(0.9px)"; g.fillStyle = g.strokeStyle = "#fff"; f(g);
      return c;
    });
    // a trodden lane: a strip of churned snow along the way (x), soft at its sides and ends, flecked with the
    // overlapping prints of many feet
    const b = mk(64, 32), bg = b.getContext("2d");
    bg.filter = "blur(2.5px)"; bg.fillStyle = "rgba(255,255,255,.55)";
    bg.beginPath(); bg.ellipse(32, 16, 26, 10, 0, 0, Math.PI * 2); bg.fill();
    bg.filter = "blur(0.6px)"; bg.fillStyle = "rgba(255,255,255,.8)";
    let sd = 7;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 46; k++) {
      const x = 10 + rnd() * 44, y = 16 + (rnd() + rnd() - 1) * 9;
      bg.beginPath(); bg.ellipse(x, y, 1.9 + rnd(), 0.9 + rnd() * 0.5, (rnd() - 0.5) * 0.6, 0, Math.PI * 2); bg.fill();
    }
    MASK.band = b;
    // ruts: a soft-edged strip (along x), and one with the bars of a tread
    for (const tread of [false, true]) {
      const r = mk(32, 12), rg = r.getContext("2d"), lg = rg.createLinearGradient(0, 0, 0, 12);
      lg.addColorStop(0, "rgba(255,255,255,0)"); lg.addColorStop(0.3, "rgba(255,255,255,.85)"); lg.addColorStop(0.7, "rgba(255,255,255,.85)"); lg.addColorStop(1, "rgba(255,255,255,0)");
      rg.fillStyle = lg; rg.fillRect(0, 0, 32, 12);
      if (tread) { rg.globalCompositeOperation = "destination-out"; rg.fillStyle = "rgba(0,0,0,.5)"; for (let x = 2; x < 32; x += 4) rg.fillRect(x, 0, 1.6, 12); }
      MASK[tread ? "tread" : "rut"] = r;
    }
  }
  function tint(c, col) { const o = mk(c.width, c.height), g = o.getContext("2d"); g.drawImage(c, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return o; }
  // the hollow (blue-grey), its lit far wall (snow-white) and the trodden lane, graded by the hour's ground light
  function inks(ratio) {
    if (!MASK) masks();
    const k = (c) => ratio ? c.map((v, i) => Math.round(v * ratio[i] / 255)) : c;
    const css = (c) => `rgb(${k(c).join(",")})`;
    const ink = css([84, 104, 146]), hi = css([255, 255, 255]), lane = css([118, 134, 166]);
    SPR = { ink: MASK.map((m) => m && tint(m, ink)), hi: MASK.map((m) => m && tint(m, hi)) };
    SPR.band = tint(MASK.band, lane);
    for (const n of ["rut", "tread"]) { SPR[n] = tint(MASK[n], ink); SPR[n + "Hi"] = tint(MASK[n], hi); }
  }

  // ---------------------------------------------------------------- the record
  function reset(G) {
    chunks = []; on = false;
    if (G.theme !== "snow") return;
    W = G.w; H = G.h; on = true;
    snow = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) snow[i] = G.terrain[i] === 0 || G.terrain[i] === 4 ? 1 : 0;      // open ground, ramps
    tm = new Float64Array(W * H).fill(-1e12); ta = new Int32Array(W * H); tu = new Int32Array(W * H);
    CW = Math.ceil(W / CH); CHN = Math.ceil(H / CH);
    chunks = new Array(CW * CHN).fill(null);
    inkKey = null;
  }
  function set(i, t, a, id) {
    tm[i] = t; ta[i] = a; tu[i] = id;
    // every chunk that draws this tile (each draws a ring of its neighbours' tiles too: marks overhang tile edges)
    const tx = i % W, ty = (i / W) | 0;
    for (let cy = Math.floor((ty - 1) / CH); cy <= Math.floor((ty + 1) / CH); cy++) {
      for (let cx = Math.floor((tx - 1) / CH); cx <= Math.floor((tx + 1) / CH); cx++) {
        if (cx < 0 || cy < 0 || cx >= CW || cy >= CHN) continue;
        let c = chunks[cy * CW + cx];
        if (!c) c = chunks[cy * CW + cx] = { cx, cy, cv: null, g: null, maxT: t, rt: -1e12, dirty: true, empty: true, sc: 0 };
        c.maxT = Math.max(c.maxT, t); c.dirty = true;
      }
    }
  }
  // a snapshot: the enemy cells the simulation sends, then our own and our allies' units from where they now are
  // (G.defeated: everyone's, as the defeated see the whole map)
  function fromSnap(m, G, ally) {
    if (!on) return;
    const now = m.k * 1000 / (G.hz || 30);
    if (m.tr) for (let k = 0; k + 1 < m.tr.length; k += 2) {
      const i = m.tr[k], p = m.tr[k + 1];
      if (i >= 0 && i < W * H) set(i, now - (p >>> 19) * 250, p & 0x7ffff, -1);
    }
    for (const e of G.ents.values()) {
      if (e.isBld || e.isRes || e.air || !(G.defeated || ally(e.owner))) continue;
      if (e._tc === undefined || e._tk !== e.kind) { e._tc = code(e.kind); e._tk = e.kind; }
      if (e._tc < 0) continue;
      const tx = Math.floor(e.tx / T), ty = Math.floor(e.ty / T);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      const i = ty * W + tx;
      if (i === e._ti) continue;
      const first = e._ti === undefined, dx = e.tx - e._tx, dy = e.ty - e._ty;
      e._ti = i; e._tx = e.tx; e._ty = e.ty;
      if (first || (e.fl & 16) || (e.fl & (1 << 16)) || !snow[i] || dx * dx + dy * dy > 9 * T * T) continue;   // carried, cloaked, a jump
      const fresh = now - tm[i] < WEAR_MS, w0 = (ta[i] >> 10) & 7;
      const wear = !fresh ? 1 : tu[i] === e.id ? w0 : Math.min(7, w0 + 1);
      const dir = ((Math.round(Math.atan2(dy, dx) / (2 * Math.PI) * 16) % 16) + 16) % 16;
      const qx = Math.min(7, Math.floor((e.tx - tx * T) / 4)), qy = Math.min(7, Math.floor((e.ty - ty * T) / 4));
      set(i, now, dir | (e._tc >> 3) << 4 | (e._tc & 7) << 7 | wear << 10 | qx << 13 | qy << 16, e.id);
    }
  }

  // ---------------------------------------------------------------- drawing a chunk
  const fade = (age) => { const f = age / LIFE; return f >= 1 || f < 0 ? (f < 0 ? 1 : 0) : f < HOLD ? 1 : Math.pow(1 - (f - HOLD) / (1 - HOLD), 1.25); };
  const hash = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  let g = null, ox = 0, oy = 0;
  // a sprite at map (x, y), its x axis along (c, s): kx, ky map px per sprite px along and across
  function put(spr, x, y, c, s, kx, ky) {
    const S = scale;
    g.setTransform(S * c * kx, S * s * kx, -S * s * ky, S * c * ky, S * (x - ox), S * (y - oy));
    g.drawImage(spr, -spr.width / 2, -spr.height / 2);
  }
  // one print: its lit far wall first, a little down and right (the light comes from the upper left), then the hollow
  function print(st, x, y, c, s, L, side, a) {
    const k = L / U;
    if (a > 0.2) { g.globalAlpha = Math.min(1, a * 0.5 * boost); put(SPR.hi[st], x + 0.6, y + 0.8, c, s, k, k * side); }
    g.globalAlpha = Math.min(1, a * 0.62 * boost); put(SPR.ink[st], x, y, c, s, k, k * side);
  }
  function cell(i, al) {
    const a = ta[i], tx = i % W, ty = (i / W) | 0;
    const st = (a >> 4) & 7, sz = (a >> 7) & 7, wr = (a >> 10) & 7, sp = STYLE[st];
    const ang = (a & 15) * Math.PI / 8, c = Math.cos(ang), s = Math.sin(ang);
    const px = tx * T + ((a >> 13) & 7) * 4 + 2, py = ty * T + ((a >> 16) & 7) * 4 + 2;
    const k = Math.max(0.6, sz / 2), r = Math.max(0.2, sz / 5) * T;
    // a lane trodden by several walkers: a soft trough along the way they went, wider the more passed
    if (wr >= 2) {
      g.globalAlpha = Math.min(1, al * Math.min(0.6, 0.12 + 0.07 * wr) * boost);
      put(SPR.band, tx * T + 16 + (hash(i, 1) - 0.5) * 5, ty * T + 16 + (hash(i, 2) - 0.5) * 5, c, s, T * 1.7 / 64, T * (1 + 0.1 * wr) / 32);
    }
    // (a well-trodden lane shows no single prints, only ruts)
    const pa = al * (wr >= 5 ? (sp.rut ? 0.5 : 0) : wr >= 3 ? 0.6 : 1);
    if (pa < 0.03) return;
    // the stretch of the line through (px, py) along (c, s) that lies in this tile: u0 .. u1
    let u0 = -1e9, u1 = 1e9;
    if (Math.abs(c) > 1e-6) { const p = (tx * T - px) / c, q = ((tx + 1) * T - px) / c; u0 = Math.max(u0, Math.min(p, q)); u1 = Math.min(u1, Math.max(p, q)); }
    if (Math.abs(s) > 1e-6) { const p = (ty * T - py) / s, q = ((ty + 1) * T - py) / s; u0 = Math.max(u0, Math.min(p, q)); u1 = Math.min(u1, Math.max(p, q)); }
    if (u1 <= u0) return;
    if (sp.rut) {
      // two ruts the length of the stretch (wheels: thin lines; tracks: broad, barred by the tread)
      const um = (u0 + u1) / 2, cx = px + c * um, cy = py + s * um, len = u1 - u0 + 2;
      const lat = r * sp.rut, w = sp.tread ? Math.max(3, r * sp.w) : sp.w * Math.max(1, k * 0.8);
      const m = sp.tread ? "tread" : "rut";
      for (const side of [-1, 1]) {
        const x = cx - s * lat * side, y = cy + c * lat * side;
        g.globalAlpha = Math.min(1, pa * 0.45 * boost); put(SPR[m + "Hi"], x + 0.6, y + 0.8, c, s, len / 32, w / 6);
        g.globalAlpha = Math.min(1, pa * 0.5 * boost); put(SPR[m], x, y, c, s, len / 32, w / 6);
      }
      return;
    }
    // prints, placed by where they fall along the line (n x stride, the same for every tile the line crosses), left
    // and right in turn; a tile two or three have crossed gets a second, fainter line of prints beside the first
    const stride = sp.stride * k, lat = sp.lat * k, L = sp.len * k, q0 = px * c + py * s;
    const lines = wr === 2 ? 2 : 1;
    for (let ln = 0; ln < lines; ln++) {
      const off = ln ? (hash(i, 3) < 0.5 ? -1 : 1) * (6 + hash(i, 4) * 5) : 0, ph = ln ? stride * 0.5 : 0, la = ln ? pa * 0.7 : pa;
      const bx = px - s * off, by = py + c * off;
      for (let n = Math.ceil((q0 + u0 - ph) / stride); n * stride + ph < q0 + u1; n++) {
        const u = n * stride + ph - q0, side = n & 1 ? 1 : -1;
        if (sp.legs) {                                       // a spider: four leg tips each side, every step
          for (let j = 0; j < 4; j++) {
            const lj = lat * (0.75 + 0.18 * j) * (j & 1 ? side : -side), fj = (j - 1.5) * L * 0.9;
            print(st, bx + c * (u + fj) - s * lj, by + s * (u + fj) + c * lj, c, s, L, 1, la);
          }
          continue;
        }
        print(st, bx + c * u - s * lat * side, by + s * u + c * lat * side, c, s, L, side, la);
      }
    }
  }
  function render(c, now, trees) {
    const size = Math.ceil(CH * T * scale) + 1;
    if (!c.cv) { c.cv = pool.pop() || mk(size, size); c.g = c.cv.getContext("2d"); }
    if (c.cv.width !== size) { c.cv.width = c.cv.height = size; }
    g = c.g; ox = c.cx * CH * T; oy = c.cy * CH * T;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, size, size);
    let any = false, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    const x0 = Math.max(0, c.cx * CH - 1), x1 = Math.min(W - 1, c.cx * CH + CH), y0 = Math.max(0, c.cy * CH - 1), y1 = Math.min(H - 1, c.cy * CH + CH);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const i = ty * W + tx, al = fade(now - tm[i]);
      if (al <= 0.01) continue;
      any = true;
      if (tx < bx0) bx0 = tx; if (tx > bx1) bx1 = tx; if (ty < by0) by0 = ty; if (ty > by1) by1 = ty;
      cell(i, al);
    }
    // the part of the chunk that holds marks (a tile's marks overhang it by up to half a tile): the frame copies only that
    const lo = (v, o) => Math.max(0, Math.floor((v - 0.5 - o) * T * scale)), hi = (v, o) => Math.min(size, Math.ceil((v + 1.5 - o) * T * scale));
    c.bb = any ? [lo(bx0, c.cx * CH), lo(by0, c.cy * CH), hi(bx1, c.cx * CH), hi(by1, c.cy * CH)] : null;
    // the oblique view: trees standing south of here rise over this ground; their shapes are cut out of the marks
    if (any && trees) {
      g.globalCompositeOperation = "destination-out"; g.globalAlpha = 1;
      g.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
      for (let ty = c.cy * CH; ty <= Math.min(H - 1, c.cy * CH + CH + 2); ty++) for (let tx = x0; tx <= x1; tx++) {
        const l = trees.get(ty * W + tx);
        if (l) for (const tr of l) OV.drawTree(g, tr);
      }
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
    c.rt = now; c.dirty = false; c.sc = scale; c.empty = !any;
    stats.renders++;
  }
  function free(k) { const c = chunks[k]; if (c.cv) pool.length < 24 && pool.push(c.cv); chunks[k] = null; }

  // ---------------------------------------------------------------- the frame
  // draw(ctx, view, o): ctx in the world transform; view = [x, y, w, h] in map px; o = { now (game ms), lit (the
  // light runs this frame), trees (the oblique view's trees by tile, or null) }
  function draw(ctx, view, o) {
    if (!on || api.hide) return;
    const t0 = performance.now(), now = o.now;
    const ratio = o.lit ? LIGHT.groundRatio() : null, key = (ratio ? ratio.join(",") : "day") + (o.trees ? "/ob" : "");
    if (key !== inkKey) { inkKey = key; inks(ratio); boost = ratio ? NIGHT : 1; for (const c of chunks) if (c) c.dirty = true, c.rt = -1e12; }
    // chunks are drawn at the screen's own scale, so the frame copies them 1:1 (a scaled copy costs several times
    // more in a software-rendered canvas); a new zoom is taken up once it has held still for a moment, and until a
    // chunk is redrawn at it, it is drawn scaled
    const zs = Math.min(MAXS, ctx.getTransform().a);
    if (zs !== zoomSeen) { zoomSeen = zs; zoomT = t0; }
    else if (zs !== scale && t0 - zoomT > 150) scale = zs;
    if (now - sweepT > 2000 || now < sweepT) {               // drop the chunks whose marks have all faded
      sweepT = now;
      for (let k = 0; k < chunks.length; k++) if (chunks[k] && now - chunks[k].maxT > LIFE) free(k);
    }
    const S = CH * T, cx0 = Math.max(0, Math.floor(view[0] / S)), cy0 = Math.max(0, Math.floor(view[1] / S));
    const cx1 = Math.min(CW - 1, Math.floor((view[0] + view[2]) / S)), cy1 = Math.min(CHN - 1, Math.floor((view[1] + view[3]) / S));
    // redraw what is due within the budget: new marks first (and anything never drawn), then the fading
    const until = t0 + BUDGET;
    for (let pass = 0; pass < 2; pass++) {
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const c = chunks[cy * CW + cx];
        if (!c) continue;
        const due = pass === 0 ? (c.dirty && now - c.rt > DIRTY_GAP) || !c.cv : now - c.rt > REFRESH || c.sc !== scale || now < c.rt;
        if (due && (performance.now() < until || !c.cv)) { const r0 = performance.now(); render(c, now, o.trees); stats.renderMs += performance.now() - r0; }
      }
    }
    let n = 0;
    const m = ctx.getTransform(), exact = Math.abs(m.a - scale) < 1e-6 && m.b === 0 && m.c === 0;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = chunks[cy * CW + cx];
      if (!c || !c.cv || c.empty) continue;
      if (exact && c.sc === scale) {
        // (to the pixel where the next chunk starts: no seam of overlap or gap between them)
        const X0 = Math.round(m.a * cx * S + m.e), Y0 = Math.round(m.d * cy * S + m.f);
        const w = Math.round(m.a * (cx + 1) * S + m.e) - X0, h = Math.round(m.d * (cy + 1) * S + m.f) - Y0;
        const b = c.bb, sx = b[0], sy = b[1], sw = Math.min(w, b[2]) - sx, sh = Math.min(h, b[3]) - sy;
        if (sw <= 0 || sh <= 0) continue;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(c.cv, sx, sy, sw, sh, X0 + sx, Y0 + sy, sw, sh);
        ctx.setTransform(m);
      } else ctx.drawImage(c.cv, 0, 0, CH * T * c.sc, CH * T * c.sc, cx * S, cy * S, S, S);
      n++;
    }
    const ms = performance.now() - t0;
    stats.n++; stats.ms += ms; stats.chunks += n;
  }
  // TRACKS.timing() in the console: ms per frame (drawing and redrawing chunks), chunk redraws per frame, chunks drawn
  // per frame, chunks held
  function timing(reset) {
    const n = Math.max(1, stats.n), r = { frames: stats.n, ms: +(stats.ms / n).toFixed(3), renderMs: +(stats.renderMs / n).toFixed(3), renders: +(stats.renders / n).toFixed(2), drawn: +(stats.chunks / n).toFixed(1), held: chunks.filter(Boolean).length, on };
    if (reset) Object.assign(stats, { n: 0, ms: 0, renderMs: 0, renders: 0, chunks: 0 });
    return r;
  }
  // (hide: true stops drawing them, for comparing pictures)
  const api = { reset, fromSnap, draw, timing, LIFE, code, hide: false, get on() { return on; }, _cells: () => ({ tm, ta, W, H }) };
  return api;
})();
