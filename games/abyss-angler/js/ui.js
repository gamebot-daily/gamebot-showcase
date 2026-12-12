import { SPECIES, UPGRADES, UPGRADE_KEYS, ZONES, zoneAt, upgradeValue } from './data.js';
import { saveGame } from './save.js';

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function createUI({ save, audio, api, world }) {
  const screens = ['sTitle', 'sDock', 'sGear', 'sHelp', 'sPause', 'sSum'];
  const fx = $('fx');
  const ctx = fx.getContext('2d');
  let toastTimer = 0;
  let current = 'title';
  let helpFrom = 'title';

  function show(name) {
    current = name || 'play';
    const sid = screenId(current);
    for (const id of screens) $(id).hidden = !sid || id !== sid;
    const playing = isPlaying() && !api.sim.paused && current === 'play';
    $('hud').hidden = !playing;
    $('hZone').hidden = !playing;
    $('touch').style.pointerEvents = playing ? 'auto' : 'none';
    if (current === 'dock') renderDock();
    if (current === 'gear') renderGear();
    if (current === 'sum') renderSummary();
    if (current === 'title') renderTitle();
  }

  function screenId(name) {
    return {
      title: 'sTitle',
      dock: 'sDock',
      gear: 'sGear',
      help: 'sHelp',
      pause: 'sPause',
      sum: 'sSum'
    }[name] || '';
  }

  function isPlaying() {
    return ['drop', 'descent', 'ascent', 'toss'].includes(api.sim.mode);
  }

  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
  }

  function paintMute() {
    const b = $('bMute');
    b.textContent = save.muted ? 'Muted' : 'Sound';
    b.setAttribute('aria-label', save.muted ? 'Sound off' : 'Sound on');
    b.classList.toggle('is-off', !!save.muted);
  }

  function renderTitle() {
    const el = $('tBest');
    if (save.casts) {
      el.textContent = 'Best haul ' + api.fmt(save.bestHaul) + ', deepest ' + Math.round(save.maxDepth) + 'm, ' + Object.keys(save.jr).length + '/' + SPECIES.length + ' species';
    } else {
      el.textContent = '30 species, 5 zones, 5 legends to find';
    }
  }

  function renderDock() {
    $('dCoins').textContent = api.fmt(save.coins) + ' coins';
    $('dCastN').textContent = 'Cast ' + (save.casts + 1);
    $('dLine').textContent = 'Line ' + upgradeValue(save, 'line') + 'm, rack ' + upgradeValue(save, 'hook');
    $('dRec').textContent = 'Deepest ' + Math.round(save.maxDepth) + 'm';
    $('dLog').textContent = 'Species ' + Object.keys(save.jr).length + '/' + SPECIES.length;
    const cheap = UPGRADE_KEYS.some(k => {
      const u = UPGRADES[k];
      return save.up[k] < u.cost.length && u.cost[save.up[k]] <= save.coins;
    });
    $('dGear').innerHTML = cheap ? 'Gear Shop<br><span class="ready">Upgrade ready</span>' : 'Gear Shop<br><span class="muted">6 upgrades</span>';
    $('dFirst').hidden = save.casts !== 0;
  }

  function renderGear() {
    $('gCoins').textContent = api.fmt(save.coins) + ' coins';
    const list = $('gList');
    list.innerHTML = '';
    for (const key of UPGRADE_KEYS) {
      const u = UPGRADES[key];
      const lv = save.up[key];
      const max = u.vals.length - 1;
      const card = document.createElement('article');
      card.className = 'card';
      const dots = u.vals.map((_, i) => '<i class="' + (i <= lv ? 'on' : '') + '"></i>').join('');
      const cur = esc(u.f(u.vals[lv]));
      const next = lv < max ? ' to ' + esc(u.f(u.vals[lv + 1])) : '';
      let action = '<span class="max">MAX</span>';
      if (lv < max) {
        const cost = u.cost[lv];
        action = '<button class="buy" data-up="' + key + '"' + (save.coins < cost ? ' disabled' : '') + '>' + api.fmt(cost) + '</button>';
      }
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(u.name) + '</b> <span class="muted">' + cur + next + '</span><div class="muted">' + esc(u.d) + '</div><div class="dots">' + dots + '</div></div>' + action + '</div>';
      list.appendChild(card);
    }
  }

  function renderSummary() {
    const sum = api.sim.summary;
    if (!sum) return;
    $('sumT').textContent = sum.title;
    const box = $('sumList');
    let html = '';
    if (!sum.rows.length) html += '<p class="muted center">' + esc(sum.notes[0] || '') + '</p>';
    for (const row of sum.rows) {
      html += '<div class="hl"><span>' + row.n + ' x ' + esc(row.name) + (row.isNew ? '<span class="new">NEW</span>' : '') + '</span><span>' + api.fmt(row.v) + '</span></div>';
    }
    for (const extra of sum.extras) {
      html += '<div class="hl soft"><span>' + esc(extra[0]) + '</span><span>+' + api.fmt(extra[1]) + '</span></div>';
    }
    html += '<div class="stat"><span>Depth reached</span><b>' + sum.depth + 'm' + (sum.record ? ' (record)' : '') + '</b></div>';
    html += '<div class="stat"><span>Best combo</span><b>x' + sum.maxCombo + '</b></div>';
    html += '<div class="stat"><span>Fish lost to hazards</span><b>' + sum.lost + '</b></div>';
    html += '<div class="stat"><span>Best haul ever</span><b>' + api.fmt(sum.bestHaul) + '</b></div>';
    box.innerHTML = html;
    $('sumTot').textContent = '+' + api.fmt(sum.total) + ' coins';
    const notes = sum.rows.length ? sum.notes : sum.notes.slice(1);
    $('sumNote').textContent = notes.join(' ');
  }

  function buy(key) {
    const u = UPGRADES[key];
    const lv = save.up[key];
    if (lv >= u.vals.length - 1) return;
    const cost = u.cost[lv];
    if (cost == null || save.coins < cost) return;
    save.coins -= cost;
    save.up[key] = lv + 1;
    saveGame(save);
    audio.play('buy');
    toast(u.name + ' upgraded: ' + u.f(upgradeValue(save, key)));
    renderGear();
  }

  function hintText() {
    const s = api.sim;
    if (s.paused) return '';
    if (s.mode === 'descent' && (s.tutorial || save.casts < 2) && s.modeT < 7) {
      return 'Drag left or right to steer. Dodge the fish.';
    }
    if (s.mode === 'ascent' && s.modeT < 2.6 && (s.tutorial || save.casts < 3)) {
      return 'Reeling up. Steer into fish to hook them.';
    }
    if (s.mode === 'toss' && s.toss.some(t => t.on && !t.done && !t.tap)) return 'Tap each fish before it lands.';
    if (s.mode === 'toss' && !s.toss.length && s.modeT > 0.25) return 'Empty hook.';
    return '';
  }

  function sync() {
    const s = api.sim;
    const playing = isPlaying();
    if (s.mode === 'summary' && current !== 'sum') show('sum');
    if (s.mode === 'dock' && (current === 'pause' || current === 'play')) show('dock');
    if (playing && current !== 'pause' && current !== 'sum' && !s.paused && current !== 'play') show('play');

    const showHud = playing && !s.paused && current === 'play';
    $('touch').style.pointerEvents = showHud ? 'auto' : 'none';
    $('hud').hidden = !showHud;
    $('hZone').hidden = !showHud;

    if (playing) {
      const depth = Math.max(0, Math.round(s.hook.depth));
      $('hDepth').textContent = depth + 'm';
      $('hCatch').textContent = s.hooked.length + '/' + s.cap;
      $('hCatch').classList.toggle('full', s.hooked.length >= s.cap && s.mode !== 'drop');
      $('hCoins').textContent = '+' + api.fmt(s.coinGot);
      const arm = $('hArm');
      arm.hidden = !(s.mode === 'descent' && s.armor > 0);
      arm.textContent = 'Shield ' + s.armor;
      const zone = zoneAt(Math.max(0, s.hook.depth));
      $('hZone').textContent = zone.name;
    }

    const hint = $('hint');
    const text = hintText();
    hint.textContent = text;
    hint.hidden = !text;

    const banner = $('banner');
    if (s.banner && playing && !s.paused) {
      banner.hidden = false;
      const a = Math.max(0, Math.min(1, Math.min(s.banner.t, 2.5 - s.banner.t) * 2));
      banner.style.opacity = String(a);
      $('bSub').textContent = (s.banner.first ? 'New zone, ' : '') + s.banner.min + 'm';
      $('bName').textContent = s.banner.name;
    } else {
      banner.hidden = true;
    }

    const dpr = fx.width / Math.max(1, world.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, world.width, world.height);
    if (!playing && s.mode !== 'toss') return;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const q of s.texts) {
      const p = world.project(q.x, q.y, q.z || 0);
      if (p.behind) continue;
      ctx.font = '900 ' + q.size + 'px "Trebuchet MS", sans-serif';
      const half = Math.min(world.width * 0.46, ctx.measureText(q.text).width / 2 + 10);
      const x = Math.max(half, Math.min(world.width - half, p.x));
      const y = Math.max(36, Math.min(world.height - 24, p.y));
      ctx.globalAlpha = Math.max(0, Math.min(1, (q.life / q.max) * 1.35));
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,10,24,0.78)';
      ctx.strokeText(q.text, x, y);
      ctx.fillStyle = q.color;
      ctx.fillText(q.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function fail(err) {
    const el = $('boot');
    el.hidden = false;
    el.textContent = 'This browser could not start the 3D view. Try another browser with WebGL turned on.';
    if (err && err.message) el.dataset.reason = err.message;
  }

  $('tStart').addEventListener('click', () => {
    audio.init();
    audio.play('click');
    api.goDock();
    show('dock');
  });
  $('tHelp').addEventListener('click', () => {
    audio.init();
    audio.play('click');
    helpFrom = 'title';
    show('help');
  });
  $('dCast').addEventListener('click', () => {
    audio.init();
    audio.play('click');
    api.cast();
    show('play');
  });
  $('dGear').addEventListener('click', () => {
    audio.play('click');
    show('gear');
  });
  $('dHelp').addEventListener('click', () => {
    audio.play('click');
    helpFrom = 'dock';
    show('help');
  });
  $('gList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-up]');
    if (!b || b.disabled) return;
    buy(b.dataset.up);
  });
  document.querySelectorAll('[data-back]').forEach((b) => {
    b.addEventListener('click', () => {
      audio.play('click');
      if (current === 'help' && helpFrom === 'title') {
        show('title');
        return;
      }
      if (api.sim.mode !== 'dock' && api.sim.mode !== 'title') api.goDock();
      show('dock');
    });
  });
  $('bPause').addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    if (!isPlaying()) return;
    api.sim.paused = true;
    audio.play('click');
    show('pause');
  });
  $('pRes').addEventListener('click', () => {
    api.sim.paused = false;
    audio.play('click');
    show('play');
  });
  $('pQuit').addEventListener('click', () => {
    audio.play('click');
    api.abandon();
    show('dock');
  });
  $('sumGo').addEventListener('click', () => {
    audio.play('click');
    api.goDock();
    show('dock');
  });
  $('bMute').addEventListener('click', () => {
    audio.init();
    audio.setMuted(!save.muted);
    saveGame(save);
    paintMute();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isPlaying() && !api.sim.paused) {
      api.sim.paused = true;
      show('pause');
    }
  });

  paintMute();
  renderTitle();
  show('title');

  return { show, sync, fail, toast, paintMute };
}
