// engine.js - Deterministic 2D Rigid Body Physics Engine for WRECKYARD.
// Features: circles & convex polygons, SAT collision with 1-2 point contact manifold,
// uniform grid broadphase, sequential-impulse solver with warm starting, Baumgarte stabilization,
// sleeping bodies, deterministic seeded xorshift PRNG, and fixed 1/60s timestep with accumulator.

export const FIXED_TIMESTEP = 1 / 60;
export const MAX_SUBSTEPS = 5;
export const GRAVITY = { x: 0, y: 780 };
export const GRID_CELL_SIZE = 120;
export const SLEEP_LINEAR_TOLERANCE = 4.0;
export const SLEEP_ANGULAR_TOLERANCE = 0.2;
export const SLEEP_TIME_REQUIRED = 0.45;
export const BAUMGARTE_BETA = 0.22;
export const PENETRATION_SLOP = 0.6;
export const RESTITUTION_VELOCITY_THRESHOLD = 20.0;
export const SOLVER_VELOCITY_ITERATIONS = 8;

/**
 * Seeded 32-bit xorshift pseudo-random number generator.
 * Strictly deterministic: never invokes Math.random().
 */
export class DeterministicRandom {
  constructor(seed = 19840315) {
    this.state = (seed >>> 0) || 1;
  }

  nextUint32() {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state;
  }

  nextFloat() {
    return (this.nextUint32() >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + this.nextFloat() * (max - min);
  }

  rangeInt(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  choice(items) {
    if (!items || items.length === 0) return null;
    return items[Math.floor(this.nextFloat() * items.length)];
  }
}

// ---------------------------------------------------------------- Vector math helpers

export function vec2(x = 0, y = 0) {
  return { x, y };
}

export function vec2Copy(target, source) {
  target.x = source.x;
  target.y = source.y;
  return target;
}

export function vec2Clone(v) {
  return { x: v.x, y: v.y };
}

export function vec2Add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function vec2Sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function vec2Scale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

export function vec2Dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function vec2Cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function vec2CrossScalar(w, v) {
  return { x: -w * v.y, y: w * v.x };
}

export function vec2ScalarCross(v, w) {
  return { x: w * v.y, y: -w * v.x };
}

export function vec2LengthSq(v) {
  return v.x * v.x + v.y * v.y;
}

export function vec2Length(v) {
  return Math.hypot(v.x, v.y);
}

export function vec2Normalize(v) {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-9) return { x: 0, y: 0 };
  const inv = 1 / len;
  return { x: v.x * inv, y: v.y * inv };
}

export function vec2Rotate(v, radians) {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: v.x * cos - v.y * sin,
    y: v.x * sin + v.y * cos,
  };
}

export function vec2Distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// ---------------------------------------------------------------- Rigid Body

let nextRigidBodyId = 1;

export class RigidBody {
  constructor(options = {}) {
    this.id = nextRigidBodyId++;
    this.name = options.name || `body_${this.id}`;
    this.shapeType = options.shapeType || 'polygon'; // 'circle' | 'polygon'
    this.position = vec2(options.x ?? 0, options.y ?? 0);
    this.angle = options.angle ?? 0;
    this.velocity = vec2(options.vx ?? 0, options.vy ?? 0);
    this.angularVelocity = options.angularVelocity ?? 0;
    this.force = vec2(0, 0);
    this.torque = 0;
    this.isStatic = Boolean(options.isStatic);

    this.friction = options.friction ?? 0.5;
    this.restitution = options.restitution ?? 0.2;
    this.materialKey = options.materialKey || 'metal';
    this.partKind = options.partKind || 'block';

    this.health = options.health ?? 100;
    this.maxHealth = options.maxHealth ?? this.health;
    this.destroyed = false;
    this.lastImpulse = 0;

    this.radius = options.radius ?? 20;
    this.localVertices = [];
    this.worldVertices = [];
    this.normals = [];
    this.aabb = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

    this.isSleeping = false;
    this.sleepTimer = 0;
    this.motionMetric = 50.0;

    // Fast-motion streak trail (history of positions)
    this.motionTrail = [];
    this.maxTrailLength = 5;

    // Procedural crack seed offsets for rendering cracks upon damage
    this.crackSeed = options.crackSeed ?? (this.id * 7919);

    if (this.shapeType === 'circle') {
      this.area = Math.PI * this.radius * this.radius;
      this.density = options.density ?? 1.0;
      if (this.isStatic) {
        this.mass = 0;
        this.inverseMass = 0;
        this.inertia = 0;
        this.inverseInertia = 0;
      } else {
        this.mass = this.density * this.area;
        this.inverseMass = 1 / this.mass;
        this.inertia = 0.5 * this.mass * this.radius * this.radius;
        this.inverseInertia = 1 / this.inertia;
      }
    } else {
      // Polygon shape
      const rawVerts = options.vertices || [
        { x: -20, y: -20 },
        { x: 20, y: -20 },
        { x: 20, y: 20 },
        { x: -20, y: 20 },
      ];
      this.initPolygonGeometry(rawVerts, options.density ?? 1.0);
    }

    this.updateWorldGeometry();
  }

