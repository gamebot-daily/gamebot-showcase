import * as THREE from 'three';
import { COLORS, GAME_CONFIG } from '../config/constants.js';
import { segmentIntersect, polygonArea, distPointToSegment } from './Collision.js';

const ELEMENT_HEX = {
  normal: COLORS.cyan,
  cryo: COLORS.ice,
  volt: COLORS.gold,
  echo: COLORS.violet
};

/**
 * Manages 3D Plasma Wire segments (both Player & Time-Echo), elemental infusion,
 * geometric self-intersection polygon detection, Manual Web-Weave, and snap flashes.
 */
export class WireSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.segments = []; // { ax, az, bx, bz, element, owner, mesh, age }
    this.anchors = [];  // { x, z, mesh }
    this.pendingPolygons = []; // stored when Manual Web-Weave is ON
    this.flashMeshes = [];
    this.manualMode = false;
    this.lastAnchor = null;
  }

  clear() {
    for (const s of this.segments) {
      this.group.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    for (const a of this.anchors) {
      this.group.remove(a.mesh);
      a.mesh.geometry.dispose();
      a.mesh.material.dispose();
    }
    for (const f of this.flashMeshes) {
      this.group.remove(f.mesh);
      f.mesh.geometry.dispose();
      f.mesh.material.dispose();
    }
    this.segments = [];
    this.anchors = [];
    this.pendingPolygons = [];
    this.flashMeshes = [];
    this.lastAnchor = null;
  }

  toggleManualMode() {
    this.manualMode = !this.manualMode;
    return this.manualMode;
  }

  _addAnchorPylon(x, z, color) {
    const geo = new THREE.CylinderGeometry(0.14, 0.22, 1.3, 6);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.8
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.65, z);
    this.group.add(mesh);
    this.anchors.push({ x, z, mesh });
  }

  _createWireMesh(ax, az, bx, bz, element) {
    const color = ELEMENT_HEX[element] || COLORS.cyan;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.max(0.05, Math.hypot(dx, dz));
    const geo = new THREE.CylinderGeometry(0.085, 0.085, len, 6);
    geo.rotateX(Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((ax + bx) * 0.5, 0.85, (az + bz) * 0.5);
    mesh.rotation.y = Math.atan2(dx, dz);
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Add a wire segment from (ax, az) to (bx, bz).
   * Returns an array of newly closed polygons: [{ poly, element, isCoopEcho }]
   */
  addSegment(ax, az, bx, bz, element = 'normal', owner = 'player') {
    if (Math.hypot(bx - ax, bz - az) < 0.6) return [];

    const color = ELEMENT_HEX[element] || COLORS.cyan;
    const mesh = this._createWireMesh(ax, az, bx, bz, element);
    this._addAnchorPylon(bx, bz, color);

    const newSeg = { ax, az, bx, bz, element, owner, mesh, age: 0 };

    // Check intersections against all non-adjacent existing segments
    const closed = [];
    for (let i = 0; i < this.segments.length; i++) {
      const old = this.segments[i];
      // Skip immediately connected segment from same owner
      const sharesEndpoint =
        Math.hypot(old.bx - ax, old.bz - az) < 0.25 ||
        Math.hypot(old.ax - ax, old.az - az) < 0.25;
      if (sharesEndpoint) continue;

      const hit = segmentIntersect(ax, az, bx, bz, old.ax, old.az, old.bx, old.bz);
      if (hit) {
        // Build closed polygon loop from old segment i through latest segment
        const poly = [{ x: hit.x, z: hit.z }];
        let dominantEl = element !== 'normal' ? element : old.element;
        let hasPlayer = owner === 'player' || old.owner === 'player';
        let hasEcho = owner === 'echo' || old.owner === 'echo';

        for (let k = i; k < this.segments.length; k++) {
          const seg = this.segments[k];
          poly.push({ x: seg.bx, z: seg.bz });
          if (seg.element === 'cryo' || seg.element === 'volt') dominantEl = seg.element;
          if (seg.owner === 'player') hasPlayer = true;
          if (seg.owner === 'echo') hasEcho = true;
        }
        poly.push({ x: ax, z: az });

        const area = polygonArea(poly);
        if (poly.length >= 3 && area > 2.2) {
          closed.push({
            poly,
            element: dominantEl,
            isCoopEcho: hasPlayer && hasEcho,
            area
          });
        }
      }
    }

    this.segments.push(newSeg);
    if (owner === 'player') {
      this.lastAnchor = { x: bx, z: bz };
    }

    // Trim oldest wires if over cap
    const maxSegs = this.manualMode ? GAME_CONFIG.wireMaxAnchors * 2 : GAME_CONFIG.wireMaxAnchors;
    while (this.segments.length > maxSegs) {
      const old = this.segments.shift();
      this.group.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
    while (this.anchors.length > maxSegs + 2) {
      const a = this.anchors.shift();
      this.group.remove(a.mesh);
      a.mesh.geometry.dispose();
      a.mesh.material.dispose();
    }

    if (closed.length > 0 && this.manualMode) {
      for (const c of closed) {
        this.pendingPolygons.push(c);
        this.spawnPolygonFlash(c.poly, c.isCoopEcho ? COLORS.violet : (ELEMENT_HEX[c.element] || COLORS.magenta), 0.26, true);
      }
      return [];
    }

    return closed;
  }

  detonateManualWeb() {
    const out = [...this.pendingPolygons];
    this.pendingPolygons = [];
    // Clear persistent preview flashes
    this.flashMeshes = this.flashMeshes.filter((f) => {
      if (f.persistent) {
        this.group.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        return false;
      }
      return true;
    });
    if (out.length > 0) {
      this.clearSegmentsOnly();
    }
    return out;
  }

  clearSegmentsOnly() {
    for (const s of this.segments) {
      this.group.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    for (const a of this.anchors) {
      this.group.remove(a.mesh);
      a.mesh.geometry.dispose();
      a.mesh.material.dispose();
    }
    this.segments = [];
    this.anchors = [];
    this.lastAnchor = null;
  }

  severNearest(x, z, radius = 1.6) {
    let bestIdx = -1;
    let bestD = radius;
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      const d = distPointToSegment(x, z, s.ax, s.az, s.bx, s.bz);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const [removed] = this.segments.splice(bestIdx, 1);
      this.group.remove(removed.mesh);
      removed.mesh.geometry.dispose();
      removed.mesh.material.dispose();
      return true;
    }
    return false;
  }

  /**
   * Check if an enemy touches a Volt-charged wire segment.
   */
  getVoltTouch(x, z, radius = 1.2) {
    for (const s of this.segments) {
      if (s.element !== 'volt') continue;
      if (distPointToSegment(x, z, s.ax, s.az, s.bx, s.bz) <= radius) {
        return s;
      }
    }
    return null;
  }

  /**
   * Spawn a translucent 3D glowing polygon plane for Vector Snap impact!
   */
  spawnPolygonFlash(poly, color = COLORS.magenta, opacity = 0.72, persistent = false) {
    if (poly.length < 3) return;
    const shape = new THREE.Shape();
    shape.moveTo(poly[0].x, -poly[0].z);
    for (let i = 1; i < poly.length; i++) {
      shape.lineTo(poly[i].x, -poly[i].z);
    }
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.16;
    this.group.add(mesh);
    const snapDuration = persistent ? 0.48 : 0.4;
    this.flashMeshes.push({ mesh, life: snapDuration, maxLife: snapDuration, persistent });
  }

  update(dt) {
    for (const s of this.segments) {
      s.age += dt;
      const pulse = 0.78 + Math.sin(s.age * 10) * 0.18;
      s.mesh.material.opacity = pulse;
    }

    for (let i = this.flashMeshes.length - 1; i >= 0; i--) {
      const f = this.flashMeshes[i];
      if (f.persistent) {
        f.mesh.material.opacity = 0.22 + Math.sin(performance.now() * 0.008) * 0.08;
        continue;
      }
      f.life -= dt;
      if (f.life <= 0) {
        this.group.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        this.flashMeshes.splice(i, 1);
      } else {
        const k = f.life / f.maxLife;
        f.mesh.material.opacity = k * 0.82;
        f.mesh.position.y = 0.16;
      }
    }
  }
}
