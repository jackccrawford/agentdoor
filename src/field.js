import * as THREE from 'three';
import { glowTexture } from './sprite.js';

// Reused scratch objects (never allocate inside the loop).
const _dummy = new THREE.Object3D();
const _v = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

function basisFromForward(forward) {
  _right.crossVectors(forward, _worldUp);
  if (_right.lengthSq() < 1e-4) _right.set(1, 0, 0);
  _right.normalize();
  _up.crossVectors(_right, forward).normalize();
}

// Uniform-random point on a disc a given distance ahead of the player.
function discAhead(out, player, forward, aheadMin, aheadMax, radius) {
  basisFromForward(forward);
  const ahead = aheadMin + Math.random() * (aheadMax - aheadMin);
  const ang = Math.random() * Math.PI * 2;
  const rad = Math.sqrt(Math.random()) * radius;
  out.copy(player).addScaledVector(forward, ahead);
  out.addScaledVector(_right, Math.cos(ang) * rad);
  out.addScaledVector(_up, Math.sin(ang) * rad);
  return out;
}

export class Field {
  constructor(scene) {
    this.scene = scene;
    this.collectRadius = 1.5;
    this.hitRadius = 1.9;
    this._buildAmbient();
    this._buildCollectibles();
    this._buildPredators();
    this._buildBurst();
  }

