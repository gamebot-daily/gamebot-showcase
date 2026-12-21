#!/usr/bin/env node
/**
 * Playwright gate for SHEAR 2D Runner (shear-2d-4) — Sector 01 + regression.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { runShearV1 } from '../../../tests/shear-v1.mjs';
import {
  runShearRegressionSim,
  runShearRegressionBrowser,
  runShearLevel1Browser,
} from './shear-regression.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '../../..');
const PORT = 8790 + ((Math.random() * 200) | 0);
const GAME_VER = 'shear-2d-4';
const GAME_URL = (port) => `http://127.0.0.1:${port}/games/shear/game.html?v=${GAME_VER}`;
const ARTIFACTS = '/opt/cursor/artifacts';

function mime(p) {
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (p.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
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

  runShearRegressionSim({ ok: assert });
  console.log('✓ 2) Regression sim + Level 1 sim gates');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await runShearRegressionBrowser(page, { ok: assert });
  console.log('✓ 3) Regression browser: 6s upper deck + baked shear');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await runShearV1(page, {
    assert: { ok: assert },
    shot: (name, opts = {}) => page.screenshot({ path: `${ARTIFACTS}/${name}`, ...opts }),
  });
  console.log('✓ 4–7) V1 touch flow');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await page.click('#btnStart');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const dbg = window.SHEAR.getDebug();
    const lay = window.SHEAR.layout();
    const row = dbg.rowAtKael(lay);
    row.boost[2] = 1;
    row.cracked[1] = 1;
    dbg.state.elapsed = 22;
    dbg.state.levelProgress = 22 / 75;
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${ARTIFACTS}/shear-level1-hud-progress.png`, fullPage: true });
  console.log('✓ 8) HUD progress + Boost/Cracked tile screenshot');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await runShearLevel1Browser(page, { ok: assert }, (name, opts = {}) =>
    page.screenshot({ path: `${ARTIFACTS}/${name}`, ...opts })
  );
  console.log('✓ 9) Level 1 browser: boost/void/victory + Victory Card buttons');

  console.log('\nAll SHEAR 2D Level 1 checks passed.');
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});