// A stand-in ground for the gallery and the forest test, painted in each theme's lowland colours as the 2D terrain
// painter has them (render.js THEMES biome[0]: base, alt and alt2 patches, bare earth), so props are judged on the
// ground they will stand on. WORLD's terrain replaces it in the game.
import { K, THREE } from './common.js';
const BIOME = {
  temperate: { base: [64, 100, 56], alt: [50, 86, 52], alt2: [90, 116, 62], dirt: [94, 84, 54] },
  autumn: { base: [100, 98, 54], alt: [84, 90, 52], alt2: [126, 108, 56], dirt: [98, 76, 50] },
  snow: { base: [206, 216, 227], alt: [224, 231, 239], alt2: [188, 202, 219], dirt: [176, 182, 190] },
  desert: { base: [200, 166, 114], alt: [214, 182, 128], alt2: [184, 148, 102], dirt: [166, 126, 90] },
  volcanic: { base: [68, 60, 56], alt: [54, 48, 48], alt2: [84, 73, 65], dirt: [98, 60, 46] },
};
const cache = {};
function tex(th) {
  if (cache[th]) return cache[th];
  const B = BIOME[th] || BIOME.temperate, S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data, n1 = K.noise2(41, 8), n2 = K.noise2(42, 32), n3 = K.noise2(43, 128);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, a = K.fbm(n1, u * 8, v * 8, 4), b = K.fbm(n2, u * 32, v * 32, 3), f = n3(u * 128, v * 128);
    let c0 = B.base.slice();
    const ka = K.smooth((a - 0.55) * 6), kb = K.smooth((0.45 - a) * 6), kd = K.smooth((b - 0.66) * 7) * 0.7;
    for (let k = 0; k < 3; k++) c0[k] = (c0[k] * (1 - ka) + B.alt[k] * ka) * (1 - kb) + B.alt2[k] * kb;
    for (let k = 0; k < 3; k++) c0[k] = c0[k] * (1 - kd) + B.dirt[k] * kd;
    const g = 0.9 + (f - 0.5) * 0.22, q = (j * S + i) * 4;
    d[q] = c0[0] * g; d[q + 1] = c0[1] * g; d[q + 2] = c0[2] * g; d[q + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (cache[th] = t);
}
export function themeGround(th, size = 160) {
  const t = tex(th).clone(); t.repeat.set(size / 12, size / 12); t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.userData.noAO = false;
  return m;
}
