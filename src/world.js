import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { glowTexture } from './sprite.js';

// Deep-water palette, shading from near-surface teal to abyssal indigo.
const SURFACE = new THREE.Color(0x0a3a52);
const ABYSS = new THREE.Color(0x01030a);

export class World {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Exponential fog is what sells "murky water" — density rises as we descend.
    this.fog = new THREE.FogExp2(0x04141f, 0.018);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 600);
    this.camera.position.set(0, 2, 10);

    this._buildLighting();
    this._buildBackdrop();
    this._buildMarineSnow();
    this._buildComposer();

    this._tmpColor = new THREE.Color();
    window.addEventListener('resize', () => this._onResize());
  }

  _buildLighting() {
    // Faint cold ambient so geometry isn't pure black where the player's light can't reach.
    this.scene.add(new THREE.AmbientLight(0x10303f, 0.5));
    // A dim hemisphere implies distant surface light from above, sea floor below.
    const hemi = new THREE.HemisphereLight(0x2b6f8c, 0x000308, 0.45);
    this.scene.add(hemi);
  }

  _buildBackdrop() {
    // A large inverted sphere with a vertical gradient: light above, dark below.
    // Brightness is scaled down as the player descends, so the surface "fades out."
    const geo = new THREE.SphereGeometry(400, 32, 16);
    this.backdropMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x12506e) },
        uBottom: { value: new THREE.Color(0x01030a) },
        uBrightness: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying float vY;
        void main() {
          vY = normalize(position).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vY;
        uniform vec3 uTop;
        uniform vec3 uBottom;
        uniform float uBrightness;
        void main() {
          float t = smoothstep(-0.15, 0.65, vY);
          vec3 col = mix(uBottom, uTop, t) * uBrightness;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.backdrop = new THREE.Mesh(geo, this.backdropMat);
    this.scene.add(this.backdrop);
  }

  _buildMarineSnow() {
    // Drifting "marine snow" — slow specks that sell scale and motion through the water.
    const COUNT = 1300;
    const positions = new Float32Array(COUNT * 3);
    this.snowR = 60;
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * this.snowR * 2;
      positions[i * 3 + 1] = (Math.random() - 0.5) * this.snowR * 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.snowR * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x9fd8e8,
      size: 0.16,
      map: glowTexture(),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.snow = new THREE.Points(geo, mat);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  _buildComposer() {
    // The signature look: render → bloom → tonemap/output.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.75,  // strength (modulated live by player bioluminescence)
      0.65,  // radius
      0.28   // threshold — high enough that bright things keep their colour instead of clipping white
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  // The snow follows the camera in a wrapped cube so the field feels infinite.
  _updateSnow(camPos) {
    const arr = this.snow.geometry.attributes.position.array;
    const r = this.snowR;
    for (let i = 0; i < arr.length; i += 3) {
      // gentle downward drift relative to the world
      arr[i + 1] -= 0.012;
      // wrap each axis around the camera
      for (let a = 0; a < 3; a++) {
        const d = arr[i + a] - camPos.getComponent(a);
        if (d > r) arr[i + a] -= r * 2;
        else if (d < -r) arr[i + a] += r * 2;
      }
    }
    this.snow.geometry.attributes.position.needsUpdate = true;
  }

  // depth01: 0 near surface → 1 deep. light01: player bioluminescence 0..1.
  update(camPos, depth01, light01) {
    this.backdrop.position.copy(camPos);
    this.snow.position.set(0, 0, 0);
    this._updateSnow(camPos);

    // Surface light fades and fog thickens as we go deeper.
    this.backdropMat.uniforms.uBrightness.value = Math.max(0.04, 1.0 - depth01 * 0.95);
    this.fog.density = 0.016 + depth01 * 0.03;
    this._tmpColor.copy(SURFACE).lerp(ABYSS, depth01);
    this.fog.color.copy(this._tmpColor);

    // The player's own glow drives bloom intensity — dying literally dims the world.
    this.bloom.strength = 0.5 + light01 * 0.7;
  }

  render() {
    this.composer.render();
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }
}
