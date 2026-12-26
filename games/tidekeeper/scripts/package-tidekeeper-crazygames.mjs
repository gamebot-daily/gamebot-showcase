#!/usr/bin/env node
/**
 * Standalone CrazyGames zip for Tidekeeper (game.html → index.html at root).
 */
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile, stat, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist-crazygames');
const ZIP_PATH = path.join(ROOT, 'tidekeeper-crazygames.zip');

const EXCLUDE_NAMES = new Set([
  'sw.js',
  'manifest.webmanifest',
  'index.html',
  'README.md',
  'tidekeeper-crazygames.zip',
  'package-lock.json',
  'node_modules',
  'dist-crazygames',
  'test-armada.mjs',
  'smoke.test.mjs',
  'solver.js'
]);

const EXCLUDE_DIRS = new Set(['scripts', 'node_modules', 'dist-crazygames']);

async function collectFiles(dir, base = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const ent of entries) {
    if (EXCLUDE_NAMES.has(ent.name)) continue;
    const rel = base ? `${base}/${ent.name}` : ent.name;
  if (ent.isDirectory()) {
      if (EXCLUDE_DIRS.has(ent.name)) continue;
      files.push(...(await collectFiles(path.join(dir, ent.name), rel)));
      continue;
    }
    files.push({ abs: path.join(dir, ent.name), rel });
  }
  return files;
}

async function assertNoParentRefs(files) {
  for (const f of files) {
    if (!f.rel.endsWith('.html') && !f.rel.endsWith('.js') && !f.rel.endsWith('.css')) continue;
    const text = await readFile(f.abs, 'utf8');
    if (text.includes('../../')) {
      throw new Error(`Forbidden ../../ reference in ${f.rel}`);
    }
  }
}

async function main() {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });
  const files = await collectFiles(ROOT);
  await assertNoParentRefs(files);

  const gameHtml = await readFile(path.join(ROOT, 'game.html'), 'utf8');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path.join(OUT_DIR, 'index.html'), gameHtml);

  for (const f of files) {
    if (f.rel === 'game.html') continue;
    const dest = path.join(OUT_DIR, f.rel);
    await mkdir(path.dirname(dest), { recursive: true });
    const { copyFile } = await import('node:fs/promises');
    await copyFile(f.abs, dest);
  }

  await rm(ZIP_PATH, { force: true });
  const output = createWriteStream(ZIP_PATH);
  const archive = archiver('zip', { zlib: { level: 9 } });
  const done = new Promise((resolve, reject) => {
    output.on('close', resolve);
    archive.on('error', reject);
  });
  archive.pipe(output);
  archive.directory(OUT_DIR, false);
  await archive.finalize();
  await done;

  const zipSize = (await stat(ZIP_PATH)).size;
  const limit = 2 * 1024 * 1024;
  if (zipSize >= limit) {
    throw new Error(`Zip too large: ${zipSize} bytes (limit ${limit})`);
  }

  console.log(JSON.stringify({
    ok: true,
    zip: ZIP_PATH,
    bytes: zipSize,
    indexAtRoot: true
  }));
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e.message }));
  process.exit(1);
});