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
  { id: 'marlin', name: 'Golden Marlin', z: 0, min: 55, max: 140, val: 300, shape: 'sword', c1: '#f2c230', c2: '#fff1b0', size: 66, spd: 180, w: 0.22, leg: 1 },
  { id: 'lantern', name: 'Lanternfish', z: 1, min: 115, max: 300, val: 16, shape: 'fish', c1: '#38587a', c2: '#8fb0cc', pat: 'dots', glow: '#7ff0ff', size: 22, spd: 90, w: 9 },
  { id: 'hatchet', name: 'Hatchetfish', z: 1, min: 125, max: 310, val: 22, shape: 'fish', c1: '#aab4c8', c2: '#eef2fa', tall: 1, pat: 'dots', glow: '#b0f0ff', size: 24, spd: 70, w: 7 },
  { id: 'ribbon', name: 'Ribbonfish', z: 1, min: 130, max: 320, val: 27, shape: 'eel', c1: '#c8d4e0', c2: '#f4f8ff', size: 44, spd: 75, w: 5 },
  { id: 'squid', name: 'Reef Squid', z: 1, min: 140, max: 330, val: 32, shape: 'squid', c1: '#e07a6a', c2: '#ffc0a8', size: 36, spd: 85, w: 5 },
  { id: 'swordfish', name: 'Swordfish', z: 1, min: 160, max: 330, val: 58, shape: 'sword', c1: '#3b5a7e', c2: '#b8cde0', size: 56, spd: 150, w: 1.5 },
  { id: 'oarfish', name: 'Oarfish King', z: 1, min: 190, max: 330, val: 600, shape: 'eel', c1: '#d8dfe8', c2: '#ff5a5a', crest: 1, size: 90, spd: 60, w: 0.22, leg: 1 },
  { id: 'viper', name: 'Viperfish', z: 2, min: 295, max: 560, val: 45, shape: 'fish', c1: '#2c3554', c2: '#5a6a90', pat: 'fangs', glow: '#6fd0ff', size: 30, spd: 80, w: 8 },
  { id: 'lshark', name: 'Lantern Shark', z: 2, min: 300, max: 570, val: 55, shape: 'shark', c1: '#2a2f40', c2: '#54607a', glow: '#5ab8ff', size: 40, spd: 90, w: 6 },
  { id: 'dragon', name: 'Dragonfish', z: 2, min: 320, max: 580, val: 64, shape: 'eel', c1: '#1c1c2c', c2: '#3a3a5a', glow: '#ff6a9a', size: 46, spd: 70, w: 5 },
  { id: 'fangtooth', name: 'Fangtooth', z: 2, min: 340, max: 580, val: 76, shape: 'fish', c1: '#3a2a30', c2: '#6a4a50', pat: 'fangs', tall: 1, size: 32, spd: 55, w: 4 },
  { id: 'angler', name: 'Anglerfish', z: 2, min: 360, max: 590, val: 140, shape: 'angler', c1: '#2a2230', c2: '#4a3a50', glow: '#fff27a', size: 40, spd: 40, w: 1.5 },
  { id: 'gsquid', name: 'Giant Squid', z: 2, min: 420, max: 600, val: 1200, shape: 'squid', c1: '#b8402e', c2: '#ff8a6a', size: 96, spd: 70, w: 0.2, leg: 1 },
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

/* Hook tints. The picker itself arrives with the Phase 3 logbook. */
export const SKINS = [
  { id: 'classic', name: 'Classic', c: '#d8dee8', z: -1 },
  { id: 'coral', name: 'Coral', c: '#ff7a6a', z: 0 },
  { id: 'lantern', name: 'Glow', c: '#7ff0ff', z: 1 },
  { id: 'obsidian', name: 'Obsidian', c: '#8a6aff', z: 2 },
  { id: 'ghost', name: 'Ghost', c: '#e8f4ff', z: 3 },
  { id: 'trident', name: 'Trident', c: '#ffd76a', z: 4 }
];

export const DEFAULT_SAVE = {
  coins: 0,
  up: { line: 0, hook: 0, lure: 0, lantern: 0, armor: 0, magnet: 0 },
  jr: {},
  maxDepth: 0,
  bestHaul: 0,
  bestDerby: 0,
  casts: 0,
  muted: false,
  skin: 'classic',
  contracts: [],
  earned: 0,
  zones: [0],
  derby: { date: '', n: 0, total: 0, fish: 0, deep: 0, leg: 0 }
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

export function upgradeValue(save, key) {
  const u = UPGRADES[key];
  const lv = save.up[key] | 0;
  return u.vals[Math.max(0, Math.min(u.vals.length - 1, lv))];
}
