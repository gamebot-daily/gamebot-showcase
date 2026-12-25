/** Canvas renderer — tactical placeholder shapes */
import { WORLD } from './sim.js';

const BG = '#8a9a72';
const GROUND = '#9dad84';
const FRIENDLY_DOT = '#60b8ff';
const ENEMY_DOT = '#ff6b5b';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');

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

  function mapLabel(x, y, text, tf) {
    const p = toScreen(x, y, tf);
    ctx.font = `600 ${Math.max(8, 9 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(55, 65, 50, 0.65)';
    ctx.fillText(text, p.x, p.y);
  }

  function drawMapTerrain(sim, tf) {
    const { map } = sim;
    ctx.fillStyle = '#8f9d7a';
    ctx.fillRect(tf.ox - 200, tf.oy - 200, WORLD.w * tf.s + 400, WORLD.h * tf.s + 400);
    ctx.fillStyle = GROUND;
    ctx.fillRect(tf.ox, tf.oy, WORLD.w * tf.s, WORLD.h * tf.s);

    const strokeLine = (x0, y0, x1, y1, color, width) => {
      const a = toScreen(x0, y0, tf);
      const b = toScreen(x1, y1, tf);
      ctx.strokeStyle = color;
      ctx.lineWidth = width * tf.s;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    for (const sy of map.avenues.ew) {
      strokeLine(40, sy, WORLD.w - 40, sy, '#4a4f55', 22);
      strokeLine(40, sy, WORLD.w - 40, sy, '#5e656d', 14);
    }
    for (const sx of map.avenues.ns) {
      strokeLine(sx, 60, sx, WORLD.h - 60, '#4a4f55', 18);
      strokeLine(sx, 60, sx, WORLD.h - 60, '#5e656d', 11);
    }

    const pl = map.plaza;
    ctx.fillStyle = '#7a8478';
    ctx.fillRect(tf.ox + pl.x * tf.s, tf.oy + pl.y * tf.s, pl.w * tf.s, pl.h * tf.s);

    const pk = map.park;
    ctx.fillStyle = '#5a8a58';
    ctx.fillRect(tf.ox + pk.x * tf.s, tf.oy + pk.y * tf.s, pk.w * tf.s, pk.h * tf.s);
    for (let i = 0; i < 8; i++) {
      const tx = pk.x + 18 + (i % 4) * 28;
      const ty = pk.y + 20 + Math.floor(i / 4) * 40;
      const p = toScreen(tx, ty, tf);
      ctx.fillStyle = '#3d7040';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 * tf.s, 0, Math.PI * 2);
      ctx.fill();
    }

    const road = (pts, color, width = 10) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * tf.s;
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
    road(map.mainRoad, '#525a60', 12);
    road(map.backRoad, '#454c52', 9);
    road(map.eastHighway, '#5a5048', 10);

    for (const bc of map.barricades || []) {
      ctx.fillStyle = '#7a7a78';
      ctx.fillRect(tf.ox + bc.x * tf.s, tf.oy + bc.y * tf.s, bc.w * tf.s, bc.h * tf.s);
      ctx.strokeStyle = '#4a4a48';
      ctx.strokeRect(tf.ox + bc.x * tf.s, tf.oy + bc.y * tf.s, bc.w * tf.s, bc.h * tf.s);
    }

    for (const b of map.buildings) {
      const fill = b.rubble ? '#6a6560' : '#8c959e';
      ctx.fillStyle = fill;
      ctx.fillRect(tf.ox + b.x * tf.s, tf.oy + b.y * tf.s, b.w * tf.s, b.h * tf.s);
      ctx.strokeStyle = b.rubble ? '#4a4540' : '#5a6470';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tf.ox + b.x * tf.s, tf.oy + b.y * tf.s, b.w * tf.s, b.h * tf.s);
      if (!b.rubble) {
        ctx.strokeStyle = '#6a7580';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(
          tf.ox + (b.x + 4) * tf.s,
          tf.oy + (b.y + 4) * tf.s,
          (b.w - 8) * tf.s,
          (b.h - 8) * tf.s
        );
        ctx.setLineDash([]);
        const door = toScreen(b.x + b.w * 0.5, b.y + b.h - 4, tf);
        ctx.fillStyle = '#3a4048';
        ctx.fillRect(door.x - 6 * tf.s, door.y - 8 * tf.s, 12 * tf.s, 10 * tf.s);
        const stairs = toScreen(b.x + b.w - 14, b.y + 14, tf);
        ctx.fillStyle = 'rgba(180, 200, 220, 0.85)';
        ctx.font = `bold ${Math.max(7, 8 * tf.s)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.fillText('▲', stairs.x, stairs.y + 3);
      }
      mapLabel(b.x + b.w / 2, b.y + b.h / 2, b.label, tf);
    }

    const hq = map.hq;
    const hqp = toScreen(hq.x, hq.y, tf);
    ctx.fillStyle = 'rgba(70, 100, 140, 0.35)';
    ctx.beginPath();
    ctx.arc(hqp.x, hqp.y, (hq.r + 30) * tf.s, 0, Math.PI * 2);
    ctx.fill();
    mapLabel(hq.x, hq.y + hq.r + 18, 'FRIENDLY STAGING', tf);

    const hub = map.hub;
    const hp = toScreen(hub.x, hub.y, tf);
    ctx.fillStyle = '#7a6868';
    ctx.fillRect(hp.x - hub.r * tf.s, hp.y - hub.r * 0.55 * tf.s, hub.r * 2 * tf.s, hub.r * 1.1 * tf.s);
    ctx.strokeStyle = '#5a4048';
    ctx.lineWidth = 2;
    ctx.strokeRect(hp.x - hub.r * tf.s, hp.y - hub.r * 0.55 * tf.s, hub.r * 2 * tf.s, hub.r * 1.1 * tf.s);
    ctx.font = `bold ${Math.max(8, 9 * tf.s)}px system-ui`;
    ctx.fillStyle = 'rgba(60, 40, 40, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('SUPPLY HUB', hp.x, hp.y + 4);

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

  function drawHQ(sim, tf) {
    const hq = toScreen(sim.map.hq.x, sim.map.hq.y, tf);
    ctx.fillStyle = '#2d5a8a';
    ctx.beginPath();
    ctx.arc(hq.x, hq.y, sim.map.hq.r * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9ad0ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#b8dcff';
    ctx.font = `bold ${Math.max(9, 10 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('HQ', hq.x, hq.y + 3);
  }

  function drawHub(sim, tf, vis) {
    const { hub } = sim;
    if (hub.hp <= 0) return;
    if (!vis.has('hub')) return;
    const p = toScreen(hub.x, hub.y, tf);
    ctx.fillStyle = '#6a3038';
    ctx.fillRect(p.x - hub.r * tf.s, p.y - hub.r * 0.6 * tf.s, hub.r * 2 * tf.s, hub.r * 1.2 * tf.s);
    ctx.strokeStyle = '#ff8888';
    ctx.strokeRect(p.x - hub.r * tf.s, p.y - hub.r * 0.6 * tf.s, hub.r * 2 * tf.s, hub.r * 1.2 * tf.s);
    ctx.fillStyle = '#c84848';
    const hpw = (hub.hp / hub.maxHp) * hub.r * 1.6 * tf.s;
    ctx.fillRect(p.x - hub.r * 0.8 * tf.s, p.y - hub.r * tf.s - 6, hpw, 4);
    ctx.fillStyle = '#ddd';
    ctx.font = `${9 * tf.s}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText('HUB', p.x, p.y + 4);
  }

  function drawTrucks(sim, tf, teamFilter, vis) {
    for (const tr of sim.trucks) {
      if (tr.hp <= 0) continue;
      if (teamFilter && tr.team !== teamFilter) continue;
      if (tr.team === 'enemy' && !sim.isEnemyTruckVisible(tr)) continue;
      const p = sim.truckPos(tr);
      const s = toScreen(p.x, p.y, tf);
      const friendly = tr.team === 'friendly';
      ctx.fillStyle = friendly ? '#3d6b4a' : '#7a3f2e';
      ctx.fillRect(s.x - 15 * tf.s, s.y - 9 * tf.s, 30 * tf.s, 18 * tf.s);
      ctx.fillStyle = friendly ? '#7ee8a0' : '#ff9a5a';
      ctx.fillRect(s.x - 15 * tf.s, s.y - 9 * tf.s, 12 * tf.s, 10 * tf.s);
      ctx.fillStyle = friendly ? '#a8f0ff' : '#ffc070';
      ctx.fillRect(s.x - 4 * tf.s, s.y - 11 * tf.s, 10 * tf.s, 5 * tf.s);
    }
  }

  function squadTag(sq) {
    if (sq.id === 's1') return '1ST';
    if (sq.id === 's2') return '2ND';
    if (sq.recon) return 'RCN';
    if (sq.id === 'tnk') return 'TNK';
    if (sq.id === 'e-tnk') return 'E-TNK';
    return sq.label?.slice(0, 3).toUpperCase() || 'SQD';
  }

  function microBars(center, sq, tf, team) {
    const living = sq.soldiers.filter((s) => s.hp > 0);
    if (!living.length) return;
    const bw = 24 * tf.s;
    const x = center.x - bw / 2;
    const y = center.y + (sq.isTank ? 22 : 20) * tf.s;
    const hpMax = sq.isTank ? (sq.enemy ? 58 : 75) : 5;
    let hpRatio = 0;
    if (sq.isTank) hpRatio = Math.min(1, Math.max(0, living[0].hp / hpMax));
    else hpRatio = Math.min(1, living.reduce((a, s) => a + s.hp, 0) / (living.length * hpMax));
    const ammoRatio = Math.min(
      1,
      living.reduce((a, s) => a + s.ammo / s.ammoMax, 0) / living.length
    );
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, bw, 3);
    ctx.fillStyle = team === 'friendly' ? '#6fcf97' : '#ff6b5b';
    ctx.fillRect(x, y, bw * hpRatio, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y + 4, bw, 2);
    ctx.fillStyle = '#f2b134';
    ctx.fillRect(x, y + 4, bw * ammoRatio, 2);
  }

  function drawTank(sq, sim, tf, team, vis, showPill) {
    if (!sim.squadAlive(sq) || !sq.isTank) return;
    if (team === 'enemy' && !vis.has(sq.id)) return;
    const center = toScreen(sq.x, sq.y, tf);
    const col = team === 'friendly' ? '#6ab8ff' : '#ff6b5b';
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(sq.facing + Math.PI / 2);
    ctx.fillStyle = team === 'friendly' ? '#3d5a78' : '#6a3838';
    ctx.fillRect(-14 * tf.s, -10 * tf.s, 28 * tf.s, 20 * tf.s);
    ctx.fillStyle = col;
    ctx.fillRect(-8 * tf.s, -14 * tf.s, 16 * tf.s, 10 * tf.s);
    ctx.restore();
    ctx.font = `bold ${Math.max(8, 9 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = team === 'friendly' ? '#d8eeff' : '#ffd4cc';
    ctx.fillText(squadTag(sq), center.x, center.y - 18 * tf.s);
    microBars(center, sq, tf, team);
    if (showPill && team === 'friendly') {
      if (sq.hullDown) drawPill(center.x, center.y - 28 * tf.s, 'HULL-DOWN', '#6fcf97');
      else if (sq.cover) drawPill(center.x, center.y - 28 * tf.s, 'COVER', '#6fcf97');
      else if (sq.pinned) drawPill(center.x, center.y - 28 * tf.s, 'PINNED', '#e9c46a');
    }
    if (team === 'enemy' && sq.noAmmo) drawPill(center.x, center.y - 28 * tf.s, 'NO AMMO', '#888');
  }

  function drawSquad(sq, sim, tf, team, vis, showPill) {
    if (!sim.squadAlive(sq)) return;
    if (sq.isTank) {
      drawTank(sq, sim, tf, team, vis, showPill);
      return;
    }
    if (team === 'enemy') {
      const seen = vis.has(sq.id) || (sq.guard && vis.has('hub'));
      if (!seen) return;
    }

    const center = toScreen(sq.x, sq.y, tf);
    const living = sim.livingSoldiers(sq);
    const offsets = sim.soldierOffsets(living.length, 1, 0, sim.SOLDIER_SPREAD);
    const col = team === 'friendly' ? FRIENDLY_DOT : ENEMY_DOT;

    ctx.strokeStyle = team === 'friendly' ? 'rgba(96, 184, 255, 0.85)' : 'rgba(255, 107, 91, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 17 * tf.s, 0, Math.PI * 2);
    ctx.stroke();

    living.forEach((_, i) => {
      const o = offsets[i] || { ox: 0, oy: 0 };
      const px = center.x + o.ox * tf.s * 2;
      const py = center.y + o.oy * tf.s * 2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 4 * tf.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team === 'friendly' ? '#e8f6ff' : '#ffd0c8';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    const fx = Math.cos(sq.facing) * 12 * tf.s;
    const fy = Math.sin(sq.facing) * 12 * tf.s;
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(center.x + fx, center.y + fy);
    ctx.stroke();

    ctx.font = `bold ${Math.max(8, 9 * tf.s)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = team === 'friendly' ? '#d8eeff' : '#ffd4cc';
    ctx.fillText(squadTag(sq), center.x, center.y - 12 * tf.s);

    microBars(center, sq, tf, team);

    if (sq.elevation === 'rooftop') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y + 14 * tf.s, 16 * tf.s, 6 * tf.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (showPill && team === 'friendly') {
      if (sq.elevation === 'rooftop') drawPill(center.x, center.y - 28 * tf.s, 'ROOFTOP', '#9ad0ff');
      else if (sq.elevation === 'indoors') drawPill(center.x, center.y - 28 * tf.s, 'INDOORS', '#6fcf97');
      else if (sq.cover) drawPill(center.x, center.y - 24 * tf.s, 'COVER', '#6fcf97');
      else if (sq.pinned) drawPill(center.x, center.y - 24 * tf.s, 'PINNED', '#e9c46a');
    }
    if (team === 'enemy' && sq.noAmmo) {
      drawPill(center.x, center.y - 24 * tf.s, 'NO AMMO', '#888');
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

  function drawFX(sim, tf, layers) {
    const drawTracer = (tr) => {
      const a = toScreen(tr.x0, tr.y0, tf);
      const b = toScreen(tr.x1, tr.y1, tf);
      ctx.strokeStyle = tr.team === 'friendly' ? 'rgba(120,200,255,0.9)' : 'rgba(255,160,120,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    const drawFlash = (f) => {
      const p = toScreen(f.x, f.y, tf);
      const r = (f.big ? 18 : f.muzzle ? 14 : 10) * (f.t / 0.3) * tf.s;
      ctx.fillStyle = f.muzzle ? 'rgba(255,240,120,0.95)' : 'rgba(255,200,80,0.75)';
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
      ctx.strokeStyle = 'rgba(92, 160, 210, 0.42)';
      ctx.lineWidth = 1.25;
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
    ctx.strokeStyle = 'rgba(180,150,100,0.8)';
    ctx.lineWidth = 6 * tf.s;
    ctx.beginPath();
    ctx.moveTo(screenPts[0].x, screenPts[0].y);
    for (let i = 1; i < screenPts.length; i++) ctx.lineTo(screenPts[i].x, screenPts[i].y);
    ctx.stroke();
  }

  function drawSmoke(sim, tf) {
    for (const s of sim.smokeClouds || []) {
      const p = toScreen(s.x, s.y, tf);
      const grd = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, s.r * tf.s);
      grd.addColorStop(0, `rgba(245, 245, 245, ${Math.min(0.72, 0.35 + s.t / 24)})`);
      grd.addColorStop(1, 'rgba(200, 205, 210, 0.02)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s.r * tf.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(sim, layout, ui) {
    const play = layout.play;
    resize(layout);
    const tf = worldTransform(play, ui.cam);

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, layout.w, layout.h);

    const vis = sim.visibleEnemyToFriendly();

    drawMapTerrain(sim, tf);
    drawSmoke(sim, tf);
    drawSupplyRoute(sim, tf);
    drawHub(sim, tf, vis);
    drawTrucks(sim, tf, 'enemy', vis);
    for (const e of sim.enemy) drawSquad(e, sim, tf, 'enemy', vis, false);

    composeFog(sim, tf, layout);
    blitFog(layout);
    drawVisionRings(sim, tf);

    drawHQ(sim, tf);
    drawSupplyTrucks(sim, tf);
    for (const f of sim.friendly) drawSquad(f, sim, tf, 'friendly', vis, true);

    drawFX(sim, tf, 'tracers');
    drawFX(sim, tf, 'ghosts');
    drawLastKnown(sim, tf, vis);

    if (ui.trenchPts?.length) drawTrenchPreview(tf, ui.trenchScreen);
    if (ui.supplyScreen?.length >= 2) drawTrenchPreview(tf, ui.supplyScreen);
    drawDrag(sim, tf, ui.drag);
    drawStrikePreviews(sim, tf, ui);

    return { tf, play };
  }

  function drawSupplyRoute(sim, tf) {
    const route = sim.supplyRoute;
    if (!route?.length) return;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(240, 180, 60, 0.55)';
    ctx.lineWidth = 3;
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
    ctx.fillStyle = 'rgba(255, 220, 100, 0.25)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, fd.r * tf.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 200, 80, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 230, 140, 0.9)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 8 * tf.s, 0, Math.PI * 2);
    ctx.fill();
    for (const p of sim.ammoPulses || []) {
      const s = toScreen(p.x, p.y, tf);
      ctx.fillStyle = `rgba(120,220,140,${p.t})`;
      ctx.font = `bold ${10 * tf.s}px system-ui`;
      ctx.fillText('+AMMO', s.x, s.y - 18 * tf.s);
    }
  }

  function drawSupplyTrucks(sim, tf) {
    for (const st of sim.supplyTrucks || []) {
      if (!st.alive || st.hp <= 0) continue;
      const p = sim.supplyTruckPos(st);
      const s = toScreen(p.x, p.y, tf);
      ctx.fillStyle = '#3d6b4a';
      ctx.fillRect(s.x - 14 * tf.s, s.y - 8 * tf.s, 28 * tf.s, 16 * tf.s);
      ctx.fillStyle = '#9ef0b0';
      ctx.fillRect(s.x - 14 * tf.s, s.y - 8 * tf.s, 10 * tf.s, 9 * tf.s);
      ctx.fillStyle = '#c8ffff';
      ctx.fillRect(s.x - 3 * tf.s, s.y - 10 * tf.s, 9 * tf.s, 5 * tf.s);
    }
  }

  function drawStrikePreviews(sim, tf, ui) {
    for (const a of sim.artyPending || []) {
      const p = toScreen(a.x, a.y, tf);
      const r = (a.blind ? 44 : 22) * tf.s;
      ctx.strokeStyle = 'rgba(255, 120, 60, 0.8)';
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
      ctx.fillStyle = 'rgba(200, 230, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 10 * tf.s);
      ctx.lineTo(p.x + 14 * tf.s, p.y + 6 * tf.s);
      ctx.lineTo(p.x - 10 * tf.s, p.y + 4 * tf.s);
      ctx.closePath();
      ctx.fill();
    }
  }

  function samplePixel(sx, sy, layout) {
    const dpr = canvas.width / layout.w;
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(sx * dpr)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(sy * dpr)));
    const d = ctx.getImageData(x, y, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  }

  return { frame, toWorld, toScreen, worldTransform, resize, samplePixel };
}