/**
 * GHOSTLINE — Level 1 (vector canvas, flat cartoon style)
 */
import {
  drawSkyBackdrop,
  drawCityscape,
  drawPlatformChunk,
  drawCourier,
  drawGuardRobot,
  drawFloorSwitch,
  drawBarGate,
  drawRecorderProp,
  drawLiftDoor,
  drawBullet,
  drawRewindOverlay,
  drawGhostDots,
  loadArtAssets,
  setArtAssets,
  nextBulletVariant,
  getRewindAfterimages,
} from './draw-art.js';

const LOGIC_W = 844;
const LOGIC_PLAY_H = 316;
const HERO_H = 108;
const HERO_W = 52;
const PLAT_H = 54;
const FLOOR_Y = 256;
const GROUND_LINE = FLOOR_Y;

const GRAVITY = 1550;
const RUN_ACCEL = 2400;
const RUN_MAX = 300;
const FRICTION = 1900;
const JUMP_V = -580;
const BULLET_SPEED = 480;
const RECORD_MAX = 3.2;
const REWIND_HISTORY = 3.4;
const REWIND_DURATION = 1.1;
const REWIND_USES = 3;

const HARNESS =
  new URLSearchParams(location.search).has('harness') ||
  localStorage.getItem('gr_harness') === '1';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#game');
const playfield = $('#playfield');
const ctx = canvas.getContext('2d');
const hud = $('#hud');
const controls = $('#controls');
const overlay = $('#overlay');
const heartsEl = $('#hearts');
const timerEl = $('#timer');
const objectiveEl = $('#objective-text');
const storyLine = $('#story-line');
const btnRec = $('#btn-rec');

let assetsReady = false;

/** @returns {{ plats, enemies, recorder, lift, switch, gate, killY, worldW, poses, jumpReach }} */
function buildLevel() {
  const plats = [];
  const addPlat = (x, y, w) => plats.push({ x, y, w, h: PLAT_H });
  const g = FLOOR_Y;

  addPlat(0, g, 400);
  addPlat(530, g, 380);
  addPlat(980, g, 320);
  addPlat(1380, g, 280);
  addPlat(1720, g, 200);
  addPlat(1980, g, 360);
  addPlat(2420, g, 180);
  addPlat(2680, g, 220);
  addPlat(2980, g, 420);
  addPlat(3480, g, 520);

  const enemies = [
    {
      id: 'g1',
      x: 718,
      y: g - 68,
      w: 54,
      h: 68,
      minX: 680,
      maxX: 860,
      vx: 55,
      hp: 2,
      alive: true,
    },
  ];

  const floorSwitch = {
    x: 1746,
    w: 50,
    pressed: false,
  };

  const gate = {
    x: 1974,
    y: g - 86,
    w: 32,
    h: 86,
    baseY: g - 86,
    openY: g - 172,
    open: false,
  };

  const recorder = { x: 3180, y: g - 44, w: 40, h: 36, taken: false };
  const lift = { x: 3802, y: g - 226, w: 168, h: 226 };

  return {
    plats,
    enemies,
    floorSwitch,
    gate,
    recorder,
    lift,
    killY: LOGIC_PLAY_H + 60,
    worldW: 4100,
    poses: {
      opening: { x: 120, platY: g, anim: 'idle' },
      slowmo: { x: 200, platY: g, anim: 'fire', slowDemo: true },
      ghost: { ghostDemo: true },
      rewind: { rewindDemo: true },
      recorder: { x: 3120, platY: g, anim: 'idle', hasRecorder: true },
      lift: { x: 3760, platY: g, anim: 'idle', hasRecorder: true },
    },
  };
}

const level = buildLevel();

const state = {
  mode: 'title',
  timeLeft: 60,
  slowHold: false,
  slowActive: false,
  slowJustReleased: false,
  frozen: false,
  cameraX: 0,
  player: null,
  bullets: [],
  ghost: null,
  ghostTape: [],
  recHold: false,
  recording: false,
  recordT: 0,
  hitFlash: 0,
  invuln: 0,
  complete: false,
  rewindsLeft: REWIND_USES,
  rewinding: false,
  rewindT: 0,
  rewindFrom: null,
  rewindTo: null,
  rewindTrail: [],
  history: [],
  historyAcc: 0,
  testGateForced: false,
  cameraOverride: null,
  rewindTrailScreen: null,
};

function makePlayer() {
  return {
    x: 100,
    y: FLOOR_Y - HERO_H,
    w: HERO_W,
    h: HERO_H,
    vx: 0,
    vy: 0,
    onGround: true,
    facing: 1,
    anim: 'idle',
    animT: 0,
    runPhase: 0,
    airT: 0,
    heroFrame: 'idle',
    animFrame: 0,
    hearts: 3,
    hasRecorder: false,
    fireCd: 0,
    firePose: 0,
    crouchT: 0,
    landT: 0,
    runIntent: 0,
    coyote: 0,
    jumpBuf: 0,
    heroFootY: FLOOR_Y,
    heroHeadY: FLOOR_Y - HERO_H,
    heroStandH: HERO_H,
  };
}

