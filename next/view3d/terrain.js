// The map as a mesh: heights from the map's levels with real cliffs and smooth ramps, the ground painted per theme
// by a splat shader, water (or lava, or ice) with depth, moving normals and the sky in it, bridges as structures,
// and heightAt(x, z), the height of the walkable surface (a bridge's deck over its river) that everything standing
// on the map uses. Trees, rocks, grass and resources are in scenery.js.
//
// The map (from the server's start message, as the client keeps it in G): w x h tiles, terrain codes per tile
// (0 ground, 1 rock, 2 water, 3 cliff, 4 ramp, 5 forest, 6 bridge) and levels 0..2. A cliff tile is a higher tile
// touching a lower one (8-way): the cliff face lies inside the cliff tiles, which nobody walks on, so the rim is the
// edge of the walkable high ground and the foot the edge of the low ground. A ramp tile is a cliff tile made
// walkable; it has the lower level. Heights are worked out on a grid of Q nodes per tile:
// * per level step k (1, 2), each node is high (it touches walkable ground of level >= k), low (it touches ground
//   below k) or in between (on cliff and ramp tiles of the step, and near a ramp also on the walkable ground round
//   it, so a ramp runs out gently onto the ground at its foot and its top);
// * in between, s = (distance to low) / (distance to low + distance to high) goes 0 at the foot to 1 at the rim,
//   and the step's height is LH x a profile of s: a rock face with a ledge (cliffs) or an even slope (ramps), blended
//   by how near the ramp the node is;
// * rock outcrops rise as mounds, water and bridges are carved down to a bed below the water's surface, and open
//   ground has a faint swell so it is not a table top. The water's shore is a smoothed, noise-wandered signed
//   distance to the water tiles' edge (within about a third of a tile of it), with a shallow shelf whose bed shows
//   through the water before it deepens; the water's own colour and cover come from its depth (WATER_FS_MAP).
// Rendering: per height node, the painted colour (the 2D views' palette, worked out the same way: tone drift,
// patches, scree by cliffs, banks by water, the woods' floor), the weights of four ground layers (textures.js: the
// theme's ground, worn ground, rock on steep faces mapped from three sides, and scree), the normal and the occlusion,
// all in map-sized textures the ground shader reads per pixel. So the mesh needs only the nodes its shape needs: a
// right-triangulated irregular network (simplify() below) keeps every node whose dropping would move the surface by
// more than GROUND_ERR, and cliffs, ramps and banks keep their full grid, while open ground is a few large
// triangles. Meshes of 64 x 64 nodes (frustum-culled by three.js).
import { makeBloom, bloomUniforms, BLOOM_FS_PARS, BLOOM_FS, BLOOM_FS_NORMAL, BLOOM_FS_EMIT } from './bloom.js';
import * as THREE from 'three';
import { groundLayers, macroTex, waterNormals, TILE_SPAN } from './textures.js';
import { buildBridge, dress } from './props.js';
import { BRIDGE, CH, CLIFF, FOREST, GROUND, GROUND_NAME, LH, P, Q, RAMP, ROCK, WATER, WATER_DROP, blur, buildField, clamp, deckY, bridgeHump, edt, fbm, findBridges, hash2, paintGround, sstep, themeOf, vnoise } from './terrain_field.js';
export { BRIDGE, CH, CLIFF, FOREST, GROUND, LH, Q, RAMP, ROCK, WATER, WATER_DROP, buildField, deckY, findBridges, themeOf };

