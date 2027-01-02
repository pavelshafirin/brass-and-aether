// The ground of the border valley: one height field (the ridge and its cliff, the valley floor, the river's bed, the
// forest's rise, the hill with the tunnel), with the roads, the railway and the incline graded into it; its painting
// (grass, trodden dirt, cliff rock in strata with the coal seam, ballast, river mud and the Court's glowing Bloom);
// the river; grass; boulders; the trees, instanced in patches so what is off screen is skipped; and far hills.
import * as K from '../../view3d_demo/kit.js';
import { makeTree } from '../../view3d_demo/models/tree.js';
import { bakeTex, bakeArray } from './bake.js';
import { makeGroundTex, makeGroundMasks } from './ground.js';
import { planStreets } from './streets.js';
import { riverBend } from './plan.js';
import { makeFields, cutStreams, moorLevel } from './fields.js';
import { smooth as smooth3 } from './plan.js';
import { makePlan, heightAt as planHeight, natural as planNatural, GRID, BRIDGE } from './plan.js';
import { WATER_Y, PLATEAU, riverX, riverW, crestX, treeLineX, SITE, RAIL, ROAD, STREET, INCLINE, PATH_V, COURT_GLADES, smoothPath, COURT_VIEW_OPEN } from './layout.js';
const THREE = K.THREE, TAU = Math.PI * 2, { clamp, smooth, lerp } = K;

// ---- the height field: plan.js's (the natural valley with the streets, yards, the line and the bridge's approaches
// graded into it), a grid every half tile, bilinear in between
const { X0, X1, Z0, Z1 } = GRID;
export const heightAt = planHeight;
const natural = planNatural;
export const PATHS = {};
// is (x, z) clear of the town's streets, buildings and open places by r (trees, stumps and stones keep off them)
export function townClear(x, z, r = 1) { const P = PATHS.plan; if (!P || x > 0) return true; return P.roadGap(x, z, { pave: true }) > r && P.freeOfBlocks(x, z, r) && !P.reserved(x, z, r * 0.5); }
// (a row at a time, the page given a frame whenever 40 ms have gone: the menu's interface is up while this runs)
async function buildHeights(pause) {
  const P = await makePlan(pause);
  // the paths the older parts read: the line with its level, the High Street over the bridge and on along the old
  // road, the High Street alone, the path to the war-glade
  const withY = (r) => smoothPath(r.pts, 0.5).map((p) => { const d = Math.hypot(p.x - r.pts[0][0], p.z - r.pts[0][1]); return Object.assign(p, { y: heightAt(p.x, p.z) }); });
  PATHS.rail = smoothPath(P.road.rail.pts, 0.5); { const r = P.road.rail; PATHS.rail.forEach((p) => { let best = 1e9, bi = 0; r.d.p.forEach(([x, z], i) => { const d = Math.abs(z - p.z) + Math.abs(x - p.x); if (d < best) { best = d; bi = i; } }); p.y = r.ys[bi]; }); }
  PATHS.road = smoothPath(ROAD.map(([x, z]) => [x, z]), 0.5).map((p) => Object.assign(p, { y: Math.abs(p.z) < 3 && p.x > BRIDGE.x0 && p.x < BRIDGE.x1 ? BRIDGE.deck : heightAt(p.x, p.z) }));
  PATHS.street = withY(P.road.high); PATHS.pathV = withY({ pts: PATH_V }); PATHS.incline = []; PATHS.plan = P; window.PLAN_BUILT = P; PATHS.streets = planStreets(P);
}
// ---- painting masks over the core of the map: R trodden dirt and roads, G the Bloom, B ballast and gravel, A coal dust
const MX0 = -116, MX1 = 72, MZ0 = -100, MZ1 = 72, MRES = 4;           // 4 texels a tile
function buildMasks() {
  const w = (MX1 - MX0) * MRES, h = (MZ1 - MZ0) * MRES;
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.setTransform(MRES, 0, 0, MRES, -MX0 * MRES, -MZ0 * MRES); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
  const line = (g, pts, width, a = 1) => { g.globalAlpha = a; g.lineWidth = width; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)); g.stroke(); g.globalAlpha = 1; };
  const blob = (g, x, z, r, a = 1, sx = 1) => { const gr = g.createRadialGradient(x, z, 0, x, z, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.8})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.save(); g.translate(x, z); g.scale(sx, 1); g.translate(-x, -z); g.fillRect(x - r, z - r, r * 2, r * 2); g.restore(); };
  const [cR, gR] = mk(), [cG, gG] = mk(), [cB, gB] = mk(), [cA, gA] = mk();
  for (const g of [gR, gG, gB, gA]) { g.fillStyle = '#000'; g.fillRect(MX0, MZ0, MX1 - MX0, MZ1 - MZ0); g.strokeStyle = '#fff'; }
  // dirt: the road and street, the yards, the drill square (gravel), the lane to the mast, wheel ruts, the pithead
  gR.filter = `blur(${MRES * 0.6}px)`;
  line(gR, PATHS.road, 3.0); line(gR, PATHS.street, 3.6); line(gR, PATHS.pathV, 1.2, 0.75);
  line(gR, smoothPath([[-40, -16], [-43, -30], [-44, -40]], 0.5), 2.2, 0.9);
  blob(gR, SITE.foundry.x + 1, SITE.foundry.z, 9.5, 1, 1.1); blob(gR, SITE.mast.x, SITE.mast.z, 7, 0.8);
  blob(gR, SITE.winding.x, SITE.winding.z, 4.5); blob(gR, SITE.pithead.x, SITE.pithead.z, 5.5); blob(gR, SITE.signal.x, SITE.signal.z, 3);
  blob(gR, SITE.knoll.x, SITE.knoll.z, 3.6, 0.7); blob(gR, SITE.showC.x, SITE.showC.z, 4, 0.9);
  gR.filter = 'none';
  // gravel and ballast: the railway, the incline, the drill square
  gB.filter = `blur(${MRES * 0.4}px)`;
  // (not over the hill the line goes through in its tunnel: the ballast stops at the portal)
  line(gB, PATHS.rail.filter((p) => p.z > SITE.tunnel.z), 3.4); line(gB, PATHS.incline, 2.6);
  gB.fillStyle = '#fff'; gB.fillRect(SITE.drill.x - 6.5, SITE.drill.z - 5.5, 13, 11);
  // gravel bars on the inside of each bend, where the river drops what it carries: widest at the bend's middle
  for (let z = -100; z < 72; z += 0.5) { const b = riverBend(z); if (Math.abs(b) < 0.25) continue; const sd = Math.sign(b), x = riverX(z) + sd * (riverW(z) - 0.6), wd = 1.2 + 2.6 * (Math.abs(b) - 0.25);
    gB.globalAlpha = 0.55; gB.fillRect(Math.min(x, x + sd * wd), z, wd, 0.55); gB.globalAlpha = 1; }
  gB.filter = 'none';
  // coal dust round the pithead, the coal stage and the foundry's coal heaps
  gA.filter = `blur(${MRES * 1.2}px)`;
  blob(gA, SITE.pithead.x + 1, SITE.pithead.z, 6); blob(gA, SITE.foundry.x + 3, SITE.foundry.z + 2, 4, 0.7); line(gA, PATHS.incline, 2.4, 0.6);
  gA.filter = 'none';
  // the Bloom: a pool round the Grove and round the moonwell
  gG.filter = `blur(${MRES * 1.6}px)`;
  const g0 = SITE.grove, R = K.rng(5);
  blob(gG, g0.x, g0.z, 13); blob(gG, SITE.moonwell.x, SITE.moonwell.z, 6.5, 0.9);
  // (only there: veins of light running through the open wood read as a circuit board, not as something alive)
  gG.filter = 'none';
  const d = new Uint8Array(w * h * 4), dR = gR.getImageData(0, 0, w, h).data, dG = gG.getImageData(0, 0, w, h).data, dB = gB.getImageData(0, 0, w, h).data, dA = gA.getImageData(0, 0, w, h).data;
  for (let i = 0; i < w * h; i++) { d[i * 4] = dR[i * 4]; d[i * 4 + 1] = dG[i * 4]; d[i * 4 + 2] = dB[i * 4]; d[i * 4 + 3] = dA[i * 4]; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const mask = { tex: t, w, h, d };
  // read the masks back on the CPU, to keep trees off roads and put grass and flowers where they belong
  mask.at = (x, z) => { const i = Math.floor((x - MX0) * MRES), j = Math.floor((z - MZ0) * MRES); if (i < 0 || j < 0 || i >= w || j >= h) return [0, 0, 0, 0]; const o = (j * w + i) * 4; return [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, d[o + 3] / 255]; };
  return mask;
}

