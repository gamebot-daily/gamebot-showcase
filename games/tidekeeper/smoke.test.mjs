/**
 * Tidekeeper mobile-touch smoke: title PLAY + Heist from Missions drawer.
 */
export async function run({ page, url, assert, screenshot }) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  const play = page.locator('#playCampaign');
  await play.waitFor({ state: 'visible', timeout: 45_000 });
  assert.ok(await page.locator('#openMissions').isVisible(), 'MISSIONS button should show');
  assert.ok(await page.locator('#openDrydock').isVisible(), 'DRYDOCK button should show');

  const missions = page.locator('#openMissions');
  const mbox = await missions.boundingBox();
  assert.ok(mbox, '#openMissions should be visible');
  await page.touchscreen.tap(mbox.x + mbox.width / 2, mbox.y + mbox.height / 2);
  await page.locator('#missionDrawer').waitFor({ state: 'visible', timeout: 15_000 });
  await page.click('.missionTab[data-pane="paneHeist"]');
  const heist = page.locator('#heistMode');
  await heist.waitFor({ state: 'visible', timeout: 10_000 });
  const box = await heist.boundingBox();
  assert.ok(box, '#heistMode should be visible in missions');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

  await page.locator('#modeMenu').waitFor({ state: 'hidden', timeout: 20_000 });
  await page.locator('canvas#view').waitFor({ state: 'visible', timeout: 10_000 });

  const canvasBox = await page.locator('canvas#view').boundingBox();
  assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'game canvas should fill the viewport');

  await page.waitForTimeout(1500);

  const tips = page.locator('#tipsOverlay');
  if (await tips.isVisible()) {
    const sail = page.locator('#tipsPrimary');
    await sail.click({ timeout: 5000 });
    await tips.waitFor({ state: 'hidden', timeout: 10_000 });
  }

  const guideDefault = await page.evaluate(() => {
    const btn = document.getElementById('guideToggle');
    const coach = document.getElementById('guideCoach');
    return {
      guideOn: window.TK.guideOn(),
      pressed: btn && btn.getAttribute('aria-pressed'),
      coachVisible: coach && !coach.hidden,
    };
  });
  assert.ok(guideDefault.guideOn, 'guide should default ON for new players');
  assert.equal(guideDefault.pressed, 'true', 'guide toggle should show ON');

  const guideToggle = await page.evaluate(() => {
    window.TK.setGuide(false);
    const off = {
      guideOn: window.TK.guideOn(),
      pressed: document.getElementById('guideToggle')?.getAttribute('aria-pressed'),
      coachHidden: document.getElementById('guideCoach')?.hidden,
      arrowHidden: document.getElementById('guideArrow')?.hidden,
    };
    window.TK.setGuide(true);
    const on = {
      guideOn: window.TK.guideOn(),
      pressed: document.getElementById('guideToggle')?.getAttribute('aria-pressed'),
    };
    return { off, on };
  });
  assert.ok(!guideToggle.off.guideOn && guideToggle.off.coachHidden && guideToggle.off.arrowHidden, 'guide OFF hides coach and arrow');
  assert.ok(guideToggle.on.guideOn && guideToggle.on.pressed === 'true', 'guide should toggle back ON');

  const heistGuideEarly = await page.evaluate(() => {
    window.TK.setGuide(true);
    window.TK.primeGuideSteer();
    const obj = window.TK.guideObjective();
    const h = window.TK.heist();
    const coach = window.TK.guideCoach();
    return {
      blocking: h && h.blocking,
      vaultTaken: h && h.vaultTaken,
      objLabel: obj && obj.label,
      coach,
    };
  });
  assert.ok(heistGuideEarly.blocking, 'heist gate should start locked');
  assert.ok(!heistGuideEarly.vaultTaken, 'vault prize should start uncollected');
  assert.equal(heistGuideEarly.objLabel, 'crank', 'heist guide arrow should target crank/gate flow before side loot');
  assert.ok(
    /gate|crank/.test((heistGuideEarly.coach || '').toLowerCase()),
    'heist coach should mention opening the gate via crank',
  );

  const pickupFx = await page.evaluate(() => window.TK.pickupDemo());
  assert.ok(pickupFx.ok && pickupFx.floaters >= 1, 'pickup demo should spawn floating reward text');

  const beforeBoat = await page.evaluate(() => {
    const b = window.TK && window.TK.boat();
    return b ? { x: b.x, z: b.z } : null;
  });
  assert.ok(beforeBoat, 'TK.boat() should be available after Heist starts');

  const touchBase = {
    x: canvasBox.x + canvasBox.width * 0.35,
    y: canvasBox.y + canvasBox.height * 0.62,
  };
  const touchMoved = await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('canvas#view');
    if (!canvas) return { ok: false, reason: 'no-canvas' };
    const mkTouch = (clientX, clientY, id) =>
      new Touch({
        identifier: id,
        target: canvas,
        clientX,
        clientY,
        pageX: clientX,
        pageY: clientY,
        radiusX: 2.5,
        radiusY: 2.5,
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
    const id = 42;
    const t0 = mkTouch(x, y, id);
    fire('touchstart', [t0], [t0]);
    const joyOn = document.getElementById('joy')?.classList.contains('on');
    const t1 = mkTouch(x, y - 70, id);
    fire('touchmove', [t1], [t1]);
    return { ok: true, joyOn };
  }, touchBase);
  assert.ok(touchMoved.ok, touchMoved.reason || 'touch dispatch failed');
  assert.ok(touchMoved.joyOn, 'virtual joystick should activate on touchstart');

  await page.waitForTimeout(1100);

  const afterMove = await page.evaluate(() => {
    const b = window.TK.boat();
    const joy = document.getElementById('joy');
    return {
      x: b.x,
      z: b.z,
      joyOn: joy && joy.classList.contains('on'),
    };
  });
  assert.ok(afterMove.joyOn, 'joystick should stay on during touch drag');
  const dist =
    Math.hypot(afterMove.x - beforeBoat.x, afterMove.z - beforeBoat.z);
  assert.ok(dist > 0.22, `ship should move from touch steering (moved ${dist.toFixed(2)})`);

  const armadaGuide = await page.evaluate(async () => {
    window.TK.startArmada(3);
    await new Promise((r) => setTimeout(r, 1400));
    const tips = document.getElementById('tipsOverlay');
    if (tips && !tips.hidden) document.getElementById('tipsPrimary')?.click();
    await new Promise((r) => setTimeout(r, 300));
    window.TK.setGuide(true);
    window.TK.primeGuideSteer();
    const a = window.TK.armada();
    const obj = window.TK.guideObjective();
    const coach = window.TK.guideCoach();
    return {
      beaconsAlive: a && a.beaconsAlive,
      objLabel: obj && obj.label,
      coach,
    };
  });
  assert.ok((armadaGuide.beaconsAlive | 0) >= 1, 'Beacon Shoals should have live beacons');
  assert.equal(armadaGuide.objLabel, 'beacon', 'armada guide should prioritize beacons over gunboats');
  const armCoach = (armadaGuide.coach || '').toLowerCase();
  assert.ok(/beacon/.test(armCoach), 'armada coach should explain beacons');
  assert.ok(/heal|broadside|ram|cannon/.test(armCoach), 'armada coach should say how to destroy beacons');
  assert.ok(/wake|broadside|cannon/.test(armCoach), 'armada coach should mention wakes or cannons');

  await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('canvas#view');
    const mkTouch = (clientX, clientY, id) =>
      new Touch({
        identifier: id,
        target: canvas,
        clientX,
        clientY,
        pageX: clientX,
        pageY: clientY,
        radiusX: 2.5,
        radiusY: 2.5,
        rotationAngle: 0,
        force: 1,
      });
    const id = 42;
    const t = mkTouch(x, y - 70, id);
    canvas.dispatchEvent(
      new TouchEvent('touchend', {
        cancelable: true,
        bubbles: true,
        touches: [],
        targetTouches: [],
        changedTouches: [t],
      }),
    );
  }, touchBase);

  const joy = page.locator('#joy');
  if (await joy.isVisible()) {
    const jbox = await joy.boundingBox();
    if (jbox) {
      await page.touchscreen.tap(jbox.x + jbox.width * 0.6, jbox.y + jbox.height * 0.4);
      await page.waitForTimeout(400);
    }
  }

  const boot = page.locator('#boot');
  if (await boot.isVisible()) {
    const text = await boot.textContent();
    assert.ok(!/failed to start/i.test(text || ''), `boot banner should not show a startup error: ${text}`);
  }

  const cg = await page.evaluate(() => {
    TKCrazyGames.gameplayStart();
    TKCrazyGames.gameplayStop();
    return TK.crazyGames().hooks.length >= 3;
  });
  assert.ok(cg, 'CrazyGames wrapper should expose hooks off-platform');

  await screenshot('tidekeeper.png');
}