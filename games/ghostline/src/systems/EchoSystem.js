import * as THREE from 'three';
import { COLORS, GAME_CONFIG } from '../config/constants.js';
import { createEchoMesh } from '../entities/MeshFactory.js';

/**
 * NEW FLAGSHIP MECHANIC: TIME-ECHO & PHASE-SWAP
 * - Records the player's recent dash segments in a temporal ring buffer.
 * - Press [R] to deploy a holographic violet Echo Clone that replays your path,
 *   slashes hostiles, and anchors live Plasma Wire segments that bridge with
 *   player wires for CO-OP ECHO SNAPS!
 * - Press [R] again while the clone is active to PHASE-SWAP positions instantly.
 */
export class EchoSystem {
  constructor(scene) {
    this.scene = scene;
    this.history = []; // [{ ax, az, bx, bz, element }]
    this.charge = 1.0; // 0..1
    this.active = null; // { mesh, ring, segments, segIdx, segT, x, z, life, maxLife, speedMult, hitEnemies: Set }
    this.swapped = false;
  }

  reset() {
    this.history = [];
    this.charge = 1.0;
    this.swapped = false;
    this._destroyActive();
  }

  _destroyActive() {
    if (!this.active) return;
    this.scene.remove(this.active.mesh);
    this.scene.remove(this.active.ring);
    this.active = null;
  }

  recordDash(ax, az, bx, bz, element, hasTwinMatrix) {
    const maxSegs = hasTwinMatrix ? 3 : GAME_CONFIG.echoMaxSegments;
    this.history.push({ ax, az, bx, bz, element });
    while (this.history.length > maxSegs) {
      this.history.shift();
    }
  }

  addCharge(amount) {
    this.charge = Math.min(1, this.charge + amount);
  }

  canDeploy() {
    return !this.active && this.charge >= 0.99 && this.history.length > 0;
  }

  canSwap() {
    return !!this.active && !this.swapped;
  }

  deploy(hasTwinMatrix) {
    if (!this.canDeploy()) return false;
    const segs = this.history.map((s) => ({ ...s }));
    const mesh = createEchoMesh();
    const start = segs[0];
    mesh.position.set(start.ax, 0, start.az);
    this.scene.add(mesh);

    const ringGeo = new THREE.RingGeometry(0.95, 1.25, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: COLORS.violet,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(start.ax, 0.14, start.az);
    this.scene.add(ring);

    this.charge = 0;
    this.swapped = false;
    this.active = {
      mesh,
      ring,
      segments: segs,
      segIdx: 0,
      segT: 0,
      x: start.ax,
      z: start.az,
      life: GAME_CONFIG.echoDuration,
      maxLife: GAME_CONFIG.echoDuration,
      speedMult: hasTwinMatrix ? 1.28 : 1.0,
      hitEnemies: new Set(),
      wiredSegments: new Set()
    };
    return true;
  }

  /**
   * Perform Phase-Swap: returns { fromX, fromZ, toX, toZ } for the engine to swap player position.
   */
  triggerPhaseSwap(playerX, playerZ) {
    if (!this.canSwap()) return null;
    const targetX = this.active.x;
    const targetZ = this.active.z;

    // Move echo clone to player's vacated position
    this.active.x = playerX;
    this.active.z = playerZ;
    this.active.mesh.position.set(playerX, 0, playerZ);
    this.active.ring.position.set(playerX, 0.14, playerZ);
    this.active.life = Math.min(this.active.life, 0.9);
    this.swapped = true;

    return { fromX: playerX, fromZ: playerZ, toX: targetX, toZ: targetZ };
  }

  update(dt, callbacks) {
    if (!this.active) {
      this.charge = Math.min(1, this.charge + dt / GAME_CONFIG.echoCooldown);
      return;
    }

    const e = this.active;
    e.life -= dt;
    e.ring.rotation.z += dt * 4;

    if (e.segIdx < e.segments.length && !this.swapped) {
      const seg = e.segments[e.segIdx];
      const segLen = Math.max(0.1, Math.hypot(seg.bx - seg.ax, seg.bz - seg.az));
      const speed = 34 * e.speedMult;
      e.segT += (speed * dt) / segLen;

      if (e.segT >= 1) {
        e.x = seg.bx;
        e.z = seg.bz;
        if (!e.wiredSegments.has(e.segIdx)) {
          e.wiredSegments.add(e.segIdx);
          if (callbacks.onSegmentComplete) {
            callbacks.onSegmentComplete(seg.ax, seg.az, seg.bx, seg.bz, seg.element === 'normal' ? 'echo' : seg.element);
          }
        }
        e.segIdx++;
        e.segT = 0;
        e.hitEnemies.clear();
      } else {
        e.x = seg.ax + (seg.bx - seg.ax) * e.segT;
        e.z = seg.az + (seg.bz - seg.az) * e.segT;
        e.mesh.rotation.y = Math.atan2(seg.bx - seg.ax, seg.bz - seg.az);
      }

      if (callbacks.onEchoMove) {
        callbacks.onEchoMove(e.x, e.z, e.hitEnemies);
      }
    }

    e.mesh.position.set(e.x, 0.05 + Math.sin(performance.now() * 0.014) * 0.1, e.z);
    e.ring.position.set(e.x, 0.14, e.z);

    const fade = Math.min(1, e.life * 2);
    e.ring.material.opacity = 0.85 * fade;

    if (e.life <= 0) {
      this._destroyActive();
    }
  }
}
