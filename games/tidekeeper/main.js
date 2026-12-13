/* Tidekeeper sailing. sim.js holds the tide plane, scene.js draws the bay,
   sail.js drives the boat, the hold, and the yard. */
import { createView } from './scene.js?v=tk-sail5';

const core = window.TKCore;
const levels = window.TK_LEVELS;
const Sail = window.TKSail;
const $ = (id) => document.getElementById(id);
const SAVE = 'tidekeeper.sail1';

const canvas = $('view');
const view = createView(canvas, core);
const audio = makeAudio();
const keys = {};
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, on: false };
const STICK_R = 48;
const STICK_DEAD = 0.12;
let run = null;
let shownGold = 0;
let hintOn = true;
let cardOpen = false;
let last = 0;
let time = 0;
let toastT = 0;
let chartSig = '';

function level() { return levels[(run && run.bay) | 0] || levels[0]; }
function bayTitle() { const lv = level(); return lv.title || lv.name; }

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE) || 'null') || {}; }
  catch (e) { return {}; }
}
function persist() {
  try { localStorage.setItem(SAVE, JSON.stringify(Sail.snapshot(run))); }
  catch (e) {}
}

function layout() {
  view.resize(window.innerWidth, window.innerHeight, { top: 0, bottom: 0 });
}

function num(v) {
  return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
}

function upView(id) {
  const tier = run.tiers[id];
  const maxed = tier >= 3;
  const names = { engine: 'Sails', hold: 'Cargo hold', hull: 'Shoal hull' };
  let desc = '';
  if (id === 'engine') {
    const a = Sail.ENGINE[tier];
    const b = Sail.ENGINE[Math.min(3, tier + 1)];
    desc = maxed ? a.name : 'Speed ' + num(a.speed) + ' → ' + num(b.speed);
  } else if (id === 'hold') {
    desc = maxed ? 'Sixteen aboard' : 'Carry ' + Sail.HOLDS[tier] + ' → ' + Sail.HOLDS[tier + 1];
  } else {
    const a = Sail.DRAFTS[tier];
    const b = Sail.DRAFTS[Math.min(3, tier + 1)];
    desc = maxed ? 'Skims the reefs' : 'Draft ' + a.toFixed(2) + ' → ' + b.toFixed(2);
  }
  const cost = maxed ? 0 : Sail.COSTS[id][tier];
  return {
    name: names[id],
    desc: desc,
    cost: cost,
    maxed: maxed,
    afford: !maxed && run.gold >= cost,
    pips: [0, 1, 2, 3].map((i) => (i < tier ? '●' : '○')).join(''),
    tier: tier
  };
}

function renderUps() {
  const root = $('ups');
  root.innerHTML = '';
  ['engine', 'hold', 'hull'].forEach((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'up';
    b.dataset.id = id;
    b.innerHTML = '<span class="nm"></span><span class="ds"></span><b class="cost"></b>';
    b.addEventListener('click', () => onBuy(id));
    root.appendChild(b);
  });
  paintUps();
}

function paintUps() {
  const buttons = $('ups').querySelectorAll('.up');
  for (let i = 0; i < buttons.length; i++) {
    const id = buttons[i].dataset.id;
    const v = upView(id);
    buttons[i].querySelector('.nm').innerHTML = v.name + ' <i>' + v.pips + '</i>';
    buttons[i].querySelector('.ds').textContent = v.desc;
    buttons[i].querySelector('.cost').textContent = v.maxed ? 'Max' : v.cost + 'g';
    buttons[i].disabled = !v.afford;
  }
  $('statline').textContent = 'Speed ' + num(run.maxSp) + '  ·  Hold ' + run.hold.length + '/' + run.cap + '  ·  Draft ' + run.draft.toFixed(2);
}

