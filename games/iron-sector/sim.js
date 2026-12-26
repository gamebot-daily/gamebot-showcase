/** IRON SECTOR — Urban V2 tactical simulation */
import {
  WORLD,
  createUrbanMap,
  buildingAt,
  buildingCenter,
  nearestStreetPoint,
  inWoodZone,
  distToEnemySupplyRoute,
  segIntersectsRect,
} from './urban-map.js';

export { segIntersectsRect };
import {
  planInfantryMove,
  planAscendToRoof,
  planDescendToGround,
  nearestDoor,
  WAYPOINT_ARRIVE,
} from './building-routes.js';

export { WORLD };

const COVER_DR = 0.3;
const SNAP_DIST = 42;
const SOLDIER_SPREAD = 6;

function dist(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.hypot(dx, dy);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function createMap() {
  return createUrbanMap();
}

function soldierOffsets(n, along, perp, span) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * span;
    out.push({ ox: along * t, oy: perp * t * 0.3 });
  }
  return out;
}

function makeTank(cfg) {
  const hp = cfg.maxHp || (cfg.enemy ? 58 : 75);
  return {
    ...cfg,
    isTank: true,
    count: 1,
    soldiers: [
      {
        hp,
        ammo: cfg.ammoMax,
        ammoMax: cfg.ammoMax,
        suppression: 0,
        reloadT: 0,
      },
    ],
    x: cfg.x,
    y: cfg.y,
    tx: cfg.x,
    ty: cfg.y,
    moving: false,
    cover: false,
    hullDown: false,
    pinned: false,
    dead: false,
    fireCd: 0,
    facing: cfg.enemy ? Math.PI / 2 : -Math.PI / 2,
    label: cfg.label,
    elevation: cfg.elevation || 'street',
    buildingId: cfg.buildingId ?? null,
    waypoints: [],
    orderPath: [],
    stairTimer: 0,
    stairAction: null,
    moveFinal: null,
    lastPlayerOrderT: -999,
    autoOrder: false,
    tacCallout: '',
    tacCalloutT: 0,
    alerted: false,
    lastHitT: -999,
    revealedT: 0,
    droneIntelT: 0,
  };
}

function makeSquad(cfg) {
  const soldiers = [];
  for (let i = 0; i < cfg.count; i++) {
    soldiers.push({
      hp: cfg.enemy ? 3 : 5,
      ammo: cfg.ammoMax,
      ammoMax: cfg.ammoMax,
      suppression: 0,
      reloadT: 0,
    });
  }
  return {
    ...cfg,
    soldiers,
    x: cfg.x,
    y: cfg.y,
    tx: cfg.x,
    ty: cfg.y,
    moving: false,
    cover: false,
    pinned: false,
    dead: false,
    fireCd: 0,
    facing: -Math.PI / 2,
    label: cfg.label,
    elevation: cfg.elevation || 'street',
    buildingId: cfg.buildingId ?? null,
    waypoints: [],
    orderPath: [],
    stairTimer: 0,
    stairAction: null,
    moveFinal: null,
    lastPlayerOrderT: -999,
    autoOrder: false,
    tacCallout: '',
    tacCalloutT: 0,
    alerted: false,
    lastHitT: -999,
    revealedT: 0,
    droneIntelT: 0,
    inWoods: false,
  };
}

const PLAYER_ORDER_GRACE = 2.5;
const EARSHOT = 260;
const STRIKE_EVADE_R = 68;

