/**
 * GHOSTLINE — Pad Run
 * Side-scroller built from keyed sprite pieces and the night-city plate.
 */
const LOGIC_W = 844;
const LOGIC_PLAY_H = 316;
const HERO_H = 136;
const HERO_W = 52;
const FOOT_SINK = 3;
const HERO_FOOT_SINK = 1;
// Packed frames share one canvas. Standing height is the idle head-to-feet span.
const HERO_CANVAS_H = 380;
const HERO_BODY_H = 307;
const RUN_CYCLE = ['hero-run-0', 'hero-run-1', 'hero-run-2', 'hero-run-1'];
const PLAT_H = 54;
const FLOOR_Y = 256;
const ENEMY_H = 96;

const GRAVITY = 1550;
const RUN_ACCEL = 2400;
const RUN_MAX = 320;
const FRICTION = 1900;
const JUMP_V = -580;
const SPRING_V = -620;
const BULLET_SPEED = 520;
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
const storyLine = $('#story-line');

const ASSETS = {
  'city-bg': 'assets/city-bg.jpg',
  'hero-idle': 'assets/sprites/hero-idle.png',
  'hero-idle-b': 'assets/sprites/hero-idle-b.png',
  'hero-run-0': 'assets/sprites/hero-run-0.png',
  'hero-run-1': 'assets/sprites/hero-run-1.png',
  'hero-run-2': 'assets/sprites/hero-run-2.png',
  'hero-takeoff': 'assets/sprites/hero-takeoff.png',
  'hero-rise': 'assets/sprites/hero-rise.png',
  'hero-fall': 'assets/sprites/hero-fall.png',
  'hero-fire': 'assets/sprites/hero-fire.png',
  enemy: 'assets/sprites/enemy.png',
  platform: 'assets/sprites/platform.png',
  saw: 'assets/sprites/saw.png',
  spikes: 'assets/sprites/spikes.png',
  spring: 'assets/sprites/spring.png',
  'recorder-case': 'assets/sprites/recorder-case.png',
  'collectible-hex': 'assets/sprites/collectible-hex.png',
  'lift-door': 'assets/sprites/lift-door.png',
};

const images = {};
const heroBounds = {};
let assetsReady = false;
let heroIdleBodyH = HERO_BODY_H;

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

function measureSpriteBounds(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  let top = c.height;
  let foot = 0;
  let left = c.width;
  let right = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] <= 20) continue;
      if (y < top) top = y;
      if (y > foot) foot = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return { top, foot, left, right, bodyH: Math.max(1, foot - top + 1) };
}

function heroDrawScale() {
  return HERO_H / heroIdleBodyH;
}

