#!/usr/bin/env node
/**
 * Mobile-touch Playwright smoke harness for games under games/<slug>/.
 * Usage: npm test [-- <slug> [slug2 ...]]
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, stat, readdir } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { loadHarnessConfig } from './lib/load-harness-config.mjs';
import { createHarnessApi } from './lib/harness-api.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const GAMES_DIR = join(ROOT, 'games');
const ARTIFACTS_DIR = join(ROOT, 'test-artifacts');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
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
        const ext = extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(body);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolvePromise({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((r) => {
            server.close(() => r());
          }),
      });
    });
  });
}

async function listGameSlugs() {
  const entries = await readdir(GAMES_DIR, { withFileTypes: true });
  const slugs = [];
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const dir = join(GAMES_DIR, ent.name);
    const hasGame = await stat(join(dir, 'game.html')).then((s) => s.isFile()).catch(() => false);
    const hasIndex = await stat(join(dir, 'index.html')).then((s) => s.isFile()).catch(() => false);
    if (hasGame || hasIndex) slugs.push(ent.name);
  }
  return slugs.sort();
}

async function entryHtmlForSlug(slug) {
  const dir = join(GAMES_DIR, slug);
  if (await stat(join(dir, 'game.html')).then((s) => s.isFile()).catch(() => false)) {
    return 'game.html';
  }
  if (await stat(join(dir, 'index.html')).then((s) => s.isFile()).catch(() => false)) {
    return 'index.html';
  }
  return null;
}

function createIssueCollector(baseUrl) {
  const issues = [];
  const origin = new URL(baseUrl).origin;

  function isLocal(url) {
    try {
      const u = new URL(url);
      return u.origin === origin;
    } catch {
      return false;
    }
  }

  function attach(page) {
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        issues.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      issues.push(`pageerror: ${err.message}`);
    });
    page.on('requestfailed', (req) => {
      const url = req.url();
      if (!isLocal(url)) return;
      const failure = req.failure();
      issues.push(`request failed: ${url} (${failure?.errorText || 'unknown'})`);
    });
    page.on('response', (res) => {
      const url = res.url();
      const status = res.status();
      if (status < 400 || !isLocal(url)) return;
      issues.push(`HTTP ${status}: ${url}`);
    });
  }

  return {
    attach,
    issues,
    assertClean(label) {
      if (issues.length) {
        throw new Error(`${label}: ${issues.join('; ')}`);
      }
    },
    snapshot() {
      return [...issues];
    },
  };
}

function createAssert() {
  return {
    ok(condition, message = 'assertion failed') {
      if (!condition) throw new Error(message);
    },
    equal(actual, expected, message) {
      if (actual !== expected) {
        throw new Error(message || `expected ${expected}, got ${actual}`);
      }
    },
  };
}

async function checkLayout(page) {
  const layout = await page.evaluate(() => {
    const pick =
      document.querySelector('canvas#view') ||
      document.querySelector('canvas') ||
      document.querySelector('#device') ||
      document.querySelector('main') ||
      document.querySelector('[role="main"]') ||
      document.body?.firstElementChild;
    if (!pick) return { ok: false, reason: 'no canvas or main container found' };
    const r = pick.getBoundingClientRect();
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    return {
      ok: r.width > 0 && r.height > 0 && !overflow,
      reason:
        r.width <= 0 || r.height <= 0
          ? 'container has zero size'
          : overflow
            ? `horizontal overflow (scrollWidth ${document.documentElement.scrollWidth} > innerWidth ${window.innerWidth})`
            : '',
      tag: pick.tagName,
      w: r.width,
      h: r.height,
    };
  });
  if (!layout.ok) {
    throw new Error(`layout check failed: ${layout.reason || 'unknown'} (${layout.tag} ${layout.w}x${layout.h})`);
  }
}

async function defaultSmoke({ page, baseUrl, slug, entry, collector, screenshot }) {
  const url = `${baseUrl}/games/${slug}/${entry}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForTimeout(500);

  const startBtn = page
    .locator('button:visible')
    .filter({ hasText: /^(start|play)\b/i })
    .first();
  if ((await startBtn.count()) > 0) {
    const box = await startBtn.boundingBox();
    if (box) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(1200);
    }
  } else {
    await page.waitForTimeout(800);
  }

  await checkLayout(page);
  collector.assertClean('after default smoke');
  await screenshot(join(ARTIFACTS_DIR, `${slug}.png`));
}

function parseCliOptions(argv) {
  const slugs = [];
  let updateBaselines = false;
  let captureSlug = null;
  let captureSeconds = 60;
  let pendingCapture = false;
  for (const arg of argv) {
    if (arg === '--update-baselines') updateBaselines = true;
    else if (arg === '--capture') {
      pendingCapture = true;
    } else if (arg.startsWith('--capture=')) {
      pendingCapture = true;
      const val = arg.slice('--capture='.length);
      if (val) captureSeconds = Number(val) || 60;
    } else if (arg.startsWith('--capture-seconds=')) {
      captureSeconds = Number(arg.split('=')[1]) || 60;
    } else if (!arg.startsWith('--')) {
      slugs.push(arg);
      if (pendingCapture && !captureSlug) captureSlug = arg;
    }
  }
  if (pendingCapture && !captureSlug && slugs.length) captureSlug = slugs[0];
  return { slugs, updateBaselines, captureSlug: pendingCapture ? captureSlug || slugs[0] : null, captureSeconds };
}

async function runGame({ browser, baseUrl, slug, harnessOpts }) {
  const entry = await entryHtmlForSlug(slug);
  if (!entry) {
    return { slug, ok: false, error: 'no game.html or index.html' };
  }

  const harnessConfig = await loadHarnessConfig(GAMES_DIR, slug);
  const harness = createHarnessApi({
    gamesDir: GAMES_DIR,
    slug,
    artifactsDir: ARTIFACTS_DIR,
    visual: harnessConfig.visual,
    capture: harnessConfig.capture,
    probesModule: harnessConfig.probesModule,
    updateBaselines: harnessOpts.updateBaselines,
    browser,
    baseUrl,
    entry,
  });

  const collector = createIssueCollector(baseUrl);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    locale: 'en-US',
  });
  const page = await context.newPage();
  collector.attach(page);

  const screenshot = async (filePath) => {
    await mkdir(ARTIFACTS_DIR, { recursive: true });
    await page.screenshot({ path: filePath, fullPage: false });
  };

  const url = `${baseUrl}/games/${slug}/${entry}`;
  const customPath = join(GAMES_DIR, slug, 'smoke.test.mjs');

  try {
    if (await stat(customPath).then((s) => s.isFile()).catch(() => false)) {
      const mod = await import(`${pathToFileURL(customPath).href}?t=${Date.now()}`);
      if (typeof mod.run !== 'function') {
        throw new Error('smoke.test.mjs must export async function run(...)');
      }
      await mod.run({
        page,
        url,
        assert: createAssert(),
        screenshot: (name) => screenshot(join(ARTIFACTS_DIR, name || `${slug}.png`)),
        harness,
      });
      await checkLayout(page);
      collector.assertClean('after custom smoke');
    } else {
      await defaultSmoke({ page, baseUrl, slug, entry, collector, screenshot });
    }
    return { slug, ok: true };
  } catch (e) {
    await mkdir(ARTIFACTS_DIR, { recursive: true }).catch(() => {});
    const failShot = join(ARTIFACTS_DIR, `${slug}-FAIL.png`);
    await page.screenshot({ path: failShot, fullPage: false }).catch(() => {});
    const extra = collector.snapshot();
    let msg = e instanceof Error ? e.message : String(e);
    if (extra.length) msg += ` [also: ${extra.join('; ')}]`;
    return { slug, ok: false, error: msg };
  } finally {
    await context.close();
  }
}

async function main() {
  const rawArgs = process.argv.slice(2).filter((a) => a !== '--');
  const { slugs: argSlugs, updateBaselines, captureSlug, captureSeconds } = parseCliOptions(rawArgs);
  let slugs = argSlugs.length ? argSlugs : await listGameSlugs();
  if (!slugs.length) {
    console.error('No games found under games/');
    process.exit(1);
  }

  const server = await startStaticServer(ROOT);
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  const shutdown = async () => {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
  };
  process.on('SIGINT', () => {
    shutdown().finally(() => process.exit(130));
  });
  process.on('SIGTERM', () => {
    shutdown().finally(() => process.exit(143));
  });

  console.log(`Serving ${ROOT} at ${server.baseUrl}`);
  if (updateBaselines) console.log('Baseline mode: --update-baselines (screenshot baselines will be written)\n');
  console.log(`Testing ${slugs.length} game(s): ${slugs.join(', ')}\n`);

  if (captureSlug) {
    if (!slugs.includes(captureSlug)) slugs = [captureSlug, ...slugs.filter((s) => s !== captureSlug)];
    const entry = await entryHtmlForSlug(captureSlug);
    const harnessConfig = await loadHarnessConfig(GAMES_DIR, captureSlug);
    const harness = createHarnessApi({
      gamesDir: GAMES_DIR,
      slug: captureSlug,
      artifactsDir: ARTIFACTS_DIR,
      visual: harnessConfig.visual,
      capture: harnessConfig.capture,
      probesModule: harnessConfig.probesModule,
      updateBaselines,
      browser,
      baseUrl: server.baseUrl,
      entry,
    });
    console.log(`Recording ${captureSeconds}s touch capture for ${captureSlug}...`);
    try {
      const cap = await harness.captureGameplay({ durationSec: captureSeconds });
      console.log(
        `Capture saved: ${cap.videoPath || '(no video)'} (${cap.frameCount} frames in ${cap.framesDir})\n`,
      );
    } catch (e) {
      console.error(`Capture failed: ${e instanceof Error ? e.message : e}\n`);
      await shutdown();
      process.exit(1);
    }
  }

  const results = [];
  for (const slug of slugs) {
    process.stdout.write(`  ${slug} ... `);
    const result = await runGame({
      browser,
      baseUrl: server.baseUrl,
      slug,
      harnessOpts: { updateBaselines },
    });
    results.push(result);
    if (result.ok) {
      console.log('PASS');
    } else {
      console.log('FAIL');
      console.log(`    ${result.error}`);
    }
  }

  await shutdown();

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`\n${passed} passed, ${failed} failed (${results.length} total)`);

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});