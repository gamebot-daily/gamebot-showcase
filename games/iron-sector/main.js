import { createSim, WORLD, segIntersectsRect } from './sim.js';
import { createRenderer } from './render.js';
import { createCamera, fitCamera, clampCamera } from './camera.js';

const sim = createSim();
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const cam = createCamera();

const els = {
  obj: document.getElementById('hudObjective'),
  objBanner: document.getElementById('objBanner'),
  units: document.getElementById('hudUnits'),
  trucks: document.getElementById('hudTrucks'),
  esup: document.getElementById('hudEsup'),
  timer: document.getElementById('hudTimer'),
  btnRestart: document.getElementById('btnRestart'),
  btnMove: document.getElementById('btnMove'),
  btnTrench: document.getElementById('btnTrench'),
  btnSupply: document.getElementById('btnSupply'),
  btnSmoke: document.getElementById('btnSmoke'),
  btnArty: document.getElementById('btnArty'),
  btnAir: document.getElementById('btnAir'),
  btnDrone: document.getElementById('btnDrone'),
  btnHold: document.getElementById('btnHold'),
  btnMute: document.getElementById('btnMute'),
  btnZoomIn: document.getElementById('btnZoomIn'),
  btnZoomOut: document.getElementById('btnZoomOut'),
  btnZoomFit: document.getElementById('btnZoomFit'),
  btnRoof: document.getElementById('btnRoof'),
  btnGround: document.getElementById('btnGround'),
  tip: document.getElementById('starterTip'),
  endCard: document.getElementById('endCard'),
  endTitle: document.getElementById('endTitle'),
  endStats: document.getElementById('endStats'),
  btnPlayAgain: document.getElementById('btnPlayAgain'),
  lblTrench: document.getElementById('lblTrench'),
  lblSmoke: document.getElementById('lblSmoke'),
  lblArty: document.getElementById('lblArty'),
  lblAir: document.getElementById('lblAir'),
  lblDrone: document.getElementById('lblDrone'),
  lblHold: document.getElementById('lblHold'),
};

