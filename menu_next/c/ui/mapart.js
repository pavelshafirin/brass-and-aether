// The map picture: a survey plate rather than a minimap. Ground by height in three tones of the theme's colour, a
// fine ink line where the height changes (cliffs and ramps read as contours), water in flat pale ink with a shore
// line, woods as stipple, rock hatched; resources as small marks, the starts as numbered rings in their seat's
// colour. One drawing for every map, so the maps can be told apart by their shapes, not by decoration.
const THEME = {
  temperate: ['#3b4a2f', '#4a5a38', '#5b6b44'], autumn: ['#4a3d2a', '#5c4b31', '#6d5a3a'], snow: ['#59636b', '#6f7a82', '#89949b'],
  volcanic: ['#3a3130', '#4a3c39', '#5a4a44'], desert: ['#6a5a3e', '#7d6b4a', '#8f7d58'], wild: ['#3b4a2f', '#4a5a38', '#5b6b44'],
};
const WATER = { temperate: '#7d9aa6', autumn: '#6f8f98', snow: '#b9d0da', volcanic: '#d0642c', desert: '#6aa0a8', wild: '#7d9aa6' };
export const SEAT_COLORS = ['#c0392b', '#2e6fd8', '#3f9d4b', '#d9a21b', '#8e4fc2', '#1fa3a0'];

// cv: canvas; m: the worker's map; o: { theme, owners: [seatIndex per start] (null = open), ink }
export function paintMap(cv, m, o = {}) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, S = m.size, k = Math.min(W, H) / S;
  const ox = (W - S * k) / 2, oy = (H - S * k) / 2, th = o.theme || 'temperate', tone = THEME[th] || THEME.temperate, ink = o.ink || 'rgba(10,8,6,0.55)';
  g.clearRect(0, 0, W, H);
  // ground by level, water, woods, rock: one rectangle per tile into a small image, scaled up smoothly
  const img = new ImageData(S, S), hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const T = tone.map(hex), Wt = hex(WATER[th] || WATER.temperate);
  for (let i = 0; i < S * S; i++) {
    const t = m.terrain[i], lv = Math.min(2, m.level[i]);
    let c = T[lv];
    if (t === 2) c = Wt; else if (t === 6) c = [150, 120, 84]; else if (t === 1 || t === 3) c = T[lv].map((v) => v * 0.62);
    else if (t === 5) c = T[lv].map((v, j) => v * (j === 1 ? 0.86 : 0.74));
    else if (t === 4) c = T[Math.max(0, lv - 1)].map((v, j) => (v + T[lv][j]) / 2);
    img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255;
  }
  const off = new OffscreenCanvas(S, S); off.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(off, ox, oy, S * k, S * k);
  // contour lines where the level steps, shore lines round water
  g.lineWidth = Math.max(1, k * 0.35); g.strokeStyle = ink; g.beginPath();
  const at = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? -1 : y * S + x);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, a = m.level[i], wa = m.terrain[i] === 2;
    const r = at(x + 1, y), d = at(x, y + 1);
    if (r >= 0 && (m.level[r] !== a || (m.terrain[r] === 2) !== wa)) { g.moveTo(ox + (x + 1) * k, oy + y * k); g.lineTo(ox + (x + 1) * k, oy + (y + 1) * k); }
    if (d >= 0 && (m.level[d] !== a || (m.terrain[d] === 2) !== wa)) { g.moveTo(ox + x * k, oy + (y + 1) * k); g.lineTo(ox + (x + 1) * k, oy + (y + 1) * k); }
  }
  g.stroke();
  // woods: stipple; rock: hatching
  g.fillStyle = 'rgba(12,20,10,0.45)';
  for (let y = 0; y < S; y += 2) for (let x = (y / 2) % 2; x < S; x += 2) { const i = y * S + x; if (m.terrain[i] === 5) { g.beginPath(); g.arc(ox + (x + 0.5) * k, oy + (y + 0.5) * k, Math.max(0.8, k * 0.55), 0, 6.283); g.fill(); } }
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = Math.max(0.6, k * 0.2); g.beginPath();
  for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) { const i = y * S + x; if (m.terrain[i] === 1 || m.terrain[i] === 3) { g.moveTo(ox + x * k, oy + (y + 2) * k); g.lineTo(ox + (x + 2) * k, oy + y * k); } }
  g.stroke();
  // resources: coal as dark lozenges, vents as pale rings
  for (const [kind, x, y, w, h] of m.res) {
    const cx = ox + (x + w / 2) * k, cy = oy + (y + h / 2) * k;
    if (kind === 1) { g.strokeStyle = 'rgba(200,240,255,0.9)'; g.lineWidth = Math.max(1, k * 0.5); g.beginPath(); g.arc(cx, cy, Math.max(2, k * 1.2), 0, 6.283); g.stroke(); }
    else { g.fillStyle = 'rgba(20,18,16,0.85)'; g.fillRect(ox + x * k, oy + y * k, Math.max(2, w * k), Math.max(2, h * k)); }
  }
  // other bases: small open squares; spires and relics: marks
  g.strokeStyle = 'rgba(245,235,215,0.7)'; g.lineWidth = Math.max(1, k * 0.35);
  for (const [x, y, tag] of m.bases) if (tag !== 'main') { const s = Math.max(4, k * 3); g.strokeRect(ox + x * k - s / 2, oy + y * k - s / 2, s, s); }
  g.fillStyle = 'rgba(245,235,215,0.85)';
  for (const [x, y] of m.spires) { g.beginPath(); g.moveTo(ox + x * k, oy + y * k - k * 2.4); g.lineTo(ox + x * k + k * 1.4, oy + y * k + k * 1.2); g.lineTo(ox + x * k - k * 1.4, oy + y * k + k * 1.2); g.closePath(); g.fill(); }
  for (const [x, y] of m.relics) { g.beginPath(); g.arc(ox + x * k, oy + y * k, Math.max(3, k * 1.6), 0, 6.283); g.fill(); }
  // starts
  const owners = o.owners || [];
  m.starts.forEach(([x, y], i) => {
    const cx = ox + x * k, cy = oy + y * k, r = Math.max(9, k * 5), who = owners[i];
    g.lineWidth = Math.max(2, k * 0.9);
    g.fillStyle = who == null ? 'rgba(20,16,12,0.55)' : SEAT_COLORS[who];
    g.strokeStyle = 'rgba(250,244,230,0.95)';
    g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = '#fbf6ea'; g.font = `600 ${Math.round(r * 1.05)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(who == null ? '·' : String(who + 1), cx, cy + 1);
  });
}

// the unexplored map: a blank plate with a compass and the words
export function paintBlank(cv, text) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(240,230,210,0.35)'; g.lineWidth = 1;
  for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(W * i / 8, 0); g.lineTo(W * i / 8, H); g.moveTo(0, H * i / 8); g.lineTo(W, H * i / 8); g.stroke(); }
  g.fillStyle = 'rgba(240,230,210,0.8)'; g.font = `500 ${Math.round(W / 16)}px system-ui, sans-serif`; g.textAlign = 'center';
  g.fillText(text || 'Unexplored', W / 2, H / 2);
}
