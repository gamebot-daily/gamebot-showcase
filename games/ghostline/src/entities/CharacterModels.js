import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COLORS } from '../config/constants.js';
import {
  createGlowSprite,
  createPlayerMeshProcedural,
  createEchoMeshProcedural,
  createEnemyMeshProcedural
} from './MeshFactory.js';

const MODEL_URLS = {
  runner: './models/fixed_runner.glb',
  echo: './models/fixed_echo.glb',
  guard: './models/fixed_guard.glb',
  enforcer: './models/fixed_enforcer.glb',
  wire_cutter: './models/fixed_wire_cutter.glb',
  boss: './models/fixed_archon_boss.glb'
};

const ENEMY_TYPE_TO_MODEL = {
  striker: 'guard',
  shield: 'guard',
  sniper: 'guard',
  armored: 'guard',
  link_twin: 'guard',
  turret: 'guard',
  enforcer: 'enforcer',
  wire_cutter: 'wire_cutter',
  boss_archon: 'boss'
};

/** Visual-only heights (collision radii stay in constants / EnemyAI). */
const TARGET_HEIGHT = {
  runner: 2.95,
  echo: 2.95,
  guard: 2.88,
  enforcer: 3.25,
  wire_cutter: 2.78,
  boss: 6.6
};

const VISUAL_SCALE = 1.22;

const ENEMY_PALETTE = {
  turret: { color: 0xff4d4d, scale: 1.0, ring: 0xff3b55 },
  striker: { color: 0xff2b75, scale: 1.05, ring: 0xff1e7a },
  shield: { color: 0x389bff, scale: 1.15, ring: 0x38b6ff },
  sniper: { color: 0xffbe2e, scale: 1.05, ring: 0xffbe2e },
  wire_cutter: { color: 0x2bff88, scale: 0.92, ring: 0x2bff88 },
  link_twin: { color: 0xff7b29, scale: 1.12, ring: 0xff7b29 },
  enforcer: { color: 0xe6194b, scale: 1.38, ring: 0xff1e50 },
  armored: { color: 0xff8c2e, scale: 1.18, ring: 0xffbe2e },
  boss_archon: { color: 0xff1e7a, scale: 2.35, ring: 0xff1e7a }
};

const templates = {};
let modelsReady = false;
let modelsFailed = false;
let loadPromise = null;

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

function cloneTemplate(key) {
  const tpl = templates[key];
  if (!tpl) return null;
  const root = new THREE.Group();
  const model = cloneSkinned(tpl.scene);
  root.add(model);
  return { root, gltf: tpl, model };
}

function boostReadabilityMaterials(object, accentHex, emissiveBoost = 2.8) {
  const accent = new THREE.Color(accentHex);
  object.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.color) {
        const base = m.color.clone();
        base.lerp(new THREE.Color(0x88aacc), 0.22);
        base.lerp(accent, 0.12);
        m.color.copy(base);
      }
      if (m.emissive) {
        m.emissive = m.emissive.clone?.() || m.emissive;
        m.emissive.copy(accent);
        m.emissiveIntensity = emissiveBoost;
      }
      if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.45);
      if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.42);
    }
  });
}

function addTypeAccent(root, accentHex, y = 1.38, spriteScale = 4.2, opacity = 0.78) {
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.1, 0.18),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  visor.position.set(0, y, 0.32);
  visor.name = 'typeVisorAccent';
  root.add(visor);
  const glow = createGlowSprite(accentHex, spriteScale, opacity);
  glow.position.y = y - 0.05;
  glow.name = 'typeChestGlow';
  root.add(glow);
}

function addEnemyDecor(root, type, cfg) {
  const ringRad = type === 'boss_archon' ? 2.5 : 0.85 * cfg.scale;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ringRad * 0.82, ringRad, 20),
    new THREE.MeshBasicMaterial({
      color: cfg.ring,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.08;
  ring.name = 'enemyRing';
  root.add(ring);

  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(1.7 * cfg.scale, 2.1 * cfg.scale, 1.7 * cfg.scale),
    new THREE.MeshBasicMaterial({ color: COLORS.ice, transparent: true, opacity: 0.42 })
  );
  ice.position.y = 1.05 * cfg.scale;
  ice.visible = false;
  ice.name = 'iceBlock';
  root.add(ice);

  if (type === 'shield') {
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.5, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x38b6ff, transparent: true, opacity: 0.45 })
    );
    shield.position.set(0, 1.0, 0.95);
    shield.name = 'frontShield';
    root.add(shield);
  }

  if (type !== 'wire_cutter' && type !== 'boss_archon') {
    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0.85 })
    );
    muzzle.position.set(0, 1.22 * cfg.scale, 0.48 * cfg.scale);
    muzzle.name = 'muzzleCharge';
    muzzle.visible = false;
    root.add(muzzle);
  }

  if (type === 'armored') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: COLORS.gold,
      emissive: COLORS.gold,
      emissiveIntensity: 1.1,
      metalness: 0.9,
      roughness: 0.25
    });
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.42), goldMat);
    padL.position.set(-0.52 * cfg.scale, 1.35 * cfg.scale, 0.12);
    const padR = padL.clone();
    padR.position.x = 0.52 * cfg.scale;
    root.add(padL, padR);
  }
}

function attachCharacterMeta(root, meta) {
  root.userData.characterMeta = meta;
}

export function getCharacterModelsStatus() {
  return { ready: modelsReady, failed: modelsFailed, fallback: !modelsReady || modelsFailed };
}

