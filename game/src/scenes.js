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

  // Build a tall industrial scrap tower
  const towerBaseX = 720;
  const gy = renderer.groundY;

  // Level 1: 3 stone blocks
  createBlock(world, towerBaseX - 44, gy - 22, { size: 42, material: 'stone' });
  createBlock(world, towerBaseX, gy - 22, { size: 42, material: 'stone' });
  createBlock(world, towerBaseX + 44, gy - 22, { size: 42, material: 'stone' });

  // Level 2: Wood plank crossbar
  createPlank(world, towerBaseX, gy - 51, { width: 140, height: 16, material: 'wood' });

  // Level 3: 2 metal blocks
  createBlock(world, towerBaseX - 30, gy - 80, { size: 42, material: 'metal' });
  createBlock(world, towerBaseX + 30, gy - 80, { size: 42, material: 'metal' });

  // Level 4: Heavy steel beam
  const towerSteelBeam = createBeam(world, towerBaseX, gy - 111, { width: 160, height: 20, material: 'metal' });
  towerSteelBeam.heatImpulse = 820;

  // Level 5: 3 stone blocks
  createBlock(world, towerBaseX - 40, gy - 142, { size: 40, material: 'stone' });
  createBlock(world, towerBaseX, gy - 142, { size: 40, material: 'stone' });
  createBlock(world, towerBaseX + 40, gy - 142, { size: 40, material: 'stone' });

  // Level 6: Wood plank
  createPlank(world, towerBaseX, gy - 171, { width: 130, height: 16, material: 'wood' });

  // Level 7 (top third - tipping): 2 stone blocks
  const tipBlock1 = createBlock(world, towerBaseX - 22, gy - 200, {
    size: 40,
    material: 'stone',
    vx: 130,
    vy: -60,
    angularVelocity: 3.5,
  });
  tipBlock1.health = 25; // Damaged, showing cracks

  const tipBlock2 = createBlock(world, towerBaseX + 26, gy - 200, {
    size: 40,
    material: 'stone',
    vx: 170,
    vy: -80,
    angularVelocity: 4.8,
  });
  tipBlock2.health = 18;

  // Level 8: Metal beam tipping
  const tippingTowerBeam = createBeam(world, towerBaseX + 10, gy - 231, {
    width: 140,
    height: 18,
    material: 'metal',
    angle: 0.18,
    vx: 150,
    vy: -50,
    angularVelocity: 2.8,
  });
  tippingTowerBeam.heatImpulse = 820;

  // Level 9: Top chunks flying in flight
  const chunk1 = createBlock(world, towerBaseX - 10, gy - 265, {
    size: 34,
    material: 'stone',
    vx: 220,
    vy: -130,
    angularVelocity: -6.2,
  });
  chunk1.health = 15;

  const chunk2 = createPlank(world, towerBaseX + 35, gy - 275, {
    width: 80,
    height: 14,
    material: 'wood',
    angle: -0.35,
    vx: 260,
    vy: -110,
    angularVelocity: 5.5,
  });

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
  const wreckingBall = createBall(world, 570, gy - 200, {
    radius: 44,
    material: 'metal',
    density: 5.0,
    isWreckingBall: true,
    vx: 430,
    vy: 70,
  });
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
  const impactPoint = { x: 615, y: gy - 200 };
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
    if (s % 3 === 0) {
      renderer.particles.emitDust(impactPoint.x, impactPoint.y, 'rgba(160, 110, 80, 0.45)');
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

  // Pre-step physics an exact fixed number of steps (14 steps)
  const stepsToRun = 14;
  for (let i = 0; i < stepsToRun; i++) {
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
  const airY = gy - 250;
  const flyVx = 490;
  const flyVy = -110;

  const chassis = createBeam(world, airX, airY, {
    width: 150,
    height: 18,
    material: 'metal',
    angle: -0.16,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 0.8,
  });

  const frontWheel = createWheel(world, airX + 54, airY + 28, {
    radius: 26,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 19.0,
  });
  world.addJoint(new RevoluteJoint(chassis, frontWheel, frontWheel.position));
  world.addJoint(new SpringJoint(chassis, frontWheel, { x: airX + 54, y: airY }, frontWheel.position));

  const rearWheel = createWheel(world, airX - 54, airY + 28, {
    radius: 26,
    vx: flyVx,
    vy: flyVy,
    angularVelocity: 18.5,
  });
  world.addJoint(new RevoluteJoint(chassis, rearWheel, rearWheel.position));
  world.addJoint(new SpringJoint(chassis, rearWheel, { x: airX - 54, y: airY }, rearWheel.position));

  // Populate motion trail streaks
  for (let t = 1; t <= 4; t++) {
    const lagX = airX - flyVx * (t * 0.024);
    const lagY = airY - flyVy * (t * 0.024);
    chassis.motionTrail.push({ x: lagX, y: lagY, angle: -0.16 - t * 0.03 });
    frontWheel.motionTrail.push({ x: lagX + 54, y: lagY + 28, angle: frontWheel.angle });
    rearWheel.motionTrail.push({ x: lagX - 54, y: lagY + 28, angle: rearWheel.angle });
  }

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
  const tools = ['beam', 'plank', 'block', 'wheel', 'bomb', 'spring', 'rope'];
  let toolIndex = 0;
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
      if (t === 'beam') spawned = createBeam(world, sx, sy, { angle: ghostAngle });
      else if (t === 'plank') spawned = createPlank(world, sx, sy, { angle: ghostAngle });
      else if (t === 'block') spawned = createBlock(world, sx, sy, { angle: ghostAngle });
      else if (t === 'wheel') spawned = createWheel(world, sx, sy);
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
