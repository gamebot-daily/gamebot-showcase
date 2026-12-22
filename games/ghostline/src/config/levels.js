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
    width: 32,
    depth: 24,
    openEdges: ['east'],
    spawn: { x: -11, z: 0 },
    extract: { x: 11, z: 0 },
    briefing: 'GHOST PHASE ACTIVE — Drag to slingshot, cross your Plasma Wire to VECTOR SNAP, or knock hostiles off the eastern glass ledge.',
    walls: [
      { x: -3, z: -5, w: 4, d: 1.5, type: 'wall' },
      { x: -3, z: 5,  w: 4, d: 1.5, type: 'wall' },
      { x: 5,  z: 0,  w: 1.2, d: 7, type: 'glass' },
      { x: 15.6, z: -7, w: 0.5, d: 8, type: 'railing' },
      { x: 15.6, z: 7,  w: 0.5, d: 8, type: 'railing' }
    ],
    props: [
      { type: 'alarm', x: 11, z: -8.5 },
      { type: 'cryo_canister', x: 2, z: -5.5 },
      { type: 'plasma_barrel', x: 6.5, z: -3.8 },
      { type: 'plasma_barrel', x: 9.5, z: 3.2 },
      { type: 'plasma_barrel', x: 3, z: 6 },
      { type: 'hack_turret', x: 4.5, z: -1.5 }
    ],
    enemies: [
      { type: 'turret', x: 1, z: -2.5 },
      { type: 'armored', x: 5, z: -1 },
      { type: 'striker', x: 8, z: -5 },
      { type: 'striker', x: 12.5, z: 4.5 },
      { type: 'turret', x: 9, z: 7 }
    ]
  },
  {
    id: 'obsidian_atrium',
    code: 'SECTOR 02',
    name: 'OBSIDIAN ATRIUM',
    tier: 2,
    reward: 420,
    width: 34,
    depth: 26,
    openEdges: [],
    spawn: { x: -13, z: 8 },
    extract: { x: 13, z: -8 },
    briefing: 'CRYO CONDUIT ONLINE — Weave your wire near the glowing Cryo Conduit to freeze Shield Drones, then dash through them to shatter.',
    walls: [
      { x: -5, z: 0,  w: 3, d: 3, type: 'wall' },
      { x: 5,  z: 0,  w: 3, d: 3, type: 'wall' },
      { x: 0,  z: -6, w: 7, d: 1.1, type: 'glass' },
      { x: 0,  z: 6,  w: 7, d: 1.1, type: 'glass' }
    ],
    props: [
      { type: 'cryo_conduit', x: 0, z: 0 },
      { type: 'alarm', x: 12, z: 9 },
      { type: 'cryo_canister', x: -7, z: -7 },
      { type: 'plasma_barrel', x: 6, z: -4 },
      { type: 'plasma_barrel', x: -5, z: 5 }
    ],
    enemies: [
      { type: 'shield', x: -1, z: -2.5 },
      { type: 'shield', x: 1, z: 2.5 },
      { type: 'armored', x: 4, z: -4 },
      { type: 'striker', x: 9, z: 6 },
      { type: 'turret', x: -9, z: -8 },
      { type: 'sniper', x: 12, z: -2 }
    ]
  },
  {
    id: 'echo_corridor',
    code: 'SECTOR 03',
    name: 'ECHO CORRIDOR',
    tier: 2,
    reward: 460,
    width: 36,
    depth: 24,
    openEdges: [],
    spawn: { x: -14, z: 6 },
    extract: { x: 14, z: -6 },
    briefing: 'TIME-ECHO SHOWCASE — Dash along the lower hall, press [R] to deploy your TIME-ECHO clone, or press [R] again to PHASE-SWAP across laser gates!',
    walls: [
      { x: -6, z: 0, w: 12, d: 1.5, type: 'wall' },
      { x: 10, z: 0, w: 8,  d: 1.5, type: 'wall' },
      { x: -1, z: -6, w: 1.1, d: 6, type: 'glass' },
      { x: 5,  z: 6,  w: 1.1, d: 6, type: 'glass' }
    ],
    laserGates: [
      { id: 'g1', x: 3, z: 0, w: 5.5, d: 0.7, nodeId: 'n1' }
    ],
    props: [
      { type: 'power_node', id: 'n1', x: -12, z: -8 },
      { type: 'volt_server', x: 8, z: 6 },
      { type: 'alarm', x: 14, z: 8 },
      { type: 'plasma_barrel', x: 0, z: -3 },
      { type: 'hack_turret', x: -6, z: 0 }
    ],
    enemies: [
      { type: 'striker', x: -4, z: 6 },
      { type: 'armored', x: 0, z: 4 },
      { type: 'striker', x: 9,  z: 6 },
      { type: 'wire_cutter', x: 2, z: -6 },
      { type: 'sniper', x: 13, z: -8 },
      { type: 'turret', x: -8, z: -6 }
    ]
  },
  {
    id: 'cryo_vault',
    code: 'SECTOR 04',
    name: 'CRYO-VAULT 09',
    tier: 3,
    reward: 500,
    width: 36,
    depth: 26,
    openEdges: [],
    spawn: { x: -14, z: 0 },
    extract: { x: 14, z: 0 },
    briefing: 'BLADE PARRY & LASER GATES — Dash directly through incoming sniper bolts to reflect them at 2x speed. Smash Power Nodes to drop security beams.',
    walls: [
      { x: -4, z: -8, w: 2, d: 8, type: 'wall' },
      { x: -4, z: 8,  w: 2, d: 8, type: 'wall' },
      { x: 6,  z: -6, w: 2, d: 8, type: 'wall' },
      { x: 6,  z: 6,  w: 2, d: 8, type: 'wall' }
    ],
    laserGates: [
      { id: 'g_mid', x: 6, z: 0, w: 0.8, d: 4.5, nodeId: 'n_vault' }
    ],
    props: [
      { type: 'power_node', id: 'n_vault', x: -1, z: -10 },
      { type: 'cryo_conduit', x: 1, z: 0 },
      { type: 'cryo_canister', x: 10, z: -5 },
      { type: 'cryo_canister', x: 10, z: 5 },
      { type: 'alarm', x: 13, z: -9 },
      { type: 'plasma_barrel', x: 5, z: -6 },
      { type: 'plasma_barrel', x: -4, z: 4 }
    ],
    enemies: [
      { type: 'sniper', x: 12, z: -7 },
      { type: 'sniper', x: 12, z: 7 },
      { type: 'shield', x: 1,  z: 5 },
      { type: 'shield', x: 1,  z: -5 },
      { type: 'armored', x: -5, z: 0 },
      { type: 'striker', x: -8, z: 8 },
      { type: 'wire_cutter', x: 10, z: 0 }
    ]
  },
  {
    id: 'server_farm',
    code: 'SECTOR 05',
    name: 'HIGH-VOLTAGE SERVER FARM',
    tier: 3,
    reward: 560,
    width: 38,
    depth: 26,
    openEdges: [],
    spawn: { x: -15, z: -9 },
    extract: { x: 15, z: 9 },
    briefing: 'VOLT SERVERS & DATA VAULT — Anchor wires near gold Volt Servers to electrify your web. Breaching the Data Vault pays +₵650 but triggers LOUD PHASE.',
    walls: [
      { x: -8, z: -2, w: 2, d: 9, type: 'wall' },
      { x: 0,  z: 3,  w: 2, d: 9, type: 'wall' },
      { x: 8,  z: -3, w: 2, d: 9, type: 'wall' },
      { x: -4, z: 8,  w: 6, d: 1.1, type: 'glass' },
      { x: 4,  z: -8, w: 6, d: 1.1, type: 'glass' }
    ],
    props: [
      { type: 'volt_server', x: -4, z: -2 },
      { type: 'volt_server', x: 4,  z: 3 },
      { type: 'data_vault',  x: 13, z: -9 },
      { type: 'alarm',       x: -12, z: 9 },
      { type: 'plasma_barrel', x: -2, z: -6 },
      { type: 'plasma_barrel', x: 8, z: 2 },
      { type: 'plasma_barrel', x: 0, z: 5 },
      { type: 'hack_turret', x: 11, z: -1 }
    ],
    enemies: [
      { type: 'wire_cutter', x: -3, z: 4 },
      { type: 'wire_cutter', x: 5,  z: -5 },
      { type: 'turret',      x: -11, z: 4 },
      { type: 'turret',      x: 12, z: -4 },
      { type: 'enforcer',    x: 2,  z: -8 },
      { type: 'armored',     x: -2, z: -4 },
      { type: 'striker',     x: 11, z: 5 }
    ]
  },
  {
    id: 'maglev_skybridge',
    code: 'SECTOR 06',
    name: 'MAGLEV SKYBRIDGE',
    tier: 4,
    reward: 620,
    width: 42,
    depth: 20,
    openEdges: ['north', 'south'],
    spawn: { x: -17, z: 0 },
    extract: { x: 17, z: 0 },
    briefing: 'DUAL ABYSS EDGES & LINK-TWINS — Shatter railings on both edges for Gravity Kills. Catch both orange-tethered Link-Twins together or they reboot!',
    walls: [
      { x: -8, z: 0, w: 3, d: 4.5, type: 'wall' },
      { x: 0,  z: -3.5, w: 4, d: 1.1, type: 'glass' },
      { x: 0,  z: 3.5,  w: 4, d: 1.1, type: 'glass' },
      { x: 9,  z: 0, w: 3, d: 4.5, type: 'wall' },
      { x: -9, z: -9.7, w: 12, d: 0.5, type: 'railing' },
      { x: 9,  z: -9.7, w: 12, d: 0.5, type: 'railing' },
      { x: -9, z: 9.7,  w: 12, d: 0.5, type: 'railing' },
      { x: 9,  z: 9.7,  w: 12, d: 0.5, type: 'railing' }
    ],
    props: [
      { type: 'cryo_canister', x: -3, z: -6.5 },
      { type: 'cryo_canister', x: 4,  z: 6.5 },
      { type: 'alarm', x: 15, z: -6.5 },
      { type: 'plasma_barrel', x: 2, z: -2 },
      { type: 'plasma_barrel', x: -5, z: 2 }
    ],
    enemies: [
      { type: 'link_twin', pairId: 'tw1', x: -2, z: -6 },
      { type: 'link_twin', pairId: 'tw1', x: -2, z: 6 },
      { type: 'sniper', x: 14, z: -5 },
      { type: 'sniper', x: 14, z: 5 },
      { type: 'shield', x: 5, z: 0 },
      { type: 'armored', x: -8, z: 0 },
      { type: 'striker', x: -11, z: 5 },
      { type: 'enforcer', x: 12, z: 0 }
    ]
  },
  {
    id: 'security_hub',
    code: 'SECTOR 07',
    name: 'SECURITY COMMAND HUB',
    tier: 4,
    reward: 650,
    specialBonus: 'boss_pylon_disable',
    width: 38,
    depth: 28,
    openEdges: [],
    spawn: { x: 0, z: 11 },
    extract: { x: 0, z: -11 },
    briefing: 'STRATEGIC TARGET — Clearing this Security Hub permanently destroys 1 of ARCHON-IX\'s orbital Shield Pylons on the Penthouse floor!',
    walls: [
      { x: -9, z: 0,  w: 2, d: 10, type: 'wall' },
      { x: 9,  z: 0,  w: 2, d: 10, type: 'wall' },
      { x: 0,  z: 2,  w: 7, d: 1.5, type: 'wall' },
      { x: 0,  z: -4, w: 9, d: 1.1, type: 'glass' }
    ],
    laserGates: [
      { id: 'sec_l', x: -13.5, z: 0, w: 6.5, d: 0.8, nodeId: 'sec_n1' },
      { id: 'sec_r', x: 13.5,  z: 0, w: 6.5, d: 0.8, nodeId: 'sec_n2' }
    ],
    props: [
      { type: 'power_node', id: 'sec_n1', x: -14, z: 9 },
      { type: 'power_node', id: 'sec_n2', x: 14,  z: 9 },
      { type: 'alarm', x: -14, z: -9 },
      { type: 'alarm', x: 14,  z: -9 },
      { type: 'volt_server', x: 0, z: -1 },
      { type: 'plasma_barrel', x: -2, z: -5 },
      { type: 'plasma_barrel', x: 3, z: 3 },
      { type: 'hack_turret', x: -8, z: -2 }
    ],
    enemies: [
      { type: 'enforcer', x: -4, z: -8 },
      { type: 'enforcer', x: 4,  z: -8 },
      { type: 'armored', x: 0, z: 3 },
      { type: 'turret',   x: -13, z: -5 },
      { type: 'turret',   x: 13,  z: -5 },
      { type: 'wire_cutter', x: -5, z: 5 },
      { type: 'wire_cutter', x: 5,  z: 5 },
      { type: 'sniper',   x: 0, z: -10 }
    ]
  },
  {
    id: 'glass_garden',
    code: 'SECTOR 08',
    name: 'EXECUTIVE GLASS GARDEN',
    tier: 5,
    reward: 740,
    width: 40,
    depth: 30,
    openEdges: ['west', 'east'],
    spawn: { x: 0, z: 12 },
    extract: { x: 0, z: -12 },
    briefing: 'ELEMENTAL SANDBOX — Combine Cryo Conduits, Volt Servers, and Time-Echo weaves through the shatterable glass conservatory.',
    walls: [
      { x: -7, z: -4, w: 1.1, d: 10, type: 'glass' },
      { x: 7,  z: -4, w: 1.1, d: 10, type: 'glass' },
      { x: 0,  z: 4,  w: 11,  d: 1.1, type: 'glass' },
      { x: -12, z: 4, w: 3, d: 3, type: 'wall' },
      { x: 12,  z: 4, w: 3, d: 3, type: 'wall' },
      { x: -19.6, z: 0, w: 0.5, d: 18, type: 'railing' },
      { x: 19.6,  z: 0, w: 0.5, d: 18, type: 'railing' }
    ],
    props: [
      { type: 'cryo_conduit', x: -4, z: -2 },
      { type: 'volt_server',  x: 4,  z: -2 },
      { type: 'data_vault',   x: -15, z: -10 },
      { type: 'alarm',        x: 15,  z: -10 },
      { type: 'plasma_barrel', x: 0, z: 5 },
      { type: 'plasma_barrel', x: -10, z: -3 },
      { type: 'hack_turret', x: 10, z: 2 }
    ],
    enemies: [
      { type: 'link_twin', pairId: 'gg1', x: -11, z: -7 },
      { type: 'link_twin', pairId: 'gg1', x: 11,  z: -7 },
      { type: 'shield',      x: -4, z: 7 },
      { type: 'shield',      x: 4,  z: 7 },
      { type: 'armored',     x: -8, z: 4 },
      { type: 'armored',     x: 8,  z: 4 },
      { type: 'wire_cutter', x: 0,  z: 0 },
      { type: 'sniper',      x: -16, z: 0 },
      { type: 'sniper',      x: 16,  z: 0 },
      { type: 'enforcer',    x: 0,   z: -9 }
    ]
  },
  {
    id: 'ripperdoc_clinic',
    code: 'SECTOR 09',
    name: 'BLACK-MARKET RIPPERDOC',
    tier: 5,
    isShop: true,
    reward: 0,
    width: 28,
    depth: 20,
    openEdges: [],
    spawn: { x: 0, z: 6 },
    extract: { x: 0, z: -6 },
    briefing: 'SAFE FLOOR — Spend Credits on illegal Cyberware, Shield repairs, and Capacitor overclocks before the Penthouse assault.',
    walls: [],
    props: [],
    enemies: []
  },
  {
    id: 'penthouse_sanctum',
    code: 'SECTOR 10',
    name: 'ORBITAL PENTHOUSE SANCTUM',
    tier: 6,
    isBoss: true,
    reward: 1200,
    width: 42,
    depth: 32,
    openEdges: ['north', 'east', 'west'],
    spawn: { x: 0, z: 12 },
    extract: { x: 0, z: -12 },
    briefing: 'BOSS ENGAGEMENT — Destroy ARCHON-IX\'s orbiting Shield Pylons, parry its plasma barrages, and trap the mech inside Vector Snaps!',
    walls: [
      { x: -11, z: 5,  w: 3, d: 3, type: 'wall' },
      { x: 11,  z: 5,  w: 3, d: 3, type: 'wall' },
      { x: -11, z: -5, w: 3, d: 3, type: 'wall' },
      { x: 11,  z: -5, w: 3, d: 3, type: 'wall' },
      { x: 0,   z: -15.6, w: 20, d: 0.5, type: 'railing' },
      { x: -20.6, z: 0, w: 0.5, d: 18, type: 'railing' },
      { x: 20.6,  z: 0, w: 0.5, d: 18, type: 'railing' }
    ],
    props: [
      { type: 'cryo_conduit', x: -15, z: 0 },
      { type: 'volt_server',  x: 15,  z: 0 },
      { type: 'cryo_canister', x: -6, z: -9 },
      { type: 'cryo_canister', x: 6,  z: -9 },
      { type: 'plasma_barrel', x: -4, z: 2 },
      { type: 'plasma_barrel', x: 4, z: 2 },
      { type: 'plasma_barrel', x: 0, z: -8 },
      { type: 'hack_turret', x: -10, z: -6 }
    ],
    enemies: [
      { type: 'boss_archon', x: 0, z: -3 },
      { type: 'armored', x: -10, z: -2 },
      { type: 'armored', x: 10, z: -2 },
      { type: 'turret', x: -16, z: 10 },
      { type: 'turret', x: 16,  z: 10 }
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
  const w = Math.min(44, 32 + Math.floor(wave / 2) * 2);
  const d = Math.min(30, 22 + Math.floor(wave / 3) * 2);
  const openEdges = wave % 2 === 0 ? ['east', 'west'] : ['north'];
  const walls = [];
  const props = [];
  const enemies = [];

  // Symmetric obsidian pillars + glass dividers
  const pillarCount = 2 + (wave % 3);
  for (let i = 0; i < pillarCount; i++) {
    const px = ((i % 2 === 0 ? -1 : 1) * (5 + (i * 3) % 7));
    const pz = ((i < 2 ? -1 : 1) * 4.5);
    walls.push({ x: px, z: pz, w: 2.6, d: 2.6, type: 'wall' });
  }
  walls.push({ x: 0, z: -3.5, w: 6, d: 1.1, type: 'glass' });
  walls.push({ x: 0, z: 3.5,  w: 6, d: 1.1, type: 'glass' });

  props.push({ type: 'cryo_conduit', x: -w * 0.25, z: 0 });
  props.push({ type: 'volt_server',  x: w * 0.25,  z: 0 });
  props.push({ type: 'alarm',        x: w * 0.36,  z: -d * 0.34 });
  props.push({ type: 'cryo_canister', x: 0, z: 0 });
  props.push({ type: 'plasma_barrel', x: -4, z: -d * 0.22 });
  props.push({ type: 'plasma_barrel', x: 5, z: d * 0.18 });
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
    enemies.push({ type: 'link_twin', pairId: 'end_tw', x: -6, z: -d * 0.28 });
    enemies.push({ type: 'link_twin', pairId: 'end_tw', x: 6,  z: -d * 0.28 });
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