function paintCharts() {
  const root = $('charts');
  if (!root) return;
  const sig = run.charts.join('') + '|' + run.bay + '|' + run.gold;
  if (sig === chartSig && root.children.length) return;
  chartSig = sig;
  root.innerHTML = '';
  levels.forEach((lv, i) => {
    const here = run.bay === i;
    const open = !!run.charts[i];
    const cost = lv.unlock | 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chart' + (here ? ' here' : '');
    b.dataset.bay = String(i);
    b.innerHTML = '<span class="nm"></span><span class="ds"></span><b class="go"></b>';
    b.querySelector('.nm').textContent = lv.title || lv.name;
    b.querySelector('.ds').textContent = lv.blurb || lv.hint || '';
    const go = b.querySelector('.go');
    if (here) {
      go.textContent = 'Here';
      b.disabled = true;
    } else if (open) {
      go.textContent = 'Sail here';
    } else {
      go.textContent = 'Unlock ' + cost + 'g';
      b.disabled = run.gold < cost;
    }
    b.addEventListener('click', () => onChart(i));
    root.appendChild(b);
  });
}

function onChart(index) {
  audio.unlock();
  if (!run.charts[index]) {
    const res = Sail.unlockChart(run, index, levels);
    if (!res.ok) { audio.tap(); chartSig = ''; paintCharts(); return; }
    audio.buy();
    persist();
    chartSig = '';
    paintCharts();
    paintHud(0.016);
    return;
  }
  if (index === run.bay) return;
  const res = Sail.depart(run, index, levels, core);
  if (!res.ok || !res.run) { audio.tap(); return; }
  run = res.run;
  shownGold = run.gold;
  const lv = level();
  view.build(lv, run.st);
  layout();
  view.update(run.st, lv, time, 0.2);
  view.render();
  persist();
  chartSig = '';
  closeCard();
  renderUps();
  hintOn = false;
  $('hint').hidden = true;
  toastT = 2.8;
  $('toast').hidden = false;
  $('toast').textContent = res.banked
    ? ('Banked ' + res.banked + 'g · ' + bayTitle())
    : bayTitle();
  audio.tap();
  paintHud(0.016);
}

function openCard() {
  cardOpen = true;
  $('card').hidden = false;
  $('yard').hidden = true;
  if (!$('ups').children.length) renderUps();
  paintUps();
  paintCharts();
}
function closeCard() {
  cardOpen = false;
  $('card').hidden = true;
}

function floater(text, x, y) {
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  $('fx').appendChild(el);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 950);
}

function project(x, z, y) {
  return view.projectPoint(x, y == null ? run.st.L + 1.4 : y, z);
}

function handleEvents(events) {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'pop') {
      audio.chime();
      const p = project(ev.x, ev.z, run.st.L + 1.6);
      if (p && !p.behind) floater('+' + ev.value + 'g', p.x, p.y);
    } else if (ev.type === 'bank') {
      audio.coins(ev.amount);
      const p = project(ev.x, ev.z, run.st.L + 2);
      if (p && !p.behind) floater('+' + ev.amount + 'g', p.x, p.y);
      persist();
    } else if (ev.type === 'yard') {
      openCard();
    } else if (ev.type === 'milestone') {
      toastT = 3.2;
      $('toast').hidden = false;
      $('toast').textContent = '500g. The bay is yours.';
      audio.win();
      persist();
    } else if (ev.type === 'full') {
      const b = run.st.boats[0];
      const p = project(b.x, b.y, run.st.L + 2.2);
      if (p && !p.behind) floater('Hold full', p.x, p.y);
    } else if (ev.type === 'scrape') {
      audio.scrape();
    } else if (ev.type === 'tow') {
      persist();
    }
  }
}

/* Pull distance past a small deadzone, then pow(mag, 1.5), so a light
   push creeps, half push cruises, and full push is top speed. */
function shapeStick(dx, dy) {
  let mag = Math.hypot(dx, dy);
  if (mag > 1) { dx /= mag; dy /= mag; mag = 1; }
  const visual = { x: dx, y: dy };
  if (mag <= STICK_DEAD) return { x: 0, y: 0, visual: visual };
  const t = (mag - STICK_DEAD) / (1 - STICK_DEAD);
  const shaped = Math.pow(t, 1.5);
  const s = shaped / mag;
  return { x: dx * s, y: -dy * s, visual: visual };
}

