// The ground as a designed surface. Tiling detail textures painted on the GPU (bake.js), each with its height in alpha:
// cobbles, setts, flagstones, camp mud, leaf litter, cinder, moss, earth (given here as their painting shaders: land.js
// bakes them with its own into the layers of one array texture). Two masks painted from the town's own plan once it is
// built (city.js) say where each lies: R cobbled streets, G flagstone pavements and the quay, B trodden camp mud, A damp
// and wear at the foot of walls; and R leaf litter, G the square's setts, B cinder and bare dark earth, A where water
// stands (puddles, ruts). land.js blends them over its grass, dirt and rock, bump-maps the result from the blended
// height and lets puddles go glassy, so the sky and the lamps show in them.
import * as THREE from 'three';
import { riverX, riverW, crestX, SITE, COURT_GLADES, STAGES, HEAPS, PONDS, COURT_VIEW_OPEN } from './layout.js';
import { CARRIAGE, PAVE, CROSS } from './streets.js';

export const GX0 = -114, GX1 = 58, GZ0 = -120, GZ1 = 92, GRES = 4;
export function makeGroundTex() {
  const T = (body) => body;
  return {
    // cobbles: rounded field stones in sand, each its own grey-brown, worn smooth on top
    cobble: T(`vec2 p = uv * 22.0; vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), cc = mod(i + o, 22.0);
        vec2 j = vec2(hp(cc, 22.0), hp(cc + 17.3, 22.0)) * 0.7 + 0.15; float d = length(o + j - f); if (d < d1) { d2 = d1; d1 = d; id = hp(cc + 5.1, 22.0); } else if (d < d2) d2 = d; }
      float e = d2 - d1, stone = sm(0.04, 0.16, e), n = pf(uv, 64.0, 3);
      vec3 sc = mix(vec3(0.42, 0.40, 0.38), vec3(0.55, 0.50, 0.44), id) * (0.85 + n * 0.3); if (id > 0.82) sc *= vec3(0.75, 0.72, 0.8);
      vec3 sand = vec3(0.30, 0.27, 0.23) * (0.8 + pn(uv * 256.0, 256.0) * 0.3);
      c = vec4(mix(sand, sc * (0.9 + 0.2 * sm(0.0, 0.25, e)), stone), stone * (0.55 + 0.45 * sm(0.0, 0.3, e)));`),
    // setts: dressed granite blocks laid in courses, bond broken every row
    setts: T(`vec2 p = uv * vec2(16.0, 32.0); float row = floor(p.y); p.x += hp(vec2(row, 3.0), 32.0) * 0.9 + mod(row, 2.0) * 0.5;
      vec2 f = fract(p), id = floor(p); float e = min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y) * 1.0), stone = sm(0.03, 0.12, e), h = hp(mod(id, vec2(16.0, 32.0)), 64.0), n = pf(uv, 64.0, 3);
      vec3 sc = mix(vec3(0.38, 0.37, 0.38), vec3(0.50, 0.47, 0.46), h) * (0.85 + n * 0.3);
      c = vec4(mix(vec3(0.18, 0.17, 0.16), sc, stone), stone * (0.7 + 0.3 * sm(0.0, 0.3, e)));`),
    // flagstones: big worn slabs of York stone, cracked here and there
    flags: T(`vec2 p = uv * 6.0; float row = floor(p.y); p.x += hp(vec2(row, 1.0), 6.0) * 0.6; vec2 f = fract(p), id = floor(p);
      float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), stone = sm(0.008, 0.03, e), h = hp(mod(id, 6.0), 6.0), n = pf(uv, 32.0, 4), cr = pn(uv * vec2(40.0, 160.0) + h * 7.0, 160.0);
      vec3 sc = mix(vec3(0.46, 0.43, 0.38), vec3(0.56, 0.52, 0.45), h) * (0.82 + n * 0.32) * (cr > 0.93 ? 0.7 : 1.0);
      c = vec4(mix(vec3(0.2, 0.19, 0.17), sc, stone), stone * (0.8 + n * 0.2) * (cr > 0.93 ? 0.6 : 1.0));`),
    // camp mud: churned brown earth, boot and wheel prints, standing water in the hollows
    // (wheel ruts in pairs with the mud squeezed up along their edges; boot prints, heel and sole, along the ruts and
    // across; hoof prints, round, here and there; all in the height, which the ground's bump turns into relief)
    mud: T(`float a = pf(uv, 8.0, 5), b = pf(uv + 0.3, 32.0, 3), pr = pn(uv * 96.0, 96.0);
      float h = a * 0.5 + b * 0.2 + 0.15;
      float rx = uv.x * 4.0 + (pf(uv, 4.0, 2) - 0.5) * 0.5, f1 = abs(fract(rx) - 0.3), f2 = abs(fract(rx) - 0.52);
      float rut = smoothstep(0.045, 0.0, f1) + smoothstep(0.045, 0.0, f2), ridge = smoothstep(0.09, 0.05, f1) + smoothstep(0.09, 0.05, f2) - rut;
      h += ridge * 0.22 - rut * 0.3;
      vec2 bp = uv * vec2(40.0, 20.0); vec2 bi = floor(bp), bf = fract(bp) - 0.5; float bh = hp(mod(bi, vec2(40.0, 20.0)), 61.0);
      bf.x += (mod(bi.y, 2.0) - 0.5) * 0.35; float boot = (bh > 0.55 ? 1.0 : 0.0) * (smoothstep(0.2, 0.15, length(bf * vec2(2.4, 1.0) - vec2(0.0, 0.12))) + smoothstep(0.14, 0.1, length(bf * vec2(2.4, 1.0) + vec2(0.0, 0.22))));
      vec2 hq = uv * 30.0; vec2 hi = floor(hq), hf = fract(hq) - 0.5; float hoof = step(0.86, hp(mod(hi, 30.0) + 3.0, 61.0)) * smoothstep(0.18, 0.12, length(hf)) * (1.0 - smoothstep(0.05, 0.0, abs(hf.y + 0.08)) * 0.5);
      h -= boot * 0.18 + hoof * 0.22;
      vec3 col = vec3(0.4, 0.32, 0.22) * (0.72 + b * 0.5) * (1.0 - rut * 0.25 - boot * 0.2 - hoof * 0.2) * (1.0 + ridge * 0.12);
      // (trodden earth, not a black mat: drying paler on the crowns between the ruts, and straw scattered and trodden in)
      col = mix(col, vec3(0.5, 0.43, 0.32), smoothstep(0.55, 0.8, a) * 0.5 * (1.0 - rut));
      vec2 sq = uv * vec2(90.0, 90.0); vec2 si = floor(sq), sf = fract(sq) - 0.5; float sa = hp(mod(si, 90.0) + 7.0, 61.0) * 6.28, sr = hp(mod(si, 90.0) + 11.0, 61.0);
      vec2 sd = vec2(cos(sa), sin(sa)); float straw = step(0.6, sr) * smoothstep(0.06, 0.02, abs(dot(sf, vec2(-sd.y, sd.x)))) * smoothstep(0.45, 0.3, abs(dot(sf, sd)));
      col = mix(col, vec3(0.72, 0.6, 0.34), straw * 0.8); h += straw * 0.05;
      c = vec4(col, clamp(h, 0.0, 1.0));`),
    // leaf litter: last year's oak and beech leaves over dark earth, twigs, a little moss
    litter: T(`vec3 base = vec3(0.14, 0.11, 0.08) * (0.8 + pf(uv, 16.0, 3) * 0.4); float h = 0.2; vec3 col = base;
      for (int k = 0; k < 3; k++) { vec2 q = uv * (28.0 + float(k) * 9.0) + float(k) * 3.7; vec2 i = floor(q), f = fract(q); float r = hp(mod(i, 28.0 + float(k) * 9.0), 64.0);
        float a = r * 6.28, cs = cos(a), sn = sin(a); vec2 d = f - 0.5 - (vec2(hp(i, 61.0), hp(i + 2.0, 61.0)) - 0.5) * 0.4; d = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
        float leaf = sm(0.36, 0.3, length(d * vec2(1.0, 2.2))) * step(0.25, r);
        vec3 lc = mix(vec3(0.42, 0.26, 0.12), vec3(0.32, 0.30, 0.14), hp(i + 9.0, 61.0)) * (0.7 + r * 0.5);
        col = mix(col, lc, leaf); h = max(h, leaf * (0.5 + float(k) * 0.15)); }
      float moss = sm(0.6, 0.75, pf(uv + 0.71, 8.0, 4)); col = mix(col, vec3(0.13, 0.2, 0.08) * (0.8 + pn(uv * 200.0, 200.0) * 0.4), moss * 0.8);
      c = vec4(col, mix(h, 0.45, moss));`),
    // the wood's moss: soft cushions run together (no hard edges between them, only darker hollows), dark green in
    // the hollows and yellow-green on the crowns where the light catches them, a fine stipple of fronds over all, the
    // red-brown stalks of spore capsules standing up here and there and dead leaves caught in it
    moss: T(`float a = pf(uv, 24.0, 4), a2 = pf(uv + 0.37, 64.0, 3), fine = pn(uv * 512.0, 512.0), fib = pn(uv * 256.0 + 7.0, 256.0);
      float dome = sm(0.25, 0.75, a * 0.7 + a2 * 0.3);
      vec3 mc = mix(vec3(0.07, 0.11, 0.035), vec3(0.22, 0.30, 0.08), dome);
      mc = mix(mc, vec3(0.38, 0.42, 0.13), sm(0.7, 0.95, dome) * 0.55);
      mc *= 0.78 + fine * 0.32 + (fib - 0.5) * 0.12;
      vec2 sq = uv * 140.0; vec2 si = floor(sq), sf = fract(sq) - 0.5; float spore = step(0.93, hp(mod(si, 140.0) + 2.0, 61.0)) * sm(0.14, 0.06, length(sf)) * dome;
      mc = mix(mc, vec3(0.42, 0.18, 0.07), spore * 0.8);
      vec2 lq = uv * 18.0; vec2 li = floor(lq), lf = fract(lq) - 0.5; float lr = hp(mod(li, 18.0) + 5.0, 18.0), la = lr * 6.28;
      vec2 ld = vec2(cos(la) * lf.x - sin(la) * lf.y, sin(la) * lf.x + cos(la) * lf.y); float leaf = step(0.78, lr) * sm(0.2, 0.16, length(ld * vec2(1.0, 2.0)));
      mc = mix(mc, vec3(0.36, 0.22, 0.1) * (0.8 + lr * 0.3), leaf * 0.9);
      c = vec4(mc, dome * 0.75 + fine * 0.12 + spore * 0.08 + leaf * 0.1);`),
    // the floor where feet go in the wood: dark packed earth, the leaf litter trodden to crumbs in it, small stones
    // and pale root threads showing, a few whole leaves left at its edges
    earth: T(`float a = pf(uv, 16.0, 4), b = pn(uv * 256.0, 256.0), d = pf(uv + 0.27, 64.0, 3);
      vec3 col = vec3(0.24, 0.17, 0.11) * (0.7 + a * 0.5) * (0.9 + (b - 0.5) * 0.25); float h = 0.3 + a * 0.3;
      vec2 q = uv * 48.0; vec2 i = floor(q), f = fract(q) - 0.5; float r = hp(mod(i, 48.0), 48.0);
      vec2 o = (vec2(hp(mod(i, 48.0) + 4.0, 48.0), hp(mod(i, 48.0) + 8.0, 48.0)) - 0.5) * 0.5; float st = step(0.72, r) * sm(0.22, 0.14, length((f - o) * vec2(1.0, 1.3)));
      col = mix(col, vec3(0.42, 0.40, 0.36) * (0.7 + hp(mod(i, 48.0) + 1.0, 48.0) * 0.5), st); h = max(h, st * 0.9);
      float rt = sm(0.025, 0.0, abs(pf(uv * vec2(1.0, 0.25) + 0.6, 16.0, 3) - 0.5)) * sm(0.45, 0.6, d);
      col = mix(col, vec3(0.45, 0.36, 0.24), rt * 0.7); h += rt * 0.25;
      float crumbs = sm(0.62, 0.72, pn(uv * 160.0 + 3.0, 160.0)); col = mix(col, vec3(0.34, 0.22, 0.12), crumbs * 0.5);
      c = vec4(col, clamp(h, 0.0, 1.0));`),
    // cinder and black grit round the works, bare dark earth under the old trees
    cinder: T(`float b = pn(uv * 160.0, 160.0), d = pf(uv, 32.0, 3); float lump = sm(0.7, 0.8, b);
      c = vec4(vec3(0.13, 0.12, 0.12) * (0.7 + d * 0.5) + vec3(0.12, 0.08, 0.05) * lump * 0.5, d * 0.5 + lump * 0.5);`),
  };
}

