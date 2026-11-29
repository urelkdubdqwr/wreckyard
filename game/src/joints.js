// joints.js - Constraints for WRECKYARD Junkyard Physics Sandbox.
// Implements four constraint kinds:
// 1. WeldJoint: two bodies move as one rigid composite (linear + angular lock)
// 2. RevoluteJoint: pinned at common anchor with optional motor torque (wheels/axles)
// 3. SpringJoint: rest length, stiffness, damping (suspension coils)
// 4. RopeJoint: unilateral distance limit (wrecking ball cables & tow ropes)

import {
  vec2,
  vec2Add,
  vec2Sub,
  vec2Scale,
  vec2Dot,
  vec2Cross,
  vec2CrossScalar,
  vec2Length,
  vec2Normalize,
  BAUMGARTE_BETA,
} from './engine.js';

let nextJointId = 1;

// ---------------------------------------------------------------- Weld Joint

export class WeldJoint {
  constructor(bodyA, bodyB, anchorWorldPoint) {
    this.id = nextJointId++;
    this.type = 'weld';
    this.bodyA = bodyA;
    this.bodyB = bodyB;

    const anchor = anchorWorldPoint || bodyA.position;
    this.localAnchorA = bodyA.worldToLocalPoint(anchor);
    this.localAnchorB = bodyB.worldToLocalPoint(anchor);
    this.referenceAngle = bodyB.angle - bodyA.angle;

    this.linearImpulse = vec2(0, 0);
    this.angularImpulse = 0;

    // Solver scratch cache
    this.rA = vec2(0, 0);
    this.rB = vec2(0, 0);
    this.linearMassMatrix = [0, 0, 0, 0];
    this.angularMass = 0;
    this.linearBias = vec2(0, 0);
    this.angularBias = 0;
  }

