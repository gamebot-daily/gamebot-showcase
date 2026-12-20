import { createAudio } from './audio.js?v=shear-ch1-2';
import { createSim } from './sim.js?v=shear-ch1-2';
import { createView } from './scene.js?v=shear-ch1-2';
import { ROOM_TIPS } from './rooms.js?v=shear-ch1-2';

const VER = 'shear-ch1-2';
const SWIPE_MIN = 32;
const TAP_DRAG_MAX = 22;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
const SWIPE_MIN_EFFECTIVE = isCoarsePointer ? 40 : SWIPE_MIN;

const canvas = document.getElementById('game');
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
  controlHint: document.getElementById('controlHint'),
};

let room1HasMoved = false;
let room1HasSheared = false;
let controlHintCompact = false;

let muted = false;
let lastScreen = 'title';
let last = 0;
let pointer = { id: null, x0: 0, y0: 0, x: 0, y: 0, mode: '', maxDrag: 0 };
let slideStart = 0;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  view.resize(w, h);
}

function updateControlHint() {
  const el = els.controlHint;
  if (!el) return;
  const st = sim.state;
  if (st.screen !== 'play' || st.room !== 1) {
    el.hidden = true;
    return;
  }
  let text = '';
  if (!room1HasMoved) text = 'Tap any deck floor to move Kael';
  else if (!room1HasSheared) text = 'Swipe across the deck to Shear, then drag a half to slide';
  else if (!st.catwalkAligned) text = 'Drag the deck half until the catwalk aligns';
  else text = 'Tap across the bridge to the exit';
  el.textContent = text;
  el.hidden = false;
  el.classList.toggle('compact', controlHintCompact && room1HasMoved && room1HasSheared);
  if (room1HasMoved && room1HasSheared && st.catwalkAligned) {
    el.classList.add('compact');
    controlHintCompact = true;
  }
}

function resetTutorialFlags() {
  room1HasMoved = false;
  room1HasSheared = false;
  controlHintCompact = false;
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
  if (st.comms && st.commsTimer > 0) {
    els.comms.hidden = false;
    els.commsWho.textContent = st.comms.who;
    els.commsLine.textContent = st.comms.line;
    els.comms.style.opacity = Math.min(1, st.commsTimer);
  } else {
    els.comms.hidden = true;
  }
  document.getElementById('hud').hidden = st.screen === 'title';
  updateControlHint();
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
  showOverlays();
}

function startGame() {
  audio.resume();
  resetTutorialFlags();
  view.onRoomChange();
  sim.start();
  showOverlays();
  updateHud();
}

function resetRoom() {
  view.onRoomChange();
  sim.resetRoom(sim.state.room || 1);
  if ((sim.state.room || 1) === 1) resetTutorialFlags();
  else els.controlHint && (els.controlHint.hidden = true);
  updateHud();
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
  document.getElementById('btnResume').addEventListener('click', () => {
    sim.state.screen = 'play';
    sim.resume();
    showOverlays();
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
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (sim.state.screen === 'play') setScreen('pause');
      else if (sim.state.screen === 'pause') {
        sim.state.screen = 'play';
        sim.resume();
        showOverlays();
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sim.state.screen === 'play') setScreen('pause');
  });
}

function fillHowTips() {
  const room = sim.state.room || 1;
  const tips = ROOM_TIPS[room] || ROOM_TIPS[1];
  els.howTips.innerHTML =
    '<p class="how-controls">Tap walkable floor to sprint. Swipe (≥32px) to Shear. Drag a deck half along the seam, then release to snap.</p>' +
    tips.map((t) => `<li>${t}</li>`).join('');
}

function pointerToWorld(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  return view.worldFromScreen(x, y, rect.width, rect.height);
}

function onTap(wx, wz) {
  if (sim.state.screen !== 'play' || sim.state.paused) return;
  if (sim.state.riftActive) return;
  sim.moveKael(wx, wz);
  const path = sim.state.kael.path;
  if (path && path.length) {
    room1HasMoved = true;
    if (room1HasSheared) controlHintCompact = true;
    view.spawnTapPulse(path[0].x, path[0].z);
  }
}

canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  canvas.setPointerCapture(ev.pointerId);
  pointer.id = ev.pointerId;
  pointer.x0 = pointer.x = ev.clientX;
  pointer.y0 = pointer.y = ev.clientY;
  pointer.maxDrag = 0;
  pointer.mode = sim.state.riftActive ? 'slide' : 'tap';
  slideStart = sim.state.slide.dist || 0;
  audio.resume();
});

canvas.addEventListener('pointermove', (ev) => {
  if (pointer.id !== ev.pointerId) return;
  pointer.x = ev.clientX;
  pointer.y = ev.clientY;
  pointer.maxDrag = Math.max(pointer.maxDrag, Math.hypot(ev.clientX - pointer.x0, ev.clientY - pointer.y0));
  if (pointer.mode === 'slide' && sim.state.riftActive) {
    const dx = ev.clientX - pointer.x0;
    const dy = ev.clientY - pointer.y0;
    const dist = Math.max(-28, Math.min(28, slideStart + (dx + dy) * 0.12));
    const side = dx + dy > 0 ? 'B' : 'A';
    sim.slide(side, dist);
  }
});

canvas.addEventListener('pointerup', (ev) => {
  if (pointer.id !== ev.pointerId) return;
  const dx = ev.clientX - pointer.x0;
  const dy = ev.clientY - pointer.y0;
  const dist = Math.hypot(dx, dy);
  const w0 = pointerToWorld({ clientX: pointer.x0, clientY: pointer.y0 });
  const w1 = pointerToWorld({ clientX: ev.clientX, clientY: ev.clientY });

  if (pointer.mode === 'slide' && sim.state.riftActive) {
    if (Math.abs(sim.state.slide.dist) >= 12) sim.snap();
    else sim.slide(sim.state.slide.side, sim.state.slide.dist);
  } else if (pointer.maxDrag < TAP_DRAG_MAX && dist < TAP_DRAG_MAX + 6) {
    onTap(w1.x, w1.z);
  } else if (dist >= SWIPE_MIN_EFFECTIVE && pointer.maxDrag >= TAP_DRAG_MAX) {
    const didCut = sim.cut(w0.x, w0.z, w1.x, w1.z);
    if (didCut) {
      room1HasSheared = true;
      if (room1HasMoved) controlHintCompact = true;
      const c = sim.state.cut;
      if (c) {
        c.dx = w1.x - w0.x;
        c.dz = w1.z - w0.z;
      }
    }
  } else if (dist < TAP_DRAG_MAX) {
    onTap(w1.x, w1.z);
  }
  pointer.id = null;
  updateControlHint();
});

function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  if (sim.state.screen === 'play' && !sim.state.paused) sim.step(dt);
  view.render(sim, dt);
  syncScreenUi();
  requestAnimationFrame(loop);
}

bindUi();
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
  cut(x1, y1, x2, y2) {
    return sim.cut(x1, y1, x2, y2);
  },
  slide(side, dist) {
    sim.slide(side, dist);
  },
  snap() {
    return sim.snap();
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