/* Tidekeeper level 1: Ride the Flood.
   sim.js owns the water. scene.js draws it. Later shores stay in levels.js. */
import { createView } from './scene.js';

const core = window.TKCore;
const levels = window.TK_LEVELS;
const level = levels[0];
const $ = (id) => document.getElementById(id);

const canvas = $('view');
const view = createView(canvas, core);
let st = core.newState(level);
view.build(level, st);

const moon = $('moon');
const sun = $('sun');
const hint = $('hint');
moon.value = String(st.sm);
sun.value = String(st.ss);

let mode = 'play';
let acc = 0;
let last = 0;
let time = 0;
let endT = 0;
let hintOn = true;
const audio = makeAudio();

function layout() {
  const top = $('top').getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  view.resize(window.innerWidth, window.innerHeight, {
    top: top.bottom,
    bottom: window.innerHeight - dock.top
  });
}

function setPhase(name) {
  const el = $('phase');
  el.textContent = name;
  el.className = 'phase ' + name.toLowerCase().replace(/\s+/g, '-');
}

function updateHud() {
  const b = st.boats[0];
  let phase = 'Slack';
  if (b && b.docked) phase = 'Docked';
  else if (b && b.out) phase = 'At sea';
  else if (st.phase === 'flood') phase = 'Flood';
  else if (st.phase === 'ebb') phase = 'Ebb';
  $('tide').textContent = 'Tide ' + st.L.toFixed(1);
  setPhase(phase);
  if (mode === 'play' && b && !b.docked && level.harbor[core.cellAt(b.x, b.y)]) {
    hint.textContent = 'She is in the cove. Let the water calm.';
    if (!hintOn) {
      hintOn = true;
      hint.hidden = false;
      layout();
    }
  }
}

function showEnd(kind) {
  mode = kind;
  const n = kind === 'win' ? core.stars(level, st) : 0;
  $('ovKicker').textContent = '1 · Ride the Flood';
  $('ovTitle').textContent = kind === 'win' ? (n === 3 ? 'Perfect tide' : n === 2 ? 'Nice tide' : 'Anchored') : 'Out to sea';
  $('ovMsg').textContent = kind === 'win'
    ? 'The flood carried her into the cove in ' + Math.round(st.t) + 's.'
    : 'The ebb carried the boat out of the bay. Raise the moon and ride the flood in.';
  const stars = $('ovStars');
  stars.innerHTML = '';
  if (kind === 'win') {
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('i');
      s.textContent = i < n ? '★' : '☆';
      if (i < n) s.className = 'on';
      stars.appendChild(s);
    }
    audio.win();
  } else {
    audio.lose();
  }
  $('overlay').hidden = false;
  moon.disabled = true;
  sun.disabled = true;
}

function restart() {
  st = core.newState(level);
  moon.value = String(st.sm);
  sun.value = String(st.ss);
  moon.disabled = false;
  sun.disabled = false;
  acc = 0;
  endT = 0;
  mode = 'play';
  hint.textContent = 'Raise the moon. The flood runs into the cove.';
  hint.hidden = false;
  hintOn = true;
  $('moonSlider').classList.add('pulse');
  $('overlay').hidden = true;
  layout();
}

function onSlider(which) {
  audio.unlock();
  audio.tap();
  $('moonSlider').classList.remove('pulse');
  if (hintOn && which === 'moon') {
    hintOn = false;
    hint.hidden = true;
    layout();
  }
}

moon.addEventListener('input', () => onSlider('moon'));
sun.addEventListener('input', () => onSlider('sun'));
$('reset').addEventListener('click', () => { audio.unlock(); audio.tap(); restart(); });
$('replay').addEventListener('click', () => { audio.unlock(); audio.tap(); restart(); });
$('cam').addEventListener('click', () => { audio.unlock(); audio.tap(); view.resetCamera(); });
$('mute').addEventListener('click', () => {
  audio.unlock();
  audio.toggle();
  $('mute').classList.toggle('off', audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
});
$('mute').classList.toggle('off', audio.muted);

canvas.addEventListener('pointerdown', (e) => { audio.unlock(); view.orbitDown(e); });
canvas.addEventListener('pointermove', (e) => view.orbitMove(e));
canvas.addEventListener('pointerup', (e) => view.orbitUp(e));
canvas.addEventListener('pointercancel', (e) => view.orbitUp(e));
document.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('resize', layout);
if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.5, Math.max(0, (now - (last || now)) / 1000));
  const dt = Math.min(0.05, raw);
  last = now;
  time += dt;
  if (mode === 'play' && !st.won && !st.lost) {
    st.smT = parseFloat(moon.value);
    st.ssT = parseFloat(sun.value);
    if (!level.As) {
      const d = st.ssT - st.ss;
      const m = 1.05 * dt;
      st.ss += Math.abs(d) <= m ? d : Math.sign(d) * m;
    }
    acc += dt;
    let steps = 0;
    while (acc >= core.DT && steps < 4) {
      core.step(level, st, core.DT);
      acc -= core.DT;
      steps++;
    }
    if (steps >= 4) acc = 0;
    audio.wash(st.speed);
  }
  if (mode === 'play' && st.won) {
    endT += raw;
    if (endT > 0.55) showEnd('win');
  } else if (mode === 'play' && st.lost) {
    endT += raw;
    if (endT > 0.35) showEnd('lose');
  }
  updateHud();
  view.update(st, level, time, dt);
  view.render();
}

window.TK = {
  version: 'tk-3d1',
  core,
  levels,
  level: () => level,
  state: () => st,
  mode: () => mode,
  restart,
  view
};

$('boot').hidden = true;
layout();
requestAnimationFrame(frame);

function makeAudio() {
  const KEY = 'tidekeeper.tk3d';
  let muted = false;
  try { muted = JSON.parse(localStorage.getItem(KEY) || 'null') === true; } catch (e) { muted = false; }
  let ac = null;
  let master = null;
  let wash = null;
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(muted)); } catch (e) {} }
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
      master.gain.value = muted ? 0 : 0.45;
      master.connect(ac.destination);
      const len = ac.sampleRate * 2 | 0;
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      let lastS = 0;
      for (let i = 0; i < len; i++) {
        lastS = (lastS + 0.03 * (Math.random() * 2 - 1)) / 1.03;
        d[i] = lastS * 3;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 520;
      wash = ac.createGain();
      wash.gain.value = 0;
      src.connect(f);
      f.connect(wash);
      wash.connect(master);
      src.start();
    } catch (e) { ac = null; }
  }
  function tone(fr, dur, type, vol, when) {
    if (!ac || muted) return;
    try {
      const t = ac.currentTime + (when || 0);
      const o = ac.createOscillator();
      const gn = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(fr, t);
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn);
      gn.connect(master);
      o.start(t);
      o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  return {
    get muted() { return muted; },
    unlock,
    toggle() { muted = !muted; persist(); if (master) master.gain.value = muted ? 0 : 0.45; },
    tap() { tone(620, 0.05, 'triangle', 0.05); },
    dock() { tone(784, 0.28, 'sine', 0.08); tone(1175, 0.32, 'sine', 0.04, 0.05); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.07)); },
    lose() { tone(196, 0.4, 'sine', 0.05); },
    wash(speed) {
      if (wash && ac) wash.gain.setTargetAtTime(muted ? 0 : Math.min(0.18, 0.02 + speed * 0.02), ac.currentTime, 0.25);
    }
  };
}
