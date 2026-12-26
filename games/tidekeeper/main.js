/* Tidekeeper sailing. sim.js holds the tide plane, scene.js draws the bay,
   sail.js drives the boat, the hold, and the yard. */
import { createView } from './scene.js?v=tk-prime18';

const core = window.TKCore;
const levels = window.TK_LEVELS;
const Sail = window.TKSail;
const $ = (id) => document.getElementById(id);
const SAVE = 'tidekeeper.sail1';

const canvas = $('view');
const view = createView(canvas, core);
const audio = makeAudio();
const keys = {};
const stick = { id: null, mode: null, ox: 0, oy: 0, x: 0, y: 0, on: false };
const STICK_R = 48;
const STICK_DEAD = 0.12;
let run = null;
let shownGold = 0;
let hintOn = true;
let cardOpen = false;
let last = 0;
let time = 0;
let echoBannerT = 0;
let toastQueue = [];
let toastSig = '';
let wavePulse = null;
let chartSig = '';
let paused = false;
let userPaused = false;
let pauseView = 'none';
let tipsFromPause = false;
let briefOpen = false;
let cachedTopBottom = 0;
let cachedBannerHeight = 0;
let hudLayoutDirty = true;
const SEEN_TIPS_KEY = 'tk_seen_tips';
const GUIDE_KEY = 'tidekeeper.guide';
const ARMADA_PROGRESS_KEY = 'tk_armada_progress';
const HEIST_BEST_KEY = 'tk_heist_best';
const HEIST_PROGRESS_KEY = 'tk_heist_progress';
const GAUNTLET_BEST_KEY = 'tk_gauntlet_best';
const GAUNTLET_STAGES = [1, 3, 8];
const PLAYER_STEPS = {
  steer: 'Steer: drag anywhere on screen (or Arrow keys / WASD) to sail.',
  collect: 'Collect: sail through glowing buoys and salvage to score and power up.',
  boost: 'Boost & clear: tap Surge to burst through currents; follow the guide to finish.',
};
const PLAYER_STEPS_SHORT = [
  'Drag anywhere to steer (WASD on keyboard).',
  'Sail through glowing salvage to score.',
  'Tap Surge for a burst; Smoke (E) hides from gunboats.',
];
function loadGuideOn() {
  try {
    const raw = localStorage.getItem(GUIDE_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
  } catch (e) {}
  return true;
}
const ENDLESS_BEST_KEY = 'tk_endless_best';
const CAMPAIGN = [
  { mode: 'armada', level: 1 }, { mode: 'armada', level: 2 }, { mode: 'armada', level: 3 },
  { mode: 'armada', level: 4 }, { mode: 'armada', level: 5 }, { mode: 'armada', level: 6 },
  { mode: 'armada', level: 7 }, { mode: 'armada', level: 8 },
  { mode: 'heist', level: 1 }, { mode: 'heist', level: 2 }, { mode: 'heist', level: 3 },
  { mode: 'heist', level: 4 }
];
let skipInstantBrief = false;
let missionDrawerOpen = false;
let drydockDrawerOpen = false;
let lastVictoryCoins = 0;
let dailyReefActive = false;
let seenTipsSession = null;
let surgeHeld = false;
let surgePulse = false;
let guideOn = loadGuideOn();
let guideSteered = false;
let guidePickupFlash = 0;
let pickupComboStep = 0;
let pickupComboT = 0;
let lastPickupFxAt = 0;
let resetArm = 0;
let resetTimer = 0;
let bayArm = 0;
let bayTimer = 0;
let victoryOpen = false;
let gameMode = '';
let armadaVictory = false;
let endlessVictory = false;
let armadaChart = null;
let heistChart = null;
let gauntletActive = false;
let gauntletStage = 0;
let gauntletTime = 0;
let gauntletLoops = 0;
let causewayOpen = null;
const HEIST_NAMES = {
  1: 'Harbor Vault',
  2: 'Twin-Crank Strait',
  3: 'Tidewall Vault',
  4: 'Lantern Run'
};
const HEIST_BANNERS = {
  2: 'Heist 2 · Twin-Crank Strait',
  3: 'Heist 3 · Tidewall Vault',
  4: 'Heist 4 · Lantern Run'
};
const ARMADA_HEADS = {
  1: 'Bay cleared',
  2: 'Armada victorious',
  3: 'Shoals conquered',
  4: 'Causeway broken',
  5: 'Atoll shattered',
  6: 'Sluices stormed',
  7: 'Labyrinth lit',
  8: 'Reach conquered'
};
const ARMADA_NEXT = {
  1: 'Iron Strait',
  2: 'Beacon Shoals',
  3: 'Tidewall Causeway',
  4: 'Ironclad Atoll',
  5: 'Twin Sluices',
  6: 'Lantern Labyrinth',
  7: 'Dreadnought Reach'
};
const ARMADA_NAMES = {
  1: 'Harbor Shallows',
  2: 'Iron Strait',
  3: 'Beacon Shoals',
  4: 'Tidewall Causeway',
  5: 'Ironclad Atoll',
  6: 'Twin Sluices',
  7: 'Lantern Labyrinth',
  8: 'Dreadnought Reach'
};
const ARMADA_BANNERS = {
  2: 'Level 2 · Iron Strait',
  3: 'Level 3 · Beacon Shoals',
  4: 'Level 4 · Tidewall Causeway',
  5: 'Level 5 · Ironclad Atoll',
  6: 'Level 6 · Twin Sluices',
  7: 'Level 7 · Lantern Labyrinth',
  8: 'Level 8 · Dreadnought Reach'
};
/* Center of the Tidewall span (cell c 22, r 24). Bed 5.45. */
const CAUSEWAY_X = 90;
const CAUSEWAY_Z = 98;

function level() {
  if (gameMode === 'endless' && window.TK_ENDLESS_LEVEL) return window.TK_ENDLESS_LEVEL;
  if (armadaChart && (gameMode === 'armada' || gameMode === 'endless')) return armadaChart;
  if (heistChart && gameMode === 'heist') return heistChart;
  return levels[(run && run.bay) | 0] || levels[0];
}
function heistLevels() {
  return window.TK_HEIST_LEVELS || [levels[0]];
}
function currentHeistLevel() {
  const n = heistChart && heistChart.heist && heistChart.heist.levelNum;
  const max = heistLevels().length || 1;
  if (n >= 1 && n <= max) return n | 0;
  return 1;
}
function normalizeHeistLevel(levelNum) {
  const n = Number(levelNum);
  const max = heistLevels().length || 1;
  if (n >= 1 && n <= max) return n | 0;
  return 1;
}
function heistBanner(levelNum) {
  return HEIST_BANNERS[levelNum] || '';
}
function fmtSplit(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return mins + ':' + (whole < 10 ? '0' : '') + whole + '.' + tenths;
}
function armadaLevels() {
  return window.TK_ARMADA_LEVELS || levels;
}
function currentArmadaLevel() {
  const n = armadaChart && armadaChart.armada && armadaChart.armada.levelNum;
  const max = armadaLevels().length || 1;
  if (n >= 1 && n <= max) return n | 0;
  return 1;
}
function normalizeArmadaLevel(levelNum) {
  const n = Number(levelNum);
  const max = armadaLevels().length || 1;
  if (n >= 1 && n <= max) return n | 0;
  return 1;
}
function armadaBanner(levelNum) {
  return ARMADA_BANNERS[levelNum] || '';
}
function bayTitle() { const lv = level(); return lv.title || lv.name; }

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE) || 'null') || {}; }
  catch (e) { return {}; }
}
function persist() {
  try { localStorage.setItem(SAVE, JSON.stringify(Sail.snapshot(run))); }
  catch (e) {}
}

function markHudLayoutDirty() {
  hudLayoutDirty = true;
}
function measureTopBottom() {
  const top = $('top');
  if (!top || top.hidden) return 0;
  if (hudLayoutDirty || cachedTopBottom <= 0) {
    cachedTopBottom = Math.round(top.getBoundingClientRect().bottom);
    hudLayoutDirty = false;
  }
  return cachedTopBottom;
}
function layout() {
  view.resize(window.innerWidth, window.innerHeight, { top: 0, bottom: 0 });
  markHudLayoutDirty();
  placeChart(true);
  placeNotices(true);
  if (run && (userPaused || victoryOpen)) view.render();
}
function placeChart(force) {
  const top = $('top');
  const mini = $('minimap');
  if (!top || !mini || top.hidden) return;
  if (!force && !hudLayoutDirty && mini.style.top) return;
  const bottom = measureTopBottom();
  const nextTop = (bottom + 8) + 'px';
  if (mini.style.top !== nextTop) mini.style.top = nextTop;
}
function flashHurt() {
  const el = $('hurt');
  if (!el) return;
  el.classList.add('on');
  if (flashHurt.timer) clearTimeout(flashHurt.timer);
  flashHurt.timer = setTimeout(() => el.classList.remove('on'), 160);
}

function num(v) {
  return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
}

