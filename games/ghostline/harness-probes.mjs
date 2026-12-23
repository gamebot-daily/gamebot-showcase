/**
 * Harness-only setup helpers for GHOSTLINE visual checks (no gameplay changes).
 */

export async function ensureGuideVisible(page) {
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    if (!g) return;
    g.guideEnabled = true;
    localStorage.setItem('ghostline_guide_enabled', 'true');
  });
  const guideOn = page.locator('#btn-guide');
  if (await guideOn.isVisible().catch(() => false)) {
    const pressed = await guideOn.getAttribute('aria-pressed');
    if (pressed !== 'true') {
      await guideOn.click();
      await page.waitForTimeout(80);
    }
  }
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.hud.syncGuideToggle(true);
    g.hud.updateGuide(g._computeGuideText());
  });
}

export async function setupSectorOnePlaying(page, assert) {
  const already = await page.evaluate(() => window.__GHOSTLINE__?.mode);
  if (already === 'playing') {
    await ensureGuideVisible(page);
    return;
  }
  await page.locator('#ov-select').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#ov-select').click();
  await page.locator('[data-sector="skyline_helipad"]').click();
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#webgl-canvas').waitFor({ state: 'visible', timeout: 10_000 });
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.guideEnabled = true;
    localStorage.setItem('ghostline_guide_enabled', 'true');
    g.hud.syncGuideToggle(true);
    g.hud.updateGuide(g._computeGuideText());
  });
  await page.waitForTimeout(200);
  const mode = await page.evaluate(() => window.__GHOSTLINE__?.mode);
  assert.ok(mode === 'playing', 'harness setup: sector 1 playing');
}

export async function setupScene(page, assert, sceneId) {
  const map = {
    'sector1-portrait': () => setupSectorOnePlaying(page, assert),
    sector1_portrait: () => setupSectorOnePlaying(page, assert),
  };
  const fn = map[sceneId];
  if (fn) await fn();
}

export async function beforeHpPipCheck(page) {
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const e =
      g.enemies.find((en) => en.maxHp > 1 && en.type === 'armored') ||
      g.enemies.find((en) => en.maxHp > 1 && en.type !== 'boss_archon') ||
      g.enemies.find((en) => en.maxHp > 1);
    if (!e) return;
    e.alive = true;
    e.falling = false;
    e.hp = e.maxHp;
    if (e.mesh) e.mesh.visible = true;
    e.x = -2.5;
    e.z = 0;
    e.mesh.position.set(e.x, 0, e.z);
    g.player.x = -11;
    g.player.z = 0;
    g.player.vx = 0;
    g.player.vz = 0;
    g.playerMesh.position.set(g.player.x, 0, g.player.z);
    for (let i = 0; i < 6; i++) {
      g.worldFx.update(0.02, g.sceneMgr.camera, g.canvas, g.enemies);
    }
  });
  await page.waitForTimeout(250);
}

export async function driveCaptureTouch(page, { durationSec }) {
  await setupSectorOnePlaying(page, { ok: () => {} });
  const endAt = Date.now() + durationSec * 1000;
  while (Date.now() < endAt) {
    await page.evaluate(() => {
      const canvas = document.getElementById('webgl-canvas');
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.55;
      const makeTouch = (id, x, y) =>
        new Touch({
          identifier: id,
          target: canvas,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
          radiusX: 1,
          radiusY: 1,
          rotationAngle: 0,
          force: 1,
        });
      const fire = (target, type, touches, changed) => {
        target.dispatchEvent(
          new TouchEvent(type, {
            cancelable: true,
            bubbles: true,
            touches,
            targetTouches: touches,
            changedTouches: changed,
          }),
        );
      };
      const t0 = makeTouch(91, cx, cy);
      fire(canvas, 'touchstart', [t0], [t0]);
      const t1 = makeTouch(91, cx, cy - 85);
      fire(window, 'touchmove', [t1], [t1]);
      fire(window, 'touchend', [], [t1]);
    });
    await page.waitForTimeout(1100);
    await page.evaluate(() => {
      const g = window.__GHOSTLINE__;
      if (g?.player) g.player.dashes = g.player.maxDashes;
    });
  }
}