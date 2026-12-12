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
  { id: 'hadal', name: 'Hadal Trench', short: 'Hadal', min: 850, colors: ['#0c0920', '#1c0618'], fog: '#16060e', wall: '#220814', hz: { mine: 3, siphon: 3, puffer: 1 }, hp: 0.27 },
  { id: 'rift', name: 'The Core Rift', short: 'Core Rift', min: 1200, colors: ['#6a2410', '#3a0c08'], fog: '#3a100c', wall: '#4a140e', hz: { mine: 3, magma: 3, siphon: 1 }, hp: 0.3 }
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
  { id: 'angler', name: 'Anglerfish', z: 2, min: 360, max: 590, val: 140, shape: 'angler', c1: '#2a2230', c2: '#4a3a50', glow: '#fff27a', size: 40, spd: 40, w: 1.5, ambush: 1 },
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
  { id: 'leviathan', name: 'Leviathan', z: 4, min: 1020, max: 1300, val: 5000, shape: 'shark', c1: '#3a1a5a', c2: '#9a5ad0', glow: '#d08aff', size: 120, spd: 70, w: 0.2, leg: 1 },
  { id: 'goby', name: 'Magma Goby', z: 5, min: 1190, max: 1820, val: 540, shape: 'fish', c1: '#c44a18', c2: '#ffb060', glow: '#ff7a2a', size: 28, spd: 72, w: 8 },
  { id: 'cinder', name: 'Cinder Ray', z: 5, min: 1240, max: 1820, val: 690, shape: 'ray', c1: '#8a2010', c2: '#ff6030', glow: '#ff5020', size: 50, spd: 56, w: 6 },
  { id: 'basalt', name: 'Basalt Eel', z: 5, min: 1300, max: 1820, val: 780, shape: 'eel', c1: '#3a2018', c2: '#ff8840', glow: '#ff6a20', size: 54, spd: 74, w: 5 },
  { id: 'emberfin', name: 'Emberfin', z: 5, min: 1380, max: 1820, val: 940, shape: 'fish', c1: '#e07020', c2: '#ffe0a0', pat: 'dots', glow: '#ffd060', size: 36, spd: 82, w: 4 },
  { id: 'ashocto', name: 'Ash Octopus', z: 5, min: 1460, max: 1820, val: 1500, shape: 'octo', c1: '#4a2820', c2: '#c06040', glow: '#ff8040', size: 42, spd: 48, w: 1.4 },
  { id: 'kraken', name: 'Magma Kraken', z: 5, min: 1560, max: 1820, val: 8000, shape: 'squid', c1: '#6a1408', c2: '#ff4020', glow: '#ff3010', size: 130, spd: 64, w: 0.18, leg: 1 },
  { id: 'capelin', name: 'Capelin', reg: 'fjord', z: 0, min: 2, max: 170, val: 8, shape: 'fish', c1: '#c5d8e6', c2: '#f4fbff', size: 22, spd: 88, w: 9 },
  { id: 'icefish', name: 'Icefish', reg: 'fjord', z: 1, min: 16, max: 360, val: 24, shape: 'fish', c1: '#9fd0e4', c2: '#f7fbff', pat: 'dots', glow: '#d7fbff', size: 26, spd: 70, w: 7 },
  { id: 'achar', name: 'Arctic Char', reg: 'fjord', z: 1, min: 28, max: 420, val: 38, shape: 'fish', c1: '#e07a62', c2: '#f6d2c4', size: 34, spd: 74, w: 5 },
  { id: 'frostcod', name: 'Frost Cod', reg: 'fjord', z: 2, min: 70, max: 760, val: 72, shape: 'fish', c1: '#6f8ea4', c2: '#e7f2f8', tall: 1, size: 36, spd: 58, w: 4 },
  { id: 'grayray', name: 'Glacial Ray', reg: 'fjord', z: 3, min: 180, max: 1200, val: 190, shape: 'ray', c1: '#b7d4e8', c2: '#f4fbff', glow: '#d7f4ff', size: 48, spd: 52, w: 3 },
  { id: 'beluga', name: 'Beluga', reg: 'fjord', z: 4, min: 360, max: 1700, val: 460, shape: 'shark', c1: '#e8f4f8', c2: '#ffffff', glow: '#e7f7ff', size: 70, spd: 64, w: 1.2 },
  { id: 'narwhal', name: 'Narwhal King', reg: 'fjord', z: 0, min: 36, max: 140, val: 700, shape: 'sword', c1: '#d0e8f4', c2: '#ffffff', glow: '#b7f4ff', size: 84, spd: 70, w: 0.2, leg: 1 },
  { id: 'wrasse', name: 'Temple Wrasse', reg: 'ruins', z: 0, min: 4, max: 180, val: 12, shape: 'fish', c1: '#1f8f6a', c2: '#d8ffe4', pat: 'stripes', size: 28, spd: 76, w: 8 },
  { id: 'runegoby', name: 'Rune Goby', reg: 'ruins', z: 0, min: 12, max: 240, val: 28, shape: 'fish', c1: '#146b4a', c2: '#b6ffd0', pat: 'dots', glow: '#7dffc2', size: 24, spd: 68, w: 7 },
  { id: 'glypheel', name: 'Glyph Eel', reg: 'ruins', z: 1, min: 30, max: 460, val: 54, shape: 'eel', c1: '#0e4a38', c2: '#9dffc8', glow: '#7dffc2', size: 48, spd: 72, w: 5 },
  { id: 'pillarray', name: 'Pillar Ray', reg: 'ruins', z: 2, min: 90, max: 860, val: 160, shape: 'ray', c1: '#14805a', c2: '#c8ffe0', glow: '#b6ff6a', size: 50, spd: 54, w: 3 },
  { id: 'orasquid', name: 'Oracle Squid', reg: 'ruins', z: 3, min: 200, max: 1280, val: 280, shape: 'squid', c1: '#1a6a58', c2: '#e8fff4', glow: '#9dffd8', size: 42, spd: 62, w: 2 },
  { id: 'relicang', name: 'Relic Angler', reg: 'ruins', z: 4, min: 380, max: 1720, val: 420, shape: 'angler', c1: '#12382c', c2: '#7dffc2', glow: '#b6ff6a', size: 44, spd: 42, w: 1.3, ambush: 1 },
  { id: 'archon', name: 'Archon of the Reef', reg: 'ruins', z: 0, min: 34, max: 150, val: 1100, shape: 'octo', c1: '#0e6a48', c2: '#d8ffe8', glow: '#7dffc2', size: 92, spd: 48, w: 0.18, leg: 1 },
  { id: 'ashfin', name: 'Ashfin', reg: 'caldera', z: 0, min: 4, max: 180, val: 18, shape: 'fish', c1: '#c45a28', c2: '#ffd0a0', glow: '#ff8a3a', size: 26, spd: 80, w: 8 },
  { id: 'sulfurtang', name: 'Sulfur Tang', reg: 'caldera', z: 0, min: 18, max: 260, val: 36, shape: 'fish', c1: '#e0c040', c2: '#fff0b0', pat: 'yellowtail', size: 30, spd: 74, w: 6 },
  { id: 'obsidart', name: 'Obsidian Dart', reg: 'caldera', z: 1, min: 40, max: 480, val: 70, shape: 'fish', c1: '#2a1814', c2: '#ff7840', glow: '#ff6030', size: 32, spd: 96, w: 5 },
  { id: 'caldeel', name: 'Caldera Eel', reg: 'caldera', z: 2, min: 90, max: 860, val: 140, shape: 'eel', c1: '#6a2010', c2: '#ffb060', glow: '#ff6a20', size: 52, spd: 76, w: 4 },
  { id: 'ventskate', name: 'Vent Skate', reg: 'caldera', z: 3, min: 200, max: 1300, val: 260, shape: 'ray', c1: '#8a2010', c2: '#ff6030', glow: '#ff5020', size: 52, spd: 56, w: 3 },
  { id: 'brimshark', name: 'Brimstone Shark', reg: 'caldera', z: 4, min: 400, max: 1760, val: 640, shape: 'shark', c1: '#4a140c', c2: '#ffb040', glow: '#ff4a18', size: 78, spd: 86, w: 1.2 },
  { id: 'titan', name: 'Caldera Titan', reg: 'caldera', z: 0, min: 32, max: 150, val: 1600, shape: 'squid', c1: '#6a1408', c2: '#ffd080', glow: '#ff4a18', size: 108, spd: 60, w: 0.16, leg: 1 }
];

