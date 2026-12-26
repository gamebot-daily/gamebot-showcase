/** Urban + wooded flank — aligned to urban-woods-map-bg.jpg (1200×1600 world) */
export const WORLD = { w: 1200, h: 1600 };
export const MAP_BG = 'urban-woods-map-bg.jpg';

function door(threshold, outside, inside) {
  return { threshold: { ...threshold }, outside: { ...outside }, inside: { ...inside } };
}

export function createUrbanMap() {
  const buildings = [
    {
      id: 'nw-block',
      label: 'NW Block',
      x: 14,
      y: 155,
      w: 235,
      h: 270,
      hp: 90,
      rubble: false,
      hasRoof: true,
      stairs: { x: 128, y: 405 },
      doors: [
        door({ x: 249, y: 420 }, { x: 249, y: 428 }, { x: 249, y: 412 }),
        door({ x: 28, y: 360 }, { x: 20, y: 360 }, { x: 36, y: 360 }),
      ],
    },
    {
      id: 'n-center',
      label: 'North Center',
      x: 322,
      y: 158,
      w: 175,
      h: 245,
      hp: 88,
      rubble: false,
      hasRoof: true,
      stairs: { x: 405, y: 385 },
      doors: [door({ x: 409, y: 403 }, { x: 409, y: 412 }, { x: 409, y: 396 })],
    },
    {
      id: 'ne-block',
      label: 'NE Block',
      x: 538,
      y: 160,
      w: 200,
      h: 265,
      hp: 90,
      rubble: false,
      hasRoof: true,
      stairs: { x: 628, y: 408 },
      doors: [door({ x: 538, y: 300 }, { x: 528, y: 300 }, { x: 548, y: 300 })],
    },
    {
      id: 'east-annex',
      label: 'East Annex',
      x: 585,
      y: 462,
      w: 165,
      h: 145,
      hp: 75,
      rubble: false,
      hasRoof: true,
      stairs: { x: 660, y: 590 },
      doors: [door({ x: 585, y: 535 }, { x: 575, y: 535 }, { x: 595, y: 535 })],
    },
    {
      id: 'west-cutaway',
      label: 'West Cutaway',
      x: 18,
      y: 735,
      w: 265,
      h: 355,
      hp: 95,
      rubble: false,
      hasRoof: false,
      paintedCutaway: true,
      stairs: null,
      doors: [
        door({ x: 283, y: 920 }, { x: 292, y: 920 }, { x: 274, y: 920 }),
        door({ x: 105, y: 1085 }, { x: 105, y: 1094 }, { x: 105, y: 1076 }),
      ],
    },
    {
      id: 'east-corner',
      label: 'East Corner',
      x: 515,
      y: 745,
      w: 222,
      h: 335,
      hp: 92,
      rubble: false,
      hasRoof: true,
      stairs: { x: 628, y: 880 },
      doors: [door({ x: 515, y: 920 }, { x: 505, y: 920 }, { x: 528, y: 920 })],
    },
    {
      id: 'sw-apt',
      label: 'SW Apt',
      x: 28,
      y: 1185,
      w: 215,
      h: 245,
      hp: 85,
      rubble: false,
      hasRoof: true,
      stairs: { x: 128, y: 1295 },
      doors: [door({ x: 243, y: 1310 }, { x: 252, y: 1310 }, { x: 234, y: 1310 })],
    },
    {
      id: 'se-apt',
      label: 'SE Apt',
      x: 525,
      y: 1175,
      w: 215,
      h: 250,
      hp: 85,
      rubble: false,
      hasRoof: true,
      stairs: { x: 632, y: 1290 },
      doors: [door({ x: 525, y: 1305 }, { x: 515, y: 1305 }, { x: 535, y: 1305 })],
    },
  ];

  const woodZones = [
    { x: 760, y: 120, w: 225, h: 420 },
    { x: 760, y: 560, w: 225, h: 380 },
    { x: 760, y: 960, w: 225, h: 280 },
    { x: 1095, y: 100, w: 100, h: 520 },
    { x: 1095, y: 640, w: 100, h: 480 },
    { x: 760, y: 1280, w: 435, h: 260 },
  ];

  const enemyTruckRoute = [
    { x: 1185, y: 1560 },
    { x: 1045, y: 1260 },
    { x: 1045, y: 875 },
    { x: 1040, y: 540 },
    { x: 960, y: 320 },
    { x: 840, y: 215 },
    { x: 740, y: 195 },
    { x: 560, y: 110 },
  ];

  return {
    hq: { x: 380, y: 1360, r: 62 },
    hub: { x: 340, y: 78, r: 58, hp: 70, maxHp: 70 },
    extractY: 1480,
    park: { x: 292, y: 422, w: 232, h: 192 },
    ridge: { y: 1025, x0: 300, x1: 460, thick: 10 },
    woods: { x: 0, y: 0, w: 1, h: 1 },
    woodZones,
    ruins: [],
    avenues: {
      ns: [280, 380, 500, 620, 740],
      ew: [130, 410, 620, 680, 920, 1180, 1320],
    },
    barricades: [
      { x: 348, y: 998, w: 40, h: 12 },
      { x: 432, y: 648, w: 12, h: 36 },
    ],
    enemyTruckRoute,
    mainRoad: [
      { x: 380, y: 1360 },
      { x: 380, y: 960 },
      { x: 380, y: 620 },
    ],
    eastHighway: enemyTruckRoute,
    backRoad: [
      { x: 280, y: 130 },
      { x: 280, y: 450 },
    ],
    buildings,
  };
}

/** Liang–Barsky segment vs axis-aligned rectangle (true only on real intersection). */
export function segIntersectsRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x0 - rx, rx + rw - x0, y0 - ry, ry + rh - y0];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

export function inWoodZone(map, x, y) {
  for (const z of map.woodZones || []) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return true;
  }
  return false;
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return { d: Math.hypot(px - qx, py - qy), qx, qy };
}

export function distToEnemySupplyRoute(map, x, y) {
  const path = map.enemyTruckRoute;
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const { d } = distToSegment(x, y, path[i].x, path[i].y, path[i + 1].x, path[i + 1].y);
    if (d < best) best = d;
  }
  return best;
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
  let best = { x: 380, y };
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
  if (Math.abs(x - 380) < 45) best.x = 380;
  return best;
}