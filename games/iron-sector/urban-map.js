/** Urban Sector V2 — world layout (900×1400) */
export const WORLD = { w: 900, h: 1400 };

export function createUrbanMap() {
  const buildings = [
    { id: 'b1', x: 120, y: 980, w: 100, h: 75, label: 'Apt A', hp: 85, rubble: false },
    { id: 'b2', x: 280, y: 920, w: 110, h: 80, label: 'Offices', hp: 90, rubble: false },
    { id: 'b3', x: 520, y: 960, w: 95, h: 70, label: 'Corner', hp: 80, rubble: false },
    { id: 'b4', x: 680, y: 900, w: 120, h: 85, label: 'Warehouse', hp: 110, rubble: false },
    { id: 'b5', x: 200, y: 620, w: 100, h: 78, label: 'Apt B', hp: 85, rubble: false },
    { id: 'b6', x: 420, y: 580, w: 130, h: 90, label: 'Plaza Bldg', hp: 95, rubble: false },
    { id: 'b7', x: 620, y: 640, w: 105, h: 72, label: 'Shop', hp: 75, rubble: false },
    { id: 'b8', x: 350, y: 320, w: 140, h: 88, label: 'Factory', hp: 100, rubble: false },
  ];

  return {
    hq: { x: 450, y: 1310, r: 38 },
    hub: { x: 450, y: 95, r: 42, hp: 70, maxHp: 70 },
    extractY: 1185,
    plaza: { x: 380, y: 730, w: 160, h: 100 },
    park: { x: 700, y: 720, w: 130, h: 110 },
    ridge: { y: 980, x0: 80, x1: 820, thick: 12 },
    woods: { x: 70, y: 240, w: 75, h: 320 },
    ruins: [],
    avenues: {
      ns: [150, 300, 450, 600, 750],
      ew: [280, 420, 560, 720, 860, 1000, 1140],
    },
    barricades: [
      { x: 430, y: 850, w: 40, h: 12 },
      { x: 580, y: 500, w: 12, h: 40 },
    ],
    eastHighway: [
      { x: 830, y: 80 },
      { x: 830, y: 1320 },
    ],
    mainRoad: [
      { x: 450, y: 1310 },
      { x: 450, y: 1100 },
      { x: 450, y: 900 },
      { x: 450, y: 700 },
    ],
    backRoad: [
      { x: 120, y: 1310 },
      { x: 120, y: 1000 },
      { x: 140, y: 700 },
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
  let best = { x, y };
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
  return best;
}