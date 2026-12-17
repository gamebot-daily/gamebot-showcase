/* SHEAR main — pointer input, HUD, best-score persistence, QA harness. */
(function () {
  'use strict';

  const MIN_SWIPE_CSS = 32;
  const BEST_KEY = 'shear_best_score';

  function readBest() {
    try {
      const n = Number(localStorage.getItem(BEST_KEY));
      return n > 0 ? n : 0;
    } catch (e) {
      return 0;
    }
  }

  function writeBest(n) {
    try { localStorage.setItem(BEST_KEY, String(n | 0)); } catch (e) { /* private mode */ }
  }

  function commas(n) {
    return String(Math.max(0, Math.floor(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const audio = ShearAudio.create();
  const sim = ShearSim.create({ best: readBest(), onBest: writeBest, onEvent: function (name, data) { audio.handle(name, data); } });
  const canvas = document.getElementById('view');
  const renderer = ShearRender.create(canvas);

  const el = {
    wave: document.getElementById('wave'),
    score: document.getElementById('score'),
    pips: document.getElementById('pips'),
    hint: document.getElementById('hint'),
    overlay: document.getElementById('overlay'),
    title: document.getElementById('panel-title'),
    over: document.getElementById('panel-over'),
    boss: document.getElementById('panel-boss'),
    titleBest: document.getElementById('title-best'),
    overScore: document.getElementById('over-score'),
    bossScore: document.getElementById('boss-score'),
    mute: document.getElementById('mute'),
    restart: document.getElementById('restart')
  };

  const pipNodes = [];
  for (let i = 0; i < 3; i++) {
    const pip = document.createElement('i');
    pipNodes.push(pip);
    el.pips.appendChild(pip);
  }

  let gesture = null;

  function showOverlay(which) {
    el.title.hidden = which !== 'title';
    el.over.hidden = which !== 'gameover';
    el.boss.hidden = which !== 'bossclear';
    el.overlay.hidden = !which;
  }

  function updateHud(s) {
    el.wave.textContent = s.wave === 5 ? 'Wave 5 · Boss' : ('Wave ' + s.wave);
    const mult = s.combo > 0 ? s.combo : 1;
    el.score.textContent = commas(s.score) + ' · x' + mult;
    for (let i = 0; i < 3; i++) {
      pipNodes[i].className = i < s.hp ? 'on' : '';
      if (s.invuln > 0) pipNodes[i].classList.add('flash');
    }
    el.hint.hidden = !s.showHint;
    if (s.phase === 'title') {
      el.titleBest.textContent = 'Best ' + commas(s.bestScore);
      showOverlay('title');
    } else if (s.phase === 'gameover') {
      el.overScore.textContent = commas(s.score) + '  ·  Best ' + commas(s.bestScore);
      showOverlay('gameover');
    } else if (s.phase === 'bossclear') {
      el.bossScore.textContent = commas(s.score) + '  ·  Best ' + commas(s.bestScore);
      showOverlay('bossclear');
    } else {
      showOverlay(null);
    }
  }

  function endGesture(e) {
    if (!gesture || e.pointerId !== gesture.pid) return;
    if (gesture.type === 'cut') {
      const css = Math.hypot(e.clientX - gesture.cx, e.clientY - gesture.cy);
      const w = renderer.toWorld(e.clientX, e.clientY);
      sim.clearAim();
      if (css >= MIN_SWIPE_CSS) sim.cut(gesture.x, gesture.y, w.x, w.y);
    } else if (gesture.type === 'slide') {
      audio.stopSlide();
      sim.snap();
    }
    gesture = null;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!el.overlay.hidden) return;
    if (gesture) return;
    audio.unlock();
    canvas.setPointerCapture(e.pointerId);
    const w = renderer.toWorld(e.clientX, e.clientY);
    if (sim.state().splitActive) {
      let side = sim.sideAt(w.x, w.y);
      if (side !== 1 && side !== -1) side = 1;
      gesture = { type: 'slide', pid: e.pointerId, side: side, x: w.x, y: w.y };
      audio.startSlide();
    } else {
      gesture = { type: 'cut', pid: e.pointerId, x: w.x, y: w.y, cx: e.clientX, cy: e.clientY };
      sim.setAim(w.x, w.y, w.x, w.y);
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!gesture || e.pointerId !== gesture.pid) return;
    const w = renderer.toWorld(e.clientX, e.clientY);
    if (gesture.type === 'cut') {
      sim.setAim(gesture.x, gesture.y, w.x, w.y);
    } else {
      const dir = sim.lineDir();
      if (!dir) return;
      const dist = (w.x - gesture.x) * dir.tx + (w.y - gesture.y) * dir.ty;
      sim.slide(gesture.side, dist);
    }
  });

  canvas.addEventListener('pointerup', endGesture);
  canvas.addEventListener('pointercancel', endGesture);

  document.getElementById('play').addEventListener('click', function () {
    audio.unlock();
    sim.start();
  });
  document.getElementById('again').addEventListener('click', function () { sim.start(); });
  document.getElementById('boss-again').addEventListener('click', function () { sim.start(); });
  document.getElementById('endless').addEventListener('click', function () { sim.continueEndless(); });
  el.restart.addEventListener('click', function () {
    audio.unlock();
    gesture = null;
    sim.clearAim();
    audio.stopSlide();
    sim.start();
  });
  el.mute.addEventListener('click', function () {
    audio.unlock();
    const muted = audio.toggleMuted();
    el.mute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    el.mute.classList.toggle('is-muted', muted);
  });

  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (sim.hitstop > 0) sim.hitstop -= dt;
    else sim.step(dt);
    const view = sim.drawState();
    updateHud(view);
    renderer.draw(view);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener('resize', function () { renderer.resize(); });

  window.SHEAR = {
    version: 'shear-v1',
    start: function () { sim.start(); },
    state: function () { return sim.state(); },
    cut: function (x1, y1, x2, y2) { return sim.cut(x1, y1, x2, y2); },
    slide: function (side, dist) { return sim.slide(side, dist); },
    snap: function () { return sim.snap(); },
    step: function (dt) { sim.step(dt); },
    spawnBossWave: function () { sim.spawnBossWave(); }
  };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