function readInput() {
  if (stick.on) {
    return { throttle: stick.y, steer: stick.x, boost: !!(keys[' '] || keys['shift']) };
  }
  const throttle = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
  const steer = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  return { throttle: throttle, steer: steer, boost: !!(keys[' '] || keys['shift']) };
}

function paintHud(dt) {
  shownGold += (run.gold - shownGold) * Math.min(1, (dt || 0.016) * 9);
  if (Math.abs(run.gold - shownGold) < 0.4) shownGold = run.gold;
  $('gold').textContent = Math.round(shownGold) + '';
  const fortune = Math.min(1, run.earned / Sail.GOAL);
  $('goalFill').style.width = (fortune * 100) + '%';
  $('goldPill').title = Math.round(run.earned) + ' / ' + Sail.GOAL + ' fortune';
  $('cargo').textContent = run.hold.length + '/' + run.cap;
  const phase = run.st.phase || 'Low';
  $('phase').textContent = phase;
  $('tideBadge').className = 'tide ' + phase.toLowerCase();
  $('tideFill').style.width = ((run.st.tide01 || 0) * 100) + '%';
  const stuck = run.groundedT > 0.75 && !run.inRing;
  $('shallow').hidden = !(run.shallow > 0.28 && !stuck);
  $('stuck').hidden = !stuck;
  $('home').textContent = stuck ? 'Tow' : 'Port';
  $('yard').hidden = cardOpen || !run.inRing;
  const title = bayTitle();
  if ($('bayName').textContent !== title) $('bayName').textContent = title;
  if ($('bayTitle') && $('bayTitle').textContent !== title) $('bayTitle').textContent = title;
  if (cardOpen) {
    paintUps();
    paintCharts();
  }
  if (toastT > 0) {
    toastT -= dt || 0;
    if (toastT <= 0) $('toast').hidden = true;
  }
}

function hideHint() {
  if (!hintOn) return;
  hintOn = false;
  $('hint').hidden = true;
}

function onBuy(id) {
  audio.unlock();
  const res = Sail.buy(run, id);
  if (!res.ok) { audio.tap(); paintUps(); return; }
  audio.buy();
  persist();
  paintUps();
  paintHud(0.016);
}

function onHome() {
  audio.unlock();
  audio.tap();
  hideHint();
  handleEvents(Sail.tow(run));
}

function onReset() {
  audio.unlock();
  audio.tap();
  try { localStorage.removeItem(SAVE); } catch (e) {}
  closeCard();
  bootRun({});
}

function bootRun(saved) {
  saved = saved || {};
  const bay = Sail.bayIndex(saved);
  const lv = levels[bay] || levels[0];
  run = Sail.create(lv, core, saved);
  shownGold = run.gold;
  chartSig = '';
  view.build(lv, run.st);
  layout();
  view.update(run.st, level(), 0.2, 0);
  view.render();
  hintOn = !saved || !saved.earned;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  $('hint').textContent = coarse
    ? 'Drag the left side to sail. Low tide bares the wrecks. High tide opens the reef.'
    : 'WASD or arrows to sail. Low tide bares the wrecks. High tide opens the north reef.';
  $('hint').hidden = !hintOn;
  closeCard();
  renderUps();
  paintHud(0.016);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = last ? (now - last) / 1000 : 0;
  last = now;
  // A slow frame still plays the time that passed, in short bites, so a
  // hitch does not freeze the tide or the helm. Cap the catch-up.
  let pending = Math.min(0.45, Math.max(0, raw));
  const input = readInput();
  if (hintOn && (input.throttle || input.steer || input.boost)) hideHint();
  const events = [];
  let guard = 0;
  while (pending > 0.0001 && guard < 10) {
    const dt = Math.min(0.05, pending);
    const ev = Sail.step(run, input, dt, core, level());
    for (let i = 0; i < ev.length; i++) events.push(ev[i]);
    pending -= dt;
    time += dt;
    guard++;
  }
  const frameDt = Math.min(0.12, Math.max(0.001, raw || 0.016));
  if (cardOpen && !run.inRing) closeCard();
  view.update(run.st, level(), time, frameDt);
  view.render();
  handleEvents(events);
  const b = run.st.boats[0];
  audio.wash(Math.hypot(b.vx, b.vy));
  paintHud(frameDt);
}

