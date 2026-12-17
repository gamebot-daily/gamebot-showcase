/* SHEAR sim — arena rules, shear gesture, entities, waves, scoring.
   World is 360×640. Rendering maps this 1:1; the 4px half gap is visual only. */
(function (global) {
  'use strict';

  const WORLD_W = 360;
  const WORLD_H = 640;
  const CORE_X = 180;
  const CORE_Y = 320;
  const CORE_R = 16;
  const SHEAR_TIME = 2.2;
  const SHEAR_SCALE = 0.15;
  const SLIDE_MAX = 220;
  const SLIDE_MIN = 12;
  const SNAP_TIME = 0.12;
  const SCAR_TIME = 6;
  const INVULN_TIME = 1;
  const BOSS_SLIDE = 150;
  const POINTS = { rocket: 100, mech: 250, boss: 1000 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hypot(x, y) { return Math.hypot(x, y); }

  function makeRng(seed) {
    let a = seed >>> 0;
    return function rand() {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function chainMult(kills) {
    if (kills <= 0) return 0;
    if (kills >= 4) return 5;
    return kills;
  }

  function create(opts) {
    opts = opts || {};
    let rand = makeRng(0x5EEA51);
    let seq = 1;
    let phase = 'title';
    let wave = 1;
    let hp = 3;
    let score = 0;
    let bestScore = opts.best | 0;
    let combo = 0;
    let timeScale = 1;
    let invuln = 0;
    let didSnap = false;
    let waveTime = 0;
    let rocketIn = 1.2;
    let laserIn = 6;
    let mechIn = 7;
    let splitActive = false;
    let splitLine = null;
    let slideSide = 0;
    let slideDist = 0;
    let shearLeft = 0;
    let rockets = [];
    let beams = [];
    let mechs = [];
    let pits = [];
    let scars = [];
    let boss = null;
    let aim = null;
    let sparks = [];
    let floaters = [];
    let closing = null;
    let fxAge = 0;
    let shake = 0;
    const api = { hitstop: 0 };

    function emit(name, data) {
      if (typeof opts.onEvent === 'function') opts.onEvent(name, data);
    }

    function addScore(n) {
      if (!(n > 0)) return;
      score += n;
      if (score > bestScore) {
        bestScore = score;
        if (typeof opts.onBest === 'function') opts.onBest(bestScore);
      }
    }

    function burst(x, y, color, n, speed) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        sparks.push({
          x: x, y: y,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          life: 0.38, max: 0.38, color: color
        });
      }
      if (sparks.length > 96) sparks.splice(0, sparks.length - 96);
    }

    function defaultPits() {
      pits = [
        { id: ++seq, kind: 'pit', x: 100, y: 470, r: 28, side: 0 },
        { id: ++seq, kind: 'pit', x: 260, y: 470, r: 28, side: 0 }
      ];
    }

    function allEntities() {
      const list = rockets.concat(beams, mechs, pits);
      if (boss) list.push(boss);
      return list;
    }

    function sideOf(x, y) {
      if (!splitLine) return 0;
      const sd = (x - splitLine.x) * splitLine.nx + (y - splitLine.y) * splitLine.ny;
      if (Math.abs(sd) < 1e-6) return 0;
      return sd > 0 ? 1 : -1;
    }

    function posOf(e) {
      if (splitActive && splitLine && slideSide !== 0 && e.side === slideSide) {
        return {
          x: e.x + splitLine.tx * slideDist,
          y: e.y + splitLine.ty * slideDist
        };
      }
      return { x: e.x, y: e.y };
    }

    function assignSides() {
      const list = allEntities();
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        e.side = sideOf(e.x, e.y);
      }
    }

    function clampEntity(e) {
      if (e.kind === 'beam') {
        e.x = clamp(e.x, 0, WORLD_W);
        e.y = clamp(e.y, 0, WORLD_H);
        return;
      }
      const r = e.r || 0;
      e.x = clamp(e.x, r, WORLD_W - r);
      e.y = clamp(e.y, r, WORLD_H - r);
    }

    function edgePoint(angle) {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      let t = 1e9;
      const m = 10;
      if (c > 1e-6) t = Math.min(t, (WORLD_W - m - CORE_X) / c);
      if (c < -1e-6) t = Math.min(t, (m - CORE_X) / c);
      if (s > 1e-6) t = Math.min(t, (WORLD_H - m - CORE_Y) / s);
      if (s < -1e-6) t = Math.min(t, (m - CORE_Y) / s);
      return { x: CORE_X + c * t, y: CORE_Y + s * t };
    }

    function spawnRocket(angle, speed, turn) {
      const p = edgePoint(angle);
      const dx = CORE_X - p.x;
      const dy = CORE_Y - p.y;
      const d = hypot(dx, dy) || 1;
      const bias = (rand() - 0.5) * 0.8;
      const vx = (dx / d) * Math.cos(bias) - (dy / d) * Math.sin(bias);
      const vy = (dx / d) * Math.sin(bias) + (dy / d) * Math.cos(bias);
      const e = {
        id: ++seq, kind: 'rocket',
        x: p.x, y: p.y,
        vx: vx * speed, vy: vy * speed,
        speed: speed, turn: turn, r: 11, side: 0
      };
      e.side = sideOf(e.x, e.y);
      rockets.push(e);
    }

    function spawnBeam() {
      const k = Math.floor(rand() * 4);
      let x, y;
      if (k === 0) { x = 16 + rand() * (WORLD_W - 32); y = 12; }
      else if (k === 1) { x = 16 + rand() * (WORLD_W - 32); y = WORLD_H - 12; }
      else if (k === 2) { x = 12; y = 16 + rand() * (WORLD_H - 32); }
      else { x = WORLD_W - 12; y = 16 + rand() * (WORLD_H - 32); }
      const aimAt = Math.atan2(CORE_Y - y, CORE_X - x);
      const e = {
        id: ++seq, kind: 'beam',
        x: x, y: y,
        dx: Math.cos(aimAt - 0.55), dy: Math.sin(aimAt - 0.55),
        sweepFrom: aimAt - 0.55, sweepTo: aimAt + 0.15,
        phase: 'telegraph', timer: 1.2, fireTime: 0.9,
        half: 9, hold: false, side: 0
      };
      e.side = sideOf(e.x, e.y);
      beams.push(e);
    }

    function spawnMech() {
      const p = edgePoint(rand() * Math.PI * 2);
      const dx = CORE_X - p.x;
      const dy = CORE_Y - p.y;
      const d = hypot(dx, dy) || 1;
      const speed = 72;
      const e = {
        id: ++seq, kind: 'mech',
        x: p.x, y: p.y,
        vx: (dx / d) * speed, vy: (dy / d) * speed,
        speed: speed, turn: 48, r: 18, stun: 0, side: 0
      };
      e.side = sideOf(e.x, e.y);
      mechs.push(e);
    }

    /* Wave 5 / QA: diagonal through the core along (1,1).
       Sliding side -1 by BOSS_SLIDE (for cut (40,180)->(320,460))
       carries the beam onto the four rockets and the Warden onto the pit. */
    function placeConvergence() {
      rockets = [];
      beams = [];
      mechs = [];
      const S = Math.SQRT1_2;
      const TX = S, TY = S, NX = -S, NY = S;
      function at(along, sd) {
        return {
          x: CORE_X + along * TX + sd * NX,
          y: CORE_Y + along * TY + sd * NY
        };
      }
      const trap = at(120, 22);
      const ward = at(-30, -22);
      const beamY = trap.y - 50;
      const anchorX = WORLD_W - 4;
      boss = {
        id: ++seq, kind: 'boss', name: 'Warden',
        x: ward.x, y: ward.y, vx: 0, vy: 0,
        speed: 0, turn: 0, r: 26, alive: true, side: 0
      };
      pits = [
        { id: ++seq, kind: 'pit', x: trap.x, y: trap.y, r: 30, side: 0 },
        { id: ++seq, kind: 'pit', x: 64, y: 575, r: 26, side: 0 }
      ];
      beams.push({
        id: ++seq, kind: 'beam',
        x: anchorX, y: beamY, dx: 1, dy: 0,
        sweepFrom: 0, sweepTo: 0,
        phase: 'firing', timer: 999, fireTime: 999,
        half: 12, hold: true, side: 0
      });
      const rocketY = beamY + BOSS_SLIDE * TY;
      const xs = [40, 110, 180, 250];
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i];
        const y = rocketY;
        const dx = CORE_X - x;
        const dy = CORE_Y - y;
        const d = hypot(dx, dy) || 1;
        const speed = 22;
        rockets.push({
          id: ++seq, kind: 'rocket',
          x: x, y: y,
          vx: (dx / d) * speed, vy: (dy / d) * speed,
          speed: speed, turn: 70, r: 11, side: 0
        });
      }
      if (splitActive) assignSides();
    }

    function waveCfg() {
      if (wave === 1) return { dur: 20, rocketEvery: 3.5, speed: 86, turn: 150, volley: 1, maxR: 3 };
      if (wave === 2) return { dur: 22, rocketEvery: 5.2, speed: 128, turn: 190, volley: 3, maxR: 6 };
      if (wave === 3) return { dur: 24, rocketEvery: 3.4, speed: 116, turn: 180, volley: 1, maxR: 5, laserEvery: 6.5, maxB: 1 };
      if (wave === 4) return { dur: 26, rocketEvery: 3.0, speed: 124, turn: 170, volley: 2, maxR: 6, laserEvery: 6.2, maxB: 2, mechEvery: 7.5, maxM: 2 };
      const n = Math.max(0, wave - 6);
      return {
        dur: 22,
        rocketEvery: Math.max(1.25, 2.8 - n * 0.18),
        speed: Math.min(210, 130 + n * 8),
        turn: 200,
        volley: Math.min(4, 2 + Math.floor(n / 2)),
        maxR: Math.min(10, 6 + n),
        laserEvery: Math.max(3.2, 5.5 - n * 0.25),
        maxB: Math.min(3, 2 + Math.floor(n / 3)),
        mechEvery: Math.max(4, 6.5 - n * 0.28),
        maxM: Math.min(4, 2 + Math.floor(n / 2))
      };
    }

    function resetSpawns() {
      const cfg = waveCfg();
      rocketIn = wave === 1 ? 1.2 : 0.6;
      laserIn = cfg.laserEvery || 6;
      mechIn = cfg.mechEvery || 7;
      waveTime = 0;
    }

    function advanceWave() {
      wave += 1;
      resetSpawns();
      if (wave === 5) {
        cancelShear(false);
        scars.length = 0;
        placeConvergence();
      }
    }

    function segmentHitsLine(x1, y1, x2, y2, line) {
      const d1 = (x1 - line.x) * line.nx + (y1 - line.y) * line.ny;
      const d2 = (x2 - line.x) * line.nx + (y2 - line.y) * line.ny;
      const eps = 1.5;
      if (Math.abs(d1) <= eps || Math.abs(d2) <= eps) return true;
      return (d1 < 0 && d2 > 0) || (d1 > 0 && d2 < 0);
    }

    function scarHit(x1, y1, x2, y2) {
      for (let i = 0; i < scars.length; i++) {
        if (scars[i].ttl > 0 && segmentHitsLine(x1, y1, x2, y2, scars[i])) return scars[i];
      }
      return null;
    }

    function crossPoint(x1, y1, x2, y2, line) {
      const d1 = (x1 - line.x) * line.nx + (y1 - line.y) * line.ny;
      const d2 = (x2 - line.x) * line.nx + (y2 - line.y) * line.ny;
      const den = d1 - d2;
      const t = Math.abs(den) < 1e-6 ? 0.5 : d1 / den;
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
    }

    function cancelShear(visual) {
      if (visual && splitLine) {
        closing = { line: splitLine, life: SNAP_TIME, max: SNAP_TIME, slam: false };
      }
      splitActive = false;
      timeScale = 1;
      slideDist = 0;
      slideSide = 0;
      splitLine = null;
      shearLeft = 0;
    }

    function clipBeam(e, p) {
      const x = p.x, y = p.y, dx = e.dx, dy = e.dy;
      const ts = [];
      function add(t) {
        const px = x + dx * t, py = y + dy * t;
        if (px >= -0.01 && px <= WORLD_W + 0.01 && py >= -0.01 && py <= WORLD_H + 0.01) ts.push(t);
      }
      if (Math.abs(dx) > 1e-8) { add((0 - x) / dx); add((WORLD_W - x) / dx); }
      if (Math.abs(dy) > 1e-8) { add((0 - y) / dy); add((WORLD_H - y) / dy); }
      if (ts.length < 2) return null;
      ts.sort(function (a, b) { return a - b; });
      const t0 = ts[0], t1 = ts[ts.length - 1];
      if (t1 - t0 < 1e-3) return null;
      return { x1: x + dx * t0, y1: y + dy * t0, x2: x + dx * t1, y2: y + dy * t1 };
    }

    function distSeg(px, py, s) {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((px - s.x1) * dx + (py - s.y1) * dy) / l2;
      t = clamp(t, 0, 1);
      return hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
    }

    function beamSegs() {
      const out = [];
      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        const seg = clipBeam(b, posOf(b));
        if (seg) out.push({ b: b, seg: seg });
      }
      return out;
    }

    function hurt() {
      if (invuln > 0 || phase !== 'playing') return;
      hp -= 1;
      invuln = INVULN_TIME;
      shake = Math.max(shake, 5);
      burst(CORE_X, CORE_Y, '#ff2a3c', 14, 90);
      emit('hurt');
      if (hp <= 0) {
        hp = 0;
        phase = 'gameover';
        cancelShear(false);
      }
    }

    function coreThreats() {
      if (phase !== 'playing') return;
      for (let i = rockets.length - 1; i >= 0; i--) {
        const e = rockets[i];
        const p = posOf(e);
        if (hypot(p.x - CORE_X, p.y - CORE_Y) <= CORE_R + e.r) {
          rockets.splice(i, 1);
          hurt();
          if (phase !== 'playing') return;
        }
      }
      for (let i = 0; i < mechs.length; i++) {
        const e = mechs[i];
        const p = posOf(e);
        const d = hypot(p.x - CORE_X, p.y - CORE_Y);
        if (d <= CORE_R + e.r) {
          hurt();
          const nx = (p.x - CORE_X) / (d || 1);
          const ny = (p.y - CORE_Y) / (d || 1);
          const push = CORE_R + e.r + 6;
          e.x = CORE_X + nx * push;
          e.y = CORE_Y + ny * push;
          if (splitActive && e.side === slideSide && splitLine && slideSide !== 0) {
            e.x -= splitLine.tx * slideDist;
            e.y -= splitLine.ty * slideDist;
          }
          e.stun = 0.45;
          clampEntity(e);
          if (phase !== 'playing') return;
        }
      }
      if (boss && boss.alive) {
        const p = posOf(boss);
        if (hypot(p.x - CORE_X, p.y - CORE_Y) <= CORE_R + boss.r) hurt();
      }
      const segs = beamSegs();
      for (let i = 0; i < segs.length; i++) {
        const item = segs[i];
        if (item.b.phase !== 'firing') continue;
        if (distSeg(CORE_X, CORE_Y, item.seg) <= CORE_R + item.b.half) {
          hurt();
          if (phase !== 'playing') return;
        }
      }
    }

    function resolve(chain) {
      const deadR = new Set();
      const deadM = new Set();
      let bossDead = false;
      const rp = rockets.map(function (e) { const p = posOf(e); return { e: e, x: p.x, y: p.y }; });
      const mp = mechs.map(function (e) { const p = posOf(e); return { e: e, x: p.x, y: p.y }; });
      const pp = pits.map(function (e) { const p = posOf(e); return { e: e, x: p.x, y: p.y, r: e.r }; });
      const segs = beamSegs();
      let bp = null;
      if (boss && boss.alive) {
        const p = posOf(boss);
        bp = { x: p.x, y: p.y, r: boss.r };
      }

      for (let i = 0; i < rp.length; i++) {
        for (let j = i + 1; j < rp.length; j++) {
          const a = rp[i], b = rp[j];
          if (hypot(a.x - b.x, a.y - b.y) <= a.e.r + b.e.r) {
            deadR.add(a.e); deadR.add(b.e);
          }
        }
      }
      for (let i = 0; i < rp.length; i++) {
        const a = rp[i];
        for (let k = 0; k < segs.length; k++) {
          const item = segs[k];
          if (item.b.phase !== 'telegraph' && item.b.phase !== 'firing') continue;
          if (distSeg(a.x, a.y, item.seg) <= a.e.r + item.b.half) deadR.add(a.e);
        }
        for (let k = 0; k < pp.length; k++) {
          if (hypot(a.x - pp[k].x, a.y - pp[k].y) <= a.e.r + pp[k].r) deadR.add(a.e);
        }
      }
      for (let i = 0; i < mp.length; i++) {
        const a = mp[i];
        for (let k = 0; k < pp.length; k++) {
          if (hypot(a.x - pp[k].x, a.y - pp[k].y) <= a.e.r + pp[k].r) deadM.add(a.e);
        }
        for (let k = 0; k < segs.length; k++) {
          const item = segs[k];
          if (item.b.phase !== 'firing') continue;
          if (distSeg(a.x, a.y, item.seg) <= a.e.r + item.b.half) deadM.add(a.e);
        }
      }
      if (bp) {
        for (let k = 0; k < pp.length; k++) {
          if (hypot(bp.x - pp[k].x, bp.y - pp[k].y) <= bp.r + pp[k].r) bossDead = true;
        }
        for (let k = 0; k < segs.length; k++) {
          const item = segs[k];
          if (item.b.phase !== 'firing') continue;
          if (distSeg(bp.x, bp.y, item.seg) <= bp.r + item.b.half) bossDead = true;
        }
      }

      let rocketKills = 0, mechKills = 0;
      if (deadR.size) {
        rockets = rockets.filter(function (e) {
          if (!deadR.has(e)) return true;
          rocketKills++;
          const p = posOf(e);
          burst(p.x, p.y, '#7ef6ff', 8, 70);
          return false;
        });
      }
      if (deadM.size) {
        mechs = mechs.filter(function (e) {
          if (!deadM.has(e)) return true;
          mechKills++;
          const p = posOf(e);
          burst(p.x, p.y, '#e6c15a', 10, 60);
          return false;
        });
      }
      if (bossDead && boss && boss.alive) {
        boss.alive = false;
        burst(bp.x, bp.y, '#ffe08a', 18, 110);
      }

      const kills = rocketKills + mechKills + (bossDead ? 1 : 0);
      const mult = chainMult(kills);
      const base = rocketKills * POINTS.rocket + mechKills * POINTS.mech + (bossDead ? POINTS.boss : 0);
      const scoreGain = kills > 0 ? base * mult : 0;
      if (chain) {
        if (kills > 0) {
          combo = mult;
          addScore(scoreGain);
          if (mult >= 5) {
            api.hitstop = 0.06;
            shake = Math.max(shake, 7);
            floaters.push({
              text: '5x CHAIN SHEAR',
              x: CORE_X, y: CORE_Y - 52,
              life: 1.15, max: 1.15
            });
          } else {
            shake = Math.max(shake, 3.5);
          }
        }
      } else if (scoreGain > 0) {
        /* Ambient pops score at the chain table's x1 value (mult is 1 for a single). */
        addScore(base);
      }
      if (boss && boss.alive === false && phase === 'playing') phase = 'bossclear';
      return { kills: kills, combo: mult, scoreGain: scoreGain };
    }

    function steer(e, dt) {
      if (e.stun > 0) {
        e.stun -= dt;
        e.x += e.vx * dt * 0.25;
        e.y += e.vy * dt * 0.25;
        return;
      }
      const p = posOf(e);
      const dx = CORE_X - p.x;
      const dy = CORE_Y - p.y;
      const d = hypot(dx, dy) || 1;
      const tx = dx / d, ty = dy / d;
      let vx = e.vx + tx * e.turn * dt;
      let vy = e.vy + ty * e.turn * dt;
      const m = hypot(vx, vy) || 1;
      e.vx = (vx / m) * e.speed;
      e.vy = (vy / m) * e.speed;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }

    function integrate(dt) {
      if (phase !== 'playing') return;
      for (let i = 0; i < rockets.length; i++) steer(rockets[i], dt);
      for (let i = 0; i < mechs.length; i++) steer(mechs[i], dt);

      for (let i = beams.length - 1; i >= 0; i--) {
        const b = beams[i];
        if (b.hold) continue;
        if (b.phase === 'telegraph') {
          b.timer -= dt;
          const u = 1 - clamp(b.timer / 1.2, 0, 1);
          const ang = b.sweepFrom + (b.sweepTo - b.sweepFrom) * u;
          b.dx = Math.cos(ang);
          b.dy = Math.sin(ang);
          if (b.timer <= 0) {
            b.phase = 'firing';
            b.timer = b.fireTime;
          }
        } else if (b.phase === 'firing') {
          b.timer -= dt;
          if (b.timer <= 0) beams.splice(i, 1);
        }
      }

      /* Enemy overlaps wait for the snap while a shear is open. */
      if (!splitActive) resolve(false);
      coreThreats();
      if (phase !== 'playing') return;

      if (wave === 5) return;

      const cfg = waveCfg();
      waveTime += dt;
      rocketIn -= dt;
      if (rocketIn <= 0) {
        rocketIn += cfg.rocketEvery;
        const base = rand() * Math.PI * 2;
        for (let v = 0; v < cfg.volley && rockets.length < cfg.maxR; v++) {
          spawnRocket(base + v * (Math.PI * 2 / cfg.volley), cfg.speed, cfg.turn);
        }
      }
      if (cfg.laserEvery) {
        laserIn -= dt;
        if (laserIn <= 0) {
          laserIn += cfg.laserEvery;
          if (beams.length < (cfg.maxB || 1)) spawnBeam();
        }
      }
      if (cfg.mechEvery) {
        mechIn -= dt;
        if (mechIn <= 0) {
          mechIn += cfg.mechEvery;
          if (mechs.length < (cfg.maxM || 2)) spawnMech();
        }
      }
      if (!splitActive && waveTime >= cfg.dur && (wave < 5 || wave >= 6)) advanceWave();
    }

    function decayFx(dt) {
      fxAge += dt;
      if (shake > 0) {
        shake *= Math.exp(-dt * 7);
        if (shake < 0.08) shake = 0;
      }
      if (closing) {
        closing.life -= dt;
        if (closing.life <= 0) closing = null;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].life -= dt;
        floaters[i].y -= 18 * dt;
        if (floaters[i].life <= 0) floaters.splice(i, 1);
      }
      if (invuln > 0) invuln = Math.max(0, invuln - dt);
      for (let i = scars.length - 1; i >= 0; i--) {
        scars[i].ttl -= dt;
        if (scars[i].ttl <= 0) scars.splice(i, 1);
      }
    }

    function stepSlice(dt) {
      decayFx(dt);
      if (phase !== 'playing') return;
      let left = dt;
      if (splitActive) {
        const shearDt = Math.min(left, Math.max(0, shearLeft));
        shearLeft -= shearDt;
        if (shearDt > 0) integrate(shearDt * timeScale);
        left -= shearDt;
        if (shearLeft <= 1e-6) cancelShear(true);
      }
      if (left > 0 && phase === 'playing') integrate(left * timeScale);
    }

    function copyEnt(e) {
      const p = posOf(e);
      if (e.kind === 'beam') {
        return {
          id: e.id, x: p.x, y: p.y, dx: e.dx, dy: e.dy,
          phase: e.phase, timer: e.timer, half: e.half
        };
      }
      const o = { id: e.id, x: p.x, y: p.y, r: e.r };
      if (e.kind === 'rocket' || e.kind === 'mech' || e.kind === 'boss') {
        o.vx = e.vx; o.vy = e.vy;
      }
      if (e.kind === 'boss') o.alive = !!e.alive;
      return o;
    }

    function freshRun() {
      rand = makeRng(0x5EEA51);
      seq = 1;
      phase = 'playing';
      wave = 1;
      hp = 3;
      score = 0;
      combo = 0;
      timeScale = 1;
      invuln = 0;
      didSnap = false;
      splitActive = false;
      splitLine = null;
      slideSide = 0;
      slideDist = 0;
      shearLeft = 0;
      rockets = [];
      beams = [];
      mechs = [];
      scars = [];
      boss = null;
      aim = null;
      sparks = [];
      floaters = [];
      closing = null;
      shake = 0;
      api.hitstop = 0;
      defaultPits();
      resetSpawns();
    }

    api.WORLD_W = WORLD_W;
    api.WORLD_H = WORLD_H;
    api.CORE_X = CORE_X;
    api.CORE_Y = CORE_Y;
    api.CORE_R = CORE_R;

    api.start = function () { freshRun(); };

    api.spawnBossWave = function () {
      if (hp <= 0) hp = 3;
      phase = 'playing';
      wave = 5;
      timeScale = 1;
      invuln = 0;
      splitActive = false;
      splitLine = null;
      slideSide = 0;
      slideDist = 0;
      shearLeft = 0;
      aim = null;
      closing = null;
      scars = [];
      mechs = [];
      placeConvergence();
      waveTime = 0;
    };

    api.continueEndless = function () {
      if (phase !== 'bossclear') return;
      phase = 'playing';
      wave = 6;
      boss = null;
      rockets = [];
      beams = [];
      mechs = [];
      timeScale = 1;
      splitActive = false;
      splitLine = null;
      defaultPits();
      resetSpawns();
    };

    api.state = function () {
      return {
        phase: phase,
        wave: wave,
        hp: hp,
        score: score,
        bestScore: bestScore,
        combo: combo,
        timeScale: timeScale,
        splitActive: splitActive,
        scars: scars.map(function (s) {
          return { x: s.x, y: s.y, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, ttl: s.ttl };
        }),
        rockets: rockets.map(copyEnt),
        beams: beams.map(copyEnt),
        mechs: mechs.map(copyEnt),
        pits: pits.map(copyEnt),
        boss: boss ? copyEnt(boss) : null
      };
    };

    api.drawState = function () {
      const s = api.state();
      s.shearLeft = shearLeft;
      s.shearMax = SHEAR_TIME;
      s.line = splitLine ? {
        x: splitLine.x, y: splitLine.y,
        tx: splitLine.tx, ty: splitLine.ty,
        nx: splitLine.nx, ny: splitLine.ny
      } : null;
      s.slideSide = slideSide;
      s.slideDist = slideDist;
      s.sides = {};
      const list = allEntities();
      for (let i = 0; i < list.length; i++) s.sides[list[i].id] = list[i].side || 0;
      s.aim = aim;
      s.closing = closing;
      s.sparks = sparks.map(function (p) {
        return { x: p.x, y: p.y, life: p.life, max: p.max, color: p.color };
      });
      s.floaters = floaters.map(function (f) {
        return { text: f.text, x: f.x, y: f.y, life: f.life, max: f.max };
      });
      s.shake = shake;
      s.fxAge = fxAge;
      s.invuln = invuln;
      s.showHint = phase === 'playing' && wave === 1 && !didSnap;
      s.core = { x: CORE_X, y: CORE_Y, r: CORE_R };
      return s;
    };

    api.cut = function (x1, y1, x2, y2) {
      if (phase !== 'playing' || splitActive) return { ok: false, rejectedByScar: false };
      const dx = x2 - x1, dy = y2 - y1;
      const len = hypot(dx, dy);
      if (len < 1) return { ok: false, rejectedByScar: false };
      const hit = scarHit(x1, y1, x2, y2);
      if (hit) {
        const p = crossPoint(x1, y1, x2, y2, hit);
        burst(p.x, p.y, '#ff2a3c', 16, 120);
        emit('reject');
        return { ok: false, rejectedByScar: true };
      }
      const tx = dx / len, ty = dy / len;
      splitLine = { x: x1, y: y1, tx: tx, ty: ty, nx: -ty, ny: tx };
      splitActive = true;
      timeScale = SHEAR_SCALE;
      shearLeft = SHEAR_TIME;
      slideDist = 0;
      slideSide = 0;
      assignSides();
      burst((x1 + x2) / 2, (y1 + y2) / 2, '#7ef6ff', 10, 80);
      emit('cut');
      return { ok: true, rejectedByScar: false };
    };

    api.slide = function (side, dist) {
      if (!splitActive || !splitLine) return { side: 0, dist: 0 };
      if (side !== 1 && side !== -1) return { side: slideSide, dist: slideDist };
      slideSide = side;
      slideDist = clamp(dist, -SLIDE_MAX, SLIDE_MAX);
      return { side: slideSide, dist: slideDist };
    };

    api.snap = function () {
      if (!splitActive || phase !== 'playing' || !splitLine) {
        return { kills: 0, combo: 0, scoreGain: 0 };
      }
      if (Math.abs(slideDist) < SLIDE_MIN) {
        cancelShear(true);
        return { kills: 0, combo: 0, scoreGain: 0 };
      }
      const line = splitLine;
      const ox = line.tx * slideDist;
      const oy = line.ty * slideDist;
      const moved = slideSide;
      const list = allEntities();
      for (let i = 0; i < list.length; i++) {
        if (list[i].side === moved) {
          list[i].x += ox;
          list[i].y += oy;
        }
      }
      for (let i = 0; i < list.length; i++) clampEntity(list[i]);
      splitActive = false;
      timeScale = 1;
      slideDist = 0;
      slideSide = 0;
      splitLine = null;
      shearLeft = 0;
      const result = resolve(true);
      scars.push({
        x: line.x, y: line.y, tx: line.tx, ty: line.ty, nx: line.nx, ny: line.ny,
        ttl: SCAR_TIME, max: SCAR_TIME
      });
      didSnap = true;
      closing = { line: line, life: SNAP_TIME, max: SNAP_TIME, slam: true };
      if (result.kills <= 0) shake = Math.max(shake, 3.2);
      emit('slam', result);
      return { kills: result.kills, combo: result.combo, scoreGain: result.scoreGain };
    };

    api.step = function (dt) {
      if (!(dt > 0)) return;
      let left = dt;
      const slice = 1 / 60;
      while (left > 1e-8) {
        const h = left > slice ? slice : left;
        stepSlice(h);
        left -= h;
      }
    };

    api.sideAt = function (x, y) { return sideOf(x, y); };

    api.lineDir = function () {
      if (!splitLine) return null;
      return { tx: splitLine.tx, ty: splitLine.ty };
    };

    api.setAim = function (x1, y1, x2, y2) {
      const blocked = !!scarHit(x1, y1, x2, y2);
      aim = { x1: x1, y1: y1, x2: x2, y2: y2, blocked: blocked };
    };

    api.clearAim = function () { aim = null; };

    api.aimBlocked = function (x1, y1, x2, y2) { return !!scarHit(x1, y1, x2, y2); };

    defaultPits();
    return api;
  }

  global.ShearSim = { create: create, WORLD_W: WORLD_W, WORLD_H: WORLD_H };
})(typeof window !== 'undefined' ? window : globalThis);
