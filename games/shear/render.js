/** SHEAR 2D Canvas renderer — sci-fi industrial deck */
const VOID = '#070B12';
const DECK = '#1A2636';
const DECK_HI = '#2D3F58';
const CYAN = '#00E5FF';
const GOLD = '#FFD166';
const HAZ_Y = '#FFB830';
const HAZ_K = '#12161F';
const CRIM = '#FF3355';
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

  function drawParallax(playTop, playH, scroll) {
    ctx.fillStyle = VOID;
    ctx.fillRect(0, playTop, w, playH);
  const gridY = (scroll * 0.35) % 48;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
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
  }

  function laneX(lane, lanes) {
    return ((lane + 0.5) / lanes) * w;
  }

  function laneW(lanes) {
    return w / lanes;
  }

  function drawHazardEdge(x, y0, y1) {
    const step = 12;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 3, y0, 6, y1 - y0);
    ctx.clip();
    for (let y = y0; y < y1; y += step) {
      const flip = (Math.floor(y / step) % 2) * step;
      ctx.fillStyle = HAZ_Y;
      ctx.fillRect(x - 4, y, 8, step / 2);
      ctx.fillStyle = HAZ_K;
      ctx.fillRect(x - 4, y + step / 2, 8, step / 2);
    }
    ctx.restore();
  }

  function drawDeckRow(row, scrollY, playTop, playH, lanes, shearY, shift, upperShift, shearActive, slideLanes) {
    const screenY = playTop + row.y + scrollY;
    if (screenY < playTop - ROW_H || screenY > playTop + playH + ROW_H) return;
    const lw = laneW(lanes);
    const totalShift = upperShift + (shearActive ? slideLanes : 0);

    for (let lane = 0; lane < lanes; lane++) {
      let src = lane;
      const isUpper = screenY + ROW_H * 0.5 < shearY;
      if (isUpper) src = lane - Math.round(totalShift);
      const solid = src >= 0 && src < lanes && row.solid[src];
      const x = lane * lw;
      if (solid) {
        ctx.fillStyle = DECK;
        ctx.fillRect(x + 1, screenY, lw - 2, ROW_H - 2);
        ctx.fillStyle = DECK_HI;
        for (let rx = x + 8; rx < x + lw - 8; rx += 18) {
          for (let ry = screenY + 8; ry < screenY + ROW_H - 8; ry += 16) {
            ctx.fillRect(rx, ry, 3, 3);
          }
        }
        ctx.strokeStyle = 'rgba(0,229,255,0.15)';
        ctx.strokeRect(x + 1.5, screenY + 1.5, lw - 3, ROW_H - 3);
      } else {
        ctx.fillStyle = 'rgba(7,11,18,0.9)';
        ctx.fillRect(x, screenY, lw, ROW_H);
      }
      if (lane > 0) drawHazardEdge(x, screenY, screenY + ROW_H);
    }
    if (laneW(lanes) > 0) drawHazardEdge(w, screenY, screenY + ROW_H);
  }

  function drawShearLine(playTop, shearY, active, weldFlash) {
    const y = playTop + shearY;
    const alpha = active ? 0.95 : 0.35;
    ctx.save();
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = active ? 22 : 8;
    ctx.strokeStyle = `rgba(0, 229, 255, ${alpha})`;
    ctx.lineWidth = active ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    if (active) {
      ctx.fillStyle = CYAN;
      ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'left';
      ctx.fillText('<<', 8, y - 6);
      ctx.textAlign = 'right';
      ctx.fillText('>>', w - 8, y - 6);
    }
    if (weldFlash > 0) {
      const g = ctx.createLinearGradient(0, y - 20, 0, y + 20);
      g.addColorStop(0, 'rgba(255, 209, 102, 0)');
      g.addColorStop(0.5, `rgba(255, 209, 102, ${Math.min(1, weldFlash * 3)})`);
      g.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 24, w, 48);
    }
    ctx.restore();
  }

  function drawKael(playTop, kaelY, anim, invuln) {
    const x = laneX(2, 5);
    const y = playTop + kaelY;
    const stride = Math.sin(anim * 14) * 4;
    ctx.save();
    if (invuln > 0 && Math.floor(invuln * 12) % 2) ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgba(0, 229, 255, 0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d1520';
    ctx.beginPath();
    ctx.ellipse(x, y, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 8, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = CYAN;
    ctx.beginPath();
    ctx.arc(x, y - 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a2533';
    ctx.fillRect(x - 6, y + 2, 12 + stride * 0.2, 14);
    ctx.restore();
  }

  function drawMissile(m, scrollY, playTop, lanes, shift, shearActive, slideLanes, shearY) {
    const sy = playTop + m.y + scrollY;
    const isUpper = sy < shearY;
    const totalShift = (isUpper ? 1 : 0) * (shift + (shearActive ? slideLanes : 0));
    const lane = m.lane + Math.round(totalShift);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    ctx.save();
    ctx.fillStyle = CRIM;
    ctx.beginPath();
    ctx.moveTo(x - 14, sy);
    ctx.lineTo(x + 6, sy - 5);
    ctx.lineTo(x + 6, sy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8844';
    ctx.beginPath();
    ctx.arc(x - 16, sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLaser(l, scrollY, playTop, lanes, shift, shearActive, slideLanes, shearY) {
    const sy = playTop + l.y + scrollY;
    if (!l.on) return;
    const isUpper = sy < shearY;
    const totalShift = (isUpper ? 1 : 0) * (shift + (shearActive ? slideLanes : 0));
    const lane = l.lane + Math.round(totalShift);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    const lw = laneW(lanes);
    ctx.fillStyle = 'rgba(255, 51, 85, 0.35)';
    ctx.fillRect(x - lw * 0.45, sy - 18, lw * 0.9, 36);
    ctx.strokeStyle = CRIM;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - lw * 0.45, sy - 18, lw * 0.9, 36);
  }

  function drawCore(c, scrollY, playTop, lanes, shift, shearActive, slideLanes, shearY) {
    if (c.taken) return;
    const sy = playTop + c.y + scrollY;
    const isUpper = sy < shearY;
    const totalShift = (isUpper ? 1 : 0) * (shift + (shearActive ? slideLanes : 0));
    const lane = c.lane + Math.round(totalShift);
    if (lane < 0 || lane >= lanes) return;
    const x = laneX(lane, lanes);
    ctx.save();
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 16;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = x + Math.cos(a) * 14;
      const py = sy + Math.sin(a) * 14;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCallouts(callouts, playTop) {
    let i = 0;
    for (const c of callouts) {
      const y = playTop + 80 + i * 32;
      ctx.fillStyle = c.kind === 'combo' ? GOLD : CYAN;
      ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, c.t);
      ctx.fillText(c.text, w / 2, y);
      ctx.globalAlpha = 1;
      i++;
    }
  }

  function draw(sim, layout) {
    const { playTop, playH, hudH: hh } = layout;
    hudH = hh;
    const st = sim.state;
    const shearY = sim.shearScreenY(playTop, playH);
    drawParallax(playTop, playH, st.scrollY);
    const lanes = sim.LANES;
    for (const row of st.rows) {
      drawDeckRow(
        row,
        st.scrollY,
        playTop,
        playH,
        lanes,
        shearY,
        st.upperShift,
        st.upperShift,
        st.shearActive,
        st.slideLanes
      );
    }
    for (const l of st.lasers) drawLaser(l, st.scrollY, playTop, lanes, st.upperShift, st.shearActive, st.slideLanes, shearY);
    for (const c of st.cores) drawCore(c, st.scrollY, playTop, lanes, st.upperShift, st.shearActive, st.slideLanes, shearY);
    for (const m of st.missiles) drawMissile(m, st.scrollY, playTop, lanes, st.upperShift, st.shearActive, st.slideLanes, shearY);
    if (st.screen === 'play') {
      drawShearLine(0, shearY - playTop, st.shearActive, st.weldFlash);
      drawKael(playTop, playH * 0.72, st.runAnim, st.invuln);
    }
    drawCallouts(st.callouts, playTop);
  }

  return { resize, draw, laneX, laneW };
}