  initVelocityConstraints(dt) {
    this.rA = this.bodyA.localToWorldPoint(this.localAnchorA);
    this.rA = vec2Sub(this.rA, this.bodyA.position);

    this.rB = this.bodyB.localToWorldPoint(this.localAnchorB);
    this.rB = vec2Sub(this.rB, this.bodyB.position);

    const mA = this.bodyA.inverseMass;
    const mB = this.bodyB.inverseMass;
    const iA = this.bodyA.inverseInertia;
    const iB = this.bodyB.inverseInertia;

    // Linear effective mass matrix K (2x2)
    const k11 = mA + mB + this.rA.y * this.rA.y * iA + this.rB.y * this.rB.y * iB;
    const k12 = -this.rA.y * this.rA.x * iA - this.rB.y * this.rB.x * iB;
    const k21 = k12;
    const k22 = mA + mB + this.rA.x * this.rA.x * iA + this.rB.x * this.rB.x * iB;

    const det = k11 * k22 - k12 * k21;
    if (Math.abs(det) > 1e-9) {
      const invDet = 1 / det;
      this.linearMassMatrix[0] = k22 * invDet;
      this.linearMassMatrix[1] = -k12 * invDet;
      this.linearMassMatrix[2] = -k21 * invDet;
      this.linearMassMatrix[3] = k11 * invDet;
    } else {
      this.linearMassMatrix = [0, 0, 0, 0];
    }

    // Angular effective mass
    const kAng = iA + iB;
    this.angularMass = kAng > 1e-9 ? 1 / kAng : 0;

    // Position error Baumgarte stabilization
    const worldAnchorA = vec2Add(this.bodyA.position, this.rA);
    const worldAnchorB = vec2Add(this.bodyB.position, this.rB);
    const posError = vec2Sub(worldAnchorB, worldAnchorA);
    this.linearBias = vec2Scale(posError, BAUMGARTE_BETA / dt);

    const angleError = this.bodyB.angle - this.bodyA.angle - this.referenceAngle;
    this.angularBias = angleError * (BAUMGARTE_BETA / dt);

    // Warm start apply
    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= this.linearImpulse.x * mA;
      this.bodyA.velocity.y -= this.linearImpulse.y * mA;
      this.bodyA.angularVelocity -= (vec2Cross(this.rA, this.linearImpulse) + this.angularImpulse) * iA;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += this.linearImpulse.x * mB;
      this.bodyB.velocity.y += this.linearImpulse.y * mB;
      this.bodyB.angularVelocity += (vec2Cross(this.rB, this.linearImpulse) + this.angularImpulse) * iB;
    }
  }

  solveVelocityConstraints(dt) {
    const mA = this.bodyA.inverseMass;
    const mB = this.bodyB.inverseMass;
    const iA = this.bodyA.inverseInertia;
    const iB = this.bodyB.inverseInertia;

    // 1. Solve angular constraint
    const relAngVel = this.bodyB.angularVelocity - this.bodyA.angularVelocity;
    const deltaLambdaAng = -(relAngVel - this.angularBias) * this.angularMass;
    this.angularImpulse += deltaLambdaAng;

    if (!this.bodyA.isStatic) {
      this.bodyA.angularVelocity -= deltaLambdaAng * iA;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.angularVelocity += deltaLambdaAng * iB;
    }

    // 2. Solve linear point constraint
    const vA = vec2Add(this.bodyA.velocity, vec2CrossScalar(this.bodyA.angularVelocity, this.rA));
    const vB = vec2Add(this.bodyB.velocity, vec2CrossScalar(this.bodyB.angularVelocity, this.rB));
    const relVel = vec2Sub(vB, vA);

    const cDot = vec2Sub(relVel, this.linearBias);
    const deltaLambdaX = -(this.linearMassMatrix[0] * cDot.x + this.linearMassMatrix[1] * cDot.y);
    const deltaLambdaY = -(this.linearMassMatrix[2] * cDot.x + this.linearMassMatrix[3] * cDot.y);

    this.linearImpulse.x += deltaLambdaX;
    this.linearImpulse.y += deltaLambdaY;

    const P = vec2(deltaLambdaX, deltaLambdaY);
    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= P.x * mA;
      this.bodyA.velocity.y -= P.y * mA;
      this.bodyA.angularVelocity -= vec2Cross(this.rA, P) * iA;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += P.x * mB;
      this.bodyB.velocity.y += P.y * mB;
      this.bodyB.angularVelocity += vec2Cross(this.rB, P) * iB;
    }
  }

  getWorldPoints() {
    return {
      pA: this.bodyA.localToWorldPoint(this.localAnchorA),
      pB: this.bodyB.localToWorldPoint(this.localAnchorB),
    };
  }
}

// ---------------------------------------------------------------- Revolute Joint

export class RevoluteJoint {
  constructor(bodyA, bodyB, anchorWorldPoint, options = {}) {
    this.id = nextJointId++;
    this.type = 'revolute';
    this.bodyA = bodyA;
    this.bodyB = bodyB;

    const anchor = anchorWorldPoint || bodyB.position;
    this.localAnchorA = bodyA.worldToLocalPoint(anchor);
    this.localAnchorB = bodyB.worldToLocalPoint(anchor);

    this.enableMotor = Boolean(options.enableMotor);
    this.motorSpeed = options.motorSpeed ?? 0; // Target angular speed in rad/s
    this.maxMotorTorque = options.maxMotorTorque ?? 3000;

    this.linearImpulse = vec2(0, 0);
    this.motorImpulse = 0;

    // Scratch
    this.rA = vec2(0, 0);
    this.rB = vec2(0, 0);
    this.linearMassMatrix = [0, 0, 0, 0];
    this.motorMass = 0;
    this.linearBias = vec2(0, 0);
  }