  // ---- Ambient glowing plankton: pure atmosphere, no collision ----
  _buildAmbient() {
    this.AMBIENT = 620;
    const geo = new THREE.SphereGeometry(0.05, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0x4fd8c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ambient = new THREE.InstancedMesh(geo, mat, this.AMBIENT);
    this.ambient.frustumCulled = false;
    this.ambientData = [];
    for (let i = 0; i < this.AMBIENT; i++) {
      this.ambientData.push({ pos: new THREE.Vector3(), phase: Math.random() * 6.28, scale: 0.5 + Math.random() * 1.6 });
    }
    this.scene.add(this.ambient);
  }

  // ---- Collectible plankton: the food, the score, the light ----
  _buildCollectibles() {
    this.COLLECT = 95;
    const geo = new THREE.IcosahedronGeometry(0.22, 1);
    this.collectMat = new THREE.MeshStandardMaterial({
      color: 0x0c3a32, emissive: new THREE.Color(0x8effd6), emissiveIntensity: 3.0, roughness: 0.4, metalness: 0,
    });
    this.collect = new THREE.InstancedMesh(geo, this.collectMat, this.COLLECT);
    this.collect.frustumCulled = false;
    this.collectData = [];
    for (let i = 0; i < this.COLLECT; i++) {
      this.collectData.push({ pos: new THREE.Vector3(), phase: Math.random() * 6.28, scale: 1 });
    }
    this.scene.add(this.collect);
  }

  // ---- Predators: dark bodies, warm lures, slow menace ----
  _buildPredators() {
    this.PRED = 18;
    this.predators = [];
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x05101a, emissive: 0x081820, roughness: 0.85, metalness: 0.1 });
    for (let i = 0; i < this.PRED; i++) {
      const g = new THREE.Group();
      // Elongated dark body.
      const body = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), bodyMat.clone());
      body.scale.set(1, 0.85, 1.7);
      g.add(body);
      // Tail fin.
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 8), bodyMat.clone());
      tail.position.z = 1.7; tail.rotation.x = -Math.PI / 2;
      g.add(tail);
      // The lure — the only thing you can see coming.
      const lureMat = new THREE.MeshStandardMaterial({ color: 0x200800, emissive: new THREE.Color(0xff6a30), emissiveIntensity: 4 });
      const lure = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lureMat);
      lure.position.set(0, 0.5, -1.5);
      g.add(lure);
      const lureLight = new THREE.PointLight(0xff6a30, 3, 9, 2);
      lure.add(lureLight);

      g.userData = { vel: new THREE.Vector3(), active: false, lure, lureMat, body, phase: Math.random() * 6.28 };
      g.visible = false;
      this.scene.add(g);
      this.predators.push(g);
    }
  }

  // ---- Collect burst: a quick spark pop when you eat plankton ----
  _buildBurst() {
    this.BURST = 90;
    this.burstPos = new Float32Array(this.BURST * 3);
    this.burstVel = [];
    this.burstLife = new Float32Array(this.BURST);
    this.burstHead = 0;
    for (let i = 0; i < this.BURST; i++) { this.burstVel.push(new THREE.Vector3()); this.burstPos[i * 3] = 9999; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xcffff0, size: 0.4, map: glowTexture(), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.burst = new THREE.Points(geo, mat);
    this.burst.frustumCulled = false;
    this.scene.add(this.burst);
  }

  _spawnBurst(pos) {
    for (let k = 0; k < 12; k++) {
      const i = this.burstHead;
      this.burstPos[i * 3] = pos.x; this.burstPos[i * 3 + 1] = pos.y; this.burstPos[i * 3 + 2] = pos.z;
      this.burstVel[i].set((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(4);
      this.burstLife[i] = 1;
      this.burstHead = (this.burstHead + 1) % this.BURST;
    }
  }

  reset(player, forward) {
    for (let i = 0; i < this.AMBIENT; i++) discAhead(this.ambientData[i].pos, player, forward, -30, 70, 34);
    for (let i = 0; i < this.COLLECT; i++) discAhead(this.collectData[i].pos, player, forward, 5, 75, 24);
    for (const p of this.predators) p.userData.active = false, p.visible = false;
    this._predTimer = 0;
  }

  // Returns { collected:int, hit:bool } for this frame.
  update(dt, t, player, forward, depth01) {
    const result = { collected: 0, hit: false };
    const playerPos = player.position;

    // --- Ambient plankton: drift + recycle, write instance matrices ---
    for (let i = 0; i < this.AMBIENT; i++) {
      const d = this.ambientData[i];
      _v.subVectors(d.pos, playerPos);
      if (_v.dot(forward) < -22) discAhead(d.pos, playerPos, forward, 50, 75, 34);
      const s = d.scale * (0.6 + 0.4 * Math.sin(t * 2 + d.phase));
      _dummy.position.copy(d.pos);
      _dummy.scale.setScalar(s);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.ambient.setMatrixAt(i, _dummy.matrix);
    }
    this.ambient.instanceMatrix.needsUpdate = true;

    // --- Collectibles: collision, recycle, pulse ---
    const collectR2 = this.collectRadius * this.collectRadius;
    for (let i = 0; i < this.COLLECT; i++) {
      const d = this.collectData[i];
      _v.subVectors(d.pos, playerPos);
      const distSq = _v.lengthSq();
      const along = _v.dot(forward);
      if (distSq < collectR2) {
        result.collected++;
        this._spawnBurst(d.pos);
        discAhead(d.pos, playerPos, forward, 45, 78, 24);
      } else if (along < -14) {
        discAhead(d.pos, playerPos, forward, 45, 78, 24);
      }
      const pulse = 0.8 + 0.45 * Math.sin(t * 4 + d.phase);
      _dummy.position.copy(d.pos);
      _dummy.scale.setScalar(pulse);
      _dummy.rotation.set(t * 0.5 + d.phase, t * 0.7, 0);
      _dummy.updateMatrix();
      this.collect.setMatrixAt(i, _dummy.matrix);
    }
    this.collect.instanceMatrix.needsUpdate = true;

    // --- Predators: spawn rate & speed climb with depth ---
    const targetActive = Math.min(this.PRED, 3 + Math.floor(depth01 * 15));
    this._predTimer -= dt;
    let activeCount = 0;
    for (const p of this.predators) if (p.userData.active) activeCount++;
    if (activeCount < targetActive && this._predTimer <= 0) {
      const p = this.predators.find((x) => !x.userData.active);
      if (p) {
        discAhead(p.position, playerPos, forward, 40, 70, 20);
        p.userData.active = true;
        p.visible = true;
        p.userData.vel.copy(forward).multiplyScalar(-2).add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0));
        this._predTimer = 0.5;
      }
    }

    const hitR2 = this.hitRadius * this.hitRadius;
    const predSpeed = 2.2 + depth01 * 5.5;
    for (const p of this.predators) {
      if (!p.userData.active) continue;
      _v.subVectors(playerPos, p.position);
      const distSq = _v.lengthSq();
      const along = _v.clone().dot(forward);

      // Slow homing when the player is within sensing range — the menace.
      if (distSq < 400) {
        _v.normalize();
        p.userData.vel.addScaledVector(_v, dt * predSpeed * 0.6);
      }
      p.userData.vel.clampLength(0, predSpeed);
      p.position.addScaledVector(p.userData.vel, dt);
      // Face travel direction.
      _dummy.position.copy(p.position);
      _dummy.lookAt(_v.copy(p.position).add(p.userData.vel));
      p.quaternion.slerp(_dummy.quaternion, Math.min(1, dt * 2));

      // Lure pulse.
      p.userData.lureMat.emissiveIntensity = 3 + Math.sin(t * 5 + p.userData.phase) * 1.5;

      if (distSq < hitR2) {
        result.hit = true;
        // Knock the predator away so a single touch isn't an instant chain-death.
        p.userData.vel.addScaledVector(_v.subVectors(p.position, playerPos).normalize(), predSpeed * 3);
      }
      // Recycle when well behind.
      if (along < -1 && _v.subVectors(p.position, playerPos).dot(forward) < -26) {
        p.userData.active = false;
        p.visible = false;
      }
    }

    this._updateBurst(dt);
    return result;
  }

  _updateBurst(dt) {
    for (let i = 0; i < this.BURST; i++) {
      if (this.burstLife[i] <= 0) continue;
      this.burstLife[i] -= dt * 1.6;
      this.burstPos[i * 3] += this.burstVel[i].x * dt;
      this.burstPos[i * 3 + 1] += this.burstVel[i].y * dt;
      this.burstPos[i * 3 + 2] += this.burstVel[i].z * dt;
      this.burstVel[i].multiplyScalar(0.92);
      if (this.burstLife[i] <= 0) this.burstPos[i * 3] = 9999;
    }
    this.burst.geometry.attributes.position.needsUpdate = true;
  }
}