export const HAZARDS = {
  jelly: { id: 'jelly', name: 'Jellyfish', shape: 'jelly', c1: '#ff8fc8', c2: '#ffd0ea', glow: '#ffb0dc', size: 34, spd: 22, lose: 1, hz: 1 },
  puffer: { id: 'puffer', name: 'Puffer', shape: 'puffer', c1: '#e8c060', c2: '#fff0b0', size: 32, spd: 40, lose: 2, hz: 1 },
  mine: { id: 'mine', name: 'Sea Mine', shape: 'mine', c1: '#3a3e48', c2: '#8a909c', size: 34, spd: 0, lose: -1, hz: 1 },
  siphon: { id: 'siphon', name: 'Siphonophore', shape: 'jelly', c1: '#6fd8ff', c2: '#c8f4ff', glow: '#8ae8ff', size: 38, spd: 18, lose: 2, hz: 1 },
  magma: { id: 'magma', name: 'Magma Vent', shape: 'jelly', c1: '#ff4a10', c2: '#ffd080', glow: '#ff6a20', size: 40, spd: 14, lose: 2, hz: 1 },
  ice: { id: 'ice', name: 'Ice Shard', shape: 'mine', c1: '#d7f4ff', c2: '#f7fbff', glow: '#b7e8ff', size: 36, spd: 10, lose: 2, hz: 1 },
  glyph: { id: 'glyph', name: 'Rune Jelly', shape: 'jelly', c1: '#1f8f6a', c2: '#d8ffe8', glow: '#7dffc2', size: 36, spd: 16, lose: 1, hz: 1 }
};

