// The Codex's light on its subject (muster.js shows each kind in its place in the menu's world): a key light from the
// camera's side and above, a rim light from behind that draws its outline, and a soft backdrop card behind it, so the
// kind is plainly the subject of the picture and does not melt into the town or the wood round it. The backdrop is
// dark for the Court (its wood close behind: trunks and deep green, the wood's mist sunk behind the kind rather than
// a pale haze it melts into) and for a pale kind of the Concord, pale for the Concord's dark machines and brick against
// its town; how dark follows the hour. Everything turns with the camera (the Codex's orbit, muster.js), so the light
// and the backdrop are where they should be from any bearing. The lights are in the scene from the start (intensity
// 0 while the Codex is shut), so opening the Codex does not change the scene's lights and with them every material's
// program.
import * as THREE from 'three';
import { FOG_U, MIST_NEAR } from './stage.js';

// (the Court's kinds that are dark themselves and want the pale backdrop instead, and the Concord's pale ones that want
// the dark: from dev/codexstage.js's sep, which backdrop sets each one off more)
const PALE_BACK = new Set([]), DARK_BACK = new Set([]);
// (and the Court's darkest, the Veilblade in its black and the Swarm, by day no backdrop at all: the day's dark one
// swallowed them (sep 0.09), and the pale one in its place read as a washed-out lilac patch in the sunlit wood behind
// them. The sunlit ground and leaves behind them are lighter than they are already (sep 0.20 and 0.12 with none, at
// 1366x768 and 2560x1440); at dusk and at night the key lights them against the dark one)
const BARE_BY_DAY = new Set(['veilblade', 'swarm']);
// (the key a little stronger at night for the kinds that are dark all over and stand in the dark: the Eyrie's bark and
// stone, as tall as a tree against the wood, and the Gyrocopter's black frame against the town's roofs at night, both
// melted into what was round them (dev/codexstage.js --hour night, sep 0.078 and 0.089); a pale backdrop or the dark one
// made no difference, so they are lit out of it, as a lantern held up to them would)
const KEYUP_NIGHT = { eyrie: 2.6, gyro: 1.6, veilblade: 1.8, stormcaller: 1.8, wolf: 1.5, mortar: 1.6 };
// (and the kinds dark and low against the wood's floor, brown bark and hide on brown leaf litter, or dark against the
// trees behind: their rim light from behind is stronger, drawing their backs and legs and lighting the ground just behind
// them. The upright backdrop card cannot darken the ground such a kind is seen against without meeting it along a line
// (owner's note 184), and lighting what is behind it does more than darkening it. From dev/codexstage.js's sep once the
// owner's-colour outline was halved: the Thornweaver 0.07, the Boar and the Wolf 0.09; that outline at its old strength
// was the pale lilac edge round every Court kind (owner's note 183))
const BACKLIT = { thornweaver: 3, eyrie: 3, boar: 2, wolf: 2, roost: 2, glade: 2, hollow: 2, dragon: 2, landship: 1.5 };
// (the rim's strength over all, for kinds with broad flat wings: a flat wing turned to the rim takes its light over its
// whole face, not along an edge as a rounded body does, and at dusk and night the rim, near five times the moon, blew
// the Glimmerwing's wings out to a pure white with no pattern left. Applied last, after BACKLIT and the night's rise)
const FLATRIM = { glimmerwing: 0.15, roc: 0.5, duskowl: 0.5 };
// (and the kinds dark all over and small, cloaked figures and a low dark gun, that still melted into the dark round them
// after dusk (dev/codexstage.js: the Veilblade 0.087-0.092, the Stormcaller 0.088-0.097, the Mortar 0.088, the Wolf 0.097):
// their rim after dark a little stronger and its reach ended just past them as a small Concord kind's is (below), so it
// draws an edge of light on the cloak and the shoulders and only the ground at their heels, not a lit patch round them;
// and their key a little stronger at night (KEYUP_NIGHT). The share of the rise that comes with the dark)
// (the rim after dark aimed at the upper part of the kind and drawn in to it (below): the Mite, whose low body let the rim
// on under it to a strip of lit lawn behind it. Not for every small kind: the soldiers and the Mortar, dark against dark
// ground, lost what set them off (sep 0.06-0.08) with the ground at their heels unlit)
const RIMUP_NIGHT = { mite: 1 };
const EDGE_NIGHT = { veilblade: 1.9, stormcaller: 1.9, mortar: 1.3, wolf: 1.3 };

