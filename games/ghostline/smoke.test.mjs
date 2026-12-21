/**
 * GHOSTLINE 3D: OVERDRIVE — desktop + mobile touch smoke.
 */

async function launchSectorOne(page, assert) {
  await page.locator('#ov-select').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#ov-select').click();
  await page.locator('[data-sector="skyline_helipad"]').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('[data-sector="skyline_helipad"]').click();

  await page.locator('#hud').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#webgl-canvas').waitFor({ state: 'visible', timeout: 10_000 });

  const state = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      mode: g?.mode,
      x: g?.player?.x,
      z: g?.player?.z,
      dashes: g?.player?.dashes,
    };
  });
  assert.equal(state.mode, 'playing', 'Sector 1 should be in playing mode');
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.z), 'Runner position should be initialized');
  return state;
}

async function touchSlingshotDash(page) {
  await page.evaluate(() => {
    const canvas = document.getElementById('webgl-canvas');
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.55;
    const tx = rect.left + rect.width * 0.5;
    const ty = rect.top + rect.height * 0.22;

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

    const fire = (type, touches, changed) => {
      canvas.dispatchEvent(
        new TouchEvent(type, {
          cancelable: true,
          bubbles: true,
          touches,
          targetTouches: touches,
          changedTouches: changed,
        }),
      );
    };

    const t0 = makeTouch(77, cx, cy);
    fire('touchstart', [t0], [t0]);
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const x = cx + (tx - cx) * k;
      const y = cy + (ty - cy) * k;
      const tm = makeTouch(77, x, y);
      fire('touchmove', [tm], [tm]);
    }
    const t1 = makeTouch(77, tx, ty);
    fire('touchend', [], [t1]);
  });
}

async function mouseSlingshotDash(page, assert) {
  const canvas = page.locator('#webgl-canvas');
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 0, 'canvas bounding box');
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.55;
  const ty = box.y + box.height * 0.22;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, ty, { steps: 10 });
  await page.mouse.up();
}

async function assertRunnerMoved(page, assert, before, label) {
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z, dashTime: g.player.dashTime };
  });
  const dist = Math.hypot(after.x - before.x, after.z - before.z);
  assert.ok(dist > 0.35 || after.dashTime > 0, `${label}: Runner should dash or move (Δ=${dist.toFixed(2)})`);
}

async function tapHudActions(page) {
  for (const id of ['#btn-echo', '#btn-emp', '#btn-cam-mode']) {
    const btn = page.locator(id);
    await btn.waitFor({ state: 'visible', timeout: 8000 });
    const box = await btn.boundingBox();
    if (box) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else {
      await btn.click({ force: true });
    }
    await page.waitForTimeout(250);
  }
}

export async function run({ page, url, assert, screenshot }) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForTimeout(800);
  await screenshot('ghostline-title-mobile.png');

  const beforeMobile = await launchSectorOne(page, assert);
  await touchSlingshotDash(page);
  await assertRunnerMoved(page, assert, beforeMobile, 'mobile touch slingshot');

  await tapHudActions(page);
  await screenshot('ghostline-sector1-mobile.png');

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await screenshot('ghostline-title-desktop.png');

  const beforeDesktop = await launchSectorOne(page, assert);
  await mouseSlingshotDash(page, assert);
  await assertRunnerMoved(page, assert, beforeDesktop, 'desktop mouse slingshot');

  const echoLabel = await page.locator('#btn-echo-label').textContent();
  assert.ok(echoLabel && echoLabel.length > 2, 'ECHO button label should render');
  await page.locator('#btn-emp').click();
  await page.locator('#btn-web-mode').click();
  await page.waitForTimeout(400);
  await screenshot('ghostline-sector1-desktop.png');
}