function jumpReachPx() {
  const airTime = (2 * Math.abs(JUMP_V)) / GRAVITY;
  return RUN_MAX * airTime * 0.92;
}

function verifyGaps() {
  const reach = jumpReachPx();
  for (let i = 0; i < level.plats.length - 1; i++) {
    const gap = level.plats[i + 1].x - (level.plats[i].x + level.plats[i].w);
    if (gap > 0 && gap > reach - 24) {
      console.warn(`Gap ${i} may be tight: ${gap}px (reach ~${reach.toFixed(0)}px)`);
    }
  }
}
verifyGaps();

function resize() {
  const rect = playfield.getBoundingClientRect();
  const scale = Math.min(rect.width / LOGIC_W, rect.height / LOGIC_PLAY_H);
  const cssW = LOGIC_W * scale;
  const cssH = LOGIC_PLAY_H * scale;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.max(0, Math.ceil(s % 60));
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function updateHud() {
  if (!state.player) return;
  heartsEl.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const h = document.createElement('span');
    h.className = 'heart' + (i < state.player.hearts ? '' : ' off');
    heartsEl.appendChild(h);
  }
  timerEl.textContent = fmtTime(state.timeLeft);
  if (state.recording) {
    objectiveEl.textContent = 'Recording…';
  } else if (state.rewinding) {
    objectiveEl.textContent = 'Rewinding';
  } else if (state.player.hasRecorder) {
    objectiveEl.textContent = 'Carry recorder to lift';
  } else {
    objectiveEl.textContent = 'Find flight recorder';
  }
}

function resetLevelEntities() {
  level.recorder.taken = false;
  level.floorSwitch.pressed = false;
  level.gate.open = false;
  level.enemies.forEach((e) => {
    e.alive = true;
    e.hp = 2;
    e.x = 718;
    e.y = FLOOR_Y - 68;
  });
}

