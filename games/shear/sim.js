/** SHEAR 2D Runner — deterministic 5-lane simulation */
const LANES = 5;
const PLAYER_LANE = 2;
const SHEAR_TIME = 0.22;
const WELD_HITSTOP = 0.055;
const WELD_FLASH_DUR = 0.35;
const INVULN_DUR = 1.8;
const SWIPE_MIN = 24;
const TAP_MAX = 18;
const SLIDE_MAX = 3;
const ROW_H = 56;

export function createSim(audio) {
  let bestScore = 0;
  try {
    bestScore = Number(localStorage.getItem('shear2d-best') || 0);
  } catch (_) {
    /* ignore */
  }

  const state = {
    screen: 'title',
    hp: 3,
    score: 0,
    mult: 1,
    coresThisRun: 0,
    playerLane: PLAYER_LANE,
    timeScale: 1,
    shearActive: false,
    slideLanes: 0,
    upperShift: 0,
    weldFlash: 0,
    hitstop: 0,
    invuln: 0,
    elapsed: 0,
    scrollY: 0,
    scrollSpeed: 95,
    rows: [],
    missiles: [],
    lasers: [],
    cores: [],
    callouts: [],
    spawnCd: 1.2,
    runAnim: 0,
    paused: false,
    recoveryQueued: 0,
    shearDragPx: 0,
    pointerDown: false,
    kaelRunning: false,
  };

  function saveBest() {
    if (state.score > bestScore) {
      bestScore = state.score;
      try {
        localStorage.setItem('shear2d-best', String(bestScore));
      } catch (_) {
        /* ignore */
      }
    }
  }

  function resetPlay(layout) {
    state.hp = 3;
    state.score = 0;
    state.mult = 1;
    state.coresThisRun = 0;
    state.playerLane = PLAYER_LANE;
    state.timeScale = 1;
    state.shearActive = false;
    state.slideLanes = 0;
    state.upperShift = 0;
    state.weldFlash = 0;
    state.hitstop = 0;
    state.invuln = 0;
    state.elapsed = 0;
    state.scrollY = 0;
    state.scrollSpeed = 95;
    state.rows = [];
    state.missiles = [];
    state.lasers = [];
    state.cores = [];
    state.callouts = [];
    state.spawnCd = 2.8;
    state.runAnim = 0;
    state.paused = false;
    state.recoveryQueued = 0;
    state.shearDragPx = 0;
    state.kaelRunning = true;
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    seedStarterRows(playTop, playH);
  }

  /** Fill the viewport with deck from frame 1; upper half has tutorial gap + core + missile. */
  function seedStarterRows(playTop, playH) {
    const shearY = playTop + playH * 0.42;
    const yMin = -200;
    const yMax = playH + 200;

    for (let y = yMin; y <= yMax; y += ROW_H) {
      const screenMid = playTop + y + ROW_H * 0.5;
      const isUpper = screenMid < shearY;
      const solid = isUpper
        ? [1, 1, 0, 1, 1]
        : [0, 1, 1, 1, 0];
      state.rows.push({ y, solid: solid.slice(), upperOnly: false });
    }

    state.cores.push({ y: -150, lane: 3, taken: false, upper: true });
    state.missiles.push({ y: -90, lane: 2, vx: -1, upper: true });
    state.missiles.push({ y: playH * 0.38, lane: 0, vx: -1, upper: false });
    state.missiles.push({ y: playH * 0.52, lane: 4, vx: -1, upper: false });
  }

  function fullBridge() {
    return [1, 1, 1, 1, 1];
  }

  function randSolidPattern(difficulty) {
    const solid = [0, 0, 0, 0, 0];
    const count = difficulty > 0.55 ? 2 : 1;
    const start = Math.floor(Math.random() * (6 - count));
    for (let i = 0; i < count; i++) solid[start + i] = 1;
    solid[PLAYER_LANE] = solid[PLAYER_LANE] || (Math.random() < 0.65 ? 1 : 0);
    if (!solid.some(Boolean)) solid[Math.floor(Math.random() * LANES)] = 1;
    return solid;
  }

  function addRow(y, solid, extras = {}) {
    state.rows.push({
      y,
      solid: solid.slice(),
      upperOnly: extras.upperOnly || false,
    });
    if (extras.missileLane != null) {
      state.missiles.push({ y: y + 20, lane: extras.missileLane, vx: -1, upper: true });
    }
    if (extras.laserLane != null) {
      state.lasers.push({ y: y + 10, lane: extras.laserLane, phase: Math.random(), upper: true });
    }
    if (extras.coreLane != null) {
      state.cores.push({ y: y + 28, lane: extras.coreLane, taken: false, upper: true });
    }
  }

  function spawnWave() {
    const t = state.elapsed;
    const diff = Math.min(1, t / 60);
    const solid = randSolidPattern(diff);
    const y = -ROW_H - Math.random() * 40;
    const extras = {};
    if (t > 14 && Math.random() < 0.35 + diff * 0.25) {
      extras.missileLane = Math.floor(Math.random() * LANES);
    }
    if (t > 18 && Math.random() < 0.28 + diff * 0.2) {
      extras.laserLane = Math.floor(Math.random() * LANES);
    }
    if (t > 22 && Math.random() < 0.22 + diff * 0.18) {
      extras.coreLane = Math.floor(Math.random() * LANES);
    }
    addRow(y, solid, extras);
  }

  function effectiveLane(lane, upper) {
    if (!upper) return lane;
    const shift = state.upperShift + (state.shearActive ? state.slideLanes : 0);
    return lane + Math.round(shift);
  }

  function laneSolidAt(row, lane, isUpper) {
    let L = lane;
    if (isUpper) {
      const shift = state.upperShift + (state.shearActive ? state.slideLanes : 0);
      L = lane - Math.round(shift);
    }
    if (L < 0 || L >= LANES) return false;
    return !!row.solid[L];
  }

  function kaelScreenY(playTop, playH) {
    return playTop + playH * 0.72;
  }

  function shearScreenY(playTop, playH) {
    return playTop + playH * 0.42;
  }

  function applyHit(reason) {
    if (state.screen !== 'play') return;
    if (state.invuln > 0 && reason !== 'test') return;
    state.hp -= 1;
    state.invuln = INVULN_DUR;
    state.mult = Math.max(1, state.mult - 1);
    state.recoveryQueued = 2;
    audio.hitThud?.() || audio.hitstop?.();
    if (state.hp <= 0) {
      state.screen = 'gameover';
      state.kaelRunning = false;
      saveBest();
      audio.downed?.();
    }
  }

  function addCallout(text, kind) {
    state.callouts.push({ text, kind, t: 1.4 });
  }

  function tryCollectCore(c) {
    if (c.taken) return;
    const eff = effectiveLane(c.lane, c.upper);
    if (eff === PLAYER_LANE) {
      c.taken = true;
      state.score += 80;
      if (state.mult < 5) state.mult = state.mult <= 1 ? 2 : state.mult === 2 ? 3 : 5;
      state.coresThisRun += 1;
      audio.coreChime?.();
    }
  }

  function collide(layout) {
    if (state.invuln > 0) return;
    const { playTop, playH } = layout;
    const kaelSy = kaelScreenY(playTop, playH);
    const shearY = shearScreenY(playTop, playH);
    for (const row of state.rows) {
      const sy = playTop + row.y + state.scrollY;
      if (Math.abs(sy - kaelSy) > ROW_H * 0.5) continue;
      const isUpper = sy + ROW_H * 0.5 < shearY;
      if (!laneSolidAt(row, PLAYER_LANE, isUpper)) {
        applyHit('chasm');
        return;
      }
    }
    for (const m of state.missiles) {
      const sy = playTop + m.y + state.scrollY;
      if (Math.abs(sy - kaelSy) < 30) {
        const eff = effectiveLane(m.lane, m.upper);
        if (eff === PLAYER_LANE) {
          applyHit('missile');
          return;
        }
        if (eff < 0 || eff >= LANES) {
          state.score += 40;
          m.dead = true;
        }
      }
    }
    for (const l of state.lasers) {
      const sy = playTop + l.y + state.scrollY;
      if (Math.abs(sy - kaelSy) < 26 && l.on) {
        const eff = effectiveLane(l.lane, l.upper);
        if (eff === PLAYER_LANE) applyHit('laser');
      }
    }
    for (const c of state.cores) {
      const sy = playTop + c.y + state.scrollY;
      if (Math.abs(sy - kaelSy) < 30) tryCollectCore(c);
    }
  }

  function spawnRecovery() {
    addRow(-80, fullBridge());
    addRow(-ROW_H - 80, fullBridge());
  }

  function startPlay(layout) {
    state.screen = 'play';
    resetPlay(layout);
    audio.resume?.();
  }

  function retry(layout) {
    startPlay(layout);
  }

  function beginShear() {
    if (state.screen !== 'play' || state.shearActive || state.paused) return;
    state.shearActive = true;
    state.timeScale = SHEAR_TIME;
    state.slideLanes = 0;
    audio.shearSlice?.() || audio.shearFlash?.();
    audio.slowMoHum?.() || audio.riftHum?.();
  }

  function updateShearDrag(dx) {
    if (!state.shearActive) return;
    const laneW = 390 / LANES;
    let lanes = dx / laneW;
    lanes = Math.max(-SLIDE_MAX, Math.min(SLIDE_MAX, lanes));
    lanes = Math.round(lanes * 4) / 4;
    state.slideLanes = lanes;
  }

  function releaseShear() {
    if (!state.shearActive) return;
    const snapped = Math.round(state.slideLanes);
    state.upperShift += snapped;
    state.upperShift = Math.max(-SLIDE_MAX, Math.min(SLIDE_MAX, state.upperShift));
    state.shearActive = false;
    state.slideLanes = 0;
    state.timeScale = 1;
    state.weldFlash = WELD_FLASH_DUR;
    state.hitstop = WELD_HITSTOP;
    let combo = 0;
    if (snapped !== 0) combo += 1;
    if (state.coresThisRun > 0) combo += 1;
    if (combo >= 2) addCallout('+2x DOUBLE SHEAR!', 'combo');
    audio.weldSnap?.() || audio.snapSlam?.();
    audio.stopHum?.();
  }

  function cancelShear() {
    if (!state.shearActive) return;
    state.shearActive = false;
    state.slideLanes = 0;
    state.timeScale = 1;
    audio.stopHum?.();
  }

  function tick(dt, layout) {
    if (state.screen !== 'play' || state.paused) return;
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH || 792;
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }
    const scale = state.timeScale;
    const d = dt * scale;
    state.elapsed += d;
    state.runAnim += d * (state.shearActive ? 0.4 : 1);
    state.weldFlash = Math.max(0, state.weldFlash - dt);
    state.invuln = Math.max(0, state.invuln - dt);

    const ramp = Math.min(1, state.elapsed / 60);
    state.scrollSpeed = 95 + ramp * 120;
    state.scrollY += state.scrollSpeed * d;

    state.spawnCd -= d;
    if (state.spawnCd <= 0) {
      spawnWave();
      state.spawnCd = 3 + Math.random() * 2 - ramp;
    }

    if (state.recoveryQueued > 0) {
      state.recoveryQueued -= d;
      if (state.recoveryQueued <= 0) spawnRecovery();
    }

    for (const l of state.lasers) {
      l.phase += d * (1.2 + ramp);
      l.on = Math.sin(l.phase * Math.PI * 2) > 0.55;
    }
    for (const m of state.missiles) {
      m.y += 40 * d;
    }
    state.missiles = state.missiles.filter((m) => !m.dead);
    const bottom = playTop + playH + 200;
    state.rows = state.rows.filter((r) => playTop + r.y + state.scrollY < bottom);
    state.missiles = state.missiles.filter((m) => playTop + m.y + state.scrollY < bottom);
    state.lasers = state.lasers.filter((l) => playTop + l.y + state.scrollY < bottom);
    state.cores = state.cores.filter((c) => !c.taken && playTop + c.y + state.scrollY < bottom);
    state.callouts.forEach((c) => {
      c.t -= d;
    });
    state.callouts = state.callouts.filter((c) => c.t > 0);

    state.score += Math.floor(12 * d * state.mult);
    collide(layout);
  }

  function publicState() {
    return {
      screen: state.screen,
      hp: state.hp,
      score: state.score,
      bestScore,
      mult: state.mult,
      playerLane: state.playerLane,
      timeScale: state.timeScale,
      shearActive: state.shearActive,
      slideLanes: state.slideLanes,
      upperShift: state.upperShift,
      weldFlash: state.weldFlash,
      invuln: state.invuln,
      elapsed: state.elapsed,
      kaelRunning: state.kaelRunning,
      paused: state.paused,
    };
  }

  function exportDebug() {
    return { state, beginShear, updateShearDrag, releaseShear, cancelShear, tick, startPlay, retry };
  }

  if (typeof window !== 'undefined') {
    window.SHEAR = {
      state: publicState,
      applyHit: () => applyHit('test'),
      SWIPE_MIN,
      TAP_MAX,
    };
  }

  return {
    state,
    publicState,
    startPlay,
    retry,
    tick,
    beginShear,
    updateShearDrag,
    releaseShear,
    cancelShear,
    setPaused(p) {
      state.paused = p;
    },
    applyHit,
    exportDebug,
    LANES,
    PLAYER_LANE,
    ROW_H,
    kaelScreenY,
    shearScreenY,
    effectiveLane,
    laneSolidAt,
  };
}