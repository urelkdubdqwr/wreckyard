// scenes.js - Deterministic Staged Compositions & Interactive Sandbox Runner for WRECKYARD.
// Reads ?shot=<name>&seed=<n> from URL.
// Staged shot names:
// 1. wreck: tall tower mid-collapse, top third tipping, chunks in flight, swinging wrecking ball, dust & sparks, 64% destruction, CRANE KILL
// 2. build: build mode mid-assembly, half-built cart with springs & wheels, ghost preview, grid dots
// 3. flight: chassis with two wheels airborne over ramp gap, motion streaks, AIR TIME +250 toast, finish flag ahead
// 4. end: level-complete overlay over wreckage, three stars, CONTRACT CLEARED, 92% destruction, cash +450, NEXT button
// Freezes simulation while painting continuously; sets window.__shotReady = true after 2 painted frames.

import { PhysicsWorld, RigidBody, vec2, FIXED_TIMESTEP } from './engine.js';
import { RevoluteJoint, SpringJoint, RopeJoint } from './joints.js';
import {
  createBeam,
  createPlank,
  createBlock,
  createBall,
  createWheel,
  createBomb,
  createPlate,
  detonateBomb,
  checkDamageAndShatter,
} from './parts.js';
import { WreckyardRenderer } from './render.js';
import { initAudio, setSoundOn, isSoundOn, playImpact, playExplosion, playUiClick } from './audio.js';
import { MATERIAL_KEYS } from './features.js';

// ---------------------------------------------------------------- Ground & Wall Setup

function setupYardBoundaries(world, groundY = 600) {
  // Static ground plane
  const ground = new RigidBody({
    name: 'GroundPlane',
    shapeType: 'polygon',
    x: 640,
    y: groundY + 50,
    isStatic: true,
    friction: 0.8,
    restitution: 0.1,
    vertices: [
      { x: -750, y: -50 },
      { x: 750, y: -50 },
      { x: 750, y: 50 },
      { x: -750, y: 50 },
    ],
  });
  world.addBody(ground);

  // Left boundary fence post
  const leftWall = new RigidBody({
    name: 'LeftWall',
    shapeType: 'polygon',
    x: -20,
    y: 300,
    isStatic: true,
    vertices: [
      { x: -20, y: -350 },
      { x: 20, y: -350 },
      { x: 20, y: 350 },
      { x: -20, y: 350 },
    ],
  });
  world.addBody(leftWall);

  // Right boundary fence post
  const rightWall = new RigidBody({
    name: 'RightWall',
    shapeType: 'polygon',
    x: 1300,
    y: 300,
    isStatic: true,
    vertices: [
      { x: -20, y: -350 },
      { x: 20, y: -350 },
      { x: 20, y: 350 },
      { x: -20, y: 350 },
    ],
  });
  world.addBody(rightWall);

  return ground;
}

// ---------------------------------------------------------------- Staged Scene Compositions

