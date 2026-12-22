#!/usr/bin/env node
/** Copy Vite dist output to game.html + assets/ for static GitHub Pages. */
import { cp, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');

const distIndex = join(dist, 'index.html');
if (!(await stat(distIndex).catch(() => null))?.isFile()) {
  console.error('Run vite build first — dist/index.html missing');
  process.exit(1);
}

await cp(distIndex, join(root, 'game.html'));
const distPose = join(dist, 'pose-verify.html');
if ((await stat(distPose).catch(() => null))?.isFile()) {
  await cp(distPose, join(root, 'pose-verify.html'));
}
await rm(join(root, 'assets'), { recursive: true, force: true });
await cp(join(dist, 'assets'), join(root, 'assets'), { recursive: true });
const distModels = join(dist, 'models');
if ((await stat(distModels).catch(() => null))?.isDirectory()) {
  await rm(join(root, 'models'), { recursive: true, force: true });
  await cp(distModels, join(root, 'models'), { recursive: true });
}
const distFavicon = join(dist, 'favicon.svg');
if ((await stat(distFavicon).catch(() => null))?.isFile()) {
  await cp(distFavicon, join(root, 'favicon.svg'));
}
console.log('Prepared games/ghostline/game.html and assets/ for GitHub Pages');