// ---------------------------------------------------------------- materials
// (the painting, the layers' weights, the normal and the occlusion are per height node, in map-sized textures read by the
// node's grid coordinate aG, so the mesh can drop the nodes it does not need for its shape: see the mesh below)
const GROUND_VS_PARS = `
attribute vec2 aG;
uniform vec2 gridSize;
varying vec2 vG; varying vec3 vWP;`;
const GROUND_VS = `
vG = (aG + 0.5) / gridSize; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const GROUND_FS_PARS = `
precision highp sampler2DArray;
uniform sampler2DArray tAlb, tNrm;
uniform sampler2D tMacro, tOver, tBloom, tVein, tWear, tGCol, tGMat, tGNrm, tGCliff, tNight; uniform float uNightGlow;
uniform vec4 overRect;
uniform vec2 mapSize;
uniform float uNight, uTime, uSpan, uDetail, uPatchK, uWearK, uDetBand;   // ([smooth: n-prof] uDetBand)
uniform vec4 uCliff, uRamp; uniform vec3 uLipCol, uLedgeCol;
uniform vec3 uPatchCol, uWearCol;
uniform vec4 uRelic[4]; uniform float uRelicN;
varying vec2 vG; varying vec3 vWP;
vec4 vMat; vec3 vWN; float vAO;
vec3 gNw; float gBloom; float gVein; float gFr = 0.0; float gFlw = 0.0; float gPud = 0.0; float gHeat = 0.0;${BLOOM_FS_PARS}
vec4 layer(vec2 uv0, vec2 uv1, float k, float L) {
  return mix(texture(tAlb, vec3(uv0, L)), texture(tAlb, vec3(uv1, L)), k);
}`;
// albedo: the vertex colour times the layers' detail (each around mid-grey); rock from three sides on steep faces
const GROUND_FS_MAP = `
  { vec4 gc = texture2D(tGCol, vG); diffuseColor.rgb = gc.rgb; vAO = gc.a; vMat = texture2D(tGMat, vG); vec4 gn4 = texture2D(tGNrm, vG); vWN = gn4.xyz * 2.0 - 1.0; gHeat = gn4.a; }
  // (beside lava the ground is scorched dark: tGNrm's alpha is how near the melt it lies)
  diffuseColor.rgb *= 1.0 - 0.3 * gHeat;
  vec4 mac = texture2D(tMacro, vWP.xz / 61.0);
  vec2 uv0 = vWP.xz / uSpan;
  vec2 uv1 = mat2(0.8, -0.6, 0.6, 0.8) * (vWP.xz / (uSpan * 2.37)) + vec2(0.31, 0.17);
  float km = 0.25 + 0.5 * smoothstep(0.3, 0.7, mac.g);
  vec4 wt = vMat / max(1e-3, dot(vMat, vec4(1.0)));
  vec3 Nw = normalize(vWN);
  // the cliffs (tGCliff: r the profile, foot 0 to rim 1; g how near the face): at the rim the ground's own cover runs
  // to the lip and breaks off over a band of bare soil (snow: a cornice; sand and ash: a crust), the face below is
  // bedded rock, and at its foot lies a talus of fallen stone. (The rim was a row of loose boulders, like a field wall.)
  vec4 gcl4 = texture2D(tGCliff, vG); vec2 gcl = gcl4.rg;
  float cz = gcl.g, cn = (texture2D(tMacro, vWP.xz / 3.1 + 0.53).g - 0.5) * 0.22 + (texture2D(tMacro, vWP.xz * 0.9).r - 0.5) * 0.08;
  float cs = gcl.r + cn;
  float lipK = cz * smoothstep(0.84, 0.95, cs), soilK = cz * smoothstep(0.66, 0.8, cs) * (1.0 - lipK);
  float footK = cz * (1.0 - smoothstep(0.06, 0.22, cs));
  // (no scree above the face: the 2D painter's scree round cliff tiles lay on the plateau's edge as well, which on
  // snow drew the ice's cracked plates in a band along every rim)
  // a ramp is a road cut into the slope (uRamp: where its wheel ruts run across it, their width, its kind, how much of
  // the ground's cover keeps the crown between the ruts): trodden or paved over its width, the verges ragged, ruts
  // worn in (dirt, snow, setts) or flags laid across it (desert); tRampX is across it, -1 to 1 the road
  float rX = gcl4.b * 2.0 + (texture2D(tMacro, vWP.xz / 1.7).g - 0.5) * 0.06;
  float road = smoothstep(0.3, 0.7, gcl4.a + (texture2D(tMacro, vWP.xz / 1.3).r - 0.5) * 0.35);
  // (the ruts wander a little in their spacing and come and go in depth along the track: straight and even they read
  // as plough furrows)
  float rutW = (texture2D(tMacro, vWP.xz / 3.3 + 0.41).g - 0.5) * 0.09;
  float rut = road * exp(-pow((rX - uRamp.x - rutW) / (uRamp.y * (0.8 + 0.6 * texture2D(tMacro, vWP.xz / 1.9).b)), 2.0)) * smoothstep(0.25, 0.65, texture2D(tMacro, vWP.xz / 2.6 + 0.13).r + 0.25);
  float crown = road * uRamp.w * (1.0 - smoothstep(uRamp.x - uRamp.y * 1.8, uRamp.x - uRamp.y * 0.8, rX));
  // (the track itself, a cart's width round its middle, is trodden bare; beside it on a wide ramp the ground keeps
  // some of its cover, as beside any road)
  float track = road * (1.0 - smoothstep(uRamp.x + uRamp.y * 1.5, uRamp.x + uRamp.y * 4.0, rX + (texture2D(tMacro, vWP.xz / 0.7).g - 0.5) * 0.12));
  { float m = road * (1.0 - crown) * mix(0.35, 1.0, track), tk = wt.x + wt.z + wt.w;
    // (paved kinds take the rock for their flags and setts, the others the worn ground)
    wt.x *= 1.0 - m; wt.z *= 1.0 - m; wt.w *= 1.0 - m;
    // (snow: the road is the snow itself, packed and greyed by the traffic, its frozen earth showing only in the ruts)
    // (packed sand, kind 4, as snow: the road is the ground itself, packed; on the hard-pan its cracks crossed the
    // ruts in a ladder)
    if (uRamp.z > 1.5 && uRamp.z < 3.5) { wt.z += tk * m * 0.8; wt.y += tk * m * 0.2; } else if (uRamp.z > 0.5) { float e = wt.y * m; wt.y -= e; wt.x += tk * m + e; } else wt.y += tk * m;
    if (uRamp.z < 0.5) { float e = wt.y * road * (1.0 - track) * 0.55; wt.y -= e; wt.x += e; } }
  { float m = wt.z * lipK; wt.z -= m; wt.x += m; m = wt.w * cz * smoothstep(0.4, 0.6, cs); wt.w -= m; wt.x += m; float f = (wt.x + wt.y) * footK * 0.5; wt.x -= f * wt.x / max(1e-3, wt.x + wt.y); wt.y -= f * wt.y / max(1e-3, wt.x + wt.y); wt.w += f; }
  vec3 alb = vec3(0.0); vec3 nT = vec3(0.0);
  // patches of the worn layer in the theme's ground (bare earth in a meadow, rock through the snow, hard-pan in the
  // sand) at two scales (drifts some tiles across, and their ragged edges), their edge set by the two layers'
  // heights so the grass grows over the earth's hollows rather than meeting it in a smooth blend
  vec4 g0 = layer(uv0, uv1, km, 0.0), g1 = layer(uv0, uv1, km, 1.0);
  float pn = mac.g * 0.65 + texture2D(tMacro, vWP.xz / 11.0 + 0.37).r * 0.35;
  float gPatch = smoothstep(-0.05, 0.05, pn - (1.0 - uPatchK) + (g1.a - g0.a) * 0.18) * wt.x;
  wt.y += gPatch; wt.x -= gPatch;
  // round buildings the ground is trodden to earth and gravel (tWear: per tile, from the buildings standing there)
  float wr = texture2D(tWear, vWP.xz / mapSize).r;
  float gWear = smoothstep(0.3, 0.7, wr + (mac.g - 0.5) * 0.45 + (texture2D(tMacro, vWP.xz / 5.0).b - 0.5) * 0.35 + (g1.a - g0.a) * 0.2) * (1.0 - wt.z);
  { float m = wt.x * gWear * uWearK; wt.x -= m; wt.y += m * 0.7; wt.w += m * 0.3; }
  if (wt.x > 0.004) { alb += g0.rgb * wt.x; nT += (texture(tNrm, vec3(uv0, 0.0)).xyz * 2.0 - 1.0) * wt.x; }
  if (wt.y > 0.004) { alb += g1.rgb * wt.y; nT += (texture(tNrm, vec3(uv0, 1.0)).xyz * 2.0 - 1.0) * wt.y; }
  if (wt.w > 0.004) { alb += layer(uv0 * 1.3, uv1 * 1.3, km, 3.0).rgb * wt.w; nT += (texture(tNrm, vec3(uv0 * 1.3, 3.0)).xyz * 2.0 - 1.0) * wt.w; }
  vec3 Tw = normalize(vec3(1.0, 0.0, 0.0) - Nw * Nw.x), Bw = normalize(vec3(0.0, 0.0, 1.0) - Nw * Nw.z);
  // [smooth: n-prof] the painted detail's bumps fade once a pixel covers more than about a texel of it (band-limited by
  // distance and slant): finer than a pixel they only sparkle and crawl (view3d/SMOOTH.md, cause 3)
  float dFp = max(length(dFdx(uv0)), length(dFdy(uv0))) * float(textureSize(tNrm, 0).x);
  vec3 nW = Nw * max(0.0, 1.0 - wt.z) + (Tw * nT.x + Bw * nT.y) * uDetail * (1.0 - uDetBand * smoothstep(0.6, 2.0, dFp));
  if (wt.z > 0.004) {
    vec3 bw = pow(abs(Nw), vec3(4.0)); bw /= dot(bw, vec3(1.0));
    float rs = 1.0 / (uSpan * 0.6);
    // (on a cliff the side projections are squashed in height: the stone's cells become long, flat slabs, the
    // bedding of the face; elsewhere the plain stone)
    float sq = 1.0 + 1.6 * smoothstep(0.0, 0.3, gcl.g);
    // (and the top projection, which takes the gentler foot of a face, squashed down the fall line likewise)
    vec2 fd0 = normalize(vec2(-Nw.z, Nw.x) + vec2(1e-4, 0.0));
    vec2 px = vec2(vWP.z, vWP.y * sq) * rs, py = mix(vWP.xz, vec2(dot(vWP.xz, fd0), dot(vWP.xz, vec2(-fd0.y, fd0.x)) * sq), smoothstep(0.0, 0.3, gcl.g)) * rs, pz = vec2(vWP.x, vWP.y * sq) * rs;
    vec3 a = texture(tAlb, vec3(px, 2.0)).rgb * bw.x + texture(tAlb, vec3(py, 2.0)).rgb * bw.y + texture(tAlb, vec3(pz, 2.0)).rgb * bw.z;
    vec3 nx = texture(tNrm, vec3(px, 2.0)).xyz * 2.0 - 1.0, ny = texture(tNrm, vec3(py, 2.0)).xyz * 2.0 - 1.0, nz = texture(tNrm, vec3(pz, 2.0)).xyz * 2.0 - 1.0;
    // (each projection's tangent frame: x looks along z/y, y along x/z, z along x/y)
    vec3 rn = vec3(0.0, nx.y, nx.x) * sign(Nw.x) * bw.x + vec3(ny.x, 0.0, ny.y) * bw.y + vec3(nz.x, nz.y, 0.0) * sign(Nw.z) * bw.z;
    // the face's beds (uCliff.x to a tile of height), their planes wandering a little across the map: each bed its own
    // shade, its underside in shadow where it oversails the one below, its upper edge rounded and lit; joints across
    // each bed (uCliff.y to a tile), offset bed to bed as in real strata, dark and open. Only on the cliffs, not on
    // rock outcrops' mounds, which keep the plain stone.
    if (cz > 0.01) {
      float wp = (texture2D(tMacro, vWP.xz / 9.0).g - 0.5) * 0.7 + (texture2D(tMacro, vWP.xz / 2.7 + 0.21).r - 0.5) * 0.18;
      // (beds of uneven thickness: the even ones drew the face as a contour map)
      float by = (vWP.y + wp) * uCliff.x; by += 0.32 * sin(by * 1.31 + 0.7) + 0.18 * sin(by * 2.9); float bi = floor(by), bf = fract(by);
      float bh = fract(sin(bi * 12.9898 + 4.1) * 43758.5453), bh2 = fract(sin(bi * 7.13 + 1.7) * 9631.17);
      vec2 fd = normalize(vec2(-Nw.z, Nw.x) + vec2(1e-4, 0.0));
      float al = dot(vWP.xz, fd) * uCliff.y * (0.7 + bh2 * 0.6) + bh * 5.3 + (texture2D(tMacro, vWP.xz / 1.3).b - 0.5) * 0.5;
      float jf = fract(al), jd = min(jf, 1.0 - jf) / uCliff.y;
      float crack = 1.0 - smoothstep(0.004, 0.03 + bh2 * 0.02, jd);
      float under = 1.0 - smoothstep(0.0, 0.2 + bh * 0.1, bf), edge = smoothstep(0.8, 0.97, bf);
      float k = cz * smoothstep(0.25, 0.6, 1.0 - Nw.y);
      vec3 bedC = mix(vec3(0.8, 0.8, 0.8), vec3(1.18, 1.1, 1.0), bh) * mix(1.0, 0.86, step(0.7, bh2));
      a = mix(a, mix(vec3(dot(a, vec3(0.333))), a, 0.6) * bedC * (1.0 - 0.62 * under) * (1.0 - 0.65 * crack) * (1.0 + 0.2 * edge), k);
      rn += (vec3(0.0, 1.0, 0.0) * (edge * 0.9 - under * 0.7) + vec3(fd.x, 0.0, fd.y) * sign(0.5 - jf) * crack * 0.8) * k;
    }
    alb += a * wt.z;
    nW += (Nw + rn * 1.4) * wt.z;
  }
  gNw = normalize(nW);
  vec3 tint = mix(vec3(0.9, 0.93, 0.88), vec3(1.08, 1.05, 0.98), mac.r);
  // (the vertex colour is the 2D painter's sRGB colour; the layers scale it around 1 before it is made linear)
  vec3 vc = mix(diffuseColor.rgb, uPatchCol * (0.85 + 0.3 * mac.r), gPatch);
  vc = mix(vc, uWearCol * (0.9 + 0.2 * mac.r), gWear * 0.75);
  vec3 base = pow(clamp(vc * alb * 2.0 * tint, 0.0, 1.0), vec3(2.2));
  // (the lip: bare soil and roots where the turf breaks off, or the theme's crust; snow and sand lie on the face's
  // ledges and flatter steps; the talus at the foot a little darker, damp and in shade)
  { float sk = soilK * uCliff.w * smoothstep(0.25, 0.55, 1.0 - gNw.y);
    float rt = smoothstep(0.55, 0.75, texture2D(tMacro, vec2(vWP.x + vWP.z, vWP.y * 6.0) * 0.7).g);
    base = mix(base, uLipCol * (0.75 + 0.4 * alb.g) * (1.0 - 0.35 * rt), sk);
    float lk = cz * (1.0 - lipK) * smoothstep(0.78, 0.93, gNw.y) * smoothstep(0.1, 0.4, wt.z + 0.2 * soilK) * uCliff.z;
    base = mix(base, uLedgeCol * (0.85 + 0.25 * alb.g), lk);
    base *= 1.0 - footK * 0.18; }
  // the road's ruts (darker, wet-looking hollows), and paved kinds' joints: flags (desert) in courses across the road,
  // setts (volcanic) in small squares, each course a step of the climb in height (so they run square across the road)
  { if (uRamp.z > 0.5 && uRamp.z < 1.5) base = mix(base, base * vec3(0.9, 0.92, 0.96), track * (1.0 - crown * 0.6) * smoothstep(0.3, 0.7, texture2D(tMacro, vWP.xz / 1.6).r));
    if (uRamp.z > 3.5) base = mix(base, base * vec3(0.9, 0.86, 0.8), track * (1.0 - crown * 0.6) * (0.7 + 0.6 * texture2D(tMacro, vWP.xz / 2.2).r));
    // Trodden snow and packed sand: the ruts are soft, broken hollows, compacted in patches along their length, dirtied
    // here and there, with scattered prints over the whole track (darkened by half and evenly they were two grey
    // stripes ruled down the ramp). Setts too: on a wide road (a track each side, two ruts each) their four dark ruts
    // read from the game camera as grooves ruled across the climb. Dirt keeps its dark worn ruts.
    if (uRamp.z > 0.5) {
      float brk = smoothstep(0.3, 0.7, texture2D(tMacro, vWP.xz / 0.9 + 0.3).g + (texture2D(tMacro, vWP.xz * 1.7).r - 0.5) * 0.4);
      float rs = clamp(rut * 1.3, 0.0, 1.0) * brk;
      float dirt = smoothstep(0.66, 0.8, texture2D(tMacro, vWP.xz * 1.1 + 0.57).b) * rs;
      float prt = smoothstep(0.74, 0.8, texture2D(tMacro, vWP.xz * 3.3 + 0.11).r) * track * (1.0 - crown * 0.5);
      base *= 1.0 - rs * 0.2 - prt * 0.12;
      base = mix(base, base * (uRamp.z > 3.5 ? vec3(0.8, 0.7, 0.6) : uRamp.z > 2.5 ? vec3(0.7, 0.66, 0.62) : vec3(0.62, 0.58, 0.54)), dirt * (uRamp.z > 3.5 ? 0.45 : 0.7));
      base *= 1.0 - track * (1.0 - crown) * 0.06;
    } else base *= (1.0 - rut * 0.5) * (1.0 - track * (1.0 - crown) * 0.18);
    if (uRamp.z > 1.5 && uRamp.z < 3.5) {
      float al = vWP.y * (uRamp.z > 2.5 ? 9.0 : 4.2), ac = rX * (uRamp.z > 2.5 ? 5.0 : 2.4) + floor(al) * 0.5;
      float j = min(min(fract(al), 1.0 - fract(al)) * 2.4, min(fract(ac), 1.0 - fract(ac)) * 1.6);
      float jn = road * (1.0 - smoothstep(0.03, 0.09, j)), fl = fract(sin(dot(floor(vec2(al, ac)), vec2(12.9898, 78.233))) * 43758.5453);
      // (joints half filled with ash and grit, so the courses read as worn stones rather than a net of lines)
      jn *= smoothstep(0.25, 0.6, texture2D(tMacro, vWP.xz * 1.9 + 0.4).g);
      base *= mix(1.0, (1.0 - jn * 0.3) * (0.86 + 0.28 * fl), road);
    } }
  // the Relic Engines' precincts (uRelic: x, z and outer radius in tiles; uRelicN how many): the old engine stands in a
  // round court of flagstones laid in rings, worn and half grown over by the ground's own cover, a kerb of longer stones
  // at its edge and a line of dark soil outside it. (The owner: "relic engines too dark / unnoticeable". The engine on
  // its pad was a small dark thing on any ground from the game's camera, on snow most of all; the court gives the place
  // the size of an objective in the ground's own light, by day and night alike, without a beacon over it.)
  // (gCourt, gPreC: how much of this point is bare paving and the ground's colour before it, for the lamps' pool at
  // night in GROUND_FS_EMIT)
  float gCourt = 0.0; vec3 gPreC = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uRelicN) break;
    vec2 d = vWP.xz - uRelic[i].xy; float R = uRelic[i].z, r = length(d);
    if (r > R + 0.3 || r < 0.85) continue;
    float edge = r + (texture2D(tMacro, vWP.xz / 1.1 + 0.7).g - 0.5) * 0.08;
    float inside = 1.0 - smoothstep(R - 0.03, R + 0.03, edge);
    float kerb = smoothstep(R - 0.46, R - 0.42, r);
    // (courses 0.36 tiles deep; stones about 0.45 long, the kerb's 0.6; each course's joints offset from the last)
    float cw = 0.36, ci = floor((r - 0.85) / cw), cf = fract((r - 0.85) / cw);
    float n = max(8.0, floor(6.2832 * r / mix(0.45, 0.6, kerb)));
    float sa = (atan(d.y, d.x) / 6.2832 + 0.5) * n + fract(sin(ci * 17.31 + float(i) * 3.7) * 4375.85), si = floor(sa), sf = fract(sa);
    float h = fract(sin(dot(vec2(ci + kerb * 9.0, si), vec2(12.9898, 78.233))) * 43758.5453);
    float jr = kerb > 0.5 ? min(R - r, r - (R - 0.44)) : min(cf, 1.0 - cf) * cw, ja = min(sf, 1.0 - sf) * 6.2832 * r / n;
    float joint = 1.0 - smoothstep(0.01, 0.03, min(jr, ja));
    // (the cover creeps in from the edge and in patches, less over the kerb; here and there a stone of it gone; weathered
    // stone a little darker than the bare earth round buildings and taking some of the ground's own colour, so it reads
    // as old paving in that country rather than a pale disc laid on it)
    float gone = step(h, 0.12) * kerb;
    float cov = smoothstep(0.48, 0.7, texture2D(tMacro, vWP.xz / 1.7 + 0.23).r + 0.3 * smoothstep(0.3, 1.0, r / R) - 0.2 * kerb + gone);
    vec3 stone = vec3(0.17, 0.16, 0.145) * (0.7 + 0.55 * h) * (0.86 + 0.28 * mac.r) * mix(1.0, 0.8, kerb * step(0.6, h));
    stone = mix(stone, base * 0.7, 0.2);
    stone *= 1.0 - 0.65 * joint * (0.6 + 0.4 * texture2D(tMacro, vWP.xz * 1.3).g);
    { float ck = inside * (1.0 - cov); if (ck > gCourt) { gCourt = ck; gPreC = base; } }
    base = mix(base, stone, inside * (1.0 - cov));
    base *= 1.0 - 0.4 * smoothstep(R - 0.02, R + 0.03, edge) * (1.0 - smoothstep(R + 0.05, R + 0.2, edge));
  }