function turnRate(tier) {
  return 1.78 * (Sail.TURN_MUL[tier] == null ? 1 : Sail.TURN_MUL[tier]);
}
function perItem(tier) {
  return Sail.CARGO_DRAFT[tier] == null ? Sail.CARGO_DRAFT[0] : Sail.CARGO_DRAFT[tier];
}
function fmtMult(m) {
  const t = Math.round((m || 1) * 100) / 100;
  if (t === 1 || t === 1.5) return 'x' + t.toFixed(1);
  return 'x' + t.toFixed(2);
}
function upView(id) {
  const tier = run.tiers[id];
  const maxed = tier >= 3;
  const names = { engine: 'Sails', hold: 'Cargo hold', hull: 'Shoal hull' };
  let desc = '';
  if (id === 'engine') {
    const a = Sail.ENGINE[tier];
    const b = Sail.ENGINE[Math.min(3, tier + 1)];
    const ta = turnRate(tier);
    const tb = turnRate(Math.min(3, tier + 1));
    desc = maxed ? (a.name + ' · Turn ' + ta.toFixed(2)) : ('Speed ' + num(a.speed) + ' → ' + num(b.speed));
    if (!maxed && tb < ta - 0.01) desc += ' · Turn ' + ta.toFixed(2) + ' → ' + tb.toFixed(2);
  } else if (id === 'hold') {
    const pa = perItem(tier);
    const pb = perItem(Math.min(3, tier + 1));
    if (maxed) desc = 'Sixteen aboard · +' + pa.toFixed(2) + '/item';
    else {
      desc = 'Carry ' + Sail.HOLDS[tier] + ' → ' + Sail.HOLDS[tier + 1];
      desc += pb > pa + 0.001
        ? (' · Draft +' + pa.toFixed(2) + ' → +' + pb.toFixed(2) + '/item')
        : (' · Draft +' + pa.toFixed(2) + '/item');
    }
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
  $('statline').textContent = 'Speed ' + num(run.maxSp) + '  ·  Hold ' + run.hold.length + '/' + run.cap
    + '  ·  Draft ' + run.draft.toFixed(2) + '  ·  +' + (run.perDraft || 0).toFixed(2) + '/item'
    + '  ·  Turn ' + turnRate(run.tiers.engine).toFixed(2);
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
  armadaChart = null;
  heistChart = null;
  const lv = level();
  run.heist = null;
  run.armada = null;
  if (gameMode === 'armada' && window.TKArmada && lv.armada) {
    TKArmada.attach(run, lv);
    wireArmadaView(run);
  } else if (window.TKLoop) TKLoop.attach(run, lv);
  view.build(lv, run.st, gameMode);
  layout();
  view.update(run.st, lv, time, 0.2);
  view.render();
  persist();
  chartSig = '';
  closeCard();
  renderUps();
  hintOn = false;
  $('hint').hidden = true;
  showToast(res.banked ? ('Banked ' + res.banked + 'g · ' + bayTitle()) : bayTitle(), 1.7);
  audio.tap();
  paintHud(0.016);
}

function disarmReset() {
  resetArm = 0;
  if (resetTimer) { clearTimeout(resetTimer); resetTimer = 0; }
  const btn = $('reset');
  if (!btn) return;
  btn.textContent = 'Reset voyage';
  btn.dataset.confirm = '0';
}
function setPlayChrome(on) {
  $('top').hidden = !on;
  $('surge').hidden = !on;
  const sm = $('smoke');
  if (sm) sm.hidden = !on || victoryOpen || !(run && (run.heist || run.armada));
  const loop = $('loopBar');
  if (loop) loop.hidden = !on || victoryOpen || !(run && (run.heist || run.armada));
  if (!on) $('hint').hidden = true;
  else if (hintOn && !victoryOpen) $('hint').hidden = false;
  markHudLayoutDirty();
}
function openCard() {
  cardOpen = true;
  $('card').hidden = false;
  $('yard').hidden = true;
  $('hint').hidden = true;
  setPlayChrome(false);
  placeNotices();
  if (!$('ups').children.length) renderUps();
  paintUps();
  paintCharts();
}
function closeCard() {
  cardOpen = false;
  $('card').hidden = true;
  disarmReset();
  setPlayChrome(true);
  placeNotices();
}

function overlaysUp() {
  const menu = $('modeMenu');
  const vic = $('victory');
  const pause = $('pauseOverlay');
  const tips = $('tipsOverlay');
  return !!(cardOpen || victoryOpen || userPaused || briefOpen || missionDrawerOpen || drydockDrawerOpen
    || (pause && !pause.hidden) || (tips && !tips.hidden)
    || (menu && !menu.hidden) || (vic && !vic.hidden));
}

function seenTipsStore() {
  try {
    const raw = localStorage.getItem(SEEN_TIPS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    if (!seenTipsSession) seenTipsSession = {};
    return seenTipsSession;
  }
}
function hasSeenTips(key) {
  if (!key) return true;
  return !!seenTipsStore()[key];
}
function markSeenTips(key) {
  if (!key) return;
  const store = seenTipsStore();
  store[key] = 1;
  try { localStorage.setItem(SEEN_TIPS_KEY, JSON.stringify(store)); } catch (e) {}
}
function saveGuideOn(on) {
  try { localStorage.setItem(GUIDE_KEY, on ? '1' : '0'); } catch (e) {}
}
function setGuideOn(on) {
  guideOn = !!on;
  saveGuideOn(guideOn);
  paintGuideUi();
}
function syncGuideToggleRow() {
  const btn = $('guideToggle');
  const heistTools = document.querySelector('#hudSub .tools');
  const armTools = document.querySelector('#armadaHud .armada-tools');
  const arm = !!(run && run.armada);
  const narrow = window.innerWidth < 420;
  const target = arm && armTools && !narrow ? armTools : heistTools;
  if (!btn || !target) return;
  if (arm && narrow) btn.hidden = true;
  else btn.hidden = false;
  if (btn.parentElement !== target) target.insertBefore(btn, target.firstChild);
}
function paintGuideToggle() {
  const narrow = window.innerWidth < 420;
  const label = narrow
    ? (guideOn ? 'G:ON' : 'G:OFF')
    : (guideOn ? 'Guide: ON' : 'Guide: OFF');
  ['guideToggle', 'pauseGuide'].forEach((id) => {
    const btn = $(id);
    if (!btn) return;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', guideOn ? 'true' : 'false');
    btn.title = guideOn ? 'Hide coaching hints' : 'Show coaching hints';
  });
}
function paintGuideUi() {
  paintGuideToggle();
  const coach = $('guideCoach');
  const arrow = $('guideArrow');
  if (!guideOn || !activePlay() || modalOpen() || cardOpen || victoryOpen) {
    if (coach) coach.hidden = true;
    if (arrow) arrow.hidden = true;
    return;
  }
  if (coach) {
    coach.hidden = false;
    coach.textContent = guideCoachText();
  }
  paintGuideArrow();
}
const WAKE_GUIDE_LIFE = 2.5;
const WAKE_GUIDE_REACH = 1.5;

function heistGuideObjective() {
  const h = run.heist;
  if (!h || !h.layout) return null;
  const lay = h.layout;
  if (h.blocking) {
    const list = h.crankStates && h.crankStates.length ? h.crankStates : (lay.cranks && lay.cranks.length ? lay.cranks : [lay.crank]);
    const b = run.st && run.st.boats && run.st.boats[0];
    let best = null;
    let bestD = 1e9;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c.held) continue;
      const d = b ? Math.hypot(c.x - b.x, c.z - b.y) : i;
      if (d < bestD) { bestD = d; best = c; }
    }
    const target = best || lay.crank;
    if (target) return { x: target.x, z: target.z, label: 'crank' };
  }
  if (!h.vaultTaken) {
    return { x: lay.vault.x, z: lay.vault.z, label: 'vault' };
  }
  if (run.port) return { x: run.port.x, z: run.port.y, label: 'port' };
  return null;
}
function nearestArmadaBeacon() {
  const a = run.armada;
  if (!a) return null;
  const list = a.beacons || [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.alive && !b.inactive) return { x: b.x, z: b.z, label: 'beacon', index: i };
  }
  return null;
}
function nearestArmadaGun(boat) {
  const guns = run.armada.guns || [];
  let gun = null;
  let gunD = 1e9;
  for (let i = 0; i < guns.length; i++) {
    if (!guns[i].alive || guns[i].inactive) continue;
    const d = Math.hypot(guns[i].x - boat.x, guns[i].z - boat.y);
    if (d < gunD) { gunD = d; gun = guns[i]; }
  }
  if (!gun) return null;
  return { x: gun.x, z: gun.z, label: 'gunboat' };
}
function nearestEchoWake(boat) {
  const wakes = (run.armada && run.armada.wakes) || (run.heist && run.heist.wakes);
  if (!wakes || !boat) return null;
  let best = null;
  let bestD = 1e9;
  for (let i = 0; i < wakes.length; i++) {
    const w = wakes[i];
    if (!w.on || w.age >= WAKE_GUIDE_LIFE) continue;
    const d = Math.hypot(w.x - boat.x, w.z - boat.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  if (!best || bestD > WAKE_GUIDE_REACH * 3.2) return null;
  return { x: best.x, z: best.z, label: 'wake' };
}
function armadaWakeCoachWindow() {
  const a = run.armada;
  if (!a) return false;
  if (a.loop === 1 && a.time < 16) return true;
  const boat = run.st.boats[0];
  return !!(nearestEchoWake(boat) && !run.wakeOn);
}
function salvageGuideObjective(boat) {
  let marked = null;
  let best = null;
  let bestD = 1e9;
  for (let i = 0; i < run.loot.length; i++) {
    const it = run.loot[i];
    if (!it.alive) continue;
    if (it.marked) marked = it;
    const d = Math.hypot(it.x - boat.x, it.z - boat.y);
    if (d < bestD) { bestD = d; best = it; }
  }
  if (marked) return { x: marked.x, z: marked.z, label: 'wreck' };
  if (best) return { x: best.x, z: best.z, label: best.kind || 'loot' };
  if (run.inRing && run.port) return { x: run.port.x, z: run.port.y, label: 'port' };
  return null;
}
function guideObjective() {
  if (!run) return null;
  const b = run.st.boats[0];
  if (run.heist && run.heist.layout) {
    const primary = heistGuideObjective();
    if (primary) return primary;
  }
  if (run.armada && run.armada.guns) {
    const beacon = nearestArmadaBeacon();
    if (beacon) return beacon;
    const gun = nearestArmadaGun(b);
    if (gun) return gun;
    return null;
  }
  return salvageGuideObjective(b);
}
function guideCoachText() {
  if (!run) return PLAYER_STEPS.steer;
  if (!guideSteered) return 'Drag anywhere to steer';
  if (guidePickupFlash > 0) return 'Nice! Grab the next one';
  const b = run.st.boats[0];
  const sp = Math.hypot(b.vx, b.vy);
  if (run.st && run.st.heistView && run.st.heistView.playerVeiled) {
    return 'Veiled in smoke — patrol cannons cannot lock onto you!';
  }
  if (run.shallow > 0.35 && (run.boostCd || 0) <= 0.2) return 'Tap Surge to push through the current';
  if (run.heist && run.heist.layout) {
    const h = run.heist;
    if (h.blocking) {
      if ((h.cranksTotal || 1) > 1) {
        return (h.cranksHeld || 0) + '/' + h.cranksTotal + ' cranks held — park an Echo on the other crank!';
      }
      if (h.held) return 'Hold the crank — sea-chain Gate opening!';
      return 'Park on the crank buoy to open the Gate!';
    }
    if (!h.vaultTaken) return 'Gate open! Sail in and grab the Big Prize!';
    const phase = run.st && run.st.phase;
    if (phase === 'Rising' || phase === 'High') return 'Watch the rising tide — dash back to Harbor!';
    if (run.inRing && run.hold.length) return 'Finish at the Harbor beacon!';
    return 'Sail back to Port with the treasure!';
  }
  if (run.armada) {
    const a = run.armada;
    const obj = guideObjective();
    if (obj && obj.label === 'beacon') {
      if (a.ramUnlocked && (run.wakeT || 0) > 0) {
        return 'Beacons heal gunboats — Surge ram or flank with cannons!';
      }
      if (a.ramUnlocked) {
        return 'Beacons heal gunboats — broadside or Surge ram in an Echo wake!';
      }
      return 'Beacons heal gunboats each loop — sail alongside to broadside!';
    }
    if (obj && obj.label === 'gunboat') {
      if (armadaWakeCoachWindow() && !run.wakeOn) {
        return 'Slip into a glowing Echo wake to draft and gain speed!';
      }
      if (a.ramUnlocked && run.wakeOn) return 'Sail alongside — cannons fire; Surge rams while boosted!';
      return 'Sail alongside gunboats — your cannons fire from the flanks!';
    }
    if (armadaWakeCoachWindow()) {
      if (run.wakeOn && a.ramUnlocked) return 'Wake boost active — Surge to ram beacons and gunboats!';
      if (run.wakeOn) return 'Wake boost! Keep drafting the Echo trail for speed!';
      return 'Slip into a glowing Echo wake to draft and gain speed!';
    }
    if (a.endless) return 'Sink every target before the next wave!';
    return 'Sink all gunboats and beacons to clear the sector!';
  }
  if (run.inRing && run.hold.length) return 'Head to the finish beacon at Port';
  const obj = guideObjective();
  if (obj && obj.label === 'wreck') return 'Optional: glowing wreck (2× gold)';
  if (obj) return 'Optional bonus salvage under the tides';
  if (sp < 0.5) return 'Drag to pick up speed';
  return 'Follow the guide arrow';
}
function modeTipsQuickRef() {
  if (gameMode === 'heist') {
    const total = (run && run.heist && run.heist.cranksTotal) || 1;
    const gateTip = total > 1
      ? 'Twin Cranks: hold all ' + total + ' crank buoys at once using Echoes to drop the Gate.'
      : 'Gate: park on the crank buoy (or leave an Echo there) to open the sea-chain.';
    return [
      gateTip,
      'Echo Wakes & Smoke: draft golden Echo trails for +35% speed; tap Smoke (E) to blind gunboats.',
      'Big Prize: sail through the open Gate to the vault chest north, then return to Port.',
    ];
  }
  if (gameMode === 'armada' || gameMode === 'endless') {
    return [
      'Wakes: cross a fresh golden Echo trail within ~1.5 hull lengths for +35% speed.',
      'Smoke Screen (E): drop a stealth cloud that blinds patrol cannons — Echoes replay it too.',
      'Beacons & Cannons: broadside from flanks or Surge ram (in a wake) to clear the sector.',
    ];
  }
  return PLAYER_STEPS_SHORT.slice();
}
function paintGuideArrow() {
  const arrow = $('guideArrow');
  if (!arrow) return;
  if (!guideOn || !activePlay() || modalOpen()) {
    arrow.hidden = true;
    return;
  }
  const obj = guideObjective();
  if (!obj) { arrow.hidden = true; return; }
  const b = run.st.boats[0];
  const p0 = view.projectPoint(b.x, run.st.L + 0.8, b.y);
  const p1 = view.projectPoint(obj.x, run.st.L + 0.5, obj.z);
  if (!p0 || !p1 || p0.behind || p1.behind) { arrow.hidden = true; return; }
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy);
  if (len < 28) { arrow.hidden = true; return; }
  const ang = Math.atan2(dy, dx);
  const midLen = Math.min(len * 0.42, 72);
  const cx = p0.x + Math.cos(ang) * midLen;
  const cy = p0.y + Math.sin(ang) * midLen;
  arrow.hidden = false;
  arrow.style.left = cx + 'px';
  arrow.style.top = cy + 'px';
  arrow.style.transform = 'translate(-50%, -50%) rotate(' + ang.toFixed(3) + 'rad)';
}
function popHudOnPickup() {
  const pill = $('goldPill');
  const hold = $('holdPill');
  if (pill) {
    pill.classList.remove('hud-pop');
    void pill.offsetWidth;
    pill.classList.add('hud-pop');
  }
  if (hold) {
    hold.classList.remove('hud-pop');
    void hold.offsetWidth;
    hold.classList.add('hud-pop');
  }
}
function spawnPickupFloater(worldX, worldZ, text, tone) {
  const y = run.st.L + 0.65;
  const p = view.projectPoint(worldX, y, worldZ);
  if (!p || p.behind) return;
  const layer = $('fx');
  if (!layer) return;
  const el = document.createElement('span');
  el.className = 'floater pickup-floater' + (tone ? ' ' + tone : '');
  el.textContent = text;
  el.style.left = p.x + 'px';
  el.style.top = p.y + 'px';
  layer.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1100);
  const ring = document.createElement('span');
  ring.className = 'pickup-ring';
  ring.style.left = p.x + 'px';
  ring.style.top = p.y + 'px';
  layer.appendChild(ring);
  ring.addEventListener('animationend', () => ring.remove());
}
function onPickupFeedback(ev) {
  const x = ev.x != null ? ev.x : (run.st.boats[0] && run.st.boats[0].x);
  const z = ev.z != null ? ev.z : (run.st.boats[0] && run.st.boats[0].y);
  if (x == null || z == null) return;
  view.pickupBurst(x, z, run.st.L + 0.12);
  popHudOnPickup();
  const chain = ev.chain || 1;
  let label = '+' + (ev.value | 0);
  let tone = '';
  if (chain > 2.4) { label = 'x' + chain.toFixed(1) + '!'; tone = 'combo'; }
  else if (chain > 1.35) { label = 'x' + chain.toFixed(1) + '!'; tone = 'combo'; }
  else if (ev.kind === 'surge') { label = 'SURGE READY!'; tone = 'surge'; }
  spawnPickupFloater(x, z, label, tone);
  const now = performance.now();
  if (now - lastPickupFxAt < 2200) {
    pickupComboT = 2.4;
    pickupComboStep = Math.min(8, pickupComboStep + 1);
  } else {
    pickupComboStep = 1;
    pickupComboT = 2.4;
  }
  lastPickupFxAt = now;
  audio.pickupCombo(pickupComboStep);
  guidePickupFlash = 2.8;
}
function tipsStorageKey() {
  if (gauntletActive) return 'gauntlet';
  if (gameMode === 'heist') {
    const n = currentHeistLevel();
    return n === 1 ? 'heist' : 'heist' + n;
  }
  if (gameMode === 'endless') return 'endless';
  if (gameMode === 'armada') return 'armada' + currentArmadaLevel();
  return '';
}
function levelTipsData() {
  const lv = level();
  if (!lv) return null;
  if (gameMode === 'heist' && lv.heist && lv.heist.tips) return lv.heist.tips;
  if (gameMode === 'endless' && lv.tips) return lv.tips;
  if (lv.armada && lv.armada.tips) return lv.armada.tips;
  return lv.tips || null;
}
function activePlay() {
  if (!run || victoryOpen || cardOpen) return false;
  const menu = $('modeMenu');
  if (menu && !menu.hidden) return false;
  return true;
}
function clearPauseInput() {
  Object.keys(keys).forEach((k) => { keys[k] = false; });
  stick.on = false;
  const joy = $('joy');
  if (joy) joy.classList.remove('on');
  surgeHeld = false;
  surgePulse = false;
}
function paintPauseMuteRow() {
  const btn = $('pauseMute');
  if (!btn) return;
  const muted = !!audio.muted;
  btn.textContent = muted ? 'Off' : 'On';
  btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
}
function pauseKickerText() {
  if (gauntletActive) return 'SPEEDRUN GAUNTLET · STAGE ' + (gauntletStage + 1) + '/' + GAUNTLET_STAGES.length;
  if (gameMode === 'heist') return 'HEIST ' + currentHeistLevel() + ' · ' + (HEIST_NAMES[currentHeistLevel()] || 'Harbor Vault').toUpperCase();
  if (gameMode === 'endless') {
    const w = (run && run.armada && run.armada.wave) || 1;
    return 'ENDLESS · WAVE ' + w;
  }
  return 'ECHO ARMADA · LEVEL ' + currentArmadaLevel();
}
function tipsKickerText() {
  if (gauntletActive) return 'SPEEDRUN GAUNTLET · HOW TO PLAY';
  if (gameMode === 'heist') return 'HEIST ' + currentHeistLevel() + ' · HOW TO PLAY';
  if (gameMode === 'endless') return 'ENDLESS · HOW TO PLAY';
  return 'ECHO ARMADA · HOW TO PLAY';
}
function tipsTitleText() {
  const lv = level();
  if (gauntletActive) return 'Stage ' + (gauntletStage + 1) + '/' + GAUNTLET_STAGES.length + ' · ' + (lv.title || lv.name);
  if (gameMode === 'endless') return 'Endless Reef';
  if (gameMode === 'heist') return 'H' + currentHeistLevel() + ' · ' + (HEIST_NAMES[currentHeistLevel()] || lv.title || lv.name);
  return 'Level ' + currentArmadaLevel() + ' · ' + (lv.title || lv.name);
}
function paintPauseCard() {
  const kick = $('pauseKicker');
  if (kick) kick.textContent = pauseKickerText();
  const sub = $('pauseSub');
  if (sub) sub.textContent = bayTitle();
  const stuck = run && run.groundedT > 0.75 && !run.inRing;
  const tow = $('pauseTow');
  if (tow) tow.hidden = !stuck;
  paintPauseMuteRow();
}
function paintTipsCard() {
  const k = $('tipsKicker');
  if (k) k.textContent = tipsKickerText();
  const title = $('tipsTitle');
  if (title) title.textContent = tipsTitleText();
  const data = levelTipsData();
  const goal = $('tipsGoal');
  if (goal) {
    if (gauntletActive) {
      goal.textContent = 'Clear all 3 Armada bays back-to-back as fast as possible — timer runs across stages!';
    } else if (gameMode === 'heist') {
      const total = (run && run.heist && run.heist.cranksTotal) || 1;
      goal.textContent = total > 1
        ? 'Hold all ' + total + ' cranks at once with Echoes to open the Gate, grab the vault chest, and sail home.'
        : 'Open the Gate, grab the Big Prize in the vault, sail home to Port.';
    } else if (gameMode === 'armada' || gameMode === 'endless') {
      goal.textContent = 'Clear gunboats and beacons each loop; ride Echo wakes, drop Smoke, and use Surge.';
    } else {
      goal.textContent = PLAYER_STEPS.boost;
    }
  }
  const mechs = $('tipsMechs');
  if (mechs) {
    mechs.innerHTML = '';
    const pills = data && data.mechanics && data.mechanics.length
      ? data.mechanics
      : ['Steer', 'Collect', 'Surge'];
    pills.forEach((txt, i) => {
      const p = document.createElement('span');
      p.className = 'tipPill' + (i === 1 ? ' mint' : i === 2 ? ' cream' : '');
      p.textContent = txt;
      mechs.appendChild(p);
    });
  }
  const ctrl = $('tipsControls');
  if (ctrl) {
    ctrl.textContent = (data && data.controls)
      || 'Phone: drag to steer · Tap Surge & Smoke · Guide ON shows live tips';
  }
  const listEl = $('tipsList');
  if (listEl) {
    listEl.innerHTML = '';
    const lines = modeTipsQuickRef();
    lines.forEach((line, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="tipNum">' + (i + 1) + '</span><span></span>';
      li.lastElementChild.textContent = line;
      listEl.appendChild(li);
    });
  }
}
function openUserPause() {
  if (victoryOpen || cardOpen) return;
  if (!run) return;
  userPaused = true;
  pauseView = 'pause';
  tipsFromPause = false;
  briefOpen = false;
  clearPauseInput();
  if (audio.suspend) audio.suspend();
  paintPauseCard();
  const ov = $('pauseOverlay');
  const tips = $('tipsOverlay');
  if (ov) ov.hidden = false;
  if (tips) tips.hidden = true;
  const top = $('top');
  if (top) top.classList.add('dimmed');
  placeNotices();
}
function openTipsBrief() {
  if (!run) return;
  userPaused = true;
  briefOpen = true;
  pauseView = 'brief';
  tipsFromPause = false;
  clearPauseInput();
  if (audio.suspend) audio.suspend();
  paintTipsCard();
  const ov = $('pauseOverlay');
  const tips = $('tipsOverlay');
  if (ov) ov.hidden = true;
  if (tips) tips.hidden = false;
  const primary = $('tipsPrimary');
  const secondary = $('tipsSecondary');
  if (primary) primary.textContent = 'Sail!';
  if (secondary) {
    secondary.hidden = false;
    secondary.textContent = 'Back to Menu';
  }
  const top = $('top');
  if (top) top.classList.add('dimmed');
  placeNotices();
}
function openTipsFromPause() {
  tipsFromPause = true;
  pauseView = 'tips';
  paintTipsCard();
  const ov = $('pauseOverlay');
  const tips = $('tipsOverlay');
  if (ov) ov.hidden = true;
  if (tips) tips.hidden = false;
  const primary = $('tipsPrimary');
  const secondary = $('tipsSecondary');
  if (primary) primary.textContent = 'Back';
  if (secondary) secondary.hidden = true;
}
function closeTipsToPause() {
  pauseView = 'pause';
  paintPauseCard();
  $('tipsOverlay').hidden = true;
  $('pauseOverlay').hidden = false;
}
function resumePlay() {
  userPaused = false;
  briefOpen = false;
  tipsFromPause = false;
  pauseView = 'none';
  const ov = $('pauseOverlay');
  const tips = $('tipsOverlay');
  if (ov) ov.hidden = true;
  if (tips) tips.hidden = true;
  const top = $('top');
  if (top) top.classList.remove('dimmed');
  last = performance.now();
  if (audio.resumeCtx) audio.resumeCtx();
  placeNotices();
}
function maybeOpenLevelBrief() {
  if (skipInstantBrief) return;
  const key = tipsStorageKey();
  if (!key || hasSeenTips(key)) return;
  openTipsBrief();
}
function metaMods() {
  return window.TKMeta ? TKMeta.modifiers(TKMeta.load()) : null;
}
function syncRunMeta() {
  if (!run) return;
  const mods = metaMods();
  run.metaMods = mods;
  run.metaSpeedMult = mods && mods.speedMult > 0 ? mods.speedMult : 1;
  if (window.TKSail && TKSail.applyEngine) TKSail.applyEngine(run);
  if (run.armada && window.TKArmada && TKArmada.applyRunMeta) TKArmada.applyRunMeta(run);
  if (run.heist && window.TKLoop) {
    // loop attach handles meta on combat reset; re-apply after upgrades mid-menu
    if (run.heist.playerMax) {
      const max = (mods ? 100 + (mods.hullBonus | 0) : 100);
      run.heist.playerMax = max;
      if (run.heist.playerHp > max) run.heist.playerHp = max;
    }
  }
}
function campaignMissionCleared(m) {
  if (!m) return false;
  if (m.mode === 'armada') {
    const p = loadArmadaProgress()[String(m.level)];
    return !!(p && p.cleared);
  }
  const h = loadHeistProgress()[String(m.level)];
  return !!(h && h.star);
}
function nextUnclearedCampaign() {
  for (let i = 0; i < CAMPAIGN.length; i++) {
    if (!campaignMissionCleared(CAMPAIGN[i])) return CAMPAIGN[i];
  }
  return CAMPAIGN[0];
}
function campaignMissionAfter(m) {
  if (!m) return null;
  for (let i = 0; i < CAMPAIGN.length; i++) {
    if (CAMPAIGN[i].mode === m.mode && CAMPAIGN[i].level === m.level) {
      return i + 1 < CAMPAIGN.length ? CAMPAIGN[i + 1] : null;
    }
  }
  return null;
}
function currentCampaignMission() {
  if (gauntletActive || dailyReefActive || gameMode === 'endless') return null;
  if (gameMode === 'armada') return { mode: 'armada', level: currentArmadaLevel() };
  if (gameMode === 'heist') return { mode: 'heist', level: currentHeistLevel() };
  return null;
}
function configureCampaignNextButton() {
  const nextA = $('nextLevel');
  if (!nextA) return;
  const cur = currentCampaignMission();
  const nxt = campaignMissionAfter(cur);
  if (!nxt) {
    nextA.hidden = true;
    return;
  }
  nextA.hidden = false;
  delete nextA.dataset.gauntletNext;
  delete nextA.dataset.gauntletMenu;
  if (nxt.mode === 'armada') {
    nextA.textContent = 'Next Mission: ' + (ARMADA_NAMES[nxt.level] || ('Level ' + nxt.level));
    nextA.dataset.level = String(nxt.level);
    delete nextA.dataset.heistLevel;
  } else {
    nextA.textContent = 'Next Mission: ' + (HEIST_NAMES[nxt.level] || ('Heist ' + nxt.level));
    nextA.dataset.heistLevel = String(nxt.level);
    delete nextA.dataset.level;
  }
}
function paintSalvageUi() {
  const store = window.TKMeta ? TKMeta.load() : { coins: 0 };
  const coins = store.coins | 0;
  const titleEl = $('salvageCoins');
  if (titleEl) titleEl.textContent = coins.toLocaleString();
  const dockEl = $('drydockCoins');
  if (dockEl) dockEl.textContent = 'Salvage: ' + coins.toLocaleString() + ' coins';
}
function paintDailyReefMeta() {
  const el = $('dailyReefMeta');
  if (!el || !window.TKMeta) return;
  const day = TKMeta.utcDayKey();
  const data = TKMeta.loadDaily();
  const streak = (data.streak | 0) || 0;
  const best = data.day === day ? (data.bestScore | 0) : 0;
  const wave = data.day === day ? (data.bestWave | 0) : 0;
  el.textContent = 'UTC ' + day + ' · Streak ' + streak + ' day' + (streak === 1 ? '' : 's')
    + (best > 0 ? (' · Best today ' + best.toLocaleString() + ' (wave ' + wave + ')') : '');
}
function paintDrydock() {
  if (!window.TKMeta) return;
  paintSalvageUi();
  const host = $('drydockUps');
  if (!host) return;
  host.innerHTML = '';
  const ups = TKMeta.upgradeView();
  for (let i = 0; i < ups.length; i++) {
    const v = ups[i];
    const row = document.createElement('div');
    row.className = 'dryUp';
    const nm = document.createElement('p');
    nm.className = 'nm';
    nm.textContent = v.name;
    const ds = document.createElement('p');
    ds.className = 'ds';
    ds.textContent = v.desc;
    const tier = document.createElement('p');
    tier.className = 'tier';
    tier.textContent = v.maxed ? 'Tier 3 · Max' : ('Tier ' + v.tier + '/3');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = v.maxed ? 'Max' : (v.cost + ' ◈');
    btn.disabled = !v.afford;
    btn.dataset.id = v.id;
    btn.addEventListener('click', () => onDrydockBuy(v.id));
    row.appendChild(nm);
    row.appendChild(tier);
    row.appendChild(ds);
    row.appendChild(btn);
    host.appendChild(row);
  }
}
function onDrydockBuy(id) {
  if (!window.TKMeta) return;
  const res = TKMeta.buyUpgrade(id);
  if (!res.ok) { audio.tap(); return; }
  audio.buy();
  paintDrydock();
  syncRunMeta();
  showToast('Drydock upgrade installed', 1.4);
}
function openMissionDrawer() {
  missionDrawerOpen = true;
  $('missionDrawer').hidden = false;
  refreshModeMenuLabels();
  paintDailyReefMeta();
}
function closeMissionDrawer() {
  missionDrawerOpen = false;
  $('missionDrawer').hidden = true;
}
function openDrydockDrawer() {
  drydockDrawerOpen = true;
  $('drydockDrawer').hidden = false;
  paintDrydock();
}
function closeDrydockDrawer() {
  drydockDrawerOpen = false;
  $('drydockDrawer').hidden = true;
}
function cgGameplay(active) {
  if (!window.TKCrazyGames) return;
  if (active) TKCrazyGames.gameplayStart();
  else TKCrazyGames.gameplayStop();
}
function awardVictoryCoins(info) {
  if (!window.TKMeta) return 0;
  const store = TKMeta.load();
  const key = info && info.key ? info.key : '';
  const first = key && !store.cleared[key];
  const amount = TKMeta.missionCoinAward(info.kind, info.star, first);
  if (first && key) {
    store.cleared[key] = 1;
    TKMeta.save(store);
  }
  TKMeta.addCoins(amount, store);
  lastVictoryCoins = amount;
  paintSalvageUi();
  return amount;
}
function showVictoryCoinsLine() {
  const el = $('victoryCoins');
  if (!el) return;
  if (lastVictoryCoins > 0) {
    el.hidden = false;
    el.textContent = '+' + lastVictoryCoins + ' Salvage Coins';
  } else {
    el.hidden = true;
  }
}
function loadEndlessBestScore() {
  try {
    const raw = localStorage.getItem(ENDLESS_BEST_KEY);
    if (raw) return (JSON.parse(raw).score | 0) || 0;
  } catch (e) {}
  return 0;
}
function loadArmadaProgress() {
  try {
    const raw = localStorage.getItem(ARMADA_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}
function recordArmadaClear(lvNum, loops) {
  const n = normalizeArmadaLevel(lvNum);
  const store = loadArmadaProgress();
  const key = String(n);
  const prev = store[key] && typeof store[key] === 'object' ? store[key] : {};
  const bestLoops = prev.bestLoops > 0 ? Math.min(prev.bestLoops, loops | 0) : (loops | 0);
  store[key] = { cleared: true, bestLoops: Math.max(1, bestLoops || 1) };
  try { localStorage.setItem(ARMADA_PROGRESS_KEY, JSON.stringify(store)); } catch (e) {}
}
const STAR_RANK = { bronze: 1, silver: 2, gold: 3 };
function loadHeistBest() {
  try {
    const raw = localStorage.getItem(HEIST_BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (e) {
    return null;
  }
}
function loadHeistProgress() {
  let store = {};
  try {
    const raw = localStorage.getItem(HEIST_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') store = parsed;
  } catch (e) {}
  if (!store['1']) {
    const legacy = loadHeistBest();
    if (legacy && legacy.star) store['1'] = { star: legacy.star, tides: legacy.tides || 1 };
  }
  return store;
}
function recordHeistClear(star, tides, lvNum) {
  const n = normalizeHeistLevel(lvNum == null ? currentHeistLevel() : lvNum);
  const store = loadHeistProgress();
  const key = String(n);
  const prev = store[key] && typeof store[key] === 'object' ? store[key] : null;
  const prevRank = prev && prev.star ? (STAR_RANK[prev.star] || 0) : 0;
  const nextRank = STAR_RANK[star] || 0;
  const bestStar = nextRank >= prevRank ? (star || 'bronze') : prev.star;
  const bestTides = prev && prev.tides > 0 ? Math.min(prev.tides, tides | 0) : (tides | 0);
  const rec = { star: bestStar, tides: Math.max(1, bestTides || 1) };
  store[key] = rec;
  try {
    localStorage.setItem(HEIST_PROGRESS_KEY, JSON.stringify(store));
    if (n === 1) localStorage.setItem(HEIST_BEST_KEY, JSON.stringify(rec));
  } catch (e) {}
}
function loadGauntletBest() {
  try {
    const raw = localStorage.getItem(GAUNTLET_BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && parsed.time > 0 ? parsed : null;
  } catch (e) {
    return null;
  }
}
function recordGauntletClear(timeSec, loops) {
  const t = Math.max(0.1, Number(timeSec) || 0);
  const prev = loadGauntletBest();
  const isNewBest = !prev || t < prev.time;
  const best = isNewBest ? { time: +t.toFixed(2), loops: Math.max(1, loops | 0) } : prev;
  try { localStorage.setItem(GAUNTLET_BEST_KEY, JSON.stringify(best)); } catch (e) {}
  return { best: best, newBest: isNewBest };
}
function setModeButtonLabel(btn, title, sub, badge) {
  if (!btn) return;
  btn.innerHTML = '';
  const top = document.createElement('span');
  top.className = 'modeBtnTitle';
  top.textContent = title;
  btn.appendChild(top);
  if (sub || badge) {
    const meta = document.createElement('span');
    meta.className = 'modeBtnMeta';
    meta.textContent = badge ? (sub ? sub + ' · ' + badge : badge) : sub;
    btn.appendChild(meta);
  }
  btn.classList.toggle('cleared', !!badge);
}
function refreshModeMenuLabels() {
  paintSalvageUi();
  paintDailyReefMeta();
  const heistProg = loadHeistProgress();
  const heistIds = [
    [1, 'heistMode', 'Sea-Chain'],
    [2, 'heistL2ModeBtn', 'Twin Cranks'],
    [3, 'heistL3ModeBtn', 'Tidal Wall'],
    [4, 'heistL4ModeBtn', 'Beacon + 2 Cranks']
  ];
  for (let i = 0; i < heistIds.length; i++) {
    const lvNum = heistIds[i][0];
    const btn = $(heistIds[i][1]);
    if (!btn) continue;
    const rec = heistProg[String(lvNum)];
    const hBadge = rec && rec.star ? ('★ ' + starName(rec.star).replace(' Star', '')) : '';
    const name = HEIST_NAMES[lvNum] || ('Heist ' + lvNum);
    setModeButtonLabel(btn, 'H' + lvNum + ' · ' + name, hBadge ? '' : heistIds[i][2], hBadge);
    btn.setAttribute('aria-label', 'Heist ' + lvNum + ': ' + name + (hBadge ? ' (' + hBadge + ')' : ''));
  }
  const progress = loadArmadaProgress();
  const armadaIds = [
    [1, 'armadaMode'],
    [2, 'armadaL2ModeBtn'],
    [3, 'armadaL3ModeBtn'],
    [4, 'armadaL4ModeBtn'],
    [5, 'armadaL5ModeBtn'],
    [6, 'armadaL6ModeBtn'],
    [7, 'armadaL7ModeBtn'],
    [8, 'armadaL8ModeBtn']
  ];
  for (let i = 0; i < armadaIds.length; i++) {
    const lvNum = armadaIds[i][0];
    const btn = $(armadaIds[i][1]);
    if (!btn) continue;
    const rec = progress[String(lvNum)];
    const badge = rec && rec.cleared ? ('★ ' + (rec.bestLoops || 1) + 'L') : '';
    const name = ARMADA_NAMES[lvNum] || ('Level ' + lvNum);
    setModeButtonLabel(btn, 'L' + lvNum + ' · ' + name, '', badge);
    btn.setAttribute('aria-label', 'Armada Level ' + lvNum + ': ' + name + (badge ? ' (' + badge + ')' : ''));
  }
  refreshEndlessModeLabel();
  const gBtn = $('gauntletModeBtn');
  if (gBtn) {
    const gBest = loadGauntletBest();
    const gBadge = gBest ? ('★ ' + fmtSplit(gBest.time)) : '';
    setModeButtonLabel(gBtn, 'Speedrun Gauntlet', gBadge ? '' : '3-Bay Rush', gBadge);
    gBtn.setAttribute('aria-label', 'Speedrun Gauntlet' + (gBadge ? ' (Best ' + fmtSplit(gBest.time) + ')' : ''));
  }
  const dBtn = $('dailyReefModeBtn');
  if (dBtn && window.TKMeta) {
    const day = TKMeta.utcDayKey();
    const data = TKMeta.loadDaily();
    const badge = data.day === day && (data.bestScore | 0) > 0 ? ('★ ' + (data.bestScore | 0).toLocaleString()) : '';
    setModeButtonLabel(dBtn, 'Daily Reef', badge ? '' : 'UTC seed', badge);
  }
}
function refreshEndlessModeLabel() {
  const btn = $('endlessModeBtn');
  if (!btn) return;
  const best = loadEndlessBestScore();
  setModeButtonLabel(btn, 'Endless Reef', best > 0 ? '' : 'Survival Waves', best > 0 ? ('★ ' + best.toLocaleString()) : '');
  btn.setAttribute('aria-label', best > 0 ? ('Endless Reef, best score ' + best.toLocaleString()) : 'Endless Reef');
}
function backToMenuFromPause() {
  gauntletActive = false;
  dailyReefActive = false;
  resumePlay();
  paused = true;
  closeVictory();
  closeCard();
  closeMissionDrawer();
  closeDrydockDrawer();
  showModeMenu();
  refreshModeMenuLabels();
  cgGameplay(false);
}
function onPauseRestart() {
  audio.tap();
  if (gauntletActive) {
    resumePlay();
    startGauntletMode();
    return;
  }
  const mode = gameMode;
  if (mode === 'endless') {
    resumePlay();
    startEndlessMode();
    return;
  } else if (run && run.armada && window.TKArmada) {
    TKArmada.reset(run);
    drainNow();
    refreshView();
  } else if (run && run.heist && window.TKLoop) {
    TKLoop.reset(run);
    drainNow();
    refreshView();
  }
  resumePlay();
  setPlayChrome(true);
}
function onTipsSail() {
  markSeenTips(tipsStorageKey());
  resumePlay();
}
function onTipsBriefMenu() {
  resumePlay();
  backToMenuFromPause();
}
function onPauseTow() {
  if (!run) return;
  handleEvents(Sail.tow(run));
  resumePlay();
}
const ARRIVAL_TOAST = { 'Flankers closing in': 1, 'Far gunboats incoming': 1 };
const PRIORITY_TOAST = {
  'Causeway open!': 1,
  'Causeway closing': 1,
  'Sluices open!': 1,
  'Sluices closing': 1,
  'Sandbar open!': 1,
  'Sandbar closing': 1,
  'Armor cracked!': 1
};
const HEAL_TOAST = 'Beacon healed gunboats';
function toastPriority(text) {
  return !!(PRIORITY_TOAST[text] || ARRIVAL_TOAST[text] || /^Wave \d+!$/.test(text));
}
function clearQueuedToasts(includeHeal) {
  const drop = (text) => !!(ARRIVAL_TOAST[text] || (includeHeal && text === HEAL_TOAST));
  const next = [];
  for (let i = 0; i < toastQueue.length; i++) {
    if (!drop(toastQueue[i].text)) next.push(toastQueue[i]);
  }
  toastQueue = next;
  const lane = $('toastLane');
  if (lane) {
    const lines = lane.querySelectorAll('.toast-line');
    for (let i = 0; i < lines.length; i++) {
      const el = lines[i];
      if (!drop((el.textContent || '').trim())) continue;
      if (el.id === 'toast') {
        el.textContent = '';
        el.hidden = true;
      } else {
        el.remove();
      }
    }
  }
  toastSig = '';
}
function clearArrivalToasts() { clearQueuedToasts(false); }
function clearToasts() {
  toastQueue = [];
  toastSig = '';
  const lane = $('toastLane');
  if (!lane) return;
  const extras = lane.querySelectorAll('.toast-extra');
  for (let i = 0; i < extras.length; i++) extras[i].remove();
  const primary = $('toast');
  if (!primary) return;
  primary.textContent = '';
  primary.hidden = true;
}
function showToast(text, seconds) {
  if (text === HEAL_TOAST) clearQueuedToasts(true);
  else if (ARRIVAL_TOAST[text]) clearArrivalToasts();
  const req = seconds == null ? 1.6 : seconds;
  const life = toastPriority(text) ? Math.max(2.4, req) : Math.min(1.7, req);
  if (toastPriority(text)) {
    const keep = [];
    for (let i = 0; i < toastQueue.length; i++) {
      if (!toastPriority(toastQueue[i].text)) keep.push(toastQueue[i]);
    }
    toastQueue = keep;
  }
  toastQueue.push({ text: text, t: life });
  if (toastPriority(text) && toastQueue.length > 1) {
    const last = toastQueue.pop();
    const ordered = [];
    const rest = [];
    for (let i = 0; i < toastQueue.length; i++) {
      if (toastPriority(toastQueue[i].text)) ordered.push(toastQueue[i]);
      else rest.push(toastQueue[i]);
    }
    toastQueue = rest.concat(ordered).concat([last]);
  }
  if (toastQueue.length > 2) toastQueue.shift();
  toastSig = '';
  paintToasts();
  placeNotices();
}
function paintToasts() {
  const lane = $('toastLane');
  const primary = $('toast');
  if (!lane || !primary) return;
  const hold = overlaysUp();
  const newest = !hold && toastQueue.length ? toastQueue[toastQueue.length - 1].text : '';
  const older = !hold && toastQueue.length > 1 ? toastQueue[0].text : '';
  const sig = (hold ? 'hold:' : '') + older + '\n' + newest;
  if (sig === toastSig) return;
  toastSig = sig;
  const extras = lane.querySelectorAll('.toast-extra');
  for (let i = 0; i < extras.length; i++) extras[i].remove();
  if (!newest) {
    primary.hidden = true;
    primary.textContent = '';
    return;
  }
  if (older) {
    const prev = document.createElement('p');
    prev.className = 'toast-line toast-extra';
    prev.textContent = older;
    lane.insertBefore(prev, primary);
  }
  primary.hidden = false;
  primary.textContent = newest;
  primary.style.animation = 'none';
  void primary.offsetWidth;
  primary.style.animation = '';
  placeNotices();
}
function tickToasts(dt) {
  if (!overlaysUp()) {
    const step = dt || 0;
    for (let i = 0; i < toastQueue.length; i++) toastQueue[i].t -= step;
    const live = [];
    for (let i = 0; i < toastQueue.length; i++) if (toastQueue[i].t > 0) live.push(toastQueue[i]);
    toastQueue = live;
  }
  paintToasts();
}
function placeNotices(force) {
  const banner = $('echoBanner');
  const lane = $('toastLane');
  const hold = overlaysUp();
  const hideBanner = !!(hold || echoBannerT <= 0);
  const bannerChanged = banner ? (banner.hidden !== hideBanner) : false;
  if (banner && bannerChanged) banner.hidden = hideBanner;
  if (lane && lane.hidden !== !!hold) lane.hidden = !!hold;
  if (hold) {
    paintToasts();
    return;
  }
  if (!force && !hudLayoutDirty && !bannerChanged && lane && lane.style.top) return;
  const top = $('top');
  let y = 8;
  if (top && !top.hidden) y = measureTopBottom() + 4;
  if (banner && !banner.hidden) {
    const bTop = y + 'px';
    if (banner.style.top !== bTop) banner.style.top = bTop;
    if (force || bannerChanged || cachedBannerHeight <= 0) {
      cachedBannerHeight = Math.round(banner.getBoundingClientRect().height);
    }
    y += cachedBannerHeight + 4;
  }
  if (lane) {
    const lTop = y + 'px';
    if (lane.style.top !== lTop) lane.style.top = lTop;
  }
}

function showEchoBanner(text, seconds) {
  echoBannerT = seconds == null ? 1.2 : seconds;
  const el = $('echoBanner');
  if (!el) return;
  el.textContent = text;
  el.hidden = overlaysUp();
  cachedBannerHeight = 0;
  placeNotices(true);
}
function handleEvents(events) {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'pop') {
      onPickupFeedback(ev);
      const tag = (ev.chain > 1 ? (fmtMult(ev.chain) + ' ') : '') + '+' + ev.value + 'g';
      showToast(tag, 1.2);
      persist();
    } else if (ev.type === 'bank') {
      audio.coins(ev.amount);
      const prev = $('toast').hidden ? '' : $('toast').textContent;
      const line = '+' + ev.amount + 'g';
      showToast(prev.indexOf('Jettisoned') === 0 ? (prev + ' · ' + line) : line, 1.6);
      persist();
    } else if (ev.type === 'jettison') {
      audio.scrape();
      showToast('Jettisoned ' + ev.value + 'g', 2.2);
      persist();
    } else if (ev.type === 'milestone') {
      showToast('500g. The bay is yours.', 1.7);
      audio.win();
      persist();
    } else if (ev.type === 'full') {
      showToast('Hold full', 1.6);
    } else if (ev.type === 'scrape') {
      audio.scrape();
    } else if (ev.type === 'tow') {
      persist();
    } else if (ev.type === 'tide') {
      audio.tide();
      persist();
    } else if (ev.type === 'wreckHot') {
      audio.wreckHot();
    } else if (ev.type === 'chain') {
      audio.chainUp();
      if (run && run.st && run.st.boats[0]) {
        const b = run.st.boats[0];
        spawnPickupFloater(b.x, b.y, 'x' + ev.mult.toFixed(1) + '!', 'combo');
      }
    } else if (ev.type === 'near') {
      audio.near();
    } else if (ev.type === 'cannon') {
      audio.boom();
    } else if (ev.type === 'hullHit') {
      audio.knock();
      if (ev.who === 'player') flashHurt();
    } else if (ev.type === 'playerSunk') {
      audio.splash();
      showToast('Sunk! Redoing tide', 1.7);
    } else if (ev.type === 'sink') {
      audio.boom();
      showToast(String(ev.who || '').startsWith('gun') ? 'Gunboat sunk' : 'Echo halted', 1.6);
    } else if (ev.type === 'treasure') {
      onPickupFeedback({ value: ev.value || 100, chain: run.chain || 1, x: ev.x, z: ev.z, kind: 'treasure' });
      showToast('Vault treasure', 1.2);
    } else if (ev.type === 'victory') {
      openVictory(ev);
    } else if (ev.type === 'waveClear') {
      const wtext = 'Wave ' + ev.wave + '!';
      showToast(wtext, 1.6);
      showEchoBanner('Wave ' + ev.wave, 1.6);
      audio.win();
    } else if (ev.type === 'endlessOver') {
      userPaused = false;
      briefOpen = false;
      pauseView = 'none';
      $('pauseOverlay').hidden = true;
      $('tipsOverlay').hidden = true;
      openEndlessOver(ev);
    } else if (ev.type === 'armadaVictory') {
      openArmadaVictory(ev);
    } else if (ev.type === 'echoSpawn') {
      audio.echoSpawn();
      showEchoBanner('Echo ' + ev.echoes, 1.2);
    } else if (ev.type === 'waveArrival') {
      if (ev.text) showToast(ev.text, ev.pulse || 1.6);
      if (ev.band) wavePulse = { band: ev.band, until: performance.now() + (ev.pulse || 2) * 1000 };
    } else if (ev.type === 'tideLock') {
      audio.tide();
    } else if (ev.type === 'lastTide') {
      showToast('Last tide', 1.6);
    } else if (ev.type === 'wakeBoost') {
      audio.whoosh();
    } else if (ev.type === 'beaconHeal') {
      showToast(ev.text || HEAL_TOAST, 1.7);
    } else if (ev.type === 'beaconSink') {
      audio.boom();
    } else if (ev.type === 'ram') {
      audio.crunch();
    } else if (ev.type === 'armorCrack') {
      audio.armorCrack();
      showToast('Armor cracked!', 1.6);
    } else if (ev.type === 'smoke') {
      if (audio.smoke) audio.smoke();
      if (ev.who === 'player') showToast('Smoke veil!', 1.3);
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

function modalOpen() {
  const pause = $('pauseOverlay');
  const tips = $('tipsOverlay');
  return !!(cardOpen || victoryOpen || userPaused || briefOpen
    || (pause && !pause.hidden) || (tips && !tips.hidden));
}
function readInput() {
  const pulse = surgePulse;
  surgePulse = false;
  if (userPaused || modalOpen()) return { throttle: 0, steer: 0, boost: false };
  if (run && run.heist && run.heist.playerDown > 0) return { throttle: 0, steer: 0, boost: false };
  if (run && run.armada && run.armada.playerDown > 0) return { throttle: 0, steer: 0, boost: false };
  const boost = !!(keys[' '] || keys['shift'] || surgeHeld || pulse);
  if (stick.on) {
    return { throttle: stick.y, steer: stick.x, boost: boost };
  }
  const throttle = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
  const steer = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  return { throttle: throttle, steer: steer, boost: boost };
}
function paintChain() {
  const el = $('chainPill');
  const mult = run.chain || 1;
  const live = run.chainT > 0 && mult > 1.001;
  if (el) el.hidden = !live;
  if (!live) return;
  $('chainMult').textContent = fmtMult(mult);
  const pips = $('chainPips').children;
  const step = run.chainStep || 0;
  for (let i = 0; i < pips.length; i++) {
    pips[i].classList.toggle('on', live && i <= step);
  }
}
function hullNums(h) {
  let max = Number(h && h.playerMax);
  let hp = Number(h && h.playerHp);
  if (!Number.isFinite(max) || max < 1) max = 100;
  if (!Number.isFinite(hp)) hp = max;
  hp = Math.max(0, Math.min(max, Math.round(hp)));
  const k = Math.min(1, hp / max);
  return { hp: hp, max: max, k: k };
}
function paintHullBar(el, fillId, readId, h) {
  const nums = hullNums(h);
  const fill = $(fillId);
  if (fill) fill.style.width = Math.round(nums.k * 100) + '%';
  const read = $(readId);
  if (read) read.textContent = String(nums.hp);
  if (el) {
    el.classList.toggle('low', nums.k < 0.35);
    el.classList.toggle('mid', nums.k >= 0.35 && nums.k < 0.6);
    el.title = 'Hull ' + nums.hp + ' / ' + nums.max;
  }
  return nums;
}
function paintHull() {
  const el = $('hullHud');
  if (!el) return;
  const h = run.heist;
  if (!h) { el.hidden = true; return; }
  el.hidden = false;
  paintHullBar(el, 'hullFill', 'hullRead', h);
}
function setCombatHudMode() {
  const arm = !!(run && run.armada);
  const aHud = $('armadaHud');
  const main = $('hudMain');
  const sub = $('hudSub');
  if (aHud) aHud.hidden = !arm || cardOpen || victoryOpen;
  if (main) main.hidden = arm;
  if (sub) sub.hidden = arm;
  syncGuideToggleRow();
}
function paintArmadaHud() {
  const a = run.armada;
  if (!a) return;
  setCombatHudMode();
  const left = Math.max(0, a.period - a.time);
  const countEl = $('armadaCount');
  if (countEl) countEl.textContent = Math.ceil(left) + 's';
  const loopEl = $('armadaLoop');
  const n = a.echoes.length;
  const endless = !!(a.endless || (a.layout && a.layout.endless));
  if (loopEl) {
    if (gauntletActive) {
      loopEl.textContent = 'S' + (gauntletStage + 1) + '/' + GAUNTLET_STAGES.length + ' · ' + fmtSplit(gauntletTime);
      loopEl.title = 'Speedrun Gauntlet · Stage ' + (gauntletStage + 1) + ' of ' + GAUNTLET_STAGES.length + ' · Loop ' + a.loop;
    } else if (endless) {
      loopEl.textContent = 'Echoes ' + n;
      loopEl.title = 'Loop ' + a.loop + ' · ' + n + (n === 1 ? ' Echo' : ' Echoes');
    } else {
      loopEl.textContent = 'Loop ' + a.loop + ' · ' + n + (n === 1 ? ' Echo' : ' Echoes');
      loopEl.title = loopEl.textContent;
    }
  }
  paintHullBar($('armadaHullHud'), 'armadaHullFill', 'armadaHullRead', a);
  const guns = a.guns || [];
  let alive = 0;
  const gunsEl = $('armadaGuns');
  const beaconList = a.beacons || [];
  if (gunsEl) {
    let text;
    if (endless) {
      const wave = a.wave || 1;
      const score = (a.score | 0).toLocaleString();
      const gunTotal = a.waveGunTotal || 0;
      const beaconTotal = a.waveBeaconTotal || 0;
      for (let i = 0; i < guns.length; i++) {
        if (guns[i].inactive || !guns[i].alive) continue;
        alive++;
      }
      let bAlive = 0;
      for (let i = 0; i < beaconList.length; i++) {
        if (beaconList[i].inactive || !beaconList[i].alive) continue;
        bAlive++;
      }
      if (alive === 0 && beaconTotal > 0 && bAlive > 0) {
        text = 'W' + wave + ' · ' + score + ' · B ' + bAlive + '/' + beaconTotal;
      } else {
        text = 'W' + wave + ' · ' + score + ' · G ' + alive + '/' + gunTotal;
      }
      gunsEl.classList.add('endless');
      gunsEl.classList.remove('tidal');
    } else {
      const total = a.gunTotal || guns.length;
      for (let i = 0; i < guns.length; i++) if (guns[i].alive) alive++;
      const beaconTotal = a.beaconTotal != null ? a.beaconTotal : beaconList.length;
      if (beaconTotal > 0) {
        let bAlive = 0;
        for (let i = 0; i < beaconList.length; i++) if (beaconList[i].alive) bAlive++;
        text = 'B ' + bAlive + '/' + beaconTotal + ' · G ' + alive + '/' + total;
      } else {
        text = 'Gunboats ' + alive + '/' + total;
      }
      const lv = level();
      if (lv && lv.armada && lv.armada.tidal) {
        text += ' · ' + (run.st.phase || 'Low');
      }
      gunsEl.classList.remove('endless');
      gunsEl.classList.toggle('tidal', !!(lv && lv.armada && lv.armada.tidal));
    }
    gunsEl.textContent = text;
  }
}
function tickCauseway() {
  const lv = level();
  const cfg = (run && run.armada && lv && lv.armada && lv.armada.tidal)
    ? lv.armada
    : ((run && run.heist && lv && lv.heist && lv.heist.tidal) ? lv.heist : null);
  const tidal = !!(cfg && run && run.st);
  if (!tidal) {
    causewayOpen = null;
    return;
  }
  const probe = cfg.tideProbe || { x: CAUSEWAY_X, z: CAUSEWAY_Z };
  const tideToast = cfg.tideToast || ['Causeway open!', 'Causeway closing'];
  const open = core.depthAt(run.st, probe.x, probe.z) > (lv.draft || 1.08);
  if (causewayOpen == null) {
    causewayOpen = open;
    return;
  }
  if (open === causewayOpen) return;
  causewayOpen = open;
  showToast(open ? tideToast[0] : tideToast[1], 2.4);
}
function paintMark() {
  const el = $('markHud');
  let wreck = null;
  for (let i = 0; i < run.loot.length; i++) {
    if (run.loot[i].marked) { wreck = run.loot[i]; break; }
  }
  if (!wreck) { el.hidden = true; return; }
  el.hidden = false;
  const b = run.st.boats[0];
  let rel = Math.atan2(wreck.x - b.x, wreck.z - b.y) - b.hd;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  $('markArrow').style.transform = 'rotate(' + rel.toFixed(3) + 'rad)';
  $('markRead').textContent = wreck.hot ? '2× HOT' : '2×';
  el.classList.toggle('hot', !!wreck.hot);
}
function paintSurge() {
  const cd = Math.max(0, run.boostCd || 0);
  const ring = $('surgeRing');
  const circ = 2 * Math.PI * 26;
  ring.style.strokeDasharray = circ.toFixed(2);
  ring.style.strokeDashoffset = (circ * (cd / 2.6)).toFixed(2);
  $('surge').classList.toggle('hot', run.boostT > 0);
}
function paintSmoke() {
  const btn = $('smoke');
  if (!btn) return;
  const combat = run && (run.heist || run.armada);
  const menu = $('modeMenu');
  const show = !!(combat && !cardOpen && !victoryOpen && !(menu && !menu.hidden));
  btn.hidden = !show;
  if (!show) return;
  const maxCd = (run.armada && window.TKArmada && TKArmada.SMOKE_CD)
    || (run.heist && window.TKLoop && TKLoop.SMOKE_CD)
    || 11.0;
  const cd = Math.max(0, combat.smokeCd || 0);
  const ring = $('smokeRing');
  if (ring) {
    const circ = 2 * Math.PI * 21;
    ring.style.strokeDasharray = circ.toFixed(2);
    ring.style.strokeDashoffset = (circ * Math.min(1, cd / maxCd)).toFixed(2);
  }
  const veiled = !!(run.st && run.st.heistView && run.st.heistView.playerVeiled);
  btn.classList.toggle('cooling', cd > 0.05);
  btn.classList.toggle('veiled', veiled);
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
  $('stuck').hidden = !stuck || cardOpen || userPaused;
  $('yard').hidden = cardOpen || victoryOpen || !!run.armada || !run.inRing;
  setCombatHudMode();
  if (run.armada) {
    paintArmadaHud();
  } else {
    paintChain();
    paintMark();
    paintHull();
  }
  tickCauseway();
  paintSurge();
  paintSmoke();
  const title = bayTitle();
  if ($('bayName').textContent !== title) $('bayName').textContent = title;
  if ($('bayTitle') && $('bayTitle').textContent !== title) $('bayTitle').textContent = title;
  if (cardOpen) {
    $('hint').hidden = true;
    paintUps();
    paintCharts();
  }
  paintLoop();
  paintMinimap();
  placeChart();
  tickToasts(dt);
  if (echoBannerT > 0) {
    echoBannerT -= dt || 0;
    if (echoBannerT <= 0) {
      const banner = $('echoBanner');
      if (banner) banner.hidden = true;
    }
  }
  if (pickupComboT > 0) pickupComboT -= dt || 0.016;
  if (guidePickupFlash > 0) guidePickupFlash -= dt || 0.016;
  if (run && (stick.on || inputThrottleActive())) guideSteered = true;
  paintGuideUi();
  placeNotices();
}
function inputThrottleActive() {
  return !!(keys['w'] || keys['arrowup'] || keys['s'] || keys['arrowdown']
    || keys['a'] || keys['arrowleft'] || keys['d'] || keys['arrowright']);
}

let chartCanvas = null;
let chartKey = '';
function landChart(info) {
  const lv = level();
  const key = (lv.name || '') + ':' + (lv.cols || 0) + ':' + (run.bay | 0);
  if (chartCanvas && chartKey === key) return chartCanvas;
  const cvs = document.createElement('canvas');
  const w = 208;
  const h = 248;
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  const pad = 14;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  ctx.fillStyle = 'rgba(14, 42, 58, 0.92)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#5aa8c4';
  ctx.fillRect(pad, pad, innerW, innerH);
  const C = lv.cols || core.C;
  const R = lv.rows || core.R;
  const high = (lv.base || 6) + (lv.Am || 1.2);
  const low = (lv.base || 6) - (lv.Am || 1.2);
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const bed = lv.bed[r * C + c];
      let col = null;
      if (bed > high + 0.35) col = '#d7e3b6';
      else if (bed > low + 0.2) col = '#e6cb8a';
      if (!col) continue;
      const x0 = (c * core.DX - info.x0) / info.w;
      const z0 = (r * core.DX - info.z0) / info.h;
      const x1 = ((c + 1) * core.DX - info.x0) / info.w;
      const z1 = ((r + 1) * core.DX - info.z0) / info.h;
      ctx.fillStyle = col;
      ctx.fillRect(
        pad + x0 * innerW,
        pad + z0 * innerH,
        Math.max(1, (x1 - x0) * innerW + 0.6),
        Math.max(1, (z1 - z0) * innerH + 0.6)
      );
    }
  }
  if (run.port) {
    const x0 = run.port.x - 22;
    const x1 = run.port.x - 15;
    const z0 = run.port.y + 3.6 - 1.2;
    const z1 = run.port.y + 3.6 + 1.2;
    const px = pad + ((x0 - info.x0) / info.w) * innerW;
    const py = pad + ((z0 - info.z0) / info.h) * innerH;
    const pw = ((x1 - x0) / info.w) * innerW;
    const ph = ((z1 - z0) / info.h) * innerH;
    ctx.fillStyle = '#8d5a34';
    ctx.fillRect(px, py, Math.max(2, pw), Math.max(2, ph));
  }
  chartCanvas = cvs;
  chartKey = key;
  return cvs;
}

function paintMinimap() {
  const cvs = $('minimap');
  if (!cvs || !run || !window.TKMesh) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width;
  const h = cvs.height;
  const info = TKMesh.water();
  const pad = 14;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(landChart(info), 0, 0);
  function pt(x, z) {
    const u = (x - info.x0) / info.w;
    const v = (z - info.z0) / info.h;
    return [pad + u * (w - pad * 2), pad + v * (h - pad * 2)];
  }
  const marks = [];
  function dot(id, x, z, color, r) {
    const p = pt(x, z);
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
    ctx.fill();
    marks.push({ id: id, u: p[0] / w, v: p[1] / h });
  }
  function diamond(id, x, z, color, s) {
    const p = pt(x, z);
    ctx.beginPath();
    ctx.moveTo(p[0], p[1] - s);
    ctx.lineTo(p[0] + s * 0.72, p[1]);
    ctx.lineTo(p[0], p[1] + s);
    ctx.lineTo(p[0] - s * 0.72, p[1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#6a3e08';
    ctx.stroke();
    marks.push({ id: id, u: p[0] / w, v: p[1] / h });
  }
  if (run.port) dot('port', run.port.x, run.port.y, '#b8ffd8', 6);
  const heist = level().heist;
  if (heist) {
    const crankList = (run.heist && run.heist.crankStates && run.heist.crankStates.length)
      ? run.heist.crankStates
      : (heist.cranks && heist.cranks.length ? heist.cranks : [heist.crank]);
    for (let i = 0; i < crankList.length; i++) {
      const c = crankList[i];
      if (!c) continue;
      dot(i === 0 ? 'crank' : ('crank' + i), c.x, c.z, c.held ? '#ffd15a' : '#8ee7ff', 5.5);
    }
    const g = heist.gate;
    const a = pt(Math.min(g.x0, g.x1), g.z);
    const b = pt(Math.max(g.x0, g.x1), g.z);
    ctx.strokeStyle = (run.heist && !run.heist.blocking) ? '#8ef0c8' : '#ffb15a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    marks.push({ id: 'gate', u: (a[0] + b[0]) / 2 / w, v: a[1] / h });
    dot('vault', heist.vault.x, heist.vault.z, '#f0d48a', 6);
  }
  const smokes = run.st && run.st.heistView && run.st.heistView.smokes;
  if (smokes && smokes.length) {
    for (let i = 0; i < smokes.length; i++) {
      const sm = smokes[i];
      const sp = pt(sm.x, sm.z);
      const sr = Math.max(6, (sm.r / info.w) * (w - pad * 2));
      ctx.save();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(200, 232, 248, 0.28)';
      ctx.strokeStyle = 'rgba(218, 242, 255, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.arc(sp[0], sp[1], sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  const combat = run.heist || run.armada;
  const guns = combat && combat.guns ? combat.guns : [];
  const pulseBand = wavePulse && performance.now() < wavePulse.until ? wavePulse.band : 0;
  for (let i = 0; i < guns.length; i++) {
    if (guns[i].inactive) continue;
    dot('gun' + i, guns[i].x, guns[i].z, guns[i].alive ? '#ff6d5c' : '#9aa', 5);
    if (pulseBand && guns[i].alive && guns[i].band === pulseBand) {
      const gp = pt(guns[i].x, guns[i].z);
      const k = (performance.now() % 700) / 700;
      ctx.beginPath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 90, 74,' + (0.9 - k * 0.75) + ')';
      ctx.arc(gp[0], gp[1], 6 + k * 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const lv = level();
  (lv.wrecks || []).forEach((w, i) => {
    dot('wreck' + i, (w.c + 0.5) * core.DX, (w.r + 0.5) * core.DX, '#e7d7b0', 3.4);
  });
  const beacons = run.armada && run.armada.beacons ? run.armada.beacons : [];
  for (let i = 0; i < beacons.length; i++) {
    if (beacons[i].inactive || !beacons[i].alive) continue;
    const bp = pt(beacons[i].x, beacons[i].z);
    const s = 8;
    ctx.save();
    ctx.translate(bp[0], bp[1]);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i === 0 ? '#ff4a32' : '#ffb020';
    ctx.fillRect(-s * 0.55, -s * 0.55, s * 1.1, s * 1.1);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffe2a8';
    ctx.strokeRect(-s * 0.55, -s * 0.55, s * 1.1, s * 1.1);
    ctx.restore();
    marks.push({ id: 'beacon' + i, u: bp[0] / w, v: bp[1] / h });
  }
  (lv.arches || []).forEach((a, i) => {
    dot('arch' + i, a.x, a.z, '#5c5954', 4.2);
  });
  const echoes = combat && combat.live ? combat.live : [];
  for (let i = 0; i < echoes.length; i++) {
    if (echoes[i].sunk) continue;
    diamond('echo' + i, echoes[i].x, echoes[i].z, '#ffd15a', 7);
  }
  const b = run.st.boats[0];
  const p = pt(b.x, b.y);
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(Math.atan2(Math.cos(b.hd || 0), Math.sin(b.hd || 0)));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, 4.2);
  ctx.lineTo(-5, -4.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  marks.push({ id: 'boat', u: p[0] / w, v: p[1] / h });
  cvs._marks = marks;
}

function countIslands(lv) {
  const C = lv.cols || core.C;
  const R = lv.rows || core.R;
  const tide = (lv.base || 0) + (lv.Am || 0) + 0.25;
  const n = C * R;
  const land = new Uint8Array(n);
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) land[i] = lv.bed[i] > tide ? 1 : 0;
  const q = [];
  function touch(i) {
    if (i < 0 || i >= n || seen[i] || !land[i]) return;
    seen[i] = 1;
    q.push(i);
  }
  for (let c = 0; c < C; c++) { touch(c); touch((R - 1) * C + c); }
  for (let r = 0; r < R; r++) { touch(r * C); touch(r * C + C - 1); }
  while (q.length) {
    const i = q.pop();
    const c = i % C;
    const r = (i / C) | 0;
    if (c > 0) touch(i - 1);
    if (c + 1 < C) touch(i + 1);
    if (r > 0) touch(i - C);
    if (r + 1 < R) touch(i + C);
  }
  let islands = 0;
  for (let i = 0; i < n; i++) {
    if (!land[i] || seen[i]) continue;
    islands++;
    const qq = [i];
    seen[i] = 1;
    while (qq.length) {
      const j = qq.pop();
      const c = j % C;
      const r = (j / C) | 0;
      const nb = [];
      if (c > 0) nb.push(j - 1);
      if (c + 1 < C) nb.push(j + 1);
      if (r > 0) nb.push(j - C);
      if (r + 1 < R) nb.push(j + C);
      for (let k = 0; k < nb.length; k++) {
        if (land[nb[k]] && !seen[nb[k]]) { seen[nb[k]] = 1; qq.push(nb[k]); }
      }
    }
  }
  return islands;
}

function starName(star) {
  if (star === 'gold') return 'Gold Star';
  if (star === 'silver') return 'Silver Star';
  return 'Bronze Star';
}
function paintLoop() {
  const bar = $('loopBar');
  const badge = $('loopBadge');
  const countEl = $('loopCount');
  if (!bar || !run) return;
  const h = run.heist;
  const a = run.armada;
  document.body.classList.toggle('heist', !!(h || a));
  document.body.classList.toggle('armada', !!a);
  if (!h && !a) {
    bar.hidden = true;
    if (badge) badge.hidden = true;
    if (countEl) countEl.hidden = true;
    return;
  }
  const show = !cardOpen && !victoryOpen;
  if (badge) badge.hidden = !show;
  if (countEl) countEl.hidden = !show;
  if (a) {
    bar.hidden = true;
    if (badge) badge.hidden = true;
    if (countEl) countEl.hidden = true;
    return;
  }
  bar.hidden = !show;
  if (badge && show) {
    const n = h.echoes.length;
    $('loopRead').textContent = h.tide + '/' + h.max + '·' + n;
    $('loopRead').title = n + (n === 1 ? ' echo' : ' echoes');
  }
  if (countEl) countEl.hidden = true;
  const next = $('nextTide');
  const redo = $('redoTide');
  if (next) next.disabled = !!h.won || h.tide >= h.max;
  if (redo) redo.disabled = !!h.won;
}
function disarmBay() {
  bayArm = 0;
  if (bayTimer) { clearTimeout(bayTimer); bayTimer = 0; }
  const btn = $('resetBay');
  if (!btn) return;
  btn.textContent = 'Reset';
  btn.dataset.confirm = '0';
}
function refreshView() {
  view.update(run.st, level(), time, 0.05);
  view.render();
  paintHud(0.016);
}
function drainNow() {
  const ev = run.events.splice(0, run.events.length);
  handleEvents(ev);
}
function onNextTide() {
  audio.unlock();
  audio.tap();
  if (!run || !run.heist || victoryOpen) return;
  const res = TKLoop.nextTide(run);
  drainNow();
  if (!res.ok) { showToast(res.reason === 'last' ? 'Last tide' : 'Tide locked', 1.4); return; }
  showToast('Tide ' + res.tide + ' · ' + res.echoes + (res.echoes === 1 ? ' Echo' : ' Echoes'), 1.8);
  refreshView();
}
function onRedoTide() {
  audio.unlock();
  audio.tap();
  if (!run || !run.heist || victoryOpen) return;
  const res = TKLoop.redo(run);
  drainNow();
  if (!res.ok) return;
  showToast('Redo tide ' + res.tide, 1.4);
  refreshView();
}
function onResetBay() {
  audio.unlock();
  audio.tap();
  if (!run || !run.heist) return;
  const btn = $('resetBay');
  if (!bayArm) {
    bayArm = 1;
    if (btn) {
      btn.textContent = 'Sure?';
      btn.dataset.confirm = '1';
    }
    bayTimer = window.setTimeout(disarmBay, 2800);
    return;
  }
  disarmBay();
  closeVictory();
  TKLoop.reset(run);
  drainNow();
  showToast('Bay reset', 1.2);
  refreshView();
}
function restoreVictoryButtons() {
  const again = $('again');
  const nextA = $('nextLevel');
  const card = $('victory');
  if (card) card.classList.remove('endlessOver');
  if (again) {
    again.textContent = 'Play Again';
    again.style.order = '';
  }
  if (nextA) {
    nextA.style.order = '';
    nextA.hidden = true;
    delete nextA.dataset.level;
    delete nextA.dataset.heistLevel;
    delete nextA.dataset.gauntletNext;
    delete nextA.dataset.gauntletMenu;
  }
}
function openVictory(info) {
  endlessVictory = false;
  restoreVictoryButtons();
  armadaVictory = false;
  victoryOpen = true;
  const lvNum = currentHeistLevel();
  recordHeistClear(info && info.star, info && info.tides, lvNum);
  lastVictoryCoins = 0;
  awardVictoryCoins({ kind: 'heist', star: info && info.star, key: 'heist:' + lvNum });
  showVictoryCoinsLine();
  if (window.TKCrazyGames) {
    TKCrazyGames.happytime();
    if (info && info.star === 'gold') TKCrazyGames.happytime();
  }
  cgGameplay(false);
  const card = $('victory');
  if (card) card.hidden = false;
  $('victoryKicker').textContent = 'Heist ' + lvNum + ' · ' + (HEIST_NAMES[lvNum] || bayTitle());
  $('victoryHead').textContent = 'The chain is yours';
  $('victoryTides').textContent = 'Tides Used: ' + info.tides;
  $('victoryStar').textContent = starName(info.star);
  $('victoryStar').dataset.star = info.star || '';
  $('victoryStar').hidden = false;
  configureCampaignNextButton();
  setPlayChrome(false);
  const bar = $('loopBar');
  if (bar) bar.hidden = true;
  placeNotices(true);
  audio.win();
}
function openEndlessOver(ev) {
  endlessVictory = true;
  armadaVictory = false;
  victoryOpen = true;
  lastVictoryCoins = 0;
  if (window.TKMeta && ev) {
    const sunkBonus = Math.min(120, ((ev.score | 0) / 200) | 0);
    const waveBonus = (ev.wave | 0) * 4;
    const amount = Math.max(8, sunkBonus + waveBonus);
    TKMeta.addCoins(amount);
    lastVictoryCoins = amount;
    if (dailyReefActive) TKMeta.recordDailyScore(ev.score, ev.wave);
    if (ev.newBest && window.TKCrazyGames) TKCrazyGames.happytime();
  }
  showVictoryCoinsLine();
  cgGameplay(false);
  const card = $('victory');
  if (card) {
    card.hidden = false;
    card.classList.add('endlessOver');
  }
  $('victoryKicker').textContent = 'Endless · High Score';
  $('victoryHead').textContent = 'Run over';
  const tides = $('victoryTides');
  if (tides) {
    tides.innerHTML =
      'Score: ' + (ev.score | 0).toLocaleString() + '<br>' +
      'Best: ' + (ev.bestScore | 0).toLocaleString() + '<br>' +
      'Wave reached: ' + (ev.wave | 0) + ' · Best wave: ' + (ev.bestWave | 0);
  }
  const star = $('victoryStar');
  if (star) {
    star.hidden = !ev.newBest;
    star.textContent = 'New Best!';
  }
  const again = $('again');
  if (again) {
    again.textContent = 'Play Again';
    again.style.order = '1';
  }
  const nextA = $('nextLevel');
  if (nextA) {
    nextA.hidden = false;
    nextA.textContent = 'Port';
    nextA.style.order = '2';
    nextA.removeAttribute('data-level');
  }
  setPlayChrome(false);
  const bar = $('loopBar');
  if (bar) bar.hidden = true;
  placeNotices(true);
}
function openArmadaVictory(info) {
  endlessVictory = false;
  restoreVictoryButtons();
  armadaVictory = true;
  victoryOpen = true;
  const card = $('victory');
  if (card) card.hidden = false;
  const lvNum = currentArmadaLevel();
  recordArmadaClear(lvNum, info && info.loop);
  if (!gauntletActive) {
    lastVictoryCoins = 0;
    awardVictoryCoins({ kind: 'armada', star: null, key: 'armada:' + lvNum });
    showVictoryCoinsLine();
    if (window.TKCrazyGames) TKCrazyGames.happytime();
    cgGameplay(false);
  }
  const star = $('victoryStar');
  const again = $('again');
  const nextA = $('nextLevel');
  if (gauntletActive) {
    gauntletLoops += Math.max(1, (info && info.loop) | 0);
    const stageNum = gauntletStage + 1;
    const totalStages = GAUNTLET_STAGES.length;
    if (stageNum < totalStages) {
      $('victoryKicker').textContent = 'Speedrun Gauntlet · Stage ' + stageNum + '/' + totalStages;
      $('victoryHead').textContent = ARMADA_HEADS[lvNum] || 'Stage cleared';
      $('victoryTides').textContent = 'Split: ' + fmtSplit(gauntletTime) + ' · Loops: ' + gauntletLoops;
      if (star) star.hidden = true;
      if (again) again.textContent = 'Restart Gauntlet';
      if (nextA) {
        const nextBay = GAUNTLET_STAGES[stageNum];
        nextA.hidden = false;
        nextA.textContent = 'Next Stage: ' + (ARMADA_NAMES[nextBay] || ('Level ' + nextBay));
        nextA.dataset.gauntletNext = '1';
      }
    } else {
      const rec = recordGauntletClear(gauntletTime, gauntletLoops);
      lastVictoryCoins = 0;
      if (window.TKMeta) {
        lastVictoryCoins = rec.newBest ? 85 : 55;
        TKMeta.addCoins(lastVictoryCoins);
        showVictoryCoinsLine();
      }
      if (rec.newBest && window.TKCrazyGames) TKCrazyGames.happytime();
      cgGameplay(false);
      $('victoryKicker').textContent = 'Speedrun Gauntlet · 3/3 Clear';
      $('victoryHead').textContent = 'Gauntlet Complete!';
      $('victoryTides').textContent = 'Time: ' + fmtSplit(gauntletTime) + ' · Loops: ' + gauntletLoops
        + (rec.best ? (' · Best: ' + fmtSplit(rec.best.time)) : '');
      if (star) {
        star.hidden = !rec.newBest;
        star.textContent = 'New Record!';
        star.dataset.star = 'gold';
      }
      if (again) again.textContent = 'Run Gauntlet Again';
      if (nextA) {
        nextA.hidden = false;
        nextA.textContent = 'Back to Menu';
        nextA.dataset.gauntletMenu = '1';
      }
    }
  } else {
    $('victoryKicker').textContent = 'Echo Armada · Level ' + lvNum;
    $('victoryHead').textContent = ARMADA_HEADS[lvNum] || ARMADA_HEADS[1];
    $('victoryTides').textContent = 'Loops: ' + info.loop + ' · Echoes: ' + info.echoes;
    if (star) {
      if (lvNum === 2) {
        star.hidden = false;
        star.textContent = 'Unlocked: Boost Ramming';
      } else {
        star.hidden = true;
      }
    }
    if (again) again.textContent = 'Play Again';
    configureCampaignNextButton();
  }
  setPlayChrome(false);
  const bar = $('loopBar');
  if (bar) bar.hidden = true;
  placeNotices(true);
  audio.win();
}
function closeVictory() {
  victoryOpen = false;
  armadaVictory = false;
  endlessVictory = false;
  restoreVictoryButtons();
  const card = $('victory');
  if (card) card.hidden = true;
  placeNotices(true);
}
function onPlayAgain() {
  audio.unlock();
  audio.tap();
  const wasEndless = endlessVictory;
  const wasGauntlet = gauntletActive;
  closeVictory();
  if (wasGauntlet) {
    startGauntletMode();
    return;
  }
  if (wasEndless) {
    startEndlessMode();
    return;
  }
  if (run && run.armada && window.TKArmada) {
    TKArmada.reset(run);
    const againBanner = armadaBanner(currentArmadaLevel());
    if (againBanner) showEchoBanner(againBanner, 2.2);
  } else if (run && run.heist) TKLoop.reset(run);
  disarmBay();
  setPlayChrome(true);
  refreshView();
}
function onNextLevel() {
  audio.unlock();
  audio.tap();
  const btn = $('nextLevel');
  if (btn && btn.dataset.gauntletNext === '1') {
    gauntletStage = Math.min(GAUNTLET_STAGES.length - 1, gauntletStage + 1);
    const nextBay = GAUNTLET_STAGES[gauntletStage];
    startArmadaMode(nextBay, true);
    showEchoBanner('Gauntlet ' + (gauntletStage + 1) + '/' + GAUNTLET_STAGES.length + ' · ' + (ARMADA_NAMES[nextBay] || ''), 2.4);
    return;
  }
  if (endlessVictory || (btn && btn.dataset.gauntletMenu === '1')) {
    gauntletActive = false;
    closeVictory();
    disarmBay();
    setPlayChrome(false);
    showModeMenu();
    refreshModeMenuLabels();
    return;
  }
  if (btn && btn.dataset.heistLevel) {
    startHeistMode(normalizeHeistLevel(btn.dataset.heistLevel));
    return;
  }
  const raw = btn && btn.dataset.level;
  startArmadaMode(normalizeArmadaLevel(raw));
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
  if (!activePlay()) return;
  openUserPause();
}

function onReset() {
  audio.unlock();
  audio.tap();
  const btn = $('reset');
  if (!resetArm) {
    resetArm = 1;
    btn.textContent = 'Confirm reset';
    btn.dataset.confirm = '1';
    resetTimer = window.setTimeout(disarmReset, 3200);
    return;
  }
  disarmReset();
  try { localStorage.removeItem(SAVE); } catch (e) {}
  closeCard();
  bootRun({}, gameMode || 'heist');
}

function applyModeHint(mode) {
  if (guideOn) {
    hintOn = false;
    $('hint').hidden = true;
    return;
  }
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const phone = coarse || window.innerWidth < 900;
  const steer = phone ? PLAYER_STEPS_SHORT[0] : 'WASD / arrows to steer.';
  if (mode === 'armada' || mode === 'endless') {
    $('hint').textContent = steer + ' ' + PLAYER_STEPS_SHORT[2];
    return;
  }
  $('hint').textContent = steer + ' ' + PLAYER_STEPS_SHORT[1];
}

function wireArmadaView(r) {
  if (!r) return;
  if (!r.armada) {
    r.armadaInView = null;
    r.gunMeshAudit = null;
    return;
  }
  r.armadaInView = (x, z) => view.hullInFrustum(x, z, r.st.L + 1.1);
  r.gunMeshAudit = () => view.gunMeshAudit(r.st);
}

function bootRun(saved, mode, levelNum) {
  saved = saved || {};
  gameMode = mode || 'heist';
  let lv;
  if (gameMode === 'endless') {
    lv = window.TK_ENDLESS_LEVEL || levels[0];
    armadaChart = lv;
    heistChart = null;
  } else if (gameMode === 'armada') {
    const n = levelNum == null ? currentArmadaLevel() : normalizeArmadaLevel(levelNum);
    const charts = armadaLevels();
    lv = charts[n - 1] || charts[0] || levels[0];
    armadaChart = lv;
    heistChart = null;
  } else {
    armadaChart = null;
    const charts = heistLevels();
    if (levelNum != null) {
      const n = normalizeHeistLevel(levelNum);
      lv = charts[n - 1] || charts[0] || levels[0];
      heistChart = lv;
    } else if (heistChart) {
      lv = heistChart;
    } else {
      const bay = Sail.bayIndex(saved);
      lv = levels[bay] || levels[0];
      heistChart = lv;
    }
  }
  causewayOpen = null;
  clearToasts();
  guideSteered = false;
  guidePickupFlash = 0;
  if (gameMode === 'armada' || gameMode === 'endless') {
    saved = Object.assign({}, saved);
    delete saved.tideT;
  }
  run = Sail.create(lv, core, saved);
  const mods = metaMods();
  run.metaMods = mods;
  run.metaSpeedMult = mods && mods.speedMult > 0 ? mods.speedMult : 1;
  if (dailyReefActive && gameMode === 'endless' && window.TKMeta) {
    run.dailyReef = true;
    run.dailyDayKey = TKMeta.utcDayKey();
    run.dailySeed = TKMeta.dailySeed(run.dailyDayKey);
  } else {
    run.dailyReef = false;
  }
  if (window.TKSail && TKSail.applyEngine) TKSail.applyEngine(run);
  shownGold = run.gold;
  chartSig = '';
  victoryOpen = false;
  armadaVictory = false;
  endlessVictory = false;
  restoreVictoryButtons();
  run.heist = null;
  run.armada = null;
  userPaused = false;
  briefOpen = false;
  pauseView = 'none';
  $('pauseOverlay').hidden = true;
  $('tipsOverlay').hidden = true;
  if ((gameMode === 'armada' || gameMode === 'endless') && window.TKArmada && lv.armada) {
    TKArmada.attach(run, lv);
    wireArmadaView(run);
  } else if (window.TKLoop) {
    TKLoop.attach(run, lv);
    gameMode = 'heist';
  }
  view.build(lv, run.st, gameMode);
  layout();
  view.update(run.st, level(), 0.2, 0);
  view.render();
  hintOn = !saved || !saved.earned;
  applyModeHint(gameMode);
  $('hint').hidden = !hintOn;
  closeCard();
  renderUps();
  paintHud(0.016);
}

function showModeMenu() {
  const menu = $('modeMenu');
  if (menu) menu.hidden = false;
  userPaused = false;
  briefOpen = false;
  pauseView = 'none';
  $('pauseOverlay').hidden = true;
  $('tipsOverlay').hidden = true;
  const top = $('top');
  if (top) top.classList.remove('dimmed');
  refreshModeMenuLabels();
  setPlayChrome(false);
  placeNotices(true);
  paused = true;
  if (run) view.render();
  cgGameplay(false);
}

function startHeistMode(levelNum) {
  gauntletActive = false;
  dailyReefActive = false;
  closeMissionDrawer();
  closeDrydockDrawer();
  const n = normalizeHeistLevel(levelNum == null ? 1 : levelNum);
  const menu = $('modeMenu');
  if (menu) menu.hidden = true;
  closeVictory();
  bootRun(loadSave(), 'heist', n);
  setPlayChrome(true);
  const startBanner = heistBanner(n);
  if (startBanner) showEchoBanner(startBanner, 2.2);
  maybeOpenLevelBrief();
  paused = false;
  cgGameplay(true);
}

function startArmadaMode(levelNum, keepGauntlet) {
  if (!keepGauntlet) {
    gauntletActive = false;
    dailyReefActive = false;
  }
  closeMissionDrawer();
  closeDrydockDrawer();
  const n = normalizeArmadaLevel(levelNum);
  const menu = $('modeMenu');
  if (menu) menu.hidden = true;
  closeVictory();
  bootRun(loadSave(), 'armada', n);
  setPlayChrome(true);
  if (!keepGauntlet) {
    const startBanner = armadaBanner(n);
    if (startBanner) showEchoBanner(startBanner, 2.2);
  }
  maybeOpenLevelBrief();
  paused = false;
  cgGameplay(true);
}

function startEndlessMode() {
  gauntletActive = false;
  if (!dailyReefActive) dailyReefActive = false;
  closeMissionDrawer();
  closeDrydockDrawer();
  const menu = $('modeMenu');
  if (menu) menu.hidden = true;
  closeVictory();
  bootRun(loadSave(), 'endless');
  setPlayChrome(true);
  showEchoBanner(dailyReefActive ? ('Daily Reef · ' + (window.TKMeta ? TKMeta.utcDayKey() : '')) : 'Endless Reef', 2.2);
  maybeOpenLevelBrief();
  paused = false;
  cgGameplay(true);
}

function startDailyReefMode() {
  gauntletActive = false;
  dailyReefActive = true;
  if (window.TKMeta) TKMeta.touchDailyPlay();
  startEndlessMode();
}

function onPlayCampaign() {
  audio.unlock();
  audio.tap();
  skipInstantBrief = true;
  const m = nextUnclearedCampaign();
  const menu = $('modeMenu');
  if (menu) menu.hidden = true;
  closeMissionDrawer();
  closeDrydockDrawer();
  if (m.mode === 'armada') startArmadaMode(m.level);
  else startHeistMode(m.level);
  skipInstantBrief = false;
}

function bootAttractBay() {
  bootRun(loadSave(), 'armada', 1);
  showModeMenu();
}

function startGauntletMode() {
  gauntletActive = true;
  gauntletStage = 0;
  gauntletTime = 0;
  gauntletLoops = 0;
  const firstBay = GAUNTLET_STAGES[0];
  startArmadaMode(firstBay, true);
  showEchoBanner('Gauntlet 1/' + GAUNTLET_STAGES.length + ' · ' + (ARMADA_NAMES[firstBay] || 'Harbor Shallows'), 2.4);
}

function onSmokeTrigger() {
  if (!run || victoryOpen || cardOpen || userPaused || modalOpen()) return { ok: false, reason: 'inactive' };
  audio.unlock();
  let res = { ok: false, reason: 'none' };
  if (run.armada && window.TKArmada && TKArmada.dropSmoke) {
    res = TKArmada.dropSmoke(run);
  } else if (run.heist && window.TKLoop && TKLoop.dropSmoke) {
    res = TKLoop.dropSmoke(run);
  }
  drainNow();
  if (res && res.ok) {
    refreshView();
  } else if (res && res.reason === 'cd') {
    audio.tap();
  }
  return res;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!run || victoryOpen || userPaused || paused) {
    last = now;
    return;
  }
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
    if (gauntletActive && run.armada && !run.armada.won) gauntletTime += dt;
    pending -= dt;
    time += dt;
    guard++;
  }
  const frameDt = Math.min(0.12, Math.max(0.001, raw || 0.016));
  view.update(run.st, level(), time, frameDt);
  view.render();
  handleEvents(events);
  const b = run.st.boats[0];
  audio.wash(Math.hypot(b.vx, b.vy));
  paintHud(frameDt);
}

$('boot').hidden = true;
refreshModeMenuLabels();
bootAttractBay();

$('home').addEventListener('click', onHome);
let surgePointerId = null;
let surgeTouchId = null;
function syncSurgeHeld() {
  surgeHeld = surgePointerId != null || surgeTouchId != null;
}
function armSurgePointer(e) {
  if (e && e.cancelable && e.preventDefault) e.preventDefault();
  surgePulse = true;
  if (e && e.pointerId != null) surgePointerId = e.pointerId;
  syncSurgeHeld();
  audio.unlock();
}
function armSurgeTouch(e) {
  if (e.cancelable) e.preventDefault();
  const t = e.changedTouches[0];
  if (!t) return;
  surgeTouchId = t.identifier;
  surgePulse = true;
  syncSurgeHeld();
  audio.unlock();
}
function endSurgePointer(e) {
  if (surgePointerId != null && e && e.pointerId != null && e.pointerId !== surgePointerId) return;
  surgePointerId = null;
  syncSurgeHeld();
}
function endSurgeTouch(e) {
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (surgeTouchId != null && t.identifier === surgeTouchId) surgeTouchId = null;
  }
  syncSurgeHeld();
}
const surgeBtn = $('surge');
surgeBtn.addEventListener('pointerdown', armSurgePointer);
surgeBtn.addEventListener('touchstart', armSurgeTouch, { passive: false });
surgeBtn.addEventListener('click', () => { surgePulse = true; audio.unlock(); });
const smokeBtn = $('smoke');
let lastSmokeTapAt = 0;
function onSmokeButtonEvent(e) {
  if (e && e.cancelable && e.preventDefault) e.preventDefault();
  const now = performance.now();
  if (now - lastSmokeTapAt < 140) return;
  lastSmokeTapAt = now;
  onSmokeTrigger();
}
if (smokeBtn) {
  smokeBtn.addEventListener('pointerdown', onSmokeButtonEvent);
  smokeBtn.addEventListener('touchstart', onSmokeButtonEvent, { passive: false });
  smokeBtn.addEventListener('click', onSmokeButtonEvent);
}
window.addEventListener('pointerup', endSurgePointer);
window.addEventListener('pointercancel', endSurgePointer);
window.addEventListener('touchend', endSurgeTouch);
window.addEventListener('touchcancel', endSurgeTouch);
function flushSave() { if (run && !window.__tkHoldSave) persist(); }
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flushSave();
    if (activePlay() && !userPaused && !briefOpen) openUserPause();
    return;
  }
});
$('yard').addEventListener('click', () => { audio.unlock(); openCard(); });
$('close').addEventListener('click', () => { audio.tap(); closeCard(); });
$('reset').addEventListener('click', onReset);
$('nextTide').addEventListener('click', onNextTide);
$('redoTide').addEventListener('click', onRedoTide);
$('resetBay').addEventListener('click', onResetBay);
$('again').addEventListener('click', onPlayAgain);
const nextLevelBtn = $('nextLevel');
if (nextLevelBtn) nextLevelBtn.addEventListener('click', onNextLevel);
const heistModeBtn = $('heistMode');
const heistL2ModeBtn = $('heistL2ModeBtn');
const heistL3ModeBtn = $('heistL3ModeBtn');
const heistL4ModeBtn = $('heistL4ModeBtn');
const armadaModeBtn = $('armadaMode');
const armadaL2ModeBtn = $('armadaL2ModeBtn');
const armadaL3ModeBtn = $('armadaL3ModeBtn');
const armadaL4ModeBtn = $('armadaL4ModeBtn');
const armadaL5ModeBtn = $('armadaL5ModeBtn');
const armadaL6ModeBtn = $('armadaL6ModeBtn');
const armadaL7ModeBtn = $('armadaL7ModeBtn');
const armadaL8ModeBtn = $('armadaL8ModeBtn');
if (heistModeBtn) heistModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startHeistMode(1); });
if (heistL2ModeBtn) heistL2ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startHeistMode(2); });
if (heistL3ModeBtn) heistL3ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startHeistMode(3); });
if (heistL4ModeBtn) heistL4ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startHeistMode(4); });
if (armadaModeBtn) armadaModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(1); });
if (armadaL2ModeBtn) armadaL2ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(2); });
if (armadaL3ModeBtn) armadaL3ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(3); });
if (armadaL4ModeBtn) armadaL4ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(4); });
if (armadaL5ModeBtn) armadaL5ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(5); });
if (armadaL6ModeBtn) armadaL6ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(6); });
if (armadaL7ModeBtn) armadaL7ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(7); });
if (armadaL8ModeBtn) armadaL8ModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startArmadaMode(8); });
const playCampaignBtn = $('playCampaign');
if (playCampaignBtn) playCampaignBtn.addEventListener('click', onPlayCampaign);
const openMissionsBtn = $('openMissions');
if (openMissionsBtn) openMissionsBtn.addEventListener('click', () => { audio.tap(); openMissionDrawer(); });
const openDrydockBtn = $('openDrydock');
if (openDrydockBtn) openDrydockBtn.addEventListener('click', () => { audio.tap(); openDrydockDrawer(); });
const closeMissionsBtn = $('closeMissions');
if (closeMissionsBtn) closeMissionsBtn.addEventListener('click', () => { audio.tap(); closeMissionDrawer(); });
const closeDrydockBtn = $('closeDrydock');
if (closeDrydockBtn) closeDrydockBtn.addEventListener('click', () => { audio.tap(); closeDrydockDrawer(); });
document.querySelectorAll('.missionTab').forEach((tab) => {
  tab.addEventListener('click', () => {
    audio.tap();
    document.querySelectorAll('.missionTab').forEach((t) => t.classList.toggle('on', t === tab));
    document.querySelectorAll('.missionPane').forEach((p) => p.classList.remove('on'));
    const pane = $(tab.dataset.pane);
    if (pane) pane.classList.add('on');
  });
});
const endlessModeBtn = $('endlessModeBtn');
if (endlessModeBtn) endlessModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); dailyReefActive = false; startEndlessMode(); });
const dailyReefModeBtn = $('dailyReefModeBtn');
if (dailyReefModeBtn) dailyReefModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startDailyReefMode(); });
const gauntletModeBtn = $('gauntletModeBtn');
if (gauntletModeBtn) gauntletModeBtn.addEventListener('click', () => { audio.unlock(); audio.tap(); startGauntletMode(); });
$('pauseResume').addEventListener('click', () => { audio.tap(); resumePlay(); });
$('pauseHow').addEventListener('click', () => { audio.tap(); openTipsFromPause(); });
$('pauseRestart').addEventListener('click', onPauseRestart);
$('pauseMenu').addEventListener('click', () => { audio.tap(); backToMenuFromPause(); });
const pauseTow = $('pauseTow');
if (pauseTow) pauseTow.addEventListener('click', () => { audio.tap(); onPauseTow(); });
$('pauseMute').addEventListener('click', () => { onMuteClick(); paintPauseMuteRow(); });
$('tipsPrimary').addEventListener('click', () => {
  audio.tap();
  if (briefOpen) onTipsSail();
  else if (tipsFromPause) closeTipsToPause();
  else resumePlay();
});
const tipsSecondary = $('tipsSecondary');
if (tipsSecondary) tipsSecondary.addEventListener('click', () => { audio.tap(); onTipsBriefMenu(); });
$('card').addEventListener('pointerdown', (e) => { if (e.target.id === 'card') closeCard(); });
function paintMute() {
  const muted = !!audio.muted;
  ['mute', 'muteArmada'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('off', muted);
    el.setAttribute('aria-pressed', muted ? 'true' : 'false');
    el.setAttribute('aria-label', muted ? 'Sound off' : 'Sound');
    el.title = muted ? 'Sound off' : 'Sound';
  });
}
function onMuteClick() {
  audio.unlock();
  audio.toggle();
  paintMute();
}
$('mute').addEventListener('click', onMuteClick);
const muteArmada = $('muteArmada');
if (muteArmada) muteArmada.addEventListener('click', onMuteClick);
function onGuideToggleClick() {
  audio.tap();
  setGuideOn(!guideOn);
  applyModeHint(gameMode);
}
['guideToggle', 'pauseGuide'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('click', onGuideToggleClick);
});
paintGuideToggle();
const homeArmada = $('homeArmada');
if (homeArmada) homeArmada.addEventListener('click', onHome);
paintMute();

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') {
    if (briefOpen) {
      if (k === 'escape') { e.preventDefault(); onTipsSail(); }
      return;
    }
  if ($('tipsOverlay') && !$('tipsOverlay').hidden && tipsFromPause) {
      e.preventDefault();
      closeTipsToPause();
      return;
    }
    if (cardOpen || victoryOpen) return;
    const menu = $('modeMenu');
    if (menu && !menu.hidden) return;
    if (run) {
      e.preventDefault();
      if (userPaused) resumePlay();
      else if (activePlay()) openUserPause();
      return;
    }
  }
  if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ') e.preventDefault();
  if (userPaused) return;
  if ((k === 'e' || k === 'q') && !e.repeat && !modalOpen() && activePlay()) {
    onSmokeTrigger();
    return;
  }
  keys[k] = true;
  audio.unlock();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function uiTarget(e) {
  return e.target && e.target.closest && e.target.closest('button, a, #card, .sheet');
}
function uiAtPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  return el && el.closest && el.closest('button, a, #card, .sheet, #surge, #smoke');
}
function paintStickKnob(shaped) {
  $('knob').style.transform = 'translate(' + (shaped.visual.x * 34) + 'px, ' + (shaped.visual.y * 34) + 'px)';
}
function beginStick(clientX, clientY, id, mode) {
  stick.id = id;
  stick.mode = mode;
  stick.ox = clientX;
  stick.oy = clientY;
  stick.x = 0;
  stick.y = 0;
  stick.on = true;
  const joy = $('joy');
  joy.style.left = clientX + 'px';
  joy.style.top = clientY + 'px';
  joy.classList.add('on');
  paintStickKnob(shapeStick(0, 0));
}
function moveStick(clientX, clientY) {
  const shaped = shapeStick((clientX - stick.ox) / STICK_R, (clientY - stick.oy) / STICK_R);
  stick.x = shaped.x;
  stick.y = shaped.y;
  paintStickKnob(shaped);
}
function releaseStick() {
  stick.on = false;
  stick.id = null;
  stick.mode = null;
  stick.x = 0;
  stick.y = 0;
  $('joy').classList.remove('on');
}
function touchFromList(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i];
  }
  return null;
}
const touchOpts = { passive: false };
function onTouchStart(e) {
  audio.unlock();
  if (stick.on) return;
  if (modalOpen()) return;
  const t = e.changedTouches[0];
  if (!t) return;
  if (uiAtPoint(t.clientX, t.clientY)) return;
  if (e.cancelable) e.preventDefault();
  beginStick(t.clientX, t.clientY, t.identifier, 'touch');
}
function onTouchMove(e) {
  if (!stick.on || stick.mode !== 'touch') return;
  const t = touchFromList(e.changedTouches, stick.id) || touchFromList(e.touches, stick.id);
  if (!t) return;
  if (e.cancelable) e.preventDefault();
  moveStick(t.clientX, t.clientY);
}
function onTouchEnd(e) {
  if (!stick.on || stick.mode !== 'touch') return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === stick.id) {
      if (e.cancelable) e.preventDefault();
      releaseStick();
      return;
    }
  }
}
window.addEventListener('touchstart', onTouchStart, touchOpts);
window.addEventListener('touchmove', onTouchMove, touchOpts);
window.addEventListener('touchend', onTouchEnd, touchOpts);
window.addEventListener('touchcancel', onTouchEnd, touchOpts);
window.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.pointerType === 'touch') return;
  if (stick.on) return;
  if (modalOpen()) return;
  if (uiTarget(e)) return;
  if (e.button != null && e.button !== 0) return;
  beginStick(e.clientX, e.clientY, e.pointerId, 'pointer');
  if (e.target.setPointerCapture) {
    try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
  }
});
window.addEventListener('pointermove', (e) => {
  if (!stick.on || stick.mode !== 'pointer' || e.pointerId !== stick.id) return;
  moveStick(e.clientX, e.clientY);
});
function endStickPointer(e) {
  if (!stick.on || stick.mode !== 'pointer') return;
  if (e && e.pointerId !== stick.id) return;
  releaseStick();
}
window.addEventListener('pointerup', endStickPointer);
window.addEventListener('pointercancel', endStickPointer);
window.addEventListener('resize', layout);
if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
document.addEventListener('contextmenu', (e) => e.preventDefault());

