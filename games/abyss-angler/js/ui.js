import {
  BOATS, PERK_KEYS, PERKS, REGIONS, SKILL_DEFS, SKILL_KEYS, SKINS, SPECIES, TRAPS, UPGRADES, UPGRADE_KEYS, ZONES,
  derbyTargets, fmtKg, legendRoster, loggedSpecies, medalName, perkValue, regionById, regionCaught, speciesIn, unlockText, upgradeValue, zoneAt
} from './data.js?v=aa3-p5';
import { saveGame } from './save.js?v=aa3-p5';
import { skillState, sweetBand, triggerSkill } from './phase2.js?v=aa3-p5';
import { bumpContracts, buyBoat, buyLure, claimContract, ensureContracts, refreshUnlocks, rollDerbyDay } from './phase3.js?v=aa3-p5';
import {
  achievementState, applyPerks, buyPerk, claimAchievement, deployTrap, haulTrap,
  readyTrapCount, redeployTrap, trapFill, trapReady, trapSlots
} from './phase4.js?v=aa3-p5';
import { regionBoard } from './phase5.js?v=aa3-p5';
import { createAquarium } from './aquarium.js?v=aa3-p5';
import { phase3 } from './future.js?v=aa3-p5';

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function createUI({ save, audio, api, world }) {
  const screens = ['sTitle', 'sDock', 'sGear', 'sHelp', 'sPause', 'sSum', 'sJournal', 'sTank', 'sLooks', 'sDerby', 'sJobs', 'sTraps', 'sAch', 'sHaul', 'sMap'];
  const fx = $('fx');
  const ctx = fx.getContext('2d');
  let toastTimer = 0;
  let current = 'title';
  let helpFrom = 'title';
  let aquarium = null;
  let tankSpecies = null;
  let haulResult = null;
  let mapFrom = 'dock';
  let mapPick = 'atoll';
  let jReg = 'all';
  const sweet = sweetBand();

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
    if (current === 'journal') renderJournal();
    if (current === 'looks') renderLooks();
    if (current === 'derby') renderDerby();
    if (current === 'jobs') renderJobs();
    if (current === 'traps') renderTraps();
    if (current === 'ach') renderAch();
    if (current === 'haul') renderHaul();
    if (current === 'map') renderMap();
    if (current === 'tank') openTank();
    if (current !== 'tank' && aquarium) aquarium.close();
  }

  function screenId(name) {
    return {
      title: 'sTitle',
      dock: 'sDock',
      gear: 'sGear',
      help: 'sHelp',
      pause: 'sPause',
      sum: 'sSum',
      journal: 'sJournal',
      tank: 'sTank',
      looks: 'sLooks',
      derby: 'sDerby',
      jobs: 'sJobs',
      traps: 'sTraps',
      ach: 'sAch',
      haul: 'sHaul',
      map: 'sMap'
    }[name] || '';
  }

  function isPlaying() {
    return ['drop', 'descent', 'ascent', 'toss', 'tension', 'dive', 'rise'].includes(api.sim.mode);
  }

  function isDiving() {
    return api.sim.mode === 'dive' || api.sim.mode === 'rise';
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
    const legends = legendRoster();
    const moored = regionById(save.region || 'atoll').name;
    $('tRegion').textContent = 'Moored at ' + moored;
    if (save.casts) {
      el.textContent = 'Best haul ' + api.fmt(save.bestHaul) + ', deepest ' + Math.round(save.maxDepth) + 'm, ' + loggedSpecies(save) + '/' + SPECIES.length + ' species, ' + legendCount() + '/' + legends + ' legends';
    } else {
      el.textContent = SPECIES.length + ' species, ' + REGIONS.length + ' regions, ' + legends + ' legends to find';
    }
  }

  function legendCount() {
    let n = 0;
    for (const id in save.legends) if (save.legends[id]) n++;
    return n;
  }

  function renderDock() {
    $('dRegion').textContent = regionById(save.region || 'atoll').name;
    $('dCoins').textContent = api.fmt(save.coins) + ' coins, ' + api.fmt(save.pearls || 0) + ' pearls';
    $('dCastN').textContent = 'Cast ' + (save.casts + 1);
    $('dLine').textContent = 'Line ' + upgradeValue(save, 'line') + 'm, rack ' + upgradeValue(save, 'hook');
    $('dRec').textContent = 'Deepest ' + Math.round(save.maxDepth) + 'm';
    $('dLog').textContent = 'Species ' + loggedSpecies(save) + '/' + SPECIES.length + ', legends ' + legendCount() + '/' + legendRoster();
    const derbyOn = !!(save.derby && save.derby.runOn);
    $('dCast').textContent = derbyOn ? ('DERBY CAST ' + ((save.derby.runCast | 0) + 1) + '/3') : 'CAST LINE';
    const note = $('dDerbyNote');
    if (derbyOn) {
      note.hidden = false;
      note.textContent = 'Derby in progress. Score so far ' + api.fmt(save.derby.runScore || 0) + '. Leave it from the derby screen if you want a normal cast.';
    } else note.hidden = true;
    const cheap = UPGRADE_KEYS.some(k => {
      const u = UPGRADES[k];
      return save.up[k] < u.cost.length && u.cost[save.up[k]] <= save.coins;
    }) || SKILL_KEYS.some(k => {
      const lv = save.skills[k] | 0;
      const cost = SKILL_DEFS[k].cost[lv];
      return cost != null && cost <= save.coins;
    });
    $('dGear').innerHTML = cheap ? 'Gear Shop<br><span class="ready">Upgrade ready</span>' : 'Gear Shop<br><span class="muted">Gear and skills</span>';
    const jobsReady = (save.contracts || []).some(c => c && c.done);
    $('dJobs').innerHTML = jobsReady ? 'Contracts<br><span class="ready">Reward ready</span>' : 'Contracts<br><span class="muted">3 missions</span>';
    const trapsReady = readyTrapCount(save) > 0;
    $('dTraps').innerHTML = trapsReady ? 'Traps<br><span class="ready">Haul ready</span>' : 'Traps<br><span class="muted">Seafloor gear</span>';
    const achReady = achievementState(save).some(a => a.earned && !a.claimed);
    $('dAch').innerHTML = achReady ? 'Achievements<br><span class="ready">Reward ready</span>' : 'Achievements<br><span class="muted">Badges and stats</span>';
    $('dFirst').hidden = save.casts !== 0;
  }

  function renderGear() {
    $('gCoins').textContent = api.fmt(save.coins) + ' coins, ' + api.fmt(save.pearls || 0) + ' pearls';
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
    const skills = $('sList');
    skills.innerHTML = '';
    for (const key of SKILL_KEYS) {
      const def = SKILL_DEFS[key];
      const lv = save.skills[key] | 0;
      const max = def.cost.length;
      const card = document.createElement('article');
      card.className = 'card';
      const dots = [1, 2, 3].map(i => '<i class="' + (i <= lv ? 'on' : '') + '"></i>').join('');
      let action = '<span class="max">MAX</span>';
      if (lv < max) {
        const cost = def.cost[lv];
        const label = lv === 0 ? 'Unlock ' + api.fmt(cost) : api.fmt(cost);
        action = '<button class="buy" data-skill-up="' + key + '"' + (save.coins < cost ? ' disabled' : '') + '>' + label + '</button>';
      }
      const rank = lv ? 'Lv ' + lv : 'Locked';
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(def.name) + '</b> <span class="muted">' + rank + '</span><div class="muted">' + esc(def.d) + '</div><div class="dots">' + dots + '</div></div>' + action + '</div>';
      skills.appendChild(card);
    }
    renderPerks();
  }

  function renderPerks() {
    const root = $('pList');
    root.innerHTML = '';
    for (const key of PERK_KEYS) {
      const p = PERKS[key];
      const lv = (save.perks && save.perks[key]) | 0;
      const max = p.vals.length - 1;
      const card = document.createElement('article');
      card.className = 'card';
      const dots = p.vals.map((_, i) => '<i class="' + (i <= lv ? 'on' : '') + '"></i>').join('');
      const cur = esc(p.f(perkValue(save, key)));
      let action = '<span class="max">MAX</span>';
      if (lv < max) {
        const cost = p.cost[lv];
        action = '<button class="buy" data-perk="' + key + '"' + ((save.pearls || 0) < cost ? ' disabled' : '') + '>' + cost + ' pearls</button>';
      }
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(p.name) + '</b> <span class="muted">' + cur + '</span><div class="muted">' + esc(p.d) + '</div><div class="dots">' + dots + '</div></div>' + action + '</div>';
      root.appendChild(card);
    }
  }

  function appendSpecies(list, regionId) {
    const roster = speciesIn(regionId);
    for (let z = 0; z < ZONES.length; z++) {
      const group = roster.filter(sp => sp.z === z);
      if (!group.length) continue;
      const head = document.createElement('div');
      head.className = 'zh';
      head.textContent = ZONES[z].name;
      list.appendChild(head);
      for (const sp of group) {
        const n = save.jr[sp.id] | 0;
        const rec = save.records[sp.id];
        if (!n) {
          const row = document.createElement('div');
          row.className = 'jrow locked';
          row.innerHTML = '<span class="sil unknown" style="background:' + sp.c1 + '"></span><span><b>Unknown</b><small>' + esc(ZONES[z].short) + '</small></span>';
          list.appendChild(row);
        } else {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'jrow';
          row.dataset.sp = sp.id;
          const best = rec && rec.w ? ('best ' + fmtKg(rec.w) + ', best ' + api.fmt(rec.v || 0) + ' coins') : 'best not logged yet';
          row.innerHTML = '<span class="sil" style="background:' + sp.c1 + '"></span><span><b>' + esc(sp.name) + '</b><small>' + (sp.leg ? 'Legend. ' : '') + 'Caught ' + n + ', ' + best + '</small></span>';
          list.appendChild(row);
        }
      }
    }
  }

  function renderJournal() {
    refreshUnlocks(save);
    const caught = loggedSpecies(save);
    $('jCount').textContent = caught + '/' + SPECIES.length + ' species logged, ' + legendCount() + '/' + legendRoster() + ' legends';
    const tabs = $('jTabs');
    tabs.innerHTML = '';
    const choices = [{ id: 'all', label: 'All ' + caught + '/' + SPECIES.length }].concat(REGIONS.map(r => {
      const total = speciesIn(r.id).length;
      return { id: r.id, label: r.short + ' ' + regionCaught(save, r.id) + '/' + total };
    }));
    for (const choice of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.jreg = choice.id;
      b.className = choice.id === jReg ? 'on' : '';
      b.textContent = choice.label;
      b.setAttribute('aria-pressed', choice.id === jReg ? 'true' : 'false');
      tabs.appendChild(b);
    }
    const list = $('jList');
    list.innerHTML = '';
    const regions = jReg === 'all' ? REGIONS : REGIONS.filter(r => r.id === jReg);
    for (const region of regions) {
      const head = document.createElement('div');
      head.className = 'zh reg';
      const total = speciesIn(region.id).length;
      head.textContent = region.name + ' ' + regionCaught(save, region.id) + '/' + total;
      list.appendChild(head);
      appendSpecies(list, region.id);
    }
  }

  function renderMap() {
    const board = regionBoard(save);
    if (!board.some(r => r.id === mapPick)) mapPick = (save.region || 'atoll');
    for (const card of board) {
      const isle = document.querySelector('.isle[data-region="' + card.id + '"]');
      if (!isle) continue;
      isle.classList.toggle('on', card.id === mapPick);
      isle.classList.toggle('locked', !card.open);
      const pick = isle.querySelector('[data-pick]');
      if (pick) {
        pick.querySelector('b').textContent = card.name;
        const lock = pick.querySelector('.isle-lock');
        const stat = pick.querySelector('.isle-stat');
        if (lock) lock.textContent = card.here ? 'Moored' : card.open ? 'Open' : card.met ? 'Ready' : 'Locked';
        if (stat) stat.textContent = card.caught + '/' + card.total + ' species';
      }
      const sail = isle.querySelector('[data-sail]');
      if (sail) {
        sail.textContent = card.here ? 'Moored' : 'Sail Here';
        sail.classList.toggle('off', !card.met && !card.open);
      }
    }
    const card = board.find(r => r.id === mapPick) || board[0];
    let status = 'The boat is moored in this water.';
    if (!card.here && card.open) status = 'Open water. Sail Here crosses over.';
    else if (!card.open && card.met) status = 'Ready to unlock. Sail Here opens it.';
    else if (!card.open) status = 'Locked until you ' + card.need + '.';
    $('mapDetail').innerHTML = '<b>' + esc(card.name) + '</b><div class="muted">' + esc(card.blurb) + '</div>'
      + '<div class="stat"><span>Species</span><b>' + card.caught + '/' + card.total + '</b></div>'
      + '<div class="stat"><span>Legend</span><b>' + card.legends + '/' + card.legendTotal + '</b></div>'
      + '<p class="muted">' + esc(status) + '</p>';
    const go = $('mapSail');
    go.textContent = card.here ? 'Moored here' : 'Sail Here';
    go.classList.toggle('off', card.here || (!card.open && !card.met));
  }

  function sailRequested(id) {
    const res = api.sailTo(id);
    if (!res || !res.ok) {
      if (res && res.reason === 'locked') toast('Need to ' + res.need);
      else if (res && res.reason === 'here') toast('Already moored in ' + res.name);
      else if (res && res.reason === 'busy') toast('Finish this cast first');
      else toast('That water is closed');
      if (current === 'map') renderMap();
      return;
    }
    audio.play('click');
  }

  function tankView() {
    if (!aquarium) aquarium = createAquarium($('tank'));
    return aquarium;
  }

  function openTank() {
    const sp = tankSpecies;
    const view = tankView();
    if (!sp || !view.ok) {
      $('tankMeta').textContent = 'The tank view could not start in this browser.';
      return;
    }
    $('tankTitle').textContent = sp.name;
    const n = save.jr[sp.id] | 0;
    const rec = save.records[sp.id];
    const bits = ['Caught ' + n];
    if (rec && rec.w) bits.push('best ' + fmtKg(rec.w));
    if (rec && rec.v) bits.push('best ' + api.fmt(rec.v) + ' coins');
    $('tankMeta').textContent = bits.join(', ');
    view.resize();
    view.open(sp);
  }

  function renderLooks() {
    refreshUnlocks(save);
    $('lookCoins').textContent = api.fmt(save.coins) + ' coins, ' + api.fmt(save.pearls || 0) + ' pearls';
    fillLooks($('lookBoats'), BOATS, save.ownedBoats, save.boat, 'data-boat');
    fillLooks($('lookLures'), SKINS, save.ownedLures, save.skin, 'data-lure');
  }

  function fillLooks(root, items, owned, equipped, attr) {
    root.innerHTML = '';
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'card';
      const has = owned.includes(item.id);
      let action;
      if (equipped === item.id) action = '<span class="max">Equipped</span>';
      else if (has) action = '<button class="buy" ' + attr + '="' + item.id + '">Equip</button>';
      else if (item.coins > 0) action = '<button class="buy" ' + attr + '="' + item.id + '"' + (save.coins < item.coins ? ' disabled' : '') + '>' + api.fmt(item.coins) + '</button>';
      else if (item.pearls > 0) action = '<button class="buy" ' + attr + '="' + item.id + '"' + ((save.pearls || 0) < item.pearls ? ' disabled' : '') + '>' + item.pearls + ' pearls</button>';
      else action = '<span class="muted">' + esc(unlockText(item.unlock)) + '</span>';
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(item.name) + '</b><div class="muted">' + esc(item.blurb || '') + '</div></div>' + action + '</div>';
      root.appendChild(card);
    }
  }

  function renderDerby() {
    rollDerbyDay(save);
    const targets = (save.derby && save.derby.targets) || derbyTargets(upgradeValue(save, 'line'));
    const best = save.derby.best | 0;
    const medal = save.derby.medal || '';
    const box = $('derbyMedals');
    box.innerHTML = ['bronze', 'silver', 'gold'].map(id => {
      const on = medal === id;
      return '<div class="medal' + (on ? ' on' : '') + '">' + medalName(id) + '<span>' + api.fmt(targets[id]) + '</span></div>';
    }).join('');
    const run = save.derby.runOn;
    $('derbyCard').innerHTML = '<div class="stat"><span>Today\'s best</span><b>' + api.fmt(best) + '</b></div>'
      + '<div class="stat"><span>All-time best</span><b>' + api.fmt(save.bestDerby || 0) + '</b></div>'
      + '<div class="stat"><span>Medal</span><b>' + medalName(medal) + '</b></div>'
      + (run ? '<p class="muted">Cast ' + ((save.derby.runCast | 0) + 1) + ' of 3 is next. Score so far ' + api.fmt(save.derby.runScore || 0) + '.</p>' : '');
    $('derbyGo').textContent = run ? 'Continue derby' : 'Start Derby';
    $('derbyLeave').hidden = !run;
  }

  function renderJobs() {
    ensureContracts(save);
    const list = $('jobList');
    list.innerHTML = '';
    (save.contracts || []).forEach((c, i) => {
      const card = document.createElement('article');
      card.className = 'card job';
      const p = c.kind === 'depth' ? Math.floor(c.progress || 0) : (c.progress | 0);
      const pct = Math.max(0, Math.min(100, (p / Math.max(1, c.goal)) * 100));
      const reward = api.fmt(c.coins) + ' coins' + (c.pearls ? ', ' + c.pearls + (c.pearls === 1 ? ' pearl' : ' pearls') : '');
      const btn = c.done ? '<button class="buy" data-claim="' + i + '">Claim</button>' : '<span class="muted">' + p + '/' + c.goal + '</span>';
      card.innerHTML = '<div class="grow"><b>' + esc(c.text) + '</b><small>' + reward + '</small><div class="bar"><span style="width:' + pct + '%"></span></div></div>' + btn;
      list.appendChild(card);
    });
  }

  function renderTraps() {
    $('trapCoins').textContent = api.fmt(save.coins) + ' coins, ' + api.fmt(save.pearls || 0) + ' pearls. Slots ' + ((save.traps && save.traps.length) || 0) + '/' + trapSlots(save);
    const list = $('trapList');
    list.innerHTML = '';
    const now = Date.now();
    const deployed = save.traps || [];
    if (!deployed.length) {
      const empty = document.createElement('p');
      empty.className = 'muted center';
      empty.textContent = 'No traps in the water.';
      list.appendChild(empty);
    }
    for (const trap of deployed) {
      const def = TRAPS.find(t => t.id === trap.kind);
      const card = document.createElement('article');
      card.className = 'card';
      const ready = trapReady(trap, save.casts | 0, now);
      const fill = Math.round(trapFill(trap, save.casts | 0, now) * 100);
      const casts = Math.max(0, (save.casts | 0) - (trap.castAt | 0));
      let action = '<span class="muted">Soaking</span>';
      if (trap.held) action = '<button class="buy" data-redeploy="' + trap.uid + '">Redeploy</button>';
      else if (ready) action = '<button class="buy" data-haul="' + trap.uid + '">Haul</button>';
      const where = (def && def.region) ? regionById(def.region).name : (ZONES[trap.zone] ? ZONES[trap.zone].name : '');
      const status = trap.held ? 'Hauled. Drop it again for free.' : ('Casts ' + Math.min(casts, trap.needCasts) + '/' + trap.needCasts);
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(def ? def.name : trap.kind) + '</b><div class="muted">' + esc(where) + '. ' + status + '</div><div class="bar"><span style="width:' + fill + '%"></span></div></div>' + action + '</div>';
      list.appendChild(card);
    }
    const shop = $('trapShop');
    shop.innerHTML = '';
    for (const def of TRAPS) {
      const card = document.createElement('article');
      card.className = 'card';
      const open = def.region ? (save.regions || []).includes(def.region) : (save.zones || []).includes(def.zone);
      const place = def.region ? regionById(def.region).name : (ZONES[def.zone] ? ZONES[def.zone].short : 'zone');
      const full = deployed.length >= trapSlots(save);
      let action;
      if (!open) action = '<span class="muted">Unlock ' + esc(place) + '</span>';
      else action = '<button class="buy" data-trap="' + def.id + '"' + (save.coins < def.cost || full ? ' disabled' : '') + '>' + api.fmt(def.cost) + '</button>';
      card.innerHTML = '<div class="row"><div class="grow"><b>' + esc(def.name) + '</b><div class="muted">' + esc(def.blurb) + '. Ready after ' + def.casts + ' casts or ' + def.minutes + ' min.</div></div>' + action + '</div>';
      shop.appendChild(card);
    }
  }

  function renderHaul() {
    const res = haulResult;
    if (!res) return;
    $('haulTitle').textContent = res.name;
    let html = '';
    for (const c of res.catches) {
      const gems = c.pearls ? ', ' + c.pearls + (c.pearls === 1 ? ' pearl' : ' pearls') : '';
      html += '<div class="hl"><span>' + c.n + ' x ' + esc(c.name) + '</span><span>' + api.fmt(c.coins) + gems + '</span></div>';
    }
    html += '<div class="stat"><span>Coins</span><b>' + api.fmt(res.coins) + '</b></div>';
    html += '<div class="stat"><span>Pearls</span><b>' + api.fmt(res.pearls) + '</b></div>';
    if (res.yieldMul > 1.01) html += '<p class="muted">Extra trap yield is applied.</p>';
    $('haulBody').innerHTML = html;
  }

  function renderAch() {
    const legends = legendRoster();
    const bits = [
      ['Casts', String(save.casts | 0)],
      ['Deepest', Math.round(save.maxDepth || 0) + 'm'],
      ['Best haul', api.fmt(save.bestHaul || 0)],
      ['Species', loggedSpecies(save) + '/' + SPECIES.length],
      ['Legends', legendCount() + '/' + legends],
      ['Traps hauled', String((save.stats && save.stats.trapsHauled) || 0)],
      ['Treasure dives', String((save.stats && save.stats.treasureDives) || 0)],
      ['Pearls', api.fmt(save.pearls || 0)]
    ];
    $('achStats').innerHTML = bits.map(row => '<div class="stat"><span>' + row[0] + '</span><b>' + row[1] + '</b></div>').join('');
    const list = $('achList');
    list.innerHTML = '';
    for (const a of achievementState(save)) {
      const card = document.createElement('article');
      card.className = 'card job';
      const reward = api.fmt(a.coins) + ' coins' + (a.pearls ? ', ' + a.pearls + (a.pearls === 1 ? ' pearl' : ' pearls') : '');
      let btn = '<span class="muted">In progress</span>';
      if (a.claimed) btn = '<span class="max">Claimed</span>';
      else if (a.earned) btn = '<button class="buy" data-ach="' + a.id + '">Claim</button>';
      card.innerHTML = '<div class="grow"><b>' + esc(a.name) + '</b><small>' + esc(a.d) + '. ' + reward + '</small></div>' + btn;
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
    if (sum.derby && !sum.derby.done) $('sumGo').textContent = 'Next derby cast';
    else if (sum.derby && sum.derby.done) $('sumGo').textContent = 'Derby results';
    else $('sumGo').textContent = 'Continue';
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

  function buySkill(key) {
    const def = SKILL_DEFS[key];
    if (!def) return;
    const lv = save.skills[key] | 0;
    if (lv >= def.cost.length) return;
    const cost = def.cost[lv];
    if (save.coins < cost) return;
    save.coins -= cost;
    save.skills[key] = lv + 1;
    saveGame(save);
    audio.play('buy');
    toast(def.name + ' is now level ' + (lv + 1));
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
    if ((s.mode === 'dive' || s.mode === 'rise') && s.modeT < 3.6) {
      return s.mode === 'rise' ? 'Ascending. The haul banks when you reach the boat.' : 'Drag to steer the bell. Boost burns oxygen faster.';
    }
    if (s.mode === 'toss' && s.toss.some(t => t.on && !t.done && !t.tap)) return 'Tap each fish before it lands.';
    if (s.mode === 'toss' && !s.toss.length && s.modeT > 0.25) return 'Empty hook.';
    return '';
  }

  function sync() {
    const s = api.sim;
    const playing = isPlaying();
    if (s.mode === 'summary' && current !== 'sum') show('sum');
    if (s.mode === 'dock' && (current === 'pause' || current === 'play' || current === 'sail')) show('dock');
    if (s.mode === 'sail' && current !== 'sail') {
      current = 'sail';
      for (const id of screens) $(id).hidden = true;
      $('hud').hidden = true;
      $('hZone').hidden = true;
      $('skills').hidden = true;
      $('diveBtns').hidden = true;
      $('tension').hidden = true;
      $('hint').hidden = true;
      $('banner').hidden = true;
      $('touch').style.pointerEvents = 'none';
    }
    const sailOver = $('sailOver');
    if (sailOver) {
      sailOver.hidden = s.mode !== 'sail';
      if (s.mode === 'sail') $('sailName').textContent = 'Sailing to ' + ((s.sail && s.sail.name) || 'new water');
    }
    if (playing && current !== 'pause' && current !== 'sum' && !s.paused && current !== 'play') show('play');

    const showHud = playing && !s.paused && current === 'play';
    $('touch').style.pointerEvents = showHud ? 'auto' : 'none';
    $('hud').hidden = !showHud;
    $('hZone').hidden = !showHud;
    const skillRow = $('skills');
    const showSkills = showHud && (s.mode === 'descent' || s.mode === 'ascent');
    skillRow.hidden = !showSkills;
    if (showSkills) paintSkills();
    const diving = showHud && isDiving();
    $('diveBtns').hidden = !diving;
    $('o2').hidden = !diving;
    if (current === 'pause') {
      $('pQuit').textContent = isDiving() ? 'Abandon Dive' : 'Abandon Cast';
      $('pNote').textContent = isDiving() ? 'Abandoning loses this dive\'s haul.' : 'Abandoning loses the fish on the hook.';
    }
    const tension = $('tension');
    const showFight = showHud && s.mode === 'tension' && s.tension;
    tension.hidden = !showFight;
    if (showFight) paintTension(s.tension);

    if (playing) {
      const depth = Math.max(0, Math.round(s.hook.depth));
      $('hDepth').textContent = depth + 'm';
      const divingNow = isDiving() && s.dive;
      if (divingNow) {
        $('hCatch').textContent = s.dive.bag.length + ' loot';
        $('hCatch').classList.remove('full');
        $('hCoins').textContent = '+' + api.fmt(s.dive.coins || 0);
        const pct = Math.max(0, Math.min(1, s.dive.o2 / Math.max(1, s.dive.o2Max)));
        $('o2fill').style.width = (pct * 100) + '%';
        $('o2fill').style.background = pct < 0.28 ? '#ff8d9a' : pct < 0.55 ? '#ffd76a' : '#8affc8';
        $('o2label').textContent = 'O2 ' + Math.round(pct * 100) + '%';
      } else {
        $('hCatch').textContent = s.hooked.length + '/' + s.cap;
        $('hCatch').classList.toggle('full', s.hooked.length >= s.cap && s.mode !== 'drop');
        $('hCoins').textContent = '+' + api.fmt(s.coinGot);
      }
      const arm = $('hArm');
      arm.hidden = !(s.mode === 'descent' && s.armor > 0);
      arm.textContent = 'Shield ' + s.armor;
      const zone = zoneAt(Math.max(0, s.hook.depth));
      $('hRegion').textContent = regionById(save.region || 'atoll').name;
      $('hZoneName').textContent = zone.name;
      const frenzy = $('hFrenzy');
      frenzy.hidden = !(s.frenzy > 0);
      if (s.frenzy > 0) frenzy.textContent = 'Frenzy x' + (s.frenzyMul || 2);
      const combo = $('combo');
      const showCombo = s.combo >= 1 && (s.mode === 'ascent' || s.mode === 'toss') && !s.paused;
      combo.hidden = !showCombo;
      if (showCombo) {
        combo.textContent = 'COMBO x' + (s.combo + 1);
        combo.classList.toggle('pop', s.comboFlash > 0.2);
      }
    } else {
      $('hFrenzy').hidden = true;
      $('combo').hidden = true;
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

    if (current === 'tank' && aquarium && aquarium.ok) {
      aquarium.resize();
      aquarium.frame(performance.now());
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

  function paintSkills() {
    const states = skillState();
    for (const st of states) {
      const btn = document.querySelector('.skill[data-skill="' + st.id + '"]');
      if (!btn) continue;
      btn.hidden = st.level < 1;
      const small = btn.querySelector('small');
      const meter = btn.querySelector('i');
      const hot = st.active > 0 || st.armed;
      btn.classList.toggle('ready', st.level > 0 && st.cd <= 0 && !hot);
      btn.classList.toggle('on', hot);
      if (hot) small.textContent = st.armed ? 'Armed' : 'On';
      else if (st.cd > 0) small.textContent = Math.ceil(st.cd) + 's';
      else small.textContent = 'Ready';
      const pct = st.cdMax > 0 ? Math.max(0, Math.min(1, st.cd / st.cdMax)) : 0;
      meter.style.height = (pct * 100) + '%';
    }
  }

  function paintTension(tn) {
    $('tnName').textContent = tn.name || 'Legend';
    const live = sweetBand();
    sweet.lo = live.lo;
    sweet.hi = live.hi;
    const sweetEl = document.querySelector('#tnBar .tsweet');
    if (sweetEl) {
      sweetEl.style.left = (sweet.lo * 100) + '%';
      sweetEl.style.width = ((sweet.hi - sweet.lo) * 100) + '%';
    }
    const sweetNow = tn.v >= sweet.lo && tn.v <= sweet.hi;
    $('tnBar').classList.toggle('hot', sweetNow);
    $('tnHint').textContent = tn.v > sweet.hi ? 'Release to give line.' : tn.v < sweet.lo ? 'Hold to reel.' : 'Sweet spot. Keep it here.';
    $('tnKnob').style.left = (tn.v * 100) + '%';
    $('tnBar').style.borderColor = tn.v > 0.9 ? '#ff8d9a' : sweetNow ? '#8affc8' : 'rgba(160, 220, 255, 0.28)';
    const pct = Math.max(0, Math.min(1, tn.good / Math.max(0.2, tn.need)));
    $('tnFill').style.width = (pct * 100) + '%';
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
  $('tMap').addEventListener('click', () => {
    audio.init();
    audio.play('click');
    mapFrom = 'title';
    mapPick = save.region || 'atoll';
    show('map');
  });
  $('dMap').addEventListener('click', () => {
    audio.play('click');
    mapFrom = 'dock';
    mapPick = save.region || 'atoll';
    show('map');
  });
  function launchDive() {
    audio.init();
    const ok = api.startDive();
    if (!ok) return;
    show('play');
  }
  $('tDive').addEventListener('click', () => {
    audio.play('click');
    launchDive();
  });
  $('dDive').addEventListener('click', () => {
    audio.play('click');
    launchDive();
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
  $('dJournal').addEventListener('click', () => {
    audio.play('click');
    show('journal');
  });
  $('dLooks').addEventListener('click', () => {
    audio.play('click');
    show('looks');
  });
  $('dDerby').addEventListener('click', () => {
    audio.play('click');
    show('derby');
  });
  $('dJobs').addEventListener('click', () => {
    audio.play('click');
    show('jobs');
  });
  $('dTraps').addEventListener('click', () => {
    audio.play('click');
    show('traps');
  });
  $('dAch').addEventListener('click', () => {
    audio.play('click');
    show('ach');
  });
  $('derbyGo').addEventListener('click', () => {
    audio.init();
    audio.play('click');
    api.beginDerby();
    api.cast();
    show('play');
  });
  $('derbyLeave').addEventListener('click', () => {
    audio.play('click');
    api.leaveDerby();
    show('derby');
  });
  $('gList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-up]');
    if (!b || b.disabled) return;
    buy(b.dataset.up);
  });
  $('sList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-skill-up]');
    if (!b || b.disabled) return;
    buySkill(b.dataset.skillUp);
  });
  $('skills').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-skill]');
    if (!b) return;
    e.stopPropagation();
    e.preventDefault();
    audio.init();
    const ok = triggerSkill(b.dataset.skill, api.sim);
    if (!ok) {
      const st = skillState().find(s => s.id === b.dataset.skill);
      if (st && st.cd > 0) toast('Cooling down');
    } else audio.play('click');
  });
  $('jTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-jreg]');
    if (!b) return;
    jReg = b.dataset.jreg || 'all';
    audio.play('click');
    renderJournal();
  });
  const chart = $('chart');
  if (chart) {
    chart.addEventListener('click', (e) => {
      const sail = e.target.closest('[data-sail]');
      if (sail) {
        audio.init();
        sailRequested(sail.dataset.sail);
        return;
      }
      const pick = e.target.closest('[data-pick]');
      if (!pick) return;
      mapPick = pick.dataset.pick;
      audio.play('click');
      renderMap();
    });
  }
  $('mapSail').addEventListener('click', () => {
    audio.init();
    sailRequested(mapPick);
  });
  $('jList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sp]');
    if (!b) return;
    const sp = SPECIES.find(s => s.id === b.dataset.sp);
    if (!sp || !save.jr[sp.id]) return;
    audio.play('click');
    tankSpecies = sp;
    show('tank');
  });
  $('lookBoats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-boat]');
    if (!b || b.disabled) return;
    const res = buyBoat(save, b.dataset.boat);
    audio.play(res.ok ? 'buy' : 'click');
    if (!res.ok && res.reason === 'coins') toast('Need more coins');
    else if (!res.ok && res.reason === 'locked') toast(unlockText(BOATS.find(x => x.id === b.dataset.boat).unlock));
    else if (res.ok) toast(res.name + ' equipped');
    renderLooks();
  });
  $('lookLures').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lure]');
    if (!b || b.disabled) return;
    const res = buyLure(save, b.dataset.lure);
    audio.play(res.ok ? 'buy' : 'click');
    if (!res.ok && res.reason === 'pearls') toast('Need more pearls');
    else if (!res.ok && res.reason === 'coins') toast('Need more coins');
    else if (!res.ok && res.reason === 'locked') toast(unlockText(SKINS.find(x => x.id === b.dataset.lure).unlock));
    else if (res.ok) toast(res.name + ' lure equipped');
    renderLooks();
  });
  $('pList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-perk]');
    if (!b || b.disabled) return;
    const res = buyPerk(save, b.dataset.perk);
    audio.play(res.ok ? 'buy' : 'click');
    if (!res.ok && res.reason === 'pearls') toast('Need more pearls');
    else if (res.ok) toast(res.name + ' upgraded');
    renderGear();
  });
  $('trapShop').addEventListener('click', (e) => {
    const b = e.target.closest('[data-trap]');
    if (!b || b.disabled) return;
    const res = deployTrap(save, b.dataset.trap);
    audio.play(res.ok ? 'buy' : 'click');
    if (!res.ok && res.reason === 'coins') toast('Need more coins');
    else if (!res.ok && res.reason === 'slots') toast('Trap slots are full');
    else if (!res.ok && res.reason === 'zone') toast('That zone is still locked');
    else if (!res.ok && res.reason === 'region') toast('Unlock that region on the map');
    else if (res.ok) toast(res.name + ' deployed');
    renderTraps();
  });
  $('trapList').addEventListener('click', (e) => {
    const haul = e.target.closest('[data-haul]');
    if (haul) {
      const res = haulTrap(save, Number(haul.dataset.haul));
      if (!res) return;
      bumpContracts(save, 'trap', 1);
      haulResult = res;
      audio.play('claim');
      show('haul');
      return;
    }
    const again = e.target.closest('[data-redeploy]');
    if (!again) return;
    const res = redeployTrap(save, Number(again.dataset.redeploy));
    if (!res) return;
    audio.play('buy');
    toast(res.name + ' dropped again');
    renderTraps();
  });
  $('haulAgain').addEventListener('click', () => {
    if (!haulResult) return;
    const res = redeployTrap(save, haulResult.uid);
    audio.play('buy');
    if (res) toast(res.name + ' dropped again');
    show('traps');
  });
  $('haulOk').addEventListener('click', () => {
    audio.play('click');
    show('traps');
  });
  $('achList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ach]');
    if (!b) return;
    const reward = claimAchievement(save, b.dataset.ach);
    if (!reward) return;
    audio.play('claim');
    const extra = reward.pearls ? ' and ' + reward.pearls + (reward.pearls === 1 ? ' pearl' : ' pearls') : '';
    toast(reward.name + ': ' + api.fmt(reward.coins) + ' coins' + extra);
    renderAch();
  });
  $('jobList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-claim]');
    if (!b) return;
    const reward = claimContract(save, Number(b.dataset.claim));
    if (!reward) return;
    audio.play('claim');
    const extra = reward.pearls ? ' and ' + reward.pearls + (reward.pearls === 1 ? ' pearl' : ' pearls') : '';
    toast('Claimed ' + api.fmt(reward.coins) + ' coins' + extra);
    renderJobs();
  });
  document.querySelectorAll('[data-back]').forEach((b) => {
    b.addEventListener('click', () => {
      audio.play('click');
      if (current === 'map') {
        show(mapFrom === 'title' ? 'title' : 'dock');
        return;
      }
      const dest = b.dataset.back;
      if (dest === 'journal') { show('journal'); return; }
      if (dest === 'dock') {
        if (api.sim.mode !== 'dock' && api.sim.mode !== 'title') api.goDock();
        show('dock');
        return;
      }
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
    const derby = api.sim.summary && api.sim.summary.derby;
    api.goDock();
    if (derby && derby.done) show('derby');
    else show('dock');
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

  const boostBtn = $('bBoost');
  function boostDown(e) {
    e.preventDefault();
    e.stopPropagation();
    audio.init();
    api.setBoost(true);
  }
  function boostUp(e) {
    if (e) e.stopPropagation();
    api.setBoost(false);
  }
  boostBtn.addEventListener('pointerdown', boostDown);
  boostBtn.addEventListener('pointerup', boostUp);
  boostBtn.addEventListener('pointercancel', boostUp);
  boostBtn.addEventListener('pointerleave', boostUp);
  $('bSurface').addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    audio.play('click');
    api.surface();
  });

  paintMute();
  applyPerks(save);
  ensureContracts(save);
  rollDerbyDay(save);
  renderTitle();
  show('title');
  phase3.openAquarium = () => show('journal');
  phase3.skinsEnabled = true;
  phase3.derbyEnabled = true;
  phase3.contractsEnabled = true;

  return {
    show, sync, fail, toast, paintMute,
    resize() { if (current === 'tank' && aquarium && aquarium.ok) aquarium.resize(); },
    tankYaw() { return aquarium ? aquarium.yaw : 0; },
    tankSample() { return aquarium ? aquarium.sample : null; }
  };
}
