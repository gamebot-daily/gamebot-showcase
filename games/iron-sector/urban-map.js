/** Urban Sector — layout aligned to painted Option A map (900×1600) */
export const WORLD = { w: 900, h: 1600 };

function door(threshold, outside, inside) {
  return { threshold: { ...threshold }, outside: { ...outside }, inside: { ...inside } };
}

export function createUrbanMap() {
  const buildings = [
    {
      id: 'nw-block',
      label: 'NW Block',
      x: 18,
      y: 165,
      w: 288,
      h: 295,
      hp: 90,
      rubble: false,
      hasRoof: true,
      stairs: { x: 158, y: 285 },
      doors: [
        door({ x: 306, y: 310 }, { x: 306, y: 318 }, { x: 306, y: 300 }),
        door({ x: 42, y: 280 }, { x: 34, y: 280 }, { x: 50, y: 280 }),
      ],
    },
    {
      id: 'n-center',
      label: 'North Center',
      x: 388,
      y: 168,
      w: 215,
      h: 268,
      hp: 88,
      rubble: false,
      hasRoof: true,
      stairs: { x: 496, y: 295 },
      doors: [door({ x: 495, y: 436 }, { x: 495, y: 446 }, { x: 495, y: 426 })],
    },
    {
      id: 'ne-block',
      label: 'NE Block',
      x: 648,
      y: 168,
      w: 245,
      h: 292,
      hp: 90,
      rubble: false,
      hasRoof: true,
      stairs: { x: 722, y: 278 },
      doors: [door({ x: 648, y: 310 }, { x: 638, y: 310 }, { x: 658, y: 310 })],
    },
    {
      id: 'east-annex',
      label: 'East Annex',
      x: 710,
      y: 505,
      w: 190,
      h: 165,
      hp: 75,
      rubble: false,
      hasRoof: true,
      stairs: { x: 798, y: 575 },
      doors: [door({ x: 710, y: 585 }, { x: 700, y: 585 }, { x: 722, y: 585 })],
    },
    {
      id: 'west-cutaway',
      label: 'West Cutaway',
      x: 12,
      y: 805,
      w: 325,
      h: 395,
      hp: 95,
      rubble: false,
      hasRoof: false,
      paintedCutaway: true,
      stairs: null,
      doors: [
        door({ x: 337, y: 1000 }, { x: 346, y: 1000 }, { x: 328, y: 1000 }),
        door({ x: 120, y: 1195 }, { x: 120, y: 1204 }, { x: 120, y: 1186 }),
      ],
    },
    {
      id: 'east-corner',
      label: 'East Corner',
      x: 625,
      y: 815,
      w: 268,
      h: 375,
      hp: 92,
      rubble: false,
      hasRoof: true,
      stairs: { x: 738, y: 960 },
      doors: [door({ x: 625, y: 1000 }, { x: 615, y: 1000 }, { x: 638, y: 1000 })],
    },
    {
      id: 'sw-apt',
      label: 'SW Apt',
      x: 12,
      y: 1300,
      w: 260,
      h: 270,
      hp: 85,
      rubble: false,
      hasRoof: true,
      stairs: { x: 135, y: 1415 },
      doors: [door({ x: 272, y: 1430 }, { x: 282, y: 1430 }, { x: 262, y: 1430 })],
    },
    {
      id: 'se-apt',
      label: 'SE Apt',
      x: 632,
      y: 1290,
      w: 260,
      h: 275,
      hp: 85,
      rubble: false,
      hasRoof: true,
      stairs: { x: 758, y: 1405 },
      doors: [door({ x: 632, y: 1425 }, { x: 622, y: 1425 }, { x: 642, y: 1425 })],
    },
  ];

  return {
    hq: { x: 450, y: 1470, r: 62 },
    hub: { x: 450, y: 82, r: 58, hp: 70, maxHp: 70 },
    extractY: 1570,
    park: { x: 350, y: 465, w: 282, h: 222 },
    ridge: { y: 1110, x0: 360, x1: 540, thick: 10 },
    woods: { x: 0, y: 0, w: 1, h: 1 },
    ruins: [],
    avenues: {
      ns: [345, 450, 660, 880],
      ew: [140, 470, 710, 740, 1020, 1320],
    },
    barricades: [
      { x: 420, y: 1085, w: 44, h: 12 },
      { x: 528, y: 698, w: 12, h: 40 },
    ],
    enemyTruckRoute: [
      { x: 345, y: 140 },
      { x: 345, y: 470 },
      { x: 350, y: 710 },
      { x: 660, y: 740 },
      { x: 880, y: 740 },
    ],
    mainRoad: [
      { x: 450, y: 1470 },
      { x: 450, y: 1020 },
      { x: 450, y: 710 },
    ],
    eastHighway: [
      { x: 880, y: 140 },
      { x: 880, y: 740 },
    ],
    backRoad: [
      { x: 345, y: 140 },
      { x: 345, y: 470 },
    ],
    buildings,
  };
}

export function buildingAt(map, x, y) {
  for (const b of map.buildings) {
    if (b.rubble) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
      continue;
    }
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

export function buildingCenter(b) {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function nearestStreetPoint(map, x, y) {
  let best = { x: 450, y };
  let bestD = Infinity;
  for (const sx of map.avenues.ns) {
    for (const sy of map.avenues.ew) {
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { x: sx, y: sy };
      }
    }
  }
  if (Math.abs(x - 450) < 40) best.x = 450;
  return best;
}