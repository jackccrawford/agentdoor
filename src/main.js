import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { Field } from './field.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';

// ---- Tunables ----
const DEPTH_PER_UNIT = 0.45;   // metres of "depth" per world unit travelled
const DEEP_AT = 2600;          // depth (m) considered fully deep (drives difficulty 0..1)
const LIGHT_DRAIN = 0.045;     // bioluminescence lost per second (forces you to feed)
const FEED_GAIN = 0.085;       // light gained per plankton
const HIT_LOSS = 0.22;         // light lost per predator touch

class Game {
  constructor() {
    this.world = new World(document.getElementById('app'));
    this.player = new Player(this.world.scene);
    this.field = new Field(this.world.scene);
    this.audio = new Audio();
    this.hud = new HUD();

    this.state = 'start';
    this.score = 0;
    this.depth = 0;
    this.clock = new THREE.Clock();
    this._camInit = false;

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  begin() {
    this.audio.start();
    this.score = 0;
    this.depth = 0;
    this.player.reset();
    this.field.reset(this.player.position, this.player.forward);
    this._placeCameraBehind(true);
    this.audio.revive();
    this.hud.showGame();
    this.state = 'playing';
  }

  die() {
    this.state = 'dead';
    this.audio.death();
    this.hud.showGameOver(this.score, Math.floor(this.depth));
  }

  _placeCameraBehind(snap = false) {
    // Desired camera sits behind and slightly above the creature, in its local frame.
    const offset = new THREE.Vector3(0, 1.7, 7).applyQuaternion(this.player.quaternion);
    const desired = this.player.position.clone().add(offset);
    const cam = this.world.camera;
    if (snap || !this._camInit) {
      cam.position.copy(desired);
      this._camInit = true;
    } else {
      cam.position.lerp(desired, Math.min(1, this._dt * 4));
    }
    // Look a little ahead of the creature so you can see what's coming.
    const look = this.player.position.clone().addScaledVector(this.player.forward, 4);
    cam.lookAt(look);
  }

  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.05); // clamp big frame gaps
    this._dt = dt;
    const t = this.clock.elapsedTime;

    if (this.state === 'playing') {
      this.player.update(dt, t);

      // Passive drain — your light is always going out.
      this.player.light = Math.max(0, this.player.light - LIGHT_DRAIN * dt);

      const depth01 = Math.min(1, this.depth / DEEP_AT);
      const ev = this.field.update(dt, t, this.player, this.player.forward, depth01);

      if (ev.collected > 0) {
        // Score per plankton scales with depth — deeper light is worth more.
        const value = Math.round(10 * (1 + depth01 * 4)) * ev.collected;
        this.score += value;
        this.player.feed(FEED_GAIN * ev.collected);
        for (let i = 0; i < ev.collected; i++) this.audio.collect();
      }
      if (ev.hit) {
        this.player.damage(HIT_LOSS);
        this.audio.hit();
      }

      this.depth += this.player.speed * dt * DEPTH_PER_UNIT;

      if (!this.player.alive) this.die();

      this._placeCameraBehind();
      this.world.update(this.world.camera.position, depth01, this.player.light);
      this.hud.update(this.score, Math.floor(this.depth), this.player.light);
    } else {
      // On menus, keep the world breathing slowly so it's never static.
      this.player.update(dt * 0.4, t);
      const depth01 = Math.min(1, this.depth / DEEP_AT);
      this.field.update(dt, t, this.player, this.player.forward, depth01);
      this._placeCameraBehind();
      this.world.update(this.world.camera.position, depth01 * 0.5, this.player.light);
    }

    this.world.render();
  }
}

// Kick off once the first frame can paint (lets the "SUBMERGING…" show briefly).
window.addEventListener('load', () => {
  const game = new Game();
  // Reveal the title after the scene is warm.
  setTimeout(() => game.hud.ready(() => game.begin()), 400);
});