const saved = loadSave();
bootRun(saved);
$('boot').hidden = true;

$('home').addEventListener('click', onHome);
$('yard').addEventListener('click', () => { audio.unlock(); openCard(); });
$('close').addEventListener('click', () => { audio.tap(); closeCard(); });
$('reset').addEventListener('click', onReset);
$('card').addEventListener('pointerdown', (e) => { if (e.target.id === 'card') closeCard(); });
$('mute').addEventListener('click', () => {
  audio.unlock();
  audio.toggle();
  $('mute').classList.toggle('off', audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
});
$('mute').classList.toggle('off', audio.muted);

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ') e.preventDefault();
  keys[k] = true;
  audio.unlock();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function uiTarget(e) {
  return e.target && e.target.closest && e.target.closest('button, a, #card, .sheet');
}
window.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (uiTarget(e)) return;
  if (e.pointerType === 'mouse') return;
  if (e.button != null && e.button !== 0) return;
  stick.id = e.pointerId;
  stick.ox = e.clientX;
  stick.oy = e.clientY;
  stick.x = 0;
  stick.y = 0;
  stick.on = true;
  const joy = $('joy');
  joy.style.left = e.clientX + 'px';
  joy.style.top = e.clientY + 'px';
  joy.classList.add('on');
  $('knob').style.transform = 'translate(0px, 0px)';
  if (e.target.setPointerCapture) {
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
  }
});
window.addEventListener('pointermove', (e) => {
  if (!stick.on || e.pointerId !== stick.id) return;
  const shaped = shapeStick((e.clientX - stick.ox) / STICK_R, (e.clientY - stick.oy) / STICK_R);
  stick.x = shaped.x;
  stick.y = shaped.y;
  $('knob').style.transform = 'translate(' + (shaped.visual.x * 34) + 'px, ' + (shaped.visual.y * 34) + 'px)';
});
function endStick(e) {
  if (!stick.on || (e && e.pointerId !== stick.id)) return;
  stick.on = false;
  stick.id = null;
  stick.x = 0;
  stick.y = 0;
  $('joy').classList.remove('on');
}
window.addEventListener('pointerup', endStick);
window.addEventListener('pointercancel', endStick);
window.addEventListener('resize', layout);
if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
document.addEventListener('contextmenu', (e) => e.preventDefault());