/* vals[level] is the current stat. cost[level] buys the next level. */
export const UPGRADES = {
  line: { name: 'Line Length', d: 'Reach deeper, richer zones', vals: [60, 100, 160, 240, 340, 460, 600, 760, 960, 1200, 1500, 1800], cost: [40, 110, 260, 520, 950, 1600, 2600, 4100, 6500, 9800, 14000], f: v => v + 'm' },
  hook: { name: 'Hook Rack', d: 'Fish you can carry per cast', vals: [3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20], cost: [30, 70, 150, 300, 520, 900, 1500, 2500, 4000, 6200, 9000], f: v => v + ' fish' },
  lure: { name: 'Swift Lure', d: 'Wider snag and snappier steering', vals: [0, 1, 2, 3, 4, 5, 6], cost: [60, 150, 350, 700, 1300, 2400], f: v => '+' + v * 15 + '%' },
  lantern: { name: 'Lantern', d: 'See further in the dark deep', vals: [90, 115, 140, 165, 190, 220, 250, 290, 340], cost: [80, 180, 400, 800, 1500, 2600, 4200, 6800], f: v => v + ' glow' },
  armor: { name: 'Steel Leader', d: 'Shrug off bumps on the way down', vals: [0, 1, 2, 3, 4, 5, 6], cost: [150, 400, 1000, 2200, 4200, 7000], f: v => v + ' shield' + (v === 1 ? '' : 's') },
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
  { id: 'leviathan', depth: 1090, x: 1.72 },
  { id: 'kraken', depth: 1640, x: -1.7 },
  { id: 'narwhal', depth: 52, x: 1.72 },
  { id: 'archon', depth: 54, x: -1.78 },
  { id: 'titan', depth: 50, x: 1.66 }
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
  { kind: 'fish', goal: 6, coins: 50, pearls: 0, text: 'Bring up 6 fish in one cast' },
  { kind: 'zone', arg: 5, goal: 2, coins: 180, pearls: 2, text: 'Catch 2 fish from the Core Rift' },
  { kind: 'trap', goal: 1, coins: 70, pearls: 1, text: 'Haul a seafloor trap' },
  { kind: 'dive', goal: 1, coins: 80, pearls: 1, text: 'Bank a treasure dive' }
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
  region: 'atoll',
  regions: ['atoll'],
  visited: ['atoll'],
  derby: {
    date: '', n: 0, total: 0, fish: 0, deep: 0, leg: 0,
    best: 0, medal: '', runScore: 0, runCast: 0, runOn: false, targets: null
  },
  perks: { drop: 0, sweet: 0, chest: 0, trapSlot: 0, trapYield: 0 },
  ach: {},
  traps: [],
  trapSeq: 0,
  stats: { trapsHauled: 0, treasureDives: 0, relics: 0, frenzy: 0 }
};

