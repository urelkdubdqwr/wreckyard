// parts.js - Part Catalog, Materials, and Damage Model for WRECKYARD.
// Defines parts: beam, plank, block, ball, wheel, bomb, anvil, spring, rope, plate.
// Defines materials: wood, stone, metal, rubber, glass, lead, brick, cardboard.
// Density and toughness per material, mass = density * area, health = toughness * size.
// Damage model: impact above threshold subtracts health, cracks appear, shatters at 0 health.
// Bomb explodes with radial impulse and damage falloff.

import { RigidBody, vec2, vec2Distance, vec2Normalize, vec2Scale } from './engine.js';
import { SpringJoint, RopeJoint } from './joints.js';

// ---------------------------------------------------------------- Materials

export const MATERIALS = {
  wood: {
    key: 'wood',
    name: 'Timber',
    density: 0.65,        // Light
    toughness: 65,        // Weak
    restitution: 0.16,
    friction: 0.58,
    impactThreshold: 85,  // Breaks under moderate force
    color: '#9e5a2f',     // Rust-wood
    edgeColor: '#623517',
    pattern: 'grain',
    dustColor: '#8a4e27',
  },
  stone: {
    key: 'stone',
    name: 'Concrete',
    density: 2.60,        // Heavy
    toughness: 42,        // Brittle
    restitution: 0.06,
    friction: 0.72,
    impactThreshold: 70,  // Breaks readily when dropped
    color: '#636c77',     // Slate
    edgeColor: '#3a4149',
    pattern: 'speckle',
    dustColor: '#525b65',
  },
  metal: {
    key: 'metal',
    name: 'Scrap Steel',
    density: 1.45,        // Strong, mid weight
    toughness: 240,       // Very strong
    restitution: 0.22,
    friction: 0.42,
    impactThreshold: 260, // Absorbs heavy impacts
    color: '#34606c',     // Teal-steel
    edgeColor: '#1c3941',
    pattern: 'rivets',
    dustColor: '#e09838', // Sparks
  },
  rubber: {
    key: 'rubber',
    name: 'Tire Rubber',
    density: 0.85,
    toughness: 130,
    restitution: 0.84,    // Bouncy!
    friction: 0.96,       // High grip!
    impactThreshold: 340,
    color: '#262c33',     // Charcoal
    edgeColor: '#14181c',
    pattern: 'stipple',
    dustColor: '#1c2227',
  },
  glass: {
    key: 'glass',
    name: 'Yard Glass',
    density: 0.55,
    toughness: 22,
    restitution: 0.10,
    friction: 0.38,
    impactThreshold: 48,
    color: '#7fd4e8',
    edgeColor: '#3f7f92',
    pattern: 'speckle',
    dustColor: '#a8e8f4',
  },
  lead: {
    key: 'lead',
    name: 'Lead Billet',
    density: 4.10,
    toughness: 260,
    restitution: 0.04,
    friction: 0.66,
    impactThreshold: 300,
    color: '#4a5361',
    edgeColor: '#2a313b',
    pattern: 'rivets',
    dustColor: '#6a7583',
  },
  brick: {
    key: 'brick',
    name: 'Reclaimed Brick',
    density: 1.90,
    toughness: 90,
    restitution: 0.08,
    friction: 0.80,
    impactThreshold: 120,
    color: '#a8432e',
    edgeColor: '#5f2116',
    pattern: 'grain',
    dustColor: '#c26a4e',
  },
  cardboard: {
    key: 'cardboard',
    name: 'Cardboard',
    density: 0.22,
    toughness: 28,
    restitution: 0.30,
    friction: 0.70,
    impactThreshold: 40,
    color: '#c8a06a',
    edgeColor: '#7a5e38',
    pattern: 'stipple',
    dustColor: '#d8b883',
  },
};

// ---------------------------------------------------------------- Helper: Box Vertices

function createBoxVertices(width, height) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
}

