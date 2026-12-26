// Cocoons of woven roots and silk (court.md: [hatchCocoon] at a Brood Hollow's spawn point, [growthCocoon] over a
// Court building's plot for the first half of its construction). One instanced mesh of shell petals: five petals
// make a cocoon, each a fifth of a bulb hinged at its foot, so a cocoon swells (the petals scaled up from the ground),
// splits (each petal turned outward on its hinge) and sinks (lowered into the earth) by matrices alone. The seams
// glow by the instance colour (it tints only the glow, never the bark): a hatch's in the owner's colour, a growing
// plot's a faint warmth (a growing plot is a low mound, its height given by the caller).
// Only the live petals are drawn: a handful of instances, none when nothing hatches or grows.
import * as THREE from 'three';

const TAU = Math.PI * 2, NP = 5;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

// the bulb's radius by height (0 at the foot .. 1 at the tip): a full belly low, drawn to a point at the top
const prof = (v) => Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * v)), 0.75) * (1 - 0.25 * v);
const R0 = prof(0);

function petalGeometry() {
  const U = 6, V = 10, pos = [], uv = [], idx = [], a0 = -TAU / NP / 2;
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const v = j / V, u = i / U, a = a0 + u * TAU / NP, r = prof(v) * (1 + 0.04 * Math.sin(u * 19 + v * 7));
    pos.push(Math.cos(a) * r, v, Math.sin(a) * r); uv.push(u, v);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// woven roots in bark and earth: strands crossing on the diagonal over dark soil, fine rootlets across, the foot
// heaped with earth. The seam light (emissive) is a dim grey in the gaps only, so even a hatch's bright instance glow
// shows as lit cracks, and a growing plot's faint one as a warmth in the weave, never as a lit shell
function paint() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ce = document.createElement('canvas'); ce.width = ce.height = N;
  const g = cv.getContext('2d'), ge = ce.getContext('2d');
  g.fillStyle = '#20170f'; g.fillRect(0, 0, N, N); ge.fillStyle = '#7a7a7a'; ge.fillRect(0, 0, N, N);
  const strand = (ctx, s, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let y = -20; y <= N + 20; y += 8) { const x = (s * 37 + y * 0.6 + Math.sin(y * 0.05 + s) * 10) % (N + 40) - 20; y === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); };
  for (let k = 0; k < 14; k++) {
    g.save(); g.translate(k % 2 ? N : 0, 0); g.scale(k % 2 ? -1 : 1, 1);
    strand(g, k * 1.7, 17, ['#4a3624', '#5a4330', '#3c2b1d', '#4c4630'][k % 4]); strand(g, k * 1.7 + 0.2, 4, 'rgba(150,120,85,0.3)'); g.restore();
    ge.save(); ge.translate(k % 2 ? N : 0, 0); ge.scale(k % 2 ? -1 : 1, 1); strand(ge, k * 1.7, 15, '#000'); ge.restore();
  }
  // rootlets: thin pale-brown threads across
  g.strokeStyle = 'rgba(140,112,80,0.28)'; g.lineWidth = 1.5;
  for (let k = 0; k < 30; k++) { const y = (k * 61) % N; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(N * 0.3, y + 12, N * 0.6, y - 10, N, y + 4); g.stroke(); }
  // the foot heaped with soil (the canvas's bottom is the petal's foot), no light in it
  const gr = g.createLinearGradient(0, N * 0.7, 0, N); gr.addColorStop(0, 'rgba(38,28,18,0)'); gr.addColorStop(0.45, 'rgba(38,28,18,0.9)'); gr.addColorStop(1, '#261c12');
  g.fillStyle = gr; g.fillRect(0, N * 0.7, N, N * 0.3);
  for (let k = 0; k < 160; k++) { const x = (k * 97) % N, y = N * 0.78 + ((k * 53) % 56); g.fillStyle = ['#3a2c1e', '#4a3a28', '#1a130c'][k % 3]; g.beginPath(); g.arc(x, y, 1.5 + (k % 4), 0, TAU); g.fill(); }
  const ee = ge.createLinearGradient(0, N * 0.7, 0, N); ee.addColorStop(0, 'rgba(0,0,0,0)'); ee.addColorStop(0.5, '#000'); ee.addColorStop(1, '#000');
  ge.fillStyle = ee; ge.fillRect(0, N * 0.7, N, N * 0.3);
  const t = new THREE.CanvasTexture(cv), te = new THREE.CanvasTexture(ce);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = te.wrapS = te.wrapT = THREE.RepeatWrapping;
  return { t, te };
}

export function makeCocoons(cap = 24) {
  const { t, te } = paint();
  const mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: 0xffffff, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  // the seam light per instance (aGlow, an instanced attribute of its own: a patch keyed on three's instance colour
  // went unapplied in the game, which lit every seam full white); the bark keeps its own colour
  const geo = petalGeometry(), glowA = new THREE.InstancedBufferAttribute(new Float32Array(cap * NP * 3), 3);
  geo.setAttribute('aGlow', glowA);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 aGlow;\nvarying vec3 vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow;');
    sh.fragmentShader = 'varying vec3 vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vGlow;');
  };
  mat.customProgramCacheKey = () => 'fx-cocoon-glow';
  const mesh = new THREE.InstancedMesh(geo, mat, cap * NP);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'fx-cocoons';
  mesh.userData.noAO = true;
  const list = [];          // { x, y, z, r, h, open, sink, swell, glow, col, spin }
  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), ga = glowA.array;
  return {
    mesh,
    // draw these cocoons this frame (begin, put, end)
    begin() { list.length = 0; },
    // swell 0..1 (grown out of the ground), open 0..1 (split and turned out), sink 0..1 (lowered into the earth)
    put(o) { if (list.length < cap) list.push(o); },
    end() {
      let n = 0;
      for (const c of list) {
        const sw = smooth(c.swell), H = c.h * Math.max(0.05, sw) * (1 - 0.3 * c.open), R = c.r * (0.55 + 0.45 * sw), y = c.y - c.sink * H * 1.05;
        for (let p = 0; p < NP; p++) {
          const a = c.spin + p * TAU / NP + (p % 2 ? 0.05 : -0.04) * c.open, ang = c.open * (2.0 + 0.3 * Math.sin(p * 2.3 + c.spin * 5));
          // T(pos) RY(a) T(hinge) RZ(-open) T(-hinge) S(R, H, R)
          M.makeTranslation(c.x, y, c.z).multiply(A.makeRotationY(-a));
          M.multiply(A.makeTranslation(R * R0, 0, 0)).multiply(B.makeRotationZ(-ang)).multiply(A.makeTranslation(-R * R0, 0, 0));
          M.multiply(A.makeScale(R, H, R));
          mesh.setMatrixAt(n, M);
          ga[n * 3] = c.col[0] * c.glow; ga[n * 3 + 1] = c.col[1] * c.glow; ga[n * 3 + 2] = c.col[2] * c.glow;
          n++;
        }
      }
      mesh.count = n; mesh.visible = n > 0;
      if (n) { mesh.instanceMatrix.needsUpdate = true; glowA.needsUpdate = true; }
      return n;
    },
    dispose() { geo.dispose(); mat.dispose(); t.dispose(); te.dispose(); },
  };
}