  initVelocityConstraints(dt) {
    this.rA = this.bodyA.localToWorldPoint(this.localAnchorA);
    this.rA = vec2Sub(this.rA, this.bodyA.position);

    this.rB = this.bodyB.localToWorldPoint(this.localAnchorB);
    this.rB = vec2Sub(this.rB, this.bodyB.position);

    const mA = this.bodyA.inverseMass;
    const mB = this.bodyB.inverseMass;
    const iA = this.bodyA.inverseInertia;
    const iB = this.bodyB.inverseInertia;

    const k11 = mA + mB + this.rA.y * this.rA.y * iA + this.rB.y * this.rB.y * iB;
    const k12 = -this.rA.y * this.rA.x * iA - this.rB.y * this.rB.x * iB;
    const k21 = k12;
    const k22 = mA + mB + this.rA.x * this.rA.x * iA + this.rB.x * this.rB.x * iB;

    const det = k11 * k22 - k12 * k21;
    if (Math.abs(det) > 1e-9) {
      const invDet = 1 / det;
      this.linearMassMatrix[0] = k22 * invDet;
      this.linearMassMatrix[1] = -k12 * invDet;
      this.linearMassMatrix[2] = -k21 * invDet;
      this.linearMassMatrix[3] = k11 * invDet;
    } else {
      this.linearMassMatrix = [0, 0, 0, 0];
    }

    const kMotor = iA + iB;
    this.motorMass = kMotor > 1e-9 ? 1 / kMotor : 0;

    const worldAnchorA = vec2Add(this.bodyA.position, this.rA);
    const worldAnchorB = vec2Add(this.bodyB.position, this.rB);
    const posError = vec2Sub(worldAnchorB, worldAnchorA);
    this.linearBias = vec2Scale(posError, BAUMGARTE_BETA / dt);

    // Warm start
    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= this.linearImpulse.x * mA;
      this.bodyA.velocity.y -= this.linearImpulse.y * mA;
      this.bodyA.angularVelocity -= (vec2Cross(this.rA, this.linearImpulse) + this.motorImpulse) * iA;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += this.linearImpulse.x * mB;
      this.bodyB.velocity.y += this.linearImpulse.y * mB;
      this.bodyB.angularVelocity += (vec2Cross(this.rB, this.linearImpulse) + this.motorImpulse) * iB;
    }
  }

  solveVelocityConstraints(dt) {
    const mA = this.bodyA.inverseMass;
    const mB = this.bodyB.inverseMass;
    const iA = this.bodyA.inverseInertia;
    const iB = this.bodyB.inverseInertia;

    // 1. Motor torque constraint
    if (this.enableMotor) {
      const relAngVel = this.bodyB.angularVelocity - this.bodyA.angularVelocity;
      let deltaImpulse = -(relAngVel - this.motorSpeed) * this.motorMass;
      const maxImpulse = this.maxMotorTorque * dt;
      const oldImpulse = this.motorImpulse;
      this.motorImpulse = Math.max(-maxImpulse, Math.min(maxImpulse, oldImpulse + deltaImpulse));
      deltaImpulse = this.motorImpulse - oldImpulse;

      if (!this.bodyA.isStatic) this.bodyA.angularVelocity -= deltaImpulse * iA;
      if (!this.bodyB.isStatic) this.bodyB.angularVelocity += deltaImpulse * iB;
    }

    // 2. Linear point constraint
    const vA = vec2Add(this.bodyA.velocity, vec2CrossScalar(this.bodyA.angularVelocity, this.rA));
    const vB = vec2Add(this.bodyB.velocity, vec2CrossScalar(this.bodyB.angularVelocity, this.rB));
    const relVel = vec2Sub(vB, vA);

    const cDot = vec2Sub(relVel, this.linearBias);
    const deltaLambdaX = -(this.linearMassMatrix[0] * cDot.x + this.linearMassMatrix[1] * cDot.y);
    const deltaLambdaY = -(this.linearMassMatrix[2] * cDot.x + this.linearMassMatrix[3] * cDot.y);

    this.linearImpulse.x += deltaLambdaX;
    this.linearImpulse.y += deltaLambdaY;

    const P = vec2(deltaLambdaX, deltaLambdaY);
    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= P.x * mA;
      this.bodyA.velocity.y -= P.y * mA;
      this.bodyA.angularVelocity -= vec2Cross(this.rA, P) * iA;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += P.x * mB;
      this.bodyB.velocity.y += P.y * mB;
      this.bodyB.angularVelocity += vec2Cross(this.rB, P) * iB;
    }
  }

  getWorldPoints() {
    return {
      pA: this.bodyA.localToWorldPoint(this.localAnchorA),
      pB: this.bodyB.localToWorldPoint(this.localAnchorB),
    };
  }
}