/* Pearls buy these once. vals[level] is the current rank. cost[level] buys the next. */
export const PERKS = {
  drop: {
    name: 'Quick-Drop', d: 'Start the dive already partway down',
    vals: [0, 40, 90, 150], cost: [2, 4, 7],
    f: v => v ? v + 'm start' : 'Surface'
  },
  sweet: {
    name: 'Wider Legend Sweet Spot', d: 'A wider safe band in legendary reel fights',
    vals: [0, 1, 2, 3], cost: [3, 5, 8],
    f: v => v ? '+' + v * 4 + '% band' : 'Standard'
  },
  chest: {
    name: 'Double-Chest Odds', d: 'Extra sunken chests on deep casts',
    vals: [0, 1, 2], cost: [4, 8],
    f: v => v ? '+' + v + ' chest' + (v === 1 ? '' : 's') : 'Normal'
  },
  trapSlot: {
    name: 'Extra Trap Slots', d: 'Deploy more traps at once',
    vals: [1, 2, 3], cost: [3, 6],
    f: v => v + ' slot' + (v === 1 ? '' : 's')
  },
  trapYield: {
    name: 'Extra Trap Yield', d: 'Hauled traps pay more coins and pearls',
    vals: [0, 1, 2, 3], cost: [2, 4, 7],
    f: v => v ? '+' + v * 25 + '%' : 'Base pay'
  }
};

export const PERK_KEYS = ['drop', 'sweet', 'chest', 'trapSlot', 'trapYield'];

