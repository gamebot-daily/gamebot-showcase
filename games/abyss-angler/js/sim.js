import {
  HAZARDS, LANE, LEGEND_SPAWNS, M2W, SPECIES, ZONES,
  dayKey, derbyTargets, hashString, medalFor, mulberry32, rollWeight,
  upgradeValue, zoneIndex
} from './data.js';
import { creatureBounds } from './creatures.js';
import { applyCurrents, activeBoss, findChest, phase2, tickLureSkills } from './future.js';
import { saveGame } from './save.js';
import {
  clearField, installField, registerBosses, resetSkills, setSkillListener, stepTension, tensionPulse
} from './phase2.js';
import { bumpContracts, refreshUnlocks, rollDerbyDay } from './phase3.js';

const PLAY = new Set(['drop', 'descent', 'ascent', 'toss']);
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
    debugFreeze: false
  };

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
      ping: 0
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
    clearField();
    const school = SPECIES.filter(s => s.z === 0 && !s.leg);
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
        const bag = [];
        for (const k in zone.hz) bag.push({ k, w: zone.hz[k] });
        const h = HAZARDS[pickW(bag).k];
        sim.fish.push(makeFish(h, x, y, rngFn() < 0.5 ? -1 : 1));
        continue;
      }
      const cands = SPECIES.filter(s => y >= s.min && y <= s.max && !s.leg);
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
    for (const spot of LEGEND_SPAWNS) {
      if (spot.depth > maxDepth - 2) continue;
      const sp = SPECIES.find(s => s.id === spot.id);
      if (!sp) continue;
      const fish = makeFish(sp, spot.x, spot.depth, spot.x > 0 ? -1 : 1, { home: spot.x, span: 0.42 });
      fish.boss = true;
      sim.fish.push(fish);
    }
    installField(sim, rngFn);
    registerBosses(sim);
    sim.worldGen++;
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
  }

  function hookFish(f) {
    f.caught = true;
    f.mult = 1 + Math.min(sim.combo, 10) * 0.1;
    sim.hooked.push(f);
    audio.play('catch', sim.hooked.length);
    bubbles(f.x, f.depth, 8);
    burst(f.x, f.depth, f.sp.c2 || '#ffffff', 10, 2);
    const tag = f.sp.name + (f.mult > 1.01 ? ' x' + f.mult.toFixed(1) : '');
    popup(f.x, f.depth, tag, f.sp.leg ? '#ffd76a' : '#ffffff', f.sp.leg ? 20 : 15);
    if (f.sp.leg) {
      f.secured = true;
      shake(0.7);
      audio.play('legend');
      burst(f.x, f.depth, '#ffd76a', 28, 3.4);
      popup(0, sim.hook.depth, 'LEGENDARY', '#ffd76a', 28);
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
      shake(0.85);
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
        const v = Math.round(c.v * sim.coinMul);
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
        h.depth = 0;
        sim.mode = 'descent';
        sim.modeT = 0;
        audio.play('splash');
        burst(h.x, 0, '#e8f8ff', 16, 2.4);
        bubbles(h.x, 0.4, 12);
        shake(0.2);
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
          if (sim.combo >= 2) popup(h.x + 0.4, h.depth, 'COMBO x' + (sim.combo + 1), '#8affc8', 16);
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
    shake(0.35);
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
      shake(0.55);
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
    const prevSweet = tn.v >= 0.34 && tn.v <= 0.68;
    const result = stepTension(tn, dt);
    const sweet = tn.v >= 0.34 && tn.v <= 0.68;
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
    else if (PLAY.has(sim.mode)) updatePlay(dt);
    audio.setDepth(Math.max(0, sim.hook.depth));
  }

  function cast() {
    if (PLAY.has(sim.mode)) return;
    audio.init();
    gear();
    sim.tutorial = save.casts === 0;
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
    if (sim.mode !== 'drop' && sim.mode !== 'descent' && sim.mode !== 'ascent') return;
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
    abandon() { finishCast(true); },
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