function startRun() {
  state.mode = 'play';
  state.timeLeft = 60;
  state.bullets = [];
  state.complete = false;
  state.frozen = false;
  state.recording = false;
  state.recordT = 0;
  state.ghostTape = [];
  state.ghost = null;
  state.recHold = false;
  state.rewindsLeft = REWIND_USES;
  state.rewinding = false;
  state.history = [];
  state.historyAcc = 0;
  state.rewindTrail = [];
  state.testGateForced = false;
  btnRec.classList.remove('active');
  state.player = makePlayer();
  resetLevelEntities();
  overlay.hidden = true;
  hud.hidden = false;
  controls.hidden = false;
  storyLine.textContent =
    'Rooftop relay across the sealed district. Find the flight recorder and reach the cyan lift before the line cuts you off.';
  updateHud();
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function playerBox(p) {
  return { x: p.x + 8, y: p.y + 10, w: p.w - 16, h: p.h - 14 };
}

function pushHistory() {
  const p = state.player;
  if (!p || state.rewinding || state.frozen) return;
  state.historyAcc += 0.016;
  if (state.historyAcc < 0.05) return;
  state.historyAcc = 0;
  state.history.push({
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    hearts: p.hearts,
  });
  const maxLen = Math.ceil(REWIND_HISTORY / 0.05);
  while (state.history.length > maxLen) state.history.shift();
}

function startRewind(reason) {
  if (state.rewinding || !state.player || state.history.length < 4) return false;
  if (state.rewindsLeft <= 0) return false;
  state.rewindsLeft -= 1;
  state.rewinding = true;
  state.rewindT = 0;
  state.rewindFrom = {
    x: state.player.x,
    y: state.player.y,
    vx: state.player.vx,
    vy: state.player.vy,
  };
  const target = state.history[Math.max(0, state.history.length - Math.floor(50))] || state.history[0];
  state.rewindTo = { ...target };
  state.rewindTrail = [{
    x: state.player.x + state.player.w / 2,
    y: state.player.y + state.player.h * 0.45,
    footY: state.player.y + state.player.h,
    heroFrame: state.player.heroFrame || 'idle',
  }];
  state.invuln = REWIND_DURATION + 0.3;
  state.player.vx = 0;
  state.player.vy = 0;
  updateHud();
  return true;
}

function finishRewindOrHurt(reason) {
  if (startRewind(reason)) return;
  hurtPlayer();
}

function hurtPlayer() {
  if (state.invuln > 0 || state.mode !== 'play' || state.frozen || state.rewinding) return;
  state.player.hearts -= 1;
  state.invuln = 1.4;
  state.hitFlash = 0.4;
  if (state.player.hearts <= 0) {
    state.mode = 'dead';
    overlay.hidden = false;
    storyLine.textContent = 'The ghostline went dark. Try the rooftops again.';
    $('#btn-play').textContent = 'RETRY';
    hud.hidden = true;
    controls.hidden = true;
  } else {
    const cp = state.history[Math.max(0, state.history.length - 20)] || { x: 100, y: FLOOR_Y - HERO_H };
    state.player.x = cp.x;
    state.player.y = cp.y;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.onGround = true;
  }
  updateHud();
}

function snapOnPlatform(x, platY) {
  const p = state.player;
  if (!p) return;
  p.x = x;
  p.y = platY - p.h;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
  p.heroFootY = platY;
  p.heroHeadY = platY - p.h;
}

function switchPressedBy(entity) {
  const sw = level.floorSwitch;
  const platY = FLOOR_Y;
  const feet = entity.y + entity.h;
  const cx = entity.x + entity.w / 2;
  return feet >= platY - 6 && feet <= platY + 10 && cx >= sw.x - 6 && cx <= sw.x + sw.w + 6;
}

function updateSwitchAndGate() {
  const sw = level.floorSwitch;
  let pressed = switchPressedBy(state.player);
  if (state.ghost?.active) pressed = pressed || switchPressedBy(state.ghost);
  sw.pressed = pressed;
  level.gate.open = pressed || state.testGateForced;
}

function physics(dt) {
  if (state.rewinding) {
    state.rewindT += dt;
    const u = Math.min(1, state.rewindT / REWIND_DURATION);
    const ease = 1 - (1 - u) ** 2;
    const p = state.player;
    p.x = state.rewindFrom.x + (state.rewindTo.x - state.rewindFrom.x) * ease;
    p.y = state.rewindFrom.y + (state.rewindTo.y - state.rewindFrom.y) * ease;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.anim = 'idle';
    state.rewindTrail.push({
      x: p.x + p.w / 2,
      y: p.y + p.h * 0.45,
      footY: p.y + p.h,
      heroFrame: p.heroFrame || 'idle',
    });
    if (state.rewindTrail.length > 120) state.rewindTrail.shift();
    if (u >= 1) {
      state.rewinding = false;
      p.x = state.rewindTo.x;
      p.y = state.rewindTo.y;
      state.rewindTrail = [];
    }
    return;
  }

  const p = state.player;
  const timeScale = state.slowActive ? 0.28 : 1;
  const sdt = dt * timeScale * (HARNESS ? 1.08 : 1);
  const wasGround = p.onGround;

  if (state.slowJustReleased) {
    for (const b of state.bullets) {
      if (b.hanging) {
        b.hanging = false;
        b.vx = b.storedVx;
      }
    }
    state.slowJustReleased = false;
  }

  p.onGround = false;
  if (p.coyote > 0) p.coyote -= sdt;
  if (p.jumpBuf > 0) p.jumpBuf -= sdt;

  const intent = p.runIntent;
  if (intent !== 0) {
    p.vx += intent * RUN_ACCEL * sdt;
    p.facing = intent > 0 ? 1 : -1;
  } else if (wasGround) {
    const sign = Math.sign(p.vx);
    const mag = Math.max(0, Math.abs(p.vx) - FRICTION * sdt);
    p.vx = mag * sign;
  }
  p.vx = Math.max(-RUN_MAX, Math.min(RUN_MAX, p.vx));

  if (p.jumpBuf > 0 && (wasGround || p.coyote > 0)) {
    p.vy = JUMP_V;
    p.coyote = 0;
    p.jumpBuf = 0;
    p.airT = 0;
    p.crouchT = 0.08;
    p.landT = 0;
  }

  p.vy += GRAVITY * sdt;
  p.x += p.vx * sdt;
  p.y += p.vy * sdt;

  for (const plat of level.plats) {
    if (p.x + p.w < plat.x || p.x > plat.x + plat.w) continue;
    const feet = p.y + p.h;
    if (feet >= plat.y && feet <= plat.y + plat.h + 18 && p.vy >= 0) {
      p.y = plat.y - p.h;
      p.vy = 0;
      p.onGround = true;
      p.coyote = 0.12;
      if (!wasGround && p.airT > 0.08) p.landT = 0.1;
    }
  }

  const g = level.gate;
  if (!level.gate.open) {
    const block = { x: g.x - 4, y: g.y, w: g.w + 8, h: g.h + 20 };
    const pb = playerBox(p);
    if (rectsOverlap(pb, block) && p.vx > 0) {
      p.x = block.x - p.w - 1;
      p.vx = 0;
    }
  }

  if (p.y > level.killY) {
    p.vy = 0;
    if (!startRewind('fall')) {
      hurtPlayer();
      p.y = FLOOR_Y - p.h;
      p.x = Math.max(80, p.x - 120);
    }
  }

  p.x = Math.max(0, p.x);

  if (p.crouchT > 0) p.crouchT -= sdt;
  if (p.landT > 0) p.landT -= sdt;
  if (!p.onGround) {
    p.anim = p.vy < 0 ? 'jump' : 'fall';
    p.airT += sdt;
  } else if (Math.abs(p.vx) > 30) {
    p.anim = 'run';
    p.airT = 0;
    // Eight frames per stride. Phase follows ground speed so the boots keep pace.
    const stridePx = 156;
    p.runPhase += (Math.abs(p.vx) * sdt * 8) / stridePx;
  } else {
    p.anim = 'idle';
    p.airT = 0;
  }
  if (p.firePose > 0) p.firePose -= sdt;
  p.animT += sdt;
  applyHeroFrame(p);

  if (p.fireCd > 0) p.fireCd -= sdt;
  if (state.invuln > 0) state.invuln -= dt;

  if (!level.recorder.taken) {
    const r = level.recorder;
    if (rectsOverlap(playerBox(p), r)) {
      level.recorder.taken = true;
      p.hasRecorder = true;
      updateHud();
    }
  }

  if (rectsOverlap(playerBox(p), level.lift) && p.hasRecorder && p.onGround) {
    winLevel();
  }

  pushHistory();
  updateSwitchAndGate();
}

function winLevel() {
  if (state.complete) return;
  state.complete = true;
  state.mode = 'win';
  overlay.hidden = false;
  hud.hidden = true;
  controls.hidden = true;
  storyLine.textContent =
    'Recorder delivered. The lift hums awake — GHOSTLINE carries the truth above the sealed sky.';
  $('#btn-play').textContent = 'RUN AGAIN';
}

function updateEnemies(dt) {
  const ts = state.slowActive ? 0.28 : 1;
  const step = dt * ts;
  for (const e of level.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * step;
    if (e.x < e.minX) {
      e.x = e.minX;
      e.vx = Math.abs(e.vx);
    }
    if (e.x + e.w > e.maxX) {
      e.x = e.maxX - e.w;
      e.vx = -Math.abs(e.vx);
    }
    const pb = playerBox(state.player);
    const eb = { x: e.x + 6, y: e.y + 6, w: e.w - 12, h: e.h - 10 };
    if (state.invuln <= 0 && !state.rewinding && rectsOverlap(pb, eb)) {
      if (!startRewind('hit')) hurtPlayer();
    }
  }
}

function hangInFlightBullets() {
  for (const b of state.bullets) {
    if (b.hanging) continue;
    if (b.vx) b.storedVx = b.vx;
    b.hanging = true;
    b.vx = 0;
  }
}

function updateBullets(dt) {
  const ts = state.slowActive ? 0.04 : 1;
  if (state.slowActive) hangInFlightBullets();
  for (const b of state.bullets) {
    if (b.hanging || state.slowActive) {
      b.life -= dt * 0.2;
      continue;
    }
    b.x += b.vx * dt * ts;
    b.life -= dt * ts;
  }
  state.bullets = state.bullets.filter(
    (b) => b.life > 0 && b.x > state.cameraX - 60 && b.x < state.cameraX + LOGIC_W + 60,
  );

  for (const b of state.bullets) {
    if (b.hanging) continue;
    for (const e of level.enemies) {
      if (!e.alive) continue;
      if (rectsOverlap({ x: b.x - 8, y: b.y - 6, w: 16, h: 12 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
        e.hp -= 1;
        b.life = 0;
        if (e.hp <= 0) e.alive = false;
      }
    }
  }
}

function updateRecording(dt) {
  const p = state.player;
  if (state.recHold && !state.rewinding) {
    if (!state.recording) {
      state.recording = true;
      state.recordT = 0;
      state.ghostTape = [];
      btnRec.classList.add('active');
    }
    state.recordT += dt;
    state.ghostTape.push({
      t: state.recordT,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      facing: p.facing,
      anim: p.anim,
      runPhase: p.runPhase,
      heroFrame: p.heroFrame,
    });
    if (state.recordT >= RECORD_MAX) {
      state.recHold = false;
      finishRecording();
    }
  } else if (state.recording && !state.recHold) {
    finishRecording();
  }
}

function finishRecording() {
  state.recording = false;
  btnRec.classList.remove('active');
  if (state.ghostTape.length < 6) {
    state.ghostTape = [];
    state.ghost = null;
    return;
  }
  const duration = state.ghostTape[state.ghostTape.length - 1].t;
  state.ghost = { active: true, t: 0, duration, tape: state.ghostTape.slice() };
  updateHud();
}

function updateGhost(dt) {
  const g = state.ghost;
  if (!g?.active) return;
  g.t += dt;
  if (g.t >= g.duration) {
    g.t = 0;
  }
  const sample = sampleTape(g.tape, g.t);
  if (sample) {
    g.x = sample.x;
    g.y = sample.y;
    g.w = sample.w;
    g.h = sample.h;
    g.facing = sample.facing;
    g.anim = sample.anim;
    g.runPhase = sample.runPhase;
    g.heroFrame = sample.heroFrame;
  }
}

function sampleTape(tape, t) {
  if (!tape?.length) return null;
  for (let i = tape.length - 1; i >= 0; i--) {
    if (tape[i].t <= t) return tape[i];
  }
  return tape[0];
}

function updateSlow(dt) {
  const wasSlow = state.slowActive;
  state.slowActive = state.slowHold;
  if (!wasSlow && state.slowActive) hangInFlightBullets();
  if (wasSlow && !state.slowHold) {
    state.slowJustReleased = true;
  }
}

function updateTimer(dt) {
  if (state.frozen || state.rewinding) return;
  const rate = state.slowActive ? 0.35 : 1;
  state.timeLeft -= dt * rate;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.mode = 'dead';
    overlay.hidden = false;
    storyLine.textContent = 'The line sealed. You ran out of time on the rooftops.';
    $('#btn-play').textContent = 'RETRY';
    hud.hidden = true;
    controls.hidden = true;
  }
  updateHud();
}

function fireBullet() {
  const p = state.player;
  if (!p || p.fireCd > 0 || state.mode !== 'play' || state.rewinding) return;
  p.fireCd = 0.32;
  p.firePose = 0.42;
  const hanging = state.slowActive || state.slowHold;
  // Extended firing hand on hero-fire.png, measured from the sprite center.
  const handReach = 51;
  const handY = p.y + p.h - 71;
  state.bullets.push({
    x: p.x + p.w / 2 + p.facing * handReach,
    y: handY,
    vx: hanging ? 0 : BULLET_SPEED * p.facing,
    storedVx: BULLET_SPEED * p.facing,
    vy: 0,
    life: 1.8,
    hanging,
    variant: nextBulletVariant(),
  });
}

function applyHeroFrame(p) {
  if (p.firePose > 0.18) p.heroFrame = 'fire';
  else if (p.firePose > 0) p.heroFrame = 'fire-recoil';
  else if (p.landT > 0 && p.onGround) p.heroFrame = 'land';
  else if (p.crouchT > 0) p.heroFrame = 'crouch';
  else if (p.anim === 'jump') p.heroFrame = 'jump';
  else if (p.anim === 'fall') p.heroFrame = 'fall';
  else if (p.anim === 'run') {
    p.heroFrame = `run-${Math.floor(p.runPhase) % 8}`;
    p.animFrame = Math.floor(p.runPhase) % 8;
  } else {
    p.heroFrame = Math.floor(p.animT * 1.8) % 2 === 0 ? 'idle' : 'idle-b';
    p.animFrame = 0;
  }
  p.heroFootY = p.y + p.h;
  p.heroHeadY = p.y + 6;
  p.heroStandH = p.h;
}

function drawCharacterWorld(entity, opts = {}) {
  const cx = entity.x + entity.w / 2;
  const footY = entity.y + entity.h;
  ctx.save();
  ctx.translate(cx, 0);
  drawCourier(ctx, footY, opts.facing ?? entity.facing ?? 1, {
    anim: opts.anim ?? entity.anim ?? 'idle',
    heroFrame: opts.heroFrame ?? entity.heroFrame ?? 'idle',
    runPhase: entity.runPhase ?? 0,
    firePose: opts.firePose ?? entity.firePose ?? 0,
    hasRecorder: opts.hasRecorder ?? entity.hasRecorder ?? false,
    ghost: opts.ghost ?? false,
  });
  ctx.restore();
}

function buildRewindTrailScreen(camX) {
  if (state.rewindTrailScreen?.length) return state.rewindTrailScreen;
  if (state.rewindTrail.length < 2) return null;
  return state.rewindTrail.map((pt) => ({
    sx: pt.x - camX,
    sy: pt.y,
    wx: pt.x,
    wy: pt.footY ?? pt.y,
    footY: pt.footY ?? pt.y + HERO_H * 0.5,
    heroFrame: pt.heroFrame || 'idle',
  }));
}

function collectGhostDotSamples(camX) {
  const g = state.ghost;
  if (!g?.active || !g.tape?.length) return [];
  const out = [];
  for (let i = 0; i < 10; i++) {
    const t = Math.max(0, g.t - i * 0.08);
    const s = sampleTape(g.tape, t);
    if (!s) continue;
    out.push({ sx: s.x + s.w / 2 - camX, sy: s.y + s.h * 0.55 });
  }
  return out;
}

function render() {
  const p = state.player;
  const maxCam = Math.max(0, level.worldW - LOGIC_W);
  let camX = 0;
  if (state.cameraOverride != null) {
    camX = state.cameraOverride;
  } else if (state.mode === 'play' || state.mode === 'win' || state.mode === 'dead') {
    camX = Math.min(maxCam, Math.max(0, (p?.x || 0) - LOGIC_W * 0.26));
  }
  state.cameraX = camX;

  ctx.save();
  ctx.clearRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  drawSkyBackdrop(ctx, LOGIC_W, LOGIC_PLAY_H, GROUND_LINE, camX);
  drawCityscape(ctx, GROUND_LINE, camX);

  ctx.save();
  ctx.translate(-camX, 0);

  for (const plat of level.plats) drawPlatformChunk(ctx, plat);
  drawBarGate(ctx, level.gate, FLOOR_Y);
  drawFloorSwitch(ctx, level.floorSwitch, FLOOR_Y);
  drawRecorderProp(ctx, level.recorder);
  drawLiftDoor(ctx, level.lift, FLOOR_Y);

  for (const e of level.enemies) {
    if (e.alive) drawGuardRobot(ctx, e.x, e.y, e.w, e.h);
  }

  drawGhostDots(ctx, collectGhostDotSamples(camX));

  if (state.ghost?.active) {
    drawCharacterWorld(state.ghost, { ghost: true });
  }

  if (p) {
    drawCharacterWorld(p, {
      firePose: p.firePose,
      hasRecorder: p.hasRecorder,
    });
  }

  for (const b of state.bullets) drawBullet(ctx, b);

  ctx.restore();

  const trailScreen = buildRewindTrailScreen(camX);
  drawRewindOverlay(ctx, LOGIC_W, trailScreen, state.rewinding);

  if (state.hitFlash > 0) {
    state.hitFlash -= 0.016;
    ctx.fillStyle = `rgba(255,60,90,${state.hitFlash * 0.35})`;
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  }
  if (state.slowActive) {
    ctx.fillStyle = 'rgba(0, 190, 255, 0.28)';
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
    ctx.fillStyle = 'rgba(210, 248, 255, 0.95)';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('SLOW', 18, 36);
  }

  ctx.restore();
}


let last = 0;
function loop(t) {
  const dt = Math.min(0.033, (t - last) / 1000 || 0);
  last = t;
  if (state.mode === 'play' && !state.frozen) {
    updateRecording(dt);
    updateGhost(dt);
    updateSlow(dt);
    physics(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updateTimer(dt);
  }
  render();
  requestAnimationFrame(loop);
}

function bindInput() {
  const runPad = $('#run-pad');
  let runTouch = null;

  const setRunFromX = (clientX) => {
    if (!state.player) return;
    const rect = runPad.getBoundingClientRect();
    const rel = (clientX - rect.left) / rect.width;
    if (rel < 0.45) state.player.runIntent = -1;
    else if (rel > 0.55) state.player.runIntent = 1;
    else state.player.runIntent = 0;
  };

  runPad.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      runTouch = e.changedTouches[0].identifier;
      setRunFromX(e.changedTouches[0].clientX);
    },
    { passive: false },
  );
  runPad.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === runTouch) setRunFromX(t.clientX);
      }
    },
    { passive: false },
  );
  const endRun = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === runTouch) {
        runTouch = null;
        if (state.player) state.player.runIntent = 0;
      }
    }
  };
  runPad.addEventListener('touchend', endRun);
  runPad.addEventListener('touchcancel', endRun);

  runPad.addEventListener('mousedown', (e) => {
    runTouch = 'mouse';
    setRunFromX(e.clientX);
  });
  window.addEventListener('mousemove', (e) => {
    if (runTouch === 'mouse') setRunFromX(e.clientX);
  });
  window.addEventListener('mouseup', () => {
    if (runTouch === 'mouse') {
      runTouch = null;
      if (state.player) state.player.runIntent = 0;
    }
  });

  $('#btn-jump').addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state.player) state.player.jumpBuf = 0.16;
  });
  $('#btn-jump').addEventListener('click', () => {
    if (state.player) state.player.jumpBuf = 0.16;
  });

  $('#btn-fire').addEventListener('touchstart', (e) => {
    e.preventDefault();
    fireBullet();
  });
  $('#btn-fire').addEventListener('click', () => fireBullet());

  const slowBtn = $('#btn-slow');
  const slowOn = (e) => {
    e.preventDefault();
    state.slowHold = true;
  };
  const slowOff = () => {
    state.slowHold = false;
  };
  slowBtn.addEventListener('touchstart', slowOn, { passive: false });
  slowBtn.addEventListener('touchend', slowOff);
  slowBtn.addEventListener('touchcancel', slowOff);
  slowBtn.addEventListener('mousedown', slowOn);
  slowBtn.addEventListener('mouseup', slowOff);
  slowBtn.addEventListener('mouseleave', slowOff);

  const recOn = (e) => {
    e.preventDefault();
    state.recHold = true;
  };
  const recOff = () => {
    state.recHold = false;
  };
  btnRec.addEventListener('touchstart', recOn, { passive: false });
  btnRec.addEventListener('touchend', recOff);
  btnRec.addEventListener('touchcancel', recOff);
  btnRec.addEventListener('mousedown', recOn);
  btnRec.addEventListener('mouseup', recOff);

  $('#btn-play').addEventListener('click', () => startRun());

  window.addEventListener('keydown', (e) => {
    if (!state.player || state.mode !== 'play') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.player.runIntent = -1;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.player.runIntent = 1;
    if (e.code === 'Space' || e.code === 'ArrowUp') state.player.jumpBuf = 0.16;
    if (e.code === 'KeyJ') fireBullet();
    if (e.code === 'KeyK') state.slowHold = true;
    if (e.code === 'KeyR') state.recHold = true;
  });
  window.addEventListener('keyup', (e) => {
    if (!state.player) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.player.runIntent = 0;
    }
    if (e.code === 'KeyK') state.slowHold = false;
    if (e.code === 'KeyR') state.recHold = false;
  });
}