export function stageWreckScene(world, renderer) {
  setupYardBoundaries(world, renderer.groundY);

  // Wide bent-truss collapse
  const gy = renderer.groundY;

  const craneMast = new RigidBody({
    name: 'CraneMast',
    shapeType: 'rectangle',
    x: 880,
    y: gy - 160,
    width: 22,
    height: 320,
    isStatic: true,
  });
  world.addBody(craneMast);

  const seg1 = createPlank(world, 260, gy - 240, { width: 190, height: 16, material: 'metal' });
  const seg2 = createPlank(world, 445, gy - 240, { width: 190, height: 16, material: 'metal' });
  const seg3 = createPlank(world, 630, gy - 225, {
    width: 190,
    height: 16,
    material: 'metal',
    angle: 0.42,
  });
  const seg4 = createPlank(world, 815, gy - 185, {
    width: 190,
    height: 16,
    material: 'metal',
    angle: 0.78,
  });

  world.addJoint(new RevoluteJoint(seg1, seg2, { x: 350, y: gy - 240 }));
  world.addJoint(new RevoluteJoint(seg2, seg3, { x: 540, y: gy - 240 }));
  world.addJoint(new RevoluteJoint(seg3, seg4, { x: 725, y: gy - 240 }));

  const fallingPlank = createPlank(world, 560, gy - 120, {
    width: 130,
    height: 14,
    material: 'wood',
    angle: 0.5,
    vx: 60,
    vy: 120,
    angularVelocity: 1.6,
  });
  fallingPlank.motionTrail = [
    { x: 600, y: gy - 165 },
    { x: 625, y: gy - 190 },
    { x: 650, y: gy - 215 },
  ];
  fallingPlank.heatImpulse = 700;

  const fallingBlock = createBlock(world, 700, gy - 90, {
    size: 40,
    material: 'stone',
    vx: -40,
    vy: 90,
    angularVelocity: 2.2,
  });
  fallingBlock.motionTrail = [
    { x: 735, y: gy - 135 },
    { x: 755, y: gy - 165 },
  ];
  fallingBlock.heatImpulse = 820;

  const danglingPlank = createPlank(world, 640, gy - 320, {
    width: 90,
    height: 12,
    material: 'wood',
    angle: -0.9,
  });
  world.addJoint(new RopeJoint(seg3, danglingPlank, { x: 590, y: gy - 235 }, danglingPlank.position, { maxLength: 110 }));

  // Wrecking ball suspended by cable from crane boom
  const craneAnchor = new RigidBody({
    name: 'CraneAnchor',
    shapeType: 'circle',
    x: 260,
    y: 90,
    radius: 12,
    isStatic: true,
  });
  world.addBody(craneAnchor);

  // Heavy metal wrecking ball swinging into frame with high velocity
  const wreckingBall = createBall(world, 520, gy-280, { radius: 44, material: 'metal', density: 5.0, isWreckingBall: true, vx: 420, vy: 110 });
  wreckingBall.motionTrail = [
    { x: 520, y: (gy - 200) + 0.16 * (290 - gy), angle: 0.1 },
    { x: 470, y: (gy - 200) + 0.32 * (290 - gy), angle: 0.2 },
    { x: 421, y: (gy - 200) + 0.48 * (290 - gy), angle: 0.3 },
    { x: 372, y: (gy - 200) + 0.64 * (290 - gy), angle: 0.4 },
    { x: 322, y: (gy - 200) + 0.80 * (290 - gy), angle: 0.5 },
  ];

  // Rope joint connecting ball to crane anchor
  const rope = new RopeJoint(craneAnchor, wreckingBall, craneAnchor.position, wreckingBall.position, {
    maxLength: 420,
  });
  world.addJoint(rope);

  // Sparks and dust around the impact point
  const impactPoint = { x: 620, y: gy - 250 };
  for (let s = 0; s < 14; s++) {
    const angle = (s / 24) * Math.PI * 2 + 0.3;
    const speed = 70 + (s * 17) % 180;
    renderer.particles.emitSpark(
      impactPoint.x,
      impactPoint.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      '#ffd24d'
    );
    if (s % 7 === 0) {
      renderer.particles.emitDust(impactPoint.x + (s === 0 ? -110 : 90), impactPoint.y - 20, 'rgba(160, 110, 80, 0.35)');
    }
  }

  // Half-collapsed vehicle tipped against the tower's left base
  const wreckChassis = createBeam(world, 590, gy - 34, {
    width: 112,
    height: 10,
    material: 'metal',
    angle: 0.45,
  });
  wreckChassis.heatImpulse = 560;
  const wreckWheelL = createWheel(world, 548, gy - 16, { radius: 13 });
  const wreckWheelR = createWheel(world, 628, gy - 16, { radius: 13 });
  world.addJoint(new RevoluteJoint(wreckChassis, wreckWheelL, wreckWheelL.position));
  world.addJoint(new RevoluteJoint(wreckChassis, wreckWheelR, wreckWheelR.position));
  world.addJoint(
    new SpringJoint(
      wreckChassis,
      wreckWheelL,
      { x: 556, y: gy - 42 },
      wreckWheelL.position,
      { stiffness: 120, damping: 26 }
    )
  );

  // Armed bomb strapped to the break joint: detonated mid-collapse for the cover frame
  const bomb = createBomb(world, 604, gy - 238, { blastRadius: 150, blastImpulse: 24000, blastDamage: 220 });
  bomb.isArmed = true;

  // Settle 6 steps, detonate the bomb, then run 12 steps of blast debris
  for (let i = 0; i < 6; i++) {
    world.step(FIXED_TIMESTEP);
    renderer.particles.update(FIXED_TIMESTEP);
  }
  detonateBomb(world, bomb, renderer.particles, renderer.effects);
  renderer.effects.triggerExplosionFX({ x: 604, y: gy - 238 }, 96);
  for (let i = 0; i < 8; i++) {
    renderer.effects.update(FIXED_TIMESTEP);
  }
  for (let i = 0; i < 12; i++) {
    world.step(FIXED_TIMESTEP);
    renderer.particles.update(FIXED_TIMESTEP);
  }

  return {
    contractName: 'CRANE KILL',
    budgetLeft: 236,
    budgetCap: 300,
    contractGoal: 'Topple the crane tower to 80% wreck',
    contractProgress: 0.64,
    stressPercent: 74,
    stressView: true,
    slowMo: false,
    soundOn: true,
    fps: 60,
    timeScale: 1,
    gravity: 780,
    destructionPercent: 64,
    selectedMaterial: 6,
    showEndModal: false,
    hint: 'BUILD [B] · DETONATE [D] · MATERIALS [ / ] · ROTATE [Q/E]',
    selectedSlot: 0,
  };
}

