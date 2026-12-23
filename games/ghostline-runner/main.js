/**
 * GHOSTLINE — Pad Run (2D side-scroller prototype)
 */
const LOGIC_W = 844;
const LOGIC_PLAY_H = 312;
const CONTROL_H = 78;
const HERO_H = 72;
const PLAT_H = 34;
const FLOOR_Y = 268;

const GRAVITY = 2050;
const RUN_ACCEL = 2300;
const RUN_MAX = 330;
const FRICTION = 1750;
const JUMP_V = -610;
const SPRING_V = -880;
const BULLET_SPEED = 500;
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
const collectEl = $('#collect-count');
const objectiveEl = $('#objective-text');
const slowFillEl = $('#slow-fill');
const storyLine = $('#story-line');

const ASSETS = {
  'hero-idle': 'assets/sprites/hero-idle.png',
  'hero-run': 'assets/sprites/hero-run.png',
  'hero-jump': 'assets/sprites/hero-jump.png',
  'hero-fire': 'assets/sprites/hero-fire.png',
  saw: 'assets/sprites/saw.png',
  spikes: 'assets/sprites/spikes.png',
  spring: 'assets/sprites/spring.png',
  'recorder-case': 'assets/sprites/recorder-case.png',
  'collectible-hex': 'assets/sprites/collectible-hex.png',
  'lift-door': 'assets/sprites/lift-door.png',
  'parallax-far': 'assets/parallax-far.jpg',
  'parallax-mid': 'assets/parallax-mid.jpg',
};

const images = {};
let assetsReady = false;

function loadImage(key, src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      images[key] = img;
      resolve();
    };
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

async function loadAssets() {
  await Promise.all(Object.entries(ASSETS).map(([k, v]) => loadImage(k, v)));
  assetsReady = true;
}

function buildLevel() {
  const plats = [];
  const addPlat = (x, y, w) => plats.push({ x, y, w, h: PLAT_H });
  const spikes = [];
  const saws = [];
  const springs = [];
  const collectibles = [];
  const enemies = [];
  const groundY = FLOOR_Y;

  addPlat(0, groundY, 900);
  addPlat(1080, groundY, 520);
  spikes.push({ x: 920, y: groundY + 6, w: 140, h: 32 });
  addPlat(1680, groundY, 380);
  springs.push({ x: 1918, y: groundY - 32, w: 88, h: 32 });
  addPlat(2100, groundY - 96, 300);
  addPlat(2480, groundY, 640);

  enemies.push({
    id: 'g1',
    x: 2680,
    y: groundY - 92,
    w: 70,
    h: 92,
    type: 'patrol',
    minX: 2520,
    maxX: 2920,
    hp: 2,
    vx: 75,
    alive: true,
  });

  const step = 44;
  addPlat(3220, groundY, 400);
  addPlat(3380, groundY - step, 280);
  addPlat(3580, groundY - step * 2, 260);
  addPlat(3780, groundY - step * 3, 260);
  addPlat(3980, groundY - step * 4, 300);
  saws.push({ x: 3460, y: groundY - 36, r: 30, moveY: 40, t: 0 });
  spikes.push({ x: 3280, y: groundY + 6, w: 120, h: 32 });

  addPlat(4320, groundY - step * 4, 520);
  addPlat(4720, groundY - step * 3, 400);
  addPlat(5080, groundY - step * 2, 360);
  addPlat(5400, groundY - step, 300);
  addPlat(5680, groundY, 500);

  const topY = groundY - step * 4;
  const recorder = { x: 4510, y: topY - 40, w: 44, h: 40, taken: false };

  collectibles.push(
    { x: 420, y: groundY - 52, taken: false },
    { x: 1240, y: groundY - 56, taken: false },
    { x: 2180, y: groundY - 132, taken: false },
    { x: 3620, y: groundY - 158, taken: false },
    { x: 4020, y: groundY - 268, taken: false },
    { x: 5200, y: groundY - 168, taken: false },
    { x: 6100, y: groundY - 56, taken: false },
  );

  addPlat(6280, groundY, 800);
  enemies.push({
    id: 'g2',
    x: 6680,
    y: groundY - 160,
    w: 72,
    h: 94,
    type: 'shooter',
    minX: 6520,
    maxX: 6920,
    hp: 3,
    vx: 50,
    shootCd: 0,
    alive: true,
  });
  saws.push({ x: 6420, y: groundY - 50, r: 28, moveY: 36, t: 1.1 });

  addPlat(7180, groundY, 420);
  addPlat(7520, groundY - 88, 360);
  addPlat(7820, groundY, 1400);

  const lift = { x: 8620, y: groundY - 154, w: 110, h: 154 };

  return {
    plats,
    spikes,
    saws,
    springs,
    collectibles,
    enemies,
    recorder,
    lift,
    killY: LOGIC_PLAY_H + 60,
    worldW: 9200,
  };
}

