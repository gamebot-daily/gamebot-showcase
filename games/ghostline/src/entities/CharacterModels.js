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
  player: './models/Striker.glb',
  echo: './models/Striker.glb',
  striker: './models/pp_lF3jeRJwiH.glb',
  shield: './models/robot_enemy_large__mPDR0L5uKx.glb',
  sniper: './models/pp_UDTM6X1y9a.glb',
  link_twin: './models/drone.glb',
  armored: './models/crawler.glb',
  enforcer: './models/Quandtum_BA-2_v1_1.glb',
  wire_cutter: './models/lobber.glb',
  turret: './models/sentry2.glb',
  boss: './models/fixed_archon_boss.glb'
};

const ENEMY_TYPE_TO_MODEL = {
  striker: 'striker',
  shield: 'shield',
  sniper: 'sniper',
  armored: 'armored',
  link_twin: 'link_twin',
  turret: 'turret',
  enforcer: 'enforcer',
  wire_cutter: 'wire_cutter',
  boss_archon: 'boss'
};

/** Visual-only extents (collision radii stay in constants / EnemyAI). */
const SIZE_SCALE = 0.85;
const TARGET_EXTENT = {
  // Striker is long and narrow; fit the hull so the wings read at the game camera.
  player: 6.5 * SIZE_SCALE,
  echo: 6.5 * SIZE_SCALE,
  striker: 3.35 * SIZE_SCALE,
  shield: 3.55 * SIZE_SCALE,
  sniper: 3.45 * SIZE_SCALE,
  link_twin: 3.35 * SIZE_SCALE,
  armored: 3.95 * SIZE_SCALE,
  enforcer: 4.25 * SIZE_SCALE,
  wire_cutter: 3.55 * SIZE_SCALE,
  turret: 3.9 * SIZE_SCALE,
  boss: 6.7 * SIZE_SCALE
};

const YAW_OFFSET = {
  player: Math.PI,
  echo: Math.PI,
  turret: Math.PI
};

const HOVER_ROLES = new Set(['player', 'echo', 'striker', 'sniper', 'link_twin', 'enforcer', 'turret']);

const ROLE_LOOK = {
  player: {
    accent: 0x00e5ff,
    kind: 'tex',
    sat: 0,
    val: 1.32,
    contrast: 1.18,
    tint: 0xe2e8ee,
    metallic: 0.36,
    rough: 0.4,
    rim: 0.85,
    rimPow: 0.72,
    glowBright: 0.62,
    glowStrength: 1.85
  },
  echo: {
    accent: 0xb64dff,
    kind: 'tex',
    sat: 0,
    val: 1.02,
    contrast: 1.32,
    tint: 0xd7dee6,
    metallic: 0.52,
    rough: 0.38,
    rim: 0.62,
    rimPow: 0.75,
    glowBright: 0.8,
    glowStrength: 1.35
  },
  striker: { accent: 0xff2bd6, kind: 'named', mats: quaterniusMats() },
  shield: { accent: 0x3d7bff, kind: 'named', mats: quaterniusMats() },
  sniper: { accent: 0xffe11a, kind: 'named', mats: quaterniusMats() },
  link_twin: { accent: 0xa64dff, kind: 'named', mats: bucketMats(2.2) },
  armored: { accent: 0xff7f11, kind: 'named', mats: bucketMats(1.3) },
  wire_cutter: { accent: 0x2bff88, kind: 'named', mats: bucketMats(2.2) },
  enforcer: {
    accent: 0xff2a2a,
    kind: 'metalAll',
    color: 0x5c6672,
    metallic: 0.62,
    rough: 0.38,
    rim: 1.15,
    rimPow: 0.7
  },
  turret: {
    accent: 0xff4a1a,
    kind: 'tex',
    sat: 0,
    val: 1.08,
    contrast: 1.1,
    tint: 0xc5ced6,
    metallic: 0.4,
    rough: 0.44,
    rim: 1.35,
    rimPow: 0.68,
    glowBright: 0.7,
    glowStrength: 2.2
  },
  boss: {
    accent: 0xc040ff,
    kind: 'tex',
    sat: 0.28,
    val: 1.15,
    tint: 0xffffff,
    metallic: 0.48,
    rough: 0.44,
    rim: 0.45,
    rimPow: 0.72
  }
};

