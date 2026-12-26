// The two factions' crests, drawn as SVG so they stay sharp at any size: the Brass Concord's is a brass cog round a
// red field with an aether flame and a crown of steam pipes; the Verdant Court's is a thorned vine wreath round a
// moonlit field with the sapling of the Heart Grove. LOGO(faction, size) gives the markup (used by the lobby's
// faction pick in game.js and by the Field Manual); "random" gets a plain medallion with a question mark.
"use strict";
const LOGO = (() => {
  const f = (n) => +n.toFixed(2);
  const pt = (r, a) => `${f(50 + r * Math.cos(a))},${f(50 + r * Math.sin(a))}`;
  // a cog's outline: n teeth between radii ri and ro
  function cog(n, ri, ro) {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = (Math.PI * 2) / n;
      d += `${i ? "L" : "M"}${pt(ri, a)} L${pt(ro, a + s * 0.12)} L${pt(ro, a + s * 0.42)} L${pt(ri, a + s * 0.54)} `;
    }
    return d + "Z";
  }
  // thorns pointing out of a ring, and leaves along it
  function thorns(n, r, len) {
    let d = "";
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.1; d += `M${pt(r - 1, a - 0.06)} L${pt(r + len, a + 0.05)} L${pt(r - 1, a + 0.08)} Z `; }
    return d;
  }
  function leaves(n, r) {
    let s = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.32, deg = (a * 180) / Math.PI + 90;
      s += `<path transform="translate(${pt(r, a)}) rotate(${f(deg)})" d="M0,0 C3,-3 3,-7 0,-10 C-3,-7 -3,-3 0,0 Z" fill="url(#lgLeaf)"/>`;
    }
    return s;
  }
  const concord = `
    <defs>
      <linearGradient id="lgBrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe3a6"/><stop offset=".45" stop-color="#c9953f"/><stop offset="1" stop-color="#6b4518"/></linearGradient>
      <radialGradient id="lgRed" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#b8402c"/><stop offset="1" stop-color="#4a120c"/></radialGradient>
      <radialGradient id="lgAeth" cx=".5" cy=".65" r=".5"><stop offset="0" stop-color="#e8fbff"/><stop offset=".5" stop-color="#7cc8ff"/><stop offset="1" stop-color="#2a6aa8"/></radialGradient>
    </defs>
    <path d="${cog(16, 40, 48)}" fill="url(#lgBrass)" stroke="#3a2410" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="34" fill="url(#lgRed)" stroke="#3a2410" stroke-width="2"/>
    <circle cx="50" cy="50" r="30.5" fill="none" stroke="#e8c27a" stroke-width="1" stroke-dasharray="1.5 3.2"/>
    <g fill="url(#lgBrass)" stroke="#3a2410" stroke-width=".8">
      <rect x="31" y="22" width="5" height="16" rx="1"/><rect x="47.5" y="17" width="5" height="18" rx="1"/><rect x="64" y="22" width="5" height="16" rx="1"/>
      <rect x="29.5" y="20" width="8" height="3" rx="1"/><rect x="46" y="15" width="8" height="3" rx="1"/><rect x="62.5" y="20" width="8" height="3" rx="1"/>
      <path d="M27,38 H73 L69,45 H31 Z"/>
    </g>
    <path d="M50,47 C58,56 60,63 56,70 C53,75 47,75 44,70 C40,63 42,56 50,47 Z" fill="url(#lgAeth)" stroke="#bfe8ff" stroke-width=".8"/>
    <path d="M50,58 C53,62 54,66 51.5,69 C49.5,70.5 47.5,68.5 48,66 C48.5,63 49.5,61 50,58 Z" fill="#fff" opacity=".8"/>
    <g fill="#e8c27a"><circle cx="30" cy="62" r="1.6"/><circle cx="70" cy="62" r="1.6"/><circle cx="36" cy="74" r="1.6"/><circle cx="64" cy="74" r="1.6"/></g>`;
  const court = `
    <defs>
      <radialGradient id="lgNight" cx=".5" cy=".35" r=".65"><stop offset="0" stop-color="#2e5a3a"/><stop offset="1" stop-color="#0c1d14"/></radialGradient>
      <linearGradient id="lgBark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b7a06a"/><stop offset="1" stop-color="#4a3a1e"/></linearGradient>
      <linearGradient id="lgLeaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9f08a"/><stop offset="1" stop-color="#2f7a36"/></linearGradient>
    </defs>
    <path d="${thorns(14, 41, 7)}" fill="#3c2c16"/>
    <circle cx="50" cy="50" r="41" fill="none" stroke="url(#lgBark)" stroke-width="6"/>
    <circle cx="50" cy="50" r="41" fill="none" stroke="#2a1e0e" stroke-width="1" stroke-dasharray="7 5"/>
    ${leaves(10, 41)}
    <circle cx="50" cy="50" r="35" fill="url(#lgNight)" stroke="#1a2e1c" stroke-width="1.5"/>
    <path d="M58,19 A12,12 0 1 0 70,35 A9.5,9.5 0 1 1 58,19 Z" fill="#f4ecc8" opacity=".95"/>
    <g fill="#d8f7ff"><circle cx="34" cy="28" r=".9"/><circle cx="40" cy="22" r=".7"/><circle cx="29" cy="40" r=".6"/><circle cx="72" cy="48" r=".7"/></g>
    <path d="M48,80 C48,70 47,62 49,54 C45,50 39,48 34,49 M49,57 C55,52 61,51 66,53 M49,64 C53,62 57,62 60,64" fill="none" stroke="url(#lgBark)" stroke-width="3" stroke-linecap="round"/>
    <path d="M44,81 C47,79 53,79 56,81 L58,84 H42 Z" fill="#4a3a1e"/>
    <g fill="url(#lgLeaf)" stroke="#173d1c" stroke-width=".6">
      <path d="M49,54 C44,46 45,38 50,32 C55,38 56,46 49,54 Z"/>
      <path d="M34,49 C28,47 25,42 26,37 C32,38 36,42 34,49 Z"/>
      <path d="M66,53 C72,51 75,46 74,41 C68,42 64,46 66,53 Z"/>
      <path d="M60,64 C65,64 68,60 68,56 C63,56 60,60 60,64 Z"/>
    </g>
    <g fill="#e8ff9a"><circle cx="50" cy="40" r="1.2"/><circle cx="30" cy="42" r="1"/><circle cx="70" cy="46" r="1"/></g>`;
  const random = `
    <circle cx="50" cy="50" r="44" fill="#1d1813" stroke="#8a7350" stroke-width="4"/>
    <path d="M50,6 A44,44 0 0 1 50,94" fill="none" stroke="#3f9d4b" stroke-width="4"/><path d="M50,94 A44,44 0 0 1 50,6" fill="none" stroke="#c0392b" stroke-width="4"/>
    <text x="50" y="66" text-anchor="middle" font-family="Georgia, serif" font-size="46" font-weight="bold" fill="#e8c27a">?</text>`;
  const ART = { concord, court, random };
  // gradient ids are shared by every copy on the page; each copy gets its own suffix so a hidden one can't blank another
  let n = 0;
  return (fac, size = 28) => {
    const id = "L" + n++, art = (ART[fac] || random).replace(/id="(lg\w+)"/g, `id="$1${id}"`).replace(/url\(#(lg\w+)\)/g, `url(#$1${id})`);
    return `<svg class="logo ${fac}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${art}</svg>`;
  };
})();
