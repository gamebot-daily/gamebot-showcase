#!/usr/bin/env node
/**
 * Sanitize a git branch name for GitHub Pages preview URLs:
 * previews/<safe>/...
 */
const raw = process.argv[2] || process.env.GITHUB_REF_NAME || process.env.BRANCH || 'local';
const safe = String(raw)
  .replace(/^refs\/heads\//, '')
  .replace(/[^a-zA-Z0-9._-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 120) || 'branch';
const base =
  process.env.GITHUB_PAGES_URL ||
  'https://gamebot-daily.github.io/gamebot-showcase';
const prefix = `${base.replace(/\/$/, '')}/previews/${safe}`;
if (process.argv.includes('--url-only')) {
  console.log(prefix);
} else {
  console.log(safe);
}