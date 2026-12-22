import { URL as NodeURL } from 'url';
import { writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

globalThis.self = globalThis;
if (!globalThis.URL) globalThis.URL = NodeURL;

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { setupSoldierRig, tickSoldierRigForPreview } from '../src/entities/SoldierProceduralAnim.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const models = join(__dirname, '../public/models');
const outDir = join(__dirname, '../../../test-artifacts');

const RUN_CYCLE = (2 * Math.PI) / 24;

const LINEUP = [
  { model: 'fixed_runner.glb', state: 'idle', phase: 0 },
  { model: 'fixed_runner.glb', state: 'run', phase: RUN_CYCLE * 3 },
  { model: 'fixed_runner.glb', state: 'run', phase: RUN_CYCLE * 9 },
  { model: 'fixed_guard.glb', state: 'idle', phase: 0 },
  { model: 'fixed_guard.glb', state: 'walk', phase: RUN_CYCLE * 4 },
  { model: 'fixed_guard.glb', state: 'run', phase: RUN_CYCLE * 6 }
];

const THREE_TO_BLENDER = (n) =>
  n
    .replace(/upper_armL/, 'upper_arm.L')
    .replace(/upper_armR/, 'upper_arm.R')
    .replace(/forearmL/, 'forearm.L')
    .replace(/forearmR/, 'forearm.R')
    .replace(/thighL/, 'thigh.L')
    .replace(/thighR/, 'thigh.R')
    .replace(/shinL/, 'shin.L')
    .replace(/shinR/, 'shin.R')
    .replace(/shoulderL/, 'shoulder.L')
    .replace(/shoulderR/, 'shoulder.R');

const loader = new GLTFLoader();

async function loadGlb(file) {
  const buf = await import('fs').then((fs) => fs.promises.readFile(join(models, file)));
  return new Promise((res, rej) => {
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej);
  });
}

const lineupOut = [];

for (const spec of LINEUP) {
  const gltf = await loadGlb(spec.model);
  const meta = { bones: {}, soldierRig: true };
  setupSoldierRig(gltf.scene, meta);
  tickSoldierRigForPreview(meta, spec.state, spec.phase);
  gltf.scene.updateMatrixWorld(true);

  const bonePose = {};
  const poseKeys = [
    'hips', 'spine', 'chest', 'shoulderL', 'shoulderR', 'upper_armL', 'upper_armR',
    'forearmL', 'forearmR', 'thighL', 'thighR', 'shinL', 'shinR'
  ];
  for (const name of poseKeys) {
    const bone = meta.bones[name];
    if (!bone) continue;
    bonePose[THREE_TO_BLENDER(name)] = [bone.rotation.x, bone.rotation.y, bone.rotation.z];
  }
  lineupOut.push({ ...spec, bones: bonePose });
}

writeFileSync(join(outDir, 'poses_lineup.json'), JSON.stringify(lineupOut, null, 2));
console.log('wrote', join(outDir, 'poses_lineup.json'));