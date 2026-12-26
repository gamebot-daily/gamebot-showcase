import { buildingAt, buildingCenter, nearestStreetPoint, WORLD } from './urban-map.js';

const ARRIVE = 2.8;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function segHitsAnyBuilding(map, x0, y0, x1, y1, ignoreIds = []) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  for (const b of map.buildings) {
    if (b.rubble || ignoreIds.includes(b.id)) continue;
    if (maxX >= b.x && minX <= b.x + b.w && maxY >= b.y && minY <= b.y + b.h) return true;
  }
  return false;
}

export function nearestDoor(building, x, y) {
  let best = building.doors[0];
  let bestD = Infinity;
  for (const d of building.doors) {
    const dd = dist(x, y, d.threshold.x, d.threshold.y);
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

export function clampInsideBuilding(b, x, y) {
  const pad = 14;
  return {
    x: clamp(x, b.x + pad, b.x + b.w - pad),
    y: clamp(y, b.y + pad, b.y + b.h - pad),
  };
}

export function clampToRoof(b, x, y) {
  const pad = 16;
  return {
    x: clamp(x, b.x + pad, b.x + b.w - pad),
    y: clamp(y, b.y + pad, b.y + b.h - pad),
  };
}

function wp(x, y, kind = 'move', extra = {}) {
  return { x, y, kind, ...extra };
}

function appendStreetLeg(map, out, x0, y0, x1, y1, ignoreIds) {
  if (!segHitsAnyBuilding(map, x0, y0, x1, y1, ignoreIds)) {
    out.push(wp(x1, y1));
    return;
  }
  const mid = nearestStreetPoint(map, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
  if (!segHitsAnyBuilding(map, x0, y0, mid.x, mid.y, ignoreIds)) {
    out.push(wp(mid.x, mid.y));
    if (!segHitsAnyBuilding(map, mid.x, mid.y, x1, y1, ignoreIds)) {
      out.push(wp(x1, y1));
      return;
    }
  }
  out.push(wp(x1, y1));
}

function appendEnterBuilding(out, building, door, destX, destY) {
  out.push(wp(door.inside.x, door.inside.y, 'door-inside', { buildingId: building.id }));
  const inside = clampInsideBuilding(building, destX, destY);
  out.push(wp(inside.x, inside.y, 'enter-indoors', { buildingId: building.id }));
}

function buildingById(map, id) {
  return map.buildings.find((b) => b.id === id);
}

/**
 * Plan infantry move. Returns { waypoints, finalElevation, finalBuildingId, finalX, finalY }.
 */
export function planInfantryMove(map, sq, tx, ty) {
  tx = clamp(tx, 20, WORLD.w - 20);
  ty = clamp(ty, 20, WORLD.h - 20);
  const targetB = buildingAt(map, tx, ty);
  const targetInside = targetB && !targetB.rubble;
  const startB = sq.buildingId ? buildingById(map, sq.buildingId) : null;
  const waypoints = [];

  let finalElevation = 'street';
  let finalBuildingId = null;
  let finalX = tx;
  let finalY = ty;

  if (sq.elevation === 'rooftop' && startB?.hasRoof) {
    const stairs = startB.stairs;
    const onRoof = clampToRoof(startB, tx, ty);
    if (targetInside && targetB.id === startB.id) {
      waypoints.push(wp(onRoof.x, onRoof.y));
      return {
        waypoints,
        finalElevation: 'rooftop',
        finalBuildingId: startB.id,
        finalX: onRoof.x,
        finalY: onRoof.y,
      };
    }
    const exitDoor = nearestDoor(startB, tx, ty);
    const stairRoof = { x: stairs.x, y: startB.y + 22 };
    waypoints.push(wp(stairRoof.x, stairRoof.y));
    waypoints.push(wp(stairs.x, stairs.y, 'stairs-down', { buildingId: startB.id }));
    waypoints.push(wp(exitDoor.inside.x, exitDoor.inside.y, 'door-inside', { buildingId: startB.id }));
    waypoints.push(wp(exitDoor.outside.x, exitDoor.outside.y, 'exit-street', { buildingId: startB.id }));
    if (targetInside) {
      const tDoor = nearestDoor(targetB, exitDoor.outside.x, exitDoor.outside.y);
      appendStreetLeg(
        map,
        waypoints,
        exitDoor.outside.x,
        exitDoor.outside.y,
        tDoor.outside.x,
        tDoor.outside.y,
        [startB.id]
      );
      const last = waypoints[waypoints.length - 1];
      if (last && dist(last.x, last.y, tDoor.outside.x, tDoor.outside.y) > 2) {
        waypoints.push(wp(tDoor.outside.x, tDoor.outside.y, 'door-outside', { buildingId: targetB.id }));
      } else if (last) {
        last.kind = 'door-outside';
        last.buildingId = targetB.id;
      }
      appendEnterBuilding(waypoints, targetB, tDoor, tx, ty);
      finalElevation = 'indoors';
      finalBuildingId = targetB.id;
      const inside = clampInsideBuilding(targetB, tx, ty);
      finalX = inside.x;
      finalY = inside.y;
    } else {
      appendStreetLeg(map, waypoints, exitDoor.outside.x, exitDoor.outside.y, tx, ty, [startB.id]);
      finalElevation = 'street';
      finalBuildingId = null;
      const snap = nearestStreetPoint(map, tx, ty);
      finalX = snap.x;
      finalY = snap.y;
    }
    return { waypoints, finalElevation, finalBuildingId, finalX, finalY };
  }

  if (sq.elevation === 'indoors' && startB) {
    if (targetInside && targetB.id === startB.id) {
      const inside = clampInsideBuilding(startB, tx, ty);
      waypoints.push(wp(inside.x, inside.y, 'enter-indoors', { buildingId: startB.id }));
      return {
        waypoints,
        finalElevation: 'indoors',
        finalBuildingId: startB.id,
        finalX: inside.x,
        finalY: inside.y,
      };
    }
    const exitDoor = nearestDoor(startB, tx, ty);
    waypoints.push(wp(exitDoor.inside.x, exitDoor.inside.y, 'door-inside', { buildingId: startB.id }));
    waypoints.push(wp(exitDoor.outside.x, exitDoor.outside.y, 'exit-street', { buildingId: startB.id }));
    const door = exitDoor;
    if (targetInside && targetB.id !== startB.id) {
      const tDoor = nearestDoor(targetB, door.outside.x, door.outside.y);
      appendStreetLeg(map, waypoints, door.outside.x, door.outside.y, tDoor.outside.x, tDoor.outside.y, [
        startB.id,
      ]);
      const last = waypoints[waypoints.length - 1];
      if (last && dist(last.x, last.y, tDoor.outside.x, tDoor.outside.y) > 2) {
        waypoints.push(wp(tDoor.outside.x, tDoor.outside.y, 'door-outside', { buildingId: targetB.id }));
      } else if (last) {
        last.kind = 'door-outside';
        last.buildingId = targetB.id;
      }
      appendEnterBuilding(waypoints, targetB, tDoor, tx, ty);
      finalElevation = 'indoors';
      finalBuildingId = targetB.id;
      const inside = clampInsideBuilding(targetB, tx, ty);
      finalX = inside.x;
      finalY = inside.y;
    } else {
      appendStreetLeg(map, waypoints, door.outside.x, door.outside.y, tx, ty, [startB.id]);
      finalElevation = 'street';
      finalBuildingId = null;
      const st = nearestStreetPoint(map, tx, ty);
      finalX = st.x;
      finalY = st.y;
    }
    return { waypoints, finalElevation, finalBuildingId, finalX, finalY };
  }

  const sx = sq.x;
  const sy = sq.y;
  if (targetInside) {
    const door = nearestDoor(targetB, sx, sy);
    appendStreetLeg(map, waypoints, sx, sy, door.outside.x, door.outside.y, []);
    const last = waypoints[waypoints.length - 1];
    if (last && dist(last.x, last.y, door.outside.x, door.outside.y) > 2) {
      waypoints.push(wp(door.outside.x, door.outside.y, 'door-outside', { buildingId: targetB.id }));
    } else if (last) {
      last.kind = 'door-outside';
      last.buildingId = targetB.id;
    }
    appendEnterBuilding(waypoints, targetB, door, tx, ty);
    finalElevation = 'indoors';
    finalBuildingId = targetB.id;
    const inside = clampInsideBuilding(targetB, tx, ty);
    finalX = inside.x;
    finalY = inside.y;
  } else {
    appendStreetLeg(map, waypoints, sx, sy, tx, ty, []);
    finalElevation = 'street';
    finalBuildingId = null;
    const st = nearestStreetPoint(map, tx, ty);
    finalX = st.x;
    finalY = st.y;
  }

  return { waypoints, finalElevation, finalBuildingId, finalX, finalY };
}

export function planAscendToRoof(map, sq) {
  const b = buildingById(map, sq.buildingId);
  if (!b || !b.hasRoof || b.rubble || sq.elevation !== 'indoors') return null;
  return {
    waypoints: [
      wp(b.stairs.x, b.stairs.y),
      wp(b.stairs.x, b.stairs.y, 'stairs-up', { buildingId: b.id }),
    ],
    finalElevation: 'rooftop',
    finalBuildingId: b.id,
    finalX: b.stairs.x,
    finalY: b.y + 24,
  };
}

export function planDescendToGround(map, sq) {
  const b = buildingById(map, sq.buildingId);
  if (!b || b.rubble || sq.elevation !== 'rooftop' || !b.hasRoof) return null;
  const stairRoof = { x: b.stairs.x, y: b.y + 22 };
  return {
    waypoints: [
      wp(stairRoof.x, stairRoof.y),
      wp(b.stairs.x, b.stairs.y, 'stairs-down', { buildingId: b.id }),
    ],
    finalElevation: 'indoors',
    finalBuildingId: b.id,
    finalX: b.stairs.x,
    finalY: b.stairs.y,
  };
}

export { ARRIVE as WAYPOINT_ARRIVE };