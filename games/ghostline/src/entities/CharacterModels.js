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

const SOLDIER_CLIPS = {
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  hit: 'Hit',
  death: 'Death'
};

function boostReadabilityMaterials(object, accentHex, emissiveBoost = 1.75) {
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

function indexAnimationClips(gltf) {
  const clips = {};
  for (const clip of gltf.animations || []) clips[clip.name] = clip;
  return clips;
}

function findClip(clips, pattern) {
  if (!clips) return null;
  for (const clip of Object.values(clips)) {
    if (pattern.test(clip.name)) return clip;
  }
  return null;
}

function playCharacterClip(meta, clip, { loop = true, fade = 0.14 } = {}) {
  if (!meta.mixer || !clip) return;
  const next = meta.mixer.clipAction(clip);
  next.reset();
  next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
  next.clampWhenFinished = !loop;
  if (meta.animAction && meta.animAction !== next) {
    meta.animAction.crossFadeTo(next, fade, true);
  }
  next.play();
  meta.animAction = next;
}

/** Wire-cutter neutral upper-arm bind pose retargeted onto soldier A-pose arms. */
const SOLDIER_ARM_STANCE_FIX = {
  upper_armL: new THREE.Quaternion().setFromEuler(new THREE.Euler(1.08, -0.92, -0.48)),
  upper_armR: new THREE.Quaternion().setFromEuler(new THREE.Euler(1.08, 0.92, 0.48)),
  shoulderL: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.18)),
  shoulderR: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.18)),
  forearmL: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0.05, 0.12)),
  forearmR: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -0.05, -0.12))
};

function bindSoldierStanceFixes(model) {
  const fixes = [];
  model.traverse((o) => {
    if (!o.isBone) return;
    const fix = SOLDIER_ARM_STANCE_FIX[o.name];
    if (fix) fixes.push({ bone: o, fix });
  });
  return fixes;
}

function setupSoldierAnimation(model, gltf, meta) {
  if (!gltf.animations?.length) return;
  meta.mixer = new THREE.AnimationMixer(model);
  meta.animClips = indexAnimationClips(gltf);
  meta.animState = 'idle';
  meta.hitLock = 0;
  meta.deathPlaying = false;
  meta.stanceFixes = bindSoldierStanceFixes(model);
  playCharacterClip(meta, meta.animClips[SOLDIER_CLIPS.idle]);
}

function applySoldierStanceFix(meta) {
  for (const { bone, fix } of meta.stanceFixes || []) {
    bone.quaternion.multiply(fix);
  }
}

function setupWireCutterAnimation(model, gltf, meta) {
  if (!gltf.animations?.length) return;
  meta.mixer = new THREE.AnimationMixer(model);
  meta.animClips = indexAnimationClips(gltf);
  meta.animState = 'idle';
  const idle =
    findClip(meta.animClips, /\|Idle$/) ||
    findClip(meta.animClips, /Idle/) ||
    gltf.animations[0];
  playCharacterClip(meta, idle);
}

function pickLocomotionClip(meta, moving, speed) {
  if (!moving) return meta.animClips?.[SOLDIER_CLIPS.idle];
  if (speed > 3.2 && meta.animClips?.[SOLDIER_CLIPS.run]) return meta.animClips[SOLDIER_CLIPS.run];
  return meta.animClips?.[SOLDIER_CLIPS.walk] || meta.animClips?.[SOLDIER_CLIPS.run];
}

function updateSoldierAnimation(meta, dt, { moving = false, speed = 0, hit = false, dying = false } = {}) {
  if (!meta.mixer) return;
  if (dying && meta.animClips?.[SOLDIER_CLIPS.death] && !meta.deathPlaying) {
    meta.deathPlaying = true;
    playCharacterClip(meta, meta.animClips[SOLDIER_CLIPS.death], { loop: false, fade: 0.08 });
    meta.animState = 'death';
  }
  if (meta.deathPlaying) {
    meta.mixer.update(dt);
    applySoldierStanceFix(meta);
    return;
  }
  const hitPulse = hit || meta.pendingHit;
  if (meta.pendingHit) meta.pendingHit = false;
  if (hitPulse && meta.animClips?.[SOLDIER_CLIPS.hit] && meta.hitLock <= 0) {
    playCharacterClip(meta, meta.animClips[SOLDIER_CLIPS.hit], { loop: false, fade: 0.06 });
    meta.animState = 'hit';
    meta.hitLock = 0.42;
  }
  if (meta.hitLock > 0) {
    meta.hitLock -= dt;
    if (meta.hitLock <= 0 && meta.animState === 'hit') meta.animState = '';
  }
  if (!meta.hitLock && meta.animState !== 'hit') {
    const clip = pickLocomotionClip(meta, moving, speed);
    const name = clip?.name || '';
    const want =
      name === SOLDIER_CLIPS.run ? 'run' : name === SOLDIER_CLIPS.walk ? 'walk' : moving ? 'walk' : 'idle';
    if (want !== meta.animState) {
      playCharacterClip(meta, clip);
      meta.animState = want;
    }
  }
  meta.mixer.update(dt);
  applySoldierStanceFix(meta);
}