export function stageBuildScene(world, renderer) {
  setupYardBoundaries(world, renderer.groundY);

  const gy = renderer.groundY;
  const cartX = 640;
  const cartY = gy - 95;

  // Big chassis spanning ~1/3 of the frame width (320px)
  const chassis = createBeam(world, cartX, cartY, {
    width: 320,
    height: 22,
    material: 'metal',
  });

  // Battery / engine block on top
  const engine = createBlock(world, cartX - 30, cartY - 30, {
    size: 38,
    material: 'metal',
  });
  world.addJoint(new RevoluteJoint(chassis, engine, engine.position));

  // Front wheel with visibly compressed spring
  const wheelL = createWheel(world, cartX - 110, gy - 28, { radius: 26 });
  world.addJoint(new RevoluteJoint(chassis, wheelL, wheelL.position));
  const springL = new SpringJoint(
    chassis,
    wheelL,
    { x: cartX - 110, y: cartY },
    wheelL.position,
    { stiffness: 300, damping: 20 }
  );
  world.addJoint(springL);

  // Rear wheel with spring
  const wheelR = createWheel(world, cartX + 110, gy - 28, { radius: 26 });
  world.addJoint(new RevoluteJoint(chassis, wheelR, wheelR.position));
  const springR = new SpringJoint(
    chassis,
    wheelR,
    { x: cartX + 110, y: cartY },
    wheelR.position,
    { stiffness: 300, damping: 20 }
  );
  world.addJoint(springR);

  // Loose part caught mid-fall above the build with motion trail and dust puff
  const loosePart = createPlank(world, cartX + 90, cartY - 170, {
    width: 85,
    height: 14,
    material: 'wood',
    angle: 0.28,
    vx: 35,
    vy: 100,
    angularVelocity: 1.8,
  });
  loosePart.motionTrail = [
    { x: cartX + 84, y: cartY - 190, angle: 0.2 },
    { x: cartX + 78, y: cartY - 210, angle: 0.1 },
  ];
  renderer.particles.emitDust(cartX + 90, cartY - 150, 'rgba(170, 120, 85, 0.5)');

  // Small crane alongside the cart, with a beam hanging over the chassis
  const craneMast = new RigidBody({
    name: 'CraneMast',
    shapeType: 'rectangle',
    x: cartX + 250,
    y: gy - 150,
    width: 18,
    height: 300,
    isStatic: true,
  });
  world.addBody(craneMast);
  const craneJib = new RigidBody({
    name: 'CraneJib',
    shapeType: 'rectangle',
    x: cartX + 145,
    y: gy - 301,
    width: 211,
    height: 14,
    angle: -0.086,
    isStatic: true,
  });
  world.addBody(craneJib);
  const hookedBeam = createBeam(world, cartX + 40, cartY - 140, {
    width: 110,
    height: 16,
    material: 'wood',
    vy: 40,
  });
  world.addJoint(
    new RopeJoint(craneJib, hookedBeam, { x: cartX + 40, y: gy - 292 }, hookedBeam.position, {
      maxLength: 175,
    })
  );

  // Extra loose plank falling in from the right
  const fallingPlank = createPlank(world, cartX + 190, cartY - 210, {
    width: 78,
    height: 12,
    material: 'wood',
    angle: -0.22,
    vx: -20,
    vy: 90,
    angularVelocity: -1.4,
  });
  fallingPlank.motionTrail = [
    { x: cartX + 198, y: cartY - 238, angle: -0.12 },
    { x: cartX + 205, y: cartY - 266, angle: -0.02 },
  ];

  for (let s = 0; s < 10; s++) {
    const angle = (s / 10) * Math.PI * 2;
    renderer.particles.emitSpark(
      cartX + 40,
      cartY - 40,
      Math.cos(angle) * (40 + s * 9),
      Math.sin(angle) * (40 + s * 9),
      s % 2 === 0 ? '#ffb338' : '#ff6a1a'
    );
  }

  // Step 2 steps
  for (let i = 0; i < 2; i++) {
    world.step(FIXED_TIMESTEP);
    renderer.particles.update(FIXED_TIMESTEP);
  }

  // Ghost preview following cursor, snapped to grid dot, with short label
  const ghost = {
    x: cartX + 170,
    y: cartY,
    shapeType: 'circle',
    radius: 26,
    angle: 0,
    label: 'WHEEL: R=26px, 0°',
  };

  return {
    contractName: 'CUSTOM RIG',
    budgetLeft: 187,
    budgetCap: 300,
    contractGoal: 'Load the beam onto the cart chassis',
    contractProgress: 0.42,
    stressPercent: 22,
    stressView: false,
    slowMo: false,
    soundOn: true,
    fps: 60,
    timeScale: 1,
    gravity: 780,
    destructionPercent: 0,
    showGrid: true,
    selectedMaterial: 6,
    hint: 'PLACE [CLICK] · ROTATE [Q/E] · SNAP [G] · UNDO [X]',
    selectedSlot: 2, // WHEEL
    ghostPreview: ghost,
    partsPlaced: 14,
    cashReward: 450,
  };
}

