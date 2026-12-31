// What the 3D view draws over the world that is neither terrain, unit nor effect: the same marks as the 2D views
// (game.js frame), drawn the 3D way.
//
// On the ground (a render target the terrain and water shaders lay over themselves, so every mark follows slopes,
// ramps and cliff tops exactly): selection rings under units and round buildings, the hover ring, owner rings,
// range rings of selected or hovered defences, the Tenements' aura, queued orders and build plans, rally lines,
// order markers, mortar and lightning warning rings, the placement tiles (free / blocked, the Bloom's free tiles for
// the Court), and what the tutorial and a co-op mission draw on the map (their own 2D code, drawn into a canvas that
// is laid on the ground). The render target covers the ground the camera sees, at about 30-60 texels a tile.
//
// Over the picture (the 2D canvas above the 3D one, in screen pixels): health, energy and construction bars, the
// production bubble over your working buildings, the rally flag, and the placement ghost's block while the building's own model (drawn by actors.js) is still loading.
import * as THREE from 'three';
import { sendChanged } from './upload.js';
import { unitHeight, bldHeight, AIR_ALT } from './actors_stub.js';
const rallyOf = (e) => !e.isBld ? null : typeof FB !== 'undefined' ? FB.rallyOf(e) : (e.extra && e.extra.r) || null;

const T = 32, TAU = Math.PI * 2;
const RING_K = { dragon: 0.85 / 1.15 };   // (the selection ring of a kind drawn smaller than its class: see the rings below)
const PA = [0, 0, 0], PB = [0, 0, 0];   // (scratch for drawScreen's projections: no arrays made per bar per frame)
const SHADE_U = [0, 0, 0, 0.34], SHADE_B = [0, 0, 0, 0.5];
const STAND_U = [0.04, 0.04, 0.04, 0.45], STAND_B = [0.06, 0.05, 0.04, 0.32];   // (a kind whose model is still coming: groundMarks)
const ORDER_COL = { m: [110, 255, 110, 0.75], a: [255, 80, 60, 0.8], g: [95, 243, 224, 0.7], r: [236, 208, 138, 0.8], b: [236, 208, 138, 0.8] };

// (colours as the 2D code gives them, parsed once: the same few strings come every frame, hundreds of times)
const RGBA = new Map();
function rgba(s, a = 1) {
  if (typeof s !== 'string') return rgbaParse(s, a);
  const k = s + '|' + a; let v = RGBA.get(k);
  if (!v) { if (RGBA.size > 512) RGBA.clear(); v = rgbaParse(s, a); RGBA.set(k, v); }
  return v;
}
function rgbaParse(s, a) {
  if (Array.isArray(s)) return [s[0] / 255, s[1] / 255, s[2] / 255, s[3] ?? a];
  if (s[0] === '#') { const n = parseInt(s.length === 4 ? s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s.slice(1, 7), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, a]; }
  const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return [1, 1, 1, a];
  const p = m[1].split(',').map(Number); return [p[0] / 255, p[1] / 255, p[2] / 255, (p[3] ?? 1) * a];
}

// Plain rings (one under every unit) are instances of one strip, not triangles built on the CPU: per ring its centre,
// radius and half width, colour and arc (a0, a1 in radians).
const RING_SEG = 48;
const RING_VS = `
attribute vec4 iA; attribute vec4 iC; attribute vec2 iArc;
uniform vec4 rect;
varying vec4 vCol; varying float vE;
void main() { float a = iArc.x + (iArc.y - iArc.x) * position.x, r = iA.z + position.y * iA.w;
  vec2 p = iA.xy + vec2(cos(a), sin(a)) * r; vCol = iC; vE = position.y;
  gl_Position = vec4((p.x - rect.x) / rect.z * 2.0 - 1.0, (p.y - rect.y) / rect.w * 2.0 - 1.0, 0.0, 1.0); }`;
const OV_VS = `
attribute vec4 aCol; attribute float aE;
uniform vec4 rect;
varying vec4 vCol; varying float vE;
void main() { vCol = aCol; vE = aE; gl_Position = vec4((position.x - rect.x) / rect.z * 2.0 - 1.0, (position.z - rect.y) / rect.w * 2.0 - 1.0, 0.0, 1.0); }`;
// (colours given in sRGB, kept so: the ground shader lays them over its lit colour as they are)
const OV_FS = `
varying vec4 vCol; varying float vE;
void main() { float a = vCol.a * smoothstep(1.0, 0.55, abs(vE)); gl_FragColor = vec4(pow(vCol.rgb, vec3(2.2)) * a, a); }`;