// the masks, painted on canvases and uploaded; the CPU keeps them too (to keep grass off streets)
export function makeGroundMasks() {
  const w = (GX1 - GX0) * GRES, h = (GZ1 - GZ0) * GRES;
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.setTransform(GRES, 0, 0, GRES, -GX0 * GRES, -GZ0 * GRES); g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#000'; g.fillRect(GX0, GZ0, GX1 - GX0, GZ1 - GZ0); g.fillStyle = g.strokeStyle = '#fff'; return g; };
  const ch = Array.from({ length: 8 }, mk);       // two masks of four channels
  const data = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)];
  const tex = data.map((d) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
  function upload() {
    for (let m = 0; m < 2; m++) { const d = data[m]; for (let k = 0; k < 4; k++) { const src = ch[m * 4 + k].getImageData(0, 0, w, h).data; for (let i = 0; i < w * h; i++) d[i * 4 + k] = src[i * 4]; } tex[m].needsUpdate = true; }
  }
  const at = (x, z) => { const i = Math.floor((x - GX0) * GRES), j = Math.floor((z - GZ0) * GRES); if (i < 0 || j < 0 || i >= w || j >= h) return [0, 0, 0, 0, 0, 0, 0, 0]; const o = (j * w + i) * 4; return [...data[0].slice(o, o + 4), ...data[1].slice(o, o + 4)].map((v) => v / 255); };
  return { ch, tex, upload, at, uv: new THREE.Vector4(GX0, GZ0, 1 / (GX1 - GX0), 1 / (GZ1 - GZ0)) };
}