async function loadAssets() {
  await Promise.all(Object.entries(ASSETS).map(([k, v]) => loadImage(k, v)));
  for (const key of Object.keys(ASSETS)) {
    if (!key.startsWith('hero-')) continue;
    heroBounds[key] = measureSpriteBounds(images[key]);
  }
  heroIdleBodyH = heroBounds['hero-idle']?.bodyH || HERO_BODY_H;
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
  const g = FLOOR_Y;
  const step = 34;

  addPlat(0, g, 620);
  spikes.push({ x: 640, y: g - 28, w: 150, h: 36 });
  addPlat(810, g, 460);
  addPlat(1320, g - 78, 280);
  saws.push({ x: 1480, y: g - 118, r: 26, baseY: g - 118, moveY: 22, t: 0 });
  addPlat(1680, g, 420);

  enemies.push({
    id: 'g1',
    x: 572,
    y: g - ENEMY_H,
    w: 42,
    h: ENEMY_H,
    type: 'patrol',
    minX: 558,
    maxX: 604,
    hp: 2,
    vx: 70,
    alive: true,
  });

  addPlat(2220, g, 280);
  addPlat(2560, g - step, 240);
  addPlat(2860, g - step * 2, 240);
  addPlat(3160, g - step * 3, 460);
  saws.push({ x: 2760, y: g - step - 40, r: 24, baseY: g - step - 40, moveY: 18, t: 0.8 });
  spikes.push({ x: 2280, y: g - 28, w: 140, h: 36 });

  const topY = g - step * 3;
  const recorder = { x: 3380, y: topY - 46, w: 52, h: 46, taken: false };

  addPlat(3700, g - step * 2, 260);
  addPlat(4020, g - step, 260);
  addPlat(4340, g, 720);

  enemies.push({
    id: 'g2',
    x: 4680,
    y: g - ENEMY_H,
    w: 44,
    h: ENEMY_H,
    type: 'shooter',
    minX: 4480,
    maxX: 4960,
    hp: 3,
    vx: 48,
    shootCd: 0.6,
    alive: true,
  });
  saws.push({ x: 5120, y: g - 70, r: 26, baseY: g - 70, moveY: 20, t: 1.4 });

  addPlat(5180, g, 380);
  addPlat(5640, g - 72, 300);
  addPlat(6040, g, 1680);

  collectibles.push(
    { x: 280, y: g - 58, taken: false },
    { x: 980, y: g - 58, taken: false },
    { x: 1420, y: g - 140, taken: false },
    { x: 2660, y: g - step - 58, taken: false },
    { x: 3280, y: topY - 58, taken: false },
    { x: 4560, y: g - 58, taken: false },
    { x: 5760, y: g - 130, taken: false },
  );

  const lift = { x: 7240, y: g - 128, w: 108, h: 128 };

  return {
    plats,
    spikes,
    saws,
    springs,
    collectibles,
    enemies,
    recorder,
    lift,
    killY: LOGIC_PLAY_H + 80,
    worldW: 7900,
    poses: {
      opening: { x: 210, platY: g, anim: 'idle' },
      climb: { x: 2920, platY: g - step * 2, anim: 'idle' },
      recorder: { x: 3288, platY: topY, anim: 'idle' },
      lift: { x: 7088, platY: g, anim: 'idle' },
    },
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

function makePlayer() {
  return {
    x: 140,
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
    heroFrame: 'hero-idle',
    animFrame: 0,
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
    e.y = FLOOR_Y - e.h;
  });
  overlay.hidden = true;
  hud.hidden = false;
  controls.hidden = false;
  storyLine.textContent =
    'Lockdown sealed the spire. Carry the flight recorder to the cyan lift before the pads seal.';
  updateHud();
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function playerBox(p) {
  return { x: p.x + 6, y: p.y + 8, w: p.w - 12, h: p.h - 10 };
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
    storyLine.textContent = 'Runner offline. The pads are almost sealed. Try again.';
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
  if (p.onGround && p.y < level.killY - 40) {
    state.checkpoint = { x: p.x, y: p.y };
  }
}

function snapOnPlatform(x, platY) {
  const p = state.player;
  if (!p) return;
  p.x = x;
  p.y = platY - p.h;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
}

function physics(dt) {
  const p = state.player;
  const timeScale = state.slowActive ? 0.32 : 1;
  const sdt = dt * timeScale * (HARNESS ? 1.12 : 1);
  const wasGround = p.onGround;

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
    if (feet >= plat.y && feet <= plat.y + plat.h + 16 && p.vy >= 0) {
      p.y = plat.y - p.h;
      p.vy = 0;
      p.onGround = true;
      p.coyote = 0.12;
    }
  }

  for (const spr of level.springs) {
    const b = playerBox(p);
    if (rectsOverlap(b, { x: spr.x, y: spr.y, w: spr.w, h: spr.h + 10 }) && p.vy >= 0) {
      p.vy = SPRING_V;
      p.onGround = false;
      p.airT = 0;
    }
  }

  if (p.y > level.killY) {
    p.vy = 0;
    hurtPlayer();
  }

  p.x = Math.max(0, p.x);

  if (!p.onGround) {
    p.anim = 'jump';
    p.airT += sdt;
  } else if (Math.abs(p.vx) > 36) {
    p.anim = 'run';
    p.airT = 0;
    const speed = Math.min(1, Math.abs(p.vx) / RUN_MAX);
    p.runPhase += sdt * (8 + 4 * speed);
  } else {
    p.anim = 'idle';
    p.airT = 0;
  }
  p.animT += sdt;
  const drawn = heroDrawFrame(p);
  p.heroFrame = drawn.key;
  p.animFrame = drawn.frame;

  if (p.fireCd > 0) p.fireCd -= sdt;
  if (state.invuln > 0) state.invuln -= sdt;

  if (!level.recorder.taken) {
    const r = level.recorder;
    if (rectsOverlap(playerBox(p), r)) {
      level.recorder.taken = true;
      p.hasRecorder = true;
      setCheckpoint();
      updateHud();
    }
  }

  if (rectsOverlap(playerBox(p), level.lift) && p.hasRecorder && p.onGround) {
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
    'Recorder secured. The lift carries you above the sealed pads. GHOSTLINE lives to run another night.';
  $('#btn-play').textContent = 'RUN AGAIN';
}

function updateEnemies(dt) {
  const ts = (state.slowActive ? 0.32 : 1) * dt;
  for (const e of level.enemies) {
    if (e.alive === false) continue;
    e.bob = (e.bob || 0) + ts;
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
    const eb = { x: e.x + 6, y: e.y + 8, w: e.w - 12, h: e.h - 12 };
    if (state.invuln <= 0 && rectsOverlap(pb, eb)) hurtPlayer();

    if (e.type === 'shooter') {
      e.shootCd = (e.shootCd || 0) - ts;
      const dx = state.player.x - e.x;
      if (e.shootCd <= 0 && Math.abs(dx) < 380) {
        e.shootCd = 1.5;
        state.eBullets.push({
          x: e.x + (dx > 0 ? e.w : 0),
          y: e.y + e.h * 0.28,
          vx: dx > 0 ? 240 : -240,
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
  for (const saw of level.saws) {
    saw.t += ts;
    saw.y = saw.baseY + Math.sin(saw.t * 2.2) * saw.moveY;
  }
  if (state.invuln <= 0) {
    for (const s of level.spikes) {
      if (rectsOverlap(pb, s)) hurtPlayer();
    }
    for (const saw of level.saws) {
      const dx = pb.x + pb.w / 2 - saw.x;
      const dy = pb.y + pb.h / 2 - saw.y;
      if (dx * dx + dy * dy < (saw.r + 14) ** 2) hurtPlayer();
    }
  }

  for (const c of level.collectibles) {
    if (c.taken) continue;
    if (rectsOverlap(pb, { x: c.x - 16, y: c.y - 18, w: 32, h: 36 })) {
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
  if (!p || p.fireCd > 0 || state.mode !== 'play') return;
  p.fireCd = 0.28;
  state.bullets.push({
    x: p.x + (p.facing > 0 ? p.w - 4 : 0),
    y: p.y + p.h * 0.38,
    vx: BULLET_SPEED * p.facing,
    vy: 0,
    life: 1.2,
  });
}

function drawParallax(camX) {
  const img = images['city-bg'];
  if (!img) {
    ctx.fillStyle = '#071428';
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
    return;
  }
  const scale = LOGIC_PLAY_H / img.height;
  const tw = img.width * scale;
  const off = -((camX * 0.12) % tw);
  for (let x = off - tw; x < LOGIC_W + tw; x += tw) {
    ctx.drawImage(img, x, 0, tw, LOGIC_PLAY_H);
  }
}

function drawPlatform(plat) {
  const img = images.platform;
  if (!img) return;
  const scale = PLAT_H / img.height;
  const capSrc = 108;
  const capW = capSrc * scale;
  const y = plat.y;
  if (plat.w <= capW * 2 + 12) {
    const srcW = Math.min(img.width, plat.w / scale);
    const sx = Math.max(0, (img.width - srcW) / 2);
    ctx.drawImage(img, sx, 0, srcW, img.height, plat.x, y, plat.w, PLAT_H);
    return;
  }
  ctx.drawImage(img, 0, 0, capSrc, img.height, plat.x, y, capW, PLAT_H);
  ctx.drawImage(img, img.width - capSrc, 0, capSrc, img.height, plat.x + plat.w - capW, y, capW, PLAT_H);
  const midSrcX = capSrc;
  const midSrcW = img.width - capSrc * 2;
  const midDestW = midSrcW * scale;
  let x = plat.x + capW;
  const end = plat.x + plat.w - capW;
  while (x < end - 0.4) {
    const dw = Math.min(midDestW, end - x);
    const sw = dw / scale;
    ctx.drawImage(img, midSrcX, 0, sw, img.height, x, y, dw + 0.4, PLAT_H);
    x += dw;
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

function heroDrawFrame(p) {
  if (p.fireCd > 0.1) return { key: 'hero-fire', frame: 20 };
  if (!p.onGround) {
    if (p.vy < -40 && (p.airT || 0) < 0.12) return { key: 'hero-takeoff', frame: 10 };
    if (p.vy < 0) return { key: 'hero-rise', frame: 11 };
    return { key: 'hero-fall', frame: 12 };
  }
  if (p.anim === 'run' || Math.abs(p.vx) > 36) {
    const idx = Math.floor(p.runPhase || 0) % RUN_CYCLE.length;
    return { key: RUN_CYCLE[idx], frame: idx };
  }
  const breath = Math.floor((p.animT || 0) / 0.55) % 2;
  return { key: breath ? 'hero-idle-b' : 'hero-idle', frame: 30 + breath };
}

function drawHero(p) {
  const drawn = heroDrawFrame(p);
  p.heroFrame = drawn.key;
  p.animFrame = drawn.frame;
  const key = drawn.key;
  const img = images[key];
  if (!img) return;
  const scale = heroDrawScale();
  const h = img.height * scale;
  const w = img.width * scale;
  const bounds = heroBounds[key] || { foot: img.height - 1, top: 0 };
  const bob = p.onGround && p.anim === 'idle' ? Math.sin((p.animT || 0) * 3.4) * 1.3 : 0;
  const x = p.x + p.w / 2 - w / 2;
  // Plant each frame's lowest opaque pixel on the same foot line.
  const y = p.y + p.h - (bounds.foot + 1) * scale + (p.onGround ? HERO_FOOT_SINK : 0) + bob;
  p.heroHeadY = y + bounds.top * scale;
  p.heroFootY = y + (bounds.foot + 1) * scale;
  p.heroStandH = (bounds.foot - bounds.top + 1) * scale;
  if (state.invuln > 0 && Math.sin(state.invuln * 40) > 0) ctx.globalAlpha = 0.55;
  drawSprite(key, x, y, w, h, p.facing < 0);
  ctx.globalAlpha = 1;
  if (p.hasRecorder) {
    const caseW = 26;
    const caseH = 23;
    const cx = p.facing > 0 ? p.x + p.w * 0.42 : p.x + p.w * 0.58 - caseW;
    const cy = p.y + p.h * 0.46;
    drawSprite('recorder-case', cx, cy, caseW, caseH, p.facing < 0);
  }
}

function render() {
  if (!assetsReady) return;
  const p = state.player;
  const maxCam = Math.max(0, level.worldW - LOGIC_W);
  const camX =
    state.mode === 'play' || state.mode === 'win' || state.mode === 'dead'
      ? Math.min(maxCam, Math.max(0, (p?.x || 0) - LOGIC_W * 0.28))
      : 0;
  state.cameraX = camX;

  ctx.save();
  ctx.clearRect(0, 0, LOGIC_W, LOGIC_PLAY_H);
  drawParallax(camX);

  ctx.save();
  ctx.translate(-camX, 0);

  for (const plat of level.plats) drawPlatform(plat);

  for (const spr of level.springs) {
    drawSprite('spring', spr.x, spr.y, spr.w, spr.h, false);
  }
  for (const s of level.spikes) {
    drawSprite('spikes', s.x, s.y, s.w, s.h, false);
  }
  for (const saw of level.saws) {
    ctx.save();
    ctx.translate(saw.x, saw.y);
    ctx.rotate(saw.t * 7.2);
    drawSprite('saw', -saw.r, -saw.r, saw.r * 2, saw.r * 2, false);
    ctx.restore();
  }

  if (!level.recorder.taken) {
    const r = level.recorder;
    // Platform rim sits a few pixels below the walk line; sink the case onto that edge.
    drawSprite('recorder-case', r.x, r.y + 6, r.w, r.h, false);
  }

  for (const c of level.collectibles) {
    if (c.taken) continue;
    drawSprite('collectible-hex', c.x - 14, c.y - 18, 28, 34, false);
  }

  const lift = level.lift;
  drawSprite('lift-door', lift.x, lift.y, lift.w, lift.h, false);

  for (const e of level.enemies) {
    if (e.alive === false) continue;
    const img = images.enemy;
    const h = e.h;
    const w = img ? (img.width / img.height) * h : e.w;
    const x = e.x + e.w / 2 - w / 2;
    // Source art faces left; flip when moving right.
    const bob = Math.sin((e.bob || 0) * 3.6) * 2.2;
    drawSprite('enemy', x, e.y + FOOT_SINK + bob, w, h, e.vx > 0);
  }

  if (p) drawHero(p);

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
  } else if (state.mode === 'play' && state.frozen) {
    for (const saw of level.saws) {
      saw.y = saw.baseY + Math.sin(saw.t * 2.2) * saw.moveY;
    }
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
    const dead = 0.18;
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

  $('#btn-play').addEventListener('click', () => startRun());

  window.addEventListener('keydown', (e) => {
    if (!state.player || state.mode !== 'play') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.player.runIntent = -1;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') state.player.runIntent = 1;
    if (e.code === 'Space' || e.code === 'ArrowUp') state.player.jumpBuf = 0.16;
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

function heroRegionHash() {
  const p = state.player;
  if (!p || !canvas.width) return 0;
  const scale = canvas.width / LOGIC_W;
  const x = Math.max(0, Math.floor((p.x + p.w / 2 - 78 - state.cameraX) * scale));
  const y = Math.max(0, Math.floor((p.y - 12) * scale));
  const w = Math.min(canvas.width - x, Math.ceil(156 * scale));
  const h = Math.min(canvas.height - y, Math.ceil((p.h + 24) * scale));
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
    springs: level.springs.length,
    plats: level.plats.map((plat) => ({ x: plat.x, y: plat.y, w: plat.w })),
    assetsReady,
  }),
  harnessStart() {
    state.mode = 'play';
    state.frozen = false;
    state.invuln = 0;
    state.complete = false;
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player = makePlayer();
    state.checkpoint = { x: 120, y: FLOOR_Y - HERO_H };
    level.recorder.taken = false;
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
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player.hearts = 3;
    state.collect = 0;
    state.timeLeft = 120;
    state.invuln = 99;
    const cfg = level.poses[pose] || level.poses.opening;
    snapOnPlatform(cfg.x, cfg.platY);
    state.player.anim = cfg.anim;
    state.player.animT = 0;
    state.player.runPhase = cfg.anim === 'run' ? 0 : 0;
    state.player.airT = 0;
    state.player.fireCd = 0;
    state.player.facing = 1;
    const drawn = heroDrawFrame(state.player);
    state.player.heroFrame = drawn.key;
    state.player.animFrame = drawn.frame;
    drawHero(state.player);
    level.recorder.taken = false;
    state.player.hasRecorder = false;
    if (pose === 'lift') {
      level.recorder.taken = true;
      state.player.hasRecorder = true;
    }
    updateHud();
  },
  setPlayerPos(x, y) {
    snapOnPlatform(x, y + (state.player?.h || HERO_H));
  },
  harnessStand(x, platY) {
    if (!state.player) return;
    state.mode = 'play';
    state.frozen = false;
    state.invuln = 0;
    overlay.hidden = true;
    hud.hidden = false;
    controls.hidden = false;
    state.player.hearts = 3;
    state.player.vx = 0;
    state.player.runIntent = 0;
    snapOnPlatform(x, platY);
  },
  harnessRunFrame(index) {
    if (!state.player) return;
    state.player.anim = 'run';
    state.player.runPhase = index;
    state.player.onGround = true;
    const drawn = heroDrawFrame(state.player);
    state.player.heroFrame = drawn.key;
    state.player.animFrame = drawn.frame;
    drawHero(state.player);
  },
};

async function init() {
  resize();
  window.addEventListener('resize', resize);
  bindInput();
  state.player = makePlayer();
  try {
    await loadAssets();
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(loop);
}

init();
