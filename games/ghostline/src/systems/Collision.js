export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

/**
 * Push a circle (x, z, r) out of an AABB { x, z, w, d }.
 * Returns { hit, nx, nz, x, z }
 */
export function resolveCircleAABB(x, z, r, box) {
  const halfW = box.w * 0.5;
  const halfD = box.d * 0.5;
  const minX = box.x - halfW;
  const maxX = box.x + halfW;
  const minZ = box.z - halfD;
  const maxZ = box.z + halfD;

  const closestX = clamp(x, minX, maxX);
  const closestZ = clamp(z, minZ, maxZ);
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= r * r) {
    return { hit: false, nx: 0, nz: 0, x, z };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    const nx = dx / dist;
    const nz = dz / dist;
    const pen = r - dist;
    return { hit: true, nx, nz, x: x + nx * pen, z: z + nz * pen };
  }

  // Center is inside box; push out along shallowest axis
  const penLeft = Math.abs(x - minX);
  const penRight = Math.abs(maxX - x);
  const penTop = Math.abs(z - minZ);
  const penBot = Math.abs(maxZ - z);
  const m = Math.min(penLeft, penRight, penTop, penBot);
  if (m === penLeft)  return { hit: true, nx: -1, nz: 0, x: minX - r, z };
  if (m === penRight) return { hit: true, nx: 1,  nz: 0, x: maxX + r, z };
  if (m === penTop)   return { hit: true, nx: 0,  nz: -1, x, z: minZ - r };
  return { hit: true, nx: 0, nz: 1, x, z: maxZ + r };
}

/**
 * Line segment intersection in XZ plane.
 * Returns { x, z, t, u } or null.
 */
export function segmentIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-6) return null;

  const qpX = cx - ax;
  const qpZ = cz - az;
  const t = (qpX * sZ - qpZ * sX) / denom;
  const u = (qpX * rZ - qpZ * rX) / denom;

  if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) {
    return { x: ax + t * rX, z: az + t * rZ, t, u };
  }
  return null;
}

/**
 * Ray-casting point-in-polygon test in XZ plane.
 */
export function pointInPolygon(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > pz !== zj > pz &&
      px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area) * 0.5;
}

export function distPointToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

/**
 * Raycast against an array of AABBs (solid walls / laser gates).
 * Returns closest hit { dist, x, z, nx, nz, box } or null.
 */
export function raycastAABBs(ox, oz, dx, dz, maxDist, boxes) {
  let best = null;
  for (const b of boxes) {
    const minX = b.x - b.w * 0.5;
    const maxX = b.x + b.w * 0.5;
    const minZ = b.z - b.d * 0.5;
    const maxZ = b.z + b.d * 0.5;

    let tmin = -Infinity;
    let tmax = Infinity;
    let nx = 0;
    let nz = 0;

    if (Math.abs(dx) > 1e-7) {
      let tx1 = (minX - ox) / dx;
      let tx2 = (maxX - ox) / dx;
      let signX = -1;
      if (tx1 > tx2) {
        const tmp = tx1; tx1 = tx2; tx2 = tmp; signX = 1;
      }
      if (tx1 > tmin) { tmin = tx1; nx = signX; nz = 0; }
      tmax = Math.min(tmax, tx2);
    } else if (ox < minX || ox > maxX) {
      continue;
    }

    if (Math.abs(dz) > 1e-7) {
      let tz1 = (minZ - oz) / dz;
      let tz2 = (maxZ - oz) / dz;
      let signZ = -1;
      if (tz1 > tz2) {
        const tmp = tz1; tz1 = tz2; tz2 = tmp; signZ = 1;
      }
      if (tz1 > tmin) { tmin = tz1; nx = 0; nz = signZ; }
      tmax = Math.min(tmax, tz2);
    } else if (oz < minZ || oz > maxZ) {
      continue;
    }

    if (tmax >= Math.max(0.001, tmin) && tmin > 0.001 && tmin <= maxDist) {
      if (!best || tmin < best.dist) {
        best = {
          dist: tmin,
          x: ox + dx * tmin,
          z: oz + dz * tmin,
          nx,
          nz,
          box: b
        };
      }
    }
  }
  return best;
}

export function hasLineOfSight(ax, az, bx, bz, solidBoxes) {
  const dx = bx - ax;
  const dz = bz - az;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return true;
  const hit = raycastAABBs(ax, az, dx / d, dz / d, d - 0.1, solidBoxes);
  return !hit;
}
