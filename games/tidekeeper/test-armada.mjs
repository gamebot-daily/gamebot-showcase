#!/usr/bin/env node
/**
 * Headless check for Echo Armada (tk-armada2).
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
const VIEWPORTS = [
  { w: 390, h: 844, name: '390x844' },
  { w: 360, h: 740, name: '360x740' },
  { w: 844, h: 390, name: '844x390' }
];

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

async function armadaToLoop9(page) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => TK.forceLoopEnd());
  }
  const snap = await page.evaluate(() => TK.armada());
  if (snap.loop !== 9 || snap.echoes !== 8) {
    throw new Error(`expected loop 9 / 8 echoes, got ${snap.loop} / ${snap.echoes}`);
  }
}

/** Loop 1: idle in port must survive the full loop and spawn 1 echo (tk-armada2 AC4b). */
async function assertLoop1IdleSurvival(page) {
  const res = await page.evaluate(() => {
    for (let i = 0; i < 450; i++) {
      TK.drive(0.05, { throttle: 0, steer: 0 });
      const r = TK.run();
      if (r.armada.playerSinking) {
        return { ok: false, reason: 'sunk', at: i * 0.05, loop: TK.armada().loop };
      }
      const a = TK.armada();
      if (a.loop >= 2) {
        return { ok: true, loop: a.loop, echoes: a.echoes, hp: a.playerHp, hunters: a.hunters };
      }
    }
    return { ok: false, reason: 'no_loop2', loop: TK.armada().loop };
  });
  if (!res.ok) {
    throw new Error(`loop1 idle survival: ${res.reason} loop=${res.loop} at=${res.at}`);
  }
  if (res.echoes !== 1 || res.hp <= 0) {
    throw new Error(`loop1 idle survival: expected 1 echo and hp>0, got echoes=${res.echoes} hp=${res.hp}`);
  }
}

/** Loop 1: sail out after grace, take gun fire, hold 10s without sinking (tk-armada2 AC4a). */
async function assertLoop1UnderFireSurvival(page) {
  const res = await page.evaluate(() => {
    const sz = () => TK.armada().safeZoneRadius;
    const distPort = () => {
      const b = TK.run().st.boats[0];
      const p = TK.run().port;
      return Math.hypot(b.x - p.x, b.y - p.y);
    };
    let underFire = false;
    const noteGunFire = (from) => {
      for (let j = from; j < TK.run().events.length; j++) {
        const e = TK.run().events[j];
        if (e.type === 'hullHit' && e.who === 'player') underFire = true;
        if (e.type === 'cannon' && e.who && e.who.startsWith('gun')) underFire = true;
      }
      if (TK.run().armada.shots && TK.run().armada.shots.length > 0 && TK.armada().time > 5) {
        underFire = true;
      }
    };
    TK.drive(3, { throttle: 0, steer: 0 });
    for (let t = 0; t < 55; t++) {
      const n = TK.run().events.length;
      TK.drive(0.1, { throttle: 1, steer: 0 });
      noteGunFire(n);
      if (distPort() > sz() + 0.5) break;
    }
    if (distPort() <= sz() + 0.5) {
      return { ok: false, underFire: false, reason: 'never_left_safe_zone', dist: distPort() };
    }
    for (let t = 0; t < 12 && !underFire && TK.armada().time < 11.5; t++) {
      const n = TK.run().events.length;
      TK.drive(0.1, { throttle: 0, steer: 0 });
      noteGunFire(n);
    }
    const holdStart = TK.armada().time;
    const boat = TK.run().st.boats[0];
    const anchor = { x: boat.x, z: boat.y, hd: boat.hd };
    let hits = 0;
    let ok = true;
    const holdCap = Math.min(200, Math.max(0, Math.ceil((19.2 - holdStart) / 0.05)));
    for (let i = 0; i < holdCap; i++) {
      const n = TK.run().events.length;
      TK.place(anchor.x, anchor.z, anchor.hd, 0);
      TK.drive(0.05, { throttle: 0, steer: 0 });
      for (let j = n; j < TK.run().events.length; j++) {
        const e = TK.run().events[j];
        if (e.type === 'hullHit' && e.who === 'player') hits++;
      }
      if (TK.run().armada.playerSinking) {
        ok = false;
        break;
      }
      if (TK.armada().loop > 1) break;
    }
    if (TK.armada().time - holdStart < 9) ok = false;
    return {
      ok,
      underFire,
      hits,
      holdStart,
      time: TK.armada().time,
      loop: TK.armada().loop,
      hp: TK.armada().playerHp,
      outside: distPort() > sz()
    };
  });
  if (res.reason) throw new Error(`loop1 under-fire: ${res.reason} dist=${res.dist}`);
  if (!res.underFire) throw new Error('loop1 under-fire: never received gun cannon fire');
  if (!res.ok) {
    throw new Error(`loop1 under-fire: sunk during 10s hold (hits=${res.hits} loop=${res.loop} t=${res.time})`);
  }
  if (res.loop !== 1 || res.time >= 20) {
    throw new Error(`loop1 under-fire: expected still in loop 1 before period end, got loop=${res.loop} t=${res.time}`);
  }
}

