import * as THREE from 'three';
import { glowTexture } from './sprite.js';

const FORWARD = new THREE.Vector3(0, 0, -1);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Steering accumulators (radians). Built into a stable YXZ quaternion each frame.
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.mouse = new THREE.Vector2(0, 0); // -1..1 from screen center
    this.boosting = false;

    this.baseSpeed = 13;
    this.speed = this.baseSpeed;
    this.position = this.group.position;
    this.forward = FORWARD.clone();
    this.quaternion = new THREE.Quaternion();

    this.light = 0.5; // 0..1 bioluminescence
    this.alive = true;
    this.distance = 0;
    this._hitFlash = 0;

    this._buildCreature();
    this._buildTrail();
    this._bindInput();
  }

  _buildCreature() {
    // Glowing inner core — the source of the light.
    const coreGeo = new THREE.IcosahedronGeometry(0.55, 2);
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x0d2a33,
      emissive: new THREE.Color(0x6ff0ff),
      emissiveIntensity: 2.4,
      roughness: 0.3,
      metalness: 0.0,
    });
    this.core = new THREE.Mesh(coreGeo, this.coreMat);
    this.group.add(this.core);

    // Translucent outer bell (the jellyfish body), additive so it glows at the rim.
    const bellGeo = new THREE.SphereGeometry(1.05, 24, 16);
    this.bellMat = new THREE.MeshBasicMaterial({
      color: 0x2bb6d6,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.bell = new THREE.Mesh(bellGeo, this.bellMat);
    this.group.add(this.bell);

    // Trailing tentacles — thin glowing lines that lag behind the body.
    this.tentacles = [];
    const tentMat = new THREE.LineBasicMaterial({
      color: 0x6ff0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 7; i++) {
      const pts = [];
      for (let j = 0; j < 6; j++) pts.push(new THREE.Vector3(0, 0, 0));
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(g, tentMat.clone());
      const a = (i / 7) * Math.PI * 2;
      line.userData = { angle: a, radius: 0.35 + Math.random() * 0.18, len: 1.6 + Math.random() * 0.9 };
      this.group.add(line);
      this.tentacles.push(line);
    }

    // The point light the player carries — the only thing that reveals nearby predators.
    this.pointLight = new THREE.PointLight(0x8ff6ff, 18, 42, 1.6);
    this.group.add(this.pointLight);
  }

  _buildTrail() {
    // Bubble/spark trail left in the water behind the creature.
    this.TRAIL = 220;
    this.trailPos = new Float32Array(this.TRAIL * 3);
    this.trailHead = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x7fe6ff, size: 0.34, map: glowTexture(), transparent: true, opacity: 0.32,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.trail = new THREE.Points(geo, mat);
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);
    // seed offscreen
    for (let i = 0; i < this.TRAIL * 3; i++) this.trailPos[i] = 9999;
  }

  _bindInput() {
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
    const down = () => { this.boosting = true; };
    const up = () => { this.boosting = false; };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', (e) => { if (e.code === 'Space') this.boosting = true; });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.boosting = false; });
  }

  reset() {
    this.group.position.set(0, 0, 0);
    this.yaw = this.pitch = this.roll = 0;
    this.light = 0.5;
    this.alive = true;
    this.distance = 0;
    this.speed = this.baseSpeed;
    this._hitFlash = 0;
    for (let i = 0; i < this.TRAIL * 3; i++) this.trailPos[i] = 9999;
  }

  damage(amount) {
    this.light = Math.max(0, this.light - amount);
    this._hitFlash = 1;
    if (this.light <= 0) this.alive = false;
  }

  feed(amount) {
    this.light = Math.min(1, this.light + amount);
  }

  update(dt, t) {
    // --- Steering: mouse offset becomes turn rate, with a dead zone near center. ---
    const dz = 0.06;
    const mx = Math.abs(this.mouse.x) < dz ? 0 : this.mouse.x;
    const my = Math.abs(this.mouse.y) < dz ? 0 : this.mouse.y;
    const turn = 1.7;
    this.yaw -= mx * turn * dt;
    this.pitch -= my * turn * dt;
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch)); // clamp so we never flip
    // Bank into turns for that swooping feel.
    this.roll += ((-mx * 0.5) - this.roll) * Math.min(1, dt * 5);

    const e = new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ');
    this.quaternion.setFromEuler(e);
    this.group.quaternion.copy(this.quaternion);

    this.forward.copy(FORWARD).applyQuaternion(this.quaternion);

    // --- Movement ---
    const target = this.boosting ? this.baseSpeed * 1.9 : this.baseSpeed;
    this.speed += (target - this.speed) * Math.min(1, dt * 3);
    this.group.position.addScaledVector(this.forward, this.speed * dt);
    this.distance += this.speed * dt;

    // --- Creature animation ---
    const pulse = 1 + Math.sin(t * 3.2) * 0.07;
    this.bell.scale.setScalar(pulse * (this.boosting ? 1.12 : 1.0));
    this.core.rotation.y += dt * 0.8;
    this.core.rotation.x += dt * 0.5;

    // Light drives every glowing surface + the carried light.
    const lit = 0.15 + this.light * 1.7;
    this.coreMat.emissiveIntensity = lit + (this._hitFlash > 0 ? this._hitFlash * 3 : 0);
    this.pointLight.intensity = 4 + this.light * 22;
    this.pointLight.distance = 26 + this.light * 26;
    this.bellMat.opacity = 0.12 + this.light * 0.22;
    // Hit flash tints toward red briefly.
    if (this._hitFlash > 0) {
      this.coreMat.emissive.setRGB(1, 0.2 + (1 - this._hitFlash) * 0.5, 0.2 + (1 - this._hitFlash) * 0.7);
      this._hitFlash = Math.max(0, this._hitFlash - dt * 2.2);
    } else {
      this.coreMat.emissive.setHex(0x6ff0ff);
    }

    this._animateTentacles(dt, t);
    this._updateTrail();
  }

  _animateTentacles(dt, t) {
    for (const line of this.tentacles) {
      const { angle, radius, len } = line.userData;
      const arr = line.geometry.attributes.position.array;
      for (let j = 0; j < 6; j++) {
        const f = j / 5;
        const sway = Math.sin(t * 4 - j * 0.9 + angle) * 0.12 * f;
        arr[j * 3 + 0] = Math.cos(angle) * radius * (1 - f * 0.3) + sway;
        arr[j * 3 + 1] = Math.sin(angle) * radius * (1 - f * 0.3) + sway * 0.5;
        arr[j * 3 + 2] = 0.4 + f * len; // stream out the back (+z in local space)
      }
      line.geometry.attributes.position.needsUpdate = true;
    }
  }

  _updateTrail() {
    // Drop a bubble slightly behind the bell each frame.
    const back = this.forward.clone().multiplyScalar(-1.1).add(this.group.position);
    this.trailPos[this.trailHead * 3 + 0] = back.x + (Math.random() - 0.5) * 0.3;
    this.trailPos[this.trailHead * 3 + 1] = back.y + (Math.random() - 0.5) * 0.3;
    this.trailPos[this.trailHead * 3 + 2] = back.z + (Math.random() - 0.5) * 0.3;
    this.trailHead = (this.trailHead + 1) % this.TRAIL;
    this.trail.geometry.attributes.position.needsUpdate = true;
  }
}
