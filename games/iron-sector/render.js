/** Canvas renderer — tactical placeholder shapes */
import { WORLD } from './sim.js';

const BG = '#12181f';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize(layout) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = layout.w * dpr;
    canvas.height = layout.h * dpr;
    canvas.style.width = `${layout.w}px`;
    canvas.style.height = `${layout.h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { dpr, ...layout };
  }

  function worldTransform(play) {
    const sx = play.w / WORLD.w;
    const sy = play.h / WORLD.h;
    const s = Math.min(sx, sy);
    const ox = play.x + (play.w - WORLD.w * s) * 0.5;
    const oy = play.y + (play.h - WORLD.h * s) * 0.5;
    return { s, ox, oy };
  }

  function toScreen(wx, wy, tf) {
    return { x: tf.ox + wx * tf.s, y: tf.oy + wy * tf.s };
  }

  function toWorld(sx, sy, tf) {
    return { x: (sx - tf.ox) / tf.s, y: (sy - tf.oy) / tf.s };
  }

  function drawMap(sim, tf, vis) {
    const { map } = sim;
    const r = map.ridge;
    ctx.fillStyle = '#2a3542';
    ctx.fillRect(tf.ox + r.x0 * tf.s, tf.oy + (r.y - 6) * tf.s, (r.x1 - r.x0) * tf.s, (r.thick + 12) * tf.s);
    ctx.strokeStyle = '#4a5a6a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tf.ox + r.x0 * tf.s, tf.oy + r.y * tf.s);
    ctx.lineTo(tf.ox + r.x1 * tf.s, tf.oy + r.y * tf.s);
    ctx.stroke();

    ctx.fillStyle = '#1a3d28';
    const w = map.woods;
    ctx.fillRect(tf.ox + w.x * tf.s, tf.oy + w.y * tf.s, w.w * tf.s, w.h * tf.s);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = `rgba(30,${70 + i * 4},45,0.85)`;
      ctx.fillRect(tf.ox + (w.x + 8 + i * 11) * tf.s, tf.oy + (w.y + 20) * tf.s, 6 * tf.s, (w.h - 40) * tf.s);
    }

    ctx.fillStyle = '#3a3f48';
    for (const ru of map.ruins) {
      ctx.fillRect(tf.ox + ru.x * tf.s, tf.oy + ru.y * tf.s, ru.w * tf.s, ru.h * tf.s);
      ctx.strokeStyle = '#5a6270';
      ctx.strokeRect(tf.ox + ru.x * tf.s, tf.oy + ru.y * tf.s, ru.w * tf.s, ru.h * tf.s);
    }

    const road = (pts, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 10 * tf.s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const p0 = toScreen(pts[0].x, pts[0].y, tf);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const p = toScreen(pts[i].x, pts[i].y, tf);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    };
    road(map.mainRoad, '#3d4a55');
    road(map.backRoad, '#2e383f');
    road(map.eastHighway, '#4a4035');

    const hq = toScreen(map.hq.x, map.hq.y, tf);
    ctx.fillStyle = '#2d5a8a';
    ctx.beginPath();
    ctx.arc(hq.x, hq.y, map.hq.r * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7eb8ff';
    ctx.font = `${Math.max(9, 10 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('HQ', hq.x, hq.y + 3);

    if (sim.phase === 'extract') {
      ctx.strokeStyle = 'rgba(100,220,140,0.7)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tf.ox, tf.oy + map.extractY * tf.s);
      ctx.lineTo(tf.ox + WORLD.w * tf.s, tf.oy + map.extractY * tf.s);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const tr of sim.trenches) {
      ctx.strokeStyle = '#5a4a38';
      ctx.lineWidth = 8 * tf.s;
      ctx.beginPath();
      const p0 = toScreen(tr.points[0].x, tr.points[0].y, tf);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < tr.points.length; i++) {
        const p = toScreen(tr.points[i].x, tr.points[i].y, tf);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  function drawHub(sim, tf, vis) {
    const { hub } = sim;
    if (hub.hp <= 0) return;
    const seen = vis.has('hub');
    if (!seen) return;
    const p = toScreen(hub.x, hub.y, tf);
    ctx.fillStyle = '#6a3038';
    ctx.fillRect(p.x - hub.r * tf.s, p.y - hub.r * 0.6 * tf.s, hub.r * 2 * tf.s, hub.r * 1.2 * tf.s);
    ctx.fillStyle = '#c84848';
    const hpw = (hub.hp / hub.maxHp) * hub.r * 1.6 * tf.s;
    ctx.fillRect(p.x - hub.r * 0.8 * tf.s, p.y - hub.r * tf.s - 6, hpw, 4);
    ctx.fillStyle = '#ddd';
    ctx.font = `${9 * tf.s}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('HUB', p.x, p.y + 4);
  }

  function drawTrucks(sim, tf) {
    for (const tr of sim.trucks) {
      if (tr.hp <= 0) continue;
      const p = sim.truckPos(tr);
      const s = toScreen(p.x, p.y, tf);
      ctx.fillStyle = tr.team === 'friendly' ? '#4a7c59' : '#8a4a3a';
      ctx.fillRect(s.x - 14 * tf.s, s.y - 8 * tf.s, 28 * tf.s, 16 * tf.s);
    }
  }

  function drawSquad(sq, sim, tf, team, vis, showPill) {
    if (!sim.squadAlive(sq)) return;
    const living = sim.livingSoldiers(sq);
    if (team === 'enemy') {
      const seen = vis.has(sq.id) || (sq.guard && vis.has('hub'));
      if (!seen) return;
    }

    const center = toScreen(sq.x, sq.y, tf);
    const offsets = sim.soldierOffsets(living.length, 1, 0, sim.SOLDIER_SPREAD);
    const col = team === 'friendly' ? '#5cb3ff' : '#e86a5c';

    ctx.fillStyle = team === 'friendly' ? 'rgba(45,90,140,0.35)' : 'rgba(120,45,40,0.3)';
    ctx.beginPath();
    ctx.arc(center.x, center.y, 16 * tf.s, 0, Math.PI * 2);
    ctx.fill();

    living.forEach((_, i) => {
      const o = offsets[i] || { ox: 0, oy: 0 };
      const px = center.x + o.ox * tf.s * 2;
      const py = center.y + o.oy * tf.s * 2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 3.5 * tf.s, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    const fx = Math.cos(sq.facing) * 12 * tf.s;
    const fy = Math.sin(sq.facing) * 12 * tf.s;
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(center.x + fx, center.y + fy);
    ctx.stroke();

    if (showPill && team === 'friendly') {
      if (sq.cover) drawPill(center.x, center.y - 22 * tf.s, 'COVER', '#6fcf97');
      else if (sq.pinned) drawPill(center.x, center.y - 22 * tf.s, 'PINNED', '#e9c46a');
    }
    if (team === 'enemy' && sq.noAmmo) {
      drawPill(center.x, center.y - 22 * tf.s, 'NO AMMO', '#888');
    }
  }

  function drawPill(x, y, text, color) {
    ctx.font = 'bold 9px system-ui';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - tw / 2 - 5, y - 8, tw + 10, 14);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 2);
  }

  function drawFX(sim, tf) {
    for (const tr of sim.tracers) {
      const a = toScreen(tr.x0, tr.y0, tf);
      const b = toScreen(tr.x1, tr.y1, tf);
      ctx.strokeStyle = tr.team === 'friendly' ? 'rgba(120,200,255,0.85)' : 'rgba(255,160,120,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const f of sim.flashes) {
      const p = toScreen(f.x, f.y, tf);
      const r = (f.big ? 18 : f.muzzle ? 14 : 10) * (f.t / 0.3) * tf.s;
      ctx.fillStyle = f.muzzle ? 'rgba(255,240,120,0.9)' : 'rgba(255,200,80,0.7)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of sim.ghosts) {
      const p = toScreen(g.x, g.y, tf);
      ctx.fillStyle = `rgba(200,200,220,${Math.min(0.7, g.t / 2.5)})`;
      ctx.font = `bold ${14 * tf.s}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('?', p.x, p.y);
    }
    for (const e of sim.explosions) {
      const p = toScreen(e.x, e.y, tf);
      const r = (1 - e.t / 1) * 35 * tf.s;
      ctx.fillStyle = `rgba(255,120,40,${e.t})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, r), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of sim.strikes) {
      const p = toScreen(s.x, s.y, tf);
      ctx.strokeStyle = 'rgba(255,80,60,0.7)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (2.2 - s.t) * 20 * tf.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawFog(sim, tf, play, vis) {
    ctx.fillStyle = 'rgba(18, 24, 31, 0.42)';
    ctx.fillRect(play.x, play.y, play.w, play.h);

    ctx.globalCompositeOperation = 'destination-out';
    for (const f of sim.friendly) {
      if (!sim.squadAlive(f)) continue;
      const p = toScreen(f.x, f.y, tf);
      const grad = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, f.vision * tf.s * 0.85);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, f.vision * tf.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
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

  function drawTrenchPreview(tf, points, screenPts) {
    if (points.length < 1) return;
    ctx.strokeStyle = 'rgba(180,150,100,0.8)';
    ctx.lineWidth = 6 * tf.s;
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();
  }

  function frame(sim, layout, ui) {
    const play = layout.play;
    resize(layout);
    const tf = worldTransform(play);

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, layout.w, layout.h);

  const vis = sim.visibleEnemyToFriendly();
  drawMap(sim, tf, vis);
  drawHub(sim, tf, vis);
  drawTrucks(sim, tf);
  for (const e of sim.enemy) drawSquad(e, sim, tf, 'enemy', vis, false);
  for (const f of sim.friendly) drawSquad(f, sim, tf, 'friendly', vis, true);
  drawFX(sim, tf);
  drawFog(sim, tf, play, vis);
  if (ui.trenchPts?.length) drawTrenchPreview(tf, ui.trenchPts, ui.trenchScreen);
  drawDrag(sim, tf, ui.drag);

    return { tf, play };
  }

  return { frame, toWorld, toScreen, worldTransform, resize };
}