  initPolygonGeometry(rawVertices, density) {
    this.density = density;
    const count = rawVertices.length;

    // Compute area and centroid
    let area = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < count; i++) {
      const p1 = rawVertices[i];
      const p2 = rawVertices[(i + 1) % count];
      const cross = p1.x * p2.y - p2.x * p1.y;
      area += cross;
      cx += (p1.x + p2.x) * cross;
      cy += (p1.y + p2.y) * cross;
    }
    area *= 0.5;

    // If winding is clockwise, reverse to counter-clockwise
    let orderedVertices = rawVertices.map(v => vec2(v.x, v.y));
    if (area < 0) {
      area = -area;
      orderedVertices.reverse();
    }
    this.area = Math.max(area, 1.0);

    const invSixArea = 1 / (6 * area);
    cx *= invSixArea;
    cy *= invSixArea;

    // Center vertices at centroid (0, 0)
    this.localVertices = orderedVertices.map(v => vec2(v.x - cx, v.y - cy));

    if (this.isStatic) {
      this.mass = 0;
      this.inverseMass = 0;
      this.inertia = 0;
      this.inverseInertia = 0;
    } else {
      this.mass = this.density * this.area;
      this.inverseMass = 1 / this.mass;

      // Moment of inertia for polygon
      let inertiaSum = 0;
      for (let i = 0; i < count; i++) {
        const p1 = this.localVertices[i];
        const p2 = this.localVertices[(i + 1) % count];
        const cross = Math.abs(p1.x * p2.y - p2.x * p1.y);
        const term = (p1.x * p1.x + p1.x * p2.x + p2.x * p2.x) + (p1.y * p1.y + p1.y * p2.y + p2.y * p2.y);
        inertiaSum += cross * term;
      }
      this.inertia = (this.density / 12) * inertiaSum;
      if (this.inertia < 1e-4) this.inertia = 1.0;
      this.inverseInertia = 1 / this.inertia;
    }
  }

  updateWorldGeometry() {
    if (this.shapeType === 'circle') {
      const r = this.radius;
      this.aabb.minX = this.position.x - r;
      this.aabb.minY = this.position.y - r;
      this.aabb.maxX = this.position.x + r;
      this.aabb.maxY = this.position.y + r;
      return;
    }

    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const count = this.localVertices.length;

    if (this.worldVertices.length !== count) {
      this.worldVertices = new Array(count).fill(null).map(() => vec2(0, 0));
      this.normals = new Array(count).fill(null).map(() => vec2(0, 0));
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < count; i++) {
      const lv = this.localVertices[i];
      const wx = this.position.x + (lv.x * cos - lv.y * sin);
      const wy = this.position.y + (lv.x * sin + lv.y * cos);

      this.worldVertices[i].x = wx;
      this.worldVertices[i].y = wy;

      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }

    for (let i = 0; i < count; i++) {
      const p1 = this.worldVertices[i];
      const p2 = this.worldVertices[(i + 1) % count];
      const edgeX = p2.x - p1.x;
      const edgeY = p2.y - p1.y;
      const len = Math.hypot(edgeX, edgeY);
      if (len > 1e-9) {
        // Outward normal for CCW winding: (edgeY, -edgeX)
        this.normals[i].x = edgeY / len;
        this.normals[i].y = -edgeX / len;
      } else {
        this.normals[i].x = 0;
        this.normals[i].y = -1;
      }
    }

    this.aabb.minX = minX;
    this.aabb.minY = minY;
    this.aabb.maxX = maxX;
    this.aabb.maxY = maxY;
  }

  localToWorldPoint(localPoint) {
    const rot = vec2Rotate(localPoint, this.angle);
    return vec2Add(this.position, rot);
  }

  worldToLocalPoint(worldPoint) {
    const rel = vec2Sub(worldPoint, this.position);
    return vec2Rotate(rel, -this.angle);
  }

  applyForce(forceVec, worldPoint) {
    if (this.isStatic) return;
    this.wake();
    this.force.x += forceVec.x;
    this.force.y += forceVec.y;
    if (worldPoint) {
      const r = vec2Sub(worldPoint, this.position);
      this.torque += vec2Cross(r, forceVec);
    }
  }

  applyImpulse(impulseVec, worldPoint) {
    if (this.isStatic) return;
    this.wake();
    this.velocity.x += impulseVec.x * this.inverseMass;
    this.velocity.y += impulseVec.y * this.inverseMass;
    if (worldPoint) {
      const r = vec2Sub(worldPoint, this.position);
      this.angularVelocity += vec2Cross(r, impulseVec) * this.inverseInertia;
    }
  }

  wake() {
    this.isSleeping = false;
    this.sleepTimer = 0;
  }

  sleep() {
    if (this.isStatic) return;
    this.isSleeping = true;
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.angularVelocity = 0;
  }
}

