/**
 * GHOSTLINE Level 1 — per-game smoke (discovered by tests/run.mjs).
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

async function touchSession(page) {
  return page.context().newCDPSession(page);
}

async function touchStart(cdp, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id })),
  });
}

async function touchEnd(cdp, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id })),
  });
}

async function touchEndAll(cdp) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}

function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function shotStage(page, name) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.locator('#stage').screenshot({
    path: join(ARTIFACTS, name),
    animations: 'disabled',
  });
}

async function cropCourier(page) {
  return page.evaluate(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scaleX = canvas.width / 844;
    const scaleY = canvas.height / 316;
    const cx = st.x + 26 - st.cameraX;
    const footY = st.y + st.h;
    const x0 = Math.max(0, Math.round((cx - 70) * scaleX));
    const y0 = Math.max(0, Math.round((footY - 130) * scaleY));
    const w = Math.min(canvas.width - x0, Math.round(150 * scaleX));
    const h = Math.min(canvas.height - y0, Math.round(140 * scaleY));
    const crop = document.createElement('canvas');
    crop.width = w;
    crop.height = h;
    crop.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
    return { frame: st.heroFrame, url: crop.toDataURL('image/png') };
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

  const liftSprite = await page.evaluate(async () => {
    const img = new Image();
    img.src = 'assets/lift.png';
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const opaque = (x, y) => data[(y * width + x) * 4 + 3] > 32;
    const seen = new Uint8Array(width * height);
    const components = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (seen[i] || !opaque(x, y)) continue;
        let count = 0;
        const stack = [i];
        seen[i] = 1;
        while (stack.length) {
          const cur = stack.pop();
          count++;
          const cx = cur % width;
          const cy = (cur / width) | 0;
          for (const [nx, ny] of [
            [cx - 1, cy],
            [cx + 1, cy],
            [cx, cy - 1],
            [cx, cy + 1],
          ]) {
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const ni = ny * width + nx;
            if (seen[ni] || !opaque(nx, ny)) continue;
            seen[ni] = 1;
            stack.push(ni);
          }
        }
        components.push(count);
      }
    }
    components.sort((a, b) => b - a);
    const main = components[0] || 0;
    const stray = components.slice(1).reduce((s, n) => s + n, 0);
    let minX = width;
    let maxX = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!opaque(x, y)) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    const mid = (minX + maxX) / 2;
    let left = 0;
    let right = 0;
    let frameLeft = 0;
    let frameRight = 0;
    for (let y = 0; y < height; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!opaque(x, y)) continue;
        const o = (y * width + x) * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const frame =
          (Math.abs(r - g) < 28 && Math.abs(g - b) < 36 && r > 25 && r < 160) ||
          (r < 22 && g < 32 && b < 50);
        if (x < mid) {
          left++;
          if (frame) frameLeft++;
        } else {
          right++;
          if (frame) frameRight++;
        }
      }
    }
    return { width, height, components: components.length, main, stray, left, right, frameLeft, frameRight };
  });
  assert.ok(liftSprite.main > 1000, `lift doorway opaque pixels (${liftSprite.main})`);
  assert.equal(liftSprite.stray, 0, `lift stray fragments (${liftSprite.stray} px in ${liftSprite.components} components)`);
  const halfMin = Math.min(liftSprite.left, liftSprite.right);
  const halfMax = Math.max(liftSprite.left, liftSprite.right);
  assert.ok(
    liftSprite.left > 0 && liftSprite.right > 0 && halfMin / halfMax >= 0.72,
    `lift missing a half (left ${liftSprite.left}, right ${liftSprite.right})`,
  );
  const frameMin = Math.min(liftSprite.frameLeft, liftSprite.frameRight);
  const frameMax = Math.max(liftSprite.frameLeft, liftSprite.frameRight);
  assert.ok(
    liftSprite.frameLeft > 0 && liftSprite.frameRight > 0 && frameMin / frameMax >= 0.72,
    `lift frame missing a half (left ${liftSprite.frameLeft}, right ${liftSprite.frameRight})`,
  );

  const courierIntegrity = await page.evaluate(async () => {
    const names = [
      'idle', 'idle-b', 'run-0', 'run-1', 'run-2', 'run-3', 'run-4', 'run-5', 'run-6', 'run-7',
      'crouch', 'jump', 'fall', 'land', 'fire', 'fire-recoil',
    ];
    const brokenNames = ['jump', 'fall', 'run-2', 'run-6', 'crouch', 'land'];
    const load = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(src));
        img.src = src;
      });
    const analyze = (img) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const opaque = (x, y) =>
        x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 20;
      const seen = new Uint8Array(width * height);
      const components = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          if (seen[i] || !opaque(x, y)) continue;
          let count = 0;
          const stack = [i];
          seen[i] = 1;
          while (stack.length) {
            const cur = stack.pop();
            count++;
            const cx = cur % width;
            const cy = (cur / width) | 0;
            for (const [nx, ny] of [
              [cx - 1, cy],
              [cx + 1, cy],
              [cx, cy - 1],
              [cx, cy + 1],
            ]) {
              if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
              const ni = ny * width + nx;
              if (seen[ni] || !opaque(nx, ny)) continue;
              seen[ni] = 1;
              stack.push(ni);
            }
          }
          components.push(count);
        }
      }
      components.sort((a, b) => b - a);
      const significant = components.filter((n) => n > 20);
      let spikes = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (!opaque(x, y)) continue;
          const border =
            !opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1);
          if (!border) continue;
          let neighbors = 0;
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              if (opaque(x + dx, y + dy)) neighbors++;
            }
          }
          if (neighbors <= 12) spikes++;
        }
      }
      return {
        components: components.length,
        significant: significant.length,
        main: components[0] || 0,
        spikes,
      };
    };
    const frames = {};
    for (const name of names) frames[name] = analyze(await load(`assets/hero-${name}.png`));
    const broken = {};
    for (const name of brokenNames) broken[name] = analyze(await load(`fixtures/c43/hero-${name}.png`));
    return { frames, broken };
  });
  for (const [name, info] of Object.entries(courierIntegrity.frames)) {
    assert.equal(
      info.significant,
      1,
      `courier ${name} has one significant opaque component (${info.significant} of ${info.components})`,
    );
    assert.equal(info.spikes, 0, `courier ${name} outline spikes (${info.spikes})`);
    assert.ok(info.main > 1000, `courier ${name} opaque body (${info.main})`);
  }
  for (const [name, info] of Object.entries(courierIntegrity.broken)) {
    const failed = info.significant !== 1 || info.spikes > 0;
    assert.ok(
      failed,
      `43c19b3 ${name} fails the fragment or spike check (significant ${info.significant}, spikes ${info.spikes})`,
    );
  }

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
  const rewindCdp = await touchSession(page);
  const rewindRun = { x: runPad.x + runPad.width * 0.85, y: runPad.y + runPad.height / 2, id: 7 };
  await touchStart(rewindCdp, [rewindRun]);
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().rewinding, null, { timeout: 8000 });
  await touchEnd(rewindCdp, [rewindRun]);
  await page.waitForFunction(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    return st.rewinding && (st.rewindAfterimages?.length || 0) >= 3;
  }, null, { timeout: 2000 });
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const liveRewind = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  assert.ok(liveRewind.rewindsLeft < rewBefore || liveRewind.rewinding, 'rewind triggered during real touch play');
  assert.ok(liveRewind.rewinding, 'rewind screenshot is captured during the live rewind');
  const copies = liveRewind.rewindAfterimages || [];
  assert.ok(copies.length >= 3 && copies.length <= 4, `live rewind draws 3 or 4 afterimages (${copies.length})`);
  for (let i = 1; i < copies.length; i++) {
    const ax = copies[i].wx ?? copies[i].sx;
    const bx = copies[i - 1].wx ?? copies[i - 1].sx;
    const ay = copies[i].wy ?? copies[i].footY ?? copies[i].sy;
    const by = copies[i - 1].wy ?? copies[i - 1].footY ?? copies[i - 1].sy;
    const dist = Math.hypot(ax - bx, ay - by);
    assert.ok(dist >= 35, `live rewind afterimages stay apart (${dist.toFixed(1)} px)`);
  }
  await shotStage(page, 'ghostline-runner-rewind-844.png');
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await rewindCdp.detach();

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

  const heroLegs = await page.evaluate(async () => {
    const img = new Image();
    img.src = 'assets/hero.png';
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const opaque = (x, y) => data[(y * width + x) * 4 + 3] > 24;
    let bottomPad = 0;
    for (let y = height - 1; y >= 0; y--) {
      let any = false;
      for (let x = 0; x < width; x++) if (opaque(x, y)) any = true;
      if (any) break;
      bottomPad++;
    }
    const kneeY = Math.floor(height * 0.78);
    const shinY = Math.floor(height * 0.88);
    const bootY = height - 2;
    const span = (y) => {
      let min = width;
      let max = -1;
      let n = 0;
      for (let x = 0; x < width; x++) {
        if (!opaque(x, y)) continue;
        n++;
        if (x < min) min = x;
        if (x > max) max = x;
      }
      return { n, min, max };
    };
    const knees = span(kneeY);
    const shins = span(shinY);
    const boots = span(bootY);
    let gap = 0;
    for (let x = knees.min; x <= knees.max; x++) if (!opaque(x, kneeY)) gap++;
    return { width, height, bottomPad, knees, shins, boots, gap, sole: span(height - 1) };
  });
  assert.equal(heroLegs.bottomPad, 0, `hero sole pad (${heroLegs.bottomPad})`);
  assert.ok(heroLegs.height >= 190, `hero full-body height (${heroLegs.height})`);
  assert.ok(heroLegs.knees.n >= 28, `hero knees (${heroLegs.knees.n})`);
  assert.ok(heroLegs.shins.n >= 28, `hero shins (${heroLegs.shins.n})`);
  assert.ok(heroLegs.boots.n >= 24, `hero boots (${heroLegs.boots.n})`);
  assert.ok(heroLegs.sole.n >= 16, `hero soles on last row (${heroLegs.sole.n})`);
  assert.ok(heroLegs.gap >= 8, `hero legs separated at the knee (${heroLegs.gap})`);

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(140, 256);
    window.__GHOSTLINE_RUNNER__.harnessFreeze(true);
  });
  await page.waitForTimeout(80);
  const planted = await page.evaluate(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scaleX = canvas.width / 844;
    const scaleY = canvas.height / 316;
    const footY = st.y + st.h;
    const cx = st.x + 26 - st.cameraX;
    const sample = (lx, ly) => {
      const x = Math.max(0, Math.min(canvas.width - 1, Math.round(lx * scaleX)));
      const y = Math.max(0, Math.min(canvas.height - 1, Math.round(ly * scaleY)));
      const d = ctx.getImageData(x, y, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2] };
    };
    const skyish = (p) => p.b > p.r + 18 && p.b > 48 && p.r < 45;
    let lowestBoot = -1;
    let bootPixels = 0;
    for (let ly = Math.floor(footY - 16); ly <= Math.floor(footY + 1); ly++) {
      for (let lx = Math.floor(cx - 28); lx <= Math.floor(cx + 28); lx++) {
        const p = sample(lx, ly);
        if (skyish(p)) continue;
        const boot = p.r < 80 && p.g < 90 && p.b < 110;
        if (!boot) continue;
        bootPixels++;
        if (ly > lowestBoot) lowestBoot = ly;
      }
    }
    const gap = footY - lowestBoot;
    return { lowestBoot, bootPixels, gap, footY, cameraX: st.cameraX, x: st.x, y: st.y };
  });
  assert.ok(planted.bootPixels >= 8, `drawn boots visible (${planted.bootPixels})`);
  assert.ok(planted.gap >= -1 && planted.gap <= 3, `boots stand on the platform (gap ${planted.gap}, foot ${planted.footY}, boot ${planted.lowestBoot})`);

  const stripPixels = [];
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(140, 256);
  });
  const runBox = await page.locator('#run-pad').boundingBox();
  const cdp = await touchSession(page);
  const runRight = { x: runBox.x + runBox.width * 0.85, y: runBox.y + runBox.height / 2, id: 1 };
  await touchStart(cdp, [runRight]);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(90);
    const sample = await page.evaluate(() => {
      const st = window.__GHOSTLINE_RUNNER__.getState();
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const scaleX = canvas.width / 844;
      const scaleY = canvas.height / 316;
      const footY = st.y + st.h;
      const cx = st.x + 26 - st.cameraX;
      const x0 = Math.round((cx - 40) * scaleX);
      const y0 = Math.round((footY - 108) * scaleY);
      const w = Math.round(80 * scaleX);
      const h = Math.round(108 * scaleY);
      const data = ctx.getImageData(Math.max(0, x0), Math.max(0, y0), w, h).data;
      const leg = [];
      const yLeg = Math.floor(h * 0.62);
      for (let y = yLeg; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          const o = (y * w + x) * 4;
          leg.push(data[o], data[o + 1], data[o + 2]);
        }
      }
      return { frame: st.heroFrame, leg, x: st.x };
    });
    stripPixels.push(sample);
  }
  await touchEnd(cdp, [runRight]);
  const frameKeys = new Set(stripPixels.map((s) => s.frame));
  assert.ok(frameKeys.size >= 3, `run strip used distinct frames (${[...frameKeys].join(',')})`);
  let changedPairs = 0;
  for (let i = 1; i < stripPixels.length; i++) {
    const a = stripPixels[i - 1].leg;
    const b = stripPixels[i].leg;
    const n = Math.min(a.length, b.length);
    let diff = 0;
    for (let k = 0; k < n; k++) diff += Math.abs(a[k] - b[k]);
    if (diff / n > 6) changedPairs++;
  }
  assert.ok(changedPairs >= 3, `drawn hero legs changed across run frames (${changedPairs} pairs)`);

  // Dense real-touch run: eeb4764 only had run-0..3, and consecutive arm regions
  // of those shuffling frames differed by 0.0. Thresholds sit above that.
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(140, 256);
  });
  const dense = [];
  const gameplayCrops = [];
  let runShot = false;
  await touchStart(cdp, [runRight]);
  for (let i = 0; i < 28; i++) {
    await page.waitForTimeout(45);
    const sample = await page.evaluate(() => {
      const st = window.__GHOSTLINE_RUNNER__.getState();
      return { frame: st.heroFrame, x: st.x, onGround: st.onGround };
    });
    dense.push(sample);
    if (i % 4 === 0) {
      await shotStage(page, `ghostline-runner-dense-run-${i}.png`);
      gameplayCrops.push(await cropCourier(page));
    }
    if (!runShot && /^run-\d$/.test(sample.frame)) {
      await shotStage(page, 'ghostline-runner-run-844.png');
      runShot = true;
    }
  }
  await touchEnd(cdp, [runRight]);
  const runKeys = [...new Set(dense.map((s) => s.frame).filter((k) => /^run-\d$/.test(k)))];
  assert.ok(runKeys.length >= 6, `run cycle used at least 6 frames (${runKeys.join(',')})`);
  assert.ok(dense[dense.length - 1].x > dense[0].x + 40, 'dense run hold moved the courier');
  assert.ok(runShot, 'captured an in-game run frame');

  const frameDiffs = await page.evaluate(async (keys) => {
    const load = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(src));
        img.src = src;
      });
    const sprites = {};
    for (let i = 0; i < 8; i++) sprites[`run-${i}`] = await load(`assets/hero-run-${i}.png`);
    void keys;
    const region = (img, y0, y1) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const ya = Math.floor(height * y0);
      const yb = Math.floor(height * y1);
      return { data, width, height, ya, yb };
    };
    const meanDiff = (a, b, y0, y1) => {
      const ra = region(a, y0, y1);
      const rb = region(b, y0, y1);
      const w = Math.min(ra.width, rb.width);
      let diff = 0;
      let n = 0;
      for (let y = ra.ya; y < ra.yb; y++) {
        for (let x = 0; x < w; x++) {
          const oa = (y * ra.width + x) * 4;
          const ob = (y * rb.width + x) * 4;
          const opaque = ra.data[oa + 3] > 20 || rb.data[ob + 3] > 20;
          if (!opaque) continue;
          diff += Math.abs(ra.data[oa] - rb.data[ob]);
          diff += Math.abs(ra.data[oa + 1] - rb.data[ob + 1]);
          diff += Math.abs(ra.data[oa + 2] - rb.data[ob + 2]);
          diff += Math.abs(ra.data[oa + 3] - rb.data[ob + 3]);
          n += 4;
        }
      }
      return n ? diff / n : 0;
    };
    const pairs = [];
    for (let i = 0; i < 8; i++) {
      const a = `run-${i}`;
      const b = `run-${(i + 1) % 8}`;
      pairs.push({
        a,
        b,
        leg: meanDiff(sprites[a], sprites[b], 0.55, 1),
        arm: meanDiff(sprites[a], sprites[b], 0.28, 0.55),
      });
    }
    const silhouette = (img) => {
      const canvas = document.createElement('canvas');
      canvas.width = 340;
      canvas.height = 210;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, Math.floor((340 - img.width) / 2), 210 - img.height);
      const data = ctx.getImageData(0, 0, 340, 210).data;
      const mask = [];
      for (let i = 3; i < data.length; i += 4) mask.push(data[i] > 20 ? 1 : 0);
      return mask;
    };
    const idle = await load('assets/hero-idle.png');
    const idleB = await load('assets/hero-idle-b.png');
    const jump = await load('assets/hero-jump.png');
    const fall = await load('assets/hero-fall.png');
    const idleMask = silhouette(idle);
    const differ = (mask) => {
      let n = 0;
      for (let i = 0; i < idleMask.length; i++) if (idleMask[i] !== mask[i]) n++;
      return n;
    };
    return {
      pairs,
      jumpSilhouette: differ(silhouette(jump)),
      fallSilhouette: differ(silhouette(fall)),
      idleBreath: differ(silhouette(idleB)),
    };
  }, runKeys);
  // eeb4764 shuffle, measured on opaque pixels: leg diffs peaked at 30.14 and arm diffs were 0.0.
  // These floors sit above that shuffle. Jump/fall silhouette floors sit above the
  // old frames too (jump 3242, fall 1923 against idle).
  const weakLegs = frameDiffs.pairs.filter((p) => p.leg <= 40);
  const weakArms = frameDiffs.pairs.filter((p) => p.arm <= 20);
  assert.equal(
    weakArms.length,
    0,
    `consecutive run arms differ above the eeb4764 shuffle (${frameDiffs.pairs.map((p) => p.arm.toFixed(1)).join(',')})`,
  );
  assert.equal(
    weakLegs.length,
    0,
    `consecutive run legs differ (${frameDiffs.pairs.map((p) => p.leg.toFixed(1)).join(',')})`,
  );
  assert.ok(frameDiffs.jumpSilhouette > 4000, `jump silhouette differs from idle (${frameDiffs.jumpSilhouette})`);
  assert.ok(frameDiffs.fallSilhouette > 4000, `fall silhouette differs from idle (${frameDiffs.fallSilhouette})`);
  // eeb4764 idle-b silhouette differed from idle by 278 px.
  assert.ok(frameDiffs.idleBreath > 600, `idle breath changes the silhouette (${frameDiffs.idleBreath})`);

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(160, 256);
  });
  const idleSil = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame);
  const jumpBox = await page.locator('#btn-jump').boundingBox();
  const jumpPt = { ...centerOf(jumpBox), id: 11 };
  await touchStart(cdp, [jumpPt]);
  await touchEnd(cdp, [jumpPt]);
  await page.waitForFunction(() => {
    const f = window.__GHOSTLINE_RUNNER__.getState().heroFrame;
    return f === 'crouch' || f === 'jump';
  }, { timeout: 1500 });
  const riseFrame = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame);
  await shotStage(page, 'ghostline-runner-jump-rise-844.png');
  gameplayCrops.push(await cropCourier(page));
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame === 'fall', { timeout: 2000 });
  await shotStage(page, 'ghostline-runner-jump-fall-844.png');
  gameplayCrops.push(await cropCourier(page));
  const fallFrame = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame);
  assert.ok(riseFrame === 'crouch' || riseFrame === 'jump', `jump rise frame (${riseFrame}, idle was ${idleSil})`);
  assert.equal(fallFrame, 'fall', 'jump fall frame');
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame === 'land', { timeout: 2000 });
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  const landFrame = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame);
  assert.equal(landFrame, 'land', 'jump land frame');
  await shotStage(page, 'ghostline-runner-jump-land-844.png');
  gameplayCrops.push(await cropCourier(page));
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().onGround, { timeout: 2000 });

  const sheetUrl = await page.evaluate(async () => {
    const names = [
      'idle', 'idle-b', 'run-0', 'run-1', 'run-2', 'run-3', 'run-4', 'run-5', 'run-6', 'run-7',
      'crouch', 'jump', 'fall', 'land', 'fire', 'fire-recoil',
    ];
    const imgs = [];
    for (const name of names) {
      const img = new Image();
      img.src = `assets/hero-${name}.png`;
      await img.decode();
      imgs.push(img);
    }
    const cellW = 340;
    const cellH = 210;
    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = names.length * cellW * scale;
    canvas.height = cellH * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    imgs.forEach((img, i) => {
      const dx = i * cellW * scale + Math.floor((cellW - img.width) * scale / 2);
      ctx.drawImage(img, dx, 0, img.width * scale, img.height * scale);
    });
    return canvas.toDataURL('image/png');
  });
  await writeFile(join(ARTIFACTS, 'ghostline-runner-frame-sheet.png'), Buffer.from(sheetUrl.split(',')[1], 'base64'));

  const runStripUrl = await page.evaluate(async () => {
    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = 8 * 340 * scale;
    canvas.height = 210 * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 8; i++) {
      const img = new Image();
      img.src = `assets/hero-run-${i}.png`;
      await img.decode();
      const dx = i * 340 * scale + Math.floor((340 - img.width) * scale / 2);
      ctx.drawImage(img, dx, 0, img.width * scale, img.height * scale);
    }
    return canvas.toDataURL('image/png');
  });
  await writeFile(join(ARTIFACTS, 'ghostline-runner-run-cycle.png'), Buffer.from(runStripUrl.split(',')[1], 'base64'));

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(150, 256);
  });
  const slowBox = await page.locator('#btn-slow').boundingBox();
  const slowPt = { ...centerOf(slowBox), id: 2 };
  const runHold = { x: runBox.x + runBox.width * 0.85, y: runBox.y + runBox.height / 2, id: 3 };
  const x0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  await touchStart(cdp, [runHold]);
  await page.waitForTimeout(280);
  const x1 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  await touchEnd(cdp, [runHold]);
  const fastDx = x1 - x0;
  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStand(150, 256);
  });
  await touchStart(cdp, [runHold]);
  await touchStart(cdp, [slowPt]);
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().slowActive, { timeout: 2000 });
  const slowX0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().x);
  const t0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().timeLeft);
  await page.waitForTimeout(280);
  const slowState = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  await touchEnd(cdp, [slowPt]);
  await touchEnd(cdp, [runHold]);
  const slowDx = slowState.x - slowX0;
  assert.ok(slowState.slowActive, 'slow stays active while the slow button is touched');
  assert.ok(fastDx > 20, `run pad moved the hero (${fastDx})`);
  assert.ok(slowDx < fastDx * 0.55, `world slows under a held slow touch (${slowDx} vs ${fastDx})`);
  assert.ok(t0 - slowState.timeLeft < 0.2, `slow touch drains the timer slowly (${t0 - slowState.timeLeft})`);

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(160, 256);
  });
  await page.waitForTimeout(80);
  const idleArm = await page.evaluate(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scaleX = canvas.width / 844;
    const scaleY = canvas.height / 316;
    const footY = st.y + st.h;
    const cx = st.x + st.h * 0 + 26 - st.cameraX;
    const x0 = Math.round((cx + 8) * scaleX);
    const y0 = Math.round((footY - 92) * scaleY);
    const w = Math.round(62 * scaleX);
    const h = Math.round(48 * scaleY);
    return Array.from(ctx.getImageData(x0, y0, w, h).data);
  });
  const fireShotBox = await page.locator('#btn-fire').boundingBox();
  const fireCdp = await touchSession(page);
  const fireTouch = { ...centerOf(fireShotBox), id: 8 };
  await touchStart(fireCdp, [fireTouch]);
  await touchEnd(fireCdp, [fireTouch]);
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame === 'fire', null, { timeout: 1500 });
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  const fireArm = await page.evaluate(() => {
    const st = window.__GHOSTLINE_RUNNER__.getState();
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scaleX = canvas.width / 844;
    const scaleY = canvas.height / 316;
    const footY = st.y + st.h;
    const cx = st.x + 26 - st.cameraX;
    const x0 = Math.round((cx + 8) * scaleX);
    const y0 = Math.round((footY - 92) * scaleY);
    const w = Math.round(62 * scaleX);
    const h = Math.round(48 * scaleY);
    const shot = window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0];
    return {
      frame: st.heroFrame,
      pixels: Array.from(ctx.getImageData(x0, y0, w, h).data),
      shotX: shot?.x,
      heroX: st.x,
    };
  });
  assert.equal(fireArm.frame, 'fire', 'real FIRE touch draws the firing frame');
  let armDiff = 0;
  const armN = Math.min(idleArm.length, fireArm.pixels.length);
  for (let i = 0; i < armN; i += 4) {
    armDiff += Math.abs(idleArm[i] - fireArm.pixels[i]);
    armDiff += Math.abs(idleArm[i + 1] - fireArm.pixels[i + 1]);
    armDiff += Math.abs(idleArm[i + 2] - fireArm.pixels[i + 2]);
  }
  assert.ok(armDiff / (armN / 4) > 12, `firing pose differs from idle in the arm area (${(armDiff / (armN / 4)).toFixed(1)})`);
  assert.ok(fireArm.shotX > fireArm.heroX + 40, `shot leaves from the extended hand (${fireArm.shotX} vs hero ${fireArm.heroX})`);
  await shotStage(page, 'ghostline-runner-fire-844.png');
  gameplayCrops.push(await cropCourier(page));
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().heroFrame === 'fire-recoil', { timeout: 1500 });
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(true));
  await shotStage(page, 'ghostline-runner-fire-recoil-844.png');
  gameplayCrops.push(await cropCourier(page));
  await page.evaluate(() => window.__GHOSTLINE_RUNNER__.harnessFreeze(false));
  await fireCdp.detach();

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(160, 256);
  });
  const fireBox = await page.locator('#btn-fire').boundingBox();
  await page.touchscreen.tap(fireBox.x + fireBox.width / 2, fireBox.y + fireBox.height / 2);
  await page.waitForTimeout(70);
  const flying = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]);
  assert.ok(flying && !flying.hanging, 'shot is in flight before slow');
  await touchStart(cdp, [slowPt]);
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().slowActive, { timeout: 2000 });
  await page.waitForTimeout(40);
  const hung0 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]);
  await page.waitForTimeout(300);
  const hung1 = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]);
  assert.ok(hung0 && hung1, 'in-flight shot still present while slow is held');
  assert.ok(hung1.hanging || Math.abs(hung1.vx) < 30, 'in-flight shot hangs while slow is held');
  assert.ok(Math.abs(hung1.x - hung0.x) < 8, `in-flight shot nearly stops (${hung0.x} -> ${hung1.x})`);
  await touchEnd(cdp, [slowPt]);
  await page.waitForTimeout(180);
  const resumed = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]);
  assert.ok(resumed && resumed.x > hung1.x + 24, `shot flies on after slow release (${hung1.x} -> ${resumed?.x})`);

  await page.evaluate(() => {
    window.__GHOSTLINE_RUNNER__.harnessStart();
    window.__GHOSTLINE_RUNNER__.harnessClearEnemies();
    window.__GHOSTLINE_RUNNER__.harnessStand(160, 256);
  });
  await touchStart(cdp, [slowPt]);
  await page.waitForFunction(() => window.__GHOSTLINE_RUNNER__.getState().slowActive, { timeout: 2000 });
  const firePt = { ...centerOf(fireBox), id: 4 };
  try {
    await touchStart(cdp, [slowPt, firePt]);
    await touchEnd(cdp, [firePt]);
  } catch (err) {
    throw new Error(`slow+fire touch failed: ${err.message}`);
  }
  await page.waitForTimeout(180);
  const heldShot = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState().bulletPositions[0]);
  assert.ok(heldShot?.hanging, 'shot fired during slow hangs');
  const heldX = heldShot.x;
  try {
    await touchEnd(cdp, [slowPt]);
  } catch (err) {
    throw new Error(`slow release touch failed: ${err.message}`);
  }
  await page.waitForFunction(() => !window.__GHOSTLINE_RUNNER__.getState().slowActive, { timeout: 2000 });
  await page.waitForTimeout(220);
  const released = await page.evaluate(() => window.__GHOSTLINE_RUNNER__.getState());
  const releasedShot = released.bulletPositions[0];
  assert.ok(
    releasedShot && releasedShot.x > heldX + 24,
    `shot fired during slow flies after release (slow ${released.slowActive}, ${heldX} -> ${releasedShot?.x}, hanging ${releasedShot?.hanging})`,
  );
  await cdp.detach();

  const copy = await page.evaluate(() => document.body.innerText);
  assert.ok(/JUMP/.test(copy) && /FIRE/.test(copy) && /SLOW/.test(copy) && /REC/.test(copy), 'control labels');
  assert.ok(!/dash/i.test(copy), 'no dash copy');

  const gameplayUrl = await page.evaluate(async (crops) => {
    const imgs = [];
    for (const crop of crops) {
      const img = new Image();
      img.src = crop.url;
      await img.decode();
      imgs.push(img);
    }
    const cellW = 150;
    const cellH = 140;
    const canvas = document.createElement('canvas');
    canvas.width = imgs.length * cellW;
    canvas.height = cellH + 16;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#d7e6ff';
    ctx.font = '11px sans-serif';
    imgs.forEach((img, i) => {
      ctx.drawImage(img, i * cellW, 0, cellW, cellH);
      ctx.fillText(crops[i].frame, i * cellW + 4, cellH + 12);
    });
    return canvas.toDataURL('image/png');
  }, gameplayCrops);
  await writeFile(join(ARTIFACTS, 'ghostline-runner-gameplay-strip.png'), Buffer.from(gameplayUrl.split(',')[1], 'base64'));
}