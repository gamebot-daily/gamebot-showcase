#!/usr/bin/env node
/**
 * Print the GitHub Pages preview URL for the current git branch.
 */
import { execSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let branch = process.env.GITHUB_REF_NAME || '';
if (!branch) {
  try {
    branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8', cwd: root }).trim();
  } catch {
    branch = 'local';
  }
}

const safe = spawnSync(process.execPath, ['scripts/preview-path.mjs', branch], {
  encoding: 'utf8',
  cwd: root,
}).stdout.trim();

const base =
  process.env.GITHUB_PAGES_URL ||
  'https://gamebot-daily.github.io/gamebot-showcase';
const prefix = `${base.replace(/\/$/, '')}/previews/${safe}`;

let sha = '';
try {
  sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8', cwd: root }).trim();
} catch {
  sha = 'local';
}

console.log(`Branch: ${branch}`);
console.log(`Commit: ${sha}`);
console.log(`Preview root: ${prefix}/`);
console.log(`Example game: ${prefix}/games/ghostline/game.html`);
console.log('');
console.log('Previews are published by .github/workflows/pages-preview.yml on push to non-main branches.');
console.log('Requires GitHub Pages Source = "GitHub Actions" in repo settings (not deploy-from-main alone).');