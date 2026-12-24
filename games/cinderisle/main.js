import { createSim } from './sim.js?v=cinderisle-v1';
import { createRenderer } from './render.js?v=cinderisle-v1';

const VER = 'cinderisle-v1';
const canvas = document.getElementById('view');
const sim = createSim();
const renderer = createRenderer(canvas);

const els = {
  hudTimer: document.getElementById('hudTimer'),
  hudLand: document.getElementById('hudLand'),
  meterFill: document.getElementById('meterFill'),
  btnRotate: document.getElementById('btnRotate'),
  btnMute: document.getElementById('btnMute'),
  hintPill: document.getElementById('hintPill'),
  endOverlay: document.getElementById('endOverlay'),
  endTitle: document.getElementById('endTitle'),
  endStats: document.getElementById('endStats'),
  endBest: document.getElementById('endBest'),
  btnPlayAgain: document.getElementById('btnPlayAgain'),
  crackBadge: document.getElementById('crackBadge'),
};

let muted = false;
let last = performance.now();
let crackHit = null;
const pointer = { id: null, x0: 0, y0: 0, x: 0, y: 0, t0: 0, onCrack: false };

function safeTop() {
  return 8 + (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('env(safe-area-inset-top)')) || 0);
}

function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const hudH = 44;
  const hudTop = safeTop() + 8;
  const meterReserve = 56;
  const bottomPad = 72;
  const playTop = hudTop + hudH + 8;
  const playBottom = h - bottomPad;
  const playH = Math.max(120, playBottom - playTop);
  const playLeft = 12;
  const playRight = w - meterReserve;
  const playW = Math.max(100, playRight - playLeft);
  const cx = playLeft + playW * 0.46;
  const cy = playTop + playH * 0.54;
  const tilt = 0.46;
  const scaleX = (playW * 0.64) / (sim.BASE_RADIUS * 2.0);
  const scaleY = (playH * 0.52) / (sim.BASE_RADIUS * 2.0);
  const scale = scaleX;
  return {
    w,
    h,
    hudH,
    hudTop,
    playTop,
    playH,
    playW,
    playLeft,
    playRight,
    cx,
    cy,
    scale,
    scaleX,
    scaleY,
    tilt,
    rotation: sim.state.rotation,
    islandRight: cx + sim.BASE_RADIUS * scaleX * 0.98,
    islandSpanW: sim.BASE_RADIUS * 2 * scaleX * 0.98,
    islandSpanH: sim.BASE_RADIUS * 2 * scaleY * 0.98,
  };
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function updateHud() {
  const st = sim.publicState();
  els.hudTimer.textContent = fmtTime(st.timeLeft);
  els.hudLand.textContent = `Land ${Math.round(st.landPct)}%`;
  els.meterFill.style.height = `${st.pressure}%`;

  let hint = '';
  if (st.screen === 'end') {
    els.hintPill.hidden = true;
  } else if (st.crackHint && st.crack && !st.hintHidden) {
    hint = 'Tap the crack to bleed pressure.';
    els.hintPill.hidden = false;
  } else if (st.crackHint && st.crack && st.hintHidden) {
    hint = 'Tap the crack to bleed pressure.';
    els.hintPill.hidden = false;
  } else if (!st.hintHidden) {
    hint = 'Drag to aim. Hold. Release to erupt.';
    els.hintPill.hidden = false;
  } else {
    els.hintPill.hidden = true;
  }
  if (hint) els.hintPill.textContent = hint;

  if (st.screen === 'end') {
    els.endOverlay.hidden = false;
    els.endTitle.textContent = st.result === 'win' ? 'The island endured' : 'The sea took it';
    const saved = st.villages.filter((v) => !v.buried).length;
    els.endStats.textContent = `Land ${Math.round(st.landPct)}% · Villages saved ${saved}/2`;
    sim.saveBest();
    const best = sim.loadBest();
    if (best) {
      els.endBest.hidden = false;
      els.endBest.textContent = `Best Land ${Math.round(best.land)}% · ${best.villages} village(s)`;
    }
  } else {
    els.endOverlay.hidden = true;
  }
}

function screenToWorldAngle(sx, sy) {
  return renderer.screenToAimAngle(sx, sy);
}

function placeCrackBadge(hit) {
  if (!hit || !sim.state.crack || sim.state.screen !== 'play') {
    els.crackBadge.hidden = true;
    return;
  }
  els.crackBadge.hidden = false;
  const x = Math.max(30, Math.min(window.innerWidth - 30, hit.screenX));
  const y = Math.max(70, Math.min(window.innerHeight - 80, hit.screenY - 36));
  els.crackBadge.style.left = `${x}px`;
  els.crackBadge.style.top = `${y}px`;
}

function hitRotate(px, py) {
  const r = els.btnRotate.getBoundingClientRect();
  return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
}

function hitHud(px, py) {
  const r = document.getElementById('hudBar').getBoundingClientRect();
  return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
}

function hitPlay(px, py, lay) {
  if (px < lay.playLeft || px > lay.playRight) return false;
  if (py < lay.playTop || py > lay.playTop + lay.playH) return false;
  return true;
}