const level = buildLevel();

const state = {
  mode: 'title',
  timeLeft: 120,
  slowMeter: 1,
  slowHold: false,
  slowActive: false,
  frozen: false,
  cameraX: 0,
  collect: 0,
  player: null,
  bullets: [],
  eBullets: [],
  hitFlash: 0,
  invuln: 0,
  complete: false,
  checkpoint: { x: 120, y: FLOOR_Y - HERO_H },
};

function heroWidthForSprite(key) {
  const img = images[key];
  if (!img) return HERO_H * 0.72;
  return (img.width / img.height) * HERO_H;
}

function makePlayer() {
  const w = heroWidthForSprite('hero-idle');
  return {
    x: 140,
    y: FLOOR_Y - HERO_H,
    w,
    h: HERO_H,
    vx: 0,
    vy: 0,
    onGround: false,
    facing: 1,
    anim: 'idle',
    animT: 0,
    hearts: 3,
    hasRecorder: false,
    fireCd: 0,
    runIntent: 0,
    coyote: 0,
    jumpBuf: 0,
  };
}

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
  collectEl.textContent = String(state.collect);
  slowFillEl.style.transform = `scaleX(${state.slowMeter})`;
  objectiveEl.textContent = state.player.hasRecorder ? 'Carry recorder to lift' : 'Find flight recorder';
}

