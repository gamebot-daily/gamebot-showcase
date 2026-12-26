/** Canvas renderer — Gritty Modern Ops (Urban V2) */
import { WORLD } from './sim.js';
import { buildingAt } from './urban-map.js';
import { createGrittyTextures, SHADOW } from './textures.js';

const BG = '#1a1d21';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');
  const tex = createGrittyTextures(ctx);
  const mapImg = new Image();
  let mapImgLoaded = false;
  mapImg.onload = () => {
    mapImgLoaded = true;
  };
  mapImg.src = new URL('./assets/urban-woods-map-bg.jpg', import.meta.url).href;
  if (mapImg.complete && mapImg.naturalWidth > 0) mapImgLoaded = true;

  const SPRITE_FILES = {
    friendlyInf: 'unit-friendly-infantry.png',
    enemyInf: 'unit-enemy-infantry.png',
    friendlyTank: 'unit-friendly-tank.png',
    enemyTank: 'unit-enemy-tank.png',
    atgm: 'unit-atgm-striker.png',
    truck: 'unit-supply-truck.png',
  };
  const spriteImgs = {};
  for (const [key, file] of Object.entries(SPRITE_FILES)) {
    const img = new Image();
    img.onload = () => {
      spriteImgs[key] = img;
    };
    img.onerror = () => {};
    img.src = new URL(`./assets/sprites/${file}`, import.meta.url).href;
    if (img.complete && img.naturalWidth > 0) spriteImgs[key] = img;
  }

  function spritesReady() {
    return Object.keys(SPRITE_FILES).every(
      (k) => spriteImgs[k]?.complete && spriteImgs[k].naturalWidth > 0
    );
  }

  function unitLabelLayout(center, tf) {
    const nameY = center.y - Math.max(14, 14 * tf.s);
    const pillY = nameY - 16;
    return { nameY, pillY };
  }

  function drawRotatedSprite(img, cx, cy, facing, sizeW, tf) {
    if (!img?.complete || !img.naturalWidth) return false;
    const sz = sizeW * tf.s;
    const sh = shadowOffset(tf);
    ctx.save();
    ctx.globalAlpha = SHADOW.alpha;
    ctx.translate(cx + sh.x, cy + sh.y);
    ctx.rotate(facing + Math.PI / 2);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, sz * 0.22, sz * 0.38, sz * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(facing + Math.PI / 2);
    ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    return true;
  }

  function resize(layout) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = layout.w * dpr;
    canvas.height = layout.h * dpr;
    canvas.style.width = `${layout.w}px`;
    canvas.style.height = `${layout.h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fogCanvas.width = layout.w * dpr;
    fogCanvas.height = layout.h * dpr;
    fogCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { dpr, ...layout };
  }

  function worldTransform(play, cam) {
    if (!cam) {
      const sx = play.w / WORLD.w;
      const sy = play.h / WORLD.h;
      const s = Math.min(sx, sy);
      const ox = play.x + (play.w - WORLD.w * s) * 0.5;
      const oy = play.y + (play.h - WORLD.h * s) * 0.5;
      return { s, ox, oy };
    }
    const s = cam.zoom;
    const cx = play.x + play.w / 2;
    const cy = play.y + play.h / 2;
    const ox = cx - cam.x * s;
    const oy = cy - cam.y * s;
    return { s, ox, oy, cam };
  }

  function toScreen(wx, wy, tf) {
    return { x: tf.ox + wx * tf.s, y: tf.oy + wy * tf.s };
  }

  function toWorld(sx, sy, tf) {
    return { x: (sx - tf.ox) / tf.s, y: (sy - tf.oy) / tf.s };
  }

  function shadowOffset(tf) {
    return { x: SHADOW.dx * 12 * tf.s, y: SHADOW.dy * 12 * tf.s };
  }

  function fillWorldPattern(tf, pattern, wx, wy, ww, wh) {
    ctx.save();
    ctx.fillStyle = pattern;
    ctx.fillRect(tf.ox + wx * tf.s, tf.oy + wy * tf.s, ww * tf.s, wh * tf.s);
    ctx.restore();
  }

  function cutawayBuildingIds(sim) {
    const ids = new Set();
    for (const f of sim.friendly) {
      if (sim.squadAlive(f) && f.elevation === 'indoors' && f.buildingId) ids.add(f.buildingId);
    }
    return ids;
  }

  function drawCrosswalk(tf, cx, cy, s) {
    const p = toScreen(cx, cy, tf);
    const stripe = 5 * tf.s;
    const span = 22 * tf.s;
    ctx.fillStyle = 'rgba(245,245,245,0.92)';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(p.x - span / 2, p.y + i * (stripe + 2) - stripe / 2, span, stripe);
    }
  }

  function drawJerseyBarrier(tf, bc) {
    const x = tf.ox + bc.x * tf.s;
    const y = tf.oy + bc.y * tf.s;
    const w = bc.w * tf.s;
    const h = bc.h * tf.s;
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.fillRect(x + sh.x, y + sh.y, w, h);
    const seg = Math.max(6, Math.floor(w / 14));
    for (let i = 0; i < seg; i++) {
      const sx = x + (w / seg) * i;
      ctx.fillStyle = i % 2 ? '#6a6e72' : '#c8c4bc';
      ctx.fillRect(sx, y, w / seg + 1, h);
      ctx.strokeStyle = '#4a4e52';
      ctx.strokeRect(sx, y, w / seg, h);
    }
  }

  function drawTrenchSandbags(tf, tr) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < tr.points.length - 1; i++) {
      const a = toScreen(tr.points[i].x, tr.points[i].y, tf);
      const b = toScreen(tr.points[i + 1].x, tr.points[i + 1].y, tf);
      const steps = Math.max(3, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / (10 * tf.s)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(px + 3 * tf.s, py + 4 * tf.s, 7 * tf.s, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#7a6e58';
        ctx.beginPath();
        ctx.arc(px, py, 7 * tf.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a5040';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawTree(tf, wx, wy, r) {
    const p = toScreen(wx, wy, tf);
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x + sh.x, p.y + sh.y + 4 * tf.s, r * tf.s * 1.1, r * tf.s * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d5c36';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a7038';
    ctx.beginPath();
    ctx.arc(p.x - 2 * tf.s, p.y - 2 * tf.s, r * tf.s * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBuildingRubble(tf, b) {
    const x = tf.ox + b.x * tf.s;
    const y = tf.oy + b.y * tf.s;
    const w = b.w * tf.s;
    const h = b.h * tf.s;
    ctx.fillStyle = 'rgba(40,28,22,0.35)';
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 14; i++) {
      const rx = x + ((b.x * 3 + i * 17) % 100) * (w / 100);
      const ry = y + ((b.y + i * 13) % 100) * (h / 100);
      ctx.fillStyle = '#6a6560';
      ctx.fillRect(rx, ry, 4 * tf.s, 3 * tf.s);
    }
    ctx.strokeStyle = '#4a4540';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#3a3530';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y);
    ctx.lineTo(x + w * 0.15, y - 8 * tf.s);
    ctx.moveTo(x + w * 0.7, y + h);
    ctx.lineTo(x + w * 0.75, y + h + 6 * tf.s);
    ctx.stroke();
  }

  function drawBuildingInterior(tf, b, s) {
    const x = tf.ox + b.x * tf.s;
    const y = tf.oy + b.y * tf.s;
    const w = b.w * tf.s;
    const h = b.h * tf.s;
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.fillRect(x + sh.x, y + sh.y, w, h);
    ctx.fillStyle = '#7a7268';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#9a8f82';
    ctx.fillRect(x + 3 * tf.s, y + 3 * tf.s, w - 6 * tf.s, h - 6 * tf.s);
    ctx.strokeStyle = '#5a544c';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + w * 0.35, y + 8 * tf.s, 2, h - 16 * tf.s);
    ctx.strokeRect(x + 8 * tf.s, y + h * 0.4, w - 16 * tf.s, 2);
    ctx.fillStyle = '#6a5c4a';
    ctx.fillRect(x + w - 18 * tf.s, y + 10 * tf.s, 12 * tf.s, h - 20 * tf.s);
    ctx.fillStyle = '#8a8078';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + w - 15 * tf.s, y + 14 * tf.s + i * 7 * tf.s, 6 * tf.s, 4 * tf.s);
    }
    ctx.fillStyle = '#5a5048';
    ctx.fillRect(x + 12 * tf.s, y + h - 18 * tf.s, 16 * tf.s, 10 * tf.s);
    ctx.fillStyle = '#6a6058';
    ctx.fillRect(x + w * 0.45, y + 14 * tf.s, 10 * tf.s, 8 * tf.s);
  }

  function drawBuildingRoof(tf, b, s) {
    const x = tf.ox + b.x * tf.s;
    const y = tf.oy + b.y * tf.s;
    const w = b.w * tf.s;
    const h = b.h * tf.s;
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.fillRect(x + sh.x, y + sh.y, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = tex.tarRoof;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#5a5e62';
    ctx.lineWidth = 3 * tf.s;
    ctx.strokeRect(x + 3 * tf.s, y + 3 * tf.s, w - 6 * tf.s, h - 6 * tf.s);
    ctx.fillStyle = '#6a6e72';
    ctx.fillRect(x + w * 0.15, y + h * 0.2, 14 * tf.s, 10 * tf.s);
    ctx.strokeStyle = '#4a4e52';
    ctx.strokeRect(x + w * 0.15, y + h * 0.2, 14 * tf.s, 10 * tf.s);
    ctx.strokeStyle = '#3a3e42';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + w * 0.22, y + h * 0.25, 3 * tf.s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#585c60';
    ctx.fillRect(x + w * 0.55, y + h * 0.15, 8 * tf.s, 8 * tf.s);
    ctx.fillStyle = 'rgba(180,200,220,0.5)';
    ctx.fillRect(x + w * 0.7, y + h * 0.55, 12 * tf.s, 8 * tf.s);
    ctx.fillStyle = '#4a4e52';
    ctx.fillRect(x + w - 20 * tf.s, y + 10 * tf.s, 14 * tf.s, 14 * tf.s);
    ctx.fillStyle = '#7a7e82';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(x + w - 18 * tf.s, y + 12 * tf.s + i * 3 * tf.s, 10 * tf.s, 2 * tf.s);
    }
    const door = toScreen(b.x + b.w * 0.5, b.y + b.h - 2, tf);
    ctx.fillStyle = '#2a3038';
    ctx.fillRect(door.x - 7 * tf.s, door.y - 9 * tf.s, 14 * tf.s, 10 * tf.s);
    ctx.restore();
  }

  function drawFriendlyHQ(tf, map) {
    const hq = map.hq;
    const cx = hq.x;
    const cy = hq.y;
    const r = hq.r + 28;
    const p = toScreen(cx, cy, tf);
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x + sh.x, p.y + sh.y, r * tf.s, r * tf.s * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    fillWorldPattern(tf, tex.concrete, cx - r, cy - r, r * 2, r * 2);
    ctx.strokeStyle = 'rgba(80,120,160,0.5)';
    ctx.setLineDash([6 * tf.s, 8 * tf.s]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (r - 4) * tf.s, (r - 4) * tf.s * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#6a7a88';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x - 20 * tf.s, p.y);
    ctx.lineTo(p.x + 20 * tf.s, p.y);
    ctx.moveTo(p.x, p.y - 16 * tf.s);
    ctx.lineTo(p.x, p.y + 16 * tf.s);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = cx + Math.cos(a) * (r - 6);
      const sy = cy + Math.sin(a) * (r - 6);
      const sp = toScreen(sx, sy, tf);
      ctx.fillStyle = '#6a6558';
      ctx.fillRect(sp.x - 4 * tf.s, sp.y - 3 * tf.s, 8 * tf.s, 6 * tf.s);
    }
    ctx.fillStyle = '#4a5a42';
    ctx.fillRect(p.x - 12 * tf.s, p.y + 10 * tf.s, 24 * tf.s, 14 * tf.s);
    ctx.fillStyle = '#5a6a50';
    ctx.fillRect(p.x - 10 * tf.s, p.y + 12 * tf.s, 20 * tf.s, 8 * tf.s);
    ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
    ctx.fillStyle = 'rgba(200,220,235,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('FRIENDLY HQ', p.x, p.y + r * tf.s + 14 * tf.s);
  }

  function drawHubTerrain(tf, map) {
    const hub = map.hub;
    const p = toScreen(hub.x, hub.y, tf);
    const sh = shadowOffset(tf);
    const hw = hub.r * 2.2;
    const hh = hub.r * 1.4;
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.fillRect(p.x - hw * tf.s + sh.x, p.y - hh * tf.s * 0.5 + sh.y, hw * 2 * tf.s, hh * tf.s);
    fillWorldPattern(tf, tex.concrete, hub.x - hw, hub.y - hh * 0.5, hw * 2, hh);
    ctx.strokeStyle = '#5a5058';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - hw * tf.s, p.y - hh * tf.s * 0.5, hw * 2 * tf.s, hh * tf.s);
    ctx.fillStyle = '#4a3038';
    ctx.fillRect(p.x - hub.r * 0.9 * tf.s, p.y - hub.r * 0.4 * tf.s, hub.r * 1.8 * tf.s, hub.r * 0.9 * tf.s);
    ctx.fillStyle = '#3a2828';
    ctx.fillRect(p.x + hub.r * 0.3 * tf.s, p.y + hub.r * 0.1 * tf.s, 12 * tf.s, 18 * tf.s);
    ctx.fillStyle = '#2a2020';
    ctx.beginPath();
    ctx.arc(p.x + hub.r * 0.55 * tf.s, p.y + hub.r * 0.25 * tf.s, 6 * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `800 ${Math.max(7, 8 * tf.s)}px system-ui`;
    ctx.fillStyle = 'rgba(220,180,180,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('ENEMY HUB', p.x, p.y - hub.r * 0.55 * tf.s);
  }

  function drawPaintedMap(tf) {
    const x = tf.ox;
    const y = tf.oy;
    const w = WORLD.w * tf.s;
    const h = WORLD.h * tf.s;
    ctx.fillStyle = BG;
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    if (mapImgLoaded && mapImg.naturalWidth > 0) {
      ctx.drawImage(mapImg, 0, 0, mapImg.naturalWidth, mapImg.naturalHeight, x, y, w, h);
    }
  }

  function buildingHighlightIds(sim, ui) {
    const ids = new Set(cutawayBuildingIds(sim));
    for (const f of sim.friendly) {
      if (sim.squadAlive(f) && f.elevation === 'rooftop' && f.buildingId) ids.add(f.buildingId);
    }
    if (ui?.drag?.active) {
      const b = buildingAt(sim.map, ui.drag.wx, ui.drag.wy);
      if (b && !b.rubble) ids.add(b.id);
    }
    return ids;
  }

  function drawBuildingTacticalOverlays(sim, tf, ui) {
    const highlight = buildingHighlightIds(sim, ui);
    for (const b of sim.map.buildings) {
      const x = tf.ox + b.x * tf.s;
      const y = tf.oy + b.y * tf.s;
      const w = b.w * tf.s;
      const h = b.h * tf.s;
      if (b.rubble) {
        ctx.fillStyle = 'rgba(18,14,12,0.55)';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(40,38,36,0.75)';
        for (let i = 0; i < 16; i++) {
          const rx = x + ((b.x + i * 19) % b.w) * tf.s;
          const ry = y + ((b.y + i * 23) % b.h) * tf.s;
          ctx.fillRect(rx, ry, 5 * tf.s, 4 * tf.s);
        }
        ctx.strokeStyle = 'rgba(80,70,65,0.7)';
        ctx.strokeRect(x, y, w, h);
        continue;
      }
      if (highlight.has(b.id)) {
        ctx.strokeStyle = 'rgba(120,200,255,0.82)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7 * tf.s, 5 * tf.s]);
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
        ctx.setLineDash([]);
      }
    }
  }

  function drawObjectiveMarkers(sim, tf) {
    const { hq, hub } = sim.map;
    const hp = toScreen(hq.x, hq.y, tf);
    const pulse = 0.55 + 0.25 * Math.sin(performance.now() / 280);
    if (sim.hub.hp <= 0) {
      ctx.strokeStyle = `rgba(90,240,140,${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, (hq.r + 14) * tf.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,200,100,0.16)';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(90,170,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, hq.r * tf.s, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (sim.hub.hp > 0) {
      const hubp = toScreen(hub.x, hub.y, tf);
      const hubPulse = 0.5 + 0.35 * Math.sin(performance.now() / 240);
      ctx.strokeStyle = `rgba(255,75,65,${hubPulse})`;
      ctx.lineWidth = 2.5 + hubPulse;
      ctx.beginPath();
      ctx.arc(hubp.x, hubp.y, (hub.r + 6) * tf.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(220,50,45,${0.1 + hubPulse * 0.08})`;
      ctx.beginPath();
      ctx.arc(hubp.x, hubp.y, hub.r * tf.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `bold ${Math.max(8, 9 * tf.s)}px system-ui`;
      ctx.fillStyle = 'rgba(255,150,130,0.95)';
      ctx.textAlign = 'center';
      ctx.fillText('NORTH HUB', hubp.x, hubp.y - (hub.r + 10) * tf.s);
    }
  }

  function drawExtractSouthBand(sim, tf) {
    if (sim.hub.hp > 0) return;
    const { map } = sim;
    const pulse = 0.55 + 0.3 * Math.sin(performance.now() / 300);
    const exY = tf.oy + map.extractY * tf.s;
    const top = exY - 22 * tf.s;
    ctx.fillStyle = `rgba(50,200,110,${0.06 + pulse * 0.06})`;
    ctx.fillRect(tf.ox, top, WORLD.w * tf.s, tf.oy + WORLD.h * tf.s - top);
    ctx.strokeStyle = `rgba(80,245,150,${0.65 + pulse * 0.25})`;
    ctx.setLineDash([10 * tf.s, 7 * tf.s]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tf.ox, exY);
    ctx.lineTo(tf.ox + WORLD.w * tf.s, exY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `bold ${Math.max(8, 9 * tf.s)}px system-ui`;
    ctx.fillStyle = `rgba(130,255,175,${0.85 + pulse * 0.15})`;
    ctx.textAlign = 'center';
    ctx.fillText('EXTRACT ZONE', tf.ox + WORLD.w * 0.5 * tf.s, exY - 10 * tf.s);
  }

  function drawReconDrones(sim, tf) {
    for (const d of sim.reconDrones || []) {
      const p = toScreen(d.x, d.y, tf);
      const center = d.phase === 'orbit' ? toScreen(d.tx, d.ty, tf) : p;
      const scanR = 260 * tf.s;
      if (d.phase === 'orbit') {
        const sweep = d.sweep || 0;
        ctx.strokeStyle = 'rgba(90,200,255,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(center.x, center.y, scanR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,190,80,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(center.x + Math.cos(sweep) * scanR, center.y + Math.sin(sweep) * scanR);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,190,80,0.08)';
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.arc(center.x, center.y, scanR, sweep - 0.45, sweep + 0.45);
        ctx.closePath();
        ctx.fill();
      }
      const ang = Math.atan2(d.ty - d.y, d.tx - d.x) - Math.PI / 2;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#3a4450';
      ctx.fillRect(-7 * tf.s, -5 * tf.s, 14 * tf.s, 10 * tf.s);
      ctx.fillStyle = '#5a6878';
      for (const ox of [-1, 1]) {
        ctx.fillRect(ox * 9 * tf.s, -9 * tf.s, 6 * tf.s, 3 * tf.s);
      }
      ctx.fillStyle = 'rgba(120,200,255,0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 3 * tf.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDroneIntelPings(sim, tf) {
    const pulse = 0.45 + 0.35 * Math.sin(performance.now() / 190);
    for (const e of sim.enemy) {
      if (!sim.squadAlive(e) || !(e.droneIntelT > 0)) continue;
      const p = toScreen(e.x, e.y, tf);
      const r = (16 + 7 * pulse) * tf.s;
      ctx.strokeStyle = `rgba(255,150,60,${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,70,55,${pulse * 0.85})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 8px system-ui';
      ctx.fillStyle = `rgba(255,210,140,${0.8 + pulse * 0.15})`;
      ctx.textAlign = 'center';
      ctx.fillText('INTEL', p.x, p.y - r - 6);
    }
  }

  function drawMapTerrain(sim, tf, ui) {
    const { map } = sim;
    drawPaintedMap(tf);
    drawBuildingTacticalOverlays(sim, tf, ui);
    drawObjectiveMarkers(sim, tf);
    drawExtractSouthBand(sim, tf);
    for (const tr of sim.trenches) drawTrenchSandbags(tf, tr);
    drawBuildingAccessories(map, tf);
  }

  function drawBuildingAccessories(map, tf) {
    for (const b of map.buildings) {
      if (b.rubble) continue;
      for (const d of b.doors || []) {
        const th = toScreen(d.threshold.x, d.threshold.y, tf);
        const w = 6 * tf.s;
        ctx.strokeStyle = 'rgba(255, 235, 200, 0.82)';
        ctx.lineWidth = Math.max(1, 1.5 * tf.s);
        ctx.beginPath();
        ctx.moveTo(th.x - w, th.y - w * 0.6);
        ctx.lineTo(th.x - w, th.y + w * 0.6);
        ctx.moveTo(th.x + w, th.y - w * 0.6);
        ctx.lineTo(th.x + w, th.y + w * 0.6);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 210, 140, 0.32)';
        ctx.fillRect(th.x - w * 0.45, th.y - 2 * tf.s, w * 0.9, 4 * tf.s);
      }
      if (b.hasRoof && b.stairs) {
        const p = toScreen(b.stairs.x, b.stairs.y, tf);
        ctx.fillStyle = 'rgba(210, 225, 240, 0.92)';
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(
            p.x - 7 * tf.s + i * 2 * tf.s,
            p.y - 5 * tf.s + i * 3 * tf.s,
            11 * tf.s,
            2.5 * tf.s
          );
        }
        ctx.strokeStyle = 'rgba(140, 160, 180, 0.6)';
        ctx.strokeRect(p.x - 8 * tf.s, p.y - 6 * tf.s, 12 * tf.s, 14 * tf.s);
      }
    }
  }

  function drawOrderPaths(sim, tf) {
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f) || !f.orderPath?.length || f.orderPath.length < 2) continue;
      ctx.strokeStyle = 'rgba(140, 200, 255, 0.72)';
      ctx.setLineDash([6 * tf.s, 5 * tf.s]);
      ctx.lineWidth = Math.max(1, 1.6 * tf.s);
      ctx.beginPath();
      const a = toScreen(f.orderPath[0].x, f.orderPath[0].y, tf);
      ctx.moveTo(a.x, a.y);
      for (let i = 1; i < f.orderPath.length; i++) {
        const p = toScreen(f.orderPath[i].x, f.orderPath[i].y, tf);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawHQ(sim, tf) {
    /* painted map + objective marker */
  }

  function drawHub(sim, tf, vis) {
    const { hub } = sim;
    if (hub.hp <= 0 || !vis.has('hub')) return;
    const p = toScreen(hub.x, hub.y, tf);
    ctx.fillStyle = '#c84848';
    const hpw = (hub.hp / hub.maxHp) * hub.r * 1.6 * tf.s;
    ctx.fillRect(p.x - hub.r * 0.8 * tf.s, p.y - hub.r * tf.s - 8 * tf.s, hpw, 4 * tf.s);
  }

  function truckHeading(tr) {
    const a = tr.path[tr.seg];
    const b = tr.path[Math.min(tr.seg + 1, tr.path.length - 1)];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  function drawMilCargoTruck(s, tf, team, ang) {
    const truckImg = spriteImgs.truck;
    if (drawRotatedSprite(truckImg, s.x, s.y, ang - Math.PI / 2, 34, tf)) {
      if (team !== 'friendly') {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(ang);
        ctx.strokeStyle = '#e04a4a';
        ctx.lineWidth = Math.max(2, 2.4 * tf.s);
        ctx.beginPath();
        ctx.moveTo(0, -10 * tf.s);
        ctx.lineTo(0, -18 * tf.s);
        ctx.moveTo(-5 * tf.s, -14 * tf.s);
        ctx.lineTo(0, -18 * tf.s);
        ctx.lineTo(5 * tf.s, -14 * tf.s);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const sh = shadowOffset(tf);
    ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
    ctx.save();
    ctx.translate(s.x + sh.x, s.y + sh.y);
    ctx.rotate(ang);
    ctx.fillRect(-16 * tf.s, -8 * tf.s, 32 * tf.s, 16 * tf.s);
    ctx.restore();
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ang);
    const friendly = team === 'friendly';
    ctx.fillStyle = friendly ? '#4a5c3a' : '#3a3438';
    ctx.fillRect(-16 * tf.s, -8 * tf.s, 32 * tf.s, 16 * tf.s);
    ctx.fillStyle = friendly ? '#2a3828' : '#1a181c';
    ctx.fillRect(-16 * tf.s, -8 * tf.s, 11 * tf.s, 16 * tf.s);
    ctx.fillStyle = 'rgba(60,80,90,0.85)';
    ctx.fillRect(-14 * tf.s, -6 * tf.s, 7 * tf.s, 6 * tf.s);
    ctx.fillStyle = friendly ? '#5a6a48' : '#4a3838';
    ctx.fillRect(-3 * tf.s, -7 * tf.s, 18 * tf.s, 14 * tf.s);
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(-1 * tf.s + i * 4 * tf.s, -7 * tf.s);
      ctx.lineTo(-1 * tf.s + i * 4 * tf.s, 7 * tf.s);
      ctx.stroke();
    }
    if (!friendly) {
      ctx.strokeStyle = '#aa4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(-15 * tf.s, -7 * tf.s, 30 * tf.s, 14 * tf.s);
    }
    ctx.restore();
  }

  function drawTrucks(sim, tf, teamFilter, vis) {
    for (const tr of sim.trucks) {
      if (tr.hp <= 0) continue;
      if (teamFilter && tr.team !== teamFilter) continue;
      if (tr.team === 'enemy' && !sim.isEnemyTruckVisible(tr)) continue;
      const p = sim.truckPos(tr);
      const s = toScreen(p.x, p.y, tf);
      drawMilCargoTruck(s, tf, tr.team, truckHeading(tr));
    }
  }

  function drawSupplyTrucks(sim, tf) {
    for (const st of sim.supplyTrucks || []) {
      if (!st.alive || st.hp <= 0) continue;
      const p = sim.supplyTruckPos(st);
      const route = sim.supplyRoute;
      let ang = -Math.PI / 2;
      if (route.length >= 2) {
        const a = route[0];
        const b = route[1];
        ang = Math.atan2(b.y - a.y, b.x - a.x);
      }
      drawMilCargoTruck(toScreen(p.x, p.y, tf), tf, 'friendly', ang);
    }
  }

  function squadTag(sq) {
    if (sq.id === 's1') return '1ST';
    if (sq.id === 's2') return '2ND';
    if (sq.recon) return 'RCN';
    if (sq.id === 'tnk') return 'TNK';
    if (sq.id === 'atgm' || sq.atgm) return 'ATGM';
    if (sq.id === 'e-tnk') return 'E-TNK';
    if (sq.id === 'e-tnk-2') return 'E-T2';
    return sq.label?.slice(0, 4).toUpperCase() || 'SQD';
  }

  function enemySeen(sq, vis) {
    return (
      vis.has(sq.id) ||
      sq.revealedT > 0 ||
      sq.droneIntelT > 0 ||
      (sq.guard && vis.has('hub'))
    );
  }

  function drawSelectionRing(cx, cy, tf, isTank) {
    const r = (isTank ? 24 : 15) * tf.s;
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.95)';
    ctx.lineWidth = Math.max(1.5, 2.2 * tf.s);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210, 175, 85, 0.7)';
    ctx.lineWidth = Math.max(1, 1.2 * tf.s);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3.5 * tf.s, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawTacRing(cx, cy, r, color, tf) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * tf.s, r * tf.s * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSoldier(px, py, facing, team, tf) {
    const col = team === 'friendly' ? 'rgba(70,150,220,0.55)' : 'rgba(220,80,70,0.5)';
    const img = team === 'friendly' ? spriteImgs.friendlyInf : spriteImgs.enemyInf;
    if (drawRotatedSprite(img, px, py, facing, 14, tf)) return;
    drawTacRing(px, py, 9, col, tf);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(facing + Math.PI / 2);
    ctx.fillStyle = team === 'friendly' ? '#2a3848' : '#3a2828';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5 * tf.s, 3 * tf.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team === 'friendly' ? '#4a6078' : '#5a4040';
    ctx.beginPath();
    ctx.arc(0, -3 * tf.s, 2.8 * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1818';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2 * tf.s, 0);
    ctx.lineTo(8 * tf.s, 1 * tf.s);
    ctx.stroke();
    ctx.restore();
  }

  function microBars(center, sq, tf, team) {
    const living = sq.soldiers.filter((s) => s.hp > 0);
    if (!living.length) return;
    const bw = 22 * tf.s;
    const x = center.x - bw / 2;
    const y = center.y + (sq.isTank ? 24 : 18) * tf.s;
    const hpMax = sq.isTank ? (sq.enemy ? 58 : sq.atgm ? 48 : 75) : 5;
    let hpRatio = 0;
    if (sq.isTank) hpRatio = Math.min(1, Math.max(0, living[0].hp / hpMax));
    else hpRatio = Math.min(1, living.reduce((a, s) => a + s.hp, 0) / (living.length * hpMax));
    const ammoRatio = Math.min(
      1,
      living.reduce((a, s) => a + s.ammo / s.ammoMax, 0) / living.length
    );
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, bw + 2, 5);
    ctx.fillStyle = team === 'friendly' ? '#6fcf97' : '#ff6b5b';
    ctx.fillRect(x, y, bw * hpRatio, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y + 4, bw, 2);
    ctx.fillStyle = '#f2b134';
    ctx.fillRect(x, y + 4, bw * ammoRatio, 2);
  }

  function drawTank(sq, sim, tf, team, vis, showPill, selectedId) {
    if (!sim.squadAlive(sq) || !sq.isTank) return;
    if (team === 'enemy' && !enemySeen(sq, vis)) return;
    const center = toScreen(sq.x, sq.y, tf);
    const { nameY, pillY } = unitLabelLayout(center, tf);
    const ringCol = team === 'friendly' ? 'rgba(70,160,255,0.65)' : 'rgba(255,90,80,0.6)';
    drawTacRing(center.x, center.y, 18, ringCol, tf);
    const spriteKey = sq.atgm && team === 'friendly' ? 'atgm' : team === 'friendly' ? 'friendlyTank' : 'enemyTank';
    const sizeW = sq.atgm ? 26 : 30;
    if (!drawRotatedSprite(spriteImgs[spriteKey], center.x, center.y, sq.facing, sizeW, tf)) {
      const sh = shadowOffset(tf);
      ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha})`;
      ctx.save();
      ctx.translate(center.x + sh.x, center.y + sh.y);
      ctx.rotate(sq.facing + Math.PI / 2);
      ctx.fillRect(-15 * tf.s, -11 * tf.s, 30 * tf.s, 22 * tf.s);
      ctx.restore();
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(sq.facing + Math.PI / 2);
      if (sq.atgm && team === 'friendly') {
        ctx.fillStyle = '#3d4a52';
        ctx.fillRect(-11 * tf.s, -7 * tf.s, 22 * tf.s, 14 * tf.s);
        ctx.fillStyle = '#556068';
        ctx.fillRect(-8 * tf.s, -5 * tf.s, 16 * tf.s, 10 * tf.s);
        ctx.fillStyle = '#7a858c';
        ctx.fillRect(-4 * tf.s, -3 * tf.s, 6 * tf.s, 6 * tf.s);
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(2 * tf.s, -2 * tf.s, 12 * tf.s, 4 * tf.s);
        ctx.fillRect(8 * tf.s, -4 * tf.s, 5 * tf.s, 8 * tf.s);
      } else {
        ctx.fillStyle = team === 'friendly' ? '#3a4a58' : '#4a3030';
        ctx.fillRect(-14 * tf.s, -10 * tf.s, 8 * tf.s, 20 * tf.s);
        ctx.fillRect(6 * tf.s, -10 * tf.s, 8 * tf.s, 20 * tf.s);
        ctx.fillStyle = team === 'friendly' ? '#4a5a68' : '#5a3838';
        ctx.fillRect(-10 * tf.s, -9 * tf.s, 20 * tf.s, 18 * tf.s);
        ctx.fillStyle = team === 'friendly' ? '#5a6a78' : '#6a4040';
        ctx.fillRect(-7 * tf.s, -8 * tf.s, 14 * tf.s, 12 * tf.s);
        ctx.fillStyle = '#2a3038';
        ctx.fillRect(6 * tf.s, -2 * tf.s, 18 * tf.s, 4 * tf.s);
      }
      ctx.restore();
    }
    ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = team === 'friendly' ? '#d8eeff' : '#ffd4cc';
    ctx.fillText(squadTag(sq), center.x, nameY);
    microBars(center, sq, tf, team);
    if (team === 'enemy' && sq.tacCallout && enemySeen(sq, vis)) {
      drawPill(center.x, pillY, sq.tacCallout, '#ffb4a8');
    }
    if (showPill && team === 'friendly') {
      if (sq.tacCallout) drawPill(center.x, pillY, sq.tacCallout, tacCalloutColor(sq.tacCallout));
      else if (sq.hullDown) drawPill(center.x, pillY, 'HULL-DOWN', '#6fcf97');
      else if (sq.inWoods) drawPill(center.x, pillY, 'WOODS', '#8faa6e');
      else if (sq.cover) drawPill(center.x, pillY, 'COVER', '#6fcf97');
      else if (sq.pinned) drawPill(center.x, pillY, 'PINNED', '#e9c46a');
    }
    if (team === 'enemy' && sq.noAmmo) drawPill(center.x, pillY, 'NO AMMO', '#888');
    if (team === 'friendly' && sq.id === selectedId) drawSelectionRing(center.x, center.y, tf, true);
  }

  function drawSquad(sq, sim, tf, team, vis, showPill, selectedId) {
    if (!sim.squadAlive(sq)) return;
    if (sq.isTank) {
      drawTank(sq, sim, tf, team, vis, showPill, selectedId);
      return;
    }
    if (team === 'enemy' && !enemySeen(sq, vis)) return;
    const center = toScreen(sq.x, sq.y, tf);
    const { nameY, pillY } = unitLabelLayout(center, tf);
    if (sq.elevation === 'indoors' && team === 'friendly') {
      const living = sim.livingSoldiers(sq);
      const offsets = sim.soldierOffsets(living.length, 1, 0, sim.SOLDIER_SPREAD);
      living.forEach((_, i) => {
        const o = offsets[i] || { ox: 0, oy: 0 };
        drawSoldier(center.x + o.ox * tf.s * 2, center.y + o.oy * tf.s * 2, sq.facing, team, tf);
      });
      ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d8eeff';
      ctx.fillText(squadTag(sq), center.x, nameY);
      microBars(center, sq, tf, team);
      if (showPill) drawPill(center.x, pillY, 'INDOORS', '#6fcf97');
      if (sq.id === selectedId) drawSelectionRing(center.x, center.y, tf, false);
      return;
    }
    const living = sim.livingSoldiers(sq);
    const offsets = sim.soldierOffsets(living.length, 1, 0, sim.SOLDIER_SPREAD);
    living.forEach((_, i) => {
      const o = offsets[i] || { ox: 0, oy: 0 };
      drawSoldier(center.x + o.ox * tf.s * 2, center.y + o.oy * tf.s * 2, sq.facing, team, tf);
    });

    ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = team === 'friendly' ? '#d8eeff' : '#ffd4cc';
    ctx.fillText(squadTag(sq), center.x, nameY);
    microBars(center, sq, tf, team);

    if (sq.elevation === 'rooftop') {
      const sh = shadowOffset(tf);
      ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha * 0.6})`;
      ctx.beginPath();
      ctx.ellipse(center.x + sh.x, center.y + 16 * tf.s + sh.y, 14 * tf.s, 5 * tf.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (team === 'enemy' && sq.tacCallout && enemySeen(sq, vis)) {
      drawPill(center.x, pillY, sq.tacCallout, '#ffb4a8');
    }
    if (showPill && team === 'friendly') {
      if (sq.tacCallout) drawPill(center.x, pillY, sq.tacCallout, tacCalloutColor(sq.tacCallout));
      else if (sq.stairTimer > 0) drawPill(center.x, pillY, 'STAIRS', '#c9e4ff');
      else if (sq.elevation === 'rooftop') drawPill(center.x, pillY, 'ROOFTOP', '#9ad0ff');
      else if (sq.inWoods) drawPill(center.x, pillY, 'WOODS', '#8faa6e');
      else if (sq.cover) drawPill(center.x, pillY, 'COVER', '#6fcf97');
      else if (sq.pinned) drawPill(center.x, pillY, 'PINNED', '#e9c46a');
    }
    if (team === 'enemy' && sq.lowAmmo && !sq.tacCallout) drawPill(center.x, pillY, 'LOW AMMO', '#888');
    if (team === 'enemy' && sq.noAmmo && !sq.tacCallout && !sq.lowAmmo) drawPill(center.x, pillY, 'NO AMMO', '#888');
    if (team === 'friendly' && sq.id === selectedId) drawSelectionRing(center.x, center.y, tf, false);
  }

  function tacCalloutColor(text) {
    if (!text) return '#9ad0ff';
    if (text.includes('INCOMING') || text.includes('EVADE')) return '#ff7a6a';
    if (text.includes('FALLBACK') || text.includes('COVER') || text.includes('PINNED') || text.includes('TAKING')) {
      return '#e9b44a';
    }
    return '#9ad0ff';
  }

  function drawPill(x, y, text, color) {
    ctx.font = 'bold 8px system-ui';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - tw / 2 - 5, y - 8, tw + 10, 13);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 2);
  }

  function drawFX(sim, tf, layers) {
    const drawTracer = (tr) => {
      const a = toScreen(tr.x0, tr.y0, tf);
      const b = toScreen(tr.x1, tr.y1, tf);
      ctx.strokeStyle = tr.atgm
        ? 'rgba(255,210,160,0.98)'
        : tr.team === 'friendly'
          ? 'rgba(160,220,255,0.95)'
          : 'rgba(255,180,120,0.9)';
      ctx.lineWidth = tr.atgm ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    const drawFlash = (f) => {
      const p = toScreen(f.x, f.y, tf);
      const r = (f.big ? 22 : f.muzzle ? 16 : 11) * (f.t / 0.3) * tf.s;
      if (f.muzzle) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(3, r));
        g.addColorStop(0, 'rgba(255,250,200,1)');
        g.addColorStop(1, 'rgba(255,180,60,0)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = f.big ? 'rgba(255,200,80,0.8)' : 'rgba(255,200,80,0.6)';
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2);
      ctx.fill();
    };
    const drawGhost = (g) => {
      const p = toScreen(g.x, g.y, tf);
      ctx.fillStyle = `rgba(220,230,255,${Math.min(0.85, g.t / 2.5)})`;
      ctx.font = `bold ${15 * tf.s}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('?', p.x, p.y);
    };

    if (layers === 'ghosts') {
      for (const g of sim.ghosts) drawGhost(g);
      return;
    }
    if (layers === 'tracers') {
      for (const tr of sim.tracers) drawTracer(tr);
      for (const f of sim.flashes) drawFlash(f);
      for (const e of sim.explosions) {
        const p = toScreen(e.x, e.y, tf);
        const prog = 1 - e.t / (e.big ? 1.2 : 0.85);
        const r = (e.big ? 48 : 32) * prog * tf.s;
        ctx.fillStyle = 'rgba(30,28,26,0.5)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(4, r));
        g.addColorStop(0, `rgba(255,255,240,${e.t * 0.9})`);
        g.addColorStop(0.4, `rgba(255,140,40,${e.t * 0.7})`);
        g.addColorStop(1, 'rgba(120,40,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, r), 0, Math.PI * 2);
        ctx.fill();
      }
      for (const s of sim.strikes) {
        const p = toScreen(s.x, s.y, tf);
        ctx.strokeStyle = 'rgba(255,80,60,0.75)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, (2.2 - s.t) * 22 * tf.s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  function composeFog(sim, tf, layout) {
    const w = layout.w;
    const h = layout.h;
    fogCtx.setTransform(1, 0, 0, 1, 0, 0);
    fogCtx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
    const dpr = fogCanvas.width / w;
    fogCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fogCtx.fillStyle = 'rgba(15, 24, 34, 0.16)';
    fogCtx.fillRect(0, 0, w, h);
    fogCtx.globalCompositeOperation = 'destination-out';
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f)) continue;
      const p = toScreen(f.x, f.y, tf);
      const rad = sim.squadVision(f) * tf.s * 0.92;
      fogCtx.fillStyle = 'rgba(0,0,0,1)';
      fogCtx.beginPath();
      fogCtx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      fogCtx.fill();
    }
    fogCtx.globalCompositeOperation = 'source-over';
  }

  function blitFog(layout) {
    ctx.drawImage(fogCanvas, 0, 0, layout.w, layout.h);
  }

  function drawVisionRings(sim, tf) {
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f)) continue;
      const p = toScreen(f.x, f.y, tf);
      const rad = sim.squadVision(f) * tf.s * 0.92;
      ctx.strokeStyle = 'rgba(92, 180, 220, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawLastKnown(sim, tf, vis) {
    for (const e of sim.enemy) {
      if (!sim.squadAlive(e)) continue;
      if (vis.has(e.id)) continue;
      const lk = sim.lastKnown.get(e.id);
      if (!lk) continue;
      const p = toScreen(lk.x, lk.y, tf);
      ctx.strokeStyle = 'rgba(255, 110, 95, 0.55)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12 * tf.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 120, 100, 0.75)';
      ctx.font = `bold ${13 * tf.s}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('?', p.x, p.y + 4);
    }
    if (!sim.trucks.some((t) => t.team === 'enemy' && t.hp > 0 && sim.isEnemyTruckVisible(t))) {
      const lk = sim.lastKnown.get('enemy-truck');
      if (lk) {
        const p = toScreen(lk.x, lk.y, tf);
        ctx.fillStyle = 'rgba(255, 120, 100, 0.7)';
        ctx.font = `bold ${12 * tf.s}px system-ui`;
        ctx.textAlign = 'center';
        ctx.fillText('?T', p.x, p.y);
      }
    }
  }

  function drawDrag(sim, tf, drag) {
    if (!drag.active) return;
    const a = { x: drag.sx, y: drag.sy };
    let wx = drag.wx;
    let wy = drag.wy;
    const snap = sim.snapCover(wx, wy);
    if (snap) {
      wx = snap.x;
      wy = snap.y;
      const p = toScreen(wx, wy, tf);
      ctx.strokeStyle = 'rgba(110,207,151,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14 * tf.s, 0, Math.PI * 2);
      ctx.stroke();
    }
    const b = toScreen(wx, wy, tf);
    ctx.strokeStyle = 'rgba(150,200,255,0.85)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawTrenchPreview(tf, screenPts) {
    if (!screenPts?.length) return;
    ctx.strokeStyle = 'rgba(160,140,100,0.85)';
    ctx.lineWidth = 6 * tf.s;
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();
  }

  function drawSmoke(sim, tf) {
    for (const s of sim.smokeClouds || []) {
      const p = toScreen(s.x, s.y, tf);
      const alpha = Math.min(0.75, 0.28 + s.t / 18);
      for (let layer = 0; layer < 3; layer++) {
        const off = layer * 6 * tf.s;
        const r = (s.r + layer * 8) * tf.s;
        const grd = ctx.createRadialGradient(p.x + off, p.y - off, 4, p.x, p.y, r);
        grd.addColorStop(0, `rgba(248,248,248,${alpha})`);
        grd.addColorStop(0.5, `rgba(200,205,210,${alpha * 0.5})`);
        grd.addColorStop(1, 'rgba(180,185,190,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(p.x + off * 0.3, p.y - off * 0.2, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawEnemySupplyIntel(sim, tf) {
    const path = sim.map.enemyTruckRoute;
    if (!path?.length) return;
    ctx.setLineDash([10 * tf.s, 7 * tf.s]);
    ctx.strokeStyle = sim.enemySupplyDeniedT > 0 ? 'rgba(180,80,70,0.45)' : 'rgba(255,70,60,0.62)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const p0 = toScreen(path[0].x, path[0].y, tf);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < path.length; i++) {
      const p = toScreen(path[i].x, path[i].y, tf);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const mid = path[(path.length / 2) | 0];
    const lbl = toScreen(mid.x + 20, mid.y, tf);
    ctx.font = `bold ${Math.max(6, 7 * tf.s)}px system-ui`;
    ctx.fillStyle = 'rgba(255,120,100,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('ENEMY SUPPLY ROUTE', lbl.x, lbl.y - 10 * tf.s);
  }

  function drawSupplyRoute(sim, tf) {
    const route = sim.supplyRoute;
    if (!route?.length) return;
    ctx.setLineDash([8 * tf.s, 6 * tf.s]);
    ctx.strokeStyle = 'rgba(255, 190, 70, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const p0 = toScreen(route[0].x, route[0].y, tf);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < route.length; i++) {
      const p = toScreen(route[i].x, route[i].y, tf);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const fd = sim.forwardDrop;
    const c = toScreen(fd.x, fd.y, tf);
    ctx.strokeStyle = 'rgba(255, 200, 90, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, fd.r * tf.s, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSupplyDropZone(sim, tf) {
    const fd = sim.forwardDrop;
    const c = toScreen(fd.x, fd.y, tf);
    ctx.fillStyle = 'rgba(255, 210, 100, 0.2)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, fd.r * tf.s * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a5038';
    ctx.fillRect(c.x - 10 * tf.s, c.y - 8 * tf.s, 20 * tf.s, 14 * tf.s);
    ctx.fillStyle = '#6a6848';
    ctx.fillRect(c.x - 8 * tf.s, c.y - 10 * tf.s, 16 * tf.s, 4 * tf.s);
    ctx.strokeStyle = '#3a3830';
    ctx.strokeRect(c.x - 10 * tf.s, c.y - 8 * tf.s, 20 * tf.s, 14 * tf.s);
    ctx.font = `bold ${7 * tf.s}px system-ui`;
    ctx.fillStyle = 'rgba(255,230,160,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('SUPPLY DROP', c.x, c.y - fd.r * tf.s - 6 * tf.s);
    for (const p of sim.ammoPulses || []) {
      const s = toScreen(p.x, p.y, tf);
      ctx.fillStyle = `rgba(120,220,140,${p.t})`;
      ctx.font = `bold ${9 * tf.s}px system-ui`;
      ctx.fillText('+AMMO', s.x, s.y - 18 * tf.s);
    }
  }

  function drawStrikePreviews(sim, tf, ui) {
    for (const a of sim.artyPending || []) {
      const p = toScreen(a.x, a.y, tf);
      const r = (a.blind ? 44 : 22) * tf.s;
      ctx.strokeStyle = 'rgba(255, 120, 60, 0.85)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (ui.airPreview) {
      const a = ui.airPreview;
      ctx.strokeStyle = 'rgba(180, 220, 255, 0.85)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x0, a.y0);
      ctx.lineTo(a.x1, a.y1);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const run of sim.airRuns || []) {
      const jx = run.x0 + (run.x1 - run.x0) * run.jet;
      const jy = run.y0 + (run.y1 - run.y0) * run.jet;
      const p = toScreen(jx, jy, tf);
      const ang = Math.atan2(run.y1 - run.y0, run.x1 - run.x0);
      const sh = shadowOffset(tf);
      ctx.fillStyle = `rgba(0,0,0,${SHADOW.alpha * 0.5})`;
      ctx.save();
      ctx.translate(p.x + sh.x * 2, p.y + sh.y * 2);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-18 * tf.s, 0);
      ctx.lineTo(14 * tf.s, -10 * tf.s);
      ctx.lineTo(14 * tf.s, 10 * tf.s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(190,200,210,0.95)';
      ctx.beginPath();
      ctx.moveTo(-16 * tf.s, 0);
      ctx.lineTo(12 * tf.s, -9 * tf.s);
      ctx.lineTo(12 * tf.s, 9 * tf.s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(120,130,140,0.9)';
      ctx.fillRect(-6 * tf.s, -12 * tf.s, 4 * tf.s, 24 * tf.s);
      ctx.restore();
    }
    for (const s of sim.strikes || []) {
      if (s.team !== 'enemy' || s.t <= 0) continue;
      const p = toScreen(s.x, s.y, tf);
      const total = s.totalT || 2.8;
      const prog = 1 - s.t / total;
      const r = (38 + prog * 22) * tf.s;
      ctx.fillStyle = `rgba(255,40,40,${0.12 + prog * 0.18})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,70,70,0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,140,140,0.75)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (0.35 + prog * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
      ctx.fillStyle = 'rgba(255,120,110,0.95)';
      ctx.textAlign = 'center';
      ctx.fillText(s.label || 'INCOMING ARTY', p.x, p.y - r - 6 * tf.s);
    }
    for (const run of sim.enemyAirRuns || []) {
      if (run.t > 3.2) continue;
      const a = toScreen(run.x0, run.y0, tf);
      const b = toScreen(run.x1, run.y1, tf);
      ctx.strokeStyle = 'rgba(255,70,70,0.85)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
      ctx.fillStyle = 'rgba(255,100,90,0.95)';
      ctx.textAlign = 'center';
      ctx.fillText(run.label || 'ENEMY AIR', (a.x + b.x) / 2, (a.y + b.y) / 2 - 12 * tf.s);
      if (run.t > 3.0) {
        const jx = run.x0 + (run.x1 - run.x0) * run.jet;
        const jy = run.y0 + (run.y1 - run.y0) * run.jet;
        const p = toScreen(jx, jy, tf);
        const ang = Math.atan2(run.y1 - run.y0, run.x1 - run.x0);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(80,80,85,0.95)';
        ctx.beginPath();
        ctx.moveTo(-14 * tf.s, 0);
        ctx.lineTo(10 * tf.s, -8 * tf.s);
        ctx.lineTo(10 * tf.s, 8 * tf.s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function frame(sim, layout, ui) {
    const play = layout.play;
    resize(layout);
    const tf = worldTransform(play, ui.cam);

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, layout.w, layout.h);

    const vis = sim.visibleEnemyToFriendly();

    drawMapTerrain(sim, tf, ui);
    drawSmoke(sim, tf);
    drawSupplyRoute(sim, tf);
    drawEnemySupplyIntel(sim, tf);
    drawHub(sim, tf, vis);
    drawTrucks(sim, tf, 'enemy', vis);
    for (const e of sim.enemy) drawSquad(e, sim, tf, 'enemy', vis, false, null);

    composeFog(sim, tf, layout);
    blitFog(layout);
    drawVisionRings(sim, tf);

    drawHQ(sim, tf);
    drawSupplyDropZone(sim, tf);
    drawSupplyTrucks(sim, tf);
    for (const f of sim.friendly) drawSquad(f, sim, tf, 'friendly', vis, true, ui.selectedId);

    drawReconDrones(sim, tf);
    drawFX(sim, tf, 'tracers');
    drawFX(sim, tf, 'ghosts');
    drawLastKnown(sim, tf, vis);
    drawDroneIntelPings(sim, tf);

    if (ui.trenchPts?.length) drawTrenchPreview(tf, ui.trenchScreen);
    if (ui.supplyScreen?.length >= 2) drawTrenchPreview(tf, ui.supplyScreen);
    drawOrderPaths(sim, tf);
    drawDrag(sim, tf, ui.drag);
    drawStrikePreviews(sim, tf, ui);

    return { tf, play };
  }

  function samplePixel(sx, sy, layout) {
    const dpr = canvas.width / layout.w;
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(sx * dpr)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(sy * dpr)));
    const d = ctx.getImageData(x, y, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  }

  function isMapReady() {
    return mapImgLoaded && mapImg.naturalWidth > 0;
  }

  return {
    frame,
    toWorld,
    toScreen,
    worldTransform,
    resize,
    samplePixel,
    isMapReady,
    spritesReady,
    unitLabelLayout,
  };
}