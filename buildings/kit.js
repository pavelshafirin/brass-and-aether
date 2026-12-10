// Brass & Aether, building proposal: the shared toolkit.
//
// Same view and footprint as render.js: a building is drawn into its footprint square (0..s on both axes) in the
// three-quarter view, front (south) walls facing the camera, height going up the screen, roofs seen from above-front,
// light from the top-left and shadows falling to the bottom-right. What is new is how it is drawn:
//   * every building is two layers: a STATIC body painted once per (kind, colour, size, state) into an offscreen
//     canvas at 2x, and a light ANIMATED layer (smoke vents, glows, flags, moving parts) drawn each frame. Rich
//     detail then costs one drawImage per building per frame.
//   * real materials: tileable patterns (brick, ashlar, slate, copper, riveted iron, planks, cobbles, thatch, bark,
//     moss) painted once, mapped onto lit forms (a light ramp across each face, occlusion at its foot and in its
//     corners, a lit top edge, a dark contact line) instead of flat fills.
//   * cast shadows on the ground, soft contact shadows, and a ground plot with wear and clutter.
// A building is registered with B2.def(kind, { body(g, col, s, v), anim(g, col, s, t, x, smoke), variant(x) }).
"use strict";
const B2 = (() => {
  const TAU = Math.PI * 2;
  const SC = 2;                         // static layers are painted at twice game resolution (crisp when zoomed in)

  // ---------------- colour ----------------
  function rgb(c) {
    if (Array.isArray(c)) return c;
    if (c[0] === "#") {
      let h = c.slice(1); if (h.length === 3) h = h.split("").map((q) => q + q).join("");
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const m = c.match(/[\d.]+/g); return [+m[0], +m[1], +m[2]];
  }
  const css = (a, al) => al == null || al >= 1 ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
  function mix(a, b, k) { a = rgb(a); b = rgb(b); return css([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
  function shade(c, k) { return k >= 0 ? mix(c, "#fff6e4", k) : mix(c, "#0b0806", -k); }    // warm light, warm dark
  function alpha(c, al) { return css(rgb(c), al); }
  function lum(c) { const a = rgb(c); return (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) / 255; }

  // ---------------- deterministic noise ----------------
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rnd(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function vnoise(x, y, per, seed) {        // tileable value noise, period `per` cells
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const P = (i, j) => hash(((i % per) + per) % per, ((j % per) + per) % per, seed);
    return (P(xi, yi) * (1 - u) + P(xi + 1, yi) * u) * (1 - v) + (P(xi, yi + 1) * (1 - u) + P(xi + 1, yi + 1) * u) * v;
  }
  function fbm(x, y, per, seed, oct = 4) { let s = 0, a = 0.5, w = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, per, seed + i * 17); w += a; x *= 2; y *= 2; per *= 2; a *= 0.5; } return s / w; }

  // ---------------- canvases ----------------
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  // paint a tile pixel by pixel: f(x, y) -> [r, g, b, a]
  function pixTile(w, h, f) {
    const c = canvas(w, h), g = c.getContext("2d"), im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = f(x, y), o = (y * w + x) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[3] == null ? 255 : p[3]; }
    g.putImageData(im, 0, 0); return c;
  }

  // ---------------- materials: tileable textures, painted once ----------------
  // Each is a canvas tile in game pixels x SC; pat(g, name, scale, ox, oy) returns a CanvasPattern mapped so one tile
  // covers `tile * scale` game pixels, anchored at (ox, oy).
  const TEX = {};
  const tex = (name, make) => TEX[name] || (TEX[name] = make());
  const T = {
    // red brick in stretcher bond, each brick its own tone, recessed mortar, a little soot
    brick: () => tex("brick", () => {
      const W = 64, H = 64, bw = 16, bh = 8;
      return pixTile(W, H, (x, y) => {
        const row = Math.floor(y / bh), off = (row % 2) * bw / 2, bx = Math.floor((x + off) / bw), lx = (x + off) % bw, ly = y % bh;
        const mortar = lx < 1.4 || ly < 1.2;
        if (mortar) { const m = 150 + 30 * hash(x, y, 3); return [m * 0.86, m * 0.8, m * 0.7]; }
        const t = hash(bx, row, 7), n = fbm(x / 6, y / 6, 64 / 6, 11, 3);
        const base = t < 0.15 ? [118, 52, 38] : t < 0.3 ? [160, 84, 58] : t < 0.4 ? [104, 62, 50] : [140, 66, 46];
        const k = 0.82 + 0.3 * n + (ly < 2.5 ? 0.12 : 0) - (lx > bw - 2.5 ? 0.12 : 0);
        return [base[0] * k, base[1] * k, base[2] * k];
      });
    }),
    // pale dressed stone: large blocks of uneven length, fine tooling
    ashlar: () => tex("ashlar", () => {
      const W = 96, H = 48, bh = 12;
      return pixTile(W, H, (x, y) => {
        const row = Math.floor(y / bh), ly = y % bh, lens = [26, 20, 30, 20], off = [0, 13, 6, 19][row % 4];
        let xx = (x + off) % W, acc = 0, bi = 0; while (acc + lens[bi % 4] <= xx) { acc += lens[bi % 4]; bi++; }
        const lx = xx - acc, joint = lx < 1 || ly < 1;
        if (joint) return [96, 88, 76];
        const t = hash(bi, row, 21), n = fbm(x / 5, y / 5, W / 5, 23, 4);
        const k = 0.86 + 0.2 * n + 0.08 * t + (ly < 2 ? 0.1 : 0) - (ly > bh - 2 ? 0.1 : 0);
        return [214 * k, 200 * k, 172 * k];
      });
    }),
    // rough fieldstone for footings and walls
    fieldstone: () => tex("fieldstone", () => {
      const W = 64, H = 64;
      return pixTile(W, H, (x, y) => {
        // voronoi cells as stones
        let d1 = 9, d2 = 9, id = 0;
        const cx = Math.floor(x / 10), cy = Math.floor(y / 10);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const gx = cx + i, gy = cy + j, px = (gx + 0.15 + 0.7 * hash((gx + 7) % 7, (gy + 7) % 7, 31)) * 10 - x, py = (gy + 0.15 + 0.7 * hash((gx + 7) % 7, (gy + 7) % 7, 32)) * 10 - y;
          const d = Math.hypot(px, py); if (d < d1) { d2 = d1; d1 = d; id = hash((gx + 7) % 7, (gy + 7) % 7, 33); } else if (d < d2) d2 = d;
        }
        const edge = d2 - d1; if (edge < 1.1) return [52, 48, 42];
        const k = 0.75 + 0.35 * id + 0.12 * fbm(x / 4, y / 4, 16, 34, 3) + Math.min(0.15, (edge - 1.1) * 0.05);
        return [150 * k, 142 * k, 126 * k];
      });
    }),
    // slate shingles: overlapping courses, each slate a slightly different blue-grey, lit lower edges
    slate: () => tex("slate", () => {
      const W = 64, H = 48, sw = 8, sh = 6;
      return pixTile(W, H, (x, y) => {
        const row = Math.floor(y / sh), off = (row % 2) * sw / 2, sx = Math.floor((x + off) / sw), lx = (x + off) % sw, ly = y % sh;
        if (lx < 0.9) return [28, 30, 36];
        const t = hash(sx % 8, row % 8, 41), k = 0.75 + 0.3 * t + (ly > sh - 1.6 ? -0.35 : 0) + (ly < 1.2 ? 0.12 : 0) + 0.1 * fbm(x / 3, y / 3, 64 / 3, 42, 2);
        return [86 * k, 92 * k, 104 * k];
      });
    }),
    // copper sheet in standing seams, weathered to verdigris in streaks
    copper: () => tex("copper", () => {
      const W = 64, H = 64;
      return pixTile(W, H, (x, y) => {
        const seam = x % 10, n = fbm(x / 8, y / 14, 8, 51, 4), streak = fbm(x / 2.5, y / 30, 64 / 2.5, 52, 3);
        const g = Math.min(1, Math.max(0, (n - 0.35) * 2.2 + (streak - 0.5) * 0.9));
        let c = [176 + 40 * (1 - g), 104 + 70 * g, 60 + 80 * g]; c = [c[0] * (0.72 + 0.12 * g), c[1] * 0.95, c[2]];
        if (g > 0.2) c = [c[0] * 0.55 + 80 * 0.45, c[1] * 0.6 + 168 * 0.4, c[2] * 0.6 + 148 * 0.4];
        const k = seam < 1.2 ? 1.28 : seam < 2.2 ? 0.66 : 1;
        return [c[0] * k, c[1] * k, c[2] * k];
      });
    }),
    // riveted iron plates, dark, with rust blooms
    iron: () => tex("iron", () => {
      const W = 64, H = 64, pw = 32, ph = 16;
      return pixTile(W, H, (x, y) => {
        const row = Math.floor(y / ph), off = (row % 2) * pw / 2, lx = (x + off) % pw, ly = y % ph;
        const rust = Math.max(0, fbm(x / 9, y / 9, 64 / 9, 61, 4) - 0.55) * 2.5;
        let k = 0.85 + 0.18 * fbm(x / 3, y / 3, 64 / 3, 62, 2);
        if (lx < 1 || ly < 1) k = 0.45; else if (lx < 2 || ly < 2) k = 1.25;
        const rv = (Math.abs(lx - 3) < 1.3 || Math.abs(lx - pw + 3) < 1.3) && (ly % 5) > 1.6 && (ly % 5) < 3.4;
        if (rv) k = 1.45;
        return [(74 + 70 * rust) * k, (72 + 26 * rust) * k, (74 + 4 * rust) * k];
      });
    }),
    // weathered planks with grain and nail heads
    planks: () => tex("planks", () => {
      const W = 64, H = 64, pw = 8;
      return pixTile(W, H, (x, y) => {
        const p = Math.floor(x / pw), lx = x % pw, t = hash(p, 0, 71);
        const end = (y + Math.floor(hash(p, 1, 72) * 64)) % 64 < 1;
        if (lx < 1 || end) return [36, 24, 16];
        const grain = Math.sin((x * 0.6 + fbm(x / 4, y / 16, 16, 73, 3) * 9) * 2.2) * 0.07;
        const k = 0.78 + 0.28 * t + grain + 0.12 * fbm(x / 2, y / 8, 32, 74, 2) + (lx < 2 ? 0.1 : 0);
        return [128 * k, 92 * k, 60 * k];
      });
    }),
    // cobbled yard: rounded setts in rows
    cobbles: () => tex("cobbles", () => {
      const W = 64, H = 64, cw = 8, ch = 6;
      return pixTile(W, H, (x, y) => {
        const row = Math.floor(y / ch), off = (row % 2) * cw / 2, cx = Math.floor((x + off) / cw), lx = (x + off) % cw - cw / 2, ly = y % ch - ch / 2;
        const r = Math.hypot(lx / (cw / 2), ly / (ch / 2));
        if (r > 0.92) return [58, 52, 44];
        const t = hash(cx % 8, row % 11, 81), k = 0.72 + 0.28 * t + 0.25 * (1 - r) - 0.12 * Math.max(0, lx + ly) / 4;
        return [138 * k, 128 * k, 112 * k];
      });
    }),
    // reed thatch: dense downward strands with darker courses
    thatch: () => tex("thatch", () => {
      const W = 64, H = 32;
      return pixTile(W, H, (x, y) => {
        const strand = fbm(x / 0.9, y / 12, 64 / 0.9, 91, 2), course = (y % 8) < 1.5 ? 0.72 : 1;
        const k = (0.7 + 0.5 * strand) * course * (0.9 + 0.15 * fbm(x / 6, y / 6, 64 / 6, 92, 3));
        return [168 * k, 140 * k, 82 * k];
      });
    }),
    // furrowed bark
    bark: () => tex("bark", () => {
      const W = 32, H = 64;
      return pixTile(W, H, (x, y) => {
        const f = fbm(x / 2.2 + fbm(x / 8, y / 8, 4, 101, 2) * 3, y / 14, 32 / 2.2, 102, 3);
        const ridge = Math.pow(Math.abs(Math.sin(f * 9)), 0.6), k = 0.45 + 0.75 * ridge;
        return [104 * k, 80 * k, 58 * k];
      });
    }),
    // cushion moss
    moss: () => tex("moss", () => pixTile(48, 48, (x, y) => {
      const n = fbm(x / 3, y / 3, 16, 111, 4), d = hash(x, y, 112);
      const k = 0.6 + 0.6 * n + (d > 0.93 ? 0.3 : 0);
      return [78 * k, 104 * k, 46 * k];
    })),
    // packed earth with leaf litter, for Court plots
    earth: () => tex("earth", () => pixTile(64, 64, (x, y) => {
      const n = fbm(x / 5, y / 5, 64 / 5, 121, 4), d = hash(x, y, 122), l = fbm(x / 2, y / 2, 32, 123, 2);
      if (d > 0.985) return [150, 110, 54];
      const k = 0.7 + 0.45 * n;
      return l > 0.68 ? [96 * k, 82 * k, 40 * k] : [104 * k, 84 * k, 60 * k];
    })),

    // ---- Court surface detail. The grey tiles below are neutral (mid-grey = no change) and are laid over a form
    // that is already coloured and lit, with detail(): they add grain without touching its hue or its light. ----
    // weathered stone: broad mottling, fine crystal speckle, pits and a few hairline fractures
    grain: () => tex("grain", () => pixTile(64, 64, (x, y) => {
      const n = fbm(x / 7, y / 7, 64 / 7, 131, 4), f = fbm(x / 1.6, y / 1.6, 40, 132, 2), d = hash(x, y, 133);
      const crack = Math.abs(fbm(x / 9 + 3, y / 5, 64 / 9, 134, 3) - 0.5) < 0.012 ? -46 : 0;
      const v = 128 + (n - 0.5) * 70 + (f - 0.5) * 34 + (d > 0.965 ? 34 : d < 0.03 ? -40 : 0) + crack;
      return [v, v, v];
    })),
    // bone and ivory: long fibres running down the length, pores, a soft sheen and the odd split
    bonegrain: () => tex("bonegrain", () => pixTile(48, 64, (x, y) => {
      const fib = fbm(x / 0.8, y / 18, 60, 141, 3), n = fbm(x / 6, y / 6, 8, 142, 3), d = hash(x, y, 143);
      const split = Math.abs(fbm(x / 14, y / 3 + 7, 48 / 14, 144, 2) - 0.5) < 0.01 ? -40 : 0;
      const v = 128 + (fib - 0.5) * 40 + (n - 0.5) * 36 + (d > 0.975 ? -44 : 0) + split;
      return [v, v, v];
    })),
    // fungal flesh: soft vertical strings, as in a toadstool's stalk
    fibre: () => tex("fibre", () => pixTile(32, 64, (x, y) => {
      const s = fbm(x / 0.7 + fbm(x / 4, y / 16, 8, 151, 2) * 2, y / 22, 32 / 0.7, 152, 3), n = fbm(x / 5, y / 5, 32 / 5, 153, 2);
      const v = 128 + (s - 0.5) * 56 + (n - 0.5) * 26;
      return [v, v, v];
    })),
    // soft blotches and freckles for caps, eggs, petals and hide
    mottle: () => tex("mottle", () => pixTile(64, 64, (x, y) => {
      const n = fbm(x / 9, y / 9, 64 / 9, 161, 3), m = fbm(x / 3, y / 3, 64 / 3, 162, 2), d = hash(x, y, 163);
      const v = 128 + (n - 0.5) * 60 + (m - 0.5) * 22 + (d > 0.985 ? -30 : 0);
      return [v, v, v];
    })),
    // lichen: transparent tile of crusty rosettes, sage and sulphur, for stones that have stood a long time
    lichen: () => tex("lichen", () => pixTile(64, 64, (x, y) => {
      const n = fbm(x / 5, y / 5, 64 / 5, 171, 4), c = fbm(x / 11, y / 11, 64 / 11, 172, 2), e = fbm(x / 1.5, y / 1.5, 64 / 1.5, 173, 2);
      const a = Math.max(0, Math.min(1, (n - 0.6) * 7));
      if (a <= 0) return [0, 0, 0, 0];
      const rim = a < 0.5 ? 0.8 : 1, base = c > 0.52 ? [196, 196, 128] : [150, 172, 120];
      const k = (0.85 + 0.3 * e) * rim;
      return [base[0] * k, base[1] * k, base[2] * k, 210 * Math.min(1, a * 1.4)];
    })),
    // wicker: green-brown withies woven over and under in a basket weave, for nests, hurdles and bower walls
    wicker: () => tex("wicker", () => pixTile(48, 48, (x, y) => {
      const cw = 12, ch = 6, cx = Math.floor(x / cw), cy = Math.floor(y / ch), lx = x % cw, ly = y % ch;
      const over = (cx + cy) % 2 === 0, u = over ? ly / ch : lx / cw;                   // across the withy
      const round = Math.sin(u * Math.PI), t = hash(cx % 4, cy % 8, 181), gr = fbm(x / 2, y / 2, 24, 182, 2);
      if ((over ? ly : lx) < 0.8) return [36, 26, 14];
      const k = 0.45 + 0.7 * round + 0.12 * (gr - 0.5) + (t - 0.5) * 0.2;
      const base = t < 0.3 ? [120, 96, 56] : t < 0.6 ? [148, 118, 70] : [104, 88, 50];
      return [base[0] * k, base[1] * k, base[2] * k];
    })),
  };
  // lay a grey detail tile over whatever is already painted in (x, y, w, h), within the current clip: overlay keeps
  // hue and light and adds the grain. `a` scales its strength, `mode` is the blend.
  const DETAIL_MIN = 0.7;   // a texel must cover at least ~1.4 pixels of the 2x cache, or the grain aliases to noise
  function detail(g, x, y, w, h, mat, o = {}) {
    g.save(); g.globalAlpha = o.a == null ? 0.8 : o.a; g.globalCompositeOperation = o.mode || "overlay";
    g.fillStyle = pat(g, mat, Math.max(DETAIL_MIN, o.scale || 0.5), o.ox == null ? x : o.ox, o.oy == null ? y : o.oy, o.sy); g.fillRect(x, y, w, h);
    g.restore();
  }
  // a pattern from a texture, so one texture pixel spans `scale / SC` game pixels, anchored at (ox, oy)
  function pat(g, name, scale = 1, ox = 0, oy = 0, sy) {
    const p = g.createPattern(T[name](), "repeat");
    p.setTransform(new DOMMatrix().translate(ox, oy).scale(scale / SC, (sy == null ? scale : sy) / SC));
    return p;
  }

  // ---------------- lighting helpers ----------------
  // shade a face already filled with a material: a light ramp across it (lit left), dark toward its foot, a lit top
  // edge and a dark outline. `turn` (0..1) tilts the ramp for faces turned away from the light.
  function lightFace(g, x, y, w, h, o = {}) {
    const k = o.k == null ? 1 : o.k;
    let gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, `rgba(255,236,200,${0.12 * k})`); gr.addColorStop(0.45, "rgba(255,236,200,0)"); gr.addColorStop(1, `rgba(10,6,4,${0.28 * k + (o.turn || 0) * 0.3})`);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, `rgba(255,240,210,${0.1 * k})`); gr.addColorStop(0.55, "rgba(0,0,0,0)"); gr.addColorStop(1, `rgba(8,5,3,${0.42 * k})`);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  // soft contact shadow under a volume of width w sitting on y
  function contact(g, x, y, w, depth = 6, a = 0.5) {
    const gr = g.createLinearGradient(0, y - 1, 0, y + depth);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(x - 2, y - 1, w + 4, depth + 1);
  }
  // the shadow a box of footprint (x, y0..y1 at its front y1) and height h throws on the ground: to the right and a
  // little down. Shadows are drawn first, on the ground.
  const SHX = 0.55, SHY = 0.18;
  function castBox(g, x, yBack, w, yFront, h, a = 0.34) {
    const dx = h * SHX, dy = h * SHY;
    g.fillStyle = `rgba(6,8,4,${a})`;
    g.beginPath(); g.moveTo(x + w, yBack); g.lineTo(x + w + dx, yBack + dy); g.lineTo(x + w + dx, yFront + dy); g.lineTo(x + w, yFront); g.closePath(); g.fill();
  }
  function castEllipse(g, cx, cy, rx, ry, h, a = 0.32) {
    g.fillStyle = `rgba(6,8,4,${a})`;
    g.beginPath(); g.ellipse(cx + h * SHX * 0.6, cy + h * SHY * 0.6, rx + h * 0.18, ry, 0, 0, TAU); g.fill();
  }
  // a soft glow, added light
  function glow(g, x, y, r, c, a = 0.6) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r), q = rgb(c);
    gr.addColorStop(0, css(q, a)); gr.addColorStop(0.4, css(q, a * 0.35)); gr.addColorStop(1, css(q, 0));
    const op = g.globalCompositeOperation; g.globalCompositeOperation = "lighter";
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = op;
  }
  function ellipse(g, x, y, rx, ry, fill, stroke, lw = 1) { g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
  function poly(g, pts, fill, stroke, lw = 1) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); } }
  function line(g, x0, y0, x1, y1, c, w = 1, cap = "round") { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.stroke(); }
  function rrect(g, x, y, w, h, r, fill, stroke, lw = 1) { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
  const OUT = "rgba(18,12,8,.82)";      // the outline every form gets: dark warm brown, never black

  // ---------------- volumes ----------------
  // A wall: the front face of a block, `mat` a texture name or colour, from (x, top) w wide down to its foot at y.
  function wall(g, x, top, w, y, mat, o = {}) {
    const h = y - top;
    g.save(); g.beginPath(); g.rect(x, top, w, h); g.clip();
    g.fillStyle = TEX_NAMES.has(mat) ? pat(g, mat, o.scale || 1, x + (o.ox || 0), top) : mat; g.fillRect(x, top, w, h);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(x, top, w, h); }
    lightFace(g, x, top, w, h, o);
    if (o.ao !== false) { const gr = g.createLinearGradient(0, top, 0, top + 5); gr.addColorStop(0, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x, top, w, 5); }   // under the eaves
    g.restore();
    g.strokeStyle = OUT; g.lineWidth = 1; g.strokeRect(x + 0.5, top + 0.5, w - 1, h - 1);
  }
  const TEX_NAMES = new Set(Object.keys(T));
  // A flat top seen from above (a roof deck, a parapet walk, a platform), lit.
  function top(g, x, y0, w, y1, mat, o = {}) {
    g.save(); g.beginPath(); g.rect(x, y0, w, y1 - y0); g.clip();
    g.fillStyle = TEX_NAMES.has(mat) ? pat(g, mat, o.scale || 1, x, y0) : mat; g.fillRect(x, y0, w, y1 - y0);
    const gr = g.createLinearGradient(x, y0, x + w, y1); gr.addColorStop(0, "rgba(255,240,210,.2)"); gr.addColorStop(1, "rgba(0,0,0,.12)");
    g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0); g.restore();
    g.strokeStyle = OUT; g.lineWidth = 1; g.strokeRect(x + 0.5, y0 + 0.5, w - 1, y1 - y0 - 1);
  }
  // A gable roof with the ridge running east-west, seen from the south and above: the rear slope (foreshortened,
  // catching the light) from `back` to the ridge, the front slope from the ridge down to the eave at `eave`. The
  // ridge sits `rise` above where the slopes would meet flat. Gable ends (left/right triangles) are not visible.
  // Returns the ridge's y.
  function gable(g, x, back, w, eave, rise, mat, o = {}) {
    const mid = back + (eave - back) * 0.38, ridge = mid - rise, ov = o.over == null ? 3 : o.over, X0 = x - ov, X1 = x + w + ov;
    const tint = o.tint;
    // rear slope
    g.save(); poly(g, [[X0, back], [X1, back], [X1, ridge], [X0, ridge]]); g.clip();
    g.fillStyle = pat(g, mat, o.scale || 1, X0, back, (o.scale || 1) * 0.55); g.fillRect(X0, Math.min(back, ridge) - 2, X1 - X0, Math.abs(back - ridge) + 4);
    if (tint) { g.fillStyle = tint; g.fillRect(X0, ridge - 50, X1 - X0, 100); }
    g.fillStyle = "rgba(255,240,205,.22)"; g.fillRect(X0, ridge - 50, X1 - X0, 100); g.restore();
    // front slope
    g.save(); poly(g, [[X0, ridge], [X1, ridge], [X1, eave], [X0, eave]]); g.clip();
    g.fillStyle = pat(g, mat, o.scale || 1, X0, ridge); g.fillRect(X0, ridge, X1 - X0, eave - ridge);
    if (tint) { g.fillStyle = tint; g.fillRect(X0, ridge, X1 - X0, eave - ridge); }
    let gr = g.createLinearGradient(0, ridge, 0, eave); gr.addColorStop(0, "rgba(255,236,200,.08)"); gr.addColorStop(1, "rgba(0,0,0,.32)");
    g.fillStyle = gr; g.fillRect(X0, ridge, X1 - X0, eave - ridge);
    gr = g.createLinearGradient(X0, 0, X1, 0); gr.addColorStop(0, "rgba(255,236,200,.1)"); gr.addColorStop(1, "rgba(0,0,0,.18)");
    g.fillStyle = gr; g.fillRect(X0, ridge, X1 - X0, eave - ridge); g.restore();
    // ridge cap, eave line, outline
    line(g, X0, ridge, X1, ridge, o.ridgeCol || "rgba(40,30,22,.95)", 2.2, "butt");
    line(g, X0, ridge - 0.8, X1, ridge - 0.8, "rgba(255,238,210,.35)", 0.9, "butt");
    line(g, X0, eave - 0.5, X1, eave - 0.5, "rgba(255,240,210,.22)", 1, "butt");
    poly(g, [[X0, Math.min(back, ridge)], [X1, Math.min(back, ridge)], [X1, eave], [X0, eave]], null, OUT, 1);
    return ridge;
  }
  // A hipped roof: like a gable, but the ends slope too (two lit/shaded triangles at the sides).
  function hip(g, x, back, w, eave, rise, mat, o = {}) {
    const ov = o.over == null ? 3 : o.over, X0 = x - ov, X1 = x + w + ov, mid = back + (eave - back) * 0.4, ridge = mid - rise, inset = Math.min((X1 - X0) * 0.32, (eave - back) * 0.7);
    const R0 = X0 + inset, R1 = X1 - inset, tint = o.tint;
    const face = (pts, light, sy) => {
      g.save(); poly(g, pts); g.clip();
      g.fillStyle = pat(g, mat, o.scale || 1, X0, ridge, (o.scale || 1) * (sy || 1)); g.fillRect(X0 - 2, ridge - 60, X1 - X0 + 4, eave - ridge + 70);
      if (tint) { g.fillStyle = tint; g.fillRect(X0 - 2, ridge - 60, X1 - X0 + 4, eave - ridge + 70); }
      g.fillStyle = light; g.fillRect(X0 - 2, ridge - 60, X1 - X0 + 4, eave - ridge + 70); g.restore();
      poly(g, pts, null, "rgba(20,14,10,.55)", 0.8);
    };
    face([[X0, back], [X1, back], [R1, ridge], [R0, ridge]], "rgba(255,240,205,.22)", 0.55);            // rear
    face([[X0, back], [R0, ridge], [X0 + inset * 0.15, eave], [X0, eave]], "rgba(255,240,205,.16)");    // west end, lit
    face([[X1, back], [R1, ridge], [X1 - inset * 0.15, eave], [X1, eave]], "rgba(0,0,0,.34)");          // east end, shaded
    face([[R0, ridge], [R1, ridge], [X1 - inset * 0.15, eave], [X0 + inset * 0.15, eave]], "rgba(0,0,0,.08)");   // front
    const gr = g.createLinearGradient(0, ridge, 0, eave); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.25)");
    g.fillStyle = gr; poly(g, [[R0, ridge], [R1, ridge], [X1 - inset * 0.15, eave], [X0 + inset * 0.15, eave]]); g.fill();
    line(g, R0, ridge, R1, ridge, o.ridgeCol || "rgba(40,30,22,.95)", 2, "butt");
    line(g, R0, ridge - 0.7, R1, ridge - 0.7, "rgba(255,238,210,.35)", 0.8, "butt");
    poly(g, [[X0, back], [X1, back], [X1, eave], [X0, eave]], null, OUT, 1);
    return ridge;
  }
  // A vertical cylinder (tower, tank, silo, trunk) standing on y: lit left, dark right, elliptic top seen from above.
  function cylinder(g, cx, y, r, h, mat, o = {}) {
    const ry = r * (o.squash || 0.42), topY = y - h;
    g.save(); g.beginPath(); g.moveTo(cx - r, topY); g.lineTo(cx - r, y); g.ellipse(cx, y, r, ry, 0, Math.PI, 0, true); g.lineTo(cx + r, topY); g.closePath(); g.clip();
    g.fillStyle = TEX_NAMES.has(mat) ? pat(g, mat, o.scale || 1, cx - r, topY) : mat; g.fillRect(cx - r - 1, topY - 1, r * 2 + 2, h + ry + 2);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(cx - r - 1, topY - 1, r * 2 + 2, h + ry + 2); }
    const gr = g.createLinearGradient(cx - r, 0, cx + r, 0);
    gr.addColorStop(0, "rgba(0,0,0,.25)"); gr.addColorStop(0.18, "rgba(255,240,210,.22)"); gr.addColorStop(0.38, "rgba(255,240,210,.06)"); gr.addColorStop(0.75, "rgba(0,0,0,.25)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = gr; g.fillRect(cx - r - 1, topY - 1, r * 2 + 2, h + ry + 2);
    const gv = g.createLinearGradient(0, topY, 0, y + ry); gv.addColorStop(0.6, "rgba(0,0,0,0)"); gv.addColorStop(1, "rgba(0,0,0,.35)");
    g.fillStyle = gv; g.fillRect(cx - r - 1, topY - 1, r * 2 + 2, h + ry + 2);
    g.restore();
    g.beginPath(); g.moveTo(cx - r, topY); g.lineTo(cx - r, y); g.ellipse(cx, y, r, ry, 0, Math.PI, 0, true); g.lineTo(cx + r, topY); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    if (o.cap !== false) {
      const capCol = o.cap || "#6a6058";
      ellipse(g, cx, topY, r, ry, typeof capCol === "string" && TEX_NAMES.has(capCol) ? pat(g, capCol, o.scale || 1, cx - r, topY - ry) : capCol);
      const gc = g.createLinearGradient(cx - r, topY - ry, cx + r, topY + ry); gc.addColorStop(0, "rgba(255,240,210,.3)"); gc.addColorStop(1, "rgba(0,0,0,.25)");
      ellipse(g, cx, topY, r, ry, gc, OUT, 1);
    }
    return topY;
  }
  // a dome or a cupola on a ring at (cx, y), radius r, rising h
  function dome(g, cx, y, r, h, mat, o = {}) {
    const ry = r * 0.42;
    g.save(); g.beginPath(); g.moveTo(cx - r, y); g.bezierCurveTo(cx - r, y - h * 1.1, cx + r, y - h * 1.1, cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.closePath(); g.clip();
    g.fillStyle = TEX_NAMES.has(mat) ? pat(g, mat, o.scale || 1, cx - r, y - h) : mat; g.fillRect(cx - r, y - h - 2, r * 2, h + ry + 4);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(cx - r, y - h - 2, r * 2, h + ry + 4); }
    const gr = g.createRadialGradient(cx - r * 0.38, y - h * 0.62, 0, cx, y - h * 0.3, r * 1.25);
    gr.addColorStop(0, "rgba(255,246,222,.55)"); gr.addColorStop(0.3, "rgba(255,240,210,.1)"); gr.addColorStop(0.75, "rgba(0,0,0,.25)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = gr; g.fillRect(cx - r, y - h - 2, r * 2, h + ry + 4);
    if (o.ribs) { g.strokeStyle = "rgba(20,14,10,.35)"; g.lineWidth = 0.8; for (let i = 1; i < o.ribs; i++) { const k = -1 + 2 * i / o.ribs; g.beginPath(); g.moveTo(cx + k * r, y + Math.sqrt(1 - k * k) * ry); g.quadraticCurveTo(cx + k * r * 0.75, y - h * 0.8, cx, y - h * 0.83); g.stroke(); } }
    g.restore();
    g.beginPath(); g.moveTo(cx - r, y); g.bezierCurveTo(cx - r, y - h * 1.1, cx + r, y - h * 1.1, cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    return y - h * 0.83;
  }
  // a cone roof (turret cap) of radius r on a ring at (cx, y), apex h above
  function cone(g, cx, y, r, h, mat, o = {}) {
    const ry = r * 0.42;
    g.save(); g.beginPath(); g.moveTo(cx - r, y); g.lineTo(cx, y - h); g.lineTo(cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.closePath(); g.clip();
    g.fillStyle = TEX_NAMES.has(mat) ? pat(g, mat, o.scale || 0.8, cx - r, y - h) : mat; g.fillRect(cx - r, y - h, r * 2, h + ry + 2);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(cx - r, y - h, r * 2, h + ry + 2); }
    const gr = g.createLinearGradient(cx - r, 0, cx + r, 0); gr.addColorStop(0, "rgba(255,240,210,.12)"); gr.addColorStop(0.3, "rgba(255,240,210,.28)"); gr.addColorStop(0.65, "rgba(0,0,0,.2)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = gr; g.fillRect(cx - r, y - h, r * 2, h + ry + 2); g.restore();
    g.beginPath(); g.moveTo(cx - r, y); g.lineTo(cx, y - h); g.lineTo(cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    return y - h;
  }


  // A barrel vault of iron and glass lying along x (a conservatory or gallery roof), from x to x+w, its springing
  // line at y (front) and back edge at yb, rising h: glazing with iron ribs and purlins, lit glass, warm light inside.
  function glassVault(g, x, yb, w, y, h, o = {}) {
    const path = () => { g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x, y - h * 1.3, x, yb - h * 0.2, x + 4, yb); g.lineTo(x + w - 4, yb); g.bezierCurveTo(x + w, yb - h * 0.2, x + w, y - h * 1.3, x + w, y); g.closePath(); };
    path(); g.save(); g.clip();
    const gr = g.createLinearGradient(0, yb, 0, y); gr.addColorStop(0, "#8fb8c8"); gr.addColorStop(0.45, "#d8f0f0"); gr.addColorStop(0.55, "#6a8a98"); gr.addColorStop(1, "#2a3a44");
    g.fillStyle = gr; g.fillRect(x, yb - h, w, y - yb + h);
    if (o.warm !== false) { const wg = g.createRadialGradient(x + w / 2, y - 2, 0, x + w / 2, y - 2, w * 0.5); wg.addColorStop(0, "rgba(255,200,110,.55)"); wg.addColorStop(1, "rgba(255,160,60,0)"); g.fillStyle = wg; g.fillRect(x, yb - h, w, y - yb + h); }
    // ribs across, purlins along
    const ribs = o.ribs || Math.round(w / 6);
    for (let i = 0; i <= ribs; i++) { const xx = x + 2 + (w - 4) * i / ribs; line(g, xx, yb, xx, y, "#2a2622", 1.1, "butt"); line(g, xx - 0.5, yb, xx - 0.5, y, "rgba(255,240,210,.25)", 0.4, "butt"); }
    for (let j = 1; j < 4; j++) { const yy = yb + (y - yb) * j / 4; line(g, x, yy, x + w, yy, "rgba(30,28,26,.8)", 0.7, "butt"); }
    // sky reflection band
    g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x, yb + (y - yb) * 0.38, w, (y - yb) * 0.1);
    g.restore();
    path(); g.strokeStyle = OUT; g.lineWidth = 1.1; g.stroke();
    line(g, x + 4, yb, x + w - 4, yb, "#3a3430", 1.6, "butt");
  }
  // A dome roofed in overlapping leaf scales (the Court's living roofs), on a ring at (cx, y), radius r, rising h.
  function leafDome(g, cx, y, r, h, o = {}) {
    const pal = o.pal || ["#2a4418", "#3f6424", "#5c8a32", "#86b048"], ry = r * 0.42;
    const path = () => { g.beginPath(); g.moveTo(cx - r, y); g.bezierCurveTo(cx - r, y - h * 1.15, cx + r, y - h * 1.15, cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.closePath(); };
    path(); g.fillStyle = pal[1]; g.fill();
    g.save(); path(); g.clip();
    const R = rnd(o.seed || 5), rows = Math.max(4, Math.round(h / 3));
    for (let j = 0; j < rows; j++) {
      const v = j / rows, yy = y - h * 0.86 * (1 - v) + ry * v * 0.6, half = r * Math.sqrt(Math.max(0, 1 - (1 - v) * (1 - v))) * 1.02 + 1, n = Math.max(3, Math.round(half / 2.2));
      for (let i = 0; i <= n * 2; i++) {
        const xx = cx - half + (2 * half) * (i + (j % 2) * 0.5) / (n * 2), lk = ((cx - xx) / r * 0.6 + (1 - v) * 0.5 + 0.4);
        const ci = Math.max(0, Math.min(pal.length - 1, Math.round(lk * (pal.length - 1) + (R() - 0.5))));
        g.save(); g.translate(xx, yy); g.rotate((xx - cx) / r * 0.5);
        g.beginPath(); g.moveTo(0, -2.6); g.quadraticCurveTo(2.2, 0, 0, 2.8); g.quadraticCurveTo(-2.2, 0, 0, -2.6); g.fillStyle = pal[ci]; g.fill();
        g.strokeStyle = "rgba(14,22,8,.45)"; g.lineWidth = 0.4; g.stroke(); line(g, 0, -1.8, 0, 2, "rgba(0,0,0,.2)", 0.3); g.restore();
      }
    }
    const gr = g.createRadialGradient(cx - r * 0.4, y - h * 0.7, 0, cx, y - h * 0.3, r * 1.3); gr.addColorStop(0, "rgba(255,250,200,.25)"); gr.addColorStop(0.6, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
    g.fillStyle = gr; g.fillRect(cx - r, y - h * 1.2, 2 * r, h * 1.2 + ry + 2);
    g.restore(); path(); g.strokeStyle = "rgba(14,22,8,.85)"; g.lineWidth = 1; g.stroke();
    return y - h * 0.86;
  }

  // ---------------- architectural parts ----------------
  // a window: frame, sill, glazing bars, warm lit glass with a reflection; arched: a round head
  function win(g, x, y, w, h, o = {}) {
    const lit = o.lit !== false, frame = o.frame || "#e8dcc0", arched = o.arched;
    const path = () => { g.beginPath(); if (arched) { g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); } else g.rect(x, y, w, h); };
    // recess shadow
    path(); g.fillStyle = "rgba(0,0,0,.55)"; g.fill();
    g.save(); g.translate(0.6, 0.6); path(); g.restore();
    const gr = g.createLinearGradient(0, y, 0, y + h);
    if (lit) { gr.addColorStop(0, o.glass || "#ffd88a"); gr.addColorStop(1, o.glass2 || "#d0782c"); } else { gr.addColorStop(0, "#3a4a5a"); gr.addColorStop(1, "#141c26"); }
    g.fillStyle = gr; g.fill();
    // reflection streak
    g.save(); g.clip(); g.fillStyle = lit ? "rgba(255,255,230,.35)" : "rgba(170,200,230,.25)"; g.beginPath(); g.moveTo(x, y + h * 0.55); g.lineTo(x + w * 0.6, y); g.lineTo(x + w * 0.85, y); g.lineTo(x, y + h * 0.85); g.fill(); g.restore();
    path(); g.strokeStyle = frame; g.lineWidth = o.fw || 1.1; g.stroke();
    if (w > 3.5) { line(g, x + w / 2, y + (arched ? w / 2 - 0.5 : 0.5), x + w / 2, y + h - 0.5, alpha(frame, 0.85), 0.7, "butt"); }
    if (h > 6) line(g, x + 0.5, y + h * (arched ? 0.62 : 0.5), x + w - 0.5, y + h * (arched ? 0.62 : 0.5), alpha(frame, 0.85), 0.7, "butt");
    if (o.sill !== false) { rrect(g, x - 1, y + h, w + 2, 1.6, 0.4, o.sillCol || "#d8ccb0", OUT, 0.5); }
    if (o.lintel) rrect(g, x - 1, y - 2, w + 2, 2, 0.4, o.lintel, OUT, 0.5);
  }
  function winRow(g, x, y, w, n, ww, hh, o) { for (let i = 0; i < n; i++) win(g, x + (i + 0.5) * w / n - ww / 2, y, ww, hh, o); }
  // a door: dark panelled leaves under an arch or lintel, steps in front
  function door(g, cx, y, w, h, o = {}) {
    const x = cx - w / 2, arched = o.arched !== false;
    const path = () => { g.beginPath(); g.moveTo(x, y); if (arched) { g.lineTo(x, y - h + w / 2); g.arc(cx, y - h + w / 2, w / 2, Math.PI, 0); } else { g.lineTo(x, y - h); g.lineTo(x + w, y - h); } g.lineTo(x + w, y); g.closePath(); };
    path(); g.fillStyle = o.open ? "#ffc56a" : (o.wood || "#4a2c18"); g.fill();
    if (!o.open) {
      g.save(); path(); g.clip(); g.fillStyle = pat(g, "planks", 0.6, x, y - h); g.globalAlpha = 0.6; g.fillRect(x, y - h, w, h); g.globalAlpha = 1;
      const gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, "rgba(0,0,0,.5)"); gr.addColorStop(1, "rgba(0,0,0,.1)"); g.fillStyle = gr; g.fillRect(x, y - h, w, h); g.restore();
      line(g, cx, y - h + (arched ? w / 2 : 0), cx, y, "rgba(0,0,0,.6)", 0.8);
      circle(g, cx - 1.3, y - h * 0.42, 0.6, "#e0c070"); circle(g, cx + 1.3, y - h * 0.42, 0.6, "#e0c070");
    } else { g.save(); path(); g.clip(); glowIn(g, cx, y - h * 0.4, w); g.restore(); }
    path(); g.strokeStyle = o.frame || "#d8ccb0"; g.lineWidth = o.fw || 1.6; g.stroke();
    if (o.steps !== false) { rrect(g, x - 2, y - 0.5, w + 4, 2, 0.5, "#a49c8c", OUT, 0.5); rrect(g, x - 3.5, y + 1.3, w + 7, 2, 0.5, "#8e8676", OUT, 0.5); }
  }
  function glowIn(g, x, y, r) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,240,190,.6)"); gr.addColorStop(1, "rgba(255,160,60,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  function circle(g, x, y, r, fill, stroke, lw = 1) { g.beginPath(); g.arc(x, y, Math.max(0.01, r), 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } }
  // a horizontal moulding (cornice, string course, plinth), lit on top
  function moulding(g, x, y, w, h, col) {
    rrect(g, x, y, w, h, Math.min(1, h / 3), col, OUT, 0.7);
    line(g, x + 0.5, y + 0.6, x + w - 0.5, y + 0.6, "rgba(255,246,226,.55)", 0.8, "butt");
    line(g, x + 0.5, y + h + 0.8, x + w - 0.5, y + h + 0.8, "rgba(0,0,0,.35)", 1.2, "butt");
  }
  // a chimney stack standing on a roof at foot y: brick, a stone cap, pots
  function chimney(g, x, y, w, h, o = {}) {
    wall(g, x, y - h, w, y, o.mat || "brick", { ao: false, scale: 0.7 });
    moulding(g, x - 1, y - h - 2, w + 2, 2.4, o.cap || "#b8ae98");
    const n = o.pots || 1;
    for (let i = 0; i < n; i++) { const px = x + (i + 0.5) * w / n; cylinder(g, px, y - h - 2, Math.min(2, w / n / 2.4), 3, "#8a5a3a", { cap: "#1a1410" }); }
  }
  // a pipe run with flanges, from (x0,y0) to (x1,y1)
  function pipe(g, x0, y0, x1, y1, r, col = "#8a6a3a", o = {}) {
    const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    line(g, x0, y0, x1, y1, OUT, r * 2 + 1.4, "butt");
    line(g, x0, y0, x1, y1, col, r * 2, "butt");
    line(g, x0 - nx * r * 0.45, y0 - ny * r * 0.45 - 0.3, x1 - nx * r * 0.45, y1 - ny * r * 0.45 - 0.3, "rgba(255,240,200,.45)", Math.max(0.6, r * 0.55), "butt");
    line(g, x0 + nx * r * 0.55, y0 + ny * r * 0.55, x1 + nx * r * 0.55, y1 + ny * r * 0.55, "rgba(0,0,0,.35)", Math.max(0.5, r * 0.5), "butt");
    const fl = o.flanges == null ? Math.floor(L / 12) : o.flanges;
    for (let i = 1; i <= fl; i++) { const k = i / (fl + 1), fx = x0 + (x1 - x0) * k, fy = y0 + (y1 - y0) * k; line(g, fx - nx * r * 1.4, fy - ny * r * 1.4, fx + nx * r * 1.4, fy + ny * r * 1.4, shade(col, -0.35), 1.6, "butt"); line(g, fx - nx * r * 1.4, fy - ny * r * 1.4, fx + nx * r * 1.4, fy + ny * r * 1.4, shade(col, 0.3), 0.5, "butt"); }
  }
  // a pressure gauge
  function gauge(g, x, y, r) { circle(g, x, y, r + 0.8, "#b08a3c", OUT, 0.6); circle(g, x, y, r, "#f2e8cc"); line(g, x, y, x + r * 0.6, y - r * 0.5, "#8a1a10", 0.6); circle(g, x, y, 0.5, "#222"); }
  // a brass rivet row along a line
  function rivets(g, x0, y0, x1, y1, n, c = "#d8b870") { for (let i = 0; i <= n; i++) { const k = i / n; circle(g, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 0.55, c); } }
  // a hanging banner in the owner's colour with a device; static (the sway is in anim)
  function banner(g, x, y, w, h, col, device = "gear", sway = 0) {
    const c = rgb(col);
    line(g, x - 1, y, x + w + 1, y, "#3a2a18", 1.6, "round");
    circle(g, x - 1, y, 0.9, "#d8b870"); circle(g, x + w + 1, y, 0.9, "#d8b870");
    const pts = [[x, y], [x + w, y], [x + w + sway, y + h], [x + w / 2 + sway, y + h - w * 0.35], [x + sway, y + h]];
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, shade(css(c), 0.12)); gr.addColorStop(0.6, css(c)); gr.addColorStop(1, shade(css(c), -0.4));
    poly(g, pts, gr, shade(css(c), -0.65), 0.7);
    line(g, x + 0.8, y + 1.2, x + w - 0.8, y + 1.2, "rgba(240,210,140,.8)", 0.6, "butt");
    const cx = x + w / 2 + sway * 0.45, cy = y + h * 0.42, r = w * 0.26;
    if (device === "gear") { gearShape(g, cx, cy, r, 8, "rgba(240,214,150,.9)"); circle(g, cx, cy, r * 0.35, css(c)); }
    else if (device === "leaf") { g.fillStyle = "rgba(236,232,200,.85)"; g.beginPath(); g.ellipse(cx, cy, r * 0.5, r, 0, 0, TAU); g.fill(); line(g, cx, cy - r, cx, cy + r, css(c), 0.5); }
  }
  function gearShape(g, cx, cy, r, n, fill) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r * 0.78 : r; const a0 = a - TAU / (n * 4) * 0.5, a1 = a + TAU / (n * 4) * 0.5; g.lineTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr); g.lineTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr); }
    g.closePath(); g.fillStyle = fill; g.fill();
  }
  // a flagpole with a team pennant (the cloth itself is animated: call pennant in anim)
  function flagpole(g, x, y, h) { line(g, x + 0.6, y, x + 0.6, y - h, "rgba(0,0,0,.4)", 1.6); line(g, x, y, x, y - h, "#3a3028", 1.3); circle(g, x, y - h, 1.1, "#e0c070", OUT, 0.4); }
  function pennant(g, x, y, col, t, len = 12, w = 6) {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([x + u * len, y + Math.sin(t * 5 - u * 4) * 1.4 * u]); }
    for (let i = 8; i >= 0; i--) { const u = i / 8; pts.push([x + u * len, y + w * (1 - u * 0.55) + Math.sin(t * 5 - u * 4 + 0.4) * 1.4 * u]); }
    const gr = g.createLinearGradient(x, y, x + len, y + w); gr.addColorStop(0, shade(col, 0.15)); gr.addColorStop(1, shade(col, -0.3));
    poly(g, pts, gr, alpha(shade(col, -0.7), 0.8), 0.6);
  }
  // ---------------- ground ----------------
  // Concord plot: cobbled yard, a kerb, drains and worn wheel ruts toward the door, a team-colour kerb line at the front
  function yardConcord(g, s, col, o = {}) {
    const m = o.margin == null ? 2 : o.margin;
    g.save(); rrect(g, m, m, s - 2 * m, s - 2 * m, 3); g.clip();
    g.fillStyle = pat(g, "cobbles", 0.9, 0, 0); g.fillRect(0, 0, s, s);
    // wear: lighter where feet go, darker grime by the walls
    for (let i = 0; i < 10; i++) { const x = hash(i, s, 131) * s, y = hash(i, s, 132) * s, r = 6 + hash(i, s, 133) * 12; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${hash(i, s, 134) < 0.5 ? "30,24,16" : "220,200,170"},.14)`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    const vg = g.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.25)"); g.fillStyle = vg; g.fillRect(0, 0, s, s);
    g.restore();
    // kerb stones
    rrect(g, m, m, s - 2 * m, s - 2 * m, 3, null, "#9a9282", 2.2);
    rrect(g, m - 0.8, m - 0.8, s - 2 * m + 1.6, s - 2 * m + 1.6, 3.6, null, OUT, 0.8);
    for (let x = m + 6; x < s - m; x += 8) line(g, x, s - m - 1.2, x, s - m + 1.2, "rgba(0,0,0,.35)", 0.7);
    // owner's colour: a painted kerb along the front and two bollards
    line(g, m + 3, s - m, s - m - 3, s - m, col, 2.4, "butt");
    line(g, m + 3, s - m - 1, s - m - 3, s - m - 1, "rgba(255,255,255,.25)", 0.6, "butt");
    for (const x of [m + 2.5, s - m - 2.5]) { cylinder(g, x, s - m + 1, 1.8, 4, "#3a3430", { cap: col }); }
  }
  // Court plot: soft earth with moss, roots, fallen leaves, pebbles, flowers; no hard edge
  function yardCourt(g, s, col, o = {}) {
    const m = o.margin == null ? 1 : o.margin, cx = s / 2, cy = s / 2;
    g.save();
    g.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = s * (0.5 - m / s) * (0.9 + 0.1 * hash(i, s, 141)); g.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r); } g.closePath();
    g.clip();
    g.fillStyle = pat(g, "earth", 0.9); g.fillRect(0, 0, s, s);
    // moss patches
    for (let i = 0; i < 9; i++) {
      const a = hash(i, s, 142) * TAU, d = s * (0.18 + 0.3 * hash(i, s, 143)), r = s * (0.08 + 0.1 * hash(i, s, 144));
      g.save(); g.globalAlpha = 0.75; g.beginPath(); for (let k = 0; k < 12; k++) { const b = k / 12 * TAU, rr = r * (0.7 + 0.5 * hash(k, i, 145)); g.lineTo(cx + Math.cos(a) * d + Math.cos(b) * rr, cy + Math.sin(a) * d + Math.sin(b) * rr * 0.8); } g.closePath(); g.fillStyle = pat(g, "moss", 0.8); g.fill(); g.restore();
    }
    const vg = g.createRadialGradient(cx, cy, s * 0.15, cx, cy, s * 0.55); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.35)"); g.fillStyle = vg; g.fillRect(0, 0, s, s);
    g.restore();
    // edge: grass tufts all round, a few pebbles and flowers
    const R = rnd(s * 7 + 3);
    for (let i = 0; i < s * 0.9; i++) {
      const a = R() * TAU, r = s * 0.5 * (0.86 + 0.12 * R()), x = cx + Math.cos(a) * r * 1.02, y = cy + Math.sin(a) * r;
      tuft(g, x, y, 2 + R() * 2.2, R);
    }
    for (let i = 0; i < s * 0.12; i++) { const x = m + 4 + R() * (s - 2 * m - 8), y = m + 4 + R() * (s - 2 * m - 8); ellipse(g, x, y, 1 + R() * 1.4, 0.8 + R(), "#8e8676", OUT, 0.4); }
    for (let i = 0; i < s * 0.1; i++) { const a = R() * TAU, r = s * 0.42 * R() + s * 0.06, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.9; flower(g, x, y, R() < 0.5 ? "#f2e6f0" : R() < 0.5 ? "#e9d870" : alpha(col, 0.95), 0.9 + R() * 0.6); }
    // The owner's fairy ring. Grown buildings carry little paint, so without it a blue, a purple and a teal Court
    // looked alike: the plot's ground is soaked in the colour toward its rim, a wide band of team-coloured moss runs
    // round it with a glowing inner edge, and standing lights (colour-capped toadstools and glowing rune-gems) ring
    // the sides and front. It is drawn with the plot, so it also shows while the building is still growing.
    const rim = (k) => { g.beginPath(); for (let i = 0; i <= 56; i++) { const a = i / 56 * TAU, r = s * (0.5 - m / s) * k; g.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r); } };
    g.save(); rim(0.97); g.clip();
    const wash = g.createRadialGradient(cx, cy, s * 0.18, cx, cy, s * 0.5); wash.addColorStop(0, alpha(col, 0)); wash.addColorStop(0.7, alpha(col, 0.2)); wash.addColorStop(1, alpha(col, 0.5));
    g.fillStyle = wash; g.fillRect(0, 0, s, s); g.restore();
    g.save(); g.lineJoin = "round";
    rim(0.95); g.strokeStyle = alpha(shade(col, -0.6), 0.9); g.lineWidth = Math.max(3.4, s * 0.07); g.stroke();
    rim(0.95); g.strokeStyle = col; g.lineWidth = Math.max(2.4, s * 0.05); g.stroke();
    rim(0.9); g.strokeStyle = alpha(shade(col, 0.45), 0.6); g.lineWidth = Math.max(0.8, s * 0.014); g.stroke();
    rim(0.86); g.strokeStyle = alpha(col, 0.35); g.lineWidth = Math.max(1.4, s * 0.03); g.stroke();
    g.restore();
    const nShroom = Math.max(6, Math.round(s / 7)), RS = rnd(s * 13 + 5);
    for (let i = 0; i < nShroom; i++) {
      const a = (i + 0.3 * RS()) / nShroom * TAU;
      if (Math.sin(a) < -0.35) continue;                 // the back of the ring is under the building anyway
      const r = s * (0.5 - m / s) * 0.95, x = cx + Math.cos(a) * r * 1.02, y = cy + Math.sin(a) * r, sz = Math.max(1.8, s * 0.026) * (0.8 + 0.5 * RS());
      mushroom(g, x, y, sz, sz * 1.1, col, null);
    }
    // rune-gems on little stone plinths, eight round the ring (the back ones hide behind the building)
    const nG = 8;
    for (let i = 0; i < nG; i++) {
      const a = (i + 0.5) / nG * TAU;
      if (Math.sin(a) < -0.5) continue;
      const r = s * (0.5 - m / s) * 0.95, x = cx + Math.cos(a) * r * 1.02, y = cy + Math.sin(a) * r, h = Math.max(3.2, s * 0.05);
      ellipse(g, x, y + 0.6, h * 0.55, h * 0.22, "rgba(0,0,0,.4)");
      poly(g, [[x - h * 0.34, y], [x - h * 0.26, y - h * 0.5], [x + h * 0.26, y - h * 0.5], [x + h * 0.34, y]], "#8a8476", OUT, 0.5);
      glow(g, x, y - h * 0.9, h * 1.9, col, 0.7);
      crystal(g, x, y - h * 0.45, h * 0.95, h * 0.5, col);
    }
  }
  function tuft(g, x, y, h, R) {
    const n = 4;
    for (let i = 0; i < n; i++) { const dx = (i - n / 2) * 0.9 + (R() - 0.5), tip = x + dx * 1.8; g.beginPath(); g.moveTo(x + dx * 0.4, y); g.quadraticCurveTo(x + dx, y - h * 0.6, tip, y - h); g.strokeStyle = i % 2 ? "#4a6a2a" : "#6f8f3a"; g.lineWidth = 0.9; g.stroke(); }
  }
  function flower(g, x, y, c, r = 1) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; circle(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, r * 0.7, c); } circle(g, x, y, r * 0.5, "#e8b030"); }

  // ---------------- Court parts ----------------
  // a leaf mass: dozens of individual leaves, lit from the top-left, darker inside, a few bright rims
  function foliage(g, cx, cy, rx, ry, o = {}) {
    const R = rnd(o.seed || ((cx * 31 + cy * 17) | 0)), pal = o.pal || ["#2a4418", "#3f6424", "#5c8a32", "#86b048", "#b4d468"];
    // body
    const gr = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.4, rx * 0.1, cx, cy, Math.max(rx, ry) * 1.1);
    gr.addColorStop(0, pal[2]); gr.addColorStop(0.6, pal[1]); gr.addColorStop(1, pal[0]);
    g.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, k = 0.86 + 0.2 * R(); g.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); } g.closePath(); g.fillStyle = gr; g.fill();
    g.strokeStyle = "rgba(14,22,8,.7)"; g.lineWidth = 0.8; g.stroke();
    // leaves, back to front so lit ones are on top at the upper left
    const n = o.n || Math.round((rx * ry) / 5);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R()), x = cx + Math.cos(a) * rx * d * 0.96, y = cy + Math.sin(a) * ry * d * 0.96;
      const lightK = ((cx - x) / rx * 0.55 + (cy - y) / ry * 0.75 + 1) / 2;     // 0 dark (lower right) .. 1 lit (upper left)
      const ci = Math.max(0, Math.min(pal.length - 1, Math.round(lightK * (pal.length - 1) + (R() - 0.5) * 1.4)));
      const L = (o.leaf || 2.2) * (0.7 + 0.6 * R()), ang = R() * TAU;
      g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.ellipse(0, 0, L, L * 0.48, 0, 0, TAU); g.fillStyle = pal[ci]; g.fill(); g.restore();
    }
    if (o.blossom) for (let i = 0; i < n * 0.08; i++) { const a = R() * TAU, d = Math.sqrt(R()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d; circle(g, x, y, 0.8 + R() * 0.6, o.blossom); }
  }
  // a tree trunk with bark, root flare and a lit left side, from foot (cx, y) up h, width w at the base, wt at top
  function trunk(g, cx, y, w, h, o = {}) {
    const wt = o.top || w * 0.55, lean = o.lean || 0;
    const path = () => { g.beginPath(); g.moveTo(cx - w * 0.8, y); g.bezierCurveTo(cx - w * 0.5, y - 2, cx - w * 0.5, y - h * 0.25, cx - wt / 2 + lean, y - h); g.lineTo(cx + wt / 2 + lean, y - h); g.bezierCurveTo(cx + w * 0.5, y - h * 0.25, cx + w * 0.5, y - 2, cx + w * 0.8, y); g.closePath(); };
    path(); g.save(); g.clip();
    g.fillStyle = pat(g, o.mat || "bark", o.scale || 0.8, cx - w, y - h); g.fillRect(cx - w, y - h - 1, w * 2, h + 2);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(cx - w, y - h - 1, w * 2, h + 2); }
    const gr = g.createLinearGradient(cx - w * 0.6, 0, cx + w * 0.6, 0); gr.addColorStop(0, "rgba(255,230,190,.25)"); gr.addColorStop(0.4, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = gr; g.fillRect(cx - w, y - h - 1, w * 2, h + 2); g.restore();
    path(); g.strokeStyle = "rgba(16,10,6,.8)"; g.lineWidth = 1; g.stroke();
  }
  // a root or branch: a tapering curved limb with bark and a lit upper edge
  function limb(g, x0, y0, x1, y1, w0, w1, bend, o = {}) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, mx = (x0 + x1) / 2 + nx * bend, my = (y0 + y1) / 2 + ny * bend;
    g.beginPath(); g.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); g.quadraticCurveTo(mx + nx * (w0 + w1) / 4, my + ny * (w0 + w1) / 4, x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    g.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); g.quadraticCurveTo(mx - nx * (w0 + w1) / 4, my - ny * (w0 + w1) / 4, x0 - nx * w0 / 2, y0 - ny * w0 / 2); g.closePath();
    g.save(); g.clip(); g.fillStyle = pat(g, "bark", o.scale || 0.6, x0, y0); g.fillRect(Math.min(x0, x1) - w0 - 4, Math.min(y0, y1) - w0 - 4, Math.abs(dx) + 2 * w0 + 8, Math.abs(dy) + 2 * w0 + 8);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(Math.min(x0, x1) - w0 - 4, Math.min(y0, y1) - w0 - 4, Math.abs(dx) + 2 * w0 + 8, Math.abs(dy) + 2 * w0 + 8); }
    g.restore();
    g.strokeStyle = "rgba(16,10,6,.8)"; g.lineWidth = 0.8; g.stroke();
    const up = ny < 0 ? 1 : -1;
    g.beginPath(); g.moveTo(x0 + up * nx * w0 * 0.3, y0 + up * ny * w0 * 0.3); g.quadraticCurveTo(mx + up * nx * (w0 + w1) * 0.12, my + up * ny * (w0 + w1) * 0.12, x1, y1);
    g.strokeStyle = "rgba(255,230,190,.28)"; g.lineWidth = Math.max(0.7, w0 * 0.18); g.lineCap = "round"; g.stroke();
    return [mx, my];
  }
  // a glowing toadstool cap
  function mushroom(g, x, y, r, h, cap, glowC) {
    const stem = g.createLinearGradient(x - r * 0.3, 0, x + r * 0.3, 0); stem.addColorStop(0, "#efe6cf"); stem.addColorStop(1, "#9a8e74");
    rrect(g, x - r * 0.22, y - h, r * 0.44, h, r * 0.15, stem);
    if (r > 1.2) { g.save(); g.clip(); detail(g, x - r * 0.3, y - h, r * 0.6, h, "fibre", { scale: 0.3, a: 0.7 }); g.restore(); }
    rrect(g, x - r * 0.22, y - h, r * 0.44, h, r * 0.15, null, OUT, 0.6);
    // the underside: a dark band of gills just under the rim
    g.beginPath(); g.ellipse(x, y - h, r * 0.94, r * 0.2, 0, 0, Math.PI); g.fillStyle = shade(cap, -0.62); g.fill();
    const capPath = () => { g.beginPath(); g.ellipse(x, y - h, r, r * 0.55, 0, Math.PI, 0); g.quadraticCurveTo(x, y - h + r * 0.3, x - r, y - h); g.closePath(); };
    capPath();
    const gr = g.createRadialGradient(x - r * 0.35, y - h - r * 0.3, 0, x, y - h, r * 1.1); gr.addColorStop(0, shade(cap, 0.45)); gr.addColorStop(0.5, cap); gr.addColorStop(1, shade(cap, -0.5));
    g.fillStyle = gr; g.fill();
    if (r > 1.2) { g.save(); g.clip(); detail(g, x - r, y - h - r * 0.6, r * 2, r * 0.9, "mottle", { scale: 0.25, a: 0.75 }); g.restore(); }
    capPath(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    for (let i = 0; i < 4; i++) circle(g, x - r * 0.5 + i * r * 0.35, y - h - r * 0.22 - (i % 2) * r * 0.12, r * 0.08, "rgba(255,250,230,.75)");
    if (glowC) glow(g, x, y - h, r * 2.2, glowC, 0.35);
  }
  // a cluster of crystal prisms
  function crystal(g, x, y, h, w, c, ang = 0) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const L = shade(c, 0.5), M = c, D = shade(c, -0.45);
    poly(g, [[-w / 2, 0], [-w / 2, -h * 0.75], [0, -h], [0, -h * 0.1]], L);
    poly(g, [[w / 2, 0], [w / 2, -h * 0.75], [0, -h], [0, -h * 0.1]], D);
    poly(g, [[-w / 2, 0], [0, -h * 0.1], [w / 2, 0], [0, w * 0.25]], M);
    poly(g, [[-w / 2, 0], [-w / 2, -h * 0.75], [0, -h], [w / 2, -h * 0.75], [w / 2, 0], [0, w * 0.25]], null, alpha(shade(c, -0.7), 0.9), 0.7);
    line(g, -w * 0.3, -h * 0.2, -w * 0.15, -h * 0.75, "rgba(255,255,255,.7)", 0.6);
    g.restore();
  }
  // a rune glyph (pale, glowing)
  function rune(g, x, y, r, c, seed) {
    const R = rnd(seed); g.strokeStyle = c; g.lineWidth = Math.max(0.6, r * 0.18); g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke();
    for (let i = 0; i < 2; i++) { const yy = y - r + R() * r * 1.6, sd = R() < 0.5 ? -1 : 1; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + sd * r * 0.6, yy + r * 0.45 * (R() < 0.5 ? 1 : -1)); g.stroke(); }
  }
  // a hanging vine strand with leaves
  function vine(g, x, y, len, sway, col = "#4a6a2a") {
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + sway, y + len * 0.5, x + sway * 0.4, y + len); g.strokeStyle = col; g.lineWidth = 0.8; g.stroke();
    for (let i = 1; i < len / 3; i++) { const u = i * 3 / len, px = x + sway * (2 * u * (1 - u)) + sway * 0.4 * u * u, py = y + len * u; g.save(); g.translate(px, py); g.rotate(i % 2 ? 0.8 : -0.8); g.beginPath(); g.ellipse(i % 2 ? 1.2 : -1.2, 0, 1.4, 0.7, 0, 0, TAU); g.fillStyle = i % 3 ? "#5c8a32" : "#3f6424"; g.fill(); g.restore(); }
  }

  // ---------------- registry and the two-layer draw ----------------
  const DEFS = {}, CACHE = new Map();
  let bakeSC = SC;
  function def(kind, d) { DEFS[kind] = d; }
  // extents of the static canvas around the footprint, as fractions of s
  const PAD = { l: 0.32, t: 0.9, r: 0.55, b: 0.22 };
  // draw a building: same contract as R.building (ctx translated to the footprint's top-left corner); returns emitters
  function draw(ctx, kind, col, s, t, extra = {}) {
    const d = DEFS[kind]; if (!d) return null;
    const v = d.variant ? d.variant(extra) : "";
    // The bodies are baked at the finest scale they have been shown at (2 or 3 canvas pixels per game pixel), so a
    // zoomed-in camera on a high-density screen stays sharp. The level only ever rises, and rising drops the coarser
    // bakes, so zooming back and forth never re-bakes and memory holds one level.
    const m = ctx.getTransform(), want = Math.hypot(m.a, m.b) > 2.2 ? 3 : 2;
    if (want > bakeSC) { bakeSC = want; CACHE.clear(); }
    const key = kind + "|" + col + "|" + s + "|" + v;
    let st = CACHE.get(key);
    if (!st) {
      const pad = d.pad || PAD, W = s * (1 + pad.l + pad.r), H = s * (1 + pad.t + pad.b);
      const c = canvas(W * bakeSC, H * bakeSC), g = c.getContext("2d");
      g.scale(bakeSC, bakeSC); g.translate(s * pad.l, s * pad.t);
      g.lineJoin = "round";
      d.body(g, col, s, v, extra);
      st = { c, ox: -s * pad.l, oy: -s * pad.t, w: W, h: H };
      CACHE.set(key, st);
    }
    ctx.drawImage(st.c, st.ox, st.oy, st.w, st.h);
    const smoke = [];
    if (d.anim) { ctx.save(); d.anim(ctx, col, s, t, extra, smoke, v); ctx.restore(); }
    return smoke;
  }
  const has = (kind) => !!DEFS[kind];
  function clearCache() { CACHE.clear(); }

  return {
    TAU, SC, OUT, rgb, css, mix, shade, alpha, lum, hash, rnd, vnoise, fbm, canvas, T, pat, detail,
    lightFace, contact, castBox, castEllipse, glow, ellipse, poly, line, rrect, circle,
    wall, top, gable, hip, cylinder, dome, cone, glassVault, leafDome,
    win, winRow, door, moulding, chimney, pipe, gauge, rivets, banner, gearShape, flagpole, pennant,
    yardConcord, yardCourt, tuft, flower,
    foliage, trunk, limb, mushroom, crystal, rune, vine,
    def, draw, has, clearCache, DEFS,
  };
})();
