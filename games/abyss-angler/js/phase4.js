/* Phase 4: pearl perks, achievements, seafloor traps.
   Treasure dive, ambush fish, and frenzy schools live in the sim. */

import {
  ACHIEVEMENTS, PERK_KEYS, PERKS, TRAPS, isRegionOpen, perkValue, sweetFor
} from './data.js?v=aa3-p5';
import { saveGame } from './save.js?v=aa3-p5';
import { setSweetBand } from './phase2.js?v=aa3-p5';

export function applyPerks(save) {
  if (!save.perks) save.perks = { drop: 0, sweet: 0, chest: 0, trapSlot: 0, trapYield: 0 };
  const band = sweetFor(save.perks.sweet | 0);
  setSweetBand(band.lo, band.hi);
  return band;
}

export function buyPerk(save, id) {
  const p = PERKS[id];
  if (!p || !PERK_KEYS.includes(id)) return { ok: false, reason: 'missing' };
  if (!save.perks) save.perks = { drop: 0, sweet: 0, chest: 0, trapSlot: 0, trapYield: 0 };
  const lv = save.perks[id] | 0;
  if (lv >= p.cost.length) return { ok: false, reason: 'max', name: p.name };
  const cost = p.cost[lv];
  if ((save.pearls || 0) < cost) return { ok: false, reason: 'pearls', name: p.name, cost };
  save.pearls -= cost;
  save.perks[id] = lv + 1;
  applyPerks(save);
  saveGame(save);
  return { ok: true, name: p.name, level: save.perks[id], value: perkValue(save, id) };
}

export function achievementState(save) {
  return ACHIEVEMENTS.map(a => ({
    id: a.id,
    name: a.name,
    d: a.d,
    coins: a.coins,
    pearls: a.pearls,
    earned: !!a.test(save),
    claimed: !!(save.ach && save.ach[a.id])
  }));
}

export function claimAchievement(save, id) {
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return null;
  if (!save.ach) save.ach = {};
  if (save.ach[a.id]) return null;
  if (!a.test(save)) return null;
  save.ach[a.id] = 1;
  save.coins = (save.coins | 0) + (a.coins | 0);
  save.pearls = (save.pearls || 0) + (a.pearls | 0);
  save.earned = (save.earned || 0) + (a.coins | 0);
  saveGame(save);
  return { id: a.id, name: a.name, coins: a.coins | 0, pearls: a.pearls | 0 };
}

export function trapSlots(save) {
  return perkValue(save, 'trapSlot') || 1;
}

export function trapReady(trap, casts, now) {
  if (!trap || trap.held) return false;
  const byCast = ((casts | 0) - (trap.castAt | 0)) >= (trap.needCasts || 99);
  const byTime = ((now || Date.now()) - (trap.placedAt || 0)) >= (trap.needMs || 1e15);
  return byCast || byTime;
}

export function trapFill(trap, casts, now) {
  if (!trap) return 0;
  if (trap.held) return 0;
  const c = (trap.needCasts > 0) ? Math.min(1, ((casts | 0) - (trap.castAt | 0)) / trap.needCasts) : 0;
  const t = (trap.needMs > 0) ? Math.min(1, ((now || Date.now()) - (trap.placedAt || 0)) / trap.needMs) : 0;
  return Math.max(0, c, t);
}

function rollCatch(def, rng) {
  const list = def.catches;
  let total = 0;
  for (const c of list) total += c.w;
  let r = rng() * total;
  for (const c of list) {
    r -= c.w;
    if (r <= 0) return c;
  }
  return list[list.length - 1];
}

export function deployTrap(save, kind) {
  const def = TRAPS.find(t => t.id === kind);
  if (!def) return { ok: false, reason: 'missing' };
  if (!Array.isArray(save.traps)) save.traps = [];
  if (def.region) {
    if (!isRegionOpen(save, def.region)) return { ok: false, reason: 'region', name: def.name };
  } else if (!save.zones.includes(def.zone)) return { ok: false, reason: 'zone', name: def.name };
  if (save.traps.length >= trapSlots(save)) return { ok: false, reason: 'slots', name: def.name };
  if ((save.coins | 0) < def.cost) return { ok: false, reason: 'coins', name: def.name, cost: def.cost };
  save.coins -= def.cost;
  save.trapSeq = (save.trapSeq | 0) + 1;
  const trap = {
    uid: save.trapSeq,
    kind: def.id,
    zone: def.zone,
    region: def.region || '',
    castAt: save.casts | 0,
    needCasts: def.casts,
    placedAt: Date.now(),
    needMs: def.minutes * 60 * 1000,
    held: false
  };
  save.traps.push(trap);
  saveGame(save);
  return { ok: true, name: def.name, trap };
}

export function haulTrap(save, uid, rng) {
  if (!Array.isArray(save.traps)) return null;
  const trap = save.traps.find(t => t.uid === (uid | 0));
  if (!trap || !trapReady(trap, save.casts | 0, Date.now())) return null;
  const def = TRAPS.find(t => t.id === trap.kind);
  if (!def) return null;
  const rand = typeof rng === 'function' ? rng : Math.random;
  const n = 2 + Math.floor(rand() * 2);
  const yieldMul = 1 + 0.25 * (perkValue(save, 'trapYield') || 0);
  const bag = {};
  let coins = 0;
  let pearls = 0;
  for (let i = 0; i < n; i++) {
    const c = rollCatch(def, rand);
    if (!bag[c.name]) bag[c.name] = { name: c.name, n: 0, coins: 0, pearls: 0 };
    bag[c.name].n += 1;
    const pay = Math.round(c.coins * yieldMul);
    const gems = Math.round(c.pearls * yieldMul);
    bag[c.name].coins += pay;
    bag[c.name].pearls += gems;
    coins += pay;
    pearls += gems;
  }
  save.coins = (save.coins | 0) + coins;
  save.pearls = (save.pearls || 0) + pearls;
  save.earned = (save.earned || 0) + coins;
  if (!save.stats) save.stats = { trapsHauled: 0, treasureDives: 0, relics: 0, frenzy: 0 };
  save.stats.trapsHauled = (save.stats.trapsHauled | 0) + 1;
  trap.held = true;
  saveGame(save);
  return {
    uid: trap.uid,
    name: def.name,
    coins,
    pearls,
    catches: Object.values(bag),
    yieldMul
  };
}

export function redeployTrap(save, uid) {
  if (!Array.isArray(save.traps)) return null;
  const trap = save.traps.find(t => t.uid === (uid | 0));
  if (!trap) return null;
  const def = TRAPS.find(t => t.id === trap.kind);
  trap.held = false;
  trap.castAt = save.casts | 0;
  trap.placedAt = Date.now();
  if (def) {
    trap.needCasts = def.casts;
    trap.needMs = def.minutes * 60 * 1000;
    trap.zone = def.zone;
  }
  saveGame(save);
  return { ok: true, name: def ? def.name : trap.kind, trap };
}

export function readyTrapCount(save, now) {
  if (!Array.isArray(save.traps)) return 0;
  const t = now || Date.now();
  let n = 0;
  for (const trap of save.traps) if (trapReady(trap, save.casts | 0, t)) n++;
  return n;
}
