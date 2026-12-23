/**
 * GHOSTLINE 3D: OVERDRIVE — desktop + mobile touch smoke.
 */

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARTIFACTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../test-artifacts');

const GUIDE_STEP1 =
  'Pull back anywhere to aim in slow-mo, release to dash. Release inside the ring to cancel.';
const GUIDE_STEP2 =
  'Steal the flight recorder: stand near the locked console. Dashing through it will not take it.';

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

async function openSectorSelect(page) {
  await page.locator('#ov-select').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#ov-select').click();
  await page.locator('[data-sector]').first().waitFor({ state: 'visible', timeout: 15_000 });
}

async function launchSector(page, assert, sectorId) {
  await openSectorSelect(page);
  await page.locator(`[data-sector="${sectorId}"]`).click();

  if (sectorId === 'ripperdoc_clinic') {
    await page.locator('#overlay-content .title-main').waitFor({ state: 'visible', timeout: 15_000 });
    return null;
  }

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
  assert.equal(state.mode, 'playing', `${sectorId} should be in playing mode`);
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.z), 'Runner position should be initialized');
  return state;
}

async function launchSectorOne(page, assert) {
  return launchSector(page, assert, 'skyline_helipad');
}

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

/** Sector briefing must not overlap guide banner or bottom action buttons while both show. */
async function assertBriefingDoesNotOverlapBottomHud(page, assert, label) {
  const result = await page.evaluate(() => {
    const briefing = document.getElementById('briefing-banner');
    const guide = document.getElementById('guide-banner');
    const objective = document.getElementById('objective-banner');
    if (!briefing || briefing.classList.contains('hidden')) {
      return { ok: false, reason: 'briefing banner not visible' };
    }
    const b = briefing.getBoundingClientRect();
    if (objective && !objective.classList.contains('hidden')) {
      const o = objective.getBoundingClientRect();
      const hitObjective = !(b.bottom <= o.top || b.top >= o.bottom || b.right <= o.left || b.left >= o.right);
      if (hitObjective) return { ok: false, id: 'objective-banner' };
    }
    if (guide && !guide.classList.contains('hidden')) {
      const g = guide.getBoundingClientRect();
      const gapPx = g.top - b.bottom;
      const hitGuide = !(b.bottom <= g.top || b.top >= g.bottom || b.right <= g.left || b.left >= g.right);
      if (hitGuide || gapPx < 8) {
        return { ok: false, id: 'guide-banner', gapPx, hitGuide };
      }
    }
    const buttons = [...document.querySelectorAll('.hud-bottom .action-btn')].filter(
      (btn) => !btn.classList.contains('hidden') && btn.getBoundingClientRect().width > 0,
    );
    for (const btn of buttons) {
      const r = btn.getBoundingClientRect();
      const hit = !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom);
      if (hit) return { ok: false, id: btn.id };
    }
    return { ok: true, gapPx: guide && !guide.classList.contains('hidden')
      ? guide.getBoundingClientRect().top - b.bottom
      : null };
  });
  assert.ok(
    result.ok,
    `${label}: briefing overlaps ${result.id || result.reason || 'HUD'} (gap=${result.gapPx})`,
  );
}

async function ensureGuideOn(page) {
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.guideEnabled = true;
    localStorage.setItem('ghostline_guide_enabled', 'true');
    g.hud.syncGuideToggle(true);
    g.hud.updateGuide(g._computeGuideText());
  });
  await page.waitForTimeout(80);
}

async function screenshotCanvasCenter(page, filename) {
  const box = await page.locator('#webgl-canvas').boundingBox();
  if (!box || box.width <= 0) throw new Error('canvas bounding box for center crop');
  const w = Math.floor(box.width * 0.72);
  const h = Math.floor(box.height * 0.52);
  const x = Math.floor(box.x + (box.width - w) / 2);
  const y = Math.floor(box.y + box.height * 0.22);
  await page.screenshot({
    path: join(ARTIFACTS_DIR, filename),
    clip: { x, y, width: w, height: h },
  });
}