export const ACHIEVEMENTS = [
  { id: 'depth120', name: 'Past the Reef', d: 'Reach 120m', coins: 40, pearls: 0, test: s => s.maxDepth >= 120 },
  { id: 'depth300', name: 'Midnight', d: 'Reach 300m', coins: 80, pearls: 1, test: s => s.maxDepth >= 300 },
  { id: 'depth550', name: 'Into the Abyss', d: 'Reach 550m', coins: 120, pearls: 1, test: s => s.maxDepth >= 550 },
  { id: 'depth850', name: 'Hadal', d: 'Reach 850m', coins: 180, pearls: 2, test: s => s.maxDepth >= 850 },
  { id: 'depth1200', name: 'The Rift Opens', d: 'Reach 1200m', coins: 260, pearls: 2, test: s => s.maxDepth >= 1200 },
  { id: 'depth1800', name: 'Core Touched', d: 'Reach 1800m', coins: 400, pearls: 3, test: s => s.maxDepth >= 1800 },
  { id: 'leg1', name: 'First Legend', d: 'Land 1 legend', coins: 100, pearls: 1, test: s => legendTotal(s) >= 1 },
  { id: 'leg3', name: 'Legend Hunter', d: 'Land 3 legends', coins: 200, pearls: 2, test: s => legendTotal(s) >= 3 },
  { id: 'leg6', name: 'Six Crowns', d: 'Land all 6 zone legends', coins: 500, pearls: 4, test: s => ['marlin', 'oarfish', 'gsquid', 'ghost', 'leviathan', 'kraken'].every(id => (s.legends && s.legends[id]) || (s.jr && s.jr[id])) },
  { id: 'trap1', name: 'First Haul', d: 'Haul 1 trap', coins: 50, pearls: 1, test: s => ((s.stats && s.stats.trapsHauled) || 0) >= 1 },
  { id: 'trap5', name: 'Trap Line', d: 'Haul 5 traps', coins: 140, pearls: 2, test: s => ((s.stats && s.stats.trapsHauled) || 0) >= 5 },
  { id: 'dive1', name: 'Bell Diver', d: 'Bank 1 treasure dive', coins: 60, pearls: 1, test: s => ((s.stats && s.stats.treasureDives) || 0) >= 1 },
  { id: 'dive5', name: 'Wreck Diver', d: 'Bank 5 treasure dives', coins: 180, pearls: 2, test: s => ((s.stats && s.stats.treasureDives) || 0) >= 5 },
  { id: 'journal10', name: 'Field Notes', d: 'Log 10 species', coins: 70, pearls: 1, test: s => Object.keys(s.jr || {}).length >= 10 },
  { id: 'journal36', name: 'Full Journal', d: 'Log all 36 species', coins: 600, pearls: 5, test: s => homeLogged(s) >= 36 },
  { id: 'chart2', name: 'Off the Atoll', d: 'Sail to a second region', coins: 80, pearls: 1, test: s => regionVisitCount(s) >= 2 },
  { id: 'chart4', name: 'Four Waters', d: 'Sail all 4 regions', coins: 240, pearls: 2, test: s => regionVisitCount(s) >= 4 },
  { id: 'regleg', name: 'Foreign Legend', d: 'Land a regional legend', coins: 160, pearls: 2, test: s => regionalLegendsLanded(s) >= 1 }
];