window.TK = {
  version: 'tk-sail5',
  inspect: () => view.inspect(run.st),
  run: () => run,
  level: () => level(),
  bay: () => run.bay,
  bayName: () => bayTitle(),
  charts: () => run.charts.slice(),
  openYard: () => openCard(),
  unlock: (i) => {
    const res = Sail.unlockChart(run, i, levels);
    if (res.ok) { persist(); chartSig = ''; paintCharts(); paintHud(0.016); }
    return res;
  },
  sailTo: (i) => onChart(i),
  depth: (x, z) => core.depthAt(run.st, x == null ? run.st.boats[0].x : x, z == null ? run.st.boats[0].y : z),
  boat: () => {
    const b = run.st.boats[0];
    const pose = view.boatPose();
    return {
      x: b.x, z: b.y, vx: b.vx, vy: b.vy, hd: b.hd, sp: b.sp,
      grounded: !!b.grounded, shallow: run.shallow,
      y: pose && pose.y, water: pose && pose.water,
      pitch: pose && pose.pitch, roll: pose && pose.roll,
      cam: pose && pose.cam, camY: pose && pose.camY
    };
  },
  tide: () => ({ L: run.st.L, phase: run.st.phase, t: run.st.t, tide01: run.st.tide01 }),
  gold: () => run.gold,
  earned: () => run.earned,
  cargo: () => run.hold.length,
  cap: () => run.cap,
  tiers: () => ({ engine: run.tiers.engine, hold: run.tiers.hold, hull: run.tiers.hull }),
  draft: () => run.draft,
  maxSp: () => run.maxSp,
  inRing: () => run.inRing,
  loot: () => run.loot.map((it) => ({ id: it.id, kind: it.kind, alive: it.alive, hot: it.hot, value: it.value, x: it.x, z: it.z })),
  seek: (s) => Sail.seek(run, s, core, level()),
  hold: () => run.hold.map((h) => ({ kind: h.kind, value: h.value })),
  buy: (id) => {
    const res = Sail.buy(run, id);
    if (res.ok) persist();
    paintHud(0.016);
    return res;
  },
  tow: () => { handleEvents(Sail.tow(run)); return { gold: run.gold, cargo: run.hold.length }; },
  closeCard: () => closeCard(),
  water: (x, z) => view.waterAt(x, z),
  gl: () => view.renderer.getContext().getError()
};

requestAnimationFrame(frame);

function makeAudio() {
  const KEY = 'tidekeeper.sail1.mute';
  let muted = false;
  try { muted = JSON.parse(localStorage.getItem(KEY) || 'null') === true; } catch (e) { muted = false; }
  let ac = null;
  let master = null;
  let wash = null;
  function persistMute() { try { localStorage.setItem(KEY, JSON.stringify(muted)); } catch (e) {} }
  function unlock() {
    if (ac) {
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      return;
    }
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    try {
      ac = new A();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ac.destination);
      const rate = ac.sampleRate;
      const len = rate * 4 | 0;
      const buf = ac.createBuffer(1, len, rate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        d[i] = pink;
      }
      const fade = rate * 0.05 | 0;
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        d[i] = d[i] * k + d[len - fade + i] * (1 - k);
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 180;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      wash = ac.createGain();
      wash.gain.value = 0;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(wash);
      wash.connect(master);
      src.start();
    } catch (e) { ac = null; }
  }
  function partial(freq, when, dur, peak, type) {
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    const gn = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.97), t + dur);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn);
    gn.connect(master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  function bell(freq, when, dur, peak) {
    if (!ac || muted) return;
    try {
      partial(freq, when || 0, dur, peak, 'sine');
      partial(freq * 2.01, when || 0, dur * 0.35, peak * 0.12, 'triangle');
    } catch (e) {}
  }
  return {
    get muted() { return muted; },
    unlock: unlock,
    toggle() { muted = !muted; persistMute(); if (master) master.gain.value = muted ? 0 : 0.8; },
    tap() { bell(494, 0, 0.09, 0.03); },
    chime() {
      bell(523.25, 0, 0.16, 0.05);
      bell(659.25, 0.06, 0.18, 0.04);
      bell(783.99, 0.12, 0.22, 0.032);
    },
    coins(amount) {
      const n = Math.max(2, Math.min(6, Math.round((amount || 20) / 18)));
      for (let i = 0; i < n; i++) bell(740 + i * 70, i * 0.055, 0.14, 0.035);
    },
    buy() { bell(587, 0, 0.12, 0.04); bell(880, 0.08, 0.18, 0.03); },
    scrape() { bell(96, 0, 0.12, 0.02); },
    win() {
      bell(523, 0, 0.2, 0.04);
      bell(659, 0.12, 0.22, 0.035);
      bell(784, 0.24, 0.32, 0.03);
    },
    wash(speed) {
      if (!wash || !ac) return;
      const g = muted ? 0 : 0.012 + Math.min(0.07, (speed || 0) * 0.0045);
      wash.gain.setTargetAtTime(g, ac.currentTime, 0.18);
    }
  };
}