function startRun() {
  state.mode = 'play';
  state.timeLeft = 120;
  state.slowMeter = 1;
  state.collect = 0;
  state.bullets = [];
  state.eBullets = [];
  state.complete = false;
  state.frozen = false;
  state.player = makePlayer();
  state.checkpoint = { x: state.player.x, y: state.player.y };
  level.recorder.taken = false;
  level.collectibles.forEach((c) => {
    c.taken = false;
  });
  level.enemies.forEach((e) => {
    e.alive = true;
    e.hp = e.type === 'shooter' ? 3 : 2;
  });
  overlay.hidden = true;
  hud.hidden = false;
  controls.hidden = false;
  storyLine.textContent =
    'Lockdown sealed the spire—carry the flight recorder to the cyan lift before the pads seal.';
  updateHud();
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function playerBox(p) {
  return { x: p.x + 10, y: p.y + 6, w: p.w - 20, h: p.h - 10 };
}

function respawn() {
  const p = state.player;
  p.x = state.checkpoint.x;
  p.y = state.checkpoint.y;
  p.vx = 0;
  p.vy = 0;
  state.invuln = 1.2;
  state.hitFlash = 0.35;
}

function hurtPlayer() {
  if (state.invuln > 0 || state.mode !== 'play' || state.frozen) return;
  state.player.hearts -= 1;
  state.invuln = 1.4;
  state.hitFlash = 0.4;
  if (state.player.hearts <= 0) {
    state.mode = 'dead';
    overlay.hidden = false;
    storyLine.textContent = 'Runner offline. The pads are almost sealed—try again.';
    $('#btn-play').textContent = 'RETRY';
    hud.hidden = true;
    controls.hidden = true;
  } else {
    respawn();
  }
  updateHud();
}

function setCheckpoint() {
  const p = state.player;
  if (p.y < level.killY - 40) {
    state.checkpoint = { x: p.x, y: p.y };
  }
}

function snapOnPlatform(x, y) {
  const p = state.player;
  if (!p) return;
  let best = null;
  let bestDy = Infinity;
  for (const plat of level.plats) {
    if (x + p.w < plat.x || x > plat.x + plat.w) continue;
    const standY = plat.y - p.h;
    const dy = Math.abs(y - standY);
    if (dy < bestDy && y <= standY + 40) {
      bestDy = dy;
      best = standY;
    }
  }
  p.x = x;
  p.y = best ?? y;
  p.vx = 0;
  p.vy = 0;
  p.onGround = best != null;
}

function physics(dt) {
  const p = state.player;
  const timeScale = state.slowActive ? 0.32 : 1;
  const sdt = dt * timeScale * (HARNESS ? 1.12 : 1);

  p.onGround = false;
  if (p.coyote > 0) p.coyote -= sdt;
  if (p.jumpBuf > 0) p.jumpBuf -= sdt;

  const intent = p.runIntent;
  if (intent !== 0) {
    p.vx += intent * RUN_ACCEL * sdt;
    p.facing = intent > 0 ? 1 : -1;
  } else if (p.onGround) {
    const sign = Math.sign(p.vx);
    const mag = Math.max(0, Math.abs(p.vx) - FRICTION * sdt);
    p.vx = mag * sign;
  }
  p.vx = Math.max(-RUN_MAX, Math.min(RUN_MAX, p.vx));

  const sk = p.anim === 'jump' ? 'hero-jump' : 'hero-idle';
  p.w = heroWidthForSprite(sk);

  if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
    p.vy = JUMP_V;
    p.onGround = false;
    p.coyote = 0;
    p.jumpBuf = 0;
  }

  p.vy += GRAVITY * sdt;
  p.x += p.vx * sdt;
  p.y += p.vy * sdt;

  for (const plat of level.plats) {
    if (p.x + p.w < plat.x || p.x > plat.x + plat.w) continue;
    const b = playerBox(p);
    if (b.y + b.h >= plat.y && b.y + b.h <= plat.y + plat.h + 18 && p.vy >= 0) {
      p.y = plat.y - p.h;
      p.vy = 0;
      p.onGround = true;
      p.coyote = 0.12;
    }
  }

  for (const spr of level.springs) {
    const b = playerBox(p);
    if (rectsOverlap(b, { x: spr.x, y: spr.y, w: spr.w, h: spr.h + 16 }) && p.vy >= 0) {
      p.vy = SPRING_V;
      p.onGround = false;
    }
  }

  if (p.y > level.killY) {
    p.vy = 0;
    hurtPlayer();
  }

  p.x = Math.max(0, p.x);

  if (Math.abs(p.vx) > 40 && p.onGround) p.anim = 'run';
  else if (!p.onGround) p.anim = p.fireCd > 0.12 ? 'fire' : 'jump';
  else p.anim = 'idle';
  p.animT += sdt;

  if (p.fireCd > 0) p.fireCd -= sdt;
  if (state.invuln > 0) state.invuln -= sdt;

  if (!level.recorder.taken) {
    const r = level.recorder;
    const b = playerBox(p);
    if (rectsOverlap(b, { x: r.x, y: r.y, w: r.w, h: r.h })) {
      level.recorder.taken = true;
      p.hasRecorder = true;
      setCheckpoint();
      updateHud();
    }
  }

  const lift = level.lift;
  if (rectsOverlap(playerBox(p), lift) && p.hasRecorder && p.onGround) {
    winLevel();
  }

  setCheckpoint();
}

function winLevel() {
  if (state.complete) return;
  state.complete = true;
  state.mode = 'win';
  overlay.hidden = false;
  hud.hidden = true;
  controls.hidden = true;
  storyLine.textContent =
    'Recorder secured. The lift carries you above the sealed pads—GHOSTLINE lives to run another night.';
  $('#btn-play').textContent = 'RUN AGAIN';
}

function updateEnemies(dt) {
  const ts = (state.slowActive ? 0.32 : 1) * dt;
  for (const e of level.enemies) {
    if (e.alive === false) continue;
    e.x += e.vx * ts;
    if (e.x < e.minX) {
      e.x = e.minX;
      e.vx = Math.abs(e.vx);
    }
    if (e.x + e.w > e.maxX) {
      e.x = e.maxX - e.w;
      e.vx = -Math.abs(e.vx);
    }
    const pb = playerBox(state.player);
    const eb = { x: e.x + 8, y: e.y + 6, w: e.w - 16, h: e.h - 12 };
    if (state.invuln <= 0 && rectsOverlap(pb, eb)) hurtPlayer();

    if (e.type === 'shooter') {
      e.shootCd = (e.shootCd || 0) - ts;
      const dx = state.player.x - e.x;
      if (e.shootCd <= 0 && Math.abs(dx) < 400 && state.player.y < e.y + 36) {
        e.shootCd = 1.4;
        state.eBullets.push({
          x: e.x + (dx > 0 ? e.w : 0),
          y: e.y + 26,
          vx: dx > 0 ? 260 : -260,
          vy: 0,
          life: 2,
        });
      }
    }
  }
}

