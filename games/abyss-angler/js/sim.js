import {
  DIVE_RELICS, HAZARDS, LANE, LEGEND_SPAWNS, M2W, REGION_BOXES, REGION_CLAMS, REGION_HZ, REGION_RELICS, SPECIES, ZONES,
  dayKey, derbyTargets, hashString, medalFor, mulberry32, perkValue, rollWeight,
  unlockedDiveDepth, upgradeValue, zoneIndex
} from './data.js?v=aa3-p5';
import { creatureBounds } from './creatures.js?v=aa3-p5';
import { applyCurrents, activeBoss, findChest, phase2, tickLureSkills } from './future.js?v=aa3-p5';
import { saveGame } from './save.js?v=aa3-p5';
import {
  clearField, installField, registerBosses, resetSkills, setSkillListener, stepTension, sweetBand, tensionPulse
} from './phase2.js?v=aa3-p5';
import { bumpContracts, refreshUnlocks, rollDerbyDay } from './phase3.js?v=aa3-p5';
import { applyRegionField, beginSail } from './phase5.js?v=aa3-p5';

const PLAY = new Set(['drop', 'descent', 'ascent', 'toss', 'dive', 'rise']);
let seq = 1;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
let rngFn = Math.random;
function rand(a, b) { return a + rngFn() * (b - a); }
function withRng(fn, run) {
  const prev = rngFn;
  rngFn = fn;
  try { run(); } finally { rngFn = prev; }
}
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

function pickW(list) {
  let t = 0;
  for (const o of list) t += o.w;
  let r = rngFn() * t;
  for (const o of list) {
    r -= o.w;
    if (r <= 0) return o;
  }
  return list[list.length - 1];
}