async function assertSafeZoneAndHooks(page) {
  const res = await page.evaluate(() => {
    const a = TK.armada();
    const p = TK.run().port;
    const hullSpan = TK.hullLength('player');
    const hull = hullSpan && hullSpan.length ? hullSpan.length : 5.695;
    const margin = hull * 2;
    const gunsOk = a.guns.every((g) => {
      const d = Math.hypot(g.x - p.x, g.z - p.y);
      return d >= a.safeZoneRadius + margin - 0.6;
    });
    return {
      gunsOk,
      safeZoneRadius: a.safeZoneRadius,
      hunters: a.hunters,
      graceRemaining: a.graceRemaining,
      hull
    };
  });
  if (!res.gunsOk) {
    throw new Error(`gunboats must spawn outside safe zone + 2 hull lengths (r=${res.safeZoneRadius} hull=${res.hull})`);
  }
  if (res.safeZoneRadius !== 20 || res.hunters !== 2) {
    throw new Error(`armada hooks mismatch: ${JSON.stringify(res)}`);
  }
}

async function assertArmadaHud(page, viewportName) {
  const repro = await page.evaluate(() => TK.reproHullOverflow());
  if (repro.mistakenPercentLabel !== 100000) {
    throw new Error('repro mistaken percent label should be 100000, got ' + repro.mistakenPercentLabel);
  }
  if (repro.fixedHp !== 100 || repro.fixedBarPercent !== 100) {
    throw new Error(`fixed hull should be 100/100%, got hp=${repro.fixedHp} bar=${repro.fixedBarPercent}`);
  }
  const layout = await page.evaluate(() => TK.hudLayoutCheck());
  if (!layout.ok) {
    throw new Error(`hud layout ${viewportName}: ` + layout.issues.join(', '));
  }
}

async function main() {
  const consoleErrors = [];
  const server = await serve();
  const browser = await chromium.launch({ headless: true });
  const hudResults = [];
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'serviceWorker', {
        value: undefined,
        configurable: true
      });
    });
    page.on('pageerror', (e) => consoleErrors.push('pageerror:' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push('console:' + m.text());
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto(`http://127.0.0.1:${PORT}/games/tidekeeper/game.html?v=tk-armada2`, {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      });
      await page.waitForFunction(() => window.TK && typeof TK.startArmada === 'function', { timeout: 60000 });
      await page.click('#armadaMode');
      await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
      if (vp.name === '390x844') {
        await assertSafeZoneAndHooks(page);
        await assertLoop1UnderFireSurvival(page);
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
        await assertLoop1IdleSurvival(page);
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
      }
      await armadaToLoop9(page);
      await assertArmadaHud(page, vp.name);
      hudResults.push({ viewport: vp.name, ok: true });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${PORT}/games/tidekeeper/game.html?v=tk-armada2`, {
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
      return { echoes: a.echoes, gun0Alive: a.guns[0].alive, loop: a.loop };
    });
    if (after.echoes !== 3) throw new Error(`expected echoes==3, got ${after.echoes}`);
    if (after.gun0Alive) throw new Error('sunk gunboat revived after loop reset');

    await page.evaluate(() => TK.startHeist());
    const heist = await page.evaluate(() => TK.heist());
    if (!heist || heist.tide !== 1) throw new Error('Heist did not start at tide 1');
    const heistHud = await page.evaluate(() => TK.hudLayoutCheck());
    if (!heistHud.ok) throw new Error('heist hud: ' + heistHud.issues.join(', '));

    if (consoleErrors.length) throw new Error('console errors: ' + consoleErrors.join(' | '));

    console.log(JSON.stringify({
      ok: true,
      hudResults: hudResults,
      reproHullPercent: 100000,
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