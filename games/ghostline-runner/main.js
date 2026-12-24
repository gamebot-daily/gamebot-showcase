/**
 * GHOSTLINE — Level 1 (vector canvas, flat cartoon style)
 */
const LOGIC_W = 844;
const LOGIC_PLAY_H = 316;
const HERO_H = 105;
const HERO_W = 48;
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

const assetsReady = true;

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
      x: 720,
      y: g - 72,
      w: 52,
      h: 72,
      minX: 680,
      maxX: 860,
      vx: 55,
      hp: 2,
      alive: true,
    },
  ];

  const floorSwitch = {
    x: 1760,
    y: g - 8,
    w: 44,
    h: 20,
    pressed: false,
  };

  const gate = {
    x: 1935,
    y: g - 118,
    w: 22,
    h: 118,
    baseY: g - 118,
    openY: g - 200,
    open: false,
  };

  const recorder = { x: 3180, y: g - 44, w: 40, h: 36, taken: false };
  const lift = { x: 3820, y: g - 120, w: 72, h: 120 };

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
    e.x = 720;
    e.y = FLOOR_Y - 72;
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
  state.rewindTrail = [{ x: state.player.x, y: state.player.y }];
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
  const feet = entity.y + entity.h;
  const cx = entity.x + entity.w / 2;
  return (
    feet >= sw.y - 4 &&
    feet <= sw.y + sw.h + 8 &&
    cx >= sw.x - 8 &&
    cx <= sw.x + sw.w + 8
  );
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
    state.rewindTrail.push({ x: p.x + p.w / 2, y: p.y + p.h * 0.5 });
    if (state.rewindTrail.length > 24) state.rewindTrail.shift();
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

  if (!p.onGround) {
    p.anim = p.vy < 0 ? 'jump' : 'fall';
    p.airT += sdt;
  } else if (Math.abs(p.vx) > 30) {
    p.anim = 'run';
    p.airT = 0;
    p.runPhase += sdt * 9;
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

function updateBullets(dt) {
  const ts = state.slowActive ? 0.28 : 1;
  for (const b of state.bullets) {
    if (b.hanging) continue;
    b.x += b.vx * dt * (b.vx !== 0 ? 1 : 0);
    b.life -= dt;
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
  p.firePose = 0.22;
  const hanging = state.slowActive || state.slowHold;
  state.bullets.push({
    x: p.x + (p.facing > 0 ? p.w - 4 : -8),
    y: p.y + p.h * 0.42,
    vx: hanging ? 0 : BULLET_SPEED * p.facing,
    storedVx: BULLET_SPEED * p.facing,
    vy: 0,
    life: 1.8,
    hanging,
  });
}

function applyHeroFrame(p) {
  if (p.firePose > 0) p.heroFrame = 'fire';
  else if (p.anim === 'jump') p.heroFrame = 'jump';
  else if (p.anim === 'fall') p.heroFrame = 'fall';
  else if (p.anim === 'run') {
    p.heroFrame = `run-${Math.floor(p.runPhase) % 4}`;
    p.animFrame = Math.floor(p.runPhase) % 4;
  } else {
    p.heroFrame = 'idle';
    p.animFrame = 0;
  }
  p.heroFootY = p.y + p.h;
  p.heroHeadY = p.y + 6;
  p.heroStandH = p.h;
}

// ——— Drawing (vector, flat cartoon) ———

function drawSky(camX) {
  const grd = ctx.createLinearGradient(0, 0, 0, LOGIC_PLAY_H);
  grd.addColorStop(0, '#1a2a44');
  grd.addColorStop(1, '#243552');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);

  ctx.fillStyle = 'rgba(180, 200, 220, 0.25)';
  const moonX = LOGIC_W - 80 + camX * 0.02;
  ctx.beginPath();
  ctx.arc(moonX, 52, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(140, 160, 180, 0.2)';
  ctx.beginPath();
  ctx.arc(moonX - 10, 46, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(moonX + 12, 58, 5, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const cx = ((i * 220 - camX * 0.08) % (LOGIC_W + 200)) - 100;
    ctx.fillStyle = 'rgba(100, 130, 170, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, 70 + (i % 2) * 12, 48, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCityscape(camX) {
  const bases = [40, 120, 200, 320, 450, 580, 680, 760];
  const heights = [90, 130, 100, 150, 110, 140, 95, 120];
  ctx.fillStyle = '#152238';
  for (let i = 0; i < bases.length; i++) {
    const bx = bases[i] - (camX * 0.15) % 900;
    const h = heights[i];
    ctx.fillRect(bx, GROUND_LINE - h, 55 + (i % 3) * 20, h);
  }
  ctx.fillStyle = '#1c2d48';
  for (let i = 0; i < 6; i++) {
    const bx = 80 + i * 130 - (camX * 0.22) % 780;
    const h = 70 + (i % 4) * 25;
    ctx.fillRect(bx, GROUND_LINE - h - 20, 40, h);
  }
}

function drawPlatform(plat) {
  const y = plat.y;
  ctx.fillStyle = '#2d3436';
  ctx.fillRect(plat.x, y, plat.w, plat.h);
  ctx.fillStyle = '#3d4548';
  ctx.fillRect(plat.x, y, plat.w, 8);
  ctx.strokeStyle = '#00d2ff';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#00d2ff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(plat.x, y);
  ctx.lineTo(plat.x + plat.w, y);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plat.x, y);
  ctx.lineTo(plat.x, y + plat.h);
  ctx.moveTo(plat.x + plat.w, y);
  ctx.lineTo(plat.x + plat.w, y + plat.h);
  ctx.stroke();
}

function drawSwitch(sw) {
  const depressed = sw.pressed ? 6 : 0;
  ctx.fillStyle = '#4a5568';
  ctx.beginPath();
  ctx.ellipse(sw.x + sw.w / 2, sw.y + sw.h / 2 + depressed, sw.w / 2, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sw.pressed ? '#00d2ff' : '#6b7280';
  ctx.beginPath();
  ctx.ellipse(sw.x + sw.w / 2, sw.y - depressed, sw.w / 2 - 4, 12, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGate(gate) {
  const liftAmt = gate.open ? gate.openY - gate.baseY : 0;
  const y = gate.baseY + liftAmt;
  ctx.fillStyle = '#374151';
  ctx.fillRect(gate.x, y, gate.w, gate.h + liftAmt * -0.3);
  ctx.strokeStyle = '#00d2ff';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const bx = gate.x + 4 + i * 6;
    ctx.strokeRect(bx, y + 8, 4, gate.h - 16);
  }
}

function drawLift(lift) {
  const { x, y, w, h } = lift;
  ctx.fillStyle = '#2d3436';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#00d2ff';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#00d2ff';
  ctx.shadowBlur = 12;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.shadowBlur = 0;
  const grd = ctx.createLinearGradient(x, y + h, x, y);
  grd.addColorStop(0, 'rgba(0,210,255,0.5)');
  grd.addColorStop(1, 'transparent');
  ctx.fillStyle = grd;
  ctx.fillRect(x + 10, y + 20, w - 20, h - 30);
}

function drawRecorder(r) {
  if (r.taken) return;
  ctx.fillStyle = '#ff7f50';
  ctx.shadowColor = '#ff7f50';
  ctx.shadowBlur = 10;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffb08a';
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x + 4, r.y + 6, r.w - 8, r.h - 12);
  ctx.fillStyle = '#ffcc99';
  ctx.fillRect(r.x + r.w / 2 - 6, r.y - 4, 12, 6);
}

function drawCourier(ent, opts = {}) {
  const { x, y, w, h, facing, anim, runPhase, firePose, ghost } = opts;
  const flip = facing < 0;
  ctx.save();
  if (ghost) {
    ctx.globalAlpha = 0.45;
  }
  const cx = x + w / 2;
  const footY = y + h;
  ctx.translate(cx, 0);
  if (flip) ctx.scale(-1, 1);

  const bodyW = w * 0.85;
  const bodyH = h * 0.55;
  const bodyY = footY - bodyH - 18;

  ctx.fillStyle = ghost ? '#00d2ff' : '#3d4548';
  ctx.strokeStyle = ghost ? '#aaf6ff' : '#1a1f24';
  ctx.lineWidth = 2;
  roundRect(-bodyW / 2, bodyY, bodyW, bodyH, 6);
  ctx.fill();
  ctx.stroke();

  const legOff = anim === 'run' ? Math.sin((runPhase || 0) * Math.PI) * 8 : 0;
  ctx.fillStyle = ghost ? '#00b8d4' : '#2d3436';
  ctx.fillRect(-bodyW / 2 + 4, footY - 22, 12, 22 + (legOff > 0 ? legOff * 0.3 : 0));
  ctx.fillRect(bodyW / 2 - 16, footY - 22, 12, 22 + (legOff < 0 ? -legOff * 0.3 : 0));

  const helmY = bodyY - 28;
  ctx.fillStyle = ghost ? '#00d2ff' : '#454f58';
  ctx.beginPath();
  ctx.roundRect(-w * 0.38, helmY, w * 0.76, 30, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#00d2ff';
  ctx.shadowColor = '#00d2ff';
  ctx.shadowBlur = ghost ? 14 : 8;
  ctx.fillRect(-w * 0.28, helmY + 10, w * 0.56, 8);
  ctx.shadowBlur = 0;

  if (firePose > 0) {
    ctx.strokeStyle = '#5a6570';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyW / 2 - 4, bodyY + 14);
    ctx.lineTo(bodyW / 2 + 22, bodyY + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-bodyW / 2 + 4, bodyY + 14);
    ctx.lineTo(-bodyW / 2 - 18, bodyY + 10);
    ctx.stroke();
  }

  ctx.fillStyle = ghost ? 'rgba(0,210,255,0.6)' : '#00d2ff';
  ctx.fillRect(-bodyW / 2 + 8, bodyY + 10, 8, 8);
  ctx.fillRect(bodyW / 2 - 16, bodyY + 8, 8, 8);

  if (opts.hasRecorder) {
    ctx.fillStyle = '#ff7f50';
    ctx.shadowColor = '#ff7f50';
    ctx.shadowBlur = 8;
    ctx.fillRect(bodyW / 2 + 2, bodyY + 18, 22, 16);
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

if (!ctx.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    roundRect(x, y, w, h, r);
  };
}

function drawGuard(e) {
  if (!e.alive) return;
  const { x, y, w, h } = e;
  ctx.fillStyle = '#3d4548';
  ctx.strokeStyle = '#1a1f24';
  ctx.lineWidth = 2;
  roundRect(x + 4, y + 12, w - 8, h - 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2d3436';
  ctx.fillRect(x + 10, y + h - 18, 14, 18);
  ctx.fillRect(x + w - 24, y + h - 18, 14, 18);
  ctx.fillStyle = '#ff2233';
  ctx.shadowColor = '#ff2233';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.38, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawBullets() {
  for (const b of state.bullets) {
    ctx.fillStyle = '#00d2ff';
    ctx.shadowColor = '#00d2ff';
    ctx.shadowBlur = b.hanging ? 14 : 6;
    ctx.beginPath();
  ctx.ellipse(b.x, b.y, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function drawRewindFx() {
  if (!state.rewinding && state.rewindTrail.length < 2) return;
  ctx.strokeStyle = 'rgba(255, 140, 50, 0.85)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < state.rewindTrail.length; i++) {
    const pt = state.rewindTrail[i];
    const wx = pt.x - state.cameraX;
    if (i === 0) ctx.moveTo(wx, pt.y);
    else ctx.lineTo(wx, pt.y);
  }
  ctx.stroke();
  for (let i = 0; i < state.rewindTrail.length; i += 3) {
    const pt = state.rewindTrail[i];
    ctx.globalAlpha = 0.35;
    drawCourier(0, {
      x: pt.x - state.cameraX - HERO_W / 2,
      y: pt.y - HERO_H / 2,
      w: HERO_W,
      h: HERO_H,
      facing: 1,
      anim: 'idle',
      ghost: false,
    });
    ctx.fillStyle = 'rgba(255, 140, 50, 0.4)';
    ctx.globalAlpha = 0.5;
  }
  ctx.globalAlpha = 1;
  if (state.rewinding) {
    ctx.fillStyle = '#ff8c32';
    ctx.fillRect(LOGIC_W / 2 - 18, 12, 36, 36);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('⏪', LOGIC_W / 2 - 10, 36);
  }
}

function drawGhostTrail() {
  const g = state.ghost;
  if (!g?.active) return;
  ctx.fillStyle = 'rgba(0, 210, 255, 0.35)';
  for (let i = 0; i < 8; i++) {
    const t = Math.max(0, g.t - i * 0.08);
    const s = sampleTape(g.tape, t);
    if (!s) continue;
    ctx.beginPath();
    ctx.arc(s.x + s.w / 2 - state.cameraX, s.y + s.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function render() {
  const p = state.player;
  const maxCam = Math.max(0, level.worldW - LOGIC_W);
  const camX =
    state.mode === 'play' || state.mode === 'win' || state.mode === 'dead'
      ? Math.min(maxCam, Math.max(0, (p?.x || 0) - LOGIC_W * 0.26))
      : 0;
  state.cameraX = camX;

  ctx.save();
  ctx.clearRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  drawSky(camX);
  drawCityscape(camX);

  ctx.save();
  ctx.translate(-camX, 0);

  for (const plat of level.plats) drawPlatform(plat);
  drawSwitch(level.floorSwitch);
  drawGate(level.gate);
  drawRecorder(level.recorder);
  drawLift(level.lift);

  for (const e of level.enemies) drawGuard(e);

  drawGhostTrail();
  if (state.ghost?.active) {
    drawCourier(0, {
      x: state.ghost.x,
      y: state.ghost.y,
      w: state.ghost.w,
      h: state.ghost.h,
      facing: state.ghost.facing,
      anim: state.ghost.anim,
      runPhase: state.ghost.runPhase,
      ghost: true,
    });
  }

  if (p) {
    drawCourier(0, {
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      facing: p.facing,
      anim: p.anim,
      runPhase: p.runPhase,
      firePose: p.firePose,
      hasRecorder: p.hasRecorder,
    });
  }

  drawBullets();
  drawRewindFx();

  ctx.restore();

  if (state.hitFlash > 0) {
    state.hitFlash -= 0.016;
    ctx.fillStyle = `rgba(255,60,90,${state.hitFlash * 0.35})`;
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  }
  if (state.slowActive) {
    ctx.fillStyle = 'rgba(0, 180, 220, 0.1)';
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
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
    bulletPositions: state.bullets.map((b) => ({ x: b.x, hanging: b.hanging })),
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
    state.rewinding = false;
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
      snapOnPlatform(cfg.x, cfg.platY);
      state.player.facing = 1;
      state.player.firePose = 0.5;
      state.player.anim = 'fire';
      state.slowActive = true;
      state.slowHold = true;
      const bx = cfg.x + 80;
      state.bullets = [
        { x: bx, y: cfg.platY - 60, vx: 0, storedVx: BULLET_SPEED, vy: 0, life: 9, hanging: true },
        { x: bx + 50, y: cfg.platY - 58, vx: 0, storedVx: BULLET_SPEED, vy: 0, life: 9, hanging: true },
        { x: bx + 100, y: cfg.platY - 56, vx: 0, storedVx: BULLET_SPEED, vy: 0, life: 9, hanging: true },
      ];
      level.enemies[0].x = 720;
      level.enemies[0].alive = true;
      return;
    }

    if (cfg.ghostDemo) {
      snapOnPlatform(2100, FLOOR_Y);
      state.player.facing = 1;
      state.player.anim = 'run';
      level.floorSwitch.pressed = true;
      level.gate.open = true;
      state.ghost = {
        active: true,
        t: 0,
        duration: 1,
        x: level.floorSwitch.x - 20,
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

    state.frozen = true;

    if (cfg.rewindDemo) {
      snapOnPlatform(600, FLOOR_Y);
      state.rewinding = true;
      state.rewindT = 0.4;
      state.rewindFrom = { x: 650, y: FLOOR_Y + 40, vx: 0, vy: 0 };
      state.rewindTo = { x: 580, y: FLOOR_Y - HERO_H, vx: 0, vy: 0 };
      state.rewindTrail = [
        { x: 640, y: FLOOR_Y - 20 },
        { x: 620, y: FLOOR_Y - 50 },
        { x: 600, y: FLOOR_Y - 70 },
      ];
      state.player.x = 620;
      state.player.y = FLOOR_Y - 50;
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
    state.ghost = {
      active: true,
      x: level.floorSwitch.x - 14,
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
  requestAnimationFrame(loop);
}

init();