import { drawHud } from "./hud.js";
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
  skyTop: '#2c3f60',       // Blue-hour steel
  skyMid: '#6f5b78',       // Warm twilight plum
  skyHorizon: '#cc7430',   // Strong rust dusk
  skyGlow: '#f8b45e',      // Bright amber horizon glow
  skylineBack: '#4a607c',  // Far silhouettes (factories, towers)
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
        ctx.globalAlpha = alpha * 0.72;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.min(p.size, 3.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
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

    // Low dusk sun.
    const sunX = width * 0.72;
    const sunY = height * 0.64;
    const sunRadius = height * 0.11;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunRadius);
    sunGlow.addColorStop(0, 'rgba(255,206,138,0.95)');
    sunGlow.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. PARALLAX SKYLINE (Two layers)
  drawParallaxSkyline(ctx, width, height) {
    this._drawParallaxSkylineExisting(ctx, width, height);

    const camX = this.camera.x;
    const baseGround = this.groundY;

    ctx.save();
    ctx.fillStyle = 'rgba(142,163,181,0.07)';
    ctx.fillRect(0, baseGround - 345, width, 345);

    const nearOff = -(camX * 0.12) % 900;
    const nearBuildings = [
      { x: 18, width: 64, height: 128 },
      { x: 138, width: 84, height: 196 },
      { x: 254, width: 48, height: 96 },
      { x: 366, width: 90, height: 210 },
      { x: 494, width: 56, height: 154 },
      { x: 626, width: 72, height: 112 }
    ];

    ctx.fillStyle = '#12161d';
    for (let x = -900 + nearOff; x < width + 900; x += 900) {
      for (let i = 0; i < nearBuildings.length; i++) {
        const building = nearBuildings[i];
        const bx = x + building.x;
        const top = baseGround - building.height;

        ctx.fillRect(bx, top, building.width, building.height);

        if (i % 3 === 0) {
          ctx.fillRect(bx + building.width / 2 - 1, top - 18, 2, 18);
        }
      }

      ctx.fillStyle = 'rgba(255,214,120,0.5)';
      for (let i = 0; i < nearBuildings.length; i++) {
        const building = nearBuildings[i];
        const bx = x + building.x;
        const top = baseGround - building.height;
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            ctx.fillRect(bx + 5 + col * 14, top + 12 + row * 14, 4, 6);
          }
        }
      }
      ctx.fillStyle = '#12161d';
    }
    ctx.restore();
  }

  _drawParallaxSkylineExisting(ctx, width, height) {
    const camX = this.camera.x;
    const baseGround = this.groundY;

    // Layer 0: Farthest high-rise blocks (very slow parallax)
    ctx.save();
    ctx.fillStyle = '#26313d';
    const off0 = -(camX * 0.06) % 520;
    ctx.beginPath();
    for (let x = -520 + off0; x < width + 520; x += 520) {
      // Tall tower blocks with varied rooflines
      ctx.rect(x + 20, baseGround - 150, 65, 150);
      ctx.rect(x + 105, baseGround - 240, 58, 240);
      ctx.rect(x + 182, baseGround - 190, 82, 190);
      ctx.rect(x + 286, baseGround - 285, 48, 285);
      ctx.rect(x + 354, baseGround - 165, 74, 165);
      ctx.rect(x + 446, baseGround - 215, 42, 215);

      // Rooftop antenna masts
      ctx.rect(x + 122, baseGround - 300, 4, 60);
      ctx.rect(x + 292, baseGround - 345, 4, 60);
      ctx.rect(x + 461, baseGround - 275, 4, 60);

      // Rooftop water tanks and supports
      ctx.rect(x + 42, baseGround - 180, 26, 22);
      ctx.rect(x + 45, baseGround - 158, 3, 8);
      ctx.rect(x + 62, baseGround - 158, 3, 8);
      ctx.rect(x + 205, baseGround - 218, 28, 20);
      ctx.rect(x + 208, baseGround - 198, 3, 8);
      ctx.rect(x + 227, baseGround - 198, 3, 8);
    }
    ctx.fill();

    // Sparse window dots across the distant towers
    ctx.fillStyle = '#5a6c82';
    for (let x = -520 + off0; x < width + 520; x += 520) {
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 5; col++) {
          ctx.fillRect(x + 112 + col * 10, baseGround - 224 + row * 14, 2, 2);
          ctx.fillRect(x + 190 + col * 14, baseGround - 176 + row * 13, 2, 2);
        }
      }
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 4; col++) {
          ctx.fillRect(x + 294 + col * 10, baseGround - 270 + row * 14, 2, 2);
          ctx.fillRect(x + 362 + col * 16, baseGround - 152 + row * 12, 2, 2);
        }
      }
    }
    ctx.restore();

    // warm lit windows on the distant towers (varied lighting)
    for (let x = -520 + off0; x < width + 520; x += 520) {
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 5; col++) {
          if ((col + row) % 3 !== 1) {
            ctx.fillStyle = ((col * 3 + row) % 5 === 0) ? 'rgba(255, 214, 140, 0.9)' : 'rgba(226, 170, 96, 0.75)';
            ctx.fillRect(x + 115 + col * 10, baseGround - 221 + row * 14, 2, 2);
          }
          if ((col + row) % 2 === 0) {
            ctx.fillStyle = 'rgba(226, 170, 96, 0.75)';
            ctx.fillRect(x + 193 + col * 14, baseGround - 173 + row * 13, 2, 2);
          }
        }
      }
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 4; col++) {
          if ((col + row) % 3 !== 0) {
            ctx.fillStyle = ((col + row * 2) % 5 === 0) ? 'rgba(255, 214, 140, 0.9)' : 'rgba(226, 170, 96, 0.75)';
            ctx.fillRect(x + 296 + col * 10, baseGround - 267 + row * 14, 2, 2);
          }
          if ((col + row) % 2 === 1) {
            ctx.fillStyle = 'rgba(226, 170, 96, 0.75)';
            ctx.fillRect(x + 365 + col * 16, baseGround - 149 + row * 12, 2, 2);
          }
        }
      }
    }

    // Layer 0: ultra-far haze skyline for depth (varied towers, parallax 0.06)
    ctx.save();
    ctx.fillStyle = 'rgba(96, 120, 148, 0.55)';
    const off0u = -(camX * 0.06) % 460;
    ctx.beginPath();
    for (let x = -460 + off0u; x < width + 460; x += 460) {
      const k = ((x / 460) % 3 + 3) % 3;
      const k2 = ((x / 460) % 2 + 2) % 2;
      ctx.rect(x + 40, baseGround - 150 - k * 22, 34, 190);
      ctx.rect(x + 92, baseGround - 205 - k2 * 30, 26, 240);
      ctx.rect(x + 150, baseGround - 120, 60, 160);
      ctx.rect(x + 240, baseGround - 168, 8, 168);
      ctx.arc(x + 244, baseGround - 176, 14, 0, Math.PI * 2);
      ctx.rect(x + 330, baseGround - 230, 4, 230);
      ctx.rect(x + 316, baseGround - 236, 32, 4);
      ctx.rect(x + 360, baseGround - 132, 44, 132);
    }
    ctx.fill();
    ctx.restore();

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
    ctx.rect(x + 141, baseGround - 330, 2, 30);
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

    // Edge highlight along the far skyline tops
    ctx.save();
    ctx.strokeStyle = 'rgba(150, 180, 205, 0.4)';
    ctx.lineWidth = 1.5;
    const off1e = -(camX * 0.12) % 400;
    ctx.beginPath();
    for (let x = -400 + off1e; x < width + 400; x += 360) {
      ctx.moveTo(x + 20, baseGround - 170); ctx.lineTo(x + 90, baseGround - 170);
      ctx.moveTo(x + 100, baseGround - 220); ctx.lineTo(x + 190, baseGround - 220);
      ctx.moveTo(x + 140, baseGround - 300); ctx.lineTo(x + 154, baseGround - 300);
      ctx.moveTo(x + 265, baseGround - 280); ctx.lineTo(x + 279, baseGround - 280);
      ctx.moveTo(x + 305, baseGround - 240); ctx.lineTo(x + 355, baseGround - 240);
    }
    ctx.stroke();
    ctx.restore();

    // Horizon haze between the distant and near skylines
    ctx.save();
    ctx.fillStyle = 'rgba(226,160,104,0.42)';
    ctx.fillRect(0, baseGround - 14, width, 14);
    ctx.fillStyle = 'rgba(226,160,104,0.28)';
    ctx.fillRect(0, baseGround - 36, width, 22);
    ctx.fillStyle = 'rgba(226,160,104,0.16)';
    ctx.fillRect(0, baseGround - 66, width, 30);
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

    // Warm rim light along near-skyline tops
    ctx.fillStyle = 'rgba(226,160,104,0.55)';
    for (let rx = -500 + off2; rx < width + 500; rx += 480) {
      ctx.fillRect(rx + 10, baseGround - 347, 222, 3);
    }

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

  drawYardClutter(ctx, width) {
    const camX = this.camera.x;
    const gy = this.groundY;
    const off = -(camX * 0.5) % 760;

    for (let x = -760 + off; x < width + 760; x += 760) {
      ctx.fillStyle = '#20262e';
      ctx.beginPath();
      ctx.roundRect(x + 40, gy - 42, 44, 12, 4);
      ctx.roundRect(x + 40, gy - 28, 44, 12, 4);
      ctx.roundRect(x + 40, gy - 14, 44, 12, 4);
      ctx.fill();
      ctx.fillRect(x + 40, gy - 2, 44, 2);
      ctx.fillStyle = '#39424d';
      for (let tire = 0; tire < 3; tire++) {
        const ty = gy - 42 + tire * 14 + 6;
        ctx.beginPath();
        ctx.arc(x + 48, ty, 4, 0, Math.PI * 2);
        ctx.arc(x + 76, ty, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#3a3540';
      ctx.beginPath();
      ctx.moveTo(x + 150, gy);
      ctx.bezierCurveTo(x + 150, gy - 26, x + 170, gy - 46, x + 195, gy - 46);
      ctx.bezierCurveTo(x + 220, gy - 46, x + 240, gy - 26, x + 240, gy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6b3a24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + 164, gy - 26);
      ctx.lineTo(x + 226, gy - 23);
      ctx.stroke();
      ctx.strokeStyle = '#20262e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x + 170, gy - 6, 6, Math.PI, 0);
      ctx.arc(x + 220, gy - 6, 6, Math.PI, 0);
      ctx.stroke();

      const barrelColors = ['#4a4f57', '#6b3a24', '#4a4f57'];
      for (let barrel = 0; barrel < 3; barrel++) {
        const bx = x + 300 + barrel * 18;
        ctx.fillStyle = barrelColors[barrel];
        ctx.fillRect(bx, gy - 24, 16, 24);
        ctx.fillStyle = '#20262e';
        ctx.fillRect(bx, gy - 16, 16, 2);
      }

      ctx.fillStyle = 'rgba(255,210,77,0.10)';
      ctx.beginPath();
      ctx.moveTo(x + 510, gy - 120);
      ctx.lineTo(x + 536, gy - 120);
      ctx.lineTo(x + 562, gy);
      ctx.lineTo(x + 484, gy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#20262e';
      ctx.fillRect(x + 520, gy - 120, 6, 120);
      ctx.fillRect(x + 510, gy - 132, 26, 12);

      ctx.fillStyle = '#33302b';
      ctx.beginPath();
      ctx.moveTo(x + 600, gy);
      ctx.lineTo(x + 618, gy - 22);
      ctx.lineTo(x + 636, gy);
      ctx.lineTo(x + 658, gy - 16);
      ctx.lineTo(x + 680, gy);
      ctx.lineTo(x + 702, gy - 22);
      ctx.lineTo(x + 722, gy);
      ctx.lineTo(x + 740, gy - 16);
      ctx.lineTo(x + 740, gy);
      ctx.closePath();
      ctx.fill();
    }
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

      if (!b.isStatic && !b.isBoundary) {
        const fast = !!(b.motionTrail && b.motionTrail.length > 1);
        ctx.shadowColor = fast ? 'rgba(255, 236, 190, 0.95)' : 'rgba(255, 196, 138, 0.5)';
        ctx.shadowBlur = fast ? 22 : 6;
      }
      const mat = MATERIALS[b.materialKey] || MATERIALS.metal;
      ctx.fillStyle = mat.color;
      ctx.strokeStyle = mat.edgeColor;
      ctx.lineWidth = 2.2;

      if (b.shapeType === 'circle') {
        this.drawCircleBody(ctx, b, mat);
      } else {
        this.drawPolygonBody(ctx, b, mat);
      }

      ctx.shadowBlur = 0;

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
      const alpha = (1 - (t + 1) / (trail.length + 1)) * 0.18;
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

  drawStressOverlay(world) {
    if (!this.lastHud || !this.lastHud.stressView) return;

    const ctx = this.ctx;
    ctx.save();

    for (const body of world.bodies) {
      if (body.isStatic) continue;
      const heat = body.heatImpulse;
      if (typeof heat !== 'number' || heat <= 250) continue;

      const hue = Math.max(5, 55 - ((heat - 250) / 650) * 50);
      const color = `hsl(${hue}, 90%, 55%)`;

      ctx.beginPath();
      if (body.vertices && body.vertices.length) {
        const verts = body.vertices;
        for (let j = 0; j < verts.length; j++) {
          if (j === 0) ctx.moveTo(verts[j].x, verts[j].y);
          else ctx.lineTo(verts[j].x, verts[j].y);
        }
        ctx.closePath();
      } else if (body.radius) {
        ctx.arc(body.position.x, body.position.y, body.radius, 0, Math.PI * 2);
      } else {
        continue;
      }

      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 7;
      ctx.stroke();
    }

    ctx.restore();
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
    this.lastHud = hudState;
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

    this.drawYardClutter(ctx, width);

    // 3. Ground
    this.drawGround(ctx, width, height);

    // Grid dots if in build mode
    if (hudState && hudState.showGrid) {
      this.drawBuildGrid(ctx, width, height);
    }
    if (hudState && hudState.showGrid) this.drawGhostPreview(ctx);

    // 4. Joints
    this.drawJoints(ctx, world.joints);

    // 5. Bodies
    this.drawBodies(ctx, world.bodies);

    this.drawStressOverlay(world);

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

  drawGhostPreview(ctx) {
    const ghost = this.ghostPreview;
    if (!ghost) return;
    const kind = ghost.kind;
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate((ghost.angle || 0) * Math.PI / 180);
    ctx.strokeStyle = 'rgba(126,231,255,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.fillStyle = 'rgba(126,231,255,0.08)';

    if (kind === 'wheel' || kind === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, 0, kind === 'wheel' ? 26 : 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'spring' || kind === 'rope') {
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(-22, -9);
      ctx.lineTo(-14, 9);
      ctx.lineTo(-6, -9);
      ctx.lineTo(2, 9);
      ctx.lineTo(10, -9);
      ctx.lineTo(18, 9);
      ctx.lineTo(26, -9);
      ctx.lineTo(30, 0);
      ctx.stroke();
    } else {
      let width = 120;
      let height = 18;
      if (kind === 'beam') {
        width = 180;
        height = 22;
      } else if (kind === 'plank') {
        width = 130;
        height = 14;
      } else if (kind === 'block') {
        width = 42;
        height = 42;
      }
      ctx.beginPath();
      ctx.rect(-width / 2, -height / 2, width, height);
      ctx.fill();
      ctx.stroke();
    }

    ctx.setLineDash([]);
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

    // Call drawHud from hud.js for universal bottom toolbar & HUD chips
    drawHud(ctx, {
      selectedSlot: hud.selectedSlot ?? 0,
      partsPlaced: hud.partsPlaced ?? 14,
      cash: hud.cashReward ?? 450,
      wreckPercent: hud.destructionPercent ?? 0,
      hint: hud.hintText || "",
      selectedMaterial: hud.selectedMaterial ?? 0,
      fps: hud.fps ?? 60,
      stressPercent: hud.stressPercent ?? 0,
      gravity: hud.gravity ?? 780,
      timeScale: hud.timeScale ?? 1,
      stressView: hud.stressView ?? false,
      slowMo: hud.slowMo ?? false,
      soundOn: hud.soundOn ?? true,
      showEndModal: !!hud.showEndModal,
    }, width, height);

    // Contract badge at top-left
    if (hud.contractName && !hud.showEndModal) {
      ctx.fillStyle = "rgba(15, 20, 26, 0.9)";
      ctx.strokeStyle = PALETTE.rust;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(28, 22, 320, 66, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = "900 12px monospace";
      ctx.fillStyle = PALETTE.ochre;
      ctx.fillText("TARGET CONTRACT", 40, 38);

      ctx.font = "900 18px sans-serif";
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(hud.contractName, 40, 58);

      ctx.font = "700 9px monospace";
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(hud.contractGoal, 40, 66);

      ctx.textAlign = "right";
      ctx.font = "900 14px monospace";
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.fillText(Math.round((hud.contractProgress ?? 0) * 100) + '%', 336, 66);
      ctx.textAlign = "left";
    }

    // Air Time Toast Banner (flight scene)
    if (hud.toastMessage) {
      const toastW = 232;
      const toastH = 42;
      const toastX = (width - toastW) * 0.5;
      const toastY = 78;

      ctx.fillStyle = "rgba(18, 24, 32, 0.78)";
      ctx.strokeStyle = PALETTE.ochreBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(toastX, toastY, toastW, toastH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = "900 17px sans-serif";
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.textAlign = "center";
      ctx.fillText(hud.toastMessage, width * 0.5, toastY + 27);
      ctx.textAlign = "left";
    }

    // End Frame: Compact results card in lower-right corner (at most a fifth of frame)
    if (hud.showEndModal) {
      const cardW = 310;
      const cardH = 145;
      const cardX = 28;
      const cardY = 104;

      ctx.fillStyle = "rgba(16, 21, 28, 0.88)";
      ctx.strokeStyle = PALETTE.ochreBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = "900 14px sans-serif";
      ctx.fillStyle = PALETTE.ochreBright;
      ctx.textAlign = "left";
      ctx.fillText(hud.contractName ? `${hud.contractName} CLEARED` : "CONTRACT CLEARED", cardX + 16, cardY + 24);

      ctx.font = "700 11px monospace";
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(`DESTRUCTION: ${hud.destructionPercent ?? 92}%`, cardX + 16, cardY + 48);
      ctx.fillText(`ELAPSED TIME: ${hud.elapsedSec ?? "14.2s"}`, cardX + 16, cardY + 66);
      ctx.fillText(`PARTS DESTROYED: ${hud.partsDestroyed ?? 24}`, cardX + 16, cardY + 84);

      ctx.font = "700 10px monospace";
      ctx.fillStyle = PALETTE.tealBright;
      ctx.fillText(hud.flavourLine || "Scrap yield optimized. Clean sweep.", cardX + 16, cardY + 114);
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
