/**
 * GHOSTLINE 3D: OVERDRIVE — desktop + mobile touch smoke.
 */

const GUIDE_STEP1 =
  'Pull back anywhere to aim in slow-mo, release to dash. Release inside the ring to cancel.';
const GUIDE_STEP2 =
  'Dash through a red guard to slash them, or loop your wire around enemies to snap-kill them.';

function attachIssueCollector(page, baseOrigin) {
  const issues = [];

  function isLocal(url) {
    try {
      return new URL(url).origin === baseOrigin;
    } catch {
      return false;
    }
  }

  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => issues.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (!isLocal(url)) return;
    const failure = req.failure();
    issues.push(`request failed: ${url} (${failure?.errorText || 'unknown'})`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (res.status() < 400 || !isLocal(url)) return;
    issues.push(`HTTP ${res.status()}: ${url}`);
  });

  return {
    issues,
    assertClean(label) {
      if (issues.length) {
        throw new Error(`${label}: ${issues.join('; ')}`);
      }
    },
  };
}

async function launchSectorOne(page, assert) {
  await page.locator('#ov-select').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#ov-select').click();
  await page.locator('[data-sector="skyline_helipad"]').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('[data-sector="skyline_helipad"]').click();

  await page.locator('#hud').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#webgl-canvas').waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator('#guide-banner').waitFor({ state: 'visible', timeout: 10_000 });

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

async function assertZoomAndMapScale(page, assert) {
  const meta = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      zoom: g?.sceneMgr?.zoom,
      width: g?.sector?.width,
      depth: g?.sector?.depth,
      zoomLabel: document.getElementById('zoom-val')?.textContent,
    };
  });
  assert.ok(meta.zoom >= 1.18, `default camera zoom should be zoomed out (got ${meta.zoom})`);
  assert.ok(meta.width > 32 && meta.depth > 24, `Sector 1 arena should be larger than 32x24 (got ${meta.width}x${meta.depth})`);
  assert.ok(
    meta.zoomLabel && meta.zoomLabel.includes('1.2'),
    `HUD zoom label should reflect default zoom (got ${meta.zoomLabel})`,
  );
}

async function dispatchSlingshotTouch(page, { startX, startY, endX, endY, touchId = 77 }) {
  await page.evaluate(
    ({ startX, startY, endX, endY, touchId }) => {
      const canvas = document.getElementById('webgl-canvas');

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

      const fireOn = (target, type, touches, changed) => {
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

      const t0 = makeTouch(touchId, startX, startY);
      fireOn(canvas, 'touchstart', [t0], [t0]);

      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const x = startX + (endX - startX) * k;
        const y = startY + (endY - startY) * k;
        const tm = makeTouch(touchId, x, y);
        fireOn(window, 'touchmove', [tm], [tm]);
      }
      const t1 = makeTouch(touchId, endX, endY);
      fireOn(window, 'touchend', [], [t1]);
    },
    { startX, startY, endX, endY, touchId },
  );
}

async function touchShortTap(page) {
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

    const t0 = makeTouch(55, cx, cy);
    fire(canvas, 'touchstart', [t0], [t0]);
    const t1 = makeTouch(55, cx + 8, cy + 6);
    fire(window, 'touchend', [], [t1]);
  });
}

async function touchCanvasCenter(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('webgl-canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      cx: rect.left + rect.width * 0.5,
      cy: rect.top + rect.height * 0.55,
    };
  });
}

async function mouseSlingshotDrag(page, assert, { endOffsetX = 0, endOffsetY = 0 }) {
  const canvas = page.locator('#webgl-canvas');
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 0, 'canvas bounding box');
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.55;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + endOffsetX, cy + endOffsetY, { steps: 10 });
  await page.mouse.up();
}

async function mouseShortTap(page) {
  const canvas = page.locator('#webgl-canvas');
  const box = await canvas.boundingBox();
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.55;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
}

async function assertRunnerUnchanged(page, assert, before, label) {
  await page.waitForTimeout(350);
  const after = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z, dashTime: g.player.dashTime };
  });
  const dist = Math.hypot(after.x - before.x, after.z - before.z);
  assert.ok(
    dist < 0.05 && after.dashTime <= 0,
    `${label}: short tap should not dash (Δ=${dist.toFixed(3)}, dashTime=${after.dashTime})`,
  );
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

async function assertSlingshotDirection(page, assert, before, { expectDeltaX, expectDeltaZ }, label) {
  await page.waitForTimeout(650);
  const after = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z };
  });
  const dx = after.x - before.x;
  const dz = after.z - before.z;
  if (expectDeltaX !== 0) {
    assert.ok(
      expectDeltaX * dx > 0.15,
      `${label}: expected world X ${expectDeltaX > 0 ? 'increase' : 'decrease'} (Δx=${dx.toFixed(2)})`,
    );
  }
  if (expectDeltaZ !== 0) {
    assert.ok(
      expectDeltaZ * dz > 0.15,
      `${label}: expected world Z ${expectDeltaZ > 0 ? 'increase' : 'decrease'} (Δz=${dz.toFixed(2)})`,
    );
  }
}

