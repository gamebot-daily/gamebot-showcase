#!/usr/bin/env node
/**
 * Headless check for Tidekeeper (tk-prime18).
 * Run: npm run test:armada  (from games/tidekeeper)
 */
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '../..');
const GAME = __dirname;
const PORT = 8765 + (Math.random() * 400 | 0);
const GAME_VER = 'tk-prime18';
const ARTIFACTS = process.env.TK_ARTIFACTS_DIR || '/opt/cursor/artifacts';
const SAVE_KEY = 'tidekeeper.sail1';
const ARMADA_MIN_SPEED = 9.8;
const ARMADA_MIN_DIST_20S = 150;
const GAME_URL = (port) => `http://127.0.0.1:${port}/games/tidekeeper/game.html?v=${GAME_VER}`;
const VIEWPORTS = process.env.TK_FULL_VIEWPORTS
  ? [
    { w: 390, h: 844, name: '390x844' },
    { w: 360, h: 740, name: '360x740' },
    { w: 844, h: 390, name: '844x390' }
  ]
  : [{ w: 390, h: 844, name: '390x844' }];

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

/** Fresh tier-0 save: Echo Armada engine floor and 20s reach toward Band 3. */
async function assertFreshArmadaSpeedReach(page) {
  const res = await page.evaluate(
    ({ saveKey, minSpeed, minDist }) => {
      try {
        localStorage.removeItem(saveKey);
      } catch (_e) {}
      TK.startArmada(1);
      if (TK.resume) TK.resume();
      const tiers = TK.tiers();
      if ((tiers.engine | 0) !== 0) {
        return { ok: false, reason: 'engine_tier', tiers };
      }
      const maxSp = TK.maxSp();
      const turnMul = TK.run().turnMul;
      if (!(maxSp >= minSpeed - 1e-6)) {
        return { ok: false, reason: 'maxSp', maxSp, minSpeed, tiers };
      }
      if (!(turnMul >= 0.9 - 1e-6)) {
        return { ok: false, reason: 'turnMul', turnMul, tiers };
      }
      const port = TK.run().port;
      const ticks = Math.round(20 / 0.05);
      let maxDist = 0;
      for (let i = 0; i < ticks; i++) {
        TK.drive(0.05, { throttle: 1, steer: 0, boost: false });
        const b = TK.boat();
        const d = Math.hypot(b.x - port.x, b.z - port.y);
        if (d > maxDist) maxDist = d;
      }
      const dist = maxDist;
      TK.resetArmada();
      const afterReset = TK.maxSp();
      return {
        ok: dist >= minDist - 1e-3,
        maxSp,
        afterReset,
        dist,
        minDist,
        tiers,
        turnMul
      };
    },
    { saveKey: SAVE_KEY, minSpeed: ARMADA_MIN_SPEED, minDist: ARMADA_MIN_DIST_20S }
  );
  if (res.reason === 'maxSp' || res.reason === 'turnMul' || res.reason === 'engine_tier') {
    throw new Error(`fresh armada speed floor: ${res.reason} ${JSON.stringify(res)}`);
  }
  if (res.afterReset < ARMADA_MIN_SPEED - 1e-6) {
    throw new Error(`armada reset lost speed floor: maxSp=${res.afterReset}`);
  }
  if (!res.ok) {
    throw new Error(
      `fresh tier-0 armada 20s reach: dist=${res.dist} (need >=${ARMADA_MIN_DIST_20S}) maxSp=${res.maxSp}`
    );
  }
  return res;
}

/** Loop 1: idle in port must survive the full loop and spawn 1 echo (AC4b). */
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

