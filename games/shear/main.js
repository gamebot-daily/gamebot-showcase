import { createAudio } from './audio.js?v=shear-ch1-6';
import { createSim } from './sim.js?v=shear-ch1-6';
import { createView } from './scene.js?v=shear-ch1-6';
import { ROOM_TIPS } from './rooms.js?v=shear-ch1-6';

const VER = 'shear-ch1-6';
const SWIPE_MIN = 32;

const canvas = document.getElementById('game');
const shearOverlay = document.getElementById('shearOverlay');
const shearOverlayCtx = shearOverlay?.getContext('2d');
const audio = createAudio();
const sim = createSim(audio);
const view = createView(canvas);

const els = {
  hudDeck: document.getElementById('hudDeck'),
  pips: document.getElementById('pips'),
  pauseBtn: document.getElementById('btnPause'),
  resetBtn: document.getElementById('btnReset'),
  muteBtn: document.getElementById('btnMute'),
  comms: document.getElementById('comms'),
  commsWho: document.getElementById('commsWho'),
  commsLine: document.getElementById('commsLine'),
  overlayTitle: document.getElementById('overlayTitle'),
  overlayPause: document.getElementById('overlayPause'),
  overlayDowned: document.getElementById('overlayDowned'),
  overlayCleared: document.getElementById('overlayCleared'),
  overlayHow: document.getElementById('overlayHow'),
  howTips: document.getElementById('howTips'),
  touchUi: document.getElementById('touchUi'),
  stickZone: document.getElementById('stickZone'),
  stickKnob: document.getElementById('stickKnob'),
  btnShear: document.getElementById('btnShear'),
  shearFx: document.getElementById('shearFx'),
  shearPrompt: document.getElementById('shearPrompt'),
  hudTip: document.getElementById('hudTip'),
};

let muted = false;
let lastScreen = 'title';
let last = 0;
let pointer = { id: null, x0: 0, y0: 0, x: 0, y: 0, mode: '' };
let slideStart = 0;

const stick = {
  active: false,
  id: null,
  cx: 0,
  cy: 0,
  nx: 0,
  nz: 0,
  maxR: 52,
};

const keys = { up: false, down: false, left: false, right: false };

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  view.resize(w, h);
  if (shearOverlay) {
    shearOverlay.width = w * (window.devicePixelRatio || 1);
    shearOverlay.height = h * (window.devicePixelRatio || 1);
    shearOverlay.style.width = `${w}px`;
    shearOverlay.style.height = `${h}px`;
    if (shearOverlayCtx) shearOverlayCtx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
  }
}

function clearShearOverlay() {
  if (!shearOverlayCtx || !shearOverlay) return;
  shearOverlayCtx.clearRect(0, 0, shearOverlay.width, shearOverlay.height);
}

