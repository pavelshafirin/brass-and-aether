// Procedural tiling textures painted on the GPU: a fragment shader per texture, rendered once into a render target with
// mipmaps. Painting them pixel by pixel in JavaScript took seconds; this takes milliseconds. The noise is periodic
// (its lattice wraps at the texture's edge), so every texture tiles without a seam.
import * as THREE from 'three';
const LIB = `
float hp(vec2 p, float per){ p = mod(p, per); p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// periodic value noise: per lattice cells across the texture
float pn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hp(i, per), hp(i + vec2(1, 0), per), f.x), mix(hp(i + vec2(0, 1), per), hp(i + vec2(1, 1), per), f.x), f.y); }
float pf(vec2 uv, float per, int oct){ float v = 0.0, a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { if (i >= oct) break; v += a * pn(uv * per, per); s += a; per *= 2.0; a *= 0.5; } return v / s; }
float sm(float a, float b, float x){ return smoothstep(a, b, x); }
`;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
let quad = null, cam = null;
// Painting can wait (deferBakes): the target is made at once and handed back, and the painting is kept for runBakes.
// The scene is built while a worker compiles the kit's big programs (boot.js warm), and Firefox links every context's
// programs one after another: a painting asked for meanwhile, its own small program compiled and drawn, waited for the
// worker's link in hand, up to several seconds with the page frozen. Nothing reads these textures before the first draw.
let later = null;
export function deferBakes() { if (!later) later = []; }
// the kept paintings, a few at a time (resolves when all are done): call once nothing else is linking
export async function runBakes(slice = 30) {
  const jobs = later || []; later = null;
  let t = performance.now();
  for (const j of jobs) { j(); if (performance.now() - t > slice) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); t = performance.now(); } }
  return jobs.length;
}
// body: GLSL that sets `vec4 c` from `vec2 uv` (0..1). srgb: the result is a colour (true) or data (false).
export function bakeTex(renderer, size, body, srgb = true) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
  rt.texture.anisotropy = 8;
  if (later) { later.push(() => paint(renderer, rt, body, srgb)); return rt.texture; }
  paint(renderer, rt, body, srgb);
  return rt.texture;
}
function paint(renderer, rt, body, srgb) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${LIB}\nvoid main(){ vec2 uv = vUv; vec4 c = vec4(0, 0, 0, 1);\n${body}\n gl_FragColor = c; }`, depthTest: false, depthWrite: false });
  // (written into an sRGB target, the shader's output is taken as linear and encoded: so colours are given in sRGB
  // terms here and decoded back first)
  if (srgb) quad.material.fragmentShader = quad.material.fragmentShader.replace('gl_FragColor = c;', 'gl_FragColor = vec4(pow(c.rgb, vec3(2.2)), c.a);');
  const prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.render(quad, cam); renderer.setRenderTarget(prev);
  renderer.toneMapping = tm;
  quad.material.dispose();
}

// Several textures of one size in the layers of one array texture, so a material that blends many of them needs a single
// sampler for them all: WebGL2 promises only 16 texture units to a fragment shader, and the ground's blend of a dozen
// surfaces on top of three's own maps went past that. bodies: GLSL as for bakeTex, one per layer, all colours (sRGB).
export function bakeArray(renderer, size, bodies) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  const rt = new THREE.WebGLArrayRenderTarget(size, size, bodies.length, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const tx = rt.texture; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  if (later) { later.push(() => paintArray(renderer, rt, bodies)); return tx; }
  paintArray(renderer, rt, bodies);
  return tx;
}
function paintArray(renderer, rt, bodies) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  const prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  bodies.forEach((body, i) => {
    quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${LIB}\nvoid main(){ vec2 uv = vUv; vec4 c = vec4(0, 0, 0, 1);\n${body}\n gl_FragColor = vec4(pow(c.rgb, vec3(2.2)), c.a); }`, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(rt, i); renderer.render(quad, cam); quad.material.dispose(); });
  renderer.setRenderTarget(prev); renderer.toneMapping = tm;
}
