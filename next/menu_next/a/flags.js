// Flags: cloth that waves in the same wind as the trees, painted with the faction's crest (logos.js, the game's own
// crests). A flag of kind 'side' flies the allegiance the player has chosen and changes with it.
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE;
const FIELD = { concord: ['#7a1f1a', '#5a1512', '#c9a24a'], court: ['#1d3a2c', '#132a20', '#9fd8a8'] };
function flagTex(f) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'), [a, b, edge] = FIELD[f];
  const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 256, 160);
  g.fillStyle = edge; g.fillRect(0, 0, 256, 6); g.fillRect(0, 154, 256, 6);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  if (typeof LOGO === 'function') { const img = new Image(); img.onload = () => { g.drawImage(img, 128 - 62, 80 - 62, 124, 124); tex.needsUpdate = true; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOGO(f, 124).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); }
  return tex;
}
export function makeFlags(ctx, list) {
  const group = new THREE.Group(), tex = { concord: flagTex('concord'), court: flagTex('court') }, items = [];
  const uT = { value: 0 };
  for (const f of list) {
    const geo = new THREE.PlaneGeometry(f.w, f.h, 14, 6); geo.translate(f.w / 2, -f.h / 2, 0);
    const mat = new THREE.MeshStandardMaterial({ map: tex[f.kind === 'side' ? 'concord' : f.kind], side: THREE.DoubleSide, roughness: 0.9 });
    // the cloth ripples more the further it is from the staff, its waves running away from it
    mat.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.uniforms.uW = { value: f.w };
      s.vertexShader = 'uniform float uT, uW;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; float k = position.x / uW;
        transformed.z += k * (sin(position.x * 5.0 - uT * 6.0) * 0.12 + sin(position.x * 9.0 + position.y * 3.0 - uT * 9.0) * 0.04);
        transformed.y -= k * k * 0.12;`)
        .replace('#include <beginnormal_vertex>', `float kk = position.x / uW; vec3 objectNormal = normalize(vec3(-kk * cos(position.x * 5.0 - uT * 6.0) * 0.6, 0.0, 1.0));`); };
    mat.customProgramCacheKey = () => 'flag';
    const m = new THREE.Mesh(geo, mat); m.position.set(f.x, f.y, f.z); m.castShadow = true; group.add(m); items.push({ f, m, mat });
  }
  ctx.patch(group);
  return { group, update(t, side) { uT.value = t; for (const it of items) { it.m.rotation.y = -0.35 + Math.sin(t * 0.05) * 0.25; if (it.f.kind === 'side') { const tx = tex[side === 'court' ? 'court' : 'concord']; if (it.mat.map !== tx) { it.mat.map = tx; } } } } };
}
