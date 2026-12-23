/**
 * GHOSTLINE Pad Run — mobile-touch smoke.
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARTIFACTS = join(dirname(fileURLToPath(import.meta.url)), '../../test-artifacts');

async function tapRect(page, rect) {
  await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
}

async function runPadTouch(page, runPad, relX, type, touchId) {
  const x = runPad.x + runPad.width * relX;
  const y = runPad.y + runPad.height / 2;
  await page.evaluate(
    ({ type, x, y, touchId }) => {
      const target = document.getElementById('run-pad');
      const t = new Touch({
        identifier: touchId,
        target,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y,
        radiusX: 8,
        radiusY: 8,
        force: 1,
      });
      const touches = type === 'touchend' ? [] : [t];
      const changed = [t];
      target.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches,
          targetTouches: touches,
          changedTouches: changed,
        }),
      );
    },
    { type, x, y, touchId },
  );
}

export async function run({ page, url, assert, screenshot }) {
  const gameUrl = `${url}${url.includes('?') ? '&' : '?'}harness=1`;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__ != null, { timeout: 20_000 });
  await page.waitForTimeout(500);

  const playBox = await page.locator('#btn-play').boundingBox();
  assert.ok(playBox, 'play button');
  await tapRect(page, playBox);
  await page.waitForTimeout(450);
  await page.locator('#controls').waitFor({ state: 'visible', timeout: 6000 });

  const runPad = await page.locator('#run-pad').boundingBox();
  assert.ok(runPad, 'run pad');

  const xStart = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  await runPadTouch(page, runPad, 0.82, 'touchstart', 1);
  await page.waitForTimeout(550);
  const xAfterRun = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  assert.ok(xAfterRun > xStart + 40, `touch run moves hero (Δ=${(xAfterRun - xStart).toFixed(0)})`);

  const jumpBox = await page.locator('#btn-jump').boundingBox();
  await tapRect(page, jumpBox);
  await page.waitForTimeout(280);

  const fireBox = await page.locator('#btn-fire').boundingBox();
  await tapRect(page, fireBox);
  await page.waitForTimeout(100);
  const bullets = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bullets);
  assert.ok(bullets >= 1, 'fire spawns projectile');

  const slowBtn = page.locator('#btn-slow');
  const slowBox = await slowBtn.boundingBox();
  await page.touchscreen.tap(slowBox.x + slowBox.width / 2, slowBox.y + slowBox.height / 2);
  await slowBtn.dispatchEvent('mousedown');
  await page.waitForTimeout(320);
  assert.ok(await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().slowActive), 'slow-mo while held');
  await slowBtn.dispatchEvent('mouseup');
  await runPadTouch(page, runPad, 0.5, 'touchend', 1);

  await screenshot('ghostline-runner-opening-844.png');

  for (let i = 0; i < 5; i++) {
    await runPadTouch(page, runPad, 0.8, 'touchstart', 20 + i);
    await page.waitForTimeout(120);
    await screenshot(`ghostline-runner-run-f${i}.png`);
    await runPadTouch(page, runPad, 0.5, 'touchend', 20 + i);
  }

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.setPlayerPos(3950, 72);
  });
  await page.waitForTimeout(200);
  await screenshot('ghostline-runner-climb-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPickupRecorder();
    window.__GHOSTLINE_RUNNER__.setPlayerPos(8580, 128);
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessWin());
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().complete === true, { timeout: 5000 });
  await screenshot('ghostline-runner-lift-844.png');

  const dashText = await page.evaluate(() => /dash/i.test(document.body.innerText));
  assert.ok(!dashText, 'no dash text anywhere');

  void ARTIFACTS;
}