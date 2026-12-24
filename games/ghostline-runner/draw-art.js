/** GHOSTLINE Level 1 — mockup-cut sprites + flat rooftop backdrop. */
const OUTLINE = '#12181f';
const CYAN = '#00d2ff';
const CYAN_GLOW = 'rgba(0, 210, 255, 0.65)';

export const HERO_DRAW_H = 108;

let art = null;

export function setArtAssets(assets) {
  art = assets;
}

const HERO_FRAME_FILES = {
  idle: 'assets/hero-idle.png',
  'idle-b': 'assets/hero-idle-b.png',
  'run-0': 'assets/hero-run-0.png',
  'run-1': 'assets/hero-run-1.png',
  'run-2': 'assets/hero-run-2.png',
  'run-3': 'assets/hero-run-3.png',
  'run-4': 'assets/hero-run-4.png',
  'run-5': 'assets/hero-run-5.png',
  'run-6': 'assets/hero-run-6.png',
  'run-7': 'assets/hero-run-7.png',
  crouch: 'assets/hero-crouch.png',
  jump: 'assets/hero-jump.png',
  fall: 'assets/hero-fall.png',
  land: 'assets/hero-land.png',
  fire: 'assets/hero-fire.png',
  'fire-recoil': 'assets/hero-fire-recoil.png',
};