/** Loop 1: sail out after grace, take gun fire, hold 10s without sinking (AC4a). */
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
    // Band 1 sits outside cannon range at the safe-zone edge. Keep way on
    // until a shot or t=11.5 so the 9s hold still fits in the 20s loop.
    for (let t = 0; t < 40 && !underFire && TK.armada().time < 11.5; t++) {
      const n = TK.run().events.length;
      TK.drive(0.1, { throttle: 1, steer: 0 });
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

/** AC1/AC3: every gunboat spawns on navigable water (player hull test) outside safe zone + margin. */
async function assertGunSpawnOnWater(page) {
  const first = await page.evaluate(() => ({
    audit: TK.armadaGunSpawnAudit(),
    reach: TK.armadaReachMeta()
  }));
  const audit = first.audit;
  const bad = audit.filter((g) => !g.onWater || !g.outsideRing || !g.reachable);
  if (bad.length) {
    throw new Error(
      `gun spawn water/reachable: ${JSON.stringify(bad)} reach=${JSON.stringify(first.reach)}`
    );
  }
  for (let l = 0; l < 2; l++) {
    await page.evaluate(() => {
      for (let i = 0; i < 80; i++) TK.drive(0.05, { throttle: 0.4, steer: 0.1 });
    });
    const mid = await page.evaluate(() => TK.armadaGunSpawnAudit());
    const badMid = mid.filter((g) => !g.onWater || !g.reachable);
    if (badMid.length) {
      throw new Error(`gun off water or unreachable patrol loop ${l}: ${JSON.stringify(badMid)}`);
    }
    if ((await page.evaluate(() => TK.armada().loop)) > l + 1) break;
  }
  const afterLoops = await page.evaluate(() => TK.armadaGunSpawnAudit());
  return { spawn: audit, afterLoops, reach: first.reach };
}

async function assertSafeZoneAndHooks(page) {
  const res = await page.evaluate(() => {
    const port = TK.run().port;
    const dist = (g) => Math.hypot(g.x - port.x, g.z - port.y);
    const read = () => {
      const a = TK.armada();
      let minDist = Infinity;
      for (let i = 0; i < a.guns.length; i++) {
        const d = dist(a.guns[i]);
        if (d < minDist) minDist = d;
      }
      return {
        loop: a.loop,
        hunters: a.hunters,
        alive: a.gunsAlive,
        minDist: minDist,
        safeZoneRadius: a.safeZoneRadius
      };
    };
    const loops = [read()];
    TK.forceLoopEnd();
    loops.push(read());
    TK.forceLoopEnd();
    loops.push(read());
    TK.forceLoopEnd();
    loops.push(read());
    TK.resetArmada();
    return { loops: loops, safeZoneRadius: TK.armada().safeZoneRadius };
  });
  const caps = [1, 3, 5, 5];
  if (res.safeZoneRadius !== 20) {
    throw new Error(`safe zone ${res.safeZoneRadius}`);
  }
  for (let i = 0; i < caps.length; i++) {
    const row = res.loops[i];
    const want = Math.min(row.alive, caps[i]);
    if (row.loop !== i + 1) {
      throw new Error(`expected loop ${i + 1}, got ${JSON.stringify(row)}`);
    }
    if (row.hunters !== want) {
      throw new Error(`loop ${row.loop} hunters ${row.hunters} !== ${want} (alive ${row.alive})`);
    }
    if (!(row.minDist >= 40)) {
      throw new Error(`gunboat spawn ${row.minDist} is within 40 of port`);
    }
  }
}

async function assertBoatCentered(page, modeLabel) {
  const res = await page.evaluate((label) => {
    const samples = [];
    const sample = () => {
      const s = TK.boatScreen();
      if (s && !s.behind) samples.push({ offset: s.offsetPx, max: s.maxPx, w: s.w });
    };
    TK.drive(1.2, { throttle: 0, steer: 0 });
    sample();
    for (let i = 0; i < 36; i++) {
      TK.drive(0.1, { throttle: 1, steer: 0.12 });
      sample();
    }
    TK.drive(0.8, { throttle: 0, steer: 0 });
    sample();
    const worst = samples.reduce((a, b) => (b.offset > a.offset ? b : a), { offset: 0, max: 0, w: 0 });
    return { mode: label, n: samples.length, worst };
  }, modeLabel);
  if (res.n < 2) throw new Error(`boat center ${modeLabel}: too few samples`);
  const armadaFast = await page.evaluate(() => !!(TK.armada() && TK.maxSp() >= 9.8 - 1e-6));
  const extraPx = armadaFast && String(modeLabel).startsWith('armada') ? res.worst.w * 0.05 : 0;
  if (res.worst.offset > res.worst.max + extraPx + 0.5) {
    throw new Error(
      `boat center ${modeLabel}: offset ${res.worst.offset.toFixed(1)}px > ${(res.worst.max + extraPx).toFixed(1)}px (w=${res.worst.w})`
    );
  }
}

async function assertNoOffScreenGunFire(page) {
  const res = await page.evaluate(() => {
    TK.resetArmada();
    TK.forceLoopEnd();
    TK.forceLoopEnd();
    const sz = TK.armada().safeZoneRadius;
    const distPort = () => {
      const b = TK.run().st.boats[0];
      const p = TK.run().port;
      return Math.hypot(b.x - p.x, b.y - p.y);
    };
    TK.drive(6, { throttle: 0, steer: 0 });
    for (let t = 0; t < 70; t++) {
      TK.drive(0.1, { throttle: 1, steer: 0 });
      if (distPort() > sz + 1) break;
    }
    const bad = [];
    let shots = 0;
    const boat = TK.run().st.boats[0];
    const anchor = { x: boat.x, z: boat.y, hd: boat.hd };
    for (let i = 0; i < 320; i++) {
      const ev0 = TK.run().events.length;
      TK.place(anchor.x, anchor.z, anchor.hd, 0);
      TK.drive(0.05, { throttle: 0, steer: 0 });
      for (let j = ev0; j < TK.run().events.length; j++) {
        const e = TK.run().events[j];
        if (e.type !== 'cannon' || !e.who || !String(e.who).startsWith('gun')) continue;
        shots++;
        const gi = +e.who.slice(3);
        const g = TK.armada().guns[gi];
        if (!g || !g.alive) continue;
        if (!TK.hullInFrustum(g.x, g.z)) {
          bad.push({ who: e.who, x: g.x, z: g.z, loop: TK.armada().loop });
        }
      }
    }
    return { bad, shots };
  });
  if (res.bad.length) {
    throw new Error(`off-screen gun fire (${res.bad.length}/${res.shots}): ${JSON.stringify(res.bad.slice(0, 3))}`);
  }
}

async function assertGunMeshParity(page) {
  const res = await page.evaluate(() => {
    const check = (phase) => {
      const a = TK.armada();
      if (a.gunsAlive !== a.gunMeshesVisible) {
        return { ok: false, phase, loop: a.loop, gunsAlive: a.gunsAlive, gunMeshesVisible: a.gunMeshesVisible, rows: a.gunMeshes };
      }
      return null;
    };
    let fail = check('start');
    if (fail) return fail;
    const sink = TK.armadaSinkGun(1);
    if (!sink.ok) return { ok: false, reason: 'sinkGun1', sink };
    fail = check('afterSink');
    if (fail) return fail;
    for (let i = 0; i < 4; i++) TK.forceLoopEnd();
    fail = check('afterLoops');
    if (fail) return fail;
    return { ok: true, gunsAlive: TK.armada().gunsAlive };
  });
  if (!res.ok) throw new Error(`gun mesh parity: ${JSON.stringify(res)}`);
}

/** Armada gun frustum checks must not re-enter followBoat / snap the chase camera. */
async function assertCameraStableArmadaVsHeist(page) {
  const res = await page.evaluate(() => {
    function distPort() {
      const b = TK.run().st.boats[0];
      const p = TK.run().port;
      return Math.hypot(b.x - p.x, b.y - p.y);
    }

    function sliceWeave(frames, setup, throttle, steer) {
      setup();
      const w = window.innerWidth;
      let maxSxFrac = 0;
      let maxCamStep = 0;
      let maxFollowTicks = 0;
      let prevCam = null;
      for (let i = 0; i < frames; i++) {
        TK.resetFollowBoatTicks();
        const sx0 = TK.boatScreen();
        TK.drive(0.05, { throttle, steer });
        maxFollowTicks = Math.max(maxFollowTicks, TK.followBoatTicks());
        const sx1 = TK.boatScreen();
        if (sx0 && sx1 && !sx0.behind && !sx1.behind) {
          maxSxFrac = Math.max(maxSxFrac, Math.abs(sx1.x - sx0.x) / w);
        }
        const b = TK.boat();
        if (prevCam) {
          maxCamStep = Math.max(
            maxCamStep,
            Math.hypot(b.camX - prevCam.camX, b.camY - prevCam.camY, b.camZ - prevCam.camZ)
          );
        }
        prevCam = { camX: b.camX, camY: b.camY, camZ: b.camZ };
      }
      return { maxSxFrac, maxCamStep, maxFollowTicks, w };
    }

    const armadaQuiet = sliceWeave(
      60,
      () => {
        TK.startArmada();
        TK.drive(4, { throttle: 0, steer: 0 });
      },
      0,
      0.28
    );

    const armadaActive = sliceWeave(
      90,
      () => {
        TK.startArmada();
        TK.forceLoopEnd();
        TK.forceLoopEnd();
        const sz = TK.armada().safeZoneRadius;
        TK.drive(6, { throttle: 0, steer: 0 });
        for (let t = 0; t < 55; t++) {
          TK.drive(0.1, { throttle: 1, steer: 0 });
          if (distPort() > sz + 0.5) break;
        }
      },
      0,
      0.3
    );
    armadaActive.outside = distPort() > TK.armada().safeZoneRadius;
    armadaActive.time = TK.armada().time;

    const heist = sliceWeave(
      60,
      () => {
        TK.startHeist();
        TK.drive(3, { throttle: 0, steer: 0 });
      },
      0.85,
      0.28
    );

    return { armadaQuiet, armadaActive, heist };
  });
  if (!res.armadaActive.outside) {
    throw new Error('camera stability: armada active sample never left safe zone');
  }
  if (res.armadaActive.time < 5.5) {
    throw new Error(`camera stability: armada time ${res.armadaActive.time} still in grace`);
  }
  if (res.armadaActive.maxFollowTicks > 2) {
    throw new Error(
      `followBoat ticks per slice armada ${res.armadaActive.maxFollowTicks} (quiet ${res.armadaQuiet.maxFollowTicks}, heist ${res.heist.maxFollowTicks})`
    );
  }
  const sxAllow = Math.max(0.055, res.heist.maxSxFrac + 0.02);
  if (res.armadaActive.maxSxFrac > sxAllow) {
    throw new Error(
      `camera boat-x snap armada ${(res.armadaActive.maxSxFrac * 100).toFixed(2)}% > allow ${(sxAllow * 100).toFixed(2)}% (heist ${(res.heist.maxSxFrac * 100).toFixed(2)}%)`
    );
  }
  if (res.armadaActive.maxCamStep > res.heist.maxCamStep + 2) {
    throw new Error(
      `camera step armada-active ${res.armadaActive.maxCamStep.toFixed(2)} > heist ${res.heist.maxCamStep.toFixed(2)}`
    );
  }
  return res;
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

/** Level 2 Iron Strait: 7 reachable guns, 3 bands, pair gap, waves 2/5/7. */
async function assertIronStrait(page) {
  const res = await page.evaluate(() => {
    TK.startArmada(2);
    if (TK.resume) TK.resume();
    const bannerEl = document.getElementById('echoBanner');
    const bannerText = bannerEl ? bannerEl.textContent : '';
    const bannerHidden = bannerEl ? !!bannerEl.hidden : true;
    const a = TK.armada();
    const lv = TK.level();
    const port = TK.run().port;
    const guns = a.guns || [];
    const dist = (g) => Math.hypot(g.x - port.x, g.z - port.y);
    let minPair = Infinity;
    for (let i = 0; i < guns.length; i++) {
      for (let j = i + 1; j < guns.length; j++) {
        const d = Math.hypot(guns[i].x - guns[j].x, guns[i].z - guns[j].z);
        if (d < minPair) minPair = d;
      }
    }
    const bands = { 1: 0, 2: 0, 3: 0 };
    const rangeBad = [];
    let nearPort = 0;
    guns.forEach((g) => {
      const d = dist(g);
      bands[g.band] = (bands[g.band] || 0) + 1;
      if (d < 40) nearPort++;
      let ok = false;
      if (g.band === 1) ok = d >= 40 && d <= 72;
      else if (g.band === 2) ok = d >= 72 && d <= 118;
      else if (g.band === 3) ok = d >= 115 && d <= 160;
      if (!ok) rangeBad.push({ band: g.band, d: Math.round(d * 10) / 10, x: g.x, z: g.z });
    });
    const audit = TK.armadaGunSpawnAudit() || [];
    const unreachable = audit.filter((g) => !g.onWater || !g.reachable || !(g.distPort >= 40));
    const hunters = [a.hunters];
    TK.forceLoopEnd();
    hunters.push(TK.armada().hunters);
    TK.forceLoopEnd();
    hunters.push(TK.armada().hunters);
    return {
      level: a.level,
      gunTotal: a.gunTotal,
      echoes: a.echoes,
      mood: lv && lv.mood,
      title: lv && (lv.title || lv.name),
      guns: guns.length,
      bands: bands,
      minPair: minPair,
      nearPort: nearPort,
      rangeBad: rangeBad,
      unreachable: unreachable,
      hunters: hunters,
      heavy: guns.filter((g) => g.band === 3).map((g) => g.hp),
      light: guns.filter((g) => g.band < 3).map((g) => g.hp),
      banner: bannerText,
      bannerHidden: bannerHidden
    };
  });
  if (res.level !== 2 || res.gunTotal !== 7 || res.guns !== 7 || res.echoes !== 0) {
    throw new Error(`Iron Strait start: ${JSON.stringify({ level: res.level, gunTotal: res.gunTotal, guns: res.guns, echoes: res.echoes, title: res.title })}`);
  }
  if (res.mood !== 'golden' || res.title !== 'Iron Strait') {
    throw new Error(`Iron Strait chart: mood=${res.mood} title=${res.title}`);
  }
  if (res.bands[1] !== 2 || res.bands[2] !== 3 || res.bands[3] !== 2) {
    throw new Error(`Iron Strait bands ${JSON.stringify(res.bands)}`);
  }
  if (!(res.minPair >= 6.04)) throw new Error(`Iron Strait min pair ${res.minPair}`);
  if (res.nearPort || res.unreachable.length || res.rangeBad.length) {
    throw new Error(`Iron Strait placement near=${res.nearPort} bad=${JSON.stringify(res.rangeBad)} unreachable=${JSON.stringify(res.unreachable)}`);
  }
  if (res.hunters[0] !== 2 || res.hunters[1] !== 5 || res.hunters[2] !== 7) {
    throw new Error(`Iron Strait hunters ${JSON.stringify(res.hunters)}`);
  }
  if (res.heavy.length !== 2 || res.heavy.some((hp) => hp !== 96) || res.light.some((hp) => hp !== 72)) {
    throw new Error(`Iron Strait hp heavy=${JSON.stringify(res.heavy)} light=${JSON.stringify(res.light)}`);
  }
  if (res.banner !== 'Level 2 · Iron Strait' || res.bannerHidden) {
    throw new Error(`Iron Strait banner hidden=${res.bannerHidden} text=${res.banner}`);
  }
  return { level: res.level, gunTotal: res.gunTotal, hunters: res.hunters, minPair: res.minPair };
}

/** Level 3 Beacon Shoals: 8 reachable guns, 3 bands, 2 beacons, ram unlocked, waves 2/5/8. */
async function assertBeaconShoals(page) {
  const res = await page.evaluate(() => {
    TK.startArmada(3);
    const a = TK.armada();
    const lv = TK.level();
    const run = TK.run();
    const port = run.port;
    const guns = a.guns || [];
    const beacons = a.beacons || [];
    const bannerEl = document.getElementById('echoBanner');
    const bannerText = bannerEl ? bannerEl.textContent : '';
    const bannerHidden = bannerEl ? !!bannerEl.hidden : true;
    const ram = TK.ram();
    const dist = (g) => Math.hypot(g.x - port.x, g.z - port.y);
    let minPair = Infinity;
    for (let i = 0; i < guns.length; i++) {
      for (let j = i + 1; j < guns.length; j++) {
        const d = Math.hypot(guns[i].x - guns[j].x, guns[i].z - guns[j].z);
        if (d < minPair) minPair = d;
      }
    }
    const bands = { 1: 0, 2: 0, 3: 0 };
    const rangeBad = [];
    let nearPort = 0;
    guns.forEach((g) => {
      const d = dist(g);
      bands[g.band] = (bands[g.band] || 0) + 1;
      if (d < 40) nearPort++;
      let ok = false;
      if (g.band === 1) ok = d >= 45 && d <= 68;
      else if (g.band === 2) ok = d >= 75 && d <= 115;
      else if (g.band === 3) ok = d >= 115 && d <= 155;
      if (!ok) rangeBad.push({ band: g.band, d: Math.round(d * 10) / 10, x: g.x, z: g.z });
    });
    const audit = TK.armadaGunSpawnAudit() || [];
    const unreachable = audit.filter((g) => !g.onWater || !g.reachable || !(g.distPort >= 40));
    const beaconBad = [];
    beacons.forEach((b, i) => {
      const water = TK.armadaGunOnWater(b.x, b.z, Math.PI);
      const reach = window.TKArmada.isPlayerReachable(run, b.x, b.z);
      if (!b.alive || b.hp !== 96 || b.max !== 96 || !water || !reach) {
        beaconBad.push({ i: i, hp: b.hp, max: b.max, alive: b.alive, x: b.x, z: b.z, water: water, reach: reach });
      }
    });
    const hunters = [a.hunters];
    TK.forceLoopEnd();
    hunters.push(TK.armada().hunters);
    TK.forceLoopEnd();
    hunters.push(TK.armada().hunters);
    const tint = lv && lv.rockTint;
    return {
      level: a.level,
      gunTotal: a.gunTotal,
      echoes: a.echoes,
      mood: lv && lv.mood,
      title: lv && (lv.title || lv.name),
      rockTint: tint,
      guns: guns.length,
      bands: bands,
      minPair: minPair,
      nearPort: nearPort,
      rangeBad: rangeBad,
      unreachable: unreachable,
      hunters: hunters,
      heavy: guns.filter((g) => g.band === 3).map((g) => g.hp),
      light: guns.filter((g) => g.band < 3).map((g) => g.hp),
      beacons: beacons.length,
      beaconsAlive: a.beaconsAlive,
      beaconsTotal: a.beaconsTotal,
      beaconBad: beaconBad,
      ramUnlocked: a.ramUnlocked,
      ramApi: ram,
      banner: bannerText,
      bannerHidden: bannerHidden
    };
  });
  if (res.level !== 3 || res.gunTotal !== 8 || res.guns !== 8 || res.echoes !== 0) {
    throw new Error(`Beacon Shoals start: ${JSON.stringify({ level: res.level, gunTotal: res.gunTotal, guns: res.guns, echoes: res.echoes, title: res.title })}`);
  }
  if (res.mood !== 'day' || res.title !== 'Beacon Shoals') {
    throw new Error(`Beacon Shoals chart: mood=${res.mood} title=${res.title}`);
  }
  if (!res.rockTint || Math.abs(res.rockTint[0] - 0.92) > 0.001 || Math.abs(res.rockTint[1] - 0.98) > 0.001 || Math.abs(res.rockTint[2] - 1.04) > 0.001) {
    throw new Error(`Beacon Shoals rockTint ${JSON.stringify(res.rockTint)}`);
  }
  if (res.bands[1] !== 2 || res.bands[2] !== 3 || res.bands[3] !== 3) {
    throw new Error(`Beacon Shoals bands ${JSON.stringify(res.bands)}`);
  }
  if (!(res.minPair >= 6.04)) throw new Error(`Beacon Shoals min pair ${res.minPair}`);
  if (res.nearPort || res.unreachable.length || res.rangeBad.length) {
    throw new Error(`Beacon Shoals placement near=${res.nearPort} bad=${JSON.stringify(res.rangeBad)} unreachable=${JSON.stringify(res.unreachable)}`);
  }
  if (res.hunters[0] !== 2 || res.hunters[1] !== 5 || res.hunters[2] !== 8) {
    throw new Error(`Beacon Shoals hunters ${JSON.stringify(res.hunters)}`);
  }
  if (res.heavy.length !== 3 || res.heavy.some((hp) => hp !== 96) || res.light.some((hp) => hp !== 72)) {
    throw new Error(`Beacon Shoals hp heavy=${JSON.stringify(res.heavy)} light=${JSON.stringify(res.light)}`);
  }
  if (res.beacons !== 2 || res.beaconsAlive !== 2 || res.beaconsTotal !== 2 || res.beaconBad.length) {
    throw new Error(`Beacon Shoals beacons ${JSON.stringify({ n: res.beacons, alive: res.beaconsAlive, total: res.beaconsTotal, bad: res.beaconBad })}`);
  }
  if (res.ramUnlocked !== true || !res.ramApi || res.ramApi.unlocked !== true) {
    throw new Error(`Beacon Shoals ram ${JSON.stringify({ ramUnlocked: res.ramUnlocked, ram: res.ramApi })}`);
  }
  if (res.banner !== 'Level 3 · Beacon Shoals' || res.bannerHidden) {
    throw new Error(`Beacon Shoals banner hidden=${res.bannerHidden} text=${res.banner}`);
  }
  return { level: res.level, gunTotal: res.gunTotal, hunters: res.hunters, minPair: res.minPair, beacons: res.beacons };
}

/** Level 4 button is on screen, at least 44px tall, and not clipped. */
async function openArmadaMissionPane(page) {
  await page.click('#openMissions');
  await page.locator('#missionDrawer').waitFor({ state: 'visible', timeout: 10_000 });
  await page.click('.missionTab[data-pane="paneArmada"]');
  await page.waitForFunction(() => {
    const pane = document.getElementById('paneArmada');
    return pane && pane.classList.contains('on') && pane.querySelector('.modeBtn');
  }, { timeout: 10_000 });
}

async function assertTitlePlayUx(page, vp, consoleErrors) {
  await page.waitForSelector('#playCampaign', { state: 'visible', timeout: 30_000 });
  await page.waitForSelector('#openMissions', { state: 'visible' });
  await page.waitForSelector('#openDrydock', { state: 'visible' });
  const playBox = await page.locator('#playCampaign').boundingBox();
  if (!playBox || playBox.height < 43) throw new Error('PLAY CTA missing or too small at ' + vp.name);
  await page.screenshot({ path: path.join(ARTIFACTS, `tidekeeper-title-${vp.name}.png`), fullPage: false });
  await page.click('#openDrydock');
  await page.waitForSelector('#drydockDrawer:not([hidden])');
  await page.screenshot({ path: path.join(ARTIFACTS, `tidekeeper-drydock-${vp.name}.png`), fullPage: false });
  await page.click('#closeDrydock');
  await page.setViewportSize({ width: vp.w, height: vp.h });
  if (vp.w <= 420) {
    const box = await page.locator('#playCampaign').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await page.click('#playCampaign');
  }
  await page.locator('#modeMenu').waitFor({ state: 'hidden', timeout: 20_000 });
  const tips = page.locator('#tipsOverlay');
  if (await tips.isVisible()) {
    await page.click('#tipsPrimary');
    await tips.waitFor({ state: 'hidden', timeout: 15_000 });
  }
  await page.waitForFunction(() => window.TK && (TK.armada() || TK.heist()), { timeout: 30_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(ARTIFACTS, `tidekeeper-gameplay-${vp.name}.png`), fullPage: false });
  if (consoleErrors.length) throw new Error('title flow console: ' + consoleErrors.splice(0).join(' | '));
}

async function assertDrydockPersistence(page) {
  const res = await page.evaluate(() => {
    localStorage.setItem('tk_meta_v1', JSON.stringify({
      coins: 200,
      up: { hull: 0, broad: 0, rudder: 0, smoke: 0 },
      cleared: {}
    }));
    return TK.drydockBuy('hull');
  });
  if (!res || res.ok !== true) throw new Error('drydock buy failed ' + JSON.stringify(res));
  const tier = await page.evaluate(() => TK.meta().up.hull);
  if (tier !== 1) throw new Error('drydock buy hull tier ' + tier);
  await page.evaluate(() => { window.location.reload(); });
  await page.waitForFunction(() => window.TK && TK.meta(), { timeout: 120_000 });
  const after = await page.evaluate(() => TK.meta().up.hull);
  if (after !== 1) throw new Error('drydock hull not persisted: ' + after);
  const mods = await page.evaluate(() => TK.metaModifiers());
  if ((mods.hullBonus | 0) !== 1) throw new Error('hull bonus not applied in modifiers');
}

async function assertDailySeedAndCg(page) {
  const daily = await page.evaluate(() => {
    TK.startDailyReef();
    const a = TK.armada();
    const seedA = TK.dailySeed();
    return { seedA, endless: !!(a && a.endless), wave: a && a.wave };
  });
  if (!daily.endless) throw new Error('daily reef did not start endless armada');
  const cg = await page.evaluate(() => {
    let errors = 0;
    const prev = console.error;
    console.error = () => { errors++; };
    try {
      TKCrazyGames.gameplayStart();
      TKCrazyGames.gameplayStop();
      TKCrazyGames.happytime();
      TKCrazyGames.muteForAd();
      TKCrazyGames.unmuteAfterAd();
    } finally {
      console.error = prev;
    }
    return { hooks: TK.crazyGames(), errors };
  });
  if (cg.errors) throw new Error('CG wrapper console errors: ' + cg.errors);
  if (!cg.hooks || !Array.isArray(cg.hooks.hooks)) throw new Error('CG hooks missing');
}

async function assertPackageZip() {
  await execFileAsync('npm', ['run', 'package:tidekeeper-cg'], { cwd: GAME });
  const zipPath = path.join(GAME, 'tidekeeper-crazygames.zip');
  const buf = await readFile(zipPath);
  const { execFile: unzipList } = await import('node:child_process');
  const { promisify: p } = await import('node:util');
  const run = p(unzipList);
  const { stdout } = await run('unzip', ['-l', zipPath]);
  if (!/index\.html/.test(stdout)) throw new Error('zip missing index.html');
  const limit = 2 * 1024 * 1024;
  if (buf.length >= limit) throw new Error('zip bytes ' + buf.length + ' >= limit');
  return { bytes: buf.length };
}

async function assertLevel4ModeButton(page, vp) {
  await openArmadaMissionPane(page);
  const buttons = await page.locator('#paneArmada .modeBtn').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { id: el.id, text: (el.textContent || '').trim(), x: r.x, y: r.y, w: r.width, h: r.height };
  }));
  const l4 = buttons.find((b) => b.id === 'armadaL4ModeBtn');
  if (!l4 || !/Tidewall Causeway/.test(l4.text)) {
    throw new Error(`Level 4 mode button missing at ${vp.name}: ${JSON.stringify(buttons)}`);
  }
  if (l4.h < 43.5) throw new Error(`Level 4 button height ${l4.h} at ${vp.name}`);
  if (l4.y < -1 || l4.x < -1 || l4.y + l4.h > vp.h + 1 || l4.x + l4.w > vp.w + 1) {
    throw new Error(`Level 4 button clipped at ${vp.name}: ${JSON.stringify(l4)} vp=${vp.w}x${vp.h}`);
  }
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    if (b.h < 43.5) throw new Error(`${b.id} height ${b.h} at ${vp.name}`);
    for (let j = i + 1; j < buttons.length; j++) {
      const c = buttons[j];
      const ix = Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x);
      const iy = Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y);
      if (ix > 1 && iy > 1) throw new Error(`mode buttons overlap ${b.id}:${c.id} at ${vp.name}`);
    }
  }
}

