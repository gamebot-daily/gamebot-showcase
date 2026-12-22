import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { quat } from 'gl-matrix';

function fromEulerXYZ([x, y, z]) {
  const q = quat.create();
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);
  q[0] = s1 * c2 * c3 + c1 * s2 * s3;
  q[1] = c1 * s2 * c3 - s1 * c2 * s3;
  q[2] = c1 * c2 * s3 + s1 * s2 * c3;
  q[3] = c1 * c2 * c3 - s1 * s2 * s3;
  return q;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '../../..');
const models = join(__dirname, '../public/models');
const outDir = join(ROOT, 'test-artifacts/posed-lineup');
mkdirSync(outDir, { recursive: true });

const lineup = JSON.parse(readFileSync(join(ROOT, 'test-artifacts/poses_lineup.json'), 'utf8'));
const io = new NodeIO();

function nodeMap(root) {
  const m = new Map();
  for (const n of root.listNodes()) {
    const name = n.getName();
    if (name) m.set(name, n);
  }
  return m;
}

for (const item of lineup) {
  const doc = await io.read(join(models, item.model));
  const nodes = nodeMap(doc.getRoot());
  for (const [bname, euler] of Object.entries(item.bones)) {
    const node = nodes.get(bname);
    if (!node) continue;
    node.setRotation(fromEulerXYZ(euler));
  }
  const outName = item.model.replace('fixed_', `posed_${item.state}_`).replace('.glb', `_${lineup.indexOf(item)}.glb`);
  const fixedNames = [
    'posed_runner_idle.glb',
    'posed_runner_run3.glb',
    'posed_runner_run9.glb',
    'posed_guard_idle.glb',
    'posed_guard_walk.glb',
    'posed_guard_run.glb'
  ];
  const outPath = join(outDir, fixedNames[lineup.indexOf(item)]);
  const bin = await io.writeBinary(doc);
  writeFileSync(outPath, Buffer.from(bin));
  console.log('wrote', outPath);
}