function updateBullets(dt) {
  const ts = (state.slowActive ? 0.32 : 1) * dt;
  for (const b of state.bullets) {
    b.x += b.vx * ts;
    b.life -= dt;
  }
  state.bullets = state.bullets.filter(
    (b) => b.life > 0 && b.x > state.cameraX - 40 && b.x < state.cameraX + LOGIC_W + 40,
  );

  for (const b of state.eBullets) {
    b.x += b.vx * ts;
    b.life -= dt;
    if (state.invuln <= 0 && rectsOverlap(playerBox(state.player), { x: b.x - 6, y: b.y - 6, w: 12, h: 12 })) {
      hurtPlayer();
      b.life = 0;
    }
  }
  state.eBullets = state.eBullets.filter((b) => b.life > 0);

  for (const b of state.bullets) {
    for (const e of level.enemies) {
      if (e.alive === false) continue;
      if (rectsOverlap({ x: b.x - 4, y: b.y - 4, w: 8, h: 8 }, { x: e.x, y: e.y, w: e.w, h: e.h })) {
        e.hp -= 1;
        b.life = 0;
        if (e.hp <= 0) e.alive = false;
      }
    }
  }
}

function updateHazards(dt) {
  const ts = (state.slowActive ? 0.32 : 1) * dt;
  const pb = playerBox(state.player);
  if (state.invuln <= 0) {
    for (const s of level.spikes) {
      if (rectsOverlap(pb, s)) hurtPlayer();
    }
    for (const saw of level.saws) {
      saw.t += ts;
      saw.y += Math.sin(saw.t * 2.4) * saw.moveY * ts * 0.07;
      const dx = pb.x + pb.w / 2 - saw.x;
      const dy = pb.y + pb.h / 2 - saw.y;
      if (dx * dx + dy * dy < (saw.r + 16) ** 2) hurtPlayer();
    }
  }

  for (const c of level.collectibles) {
    if (c.taken) continue;
    if (rectsOverlap(pb, { x: c.x - 14, y: c.y - 14, w: 28, h: 28 })) {
      c.taken = true;
      state.collect += 1;
      updateHud();
    }
  }
}

function updateSlow(dt) {
  if (state.slowHold && state.slowMeter > 0.02) {
    state.slowActive = true;
    state.slowMeter = Math.max(0, state.slowMeter - dt / 2.2);
  } else {
    state.slowActive = false;
    if (!state.slowHold) state.slowMeter = Math.min(1, state.slowMeter + dt * 0.22);
  }
}

function updateTimer(dt) {
  if (state.frozen) return;
  const rate = state.slowActive ? 0.35 : 1;
  state.timeLeft -= dt * rate;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.mode = 'dead';
    overlay.hidden = false;
    storyLine.textContent = 'Pads sealed. The lift locked before you arrived.';
    $('#btn-play').textContent = 'RETRY';
    hud.hidden = true;
    controls.hidden = true;
  }
  updateHud();
}

function fireBullet() {
  const p = state.player;
  if (!p || p.fireCd > 0) return;
  p.fireCd = 0.28;
  state.bullets.push({
    x: p.x + (p.facing > 0 ? p.w - 8 : 0),
    y: p.y + p.h * 0.42,
    vx: BULLET_SPEED * p.facing,
    vy: 0,
    life: 1.2,
  });
}

