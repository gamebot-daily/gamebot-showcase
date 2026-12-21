import { createAudio } from './audio.js?v=shear-2d-4';
import { createSim } from './sim.js?v=shear-2d-4';
import { createRenderer } from './render.js?v=shear-2d-4';

const VER = 'shear-2d-4';
const SWIPE_MIN = 24;
const TAP_MAX = 18;

const canvas = document.getElementById('game');
const audio = createAudio();
const sim = createSim(audio);
const renderer = createRenderer(canvas);

const els = {
  hud: document.getElementById('hud'),
  hudScore: document.getElementById('hudScore'),
  sectorLabel: document.getElementById('sectorLabel'),
  hudProgressFill: document.getElementById('hudProgressFill'),
  multBadge: document.getElementById('multBadge'),
  shields: document.getElementById('shields'),
  btnPause: document.getElementById('btnPause'),
  btnMute: document.getElementById('btnMute'),
  overlay: document.getElementById('overlay'),
  overlayCue: document.getElementById('overlayCue'),
  overlayBest: document.getElementById('overlayBest'),
  overlaySector: document.getElementById('overlaySector'),
  finalScore: document.getElementById('finalScore'),
  victoryBlock: document.getElementById('victoryBlock'),
  victoryStars: document.getElementById('victoryStars'),
  victoryStats: document.getElementById('victoryStats'),
  btnStart: document.getElementById('btnStart'),
  btnRetry: document.getElementById('btnRetry'),
  btnReplay: document.getElementById('btnReplay'),
  btnEndless: document.getElementById('btnEndless'),
};

let muted = false;
let last = performance.now();
let pointer = { id: null, x0: 0, y0: 0, x: 0, y: 0, shearing: false };

function layout() {
  const hudH = Math.min(52, window.innerHeight * 0.12);
  const playTop = hudH;
  const playH = window.innerHeight - playTop;
  return { hudH, playTop, playH, w: window.innerWidth, h: window.innerHeight };
}

function padScore(n) {
  return String(Math.floor(n)).padStart(5, '0');
}

function updateHud() {
  const st = sim.publicState();
  els.hudScore.textContent = `SCORE ${padScore(st.score)}`;
  els.multBadge.textContent = `x${st.mult}`;
  const pips = els.shields.querySelectorAll('.shield');
  pips.forEach((el, i) => el.classList.toggle('off', i >= st.hp));
  const showSector = st.screen === 'play' && st.gameMode === 'sector01';
  els.sectorLabel.hidden = !showSector;
  if (showSector) {
    const pct = Math.floor((st.levelProgress || 0) * 100);
    els.hudProgressFill.style.width = `${pct}%`;
  } else {
    els.hudProgressFill.style.width = '0%';
  }
}

function updateOverlay() {
  const st = sim.publicState();
  const isVictory = st.screen === 'victory';
  const isGameOver = st.screen === 'gameover';
  els.overlayCue.hidden = isGameOver || isVictory;
  els.finalScore.hidden = !isGameOver;
  els.victoryBlock.hidden = !isVictory;
  els.overlaySector.hidden = isVictory;

  els.btnReplay.hidden = !isVictory;
  els.btnEndless.hidden = !isVictory;
  els.btnRetry.hidden = !isGameOver;

  if (st.screen === 'title') {
    els.btnStart.hidden = false;
    els.overlayBest.hidden = !st.bestScore;
    els.overlayBest.textContent = st.bestScore ? `Best ${padScore(st.bestScore)}` : '';
    els.hud.hidden = true;
    els.overlay.hidden = false;
  } else if (isVictory) {
    els.btnStart.hidden = true;
    els.hud.hidden = false;
    els.overlay.hidden = false;
    els.overlayCue.hidden = true;
    els.overlaySector.hidden = false;
    els.overlaySector.textContent = 'Sector 01 Cleared';
    const filled = '★'.repeat(st.stars || 1) + '☆'.repeat(3 - (st.stars || 1));
    els.victoryStars.textContent = filled;
    els.victoryStats.innerHTML = [
      `Score ${padScore(st.score)}`,
      st.bestScore ? `Best ${padScore(st.bestScore)}` : '',
      `Cores ${st.coresThisRun}`,
      `Void kills ${st.voidKills}`,
    ]
      .filter(Boolean)
      .join('<br>');
  } else if (isGameOver) {
    els.btnStart.hidden = true;
    els.finalScore.textContent = `Final score ${padScore(st.score)}`;
    els.overlayBest.hidden = false;
    els.overlayBest.textContent = st.bestScore ? `Best ${padScore(st.bestScore)}` : '';
    els.hud.hidden = false;
    els.overlay.hidden = false;
  } else if (st.screen === 'play' && !st.paused) {
    els.btnStart.hidden = true;
    els.overlay.hidden = true;
    els.hud.hidden = false;
  }
}