export const TRAPS = [
  {
    id: 'lobster', name: 'Shallow Lobster Trap', zone: 0, cost: 80, casts: 2, minutes: 8,
    blurb: 'A wooden trap for the sunlit seafloor',
    catches: [
      { name: 'Spiny Lobster', coins: 28, pearls: 0, w: 6 },
      { name: 'Harbor Crab', coins: 18, pearls: 0, w: 5 },
      { name: 'Sunken Cork', coins: 12, pearls: 1, w: 2 }
    ]
  },
  {
    id: 'crab', name: 'Twilight Crab Pot', zone: 1, cost: 180, casts: 2, minutes: 12,
    blurb: 'A wire pot for the reef shelf',
    catches: [
      { name: 'King Crab', coins: 55, pearls: 0, w: 5 },
      { name: 'Reef Lobster', coins: 40, pearls: 0, w: 4 },
      { name: 'Brass Compass', coins: 22, pearls: 1, w: 2 }
    ]
  },
  {
    id: 'cage', name: 'Deep Relic Cage', zone: 3, cost: 420, casts: 3, minutes: 18,
    blurb: 'An iron cage for the abyss floor',
    catches: [
      { name: 'Giant Isopod', coins: 120, pearls: 1, w: 4 },
      { name: 'Abyssal Crab', coins: 90, pearls: 0, w: 4 },
      { name: 'Sunken Trinket', coins: 40, pearls: 2, w: 2 }
    ]
  },
  {
    id: 'rift', name: 'Rift Magma Cage', zone: 5, cost: 900, casts: 3, minutes: 25,
    blurb: 'A cinder cage for the core rift',
    catches: [
      { name: 'Magma Crab', coins: 220, pearls: 1, w: 4 },
      { name: 'Vent Lobster', coins: 180, pearls: 1, w: 4 },
      { name: 'Cinder Relic', coins: 80, pearls: 3, w: 2 }
    ]
  },
  {
    id: 'arctic', name: 'Arctic Crab Trap', region: 'fjord', zone: 0, cost: 140, casts: 2, minutes: 8,
    blurb: 'An ice trap for Glacier Fjord',
    catches: [
      { name: 'Arctic King Crab', coins: 48, pearls: 0, w: 5 },
      { name: 'Glacial Shrimp', coins: 32, pearls: 0, w: 5 },
      { name: 'Ivory Tusk Chip', coins: 18, pearls: 1, w: 2 }
    ]
  },
  {
    id: 'idol', name: 'Ruin Relic Trap', region: 'ruins', zone: 1, cost: 280, casts: 2, minutes: 12,
    blurb: 'A stone trap for the Sunken Ruins',
    catches: [
      { name: 'Ancient Coin', coins: 70, pearls: 1, w: 5 },
      { name: 'Barnacle Idol', coins: 90, pearls: 1, w: 4 },
      { name: 'Temple Bead', coins: 36, pearls: 2, w: 2 }
    ]
  },
  {
    id: 'geode', name: 'Caldera Vent Trap', region: 'caldera', zone: 4, cost: 520, casts: 3, minutes: 16,
    blurb: 'A cinder trap for the Volcanic Caldera',
    catches: [
      { name: 'Obsidian Geode', coins: 140, pearls: 1, w: 5 },
      { name: 'Vent Crab', coins: 110, pearls: 1, w: 4 },
      { name: 'Magma Pearl', coins: 60, pearls: 2, w: 2 }
    ]
  }
];

export const DIVE_RELICS = [
  ['Clay Figurine', 'Bronze Hook', 'Sailor Button'],
  ['Reef Idol', 'Glass Float', 'Coral Beads'],
  ['Midnight Locket', 'Iron Nail', 'Dark Case'],
  ['Abyss Chalice', 'Bone Comb', 'Ink Vial'],
  ['Hadal Mask', 'Trench Bell', 'Black Glass'],
  ['Magma Idol', 'Cinder Coin', 'Rift Shard']
];

/* Four sailing regions. Sunset Atoll keeps the classic trench.
   The other three swap palette, fish, traps, and dive relics. */