// ---------------------------------------------------------------- Collision Manifold

export class ContactPoint {
  constructor() {
    this.point = vec2(0, 0);
    this.localPointA = vec2(0, 0);
    this.localPointB = vec2(0, 0);
    this.normal = vec2(0, 0); // Points from bodyA to bodyB
    this.penetration = 0;
    this.normalImpulse = 0;
    this.tangentImpulse = 0;
    this.normalMass = 0;
    this.tangentMass = 0;
    this.bias = 0;
  }
}

export class ContactManifold {
  constructor(bodyA, bodyB) {
    this.bodyA = bodyA;
    this.bodyB = bodyB;
    this.contacts = [];
    this.friction = Math.sqrt(bodyA.friction * bodyB.friction);
    this.restitution = Math.max(bodyA.restitution, bodyB.restitution);
  }
}

// ---------------------------------------------------------------- Narrowphase Collision Tests

export function testCircleCircle(bodyA, bodyB) {
  const dx = bodyB.position.x - bodyA.position.x;
  const dy = bodyB.position.y - bodyA.position.y;
  const distSq = dx * dx + dy * dy;
  const radiusSum = bodyA.radius + bodyB.radius;

  if (distSq >= radiusSum * radiusSum) return null;

  const dist = Math.sqrt(distSq);
  const manifold = new ContactManifold(bodyA, bodyB);
  const contact = new ContactPoint();

  if (dist > 1e-6) {
    contact.normal.x = dx / dist;
    contact.normal.y = dy / dist;
  } else {
    contact.normal.x = 1;
    contact.normal.y = 0;
  }

  contact.penetration = radiusSum - dist;
  contact.point.x = bodyA.position.x + contact.normal.x * (bodyA.radius - contact.penetration * 0.5);
  contact.point.y = bodyA.position.y + contact.normal.y * (bodyA.radius - contact.penetration * 0.5);
  contact.localPointA = bodyA.worldToLocalPoint(contact.point);
  contact.localPointB = bodyB.worldToLocalPoint(contact.point);

  manifold.contacts.push(contact);
  return manifold;
}

