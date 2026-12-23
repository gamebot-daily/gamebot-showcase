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

/** Rigged Quaternius characters: shared 24-clip set, mixer-driven like wire_cutter. */
const QUATERNIUS_KEYS = new Set(['runner', 'echo', 'guard', 'enforcer', 'wire_cutter']);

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
  guard: 3.14,
  enforcer: 3.25,
  wire_cutter: 2.78,
  boss: 6.6
};

const VISUAL_SCALE = 1.3;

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

function cloneMeshMaterials(object) {
  object.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
  });
}

function cloneTemplate(key) {
  const tpl = templates[key];
  if (!tpl) return null;
  const root = new THREE.Group();
  const model = cloneSkinned(tpl.scene);
  cloneMeshMaterials(model);
  root.add(model);
  return { root, gltf: tpl, model };
}

const _headPos = new THREE.Vector3();
const _headQ = new THREE.Quaternion();
const _headOff = new THREE.Vector3();

function findHeadBone(model) {
  let head = null;
  model.traverse((o) => {
    if (!o.isBone) return;
    if (/^head$/i.test(o.name) || /:head$/i.test(o.name)) head = o;
  });
  return head;
}

/** Accent anchor at head (model posed at bind); converted to root local space. */
function headAccentInRoot(root, model, forward = 0.2) {
  const head = findHeadBone(model);
  if (!head) return null;
  model.updateMatrixWorld(true);
  head.getWorldPosition(_headPos);
  head.getWorldQuaternion(_headQ);
  _headOff.set(0, 0.035, forward).applyQuaternion(_headQ);
  _headPos.add(_headOff);
  root.updateMatrixWorld(true);
  const local = _headPos.clone();
  root.worldToLocal(local);
  return local;
}

function boostReadabilityMaterials(object, accentHex, emissiveBoost = 1.35) {
  const accent = new THREE.Color(accentHex);
  object.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.color) {
        const base = m.color.clone();
        base.lerp(new THREE.Color(0xc8d4e4), 0.38);
        base.lerp(accent, 0.08);
        base.multiplyScalar(1.72);
        m.color.copy(base);
      }
      if (m.emissive) {
        m.emissive = m.emissive.clone?.() || m.emissive;
        m.emissive.copy(accent);
        m.emissiveIntensity = Math.min(emissiveBoost, 1.28);
      }
      if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.38);
      if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.46);
    }
  });
}

/** Worker / guard: keep mesh albedo readable without accent emissive bloom near the player light. */
function boostGuardWorkerMaterials(object) {
  object.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      const name = m.name || '';
      if (m.color) {
        if (name === 'Worker_Yellow') {
          m.color.multiplyScalar(1.55);
          m.color.lerp(new THREE.Color(0xf0c43a), 0.28);
        } else if (name === 'Worker_Vest' || name === 'LightBrown') {
          m.color.multiplyScalar(1.32);
        } else if (name === 'Skin') {
          m.color.multiplyScalar(1.2);
        } else if (name === 'Grey' || name === 'Brown' || name === 'Brown2') {
          m.color.multiplyScalar(1.42);
          m.color.lerp(new THREE.Color(0x6d737a), 0.16);
        } else {
          const base = m.color.clone();
          const lum = 0.299 * base.r + 0.587 * base.g + 0.114 * base.b;
          if (lum > 0.5) {
            base.multiplyScalar(0.82);
            base.lerp(new THREE.Color(0x7a7268), 0.06);
          } else if (lum < 0.2) {
            base.multiplyScalar(1.22);
            base.lerp(new THREE.Color(0x98a0a8), 0.14);
          } else {
            base.multiplyScalar(1.1);
          }
          m.color.copy(base);
        }
      }
      if (m.emissive) {
        m.emissive.multiplyScalar(0.08);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = Math.min(m.emissiveIntensity, 0.05);
      }
      if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.34);
      if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.56);
    }
  });
}

/** Type accent on the vest only — helmet, skin, and pants keep Worker colors. */
function applyGuardTypeAccent(model, type, cfg) {
  const accent = new THREE.Color(cfg.color);
  const vestLerp =
    type === 'striker' ? 0.38 :
    type === 'shield' ? 0.4 :
    type === 'sniper' ? 0.32 :
    type === 'armored' ? 0.42 :
    type === 'link_twin' ? 0.36 :
    type === 'turret' ? 0.34 :
    0.34;

  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.color || m.name !== 'Worker_Vest') continue;
      m.color.lerp(accent, vestLerp);
      if (m.emissive) {
        m.emissive.copy(accent);
        m.emissiveIntensity = 0.2;
      }
    }
  });
}

function addWireCutterVisorAccent(root, accentHex, y, spriteScale = 4.2, opacity = 0.78) {
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.08, 0.16),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  visor.position.set(0, y, 0.28);
  visor.name = 'typeVisorAccent';
  root.add(visor);
  const glow = createGlowSprite(accentHex, spriteScale, opacity);
  glow.position.set(0, y - 0.06, 0.22);
  glow.name = 'typeChestGlow';
  root.add(glow);
}

function addHeadVisorAccent(root, model, accentHex, { spriteScale = 2.6, opacity = 0.48, showVisor = true } = {}) {
  const pos = headAccentInRoot(root, model);
  if (!pos) return;
  if (showVisor) {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.055, 0.1),
      new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.85 })
    );
    visor.position.copy(pos);
    visor.name = 'typeVisorAccent';
    root.add(visor);
  }
  const glow = createGlowSprite(accentHex, spriteScale, opacity);
  glow.position.copy(pos);
  glow.position.y -= 0.05;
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
      opacity: type === 'boss_archon' ? 0.78 : 0.9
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

