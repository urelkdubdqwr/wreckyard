// render.js - Renderer, Visual Effects, and Particle System for WRECKYARD.
// Strict draw order: sky, parallax, ground, joints, bodies, particles, effects.
// Junkyard dusk flat-vector palette: rust, teal, ochre, near-black ground.
// Skylines: two parallax layers with crane and fence silhouettes.
// Materials: colour + procedural texture (wood grain, stone speckle, metal rivets, rubber stipple).
// Overlays: cracks on damaged bodies, spring coils, sagging ropes, motion streaks, screen shake.

import { MATERIALS } from './parts.js';
import { DeterministicRandom } from './engine.js';

// ---------------------------------------------------------------- Junkyard Dusk Palette

export const PALETTE = {
  skyTop: '#131922',       // Dusk navy
  skyMid: '#383540',       // Twilight plum
  skyHorizon: '#8c4526',   // Rust dusk
  skyGlow: '#c27137',      // Warm ochre dusk glow
  skylineBack: '#1d2630',  // Far silhouettes (factories, towers)
  skylineFront: '#11151b', // Near silhouettes (cranes, scrap, chain link)
  groundBase: '#0c0e12',   // Near-black scrap yard earth
  groundTrim: '#1c232c',   // Scrap metal verge
  groundStripe: '#934d28', // Rust hazard ochre stripe
  rust: '#9e4624',
  teal: '#316977',
  tealBright: '#4aa0b5',
  ochre: '#d6852f',
  ochreBright: '#f0a646',
  white: '#f4f6f8',
  darkOverlay: 'rgba(10, 13, 17, 0.88)',
};

// ---------------------------------------------------------------- Particle System

export class ParticleSystem {
  constructor(random = null) {
    this.random = random || new DeterministicRandom(987654321);
    this.particles = [];
    this.maxParticles = 500;
  }