${BLOOM_FS}`;
const GROUND_FS_NORMAL = `${BLOOM_FS_NORMAL}
  normal = normalize((viewMatrix * vec4(normalize(mix(gNw, vec3(0.0, 1.0, 0.0), gPud)), 0.0)).xyz);`;
const GROUND_FS_EMIT = `
${BLOOM_FS_EMIT}
  // [n-fx] the pools of light that lamps, windows, forges, the Court's lanterns and glowing things and the aether vents
  // throw on the ground round them (nightglow.js; stored as square roots), falling on the ground's own colour, only as
  // it gets dark (uNight: none by day, some at dusk, full at night)
  { vec3 ngl = texture2D(tNight, vWP.xz / mapSize).rgb; ngl *= ngl * 2.0;
    // (on a Relic Engine's paving the pool is as strong as on the ground the court was laid over: the flags' dark
    // weathered stone took nearly all of the lamps' light off snow and sand, where the pool had been the place's mark at
    // night. The stone's own colour is scaled up rather than replaced, so its joints and worn faces still show in the
    // light; 0.18 is about the paving's own brightness, so on grass or ash, no brighter than it, nothing changes.)
    vec3 nAlb = diffuseColor.rgb * mix(1.0, clamp(dot(gPreC, vec3(0.2126, 0.7152, 0.0722)) / 0.18, 1.0, 4.0), gCourt);
    totalEmissiveRadiance += nAlb * ngl * uNightGlow * smoothstep(0.2, 1.0, uNight); }
  // the banks of lava lit by its heat, red and flickering slowly, more telling at night (gHeat: 0 away from lava)
  totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * gHeat * gHeat * gHeat * (0.06 + 0.22 * uNight) * (0.82 + 0.18 * sin(uTime * 0.6 + vWP.x * 0.45 + vWP.z * 0.3));`;
// what overlay.js draws on the ground this frame (rings, lines, markers), laid over the lit ground: premultiplied
const OVER_FS = `
  { vec2 ou = (vWP.xz - overRect.xy) / overRect.zw;
    if (ou.x > 0.0 && ou.y > 0.0 && ou.x < 1.0 && ou.y < 1.0) { vec4 o = texture2D(tOver, ou); gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - o.a) + o.rgb * 1.15;
      // [smooth: n-prof] the marks move with their units: their pixels keep only a short history in the stage's
      // temporal pass (stage.js TAA: alpha above 1 says how much of the pixel is a mark)
      gl_FragColor.a = max(gl_FragColor.a, 1.0 + min(1.0, 4.0 * o.a)); } }`;

// the same over water. Open water is drawn see-through, premultiplied, over the river bed (its alpha how much of the
// bed it covers): the ground's way, alpha raised over 1 to flag a mark to the temporal pass, gave the bed a negative
// weight in the blend (the target holds values over 1), and every mark on a river came out ringed in black along its
// soft edge. Here the mark is laid over the water's colour and cover in the same premultiplied way, and the flag is
// left to the river bed under it, which carries the same marks and keeps it through the blend. Ice and lava, opaque,
// take the ground's way.
const OVER_FS_WATER = `
  if (gl_FragColor.a > 0.999) {${OVER_FS} }
  else { vec2 ou = (vWP.xz - overRect.xy) / overRect.zw;
    if (ou.x > 0.0 && ou.y > 0.0 && ou.x < 1.0 && ou.y < 1.0) { vec4 o = texture2D(tOver, ou);
      gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - o.a) + o.rgb * 1.15; gl_FragColor.a += o.a * (1.0 - gl_FragColor.a); } }`;

export function overlayUniforms() {
  return { tOver: { value: null }, overRect: { value: new THREE.Vector4(0, 0, 1, 1) } };
}

// how much of the open ground shows the worn layer in patches, and its colour (sRGB, as the 2D painter's)
const PATCH = { temperate: [0.24, [112, 96, 66]], autumn: [0.22, [116, 90, 60]], snow: [0.0, [150, 154, 164]], desert: [0.26, [176, 132, 92]], volcanic: [0.2, [70, 58, 52]] };
// round buildings: how much of the worn layer shows, and the colour trodden in (snow: trampled, grey-blue snow)
const WEAR = { snow: [0.25, [182, 190, 204]] };
const CLIFF_LOOK = {
  temperate: { k: [5.5, 1.7, 0.0, 0.8], lip: 0x4a3a26, ledge: 0x6a7a3a },
  autumn: { k: [5.5, 1.7, 0.0, 0.8], lip: 0x4e3622, ledge: 0x8a6a34 },
  snow: { k: [4.5, 1.4, 0.95, 0.35], lip: 0xdfe8f2, ledge: 0xe8eef6 },
  desert: { k: [4.2, 1.2, 0.55, 0.55], lip: 0xc8986a, ledge: 0xd6b07c },
  volcanic: { k: [3.2, 2.4, 0.45, 0.6], lip: 0x241c1a, ledge: 0x4a423e },
};
// ramps: [how far the ruts run from the middle of their track (tiles), their width, kind (0 dirt, 1 snow, 2 flags, 3 setts,
// 4 packed sand),
// how much of the ground's cover keeps the crown]
const RAMP_LOOK = { temperate: [0.3, 0.07, 0, 0.6], autumn: [0.3, 0.07, 0, 0.5], snow: [0.3, 0.08, 1, 0.8], desert: [0.3, 0.09, 4, 0.0], volcanic: [0.3, 0.06, 3, 0.0] };
// the outer radius of a Relic Engine's court of flagstones, tiles (its pad, the model's, is 0.93)
const RELIC_COURT = 2.35;
function groundMaterial(theme, shared) {
  const L = groundLayers(theme, 1);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 });
  const PK = PATCH[theme] || PATCH.temperate, WK = WEAR[theme] || [1, PK[1]];
  const U = { tAlb: { value: L.alb }, tNrm: { value: L.nrm }, tMacro: { value: macroTex() }, uSpan: { value: TILE_SPAN }, uDetail: { value: 1 }, uDetBand: { value: 0.65 },
    uPatchK: { value: PK[0] }, uPatchCol: { value: new THREE.Color(PK[1][0] / 255, PK[1][1] / 255, PK[1][2] / 255) },
    // the Bloom's look by theme (view3d/bloom.js)
    ...bloomUniforms(theme),
    // the cliffs by theme (GROUND_FS_MAP): beds to a tile of height, joints to a tile along the face, how much the
    // ledges hold (snow, sand, ash), how strongly the lip shows; the lip's soil and the ledges' cover (sRGB)
    uCliff: { value: new THREE.Vector4(...(CLIFF_LOOK[theme] || CLIFF_LOOK.temperate).k) }, uLipCol: { value: new THREE.Color((CLIFF_LOOK[theme] || CLIFF_LOOK.temperate).lip) }, uLedgeCol: { value: new THREE.Color((CLIFF_LOOK[theme] || CLIFF_LOOK.temperate).ledge) },
    uRamp: { value: new THREE.Vector4(...(RAMP_LOOK[theme] || RAMP_LOOK.temperate)) },
    uRelic: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uRelicN: { value: 0 },
    uWearK: { value: WK[0] }, uWearCol: { value: new THREE.Color(WK[1][0] / 255, WK[1][1] / 255, WK[1][2] / 255) } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + GROUND_VS_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + GROUND_VS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + GROUND_FS_PARS)
      .replace('#include <map_fragment>', '').replace('#include <color_fragment>', '#include <color_fragment>' + GROUND_FS_MAP)
      .replace('#include <normal_fragment_maps>', GROUND_FS_NORMAL)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(0.96, 0.84, vMat.z), 0.12, gPud);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + GROUND_FS_EMIT)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>' + OVER_FS);
  };
  m.customProgramCacheKey = () => 'ground-' + theme;
  return m;
}

// Water: depth-tinted, two scrolling ripple normals, the sky's reflection from the environment map, foam where it
// is shallow at the shore. Lava: slow-moving crust over a glowing melt. Ice: pale, glossy, cracked.
const WATER_VS_PARS = `attribute float aDepth; attribute vec3 aFlow; varying float vDepth; varying vec3 vWP; varying vec3 vFlow;`;
const WATER_VS = `vDepth = aDepth; vFlow = aFlow; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const WATER_FS_PARS = `
uniform sampler2D tWN, tMacro, tOver; uniform vec4 overRect; uniform float uTime, uNight; uniform vec3 cShallow, cDeep; uniform float uKind;
varying float vDepth; varying vec3 vWP; varying vec3 vFlow; vec3 wN; float wFoam; float lSeam = 0.0;
vec2 lHash2(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }`;
const WATER_FS_MAP = `
  float t = uTime;
  vec2 p = vWP.xz;
  vec4 n1 = texture2D(tWN, p * 0.19 + vec2(t * 0.021, t * 0.013));
  vec4 n2 = texture2D(tWN, p * 0.083 + vec2(-t * 0.011, t * 0.017));
  vec4 mac = texture2D(tMacro, p / 40.0 + vec2(t * 0.002, 0.0));
  float dk = smoothstep(0.0, 0.9, vDepth);
  if (uKind < 0.5) {
    // ripples: weaker in the shallows, where the bank breaks the wind
    float d = max(vDepth, 0.0), calm = 0.45 + 0.55 * smoothstep(0.0, 0.3, d);
    vec2 nn = ((n1.xy - 0.5) * 0.7 + (n2.zw - 0.5) * 0.9) * calm;
    // a brook runs: its ripples drawn out along the current and carried down it, quicker in the middle, with small
    // riffles where it runs over stones (the pools' ripples drift with the wind instead)
    float fk = vFlow.z, riff = 0.0;
    if (fk > 0.01) {
      vec2 fd = normalize(vFlow.xy + vec2(1e-4)), fs = vec2(-fd.y, fd.x);
      // (one speed everywhere: a speed that varies over the surface, multiplied by time, folds the pattern up as the
      // minutes pass)
      float along = dot(p, fd), across = dot(p, fs), sp = 0.45;
      vec4 s1 = texture2D(tWN, vec2(across * 0.9, along * 0.28 - t * sp * 0.28));
      vec4 s2 = texture2D(tWN, vec2(across * 1.7 + 0.37, along * 0.6 - t * sp * 0.6));
      vec2 sn = (s1.xy - 0.5) * 1.1 + (s2.zw - 0.5) * 0.7;
      nn = mix(nn, fs * sn.x + fd * sn.y, fk);
      riff = fk * smoothstep(0.7, 0.86, s2.x * 0.6 + s1.z * 0.55 + texture2D(tMacro, p * 0.9).b * 0.3 - 0.05) * smoothstep(0.02, 0.06, d) * (1.0 - smoothstep(0.14, 0.24, d));
    }
    wN = normalize(vec3(nn.x, 1.0, nn.y));
    // the water's body: light is taken out with depth (the bed shows clearly through the shallow shelf, dimmer and
    // greener further in, and not at all in the middle of a deep pool), and its colour goes from the shallows' to
    // the deep's. Over the bank's last hundredths it thins to nothing, so the waterline is where the bed comes out
    // of the water, not a drawn edge. (Alpha that only began at a quarter tile deep, over a bed that fell away at the
    // shore, drew every pool as a swimming pool: an even blue with a wall round it.)
    float absorb = 1.0 - exp(-d * 4.5);
    // (the deep colour drifts across a pool, a little greener here and darker there, as weed and silt lie unevenly)
    vec4 dv = texture2D(tMacro, p * 0.045 + 0.37);
    vec3 cD = cDeep * mix(vec3(1.08, 1.02, 0.94), vec3(0.8, 0.98, 0.84), smoothstep(0.3, 0.7, dv.r)) * (0.86 + 0.28 * dv.b);
    vec3 c = mix(cShallow * 0.7, cD, smoothstep(0.02, 0.5, d) * (0.85 + 0.3 * mac.g));
    // a fleck of foam or scum only here and there along the waterline, coming and going with the lapping
    float sh = smoothstep(0.03, 0.006, d) * smoothstep(0.0, 0.004, d);
    float brk = smoothstep(0.62, 0.8, n1.z * 0.5 + mac.g * 0.8 + n2.x * 0.3 - 0.2);
    wFoam = 0.2 * sh * brk * smoothstep(0.4, 0.85, 0.5 + 0.5 * sin(d * 120.0 - t * 1.2 + mac.r * 6.0)) * (1.0 - fk) + 0.3 * riff;
    diffuseColor.rgb = mix(c, vec3(0.7, 0.72, 0.68), wFoam);
    // (a faint tint from the waterline on, so the water's edge is a line and not an airbrushed fade)
    diffuseColor.a = clamp(max(0.2 * smoothstep(0.0, 0.012, d), absorb) + wFoam, 0.0, 1.0);
  } else if (uKind < 1.5) {
    // lava: plates of dark crust drifting on a slow, bright melt. The plates are the cells of a pattern carried down a
    // fissure's length (or churned slowly round a pool), each a little tilted and its own shade, split by cracks that
    // glow and pulse slowly; more crust toward the banks, where it cools, and open melt along a channel's middle.
    // Nothing here depends on where the camera looks from: no sky in it, the light its own.
    float d = max(vDepth, 0.0), fk = vFlow.z;
    vec2 fd = fk > 0.01 ? normalize(vFlow.xy + vec2(1e-4)) : vec2(0.0);
    // (the churn gently: a warp that bends faster than it moves folds space over, and the plates squeezed into its
    // folds drew rings like a contour map)
    vec2 wp = vec2(texture2D(tMacro, p * 0.025 + vec2(t * 0.0021, 0.0)).r, texture2D(tMacro, p * 0.025 + vec2(0.5, t * 0.0017)).b) - 0.5;
    // (the plates drift all one way, slowly: an offset that grew with time by a weight that varies over the surface
    // squeezed the pattern tighter by the minute into rings)
    vec2 pd = p + wp * 1.2 - vec2(t * 0.021, t * 0.013);
    // (cells of uneven size: the pattern itself bent a little at a finer scale, gently enough not to fold)
    vec2 cp = pd * 1.05 + (vec2(texture2D(tMacro, pd * 0.07).g, texture2D(tMacro, pd * 0.07 + 0.31).b) - 0.5) * 0.9, ci = floor(cp), cf = fract(cp), cid = ci; float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y)), h = lHash2(ci + o), r = o + 0.5 + 0.38 * sin(h * 6.2832 + t * 0.04) - cf;
      float dd = dot(r, r);
      if (dd < d1) { d2 = d1; d1 = dd; cid = ci + o; } else if (dd < d2) d2 = dd;
    }
    float edge = sqrt(d2) - sqrt(d1), hc = lHash2(cid).x;
    float cool = clamp(1.0 - d * 2.6, 0.0, 1.0);
    float cov = smoothstep(0.35, 0.62, cool * 0.55 + texture2D(tMacro, pd * 0.045).r * 0.65 + hc * 0.3 - 0.08 - fk * 0.25);
    // (the plates part wider out in the stream, where it runs hot, and close up to hairline cracks by the banks; each
    // crack its own width, and the plates' edges ragged)
    float gap = mix(0.025, 0.22, (1.0 - cool) * (0.5 + 0.8 * lHash2(cid + 3.0).y)) + (texture2D(tMacro, pd * 0.6).g - 0.5) * 0.08;
    float plate = cov * smoothstep(gap, gap + 0.07, edge + (n1.z - 0.5) * 0.05);
    float pulse = 0.72 + 0.28 * sin(t * 0.55 + hc * 6.2832 + dot(p, vec2(0.21, 0.13)));
    float crack = cov * (1.0 - smoothstep(0.0, gap + 0.05, edge)) * pulse * (1.0 - smoothstep(0.08, 0.25, gap));
    // the open melt: bright streaks drawn out along the current, dimmer skin between them
    vec2 sp = pd * 0.3 + vec2(t * 0.006, 0.0);
    float streak = smoothstep(0.45, 0.8, texture2D(tMacro, sp * 0.35).g * 0.65 + texture2D(tMacro, sp * 1.1 + 0.4).b * 0.45);
    // (a dull red skin on the melt between brighter runs: an even bright orange read as paint, not heat)
    float melt = (1.0 - plate) * (0.3 + 0.7 * streak * streak) * (1.0 - 0.45 * cov);
    wFoam = clamp(melt * (0.85 + 0.15 * pulse), 0.0, 1.0); lSeam = crack + (1.0 - smoothstep(0.0, 0.16, edge)) * cov * 0.25 * pulse;
    wN = normalize(vec3((lHash2(cid + 7.0) - 0.5) * 0.35 * plate + (n2.zw - 0.5) * 0.5 * plate, 1.0).xzy);
    // (a plate's crust wrinkled and uneven, a dull red heat round its rim)
    vec3 crustC = vec3(0.05, 0.043, 0.04) * (0.75 + 0.4 * hc) * (0.7 + 0.6 * texture2D(tMacro, pd * 0.9).g);
    crustC = mix(crustC, vec3(0.16, 0.04, 0.015), (1.0 - smoothstep(gap + 0.05, gap + 0.2, edge)) * 0.6);
    diffuseColor.rgb = mix(vec3(0.2, 0.045, 0.015), crustC, plate);
    diffuseColor.a = 1.0;
  } else {
    // ice: pale and glossy, with cracks and trapped bubbles; snow drifted on it near the banks
    vec4 c = texture2D(tMacro, p * 0.21);
    float crack = smoothstep(0.012, 0.0, abs(c.b - 0.5)) + smoothstep(0.01, 0.0, abs(c.g - 0.47)) * 0.7;
    float drift = smoothstep(0.35, 0.0, vDepth + (c.r - 0.5) * 0.3);
    wN = normalize(vec3((n2.zw - 0.5) * 0.15, 1.0).xzy);
    wFoam = 0.0;
    diffuseColor.rgb = mix(mix(cShallow, cDeep, dk * 0.7) * (1.0 - crack * 0.35), vec3(0.93, 0.96, 1.0), drift);
    diffuseColor.a = 1.0;
  }`;