function setupQuaterniusAnimation(model, gltf, meta) {
  if (!gltf.animations?.length) return;
  meta.mixer = new THREE.AnimationMixer(model);
  meta.animClips = indexAnimationClips(gltf);
  meta.animState = 'idle';
  meta.deathPlaying = false;
  const idle =
    findClip(meta.animClips, /\|Idle$/) ||
    findClip(meta.animClips, /Idle/) ||
    gltf.animations[0];
  playCharacterClip(meta, idle);
}

function updateQuaterniusAnimation(meta, dt, { moving = false, speed = 0, hit = false, dying = false } = {}) {
  if (!meta.mixer) return;

  if (dying && !meta.deathPlaying) {
    meta.deathPlaying = true;
    const death = findClip(meta.animClips, /\|Death$/);
    if (death) {
      playCharacterClip(meta, death, { loop: false, fade: 0.1 });
      meta.animState = 'death';
    }
  }
  if (meta.deathPlaying) {
    meta.mixer.update(dt);
    return;
  }

  if (hit || meta.pendingHit) {
    meta.pendingHit = false;
    const hitClip =
      findClip(meta.animClips, /\|HitRecieve$/) || findClip(meta.animClips, /\|HitRecieve_2$/);
    if (hitClip) playCharacterClip(meta, hitClip, { loop: false, fade: 0.08 });
  }

  const want = moving && speed > 1 ? 'run' : 'idle';
  if (want !== meta.animState && meta.animState !== 'death') {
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
  boostReadabilityMaterials(model, COLORS.cyan, 1.15);
  const headY = headAccentInRoot(root, model);
  addHeadVisorAccent(root, model, COLORS.cyan, { spriteScale: 2.2, opacity: 0.38, showVisor: true });
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.cyan, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.08;
  root.add(halo);
  const glow = createGlowSprite(COLORS.cyan, 2.2, 0.28);
  if (headY) glow.position.copy(headY);
  glow.position.y *= 0.72;
  root.add(glow);
  const meta = {
    kind: 'runner',
    rigKey: 'runner',
    usingGlb: true,
    movePhase: Math.random() * 6.28,
    mixer: null,
    animAction: null,
    hitFlash: 0
  };
  setupQuaterniusAnimation(model, gltf, meta);
  attachCharacterMeta(root, meta);
  return root;
}

export function createEchoMesh() {
  if (!modelsReady) return createEchoMeshProcedural();
  const cloned = cloneTemplate('echo');
  if (!cloned) return createEchoMeshProcedural();
  const { root, model, gltf } = cloned;
  model.scale.multiplyScalar(VISUAL_SCALE);
  boostReadabilityMaterials(model, COLORS.violet, 1.25);
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.transparent = true;
      m.opacity = 0.78;
    }
  });
  const headY = headAccentInRoot(root, model);
  addHeadVisorAccent(root, model, COLORS.violet, { spriteScale: 2.8, opacity: 0.52, showVisor: false });
  const glow = createGlowSprite(COLORS.violet, 3.2, 0.48);
  if (headY) glow.position.copy(headY);
  glow.position.y *= 0.72;
  root.add(glow);
  const meta = {
    kind: 'echo',
    rigKey: 'echo',
    usingGlb: true,
    movePhase: Math.random() * 6.28,
    mixer: null,
    animAction: null,
    hitFlash: 0
  };
  setupQuaterniusAnimation(model, gltf, meta);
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

  if (modelKey === 'guard') {
    boostGuardWorkerMaterials(model);
    applyGuardTypeAccent(model, type, cfg);
  } else {
    const emBoost = type === 'boss_archon' ? 2.5 : type === 'enforcer' ? 2.05 : 1.85;
    boostReadabilityMaterials(model, cfg.color, emBoost);
  }
  if (type !== 'boss_archon') {
    if (modelKey === 'wire_cutter') {
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const visorY = box.min.y + (box.max.y - box.min.y) * 0.86;
      addWireCutterVisorAccent(root, cfg.color, visorY * 0.94, 3.5, 0.62);
    }
  } else {
    const glow = createGlowSprite(cfg.color, 8.5, 0.72);
    glow.position.y = 2.8;
    root.add(glow);
  }
  addEnemyDecor(root, type, cfg);

  const meta = {
    kind: modelKey === 'boss' ? 'boss' : modelKey,
    rigKey: modelKey,
    enemyType: type,
    usingGlb: true,
    movePhase: Math.random() * 6.28,
    mixer: null,
    animAction: null,
    hitFlash: 0
  };

  if (QUATERNIUS_KEYS.has(modelKey)) {
    setupQuaterniusAnimation(model, gltf, meta);
  } else if (modelKey === 'boss' && gltf.animations?.length) {
    meta.mixer = new THREE.AnimationMixer(model);
    meta.animClips = indexAnimationClips(gltf);
    playCharacterClip(meta, gltf.animations[0]);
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
    if (!meta?.usingGlb) continue;

    const moving = !!entry.moving;
    const speed = entry.speed ?? 0;
    const hit = !!entry.hit;
    const dying = !!entry.dying;

    if (QUATERNIUS_KEYS.has(meta.rigKey)) {
      updateQuaterniusAnimation(meta, dt, { moving, speed, hit, dying });
      continue;
    }
    if (!meta.mixer) continue;
    meta.mixer.update(dt);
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