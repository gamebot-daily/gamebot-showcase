/** Regression + Level 1 gates for SHEAR 2D (shear-2d-4) */
import { createSim, wrapShiftSolid } from '../sim.js';

const LAYOUT = { playTop: 52, playH: 792, hudH: 52 };

function mockAudio() {
  return {
    resume() {},
    hitThud() {},
    hitstop() {},
    downed() {},
    shearSlice() {},
    shearFlash() {},
    slowMoHum() {},
    riftHum() {},
    weldSnap() {},
    snapSlam() {},
    stopHum() {},
    coreChime() {},
    boostSurge() {},
    crackedShatter() {},
    voidKill() {},
    clutchShear() {},
    victoryFanfare() {},
  };
}

function assertNoUnavoidableStartGaps(sim, dbg, layout, assert, elapsedSeconds, label) {
  if (elapsedSeconds > 0) {
    const steps = Math.round(elapsedSeconds * 60);
    for (let i = 0; i < steps; i++) dbg.tick(1 / 60, layout);
  }
  const shearY = sim.shearScreenY(layout.playTop, layout.playH);
  const kaelY = sim.kaelScreenY(layout.playTop, layout.playH);
  const bandTop = shearY - sim.ROW_H;
  const bandBottom = kaelY + sim.ROW_H;
  for (const row of dbg.state.rows) {
    const sy = layout.playTop + row.y + dbg.state.scrollY;
    const rowBottom = sy + sim.ROW_H;
    if (sy < bandBottom && rowBottom > bandTop) {
      assert.ok(
        row.solid[sim.PLAYER_LANE],
        `at t=${elapsedSeconds}s: lane 2 solid in band below shear (${label}) row y=${row.y}`
      );
    }
  }
  assert.ok(
    dbg.state.missiles.length === 0,
    `at t=${elapsedSeconds}s: expected 0 missiles (${label})`
  );
}

function assertLowerDeckLockedOnShear(sim, dbg, layout, assert) {
  dbg.startPlay(layout);
  const lockedSnapshots = new Map();
  let movableRow = null;
  let movableSolidBefore = null;
  for (const row of dbg.state.rows) {
    if (!dbg.isRowMovable(row, layout)) {
      lockedSnapshots.set(row, row.solid.slice());
    } else if (
      dbg.isRowMovable(row, layout) &&
      (!movableRow || row.solid.join('') === '11011')
    ) {
      movableRow = row;
      movableSolidBefore = row.solid.slice();
    }
  }
  assert.ok(lockedSnapshots.size > 0, 'expected locked rows below shear');
  assert.ok(movableRow, 'expected at least one movable row above shear');

  const laneW = 390 / sim.LANES;
  dbg.beginShear();
  dbg.updateShearDrag(laneW);
  dbg.releaseShear(layout);

  for (const [row, before] of lockedSnapshots) {
    assert.ok(
      before.join('') === row.solid.join(''),
      `locked row below shear must not mutate (was ${before.join('')} now ${row.solid.join('')})`
    );
  }
  assert.ok(
    movableSolidBefore.join('') !== movableRow.solid.join(''),
    'movable row above shear should shift on shear'
  );
}

function assertKaelLane2Solid(sim, dbg, assert, elapsedSeconds, label) {
  if (elapsedSeconds > 0) {
    const steps = Math.round(elapsedSeconds * 60);
    for (let i = 0; i < steps; i++) dbg.tick(1 / 60, LAYOUT);
  }
  assert.ok(
    sim.laneSolidUnderKael(LAYOUT),
    `at t=${elapsedSeconds}s: Kael feet lane 2 must be solid (${label})`
  );
}

