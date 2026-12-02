import * as T from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  CHUNK,
  heightAt,
  gradientAt,
  routeCenter,
  obstaclesFor,
  hash,
} from "./course.js";

export async function createWorld(container, onProgress) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute(
    "aria-label",
    "Ski slope. Arrow keys steer, down brakes, up tucks. P pauses.",
  );
  container.appendChild(renderer.domElement);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xa9bdc9, 0.00022);
  const camera = new T.PerspectiveCamera(
    68,
    innerWidth / innerHeight,
    0.06,
    14000,
  );
  const sky = new Sky();
  sky.scale.setScalar(12000);
  const su = sky.material.uniforms;
  su.turbidity.value = 5;
  su.rayleigh.value = 1.5;
  su.mieCoefficient.value = 0.004;
  su.mieDirectionalG.value = 0.82;
  su.sunPosition.value.set(-0.48, 0.32, -0.81);
  if (su.cloudCoverage) {
    su.cloudCoverage.value = 0.22;
    su.cloudDensity.value = 0.22;
    su.cloudScale.value = 0.00023;
  }
  scene.add(sky);
  const environmentScene = new T.Scene();
  environmentScene.add(sky.clone());
  const pmrem = new T.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(environmentScene, 0.03, 0.1, 15000);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();
  scene.add(new T.HemisphereLight(0xc9e0ef, 0x7d8b91, 1.0));
  const sun = new T.DirectionalLight(0xffeccb, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -105,
    right: 105,
    top: 105,
    bottom: -105,
    near: 1,
    far: 900,
  });
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.09;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const loader = new T.TextureLoader();
  let loaded = 0;
  const load = async (name, color) => {
    const t = await loader.loadAsync("/assets/" + name + ".jpg");
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    onProgress(++loaded, 5);
    return t;
  };
  const [snow, snowNormal, rock, rockNormal, treeModel] = await Promise.all([
    load("snow-color", true),
    load("snow-normal"),
    load("rock-color", true),
    load("rock-normal"),
    new GLTFLoader().loadAsync("/assets/fir.glb"),
  ]);
  const snowMat = new T.MeshStandardMaterial({
    map: snow,
    normalMap: snowNormal,
    normalScale: new T.Vector2(0.16, 0.16),
    roughness: 0.84,
    metalness: 0,
  });
  snowMat.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: rock };
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vSlopeNormal;\nvarying vec3 vGround;",
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvSlopeNormal=normalize(mat3(modelMatrix)*normal);\nvGround=(modelMatrix*vec4(position,1.0)).xyz;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vSlopeNormal;\nvarying vec3 vGround;\nuniform sampler2D rockMap;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.93,.96),.35);
      vec3 blend=pow(abs(normalize(vSlopeNormal)),vec3(4.0));blend/=max(.001,blend.x+blend.y+blend.z);
      vec3 p=vGround*.035;
      vec3 stone=texture2D(rockMap,p.yz).rgb*blend.x+texture2D(rockMap,p.xz).rgb*blend.y+texture2D(rockMap,p.xy).rgb*blend.z;
      vec3 macro=texture2D(rockMap,p.yz*.173+vec2(.37,.21)).rgb*blend.x+texture2D(rockMap,p.xz*.173+vec2(.37,.21)).rgb*blend.y+texture2D(rockMap,p.xy*.173+vec2(.37,.21)).rgb*blend.z;
      stone=mix(stone,macro,.55);
      float bare=1.0-smoothstep(.54,.83,vSlopeNormal.y);
      float stripes=sin(vGround.y*.13+sin(vGround.x*.024)*2.0)*.06;
      bare=clamp(bare+stripes*bare,0.0,1.0);
      diffuseColor.rgb=mix(diffuseColor.rgb,stone*.72,bare);
    `,
    );
  };
  const rockMat = new T.MeshStandardMaterial({
    map: rock,
    normalMap: rockNormal,
    normalScale: new T.Vector2(0.8, 0.8),
    roughness: 0.94,
  });
  rockMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 rockN;",
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <beginnormal_vertex>",
      "#include <beginnormal_vertex>",
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nrockN=normal;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 rockN;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.93,.95),smoothstep(.45,.87,rockN.y)*.96);",
    );
  };
  const rockGeo = new T.IcosahedronGeometry(1, 3);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i),
      y = rp.getY(i),
      z = rp.getZ(i);
    const r =
      0.84 +
      0.2 * Math.sin(x * 7 + z * 5) * Math.cos(y * 9) +
      0.14 * Math.sin(z * 11 + y * 6);
    rp.setXYZ(i, x * r, y * r * 0.7, z * r);
  }
  rockGeo.computeVertexNormals();
  const treeParts = [[], []];
  treeModel.scene.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(treeModel.scene),
    treeScale = 9 / (bounds.max.y - bounds.min.y);
  treeModel.scenes.forEach((tree, level) => {
    tree.updateMatrixWorld(true);
    tree.traverse((object) => {
      if (!object.isMesh) return;
      const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
      geometry.translate(0, -bounds.min.y, 0);
      geometry.scale(treeScale, treeScale, treeScale);
      const material = object.material.clone();
      material.transparent = false;
      material.depthWrite = true;
      material.roughness = 0.96;
      material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <common>",
          "#include <common>\nvarying vec3 treeN;\nvarying vec3 treeP;",
        );
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntreeN=normal;treeP=position;",
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <common>",
          "#include <common>\nvarying vec3 treeN;\nvarying vec3 treeP;",
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#include <map_fragment>
        float dusting=smoothstep(.05,.8,treeN.y)*(.65+.22*sin(treeP.y*5.0+treeP.x*3.0));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.89,.93),dusting);
      `,
        );
      };
      treeParts[level].push({ geometry, material });
    });
  });
  const dummy = new T.Object3D();
  let chunks = [],
    lastSection = null,
    lodTick = null,
    farMeshes = [];
  // A shared, nonuniform cross section keeps the nearby snow detailed and the
  // distant ridges inexpensive. Every chunk shares the exact boundary vertices.
  const half = [0];
  for (let x = 2.5; x <= 100; x += 2.5) half.push(x);
  for (let x = 108; x <= 348; x += 8) half.push(x);
  for (let x = 373; x <= 1198; x += 25) half.push(x);
  for (let x = 1278; x <= 4398; x += 80) half.push(x);
  const columns = [
    ...half
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...half,
  ];
  function ground(start, length, distant = false) {
    const rows = [start];
    for (let d = start; d < start + length;) {
      const step = distant ? Math.min(48, 2.5 + (d - start) * 0.017) : 2.5;
      d = Math.min(start + length, d + step);
      rows.push(d);
    }
    const nx = columns.length,
      nz = rows.length;
    const geo = new T.BufferGeometry(),
      pos = new Float32Array(nx * nz * 3),
      uv = new Float32Array(nx * nz * 2),
      normals = new Float32Array(nx * nz * 3),
      indices = [];
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const d = rows[j],
          x = routeCenter(d) + columns[i],
          k = j * nx + i,
          y = heightAt(x, d),
          slope = gradientAt(x, d);
        pos.set([x, y, -d], k * 3);
        uv.set([x / 3.5, d / 3.5], k * 2);
        const n = new T.Vector3(-slope.x, 1, slope.d).normalize();
        normals.set([n.x, n.y, n.z], k * 3);
        if (i < nx - 1 && j < nz - 1) {
          const a = k,
            b = k + 1,
            c = k + nx;
          indices.push(a, b, c, b, c + 1, c);
        }
      }
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
    geo.setAttribute("normal", new T.BufferAttribute(normals, 3));
    geo.setIndex(indices);
    const mesh = new T.Mesh(geo, snowMat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function instances(geo, mat, items, type) {
    const mesh = new T.InstancedMesh(geo, mat, Math.max(1, items.length));
    mesh.count = items.length;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    setInstances(mesh, items, type);
    scene.add(mesh);
    return mesh;
  }
  function setInstances(mesh, items, type) {
    mesh.count = items.length;
    for (let i = 0; i < items.length; i++) {
      const o = items[i];
      dummy.position.set(
        o.x,
        (o.y ?? heightAt(o.x, o.d)) + (type === "rock" ? o.size * 0.33 : 0),
        -o.d,
      );
      dummy.rotation.set(0, o.rotation, 0);
      dummy.scale.setScalar(type === "rock" ? o.size : o.size / 9);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  function section(n) {
    const obs = obstaclesFor(n),
      trees = obs.filter((o) => o.type === "tree"),
      stones = obs.filter((o) => o.type === "rock");
    for (const o of obs) o.y = heightAt(o.x, o.d);
    const treeMeshes = treeParts.map((parts, level) =>
      parts.map((p) => {
        const mesh = instances(p.geometry, p.material, trees, "tree");
        mesh.castShadow = level === 0;
        return mesh;
      }),
    );
    return {
      n,
      obs,
      trees,
      treeMeshes,
      ground: ground(n * CHUNK, CHUNK),
      props: [
        ...treeMeshes.flat(),
        instances(rockGeo, rockMat, stones, "rock"),
      ],
    };
  }
  function updateTrees(run) {
    const tick = Math.floor(run.distance / 24);
    if (tick === lodTick) return;
    for (const c of chunks) {
      const near = [],
        far = [];
      for (const o of c.trees) {
        if (Math.abs(o.d - run.distance) < 110 && Math.abs(o.x - run.x) < 95)
          near.push(o);
        else if (o.d > run.distance - 35 && o.d < run.distance + 1000)
          far.push(o);
      }
      for (const mesh of c.treeMeshes[0]) setInstances(mesh, near, "tree");
      for (const mesh of c.treeMeshes[1]) setInstances(mesh, far, "tree");
    }
    lodTick = tick;
  }
  function updateChunks(d) {
    const n = Math.floor(d / CHUNK);
    if (n === lastSection) return;
    for (const c of chunks)
      if (c.n < n - 1 || c.n > n + 3) {
        scene.remove(c.ground, ...c.props);
        c.ground.geometry.dispose();
        for (const mesh of c.props) mesh.dispose();
      }
    chunks = chunks.filter((c) => c.n >= n - 1 && c.n <= n + 3);
    for (let i = n - 1; i <= n + 3; i++)
      if (!chunks.some((c) => c.n === i)) chunks.push(section(i));
    for (const mesh of farMeshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    farMeshes = [ground((n + 4) * CHUNK, 9000, true)];
    lastSection = n;
    lodTick = null;
  }
  onProgress(5, 5);
  updateChunks(0);
  const skis = new T.Group();
  scene.add(skis);
  const skiMat = new T.MeshStandardMaterial({
    color: 0x243438,
    roughness: 0.3,
    metalness: 0.28,
  });
  const edgeMat = new T.MeshStandardMaterial({
    color: 0xa0aca9,
    roughness: 0.24,
    metalness: 0.8,
  });
  const goldMat = new T.MeshStandardMaterial({
    color: 0xd3b884,
    roughness: 0.4,
    metalness: 0.45,
  });
  for (const side of [-1, 1]) {
    const shape = new T.Shape();
    shape.moveTo(-0.057, 0.8);
    shape.lineTo(-0.067, -0.62);
    shape.quadraticCurveTo(-0.067, -0.91, 0, -0.98);
    shape.quadraticCurveTo(0.067, -0.91, 0.067, -0.62);
    shape.lineTo(0.057, 0.8);
    shape.quadraticCurveTo(0, 0.85, -0.057, 0.8);
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.021,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.005,
      bevelThickness: 0.005,
    });
    g.rotateX(Math.PI / 2);
    const ski = new T.Mesh(g, skiMat);
    ski.position.set(side * 0.2, 0.05, -0.55);
    ski.castShadow = true;
    skis.add(ski);
    const stripe = new T.Mesh(new T.BoxGeometry(0.026, 0.003, 0.47), goldMat);
    stripe.position.set(side * 0.2, 0.056, -1.13);
    skis.add(stripe);
    const binding = new T.Mesh(new T.BoxGeometry(0.095, 0.065, 0.19), edgeMat);
    binding.position.set(side * 0.2, 0.1, -0.37);
    skis.add(binding);
    const boot = new T.Mesh(
      new T.BoxGeometry(0.115, 0.16, 0.29),
      new T.MeshStandardMaterial({ color: 0x242a2b, roughness: 0.7 }),
    );
    boot.position.set(side * 0.2, 0.2, -0.13);
    skis.add(boot);
  }
  const tracks = makeTracks(scene);
  const dust = makeDust(scene);
  let cameraY = heightAt(0, 0) + 4.8;
  function draw(run, mode, dt, motion = true, time = 0) {
    updateChunks(run.distance);
    updateTrees(run);
    const groundY = heightAt(run.x, run.distance);
    sky.position.set(run.x, groundY, -run.distance);
    sun.target.position.set(run.x, groundY, -run.distance - 40);
    sun.position.copy(sun.target.position).add(new T.Vector3(-240, 160, -405));
    if (mode === "intro") {
      camera.position.set(routeCenter(0) - 8, heightAt(-8, 0) + 3.6, 5);
      camera.lookAt(-5, heightAt(-5, 300) + 36, -300);
      skis.visible = false;
      cameraY = groundY + 1.48;
    } else {
      skis.visible = true;
      const targetY =
        groundY + 1.48 - (run.speed > 0 ? Math.abs(run.edge) * 0.12 : 0);
      cameraY += (targetY - cameraY) * (1 - Math.exp(-18 * dt));
      camera.position.set(run.x, cameraY, -run.distance);
      const forwardY = heightAt(
        run.x + Math.sin(run.heading) * 5,
        run.distance + Math.cos(run.heading) * 5,
      );
      const pitch = Math.atan2(forwardY - groundY, 5) - 0.21;
      camera.rotation.order = "YXZ";
      camera.rotation.set(pitch, -run.heading, motion ? -run.edge * 0.028 : 0);
      if (mode === "fallen") {
        camera.position.y = groundY + 0.8;
        camera.rotation.z = 0.2;
      }
      camera.fov = 68 + (motion ? Math.min(5, run.speed * 0.14) : 0);
      camera.updateProjectionMatrix();
      skis.position.set(run.x, groundY, -run.distance);
      skis.rotation.set(
        Math.atan2(forwardY - groundY, 5),
        -run.heading,
        -run.edge * 0.065,
        "YXZ",
      );
      if (mode === "running") {
        tracks.add(run);
        dust.update(run, dt);
      } else dust.update(run, 0);
    }
    renderer.render(scene, camera);
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  window.addEventListener("resize", resize);
  return {
    canvas: renderer.domElement,
    draw,
    obstacles: () => chunks.flatMap((c) => c.obs),
    reset: () => {
      tracks.reset();
      cameraY = heightAt(0, 0) + 1.48;
    },
    quality: (value) =>
      renderer.setPixelRatio(
        Math.min(
          devicePixelRatio,
          value === "high" ? 2 : value === "low" ? 0.85 : 1.5,
        ),
      ),
    renderer,
  };
}
function makeTracks(scene) {
  const max = 1600,
    data = new Float32Array(max * 18),
    geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(data, 3));
  geo.setDrawRange(0, 0);
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x7f9daa,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  scene.add(mesh);
  let cursor = 0,
    count = 0,
    previous = null;
  return {
    reset() {
      previous = null;
      count = cursor = 0;
      geo.setDrawRange(0, 0);
    },
    add(run) {
      if (previous && run.distance - previous.distance < 0.8) return;
      const points = [];
      for (const side of [-1, 1]) {
        const x = run.x + side * 0.2 * Math.cos(run.heading),
          d = run.distance - side * 0.2 * Math.sin(run.heading);
        points.push(
          [x - 0.048, heightAt(x - 0.048, d) + 0.035, -d],
          [x + 0.048, heightAt(x + 0.048, d) + 0.035, -d],
        );
      }
      if (previous) {
        for (let side = 0; side < 2; side++) {
          const a = previous.points[side * 2],
            b = previous.points[side * 2 + 1],
            c = points[side * 2],
            d = points[side * 2 + 1];
          data.set([...a, ...c, ...b, ...b, ...c, ...d], cursor * 18);
          cursor = (cursor + 1) % max;
          count = Math.min(max, count + 1);
        }
        geo.attributes.position.needsUpdate = true;
        geo.setDrawRange(0, count * 6);
      }
      previous = { distance: run.distance, points };
    },
  };
}
function makeDust(scene) {
  const count = 240,
    data = new Float32Array(count * 3),
    particles = Array.from({ length: count }, () => ({ life: 0 })),
    geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(data, 3));
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d"),
    gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,.9)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  const points = new T.Points(
    geo,
    new T.PointsMaterial({
      map: new T.CanvasTexture(canvas),
      color: 0xe5f1fa,
      size: 0.15,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  return {
    update(run, dt) {
      if (dt && Math.abs(run.edge) > 0.22 && run.speed > 5)
        for (let i = 0; i < 3; i++) {
          const p = particles[next++ % count];
          p.x = run.x + run.edge * 0.2;
          p.y = heightAt(run.x, run.distance) + 0.1;
          p.z = -run.distance - 0.4;
          p.vx = -run.edge * (0.3 + Math.random() * 2);
          p.vy = 0.4 + Math.random();
          p.life = 0.4 + Math.random() * 0.5;
        }
      particles.forEach((p, i) => {
        if (p.life > 0) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy -= 2 * dt;
        }
        data[i * 3] = p.x || 0;
        data[i * 3 + 1] = p.life > 0 ? p.y : -10000;
        data[i * 3 + 2] = p.z || 0;
      });
      geo.attributes.position.needsUpdate = true;
    },
  };
}
