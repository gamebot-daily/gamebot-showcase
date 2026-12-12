/* Content and tuning for Abyss Angler 3D.
   Phase 2 reads currents, vents, skills, bosses, and chests from future.js.
   Phase 3 reads jr, skins, derby, and contracts from the save. */

export const SAVE_KEY = 'abyssangler_v1';

/* World meters map to Three.js units. The play lane is horizontal. */
export const M2W = 0.18;
export const LANE = 3.05;
export const SIZE_K = 0.028;

export const ZONES = [
  { id: 'sunlit', name: 'Sunlit Shallows', short: 'Sunlit', min: 0, colors: ['#58b9de', '#267ab4'], fog: '#1c6ea3', wall: '#1a5278', hz: { jelly: 1 }, hp: 0.16 },
  { id: 'twilight', name: 'Twilight Reef', short: 'Twilight', min: 120, colors: ['#267ab4', '#143a70'], fog: '#12325c', wall: '#102848', hz: { jelly: 2, puffer: 2 }, hp: 0.2 },
  { id: 'midnight', name: 'Midnight Deep', short: 'Midnight', min: 300, colors: ['#143a70', '#0a1432'], fog: '#0a1830', wall: '#0c1c38', hz: { puffer: 2, mine: 2 }, hp: 0.23 },
  { id: 'abyss', name: 'The Abyss', short: 'Abyss', min: 550, colors: ['#0a1432', '#0c0920'], fog: '#100818', wall: '#140e28', hz: { mine: 2, siphon: 3 }, hp: 0.25 },
  { id: 'hadal', name: 'Hadal Trench', short: 'Hadal', min: 850, colors: ['#0c0920', '#1c0618'], fog: '#16060e', wall: '#220814', hz: { mine: 3, siphon: 3, puffer: 1 }, hp: 0.27 }
];

