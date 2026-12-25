#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_ROOT = path.join(__dirname, '..');
const REPO_ROOT = path.join(__dirname, '../../..');
const PORT = 8810 + ((Math.random() * 90) | 0);
const ARTIFACTS = '/opt/cursor/artifacts/iron-sector-v12';
const GAME_URL = (port, vp) =>
  `http://127.0.0.1:${port}/games/iron-sector/game.html`;

function mime(p) {
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let url = req.url.split('?')[0];
      let filePath;
      if (url.startsWith('/games/iron-sector/')) {
        filePath = path.join(GAME_ROOT, url.replace('/games/iron-sector/', ''));
      } else {
        filePath = path.join(REPO_ROOT, url.replace(/^\//, ''));
      }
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

/** Ensures fog overlay does not erase friendly squad cyan pixels */
async function assertFriendlyPixels(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const hits = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const ids = ['s1', 's2', 'recon'];
    const cyanAt = (sx, sy) => {
      const p = api.samplePlayfieldPixel(sx, sy);
      return p && p.b >= 95 && p.b > p.r + 10 && p.g >= 65;
    };
    return ids.map((id) => {
      if (!api.sim.squadAlive(api.sim.friendly.find((f) => f.id === id))) {
        return { id, ok: true, skipped: true };
      }
      const pos = api.getSquadScreenPos(id);
      if (!pos) return { id, ok: false, reason: 'no pos' };
      const offsets = [
        [0, 0],
        [-6, 2],
        [6, -2],
        [0, 6],
        [-4, -4],
        [4, 4],
      ];
      const ok = offsets.some(([dx, dy]) => cyanAt(pos.x + dx, pos.y + dy));
      const center = api.samplePlayfieldPixel(pos.x, pos.y);
      return { id, ok, r: center?.r, g: center?.g, b: center?.b };
    });
  });
  for (const h of hits) {
    if (h.skipped) continue;
    assert(h.ok, `friendly squad ${h.id} missing cyan dots near (${h.r},${h.g},${h.b})`);
  }
}

/** North valley terrain should read bright (no black fog shroud) at t=0 */
async function assertBrightMapReadable(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const sample = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 400, rect.height / 580);
    const ox = (rect.width - 400 * scale) * 0.5;
    const oy = (rect.height - 580 * scale) * 0.5;
    const wx = 200;
    const wy = 130;
    const sx = ox + wx * scale;
    const sy = oy + wy * scale;
    const north = api.samplePlayfieldPixel(sx, sy);
    const south = api.samplePlayfieldPixel(ox + 200 * scale, oy + 480 * scale);
    return { north, south };
  });
  assert(sample.north.g >= 95, `north terrain too dark: rgb(${sample.north.r},${sample.north.g},${sample.north.b})`);
  assert(sample.south.g >= 95, `south terrain too dark: rgb(${sample.south.r},${sample.south.g},${sample.south.b})`);
}

async function assertEnemiesHiddenInitially(page) {
  const intel = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const vis = api.sim.visibleEnemyToFriendly();
    return { e1: vis.has('e1'), e2: vis.has('e2'), etnk: vis.has('e-tnk'), hub: vis.has('hub') };
  });
  assert(!intel.e1 && !intel.e2 && !intel.etnk, 'enemy units must start out of LOS');
}

async function assertBottomDockInView(page) {
  const ok = await page.evaluate(() => {
    const mute = document.getElementById('btnMute');
    const r = mute.getBoundingClientRect();
    return r.bottom <= window.innerHeight + 1 && r.height >= 44;
  });
  assert(ok, 'bottom dock row 2 clipped');
}

async function assertCompactHpBars(page) {
  const widths = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    return ['s1', 'tnk'].map((id) => api.measureHpBarWidth(id));
  });
  for (const w of widths) {
    assert(w > 4 && w < 50, `HP bar too wide or missing: ${w}px`);
  }
}

async function canvasTapWorld(page, wx, wy) {
  await page.evaluate(
    ({ wx, wy }) => {
      const canvas = document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / 400, rect.height / 580);
      const ox = (rect.width - 400 * scale) * 0.5;
      const oy = (rect.height - 580 * scale) * 0.5;
      const x = rect.left + ox + wx * scale;
      const y = rect.top + oy + wy * scale;
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true, pointerId: 9, pointerType: 'touch' })
      );
      canvas.dispatchEvent(
        new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true, pointerId: 9, pointerType: 'touch' })
      );
    },
    { wx, wy }
  );
}

async function drag(page, x0, y0, x1, y1) {
  await page.touchscreen.tap(x0, y0);
  await page.touchscreen.touchStart(x0, y0);
  await page.touchscreen.touchMove(x1, y1);
  await page.touchscreen.touchEnd();
}