function drawShearOverlay(x0, y0, x1, y1) {
  if (!shearOverlayCtx) return;
  clearShearOverlay();
  const w = shearOverlay.clientWidth;
  const h = shearOverlay.clientHeight;
  const ctx = shearOverlayCtx;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(63,224,255,0.95)';
  ctx.shadowBlur = 18;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(180,255,255,0.95)');
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(120,240,255,0.95)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.shadowBlur = 28;
  ctx.lineWidth = 10;
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const [px, py] of [
    [x0, y0],
    [x1, y1],
  ]) {
    const rg = ctx.createRadialGradient(px, py, 0, px, py, 22);
    rg.addColorStop(0, 'rgba(255,255,255,0.95)');
    rg.addColorStop(0.35, 'rgba(100,235,255,0.65)');
    rg.addColorStop(1, 'rgba(63,224,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(px, py, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  const sparks = 5;
  const t = performance.now() * 0.006;
  for (let i = 0; i < sparks; i++) {
    const u = (i + 0.3) / sparks + Math.sin(t + i) * 0.04;
    const sx = x0 + (x1 - x0) * u;
    const sy = y0 + (y1 - y0) * u;
    ctx.fillStyle = 'rgba(220,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.5 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function updateHud() {
  const st = sim.state;
  els.hudDeck.textContent = `Deck 01 · Room ${st.room || 1}/3`;
  els.pips.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const p = document.createElement('span');
    p.className = 'pip' + (i < st.suitHp ? ' on' : '');
    els.pips.appendChild(p);
  }
  if (st.comms && st.commsTimer > 0 && !(st.shearMode || st.riftActive)) {
    els.comms.hidden = false;
    els.commsWho.textContent = st.comms.who;
    els.commsLine.textContent = st.comms.line;
    els.comms.style.opacity = Math.min(1, st.commsTimer);
  } else {
    els.comms.hidden = true;
  }
  document.getElementById('hud').hidden = st.screen === 'title';

  const playing = st.screen === 'play' && !st.paused;
  els.touchUi.hidden = !playing;

  const inShear = st.shearMode || st.riftActive;
  els.shearFx.hidden = !playing || !inShear;
  if (inShear) {
    els.shearPrompt.textContent = st.riftActive
      ? 'Drag a half to slide, release to weld'
      : 'Swipe across deck to slice';
  }

  els.stickZone.classList.toggle('dim', inShear);
  els.btnShear.classList.toggle('cancel', inShear);
  els.btnShear.textContent = inShear ? 'CANCEL' : 'SHEAR';
  els.btnShear.setAttribute('aria-label', inShear ? 'Cancel shear mode' : 'Slow-motion shear');

  const showTip =
    playing &&
    !inShear &&
    !st.weldScarActive &&
    st.hudTip &&
    !(st.comms && st.commsTimer > 0);
  if (els.hudTip) {
    if (showTip) {
      els.hudTip.hidden = false;
      els.hudTip.textContent = st.hudTip;
    } else {
      els.hudTip.hidden = true;
    }
  }
}

function showOverlays() {
  const s = sim.state.screen;
  lastScreen = s;
  els.overlayTitle.hidden = s !== 'title';
  els.overlayPause.hidden = s !== 'pause';
  els.overlayDowned.hidden = s !== 'downed';
  els.overlayCleared.hidden = s !== 'cleared';
  els.overlayHow.hidden = true;
  document.getElementById('hud').hidden = s === 'title';
}

function syncScreenUi() {
  if (sim.state.screen !== lastScreen) showOverlays();
  updateHud();
}

function setScreen(screen) {
  sim.state.screen = screen;
  if (screen === 'pause') sim.pause();
  else sim.resume();
  if (screen !== 'play') {
    stick.active = false;
    sim.setMoveInput(0, 0);
  }
  showOverlays();
  updateHud();
}

function startGame() {
  audio.resume();
  view.onRoomChange();
  sim.start();
  showOverlays();
  updateHud();
}

function resetRoom() {
  view.onRoomChange();
  sim.resetRoom(sim.state.room || 1);
  sim.cancelShearMode();
  stick.active = false;
  sim.setMoveInput(0, 0);
  updateHud();
}

function toggleShearMode() {
  if (sim.state.screen !== 'play' || sim.state.paused) return;
  if (sim.state.shearMode || sim.state.riftActive) sim.cancelShearMode();
  else sim.enterShearMode();
  updateHud();
}

function keyboardMoveVector() {
  let mx = 0;
  let mz = 0;
  if (keys.left) mx -= 1;
  if (keys.right) mx += 1;
  if (keys.up) mz -= 1;
  if (keys.down) mz += 1;
  return { mx, mz };
}

function applyMovementInput() {
  if (sim.state.screen !== 'play' || sim.state.paused || sim.state.shearMode || sim.state.riftActive) {
    sim.setMoveInput(0, 0);
    return;
  }
  let mx = 0;
  let mz = 0;
  if (stick.active) {
    mx = stick.nx;
    mz = stick.nz;
  } else {
    const k = keyboardMoveVector();
    mx = k.mx;
    mz = k.mz;
  }
  sim.setMoveInput(mx, mz);
}

function stickRadius() {
  const rect = els.stickZone.getBoundingClientRect();
  return Math.min(stick.maxR, rect.width * 0.32);
}

function setStickKnob(dx, dy) {
  const r = stickRadius();
  const len = Math.hypot(dx, dy);
  let sx = dx;
  let sy = dy;
  if (len > r) {
    sx = (dx / len) * r;
    sy = (dy / len) * r;
  }
  els.stickKnob.style.transform = `translate(${sx}px, ${-sy}px)`;
  if (len > 6) {
    stick.nx = sx / r;
    stick.nz = sy / r;
  } else {
    stick.nx = 0;
    stick.nz = 0;
  }
}

function resetStick() {
  stick.active = false;
  stick.id = null;
  stick.nx = 0;
  stick.nz = 0;
  els.stickKnob.style.transform = 'translate(0, 0)';
  sim.setMoveInput(0, 0);
}

function bindStick() {
  const zone = els.stickZone;
  const onDown = (ev) => {
    if (sim.state.shearMode || sim.state.riftActive) {
      sim.exitShearMode();
      updateHud();
    }
    if (sim.state.screen !== 'play' || sim.state.paused) return;
    zone.setPointerCapture(ev.pointerId);
    stick.active = true;
    stick.id = ev.pointerId;
    const rect = zone.getBoundingClientRect();
    stick.cx = rect.left + rect.width / 2;
    stick.cy = rect.top + rect.height / 2;
    setStickKnob(ev.clientX - stick.cx, ev.clientY - stick.cy);
    audio.resume();
    ev.preventDefault();
  };
  zone.addEventListener('pointerdown', onDown);
  zone.addEventListener('pointermove', (ev) => {
    if (stick.id !== ev.pointerId) return;
    setStickKnob(ev.clientX - stick.cx, ev.clientY - stick.cy);
    ev.preventDefault();
  });
  const onUp = (ev) => {
    if (stick.id !== ev.pointerId) return;
    resetStick();
    ev.preventDefault();
  };
  zone.addEventListener('pointerup', onUp);
  zone.addEventListener('pointercancel', onUp);
}

function bindUi() {
  document.getElementById('btnStart').addEventListener('click', startGame);
  els.pauseBtn.addEventListener('click', () => setScreen('pause'));
  els.resetBtn.addEventListener('click', resetRoom);
  els.muteBtn.addEventListener('click', () => {
    muted = !muted;
    audio.setMuted(muted);
    els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  });
  els.btnShear.addEventListener('click', () => {
    audio.resume();
    toggleShearMode();
  });
  document.getElementById('btnResume').addEventListener('click', () => {
    sim.state.screen = 'play';
    sim.resume();
    showOverlays();
    updateHud();
  });
  document.getElementById('btnHow').addEventListener('click', () => {
    els.overlayPause.hidden = true;
    els.overlayHow.hidden = false;
    fillHowTips();
  });
  document.getElementById('btnHowBack').addEventListener('click', () => {
    els.overlayHow.hidden = true;
    els.overlayPause.hidden = false;
  });
  document.getElementById('btnRestartRoom').addEventListener('click', () => {
    resetRoom();
    sim.state.screen = 'play';
    showOverlays();
  });
  document.getElementById('btnBackTitle').addEventListener('click', () => {
    sim.state.screen = 'title';
    sim.pause();
    sim.cancelShearMode();
    view.onRoomChange();
    showOverlays();
  });
  document.getElementById('btnRetry').addEventListener('click', () => {
    sim.state.suitHp = 3;
    resetRoom();
    sim.state.screen = 'play';
    showOverlays();
  });
  document.getElementById('btnDownedTitle').addEventListener('click', () => {
    sim.state.screen = 'title';
    sim.pause();
    view.onRoomChange();
    showOverlays();
  });
  document.getElementById('btnCleared').addEventListener('click', () => {
    sim.state.screen = 'title';
    showOverlays();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Shift') {
      if (sim.state.screen === 'play' && !e.repeat) {
        e.preventDefault();
        toggleShearMode();
      }
    }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (sim.state.screen === 'play') setScreen('pause');
      else if (sim.state.screen === 'pause') {
        sim.state.screen = 'play';
        sim.resume();
        showOverlays();
        updateHud();
      }
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sim.state.screen === 'play') setScreen('pause');
  });
}

