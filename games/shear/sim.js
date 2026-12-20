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

const CHUNK_LIBRARY = [
  { rows: [[1, 1, 0, 1, 1], [1, 1, 0, 1, 1], [1, 1, 0, 1, 1]] },
  { rows: [[1, 0, 0, 1, 1], [1, 0, 0, 1, 1], [1, 0, 0, 1, 1]] },
  { rows: [[1, 1, 0, 0, 1], [1, 1, 0, 0, 1], [1, 1, 0, 0, 1]] },
  { rows: [[1, 1, 1, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0]] },
  { rows: [[0, 0, 1, 1, 1], [0, 0, 1, 1, 1], [0, 0, 1, 1, 1]] },
  { rows: [[0, 1, 1, 1, 0], [1, 1, 1, 1, 1], [0, 1, 1, 1, 0]] },
  { rows: [[1, 1, 1, 1, 1], [0, 1, 1, 1, 0], [1, 1, 0, 1, 1]] },
];

export function wrapShiftSolid(solid, snapped) {
  const next = [0, 0, 0, 0, 0];
  for (let i = 0; i < LANES; i++) {
    const src = ((i - snapped) % LANES + LANES) % LANES;
    next[i] = solid[src];
  }
  return next;
}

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
    shearsDone: 0,
    playerLane: PLAYER_LANE,
    timeScale: 1,
    shearActive: false,
    slideLanes: 0,
    weldFlash: 0,
    hitstop: 0,
    invuln: 0,
    elapsed: 0,
    scrollY: 0,
    scrollSpeed: 72,
    rows: [],
    missiles: [],
    lasers: [],
    cores: [],
    callouts: [],
    topRowY: 0,
    runAnim: 0,
    paused: false,
    recoveryQueued: 0,
    spawnSafe: 0,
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
    state.shearsDone = 0;
    state.playerLane = PLAYER_LANE;
    state.timeScale = 1;
    state.shearActive = false;
    state.slideLanes = 0;
    state.weldFlash = 0;
    state.hitstop = 0;
    state.invuln = 0;
    state.elapsed = 0;
    state.scrollY = 0;
    state.scrollSpeed = 72;
    state.rows = [];
    state.missiles = [];
    state.lasers = [];
    state.cores = [];
    state.callouts = [];
    state.topRowY = 0;
    state.runAnim = 0;
    state.paused = false;
    state.recoveryQueued = 0;
    state.spawnSafe = 2.4;
    state.shearDragPx = 0;
    state.kaelRunning = true;
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    seedStarterRows(playTop, playH);
  }

  function rowScreenMid(row, playTop, scrollY) {
    return playTop + row.y + scrollY + ROW_H * 0.5;
  }

  function isRowMovable(row, layout) {
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    const shearY = shearScreenY(playTop, playH);
    const rowBottom = playTop + row.y + state.scrollY + ROW_H;
    return rowBottom <= shearY;
  }

  function entityMovable(worldY, layout) {
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    const shearY = shearScreenY(playTop, playH);
    const sy = playTop + worldY + state.scrollY;
    return sy <= shearY;
  }

  function isAboveShearY(y, playTop, playH, scrollY) {
    const shearY = shearScreenY(playTop, playH);
    return playTop + y + scrollY + ROW_H <= shearY;
  }

  function screenMidForRowY(y, playTop, scrollY = 0) {
    return playTop + y + scrollY + ROW_H * 0.5;
  }

  function worldYForScreenMid(screenMid, playTop) {
    return screenMid - playTop - ROW_H * 0.5;
  }

  /** Contiguous deck; 100% solid safe deck below shear; tutorial gap strictly above shear. */
  function seedStarterRows(playTop, playH) {
    const shearY = shearScreenY(playTop, playH);
    state.topRowY = playH + ROW_H * 2;

    for (let y = state.topRowY; y >= -ROW_H * 4; y -= ROW_H) {
      const sy = playTop + y;
      const rowBottom = sy + ROW_H;
      const solid = rowBottom > shearY - ROW_H ? [0, 1, 1, 1, 0] : [1, 1, 1, 1, 1];
      state.rows.push({ y, solid: solid.slice() });
    }

    const tutorialBottoms = [2, 3, 4].map((k) => shearY - k * ROW_H);
    const tutorialRows = [];
    for (const targetBottom of tutorialBottoms) {
      let best = null;
      let bestD = 1e9;
      for (const row of state.rows) {
        const rowBottom = playTop + row.y + ROW_H;
        if (rowBottom > shearY - ROW_H * 2) continue;
        const d = Math.abs(rowBottom - targetBottom);
        if (d < bestD) {
          bestD = d;
          best = row;
        }
      }
      if (best && bestD <= ROW_H * 0.51) {
        best.solid = [1, 1, 0, 1, 1];
        tutorialRows.push(best);
      }
    }

    const coreRow = tutorialRows[0];
    if (coreRow) {
      state.cores.push({
        y: coreRow.y + ROW_H * 0.5,
        lane: 3,
        taken: false,
        upper: true,
      });
    }
  }

  function laneSolidUnderKael(layout) {
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    const kaelSy = kaelScreenY(playTop, playH);
    const shearY = shearScreenY(playTop, playH);
    for (const row of state.rows) {
      const sy = playTop + row.y + state.scrollY;
      if (Math.abs(sy - kaelSy) > ROW_H * 0.5) continue;
      return laneSolidAt(row, PLAYER_LANE, layout);
    }
    return false;
  }

  function fullBridge() {
    return [1, 1, 1, 1, 1];
  }

  function pickChunkExtras(solid, rowY) {
    const extras = {};
    const ramp = Math.min(1, state.elapsed / 60);
    const solidLanes = solid.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    if (solidLanes.length >= 3 && Math.random() < 0.22 + ramp * 0.2) {
      extras.coreLane = solidLanes.find((l) => l !== PLAYER_LANE) ?? solidLanes[0];
    }
    if (state.elapsed >= 15 && Math.random() < 0.32 + ramp * 0.22) {
      extras.missileLane = Math.floor(Math.random() * LANES);
    }
    if (state.elapsed >= 15 && Math.random() < 0.18 + ramp * 0.15) {
      extras.laserLane = Math.floor(Math.random() * LANES);
    }
    extras.rowY = rowY;
    return extras;
  }

  function solidWithSafeCenterLane(y, solid, playTop, playH) {
    const shearY = shearScreenY(playTop, playH);
    const kaelY = kaelScreenY(playTop, playH);
    const bandTop = shearY - ROW_H;
    const bandBottom = kaelY + ROW_H;
    const sy = playTop + y + state.scrollY;
    const rowBottom = sy + ROW_H;
    if (sy < bandBottom && rowBottom > bandTop) {
      const next = solid.slice();
      next[PLAYER_LANE] = 1;
      return next;
    }
    return solid;
  }

  function addRow(y, solid, extras = {}, playTop = 52, playH = 792) {
    const baked = solidWithSafeCenterLane(y, solid, playTop, playH);
    state.rows.push({ y, solid: baked.slice() });
    const midY = y + ROW_H * 0.5;
    if (extras.missileLane != null) {
      state.missiles.push({ y: midY, lane: extras.missileLane, vx: -1, upper: true });
    }
    if (extras.laserLane != null) {
      state.lasers.push({ y: midY, lane: extras.laserLane, phase: Math.random(), upper: true });
    }
    if (extras.coreLane != null) {
      state.cores.push({ y: midY, lane: extras.coreLane, taken: false, upper: true });
    }
  }

  function spawnChunk(playTop, playH) {
    const chunk = CHUNK_LIBRARY[Math.floor(Math.random() * CHUNK_LIBRARY.length)];
    for (const solid of chunk.rows) {
      state.topRowY -= ROW_H;
      const extras = pickChunkExtras(solid, state.topRowY);
      addRow(state.topRowY, solid, extras, playTop, playH);
    }
  }

  function ensureUpperDeck(playTop, playH) {
    while (playTop + state.topRowY + state.scrollY > -ROW_H * 2) {
      spawnChunk(playTop, playH);
    }
  }

  function previewSrcLane(lane) {
    const shift = Math.round(state.slideLanes);
    return ((lane - shift) % LANES + LANES) % LANES;
  }

  function laneSolidAt(row, lane, layout) {
    if (lane < 0 || lane >= LANES) return false;
    if (layout && isRowMovable(row, layout) && state.shearActive) {
      return !!row.solid[previewSrcLane(lane)];
    }
    return !!row.solid[lane];
  }

  function effectiveLane(lane, entityY, layout) {
    if (entityMovable(entityY, layout) && state.shearActive) {
      return lane + Math.round(state.slideLanes);
    }
    return lane;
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
    if (state.spawnSafe > 0 && reason === 'chasm') return;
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

  function tryCollectCore(c, layout) {
    if (c.taken) return;
    const eff = effectiveLane(c.lane, c.y, layout);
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
      if (!laneSolidAt(row, PLAYER_LANE, layout)) {
        applyHit('chasm');
        return;
      }
    }
    for (const m of state.missiles) {
      if (m.dead) continue;
      const sy = playTop + m.y + state.scrollY;
      if (Math.abs(sy - kaelSy) < 30) {
        const eff = effectiveLane(m.lane, m.y, layout);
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
        const eff = effectiveLane(l.lane, l.y, layout);
        if (eff === PLAYER_LANE) applyHit('laser');
      }
    }
    for (const c of state.cores) {
      const sy = playTop + c.y + state.scrollY;
      if (Math.abs(sy - kaelSy) < 30) tryCollectCore(c, layout);
    }
  }

  function spawnRecovery(playTop, playH) {
    state.topRowY -= ROW_H;
    addRow(state.topRowY, fullBridge(), {}, playTop, playH);
    state.topRowY -= ROW_H;
    addRow(state.topRowY, fullBridge(), {}, playTop, playH);
    ensureUpperDeck(playTop, playH);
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

  function bakeUpperShift(snapped, layout) {
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    let filledCenter = false;
    let dodgedMissile = false;
    let linedCore = false;

    for (const row of state.rows) {
      if (!isRowMovable(row, layout)) continue;
      const beforeCenter = !!row.solid[PLAYER_LANE];
      row.solid = wrapShiftSolid(row.solid, snapped);
      if (!beforeCenter && row.solid[PLAYER_LANE]) filledCenter = true;
    }

    for (const m of state.missiles) {
      if (m.dead) continue;
      if (!entityMovable(m.y, layout)) continue;
      const wasOnPlayer = m.lane === PLAYER_LANE;
      m.lane += snapped;
      if (m.lane < 0 || m.lane >= LANES) {
        state.score += 40;
        m.dead = true;
        if (wasOnPlayer) dodgedMissile = true;
      } else if (wasOnPlayer && m.lane !== PLAYER_LANE) {
        dodgedMissile = true;
      }
    }

    for (const l of state.lasers) {
      if (!entityMovable(l.y, layout)) continue;
      l.lane = ((l.lane + snapped) % LANES + LANES) % LANES;
    }

    for (const c of state.cores) {
      if (c.taken) continue;
      if (!entityMovable(c.y, layout)) continue;
      c.lane = ((c.lane + snapped) % LANES + LANES) % LANES;
      if (c.lane === PLAYER_LANE) linedCore = true;
    }

    return { filledCenter, dodgedMissile, linedCore };
  }

  function releaseShear(layout) {
    if (!state.shearActive) return;
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    const snapped = Math.round(state.slideLanes);
    let combo = null;
    if (snapped !== 0) {
      combo = bakeUpperShift(snapped, layout);
      state.shearsDone += 1;
    }

    state.shearActive = false;
    state.slideLanes = 0;
    state.timeScale = 1;
    state.weldFlash = WELD_FLASH_DUR;
    state.hitstop = WELD_HITSTOP;

    if (combo && combo.filledCenter && (combo.dodgedMissile || combo.linedCore)) {
      addCallout('+2x DOUBLE SHEAR!', 'combo');
    }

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

  function countUpperSolidRows(playTop, playH) {
    const shearY = shearScreenY(playTop, playH);
    let n = 0;
    for (const row of state.rows) {
      const mid = rowScreenMid(row, playTop, state.scrollY);
      if (mid < shearY && row.solid.some(Boolean)) n += 1;
    }
    return n;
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
    state.spawnSafe = Math.max(0, state.spawnSafe - d);

    const ramp = Math.min(1, state.elapsed / 60);
    state.scrollSpeed = 72 + ramp * 93;
    state.scrollY += state.scrollSpeed * d;

    ensureUpperDeck(playTop, playH);

    if (state.recoveryQueued > 0) {
      state.recoveryQueued -= d;
      if (state.recoveryQueued <= 0) spawnRecovery(playTop, playH);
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
      shearsDone: state.shearsDone,
      weldFlash: state.weldFlash,
      invuln: state.invuln,
      elapsed: state.elapsed,
      kaelRunning: state.kaelRunning,
      paused: state.paused,
    };
  }

  function exportDebug() {
    return {
      state,
      beginShear,
      updateShearDrag,
      releaseShear,
      cancelShear,
      tick,
      startPlay,
      retry,
      laneSolidAt,
      shearScreenY,
      kaelScreenY,
      countUpperSolidRows,
      isRowMovable,
      entityMovable,
      isAboveShearY,
      wrapShiftSolid,
      laneSolidUnderKael,
    };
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
    countUpperSolidRows,
    wrapShiftSolid,
    laneSolidUnderKael,
    isRowMovable,
    entityMovable,
  };
}