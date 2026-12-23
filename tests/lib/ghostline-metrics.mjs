/**
 * In-browser metric collection for GHOSTLINE helipad (sector 1) visual harness.
 * Returns plain data objects — no assertions.
 */

export async function collectHelipadMetrics(page) {
  return page.evaluate(async () => {
    const g = window.__GHOSTLINE__;
    if (!g?.sceneMgr?.camera || !g.canvas) {
      return { ok: false, reason: 'no __GHOSTLINE__ scene' };
    }

    if (typeof g.sceneMgr.onResize === 'function') {
      g.sceneMgr.onResize();
    }

    const camera = g.sceneMgr.camera;
    camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const canvas = g.canvas;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');

    const render = () => {
      if (typeof g.sceneMgr.render === 'function') {
        g.sceneMgr.render();
      }
    };

    const projectWorld = (wx, wy, wz) => {
      const p = g.playerMesh.position.clone();
      p.x = wx;
      p.y = wy;
      p.z = wz;
      p.project(camera);
      if (p.z > 1) return null;
      return {
        sx: (p.x * 0.5 + 0.5) * w,
        sy: (-p.y * 0.5 + 0.5) * h,
        ndcZ: p.z,
      };
    };

    const onCanvas = (pt) =>
      pt && pt.ndcZ <= 1 && pt.sx >= 2 && pt.sx <= w - 2 && pt.sy >= 2 && pt.sy <= h - 2;

    const projectObj = (obj, wy = 1.1) => {
      if (!obj?.position) return null;
      return projectWorld(obj.position.x, wy, obj.position.z);
    };

    const readLumaRgb = (sx, sy, radius = 4) => {
      if (!gl) return null;
      const scaleX = gl.drawingBufferWidth / w;
      const scaleY = gl.drawingBufferHeight / h;
      const bufW = gl.drawingBufferWidth;
      const bufH = gl.drawingBufferHeight;
      const rs = [];
      const gs = [];
      const bs = [];
      for (let oy = -radius; oy <= radius; oy += radius || 1) {
        for (let ox = -radius; ox <= radius; ox += radius || 1) {
          const x = Math.min(bufW - 1, Math.max(0, Math.floor((sx + ox) * scaleX)));
          const y = Math.min(bufH - 1, Math.max(0, Math.floor((sy + oy) * scaleY)));
          const pixel = new Uint8Array(4);
          gl.readPixels(x, bufH - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          rs.push(pixel[0]);
          gs.push(pixel[1]);
          bs.push(pixel[2]);
        }
      }
      const r = rs.reduce((a, b) => a + b, 0) / rs.length;
      const gch = gs.reduce((a, b) => a + b, 0) / gs.length;
      const bch = bs.reduce((a, b) => a + b, 0) / bs.length;
      const luma = (r + gch + bch) / 3;
      const max = Math.max(r, gch, bch);
      const min = Math.min(r, gch, bch);
      const sat = max === 0 ? 0 : ((max - min) / max) * 100;
      return { r, g: gch, b: bch, luma, sat };
    };

    const tick = (dt = 0.05) => {
      if (typeof g._updateEnemies === 'function' && g.mode === 'playing') {
        g._updateEnemies(dt);
      }
      g.worldFx.update(dt, camera, canvas, g.enemies);
      render();
    };

    const materialSat = (r, g, b) => {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return max === 0 ? 0 : ((max - min) / max) * 100;
    };

    const enemyMaterialLuma = (enemy) => {
      let lumaSum = 0;
      let satSum = 0;
      let weight = 0;
      enemy.mesh?.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m?.color) continue;
          const src = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b > 0.02) ? m.emissive : m.color;
          const r = src.r * 255;
          const g = src.g * 255;
          const b = src.b * 255;
          const l = (r + g + b) / 3;
          const w = 1 + (m.emissiveIntensity || 0) * 2;
          lumaSum += l * w;
          satSum += materialSat(r, g, b) * w;
          weight += w;
        }
      });
      if (!weight) return null;
      return { luma: lumaSum / weight, sat: satSum / weight };
    };

    const roles = {};
    for (const type of ['striker', 'armored', 'turret']) {
      const enemy = g.enemies.find((e) => e.alive && e.type === type);
      if (!enemy) continue;
      const sample = enemyMaterialLuma(enemy);
      if (sample) roles[type] = sample;
    }

    const recordAnchor = (enemy, frame) => {
      if (!enemy.alive) return;
      const role =
        enemy.type === 'striker'
          ? 'striker'
          : enemy.type === 'armored'
            ? 'armored'
            : enemy.type === 'turret'
              ? 'turret'
              : null;
      if (!role) return;
      const wy = role === 'turret' ? 1.05 : 1.75;
      const pt = projectWorld(enemy.x, wy, enemy.z);
      if (!pt || pt.ndcZ > 1) return;
      const sy = pt.sy + (role === 'turret' ? 24 : 32);
      if (pt.sx < 8 || pt.sx > w - 8 || sy < 12 || sy > h - 12) return;
      const prev = anchorByRole.get(role);
      if (!prev || frame >= prev.frame) {
        anchorByRole.set(role, { role, sx: pt.sx, sy, enemyId: enemy.id, frame });
      }
    };

  const anchorByRole = new Map();
  const helipadLayout = [
    { role: 'striker', wx: 9.2, wy: 1.75, wz: -5.7 },
    { role: 'armored', wx: 5.8, wy: 1.75, wz: -1.1 },
    { role: 'turret', wx: 1.2, wy: 1.05, wz: -2.9 },
  ];
  render();
  for (const spot of helipadLayout) {
    const pt = projectWorld(spot.wx, spot.wy, spot.wz);
    if (!pt || pt.ndcZ > 1) continue;
    anchorByRole.set(spot.role, {
      role: spot.role,
      sx: pt.sx,
      sy: pt.sy + (spot.role === 'turret' ? 24 : 32),
      frame: 0,
      layout: true,
    });
  }
  for (const enemy of g.enemies) recordAnchor(enemy, 0);

    /** HP pip samples across several gameplay ticks (enemies at live positions). */
    const pipSamples = [];
    const enemyTrail = new Map();
    for (let frame = 0; frame < 24; frame++) {
      tick(0.05);
      for (const pipWrap of document.querySelectorAll('.world-hp-pips')) {
        const id = Number(pipWrap.dataset.enemyId);
        const enemy = g.enemies.find((e) => e.id === id && e.alive);
        if (!enemy?.mesh?.position) continue;
        const head = enemy.mesh.position.clone();
        head.y += 1.65;
        head.project(camera);
        if (head.z > 1) continue;
        const px = (head.x * 0.5 + 0.5) * w;
        const py = (-head.y * 0.5 + 0.5) * h;
        const pr = pipWrap.getBoundingClientRect();
        const pipCx = pr.left + pr.width / 2 - rect.left;
        const pipCy = pr.top + pr.height / 2 - rect.top;
        let nearestOtherDx = null;
        for (const other of g.enemies) {
          if (!other.alive || other.id === enemy.id || other.maxHp <= 1) continue;
          const oh = other.mesh.position.clone();
          oh.y += 1.65;
          oh.project(camera);
          if (oh.z > 1) continue;
          const ox = (oh.x * 0.5 + 0.5) * w;
          const oy = (-oh.y * 0.5 + 0.5) * h;
          const d = Math.hypot(pipCx - ox, pipCy - oy);
          if (nearestOtherDx == null || d < nearestOtherDx) nearestOtherDx = d;
        }
        const ownDx = Math.abs(pipCx - px);
        const ownDy = Math.abs(pipCy - py);
        recordAnchor(enemy, frame);
        const trail = enemyTrail.get(id) || { minX: enemy.x, maxX: enemy.x, minZ: enemy.z, maxZ: enemy.z };
        trail.minX = Math.min(trail.minX, enemy.x);
        trail.maxX = Math.max(trail.maxX, enemy.x);
        trail.minZ = Math.min(trail.minZ, enemy.z);
        trail.maxZ = Math.max(trail.maxZ, enemy.z);
        enemyTrail.set(id, trail);
        pipSamples.push({
          frame,
          id,
          type: enemy.type,
          dx: ownDx,
          dy: ownDy,
          pipOwnDist: Math.hypot(ownDx, ownDy),
          nearestOtherDx,
          misassigned: nearestOtherDx != null && nearestOtherDx + 6 < Math.hypot(pipCx - px, pipCy - py),
          enemyX: enemy.x,
          enemyZ: enemy.z,
        });
      }
    }

    const pipByEnemy = new Map();
    for (const s of pipSamples) {
      const prev = pipByEnemy.get(s.id);
      if (!prev || s.dx + s.dy < prev.dx + prev.dy) pipByEnemy.set(s.id, s);
    }
    const pipAlign = [...pipByEnemy.values()];

    for (let i = 0; i < 6; i++) {
      tick(0.04);
    }
    render();

    const sampleRole = (enemy, localY = 1.05) => {
      if (!enemy?.mesh?.position) return null;
      const wp = enemy.mesh.position.clone();
      wp.y += localY;
      wp.project(camera);
      if (wp.z > 1) return null;
      const pt = {
        sx: (wp.x * 0.5 + 0.5) * w,
        sy: (-wp.y * 0.5 + 0.5) * h,
        ndcZ: wp.z,
      };
      if (!onCanvas(pt)) return null;
      const sample = readLumaRgb(pt.sx, pt.sy, 5);
      if (!sample) return null;
      return { ...sample, ...pt, enemyId: enemy.id };
    };

    const meshWorldXYAspect = (mesh) => {
      if (!mesh) return null;
      const Vec3 = mesh.position.constructor;
      mesh.updateWorldMatrix(true, true);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      mesh.traverse((c) => {
        if (!c.isMesh || !c.geometry?.attributes?.position) return;
        const pos = c.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 120));
        for (let i = 0; i < pos.count; i += step) {
          const v = new Vec3(pos.getX(i), pos.getY(i), pos.getZ(i));
          c.localToWorld(v);
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
      });
      if (!Number.isFinite(minY)) return null;
      const hx = maxX - minX;
      const hy = maxY - minY;
      return { hx, hy, worldAspect: hy / Math.max(hx, 0.08) };
    };

    const anchorPoints = [...anchorByRole.values()];

    let orangeProp = 0;
    const orangeMeshes = [];
    g.props?.forEach((p) => {
      if (p.destroyed || !p.mesh) return;
      p.mesh.traverse((o) => {
        if (!o.isMesh || !o.material?.color) return;
        const r = o.material.color.r * 255;
        const gv = o.material.color.g * 255;
        const b = o.material.color.b * 255;
        if (r > 150 && gv > 40 && gv < 200 && b < 100 && r - b > 40) {
          orangeProp++;
          orangeMeshes.push({ type: p.type, r, g: gv, b });
        }
      });
    });

    let turretScreenBand = null;

    let turretMetrics = null;
    const turret = g.enemies.find((e) => e.alive && e.type === 'turret');
    if (turret?.mesh) {
      const sc = turret.mesh.scale;
      const bounds = meshWorldXYAspect(turret.mesh);
      const worldAspect = bounds?.worldAspect ?? sc.y / Math.max(sc.x, 1e-4);
      const base = projectWorld(turret.x, 0.1, turret.z);
      const top = projectWorld(turret.x, 1.8, turret.z);
      const left = projectWorld(turret.x - 0.7, 0.9, turret.z);
      const right = projectWorld(turret.x + 0.7, 0.9, turret.z);
      let screenAspect = null;
      if (base && top && left && right && onCanvas(base)) {
        const screenH = Math.abs(top.sy - base.sy);
        const screenW = Math.abs(right.sx - left.sx);
        screenAspect = screenW > 3 ? screenH / screenW : null;
      }
      if (base && top && left && right && onCanvas(base)) {
        turretScreenBand = {
          x0: Math.max(0, Math.min(left.sx, right.sx) / w - 0.04),
          x1: Math.min(1, Math.max(left.sx, right.sx) / w + 0.04),
          y0: Math.max(0, Math.min(base.sy, top.sy) / h - 0.02),
          y1: Math.min(1, Math.max(base.sy, top.sy) / h + 0.02),
        };
      }
      turretMetrics = {
        worldAspect,
        bounds,
        screenAspect,
        scale: { x: sc.x, y: sc.y, z: sc.z },
        turretScreenBand,
      };
    }

    const strikers = g.enemies.filter((e) => e.alive && e.type === 'striker');
    const pipMisassigned = pipSamples.some((p) => p.misassigned);
  const aliveEnemies = g.enemies.filter((e) => e.alive).length;
  const enemyMovement = [...enemyTrail.values()].reduce(
    (m, t) => Math.max(m, t.maxX - t.minX + (t.maxZ - t.minZ)),
    0,
  );
    return {
      ok: true,
      mode: g.mode,
      pipAlign,
      pipWorstDx: pipAlign.length ? Math.max(...pipAlign.map((p) => p.dx)) : null,
      pipWorstDy: pipAlign.length ? Math.max(...pipAlign.map((p) => p.dy)) : null,
      pipMisassigned,
      pipSampleCount: pipSamples.length,
      pipEnemyCount: pipAlign.length,
      anchorPoints,
      roles,
      viewport: { w, h },
      orangeProps: { count: orangeProp, meshes: orangeMeshes },
      turretScreenBand: turretMetrics?.turretScreenBand ?? turretScreenBand,
      turret: turretMetrics,
      strikerCount: strikers.length,
      aliveEnemies,
      enemyMovement,
    };
  });
}

async function helipadShortTap(page) {
  await page.evaluate(() => {
    const canvas = document.getElementById('webgl-canvas');
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.55;
    const makeTouch = (id, x, y) =>
      new Touch({
        identifier: id,
        target: canvas,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y,
        radiusX: 1,
        radiusY: 1,
        force: 1,
      });
    const start = makeTouch(40, cx, cy);
    canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [start], targetTouches: [start], changedTouches: [start] }));
    const end = makeTouch(40, cx + 3, cy + 3);
    canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [end] }));
  });
  await page.waitForTimeout(350);
}

export async function launchHelipadSector(page) {
  const playing = await page.evaluate(() => window.__GHOSTLINE__?.mode === 'playing');
  if (playing) return;
  await page.waitForFunction(() => window.__GHOSTLINE__?.characterModels != null, { timeout: 45_000 }).catch(() => {});
  await page.locator('#ov-select').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#ov-select').click();
  await page.locator('[data-sector="skyline_helipad"]').click();
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#webgl-canvas').waitFor({ state: 'visible', timeout: 10_000 });
  await page.waitForTimeout(1200);
  await helipadShortTap(page);
}