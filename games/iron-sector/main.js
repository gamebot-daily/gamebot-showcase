import { createSim, WORLD } from './sim.js';
import { createRenderer } from './render.js';

const sim = createSim();
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);

const els = {
  obj: document.getElementById('hudObjective'),
  units: document.getElementById('hudUnits'),
  trucks: document.getElementById('hudTrucks'),
  timer: document.getElementById('hudTimer'),
  btnRestart: document.getElementById('btnRestart'),
  btnMove: document.getElementById('btnMove'),
  btnTrench: document.getElementById('btnTrench'),
  btnSupply: document.getElementById('btnSupply'),
  btnArty: document.getElementById('btnArty'),
  btnAir: document.getElementById('btnAir'),
  btnHold: document.getElementById('btnHold'),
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
let supplyDraw = { active: false, points: [], screen: [] };
let airDraw = { active: false, sx: 0, sy: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
let last = performance.now();
let audioCtx = null;

function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const topH = Math.min(44, Math.max(36, Math.floor(h * 0.052)));
  const botH = Math.min(90, Math.max(88, Math.floor(h * 0.1)));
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

function fmtCd(sec) {
  const n = Math.ceil(sec);
  return n > 0 ? `${n}s` : 'RDY';
}

function updateHud() {
  els.obj.textContent = sim.phase === 'destroy' ? 'OBJ: DESTROY HUB' : 'OBJ: EXTRACT SOUTH';
  els.units.textContent = `UNITS ${sim.livingFriendlyCount()}/4`;
  els.trucks.textContent = `TRK ${sim.supplyTrucks.filter((t) => t.alive && t.hp > 0).length}/2`;
  els.timer.textContent = fmtTime(sim.elapsed);
  els.btnTrench.textContent = `TRENCH ${sim.trenchCharges}`;
  els.btnArty.textContent = sim.artyCd > 0 ? `ARTY ${fmtCd(sim.artyCd)}` : 'ARTY';
  els.btnAir.textContent = sim.airCd > 0 ? `AIR ${fmtCd(sim.airCd)}` : 'AIR';
  els.btnHold.textContent = sim.supplyTrucksHold ? 'TRUCKS: HOLD' : 'TRUCKS: ROLL';
  els.btnMove.classList.toggle('active', sim.mode === 'MOVE');
  els.btnTrench.classList.toggle('active', sim.mode === 'TRENCH');
  els.btnSupply.classList.toggle('active', sim.mode === 'SUPPLY');
  els.btnArty.classList.toggle('active', sim.mode === 'ARTY');
  els.btnAir.classList.toggle('active', sim.mode === 'AIR');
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
    ? `Units: ${sim.livingFriendlyCount()}/4 · Trucks ambushed: ${sim.trucksAmbushed} · Time ${fmtTime(sim.elapsed)}`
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
  supplyDraw.active = false;
  airDraw.active = false;
  updateHud();
}

function pickSquad(screenX, screenY, tf) {
  let best = null;
  let bestD = 48;
  for (const f of sim.friendly) {
    if (!sim.squadAlive(f)) continue;
    const p = renderer.toScreen(f.x, f.y, tf);
    const rad = f.isTank ? 56 : 48;
    const d = Math.hypot(p.x - screenX, p.y - screenY);
    if (d < Math.min(bestD, rad)) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function onDown(e) {
  e.preventDefault();
  ensureAudio();
  if (sim.endState || !lastTf) return;
  const { x, y } = pointerPos(e);
  const w = renderer.toWorld(x, y, lastTf);

  if (sim.mode === 'ARTY') {
    if (sim.callArty(w.x, w.y)) blip(120, 0.15);
    updateHud();
    return;
  }
  if (sim.mode === 'AIR') {
    airDraw.active = true;
    airDraw.sx = x;
    airDraw.sy = y;
    airDraw.x0 = w.x;
    airDraw.y0 = w.y;
    airDraw.x1 = w.x;
    airDraw.y1 = w.y;
    return;
  }
  if (sim.mode === 'SUPPLY') {
    supplyDraw.active = true;
    supplyDraw.points = [{ x: sim.map.hq.x, y: sim.map.hq.y }, w];
    supplyDraw.screen = [renderer.toScreen(sim.map.hq.x, sim.map.hq.y, lastTf), { x, y }];
    return;
  }
  if (sim.mode === 'TRENCH') {
    trenchDraw.active = true;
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
  const w = renderer.toWorld(x, y, lastTf);
  if (airDraw.active) {
    airDraw.x1 = w.x;
    airDraw.y1 = w.y;
    return;
  }
  if (supplyDraw.active) {
    const last = supplyDraw.points[supplyDraw.points.length - 1];
    if (Math.hypot(w.x - last.x, w.y - last.y) > 8) {
      supplyDraw.points.push(w);
      supplyDraw.screen.push({ x, y });
    }
    return;
  }
  if (trenchDraw.active) {
    const last = trenchDraw.points[trenchDraw.points.length - 1];
    if (Math.hypot(w.x - last.x, w.y - last.y) > 6) {
      trenchDraw.points.push(w);
      trenchDraw.screen.push({ x, y });
    }
    return;
  }
  if (!drag.active) return;
  drag.wx = w.x;
  drag.wy = w.y;
}

function onUp() {
  if (airDraw.active) {
    const { x0, y0, x1, y1 } = airDraw;
    airDraw.active = false;
    if (sim.callAir(x0, y0, x1, y1)) blip(180, 0.12);
    updateHud();
    return;
  }
  if (supplyDraw.active) {
    supplyDraw.active = false;
    if (supplyDraw.points.length >= 2) {
      sim.setSupplyRoute(supplyDraw.points.map((p) => ({ ...p })));
      sim.mode = 'MOVE';
      blip(300, 0.08);
    }
    supplyDraw.points = [];
    supplyDraw.screen = [];
    updateHud();
    return;
  }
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
els.btnSupply.addEventListener('click', () => {
  sim.mode = 'SUPPLY';
  updateHud();
});
els.btnArty.addEventListener('click', () => {
  if (sim.artyCd > 0) return;
  sim.mode = 'ARTY';
  updateHud();
});
els.btnAir.addEventListener('click', () => {
  if (sim.airCd > 0) return;
  sim.mode = 'AIR';
  updateHud();
});
els.btnHold.addEventListener('click', () => {
  sim.supplyTrucksHold = !sim.supplyTrucksHold;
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
  let airPreview = null;
  if (airDraw.active && lastTf) {
    const a = renderer.toScreen(airDraw.x0, airDraw.y0, lastTf);
    const b = renderer.toScreen(airDraw.x1, airDraw.y1, lastTf);
    airPreview = { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }
  const ui = {
    drag: { active: drag.active, sx: drag.sx, sy: drag.sy, wx: drag.wx, wy: drag.wy },
    trenchPts: trenchDraw.points,
    trenchScreen: trenchDraw.screen,
    supplyScreen: supplyDraw.screen,
    airPreview,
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
  callArty: (x, y) => sim.callArty(x, y),
  callAir: (x0, y0, x1, y1) => sim.callAir(x0, y0, x1, y1),
  setSupplyRoute: (pts) => sim.setSupplyRoute(pts),
  setSupplyHold: (v) => {
    sim.supplyTrucksHold = v;
  },
  setTimeScale: (v) => sim.setTimeScale(v),
  getSquadScreenPos: (id) => {
    const sq = sim.friendly.find((f) => f.id === id);
    if (!sq || !sim.squadAlive(sq)) return null;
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
  measureHpBarWidth: (id) => {
    const pos = window.__IRON_SECTOR__.getSquadScreenPos(id);
    if (!pos) return 0;
    const y = Math.floor(pos.y + 22 * (layoutCache.w / 400));
    let minX = 9999;
    let maxX = -1;
    for (let dx = -30; dx <= 30; dx++) {
      const p = renderer.samplePixel(pos.x + dx, y, layoutCache);
      if (p && p.g > 150 && p.g > p.r + 35 && p.r < 130) {
        minX = Math.min(minX, pos.x + dx);
        maxX = Math.max(maxX, pos.x + dx);
      }
    }
    return maxX >= minX ? maxX - minX : 0;
  },
  layout: () => layoutCache,
  sim,
  restart,
};

requestAnimationFrame(loop);