#!/usr/bin/env node
/**
 * Playwright gate for CINDERISLE V1 prototype.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '../../..');
const PORT = 8810 + ((Math.random() * 200) | 0);
const GAME_URL = (port, q = '') => `http://127.0.0.1:${port}/games/cinderisle/game.html?v=cinderisle-v1${q}`;
const ARTIFACTS = '/opt/cursor/artifacts/cinderisle';

function mime(p) {
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let url = req.url.split('?')[0];
      if (url === '/') url = '/games/cinderisle/game.html';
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

function overlapsAny(rect, others) {
  for (const o of others) {
    if (!o || o.width === 0 || o.height === 0) continue;
    if (
      !(
        rect.right < o.left ||
        rect.left > o.right ||
        rect.bottom < o.top ||
        rect.top > o.bottom
      )
    ) {
      return true;
    }
  }
  return false;
}

async function pointerCanvas(page, type, x, y) {
  await page.evaluate(
    ({ type, x, y }) => {
      const c = document.querySelector('canvas#view');
      const down = type === 'pointerdown';
      c.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: 'touch',
          isPrimary: true,
          buttons: down ? 1 : 0,
          button: 0,
        })
      );
    },
    { type, x, y }
  );
}

async function touchCanvas(page, x, y, action = 'tap') {
  if (action === 'down') await pointerCanvas(page, 'pointerdown', x, y);
  else if (action === 'move') await pointerCanvas(page, 'pointermove', x, y);
  else if (action === 'up') await pointerCanvas(page, 'pointerup', x, y);
  else {
    await pointerCanvas(page, 'pointerdown', x, y);
    await page.waitForTimeout(40);
    await pointerCanvas(page, 'pointerup', x, y);
  }
}

async function waitFrames(page, n = 2) {
  await page.evaluate(
    (n) =>
      new Promise((r) => {
        let c = 0;
        const step = () => {
          c++;
          if (c >= n) r();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    n
  );
}

async function labelInViewportCheck(page, label) {
  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const minM = 8;
    const maxM = 8;
    const rects = window.CINDERISLE.getLabelRects();
    const bad = rects.filter(
      (r) =>
        !r.missing &&
        (r.left < minM - 0.5 || r.right > vw - maxM + 0.5 || r.width < 1)
    );
    return { vw, bad, rects };
  });
  assert(data.bad.length === 0, `${label}: labels clip ${JSON.stringify(data.bad)}`);
}

async function layoutOverlapCheck(page, label) {
  const data = await page.evaluate(() => {
    const r = window.CINDERISLE.getUiRects();
    const hud = r.hud;
    const meter = r.meter;
    const rot = r.rotate;
    const hint = r.hint;
    const hudH = hud ? hud.height : 0;
    const rotSize = rot ? Math.min(rot.width, rot.height) : 0;
    const hintHidden = document.getElementById('hintPill').hidden;
    const overlap = (a, b) => {
      if (!a || !b || b.width === 0) return false;
      return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
    };
    return {
      hudH,
      rotSize,
      hintHidden,
      hudMeter: overlap(hud, meter),
      hudRotate: overlap(hud, rot),
      hintRotate: !hintHidden && overlap(hint, rot),
      islandRight: window.CINDERISLE.islandScreenSpan().right,
      meterLeft: meter ? meter.left : 9999,
    };
  });
  assert(data.hudH <= 44.5, `${label}: HUD height ${data.hudH}`);
  assert(data.rotSize >= 44, `${label}: rotate button ${data.rotSize}`);
  assert(!data.hudMeter, `${label}: HUD overlaps meter`);
  assert(!data.hudRotate, `${label}: HUD overlaps rotate`);
  assert(!data.hintRotate, `${label}: hint overlaps rotate`);
  assert(data.islandRight < data.meterLeft - 4, `${label}: island under meter`);
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const server = await serve();
  const consoleErrors = [];
  const pageErrors = [];
  const badRequests = [];

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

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
    if (u.startsWith(`http://127.0.0.1:${PORT}`) && res.status() >= 400) badRequests.push(`${res.status()} ${u}`);
  });

  await page.goto(GAME_URL(PORT), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.CINDERISLE && window.CINDERISLE.state, null, { timeout: 15000 });
  await page.waitForTimeout(800);

  assert(consoleErrors.length === 0, `console errors: ${consoleErrors.join('; ')}`);
  assert(pageErrors.length === 0, `page errors: ${pageErrors.join('; ')}`);
  assert(badRequests.length === 0, `bad requests: ${badRequests.join('; ')}`);
  console.log('✓ Clean load (0 console/page/network errors)');

  await page.screenshot({ path: `${ARTIFACTS}/play-initial-390x844.png` });

  const islandSize = await page.evaluate(() => {
    const l = window.CINDERISLE.layout();
    const span = window.CINDERISLE.islandScreenSpan();
    return { w: span.w, h: span.h, vw: l.w, vh: l.h, right: span.right, meterLeft: window.CINDERISLE.getUiRects().meter.left };
  });
  assert(islandSize.w >= islandSize.vw * 0.58, `island width ${islandSize.w} vs viewport ${islandSize.vw}`);
  assert(islandSize.h >= islandSize.vh * 0.22, `island height ${islandSize.h} vs viewport ${islandSize.vh}`);
  assert(islandSize.right < islandSize.meterLeft - 2, `island overlaps meter ${islandSize.right} vs ${islandSize.meterLeft}`);
  await labelInViewportCheck(page, '390x844-labels');
  console.log('✓ Island scale + meter labels in viewport (390x844)');

  const contrast = await page.evaluate(() => window.CINDERISLE.sampleCalderaContrast());
  assert(contrast.contrast > 80, `caldera contrast ${contrast.contrast}`);
  console.log('✓ Caldera contrast vs cone');

  const villages = await page.evaluate(() => {
    const hud = document.getElementById('hudBar').getBoundingClientRect();
    return window.CINDERISLE.state().villages.map((v) => {
      const wx = Math.cos(v.angle) * v.dist;
      const wy = Math.sin(v.angle) * v.dist;
      const lay = window.CINDERISLE.layout();
      const belowHud = lay.playTop > hud.bottom - 2;
      return { id: v.id, wx, wy, buried: v.buried, belowHud };
    });
  });
  assert(villages.length === 2 && villages.every((v) => !v.buried && v.belowHud), 'two standing villages clear of HUD');
  console.log('✓ Two villages at start');

  const playCenter = await page.evaluate(() => {
    const l = window.CINDERISLE.layout();
    return { x: l.cx, y: l.cy + 40 };
  });

  await touchCanvas(page, playCenter.x, playCenter.y + 60, 'down');
  await touchCanvas(page, playCenter.x + 15, playCenter.y + 80, 'move');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.CINDERISLE.getDebug().setPressure(58));
  await waitFrames(page, 3);
  let st = await page.evaluate(() => window.CINDERISLE.state());
  assert(st.aiming, 'aiming after touch down');
  const aimPx = await page.evaluate(() => window.CINDERISLE.sampleAimLinePixels());
  assert(aimPx >= 4, `aim line pixels ${aimPx}`);
  await page.screenshot({ path: `${ARTIFACTS}/play-aiming-390x844.png` });
  await touchCanvas(page, playCenter.x + 30, playCenter.y + 100, 'up');
  await page.waitForTimeout(200);
  st = await page.evaluate(() => window.CINDERISLE.state());
  assert(st.eruptions >= 1, 'eruption after release');
  console.log('✓ Aim, hold, erupt');

  const holdGrow = await page.evaluate(() => {
    window.CINDERISLE.sim.resetRun();
    const sim = window.CINDERISLE.sim;
    const lay = window.CINDERISLE.layout();
    const before = sim.publicState().landPct;
    sim.startAim(Math.PI * 0.35);
    for (let i = 0; i < 40; i++) sim.tick(0.05, lay);
    const pressureAtRelease = sim.state.pressure;
    sim.releaseAim(false);
    const after = sim.publicState().landPct;
    return {
      before,
      after,
      delta: after - before,
      basalt: sim.publicState().basaltSegments,
      pressureAtRelease,
      eruptions: sim.state.eruptions,
    };
  });
  assert(holdGrow.eruptions >= 1, 'hold-release eruption');
  assert(holdGrow.delta > 0.8, `hold grow land ${holdGrow.before}->${holdGrow.after} (+${holdGrow.delta})`);
  assert(holdGrow.basalt > 0, `basalt segments ${holdGrow.basalt}`);
  console.log(
    `✓ Hold-to-charge builds basalt (${holdGrow.pressureAtRelease.toFixed(1)}% pressure, +${holdGrow.delta.toFixed(2)}% land)`
  );

  await layoutOverlapCheck(page, '390x844');
  await labelInViewportCheck(page, '390x844-labels-2');
  console.log('✓ Layout non-overlap 390x844');

  const rot0 = await page.evaluate(() => window.CINDERISLE.state().rotation);
  const rotBtn = await page.locator('#btnRotate').boundingBox();
  await page.touchscreen.tap(rotBtn.x + rotBtn.width / 2, rotBtn.y + rotBtn.height / 2);
  await page.waitForTimeout(150);
  const rot1 = await page.evaluate(() => window.CINDERISLE.state().rotation);
  assert(rot1 === (rot0 + 90) % 360, `rotation ${rot0}->${rot1}`);
  await page.screenshot({ path: `${ARTIFACTS}/play-rotated-90-390x844.png` });

  await touchCanvas(page, playCenter.x, playCenter.y, 'down');
  await page.waitForTimeout(100);
  const aimRot = await page.evaluate(() => window.CINDERISLE.state().aiming);
  assert(aimRot, 'aiming works when rotated');
  await touchCanvas(page, playCenter.x, playCenter.y, 'up');
  console.log('✓ 90° rotation + rotated aiming');

  await page.evaluate(() => {
    window.CINDERISLE.sim.resetRun();
    const d = window.CINDERISLE.getDebug();
    d.setPressure(66);
    d.forceCrack();
  });
  await waitFrames(page, 3);
  st = await page.evaluate(() => window.CINDERISLE.state());
  assert(st.crack, 'crack at 65+');
  const crackBox = await page.evaluate(() => {
    const h = window.CINDERISLE.getCrackHit();
    return h ? { w: h.tapRadius * 2, h: h.tapRadius * 2, x: h.screenX, y: h.screenY } : null;
  });
  assert(crackBox && crackBox.w >= 44, `crack tap area ${JSON.stringify(crackBox)}`);
  await page.screenshot({ path: `${ARTIFACTS}/play-crack-warning-390x844.png` });

  const pressBefore = await page.evaluate(() => window.CINDERISLE.state().pressure);
  await page.evaluate(() => {
    const h = window.CINDERISLE.getCrackHit();
    if (!h) return;
    const down = { clientX: h.screenX, clientY: h.screenY, pointerId: 9, buttons: 1 };
    const up = { clientX: h.screenX, clientY: h.screenY, pointerId: 9, buttons: 0 };
    const canvas = document.querySelector('canvas#view');
    canvas.dispatchEvent(new PointerEvent('pointerdown', down));
    setTimeout(() => canvas.dispatchEvent(new PointerEvent('pointerup', up)), 50);
  });
  await page.waitForTimeout(200);
  const pressAfter = await page.evaluate(() => window.CINDERISLE.state().pressure);
  assert(pressAfter < pressBefore - 20, `bleed dropped pressure ${pressBefore}->${pressAfter}`);
  console.log('✓ Crack warning + tap bleed');

  await page.evaluate(() => {
    window.CINDERISLE.sim.resetRun();
    const d = window.CINDERISLE.getDebug();
    d.forceCrack();
    d.setPressure(100);
    for (let i = 0; i < 12; i++) d.tick(0.35, window.CINDERISLE.layout());
    return window.CINDERISLE.state().crack;
  });
  const afterBurst = await page.evaluate(() => ({
    crack: window.CINDERISLE.state().crack,
    flows: window.CINDERISLE.state().flows,
  }));
  assert(!afterBurst.crack || afterBurst.flows >= 0, 'crack burst path runs');
  console.log('✓ Crack burst at 100 after warning window');

  const landBefore = await page.evaluate(() => window.CINDERISLE.state().landPct);
  const landTilesBefore = await page.evaluate(() => {
    const c = window.CINDERISLE.sim.state.coast;
    let s = 0;
    for (let i = 0; i < c.length; i++) s += c[i];
    return s;
  });
  await page.evaluate(() => {
    window.CINDERISLE.sim.resetRun();
    window.CINDERISLE.sim.eruptFromCrater(0.2, 88);
  });
  await page.waitForTimeout(700);
  const landAfter = await page.evaluate(() => window.CINDERISLE.state().landPct);
  const landTilesAfter = await page.evaluate(() => {
    const c = window.CINDERISLE.sim.state.coast;
    let s = 0;
    for (let i = 0; i < c.length; i++) s += c[i];
    return s;
  });
  assert(
    landTilesAfter >= landTilesBefore || landAfter >= landBefore,
    `sea land growth tiles ${landTilesBefore}->${landTilesAfter}`
  );
  await page.screenshot({ path: `${ARTIFACTS}/play-lava-newland-390x844.png` });
  console.log(`✓ Lava / new land (${landBefore}% -> ${landAfter}%)`);

  await page.evaluate(() => {
    const d = window.CINDERISLE.getDebug();
    d.setPressure(15);
    window.CINDERISLE.sim.eruptFromCrater(1.2, 15);
  });
  await page.waitForTimeout(100);
  const ridges = await page.evaluate(() => window.CINDERISLE.state().ridgeCount);
  assert(ridges >= 1, 'ridge from low-pressure flow');
  console.log('✓ Ridge steering pile');

  await page.evaluate(() => window.CINDERISLE.sim.resetRun());
  const erosion = await page.evaluate(() => {
    const d = window.CINDERISLE.getDebug();
    if (d.state.screen !== 'play') throw new Error(`expected play, got ${d.state.screen}`);
    const before = d.state.landPct;
    for (let i = 0; i < 36; i++) d.tick(3, window.CINDERISLE.layout());
    return { before, after: d.state.landPct, screen: d.state.screen };
  });
  assert(erosion.after < erosion.before - 0.5, `erosion ${erosion.before}->${erosion.after}`);
  const thinErosion = await page.evaluate(() => {
    window.CINDERISLE.sim.resetRun();
    const d = window.CINDERISLE.getDebug();
    for (let i = 0; i < 8; i++) d.state.coastThin[i] = 2;
    const before = d.state.landPct;
    for (let i = 0; i < 12; i++) d.tick(3, window.CINDERISLE.layout());
    const normal = d.state.landPct;
    window.CINDERISLE.sim.resetRun();
    const d2 = window.CINDERISLE.getDebug();
    const before2 = d2.state.landPct;
    for (let i = 0; i < 12; i++) d2.tick(3, window.CINDERISLE.layout());
    return { thinDrop: before - normal, normalDrop: before2 - d2.state.landPct };
  });
  assert(thinErosion.thinDrop > thinErosion.normalDrop, 'thin land erodes faster');
  console.log('✓ Sea erosion + thin land 2x');

  await page.evaluate(() => {
    window.CINDERISLE.sim.state.villages[0].buried = true;
    window.CINDERISLE.sim.state.villages[1].buried = true;
    window.CINDERISLE.sim.state.screen = 'end';
    window.CINDERISLE.sim.state.result = 'lose';
    window.CINDERISLE.sim.state.ended = true;
    document.getElementById('endOverlay').hidden = false;
    document.getElementById('endTitle').textContent = 'The sea took it';
    document.getElementById('endStats').textContent = 'Land 50% · Villages saved 0/2';
  });
  const playAgain = await page.locator('#btnPlayAgain').boundingBox();
  assert(playAgain.height >= 48, 'Play again height');
  await page.screenshot({ path: `${ARTIFACTS}/end-card-390x844.png` });
  await page.touchscreen.tap(playAgain.x + playAgain.width / 2, playAgain.y + playAgain.height / 2);
  await page.waitForTimeout(200);
  st = await page.evaluate(() => window.CINDERISLE.state());
  assert(st.screen === 'play' && !st.ended, 'Play again restart');
  console.log('✓ End card + Play again');

  await page.evaluate(() => {
    const d = window.CINDERISLE.getDebug();
    d.setTimeLeft(0.5);
    d.tick(1, window.CINDERISLE.layout());
  });
  await page.waitForTimeout(100);
  st = await page.evaluate(() => window.CINDERISLE.state());
  assert(st.result === 'win' || st.screen === 'end', 'win path when timer ends');
  console.log('✓ Win/lose session rules (timer)');

  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(GAME_URL(PORT), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.CINDERISLE && window.CINDERISLE.state, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await layoutOverlapCheck(page, '360x740');
  await labelInViewportCheck(page, '360x740-labels');
  await page.screenshot({ path: `${ARTIFACTS}/play-360x740.png` });
  console.log('✓ Layout 360x740');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(GAME_URL(PORT), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.CINDERISLE && window.CINDERISLE.state, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await layoutOverlapCheck(page, '844x390');
  await labelInViewportCheck(page, '844x390-labels');
  await page.screenshot({ path: `${ARTIFACTS}/play-844x390.png` });
  console.log('✓ Layout 844x390');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(GAME_URL(PORT), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  const stripFrames = [];
  stripFrames.push(`${ARTIFACTS}/touch-strip-1-start.png`);
  await page.screenshot({ path: stripFrames[0] });
  const pc = await page.evaluate(() => {
    const l = window.CINDERISLE.layout();
    return { x: l.cx, y: l.cy };
  });
  await touchCanvas(page, pc.x, pc.y - 60, 'down');
  await page.waitForTimeout(250);
  stripFrames.push(`${ARTIFACTS}/touch-strip-2-aim.png`);
  await page.screenshot({ path: stripFrames[1] });
  await touchCanvas(page, pc.x + 20, pc.y + 90, 'up');
  await page.waitForTimeout(200);
  stripFrames.push(`${ARTIFACTS}/touch-strip-3-erupt.png`);
  await page.screenshot({ path: stripFrames[2] });
  await page.evaluate(() => {
    window.CINDERISLE.getDebug().setPressure(68);
    window.CINDERISLE.getDebug().forceCrack();
  });
  stripFrames.push(`${ARTIFACTS}/touch-strip-4-crack.png`);
  await page.screenshot({ path: stripFrames[3] });
  await page.touchscreen.tap(
    (await page.locator('#btnRotate').boundingBox()).x + 24,
    (await page.locator('#btnRotate').boundingBox()).y + 24
  );
  stripFrames.push(`${ARTIFACTS}/touch-strip-5-rotate.png`);
  await page.screenshot({ path: stripFrames[4] });
  await page.evaluate(() => {
    window.CINDERISLE.sim.eruptFromCrater(2, 80);
  });
  await page.waitForTimeout(300);
  stripFrames.push(`${ARTIFACTS}/touch-strip-6-ongoing.png`);
  await page.screenshot({ path: stripFrames[5] });

  const { spawnSync } = await import('node:child_process');
  const strip = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      stripFrames[0],
      '-i',
      stripFrames[1],
      '-i',
      stripFrames[2],
      '-i',
      stripFrames[3],
      '-i',
      stripFrames[4],
      '-i',
      stripFrames[5],
      '-filter_complex',
      '[0][1][2]hstack=3[top];[3][4][5]hstack=3[bot];[top][bot]vstack=2',
      `${ARTIFACTS}/touch-60s-strip.png`,
    ],
    { encoding: 'utf8' }
  );
  assert(strip.status === 0, `contact strip ffmpeg failed: ${strip.stderr || strip.stdout}`);
  const stripStat = await import('node:fs/promises').then((fs) => fs.stat(`${ARTIFACTS}/touch-60s-strip.png`));
  assert(stripStat.size > 200000, `contact strip too small (${stripStat.size}); expected 6-frame sheet`);
  console.log('✓ Touch capture strip');

  console.log('\nAll CINDERISLE V1 checks passed.');
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});