  clear() {
    this.particles.length = 0;
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.angularVelocity * dt;

      // Apply drag & gravity per type
      if (p.type === 'spark') {
        p.vy += 450 * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      } else if (p.type === 'dust' || p.type === 'smoke') {
        p.vy -= 18 * dt; // Slow buoyant rise
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.size += p.growth * dt;
      } else if (p.type === 'debris') {
        p.vy += 700 * dt;
        p.vx *= 0.99;
      } else if (p.type === 'confetti') {
        p.vy += 120 * dt;
        p.vx += Math.sin(p.life * 6) * 40 * dt;
      }
    }
  }

  emitSpark(x, y, vx, vy, color = '#f0a646') {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({
      type: 'spark',
      x,
      y,
      vx,
      vy,
      angle: 0,
      angularVelocity: 0,
      size: 2.5 + this.random.nextFloat() * 2,
      color,
      life: 0,
      maxLife: 0.35 + this.random.nextFloat() * 0.3,
    });
  }

  emitDust(x, y, color = 'rgba(140, 120, 100, 0.4)') {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({
      type: 'dust',
      x: x + (this.random.nextFloat() - 0.5) * 16,
      y: y + (this.random.nextFloat() - 0.5) * 16,
      vx: (this.random.nextFloat() - 0.5) * 40,
      vy: (this.random.nextFloat() - 0.5) * 40 - 10,
      angle: this.random.nextFloat() * Math.PI * 2,
      angularVelocity: (this.random.nextFloat() - 0.5) * 2,
      size: 6 + this.random.nextFloat() * 6,
      growth: 14,
      color,
      life: 0,
      maxLife: 0.6 + this.random.nextFloat() * 0.4,
    });
  }

  emitSmoke(x, y, color = 'rgba(40, 44, 50, 0.6)') {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({
      type: 'smoke',
      x: x + (this.random.nextFloat() - 0.5) * 20,
      y: y + (this.random.nextFloat() - 0.5) * 20,
      vx: (this.random.nextFloat() - 0.5) * 60,
      vy: -30 - this.random.nextFloat() * 50,
      angle: this.random.nextFloat() * Math.PI * 2,
      angularVelocity: (this.random.nextFloat() - 0.5) * 1.5,
      size: 12 + this.random.nextFloat() * 12,
      growth: 24,
      color,
      life: 0,
      maxLife: 0.9 + this.random.nextFloat() * 0.6,
    });
  }

  emitImpact(contactPoint, impulse, dustColor) {
    const count = Math.min(16, Math.max(4, Math.floor(impulse * 0.1)));
    for (let i = 0; i < count; i++) {
      const angle = this.random.nextFloat() * Math.PI * 2;
      const speed = 40 + this.random.nextFloat() * impulse * 3;
      this.emitSpark(contactPoint.x, contactPoint.y, Math.cos(angle) * speed, Math.sin(angle) * speed);
      if (i % 2 === 0) {
        this.emitDust(contactPoint.x, contactPoint.y, dustColor || 'rgba(150, 110, 80, 0.4)');
      }
    }
  }

  emitShatter(body, material) {
    const count = 14;
    const pos = body.position;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + this.random.nextFloat() * 0.4;
      const speed = 60 + this.random.nextFloat() * 220;
      this.particles.push({
        type: 'debris',
        x: pos.x + (this.random.nextFloat() - 0.5) * 20,
        y: pos.y + (this.random.nextFloat() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        angle: this.random.nextFloat() * Math.PI * 2,
        angularVelocity: (this.random.nextFloat() - 0.5) * 14,
        size: 5 + this.random.nextFloat() * 8,
        color: material.color || PALETTE.rust,
        edgeColor: material.edgeColor || '#222',
        life: 0,
        maxLife: 1.2 + this.random.nextFloat() * 0.8,
      });
      this.emitDust(pos.x, pos.y, material.dustColor);
      this.emitSpark(pos.x, pos.y, Math.cos(angle) * speed * 1.5, Math.sin(angle) * speed * 1.5);
    }
  }

  emitExplosion(center, radius = 240) {
    // Blast smoke, sparks, and flame shards
    for (let i = 0; i < 35; i++) {
      const angle = this.random.nextFloat() * Math.PI * 2;
      const dist = this.random.nextFloat() * (radius * 0.6);
      const speed = 120 + this.random.nextFloat() * 400;
      this.emitSpark(center.x, center.y, Math.cos(angle) * speed, Math.sin(angle) * speed, i % 2 === 0 ? '#ffcf40' : '#ff6a20');
      this.emitSmoke(center.x + Math.cos(angle) * dist, center.y + Math.sin(angle) * dist);
      this.emitDust(center.x + Math.cos(angle) * dist, center.y + Math.sin(angle) * dist);
    }
  }

  emitConfetti(x, y, count = 50) {
    const colors = [PALETTE.ochreBright, PALETTE.tealBright, '#ff5e4d', '#ffde59', '#38b6ff'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        type: 'confetti',
        x: x + (this.random.nextFloat() - 0.5) * 300,
        y: y + (this.random.nextFloat() - 0.5) * 80,
        vx: (this.random.nextFloat() - 0.5) * 160,
        vy: -100 - this.random.nextFloat() * 180,
        angle: this.random.nextFloat() * Math.PI * 2,
        angularVelocity: (this.random.nextFloat() - 0.5) * 10,
        size: 7 + this.random.nextFloat() * 6,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 2.2 + this.random.nextFloat() * 1.2,
      });
    }
  }

  draw(ctx) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const progress = p.life / p.maxLife;
      const alpha = Math.max(0, 1 - progress);

      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.type === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'dust' || p.type === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'debris') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.edgeColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.8);
        ctx.fill();
        ctx.stroke();
      } else if (p.type === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.25, p.size, p.size * 0.5);
      }

      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- Screen Shake & Flash FX

export class VisualEffects {
  constructor() {
    this.trauma = 0;
    this.flashAlpha = 0;
    this.shockwaves = [];
  }

