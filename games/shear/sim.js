/** SHEAR 2D Runner — deterministic 5-lane simulation */
import {
  SECTOR_DURATION,
  sectorProgress,
  sectorRowTemplate,
  emptyRowFlags,
} from './sector01.js';

const LANES = 5;
const SCORE_TARGET_SECTOR = 4200;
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

function wrapShiftFlags(flags, snapped) {
  return wrapShiftSolid(flags, snapped);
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
    gameMode: 'sector01',
    sectorRowIndex: 0,
    voidKills: 0,
    comboStreak: 0,
    hitsTaken: 0,
    boostTimer: 0,
    boostSurge: 1,
    boostCallout: 0,
    levelProgress: 0,
    stars: 0,
    victorySlowMo: 0,
    alarmPulse: 0,
    particles: [],
    screenKick: { x: 0, y: 0, t: 0 },
    clutchFlash: 0,
    weldComboPitch: 0,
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

  function resetPlay(layout, mode = 'sector01') {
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
    state.spawnSafe = 15;
    state.shearDragPx = 0;
    state.kaelRunning = true;
    state.gameMode = mode;
    state.sectorRowIndex = 0;
    state.voidKills = 0;
    state.comboStreak = 0;
    state.hitsTaken = 0;
    state.boostTimer = 0;
    state.boostSurge = 1;
    state.boostCallout = 0;
    state.levelProgress = 0;
    state.stars = 0;
    state.victorySlowMo = 0;
    state.alarmPulse = 0;
    state.particles = [];
    state.screenKick = { x: 0, y: 0, t: 0 };
    state.clutchFlash = 0;
    state.weldComboPitch = 0;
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
      state.rows.push({ y, solid: solid.slice(), ...emptyRowFlags() });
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
    const flags = emptyRowFlags();
    if (extras.boost) flags.boost = extras.boost.slice();
    if (extras.cracked) flags.cracked = extras.cracked.slice();
    if (extras.extraction) flags.extraction = true;
    state.rows.push({ y, solid: baked.slice(), ...flags });
    const midY = y + ROW_H * 0.5;
    if (extras.missileLane != null && state.elapsed >= 15) {
      state.missiles.push({
        y: midY - (extras.missileWarnOnly ? ROW_H * 1.2 : 0),
        lane: extras.missileLane,
        vx: -1,
        upper: true,
        warn: extras.missileWarnOnly ? 1.1 : 0,
      });
    }
    if (extras.laserLane != null && state.elapsed >= 15) {
      state.lasers.push({ y: midY, lane: extras.laserLane, phase: Math.random(), upper: true });
    }
    if (extras.coreLane != null) {
      state.cores.push({ y: midY, lane: extras.coreLane, taken: false, upper: true });
    }
  }

  function spawnSectorRow(playTop, playH) {
    const tpl = sectorRowTemplate(state.elapsed, state.sectorRowIndex);
    state.sectorRowIndex += 1;
    state.topRowY -= ROW_H;
    addRow(
      state.topRowY,
      tpl.solid,
      {
        boost: tpl.boost,
        cracked: tpl.cracked,
        coreLane: tpl.coreLane,
        missileLane: tpl.missileLane,
        laserLane: tpl.laserLane,
        extraction: tpl.extraction,
        missileWarnOnly: tpl.missileWarnOnly,
      },
      playTop,
      playH
    );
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
      if (state.gameMode === 'sector01' && state.elapsed < SECTOR_DURATION + 4) {
        spawnSectorRow(playTop, playH);
      } else if (state.gameMode === 'endless' || state.elapsed >= SECTOR_DURATION + 4) {
        spawnChunk(playTop, playH);
      } else {
        spawnSectorRow(playTop, playH);
      }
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
    if (state.boostTimer > 0.2 && reason === 'missile') return;
    state.hp -= 1;
    state.hitsTaken += 1;
    state.invuln = INVULN_DUR;
    state.comboStreak = 0;
    state.mult = 1;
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

  function comboTierFromStreak(streak) {
    if (streak <= 0) return 1;
    if (streak === 1) return 2;
    if (streak === 2) return 3;
    return 5;
  }

  function bumpCombo() {
    state.comboStreak += 1;
    state.mult = comboTierFromStreak(state.comboStreak);
    state.weldComboPitch = Math.min(4, state.comboStreak);
  }

  function spawnParticles(x, y, color, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const sp = 40 + Math.random() * 90;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.25,
        color,
      });
    }
  }

  function awardVoidKill(layout) {
    state.voidKills += 1;
    state.score += 250;
    addCallout('VOID KILL +250!', 'void');
    bumpCombo();
    const playTop = layout?.playTop ?? 52;
    spawnParticles(195, playTop + layout?.playH * 0.45, '#ff4466', 18);
    audio.voidKill?.();
  }

  function rowAtKael(layout) {
    const playTop = layout?.playTop ?? 52;
    const playH = layout?.playH ?? 792;
    const kaelSy = kaelScreenY(playTop, playH);
    for (const row of state.rows) {
      const sy = playTop + row.y + state.scrollY;
      if (Math.abs(sy - kaelSy) <= ROW_H * 0.5) return row;
    }
    return null;
  }

  function findRowNearY(worldY) {
    return state.rows.find((r) => Math.abs(r.y - worldY) < ROW_H * 0.45);
  }

  function missileOverChasm(m) {
    const row = findRowNearY(m.y);
    if (!row) return true;
    if (m.lane < 0 || m.lane >= LANES) return true;
    return !row.solid[m.lane];
  }

  function triggerBoost() {
    state.boostTimer = 1.5;
    state.boostSurge = 1.4;
    state.boostCallout = 1.4;
    state.invuln = Math.max(state.invuln, 0.45);
    state.score += 100;
    addCallout('+100 BOOST!', 'boost');
    audio.boostSurge?.();
  }

  function scheduleCrackedShatter(row, lane) {
    if (!row.cracked?.[lane] || row.crackedShattered?.[lane]) return;
    row.crackedShatterAt[lane] = state.elapsed + 0.35;
  }

  function shatterCrackedLane(row, lane, layout) {
    if (!row.cracked?.[lane] || row.crackedShattered[lane]) return;
    row.crackedShattered[lane] = 1;
    row.solid[lane] = 0;
    const playTop = layout?.playTop ?? 52;
    const sy = playTop + row.y + state.scrollY + ROW_H * 0.5;
    const x = ((lane + 0.5) / LANES) * 390;
    spawnParticles(x, sy, '#ffb830', 14);
    audio.crackedShatter?.();
  }

  function computeVictoryStars() {
    let stars = 1;
    if (state.score >= SCORE_TARGET_SECTOR || state.hitsTaken <= 1) stars = 2;
    if (state.hp === 3 || (state.score >= SCORE_TARGET_SECTOR + 800 && state.coresThisRun >= 2)) {
      stars = 3;
    }
    state.stars = stars;
  }

  function triggerVictory() {
    if (state.screen !== 'play') return;
    computeVictoryStars();
    state.screen = 'victory';
    state.kaelRunning = false;
    state.victorySlowMo = 2.2;
    state.timeScale = 0.25;
    saveBest();
    addCallout('SECTOR CLEARED!', 'combo');
    audio.victoryFanfare?.();
  }

  function tryCollectCore(c, layout) {
    if (c.taken) return;
    const eff = effectiveLane(c.lane, c.y, layout);
    if (eff === PLAYER_LANE) {
      c.taken = true;
      state.score += 80;
      state.coresThisRun += 1;
      bumpCombo();
      audio.coreChime?.();
    }
  }

  function collide(layout) {
    const { playTop, playH } = layout;
    const kaelSy = kaelScreenY(playTop, playH);
    const kaelRow = rowAtKael(layout);
    if (kaelRow) {
      if (kaelRow.boost?.[PLAYER_LANE] && kaelRow.solid[PLAYER_LANE] && state.boostTimer <= 0) {
        triggerBoost();
      }
      if (kaelRow.extraction && kaelRow.solid[PLAYER_LANE]) {
        if (state.gameMode === 'sector01' && state.levelProgress >= 0.98) {
          triggerVictory();
          return;
        }
      }
      if (kaelRow.cracked?.[PLAYER_LANE] && kaelRow.solid[PLAYER_LANE]) {
        scheduleCrackedShatter(kaelRow, PLAYER_LANE);
      }
    }

    if (state.invuln > 0) return;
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
      const hitRow = findRowNearY(m.y);
      if (hitRow && m.lane >= 0 && m.lane < LANES && hitRow.cracked?.[m.lane]) {
        shatterCrackedLane(hitRow, m.lane, layout);
        m.dead = true;
        continue;
      }
      if (Math.abs(sy - kaelSy) < 30) {
        const eff = effectiveLane(m.lane, m.y, layout);
        if (eff === PLAYER_LANE) {
          applyHit('missile');
          return;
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

  function startPlay(layout, mode = 'sector01') {
    state.screen = 'play';
    resetPlay(layout, mode);
    audio.resume?.();
  }

  function startEndless(layout) {
    startPlay(layout, 'endless');
  }

  function retry(layout) {
    startPlay(layout, state.gameMode || 'sector01');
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
      if (row.boost) row.boost = wrapShiftFlags(row.boost, snapped);
      if (row.cracked) row.cracked = wrapShiftFlags(row.cracked, snapped);
      if (row.crackedShattered) row.crackedShattered = wrapShiftFlags(row.crackedShattered, snapped);
      if (row.crackedShatterAt) row.crackedShatterAt = wrapShiftSolid(row.crackedShatterAt, snapped);
      if (!beforeCenter && row.solid[PLAYER_LANE]) filledCenter = true;
    }

    for (const m of state.missiles) {
      if (m.dead) continue;
      if (!entityMovable(m.y, layout)) continue;
      const wasOnPlayer = m.lane === PLAYER_LANE;
      m.lane += snapped;
      if (missileOverChasm(m)) {
        awardVoidKill(layout);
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

    if (snapped !== 0) {
      bumpCombo();
      const shearY = shearScreenY(playTop, playH);
      let gapNearShear = false;
      for (const row of state.rows) {
        const rowBottom = playTop + row.y + state.scrollY + ROW_H;
        if (rowBottom > shearY) continue;
        if (shearY - rowBottom <= ROW_H * 1.5 && !row.solid[PLAYER_LANE]) {
          gapNearShear = true;
          break;
        }
      }
      if (combo?.filledCenter && gapNearShear) {
        state.score += 150;
        state.clutchFlash = 0.45;
        addCallout('+150 CLUTCH!', 'clutch');
        audio.clutchShear?.();
      }
    }

    if (combo && combo.filledCenter && (combo.dodgedMissile || combo.linedCore)) {
      addCallout('+2x DOUBLE SHEAR!', 'combo');
    }

    state.screenKick = { x: snapped * 3, y: 0, t: 0.12 };
    audio.weldSnap?.(state.weldComboPitch) || audio.snapSlam?.();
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
    if (state.screen === 'victory') {
      state.victorySlowMo = Math.max(0, state.victorySlowMo - dt);
      if (state.victorySlowMo <= 0) state.timeScale = 1;
      state.runAnim += dt * 0.3;
      return;
    }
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
    state.boostTimer = Math.max(0, state.boostTimer - d);
    state.boostCallout = Math.max(0, state.boostCallout - d);
    state.clutchFlash = Math.max(0, state.clutchFlash - dt);
    if (state.screenKick.t > 0) state.screenKick.t = Math.max(0, state.screenKick.t - dt);

    if (state.gameMode === 'sector01') {
      state.levelProgress = sectorProgress(state.elapsed);
      if (getActFromElapsed(state.elapsed) >= 4) state.alarmPulse = 0.5 + Math.sin(state.runAnim * 6) * 0.25;
      else state.alarmPulse = Math.max(0, state.alarmPulse - d * 2);
    }

    const actRamp = Math.min(1, state.elapsed / 60);
    const act4Boost = getActFromElapsed(state.elapsed) >= 4 ? 18 : 0;
    state.scrollSpeed = (72 + actRamp * 93 + act4Boost) * (state.boostTimer > 0 ? state.boostSurge : 1);
    state.scrollY += state.scrollSpeed * d;

    ensureUpperDeck(playTop, playH);

    if (state.recoveryQueued > 0) {
      state.recoveryQueued -= d;
      if (state.recoveryQueued <= 0) spawnRecovery(playTop, playH);
    }

    const kaelSy = kaelScreenY(playTop, playH);
    for (const row of state.rows) {
      if (!row.crackedShatterAt) continue;
      for (let lane = 0; lane < LANES; lane++) {
        if (!row.crackedShatterAt[lane] || row.crackedShattered[lane]) continue;
        const sy = playTop + row.y + state.scrollY;
        if (sy > kaelSy + ROW_H * 0.2 && state.elapsed >= row.crackedShatterAt[lane]) {
          shatterCrackedLane(row, lane, layout);
        }
      }
    }

    for (const l of state.lasers) {
      l.phase += d * (1.2 + actRamp);
      l.on = Math.sin(l.phase * Math.PI * 2) > 0.55;
    }
    for (const m of state.missiles) {
      if (m.warn > 0) {
        m.warn -= d;
        if (m.warn <= 0) m.y += ROW_H * 0.5;
      } else {
        m.y += 40 * d;
      }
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

    state.particles.forEach((p) => {
      p.life -= d;
      p.x += p.vx * d;
      p.y += p.vy * d;
    });
    state.particles = state.particles.filter((p) => p.life > 0);

    state.score += Math.floor(12 * d * state.mult);
    collide(layout);

    if (state.gameMode === 'sector01' && state.levelProgress >= 1 && state.elapsed >= SECTOR_DURATION) {
      const kaelRow = rowAtKael(layout);
      if (kaelRow?.extraction) triggerVictory();
    }
  }

  function getActFromElapsed(elapsed) {
    if (elapsed < 18) return 1;
    if (elapsed < 38) return 2;
    if (elapsed < 58) return 3;
    return 4;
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
      gameMode: state.gameMode,
      levelProgress: state.levelProgress,
      voidKills: state.voidKills,
      coresThisRun: state.coresThisRun,
      stars: state.stars,
      hitsTaken: state.hitsTaken,
      boostTimer: state.boostTimer,
      boostCallout: state.boostCallout,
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
      startEndless,
      triggerBoost,
      awardVoidKill,
      triggerVictory,
      addRow,
      rowAtKael,
      shatterCrackedLane,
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
    startEndless,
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