export function createSim(save, audio) {
  const sim = {
    mode: 'title',
    paused: false,
    t: 0,
    modeT: 0,
    hook: { x: 0, depth: 2.2, tx: 0, vx: 0, vy: 0 },
    fish: [],
    coins: [],
    hooked: [],
    toss: [],
    texts: [],
    fx: [],
    banner: null,
    combo: 0,
    comboT: 0,
    maxCombo: 0,
    armor: 0,
    cap: 3,
    coinGot: 0,
    lostN: 0,
    deep: 0,
    maxDepth: 60,
    tutorial: false,
    zoneSeen: { 0: 1 },
    inv: 0,
    ending: 0,
    endT: 0,
    worldGen: 1,
    summary: null,
    sens: 1.15,
    hookR: 0.28,
    magR: 0,
    coinMul: 1,
    lantern: 90,
    lureLv: 0,
    shake: 0,
    ambient: true,
    pearlGot: 0,
    tension: null,
    sonar: null,
    decoyT: 0,
    dashT: 0,
    modeBefore: '',
    derbyRun: null,
    debugFreeze: false,
    frenzy: 0,
    frenzyMul: 1,
    comboFlash: 0,
    hitStop: 0,
    startDepth: 0,
    chestBonus: 0,
    dive: null,
    region: 'atoll',
    sail: null
  };

  function activeRegion() {
    return save.region || 'atoll';
  }

  function inRegion(sp) {
    return !!sp && (sp.reg || 'atoll') === activeRegion();
  }

  function popup(x, depth, text, color, size) {
    sim.texts.push({
      x, y: -depth * M2W + 0.35, z: 0.55,
      text, color: color || '#ffffff', life: 1.25, max: 1.25, size: size || 16
    });
    if (sim.texts.length > 24) sim.texts.splice(0, sim.texts.length - 24);
  }

  function burst(x, depth, color, n, speed) {
    sim.fx.push({ k: 'burst', x, y: -depth * M2W, z: 0.2, color, n: n || 12, speed: speed || 2.2 });
  }

  function bubbles(x, depth, n) {
    sim.fx.push({ k: 'bubbles', x, y: -depth * M2W, z: 0, n: n || 8 });
  }

  function shake(amount) {
    sim.fx.push({ k: 'shake', m: amount });
    sim.shake = Math.max(sim.shake, amount);
  }

  function makeFish(sp, x, depth, dir, roam) {
    const speed = (sp.spd || 0) * 0.0128 * rand(0.85, 1.15);
    return {
      id: seq++,
      sp,
      hz: !!sp.hz,
      x, depth,
      base: depth,
      z: Math.sin(depth * 0.7 + x) * 0.28,
      dir: dir || (rngFn() < 0.5 ? -1 : 1),
      spd: sp.hz && sp.spd === 0 ? 0 : speed,
      home: roam ? roam.home : null,
      span: roam ? roam.span : 0,
      phase: rand(0, Math.PI * 2),
      caught: false,
      gone: false,
      dead: false,
      stun: 0,
      kx: 0,
      puff: 0,
      fullTxt: false,
      mult: 1,
      kg: rollWeight(sp, rngFn),
      boss: false,
      struggle: false,
      secured: false,
      ping: 0,
      gold: false,
      ambush: false,
      predator: false,
      lunge: 0,
      linger: 0,
      alert: 0
    };
  }

  function buildAmbient() {
    sim.fish = [];
    sim.coins = [];
    sim.hooked = [];
    sim.toss = [];
    sim.texts = [];
    sim.banner = null;
    sim.ambient = true;
    sim.region = activeRegion();
    clearField();
    const school = SPECIES.filter(s => inRegion(s) && !s.leg).sort((a, b) => a.min - b.min).slice(0, 5);
    for (let i = 0; i < 8; i++) {
      const sp = school[i % school.length];
      const depth = rand(1.6, 7.5);
      sim.fish.push(makeFish(sp, rand(-LANE + 0.3, LANE - 0.3), depth, i % 2 ? 1 : -1));
    }
    sim.worldGen++;
  }

  function buildTutorial(maxDepth) {
    const byId = id => SPECIES.find(s => s.id === id);
    const placed = [
      { sp: byId('clown'), depth: 18, x: 0.15 },
      { sp: byId('tang'), depth: 30, x: 0.45 },
      { sp: byId('bream'), depth: 44, x: 0.2 },
      { sp: byId('sardine'), depth: 54, x: 0.35 }
    ];
    for (const p of placed) {
      if (p.depth < maxDepth - 1) sim.fish.push(makeFish(p.sp, p.x, p.depth, 1, { home: p.x, span: 0.5 }));
    }
    /* Scenic fish stay on the right so the left lane is a clear first dive. */
    sim.fish.push(makeFish(byId('sardine'), 2.35, 22, -1, { home: 2.25, span: 0.4 }));
    sim.fish.push(makeFish(byId('clown'), 2.5, 40, 1, { home: 2.35, span: 0.35 }));
    sim.coins.push({ id: seq++, x: 0.1, depth: 24, v: 2, pearl: false, got: false });
    sim.coins.push({ id: seq++, x: 0.4, depth: 36, v: 2, pearl: false, got: false });
    sim.coins.push({ id: seq++, x: 0.25, depth: 49, v: 12, pearl: true, got: false });
  }

  function buildWorld(maxDepth) {
    sim.fish = [];
    sim.coins = [];
    sim.region = activeRegion();
    if (sim.tutorial) {
      buildTutorial(maxDepth);
      clearField();
      sim.worldGen++;
      return;
    }
    let y = 14;
    while (y < maxDepth - 1.5) {
      const z = zoneIndex(y);
      const zone = ZONES[z];
      y += rand(4.4, 7.4) * (z >= 3 ? 0.92 : 1);
      if (y >= maxDepth - 1) break;
      const x = rand(-LANE + 0.35, LANE - 0.35);
      if (rngFn() < zone.hp && y > 10) {
        const table = activeRegion() === 'atoll' ? zone.hz : (REGION_HZ[activeRegion()] || zone.hz);
        const bag = [];
        for (const k in table) if (table[k] > 0 && HAZARDS[k]) bag.push({ k, w: table[k] });
        if (bag.length) {
          const h = HAZARDS[pickW(bag).k];
          sim.fish.push(makeFish(h, x, y, rngFn() < 0.5 ? -1 : 1));
          continue;
        }
      }
      const cands = SPECIES.filter(s => inRegion(s) && y >= s.min && y <= s.max && !s.leg);
      if (!cands.length) continue;
      const s = pickW(cands);
      const dir = rngFn() < 0.5 ? -1 : 1;
      sim.fish.push(makeFish(s, x, y, dir));
      if (s.id === 'sardine' && rngFn() < 0.5) {
        for (let k = 0; k < 3; k++) {
          const yy = y + rand(-1.2, 1.2);
          sim.fish.push(makeFish(s, clamp(x + rand(-0.8, 0.8), -LANE + 0.3, LANE - 0.3), yy, dir));
        }
      }
    }
    for (let cy = 16; cy < maxDepth - 2; cy += rand(8, 16)) {
      const z = zoneIndex(cy);
      if (rngFn() < 0.48) {
        const n = 3 + (rngFn() * 3 | 0);
        const cx = rand(-LANE + 0.5, LANE - 0.5);
        const vert = rngFn() < 0.5;
        for (let k = 0; k < n; k++) {
          sim.coins.push({
            id: seq++,
            x: clamp(cx + (vert ? Math.sin(k) * 0.2 : (k - n / 2) * 0.38), -LANE + 0.3, LANE - 0.3),
            depth: cy + (vert ? k * 1.6 : 0),
            v: Math.round((1 + z) * (1 + z * 0.5)),
            pearl: false,
            got: false
          });
        }
      } else if (rngFn() < 0.07) {
        sim.coins.push({
          id: seq++,
          x: rand(-LANE + 0.4, LANE - 0.4),
          depth: cy,
          v: 12 * (z + 1) * (z + 1),
          pearl: true,
          got: false
        });
      }
    }
    if (maxDepth > 90) {
      const schools = maxDepth > 700 ? 2 : 1;
      for (let s = 0; s < schools; s++) {
        const lo = Math.min(48, maxDepth * 0.25);
        const hi = Math.max(lo + 8, maxDepth * 0.72);
        spawnFrenzy(rand(lo, hi));
      }
    }
    spawnAmbush(maxDepth);
    for (const spot of LEGEND_SPAWNS) {
      if (spot.depth > maxDepth - 2) continue;
      const sp = SPECIES.find(s => s.id === spot.id);
      if (!sp || !inRegion(sp)) continue;
      const fish = makeFish(sp, spot.x, spot.depth, spot.x > 0 ? -1 : 1, { home: spot.x, span: 0.42 });
      fish.boss = true;
      sim.fish.push(fish);
    }
    installField(sim, rngFn);
    applyRegionField(sim);
    registerBosses(sim);
    sim.worldGen++;
  }

  function spawnFrenzy(depth) {
    const pool = SPECIES.filter(s => inRegion(s) && !s.leg && !s.ambush && depth >= s.min && depth <= s.max);
    if (!pool.length) return;
    const sp = pickW(pool);
    const cx = rand(-1.1, 1.1);
    const dir = rngFn() < 0.5 ? -1 : 1;
    for (let k = 0; k < 4; k++) {
      const f = makeFish(sp, clamp(cx + rand(-0.5, 0.5), -LANE + 0.3, LANE - 0.3), depth + rand(-0.8, 0.8), dir);
      f.gold = true;
      sim.fish.push(f);
    }
  }

  function spawnAmbush(maxDepth) {
    const pool = SPECIES.filter(s => inRegion(s) && s.ambush);
    const sp = pool[0] || (activeRegion() === 'atoll' ? SPECIES.find(s => s.id === 'angler') : null);
    if (!sp) return;
    const depths = activeRegion() === 'atoll' ? [400, 640, 900, 1320, 1580] : [180, 420, 760, 1100, 1500];
    for (const depth of depths) {
      if (depth > maxDepth - 6) continue;
      const x = rand(-1.4, 1.4);
      const f = makeFish(sp, x, depth, x > 0 ? -1 : 1, { home: x, span: 0.55 });
      f.ambush = true;
      sim.fish.push(f);
    }
  }

  function gear() {
    sim.cap = upgradeValue(save, 'hook');
    sim.armor = upgradeValue(save, 'armor');
    sim.lantern = upgradeValue(save, 'lantern');
    sim.lureLv = save.up.lure | 0;
    sim.hookR = 0.26 + sim.lureLv * 0.05;
    sim.sens = 1.14 + sim.lureLv * 0.1;
    sim.magR = (save.up.magnet | 0) * 3.4 * M2W;
    sim.coinMul = 1 + (save.up.magnet | 0) * 0.25;
    sim.maxDepth = upgradeValue(save, 'line');
    sim.startDepth = perkValue(save, 'drop') || 0;
    sim.chestBonus = (save.perks && save.perks.chest) | 0;
    sim.region = activeRegion();
  }

  function hookFish(f) {
    if (f.gold && sim.mode === 'ascent') {
      sim.frenzy = 7;
      sim.frenzyMul = 2;
      if (!save.stats) save.stats = { trapsHauled: 0, treasureDives: 0, relics: 0, frenzy: 0 };
      save.stats.frenzy = (save.stats.frenzy | 0) + 1;
      popup(f.x, f.depth, 'GOLDEN FRENZY x2', '#ffd76a', 20);
      audio.play('fanfare');
    }
    f.caught = true;
    let mult = 1 + Math.min(sim.combo, 10) * 0.1;
    if (sim.frenzy > 0) mult *= sim.frenzyMul || 2;
    f.mult = mult;
    sim.hooked.push(f);
    audio.play('catch', sim.hooked.length);
    bubbles(f.x, f.depth, 8);
    burst(f.x, f.depth, f.sp.c2 || '#ffffff', 10, 2);
    const tag = f.sp.name + (f.mult > 1.01 ? ' x' + f.mult.toFixed(1) : '');
    popup(f.x, f.depth, tag, f.sp.leg ? '#ffd76a' : '#ffffff', f.sp.leg ? 20 : 15);
    if (f.sp.leg) {
      f.secured = true;
      shake(0.48);
      sim.hitStop = Math.max(sim.hitStop || 0, 0.1);
      audio.play('legend');
      burst(f.x, f.depth, '#ffd76a', 28, 3.4);
      popup(0, sim.hook.depth, 'LEGENDARY', '#ffd76a', 28);
    } else if (f.gold || f.sp.val >= 180) {
      shake(0.3);
      sim.hitStop = Math.max(sim.hitStop || 0, 0.07);
    } else shake(0.16);
  }

  function loseFish(n) {
    const loose = sim.hooked.filter(f => !f.secured);
    let count = n < 0 ? Math.ceil(loose.length / 2) : n;
    let lost = 0;
    for (let i = sim.hooked.length - 1; i >= 0 && lost < count; i--) {
      if (sim.hooked[i].secured) continue;
      const f = sim.hooked.splice(i, 1)[0];
      f.caught = false;
      f.gone = true;
      f.dir = rngFn() < 0.5 ? -1 : 1;
      f.spd = Math.max(f.spd, 2.4);
      lost++;
    }
    sim.lostN += lost;
    sim.combo = 0;
    sim.comboT = 0;
    return lost;
  }

  function hitHazard(f, phase) {
    sim.inv = 0.75;
    if (f.sp.id === 'mine') {
      f.dead = true;
      audio.play('boom');
      shake(0.42);
      sim.hitStop = Math.max(sim.hitStop || 0, 0.11);
      burst(f.x, f.depth, '#ffb040', 36, 4);
      burst(f.x, f.depth, '#fff2a0', 16, 2.4);
      bubbles(f.x, f.depth, 14);
    } else if (f.sp.id === 'puffer') {
      audio.play('bump');
      shake(0.4);
      f.puff = 1;
      burst(f.x, f.depth, '#fff0b0', 14, 2.2);
    } else {
      audio.play('sting');
      shake(0.35);
      burst(f.x, f.depth, f.sp.c1, 14, 2.2);
    }
    if (phase === 'ascent') {
      const lost = loseFish(f.sp.lose);
      popup(sim.hook.x, sim.hook.depth, lost ? ('-' + lost + ' fish') : f.sp.name, '#ff8d9a', 18);
    } else {
      popup(sim.hook.x, sim.hook.depth, f.sp.name, '#ff8d9a', 17);
    }
  }

  function startAscent(why) {
    if (sim.mode === 'ascent') return;
    sim.mode = 'ascent';
    sim.modeT = 0;
    sim.inv = Math.max(sim.inv, 0.35);
    if (why === 'max') {
      popup(sim.hook.x, sim.hook.depth, 'Line maxed. Reel in!', '#8affc8', 18);
      audio.play('reel');
    }
  }

  function hits(f) {
    if (f.dead || f.caught || f.gone || f.stun > 0) return false;
    const b = creatureBounds(f.sp);
    const along = clamp(sim.hook.x - f.x, -b.half, b.half);
    const dx = sim.hook.x - (f.x + along);
    const dy = (sim.hook.depth - f.depth) * M2W;
    const r = b.r + sim.hookR;
    return dx * dx + dy * dy < r * r;
  }

  function nearFish(cb) {
    const hy = sim.hook.depth;
    for (const f of sim.fish) {
      if (Math.abs(f.depth - hy) > 8) continue;
      if (!hits(f)) continue;
      if (cb(f)) return;
    }
  }

  function updateFish(dt) {
    for (const f of sim.fish) {
      if (f.dead || f.caught) continue;
      if (f.puff > 0) f.puff = Math.max(0, f.puff - dt * 0.55);
      if (f.struggle) {
        f.x += Math.sin(sim.t * 18 + f.phase) * 0.004;
        continue;
      }
      if (f.lureT > 0) {
        f.lureT -= dt;
        const dx = sim.hook.x - f.x;
        const dy = sim.hook.depth - f.depth;
        f.x += Math.sign(dx) * Math.min(Math.abs(dx), 3.2 * dt);
        f.base += dy * Math.min(1, dt * 4);
        f.depth = f.base + Math.sin(sim.t * 1.5 + f.phase) * 0.12;
        continue;
      }
      if ((f.ambush || f.sp.ambush) && !f.predator && !f.gone && !sim.ambient && (sim.mode === 'descent' || sim.mode === 'ascent')) {
        const dx = sim.hook.x - f.x;
        const dy = sim.hook.depth - f.depth;
        const dist = Math.hypot(dx, dy * M2W);
        const reach = 0.9 + (sim.lantern || 90) / 200;
        const dark = zoneIndex(Math.max(f.depth, sim.hook.depth)) >= 2;
        if (dark && dist < reach && !(f.lunge > 0)) {
          f.linger = (f.linger || 0) + dt;
          f.alert = f.linger;
          if (f.linger > 1.15) {
            f.lunge = 0.72;
            f.linger = 0;
            f.alert = 1;
            burst(f.x, f.depth, '#fff27a', 10, 2.2);
            popup(f.x, f.depth, 'LUNGE', '#ffb070', 15);
          }
        } else if (!(f.lunge > 0)) {
          f.linger = Math.max(0, (f.linger || 0) - dt * 0.65);
          f.alert = f.linger;
        }
        if (f.lunge > 0) {
          f.lunge -= dt;
          const step = Math.min(1, dt * 3.6);
          f.x = clamp(f.x + dx * step, -LANE, LANE);
          f.base += dy * step;
          f.depth = f.base;
          continue;
        }
      }
      if (f.stun > 0) {
        f.stun -= dt;
        f.x = clamp(f.x + f.kx * dt, -LANE, LANE);
        f.kx *= 0.92;
        continue;
      }
      const bob = f.sp.shape === 'jelly' ? 0.7 : 0.35;
      if (!sim.ambient && !f.gone) f.depth = f.base + Math.sin(sim.t * 1.5 + f.phase) * bob;
      else if (sim.ambient) f.depth = f.base + Math.sin(sim.t * 1.2 + f.phase) * 0.25;
      const jelly = f.sp.shape === 'jelly' ? (0.45 + 0.55 * Math.max(0, Math.sin(sim.t * 2 + f.phase))) : 1;
      f.x += f.dir * f.spd * jelly * dt;
      if (f.span) {
        if (f.x > f.home + f.span) { f.x = f.home + f.span; f.dir = -1; }
        else if (f.x < f.home - f.span) { f.x = f.home - f.span; f.dir = 1; }
      } else if (f.x > LANE) { f.x = LANE; f.dir = -1; }
      else if (f.x < -LANE) { f.x = -LANE; f.dir = 1; }
    }
  }

  function updateCoins(dt) {
    for (const c of sim.coins) {
      if (c.got) continue;
      const dx = sim.hook.x - c.x;
      const dy = (sim.hook.depth - c.depth) * M2W;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (sim.magR && dist < sim.magR + 0.15) {
        const step = Math.min(dist, 7.5 * dt);
        c.x += (dx / dist) * step;
        c.depth += ((dy / dist) * step) / M2W;
      }
      if (dist < sim.hookR + 0.26) {
        c.got = true;
        const frenzy = sim.frenzy > 0 ? (sim.frenzyMul || 2) : 1;
        const v = Math.round(c.v * sim.coinMul * frenzy);
        sim.coinGot += v;
        audio.play('coin');
        burst(c.x, c.depth, c.pearl ? '#f4fbff' : '#ffd76a', c.pearl ? 16 : 8, 1.6);
        popup(c.x, c.depth, '+' + v, c.pearl ? '#ffffff' : '#ffd76a', c.pearl ? 17 : 14);
      }
    }
  }

  function trail(dt) {
    let px = sim.hook.x;
    let py = sim.hook.depth;
    for (const f of sim.hooked) {
      const td = py + Math.max(0.85, f.sp.size * 0.012);
      f.x += (px - f.x) * Math.min(1, dt * 14);
      f.depth += (td - f.depth) * Math.min(1, dt * 14);
      px = f.x;
      py = f.depth + f.sp.size * 0.008;
    }
  }

  function startToss() {
    sim.mode = 'toss';
    sim.modeT = 0;
    sim.ending = 0;
    sim.sonar = null;
    sim.decoyT = 0;
    sim.dashT = 0;
    sim.toss = sim.hooked.map((f, i) => ({
      f,
      delay: 0.22 + i * 0.2,
      x: 0, y: 0.65, z: 1.6,
      vx: 0, vy: 0, vz: 0,
      on: false, done: false, tap: false, rot: 0
    }));
    audio.play('splash');
    bubbles(sim.hook.x, 0.2, 16);
    burst(sim.hook.x, 0, '#d8f4ff', 18, 2.6);
  }

  function zoneDone(z) {
    return SPECIES.filter(s => s.z === z).every(s => save.jr[s.id]);
  }

  function finishCast(abandon) {
    if (abandon) {
      sim.paused = false;
      sim.mode = 'dock';
      sim.summary = null;
      buildAmbient();
      return;
    }
    if (sim.mode === 'summary') return;
    const items = {};
    let base = 0;
    let comboB = 0;
    let perf = 0;
    let legends = 0;
    const newSp = [];
    for (const tt of sim.toss) {
      const s = tt.f.sp;
      const v = s.val;
      base += v;
      comboB += v * (tt.f.mult - 1);
      if (tt.tap) perf += v * tt.f.mult;
      if (s.leg) legends++;
      if (!items[s.id]) items[s.id] = { s, n: 0, v: 0 };
      items[s.id].n++;
      items[s.id].v += v;
    }
    const kinds = Object.keys(items).length;
    const varPct = kinds >= 3 ? Math.min(0.5, (kinds - 2) * 0.05) : 0;
    const varB = (base + comboB) * varPct;
    let newB = 0;
    for (const id in items) {
      if (!save.jr[id]) {
        newSp.push(id);
        newB += 20 * (items[id].s.z + 1) * (items[id].s.z + 1);
      }
    }
    const haul = Math.round(base + comboB + perf + varB);
    const total = haul + Math.round(newB) + sim.coinGot;
    const before = ZONES.map((_, i) => zoneDone(i));
    for (const id in items) save.jr[id] = (save.jr[id] || 0) + items[id].n;
    const pages = [];
    ZONES.forEach((zone, i) => {
      if (!before[i] && zoneDone(i)) pages.push(zone.name);
    });
    save.casts++;
    const trapHot = (save.traps || []).some(t => !t.held && (save.casts - (t.castAt | 0)) === (t.needCasts || 0));
    save.coins += total;
    save.earned = (save.earned || 0) + total;
    const dm = sim.deep;
    const record = dm > save.maxDepth + 0.5;
    save.maxDepth = Math.max(save.maxDepth, dm);
    const best = haul > save.bestHaul;
    if (best) save.bestHaul = haul;
    if (!save.records || typeof save.records !== 'object') save.records = {};
    if (!save.legends || typeof save.legends !== 'object') save.legends = {};
    let heavy = null;
    for (const tt of sim.toss) {
      const s = tt.f.sp;
      const payout = Math.round(s.val * (tt.f.mult || 1) * (tt.tap ? 2 : 1));
      const rec = save.records[s.id] || { w: 0, v: 0 };
      if ((tt.f.kg || 0) > (rec.w || 0)) rec.w = tt.f.kg;
      if (payout > (rec.v || 0)) rec.v = payout;
      save.records[s.id] = rec;
      if (s.leg) save.legends[s.id] = (save.legends[s.id] || 0) + 1;
      if (!heavy || (tt.f.kg || 0) > heavy.kg) heavy = { name: s.name, kg: tt.f.kg || 0 };
    }
    save.pearls = (save.pearls || 0) + (sim.pearlGot || 0);
    const taps = sim.toss.filter(t => t.tap).length;
    const zoneAdd = {};
    for (const tt of sim.toss) zoneAdd[tt.f.sp.z] = (zoneAdd[tt.f.sp.z] || 0) + 1;
    for (const z in zoneAdd) bumpContracts(save, 'zone', zoneAdd[z], Number(z), true);
    bumpContracts(save, 'combo', sim.maxCombo, null, true);
    bumpContracts(save, 'perfect', taps, null, true);
    bumpContracts(save, 'depth', dm, null, true);
    bumpContracts(save, 'fish', sim.toss.length, null, true);
    if (legends) bumpContracts(save, 'legend', legends, null, true);
    let derbyInfo = null;
    if (sim.derbyRun) {
      sim.derbyRun.score += total;
      sim.derbyRun.cast += 1;
      const d = save.derby;
      d.date = sim.derbyRun.date;
      d.runScore = sim.derbyRun.score;
      d.runCast = sim.derbyRun.cast;
      d.n = (d.n || 0) + 1;
      d.fish = (d.fish || 0) + sim.toss.length;
      d.deep = Math.max(d.deep || 0, dm);
      d.leg = (d.leg || 0) + legends;
      d.targets = sim.derbyRun.targets;
      const done = sim.derbyRun.cast >= 3;
      d.runOn = !done;
      if (done) {
        const medal = medalFor(sim.derbyRun.score, sim.derbyRun.targets);
        if (sim.derbyRun.score >= (d.best || 0)) {
          d.best = sim.derbyRun.score;
          d.medal = medal;
          d.total = sim.derbyRun.score;
        }
        if (sim.derbyRun.score > (save.bestDerby || 0)) save.bestDerby = sim.derbyRun.score;
        derbyInfo = {
          done: true, score: sim.derbyRun.score, medal, best: d.best,
          targets: sim.derbyRun.targets, cast: 3
        };
        sim.derbyRun = null;
      } else {
        derbyInfo = {
          done: false, score: sim.derbyRun.score, cast: sim.derbyRun.cast,
          targets: sim.derbyRun.targets, best: d.best || 0
        };
      }
    }
    const gained = refreshUnlocks(save);
    saveGame(save);

    const rows = Object.values(items).sort((a, b) => b.v - a.v).map(r => ({
      name: r.s.name,
      n: r.n,
      v: r.v,
      isNew: newSp.includes(r.s.id),
      leg: !!r.s.leg
    }));
    const extras = [];
    if (comboB > 0) extras.push(['Combo bonus', Math.round(comboB)]);
    if (perf > 0) extras.push(['Perfect catches (' + taps + ')', Math.round(perf)]);
    if (varB > 0) extras.push(['Variety (' + kinds + ' species, +' + Math.round(varPct * 100) + '%)', Math.round(varB)]);
    if (newB > 0) extras.push(['New species bonus', Math.round(newB)]);
    if (sim.coinGot) extras.push(['Coins picked up', sim.coinGot]);
    if (sim.pearlGot) extras.push(['Pearls', sim.pearlGot]);
    const notes = [];
    if (!rows.length) notes.push('The hook came up empty. Dodge on the way down, then steer into fish on the way up.');
    if (pages.length) notes.push(pages.join(', ') + ' is fully logged.');
    if (heavy && heavy.kg > 0) notes.push('Heaviest: ' + heavy.name + ', ' + heavy.kg + ' kg.');
    if (gained.length) notes.push('Unlocked: ' + gained.join(', ') + '.');
    if (trapHot) notes.push('A seafloor trap is ready to haul.');
    if (derbyInfo && derbyInfo.done) {
      const label = derbyInfo.medal === 'gold' ? 'Gold' : derbyInfo.medal === 'silver' ? 'Silver' : derbyInfo.medal === 'bronze' ? 'Bronze' : 'No medal';
      notes.push('Derby score ' + fmt(derbyInfo.score) + '. ' + label + '.');
    } else if (derbyInfo) {
      notes.push('Derby cast ' + derbyInfo.cast + ' of 3. Score so far ' + fmt(derbyInfo.score) + '.');
    }
    sim.summary = {
      title: best && haul > 0 ? 'New best haul!' : 'Your haul',
      rows, extras, notes,
      total,
      depth: Math.round(dm),
      record,
      maxCombo: sim.maxCombo,
      lost: sim.lostN,
      bestHaul: save.bestHaul,
      legends,
      pearls: sim.pearlGot || 0,
      derby: derbyInfo
    };
    sim.mode = 'summary';
    sim.paused = false;
    if (newSp.length || pages.length) audio.play('fanfare');
    else audio.play('buy');
  }

  function updateToss(dt) {
    sim.modeT += dt;
    for (const item of sim.toss) {
      if (item.done) continue;
      if (!item.on) {
        if (sim.modeT >= item.delay) {
          item.on = true;
          item.x = rand(-0.7, 0.7);
          item.y = 0.75;
          item.z = 1.5;
          item.vx = rand(-1.5, 1.5);
          item.vy = rand(7.6, 8.8);
          item.vz = rand(0.25, 0.7);
          audio.play('toss');
          bubbles(0, 0.1, 6);
          sim.fx.push({ k: 'splash', x: item.x, y: 0.35, z: item.z, n: 22 });
        }
        continue;
      }
      item.vy -= 12.2 * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      item.rot += dt * (item.vx >= 0 ? 2.2 : -2.2);
      if (item.x < -2.4) { item.x = -2.4; item.vx = Math.abs(item.vx); }
      if (item.x > 2.4) { item.x = 2.4; item.vx = -Math.abs(item.vx); }
      if (item.z > 5.6) { item.z = 5.6; item.vz *= -0.25; }
      if (item.vy < 0 && item.y <= 0.78) {
        item.done = true;
        item.y = 0.78;
        item.z = clamp(item.z, 0.4, 2.2);
        audio.play('land');
        sim.fx.push({ k: 'burst', x: item.x, y: item.y, z: item.z, color: item.tap ? '#ffd76a' : '#d5f0ff', n: 10, speed: 1.5 });
      }
    }
    if (sim.modeT > 14) {
      for (const item of sim.toss) {
        item.done = true;
        item.on = true;
      }
    }
    if (!sim.ending && sim.toss.every(item => item.done) && sim.modeT > 0.4) {
      sim.ending = 1;
      sim.endT = 0.55;
    }
    if (sim.ending === 1) {
      sim.endT -= dt;
      if (sim.endT <= 0) finishCast(false);
    }
  }

  function updatePlay(dt) {
    const h = sim.hook;
    const prev = h.x;
    h.tx = clamp(h.tx, -LANE, LANE);
    h.x += (h.tx - h.x) * Math.min(1, dt * 11);
    h.vx = dt > 0 ? (h.x - prev) / dt : 0;
    sim.inv = Math.max(0, sim.inv - dt);

    if (sim.mode === 'drop') {
      h.vy += 24 * dt;
      h.depth += h.vy * dt;
      if (h.depth >= 0) {
        const jump = Math.min(sim.startDepth || 0, Math.max(0, sim.maxDepth - 8));
        h.depth = jump > 1 ? jump : 0;
        sim.mode = 'descent';
        sim.modeT = 0;
        audio.play('splash');
        burst(h.x, h.depth, '#e8f8ff', 16, 2.4);
        sim.fx.push({ k: 'splash', x: h.x, y: 0.12, z: 0.15, n: 32 });
        bubbles(h.x, 0.4, 12);
        shake(0.2);
        if (jump > 1) popup(h.x, h.depth, 'Quick drop ' + Math.round(jump) + 'm', '#8affc8', 16);
      }
      return;
    }

    if (sim.mode === 'descent' || sim.mode === 'ascent') {
      sim.modeT += dt;
      applyCurrents(h, dt);
      h.tx = clamp(h.tx, -LANE, LANE);
      h.depth = clamp(h.depth, 0, sim.maxDepth + 2);
      const boss = activeBoss(h.depth);
      if (boss && typeof boss.onTick === 'function') boss.onTick(sim, dt);
      tickLureSkills(sim, dt);
      const chest = findChest(h);
      if (chest) {
        chest.opened = true;
        const bonus = chest.coins || 25;
        sim.coinGot += bonus;
        if (chest.pearls) sim.pearlGot = (sim.pearlGot || 0) + chest.pearls;
        popup(h.x, h.depth, 'Chest +' + bonus, '#ffd76a', 18);
        if (chest.pearls) {
          popup(h.x, h.depth - 1.4, '+' + chest.pearls + (chest.pearls === 1 ? ' pearl' : ' pearls'), '#f4fbff', 16);
        }
        if (chest.recharge) {
          for (const sk of phase2.lureSkills) {
            sk.cd = 0;
            sk.active = 0;
            sk.armed = false;
          }
          sim.sonar = null;
          sim.decoyT = 0;
          popup(h.x, h.depth - 2.6, 'Skills recharged', '#8affc8', 15);
        }
        audio.play('chest');
        burst(h.x, h.depth, '#ffd76a', 22, 2.6);
        burst(h.x, h.depth, '#fff6d0', 10, 1.5);
        const ready = bumpContracts(save, 'chest', 1, null, false);
        if (ready.length) popup(h.x, h.depth - 3.6, 'Contract ready', '#8affc8', 15);
      }

      if (sim.mode === 'descent') {
        const sp = (15 + h.depth * 0.02) * (sim.tutorial ? 0.74 : 1);
        h.depth += sp * dt;
        sim.deep = Math.max(sim.deep, h.depth);
        const z = zoneIndex(h.depth);
        if (!sim.zoneSeen[z]) {
          sim.zoneSeen[z] = 1;
          const first = !save.zones.includes(z);
          sim.banner = { z, name: ZONES[z].name, min: ZONES[z].min, t: 2.5, first };
          if (first) {
            save.zones.push(z);
            saveGame(save);
          }
          audio.play('zone');
        }
        if (h.depth >= sim.maxDepth) {
          h.depth = sim.maxDepth;
          startAscent('max');
        } else if (sim.inv <= 0) {
          nearFish(f => {
            if (f.sp.leg) {
              beginTension(f);
              return true;
            }
            if (sim.armor > 0 && f.sp.id !== 'mine') {
              sim.armor--;
              sim.inv = 0.48;
              f.stun = 0.85;
              f.kx = (f.x < h.x ? -1 : 1) * 2.1;
              audio.play('clank');
              burst(h.x, h.depth, '#e8eef8', 12, 2);
              popup(h.x, h.depth, 'Shielded. ' + sim.armor + ' left', '#d7ecff', 15);
              shake(0.22);
              return true;
            }
            if (f.hz) {
              hitHazard(f, 'descent');
              startAscent('hit');
              return true;
            }
            sim.combo = 0;
            hookFish(f);
            startAscent('hit');
            return true;
          });
        }
        if (rngFn() < dt * 10) bubbles(h.x, h.depth, 1);
      } else if (sim.mode === 'ascent') {
        const sp = (27 + h.depth * 0.014) * (sim.tutorial ? 0.92 : 1);
        h.depth -= sp * dt;
        sim.comboT -= dt;
        if (sim.comboT <= 0) sim.combo = 0;
        if (rngFn() < dt * 5) audio.play('reel');
        nearFish(f => {
          if (f.sp.leg) {
            beginTension(f);
            return true;
          }
          if (f.hz) {
            if (sim.inv > 0) return false;
            hitHazard(f, 'ascent');
            return true;
          }
          if (sim.hooked.length >= sim.cap) {
            if (!f.fullTxt) {
              f.fullTxt = true;
              popup(h.x, h.depth, 'Rack full', '#ffb070', 15);
            }
            return false;
          }
          sim.combo = sim.comboT > 0 ? sim.combo + 1 : 0;
          sim.comboT = 1.3;
          sim.maxCombo = Math.max(sim.maxCombo, sim.combo + 1);
          hookFish(f);
          if (sim.combo >= 1) {
            sim.comboFlash = 0.45;
            popup(h.x + 0.4, h.depth, 'COMBO x' + (sim.combo + 1), '#8affc8', 18);
          }
          return false;
        });
        if (h.depth <= 0) {
          h.depth = 0;
          startToss();
        }
      }
      updateCoins(dt);
      if (sim.mode !== 'toss') trail(dt);
    }
  }

  function beginTension(f) {
    if (sim.mode === 'tension' || f.struggle || f.caught || f.gone) return;
    sim.modeBefore = sim.mode === 'ascent' ? 'ascent' : 'descent';
    sim.mode = 'tension';
    sim.tension = {
      fish: f,
      hold: false,
      v: 0.46,
      good: 0,
      need: 1.65 + (f.sp.z || 0) * 0.18,
      hot: 0,
      slack: 0,
      pull: 0,
      t: 0,
      name: f.sp.name
    };
    f.struggle = true;
    audio.play('strain');
    popup(f.x, f.depth, f.sp.name, '#ffd76a', 20);
    shake(0.36);
    sim.hitStop = Math.max(sim.hitStop || 0, 0.08);
  }

  function resolveTension(ok, why) {
    const tn = sim.tension;
    if (!tn) {
      sim.mode = sim.modeBefore || 'descent';
      return;
    }
    const f = tn.fish;
    const back = sim.modeBefore || 'descent';
    f.struggle = false;
    sim.tension = null;
    const boss = phase2.bosses.find(b => b.fishId === f.id);
    if (boss) boss.defeated = true;
    if (ok) {
      const bonus = Math.round(f.sp.val * (0.75 + (f.sp.z || 0) * 0.15));
      const pearls = 1 + Math.floor((f.sp.z || 0) / 2);
      sim.coinGot += bonus;
      sim.pearlGot = (sim.pearlGot || 0) + pearls;
      hookFish(f);
      popup(sim.hook.x, sim.hook.depth, 'Trophy +' + bonus, '#ffd76a', 18);
      if (pearls) popup(sim.hook.x, sim.hook.depth - 1.5, '+' + pearls + (pearls === 1 ? ' pearl' : ' pearls'), '#f4fbff', 16);
      tensionPulse('win');
      shake(0.5);
      sim.hitStop = Math.max(sim.hitStop || 0, 0.09);
      if (back === 'ascent') sim.mode = 'ascent';
      else startAscent('hit');
    } else {
      f.gone = true;
      f.caught = false;
      sim.inv = Math.max(sim.inv, 0.7);
      if (why === 'snap') {
        audio.play('snap');
        shake(0.7);
        const lost = loseFish(1);
        popup(sim.hook.x, sim.hook.depth, lost ? 'Line snapped, -1 fish' : 'Line snapped', '#ff8d9a', 18);
      } else {
        audio.play('sting');
        shake(0.3);
        popup(sim.hook.x, sim.hook.depth, 'It threw the hook', '#ffb070', 18);
      }
      tensionPulse('snap');
      sim.mode = back;
    }
  }

  function updateTension(dt) {
    const tn = sim.tension;
    if (!tn) {
      sim.mode = sim.modeBefore || 'descent';
      return;
    }
    const band = sweetBand();
    const prevSweet = tn.v >= band.lo && tn.v <= band.hi;
    const result = stepTension(tn, dt);
    const sweet = tn.v >= band.lo && tn.v <= band.hi;
    if (sweet && !prevSweet) {
      audio.play('tick');
      tensionPulse('sweet');
    } else if (sweet && Math.floor(tn.t * 3) !== Math.floor((tn.t - dt) * 3)) {
      audio.play('tick');
    }
    if (tn.v > 0.9 && Math.floor(tn.t * 6) !== Math.floor((tn.t - dt) * 6)) audio.play('strain');
    if (result === 'win') resolveTension(true);
    else if (result) resolveTension(false, result);
  }

  function update(dt) {
    if (sim.paused) return;
    if (sim.hitStop > 0) {
      sim.hitStop -= dt;
      return;
    }
    if (sim.comboFlash > 0) sim.comboFlash = Math.max(0, sim.comboFlash - dt);
    if (sim.mode === 'ascent' && sim.frenzy > 0) {
      sim.frenzy -= dt;
      if (sim.frenzy < 0) sim.frenzy = 0;
    }
    sim.t += dt;
    for (let i = sim.texts.length - 1; i >= 0; i--) {
      const q = sim.texts[i];
      q.life -= dt;
      q.y += 0.55 * dt;
      if (q.life <= 0) sim.texts.splice(i, 1);
    }
    if (sim.banner) {
      sim.banner.t -= dt;
      if (sim.banner.t <= 0) sim.banner = null;
    }
    updateFish(dt);
    if (sim.mode === 'sail') {
      sim.modeT += dt;
      if (sim.modeT >= 1.25) {
        sim.mode = 'dock';
        sim.modeT = 0;
        audio.play('zone');
      }
      return;
    }
    if (sim.mode === 'tension') {
      updateTension(dt);
      audio.setDepth(Math.max(0, sim.hook.depth));
      return;
    }
    if (sim.mode === 'title' || sim.mode === 'dock') {
      const h = sim.hook;
      h.x = Math.sin(sim.t * 0.7) * 0.55;
      h.tx = h.x;
      h.depth = 2.1 + Math.sin(sim.t * 1.3) * 0.28;
      h.vx = Math.cos(sim.t * 0.7) * 0.4;
      return;
    }
    if (sim.mode === 'toss') updateToss(dt);
    else if (sim.mode === 'dive' || sim.mode === 'rise') updateDive(dt);
    else if (PLAY.has(sim.mode)) updatePlay(dt);
    audio.setDepth(Math.max(0, sim.hook.depth));
  }

  function cast() {
    if (PLAY.has(sim.mode)) return;
    audio.init();
    gear();
    sim.tutorial = save.casts === 0 && activeRegion() === 'atoll';
    sim.hook = { x: 0.1, depth: -4.6, tx: 0.1, vx: 0, vy: 1.5 };
    sim.hooked = [];
    sim.toss = [];
    sim.texts = [];
    sim.fx = [];
    sim.banner = null;
    sim.combo = 0;
    sim.comboT = 0;
    sim.maxCombo = 0;
    sim.coinGot = 0;
    sim.pearlGot = 0;
    sim.lostN = 0;
    sim.deep = 0;
    sim.zoneSeen = { 0: 1 };
    sim.inv = 0;
    sim.ending = 0;
    sim.summary = null;
    sim.tension = null;
    sim.sonar = null;
    sim.decoyT = 0;
    sim.dashT = 0;
    sim.paused = false;
    sim.ambient = false;
    sim.mode = 'drop';
    sim.modeT = 0;
    sim.frenzy = 0;
    sim.frenzyMul = 1;
    sim.hitStop = 0;
    sim.dive = null;
    sim.fx.push({ k: 'splash', x: 0.15, y: 0.25, z: 0.25, n: 24 });
    resetSkills();
    if (save.derby && save.derby.runOn && !sim.derbyRun) beginDerby();
    if (sim.derbyRun) {
      const seeded = mulberry32((sim.derbyRun.seed + sim.derbyRun.cast * 9973) >>> 0);
      withRng(seeded, () => buildWorld(sim.maxDepth));
    } else buildWorld(sim.maxDepth);
    audio.play('cast');
  }

  function perfectById(id) {
    const item = sim.toss.find(t => t.f.id === id && t.on && !t.done && !t.tap);
    if (!item) return false;
    item.tap = true;
    const n = sim.toss.filter(t => t.tap).length;
    audio.play('perfect', n);
    const bonus = Math.round(item.f.sp.val * item.f.mult);
    sim.fx.push({ k: 'burst', x: item.x, y: item.y, z: item.z, color: '#ffd76a', n: 22, speed: 2.8 });
    sim.texts.push({
      x: item.x, y: item.y + 0.35, z: item.z,
      text: 'PERFECT +' + fmt(bonus), color: '#ffd76a', life: 1.15, max: 1.15, size: 18
    });
    sim.fx.push({ k: 'shake', m: 0.18 });
    return true;
  }

  function steer(dxWorld) {
    if (sim.paused) return;
    if (sim.mode !== 'drop' && sim.mode !== 'descent' && sim.mode !== 'ascent' && sim.mode !== 'dive' && sim.mode !== 'rise') return;
    sim.hook.tx = clamp(sim.hook.tx + dxWorld * sim.sens, -LANE, LANE);
  }

  function nudge(dir, dt) {
    steer(dir * 4.4 * dt / Math.max(0.2, sim.sens));
  }

  function goDock() {
    sim.paused = false;
    const wasAmbient = sim.ambient && (sim.mode === 'title' || sim.mode === 'dock');
    sim.mode = 'dock';
    sim.summary = null;
    sim.dive = null;
    if (!wasAmbient) buildAmbient();
  }

  function showTitle() {
    sim.mode = 'title';
    sim.paused = false;
    if (!sim.fish.length) buildAmbient();
  }

  function beginDerby() {
    rollDerbyDay(save);
    const date = save.derby.date || dayKey();
    const targets = save.derby.targets || derbyTargets(upgradeValue(save, 'line'));
    if (save.derby.runOn && save.derby.date === date && (save.derby.runCast | 0) > 0 && (save.derby.runCast | 0) < 3) {
      sim.derbyRun = {
        date,
        cast: save.derby.runCast | 0,
        score: save.derby.runScore | 0,
        seed: hashString('abyss|' + date),
        targets: save.derby.targets || targets
      };
      return sim.derbyRun;
    }
    const fresh = derbyTargets(upgradeValue(save, 'line'));
    save.derby.date = date;
    save.derby.runOn = true;
    save.derby.runCast = 0;
    save.derby.runScore = 0;
    save.derby.targets = fresh;
    saveGame(save);
    sim.derbyRun = { date, cast: 0, score: 0, seed: hashString('abyss|' + date), targets: fresh };
    return sim.derbyRun;
  }

  function leaveDerby() {
    sim.derbyRun = null;
    if (save.derby) {
      save.derby.runOn = false;
      save.derby.runCast = 0;
      save.derby.runScore = 0;
      saveGame(save);
    }
  }

  function setHold(v) {
    if (sim.tension) sim.tension.hold = !!v;
  }

  function diveBudget(maxDepth) {
    const downSpeed = 22;
    const upSpeed = 28;
    const need = (maxDepth / downSpeed) * 4.2 + (maxDepth / upSpeed) * 2;
    return Math.max(100, Math.round(need * 1.18));
  }

  function buildDiveWorld(maxDepth) {
    sim.fish = [];
    sim.coins = [];
    sim.region = activeRegion();
    installField(sim, rngFn);
    applyRegionField(sim);
    const reg = activeRegion();
    for (let y = 18; y < maxDepth - 3; y += rand(26, 42)) {
      const z = zoneIndex(y);
      const x = rand(-LANE + 0.45, LANE - 0.45);
      const roll = rngFn();
      if (roll < 0.22) {
        sim.coins.push({
          id: seq++, x, depth: y, v: 0, pearl: true, got: false,
          kind: 'clam', name: REGION_CLAMS[reg] || 'Pearl Clam', coins: 12 + z * 8, pearls: 1
        });
      } else if (roll < 0.38) {
        sim.coins.push({
          id: seq++, x, depth: y, v: 0, pearl: false, got: false,
          kind: 'box', name: REGION_BOXES[reg] || 'Shipwreck Strongbox', coins: 36 + z * 28, pearls: z >= 3 ? 2 : 1
        });
      } else {
        const regional = REGION_RELICS[reg];
        const names = regional || DIVE_RELICS[Math.min(DIVE_RELICS.length - 1, z)] || DIVE_RELICS[0];
        const name = names[Math.floor(rngFn() * names.length)];
        sim.coins.push({
          id: seq++, x, depth: y, v: 0, pearl: false, got: false,
          kind: 'relic', name, coins: 18 + z * 16, pearls: 0
        });
      }
    }
    const hazard = reg === 'fjord' ? HAZARDS.ice : reg === 'ruins' ? HAZARDS.glyph : reg === 'caldera' ? HAZARDS.magma : HAZARDS.mine;
    for (let y = 36; y < maxDepth - 4; y += rand(58, 86)) {
      sim.fish.push(makeFish(hazard, rand(-LANE + 0.4, LANE - 0.4), y, 1));
    }
    if (maxDepth > 280) {
      const lurkId = reg === 'fjord' ? 'beluga' : reg === 'ruins' ? 'relicang' : reg === 'caldera' ? 'brimshark' : 'angler';
      const angler = SPECIES.find(s => s.id === lurkId);
      if (angler) {
        for (let y = 320; y < maxDepth - 6; y += rand(140, 190)) {
          const x = rand(-1.5, 1.5);
          const f = makeFish(angler, x, y, 1, { home: x, span: 1.1 });
          f.predator = true;
          sim.fish.push(f);
        }
      }
    }
    sim.worldGen++;
  }

  function bankDive(emergency) {
    const d = sim.dive;
    if (!d || sim.mode === 'summary') return;
    const mul = emergency ? 0.5 : 1;
    const coins = Math.floor((d.coins || 0) * mul);
    const pearls = Math.floor((d.pearls || 0) * mul);
    const before = save.maxDepth || 0;
    const deep = d.deep || 0;
    save.coins = (save.coins | 0) + coins;
    save.pearls = (save.pearls || 0) + pearls;
    save.earned = (save.earned || 0) + coins;
    save.maxDepth = Math.max(before, deep);
    if (!save.stats) save.stats = { trapsHauled: 0, treasureDives: 0, relics: 0, frenzy: 0 };
    save.stats.treasureDives = (save.stats.treasureDives | 0) + 1;
    if (!emergency) save.stats.relics = (save.stats.relics | 0) + (d.relics || 0);
    const ready = bumpContracts(save, 'dive', 1, null, true);
    saveGame(save);
    const grouped = {};
    for (const item of d.bag) {
      if (!grouped[item.name]) grouped[item.name] = { name: item.name, n: 0, v: 0 };
      grouped[item.name].n += 1;
      grouped[item.name].v += Math.floor((item.coins || 0) * mul);
    }
    const extras = [];
    if (pearls) extras.push(['Pearls', pearls]);
    const notes = [];
    if (emergency) notes.push('Oxygen ran out. Half the haul was lost on the emergency recall.');
    else notes.push('The bell reached the boat. The haul is banked.');
    if (!d.bag.length) notes.push('The bell came up empty.');
    if (ready.length) notes.push('A contract is ready to claim.');
    sim.summary = {
      title: emergency ? 'Emergency recall' : 'Treasure banked',
      rows: Object.values(grouped),
      extras,
      notes,
      total: coins,
      depth: Math.round(deep),
      record: deep > before + 0.5,
      maxCombo: 0,
      lost: 0,
      bestHaul: save.bestHaul || 0,
      legends: 0,
      pearls,
      derby: null,
      dive: { emergency: !!emergency, relics: d.relics || 0 }
    };
    sim.dive = null;
    sim.mode = 'summary';
    sim.paused = false;
    audio.play(emergency ? 'snap' : 'fanfare');
  }

  function updateDive(dt) {
    const h = sim.hook;
    const d = sim.dive;
    if (!d) {
      sim.mode = 'dock';
      return;
    }
    sim.modeT += dt;
    const prev = h.x;
    h.tx = clamp(h.tx, -LANE, LANE);
    h.x += (h.tx - h.x) * Math.min(1, dt * 11);
    h.vx = dt > 0 ? (h.x - prev) / dt : 0;
    sim.inv = Math.max(0, sim.inv - dt);
    if (d.thrust > 0) d.thrust = Math.max(0, d.thrust - dt);
    const boosting = !!(d.boostHeld || d.thrust > 0);
    const rising = sim.mode === 'rise' || d.rising;
    const speed = rising ? (boosting ? 40 : 28) : (boosting ? 40 : 22);
    h.depth += (rising ? -1 : 1) * speed * dt;
    applyCurrents(h, dt);
    h.tx = clamp(h.tx, -LANE, LANE);
    h.depth = clamp(h.depth, 0, sim.maxDepth);
    d.deep = Math.max(d.deep || 0, h.depth);
    sim.deep = d.deep;
    const drain = (rising ? 2 : 4.2) * (boosting ? 1.75 : 1);
    d.o2 -= drain * dt;

    const z = zoneIndex(h.depth);
    if (!sim.zoneSeen[z]) {
      sim.zoneSeen[z] = 1;
      sim.banner = { z, name: ZONES[z].name, min: ZONES[z].min, t: 2.2, first: false };
      audio.play('zone');
    }

    for (const v of phase2.vents) {
      if (h.depth < v.min || h.depth > v.max) continue;
      if (Math.abs(h.x - (v.x || 0)) > (v.radius || 1)) continue;
      if (v.cold) {
        d.o2 -= 3 * dt;
        if (sim.inv <= 0) {
          popup(h.x, h.depth, 'Ice water', '#d7fbff', 15);
          sim.inv = 0.7;
          shake(0.16);
        }
        continue;
      }
      const hot = String(v.color || '').indexOf('ff4') >= 0 || String(v.color || '').indexOf('ff6') >= 0;
      d.o2 -= (hot ? 12 : 7) * dt;
      if (sim.inv <= 0) {
        popup(h.x, h.depth, hot ? 'Magma vent' : 'Vent heat', '#ff8d6a', 15);
        sim.inv = 0.7;
        shake(0.24);
        sim.hitStop = Math.max(sim.hitStop || 0, 0.05);
      }
    }

    for (const c of sim.coins) {
      if (c.got) continue;
      const dist = Math.hypot(h.x - c.x, (h.depth - c.depth) * M2W);
      if (dist >= sim.hookR + 0.42) continue;
      c.got = true;
      d.coins += c.coins || 0;
      d.pearls += c.pearls || 0;
      if (c.kind === 'relic') d.relics += 1;
      d.bag.push({ name: c.name || 'Relic', coins: c.coins || 0, pearls: c.pearls || 0, kind: c.kind || 'relic' });
      audio.play(c.kind === 'box' ? 'chest' : 'coin');
      burst(c.x, c.depth, c.kind === 'clam' ? '#f4fbff' : '#ffd76a', 14, 2);
      popup(c.x, c.depth, c.name || 'Relic', '#ffd76a', 15);
      if (c.kind === 'clam') d.o2 = Math.min(d.o2Max, d.o2 + d.o2Max * 0.04);
    }

    const chest = findChest(h);
    if (chest) {
      chest.opened = true;
      const coins = chest.coins || 40;
      const pearls = chest.pearls || 0;
      d.coins += coins;
      d.pearls += pearls;
      d.bag.push({ name: 'Sunken Chest', coins, pearls, kind: 'box' });
      audio.play('chest');
      burst(h.x, h.depth, '#ffd76a', 18, 2.4);
      popup(h.x, h.depth, 'Sunken Chest', '#ffd76a', 16);
    }

    if (sim.inv <= 0) {
      for (const f of sim.fish) {
        if (f.dead || f.caught || f.gone) continue;
        if (f.predator) {
          const dx = h.x - f.x;
          const dy = h.depth - f.depth;
          const distM = Math.hypot(dx, dy);
          if (distM < 46 && f.stun <= 0) {
            f.x = clamp(f.x + Math.sign(dx) * Math.min(Math.abs(dx), 8 * dt), -LANE, LANE);
            f.base += Math.sign(dy) * Math.min(Math.abs(dy), 11 * dt);
            f.depth = f.base;
          }
        }
        if (!hits(f)) continue;
        if (f.sp.id === 'mine' || (f.hz && !f.predator)) {
          if (f.sp.id === 'mine') f.dead = true;
          const bite = f.sp.id === 'mine' ? 0.18 : f.sp.id === 'magma' ? 0.16 : f.sp.id === 'ice' ? 0.12 : 0.1;
          const loss = d.o2Max * bite;
          d.o2 -= loss;
          sim.inv = 0.85;
          sim.hitStop = Math.max(sim.hitStop || 0, 0.09);
          shake(0.4);
          audio.play(f.sp.id === 'mine' ? 'boom' : 'sting');
          burst(f.x, f.depth, '#ffb040', 22, 3);
          popup(h.x, h.depth, '-' + Math.round(loss) + ' O2', '#ff8d9a', 16);
          break;
        }
        if (f.predator) {
          const loss = d.o2Max * 0.12;
          d.o2 -= loss;
          sim.inv = 0.8;
          f.stun = 0.9;
          f.kx = (f.x < h.x ? -1 : 1) * 3;
          shake(0.32);
          sim.hitStop = Math.max(sim.hitStop || 0, 0.07);
          audio.play('bump');
          burst(f.x, f.depth, '#ff8d9a', 12, 2);
          popup(h.x, h.depth, f.sp.name + ' -' + Math.round(loss) + ' O2', '#ff8d9a', 16);
          break;
        }
      }
    }

    if (d.o2 <= 0 && !d.rising) {
      d.o2 = 0;
      d.rising = true;
      d.emergency = true;
      d.bankFull = false;
      sim.mode = 'rise';
      audio.play('snap');
      popup(h.x, h.depth, 'Oxygen gone', '#ff8d9a', 18);
      shake(0.35);
    }
    if (d.o2 < 0) d.o2 = 0;

    if ((sim.mode === 'rise' || d.rising) && h.depth <= 0) {
      h.depth = 0;
      bankDive(!!d.emergency && !d.bankFull);
    }
  }

  function startDive() {
    if (PLAY.has(sim.mode)) return false;
    audio.init();
    gear();
    const cap = Math.max(24, Math.min(upgradeValue(save, 'line'), unlockedDiveDepth(save)));
    sim.maxDepth = cap;
    const jump = Math.min(sim.startDepth || 0, Math.max(0, cap - 8));
    sim.tutorial = false;
    sim.ambient = false;
    sim.paused = false;
    sim.hook = { x: 0, depth: jump > 1 ? jump : 0.6, tx: 0, vx: 0, vy: 0 };
    sim.hooked = [];
    sim.toss = [];
    sim.texts = [];
    sim.fx = [];
    sim.banner = null;
    sim.summary = null;
    sim.tension = null;
    sim.sonar = null;
    sim.decoyT = 0;
    sim.dashT = 0;
    sim.inv = 0.4;
    sim.ending = 0;
    sim.deep = sim.hook.depth;
    sim.coinGot = 0;
    sim.pearlGot = 0;
    sim.frenzy = 0;
    sim.hitStop = 0;
    sim.zoneSeen = {};
    sim.zoneSeen[zoneIndex(sim.hook.depth)] = 1;
    const o2Max = diveBudget(cap);
    sim.dive = {
      o2: o2Max,
      o2Max,
      bag: [],
      coins: 0,
      pearls: 0,
      relics: 0,
      thrust: 0,
      rising: false,
      bankFull: false,
      emergency: false,
      deep: sim.hook.depth,
      boostHeld: false
    };
    sim.mode = 'dive';
    sim.modeT = 0;
    buildDiveWorld(cap);
    sim.fx.push({ k: 'splash', x: 0, y: 0.16, z: 0.2, n: 30 });
    audio.play('splash');
    if (jump > 1) popup(0, jump, 'Quick drop ' + Math.round(jump) + 'm', '#8affc8', 16);
    return true;
  }

  function sailTo(id) {
    if (PLAY.has(sim.mode) || sim.mode === 'sail' || sim.mode === 'tension') return { ok: false, reason: 'busy' };
    const res = beginSail(save, id);
    if (!res.ok) return res;
    sim.sail = { id: res.id, name: res.name, from: res.from };
    sim.region = res.id;
    sim.mode = 'sail';
    sim.modeT = 0;
    sim.paused = false;
    sim.dive = null;
    sim.summary = null;
    audio.play('splash');
    buildAmbient();
    return res;
  }

  function surface() {
    const d = sim.dive;
    if (!d || (sim.mode !== 'dive' && sim.mode !== 'rise')) return false;
    if (d.rising && d.bankFull) return true;
    const safe = d.o2 > 0 && !d.emergency;
    d.rising = true;
    d.bankFull = safe;
    d.emergency = !safe;
    sim.mode = 'rise';
    audio.play('reel');
    popup(sim.hook.x, sim.hook.depth, safe ? 'Ascending' : 'Emergency recall', safe ? '#8affc8' : '#ff8d9a', 16);
    return true;
  }

  function setBoost(v) {
    if (!sim.dive) return;
    sim.dive.boostHeld = !!v;
    if (v) sim.dive.thrust = Math.max(sim.dive.thrust || 0, 0.35);
  }

  setSkillListener((id) => {
    const ready = bumpContracts(save, 'skill', 1, id, false);
    if (ready.length) popup(sim.hook.x, Math.max(0, sim.hook.depth), 'Contract ready', '#8affc8', 16);
  });

  showTitle();

  return {
    sim,
    update,
    cast,
    perfectById,
    steer,
    nudge,
    goDock,
    showTitle,
    beginDerby,
    leaveDerby,
    setHold,
    abandon() {
      if (sim.mode === 'dive' || sim.mode === 'rise') {
        sim.paused = false;
        sim.dive = null;
        sim.mode = 'dock';
        sim.summary = null;
        buildAmbient();
        return;
      }
      finishCast(true);
    },
    startDive,
    surface,
    sailTo,
    setBoost,
    togglePause() {
      if (!PLAY.has(sim.mode) && sim.mode !== 'tension') return false;
      sim.paused = !sim.paused;
      audio.play('click');
      return sim.paused;
    },
    gear,
    fmt
  };
}
