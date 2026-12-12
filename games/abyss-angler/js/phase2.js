/* Phase 2 field, lure skills, and the reel-tension step.
   The sim still owns the frame. This module only fills future.js. */

import { M2W, SKILL_DEFS, SKILL_KEYS } from './data.js?v=aa3-p5';
import { phase2 } from './future.js?v=aa3-p5';

let SWEET_LO = 0.34;
let SWEET_HI = 0.68;

let onSkill = () => {};
let chestSeq = 1;

export function setSkillListener(fn) {
  onSkill = typeof fn === 'function' ? fn : () => {};
}

export function clearField() {
  phase2.currents.length = 0;
  phase2.vents.length = 0;
  phase2.chests.length = 0;
  phase2.bosses.length = 0;
}

function jitter(rng, span) {
  return ((typeof rng === 'function' ? rng() : Math.random()) - 0.5) * span;
}

export function installField(sim, rng) {
  clearField();
  if (!sim || sim.tutorial || sim.ambient) return;
  const max = sim.maxDepth || 0;
  const rand = typeof rng === 'function' ? rng : Math.random;

  if (max > 145) {
    phase2.currents.push({
      id: 'twilight-stream', min: 148, max: 196, xMin: -2.55, xMax: 0.85,
      vx: 0.95, vy: 7.5, color: '#7fd4ff'
    });
  }
  if (max > 320) {
    phase2.currents.push({
      id: 'midnight-stream', min: 330, max: 390, xMin: -0.55, xMax: 2.6,
      vx: -1.05, vy: -8, color: '#9aa6ff'
    });
  }
  if (max > 600) {
    phase2.currents.push({
      id: 'abyss-stream', min: 640, max: 710, xMin: -2.6, xMax: 2.6,
      vx: 0.8, vy: 9, color: '#c9a0ff'
    });
  }
  if (max > 960) {
    phase2.currents.push({
      id: 'hadal-stream', min: 990, max: 1080, xMin: -2.3, xMax: 0.35,
      vx: -1.1, vy: 6, color: '#ff9a72'
    });
  }

  if (max > 200) {
    phase2.vents.push({ id: 'vent-twilight', x: -2.2, min: 210, max: 268, radius: 1.05, lift: 36, color: '#ffb15a' });
  }
  if (max > 500) {
    phase2.vents.push({ id: 'vent-midnight', x: 2.15, min: 520, max: 590, radius: 1.1, lift: 42, color: '#ff7a3a' });
  }
  if (max > 800) {
    phase2.vents.push({ id: 'vent-abyss', x: -1.85, min: 820, max: 900, radius: 1.15, lift: 46, color: '#ffd27a' });
  }
  if (max > 1120) {
    phase2.vents.push({ id: 'vent-hadal', x: 1.9, min: 1140, max: 1230, radius: 1.2, lift: 50, color: '#ff6a3a' });
  }
  if (max > 1280) {
    phase2.currents.push({
      id: 'rift-stream', min: 1320, max: 1480, xMin: -2.55, xMax: 2.55,
      vx: 1.15, vy: 8, color: '#ff7a3a'
    });
  }
  if (max > 1500) {
    phase2.vents.push({ id: 'vent-rift', x: -1.75, min: 1560, max: 1680, radius: 1.25, lift: 54, color: '#ff4a18' });
    phase2.vents.push({ id: 'vent-rift-b', x: 1.85, min: 1720, max: 1790, radius: 1.15, lift: 48, color: '#ffb020' });
  }

  const spots = [
    { depth: 42, x: 1.55, coins: 22, pearls: 0, recharge: false },
    { depth: 175, x: -1.7, coins: 48, pearls: 1, recharge: false },
    { depth: 410, x: 1.45, coins: 90, pearls: 1, recharge: true },
    { depth: 720, x: -1.55, coins: 140, pearls: 2, recharge: false },
    { depth: 1080, x: 1.65, coins: 220, pearls: 3, recharge: true },
    { depth: 1520, x: -1.45, coins: 340, pearls: 3, recharge: true }
  ];
  for (const s of spots) {
    if (s.depth > max - 3) continue;
    phase2.chests.push({
      id: chestSeq++,
      x: Math.max(-2.4, Math.min(2.4, s.x + jitter(rand, 0.35))),
      depth: s.depth + jitter(rand, 5),
      r: 1.35,
      coins: s.coins,
      pearls: s.pearls,
      recharge: s.recharge,
      opened: false,
      ping: 0
    });
  }
  const bonus = sim.chestBonus | 0;
  if (bonus > 0 && phase2.chests.length && max > 40) {
    for (let i = 0; i < bonus; i++) {
      const src = phase2.chests[Math.min(phase2.chests.length - 1, i)];
      const depth = Math.min(max - 4, (src.depth || 40) + 22 + i * 16);
      if (depth < 12) continue;
      phase2.chests.push({
        id: chestSeq++,
        x: Math.max(-2.4, Math.min(2.4, (src.x || 0) + (i % 2 ? 0.9 : -0.9))),
        depth,
        r: src.r || 1.35,
        coins: Math.round((src.coins || 30) * 0.85),
        pearls: src.pearls || 0,
        recharge: false,
        opened: false,
        ping: 0
      });
    }
  }
}

