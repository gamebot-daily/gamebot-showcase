import { M2W, REGIONS, SPECIES, ZONES, regionById } from './data.js?v=aa3-p5';
import { loadSave } from './save.js?v=aa3-p5';
import { createAudio } from './audio.js?v=aa3-p5';
import { createWorld } from './world.js?v=aa3-p5';
import { createSim } from './sim.js?v=aa3-p5';
import { createUI } from './ui.js?v=aa3-p5';
import { bootSkills, skillState, triggerSkill } from './phase2.js?v=aa3-p5';
import { phase2 } from './future.js?v=aa3-p5';
import { regionBoard } from './phase5.js?v=aa3-p5';

const save = loadSave();
const audio = createAudio(save);
const canvas = document.getElementById('view');
const fx = document.getElementById('fx');
const touch = document.getElementById('touch');

let world;
try {
  world = createWorld(canvas, save);
} catch (err) {
  const boot = document.getElementById('boot');
  boot.hidden = false;
  boot.textContent = 'This browser could not start the 3D view. Try another browser with WebGL turned on.';
  console.error(err);
  throw err;
}

bootSkills(save, audio);
const api = createSim(save, audio);
const ui = createUI({ save, audio, api, world });

let readyResolve;
const ready = new Promise((resolve) => { readyResolve = resolve; });
let started = false;

function resize() {
  const rect = document.getElementById('app').getBoundingClientRect();
  const w = Math.max(2, rect.width);
  const h = Math.max(2, rect.height);
  world.resize(w, h);
  if (ui && ui.resize) ui.resize();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  fx.width = Math.max(2, Math.round(w * dpr));
  fx.height = Math.max(2, Math.round(h * dpr));
}

resize();
window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(document.getElementById('app'));

function unitsPerPx() {
  const y = -api.sim.hook.depth * M2W;
  const a = world.project(api.sim.hook.x, y, 0);
  const b = world.project(api.sim.hook.x + 1, y, 0);
  const px = Math.abs(b.x - a.x);
  if (px >= 4) return 1 / px;
  const fov = world.camera.fov * Math.PI / 180;
  const dist = Math.max(6, Math.abs(world.camera.position.z));
  return (2 * Math.tan(fov / 2) * dist) / Math.max(1, world.height);
}

function nearestToss(cx, cy) {
  let best = 0;
  let bd = 84;
  const rect = canvas.getBoundingClientRect();
  for (const item of api.sim.toss) {
    if (!item.on || item.done || item.tap) continue;
    const p = world.project(item.x, item.y, item.z);
    const d = Math.hypot(p.x - (cx - rect.left), p.y - (cy - rect.top));
    if (d < bd) { bd = d; best = item.f.id; }
  }
  return best;
}

let ptr = null;
let reelHold = false;
touch.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.init();
  ptr = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { touch.setPointerCapture(e.pointerId); } catch (err) { /* some browsers */ }
  if (api.sim.mode === 'tension') {
    reelHold = true;
    api.setHold(true);
    return;
  }
  if (api.sim.mode === 'toss' && !api.sim.paused) {
    const rect = canvas.getBoundingClientRect();
    const id = world.pickToss(e.clientX, e.clientY, rect) || nearestToss(e.clientX, e.clientY);
    if (id) api.perfectById(id);
  }
});
touch.addEventListener('pointermove', (e) => {
  if (!ptr || e.pointerId !== ptr.id) return;
  if (api.sim.mode === 'tension') return;
  e.preventDefault();
  const dx = e.clientX - ptr.x;
  ptr.x = e.clientX;
  ptr.y = e.clientY;
  api.steer(dx * unitsPerPx());
});
function endPtr(e) {
  if (ptr && e.pointerId === ptr.id) ptr = null;
  reelHold = false;
  api.setHold(false);
}
touch.addEventListener('pointerup', endPtr);
touch.addEventListener('pointercancel', endPtr);