function hudBoxVisible(el) {
  if (!el || el.hidden) return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const r = el.getBoundingClientRect();
  return r.width >= 1 && r.height >= 1;
}
function hudLayoutCheck() {
  const top = $('top');
  if (!top) return { ok: false, reason: 'no-top' };
  const tray = top.getBoundingClientRect();
  const arm = !!(run && run.armada);
  const issues = [];
  const heistIds = ['goldPill', 'holdPill', 'tideBadge', 'markHud', 'chainPill'];
  const armTrayIds = ['armadaCount', 'armadaLoop', 'armadaHullHud', 'armadaGuns', 'muteArmada', 'homeArmada'];
  if (arm) {
    heistIds.forEach((id) => {
      const el = $(id);
      if (hudBoxVisible(el)) issues.push('heist-visible:' + id);
    });
    const hullRead = $('armadaHullRead');
    if (hullRead) {
      const t = (hullRead.textContent || '').trim();
      if (!/^\d{1,3}$/.test(t)) issues.push('hull-text:' + t);
    }
    const loopEl = $('armadaLoop');
    if (loopEl && hudBoxVisible(loopEl)) {
      const lh = parseFloat(getComputedStyle(loopEl).lineHeight) || loopEl.getBoundingClientRect().height;
      const h = loopEl.getBoundingClientRect().height;
      if (h > lh + 1.5) issues.push('loop-wrap:' + h + '>' + lh);
    }
  } else if (run && run.heist) {
    heistIds.slice(0, 3).forEach((id) => {
      const el = $(id);
      if (!hudBoxVisible(el)) issues.push('heist-missing:' + id);
    });
    const aHud = $('armadaHud');
    if (hudBoxVisible(aHud)) issues.push('armada-visible');
  }
  const trayIds = arm ? armTrayIds : heistIds.concat(['hullHud', 'mute', 'home', 'loopBadge']);
  const overlapIds = trayIds.concat(['hint']);
  const trayBoxes = [];
  const overlapBoxes = [];
  function pushBox(list, id) {
    const el = $(id);
    if (!hudBoxVisible(el)) return;
    const r = el.getBoundingClientRect();
    list.push({ id: id, x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom });
  }
  trayIds.forEach((id) => pushBox(trayBoxes, id));
  overlapIds.forEach((id) => pushBox(overlapBoxes, id));
  const pad = 1;
  for (let i = 0; i < trayBoxes.length; i++) {
    const b = trayBoxes[i];
    if (b.x < tray.left - pad || b.y < tray.top - pad || b.r > tray.right + pad || b.b > tray.bottom + pad) {
      issues.push('overflow:' + b.id);
    }
  }
  for (let i = 0; i < overlapBoxes.length; i++) {
    for (let j = i + 1; j < overlapBoxes.length; j++) {
      const a = overlapBoxes[i];
      const b = overlapBoxes[j];
      const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x);
      const iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
      if (ix > 1 && iy > 1) issues.push('overlap:' + a.id + ':' + b.id);
    }
  }
  return { ok: !issues.length, issues: issues, mode: arm ? 'armada' : (run && run.heist ? 'heist' : 'other') };
}
function hudAudit() {
  const ids = ['bayName', 'goldPill', 'holdPill', 'chainPill', 'markHud', 'tideBadge', 'loopBadge', 'hullHud', 'armadaHud', 'armadaLoop', 'mute', 'muteArmada', 'home', 'homeArmada', 'nextTide', 'redoTide', 'resetBay', 'surge', 'smoke', 'yard', 'hint', 'stuck', 'toast', 'echoBanner', 'again', 'close', 'reset', 'minimap'];
  const boxes = [];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    boxes.push({ id: id, x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom });
  });
  const hits = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x);
      const iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
      if (ix > 1 && iy > 1) hits.push([a.id, b.id, Math.round(ix), Math.round(iy)]);
    }
  }
  const buttons = [];
  document.querySelectorAll('button').forEach((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    buttons.push({ id: el.id || el.className, w: Math.round(r.width), h: Math.round(r.height) });
  });
  return { hits: hits, buttons: buttons, boxes: boxes.map((b) => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })) };
}