const WATER_FS_NORMAL = `normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`;
// (water is blended premultiplied: the body's colour by its cover, the surface's glints in full, so shallow water
// still reads as a surface; they fade out only over the bank's last hundredth where the water ends)
const WATER_FS_OUT = `
  #ifdef OPAQUE
  diffuseColor.a = 1.0;
  #endif
  vec3 wSpec = totalSpecular;
  // (the sky's reflection weaker over the shallow shelf, where the bed shows: in full it laid a milky band round every
  // pool; the sun's glints on the ripples stay)
  if (uKind > 0.5 && uKind < 1.5) wSpec = reflectedLight.directSpecular * 0.6;
  if (uKind < 0.5) wSpec = (reflectedLight.directSpecular + reflectedLight.indirectSpecular * mix(0.15, 0.8, diffuseColor.a)) * smoothstep(0.0, 0.012, vDepth);
  gl_FragColor = vec4((totalDiffuse + totalEmissiveRadiance) * diffuseColor.a + wSpec, diffuseColor.a);`;
const WATER_FS_EMIT = `if (uKind > 0.5 && uKind < 1.5) totalEmissiveRadiance += mix(vec3(0.42, 0.05, 0.008), vec3(1.05, 0.36, 0.06), wFoam * wFoam) * wFoam + vec3(1.1, 0.42, 0.07) * lSeam;`;