let lastTf = null;
let layoutCache = null;
let selectedId = 's1';
let drag = { active: false, squadId: null, sx: 0, sy: 0, wx: 0, wy: 0 };
let pan = {
  active: false,
  moved: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  lastWx: 0,
  lastWy: 0,
  camX: 0,
  camY: 0,
};
let dropDrag = { active: false };
let pinch = { active: false, dist0: 0, zoom0: cam.zoom };
const TAP_PX = 10;
const STALE_PTR_MS = 2000;
let ptrStore = new Map();
let trenchDraw = { active: false, points: [], screen: [] };
let supplyDraw = { active: false, points: [], screen: [] };
let airDraw = { active: false, sx: 0, sy: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
let ptrDownPt = { x: 0, y: 0 };
let last = performance.now();
let loopFrameCount = 0;
let audioCtx = null;

function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const topH = Math.min(44, Math.max(36, Math.floor(h * 0.052)));
  const objH = Math.min(24, Math.max(20, Math.floor(h * 0.026)));
  const botH = Math.min(96, Math.max(92, Math.floor(h * 0.105)));
  const playH = h - topH - objH - botH;
  const play = { x: 0, y: 0, w, h: playH };
  document.documentElement.style.setProperty('--top-hud', `${topH}px`);
  document.documentElement.style.setProperty('--obj-banner', `${objH}px`);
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

function selectedSquad() {
  return sim.friendly.find((f) => f.id === selectedId);
}

function updateFloorBtns() {
  const sq = selectedSquad();
  const inf = sq && sim.squadAlive(sq) && !sq.isTank;
  const b = sq?.buildingId ? sim.map.buildings.find((x) => x.id === sq.buildingId) : null;
  const indoors = inf && sq.elevation === 'indoors' && sq.buildingId;
  const roof = inf && sq.elevation === 'rooftop' && sq.buildingId;
  const canRoof = indoors && b?.hasRoof;
  if (els.btnRoof) els.btnRoof.hidden = !canRoof;
  if (els.btnGround) els.btnGround.hidden = !roof;
}

function updateHud() {
  const hubHp = Math.max(0, Math.ceil(sim.hub.hp));
  const enm = sim.enemyAliveCount();
  if (hubHp <= 0) els.obj.textContent = `HUB DOWN · ENM ${enm}`;
  else els.obj.textContent = `HUB ${hubHp} · ENM ${enm}`;
  if (els.objBanner) {
    if (hubHp > 0) {
      els.objBanner.textContent = 'OBJ: DESTROY NORTH HUB';
      els.objBanner.classList.remove('extract-phase');
    } else {
      els.objBanner.textContent = `OBJ: CLEAR ENEMIES (${enm} LEFT) OR EXTRACT SOUTH`;
      els.objBanner.classList.add('extract-phase');
    }
  }
  els.units.textContent = `UNITS ${sim.livingFriendlyCount()}/7`;
  if (els.esup) els.esup.textContent = sim.enemySupplyDeniedT > 0 ? 'E-SUP: CUT' : 'E-SUP: LIVE';
  els.trucks.textContent = `TRK ${sim.supplyTrucks.filter((t) => t.alive && t.hp > 0).length}/2`;
  els.timer.textContent = fmtTime(sim.elapsed);
  if (els.lblTrench) els.lblTrench.textContent = `TRENCH ${sim.trenchCharges}`;
  if (els.lblSmoke) els.lblSmoke.textContent = sim.smokeCd > 0 ? `SMOKE ${fmtCd(sim.smokeCd)}` : 'SMOKE';
  if (els.btnSmoke) els.btnSmoke.disabled = sim.smokeCd > 0;
  if (els.lblArty) els.lblArty.textContent = sim.artyCd > 0 ? `ARTY ${fmtCd(sim.artyCd)}` : 'ARTY';
  if (els.lblAir) els.lblAir.textContent = sim.airCd > 0 ? `AIR ${fmtCd(sim.airCd)}` : 'AIR';
  if (els.lblDrone) els.lblDrone.textContent = sim.droneCd > 0 ? `DRONE ${fmtCd(sim.droneCd)}` : 'DRONE';
  if (els.btnDrone) els.btnDrone.disabled = sim.droneCd > 0;
  if (els.lblHold) els.lblHold.textContent = sim.supplyTrucksHold ? 'TRUCKS: HOLD' : 'TRUCKS: ROLL';
  els.btnMove.classList.toggle('active', sim.mode === 'MOVE');
  els.btnTrench.classList.toggle('active', sim.mode === 'TRENCH');
  els.btnSupply.classList.toggle('active', sim.mode === 'SUPPLY');
  if (els.btnSmoke) els.btnSmoke.classList.toggle('active', sim.mode === 'SMOKE');
  els.btnArty.classList.toggle('active', sim.mode === 'ARTY');
  els.btnAir.classList.toggle('active', sim.mode === 'AIR');
  if (els.btnDrone) els.btnDrone.classList.toggle('active', sim.mode === 'DRONE');
  if (sim.commandsIssued >= 2) els.tip.hidden = true;
  updateFloorBtns();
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
  const cleared = win && sim.hub.hp <= 0 && sim.enemyAliveCount() === 0;
  els.endTitle.textContent = win ? (cleared ? 'SECTOR CLEARED' : 'MISSION SUCCESS') : 'TASK FORCE LOST';
  els.endStats.textContent = win
    ? `Units: ${sim.livingFriendlyCount()}/7 · Trucks ambushed: ${sim.trucksAmbushed} · Time ${fmtTime(sim.elapsed)}`
    : `Time ${fmtTime(sim.elapsed)}`;
  blip(win ? 520 : 180, 0.2);
}

function hideEnd() {
  els.endCard.hidden = true;
}

function resetInProgressGestures() {
  pan.active = false;
  pan.moved = false;
  drag.active = false;
  drag.squadId = null;
  dropDrag.active = false;
  trenchDraw.active = false;
  trenchDraw.points = [];
  trenchDraw.screen = [];
  supplyDraw.active = false;
  supplyDraw.points = [];
  supplyDraw.screen = [];
  airDraw.active = false;
  pinch.active = false;
}

function clampCam() {
  clampCamera(cam, layoutCache?.play);
}

function restart() {
  sim.reset();
  cam.x = WORLD.w / 2;
  cam.y = WORLD.h * 0.84;
  cam.zoom = 0.54;
  hideEnd();
  resetInProgressGestures();
  ptrStore.clear();
  clampCam();
  updateHud();
}

function pickSquad(screenX, screenY, tf) {
  let best = null;
  let bestD = Infinity;
  for (const f of sim.friendly) {
    if (!sim.squadAlive(f)) continue;
    const p = renderer.toScreen(f.x, f.y, tf);
    const rad = f.isTank ? Math.max(62, 52 * tf.s) : Math.max(54, 44 * tf.s);
    const d = Math.hypot(p.x - screenX, p.y - screenY);
    if (d < rad && d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function pickForwardDrop(screenX, screenY, tf) {
  const fd = sim.forwardDrop;
  const p = renderer.toScreen(fd.x, fd.y, tf);
  const touchR = Math.max(36, fd.r * tf.s + 14);
  return Math.hypot(p.x - screenX, p.y - screenY) < touchR;
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function releasePointer(e) {
  if (e?.pointerId != null) ptrStore.delete(e.pointerId);
  if (ptrStore.size < 2) pinch.active = false;
}

function prunePtrStoreOnDown(e) {
  const now = performance.now();
  for (const [id, pt] of ptrStore) {
    if (now - pt.t > STALE_PTR_MS) ptrStore.delete(id);
  }
  if (e.isPrimary && e.buttons === 1 && !pinch.active && ptrStore.size > 0) {
    ptrStore.clear();
  }
}

function refreshPinch() {
  if (ptrStore.size < 2) {
    pinch.active = false;
    return;
  }
  const pts = [...ptrStore.values()];
  const dx = pts[0].x - pts[1].x;
  const dy = pts[0].y - pts[1].y;
  const dist = Math.hypot(dx, dy);
  if (!pinch.active) {
    pinch.active = true;
    pinch.dist0 = dist;
    pinch.zoom0 = cam.zoom;
    return;
  }
  const ratio = dist / (pinch.dist0 || 1);
  cam.zoom = pinch.zoom0 * ratio;
  clampCam();
}

function onDown(e) {
  try {
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  ensureAudio();
  if (sim.endState || !lastTf) return;
  prunePtrStoreOnDown(e);
  const { x, y } = pointerPos(e);
  ptrStore.set(e.pointerId, { x, y, t: performance.now() });
  ptrDownPt = { x, y };
  refreshPinch();
  if (ptrStore.size >= 2) return;

  const w = renderer.toWorld(x, y, lastTf);

  if (sim.mode === 'SMOKE') {
    if (sim.deploySmoke(w.x, w.y)) blip(240, 0.1);
    updateHud();
    return;
  }
  if (sim.mode === 'ARTY') {
    if (sim.callArty(w.x, w.y)) blip(120, 0.15);
    updateHud();
    return;
  }
  if (sim.mode === 'DRONE') {
    if (sim.callDrone(w.x, w.y)) {
      blip(540, 0.09);
      window.setTimeout(() => blip(720, 0.07), 90);
    }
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
    if (pickForwardDrop(x, y, lastTf)) {
      dropDrag.active = true;
      return;
    }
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
  if (sq) {
    drag.active = true;
    drag.squadId = sq.id;
    selectedId = sq.id;
    const p = renderer.toScreen(sq.x, sq.y, lastTf);
    drag.sx = p.x;
    drag.sy = p.y;
    drag.wx = sq.x;
    drag.wy = sq.y;
    updateFloorBtns();
    return;
  }
  if (pickForwardDrop(x, y, lastTf)) {
    dropDrag.active = true;
    return;
  }
  pan.active = true;
  pan.moved = false;
  pan.startX = x;
  pan.startY = y;
  pan.lastX = x;
  pan.lastY = y;
  pan.lastWx = w.x;
  pan.lastWy = w.y;
  pan.camX = cam.x;
  pan.camY = cam.y;
  } catch (err) {
    console.error(err);
    resetInProgressGestures();
    ptrStore.clear();
    pinch.active = false;
  }
}

function onMove(e) {
  try {
  if (!lastTf) return;
  const { x, y } = pointerPos(e);
  if (ptrStore.has(e.pointerId)) ptrStore.set(e.pointerId, { x, y, t: performance.now() });
  if (ptrStore.size >= 2) {
    refreshPinch();
    return;
  }
  const w = renderer.toWorld(x, y, lastTf);
  if (dropDrag.active) {
    sim.setForwardDrop(w.x, w.y);
    return;
  }
  if (pan.active) {
    const dx = (x - pan.startX) / lastTf.s;
    const dy = (y - pan.startY) / lastTf.s;
    if (Math.hypot(x - pan.startX, y - pan.startY) >= TAP_PX) pan.moved = true;
    pan.lastX = x;
    pan.lastY = y;
    pan.lastWx = w.x;
    pan.lastWy = w.y;
    cam.x = pan.camX - dx;
    cam.y = pan.camY - dy;
    clampCam();
    return;
  }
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
  } catch (err) {
    console.error(err);
    resetInProgressGestures();
    ptrStore.clear();
    pinch.active = false;
  }
}

function onUp(e) {
  try {
  const upPt = lastTf ? pointerPos(e) : { x: ptrDownPt.x, y: ptrDownPt.y };

  if (dropDrag.active) {
    dropDrag.active = false;
    sim.mode = 'MOVE';
    blip(300, 0.06);
    updateHud();
    return;
  }
  if (pan.active) {
    const wasTap = !pan.moved && Math.hypot(upPt.x - pan.startX, upPt.y - pan.startY) < TAP_PX;
    if (wasTap && sim.mode === 'MOVE') {
      const sq = selectedSquad();
      if (sq && sim.squadAlive(sq)) {
        sim.issueMove(selectedId, pan.lastWx, pan.lastWy);
        blip(400, 0.05);
        updateHud();
      }
    }
    pan.active = false;
    pan.moved = false;
    return;
  }
  if (airDraw.active) {
    const { x0, y0, x1, y1 } = airDraw;
    airDraw.active = false;
    if (sim.callAir(x0, y0, x1, y1)) blip(180, 0.12);
    updateHud();
    return;
  }
  if (supplyDraw.active) {
    supplyDraw.active = false;
    const end = supplyDraw.points[supplyDraw.points.length - 1];
  const screenMove =
      supplyDraw.screen.length >= 2
        ? Math.hypot(
            supplyDraw.screen[supplyDraw.screen.length - 1].x - supplyDraw.screen[0].x,
            supplyDraw.screen[supplyDraw.screen.length - 1].y - supplyDraw.screen[0].y
          )
        : 0;
    if (supplyDraw.points.length >= 2) {
      if (screenMove < 24) sim.setForwardDrop(end.x, end.y);
      else sim.setSupplyRoute(supplyDraw.points.map((p) => ({ ...p })));
    }
    sim.mode = 'MOVE';
    blip(300, 0.08);
    supplyDraw.points = [];
    supplyDraw.screen = [];
    updateHud();
    return;
  }
  if (trenchDraw.active) {
    trenchDraw.active = false;
    if (trenchDraw.points.length >= 2) {
      sim.addTrench(trenchDraw.points.map((p) => ({ ...p })));
      blip(280, 0.08);
    }
    sim.mode = 'MOVE';
    trenchDraw.points = [];
    trenchDraw.screen = [];
    updateHud();
    return;
  }
  if (drag.active && drag.squadId) {
    const screenMove = Math.hypot(upPt.x - ptrDownPt.x, upPt.y - ptrDownPt.y);
    if (screenMove >= TAP_PX) {
      sim.issueMove(drag.squadId, drag.wx, drag.wy);
      blip(400, 0.05);
    }
    selectedId = drag.squadId;
    updateHud();
  }
  drag.active = false;
  drag.squadId = null;
  } catch (err) {
    console.error(err);
    resetInProgressGestures();
    ptrStore.clear();
    pinch.active = false;
  } finally {
    releasePointer(e);
    drag.active = false;
    drag.squadId = null;
  }
}

function zoomBy(factor) {
  cam.zoom *= factor;
  clampCam();
}

function onGlobalPointerEnd(e) {
  releasePointer(e);
}

function onWindowBlur() {
  ptrStore.clear();
  pinch.active = false;
  resetInProgressGestures();
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') onWindowBlur();
}

function onLostPointerCapture(e) {
  releasePointer(e);
  if (ptrStore.size === 0) resetInProgressGestures();
}

let lastPlayW = 0;
let lastPlayH = 0;
function onWindowResize() {
  const lay = layout();
  if (lay.play.w !== lastPlayW || lay.play.h !== lastPlayH) {
    lastPlayW = lay.play.w;
    lastPlayH = lay.play.h;
    layoutCache = lay;
    resetInProgressGestures();
    ptrStore.clear();
    clampCam();
  }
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
if (els.btnSmoke) {
  els.btnSmoke.addEventListener('click', () => {
    if (sim.smokeCd > 0) return;
    sim.mode = 'SMOKE';
    updateHud();
  });
}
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
if (els.btnDrone) {
  els.btnDrone.addEventListener('click', () => {
    if (sim.droneCd > 0) return;
    sim.mode = 'DRONE';
    updateHud();
  });
}
els.btnHold.addEventListener('click', () => {
  sim.supplyTrucksHold = !sim.supplyTrucksHold;
  updateHud();
});
els.btnMute.addEventListener('click', () => {
  sim.muteAudio = !sim.muteAudio;
  els.btnMute.classList.toggle('muted', sim.muteAudio);
});
if (els.btnZoomIn) els.btnZoomIn.addEventListener('click', () => zoomBy(1.22));
if (els.btnZoomOut) els.btnZoomOut.addEventListener('click', () => zoomBy(1 / 1.22));
if (els.btnZoomFit) {
  els.btnZoomFit.addEventListener('click', () => {
    if (layoutCache) fitCamera(cam, layoutCache.play);
    clampCam();
  });
}
if (els.btnRoof) {
  els.btnRoof.addEventListener('click', () => {
    sim.setElevation(selectedId, 'rooftop');
    updateHud();
  });
}
if (els.btnGround) {
  els.btnGround.addEventListener('click', () => {
    sim.setElevation(selectedId, 'indoors');
    updateHud();
  });
}

canvas.addEventListener('pointerdown', onDown);
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
canvas.addEventListener('lostpointercapture', onLostPointerCapture);
window.addEventListener('pointerup', onGlobalPointerEnd);
window.addEventListener('pointercancel', onGlobalPointerEnd);
window.addEventListener('blur', onWindowBlur);
window.addEventListener('resize', onWindowResize);
document.addEventListener('visibilitychange', onVisibilityChange);

function loop(now) {
  try {
    loopFrameCount++;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const lay = layout();
    if (lay.play.w !== lastPlayW || lay.play.h !== lastPlayH) {
      fitCamera(cam, lay.play);
      lastPlayW = lay.play.w;
      lastPlayH = lay.play.h;
    }
    layoutCache = lay;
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
    clampCam();

    const ui = {
      cam,
      selectedId,
      drag: { active: drag.active, sx: drag.sx, sy: drag.sy, wx: drag.wx, wy: drag.wy },
      trenchPts: trenchDraw.points,
      trenchScreen: trenchDraw.screen,
      supplyScreen: supplyDraw.screen,
      airPreview,
    };
    const out = renderer.frame(sim, layoutCache, ui);
    lastTf = out.tf;
  } catch (err) {
    console.error(err);
  } finally {
    requestAnimationFrame(loop);
  }
}

function worldToScreen(wx, wy) {
  if (!lastTf) return { x: 0, y: 0 };
  return renderer.toScreen(wx, wy, lastTf);
}

window.__IRON_SECTOR__ = {
  refreshHud: () => updateHud(),
  getState: () => sim.snapshot(),
  issueMove: (id, x, y) => {
    sim.issueMove(id, x, y);
    selectedId = id;
    updateFloorBtns();
  },
  callArty: (x, y) => sim.callArty(x, y),
  callAir: (x0, y0, x1, y1) => sim.callAir(x0, y0, x1, y1),
  deploySmoke: (x, y) => sim.deploySmoke(x, y),
  callDrone: (x, y) => sim.callDrone(x, y),
  setSupplyRoute: (pts) => sim.setSupplyRoute(pts),
  setForwardDrop: (x, y) => sim.setForwardDrop(x, y),
  setElevation: (id, el) => {
    const ok = sim.setElevation(id, el);
    updateHud();
    return ok;
  },
  setSupplyHold: (v) => {
    sim.supplyTrucksHold = v;
  },
  setTimeScale: (v) => sim.setTimeScale(v),
  getCamera: () => ({ x: cam.x, y: cam.y, zoom: cam.zoom }),
  setCamera: (patch) => {
    if (patch.x != null) cam.x = patch.x;
    if (patch.y != null) cam.y = patch.y;
    if (patch.zoom != null) cam.zoom = patch.zoom;
    clampCam();
  },
  getSelectedId: () => selectedId,
  getPointerStoreSize: () => ptrStore.size,
  testSeedStalePointers: () => {
    const t = performance.now() - STALE_PTR_MS - 100;
    ptrStore.set(9001, { x: 0, y: 0, t });
    ptrStore.set(9002, { x: 1, y: 1, t });
  },
  worldToScreen: (wx, wy) => worldToScreen(wx, wy),
  screenToWorld: (sx, sy) => (lastTf ? renderer.toWorld(sx, sy, lastTf) : null),
  getWorldTransform: () => lastTf,
  getSquadScreenPos: (id) => {
    const sq = sim.friendly.find((f) => f.id === id);
    if (!sq || !sim.squadAlive(sq)) return null;
    return worldToScreen(sq.x, sq.y);
  },
  getForwardDropScreen: () => worldToScreen(sim.forwardDrop.x, sim.forwardDrop.y),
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
    if (!pos || !lastTf) return 0;
    const band = Math.max(18, 22 * lastTf.s);
    let minX = 9999;
    let maxX = -1;
    for (let dy = 0; dy <= 8; dy++) {
      const y = Math.floor(pos.y + band + dy);
      for (let dx = -35; dx <= 35; dx++) {
        const p = renderer.samplePixel(pos.x + dx, y, layoutCache);
        if (p && p.g > 140 && p.g > p.r + 25 && p.r < 140) {
          minX = Math.min(minX, pos.x + dx);
          maxX = Math.max(maxX, pos.x + dx);
        }
      }
    }
    return maxX >= minX ? maxX - minX : 0;
  },
  layout: () => layoutCache,
  sim,
  restart,
  WORLD,
  mapImageReady: () => renderer.isMapReady(),
  spritesReady: () => renderer.spritesReady(),
  segIntersectsRect,
  measureUnitLabelY: (wx, wy) => {
    if (!lastTf) return null;
    const center = renderer.toScreen(wx, wy, lastTf);
    return renderer.unitLabelLayout(center, lastTf);
  },
  getLoopFrames: () => loopFrameCount,
  getSquadMove: (id) => {
    const sq = sim.friendly.find((f) => f.id === id);
    if (!sq) return null;
    return {
      waypoints: sq.waypoints.map((w) => ({ x: w.x, y: w.y, kind: w.kind })),
      orderPath: sq.orderPath.map((p) => ({ ...p })),
      elevation: sq.elevation,
      buildingId: sq.buildingId,
      stairTimer: sq.stairTimer,
      tx: sq.tx,
      ty: sq.ty,
    };
  },
};

requestAnimationFrame(loop);