async function assertCharacterModelsLoaded(page, assert, label) {
  await page.waitForFunction(
    () => window.__GHOSTLINE__?.characterModels?.ready === true,
    { timeout: 45_000 },
  );
  const status = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const cm = g.characterModels || {};
    const playerGlb = !!g.playerMesh?.userData?.characterMeta?.usingGlb;
    const enemyGlb = g.enemies.some((e) => e.mesh?.userData?.characterMeta?.usingGlb);
    return { ...cm, playerGlb, enemyGlb };
  });
  assert.ok(status.ready && !status.failed && !status.fallback, `${label}: models should be GLB-backed`);
  assert.ok(status.playerGlb, `${label}: player mesh should use GLB`);
  assert.ok(status.enemyGlb, `${label}: at least one enemy should use GLB`);
}

async function assertMachineCharacterAnimations(page, assert, label) {
  const result = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const clips = g.characterTemplateClips || {};
    const meta = g.playerMesh?.userData?.characterMeta;
    g.player.vx = 0;
    g.player.vz = 0;
    for (let i = 0; i < 10; i++) g._tickCharacterAnimations(1 / 30);
    const idleState = meta?.animState;
    const idleY = meta?.model?.position?.y ?? 0;
    for (let i = 0; i < 36; i++) {
      g.player.vx = 7;
      g.player.vz = 0.5;
      g._tickCharacterAnimations(1 / 30);
    }
    const runState = meta?.animState;
    const runY = meta?.model?.position?.y ?? 0;
    const striker = g.enemies.find((e) => e.alive && e.mesh?.userData?.characterMeta?.rigKey === 'striker');
    const armored = g.enemies.find((e) => e.alive && e.mesh?.userData?.characterMeta?.rigKey === 'armored');
    const turret = g.enemies.find((e) => e.alive && e.mesh?.userData?.characterMeta?.rigKey === 'turret');
    g.player.vx = 0;
    g.player.vz = 0;
    return {
      playerHover: !!meta?.hover,
      idleState,
      runState,
      hoverMoved: Math.abs(runY - idleY) > 0.001 || !!meta?.hover,
      clipPlayer: clips.player,
      clipEcho: clips.echo,
      clipStriker: clips.striker,
      clipArmored: clips.armored,
      clipTurret: clips.turret,
      clipEnforcer: clips.enforcer,
      strikerMixer: !!striker?.mesh?.userData?.characterMeta?.mixer,
      armoredMixer: !!armored?.mesh?.userData?.characterMeta?.mixer,
      turretHover: !!turret?.mesh?.userData?.characterMeta?.hover
    };
  });

  assert.ok(result.playerHover, `${label}: player ship should use hover motion`);
  assert.equal(result.clipPlayer, 0, `${label}: player ship has no authored clips`);
  assert.equal(result.clipEcho, 0, `${label}: echo ship has no authored clips`);
  assert.ok(result.clipStriker >= 6, `${label}: striker template should ship idle/move clips`);
  assert.ok(result.clipArmored >= 6, `${label}: armored crawler should ship idle/move clips`);
  assert.equal(result.clipTurret, 0, `${label}: turret has no usable clips`);
  assert.equal(result.clipEnforcer, 0, `${label}: enforcer has no usable clips`);
  assert.equal(result.idleState, 'idle', `${label}: player idle anim state`);
  assert.equal(result.runState, 'run', `${label}: player run anim state`);
  assert.ok(result.hoverMoved, `${label}: player hover should keep the ship in motion`);
  assert.ok(result.strikerMixer, `${label}: striker enemy should use mixer`);
  assert.ok(result.armoredMixer, `${label}: armored enemy should use mixer`);
  assert.ok(result.turretHover, `${label}: turret should use idle hover motion`);
}