function waterMaterial(kind, PT, shared) {
  const k = kind === 'lava' ? 1 : kind === 'ice' ? 2 : 0;
  const c = (a) => new THREE.Color().setRGB(a[0] / 255, a[1] / 255, a[2] / 255, THREE.SRGBColorSpace);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: k === 0 ? 0.04 : k === 1 ? 0.85 : 0.18, metalness: 0, transparent: k === 0, depthWrite: true });
  const U = { tWN: { value: waterNormals() }, tMacro: { value: macroTex() }, cShallow: { value: c(PT.shallow) }, cDeep: { value: c(PT.deep) }, uKind: { value: k } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, shared);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WATER_VS_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WATER_VS);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WATER_FS_PARS)
      .replace('#include <map_fragment>', WATER_FS_MAP).replace('#include <normal_fragment_maps>', WATER_FS_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WATER_FS_EMIT)
      .replace('#include <opaque_fragment>', WATER_FS_OUT)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>' + OVER_FS_WATER);
  };
  if (k === 0) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.customProgramCacheKey = () => 'water-' + k;
  return m;
}

// ---------------------------------------------------------------- the terrain object
// the field and painting in a worker (null if workers fail: makeTerrain then works them out itself)
export function fieldInWorker(map, extra = {}) {
  return new Promise((res) => {
    let w; try { w = new Worker(new URL('./terrain_worker.js', import.meta.url), { type: 'module' }); } catch (e) { return res(null); }
    const plain = { w: map.w, h: map.h, ter: Array.from(map.ter), lev: Array.from(map.lev), theme: map.theme, seed: map.seed };
    w.onmessage = (e) => { w.terminate(); res(e.data); };
    w.onerror = (e) => { e.preventDefault && e.preventDefault(); w.terminate(); res(null); };
    w.postMessage({ map: plain, extra: { roads: extra.roads, tracks: extra.tracks } });
  });
}
// The ground's mesh, simplified: a right-triangulated irregular network (after Evans, Kirkpatrick and Townsend, as
// mapbox's martini builds it) over the height nodes, padded to a square of 2^k + 1. A node may be dropped when the
// surface without it is within GROUND_ERR (tiles) of its height, counting also how far the cliff roughening moved it
// sideways (a dropped node's ragged rim would go straight); every error is carried up to the triangles that depend on
// it, so the mesh never cracks. A triangle reaching past the map's edge is always split, and one wholly past it
// dropped; none is larger than a mesh chunk (CHN nodes), so each lies in one chunk. Where the grid is kept whole (cliff
// faces, ramps, banks) each square is cut along the diagonal the full grid uses (diag), as heightAt() follows it.
// Returns [[i0, j0, node indices of the triangles], ...] per chunk.
export const GROUND_ERR = 0.012;
const CHN = 64;
function* simplify(F, PX, PZ, diag) {
  const { nw, nh, H } = F;
  let S = 1; while (S < Math.max(nw - 1, nh - 1)) S *= 2;
  const G = S + 1, err = new Float32Array(G * G);
  const hAt = (x, y) => H[Math.min(nh - 1, y) * nw + Math.min(nw - 1, x)];
  // (sideways shift of a node by the roughening, counted as error)
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const q = y * nw + x, d = Math.hypot(PX[q] - x / Q, PZ[q] - y / Q); if (d > 1e-4) err[y * G + x] = d; }
  // the triangles bottom-up (finest first): triangle id t > 1 has children 2t and 2t + 1
  const nTri = S * S * 2 - 2, nPar = nTri - S * S;
  const tc = new Int32Array(4);
  const coords = (i) => {
    let id = i + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) { bx = by = cx = S; } else { ax = ay = cy = S; }
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx; cy = my;
    }
    tc[0] = ax; tc[1] = ay; tc[2] = bx; tc[3] = by;
  };
  for (let i = nTri - 1; i >= 0; i--) {
    if (!(i & 16383)) yield 'simplify';
    coords(i);
    const ax = tc[0], ay = tc[1], bx = tc[2], by = tc[3], mx = (ax + bx) >> 1, my = (ay + by) >> 1, cx = mx + my - ay, cy = my + ax - mx;
    // (wholly past the map's edge: nothing to draw, no error)
    if (Math.min(ax, bx, cx) > nw - 1 || Math.min(ay, by, cy) > nh - 1) continue;
    const m = my * G + mx;
    let e = Math.abs((hAt(ax, ay) + hAt(bx, by)) / 2 - hAt(mx, my));
    if (Math.max(ax, bx, cx) > nw - 1 || Math.max(ay, by, cy) > nh - 1) e = Infinity;
    if (e > err[m]) err[m] = e;
    if (i < nPar) {
      const l = ((ay + cy) >> 1) * G + ((ax + cx) >> 1), r = ((by + cy) >> 1) * G + ((bx + cx) >> 1);
      if (err[l] > err[m]) err[m] = err[l];
      if (err[r] > err[m]) err[m] = err[r];
    }
  }
  const nxC = Math.ceil((nw - 1) / CHN), nzC = Math.ceil((nh - 1) / CHN), out = Array.from({ length: nxC * nzC }, () => []);
  const full = new Uint8Array(nw * nh);
  const emit = (ax, ay, bx, by, cx, cy) => {
    if (Math.max(ax, bx, cx) > nw - 1 || Math.max(ay, by, cy) > nh - 1) return;
    // a half of a grid square: the square is laid whole afterwards, cut along its own diagonal
    if (Math.abs(ax - cx) + Math.abs(ay - cy) === 1) { full[Math.min(ax, bx, cx) + Math.min(ay, by, cy) * nw] = 1; return; }
    const k = Math.floor((ax + bx + cx) / 3 / CHN) + Math.floor((ay + by + cy) / 3 / CHN) * nxC;
    // (counter-clockwise seen from above, as the full grid's triangles: x east, z south)
    const L = out[k], a = ay * nw + ax, b = by * nw + bx, c = cy * nw + cx;
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0) L.push(a, c, b); else L.push(a, b, c);
  };
  const walk = (ax, ay, bx, by, cx, cy) => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) > CHN || err[my * G + mx] > GROUND_ERR)) {
      walk(cx, cy, ax, ay, mx, my); walk(bx, by, cx, cy, mx, my);
    } else emit(ax, ay, bx, by, cx, cy);
  };
  yield 'walk'; walk(0, 0, S, S, S, 0); yield 'walk'; walk(S, S, 0, 0, 0, S); yield 'simplify squares';
  for (let j = 0; j < nh - 1; j++) for (let i = 0; i < nw - 1; i++) {
    if (!i && !(j & 31)) yield 'simplify squares';
    if (!full[j * nw + i]) continue;
    const L = out[Math.floor((i + 0.5) / CHN) + Math.floor((j + 0.5) / CHN) * nxC], a = j * nw + i, b = a + 1, c = a + nw, d = c + 1;
    if (diag[a]) L.push(a, c, b, b, c, d); else L.push(a, d, b, a, c, d);
  }
  return out.map((tri, k) => [(k % nxC) * CHN, Math.floor(k / nxC) * CHN, tri]).filter((c) => c[2].length);
}

