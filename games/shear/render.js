/** SHEAR 2D Canvas renderer — sci-fi industrial deck */
const VOID = '#070B12';
const DECK = '#253548';
const DECK_HI = '#3D5570';
const DECK_SEAM = '#0E1622';
const CYAN = '#00E5FF';
const GOLD = '#FFD166';
const HAZ_Y = '#FFB830';
const HAZ_K = '#141922';
const CRIM = '#FF3355';
const AMBER = '#FFB830';
const EMERALD = '#00FF9D';
const ROW_H = 56;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let w = 390;
  let h = 844;
  let hudH = 52;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || 390;
    h = canvas.clientHeight || 844;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawParallax(playTop, playH, scroll, alarm) {
    ctx.fillStyle = VOID;
    ctx.fillRect(0, playTop, w, playH);
    const shaftCount = 4;
    for (let i = 0; i < shaftCount; i++) {
      const x = ((i + 0.35) / shaftCount) * w;
      const g = ctx.createLinearGradient(x - 40, playTop, x + 40, playTop + playH);
      g.addColorStop(0, 'rgba(0, 229, 255, 0)');
      g.addColorStop(0.4, 'rgba(0, 229, 255, 0.04)');
      g.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 60, playTop, 120, playH);
    }
    const gridY = (scroll * 0.35) % 48;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let y = playTop - gridY; y < playTop + playH; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, playTop);
      ctx.lineTo(x, playTop + playH);
      ctx.stroke();
    }
    if (alarm > 0) {
      const a = alarm * 0.35;
      ctx.fillStyle = `rgba(255, 140, 40, ${a})`;
      ctx.fillRect(0, playTop, 6, playH);
      ctx.fillRect(w - 6, playTop, 6, playH);
    }
  }

  function laneX(lane, lanes) {
    return ((lane + 0.5) / lanes) * w;
  }

  function laneW(lanes) {
    return w / lanes;
  }

  function drawHazardStripes(x0, y0, x1, y1) {
    const step = 10;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    const span = Math.max(x1 - x0, y1 - y0);
    for (let t = -span; t < span * 2; t += step) {
      ctx.fillStyle = HAZ_Y;
      ctx.beginPath();
      ctx.moveTo(x0 + t, y0);
      ctx.lineTo(x0 + t + step * 0.55, y0);
      ctx.lineTo(x0 + t + step * 0.2, y1);
      ctx.lineTo(x0 + t - step * 0.35, y1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = HAZ_K;
      ctx.beginPath();
      ctx.moveTo(x0 + t + step * 0.55, y0);
      ctx.lineTo(x0 + t + step, y0);
      ctx.lineTo(x0 + t + step * 0.65, y1);
      ctx.lineTo(x0 + t + step * 0.2, y1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSteelTile(x, y, tw, th) {
    ctx.fillStyle = DECK;
    ctx.fillRect(x, y, tw, th);
    const g = ctx.createLinearGradient(x, y, x + tw, y + th);
    g.addColorStop(0, 'rgba(61, 85, 112, 0.55)');
    g.addColorStop(0.45, 'rgba(37, 53, 72, 0)');
    g.addColorStop(1, 'rgba(14, 22, 34, 0.65)');
    ctx.fillStyle = g;
    ctx.fillRect(x + 1, y + 1, tw - 2, th - 2);
    ctx.strokeStyle = DECK_SEAM;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, tw - 1, th - 1);
    ctx.strokeStyle = DECK_HI;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, tw - 4, 4);
    const rivets = [
      [x + 5, y + 5],
      [x + tw - 7, y + 5],
      [x + 5, y + th - 7],
      [x + tw - 7, y + th - 7],
    ];
    ctx.fillStyle = DECK_HI;
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a2836';
      ctx.beginPath();
      ctx.arc(rx, ry, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = DECK_HI;
    }
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
    ctx.strokeRect(x + 3, y + 3, tw - 6, th - 6);
  }

  function previewSrcLane(lane, shift, lanes) {
    return ((lane - Math.round(shift)) % lanes + lanes) % lanes;
  }

  function tileSolid(row, lane, playTop, scrollY, shearY, shearActive, slideLanes, lanes, rowMovable) {
    let src = lane;
    if (rowMovable && shearActive) src = previewSrcLane(lane, slideLanes, lanes);
    if (src < 0 || src >= lanes) return false;
    return !!row.solid[src];
  }

  function findRowAtWorldY(rows, worldY) {
    return rows.find((r) => Math.abs(r.y - worldY) < ROW_H * 0.45);
  }

  function drawDeckRow(row, rows, scrollY, playTop, playH, lanes, shearY, shearActive, slideLanes, rowMovable, anim) {
    const screenY = playTop + row.y + scrollY;
    if (screenY < playTop - ROW_H || screenY > playTop + playH + ROW_H) return;
    const lw = laneW(lanes);
    const hz = 8;
    const isSolid = (r, lane) =>
      tileSolid(r, lane, playTop, scrollY, shearY, shearActive, slideLanes, lanes, rowMovable);

    for (let lane = 0; lane < lanes; lane++) {
      const solid = isSolid(row, lane);
      const x = lane * lw;
      if (solid) {
        drawSteelTile(x + 1, screenY + 1, lw - 2, ROW_H - 2);
        if (!isSolid(row, lane - 1)) {
          drawHazardStripes(x, screenY, x + hz, screenY + ROW_H);
        }
        if (!isSolid(row, lane + 1)) {
          drawHazardStripes(x + lw - hz, screenY, x + lw, screenY + ROW_H);
        }
        const rowAbove = findRowAtWorldY(rows, row.y - ROW_H);
        const rowBelow = findRowAtWorldY(rows, row.y + ROW_H);
        if (!rowAbove || !isSolid(rowAbove, lane)) {
          drawHazardStripes(x, screenY, x + lw, screenY + hz);
        }
        if (!rowBelow || !isSolid(rowBelow, lane)) {
          drawHazardStripes(x, screenY + ROW_H - hz, x + lw, screenY + ROW_H);
        }
      } else {
        ctx.fillStyle = VOID;
        ctx.fillRect(x, screenY, lw, ROW_H);
      }
      if (solid && row.boost?.[lane] && !row.crackedShattered?.[lane]) {
        drawBoostPad(x + lw * 0.12, screenY + ROW_H * 0.22, lw * 0.76, ROW_H * 0.56, anim);
      }
      if (solid && row.cracked?.[lane] && !row.crackedShattered?.[lane]) {
        drawCrackedOverlay(x + 2, screenY + 2, lw - 4, ROW_H - 4);
      }
      if (solid && row.extraction) {
        drawExtractionTile(x + 1, screenY + 1, lw - 2, ROW_H - 2, anim);
      }
    }
  }

  let animCache = 0;
  function drawBoostPad(x, y, tw, th, anim) {
    const pulse = 0.75 + Math.sin(anim * 10) * 0.25;
    ctx.save();
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 14 * pulse;
    ctx.fillStyle = `rgba(0, 229, 255, ${0.25 * pulse})`;
    ctx.fillRect(x, y, tw, th);
    ctx.fillStyle = CYAN;
    ctx.font = `bold ${Math.floor(th * 0.38)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('>>>', x + tw / 2, y + th / 2);
    ctx.restore();
  }

  function drawCrackedOverlay(x, y, tw, th) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 184, 48, ${0.85})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = AMBER;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + th * 0.3);
    ctx.lineTo(x + tw * 0.45, y + th * 0.55);
    ctx.lineTo(x + tw * 0.2, y + th - 6);
    ctx.moveTo(x + tw * 0.55, y + 5);
    ctx.lineTo(x + tw - 5, y + th * 0.65);
    ctx.stroke();
    ctx.restore();
  }

  function drawExtractionTile(x, y, tw, th, anim) {
    const pulse = 0.7 + Math.sin(anim * 5) * 0.3;
    ctx.save();
    ctx.fillStyle = `rgba(0, 255, 157, ${0.22 * pulse})`;
    ctx.fillRect(x, y, tw, th);
    ctx.strokeStyle = EMERALD;
    ctx.lineWidth = 3;
    ctx.shadowColor = EMERALD;
    ctx.shadowBlur = 16;
    ctx.strokeRect(x + 2, y + 2, tw - 4, th - 4);
    ctx.restore();
  }

  function drawCenterLaneGuide(playTop, playH, shearY, lanes, anim) {
    const lw = laneW(lanes);
    const lane2Left = 2 * lw;
    const lane2Right = 3 * lw;
    const pulse = 0.55 + Math.sin(anim * 4) * 0.2;
    ctx.save();
    const grad = ctx.createLinearGradient(lane2Left, playTop, lane2Left, playTop + playH);
    grad.addColorStop(0, `rgba(0, 229, 255, ${0.08 * pulse})`);
    grad.addColorStop(0.5, `rgba(0, 229, 255, ${0.14 * pulse})`);
    grad.addColorStop(1, `rgba(0, 229, 255, ${0.06 * pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(lane2Left + 1, playTop, lw - 2, playH);
    ctx.strokeStyle = `rgba(0, 229, 255, ${0.35 + pulse * 0.25})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 10;
    for (const x of [lane2Left, lane2Right]) {
      ctx.beginPath();
      ctx.moveTo(x, playTop);
      ctx.lineTo(x, playTop + playH);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    const bracketW = lw * 0.35;
    const by = shearY;
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lane2Left + 4, by - 10);
    ctx.lineTo(lane2Left + 4, by + 10);
    ctx.moveTo(lane2Right - 4, by - 10);
    ctx.lineTo(lane2Right - 4, by + 10);
    ctx.stroke();
    ctx.strokeRect(lane2Left + bracketW, by - 5, lw - bracketW * 2, 10);
    ctx.restore();
  }

  function drawShearLine(shearYAbs, active, weldFlash, anim) {
    const y = shearYAbs;
    const pulse = 0.75 + Math.sin(anim * 8) * 0.25;
    ctx.save();
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = active ? 28 * pulse : 10;
    ctx.strokeStyle = active ? `rgba(0, 229, 255, ${0.85 + pulse * 0.15})` : 'rgba(0, 229, 255, 0.35)';
    ctx.lineWidth = active ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    if (active) {
      ctx.fillStyle = CYAN;
      ctx.font = 'bold 18px system-ui';
      ctx.textAlign = 'left';
      ctx.fillText('<<', 10, y - 8);
      ctx.textAlign = 'right';
      ctx.fillText('>>', w - 10, y - 8);
    }
    if (weldFlash > 0) {
      const g = ctx.createLinearGradient(0, y - 28, 0, y + 28);
      g.addColorStop(0, 'rgba(255, 209, 102, 0)');
      g.addColorStop(0.5, `rgba(255, 209, 102, ${Math.min(1, weldFlash * 3)})`);
      g.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 32, w, 64);
    }
    ctx.restore();
  }

  function drawDragHint(playTop, shearLineY, shearsDone, anim) {
    if (shearsDone > 0) return;
    const fadeIn = Math.min(1, anim * 0.4);
    const lineScreenY = playTop + shearLineY;
    const pillH = 34;
    const pillCenterY = lineScreenY - 32 - pillH / 2;
    const pillW = Math.min(w - 24, 360);
    const pillX = (w - pillW) / 2;
    const pulse = 0.85 + Math.sin(anim * 5) * 0.15;
    const label = '◀ DRAG LEFT / RIGHT TO SLIDE UPPER DECK ▶';
    ctx.save();
    ctx.globalAlpha = fadeIn * pulse;
    const r = 17;
    ctx.fillStyle = 'rgba(7, 13, 22, 0.9)';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillCenterY - pillH / 2, pillW, pillH, r);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F0FAFF';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, pillCenterY);
    ctx.restore();
  }

  function entityDrawLane(lane, sy, shearY, shearActive, slideLanes) {
    if (sy <= shearY && shearActive) return lane + Math.round(slideLanes);
    return lane;
  }

  function drawKael(playTop, kaelY, anim, invuln) {
    const scale = 1.6;
    const x = laneX(2, 5);
    const y = playTop + kaelY;
    const sway = Math.sin(anim * 10) * 3 * scale;
    const stride = Math.sin(anim * 14) * 5 * scale;
    ctx.save();
    if (invuln > 0 && Math.floor(invuln * 12) % 2) ctx.globalAlpha = 0.55;

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 10 * scale - stride * 0.3, y + 18 * scale);
    ctx.lineTo(x - 22 * scale, y + 26 * scale);
    ctx.moveTo(x + 10 * scale + stride * 0.3, y + 18 * scale);
    ctx.lineTo(x + 22 * scale, y + 26 * scale);
    ctx.stroke();

    ctx.fillStyle = 'rgba(20, 28, 40, 0.92)';
    ctx.beginPath();
    ctx.ellipse(x + sway * 0.15, y + 6 * scale, 11 * scale, 16 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1018';
    ctx.beginPath();
    ctx.ellipse(x + sway * 0.2, y - 2 * scale, 9 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#131d2a';
    ctx.fillRect(x - 14 * scale, y + 4 * scale, 28 * scale + stride * 0.15, 18 * scale);

    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 3;
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(x + sway * 0.15, y - 10 * scale, 11 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = CYAN;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x + sway * 0.15, y - 10 * scale, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMissileWarning(m, scrollY, playTop, lanes, shearY) {
    if (m.warn <= 0) return;
    const sy = playTop + m.y + scrollY;
    const x = laneX(m.lane, lanes);
    const lw = laneW(lanes);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 51, 85, ${0.4 + m.warn * 0.5})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, playTop);
    ctx.lineTo(x, sy);
    ctx.stroke();
    ctx.fillStyle = CRIM;
    ctx.fillRect(x - lw * 0.08, sy - 8, lw * 0.16, 16);
    ctx.restore();
  }

  function drawMissile(m, scrollY, playTop, lanes, shearActive, slideLanes, shearY) {
    if (m.warn > 0) return;
    const sy = playTop + m.y + scrollY;
    const lane = entityDrawLane(m.lane, sy, shearY, shearActive, slideLanes);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    ctx.save();
    ctx.shadowColor = '#ff6633';
    ctx.shadowBlur = 16;
    ctx.fillStyle = CRIM;
    ctx.beginPath();
    ctx.moveTo(x + 16, sy);
    ctx.lineTo(x - 22, sy - 7);
    ctx.lineTo(x - 18, sy);
    ctx.lineTo(x - 22, sy + 7);
    ctx.closePath();
    ctx.fill();
    const flame = ctx.createRadialGradient(x - 24, sy, 2, x - 30, sy, 14);
    flame.addColorStop(0, '#fff2a0');
    flame.addColorStop(0.35, '#ff6622');
    flame.addColorStop(1, 'rgba(255, 40, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(x - 26, sy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLaser(l, scrollY, playTop, lanes, shearActive, slideLanes, shearY) {
    const sy = playTop + l.y + scrollY;
    if (!l.on) return;
    const lane = entityDrawLane(l.lane, sy, shearY, shearActive, slideLanes);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    const lw = laneW(lanes);
    ctx.fillStyle = 'rgba(255, 51, 85, 0.4)';
    ctx.fillRect(x - lw * 0.45, sy - 20, lw * 0.9, 40);
    ctx.strokeStyle = CRIM;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - lw * 0.45, sy - 20, lw * 0.9, 40);
  }

  function drawCore(c, scrollY, playTop, lanes, shearActive, slideLanes, shearY, anim) {
    if (c.taken) return;
    const sy = playTop + c.y + scrollY;
    const lane = entityDrawLane(c.lane, sy, shearY, shearActive, slideLanes);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    const pulse = 0.85 + Math.sin(anim * 6) * 0.15;
    ctx.save();
    ctx.fillStyle = 'rgba(30, 40, 55, 0.9)';
    ctx.beginPath();
    ctx.arc(x, sy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 22 * pulse;
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = x + Math.cos(a) * 17;
      const py = sy + Math.sin(a) * 17;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.fillStyle = `rgba(255, 245, 180, ${pulse})`;
    ctx.beginPath();
    ctx.arc(x, sy, 7 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCallouts(callouts, playTop) {
    let i = 0;
    for (const c of callouts) {
      const y = playTop + 80 + i * 32;
      const colors = { combo: GOLD, void: CRIM, boost: CYAN, clutch: GOLD };
      ctx.fillStyle = colors[c.kind] || CYAN;
      ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, c.t);
      ctx.fillText(c.text, w / 2, y);
      ctx.globalAlpha = 1;
      i++;
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life * 3);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function drawSpeedlines(playTop, playH, boostTimer) {
    if (boostTimer <= 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const x = (w * (i + 1)) / 9;
      ctx.beginPath();
      ctx.moveTo(x, playTop + 40);
      ctx.lineTo(x - 18, playTop + playH);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(sim, layout) {
    const { playTop, playH, hudH: hh } = layout;
    hudH = hh;
    const st = sim.state;
    const shearY = sim.shearScreenY(playTop, playH);
    animCache = st.runAnim;
    const kick = st.screenKick || { x: 0, y: 0, t: 0 };
    ctx.save();
    if (kick.t > 0) ctx.translate(kick.x * (kick.t / 0.12), kick.y * (kick.t / 0.12));
    drawParallax(playTop, playH, st.scrollY, st.alarmPulse || 0);
    drawSpeedlines(playTop, playH, st.boostTimer);
    const lanes = sim.LANES;
    if (st.screen === 'play') {
      drawCenterLaneGuide(playTop, playH, shearY, lanes, st.runAnim);
    }
    for (const row of st.rows) {
      const movable = sim.isRowMovable(row, layout);
      if (!movable) {
        drawDeckRow(
          row,
          st.rows,
          st.scrollY,
          playTop,
          playH,
          lanes,
          shearY,
          false,
          0,
          false,
          st.runAnim
        );
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, playTop, w, shearY - playTop);
    ctx.clip();
    for (const row of st.rows) {
      if (sim.isRowMovable(row, layout)) {
        drawDeckRow(
          row,
          st.rows,
          st.scrollY,
          playTop,
          playH,
          lanes,
          shearY,
          st.shearActive,
          st.slideLanes,
          true,
          st.runAnim
        );
      }
    }
    ctx.restore();
    drawParticles(st.particles || []);
    for (const m of st.missiles) {
      drawMissileWarning(m, st.scrollY, playTop, lanes, shearY);
    }
    for (const l of st.lasers) {
      drawLaser(l, st.scrollY, playTop, lanes, st.shearActive, st.slideLanes, shearY);
    }
    for (const c of st.cores) {
      drawCore(c, st.scrollY, playTop, lanes, st.shearActive, st.slideLanes, shearY, st.runAnim);
    }
    for (const m of st.missiles) {
      drawMissile(m, st.scrollY, playTop, lanes, st.shearActive, st.slideLanes, shearY);
    }
    if (st.screen === 'play') {
      drawShearLine(shearY, st.shearActive, st.weldFlash, st.runAnim);
      drawDragHint(playTop, shearY - playTop, st.shearsDone, st.runAnim);
      drawKael(playTop, playH * 0.72, st.runAnim, st.invuln);
    }
    drawCallouts(st.callouts, playTop);
    if (st.clutchFlash > 0) {
      ctx.fillStyle = `rgba(255, 209, 102, ${st.clutchFlash * 0.4})`;
      ctx.fillRect(0, shearY - 40, w, 80);
    }
    ctx.restore();
  }

  return { resize, draw, laneX, laneW };
}