function heroRegionHash() {
  const p = state.player;
  if (!p || !canvas.width) return 0;
  const scale = canvas.width / LOGIC_W;
  const x = Math.max(0, Math.floor((p.x + p.w / 2 - 70 - state.cameraX) * scale));
  const y = Math.max(0, Math.floor((p.y - 8) * scale));
  const w = Math.min(canvas.width - x, Math.ceil(140 * scale));
  const h = Math.min(canvas.height - y, Math.ceil((p.h + 20) * scale));
  if (w <= 0 || h <= 0) return 0;
  const data = ctx.getImageData(x, y, w, h).data;
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 12) {
    hash ^= data[i] + data[i + 1] * 3 + data[i + 2] * 7;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

window.__GHOSTLINE_RUNNER__ = {
  getState: () => ({
    mode: state.mode,
    hearts: state.player?.hearts,
    x: state.player?.x,
    y: state.player?.y,
    h: state.player?.h,
    hasRecorder: state.player?.hasRecorder,
    complete: state.complete,
    slowActive: state.slowActive,
    bullets: state.bullets.length,
    hangingBullets: state.bullets.filter((b) => b.hanging).length,
    bulletPositions: state.bullets.map((b) => ({ x: b.x, vx: b.vx, hanging: b.hanging })),
    timeScale: state.slowActive ? 0.28 : 1,
    timeLeft: state.timeLeft,
    frozen: state.frozen,
    anim: state.player?.anim,
    animFrame: state.player?.animFrame,
    heroFrame: state.player?.heroFrame,
    heroHash: heroRegionHash(),
    cameraX: state.cameraX,
    playH: LOGIC_PLAY_H,
    heroH: HERO_H,
    heroStandH: state.player?.heroStandH || 0,
    heroHeadY: state.player?.heroHeadY || 0,
    heroFootY: state.player?.heroFootY || 0,
    onGround: !!state.player?.onGround,
    springs: 0,
    jumpReach: jumpReachPx(),
    gateOpen: level.gate.open,
    switchPressed: level.floorSwitch.pressed,
    ghostActive: !!state.ghost?.active,
    rewinding: state.rewinding,
    rewindsLeft: state.rewindsLeft,
    rewindAfterimages: getRewindAfterimages(),
    firePose: state.player?.firePose ?? 0,
    plats: level.plats.map((plat) => ({ x: plat.x, y: plat.y, w: plat.w })),
    gaps: level.plats.slice(0, -1).map((plat, i) => {
      const next = level.plats[i + 1];
      return next.x - (plat.x + plat.w);
    }),
    assetsReady,
  }),
  harnessStart() {
    state.mode = 'play';
    state.frozen = false;
    state.invuln = 0;
    state.complete = false;
    state.rewinding = false;
    state.rewindsLeft = REWIND_USES;
    state.history = [];
    state.testGateForced = false;
    state.cameraOverride = null;
    state.rewindTrailScreen = null;
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player = makePlayer();
    resetLevelEntities();
    state.bullets = [];
    state.ghost = null;
    updateHud();
  },
  harnessFreeze(on = true) {
    state.frozen = on;
    if (state.player) {
      state.player.runIntent = 0;
      state.player.vx = 0;
      state.player.vy = 0;
    }
  },
  harnessPose(pose) {
    if (!state.player) return;
    state.mode = 'play';
    state.frozen = true;
    state.slowHold = false;
    state.slowActive = false;
    state.slowJustReleased = false;
    state.rewinding = false;
    state.rewindTrail = [];
    state.rewindTrailScreen = null;
    state.cameraOverride = null;
    state.player.firePose = 0;
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player.hearts = 3;
    state.timeLeft = 60;
    state.invuln = 99;
    state.bullets = [];
    state.ghost = null;
    level.gate.open = false;
    level.floorSwitch.pressed = false;
    resetLevelEntities();

    const cfg = level.poses[pose] || level.poses.opening;

    if (cfg.slowDemo) {
      state.frozen = true;
      state.cameraOverride = 0;
      snapOnPlatform(cfg.x, cfg.platY);
      state.player.facing = 1;
      state.player.firePose = 0.65;
      state.player.anim = 'fire';
      state.slowActive = true;
      state.slowHold = true;
      objectiveEl.textContent = 'Slow time, then release';
      const bx = cfg.x + 95;
      state.bullets = [
        {
          x: bx,
          y: cfg.platY - 72,
          vx: 0,
          storedVx: BULLET_SPEED,
          vy: 0,
          life: 9,
          hanging: true,
          variant: 0,
        },
        {
          x: bx + 58,
          y: cfg.platY - 66,
          vx: 0,
          storedVx: BULLET_SPEED,
          vy: 0,
          life: 9,
          hanging: true,
          variant: 1,
        },
        {
          x: bx + 118,
          y: cfg.platY - 70,
          vx: 0,
          storedVx: BULLET_SPEED,
          vy: 0,
          life: 9,
          hanging: true,
          variant: 2,
        },
      ];
      level.enemies[0].x = 718;
      level.enemies[0].y = cfg.platY - 68;
      level.enemies[0].alive = true;
      return;
    }

    if (cfg.ghostDemo) {
      state.cameraOverride = 1585;
      snapOnPlatform(2060, FLOOR_Y);
      state.player.facing = 1;
      state.player.anim = 'run';
      state.player.runPhase = 0.5;
      level.floorSwitch.pressed = true;
      level.gate.open = true;
      const sw = level.floorSwitch;
      state.ghost = {
        active: true,
        t: 0,
        duration: 1,
        x: sw.x + sw.w / 2 - HERO_W / 2,
        y: FLOOR_Y - HERO_H,
        w: HERO_W,
        h: HERO_H,
        facing: 1,
        anim: 'idle',
        runPhase: 0,
        tape: [],
      };
      objectiveEl.textContent = 'Ghost holds the switch';
      return;
    }

    if (cfg.rewindDemo) {
      state.cameraOverride = 0;
      state.player.x = 372;
      state.player.y = FLOOR_Y - HERO_H - 52;
      state.player.vx = 0;
      state.player.vy = 0;
      state.player.onGround = false;
      state.player.anim = 'fall';
      state.player.facing = 1;
      applyHeroFrame(state.player);
      state.rewinding = true;
      state.rewindTrailScreen = [
        { sx: 388, sy: 262, footY: FLOOR_Y - 54, air: true, heroFrame: 'fall' },
        { sx: 352, sy: 242, footY: FLOOR_Y - 38, air: true, heroFrame: 'fall' },
        { sx: 316, sy: 226, footY: FLOOR_Y - 22, air: true, heroFrame: 'jump' },
        { sx: 278, sy: 214, footY: FLOOR_Y - 8, air: true, heroFrame: 'jump' },
        { sx: 238, sy: 206, footY: FLOOR_Y, air: false, heroFrame: 'run-2' },
        { sx: 228, sy: 206, footY: FLOOR_Y, air: false, heroFrame: 'idle' },
      ];
      objectiveEl.textContent = 'Rewinding';
      return;
    }

    snapOnPlatform(cfg.x, cfg.platY);
    state.player.anim = cfg.anim || 'idle';
    state.player.facing = 1;
    state.player.hasRecorder = !!cfg.hasRecorder;
    level.recorder.taken = !!cfg.hasRecorder;
    applyHeroFrame(state.player);
    updateHud();
  },
  harnessClearEnemies() {
    level.enemies.forEach((e) => {
      e.x = -500;
      e.alive = false;
    });
  },
  harnessStand(x, platY) {
    if (!state.player) return;
    state.mode = 'play';
    state.frozen = false;
    state.invuln = 2.5;
    state.rewinding = false;
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player.hearts = 3;
    state.player.vx = 0;
    state.player.runIntent = 0;
    snapOnPlatform(x, platY);
    if (HARNESS && x >= 1680) {
      state.testGateForced = true;
      level.gate.open = true;
    } else {
      state.testGateForced = false;
    }
  },
  harnessRunFrame(index) {
    if (!state.player) return;
    state.player.anim = 'run';
    state.player.runPhase = index;
    state.player.onGround = true;
    applyHeroFrame(state.player);
  },
  harnessTriggerFall() {
    if (!state.player) return;
    const p = state.player;
    state.history = [];
    for (let i = 0; i < 40; i++) {
      state.history.push({
        x: p.x - i * 4,
        y: FLOOR_Y - HERO_H,
        vx: 0,
        vy: 0,
        hearts: p.hearts,
      });
    }
    p.y = level.killY + 10;
    p.vy = 0;
    state.frozen = false;
    if (!startRewind('fall')) hurtPlayer();
  },
  harnessGhostOnSwitch() {
    level.floorSwitch.pressed = true;
    level.gate.open = true;
    const sw = level.floorSwitch;
    state.ghost = {
      active: true,
      x: sw.x + sw.w / 2 - HERO_W / 2,
      y: FLOOR_Y - HERO_H,
      w: HERO_W,
      h: HERO_H,
      facing: 1,
      anim: 'idle',
    };
  },
  fireBullet,
  harnessSlowFire(count = 3) {
    state.slowHold = true;
    state.slowActive = true;
    if (state.player) state.player.fireCd = 0;
    for (let i = 0; i < count; i++) {
      if (state.player) state.player.fireCd = 0;
      fireBullet();
    }
  },
};

function init() {
  resize();
  window.addEventListener('resize', resize);
  bindInput();
  state.player = makePlayer();
  loadArtAssets()
    .then((loaded) => {
      setArtAssets(loaded);
      assetsReady = true;
    })
    .catch((err) => {
      console.error('GHOSTLINE art load failed', err);
      assetsReady = true;
    });
  requestAnimationFrame(loop);
}

init();