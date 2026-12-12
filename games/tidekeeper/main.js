/* Tidekeeper shores. sim.js owns the water. scene.js draws it.
   st.pieces stays on the sim state for sandbags, sluices, seawalls, and a tidal mill. */
import { createView } from './scene.js?v=tk-3d2';

const core = window.TKCore;
const levels = window.TK_LEVELS;
const $ = (id) => document.getElementById(id);

const COPY = [
  {
    hint: 'Raise the moon. With the sun high beside it, the king tide floods the cove.',
    win: (st) => 'The flood carried her into the cove in ' + Math.round(st.t) + 's.',
    lose: 'The ebb carried the boat out of the bay. Raise the moon with the sun and ride the flood in.'
  },
  {
    hint: 'Lower the moon. Leave the sun off to the side so the water can fall and the ebb can run.',
    win: (st) => 'The ebb carried her out to the anchorage in ' + Math.round(st.t) + 's.',
    lose: 'She slipped out to sea. Keep the sun off to the side and let the ebb ease her into the anchorage.'
  },
  {
    hint: 'The moon alone cannot clear the bar. Raise the sun and the moon together for a king tide.',
    win: (st) => 'The king tide lifted her over the shoal in ' + Math.round(st.t) + 's.',
    lose: 'She washed out of the bay. Line the sun up with the moon and float over the bar.'
  },
  {
    hint: 'Hold the sun and the moon high. The king tide cuts the bar until she can pass.',
    win: (st) => 'The tide cut a channel and carried her through in ' + Math.round(st.t) + 's.',
    lose: 'She was carried out before the cut was deep. Hold a king tide on the bar.'
  }
];

const canvas = $('view');
const view = createView(canvas, core);
let index = 0;
let st = null;
let mode = 'play';
let acc = 0;
let last = 0;
let time = 0;
let endT = 0;
let hintOn = true;
let regimeName = '';
const audio = makeAudio();

const moon = $('moon');
const sun = $('sun');
const hint = $('hint');
const shores = $('shores');

function level() { return levels[index]; }

function layout() {
  const top = $('top').getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  view.resize(window.innerWidth, window.innerHeight, {
    top: top.bottom,
    bottom: window.innerHeight - dock.top
  });
  placeShores();
}

function placeShores() {
  const pill = $('levelBtn').getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  shores.style.top = Math.round(pill.bottom + 8) + 'px';
  shores.style.left = Math.round(pill.left) + 'px';
  shores.style.maxHeight = Math.max(96, Math.round(dock.top - pill.bottom - 20)) + 'px';
}

function setPhase(name) {
  const el = $('phase');
  el.textContent = name;
  el.className = 'phase ' + name.toLowerCase().replace(/\s+/g, '-');
}

function setRegime(name) {
  if (name === regimeName) return;
  regimeName = name;
  const el = $('regime');
  el.hidden = !name;
  el.textContent = name === 'king' ? 'King Tide' : name === 'neap' ? 'Neap Tide' : '';
  el.className = 'regime ' + (name || '');
}