export function preloadCharacterModels() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const loader = new GLTFLoader();
    try {
      for (const [key, url] of Object.entries(MODEL_URLS)) {
        const gltf = await loader.loadAsync(url);
        fitModelToGround(gltf.scene, TARGET_HEIGHT[key] || 2.05);
        templates[key] = gltf;
      }
      modelsReady = true;
    } catch (err) {
      console.warn('[GHOSTLINE] Character model preload failed; using procedural fallback.', err);
      modelsFailed = true;
    }
  })();
  return loadPromise;
}

export function createPlayerMesh() {
  if (!modelsReady) return createPlayerMeshProcedural();
  const cloned = cloneTemplate('runner');
  if (!cloned) return createPlayerMeshProcedural();
  const { root, model } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  boostReadabilityMaterials(model, COLORS.cyan, 3.1);
  addTypeAccent(root, COLORS.cyan, 1.42, 4.6, 0.82);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.cyan, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.08;
  root.add(halo);
  const glow = createGlowSprite(COLORS.cyan, 4.2, 0.62);
  glow.position.y = 1.25;
  root.add(glow);
  attachCharacterMeta(root, { kind: 'soldier', rigKey: 'runner', usingGlb: true, movePhase: Math.random() * 6.28 });
  return root;
}

export function createEchoMesh() {
  if (!modelsReady) return createEchoMeshProcedural();
  const cloned = cloneTemplate('echo');
  if (!cloned) return createEchoMeshProcedural();
  const { root, model } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  boostReadabilityMaterials(model, COLORS.violet, 3.2);
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.transparent = true;
      m.opacity = 0.78;
    }
  });
  addTypeAccent(root, COLORS.violet, 1.4, 4.8, 0.85);
  const glow = createGlowSprite(COLORS.violet, 4.4, 0.72);
  glow.position.y = 1.28;
  root.add(glow);
  attachCharacterMeta(root, { kind: 'soldier', rigKey: 'echo', usingGlb: true, movePhase: Math.random() * 6.28 });
  return root;
}

export function createEnemyMesh(type) {
  if (!modelsReady) return createEnemyMeshProcedural(type);
  const cfg = ENEMY_PALETTE[type] || ENEMY_PALETTE.striker;
  const modelKey = ENEMY_TYPE_TO_MODEL[type] || 'guard';
  const cloned = cloneTemplate(modelKey);
  if (!cloned) return createEnemyMeshProcedural(type);

  const { root, gltf, model } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  const extraScale = type === 'enforcer' ? 1.06 : type === 'boss_archon' ? 1.05 : cfg.scale * (type === 'wire_cutter' ? 1 : 0.96);
  if (extraScale !== 1) model.scale.multiplyScalar(extraScale);

  const emBoost = type === 'boss_archon' ? 3.4 : type === 'enforcer' ? 3.0 : 2.85;
  boostReadabilityMaterials(model, cfg.color, emBoost);
  if (type !== 'boss_archon') {
    addTypeAccent(root, cfg.color, type === 'wire_cutter' ? 1.28 : 1.36, type === 'enforcer' ? 5.2 : 4.4, 0.8);
  } else {
    const glow = createGlowSprite(cfg.color, 8.5, 0.72);
    glow.position.y = 2.8;
    root.add(glow);
  }
  addEnemyDecor(root, type, cfg);

  const meta = {
    kind: modelKey === 'wire_cutter' ? 'wire_cutter' : modelKey === 'boss' ? 'boss' : 'soldier',
    rigKey: modelKey,
    enemyType: type,
    usingGlb: true,
    movePhase: Math.random() * 6.28,
    mixer: null,
    animAction: null,
    hitFlash: 0
  };

  if (modelKey === 'wire_cutter' && gltf.animations?.length) {
    const idle =
      gltf.animations.find((c) => /idle/i.test(c.name)) ||
      gltf.animations[0];
    meta.mixer = new THREE.AnimationMixer(model);
    meta.animAction = meta.mixer.clipAction(idle);
    meta.animAction.play();
  } else if (modelKey === 'boss' && gltf.animations?.length) {
    meta.mixer = new THREE.AnimationMixer(model);
    meta.animAction = meta.mixer.clipAction(gltf.animations[0]);
    meta.animAction.play();
  }

  attachCharacterMeta(root, meta);
  return root;
}

/** Simple procedural idle / move / hit motion for soldier rigs and mixers. */
export function tickCharacterAnimations(dt, meshes, { moving = false, hit = false } = {}) {
  for (const mesh of meshes) {
    if (!mesh?.visible) continue;
    const meta = mesh.userData.characterMeta;
    if (!meta?.usingGlb) continue;

    if (meta.mixer) {
      meta.mixer.update(dt);
      continue;
    }

    if (meta.kind !== 'soldier') continue;
    meta.movePhase += dt * (moving ? 9 : 4);
    const bob = Math.sin(meta.movePhase) * (moving ? 0.06 : 0.025);
    const sway = Math.sin(meta.movePhase * 0.5) * 0.04;
    if (mesh.children[0]) {
      mesh.children[0].position.y = bob;
      mesh.children[0].rotation.z = sway;
    }
    if (hit) {
      meta.hitFlash = 0.12;
    }
    if (meta.hitFlash > 0) {
      meta.hitFlash -= dt;
      mesh.rotation.x = Math.sin(meta.hitFlash * 40) * 0.08;
    } else {
      mesh.rotation.x *= 0.85;
    }
  }
}

export function refreshPlayerMeshWithModels(engine) {
  if (!modelsReady || !engine?.playerMesh) return;
  const p = engine.player;
  const old = engine.playerMesh;
  engine.sceneMgr.scene.remove(old);
  engine.playerMesh = createPlayerMesh();
  engine.playerMesh.position.set(p.x, 0, p.z);
  engine.playerMesh.rotation.y = p.yaw;
  engine.sceneMgr.scene.add(engine.playerMesh);
}