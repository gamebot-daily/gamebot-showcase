const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;

  function resize(cw, ch, devicePixelRatio = 1) {
    dpr = devicePixelRatio;
    w = cw;
    h = ch;
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function worldToScreen(wx, wy, layout, rotationDeg) {
    const rot = (rotationDeg * Math.PI) / 180;
    const rx = wx * Math.cos(rot) - wy * Math.sin(rot);
    const ry = wx * Math.sin(rot) + wy * Math.cos(rot);
    const tilt = 0.52;
    const sx = layout.cx + rx * layout.scale;
    const sy = layout.cy + ry * layout.scale * tilt - Math.abs(rx) * 0.08 * layout.scale;
    const z = ry;
    return { x: sx, y: sy, z };
  }

  function drawOcean(layout, t) {
    const g = ctx.createLinearGradient(0, layout.playTop, 0, layout.h);
    g.addColorStop(0, '#1a4a5c');
    g.addColorStop(0.35, '#0e3548');
    g.addColorStop(1, '#061a2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, layout.playTop, layout.w, layout.h - layout.playTop);

    const bandY = layout.cy + layout.scale * 40;
    const sg = ctx.createRadialGradient(layout.cx, bandY, 20, layout.cx, bandY, layout.scale * 2);
    sg.addColorStop(0, 'rgba(64, 200, 190, 0.35)');
    sg.addColorStop(0.6, 'rgba(30, 120, 130, 0.15)');
    sg.addColorStop(1, 'transparent');
    ctx.fillStyle = sg;
    ctx.fillRect(0, layout.playTop, layout.w, layout.h - layout.playTop);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    const foamSegs = 48;
    for (let i = 0; i < foamSegs; i++) {
      const a = (i / foamSegs) * TAU + t * 0.2;
      const coastSim = layout.scale * 1.05;
      const p1 = worldToScreen(Math.cos(a) * coastSim * 0.95, Math.sin(a) * coastSim * 0.95, layout, layout.rotation);
      const bump = 4 + Math.sin(t * 3 + i * 0.8) * 2;
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, bump, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawIslandCoast(sim, layout, t) {
    const coast = sim.state.coast;
    const segs = sim.SEGMENTS;
    const points = [];
    for (let i = 0; i <= segs; i++) {
      const idx = i % segs;
      const a = (idx / segs) * TAU;
      const r = coast[idx] * (layout.scale / sim.BASE_RADIUS);
      const wx = Math.cos(a) * r * (sim.BASE_RADIUS / layout.scale) * (layout.scale / sim.BASE_RADIUS);
      const wy = Math.sin(a) * r * (sim.BASE_RADIUS / layout.scale) * (layout.scale / sim.BASE_RADIUS);
      const wx2 = Math.cos(a) * coast[idx];
      const wy2 = Math.sin(a) * coast[idx];
      points.push(worldToScreen(wx2, wy2, layout, layout.rotation));
    }

    ctx.save();
    const landGrad = ctx.createLinearGradient(layout.cx - 40, layout.cy - 60, layout.cx + 80, layout.cy + 100);
    landGrad.addColorStop(0, '#5d8f4a');
    landGrad.addColorStop(0.45, '#4a7a3e');
    landGrad.addColorStop(1, '#3d6334');
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = landGrad;
    ctx.fill();

    for (let i = 0; i < segs; i += 4) {
      const a = (i / segs) * TAU;
      const r0 = coast[i];
      const wx = Math.cos(a) * r0 * 0.72;
      const wy = Math.sin(a) * r0 * 0.72;
      const p = worldToScreen(wx, wy, layout, layout.rotation);
      ctx.fillStyle = i % 8 === 0 ? '#6aa256' : '#558a47';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 14, 7, a, 0, TAU);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(40,45,48,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const cliffDrop = 6 + (i % 3) * 2;
      if (i === 0) ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y + cliffDrop);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < segs; i++) {
      if (!sim.state.coastThin[i]) continue;
      const a = (i / segs) * TAU;
      const wx = Math.cos(a) * coast[i];
      const wy = Math.sin(a) * coast[i];
      const p = worldToScreen(wx, wy, layout, layout.rotation);
      ctx.fillStyle = 'rgba(25,25,28,0.75)';
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y);
      ctx.lineTo(p.x + 4, p.y - 4);
      ctx.lineTo(p.x + 8, p.y + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawVolcano(layout, t) {
    const layers = [
      { r: 38, h: 50, color: '#2a2d32' },
      { r: 28, h: 42, color: '#35393f' },
      { r: 18, h: 32, color: '#454a52' },
    ];
    const base = worldToScreen(0, 0, layout, layout.rotation);
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      const p = worldToScreen(0, -L.h * 0.15, layout, layout.rotation);
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - L.h);
      ctx.lineTo(p.x - L.r, p.y + 6);
      ctx.lineTo(p.x + L.r, p.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const cal = worldToScreen(0, -48, layout, layout.rotation);
    const pulse = 0.85 + Math.sin(t * 4) * 0.15;
    const cg = ctx.createRadialGradient(cal.x, cal.y, 2, cal.x, cal.y, 22 * pulse);
    cg.addColorStop(0, '#fff2a0');
    cg.addColorStop(0.35, '#ff9a2e');
    cg.addColorStop(0.7, '#e85a10');
    cg.addColorStop(1, 'rgba(180,40,10,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cal.x, cal.y, 20 * pulse, 12 * pulse, 0, 0, TAU);
    ctx.fill();

    for (let s = 0; s < 3; s++) {
      const smokeY = -55 - s * 8 - (t * 12 + s * 20) % 30;
      const sp = worldToScreen(Math.sin(t + s) * 6, smokeY, layout, layout.rotation);
      ctx.fillStyle = `rgba(220,225,230,${0.15 - s * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 8 + s * 3, 5 + s * 2, 0, 0, TAU);
      ctx.fill();
    }
    return { caldera: cal, base };
  }

  function drawVillage(v, layout, buried) {
    const pos = worldToScreen(Math.cos(v.angle) * v.dist, Math.sin(v.angle) * v.dist, layout, layout.rotation);
    const count = 3;
    for (let i = 0; i < count; i++) {
      const ox = (i - 1) * 14;
      const roof = buried ? '#4a4e52' : '#b85a38';
      const wall = buried ? '#3a3d40' : '#d8d0c4';
      ctx.fillStyle = wall;
      ctx.fillRect(pos.x + ox - 8, pos.y - 6, 16, 12);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(pos.x + ox - 10, pos.y - 6);
      ctx.lineTo(pos.x + ox, pos.y - 16);
      ctx.lineTo(pos.x + ox + 10, pos.y - 6);
      ctx.closePath();
      ctx.fill();
      if (!buried) {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(pos.x + ox - 2, pos.y - 2, 4, 4);
      }
    }
    if (!buried) {
      ctx.strokeStyle = '#6b4f32';
      ctx.lineWidth = 2;
      const dock = worldToScreen(
        Math.cos(v.angle) * (v.dist + 12),
        Math.sin(v.angle) * (v.dist + 12),
        layout,
        layout.rotation
      );
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y + 8);
      ctx.lineTo(dock.x, dock.y);
      ctx.stroke();
    }
    return pos;
  }

  function drawFlows(sim, layout, t) {
    for (const f of sim.state.flows) {
      const alpha = 1 - f.t / f.duration;
      for (const pt of f.parts) {
        const p = worldToScreen(pt.x, pt.y, layout, layout.rotation);
        const outer = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, pt.w * 1.2);
        outer.addColorStop(0, `rgba(255,240,120,${alpha})`);
        outer.addColorStop(0.4, `rgba(255,130,40,${alpha * 0.9})`);
        outer.addColorStop(1, `rgba(80,30,10,${alpha * 0.5})`);
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, pt.w, pt.w * 0.55, f.angle, 0, TAU);
        ctx.fill();
      }
    }
    for (const s of sim.state.steams) {
      const a = 1 - s.t / s.life;
      const p = worldToScreen(s.x, s.y, layout, layout.rotation);
      ctx.fillStyle = `rgba(255,255,255,${a * 0.65})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - s.t * 20, 18 + s.t * 8, 24 + s.t * 10, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawAimLine(sim, layout) {
    if (!sim.state.aiming) return;
    const reach = sim.flowReach(sim.state.pressure);
    const crater = worldToScreen(0, -42, layout, layout.rotation);
    const tip = worldToScreen(
      Math.cos(sim.state.aimAngle) * reach,
      Math.sin(sim.state.aimAngle) * reach,
      layout,
      layout.rotation
    );
    const bright = 0.5 + sim.state.pressure / 200;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 190, 60, ${bright})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(crater.x, crater.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(tip.y - crater.y, tip.x - crater.x);
    ctx.fillStyle = `rgba(255, 200, 70, ${bright})`;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(ang - 0.4) * 12, tip.y - Math.sin(ang - 0.4) * 12);
    ctx.lineTo(tip.x - Math.cos(ang + 0.4) * 12, tip.y - Math.sin(ang + 0.4) * 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCrack(sim, layout, t) {
    const c = sim.state.crack;
    if (!c) return null;
    const flank = worldToScreen(Math.cos(c.angle) * 55, Math.sin(c.angle) * 55, layout, layout.rotation);
    const tip = worldToScreen(
      Math.cos(c.angle + Math.PI / 2) * 40,
      Math.sin(c.angle + Math.PI / 2) * 40,
      layout,
      layout.rotation
    );
    ctx.strokeStyle = c.highlight ? '#fff4a0' : '#ff7a20';
    ctx.lineWidth = c.highlight ? 5 : 4;
    ctx.shadowColor = '#ff5500';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(flank.x, flank.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const badge = worldToScreen(
      Math.cos(c.angle) * 62,
      Math.sin(c.angle) * 62 - 12,
      layout,
      layout.rotation
    );
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.moveTo(badge.x, badge.y - 16);
    ctx.lineTo(badge.x - 14, badge.y + 8);
    ctx.lineTo(badge.x + 14, badge.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a1008';
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('^^', badge.x, badge.y + 4);

    return {
      screenX: (flank.x + tip.x) / 2,
      screenY: (flank.y + tip.y) / 2,
      tapRadius: 24,
    };
  }

  function render(sim, layout, time) {
    ctx.clearRect(0, 0, w, h);
    drawOcean(layout, time);
    drawIslandCoast(sim, layout, time);
    const volcano = drawVolcano(layout, time);
    const villagePos = [];
    for (const v of sim.state.villages) {
      villagePos.push(drawVillage(v, layout, v.buried));
    }
    drawFlows(sim, layout, time);
    drawAimLine(sim, layout);
    const crackHit = drawCrack(sim, layout, time);
    return { volcano, villagePos, crackHit };
  }

  function sampleCalderaContrast(layout, rotation) {
    const cal = worldToScreen(0, -48, layout, rotation);
    const cone = worldToScreen(12, -20, layout, rotation);
    const ix = Math.floor(cal.x * dpr);
    const iy = Math.floor(cal.y * dpr);
    const jx = Math.floor(cone.x * dpr);
    const jy = Math.floor(cone.y * dpr);
    let calB = 0;
    let coneB = 0;
    try {
      const d1 = ctx.getImageData(ix, iy, 1, 1).data;
      const d2 = ctx.getImageData(jx, jy, 1, 1).data;
      calB = d1[0] + d1[1] + d1[2];
      coneB = d2[0] + d2[1] + d2[2];
    } catch {
      calB = 400;
      coneB = 100;
    }
    return { calderaBright: calB, coneBright: coneB, contrast: calB - coneB };
  }

  return {
    resize,
    render,
    worldToScreen,
    sampleCalderaContrast,
  };
}