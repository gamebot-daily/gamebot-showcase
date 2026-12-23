/**
 * 10 Handcrafted Sectors + 6-Tier Branching Corporate Tower + Endless Generator
 * Coordinate convention: Arena spans [-width/2, width/2] in X and [-depth/2, depth/2] in Z.
 * Walls: { x, z, w, d, type?: 'wall' | 'glass' | 'railing' }
 * Open edges: openEdges array containing any of 'north' | 'south' | 'east' | 'west'
 */

export const SECTORS = [
  {
    id: 'skyline_helipad',
    code: 'SECTOR 01',
    name: 'SKYLINE HELIPAD',
    tier: 1,
    reward: 350,
    width: 37,
    depth: 28,
    openEdges: ['east'],
    spawn: { x: -12.6, z: 0 },
    extract: { x: 12.6, z: 0 },
    briefing: "STEAL THE FLIGHT RECORDER — Stay near the locked console to take it, then reach extraction. Guards are optional. Cryo, the amber turret, the alarm, barrels, and the east ledge can set up the hold.",
    walls: [
      { x: -3.4, z: -5.7, w: 4.6, d: 1.7, type: 'wall' },
      { x: -3.4, z: 5.8, w: 4.6, d: 1.7, type: 'wall' },
      { x: 5.8, z: 0, w: 1.4, d: 8, type: 'glass' },
      { x: 17.9, z: -8, w: 0.6, d: 9.2, type: 'railing' },
      { x: 17.9, z: 8, w: 0.6, d: 9.2, type: 'railing' }
    ],
    props: [
      { type: 'alarm', x: 12.6, z: -9.8 },
      { type: 'cryo_canister', x: 2.3, z: -6.3 },
      { type: 'plasma_barrel', x: 7.5, z: -4.4 },
      { type: 'plasma_barrel', x: 10.9, z: 3.7 },
      { type: 'plasma_barrel', x: 3.5, z: 6.9 },
      { type: 'hack_turret', x: 5.2, z: -1.7 },
      { type: 'flight_recorder', x: 8.4, z: 0.4 },
      { type: 'data_cache', x: 16.1, z: 9.2 }
    ],
    enemies: [
      { type: 'turret', x: 1.2, z: -2.9 },
      { type: 'armored', x: 5.8, z: -1.1 },
      { type: 'striker', x: 9.2, z: -5.7 },
      { type: 'striker', x: 14.4, z: 5.2 },
      { type: 'turret', x: 10.4, z: 8 }
    ]
  },
  {
    id: 'obsidian_atrium',
    code: 'SECTOR 02',
    name: 'OBSIDIAN ATRIUM',
    tier: 2,
    reward: 420,
    width: 39,
    depth: 30,
    openEdges: [],
    spawn: { x: -14.9, z: 9.2 },
    extract: { x: 15, z: -9.2 },
    briefing: "CRYO CONDUIT ONLINE — Weave your wire near the glowing Cryo Conduit to freeze Shield Drones, then dash through them to shatter.",
    walls: [
      { x: -5.7, z: 0, w: 3.5, d: 3.5, type: 'wall' },
      { x: 5.8, z: 0, w: 3.5, d: 3.5, type: 'wall' },
      { x: 0, z: -6.9, w: 8, d: 1.3, type: 'glass' },
      { x: 0, z: 6.9, w: 8, d: 1.3, type: 'glass' }
    ],
    props: [
      { type: 'cryo_conduit', x: 0, z: 0 },
      { type: 'alarm', x: 13.8, z: 10.4 },
      { type: 'cryo_canister', x: -8, z: -8 },
      { type: 'plasma_barrel', x: 6.9, z: -4.6 },
      { type: 'plasma_barrel', x: -5.7, z: 5.8 }
    ],
    enemies: [
      { type: 'shield', x: -1.1, z: -2.9 },
      { type: 'shield', x: 1.2, z: 2.9 },
      { type: 'armored', x: 4.6, z: -4.6 },
      { type: 'striker', x: 10.4, z: 6.9 },
      { type: 'turret', x: -10.3, z: -9.2 },
      { type: 'sniper', x: 13.8, z: -2.3 }
    ]
  },
  {
    id: 'echo_corridor',
    code: 'SECTOR 03',
    name: 'ECHO CORRIDOR',
    tier: 2,
    reward: 460,
    width: 41,
    depth: 28,
    openEdges: [],
    spawn: { x: -16.1, z: 6.9 },
    extract: { x: 16.1, z: -6.9 },
    briefing: "TIME-ECHO SHOWCASE — Dash along the lower hall, press [R] to deploy your TIME-ECHO clone, or press [R] again to PHASE-SWAP across laser gates!",
    walls: [
      { x: -6.9, z: 0, w: 13.8, d: 1.7, type: 'wall' },
      { x: 11.5, z: 0, w: 9.2, d: 1.7, type: 'wall' },
      { x: -1.1, z: -6.9, w: 1.3, d: 6.9, type: 'glass' },
      { x: 5.8, z: 6.9, w: 1.3, d: 6.9, type: 'glass' }
    ],
    laserGates: [
      { x: 3.5, z: 0, w: 6.3, d: 0.8 }
    ],
    props: [
      { type: 'power_node', id: 'n1', x: -13.8, z: -9.2 },
      { type: 'volt_server', x: 9.2, z: 6.9 },
      { type: 'alarm', x: 16.1, z: 9.2 },
      { type: 'plasma_barrel', x: 0, z: -3.4 },
      { type: 'hack_turret', x: -6.9, z: 0 }
    ],
    enemies: [
      { type: 'striker', x: -4.6, z: 6.9 },
      { type: 'armored', x: 0, z: 4.6 },
      { type: 'striker', x: 10.4, z: 6.9 },
      { type: 'wire_cutter', x: 2.3, z: -6.9 },
      { type: 'sniper', x: 15, z: -9.2 },
      { type: 'turret', x: -9.2, z: -6.9 }
    ]
  },
  {
    id: 'cryo_vault',
    code: 'SECTOR 04',
    name: 'CRYO-VAULT 09',
    tier: 3,
    reward: 500,
    width: 41,
    depth: 30,
    openEdges: [],
    spawn: { x: -16.1, z: 0 },
    extract: { x: 16.1, z: 0 },
    briefing: "BLADE PARRY & LASER GATES — Dash directly through incoming sniper bolts to reflect them at 2x speed. Smash Power Nodes to drop security beams.",
    walls: [
      { x: -4.6, z: -9.2, w: 2.3, d: 9.2, type: 'wall' },
      { x: -4.6, z: 9.2, w: 2.3, d: 9.2, type: 'wall' },
      { x: 6.9, z: -6.9, w: 2.3, d: 9.2, type: 'wall' },
      { x: 6.9, z: 6.9, w: 2.3, d: 9.2, type: 'wall' }
    ],
    laserGates: [
      { x: 6.9, z: 0, w: 0.9, d: 5.2 }
    ],
    props: [
      { type: 'power_node', id: 'n_vault', x: -1.1, z: -11.5 },
      { type: 'cryo_conduit', x: 1.2, z: 0 },
      { type: 'cryo_canister', x: 11.5, z: -5.7 },
      { type: 'cryo_canister', x: 11.5, z: 5.8 },
      { type: 'alarm', x: 15, z: -10.3 },
      { type: 'plasma_barrel', x: 5.8, z: -6.9 },
      { type: 'plasma_barrel', x: -4.6, z: 4.6 }
    ],
    enemies: [
      { type: 'sniper', x: 13.8, z: -8 },
      { type: 'sniper', x: 13.8, z: 8 },
      { type: 'shield', x: 1.2, z: 5.8 },
      { type: 'shield', x: 1.2, z: -5.7 },
      { type: 'armored', x: -5.7, z: 0 },
      { type: 'striker', x: -9.2, z: 9.2 },
      { type: 'wire_cutter', x: 11.5, z: 0 }
    ]
  },
  {
    id: 'server_farm',
    code: 'SECTOR 05',
    name: 'HIGH-VOLTAGE SERVER FARM',
    tier: 3,
    reward: 560,
    width: 44,
    depth: 30,
    openEdges: [],
    spawn: { x: -17.2, z: -10.3 },
    extract: { x: 17.3, z: 10.4 },
    briefing: "VOLT SERVERS & DATA VAULT — Anchor wires near gold Volt Servers to electrify your web. Breaching the Data Vault pays +₵650 but triggers LOUD PHASE.",
    walls: [
      { x: -9.2, z: -2.3, w: 2.3, d: 10.4, type: 'wall' },
      { x: 0, z: 3.5, w: 2.3, d: 10.4, type: 'wall' },
      { x: 9.2, z: -3.4, w: 2.3, d: 10.4, type: 'wall' },
      { x: -4.6, z: 9.2, w: 6.9, d: 1.3, type: 'glass' },
      { x: 4.6, z: -9.2, w: 6.9, d: 1.3, type: 'glass' }
    ],
    props: [
      { type: 'volt_server', x: -4.6, z: -2.3 },
      { type: 'volt_server', x: 4.6, z: 3.5 },
      { type: 'data_vault', x: 15, z: -10.3 },
      { type: 'alarm', x: -13.8, z: 10.4 },
      { type: 'plasma_barrel', x: -2.3, z: -6.9 },
      { type: 'plasma_barrel', x: 9.2, z: 2.3 },
      { type: 'plasma_barrel', x: 0, z: 5.8 },
      { type: 'hack_turret', x: 12.6, z: -1.1 }
    ],
    enemies: [
      { type: 'wire_cutter', x: -3.4, z: 4.6 },
      { type: 'wire_cutter', x: 5.8, z: -5.7 },
      { type: 'turret', x: -12.6, z: 4.6 },
      { type: 'turret', x: 13.8, z: -4.6 },
      { type: 'enforcer', x: 2.3, z: -9.2 },
      { type: 'armored', x: -2.3, z: -4.6 },
      { type: 'striker', x: 12.6, z: 5.8 }
    ]
  },
  {
    id: 'maglev_skybridge',
    code: 'SECTOR 06',
    name: 'MAGLEV SKYBRIDGE',
    tier: 4,
    reward: 620,
    width: 48,
    depth: 23,
    openEdges: ['north', 'south'],
    spawn: { x: -19.5, z: 0 },
    extract: { x: 19.5, z: 0 },
    briefing: "DUAL ABYSS EDGES & LINK-TWINS — Shatter railings on both edges for Gravity Kills. Catch both orange-tethered Link-Twins together or they reboot!",
    walls: [
      { x: -9.2, z: 0, w: 3.5, d: 5.2, type: 'wall' },
      { x: 0, z: -4, w: 4.6, d: 1.3, type: 'glass' },
      { x: 0, z: 4, w: 4.6, d: 1.3, type: 'glass' },
      { x: 10.4, z: 0, w: 3.5, d: 5.2, type: 'wall' },
      { x: -10.3, z: -11.2, w: 13.8, d: 0.6, type: 'railing' },
      { x: 10.4, z: -11.2, w: 13.8, d: 0.6, type: 'railing' },
      { x: -10.3, z: 11.2, w: 13.8, d: 0.6, type: 'railing' },
      { x: 10.4, z: 11.2, w: 13.8, d: 0.6, type: 'railing' }
    ],
    props: [
      { type: 'cryo_canister', x: -3.4, z: -7.5 },
      { type: 'cryo_canister', x: 4.6, z: 7.5 },
      { type: 'alarm', x: 17.3, z: -7.5 },
      { type: 'plasma_barrel', x: 2.3, z: -2.3 },
      { type: 'plasma_barrel', x: -5.7, z: 2.3 }
    ],
    enemies: [
      { type: 'link_twin', pairId: 'tw1', x: -2.3, z: -6.9 },
      { type: 'link_twin', pairId: 'tw1', x: -2.3, z: 6.9 },
      { type: 'sniper', x: 16.1, z: -5.7 },
      { type: 'sniper', x: 16.1, z: 5.8 },
      { type: 'shield', x: 5.8, z: 0 },
      { type: 'armored', x: -9.2, z: 0 },
      { type: 'striker', x: -12.6, z: 5.8 },
      { type: 'enforcer', x: 13.8, z: 0 }
    ]
  },
  {
    id: 'security_hub',
    code: 'SECTOR 07',
    name: 'SECURITY COMMAND HUB',
    tier: 4,
    reward: 650,
    specialBonus: 'boss_pylon_disable',
    width: 44,
    depth: 32,
    openEdges: [],
    spawn: { x: 0, z: 12.6 },
    extract: { x: 0, z: -12.6 },
    briefing: "STRATEGIC TARGET — Clearing this Security Hub permanently destroys 1 of ARCHON-IX's orbital Shield Pylons on the Penthouse floor!",
    walls: [
      { x: -10.3, z: 0, w: 2.3, d: 11.5, type: 'wall' },
      { x: 10.4, z: 0, w: 2.3, d: 11.5, type: 'wall' },
      { x: 0, z: 2.3, w: 8, d: 1.7, type: 'wall' },
      { x: 0, z: -4.6, w: 10.4, d: 1.3, type: 'glass' }
    ],
    laserGates: [
      { x: -15.5, z: 0, w: 7.5, d: 0.9 },
      { x: 15.5, z: 0, w: 7.5, d: 0.9 }
    ],
    props: [
      { type: 'power_node', id: 'sec_n1', x: -16.1, z: 10.4 },
      { type: 'power_node', id: 'sec_n2', x: 16.1, z: 10.4 },
      { type: 'alarm', x: -16.1, z: -10.3 },
      { type: 'alarm', x: 16.1, z: -10.3 },
      { type: 'volt_server', x: 0, z: -1.1 },
      { type: 'plasma_barrel', x: -2.3, z: -5.7 },
      { type: 'plasma_barrel', x: 3.5, z: 3.5 },
      { type: 'hack_turret', x: -9.2, z: -2.3 }
    ],
    enemies: [
      { type: 'enforcer', x: -4.6, z: -9.2 },
      { type: 'enforcer', x: 4.6, z: -9.2 },
      { type: 'armored', x: 0, z: 3.5 },
      { type: 'turret', x: -14.9, z: -5.7 },
      { type: 'turret', x: 15, z: -5.7 },
      { type: 'wire_cutter', x: -5.7, z: 5.8 },
      { type: 'wire_cutter', x: 5.8, z: 5.8 },
      { type: 'sniper', x: 0, z: -11.5 }
    ]
  },
  {
    id: 'glass_garden',
    code: 'SECTOR 08',
    name: 'EXECUTIVE GLASS GARDEN',
    tier: 5,
    reward: 740,
    width: 46,
    depth: 35,
    openEdges: ['west', 'east'],
    spawn: { x: 0, z: 13.8 },
    extract: { x: 0, z: -13.8 },
    briefing: "ELEMENTAL SANDBOX — Combine Cryo Conduits, Volt Servers, and Time-Echo weaves through the shatterable glass conservatory.",
    walls: [
      { x: -8, z: -4.6, w: 1.3, d: 11.5, type: 'glass' },
      { x: 8, z: -4.6, w: 1.3, d: 11.5, type: 'glass' },
      { x: 0, z: 4.6, w: 12.6, d: 1.3, type: 'glass' },
      { x: -13.8, z: 4.6, w: 3.5, d: 3.5, type: 'wall' },
      { x: 13.8, z: 4.6, w: 3.5, d: 3.5, type: 'wall' },
      { x: -22.5, z: 0, w: 0.6, d: 20.7, type: 'railing' },
      { x: 22.5, z: 0, w: 0.6, d: 20.7, type: 'railing' }
    ],
    props: [
      { type: 'cryo_conduit', x: -4.6, z: -2.3 },
      { type: 'volt_server', x: 4.6, z: -2.3 },
      { type: 'data_vault', x: -17.2, z: -11.5 },
      { type: 'alarm', x: 17.3, z: -11.5 },
      { type: 'plasma_barrel', x: 0, z: 5.8 },
      { type: 'plasma_barrel', x: -11.5, z: -3.4 },
      { type: 'hack_turret', x: 11.5, z: 2.3 }
    ],
    enemies: [
      { type: 'link_twin', pairId: 'gg1', x: -12.6, z: -8 },
      { type: 'link_twin', pairId: 'gg1', x: 12.6, z: -8 },
      { type: 'shield', x: -4.6, z: 8 },
      { type: 'shield', x: 4.6, z: 8 },
      { type: 'armored', x: -9.2, z: 4.6 },
      { type: 'armored', x: 9.2, z: 4.6 },
      { type: 'wire_cutter', x: 0, z: 0 },
      { type: 'sniper', x: -18.4, z: 0 },
      { type: 'sniper', x: 18.4, z: 0 },
      { type: 'enforcer', x: 0, z: -10.3 }
    ]
  },
  {
    id: 'ripperdoc_clinic',
    code: 'SECTOR 09',
    name: 'BLACK-MARKET RIPPERDOC',
    tier: 5,
    reward: 0,
    isShop: true,
    width: 32,
    depth: 23,
    openEdges: [],
    spawn: { x: 0, z: 6.9 },
    extract: { x: 0, z: -6.9 },
    briefing: "SAFE FLOOR — Spend Credits on illegal Cyberware, Shield repairs, and Capacitor overclocks before the Penthouse assault.",
    walls: [],
    props: [],
    enemies: []
  },
  {
    id: 'penthouse_sanctum',
    code: 'SECTOR 10',
    name: 'ORBITAL PENTHOUSE SANCTUM',
    tier: 6,
    reward: 1200,
    isBoss: true,
    width: 48,
    depth: 37,
    openEdges: ['north', 'east', 'west'],
    spawn: { x: 0, z: 13.8 },
    extract: { x: 0, z: -13.8 },
    briefing: "BOSS ENGAGEMENT — Destroy ARCHON-IX's orbiting Shield Pylons, parry its plasma barrages, and trap the mech inside Vector Snaps!",
    walls: [
      { x: -12.6, z: 5.8, w: 3.5, d: 3.5, type: 'wall' },
      { x: 12.6, z: 5.8, w: 3.5, d: 3.5, type: 'wall' },
      { x: -12.6, z: -5.7, w: 3.5, d: 3.5, type: 'wall' },
      { x: 12.6, z: -5.7, w: 3.5, d: 3.5, type: 'wall' },
      { x: 0, z: -17.9, w: 23, d: 0.6, type: 'railing' },
      { x: -23.7, z: 0, w: 0.6, d: 20.7, type: 'railing' },
      { x: 23.7, z: 0, w: 0.6, d: 20.7, type: 'railing' }
    ],
    props: [
      { type: 'cryo_conduit', x: -17.2, z: 0 },
      { type: 'volt_server', x: 17.3, z: 0 },
      { type: 'cryo_canister', x: -6.9, z: -10.3 },
      { type: 'cryo_canister', x: 6.9, z: -10.3 },
      { type: 'plasma_barrel', x: -4.6, z: 2.3 },
      { type: 'plasma_barrel', x: 4.6, z: 2.3 },
      { type: 'plasma_barrel', x: 0, z: -9.2 },
      { type: 'hack_turret', x: -11.5, z: -6.9 }
    ],
    enemies: [
      { type: 'boss_archon', x: 0, z: -3.4 },
      { type: 'armored', x: -11.5, z: -2.3 },
      { type: 'armored', x: 11.5, z: -2.3 },
      { type: 'turret', x: -18.4, z: 11.5 },
      { type: 'turret', x: 18.4, z: 11.5 }
    ]
  }
];