const ENEMY_PALETTE = {
  turret: { color: 0xff4a1a, scale: 1.0, ring: 0xff4a1a },
  striker: { color: 0xff2bd6, scale: 1.05, ring: 0xff2bd6 },
  shield: { color: 0x3d7bff, scale: 1.15, ring: 0x3d7bff },
  sniper: { color: 0xffe11a, scale: 1.05, ring: 0xffe11a },
  wire_cutter: { color: 0x2bff88, scale: 0.92, ring: 0x2bff88 },
  link_twin: { color: 0xa64dff, scale: 1.12, ring: 0xa64dff },
  enforcer: { color: 0xff2a2a, scale: 1.38, ring: 0xff2a2a },
  armored: { color: 0xff7f11, scale: 1.18, ring: 0xffbe2e },
  boss_archon: { color: 0xc040ff, scale: 2.35, ring: 0xc040ff }
};

const templates = {};
let modelsReady = false;
let modelsFailed = false;
let loadPromise = null;

function quaterniusMats() {
  return {
    Main: { kind: 'metal', color: 0xa4aeb8, metallic: 0.28, rough: 0.48, rim: 1.15, rimPow: 0.68 },
    'Material.001': { kind: 'metal', color: 0xa4aeb8, metallic: 0.28, rough: 0.48, rim: 1.15, rimPow: 0.68 },
    Main2: { kind: 'metal', color: 0xb0bac4, metallic: 0.26, rough: 0.44, rim: 0.8, rimPow: 0.68 },
    'Material.002': { kind: 'metal', color: 0xb0bac4, metallic: 0.26, rough: 0.44, rim: 0.8, rimPow: 0.68 },
    Edge: { kind: 'glow', strength: 2.2 },
    'Material.004': { kind: 'glow', strength: 2.2 },
    Material: { kind: 'glow', strength: 3.4 },
    Eye: { kind: 'glow', strength: 3.4 },
    Dark: { kind: 'metal', color: 0x1a2028, metallic: 0.22, rough: 0.38 },
    'Material.003': { kind: 'metal', color: 0x1a2028, metallic: 0.22, rough: 0.38 },
    Grey: { kind: 'metal', color: 0x5c6672, metallic: 0.28, rough: 0.48 },
    LightGrey: { kind: 'metal', color: 0x727c88, metallic: 0.28, rough: 0.46 }
  };
}

function bucketMats(gridStrength) {
  return {
    'Orange plastic': { kind: 'metal', color: 0x5a6470, metallic: 0.64, rough: 0.38, rim: 0.95, rimPow: 0.72 },
    'Metal grid': { kind: 'glow', strength: gridStrength },
    'Black rubber': { kind: 'metal', color: 0x15181d, metallic: 0.2, rough: 0.6 }
  };
}

function meshWorldBounds(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.isSkinnedMesh) {
      o.skeleton?.update();
      o.computeBoundingBox();
      if (!o.boundingBox || o.boundingBox.isEmpty()) return;
      box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
      return;
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  return box;
}