function fillHowTips() {
  const room = sim.state.room || 1;
  const tips = ROOM_TIPS[room] || ROOM_TIPS[1];
  els.howTips.innerHTML =
    '<p class="how-controls">Move with the <strong>left thumbstick</strong> (or <strong>WASD / Arrow keys</strong> on desktop). Tap <strong>SHEAR</strong> (<strong>Space</strong> or <strong>Shift</strong>) for slow-mo slice mode — swipe to cut, drag a half along the seam, release to weld.</p>' +
    tips.map((t) => `<li>${t}</li>`).join('');
}

function pointerToWorld(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  return view.worldFromScreen(x, y, rect.width, rect.height);
}

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  if (sim.state.screen !== 'play' || sim.state.paused) return;
  if (!sim.state.shearMode && !sim.state.riftActive) return;
  canvas.setPointerCapture(ev.pointerId);
  pointer.id = ev.pointerId;
  const rect = canvas.getBoundingClientRect();
  pointer.x0 = pointer.x = ev.clientX - rect.left;
  pointer.y0 = pointer.y = ev.clientY - rect.top;
  pointer.mode = sim.state.riftActive ? 'slide' : 'shear';
  slideStart = sim.state.slide.dist || 0;
  sim.state.shearPreview = null;
  clearShearOverlay();
  audio.resume();
});