export const REGIONS = [
  {
    id: 'atoll',
    name: 'Sunset Atoll',
    short: 'Atoll',
    blurb: 'Warm sunset water and the classic trench.',
    unlock: { free: true },
    sky: { hor: '#ff9e57', mid: '#8c477a', top: '#14245c', glow: '#ffb866', disc: '#fff6d8' },
    sunDir: [0.62, 0.22, -0.28],
    water: { deep: '#053861', mid: '#197aa3', spec: '#ffe6b3' },
    fogAbove: '#c98462',
    hemi: '#ffc8a0',
    ground: '#123050',
    sun: '#fff0d0',
    ambient: '#bfd8ee',
    rock: '#1a5278',
    cloud: '#fff6ee',
    wallMix: 0,
    wall: '#1a5278'
  },
  {
    id: 'fjord',
    name: 'Glacier Fjord',
    short: 'Fjord',
    blurb: 'Icy blue water, drifting bergs, and cold-water hunters.',
    unlock: { species: 4, coins: 150, pearls: 1 },
    sky: { hor: '#d7f4ff', mid: '#7eb6d8', top: '#16324a', glow: '#e8fbff', disc: '#ffffff' },
    sunDir: [0.2, 0.55, -0.4],
    water: { deep: '#063044', mid: '#7ec8e0', spec: '#f4fbff' },
    fogAbove: '#b7d4e4',
    hemi: '#e7f7ff',
    ground: '#0c3048',
    sun: '#e7f4ff',
    ambient: '#d0ecff',
    rock: '#c5dbe8',
    cloud: '#f7fbff',
    wallMix: 0.72,
    wall: '#9fb8c8'
  },
  {
    id: 'ruins',
    name: 'Sunken Ruins',
    short: 'Ruins',
    blurb: 'Emerald twilight over a drowned temple.',
    unlock: { species: 12, coins: 600, pearls: 3 },
    sky: { hor: '#1f8f6a', mid: '#145a48', top: '#071820', glow: '#7dffc2', disc: '#d8ffe8' },
    sunDir: [-0.2, 0.15, -0.4],
    water: { deep: '#04281c', mid: '#1f8f6a', spec: '#b6ffd0' },
    fogAbove: '#1a4a38',
    hemi: '#9dffc8',
    ground: '#062018',
    sun: '#c8ffe0',
    ambient: '#b7f0d0',
    rock: '#1a6848',
    cloud: '#c8e6d4',
    wallMix: 0.62,
    wall: '#145c40'
  },
  {
    id: 'caldera',
    name: 'Volcanic Caldera',
    short: 'Caldera',
    blurb: 'Ash sky, magma vents, and rich deep water.',
    unlock: { species: 18, coins: 1500, pearls: 8 },
    sky: { hor: '#ff7a3a', mid: '#6a2418', top: '#1a0c0c', glow: '#ffb060', disc: '#ffe0b0' },
    sunDir: [0.1, 0.18, -0.2],
    water: { deep: '#3a1008', mid: '#a84820', spec: '#ffd0a0' },
    fogAbove: '#5a3428',
    hemi: '#ff7840',
    ground: '#2a0808',
    sun: '#ff6030',
    ambient: '#ffb080',
    rock: '#4a2018',
    cloud: '#6a625c',
    wallMix: 0.7,
    wall: '#5a2414'
  }
];

export const REGION_HZ = {
  fjord: { ice: 4, jelly: 1 },
  ruins: { glyph: 4, siphon: 1 },
  caldera: { magma: 4, mine: 1 }
};

export const REGION_RELICS = {
  fjord: ['Viking Helm', 'Rune Stone', 'Ivory Comb', 'Longship Nail'],
  ruins: ['Sunken Amphora', 'Temple Mask', 'Marble Fragment', 'Oracle Bowl'],
  caldera: ['Obsidian Blade', 'Caldera Idol', 'Cinder Crown', 'Vent Bell']
};

export const REGION_BOXES = {
  atoll: 'Shipwreck Strongbox',
  fjord: 'Longship Chest',
  ruins: 'Temple Coffer',
  caldera: 'Cinder Strongbox'
};