function fitModelToGround(scene, targetExtent) {
  const box = meshWorldBounds(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const extent = Math.max(size.x, size.y, size.z, 1e-4);
  const s = targetExtent / extent;
  scene.scale.setScalar(s);
  const box2 = meshWorldBounds(scene);
  scene.position.y -= box2.min.y;
  scene.position.x -= center.x * s;
  scene.position.z -= center.z * s;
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
  // SkeletonUtils.clone can drop the fitted root transform on some rigs.
  model.position.copy(tpl.scene.position);
  model.quaternion.copy(tpl.scene.quaternion);
  model.scale.copy(tpl.scene.scale);
  const yaw = YAW_OFFSET[key] || 0;
  if (yaw) model.rotation.y += yaw;
  root.add(model);
  return { root, gltf: tpl, model };
}

function addFresnelRim(material, accentHex, strength, power) {
  if (!material || !strength) return;
  const accent = new THREE.Color(accentHex);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: accent };
    shader.uniforms.uRimStrength = { value: strength };
    shader.uniforms.uRimPower = { value: power ?? 0.72 };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uRimPower;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimNdV = saturate(dot(normalize(normal), normalize(vViewPosition)));
        float rim = pow(1.0 - rimNdV, mix(1.35, 4.2, clamp(uRimPower, 0.0, 1.0)));
        totalEmissiveRadiance += uRimColor * rim * uRimStrength;`
      );
  };
  material.customProgramCacheKey = () => `rim-${accentHex}-${strength}-${power ?? 0.72}`;
  material.needsUpdate = true;
}

function canvasFromImage(image) {
  if (!image || !image.width || !image.height) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(image, 0, 0);
  } catch {
    return null;
  }
  return { canvas, ctx };
}

function processTextureMaps(map, spec, accentHex) {
  const src = canvasFromImage(map?.image);
  if (!src) return null;
  const { canvas, ctx } = src;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  const tint = new THREE.Color(spec.tint ?? 0xffffff);
  const accent = new THREE.Color(accentHex);
  const sat = spec.sat ?? 1;
  const val = spec.val ?? 1;
  const contrast = spec.contrast ?? 1;
  const glowBright = spec.glowBright ?? 1.1;
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = canvas.width;
  glowCanvas.height = canvas.height;
  const glowCtx = glowCanvas.getContext('2d');
  const glowImg = glowCtx.createImageData(canvas.width, canvas.height);
  const glow = glowImg.data;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * sat;
    g = lum + (g - lum) * sat;
    b = lum + (b - lum) * sat;
    r = Math.min(1, Math.max(0, (r - 0.5) * contrast + 0.5) * val * tint.r);
    g = Math.min(1, Math.max(0, (g - 0.5) * contrast + 0.5) * val * tint.g);
    b = Math.min(1, Math.max(0, (b - 0.5) * contrast + 0.5) * val * tint.b);
    data[i] = Math.round(r * 255);
    data[i + 1] = Math.round(g * 255);
    data[i + 2] = Math.round(b * 255);

    const bright = lum >= glowBright ? Math.min(1, (lum - glowBright) / 0.12) : 0;
    glow[i] = Math.round(accent.r * bright * 255);
    glow[i + 1] = Math.round(accent.g * bright * 255);
    glow[i + 2] = Math.round(accent.b * bright * 255);
    glow[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  glowCtx.putImageData(glowImg, 0, 0);

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.flipY = map.flipY;
  albedo.wrapS = map.wrapS;
  albedo.wrapT = map.wrapT;
  albedo.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(glowCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.flipY = map.flipY;
  emissiveMap.wrapS = map.wrapS;
  emissiveMap.wrapT = map.wrapT;
  emissiveMap.needsUpdate = true;
  return { albedo, emissiveMap };
}

function applyMetal(material, spec, accentHex) {
  if (material.color) material.color.setHex(spec.color ?? 0x4b535e);
  if (typeof material.metalness === 'number') material.metalness = spec.metallic ?? 0.75;
  if (typeof material.roughness === 'number') material.roughness = spec.rough ?? 0.38;
  if (material.emissive) {
    material.emissive.setHex(0x000000);
    if (typeof material.emissiveIntensity === 'number') material.emissiveIntensity = 1;
  }
  if (material.map) material.map = null;
  addFresnelRim(material, accentHex, spec.rim ?? 0, spec.rimPow ?? 0.72);
}

function applyGlow(material, accentHex, strength) {
  const accent = new THREE.Color(accentHex);
  if (material.color) material.color.copy(accent);
  if (material.emissive) {
    material.emissive.copy(accent);
    material.emissiveIntensity = strength ?? 2.4;
  }
  if (typeof material.metalness === 'number') material.metalness = 0;
  if (typeof material.roughness === 'number') material.roughness = 0.28;
  if (material.map) material.map = null;
}

function applyTex(material, spec, accentHex) {
  if (material.map) {
    const processed = processTextureMaps(material.map, spec, accentHex);
    if (processed) {
      material.map = processed.albedo;
      if (spec.glowBright != null) {
        material.emissiveMap = processed.emissiveMap;
        if (material.emissive) material.emissive.setHex(0xffffff);
        if (typeof material.emissiveIntensity === 'number') {
          material.emissiveIntensity = spec.glowStrength ?? 2;
        }
      }
    }
  } else if (material.color) {
    material.color.setHex(spec.tint ?? 0xc4ccd6);
    material.color.multiplyScalar(spec.val ?? 0.75);
  }
  if (typeof material.metalness === 'number') material.metalness = spec.metallic ?? 0.6;
  if (typeof material.roughness === 'number') material.roughness = spec.rough ?? 0.42;
  addFresnelRim(material, accentHex, spec.rim ?? 0, spec.rimPow ?? 0.72);
}

function toStandardMaterial(material) {
  if (!material?.isMeshPhysicalMaterial) return material;
  const std = new THREE.MeshStandardMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(std, material);
  std.metalness = material.metalness;
  std.roughness = material.roughness;
  std.map = material.map;
  std.emissiveMap = material.emissiveMap;
  std.normalMap = material.normalMap;
  std.emissive.copy(material.emissive);
  std.emissiveIntensity = material.emissiveIntensity;
  std.color.copy(material.color);
  return std;
}

function applyRoleLook(model, roleKey) {
  const look = ROLE_LOOK[roleKey];
  if (!look) return;
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => toStandardMaterial(m));
    else o.material = toStandardMaterial(o.material);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (look.kind === 'named') {
        const spec = look.mats[m.name] || look.mats['*'];
        if (!spec) continue;
        if (spec.kind === 'metal') applyMetal(m, spec, look.accent);
        else if (spec.kind === 'glow') applyGlow(m, look.accent, spec.strength);
      } else if (look.kind === 'metalAll') {
        applyMetal(m, look, look.accent);
      } else if (look.kind === 'tex') {
        applyTex(m, look, look.accent);
      }
    }
  });
}

function addContactShadow(root, radius = 1.15) {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({
      color: 0x02060a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.03;
  shadow.name = 'contactShadow';
  root.add(shadow);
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
      new THREE.MeshBasicMaterial({ color: 0x38b6ff, transparent: true, opacity: 0.28 })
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

function applyPoseLib(scene, animations) {
  const clip = (animations || []).find((item) => /poselib/i.test(item.name));
  if (!clip) return false;
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(clip);
  action.play();
  mixer.setTime(Math.max(clip.duration, 1 / 24));
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (node.isSkinnedMesh) node.skeleton?.update();
  });
  return true;
}

function idleClip(clips) {
  return (
    findClip(clips, /\|Idle$/) ||
    findClip(clips, /^idle$/i) ||
    findClip(clips, /idle/i) ||
    Object.values(clips || {})[0] ||
    null
  );
}

function moveClip(clips) {
  return (
    findClip(clips, /\|Run$/) ||
    findClip(clips, /\|Walk$/) ||
    findClip(clips, /^move$/i) ||
    findClip(clips, /move/i) ||
    idleClip(clips)
  );
}

function deathClip(clips) {
  return (
    findClip(clips, /\|Death$/) ||
    findClip(clips, /\|Dead$/) ||
    findClip(clips, /^die1$/i) ||
    findClip(clips, /die/i)
  );
}

function hitClip(clips) {
  return findClip(clips, /\|HitRecieve$/) || findClip(clips, /attack/i);
}

function setupMixerAnimation(model, gltf, meta) {
  const usable = (gltf.animations || []).filter((clip) => !/poselib/i.test(clip.name));
  if (!usable.length) return false;
  meta.mixer = new THREE.AnimationMixer(model);
  meta.animClips = indexAnimationClips({ animations: usable });
  meta.animState = 'idle';
  meta.deathPlaying = false;
  playCharacterClip(meta, idleClip(meta.animClips));
  return true;
}

function setupHover(meta, model, hoverHeight = 0.32) {
  meta.hover = true;
  meta.fitY = model.position.y;
  meta.hoverBase = hoverHeight;
  meta.hoverPhase = Math.random() * Math.PI * 2;
  meta.animState = 'idle';
  model.position.y = meta.fitY + hoverHeight;
}

function updateHover(meta, model, dt, { moving = false, speed = 0 } = {}) {
  meta.hoverPhase += dt * (moving ? 7.2 : 2.4);
  const bob = Math.sin(meta.hoverPhase) * (moving ? 0.07 : 0.045);
  model.position.y = (meta.fitY || 0) + meta.hoverBase + bob;
  if (moving && speed > 1) model.rotation.z = Math.sin(meta.hoverPhase * 0.5) * 0.04;
  else model.rotation.z *= 0.86;
  meta.animState = moving && speed > 1 ? 'run' : 'idle';
}

function updateMixerAnimation(meta, dt, { moving = false, speed = 0, hit = false, dying = false } = {}) {
  if (!meta.mixer) return;

  if (dying && !meta.deathPlaying) {
    meta.deathPlaying = true;
    const death = deathClip(meta.animClips);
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
    const clip = hitClip(meta.animClips);
    if (clip) playCharacterClip(meta, clip, { loop: false, fade: 0.08 });
  }

  const want = moving && speed > 1 ? 'run' : 'idle';
  if (want !== meta.animState && meta.animState !== 'death') {
    const clip = want === 'run' ? moveClip(meta.animClips) : idleClip(meta.animClips);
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
      const unique = {};
      for (const [key, url] of Object.entries(MODEL_URLS)) {
        if (!unique[url]) unique[url] = loader.loadAsync(url);
      }
      const loaded = {};
      for (const [url, promise] of Object.entries(unique)) loaded[url] = await promise;

      for (const [key, url] of Object.entries(MODEL_URLS)) {
        const src = loaded[url];
        const gltf = {
          scene: cloneSkinned(src.scene),
          animations: src.animations,
          cameras: src.cameras,
          asset: src.asset,
          parser: src.parser,
          userData: src.userData
        };
        const idle = idleClip(indexAnimationClips(src));
        if (key === 'turret') {
          // Bind pose is a closed barrel. PoseLib deploys the sentry base, shields, and head.
          applyPoseLib(gltf.scene, src.animations);
        } else if (idle && !/poselib/i.test(idle.name)) {
          const mixer = new THREE.AnimationMixer(gltf.scene);
          mixer.clipAction(idle).play();
          mixer.update(0.12);
        }
        fitModelToGround(gltf.scene, TARGET_EXTENT[key] || 3.4);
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

function finishMachine(root, model, roleKey, { hover = false, hoverHeight = 0.34, shadow = 1.15 } = {}) {
  applyRoleLook(model, roleKey);
  addContactShadow(root, shadow);
  const meta = {
    kind: roleKey,
    rigKey: roleKey,
    usingGlb: true,
    movePhase: Math.random() * 6.28,
    mixer: null,
    animAction: null,
    hitFlash: 0,
    hover: false,
    model
  };
  return meta;
}

export function createPlayerMesh() {
  if (!modelsReady) return createPlayerMeshProcedural();
  const cloned = cloneTemplate('player');
  if (!cloned) return createPlayerMeshProcedural();
  const { root, model, gltf } = cloned;
  const meta = finishMachine(root, model, 'player', { shadow: 1.25 });
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.98, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.cyan, side: THREE.DoubleSide, transparent: true, opacity: 0.38 })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.08;
  halo.name = 'playerHalo';
  root.add(halo);
  if (!setupMixerAnimation(model, gltf, meta)) setupHover(meta, model, 0.38);
  attachCharacterMeta(root, meta);
  return root;
}

export function createEchoMesh() {
  if (!modelsReady) return createEchoMeshProcedural();
  const cloned = cloneTemplate('echo');
  if (!cloned) return createEchoMeshProcedural();
  const { root, model, gltf } = cloned;
  const meta = finishMachine(root, model, 'echo', { shadow: 1.15 });
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.transparent = true;
      m.opacity = 0.78;
    }
  });
  const glow = createGlowSprite(COLORS.violet, 2.6, 0.32);
  glow.position.y = 0.7;
  glow.name = 'echoGlow';
  root.add(glow);
  if (!setupMixerAnimation(model, gltf, meta)) setupHover(meta, model, 0.38);
  attachCharacterMeta(root, meta);
  return root;
}

export function createEnemyMesh(type) {
  if (!modelsReady) return createEnemyMeshProcedural(type);
  const cfg = ENEMY_PALETTE[type] || ENEMY_PALETTE.striker;
  const modelKey = ENEMY_TYPE_TO_MODEL[type] || 'striker';
  const cloned = cloneTemplate(modelKey);
  if (!cloned) return createEnemyMeshProcedural(type);

  const { root, gltf, model } = cloned;
  applyRoleLook(model, modelKey);
  addContactShadow(root, type === 'boss_archon' ? 2.2 : 1.05 * cfg.scale);

  if (type === 'boss_archon') {
    const glow = createGlowSprite(cfg.color, 8.5, 0.55);
    glow.position.y = 2.8;
    glow.name = 'bossGlow';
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
    hitFlash: 0,
    hover: false,
    model
  };

  const animated = setupMixerAnimation(model, gltf, meta);
  if (!animated && HOVER_ROLES.has(modelKey)) {
    setupHover(meta, model, modelKey === 'turret' ? 0.12 : 0.28);
  } else if (HOVER_ROLES.has(modelKey) && (modelKey === 'striker' || modelKey === 'sniper' || modelKey === 'link_twin')) {
    model.position.y += 0.18;
  }

  attachCharacterMeta(root, meta);
  return root;
}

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
    const model = meta.model || mesh.children[0];

    if (meta.mixer) {
      updateMixerAnimation(meta, dt, { moving, speed, hit, dying });
    }
    if (meta.hover && model) {
      updateHover(meta, model, dt, { moving, speed });
    }
  }
}

export function getCharacterTemplateClipCounts() {
  const out = {};
  for (const [key, gltf] of Object.entries(templates)) {
    const usable = (gltf?.animations || []).filter((clip) => !/poselib/i.test(clip.name));
    out[key] = usable.length;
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