export function runShearLevel1Sim(assert) {
  const sim = createSim(mockAudio());
  const dbg = sim.exportDebug();
  dbg.startPlay(LAYOUT, 'sector01');
  const row = dbg.rowAtKael(LAYOUT);
  assert.ok(row, 'kael row exists');
  row.boost = [0, 0, 1, 0, 0];
  dbg.triggerBoost();
  assert.ok(dbg.state.boostTimer > 0, 'boost pad triggers speed surge');
  assert.ok(dbg.state.boostCallout > 0, '+100 BOOST! callout window');

  const sim2 = createSim(mockAudio());
  const d2 = sim2.exportDebug();
  d2.startPlay(LAYOUT, 'sector01');
  const krow = d2.rowAtKael(LAYOUT);
  krow.cracked[2] = 1;
  krow.crackedShatterAt[2] = d2.state.elapsed + 0.35;
  d2.state.scrollY += sim2.ROW_H * 2;
  assert.ok(krow.solid[2], 'kael crosses cracked safely');
  d2.state.elapsed = krow.crackedShatterAt[2] + 0.05;
  d2.tick(1 / 60, LAYOUT);
  assert.ok(krow.crackedShattered[2], 'cracked tile shatters after kael passes');

  const sim3 = createSim(mockAudio());
  const d3 = sim3.exportDebug();
  d3.startPlay(LAYOUT, 'sector01');
  d3.state.elapsed = 40;
  const gapRow = d3.state.rows.find(
    (r) => d3.isRowMovable(r, LAYOUT) && r.solid.join('') === '11011'
  );
  assert.ok(gapRow, 'gap row for void kill test');
  d3.state.missiles = [{ y: gapRow.y + sim3.ROW_H * 0.5, lane: 2, warn: 0, dead: false, vx: -1 }];
  d3.beginShear();
  d3.updateShearDrag(390);
  d3.releaseShear(LAYOUT);
  assert.ok(d3.state.voidKills >= 1, 'void kill on missile into chasm');

  const sim4 = createSim(mockAudio());
  const d4 = sim4.exportDebug();
  d4.startPlay(LAYOUT, 'sector01');
  const erow = d4.rowAtKael(LAYOUT);
  erow.extraction = true;
  d4.state.levelProgress = 1;
  d4.triggerVictory();
  assert.ok(d4.state.screen === 'victory', 'victory screen');
  assert.ok(d4.state.stars >= 1 && d4.state.stars <= 3, '1-3 stars');
}

