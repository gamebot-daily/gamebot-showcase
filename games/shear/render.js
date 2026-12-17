/* SHEAR renderer — DPR canvas, letterboxed 360×640 world, cosmetic 4px split. */
(function (global) {
  'use strict';

  const WORLD_W = 360;
  const WORLD_H = 640;

  function create(canvas) {
    const ctx = canvas.getContext('2d');

    function layout() {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H) || 1;
      const ox = (rect.width - WORLD_W * scale) / 2;
      const oy = (rect.height - WORLD_H * scale) / 2;
      const dpr = Math.max(1, Math.min(3, global.devicePixelRatio || 1));
      return { rect: rect, scale: scale, ox: ox, oy: oy, dpr: dpr };
    }

    function resize() {
      const L = layout();
      const w = Math.max(1, Math.round(L.rect.width * L.dpr));
      const h = Math.max(1, Math.round(L.rect.height * L.dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function toWorld(clientX, clientY) {
      const L = layout();
      return {
        x: (clientX - L.rect.left - L.ox) / L.scale,
        y: (clientY - L.rect.top - L.oy) / L.scale
      };
    }

    function sx(L, x) { return L.ox + x * L.scale; }
    function sy(L, y) { return L.oy + y * L.scale; }

    function clipHalf(L, line, side) {
      const px = sx(L, line.x);
      const py = sy(L, line.y);
      const big = 8000;
      ctx.beginPath();
      ctx.moveTo(px - line.tx * big, py - line.ty * big);
      ctx.lineTo(px + line.tx * big, py + line.ty * big);
      ctx.lineTo(px + line.tx * big + line.nx * side * big, py + line.ty * big + line.ny * side * big);
      ctx.lineTo(px - line.tx * big + line.nx * side * big, py - line.ty * big + line.ny * side * big);
      ctx.closePath();
      ctx.clip();
    }

    function arenaPath(L) {
      ctx.beginPath();
      ctx.rect(L.ox, L.oy, WORLD_W * L.scale, WORLD_H * L.scale);
    }

    function drawFloor(L) {
      arenaPath(L);
      ctx.fillStyle = '#0c0e13';
      ctx.fill();
      ctx.save();
      arenaPath(L);
      ctx.clip();
      ctx.strokeStyle = 'rgba(190, 210, 225, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 40; x < WORLD_W; x += 40) {
        ctx.moveTo(sx(L, x), sy(L, 0));
        ctx.lineTo(sx(L, x), sy(L, WORLD_H));
      }
      for (let y = 40; y < WORLD_H; y += 40) {
        ctx.moveTo(sx(L, 0), sy(L, y));
        ctx.lineTo(sx(L, WORLD_W), sy(L, y));
      }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(230, 193, 90, 0.28)';
      ctx.lineWidth = 2;
      arenaPath(L);
      ctx.stroke();
    }

    function drawPit(L, p, pulse) {
      const x = sx(L, p.x), y = sy(L, p.y), r = p.r * L.scale;
      const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * (1.15 + pulse * 0.08));
      g.addColorStop(0, 'rgba(255, 210, 250, 0.95)');
      g.addColorStop(0.28, 'rgba(255, 70, 140, 0.9)');
      g.addColorStop(0.62, 'rgba(150, 40, 255, 0.55)');
      g.addColorStop(1, 'rgba(80, 0, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(8, 0, 16, 0.82)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawRocket(L, e) {
      const x = sx(L, e.x), y = sy(L, e.y);
      const ang = Math.atan2(e.vy || 0, e.vx || 1);
      const speed = Math.hypot(e.vx || 0, e.vy || 0) || 1;
      const tx = (e.vx || 1) / speed, ty = (e.vy || 0) / speed;
      ctx.strokeStyle = 'rgba(120, 245, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - tx * 16 * L.scale, y - ty * 16 * L.scale);
      ctx.stroke();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = '#d9fbff';
      ctx.strokeStyle = '#3df0ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const r = (e.r || 11) * L.scale;
      ctx.moveTo(r, 0);
      ctx.lineTo(-r * 0.7, r * 0.55);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.7, -r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawMech(L, e, boss) {
      const x = sx(L, e.x), y = sy(L, e.y);
      const r = e.r * L.scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      const n = boss ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = boss ? '#2a2416' : '#1a1d24';
      ctx.fill();
      ctx.lineWidth = boss ? 3 : 2;
      ctx.strokeStyle = boss ? '#e6c15a' : '#8d93a3';
      ctx.stroke();
      if (boss) {
        ctx.strokeStyle = 'rgba(230, 193, 90, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function clipLine(x, y, dx, dy) {
      const ts = [];
      function add(t) {
        const px = x + dx * t, py = y + dy * t;
        if (px >= -0.01 && px <= WORLD_W + 0.01 && py >= -0.01 && py <= WORLD_H + 0.01) ts.push(t);
      }
      if (Math.abs(dx) > 1e-8) { add(-x / dx); add((WORLD_W - x) / dx); }
      if (Math.abs(dy) > 1e-8) { add(-y / dy); add((WORLD_H - y) / dy); }
      if (ts.length < 2) return null;
      ts.sort(function (a, b) { return a - b; });
      const t0 = ts[0], t1 = ts[ts.length - 1];
      return { x1: x + dx * t0, y1: y + dy * t0, x2: x + dx * t1, y2: y + dy * t1 };
    }

    function drawBeam(L, b) {
      const seg = clipLine(b.x, b.y, b.dx, b.dy);
      if (!seg) return;
      const firing = b.phase === 'firing';
      ctx.save();
      ctx.strokeStyle = firing ? 'rgba(255, 42, 60, 0.95)' : 'rgba(255, 42, 60, 0.75)';
      ctx.lineWidth = (firing ? (b.half || 9) * 2 : 2) * L.scale * (firing ? 0.45 : 1);
      if (!firing) ctx.setLineDash([7, 7]);
      ctx.lineCap = 'round';
      if (firing) {
        ctx.shadowColor = '#ff2a3c';
        ctx.shadowBlur = 16;
      }
      ctx.beginPath();
      ctx.moveTo(sx(L, seg.x1), sy(L, seg.y1));
      ctx.lineTo(sx(L, seg.x2), sy(L, seg.y2));
      ctx.stroke();
      if (firing) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 230, 230, 0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawSeam(L, line, alpha, width) {
      const seg = clipLine(line.x, line.y, line.tx, line.ty);
      if (!seg) return;
      const grd = ctx.createLinearGradient(sx(L, seg.x1), sy(L, seg.y1), sx(L, seg.x2), sy(L, seg.y2));
      grd.addColorStop(0, 'rgba(61, 240, 255, ' + alpha + ')');
      grd.addColorStop(1, 'rgba(230, 193, 90, ' + alpha + ')');
      ctx.strokeStyle = grd;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx(L, seg.x1), sy(L, seg.y1));
      ctx.lineTo(sx(L, seg.x2), sy(L, seg.y2));
      ctx.stroke();
    }

    function drawCore(L, s) {
      const x = sx(L, s.core.x), y = sy(L, s.core.y);
      const r = s.core.r * L.scale;
      const flash = s.invuln > 0 ? (0.45 + 0.55 * Math.abs(Math.sin(s.fxAge * 28))) : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = flash;
      ctx.fillStyle = '#e8fbff';
      ctx.strokeStyle = '#3df0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
        const px = Math.cos(a) * r, py = Math.sin(a) * r * 1.05;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawCountdown(L, s) {
      if (!s.splitActive) return;
      const x = sx(L, s.core.x), y = sy(L, s.core.y);
      const u = Math.max(0, s.shearLeft / s.shearMax);
      ctx.save();
      ctx.strokeStyle = 'rgba(61, 240, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#3df0ff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, 26 * L.scale, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawPreview(L, s) {
      if (!s.splitActive || !s.line) return;
      ctx.save();
      ctx.setLineDash([3, 6]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(232, 246, 255, 0.75)';
      const movers = s.rockets.concat(s.mechs, s.pits);
      if (s.boss && s.boss.alive) movers.push(s.boss);
      for (let i = 0; i < s.beams.length; i++) movers.push(s.beams[i]);
      for (let i = 0; i < movers.length; i++) {
        const e = movers[i];
        if (s.sides[e.id] !== s.slideSide || s.slideSide === 0) continue;
        const x0 = e.x - s.line.tx * s.slideDist;
        const y0 = e.y - s.line.ty * s.slideDist;
        const x1 = e.x + s.line.tx * 36;
        const y1 = e.y + s.line.ty * 36;
        ctx.beginPath();
        ctx.moveTo(sx(L, x0), sy(L, y0));
        ctx.lineTo(sx(L, x1), sy(L, y1));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      /* Intersection markers where a live body meets a pit or a beam. */
      ctx.strokeStyle = '#e6c15a';
      ctx.lineWidth = 2;
      function mark(x, y) {
        const px = sx(L, x), py = sy(L, y);
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      const bodies = s.rockets.concat(s.mechs);
      if (s.boss && s.boss.alive) bodies.push(s.boss);
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        for (let k = 0; k < s.pits.length; k++) {
          const p = s.pits[k];
          if (Math.hypot(a.x - p.x, a.y - p.y) <= (a.r || 10) + p.r) mark(a.x, a.y);
        }
        for (let k = 0; k < s.beams.length; k++) {
          const b = s.beams[k];
          const seg = clipLine(b.x, b.y, b.dx, b.dy);
          if (!seg) continue;
          const dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
          const l2 = dx * dx + dy * dy || 1;
          let t = ((a.x - seg.x1) * dx + (a.y - seg.y1) * dy) / l2;
          t = Math.max(0, Math.min(1, t));
          const qx = seg.x1 + t * dx, qy = seg.y1 + t * dy;
          if (Math.hypot(a.x - qx, a.y - qy) <= (a.r || 10) + (b.half || 9)) mark(a.x, a.y);
        }
      }
      ctx.restore();
    }

    function withSide(L, s, side, fn) {
      ctx.save();
      if (s.splitActive && s.line && side !== 0) {
        clipHalf(L, s.line, side);
        ctx.translate(s.line.nx * 2 * side, s.line.ny * 2 * side);
      }
      fn();
      ctx.restore();
    }

    function draw(s) {
      resize();
      const L = layout();
      const mag = s.shake || 0;
      const shx = Math.sin(s.fxAge * 90) * mag;
      const shy = Math.cos(s.fxAge * 70) * mag;
      ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
      ctx.clearRect(0, 0, L.rect.width, L.rect.height);
      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, L.rect.width, L.rect.height);
      ctx.save();
      ctx.translate(shx, shy);

      const pulse = 0.5 + 0.5 * Math.sin(s.fxAge * 3);

      if (s.splitActive && s.line) {
        withSide(L, s, -1, function () { drawFloor(L); });
        withSide(L, s, 1, function () { drawFloor(L); });
      } else {
        drawFloor(L);
      }

      const gap = (s.closing && s.closing.life > 0) ? (4 * (s.closing.life / s.closing.max)) : 0;

      function drawWorldBits(sideFilter) {
        for (let i = 0; i < s.pits.length; i++) {
          if (sideFilter(s.sides[s.pits[i].id] || 0)) drawPit(L, s.pits[i], pulse);
        }
        for (let i = 0; i < s.scars.length; i++) {
          if (!sideFilter(0)) continue;
          const scar = s.scars[i];
          const a = Math.max(0, scar.ttl / 6);
          drawSeam(L, scar, 0.35 + 0.55 * a, 2);
        }
        for (let i = 0; i < s.beams.length; i++) {
          if (sideFilter(s.sides[s.beams[i].id] || 0)) drawBeam(L, s.beams[i]);
        }
        for (let i = 0; i < s.mechs.length; i++) {
          if (sideFilter(s.sides[s.mechs[i].id] || 0)) drawMech(L, s.mechs[i], false);
        }
        if (s.boss && s.boss.alive && sideFilter(s.sides[s.boss.id] || 0)) drawMech(L, s.boss, true);
        for (let i = 0; i < s.rockets.length; i++) {
          if (sideFilter(s.sides[s.rockets[i].id] || 0)) drawRocket(L, s.rockets[i]);
        }
      }

      if (s.splitActive && s.line) {
        withSide(L, s, -1, function () { drawWorldBits(function (side) { return side === -1; }); });
        withSide(L, s, 1, function () { drawWorldBits(function (side) { return side === 1; }); });
        drawWorldBits(function (side) { return side === 0; });
        const u = Math.max(0.35, s.shearLeft / s.shearMax);
        drawSeam(L, s.line, u, 3);
        drawCountdown(L, s);
        drawPreview(L, s);
      } else {
        drawWorldBits(function () { return true; });
        if (s.closing && s.closing.line) {
          drawSeam(L, s.closing.line, s.closing.life / s.closing.max, s.closing.slam ? 4 : 2);
          if (gap > 0 && s.closing.slam) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,' + (s.closing.life / s.closing.max) + ')';
            ctx.lineWidth = gap;
            const seg = clipLine(s.closing.line.x, s.closing.line.y, s.closing.line.tx, s.closing.line.ty);
            if (seg) {
              ctx.beginPath();
              ctx.moveTo(sx(L, seg.x1), sy(L, seg.y1));
              ctx.lineTo(sx(L, seg.x2), sy(L, seg.y2));
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }

      if (s.aim) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = s.aim.blocked ? '#ff2a3c' : 'rgba(61, 240, 255, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx(L, s.aim.x1), sy(L, s.aim.y1));
        ctx.lineTo(sx(L, s.aim.x2), sy(L, s.aim.y2));
        ctx.stroke();
        ctx.restore();
      }

      drawCore(L, s);

      for (let i = 0; i < s.sparks.length; i++) {
        const p = s.sparks[i];
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(sx(L, p.x), sy(L, p.y), 3, 3);
      }
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center';
      ctx.font = '700 22px ui-sans-serif, system-ui, sans-serif';
      for (let i = 0; i < s.floaters.length; i++) {
        const f = s.floaters[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life / f.max));
        ctx.fillStyle = '#ffe08a';
        ctx.shadowColor = '#e6c15a';
        ctx.shadowBlur = 12;
        ctx.fillText(f.text, sx(L, f.x), sy(L, f.y));
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    return { draw: draw, layout: layout, toWorld: toWorld, resize: resize };
  }

  global.ShearRender = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
