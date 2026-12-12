import { BOATS, DEFAULT_SAVE, SAVE_KEY, SKILL_KEYS, SKINS, UPGRADES, UPGRADE_KEYS } from './data.js';

function blank() {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function num(v, min, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

function int(v, min) {
  return Math.floor(num(v, min, 0));
}

function idList(raw, allowed, always) {
  const out = [];
  const bag = Array.isArray(raw) ? raw : [];
  for (const id of bag) {
    if (typeof id === 'string' && allowed.includes(id) && !out.includes(id)) out.push(id);
  }
  for (const id of always) if (!out.includes(id)) out.unshift(id);
  return out;
}

export function loadSave() {
  const d = blank();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return d;
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return d;

    d.coins = int(o.coins, 0);
    d.pearls = int(o.pearls, 0);
    d.casts = int(o.casts, 0);
    d.maxDepth = num(o.maxDepth, 0, 0);
    d.bestHaul = int(o.bestHaul, 0);
    d.bestDerby = int(o.bestDerby, 0);
    d.earned = int(o.earned, 0);
    d.muted = !!o.muted;
    d.contractNext = int(o.contractNext, 0);

    const up = Object.assign({}, DEFAULT_SAVE.up, o.up || {});
    for (const k of UPGRADE_KEYS) {
      let n = Number(up[k]);
      if (!Number.isFinite(n)) n = 0;
      const max = UPGRADES[k].vals.length - 1;
      d.up[k] = Math.max(0, Math.min(max, n | 0));
    }

    const skills = Object.assign({}, DEFAULT_SAVE.skills, o.skills || {});
    for (const k of SKILL_KEYS) {
      let n = Number(skills[k]);
      if (!Number.isFinite(n)) n = DEFAULT_SAVE.skills[k] || 0;
      d.skills[k] = Math.max(0, Math.min(3, n | 0));
    }

    d.jr = {};
    if (o.jr && typeof o.jr === 'object' && !Array.isArray(o.jr)) {
      for (const id of Object.keys(o.jr)) {
        const v = o.jr[id];
        if (typeof v === 'number' && Number.isFinite(v)) d.jr[id] = Math.max(0, Math.floor(v));
        else if (v && typeof v === 'object' && Number.isFinite(Number(v.n))) d.jr[id] = Math.max(0, Math.floor(Number(v.n)));
      }
    }

    d.records = {};
    if (o.records && typeof o.records === 'object' && !Array.isArray(o.records)) {
      for (const id of Object.keys(o.records)) {
        const v = o.records[id];
        if (!v || typeof v !== 'object') continue;
        d.records[id] = { w: num(v.w, 0, 0), v: int(v.v, 0) };
      }
    }

    d.legends = {};
    if (o.legends && typeof o.legends === 'object' && !Array.isArray(o.legends)) {
      for (const id of Object.keys(o.legends)) d.legends[id] = int(o.legends[id], 0);
    }

    d.derby = Object.assign({}, DEFAULT_SAVE.derby, o.derby || {});
    d.derby.n = int(d.derby.n, 0);
    d.derby.total = int(d.derby.total, 0);
    d.derby.fish = int(d.derby.fish, 0);
    d.derby.deep = num(d.derby.deep, 0, 0);
    d.derby.leg = int(d.derby.leg, 0);
    d.derby.best = int(d.derby.best, 0);
    d.derby.runScore = int(d.derby.runScore, 0);
    d.derby.runCast = int(d.derby.runCast, 0);
    d.derby.runOn = !!d.derby.runOn;
    d.derby.date = typeof d.derby.date === 'string' ? d.derby.date : '';
    d.derby.medal = typeof d.derby.medal === 'string' ? d.derby.medal : '';
    if (!d.derby.targets || typeof d.derby.targets !== 'object') d.derby.targets = null;

    d.contracts = Array.isArray(o.contracts) ? o.contracts.filter(c => c && typeof c === 'object') : [];
    d.contractDeck = Array.isArray(o.contractDeck) ? o.contractDeck.filter(c => c && typeof c === 'object') : [];

    const zones = Array.isArray(o.zones) ? o.zones.map(z => z | 0).filter(z => z >= 0 && z <= 4) : [];
    d.zones = zones.length ? Array.from(new Set(zones)) : [0];
    if (!d.zones.includes(0)) d.zones.unshift(0);

    const lureIds = SKINS.map(s => s.id);
    const boatIds = BOATS.map(b => b.id);
    d.ownedLures = idList(o.ownedLures, lureIds, ['classic']);
    d.ownedBoats = idList(o.ownedBoats, boatIds, ['skiff']);
    d.skin = typeof o.skin === 'string' && lureIds.includes(o.skin) ? o.skin : 'classic';
    if (!d.ownedLures.includes(d.skin)) d.ownedLures.push(d.skin);
    d.boat = typeof o.boat === 'string' && boatIds.includes(o.boat) ? o.boat : 'skiff';
    if (!d.ownedBoats.includes(d.boat)) d.ownedBoats.push(d.boat);
  } catch (e) {
    return blank();
  }
  return d;
}

export function saveGame(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) { /* private mode and full storage still play */ }
}