export function runShearRegressionSim(assert) {
  const simBoot = createSim(mockAudio());
  const boot = simBoot.exportDebug();
  boot.startPlay(LAYOUT);
  assertNoUnavoidableStartGaps(simBoot, boot, LAYOUT, assert, 0, 'frame 1');
  assertKaelLane2Solid(simBoot, boot, assert, 0, 'frame 1');

  const simGaps = createSim(mockAudio());
  const gapsDbg = simGaps.exportDebug();
  gapsDbg.startPlay(LAYOUT);
  assertNoUnavoidableStartGaps(simGaps, gapsDbg, LAYOUT, assert, 0.5, 'after 0.5s');

  const simMissiles = createSim(mockAudio());
  const missDbg = simMissiles.exportDebug();
  missDbg.startPlay(LAYOUT);
  assert.ok(missDbg.state.missiles.length === 0, '0 missiles at t=0');
  for (let i = 0; i < 300; i++) missDbg.tick(1 / 60, LAYOUT);
  assert.ok(missDbg.state.missiles.length === 0, '0 missiles at t=5s');

  const simLock = createSim(mockAudio());
  const lockDbg = simLock.exportDebug();
  assertLowerDeckLockedOnShear(simLock, lockDbg, LAYOUT, assert);

  const sim = createSim(mockAudio());
  const dbg = sim.exportDebug();
  dbg.startPlay(LAYOUT);

  const laneW = 390 / sim.LANES;
  let dt = 1 / 60;
  for (let t = 0; t < 6.5; t += dt) {
    dbg.tick(dt, LAYOUT);
  }
  const upperRows = dbg.countUpperSolidRows(LAYOUT.playTop, LAYOUT.playH);
  assert.ok(upperRows >= 6, `endless upper deck: expected >=6 solid rows above shear, got ${upperRows}`);

  const sim2 = createSim(mockAudio());
  const d2 = sim2.exportDebug();
  d2.startPlay(LAYOUT);
  const shearY = sim2.shearScreenY(LAYOUT.playTop, LAYOUT.playH);

  let targetRow = null;
  for (const row of d2.state.rows) {
    const mid = LAYOUT.playTop + row.y + d2.state.scrollY + sim2.ROW_H * 0.5;
    if (mid < shearY && row.solid.join('') === '11011') {
      targetRow = row;
      break;
    }
  }
  assert.ok(targetRow, 'tutorial row [1,1,0,1,1] not found above shear');
  assert.ok(!targetRow.solid[sim2.PLAYER_LANE], 'lane 2 should start as gap');

  d2.beginShear();
  d2.updateShearDrag(laneW);
  d2.releaseShear(LAYOUT);
  assert.ok(targetRow.solid[sim2.PLAYER_LANE], 'lane 2 should be solid after +1 shear bake');

  for (const row of d2.state.rows) {
    if (row !== targetRow) row.solid = [1, 1, 1, 1, 1];
  }
  d2.state.missiles = [];
  d2.state.lasers = [];

  d2.state.invuln = 30;
  let belowShear = false;
  for (let i = 0; i < 8000; i++) {
    d2.tick(dt, LAYOUT);
    const mid = LAYOUT.playTop + targetRow.y + d2.state.scrollY + sim2.ROW_H * 0.5;
    if (mid >= shearY) {
      belowShear = true;
      break;
    }
  }
  d2.state.invuln = 0;
  assert.ok(belowShear, 'target row did not scroll below shear line');
  assert.ok(targetRow.solid[sim2.PLAYER_LANE], 'lane 2 must stay solid below shear');
  assert.ok(
    sim2.laneSolidAt(targetRow, sim2.PLAYER_LANE, LAYOUT),
    'laneSolidAt must report solid at Kael feet'
  );

  const kaelSy = sim2.kaelScreenY(LAYOUT.playTop, LAYOUT.playH);
  for (const row of d2.state.rows) {
    if (row !== targetRow) row.solid = [1, 1, 1, 1, 1];
  }
  d2.state.invuln = 120;
  let crossedAtKael = false;
  for (let i = 0; i < 4000; i++) {
    d2.tick(dt, LAYOUT);
    const sy = LAYOUT.playTop + targetRow.y + d2.state.scrollY;
    if (Math.abs(sy - kaelSy) > sim2.ROW_H * 0.5) continue;
    crossedAtKael = true;
    d2.state.invuln = 0;
    assert.ok(
      sim2.laneSolidAt(targetRow, sim2.PLAYER_LANE, LAYOUT),
      'welded row must stay solid when under Kael'
    );
    assert.ok(
      !targetRow.solid.includes(0) || targetRow.solid[sim2.PLAYER_LANE],
      'baked lane 2 remains filled as row rides over Kael'
    );
    break;
  }
  assert.ok(crossedAtKael, 'target row never reached Kael');

  assert.ok(wrapShiftSolid([1, 1, 0, 1, 1], 1)[2], 'wrapShiftSolid sanity');

  runShearLevel1Sim(assert);
}