function calculateHealth(toughness, area) {
  // Health scales with toughness and square root of area
  return Math.round(toughness * Math.sqrt(area) * 0.35);
}

// ---------------------------------------------------------------- Part Factory Functions

export function createBeam(world, x, y, options = {}) {
  const matKey = options.material || 'metal';
  const mat = MATERIALS[matKey] || MATERIALS.metal;
  const width = options.width ?? 150;
  const height = options.height ?? 20;
  const vertices = createBoxVertices(width, height);
  const area = width * height;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || 'Beam',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health,
    maxHealth: health,
    materialKey: matKey,
    partKind: 'beam',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createPlank(world, x, y, options = {}) {
  const matKey = options.material || 'wood';
  const mat = MATERIALS[matKey] || MATERIALS.wood;
  const width = options.width ?? 110;
  const height = options.height ?? 14;
  const vertices = createBoxVertices(width, height);
  const area = width * height;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || 'Plank',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health,
    maxHealth: health,
    materialKey: matKey,
    partKind: 'plank',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createBlock(world, x, y, options = {}) {
  const matKey = options.material || 'stone';
  const mat = MATERIALS[matKey] || MATERIALS.stone;
  const size = options.size ?? 42;
  const vertices = createBoxVertices(size, size);
  const area = size * size;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || 'Block',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health,
    maxHealth: health,
    materialKey: matKey,
    partKind: 'block',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createBall(world, x, y, options = {}) {
  const matKey = options.material || 'metal';
  const mat = MATERIALS[matKey] || MATERIALS.metal;
  const radius = options.radius ?? 24;
  const area = Math.PI * radius * radius;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || (options.isWreckingBall ? 'Wrecking Ball' : 'Ball'),
    shapeType: 'circle',
    x,
    y,
    radius,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    density: options.density ?? mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health: options.isWreckingBall ? 9999 : health,
    maxHealth: options.isWreckingBall ? 9999 : health,
    materialKey: matKey,
    partKind: 'ball',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createWheel(world, x, y, options = {}) {
  const mat = MATERIALS.rubber;
  const radius = options.radius ?? 26;
  const area = Math.PI * radius * radius;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || 'Wheel',
    shapeType: 'circle',
    x,
    y,
    radius,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    density: mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health,
    maxHealth: health,
    materialKey: 'rubber',
    partKind: 'wheel',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createBomb(world, x, y, options = {}) {
  const width = options.width ?? 32;
  const height = options.height ?? 32;
  const vertices = createBoxVertices(width, height);
  const area = width * height;

  const body = new RigidBody({
    name: options.name || 'Bomb',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: 1.1,
    friction: 0.5,
    restitution: 0.1,
    health: 40,
    maxHealth: 40,
    materialKey: 'metal',
    partKind: 'bomb',
    isStatic: Boolean(options.isStatic),
  });

  body.fuse = options.fuse ?? 2.8; // Fuse countdown in seconds
  body.blastRadius = options.blastRadius ?? 260;
  body.blastImpulse = options.blastImpulse ?? 54000;
  body.blastDamage = options.blastDamage ?? 380;
  body.isArmed = options.isArmed !== false;

  return world.addBody(body);
}

export function createAnvil(world, x, y, options = {}) {
  // Heavy anvil polygon (trapezoidal scrap weight)
  const vertices = [
    { x: -32, y: -16 },
    { x: 32, y: -16 },
    { x: 24, y: 16 },
    { x: -24, y: 16 },
  ];
  const area = 56 * 32;
  const mat = MATERIALS.metal;

  const body = new RigidBody({
    name: options.name || 'Anvil',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: 4.8, // Extra heavy dense scrap iron
    friction: 0.65,
    restitution: 0.05,
    health: 900,
    maxHealth: 900,
    materialKey: 'metal',
    partKind: 'anvil',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createPlate(world, x, y, options = {}) {
  const matKey = options.material || 'metal';
  const mat = MATERIALS[matKey] || MATERIALS.metal;
  const width = options.width ?? 80;
  const height = options.height ?? 10;
  const vertices = createBoxVertices(width, height);
  const area = width * height;
  const health = calculateHealth(mat.toughness, area);

  const body = new RigidBody({
    name: options.name || 'Plate',
    shapeType: 'polygon',
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angularVelocity: options.angularVelocity ?? 0,
    vertices,
    density: mat.density,
    friction: mat.friction,
    restitution: mat.restitution,
    health,
    maxHealth: health,
    materialKey: matKey,
    partKind: 'plate',
    isStatic: Boolean(options.isStatic),
  });

  return world.addBody(body);
}

export function createSpring(world, bodyA, bodyB, anchorA, anchorB, options = {}) {
  const joint = new SpringJoint(bodyA, bodyB, anchorA, anchorB, options);
  return world.addJoint(joint);
}

export function createRope(world, bodyA, bodyB, anchorA, anchorB, options = {}) {
  const joint = new RopeJoint(bodyA, bodyB, anchorA, anchorB, options);
  return world.addJoint(joint);
}

// ---------------------------------------------------------------- Damage & Explosion Logic

export function checkDamageAndShatter(world, body, normalImpulse, contactPoint, particleEmitter) {
  if (body.isStatic || body.destroyed) return false;

  const mat = MATERIALS[body.materialKey] || MATERIALS.metal;
  if (normalImpulse > mat.impactThreshold) {
    const damage = (normalImpulse - mat.impactThreshold) * 0.35;
    body.health -= damage;

    // Sparks and impact dust
    if (particleEmitter) {
      particleEmitter.emitImpact(contactPoint, normalImpulse, mat.dustColor);
    }

    if (body.health <= 0) {
      body.health = 0;
      body.destroyed = true;

      // Shatter into debris particles
      if (particleEmitter) {
        particleEmitter.emitShatter(body, mat);
      }

      world.removeBody(body);
      return true;
    }
  }

  return false;
}

export function detonateBomb(world, bombBody, particleEmitter, screenShaker) {
  if (bombBody.destroyed) return;
  bombBody.destroyed = true;

  const center = bombBody.position;
  const radius = bombBody.blastRadius || 260;
  const maxImpulse = bombBody.blastImpulse || 54000;
  const maxDamage = bombBody.blastDamage || 380;

  // Effects: flash, shockwave, debris, sparks, smoke, screen shake
  if (particleEmitter) {
    particleEmitter.emitExplosion(center, radius);
  }
  if (screenShaker) {
    screenShaker.addTrauma(0.85);
  }

  // Wake and launch all bodies in radius
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const target = world.bodies[i];
    if (target === bombBody || target.isStatic || target.destroyed) continue;

    const dist = vec2Distance(center, target.position);
    if (dist < radius) {
      target.wake();
      const normDist = dist / radius;
      const falloff = 1.0 - normDist;

      // Direction vector
      let dir = vec2Normalize({
        x: target.position.x - center.x,
        y: target.position.y - center.y,
      });
      if (dir.x === 0 && dir.y === 0) dir = { x: 0, y: -1 };

      // Radial impulse with quadratic falloff
      const impulseMag = falloff * falloff * maxImpulse;
      target.velocity.x += dir.x * (impulseMag * target.inverseMass);
      target.velocity.y += dir.y * (impulseMag * target.inverseMass);
      target.angularVelocity += ((world.random ? world.random.range(-8, 8) : 0)) * falloff;

      // Blast damage
      const damage = falloff * maxDamage;
      target.health -= damage;

      if (target.health <= 0) {
        target.health = 0;
        target.destroyed = true;
        if (particleEmitter) {
          const mat = MATERIALS[target.materialKey] || MATERIALS.metal;
          particleEmitter.emitShatter(target, mat);
        }
        world.removeBody(target);
      }
    }
  }

  world.removeBody(bombBody);
}
