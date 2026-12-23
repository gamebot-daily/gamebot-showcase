/**
 * Threshold evaluation for GHOSTLINE helipad metrics.
 */

import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeHelipadScreenshot,
  captureHelipadScreenshot,
  colorMetricsFromScreenshot,
} from './ghostline-screenshot-metrics.mjs';
import { collectHelipadMetrics } from './ghostline-metrics.mjs';

const CALIB_PATH = join(dirname(fileURLToPath(import.meta.url)), 'ghostline-harness-calibration.json');

let _calib;
async function calib() {
  if (!_calib) _calib = JSON.parse(await readFile(CALIB_PATH, 'utf8'));
  return _calib;
}

function readableAgainstFloor(char, floorLuma, t, { materialOnly = false } = {}) {
  if (!char || floorLuma == null) return { pass: false, reason: 'missing sample' };
  const luma = char.luma;
  const sat = char.sat;
  const delta = Math.abs(luma - floorLuma);
  const washed = luma >= t.maxWashedLuma && sat < t.minSatWhenBright;
  const tooDark = luma <= t.maxTooDarkLuma;
  const flat = !materialOnly && delta < t.minReadableDelta;
  return { pass: !washed && !tooDark && !flat, delta, washed, tooDark, flat, luma, sat, floorLuma, materialOnly };
}

/**
 * @returns {Record<string, { pass: boolean, details: object }>}
 */
export function evaluateGhostlineHarness(metrics, thresholds = {}) {
  const t = thresholds;
  const shot = metrics.screenshot;
  const out = {};
  if (!metrics?.ok) {
    return { scene: { pass: false, details: { reason: metrics?.reason || 'no metrics' } } };
  }

  const multiHpCount = metrics.pipAlign?.length ?? 0;
  out.hpPipGameplay = {
    pass:
      (multiHpCount < 2 || !metrics.pipMisassigned) &&
      (metrics.aliveEnemies ?? 0) >= 4 &&
      (metrics.enemyMovement ?? 0) >= 0.6 &&
      (metrics.pipSampleCount ?? 0) >= 12 &&
      metrics.pipWorstDx <= (t.maxPipDx ?? 34) &&
      metrics.pipWorstDy <= (t.maxPipDy ?? 25),
    details: {
      pipMisassigned: metrics.pipMisassigned,
      pipSampleCount: metrics.pipSampleCount,
      pipEnemyCount: metrics.pipEnemyCount,
      aliveEnemies: metrics.aliveEnemies,
      enemyMovement: metrics.enemyMovement,
      pipWorstDx: metrics.pipWorstDx,
      pipWorstDy: metrics.pipWorstDy,
      perEnemy: metrics.pipAlign,
      maxPipDx: t.maxPipDx ?? 34,
      maxPipDy: t.maxPipDy ?? 25,
    },
  };

  const floor = metrics.floor;
  const floorLuma = floor?.avgLuma ?? floor?.luma;

  const guard = metrics.roles?.armored;
  const screenRole = guard?.hits != null;
  const gRead = readableAgainstFloor(
    guard,
    floorLuma,
    {
      maxWashedLuma: t.maxGuardWashedLuma ?? 198,
      minSatWhenBright: t.minSatWhenBright ?? 22,
      maxTooDarkLuma: t.maxTooDarkLuma ?? 20,
      minReadableDelta: t.minGuardReadableDelta ?? 8,
    },
    { materialOnly: !screenRole },
  );

  out.characterBrightnessGuard = {
    pass: Boolean(guard) && gRead.pass,
    details: {
      ...gRead,
      floorRgb: floor ? [floor.r, floor.g, floor.b] : null,
    },
  };

  const striker = metrics.roles?.striker;
  const strikerScreen = striker?.hits != null;
  const sRead = readableAgainstFloor(
    striker,
    floorLuma,
    {
      maxWashedLuma: t.maxWashedLuma ?? 196,
      minSatWhenBright: t.minSatWhenBright ?? 24,
      maxTooDarkLuma: t.maxTooDarkLuma ?? 20,
      minReadableDelta: t.minStrikerReadableDelta ?? 6,
    },
    { materialOnly: !strikerScreen },
  );

  const pale =
    striker &&
    striker.luma >= (t.maxStrikerPaleLuma ?? 172) &&
    striker.sat < (t.minStrikerSat ?? 34);

  out.characterBrightnessStriker = {
    pass: Boolean(striker) && sRead.pass && !pale,
    details: {
      pale,
      maxStrikerPaleLuma: t.maxStrikerPaleLuma ?? 172,
      minStrikerSat: t.minStrikerSat ?? 34,
      ...sRead,
    },
  };

  const turretBand = metrics.screenshot?.turretBand ?? shot?.turretBand;
  const tm = metrics.turret;
  const columnAspect = Math.max(turretBand?.columnAspect ?? 0, tm?.silhouetteAspect ?? 0, tm?.screenAspect ?? 0);
  const worldAspect = tm?.worldAspect ?? 0;
  const columnRun = turretBand?.maxColumnRunPx ?? 0;
  const squatWorld = worldAspect > 0 && worldAspect <= (t.maxTurretWorldAspect ?? 1.7);
  const squatColumn = columnRun > 0 && columnRun <= (t.maxTurretColumnRunPx ?? 118);
  out.turretSquatSentry = {
    pass: squatWorld || squatColumn,
    details: {
      turretBand,
      meshWorldAspect: worldAspect,
      columnAspect,
      columnRun,
      squatWorld,
      squatColumn,
      maxTurretWorldAspect: t.maxTurretWorldAspect ?? 1.7,
      maxTurretColumnRunPx: t.maxTurretColumnRunPx ?? 118,
    },
  };

  const greenRed = floor?.avgGreenRed ?? (floor && floor.r > 0 ? floor.g / floor.r : 0);
  const floorLumaVal = floor?.avgLuma ?? floor?.luma;
  out.floorPalette = {
    pass:
      floor &&
      floorLumaVal >= (t.floorMinLuma ?? 44) &&
      floorLumaVal <= (t.floorMaxLuma ?? 72) &&
      greenRed >= (t.floorMinGreenRedRatio ?? 0.48) &&
      greenRed <= (t.floorMaxGreenRedRatio ?? 0.68),
    details: {
      r: floor?.r,
      g: floor?.g,
      b: floor?.b,
      luma: floorLumaVal,
      avgGreenRed: floor?.avgGreenRed,
      sampleCount: floor?.sampleCount,
      greenRed,
      floorMinLuma: t.floorMinLuma ?? 44,
      floorMaxLuma: t.floorMaxLuma ?? 72,
      floorMinGreenRedRatio: t.floorMinGreenRedRatio ?? 0.48,
      floorMaxGreenRedRatio: t.floorMaxGreenRedRatio ?? 0.68,
    },
  };

  const orangeRatio = metrics.orange?.ratio ?? shot?.orange?.ratio ?? shot?.playfield?.orangeRatio ?? 0;
  out.noOrangeArtifact = {
    pass: orangeRatio <= (t.maxOrangeRatio ?? 0.006),
    details: {
      screenshotRatio: shot?.playfield?.orangeRatio,
      orangeRatio,
      maxOrangeRatio: t.maxOrangeRatio ?? 0.006,
      note: 'Helipad hack_turret props are intentionally amber; stray full-screen orange uses playfield scan only.',
    },
  };

  return out;
}