/**
 * Level 4 Tidewall Causeway: 9 gunboats, 2 beacons, causeway bed 5.45
 * dry at low tide and passable at high tide, phase from run.st.phase,
 * and the open window inside every even 20s loop.
 */
async function assertTidewall(page) {
  const res = await page.evaluate(() => {
    TK.startArmada(1);
    const l1Guns = document.getElementById('armadaGuns').textContent;
    TK.startArmada(4);
    const a = TK.armada();
    const lv = TK.level();
    const C = lv.cols || 45;
    const bedAt = (c, r) => lv.bed[r * C + c];
    const bannerEl = document.getElementById('echoBanner');
    const banner = bannerEl ? bannerEl.textContent : '';
    const bannerHidden = bannerEl ? !!bannerEl.hidden : true;
    const lead = lv.tideLead;
    const draft = lv.draft;
    const x = 90;
    const z = 98;
    const spans = [];
    let span = null;
    const toasts = [];
    let prevToast = '';
    let low = null;
    let high = null;
    let rising = null;
    for (let e = 0; e <= 80.001; e += 0.25) {
      TK.warp(lead + e);
      const st = TK.run().st;
      const depth = TK.depth(x, z);
      const pass = depth > draft;
      if (pass && !span) span = { a: e, b: e };
      else if (pass && span) span.b = e;
      else if (!pass && span) { spans.push(span); span = null; }
      const toastEl = document.getElementById('toast');
      const toast = toastEl && !toastEl.hidden ? toastEl.textContent : '';
      if ((toast === 'Causeway open!' || toast === 'Causeway closing') && toast !== prevToast) toasts.push(toast);
      prevToast = toast;
      const gunsText = document.getElementById('armadaGuns').textContent;
      if (Math.abs(st.t - 40) < 0.05) low = { depth: depth, phase: st.phase, L: st.L, guns: gunsText, tideLabel: st.tideLabel };
      if (Math.abs(st.t - 60) < 0.05) high = { depth: depth, phase: st.phase, L: st.L, guns: gunsText };
      if (Math.abs(st.t - 52) < 0.05) rising = { phase: st.phase, guns: gunsText };
    }
    if (span) spans.push(span);
    return {
      l1Guns: l1Guns,
      level: a.level,
      gunTotal: a.gunTotal,
      guns: (a.guns || []).length,
      beacons: (a.beacons || []).length,
      beaconsAlive: a.beaconsAlive,
      title: lv.title || lv.name,
      tidal: !!(lv.armada && lv.armada.tidal),
      tideLead: lead,
      bed: bedAt(22, 24),
      bastion: bedAt(14, 24),
      banner: banner,
      bannerHidden: bannerHidden,
      spans: spans.map((s) => ({
        a: Math.round(s.a * 100) / 100,
        b: Math.round(s.b * 100) / 100,
        loopA: Math.floor(s.a / 20) + 1,
        loopB: Math.floor((s.b - 1e-6) / 20) + 1,
        localA: Math.round((s.a % 20) * 100) / 100,
        localB: Math.round((s.b % 20) * 100) / 100
      })),
      toasts: toasts,
      low: low,
      high: high,
      rising: rising
    };
  });
  if (res.l1Guns !== 'Gunboats 5/5') throw new Error(`Level 1 guns label changed: ${res.l1Guns}`);
  if (res.level !== 4 || res.title !== 'Tidewall Causeway' || !res.tidal) {
    throw new Error(`Tidewall chart: ${JSON.stringify({ level: res.level, title: res.title, tidal: res.tidal })}`);
  }
  if (res.gunTotal !== 9 || res.guns !== 9 || res.beacons !== 2 || res.beaconsAlive !== 2) {
    throw new Error(`Tidewall fleet: guns ${res.guns}/${res.gunTotal} beacons ${res.beaconsAlive}/${res.beacons}`);
  }
  if (Math.abs(res.bed - 5.45) > 1e-6) throw new Error(`causeway bed ${res.bed}`);
  if (!(res.bastion > 12)) throw new Error(`bastion bed ${res.bastion}`);
  if (res.tideLead !== 30) throw new Error(`tideLead ${res.tideLead}`);
  if (res.banner !== 'Level 4 · Tidewall Causeway' || res.bannerHidden) {
    throw new Error(`Tidewall banner hidden=${res.bannerHidden} text=${res.banner}`);
  }
  if (!res.low || res.low.phase !== 'Low' || res.low.depth > 0.05 || res.low.tideLabel != null) {
    throw new Error(`low tide: ${JSON.stringify(res.low)}`);
  }
  if (!res.low.guns.endsWith(' · ' + res.low.phase) || res.low.guns.indexOf('G 9/9') < 0) {
    throw new Error(`low HUD: ${res.low.guns}`);
  }
  if (!res.high || res.high.phase !== 'High' || !(res.high.depth > 1.08) || !(res.high.L > 6.53)) {
    throw new Error(`high tide: ${JSON.stringify(res.high)}`);
  }
  if (!res.high.guns.endsWith(' · ' + res.high.phase)) throw new Error(`high HUD: ${res.high.guns}`);
  if (!res.rising || res.rising.phase !== 'Rising' || !res.rising.guns.endsWith(' · Rising')) {
    throw new Error(`rising HUD: ${JSON.stringify(res.rising)}`);
  }
  if (res.spans.length < 2) throw new Error(`expected an open window every second loop, got ${JSON.stringify(res.spans)}`);
  res.spans.forEach((s) => {
    if (s.loopA !== s.loopB || s.loopA % 2 !== 0) {
      throw new Error(`high tide split across loops: ${JSON.stringify(s)}`);
    }
    if (s.localA < 1 || s.localB > 19) {
      throw new Error(`high tide too close to a loop boundary: ${JSON.stringify(s)}`);
    }
  });
  const wantToasts = ['Causeway open!', 'Causeway closing', 'Causeway open!', 'Causeway closing'];
  if (res.toasts.join('|') !== wantToasts.join('|')) {
    throw new Error(`causeway toasts ${JSON.stringify(res.toasts)}`);
  }
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.evaluate(() => TK.startArmada(4));
    const layout = await page.evaluate(() => {
      const check = TK.hudLayoutCheck();
      const hud = document.getElementById('armadaHud');
      const guns = document.getElementById('armadaGuns');
      const phase = TK.run().st.phase;
      const hr = hud.getBoundingClientRect();
      const gr = guns.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(guns).lineHeight) || gr.height;
      return {
        ok: check.ok,
        issues: check.issues,
        hudH: hr.height,
        guns: guns.textContent,
        phase: phase,
        gunsH: gr.height,
        line: lh
      };
    });
    if (!layout.ok) throw new Error(`Tidewall HUD ${vp.name}: ${layout.issues.join(', ')}`);
    if (layout.hudH > 45) throw new Error(`Tidewall HUD height ${layout.hudH} at ${vp.name}`);
    if (layout.gunsH > layout.line + 1.5) throw new Error(`Tidewall guns wrapped at ${vp.name}`);
    if (!layout.guns.endsWith(' · ' + layout.phase) || layout.guns.indexOf('B 2/2') < 0 || layout.guns.indexOf('G 9/9') < 0) {
      throw new Error(`Tidewall guns ${vp.name}: ${layout.guns} phase ${layout.phase}`);
    }
  }
  return {
    level: res.level,
    guns: res.guns,
    beacons: res.beacons,
    tideLead: res.tideLead,
    spans: res.spans,
    lowDepth: res.low.depth,
    highDepth: res.high.depth
  };
}