export const SPECIES = [
  { id: 'sardine', name: 'Sardine', z: 0, min: 2, max: 115, val: 3, shape: 'fish', c1: '#7fa9c2', c2: '#eef8fc', size: 22, spd: 95, w: 10 },
  { id: 'clown', name: 'Clownfish', z: 0, min: 6, max: 120, val: 6, shape: 'fish', c1: '#ff8a3d', c2: '#ffb37a', pat: 'stripes', size: 24, spd: 70, w: 7 },
  { id: 'tang', name: 'Blue Tang', z: 0, min: 14, max: 130, val: 9, shape: 'fish', c1: '#2f6fe0', c2: '#5c95ff', pat: 'yellowtail', size: 28, spd: 80, w: 6 },
  { id: 'bream', name: 'Sea Bream', z: 0, min: 28, max: 140, val: 14, shape: 'fish', c1: '#b8a07a', c2: '#f1e6cf', size: 34, spd: 60, w: 4, tall: 1 },
  { id: 'turtle', name: 'Sea Turtle', z: 0, min: 35, max: 140, val: 45, shape: 'turtle', c1: '#5f8f45', c2: '#a8c87a', size: 46, spd: 40, w: 1.3 },
  { id: 'marlin', name: 'Golden Marlin', z: 0, min: 55, max: 140, val: 300, shape: 'sword', c1: '#f2c230', c2: '#fff1b0', glow: '#ffd76a', size: 66, spd: 180, w: 0.22, leg: 1 },
  { id: 'lantern', name: 'Lanternfish', z: 1, min: 115, max: 300, val: 16, shape: 'fish', c1: '#38587a', c2: '#8fb0cc', pat: 'dots', glow: '#7ff0ff', size: 22, spd: 90, w: 9 },
  { id: 'hatchet', name: 'Hatchetfish', z: 1, min: 125, max: 310, val: 22, shape: 'fish', c1: '#aab4c8', c2: '#eef2fa', tall: 1, pat: 'dots', glow: '#b0f0ff', size: 24, spd: 70, w: 7 },
  { id: 'ribbon', name: 'Ribbonfish', z: 1, min: 130, max: 320, val: 27, shape: 'eel', c1: '#c8d4e0', c2: '#f4f8ff', size: 44, spd: 75, w: 5 },
  { id: 'squid', name: 'Reef Squid', z: 1, min: 140, max: 330, val: 32, shape: 'squid', c1: '#e07a6a', c2: '#ffc0a8', size: 36, spd: 85, w: 5 },
  { id: 'swordfish', name: 'Swordfish', z: 1, min: 160, max: 330, val: 58, shape: 'sword', c1: '#3b5a7e', c2: '#b8cde0', size: 56, spd: 150, w: 1.5 },
  { id: 'oarfish', name: 'Oarfish King', z: 1, min: 190, max: 330, val: 600, shape: 'eel', c1: '#d8dfe8', c2: '#ff5a5a', glow: '#ff5a5a', crest: 1, size: 90, spd: 60, w: 0.22, leg: 1 },
  { id: 'viper', name: 'Viperfish', z: 2, min: 295, max: 560, val: 45, shape: 'fish', c1: '#2c3554', c2: '#5a6a90', pat: 'fangs', glow: '#6fd0ff', size: 30, spd: 80, w: 8 },
  { id: 'lshark', name: 'Lantern Shark', z: 2, min: 300, max: 570, val: 55, shape: 'shark', c1: '#2a2f40', c2: '#54607a', glow: '#5ab8ff', size: 40, spd: 90, w: 6 },
  { id: 'dragon', name: 'Dragonfish', z: 2, min: 320, max: 580, val: 64, shape: 'eel', c1: '#1c1c2c', c2: '#3a3a5a', glow: '#ff6a9a', size: 46, spd: 70, w: 5 },
  { id: 'fangtooth', name: 'Fangtooth', z: 2, min: 340, max: 580, val: 76, shape: 'fish', c1: '#3a2a30', c2: '#6a4a50', pat: 'fangs', tall: 1, size: 32, spd: 55, w: 4 },
  { id: 'angler', name: 'Anglerfish', z: 2, min: 360, max: 590, val: 140, shape: 'angler', c1: '#2a2230', c2: '#4a3a50', glow: '#fff27a', size: 40, spd: 40, w: 1.5 },
  { id: 'gsquid', name: 'Giant Squid', z: 2, min: 420, max: 600, val: 1200, shape: 'squid', c1: '#b8402e', c2: '#ff8a6a', glow: '#ff8a6a', size: 96, spd: 70, w: 0.2, leg: 1 },
  { id: 'barreleye', name: 'Barreleye', z: 3, min: 545, max: 860, val: 115, shape: 'fish', c1: '#5a8a80', c2: '#bfeee0', pat: 'dome', glow: '#9affd8', size: 30, spd: 50, w: 8 },
  { id: 'snail', name: 'Snailfish', z: 3, min: 550, max: 880, val: 132, shape: 'fish', c1: '#e8a8b8', c2: '#fbe0e6', size: 32, spd: 45, w: 7 },
  { id: 'vampire', name: 'Vampire Squid', z: 3, min: 570, max: 890, val: 165, shape: 'octo', c1: '#7a1838', c2: '#c04060', glow: '#7ab8ff', size: 38, spd: 45, w: 5 },
  { id: 'tripod', name: 'Tripod Fish', z: 3, min: 590, max: 900, val: 186, shape: 'fish', c1: '#8a8a9a', c2: '#d0d0dc', pat: 'tripod', size: 34, spd: 35, w: 4 },
  { id: 'dumbo', name: 'Dumbo Octopus', z: 3, min: 620, max: 900, val: 320, shape: 'octo', c1: '#f0a060', c2: '#ffd0a0', ears: 1, size: 36, spd: 40, w: 1.4 },
  { id: 'ghost', name: 'Ghost Shark', z: 3, min: 680, max: 900, val: 2200, shape: 'shark', c1: '#c8d4e8', c2: '#f4f8ff', glow: '#cfe8ff', size: 92, spd: 80, w: 0.2, leg: 1 },
  { id: 'ember', name: 'Ember Eel', z: 4, min: 845, max: 1300, val: 260, shape: 'eel', c1: '#a83010', c2: '#ff8a3a', glow: '#ff7a2a', size: 50, spd: 80, w: 8 },
  { id: 'crystal', name: 'Crystal Ray', z: 4, min: 860, max: 1300, val: 330, shape: 'ray', c1: '#6ad0e8', c2: '#d0faff', glow: '#a0f4ff', size: 46, spd: 55, w: 6 },
  { id: 'stargazer', name: 'Stargazer', z: 4, min: 880, max: 1300, val: 400, shape: 'fish', c1: '#c89a30', c2: '#ffe08a', pat: 'dots', glow: '#ffe07a', tall: 1, size: 36, spd: 45, w: 5 },
  { id: 'manta', name: 'Void Manta', z: 4, min: 920, max: 1300, val: 460, shape: 'ray', c1: '#2a1a4a', c2: '#6a4aa0', glow: '#b08aff', size: 60, spd: 60, w: 4 },
  { id: 'siren', name: 'Abyssal Siren', z: 4, min: 960, max: 1300, val: 820, shape: 'octo', c1: '#2a6a8a', c2: '#8ae8ff', glow: '#8ae8ff', size: 40, spd: 50, w: 1.3 },
  { id: 'leviathan', name: 'Leviathan', z: 4, min: 1020, max: 1300, val: 5000, shape: 'shark', c1: '#3a1a5a', c2: '#9a5ad0', glow: '#d08aff', size: 120, spd: 70, w: 0.2, leg: 1 }
];

