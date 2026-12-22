/**
 * Retarget wire-cutter clips onto soldier skeletons (rest-pose corrected) and embed in soldier GLBs.
 */
import { readFileSync, writeFileSync, copyFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { mat4, quat, vec3 } from 'gl-matrix';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODEL_DIRS = [
  join(__dirname, '../public/models'),
  join(__dirname, '../models')
];

const CLIP_PATTERNS = [
  /^CharacterArmature\|Idle$/,
  /^CharacterArmature\|Walk$/,
  /^CharacterArmature\|Run$/,
  /^CharacterArmature\|HitRecieve$/,
  /^CharacterArmature\|Death$/
];

const EXPORT_NAMES = {
  'CharacterArmature|Idle': 'Idle',
  'CharacterArmature|Walk': 'Walk',
  'CharacterArmature|Run': 'Run',
  'CharacterArmature|HitRecieve': 'Hit',
  'CharacterArmature|Death': 'Death'
};

/** Source (wire cutter) node name -> target (soldier) node name. */
const BONE_MAP = {
  Hips: 'hips',
  Abdomen: 'spine',
  Torso: 'chest',
  Chest: 'chest',
  Neck: 'neck',
  Head: 'head',
  'Shoulder.L': 'shoulder.L',
  'UpperArm.L': 'upper_arm.L',
  'LowerArm.L': 'forearm.L',
  'Shoulder.R': 'shoulder.R',
  'UpperArm.R': 'upper_arm.R',
  'LowerArm.R': 'forearm.R',
  'UpperLeg.L': 'thigh.L',
  'LowerLeg.L': 'shin.L',
  'Foot.L': 'foot.L',
  'UpperLeg.R': 'thigh.R',
  'LowerLeg.R': 'shin.R',
  'Foot.R': 'foot.R'
};

const io = new NodeIO();

function nodeLocalRotation(node) {
  const r = node.getRotation();
  return quat.clone(r);
}

function nodeByName(root, names) {
  const map = new Map();
  for (const n of root.listNodes()) {
    const name = n.getName();
    if (name) map.set(name, n);
  }
  return map;
}

function retargetClip(sourceDoc, targetDoc, clip, boneMap, srcNodes, tgtNodes, bindOffset) {
  const root = targetDoc.getRoot();
  const newAnim = targetDoc.createAnimation(EXPORT_NAMES[clip.getName()] || clip.getName());

  for (const srcChannel of clip.listChannels()) {
    const srcTarget = srcChannel.getTargetNode();
    if (!srcTarget) continue;
    const mapped = boneMap[srcTarget.getName()];
    if (!mapped) continue;
    const tgtNode = tgtNodes.get(mapped);
    if (!tgtNode) continue;

    const srcPath = srcChannel.getTargetPath();
    if (srcPath !== 'rotation') continue;

    const srcSampler = srcChannel.getSampler();
    const srcInput = srcSampler.getInput();
    const srcOutput = srcSampler.getOutput();
    const srcTimes = srcInput.getArray();
    const srcRots = srcOutput.getArray();
    const offset = bindOffset.get(mapped);
    if (!offset) continue;

    const outRots = new Float32Array(srcRots.length);
    const q = quat.create();
    const qOut = quat.create();
    for (let i = 0; i < srcRots.length; i += 4) {
      q[0] = srcRots[i];
      q[1] = srcRots[i + 1];
      q[2] = srcRots[i + 2];
      q[3] = srcRots[i + 3];
      quat.multiply(qOut, offset, q);
      outRots[i] = qOut[0];
      outRots[i + 1] = qOut[1];
      outRots[i + 2] = qOut[2];
      outRots[i + 3] = qOut[3];
    }

    const inputAccessor = targetDoc.createAccessor().setArray(srcTimes.slice()).setType('SCALAR');
    const outputAccessor = targetDoc.createAccessor().setArray(outRots).setType('VEC4');
    const sampler = targetDoc.createAnimationSampler()
      .setInput(inputAccessor)
      .setOutput(outputAccessor)
      .setInterpolation(srcSampler.getInterpolation());
    const channel = targetDoc.createAnimationChannel()
      .setSampler(sampler)
      .setTargetNode(tgtNode)
      .setTargetPath('rotation');
    newAnim.addSampler(sampler);
    newAnim.addChannel(channel);
  }

  if (newAnim.listChannels().length === 0) {
    newAnim.dispose();
    return null;
  }
  return newAnim;
}

function computeBindOffsets(srcNodes, tgtNodes, boneMap) {
  const offsets = new Map();
  for (const [srcName, tgtName] of Object.entries(boneMap)) {
    const s = srcNodes.get(srcName);
    const t = tgtNodes.get(tgtName);
    if (!s || !t) continue;
    const qs = nodeLocalRotation(s);
    const qt = nodeLocalRotation(t);
    const inv = quat.create();
    quat.invert(inv, qs);
    const offset = quat.create();
    quat.multiply(offset, qt, inv);
    offsets.set(tgtName, offset);
  }
  return offsets;
}

async function bakeSoldier(soldierFile, cutterPath) {
  const cutterDoc = await io.read(cutterPath);
  const cutterRoot = cutterDoc.getRoot();
  const srcNodes = nodeByName(cutterRoot, BONE_MAP);

  const soldierBytes = readFileSync(soldierFile);
  const soldierDoc = await io.readBinary(soldierBytes);
  const soldierRoot = soldierDoc.getRoot();
  for (const existing of [...soldierRoot.listAnimations()]) existing.dispose();
  const tgtNodes = nodeByName(soldierRoot, BONE_MAP);
  const bindOffset = computeBindOffsets(srcNodes, tgtNodes, BONE_MAP);

  for (const anim of cutterRoot.listAnimations()) {
    if (!CLIP_PATTERNS.some((re) => re.test(anim.getName()))) continue;
    retargetClip(cutterDoc, soldierDoc, anim, BONE_MAP, srcNodes, tgtNodes, bindOffset);
  }

  const out = await io.writeBinary(soldierDoc);
  writeFileSync(soldierFile, Buffer.from(out));
  console.log('baked', soldierFile, 'anims', soldierDoc.getRoot().listAnimations().map((a) => a.getName()));
}

const cutterPath = join(MODEL_DIRS[0], 'fixed_wire_cutter.glb');
const soldiers = ['fixed_runner.glb', 'fixed_echo.glb', 'fixed_guard.glb', 'fixed_enforcer.glb'];

for (const dir of MODEL_DIRS) {
  for (const file of soldiers) {
  await bakeSoldier(join(dir, file), cutterPath);
  }
}