function updateWireCutterAnimation(meta, dt, { moving = false, speed = 0 } = {}) {
  if (!meta.mixer) return;
  const want = moving && speed > 1 ? 'run' : 'idle';
  if (want !== meta.animState) {
    const clip =
      want === 'run'
        ? findClip(meta.animClips, /\|Run$/) || findClip(meta.animClips, /\|Walk$/)
        : findClip(meta.animClips, /\|Idle$/);
    if (clip) {
      playCharacterClip(meta, clip);
      meta.animState = want;
    }
  }
  meta.mixer.update(dt);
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
  const { root, model, gltf } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  boostReadabilityMaterials(model, COLORS.cyan, 1.9);
  addTypeAccent(root, COLORS.cyan, 1.42, 3.0, 0.5);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.cyan, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.08;
  root.add(halo);
  const glow = createGlowSprite(COLORS.cyan, 2.8, 0.38);
  glow.position.y = 1.25;
  root.add(glow);
  const meta = { kind: 'soldier', rigKey: 'runner', usingGlb: true, movePhase: Math.random() * 6.28 };
  setupSoldierAnimation(model, gltf, meta);
  attachCharacterMeta(root, meta);
  return root;
}

export function createEchoMesh() {
  if (!modelsReady) return createEchoMeshProcedural();
  const cloned = cloneTemplate('echo');
  if (!cloned) return createEchoMeshProcedural();
  const { root, model, gltf } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  boostReadabilityMaterials(model, COLORS.violet, 2.0);
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.transparent = true;
      m.opacity = 0.78;
    }
  });
  addTypeAccent(root, COLORS.violet, 1.4, 3.8, 0.64);
  const glow = createGlowSprite(COLORS.violet, 3.6, 0.54);
  glow.position.y = 1.28;
  root.add(glow);
  const meta = { kind: 'soldier', rigKey: 'echo', usingGlb: true, movePhase: Math.random() * 6.28 };
  setupSoldierAnimation(model, gltf, meta);
  attachCharacterMeta(root, meta);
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

  const emBoost = type === 'boss_archon' ? 2.5 : type === 'enforcer' ? 2.05 : 1.85;
  boostReadabilityMaterials(model, cfg.color, emBoost);
  if (type !== 'boss_archon') {
    addTypeAccent(root, cfg.color, type === 'wire_cutter' ? 1.28 : 1.36, type === 'enforcer' ? 4.0 : 3.5, 0.62);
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

  if (modelKey === 'wire_cutter') {
    setupWireCutterAnimation(model, gltf, meta);
  } else if (modelKey === 'boss' && gltf.animations?.length) {
    meta.mixer = new THREE.AnimationMixer(model);
    meta.animClips = indexAnimationClips(gltf);
    playCharacterClip(meta, gltf.animations[0]);
  } else if (meta.kind === 'soldier') {
    setupSoldierAnimation(model, gltf, meta);
  }

  attachCharacterMeta(root, meta);
  return root;
}

/** Drive GLB mixers from per-character gameplay state. */
export function tickCharacterAnimations(dt, entries) {
  const list = Array.isArray(entries) ? entries : [];
  for (const entry of list) {
    const mesh = entry?.mesh;
    if (!mesh?.visible) continue;
    const meta = mesh.userData.characterMeta;
    if (!meta?.usingGlb || !meta.mixer) continue;

    const moving = !!entry.moving;
    const speed = entry.speed ?? 0;
    const hit = !!entry.hit;
    const dying = !!entry.dying;

    if (meta.kind === 'soldier') {
      updateSoldierAnimation(meta, dt, { moving, speed, hit, dying });
    } else if (meta.rigKey === 'wire_cutter') {
      updateWireCutterAnimation(meta, dt, { moving, speed });
    } else {
      meta.mixer.update(dt);
    }
  }
}

export function getCharacterTemplateClipCounts() {
  const out = {};
  for (const [key, gltf] of Object.entries(templates)) {
    out[key] = gltf?.animations?.length ?? 0;
  }
  return out;
}

export function triggerCharacterHit(mesh) {
  const meta = mesh?.userData?.characterMeta;
  if (meta) meta.pendingHit = true;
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