export const HAZARDS = {
  jelly: { id: 'jelly', name: 'Jellyfish', shape: 'jelly', c1: '#ff8fc8', c2: '#ffd0ea', glow: '#ffb0dc', size: 34, spd: 22, lose: 1, hz: 1 },
  puffer: { id: 'puffer', name: 'Puffer', shape: 'puffer', c1: '#e8c060', c2: '#fff0b0', size: 32, spd: 40, lose: 2, hz: 1 },
  mine: { id: 'mine', name: 'Sea Mine', shape: 'mine', c1: '#3a3e48', c2: '#8a909c', size: 34, spd: 0, lose: -1, hz: 1 },
  siphon: { id: 'siphon', name: 'Siphonophore', shape: 'jelly', c1: '#6fd8ff', c2: '#c8f4ff', glow: '#8ae8ff', size: 38, spd: 18, lose: 2, hz: 1 }
};

/* vals[level] is the current stat. cost[level] buys the next level. */
export const UPGRADES = {
  line: { name: 'Line Length', d: 'Reach deeper, richer zones', vals: [60, 100, 160, 240, 340, 460, 600, 760, 960, 1200], cost: [40, 110, 260, 520, 950, 1600, 2600, 4100, 6500], f: v => v + 'm' },
  hook: { name: 'Hook Rack', d: 'Fish you can carry per cast', vals: [3, 4, 5, 6, 7, 8, 10, 12, 14, 16], cost: [30, 70, 150, 300, 520, 900, 1500, 2500, 4000], f: v => v + ' fish' },
  lure: { name: 'Swift Lure', d: 'Wider snag and snappier steering', vals: [0, 1, 2, 3, 4, 5, 6], cost: [60, 150, 350, 700, 1300, 2400], f: v => '+' + v * 15 + '%' },
  lantern: { name: 'Lantern', d: 'See further in the dark deep', vals: [90, 115, 140, 165, 190, 220, 250], cost: [80, 180, 400, 800, 1500, 2600], f: v => v + ' glow' },
  armor: { name: 'Steel Leader', d: 'Shrug off bumps on the way down', vals: [0, 1, 2, 3, 4], cost: [150, 400, 1000, 2200], f: v => v + ' shield' + (v === 1 ? '' : 's') },
  magnet: { name: 'Coin Magnet', d: 'Pulls coins in and raises their value', vals: [0, 1, 2, 3, 4, 5], cost: [50, 140, 330, 700, 1400], f: v => v ? ('x' + (1 + v * 0.25).toFixed(2)) : 'none' }
};

export const UPGRADE_KEYS = ['line', 'hook', 'lure', 'lantern', 'armor', 'magnet'];

/* Lure looks. Phase 3 equips these on the 3D hook. */
export const SKINS = [
  { id: 'classic', name: 'Classic', c: '#d8dee8', z: -1, unlock: { free: true }, blurb: 'The silver hook you started with' },
  { id: 'coral', name: 'Coral', c: '#ff7a6a', z: 0, unlock: { zone: 0, n: 3 }, blurb: 'A warm hook from the shallows' },
  { id: 'lantern', name: 'Glow', c: '#7ff0ff', z: 1, unlock: { zone: 1, n: 2 }, blurb: 'A cold light for the reef' },
  { id: 'obsidian', name: 'Obsidian', c: '#8a6aff', z: 2, unlock: { zone: 2, n: 2 }, blurb: 'Dark glass from the midnight zone' },
  { id: 'ghost', name: 'Ghost', c: '#e8f4ff', z: 3, unlock: { legendId: 'ghost' }, blurb: 'Earned by landing the Ghost Shark' },
  { id: 'trident', name: 'Trident', c: '#ffd76a', z: 4, unlock: { legends: 2 }, blurb: 'A three-prong hook for two legends' },
  { id: 'tideglass', name: 'Tideglass', c: '#bffcf2', z: 1, unlock: { pearls: 6 }, pearls: 6, blurb: 'A pale lure bought with pearls' }
];

