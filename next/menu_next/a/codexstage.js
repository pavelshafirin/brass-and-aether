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

// (the Court's kinds that are dark themselves and want the pale backdrop instead, and the Concord's pale ones that want
// the dark: from dev/codexstage.js's sep, which backdrop sets each one off more)
const PALE_BACK = new Set([]), DARK_BACK = new Set([]);
// (and the Court's darkest, the Veilblade in its black and the Swarm, by day only: the day's darker backdrop swallowed them,
// sep 0.09; at dusk and at night the key lights them against the dark)
const PALE_BY_DAY = new Set(['veilblade', 'swarm']);
// (and the kinds dark and low against the wood's floor, brown bark and hide on brown leaf litter, or dark against the
// trees behind: their rim light from behind is stronger, drawing their backs and legs and lighting the ground just behind
// them. The upright backdrop card cannot darken the ground such a kind is seen against without meeting it along a line
// (owner's note 184), and lighting what is behind it does more than darkening it. From dev/codexstage.js's sep once the
// owner's-colour outline was halved: the Thornweaver 0.07, the Boar and the Wolf 0.09; that outline at its old strength
// was the pale lilac edge round every Court kind (owner's note 183))
const BACKLIT = { thornweaver: 3, eyrie: 3, boar: 2, wolf: 2, roost: 2, glade: 2, hollow: 2, dragon: 2, landship: 1.5 };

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
  const c3 = document.createElement('canvas'); c3.width = c3.height = 128;
  { const g = c3.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.62, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const apron = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9bfa6, roughness: 1, metalness: 0, alphaMap: new THREE.CanvasTexture(c3), transparent: true, depthWrite: false }));
  apron.visible = false; apron.renderOrder = 1; apron.receiveShadow = true; group.add(apron);
  const PALE = new THREE.Color(0xd8e0dc), DARK = new THREE.Color(0x0a0d14), WOOD = new THREE.Color(0x050b07), SHADE = new THREE.Color(0x03070d), SOOT = new THREE.Color(0x0b0908), _d = new THREE.Vector3(), _v = new THREE.Vector3();
  ctx.scene.add(group);
  // key(subject, size, look, camera, faction): subject { inst } (null: the Codex is shut), size its height or width
  out.key = (h, size, look, camera, faction) => {
    if (!h || !h.inst || !camera) { key.intensity = rim.intensity = 0; veil.visible = false; apron.visible = false; return; }
    const x = h.inst.x, z = h.inst.z, y = h.inst.y + size * 0.45, n = look ? look.night || 0 : 0, dusk = look ? Math.min(1, Math.max(0, (4.2 - look.sunI) / 3)) : 0, dark = Math.max(dusk, n);
    _d.set(camera.position.x - x, 0, camera.position.z - z); const L = _d.length() || 1; _d.divideScalar(L);
    const b = Math.atan2(_d.x, _d.z) + 0.45, d = 4 + size * 1.6;
    // (a flat kind is lit low, raking across it, so its rim and its studs throw a shade and catch a light)
    key.position.set(x + Math.sin(b) * d, h.flat ? h.inst.y + 0.9 : y + 2.5 + size * 0.6, z + Math.cos(b) * d); key.target.position.set(x, y, z); key.target.updateMatrixWorld();
    key.color.set(faction === 'court' ? (n > 0.5 ? 0xe4ecff : 0xfff2e0) : 0xffe2b8); key.distance = d * 2.6;
    // (the Concord's kinds stand on dark ground, the proving ground's and the lane's: the key's cone opened wide and soft
    // so it lights a pool of the ground round the kind as well, and a dark machine's lower outline stands against that)
    const pool = faction !== 'court' && !h.air; key.angle = Math.min(pool ? 1.1 : 0.9, Math.atan((size * 0.75 + 1) / d) * (pool ? 2.1 : 1.3)); key.penumbra = pool ? 0.95 : 0.7;
    // How much light the key and the rim give is set as a share of the scene's own light where the kind stands (its
    // sun, or the moon at night, look.sunI): what falls on the kind, not a lamp's power (a spot gives I / d^1.2 at d).
    // They were set as powers and chased separation: by day the Court's key and rim together gave its kinds twice the
    // sun's light, and at night eight times the moon's, the Court's greens and leathers washed out to chalk, the skin
    // white (owner's note 183). Now the key is a little under half the sun by day and about the moon's own at night, a
    // modelling light, and what sets the kind off from behind is the backdrop and a thin rim.
    const sunI = look && look.sunI != null ? look.sunI : 3, toE = (l) => Math.pow(Math.max(1, l.position.distanceTo(l.target.position)), 1.2) / 0.85;
    key.intensity = sunI * (faction === 'court' ? 0.5 + 0.5 * dark : 0.4 + 1.0 * dark) * toE(key);
    // (the rim from behind and above, a little to the other side: a thin bright edge on the outline)
    const rb = Math.atan2(_d.x, _d.z) + Math.PI - 0.6;
    rim.position.set(x + Math.sin(rb) * d, y + 1.5 + size * 0.5, z + Math.cos(rb) * d); rim.target.position.set(x, y, z); rim.target.updateMatrixWorld();
    rim.color.set(faction === 'court' ? 0xcfe6ff : 0xffe8c8); rim.distance = d * 2.6; rim.angle = Math.min(0.9, Math.atan((size * 0.75 + 1) / d) * 1.3);
    // (a thin edge: a third to two fifths of the sun's light by day from behind, about the moon's at night; the Concord's big dark
    // kinds, the works and the Landship, against the town's own soot and brick a little more, their roofs and stacks drawn
    // out of what is behind)
    // (at night four times that: by the moon alone every kind's edge and the ground just behind it were as dark as what
    // stood round them, and half the Codex measured under 0.1 apart from its background (dev/codexstage.js, sep 0.05-0.09,
    // the Den's bones, the works' brick, the Mine on the gravel); a moonlit edge and a pale patch of lit ground behind the
    // kind, the kind itself no brighter, its key still about the moon's)
    rim.intensity = sunI * (faction === 'court' ? 0.62 + 0.6 * dark : 0.58 + 0.8 * dark) * (faction !== 'court' && size > 3 ? 1.5 : 1) * Math.max(BACKLIT[h.id] || 1, 1 + 3 * dark) * toE(rim);
    // (the backdrop, facing the camera: dark for the Court and for the kinds in DARK_BACK, close behind the kind; pale
    // otherwise, as far again behind it as its size, a little larger than it)
    const dk = faction === 'court' ? !(PALE_BACK.has(h.id) || (dark < 0.4 && PALE_BY_DAY.has(h.id))) : DARK_BACK.has(h.id);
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
    if (h.flat) { const gy = ctx.heightAt ? ctx.heightAt(x, z) : h.inst.y; apron.position.set(x, Math.max(gy, h.inst.y - 0.2) + 0.006, z); apron.scale.setScalar(size * 0.7 + 0.2);
      // (dimmer as the light goes: at night, lit by the key alone, a pale round was a glare filling the picture)
      apron.material.color.setHex(0xc9bfa6).multiplyScalar(1 - 0.55 * dark); apron.visible = true; }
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
    veil.visible = true;
  };
  // (the dev tool's measure of what is seen: the backdrop off, so a dark part of the kind before the dark backdrop is not
  // taken for hidden)
  out.backdrop = (on) => { if (!on) veil.visible = false; };
  return out;
}
