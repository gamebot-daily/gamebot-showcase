import { createSim, WORLD } from './sim.js';
import { createRenderer } from './render.js';

const sim = createSim();
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);

const els = {
  obj: document.getElementById('hudObjective'),
  squads: document.getElementById('hudSquads'),
  timer: document.getElementById('hudTimer'),
  btnRestart: document.getElementById('btnRestart'),
  btnMove: document.getElementById('btnMove'),
  btnTrench: document.getElementById('btnTrench'),
  btnRoad: document.getElementById('btnRoad'),
  btnMute: document.getElementById('btnMute'),
  tip: document.getElementById('starterTip'),
  endCard: document.getElementById('endCard'),
  endTitle: document.getElementById('endTitle'),
  endStats: document.getElementById('endStats'),
  btnPlayAgain: document.getElementById('btnPlayAgain'),
};

let lastTf = null;
let layoutCache = null;
let drag = { active: false, squadId: null, sx: 0, sy: 0, wx: 0, wy: 0 };
let trenchDraw = { active: false, points: [], screen: [] };
let last = performance.now();
let audioCtx = null;

function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const topH = Math.min(44, Math.max(36, Math.floor(h * 0.052)));
  const botH = Math.min(56, Math.max(48, Math.floor(h * 0.065)));
  const playH = h - topH - botH;
  const play = { x: 0, y: 0, w, h: playH };
  document.documentElement.style.setProperty('--top-hud', `${topH}px`);
  document.documentElement.style.setProperty('--bot-hud', `${botH}px`);
  return { w, h: playH, topH, botH, play, fullH: h };
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateHud() {
  els.obj.textContent =
    sim.phase === 'destroy' ? 'OBJ: DESTROY HUB' : 'OBJ: EXTRACT SOUTH';
  els.squads.textContent = `SQUADS ${sim.livingFriendlyCount()}/3`;
  els.timer.textContent = fmtTime(sim.elapsed);
  els.btnTrench.textContent = `TRENCH ${sim.trenchCharges}`;
  els.btnRoad.textContent = sim.roadRoute === 'MAIN' ? 'ROAD: MAIN' : 'ROAD: BACK';
  els.btnMove.classList.toggle('active', sim.mode === 'MOVE');
  els.btnTrench.classList.toggle('active', sim.mode === 'TRENCH');
  if (sim.commandsIssued >= 2) els.tip.hidden = true;
}

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function blip(freq, dur) {
  if (sim.muteAudio || !audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.frequency.value = freq;
  g.gain.value = 0.04;
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  o.stop(audioCtx.currentTime + dur);
}

function showEnd() {
  els.endCard.hidden = false;
  const win = sim.endState === 'win';
  els.endTitle.textContent = win ? 'MISSION SUCCESS' : 'TASK FORCE LOST';
  els.endStats.textContent = win
    ? `Squads: ${sim.livingFriendlyCount()} · Trucks ambushed: ${sim.trucksAmbushed} · Time ${fmtTime(sim.elapsed)}`
    : `Time ${fmtTime(sim.elapsed)}`;
  blip(win ? 520 : 180, 0.2);
}

function hideEnd() {
  els.endCard.hidden = true;
}

function restart() {
  sim.reset();
  hideEnd();
  drag.active = false;
  trenchDraw.active = false;
  trenchDraw.points = [];
  updateHud();
}

function pickSquad(screenX, screenY, tf) {
  let best = null;
  let bestD = 48;
  for (const f of sim.friendly) {
    if (!sim.squadAlive(f)) continue;
    const p = renderer.toScreen(f.x, f.y, tf);
    const d = Math.hypot(p.x - screenX, p.y - screenY);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  return { x, y };
}

function onDown(e) {
  e.preventDefault();
  ensureAudio();
  if (sim.endState) return;
  if (!lastTf) return;
  const { x, y } = pointerPos(e);
  if (sim.mode === 'TRENCH') {
    trenchDraw.active = true;
    const w = renderer.toWorld(x, y, lastTf);
    trenchDraw.points = [w];
    trenchDraw.screen = [{ x, y }];
    return;
  }
  const sq = pickSquad(x, y, lastTf);
  if (!sq) return;
  drag.active = true;
  drag.squadId = sq.id;
  const p = renderer.toScreen(sq.x, sq.y, lastTf);
  drag.sx = p.x;
  drag.sy = p.y;
  drag.wx = sq.x;
  drag.wy = sq.y;
}

function onMove(e) {
  if (!lastTf) return;
  const { x, y } = pointerPos(e);
  if (trenchDraw.active) {
    const w = renderer.toWorld(x, y, lastTf);
    const last = trenchDraw.points[trenchDraw.points.length - 1];
    if (Math.hypot(w.x - last.x, w.y - last.y) > 6) {
      trenchDraw.points.push(w);
      trenchDraw.screen.push({ x, y });
    }
    return;
  }
  if (!drag.active) return;
  const w = renderer.toWorld(x, y, lastTf);
  drag.wx = w.x;
  drag.wy = w.y;
}

function onUp() {
  if (trenchDraw.active) {
    trenchDraw.active = false;
    if (trenchDraw.points.length >= 2) {
      sim.addTrench(trenchDraw.points.map((p) => ({ ...p })));
      sim.mode = 'MOVE';
      blip(280, 0.08);
    }
    trenchDraw.points = [];
    trenchDraw.screen = [];
    updateHud();
    return;
  }
  if (drag.active && drag.squadId) {
    sim.issueMove(drag.squadId, drag.wx, drag.wy);
    blip(400, 0.05);
    updateHud();
  }
  drag.active = false;
  drag.squadId = null;
}

els.btnRestart.addEventListener('click', restart);
els.btnPlayAgain.addEventListener('click', restart);
els.btnMove.addEventListener('click', () => {
  sim.mode = 'MOVE';
  updateHud();
});
els.btnTrench.addEventListener('click', () => {
  if (sim.trenchCharges <= 0) return;
  sim.mode = 'TRENCH';
  updateHud();
});
els.btnRoad.addEventListener('click', () => {
  sim.roadRoute = sim.roadRoute === 'MAIN' ? 'BACK' : 'MAIN';
  updateHud();
});
els.btnMute.addEventListener('click', () => {
  sim.muteAudio = !sim.muteAudio;
  els.btnMute.classList.toggle('muted', sim.muteAudio);
});

canvas.addEventListener('pointerdown', onDown);
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  layoutCache = layout();
  const prevEnd = sim.endState;
  sim.tick(dt);
  if (sim.endState && !prevEnd) showEnd();
  updateHud();
  const ui = {
    drag: {
      active: drag.active,
      sx: drag.sx,
      sy: drag.sy,
      wx: drag.wx,
      wy: drag.wy,
    },
    trenchPts: trenchDraw.points,
    trenchScreen: trenchDraw.screen,
  };
  const out = renderer.frame(sim, layoutCache, ui);
  lastTf = out.tf;
  requestAnimationFrame(loop);
}

function worldToScreen(wx, wy) {
  if (!lastTf) return { x: 0, y: 0 };
  return renderer.toScreen(wx, wy, lastTf);
}

window.__IRON_SECTOR__ = {
  getState: () => sim.snapshot(),
  issueMove: (id, x, y) => sim.issueMove(id, x, y),
  setTimeScale: (v) => sim.setTimeScale(v),
  getSquadScreenPos: (id) => {
    const sq = sim.friendly.find((f) => f.id === id);
    if (!sq) return null;
    return worldToScreen(sq.x, sq.y);
  },
  getHubScreenPos: () => worldToScreen(sim.map.hub.x, sim.map.hub.y),
  getEnemyTruckScreenPos: () => {
    const tr = sim.trucks.find((t) => t.team === 'enemy' && t.hp > 0);
    if (!tr) return null;
    const p = sim.truckPos(tr);
    return worldToScreen(p.x, p.y);
  },
  samplePlayfieldPixel: (sx, sy) => {
    if (!layoutCache) return null;
    return renderer.samplePixel(sx, sy, layoutCache);
  },
  layout: () => layoutCache,
  sim,
  restart,
};

requestAnimationFrame(loop);