export const BOATS = [
  { id: 'skiff', name: 'Harbor Skiff', blurb: 'The dock boat you started with', unlock: { free: true }, hull: '#8a4a2a', deck: '#c46a3a', cabin: '#2a6aa0', trim: '#e04040' },
  { id: 'coral', name: 'Coral Skiff', blurb: 'Painted with the colors of the shallows', unlock: { zone: 0, n: 4 }, hull: '#e07a62', deck: '#ffb199', cabin: '#1f8f86', trim: '#ffd0c4' },
  { id: 'night', name: 'Night Hull', blurb: 'A dark boat for midnight water', unlock: { zone: 2, n: 3 }, hull: '#1a2744', deck: '#24365c', cabin: '#145e70', trim: '#7ee7ff' },
  { id: 'abyss', name: 'Abyss Keel', blurb: 'Awarded when a legend comes aboard', unlock: { legends: 1 }, hull: '#2a1248', deck: '#3a1860', cabin: '#6a2a8a', trim: '#d08aff' },
  { id: 'royal', name: 'Royal Charter', blurb: 'Gold trim from the boathouse', unlock: { coins: 1800 }, coins: 1800, hull: '#f3e2c0', deck: '#fff6df', cabin: '#b8903e', trim: '#ffd76a' }
];

/* Index by level. cost[level] buys the next rank. Sonar starts unlocked. */
export const SKILL_DEFS = {
  sonar: {
    id: 'sonar', name: 'Sonar Ping', short: 'Sonar',
    d: 'A pulse that lights the dark and marks rare fish, legends, and chests',
    cost: [0, 90, 220],
    cd: [14, 14, 11, 8],
    dur: [1.25, 1.25, 1.45, 1.7],
    grow: [6.2, 6.2, 7.2, 8.4]
  },
  dash: {
    id: 'dash', name: 'Boost Dash', short: 'Dash',
    d: 'A short burst of speed and a brief shield from hazards',
    cost: [140, 320, 700],
    cd: [9, 9, 7, 5.5],
    dur: [0.48, 0.48, 0.62, 0.78],
    speed: [24, 24, 32, 40]
  },
  decoy: {
    id: 'decoy', name: 'Decoy Pulse', short: 'Decoy',
    d: 'A glowing burst that pulls nearby fish in while you reel',
    cost: [160, 360, 780],
    cd: [11, 11, 8.5, 6.5],
    dur: [2.4, 2.4, 3, 3.6],
    range: [2.4, 2.4, 3, 3.5]
  }
};

export const SKILL_KEYS = ['sonar', 'dash', 'decoy'];

/* One legend boss per zone, off the center line. */
export const LEGEND_SPAWNS = [
  { id: 'marlin', depth: 56, x: 1.9 },
  { id: 'oarfish', depth: 230, x: -1.95 },
  { id: 'gsquid', depth: 470, x: 1.8 },
  { id: 'ghost', depth: 760, x: -1.85 },
  { id: 'leviathan', depth: 1090, x: 1.72 }
];

export const CONTRACT_POOL = [
  { kind: 'zone', arg: 0, goal: 4, coins: 40, pearls: 0, text: 'Catch 4 fish from the Sunlit Shallows' },
  { kind: 'zone', arg: 1, goal: 3, coins: 60, pearls: 1, text: 'Catch 3 fish from Twilight Reef' },
  { kind: 'zone', arg: 2, goal: 2, coins: 85, pearls: 1, text: 'Catch 2 fish from the Midnight Deep' },
  { kind: 'zone', arg: 3, goal: 2, coins: 110, pearls: 1, text: 'Catch 2 fish from The Abyss' },
  { kind: 'combo', goal: 3, coins: 45, pearls: 0, text: 'Hit a combo of 3 or more' },
  { kind: 'perfect', goal: 2, coins: 50, pearls: 1, text: 'Land 2 perfect surface tosses' },
  { kind: 'chest', goal: 1, coins: 55, pearls: 1, text: 'Open a sunken chest' },
  { kind: 'skill', arg: 'sonar', goal: 1, coins: 30, pearls: 0, text: 'Use Sonar Ping on a dive' },
  { kind: 'skill', arg: 'any', goal: 2, coins: 45, pearls: 1, text: 'Use lure skills twice' },
  { kind: 'depth', goal: 80, coins: 35, pearls: 0, text: 'Dive to 80m in one cast' },
  { kind: 'legend', goal: 1, coins: 140, pearls: 2, text: 'Land a legendary fish' },
  { kind: 'fish', goal: 6, coins: 50, pearls: 0, text: 'Bring up 6 fish in one cast' }
];