async function assertSniperLeadBehavior(page, assert) {
  const probe = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const sniper = g.enemies.find((e) => e.alive && e.type === 'sniper');
    let striker = g.enemies.find((e) => e.alive && e.type === 'striker');
    if (!striker) {
      const arm = g.enemies.find((e) => e.alive && e.type === 'armored');
      if (arm) {
        arm.type = 'striker';
        striker = arm;
      }
    }
    if (!sniper || !striker) return { ok: false, reason: 'missing sniper or striker' };
    g.isLoud = true;
    g.player.vx = 5;
    g.player.vz = 0;
    sniper.x = g.player.x - 10;
    sniper.z = g.player.z;
    striker.x = g.player.x - 8;
    striker.z = g.player.z + 3;
    const s0 = { x: striker.x, z: striker.z };
    const n0 = { ax: sniper.sniperAimX, az: sniper.sniperAimZ };
    for (let i = 0; i < 24; i++) g._updateEnemies(0.05);
    const s1 = { x: striker.x, z: striker.z };
    const n1 = { ax: sniper.sniperAimX, az: sniper.sniperAimZ };
    const strikerDir = Math.atan2(s1.x - s0.x, s1.z - s0.z);
    const toPlayer = Math.atan2(g.player.x - s0.x, g.player.z - s0.z);
    const flankDelta = Math.abs(strikerDir - toPlayer);
    const leadDelta = Math.hypot(n1.ax - g.player.x, n1.az - g.player.z);
    return {
      ok: flankDelta > 0.2 && leadDelta > 0.35,
      flankDelta,
      leadDelta,
    };
  });
  assert.ok(probe.ok, `sniper lead / striker flank (flankΔ=${probe.flankDelta?.toFixed?.(2)}, leadΔ=${probe.leadDelta?.toFixed?.(2)}, ${probe.reason || ''})`);
}

/** #1 — guide banner must not overlap any bottom action button. */
async function assertGuideDoesNotOverlapActions(page, assert, label) {
  const result = await page.evaluate(() => {
    const guide = document.getElementById('guide-banner');
    if (!guide || guide.classList.contains('hidden')) {
      return { ok: false, reason: 'guide banner not visible' };
    }
    const g = guide.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.hud-bottom .action-btn')].filter(
      (b) => !b.classList.contains('hidden') && b.getBoundingClientRect().width > 0,
    );
    for (const btn of buttons) {
      const r = btn.getBoundingClientRect();
      const hit = !(r.right <= g.left || r.left >= g.right || r.bottom <= g.top || r.top >= g.bottom);
      if (hit) return { ok: false, id: btn.id };
    }
    return { ok: true, guideBottom: g.bottom, buttonCount: buttons.length };
  });
  assert.ok(result.ok, `${label}: guide overlaps ${result.id || result.reason || 'action button'}`);
}

/** Boss-sector briefing must not cover top-center HUD (boss bar, style, callouts, camera). */
async function assertBriefingDoesNotOverlapBossHud(page, assert, label) {
  const result = await page.evaluate(() => {
    const briefing = document.getElementById('briefing-banner');
    if (!briefing || briefing.classList.contains('hidden')) {
      return { ok: false, reason: 'briefing not visible' };
    }
    const b = briefing.getBoundingClientRect();
    const overlap = (r) =>
      !(b.right <= r.left || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom);
    const hits = (el, id) => {
      if (!el || el.classList.contains('hidden')) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return null;
      return overlap(r) ? id : null;
    };
    for (const id of ['boss-bar-wrap', 'style-box']) {
      const bad = hits(document.getElementById(id), id);
      if (bad) return { ok: false, id: bad };
    }
    const callout = document.getElementById('callout-feed');
    if (callout) {
      for (const child of callout.children) {
        const bad = hits(child, 'callout-feed');
        if (bad) return { ok: false, id: bad };
      }
    }
    const cam = document.getElementById('btn-cam-mode');
    const audio = document.getElementById('btn-audio');
    if (cam) {
      const cr = cam.getBoundingClientRect();
      const ar = audio?.getBoundingClientRect();
      const zone = {
        left: cr.left,
        top: cr.top,
        right: cr.right,
        bottom: cr.bottom,
      };
      if (ar && ar.width > 0) {
        zone.left = Math.min(zone.left, ar.left);
        zone.top = Math.min(zone.top, ar.top);
        zone.right = Math.max(zone.right, ar.right);
        zone.bottom = Math.max(zone.bottom, ar.bottom);
      }
      if (overlap(zone)) {
        return { ok: false, id: 'camera-cluster' };
      }
    }
    return { ok: true };
  });
  assert.ok(result.ok, `${label}: briefing overlaps ${result.id || result.reason || 'top HUD'}`);
}

