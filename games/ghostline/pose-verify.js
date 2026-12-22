import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { setupSoldierRig, tickSoldierRigForPreview } from './src/entities/SoldierProceduralAnim.js';

const LINEUP = [
  { model: './models/fixed_runner.glb', state: 'idle', phase: 0 },
  { model: './models/fixed_runner.glb', state: 'run', phase: (Math.PI * 2) / 24 * 3 },
  { model: './models/fixed_runner.glb', state: 'run', phase: (Math.PI * 2) / 24 * 9 },
  { model: './models/fixed_guard.glb', state: 'idle', phase: 0 },
  { model: './models/fixed_guard.glb', state: 'walk', phase: (Math.PI * 2) / 24 * 4 },
  { model: './models/fixed_guard.glb', state: 'run', phase: (Math.PI * 2) / 24 * 6 }
];

const canvas = document.getElementById('pose-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(2400, 900, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a8a90);

scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x686878, 1.45));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(4, 12, 8);
scene.add(key);
const fill = new THREE.DirectionalLight(0xb8d8ff, 1.25);
fill.position.set(-8, 6, -4);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.9);
rim.position.set(0, 4, -10);
scene.add(rim);
const VISUAL_SCALE = 1.22;

function boostMaterials(object, accentHex) {
  const accent = new THREE.Color(accentHex);
  object.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.color) {
        const base = m.color.clone();
        base.lerp(new THREE.Color(0xd0dce8), 0.45);
        base.lerp(accent, 0.08);
        base.multiplyScalar(1.75);
        m.color.copy(base);
      }
      if (m.emissive) {
        m.emissive.copy(accent);
        m.emissiveIntensity = 0.95;
      }
      if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.35);
      if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.44);
    }
  });
}

const camera = new THREE.PerspectiveCamera(42, 2400 / 900, 0.1, 120);
const TARGET_HEIGHT = { runner: 2.95, guard: 2.88 };
const loader = new GLTFLoader();
const spacing = 2.05;

function fitModelToGround(scene, targetHeight) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const sy = size.y > 1e-4 ? targetHeight / size.y : 1;
  scene.scale.setScalar(sy);
  scene.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(scene);
  scene.position.y -= box2.min.y;
  scene.position.x -= center.x * sy;
  scene.position.z -= center.z * sy;
}

async function addFigure(spec, index) {
  const gltf = await loader.loadAsync(spec.model);
  const root = cloneSkinned(gltf.scene);
  const key = spec.model.includes('guard') ? 'guard' : 'runner';
  fitModelToGround(root, TARGET_HEIGHT[key] || 2.9);
  root.scale.multiplyScalar(VISUAL_SCALE);
  const accent = key === 'guard' ? 0xff2b75 : 0x38b6ff;
  boostMaterials(root, accent);
  const meta = {};
  setupSoldierRig(root, meta);
  tickSoldierRigForPreview(meta, spec.state, spec.phase);
  root.position.x = (index - 2.5) * spacing;
  scene.add(root);
}

for (let i = 0; i < LINEUP.length; i++) {
  await addFigure(LINEUP[i], i);
}

function renderShot(name, pos, lookAt, targetY = 1.35) {
  camera.position.copy(pos);
  camera.lookAt(lookAt.x, targetY, lookAt.z);
  renderer.render(scene, camera);
  const data = canvas.toDataURL('image/png');
  window.__POSE_SHOTS__ = window.__POSE_SHOTS__ || {};
  window.__POSE_SHOTS__[name] = data;
}

window.__POSE_SHOTS__ = {};
renderShot(
  'poses_front.png',
  new THREE.Vector3(0, 1.45, 11.5),
  new THREE.Vector3(0, 1.35, 0)
);
renderShot(
  'poses_game.png',
  new THREE.Vector3(0, 9.5, 9.2),
  new THREE.Vector3(0, 1.1, 0),
  1.1
);
window.__POSE_VERIFY_READY__ = true;