const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.key);
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    const changed = api.togglePause();
    if (changed !== false) ui.show(api.sim.paused ? 'pause' : 'play');
  }
  if (api.sim.mode === 'drop' || api.sim.mode === 'descent' || api.sim.mode === 'ascent' || api.sim.mode === 'dive' || api.sim.mode === 'rise') {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd') e.preventDefault();
  }
  if (api.sim.mode === 'tension' && (e.key === ' ' || e.code === 'Space')) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (!api.sim.debugFreeze) {
      if (!api.sim.paused && api.sim.mode !== 'tension') {
        if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) api.nudge(-1, dt);
        if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) api.nudge(1, dt);
      }
      if (api.sim.mode === 'tension') api.setHold(reelHold || keys.has(' ') || keys.has('Shift'));
      api.update(dt);
    }
    world.sync(api.sim, dt);
    world.render();
    ui.sync();
    if (!started) {
      started = true;
      readyResolve();
    }
  } catch (err) {
    console.error(err);
    ui.fail(err);
    return;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__AA = {
  ready,
  save,
  get mode() { return api.sim.mode; },
  get paused() { return api.sim.paused; },
  get sim() { return api.sim; },
  sample() { return world.sample; },
  project(x, y, z) { return world.project(x, y, z); },
  fish() {
    return api.sim.fish.filter(f => !f.dead).map(f => ({
      id: f.id, name: f.sp.name, hz: f.hz, x: f.x, depth: f.depth, caught: f.caught
    }));
  },
  toss() {
    return api.sim.toss.map(t => ({
      id: t.f.id, name: t.f.sp.name, on: t.on, done: t.done, tap: t.tap, x: t.x, y: t.y, z: t.z
    }));
  },
  hook() {
    return { x: api.sim.hook.x, depth: api.sim.hook.depth, y: -api.sim.hook.depth * M2W };
  },
  summary() { return api.sim.summary; },
  version: 'aa3-phase5',
  catalog() {
    return {
      zones: ZONES.map(z => ({ id: z.id, name: z.name, min: z.min, colors: z.colors.slice() })),
      regions: REGIONS.map(r => ({ id: r.id, name: r.name, unlock: r.unlock })),
      species: SPECIES.length,
      legends: SPECIES.filter(s => s.leg).map(s => ({ id: s.id, name: s.name, zone: s.z, region: s.reg || 'atoll' }))
    };
  },
  region() {
    const id = save.region || 'atoll';
    const r = regionById(id);
    return {
      id,
      name: r.name,
      unlocked: (save.regions || []).slice(),
      visited: (save.visited || []).slice()
    };
  },
  map() { return regionBoard(save); },
  sail(id) { return api.sailTo(id); },
  startDive() { return api.startDive(); },
  surface() { return api.surface(); },
  setBoost(v) { api.setBoost(!!v); },
  show(name) { ui.show(name); },
  cast() { api.cast(); },
  sailTo(id) { return api.sailTo(id); },
  abandon() { api.abandon(); },
  goDock() { api.goDock(); },
  useSkill(id) { return triggerSkill(id, api.sim); },
  skills: skillState,
  field() {
    return {
      currents: phase2.currents.map(c => ({ ...c })),
      vents: phase2.vents.map(v => ({ ...v })),
      chests: phase2.chests.map(c => ({ id: c.id, x: c.x, depth: c.depth, opened: !!c.opened, coins: c.coins, pearls: c.pearls, recharge: !!c.recharge, ping: c.ping || 0 })),
      bosses: phase2.bosses.map(b => ({ id: b.id, name: b.name, min: b.min, max: b.max, fishId: b.fishId, defeated: !!b.defeated }))
    };
  },
  setHold(v) { api.setHold(v); },
  beginDerby() { return api.beginDerby(); },
  leaveDerby() { api.leaveDerby(); },
  freeze(v) { api.sim.debugFreeze = !!v; api.sim.paused = false; },
  step(dt) { api.update(dt); world.sync(api.sim, dt); },
  place(x, depth, mode) {
    api.sim.debugFreeze = true;
    api.sim.paused = false;
    api.sim.hook.x = x;
    api.sim.hook.tx = x;
    api.sim.hook.depth = depth;
    api.sim.hook.vx = 0;
    api.sim.hook.vy = 0;
    if (mode) api.sim.mode = mode;
  },
  look() { return world.look(); },
  tankYaw() { return ui.tankYaw(); },
  tankSample() { return ui.tankSample(); },
  playOut(maxSec) {
    api.sim.debugFreeze = true;
    api.sim.paused = false;
    let t = 0;
    const stepDt = 0.05;
    const cap = maxSec == null ? 40 : maxSec;
    while (t < cap) {
      const mode = api.sim.mode;
      if (mode === 'summary' || mode === 'dock' || mode === 'title') break;
      if (mode === 'tension' && api.sim.tension) {
        const v = api.sim.tension.v;
        if (v < 0.42) api.setHold(true);
        else if (v > 0.58) api.setHold(false);
      }
      api.update(stepDt);
      t += stepDt;
    }
    world.sync(api.sim, stepDt);
    world.render();
    return { mode: api.sim.mode, t, summary: api.sim.summary };
  }
};