async function tapHudActions(page) {
  for (const id of ['#btn-echo', '#btn-parry', '#btn-emp', '#btn-cam-mode']) {
    const btn = page.locator(id);
    await btn.waitFor({ state: 'visible', timeout: 8000 });
    const box = await btn.boundingBox();
    if (box) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else {
      await btn.click({ force: true });
    }
    await page.waitForTimeout(280);
  }
}

export async function run({ page, url, assert, screenshot }) {
  const baseOrigin = new URL(url).origin;
  const mobileCollector = attachIssueCollector(page, baseOrigin);

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForTimeout(800);
  await screenshot('ghostline-title-mobile.png');

  const guideText0 = await page.locator('#guide-text').textContent().catch(() => '');

  const beforeShortTap = await launchSectorOne(page, assert);
  await assertZoomAndMapScale(page, assert);
  const guideText1 = (await page.locator('#guide-text').textContent())?.trim() || '';
  assert.ok(guideText1.includes('Pull back anywhere'), 'Guide step 1 on Sector 1 launch');
  assert.equal(guideText1, GUIDE_STEP1, 'Guide shows slingshot-only onboarding');

  await touchShortTap(page);
  await assertRunnerUnchanged(page, assert, beforeShortTap, 'mobile short tap');

  const { cx, cy } = await touchCanvasCenter(page);

  const refillDashes = () =>
    page.evaluate(() => {
      const g = window.__GHOSTLINE__;
      g.player.dashes = g.player.maxDashes;
    });

  const beforeDownPull = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z };
  });
  await dispatchSlingshotTouch(page, {
    startX: cx,
    startY: cy,
    endX: cx,
    endY: cy + 90,
    touchId: 81,
  });
  await assertSlingshotDirection(page, assert, beforeDownPull, { expectDeltaX: 0, expectDeltaZ: -1 }, 'pull DOWN launches UP');
  await refillDashes();
  await page.waitForTimeout(200);

  const beforeLeftPull = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z };
  });
  await dispatchSlingshotTouch(page, {
    startX: cx,
    startY: cy,
    endX: cx - 90,
    endY: cy,
    touchId: 82,
  });
  await assertSlingshotDirection(page, assert, beforeLeftPull, { expectDeltaX: 1, expectDeltaZ: 0 }, 'pull LEFT launches RIGHT');
  await refillDashes();
  await page.waitForTimeout(200);

  const beforeMobile = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z };
  });
  await dispatchSlingshotTouch(page, {
    startX: cx,
    startY: cy,
    endX: cx,
    endY: cy - 100,
    touchId: 83,
  });
  await assertRunnerMoved(page, assert, beforeMobile, 'mobile touch slingshot up-pull');

  await page.waitForTimeout(400);
  const guideText2 = (await page.locator('#guide-text').textContent())?.trim() || '';
  assert.ok(
    guideText2.includes('Dash through a red guard'),
    `Guide updates after first slingshot dash (got: ${guideText2.slice(0, 60)}…)`,
  );
  assert.equal(guideText2, GUIDE_STEP2);

  const guideBtn = page.locator('#btn-guide');
  await guideBtn.click();
  await page.waitForTimeout(150);
  assert.ok(await page.locator('#guide-banner').isHidden(), 'Guide banner hides when Guide is OFF');

  await guideBtn.click();
  await page.waitForTimeout(150);
  assert.ok(await page.locator('#guide-banner').isVisible(), 'Guide banner returns when Guide is ON');
  assert.equal((await page.locator('#guide-text').textContent())?.trim(), GUIDE_STEP2);

  const hazardCounts = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      barrels: g.props.filter((p) => p.type === 'plasma_barrel' && !p.destroyed).length,
      turrets: g.props.filter((p) => p.type === 'hack_turret' && !p.destroyed).length,
    };
  });
  assert.ok(hazardCounts.barrels >= 2, 'Sector 1 should spawn plasma_barrel props');
  assert.ok(hazardCounts.turrets >= 1, 'Sector 1 should spawn hack_turret props');

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const barrels = g.props.filter((p) => p.type === 'plasma_barrel' && !p.destroyed);
    if (barrels.length >= 2) {
      barrels[0].x = 0;
      barrels[0].z = 0;
      barrels[1].x = 2.5;
      barrels[1].z = 0;
      barrels[0].mesh.position.set(0, 0, 0);
      barrels[1].mesh.position.set(2.5, 0, 0);
      g.ignitePlasmaBarrel(barrels[0], 1, { playerHeroDash: true });
      for (let i = 0; i < 16; i++) g._updatePlasmaBarrelFuses(0.05);
    }
  });
  await page.waitForTimeout(200);
  const barrelsDestroyed = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return g.props.filter((p) => p.type === 'plasma_barrel' && p.destroyed).length;
  });
  assert.ok(barrelsDestroyed >= 2, 'plasma barrel detonation should chain-destroy nearby barrels');

  const turretHacked = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const t = g.props.find((p) => p.type === 'hack_turret' && !p.destroyed);
    if (!t) return false;
    g._hackTurret(t);
    return t.hacked === true;
  });
  assert.ok(turretHacked, 'hack_turret should flip friendly when hacked');

  const chronoBtn = page.locator('#btn-chrono');
  await chronoBtn.click();
  await page.waitForTimeout(120);
  let chronoToggle = await page.evaluate(() => window.__GHOSTLINE__.chronoTapToggle);
  assert.ok(chronoToggle, 'CHRONO tap-toggle should engage on mobile tap');
  await chronoBtn.click();
  await page.waitForTimeout(120);
  chronoToggle = await page.evaluate(() => window.__GHOSTLINE__.chronoTapToggle);
  assert.ok(!chronoToggle, 'CHRONO tap-toggle should disengage on second tap');

  await tapHudActions(page);

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    for (const e of g.enemies) {
      e.alive = false;
      e.rebootTimer = 0;
      e.mesh.visible = false;
    }
    g._checkSectorClear();
  });
  await page.locator('#overlay-backdrop').waitFor({ state: 'visible', timeout: 10_000 });
  assert.ok(await page.locator('#replay-overlay').isHidden(), 'sector clear must not auto-play replay overlay');
  await page.locator('#ov-watch-replay').waitFor({ state: 'visible', timeout: 8000 });
  const watchReplayLabel = await page.locator('#ov-watch-replay').textContent();
  assert.ok(watchReplayLabel?.includes('WATCH REPLAY'), 'Sector Complete should offer WATCH REPLAY');

  const parryLabel = await page.locator('#btn-parry-label').textContent();
  assert.ok(
    parryLabel && (parryLabel.includes('PARRY') || parryLabel.includes('COOL')),
    `PARRY HUD should update after tap (got: ${parryLabel})`,
  );

  await screenshot('ghostline-sector1-mobile.png');
  mobileCollector.assertClean('mobile viewport');

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);

  const desktopCollector = attachIssueCollector(page, baseOrigin);
  await screenshot('ghostline-title-desktop.png');

  const beforeDesktopTap = await launchSectorOne(page, assert);
  await mouseShortTap(page);
  await assertRunnerUnchanged(page, assert, beforeDesktopTap, 'desktop short click');

  const beforeDesktop = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return { x: g.player.x, z: g.player.z };
  });
  await mouseSlingshotDrag(page, assert, { endOffsetX: 0, endOffsetY: -120 });
  await assertRunnerMoved(page, assert, beforeDesktop, 'desktop mouse slingshot');

  const echoLabel = await page.locator('#btn-echo-label').textContent();
  assert.ok(echoLabel && echoLabel.length > 2, 'ECHO button label should render');
  await page.locator('#btn-parry').click();
  await page.waitForTimeout(200);
  const parryDesktopLabel = await page.locator('#btn-parry-label').textContent();
  assert.ok(parryDesktopLabel?.includes('PARRY'), 'Desktop PARRY tap activates HUD state');
  await page.locator('#btn-emp').click();
  await page.locator('#btn-web-mode').click();
  await page.waitForTimeout(400);
  await screenshot('ghostline-sector1-desktop.png');
  desktopCollector.assertClean('desktop viewport');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const fxCollector = attachIssueCollector(page, baseOrigin);
  await launchSectorOne(page, assert);

  assert.ok(await page.locator('#world-fx-layer').count() > 0, '#world-fx-layer should exist');

  const fxProbe = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const tickFx = () => g.worldFx.update(0.02, g.sceneMgr.camera, g.canvas, g.enemies);
    tickFx();
    const armored = g.enemies.find((e) => e.alive && e.maxHp > 1);
    if (!armored) return { ok: false, reason: 'no multi-hp enemy' };
    const pipBefore = document.querySelectorAll('.world-hp-pip').length;
    g._damageEnemy(armored, 1, false, 0x00f0ff, 'SLASH');
    tickFx();
    return {
      ok: true,
      id: armored.id,
      hp: armored.hp,
      maxHp: armored.maxHp,
      pipCount: document.querySelectorAll('.world-hp-pip').length,
      pipBefore,
      tagCount: document.querySelectorAll('.world-cause-tag').length,
      tagText: document.querySelector('.world-cause-tag')?.textContent || '',
    };
  });
  assert.ok(fxProbe.ok, fxProbe.reason || 'multi-HP enemy for FX probe');
  assert.ok(
    fxProbe.pipBefore >= fxProbe.maxHp,
    'multi-HP enemies should render visible HP pips',
  );
  assert.ok(fxProbe.tagCount >= 1, 'damaging enemy should spawn a cause tag');
  assert.ok(
    fxProbe.tagText === 'ARMOR -1' || fxProbe.tagText === 'SLASH',
    `expected combat tag (got: ${fxProbe.tagText})`,
  );

  await page.waitForTimeout(400);
  fxCollector.assertClean('world-fx combat tags');

  void guideText0;
}