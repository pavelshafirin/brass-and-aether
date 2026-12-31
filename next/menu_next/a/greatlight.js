// The Court's great landmarks after dark: the Heart Grove at three times its game size, the Skyroot Eyrie and the
// Quillspires (life.js, plan.js COURT_LANDMARKS). They are the game's own models, whose night is made for a small
// building seen from the game camera: the owner's colour gives back a little light of its own after dark (rig.js, so a
// unit or a building never sinks into dark ground), the crown's leaves are a light, clean green and the blossom and the
// banners nearly white. Three times larger and seen across the wood from the menu's home view, under the night's
// exposure, that read as a floodlit pale mass pasted on a dark blue-green wood, with the trunk a dark cut-out under it.
// This dresses those kinds (their own copies: the Codex shows the game's size, which keeps the game's look) for the
// menu's night only, in their materials:
//  * the crown's leaves and blossom sink toward a deep rose-grey as the light goes (the wood's own crowns are darker
//    than the model's), the owner's colour no longer glows, and the moon's rim (rig.js) is what outlines them;
//  * a living glow instead: blossoms faintly luminous in clusters, most low in the crown and near the trunk, each
//    cluster breathing slowly at its own pace;
//  * banners and awnings are dimmed to cloth;
//  * the model's own lamps (its lanterns, lit windows, the door and the heart-light: the light data of the kind) light
//    what is near them, as small point lights do: pools on the galleries and the platforms, the banners catching them,
//    a warm glow up into the under-side of the crown. The page adds their halos, and a pool on the glade's ground and a
//    haze in the mist at the foot (main.js, greatGlows).
// By day all of it is off (it follows the menu's night, stage.js looks: 0.1 by day, 0.6 to 0.75 at dusk, 1 at night).
import * as THREE from 'three';
import * as RIG from '../../view3d/rig.js';
import * as KIT from '../../view3d/kit.js';

const MAXL = 16;
// where the moon (the light that casts shadows) is, in the world: one uniform for every dressed kind, set each frame
const MOON_DIR = { value: new THREE.Vector3(0.78, 0.36, -0.52).normalize() };
// The Codex shows the Heart Grove as it stands in the world (muster.js live), presented by its own lights: there it is
// the game's model as the game draws it, so its dressing fades out while the Codex shows it (greatSolo(id)) and back
// when the Codex shows something else.
const DRESSED = [];
let solo = null;
export function greatSolo(id) { solo = id && id.startsWith('b:') ? id.slice(2) : id; }
export function greatUpdate(L) {
  if (L && L.sunDir) MOON_DIR.value.set(...L.sunDir).normalize();
  for (const d of DRESSED) { const on = d.U.uGOn; on.value += ((d.id === solo ? 0 : 1) - on.value) * 0.08; if (Math.abs(on.value - Math.round(on.value)) < 0.002) on.value = Math.round(on.value); }
}
// the kit's glow of the owner's colour, the line patched (rig.js, emissive)
const TEAM_GLOW = 'totalEmissiveRadiance += rigTp * rigTm * (0.06 + 0.1 * uNight)';
const BASE = 'diffuseColor.rgb = rigBase;';
const MOON = 'float rigMoon = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0) * uNight;';

