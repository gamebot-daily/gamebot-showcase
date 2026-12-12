/* Tidekeeper shores. sim.js owns the water. scene.js draws it.
   st.pieces stays on the sim state for sandbags, sluices, seawalls, and a tidal mill. */
import { createView } from './scene.js?v=tk-3d5';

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
let heard = 0;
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
  const prev = regimeName;
  regimeName = name;
  const el = $('regime');
  el.hidden = !name;
  el.textContent = name === 'king' ? 'King Tide' : name === 'neap' ? 'Neap Tide' : '';
  el.className = 'regime ' + (name || '');
  if (name === 'king' && prev !== '\0') audio.king();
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
  heard = 0;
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
    while (st.events && heard < st.events.length) {
      const ev = st.events[heard++];
      if (ev === 'dock') audio.dock();
    }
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
  version: 'tk-3d5',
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
      hp.frequency.value = 140;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 880;
      lp.Q.value = 0.4;
      wash = ac.createGain();
      wash.gain.value = 0;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(wash);
      wash.connect(master);
      src.start();
    } catch (e) { ac = null; }
  }
  function partial(freq, when, dur, peak) {
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    const gn = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.985), t + dur);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.05);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn);
    gn.connect(master);
    o.start(t);
    o.stop(t + dur + 0.04);
  }
  function bell(freq, when, dur, peak) {
    if (!ac || muted) return;
    try {
      partial(freq, when || 0, dur, peak);
      partial(freq * 2.01, when || 0, dur * 0.42, peak * 0.14);
    } catch (e) {}
  }
  return {
    get muted() { return muted; },
    unlock,
    toggle() { muted = !muted; persist(); if (master) master.gain.value = muted ? 0 : 0.8; },
    tap() { bell(494, 0, 0.09, 0.02); },
    dock() { bell(392, 0, 0.7, 0.04); },
    king() { bell(349.2, 0, 0.85, 0.042); bell(440, 0.12, 0.75, 0.028); },
    win() {
      bell(329.6, 0, 0.55, 0.036);
      bell(392, 0.16, 0.6, 0.032);
      bell(493.9, 0.34, 0.95, 0.028);
    },
    lose() { bell(196, 0, 0.45, 0.03); },
    wash(speed) {
      if (!wash || !ac) return;
      const g = muted ? 0 : 0.014 + Math.min(0.04, (speed || 0) * 0.01);
      wash.gain.setTargetAtTime(g, ac.currentTime, 0.45);
    }
  };
}
