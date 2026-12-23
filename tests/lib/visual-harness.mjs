import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { runGhostlineVisualChecks } from './ghostline-visual-checks.mjs';

/**
 * HP pips should sit near the projected point above each multi-HP enemy (ghostline-style).
 */
export async function checkHpPipAlignment(page, assert, options = {}) {
  const maxHorizontalPx = options.maxHorizontalPx ?? 40;
  const maxVerticalPx = options.maxVerticalPx ?? 50;
  const headYOffset = options.headYOffset ?? 1.65;

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    if (!g) return;
    for (let i = 0; i < 10; i++) {
      g.worldFx.update(0.02, g.sceneMgr.camera, g.canvas, g.enemies);
    }
  });

  const result = await page.evaluate(
    ({ maxHorizontalPx, maxVerticalPx, headYOffset }) => {
      const g = window.__GHOSTLINE__;
      if (!g) return { ok: false, reason: 'missing __GHOSTLINE__' };
      const camera = g.sceneMgr.camera;
      const rect = g.canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const bad = [];

      for (const pipWrap of document.querySelectorAll('.world-hp-pips')) {
        const id = Number(pipWrap.dataset.enemyId);
        const enemy = g.enemies.find((e) => e.id === id && e.alive);
        if (!enemy || !enemy.mesh?.position) continue;
        const head = enemy.mesh.position.clone();
        head.y += headYOffset;
        head.project(camera);
        if (head.z > 1) continue;
        const px = rect.left + (head.x * 0.5 + 0.5) * w;
        const py = rect.top + (-head.y * 0.5 + 0.5) * h;
        const pr = pipWrap.getBoundingClientRect();
        const pipCx = pr.left + pr.width / 2;
        const pipCy = pr.top + pr.height / 2;
        const dx = Math.abs(pipCx - px);
        const dy = Math.abs(pipCy - py);
        const rightBand = w * 0.42;
        const inHudClampZone = px > w - rightBand || py < h * 0.18;
        const maxDx = inHudClampZone ? maxHorizontalPx * 2.5 : maxHorizontalPx;
        if (dx > maxDx || dy > maxVerticalPx) {
          bad.push({ id, dx, dy, type: enemy.type, inHudClampZone });
        }
      }
      const checked = document.querySelectorAll('.world-hp-pips').length;
      if (checked === 0) {
        return { ok: false, reason: 'no world HP pips rendered (need multi-hp enemy on screen)' };
      }
      return { ok: bad.length === 0, bad, checked };
    },
    { maxHorizontalPx, maxVerticalPx, headYOffset },
  );

  assert.ok(
    result.ok,
    `HP pip alignment: ${result.reason || `misaligned enemies ${JSON.stringify(result.bad)} (checked ${result.checked})`}`,
  );
}

/**
 * Minimum projected height of the player body on screen (Three.js mesh on window global).
 */
export async function checkMinCharacterScreenHeight(page, assert, options = {}) {
  const minPx = options.minPx ?? 36;
  const bodyHeightWorld = options.bodyHeightWorld ?? 2.15;
  const gameGlobal = options.gameGlobal || '__GHOSTLINE__';

  const result = await page.evaluate(
    ({ minPx, bodyHeightWorld, gameGlobal }) => {
      const g = window[gameGlobal];
      if (!g?.playerMesh?.position || !g.sceneMgr?.camera) {
        return { ok: false, reason: `missing ${gameGlobal} player/camera` };
      }
      const camera = g.sceneMgr.camera;
      const rect = g.canvas.getBoundingClientRect();
      const h = rect.height;
      const base = g.playerMesh.position.clone();
      base.y = 0;
      const top = base.clone();
      top.y = bodyHeightWorld;
      base.project(camera);
      top.project(camera);
      if (base.z > 1 || top.z > 1) {
        return { ok: false, reason: 'player not in view' };
      }
      const yBase = rect.top + (-base.y * 0.5 + 0.5) * h;
      const yTop = rect.top + (-top.y * 0.5 + 0.5) * h;
      const screenPx = Math.abs(yTop - yBase);
      return { ok: screenPx >= minPx, screenPx, minPx };
    },
    { minPx, bodyHeightWorld, gameGlobal },
  );

  assert.ok(
    result.ok,
    `character screen height: ${result.reason || `got ${result.screenPx?.toFixed?.(1)}px, need ≥${minPx}px`}`,
  );
}

/**
 * Character center vs floor nearby: mean luminance delta must stay in range (catch white/black blobs).
 */