/** #2 — landscape boss HUD: boss bar visible and clear of camera cluster. */
async function assertLandscapeBossHud(page, assert) {
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.score = 640;
    g.combo = 4;
  });
  await page.waitForTimeout(350);

  const layout = await page.evaluate(() => {
    const boss = document.getElementById('boss-bar-wrap');
    const cam = document.getElementById('btn-cam-mode');
    const center = document.querySelector('.hud-top-center');
    if (!boss || boss.classList.contains('hidden')) {
      return { ok: false, reason: 'boss bar hidden' };
    }
    const centerStyle = center ? getComputedStyle(center) : null;
    if (center && centerStyle.display === 'none') {
      return { ok: false, reason: 'hud-top-center display:none' };
    }
    const br = boss.getBoundingClientRect();
    const cr = cam.getBoundingClientRect();
    if (br.width < 40 || br.height < 8) {
      return { ok: false, reason: 'boss bar too small / collapsed' };
    }
    const overlap = !(br.right <= cr.left || br.left >= cr.right || br.bottom <= cr.top || br.top >= cr.bottom);
    if (overlap) {
      return { ok: false, reason: 'boss bar overlaps camera controls' };
    }
    return { ok: true };
  });
  assert.ok(layout.ok, `landscape boss HUD: ${layout.reason || 'layout ok'}`);
}

/** #3 — projected HP pips must not cover camera/sound controls (boss uses boss bar only). */
async function assertWorldPipsAvoidCameraHud(page, assert, label) {
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    for (let i = 0; i < 4; i++) {
      g.worldFx.update(0.02, g.sceneMgr.camera, g.canvas, g.enemies);
    }
  });
  await page.waitForTimeout(120);

  const pipCheck = await page.evaluate(() => {
    const cam = document.getElementById('btn-cam-mode');
    const audio = document.getElementById('btn-audio');
    if (!cam) return { ok: false, reason: 'missing cam btn' };
    const zone = cam.getBoundingClientRect();
    if (audio) {
      const ar = audio.getBoundingClientRect();
      zone.left = Math.min(zone.left, ar.left);
      zone.top = Math.min(zone.top, ar.top);
      zone.right = Math.max(zone.right, ar.right);
      zone.bottom = Math.max(zone.bottom, ar.bottom);
    }
    const boss = window.__GHOSTLINE__?.enemies?.find((e) => e.type === 'boss_archon' && e.alive);
    if (boss) {
      const bossPip = [...document.querySelectorAll('.world-hp-pips')].find((el) => {
        const id = Number(el.dataset.enemyId);
        return id === boss.id;
      });
      if (bossPip) return { ok: false, reason: 'boss should not use world HP pips' };
    }
    for (const pip of document.querySelectorAll('.world-hp-pips')) {
      const r = pip.getBoundingClientRect();
      if (r.width <= 0) continue;
      const hit = !(r.right <= zone.left || r.left >= zone.right || r.bottom <= zone.top || r.top >= zone.bottom);
      if (hit) return { ok: false, reason: 'world HP pips overlap camera cluster' };
    }
    return { ok: true };
  });
  assert.ok(pipCheck.ok, `${label}: ${pipCheck.reason || 'pip layout ok'}`);
}