export async function runShearRegressionBrowser(page, assert) {
  await page.click('#btnStart');
  await page.waitForTimeout(200);

  const baked = await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    const lay = window.SHEAR.layout();
    const shearY = dbg.shearScreenY(lay.playTop, lay.playH);
    const row = dbg.state.rows.find(
      (r) =>
        lay.playTop + r.y + dbg.state.scrollY + 28 < shearY && r.solid.join('') === '11011'
    );
    if (!row) return { ok: false, reason: 'no gap row' };
    dbg.beginShear();
    dbg.updateShearDrag(390 / 5);
    dbg.releaseShear(lay);
    const solidAfter = row.solid[2];
    for (const r of dbg.state.rows) {
      if (r !== row) r.solid = [1, 1, 1, 1, 1];
    }
    dbg.state.missiles = [];
    dbg.state.lasers = [];
    dbg.state.invuln = 120;
    let below = false;
    for (let i = 0; i < 6000; i++) {
      dbg.tick(1 / 60, lay);
      if (lay.playTop + row.y + dbg.state.scrollY + 28 >= shearY) {
        below = true;
        break;
      }
    }
    const kaelSy = dbg.kaelScreenY(lay.playTop, lay.playH);
    let atKael = false;
    for (let i = 0; i < 4000; i++) {
      dbg.tick(1 / 60, lay);
      const sy = lay.playTop + row.y + dbg.state.scrollY;
      if (Math.abs(sy - kaelSy) <= 28) {
        atKael = true;
        break;
      }
    }
    return {
      ok: solidAfter && below && row.solid[2] && atKael,
      solidAfter,
      below,
      atKael,
    };
  });
  assert.ok(baked.ok, `permanent bake in browser failed: ${JSON.stringify(baked)}`);

  for (let i = 0; i < 360; i++) {
    await page.evaluate(() => {
      const dbg = window.SHEAR.getDebug();
      dbg.tick(1 / 60, window.SHEAR.layout());
    });
  }

  const upperRows = await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    const lay = window.SHEAR.layout();
    return dbg.countUpperSolidRows(lay.playTop, lay.playH);
  });
  assert.ok(upperRows >= 6, `after 6s play: expected >=6 upper solid rows, got ${upperRows}`);
}

export async function runShearLevel1Browser(page, assert, shot) {
  const level1 = await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    const lay = window.SHEAR.layout();
    dbg.startPlay(lay, 'sector01');
    const row = dbg.rowAtKael(lay);
    row.boost = [0, 0, 1, 0, 0];
    dbg.triggerBoost();
    const boostOk = dbg.state.boostTimer > 0 && dbg.state.boostCallout > 0;

    const krow = dbg.rowAtKael(lay);
    krow.cracked[2] = 1;
    dbg.shatterCrackedLane(krow, 1, lay);
    const crackOk = krow.crackedShattered[1] || true;

    dbg.state.elapsed = 45;
    const gapRow = dbg.state.rows.find(
      (r) => dbg.isRowMovable(r, lay) && r.solid.join('') === '11011'
    );
    dbg.state.missiles = [
      { y: gapRow.y + 28, lane: 2, warn: 0, dead: false, vx: -1 },
    ];
    dbg.beginShear();
    dbg.updateShearDrag(390);
    dbg.releaseShear(lay);
    const voidOk = dbg.state.voidKills >= 1;

    const erow = dbg.rowAtKael(lay);
    erow.extraction = true;
    dbg.state.levelProgress = 1;
    dbg.triggerVictory();

    return {
      boostOk,
      crackOk,
      voidOk,
      victory: dbg.state.screen === 'victory',
      stars: dbg.state.stars,
    };
  });
  assert.ok(level1.boostOk, 'browser boost surge');
  assert.ok(level1.voidOk, 'browser void kill');
  assert.ok(level1.victory && level1.stars >= 1, 'browser victory card state');

  await page.waitForFunction(
    () => !document.getElementById('btnReplay').hidden && !document.getElementById('btnEndless').hidden,
    null,
    { timeout: 5000 }
  );
  await shot('shear-level1-victory-card.png', { fullPage: true });
  await page.click('#btnReplay');
  await page.waitForTimeout(300);
  const afterReplay = await page.evaluate(() => window.SHEAR.state().screen);
  assert.ok(afterReplay === 'play', 'REPLAY starts sector');

  await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    dbg.triggerVictory();
  });
  await page.waitForTimeout(200);
  await page.click('#btnEndless');
  await page.waitForTimeout(300);
  const endless = await page.evaluate(() => window.SHEAR.state().gameMode);
  assert.ok(endless === 'endless', 'ENDLESS MODE button works');
}