window.__tkAdMute = (forceMuted) => {
  if (forceMuted && !audio.muted) audio.toggle();
  else if (!forceMuted && audio.muted) audio.toggle();
  paintMute();
};
window.TK = {
  version: 'tk-prime18',
  armadaProgress: () => loadArmadaProgress(),
  heistProgress: () => loadHeistProgress(),
  gauntletBest: () => loadGauntletBest(),
  gauntletState: () => ({ active: gauntletActive, stage: gauntletStage + 1, total: GAUNTLET_STAGES.length, time: +gauntletTime.toFixed(2), loops: gauntletLoops }),
  guideOn: () => guideOn,
  setGuide: (on) => { setGuideOn(on); return guideOn; },
  guideCoach: () => guideCoachText(),
  primeGuideSteer: () => {
    guideSteered = true;
    paintGuideUi();
    return guideCoachText();
  },
  guideObjective: () => {
    const obj = guideObjective();
    if (!obj) return null;
    return { x: obj.x, z: obj.z, label: obj.label };
  },
  pickupDemo: () => {
    if (!run) return { ok: false };
    const b = run.st.boats[0];
    onPickupFeedback({ value: 100, chain: 2.5, x: b.x + 2, z: b.y + 1.5, kind: 'demo' });
    return { ok: true, floaters: document.querySelectorAll('.pickup-floater').length };
  },
  gfxTier: () => view.gfxTier(),
  gameMode: () => gameMode,
  startHeist: (levelNum) => { startHeistMode(levelNum); return TK.heist(); },
  startArmada: (levelNum) => { startArmadaMode(levelNum); return TK.armada(); },
  startEndless: () => { dailyReefActive = false; startEndlessMode(); return TK.armada(); },
  startDailyReef: () => { startDailyReefMode(); return TK.armada(); },
  startGauntlet: () => { startGauntletMode(); return TK.armada(); },
  playCampaign: () => { onPlayCampaign(); return TK.gameMode(); },
  showTitleMenus: () => {
    closeMissionDrawer();
    closeDrydockDrawer();
    showModeMenu();
    return true;
  },
  meta: () => (window.TKMeta ? TKMeta.load() : null),
  metaModifiers: () => metaMods(),
  drydockBuy: (id) => {
    if (!window.TKMeta) return { ok: false, reason: 'nometa' };
    const res = TKMeta.buyUpgrade(id);
    if (res.ok) {
      paintDrydock();
      syncRunMeta();
    }
    return res;
  },
  dailySeed: () => (window.TKMeta ? TKMeta.dailySeed(TKMeta.utcDayKey()) : 0),
  crazyGames: () => (window.TKCrazyGames ? {
    available: TKCrazyGames.available(),
    hooks: ['gameplayStart', 'gameplayStop', 'happytime']
  } : { available: false, hooks: [] }),
  dropSmoke: () => onSmokeTrigger(),
  armada: () => (window.TKArmada ? TKArmada.snapshot(run) : null),
  forceLoopEnd: () => {
    if (!window.TKArmada || !run.armada) return { ok: false };
    const res = TKArmada.forceLoopEnd(run);
    drainNow();
    refreshView();
    return res;
  },
  resetArmada: () => {
    if (!window.TKArmada || !run.armada) return { ok: false };
    const res = TKArmada.reset(run);
    drainNow();
    refreshView();
    return res;
  },
  armadaSinkGun: (index) => {
    if (!window.TKArmada || !run.armada) return { ok: false };
    const res = TKArmada.sinkGun(run, index);
    drainNow();
    refreshView();
    return res;
  },
  armadaGunSpawnAudit: () => (window.TKArmada ? TKArmada.gunSpawnAudit(run) : null),
  armadaReachMeta: () => (window.TKArmada ? TKArmada.playerReachMeta(run) : null),
  armadaGunOnWater: (x, z, hd) => (window.TKArmada ? TKArmada.gunOnWater(run, x, z, hd) : false),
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
  project: (x, y, z) => view.projectPoint(x, y == null ? (run.st.L + 1.2) : y, z),
  boat: () => {
    const b = run.st.boats[0];
    const pose = view.boatPose();
    return {
      x: b.x, z: b.y, vx: b.vx, vy: b.vy, hd: b.hd, sp: b.sp,
      grounded: !!b.grounded, shallow: run.shallow,
      y: pose && pose.y, water: pose && pose.water,
      pitch: pose && pose.pitch, roll: pose && pose.roll,
      cam: pose && pose.cam, camX: pose && pose.camX, camY: pose && pose.camY, camZ: pose && pose.camZ,
      meshX: pose && pose.meshX, meshZ: pose && pose.meshZ,
      followDist: pose && pose.followDist, followPitch: pose && pose.followPitch,
      fov: pose && pose.fov, fogNear: pose && pose.fogNear, fogFar: pose && pose.fogFar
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
  loot: () => run.loot.map((it) => ({
    id: it.id, kind: it.kind, alive: it.alive, hot: it.hot, value: it.value,
    x: it.x, z: it.z, marked: !!it.marked, beacon: !!it.beaconOn, mult: it.marked ? 2 : 1
  })),
  seek: (s) => {
    Sail.seek(run, s, core, level());
    const ev = run.events.splice(0, run.events.length);
    handleEvents(ev);
    view.update(run.st, level(), time, 0.05);
    view.render();
    paintHud(0.016);
    return TK.tide();
  },
  hold: () => run.hold.map((h) => ({ kind: h.kind, value: h.value })),
  chain: () => ({ mult: run.chain, step: run.chainStep, left: run.chainT }),
  marked: () => {
    const it = run.loot.filter((x) => x.marked)[0];
    if (!it) return null;
    return {
      id: it.id, value: it.value, mult: 2, hot: !!it.hot, alive: !!it.alive,
      x: it.x, z: it.z, beacon: !!it.beaconOn
    };
  },
  // Wake boost. active while the +35% lane (including the 0.4s ease) is on.
  // t is 1.6 inside a fresh Echo wake (1.2s hold + 0.4s ease banked), counts
  // down after leaving, and the ease is the last 0.4s (speed scale 1+0.35*(t/0.4)).
  boost: () => ({ active: !!(run && run.wakeOn), t: (run && run.wakeT) || 0 }),
  cues: () => audio.counts(),
  perDraft: () => run.perDraft,
  turn: () => turnRate(run.tiers.engine),
  cardOpen: () => cardOpen,
  toast: () => ($('toast').hidden ? '' : $('toast').textContent),
  pause: (v) => {
    if (v === undefined) {
      if (!victoryOpen && run && activePlay()) openUserPause();
      return userPaused || paused;
    }
    paused = v !== false;
    if (v === false && userPaused) resumePlay();
    return paused;
  },
  resume: () => { paused = false; resumePlay(); return !userPaused; },
  openTips: () => {
    if (!run || victoryOpen) return false;
    openTipsFromPause();
    userPaused = true;
    return true;
  },
  backToMenu: () => { backToMenuFromPause(); },
  place: (x, z, hd, sp) => {
    const b = run.st.boats[0];
    b.x = x;
    b.y = z;
    const speed = sp || 0;
    if (hd != null) b.hd = hd;
    b.sp = speed;
    b.vx = Math.sin(b.hd) * speed;
    b.vy = Math.cos(b.hd) * speed;
    b.grounded = false;
    run.groundLock = false;
    run.caughtT = 0;
    run.groundedT = 0;
    run.shallow = 0;
    run.wasInRing = false;
    run.inRing = false;
  },
  setHold: (items) => {
    run.hold = (items || []).map((h) => ({
      kind: h && h.kind === 'chest' ? 'chest' : 'crate',
      value: (h && h.value) | 0
    }));
    Sail.recompute(run);
    persist();
    paintHud(0.016);
    return run.draft;
  },
  drive: (seconds, input) => {
    const events = [];
    let left = Math.max(0, +seconds || 0);
    const steer = input || {};
    while (left > 1e-6) {
      const dt = Math.min(0.05, left);
      const ev = Sail.step(run, steer, dt, core, level());
      for (let i = 0; i < ev.length; i++) events.push(ev[i]);
      left -= dt;
      time += dt;
    }
    handleEvents(events);
    view.update(run.st, level(), time, 0.05);
    if (!window.__tkFastDrive) {
      view.render();
      paintHud(0.016);
    }
    const b = run.st.boats[0];
    return {
      x: b.x, z: b.y, grounded: !!b.grounded, shallow: run.shallow, draft: run.draft,
      chain: run.chain, hold: run.hold.map((h) => h.value), events: events.map((e) => e.type)
    };
  },
  persist: () => { persist(); return loadSave(); },
  warp: (t) => {
    Sail.clock(run, level(), core, t);
    const ev = run.events.splice(0, run.events.length);
    handleEvents(ev);
    view.update(run.st, level(), time, 0.05);
    view.render();
    paintHud(0.016);
    return TK.tide();
  },
  buy: (id) => {
    const res = Sail.buy(run, id);
    if (res.ok) persist();
    paintHud(0.016);
    return res;
  },
  tow: () => { handleEvents(Sail.tow(run)); return { gold: run.gold, cargo: run.hold.length }; },
  closeCard: () => closeCard(),
  water: (x, z) => view.waterAt(x, z),
  gl: () => view.renderer.getContext().getError(),
  waterline: () => {
    view.update(run.st, level(), time, 0.016);
    return view.waterline(run.st);
  },
  heist: () => (run && run.heist && window.TKLoop ? TKLoop.snapshot(run) : null),
  echoes: () => {
    const h = TK.heist();
    return h ? h.echoList : [];
  },
  nextTide: () => {
    if (!window.TKLoop || !run.heist) return { ok: false };
    const res = TKLoop.nextTide(run);
    drainNow();
    refreshView();
    return res;
  },
  redoTide: () => {
    if (!window.TKLoop || !run.heist) return { ok: false };
    const res = TKLoop.redo(run);
    drainNow();
    refreshView();
    return res;
  },
  resetBay: () => { onResetBay(); return TK.heist(); },
  gate: () => {
    const h = TK.heist();
    if (!h) return null;
    return { open: h.gateOpen, blocking: h.blocking, held: h.held, holders: h.holders };
  },
  crank: () => {
    const lv = level();
    const h = TK.heist();
    if (!lv.heist) return null;
    return { x: lv.heist.crank.x, z: lv.heist.crank.z, r: lv.heist.crank.r, held: !!(h && h.held), holders: h ? h.holders : [] };
  },
  gunboat: () => {
    const h = TK.heist();
    return h ? h.gun : null;
  },
  placeGunboat: (x, z, hd, index) => {
    const res = TKLoop.placeGun(run, x, z, hd, index);
    refreshView();
    return res;
  },
  gunboats: () => {
    const h = TK.heist();
    return h && h.guns ? h.guns : [];
  },
  forceGunboatSink: (target) => {
    if (!window.TKLoop || !run.heist) return { ok: false };
    const res = TKLoop.forceGunboatSink(run, target);
    handleEvents(run.events.splice(0, run.events.length));
    refreshView();
    return res;
  },
  hullLength: (kind) => view.hullLength(kind),
  smoking: () => view.smoking(),
  proofCam: (name) => {
    const lock = (spec) => {
      view.update(run.st, level(), time, 0);
      view.frameLock(spec);
      view.render();
    };
    const press = (x, z, hd) => {
      TK.place(x, z, hd, 0);
      let prev = null;
      let last = null;
      for (let i = 0; i < 22; i++) {
        last = TK.ram('player', 0, 0.22);
        if (prev && Math.hypot(last.x - prev.x, last.z - prev.z) < 0.03) break;
        prev = { x: last.x, z: last.z };
      }
      view.update(run.st, level(), time, 0);
      return TK.boat();
    };
    const close = (b) => {
      const hd = b.hd || 0;
      const fx = Math.sin(hd);
      const fz = Math.cos(hd);
      const rx = -fz;
      const rz = fx;
      lock({
        x: b.x - fx * 1.2 + rx * 11,
        y: b.y + 3.8,
        z: b.z - fz * 1.2 + rz * 11,
        look: [b.x + fx * 4.2, b.y + 0.35, b.z + fz * 1.5],
        fov: 42
      });
    };
    const hintEl = $('hint');
    if (hintEl) hintEl.hidden = true;
    if (name === 'size') {
      TK.place(40, 60, Math.PI, 0);
      lock({ x: 54, y: 9.2, z: 76, look: [40, 2.4, 60], fov: 34 });
    } else if (name === 'bank') {
      close(press(72, 133, -Math.PI / 2));
    } else if (name === 'rock') {
      TK.place(52.8, 134, -Math.PI / 2, 0);
      view.update(run.st, level(), time, 0);
      close(TK.boat());
    } else if (name === 'pier') {
      const b = press(96, 181.6, -Math.PI / 2);
      const hd = b.hd || 0;
      const fx = Math.sin(hd);
      const fz = Math.cos(hd);
      lock({
        x: b.x + 3,
        y: b.y + 3.2,
        z: b.z - 8,
        look: [b.x - 5, b.y + 0.35, b.z],
        fov: 46
      });
    } else if (name === 'crate') {
      const item = (run.loot || []).filter((it) => it.id === 'c3')[0];
      const x = item ? item.x : 154;
      const z = item ? item.z : 130;
      const y = run.st.L;
      lock({ x: x + 3.6, y: y + 1.55, z: z + 4.4, look: [x, y + 0.25, z], fov: 26 });
    } else return null;
    return { name: name, boat: TK.boat(), clip: TK.hullClip('player'), tide: TK.tide() };
  },
  placeEcho: (index, x, z, hd) => {
    const res = TKLoop.placeEcho(run, index, x, z, hd);
    refreshView();
    return res;
  },
  hullClip: (which, index) => {
    view.update(run.st, level(), time, 0);
    view.render();
    const n = view.hullClip(which, index);
    TK.hullClip.last = view.hullClip.last;
    return n;
  },
  crateSeat: () => {
    view.update(run.st, level(), time, 0);
    view.render();
    return view.crateSeat(run.st, time);
  },
  boatSpan: () => {
    view.update(run.st, level(), time, 0);
    view.render();
    return view.boatSpan();
  },
  hull: () => ({
    scale: Sail.BOAT_SCALE,
    length: (4.02 + 2.68) * Sail.BOAT_SCALE,
    beam: 1.18 * 2 * Sail.BOAT_SCALE
  }),
  map: () => {
    const water = window.TKMesh ? TKMesh.water() : null;
    const lv = level();
    return {
      water: water,
      islands: countIslands(lv),
      cols: lv.cols,
      rows: lv.rows,
      period: lv.heist ? lv.heist.period : null
    };
  },
  minimap: () => {
    const el = $('minimap');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: r.left, y: r.top, w: r.width, h: r.height,
      marks: el._marks || []
    };
  },
  ram: (which, index, seconds) => {
    if (which == null) {
      if (window.TKArmada && TKArmada.ramState) return TKArmada.ramState(run);
      return { unlocked: false, shieldT: 0, cooldown: 0, hits: 0 };
    }
    const sec = Math.max(0, +seconds || 0.5);
    if (!which || which === 'player') return TK.drive(sec, { throttle: 1, steer: 0 });
    const scale = which === 'gun' ? Sail.GUN_SCALE : Sail.BOAT_SCALE;
    const body = { x: 0, y: 0, vx: 0, vy: 0, hd: 0 };
    if (which === 'echo') {
      const e = run.heist && run.heist.live[index | 0];
      if (!e) return null;
      body.x = e.x; body.y = e.z; body.hd = e.hd || 0;
    } else {
      const g = run.heist && run.heist.guns[index | 0];
      if (!g) return null;
      body.x = g.x; body.y = g.z; body.hd = g.hd || 0;
    }
    const sp = 5.4;
    body.vx = Math.sin(body.hd) * sp;
    body.vy = Math.cos(body.hd) * sp;
    let left = sec;
    while (left > 1e-4) {
      const dt = Math.min(0.05, left);
      Sail.nudge(run, body, dt, core, scale);
      left -= dt;
      time += dt;
    }
    if (which === 'echo') TKLoop.placeEcho(run, index | 0, body.x, body.y, body.hd);
    else TKLoop.placeGun(run, body.x, body.y, body.hd, index | 0);
    refreshView();
    return { x: body.x, z: body.y, hd: body.hd };
  },
  vault: () => {
    const h = TK.heist();
    const lv = level();
    if (!h || !lv.heist) return null;
    return { x: lv.heist.vault.x, z: lv.heist.vault.z, r: lv.heist.vault.r, taken: h.vaultTaken, treasure: h.treasure };
  },
  victory: () => ({
    open: victoryOpen,
    tides: run.heist ? run.heist.tidesUsed : 0,
    star: run.heist ? run.heist.star : '',
    tidesText: $('victoryTides') ? $('victoryTides').textContent : '',
    starText: $('victoryStar') ? $('victoryStar').textContent : ''
  }),
  input: () => readInput(),
  key: (k, down) => { keys[String(k).toLowerCase()] = !!down; },
  stick: () => ({ on: stick.on, id: stick.id }),
  playAgain: () => { onPlayAgain(); return TK.heist(); },
  frame: (mode) => {
    if (mode && typeof mode === 'object') {
      view.frameLock(mode);
      view.render();
      return mode;
    }
    const b = run.st.boats[0];
    const pose = view.boatPose();
    if (!mode || mode === 'release') {
      view.frameLock(null);
      view.update(run.st, level(), time, 0.05);
      view.render();
      return pose;
    }
    const y = pose ? pose.y : run.st.L;
    let spec = null;
    if (mode === 'waterline') {
      const hd = b.hd || 0;
      const side = hd + Math.PI / 2;
      const dist = 17;
      spec = {
        x: b.x + Math.sin(side) * dist + Math.sin(hd) * 3.5,
        y: y + 2.6,
        z: b.y + Math.cos(side) * dist + Math.cos(hd) * 3.5,
        look: [b.x, y + 0.15, b.y],
        fov: 30
      };
    } else if (mode === 'gate') {
      const g = level().heist.gate;
      const mx = (g.x0 + g.x1) / 2;
      const wy = run.st.L;
      spec = { x: mx, y: wy + 14, z: g.z + 24, look: [mx, wy + 1.1, g.z], fov: 42 };
    } else if (mode === 'combat') {
      const gun = run.heist.gun;
      const mx = (b.x + gun.x) / 2;
      const mz = (b.y + gun.z) / 2;
      const wy = run.st.L;
      spec = { x: mx, y: wy + 16, z: mz + 18, look: [mx, wy + 1, mz], fov: 40 };
    }
    view.frameLock(spec);
    view.render();
    return spec;
  },
  hudAudit: () => hudAudit(),
  hudLayoutCheck: () => hudLayoutCheck(),
  boatScreen: () => view.boatScreenCenter(run.st),
  hullInFrustum: (x, z, y) => view.hullInFrustum(x, z, y == null ? run.st.L + 1.1 : y),
  gunMeshAudit: () => view.gunMeshAudit(run.st),
  resetFollowBoatTicks: () => view.resetFollowBoatTicks(),
  followBoatTicks: () => view.followBoatTicks(),
  /** QA: reproduce hull "100000" — bar % used display text when max is invalidly tiny. */
  reproHullOverflow: () => {
    const corrupt = { playerHp: 100, playerMax: 0.1 };
    const k = corrupt.playerHp / corrupt.playerMax;
    const mistakenPercentLabel = Math.round(k * 100);
    const fixed = hullNums(corrupt);
    return {
      mistakenPercentLabel: mistakenPercentLabel,
      fixedHp: fixed.hp,
      fixedBarPercent: Math.round(fixed.k * 100)
    };
  },
  echoFade: () => view.echoFade(),
  occluded: () => view.occluded(),
  debugState: () => {
    const snap = window.TKArmada && run.armada ? TKArmada.snapshot(run) : null;
    const guns = snap && snap.guns ? snap.guns : [];
    return {
      mode: gameMode,
      level: snap && snap.level,
      guns: guns,
      paused: !!(userPaused || paused),
      pauseView: pauseView,
      tipsKey: tipsStorageKey(),
      seenTips: seenTipsStore()
    };
  }
};

requestAnimationFrame(frame);

function makeAudio() {
  const KEY = 'tidekeeper.sail1.mute';
  let muted = false;
  try { muted = JSON.parse(localStorage.getItem(KEY) || 'null') === true; } catch (e) { muted = false; }
  let ac = null;
  let master = null;
  let wash = null;
  let noiseBuf = null;
  let lastBoomAt = -1;
  let lastKnockAt = -1;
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
      if (ac.createDynamicsCompressor) {
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.14;
        master.connect(comp);
        comp.connect(ac.destination);
      } else {
        master.connect(ac.destination);
      }
      const rate = ac.sampleRate;
      const noiseLen = Math.max(1, (rate * 0.4) | 0);
      noiseBuf = ac.createBuffer(1, noiseLen, rate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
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
    } catch (e) { ac = null; noiseBuf = null; }
  }
  function spawnNoise(t, dur, peak, filterType, freq, dest) {
    if (!ac || !noiseBuf) return;
    const n = ac.createBufferSource();
    n.buffer = noiseBuf;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(Math.max(0.0002, peak), t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (filterType) {
      const f = ac.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      n.connect(f);
      f.connect(ng);
      ng.connect(dest || master);
    } else {
      n.connect(ng);
      ng.connect(dest || master);
    }
    n.start(t, 0, Math.min(dur + 0.02, noiseBuf.duration));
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
  const counts = { tide: 0, wreck: 0, near: 0, chain: 0, cannon: 0, hit: 0, splash: 0, whoosh: 0 };
  function tone(freq, when, dur, peak, type) {
    unlock();
    if (!ac || muted) return;
    try { partial(freq, when || 0, dur, peak, type || 'sine'); } catch (e) {}
  }
  function suspendCtx() {
    if (ac && ac.state === 'running' && ac.suspend) return ac.suspend();
    return Promise.resolve();
  }
  function resumeCtx() {
    if (ac && ac.state === 'suspended' && ac.resume) return ac.resume();
    return Promise.resolve();
  }
  return {
    get muted() { return muted; },
    unlock: unlock,
    suspend: suspendCtx,
    resumeCtx: resumeCtx,
    toggle() { muted = !muted; persistMute(); if (master) master.gain.value = muted ? 0 : 0.8; },
    tap() { bell(494, 0, 0.09, 0.03); },
    chime() {
      bell(523.25, 0, 0.16, 0.05);
      bell(659.25, 0.06, 0.18, 0.04);
      bell(783.99, 0.12, 0.22, 0.032);
    },
    pickupCombo(step) {
      const s = Math.max(1, step | 0);
      const base = 587 + Math.min(7, s - 1) * 52;
      bell(base, 0, 0.11, 0.038 + Math.min(0.02, s * 0.002));
      if (s > 1) bell(base * 1.26, 0.05, 0.14, 0.028);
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
    },
    tide() {
      counts.tide++;
      tone(196, 0, 0.28, 0.05, 'sine');
      tone(146, 0.14, 0.36, 0.04, 'triangle');
    },
    wreckHot() {
      counts.wreck++;
      tone(880, 0, 0.1, 0.045, 'sine');
      tone(1318, 0.08, 0.16, 0.036, 'triangle');
      tone(1760, 0.16, 0.18, 0.028, 'sine');
    },
    near() {
      counts.near++;
      tone(180, 0, 0.16, 0.05, 'triangle');
      tone(128, 0.1, 0.2, 0.04, 'sawtooth');
    },
    chainUp() {
      counts.chain++;
      tone(988, 0, 0.09, 0.042, 'sine');
      tone(1318, 0.06, 0.16, 0.034, 'triangle');
    },
    boom() {
      counts.cannon++;
      unlock();
      if (!ac || muted) return;
      const t = ac.currentTime;
      if (t - lastBoomAt < 0.055) return;
      lastBoomAt = t;
      try {
        const o = ac.createOscillator();
        const gn = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.28);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        o.connect(gn); gn.connect(master);
        o.start(t); o.stop(t + 0.36);
        spawnNoise(t, 0.2, 0.22, 'lowpass', 420);
      } catch (e) {}
    },
    knock() {
      counts.hit++;
      unlock();
      if (!ac || muted) return;
      const t = ac.currentTime;
      if (t - lastKnockAt < 0.045) return;
      lastKnockAt = t;
      try { partial(110, 0, 0.07, 0.03, 'triangle'); } catch (e) {}
    },
    crunch() {
      unlock();
      if (!ac || muted) return;
      try {
        const t = ac.currentTime;
        const o = ac.createOscillator();
        const gn = ac.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(186, t);
        o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(gn); gn.connect(master);
        o.start(t); o.stop(t + 0.22);
        spawnNoise(t, 0.12, 0.18, 'bandpass', 240);
      } catch (e) {}
    },
    armorCrack() {
      unlock();
      if (!ac || muted) return;
      try {
        const t = ac.currentTime;
        const o = ac.createOscillator();
        const gn = ac.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(920, t);
        o.frequency.exponentialRampToValueAtTime(280, t + 0.08);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(0.09, t + 0.004);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        o.connect(gn); gn.connect(master);
        o.start(t); o.stop(t + 0.16);
        spawnNoise(t, 0.09, 0.12, 'highpass', 1800);
      } catch (e) {}
    },
    echoSpawn() {
      bell(784, 0, 0.14, 0.06);
      bell(988, 0.07, 0.18, 0.05);
      bell(1318, 0.14, 0.22, 0.038);
    },
    splash() {
      counts.splash++;
      unlock();
      if (!ac || muted) return;
      try {
        const t0 = ac.currentTime;
        const o = ac.createOscillator();
        const gn = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(220, t0);
        o.frequency.exponentialRampToValueAtTime(48, t0 + 0.42);
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.exponentialRampToValueAtTime(0.14, t0 + 0.03);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        o.connect(gn); gn.connect(master);
        o.start(t0); o.stop(t0 + 0.55);
        spawnNoise(t0, 0.28, 0.28, 'bandpass', 280);
      } catch (e) {}
    },
    whoosh() {
      counts.whoosh++;
      unlock();
      if (!ac || muted) return;
      try {
        const t0 = ac.currentTime;
        const o = ac.createOscillator();
        const gn = ac.createGain();
        const bp = ac.createBiquadFilter();
        o.type = 'triangle';
        o.frequency.setValueAtTime(180, t0);
        o.frequency.exponentialRampToValueAtTime(820, t0 + 0.22);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(240, t0);
        bp.frequency.exponentialRampToValueAtTime(1600, t0 + 0.22);
        bp.Q.value = 0.7;
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.exponentialRampToValueAtTime(0.07, t0 + 0.045);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
        o.connect(bp);
        bp.connect(gn);
        gn.connect(master);
        o.start(t0);
        o.stop(t0 + 0.32);
        if (noiseBuf) {
          const n = ac.createBufferSource();
          n.buffer = noiseBuf;
          const ng = ac.createGain();
          ng.gain.setValueAtTime(0.0001, t0);
          ng.gain.exponentialRampToValueAtTime(0.05, t0 + 0.04);
          ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
          n.connect(ng);
          ng.connect(bp);
          n.start(t0, 0, Math.min(0.26, noiseBuf.duration));
        }
      } catch (e) {}
    },
    smoke() {
      unlock();
      if (!ac || muted || !noiseBuf) return;
      try {
        const t0 = ac.currentTime;
        const n = ac.createBufferSource();
        n.buffer = noiseBuf;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(700, t0);
        bp.frequency.exponentialRampToValueAtTime(240, t0 + 0.38);
        bp.Q.value = 0.85;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.exponentialRampToValueAtTime(0.14, t0 + 0.05);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.39);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(master);
        n.start(t0, 0, Math.min(0.4, noiseBuf.duration));
      } catch (e) {}
    },
    counts() { return { tide: counts.tide, wreck: counts.wreck, near: counts.near, chain: counts.chain, cannon: counts.cannon, hit: counts.hit, splash: counts.splash, whoosh: counts.whoosh }; }
  };
}