function canvasTex(S, fn, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = fn(i / S, j / S), q = (j * S + i) * 4; d[q] = v[0] * 255; d[q + 1] = v[1] * 255; d[q + 2] = v[2] * 255; d[q + 3] = (v[3] === undefined ? 1 : v[3]) * 255; }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let NO_STREETS = false;
// (async: between its steps the page gets a frame, so the menu's interface, up before the scene, never waits long)
export async function makeLand(stage, o = {}) {
  NO_STREETS = !!o.noStreets;
  const low = o.q === 'low', group = new THREE.Group(), R = K.rng(17), T = [performance.now()], W = { ms: 0, n: 0 },
    // (a yield to the page's other work, its input and its painting, not a wait for a frame: on a first visit the
    // worker compiling the kit's programs holds the graphics card, frames came a tenth of a second apart, and the
    // height field's few seconds of work took half a minute waiting for them. The interface still paints whenever
    // the card lets it; the work no longer waits for that)
    pause = () => { if (o.step) o.step(null); const t = performance.now(); W.n++; return new Promise((r) => setTimeout(() => { W.ms += performance.now() - t; r(); }, 0)); },
    // (o.step: each part reported as it is done, and every pause with null, for the menu's loading bar: the land is a third
    // of a first visit's wait)
    tick = (n) => { console.log('land ' + n + ' ' + Math.round(performance.now() - T[T.length - 1]) + ' ms (waited ' + Math.round(W.ms) + ' ms in ' + W.n + ' pauses)'); W.ms = W.n = 0; if (o.step) o.step(n); return pause().then(() => { T.push(performance.now()); }); };
  await buildHeights(pause); await tick('heights');
  // the country round the town (fields.js): its streams cut into the ground before the ground is made
  const F = await makeFields(PATHS.plan, pause); cutStreams(F); await tick('fields');
  const mask = buildMasks(); await tick('masks');
  // ---- textures, all tiling and made here
  const B = (size, body, srgb) => bakeTex(stage.renderer, size, body, srgb);
  // the grass: its patches (a) over a turf of single blades, two to each of 64 x 64 cells, lying every way, a blade lighter
  // toward its tip, the gaps between them in shade. It was the patches over a value noise alone, which from the Codex's
  // few paces read as a blur under every kind on a lawn; the blades give the close view a grain, and further off the
  // mipmaps average them back to the colour the grass had. (At 1024 a blade is a few texels wide with a soft edge: at 512
  // the Codex's close view magnified each into a jagged hairline.)
  const grassT = B(1024, `float a = pf(uv, 16.0, 4), b = pn(uv * 128.0, 128.0);
    vec2 P = uv * 64.0, ci = floor(P); float lum = 0.8, tip = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) for (int n = 0; n < 2; n++) {
      vec2 cc = ci + vec2(float(i), float(j)), q = cc + vec2(float(n) * 17.0, float(n) * 29.0);
      float r1 = hp(q, 64.0), r2 = hp(q + 31.0, 64.0), r3 = hp(q + 63.0, 64.0), r4 = hp(q + 97.0, 64.0);
      vec2 dir = vec2(cos(r3 * 6.2832), sin(r3 * 6.2832)), d = P - cc - vec2(r1, r2); float L = 0.55 + r4 * 0.85;
      float t = clamp(dot(d, dir), -L, L), u = (t + L) / (2.0 * L), w = 0.2 * (1.0 - u * 0.6);
      float cov = (1.0 - smoothstep(w * 0.3, w, length(d - dir * t))) * 0.85;
      lum = mix(lum, 0.92 + r2 * 0.22 + u * 0.1, cov); tip = mix(tip, u * u, cov); }
    float k = (0.72 + a * 0.5 + (b - 0.5) * 0.15) * lum / 0.98;
    c.rgb = vec3(0.36 * k, 0.45 * k + (b - 0.5) * 0.03, 0.2 * k) * mix(vec3(1.0), vec3(1.03, 1.02, 0.9), tip);`);
  const dirtT = (`float a = pf(uv + 0.3, 32.0, 4), b = pn(uv * 128.0 + 9.0, 128.0), peb = b > 0.84 ? 1.3 : b < 0.2 ? 0.8 : 1.0, k = (0.7 + a * 0.5) * peb; c.rgb = vec3(0.45, 0.37, 0.28) * k;`);
  const gravT = (`float b = pn(uv * 128.0, 128.0), d = pn(uv * 128.0 + vec2(40.0, 17.0), 128.0), s = (b > 0.55 ? 0.55 + (b - 0.55) * 1.5 : 0.35 + b * 0.3) * (0.85 + d * 0.3); c.rgb = vec3(0.52, 0.5, 0.47) * s;`);
  // cliff rock: sandstone in strata, cracked across them
  const rockT = (`float w = pf(uv + 0.7, 8.0, 2); float st = pf(vec2(uv.x * 0.125, uv.y + w * 0.09), 32.0, 4); float cr = pn(vec2(uv.x * 128.0, uv.y * 16.0), 16.0); float a = pf(uv + 0.1, 8.0, 4);
    float k = (0.62 + st * 0.5 + a * 0.2) * (cr > 0.86 ? 0.62 : 1.0); c.rgb = vec3(0.62, 0.52, 0.42) * k;`);
  // the Bloom: a dark, mossy living carpet; thin glowing veins run through it like roots under a skin (alpha)
  const bloomT = (`float a = pf(uv + 0.5, 16.0, 4), b = pf(uv * 1.0 + 0.21, 64.0, 3), s = pf(vec2(uv.x + a * 0.15, uv.y + a * 0.1), 16.0, 3), r = 1.0 - abs(s * 2.0 - 1.0);
    float vein = smoothstep(0.95, 0.99, r) * smoothstep(0.35, 0.6, a), k = 0.75 + a * 0.35 + (b - 0.5) * 0.3;
    c = vec4(vec3(0.10, 0.19, 0.12) * k + vec3(0.02, 0.05, 0.04) * vein, vein);`);
  // the surfaces the ground blends, all 512 and all colours, as the layers of one array texture (one sampler: see
  // bake.js bakeArray); SL names each one's layer for the shader
  const GT = makeGroundTex(), GM = makeGroundMasks();
  const SL = ['dirt', 'grav', 'rock', 'bloom', 'cob', 'sett', 'flag', 'mud', 'lit', 'cin', 'moss', 'earth'];
  const tSurf = bakeArray(stage.renderer, 512, [dirtT, gravT, rockT, bloomT, GT.cobble, GT.setts, GT.flags, GT.mud, GT.litter, GT.cinder, GT.moss, GT.earth]);
  const macroT = B(256, `c.rgb = vec3(pf(uv, 8.0, 4), pf(uv + 0.37, 32.0, 3), pf(uv + 0.61, 16.0, 3));`, false);
  // the land's use, painted from the fields (fields.js): rgb the colour a field's grass takes (0.5 is the grass
  // itself: pasture, a hay meadow gone pale, rush-grown rough grazing, a ploughed strip), alpha the moor above the head
  // dyke; two texels a tile over the whole height field
  const useT = (() => { const S = 2, W = (X1 - X0) * S, H = (Z1 - Z0) * S, d = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + 0.5) / S, z = Z0 + (j + 0.5) / S, o = (j * W + i) * 4; d[o] = d[o + 1] = d[o + 2] = 128;
      d[o + 3] = x < riverX(z) - riverW(z) - 4 ? 255 * smooth3(moorLevel(x, z) - 1.5, moorLevel(x, z) + 1.2, heightAt(x, z)) : 0; }
    const inQuad = (q, x, z) => { let c = false; for (let a = 0, b = 3; a < 4; b = a++) { const [xa, za] = q[a], [xb, zb] = q[b]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
    for (const f of F.fields) { const xs = f.poly.map((p) => p[0]), zs = f.poly.map((p) => p[1]);
      for (let j = Math.max(0, Math.floor((Math.min(...zs) - Z0) * S)); j < Math.min(H, Math.ceil((Math.max(...zs) - Z0) * S)); j++)
        for (let i = Math.max(0, Math.floor((Math.min(...xs) - X0) * S)); i < Math.min(W, Math.ceil((Math.max(...xs) - X0) * S)); i++) {
          const x = X0 + (i + 0.5) / S, z = Z0 + (j + 0.5) / S; if (!inQuad(f.poly, x, z)) continue; const o = (j * W + i) * 4;
          // (a ploughed strip in furrows a tile apart, across the slope)
          const fu = f.use === 'plough' ? 0.85 + 0.3 * Math.abs(Math.sin((x * Math.cos(f.furrow) + z * Math.sin(f.furrow)) * Math.PI)) : 1;
          for (let k = 0; k < 3; k++) d[o + k] = Math.min(255, 128 * f.tint[k] * fu); d[o + 3] = 0; } }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  const U = { tUse: { value: useT }, uUse: { value: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) }, tSurf: { value: tSurf }, tMacro: { value: macroT }, tMask: { value: mask.tex },
    uMask: { value: new THREE.Vector4(MX0, MZ0, 1 / (MX1 - MX0), 1 / (MZ1 - MZ0)) }, uGlow: { value: 0.5 }, uFey: { value: new THREE.Color(K.PAL.fey) },
    tGM0: { value: GM.tex[0] }, tGM1: { value: GM.tex[1] }, uGM: { value: GM.uv }, uBump: { value: 0.045 },
    // the Court's glade, where its home looks out of the wood: eye and unit direction (layout.js inCourtView)
    uGlade: { value: (() => { if (!COURT_VIEW_OPEN) return new THREE.Vector4(1e4, 1e4, 1, 0); const e = SITE.courtEye, t = SITE.courtLook, L = Math.hypot(t.x - e.x, t.z - e.z); return new THREE.Vector4(e.x, e.z, (t.x - e.x) / L, (t.z - e.z) / L); })() },
    uGladeC: { value: COURT_GLADES.concat([[SITE.moonwell.x, SITE.moonwell.z, 5.2]]).map(([x, z, r]) => new THREE.Vector3(x, z, r)) } };   // (and the Moonwell's: its floor is trodden round the pool too)
  const gm = new THREE.MeshStandardMaterial({ map: grassT, roughness: 1, metalness: 0 });
  gm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tMacro, tMask; uniform mediump sampler2DArray tSurf; uniform vec4 uMask; uniform float uGlow; uniform vec3 uFey;
      uniform sampler2D tGM0, tGM1, tUse; uniform vec4 uUse;
      ${SL.map((n, i) => `#define S_${n} ${i}.0`).join('\n')}
      #define SURF(l, uv) texture(tSurf, vec3(uv, l))
      uniform vec4 uGM, uGlade; uniform vec3 uGladeC[4]; uniform float uBump;
      varying vec3 vWP; varying vec3 vWN; float gBloomVein; float gH = 0.5; float gRough = 1.0; float gFlat = 0.0; float gBK = 1.0;
      // three's bump mapping (bumpmap_pars), here for a height made in the shader rather than read from a map
      vec3 gPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
        vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
        vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX); float fDet = dot(vSigmaX, R1) * faceDirection;
        vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2); return normalize(abs(fDet) * surf_norm - vGrad); }`)
      .replace('#include <map_fragment>', `
        vec2 wuv = vWP.xz;
        vec3 g = texture2D(map, wuv * 0.5).rgb * 0.6 + texture2D(map, wuv * 0.131 + 0.3).rgb * 0.4;
        vec3 dt = SURF(S_dirt, wuv * 0.42).rgb * 0.6 + SURF(S_dirt, wuv * 0.11 + 0.2).rgb * 0.4;
        vec3 gv = SURF(S_grav, wuv * 0.8).rgb;
        vec4 bl = SURF(S_bloom, wuv * 0.35);
        vec3 mac = texture2D(tMacro, wuv * 0.018).rgb; float nz = texture2D(tMacro, wuv * 0.21).g;
        vec4 mk = texture2D(tMask, (vWP.xz - uMask.xy) * uMask.zw);
        // grass: patchy, drier on the plateau, darker and bluer in the forest's shade on the east bank
        g *= mix(vec3(0.78, 0.84, 0.72), vec3(1.12, 1.06, 0.86), mac.r);
        g = mix(g, g * vec3(0.92, 0.86, 0.7) * 1.08, smoothstep(4.0, 5.8, vWP.y) * 0.6);
        g = mix(g, g * vec3(0.7, 0.85, 0.85), smoothstep(14.0, 28.0, vWP.x) * 0.7);
        // the land's use (fields.js): each field's own colour; above the head dyke the moor, never a lawn: heather
        // dark and brown-purple, dead bracken rust in swathes, pale moor grass and bilberry in drifts between
        // (the west bank's grass is a northern upland's, greyed and yellowed, not a lawn's green)
        g = mix(g, vec3(dot(g, vec3(0.35, 0.5, 0.15))) * vec3(1.08, 1.0, 0.7), 0.35 * smoothstep(-12.0, -30.0, vWP.x));
        { vec4 lu = texture2D(tUse, (vWP.xz - uUse.xy) * uUse.zw); g *= lu.rgb * 2.0;
          float mo = smoothstep(0.15, 0.85, lu.a + (nz - 0.5) * 0.35);
          float m1 = texture2D(tMacro, wuv * 0.07 + 0.4).g, m2 = texture2D(tMacro, wuv * 0.19 + 0.1).r, m3 = texture2D(tMacro, wuv * 1.3).b;
          vec3 hth = mix(vec3(0.07, 0.055, 0.05), vec3(0.15, 0.085, 0.045), smoothstep(0.48, 0.64, m1));
          hth = mix(hth, vec3(0.2, 0.19, 0.09), smoothstep(0.52, 0.7, m2) * 0.8);
          hth *= 0.75 + 0.5 * m3;
          g = mix(g, hth, mo); }
        // mud along the water
        float wet = 1.0 - smoothstep(${(WATER_Y + 0.05).toFixed(2)}, ${(WATER_Y + 0.75).toFixed(2)}, vWP.y + (nz - 0.5) * 0.3);
        // rock where the ground is steep: the cliff in strata, sampled along the face (two planes, blended)
        vec3 an = abs(normalize(vWN));
        vec3 rk = SURF(S_rock, vec2(vWP.z, vWP.y * 1.4) * 0.16).rgb * an.x + SURF(S_rock, vec2(vWP.x, vWP.y * 1.4) * 0.16).rgb * an.z;
        rk = rk / max(an.x + an.z, 1e-3);
        rk = mix(rk, SURF(S_rock, wuv * 0.2).rgb, an.y);
        float steep = smoothstep(0.82, 0.62, normalize(vWN).y + (nz - 0.5) * 0.12);
        // the coal seam: a black band low in the cliff where the dust mask says the pit is
        float seam = smoothstep(0.55, 0.85, mk.a) * smoothstep(0.55, 0.75, vWP.y) * smoothstep(1.9, 1.6, vWP.y) * steep;
        float kd = smoothstep(0.38, 0.62, mk.r + (nz - 0.5) * 0.5);
        float kg = smoothstep(0.4, 0.6, mk.b + (nz - 0.5) * 0.3);
        float kb = smoothstep(0.35, 0.65, mk.g + (nz - 0.5) * 0.5);
        float kc = smoothstep(0.3, 0.7, mk.a + (nz - 0.5) * 0.4);
        // the designed ground (ground.js): leaf litter in the wood under the Bloom; cobbles, setts, flags, mud, cinder
        vec2 gmu = (vWP.xz - uGM.xy) * uGM.zw; vec4 m0 = texture2D(tGM0, gmu), m1 = texture2D(tGM1, gmu);
        float wob = (nz - 0.5) * 0.35;
        vec4 lt = SURF(S_lit, wuv * 0.9) * 0.65 + SURF(S_lit, wuv * 0.37 + 0.4) * 0.35;
        float kl = smoothstep(0.3, 0.7, m1.r + wob);
        g = mix(g, lt.rgb, kl); gH = mix(gH, lt.a, kl);
        vec3 col = mix(g, bl.rgb * 1.1, kb * 0.85);
        col = mix(col, dt, kd);
        col = mix(col, gv, kg);
        // the Court's glades: a woodland floor, never a lawn. Last year's leaves lie everywhere; moss grows over them in
        // cushioned beds that run in drifts; where the Court's people stand and walk (the middle of each glade) the
        // litter is trodden into dark earth with stones and root threads showing, frayed at its edge into the leaves; a
        // little fine grass only where the most light comes down. The light itself comes through the canopy in flecks
        // (stage.js), so the floor is never one even colour.
        { vec2 gq = vWP.xz - uGlade.xy; float gu = dot(gq, uGlade.zw), gw = abs(dot(gq, vec2(-uGlade.w, uGlade.z)));
          float gk = smoothstep(1.0, 5.0, gu) * smoothstep(38.0, 30.0, gu) * smoothstep(1.6 + gu * 0.5, gu * 0.3, gw + (nz - 0.5) * 4.0), worn = 0.0;
          float fr = texture2D(tMacro, wuv * 0.55 + 0.31).g, fr2 = texture2D(tMacro, wuv * 1.9 + 0.7).b;
          for (int i = 0; i < 4; i++) { float dg = length(vWP.xz - uGladeC[i].xy), rg = uGladeC[i].z;
            gk = max(gk, smoothstep(rg + 1.5, rg * 0.5, dg + (nz - 0.5) * 3.0));
            worn = max(worn, smoothstep(rg * 0.55, rg * 0.2, dg + (fr - 0.5) * rg * 0.5 + (fr2 - 0.5) * 0.8)); }
          vec4 ms = SURF(S_moss, wuv * 0.55) * 0.7 + SURF(S_moss, wuv * 0.21 + 0.3) * 0.3;
          vec4 ea = SURF(S_earth, wuv * 0.6);
          float mossK = smoothstep(0.42, 0.58, texture2D(tMacro, wuv * 0.12 + 0.17).r + (fr2 - 0.5) * 0.35) * (1.0 - worn);
          vec3 fl = lt.rgb * vec3(1.0, 0.95, 0.9); float fh = lt.a;
          fl = mix(fl, ms.rgb * mix(0.85, 1.15, mac.r), mossK); fh = mix(fh, ms.a, mossK);
          // (thin grass in the brightest middle of the home view's opening, where the canopy is widest)
          float gr = smoothstep(0.55, 0.75, mac.g + (nz - 0.5) * 0.6) * (1.0 - worn) * (1.0 - mossK) * 0.6;
          fl = mix(fl, g * vec3(0.8, 0.9, 0.6), gr);
          // trodden earth, its edge ragged: a scatter of leaves still lying on it near the rim
          float wk = smoothstep(0.25, 0.75, worn + (texture2D(tMacro, wuv * 3.1).g - 0.5) * 0.6);
          fl = mix(fl, ea.rgb, wk); fh = mix(fh, ea.a, wk);
          col = mix(col, mix(fl, col, kb * 0.35), gk * (1.0 - wet)); gH = mix(gH, fh, gk * (1.0 - wet)); }
        col = mix(col, col * vec3(0.28, 0.27, 0.27), kc * 0.85);
        col = mix(col, dt * vec3(0.5, 0.45, 0.4), wet * 0.85);
        vec4 cb = SURF(S_cob, wuv * 0.975), st = SURF(S_sett, wuv * vec2(0.7, 0.7)), fl = SURF(S_flag, wuv * 0.5), md = SURF(S_mud, wuv * 0.25), cn = SURF(S_cin, wuv * 0.4);
        float kcb = smoothstep(0.35, 0.65, m0.r + wob * 0.5), kst = smoothstep(0.35, 0.65, m1.g), kfl = smoothstep(0.4, 0.6, m0.g), kmd = smoothstep(0.3, 0.7, m0.b + wob), kcn = smoothstep(0.3, 0.7, m1.b + wob);
        // a cobbled street wears to sand and mud at its edges and where wheels and boots go most
        col = mix(col, cb.rgb * mix(1.0, 0.8, mac.g), kcb); gH = mix(gH, cb.a, kcb);
        col = mix(col, st.rgb, kst); gH = mix(gH, st.a, kst);
        col = mix(col, fl.rgb, kfl); gH = mix(gH, fl.a, kfl);
        col = mix(col, md.rgb, kmd); gH = mix(gH, md.a, kmd); gBK = mix(1.0, 2.2, kmd);   // (mud is soft relief: ruts and prints stand out)
        col = mix(col, cn.rgb, kcn); gH = mix(gH, cn.a, kcn);
        // damp and wear at the foot of walls
        float kdp = m0.a; col *= 1.0 - 0.42 * kdp; gRough -= 0.25 * kdp;
        // standing water: the painted hollows, and the low parts of the stones and mud fill first
        float pud = smoothstep(0.45, 0.75, m1.a + wob * 0.6 + (0.5 - gH) * 0.6) * (1.0 - steep);
        // a puddle's edge: the ground round standing water is soaked dark and shiny for a hand's width; the water is a
        // mirror (glassy, flat), so the sky and the lamps' pools show in it
        float rimW = smoothstep(0.22, 0.45, m1.a + wob * 0.6 + (0.5 - gH) * 0.6) * (1.0 - pud) * (1.0 - steep);
        col *= 1.0 - 0.45 * rimW; gRough -= 0.35 * rimW;
        col = mix(col, col * 0.12, pud); gFlat = pud; gRough = mix(gRough, 0.02, pud);
        gRough = mix(gRough, 0.78, max(max(kcb, kst), kfl) * (1.0 - pud));
        // slopes are never a smooth colour: any ground off the level grows rough tussock grass (clumped, browner, with
        // dead stalks), steeper ground breaks into scree, and the rock is dark gritstone with water streaks down its face,
        // grass on its ledges; its own shading gives the bump, so a low sun rakes it
        float slope = 1.0 - normalize(vWN).y;
        float tus = smoothstep(0.06, 0.2, slope + (nz - 0.5) * 0.12) * (1.0 - kcb) * (1.0 - kfl) * (1.0 - kst) * (1.0 - kd) * (1.0 - wet) * (1.0 - kmd);
        float clump = texture2D(tMacro, wuv * 1.7).b * 0.6 + texture2D(tMacro, wuv * 4.3 + 0.2).g * 0.4;
        // (three scales of patchiness: tussocks a hand across, swathes of dead bent and bracken a few yards across, and
        // dark rushes in the wet hollows, so a slope seen from across the vale is mottled, never one green)
        float sw = texture2D(tMacro, wuv * 0.21 + 0.13).r, dead = smoothstep(0.5, 0.68, sw + (clump - 0.5) * 0.4), dark = smoothstep(0.58, 0.75, texture2D(tMacro, wuv * 0.33 + 0.71).g + (clump - 0.5) * 0.5);
        vec3 rough = g * mix(vec3(0.45, 0.52, 0.34), vec3(1.1, 0.95, 0.6), clump);
        rough = mix(rough, vec3(0.36, 0.25, 0.13) * (0.7 + 0.6 * clump), dead * 0.8);
        rough = mix(rough, g * vec3(0.3, 0.36, 0.22), dark * 0.75);
        col = mix(col, rough, tus); gH = mix(gH, clump, tus * 0.9);
        float scree = smoothstep(0.24, 0.38, slope + (nz - 0.5) * 0.2) * (1.0 - steep) * (1.0 - wet);
        vec3 scr = mix(gv * 0.6, rk * 0.55, texture2D(tMacro, wuv * 2.3).g) ;
        col = mix(col, scr, scree * 0.7);
        vec2 face = vec2(dot(vWP.xz, normalize(vec2(-vWN.z, vWN.x) + 1e-4)), vWP.y);
        float streak = smoothstep(0.55, 0.8, texture2D(tMacro, vec2(face.x * 0.45, face.y * 0.025)).g);
        float ledge = smoothstep(0.6, 0.74, normalize(vWN).y + (texture2D(tMacro, wuv * 0.9).b - 0.5) * 0.3);   // (rock shows in bands where the bank is steepest)
        vec3 grit = rk * vec3(0.56, 0.54, 0.52) * (1.0 - 0.45 * streak);
        grit = mix(grit, vec3(dot(grit, vec3(0.3, 0.45, 0.25))), 0.55);   // (gritstone weathers grey, not sandstone orange)
        grit = mix(grit, rough * 0.8, ledge * 0.85);
        float stp = steep * (1.0 - kmd * 0.85);   // (a footpath worn into the bank stays a path)
        col = mix(col, grit, stp); gH = mix(gH, dot(rk, vec3(0.4)) + streak * -0.2, stp);
        col = mix(col, vec3(0.03, 0.03, 0.035), seam);
        diffuseColor.rgb *= col;
        gBloomVein = bl.a * kb * (1.0 - kd) * (1.0 - steep);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.55, wet * 0.8) * gRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 dH = vec2(dFdx(gH), dFdy(gH)) * uBump * 20.0 * gBK * (1.0 - gFlat) * smoothstep(70.0, 12.0, length(vViewPosition));
          normal = gPerturb(-vViewPosition, normal, dH, faceDirection); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // (faint, and only in the thicker veins: at night a whole glade of them lit at full read as a circuit board)
        totalEmissiveRadiance += uFey * smoothstep(0.35, 0.8, gBloomVein) * uGlow * 0.06;`);
  };
  await tick('textures');
  // ---- the ground mesh: finer where the views come close, coarser far off
  // (Medium a coarser grid than High: the ground mesh is the largest single piece of geometry, and the stops look down on it from afar)
  const step = low ? 1.5 : o.q === 'medium' ? 1.0 : 0.75, gx = Math.round((X1 - X0) / step), gz = Math.round((Z1 - Z0) / step);
  const pos = new Float32Array((gx + 1) * (gz + 1) * 3), idx = [];
  for (let j = 0; j <= gz; j++) for (let i = 0; i <= gx; i++) { const x = X0 + i * step, z = Z0 + j * step, o = (j * (gx + 1) + i) * 3; pos[o] = x; pos[o + 1] = heightAt(x, z); pos[o + 2] = z; }
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i, b = a + 1, c = a + gx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setIndex(idx); tg.computeVertexNormals();
  tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((gx + 1) * (gz + 1) * 2), 2));
  const ground = new THREE.Mesh(tg, gm); ground.receiveShadow = true; ground.castShadow = false; group.add(ground);
  // The ground's own shadow (the cliff's over the valley floor) comes from a coarser copy that draws nothing on screen:
  // the shadow pass then costs a sixteenth of the ground's triangles.
  { const S4 = 4, hx = Math.floor(gx / S4), hz = Math.floor(gz / S4), sp = new Float32Array((hx + 1) * (hz + 1) * 3), si = [];
    for (let j = 0; j <= hz; j++) for (let i = 0; i <= hx; i++) { const x = X0 + i * step * S4, z = Z0 + j * step * S4, o = (j * (hx + 1) + i) * 3; sp[o] = x; sp[o + 1] = heightAt(x, z) - 0.05; sp[o + 2] = z; }
    for (let j = 0; j < hz; j++) for (let i = 0; i < hx; i++) { const a = j * (hx + 1) + i, b = a + 1, c = a + hx + 1, d = c + 1; si.push(a, c, b, b, c, d); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setIndex(si);
    const caster = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.castShadow = true; caster.userData.noAO = true; group.add(caster); }
  // ---- far hills all round, beyond the height field, to close the horizon (darker and bluer, fog does the rest)
  // (it starts under the edge of the height field and rises out of it, so there is no seam to see)
  { const hp = [], hi = [], hn = K.noise2(501, 16), SEG = 200, RS = [96, 112, 132, 160, 200, 250, 320, 420, 560], RINGS = RS.length - 1;
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SEG; i++) { const a = i / SEG * TAU, r = RS[j], x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 1.25 - 24;
      // low toward the west and south-west so the sunset shows over the ridge; high and wooded to the north and east
      const k = smooth((r - 120) / 140) * (1 - smooth((r - 330) / 230)), ht = (10 + K.fbm(hn, i / SEG * 24, j * 0.9, 4) * 46) * (0.5 + 0.5 * Math.sin(a + 0.9)) + 6;
      // (the rings that lie flat under the height field sunk well under it: a ring is 16 to 20 tiles from the next and
      // the ground between them rises and falls, so a face spanning the flat rings, 0.8 under the ground at its corners,
      // stood over a dip of the ground between them, a wall in the Codex's line of sight: the Airship Dock, turned a
      // quarter to the west, was seen through it as a brown wall (dev/codexstage.js vis 0.02). Outside the field, where
      // the hills show, as before)
      const under = k === 0 && x > X0 + 4 && x < X1 - 4 && z > Z0 + 4 && z < Z1 - 4 ? 8 : 0.8;
      hp.push(x, lerp(heightAt(x, z) - under, ht, k), z); }
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1; hi.push(a, c, b, b, c, d); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals();
    const hills = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x2c3a30, roughness: 1 })); group.add(hills); }

  await tick('ground');
  // ---- the river: a strip over the bed, coloured by depth, reflecting the sky, flowing south
  const water = makeWater(stage, low);
  group.add(water.mesh);

  // ---- boulders: fallen from the cliff onto the talus, a few in the valley and on the forest's edge
  const rockGeo = (seed) => { const g = new THREE.IcosahedronGeometry(1, low ? 2 : 3), p = g.attributes.position, n = K.noise2(seed, 8);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + K.fbm(n, x * 1.3 + 4, z * 1.3 + y * 1.7 + 4, 2) * 0.62; p.setXYZ(i, x * k, Math.max(y * k * 0.75, -0.25), z * k); }
    const g2 = K.BGU.mergeVertices(g); g2.computeVertexNormals(); return g2; };
  const rockM = new THREE.MeshStandardMaterial({ color: 0x7d766a, roughness: 0.93, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 3, 3), bumpScale: 5 });
  const rocks = [[], [], []];
  for (let i = 0; i < 260; i++) {
    const z = -95 + R() * 175; let x, s;
    // rock breaking through where the slope steepens: along the edges of the terraces, most on the ridge's
    if (i < 170) { const e = [-16.5, -41, -60, -83, -83, -86][i % 6]; x = e + (R() - 0.5) * (e < -80 ? 9 : 4); s = (e < -80 ? 0.5 : 0.25) + R() * R() * (e < -80 ? 1.8 : 0.9);
      if (!townClear(x, z, 1.2)) continue; }
    else if (i < 215) { x = treeLineX(z) - 2 + R() * 14; s = 0.3 + R() * R() * 1.6; }   // mossy stones in the wood's edge
    else { x = -14 + R() * 30; s = 0.15 + R() * R() * 0.7; }
    const m = mask.at(x, z); if (m[0] > 0.15 || m[2] > 0.1 || Math.abs(x - riverX(z)) < riverW(z) + 1.5) continue;
    if (Math.hypot(x - SITE.pithead.x, z - SITE.pithead.z) < 5 || Math.hypot(x - SITE.knoll.x, z - SITE.knoll.z) < 6) continue;
    rocks[i % 3].push({ p: [x, heightAt(x, z) - s * 0.3, z], s: [s * (0.8 + R() * 0.6), s * (0.6 + R() * 0.5), s], r: [0, R() * 6, 0] });
  }
  [301, 302, 303].forEach((seed, k) => K.scatter(rockGeo(seed), rockM, rocks[k], group));

  // ---- grass tufts (high quality only), in patches so the shadow and main passes skip what is out of view
  const grassU = { uTime: { value: 0 } };
  await tick('water+rocks');
  const grass = low ? null : makeGrass(mask, grassU, R); if (grass) group.add(grass);
  await tick('grass');
  // ---- trees
  const trees = makeForest(mask, low, R, o.trees === false, F);
  group.add(trees.group);
  await tick('trees');

  group.name = 'land'; stage.scene.add(group);
  return {
    group, heightAt, mask, PATHS, trees, grass, groundMasks: GM, fields: F,
    update(t, L) { grassU.uTime.value = t; U.uGlow.value = L.glow; water.update(t, L); },
  };
}

// ---- the river's surface. The sky is drawn analytically, so the water can reflect it exactly at no cost; shallows
// show the bed through, the middle is dark and reflective, the surface ripples as it flows south.
function makeWater(stage, low) {
  const pts = [], idx = [], dep = [], N = 300, M = 24;   // (M 24 across: with 10 the shallows' edge followed the coarse mesh in a hard wavy line, seen from the home view)
  for (let j = 0; j <= N; j++) { const z = -176 + j * (304 / N), cx = riverX(z), w = riverW(z) + 3.6;
    for (let i = 0; i <= M; i++) { const x = cx - w + (2 * w) * i / M; pts.push(x, WATER_Y, z); dep.push(WATER_Y - heightAt(x, z)); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(idx);
  const su = stage.skyU;
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uMoonI: { value: 0.5 } }]);
  Object.assign(U, { zenW: su.zenW, zenE: su.zenE, horW: su.horW, horE: su.horE, low: su.low, sunCol: su.sunCol, sunDir: su.sunDir, moonDir: su.moonDir, sunI: su.sunI });
  const m = new THREE.ShaderMaterial({
    uniforms: U, fog: true, transparent: true, depthWrite: false,
    vertexShader: `attribute float depth; varying float vD; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vD = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying float vD; varying vec3 vW; uniform float uTime, sunI, uMoonI; uniform vec3 zenW, zenE, horW, horE, low, sunCol, sunDir, moonDir;
      #include <fog_pars_fragment>
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      vec3 sky(vec3 d){ float h = max(d.y, 0.0); vec2 hz = normalize(d.xz + 1e-5), sz = normalize(sunDir.xz); float w = dot(hz, sz) * 0.5 + 0.5, w2 = w * w;
        vec3 hor = mix(horE, horW, w2), zen = mix(zenE, zenW, w2 * 0.8); vec3 c = mix(hor, zen, pow(h, mix(0.32, 0.6, w2)));
        float s = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(s, 300.0) * 8.0 + pow(s, 30.0) * 0.6 + pow(s, 6.0) * 0.2) * sunI * 0.3;
        float mm = max(dot(d, moonDir), 0.0); c += vec3(0.8, 0.85, 1.0) * (pow(mm, 400.0) * 3.0 + pow(mm, 30.0) * 0.1) * uMoonI; return c; }
      void main(){
        // ripples: two layers of noise slopes drifting downstream (south, +z), stretched along the flow
        vec2 p = vW.xz * vec2(1.6, 0.7);
        float e = 0.08, t = uTime;
        float a0 = vn(p + vec2(0.0, -t * 0.9)) + vn(p * 2.3 + vec2(3.0, -t * 1.7)) * 0.5;
        float ax = vn(p + vec2(e, -t * 0.9)) + vn((p + vec2(e, 0.0)) * 2.3 + vec2(3.0, -t * 1.7)) * 0.5;
        float az = vn(p + vec2(0.0, e - t * 0.9)) + vn((p + vec2(0.0, e)) * 2.3 + vec2(3.0, -t * 1.7)) * 0.5;
        // (over the shallows and the bars the water breaks into riffles: rougher and quicker; in the channel it runs smooth)
        float sh = 1.0 - smoothstep(0.12, 0.7, vD), rip = 0.06 * (1.0 + 1.6 * sh);
        vec3 n = normalize(vec3(-(ax - a0) / e * rip, 1.0, -(az - a0) / e * rip));
        vec3 v = normalize(vW - cameraPosition), r = reflect(v, n); r.y = abs(r.y);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        // the water's own colour by its depth: the gravel showing through pale and greenish over the shallows and the
        // bars, peaty green-brown over the middle depths, near black in the channel by the cut bank
        vec3 deep = vec3(0.012, 0.025, 0.028), mid = vec3(0.05, 0.075, 0.055), shallow = vec3(0.2, 0.21, 0.14);
        vec3 body = mix(shallow, mid, smoothstep(0.02, 0.45, vD)); body = mix(body, deep, smoothstep(0.5, 1.3, vD));
        vec3 col = mix(body * (0.4 + sunI * 0.12), sky(r), clamp(fr * 1.1, 0.0, 1.0));
        float alpha = smoothstep(0.0, 0.35, vD) * 0.9 + 0.08 * smoothstep(0.0, 0.05, vD);
        // foam: white water breaking over the bridge's fallen stones and torn into streaks downstream of them, and a
        // little where the riffles are quickest
        { float fz = vW.z - 0.5, fx = smoothstep(3.6, 5.0, vW.x) * smoothstep(10.2, 8.8, vW.x);
          float near = fx * (smoothstep(-1.2, 0.0, fz) * exp(-max(fz, 0.0) / 2.5)) * (0.5 + 0.5 * vn(vec2(vW.x * 0.9, 3.0)));
          float streak = vn(vec2(vW.x * 3.4, vW.z * 0.5 - t * 2.2)) * 0.7 + vn(vec2(vW.x * 7.0, vW.z * 1.4 - t * 3.1)) * 0.3;
          float foam = 0.6 * near * smoothstep(0.62 - near * 0.12, 0.9, streak) + sh * 0.25 * smoothstep(0.8, 0.97, vn(p * 3.0 + vec2(0.0, -t * 2.4)));
          col = mix(col, vec3(0.5, 0.52, 0.5) * (0.3 + sunI * 0.3 + uMoonI * 0.12), clamp(foam, 0.0, 0.7)); alpha = max(alpha, clamp(foam, 0.0, 0.7)); }
        // a faint pale edge where the water laps the bank
        col += vec3(0.3, 0.28, 0.25) * (1.0 - smoothstep(0.0, 0.08, vD)) * 0.25 * smoothstep(-0.02, 0.0, vD);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.frustumCulled = false;
  return { mesh, update(t, L) { U.uTime.value = t; U.uMoonI.value = L.moonI; } };
}