function onCrack(px, py) {
  if (!sim.state.crack) return false;
  const badge = els.crackBadge.getBoundingClientRect();
  if (!els.crackBadge.hidden && px >= badge.left && px <= badge.right && py >= badge.top && py <= badge.bottom) {
    return true;
  }
  if (!crackHit) return false;
  const d = Math.hypot(px - crackHit.screenX, py - crackHit.screenY);
  return d <= Math.max(22, crackHit.tapRadius);
}

function onPointerDown(e) {
  if (sim.state.screen !== 'play') return;
  const x = e.clientX;
  const y = e.clientY;
  if (hitHud(x, y) || hitRotate(x, y)) return;
  const lay = layout();
  if (!hitPlay(x, y, lay)) return;

  pointer.id = e.pointerId;
  pointer.x0 = pointer.x = x;
  pointer.y0 = pointer.y = y;
  pointer.t0 = performance.now();
  pointer.onCrack = onCrack(x, y);

  if (pointer.onCrack && sim.state.crack) {
    sim.state.crack.highlight = true;
    return;
  }

  const ang = screenToWorldAngle(x, y, lay);
  sim.startAim(ang);
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

function onPointerMove(e) {
  if (e.pointerId !== pointer.id) return;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  if (sim.state.screen !== 'play') return;
  const lay = layout();
  if (sim.state.aiming) {
    const ang = screenToWorldAngle(pointer.x, pointer.y, lay);
    sim.updateAim(ang);
    if (sim.state.crack) sim.state.crack.highlight = onCrack(pointer.x, pointer.y);
  }
}

function onPointerUp(e) {
  if (e.pointerId !== pointer.id) return;
  const dx = pointer.x - pointer.x0;
  const dy = pointer.y - pointer.y0;
  const dt = performance.now() - pointer.t0;
  const moved = Math.hypot(dx, dy);
  const lay = layout();

  if (!sim.state.aiming && pointer.onCrack && moved < sim.TAP_MAX_MOVE && dt < sim.TAP_MAX_MS) {
    sim.tapCrack();
  } else if (sim.state.aiming) {
    const bleed = onCrack(pointer.x, pointer.y) && sim.state.crack;
    sim.releaseAim(bleed);
    if (sim.state.crack) sim.state.crack.highlight = false;
  }

  pointer.id = null;
  pointer.onCrack = false;
  updateHud();
  void lay;
}

function onResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(window.innerWidth, window.innerHeight, dpr);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const lay = layout();
  sim.tick(dt, lay);
  const info = renderer.render(sim, lay, now / 1000);
  crackHit = info.crackHit;
  placeCrackBadge(crackHit);
  updateHud();
  requestAnimationFrame(frame);
}

els.btnRotate.addEventListener('click', (e) => {
  e.stopPropagation();
  sim.rotateView();
});

els.btnMute.addEventListener('click', () => {
  muted = !muted;
  els.btnMute.setAttribute('aria-pressed', String(muted));
});

els.btnPlayAgain.addEventListener('click', () => {
  sim.resetRun();
  updateHud();
});

els.crackBadge.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (sim.state.crack) {
    sim.state.crack.highlight = true;
    pointer.id = e.pointerId;
    pointer.x0 = pointer.x = e.clientX;
    pointer.y0 = pointer.y = e.clientY;
    pointer.t0 = performance.now();
    pointer.onCrack = true;
  }
});
els.crackBadge.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  if (pointer.onCrack && sim.state.crack) sim.tapCrack();
  pointer.id = null;
  pointer.onCrack = false;
  if (sim.state.crack) sim.state.crack.highlight = false;
  updateHud();
});

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);

window.addEventListener('resize', onResize);
onResize();
sim.resetRun();
updateHud();
requestAnimationFrame(frame);

function getUiRects() {
  const pick = (id) => {
    const el = document.getElementById(id);
    return el ? el.getBoundingClientRect() : null;
  };
  return {
    hud: pick('hudBar'),
    meter: pick('pressureMeter'),
    rotate: pick('btnRotate'),
    hint: pick('hintPill'),
    end: pick('endOverlay'),
  };
}

function rectsOverlap(a, b) {
  if (!a || !b || b.width === 0) return false;
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

function getLabelRects() {
  const sels = [
    '#hudTitle',
    '#hudTimer',
    '#hudLand',
    '#btnMute',
    '.meter-ticks .max',
    '.meter-ticks .crack',
    '.meter-label',
  ];
  return sels.map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { sel, missing: true };
    const r = el.getBoundingClientRect();
    return { sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
  });
}

window.CINDERISLE = {
  version: VER,
  state: () => sim.publicState(),
  layout,
  getUiRects,
  getLabelRects,
  rectsOverlap,
  getDebug: () => sim.exportDebug(),
  screenToWorldAngle,
  sampleCalderaContrast: () => {
    const lay = layout();
    renderer.render(sim, lay, performance.now() / 1000);
    return renderer.sampleCalderaContrast();
  },
  sampleAimLinePixels: () => {
    if (!sim.state.aiming) sim.startAim(0.75);
    const lay = layout();
    renderer.render(sim, lay, performance.now() / 1000);
    return renderer.sampleAimLinePixels(lay, lay.rotation, sim);
  },
  debugCam: () => renderer.debugCam?.(),
  islandScreenSpan: () => {
    const lay = layout();
    renderer.render(sim, lay, performance.now() / 1000);
    return renderer.islandScreenSpan(sim);
  },
  getCrackHit: () => crackHit,
  triggerRotate: () => sim.rotateView(),
  sim,
};