export function makeStages(ctx) {
  const group = new THREE.Group(), out = { group }; group.name = 'codex-light';
  const key = new THREE.SpotLight(0xffe6c0, 0, 26, 0.42, 0.7, 1.2), rim = new THREE.SpotLight(0xdfe8ff, 0, 26, 0.42, 0.8, 1.2);
  key.castShadow = rim.castShadow = false; group.add(key, key.target, rim, rim.target);
  // the backdrop card: a soft round of the wood's dark or the fog's colour, always facing the camera, behind the subject
  const c = document.createElement('canvas'); c.width = c.height = 128;
  { const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  // (the dark one: nearly whole in its middle, its lower part fading out, so the ground the kind stands on stays lit, a
  // pool of light with the wood's dark behind, and the card never shows an edge where it meets the ground)
  const c2 = document.createElement('canvas'); c2.width = c2.height = 128;
  { const g = c2.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.88)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.6, 'rgba(0,0,0,1)'); v.addColorStop(0.8, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, 128, 128); }
  // (the pale one standing on the ground too: its round faded out over the lowest part the same way, so where the card
  // meets the ground there is nothing of it left to draw an edge)
  { const g = c.getContext('2d'), v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.6, 'rgba(0,0,0,1)'); v.addColorStop(0.8, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, 128, 128); }
  const T1 = new THREE.CanvasTexture(c), T2 = new THREE.CanvasTexture(c2);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T1, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  veil.visible = false; veil.renderOrder = 2; group.add(veil);
  // the apron: a flat kind (the Pressure Mine, a plate on the ground; h.flat, measured in muster.js) has nothing that
  // stands against what is behind it, only the ground round it; and the Mine's own outline is the ring of dug earth it
  // is set into, the colour of the ground. So it lies on a round of pale raked gravel a little larger than itself, lit
  // low from the side (the key light raking across it, below): its dark earth ring and its plate read as an object set
  // into the ground, not a pattern on it.
  // (its edge ragged and its face grained, a patch of trodden ground rather than a cut disc: the radius wanders round the
  // circle and the cover is thinner in flecks, where the grass round it shows through)
  const c3 = document.createElement('canvas'); c3.width = c3.height = 128;
  { const g = c3.getContext('2d'), im = g.createImageData(128, 128); let sd = 7;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const dx = (i - 63.5) / 64, dy = (j - 63.5) / 64, th = Math.atan2(dy, dx);
      const r = Math.hypot(dx, dy) * (1 + 0.09 * Math.sin(3 * th + 1.1) + 0.06 * Math.sin(7 * th + 2.3) + 0.03 * Math.sin(13 * th + 0.4));
      const a = (1 - sm(0.55, 0.98, r)) * (0.82 + 0.18 * rnd()), o = (j * 128 + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.round(a * 255); im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); }
  const apron = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9bfa6, roughness: 1, metalness: 0, alphaMap: new THREE.CanvasTexture(c3), transparent: true, depthWrite: false }));
  apron.visible = false; apron.renderOrder = 1; apron.receiveShadow = true; group.add(apron);
  const PALE = new THREE.Color(0xd8e0dc), DARK = new THREE.Color(0x0a0d14), WOOD = new THREE.Color(0x050b07), SHADE = new THREE.Color(0x03070d), SOOT = new THREE.Color(0x0b0908), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
  ctx.scene.add(group);
  const MIST_BACK = 6;
  const mistFrom = (near) => { if (MIST_NEAR.codex === near) return; MIST_NEAR.codex = near; FOG_U.uMistN.value = Math.max(MIST_NEAR.n0, near); };
  // key(subject, size, look, camera, faction): subject { inst } (null: the Codex is shut), size its height or width
  out.key = (h, size, look, camera, faction) => {
    // (the kind shown, for court.js stopLight: the lamp it hangs over a close stop is out while the Codex lights its kind)
    ctx.codexAt = h && h.inst && camera ? h : null;
    if (!h || !h.inst || !camera) { key.intensity = rim.intensity = 0; veil.visible = false; apron.visible = false; mistFrom(0); return; }
    const x = h.inst.x, z = h.inst.z, y = h.inst.y + size * 0.45, n = look ? look.night || 0 : 0, dusk = look ? Math.min(1, Math.max(0, (4.2 - look.sunI) / 3)) : 0, dark = Math.max(dusk, n);
    _d.set(camera.position.x - x, 0, camera.position.z - z); const L = _d.length() || 1; _d.divideScalar(L);
    const b = Math.atan2(_d.x, _d.z) + 0.45, d = 4 + size * 1.6;
    // (at night the wood's mist, which comes in from the lens after dark (stage.js menuMist), begins a few tiles behind a
    // Court kind on the ground instead: the pale buildings, the Eyrie's bark and stone, the Den's bones, stood against a
    // bank of moonlit mist just behind them and melted into it (sep 0.05-0.09); further off the mist gathers as before)
    mistFrom(faction === 'court' && !h.air && n > 0 ? (L + size * 0.8 + MIST_BACK) * n : 0);
    // (a flat kind is lit low, raking across it, so its rim and its studs throw a shade and catch a light)
    // (the Concord's kinds stand on dark ground, the proving ground's and the lane's: by day the key's cone opened wide and
    // soft so it lights a pool of the ground round the kind as well, and a dark machine's lower outline stands against
    // that. As the light goes the pool is drawn in to the kind and the key comes round lower: the wide pool at dusk and
    // at night was a key light several times the moon's on the grass, the lawn under the Mite, the Engineer, the Ironclad,
    // the Landship and the Aerodrome a glaring flat yellow-green with its grain burnt out (the key's warm light on green
    // grass). Low, the key still lights the kind's sides full while it only grazes the ground, and a grazing light draws
    // out the ground's grain instead of flattening it)
    // (the Court's kinds on the ground the same after dark, the key a little lower and the rim low and narrow (below): the
    // rim from high behind at four times the moon lit the litter round every one of them to a pale grey glare)
    const pool = faction !== 'court' && !h.air, pd = pool ? dark : 0, gd = !h.air && !h.flat ? dark : 0
    key.position.set(x + Math.sin(b) * d, h.flat ? h.inst.y + 0.9 : y + (2.5 + size * 0.6) * (1 - (pool ? 0.55 * pd : 0.3 * gd)), z + Math.cos(b) * d); key.target.position.set(x, y, z); key.target.updateMatrixWorld();
    // (after dark the Concord's key a lamp's warm white going to the moon's cool one, not the low sun's amber on the grass)
    // (the Court's key and rim at dusk the last of the day's warm light, the moon's cold white only once it is night: at
    // dusk, the moon's blue-white from both turned the wood's brown leaf litter round every Court kind a flat grey, its
    // warmth gone (the litter in front of the Wolf a neutral 98 of 255, a warm brown 58,50,47 without the rim))
    const cold = faction === 'court' ? Math.min(1, Math.max(0, (n - 0.8) / 0.2)) : 0;
    key.color.set(faction === 'court' ? (n > 0.5 ? 0xe4ecff : 0xfff2e0) : 0xffe2b8); if (faction === 'court' && n > 0.5) key.color.lerp(_c.set(0xffe4c8), 1 - cold); if (pool) key.color.lerp(_c.set(n > 0.5 ? 0xdde4f2 : 0xfff0dc), Math.min(1, dark * 1.5)); key.distance = d * 2.6;
    const wide = Math.min(1.1, Math.atan((size * 0.75 + 1) / d) * 2.1), tight = Math.min(0.9, Math.atan((size * 0.62 + 0.4) / d) * 1.3);
    key.angle = pool ? wide + (tight - wide) * pd : Math.min(0.9, Math.atan((size * 0.75 + 1) / d) * 1.3); key.penumbra = pool ? 0.95 - 0.25 * pd : 0.7;
    // How much light the key and the rim give is set as a share of the scene's own light where the kind stands (its
    // sun, or the moon at night, look.sunI): what falls on the kind, not a lamp's power (a spot gives I / d^1.2 at d).
    // They were set as powers and chased separation: by day the Court's key and rim together gave its kinds twice the
    // sun's light, and at night eight times the moon's, the Court's greens and leathers washed out to chalk, the skin
    // white (owner's note 183). Now the key is a little under half the sun by day and about the moon's own at night, a
    // modelling light, and what sets the kind off from behind is the backdrop and a thin rim.
    const sunI = look && look.sunI != null ? look.sunI : 3, toE = (l) => Math.pow(Math.max(1, l.position.distanceTo(l.target.position)), 1.2) / 0.85;
    key.intensity = sunI * (faction === 'court' ? 0.5 + 0.5 * dark : 0.4 + (pool ? 0.7 : 1.0) * dark) * (1 + ((KEYUP_NIGHT[h.id] || 1) - 1) * n * n) * toE(key);
    // (the rim from behind and above, a little to the other side: a thin bright edge on the outline)
    const rb = Math.atan2(_d.x, _d.z) + Math.PI - 0.6, up = !!RIMUP_NIGHT[h.id];
    // (a kind on the ground: after dark from lower behind it and narrower, so it draws the kind's back and top and
    // only grazes the grass behind it: from high up it lit a patch of lawn behind the kind at several times the moon's
    // light, the glare the kind stood in)
    rim.position.set(x + Math.sin(rb) * d, y + (1.5 + size * 0.5) * (1 - 0.45 * gd), z + Math.cos(rb) * d); rim.target.position.set(x, y + size * (up ? 0.3 : 0.15) * gd, z); rim.target.updateMatrixWorld();
    rim.color.set(faction === 'court' ? 0xcfe6ff : 0xffe8c8); if (faction === 'court') rim.color.lerp(_c.set(0xffc9a8), Math.min(1, dark * 1.5) * (1 - cold)); rim.distance = d * 2.6; rim.angle = Math.min(0.9, Math.atan((size * (0.75 - 0.2 * gd) + 1 - 0.6 * gd) / d) * 1.3);
    // (a flat kind after dark: the rim's cone drawn in to the kind and its apron; wide, its light raked on across the lawn
    // round the apron for tiles, a long patch of day in the night)
    if (h.flat) rim.angle += (Math.atan((size * (0.7 - 0.15 * dark) + 0.2) / d) - rim.angle) * dark;
    // (the Mite after dark (RIMUP_NIGHT): aimed at its upper part and its cone
    // drawn in to it, so its lower edge meets the kind about its middle. Any light that reaches a small kind's feet from
    // behind lights the ground just behind its feet as well, and the Mite stood in front of a lit strip of lawn at night)
    if (up) rim.angle += (Math.atan(size * 0.55 / d) - rim.angle) * dark;
    // (a thin edge: a third to two fifths of the sun's light by day from behind, about the moon's at night; the Concord's big dark
    // kinds, the works and the Landship, against the town's own soot and brick a little more, their roofs and stacks drawn
    // out of what is behind)
    // (at night four times that: by the moon alone every kind's edge and the ground just behind it were as dark as what
    // stood round them, and half the Codex measured under 0.1 apart from its background (dev/codexstage.js, sep 0.05-0.09,
    // the Den's bones, the works' brick, the Mine on the gravel); a moonlit edge and a pale patch of lit ground behind the
    // kind, the kind itself no brighter, its key still about the moon's)
    // (the Concord's kinds on the ground a little more from behind after dark: with the key's pool drawn in, the dark
    // machines' outlines, the Ironclad's and the Landship's, no longer stand against lit grass)
    // (and at night twice that for all but the smallest kinds: the lamp court.js hung over a close stop is out in the
    // Codex now (it lit the ground round every kind to a disc of day-bright lawn after dark), so what sets a kind off from
    // the moonlit ground and the dark behind it is the moon's edge on its outline and on the ground just behind it; the
    // Ironclad, the Works, the Lodge, the Dock and the Slipway measured 0.07-0.09 without it (dev/codexstage.js --hour
    // night). A small kind, the Mite or a soldier, stands out by its key, and twice the rim lit a bright patch of lawn
    // round it. Aimed higher the rim lit the lower outlines of the buildings less, and they fell back under 0.1)
    rim.intensity = sunI * (faction === 'court' ? 0.62 + 0.6 * dark : 0.58 + 0.8 * dark) * (faction !== 'court' && size > 3 ? 1.5 : 1) * Math.max(BACKLIT[h.id] || 1, 1 + (pool ? 4 : 3) * dark * (gd && size < 1.8 ? 0.5 : 1)) * (FLATRIM[h.id] || 1) * (1 + (size > 1.8 ? 1 : 0.3) * n) * (1 + ((EDGE_NIGHT[h.id] || 1) - 1) * dark) * toE(rim);
    // (and after dark, for a kind on the ground, the rim's reach ends just past the kind: its cone, aimed down through the
    // kind from behind, went on to land on the ground beside it and in front of it, nearest the lens, at five times the
    // moon's light, and the Mite's lawn and the Mine's gravel were a patch of day in the night round them (measured: the
    // lawn beside the Mite at 155 of 255 with the rim, 47 without it). Cut off there it still draws the kind's back and
    // top and the ground just behind it; the cut-off's own fade where it meets the kind's back is made up, and a little
    // over, so that edge keeps what it gave the kind's outline. Only for the Concord's small kinds, the flat one and the EDGE_NIGHT ones: the
    // big kinds and the Court's, seen from further off, keep the rim's light on the ground, which is what set the Works or
    // the Behemoth off (dev/codexstage.js --hour night, 0.07-0.17 without it). Its rise after dark is halved as well for
    // a small kind on the ground, which is lit a lens' length away and needs little)
    { const win = (dd, c) => Math.pow(Math.max(0, 1 - Math.pow(dd / c, 4)), 2), rD = rim.position.distanceTo(rim.target.position);
      // (a small Concord kind on the ground seen from above after dark (the view raised, muster.js orbit): the rim's
      // pool, cut off just past the kind, lay round it on the paving as a bright disc with a hard rim of its own, a stage's
      // spotlight. From above the rim is eased into a wide soft glow a little dimmer and not cut off: the paving round the
      // kind moonlit evenly, fading out with no edge, and the dark uniform still set off against it. Lowering the key or
      // cutting its reach instead moved the disc or left the paving dark, and a Rifleman or the Mortar melted into it)
      const hi = pool && !h.flat && size < 1.8 ? dark * Math.min(1, Math.max(0, (Math.atan2(camera.position.y - y, L) - 0.55) / 0.3)) : 0;
      rim.penumbra = 0.8 + 0.2 * hi; rim.angle *= 1 + 0.7 * hi; rim.intensity *= 1 - 0.25 * hi;
      const cut = ((pool && (h.flat || size < 1.8)) || EDGE_NIGHT[h.id] ? dark : 0) * (1 - hi), c0 = d * 2.6, c = c0 + (rD + size * 0.5 + 0.4 - c0) * cut, back = Math.max(0.5, rD - size * 0.5);
      rim.distance = c; rim.intensity *= (1 + 0.6 * cut) * win(back, c0) / Math.max(0.05, win(back, c)); }
    // (the backdrop, facing the camera: dark for the Court and for the kinds in DARK_BACK, close behind the kind; pale
    // otherwise, as far again behind it as its size, a little larger than it. At night the Concord's kinds take the dark
    // one too: the pale one had gone dark with the hour anyway, and with the rim no longer lighting the lawn
    // round a small kind it is the night's dark close behind the kind that sets its moonlit outline off)
    const dk = faction === 'court' ? !(PALE_BACK.has(h.id)) : DARK_BACK.has(h.id) || n > 0.5;
    // (placed along the line of sight, beyond the kind's sphere: looked at from above it would otherwise cut through the
    // kind's far side)
    _v.set(x - camera.position.x, y - camera.position.y, z - camera.position.z).normalize();
    if (dk) {
      // (close behind the kind, just clear of it: the wood's dark right behind it, its lower part fading out over the
      // ground the kind stands on)
      const back = size * 0.62 + 0.3;
      veil.position.set(x + _v.x * back, y + _v.y * back + size * 0.17, z + _v.z * back); veil.scale.set(size * 2.8 + 3, size * 2.2 + 3, 1);
      // (by day a little darker still and cooler, the wood's shade rather than its sunlit leaves)
      veil.material.map = T2; veil.material.color.set(faction === 'court' ? WOOD : SOOT); if (faction === 'court') veil.material.color.lerp(SHADE, 1 - dark);
      veil.material.opacity = faction === 'court' ? 0.9 - 0.02 * dark : 0.72 + 0.18 * dark;
    } else {
      const back = Math.max(1.5, size * 0.9);
      veil.position.set(x + _v.x * back, y + _v.y * back + size * 0.12, z + _v.z * back); veil.scale.set(size * 3.4 + 3, size * 2.6 + 2.6, 1);
      veil.material.map = T1;
      if (look && look.fogE != null) veil.material.color.set(look.fogE); else veil.material.color.set(PALE);
      veil.material.color.lerp(PALE, 0.4 * (1 - dark)).lerp(DARK, 0.75 * dark);
      veil.material.opacity = 0.38 + 0.2 * dark;
    }
    if (h.flat) { const gy = ctx.heightAt ? ctx.heightAt(x, z) : h.inst.y; apron.position.set(x, Math.max(gy, h.inst.y - 0.2) + 0.006, z); apron.scale.setScalar(size * (0.7 - 0.15 * dark) + 0.2);
      // (dimmer as the light goes, and smaller. After dark it turns from pale raked gravel to a patch of dark trodden earth:
      // at night a pale apron, even at half, was a disc lighter than the night round it (owner's eye: a lit patch). The Mine
      // is seen the other way round then, its ring and plate caught by the low key and the rim against the dark earth)
      apron.material.color.setHex(0xc9bfa6).multiplyScalar(1 - 0.5 * dark).lerp(_c.setHex(0x54483a), Math.min(1, n * 1.6)); apron.visible = true; }
    else apron.visible = false;
    // (the card stands upright on the ground behind the kind, turned to the camera about the vertical only, its foot
    // where its texture has faded to nothing: turned with the camera's tilt it leaned back and met the ground along a
    // straight line, the ground beyond it darkened with a ruled edge right behind the kind (owner's note 184). A flyer's
    // card, high off the ground, still faces the camera whole. Its foot is a fifth of its height below the ground, where the fade
    // ends, so its dark middle is close behind the kind and not high over it)
    if (!h.air) {
      const vx = veil.position.x, vz = veil.position.z, sy = veil.scale.y, g = ctx.heightAt ? Math.min(ctx.heightAt(vx, vz), ctx.heightAt(x, z)) : h.inst.y;
      veil.position.y = g + sy * 0.3;
      veil.rotation.set(0, Math.atan2(camera.position.x - vx, camera.position.z - vz), 0);
    } else veil.quaternion.copy(camera.quaternion);
    veil.visible = !(dark < 0.4 && BARE_BY_DAY.has(h.id));
  };
  // (the dev tool's measure of what is seen: the backdrop off, so a dark part of the kind before the dark backdrop is not
  // taken for hidden)
  out.backdrop = (on) => { if (!on) veil.visible = false; };
  return out;
}