// paint the masks from what stands: the town's rows and buildings (city), the camp, the giants of the wood
export function paintGround(M, { city, giants, rng, PATHS }) {
  const [cob, flag, mud, damp, lit, sett, cin, wet] = M.ch, R = rng;
  const blur = (g, px) => { g.filter = px ? `blur(${px * GRES}px)` : 'none'; };
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.closePath(); g.fill(); };
  const line = (g, pts, wd, a = 1) => { g.globalAlpha = a; g.lineWidth = wd; g.beginPath(); pts.forEach((p, i) => { const x = p.x ?? p[0], z = p.z ?? p[1]; i ? g.lineTo(x, z) : g.moveTo(x, z); }); g.stroke(); g.globalAlpha = 1; };
  const rect = (g, x, z, yaw, x0, x1, z0, z1) => { g.save(); g.translate(x, z); g.rotate(-yaw); g.fillRect(x0, z0, x1 - x0, z1 - z0); g.restore(); };
  const disc = (g, x, z, r, a = 1) => { g.globalAlpha = a; g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; };
  // the town: cobbles only in the carriageways, flags on the pavements; behind each row its paved yard, then the
  // bank down to the lane between the streets (grass and the lane's trodden earth). A row paints its pavement and the
  // whole width of the street in front of it, so a street with houses on one side only is still a whole street.
  for (const inst of city.rows.concat(city.works.filter((w) => w.street))) {
    const hx = inst.hx || 1.15, hz = inst.hz || 1.15;
    flag.globalAlpha = 1; rect(flag, inst.x, inst.z, inst.yaw, -hx, hx, hz - 0.1, hz + PAVE);
    if (inst.street) { blur(cob, 0.15); rect(cob, inst.x, inst.z, inst.yaw, -hx - 0.05, hx + 0.05, hz + PAVE + 0.12, hz + PAVE + 2 * CARRIAGE); blur(cob, 0); }
    flag.globalAlpha = 0.5; rect(flag, inst.x, inst.z, inst.yaw, -hx + 0.1, hx - 0.1, -hz - 1.3, -hz); flag.globalAlpha = 1;
    blur(damp, 0.25); damp.globalAlpha = 0.9; damp.lineWidth = 0.55; damp.save(); damp.translate(inst.x, inst.z); damp.rotate(-inst.yaw); damp.strokeRect(-hx, -hz, 2 * hx, 2 * hz); damp.restore(); damp.globalAlpha = 1; blur(damp, 0);
  }
  // the high street's carriageway between its rows and on up to the square
  if (PATHS.street) { blur(cob, 0.15); line(cob, PATHS.street, 2 * CARRIAGE + 0.2); blur(cob, 0); }
  // footpaths worn up the bank from the valley to the town's rim, zigzagging where it is steep, and one along its foot
  for (const [z0, dir] of [[-36, 1], [-2, -1], [30, 1], [58, -1]]) { const pts = []; let x = -9, z = z0;
    for (let k = 0; k < 9; k++) { pts.push([x, z]); x -= 2.1 + R() * 0.6; z += dir * (k % 2 ? 2.6 : -1.2) + (R() - 0.5) * 0.8; }
    blur(mud, 0.12); line(mud, pts, 0.42, 0.75); blur(mud, 0); PATHS.foot = (PATHS.foot || []).concat([pts]); }
  { const pts = []; for (let z = -60; z <= 80; z += 4) pts.push([-11.2 + Math.sin(z * 0.21) * 0.8, z]); blur(mud, 0.12); line(mud, pts, 0.38, 0.55); blur(mud, 0); PATHS.foot.push(pts); }
  // the lanes behind: trodden earth along the middle of each bank between two hill streets, and steep setts up the
  // cross streets between the levels
  const ST = city.streets || [];
  for (let i = 0; i + 1 < 4 && i + 1 < ST.length; i++) { const A = ST[i].pts, B = ST[i + 1].pts, pts = [];
    for (const p of A) { const q = B.find((b) => Math.abs(b.z - p.z) < 0.26); if (q) pts.push([(p.x + q.x) / 2, p.z]); }
    blur(mud, 0.3); line(mud, pts, 0.9, 0.7); blur(mud, 0); }
  for (const zc of CROSS) { const pts = ST.slice(0, 4).map((S) => { const p = S.pts.find((q) => Math.abs(q.z - zc) < 0.26); return p ? [p.x, p.z] : null; }).filter(Boolean);
    if (pts.length > 1) { pts.unshift([pts[0][0] + 3, pts[0][1]]); blur(sett, 0.15); line(sett, pts, 2.0); blur(sett, 0); } }
  // allotments: in open ground the rows have left, beds of dug earth in parallel strips, a path down the middle
  { const occupied = (x, z, r) => city.rows.some((w) => Math.hypot(w.x - x, w.z - z) < r + w.hx) || city.works.some((w) => Math.hypot(w.x - x, w.z - z) < r + (w.r || 1.5));
    city.allot = [];
    for (let t = 0; t < 260 && city.allot.length < 9; t++) { const x = -106 + R() * 66, z = -58 + R() * 144; if (x > crestX(z) - 6 || occupied(x, z, 3.2)) continue;
      const w = 3 + R() * 2, d = 4 + R() * 2.5, yaw = R() < 0.5 ? 0 : Math.PI / 2; city.allot.push({ x, z, w, d, yaw });
      for (let k = -d / 2 + 0.3; k < d / 2 - 0.3; k += 0.62) { mud.globalAlpha = 0.85; rect(mud, x, z, yaw, -w / 2, -0.25, k, k + 0.4); rect(mud, x, z, yaw, 0.25, w / 2, k, k + 0.4); } mud.globalAlpha = 1; } }
  for (const inst of city.works) { const r = inst.r || 1.5; blur(damp, 0.3); damp.globalAlpha = 0.8; damp.lineWidth = 0.6; damp.beginPath(); damp.arc(inst.x, inst.z, r, 0, Math.PI * 2); damp.stroke(); damp.globalAlpha = 1; blur(damp, 0); }
  // the Hall's square in setts, a ring of flags round it
  if (city.hall) { blur(sett, 0.3); sett.fillRect(city.hall.x + 2, city.hall.z - 6, 11, 12); blur(sett, 0); flag.globalAlpha = 1; flag.lineWidth = 1.2; flag.strokeRect(city.hall.x + 2, city.hall.z - 6, 11, 12); }
  // the camp: churned mud over the tent lines and the vehicle park, duckboard paths left to the meshes
  if (city.camp) { const C = city.camp; blur(mud, 1.2); mud.fillRect(C.x - 9, C.z - 15.5, 18, 30.5); blur(mud, 0); cob.globalCompositeOperation = 'destination-out'; blur(cob, 1); cob.fillRect(C.x - 10, C.z - 16, 20, 32); blur(cob, 0); cob.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 26; i++) disc(wet, C.x + (R() - 0.5) * 16, C.z + (R() - 0.5) * 24, 0.4 + R() * 0.9, 0.8);
    // the lanes between the tent lines and the horse lines trodden to wet slop
    for (const dx of [-4.1, 0, 4.1, 8.2]) { wet.globalAlpha = 0.4; wet.lineWidth = 0.7; wet.beginPath(); wet.moveTo(C.x + dx, C.z - 14); wet.lineTo(C.x + dx + (R() - 0.5), C.z - 2); wet.stroke(); wet.globalAlpha = 1; } }
  // the works: cinder and black grit over the yards, between the stacks, round the coal heaps
  blur(cin, 1.4); cin.fillRect(-62, -40, 26, 30); blur(cin, 0);
  // The dead land: the Concord eating the country. The valley floor under its cliff, once wood and meadow down to the
  // river, is cinder, slag grit and bare trodden earth now, oil-dark where the carts stand, water lying in the ruts and
  // in stagnant pools; only a ragged fringe of sickly grass is left along the water, facing the living wood across it.
  // On the ridge the soot spreads out from the works, round the airfield and over the proving ground, and the open
  // ground between the rows is trodden bare in drifts. (deadland.js puts the heaps, ponds, stumps and timber on it.)
  { const R2 = rng, foot = (z) => crestX(z) + 4.2, edge = (z) => riverX(z) - riverW(z) - 1.4 - 1.3 * (0.5 + 0.5 * Math.sin(z * 0.37 + 1.1)) - 0.8 * (0.5 + 0.5 * Math.sin(z * 0.91));
    const pts = []; for (let z = -104; z <= 74; z += 1) pts.push([foot(z), z]); for (let z = 74; z >= -104; z -= 1) pts.push([edge(z), z]);
    blur(cin, 1.1); cin.globalAlpha = 0.78; poly(cin, pts); cin.globalAlpha = 1; blur(cin, 0);
    // (bare earth and oily mud in drifts through it, so it is never one black; grass left in sick patches here and there)
    for (let i = 0; i < 520; i++) { const z = -104 + R2() * 178, x = foot(z) + R2() * (edge(z) - foot(z)), r = 0.6 + R2() * 2.6;
      if (Math.hypot(x - SITE.knoll.x, z - SITE.knoll.z) < 4) continue;
      const k = R2(); if (k < 0.45) { blur(mud, 0.6); disc(mud, x, z, r, 0.35 + R2() * 0.45); blur(mud, 0); }
      else if (k < 0.62) { cin.globalCompositeOperation = 'destination-out'; blur(cin, 0.8); disc(cin, x, z, r * 0.8, 0.5 + R2() * 0.3); blur(cin, 0); cin.globalCompositeOperation = 'source-over'; }
      else { blur(cin, 0.5); disc(cin, x, z, r * 0.7, 0.5); blur(cin, 0); } }
    // standing water: in the ruts and the low ground, and round the slag tips' feet
    for (let i = 0; i < 90; i++) { const z = -100 + R2() * 170, x = foot(z) + 1 + R2() * (edge(z) - foot(z) - 2); blur(wet, 0.1); disc(wet, x, z, 0.2 + R2() * 0.7, 0.55 + R2() * 0.4); blur(wet, 0); }
    // cart tracks: from the foot of the incline and of the cliff road out to the line and down the floor, each two ruts
    for (const tr of [[[-15, -27], [-12.5, -34], [-11.8, -48], [-12.4, -62], [-13.5, -80]], [[-15, -25], [-12, -14], [-13.6, 0], [-14.8, 12], [-15.5, 20]], [[-14.5, 23], [-12, 34], [-12.8, 50], [-11, 66]]]) {
      for (const sd of [-0.45, 0.45]) { const rut = tr.map(([x, z], i) => { const n = tr[Math.min(i + 1, tr.length - 1)], q = tr[Math.max(i - 1, 0)], dx = n[0] - q[0], dz = n[1] - q[1], L = Math.hypot(dx, dz) || 1; return [x - dz / L * sd, z + dx / L * sd]; });
        blur(mud, 0.1); line(mud, rut, 0.3, 0.95); blur(mud, 0); blur(wet, 0.06); line(wet, rut, 0.12, 0.45); blur(wet, 0); } }
    // round the tips, black grit washed out over the ground; round the ponds, oily mud and a soaked rim
    for (const [x, z, r] of HEAPS) { blur(cin, 1.2); disc(cin, x, z, r * 1.35, 0.9); blur(cin, 0); blur(wet, 0.3); disc(wet, x + r * 0.9, z + r * 0.3, r * 0.25, 0.5); blur(wet, 0); }
    for (const [x, z, r] of PONDS) { blur(mud, 0.6); disc(mud, x, z, r * 1.5, 0.85); blur(mud, 0); blur(wet, 0.4); disc(wet, x, z, r * 1.15, 0.7); blur(wet, 0); }
    // on the ridge: soot drifting out from the works and the airfield, the proving ground's cinder, the open ground
    // between the rows trodden bare in patches
    for (const [x, z, r, a] of [[-49, -25, 22, 0.5], [-44, -47, 12, 0.45], [-40, -63, 10, 0.75], [-36, -78, 9, 0.4], [-30, -8, 8, 0.35]]) { blur(cin, 2.2); disc(cin, x, z, r, a); blur(cin, 0); }
    for (let i = 0; i < 160; i++) { const x = -104 + R2() * 78, z = -96 + R2() * 170; if (x > crestX(z) - 1) continue; blur(mud, 0.9); disc(mud, x, z, 0.8 + R2() * 2.2, 0.25 + R2() * 0.3); blur(mud, 0);
      if (R2() < 0.35) { blur(cin, 0.9); disc(cin, x + (R2() - 0.5) * 3, z + (R2() - 0.5) * 3, 0.6 + R2() * 1.6, 0.3 + R2() * 0.3); blur(cin, 0); } } }
  // puddles in the streets and ruts along the road and the high street
  // puddles in the carriageways, where the cobbles have sunk (and in the gutters by the kerb)
  for (let i = 0; i < 140; i++) { const r = city.rows[(R() * city.rows.length) | 0]; if (!r || !r.street) continue; const u = (R() - 0.5) * 2 * r.hx, v = r.hz + PAVE + (R() < 0.4 ? 0.2 : 0.3 + R() * 2 * CARRIAGE), c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
    disc(wet, r.x + u * c + v * sn, r.z - u * sn + v * c, 0.18 + R() * 0.45, 0.6 + R() * 0.4); }
  wet.globalAlpha = 0.65; for (const off of [-0.55, 0.55]) { const road = (PATHS.road || []).map((p, i, a) => { const n = a[Math.min(i + 1, a.length - 1)], q = a[Math.max(i - 1, 0)], dx = n.x - q.x, dz = n.z - q.z, L = Math.hypot(dx, dz) || 1; return [p.x - dz / L * off, p.z + dx / L * off]; }); line(wet, road, 0.22, 0.6); } wet.globalAlpha = 1;
  // the quay: dressed stone along the Concord's side of the river by the bridge
  flag.globalAlpha = 1; for (let z = 6; z <= 44; z += 0.5) { const x = riverX(z) - riverW(z); flag.fillRect(x - 2.6, z, 2.6, 0.55); }
  // the wood: leaf litter from the water's edge in, bare dark earth under the giants
  blur(lit, 1); { const pts = []; for (let z = -120; z <= 92; z += 2) pts.push([riverX(z) + riverW(z) + 0.9, z]); pts.push([GX1, 92], [GX1, -120]); poly(lit, pts); } blur(lit, 0);
  for (const g of giants || []) { blur(cin, 1.2); disc(cin, g.x, g.z, 4.2, 0.85); blur(cin, 0); }
  // the Court's glades, where the light comes down: moss and grass instead of litter (the Moonwell's, the Grove's
  // clearing and the open way between them that the Court's home looks along), litter only in drifts at their edges
  { const e = SITE.courtEye, t = SITE.courtLook, dx = t.x - e.x, dz = t.z - e.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, at = (u, v) => [e.x + ux * u - uz * v, e.z + uz * u + ux * v];
    lit.globalCompositeOperation = 'destination-out'; blur(lit, 1.6); lit.globalAlpha = 0.9;
    if (COURT_VIEW_OPEN) poly(lit, [at(3, 1.5), at(34, 1.2 + 34 * 0.45), at(34, -1.2 - 34 * 0.45), at(3, -1.5)]);
    disc(lit, SITE.moonwell.x, SITE.moonwell.z, 6, 0.85); disc(lit, SITE.grove.x - 4, SITE.grove.z + 2, 7, 0.8);
    for (const [gx, gz, gr] of COURT_GLADES) disc(lit, gx, gz, gr * 0.8, 0.8);
    // (and the Court's Codex stage: moss round its dais, the glade open down to the water)
    { const st = STAGES.court; disc(lit, st.x, st.z, st.r * 0.9, 0.9); line(lit, [[st.x, st.z], [st.x + Math.sin(st.az) * 14, st.z + Math.cos(st.az) * 14]], 5, 0.6); }
    lit.globalAlpha = 1; blur(lit, 0); lit.globalCompositeOperation = 'source-over'; }
  // the Concord's stops seen close (yards.js): the telegraph office stands on a flagged pavement with a setts apron out
  // to the road, puddles where the kerb has sunk; the drill yard's gravel holds water in its hollows; the knoll is
  // trodden bare round the map table and the tent; coal dust lies along the line where it comes out of the tunnel
  { const sg = SITE.signal, S = 1.15;
    flag.globalAlpha = 1; rect(flag, sg.x, sg.z, sg.yaw, -1.5 * S, 1.5 * S, 0.84 * S, 1.42 * S);
    blur(sett, 0.12); rect(sett, sg.x, sg.z, sg.yaw, -1.7 * S, 1.1 * S, 1.42 * S, 2.5 * S); blur(sett, 0);
    blur(damp, 0.25); damp.globalAlpha = 0.9; damp.lineWidth = 0.5; damp.save(); damp.translate(sg.x, sg.z); damp.rotate(-sg.yaw); damp.strokeRect(-1.25 * S, -0.85 * S, 2.5 * S, 1.7 * S); damp.restore(); damp.globalAlpha = 1; blur(damp, 0);
    const c = Math.cos(sg.yaw), sn = Math.sin(sg.yaw), at = (u, v) => [sg.x + S * (u * c + v * sn), sg.z + S * (-u * sn + v * c)];
    for (const [u, v, r] of [[-0.6, 1.55, 0.36], [0.5, 1.5, 0.26], [0.9, 1.95, 0.45], [-1.3, 2.2, 0.34], [0.1, 2.35, 0.22], [-2.0, 1.9, 0.5]]) { const [x, z] = at(u, v); blur(wet, 0.05); disc(wet, x, z, r * S, 1); blur(wet, 0); } }
  { const d = SITE.drill; blur(wet, 0.08); for (let i = 0; i < 9; i++) disc(wet, d.x - 5 + R() * 10, d.z - 4 + R() * 9, 0.25 + R() * 0.5, 0.7); blur(wet, 0);
    blur(damp, 0.25); damp.globalAlpha = 0.9; damp.lineWidth = 0.5; damp.strokeRect(d.x + 1 - 3.6, d.z - 7.8 - 1.3, 7.2, 2.6); damp.globalAlpha = 1; blur(damp, 0); }
  { const k = SITE.knoll; blur(mud, 0.9); disc(mud, k.x, k.z, 2.6, 0.5); blur(mud, 0); blur(mud, 0.2); line(mud, [[k.x, k.z], [k.x + 1.2, k.z + 1.5], [k.x + 1.6, k.z + 2.6]], 0.5, 0.6); line(mud, [[k.x, k.z], [k.x + 3, k.z + 3.5], [k.x + 6, k.z + 6.5]], 0.45, 0.5); blur(mud, 0);
    // the trodden ring round the picket fire (yards.js FIRE), and the cart track up the knoll's side: two ruts with
    // water standing in them and grass between
    blur(mud, 0.5); disc(mud, k.x + 1.2, k.z - 6.4, 1.4, 0.8); blur(mud, 0);
    const tr = [[k.x - 17, k.z - 0.5], [k.x - 11, k.z - 4], [k.x - 6.5, k.z - 6.4], [k.x - 2.8, k.z - 7.4]];
    for (const sd of [-0.42, 0.42]) { const rut = tr.map(([x, z], i) => { const a = i < tr.length - 1 ? Math.atan2(tr[i + 1][1] - z, tr[i + 1][0] - x) : Math.atan2(z - tr[i - 1][1], x - tr[i - 1][0]); return [x - Math.sin(a) * sd, z + Math.cos(a) * sd]; });
      blur(mud, 0.08); line(mud, rut, 0.22, 0.9); blur(mud, 0); blur(wet, 0.05); line(wet, rut.slice(0, 3), 0.1, 0.5); blur(wet, 0); } }
  { const tu = SITE.tunnel, pts = (PATHS.rail || []).filter((p) => p.z > tu.z - 2 && p.z < tu.z + 34); if (pts.length) { blur(cin, 0.6); line(cin, pts, 3.6, 0.8); blur(cin, 0); } }
  // the Concord's proving ground: setts round the turntable's pit, a ring of flags at their edge (codexstage.js)
  { const st = STAGES.concord; blur(sett, 0.25); disc(sett, st.x, st.z, 6.2, 1); blur(sett, 0); flag.globalAlpha = 1; flag.lineWidth = 0.9; flag.beginPath(); flag.arc(st.x, st.z, 6.4, 0, Math.PI * 2); flag.stroke(); }
  M.upload();
}