function drawParallax(camX) {
  const layers = [
    { key: 'parallax-far', sp: 0.07, y: 0, h: LOGIC_PLAY_H },
    { key: 'parallax-mid', sp: 0.14, y: 0, h: LOGIC_PLAY_H * 0.92 },
  ];
  for (const L of layers) {
    const img = images[L.key];
    if (!img) continue;
    const scale = L.h / img.height;
    const tw = img.width * scale;
    const off = -((camX * L.sp) % tw);
    for (let x = off - tw; x < LOGIC_W + tw; x += tw) {
      ctx.drawImage(img, x, L.y, tw, L.h);
    }
  }
  const g = ctx.createLinearGradient(0, LOGIC_PLAY_H * 0.5, 0, LOGIC_PLAY_H);
  g.addColorStop(0, 'rgba(2,4,12,0)');
  g.addColorStop(1, 'rgba(2,4,10,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
}

function drawPlatform(plat) {
  const h = PLAT_H + 10;
  const body = ctx.createLinearGradient(0, plat.y, 0, plat.y + h);
  body.addColorStop(0, '#1a2434');
  body.addColorStop(0.55, '#121a26');
  body.addColorStop(1, '#0a1018');
  ctx.fillStyle = body;
  ctx.fillRect(plat.x, plat.y, plat.w, h);
  ctx.strokeStyle = 'rgba(0, 232, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plat.x, plat.y + 1);
  ctx.lineTo(plat.x + plat.w, plat.y + 1);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 232, 255, 0.28)';
  ctx.fillRect(plat.x + 6, plat.y + 6, plat.w - 12, 3);
  if (plat.w < 520) {
    ctx.strokeStyle = 'rgba(0, 180, 210, 0.14)';
    for (let x = plat.x + 22; x < plat.x + plat.w - 10; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, plat.y + 8);
      ctx.lineTo(x, plat.y + h - 4);
      ctx.stroke();
    }
  }
}

function drawSprite(key, x, y, w, h, flip) {
  const img = images[key];
  if (!img) return;
  ctx.save();
  if (flip) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, w, h);
  } else {
    ctx.drawImage(img, x, y, w, h);
  }
  ctx.restore();
}