export function stageFlightScene(world, renderer) {
  setupYardBoundaries(world, renderer.groundY);

  const gy = renderer.groundY;

  // Jump launch ramp on the left (angled ramp polygon)
  const ramp = new RigidBody({
    name: 'LaunchRamp',
    shapeType: 'polygon',
    x: 270,
    y: gy - 45,
    isStatic: true,
    friction: 0.35,
    restitution: 0.1,
    vertices: [
      { x: -180, y: 45 },
      { x: 180, y: -45 },
      { x: 180, y: 45 },
    ],
  });
  world.addBody(ramp);

  // Finish platform on the right
  const finishPlatform = new RigidBody({
    name: 'FinishPlatform',
    shapeType: 'polygon',
    x: 1080,
    y: gy - 25,
    isStatic: true,
    friction: 0.7,
    vertices: [
      { x: -160, y: -25 },
      { x: 160, y: -25 },
      { x: 160, y: 25 },
      { x: -160, y: 25 },
    ],
  });
  world.addBody(finishPlatform);

  // High-speed airborne cart mid-flight over the gap
  const airX = 640;
  const airY = gy - 235;
  const flyVx = 490;
  const flyVy = -110;

  const chassis = createBeam(world, airX, airY, {
    width: 240,
    height: 28,
    material: 'metal',
    angle: -0.12,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 0.8,
  });

  const frontWheel = createWheel(world, airX + 78, airY + 52, {
    radius: 40,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 19.0,
  });
  world.addJoint(new RevoluteJoint(chassis, frontWheel, frontWheel.position));
  world.addJoint(new SpringJoint(chassis, frontWheel, { x: airX + 78, y: airY }, frontWheel.position));

  const rearWheel = createWheel(world, airX - 78, airY + 52, {
    radius: 40,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 18.5,
  });
  world.addJoint(new RevoluteJoint(chassis, rearWheel, rearWheel.position));
  world.addJoint(new SpringJoint(chassis, rearWheel, { x: airX - 78, y: airY }, rearWheel.position));
  const rollbar = createBeam(world, airX, airY - 44, {
    width: 200,
    height: 14,
    material: 'metal',
    angle: -0.12,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 0.8,
  });
  world.addJoint(new RevoluteJoint(rollbar, chassis, { x: airX - 88, y: airY - 30 }));
  world.addJoint(new RevoluteJoint(rollbar, chassis, { x: airX + 88, y: airY - 30 }));

  // Populate motion trail streaks
  for (let t = 1; t <= 8; t++) {
    const lagX = airX - flyVx * (t * 0.024);
    const lagY = airY - flyVy * (t * 0.024);
    chassis.motionTrail.push({ x: lagX, y: lagY, angle: -0.16 - t * 0.03 });
    frontWheel.motionTrail.push({ x: lagX + 78, y: lagY + 52, angle: frontWheel.angle });
    rearWheel.motionTrail.push({ x: lagX - 78, y: lagY + 52, angle: rearWheel.angle });
  }

  // Takeoff dust at the ramp lip keeps the launch readable
  renderer.particles.emitDust(270, gy - 30, 'rgba(150, 120, 95, 0.5)');
  renderer.particles.emitDust(310, gy - 40, 'rgba(150, 120, 95, 0.4)');

  // Step 8 steps
  for (let i = 0; i < 8; i++) {
    world.step(FIXED_TIMESTEP);
  }

  return {
    contractName: 'JUNKYARD JUMP',
    budgetLeft: 264,
    budgetCap: 300,
    contractGoal: 'Clear the ramp gap at speed',
    contractProgress: 0.85,
    stressPercent: 31,
    stressView: false,
    slowMo: true,
    soundOn: true,
    fps: 60,
    timeScale: 0.25,
    gravity: 780,
    destructionPercent: 35,
    toastMessage: 'AIR TIME +250',
    showFinishFlag: true,
    flagX: 1040,
    flagY: gy - 50,
    selectedMaterial: 2,
    hint: 'DRIVE [A/D] · AIR CONTROL [Q/E] · SLOW-MO [S]',
    selectedSlot: 3,
  };
}