// ---------------------------------------------------------------- Spring Joint

export class SpringJoint {
  constructor(bodyA, bodyB, anchorWorldA, anchorWorldB, options = {}) {
    this.id = nextJointId++;
    this.type = 'spring';
    this.bodyA = bodyA;
    this.bodyB = bodyB;

    const pA = anchorWorldA || bodyA.position;
    const pB = anchorWorldB || bodyB.position;

    this.localAnchorA = bodyA.worldToLocalPoint(pA);
    this.localAnchorB = bodyB.worldToLocalPoint(pB);

    this.restLength = options.restLength ?? vec2Length(vec2Sub(pB, pA));
    this.stiffness = options.stiffness ?? 220; // Spring constant k
    this.damping = options.damping ?? 16;     // Damping constant c

    // Visual coil parameters
    this.coils = options.coils ?? 7;
    this.coilWidth = options.coilWidth ?? 12;

    this.currentLength = this.restLength;
  }

  initVelocityConstraints(dt) {
    const worldA = this.bodyA.localToWorldPoint(this.localAnchorA);
    const worldB = this.bodyB.localToWorldPoint(this.localAnchorB);
    const delta = vec2Sub(worldB, worldA);
    const dist = vec2Length(delta);
    this.currentLength = dist;

    if (dist < 1e-6) return;
    const u = vec2Scale(delta, 1 / dist);

    const rA = vec2Sub(worldA, this.bodyA.position);
    const rB = vec2Sub(worldB, this.bodyB.position);

    const vA = vec2Add(this.bodyA.velocity, vec2CrossScalar(this.bodyA.angularVelocity, rA));
    const vB = vec2Add(this.bodyB.velocity, vec2CrossScalar(this.bodyB.angularVelocity, rB));
    const relVel = vec2Sub(vB, vA);
    const normalVel = vec2Dot(relVel, u);

    // Hooke's Law with damping: F = -k*(dist - rest) - c*vn
    const displacement = dist - this.restLength;
    const forceMag = -this.stiffness * displacement - this.damping * normalVel;
    const impulse = vec2Scale(u, forceMag * dt);

    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= impulse.x * this.bodyA.inverseMass;
      this.bodyA.velocity.y -= impulse.y * this.bodyA.inverseMass;
      this.bodyA.angularVelocity -= vec2Cross(rA, impulse) * this.bodyA.inverseInertia;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += impulse.x * this.bodyB.inverseMass;
      this.bodyB.velocity.y += impulse.y * this.bodyB.inverseMass;
      this.bodyB.angularVelocity += vec2Cross(rB, impulse) * this.bodyB.inverseInertia;
    }
  }

  solveVelocityConstraints(_dt) {
    // Spring dynamics handled in initial step
  }

  getWorldPoints() {
    const pA = this.bodyA.localToWorldPoint(this.localAnchorA);
    const pB = this.bodyB.localToWorldPoint(this.localAnchorB);
    return {
      pA,
      pB,
      length: vec2Length(vec2Sub(pB, pA)),
      restLength: this.restLength,
    };
  }
}

// ---------------------------------------------------------------- Rope Joint

export class RopeJoint {
  constructor(bodyA, bodyB, anchorWorldA, anchorWorldB, options = {}) {
    this.id = nextJointId++;
    this.type = 'rope';
    this.bodyA = bodyA;
    this.bodyB = bodyB;

    const pA = anchorWorldA || bodyA.position;
    const pB = anchorWorldB || bodyB.position;

    this.localAnchorA = bodyA.worldToLocalPoint(pA);
    this.localAnchorB = bodyB.worldToLocalPoint(pB);

    this.maxLength = options.maxLength ?? vec2Length(vec2Sub(pB, pA));
    this.accumulatedImpulse = 0;

    this.rA = vec2(0, 0);
    this.rB = vec2(0, 0);
    this.u = vec2(0, 0);
    this.effectiveMass = 0;
    this.bias = 0;
    this.isTaut = false;
  }

