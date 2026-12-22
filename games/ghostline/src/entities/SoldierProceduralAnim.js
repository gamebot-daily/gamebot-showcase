import * as THREE from 'three';

const POSED_BONES = [
  'hips',
  'spine',
  'chest',
  'shoulderL',
  'shoulderR',
  'upper_armL',
  'upper_armR',
  'forearmL',
  'forearmR',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'head'
];

const _q = new THREE.Quaternion();
const _vHand = new THREE.Vector3();
const _vShoulder = new THREE.Vector3();
const _vHead = new THREE.Vector3();
const _vHips = new THREE.Vector3();
const _vFoot = new THREE.Vector3();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

/** Extra local-X rotation from bind so arms hang at sides (GLB rest is a wide A-pose). */
const ARM_TUCK_X = -1.15;

function updateSkeleton(root) {
  root?.traverse?.((o) => {
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.update();
  });
}

function setFromBind(meta, name) {
  const bone = meta.bones[name];
  const bind = meta.bindQuat[name];
  if (bone && bind) bone.quaternion.copy(bind);
}

/** Apply a small rotation in bone-local space on top of the current quaternion. */
function applySwing(meta, name, angleX, angleZ = 0) {
  const bone = meta.bones[name];
  if (!bone) return;
  if (angleX) bone.quaternion.multiply(_q.setFromAxisAngle(_axisX, angleX));
  if (angleZ) bone.quaternion.multiply(_q.setFromAxisAngle(_axisZ, angleZ));
}

export function setupSoldierRig(model, meta) {
  meta.soldierRig = true;
  meta.skinRoot = model;
  meta.bones = {};
  meta.bindQuat = {};
  meta.locPhase = Math.random() * Math.PI * 2;
  meta.hitTime = 0;
  meta.deathProgress = 0;
  meta.deathPlaying = false;
  meta.animState = 'idle';

  model.traverse((o) => {
    if (o.isBone) {
      meta.bones[o.name] = o;
      meta.bindQuat[o.name] = o.quaternion.clone();
    }
  });

  applySoldierPose(meta, 'idle', 0, 0);
}

export function applySoldierPose(meta, state, phase, deathT) {
  if (!meta.bones) return;

  for (const name of POSED_BONES) setFromBind(meta, name);
  applySwing(meta, 'upper_armL', ARM_TUCK_X);
  applySwing(meta, 'upper_armR', ARM_TUCK_X);

  const isRun = state === 'run';
  const isWalk = state === 'walk' || state === 'move';
  const move = isRun || isWalk;
  const amp = isRun ? 1 : isWalk ? 0.72 : 1;
  const stride = Math.sin(phase);
  const strideOpp = Math.sin(phase + Math.PI);
  const breathe = Math.sin(phase * 0.5) * 0.022;

  applySwing(meta, 'spine', breathe + (move ? stride * 0.035 : 0));
  applySwing(meta, 'chest', breathe * 0.55);

  applySwing(meta, 'upper_armL', strideOpp * 0.22 * amp);
  applySwing(meta, 'upper_armR', stride * 0.22 * amp);
  applySwing(meta, 'forearmL', Math.abs(strideOpp) * 0.12 * amp);
  applySwing(meta, 'forearmR', Math.abs(stride) * 0.12 * amp);

  applySwing(meta, 'thighL', stride * 0.44 * amp);
  applySwing(meta, 'thighR', strideOpp * 0.44 * amp);
  applySwing(meta, 'shinL', Math.max(0, -stride) * 0.4 * amp);
  applySwing(meta, 'shinR', Math.max(0, -strideOpp) * 0.4 * amp);

  if (meta.hitTime > 0) {
    const k = Math.min(1, meta.hitTime / 0.35);
    applySwing(meta, 'chest', -0.16 * k, 0.07 * k);
    applySwing(meta, 'spine', -0.1 * k);
    applySwing(meta, 'head', 0.08 * k);
  }

  if (deathT > 0) {
    const d = Math.min(1, deathT);
    applySwing(meta, 'hips', 0.5 * d);
    applySwing(meta, 'spine', 0.55 * d, 0.12 * d);
    applySwing(meta, 'chest', 0.28 * d);
    applySwing(meta, 'head', 0.15 * d);
  }

  updateSkeleton(meta.skinRoot);
}

