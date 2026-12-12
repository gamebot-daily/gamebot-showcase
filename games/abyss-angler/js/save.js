import { DEFAULT_SAVE, SAVE_KEY, UPGRADES, UPGRADE_KEYS } from './data.js';

function blank() {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

export function loadSave() {
  const d = blank();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return d;
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return d;
    Object.assign(d, o);
    const up = Object.assign({}, DEFAULT_SAVE.up, o.up || {});
    for (const k of UPGRADE_KEYS) {
      let n = Number(up[k]);
      if (!Number.isFinite(n)) n = 0;
      const max = UPGRADES[k].vals.length - 1;
      d.up[k] = Math.max(0, Math.min(max, n | 0));
    }
    d.derby = Object.assign({}, DEFAULT_SAVE.derby, o.derby || {});
    d.jr = o.jr && typeof o.jr === 'object' && !Array.isArray(o.jr) ? o.jr : {};
    if (!Array.isArray(d.contracts)) d.contracts = [];
    if (!Array.isArray(d.zones) || !d.zones.length) d.zones = [0];
    d.coins = Number.isFinite(Number(o.coins)) ? Math.max(0, Math.floor(Number(o.coins))) : 0;
    d.casts = Number.isFinite(Number(o.casts)) ? Math.max(0, Math.floor(Number(o.casts))) : 0;
    d.maxDepth = Number.isFinite(Number(o.maxDepth)) ? Math.max(0, Number(o.maxDepth)) : 0;
    d.bestHaul = Number.isFinite(Number(o.bestHaul)) ? Math.max(0, Math.floor(Number(o.bestHaul))) : 0;
    d.bestDerby = Number.isFinite(Number(o.bestDerby)) ? Math.max(0, Math.floor(Number(o.bestDerby))) : 0;
    d.earned = Number.isFinite(Number(o.earned)) ? Math.max(0, Math.floor(Number(o.earned))) : 0;
    d.muted = !!o.muted;
    if (typeof d.skin !== 'string') d.skin = 'classic';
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