function updateHud() {
  const b = st.boats[0];
  const lv = level();
  let phase = 'Slack';
  if (b && b.docked) phase = 'Docked';
  else if (b && b.out) phase = 'At sea';
  else if (st.phase === 'flood') phase = 'Flood';
  else if (st.phase === 'ebb') phase = 'Ebb';
  $('tide').textContent = 'Tide ' + st.L.toFixed(1);
  setPhase(phase);
  setRegime(lv.As ? core.regime(st.sm, st.ss) : '');
  if (mode === 'play' && b && !b.docked && !lv.boatExit && lv.harbor[core.cellAt(b.x, b.y)]) {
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
  const n = kind === 'win' ? core.stars(level(), st) : 0;
  const copy = COPY[index];
  $('ovKicker').textContent = (index + 1) + ' · ' + level().name;
  $('ovTitle').textContent = kind === 'win' ? (n === 3 ? 'Perfect tide' : n === 2 ? 'Nice tide' : 'Anchored') : 'Out to sea';
  $('ovMsg').textContent = kind === 'win' ? copy.win(st) : copy.lose;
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
  $('next').hidden = kind !== 'win';
  $('next').textContent = index < levels.length - 1 ? 'Next shore' : 'First shore';
  $('overlay').hidden = false;
  moon.disabled = true;
  sun.disabled = true;
}

function loadLevel(i) {
  index = (i + levels.length) % levels.length;
  const lv = level();
  st = core.newState(lv);
  if (!Array.isArray(st.pieces)) st.pieces = [];
  view.build(lv, st);
  moon.value = String(st.sm);
  sun.value = String(st.ss);
  moon.disabled = false;
  sun.disabled = false;
  $('sunSlider').hidden = !(lv.As > 0);
  acc = 0;
  endT = 0;
  mode = 'play';
  hint.textContent = COPY[index].hint;
  hint.hidden = false;
  hintOn = true;
  regimeName = '\0';
  setRegime('');
  $('moonSlider').classList.add('pulse');
  $('sunSlider').classList.toggle('pulse', index === 0 || index >= 2);
  $('overlay').hidden = true;
  $('hName').textContent = (index + 1) + ' · ' + lv.name;
  $('hGoal').textContent = lv.goal;
  closeShores();
  markShores();
  view.resetCamera();
  layout();
}

function fillShores() {
  shores.innerHTML = '';
  levels.forEach((lv, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shore';
    b.setAttribute('role', 'option');
    b.dataset.shore = String(i);
    b.innerHTML = '<b>' + (i + 1) + ' · ' + lv.name + '</b><span>' + lv.goal + '</span>';
    b.addEventListener('click', () => {
      audio.unlock();
      audio.tap();
      loadLevel(i);
    });
    shores.appendChild(b);
  });
}

function markShores() {
  const buttons = shores.querySelectorAll('.shore');
  for (let i = 0; i < buttons.length; i++) {
    const on = Number(buttons[i].dataset.shore) === index;
    buttons[i].classList.toggle('on', on);
    buttons[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
}

function openShores() {
  shores.hidden = false;
  $('levelBtn').setAttribute('aria-expanded', 'true');
  markShores();
  placeShores();
}

function closeShores() {
  shores.hidden = true;
  $('levelBtn').setAttribute('aria-expanded', 'false');
}

function onSlider() {
  audio.unlock();
  audio.tap();
  $('moonSlider').classList.remove('pulse');
  $('sunSlider').classList.remove('pulse');
  if (hintOn) {
    hintOn = false;
    hint.hidden = true;
    layout();
  }
}

fillShores();
loadLevel(0);

moon.addEventListener('input', onSlider);
sun.addEventListener('input', onSlider);
$('levelBtn').addEventListener('click', () => {
  audio.unlock();
  if (shores.hidden) openShores();
  else closeShores();
});
$('reset').addEventListener('click', () => { audio.unlock(); audio.tap(); loadLevel(index); });
$('replay').addEventListener('click', () => { audio.unlock(); audio.tap(); loadLevel(index); });
$('next').addEventListener('click', () => { audio.unlock(); audio.tap(); loadLevel(index + 1); });
$('cam').addEventListener('click', () => { audio.unlock(); audio.tap(); view.resetCamera(); });
$('mute').addEventListener('click', () => {
  audio.unlock();
  audio.toggle();
  $('mute').classList.toggle('off', audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
});
$('mute').classList.toggle('off', audio.muted);

document.addEventListener('pointerdown', (e) => {
  if (shores.hidden) return;
  if (e.target.closest('#shores') || e.target.closest('#levelBtn')) return;
  closeShores();
});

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
    acc += dt;
    let steps = 0;
    while (acc >= core.DT && steps < 4) {
      core.step(level(), st, core.DT);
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
  view.update(st, level(), time, dt);
  view.render();
}

$('boot').hidden = true;

window.TK = {
  version: 'tk-3d2',
  core,
  levels,
  level: () => level(),
  index: () => index,
  state: () => st,
  mode: () => mode,
  loadLevel,
  view
};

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
