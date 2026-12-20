#!/usr/bin/env node
/**
 * Playwright V1 gate for SHEAR 2D Runner (shear-2d-3) — standalone with Cloud Agent artifacts.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { runShearV1 } from './shear-v1.mjs';
import { runShearRegressionSim, runShearRegressionBrowser } from './shear-regression.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = 8790 + ((Math.random() * 200) | 0);
const GAME_VER = 'shear-2d-3';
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
  console.log('✓ 2) Regression sim: endless upper deck + permanent baked shear');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await runShearRegressionBrowser(page, { ok: assert });
  console.log('✓ 3) Regression browser: 6s upper deck + baked shear');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await runShearV1(page, {
    assert: { ok: assert },
    shot: (name, opts = {}) => page.screenshot({ path: `${ARTIFACTS}/${name}`, ...opts }),
  });

  console.log('✓ 4) PLAY starts run on center lane at 3 HP');
  console.log('✓ 5) Horizontal drag activates Shear slow-mo and lane shift');
  console.log('✓ 6) Release welds deck (flash + normal time)');
  console.log('✓ 7) 3 hits -> Game Over -> RETRY resets');
  console.log('\nAll SHEAR 2D V1 checks passed.');
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});