export function registerBosses(sim) {
  phase2.bosses.length = 0;
  if (!sim || !sim.fish) return;
  for (const f of sim.fish) {
    if (!f.boss) continue;
    phase2.bosses.push({
      id: f.sp.id,
      name: f.sp.name,
      min: f.base - 16,
      max: f.base + 16,
      fishId: f.id,
      defeated: false,
      onTick(state, dt) {
        const fish = state.fish.find(ff => ff.id === this.fishId);
        if (!fish || fish.caught || fish.gone || fish.dead || fish.struggle) {
          if (fish && (fish.caught || fish.gone || fish.dead)) this.defeated = true;
          return;
        }
        if (Math.abs(fish.depth - state.hook.depth) < 22 && (state.mode === 'descent' || state.mode === 'ascent')) {
          fish.x += Math.sign(state.hook.x - fish.x) * 0.28 * dt;
        }
      }
    });
  }
}

function ringHit(x, depth, ox, od, r) {
  const dx = x - ox;
  const dy = (depth - od) * M2W;
  return dx * dx + dy * dy <= r * r;
}

function pullFish(sim, dt, range) {
  const h = sim.hook;
  const r2 = range * range;
  for (const f of sim.fish) {
    if (f.dead || f.caught || f.gone || f.hz || f.struggle) continue;
    const dx = h.x - f.x;
    const dyM = (h.depth - f.depth) * M2W;
    if (dx * dx + dyM * dyM > r2) continue;
    f.lureT = 0.35;
    const leg = f.sp.leg ? 0.4 : 1;
    const step = Math.min(1, dt * 4.8 * leg);
    f.x += dx * step;
    const dy = h.depth - f.depth;
    f.base += dy * Math.min(1, dt * 6);
    f.depth += dy * Math.min(1, dt * 6);
  }
}

function makeSkill(id, save, audio) {
  const def = SKILL_DEFS[id];
  const skill = {
    id,
    name: def.name,
    short: def.short,
    level: 0,
    cd: 0,
    cdMax: def.cd[1],
    active: 0,
    armed: false,
    dur: def.dur[1],
    radius: 0,
    ox: 0,
    od: 0,
    maxLife: 1,
    syncLevel() {
      const lv = Math.max(0, Math.min(3, save.skills[id] | 0));
      this.level = lv;
      this.cdMax = def.cd[lv] || def.cd[1];
      this.dur = def.dur[lv] || def.dur[1];
      this.grow = def.grow ? (def.grow[lv] || def.grow[1]) : 6;
      this.speed = def.speed ? (def.speed[lv] || def.speed[1]) : 24;
      this.range = def.range ? (def.range[lv] || def.range[1]) : 2.4;
    },
    reset() {
      this.syncLevel();
      this.cd = 0;
      this.active = 0;
      this.armed = false;
      this.radius = 0;
    },
    trigger(sim) {
      this.syncLevel();
      if (this.level < 1) return false;
      if (sim.mode !== 'descent' && sim.mode !== 'ascent') return false;
      if (this.cd > 0 || this.active > 0 || this.armed) return false;
      this.cd = this.cdMax;
      if (id === 'sonar') {
        this.active = this.dur;
        this.maxLife = this.dur;
        this.radius = 0.35;
        this.ox = sim.hook.x;
        this.od = sim.hook.depth;
        audio.play('ping');
        sim.fx.push({ k: 'burst', x: sim.hook.x, y: -sim.hook.depth * M2W, z: 0.2, color: '#bff6ff', n: 16, speed: 2.4 });
      } else if (id === 'dash') {
        this.active = this.dur;
        sim.inv = Math.max(sim.inv || 0, this.dur);
        audio.play('dash');
        sim.fx.push({ k: 'shake', m: 0.22 });
        sim.fx.push({ k: 'burst', x: sim.hook.x, y: -sim.hook.depth * M2W, z: 0.1, color: '#9aefff', n: 14, speed: 3.4 });
      } else {
        this.armed = sim.mode !== 'ascent';
        if (sim.mode === 'ascent') this.active = this.dur;
        audio.play('decoy');
        sim.fx.push({ k: 'burst', x: sim.hook.x, y: -sim.hook.depth * M2W, z: 0.15, color: '#ffd76a', n: 12, speed: 2 });
      }
      try { onSkill(id); } catch (e) { /* a contract miss should not cancel the cast */ }
      return true;
    },
    update(sim, dt) {
      if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
      if (id === 'sonar') {
        for (const f of sim.fish) if (f.ping > 0) f.ping -= dt;
        for (const c of phase2.chests) if (c.ping > 0) c.ping -= dt;
        if (this.active > 0) {
          this.active -= dt;
          this.radius += dt * this.grow;
          sim.sonar = {
            x: this.ox, depth: this.od, r: this.radius,
            life: Math.max(0, this.active), maxLife: this.maxLife
          };
          for (const f of sim.fish) {
            if (f.dead || f.caught) continue;
            if (!(f.sp.leg || f.sp.val >= 100)) continue;
            if (ringHit(f.x, f.depth, this.ox, this.od, this.radius)) f.ping = Math.max(f.ping || 0, 1.35);
          }
          for (const c of phase2.chests) {
            if (c.opened) continue;
            if (ringHit(c.x, c.depth, this.ox, this.od, this.radius)) c.ping = Math.max(c.ping || 0, 1.35);
          }
          if (this.active <= 0) sim.sonar = null;
        }
      } else if (id === 'dash') {
        if (this.active > 0) {
          this.active -= dt;
          sim.dashT = this.active;
          sim.inv = Math.max(sim.inv || 0, 0.08);
          const dir = sim.mode === 'ascent' ? -1 : 1;
          sim.hook.depth += dir * this.speed * dt;
          if (Math.random() < 0.65) {
            sim.fx.push({
              k: 'burst', x: sim.hook.x, y: -sim.hook.depth * M2W, z: 0.05,
              color: '#9aefff', n: 3, speed: 2.8
            });
          }
          if (this.active <= 0) sim.dashT = 0;
        }
      } else if (id === 'decoy') {
        if (this.armed && sim.mode === 'ascent') {
          this.armed = false;
          this.active = this.dur;
        }
        if (this.active > 0) {
          if (sim.mode === 'ascent') {
            this.active -= dt;
            sim.decoyT = Math.max(0, this.active);
            pullFish(sim, dt, this.range);
          } else {
            this.active = 0;
            sim.decoyT = 0;
          }
        } else sim.decoyT = 0;
      }
    }
  };
  skill.reset();
  return skill;
}

