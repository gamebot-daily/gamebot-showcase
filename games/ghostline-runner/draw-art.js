/** Flat-cartoon drawing helpers for GHOSTLINE (mockup-aligned vector art). */
const OUTLINE = '#12181f';
const METAL_DK = '#3a4550';
const METAL_MD = '#4d5a66';
const METAL_LT = '#5f6d7a';
const CYAN = '#00d2ff';
const CYAN_GLOW = 'rgba(0, 210, 255, 0.65)';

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

/** @param footY world Y of boot soles */
export function drawCourier(ctx, footY, facing, opts = {}) {
  const {
    ghost = false,
    firePose = 0,
    hasRecorder = false,
    anim = 'idle',
    runPhase = 0,
  } = opts;
  ctx.save();
  if (ghost) {
    ctx.globalAlpha = 0.52;
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 16;
  }
  const dir = facing < 0 ? -1 : 1;
  ctx.scale(dir, 1);

  const legSwing = anim === 'run' ? Math.sin(runPhase * Math.PI) * 7 : 0;
  const bootH = 14;
  const legH = 28;

  const drawBoot = (bx) => {
    ctx.fillStyle = ghost ? '#009bb8' : METAL_DK;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    pathRoundRect(ctx, bx, footY - bootH, 15, bootH, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ghost ? '#00c4e8' : METAL_LT;
    ctx.fillRect(bx + 2, footY - bootH + 2, 11, 4);
  };

  drawBoot(-18 - legSwing * 0.2);
  drawBoot(2 + legSwing * 0.2);

  ctx.fillStyle = ghost ? '#00a8c4' : METAL_DK;
  ctx.fillRect(-14, footY - bootH - legH + legSwing, 10, legH);
  ctx.fillRect(2, footY - bootH - legH - legSwing, 10, legH);

  const torsoY = footY - bootH - legH - 42;
  const torsoW = 34;
  const torsoH = 40;
  ctx.fillStyle = ghost ? '#00b8d4' : METAL_MD;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  pathRoundRect(ctx, -torsoW / 2, torsoY, torsoW, torsoH, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ghost ? '#33daf5' : METAL_LT;
  ctx.fillRect(-torsoW / 2 + 4, torsoY + 6, 10, 8);
  ctx.fillRect(torsoW / 2 - 14, torsoY + 6, 10, 8);

  const shoulderY = torsoY + 2;
  ctx.fillStyle = ghost ? '#00a0bc' : METAL_DK;
  pathRoundRect(ctx, -torsoW / 2 - 5, shoulderY, 12, 14, 3);
  pathRoundRect(ctx, torsoW / 2 - 7, shoulderY, 12, 14, 3);
  ctx.fill();

  const armExtend = firePose > 0 ? 1 : 0;
  ctx.strokeStyle = ghost ? '#00d2ff' : METAL_DK;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-torsoW / 2 + 2, torsoY + 16);
  ctx.lineTo(-torsoW / 2 - 10 - armExtend * 8, torsoY + 20 + armExtend * 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(torsoW / 2 - 2, torsoY + 16);
  ctx.lineTo(torsoW / 2 + 10 + armExtend * 14, torsoY + 18 + armExtend * 2);
  ctx.stroke();

  const helmY = torsoY - 30;
  ctx.fillStyle = ghost ? '#00c4e8' : METAL_MD;
  pathRoundRect(ctx, -16, helmY, 32, 28, 10);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN_GLOW;
  ctx.shadowBlur = ghost ? 12 : 8;
  pathRoundRect(ctx, -12, helmY + 11, 24, 7, 3);
  ctx.fill();
  ctx.shadowBlur = ghost ? 16 : 0;

  if (hasRecorder && !ghost) {
    ctx.fillStyle = '#ff7f50';
    ctx.strokeStyle = '#e85a30';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(255, 127, 80, 0.8)';
    ctx.shadowBlur = 8;
    pathRoundRect(ctx, 14, torsoY + 20, 22, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffb08a';
    ctx.fillRect(22, torsoY + 16, 8, 5);
  }

  ctx.restore();
}

export function drawGuardRobot(ctx, x, y, w, h) {
  const footY = y + h;
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = METAL_MD;
  pathRoundRect(ctx, x + 8, footY - 16, 14, 16, 4);
  pathRoundRect(ctx, x + w - 22, footY - 16, 14, 16, 4);
  ctx.fill();
  ctx.stroke();

  const bodyY = footY - 52;
  ctx.fillStyle = METAL_MD;
  pathRoundRect(ctx, x + 6, bodyY, w - 12, 38, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = METAL_DK;
  ctx.beginPath();
  ctx.arc(x + w / 2, bodyY - 14, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff1a2e';
  ctx.shadowColor = 'rgba(255, 40, 60, 0.9)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(x + w / 2, bodyY - 14, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = METAL_DK;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 10, bodyY + 12);
  ctx.lineTo(x - 2, bodyY + 18);
  ctx.moveTo(x + w - 10, bodyY + 12);
  ctx.lineTo(x + w + 4, bodyY + 18);
  ctx.stroke();

  ctx.restore();
}

export function drawFloorSwitch(ctx, sw, platY) {
  const cx = sw.x + sw.w / 2;
  const baseY = platY;
  const sunk = sw.pressed ? 5 : 0;
  ctx.fillStyle = '#3d4548';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  pathRoundRect(ctx, sw.x, baseY + 6, sw.w, 10, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = sw.pressed ? '#00a8c4' : '#6b7580';
  ctx.strokeStyle = sw.pressed ? CYAN : '#4a5560';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 2 - sunk, sw.w / 2 - 4, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (sw.pressed) {
    ctx.strokeStyle = CYAN;
    ctx.shadowColor = CYAN_GLOW;
    ctx.shadowBlur = 8;
    ctx.stroke();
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
  if (r.taken) return;
  ctx.save();
  ctx.fillStyle = '#ff7f50';
  ctx.strokeStyle = '#c94e28';
  ctx.lineWidth = 1.5;
  ctx.shadowColor = 'rgba(255, 127, 80, 0.75)';
  ctx.shadowBlur = 10;
  pathRoundRect(ctx, r.x, r.y + 4, r.w, r.h - 4, 4);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb08a';
  pathRoundRect(ctx, r.x + 6, r.y, r.w - 12, 8, 2);
  ctx.fill();
  ctx.strokeStyle = '#ff9a6a';
  ctx.beginPath();
  ctx.moveTo(r.x + 8, r.y + 14);
  ctx.lineTo(r.x + r.w - 8, r.y + 14);
  ctx.stroke();
  ctx.restore();
}

export function drawLiftDoor(ctx, lift, platY) {
  const { x, y, w, h } = lift;
  ctx.fillStyle = '#2d3436';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  pathRoundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x + 4, platY, w - 8, 5);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 3;
  ctx.shadowColor = CYAN_GLOW;
  ctx.shadowBlur = 10;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 14);
  ctx.shadowBlur = 0;
  ctx.strokeRect(x + 12, y + 12, w - 24, h - 22);
  const grd = ctx.createLinearGradient(x, y + h, x, y + 20);
  grd.addColorStop(0, 'rgba(0, 210, 255, 0.55)');
  grd.addColorStop(1, 'rgba(0, 210, 255, 0.05)');
  ctx.fillStyle = grd;
  ctx.fillRect(x + 14, y + 24, w - 28, h - 36);
}

export function drawBullet(ctx, b) {
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN_GLOW;
  ctx.shadowBlur = b.hanging ? 12 : 5;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function drawRewindOverlay(ctx, logicW, trail, rewinding) {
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
    for (let i = 0; i < trail.length; i += 2) {
      const pt = trail[i];
      const a = 0.28 + (i / trail.length) * 0.4;
      ctx.save();
      ctx.translate(pt.sx, 0);
      ctx.globalAlpha = a;
      ctx.filter = 'sepia(1) saturate(4) hue-rotate(-25deg)';
      drawCourier(ctx, pt.footY, 1, { anim: 'fall' });
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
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