canvas.addEventListener('pointermove', (ev) => {
  if (pointer.id !== ev.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ev.clientX - rect.left;
  pointer.y = ev.clientY - rect.top;
  if (pointer.mode === 'slide' && sim.state.riftActive) {
    const sdx = pointer.x - pointer.x0;
    const sdy = pointer.y - pointer.y0;
    const axis = sim.state.cut?.slideAxis || 'x';
    const along = axis === 'x' ? sdx : -sdy;
    const dist = Math.max(-28, Math.min(28, slideStart + along * 0.12));
    const side = sim.defaultSlideSide();
    sim.slide(side, dist);
    clearShearOverlay();
  } else if (pointer.mode === 'shear' && sim.state.shearMode) {
    const w0 = pointerToWorld({ clientX: pointer.x0 + rect.left, clientY: pointer.y0 + rect.top });
    const w1 = pointerToWorld({ clientX: ev.clientX, clientY: ev.clientY });
    const sdx = pointer.x - pointer.x0;
    const sdy = pointer.y - pointer.y0;
    sim.state.shearPreview = {
      x1: w0.x,
      z1: w0.z,
      x2: w1.x,
      z2: w1.z,
      screenDx: sdx,
      screenDy: sdy,
    };
    drawShearOverlay(pointer.x0, pointer.y0, pointer.x, pointer.y);
  }
});

canvas.addEventListener('pointerup', (ev) => {
  if (pointer.id !== ev.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  const sdx = (ev.clientX - rect.left) - pointer.x0;
  const sdy = (ev.clientY - rect.top) - pointer.y0;
  const dist = Math.hypot(sdx, sdy);
  const w0 = pointerToWorld({ clientX: pointer.x0 + rect.left, clientY: pointer.y0 + rect.top });
  const w1 = pointerToWorld({ clientX: ev.clientX, clientY: ev.clientY });

  if (pointer.mode === 'slide' && sim.state.riftActive) {
    if (Math.abs(sim.state.slide.dist) >= 4) sim.snap();
    else sim.exitShearMode();
  } else if (pointer.mode === 'shear' && dist >= SWIPE_MIN && sim.state.shearMode) {
    sim.cut(w0.x, w0.z, w1.x, w1.z, sdx, sdy);
  }
  sim.state.shearPreview = null;
  clearShearOverlay();
  pointer.id = null;
  updateHud();
});

function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  applyMovementInput();
  if (sim.state.screen === 'play' && !sim.state.paused) sim.step(dt);
  view.render(sim, dt);
  syncScreenUi();
  requestAnimationFrame(loop);
}

bindUi();
bindStick();
resize();
window.addEventListener('resize', resize);
showOverlays();
requestAnimationFrame(loop);

window.SHEAR = {
  version: VER,
  start() {
    startGame();
  },
  loadRoom(n) {
    audio.resume();
    view.onRoomChange();
    sim.loadRoom(n);
    showOverlays();
    updateHud();
  },
  state: () => sim.publicState(),
  moveKael(x, y) {
    sim.moveKael(x, y);
  },
  setMoveInput(mx, mz) {
    sim.setMoveInput(mx, mz);
  },
  enterShearMode() {
    const ok = sim.enterShearMode();
    updateHud();
    return ok;
  },
  cancelShearMode() {
    const ok = sim.cancelShearMode();
    updateHud();
    return ok;
  },
  toggleSlowMoShear() {
    toggleShearMode();
    return !!(sim.state.shearMode || sim.state.riftActive);
  },
  cut(x1, y1, x2, y2) {
    if (!sim.state.shearMode && !sim.state.riftActive) sim.enterShearMode();
    return sim.cut(x1, y1, x2, y2);
  },
  slide(side, dist) {
    sim.slide(side, dist);
  },
  snap() {
    const ok = sim.snap();
    updateHud();
    return ok;
  },
  step(dt) {
    sim.step(dt);
    view.render(sim, dt);
    syncScreenUi();
  },
  pause() {
    setScreen('pause');
  },
  resume() {
    sim.state.screen = 'play';
    sim.resume();
    showOverlays();
  },
};