export function bootSkills(save, audio) {
  phase2.lureSkills.length = 0;
  for (const id of SKILL_KEYS) phase2.lureSkills.push(makeSkill(id, save, audio));
}

export function resetSkills() {
  for (const s of phase2.lureSkills) if (s && s.reset) s.reset();
}

export function triggerSkill(id, sim) {
  const s = phase2.lureSkills.find(x => x.id === id);
  if (!s) return false;
  return s.trigger(sim);
}

export function skillState() {
  return phase2.lureSkills.map(s => ({
    id: s.id,
    name: s.name,
    short: s.short,
    level: s.level,
    cd: s.cd,
    cdMax: s.cdMax,
    active: s.active,
    armed: !!s.armed
  }));
}

/* Pure tension step so the fight can be tuned without the renderer.
   Hold raises tension. Release drops it. The fish tugs on a rhythm. */
export function stepTension(tn, dt) {
  tn.t += dt;
  tn.pull = Math.sin(tn.t * 2.7) * 0.7 + Math.sin(tn.t * 6.1) * 0.22;
  const drive = (tn.hold ? 0.78 : -0.58) + tn.pull * (tn.hold ? 0.35 : 0.5);
  const v = tn.v + drive * dt;
  tn.v = v < 0 ? 0 : v > 1 ? 1 : v;
  const sweet = tn.v >= SWEET_LO && tn.v <= SWEET_HI;
  if (sweet) tn.good += dt;
  tn.hot = tn.v >= 0.94 ? tn.hot + dt : Math.max(0, tn.hot - dt * 2);
  tn.slack = tn.v <= 0.04 ? tn.slack + dt : Math.max(0, tn.slack - dt * 2);
  if (tn.hot > 0.5) return 'snap';
  if (tn.slack > 0.75) return 'slip';
  if (tn.good >= tn.need) return 'win';
  if (tn.t > 12) return tn.good >= tn.need * 0.72 ? 'win' : 'slip';
  return '';
}

export function setSweetBand(lo, hi) {
  const a = Number(lo);
  const b = Number(hi);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
  SWEET_LO = a;
  SWEET_HI = b;
}

export function sweetBand() {
  return { lo: SWEET_LO, hi: SWEET_HI };
}

export function tensionPulse(kind) {
  try {
    if (!navigator.vibrate) return;
    if (kind === 'sweet') navigator.vibrate(8);
    else if (kind === 'win') navigator.vibrate([12, 28, 16]);
    else navigator.vibrate(36);
  } catch (e) { /* some browsers block vibration */ }
}
