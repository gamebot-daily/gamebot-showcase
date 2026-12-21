export const CYBERWARE_CATALOG = [
  {
    id: 'twin_echo',
    name: 'TWIN ECHO MATRIX',
    tag: 'TIME-ECHO',
    accent: 'violet',
    cost: 420,
    desc: 'Time-Echo replays up to 3 dash segments at 1.25x speed and emits a stunning shockwave on Phase-Swap.'
  },
  {
    id: 'singularity_swap',
    name: 'SINGULARITY SWAP',
    tag: 'PHASE-SWAP',
    accent: 'violet',
    cost: 450,
    desc: 'Phase-Swapping with your Time-Echo pulls nearby hostiles toward your vacated point for an instant Vector Snap.'
  },
  {
    id: 'phantom_decoy',
    name: 'PHANTOM DECOY',
    tag: 'STEALTH',
    accent: '',
    cost: 340,
    desc: 'Every slingshot launch leaves a holographic clone for 2.5s that draws turret and sniper lock-ons.'
  },
  {
    id: 'prism_blade',
    name: 'PRISM BLADE',
    tag: 'PARRY',
    accent: '',
    cost: 360,
    desc: 'Blade Parries split reflected bolts into 3 high-velocity homing plasma shards.'
  },
  {
    id: 'ricochet_overclock',
    name: 'RICOCHET OVERCLOCK',
    tag: 'KINETIC',
    accent: '',
    cost: 350,
    desc: 'Every wall bounce widens slash radius by +25% and restores 25% Chrono energy.'
  },
  {
    id: 'cryo_resonance',
    name: 'CRYO RESONANCE',
    tag: 'ELEMENTAL',
    accent: '',
    cost: 380,
    desc: 'Shattering a frozen hostile triggers a secondary frost nova that freezes enemies within 6 units.'
  },
  {
    id: 'volt_arc',
    name: 'VOLT ARC CONDUIT',
    tag: 'ELEMENTAL',
    accent: 'gold',
    cost: 390,
    desc: 'Volt-charged Plasma Wires arc chain lightning to nearby hostiles within 4.8 units.'
  },
  {
    id: 'gravity_gauntlets',
    name: 'GRAVITY GAUNTLETS',
    tag: 'BILLIARDS',
    accent: '',
    cost: 320,
    desc: '+80% Kinetic Billiards knockback force — effortlessly blast enemies through rooftop glass railings.'
  },
  {
    id: 'chrono_leech',
    name: 'CHRONO LEECH',
    tag: 'TEMPORAL',
    accent: '',
    cost: 410,
    desc: 'Eliminations restore +30% Chrono and +18% Time-Echo charge immediately.'
  },
  {
    id: 'overdrive_cap',
    name: 'OVERDRIVE CAPACITOR',
    tag: 'CORE',
    accent: 'gold',
    cost: 460,
    desc: '+1 Maximum Dash Charge and +1 Maximum Kinetic Shield pip (heals +1 immediately).'
  }
];

export function pickRandomCyberware(ownedIds, count = 3) {
  const pool = CYBERWARE_CATALOG.filter((m) => !ownedIds.includes(m.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