// The ground is built in steps (terrainSteps, a generator: each `yield` a place where the page may draw a frame), so
// the battle's loading screen goes on moving while it is made: built in one go on the page it held the page 1 to 3 s
// with no frame (after the worker's heights, the roughening, normals, the mesh's simplification, the chunks, the skirt).
// makeTerrain builds it at once (the dev pages); makeTerrainSliced gives the page a frame whenever a step has run
// SLICE_MS. The steps are the same code in the same order either way, so the ground comes out the same.
export function makeTerrain(stage, map, extra = {}) {
  const it = terrainSteps(stage, map, extra);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
export async function makeTerrainSliced(stage, map, extra = {}, sliceMs = 40) {
  const it = terrainSteps(stage, map, extra), nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  // (the longest slice and the step it began in, for the console's "ground up" line)
  let t = performance.now(), longest = 0, pauses = 0, at = 'start', from = 'start', where = '';
  for (;;) {
    const ts = performance.now(), r = it.next(), te = performance.now(), ms = te - t;
    if (globalThis.TERRAIN_SLOW && te - ts > 50) globalThis.TERRAIN_SLOW.push(['step', at, r.value, Math.round(te - ts)]);
    if (r.done) { if (ms > longest) { longest = ms; where = from; } r.value.slices = { longest: Math.round(longest), where, pauses }; return r.value; }
    if (r.value) at = r.value;
    if (ms > sliceMs) { if (ms > longest) { longest = ms; where = from; } if (ms > 80 && globalThis.TERRAIN_SLOW) globalThis.TERRAIN_SLOW.push([from, at, Math.round(ms)]); pauses++; await nextFrame(); t = performance.now(); from = at; }
  }
}
function* terrainSteps(stage, map, extra = {}) {
  const t0 = performance.now();
  const theme = themeOf(map.theme), PT = P[theme];
  const pre = extra.pre, bridges = pre ? pre.bridges : findBridges(map, extra.tracks || map.tracks);
  const F = pre ? pre.F : buildField(map, bridges), { w, h, nw, nh, N, H } = F;
  // the walkable surface: the ground, the water's surface over water, and bridge decks
  const surf = Float32Array.from(H);
  for (let q = 0; q < N; q++) if (F.wY[q] > -50 && F.wY[q] > surf[q]) surf[q] = F.wY[q];
  for (const b of bridges) {
    const i0 = Math.max(0, Math.floor((b.cx - 9) * Q)), i1 = Math.min(nw - 1, Math.ceil((b.cx + 9) * Q));
    const j0 = Math.max(0, Math.floor((b.cy - 9) * Q)), j1 = Math.min(nh - 1, Math.ceil((b.cy + 9) * Q));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i / Q, y = j / Q, p = (x - b.cx) * b.ux + (y - b.cy) * b.uy, s = -(x - b.cx) * b.uy + (y - b.cy) * b.ux;
      if (p < b.a0 || p > b.a1 || s < b.b0 - 0.05 || s > b.b1 + 0.05) continue;
      const q = j * nw + i;
      surf[q] = Math.max(surf[q], deckY(b, x, y));
    }
  }
  yield 'surface';
  let hMin = 1e9, hMax = -1e9;
  for (let q = 0; q < N; q++) { hMin = Math.min(hMin, H[q]); hMax = Math.max(hMax, surf[q]); }
  // heightAt: the walkable surface at a point (tiles), bilinear between the nodes, as the mesh is drawn
  const heightAt = (x, z) => {
    let u = x * Q, v = z * Q;
    u = u < 0 ? 0 : u > nw - 1.0001 ? nw - 1.0001 : u; v = v < 0 ? 0 : v > nh - 1.0001 ? nh - 1.0001 : v;
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * nw + i;
    // the same diagonal split as the mesh's triangles, so a point is on the drawn surface exactly
    const a = surf[k], b = surf[k + 1], c = surf[k + nw], d = surf[k + nw + 1];
    if (diag[k]) return fx + fy <= 1 ? a + (b - a) * fx + (c - a) * fy : d + (c - d) * (1 - fx) + (b - d) * (1 - fy);
    return fx >= fy ? a + (b - a) * fx + (d - b) * fy : a + (c - a) * fy + (d - c) * fx;
  };
  // which diagonal each quad is cut along (the one whose ends are nearer in height: cliffs keep crisp edges)
  const diag = new Uint8Array(N);
  yield 'diagonals';
  for (let j = 0; j < nh - 1; j++) for (let i = 0; i < nw - 1; i++) {
    const k = j * nw + i;
    diag[k] = Math.abs(H[k + 1] - H[k + nw]) < Math.abs(H[k] - H[k + nw + 1]) ? 1 : 0;
  }
  // the coarse height round a point, for the camera (no bobbing over cliffs)
  const CS = 4, cw = Math.ceil(w / CS), chh = Math.ceil(h / CS), coarse = new Float32Array(cw * chh);
  for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) {
    let s = 0, n = 0;
    for (let y = cy * CS * Q; y < Math.min(nh, (cy + 1) * CS * Q); y += Q) for (let x = cx * CS * Q; x < Math.min(nw, (cx + 1) * CS * Q); x += Q) { s += surf[y * nw + x]; n++; }
    coarse[cy * cw + cx] = n ? s / n : 0;
  }
  const coarseAt = (x, z) => {
    let u = x / CS - 0.5, v = z / CS - 0.5; u = clamp(u, 0, cw - 1.001); v = clamp(v, 0, chh - 1.001);
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * cw + i, i1 = Math.min(cw - 1, i + 1), j1 = Math.min(chh - 1, j + 1);
    const a = coarse[k], b = coarse[j * cw + i1], c = coarse[j1 * cw + i], d = coarse[j1 * cw + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };

  yield 'field';
  const tField = performance.now();
  const paint = pre ? pre.paint : paintGround(map, F, theme, extra);
  const tPaint = performance.now();

  // final vertex positions: cliff faces roughened sideways (along the slope's fall line and across it), so a rim is
  // a ragged rock edge rather than a smooth curve
  const PX = new Float32Array(N), PZ = new Float32Array(N);
  const ns = (map.seed | 0) % 9973;
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    if (!i && !(j & 7)) yield 'roughening';
    const q = j * nw + i;
    let x = i / Q, z = j / Q;
    const b = F.band[q];
    if (b > 0.05 && i > 0 && j > 0 && i < nw - 1 && j < nh - 1) {
      const gx = (H[q + 1] - H[q - 1]), gz = (H[q + nw] - H[q - nw]), gl = Math.hypot(gx, gz);
      if (gl > 1e-4) {
        const n1 = fbm(x * 1.1, z * 1.1 + H[q] * 0.7, ns + 101, 3) - 0.5, n2 = fbm(x * 2.3 + 9, z * 2.3, ns + 103, 2) - 0.5;
        const k = b * 0.55 / Q;
        x += (-gx / gl) * n1 * k * 2.2 + (gz / gl) * n2 * k * 1.4;
        z += (-gz / gl) * n1 * k * 2.2 + (-gx / gl) * n2 * k * 1.4;
      }
    }
    PX[q] = x; PZ[q] = z;
  }
  // normals from the final positions, over the whole grid (no seams between chunks)
  const NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    if (!i && !(j & 31)) yield 'normals';
    const q = j * nw + i, l = j * nw + Math.max(0, i - 1), r = j * nw + Math.min(nw - 1, i + 1), u = Math.max(0, j - 1) * nw + i, d = Math.min(nh - 1, j + 1) * nw + i;
    const ax = PX[r] - PX[l], ay = H[r] - H[l], az = PZ[r] - PZ[l], bx = PX[d] - PX[u], by = H[d] - H[u], bz = PZ[d] - PZ[u];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const ln = Math.hypot(nx, ny, nz) || 1; NX[q] = nx / ln; NY[q] = ny / ln; NZ[q] = nz / ln;
  }

  const group = new THREE.Group(); group.name = 'terrain';
  const shared = Object.assign({ tNight: { value: null }, uNightGlow: { value: 1.3 }, tBloom: { value: null }, tVein: { value: null }, tWear: { value: null }, mapSize: { value: new THREE.Vector2(w, h) }, uNight: stage.night, uTime: stage.time }, extra.overlay || overlayUniforms());
  const gMat = groundMaterial(theme, shared);
  // the node textures (sampled by grid coordinate, linear between nodes, as the old vertex attributes interpolated)
  const nodeTex = (data) => { const t = new THREE.DataTexture(data, nw, nh, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  yield 'normal texture';
  const nrm8 = new Uint8Array(N * 4);
  // (alpha: the heat of lava near by, for the ground's scorch and glow; 0 on maps without lava)
  const lavaK = PT.water === 'lava';
  for (let q = 0; q < N; q++) { nrm8[q * 4] = Math.round((NX[q] * 0.5 + 0.5) * 255); nrm8[q * 4 + 1] = Math.round((NY[q] * 0.5 + 0.5) * 255); nrm8[q * 4 + 2] = Math.round((NZ[q] * 0.5 + 0.5) * 255); nrm8[q * 4 + 3] = lavaK && F.dOut ? Math.round(clamp(1 - F.dOut[q] / (1.4 * Q)) * 255) : 0; }
  // the cliffs' profile per node (r: 0 at the foot to 1 at the rim; g: 1 on the face, fading out over a few nodes onto
  // the ground above and below, which takes the rim's or the foot's end of the profile), for the face's beds, the turf
  // breaking off at the lip and the talus at the foot (GROUND_FS_MAP); not onto a ramp's road
  yield 'cliff profile';
  const cl8 = new Uint8Array(N * 4);
  { const prof = F.prof, sv = new Float32Array(N).fill(-1), dd = new Uint8Array(N).fill(255); let front = [];
    if (prof) for (let q = 0; q < N; q++) if (prof[q] >= 0) { sv[q] = prof[q]; dd[q] = 0; front.push(q); }
    for (let d = 1; d <= 4 && front.length; d++) {
      const nx = [];
      for (const q of front) { const i = q % nw, j = (q / nw) | 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nw || b >= nh) continue; const u = b * nw + a; if (dd[u] !== 255 || F.rampK[u] > 0.3) continue;
          dd[u] = d; sv[u] = H[u] >= H[q] ? 1 : 0; nx.push(u); } }
      front = nx;
    }
    yield 'cliff profile';
    for (let q = 0; q < N; q++) { cl8[q * 4] = sv[q] < 0 ? 128 : Math.round(sv[q] * 255); cl8[q * 4 + 1] = dd[q] === 255 ? 0 : Math.round(255 * (1 - dd[q] / 5)); }
    // (b, a: how far from the middle of a ramp road's nearest wheel track (0 to 2 tiles), and how much road there is:
    // the ramp's own blend, ending at its verges)
    yield 'ramps';
    const rx = F.rampX, rd = F.rampD;
    for (let q = 0; q < N; q++) { const v = rx ? rx[q] : NaN, ok = !Number.isNaN(v); cl8[q * 4 + 2] = ok ? Math.round(clamp(rd[q] / 2) * 255) : 255; cl8[q * 4 + 3] = ok ? Math.round(clamp(F.rampK[q] * 1.25) * (1 - sstep(0.85, 1.08, Math.abs(v))) * 255) : 0; } }
  Object.assign(shared, { tGCol: { value: nodeTex(paint.col) }, tGMat: { value: nodeTex(paint.mat) }, tGNrm: { value: nodeTex(nrm8) }, tGCliff: { value: nodeTex(cl8) }, gridSize: { value: new THREE.Vector2(nw, nh) } });
  const chunks = [];
  // (drawn in meshes of 2 x 2 chunks: a draw call costs the frame far more than the few thousand triangles a coarser
  // cull lets through, and this halves the ground's calls in the main pass and in the shadow pass)
  const groups = new Map();
  yield 'simplify';
  for (const [i0, j0, tri] of yield* simplify(F, PX, PZ, diag)) {
    const k = Math.floor(i0 / (2 * CHN)) + ',' + Math.floor(j0 / (2 * CHN)), g = groups.get(k);
    if (!g) groups.set(k, [i0 - (i0 % (2 * CHN)), j0 - (j0 % (2 * CHN)), tri]); else g[2] = g[2].concat(tri);
  }
  for (const [i0, j0, tri] of groups.values()) {
    yield 'chunks';
    // the chunk's own vertices (the grid nodes its triangles use)
    const vid = new Map(), ids = [];
    const idx = new (tri.length > 65535 ? Uint32Array : Uint16Array)(tri.length);
    for (let k = 0; k < tri.length; k++) { const q = tri[k]; let v = vid.get(q); if (v === undefined) { v = ids.length; vid.set(q, v); ids.push(q); } idx[k] = v; }
    const n = ids.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), gr = new Float32Array(n * 2);
    ids.forEach((q, v) => {
      pos[v * 3] = PX[q]; pos[v * 3 + 1] = H[q]; pos[v * 3 + 2] = PZ[q];
      nor[v * 3] = NX[q]; nor[v * 3 + 1] = NY[q]; nor[v * 3 + 2] = NZ[q];
      gr[v * 2] = q % nw; gr[v * 2 + 1] = (q / nw) | 0;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aG', new THREE.BufferAttribute(gr, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, gMat);
    // (only ground with relief casts: a gentle swell shades itself through its normals, and the shadow pass is the
    //  frame's biggest triangle bill)
    mesh.receiveShadow = true; mesh.castShadow = g.boundingBox.max.y - g.boundingBox.min.y > 0.5;
    mesh.matrixAutoUpdate = false;
    mesh.userData.chunk = [i0, j0];
    group.add(mesh); chunks.push(mesh);
  }

  const nxC = Math.ceil(w / CH), nzC = Math.ceil(h / CH);
  // ---- water, lava or ice: one mesh per chunk over its wet quads
  const wMat = waterMaterial(PT.water, PT, shared);
  const waters = [];
  for (let cz = 0; cz < nzC; cz++) for (let cx = 0; cx < nxC; cx++) {
    yield 'water';
    const i0 = cx * CH * Q, j0 = cz * CH * Q, i1 = Math.min(nw - 1, (cx + 1) * CH * Q), j1 = Math.min(nh - 1, (cz + 1) * CH * Q);
    const pos = [], dep = [], flw = [], idx = [], map2 = new Map();
    const vert = (i, j) => {
      const q = j * nw + i; let v = map2.get(q);
      if (v === undefined) { v = pos.length / 3; map2.set(q, v); const y = F.wY[q]; pos.push(i / Q, y, j / Q); dep.push(y - H[q]); flw.push(F.flow ? F.flow[q * 2] : 0, F.flow ? F.flow[q * 2 + 1] : 0, F.flowK ? F.flowK[q] : 0); }
      return v;
    };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const q = j * nw + i;
      if (!(F.wY[q] > -50 && F.wY[q + 1] > -50 && F.wY[q + nw] > -50 && F.wY[q + nw + 1] > -50)) continue;
      // (a quad is kept while any corner is under the surface: its dry corners fade out, and the ground in front hides
      // the rest, so the edge is the bank's curve; a quad wholly above the bank is dropped)
      if (Math.max(F.wY[q] - H[q], F.wY[q + 1] - H[q + 1], F.wY[q + nw] - H[q + nw], F.wY[q + nw + 1] - H[q + nw + 1]) < -0.02 && F.mWat[q] === 0) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => k % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flw, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, wMat);
    mesh.receiveShadow = true; mesh.renderOrder = 2;
    group.add(mesh); waters.push(mesh);
  }

  yield 'lava';
  // ---- embers rising off lava: one cloud of points over the whole map, each point a spark that rises, drifts and
  // dies on a loop of its own, moved on the GPU (one draw call, nothing to update per frame)
  if (PT.water === 'lava') {
    const ep = [], es = [], RE = (() => { let x = (map.seed | 0) * 7919 + 13; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
    for (let j = 0; j < nh; j += 2) for (let i = 0; i < nw; i += 2) {
      const q = j * nw + i; if (!(F.wsd[q] > 0.15) || RE() > 0.22) continue;
      ep.push(i / Q + (RE() - 0.5) * 0.4, F.wY[q], j / Q + (RE() - 0.5) * 0.4); es.push(RE(), RE(), RE());
      if (ep.length >= 3 * 3000) break;
    }
    if (ep.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(es, 3)); g.computeBoundingSphere();
      const m = new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime, uNight: shared.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aSeed; uniform float uTime; varying float vA; varying float vHot;
          void main() {
            float life = 2.2 + aSeed.y * 2.6, ph = fract(uTime / life + aSeed.x);
            vec3 p = position; p.y += ph * (0.9 + aSeed.z * 1.4) + 0.03; p.x += sin(ph * 5.0 + aSeed.y * 40.0) * 0.18 * ph; p.z += cos(ph * 4.0 + aSeed.z * 30.0) * 0.18 * ph;
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
            vHot = 1.0 - ph; vA = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.55, 1.0, ph)) * step(0.35, fract(aSeed.x * 7.0 + floor(uTime / life + aSeed.x) * 0.618));
            gl_PointSize = clamp(110.0 * (0.03 + 0.03 * aSeed.z) * (0.6 + 0.4 * vHot) / -mv.z * 30.0, 1.0, 5.0);
          }`,
        fragmentShader: `uniform float uNight; varying float vA; varying float vHot;
          void main() { vec2 c = gl_PointCoord - 0.5; float r = 1.0 - smoothstep(0.15, 0.5, length(c));
            gl_FragColor = vec4(mix(vec3(0.7, 0.12, 0.02), vec3(1.0, 0.6, 0.18), vHot) * r * vA * (0.7 + 0.6 * uNight), 1.0); }` });
      const pts = new THREE.Points(g, m); pts.name = 'lava-embers'; pts.renderOrder = 3; pts.frustumCulled = false;
      group.add(pts);
    }
  }

  // ---- bridges
  // (the environment art's bridges: built along x over their span, deck top at 0.15, turned onto the crossing. The
  // span is the river's width under it, banks to banks; past them the ground is an embanked road up to the deck
  // (terrain_field.js), which the bridge's abutments and wing walls hold)
  // The deck is drawn wider than the crossing's tiles, its parapets (rails, trusses) standing outside the reach of
  // every body that walks it (the owner: "edjes of bridges have walls that can be walked through"). A unit's centre
  // keeps to the bridge's tiles, but its body reaches past their edge: measured walking a mixed group over every
  // bridge of every fixed map both ways (a headless walk like dev/bridges.js), the sim's bodies reach up to 0.32 tiles past it for Riflemen,
  // 0.40 Wolves, 0.55 the Walker, 0.36 the Landship, and drawn larger than their rings (drawscale.js) up to about 0.6.
  // So each parapet's inner face stands BR_REACH past the tiles' edge: the deck is widened by that and by the
  // parapet's own thickness (BR_INSET, per the bridge's build: env/built.js) on each side. (Ironclads and Behemoths,
  // wedged, are let slide with only their centre on the tiles and hang up to 1.1 over the water: that the view cannot
  // honestly fence; it is the simulation's try_move.)
  const BR_REACH = 0.6, BR_INSET = { wood: 0.12, stone: 0.26, iron: 0.1 };
  const bridgeGroup = new THREE.Group();
  // [qa10] the deck carries the ground's marks too (selection and hover rings, order lines, markers, aim areas):
  // overlay.js paints them into one texture that only the ground and water shaders laid over themselves, so a unit
  // on a raised deck had its rings drawn on the river under the bridge, out of sight (owner's note 115). Each opaque
  // bridge material gets a copy that lays the same texture over the deck's upward faces (aDeck, below: not the rails'
  // or a parapet's tops, nor the piers), by the environment shader's own world position and normal (env/common.js
  // vEWP, vEWN).
  // The deck's end stands a little above the embanked road (terrain_field.js lays the road 0.02 under the deck, the
  // paving and the end beam a little over it), and a timber deck's planks have gaps between them: a ring or an order
  // line across them was laid on the road and on the deck's top but not on the faces between, which at a south end
  // face the camera, so it showed a break there (and the two pieces offset by the step). So the marks are laid over
  // every face of the walking surface between the heights DECK_RISER (0.08 and 0.19 in the bridge's frame, before the
  // hump: from below where the road meets the deck to 0.04 over the deck's top), upward or not: a step's face takes
  // the mark where it crosses, a short riser joining the two pieces. (Not higher: the rails' and parapets' feet stand
  // on the deck, and a mark climbing them would read as paint; not lower: a mark down the side of the bridge's mass
  // over the water would hang like a curtain.)
  const DECK_RISER = [0.08, 0.19];
  const deckMats = new Map();
  const deckMarks = (mat) => {
    if (!mat || mat.transparent || !mat.userData || !mat.userData.U || !mat.onBeforeCompile) return mat;
    let m = deckMats.get(mat); if (m) return m;
    m = mat.clone(); m.userData = mat.userData;
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.tOver = shared.tOver; sh.uniforms.overRect = shared.overRect;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aDeck; varying float vDeck; varying float vDeckY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vDeck = aDeck.x; vDeckY = aDeck.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tOver; uniform vec4 overRect; varying float vDeck; varying float vDeckY;\n#define DECK_RISER0 ' + DECK_RISER[0].toFixed(3) + '\n#define DECK_RISER1 ' + DECK_RISER[1].toFixed(3))
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (vDeck > 0.5 && (normalize(vEWN).y > 0.6 || (vDeckY > DECK_RISER0 && vDeckY < DECK_RISER1))) { vec3 vWP = vEWP;' + OVER_FS + ' }');
    };
    m.customProgramCacheKey = () => key + '+marks';
    deckMats.set(mat, m); return m;
  };
  for (const b of bridges) {
    yield 'bridges';
    // (raised by b.rise over the river, the deck's height there: terrain_field.js deckY)
    const s0 = b.s0, s1 = b.s1, span = s1 - s0, width = b.b1 - b.b0 + 2 * (BR_REACH + (BR_INSET[PT.bridge] ?? 0.26)), g = new THREE.Group(), pm = (s0 + s1) / 2, sm = (b.b0 + b.b1) / 2;
    const gy = (b.y0 + b.y1) / 2 + (b.rise || 0) - 0.15;
    // (the water's or the ice's surface under the middle, in the bridge's own height: its shade is laid on it)
    const wq = Math.min(N - 1, Math.max(0, Math.round((b.cy + b.uy * pm) * Q) * nw + Math.round((b.cx + b.ux * pm) * Q))), water = F.wY[wq] > -50 ? F.wY[wq] - gy : undefined;
    // (each flank's parapet only where water lies beside it: terrain_field.js findBridges sides)
    const sides = (b.sides || [null, null]).map((v) => v && [Math.max(-span / 2, v[0] - pm), Math.min(span / 2, v[1] - pm)]).map((v) => v && v[1] - v[0] > 0.8 ? v : null);
    for (const part of buildBridge(PT.bridge, theme, span, width, 0, b.rise || 0, water, b.sides ? sides : undefined)) {
      // bent to the deck's hump (deckY), every vertex by its place along the span
      let geo = part.geometry;
      // (aDeck: x 1 on the walking surface, the deck's top at 0.15 and what lies flat on it, so the marks (deckMarks)
      // are laid there and not over the rails' or a parapet's tops; y the height in the bridge's frame before the hump,
      // for the step's faces)
      const mark = deckMarks(part.material) !== part.material;
      if (b.hump || mark) {
        geo = geo.clone(); const P3 = geo.attributes.position, dk = new Float32Array(P3.count * 2);
        for (let i = 0; i < P3.count; i++) { const y = P3.getY(i); dk[i * 2] = y > 0.07 && y < 0.25 ? 1 : 0; dk[i * 2 + 1] = y; if (b.hump) P3.setY(i, y + bridgeHump(b, P3.getX(i))); }
        if (mark) geo.setAttribute('aDeck', new THREE.BufferAttribute(dk, 2));
        if (b.hump) geo.computeVertexNormals();
      }
      const m = dress(new THREE.Mesh(geo, deckMarks(part.material)), Object.assign({}, part, { geometry: geo }));
      if (part.material.transparent) m.renderOrder = 3;      // (the shade veiled over the water: after the water)
      g.add(m);
    }
    g.position.set(b.cx + b.ux * pm - b.uy * sm, gy, b.cy + b.uy * pm + b.ux * sm);
    g.rotation.y = Math.atan2(-b.uy, b.ux);
    bridgeGroup.add(g);
  }
  group.add(bridgeGroup);

  // Beyond the map's edge: a skirt of ground 20 tiles wide, the map's own land mirrored across the edge (painting and
  // layers read from the mirrored node, heights smoothed more the farther out), one node a tile, joined to the edge's
  // full row of nodes without cracks (about 24k triangles on a 128-tile map). The fog pass fades it into the hour's
  // haze over its first 16 tiles (stage.js FOG_FS), so the camera at the edge sees the land go on into the air, not a
  // slab ending in black. It throws no shadow.
  {
    const SK = 20, E = SK * Q, mir = (i, n) => i < 0 ? -i : i > n - 1 ? 2 * (n - 1) - i : i;
    const B = 16, nbx = Math.ceil((w + 2 * SK) / B), buckets = new Map();
    // (the heights smoothed more the farther out, over a square up to 8 tiles round the mirrored node: a cliff
    // mirrored as it is stood out as a bare stepped face, with no rocks on it)
    const skirtY = (i, j) => {
      const mi = mir(i, nw), mj = mir(j, nh);
      if (i === mi && j === mj) return H[mj * nw + mi];
      const dx = Math.max(-i, i - (nw - 1), 0), dz = Math.max(-j, j - (nh - 1), 0), R = Math.min(8, Math.ceil(Math.hypot(dx, dz) / Q));
      let sum = 0, cnt = 0;
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { sum += H[mir(mj + b * Q, nh) * nw + mir(mi + a * Q, nw)]; cnt++; }
      return sum / cnt;
    };
    const verts = (bk) => { let v = buckets.get(bk); if (!v) buckets.set(bk, v = { pos: [], nor: [], gr: [], idx: [], on: [], map: new Map() }); return v; };
    const node = (V, i, j) => {
      const key = i + ',' + j; let k = V.map.get(key); if (k !== undefined) return k;
      const mi = mir(i, nw), mj = mir(j, nh), q = mj * nw + mi, onMap = i === mi && j === mj;
      k = V.pos.length / 3; V.map.set(key, k);
      const y = skirtY(i, j);
      V.pos.push(onMap ? PX[q] : i / Q, y, onMap ? PZ[q] : j / Q);
      V.on.push(onMap ? 1 : 0);
      V.nor.push(NX[q] * (i === mi ? 1 : -1), NY[q], NZ[q] * (j === mj ? 1 : -1)); V.gr.push(mi, mj);
      return k;
    };
    const tri = (V, a, b, c) => {
      // (counter-clockwise from above, as the ground's own triangles)
      const ax = V.pos[a * 3], az = V.pos[a * 3 + 2], bx = V.pos[b * 3], bz = V.pos[b * 3 + 2], cx = V.pos[c * 3], cz = V.pos[c * 3 + 2];
      if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0) V.idx.push(a, c, b); else V.idx.push(a, b, c);
    };
    for (let j0 = -E; j0 < nh - 1 + E; j0 += Q) for (let i0 = -E; i0 < nw - 1 + E; i0 += Q) {
      if (i0 === -E && !(j0 & 15)) yield 'skirt';
      const i1 = i0 + Q, j1 = j0 + Q;
      if (i0 >= 0 && i1 <= nw - 1 && j0 >= 0 && j1 <= nh - 1) continue;          // (on the map)
      const V = verts(Math.floor((i0 / Q + SK) / B) + Math.floor((j0 / Q + SK) / B) * nbx);
      // a cell touching the map along one side: fanned to that side's every node
      let edge = null;
      if (i0 >= 0 && i1 <= nw - 1 && j1 === 0) edge = { e: (t) => [i0 + t, 0], o: [[i0, j0], [i1, j0]] };
      else if (i0 >= 0 && i1 <= nw - 1 && j0 === nh - 1) edge = { e: (t) => [i0 + t, nh - 1], o: [[i0, j1], [i1, j1]] };
      else if (j0 >= 0 && j1 <= nh - 1 && i1 === 0) edge = { e: (t) => [0, j0 + t], o: [[i0, j0], [i0, j1]] };
      else if (j0 >= 0 && j1 <= nh - 1 && i0 === nw - 1) edge = { e: (t) => [nw - 1, j0 + t], o: [[i1, j0], [i1, j1]] };
      if (edge) {
        const f0 = node(V, ...edge.o[0]), f1 = node(V, ...edge.o[1]), h = Q >> 1;
        for (let t = 0; t < Q; t++) tri(V, t < h ? f0 : f1, node(V, ...edge.e(t)), node(V, ...edge.e(t + 1)));
        tri(V, f0, f1, node(V, ...edge.e(h)));
        continue;
      }
      const a = node(V, i0, j0), b2 = node(V, i1, j0), c = node(V, i0, j1), d = node(V, i1, j1);
      tri(V, a, b2, d); tri(V, a, d, c);
    }
    for (const V of buckets.values()) {
      yield 'skirt meshes';
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(V.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(V.nor, 3));
      g.setAttribute('aG', new THREE.Float32BufferAttribute(V.gr, 2));
      g.setIndex(V.idx);
      // (normals of the smoothed land worked out from it; the edge's own nodes keep the map's, so the seam does not show)
      g.computeVertexNormals();
      const na = g.attributes.normal;
      for (let v = 0; v < V.on.length; v++) if (V.on[v]) na.setXYZ(v, V.nor[v * 3], V.nor[v * 3 + 1], V.nor[v * 3 + 2]);
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, gMat); m.receiveShadow = true; m.castShadow = false; m.name = 'skirt';
      group.add(m);
    }
    // the water goes on over the skirt as the land does, mirrored, one node a tile (a sea or river at the map's edge
    // stopped there, and past it the camera saw the mirrored bed, dark and dry, as a black wedge)
    const wp = [], wd = [], wi = [], wm = new Map();
    const wv = (i, j) => {
      const key = i + ',' + j; let k = wm.get(key); if (k !== undefined) return k;
      const q = mir(j, nh) * nw + mir(i, nw), y = F.wY[q];
      k = wp.length / 3; wm.set(key, k); wp.push(i / Q, y, j / Q); wd.push(y - skirtY(i, j));
      return k;
    };
    const wet = (i, j) => F.wY[mir(j, nh) * nw + mir(i, nw)] > -50;
    yield 'skirt water';
    for (let j0 = -E; j0 < nh - 1 + E; j0 += Q) for (let i0 = -E; i0 < nw - 1 + E; i0 += Q) {
      const i1 = i0 + Q, j1 = j0 + Q;
      if (i0 >= 0 && i1 <= nw - 1 && j0 >= 0 && j1 <= nh - 1) continue;
      if (!(wet(i0, j0) && wet(i1, j0) && wet(i0, j1) && wet(i1, j1))) continue;
      const a = wv(i0, j0), b2 = wv(i1, j0), c = wv(i0, j1), d = wv(i1, j1);
      if (Math.max(wd[a], wd[b2], wd[c], wd[d]) < -0.02) continue;
      wi.push(a, c, b2, b2, c, d);
    }
    if (wi.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(wp.length).map((_, k) => k % 3 === 1 ? 1 : 0), 3));
      g.setAttribute('aDepth', new THREE.Float32BufferAttribute(wd, 1));
      g.setIndex(wi); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, wMat); m.receiveShadow = true; m.renderOrder = 2; m.name = 'skirt-water';
      group.add(m); waters.push(m);
    }
  }
  yield 'apron';
  // under everything, a dark apron so the view never shows the void (below the deepest bed: at -0.2 it covered the
  // beds of the lowest level's water, which then showed black through the water instead of their sand and weed)
  {
    const g = new THREE.PlaneGeometry(w + 400, h + 400); g.rotateX(-Math.PI / 2); g.translate(w / 2, Math.min(-0.2, hMin - 0.3), h / 2);
    const apron = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 1 }));
    apron.receiveShadow = false; group.add(apron);
  }
  // (nothing of the ground moves: its matrices are worked out once, not every frame)
  group.updateMatrixWorld(true); group.traverse((o) => { o.matrixAutoUpdate = false; });
  stage.scene.add(group);

  yield 'bloom';
  // the Bloom: eased presence and depth per tile, and the veins (bloom.js)
  const BL = makeBloom(w, h);
  shared.tBloom.value = BL.tex; shared.tVein.value = BL.vtex;
  const wearData = new Uint8Array(w * h), wearTex = new THREE.DataTexture(wearData, w, h, THREE.RedFormat);
  wearTex.minFilter = wearTex.magFilter = THREE.LinearFilter; wearTex.needsUpdate = true;
  shared.tWear.value = wearTex;

  const times = pre ? Object.assign({ mesh: performance.now() - tPaint }, pre.times) : { field: tField - t0, paint: tPaint - tField, mesh: performance.now() - tPaint };
  let tris = 0; for (const c of chunks) tris += c.geometry.index.count / 3;
  return {
    group, chunks, waters, bridges, F, theme, PT, heightAt, coarseAt, hMin, hMax, times, tris, shared, surf,
    groundY: (x, z) => {                     // the ground itself (under water: its bed), bilinear
      let u = clamp(x * Q, 0, nw - 1.0001), v = clamp(z * Q, 0, nh - 1.0001); const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * nw + i;
      return H[k] + (H[k + 1] - H[k]) * fx + (H[k + nw] - H[k]) * fy + (H[k] - H[k + 1] - H[k + nw] + H[k + nw + 1]) * fx * fy;
    },
    // what the ground is at a point (for effects: dust, splashes, footprints): grass, sand, snow, ash, dirt, gravel,
    // rock, water, lava, ice or bridge
    surfaceAt(x, z) {
      const tx = Math.floor(x), tz = Math.floor(z);
      if (tx < 0 || tz < 0 || tx >= w || tz >= h) return 'dirt';
      const tt = map.ter[tz * w + tx];
      if (tt === BRIDGE) return 'bridge';
      if (tt === WATER) return PT.water;
      const q = (Math.round(clamp(z, 0, h) * Q) * nw + Math.round(clamp(x, 0, w) * Q)) * 4, m = paint.mat;
      if (m[q + 2] > 128) return 'rock';
      if (m[q + 1] > 102) return 'dirt';
      if (m[q + 3] > 102) return 'gravel';
      // (snow inside the Bloom is wet and thawing all over its patch (view3d/bloom.js): mud underfoot. This read the
      // patch's depth at the wrong place in the texture's bytes, from when only its inner part was thawed)
      if (theme === 'snow' && BL.cur[tz * w + tx] > 0.5) return 'mud';
      return GROUND_NAME[theme];
    },
    // the buildings' footprints [x0, y0, x1, y1] (tiles): worn under them and fading out over two tiles round them
    // the Relic Engines' courts of flagstones round them (GROUND_FS_MAP): [[x, z], ...] in tiles, up to four
    setRelics(list) {
      const U = gMat.userData.U; U.uRelicN.value = Math.min(4, list.length);
      list.slice(0, 4).forEach(([x, z], i) => U.uRelic.value[i].set(x, z, RELIC_COURT, 0));
    },
    setWear(list) {
      wearData.fill(0);
      for (const [x0, y0, x1, y1] of list) {
        for (let y = Math.max(0, Math.floor(y0 - 2.5)); y < Math.min(h, Math.ceil(y1 + 2.5)); y++) for (let x = Math.max(0, Math.floor(x0 - 2.5)); x < Math.min(w, Math.ceil(x1 + 2.5)); x++) {
          const dx = Math.max(x0 - x - 0.5, 0, x + 0.5 - x1), dy = Math.max(y0 - y - 0.5, 0, y + 0.5 - y1), d = Math.hypot(dx, dy);
          const v = Math.round(255 * clamp(1 - d / 2.5) * (map.ter[y * w + x] === 0 || map.ter[y * w + x] === 4 ? 1 : 0));
          if (v > wearData[y * w + x]) wearData[y * w + x] = v;
        }
      }
      wearTex.needsUpdate = true;
    },
    setBloom(arr) { BL.setGrid(arr); },
    // [n-fx] the night's pools of light on the ground (nightglow.js), and their strength (0: off, to measure them)
    setNightGlow(tex) { shared.tNight.value = tex; }, set nightGlowK(k) { shared.uNightGlow.value = k; }, get nightGlowK() { return shared.uNightGlow.value; },
    // the buildings that spread the Bloom: [[id, x, z, half size, reach]] (tiles), for its veins; and the easing, each frame
    setBloomSources(list, blocked) { BL.setSources(list, blocked); },
    bloomTick(dt) { BL.tick(dt); },
    bloomCur() { return BL.cur; }, bloomBusy() { return BL.busy(); },
    dispose() {
      stage.scene.remove(group);
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      gMat.dispose(); wMat.dispose(); BL.dispose(); wearTex.dispose();
      for (const k of ['tGCol', 'tGMat', 'tGNrm', 'tGCliff']) shared[k].value.dispose();
    },
  };
}

// texture coordinates from the world position (boxes are small and many: their own UVs would stretch)
function worldUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const u = ax > 0.6 ? p.getZ(i) : p.getX(i), v = ay > 0.6 ? p.getZ(i) : p.getY(i);
    uv[i * 2] = u * 0.9; uv[i * 2 + 1] = v * 0.9;
  }
  return new THREE.BufferAttribute(uv, 2);
}