/** #5 — Ripperdoc overlay opens scrolled to top with header visible. */
async function assertRipperdocOpensAtTop(page, assert) {
  const rip = await page.evaluate(() => {
    const content = document.getElementById('overlay-content');
    const hero = content?.querySelector('.title-main');
    if (!content || !hero) return { ok: false, reason: 'ripperdoc overlay missing' };
    const contentTop = content.getBoundingClientRect().top;
    const heroTop = hero.getBoundingClientRect().top;
    return {
      ok: content.scrollTop <= 2 && heroTop >= contentTop - 4,
      scrollTop: content.scrollTop,
      title: hero.textContent?.trim(),
      heroTop,
      contentTop,
    };
  });
  assert.ok(rip.ok, `ripperdoc scroll-top (scroll=${rip.scrollTop}, title=${rip.title})`);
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

export async function run({ page, url, assert, screenshot, harness }) {
  const baseOrigin = new URL(url).origin;
  const mobileCollector = attachIssueCollector(page, baseOrigin);

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(800);
  await screenshot('ghostline-title-mobile.png');

  const guideText0 = await page.locator('#guide-text').textContent().catch(() => '');

  const beforeShortTap = await launchSectorOne(page, assert);
  await ensureGuideOn(page);
  await assertBriefingDoesNotOverlapBottomHud(page, assert, 'Sector 1 portrait briefing');
  await assertCharacterModelsLoaded(page, assert, 'Sector 1');
  await assertMachineCharacterAnimations(page, assert, 'Sector 1');
  await assertZoomAndMapScale(page, assert);
  const guideText1 = (await page.locator('#guide-text').textContent())?.trim() || '';
  assert.ok(guideText1.includes('Pull back anywhere'), 'Guide step 1 on Sector 1 launch');
  assert.equal(guideText1, GUIDE_STEP1, 'Guide shows slingshot-only onboarding');
  await page.locator('#objective-banner').waitFor({ state: 'visible', timeout: 8_000 });
  const objectiveStart = await page.locator('#objective-text').textContent();
  assert.equal(objectiveStart?.trim(), 'STEAL THE FLIGHT RECORDER', 'Helipad shows the recorder goal at start');
  assert.ok(await page.locator('#objective-banner').isVisible(), 'Helipad objective banner should be visible');
  await screenshot('ghostline-helipad-start-390.png');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await screenshot('ghostline-helipad-start-landscape-844.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);

  await touchShortTap(page);
  await assertRunnerUnchanged(page, assert, beforeShortTap, 'mobile short tap');

  if (harness) {
    await harness.runVisualChecks(page, assert);
  }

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
    guideText2.includes('flight recorder'),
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

  await assertGuideDoesNotOverlapActions(page, assert, 'Sector 1 portrait guide ON');
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const e = g.enemies.find((en) => en.alive && en.type === 'striker') || g.enemies.find((en) => en.alive);
    if (e) {
      g.player.x = e.x - 4.2;
      g.player.z = e.z;
      g.player.vx = 0;
      g.player.vz = 0;
      g.player.dashTime = 0;
      g.playerMesh.position.set(g.player.x, 0, g.player.z);
      e.mesh.position.set(e.x, 0, e.z);
    }
    for (const en of g.enemies) {
      if (!en.alive) continue;
      en.vx = 0;
      en.vz = 0;
    }
    for (let i = 0; i < 14; i++) g._tickCharacterAnimations(1 / 30);
  });
  await page.waitForTimeout(250);
  await screenshotCanvasCenter(page, 'ghostline-models-idle-portrait-390.png');
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.player.vx = 5;
    g.player.vz = 1;
    for (const e of g.enemies) {
      if (e.alive) {
        e.vx = 2.5;
        e.vz = -1.5;
      }
    }
    for (let i = 0; i < 18; i++) g._tickCharacterAnimations(1 / 30);
  });
  await page.waitForTimeout(350);
  await screenshotCanvasCenter(page, 'ghostline-models-run-portrait-390.png');
  await screenshotCanvasCenter(page, 'ghostline-characters-close-portrait-390.png');
  await screenshot('ghostline-sector1-models-portrait-390.png');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await screenshot('ghostline-sector1-combat-landscape-844.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot('ghostline-sector1-guide-portrait-390.png');

  const echoHudKbd = await page.locator('.bars-grid .hint-kbd').count();
  assert.equal(echoHudKbd, 1, 'ECHO meter should carry keyboard hint span for desktop CSS');
  const kbdVisible = await page.locator('.bars-grid .hint-kbd').isVisible();
  assert.ok(!kbdVisible, 'touch/mobile: ECHO [R] keyboard hint should be hidden');

  const hazardCounts = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      barrels: g.props.filter((p) => p.type === 'plasma_barrel' && !p.destroyed).length,
      turrets: g.props.filter((p) => p.type === 'hack_turret' && !p.destroyed).length,
    };
  });
  assert.ok(hazardCounts.barrels >= 2, 'Sector 1 should spawn plasma_barrel props');
  assert.ok(hazardCounts.turrets >= 1, 'Sector 1 should spawn hack_turret props');
  const helipadProps = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      recorder: g.props.some((p) => p.type === 'flight_recorder' && !p.destroyed),
      cache: g.props.some((p) => p.type === 'data_cache' && !p.destroyed),
      cryo: g.props.some((p) => p.type === 'cryo_canister' && !p.destroyed),
      alarm: g.props.some((p) => p.type === 'alarm' && !p.destroyed),
    };
  });
  assert.ok(helipadProps.recorder, 'Helipad should spawn a locked flight-recorder console');
  assert.ok(helipadProps.cache, 'Helipad should spawn an optional data cache');
  assert.ok(helipadProps.cryo && helipadProps.alarm, 'Helipad setup props should stay in place');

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

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.player.shields = g.player.maxShields;
    g.player.invuln = 2;
  });
  await tapHudActions(page);

  const killDoesNotClear = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    for (const e of g.enemies) {
      e.alive = false;
      e.rebootTimer = 0;
      e.mesh.visible = false;
    }
    g._checkSectorClear();
    return {
      mode: g.mode,
      extractUnlocked: g.extractUnlocked,
      recorderStolen: g.recorderStolen,
    };
  });
  assert.equal(killDoesNotClear.mode, 'playing', 'Helipad must not end when the last enemy dies');
  assert.ok(!killDoesNotClear.extractUnlocked, 'Helipad extraction stays locked until the recorder is stolen');
  assert.ok(!killDoesNotClear.recorderStolen, 'Killing every guard must not steal the recorder');
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    for (const e of g.enemies) {
      e.alive = true;
      e.dying = false;
      e.falling = false;
      e.rebootTimer = 0;
      e.hp = e.maxHp;
      e.mesh.visible = true;
      e.mesh.position.set(e.x, 0, e.z);
    }
  });

  const dashDoesNotSteal = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const consoleProp = g.props.find((p) => p.type === 'flight_recorder' && !p.destroyed);
    if (!consoleProp) return { ok: false, reason: 'missing flight recorder console' };
    g.player.x = consoleProp.x;
    g.player.z = consoleProp.z;
    g.player.dashTime = 0.28;
    g.playerMesh.position.set(g.player.x, 0, g.player.z);
    for (let i = 0; i < 20; i++) g._updateHelipadHeist(0.05);
    return {
      ok: !g.recorderStolen && g.recorderHold === 0 && !consoleProp.destroyed,
      stolen: g.recorderStolen,
      hold: g.recorderHold,
    };
  });
  assert.ok(dashDoesNotSteal.ok, `Dashing onto the console must not steal the recorder (${dashDoesNotSteal.reason || `stolen=${dashDoesNotSteal.stolen}`})`);

  await page.evaluate(() => {
    document.getElementById('briefing-banner')?.classList.add('hidden');
    const g = window.__GHOSTLINE__;
    const consoleProp = g.props.find((p) => p.type === 'flight_recorder' && !p.destroyed);
    g.player.x = consoleProp.x;
    g.player.z = consoleProp.z;
    g.player.vx = 0;
    g.player.vz = 0;
    g.player.dashTime = 0;
    g.playerMesh.position.set(g.player.x, 0, g.player.z);
    for (let i = 0; i < 28; i++) g._updateHelipadHeist(0.05);
    g.hud.update({
      sector: g.sector,
      player: g.player,
      walls: g.walls,
      laserGates: g.laserGates,
      props: g.props,
      enemies: g.enemies,
      wireSegments: g.wireSystem.segments,
      echo: g.echoSystem.active,
      echoCharge: g.echoSystem.charge,
      echoCanDeploy: g.echoSystem.canDeploy(),
      echoCanSwap: g.echoSystem.canSwap(),
      echoHasHistory: g.echoSystem.history.length > 0,
      extract: g.sector.extract,
      extractUnlocked: g.extractUnlocked,
      recorderStolen: g.recorderStolen,
      recorderHold: g.recorderHold,
      recorderHoldMax: 3.4,
      helipadHeist: true,
      isLoud: g.isLoud,
      alarmActive: g.alarmActive,
      alarmTimer: g.alarmTimer,
      alarmMax: 3.8,
      credits: g.runState.credits,
      score: g.sectorScore,
      combo: g.combo,
      empCooldown: g.empCooldown,
      parryWindow: g.parryWindow,
      parryCooldown: g.parryCooldown,
      manualWeb: g.wireSystem.manualMode,
      pendingPolys: g.wireSystem.pendingPolygons.length,
    }, g.sceneMgr.camera);
  });
  await page.waitForTimeout(120);
  const holdState = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      stolen: g.recorderStolen,
      hold: g.recorderHold,
      fill: document.getElementById('hold-progress-fill')?.style.width || '',
      wrapHidden: document.getElementById('hold-progress-wrap')?.classList.contains('hidden'),
    };
  });
  assert.ok(!holdState.stolen && holdState.hold > 0.8, `Console hold should show progress (hold=${holdState.hold})`);
  assert.ok(!holdState.wrapHidden, 'Hold progress should be visible while stealing');
  await screenshot('ghostline-helipad-hold-390.png');

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    for (let i = 0; i < 50; i++) g._updateHelipadHeist(0.05);
  });
  const stolenState = await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    return {
      stolen: g.recorderStolen,
      extractUnlocked: g.extractUnlocked,
      hunt: g.helipadHunt,
      carrying: !!g.carryRecorderMesh?.visible,
      objective: document.getElementById('objective-text')?.textContent || '',
    };
  });
  assert.ok(stolenState.stolen && stolenState.extractUnlocked, 'Finishing the hold should steal the recorder and unlock extraction');
  assert.ok(stolenState.hunt, 'Remaining guards should hunt after the recorder is stolen');
  assert.ok(stolenState.carrying, 'Player should carry the recorder after the hold');

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.player.x = 8.8;
    g.player.z = 3.4;
    g.player.vx = 0;
    g.player.vz = 0;
    g.player.dashTime = 0;
    g.playerMesh.position.set(g.player.x, 0, g.player.z);
    g.hud._updateHelipadObjective({
      helipadHeist: true,
      recorderStolen: true,
      recorderHold: 3.4,
      recorderHoldMax: 3.4,
    });
  });
  await page.waitForTimeout(120);
  await screenshot('ghostline-helipad-extract-390.png');

  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.player.x = g.sector.extract.x;
    g.player.z = g.sector.extract.z;
    g.playerMesh.position.set(g.player.x, 0, g.player.z);
    g._completeSector();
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

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(500);
  await launchSector(page, assert, 'server_farm');
  await ensureGuideOn(page);
  await assertBriefingDoesNotOverlapBottomHud(page, assert, 'Sector 5 portrait briefing + guide');
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    const enf = g.enemies.find((e) => e.alive && e.type === 'enforcer');
    if (enf) {
      g.player.x = enf.x - 5;
      g.player.z = enf.z;
      g.player.vx = 0;
      g.player.vz = 0;
      g.playerMesh.position.set(g.player.x, 0, g.player.z);
      enf.vx = 0;
      enf.vz = 0;
      enf.mesh.position.set(enf.x, 0, enf.z);
      for (let i = 0; i < 16; i++) g._tickCharacterAnimations(1 / 30);
    }
  });
  await page.waitForTimeout(300);
  await screenshotCanvasCenter(page, 'ghostline-enforcer-king-portrait-390.png');
  await page.waitForTimeout(300);
  await screenshot('ghostline-sector5-portrait-briefing-guide-390.png');
  await screenshot('ghostline-sector5-palette-portrait-390.png');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(400);
  await launchSector(page, assert, 'server_farm');
  await ensureGuideOn(page);
  await assertBriefingDoesNotOverlapBottomHud(page, assert, 'Sector 5 landscape briefing + guide');
  await screenshot('ghostline-sector5-landscape-briefing-guide-844.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(500);
  await launchSector(page, assert, 'obsidian_atrium');
  await assertSniperLeadBehavior(page, assert);

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(500);
  await launchSector(page, assert, 'penthouse_sanctum');
  await ensureGuideOn(page);
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.score = 640;
    g.combo = 4;
    g.hud._layoutBriefingAnchor();
  });
  await page.waitForTimeout(250);
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => window.__GHOSTLINE__?.hud?._layoutBriefingAnchor());
    await page.waitForTimeout(120);
  }
  await assertBriefingDoesNotOverlapBottomHud(page, assert, 'Boss sector portrait briefing');
  await assertBriefingDoesNotOverlapBossHud(page, assert, 'Boss sector portrait briefing');
  await page.evaluate(() => {
    document.getElementById('briefing-banner')?.classList.add('hidden');
    document.getElementById('guide-banner')?.classList.add('hidden');
    const g = window.__GHOSTLINE__;
    const boss = g.enemies.find((e) => e.type === 'boss_archon' && e.alive);
    if (!boss) return;
    const hold = () => {
      const cam = g.sceneMgr.camera;
      cam.position.set(boss.x, 16.5, boss.z + 13.5);
      cam.lookAt(boss.x, 1.6, boss.z);
      cam.updateMatrixWorld();
      g.sceneMgr.camTarget.set(boss.x, 0, boss.z);
      g.sceneMgr.camPos.set(boss.x, 16.5, boss.z + 13.5);
    };
    hold();
    g.sceneMgr.updateCamera = hold;
    g.sceneMgr.render();
  });
  await page.waitForTimeout(200);
  await screenshot('ghostline-boss-portrait-390.png');
  await page.evaluate(() => {
    document.getElementById('guide-banner')?.classList.remove('hidden');
    const g = window.__GHOSTLINE__;
    if (g?.sceneMgr) delete g.sceneMgr.updateCamera;
  });
  await ensureGuideOn(page);
  await assertGuideDoesNotOverlapActions(page, assert, 'Boss sector portrait guide ON');
  await assertWorldPipsAvoidCameraHud(page, assert, 'Boss portrait');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 });
  await page.waitForTimeout(400);
  await launchSector(page, assert, 'penthouse_sanctum');
  await ensureGuideOn(page);
  await page.evaluate(() => {
    const g = window.__GHOSTLINE__;
    g.score = 640;
    g.combo = 4;
    g.hud._layoutBriefingAnchor();
  });
  await page.waitForTimeout(120);
  await assertBriefingDoesNotOverlapBottomHud(page, assert, 'Boss sector landscape briefing');
  await assertBriefingDoesNotOverlapBossHud(page, assert, 'Boss sector landscape briefing');
  await screenshot('ghostline-boss-landscape-844.png');
  await screenshot('ghostline-briefing-landscape-844.png');
  await assertGuideDoesNotOverlapActions(page, assert, 'Boss sector landscape guide ON');
  await assertLandscapeBossHud(page, assert);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForTimeout(500);
  await launchSector(page, assert, 'ripperdoc_clinic');
  await page.waitForTimeout(200);
  await assertRipperdocOpensAtTop(page, assert);
  await screenshot('ghostline-ripperdoc-portrait-390.png');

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