export function makeOverlay(stage, terrain, cam, uniforms) {
  // the marks' target: 2048 texels square (16 MB), 1024 on Low (marks a little softer, a quarter of the memory)
  let SIZE = stage.tierName === 'low' ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, type: THREE.UnsignedByteType, generateMipmaps: false });
  stage.onTier.push((name) => { const s = name === 'low' ? 1024 : 2048; if (s !== SIZE) { SIZE = s; rt.setSize(s, s); } });
  rt.texture.minFilter = THREE.LinearFilter; rt.texture.magFilter = THREE.LinearFilter;
  uniforms.tOver.value = rt.texture;
  const rect = new THREE.Vector4(0, 0, 1, 1);
  uniforms.overRect.value = rect;
  const scene = new THREE.Scene(), ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  // the mark batch: triangles with colour and an across-the-stroke coordinate (soft edges)
  let cap = 4096;
  const geo = new THREE.BufferGeometry();
  let P = new Float32Array(cap * 3), C = new Float32Array(cap * 4), E = new Float32Array(cap);
  const setBuffers = () => {
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCol', new THREE.BufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aE', new THREE.BufferAttribute(E, 1).setUsage(THREE.DynamicDrawUsage));
  };
  setBuffers();
  // (both faces: a stroke's quad is wound one way and a disc's the other, and with three.js's default of front faces
  // only every stroke was culled: order lines, rally lines, building frames and dashed range rings never showed)
  const mat = new THREE.ShaderMaterial({ uniforms: { rect: { value: rect } }, vertexShader: OV_VS, fragmentShader: OV_FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  // the instanced rings (drawn last, over the soft discs of Low's shadows and the stand-ins below)
  let rCap = 512, nR = 0, RA = new Float32Array(rCap * 4), RC = new Float32Array(rCap * 4), RR = new Float32Array(rCap * 2);
  const rGeo = new THREE.InstancedBufferGeometry();
  { const pos = [], idx = [];
    for (let i = 0; i <= RING_SEG; i++) pos.push(i / RING_SEG, 1, 0, i / RING_SEG, -1, 0);
    for (let i = 0; i < RING_SEG; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rGeo.setIndex(idx); }
  const setRingBuffers = () => {
    rGeo.setAttribute('iA', new THREE.InstancedBufferAttribute(RA, 4).setUsage(THREE.DynamicDrawUsage));
    rGeo.setAttribute('iC', new THREE.InstancedBufferAttribute(RC, 4).setUsage(THREE.DynamicDrawUsage));
    rGeo.setAttribute('iArc', new THREE.InstancedBufferAttribute(RR, 2).setUsage(THREE.DynamicDrawUsage));
    rGeo._maxInstanceCount = rCap;
  };
  setRingBuffers();
  const rMat = new THREE.ShaderMaterial({ uniforms: { rect: { value: rect } }, vertexShader: RING_VS, fragmentShader: OV_FS, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const rMesh = new THREE.Mesh(rGeo, rMat); rMesh.frustumCulled = false; rMesh.renderOrder = 2; scene.add(rMesh);
  const iring = (x, z, r, wd, c, a0 = 0, a1 = TAU) => {
    if (nR >= rCap) {
      rCap *= 2;
      const a = new Float32Array(rCap * 4); a.set(RA); RA = a; const cc = new Float32Array(rCap * 4); cc.set(RC); RC = cc; const rr = new Float32Array(rCap * 2); rr.set(RR); RR = rr;
      rGeo.dispose(); setRingBuffers();
    }
    const i = nR++;
    RA[i * 4] = x; RA[i * 4 + 1] = z; RA[i * 4 + 2] = r; RA[i * 4 + 3] = Math.max(wd, px * 2.5) / 2;
    RC[i * 4] = c[0]; RC[i * 4 + 1] = c[1]; RC[i * 4 + 2] = c[2]; RC[i * 4 + 3] = c[3]; RR[i * 2] = a0; RR[i * 2 + 1] = a1;
  };
  // the tutorial's and a mission's own drawing (game.js, in map pixels) on a canvas laid on the ground
  const wcv = document.createElement('canvas'); wcv.width = wcv.height = 1024;
  const wctx = wcv.getContext('2d');
  const wtex = new THREE.CanvasTexture(wcv); wtex.colorSpace = THREE.NoColorSpace; wtex.premultiplyAlpha = true;
  const wquad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: wtex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vec2(vUv.x, 1.0 - vUv.y)); gl_FragColor = vec4(pow(max(c.rgb, 0.0), vec3(2.2)), c.a); }',
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  wquad.frustumCulled = false; wquad.visible = false; wquad.renderOrder = -1; scene.add(wquad);

  let n = 0, px = 1 / 40;                         // vertices used; tiles per render-target texel
  const vtx = (x, z, c, e) => {
    if (n >= cap) {
      cap *= 2;
      const p2 = new Float32Array(cap * 3); p2.set(P); P = p2; const c2 = new Float32Array(cap * 4); c2.set(C); C = c2; const e2 = new Float32Array(cap); e2.set(E); E = e2;
      setBuffers();
    }
    P[n * 3] = x; P[n * 3 + 1] = 0; P[n * 3 + 2] = z; C.set(c, n * 4); E[n] = e; n++;
  };
  // a stroke between two points, width in tiles (at least ~2.5 texels so it stays smooth)
  const seg = (x0, z0, x1, z1, wd, c) => {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-5) return;
    const hw = Math.max(wd, px * 2.5) / 2, nx = -(z1 - z0) / L * hw, nz = (x1 - x0) / L * hw;
    vtx(x0 + nx, z0 + nz, c, 1); vtx(x1 + nx, z1 + nz, c, 1); vtx(x1 - nx, z1 - nz, c, -1);
    vtx(x0 + nx, z0 + nz, c, 1); vtx(x1 - nx, z1 - nz, c, -1); vtx(x0 - nx, z0 - nz, c, -1);
  };
  const line = (x0, z0, x1, z1, wd, c, dash, phase = 0) => {
    if (!dash) return seg(x0, z0, x1, z1, wd, c);
    const L = Math.hypot(x1 - x0, z1 - z0), on = dash[0], per = dash[0] + dash[1];
    for (let s = -((phase % per) + per) % per; s < L; s += per) {
      const a = Math.max(0, s), b = Math.min(L, s + on); if (b <= a) continue;
      seg(x0 + (x1 - x0) * a / L, z0 + (z1 - z0) * a / L, x0 + (x1 - x0) * b / L, z0 + (z1 - z0) * b / L, wd, c);
    }
  };
  const ring = (x, z, r, wd, c, dash, phase = 0, a0 = 0, a1 = TAU) => {
    const k = Math.max(16, Math.min(128, Math.ceil(r * 14 * (a1 - a0) / TAU)));
    if (dash) { const per = dash[0] + dash[1]; for (let a = a0 + (phase / r) % (per / r); a < a1; a += per / r) arcSeg(x, z, r, wd, c, a, Math.min(a1, a + dash[0] / r)); return; }
    arcSeg(x, z, r, wd, c, a0, a1, k);
  };
  const arcSeg = (x, z, r, wd, c, a0, a1, k) => {
    k = k || Math.max(2, Math.ceil(r * 14 * (a1 - a0) / TAU));
    const hw = Math.max(wd, px * 2.5) / 2;
    for (let i = 0; i < k; i++) {
      const b0 = a0 + (a1 - a0) * i / k, b1 = a0 + (a1 - a0) * (i + 1) / k, c0 = Math.cos(b0), s0 = Math.sin(b0), c1 = Math.cos(b1), s1 = Math.sin(b1);
      vtx(x + c0 * (r + hw), z + s0 * (r + hw), c, 1); vtx(x + c1 * (r + hw), z + s1 * (r + hw), c, 1); vtx(x + c1 * (r - hw), z + s1 * (r - hw), c, -1);
      vtx(x + c0 * (r + hw), z + s0 * (r + hw), c, 1); vtx(x + c1 * (r - hw), z + s1 * (r - hw), c, -1); vtx(x + c0 * (r - hw), z + s0 * (r - hw), c, -1);
    }
  };
  const disc = (x, z, r, c, soft = 0.3) => {
    const k = Math.max(12, Math.min(64, Math.ceil(r * 16)));
    for (let i = 0; i < k; i++) {
      const b0 = i / k * TAU, b1 = (i + 1) / k * TAU;
      vtx(x, z, c, 0); vtx(x + Math.cos(b0) * r, z + Math.sin(b0) * r, c, soft > 0 ? 1 : 0.5); vtx(x + Math.cos(b1) * r, z + Math.sin(b1) * r, c, soft > 0 ? 1 : 0.5);
    }
  };
  const rectFill = (x0, z0, x1, z1, c) => { vtx(x0, z0, c, 0); vtx(x1, z0, c, 0); vtx(x1, z1, c, 0); vtx(x0, z0, c, 0); vtx(x1, z1, c, 0); vtx(x0, z1, c, 0); };
  const rectLine = (x0, z0, x1, z1, wd, c, dash, ph) => { line(x0, z0, x1, z0, wd, c, dash, ph); line(x1, z0, x1, z1, wd, c, dash, ph); line(x1, z1, x0, z1, wd, c, dash, ph); line(x0, z1, x0, z0, wd, c, dash, ph); };

  // ---- the placement ghost. The building itself is drawn by the model layer, translucent and washed in the verdict's
  // colour (index.js hands actors.js an entity with place: 1 can, 2 cannot, from placing() below; rig.js draws it).
  // While the kind's model is still on its way, this translucent block of its footprint and height stands in.
  let placeNow = -1, placeVal = null;
  function placing(now) {
    if (now === placeNow) return placeVal;
    placeNow = now; placeVal = null;
    if (!(G.mode && G.mode.type === 'build' && G.mouse.in && G.mouse.canvas)) return null;
    const kind = G.mode.kind, info = D.buildings[kind]; if (!info) return null;
    const [mwx, mwy] = toWorld(G.mouse.x, G.mouse.y);
    const [tx, ty] = placementOrigin(kind, mwx, mwy);
    return (placeVal = { kind, tx, ty, s: info.size, ok: !!canPlace(kind, tx, ty) });
  }
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x80ff80, transparent: true, opacity: 0.38, roughness: 0.6, depthWrite: false });
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ghostMat);
  ghost.visible = false; ghost.renderOrder = 5; stage.scene.add(ghost);

  // ---- staked-out plots: where your workers are on their way to raise a building, the Concord pegs it out with
  // string between them and the Court plants a ring of seedlings (pegs and seedlings are small instanced meshes; the
  // trodden ground is a mark)
  const PLOTS = 480, plotM = new THREE.Matrix4(), plotQ = new THREE.Quaternion(), plotS = new THREE.Vector3(), plotP = new THREE.Vector3(), plotE = new THREE.Euler();
  const pegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 0.4, 5).translate(0, 0.2, 0), new THREE.MeshStandardMaterial({ color: 0x8c6b45, roughness: 0.9 }), PLOTS);
  const seeds = new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 0.42, 6).translate(0, 0.21, 0), new THREE.MeshStandardMaterial({ color: 0x2c5520, roughness: 0.9 }), PLOTS);
  // the string runs from peg top to peg top, above the ground (a mark on the ground would lie under the site's footing)
  const strings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.025, 0.025), new THREE.MeshStandardMaterial({ color: 0xc8582c, roughness: 0.8 }), PLOTS);
  for (const m of [pegs, seeds, strings]) { m.count = 0; m.castShadow = true; m.frustumCulled = false; stage.scene.add(m); }
  const plotRnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };
  const putPlot = (m, x, z, sc, lean) => {
    if (m.count >= PLOTS) return;
    plotE.set(lean * (plotRnd(x, z) - 0.5), plotRnd(z, x) * 6.3, lean * (plotRnd(x + 1, z) - 0.5)); plotQ.setFromEuler(plotE);
    plotM.compose(plotP.set(x, terrain.heightAt(x, z) - 0.03, z), plotQ, plotS.set(sc, sc, sc)); m.setMatrixAt(m.count++, plotM);
  };
  // one straight run of string, 0.3 tile above the ground at each end (it sags a little between the pegs' heights)
  const putString = (xa, za, xb, zb) => {
    if (strings.count >= PLOTS) return;
    const ya = terrain.heightAt(xa, za) + 0.3, yb = terrain.heightAt(xb, zb) + 0.3, L = Math.hypot(xb - xa, yb - ya, zb - za);
    plotE.set(0, -Math.atan2(zb - za, xb - xa), Math.atan2(yb - ya, Math.hypot(xb - xa, zb - za)), 'YZX'); plotQ.setFromEuler(plotE);
    plotM.compose(plotP.set((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2), plotQ, plotS.set(L, 1, 1)); strings.setMatrixAt(strings.count++, plotM);
    plotE.order = 'XYZ';
  };
  // (only the plots laid, and only when they changed: the three whole buffers, 480 matrices each, went up every frame,
  // empty or not, the largest share of all the game's uploads)
  const plotsDone = () => { for (const m of [pegs, seeds, strings]) if (m.count) sendChanged(m.instanceMatrix, m.count * 16); };
  const plotsSeen = new Set();
  // (a plot whose building has been laid out is not staked any more: the site's own fence and scaffold stand there.
  // The worker keeps its build order through the whole construction, so the string used to stay over the site and
  // vanish at the moment it was done, which read as the fence changing at the last frame.)
  const plotKey = (kind, cx, cz) => kind + ':' + Math.round(cx * 2) + ':' + Math.round(cz * 2);
  const laidOut = new Set();
  function plot(kind, cx, cz) {
    const k = plotKey(kind, cx, cz); if (plotsSeen.has(k) || laidOut.has(k)) return; plotsSeen.add(k);
    const s = D.buildings[kind].size, h = s / 2 - 0.12, x0 = cx - h, z0 = cz - h, x1 = cx + h, z1 = cz + h;
    if (D.buildings[kind].faction === 'court') {
      rectFill(x0, z0, x1, z1, [0.2, 0.32, 0.12, 0.3]);
      const per = 4 * 2 * h, n = Math.max(8, Math.round(per / 0.55));
      for (let i = 0; i < n; i++) {
        const d = i / n * per, side = Math.floor(d / (2 * h)), f = d - side * 2 * h;
        const [x, z] = side === 0 ? [x0 + f, z0] : side === 1 ? [x1, z0 + f] : side === 2 ? [x1 - f, z1] : [x0, z1 - f];
        putPlot(seeds, x, z, 0.7 + 0.6 * plotRnd(x, z), 0.5);
      }
    } else {
      // (trodden earth inside, and a surveyor's red-ochre string, which reads on pale rock and snow as on grass)
      rectFill(x0, z0, x1, z1, [0.3, 0.22, 0.12, 0.2]);
      const n = Math.max(1, Math.round(2 * h));
      for (let i = 0; i < n; i++) for (const [x, z] of [[x0 + 2 * h * i / n, z0], [x1, z0 + 2 * h * i / n], [x1 - 2 * h * i / n, z1], [x0, z1 - 2 * h * i / n]]) putPlot(pegs, x, z, 1, 0.25);
      const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      for (let i = 0; i < 4; i++) putString(c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1]);
    }
  }

  const shown = { rect: null };
  // what the player sees this frame, worked out once for the marks and the bars (entVisible is not cheap: a building
  // looks at every tile it covers)
  let visAt = -1, visL = [];
  function seen(now) {
    if (now === visAt) return visL;
    visAt = now; visL = [];
    for (const e of G.ents.values()) if (entVisible(e)) visL.push(e);
    return visL;
  }
  function groundMarks(now) {
    pegs.count = 0; seeds.count = 0; strings.count = 0; plotsSeen.clear();
    laidOut.clear(); for (const e of G.ents.values()) if (e.isBld) laidOut.add(plotKey(e.kind, e.x / T, e.y / T));
    const t = now / 1000, me = G.me, heightAt = terrain.heightAt;
    const sel = selected(), mine = sel.filter((e) => e.owner === me);
    const vis = seen(now);
    // Without the shadow pass (Low), a soft dark disc under every unit on the ground and every building, so nothing
    // floats (aircraft have the actors' own blob, at their height's spot). And while a kind's model has not come yet
    // (the view starts before every model is loaded: index.js), the unit is a quiet dark disc on the ground inside its
    // owner's ring, a building its footprint as a patch of shade with a faint line in its owner's colour: a moment's
    // stand-in, not a mark that calls the eye (a full plate of team red read as a bug).
    const blobs = !stage.renderer.shadowMap.enabled, has = api.hasModel;
    for (const e of vis) {
      if (e.isRes) continue;
      const x = e.x / T, z = e.y / T, stand = has && !has(e.kind);
      if (e.isBld) {
        const r = (e.w || 2) / 2;
        if (blobs) disc(x - r * 0.3, z - r * 0.25, r * 1.35, SHADE_B);   // (a little to the west and north, where the sun's shadows fall: stage.js LIGHTS, the sun stands in the south-east)
        if (stand) { rectFill(x - r, z - r, x + r, z + r, STAND_B); rectLine(x - r + 0.1, z - r + 0.1, x + r - 0.1, z + r - 0.1, 0.06, rgba(myColor(e.owner), 0.4)); }
      } else {
        const r = e.r / T;
        // (a contact shadow inside the owner's ring, thrown a little away from the sun: at 1.4 r it filled the ring, and
        // on sand the darkened ground inside read as an orange plate under every unit)
        if (blobs && !e.air) disc(x - r * 0.3, z - r * 0.25, r * 0.85, SHADE_U);
        if (stand) disc(x, z, r * 0.85, STAND_U, 0.15);
      }
    }
    // No ring under an unselected unit (the owner: "the thick circles under units are not good, they have to be
    // visible without"): its side reads from its own paint (rig.js gives the team paint a little light of its own).
    // A selected unit gets a thin crisp ring in the selection colour, hugging the ground (fainter under an aircraft,
    // whose ring lies on the ground far below it); the unit under the cursor a thin one, red for an enemy's. (RING_K: a
    // kind drawn smaller than its sim radius suggests, the ring follows the drawing: the Elder Dragon, drawn at 0.85
    // instead of the capital class's 1.15, view3d/drawscale.js)
    for (const e of vis) {
      if (e.isBld || e.isRes) continue;
      const x = e.x / T, z = e.y / T, r = e.r / T * (RING_K[e.kind] || 1), ak = e.air ? 0.6 : 1;
      if (G.sel.has(e.id)) iring(x, z, r + 0.1, 0.035, rgba(selCol(e), 0.95 * ak));
      else if (G.hover === e) iring(x, z, r + 0.1, 0.03, e.owner >= 0 && e.owner !== me && !isAlly(e.owner) ? [1, 0.3, 0.24, 0.9 * ak] : [1, 1, 1, 0.6 * ak]);
    }
    // buildings: a frame round the footprint when selected or hovered (just outside it: the marks lie on the ground,
    // and a model covers its footprint, so a frame inside would be hidden under the walls)
    for (const e of vis) {
      if (!(e.isBld || e.isRes)) continue;
      const s = G.sel.has(e.id), hv = G.hover === e && !s;
      if (!s && !hv) continue;
      const o = e.isRes ? -0.06 : 0.16;
      const c = s ? rgba(selCol(e), 0.95) : [1, 1, 1, 0.5], x0 = e.ox - o, z0 = e.oy - o, x1 = e.ox + e.w + o, z1 = e.oy + e.h + o, L = Math.min(0.8, e.w * 0.3);
      for (const [cx, cz, dx, dz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x1, z1, -1, -1], [x0, z1, 1, -1]]) { seg(cx, cz, cx + dx * L, cz, 0.05, c); seg(cx, cz, cx, cz + dz * L, 0.05, c); }
      rectLine(x0, z0, x1, z1, 0.03, [c[0], c[1], c[2], c[3] * 0.4]);
    }
    // a Relic Engine being captured: a faint ring round it and an arc that fills clockwise from the north in the
    // capturing side's colour (the entity carries the progress: extra.cp 0..100 and extra.cpp, the capturing seat)
    for (const e of vis) {
      const cx = e.extra;
      if (e.kind !== 'relic' || !cx || cx.cp == null || cx.cpp == null) continue;
      const x = e.x / T, z = e.y / T, r = (e.w || 2) / 2 + 0.45, col = myColor(cx.cpp), f = Math.max(0, Math.min(1, cx.cp / 100));
      ring(x, z, r, 0.16, [0, 0, 0, 0.35]); ring(x, z, r, 0.07, rgba(col, 0.3));
      if (f > 0) ring(x, z, r, 0.12, rgba(col, 0.95), null, 0, -TAU / 4, -TAU / 4 + TAU * f);
    }
    // the reach of a selected or hovered defence (yours gold, anyone else's red); with more than three selected, each
    // ring thin and faint (a selected line of towers drew a screenful of bold dashed rings)
    let nDef = 0;
    for (const e of sel) if (e && e.isBld && D.buildings[e.kind] && D.buildings[e.kind].range) nDef++;
    const manyDef = nDef > 3;
    for (const e of new Set([...sel, G.hover])) {
      if (!e || !e.isBld || !entVisible(e) || (e.extra && e.extra.p !== undefined)) continue;
      const rg = D.buildings[e.kind] && D.buildings[e.kind].range;
      const a = G.sel.has(e.id) ? (manyDef && G.hover !== e ? 0.3 : 0.8) : 0.5, w = manyDef && G.hover !== e ? 0.035 : 0.06;
      if (rg) ring(e.x / T, e.y / T, rg, w, isAlly(e.owner) ? [1, 0.86, 0.47, a] : [1, 0.35, 0.27, a], [0.5, 0.25], t * 0.4);
    }
    // the Tenements' aura (yours only): a thin faint ring, only while a Tenement is placed or for a selected one
    // (game.js auraShown: a ring round every Tenement covered a built-up base)
    for (const e of G.ents.values()) {
      if (!e.isBld || e.owner !== me || (e.extra && e.extra.p !== undefined)) continue;
      const au = D.buildings[e.kind].aura; if (!au || !auraShown(e)) continue;
      ring(e.x / T, e.y / T, au.radius, 0.035, [0.55, 0.85, 1, 0.3], null, 0);
    }
    // the orders of the selected units, current and queued: from each unit a thin marching dashed line through its
    // waypoints, in the order's colour (move green, attack red, gather cyan, repair and build gold), a dot at each
    // waypoint and an arrowhead at the last. Every selected unit's, however many (a big selection fainter and
    // thinner, all of it in the one batch of ground marks). A target in the fog is not given away: the line ends
    // where the target was last seen (orderSeen)
    // (a dash is a quad of its own: a hundred units' marching dashes were 180 000 vertices, 30 ms a frame. Past a
    // dozen units the lines are solid, a quad a leg)
    const big = G.sel.size > 12, many = big && !G.keys.Shift, oa = many ? 0.35 : 1, ow = many ? 0.035 : 0.05, dash = big ? null : [0.3, 0.2];
    for (const e of mine) {
      if (e.isBld || !Array.isArray(e.extra) || !e.extra.length) continue;
      let x = e.x / T, z = e.y / T, k = 0;
      const last = e.extra.length - 1;
      for (const [c, ox0, oy0, kind, tid] of e.extra) {
        let ox = ox0, oy = oy0;
        // only an order on a unit or building (tid: the simulation's order_point) is held where its target was last
        // seen; a move, attack-move or patrol into the fog goes to the spot clicked, which is the player's own
        // knowledge (keyed by the waypoint, a new order into the fog drew to the old order's spot: note 112)
        if (tid) {
          if (typeof isVisible !== 'function' || isVisible(ox, oy)) orderSeen.set(tid, [ox, oy, now]);
          else { const m = orderSeen.get(tid); if (m) { ox = m[0]; oy = m[1]; m[2] = now; } }
        }
        const c0 = ORDER_COL[c] || [255, 255, 255, 0.8], col = rgba([c0[0], c0[1], c0[2], c0[3] * oa]), tx = ox / T, tz = oy / T;
        line(x, z, tx, tz, ow, col, dash, -t * 0.45);
        if (c === 'b' && kind) plot(kind, tx, tz);
        else if (k === last) {
          const L = Math.hypot(tx - x, tz - z);
          if (L > 0.4) { const ux = (tx - x) / L, uz = (tz - z) / L, h = 0.22; seg(tx, tz, tx - ux * h - uz * h * 0.6, tz - uz * h + ux * h * 0.6, ow * 1.3, col); seg(tx, tz, tx - ux * h + uz * h * 0.6, tz - uz * h - ux * h * 0.6, ow * 1.3, col); }
          else disc(tx, tz, 0.09, col);
        } else disc(tx, tz, 0.08, col);
        x = tx; z = tz; k++;
      }
      // a patrol (as the page sent it, G.patrols): the way back to where it set out, so the loop shows
      const pt = G.patrols && G.patrols.get(e.id), o0 = e.extra[0];
      if (pt && o0[0] === 'a' && Math.abs(o0[1] - pt.x) < 48 && Math.abs(o0[2] - pt.y) < 48) {
        const col = rgba([255, 208, 96, 0.7 * oa]), px0 = o0[1] / T, pz0 = o0[2] / T;
        line(px0, pz0, pt.ox / T, pt.oy / T, ow, col, dash, -t * 0.45);
        disc(pt.ox / T, pt.oy / T, 0.08, col);
      }
    }
    if (orderSeen.size > 4096) for (const [key, m] of orderSeen) if (now - m[2] > 5000) orderSeen.delete(key);
    // your workers' building plans: the plot staked out (plot(), above)
    for (const e of G.ents.values()) {
      if (e.owner !== me || !isWorker(e) || G.sel.has(e.id) || !Array.isArray(e.extra)) continue;
      for (const [c, x, y, kind] of e.extra) {
        if (c !== 'b' || !kind) continue;
        plot(kind, x / T, y / T);
      }
    }
    // building sites just placed, until the worker's plan shows them (game.js FB: the lockstep input delay)
    if (typeof FB !== 'undefined') for (const st of FB.sites()) {
      plot(st.kind, st.x / T, st.y / T);
    }
    plotsDone();
    // rally lines from your selected buildings (where the click put them, before the game has it: FB.rallyOf)
    for (const e of mine) {
      const r = rallyOf(e); if (!r) continue;
      const [rx, ry] = r;
      line(e.x / T, e.y / T, rx / T, ry / T, 0.1, [0, 0, 0, 0.35], [0.19, 0.19], -t * 0.5);
      line(e.x / T, e.y / T, rx / T, ry / T, 0.05, [0.93, 0.82, 0.54, 0.85], [0.19, 0.19], -t * 0.5);
      ring(rx / T, ry / T, 0.22, 0.04, [0.93, 0.82, 0.54, 0.8]);
    }
    // order markers: a ring closing on the spot with four chevrons; on a target, a ring round it
    for (const mk of G.markers) {
      if (mk.ent) {
        const e = G.ents.get(mk.ent); if (!e) continue;
        const f = (now - mk.t) / 700, rr = (e.isBld ? e.w * 0.62 : e.r / T + 0.18) * (1.25 - f * 0.25);
        ring(e.x / T, e.y / T, rr, 0.08 * (1 - f) + 0.02, rgba(mk.col, 1));
        continue;
      }
      const f = (now - mk.t) / 500, rr = (14 * (1 - f) + 4) / T, a = 1 - f * f, c = rgba(mk.col, a), x = mk.x / T, z = mk.y / T;
      ring(x, z, rr, 0.11, [0, 0, 0, 0.45 * a]); ring(x, z, rr, 0.055, c);
      for (let k = 0; k < 4; k++) {
        const an = k * Math.PI / 2 + Math.PI / 4, cx = x + Math.cos(an) * (rr + 0.16), cz = z + Math.sin(an) * (rr + 0.16);
        seg(cx + Math.cos(an + 0.7) * 0.12, cz + Math.sin(an + 0.7) * 0.12, cx - Math.cos(an) * 0.09, cz - Math.sin(an) * 0.09, 0.055, c);
        seg(cx - Math.cos(an) * 0.09, cz - Math.sin(an) * 0.09, cx + Math.cos(an - 0.7) * 0.12, cz + Math.sin(an - 0.7) * 0.12, 0.055, c);
      }
      if (mk.col === '#ff5040') { seg(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 0.06, c); seg(x + 0.12, z - 0.12, x - 0.12, z + 0.12, 0.06, c); }
    }
    // incoming shells and lightning: a ring tightening as the strike comes. A storm's edge and its darkening ground
    // are the effects' (fx.js stormFrame: a ring of cold light laid on the ground); drawn here too, the two edges
    // stood one over the other, so for lightning only the tightening ring is the overlay's.
    for (const m of G.targets) {
      const f = (now - m.t0) / m.dur, R0 = (m.r || 1.4 * T) / T, lc = m.col === 'lightning', pulse = 0.5 + 0.5 * Math.sin(now / 90);
      if (!lc) {
        disc(m.x / T, m.y / T, R0, [1, 0.47, 0.24, 0.1 + 0.08 * pulse], 0);
        ring(m.x / T, m.y / T, R0, 0.05, [1, 0.67, 0.35, 0.55 + 0.3 * pulse]);
      }
      ring(m.x / T, m.y / T, R0 * (1 - f) + 0.1, 0.045, lc ? [0.86, 0.92, 1, 0.85] : [1, 0.9, 0.63, 0.8]);
    }
    aimMarks(t, mine);
    // placement: each tile of the footprint free (green) or not (red), the Court's free Bloom round the cursor
    ghost.visible = false;
    if (placing(now)) {
      const pl = placing(now), kind = pl.kind, info = D.buildings[kind], s = pl.s, tx = pl.tx, ty = pl.ty, ok = pl.ok;
      if (info.aura) ring(tx + s / 2, ty + s / 2, info.aura.radius, 0.045, [0.55, 0.85, 1, 0.5], [0.4, 0.25], t * 0.3);
      if (info.needsBloom) {
        const RAD = 7, cx = tx + s / 2, cy = ty + s / 2, mineB = me + 1;
        for (let y = Math.max(0, Math.floor(cy - RAD)); y < Math.min(G.h, Math.ceil(cy + RAD)); y++) for (let x = Math.max(0, Math.floor(cx - RAD)); x < Math.min(G.w, Math.ceil(cx + RAD)); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), j = y * G.w + x;
          if (d > RAD || G.bloom[j] !== mineB || G.blocked[j]) continue;
          const a = Math.min(1, 1.4 * (1 - d / RAD));
          rectFill(x + 0.06, y + 0.06, x + 0.94, y + 0.94, [0.59, 1, 0.7, 0.12 * a]); rectLine(x + 0.08, y + 0.08, x + 0.92, y + 0.92, 0.03, [0.78, 1, 0.82, 0.4 * a]);
        }
      }
      for (let y = ty; y < ty + s; y++) for (let x = tx; x < tx + s; x++) {
        let free = kind === 'pump' ? ok : (x >= 0 && y >= 0 && x < G.w && y < G.h && !G.blocked[y * G.w + x]);
        if (free) { const bl = G.bloom[y * G.w + x]; if ((bl && bl !== me + 1 && G.faction === 'court') || (info.needsBloom && bl !== me + 1)) free = false; }
        if (free && info.townhall) for (const r of G.ents.values()) if (r.isRes && x >= r.ox - 3 && x < r.ox + r.w + 3 && y >= r.oy - 3 && y < r.oy + r.h + 3) { free = false; break; }
        rectFill(x + 0.04, y + 0.04, x + 0.96, y + 0.96, free ? [0.31, 1, 0.31, api.placeModel ? 0.16 : 0.3] : [1, 0.24, 0.16, 0.42]);   // (fainter free tiles under the model: it carries the verdict)
      }
      if (info.range) ring(tx + s / 2, ty + s / 2, info.range, 0.06, [1, 0.86, 0.47, 0.8], [0.5, 0.25], t * 0.4);
      const cx = tx + s / 2, cz = ty + s / 2;
      let y0 = 1e9; for (const [ax, az] of [[tx, ty], [tx + s, ty], [tx, ty + s], [tx + s, ty + s], [cx, cz]]) y0 = Math.min(y0, heightAt(ax, az));
      ghost.position.set(cx, y0 - 0.05, cz); ghost.scale.set(s - 0.3, bldHeight(s) + 0.05, s - 0.3);
      ghostMat.color.set(ok ? 0x90ff90 : 0xff7060); ghost.visible = !api.placeModel;
    }
  }
  const orderSeen = new Map();     // target id -> [x, y, when]: where an order's target was last seen
  // ---- aiming an ability or Attack Ground: the exact area it will hit follows the cursor on the ground, and the cast
  // range round each selected caster that can cast it. Outside every caster's range the area is drawn dimmed and red
  // (the order is still given: the caster walks into range first). AIM: the command -> the data key on the caster
  // (its range and radius, as the simulation reads them), and how the area is drawn.
  const AIM = {
    lightning: { key: 'lightning', col: [0.62, 0.78, 1] }, roots: { key: 'roots', col: [0.56, 0.88, 0.48] },
    entangle: { key: 'entangle', col: [0.56, 0.88, 0.48] }, blight: { key: 'blight', col: [0.75, 0.85, 0.38] },
    bloomheal: { key: 'bloomheal', col: [0.62, 0.9, 0.5] }, thornwall: { key: 'thornwall', col: [0.8, 0.66, 0.4] },
    ground: { key: null, col: [1, 0.45, 0.3] }, flare: { key: 'flare', col: [1, 0.84, 0.5] },
    mirror: { key: 'mirror', col: [0.72, 0.5, 1], point: true }, snipe: { key: 'snipe', col: [1, 0.4, 0.3], point: true },
    wispmark: { key: 'wispmark', col: [0.62, 0.82, 1], point: true }, inferno: { key: 'inferno', col: [1, 0.55, 0.25], line: true },
  };
  function aimSpec(cmd, e) {
    const A = AIM[cmd], d = D.units[e.kind] || D.buildings[e.kind]; if (!A || !d) return null;
    if (cmd === 'ground') return d.groundAttack || d.weapon === 'mortar' ? { range: d.range, min: d.minRange || 0, radius: d.splash || 1 } : null;
    const sp = d[A.key]; if (!sp || typeof sp !== 'object') return null;
    return { range: sp.range, min: 0, radius: sp.radius || 0, length: sp.length };
  }
  function aimMarks(t, mine) {
    if (!(G.mode && G.mode.type === 'target' && AIM[G.mode.cmd] && G.mouse.in && G.mouse.canvas)) return;
    const cmd = G.mode.cmd, A = AIM[cmd], [mwx, mwy] = toWorld(G.mouse.x, G.mouse.y), mx = mwx / T, mz = mwy / T;
    let spec = null, inRange = false, near = null, nd = 1e9;
    for (const e of mine) {
      const sp = aimSpec(cmd, e); if (!sp) continue;
      spec = spec || sp;
      const ex = e.x / T, ez = e.y / T, dd = Math.hypot(mx - ex, mz - ez);
      if (dd < nd) { nd = dd; near = e; }
      if (sp.range == null || (dd <= sp.range + (e.isBld ? 0 : 0.05) && dd >= sp.min)) inRange = true;
      // the caster's reach: a dashed ring (and the mortar's dead zone close in), faint unless the cursor is out of it
      if (sp.range != null && sp.range < 40) {
        // (each over a faint dark under-stroke, so the dashes show on snow and sand too)
        ring(ex, ez, sp.range, 0.11, [0, 0, 0, 0.22]); ring(ex, ez, sp.range, 0.055, [A.col[0], A.col[1], A.col[2], 0.6], [0.5, 0.25], t * 0.4);
        if (sp.min) { ring(ex, ez, sp.min, 0.09, [0, 0, 0, 0.2]); ring(ex, ez, sp.min, 0.045, [1, 0.4, 0.3, 0.5], [0.3, 0.25], t * 0.4); }
      }
    }
    if (!spec) return;
    const ok = inRange, c = ok ? A.col : [1, 0.38, 0.3], a = ok ? 1 : 0.55;
    if (A.line && near && spec.length) {
      // Inferno Sweep: the band of ground the Dragon's swoop sets alight, from the Dragon toward the cursor
      const ex = near.x / T, ez = near.y / T, L = Math.hypot(mx - ex, mz - ez) || 1, ux = (mx - ex) / L, uz = (mz - ez) / L, w = spec.radius, ex2 = ex + ux * spec.length, ez2 = ez + uz * spec.length;
      for (const sd of [-1, 1]) { line(ex - uz * w * sd, ez + ux * w * sd, ex2 - uz * w * sd, ez2 + ux * w * sd, 0.1, [0, 0, 0, 0.35 * a]); line(ex - uz * w * sd, ez + ux * w * sd, ex2 - uz * w * sd, ez2 + ux * w * sd, 0.05, [c[0], c[1], c[2], 0.8 * a]); }
      ring(ex2, ez2, w, 0.05, [c[0], c[1], c[2], 0.8 * a], null, 0, Math.atan2(uz, ux) - Math.PI / 2, Math.atan2(uz, ux) + Math.PI / 2);
      return;
    }
    if (A.point || !spec.radius) {
      // a unit or point ability: a small reticle, no area
      ring(mx, mz, 0.35, 0.09, [0, 0, 0, 0.35 * a]); ring(mx, mz, 0.35, 0.045, [c[0], c[1], c[2], 0.9 * a]);
      return;
    }
    // the area itself, readable on snow and sand as on dark volcanic ground, by day and night: a soft fill in two
    // layers (a dark tint of the ability's colour, which shows on bright ground, and the colour itself, which shows on
    // dark), a wide dark under-stroke and over it a crisp edge in the colour, a slow white dash on the edge and a
    // centre dot. (It was a 0.1 fill and a 0.06 edge: at game zoom a pale ring that snow and sand swallowed.)
    const R = spec.radius;
    disc(mx, mz, R, [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, ok ? 0.26 : 0.18], 0.25);
    disc(mx, mz, R, [c[0], c[1], c[2], ok ? 0.12 : 0.08], 0.25);
    ring(mx, mz, R, 0.24, [0, 0, 0, 0.6 * a]);
    ring(mx, mz, R, 0.11, [c[0], c[1], c[2], a]);
    ring(mx, mz, R, 0.05, [1, 1, 1, 0.45 * a], [0.35, 0.55], t * 0.6);
    ring(mx, mz, 0.12, 0.07, [0, 0, 0, 0.45 * a]); ring(mx, mz, 0.12, 0.05, [c[0], c[1], c[2], 0.9 * a]);
  }
  function worldCanvas(now, need) {
    wquad.visible = false;
    if (!need) return;
    const W = wcv.width, k = W / (rect.z * T);
    wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.clearRect(0, 0, W, W);
    wctx.setTransform(k, 0, 0, W / (rect.w * T), -rect.x * T * k, -rect.y * T * W / (rect.w * T));
    TUT.drawWorld(wctx, now);
    if (typeof coopDrawWorld === 'function') coopDrawWorld(wctx, now);
    wtex.needsUpdate = true; wquad.visible = true;
  }

  const api = {
    hasModel: null,                 // (index.js: (kind) => whether the kind's model is in)
    placeModel: false,              // (index.js: the placement ghost is drawn as the model this frame, not the block)
    placing,                        // the placement under the cursor this frame: { kind, tx, ty, s, ok } or null
    // the marks on the ground for this frame, into the render target
    update(now) {
      // the ground the screen shows (the whole canvas: marks under the HUD show through its gaps), square, clamped
      const q = cam.groundQuad(cam.st.ty, false);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      x0 = Math.max(-2, x0 - 2); z0 = Math.max(-2, z0 - 3); x1 = Math.min(G.w + 2, x1 + 2); z1 = Math.min(G.h + 2, z1 + 2);
      const side = Math.max(8, x1 - x0, z1 - z0);
      // (the square snapped to whole texels, so marks do not shimmer as the camera scrolls)
      px = side / SIZE;
      rect.set(Math.floor(x0 / px) * px, Math.floor(z0 / px) * px, side, side);
      n = 0; nR = 0;
      groundMarks(now);
      const need = (typeof TUT !== 'undefined' && TUT.active()) || !!G.coop;
      worldCanvas(now, need);
      // (only what was laid this frame, and of that only what differs from the frame before, is uploaded: the marks
      // are in map coordinates, so a still selection costs nothing however the camera moves; sendChanged)
      if (n) for (const k of ['position', 'aCol', 'aE']) sendChanged(geo.attributes[k], n * geo.attributes[k].itemSize);
      geo.setDrawRange(0, n);
      if (nR) for (const k of ['iA', 'iC', 'iArc']) sendChanged(rGeo.attributes[k], nR * rGeo.attributes[k].itemSize);
      rGeo.instanceCount = nR; rMesh.visible = nR > 0; mesh.visible = n > 0;
      // (the renderer is left on the canvas, never handed back the target it had: after a resize or a tier change that
      // is the frame's old target, already disposed, and binding it again would quietly rebuild it, a whole multisampled
      // frame's worth of graphics memory held for good at every resize; the frame sets its own target anyway)
      const r = stage.renderer, pc = r.getClearAlpha(), col = new THREE.Color(); r.getClearColor(col);
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, false, false);
      if (n || nR || wquad.visible) r.render(scene, ocam);
      r.setRenderTarget(null); r.setClearColor(col, pc);
      return n;
    },
    // the bars and bubbles over the picture, on the 2D canvas (CSS pixels; ctx already cleared)
    drawScreen(ctx, now, topOf, spanOf) {
      const t = now / 1000;
      const blds = [], units = [];
      for (const e of seen(now)) { if (e.isRes) continue; (e.isBld ? blds : units).push(e); }
      const pxTile = (x, y, z) => { const a = cam.project(x, y, z, PA), b = cam.project(x + 1, y, z, PB); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
      const P = [0, 0, 0];
      // production bubbles over your own working buildings
      for (const e of blds) {
        if (e.owner !== G.me || !e.extra || !e.extra.q || !e.extra.q.length) continue;
        const [k, pct] = e.extra.q[0], x = e.ox + e.w - 0.3, z = e.oy + 0.4, y = terrain.heightAt(e.x / T, e.y / T) + topOf(e) + 0.2;
        cam.project(x, y, z, P); if (P[2] > 1) continue;
        const bx = P[0], by = P[1];
        R.circle(ctx, bx, by, 13, 'rgba(20,14,8,.85)', 'rgba(236,208,138,.5)', 1.2);
        ctx.beginPath(); ctx.arc(bx, by, 13, -Math.PI / 2, -Math.PI / 2 + TAU * pct / 100); ctx.strokeStyle = '#8fe07a'; ctx.lineWidth = 3; ctx.stroke();
        ctx.drawImage(R.icon(k, myColor(G.me), 48), bx - 10, by - 10, 20, 20);
        if (e.extra.q.length > 1) { ctx.font = 'bold 10px Cinzel, serif'; ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText('+' + (e.extra.q.length - 1), bx + 11, by + 12); ctx.fillText('+' + (e.extra.q.length - 1), bx + 11, by + 12); }
      }
      // health bars (only while hurt, selected or hovered unless the player chose Always: showBar), energy, construction
      for (const e of [...blds, ...units]) {
        const ba = showBar(e);                             // (game.js: its opacity, 0 for none; a healed unit's fades)
        if (!ba) continue;
        // (a mine lies hidden in the grass: a bar over each of them would mark the minefield, and be most of what one
        // sees of it, so only a damaged, selected or hovered one has its bar)
        if (e.kind === 'mine' && e.hp >= e.maxhp && !G.sel.has(e.id) && G.hover !== e) continue;
        // (a neutral structure, the Spire or a Relic, is drawn in the unexplored dark on maps that are not blind, but
        // its bar would float over the black: none until the player has seen its ground)
        if (e.owner < 0 && typeof isExplored === 'function' && !isExplored(Math.floor(e.x / T), Math.floor(e.y / T))) continue;
        const x = e.x / T, z = e.y / T, y = terrain.heightAt(x, z) + topOf(e) + (e.air ? Math.sin(t * 1.6 + e.id) * 0.04 : 0);
        cam.project(x, y, z, P); if (P[2] > 1 || P[0] < -60 || P[1] < -30 || P[0] > innerWidth + 60 || P[1] > innerHeight + 30) continue;
        const k = pxTile(x, y, z) / T, f = e.hp / e.maxhp, cons = e.isBld && e.extra && (e.extra.p !== undefined || Array.isArray(e.extra.cv));
        // (n-wing: a conversion under way, the Foundry's heavy bay or the Cannon Tower, shows its progress as a construction does)
        const consP = cons ? (e.extra.p !== undefined ? e.extra.p : e.extra.cv[1] || 0) : 0;
        const bw = Math.round((e.isBld ? e.w * T * 0.62 : Math.max(18, Math.min(60, e.r * 2.3))) * Math.max(0.55, Math.min(1.6, k)));
        // (an aircraft seen from the steep game camera covers the ground round its point, wings and all: the bar goes
        // past the near half of its span, else it lies across the body)
        // ([qa8] the landed Dragon too: its bar lay across its back, wings and tail spread round its point as in flight)
        const wide = e.air || (!e.isBld && typeof D !== 'undefined' && D.units[e.kind] && D.units[e.kind].flight);
        const top = P[1] - 10 - (wide && spanOf ? spanOf(e) * k * T * 0.5 : 0), en = e.ab && e.ab.energy && e.owner === G.me ? e.ab.energy[0] / e.ab.energy[1] : 0;
        ctx.globalAlpha = ba;
        R.hpBar(ctx, P[0], top, bw, f, e.maxhp, en, barH(e), e.isBld && typeof bldWhole === 'function' ? bldWhole(e) : null);
        ctx.globalAlpha = 1;
        if (cons) { ctx.fillStyle = 'rgba(10,8,6,.8)'; ctx.fillRect(P[0] - bw / 2 - 1, top + 5, bw + 2, 4); ctx.fillStyle = '#ecd08a'; ctx.fillRect(P[0] - bw / 2, top + 6, bw * consP / 100, 2); }
      }
      // your town halls' worker counts (coal and aether), over the roof
      for (const e of blds) {
        const sat = hallSat(e);                            // (game.js: none for a Heart Grove's coal before its Coal Roots)
        if (!sat || (!sat[1] && !sat[3])) continue;
        const x = e.x / T, z = e.y / T; cam.project(x, terrain.heightAt(x, z) + topOf(e), z, P); if (P[2] > 1) continue;
        satTag(ctx, P[0], P[1] - 30, sat);                 // (game.js: the tag itself, as in the 2D views)
      }
      // the Oracle's mark over a marked unit
      for (const e of units) {
        if (!(e.markUntil > now)) continue;
        const x = e.x / T, z = e.y / T; cam.project(x, terrain.heightAt(x, z) + topOf(e) + 0.35, z, P); if (P[2] > 1) continue;
        const y = P[1] + Math.sin(t * 3 + e.id) * 2;
        R.circle(ctx, P[0], y, 9, 'rgba(140,200,255,.18)');
        R.ellipse(ctx, P[0], y, 7, 4, 'rgba(225,240,255,.85)', 'rgba(80,130,200,.9)', 1);
        R.circle(ctx, P[0], y, 2.4, '#3a7ad0');
      }
      // the rally flag in your colour at a selected building's rally point
      for (const e of mySelected()) {
        const r = rallyOf(e); if (!r) continue;
        const [rx, ry] = r, x = rx / T, z = ry / T;
        // (a rally onto a building: the flag stands on its roof, not hidden inside it)
        let on = null; for (const o of G.ents.values()) if (o.isBld && x >= o.ox && x < o.ox + o.w && z >= o.oy && z < o.oy + o.h && entVisible(o)) { on = o; break; }
        const y = terrain.heightAt(x, z) + (on ? topOf(on) : 0);
        const a = cam.project(x, y, z, [0, 0, 0]), b = cam.project(x, y + 0.75, z, [0, 0, 0]);
        if (a[2] > 1) continue;
        const wv = Math.sin(now / 180) * 1.5, hgt = a[1] - b[1], fx = b[0], fy = b[1];
        R.line(ctx, a[0], a[1], fx, fy, '#2a2018', 2.2); R.line(ctx, a[0], a[1], fx, fy, '#d8c8a0', 1);
        const s = hgt / 20;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + 6 * s, fy - 1 * s + wv, fx + 12 * s, fy + 3 * s + wv); ctx.lineTo(fx + 12 * s, fy + 9 * s + wv);
        ctx.quadraticCurveTo(fx + 6 * s, fy + 5 * s + wv, fx, fy + 8 * s); ctx.closePath();
        ctx.fillStyle = myColor(G.me); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.stroke();
      }
    },
    get rect() { return rect; },
    get target() { return rt; },
    // (the marks' own two programs, compiled with the battle's warm-up, index.js warmUp: they are drawn into the marks'
    // target, not with the scene, and were first compiled at the first mark in play)
    warm() { stage.renderer.compile(scene, ocam); },
    dispose() { rt.dispose(); geo.dispose(); mat.dispose(); rGeo.dispose(); rMat.dispose(); wtex.dispose(); stage.scene.remove(ghost); ghost.geometry.dispose(); ghostMat.dispose(); for (const m of [pegs, seeds, strings]) { stage.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); } },
  };
  return api;
}
export { unitHeight, bldHeight, AIR_ALT };