export const REGION_CLAMS = {
  atoll: 'Pearl Clam',
  fjord: 'Ice Pearl',
  ruins: 'Temple Pearl',
  caldera: 'Vent Pearl'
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

export function zoneRgb(meters, regionId) {
  const z = zoneIndex(Math.max(0, meters));
  const zone = ZONES[z];
  const next = z < ZONES.length - 1 ? ZONES[z + 1].min : zone.min + 600;
  const t = (meters - zone.min) / Math.max(1, next - zone.min);
  const rgb = lerpColor(zone.colors[0], zone.colors[1], t);
  const region = regionById(regionId || 'atoll');
  if (!region.wallMix) return rgb;
  const tint = hexRgb(region.water.deep);
  const k = region.wallMix * 0.85;
  return [
    rgb[0] * (1 - k) + tint[0] * k,
    rgb[1] * (1 - k) + tint[1] * k,
    rgb[2] * (1 - k) + tint[2] * k
  ];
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
  for (const s of SPECIES) if (!s.reg && s.z === z && save.jr[s.id]) n++;
  return n;
}

export function regionById(id) {
  return REGIONS.find(r => r.id === id) || REGIONS[0];
}

export function speciesIn(regionId) {
  const id = regionId || 'atoll';
  return SPECIES.filter(s => (s.reg || 'atoll') === id);
}

export function regionCaught(save, regionId) {
  let n = 0;
  const jr = (save && save.jr) || {};
  for (const s of speciesIn(regionId)) if (jr[s.id]) n++;
  return n;
}

export function homeLogged(save) {
  let n = 0;
  const jr = (save && save.jr) || {};
  for (const s of SPECIES) if (!s.reg && jr[s.id]) n++;
  return n;
}

export function regionVisitCount(save) {
  const bag = Array.isArray(save && save.visited) ? save.visited : ['atoll'];
  return new Set(bag).size;
}

export function regionalLegendsLanded(save) {
  const ids = ['narwhal', 'archon', 'titan'];
  let n = 0;
  for (const id of ids) {
    if ((save.legends && save.legends[id]) || (save.jr && save.jr[id])) n++;
  }
  return n;
}

export function isRegionOpen(save, id) {
  const region = REGIONS.find(r => r.id === id);
  if (!region) return false;
  if (region.unlock && region.unlock.free) return true;
  const list = Array.isArray(save && save.regions) ? save.regions : ['atoll'];
  return list.includes(region.id);
}

export function regionRequirementMet(save, region) {
  const u = (region && region.unlock) || {};
  if (u.free) return true;
  if (u.species != null && loggedSpecies(save) >= u.species) return true;
  if (u.coins != null && ((save.coins | 0) >= u.coins)) return true;
  if (u.pearls != null && ((save.pearls || 0) >= u.pearls)) return true;
  return false;
}

export function regionUnlockText(region) {
  const u = (region && region.unlock) || {};
  if (u.free) return 'Open from the start';
  const bits = [];
  if (u.species) bits.push('log ' + u.species + ' species');
  if (u.coins) bits.push('hold ' + Number(u.coins).toLocaleString('en-US') + ' coins');
  if (u.pearls) bits.push('hold ' + u.pearls + (u.pearls === 1 ? ' pearl' : ' pearls'));
  if (bits.length === 1) return bits[0];
  if (!bits.length) return 'keep fishing';
  return bits.slice(0, -1).join(', ') + ', or ' + bits[bits.length - 1];
}

export function legendTotal(save) {
  let n = 0;
  const bag = save.legends || {};
  for (const k in bag) n += bag[k] | 0;
  return n;
}

export function legendSpeciesCaught(save) {
  const roster = SPECIES.filter(s => s.leg);
  let n = 0;
  for (const s of roster) if ((save.legends && save.legends[s.id]) || (save.jr && save.jr[s.id])) n++;
  return n;
}

export function legendRoster() {
  return SPECIES.filter(s => s.leg).length;
}

export function loggedSpecies(save) {
  let n = 0;
  const jr = save.jr || {};
  for (const s of SPECIES) if (jr[s.id]) n++;
  return n;
}

export function perkValue(save, key) {
  const p = PERKS[key];
  if (!p) return 0;
  const lv = save.perks && save.perks[key] != null ? save.perks[key] : 0;
  const i = Math.max(0, Math.min(p.vals.length - 1, lv | 0));
  return p.vals[i];
}

export function sweetFor(level) {
  const n = Math.max(0, Math.min(3, level | 0));
  return { lo: +(0.34 - n * 0.02).toFixed(3), hi: +(0.68 + n * 0.02).toFixed(3) };
}

export function unlockedDiveDepth(save) {
  let maxZ = 0;
  const zones = Array.isArray(save.zones) ? save.zones : [0];
  for (const z of zones) if ((z | 0) > maxZ && (z | 0) < ZONES.length) maxZ = z | 0;
  const next = ZONES[maxZ + 1];
  if (!next) return 1800;
  return Math.max(30, next.min - 1);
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
