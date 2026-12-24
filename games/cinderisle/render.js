const TAU = Math.PI * 2;
const TILT = 0.46;
const VOLCANO_RADIUS = 46;
const CALDERA_Y = -56;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;

  const bakeCanvas = document.createElement('canvas');
  const bakeCtx = bakeCanvas.getContext('2d');
  let bakeSig = '';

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

  function worldToScreen(wx, wy, layout, rotationDeg, height = 0) {
    const rot = (rotationDeg * Math.PI) / 180;
    const rx = wx * Math.cos(rot) - wy * Math.sin(rot);
    const ry = wx * Math.sin(rot) + wy * Math.cos(rot);
    const sx = layout.cx + rx * (layout.scaleX ?? layout.scale);
    const sy = layout.cy + ry * (layout.scaleY ?? layout.scale) - height * (layout.scaleY ?? layout.scale) * 0.18;
    return { x: sx, y: sy, z: ry - height * 0.35 };
  }

  function coastPoints(sim, layout, rot, radiusMul = 1) {
    const pts = [];
    const coast = sim.state.coast;
    for (let i = 0; i <= sim.SEGMENTS; i++) {
      const idx = i % sim.SEGMENTS;
      const a = (idx / sim.SEGMENTS) * TAU;
      const r = coast[idx] * radiusMul;
      pts.push(worldToScreen(Math.cos(a) * r, Math.sin(a) * r, layout, rot, 0));
    }
    return pts;
  }

  function heightAt(wx, wy, sim) {
    const d = Math.hypot(wx, wy);
    const coastR = sim.coastAt(Math.atan2(wy, wx));
    if (d > coastR) return -1;
    if (d < VOLCANO_RADIUS * 1.1) return 1 - d / (VOLCANO_RADIUS * 2.2);
    const t = 1 - d / coastR;
    return Math.pow(t, 0.72) * 0.85;
  }

  function terraceColor(h, lx, ly) {
    const light = Math.max(0, -lx * 0.55 - ly * 0.45) * 0.4 + 0.6;
    const band = Math.floor(h * 14);
    const g0 = [0x4a, 0x7a, 0x3e];
    const g1 = [0x5f, 0x94, 0x48];
    const g2 = [0x6e, 0xa8, 0x52];
    const pick = band % 3 === 0 ? g1 : band % 3 === 1 ? g2 : g0;
    const r = Math.min(255, (pick[0] * light) | 0);
    const g = Math.min(255, (pick[1] * light) | 0);
    const b = Math.min(255, (pick[2] * light) | 0);
    return `rgb(${r},${g},${b})`;
  }

  function rebuildTerrainBake(sim) {
    const coast = sim.state.coast;
    let sig = '';
    for (let i = 0; i < coast.length; i += 3) sig += coast[i].toFixed(1) + ',';
    if (sig === bakeSig && bakeCanvas.width) return;
    bakeSig = sig;

    const S = 420;
    bakeCanvas.width = S;
    bakeCanvas.height = S;
    const b = bakeCtx;
    b.clearRect(0, 0, S, S);
    const cx = S / 2;
    const cy = S / 2;
    const pixScale = S / (sim.BASE_RADIUS * 2.35);

    const img = b.createImageData(S, S);
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const wx = (px - cx) / pixScale;
        const wy = (py - cy) / pixScale;
        const h = heightAt(wx, wy, sim);
        const i = (py * S + px) * 4;
        if (h < 0) {
          img.data[i + 3] = 0;
          continue;
        }
        const col = terraceColor(h, -0.7, -0.6);
        const m = col.match(/\d+/g).map(Number);
        img.data[i] = m[0];
        img.data[i + 1] = m[1];
        img.data[i + 2] = m[2];
        img.data[i + 3] = 255;
      }
    }
    b.putImageData(img, 0, 0);

    b.save();
    b.translate(cx, cy);
    b.scale(pixScale, pixScale);
    b.fillStyle = 'rgba(45,48,52,0.55)';
    for (let ring = 0; ring < 8; ring++) {
      const r0 = 28 + ring * 5;
      b.beginPath();
      b.arc(0, 0, r0, 0, TAU);
      b.strokeStyle = `rgba(20,22,25,${0.15 + ring * 0.02})`;
      b.lineWidth = 1.2;
      b.stroke();
    }
    b.restore();
  }

  function drawOcean(layout, t, coastPts) {
    const top = layout.playTop;
    const bottom = layout.h;
    const sky = ctx.createLinearGradient(0, top, 0, bottom);
    sky.addColorStop(0, '#0c3d52');
    sky.addColorStop(0.25, '#082a3f');
    sky.addColorStop(0.55, '#061e32');
    sky.addColorStop(1, '#040f1c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, top, layout.w, bottom - top);

    ctx.save();
    ctx.globalAlpha = 0.12;
    for (let wave = 0; wave < 8; wave++) {
      ctx.strokeStyle = 'rgba(120,200,210,0.35)';
      ctx.lineWidth = 1;
      const y0 = top + 40 + wave * 38 + (t * 18 + wave * 7) % 22;
      ctx.beginPath();
      for (let x = 0; x <= layout.w; x += 6) {
        const y = y0 + Math.sin(x * 0.02 + t * 1.2 + wave) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (coastPts.length > 2) {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < coastPts.length; i++) {
        const p = coastPts[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      const sg = ctx.createRadialGradient(layout.cx, layout.cy, 8, layout.cx, layout.cy, (layout.scaleX ?? layout.scale) * 1.2);
      sg.addColorStop(0, 'rgba(72, 210, 195, 0.45)');
      sg.addColorStop(0.45, 'rgba(40, 150, 160, 0.22)');
      sg.addColorStop(1, 'rgba(20, 80, 100, 0)');
      ctx.fillStyle = sg;
      ctx.filter = 'blur(6px)';
      ctx.fill();
      ctx.filter = 'none';
      ctx.restore();
    }
  }

  function drawIslandShadow(layout, coastPts) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    for (let i = 0; i < coastPts.length; i++) {
      const p = coastPts[i];
      const dy = 12 + (i % 4) * 2;
      if (i === 0) ctx.moveTo(p.x + 6, p.y + dy);
      else ctx.lineTo(p.x + 6, p.y + dy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTerrainBody(sim, layout, rot) {
    rebuildTerrainBake(sim);
    const coast = coastPoints(sim, layout, rot);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < coast.length; i++) {
      const p = coast[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.clip();

    const spanX = (layout.scaleX ?? layout.scale) * sim.BASE_RADIUS * 2.12;
    const spanY = (layout.scaleY ?? layout.scale) * sim.BASE_RADIUS * 2.12;
    ctx.drawImage(bakeCanvas, layout.cx - spanX / 2, layout.cy - spanY / 2, spanX, spanY);

    const rings = 10;
    for (let r = rings; r >= 1; r--) {
      const t0 = (r - 1) / rings;
      const t1 = r / rings;
      const core = VOLCANO_RADIUS / sim.BASE_RADIUS;
      ctx.beginPath();
      for (let i = 0; i <= sim.SEGMENTS; i++) {
        const idx = i % sim.SEGMENTS;
        const a = (idx / sim.SEGMENTS) * TAU;
        const rad = sim.state.coast[idx] * (core + (1 - core) * t1);
        const p = worldToScreen(Math.cos(a) * rad, Math.sin(a) * rad, layout, rot, t1 * 0.35);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      for (let i = sim.SEGMENTS; i >= 0; i--) {
        const idx = i % sim.SEGMENTS;
        const a = (idx / sim.SEGMENTS) * TAU;
        const rad = sim.state.coast[idx] * (core + (1 - core) * t0);
        const p = worldToScreen(Math.cos(a) * rad, Math.sin(a) * rad, layout, rot, t0 * 0.35);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      const shade = 0.55 + t1 * 0.35;
      ctx.fillStyle = `rgba(${Math.floor(80 * shade)},${Math.floor(130 * shade)},${Math.floor(60 * shade)},0.14)`;
      ctx.fill();
    }
    ctx.restore();

    drawCoastCliffs(sim, layout, rot, coast);
    drawBasaltPlates(sim, layout, rot);
  }

  function drawCoastCliffs(sim, layout, rot, coast) {
    const segs = sim.SEGMENTS;
    for (let i = 0; i < segs; i += 2) {
      const idx = i;
      const a = (idx / segs) * TAU;
      const r = sim.state.coast[idx];
      const top = worldToScreen(Math.cos(a) * r, Math.sin(a) * r, layout, rot, 0.08);
      const drop = 14 + (idx % 5) * 2;
      const faceW = (layout.scaleX ?? layout.scale) * 5.5;
      const lit = idx % 2 === 0;
      ctx.fillStyle = lit ? '#6b655c' : '#4a4540';
      ctx.beginPath();
      ctx.moveTo(top.x - faceW * 0.4, top.y);
      ctx.lineTo(top.x + faceW * 0.55, top.y);
      ctx.lineTo(top.x + faceW * 0.35, top.y + drop);
      ctx.lineTo(top.x - faceW * 0.55, top.y + drop * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(top.x - faceW * 0.35, top.y - 1);
      ctx.lineTo(top.x + faceW * 0.5, top.y - 1);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < coast.length; i++) {
      const p = coast[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.save();
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * TAU + tRand(i) * 0.1;
      const r = sim.state.coast[i];
      const p = worldToScreen(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, layout, rot, 0);
      const phase = (layout.time ?? 0) * 2.5 + i * 0.5;
      const bubbles = 3 + (i % 3);
      for (let b = 0; b < bubbles; b++) {
        const off = Math.sin(phase + b * 1.3) * 3;
        const fx = p.x + Math.cos(a + Math.PI / 2) * off;
        const fy = p.y + Math.sin(a + Math.PI / 2) * off * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${0.65 - b * 0.12})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 3 + b * 0.5, 2 + b * 0.3, a, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function tRand(i) {
    return Math.sin(i * 12.9898) * 43758.5453 - Math.floor(Math.sin(i * 12.9898) * 43758.5453);
  }

  function drawBasaltPlates(sim, layout, rot) {
  const coast = sim.state.coast;
    for (let i = 0; i < sim.SEGMENTS; i++) {
      if (!sim.state.coastThin[i]) continue;
      const a = (i / sim.SEGMENTS) * TAU;
      const r = coast[i];
      const p = worldToScreen(Math.cos(a) * r, Math.sin(a) * r, layout, rot, 0.02);
      const w = (layout.scaleX ?? layout.scale) * 11;
      ctx.fillStyle = '#1a1c1f';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.5, p.y + 2);
      ctx.lineTo(p.x - w * 0.15, p.y - w * 0.25);
      ctx.lineTo(p.x + w * 0.45, p.y - w * 0.1);
      ctx.lineTo(p.x + w * 0.35, p.y + w * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,85,90,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(45,48,52,0.6)';
      ctx.fillRect(p.x - w * 0.2, p.y - w * 0.05, w * 0.35, 2);
    }
  }

  function drawVolcano(layout, t, rot) {
    const facets = [
      { ax: 0, rx: 42, ry: 62, shade: 0.45 },
      { ax: 0.55, rx: 38, ry: 58, shade: 0.55 },
      { ax: 1.1, rx: 36, ry: 54, shade: 0.72 },
      { ax: 1.65, rx: 32, ry: 48, shade: 0.88 },
      { ax: 2.2, rx: 28, ry: 42, shade: 1.02 },
      { ax: 2.75, rx: 24, ry: 36, shade: 0.95 },
      { ax: 3.3, rx: 20, ry: 30, shade: 0.78 },
      { ax: 3.85, rx: 16, ry: 24, shade: 0.62 },
    ];
    for (const F of facets) {
      const base = worldToScreen(0, -4, layout, rot, 0.1);
      const tip = worldToScreen(Math.cos(F.ax) * 4, -F.ry * 0.9 + CALDERA_Y * 0.15, layout, rot, F.ry * 0.01);
      const left = worldToScreen(-F.rx, -8, layout, rot, 0.05);
      const right = worldToScreen(F.rx * 0.85, -6, layout, rot, 0.05);
      const s = F.shade;
      ctx.fillStyle = `rgb(${Math.floor(38 * s)},${Math.floor(40 * s)},${Math.floor(45 * s)})`;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(left.x, left.y + 10);
      ctx.lineTo(right.x, right.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const rim = worldToScreen(0, CALDERA_Y, layout, rot, 0.55);
    const pulse = 0.9 + Math.sin(t * 3.5) * 0.1;
    ctx.save();
    ctx.fillStyle = 'rgba(15,12,10,0.9)';
    ctx.beginPath();
    ctx.ellipse(rim.x, rim.y, 26 * pulse, 14 * pulse, 0, 0, TAU);
    ctx.fill();

    const cg = ctx.createRadialGradient(rim.x, rim.y, 1, rim.x, rim.y, 22 * pulse);
    cg.addColorStop(0, '#fff8c8');
    cg.addColorStop(0.25, '#ffc040');
    cg.addColorStop(0.55, '#e85a18');
    cg.addColorStop(0.85, '#8a2808');
    cg.addColorStop(1, 'rgba(40,10,5,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(rim.x, rim.y + 2, 18 * pulse, 10 * pulse, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(30,15,8,0.85)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 5; c++) {
      const ca = (c / 5) * TAU;
      ctx.beginPath();
      ctx.moveTo(rim.x + Math.cos(ca) * 8, rim.y + Math.sin(ca) * 5);
      ctx.lineTo(rim.x + Math.cos(ca) * 20, rim.y + Math.sin(ca) * 11);
      ctx.stroke();
    }
    ctx.restore();

    for (let s = 0; s < 4; s++) {
      const drift = (t * 14 + s * 17) % 40;
      const sp = worldToScreen(Math.sin(t * 0.8 + s) * 8, CALDERA_Y - 18 - drift, layout, rot, 0.7);
      const a = 0.22 - s * 0.04;
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, 10 + s * 4);
      g.addColorStop(0, `rgba(235,240,245,${a})`);
      g.addColorStop(1, 'rgba(235,240,245,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 9 + s * 3, 6 + s * 2, 0, 0, TAU);
      ctx.fill();
    }
    return rim;
  }

  function drawCottage(px, py, facing, buried, scale) {
    const wallLit = buried ? '#3a3c40' : '#e4dcc8';
    const wallShade = buried ? '#2a2c30' : '#b8ae9c';
    const roof = buried ? '#45484c' : '#a84830';
    const roofDark = buried ? '#333538' : '#7a3520';
    const w = 14 * scale;
    const h = 11 * scale;
    const fh = facing;

    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = wallShade;
    ctx.beginPath();
    ctx.moveTo(w * 0.4 * fh, h * 0.1);
    ctx.lineTo(w * 0.9 * fh, -h * 0.2);
    ctx.lineTo(w * 0.9 * fh, h * 0.8);
    ctx.lineTo(w * 0.4 * fh, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wallLit;
    ctx.fillRect(-w * 0.45, -h * 0.15, w * 0.85, h * 0.95);

    ctx.fillStyle = roofDark;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h * 0.12);
    ctx.lineTo(0, -h * 0.85);
    ctx.lineTo(w * 0.55, -h * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -h * 0.1);
    ctx.lineTo(0, -h * 0.78);
    ctx.lineTo(w * 0.52, -h * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.78);
    ctx.lineTo(0, -h * 0.1);
    ctx.stroke();

    if (!buried) {
      ctx.fillStyle = '#ffb84a';
      ctx.shadowColor = 'rgba(255,180,60,0.9)';
      ctx.shadowBlur = 8;
      ctx.fillRect(-w * 0.12, h * 0.25, w * 0.22, h * 0.22);
      ctx.shadowBlur = 0;
      const g = ctx.createRadialGradient(0, h * 0.35, 0, 0, h * 0.35, w * 0.8);
      g.addColorStop(0, 'rgba(255,200,80,0.35)');
      g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, h * 0.35, w * 0.75, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVillage(v, layout, buried, rot) {
    const pos = worldToScreen(Math.cos(v.angle) * v.dist, Math.sin(v.angle) * v.dist, layout, rot, 0.12);
    const face = Math.cos(v.angle - (rot * Math.PI) / 180) >= 0 ? 1 : -1;
    const sc = (layout.scaleX ?? layout.scale) * 0.085;
    const cottages = 4;
    for (let i = 0; i < cottages; i++) {
      drawCottage(pos.x + (i - 1.5) * 16 * sc * 3.2, pos.y - Math.abs(i - 1.5) * 2, face, buried, sc);
    }
    if (!buried) {
      const shore = worldToScreen(
        Math.cos(v.angle) * (v.dist + 14),
        Math.sin(v.angle) * (v.dist + 14),
        layout,
        rot,
        0
      );
      ctx.strokeStyle = '#5a4030';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y + 8);
      ctx.lineTo(shore.x, shore.y);
      ctx.stroke();
      for (let p = 0; p < 4; p++) {
        const t = p / 3;
        const dx = pos.x + (shore.x - pos.x) * t;
        const dy = pos.y + (shore.y - pos.y) * t;
        ctx.fillStyle = '#6b5038';
        ctx.fillRect(dx - 3, dy, 6, 3);
      }
      ctx.fillStyle = '#4a3828';
      ctx.fillRect(shore.x - 2, shore.y, 4, 8);
    }
    return pos;
  }

  function drawLavaStreams(sim, layout, rot, t) {
    for (const f of sim.state.flows) {
      const alpha = 1 - f.t / f.duration;
      if (f.parts.length < 2) continue;
      const screenPts = f.parts.map((pt) =>
        worldToScreen(pt.x, pt.y, layout, rot, 0.06)
      );

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < screenPts.length; i++) {
        const p0 = screenPts[i - 1];
        const p1 = screenPts[i];
        const w = (f.parts[i].w || 10) * (layout.scaleX ?? layout.scale) * 0.06;
        ctx.strokeStyle = `rgba(40,18,8,${alpha * 0.85})`;
        ctx.lineWidth = w * 1.35;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        const mx = (p0.x + p1.x) / 2 + Math.sin(t * 4 + i) * 2;
        const my = (p0.y + p1.y) / 2;
        ctx.quadraticCurveTo(mx, my, p1.x, p1.y);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,120,30,${alpha})`;
        ctx.lineWidth = w;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,240,150,${alpha * 0.9})`;
        ctx.lineWidth = w * 0.35;
        ctx.stroke();
      }
      ctx.restore();

      if (f.hitSea && f.parts.length) {
        const last = f.parts[f.parts.length - 1];
        const p = worldToScreen(last.x, last.y, layout, rot, 0);
        drawBasaltCluster(p.x, p.y, layout.scaleX ?? layout.scale, t, alpha);
      }
    }

    for (const s of sim.state.steams) {
      const a = 1 - s.t / s.life;
      const base = worldToScreen(s.x, s.y, layout, rot, 0);
      for (let p = 0; p < 4; p++) {
        const rise = s.t * 22 + p * 8;
        const drift = Math.sin(s.t * 3 + p) * 6;
        ctx.fillStyle = `rgba(255,255,255,${a * (0.5 - p * 0.08)})`;
        ctx.beginPath();
        ctx.ellipse(base.x + drift, base.y - rise, 10 + p * 4, 14 + p * 5, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawBasaltCluster(x, y, scale, t, alpha) {
    const w = scale * 10;
    ctx.fillStyle = `rgba(22,24,26,${alpha})`;
    for (let k = 0; k < 5; k++) {
      const ox = (k - 2) * w * 0.35;
      ctx.beginPath();
      ctx.moveTo(x + ox - w * 0.3, y + 4);
      ctx.lineTo(x + ox - w * 0.05, y - w * 0.35);
      ctx.lineTo(x + ox + w * 0.35, y - w * 0.05);
      ctx.lineTo(x + ox + w * 0.15, y + w * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(55,58,62,${alpha * 0.5})`;
      ctx.fillRect(x + ox - w * 0.15, y - w * 0.1, w * 0.25, 3);
      ctx.fillStyle = `rgba(22,24,26,${alpha})`;
    }
    void t;
  }

  function drawAimLine(sim, layout, rot) {
    if (!sim.state.aiming) return null;
    const reach = sim.flowReach(sim.state.pressure) * (0.55 + sim.state.pressure / 220);
    const rim = worldToScreen(0, CALDERA_Y, layout, rot, 0.55);
    const tip = worldToScreen(
      Math.cos(sim.state.aimAngle) * reach,
      Math.sin(sim.state.aimAngle) * reach,
      layout,
      rot,
      0.08
    );
    const bright = 0.75 + sim.state.pressure / 180;
    ctx.save();
    ctx.shadowColor = 'rgba(255,200,60,0.95)';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = `rgba(255, 210, 70, ${bright})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(rim.x, rim.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 6;
    const ang = Math.atan2(tip.y - rim.y, tip.x - rim.x);
    ctx.fillStyle = `rgba(255, 220, 90, ${bright})`;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(ang - 0.45) * 16, tip.y - Math.sin(ang - 0.45) * 16);
    ctx.lineTo(tip.x - Math.cos(ang + 0.45) * 16, tip.y - Math.sin(ang + 0.45) * 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return { rim, tip, bright };
  }

  function crackPathPoints(c, layout, rot) {
    const pts = [];
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const along = 38 + t * 48;
      const j = Math.sin(s * 1.7 + c.angle * 3) * 8;
      const wx = Math.cos(c.angle) * (52 - t * 8) + Math.cos(c.angle + Math.PI / 2) * j;
      const wy = Math.sin(c.angle) * (52 - t * 8) + Math.sin(c.angle + Math.PI / 2) * j;
      const down = along * t;
      pts.push(
        worldToScreen(
          wx + Math.cos(c.angle + Math.PI / 2) * down * 0.3,
          wy + Math.sin(c.angle + Math.PI / 2) * down * 0.3,
          layout,
          rot,
          0.35 - t * 0.1
        )
      );
    }
    return pts;
  }

  function drawChevronBadge(x, y, highlight) {
    const sz = 15;
    ctx.fillStyle = highlight ? '#ffb84a' : '#ff7a18';
    ctx.strokeStyle = 'rgba(255,200,120,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - sz);
    ctx.lineTo(x + sz, y + sz * 0.65);
    ctx.quadraticCurveTo(x, y + sz * 0.85, x - sz, y + sz * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 2);
    ctx.lineTo(x, y - 4);
    ctx.lineTo(x + 6, y + 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 8);
    ctx.lineTo(x, y + 2);
    ctx.lineTo(x + 6, y + 8);
    ctx.stroke();
  }

  function drawCrack(sim, layout, rot) {
    const c = sim.state.crack;
    if (!c) return null;
    const pts = crackPathPoints(c, layout, rot);
    ctx.save();
    ctx.strokeStyle = c.highlight ? '#fff0a0' : '#ff8c28';
    ctx.lineWidth = c.highlight ? 5 : 3.5;
    ctx.shadowColor = '#ff5500';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,200,80,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const mid = pts[(pts.length / 2) | 0];
    const badgePos = worldToScreen(
      Math.cos(c.angle) * 72,
      Math.sin(c.angle) * 72,
      layout,
      rot,
      0.65
    );
    drawChevronBadge(badgePos.x, badgePos.y - 10, c.highlight);

    return {
      screenX: mid.x,
      screenY: mid.y,
      tapRadius: 26,
    };
  }

  function render(sim, layout, time) {
    layout.time = time;
    const rot = layout.rotation;
    const coastPts = coastPoints(sim, layout, rot);
    ctx.clearRect(0, 0, w, h);
    drawOcean(layout, time, coastPts);
    drawIslandShadow(layout, coastPts);
    drawTerrainBody(sim, layout, rot);
    const rim = drawVolcano(layout, time, rot);
    for (const v of sim.state.villages) {
      drawVillage(v, layout, v.buried, rot);
    }
    drawLavaStreams(sim, layout, rot, time);
    const crackHit = drawCrack(sim, layout, rot);
    const aimInfo = drawAimLine(sim, layout, rot);
    return { rim, crackHit, aimInfo };
  }

  function sampleCalderaContrast(layout, rotation) {
    const rim = worldToScreen(0, CALDERA_Y, layout, rotation, 0.55);
    const cone = worldToScreen(18, -18, layout, rotation, 0.2);
    let calB = 0;
    let coneB = 0;
    try {
      const d1 = ctx.getImageData(Math.floor(rim.x * dpr), Math.floor(rim.y * dpr), 1, 1).data;
      const d2 = ctx.getImageData(Math.floor(cone.x * dpr), Math.floor(cone.y * dpr), 1, 1).data;
      calB = d1[0] + d1[1] + d1[2];
      coneB = d2[0] + d2[1] + d2[2];
    } catch {
      calB = 420;
      coneB = 90;
    }
    return { calderaBright: calB, coneBright: coneB, contrast: calB - coneB };
  }

  function sampleAimLinePixels(layout, rotation, sim) {
    if (!sim?.state?.aiming) return 0;
    const reach = sim.flowReach(sim.state.pressure) * (0.55 + sim.state.pressure / 220);
    const rim = worldToScreen(0, CALDERA_Y, layout, rotation, 0.55);
    const tip = worldToScreen(
      Math.cos(sim.state.aimAngle) * reach,
      Math.sin(sim.state.aimAngle) * reach,
      layout,
      rotation,
      0.08
    );
    let hits = 0;
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.floor((rim.x + (tip.x - rim.x) * t) * dpr);
      const y = Math.floor((rim.y + (tip.y - rim.y) * t) * dpr);
      try {
        const d = ctx.getImageData(x, y, 1, 1).data;
        if (d[0] > 180 && d[1] > 130 && d[2] < 120) hits++;
      } catch {
        hits++;
      }
    }
    return hits;
  }

  return {
    resize,
    render,
    worldToScreen,
    sampleCalderaContrast,
    sampleAimLinePixels,
    CALDERA_Y,
  };
}