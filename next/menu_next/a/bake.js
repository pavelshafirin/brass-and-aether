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
// body: GLSL that sets `vec4 c` from `vec2 uv` (0..1). srgb: the result is a colour (true) or data (false).
export function bakeTex(renderer, size, body, srgb = true) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
  rt.texture.anisotropy = 8;
  quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${LIB}\nvoid main(){ vec2 uv = vUv; vec4 c = vec4(0, 0, 0, 1);\n${body}\n gl_FragColor = c; }`, depthTest: false, depthWrite: false });
  // (written into an sRGB target, the shader's output is taken as linear and encoded: so colours are given in sRGB
  // terms here and decoded back first)
  if (srgb) quad.material.fragmentShader = quad.material.fragmentShader.replace('gl_FragColor = c;', 'gl_FragColor = vec4(pow(c.rgb, vec3(2.2)), c.a);');
  const prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.render(quad, cam); renderer.setRenderTarget(prev);
  renderer.toneMapping = tm;
  quad.material.dispose();
  return rt.texture;
}

// Several textures of one size in the layers of one array texture, so a material that blends many of them needs a single
// sampler for them all: WebGL2 promises only 16 texture units to a fragment shader, and the ground's blend of a dozen
// surfaces on top of three's own maps went past that. bodies: GLSL as for bakeTex, one per layer, all colours (sRGB).
export function bakeArray(renderer, size, bodies) {
  if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); cam = new THREE.Camera(); quad.frustumCulled = false; }
  const rt = new THREE.WebGLArrayRenderTarget(size, size, bodies.length, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const tx = rt.texture; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  bodies.forEach((body, i) => {
    quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${LIB}\nvoid main(){ vec2 uv = vUv; vec4 c = vec4(0, 0, 0, 1);\n${body}\n gl_FragColor = vec4(pow(c.rgb, vec3(2.2)), c.a); }`, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(rt, i); renderer.render(quad, cam); quad.material.dispose(); });
  renderer.setRenderTarget(prev); renderer.toneMapping = tm;
  return tx;
}