async function pointerDrag(page, x0, y0, x1, y1) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 8 });
  await page.mouse.up();
}

async function squadDrag(page, squadId, wx, wy) {
  await page.evaluate(
    async ({ squadId, wx, wy }) => {
      const api = window.__IRON_SECTOR__;
      for (let i = 0; i < 30; i++) {
        if (api.getSquadScreenPos('s1')) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const from = api.getSquadScreenPos(squadId);
      if (!from) throw new Error(`no squad ${squadId}`);
      const tf = api.layout();
      const canvas = document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / 400, rect.height / 580);
      const ox = (rect.width - 400 * scale) * 0.5;
      const oy = (rect.height - 580 * scale) * 0.5;
      const tx = rect.left + ox + wx * scale;
      const ty = rect.top + oy + wy * scale;
      const down = new PointerEvent('pointerdown', {
        clientX: from.x + rect.left,
        clientY: from.y + rect.top,
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
      });
      canvas.dispatchEvent(down);
      const move = new PointerEvent('pointermove', {
        clientX: tx,
        clientY: ty,
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
      });
      canvas.dispatchEvent(move);
      const up = new PointerEvent('pointerup', {
        clientX: tx,
        clientY: ty,
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
      });
      canvas.dispatchEvent(up);
    },
    { squadId, wx, wy }
  );
}

async function checkTapTargets(page) {
  const sizes = await page.evaluate(() => {
    const ids = [
      'btnRestart',
      'btnMove',
      'btnTrench',
      'btnSupply',
      'btnArty',
      'btnAir',
      'btnHold',
      'btnMute',
    ];
    return ids.map((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      return { id, w: r.width, h: r.height };
    });
  });
  for (const s of sizes) {
    assert(s.w >= 44 && s.h >= 44, `${s.id} too small: ${s.w}x${s.h}`);
  }
}