export function createSim() {
  const map = createMap();
  let timeScale = 1;
  let elapsed = 0;
  let phase = 'destroy'; // destroy | extract
  let endState = null; // win | lose
  let commandsIssued = 0;
  let trucksAmbushed = 0;
  let muteAudio = false;

  let mode = 'MOVE';
  let trenchCharges = 3;
  let artyCd = 0;
  let airCd = 0;
  let smokeCd = 0;
  let droneCd = 0;
  const smokeClouds = [];
  const reconDrones = [];
  const DRONE_CD = 22;
  const DRONE_SCAN_R = 260;
  const DRONE_INTEL_LINGER = 12;
  const DRONE_ORBIT_S = 8;
  const DRONE_SPEED = 240;
  const artyPending = [];
  const airRuns = [];
  const ammoPulses = [];
  const trenches = [];
  const ghosts = [];
  const lastKnown = new Map();
  const flashes = [];
  const tracers = [];
  const explosions = [];
  const strikes = [];

  let enemyTruckT = 6;
  let enemySupplyDeniedT = 0;
  const trucks = [];

  function defaultSupplyRoute() {
    return [
      { x: 380, y: 1360 },
      { x: 380, y: 960 },
    ];
  }
  const supplyRoute = defaultSupplyRoute();
  const forwardDrop = {
    x: supplyRoute[supplyRoute.length - 1].x,
    y: supplyRoute[supplyRoute.length - 1].y,
    r: 44,
  };
  let supplyTrucksHold = false;
  const supplyTrucks = [
    { id: 0, hp: 55, maxHp: 55, seg: 0, t: 0, leg: 'out', alive: true, stagger: 0 },
    { id: 1, hp: 55, maxHp: 55, seg: 0, t: 0, leg: 'out', alive: true, stagger: 0.22 },
  ];

  const hub = { ...map.hub };

  const friendly = [
    makeSquad({
      id: 's1',
      label: '1st',
      count: 5,
      x: 298,
      y: 1368,
      speed: 48,
      vision: 130,
      range: 95,
      ammoMax: 175,
      fireRate: 0.35,
    }),
    makeSquad({
      id: 's2',
      label: '2nd',
      count: 5,
      x: 352,
      y: 1368,
      speed: 52,
      vision: 125,
      range: 92,
      ammoMax: 162,
      fireRate: 0.32,
    }),
    makeSquad({
      id: 's3',
      label: '3rd',
      count: 5,
      x: 406,
      y: 1368,
      speed: 50,
      vision: 128,
      range: 94,
      ammoMax: 168,
      fireRate: 0.33,
    }),
    makeSquad({
      id: 'mg',
      label: 'MG',
      count: 4,
      x: 460,
      y: 1368,
      speed: 40,
      vision: 122,
      range: 112,
      ammoMax: 195,
      fireRate: 0.42,
      mgSupport: true,
    }),
    makeSquad({
      id: 'recon',
      label: 'Recon',
      count: 3,
      x: 380,
      y: 1418,
      speed: 68,
      vision: 175,
      range: 88,
      ammoMax: 132,
      fireRate: 0.28,
      recon: true,
    }),
    makeTank({
      id: 'tnk',
      label: 'TNK',
      x: 340,
      y: 1305,
      speed: 36,
      vision: 140,
      range: 115,
      ammoMax: 52,
      fireRate: 0.55,
      maxHp: 75,
    }),
    makeTank({
      id: 'atgm',
      label: 'ATGM',
      atgm: true,
      lightArmor: true,
      x: 428,
      y: 1305,
      speed: 52,
      vision: 165,
      range: 168,
      ammoMax: 48,
      fireRate: 0.68,
      maxHp: 48,
    }),
  ];

  const enemy = [
    makeSquad({
      id: 'e-cutaway',
      label: 'E-W',
      count: 4,
      x: 145,
      y: 920,
      speed: 38,
      vision: 105,
      range: 88,
      ammoMax: 148,
      fireRate: 0.38,
      enemy: true,
      garrison: true,
      elevation: 'indoors',
      buildingId: 'west-cutaway',
    }),
    makeSquad({
      id: 'e-east-mark',
      label: 'E-Mk',
      count: 3,
      x: 628,
      y: 772,
      speed: 34,
      vision: 130,
      range: 108,
      ammoMax: 130,
      fireRate: 0.45,
      enemy: true,
      garrison: true,
      elevation: 'rooftop',
      buildingId: 'east-corner',
    }),
    makeSquad({
      id: 'e-nw-at',
      label: 'E-AT',
      count: 3,
      x: 132,
      y: 238,
      speed: 36,
      vision: 108,
      range: 102,
      ammoMax: 120,
      fireRate: 0.48,
      enemy: true,
      atTeam: true,
      garrison: true,
      elevation: 'indoors',
      buildingId: 'nw-block',
    }),
    makeSquad({
      id: 'e-annex',
      label: 'E-Anx',
      count: 4,
      x: 655,
      y: 518,
      speed: 38,
      vision: 110,
      range: 90,
      ammoMax: 145,
      fireRate: 0.4,
      enemy: true,
      garrison: true,
      elevation: 'indoors',
      buildingId: 'east-annex',
    }),
    makeSquad({
      id: 'e-ncenter',
      label: 'E-NC',
      count: 5,
      x: 405,
      y: 255,
      speed: 40,
      vision: 115,
      range: 92,
      ammoMax: 150,
      fireRate: 0.36,
      enemy: true,
      garrison: true,
      elevation: 'indoors',
      buildingId: 'n-center',
    }),
    makeSquad({
      id: 'e-patrol-a',
      label: 'E-P1',
      count: 4,
      x: 300,
      y: 580,
      speed: 42,
      vision: 112,
      range: 90,
      ammoMax: 145,
      fireRate: 0.38,
      enemy: true,
      patrol: [
        { x: 300, y: 580 },
        { x: 300, y: 460 },
        { x: 400, y: 460 },
        { x: 400, y: 580 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'e-patrol-b',
      label: 'E-P2',
      count: 4,
      x: 520,
      y: 510,
      speed: 42,
      vision: 112,
      range: 90,
      ammoMax: 145,
      fireRate: 0.38,
      enemy: true,
      patrol: [
        { x: 520, y: 510 },
        { x: 520, y: 390 },
        { x: 420, y: 390 },
        { x: 420, y: 510 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'guard',
      label: 'Guard',
      count: 4,
      x: map.hub.x + 28,
      y: map.hub.y + 22,
      speed: 35,
      vision: 100,
      range: 85,
      ammoMax: 118,
      fireRate: 0.4,
      enemy: true,
      guard: true,
      elevation: 'street',
    }),
    makeTank({
      id: 'e-tnk',
      label: 'E-TNK',
      enemy: true,
      x: 380,
      y: 240,
      speed: 28,
      vision: 125,
      range: 105,
      ammoMax: 41,
      fireRate: 0.62,
      maxHp: 58,
      patrol: [
        { x: 380, y: 170 },
        { x: 380, y: 400 },
        { x: 280, y: 450 },
        { x: 280, y: 190 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'e-bridge',
      label: 'E-Br',
      count: 4,
      x: 1025,
      y: 900,
      speed: 38,
      vision: 115,
      range: 92,
      ammoMax: 140,
      fireRate: 0.4,
      enemy: true,
      patrol: [
        { x: 1025, y: 900 },
        { x: 1075, y: 860 },
        { x: 1015, y: 820 },
        { x: 965, y: 880 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'e-woods-patrol',
      label: 'E-Wd',
      count: 4,
      x: 820,
      y: 680,
      speed: 44,
      vision: 118,
      range: 88,
      ammoMax: 140,
      fireRate: 0.39,
      enemy: true,
      patrol: [
        { x: 820, y: 680 },
        { x: 860, y: 580 },
        { x: 780, y: 520 },
        { x: 800, y: 720 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'e-hwy-escort',
      label: 'E-Esc',
      count: 5,
      x: 1055,
      y: 420,
      speed: 40,
      vision: 112,
      range: 90,
      ammoMax: 142,
      fireRate: 0.37,
      enemy: true,
      patrol: [
        { x: 1055, y: 420 },
        { x: 1050, y: 320 },
        { x: 980, y: 260 },
        { x: 1060, y: 480 },
      ],
      patrolI: 0,
    }),
    makeSquad({
      id: 'e-park',
      label: 'E-Pk',
      count: 4,
      x: 380,
      y: 480,
      speed: 41,
      vision: 110,
      range: 90,
      ammoMax: 140,
      fireRate: 0.38,
      enemy: true,
      patrol: [
        { x: 380, y: 480 },
        { x: 340, y: 520 },
        { x: 420, y: 540 },
        { x: 400, y: 460 },
      ],
      patrolI: 0,
    }),
    makeTank({
      id: 'e-tnk-2',
      label: 'E-T2',
      enemy: true,
      x: 920,
      y: 280,
      speed: 26,
      vision: 120,
      range: 102,
      ammoMax: 38,
      fireRate: 0.65,
      maxHp: 52,
      patrol: [
        { x: 920, y: 280 },
        { x: 850, y: 220 },
        { x: 760, y: 200 },
        { x: 980, y: 340 },
      ],
      patrolI: 0,
    }),
  ];

  const enemySpawn = new Map(
    enemy.map((e) => [
      e.id,
      {
        x: e.x,
        y: e.y,
        elevation: e.elevation || 'street',
        buildingId: e.buildingId ?? null,
        patrolI: e.patrolI || 0,
      },
    ])
  );

  let enemyStrikeCd = 22;
  let enemyStrikeArmed = false;
  const enemyAirRuns = [];

  function livingSoldiers(sq) {
    return sq.soldiers.filter((s) => s.hp > 0);
  }

  function squadAlive(sq) {
    return !sq.dead && livingSoldiers(sq).length > 0;
  }

  function friendlyAlive() {
    return friendly.filter(squadAlive);
  }

  function enemyAlive() {
    return enemy.filter(squadAlive);
  }

  function enemyAliveCount() {
    return enemyAlive().length;
  }

  function pointInWoods(x, y) {
    return inWoodZone(map, x, y);
  }

  function enemySpotRangeOnTarget(e, target) {
    let v = e.vision;
    if (target.elevation === 'rooftop') v *= 1.15;
    if (inWoodZone(map, target.x, target.y) && target.elevation === 'street') v *= 0.65;
    return v;
  }

  function cutEnemySupply(duration = 26) {
    enemySupplyDeniedT = Math.max(enemySupplyDeniedT, duration);
  }

  function blockedByRidge(x0, y0, x1, y1) {
    const r = map.ridge;
    if (y0 < r.y && y1 < r.y) return false;
    if (y0 > r.y + r.thick && y1 > r.y + r.thick) return false;
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    if (maxX < r.x0 || minX > r.x1) return false;
    return true;
  }

  function blockedByWoods(x0, y0, x1, y1) {
    if (dist(x0, y0, x1, y1) <= 95) return false;
    for (const w of map.woodZones || []) {
      if (segIntersectsRect(x0, y0, x1, y1, w.x, w.y, w.w, w.h)) return true;
    }
    return false;
  }

  function pointInRect(px, py, b) {
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  }

  function distPointToRect(px, py, b) {
    const cx = clamp(px, b.x, b.x + b.w);
    const cy = clamp(py, b.y, b.y + b.h);
    return dist(px, py, cx, cy);
  }

  function hasLOS(x0, y0, x1, y1, elev0 = 'street', elev1 = 'street') {
    if (blockedByRidge(x0, y0, x1, y1)) return false;
    if (blockedByWoods(x0, y0, x1, y1)) return false;
    if (blockedByBuildings(x0, y0, x1, y1, elev0, elev1)) return false;
    if (blockedBySmoke(x0, y0, x1, y1)) return false;
    return true;
  }

  function snapCover(x, y) {
    const r = map.ridge;
    let best = null;
    let bestD = SNAP_DIST + 1;
    if (Math.abs(y - r.y) < SNAP_DIST && x >= r.x0 - 10 && x <= r.x1 + 10) {
      const d = Math.abs(y - r.y);
      if (d < bestD) best = { x, y: r.y + 8, type: 'ridge', nx: 0, ny: 1 };
      bestD = Math.min(bestD, d);
    }
    for (const ru of map.ruins) {
      const cx = ru.x + ru.w / 2;
      const cy = ru.y + ru.h / 2;
      const edges = [
        { x: cx, y: ru.y, nx: 0, ny: -1 },
        { x: cx, y: ru.y + ru.h, nx: 0, ny: 1 },
        { x: ru.x, y: cy, nx: -1, ny: 0 },
        { x: ru.x + ru.w, y: cy, nx: 1, ny: 0 },
      ];
      for (const e of edges) {
        const d = dist(x, y, e.x, e.y);
        if (d < bestD && d <= SNAP_DIST) {
          bestD = d;
          best = { x: e.x, y: e.y, type: 'ruin', ...e };
        }
      }
    }
    const w = map.woods;
    if (x >= w.x - SNAP_DIST && x <= w.x + 20) {
      const d = Math.abs(x - w.x);
      if (d < bestD) {
        bestD = d;
        best = { x: w.x + 12, y: clamp(y, w.y + 20, w.y + w.h - 20), type: 'woods', nx: 1, ny: 0 };
      }
    }
    for (const tr of trenches) {
      for (let i = 0; i < tr.points.length - 1; i++) {
        const a = tr.points[i];
        const b = tr.points[i + 1];
        const t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (dist(a.x, a.y, b.x, b.y) ** 2 + 0.01), 0, 1);
        const px = a.x + t * (b.x - a.x);
        const py = a.y + t * (b.y - a.y);
        const d = dist(x, y, px, py);
        if (d < bestD && d <= SNAP_DIST) {
          bestD = d;
          best = { x: px, y: py, type: 'trench', nx: 0, ny: 1 };
        }
      }
    }
    for (const bc of map.barricades || []) {
      const cx = bc.x + bc.w / 2;
      const cy = bc.y + bc.h / 2;
      const d = dist(x, y, cx, cy);
      if (d < bestD && d <= SNAP_DIST + 8) {
        bestD = d;
        best = { x: cx, y: cy, type: 'barricade', nx: 0, ny: 1 };
      }
    }
    return best;
  }

  function squadInCover(sq) {
    if (sq.elevation === 'indoors') return true;
    if (sq.elevation === 'rooftop') return false;
    if (pointInWoods(sq.x, sq.y)) return true;
    const c = snapCover(sq.x, sq.y);
    if (c) return true;
    const rb = buildingAt(map, sq.x, sq.y);
    if (rb?.rubble) return true;
    return false;
  }

  function tankHullDown(sq) {
    if (!sq.isTank) return false;
    const c = snapCover(sq.x, sq.y);
    return c?.type === 'ridge';
  }

  function tankFrontalDR(defender, ax, ay) {
    if (!defender.isTank || defender.lightArmor) return 1;
    const angTo = Math.atan2(ay - defender.y, ax - defender.x);
  let diff = angTo - defender.facing;
    if (!Number.isFinite(angTo) || !Number.isFinite(diff)) return 1;
    diff = Math.abs(diff) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.65) return 0.28;
    return 1;
  }

  function ejectSquadFromCollapsedBuilding(sq, b) {
    const routed =
      sq.buildingId === b.id ||
      sq.moveFinal?.buildingId === b.id ||
      sq.waypoints?.some((w) => w.buildingId === b.id);
    if (!routed && !(sq.elevation !== 'street' && buildingAt(map, sq.x, sq.y)?.id === b.id)) {
      return;
    }
    sq.elevation = 'street';
    sq.buildingId = null;
    sq.waypoints = [];
    sq.orderPath = [];
    sq.moveFinal = null;
    sq.stairTimer = 0;
    sq.stairAction = null;
    const door = b.doors?.[0] ? nearestDoor(b, b.x + b.w / 2, b.y + b.h) : null;
    if (door) {
      sq.x = sq.tx = door.outside.x;
      sq.y = sq.ty = door.outside.y + 14;
    } else {
      sq.x = sq.tx = clamp(b.x + b.w / 2, 24, WORLD.w - 24);
      sq.y = sq.ty = b.y + b.h + 18;
    }
  }

  function squadHpRatio(sq) {
    if (sq.isTank) {
      const s = sq.soldiers[0];
      return s && s.hp > 0 ? s.hp / 75 : 0;
    }
    const living = livingSoldiers(sq);
    if (!living.length) return 0;
    return living.reduce((a, s) => a + s.hp, 0) / (sq.soldiers.length * 5);
  }

  function markPlayerOrder(sq) {
    sq.lastPlayerOrderT = elapsed;
    sq.autoOrder = false;
    sq.tacCallout = '';
    sq.tacCalloutT = 0;
  }

  function setTacCallout(sq, text, dur = 2.5) {
    sq.tacCallout = text;
    sq.tacCalloutT = dur;
  }

  function decayTacCallouts(dt) {
    for (const sq of [...friendly, ...enemy]) {
      if (sq.tacCalloutT > 0) {
        sq.tacCalloutT -= dt;
        if (sq.tacCalloutT <= 0) {
          sq.tacCallout = '';
          sq.tacCalloutT = 0;
        }
      }
    }
  }

  function playerControlsMovement(sq) {
    if (sq.autoOrder) return false;
    if (elapsed - sq.lastPlayerOrderT < PLAYER_ORDER_GRACE) return true;
    if (sq.moving && (sq.waypoints.length || sq.moveFinal || dist(sq.x, sq.y, sq.tx, sq.ty) > WAYPOINT_ARRIVE + 2)) {
      return true;
    }
    return false;
  }

  function enemiesEngagingFriendly(sq) {
    let n = 0;
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      if (dist(e.x, e.y, sq.x, sq.y) > e.range + 12) continue;
      if (!hasLOS(e.x, e.y, sq.x, sq.y, e.elevation, sq.elevation)) continue;
      n++;
    }
    return n;
  }

  function nearestIntactBuildingDoor(sx, sy) {
    let best = null;
    let bestD = Infinity;
    for (const b of map.buildings) {
      if (b.rubble || !b.doors?.length) continue;
      for (const d of b.doors) {
        const od = d.outside;
        const dd = dist(sx, sy, od.x, od.y);
        if (dd < bestD) {
          bestD = dd;
          best = { b, door: d, x: od.x, y: od.y };
        }
      }
    }
    return best;
  }

  function strikeThreatAt(wx, wy) {
    for (const s of strikes) {
      if (s.t <= 0) continue;
      const lead = s.totalT || 2.8;
      const r = STRIKE_EVADE_R + (lead - s.t) * 10;
      if (dist(wx, wy, s.x, s.y) < r) {
        return { x: s.x, y: s.y, urgent: true, incoming: s.team === 'enemy' };
      }
    }
    for (const run of enemyAirRuns) {
      if (run.t < 0.35 || run.t > 3.05) continue;
      const phase = (run.t - 0.5) / 1.8;
      const bx = run.x0 + (run.x1 - run.x0) * clamp(phase, 0, 1);
      const by = run.y0 + (run.y1 - run.y0) * clamp(phase, 0, 1);
      if (dist(wx, wy, bx, by) < STRIKE_EVADE_R + 8) {
        return { x: bx, y: by, urgent: true, incoming: true };
      }
    }
    for (const a of artyPending) {
      if (a.t <= 0) continue;
      if (dist(wx, wy, a.x, a.y) < STRIKE_EVADE_R + 18) return { x: a.x, y: a.y, urgent: a.t < 0.55 };
    }
    for (const run of airRuns) {
      if (run.t < 0.45 || run.t > 2.15) continue;
      const phase = (run.t - 0.5) / 1.6;
      const bx = run.x0 + (run.x1 - run.x0) * phase;
      const by = run.y0 + (run.y1 - run.y0) * phase;
      if (dist(wx, wy, bx, by) < STRIKE_EVADE_R) return { x: bx, y: by, urgent: run.t > 1.2 };
    }
    return null;
  }

  function autoMoveSquad(sq, tx, ty, callout) {
    if (!squadAlive(sq)) return false;
    if (sq.isTank) {
      const snap = snapCover(tx, ty);
      sq.tx = snap ? snap.x : clamp(tx, 20, WORLD.w - 20);
      sq.ty = snap ? snap.y : clamp(ty, 20, WORLD.h - 20);
      sq.waypoints = [];
      sq.orderPath = [];
      sq.moveFinal = null;
      sq.buildingId = null;
      sq.elevation = 'street';
      sq.stairTimer = 0;
      sq.autoOrder = true;
      if (callout) setTacCallout(sq, callout);
      return true;
    }
    const plan = planInfantryMove(map, sq, tx, ty);
    applyMovePlan(sq, plan);
    sq.autoOrder = true;
    if (callout) setTacCallout(sq, callout);
    return true;
  }

  function evadeFromThreat(sq, threat) {
    const callout = threat.incoming ? 'INCOMING! EVADE' : 'EVADE!';
    const dx = sq.x - threat.x;
    const dy = sq.y - threat.y;
    const len = Math.hypot(dx, dy) || 1;
    const ex = sq.x + (dx / len) * 55;
    const ey = sq.y + (dy / len) * 55;
    if (!sq.isTank || sq.atgm) {
      const door = nearestIntactBuildingDoor(sq.x, sq.y);
      if (door && dist(sq.x, sq.y, door.x, door.y) < 90) {
        return autoMoveSquad(sq, door.door.inside.x, door.door.inside.y, callout);
      }
    }
    const snap = snapCover(ex, ey);
    if (snap) return autoMoveSquad(sq, snap.x, snap.y, callout);
    return autoMoveSquad(sq, ex, ey, callout);
  }

  function alertNearbyEnemies(wx, wy) {
    for (const e of enemy) {
      if (!squadAlive(e) || e.guard) continue;
      if (dist(e.x, e.y, wx, wy) <= EARSHOT) e.alerted = true;
    }
  }

  function updateFriendlyTacticalAI() {
    for (const sq of friendly) {
      if (!squadAlive(sq) || sq.isTank) continue;
      const threat = strikeThreatAt(sq.x, sq.y);
      if (threat) {
        if (threat.incoming || threat.urgent || !playerControlsMovement(sq)) evadeFromThreat(sq, threat);
        continue;
      }
      if (playerControlsMovement(sq)) continue;
      const underFire = elapsed - sq.lastHitT < 1.2;
      const engaged = enemiesEngagingFriendly(sq);
      if (underFire && engaged) {
        for (const e of enemy) {
          if (!squadAlive(e)) continue;
          if (dist(e.x, e.y, sq.x, sq.y) < sq.range + 20 && hasLOS(e.x, e.y, sq.x, sq.y, e.elevation, sq.elevation)) {
            sq.facing = Math.atan2(e.y - sq.y, e.x - sq.x);
            break;
          }
        }
      }
      const hpR = squadHpRatio(sq);
      const openFire = underFire && !sq.cover;
      const fallback =
        openFire &&
        ((sq.pinned && hpR < 0.85) || (hpR < 0.5 && engaged >= 1) || (engaged >= 2 && hpR < 0.72));
      if (fallback) {
        const door = nearestIntactBuildingDoor(sq.x, sq.y);
        let tx = map.hq.x;
        let ty = map.hq.y - 40;
        let msg = 'OUTGUNNED → FALLBACK';
        if (hpR < 0.5) msg = 'LOW HP → FALLBACK';
        else if (sq.pinned) msg = 'PINNED → COVER';
        const tnk = friendly.find((f) => f.id === 'tnk');
        if (tnk && squadAlive(tnk) && tnk.y < sq.y) {
          tx = tnk.x;
          ty = tnk.y + 35;
        } else if (door && door.b.id !== sq.buildingId) {
          tx = door.door.inside.x;
          ty = door.door.inside.y;
        } else {
          const c = snapCover(sq.x, sq.y);
          if (c) {
            tx = c.x - c.nx * 22;
            ty = c.y - c.ny * 22;
          }
        }
        autoMoveSquad(sq, tx, ty, msg);
        continue;
      }
      if (openFire && !sq.moving && engaged >= 1) {
        const coverMsg = sq.pinned ? 'PINNED → COVER' : 'TAKING FIRE → COVER';
        const snap = snapCover(sq.x, sq.y);
        if (snap && dist(sq.x, sq.y, snap.x, snap.y) < SNAP_DIST) {
          autoMoveSquad(sq, snap.x, snap.y, coverMsg);
          continue;
        }
        const door = nearestIntactBuildingDoor(sq.x, sq.y);
        if (door && dist(sq.x, sq.y, door.x, door.y) < 130) {
          autoMoveSquad(sq, door.door.inside.x, door.door.inside.y, coverMsg);
        }
      }
    }
    for (const sq of friendly) {
      if (!squadAlive(sq) || !sq.isTank) continue;
      const threat = strikeThreatAt(sq.x, sq.y);
      if (threat && (threat.incoming || threat.urgent || !playerControlsMovement(sq))) {
        evadeFromThreat(sq, threat);
      }
    }
  }

  function updateEnemyTacticalAI() {
    const vis = visibleEnemyToFriendly();
    for (const e of enemy) {
      if (!squadAlive(e) || e.guard) continue;
      const threat = strikeThreatAt(e.x, e.y);
      if (threat && e.alerted) {
        evadeFromThreat(e, threat);
        setTacCallout(e, 'EVADE!');
        continue;
      }
      if (!e.alerted && !e.patrol) continue;
      if (e.cover || e.elevation === 'indoors') continue;
      const hpR = squadHpRatio(e);
      if ((hpR < 0.45 && !e.cover) || (e.pinned && !e.cover && hpR < 0.6)) {
        let tx = map.hub.x;
        let ty = map.hub.y + 50;
        const door = nearestIntactBuildingDoor(e.x, e.y);
        if (door) {
          tx = door.door.inside.x;
          ty = door.door.inside.y;
        }
        autoMoveSquad(e, tx, ty, 'FALLBACK');
        continue;
      }
      if (e.alerted && !e.cover && e.elevation === 'street' && !e.patrol) {
        const door = nearestIntactBuildingDoor(e.x, e.y);
        if (door && dist(e.x, e.y, door.x, door.y) < 140) {
          autoMoveSquad(e, door.door.inside.x, door.door.inside.y, 'COVER');
        } else {
          const snap = snapCover(e.x, e.y);
          if (snap) autoMoveSquad(e, snap.x, snap.y, 'COVER');
        }
      }
    }
    for (const e of enemy) {
      if (!squadAlive(e) || e.guard) continue;
      if (e.alerted) continue;
      for (const f of friendly) {
        if (!squadAlive(f)) continue;
        if (dist(e.x, e.y, f.x, f.y) > e.vision) continue;
        if (!hasLOS(e.x, e.y, f.x, f.y, e.elevation, f.elevation)) continue;
        e.alerted = true;
        e.facing = Math.atan2(f.y - e.y, f.x - e.x);
        alertNearbyEnemies(e.x, e.y);
        break;
      }
    }
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      if (elapsed - e.lastHitT < 0.6) {
        e.alerted = true;
        for (const f of friendly) {
          if (!squadAlive(f)) continue;
          if (dist(e.x, e.y, f.x, f.y) < 220 && hasLOS(e.x, e.y, f.x, f.y, e.elevation, f.elevation)) {
            e.facing = Math.atan2(f.y - e.y, f.x - e.x);
            break;
          }
        }
        alertNearbyEnemies(e.x, e.y);
      }
    }
  }

  function visibleEnemyToFriendly() {
    const vis = new Set();
    for (const e of enemy) {
      if (squadAlive(e) && (e.revealedT > 0 || e.droneIntelT > 0)) vis.add(e.id);
    }
    for (const f of friendly) {
      if (!squadAlive(f)) continue;
      for (const e of enemy) {
        if (!squadAlive(e)) continue;
        if (
          hasLOS(f.x, f.y, e.x, e.y, f.elevation, e.elevation) &&
          dist(f.x, f.y, e.x, e.y) <= squadVision(f)
        ) {
          vis.add(e.id);
        }
      }
      if (phase === 'destroy' && hub.hp > 0) {
        if (hasLOS(f.x, f.y, hub.x, hub.y, f.elevation, 'street') && dist(f.x, f.y, hub.x, hub.y) <= squadVision(f)) {
          vis.add('hub');
        }
      }
    }
    return vis;
  }

  function updateLastKnown() {
    const vis = visibleEnemyToFriendly();
    for (const e of enemy) {
      if (squadAlive(e) && vis.has(e.id)) {
        lastKnown.set(e.id, { x: e.x, y: e.y, id: e.id });
      }
    }
    for (const tr of trucks) {
      if (tr.team !== 'enemy' || tr.hp <= 0) continue;
      const p = truckPos(tr);
      for (const f of friendly) {
        if (!squadAlive(f)) continue;
        if (hasLOS(f.x, f.y, p.x, p.y) && dist(f.x, f.y, p.x, p.y) <= f.vision) {
          lastKnown.set('enemy-truck', { x: p.x, y: p.y, id: 'enemy-truck' });
          break;
        }
      }
    }
  }

  function isEnemyTruckVisible(tr) {
    if (tr.team !== 'enemy' || tr.hp <= 0) return false;
    const p = truckPos(tr);
    for (const f of friendly) {
      if (!squadAlive(f)) continue;
      if (hasLOS(f.x, f.y, p.x, p.y) && dist(f.x, f.y, p.x, p.y) <= f.vision + 10) return true;
    }
    return false;
  }

  function supplyPath(leg) {
    if (leg === 'out') return supplyRoute;
    return [...supplyRoute].reverse();
  }

  function supplyTruckPos(st) {
    const path = supplyPath(st.leg);
    const a = path[st.seg];
    const b = path[Math.min(st.seg + 1, path.length - 1)];
    const t = clamp(st.t + st.stagger, 0, 0.99);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  function livingSupplyTrucks() {
    return supplyTrucks.filter((t) => t.alive && t.hp > 0);
  }

  function resupplyAtDrop() {
    const pulse = { x: forwardDrop.x, y: forwardDrop.y, t: 1.2 };
    ammoPulses.push(pulse);
    for (const f of friendly) {
      if (!squadAlive(f)) continue;
      if (dist(f.x, f.y, forwardDrop.x, forwardDrop.y) <= forwardDrop.r + 20) {
        for (const s of f.soldiers) {
          if (s.hp > 0) s.ammo = s.ammoMax;
        }
      }
    }
  }

  function updateSupplyTrucks(dt) {
    for (const st of supplyTrucks) {
      if (!st.alive || st.hp <= 0) continue;
      const atHq = st.seg === 0 && st.t < 0.08 && st.leg === 'out';
      if (supplyTrucksHold && atHq) continue;

      const path = supplyPath(st.leg);
      const speed = 42;
      const segLen =
        dist(path[st.seg].x, path[st.seg].y, path[st.seg + 1].x, path[st.seg + 1].y) || 1;
      st.t += (speed * dt) / segLen;
      if (st.t >= 1) {
        st.seg++;
        st.t = 0;
        if (st.seg >= path.length - 1) {
          if (st.leg === 'out') {
            resupplyAtDrop();
            st.leg = 'back';
            st.seg = 0;
            st.t = 0;
          } else {
            st.leg = 'out';
            st.seg = 0;
            st.t = 0.05 * st.id;
          }
        }
      }
      const p = supplyTruckPos(st);
      for (const e of enemy) {
        if (!squadAlive(e)) continue;
        if (hasLOS(e.x, e.y, p.x, p.y) && dist(e.x, e.y, p.x, p.y) < e.range + 15) {
          st.hp -= dt * (e.isTank ? 14 : 8);
        }
      }
      if (st.hp <= 0) st.alive = false;
    }
  }

  function syncForwardDropFromRoute() {
    const end = supplyRoute[supplyRoute.length - 1];
    forwardDrop.x = end.x;
    forwardDrop.y = end.y;
  }

  function setSupplyRoute(points) {
    if (points.length < 2) return false;
    supplyRoute.length = 0;
    supplyRoute.push({ x: map.hq.x, y: map.hq.y });
    for (let i = 1; i < points.length; i++) {
      supplyRoute.push({ x: points[i].x, y: points[i].y });
    }
    syncForwardDropFromRoute();
    for (const st of supplyTrucks) {
      st.seg = 0;
      st.t = 0.05 * st.id;
      st.leg = 'out';
    }
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function setForwardDrop(wx, wy) {
    const end = supplyRoute[supplyRoute.length - 1];
    end.x = clamp(wx, 40, WORLD.w - 40);
    end.y = clamp(wy, 40, WORLD.h - 40);
    forwardDrop.x = end.x;
    forwardDrop.y = end.y;
    for (const st of supplyTrucks) {
      st.seg = 0;
      st.t = 0.05 * st.id;
      st.leg = 'out';
    }
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function deploySmoke(wx, wy) {
    if (smokeCd > 0) return false;
    smokeClouds.push({ x: wx, y: wy, r: 58, t: 12 });
    smokeCd = 16;
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function applyDroneScan(cx, cy) {
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      if (dist(cx, cy, e.x, e.y) <= DRONE_SCAN_R) {
        e.droneIntelT = Math.max(e.droneIntelT || 0, DRONE_INTEL_LINGER);
      }
    }
  }

  function callDrone(wx, wy) {
    if (droneCd > 0) return false;
    const tx = clamp(wx, 40, WORLD.w - 40);
    const ty = clamp(wy, 40, WORLD.h - 40);
    reconDrones.push({
      x: tx,
      y: WORLD.h + 90,
      tx,
      ty,
      orbitT: DRONE_ORBIT_S,
      sweep: 0,
      phase: 'inbound',
    });
    droneCd = DRONE_CD;
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function updateReconDrones(dt) {
    for (let i = reconDrones.length - 1; i >= 0; i--) {
      const d = reconDrones[i];
      if (d.phase === 'inbound') {
        const dd = dist(d.x, d.y, d.tx, d.ty);
        const step = DRONE_SPEED * dt;
        if (dd < 14 || step >= dd) {
          d.phase = 'orbit';
          d.x = d.tx;
          d.y = d.ty;
        } else {
          d.x += ((d.tx - d.x) / dd) * step;
          d.y += ((d.ty - d.y) / dd) * step;
        }
      } else {
        d.orbitT -= dt;
        d.sweep += dt * 2.1;
        d.x = d.tx + Math.cos(d.sweep) * 22;
        d.y = d.ty + Math.sin(d.sweep) * 16;
        applyDroneScan(d.tx, d.ty);
      }
      if (d.phase === 'orbit' && d.orbitT <= 0) reconDrones.splice(i, 1);
    }
    for (const e of enemy) {
      if (e.droneIntelT > 0) e.droneIntelT = Math.max(0, e.droneIntelT - dt);
    }
  }

  function applyMovePlan(sq, plan) {
    sq.waypoints = plan.waypoints.map((w) => ({ ...w }));
    sq.moveFinal = {
      elevation: plan.finalElevation,
      buildingId: plan.finalBuildingId,
      x: plan.finalX,
      y: plan.finalY,
    };
    sq.stairTimer = 0;
    sq.stairAction = null;
    sq.orderPath = [{ x: sq.x, y: sq.y }, ...plan.waypoints.map((w) => ({ x: w.x, y: w.y }))];
    if (sq.waypoints.length) {
      sq.tx = sq.waypoints[0].x;
      sq.ty = sq.waypoints[0].y;
    } else {
      sq.tx = plan.finalX;
      sq.ty = plan.finalY;
      finishSquadMove(sq);
    }
  }

  function finishSquadMove(sq) {
    if (!sq.moveFinal) return;
    sq.elevation = sq.moveFinal.elevation;
    sq.buildingId = sq.moveFinal.buildingId;
    sq.x = sq.tx = sq.moveFinal.x;
    sq.y = sq.ty = sq.moveFinal.y;
    sq.waypoints = [];
    sq.orderPath = [];
    sq.moveFinal = null;
    sq.stairTimer = 0;
    sq.stairAction = null;
  }

  function advanceSquadWaypoint(sq) {
    if (sq.waypoints.length) {
      sq.tx = sq.waypoints[0].x;
      sq.ty = sq.waypoints[0].y;
    } else if (sq.moveFinal) {
      sq.tx = sq.moveFinal.x;
      sq.ty = sq.moveFinal.y;
    }
  }

  function onSquadWaypointReached(sq) {
    const head = sq.waypoints.shift();
    if (!head) return;
    const kind = head.kind;
    if (kind === 'stairs-up') {
      sq.stairTimer = 0.8;
      sq.stairAction = 'ascend';
      return;
    }
    if (kind === 'stairs-down') {
      sq.stairTimer = 0.8;
      sq.stairAction = 'descend';
      return;
    }
    if (kind === 'enter-indoors') {
      sq.elevation = 'indoors';
      sq.buildingId = head.buildingId;
    }
    if (kind === 'exit-street') {
      sq.elevation = 'street';
      sq.buildingId = null;
    }
    advanceSquadWaypoint(sq);
  }

  function setElevation(squadId, elevation) {
    const sq = friendly.find((f) => f.id === squadId);
    if (!sq || sq.isTank || !squadAlive(sq) || !sq.buildingId) return false;
    const b = map.buildings.find((x) => x.id === sq.buildingId);
    if (!b || b.rubble) return false;
    if (elevation === 'rooftop') {
      if (!b.hasRoof) return false;
      const plan = planAscendToRoof(map, sq);
      if (!plan) return false;
      applyMovePlan(sq, plan);
      markPlayerOrder(sq);
      commandsIssued++;
      return true;
    }
    if (elevation === 'indoors' && sq.elevation === 'rooftop') {
      if (!b.hasRoof) return false;
      const plan = planDescendToGround(map, sq);
      if (!plan) return false;
      applyMovePlan(sq, plan);
      markPlayerOrder(sq);
      commandsIssued++;
      return true;
    }
    if (elevation === 'indoors' && sq.elevation === 'indoors') {
      return true;
    }
    return false;
  }

  function squadVision(sq) {
    let v = sq.vision;
    if (sq.elevation === 'rooftop') v *= 1.38;
    if (sq.elevation === 'indoors') v *= 0.72;
    return v;
  }

  function blockedByBuildings(x0, y0, x1, y1, viewerElev, targetElev) {
    for (const b of map.buildings) {
      if (b.rubble) continue;
      if (!segIntersectsRect(x0, y0, x1, y1, b.x, b.y, b.w, b.h)) continue;
      if (viewerElev === 'rooftop' && targetElev === 'street' && y1 > b.y + b.h * 0.5) continue;

      const in0 = pointInRect(x0, y0, b);
      const in1 = pointInRect(x1, y1, b);
      if (in0 && in1) continue;

      if (in0 !== in1) {
        const ox = in0 ? x1 : x0;
        const oy = in0 ? y1 : y0;
        const oElev = in0 ? targetElev : viewerElev;
        if (
          distPointToRect(ox, oy, b) <= 75 ||
          oElev === 'rooftop' ||
          viewerElev === 'rooftop' ||
          targetElev === 'rooftop'
        ) {
          continue;
        }
      }
      return true;
    }
    return false;
  }

  function blockedBySmoke(x0, y0, x1, y1) {
    const midX = (x0 + x1) * 0.5;
    const midY = (y0 + y1) * 0.5;
    for (const s of smokeClouds) {
      if (dist(midX, midY, s.x, s.y) < s.r) return true;
    }
    return false;
  }

  function damageBuildingAt(x, y, amount) {
    const b = buildingAt(map, x, y);
    if (!b || b.rubble) return;
    b.hp -= amount;
    if (b.hp <= 0) {
      b.rubble = true;
      for (const sq of [...friendly, ...enemy]) {
        ejectSquadFromCollapsedBuilding(sq, b);
      }
    }
  }

  function spawnEnemyTruck() {
    trucks.push({
      team: 'enemy',
      path: map.enemyTruckRoute,
      seg: 0,
      t: 0,
      speed: 48,
      hp: 35,
    });
  }

  function truckPos(tr) {
    const a = tr.path[tr.seg];
    const b = tr.path[Math.min(tr.seg + 1, tr.path.length - 1)];
    return { x: a.x + (b.x - a.x) * tr.t, y: a.y + (b.y - a.y) * tr.t };
  }

  function updateTrucks(dt) {
    for (let i = trucks.length - 1; i >= 0; i--) {
      const tr = trucks[i];
      if (tr.hp <= 0) continue;
      const segLen = dist(tr.path[tr.seg].x, tr.path[tr.seg].y, tr.path[tr.seg + 1].x, tr.path[tr.seg + 1].y) || 1;
      tr.t += (tr.speed * dt) / segLen;
      if (tr.t >= 1) {
        tr.seg++;
        tr.t = 0;
        if (tr.seg >= tr.path.length - 1) {
          if (tr.team === 'friendly') {
            for (const f of friendly) {
              if (!squadAlive(f)) continue;
              if (dist(f.x, f.y, tr.path[tr.path.length - 1].x, tr.path[tr.path.length - 1].y) < 200) {
                for (const s of f.soldiers) {
                  if (s.hp > 0) s.ammo = s.ammoMax;
                }
              }
            }
          } else if (enemySupplyDeniedT <= 0) {
            for (const e of enemy) {
              if (!squadAlive(e) || e.guard) continue;
              for (const s of e.soldiers) {
                if (s.hp > 0) s.ammo = s.ammoMax;
              }
            }
          }
          trucks.splice(i, 1);
          continue;
        }
      }
      const p = truckPos(tr);
      for (const sq of [...friendly, ...enemy]) {
        if (!squadAlive(sq)) continue;
        if (tr.team === 'enemy' && sq.recon && dist(sq.x, sq.y, p.x, p.y) < 75) {
          sq.fireCd = Math.min(sq.fireCd, 0.05);
        }
      }
    }
  }

  function fireBullet(from, tx, ty, dmg, team, ambushTruck, atgmShot = false) {
    tracers.push({ x0: from.x, y0: from.y, x1: tx, y1: ty, t: 0.18, team, atgm: !!atgmShot });
    let hitDmg = dmg;
    if (ambushTruck) hitDmg *= 2.8;
    return hitDmg;
  }

  function applyDamageToSquad(sq, amount, fromCover, attackerX, attackerY) {
    const living = livingSoldiers(sq);
    if (!living.length) return;
    let dr = fromCover ? COVER_DR : 1;
    if (sq.isTank && sq.hullDown) dr *= 0.35;
    if (sq.isTank && attackerX != null) dr *= tankFrontalDR(sq, attackerX, attackerY);
    let dmg = amount * dr;
    if (!fromCover) {
      for (const s of living) s.suppression = Math.min(1, s.suppression + 0.15);
    } else {
      for (const s of living) s.suppression = Math.max(0, s.suppression - 0.02);
    }
    while (dmg > 0 && living.length) {
      const idx = (Math.random() * living.length) | 0;
      const s = living[idx];
      s.hp -= dmg;
      dmg = 0;
      if (s.hp <= 0) {
        const i = sq.soldiers.indexOf(s);
        if (i >= 0) sq.soldiers[i].hp = 0;
      }
    }
    if (livingSoldiers(sq).length === 0) sq.dead = true;
    else {
      sq.lastHitT = elapsed;
      if (sq.enemy) {
        sq.alerted = true;
        alertNearbyEnemies(sq.x, sq.y);
      }
    }
  }

  function combat(dt) {
    for (const e of enemy) {
      if (e.revealedT > 0) e.revealedT = Math.max(0, e.revealedT - dt);
    }
    const vis = visibleEnemyToFriendly();
    const enemySees = new Set();
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      for (const f of friendly) {
        if (!squadAlive(f)) continue;
        if (
          hasLOS(e.x, e.y, f.x, f.y, e.elevation, f.elevation) &&
          dist(e.x, e.y, f.x, f.y) <= enemySpotRangeOnTarget(e, f)
        ) {
          enemySees.add(f.id);
        }
      }
    }

    for (const sq of [...friendly, ...enemy]) {
      if (!squadAlive(sq)) continue;
      sq.cover = squadInCover(sq);
      sq.inWoods = pointInWoods(sq.x, sq.y) && sq.elevation === 'street';
      sq.hullDown = tankHullDown(sq);
      if (sq.hullDown) sq.cover = true;
      const living = livingSoldiers(sq);
      const avgSup = living.reduce((a, s) => a + s.suppression, 0) / (living.length || 1);
      sq.pinned = !sq.cover && avgSup > 0.55;
      sq.fireCd -= dt;
      const rate = sq.pinned ? sq.fireRate * 2.2 : sq.fireRate;
      if (sq.fireCd > 0) continue;

      let ammoOk = living.some((s) => s.ammo > 0);
      if (!ammoOk) continue;

      const targets = sq.enemy ? friendly.filter(squadAlive) : enemy.filter(squadAlive);
      let best = null;
      let bestScore = Infinity;
      for (const t of targets) {
        const d = dist(sq.x, sq.y, t.x, t.y);
        let maxR = sq.range + (sq.isTank ? 25 : 0);
        if (sq.elevation === 'rooftop' && !sq.isTank) maxR += 14;
        if (d > maxR) continue;
        const los =
          sq.enemy
            ? hasLOS(sq.x, sq.y, t.x, t.y, sq.elevation, t.elevation)
            : (vis.has(t.id) || t.isTank) &&
              hasLOS(sq.x, sq.y, t.x, t.y, sq.elevation, t.elevation);
        if (!los && !sq.enemy) continue;
        if (sq.enemy && !hasLOS(sq.x, sq.y, t.x, t.y, sq.elevation, t.elevation)) continue;
        let score = d;
        if (sq.atgm && t.isTank) score -= 85;
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }

      let truckTgt = null;
      let truckScore = -1;
      if (!sq.enemy) {
        for (const tr of trucks) {
          if (tr.team !== 'enemy' || tr.hp <= 0) continue;
          const p = truckPos(tr);
          const d = dist(sq.x, sq.y, p.x, p.y);
          const maxR = sq.range + (sq.atgm ? 35 : sq.isTank ? 22 : 12);
          if (d > maxR) continue;
          if (!hasLOS(sq.x, sq.y, p.x, p.y, sq.elevation, 'street')) continue;
          let score = 900 - d + (sq.atgm ? 420 : sq.isTank ? 140 : 60);
          if (score > truckScore) {
            truckScore = score;
            truckTgt = tr;
          }
        }
      }

      if (truckTgt) {
        const p = truckPos(truckTgt);
        sq.facing = Math.atan2(p.y - sq.y, p.x - sq.x);
        let tdmg = 12;
        if (sq.atgm) tdmg = 18;
        else if (sq.isTank) tdmg = 26;
        fireBullet(sq, p.x, p.y, tdmg, 'friendly', !sq.isTank && !sq.atgm, sq.atgm);
        truckTgt.hp -= tdmg;
        flashes.push({ x: p.x, y: p.y, t: 0.25, big: true });
        const ammoCost = sq.atgm ? 4 : sq.isTank ? 6 : 3;
        for (const s of living) s.ammo = Math.max(0, s.ammo - ammoCost);
        sq.fireCd = rate;
        if (truckTgt.hp <= 0) {
          explosions.push({ x: p.x, y: p.y, t: 0.8 });
          trucksAmbushed++;
          cutEnemySupply(32);
          trucks.splice(trucks.indexOf(truckTgt), 1);
        }
        continue;
      }

      if (phase === 'destroy' && hub.hp > 0 && !sq.enemy && vis.has('hub')) {
        const d = dist(sq.x, sq.y, hub.x, hub.y);
        if (d <= sq.range + 30 && hasLOS(sq.x, sq.y, hub.x, hub.y, sq.elevation, 'street')) {
          sq.facing = Math.atan2(hub.y - sq.y, hub.x - sq.x);
          fireBullet(sq, hub.x, hub.y, 6, 'friendly', false);
          hub.hp -= sq.isTank ? 22 : 16;
          flashes.push({ x: hub.x, y: hub.y, t: 0.15, big: sq.isTank });
          for (const s of living) s.ammo = Math.max(0, s.ammo - (sq.isTank ? 5 : 2));
          sq.fireCd = rate;
          if (hub.hp <= 0) {
            explosions.push({ x: hub.x, y: hub.y, t: 1.2 });
            phase = 'extract';
            if (enemyAlive().length === 0) endState = 'win';
          }
          continue;
        }
      }

      if (!best) continue;
      sq.facing = Math.atan2(best.y - sq.y, best.x - sq.x);
      const hitCover = best.cover;
      let shotDmg = sq.enemy ? 6.5 : 11;
      if (sq.isTank) shotDmg = sq.enemy ? 17 : sq.atgm ? 20 : 24;
      if (sq.atgm && (best.isTank || best.id === 'e-tnk')) shotDmg *= 2.2;
      if (sq.atTeam && best.isTank) shotDmg *= 1.85;
      if (sq.mgSupport && !sq.enemy) shotDmg *= 0.92;
      if (sq.isTank && best.cover && !best.isTank) shotDmg *= 1.25;
      if (sq.isTank && best.isTank) shotDmg *= 1.15;
      const dmg = fireBullet(sq, best.x, best.y, shotDmg, sq.enemy ? 'enemy' : 'friendly', false, sq.atgm);
      applyDamageToSquad(best, dmg, hitCover, sq.x, sq.y);
      if (sq.mgSupport && !sq.enemy) {
        for (const s of livingSoldiers(best)) {
          if (s.hp > 0) s.suppression = Math.min(1, s.suppression + 0.22);
        }
      }
      flashes.push({ x: best.x, y: best.y, t: 0.18, big: false });
      const sqAmmoCost = sq.atgm ? 4 : sq.isTank ? 6 : 3;
      for (const s of living) s.ammo = Math.max(0, s.ammo - sqAmmoCost);
      sq.fireCd = rate;

      if (sq.enemy) {
        const concealed =
          sq.elevation === 'indoors' ||
          sq.elevation === 'rooftop' ||
          inWoodZone(map, sq.x, sq.y);
        if (concealed) sq.revealedT = Math.max(sq.revealedT || 0, 2.6);
        if (!vis.has(sq.id) && sq.revealedT <= 0) {
          ghosts.push({ x: sq.x, y: sq.y, t: 2.5 });
          flashes.push({ x: sq.x, y: sq.y, t: 0.3, muzzle: true });
        }
      }
    }

    for (const e of enemy) {
      if (!squadAlive(e) || e.guard) continue;
      const noAmmo = livingSoldiers(e).every((s) => s.ammo <= 0);
      const lowAmmo = livingSoldiers(e).every((s) => s.ammo <= 8);
      e.noAmmo = noAmmo;
      e.lowAmmo = enemySupplyDeniedT > 0 && lowAmmo;
    }
  }

  function findEnemySpotterTarget() {
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      for (const f of friendly) {
        if (!squadAlive(f)) continue;
        if (
          hasLOS(e.x, e.y, f.x, f.y, e.elevation, f.elevation) &&
          dist(e.x, e.y, f.x, f.y) <= enemySpotRangeOnTarget(e, f)
        ) {
          return { spotter: e, target: f };
        }
      }
    }
    return null;
  }

  function updateEnemySpotterStrikes(dt) {
    if (hub.hp <= 0) return;
    const spot = findEnemySpotterTarget();
    if (!spot) return;
    if (!enemyStrikeArmed) {
      enemyStrikeArmed = true;
      enemyStrikeCd = 20 + Math.random() * 6;
      return;
    }
    enemyStrikeCd -= dt;
    if (enemyStrikeCd > 0) return;
    const tgt = spot.target;
    const cut = enemySupplyDeniedT > 0;
    const gap = cut ? 52 + Math.random() * 8 : 25 + Math.random() * 7;
    enemyStrikeCd = gap;
    if (Math.random() < 0.55) {
      strikes.push({
        x: tgt.x,
        y: tgt.y,
        t: 2.8,
        totalT: 2.8,
        team: 'enemy',
        x0: spot.spotter.x,
        y0: spot.spotter.y,
        label: 'INCOMING ARTY',
      });
      ghosts.push({ x: spot.spotter.x, y: spot.spotter.y, t: 2 });
    } else {
      const dx = (Math.random() - 0.5) * 90;
      const dy = (Math.random() - 0.5) * 60;
      enemyAirRuns.push({
        x0: tgt.x - 70 + dx,
        y0: tgt.y - 40 + dy,
        x1: tgt.x + 90 + dx,
        y1: tgt.y + 50 + dy,
        t: 0,
        totalT: 3,
        jet: 0,
        bombs: 2,
        team: 'enemy',
        label: 'ENEMY AIR',
      });
    }
  }

  function updateStrikes(dt) {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const s = strikes[i];
      s.t -= dt;
      if (s.t <= 0) {
        explosions.push({ x: s.x, y: s.y, t: 0.75, big: s.team === 'enemy' });
        for (const f of friendly) {
          if (squadAlive(f) && dist(f.x, f.y, s.x, s.y) < 48) {
            applyDamageToSquad(f, squadInCover(f) ? 8 : 16, squadInCover(f), s.x, s.y);
          }
        }
        strikes.splice(i, 1);
      }
    }
  }

  function updateEnemyAirRuns(dt) {
    for (let i = enemyAirRuns.length - 1; i >= 0; i--) {
      const run = enemyAirRuns[i];
      run.t += dt;
      run.jet = Math.min(1, run.t / 2.4);
      if (run.bombs > 0 && run.t > 3.0) {
        const phase = (run.t - 3.0) / 0.8;
        if (phase > (2 - run.bombs) / 2) {
          const bx = run.x0 + (run.x1 - run.x0) * phase;
          const by = run.y0 + (run.y1 - run.y0) * phase;
          splashDamage(bx, by, 30, 22, true);
          run.bombs--;
        }
      }
      if (run.t > 4.2) enemyAirRuns.splice(i, 1);
    }
  }

  function updateEnemySupplyPressure(dt) {
    if (enemySupplyDeniedT > 0) return;
    for (const f of friendly) {
      if (!squadAlive(f)) continue;
      if (distToEnemySupplyRoute(map, f.x, f.y) < 65) {
        cutEnemySupply(24);
        break;
      }
    }
  }

  function splashDamage(x, y, radius, amount, suppress) {
    explosions.push({ x, y, t: 0.85, big: true });
    for (const sq of [...friendly, ...enemy]) {
      if (!squadAlive(sq)) continue;
      if (dist(sq.x, sq.y, x, y) > radius) continue;
      applyDamageToSquad(sq, amount, squadInCover(sq), x, y);
      if (suppress) {
        for (const s of livingSoldiers(sq)) {
          if (s.hp > 0) s.suppression = Math.min(1, s.suppression + 0.45);
        }
      }
    }
    for (const tr of trucks) {
      if (tr.hp <= 0) continue;
      const p = truckPos(tr);
      if (dist(p.x, p.y, x, y) < radius + 10) tr.hp -= amount * 0.8;
    }
    for (let ti = trenches.length - 1; ti >= 0; ti--) {
      const tr = trenches[ti];
      for (const pt of tr.points) {
        if (dist(pt.x, pt.y, x, y) < radius * 0.6) {
          trenches.splice(ti, 1);
          break;
        }
      }
    }
    damageBuildingAt(x, y, amount * 1.8);
  }

  function callArty(wx, wy) {
    if (artyCd > 0) return false;
    let spotted = false;
    for (const f of friendly) {
      if (!squadAlive(f)) continue;
      if (hasLOS(f.x, f.y, wx, wy, f.elevation, 'street') && dist(f.x, f.y, wx, wy) <= squadVision(f)) {
        spotted = true;
      }
    }
    artyPending.push({
      x: wx,
      y: wy,
      t: 1.4,
      blind: !spotted,
      shellsLeft: 3,
      gap: 0.38,
    });
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      if (dist(e.x, e.y, wx, wy) < STRIKE_EVADE_R + 24) {
        e.alerted = true;
        if (dist(e.x, e.y, wx, wy) < STRIKE_EVADE_R + 10) evadeFromThreat(e, { x: wx, y: wy });
      }
    }
    artyCd = 22;
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function callAir(x0, y0, x1, y1) {
    if (airCd > 0) return false;
    let dx = x1 - x0;
    let dy = y1 - y0;
    if (Math.hypot(dx, dy) < 40) {
      dx = 0;
      dy = -130;
    }
    const len = Math.hypot(dx, dy) || 1;
    const ax1 = x0 + (dx / len) * 180;
    const ay1 = y0 + (dy / len) * 180;
    airRuns.push({
      x0,
      y0,
      x1: ax1,
      y1: ay1,
      t: 0,
      jet: 0,
      bombs: 3,
    });
    for (const e of enemy) {
      if (!squadAlive(e)) continue;
      for (let u = 0; u <= 1; u += 0.25) {
        const bx = x0 + (ax1 - x0) * u;
        const by = y0 + (ay1 - y0) * u;
        if (dist(e.x, e.y, bx, by) < STRIKE_EVADE_R + 20) {
          e.alerted = true;
          if (dist(e.x, e.y, bx, by) < STRIKE_EVADE_R) evadeFromThreat(e, { x: bx, y: by });
          break;
        }
      }
    }
    airCd = 32;
    mode = 'MOVE';
    commandsIssued++;
    return true;
  }

  function updateArtyAir(dt) {
    if (artyCd > 0) artyCd = Math.max(0, artyCd - dt);
    if (airCd > 0) airCd = Math.max(0, airCd - dt);
    if (smokeCd > 0) smokeCd = Math.max(0, smokeCd - dt);
    if (droneCd > 0) droneCd = Math.max(0, droneCd - dt);
    for (let i = smokeClouds.length - 1; i >= 0; i--) {
      smokeClouds[i].t -= dt;
      if (smokeClouds[i].t <= 0) smokeClouds.splice(i, 1);
    }

    for (let i = artyPending.length - 1; i >= 0; i--) {
      const a = artyPending[i];
      a.t -= dt;
      if (a.t > 0) continue;
      const spread = a.blind ? 38 : 14;
      const sx = a.x + (Math.random() - 0.5) * spread * 2;
      const sy = a.y + (Math.random() - 0.5) * spread * 2;
      splashDamage(sx, sy, 42, 18, true);
      a.shellsLeft--;
      a.t = a.gap;
      if (a.shellsLeft <= 0) artyPending.splice(i, 1);
    }

    for (let i = airRuns.length - 1; i >= 0; i--) {
      const run = airRuns[i];
      run.t += dt;
      run.jet = Math.min(1, run.t / 2.2);
      if (run.bombs > 0 && run.t > 0.5 && run.t < 2.1) {
        const phase = (run.t - 0.5) / 1.6;
        if (phase > (3 - run.bombs) / 3) {
          const bx = run.x0 + (run.x1 - run.x0) * phase;
          const by = run.y0 + (run.y1 - run.y0) * phase;
          splashDamage(bx, by, 28, 26, false);
          if (hub.hp > 0 && dist(hub.x, hub.y, bx, by) < 35) hub.hp -= 12;
          run.bombs--;
        }
      }
      if (run.t > 2.8) airRuns.splice(i, 1);
    }

    for (let i = ammoPulses.length - 1; i >= 0; i--) {
      ammoPulses[i].t -= dt;
      if (ammoPulses[i].t <= 0) ammoPulses.splice(i, 1);
    }
  }

  function updateEnemyPatrol(dt) {
    for (const e of enemy) {
      if (!squadAlive(e) || !e.patrol) continue;
      if (e.waypoints?.length || e.moveFinal || e.stairTimer > 0) continue;
      const tgt = e.patrol[e.patrolI];
      if (!tgt || !Number.isFinite(tgt.x) || !Number.isFinite(tgt.y)) continue;
      const d = dist(e.x, e.y, tgt.x, tgt.y);
      if (!Number.isFinite(d) || d < 1e-4) {
        e.patrolI = (e.patrolI + 1) % e.patrol.length;
        continue;
      }
      if (d < 8) {
        e.patrolI = (e.patrolI + 1) % e.patrol.length;
        continue;
      }
      const step = Math.max(0, e.speed * dt);
      e.x += ((tgt.x - e.x) / d) * step;
      e.y += ((tgt.y - e.y) / d) * step;
      e.facing = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    }
  }

  function moveSquads(dt) {
    for (const sq of [...friendly, ...enemy]) {
      if (!squadAlive(sq)) continue;
      if (sq.stairTimer > 0) {
        sq.stairTimer -= dt;
        sq.moving = true;
        if (sq.stairTimer <= 0) {
          const b = map.buildings.find((x) => x.id === sq.buildingId);
          if (sq.stairAction === 'ascend' && b?.stairs) {
            sq.elevation = 'rooftop';
            sq.x = sq.tx = b.stairs.x;
            sq.y = sq.ty = b.y + 24;
          } else if (sq.stairAction === 'descend' && b?.stairs) {
            sq.elevation = 'indoors';
            sq.x = sq.tx = b.stairs.x;
            sq.y = sq.ty = b.stairs.y;
          }
          sq.stairAction = null;
          advanceSquadWaypoint(sq);
        }
        continue;
      }
      if (!Number.isFinite(sq.x) || !Number.isFinite(sq.y) || !Number.isFinite(sq.tx) || !Number.isFinite(sq.ty)) {
        sq.tx = sq.x;
        sq.ty = sq.y;
        sq.waypoints = [];
        sq.moveFinal = null;
        sq.moving = false;
        continue;
      }
      const d = dist(sq.x, sq.y, sq.tx, sq.ty);
      if (!Number.isFinite(d) || d < 1e-4) {
        if (sq.waypoints.length) onSquadWaypointReached(sq);
        else if (sq.moveFinal) finishSquadMove(sq);
        sq.moving = false;
        continue;
      }
      if (d < WAYPOINT_ARRIVE) {
        if (sq.waypoints.length) {
          onSquadWaypointReached(sq);
          continue;
        }
        if (sq.moveFinal) finishSquadMove(sq);
        sq.moving = false;
        continue;
      }
      sq.moving = true;
      const step = Math.max(0, sq.speed * dt);
      const t = Math.min(1, step / d);
      sq.x += (sq.tx - sq.x) * t;
      sq.y += (sq.ty - sq.y) * t;
      sq.facing = Math.atan2(sq.ty - sq.y, sq.tx - sq.x);
    }
  }

  function maybeEnterExtractPhase() {
    if (hub.hp <= 0 && phase === 'destroy') {
      hub.hp = 0;
      phase = 'extract';
      if (enemyAlive().length === 0) endState = 'win';
    }
  }

  function checkEnd() {
    if (endState) return;
    if (friendlyAlive().length === 0) {
      endState = 'lose';
      return;
    }
    if (hub.hp <= 0 && enemyAlive().length === 0) {
      endState = 'win';
      return;
    }
    if (phase === 'extract') {
      for (const f of friendlyAlive()) {
        if (f.y >= map.extractY) {
          endState = 'win';
          return;
        }
      }
    }
  }

  function tick(dt) {
    if (endState) return;
    const scaled = dt * timeScale;
    elapsed += scaled;
    decayTacCallouts(scaled);
    updateFriendlyTacticalAI();
    updateEnemyTacticalAI();
    moveSquads(scaled);
    combat(scaled);
    updateLastKnown();
    updateEnemySupplyPressure(scaled);
    updateEnemySpotterStrikes(scaled);
    updateStrikes(scaled);
    updateEnemyAirRuns(scaled);
    updateTrucks(scaled);
    updateSupplyTrucks(scaled);
    updateArtyAir(scaled);
    updateReconDrones(scaled);
    updateEnemyPatrol(scaled);
    enemySupplyDeniedT = Math.max(0, enemySupplyDeniedT - scaled);
    if (enemySupplyDeniedT > 0) {
      for (const e of enemy) {
        if (!squadAlive(e) || e.guard) continue;
        for (const s of e.soldiers) {
          if (s.hp > 0) s.ammo = Math.max(0, s.ammo - scaled * 6);
        }
      }
    }
    enemyTruckT -= scaled;
    if (enemyTruckT <= 0 && enemySupplyDeniedT <= 0) {
      enemyTruckT = 14;
      spawnEnemyTruck();
    }

    for (let i = tracers.length - 1; i >= 0; i--) tracers[i].t -= scaled;
    tracers.splice(0, tracers.length, ...tracers.filter((t) => t.t > 0));
    for (let i = flashes.length - 1; i >= 0; i--) flashes[i].t -= scaled;
    flashes.splice(0, flashes.length, ...flashes.filter((f) => f.t > 0));
    for (let i = ghosts.length - 1; i >= 0; i--) ghosts[i].t -= scaled;
    ghosts.splice(0, ghosts.length, ...ghosts.filter((g) => g.t > 0));
    for (let i = explosions.length - 1; i >= 0; i--) explosions[i].t -= scaled;
    explosions.splice(0, explosions.length, ...explosions.filter((e) => e.t > 0));

    maybeEnterExtractPhase();
    checkEnd();
  }

  function issueMove(squadId, wx, wy) {
    const sq = friendly.find((f) => f.id === squadId);
    if (!sq || !squadAlive(sq)) return;
    let tx = clamp(wx, 20, WORLD.w - 20);
    let ty = clamp(wy, 20, WORLD.h - 20);
    sq.stairTimer = 0;
    sq.stairAction = null;
    if (sq.isTank) {
      const b = buildingAt(map, tx, ty);
      if (b && !b.rubble) {
        const st = nearestStreetPoint(map, tx, ty);
        tx = st.x;
        ty = st.y;
      }
      sq.buildingId = null;
      sq.elevation = 'street';
      sq.waypoints = [];
      sq.orderPath = [];
      sq.moveFinal = null;
      const snap = snapCover(tx, ty);
      if (snap) {
        sq.tx = snap.x;
        sq.ty = snap.y;
      } else {
        sq.tx = tx;
        sq.ty = ty;
      }
      markPlayerOrder(sq);
      commandsIssued++;
      return;
    }
    const plan = planInfantryMove(map, sq, tx, ty);
    applyMovePlan(sq, plan);
    if (plan.finalElevation === 'street') {
      const snap = snapCover(plan.finalX, plan.finalY);
      if (snap && !sq.waypoints.length) {
        sq.tx = snap.x;
        sq.ty = snap.y;
        sq.moveFinal.x = snap.x;
        sq.moveFinal.y = snap.y;
      }
    }
    markPlayerOrder(sq);
    commandsIssued++;
  }

  function addTrench(points) {
    if (points.length < 2 || trenchCharges <= 0) return false;
    trenchCharges--;
    trenches.push({ points });
    while (trenches.length > 3) trenches.shift();
    commandsIssued++;
    return true;
  }

  function reset() {
    const freshMap = createMap();
    Object.assign(hub, freshMap.hub);
    for (const b of map.buildings) {
      const src = freshMap.buildings.find((x) => x.id === b.id);
      if (src) {
        b.hp = src.hp;
        b.rubble = false;
        b.hasRoof = src.hasRoof;
        b.doors = src.doors;
        b.stairs = src.stairs;
      }
    }
    elapsed = 0;
    phase = 'destroy';
    endState = null;
    commandsIssued = 0;
    trucksAmbushed = 0;
    trenchCharges = 3;
    trenches.length = 0;
    trucks.length = 0;
    ghosts.length = 0;
    lastKnown.clear();
    flashes.length = 0;
    tracers.length = 0;
    explosions.length = 0;
    strikes.length = 0;
    enemyTruckT = 6;
    enemySupplyDeniedT = 0;
    enemyStrikeCd = 22;
    enemyStrikeArmed = false;
    enemyAirRuns.length = 0;
    mode = 'MOVE';
    artyCd = 0;
    airCd = 0;
    artyPending.length = 0;
    airRuns.length = 0;
    ammoPulses.length = 0;
    const routeFresh = defaultSupplyRoute();
    supplyRoute.length = 0;
    for (const p of routeFresh) supplyRoute.push({ ...p });
    syncForwardDropFromRoute();
    smokeCd = 0;
    droneCd = 0;
    smokeClouds.length = 0;
    reconDrones.length = 0;
    supplyTrucksHold = false;
    for (const st of supplyTrucks) {
      st.hp = st.maxHp;
      st.alive = true;
      st.seg = 0;
      st.t = 0.05 * st.id;
      st.leg = 'out';
    }

    const spawnFriendly = [
      { id: 's1', x: 298, y: 1368 },
      { id: 's2', x: 352, y: 1368 },
      { id: 's3', x: 406, y: 1368 },
      { id: 'mg', x: 460, y: 1368 },
      { id: 'recon', x: 380, y: 1418 },
      { id: 'tnk', x: 340, y: 1305 },
      { id: 'atgm', x: 428, y: 1305 },
    ];
    for (const cfg of spawnFriendly) {
      const prev = friendly.find((f) => f.id === cfg.id);
      if (!prev) continue;
      if (prev.isTank) {
        if (prev.id === 'atgm') {
          Object.assign(
            prev,
            makeTank({
              id: 'atgm',
              label: 'ATGM',
              atgm: true,
              lightArmor: true,
              x: cfg.x,
              y: cfg.y,
              speed: prev.speed,
              vision: 165,
              range: 168,
              ammoMax: 48,
              fireRate: prev.fireRate,
              maxHp: 48,
            })
          );
        } else {
          Object.assign(
            prev,
            makeTank({
              id: 'tnk',
              label: 'TNK',
              x: cfg.x,
              y: cfg.y,
              speed: prev.speed,
              vision: prev.vision,
              range: prev.range,
              ammoMax: 52,
              fireRate: prev.fireRate,
              maxHp: 75,
            })
          );
        }
        continue;
      }
      const sq = makeSquad({
        id: prev.id,
        label: prev.label,
        count: prev.count,
        x: cfg.x,
        y: cfg.y,
        speed: prev.speed,
        vision: prev.vision,
        range: prev.range,
        ammoMax: prev.soldiers[0]?.ammoMax || 160,
        fireRate: prev.fireRate,
        recon: prev.recon,
        mgSupport: prev.mgSupport,
      });
      Object.assign(prev, sq);
    }
    for (const e of enemy) {
      const meta = {
        patrolI: 0,
        alerted: false,
        noAmmo: false,
        garrison: e.garrison,
        atTeam: e.atTeam,
        guard: e.guard,
        patrol: e.patrol,
        elevation: e.elevation,
        buildingId: e.buildingId,
      };
      const sp = enemySpawn.get(e.id) || { x: e.x, y: e.y, elevation: 'street', buildingId: null, patrolI: 0 };
      if (e.isTank && e.enemy) {
        Object.assign(
          e,
          makeTank({
            id: e.id,
            label: e.label,
            enemy: true,
            x: sp.x,
            y: sp.y,
            speed: e.speed,
            vision: e.vision,
            range: e.range,
            ammoMax: e.soldiers[0]?.ammoMax || 41,
            fireRate: e.fireRate,
            maxHp: e.id === 'e-tnk' ? 58 : 52,
            patrol: e.patrol,
            patrolI: 0,
          })
        );
        e.noAmmo = false;
        e.lowAmmo = false;
        continue;
      }
      const sq = makeSquad({
        id: e.id,
        label: e.label,
        count: e.count,
        x: sp.x,
        y: sp.y,
        speed: e.speed,
        vision: e.vision,
        range: e.range,
        ammoMax: e.soldiers[0]?.ammoMax || 145,
        fireRate: e.fireRate,
        enemy: true,
        guard: meta.guard,
        garrison: meta.garrison,
        atTeam: meta.atTeam,
        elevation: sp.elevation,
        buildingId: sp.buildingId,
      });
      Object.assign(e, sq);
      e.patrol = meta.patrol;
      e.patrolI = sp.patrolI;
      e.alerted = meta.alerted;
      e.noAmmo = meta.noAmmo;
    }
  }

  function snapshot() {
    return {
      elapsed,
      phase,
      endState,
      mode,
      trenchCharges,
      artyCd,
      airCd,
      supplyHold: supplyTrucksHold,
      supplyTrucksAlive: livingSupplyTrucks().length,
      commandsIssued,
      trucksAmbushed,
      hubHp: hub.hp,
      friendly: friendly.map((f) => ({
        id: f.id,
        alive: squadAlive(f),
        x: f.x,
        y: f.y,
        cover: f.cover,
        hullDown: !!f.hullDown,
        pinned: f.pinned,
        isTank: !!f.isTank,
        elevation: f.elevation,
        buildingId: f.buildingId,
      })),
      enemyTankAlive: squadAlive(enemy.find((e) => e.id === 'e-tnk') || {}),
      forwardDrop: { ...forwardDrop },
      enemyNoAmmo: enemy.filter((e) => e.noAmmo).map((e) => e.id),
      enemyAlive: enemyAliveCount(),
      enemySupplyCut: enemySupplyDeniedT > 0,
      trenches: trenches.length,
    };
  }

  return {
    map,
    hub,
    friendly,
    enemy,
    trenches,
    trucks,
    supplyTrucks,
    smokeClouds,
    reconDrones,
    get supplyRoute() {
      return supplyRoute;
    },
    get forwardDrop() {
      return forwardDrop;
    },
    artyPending,
    airRuns,
    ammoPulses,
    tracers,
    flashes,
    ghosts,
    lastKnown,
    explosions,
    strikes,
    enemyAirRuns,
    get enemySupplyDeniedT() {
      return enemySupplyDeniedT;
    },
    enemyAliveCount,
    pointInWoods,
    get timeScale() {
      return timeScale;
    },
    setTimeScale(v) {
      timeScale = Math.max(0.1, Math.min(50, v));
    },
    get mode() {
      return mode;
    },
    set mode(m) {
      mode = m;
    },
    get supplyTrucksHold() {
      return supplyTrucksHold;
    },
    set supplyTrucksHold(v) {
      supplyTrucksHold = v;
    },
    get artyCd() {
      return artyCd;
    },
    get airCd() {
      return airCd;
    },
    callArty,
    callAir,
    deploySmoke,
    callDrone,
    setSupplyRoute,
    setForwardDrop,
    setElevation,
    get smokeCd() {
      return smokeCd;
    },
    get droneCd() {
      return droneCd;
    },
    get muteAudio() {
      return muteAudio;
    },
    set muteAudio(v) {
      muteAudio = v;
    },
    tick,
    issueMove,
    addTrench,
    supplyTruckPos,
    snapCover,
    visibleEnemyToFriendly,
    hasLOS,
    pointInRect,
    distPointToRect,
    isEnemyTruckVisible,
    squadAlive,
    squadVision,
    livingSoldiers,
    livingFriendlyCount() {
      return friendly.filter(squadAlive).length;
    },
    snapshot,
    reset,
    get elapsed() {
      return elapsed;
    },
    get phase() {
      return phase;
    },
    get endState() {
      return endState;
    },
    get commandsIssued() {
      return commandsIssued;
    },
    get trenchCharges() {
      return trenchCharges;
    },
    truckPos,
    soldierOffsets,
    SOLDIER_SPREAD,
  };
}