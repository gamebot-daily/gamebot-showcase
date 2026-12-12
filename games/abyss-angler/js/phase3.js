/* Phase 3: journal unlocks, cosmetics, daily derby day roll, contracts. */

import {
  BOATS, CONTRACT_POOL, DEFAULT_SAVE, SKINS,
  boatById, dayKey, hashString, milestoneMet, mulberry32, skinById
} from './data.js?v=aa3-p5';
import { saveGame } from './save.js?v=aa3-p5';

function copyDerby() {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE.derby));
}

export function rollDerbyDay(save) {
  const today = dayKey();
  if (!save.derby || typeof save.derby !== 'object') save.derby = copyDerby();
  if (save.derby.date === today) return today;
  const fresh = copyDerby();
  fresh.date = today;
  save.derby = fresh;
  saveGame(save);
  return today;
}

function makeContract(tmpl, date, slot) {
  return {
    date,
    slot,
    kind: tmpl.kind,
    arg: tmpl.arg == null ? null : tmpl.arg,
    goal: tmpl.goal,
    progress: 0,
    coins: tmpl.coins | 0,
    pearls: tmpl.pearls | 0,
    text: tmpl.text,
    done: false
  };
}

export function ensureContracts(save) {
  const today = dayKey();
  const cur = save.contracts;
  if (Array.isArray(cur) && cur.length === 3 && cur.every(c => c && c.date === today && c.text && c.kind)) return cur;
  const rng = mulberry32(hashString('abyss-contracts|' + today));
  const deck = CONTRACT_POOL.map(c => ({
    kind: c.kind, arg: c.arg == null ? null : c.arg, goal: c.goal,
    coins: c.coins, pearls: c.pearls, text: c.text
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  save.contractDeck = deck;
  save.contractNext = 3;
  save.contracts = [0, 1, 2].map(i => makeContract(deck[i], today, i));
  saveGame(save);
  return save.contracts;
}

export function bumpContracts(save, kind, amount, arg, quiet) {
  const done = [];
  if (!Array.isArray(save.contracts)) return done;
  const n = Number(amount) || 0;
  const bestKind = kind === 'combo' || kind === 'depth' || kind === 'fish';
  if (n <= 0 && !bestKind) return done;
  let changed = false;
  for (const c of save.contracts) {
    if (!c || c.done || c.kind !== kind) continue;
    if (kind === 'zone' && Number(c.arg) !== Number(arg)) continue;
    if (kind === 'skill' && c.arg && c.arg !== 'any' && c.arg !== arg) continue;
    if (bestKind) {
      const next = Math.max(c.progress | 0, n);
      if (next === (c.progress | 0) && !(c.progress >= c.goal)) {
        if (next < c.goal) continue;
      }
      if (next === c.progress && !c.done) {
        if (next < c.goal) continue;
      }
      c.progress = next;
    } else {
      c.progress = (c.progress | 0) + n;
    }
    if (c.progress >= c.goal) {
      c.progress = c.goal;
      c.done = true;
      done.push(c.text);
    }
    changed = true;
  }
  if (changed && !quiet) saveGame(save);
  return done;
}

export function claimContract(save, index) {
  const c = save.contracts && save.contracts[index];
  if (!c || !c.done) return null;
  const reward = { coins: c.coins | 0, pearls: c.pearls | 0, text: c.text };
  save.coins += reward.coins;
  save.pearls = (save.pearls || 0) + reward.pearls;
  save.earned = (save.earned || 0) + reward.coins;
  const today = c.date || dayKey();
  const deck = Array.isArray(save.contractDeck) ? save.contractDeck : [];
  let nextI = save.contractNext | 0;
  let tmpl = deck[nextI];
  nextI += 1;
  if (!tmpl) {
    const used = new Set((save.contracts || []).map(x => x && x.text));
    tmpl = CONTRACT_POOL.find(t => !used.has(t.text)) || CONTRACT_POOL[index % CONTRACT_POOL.length];
  }
  save.contractNext = nextI;
  save.contracts[index] = makeContract(tmpl, today, index);
  saveGame(save);
  return reward;
}

export function refreshUnlocks(save) {
  const gained = [];
  if (!Array.isArray(save.ownedBoats)) save.ownedBoats = ['skiff'];
  if (!Array.isArray(save.ownedLures)) save.ownedLures = ['classic'];
  for (const b of BOATS) {
    if (b.coins || b.pearls) continue;
    if (save.ownedBoats.includes(b.id)) continue;
    if (milestoneMet(save, b.unlock)) {
      save.ownedBoats.push(b.id);
      gained.push(b.name);
    }
  }
  for (const s of SKINS) {
    if (s.coins || s.pearls) continue;
    if (save.ownedLures.includes(s.id)) continue;
    if (milestoneMet(save, s.unlock)) {
      save.ownedLures.push(s.id);
      gained.push(s.name + ' lure');
    }
  }
  if (gained.length) saveGame(save);
  return gained;
}

export function buyBoat(save, id) {
  const b = BOATS.find(x => x.id === id) || null;
  if (!b) return { ok: false, reason: 'missing' };
  if (!Array.isArray(save.ownedBoats)) save.ownedBoats = ['skiff'];
  if (!save.ownedBoats.includes(b.id)) {
    if (!(b.coins > 0)) return { ok: false, reason: 'locked', name: b.name };
    if ((save.coins | 0) < b.coins) return { ok: false, reason: 'coins', name: b.name };
    save.coins -= b.coins;
    save.ownedBoats.push(b.id);
  }
  save.boat = b.id;
  saveGame(save);
  return { ok: true, name: b.name, boat: boatById(b.id) };
}

export function buyLure(save, id) {
  const s = SKINS.find(x => x.id === id) || null;
  if (!s) return { ok: false, reason: 'missing' };
  if (!Array.isArray(save.ownedLures)) save.ownedLures = ['classic'];
  if (!save.ownedLures.includes(s.id)) {
    if (s.pearls > 0) {
      if ((save.pearls || 0) < s.pearls) return { ok: false, reason: 'pearls', name: s.name };
      save.pearls -= s.pearls;
    } else if (s.coins > 0) {
      if ((save.coins | 0) < s.coins) return { ok: false, reason: 'coins', name: s.name };
      save.coins -= s.coins;
    } else {
      return { ok: false, reason: 'locked', name: s.name };
    }
    save.ownedLures.push(s.id);
  }
  save.skin = s.id;
  saveGame(save);
  return { ok: true, name: s.name, skin: skinById(s.id) };
}