function render() {
  if (!assetsReady) return;
  const p = state.player;
  const maxCam = Math.max(0, level.lift.x + level.lift.w - LOGIC_W * 0.55);
  const camX =
    state.mode === 'play' || state.mode === 'win'
      ? Math.min(maxCam, Math.max(0, (p?.x || 0) - LOGIC_W * 0.3))
      : 0;
  state.cameraX = camX;

  ctx.save();
  ctx.clearRect(0, 0, LOGIC_W, LOGIC_PLAY_H);

  drawParallax(camX);
  ctx.save();
  ctx.translate(-camX, 0);

  for (const plat of level.plats) drawPlatform(plat);

  for (const spr of level.springs) {
    drawSprite('spring', spr.x - 14, spr.y - 6, spr.w + 28, 38, false);
  }
  for (const s of level.spikes) {
    drawSprite('spikes', s.x, s.y - 16, s.w, s.h + 16, false);
  }
  for (const saw of level.saws) {
    ctx.save();
    ctx.translate(saw.x, saw.y);
    ctx.rotate(saw.t * 4);
    drawSprite('saw', -saw.r, -saw.r, saw.r * 2, saw.r * 2, false);
    ctx.restore();
  }

  if (!level.recorder.taken) {
    const r = level.recorder;
    drawSprite('recorder-case', r.x - 10, r.y - 10, r.w + 20, r.h + 20, false);
  }

  for (const c of level.collectibles) {
    if (c.taken) continue;
    drawSprite('collectible-hex', c.x - 14, c.y - 14, 28, 28, false);
  }

  const lift = level.lift;
  drawSprite('lift-door', lift.x - 36, lift.y - 24, lift.w + 72, lift.h + 48, false);

  for (const e of level.enemies) {
    if (e.alive === false) continue;
    ctx.save();
    ctx.filter = 'brightness(0.42) saturate(0.2) contrast(1.15)';
    drawSprite('hero-idle', e.x, e.y, e.w, e.h, e.vx < 0);
    ctx.restore();
    ctx.fillStyle = '#ff2a44';
    ctx.beginPath();
    ctx.arc(e.x + e.w * (e.vx < 0 ? 0.38 : 0.62), e.y + e.h * 0.26, 5, 0, Math.PI * 2);
    ctx.fill();
    if (e.type === 'shooter') {
      ctx.fillStyle = 'rgba(255,60,40,0.9)';
      const mx = e.vx < 0 ? e.x - 6 : e.x + e.w;
      ctx.fillRect(mx, e.y + e.h * 0.38, e.vx < 0 ? -16 : 16, 4);
    }
  }

  if (p) {
    const bob = p.anim === 'run' ? Math.sin(p.animT * 14) * 1.5 : 0;
    const sk = p.anim === 'jump' ? 'hero-jump' : p.anim === 'fire' ? 'hero-fire' : 'hero-idle';
    const flip = p.facing < 0;
    if (state.invuln > 0 && Math.sin(state.invuln * 40) > 0) ctx.globalAlpha = 0.55;
    drawSprite(sk, p.x, p.y + bob, p.w, p.h, flip);
    ctx.globalAlpha = 1;
    if (p.hasRecorder) {
      drawSprite('recorder-case', p.x + p.w * 0.15, p.y - 16, 24, 24, false);
    }
    if (p.fireCd > 0.12) {
      ctx.fillStyle = 'rgba(0,240,255,0.85)';
      const mx = p.facing > 0 ? p.x + p.w - 4 : p.x - 14;
      ctx.fillRect(mx, p.y + p.h * 0.4, 14 * p.facing, 4);
    }
  }

  ctx.fillStyle = '#00e8ff';
  for (const b of state.bullets) ctx.fillRect(b.x, b.y, 12, 3);
  ctx.fillStyle = '#ff4466';
  for (const b of state.eBullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (state.hitFlash > 0) {
    state.hitFlash -= 0.016;
    ctx.fillStyle = `rgba(255,60,90,${state.hitFlash * 0.35})`;
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  }
  if (state.slowActive) {
    ctx.fillStyle = 'rgba(0, 180, 220, 0.08)';
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  }

  ctx.restore();
}

let last = 0;
function loop(t) {
  const dt = Math.min(0.033, (t - last) / 1000 || 0);
  last = t;
  if (state.mode === 'play' && !state.frozen) {
    physics(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updateHazards(dt);
    updateSlow(dt);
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
    const dead = 0.2;
    if (rel < 0.5 - dead) state.player.runIntent = -1;
    else if (rel > 0.5 + dead) state.player.runIntent = 1;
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
    if (state.player) state.player.jumpBuf = 0.14;
  });
  $('#btn-jump').addEventListener('click', () => {
    if (state.player) state.player.jumpBuf = 0.14;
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

  $('#btn-play').addEventListener('click', () => startRun());

  window.addEventListener('keydown', (e) => {
    if (!state.player || state.mode !== 'play') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.player.runIntent = -1;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.player.runIntent = 1;
    if (e.code === 'Space' || e.code === 'ArrowUp') state.player.jumpBuf = 0.14;
    if (e.code === 'KeyJ') fireBullet();
    if (e.code === 'KeyK') state.slowHold = true;
  });
  window.addEventListener('keyup', (e) => {
    if (!state.player) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.player.runIntent = 0;
    }
    if (e.code === 'KeyK') state.slowHold = false;
  });
}

window.__GHOSTLINE_RUNNER__ = {
  getState: () => ({
    mode: state.mode,
    hearts: state.player?.hearts,
    x: state.player?.x,
    y: state.player?.y,
    hasRecorder: state.player?.hasRecorder,
    complete: state.complete,
    slowActive: state.slowActive,
    bullets: state.bullets.length,
    timeLeft: state.timeLeft,
    frozen: state.frozen,
  }),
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
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player.hearts = 3;
    state.invuln = 99;
    const poses = {
      opening: { x: 240, platY: FLOOR_Y },
      climb: { x: 3820, platY: FLOOR_Y - 48 * 3 },
      recorder: { x: 4500, platY: FLOOR_Y - 48 * 4 },
      lift: { x: 8660, platY: FLOOR_Y },
    };
    const cfg = poses[pose] || poses.opening;
    state.player.x = cfg.x;
    state.player.y = cfg.platY - state.player.h;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.onGround = true;
    state.player.anim = pose === 'opening' ? 'run' : 'idle';
    level.recorder.taken = false;
    state.player.hasRecorder = false;
    if (pose === 'lift') {
      level.recorder.taken = true;
      state.player.hasRecorder = true;
    }
    updateHud();
  },
  setPlayerPos(x, y) {
    snapOnPlatform(x, y);
  },
};

async function init() {
  resize();
  window.addEventListener('resize', resize);
  bindInput();
  state.player = makePlayer();
  try {
    await loadAssets();
    state.player.w = heroWidthForSprite('hero-idle');
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(loop);
}

init();