// ---- grass: bent blades in tufts, swaying; patches of a few thousand so whole patches drop out of view
function makeGrass(mask, U, R) {
  const tp = [], tc = [];
  const blade = (ang, lean, h, w) => {
    const c = Math.cos(ang), sn = Math.sin(ang), px = -sn * w, pz = c * w;
    const pt = (k, side) => [c * lean * k * k * h + px * side * (1 - k * 0.9), h * k, sn * lean * k * k * h + pz * side * (1 - k * 0.9)];
    for (const [k0, k1] of [[0, 0.5], [0.5, 1]]) { const A = pt(k0, -1), B = pt(k0, 1), D = pt(k1, 1), E = pt(k1, -1); tp.push(...A, ...B, ...D, ...A, ...D, ...E); for (const k of [k0, k0, k1, k0, k1, k1]) { const g = 0.6 + k * 0.5; tc.push(g, g, g); } }
  };
  blade(0.3, 0.5, 1, 0.07); blade(1.9, 0.9, 0.75, 0.065); blade(3.4, 0.6, 0.9, 0.07); blade(4.9, 1.0, 0.62, 0.06);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(tp.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const tm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide, vertexColors: true });
  tm.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.8;
        float sw = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25;
        transformed.x += sw * 0.16 * position.y * position.y; transformed.z += sw * 0.07 * position.y * position.y;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  // where grass grows thick: round the places the camera comes close to, and in a wide band of the valley floor
  const zones = [[SITE.knoll.x, SITE.knoll.z, 22, 1], [-8, 20, 26, 0.8], [SITE.wolves.x, SITE.wolves.z, 16, 1], [SITE.moonwell.x, SITE.moonwell.z, 14, 1],
    [-12, -40, 24, 0.7], [-10, -75, 26, 0.7], [SITE.drill.x, SITE.drill.z, 14, 0.8], [SITE.signal.x, SITE.signal.z, 10, 0.8], [SITE.grove.x - 6, SITE.grove.z, 14, 0.7], [-36, -20, 18, 0.5], [SITE.courtEye.x - 16, SITE.courtEye.z - 11, 10, 0.8]];
  const cells = new Map(), o = new THREE.Object3D(), col = new THREE.Color(), CS = 16;
  const mc = K.noise2(204, 8);
  for (const [cx, cz, r, dens] of zones) for (let i = 0; i < r * r * 14 * dens; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, m = mask.at(x, z);
    if (R() < m[0] * 1.3 + m[2] * 2 + m[3] || Math.abs(x - riverX(z)) < riverW(z) + 0.3) continue;
    const y = heightAt(x, z), sl = Math.abs(heightAt(x + 0.5, z) - heightAt(x - 0.5, z)) + Math.abs(heightAt(x, z + 0.5) - heightAt(x, z - 0.5));
    if (sl > 0.9 || y < WATER_Y + 0.15) continue;
    const key = Math.floor(x / CS) + ',' + Math.floor(z / CS);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push([x, y, z, m[1], 0.07 + R() * R() * 0.13 + (1 - m[0]) * 0.02, R() * TAU, R()]);
  }
  const g = new THREE.Group();
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(tg, tm, list.length);
    list.forEach(([x, y, z, b, h, a, r], i) => {
      o.position.set(x, y - 0.02, z); o.rotation.set(0, a, 0); o.scale.set(h * 1.5, h, h * 1.5); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      const mac = K.fbm(mc, (x * 0.018 + 100) * 8, (z * 0.018 + 100) * 8, 4);
      col.setRGB(0.36, 0.48, 0.2, THREE.SRGBColorSpace).lerp(new THREE.Color().setRGB(0.5, 0.54, 0.26, THREE.SRGBColorSpace), mac * 0.7 + r * 0.3).multiplyScalar(0.85 + r * 0.25);
      if (x > 12) col.lerp(new THREE.Color().setRGB(0.22, 0.42, 0.3, THREE.SRGBColorSpace), 0.45);
      if (b > 0.4) col.lerp(new THREE.Color().setRGB(0.16, 0.42, 0.3, THREE.SRGBColorSpace), 0.55);
      im.setColorAt(i, col);
    });
    im.receiveShadow = true; im.castShadow = false; im.userData.noAO = true; im.computeBoundingSphere();
    g.add(im);
  }
  return g;
}