export function loadArtAssets() {
  const files = {
    hero: 'assets/hero.png',
    guard: 'assets/guard.png',
    recorder: 'assets/recorder.png',
    lift: 'assets/lift.png',
    shots: ['assets/mockup/shot-0.png', 'assets/mockup/shot-1.png', 'assets/mockup/shot-2.png'],
  };
  const loadOne = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${src}`));
      img.src = src;
    });
  const frameKeys = Object.keys(HERO_FRAME_FILES);
  return Promise.all([
    loadOne(files.hero),
    loadOne(files.guard),
    loadOne(files.recorder),
    loadOne(files.lift),
    Promise.all(files.shots.map(loadOne)),
    Promise.all(frameKeys.map((key) => loadOne(HERO_FRAME_FILES[key]))),
  ]).then(([hero, guard, recorder, lift, shots, frameImgs]) => {
    const heroFrames = {};
    frameKeys.forEach((key, i) => {
      heroFrames[key] = frameImgs[i];
    });
    return { hero, heroFrames, guard, recorder, lift, shots };
  });
}

function heroImageForFrame(heroFrame) {
  const frames = art?.heroFrames;
  if (frames && heroFrame && frames[heroFrame]) return frames[heroFrame];
  if (frames?.idle) return frames.idle;
  return art?.hero;
}

export function pathRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSoftCloud(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.fillStyle = 'rgba(75, 95, 125, 0.45)';
  const puffs = [
    [0, 0, 22],
    [-20, 4, 16],
    [18, 3, 18],
    [-8, -6, 14],
    [12, -5, 15],
  ];
  for (const [ox, oy, r] of puffs) {
    ctx.beginPath();
    ctx.arc(cx + ox * scale, cy + oy * scale, r * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSkyBackdrop(ctx, logicW, playH, groundY, camX) {
  const grd = ctx.createLinearGradient(0, 0, 0, playH);
  grd.addColorStop(0, '#1a2a44');
  grd.addColorStop(0.55, '#1e3048');
  grd.addColorStop(1, '#243552');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, logicW, playH);

  const moonX = logicW - 72 + camX * 0.015;
  ctx.fillStyle = '#c8d4de';
  ctx.beginPath();
  ctx.arc(moonX, 48, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(130, 145, 160, 0.55)';
  ctx.beginPath();
  ctx.arc(moonX - 8, 42, 7, 0, Math.PI * 2);
  ctx.arc(moonX + 10, 54, 5, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    const cx = ((i * 190 - camX * 0.06) % (logicW + 240)) - 60;
    drawSoftCloud(ctx, cx, 58 + (i % 3) * 10, 0.85 + (i % 2) * 0.15);
  }
}

const BUILDINGS = [
  { w: 62, h: 88, tier: 0 },
  { w: 48, h: 120, tier: 1 },
  { w: 70, h: 95, tier: 0 },
  { w: 42, h: 140, tier: 1 },
  { w: 58, h: 78, tier: 0 },
  { w: 52, h: 110, tier: 1 },
  { w: 66, h: 100, tier: 0 },
  { w: 44, h: 130, tier: 1 },
  { w: 56, h: 86, tier: 0 },
  { w: 50, h: 118, tier: 1 },
];

export function drawCityscape(ctx, groundY, camX) {
  const par = -((camX * 0.12) % 520);
  let bx = par - 40;
  const colors = ['#152238', '#1a2840', '#1e2f4a'];
  for (let i = 0; bx < 920; i++, bx += BUILDINGS[i % BUILDINGS.length].w + 14 + (i % 2) * 8) {
    const b = BUILDINGS[i % BUILDINGS.length];
    const x = bx;
    const h = b.h + (i % 3) * 12;
    const y = groundY - h;
    ctx.fillStyle = colors[b.tier];
    pathRoundRect(ctx, x, y, b.w, h, 3);
    ctx.fill();
    if (i % 4 === 1) {
      ctx.fillStyle = colors[2];
      ctx.fillRect(x + b.w / 2 - 2, y - 14, 4, 14);
    }
    ctx.fillStyle = 'rgba(255, 210, 120, 0.35)';
    const cols = Math.max(2, Math.floor(b.w / 14));
    const rows = Math.max(3, Math.floor(h / 22));
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if ((i + cx + ry) % 3 === 0) continue;
        ctx.fillRect(x + 8 + cx * 12, y + 12 + ry * 18, 5, 7);
      }
    }
  }
}

export function drawPlatformChunk(ctx, plat) {
  const { x, y, w, h } = plat;
  ctx.fillStyle = '#2d3436';
  ctx.fillRect(x, y, w, h);
  const topGrd = ctx.createLinearGradient(x, y, x, y + 14);
  topGrd.addColorStop(0, '#454f58');
  topGrd.addColorStop(1, '#2d3436');
  ctx.fillStyle = topGrd;
  ctx.fillRect(x, y, w, 10);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(x, y + 1);
  ctx.lineTo(x + w, y + 1);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(0, 210, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.stroke();
}

function drawImageTinted(ctx, img, dx, dy, dw, dh, { alpha = 1, filter = 'none', shadow } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (shadow) {
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur;
  }
  if (filter !== 'none') ctx.filter = filter;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/** @param footY world Y of boot soles */
export function drawCourier(ctx, footY, facing, opts = {}) {
  const {
    ghost = false,
    firePose = 0,
    hasRecorder = false,
    anim = 'idle',
    runPhase = 0,
    heroFrame = 'idle',
    rewindTint = false,
  } = opts;

  const sprite = heroImageForFrame(heroFrame);
  if (!sprite) return;

  const dir = facing < 0 ? -1 : 1;
  const scale = HERO_DRAW_H / sprite.height;
  const w = sprite.width * scale;
  const h = HERO_DRAW_H;

  let bob = 0;
  let rot = 0;
  if (anim === 'idle' && heroFrame === 'idle-b') bob = 0;
  if (firePose > 0 && heroFrame !== 'fire') rot += 0.04 * firePose;

  const filter = ghost
    ? 'brightness(1.15) sepia(1) hue-rotate(145deg) saturate(5)'
    : rewindTint
      ? 'brightness(1.35) saturate(3.2) hue-rotate(-28deg)'
      : 'none';

  ctx.save();
  ctx.scale(dir, 1);
  ctx.translate(0, bob);
  ctx.rotate(rot);
  const dx = -w / 2;
  const dy = footY - h;
  drawImageTinted(ctx, sprite, dx, dy, w, h, {
    alpha: ghost ? 0.55 : rewindTint ? 0.62 : 1,
    filter,
    shadow: ghost ? { color: CYAN_GLOW, blur: 14 } : undefined,
  });
  if (hasRecorder && !ghost && art.recorder) {
    const rw = 34;
    const rh = (art.recorder.height / art.recorder.width) * rw;
    const rx = dx + w * 0.52;
    const ry = dy + h * 0.38;
    ctx.filter = 'none';
    ctx.drawImage(art.recorder, rx, ry, rw, rh);
  }
  ctx.restore();
}

export function drawGuardRobot(ctx, x, y, w, h) {
  if (!art?.guard) return;
  const footY = y + h;
  const scale = h / art.guard.height;
  const gw = art.guard.width * scale;
  const gh = h;
  const gx = x + (w - gw) / 2;
  const gy = footY - gh;
  ctx.drawImage(art.guard, gx, gy, gw, gh);
}

export function drawFloorSwitch(ctx, sw, platY) {
  const { x, w, pressed } = sw;
  const plateY = platY + 1;
  ctx.fillStyle = '#1a2028';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  pathRoundRect(ctx, x - 3, plateY, w + 6, 16, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#555f68';
  pathRoundRect(ctx, x, plateY + 2, w, 12, 2);
  ctx.fill();
  ctx.strokeStyle = '#2f363d';
  ctx.stroke();

  const btnY = plateY + (pressed ? 7 : 3);
  const btnH = pressed ? 5 : 9;
  ctx.fillStyle = pressed ? '#343d44' : '#737e87';
  pathRoundRect(ctx, x + 8, btnY, w - 16, btnH, 2);
  ctx.fill();
  ctx.strokeStyle = '#252c33';
  ctx.stroke();

  ctx.fillStyle = '#3d454d';
  for (const bx of [x + 5, x + w - 8]) {
    ctx.beginPath();
    ctx.arc(bx, plateY + 8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pressed) {
    ctx.fillStyle = CYAN;
    ctx.shadowColor = CYAN_GLOW;
    ctx.shadowBlur = 4;
    ctx.fillRect(x + 12, plateY + 9, 5, 2);
    ctx.fillRect(x + w - 17, plateY + 9, 5, 2);
    ctx.shadowBlur = 0;
  }
}

export function drawBarGate(ctx, gate, platY) {
  const lift = gate.open ? gate.openY - gate.baseY : 0;
  const barY = gate.baseY + lift;
  const { h, w, x } = gate;
  const postTop = platY - 92;
  ctx.fillStyle = '#3d4548';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  pathRoundRect(ctx, x - 6, postTop, 7, platY - postTop + 4, 2);
  ctx.fill();
  ctx.stroke();
  pathRoundRect(ctx, x + w - 1, postTop, 7, platY - postTop + 4, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#454f58';
  ctx.fillRect(x - 8, platY - 2, w + 16, 8);
  ctx.fillStyle = '#2d3436';
  pathRoundRect(ctx, x, barY, w, h, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#252b33';
  ctx.fillRect(x + 3, barY + 6, w - 6, h - 12);
  ctx.strokeStyle = 'rgba(0, 210, 255, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const bx = x + 5 + i * 6;
    ctx.beginPath();
    ctx.moveTo(bx, barY + 10);
    ctx.lineTo(bx, barY + h - 10);
    ctx.stroke();
  }
}

export function drawRecorderProp(ctx, r) {
  if (r.taken || !art?.recorder) return;
  ctx.save();
  ctx.shadowColor = 'rgba(255, 127, 80, 0.75)';
  ctx.shadowBlur = 10;
  ctx.drawImage(art.recorder, r.x, r.y, r.w, r.h);
  ctx.restore();
}

export function drawLiftDoor(ctx, lift, platY) {
  if (!art?.lift) return;
  const img = art.lift;
  const drawH = 156;
  const drawW = drawH * (img.width / img.height);
  const x = lift.x + (lift.w - drawW) / 2;
  const y = platY - drawH;
  ctx.drawImage(img, x, y, drawW, drawH);
}

let bulletVariant = 0;

export function drawBullet(ctx, b) {
  const shots = art?.shots;
  if (b.hanging && shots?.length) {
    const idx = (b.variant ?? 0) % shots.length;
    const img = shots[idx];
    const scale = 52 / img.width;
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.save();
    ctx.shadowColor = CYAN_GLOW;
    ctx.shadowBlur = 14;
    ctx.drawImage(img, b.x - dw / 2, b.y - dh / 2, dw, dh);
    ctx.shadowBlur = 0;
    ctx.restore();
    return;
  }
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN_GLOW;
  ctx.shadowBlur = b.hanging ? 12 : 5;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

const REWIND_AFTERIMAGE_GAP = 40;
const REWIND_AFTERIMAGE_MAX = 4;
let rewindAfterimages = [];

export function getRewindAfterimages() {
  return rewindAfterimages;
}

function trailDist(a, b) {
  if (a.wx != null && b.wx != null) {
    const ay = a.wy ?? a.footY ?? a.sy;
    const by = b.wy ?? b.footY ?? b.sy;
    return Math.hypot(a.wx - b.wx, ay - by);
  }
  const ay = a.footY ?? a.sy;
  const by = b.footY ?? b.sy;
  return Math.hypot(a.sx - b.sx, ay - by);
}

/** 3–4 afterimages spaced along the rewind path, never one copy per frame. */
export function pickRewindAfterimages(trail) {
  if (!trail || trail.length < 3) return [];
  const live = trail[trail.length - 1];
  const spaced = [];
  let anchor = trail[0];
  for (let i = 1; i < trail.length - 1; i++) {
    const pt = trail[i];
    if (trailDist(pt, anchor) < REWIND_AFTERIMAGE_GAP) continue;
    if (trailDist(pt, live) < REWIND_AFTERIMAGE_GAP) continue;
    spaced.push(pt);
    anchor = pt;
  }
  if (spaced.length <= REWIND_AFTERIMAGE_MAX) return spaced;
  const picked = [];
  for (let i = 0; i < REWIND_AFTERIMAGE_MAX; i++) {
    const idx = Math.round((i * (spaced.length - 1)) / (REWIND_AFTERIMAGE_MAX - 1));
    const pt = spaced[idx];
    if (!picked.length || trailDist(pt, picked[picked.length - 1]) >= REWIND_AFTERIMAGE_GAP) picked.push(pt);
  }
  return picked;
}

export function drawRewindOverlay(ctx, logicW, trail, rewinding) {
  rewindAfterimages = [];
  if ((!trail || trail.length < 2) && !rewinding) return;
  if (trail?.length >= 2) {
    ctx.strokeStyle = 'rgba(255, 120, 40, 0.9)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 100, 30, 0.6)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      if (i === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    const copies = pickRewindAfterimages(trail);
    rewindAfterimages = copies.map((pt) => ({
      sx: pt.sx,
      sy: pt.sy,
      footY: pt.footY,
      wx: pt.wx,
      wy: pt.wy,
    }));
    for (const pt of copies) {
      ctx.save();
      ctx.translate(pt.sx, 0);
      drawCourier(ctx, pt.footY, 1, {
        anim: pt.air ? 'fall' : 'idle',
        heroFrame: pt.heroFrame || (pt.air ? 'fall' : 'idle'),
        rewindTint: true,
      });
      ctx.restore();
    }
  }
  if (rewinding) {
    const ix = logicW / 2;
    const iy = 56;
    ctx.fillStyle = '#ff8c32';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    pathRoundRect(ctx, ix - 20, iy - 18, 40, 36, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⟲', ix, iy + 6);
    ctx.textAlign = 'left';
  }
}

export function drawGhostDots(ctx, samples) {
  ctx.fillStyle = CYAN_GLOW;
  for (const s of samples) {
    ctx.beginPath();
    ctx.arc(s.sx, s.sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function nextBulletVariant() {
  const v = bulletVariant % 3;
  bulletVariant += 1;
  return v;
}