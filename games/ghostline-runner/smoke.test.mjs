/**
 * GHOSTLINE Pad Run — per-game smoke (discovered by tests/run.mjs).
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

async function assertAlivePlay(page, assert, label) {
  const st = await page.evaluate(() => ({
    ...window.__GHOSTLINE_RUNNER__.getState(),
    overlayHidden: document.getElementById('overlay').hidden,
  }));
  assert.equal(st.mode, 'play', `${label}: mode`);
  assert.ok(st.hearts >= 1, `${label}: hearts`);
  assert.ok(st.overlayHidden, `${label}: overlay hidden`);
  assert.ok(st.y >= 0, `${label}: hero not cropped at top (y=${st.y})`);
  assert.ok(st.y + st.h <= st.playH + 1, `${label}: hero feet in playfield`);
}

async function shotStage(page, name) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.locator('#stage').screenshot({
    path: join(ARTIFACTS, name),
    animations: 'disabled',
  });
}

export async function run({ page, url, assert, screenshot }) {
  await mkdir(ARTIFACTS, { recursive: true });
  const gameUrl = `${url}${url.includes('?') ? '&' : '?'}harness=1`;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__ != null, { timeout: 20_000 });
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().assetsReady, { timeout: 15_000 });
  await page.waitForTimeout(250);

  await tapRect(page, await page.locator('#btn-play').boundingBox());
  await page.waitForTimeout(400);
  await page.locator('#controls').waitFor({ state: 'visible', timeout: 6000 });

  const runPad = await page.locator('#run-pad').boundingBox();
  assert.ok(runPad, 'run pad');
  assert.ok(await page.locator('#btn-jump').isVisible(), 'jump button');
  assert.ok(await page.locator('#btn-fire').isVisible(), 'fire button');
  assert.ok(await page.locator('#btn-slow').isVisible(), 'slow button');

  const playBox = await page.locator('#playfield').boundingBox();
  const ctrlBox = await page.locator('#controls').boundingBox();
  assert.ok(ctrlBox.y >= playBox.y + playBox.height - 1, 'controls sit below playfield');

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  await runPadTouch(page, runPad, 0.82, 'touchstart', 11);
  let leftGroundEarly = false;
  let groundedX = 0;
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(40);
    const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
    groundedX = st.x;
    if (!st.onGround) leftGroundEarly = true;
    if (st.x > 560) break;
  }
  await runPadTouch(page, runPad, 0.5, 'touchend', 11);
  assert.equal(
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().springs),
    0,
    'opening path has no spring',
  );
  assert.ok(!leftGroundEarly, `hero stays grounded while running until jump (x=${groundedX})`);
  assert.ok(groundedX > 500, `run reached the old spring stretch (x=${groundedX})`);

  const plats = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().plats);
  for (let i = 0; i < plats.length - 1; i++) {
    const edge = plats[i].x + plats[i].w;
    const next = plats[i + 1];
    const startX = Math.max(plats[i].x + 16, edge - 150);
    await page.evaluate(
      ({ x, platY }) => window.__GHOSTLINE_RUNNER__.harnessStand(x, platY),
      { x: startX, platY: plats[i].y },
    );
    await runPadTouch(page, runPad, 0.82, 'touchstart', 20 + i);
    let jumped = false;
    let landed = null;
    let fired = false;
    for (let step = 0; step < 80; step++) {
      await page.waitForTimeout(35);
      const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
      assert.equal(st.mode, 'play', `gap ${i}: still playing`);
      assert.ok(st.hearts >= 1, `gap ${i}: hero died (hearts=${st.hearts}, x=${st.x})`);
      if (i === 0 && !fired && st.x > startX + 20) {
        await tapRect(page, await page.locator('#btn-fire').boundingBox());
        fired = true;
      }
      if (!jumped && st.onGround && st.x >= edge - 70) {
        await tapRect(page, await page.locator('#btn-jump').boundingBox());
        jumped = true;
      }
      if (jumped && st.onGround && st.x + 8 >= next.x && st.x <= next.x + next.w) {
        landed = st;
        break;
      }
    }
    await runPadTouch(page, runPad, 0.5, 'touchend', 20 + i);
    assert.ok(jumped, `gap ${i}: jump pressed near edge ${edge}`);
    assert.ok(landed, `gap ${i}: landed on next platform starting ${next.x}`);
    assert.ok(landed.hearts >= 1 && landed.mode === 'play', `gap ${i}: landed without dying`);
  }

  const gapEdge = plats[0].x + plats[0].w;
  await page.evaluate(
    ({ x, platY }) => window.__GHOSTLINE_RUNNER__.harnessStand(x, platY),
    { x: gapEdge - 150, platY: plats[0].y },
  );
  await runPadTouch(page, runPad, 0.82, 'touchstart', 60);
  const gapFrames = [];
  let gapJumped = false;
  for (let step = 0; step < 40 && !gapJumped; step++) {
    await page.waitForTimeout(30);
    const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
    if (st.onGround && st.x >= gapEdge - 70) {
      await tapRect(page, await page.locator('#btn-jump').boundingBox());
      gapJumped = true;
    }
  }
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(90);
    await shotStage(page, `ghostline-runner-gap-f${i}.png`);
    const st = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
    gapFrames.push(st.heroFrame);
    if (st.onGround && st.x + 52 >= plats[1].x) {
      await runPadTouch(page, runPad, 0.5, 'touchend', 60);
    }
  }
  let gapLand = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  for (let step = 0; step < 24 && !(gapLand.onGround && gapLand.x + 52 >= plats[1].x); step++) {
    await page.waitForTimeout(40);
    gapLand = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  }
  await runPadTouch(page, runPad, 0.5, 'touchend', 60);
  await shotStage(page, 'ghostline-runner-gap-clear-844.png');
  assert.ok(gapJumped, 'first gap jump pressed');
  assert.ok(gapFrames.length >= 3, `first gap strip captured (${gapFrames.join(',')})`);
  assert.ok(gapLand.mode === 'play' && gapLand.hearts >= 1, 'first gap clear stays alive');
  assert.ok(
    gapLand.onGround && gapLand.x + 52 >= plats[1].x && gapLand.x <= plats[1].x + plats[1].w,
    `first gap clear lands on the next platform (x=${gapLand.x})`,
  );

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessStart());
  const x0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  await runPadTouch(page, runPad, 0.82, 'touchstart', 1);
  const runSamples = [];
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(90);
    runSamples.push(
      await page.evaluate(() => {
        const st = window.__GHOSTLINE_RUNNER__.getState();
        return { frame: st.animFrame, key: st.heroFrame, hash: st.heroHash, anim: st.anim };
      }),
    );
  }
  const x1 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  assert.ok(x1 > x0 + 35, 'touch run');
  const runFrames = new Set(runSamples.map((s) => s.frame));
  const runKeys = new Set(runSamples.map((s) => s.key));
  const runHashes = new Set(runSamples.map((s) => s.hash));
  assert.ok(
    runSamples.some((s) => s.anim === 'run'),
    'hero enters run anim while touch-running',
  );
  assert.ok(runFrames.size >= 2, `hero sprite animates while running (frames ${[...runFrames]})`);
  assert.ok(runKeys.size >= 2, `hero run frame key changes (${[...runKeys]})`);
  assert.ok(runHashes.size >= 2, 'hero region pixels change across successive run frames');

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

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(200);
  await assertAlivePlay(page, assert, 'opening');
  const stand = await page.evaluate(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    return {
      standH: st.heroStandH,
      headY: st.heroHeadY,
      footY: st.heroFootY,
      feet: st.y + st.h,
      frame: st.heroFrame,
    };
  });
  assert.ok(stand.standH >= 128, `hero standing height stays large (${stand.standH})`);
  assert.ok(stand.headY >= 2, `hero head stays on screen (headY=${stand.headY})`);
  assert.ok(Math.abs(stand.footY - stand.feet) <= 3, `hero feet planted (foot=${stand.footY}, feet=${stand.feet})`);
  const runFeet = [];
  for (let i = 0; i < 4; i++) {
    runFeet.push(
      await page.evaluate((index) => {
        window.__GHOSTLINE_RUNNER__.harnessRunFrame(index);
        const st = window.__GHOSTLINE_RUNNER__.getState();
        return { key: st.heroFrame, footY: st.heroFootY, standH: st.heroStandH, headY: st.heroHeadY };
      }, i),
    );
  }
  const footYs = runFeet.map((f) => f.footY);
  assert.ok(
    Math.max(...footYs) - Math.min(...footYs) <= 3,
    `run frames share a foot baseline (${runFeet.map((f) => `${f.key}:${f.footY.toFixed(1)}`).join(', ')})`,
  );
  assert.ok(
    runFeet.every((f) => f.headY >= 2),
    'run frames stay fully on screen',
  );
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(80);
  await shotStage(page, 'ghostline-runner-opening-844.png');

  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await tapRect(page, await page.locator('#btn-jump').boundingBox());
  await page.waitForFunction(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    return st.heroFrame === 'hero-rise' || st.heroFrame === 'hero-takeoff';
  }, { timeout: 2000 });
  await shotStage(page, 'ghostline-runner-jump-844.png');
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(false);
  });
  const stripFrames = [];
  for (let i = 0; i < 5; i++) {
    await runPadTouch(page, runPad, 0.82, 'touchstart', 30 + i);
    await page.waitForTimeout(110);
    const sample = await page.evaluate(() => {
      const st = window.__GHOSTLINE_RUNNER__.getState();
      return { frame: st.animFrame, key: st.heroFrame };
    });
    stripFrames.push(sample);
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
    await shotStage(page, `ghostline-runner-run-f${i}.png`);
    await assertAlivePlay(page, assert, `run-f${i}`);
    await runPadTouch(page, runPad, 0.5, 'touchend', 30 + i);
    await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  }
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('opening');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(false);
  });
  await runPadTouch(page, runPad, 0.82, 'touchstart', 40);
  await page.waitForTimeout(220);
  await shotStage(page, 'ghostline-runner-run-844.png');
  await runPadTouch(page, runPad, 0.5, 'touchend', 40);
  assert.ok(
    new Set(stripFrames.map((s) => s.key)).size >= 2,
    `run strip shows changing hero frames (${stripFrames.map((s) => s.key).join(',')})`,
  );
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('climb');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(200);
  await assertAlivePlay(page, assert, 'climb');
  await shotStage(page, 'ghostline-runner-climb-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('recorder');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(200);
  await assertAlivePlay(page, assert, 'recorder');
  await shotStage(page, 'ghostline-runner-recorder-844.png');

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessPose('lift');
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(200);
  await assertAlivePlay(page, assert, 'lift');
  await shotStage(page, 'ghostline-runner-lift-844.png');

  const copy = await page.evaluate(() => document.body.innerText);
  assert.ok(!/dash/i.test(copy), 'no dash copy');
  assert.ok(/RUN/.test(copy) && /JUMP/.test(copy) && /FIRE/.test(copy) && /SLOW/.test(copy), 'control labels');

  void screenshot;
}
