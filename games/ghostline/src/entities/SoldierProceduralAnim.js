import * as THREE from 'three';

const POSE = {
  hips: { x: 0, y: 0, z: 0 },
  spine: { x: 0.06, y: 0, z: 0 },
  chest: { x: 0.04, y: 0, z: 0 },
  shoulderL: { x: 0, y: 0, z: 0 },
  shoulderR: { x: 0, y: 0, z: 0 },
  upper_armL: { x: -1.75, y: -0.15, z: 0.42 },
  upper_armR: { x: -1.75, y: 0.15, z: -0.42 },
  forearmL: { x: 0.2, y: 0.05, z: 0.04 },
  forearmR: { x: 0.2, y: -0.05, z: -0.04 },
  thighL: { x: 0.08, y: 0, z: 0.02 },
  thighR: { x: 0.08, y: 0, z: -0.02 },
  shinL: { x: 0.1, y: 0, z: 0 },
  shinR: { x: 0.1, y: 0, z: 0 }
};

const _vHand = new THREE.Vector3();
const _vShoulder = new THREE.Vector3();

function updateSkeleton(root) {
  root?.traverse?.((o) => {
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.update();
  });
}

function setRot(bones, name, x, y, z) {
  const b = bones[name];
  if (b) b.rotation.set(x, y, z, 'XYZ');
}

export function setupSoldierRig(model, meta) {
  meta.soldierRig = true;
  meta.skinRoot = model;
  meta.bones = {};
  meta.locPhase = Math.random() * Math.PI * 2;
  meta.hitTime = 0;
  meta.deathProgress = 0;
  meta.deathPlaying = false;
  meta.animState = 'idle';
  model.traverse((o) => {
    if (o.isBone) meta.bones[o.name] = o;
  });
  applySoldierPose(meta, 'idle', 0, 0);
}

export function applySoldierPose(meta, state, phase, deathT) {
  const bones = meta.bones;
  if (!bones) return;

  const isRun = state === 'run';
  const isWalk = state === 'walk' || state === 'move';
  const move = isRun || isWalk;
  const amp = isRun ? 1 : isWalk ? 0.75 : 1;
  const stride = Math.sin(phase);
  const strideOpp = Math.sin(phase + Math.PI);
  const breathe = Math.sin(phase * 0.5) * 0.025;

  const p = POSE;
  setRot(bones, 'hips', p.hips.x, p.hips.y, p.hips.z);
  setRot(
    bones,
    'spine',
    p.spine.x + breathe + (move ? stride * 0.05 : 0),
    p.spine.y,
    p.spine.z
  );
  setRot(bones, 'chest', p.chest.x + breathe * 0.7, p.chest.y, p.chest.z);
  setRot(bones, 'shoulderL', p.shoulderL.x, p.shoulderL.y, p.shoulderL.z);
  setRot(bones, 'shoulderR', p.shoulderR.x, p.shoulderR.y, p.shoulderR.z);

  setRot(
    bones,
    'upper_armL',
    p.upper_armL.x + strideOpp * 0.34 * amp,
    p.upper_armL.y,
    p.upper_armL.z + strideOpp * 0.05 * amp
  );
  setRot(
    bones,
    'upper_armR',
    p.upper_armR.x + stride * 0.34 * amp,
    p.upper_armR.y,
    p.upper_armR.z + stride * 0.05 * amp
  );
  setRot(
    bones,
    'forearmL',
    p.forearmL.x + Math.abs(strideOpp) * 0.08 * amp,
    p.forearmL.y,
    p.forearmL.z
  );
  setRot(
    bones,
    'forearmR',
    p.forearmR.x + Math.abs(stride) * 0.08 * amp,
    p.forearmR.y,
    p.forearmR.z
  );

  setRot(bones, 'thighL', p.thighL.x + stride * 0.55 * amp, p.thighL.y, p.thighL.z);
  setRot(bones, 'thighR', p.thighR.x + strideOpp * 0.55 * amp, p.thighR.y, p.thighR.z);
  setRot(bones, 'shinL', p.shinL.x + Math.max(0, -stride) * 0.5 * amp, p.shinL.y, p.shinL.z);
  setRot(bones, 'shinR', p.shinR.x + Math.max(0, -strideOpp) * 0.5 * amp, p.shinR.y, p.shinR.z);

  if (meta.hitTime > 0) {
    const k = Math.min(1, meta.hitTime / 0.35);
    setRot(bones, 'chest', p.chest.x - 0.24 * k, p.chest.y, 0.1 * k);
    setRot(bones, 'spine', p.spine.x - 0.16 * k, p.spine.y, p.spine.z);
  }

  if (deathT > 0) {
    const d = Math.min(1, deathT);
    setRot(bones, 'hips', 0.6 * d, 0, 0);
    setRot(bones, 'spine', p.spine.x + 0.8 * d, 0, 0.12 * d);
    setRot(bones, 'chest', p.chest.x + 0.35 * d, 0, 0);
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

export function measureSoldierArmSpread(mesh) {
  const meta = mesh?.userData?.characterMeta;
  const bones = meta?.bones;
  if (!bones) return 99;
  const upperL = bones.upper_armL;
  const upperR = bones.upper_armR;
  if (!upperL || !upperR) return 99;
  return Math.max(Math.abs(upperL.rotation.z), Math.abs(upperR.rotation.z), Math.abs(upperL.rotation.y));
}

export function tickSoldierRigForPreview(meta, state, phase) {
  applySoldierPose(meta, state, phase, 0);
}