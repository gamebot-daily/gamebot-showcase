#!/usr/bin/env node
/**
 * Run helipad visual metrics (no assertions). Usage:
 *   node scripts/run-ghostline-harness-audit.mjs [path-to-repo-root]
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchHelipadSector } from '../tests/lib/ghostline-metrics.mjs';
import { runGhostlineHarnessAudit } from '../tests/lib/ghostline-visual-checks.mjs';

const ROOT = resolve(process.argv[2] || join(fileURLToPath(import.meta.url), '..', '..'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
};

function startStaticServer(root) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer(async (req, res) => {
      try {
        let urlPath = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
        if (urlPath.includes('..')) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        let filePath = join(root, urlPath);
        let st = await stat(filePath).catch(() => null);
        if (st?.isDirectory()) {
          for (const index of ['index.html', 'game.html']) {
            const candidate = join(filePath, index);
            const ist = await stat(candidate).catch(() => null);
            if (ist?.isFile()) {
              filePath = candidate;
              st = ist;
              break;
            }
          }
        }
        if (!st?.isFile()) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const body = await readFile(filePath);
        res.writeHead(200, { 'Content-Type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream' });
        res.end(body);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolvePromise({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
    server.on('error', reject);
  });
}

async function main() {
  const server = await startStaticServer(ROOT);
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const url = `${server.baseUrl}/games/ghostline/game.html`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await launchHelipadSector(page);
  const { metrics, checks, thresholds } = await runGhostlineHarnessAudit(page);
  const summary = {};
  for (const [name, r] of Object.entries(checks)) {
    summary[name] = r.pass ? 'PASS' : 'FAIL';
  }
  console.log(JSON.stringify({ summary, thresholds, metrics, checks }, null, 2));
  await context.close();
  await browser.close();
  await server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});