export async function checkCharacterFloorBrightness(page, assert, options = {}) {
  const minDelta = options.minDelta ?? 10;
  const maxDelta = options.maxDelta ?? 120;
  const minCharLuma = options.minCharLuma ?? 10;
  const maxCharLuma = options.maxCharLuma ?? 248;
  const requireDelta = options.requireDelta !== false;
  const gameGlobal = options.gameGlobal || '__GHOSTLINE__';
  const sampleRadius = options.sampleRadius ?? 6;

  const result = await page.evaluate(
    ({ minDelta, maxDelta, minCharLuma, maxCharLuma, requireDelta, gameGlobal, sampleRadius }) => {
      const g = window[gameGlobal];
      if (!g?.playerMesh || !g.sceneMgr?.camera || !g.canvas) {
        return { ok: false, reason: `missing ${gameGlobal} scene` };
      }
      if (typeof g.sceneMgr?.render === 'function') {
        for (let i = 0; i < 2; i++) g.sceneMgr.render();
      }
      const canvas = g.canvas;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return { ok: false, reason: 'no WebGL context' };
      const camera = g.sceneMgr.camera;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const scaleX = gl.drawingBufferWidth / w;
      const scaleY = gl.drawingBufferHeight / h;

      const worldSample = (wx, wy, wz) => {
        const p = g.playerMesh.position.clone();
        p.x = wx;
        p.y = wy;
        p.z = wz;
        p.project(camera);
        if (p.z > 1) return null;
        const sx = (p.x * 0.5 + 0.5) * w;
        const sy = (-p.y * 0.5 + 0.5) * h;
        return { sx, sy };
      };

      const px = g.playerMesh.position.x;
      const pz = g.playerMesh.position.z;
      const charPt = worldSample(px, 1.25, pz);
      const floorPt = worldSample(px + 2.4, 0.05, pz + 1.2);
      if (!charPt || !floorPt) return { ok: false, reason: 'samples off screen' };

      const readLuma = (sx, sy) => {
        const vals = [];
        const bufW = gl.drawingBufferWidth;
        const bufH = gl.drawingBufferHeight;
        for (let oy = -sampleRadius; oy <= sampleRadius; oy += sampleRadius || 1) {
          for (let ox = -sampleRadius; ox <= sampleRadius; ox += sampleRadius || 1) {
            const x = Math.min(bufW - 1, Math.max(0, Math.floor((sx + ox) * scaleX)));
            const y = Math.min(bufH - 1, Math.max(0, Math.floor((sy + oy) * scaleY)));
            const pixel = new Uint8Array(4);
            gl.readPixels(x, bufH - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            vals.push((pixel[0] + pixel[1] + pixel[2]) / 3);
          }
        }
        return vals.reduce((a, b) => a + b, 0) / vals.length;
      };

      const charL = readLuma(charPt.sx, charPt.sy);
      const floorL = readLuma(floorPt.sx, floorPt.sy);
      const delta = Math.abs(charL - floorL);
      const lumaOk = charL >= minCharLuma && charL <= maxCharLuma;
      const deltaOk = !requireDelta || (delta >= minDelta && delta <= maxDelta);
      return {
        ok: lumaOk && deltaOk,
        charL,
        floorL,
        delta,
        minDelta,
        maxDelta,
        minCharLuma,
        maxCharLuma,
        requireDelta,
      };
    },
    { minDelta, maxDelta, minCharLuma, maxCharLuma, requireDelta, gameGlobal, sampleRadius },
  );

  assert.ok(
    result.ok,
    `character/floor brightness: ${result.reason || `char=${result.charL?.toFixed?.(1)} floor=${result.floorL?.toFixed?.(1)} Δ=${result.delta?.toFixed?.(1)} (luma ${result.minCharLuma}–${result.maxCharLuma}${result.requireDelta ? `, Δ ${minDelta}–${maxDelta}` : ''})`}`,
  );
}

/**
 * Within windowSec after t0, at least one selector must be visible for minTotalMs (poll).
 */
export async function checkClarityGuide(page, assert, options = {}) {
  const windowSec = options.windowSec ?? 30;
  const pollMs = options.pollMs ?? 500;
  const minTotalMs = options.minTotalMs ?? 800;
  const selectors = options.selectors ?? ['#guide-banner:not(.hidden)', '#guide-text'];

  const deadline = Date.now() + windowSec * 1000;
  let visibleMs = 0;
  let last = Date.now();

  while (Date.now() < deadline) {
    const visible = await page.evaluate((sels) => {
      return sels.some((sel) => {
        const el = document.querySelector(sel);
        if (!el || el.classList.contains('hidden')) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        const st = getComputedStyle(el);
        return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
      });
    }, selectors);
    const now = Date.now();
    if (visible) visibleMs += now - last;
    last = now;
    if (visibleMs >= minTotalMs) break;
    await page.waitForTimeout(pollMs);
  }

  assert.ok(
    visibleMs >= minTotalMs,
    `clarity guide: need ≥${minTotalMs}ms visible within ${windowSec}s (got ${visibleMs}ms) for ${selectors.join(', ')}`,
  );
}

export async function compareScreenshotToBaseline(page, assert, options, paths) {
  const {
    baselinePath,
    actualPath,
    diffPath,
    maxDiffPixelRatio = 0.02,
    clip,
    fullPage = false,
  } = options;

  await mkdir(dirname(actualPath), { recursive: true });
  const shotOpts = { path: actualPath, fullPage };
  if (clip) shotOpts.clip = clip;
  await page.screenshot(shotOpts);

  const baselineExists = await stat(baselinePath)
    .then((s) => s.isFile())
    .catch(() => false);

  if (paths.updateBaselines || !baselineExists) {
    await mkdir(dirname(baselinePath), { recursive: true });
    await writeFile(baselinePath, await readFile(actualPath));
    if (!baselineExists) {
      console.log(`    [harness] wrote new baseline ${baselinePath}`);
    } else {
      console.log(`    [harness] updated baseline ${baselinePath}`);
    }
    return;
  }

  const imgA = PNG.sync.read(await readFile(baselinePath));
  const imgB = PNG.sync.read(await readFile(actualPath));
  if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
    throw new Error(
      `baseline size mismatch ${imgA.width}x${imgA.height} vs ${imgB.width}x${imgB.height}`,
    );
  }
  const { width, height } = imgA;
  const diff = new PNG({ width, height });
  const numDiff = pixelmatch(imgA.data, imgB.data, diff.data, width, height, {
    threshold: 0.25,
    includeAA: true,
  });
  const ratio = numDiff / (width * height);
  if (ratio > maxDiffPixelRatio) {
    await mkdir(dirname(diffPath), { recursive: true });
    await writeFile(diffPath, PNG.sync.write(diff));
    throw new Error(
      `screenshot baseline "${options.id}": ${(ratio * 100).toFixed(2)}% pixels differ (max ${(maxDiffPixelRatio * 100).toFixed(2)}%), diff ${diffPath}`,
    );
  }
}