  initVelocityConstraints(dt) {
    const worldA = this.bodyA.localToWorldPoint(this.localAnchorA);
    const worldB = this.bodyB.localToWorldPoint(this.localAnchorB);
    const delta = vec2Sub(worldB, worldA);
    const dist = vec2Length(delta);

    this.rA = vec2Sub(worldA, this.bodyA.position);
    this.rB = vec2Sub(worldB, this.bodyB.position);

    if (dist > this.maxLength) {
      this.isTaut = true;
      this.u = vec2Scale(delta, 1 / dist);

      const rnA = vec2Cross(this.rA, this.u);
      const rnB = vec2Cross(this.rB, this.u);
      const k = this.bodyA.inverseMass + this.bodyB.inverseMass +
        rnA * rnA * this.bodyA.inverseInertia + rnB * rnB * this.bodyB.inverseInertia;
      this.effectiveMass = k > 1e-9 ? 1 / k : 0;

      const posError = dist - this.maxLength;
      this.bias = Math.max(0, posError) * (BAUMGARTE_BETA / dt);

      // Warm start: rope only pulls
      const P = vec2Scale(this.u, this.accumulatedImpulse);
      if (!this.bodyA.isStatic) {
        this.bodyA.velocity.x -= P.x * this.bodyA.inverseMass;
        this.bodyA.velocity.y -= P.y * this.bodyA.inverseMass;
        this.bodyA.angularVelocity -= vec2Cross(this.rA, P) * this.bodyA.inverseInertia;
      }
      if (!this.bodyB.isStatic) {
        this.bodyB.velocity.x += P.x * this.bodyB.inverseMass;
        this.bodyB.velocity.y += P.y * this.bodyB.inverseMass;
        this.bodyB.angularVelocity += vec2Cross(this.rB, P) * this.bodyB.inverseInertia;
      }
    } else {
      this.isTaut = false;
      this.accumulatedImpulse = 0;
      this.effectiveMass = 0;
      this.bias = 0;
    }
  }

  solveVelocityConstraints(_dt) {
    if (!this.isTaut || this.effectiveMass === 0) return;

    const vA = vec2Add(this.bodyA.velocity, vec2CrossScalar(this.bodyA.angularVelocity, this.rA));
    const vB = vec2Add(this.bodyB.velocity, vec2CrossScalar(this.bodyB.angularVelocity, this.rB));
    const relVel = vec2Sub(vB, vA);
    const vn = vec2Dot(relVel, this.u);

    // Rope can only pull, never push (impulse >= 0)
    let deltaImpulse = -(vn - this.bias) * this.effectiveMass;
    const oldImpulse = this.accumulatedImpulse;
    this.accumulatedImpulse = Math.max(0, oldImpulse + deltaImpulse);
    deltaImpulse = this.accumulatedImpulse - oldImpulse;

    const P = vec2Scale(this.u, deltaImpulse);
    if (!this.bodyA.isStatic) {
      this.bodyA.velocity.x -= P.x * this.bodyA.inverseMass;
      this.bodyA.velocity.y -= P.y * this.bodyA.inverseMass;
      this.bodyA.angularVelocity -= vec2Cross(this.rA, P) * this.bodyA.inverseInertia;
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.velocity.x += P.x * this.bodyB.inverseMass;
      this.bodyB.velocity.y += P.y * this.bodyB.inverseMass;
      this.bodyB.angularVelocity += vec2Cross(this.rB, P) * this.bodyB.inverseInertia;
    }
  }

  getWorldPoints() {
    const pA = this.bodyA.localToWorldPoint(this.localAnchorA);
    const pB = this.bodyB.localToWorldPoint(this.localAnchorB);
    return {
      pA,
      pB,
      length: vec2Length(vec2Sub(pB, pA)),
      maxLength: this.maxLength,
      isTaut: this.isTaut,
    };
  }
}