export function stageEndScene(world, renderer) {
  setupYardBoundaries(world, renderer.groundY);

  const gy = renderer.groundY;
  const towerBaseX = 640;

  // Build a tower and drop heavy anvil/bomb to produce complete wreckage
  for (let lvl = 0; lvl < 6; lvl++) {
    const y = gy - 20 - lvl * 42;
    createBlock(world, towerBaseX - 35, y, { size: 38, material: 'stone', vx: (lvl % 2 === 0 ? 80 : -70) });
    createBlock(world, towerBaseX + 35, y, { size: 38, material: 'stone', vx: (lvl % 2 === 0 ? -60 : 75) });
    createPlank(world, towerBaseX, y - 20, { width: 120, height: 14, material: 'wood', angle: 0.1 });
  }

  // Heavy anvil dropped on top
  const anvil = createBlock(world, towerBaseX + 15, gy - 290, {
    size: 48,
    material: 'metal',
    vy: 520,
    vx: -30,
  });

  // Wrecking ball resting in rubble
  createBall(world, towerBaseX - 160, gy - 28, {
    radius: 32,
    material: 'metal',
    isWreckingBall: true,
  });

  // Step simulation 75 steps to let the wreckage completely tumble, shatter and settle
  for (let i = 0; i < 75; i++) {
    world.step(FIXED_TIMESTEP);
    renderer.particles.update(FIXED_TIMESTEP);
  }

  // Debris still flying keeps the result frame in motion
  const debrisA = createBlock(world, 520, gy - 130, { size: 26, material: 'stone', vx: 190, vy: -230, angularVelocity: 3.1 });
  debrisA.motionTrail = [{ x: 500, y: gy - 96 }, { x: 482, y: gy - 62 }];
  debrisA.heatImpulse = 720;
  const debrisB = createPlank(world, 720, gy - 150, { width: 44, height: 10, material: 'wood', angle: 0.9, vx: -160, vy: -200, angularVelocity: -2.6 });
  debrisB.motionTrail = [{ x: 742, y: gy - 116 }, { x: 762, y: gy - 84 }];
  debrisB.heatImpulse = 660;
  const debrisC = createBlock(world, 610, gy - 170, { size: 20, material: 'brick', vx: 60, vy: -160, angularVelocity: 2.2 });
  debrisC.heatImpulse = 600;
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2;
    renderer.particles.emitSpark(towerBaseX, gy - 24, Math.cos(a) * 150, Math.sin(a) * 100 - 70, '#ffd24d');
  }

  // Emit confetti over the cleared contract
  renderer.particles.emitConfetti(640, 260, 28);

  return {
    contractName: 'CRANE KILL',
    budgetLeft: 236,
    budgetCap: 300,
    contractGoal: 'Contract cleared - salvage paid',
    contractProgress: 1.0,
    stressPercent: 92,
    stressView: false,
    slowMo: false,
    soundOn: true,
    fps: 60,
    timeScale: 1,
    gravity: 780,
    destructionPercent: 92,
    cashReward: 450,
    showEndModal: true,
    selectedMaterial: 3,
    selectedSlot: 5,
    elapsedSec: '14.2s',
    partsDestroyed: 24,
    flavourLine: 'Scrap yield optimized. Clean sweep.',
  };
}