function onResize() {
  renderer.resize();
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const lay = layout();
  try {
    if (sim.state.screen === 'play' || sim.state.screen === 'victory') {
      sim.tick(dt, lay);
      updateHud();
    }
    renderer.draw(sim, lay);
    updateOverlay();
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  const t = e.touches?.[0] || e;
  return { x: t.clientX - r.left, y: t.clientY - r.top };
}

function onPointerDown(e) {
  if (sim.state.screen !== 'play' || sim.state.paused) return;
  const p = pointerPos(e);
  pointer.id = e.pointerId ?? 'touch';
  pointer.x0 = pointer.x = p.x;
  pointer.y0 = pointer.y = p.y;
  pointer.shearing = false;
  canvas.setPointerCapture?.(e.pointerId);
  e.preventDefault();
}

function onPointerMove(e) {
  if (pointer.id == null || (e.pointerId != null && e.pointerId !== pointer.id)) return;
  const p = pointerPos(e);
  pointer.x = p.x;
  pointer.y = p.y;
  const dx = p.x - pointer.x0;
  const dy = p.y - pointer.y0;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (!pointer.shearing && adx >= SWIPE_MIN && adx > ady) {
    pointer.shearing = true;
    sim.beginShear();
  }
  if (pointer.shearing) {
    sim.updateShearDrag(dx);
  }
  e.preventDefault();
}

function onPointerUp(e) {
  if (pointer.id == null) return;
  const dx = pointer.x - pointer.x0;
  const dy = pointer.y - pointer.y0;
  const dist = Math.hypot(dx, dy);
  if (pointer.shearing) {
    sim.releaseShear(layout());
  } else if (dist < TAP_MAX) {
    sim.cancelShear();
  }
  pointer.id = null;
  pointer.shearing = false;
  e.preventDefault();
}

function bindInput() {
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', (e) => {
    if (sim.state.screen !== 'play') return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      sim.beginShear();
      sim.updateShearDrag(-80);
      sim.releaseShear(layout());
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      sim.beginShear();
      sim.updateShearDrag(80);
      sim.releaseShear(layout());
    }
  });
}

els.btnStart.addEventListener('click', () => {
  audio.resume();
  sim.startPlay(layout(), 'sector01');
  updateHud();
  updateOverlay();
});

els.btnRetry.addEventListener('click', () => {
  sim.retry(layout());
  updateHud();
  updateOverlay();
});

els.btnReplay.addEventListener('click', () => {
  sim.startPlay(layout(), 'sector01');
  updateHud();
  updateOverlay();
});

els.btnEndless.addEventListener('click', () => {
  sim.startEndless(layout());
  updateHud();
  updateOverlay();
});

els.btnPause.addEventListener('click', () => {
  const p = !sim.state.paused;
  sim.setPaused(p);
  if (p) els.overlay.hidden = false;
});

els.btnMute.addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  els.btnMute.setAttribute('aria-pressed', String(muted));
});

bindInput();
window.addEventListener('resize', onResize);
onResize();
sim.state.screen = 'title';
updateOverlay();
requestAnimationFrame(frame);

window.SHEAR = {
  version: VER,
  state: () => sim.publicState(),
  applyHit: () => sim.applyHit('test'),
  getDebug: () => sim.exportDebug(),
  layout,
  SWIPE_MIN,
  TAP_MAX,
};