export function testPolygonCircle(polyBody, circleBody, flipOrder = false) {
  const bodyA = flipOrder ? circleBody : polyBody;
  const bodyB = flipOrder ? polyBody : circleBody;
  const circlePos = circleBody.position;
  const verts = polyBody.worldVertices;
  const normals = polyBody.normals;
  const count = verts.length;

  let maxSep = -Infinity;
  let bestEdge = 0;

  for (let i = 0; i < count; i++) {
    const v = verts[i];
    const n = normals[i];
    const sep = (circlePos.x - v.x) * n.x + (circlePos.y - v.y) * n.y;
    if (sep > circleBody.radius) return null; // Separating axis found
    if (sep > maxSep) {
      maxSep = sep;
      bestEdge = i;
    }
  }

  const v1 = verts[bestEdge];
  const v2 = verts[(bestEdge + 1) % count];
  const edgeVec = vec2Sub(v2, v1);
  const edgeLenSq = vec2LengthSq(edgeVec);
  const toCircle = vec2Sub(circlePos, v1);
  const proj = edgeLenSq > 0 ? vec2Dot(toCircle, edgeVec) / edgeLenSq : 0;

  const manifold = new ContactManifold(bodyA, bodyB);
  const contact = new ContactPoint();

  if (proj <= 0) {
    // Voronoi region of vertex 1
    const dist = vec2Distance(circlePos, v1);
    if (dist >= circleBody.radius) return null;
    if (dist > 1e-6) {
      contact.normal = vec2Scale(vec2Sub(circlePos, v1), 1 / dist);
    } else {
      contact.normal = vec2Clone(normals[bestEdge]);
    }
    contact.penetration = circleBody.radius - dist;
    contact.point = vec2Clone(v1);
  } else if (proj >= 1) {
    // Voronoi region of vertex 2
    const dist = vec2Distance(circlePos, v2);
    if (dist >= circleBody.radius) return null;
    if (dist > 1e-6) {
      contact.normal = vec2Scale(vec2Sub(circlePos, v2), 1 / dist);
    } else {
      contact.normal = vec2Clone(normals[bestEdge]);
    }
    contact.penetration = circleBody.radius - dist;
    contact.point = vec2Clone(v2);
  } else {
    // Voronoi region of face bestEdge
    contact.normal = vec2Clone(normals[bestEdge]);
    contact.penetration = circleBody.radius - maxSep;
    contact.point = vec2Sub(circlePos, vec2Scale(contact.normal, circleBody.radius - contact.penetration * 0.5));
  }

  // Adjust normal direction based on bodyA / bodyB order
  if (flipOrder) {
    // BodyA is circle, BodyB is poly: normal must point from circle to poly
    contact.normal = vec2Scale(contact.normal, -1);
  }

  contact.localPointA = bodyA.worldToLocalPoint(contact.point);
  contact.localPointB = bodyB.worldToLocalPoint(contact.point);
  manifold.contacts.push(contact);
  return manifold;
}

function findMaxSeparation(polyA, polyB) {
  let maxSep = -Infinity;
  let bestIndex = 0;
  const countA = polyA.worldVertices.length;
  const countB = polyB.worldVertices.length;

  for (let i = 0; i < countA; i++) {
    const n = polyA.normals[i];
    const va = polyA.worldVertices[i];
    let minSepOnFace = Infinity;

    for (let j = 0; j < countB; j++) {
      const vb = polyB.worldVertices[j];
      const sep = (vb.x - va.x) * n.x + (vb.y - va.y) * n.y;
      if (sep < minSepOnFace) minSepOnFace = sep;
    }

    if (minSepOnFace > maxSep) {
      maxSep = minSepOnFace;
      bestIndex = i;
    }
  }

  return { separation: maxSep, faceIndex: bestIndex };
}

function clipSegmentToLine(p1, p2, normal, offset) {
  const points = [];
  const d1 = vec2Dot(normal, p1) - offset;
  const d2 = vec2Dot(normal, p2) - offset;

  if (d1 <= 0) points.push(p1);
  if (d2 <= 0) points.push(p2);

  if (d1 * d2 < 0) {
    const alpha = d1 / (d1 - d2);
    const clipped = {
      x: p1.x + alpha * (p2.x - p1.x),
      y: p1.y + alpha * (p2.y - p1.y),
    };
    points.push(clipped);
  }

  return points;
}

