// features.js - WRECKYARD sandbox feature map: one source of truth for the HUD spec strip.
export const SANDBOX_FEATURES = {
  materials: 8,
  parts: 10,
  tools: 8,
  jointTypes: 4,
  stagedScenes: 4,
  physics: 'impulse solver, fixed 60hz timestep, sleeping bodies',
  damage: 'per-material impact thresholds, health, cracks, shatter',
};
export const MATERIAL_KEYS = ['wood', 'stone', 'metal', 'rubber', 'glass', 'lead', 'brick', 'cardboard'];
export const TOOLBAR_TOOLS = ['beam', 'plank', 'crate', 'wheel', 'ball', 'spring', 'hinge', 'bomb'];
export const JOINT_TYPES = ['weld', 'revolute', 'spring', 'rope'];
