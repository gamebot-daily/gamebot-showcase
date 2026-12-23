import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @param {string} gamesDir
 * @param {string} slug
 * @returns {Promise<{ visual: Record<string, unknown>, capture: Record<string, unknown>, probesModule: object|null }>}
 */
export async function loadHarnessConfig(gamesDir, slug) {
  const configPath = join(gamesDir, slug, 'harness.config.json');
  const hasConfig = await stat(configPath)
    .then((s) => s.isFile())
    .catch(() => false);
  if (!hasConfig) {
    return { visual: {}, capture: {}, probesModule: null, configPath: null, raw: null };
  }
  const raw = JSON.parse(await readFile(configPath, 'utf8'));
  const probesPath = join(gamesDir, slug, 'harness-probes.mjs');
  const hasProbes = await stat(probesPath)
    .then((s) => s.isFile())
    .catch(() => false);
  let probesModule = null;
  if (hasProbes) {
    probesModule = await import(`${pathToFileURL(probesPath).href}?t=${Date.now()}`);
  }
  return {
    visual: raw.visual || {},
    capture: raw.capture || {},
    probesModule,
    configPath,
    raw,
  };
}