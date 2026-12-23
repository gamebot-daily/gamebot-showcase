export const COLORS = {
  bg: 0x060b16,
  fog: 0x0b1526,
  cyan: 0x00f0ff,
  magenta: 0xff1e7a,
  violet: 0xb64dff,
  gold: 0xffbe2e,
  ice: 0x72e8ff,
  red: 0xff3355,
  green: 0x2bff88,
  wallBase: 0x162238,
  wallTrim: 0x00e8ff,
  glass: 0x62d9ff,
  railing: 0x45c8ff
};

export const CAMERA_PRESETS = [
  { name: 'ACTION', height: 24.5, zOffset: 16.8, fov: 47 },
  { name: 'CLOSE',  height: 18.0, zOffset: 12.8, fov: 44 },
  { name: 'WIDE',   height: 32.0, zOffset: 20.5, fov: 50 }
];

export const GAME_CONFIG = {
  playerRadius: 0.72,
  playerWalkSpeed: 7.5,
  dashSpeed: 22.0,
  dashDuration: 0.48,
  dashMinDist: 3.5,
  dashMaxDist: 15.0,
  slingshotDeadzonePx: 26,
  slingshotMaxPullPx: 140,
  slashRadius: 1.45,
  parryRadius: 3.0,
  parryWindow: 0.38,
  parryCooldown: 1.1,
  dashParryGrace: 0.16,
  baseMaxDashes: 2,
  baseMaxShields: 2,
  dashRechargeTime: 1.55,
  chronoDrainRate: 0.09,
  chronoRegenRate: 0.55,
  chronoTimeScale: 0.14,
  chronoTapSurgeSec: 2.5,
  plasmaBarrelBlastRadius: 6.5,
  plasmaBarrelDamage: 3,
  plasmaBarrelChainFuse: 0.15,
  hackTurretRange: 16,
  hackTurretFireInterval: 0.65,
  hackTurretDuration: 12,
  empRadius: 9.5,
  empCooldown: 7.5,
  echoCooldown: 6.0,
  echoDuration: 3.8,
  echoMaxSegments: 2,
  wireMaxAnchors: 10,
  alarmCountdown: 3.8,
  helipadHoldSec: 3.4,
  helipadHoldRadius: 2.7,
  helipadAlertRadius: 13,
  helipadCacheCredits: 400,
  hitstopSnap: 0.085,
  hitstopParry: 0.055,
  hitstopKill: 0.032,
  gravityFallThreshold: 1.4
};

export const STYLE_RANKS = [
  { min: 0,    label: 'D',     cls: '' },
  { min: 300,  label: 'C',     cls: '' },
  { min: 800,  label: 'B',     cls: '' },
  { min: 1600, label: 'A',     cls: '' },
  { min: 2800, label: 'S',     cls: '' },
  { min: 4500, label: 'GHOST', cls: 'rank-ghost' }
];
