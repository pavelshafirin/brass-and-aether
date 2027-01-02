// The one place the environment props take the model kit from. The kit is being rewritten (view3d/kit.js); when it
// lands, repoint this line and nothing else. The props use only THREE, BufferGeometryUtils, the seeded random and
// noise helpers and a few kit textures from it; their own materials, textures and impostors are in common.js.
export * from '../kit.js';
