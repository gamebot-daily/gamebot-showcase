import { join } from 'node:path';
import { runVisualChecks } from './visual-harness.mjs';
import { runGameplayCapture } from './gameplay-capture.mjs';

/**
 * Build the object passed into smoke.test.mjs as `harness`.
 */
export function createHarnessApi({
  gamesDir,
  slug,
  artifactsDir,
  visual,
  capture,
  probesModule,
  updateBaselines,
  browser,
  baseUrl,
  entry,
}) {
  return {
    config: { visual, capture },
    async runVisualChecks(page, assert) {
      await runVisualChecks(page, assert, {
        visual,
        probesModule,
        gamesDir,
        slug,
        artifactsDir,
        updateBaselines,
      });
    },
    async captureGameplay(options = {}) {
      if (!capture?.enabled) {
        throw new Error(`harness capture not enabled for ${slug}`);
      }
      const durationSec = options.durationSec ?? capture.defaultDurationSec ?? 60;
      let driveTouch;
      const driverName = capture.touchDriver;
      if (driverName && probesModule?.[driverName]) {
        driveTouch = (page, ctx) => probesModule[driverName](page, ctx);
      }
      return runGameplayCapture({
        browser,
        baseUrl,
        slug,
        entry,
        durationSec,
        artifactsDir,
        driveTouch,
        viewport: options.viewport,
      });
    },
    baselineDir: join(gamesDir, slug, 'harness-baselines'),
    artifactsDir,
  };
}