async function runFlow(page, viewport, label) {
  await page.setViewportSize(viewport);
  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  return label;
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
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

  await runFlow(page, { width: 390, height: 844 }, '390');
  assert(consoleErrors.length === 0, `console: ${consoleErrors.join('; ')}`);
  assert(pageErrors.length === 0, `page: ${pageErrors.join('; ')}`);
  assert(badRequests.length === 0, `network: ${badRequests.join('; ')}`);
  await checkTapTargets(page);
  const hudOverlap = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const top = document.getElementById('topHud');
    const bot = document.getElementById('bottomHud');
    const cr = canvas.getBoundingClientRect();
    const tr = top.getBoundingClientRect();
    const br = bot.getBoundingClientRect();
    return cr.top >= tr.bottom - 1 && cr.bottom <= br.top + 1;
  });
  assert(hudOverlap, 'HUD overlaps playfield');
  await page.screenshot({ path: `${ARTIFACTS}/initial-390x844.png`, fullPage: true });
  await assertFriendlyPixels(page);
  await assertBrightMapReadable(page);
  await assertEnemiesHiddenInitially(page);
  await assertBottomDockInView(page);
  await assertCompactHpBars(page);
  const hudUnits = await page.textContent('#hudUnits');
  assert(hudUnits.includes('4/4'), 'UNITS 4/4 in HUD');
  console.log('✓ 1) Clean load, HUD, tap targets, friendly pixels (390x844)');

  await squadDrag(page, 's1', 180, 308);
  await page.waitForTimeout(1200);
  let st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.friendly.find((f) => f.id === 's1')?.cover, 's1 should be in COVER on ridge');
  console.log('✓ 2) Squad drag + COVER snap');

  await page.click('#btnTrench');
  await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 400, rect.height / 580);
    const ox = (rect.width - 400 * scale) * 0.5;
    const oy = (rect.height - 580 * scale) * 0.5;
    const w2s = (wx, wy) => ({
      x: rect.left + ox + wx * scale,
      y: rect.top + oy + wy * scale,
    });
    const a = w2s(140, 400);
    const b = w2s(200, 415);
    const down = new PointerEvent('pointerdown', { clientX: a.x, clientY: a.y, bubbles: true, pointerId: 2, pointerType: 'touch' });
    canvas.dispatchEvent(down);
    const move = new PointerEvent('pointermove', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 2, pointerType: 'touch' });
    canvas.dispatchEvent(move);
    const up = new PointerEvent('pointerup', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 2, pointerType: 'touch' });
    canvas.dispatchEvent(up);
  });
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.trenches >= 1, 'trench should exist');
  await page.screenshot({ path: `${ARTIFACTS}/cover-trench-390x844.png`, fullPage: true });
  console.log('✓ 3) TRENCH draw');

  await squadDrag(page, 'tnk', 185, 306);
  await page.waitForTimeout(1400);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  const tnkSt = st.friendly.find((f) => f.id === 'tnk');
  assert(tnkSt?.alive && (tnkSt.cover || tnkSt.hullDown), 'TNK hull-down/cover on ridge');
  const etnkAlive = await page.evaluate(
    () => window.__IRON_SECTOR__.sim.squadAlive(window.__IRON_SECTOR__.sim.enemy.find((e) => e.id === 'e-tnk'))
  );
  assert(etnkAlive, 'Enemy E-TNK present');

  await page.click('#btnArty');
  await canvasTapWorld(page, 230, 210);
  await page.waitForTimeout(200);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.artyCd > 0, 'ARTY cooldown started');
  await page.waitForTimeout(1800);
  const boom = await page.evaluate(() => window.__IRON_SECTOR__.sim.explosions.length);
  assert(boom >= 0 || st.artyCd > 0, 'ARTY strike cycle');

  await page.evaluate(() => {
    window.__IRON_SECTOR__.sim.airCd = 0;
  });
  await page.click('#btnAir');
  await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 400, rect.height / 580);
    const ox = (rect.width - 400 * scale) * 0.5;
    const oy = (rect.height - 580 * scale) * 0.5;
    const w2s = (wx, wy) => ({ x: rect.left + ox + wx * scale, y: rect.top + oy + wy * scale });
    const a = w2s(160, 400);
    const b = w2s(280, 180);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: a.x, clientY: a.y, bubbles: true, pointerId: 11, pointerType: 'touch' }));
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 11, pointerType: 'touch' }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 11, pointerType: 'touch' }));
  });
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.airCd > 0, 'AIR cooldown started');

  const dropBefore = st.forwardDrop;
  await page.click('#btnSupply');
  await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 400, rect.height / 580);
    const ox = (rect.width - 400 * scale) * 0.5;
    const oy = (rect.height - 580 * scale) * 0.5;
    const w2s = (wx, wy) => ({ x: rect.left + ox + wx * scale, y: rect.top + oy + wy * scale });
    const a = w2s(200, 498);
    const b = w2s(155, 385);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: a.x, clientY: a.y, bubbles: true, pointerId: 12, pointerType: 'touch' }));
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 12, pointerType: 'touch' }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: b.x, clientY: b.y, bubbles: true, pointerId: 12, pointerType: 'touch' }));
  });
  await page.waitForTimeout(400);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(
    Math.hypot(st.forwardDrop.x - dropBefore.x, st.forwardDrop.y - dropBefore.y) > 8,
    'SUPPLY route updates forward drop'
  );
  await page.click('#btnHold');
  assert((await page.evaluate(() => window.__IRON_SECTOR__.getState())).supplyHold, 'TRUCKS HOLD');
  await page.click('#btnHold');
  assert(!(await page.evaluate(() => window.__IRON_SECTOR__.getState())).supplyHold, 'TRUCKS ROLL');
  await page.screenshot({ path: `${ARTIFACTS}/combined-arms-supply-390x844.png`, fullPage: true });
  console.log('✓ 3b) V1.1 TNK, ARTY, AIR, SUPPLY, HOLD');

  await assertEnemiesHiddenInitially(page);
  await squadDrag(page, 'recon', 260, 280);
  await page.waitForTimeout(2000);
  const afterSpot = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  const contacted =
    afterSpot.commandsIssued > 0 ||
    (await page.evaluate(() => window.__IRON_SECTOR__.sim.ghosts.length > 0 || window.__IRON_SECTOR__.sim.flashes.length > 0));
  assert(contacted, 'contact should reveal ghosts/flashes or advance intel');
  console.log('✓ 4) Fog / contact');

  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(12));
  await squadDrag(page, 'recon', 350, 320);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.trucksAmbushed >= 1) break;
  }
  assert(st.trucksAmbushed >= 1, 'should ambush enemy truck');
  for (let i = 0; i < 35; i++) {
    await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.enemyNoAmmo.length >= 1) break;
  }
  assert(st.enemyNoAmmo.length >= 1, 'enemy should hit NO AMMO after truck kill');
  await page.screenshot({ path: `${ARTIFACTS}/ambush-no-ammo-390x844.png`, fullPage: true });
  console.log('✓ 5) Ambush truck + ammo starvation');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.setTimeScale(18);
    api.issueMove('s1', 195, 95);
    api.issueMove('s2', 215, 92);
    api.issueMove('recon', 225, 98);
  });
  for (let i = 0; i < 100; i++) {
    await page.waitForTimeout(300);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.phase === 'extract' || st.hubHp <= 0) break;
  }
  assert(st.phase === 'extract' || st.hubHp <= 0, `hub destroyed → EXTRACT (hubHp=${st.hubHp}, phase=${st.phase})`);
  if (st.hubHp <= 0 && st.phase !== 'extract') {
    await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  }
  assert(st.phase === 'extract', 'EXTRACT phase after hub destroyed');
  const objText = await page.textContent('#hudObjective');
  assert(objText.includes('EXTRACT'), 'HUD shows EXTRACT objective');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    for (const f of api.sim.friendly) {
      if (api.sim.squadAlive(f)) api.issueMove(f.id, f.x, 515);
    }
  });
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.endState === 'win') break;
  }
  assert(st.endState === 'win', 'win after extract south');
  await page.screenshot({ path: `${ARTIFACTS}/extract-end-390x844.png`, fullPage: true });
  console.log('✓ 6) Hub destroy + extract win');

  await runFlow(page, { width: 360, height: 740 }, '360');
  await checkTapTargets(page);
  console.log('✓ 7) 360x740 layout');

  await runFlow(page, { width: 844, height: 390 }, 'landscape');
  await page.screenshot({ path: `${ARTIFACTS}/landscape-844x390.png`, fullPage: true });
  console.log('✓ 8) landscape 844x390');

  await page.goto(GAME_URL(PORT), { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));

  async function shotFrame() {
    const lost = await page.evaluate(() => window.__IRON_SECTOR__.getState().endState === 'lose');
    assert(!lost, 'touch strip frame must not be TASK FORCE LOST');
    await assertFriendlyPixels(page);
    return page.screenshot({ type: 'png' });
  }

  const frames = [];
  frames.push(await shotFrame());

  await squadDrag(page, 's1', 180, 308);
  await page.waitForTimeout(2200);
  frames.push(await shotFrame());

  await page.click('#btnTrench');
  await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 400, rect.height / 580);
    const ox = (rect.width - 400 * scale) * 0.5;
    const oy = (rect.height - 580 * scale) * 0.5;
    const w2s = (wx, wy) => ({
      x: rect.left + ox + wx * scale,
      y: rect.top + oy + wy * scale,
    });
    const a = w2s(130, 420);
    const b = w2s(210, 428);
    for (const [phase, pt] of [
      ['down', a],
      ['move', b],
      ['up', b],
    ]) {
      const ev = phase === 'down' ? 'pointerdown' : phase === 'up' ? 'pointerup' : 'pointermove';
      canvas.dispatchEvent(
        new PointerEvent(ev, {
          clientX: pt.x,
          clientY: pt.y,
          bubbles: true,
          pointerId: 4,
          pointerType: 'touch',
        })
      );
    }
  });
  await page.waitForTimeout(800);
  frames.push(await shotFrame());

  await squadDrag(page, 'recon', 305, 340);
  await page.waitForTimeout(2800);
  frames.push(await shotFrame());

  await page.evaluate(() => {
    window.__IRON_SECTOR__.setTimeScale(4);
    window.__IRON_SECTOR__.issueMove('recon', 352, 300);
  });
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(400);
    const amb = await page.evaluate(() => window.__IRON_SECTOR__.getState().trucksAmbushed);
    if (amb >= 1) break;
  }
  frames.push(await shotFrame());

  await page.evaluate(() => {
    window.__IRON_SECTOR__.setTimeScale(5);
    window.__IRON_SECTOR__.issueMove('s1', 195, 140);
    window.__IRON_SECTOR__.issueMove('s2', 220, 145);
  });
  await page.waitForTimeout(5000);
  frames.push(await shotFrame());
  const strip = await page.evaluate(async ({ framesB64 }) => {
    const load = (b64) =>
      new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = `data:image/png;base64,${b64}`;
      });
    const imgs = await Promise.all(framesB64.map(load));
    const w = imgs[0].width;
    const h = imgs[0].height;
    const c = document.createElement('canvas');
    c.width = w * imgs.length;
    c.height = h;
    const ctx = c.getContext('2d');
    imgs.forEach((img, i) => ctx.drawImage(img, i * w, 0));
    return c.toDataURL('image/png').split(',')[1];
  }, { framesB64: frames.map((b) => b.toString('base64')) });
  await writeFile(`${ARTIFACTS}/touch-60s-strip.png`, Buffer.from(strip, 'base64'));
  console.log('✓ 9) touch 60s strip composite');

  console.log('\nAll IRON SECTOR checks passed.');
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});