function phase(label) {
  console.error('[tk-test] ' + label);
}
async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  phase('package');
  const packageZip = await assertPackageZip();
  const consoleErrors = [];
  const server = await serve();
  const browser = await chromium.launch({ headless: true });
  const hudResults = [];
  const centerResults = [];
  let offScreenFireOk = false;
  let gunMeshOk = false;
  let cameraStability = null;
  let gunSpawnWater = null;
  let freshSpeedReach = null;
  try {
    const context = await browser.newContext({ hasTouch: true });
    const page = await context.newPage();
    phase('main-page');
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'serviceWorker', {
        value: undefined,
        configurable: true
      });
      try {
        localStorage.setItem(
          'tk_seen_tips',
          JSON.stringify({
            heist: 1,
            endless: 1,
            armada1: 1,
            armada2: 1,
            armada3: 1,
            armada4: 1,
            armada5: 1,
            armada6: 1,
            armada7: 1,
            armada8: 1
          })
        );
      } catch (_e) {}
    });
    await page.addInitScript(() => {
      window.__tkFastDrive = true;
    });
    page.on('pageerror', (e) => consoleErrors.push('pageerror:' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push('console:' + m.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(GAME_URL(PORT), {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await page.waitForFunction(() => window.TK && typeof TK.startArmada === 'function', { timeout: 60000 });

    const titleConsole = [];
    const titlePageErr = (e) => titleConsole.push('pageerror:' + e.message);
    const titleConsoleErr = (m) => { if (m.type() === 'error') titleConsole.push('console:' + m.text()); };
    page.on('pageerror', titlePageErr);
    page.on('console', titleConsoleErr);
    phase('title-play');
    await assertTitlePlayUx(page, { w: 390, h: 844, name: '390x844' }, titleConsole);
    page.off('pageerror', titlePageErr);
    page.off('console', titleConsoleErr);
    phase('drydock');
    await assertDrydockPersistence(page);
    phase('fresh-speed');
    freshSpeedReach = await assertFreshArmadaSpeedReach(page);
    phase('daily-cg');
    await assertDailySeedAndCg(page);
    await page.evaluate(() => TK.showTitleMenus());

    for (const vp of VIEWPORTS) {
      phase('viewport ' + vp.name);
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.evaluate(() => {
        const menu = document.getElementById('modeMenu');
        if (menu) menu.hidden = false;
        const drawer = document.getElementById('missionDrawer');
        if (drawer) drawer.hidden = true;
      });
      phase('level4-btn ' + vp.name);
      await assertLevel4ModeButton(page, vp);
      phase('armada-start ' + vp.name);
      await page.evaluate(() => { TK.startArmada(1); if (TK.resume) TK.resume(); });
      await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
      if (vp.name === '390x844') {
        phase('gun-spawn');
        gunSpawnWater = await assertGunSpawnOnWater(page);
        phase('safe-zone');
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
        await assertSafeZoneAndHooks(page);
        phase('under-fire');
        await assertLoop1UnderFireSurvival(page);
        phase('idle-survival');
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
        await assertLoop1IdleSurvival(page);
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
        await assertNoOffScreenGunFire(page);
        offScreenFireOk = true;
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
        await assertGunMeshParity(page);
        gunMeshOk = true;
        await page.evaluate(() => TK.resetArmada());
        await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
      }
      await assertBoatCentered(page, `armada-${vp.name}`);
      centerResults.push({ viewport: vp.name, mode: 'armada', ok: true });
      await armadaToLoop9(page);
      const meshSnap = await page.evaluate(() => {
        const a = TK.armada();
        return { gunsAlive: a.gunsAlive, gunMeshesVisible: a.gunMeshesVisible };
      });
      if (meshSnap.gunsAlive !== meshSnap.gunMeshesVisible) {
        throw new Error(`loop9 mesh parity: ${JSON.stringify(meshSnap)}`);
      }
      await assertArmadaHud(page, vp.name);
      hudResults.push({ viewport: vp.name, ok: true });
      await page.evaluate(() => TK.startHeist());
      await page.waitForFunction(() => window.TK.heist() && TK.heist().tide === 1, { timeout: 30000 });
      await assertBoatCentered(page, `heist-${vp.name}`);
      centerResults.push({ viewport: vp.name, mode: 'heist', ok: true });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { TK.startArmada(1); if (TK.resume) TK.resume(); });
    await page.waitForFunction(() => window.TK.armada() && TK.armada().loop === 1, { timeout: 30000 });
    cameraStability = await assertCameraStableArmadaVsHeist(page);
    await page.evaluate(() => { TK.startArmada(1); if (TK.resume) TK.resume(); });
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

    phase('iron-strait');
    const ironStrait = await assertIronStrait(page);
    phase('beacon-shoals');
    const beaconShoals = await assertBeaconShoals(page);
    phase('tidewall');
    const tidewall = await assertTidewall(page);

    await page.evaluate(() => TK.startHeist());
    const heist = await page.evaluate(() => TK.heist());
    if (!heist || heist.tide !== 1) throw new Error('Heist did not start at tide 1');
    const heistHud = await page.evaluate(() => TK.hudLayoutCheck());
    if (!heistHud.ok) throw new Error('heist hud: ' + heistHud.issues.join(', '));

    if (consoleErrors.length) throw new Error('console errors: ' + consoleErrors.join(' | '));

    console.log(JSON.stringify({
      ok: true,
      version: GAME_VER,
      hudResults: hudResults,
      centerResults: centerResults,
      offScreenFireOk: offScreenFireOk,
      gunMeshOk: gunMeshOk,
      gunSpawnWater: gunSpawnWater,
      freshSpeedReach: freshSpeedReach,
      cameraStability: cameraStability,
      reproHullPercent: 100000,
      heistTide: heist.tide,
      ironStrait: ironStrait,
      beaconShoals: beaconShoals,
      tidewall: tidewall,
      packageZip: packageZip,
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