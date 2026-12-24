/**
 * GHOSTLINE Level 1 — per-game smoke (discovered by tests/run.mjs).
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';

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

async function shotStage(page, name) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.locator('#stage').screenshot({
    path: join(ARTIFACTS, name),
    animations: 'disabled',
  });
}

export async function run({ page, url, assert }) {
  await mkdir(ARTIFACTS, { recursive: true });
  const gameUrl = `${url}${url.includes('?') ? '&' : '?'}harness=1`;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__ != null, { timeout: 20_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().assetsReady, { timeout: 15_000 });
  await page.waitForTimeout(200);

  await tapRect(page, await page.locator('#btn-play').boundingBox());
  await page.waitForTimeout(350);
  await page.locator('#controls').waitFor({ state: 'visible', timeout: 6000 });

  const runPad = await page.locator('#run-pad').boundingBox();
  assert.ok(runPad, 'run pad');
  assert.ok(await page.locator('#btn-jump').isVisible(), 'jump button');
  assert.ok(await page.locator('#btn-fire').isVisible(), 'fire button');
  assert.ok(await page.locator('#btn-slow').isVisible(), 'slow button');
  assert.ok(await page.locator('#btn-rec').isVisible(), 'rec button');

  const playBox = await page.locator('#playfield').boundingBox();
  const ctrlBox = await page.locator('#controls').boundingBox();
  assert.ok(ctrlBox.y >= playBox.y + playBox.height - 1, 'controls sit below playfield');

  const reach = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().jumpReach);
  const gaps = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().gaps);
  for (let i = 0; i < gaps.length; i++) {
    assert.ok(gaps[i] <= reach - 20, `gap ${i} (${gaps[i]}px) within jump reach (${reach}px)`);
  }

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  await runPadTouch(page, runPad, 0.85, 'touchstart', 11);
  let leftGroundEarly = false;
  let groundedX = 0;
  for (let i = 0; i < 55; i++) {
    await page.waitForTimeout(40);
    const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
    groundedX = st.x;
    if (!st.onGround) leftGroundEarly = true;
    if (st.x > 320) break;
  }
  await runPadTouch(page, runPad, 0.5, 'touchend', 11);
  assert.equal(await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().springs), 0, 'no springs');
  assert.ok(!leftGroundEarly, `hero stays grounded until jump (x=${groundedX})`);

  const plats = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().plats);
  for (let i = 0; i < plats.length - 1; i++) {
    const edge = plats[i].x + plats[i].w;
    const next = plats[i + 1];
    if (next.x - edge <= 0) continue;
    const runRoom = Math.min(90, Math.max(40, plats[i].w - 36));
    const startX = Math.max(plats[i].x + 16, edge - runRoom);
    await page.evaluate(
      ({ x, platY }) => {
        window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
        window.__GHOSTLINE_RUNNER__.harnessStand(x, platY);
      },
      { x: startX, platY: plats[i].y },
    );
    await runPadTouch(page, runPad, 0.85, 'touchstart', 20 + i);
    let jumped = false;
    let landed = null;
    for (let step = 0; step < 110; step++) {
      await page.waitForTimeout(35);
      const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
      assert.equal(st.mode, 'play', `gap ${i}: still playing`);
      assert.ok(st.hearts >= 1, `gap ${i}: hearts (${st.hearts})`);
      if (!jumped && st.x >= edge - 110 && (st.onGround || st.x < edge + 20)) {
        await tapRect(page, await page.locator('#btn-jump').boundingBox());
        jumped = true;
      }
      if (jumped && st.onGround && st.x + 10 >= next.x && st.x <= next.x + next.w) {
        landed = st;
        break;
      }
    }
    await runPadTouch(page, runPad, 0.5, 'touchend', 20 + i);
    assert.ok(jumped, `gap ${i}: jump near edge ${edge}`);
    assert.ok(landed, `gap ${i}: landed on ${next.x}`);
  }

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(130, 256);
  });
  await runPadTouch(page, runPad, 0.85, 'touchstart', 50);
  await page.waitForTimeout(200);
  const slowBtn = page.locator('#btn-slow');
  await slowBtn.dispatchEvent('mousedown');
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().slowActive, { timeout: 3000 });
  await tapRect(page, await page.locator('#btn-fire').boundingBox());
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessSlowFire(2));
  await page.waitForTimeout(150);
  let hanging = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().hangingBullets);
  assert.ok(hanging >= 2, `slow-mo hanging shots (${hanging})`);
  const hangX = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]?.x);
  await slowBtn.dispatchEvent('mouseup');
  await page.waitForTimeout(200);
  const afterRelease = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  assert.ok(afterRelease.hangingBullets === 0, 'shots released after slow off');
  assert.ok(
    afterRelease.bulletPositions.some((b) => b.x > hangX + 30) || afterRelease.bullets < hanging,
    'shots moved after slow release',
  );
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('slowmo');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await shotStage(page, 'ghostline-runner-slowmo-844.png');
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await runPadTouch(page, runPad, 0.5, 'touchend', 50);

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStand(1740, 256));
  const recBtn = page.locator('#btn-rec');
  await recBtn.dispatchEvent('mousedown');
  await page.waitForTimeout(800);
  await recBtn.dispatchEvent('mouseup');
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessGhostOnSwitch());
  await page.waitForTimeout(150);
  const gateSt = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  assert.ok(gateSt.gateOpen, 'gate open while switch held');
  assert.ok(gateSt.switchPressed, 'floor switch pressed');
  assert.ok(gateSt.ghostActive, 'ghost active on switch');
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('ghost');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await shotStage(page, 'ghostline-runner-ghost-gate-844.png');
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  const rewBefore = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().rewindsLeft);
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStand(350, 256);
    for (let i = 0; i < 30; i++) {
      window.__GHOSTLINE_RUNNER__.getState();
    }
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessTriggerFall());
  await page.waitForTimeout(400);
  const rewSt = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  assert.ok(rewSt.rewindsLeft < rewBefore || rewSt.rewinding, 'rewind triggered on fall');
  for (let i = 0; i < 40 && rewSt.rewinding; i++) {
    await page.waitForTimeout(50);
  }
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('rewind');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await shotStage(page, 'ghostline-runner-rewind-844.png');
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(150);
  await shotStage(page, 'ghostline-runner-opening-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('recorder');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await shotStage(page, 'ghostline-runner-recorder-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('lift');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await shotStage(page, 'ghostline-runner-lift-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(false);
  });
  const stripFrames = [];
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
    await runPadTouch(page, runPad, 0.85, 'touchstart', 30 + i);
    await page.waitForTimeout(180);
    const sample = await page.evaluate(() => {
      const st = window.__GHOSTLINE_RUNNER__.getState();
      return { frame: st.animFrame, key: st.heroFrame, x: st.x };
    });
    stripFrames.push(sample);
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
    await shotStage(page, `ghostline-runner-run-f${i}.png`);
    await runPadTouch(page, runPad, 0.5, 'touchend', 30 + i);
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  }
  assert.ok(stripFrames[stripFrames.length - 1].x > stripFrames[0].x + 20, 'touch run strip moved hero');
  assert.ok(
    new Set(stripFrames.map((s) => s.key)).size >= 2,
    `run anim frames (${stripFrames.map((s) => s.key).join(',')})`,
  );

  const copy = await page.evaluate(() => document.body.innerText);
  assert.ok(/JUMP/.test(copy) && /FIRE/.test(copy) && /SLOW/.test(copy) && /REC/.test(copy), 'control labels');
  assert.ok(!/dash/i.test(copy), 'no dash copy');
}