/**
 * Run visual checks declared in harness.config.json visual section.
 */
export async function runVisualChecks(page, assert, ctx) {
  const { visual, probesModule, gamesDir, slug, artifactsDir, updateBaselines } = ctx;
  const checkFns = {
    hpPipAlignment: checkHpPipAlignment,
    minCharacterScreenHeight: checkMinCharacterScreenHeight,
    characterFloorBrightness: checkCharacterFloorBrightness,
    clarityGuide: checkClarityGuide,
    ghostlineHelipad: (page, assert, cfg) => runGhostlineVisualChecks(page, assert, cfg),
  };

  for (const [name, cfg] of Object.entries(visual)) {
    if (cfg?.enabled === false) continue;
    if (name.startsWith('_')) continue;
    if (cfg?.enabled !== true && name !== 'screenshotBaseline') continue;
    if (name === 'screenshotBaseline') {
      const scenes = cfg.scenes || [];
      for (const scene of scenes) {
        if (probesModule?.setupScene) {
          await probesModule.setupScene(page, assert, scene.setup || scene.id);
        }
        await page.waitForTimeout(scene.waitMs ?? 300);
        let clip = scene.clip;
        if (typeof clip === 'string' && clip.startsWith('#')) {
          const box = await page.locator(clip).boundingBox();
          if (box) {
            clip = box;
          } else {
            clip = undefined;
          }
        }
        const baselinePath = join(gamesDir, slug, scene.baseline || `harness-baselines/${scene.id}.png`);
        const actualPath = join(artifactsDir, `${slug}-baseline-${scene.id}.png`);
        const diffPath = join(artifactsDir, `${slug}-baseline-${scene.id}-diff.png`);
        await compareScreenshotToBaseline(
          page,
          assert,
          {
            id: scene.id,
            baselinePath,
            actualPath,
            diffPath,
            maxDiffPixelRatio: scene.maxDiffPixelRatio ?? cfg.maxDiffPixelRatio ?? 0.025,
            clip,
            fullPage: scene.fullPage ?? false,
          },
          { updateBaselines },
        );
      }
      continue;
    }
    const fn = checkFns[name];
    if (!fn) {
      console.warn(`    [harness] unknown visual check "${name}", skipping`);
      continue;
    }
    if (cfg.setup && probesModule?.[cfg.setup]) {
      await probesModule[cfg.setup](page, assert);
    }
    await fn(page, assert, cfg);
  }
}