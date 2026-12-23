/**
 * GHOSTLINE Pad Run — per-game smoke (discovered by tests/run.mjs).
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';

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
      target.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches,
          targetTouches: touches,
          changedTouches: [t],
        }),
      );
    },
    { type, x, y, touchId },
  );
}

async function assertAlivePlay(page, assert, label) {
  const st = await page.evaluate(() => ({
    ...window.__GHOSTLINE_RUNNER__.getState(),
    overlayHidden: document.getElementById('overlay').hidden,
  }));
  assert.equal(st.mode, 'play', `${label}: mode`);
  assert.ok(st.hearts >= 1, `${label}: hearts`);
  assert.ok(st.overlayHidden, `${label}: overlay hidden`);
}

export async function run({ page, url, assert, screenshot }) {
  await mkdir(ARTIFACTS, { recursive: true });
  const shot = async (name) => {
    const dataUrl = await page.evaluate(async () => {
      const w = 844;
      const h = 390;
      const stage = document.getElementById('stage');
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const g = off.getContext('2d');
      g.fillStyle = '#02040a';
      g.fillRect(0, 0, w, h);
      const sr = stage.getBoundingClientRect();
      const paint = (el) => {
        if (!el || el.hidden) return;
        const r = el.getBoundingClientRect();
        const x = ((r.left - sr.left) / sr.width) * w;
        const y = ((r.top - sr.top) / sr.height) * h;
        const bw = (r.width / sr.width) * w;
        const bh = (r.height / sr.height) * h;
        if (el.tagName === 'CANVAS') {
          g.drawImage(el, x, y, bw, bh);
          return;
        }
        g.fillStyle = 'rgba(6,12,22,0.9)';
        g.fillRect(x, y, bw, bh);
        if (el.id === 'hud') {
          g.fillStyle = '#e8f4ff';
          g.font = '11px system-ui';
          g.fillText(el.innerText.replace(/\s+/g, ' ').slice(0, 80), x + 8, y + 18);
        }
        if (el.id === 'controls') {
          g.strokeStyle = 'rgba(0,232,255,0.35)';
          g.strokeRect(x + 8, y + 10, bw * 0.35, bh - 20);
          g.fillStyle = '#00e8ff';
          g.font = '10px system-ui';
          g.fillText('JUMP  FIRE  SLOW', x + bw * 0.55, y + bh * 0.55);
        }
      };
      paint(document.getElementById('game'));
      paint(document.getElementById('hud'));
      paint(document.getElementById('controls'));
      return off.toDataURL('image/png');
    });
    await writeFile(join(ARTIFACTS, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
  };
  const gameUrl = `${url}${url.includes('?') ? '&' : '?'}harness=1`;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__ != null, { timeout: 20_000 });
  await page.waitForTimeout(500);

  await tapRect(page, await page.locator('#btn-play').boundingBox());
  await page.waitForTimeout(400);
  await page.locator('#controls').waitFor({ state: 'visible', timeout: 6000 });

  const runPad = await page.locator('#run-pad').boundingBox();
  assert.ok(runPad, 'run pad');

  const x0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  await runPadTouch(page, runPad, 0.82, 'touchstart', 1);
  await page.waitForTimeout(500);
  const x1 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  assert.ok(x1 > x0 + 35, 'touch run');

  await tapRect(page, await page.locator('#btn-jump').boundingBox());
  await page.waitForTimeout(260);
  await tapRect(page, await page.locator('#btn-fire').boundingBox());
  await page.waitForTimeout(100);
  assert.ok((await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bullets)) >= 1, 'fire');

  const slowBtn = page.locator('#btn-slow');
  await slowBtn.dispatchEvent('mousedown');
  await page.waitForTimeout(280);
  assert.ok(await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().slowActive), 'slow-mo');
  await slowBtn.dispatchEvent('mouseup');
  await runPadTouch(page, runPad, 0.5, 'touchend', 1);

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  await assertAlivePlay(page, assert, 'opening');
  await shot('ghostline-runner-opening-844.png');

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  for (let i = 0; i < 4; i++) {
    await runPadTouch(page, runPad, 0.78, 'touchstart', 30 + i);
    await page.waitForTimeout(90);
    await shot(`ghostline-runner-run-f${i}.png`);
    await runPadTouch(page, runPad, 0.5, 'touchend', 30 + i);
    await assertAlivePlay(page, assert, `run-f${i}`);
  }

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('climb');
  });
  await page.waitForTimeout(250);
  await assertAlivePlay(page, assert, 'climb');
  await shot('ghostline-runner-climb-844.png');

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessPose('recorder'));
  await page.waitForTimeout(250);
  await assertAlivePlay(page, assert, 'recorder');
  await shot('ghostline-runner-recorder-844.png');

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessPose('lift'));
  await page.waitForTimeout(250);
  await assertAlivePlay(page, assert, 'lift');
  await shot('ghostline-runner-lift-844.png');

  assert.ok(!(await page.evaluate(() => /dash/i.test(document.body.innerText))), 'no dash copy');

  void screenshot;
}