// at: where the instance stands ({ x, y, z, yaw }: its lamps are put in the world from it)
// o: { crown: [x, y, z, r] in model space (the crown's mass), bloom: the blossom's glow (0: none), cloth: [the layer
//      names of its cloth], lamp: the lamps' strength, lamps: false for none, minNight: the least night strength of a
//      light taken as a lamp, dark: how far the crown darkens, rim, rimWall, fill: see uGK2 }
export function dressGreat(rigs, key, at, o = {}) {
  return rigs.load(key).then((K) => {
    if (!K || K.great) return K;
    const kd = K.kind, ds = kd.drawScale || 1;
    // the lamps: the kind's lights that burn at night (not the ones in the owner's colour or tied to work in hand, as
    // the bud's), in the world, the nearest-together merged until there are no more than MAXL
    // (o.team: the lights in the owner's colour taken too, in that colour instead: the Quillspire's cocked quills, which
    // the game lights in the seat's colour, glow pale here, the Court's own light rather than a team marker)
    let L = (o.lamps === false ? [] : kd.lights || []).filter((l) => (!l.team || o.team) && !l.channel && (l.night || 0) >= (o.minNight ?? 0.4)).map((l) => {
      const w = rigs.worldOf(K, at, l); const c = new THREE.Color(l.team ? o.team : l.color || 0xffc070); return { x: w.x, y: w.y, z: w.z, s: (l.night || 0.6) * Math.min(1.5, l.size || 0.5), n: 1, c, fey: !!l.team, halo: l.team ? 1.4 : 0 };
    });
    // (o.extra: lanterns the menu hangs on it, in the world: [x, y, z, strength, colour, fey, the halo's size])
    for (const e of o.extra || []) L.push({ x: e[0], y: e[1], z: e[2], s: e[3], n: 1, c: new THREE.Color(e[4]), fey: !!e[5], halo: e[6] });
    while (L.length > MAXL) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = (L[i].x - L[j].x) ** 2 + (L[i].y - L[j].y) ** 2 + (L[i].z - L[j].z) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }
      const a = L[bi], b = L[bj], n = a.n + b.n;
      L[bi] = { x: (a.x * a.n + b.x * b.n) / n, y: (a.y * a.n + b.y * b.n) / n, z: (a.z * a.n + b.z * b.n) / n, s: a.s + b.s, n, c: a.c.clone().lerp(b.c, b.n / n), fey: a.fey && b.fey }; L.splice(bj, 1);
    }
    const lamps = [...Array(MAXL)].map((_, i) => L[i] ? new THREE.Vector4(L[i].x, L[i].y, L[i].z, L[i].s) : new THREE.Vector4(0, -1e4, 0, 0));
    // (a lamp's light a little warmer than its flame's colour: it is what it lights that shows, not the flame)
    const cols = [...Array(MAXL)].map((_, i) => L[i] ? new THREE.Vector3(L[i].c.r, L[i].c.g * 0.92, L[i].c.b * 0.8) : new THREE.Vector3());
    const cloth = (o.cloth || []).map((n) => KIT.layerIndex(n)).filter((i) => i >= 0);
    const cr = o.crown || [0, 0, 0, 0];
    // (the lamps' reach: about two of the game's tiles at the kind's size; tuning knobs in uGK, see below)
    const reach = 1.6 * ds;
    const U = {
      uGL: { value: lamps }, uGLc: { value: cols }, uGLn: { value: L.length }, uGReach: { value: 1 / (reach * reach) }, uGNear: { value: (0.25 * ds) ** 2 },
      // (uGNear: a lamp lights nothing as if nearer than a quarter tile: a card by a lantern flared white)
      uGCloth: { value: new THREE.Vector4(cloth[0] ?? -9, cloth[1] ?? -9, cloth[2] ?? -9, cloth[3] ?? -9) },
      uGCrown: { value: new THREE.Vector4(...cr) },
      // x: the moon's rim on the cut-outs (crown, cloth), y: specular taken out at night (a knob, 0), z: the sky's fill
      // raised at night (a tall thing standing out of the wood's mist into the clear air above it), w: the moon's rim on
      // the walls and bark, as many times the kit's (a fifth of a unit's there)
      uGK2: { value: new THREE.Vector4(o.rim ?? 0.3, 0, o.fill ?? 0, o.rimWall ?? 1) }, uGMoon: MOON_DIR,
      // x: how far the crown darkens at night, y: the cloth's, z: the blossom's glow, w: the lamps' light
      // (1: dressed; 0: as the game draws it, while the Codex shows it)
      uGOn: { value: 1 },
      // the parts in the owner's colour faintly luminous at night (o.vane: how much; the Quillspire's quill vanes and its
      // painted bands, a fey ward-paint, so the watch tree is marked across the wood after dark as the game marks it with
      // its lamp in the owner's colour), toward a pale gold so it is the Court's light and not a team marker
      uGVane: { value: o.vane || 0 },
      uGK: { value: new THREE.Vector4(o.dark ?? 0.72, 0.8, o.bloom ?? 0, o.lamp ?? 0.7) },
    };
    for (const m of Object.values(RIG.kindMaterials(kd))) {
      if (!m.isMeshStandardMaterial) continue;
      const prev = m.onBeforeCompile, ck = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) {
        prev.call(this, sh, r); Object.assign(sh.uniforms, U);
        let f = sh.fragmentShader;
        if (!f.includes(TEAM_GLOW) || !f.includes(BASE) || !f.includes(MOON)) { console.warn('menu: the kit\'s rig shader has changed; the great landmarks keep the game\'s night'); return; }
        f = f.replace('uniform float uTime, uNight, uDebug, uLeafy, uUnit;', 'uniform float uTime, uNight, uDebug, uLeafy, uUnit;\nuniform vec4 uGL[' + MAXL + ']; uniform vec3 uGLc[' + MAXL + ']; uniform int uGLn; uniform float uGReach; uniform vec4 uGCloth, uGCrown, uGK, uGK2; uniform vec3 uGMoon; uniform float uGNear, uGOn, uGVane;');
        f = f.replace(BASE, BASE + /* glsl */`
        // [menu] the great landmarks at night (greatlight.js): the crown sinks to a deep rose-grey, cloth to dim cloth
        float gN = smoothstep(0.3, 1.0, uNight) * uGOn;
        float gCloth = float(abs(vRigLayer - uGCloth.x) < 0.5 || abs(vRigLayer - uGCloth.y) < 0.5 || abs(vRigLayer - uGCloth.z) < 0.5 || abs(vRigLayer - uGCloth.w) < 0.5);
        #ifdef RIG_CUTOUT
        { float gl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          vec3 gRose = mix(vec3(gl), diffuseColor.rgb, 0.3) * vec3(1.0, 0.8, 0.86);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, gRose, gN) * (1.0 - uGK.x * gN), 1.0 - gCloth); }
        #endif
        diffuseColor.rgb *= 1.0 - uGK.y * gN * gCloth;`);
        // (the kit's moonlight round every outline, made for units on the snow, outlined each of the crown's masses
        // (their cards' normals fan out from each mass's heart) and the banners' edges all round in pale blue-white: here
        // only on the moon's side, a cool rim, and fainter)
        f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 1.0 - uGK2.y * gN; reflectedLight.indirectSpecular *= 1.0 - uGK2.y * gN; reflectedLight.indirectDiffuse *= 1.0 + uGK2.z * gN;');
        f = f.replace(MOON, MOON + '\n rigMoon *= mix(1.0, smoothstep(-0.15, 0.55, dot(normal, normalize((viewMatrix * vec4(uGMoon, 0.0)).xyz)))\n#ifdef RIG_CUTOUT\n * uGK2.x\n#endif\n#ifdef RIG_INSIDE\n * uGK2.w\n#endif\n , uGOn);\n');
        f = f.replace(TEAM_GLOW, TEAM_GLOW + ' * (1.0 - smoothstep(0.3, 0.9, uNight) * uGOn)');
        f = f.replace(/(totalEmissiveRadiance \+= rigTp \* rigTm[^\n]*\n)/, '$1' + /* glsl */`
        // (the cloth's night glow in the owner's colour out too: it read as lit from inside)
        totalEmissiveRadiance *= 1.0 - 0.9 * gCloth * gN;
        {
          float gLit = smoothstep(0.25, 0.8, uNight) * uGOn;
          // the lamps: each a small point light (no shadow), on cards from both sides
          vec3 gW = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, gNw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 gA = vec3(0.0);
          for (int i = 0; i < ${MAXL}; i++) { if (i >= uGLn) break;
            vec3 d = uGL[i].xyz - gW; float r2 = max(dot(d, d), uGNear), nl = dot(gNw, d) * inversesqrt(r2);
            #ifdef RIG_CUTOUT
            nl = 0.2 + 0.4 * abs(nl);   // (a card lit from either side, and less: the crown's cards are many and thin)
            #else
            nl = max(nl, 0.0);
            #endif
            gA += uGLc[i] * (uGL[i].w * nl / (1.0 + r2 * uGReach)); }
          totalEmissiveRadiance += diffuseColor.rgb * gA * gLit * uGK.w;
          totalEmissiveRadiance += mix(rigTp, vec3(1.0, 0.86, 0.7), 0.45) * rigTm * uGVane * gLit * (0.8 + 0.2 * sin(uTime * 0.6 + vRigPos.y * 3.0));
          #ifdef RIG_CUTOUT
          // the living glow: blossom in clusters, most low in the crown and near the trunk, each breathing at its own pace
          if (uGK.z > 0.0 && gCloth < 0.5) {
            vec3 gq = vRigPos * 2.2;
            float gC = smoothstep(0.52, 0.74, rigNoise(gq + 3.7)), gPh = rigNoise(floor(vRigPos * 1.4) + 11.0) * 6.283;
            float gLow = 1.0 - smoothstep(uGCrown.y - uGCrown.w * 0.7, uGCrown.y + uGCrown.w * 0.6, vRigPos.y);
            float gIn = 1.0 - smoothstep(uGCrown.w * 0.25, uGCrown.w * 1.2, length(vRigPos.xz - uGCrown.xz));
            // (the blossom is the part in the owner's colour, its petals the light parts of its painting; leaves glow a
            // tenth as much)
            float gB = rigTm * smoothstep(0.35, 0.8, dot(rigA.rgb, vec3(0.333)));
            float gP = 0.55 + 0.45 * sin(uTime * 0.5 + gPh);
            totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.8), rigTp / max(max(rigTp.r, max(rigTp.g, rigTp.b)), 1e-3), 0.25) * 0.1 * gC * (0.15 + 0.85 * max(gLow, gIn) * gLow) * (0.1 + 0.9 * gB) * gP * gN * uGK.z;
          }
          #endif
        }
`);
        sh.fragmentShader = f;
      };
      // (and the menu's own moon rim (stage.js) not on its cut-outs: see there)
      if (m.defines && 'RIG_CUTOUT' in m.defines) m.defines.MENU_RIM_K = '(1.0 - uGOn)';
      m.customProgramCacheKey = () => ck + '|great';
      m.needsUpdate = true;
    }
    K.great = { U, lamps: L }; DRESSED.push({ id: o.id || key.replace(/^m:|_great$/g, ''), U });
    return K;
  });
}
