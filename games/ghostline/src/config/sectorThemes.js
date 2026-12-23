import { COLORS } from './constants.js';

/** Per-sector palette, floor tint, and procedural set-dressing accents. */
export const SECTOR_THEMES = {
  skyline_helipad: {
    floor: 0x0c2228,
    accent: COLORS.cyan,
    accent2: COLORS.magenta,
    fog: 0x0a1422,
    hemiSky: 0x88ccff,
    dress: [{ kind: 'beacon', x: 0.82, z: 0.82 }, { kind: 'antenna', x: -0.75, z: 0.55 }]
  },
  obsidian_atrium: {
    floor: 0x120818,
    accent: COLORS.ice,
    accent2: COLORS.violet,
    fog: 0x180a1c,
    hemiSky: 0xb0a0ff,
    dress: [{ kind: 'cryo_pillar', x: 0.35, z: -0.35 }, { kind: 'cryo_pillar', x: -0.35, z: 0.35 }]
  },
  echo_corridor: {
    floor: 0x10162a,
    accent: COLORS.violet,
    accent2: COLORS.cyan,
    fog: 0x0c1028,
    hemiSky: 0x9988ff,
    dress: [{ kind: 'holo_arch', x: 0, z: 0.65 }, { kind: 'server_rack', x: -0.6, z: -0.5 }]
  },
  cryo_vault: {
    floor: 0x1a1410,
    accent: COLORS.gold,
    accent2: COLORS.magenta,
    fog: 0x1a1008,
    hemiSky: 0xffcc88,
    dress: [{ kind: 'sign_stack', x: 0.5, z: 0.45 }, { kind: 'sign_stack', x: -0.55, z: -0.4 }]
  },
  server_farm: {
    floor: 0x0e1a14,
    accent: COLORS.green,
    accent2: COLORS.gold,
    fog: 0x081610,
    hemiSky: 0x88ffcc,
    dress: [{ kind: 'vault_column', x: 0.4, z: 0.5 }, { kind: 'vault_column', x: -0.45, z: -0.48 }]
  },
  maglev_skybridge: {
    floor: 0x1a1018,
    accent: COLORS.magenta,
    accent2: COLORS.red,
    fog: 0x140810,
    hemiSky: 0xff88aa,
    dress: [{ kind: 'warning_stanchion', x: 0.7, z: 0 }, { kind: 'warning_stanchion', x: -0.7, z: 0 }]
  },
  security_hub: {
    floor: 0x141820,
    accent: 0x389bff,
    accent2: COLORS.cyan,
    fog: 0x0c1218,
    hemiSky: 0x88bbff,
    dress: [{ kind: 'scanner_gate', x: 0, z: 0.55 }, { kind: 'antenna', x: 0.6, z: -0.55 }]
  },
  glass_garden: {
    floor: 0x121a1c,
    accent: COLORS.ice,
    accent2: COLORS.green,
    fog: 0x0a1618,
    hemiSky: 0xa0eeff,
    dress: [{ kind: 'holo_arch', x: -0.5, z: 0.35 }, { kind: 'cryo_pillar', x: 0.45, z: -0.4 }]
  },
  ripperdoc_clinic: {
    floor: 0x18140c,
    accent: COLORS.gold,
    accent2: COLORS.green,
    fog: 0x121008,
    hemiSky: 0xffdd99,
    dress: [{ kind: 'sign_stack', x: 0, z: 0 }]
  },
  penthouse_sanctum: {
    floor: 0x1a0a1c,
    accent: COLORS.magenta,
    accent2: COLORS.violet,
    fog: 0x120818,
    hemiSky: 0xff66cc,
    dress: [{ kind: 'beacon', x: 0.65, z: 0.65 }, { kind: 'beacon', x: -0.65, z: -0.65 }, { kind: 'scanner_gate', x: 0, z: -0.6 }]
  }
};

export function getSectorTheme(sectorId) {
  return SECTOR_THEMES[sectorId] || SECTOR_THEMES.skyline_helipad;
}