function mergeScreenshotMetrics(metrics, png) {
  const layout = {
    anchorPoints: metrics.anchorPoints,
    viewport: metrics.viewport,
    turretScreenBand: metrics.turretScreenBand,
  };
  const colors = colorMetricsFromScreenshot(png, layout);
  if (colors.floor) metrics.floor = colors.floor;
  metrics.orange = colors.orange ?? metrics.orange;
  if (Object.keys(colors.roles || {}).length) {
    metrics.roles = { ...(metrics.roles || {}), ...colors.roles };
  }
  metrics.screenshot = { ...analyzeHelipadScreenshot(png, layout), turretBand: colors.turretBand };
  return metrics;
}

export async function runGhostlineVisualChecks(page, assert, options = {}) {
  const calibration = await calib();
  const thresholds = { ...calibration.thresholds, ...options };
  let metrics = await collectHelipadMetrics(page);
  const png = await captureHelipadScreenshot(page);
  metrics = mergeScreenshotMetrics(metrics, png);
  const results = evaluateGhostlineHarness(metrics, thresholds);
  for (const [name, r] of Object.entries(results)) {
    assert.ok(r.pass, `${name}: ${JSON.stringify(r.details)}`);
  }
  return { metrics, results };
}

export async function runGhostlineHarnessAudit(page, thresholds = {}) {
  const calibration = await calib();
  const t = { ...calibration.thresholds, ...thresholds };
  let metrics = await collectHelipadMetrics(page);
  const png = await captureHelipadScreenshot(page);
  metrics = mergeScreenshotMetrics(metrics, png);
  const checks = evaluateGhostlineHarness(metrics, t);
  return { metrics, checks, thresholds: t };
}