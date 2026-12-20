/**
 * Tidekeeper mobile-touch smoke: start Heist mode and verify the bay renders.
 */
export async function run({ page, url, assert, screenshot }) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  const heist = page.locator('#heistMode');
  await heist.waitFor({ state: 'visible', timeout: 45_000 });
  const box = await heist.boundingBox();
  assert.ok(box, '#heistMode should be visible');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

  await page.locator('#modeMenu').waitFor({ state: 'hidden', timeout: 20_000 });
  await page.locator('canvas#view').waitFor({ state: 'visible', timeout: 10_000 });

  const canvasBox = await page.locator('canvas#view').boundingBox();
  assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'game canvas should fill the viewport');

  await page.waitForTimeout(1500);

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

  await screenshot('tidekeeper.png');
}