// ---------------------------------------------------------------- Main Entry & Runner

function main() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');

  const params = new URLSearchParams(window.location.search);
  const shotParam = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 42817;

  const world = new PhysicsWorld(seed);
  const renderer = new WreckyardRenderer(canvas);

  // Hook world impacts to damage & particles
  world.onImpact = (bodyA, bodyB, point, impulse) => {
    bodyA.heatImpulse = Math.max(bodyA.heatImpulse || 0, impulse);
    bodyB.heatImpulse = Math.max(bodyB.heatImpulse || 0, impulse);
    checkDamageAndShatter(world, bodyA, impulse, point, renderer.particles);
    checkDamageAndShatter(world, bodyB, impulse, point, renderer.particles);
    if (impulse > 100) {
      renderer.effects.addTrauma(Math.min(0.6, impulse * 0.002));
    }
    if (impulse > 100) playImpact(Math.min(1, impulse / 900));
  };

  // Check if a staged screenshot was requested
  if (shotParam) {
    const shotName = shotParam.toLowerCase();
    let hudState = null;

    if (shotName === 'wreck' || shotName === 'start') {
      hudState = stageWreckScene(world, renderer);
    } else if (shotName === 'build') {
      hudState = stageBuildScene(world, renderer);
    } else if (shotName === 'flight' || shotName === 'play') {
      hudState = stageFlightScene(world, renderer);
    } else if (shotName === 'end') {
      hudState = stageEndScene(world, renderer);
    } else {
      // Default fallback
      hudState = stageWreckScene(world, renderer);
    }

    if (statusEl) {
      statusEl.textContent = `Wreckyard staged scene: ${shotName}.`;
    }

    // Freeze physics, paint continuously, signal shot ready after 2 painted frames
    let paintedCount = 0;
    function renderLoop() {
      // Simulation is frozen for screenshots: bodies stop moving, renderer keeps painting
      renderer.render(world, hudState);
      paintedCount++;
      if (paintedCount === 2) {
        window.__shotReady = true;
      }
      requestAnimationFrame(renderLoop);
    }
    requestAnimationFrame(renderLoop);
    return;
  }

  // ---------------------------------------------------------------- Interactive Sandbox Mode
  // If no ?shot= is provided, run full interactive junkyard sandbox
  setupYardBoundaries(world, renderer.groundY);
  const defaultHud = stageWreckScene(world, renderer);

  let lastTime = performance.now();
  let currentMode = 'wreck'; // 'wreck' or 'build'
  let selectedTool = 'beam';
  const tools = ['beam', 'plank', 'block', 'wheel', 'ball', 'bomb', 'spring', 'rope'];
  let toolIndex = 0;
  let materialIndex = 0;
  let ghostAngle = 0;
  let snapOn = true;
  const placedBodies = [];

  const mouse = { x: 0, y: 0, isDown: false, downBody: null };

  function removeBody(body) {
    const idx = world.bodies.indexOf(body);
    if (idx !== -1) world.bodies.splice(idx, 1);
  }

  function takeLastPlacedBody() {
    while (placedBodies.length > 0) {
      const body = placedBodies.pop();
      if (!body || body.isStatic || body.isBoundary) continue;
      if (world.bodies.indexOf(body) !== -1) return body;
    }
    return null;
  }

  function getCanvasWorldPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const clientX = (evt.clientX - rect.left) * dpr;
    const clientY = (evt.clientY - rect.top) * dpr;
    return {
      x: (clientX - renderer.screenOffsetX) / renderer.screenScale,
      y: (clientY - renderer.screenOffsetY) / renderer.screenScale,
    };
  }

  window.addEventListener('pointerdown', (e) => {
    initAudio();
    const pt = getCanvasWorldPoint(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouse.isDown = true;

    // Find clicked body
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.isStatic) continue;
      if (pt.x >= b.aabb.minX && pt.x <= b.aabb.maxX && pt.y >= b.aabb.minY && pt.y <= b.aabb.maxY) {
        mouse.downBody = b;
        b.wake();
        break;
      }
    }

    // In build mode: spawn selected part if empty space
    if (!mouse.downBody && currentMode === 'build') {
      const t = tools[toolIndex];
      const sx = snapOn ? Math.round(pt.x / 20) * 20 : pt.x;
      const sy = snapOn ? Math.round(pt.y / 20) * 20 : pt.y;
      let spawned = null;
    if (t === 'beam') spawned = createBeam(world, sx, sy, { angle: ghostAngle, material: MATERIAL_KEYS[materialIndex] });
    else if (t === 'plank') spawned = createPlank(world, sx, sy, { angle: ghostAngle, material: MATERIAL_KEYS[materialIndex] });
    else if (t === 'block') spawned = createBlock(world, sx, sy, { angle: ghostAngle, material: MATERIAL_KEYS[materialIndex] });
      else if (t === 'wheel') spawned = createWheel(world, sx, sy);
    else if (t === 'ball') spawned = createBall(world, sx, sy);
      else if (t === 'bomb') spawned = createBomb(world, sx, sy);
      if (spawned) placedBodies.push(spawned);
    }
  });

  window.addEventListener('pointermove', (e) => {
    const pt = getCanvasWorldPoint(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
  });

  window.addEventListener('pointerup', () => {
    mouse.isDown = false;
    mouse.downBody = null;
  });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (currentMode !== 'build') return;
    const pt = getCanvasWorldPoint(e);
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.isStatic || b.isBoundary) continue;
      if (pt.x >= b.aabb.minX && pt.x <= b.aabb.maxX && pt.y >= b.aabb.minY && pt.y <= b.aabb.maxY) {
        removeBody(b);
        break;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'b' || e.key === 'B') {
      currentMode = currentMode === 'wreck' ? 'build' : 'wreck';
      defaultHud.mode = currentMode;
      defaultHud.showGrid = currentMode === 'build';
    } else if (e.key === 'r' || e.key === 'R') {
      world.bodies.length = 0;
      world.joints.length = 0;
      renderer.particles.clear();
      setupYardBoundaries(world, renderer.groundY);
      stageWreckScene(world, renderer);
    } else if (e.key === 'd' || e.key === 'D') {
      // Detonate armed bombs
      for (let i = world.bodies.length - 1; i >= 0; i--) {
        const b = world.bodies[i];
        if (b.partKind === 'bomb') {
          detonateBomb(world, b, renderer.particles, renderer.effects);
          playExplosion();
        }
      }
    } else if (e.key >= '1' && e.key <= '7') {
      toolIndex = Number.parseInt(e.key, 10) - 1;
      defaultHud.selectedToolIndex = toolIndex;
      playUiClick();
    } else if (e.key === 'm' || e.key === 'M') {
      setSoundOn(!isSoundOn());
    } else if (e.key === 'q' || e.key === 'Q') {
      ghostAngle -= Math.PI / 12;
    } else if (e.key === 'e' || e.key === 'E') {
      ghostAngle += Math.PI / 12;
    } else if (e.key === 'g' || e.key === 'G') {
      snapOn = !snapOn;
    } else if (e.key === 'x' || e.key === 'X') {
      const body = takeLastPlacedBody();
      if (body) removeBody(body);
    } else if (e.key === '[') {
      materialIndex = (materialIndex + MATERIAL_KEYS.length - 1) % MATERIAL_KEYS.length;
      defaultHud.selectedMaterial = materialIndex;
    } else if (e.key === ']') {
      materialIndex = (materialIndex + 1) % MATERIAL_KEYS.length;
      defaultHud.selectedMaterial = materialIndex;
    }
  });

  function gameLoop(now) {
    const dt = Math.min((now - lastTime) * 0.001, 0.1);
    lastTime = now;
    renderer.ghostPreview = currentMode === 'build' ? { x: mouse.x, y: mouse.y, angle: ghostAngle, kind: tools[toolIndex], snap: snapOn } : null;

    // Mouse spring pull
    if (mouse.isDown && mouse.downBody) {
      const b = mouse.downBody;
      const dx = mouse.x - b.position.x;
      const dy = mouse.y - b.position.y;
      b.velocity.x += dx * 10 * dt;
      b.velocity.y += dy * 10 * dt;
    }

    world.update(dt);
    renderer.particles.update(dt);
    renderer.effects.update(dt);

    // Fuse countdown for bombs
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.partKind === 'bomb' && b.isArmed) {
        b.fuse -= dt;
        if (b.fuse <= 0) {
          detonateBomb(world, b, renderer.particles, renderer.effects);
          playExplosion();
        }
      }
    }

    renderer.render(world, defaultHud);
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
}

// Boot when script runs
if (typeof window !== 'undefined') {
  main();
}