export function updateSoldierProcedural(meta, dt, { moving = false, speed = 0, hit = false, dying = false } = {}) {
  if (!meta.soldierRig) return;

  if (hit || meta.pendingHit) {
    meta.hitTime = 0.35;
    meta.pendingHit = false;
  }
  if (meta.hitTime > 0) meta.hitTime -= dt;

  if (dying && !meta.deathPlaying) {
    meta.deathPlaying = true;
    meta.deathProgress = 0;
    meta.animState = 'death';
  }
  if (meta.deathPlaying) {
    meta.deathProgress = Math.min(1, meta.deathProgress + dt * 1.35);
    applySoldierPose(meta, 'death', meta.locPhase, meta.deathProgress);
    return;
  }

  const run = moving && speed > 3.1;
  const walk = moving && !run;
  meta.animState = run ? 'run' : walk ? 'walk' : 'idle';
  meta.locPhase += dt * (run ? 11.5 : walk ? 7.5 : 2.2);

  applySoldierPose(meta, meta.animState, meta.locPhase, 0);
}

export function measureSoldierArmRaise(mesh) {
  const meta = mesh?.userData?.characterMeta;
  const bones = meta?.bones;
  if (!bones) return 99;
  updateSkeleton(meta.skinRoot);
  meta.skinRoot?.updateMatrixWorld?.(true);

  let worst = -99;
  for (const side of ['L', 'R']) {
    const hand = bones[`hand${side}`];
    const shoulder = bones[`shoulder${side}`];
    if (!hand || !shoulder) continue;
    hand.getWorldPosition(_vHand);
    shoulder.getWorldPosition(_vShoulder);
    if (meta.skinRoot) {
      meta.skinRoot.worldToLocal(_vHand);
      meta.skinRoot.worldToLocal(_vShoulder);
    }
    worst = Math.max(worst, _vHand.y - _vShoulder.y);
  }
  return worst;
}

/** Head–foot vertical vs horizontal lean; upright soldiers are typically > 2.5. */
export function measureSoldierUpright(mesh) {
  const meta = mesh?.userData?.characterMeta;
  const bones = meta?.bones;
  if (!bones?.head || !bones?.hips) return 0;
  updateSkeleton(meta.skinRoot);
  meta.skinRoot?.updateMatrixWorld?.(true);

  const foot = bones.footL || bones.footR || bones.shinL;
  if (!foot) return 0;

  bones.head.getWorldPosition(_vHead);
  bones.hips.getWorldPosition(_vHips);
  foot.getWorldPosition(_vFoot);

  const vertical = _vHead.y - _vFoot.y;
  const lean = Math.hypot(_vHead.x - _vHips.x, _vHead.z - _vHips.z);
  return vertical / Math.max(0.15, lean);
}

export function measureSoldierArmSpread(mesh) {
  const meta = mesh?.userData?.characterMeta;
  const bones = meta?.bones;
  if (!bones?.upper_armL || !bones?.upper_armR) return 99;
  updateSkeleton(meta.skinRoot);
  meta.skinRoot?.updateMatrixWorld?.(true);

  const shoulderL = bones.shoulderL;
  const handL = bones.handL;
  if (!shoulderL || !handL) return 99;
  handL.getWorldPosition(_vHand);
  shoulderL.getWorldPosition(_vShoulder);
  if (meta.skinRoot) {
    meta.skinRoot.worldToLocal(_vHand);
    meta.skinRoot.worldToLocal(_vShoulder);
  }
  const lateral = Math.abs(_vHand.x - _vShoulder.x);
  const vertical = _vHand.y - _vShoulder.y;
  return lateral / Math.max(0.2, vertical + 0.55);
}

export function tickSoldierRigForPreview(meta, state, phase) {
  applySoldierPose(meta, state, phase, 0);
}