export function testPolygonPolygon(bodyA, bodyB) {
  const queryA = findMaxSeparation(bodyA, bodyB);
  if (queryA.separation > 0) return null; // Separating axis found

  const queryB = findMaxSeparation(bodyB, bodyA);
  if (queryB.separation > 0) return null; // Separating axis found

  let refBody, incBody;
  let refIndex;
  let flipOrder = false;

  // Bias towards bodyA to reduce jitter
  if (queryB.separation > queryA.separation + 0.005) {
    refBody = bodyB;
    incBody = bodyA;
    refIndex = queryB.faceIndex;
    flipOrder = true;
  } else {
    refBody = bodyA;
    incBody = bodyB;
    refIndex = queryA.faceIndex;
  }

  const refCount = refBody.worldVertices.length;
  const incCount = incBody.worldVertices.length;

  const refV1 = refBody.worldVertices[refIndex];
  const refV2 = refBody.worldVertices[(refIndex + 1) % refCount];
  const refNormal = refBody.normals[refIndex];

  // Find incident edge (most anti-parallel face on incBody)
  let minDot = Infinity;
  let incIndex = 0;
  for (let i = 0; i < incCount; i++) {
    const dot = vec2Dot(refNormal, incBody.normals[i]);
    if (dot < minDot) {
      minDot = dot;
      incIndex = i;
    }
  }

  let incV1 = incBody.worldVertices[incIndex];
  let incV2 = incBody.worldVertices[(incIndex + 1) % incCount];

  // Clip incident edge against side plane 1
  const sideTangent = vec2Normalize(vec2Sub(refV2, refV1));
  const sideNormal1 = vec2Scale(sideTangent, -1);
  const sideOffset1 = -vec2Dot(sideTangent, refV1);
  let clipped = clipSegmentToLine(incV1, incV2, sideNormal1, sideOffset1);
  if (clipped.length < 2) return null;

  // Clip against side plane 2
  const sideOffset2 = vec2Dot(sideTangent, refV2);
  clipped = clipSegmentToLine(clipped[0], clipped[1], sideTangent, sideOffset2);
  if (clipped.length < 2) return null;

  // Keep points behind reference front plane
  const frontOffset = vec2Dot(refNormal, refV1);
  const manifold = new ContactManifold(bodyA, bodyB);

  for (let i = 0; i < clipped.length; i++) {
    const p = clipped[i];
    const separation = vec2Dot(refNormal, p) - frontOffset;
    if (separation <= 0) {
      const contact = new ContactPoint();
      contact.penetration = -separation;
      contact.point = vec2Sub(p, vec2Scale(refNormal, separation * 0.5));

      if (flipOrder) {
        // refBody is B, incBody is A. Normal must point from A to B
        contact.normal = vec2Scale(refNormal, -1);
      } else {
        // refBody is A, incBody is B. Normal points from A to B
        contact.normal = vec2Clone(refNormal);
      }

      contact.localPointA = bodyA.worldToLocalPoint(contact.point);
      contact.localPointB = bodyB.worldToLocalPoint(contact.point);
      manifold.contacts.push(contact);
    }
  }

  return manifold.contacts.length > 0 ? manifold : null;
}

export function testCollision(bodyA, bodyB) {
  if (bodyA.shapeType === 'circle' && bodyB.shapeType === 'circle') {
    return testCircleCircle(bodyA, bodyB);
  }
  if (bodyA.shapeType === 'polygon' && bodyB.shapeType === 'circle') {
    return testPolygonCircle(bodyA, bodyB, false);
  }
  if (bodyA.shapeType === 'circle' && bodyB.shapeType === 'polygon') {
    return testPolygonCircle(bodyB, bodyA, true);
  }
  return testPolygonPolygon(bodyA, bodyB);
}

// ---------------------------------------------------------------- Uniform Grid Broadphase

export class UniformGridBroadphase {
  constructor(cellSize = GRID_CELL_SIZE) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() {
    this.cells.clear();
  }

  getKey(cx, cy) {
    return `${cx}:${cy}`;
  }

  insert(body) {
    const inv = 1 / this.cellSize;
    const minCx = Math.floor(body.aabb.minX * inv);
    const maxCx = Math.floor(body.aabb.maxX * inv);
    const minCy = Math.floor(body.aabb.minY * inv);
    const maxCy = Math.floor(body.aabb.maxY * inv);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = this.getKey(cx, cy);
        let list = this.cells.get(key);
        if (!list) {
          list = [];
          this.cells.set(key, list);
        }
        list.push(body);
      }
    }
  }

  computePairs() {
    const pairs = [];
    const seen = new Set();

    for (const list of this.cells.values()) {
      const len = list.length;
      if (len < 2) continue;

      for (let i = 0; i < len; i++) {
        const a = list[i];
        for (let j = i + 1; j < len; j++) {
          const b = list[j];
          if (a.isStatic && b.isStatic) continue;
          if (a.isSleeping && b.isSleeping) continue;

          const first = a.id < b.id ? a : b;
          const second = a.id < b.id ? b : a;
          const pairKey = `${first.id}:${second.id}`;

          if (!seen.has(pairKey)) {
            seen.add(pairKey);

            // AABB overlap test before narrowphase
            if (
              first.aabb.minX <= second.aabb.maxX &&
              first.aabb.maxX >= second.aabb.minX &&
              first.aabb.minY <= second.aabb.maxY &&
              first.aabb.maxY >= second.aabb.minY
            ) {
              pairs.push([first, second]);
            }
          }
        }
      }
    }

    return pairs;
  }
}