  addTrauma(amount) {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  triggerExplosionFX(center, radius = 240) {
    this.addTrauma(0.8);
    this.flashAlpha = 0.85;
    this.shockwaves.push({
      x: center.x,
      y: center.y,
      radius: 10,
      maxRadius: radius * 1.3,
      alpha: 1.0,
      speed: 750,
    });
  }

  update(dt) {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 4.5);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.alpha = Math.max(0, 1 - sw.radius / sw.maxRadius);
      if (sw.radius >= sw.maxRadius) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  getShakeOffset(time) {
    if (this.trauma <= 0) return { x: 0, y: 0 };
    const shake = this.trauma * this.trauma * 22; // Quadratic shake curve
    return {
      x: Math.sin(time * 45) * shake,
      y: Math.cos(time * 52) * shake,
    };
  }

  drawShockwaves(ctx) {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(240, 166, 70, ${sw.alpha * 0.7})`;
      ctx.lineWidth = Math.max(1, 8 * sw.alpha);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFlash(ctx, width, height) {
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 235, 190, ${this.flashAlpha * 0.45})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- Wreckyard Renderer

export class WreckyardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = new ParticleSystem();
    this.effects = new VisualEffects();

    this.viewportWidth = 1280;
    this.viewportHeight = 720;
    this.groundY = 600;
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.screenScale = 1;
    this.screenOffsetX = 0;
    this.screenOffsetY = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    this.canvas.width = w;
    this.canvas.height = h;

    this.screenScale = Math.min(w / this.viewportWidth, h / this.viewportHeight);
    this.screenOffsetX = (w - this.viewportWidth * this.screenScale) * 0.5;
    this.screenOffsetY = (h - this.viewportHeight * this.screenScale) * 0.5;
  }

  // 1. SKY GRADIENT
  drawSky(ctx, width, height) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, PALETTE.skyTop);
    grad.addColorStop(0.42, PALETTE.skyMid);
    grad.addColorStop(0.78, PALETTE.skyHorizon);
    grad.addColorStop(1.0, PALETTE.skyGlow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. PARALLAX SKYLINE (Two layers)
  drawParallaxSkyline(ctx, width, height) {
    const camX = this.camera.x;
    const baseGround = this.groundY;

    // Layer 1: Distant factories and transmission towers (slower parallax)
    ctx.save();
    ctx.fillStyle = PALETTE.skylineBack;
    const off1 = -(camX * 0.12) % 400;
    ctx.beginPath();
    for (let x = -400 + off1; x < width + 400; x += 360) {
      // Factory roofs
      ctx.rect(x + 20, baseGround - 170, 70, 170);
      ctx.rect(x + 100, baseGround - 220, 90, 220);
      // Smokestack
      ctx.rect(x + 140, baseGround - 300, 14, 300);
      // Lattice tower triangle silhouette
      ctx.moveTo(x + 240, baseGround);
      ctx.lineTo(x + 265, baseGround - 280);
      ctx.lineTo(x + 290, baseGround);
      ctx.closePath();
      // Distant gantry crane truss
      ctx.rect(x + 305, baseGround - 240, 50, 16);
      ctx.rect(x + 315, baseGround - 240, 12, 240);
    }
    ctx.fill();
    ctx.restore();

    // Layer 2: Near junkyard skyline (cranes, chain-link fence, scrap piles)
    ctx.save();
    ctx.fillStyle = PALETTE.skylineFront;
    const off2 = -(camX * 0.32) % 500;
    ctx.beginPath();
    for (let x = -500 + off2; x < width + 500; x += 480) {
      // Big lattice crane boom
      ctx.moveTo(x + 60, baseGround);
      ctx.lineTo(x + 120, baseGround - 340);
      ctx.lineTo(x + 138, baseGround - 340);
      ctx.lineTo(x + 95, baseGround);
      ctx.closePath();

      // Horizontal jib
      ctx.rect(x + 10, baseGround - 342, 220, 14);
      // Hanging cable silhouette
      ctx.rect(x + 190, baseGround - 340, 2, 120);
      // Scrap pile mound
      ctx.arc(x + 340, baseGround + 30, 90, Math.PI, Math.PI * 2);
    }
    ctx.fill();

    // Chain-link fence silhouettes along the perimeter
    ctx.strokeStyle = '#182029';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -500 + off2; x < width + 500; x += 60) {
      // Fence posts
      ctx.moveTo(x, baseGround);
      ctx.lineTo(x, baseGround - 48);
      // Angled barbed wire arm
      ctx.lineTo(x - 8, baseGround - 58);
    }
    // Top rails
    ctx.moveTo(-500 + off2, baseGround - 46);
    ctx.lineTo(width + 500, baseGround - 46);
    ctx.moveTo(-500 + off2, baseGround - 56);
    ctx.lineTo(width + 500, baseGround - 56);
    ctx.stroke();

    ctx.restore();
  }

  // 3. GROUND
  drawGround(ctx, width, height) {
    const gy = this.groundY;
    // Ground earth
    ctx.fillStyle = PALETTE.groundBase;
    ctx.fillRect(0, gy, width, height - gy);

    // Scrap yard steel trim verge
    ctx.fillStyle = PALETTE.groundTrim;
    ctx.fillRect(0, gy, width, 12);

    // Industrial hazard warning stripes on curb
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gy, width, 10);
    ctx.clip();
    ctx.fillStyle = PALETTE.groundStripe;
    for (let x = -20; x < width + 40; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, gy + 10);
      ctx.lineTo(x + 14, gy);
      ctx.lineTo(x + 24, gy);
      ctx.lineTo(x + 10, gy + 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. JOINTS
  drawJoints(ctx, joints) {
    for (let i = 0; i < joints.length; i++) {
      const joint = joints[i];

      if (joint.type === 'spring') {
        const { pA, pB, length } = joint.getWorldPoints();
        ctx.save();
        ctx.strokeStyle = PALETTE.ochreBright;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Draw spring coil between pA and pB
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const angle = Math.atan2(dy, dx);
        const coils = joint.coils || 7;
        const coilWidth = joint.coilWidth || 12;

        ctx.translate(pA.x, pA.y);
        ctx.rotate(angle);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        const lead = 14;
        ctx.lineTo(lead, 0);

        const activeLen = Math.max(10, length - lead * 2);
        const step = activeLen / (coils * 2);
        for (let j = 0; j < coils * 2; j++) {
          const cx = lead + (j + 0.5) * step;
          const cy = (j % 2 === 0 ? 1 : -1) * coilWidth;
          ctx.lineTo(cx, cy);
        }
        ctx.lineTo(length - lead, 0);
        ctx.lineTo(length, 0);
        ctx.stroke();

        // Eyelets
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.arc(length, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (joint.type === 'rope') {
        const { pA, pB, length, maxLength, isTaut } = joint.getWorldPoints();
        ctx.save();
        ctx.strokeStyle = isTaut ? PALETTE.ochre : '#6f7882';
        ctx.lineWidth = isTaut ? 3.0 : 2.5;

        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        if (isTaut || length >= maxLength * 0.95) {
          ctx.lineTo(pB.x, pB.y);
        } else {
          // Sagging catenary approximation
          const midX = (pA.x + pB.x) * 0.5;
          const sag = Math.min(60, (maxLength - length) * 0.6);
          const midY = (pA.y + pB.y) * 0.5 + sag;
          ctx.quadraticCurveTo(midX, midY, pB.x, pB.y);
        }
        ctx.stroke();

        // Cable anchor bolts
        ctx.fillStyle = '#1c2229';
        ctx.beginPath();
        ctx.arc(pA.x, pA.y, 4, 0, Math.PI * 2);
        ctx.arc(pB.x, pB.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (joint.type === 'revolute') {
        const pts = joint.getWorldPoints();
        ctx.save();
        ctx.fillStyle = '#151b22';
        ctx.strokeStyle = PALETTE.tealBright;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pts.pA.x, pts.pA.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Pin bolt
        ctx.fillStyle = PALETTE.white;
        ctx.beginPath();
        ctx.arc(pts.pA.x, pts.pA.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (joint.type === 'weld') {
        const pts = joint.getWorldPoints();
        ctx.save();
        ctx.fillStyle = PALETTE.rust;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pts.pA.x, pts.pA.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 5. BODIES (with materials and procedural textures)
  drawBodies(ctx, bodies) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.destroyed) continue;

      // Draw motion streaks for fast bodies
      if (b.motionTrail && b.motionTrail.length > 1) {
        this.drawMotionStreak(ctx, b);
      }

      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);

      const mat = MATERIALS[b.materialKey] || MATERIALS.metal;
      ctx.fillStyle = mat.color;
      ctx.strokeStyle = mat.edgeColor;
      ctx.lineWidth = 2.2;

      if (b.shapeType === 'circle') {
        this.drawCircleBody(ctx, b, mat);
      } else {
        this.drawPolygonBody(ctx, b, mat);
      }

      // Draw crack overlay if body is damaged
      if (b.health < b.maxHealth && b.maxHealth > 0) {
        this.drawCracks(ctx, b);
      }

      ctx.restore();
    }
  }

  drawMotionStreak(ctx, body) {
    ctx.save();
    const trail = body.motionTrail;
    const mat = MATERIALS[body.materialKey] || MATERIALS.metal;

    for (let t = 0; t < trail.length; t++) {
      const alpha = (1 - (t + 1) / (trail.length + 1)) * 0.35;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(trail[t].x, trail[t].y);
      ctx.rotate(trail[t].angle);
      ctx.fillStyle = mat.color;

      if (body.shapeType === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        const verts = body.localVertices;
        for (let v = 0; v < verts.length; v++) {
          if (v === 0) ctx.moveTo(verts[v].x, verts[v].y);
          else ctx.lineTo(verts[v].x, verts[v].y);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawCircleBody(ctx, b, mat) {
    const r = b.radius;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (b.partKind === 'wheel') {
      // Rubber tire stipple tread notches
      ctx.save();
      ctx.strokeStyle = '#11151a';
      ctx.lineWidth = 3;
      const treads = 12;
      for (let j = 0; j < treads; j++) {
        const rad = (j / treads) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(rad) * (r - 5), Math.sin(rad) * (r - 5));
        ctx.lineTo(Math.cos(rad) * r, Math.sin(rad) * r);
        ctx.stroke();
      }
      // Steel rim and hub
      ctx.fillStyle = PALETTE.teal;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Axle center bolt
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Ball texture: sheen and rim
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.3, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPolygonBody(ctx, b, mat) {
    const verts = b.localVertices;
    ctx.beginPath();
    for (let j = 0; j < verts.length; j++) {
      if (j === 0) ctx.moveTo(verts[j].x, verts[j].y);
      else ctx.lineTo(verts[j].x, verts[j].y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Material procedural textures
    if (mat.pattern === 'grain') {
      // Wood grain lines
      ctx.save();
      ctx.strokeStyle = 'rgba(70, 35, 15, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let j = -1; j <= 1; j++) {
        const yOff = j * 5;
        ctx.moveTo(b.aabb.minX - b.position.x, yOff);
        ctx.lineTo(b.aabb.maxX - b.position.x, yOff);
      }
      ctx.stroke();
      ctx.restore();
    } else if (mat.pattern === 'speckle') {
      // Stone chisel speckles
      ctx.save();
      ctx.fillStyle = 'rgba(30, 35, 40, 0.45)';
      const seed = b.crackSeed;
      for (let k = 0; k < 6; k++) {
        const px = ((seed * (k + 1) * 31) % 30) - 15;
        const py = ((seed * (k + 2) * 47) % 30) - 15;
        ctx.fillRect(px, py, 2.5, 2.5);
      }
      ctx.restore();
    } else if (mat.pattern === 'rivets') {
      // Metal corner rivets
      ctx.save();
      ctx.fillStyle = 'rgba(230, 245, 255, 0.45)';
      ctx.strokeStyle = '#12252b';
      ctx.lineWidth = 1;
      for (let j = 0; j < verts.length; j++) {
        const v = verts[j];
        const rx = v.x * 0.72;
        const ry = v.y * 0.72;
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Special bomb styling
    if (b.partKind === 'bomb') {
      ctx.save();
      ctx.fillStyle = PALETTE.rust;
      ctx.fillRect(-12, -6, 24, 12);
      // Hazard diagonal stripes
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(-2, -6);
      ctx.lineTo(4, -6);
      ctx.lineTo(-2, 6);
      ctx.closePath();
      ctx.fill();
      // Fuse wick & spark
      ctx.strokeStyle = '#e5a44d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(4, -24, 8, -28);
      ctx.stroke();
      ctx.fillStyle = '#ff4400';
      ctx.beginPath();
      ctx.arc(8, -28, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawCracks(ctx, b) {
    const crackRatio = 1 - Math.max(0, b.health / b.maxHealth);
    if (crackRatio < 0.15) return;

    ctx.save();
    ctx.strokeStyle = '#11151a';
    ctx.lineWidth = 1.8;
    const branches = Math.floor(crackRatio * 5) + 1;
    const seed = b.crackSeed;

    ctx.beginPath();
    for (let k = 0; k < branches; k++) {
      const a = (k / branches) * Math.PI * 2 + ((seed % 17) / 17);
      const len = crackRatio * 18 + 4;
      ctx.moveTo(0, 0);
      const mx = Math.cos(a) * (len * 0.5) + ((seed * (k + 1)) % 5 - 2.5);
      const my = Math.sin(a) * (len * 0.5) + ((seed * (k + 2)) % 5 - 2.5);
      const ex = Math.cos(a) * len;
      const ey = Math.sin(a) * len;
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 6. PARTICLES (handled by this.particles.draw)

  // 7. EFFECTS (flash, shockwave, shake)

  // ---------------------------------------------------------------- Main Render Loop
  render(world, hudState = null) {
    const ctx = this.ctx;
    const width = this.viewportWidth;
    const height = this.viewportHeight;

    // Reset base transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#080a0d';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Apply scale and viewport centering
    ctx.setTransform(this.screenScale, 0, 0, this.screenScale, this.screenOffsetX, this.screenOffsetY);

    // Apply screen shake
    const nowSec = performance.now() * 0.001;
    const shake = this.effects.getShakeOffset(nowSec);
    ctx.translate(shake.x, shake.y);

    // 1. Sky
    this.drawSky(ctx, width, height);

    // 2. Parallax skyline
    this.drawParallaxSkyline(ctx, width, height);

    // 3. Ground
    this.drawGround(ctx, width, height);

    // Grid dots if in build mode
    if (hudState && hudState.showGrid) {
      this.drawBuildGrid(ctx, width, height);
    }

    // 4. Joints
    this.drawJoints(ctx, world.joints);

    // 5. Bodies
    this.drawBodies(ctx, world.bodies);

    // Ghost preview if in build mode
    if (hudState && hudState.ghostPreview) {
      this.drawGhostPreview(ctx, hudState.ghostPreview);
    }

    // 6. Particles
    this.particles.draw(ctx);

    // 7. Effects
    this.effects.drawShockwaves(ctx);
    this.effects.drawFlash(ctx, width, height);

    // Finish flag if flight scene
    if (hudState && hudState.showFinishFlag) {
      this.drawFinishFlag(ctx, hudState.flagX ?? 1020, hudState.flagY ?? 540);
    }

    // HUD overlays
    if (hudState) {
      this.drawHUD(ctx, hudState, width, height);
    }
  }

  drawBuildGrid(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = 'rgba(74, 160, 181, 0.35)'; // Teal dots
    const spacing = 36;
    for (let x = 60; x < width - 60; x += spacing) {
      for (let y = 140; y < this.groundY; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawGhostPreview(ctx, ghost) {
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle || 0);
    ctx.fillStyle = 'rgba(74, 160, 181, 0.4)';
    ctx.strokeStyle = PALETTE.tealBright;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);

    if (ghost.shapeType === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, ghost.radius || 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const hw = (ghost.width || 120) * 0.5;
      const hh = (ghost.height || 18) * 0.5;
      ctx.beginPath();
      ctx.rect(-hw, -hh, hw * 2, hh * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawFinishFlag(ctx, x, y) {
    ctx.save();
    // Pole
    ctx.strokeStyle = '#c4c8cc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 90);
    ctx.stroke();

    // Checkered flag banner
    const fw = 42;
    const fh = 28;
    const fx = x;
    const fy = y - 90;
    const rows = 4;
    const cols = 5;
    const cw = fw / cols;
    const ch = fh / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(fx + c * cw, fy + r * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  drawHUD(ctx, hud, width, height) {
    ctx.save();

    // Top banner contract header / destruction meter
    if (hud.contractName || hud.destructionPercent !== undefined) {
      // Contract badge
      ctx.fillStyle = 'rgba(15, 20, 26, 0.9)';
      ctx.strokeStyle = PALETTE.rust;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(28, 22, 280, 56, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 13px monospace';
      ctx.fillStyle = PALETTE.ochre;
      ctx.fillText('TARGET CONTRACT', 42, 40);

      ctx.font = '900 20px sans-serif';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(hud.contractName || 'SCRAP CLEANUP', 42, 64);

      // Destruction bar
      if (hud.destructionPercent !== undefined) {
        const barX = width - 340;
        const barY = 22;
        const barW = 312;
        const barH = 56;

        ctx.fillStyle = 'rgba(15, 20, 26, 0.9)';
        ctx.strokeStyle = PALETTE.teal;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '900 13px monospace';
        ctx.fillStyle = PALETTE.tealBright;
        ctx.fillText(`DESTRUCTION: ${hud.destructionPercent}%`, barX + 16, barY + 20);

        // Fill bar track
        ctx.fillStyle = '#1b232c';
        ctx.fillRect(barX + 16, barY + 28, barW - 32, 16);

        // Filled portion
        const fillW = Math.max(0, (barW - 32) * (hud.destructionPercent / 100));
        const fillGrad = ctx.createLinearGradient(barX + 16, 0, barX + 16 + fillW, 0);
        fillGrad.addColorStop(0, PALETTE.rust);
        fillGrad.addColorStop(1, PALETTE.ochreBright);
        ctx.fillStyle = fillGrad;
        ctx.fillRect(barX + 16, barY + 28, fillW, 16);
      }
    }

    // Tagline in footer
    ctx.font = '800 12px monospace';
    ctx.fillStyle = 'rgba(214, 133, 47, 0.85)';
    ctx.fillText('WRECKYARD // BUILD IT. BREAK IT.', 32, height - 20);

    // Build Toolbar
    if (hud.mode === 'build') {
      const toolW = 540;
      const toolH = 58;
      const toolX = (width - toolW) * 0.5;
      const toolY = height - 80;

      ctx.fillStyle = 'rgba(12, 16, 22, 0.94)';
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(toolX, toolY, toolW, toolH, 8);
      ctx.fill();
      ctx.stroke();

      const items = ['BEAM', 'PLANK', 'BLOCK', 'WHEEL', 'BOMB', 'SPRING', 'ROPE'];
      const slotW = toolW / items.length;

      for (let i = 0; i < items.length; i++) {
        const isSelected = i === (hud.selectedToolIndex ?? 0);
        const sx = toolX + i * slotW;
        if (isSelected) {
          ctx.fillStyle = 'rgba(74, 160, 181, 0.25)';
          ctx.fillRect(sx + 3, toolY + 3, slotW - 6, toolH - 6);
        }
        ctx.font = '900 11px monospace';
        ctx.fillStyle = isSelected ? PALETTE.tealBright : '#8899a6';
        ctx.textAlign = 'center';
        ctx.fillText(items[i], sx + slotW * 0.5, toolY + 34);
      }
      ctx.textAlign = 'left';
    }

    // Air Time Toast Banner (flight scene)
    if (hud.toastMessage) {
      const toastW = 320;
      const toastH = 64;
      const toastX = (width - toastW) * 0.5;
      const toastY = 160;

      ctx.fillStyle = 'rgba(18, 24, 32, 0.95)';
      ctx.strokeStyle = PALETTE.ochreBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(toastX, toastY, toastW, toastH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 24px sans-serif';
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.textAlign = 'center';
      ctx.fillText(hud.toastMessage, width * 0.5, toastY + 41);
      ctx.textAlign = 'left';
    }

    // Level-Complete Modal Overlay (end scene)
    if (hud.showEndModal) {
      // Backdrop vignette
      ctx.fillStyle = 'rgba(10, 14, 18, 0.75)';
      ctx.fillRect(0, 0, width, height);

      const modalW = 520;
      const modalH = 380;
      const modalX = (width - modalW) * 0.5;
      const modalY = (height - modalH) * 0.5 - 10;

      ctx.fillStyle = 'rgba(16, 21, 28, 0.96)';
      ctx.strokeStyle = PALETTE.ochre;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(modalX, modalY, modalW, modalH, 12);
      ctx.fill();
      ctx.stroke();

      // Title
      ctx.font = '900 32px sans-serif';
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.textAlign = 'center';
      ctx.fillText('CONTRACT CLEARED', width * 0.5, modalY + 62);

      // Three stars
      const starY = modalY + 118;
      const starGap = 56;
      for (let s = -1; s <= 1; s++) {
        const starX = width * 0.5 + s * starGap;
        this.drawStar(ctx, starX, starY, 18, 9, PALETTE.ochreBright);
      }

      // Stats
      ctx.font = '700 20px monospace';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(`DESTRUCTION: ${hud.destructionPercent ?? 92}%`, width * 0.5, modalY + 195);

      ctx.font = '900 22px monospace';
      ctx.fillStyle = PALETTE.tealBright;
      ctx.fillText(`CASH: +$${hud.cashReward ?? 450}`, width * 0.5, modalY + 235);

      // NEXT button
      const btnW = 200;
      const btnH = 52;
      const btnX = (width - btnW) * 0.5;
      const btnY = modalY + 278;

      ctx.fillStyle = PALETTE.rust;
      ctx.strokeStyle = PALETTE.ochreBright;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, btnW, btnH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 22px sans-serif';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText('NEXT', width * 0.5, btnY + 34);

      ctx.textAlign = 'left';
    }

    ctx.restore();
  }

  drawStar(ctx, cx, cy, outerRadius, innerRadius, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const a = (i * Math.PI) / points - Math.PI * 0.5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
