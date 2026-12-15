#!/usr/bin/env node
/**
 * Headless check for Echo Armada (tk-armada1).
 * Run from repo root: node games/tidekeeper/test-armada.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '../..');
const GAME = __dirname;
const PORT = 8765 + (Math.random() * 400 | 0);

function mime(p) {
  if (p.endsWith('.html')) return 'text/html';
  if (p.endsWith('.js')) return 'text/javascript';
  if (p.endsWith('.css')) return 'text/css';
  if (p.endsWith('.json')) return 'application/json';
  if (p.endsWith('.webmanifest')) return 'application/manifest+json';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let url = req.url.split('?')[0];
      if (url === '/') url = '/games/tidekeeper/game.html';
      let filePath;
      if (url.startsWith('/games/tidekeeper/')) {
        filePath = path.join(GAME, url.replace('/games/tidekeeper/', ''));
      } else {
        filePath = path.join(ROOT, url.slice(1));
      }
      const data = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': mime(filePath) });
      res.end(data);
    } catch (_e) {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(PORT, r));
  return server;
}

async function main() {
  const consoleErrors = [];
  const server = await serve();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', (e) => consoleErrors.push('pageerror:' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push('console:' + m.text());
    });
    await page.goto(`http://127.0.0.1:${PORT}/games/tidekeeper/game.html?v=tk-armada1`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await page.waitForFunction(() => window.TK && typeof TK.startArmada === 'function', { timeout: 60000 });
    await page.click('#armadaMode');
    await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });

    const sinkRes = await page.evaluate(() => TK.armadaSinkGun(0));
    if (!sinkRes.ok) throw new Error('armadaSinkGun(0) failed');

    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => TK.forceLoopEnd());
    }

    const after = await page.evaluate(() => {
      const a = TK.armada();
      return {
        echoes: a.echoes,
        gun0Alive: a.guns[0].alive,
        loop: a.loop
      };
    });
    if (after.echoes !== 3) throw new Error(`expected echoes==3, got ${after.echoes}`);
    if (after.gun0Alive) throw new Error('sunk gunboat revived after loop reset');

    await page.evaluate(() => TK.startHeist());
    const heist = await page.evaluate(() => TK.heist());
    if (!heist || heist.tide !== 1) throw new Error('Heist did not start at tide 1');

    if (consoleErrors.length) throw new Error('console errors: ' + consoleErrors.join(' | '));

    console.log(JSON.stringify({
      ok: true,
      echoes: after.echoes,
      loop: after.loop,
      heistTide: heist.tide,
      consoleErrors: 0
    }));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e.message }));
  process.exit(1);
});