// ---- trees. A handful of grown trees (view3d_demo's oak) are each instanced in patches: the bark as one instanced
// mesh, the leaf cards of every tree of that kind in the patch as another. The Court's forest is old: its trees are
// taller and broader, darker leaved, mossy; the Concord's side has few trees left, and stumps where the rest were.
function makeForest(mask, low, R, noTrees, F) {
  // (each kind is grown twice: in full for the trees the views come near, and with one level of branching less, a
  // fifth of the leaf cards, for the deep forest and far slopes that are only ever seen through haze)
  const grow = (k, depth) => { const t = makeTree(K, k.seed, { color: k.color, height: k.h, depth }), bark = [], fol = t.children.find((c) => c.isInstancedMesh);
    t.children[0].traverse((c) => { if (c.isMesh) bark.push(c); }); return { ...k, bark, fol }; };
  const KD = [
    { seed: 11, color: 0x2f6a46, h: 3.2 }, { seed: 23, color: 0x356f40, h: 3.0 }, { seed: 37, color: 0x2a5e4a, h: 3.4 },        // the old forest
    { seed: 41, color: 0x5d8a3a, h: 2.4 }, { seed: 58, color: 0x6f8a3c, h: 2.2 },                                                // valley and ridge trees
  ];
  // (the far kinds also drop their twigs, which are hidden in the leaves from across the valley anyway)
  const kinds = KD.map((k) => grow(k, low ? 2 : 3)).concat(KD.map((k) => { const g = grow(k, 2); g.bark = g.bark.slice(0, 1); return g; }));
  const place = [];        // [kind, x, z, scale, yaw]
  const NEAR = [[SITE.grove.x, SITE.grove.z], [SITE.moonwell.x, SITE.moonwell.z], [SITE.wolves.x, SITE.wolves.z], [14, SITE.bridge.z]];
  // (the Online page looks at the moonwell from the west-south-west: keep that line of sight open, as a glade would be)
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, k = K.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
  const ok = (x, z, clear = 1, town = 1.2) => { const m = mask.at(x, z); return townClear(x, z, town) && m[0] < 0.08 && m[2] < 0.05 && Math.abs(x - riverX(z)) > riverW(z) + 2.5 &&
    Math.hypot(x - SITE.grove.x, z - SITE.grove.z) > 9 * clear && Math.hypot(x - SITE.moonwell.x, z - SITE.moonwell.z) > 6 * clear && segDist(x, z, SITE.moonwell.x, SITE.moonwell.z, SITE.moonwell.x - 10, SITE.moonwell.z + 9) > 4.8 * clear && Math.hypot(x - SITE.knoll.x, z - SITE.knoll.z) > 9; };
  // (the old forest east of the tree line is forest.js's: real trees from view3d/env, placed and drawn there)
  // a few outliers on the valley floor, along the river, and singly on the ridge
  for (let i = 0; i < 40; i++) { const z = -100 + R() * 190, x = riverX(z) + (R() < 0.5 ? -1 : 1) * (riverW(z) + 3 + R() * 6); if (ok(x, z) && Math.abs(x - SITE.knoll.x) + Math.abs(z - SITE.knoll.z) > 12) place.push([3 + (i % 2), x, z, 0.75 + R() * 0.35, R() * TAU]); }
  // the country's (fields.js): small woods down the hollows, trees standing in the hedges, a few thorns on the moor
  for (const [x, z, s] of F.copses) if (ok(x, z)) place.push([8 + (R() < 0.5 ? 1 : 0), x, z, s, R() * TAU]);
  for (const [x, z, s] of F.trees) if (ok(x, z)) place.push([3 + (R() < 0.5 ? 1 : 0), x, z, s, R() * TAU]);
  // woods on the north hill's slopes east of the line, toward the river, thinning to the top
  for (let i = 0; i < 60; i++) { const x = -20 + R() * 35, z = -160 + R() * 50, y = heightAt(x, z); if (y < 3 || y > 26 || R() < y / 40 || x - riverX(z) > -6 && x - riverX(z) < 6) continue; if (ok(x, z)) place.push([(i % 3 ? 3 + (i % 2) : 1) + 5, x, z, 0.9 + R() * 0.5, R() * TAU]); }
  // trees along the two streams' gullies, and here and there in the gardens behind the rows
  for (let i = 0; i < 30; i++) { const x = -88 + R() * 70, z = (i % 2 ? -70 + 3 * Math.sin(x * 0.07 + 1) : 63 + 2.5 * Math.sin(x * 0.06 + 2)) + (R() - 0.5) * 6; if (ok(x, z)) place.push([3 + (i % 2), x, z, 0.65 + R() * 0.3, R() * TAU]); }
  for (let i = 0; i < 18; i++) { const x = -70 + R() * 40, z = -45 + R() * 80; if (ok(x, z, 1, 2.2)) place.push([3 + (i % 2), x, z, 0.65 + R() * 0.3, R() * TAU]); }
  const CS = 32, cells = new Map();
  for (const p of (noTrees ? [] : place)) { const key = p[0] + ':' + Math.floor(p[1] / CS) + ',' + Math.floor(p[2] / CS); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(p); }
  const group = new THREE.Group(), o = new THREE.Object3D(), mT = new THREE.Matrix4(), mC = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), col = new THREE.Color();
  let tris = 0;
  for (const list of cells.values()) {
    const k = kinds[list[0][0]], mats = list.map(([, x, z, s, a]) => { o.position.set(x, heightAt(x, z) - 0.15, z); o.rotation.set(0, a, 0); o.scale.set(s, s * (0.95 + (s % 0.1)), s); o.updateMatrix(); return o.matrix.clone(); });
    for (const b of k.bark) {
      const im = new THREE.InstancedMesh(b.geometry, b.material, list.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
      tris += (b.geometry.index ? b.geometry.index.count : b.geometry.attributes.position.count) / 3 * list.length;
    }
    const f = k.fol, n = f.count, im = new THREE.InstancedMesh(f.geometry, f.material, n * list.length), aN0 = f.geometry.attributes.aN.array, aN = new Float32Array(n * list.length * 3);
    mats.forEach((m, ti) => { q.setFromRotationMatrix(m);
      for (let i = 0; i < n; i++) { f.getMatrixAt(i, mC); mT.multiplyMatrices(m, mC); im.setMatrixAt(ti * n + i, mT); f.getColorAt(i, col); im.setColorAt(ti * n + i, col);
        v.set(aN0[i * 3], aN0[i * 3 + 1], aN0[i * 3 + 2]).applyQuaternion(q); aN.set([v.x, v.y, v.z], (ti * n + i) * 3); } });
    im.geometry = f.geometry.clone(); im.geometry.setAttribute('aN', new THREE.InstancedBufferAttribute(aN, 3));
    im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true; im.computeBoundingSphere(); im.boundingSphere.radius += 1;
    group.add(im); tris += 6 * n * list.length;
  }
  // stumps where the Concord has felled: on the ridge's edge and on the valley side below the town
  const stumpG = new THREE.CylinderGeometry(0.22, 0.3, 0.35, 9); stumpG.translate(0, 0.17, 0);
  const st = [];
  for (let i = 0; i < 60; i++) { const z = -70 + R() * 130, x = i < 40 ? -10.5 - R() * 9 : -84 - R() * 20; if (ok(x, z, 0) && mask.at(x, z)[0] < 0.05) st.push({ p: [x, heightAt(x, z) - 0.05, z], s: 0.7 + R() * 0.8, r: [(R() - 0.5) * 0.1, R() * 6, (R() - 0.5) * 0.1] }); }
  K.scatter(stumpG, K.M.bark({ rep: [1, 1] }), st, group);
  const kt = kinds.map((k) => [k.bark.map((b) => (b.geometry.index ? b.geometry.index.count : b.geometry.attributes.position.count) / 3 + ":" + b.material.color.getHexString()), k.fol.count * 6]);
  return { group, count: place.length, tris, place, kt, perKind: place.reduce((a, p) => (a[p[0]] = (a[p[0]] || 0) + 1, a), {}) };
}