// ---------------------------------------------------------------- Physics World

export class PhysicsWorld {
  constructor(seed = 42817) {
    this.random = new DeterministicRandom(seed);
    this.bodies = [];
    this.joints = [];
    this.broadphase = new UniformGridBroadphase(GRID_CELL_SIZE);
    this.manifolds = [];
    this.accumulator = 0;
    this.cachedManifolds = new Map();
    this.gravity = vec2Clone(GRAVITY);
    this.stepCount = 0;

    // Callbacks for events
    this.onImpact = null;
    this.onDestroyed = null;
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    const index = this.bodies.indexOf(body);
    if (index !== -1) {
      this.bodies.splice(index, 1);
    }
    // Remove attached joints
    for (let i = this.joints.length - 1; i >= 0; i--) {
      const joint = this.joints[i];
      if (joint.bodyA === body || joint.bodyB === body) {
        this.joints.splice(i, 1);
      }
    }
  }

  addJoint(joint) {
    this.joints.push(joint);
    return joint;
  }

  removeJoint(joint) {
    const index = this.joints.indexOf(joint);
    if (index !== -1) {
      this.joints.splice(index, 1);
    }
  }

  step(dt = FIXED_TIMESTEP) {
    this.stepCount++;

    // 1. Integrate forces and gravity
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isStatic || b.isSleeping) continue;

      b.velocity.x += (b.force.x * b.inverseMass + this.gravity.x) * dt;
      b.velocity.y += (b.force.y * b.inverseMass + this.gravity.y) * dt;
      b.angularVelocity += b.torque * b.inverseInertia * dt;

      // Small air damping
      b.velocity.x *= 0.9995;
      b.velocity.y *= 0.9995;
      b.angularVelocity *= 0.998;

