// TURN relay (Metered.ca) for networks that block direct connections; plus STUN for finding public addresses
window.BA_ICE = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun.relay.metered.ca:80"] },
  { urls: ["turn:global.relay.metered.ca:80", "turn:global.relay.metered.ca:80?transport=tcp", "turn:global.relay.metered.ca:443", "turns:global.relay.metered.ca:443?transport=tcp"],
    username: "b4d7bf0f38757702f5a4853c", credential: "E3kozG03vBvgd1oC" },
];
