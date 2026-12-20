#!/usr/bin/env node
/**
 * Playwright V1 gate for SHEAR 2D Runner (shear-2d-1)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = 8790 + (Math.random() * 200 | 0);
const GAME_VER = 'shear-2d-1';
const GAME_URL = (port) => `http://127.0.0.1:${port}/games/shear/game.html?v=${GAME_VER}`;
const ARTIFACTS = '/opt/cursor/artifacts';

function mime(p) {
  if (p.endsWith('.html')) return 'text/html';
  if (p.endsWith('.js')) return 'text/javascript';
  if (p.endsWith('.css')) return 'text/css';
  if (p.endsWith('.json')) return 'application/json';
  if (p.endsWith('.webmanifest')) return 'application/manifest+json';
  if (p.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let url = req.url.split('?')[0];
      if (url === '/') url = '/games/shear/game.html';
      const filePath = path.join(ROOT, url.replace(/^\//, ''));
      const data = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': mime(filePath) });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  return server;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const server = await serve();
  const consoleErrors = [];
  const pageErrors = [];
  const badRequests = [];

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => badRequests.push(req.url()));
  page.on('response', (res) => {
    const u = res.url();
    if (u.startsWith('http://127.0.0.1') && res.status() >= 400) badRequests.push(`${res.status()} ${u}`);
  });

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  assert(consoleErrors.length === 0, `console errors: ${consoleErrors.join('; ')}`);
  assert(pageErrors.length === 0, `page errors: ${pageErrors.join('; ')}`);
  assert(badRequests.length === 0, `failed/bad requests: ${badRequests.join('; ')}`);
  console.log('✓ 1) Clean load (0 console/page/network errors)');

  await page.screenshot({ path: `${ARTIFACTS}/shear-2d-title.png`, fullPage: true });

  await page.click('#btnStart');
  await page.waitForTimeout(300);
  let st = await page.evaluate(() => window.SHEAR.state());
  assert(st.screen === 'play', `expected play, got ${st.screen}`);
  assert(st.hp === 3, `expected hp 3, got ${st.hp}`);
  assert(st.playerLane === 2, `expected lane 2, got ${st.playerLane}`);
  assert(st.kaelRunning, 'kael should be running');
  console.log('✓ 2) PLAY starts run on center lane at 3 HP');

  const canvas = page.locator('#game');
  const box = await canvas.boundingBox();
  assert(box, 'canvas missing');
  const midY = box.y + box.height * 0.55;
  const startX = box.x + box.width * 0.5;
  const endX = startX + 120;

  await page.touchscreen.tap(startX, midY);
  await page.waitForTimeout(50);
  await page.mouse.move(startX, midY);
  await page.mouse.down();
  await page.mouse.move(endX, midY, { steps: 12 });
  await page.waitForTimeout(120);

  st = await page.evaluate(() => window.SHEAR.state());
  assert(st.timeScale < 0.5, `expected slow-mo, timeScale=${st.timeScale}`);
  assert(st.shearActive === true, 'shearActive should be true');
  assert(st.slideLanes !== 0, `slideLanes should shift, got ${st.slideLanes}`);
  console.log('✓ 3) Horizontal drag activates Shear slow-mo and lane shift');

  await page.screenshot({ path: `${ARTIFACTS}/shear-2d-mid-shear.png`, fullPage: true });

  await page.mouse.up();
  await page.waitForTimeout(80);
  st = await page.evaluate(() => window.SHEAR.state());
  assert(st.shearActive === false, 'shear should end on release');
  assert(st.timeScale === 1, `timeScale should be 1, got ${st.timeScale}`);
  assert(st.weldFlash > 0, `weldFlash expected > 0, got ${st.weldFlash}`);
  console.log('✓ 4) Release welds deck (flash + normal time)');

  await page.waitForTimeout(800);
  st = await page.evaluate(() => window.SHEAR.state());
  assert(st.screen === 'play' && st.hp === 3, 'still running at 3 HP after weld');
  await page.screenshot({ path: `${ARTIFACTS}/shear-2d-gameplay.png`, fullPage: true });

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
  assert(st.screen === 'gameover', `expected gameover, got ${st.screen}`);
  assert(await page.isVisible('#btnRetry'), 'btnRetry visible');
  assert((await page.textContent('#finalScore'))?.length > 0, 'final score shown');

  await page.click('#btnRetry');
  await page.waitForTimeout(250);
  st = await page.evaluate(() => window.SHEAR.state());
  assert(st.screen === 'play', `retry -> play, got ${st.screen}`);
  assert(st.hp === 3, `retry hp 3, got ${st.hp}`);
  assert(st.score === 0, `retry score 0, got ${st.score}`);
  console.log('✓ 5) 3 hits -> Game Over -> RETRY resets');

  console.log('\nAll SHEAR 2D V1 checks passed.');
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});