      b.force.x = 0;
      b.force.y = 0;
      b.torque = 0;
      b.lastImpulse = 0;
    }

    // 2. Broadphase
    this.broadphase.clear();
    for (let i = 0; i < this.bodies.length; i++) {
      this.broadphase.insert(this.bodies[i]);
    }
    const candidatePairs = this.broadphase.computePairs();

    // 3. Narrowphase collision detection
    const newManifolds = [];
    for (let i = 0; i < candidatePairs.length; i++) {
      const [bodyA, bodyB] = candidatePairs[i];
      const manifold = testCollision(bodyA, bodyB);
      if (manifold && manifold.contacts.length > 0) {
        newManifolds.push(manifold);
      }
    }

    // 4. Warm-start matching from previous frame
    for (let i = 0; i < newManifolds.length; i++) {
      const m = newManifolds[i];
      const pairKey = `${m.bodyA.id}:${m.bodyB.id}`;
      const cached = this.cachedManifolds.get(pairKey);

      for (let j = 0; j < m.contacts.length; j++) {
        const c = m.contacts[j];

        // Prepare effective mass along normal and tangent
        const rA = vec2Sub(c.point, m.bodyA.position);
        const rB = vec2Sub(c.point, m.bodyB.position);

        const rnA = vec2Cross(rA, c.normal);
        const rnB = vec2Cross(rB, c.normal);
        const kNormal = m.bodyA.inverseMass + m.bodyB.inverseMass +
          rnA * rnA * m.bodyA.inverseInertia + rnB * rnB * m.bodyB.inverseInertia;
        c.normalMass = kNormal > 1e-9 ? 1 / kNormal : 0;

        const tangent = vec2(-c.normal.y, c.normal.x);
        const rtA = vec2Cross(rA, tangent);
        const rtB = vec2Cross(rB, tangent);
        const kTangent = m.bodyA.inverseMass + m.bodyB.inverseMass +
          rtA * rtA * m.bodyA.inverseInertia + rtB * rtB * m.bodyB.inverseInertia;
        c.tangentMass = kTangent > 1e-9 ? 1 / kTangent : 0;

        // Baumgarte position stabilization bias
        const penetrationError = Math.max(0, c.penetration - PENETRATION_SLOP);
        c.bias = (BAUMGARTE_BETA / dt) * penetrationError;

        // Restitution bias
        const relVel = vec2Sub(
          vec2Add(m.bodyB.velocity, vec2CrossScalar(m.bodyB.angularVelocity, rB)),
          vec2Add(m.bodyA.velocity, vec2CrossScalar(m.bodyA.angularVelocity, rA))
        );
        const normalVel = vec2Dot(relVel, c.normal);
        if (normalVel < -RESTITUTION_VELOCITY_THRESHOLD) {
          c.bias += -m.restitution * normalVel;
        }

        // Warm-starting: match with cached contact point
        if (cached && cached.contacts.length > 0) {
          let matched = null;
          let bestDistSq = 36.0; // match radius ~6px
          for (let k = 0; k < cached.contacts.length; k++) {
            const oldC = cached.contacts[k];
            const dSq = vec2LengthSq(vec2Sub(c.localPointA, oldC.localPointA));
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              matched = oldC;
            }
          }
          if (matched) {
            c.normalImpulse = matched.normalImpulse;
            c.tangentImpulse = matched.tangentImpulse;

            // Apply warm-starting impulse
            const P = vec2Add(vec2Scale(c.normal, c.normalImpulse), vec2Scale(tangent, c.tangentImpulse));
            if (!m.bodyA.isStatic) {
              m.bodyA.velocity.x -= P.x * m.bodyA.inverseMass;
              m.bodyA.velocity.y -= P.y * m.bodyA.inverseMass;
              m.bodyA.angularVelocity -= vec2Cross(rA, P) * m.bodyA.inverseInertia;
            }
            if (!m.bodyB.isStatic) {
              m.bodyB.velocity.x += P.x * m.bodyB.inverseMass;
              m.bodyB.velocity.y += P.y * m.bodyB.inverseMass;
              m.bodyB.angularVelocity += vec2Cross(rB, P) * m.bodyB.inverseInertia;
            }
          }
        }
      }
    }

    // 5. Initialize joints
    for (let i = 0; i < this.joints.length; i++) {
      if (this.joints[i].initVelocityConstraints) {
        this.joints[i].initVelocityConstraints(dt);
      }
    }

    // 6. Velocity solve iterations (contacts & joints)
    for (let iter = 0; iter < SOLVER_VELOCITY_ITERATIONS; iter++) {
      // Solve joints
      for (let i = 0; i < this.joints.length; i++) {
        if (this.joints[i].solveVelocityConstraints) {
          this.joints[i].solveVelocityConstraints(dt);
        }
      }

      // Solve contact manifolds
      for (let i = 0; i < newManifolds.length; i++) {
        const m = newManifolds[i];

        for (let j = 0; j < m.contacts.length; j++) {
          const c = m.contacts[j];
          const rA = vec2Sub(c.point, m.bodyA.position);
          const rB = vec2Sub(c.point, m.bodyB.position);
          const tangent = vec2(-c.normal.y, c.normal.x);

          // Friction solve (tangent)
          const relVel1 = vec2Sub(
            vec2Add(m.bodyB.velocity, vec2CrossScalar(m.bodyB.angularVelocity, rB)),
            vec2Add(m.bodyA.velocity, vec2CrossScalar(m.bodyA.angularVelocity, rA))
          );
          const vt = vec2Dot(relVel1, tangent);
          let deltaLambdaT = -vt * c.tangentMass;
          const maxFriction = m.friction * c.normalImpulse;
          const newTangentImpulse = Math.max(-maxFriction, Math.min(maxFriction, c.tangentImpulse + deltaLambdaT));
          deltaLambdaT = newTangentImpulse - c.tangentImpulse;
          c.tangentImpulse = newTangentImpulse;

          const Pt = vec2Scale(tangent, deltaLambdaT);
          if (!m.bodyA.isStatic) {
            m.bodyA.velocity.x -= Pt.x * m.bodyA.inverseMass;
            m.bodyA.velocity.y -= Pt.y * m.bodyA.inverseMass;
            m.bodyA.angularVelocity -= vec2Cross(rA, Pt) * m.bodyA.inverseInertia;
          }
          if (!m.bodyB.isStatic) {
            m.bodyB.velocity.x += Pt.x * m.bodyB.inverseMass;
            m.bodyB.velocity.y += Pt.y * m.bodyB.inverseMass;
            m.bodyB.angularVelocity += vec2Cross(rB, Pt) * m.bodyB.inverseInertia;
          }

          // Normal impulse solve
          const relVel2 = vec2Sub(
            vec2Add(m.bodyB.velocity, vec2CrossScalar(m.bodyB.angularVelocity, rB)),
            vec2Add(m.bodyA.velocity, vec2CrossScalar(m.bodyA.angularVelocity, rA))
          );
          const vn = vec2Dot(relVel2, c.normal);
          let deltaLambdaN = -(vn - c.bias) * c.normalMass;
          const newNormalImpulse = Math.max(0, c.normalImpulse + deltaLambdaN);
          deltaLambdaN = newNormalImpulse - c.normalImpulse;
          c.normalImpulse = newNormalImpulse;

          const Pn = vec2Scale(c.normal, deltaLambdaN);
          if (!m.bodyA.isStatic) {
            m.bodyA.velocity.x -= Pn.x * m.bodyA.inverseMass;
            m.bodyA.velocity.y -= Pn.y * m.bodyA.inverseMass;
            m.bodyA.angularVelocity -= vec2Cross(rA, Pn) * m.bodyA.inverseInertia;
          }
          if (!m.bodyB.isStatic) {
            m.bodyB.velocity.x += Pn.x * m.bodyB.inverseMass;
            m.bodyB.velocity.y += Pn.y * m.bodyB.inverseMass;
            m.bodyB.angularVelocity += vec2Cross(rB, Pn) * m.bodyB.inverseInertia;
          }

          // Track peak impulse on bodies
          m.bodyA.lastImpulse = Math.max(m.bodyA.lastImpulse, c.normalImpulse);
          m.bodyB.lastImpulse = Math.max(m.bodyB.lastImpulse, c.normalImpulse);

          // Wake sleeping bodies on noticeable collision
          if (c.normalImpulse > 2.0) {
            if (m.bodyA.isSleeping) m.bodyA.wake();
            if (m.bodyB.isSleeping) m.bodyB.wake();
          }
        }
      }
    }

    // 7. Store new manifolds in cache
    this.cachedManifolds.clear();
    for (let i = 0; i < newManifolds.length; i++) {
      const m = newManifolds[i];
      this.cachedManifolds.set(`${m.bodyA.id}:${m.bodyB.id}`, m);
    }
    this.manifolds = newManifolds;

    // 8. Integrate positions and evaluate sleep
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isStatic || b.isSleeping) continue;

      b.position.x += b.velocity.x * dt;
      b.position.y += b.velocity.y * dt;
      b.angle += b.angularVelocity * dt;
      b.updateWorldGeometry();

      // Motion trail for fast motion streaks
      const speedSq = b.velocity.x * b.velocity.x + b.velocity.y * b.velocity.y;
      if (speedSq > 24000) {
        b.motionTrail.unshift({ x: b.position.x, y: b.position.y, angle: b.angle });
        if (b.motionTrail.length > b.maxTrailLength) b.motionTrail.pop();
      } else if (b.motionTrail.length > 0) {
        b.motionTrail.pop();
      }

      // Sleeping evaluation
      const linearSpeed = Math.hypot(b.velocity.x, b.velocity.y);
      const angularSpeed = Math.abs(b.angularVelocity);

      if (linearSpeed < SLEEP_LINEAR_TOLERANCE && angularSpeed < SLEEP_ANGULAR_TOLERANCE) {
        b.sleepTimer += dt;
        if (b.sleepTimer >= SLEEP_TIME_REQUIRED) {
          b.sleep();
        }
      } else {
        b.sleepTimer = 0;
      }
    }

    // 9. Fire collision impact events
    if (this.onImpact) {
      for (let i = 0; i < newManifolds.length; i++) {
        const m = newManifolds[i];
        for (let j = 0; j < m.contacts.length; j++) {
          const c = m.contacts[j];
          if (c.normalImpulse > 5.0) {
            this.onImpact(m.bodyA, m.bodyB, c.point, c.normalImpulse);
          }
        }
      }
    }
  }

  update(wallDeltaSeconds) {
    this.accumulator += Math.min(wallDeltaSeconds, 0.2);
    let steps = 0;
    while (this.accumulator >= FIXED_TIMESTEP && steps < MAX_SUBSTEPS) {
      this.step(FIXED_TIMESTEP);
      this.accumulator -= FIXED_TIMESTEP;
      steps++;
    }
  }

  wakeAll() {
    for (let i = 0; i < this.bodies.length; i++) {
      this.bodies[i].wake();
    }
  }
}
