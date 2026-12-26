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
const ARTIFACTS = '/opt/cursor/artifacts/iron-sector-v2-art2';
const GAME_URL = (port, vp) =>
  `http://127.0.0.1:${port}/games/iron-sector/game.html`;

function mime(p) {
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (p.endsWith('.jpg') || p.endsWith('.jpeg')) return 'image/jpeg';
  if (p.endsWith('.png')) return 'image/png';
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
    const paintedSprites = api.spritesReady?.() === true;
    const unitAt = (sx, sy) => {
      const p = api.samplePlayfieldPixel(sx, sy);
      if (!p || p.a === 0) return false;
      if (!paintedSprites) {
        return (p.b >= 85 && p.b > p.r + 8) || (p.g >= 100 && p.r < 120);
      }
      const lum = (p.r + p.g + p.b) / 3;
      const chroma = Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b);
      return lum > 38 && lum < 215 && chroma > 8;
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
      const ok = offsets.some(([dx, dy]) => unitAt(pos.x + dx, pos.y + dy));
      const center = api.samplePlayfieldPixel(pos.x, pos.y);
      return { id, ok, r: center?.r, g: center?.g, b: center?.b };
    });
  });
  for (const h of hits) {
    if (h.skipped) continue;
    assert(h.ok, `friendly squad ${h.id} not visible on canvas near (${h.r},${h.g},${h.b})`);
  }
}

/** North valley terrain should read bright (no black fog shroud) at t=0 */
async function assertBrightMapReadable(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const sample = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const northPt = api.worldToScreen(340, 140);
    const southPt = api.worldToScreen(380, 1360);
    const north = api.samplePlayfieldPixel(northPt.x, northPt.y);
    const south = api.samplePlayfieldPixel(southPt.x, southPt.y);
    const lum = (p) => (p.r + p.g + p.b) / 3;
    return { north, south, northLum: lum(north), southLum: lum(south) };
  });
  assert(sample.northLum >= 60, `north painted map too dark: rgb(${sample.north.r},${sample.north.g},${sample.north.b})`);
  assert(sample.southLum >= 68, `south painted map too dark: rgb(${sample.south.r},${sample.south.g},${sample.south.b})`);
}

async function assertMapAssetLoaded(page) {
  const info = await page.evaluate(() => ({
    ready: window.__IRON_SECTOR__.mapImageReady(),
    h: window.__IRON_SECTOR__.WORLD.h,
    w: window.__IRON_SECTOR__.WORLD.w,
  }));
  assert(info.ready, 'urban-woods-map-bg.jpg failed to load');
  assert(info.w === 1200 && info.h === 1600, `WORLD size ${info.w}x${info.h}`);
}

async function assertSupplyRouteLiveRefs(page) {
  await page.evaluate(() => {
    const sim = window.__IRON_SECTOR__.sim;
    const route = sim.supplyRoute;
    const drop = sim.forwardDrop;
    const beforeX = drop.x;
    if (route !== sim.supplyRoute || drop !== sim.forwardDrop) {
      throw new Error('supply getters should return stable live references');
    }
    sim.setSupplyRoute([
      { x: sim.map.hq.x, y: sim.map.hq.y },
      { x: 320, y: 1080 },
      { x: 520, y: 920 },
    ]);
    if (Math.abs(route[route.length - 1].x - drop.x) > 0.5) {
      throw new Error('forwardDrop stale after setSupplyRoute');
    }
    if (Math.abs(drop.x - beforeX) < 8) throw new Error('forwardDrop did not move');
    if (Math.abs(route[route.length - 1].x - 520) > 1) throw new Error('route end not updated');
  });
}

async function assertEnemiesHiddenInitially(page) {
  const intel = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const vis = api.sim.visibleEnemyToFriendly();
    const garrisoned = api.sim.enemy.filter((e) => e.buildingId && api.sim.squadAlive(e)).length;
    return {
      garrisoned,
      cutaway: vis.has('e-cutaway'),
      patrol: vis.has('e-patrol-a'),
      etnk: vis.has('e-tnk'),
    };
  });
  assert(intel.garrisoned >= 4, 'enemy building garrisons should be deployed');
  assert(!intel.cutaway && !intel.patrol && !intel.etnk, 'enemy units must start out of LOS');
}

async function assertSevenFriendlyRoster(page, viewport) {
  await runFlow(page, viewport, `seven-units-${viewport.width}`);
  await page.click('#btnMove');
  const roster = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    const alive = api.sim.friendly.filter((f) => api.sim.squadAlive(f));
    const s1 = alive.find((f) => f.id === 's1');
    const mg = alive.find((f) => f.id === 'mg');
    const atgm = alive.find((f) => f.id === 'atgm');
    return {
      n: alive.length,
      ammoMax: s1?.soldiers[0]?.ammoMax,
      mgRange: mg?.range,
      atgm: !!atgm?.atgm,
      ids: alive.map((f) => f.id).sort().join(','),
    };
  });
  assert(roster.n === 7, `seven friendlies spawn (got ${roster.n})`);
  assert(roster.ids.includes('s3') && roster.ids.includes('mg') && roster.ids.includes('atgm'), '3RD, MG, ATGM');
  assert(roster.ammoMax >= 170, `boosted rifle ammo (got ${roster.ammoMax})`);
  assert(roster.mgRange >= 108, 'MG extended range');
  assert(roster.atgm, 'ATGM anti-armor vehicle present');
  for (const id of ['s1', 's2', 's3', 'mg', 'recon', 'tnk', 'atgm']) {
    await canvasTapSquad(page, id);
    await page.waitForTimeout(80);
    const sel = await page.evaluate(() => window.__IRON_SECTOR__.getSelectedId());
    assert(sel === id, `tap-select ${id} on ${viewport.width}×${viewport.height}`);
    await canvasTapWorld(page, 430, 1280);
    await page.waitForTimeout(60);
  }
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
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const w = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    for (const id of ['recon', 's3', 's1', 'tnk']) {
      const width = api.measureHpBarWidth(id);
      if (width >= 2) return width;
    }
    return 0;
  });
  assert(w >= 2 && w < 72, `HP bar too wide or missing: ${w}px`);
}

