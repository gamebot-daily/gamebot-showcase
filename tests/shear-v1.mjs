/** SHEAR 2D Runner V1 done-list steps (shared by smoke.test.mjs and shear.spec.mjs). */
export async function runShearV1(page, { assert, shot }) {
  await page.click('#btnStart');
  await page.waitForTimeout(500);
  await shot('shear-2d-start.png', { fullPage: true });

  let st = await page.evaluate(() => window.SHEAR.state());
  assert.ok(st.screen === 'play', `expected play, got ${st.screen}`);
  assert.ok(st.hp === 3, `expected hp 3, got ${st.hp}`);
  assert.ok(st.playerLane === 2, `expected lane 2, got ${st.playerLane}`);
  assert.ok(st.kaelRunning, 'kael should be running');

  const canvas = page.locator('#game');
  const box = await canvas.boundingBox();
  assert.ok(box, 'canvas missing');
  const midY = box.y + box.height * 0.55;
  const startX = box.x + box.width * 0.5;
  const endX = startX + 160;

  await page.mouse.move(startX, midY);
  await page.mouse.down();
  await page.mouse.move(endX, midY, { steps: 16 });
  await page.waitForTimeout(200);

  st = await page.evaluate(() => window.SHEAR.state());
  assert.ok(st.timeScale < 0.5, `expected slow-mo, timeScale=${st.timeScale}`);
  assert.ok(st.shearActive === true, 'shearActive should be true');
  assert.ok(st.slideLanes !== 0, `slideLanes should shift, got ${st.slideLanes}`);

  await shot('shear-2d-mid-shear.png', { fullPage: true });

  await page.mouse.up();
  await page.waitForTimeout(80);
  st = await page.evaluate(() => window.SHEAR.state());
  assert.ok(st.shearActive === false, 'shear should end on release');
  assert.ok(st.timeScale === 1, `timeScale should be 1, got ${st.timeScale}`);
  assert.ok(st.weldFlash > 0, `weldFlash expected > 0, got ${st.weldFlash}`);

  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const dbg = window.SHEAR.getDebug();
      const lay = window.SHEAR.layout();
      dbg.beginShear();
      dbg.updateShearDrag(80);
      dbg.releaseShear(lay);
    });
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(200);
  const upperRows = await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    const lay = window.SHEAR.layout();
    return dbg.countUpperSolidRows(lay.playTop, lay.playH);
  });
  assert.ok(upperRows >= 6, `upper deck packed after 6s (rows=${upperRows})`);
  await shot('shear-2d-after-6s.png', { fullPage: true });

  await page.evaluate(() => {
    window.SHEAR.applyHit();
    window.SHEAR.applyHit();
    window.SHEAR.applyHit();
  });
  await page.waitForFunction(
    () => window.SHEAR.state().screen === 'gameover' && !document.getElementById('btnRetry').hidden,
    null,
    { timeout: 5000 }
  );
  st = await page.evaluate(() => window.SHEAR.state());
  assert.ok(st.screen === 'gameover', `expected gameover, got ${st.screen}`);
  assert.ok(await page.isVisible('#btnRetry'), 'btnRetry visible');
  assert.ok((await page.textContent('#finalScore'))?.length > 0, 'final score shown');

  await page.click('#btnRetry');
  await page.waitForTimeout(250);
  st = await page.evaluate(() => window.SHEAR.state());
  assert.ok(st.screen === 'play', `retry -> play, got ${st.screen}`);
  assert.ok(st.hp === 3, `retry hp 3, got ${st.hp}`);
  assert.ok(st.score === 0, `retry score 0, got ${st.score}`);
}