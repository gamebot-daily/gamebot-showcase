import * as THREE from 'three';
import { LANE, M2W, ZONES, boatById, regionById, skinById, upgradeValue, zoneRgb } from './data.js?v=aa3-p5';
import { buildCreature } from './creatures.js?v=aa3-p5';
import { createFieldView } from './fieldview.js?v=aa3-p5';
import { sweetBand } from './phase2.js?v=aa3-p5';

const FOV = 58;
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hexVec(hex, target) {
  const h = String(hex || '#000000').replace('#', '');
  target.set(
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255
  );
  return target;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function circleTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(32, 32, 18, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.arc(32, 32, 16, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelSprite(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 96);
  g.font = '700 42px "Trebuchet MS", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(4,12,28,0.7)';
  g.strokeText(text, 128, 48);
  g.fillStyle = 'rgba(220,240,255,0.92)';
  g.fillText(text, 128, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.7, 0.64, 1);
  return s;
}

function makePool(max, map, additive) {
  const positions = new Float32Array(max * 3);
  const colors = new Float32Array(max * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: additive ? 0.18 : 0.14,
    map: map || null,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
    opacity: 0.9
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  return {
    pts, positions, colors, geo, max,
    base: new Float32Array(max * 3),
    life: new Float32Array(max),
    maxLife: new Float32Array(max),
    vel: new Float32Array(max * 3),
    cursor: 0
  };
}

export function createWorld(canvas, save) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: false
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x123e62, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1c6ea3, 0.02);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 500);
  camera.position.set(0, 2.3, 8.6);

  const hemi = new THREE.HemisphereLight(0xffc8a0, 0x123050, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d2, 3.1);
  sun.position.set(8, 14, 6);
  scene.add(sun);
  const ambient = new THREE.AmbientLight(0xbfd8ee, 0.38);
  scene.add(ambient);
  const fill = new THREE.DirectionalLight(0x7eb4d8, 0.6);
  fill.position.set(-6, 2, -4);
  scene.add(fill);

  const skyUniforms = {
    uHor: { value: new THREE.Vector3(1.0, 0.62, 0.34) },
    uMid: { value: new THREE.Vector3(0.55, 0.28, 0.48) },
    uTop: { value: new THREE.Vector3(0.08, 0.14, 0.36) },
    uGlow: { value: new THREE.Vector3(1.0, 0.72, 0.4) },
    uDisc: { value: new THREE.Vector3(1.0, 0.96, 0.85) },
    uSunDir: { value: new THREE.Vector3(0.62, 0.22, -0.28) }
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uHor;
        uniform vec3 uMid;
        uniform vec3 uTop;
        uniform vec3 uGlow;
        uniform vec3 uDisc;
        uniform vec3 uSunDir;
        varying vec3 vPos;
        void main() {
          vec3 n = normalize(vPos);
          float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHor, uMid, smoothstep(0.42, 0.58, h));
          col = mix(col, uTop, smoothstep(0.5, 0.78, h));
          vec3 sunDir = normalize(uSunDir);
          float glow = pow(max(dot(n, sunDir), 0.0), 7.0);
          float disc = pow(max(dot(n, sunDir), 0.0), 140.0);
          col += uGlow * glow * 0.65;
          col += uDisc * disc;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);
  const sunBall = new THREE.Mesh(
    new THREE.SphereGeometry(6, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff1c4 })
  );
  sunBall.position.set(70, 26, -36);
  sky.add(sunBall);
  const clouds = [];
  for (let i = 0; i < 5; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: 0.78, depthWrite: false })
    );
    cloud.position.set(-30 + i * 18, 18 + (i % 2) * 6, -20 - (i % 3) * 8);
    cloud.scale.set(10 + i * 2, 3.2, 6);
    sky.add(cloud);
    clouds.push(cloud);
  }

  const waterUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Vector3(0.02, 0.22, 0.38) },
    uMid: { value: new THREE.Vector3(0.10, 0.48, 0.64) },
    uSpec: { value: new THREE.Vector3(1.0, 0.9, 0.7) }
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120, 40, 40),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float w = sin(p.x * 0.42 + uTime * 1.45) * 0.11 + cos(p.z * 0.36 + uTime * 1.1) * 0.08;
          w += sin((p.x + p.z) * 0.2 + uTime * 0.7) * 0.05;
          vWave = w;
          p.y += w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uMid;
        uniform vec3 uSpec;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          float rip = sin(vUv.x * 22.0 + uTime * 1.4) * sin(vUv.y * 18.0 - uTime * 1.1);
          vec3 col = mix(uDeep, uMid, 0.62 + rip * 0.06 + vWave * 0.8);
          float spec = smoothstep(0.35, 0.92, rip);
          col += uSpec * spec * 0.22;
          gl_FragColor = vec4(col, 0.8);
        }
      `
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.02;
  water.renderOrder = 2;
  scene.add(water);

  const wallRoot = new THREE.Group();
  scene.add(wallRoot);
  const wallMats = [];
  const bounds = ZONES.map(z => z.min);
  bounds.push(1800);
  for (let i = 0; i < ZONES.length; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];
    const h = (b - a) * M2W;
    const y = -((a + b) / 2) * M2W;
    const rift = ZONES[i].id === 'rift';
    const mat = new THREE.MeshStandardMaterial({
      color: ZONES[i].wall,
      roughness: rift ? 0.72 : 1,
      metalness: rift ? 0.08 : 0,
      emissive: rift ? 0x3a0c06 : 0x000000,
      emissiveIntensity: rift ? 0.35 : 0,
      flatShading: true
    });
    wallMats.push(mat);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.7, h, 6.2), mat);
      wall.position.set(side * 4.55, y, -0.4);
      wallRoot.add(wall);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(10.6, h, 1.2), mat);
    back.position.set(0, y, -3.3);
    wallRoot.add(back);
  }

  const lavaCracks = [];
  const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 16; i++) {
    const depth = 1230 + i * 34;
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.07 + (i % 3) * 0.03, 1.15), lavaMat);
    const side = i % 2 === 0 ? -1 : 1;
    crack.position.set(side * 3.62, -depth * M2W, -0.15 + (i % 4) * 0.15);
    crack.rotation.z = (i % 2 ? 0.15 : -0.1);
    scene.add(crack);
    lavaCracks.push(crack);
  }
  const riftLight = new THREE.PointLight(0xff4a18, 0, 18, 2);
  scene.add(riftLight);

  const rng = mulberry32(0x0A11CE);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbleGeo = new THREE.IcosahedronGeometry(0.45, 0);
  const rockCount = 220;
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.02, flatShading: true }), rockCount);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), rockCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const rockBases = [];
  for (let i = 0; i < rockCount; i++) {
    const depth = 6 + rng() * 1760;
    let zi = 0;
    for (let z = 0; z < ZONES.length; z++) if (depth >= ZONES[z].min) zi = z;
    const side = i % 2 === 0 ? -1 : 1;
    const y = -depth * M2W;
    dummy.position.set(side * (3.55 + rng() * 0.55), y + (rng() - 0.5) * 1.2, -1.6 + rng() * 2.4);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    const s = 0.28 + rng() * 0.55;
    dummy.scale.set(s, s * (0.7 + rng() * 0.5), s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    tint.set(ZONES[Math.max(0, zi)].wall);
    tint.offsetHSL(0, 0, (rng() - 0.6) * 0.08);
    rockBases.push(tint.clone());
    rocks.setColorAt(i, tint);
    dummy.position.set(side * (3.35 + rng() * 0.4), y, -0.4 + rng() * 1.6);
    dummy.rotation.set(rng() * 6, rng() * 6, 0);
    const p = 0.18 + rng() * 0.28;
    dummy.scale.set(p, p, p);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    pebbles.setColorAt(i, tint);
  }
  rocks.instanceMatrix.needsUpdate = true;
  pebbles.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
  scene.add(rocks);
  scene.add(pebbles);

  const kelp = [];
  const kelpMat = new THREE.MeshStandardMaterial({ color: 0x167544, roughness: 0.75, side: THREE.DoubleSide, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const clump = new THREE.Group();
    const side = i % 2 === 0 ? -1 : 1;
    clump.position.set(side * 3.15, -1.1 - (i % 3) * 3.2, -0.15);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.7), kelpMat);
      blade.position.set((b - 1) * 0.1, 0, b * 0.05);
      blade.rotation.y = (b - 1) * 0.45;
      clump.add(blade);
    }
    kelp.push(clump);
    scene.add(clump);
  }

  const scenery = {
    atoll: new THREE.Group(),
    fjord: new THREE.Group(),
    ruins: new THREE.Group(),
    caldera: new THREE.Group()
  };
  for (const key of Object.keys(scenery)) {
    scenery[key].visible = false;
    scene.add(scenery[key]);
  }
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xff7a6a, roughness: 0.55, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const coral = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 5), coralMat);
    coral.position.set(2.55 + (i % 2) * 0.38, -0.12, -1.15 - i * 0.28);
    coral.rotation.z = (i - 1.5) * 0.22;
    scenery.atoll.add(coral);
  }
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xd7f4ff, roughness: 0.28, metalness: 0.08, emissive: 0x8ec8e8, emissiveIntensity: 0.18, flatShading: true
  });
  const bergs = [];
  const bergSpots = [
    [-2.55, 0.72, 3.4, 1.55, 1.15, 1.25],
    [2.7, 0.58, 3.1, 1.35, 0.95, 1.15],
    [-1.15, 0.28, 4.6, 0.55, 0.34, 0.48],
    [1.35, 0.22, 5.1, 0.42, 0.28, 0.4]
  ];
  for (const spot of bergSpots) {
    const berg = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), iceMat);
    berg.position.set(spot[0], spot[1], spot[2]);
    berg.scale.set(spot[3], spot[4], spot[5]);
    berg.rotation.set(0.35, spot[0] * 0.2, 0.2);
    berg.userData.baseY = spot[1];
    scenery.fjord.add(berg);
    bergs.push(berg);
  }
  const chunkMat = new THREE.MeshStandardMaterial({
    color: 0xe7f7ff, roughness: 0.35, emissive: 0x9ad0ea, emissiveIntensity: 0.12, flatShading: true
  });
  for (let i = 0; i < 8; i++) {
    const depth = 28 + i * 150;
    const side = i % 2 === 0 ? -1 : 1;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), chunkMat);
    chunk.position.set(side * 3.32, -depth * M2W, -0.45);
    chunk.scale.set(0.7 + (i % 3) * 0.18, 0.42, 0.58);
    scenery.fjord.add(chunk);
  }
  const stone = new THREE.MeshStandardMaterial({
    color: 0x1e6b4a, roughness: 0.82, emissive: 0x0c3a28, emissiveIntensity: 0.22, flatShading: true
  });
  const runeMat = new THREE.MeshBasicMaterial({
    color: 0x7dffc2, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending
  });
  for (let i = 0; i < 6; i++) {
    const depth = [6, 70, 180, 420, 780, 1200][i];
    const side = i % 2 === 0 ? -1 : 1;
    const y = -depth * M2W;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.6, 6), stone);
    pillar.position.set(side * 3.15, y, -0.55);
    scenery.ruins.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), stone);
    cap.position.set(side * 3.15, y + 1.15, -0.55);
    scenery.ruins.add(cap);
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.9), runeMat);
    rune.position.set(side * 2.88, y + 0.15, -0.28);
    scenery.ruins.add(rune);
  }
  const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 6), stone);
  archL.position.set(-3.35, 0.2, -1.45);
  scenery.ruins.add(archL);
  const archR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 6), stone);
  archR.position.set(-2.15, 0.2, -1.45);
  scenery.ruins.add(archR);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 0.36), stone);
  lintel.position.set(-2.75, 1.08, -1.45);
  scenery.ruins.add(lintel);
  const glowArch = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.16), runeMat);
  glowArch.position.set(-2.75, 0.82, -1.22);
  scenery.ruins.add(glowArch);
  const ashMat = new THREE.MeshBasicMaterial({ color: 0x4a403c, transparent: true, opacity: 0.45, depthWrite: false });
  const plume = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.7 + i * 0.22, 8, 6), ashMat);
    const baseY = 2.1 + i * 1.3;
    puff.position.set(2.7, baseY, -2.4);
    puff.userData.baseY = baseY;
    scenery.caldera.add(puff);
    plume.push(puff);
  }
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0x3a140c, emissive: 0xff4a18, emissiveIntensity: 0.85, roughness: 0.6, flatShading: true
  });
  for (let i = 0; i < 5; i++) {
    const depth = [24, 90, 220, 480, 900][i];
    const side = i % 2 === 0 ? -1 : 1;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 6), ventMat);
    cone.position.set(side * 3.15, -depth * M2W, -0.5);
    scenery.caldera.add(cone);
  }
  const mouth = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 6), ventMat);
  mouth.position.set(3.55, 0.08, -1.7);
  scenery.caldera.add(mouth);

  const depthLabels = [];
  for (let d = 100; d <= 1800; d += 100) {
    const sprite = labelSprite(d + 'm');
    sprite.position.set(LANE + 0.15, -d * M2W, 0.4);
    sprite.userData.depthM = d;
    scene.add(sprite);
    depthLabels.push(sprite);
  }

  const endRing = new THREE.Mesh(
    new THREE.TorusGeometry(LANE + 0.15, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xff8d8d })
  );
  endRing.rotation.x = Math.PI / 2;
  scene.add(endRing);
  const endLabel = labelSprite('Line end');
  scene.add(endLabel);

  const boat = new THREE.Group();
  scene.add(boat);
  const hull = new THREE.MeshStandardMaterial({ color: 0x8a4a2a, roughness: 0.72, flatShading: true });
  const deck = new THREE.MeshStandardMaterial({ color: 0xc46a3a, roughness: 0.6, flatShading: true });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf4e4c0, roughness: 0.55, flatShading: true });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x2a6aa0, roughness: 0.45, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c090, roughness: 0.6, flatShading: true });
  const red = new THREE.MeshStandardMaterial({ color: 0xe04040, roughness: 0.4, flatShading: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0xd8dee8, roughness: 0.32, metalness: 0.55, flatShading: true });
  boat.add(meshBox(2.6, 0.38, 1.05, hull, 0, 0.22, 0));
  boat.add(meshBox(2.75, 0.1, 1.16, deck, 0, 0.42, 0));
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.7, 4), hull);
  bow.rotation.z = -Math.PI / 2;
  bow.position.set(1.45, 0.28, 0);
  boat.add(bow);
  boat.add(meshBox(0.7, 0.48, 0.62, cabinMat, -0.35, 0.72, 0));
  boat.add(meshBox(0.28, 0.16, 0.08, cream, -0.05, 0.78, 0.32));
  const person = new THREE.Group();
  person.add(meshBox(0.28, 0.36, 0.22, cream, 0, 0.2, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
  head.position.y = 0.48;
  person.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 8), red);
  hat.position.y = 0.66;
  person.add(hat);
  person.position.set(0.45, 0.5, 0);
  boat.add(person);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.1, 6), hull);
  mast.position.set(-0.9, 1.0, 0);
  boat.add(mast);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.35, 5), new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.5 }));
  rod.position.set(0.95, 0.95, 0.15);
  rod.rotation.z = -0.9;
  rod.rotation.x = 0.25;
  boat.add(rod);
  const rodTip = new THREE.Object3D();
  rodTip.position.set(1.45, 1.35, 0.42);
  boat.add(rodTip);
  boat.position.set(0, 0, -1.35);

  const boatBits = { coral: [], night: [], abyss: [], royal: [] };
  for (let i = 0; i < 4; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb199 })
    );
    bulb.position.set(-0.8 + i * 0.45, 0.52, 0.52);
    boat.add(bulb);
    boatBits.coral.push(bulb);
  }
  const nightLamp = new THREE.PointLight(0x7ee7ff, 0, 6, 2);
  nightLamp.position.set(-0.35, 1.05, 0.2);
  boat.add(nightLamp);
  boatBits.night.push(nightLamp);
  const nightBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7ee7ff }));
  nightBulb.position.copy(nightLamp.position);
  boat.add(nightBulb);
  boatBits.night.push(nightBulb);
  const keel = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.06, 0.2),
    new THREE.MeshBasicMaterial({ color: 0xd08aff })
  );
  keel.position.set(0, 0.02, 0);
  boat.add(keel);
  boatBits.abyss.push(keel);
  const goldTrim = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.04, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.6, roughness: 0.3, emissive: 0x8a6a20, emissiveIntensity: 0.4 })
  );
  goldTrim.position.set(0, 0.5, 0.52);
  boat.add(goldTrim);
  boatBits.royal.push(goldTrim);
  for (const key of Object.keys(boatBits)) for (const m of boatBits[key]) m.visible = false;

  const fishRoot = new THREE.Group();
  const coinRoot = new THREE.Group();
  scene.add(fishRoot);
  scene.add(coinRoot);

  const hook = new THREE.Group();
  scene.add(hook);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 6), metal);
  shank.position.y = 0.05;
  hook.add(shank);
  const bend = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 10, Math.PI * 1.25), metal);
  bend.position.set(-0.08, -0.12, 0);
  bend.rotation.y = Math.PI / 2;
  hook.add(bend);
  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), red);
  bobber.position.y = 0.32;
  hook.add(bobber);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bulbMat);
  bulb.position.y = 0.5;
  hook.add(bulb);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({
    color: 0xffe2b0, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  glow.position.y = 0.5;
  hook.add(glow);
  const lantern = new THREE.PointLight(0xffd7a4, 24, 10, 2);
  lantern.position.y = 0.5;
  hook.add(lantern);
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xd7ecff, transparent: true, opacity: 0.16, depthWrite: false })
  );
  shield.visible = false;
  hook.add(shield);
  const feather = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xff7a6a, roughness: 0.6 })
  );
  feather.scale.set(1, 0.35, 0.7);
  feather.position.set(0.02, 0.22, 0);
  feather.visible = false;
  hook.add(feather);
  const trident = new THREE.Group();
  const triMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.55, roughness: 0.3, emissive: 0x8a6a10, emissiveIntensity: 0.35 });
  for (const z of [-0.08, 0, 0.08]) {
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.22, 5), triMat);
    prong.position.set(0.02, -0.02, z);
    trident.add(prong);
  }
  trident.visible = false;
  hook.add(trident);
  const glassBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xbffcf2, transparent: true, opacity: 0.55, depthWrite: false })
  );
  glassBulb.position.y = 0.5;
  glassBulb.visible = false;
  hook.add(glassBulb);

  const bell = new THREE.Group();
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xd7ecff, metalness: 0.62, roughness: 0.28,
    emissive: 0x147a88, emissiveIntensity: 0.55
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), bellMat);
  dome.scale.y = 0.82;
  bell.add(dome);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 18), bellMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.05;
  bell.add(rim);
  const porthole = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xbff6ff }));
  porthole.position.set(0.18, 0.02, 0.2);
  bell.add(porthole);
  const bellLight = new THREE.PointLight(0x9aefff, 0, 9, 2);
  bellLight.position.set(0, 0.05, 0.2);
  bell.add(bellLight);
  bell.visible = false;
  hook.add(bell);

  const fieldView = createFieldView(scene);

  const LINE_N = 12;
  const linePos = new Float32Array(LINE_N * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineIdx = [];
  for (let i = 0; i < LINE_N - 1; i++) {
    const a = i * 2;
    lineIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  lineGeo.setIndex(lineIdx);
  const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({
    color: 0xd7f6ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false
  }));
  line.frustumCulled = false;
  line.renderOrder = 4;
  scene.add(line);

  const spark = makePool(520, null, true);
  const bubbles = makePool(70, circleTex(), false);
  scene.add(spark.pts);
  scene.add(bubbles.pts);
  const bubblePos = new Float32Array(48 * 3);
  const bubbleGeo = new THREE.BufferGeometry();
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
  const bubblePts = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
    size: 0.12, map: circleTex(), transparent: true, depthWrite: false, opacity: 0.75, color: 0xe7f7ff
  }));
  bubblePts.frustumCulled = false;
  scene.add(bubblePts);
  const bubbleSeed = [];
  for (let i = 0; i < 48; i++) bubbleSeed.push({ a: Math.random() * 6.28, r: 0.15 + Math.random() * 0.45, y: Math.random(), s: 0.3 + Math.random() });

  const snowPos = new Float32Array(180 * 3);
  const snowCol = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 10;
    snowPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    snowCol[i * 3] = snowCol[i * 3 + 1] = snowCol[i * 3 + 2] = 0.75;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('color', new THREE.BufferAttribute(snowCol, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    size: 0.045, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.55
  }));
  snow.frustumCulled = false;
  scene.add(snow);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff4d2, transparent: true, opacity: 0.09, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const beams = [];
  for (let i = 0; i < 5; i++) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 16), beamMat);
    beam.position.set(-2.2 + i * 1.15, -6.2, -0.2);
    beam.rotation.z = (i - 2) * 0.07;
    scene.add(beam);
    beams.push(beam);
  }
  const causticUniforms = { uTime: waterUniforms.uTime, uFade: { value: 0.8 } };
  const caustic = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 22),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: causticUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFade;
        varying vec2 vUv;
        void main() {
          float a = sin(vUv.x * 46.0 + uTime * 1.6) * sin(vUv.y * 38.0 - uTime * 1.25);
          float b = sin((vUv.x + vUv.y) * 30.0 + uTime * 0.8);
          float c = smoothstep(0.25, 0.95, a * 0.55 + b * 0.25 + 0.5);
          float fade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          gl_FragColor = vec4(0.75, 0.95, 1.0, c * fade * 0.28 * uFade);
        }
      `
    })
  );
  caustic.position.set(0, -11, 0.35);
  caustic.renderOrder = 3;
  scene.add(caustic);

  const speedPos = new Float32Array(48 * 2 * 3);
  const speedGeo = new THREE.BufferGeometry();
  speedGeo.setAttribute('position', new THREE.BufferAttribute(speedPos, 3));
  const speedLines = new THREE.LineSegments(speedGeo, new THREE.LineBasicMaterial({
    color: 0xd7f4ff, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  speedLines.frustumCulled = false;
  speedLines.position.set(0, 0, -3.2);
  camera.add(speedLines);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const look = new THREE.Vector3();
  const camWant = new THREE.Vector3();
  const tipWorld = new THREE.Vector3();
  let gen = -1;
  const fishMap = new Map();
  const coinMap = new Map();
  let shakeT = 0;
  let shakeM = 0;
  let fitDist = 12;
  let width = 2;
  let height = 2;
  let lastSample = { r: 0, g: 0, b: 0, variance: 0, triangles: 0, calls: 0, glError: 0 };
  const coinGeo = new THREE.SphereGeometry(1, 10, 8);
  const boxGeo = new THREE.BoxGeometry(0.32, 0.22, 0.24);
  const gemGeo = new THREE.OctahedronGeometry(0.16, 0);
  const gold = () => new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x8a5a10, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.45, flatShading: true });
  const pearlMat = () => new THREE.MeshStandardMaterial({ color: 0xf7fbff, emissive: 0xc9e4ff, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.15 });

  function clearRoot(root) {
    for (const child of [...root.children]) {
      root.remove(child);
      child.traverse(obj => {
        if (!obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { if (!m.userData.shared) m.dispose(); });
      });
    }
  }

  function rebuild(sim) {
    clearRoot(fishRoot);
    clearRoot(coinRoot);
    fishMap.clear();
    coinMap.clear();
    for (const f of sim.fish) {
      const g = buildCreature(f.sp, f.phase);
      g.userData.fishId = f.id;
      if (f.gold) {
        g.traverse(obj => {
          if (!obj.material || !obj.material.color) return;
          obj.material.color.set('#ffe08a');
          if (obj.material.emissive) {
            obj.material.emissive.set('#ffb020');
            obj.material.emissiveIntensity = 0.85;
          }
        });
      }
      g.traverse(obj => {
        if (obj.material && obj.material.emissive && obj.material.userData.baseEm == null) {
          obj.material.userData.baseEm = obj.material.emissiveIntensity || 0;
        }
      });
      fishRoot.add(g);
      fishMap.set(f.id, g);
    }
    for (const c of sim.coins) {
      let m;
      if (c.kind === 'box') m = new THREE.Mesh(boxGeo, gold());
      else if (c.kind === 'relic') m = new THREE.Mesh(gemGeo, gold());
      else {
        m = new THREE.Mesh(coinGeo, (c.pearl || c.kind === 'clam') ? pearlMat() : gold());
        const s = c.kind === 'clam' ? 0.2 : c.pearl ? 0.16 : 0.15;
        m.scale.set(s, c.kind === 'clam' ? 0.13 : s, c.pearl && c.kind !== 'clam' ? s : (c.kind === 'clam' ? 0.16 : 0.05));
      }
      coinRoot.add(m);
      coinMap.set(c.id, m);
    }
    gen = sim.worldGen;
  }

  function emitSplash(x, y, z, n) {
    const count = n || 24;
    emit(spark, x, y, z, '#e7f7ff', count, 3.1);
    emit(bubbles, x, y, z, '#f4fbff', Math.max(8, count >> 1), 1.6);
  }

  function emit(pool, x, y, z, color, n, speed) {
    const col = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const p = pool.cursor % pool.max;
      pool.cursor++;
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * Math.PI;
      const v = (0.25 + Math.random()) * speed;
      pool.positions[p * 3] = x;
      pool.positions[p * 3 + 1] = y;
      pool.positions[p * 3 + 2] = z;
      pool.vel[p * 3] = Math.sin(b) * Math.cos(a) * v;
      pool.vel[p * 3 + 1] = Math.cos(b) * v;
      pool.vel[p * 3 + 2] = Math.sin(b) * Math.sin(a) * v;
      pool.base[p * 3] = pool.colors[p * 3] = col.r;
      pool.base[p * 3 + 1] = pool.colors[p * 3 + 1] = col.g;
      pool.base[p * 3 + 2] = pool.colors[p * 3 + 2] = col.b;
      pool.life[p] = 0.35 + Math.random() * 0.45;
      pool.maxLife[p] = pool.life[p];
    }
    pool.geo.attributes.position.needsUpdate = true;
    pool.geo.attributes.color.needsUpdate = true;
  }

  function stepPool(pool, dt, buoyancy) {
    let alive = false;
    for (let i = 0; i < pool.max; i++) {
      if (pool.life[i] <= 0) continue;
      alive = true;
      pool.life[i] -= dt;
      const fade = Math.max(0, pool.life[i] / pool.maxLife[i]);
      pool.positions[i * 3] += pool.vel[i * 3] * dt;
      pool.positions[i * 3 + 1] += pool.vel[i * 3 + 1] * dt;
      pool.positions[i * 3 + 2] += pool.vel[i * 3 + 2] * dt;
      pool.vel[i * 3] *= 0.96;
      pool.vel[i * 3 + 1] = pool.vel[i * 3 + 1] * 0.96 + buoyancy * dt;
      pool.vel[i * 3 + 2] *= 0.96;
      pool.colors[i * 3] = pool.base[i * 3] * fade;
      pool.colors[i * 3 + 1] = pool.base[i * 3 + 1] * fade;
      pool.colors[i * 3 + 2] = pool.base[i * 3 + 2] * fade;
      if (fade <= 0) {
        pool.colors[i * 3] = 0;
        pool.colors[i * 3 + 1] = 0;
        pool.colors[i * 3 + 2] = 0;
        pool.positions[i * 3 + 1] = -400;
      }
    }
    if (alive) {
      pool.geo.attributes.position.needsUpdate = true;
      pool.geo.attributes.color.needsUpdate = true;
    }
  }

  function frameDistance(aspect) {
    const fovRad = (FOV * Math.PI) / 180;
    const wantW = LANE * 2 + 1.9;
    const dist = wantW / (2 * Math.tan(fovRad / 2) * Math.max(0.38, aspect));
    return clamp(dist, 6.6, 16);
  }

  function resize(w, h) {
    width = Math.max(2, w);
    height = Math.max(2, h);
    const pr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fitDist = frameDistance(camera.aspect);
  }

  function project(x, y, z) {
    tmp.set(x, y, z).project(camera);
    return {
      x: (tmp.x * 0.5 + 0.5) * width,
      y: (-tmp.y * 0.5 + 0.5) * height,
      behind: tmp.z > 1
    };
  }

  function hookWorldY(sim) {
    return -sim.hook.depth * M2W;
  }

  function placeLine(sim, time) {
    const show = sim.mode !== 'toss' && sim.mode !== 'summary';
    line.visible = show;
    if (!show) return;
    rodTip.getWorldPosition(tipWorld);
    const hx = hook.position.x;
    const hy = hook.position.y;
    const hz = hook.position.z;
    for (let i = 0; i < LINE_N; i++) {
      const u = i / (LINE_N - 1);
      const bow = Math.sin(u * Math.PI) * (0.18 + Math.sin(time * 3) * 0.05);
      const x = tipWorld.x + (hx - tipWorld.x) * u + bow;
      const y = tipWorld.y + (hy - tipWorld.y) * u;
      const z = tipWorld.z + (hz - tipWorld.z) * u;
      const half = 0.018;
      linePos[i * 6] = x - half;
      linePos[i * 6 + 1] = y;
      linePos[i * 6 + 2] = z;
      linePos[i * 6 + 3] = x + half;
      linePos[i * 6 + 4] = y;
      linePos[i * 6 + 5] = z;
    }
    lineGeo.attributes.position.needsUpdate = true;
    if (sim.mode === 'tension' && sim.tension) {
      const v = sim.tension.v;
      const band = sweetBand();
      const sweet = v >= band.lo && v <= band.hi;
      const hot = v > band.hi + 0.12;
      line.material.color.set(sweet ? 0x8affc8 : hot ? 0xff5a6a : 0xd7f6ff);
      line.material.opacity = sweet ? 1 : 0.8;
    } else {
      line.material.color.set(0xd7f6ff);
      line.material.opacity = 0.8;
    }
  }

  function applyLook() {
    const boatSkin = boatById(save.boat);
    hull.color.set(boatSkin.hull);
    deck.color.set(boatSkin.deck);
    cabinMat.color.set(boatSkin.cabin);
    red.color.set(boatSkin.trim);
    for (const key of Object.keys(boatBits)) {
      const on = key === boatSkin.id;
      for (const m of boatBits[key]) m.visible = on;
    }
    if (boatSkin.id === 'night') nightLamp.intensity = 4.5;
    const skin = skinById(save.skin);
    metal.color.set(skin.c);
    const glowSkin = skin.id === 'lantern' || skin.id === 'ghost' || skin.id === 'tideglass';
    bulbMat.color.set(glowSkin ? skin.c : '#ffe2b0');
    feather.visible = skin.id === 'coral';
    trident.visible = skin.id === 'trident';
    glassBulb.visible = glowSkin;
    if (glowSkin) glassBulb.material.color.set(skin.c);
  }

  let themeId = '';
  const themeTint = new THREE.Color();
  function applyTheme(id) {
    const reg = regionById(id || 'atoll');
    if (themeId === reg.id) return;
    themeId = reg.id;
    const sky = reg.sky;
    hexVec(sky.hor, skyUniforms.uHor.value);
    hexVec(sky.mid, skyUniforms.uMid.value);
    hexVec(sky.top, skyUniforms.uTop.value);
    hexVec(sky.glow, skyUniforms.uGlow.value);
    hexVec(sky.disc, skyUniforms.uDisc.value);
    skyUniforms.uSunDir.value.set(reg.sunDir[0], reg.sunDir[1], reg.sunDir[2]);
    hexVec(reg.water.deep, waterUniforms.uDeep.value);
    hexVec(reg.water.mid, waterUniforms.uMid.value);
    hexVec(reg.water.spec, waterUniforms.uSpec.value);
    sunBall.material.color.set(reg.id === 'fjord' ? 0xf4fbff : reg.id === 'ruins' ? 0xb6ffd0 : reg.id === 'caldera' ? 0xffb060 : 0xfff1c4);
    for (const cloud of clouds) cloud.material.color.set(reg.cloud);
    for (let i = 0; i < wallMats.length; i++) {
      const base = new THREE.Color(ZONES[i].wall);
      if (reg.wallMix) base.lerp(new THREE.Color(reg.wall), reg.wallMix);
      wallMats[i].color.copy(base);
      if (reg.id === 'caldera') {
        wallMats[i].emissive.set(0x3a0c06);
        wallMats[i].emissiveIntensity = 0.16 + (i / wallMats.length) * 0.28;
      } else if (reg.id === 'ruins') {
        wallMats[i].emissive.set(0x0c3a28);
        wallMats[i].emissiveIntensity = 0.14;
      } else if (reg.id === 'fjord') {
        wallMats[i].emissive.set(0x123040);
        wallMats[i].emissiveIntensity = 0.08;
      } else {
        const rift = ZONES[i].id === 'rift';
        wallMats[i].emissive.set(rift ? 0x3a0c06 : 0x000000);
        wallMats[i].emissiveIntensity = rift ? 0.35 : 0;
      }
    }
    themeTint.set(reg.rock);
    for (let i = 0; i < rockBases.length; i++) {
      const c = rockBases[i].clone();
      if (reg.wallMix) c.lerp(themeTint, reg.wallMix);
      rocks.setColorAt(i, c);
      pebbles.setColorAt(i, c);
    }
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    for (const key of Object.keys(scenery)) scenery[key].visible = key === reg.id;
  }

  function applyLight(sim) {
    const reg = regionById(save.region || sim.region || 'atoll');
    applyTheme(reg.id);
    const depth = Math.max(0, sim.hook.depth);
    const playing = sim.mode === 'descent' || sim.mode === 'ascent' || sim.mode === 'drop' || sim.mode === 'tension' || sim.mode === 'dive' || sim.mode === 'rise';
    const rgb = zoneRgb(playing ? depth : 0, reg.id);
    const col = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    const dark = playing ? clamp((depth - 90) / 340, 0, 1) : 0;
    if (camera.position.y > 0.15 && !playing) {
      scene.fog.color.set(reg.fogAbove);
      scene.fog.density = reg.id === 'caldera' ? 0.018 : 0.011;
    } else {
      scene.fog.color.copy(col);
      scene.fog.density = 0.016 + dark * 0.07;
    }
    renderer.setClearColor(scene.fog.color, 1);
    hemi.intensity = 0.85 * (1 - dark);
    sun.intensity = 3.1 * (1 - dark);
    if (reg.id === 'fjord') sun.color.set(dark > 0.45 ? 0xc5e8ff : 0xe7f4ff);
    else if (reg.id === 'ruins') sun.color.set(dark > 0.45 ? 0x8dffc0 : 0xc8ffe0);
    else if (reg.id === 'caldera') sun.color.set(0xff6030);
    else sun.color.set(dark > 0.45 ? 0x9ec4e8 : 0xfff0d0);
    ambient.intensity = 0.36 * (1 - dark * 0.94);
    const lv = save.up.lantern | 0;
    const reach = upgradeValue(save, 'lantern');
    lantern.intensity = (36 + lv * 16) * (0.22 + dark * 2.1);
    lantern.distance = 6.2 + (reach / 90) * 3.4 + lv * 0.7;
    lantern.color.set(dark > 0.5 ? 0xffe0b0 : 0xfff4d8);
    const rift = playing && depth >= 1200 && (reg.id === 'atoll' || reg.id === 'caldera');
    if (rift) {
      scene.fog.color.set(reg.id === 'caldera' ? 0x6a140c : 0x4a140e);
      scene.fog.density = reg.id === 'caldera' ? 0.05 : 0.042;
      ambient.color.set(0xffb080);
      ambient.intensity = 0.28;
      hemi.color.set(0xff7840);
      hemi.groundColor.set(0x2a0808);
      hemi.intensity = 0.55;
      sun.color.set(0xff6030);
      sun.intensity = 0.7;
      lantern.color.set(0xff9a40);
      riftLight.intensity = reg.id === 'caldera' ? 9 : 7.5;
      riftLight.position.set(sim.hook.x, -depth * M2W, 0.4);
    } else {
      ambient.color.set(reg.ambient);
      hemi.color.set(reg.hemi);
      hemi.groundColor.set(reg.ground);
      riftLight.intensity = 0;
      if (playing && reg.id === 'fjord') lantern.color.set(0xd7f4ff);
      else if (playing && reg.id === 'ruins') lantern.color.set(0xb6ffd0);
      else if (playing && reg.id === 'caldera') lantern.color.set(0xff9a40);
    }
    if (sim.frenzy > 0) {
      lantern.color.set(0xffd76a);
      lantern.intensity *= 1.35;
    }
    if (sim.sonar && sim.sonar.life > 0 && sim.sonar.maxLife) {
      const k = sim.sonar.life / sim.sonar.maxLife;
      scene.fog.density *= (1 - 0.55 * k);
      ambient.intensity += 0.28 * k;
      lantern.intensity *= (1 + 1.5 * k);
      lantern.distance += 7 * k;
    }
    sky.visible = camera.position.y > -0.35;
    water.visible = camera.position.y > -0.05;
  }

  function sync(sim, dt) {
    const time = reduced ? sim.t * 0.2 : sim.t;
    waterUniforms.uTime.value = time;
    if (gen !== sim.worldGen) rebuild(sim);

    for (const e of sim.fx) {
      if (e.k === 'burst') emit(spark, e.x, e.y, e.z, e.color || '#ffffff', e.n || 10, e.speed || 2);
      else if (e.k === 'bubbles') emit(bubbles, e.x, e.y, e.z || 0, '#e7f7ff', e.n || 8, 1.1);
      else if (e.k === 'splash') emitSplash(e.x, e.y || 0.1, e.z || 0.2, e.n || 24);
      else if (e.k === 'shake') { shakeM = Math.max(shakeM, e.m || 0.2); shakeT = Math.max(shakeT, 0.28); }
    }
    sim.fx.length = 0;
    stepPool(spark, dt, 0.2);
    stepPool(bubbles, dt, 1.4);
    if (shakeT > 0) {
      shakeT -= dt;
      if (shakeT <= 0) shakeM = 0;
    }

    boat.position.y = Math.sin(time * 1.35) * 0.07;
    boat.rotation.z = Math.sin(time * 1.05) * (reduced ? 0 : 0.035);
    boat.rotation.x = Math.sin(time * 0.8) * 0.02;
    const regId = (save.region || sim.region || 'atoll');
    if (!reduced) {
      for (let i = 0; i < clouds.length; i++) clouds[i].position.x += dt * (0.35 + i * 0.05);
      if (clouds[0].position.x > 50) {
        for (const c of clouds) c.position.x -= 90;
      }
    }
    for (let i = 0; i < kelp.length; i++) {
      kelp[i].rotation.z = Math.sin(time * 1.3 + i) * 0.12;
      kelp[i].visible = regId === 'atoll' && (sim.hook.depth < 80 || sim.mode === 'title' || sim.mode === 'dock' || sim.mode === 'sail');
    }
    if (scenery.fjord.visible && !reduced) {
      for (let i = 0; i < bergs.length; i++) {
        bergs[i].position.y = bergs[i].userData.baseY + Math.sin(time * 0.8 + i) * 0.08;
        bergs[i].rotation.z = Math.sin(time * 0.45 + i) * 0.06;
      }
    }
    if (scenery.caldera.visible && !reduced) {
      for (let i = 0; i < plume.length; i++) {
        plume[i].position.y = plume[i].userData.baseY + ((time * 0.4 + i * 0.17) % 1.3);
      }
    }

    applyLook();

    const mode = sim.mode;
    const above = mode === 'title' || mode === 'dock' || mode === 'summary';
    fitDist = frameDistance(camera.aspect);
    if (mode === 'sail') {
      const u = Math.min(1, (sim.modeT || 0) / 1.2);
      const sway = Math.sin(u * Math.PI);
      boat.position.x = sway * 3.1;
      camWant.set(sway * 1.3, 3.55, 10.4);
      look.set(sway * 2.1, 0.7, -0.8);
    } else if (above || mode === 'toss') {
      boat.position.x = 0;
      const spin = reduced ? 0 : Math.sin(time * 0.25) * 0.7;
      camWant.set(spin, mode === 'toss' ? 4.4 : 2.7, mode === 'toss' ? 8.4 : 8.6);
      look.set(0, mode === 'toss' ? 2.5 : 0.85, mode === 'toss' ? 1.3 : -0.15);
    } else {
      boat.position.x = 0;
      const y = hookWorldY(sim);
      const ahead = mode === 'ascent' ? 1 : -1;
      const dist = fitDist;
      camWant.set(sim.hook.x * 0.28 - sim.hook.vx * 0.05, y + dist * 0.06, dist);
      look.set(sim.hook.x * 0.12, y + ahead * dist * 0.24, 0);
    }
    const k = 1 - Math.exp(-5.5 * Math.max(0.001, dt));
    camera.position.lerp(camWant, k);
    const roll = reduced ? 0 : clamp(-sim.hook.vx * 0.045, -0.16, 0.16);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    if (shakeT > 0 && !sim.paused) {
      camera.position.x += (Math.random() - 0.5) * shakeM * 0.35;
      camera.position.y += (Math.random() - 0.5) * shakeM * 0.35;
    }
    camera.lookAt(look);
    sky.position.copy(camera.position);

    const dash = sim.dashT > 0 ? 1.22 : 1;
    hook.scale.set(1.55 * dash, 1.55, 1.55);
    hook.position.set(sim.hook.x, hookWorldY(sim), 0.05);
    hook.rotation.z = clamp(-sim.hook.vx * 0.08, -0.45, 0.45);
    const diving = mode === 'dive' || mode === 'rise';
    hook.visible = mode !== 'toss' && mode !== 'summary';
    bell.visible = diving && hook.visible;
    shank.visible = !diving;
    bend.visible = !diving;
    bobber.visible = !diving;
    if (diving) {
      bellLight.intensity = 6 + Math.sin(time * 7) * 1.4;
      bulb.visible = false;
      glow.visible = true;
      glow.material.color.set(sim.dive && sim.dive.o2 / sim.dive.o2Max < 0.28 ? 0xff8d9a : 0x9aefff);
    } else {
      bellLight.intensity = 0;
      bulb.visible = true;
      glow.material.color.set(0xffe2b0);
    }
    const showShield = mode === 'descent' && sim.armor > 0;
    shield.visible = showShield;
      if (showShield) {
      const s = (sim.hookR + 0.22 + Math.sin(time * 6) * 0.02) / 1.55;
      shield.scale.setScalar(s);
    }
    glow.scale.setScalar(1 + Math.sin(time * 5) * 0.08);

    endRing.position.set(0, -sim.maxDepth * M2W, 0);
    endLabel.position.set(-0.2, -sim.maxDepth * M2W + 0.35, 0.6);
    endRing.visible = mode === 'descent' || mode === 'ascent';
    endLabel.visible = endRing.visible;
    for (const sprite of depthLabels) sprite.visible = sprite.userData.depthM <= sim.maxDepth + 5;

    const camDepth = sim.hook.depth;
    for (const f of sim.fish) {
      const g = fishMap.get(f.id);
      if (!g) continue;
      const toss = mode === 'toss' || mode === 'summary' ? sim.toss.find(t => t.f === f) : null;
      if (toss) {
        g.visible = !!toss.on && !f.dead;
        if (!g.visible) continue;
        if (toss.done && mode === 'summary') {
          g.position.set(toss.x, 0.82, clamp(toss.z, 0.2, 1.8));
          g.rotation.set(0, 0, 0);
        } else if (!toss.done) {
          g.position.set(toss.x, toss.y, toss.z);
          g.rotation.set(toss.rot * 0.35, toss.rot, 0);
        } else {
          g.position.set(toss.x, toss.y, toss.z);
        }
        g.scale.setScalar(1.15);
        g.userData.tick(time);
        continue;
      }
      if (f.dead) { g.visible = false; continue; }
      const near = Math.abs(f.depth - camDepth) < 120 || f.caught || sim.ambient;
      g.visible = near;
      if (!near) continue;
      g.position.set(f.x, -f.depth * M2W, f.z || 0);
      if (f.struggle) {
        g.rotation.set(Math.sin(time * 20) * 0.35, Math.sin(time * 14) * 0.45, Math.sin(time * 22) * 0.4);
      } else if (f.caught && mode !== 'toss') {
        g.rotation.set(0, 0, -Math.PI / 2 + Math.sin(time * 6 + f.phase) * 0.18);
      } else if (!g.userData.radial) {
        g.rotation.set(0, f.dir < 0 ? Math.PI : 0, Math.sin(time * 2 + f.phase) * 0.08);
      } else {
        g.rotation.set(0, time * 0.2 + f.phase, 0);
      }
      const puff = 1 + Math.max(0, f.puff) * 0.45;
      const goldPulse = f.gold ? (1 + Math.sin(time * 8 + f.phase) * 0.07) : 1;
      const alert = f.alert > 0.35 ? (1 + Math.sin(time * 18) * 0.08) : 1;
      g.scale.setScalar(puff * goldPulse * alert);
      const deepGlow = clamp((camDepth - 260) / 420, 0, 1.5);
      if (deepGlow > 0.02) {
        g.traverse(obj => {
          const m = obj.material;
          if (!m || m.userData.baseEm == null || m.userData.baseEm <= 0) return;
          m.emissiveIntensity = m.userData.baseEm * (1 + deepGlow * 2.5);
        });
      }
      g.userData.tick(time);
    }

    for (const c of sim.coins) {
      const m = coinMap.get(c.id);
      if (!m) continue;
      m.visible = !c.got && Math.abs(c.depth - camDepth) < 130;
      if (!m.visible) continue;
      m.position.set(c.x, -c.depth * M2W, 0.15);
      m.rotation.z = time * 3 + c.depth;
    }

    const under = mode === 'descent' || mode === 'ascent' || mode === 'dive' || mode === 'rise';
    for (let i = 0; i < bubbleSeed.length; i++) {
      const b = bubbleSeed[i];
      b.y += dt * b.s;
      if (b.y > 1) b.y -= 1;
      const y = hook.position.y + (b.y - 0.2) * 2.4;
      bubblePos[i * 3] = hook.position.x + Math.cos(b.a + time) * b.r;
      bubblePos[i * 3 + 1] = y;
      bubblePos[i * 3 + 2] = Math.sin(b.a) * 0.2;
    }
    bubbleGeo.attributes.position.needsUpdate = true;
    bubblePts.visible = under;

    for (let i = 0; i < 180; i++) {
      snowPos[i * 3 + 1] -= dt * (0.25 + (i % 5) * 0.05);
      const localY = snowPos[i * 3 + 1];
      if (localY < -9) snowPos[i * 3 + 1] = 9;
    }
    snow.position.set(camera.position.x, camera.position.y - 2, 2);
    const drift = clamp(camDepth / 400, 0, 1);
    const sc = snowGeo.attributes.color;
    let sr = 0.65 - drift * 0.2;
    let sg = 0.8;
    let sb = 0.85 + drift * 0.15;
    if (regId === 'fjord') { sr = 0.9; sg = 0.96; sb = 1; }
    else if (regId === 'ruins') { sr = 0.45; sg = 0.85; sb = 0.62; }
    else if (regId === 'caldera') { sr = 1; sg = 0.45; sb = 0.18; }
    for (let i = 0; i < 180; i++) {
      sc.array[i * 3] = sr;
      sc.array[i * 3 + 1] = sg;
      sc.array[i * 3 + 2] = sb;
    }
    sc.needsUpdate = true;
    snowGeo.attributes.position.needsUpdate = true;
    const weather = (regId === 'fjord' || regId === 'caldera') && (mode === 'title' || mode === 'dock' || mode === 'sail' || mode === 'toss' || mode === 'summary');
    snow.visible = under || mode === 'drop' || weather;

    const shallow = clamp(1 - Math.max(0, camDepth) / 150, 0, 1);
    const aboveWater = mode === 'title' || mode === 'dock' || mode === 'toss' || mode === 'summary';
    const beamFade = aboveWater ? 0.45 : shallow;
    beamMat.opacity = 0.05 + beamFade * 0.1;
    for (let i = 0; i < beams.length; i++) {
      beams[i].visible = beamFade > 0.04;
      beams[i].rotation.z = (i - 2) * 0.07 + Math.sin(time * 0.6 + i) * 0.03;
    }
    caustic.visible = beamFade > 0.04;
    causticUniforms.uFade.value = beamFade;
    const showLava = regId === 'atoll' || regId === 'caldera';
    for (let i = 0; i < lavaCracks.length; i++) {
      lavaCracks[i].visible = showLava;
      lavaCracks[i].material.opacity = 0.55 + Math.sin(time * 3 + i) * 0.25;
    }

    const fast = (mode === 'descent' && camDepth > 28) || sim.dashT > 0 || (diving && sim.dive && (sim.dive.boostHeld || sim.dive.thrust > 0));
    speedLines.visible = !!fast && !sim.paused;
    speedLines.material.opacity = sim.dashT > 0 || (sim.dive && sim.dive.boostHeld) ? 0.55 : 0.28;
    if (fast) {
      for (let i = 0; i < 48; i++) {
        const x = ((i * 17) % 50) / 50 * 6 - 3;
        const y0 = ((Math.sin(time * 6 + i) * 0.5 + 0.5) * 7) - 3.5;
        const len = 0.35 + (i % 5) * 0.12;
        speedPos[i * 6] = x;
        speedPos[i * 6 + 1] = y0;
        speedPos[i * 6 + 2] = 0;
        speedPos[i * 6 + 3] = x;
        speedPos[i * 6 + 4] = y0 - len;
        speedPos[i * 6 + 5] = 0;
      }
      speedGeo.attributes.position.needsUpdate = true;
    }

    placeLine(sim, time);
    applyLight(sim);
    fieldView.sync(sim, time);
  }

  function render() {
    renderer.render(scene, camera);
    if (!globalThis.__AA_SAMPLE) return;
    const gl = renderer.getContext();
    const w = renderer.drawingBufferWidth;
    const h = renderer.drawingBufferHeight;
    const px = new Uint8Array(4);
    const spots = [];
    for (const fy of [0.8, 0.55, 0.3]) {
      gl.readPixels((w * 0.5) | 0, (h * fy) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      spots.push([px[0], px[1], px[2]]);
    }
    let spread = 0;
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        spread = Math.max(spread, Math.abs(spots[i][0] - spots[j][0]) + Math.abs(spots[i][1] - spots[j][1]) + Math.abs(spots[i][2] - spots[j][2]));
      }
    }
    lastSample = {
      r: spots[1][0], g: spots[1][1], b: spots[1][2],
      spots, spread,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      glError: gl.getError()
    };
  }

  function pickToss(clientX, clientY, rect) {
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(fishRoot.children, true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj && obj.userData.fishId == null) obj = obj.parent;
      if (obj && obj.userData.fishId != null) return obj.userData.fishId;
    }
    return 0;
  }

  resize(canvas.clientWidth || 390, canvas.clientHeight || 700);

  return {
    renderer, scene, camera, resize, sync, render, project, pickToss,
    get fitDist() { return fitDist; },
    get sample() { return lastSample; },
    get width() { return width; },
    get height() { return height; },
    look() {
      return {
        hull: '#' + hull.color.getHexString(),
        lure: '#' + metal.color.getHexString(),
        boat: save.boat,
        skin: save.skin,
        region: save.region || 'atoll',
        fog: '#' + scene.fog.color.getHexString()
      };
    }
  };
}

function meshBox(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}