export const DEFAULT_SAVE = {
  coins: 0,
  pearls: 0,
  up: { line: 0, hook: 0, lure: 0, lantern: 0, armor: 0, magnet: 0 },
  skills: { sonar: 1, dash: 0, decoy: 0 },
  jr: {},
  records: {},
  legends: {},
  maxDepth: 0,
  bestHaul: 0,
  bestDerby: 0,
  casts: 0,
  muted: false,
  skin: 'classic',
  boat: 'skiff',
  ownedBoats: ['skiff'],
  ownedLures: ['classic'],
  contracts: [],
  contractDeck: [],
  contractNext: 0,
  earned: 0,
  zones: [0],
  derby: {
    date: '', n: 0, total: 0, fish: 0, deep: 0, leg: 0,
    best: 0, medal: '', runScore: 0, runCast: 0, runOn: false, targets: null
  }
};

export function zoneIndex(meters) {
  let z = 0;
  for (let i = 0; i < ZONES.length; i++) if (meters >= ZONES[i].min) z = i;
  return z;
}

export function zoneAt(meters) {
  return ZONES[zoneIndex(Math.max(0, meters))];
}

export function lerpColor(a, b, t) {
  const pa = hexRgb(a);
  const pb = hexRgb(b);
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u, pa[2] + (pb[2] - pa[2]) * u];
}

export function zoneRgb(meters) {
  const z = zoneIndex(Math.max(0, meters));
  const zone = ZONES[z];
  const next = z < ZONES.length - 1 ? ZONES[z + 1].min : 1400;
  const t = (meters - zone.min) / Math.max(1, next - zone.min);
  return lerpColor(zone.colors[0], zone.colors[1], t);
}

function hexRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbCss(c) {
  return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
}

export function skinById(id) {
  return SKINS.find(s => s.id === id) || SKINS[0];
}

export function boatById(id) {
  return BOATS.find(b => b.id === id) || BOATS[0];
}

export function upgradeValue(save, key) {
  const u = UPGRADES[key];
  const lv = save.up[key] | 0;
  return u.vals[Math.max(0, Math.min(u.vals.length - 1, lv))];
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function hashString(s) {
  let h = 2166136261;
  const str = String(s);
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function dayKey(d) {
  const dt = d || new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

export function rollWeight(sp, rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const kg = sp.size * sp.size * (sp.leg ? 0.008 : 0.00032) * (0.82 + r() * 0.38);
  return Math.round(kg * 10) / 10;
}

export function fmtKg(n) {
  const v = Number(n) || 0;
  if (v <= 0) return '0 kg';
  if (v < 10) return (Math.round(v * 10) / 10).toFixed(1) + ' kg';
  return Math.round(v) + ' kg';
}

export function zoneCaught(save, z) {
  let n = 0;
  for (const s of SPECIES) if (s.z === z && save.jr[s.id]) n++;
  return n;
}

export function legendTotal(save) {
  let n = 0;
  const bag = save.legends || {};
  for (const k in bag) n += bag[k] | 0;
  return n;
}

export function milestoneMet(save, u) {
  if (!u || u.free) return true;
  if (u.zone != null && zoneCaught(save, u.zone) >= (u.n || 1)) return true;
  if (u.legends != null && legendTotal(save) >= u.legends) return true;
  if (u.legendId && ((save.legends && save.legends[u.legendId]) || (save.jr && save.jr[u.legendId]))) return true;
  return false;
}

export function unlockText(u) {
  if (!u || u.free) return 'Owned';
  if (u.zone != null) {
    const z = ZONES[u.zone];
    return 'Log ' + (u.n || 1) + ' ' + (z ? z.short : 'zone') + ' species';
  }
  if (u.legendId) {
    const sp = SPECIES.find(s => s.id === u.legendId);
    return 'Land a ' + (sp ? sp.name : 'legend');
  }
  if (u.legends) return 'Land ' + u.legends + (u.legends === 1 ? ' legend' : ' legends');
  if (u.pearls) return u.pearls + ' pearls';
  if (u.coins) return Math.round(u.coins).toLocaleString('en-US') + ' coins';
  return 'Locked';
}

export function derbyTargets(lineMeters) {
  const base = Math.round(36 + Math.max(0, lineMeters) * 0.55);
  return {
    bronze: base,
    silver: Math.round(base * 2.15),
    gold: Math.round(base * 3.8)
  };
}

export function medalFor(score, targets) {
  if (!targets) return '';
  if (score >= targets.gold) return 'gold';
  if (score >= targets.silver) return 'silver';
  if (score >= targets.bronze) return 'bronze';
  return '';
}

export function medalName(id) {
  if (id === 'gold') return 'Gold';
  if (id === 'silver') return 'Silver';
  if (id === 'bronze') return 'Bronze';
  return 'No medal';
}