export const TOWER_TIERS = [
  { tier: 1, label: 'FLOOR 10', nodes: ['skyline_helipad'] },
  { tier: 2, label: 'FLOOR 28', nodes: ['obsidian_atrium', 'echo_corridor'] },
  { tier: 3, label: 'FLOOR 46', nodes: ['cryo_vault', 'server_farm'] },
  { tier: 4, label: 'FLOOR 64', nodes: ['maglev_skybridge', 'security_hub'] },
  { tier: 5, label: 'FLOOR 82', nodes: ['glass_garden', 'ripperdoc_clinic'] },
  { tier: 6, label: 'PENTHOUSE', nodes: ['penthouse_sanctum'] }
];
export function getSectorById(id) {
  return SECTORS.find((s) => s.id === id) || SECTORS[0];
}

export function generateEndlessSector(wave) {
  const w = Math.min(51, 37 + Math.floor(wave / 2) * 2);
  const d = Math.min(35, 25 + Math.floor(wave / 3) * 2);
  const openEdges = wave % 2 === 0 ? ['east', 'west'] : ['north'];
  const walls = [];
  const props = [];
  const enemies = [];

  // Symmetric obsidian pillars + glass dividers
  const pillarCount = 2 + (wave % 3);
  for (let i = 0; i < pillarCount; i++) {
    const px = ((i % 2 === 0 ? -1 : 1) * (5.8 + (i * 3) % 8.1));
    const pz = ((i < 2 ? -1 : 1) * 5.2);
    walls.push({ x: px, z: pz, w: 3, d: 3, type: 'wall' });
  }
  walls.push({ x: 0, z: -4, w: 6.9, d: 1.3, type: 'glass' });
  walls.push({ x: 0, z: 4,  w: 6.9, d: 1.3, type: 'glass' });

  props.push({ type: 'cryo_conduit', x: -w * 0.25, z: 0 });
  props.push({ type: 'volt_server',  x: w * 0.25,  z: 0 });
  props.push({ type: 'alarm',        x: w * 0.36,  z: -d * 0.34 });
  props.push({ type: 'cryo_canister', x: 0, z: 0 });
  props.push({ type: 'plasma_barrel', x: -4.6, z: -d * 0.22 });
  props.push({ type: 'plasma_barrel', x: 5.8, z: d * 0.18 });
  if (wave >= 2) {
    props.push({ type: 'hack_turret', x: 0, z: -d * 0.12 });
  }
  if (wave >= 4) {
    props.push({ type: 'plasma_barrel', x: w * 0.2, z: 0 });
  }

  const pool = ['striker', 'turret', 'shield', 'sniper', 'wire_cutter', 'enforcer', 'armored'];
  const count = Math.min(13, 4 + wave);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const radX = w * 0.32;
    const radZ = d * 0.30;
    const ex = Math.cos(angle) * radX;
    const ez = Math.sin(angle) * radZ;
    let type = pool[(i + wave) % pool.length];
    if (type === 'armored' && wave < 2 && i % 3 !== 0) type = 'striker';
    if (wave >= 5 && type === 'striker' && i % 4 === 0) type = 'armored';
    enemies.push({ type, x: ex, z: ez });
  }

  if (wave >= 3 && wave % 2 === 1) {
    enemies.push({ type: 'link_twin', pairId: 'end_tw', x: -6.9, z: -d * 0.28 });
    enemies.push({ type: 'link_twin', pairId: 'end_tw', x: 6.9,  z: -d * 0.28 });
  }

  return {
    id: `endless_${wave}`,
    code: `OVERDRIVE // WAVE ${String(wave).padStart(2, '0')}`,
    name: `PROCEDURAL SECTOR ${wave}`,
    tier: wave,
    isEndless: true,
    reward: 300 + wave * 80,
    width: w,
    depth: d,
    openEdges,
    spawn: { x: -w * 0.38, z: d * 0.32 },
    extract: { x: w * 0.38, z: -d * 0.32 },
    briefing: `ENDLESS OVERDRIVE WAVE ${wave} — Chain Vector Snaps, Time-Echo clones, and Gravity Kills to climb the leaderboard.`,
    walls,
    props,
    enemies
  };
}