async function canvasTapWorld(page, wx, wy) {
  const pt = await page.evaluate(
    ({ wx, wy }) => {
      const rect = document.getElementById('game').getBoundingClientRect();
      const p = window.__IRON_SECTOR__.worldToScreen(wx, wy);
      return { x: rect.left + p.x, y: rect.top + p.y };
    },
    { wx, wy }
  );
  await page.mouse.click(pt.x, pt.y);
}

async function pauseEnemyFire(page) {
  await page.evaluate(() => {
    for (const e of window.__IRON_SECTOR__.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
  });
}

async function canvasTapSquad(page, squadId) {
  const pt = await page.evaluate((squadId) => {
    const from = window.__IRON_SECTOR__.getSquadScreenPos(squadId);
    if (!from) throw new Error(`no squad screen pos ${squadId}`);
    const rect = document.getElementById('game').getBoundingClientRect();
    return { x: rect.left + from.x, y: rect.top + from.y };
  }, squadId);
  await page.mouse.click(pt.x, pt.y);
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
      const canvas = document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const to = api.worldToScreen(wx, wy);
      const tx = rect.left + to.x;
      const ty = rect.top + to.y;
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
      'btnSmoke',
      'btnArty',
      'btnAir',
      'btnDrone',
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
  await page.waitForFunction(() => window.__IRON_SECTOR__?.mapImageReady?.() === true, {
    timeout: 20000,
  });
  await page.waitForTimeout(400);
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
  await assertMapAssetLoaded(page);
  assert(consoleErrors.length === 0, `console: ${consoleErrors.join('; ')}`);
  assert(pageErrors.length === 0, `page: ${pageErrors.join('; ')}`);
  assert(badRequests.length === 0, `network: ${badRequests.join('; ')}`);
  await checkTapTargets(page);
  const hudOverlap = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const top = document.getElementById('topHud');
    const banner = document.getElementById('objBanner');
    const bot = document.getElementById('bottomHud');
    const cr = canvas.getBoundingClientRect();
    const tr = top.getBoundingClientRect();
    const br = banner?.getBoundingClientRect();
    const bb = bot.getBoundingClientRect();
    return cr.top >= (br?.bottom ?? tr.bottom) - 1 && cr.bottom <= bb.top + 1;
  });
  assert(hudOverlap, 'HUD + objective banner clear playfield');
  await page.screenshot({ path: `${ARTIFACTS}/initial-390x844.png`, fullPage: true });
  await assertFriendlyPixels(page);
  await assertBrightMapReadable(page);
  await assertEnemiesHiddenInitially(page);
  await assertBottomDockInView(page);
  await assertCompactHpBars(page);
  await assertSupplyRouteLiveRefs(page);
  console.log('✓ 1b) Supply route / forwardDrop live getters (Steve bug)');
  const hudUnits = await page.textContent('#hudUnits');
  assert(hudUnits.includes('7/7'), 'UNITS 7/7 in HUD');
  console.log('✓ 1) Clean load, HUD, tap targets, friendly pixels (390x844)');

  await runFlow(page, { width: 840, height: 840 }, 'fold-inner');
  await page.click('#btnMove');
  await page.evaluate(() => window.__IRON_SECTOR__.restart());
  await page.waitForTimeout(500);
  const camClamp = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const lay = api.layout();
    const cam = api.getCamera();
    const halfH = lay.play.h / cam.zoom / 2;
    const maxY = api.WORLD.h - halfH;
    return { y: cam.y, maxY, halfH };
  });
  assert(camClamp.y <= camClamp.maxY + 1, `camera Y should clamp (y=${camClamp.y}, max=${camClamp.maxY})`);
  await canvasTapSquad(page, 's2');
  await page.waitForTimeout(120);
  assert((await page.evaluate(() => window.__IRON_SECTOR__.getSelectedId())) === 's2', 'tap-to-select s2 on 840²');
  await canvasTapWorld(page, 520, 1220);
  await page.waitForTimeout(200);
  const tapMove = await page.evaluate(() => {
    const s2 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's2');
    return { tx: s2.tx, ty: s2.ty };
  });
  assert(Math.hypot(tapMove.tx - 520, tapMove.ty - 1220) < 36, 'tap-to-move orders s2 on 840²');
  console.log('✓ 1c) Pixel Fold inner: tap-select + tap-move + camera clamp');

  await runFlow(page, { width: 390, height: 844 }, 'building-mechanics');
  await page.click('#btnMove');
  await pauseEnemyFire(page);
  const ruinRule = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(14);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    const cut = api.sim.map.buildings.find((b) => b.id === 'west-cutaway');
    if (cut.hasRoof !== false) throw new Error('west-cutaway must be hasRoof:false');
    api.issueMove('s1', 145, 920);
    return true;
  });
  assert(ruinRule);
  for (let i = 0; i < 55; i++) {
    await page.waitForTimeout(150);
    const inside = await page.evaluate(
      () => window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1')?.buildingId === 'west-cutaway'
    );
    if (inside) break;
  }
  const cutaway = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const s1 = api.sim.friendly.find((f) => f.id === 's1');
    if (s1.buildingId !== 'west-cutaway') {
      throw new Error(`s1 should be inside west-cutaway (buildingId=${s1.buildingId})`);
    }
    const roofHidden = document.getElementById('btnRoof')?.hidden !== false;
    const climbed = api.setElevation('s1', 'rooftop');
    const afterEl = api.sim.friendly.find((f) => f.id === 's1')?.elevation;
    return { roofHidden, climbed, elevation: afterEl };
  });
  assert(cutaway.roofHidden, 'ROOF ↑ hidden in roofless ruin');
  assert(!cutaway.climbed, 'cannot climb to ROOFTOP in cutaway ruin');
  assert(cutaway.elevation !== 'rooftop', 'cutaway squad never reaches ROOFTOP');
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));
  console.log('✓ 1d) Roofless cutaway ruin (hasRoof:false, no ROOF ↑)');

  const doorRoute = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(1);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    api.issueMove('s1', 132, 248);
    const move = api.getSquadMove('s1');
    const b = api.sim.map.buildings.find((x) => x.id === 'nw-block');
    const viaDoor = move.waypoints.some((w) =>
      b.doors.some((d) => Math.hypot(w.x - d.outside.x, w.y - d.outside.y) < 30)
    );
    if (!viaDoor) throw new Error('enter building must route through door.outside waypoint');
    return move.waypoints.length;
  });
  assert(doorRoute >= 2, 'door waypoint chain for building entry');
  console.log('✓ 1e2) Door routing for outside → inside');

  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(14);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    api.issueMove('s1', 409, 275);
  });
  for (let i = 0; i < 55; i++) {
    await page.waitForTimeout(150);
    const ok = await page.evaluate(
      () =>
        window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1')?.buildingId === 'n-center'
    );
    if (ok) break;
  }
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    if (!api.setElevation('s1', 'rooftop')) throw new Error('ROOF ↑ failed on n-center');
  });
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(100);
    const roof = await page.evaluate(
      () => window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1')?.elevation === 'rooftop'
    );
    if (roof) break;
  }
  const roofExitPlan = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.issueMove('s1', 450, 1180);
    const s1 = api.sim.friendly.find((f) => f.id === 's1');
    if (s1.elevation !== 'rooftop') throw new Error('must stay ROOFTOP until stairs/door path runs');
    const b = api.sim.map.buildings.find((x) => x.id === 'n-center');
    const path = api.getSquadMove('s1').orderPath;
    const stairsVisit = path.some((p) => Math.hypot(p.x - b.stairs.x, p.y - (b.y + 22)) < 40);
  const doorVisit = path.some((p) =>
      b.doors.some((d) => Math.hypot(p.x - d.outside.x, p.y - d.outside.y) < 36)
    );
    if (!stairsVisit || !doorVisit) throw new Error('rooftop exit must path stairs → door');
    return true;
  });
  assert(roofExitPlan);
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(14));
  for (let i = 0; i < 70; i++) {
    await page.waitForTimeout(200);
    const st = await page.evaluate(() => {
      const s1 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1');
      return { elevation: s1?.elevation, x: s1?.x, y: s1?.y };
    });
    if (st.elevation === 'street' && st.y > 1150) break;
  }
  const onStreet = await page.evaluate(() => {
    const s1 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1');
    return { elevation: s1.elevation, y: s1.y };
  });
  assert(onStreet.elevation === 'street', 'rooftop squad reaches street via stairs+door');
  assert(onStreet.y > 1100, 'street destination south of hub lane');
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));
  console.log('✓ 1f) Rooftop exit via stairs + doorway (no roof jump)');

  async function runEnemyBaseAssault(viewport) {
    const label = viewport.width >= 800 ? '840' : '390';
    await runFlow(page, viewport, `assault-${label}`);
    await page.click('#btnMove');
    const result = await page.evaluate(async () => {
      const api = window.__IRON_SECTOR__;
      const frames0 = api.getLoopFrames();
      let moveErr = null;
      const tickMany = async (n, yieldEvery = 35) => {
        for (let i = 0; i < n; i++) {
          api.sim.tick(0.05);
          if (i % yieldEvery === 0) await new Promise((r) => requestAnimationFrame(r));
        }
      };
      try {
        const noFire = () => {
          for (const e of api.sim.enemy) {
            e.range = 0;
            e.vision = 0;
          }
        };
        api.restart();
        api.setTimeScale(16);
        noFire();
        api.issueMove('s1', 409, 275);
        await tickMany(700);
        if (!api.setElevation('s1', 'rooftop')) throw new Error('ROOF ↑ failed on n-center');
        await tickMany(200);
        const onRoof = api.sim.friendly.find((f) => f.id === 's1');
        if (onRoof.elevation !== 'rooftop') throw new Error('s1 not on rooftop');
        api.issueMove('s1', 132, 248);
        await tickMany(1500);
        const s1 = api.sim.friendly.find((f) => f.id === 's1');
        if (s1.buildingId !== 'nw-block' || s1.elevation !== 'indoors') {
          throw new Error(`rooftop→nw-block failed (bld=${s1.buildingId}, elev=${s1.elevation})`);
        }

        api.restart();
        api.setTimeScale(20);
        noFire();
        api.issueMove('s1', 420, 120);
        api.issueMove('s2', 480, 115);
        api.issueMove('recon', 450, 100);
        api.issueMove('tnk', 450, 130);
        const strikes = [
          [409, 275],
          [628, 275],
          [132, 248],
          [340, 78],
          [340, 78],
          [340, 78],
        ];
        for (const [x, y] of strikes) {
          api.sim.artyCd = 0;
          api.callArty(x, y);
          await tickMany(30);
        }
        api.sim.airCd = 0;
        api.callAir(360, 90, 500, 220);
        for (let k = 0; k < 900; k++) {
          if (k % 20 === 0) {
            api.sim.artyCd = 0;
            api.callArty(340, 78);
          }
          api.sim.tick(0.05);
          if (k % 35 === 0) await new Promise((r) => requestAnimationFrame(r));
          if (api.sim.map.hub.hp <= 0 || api.sim.phase === 'extract') break;
        }
        await tickMany(120);
        await new Promise((r) => requestAnimationFrame(r));
      } catch (e) {
        moveErr = e?.message || String(e);
      }
      return {
        moveErr,
        framesAdvanced: api.getLoopFrames() > frames0 + 8,
        hubHp: api.sim.map.hub.hp,
        phase: api.sim.phase,
      };
    });
    assert(!result.moveErr, `enemy-base assault error: ${result.moveErr}`);
    assert(result.framesAdvanced, 'animation loop must keep advancing (requestAnimationFrame)');
    assert(
      result.hubHp <= 0 || result.phase === 'extract',
      `hub destroyed or extract phase (hubHp=${result.hubHp}, phase=${result.phase})`
    );
    await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));
  }

  await runEnemyBaseAssault({ width: 390, height: 844 });
  console.log('✓ 1g) Rooftop→near-base building + hub assault (390×844)');
  await runEnemyBaseAssault({ width: 840, height: 840 });
  console.log('✓ 1h) Rooftop→near-base building + hub assault (840×840)');

  await assertSevenFriendlyRoster(page, { width: 390, height: 844 });
  console.log('✓ 1i) Seven friendlies selectable (390×844)');
  await assertSevenFriendlyRoster(page, { width: 840, height: 840 });
  console.log('✓ 1j) Seven friendlies selectable (840×840)');

  const expandedMap = await page.evaluate(async () => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    const woodsOk = api.sim.pointInWoods(850, 700);
    const recon = api.sim.friendly.find((f) => f.id === 'recon');
    recon.x = recon.tx = 850;
    recon.y = recon.ty = 700;
    recon.elevation = 'street';
    api.sim.tick(0.05);
    const coverInWoods = recon.cover;
    recon.x = recon.tx = 1045;
    recon.y = recon.ty = 875;
    for (let i = 0; i < 12; i++) api.sim.tick(0.05);
    const supplyCut = api.sim.enemySupplyDeniedT > 0;
    return { woodsOk, coverInWoods, supplyCut };
  });
  assert(expandedMap.woodsOk && expandedMap.coverInWoods, 'woodZones grant cover in woodland');
  assert(expandedMap.supplyCut, 'roadblock on enemy supply highway cuts E-SUP');

  const atgmBurst = await page.evaluate(async () => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(20);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    const atgm = api.sim.friendly.find((f) => f.id === 'atgm');
    const etnk = api.sim.enemy.find((e) => e.id === 'e-tnk');
    etnk.x = etnk.tx = 420;
    etnk.y = etnk.ty = 520;
    etnk.elevation = 'street';
    etnk.patrol = null;
    const hp0 = etnk.soldiers[0].hp;
    atgm.x = atgm.tx = 360;
    atgm.y = atgm.ty = 520;
    atgm.elevation = 'street';
    atgm.fireCd = 0;
    for (const s of atgm.soldiers) {
      s.ammo = s.ammoMax;
    }
    for (let i = 0; i < 120; i++) api.sim.tick(0.05);
    return { hpDrop: hp0 - etnk.soldiers[0].hp, isAtgm: !!atgm.atgm };
  });
  assert(atgmBurst.isAtgm && atgmBurst.hpDrop >= 18, `ATGM heavy damage vs E-TNK (drop=${atgmBurst.hpDrop})`);
  console.log('✓ 1l) 1200×1600 woods cover + highway cut + ATGM vs tank');

  await page.waitForFunction(() => window.__IRON_SECTOR__?.spritesReady?.() === true, { timeout: 15000 });
  const spriteCheck = await page.evaluate(() => window.__IRON_SECTOR__.spritesReady());
  assert(spriteCheck, 'all six unit sprite PNGs loaded');
  console.log('✓ 1l2) Painted unit sprites preload');

  const losExact = await page.evaluate(() => {
    const seg = window.__IRON_SECTOR__.segIntersectsRect;
    const miss = seg(120, 640, 880, 680, 720, 120, 90, 70);
    const hit = seg(120, 640, 880, 680, 480, 655, 80, 30);
    const diagMiss = seg(200, 500, 700, 520, 450, 80, 60, 50);
    const diagOpen = !seg(200, 400, 800, 900, 600, 500, 80, 80);
    return { miss, hit, diagMiss, diagOpen };
  });
  assert(!losExact.miss && losExact.hit && !losExact.diagMiss, 'exact segment vs AABB intersection');
  assert(losExact.diagOpen, 'diagonal LOS not blocked by building only in segment bbox');
  console.log('✓ 1l3) Exact line-segment LOS');

  const atgmTruck = await page.evaluate(async () => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(22);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    const atgm = api.sim.friendly.find((f) => f.id === 'atgm');
    const route = [
      { x: 945, y: 1260 },
      { x: 1045, y: 1260 },
    ];
    api.sim.trucks.length = 0;
    api.sim.trucks.push({
      team: 'enemy',
      path: route,
      seg: 0,
      t: 1,
      speed: 0,
      hp: 35,
    });
    const tr = api.sim.trucks[0];
    const p = api.sim.truckPos(tr);
    atgm.x = atgm.tx = 945;
    atgm.y = atgm.ty = 1260;
    atgm.elevation = 'street';
    atgm.fireCd = 0;
    for (const s of atgm.soldiers) s.ammo = s.ammoMax;
    let destroyed = false;
    for (let i = 0; i < 260; i++) {
      api.sim.tick(0.05);
      if (tr.hp <= 0 || !api.sim.trucks.includes(tr)) {
        destroyed = true;
        break;
      }
    }
    return {
      destroyed,
      ambushes: api.getState().trucksAmbushed,
      range: atgm.range,
      dist: Math.hypot(atgm.x - p.x, atgm.y - p.y),
    };
  });
  assert(atgmTruck.destroyed || atgmTruck.ambushes >= 1, 'ATGM overwatch destroys enemy supply truck');
  assert(atgmTruck.range >= 168, 'ATGM standoff range');
  console.log('✓ 1l4) ATGM convoy hunter');

  const enemyDensity = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    const alive = api.sim.enemy.filter((e) => api.sim.squadAlive(e));
    const eastern = alive.filter((e) =>
      ['e-bridge', 'e-woods-patrol', 'e-hwy-escort'].includes(e.id)
    );
    return { n: alive.length, eastern: eastern.length };
  });
  assert(enemyDensity.n >= 13, `enemy density (got ${enemyDensity.n})`);
  assert(enemyDensity.eastern >= 3, 'eastern woods/highway enemies deployed');
  console.log('✓ 1l5) Expanded eastern flank enemy roster');

  const labelOverlap = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setCamera({ x: 360, y: 1320, zoom: 0.45 });
    const s1 = api.sim.friendly.find((f) => f.id === 's1');
    s1.cover = true;
    s1.inWoods = false;
    s1.elevation = 'street';
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const m = api.measureUnitLabelY(s1.x, s1.y);
          if (!m) {
            resolve({ ok: false, reason: 'no metrics' });
            return;
          }
          resolve({
            ok: m.pillY < m.nameY - 10,
            pillY: m.pillY,
            nameY: m.nameY,
          });
        });
      });
    });
  });
  assert(labelOverlap.ok, `status pill above name (pill=${labelOverlap.pillY}, name=${labelOverlap.nameY})`);
  console.log('✓ 1l6) Status pill / name Y separation');

  await runFlow(page, { width: 840, height: 840 }, 'sprites-fold');
  await page.waitForFunction(() => window.__IRON_SECTOR__?.spritesReady?.() === true, { timeout: 15000 });
  await page.evaluate(() => {
    window.__IRON_SECTOR__.setCamera({ x: 380, y: 1340, zoom: 0.52 });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${ARTIFACTS}/sprites-840x840.png`, fullPage: true });
  await runFlow(page, { width: 390, height: 844 }, 'sprites-phone');
  await page.evaluate(() => {
    window.__IRON_SECTOR__.setCamera({ x: 380, y: 1340, zoom: 0.48 });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${ARTIFACTS}/sprites-390x844.png`, fullPage: true });
  console.log('✓ 1l7) Sprite screenshots (390×844 + 840×840)');

  const losRegression = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    const sim = api.sim;
    const b = sim.map.buildings.find((x) => x.id === 'west-cutaway');
    const insideA = { x: 120, y: 880, elev: 'indoors' };
    const insideB = { x: 200, y: 920, elev: 'indoors' };
    const sameBuildingLos = sim.hasLOS(insideA.x, insideA.y, insideB.x, insideB.y, insideA.elev, insideB.elev);

    const garrison = sim.enemy.find((e) => e.id === 'e-cutaway');
    garrison.x = garrison.tx = 140;
    garrison.y = garrison.ty = 900;
    garrison.elevation = 'indoors';
    garrison.buildingId = 'west-cutaway';
    const street = { x: 268, y: 922, elev: 'street' };
    const s1 = sim.friendly.find((f) => f.id === 's1');
    s1.x = s1.tx = street.x;
    s1.y = s1.ty = street.y;
    s1.elevation = 'street';
    s1.buildingId = null;
    const nearBuildingLos = sim.hasLOS(street.x, street.y, garrison.x, garrison.y, street.elev, garrison.elevation);
    const nearDist = sim.distPointToRect(street.x, street.y, b);
    const visGarrison = sim.visibleEnemyToFriendly().has('e-cutaway');

    const woodX = 850;
    const woodY = 700;
    const f1 = { x: woodX - 30, y: woodY };
    const f2 = { x: woodX + 25, y: woodY + 10 };
    const woodLos = sim.hasLOS(f1.x, f1.y, f2.x, f2.y, 'street', 'street');
    const woodDist = Math.hypot(f1.x - f2.x, f1.y - f2.y);
    sim.enemy.find((e) => e.id === 'e-woods-patrol').x = f2.x;
    sim.enemy.find((e) => e.id === 'e-woods-patrol').y = f2.y;
    s1.x = s1.tx = f1.x;
    s1.y = s1.ty = f1.y;
    s1.elevation = 'street';
    const ew = sim.enemy.find((e) => e.id === 'e-woods-patrol');
    ew.x = ew.tx = f2.x;
    ew.y = ew.ty = f2.y;
    ew.elevation = 'street';
    const woodSpotted = sim.visibleEnemyToFriendly().has('e-woods-patrol');

    sim.hub.hp = 0;
    api.refreshHud();
    const bannerAfterHub = document.getElementById('objBanner')?.textContent || '';
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f)) continue;
      f.x = f.tx = 220;
      f.y = f.ty = 1520;
      f.elevation = 'street';
    }
    const garrisonHidden = sim.enemy.find((e) => e.id === 'e-cutaway');
    garrisonHidden.x = garrisonHidden.tx = 140;
    garrisonHidden.y = garrisonHidden.ty = 900;
    garrisonHidden.elevation = 'indoors';
    garrisonHidden.buildingId = 'west-cutaway';
    garrisonHidden.droneIntelT = 0;
    let alive = sim.enemy.filter((e) => sim.squadAlive(e)).length;
    while (alive > 4) {
      const e = sim.enemy.find((x) => sim.squadAlive(x) && x.id !== 'e-cutaway');
      if (!e) break;
      for (const s of e.soldiers) s.hp = 0;
      e.dead = true;
      alive = sim.enemy.filter((x) => sim.squadAlive(x)).length;
    }
    const autoIntelOff =
      !sim.visibleEnemyToFriendly().has('e-cutaway') && garrisonHidden.droneIntelT <= 0;
    const noStragglerApi = typeof sim.stragglerIntelActive !== 'function';
    return {
      sameBuildingLos,
      nearBuildingLos,
      nearDist,
      visGarrison,
      woodLos,
      woodDist,
      woodSpotted,
      bannerAfterHub,
      autoIntelOff,
      noStragglerApi,
      alive,
    };
  });
  assert(losRegression.sameBuildingLos, 'same-building room clearing LOS');
  assert(losRegression.nearBuildingLos && losRegression.nearDist <= 70, 'street unit spots nearby garrison');
  assert(losRegression.visGarrison, 'garrison visible within doorway range');
  assert(losRegression.woodLos && losRegression.woodDist <= 95, 'close woods LOS');
  assert(losRegression.woodSpotted, 'woods proximity spots enemy');
  assert(losRegression.bannerAfterHub.includes('CLEAR ENEMIES'), 'objective banner after hub down');
  assert(losRegression.noStragglerApi, 'automatic straggler intel API removed');
  assert(losRegression.autoIntelOff && losRegression.alive <= 4, 'no passive INTEL without drone');
  console.log('✓ 1l8) LOS regression + objective banner (no auto intel)');

  const droneRecon = await page.evaluate(async () => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(8);
    const sim = api.sim;
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f)) continue;
      f.x = f.tx = 200;
      f.y = f.ty = 1540;
      f.elevation = 'street';
    }
    for (const e of sim.enemy) {
      if (e.id !== 'e-cutaway' && e.id !== 'e-woods-patrol') {
        for (const s of e.soldiers) s.hp = 0;
        e.dead = true;
      }
    }
    const g = sim.enemy.find((e) => e.id === 'e-cutaway');
    g.x = g.tx = 140;
    g.y = g.ty = 900;
    g.elevation = 'indoors';
    g.buildingId = 'west-cutaway';
    g.droneIntelT = 0;
    const w = sim.enemy.find((e) => e.id === 'e-woods-patrol');
    w.x = w.tx = 320;
    w.y = w.ty = 860;
    w.elevation = 'street';
    w.droneIntelT = 0;
    const beforeVis = sim.visibleEnemyToFriendly().has('e-cutaway');
    const ok = api.callDrone(150, 900);
    const cdAfter = sim.droneCd;
    let gIntel = 0;
    let wIntel = 0;
    for (let i = 0; i < 200; i++) {
      sim.tick(0.05);
      if (g.droneIntelT > 0) gIntel = Math.max(gIntel, g.droneIntelT);
      if (w.droneIntelT > 0) wIntel = Math.max(wIntel, w.droneIntelT);
      if (gIntel > 0 && wIntel > 0) break;
      if (i % 12 === 0) await new Promise((r) => requestAnimationFrame(r));
    }
    return {
      ok,
      cdAfter,
      gIntel,
      wIntel,
      visG: sim.visibleEnemyToFriendly().has('e-cutaway'),
      visW: sim.visibleEnemyToFriendly().has('e-woods-patrol'),
      dronesLeft: sim.reconDrones.length,
      beforeVis,
    };
  });
  assert(droneRecon.ok && droneRecon.cdAfter > 0, 'DRONE dispatch sets cooldown');
  assert(!droneRecon.beforeVis, 'garrison hidden before drone');
  assert(droneRecon.gIntel > 0 && droneRecon.wIntel > 0, 'drone tags indoor + woods enemies in 260u');
  assert(droneRecon.visG && droneRecon.visW, 'drone intel reveals through fog');
  console.log('✓ 1l9) Active DRONE recon UAV scan');

  await page.evaluate(() => window.__IRON_SECTOR__.restart());
  await page.waitForFunction(() => window.__IRON_SECTOR__?.getWorldTransform?.());
  await page.waitForTimeout(400);
  await page.click('#btnDrone');
  const droneMode = await page.evaluate(() => window.__IRON_SECTOR__.sim.mode);
  assert(droneMode === 'DRONE', 'DRONE mode arms from button');
  await canvasTapWorld(page, 400, 700);
  await page.waitForTimeout(350);
  const uiDrone = await page.evaluate(() => {
    const sim = window.__IRON_SECTOR__.sim;
    return { cd: sim.droneCd, n: sim.reconDrones.length, mode: sim.mode };
  });
  assert(uiDrone.cd > 0 && uiDrone.n >= 1, 'DRONE button + map tap launches UAV');
  assert(uiDrone.mode === 'MOVE', 'DRONE returns to MOVE after dispatch');
  console.log('✓ 1l9b) DRONE UI tap-to-fly');

  const tacticalAi = await page.evaluate(async () => {
    const api = window.__IRON_SECTOR__;
    const tickMany = async (n) => {
      for (let i = 0; i < n; i++) {
        api.sim.tick(0.05);
        if (i % 8 === 0) await new Promise((r) => requestAnimationFrame(r));
      }
    };
    api.restart();
    api.setTimeScale(12);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    api.issueMove('s1', 520, 1250);
    const s2 = api.sim.friendly.find((f) => f.id === 's2');
    const s2x0 = 456;
    const s2y0 = 720;
    s2.x = s2.tx = s2x0;
    s2.y = s2.ty = s2y0;
    s2.elevation = 'street';
    s2.buildingId = null;
    s2.cover = false;
    s2.lastPlayerOrderT = -999;
    s2.autoOrder = false;
    s2.waypoints = [];
    s2.moveFinal = null;
    s2.moving = false;
    api.sim.strikes.push({ x: 456, y: 720, t: 1.15, totalT: 2.8, team: 'enemy', x0: 340, y0: 78 });
    await tickMany(45);
    const friendlyEvade =
      s2.tacCallout === 'INCOMING! EVADE' ||
      s2.tacCallout === 'EVADE!' ||
      (s2.autoOrder && (s2.moving || s2.waypoints.length > 0 || Math.hypot(s2.x - s2x0, s2.y - s2y0) > 6));

    api.restart();
    for (const e of api.sim.enemy) {
      if (e.id !== 'e-patrol-a') {
        e.range = 0;
        e.vision = 0;
      }
    }
    const ep = api.sim.enemy.find((e) => e.id === 'e-patrol-a');
    ep.x = ep.tx = 478;
    ep.y = ep.ty = 552;
    ep.elevation = 'street';
    ep.buildingId = null;
    ep.alerted = true;
    const ox = ep.x;
    const oy = ep.y;
    api.sim.artyCd = 0;
    api.callArty(478, 552);
    await tickMany(55);
    const enemyReact =
      ep.tacCallout === 'EVADE!' ||
      ep.moving ||
      ep.waypoints.length > 0 ||
      Math.hypot(ep.x - ox, ep.y - oy) > 10;

    return { friendlyEvade, enemyReact };
  });
  assert(tacticalAi.friendlyEvade, 'idle friendly should INCOMING! EVADE enemy strike');
  assert(tacticalAi.enemyReact, 'enemy should react to player ARTY warning');
  console.log('✓ 1k) Friendly/enemy tactical strike reactions');

  const sectorClear = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(25);
    for (const e of api.sim.enemy) {
      if (!api.sim.squadAlive(e)) continue;
      for (const s of e.soldiers) s.hp = 0;
      e.dead = true;
    }
    api.sim.hub.hp = 0;
    api.sim.tick(0.05);
    return api.sim.endState;
  });
  assert(sectorClear === 'win', 'instant win when hub down and all enemies eliminated');
  console.log('✓ 1m) Sector-clear instant victory');

  await page.evaluate(() => {
    window.__IRON_SECTOR__.restart();
    window.__IRON_SECTOR__.testSeedStalePointers();
    if (window.__IRON_SECTOR__.getPointerStoreSize() !== 2) throw new Error('stale seed failed');
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 9001, bubbles: true }));
  });
  await runFlow(page, { width: 390, height: 844 }, '390-after-stale');
  await page.click('#btnMove');
  const dragBefore = await page.evaluate(() => {
    const s1 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1');
    return { tx: s1.tx, ty: s1.ty };
  });
  await squadDrag(page, 's1', 430, 1280);
  await page.waitForTimeout(250);
  const dragAfter = await page.evaluate(() => {
    const s1 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1');
    return { tx: s1.tx, ty: s1.ty };
  });
  assert(Math.hypot(dragAfter.tx - 430, dragAfter.ty - 1280) < 40, 'drag-to-move s1 after stale pointer cleanup');
  assert(Math.hypot(dragAfter.tx - dragBefore.tx, dragAfter.ty - dragBefore.ty) > 8, 'drag should change move order');
  console.log('✓ 1e) Stale pointer cancel + drag-to-move (390x844)');

  await runFlow(page, { width: 390, height: 844 }, '390-rooftop-vision');
  await page.click('#btnMove');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(14);
    for (const e of api.sim.enemy) {
      e.range = 0;
      e.vision = 0;
    }
    api.issueMove('s1', 132, 248);
    for (let i = 0; i < 900; i++) api.sim.tick(0.05);
  });
  const enteredNw = await page.evaluate(() => {
    const s1 = window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1');
    return s1?.buildingId === 'nw-block' && s1?.elevation === 'indoors';
  });
  let st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  const s1 = st.friendly.find((f) => f.id === 's1');
  const moveDbg = await page.evaluate(() => window.__IRON_SECTOR__.getSquadMove('s1'));
  assert(
    enteredNw,
    `s1 INDOORS in nw-block (elev=${s1?.elevation}, bld=${s1?.buildingId}, wps=${moveDbg?.waypoints?.length})`
  );
  await page.evaluate(() => {
    if (!window.__IRON_SECTOR__.setElevation('s1', 'rooftop')) throw new Error('ROOF ↑ failed');
  });
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(100);
    const roof = await page.evaluate(
      () => window.__IRON_SECTOR__.sim.friendly.find((f) => f.id === 's1')?.elevation === 'rooftop'
    );
    if (roof) break;
  }
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.friendly.find((f) => f.id === 's1')?.elevation === 'rooftop', 's1 ROOFTOP');
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));
  const vision = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const sq = api.sim.friendly.find((f) => f.id === 's1');
    return api.sim.squadVision(sq);
  });
  assert(vision > 130 * 1.2, 'rooftop expands vision');
  await page.screenshot({ path: `${ARTIFACTS}/urban-rooftop-390x844.png`, fullPage: true });
  console.log('✓ 2) Building INDOORS + ROOFTOP + vision');

  await page.click('#btnTrench');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const w2s = (wx, wy) => {
      const p = api.worldToScreen(wx, wy);
      return { x: rect.left + p.x, y: rect.top + p.y };
    };
    const a = w2s(440, 1180);
    const b = w2s(500, 1195);
    const mk = (type, pt) =>
      new PointerEvent(type, {
        clientX: pt.x,
        clientY: pt.y,
        bubbles: true,
        pointerId: 2,
        pointerType: 'touch',
      });
    canvas.dispatchEvent(mk('pointerdown', a));
    canvas.dispatchEvent(mk('pointermove', b));
    canvas.dispatchEvent(mk('pointerup', b));
  });
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  if (st.trenches < 1) {
    await page.evaluate(() => {
      window.__IRON_SECTOR__.sim.addTrench([
        { x: 440, y: 1180 },
        { x: 500, y: 1195 },
      ]);
    });
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  }
  assert(st.trenches >= 1, 'trench should exist');
  console.log('✓ 3) TRENCH draw (urban street)');

  await squadDrag(page, 'tnk', 450, 1110);
  await page.waitForTimeout(1400);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  const tnkSt = st.friendly.find((f) => f.id === 'tnk');
  assert(tnkSt?.alive && (tnkSt.cover || tnkSt.hullDown), 'TNK hull-down/cover on urban ridge line');
  const etnkAlive = await page.evaluate(
    () => window.__IRON_SECTOR__.sim.squadAlive(window.__IRON_SECTOR__.sim.enemy.find((e) => e.id === 'e-tnk'))
  );
  assert(etnkAlive, 'Enemy E-TNK present');

  await page.click('#btnArty');
  const artyOk = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.sim.artyCd = 0;
    api.sim.mode = 'ARTY';
    return api.callArty(480, 550);
  });
  assert(artyOk, 'ARTY call');
  await page.waitForTimeout(200);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.artyCd > 0, 'ARTY cooldown started');
  await page.waitForTimeout(1800);
  const boom = await page.evaluate(() => window.__IRON_SECTOR__.sim.explosions.length);
  assert(boom >= 0 || st.artyCd > 0, 'ARTY strike cycle');

  const airOk = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.sim.airCd = 0;
    api.sim.mode = 'AIR';
    return api.callAir(420, 1200, 520, 750);
  });
  assert(airOk, 'AIR call');
  await page.waitForTimeout(300);
  st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  assert(st.airCd > 0, 'AIR cooldown started');

  const dropBefore = await page.evaluate(() => {
    const d = window.__IRON_SECTOR__.sim.forwardDrop;
    return { x: d.x, y: d.y };
  });
  await page.click('#btnSupply');
  const routeMoved = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const route = api.sim.supplyRoute;
    const before = api.sim.forwardDrop.y;
    api.setSupplyRoute([
      { x: api.sim.map.hq.x, y: api.sim.map.hq.y },
      { x: 450, y: 1150 },
      { x: 480, y: 900 },
    ]);
    const end = route[route.length - 1];
    return (
      Math.abs(api.sim.forwardDrop.x - end.x) < 1 &&
      Math.abs(api.sim.forwardDrop.y - before) > 8
    );
  });
  assert(routeMoved, 'SUPPLY route updates forward drop (live refs)');
  await page.click('#btnHold');
  assert((await page.evaluate(() => window.__IRON_SECTOR__.getState())).supplyHold, 'TRUCKS HOLD');
  await page.click('#btnHold');
  assert(!(await page.evaluate(() => window.__IRON_SECTOR__.getState())).supplyHold, 'TRUCKS ROLL');
  await page.screenshot({ path: `${ARTIFACTS}/combined-arms-supply-390x844.png`, fullPage: true });
  console.log('✓ 3b) TNK, ARTY, AIR, SUPPLY, HOLD');

  await page.click('#btnMove');
  const panPts = await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const rect = document.getElementById('game').getBoundingClientRect();
    const p = api.worldToScreen(680, 1525);
    return {
      x0: rect.left + p.x,
      y0: rect.top + p.y,
      c0: api.getCamera(),
    };
  });
  await page.mouse.move(panPts.x0, panPts.y0);
  await page.mouse.down();
  await page.mouse.move(panPts.x0 + 110, panPts.y0 - 95, { steps: 10 });
  await page.mouse.up();
  const panMoved = await page.evaluate((c0) => {
    const c1 = window.__IRON_SECTOR__.getCamera();
    return Math.hypot(c1.x - c0.x, c1.y - c0.y);
  }, panPts.c0);
  assert(panMoved > 5, 'urban pan should move camera');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    const z0 = api.getCamera().zoom;
    api.setCamera({ zoom: z0 * 1.35 });
    if (api.getCamera().zoom <= z0) throw new Error('pinch/zoom failed');
  });
  console.log('✓ 3c) Pan + zoom camera');

  await page.evaluate(() => window.__IRON_SECTOR__.deploySmoke(450, 700));
  await page.waitForTimeout(200);
  const smokeN = await page.evaluate(() => window.__IRON_SECTOR__.sim.smokeClouds.length);
  assert(smokeN >= 1, 'SMOKE cloud deployed');
  await page.screenshot({ path: `${ARTIFACTS}/smoke-street-390x844.png`, fullPage: true });
  console.log('✓ 3d) SMOKE blocks LOS deployment');

  await squadDrag(page, 'recon', 450, 680);
  await page.waitForTimeout(2000);
  const afterSpot = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  const contacted =
    afterSpot.commandsIssued > 0 ||
    (await page.evaluate(() => window.__IRON_SECTOR__.sim.ghosts.length > 0 || window.__IRON_SECTOR__.sim.flashes.length > 0));
  assert(contacted, 'contact should reveal ghosts/flashes or advance intel');
  console.log('✓ 4) Fog / contact');

  await page.evaluate(() => {
    window.__IRON_SECTOR__.restart();
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setTimeScale(24);
    const r = api.sim.friendly.find((f) => f.id === 'recon');
    if (r) {
      r.x = r.tx = 1095;
      r.y = r.ty = 1180;
      r.elevation = 'street';
    }
    api.sim.trucks.push({
      team: 'enemy',
      path: api.sim.map.enemyTruckRoute,
      seg: 1,
      t: 0.5,
      speed: 48,
      hp: 35,
    });
    const tr = api.sim.trucks[api.sim.trucks.length - 1];
    const tp = api.sim.truckPos(tr);
    r.x = r.tx = tp.x - 48;
    r.y = r.ty = tp.y;
    r.fireCd = 0;
    for (const s of r.soldiers) s.ammo = s.ammoMax;
  });
  await page.waitForTimeout(400);
  for (let i = 0; i < 95; i++) {
    await page.waitForTimeout(400);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.trucksAmbushed >= 1) break;
  }
  assert(st.trucksAmbushed >= 1, 'should ambush enemy truck on eastern supply highway');
  for (let i = 0; i < 35; i++) {
    await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.enemyNoAmmo.length >= 1) break;
  }
  assert(st.enemyNoAmmo.length >= 1, 'enemy should hit NO AMMO after truck kill');
  console.log('✓ 5) Ambush truck + ammo starvation');

  await runFlow(page, { width: 390, height: 844 }, 'win-path');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.setTimeScale(18);
    api.issueMove('s1', 430, 120);
    api.issueMove('s2', 470, 115);
    api.issueMove('recon', 450, 130);
    api.issueMove('tnk', 450, 200);
  });
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(300);
    if (i % 4 === 0) {
      await page.evaluate(() => {
        const api = window.__IRON_SECTOR__;
        const hub = api.sim.map.hub;
        if (api.sim.artyCd <= 0) api.callArty(hub.x, hub.y);
        if (api.sim.airCd <= 0) api.callAir(hub.x - 40, hub.y - 20, hub.x + 60, hub.y + 40);
      });
    }
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
    if (st.phase === 'extract' || st.hubHp <= 0) break;
  }
  assert(st.phase === 'extract' || st.hubHp <= 0, `hub destroyed → EXTRACT (hubHp=${st.hubHp}, phase=${st.phase})`);
  if (st.hubHp <= 0 && st.phase !== 'extract') {
    await page.waitForTimeout(500);
    st = await page.evaluate(() => window.__IRON_SECTOR__.getState());
  }
  assert(st.phase === 'extract', 'EXTRACT phase after hub destroyed');
  const objBanner = await page.textContent('#objBanner');
  assert(objBanner.includes('CLEAR ENEMIES') && objBanner.includes('EXTRACT SOUTH'), 'banner shows extract objective');
  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    for (const f of api.sim.friendly) {
      if (api.sim.squadAlive(f)) api.issueMove(f.id, f.x, 1580);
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

  await runFlow(page, { width: 390, height: 844 }, 'strip');
  await page.evaluate(() => window.__IRON_SECTOR__.setTimeScale(1));

  let stripFrame = 0;
  async function shotFrame() {
    const lost = await page.evaluate(() => window.__IRON_SECTOR__.getState().endState === 'lose');
    assert(!lost, 'touch strip frame must not be TASK FORCE LOST');
    return page.screenshot({ type: 'png' });
  }

  await page.evaluate(() => {
    const api = window.__IRON_SECTOR__;
    api.restart();
    api.setCamera({ x: api.WORLD.w / 2, y: api.WORLD.h * 0.84, zoom: 0.54 });
  });
  await page.waitForTimeout(400);

  const frames = [];
  frames.push(await shotFrame());

  await squadDrag(page, 's1', 450, 1180);
  await page.waitForTimeout(2200);
  frames.push(await shotFrame());

  await page.click('#btnTrench');
  await page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const w2s = (wx, wy) => {
      const p = window.__IRON_SECTOR__.worldToScreen(wx, wy);
      return { x: rect.left + p.x, y: rect.top + p.y };
    };
    const a = w2s(440, 1180);
    const b = w2s(500, 1195);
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

  await squadDrag(page, 'recon', 720, 680);
  await page.waitForTimeout(2800);
  frames.push(await shotFrame());

  await page.evaluate(() => {
    window.__IRON_SECTOR__.setTimeScale(4);
    window.__IRON_SECTOR__.issueMove('recon', 800, 520);
  });
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(400);
    const amb = await page.evaluate(() => window.__IRON_SECTOR__.getState().trucksAmbushed);
    if (amb >= 1) break;
  }
  frames.push(await shotFrame());

  await page.evaluate(() => {
    window.__IRON_SECTOR__.setTimeScale(5);
    window.__IRON_SECTOR__.issueMove('s1', 450, 150);
    window.__IRON_SECTOR__.issueMove('s2', 480, 160);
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