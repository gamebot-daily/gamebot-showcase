import * as THREE from 'three';

const CAUSE_CLASS = {
  SLASH: 'fx-cause-slash',
  'WIRE SNAP': 'fx-cause-wire',
  PARRY: 'fx-cause-parry',
  BARREL: 'fx-cause-barrel',
  TURRET: 'fx-cause-turret',
  EMP: 'fx-cause-emp',
  'ARMOR -1': 'fx-cause-armor'
};

/**
 * DOM overlay: HP pips + floating combat cause tags projected from world space.
 */
export class WorldFxLayer {
  constructor() {
    let root = document.getElementById('world-fx-layer');
    if (!root) {
      root = document.createElement('div');
      root.id = 'world-fx-layer';
      document.getElementById('game-root').appendChild(root);
    }
    this.root = root;
    this.causeTags = [];
    this._pipEls = new Map();
    this._vec = new THREE.Vector3();
    this._pipAnchor = new THREE.Vector3();
    this._headWorld = new THREE.Vector3();
    this._bbox = new THREE.Box3();
  }

  /** World-space anchor for multi-HP pips (mesh bounds at 82% height, same basis as 821d000). */
  _enemyPipAnchor(enemy) {
    const out = this._pipAnchor;
    out.set(enemy.x, 1.65, enemy.z);
    const mesh = enemy.mesh;
    if (!mesh) return out;
    mesh.position.set(enemy.x, enemy.y ?? 0, enemy.z);
    mesh.updateMatrixWorld(true);
    mesh.traverse((o) => {
      if (o.isSkinnedMesh) o.computeBoundingBox();
    });
    this._bbox.setFromObject(mesh);
    if (this._bbox.isEmpty()) return out;
    const h = this._bbox.max.y - this._bbox.min.y;
    out.x = (this._bbox.min.x + this._bbox.max.x) * 0.5;
    out.y = this._bbox.min.y + h * 0.82;
    out.z = (this._bbox.min.z + this._bbox.max.z) * 0.5;
    let head = null;
    mesh.traverse((o) => {
      if (!o.isBone) return;
      if (/^head$/i.test(o.name) || /:head$/i.test(o.name)) head = o;
    });
    if (head) {
      head.getWorldPosition(this._headWorld);
      const dx = this._headWorld.x - out.x;
      const dz = this._headWorld.z - out.z;
      if (dx * dx + dz * dz < 1.44) {
        out.x = this._headWorld.x;
        out.z = this._headWorld.z;
      }
    }
    return out;
  }

  spawnCauseTag(worldX, worldY, worldZ, label) {
    const el = document.createElement('div');
    el.className = `world-cause-tag ${CAUSE_CLASS[label] || 'fx-cause-slash'}`;
    el.textContent = label;
    this.root.appendChild(el);
    this.causeTags.push({
      el,
      x: worldX,
      y: worldY,
      z: worldZ,
      life: 0.85,
      maxLife: 0.85,
      vy: -28
    });
  }

  update(dt, camera, canvas, enemies) {
    camera.updateMatrixWorld(true);
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    for (let i = this.causeTags.length - 1; i >= 0; i--) {
      const t = this.causeTags[i];
      t.life -= dt;
      t.y += (t.vy * dt) / 42;
      if (t.life <= 0) {
        t.el.remove();
        this.causeTags.splice(i, 1);
        continue;
      }
      this._project(t.x, t.y, t.z, camera, rect, w, h, t.el);
      const k = t.life / t.maxLife;
      t.el.style.opacity = String(Math.min(1, 0.35 + k * 0.95));
      t.el.style.transform = `translate(-50%, -50%) scale(${0.88 + k * 0.18})`;
    }

    const livingMulti = enemies.filter(
      (e) => e.alive && !e.falling && e.maxHp > 1 && e.type !== 'boss_archon',
    );
    const seen = new Set();

    for (const e of livingMulti) {
      seen.add(e.id);
      let pipWrap = this._pipEls.get(e.id);
      if (!pipWrap) {
        pipWrap = document.createElement('div');
        pipWrap.className = 'world-hp-pips';
        pipWrap.dataset.enemyId = String(e.id);
        pipWrap.dataset.enemyType = e.type || '';
        for (let p = 0; p < e.maxHp; p++) {
          const sq = document.createElement('span');
          sq.className = 'world-hp-pip';
          pipWrap.appendChild(sq);
        }
        this.root.appendChild(pipWrap);
        this._pipEls.set(e.id, pipWrap);
      }

      const pips = pipWrap.querySelectorAll('.world-hp-pip');
      for (let i = 0; i < pips.length; i++) {
        const lit = i < e.hp;
        pips[i].classList.toggle('lit', lit);
        pips[i].classList.toggle('empty', !lit);
      }

      const anchor = this._enemyPipAnchor(e);
      this._project(anchor.x, anchor.y, anchor.z, camera, rect, w, h, pipWrap);
      this._nudgePipFromCameraCluster(pipWrap);
      pipWrap.style.opacity = '1';
    }

    for (const [id, el] of this._pipEls) {
      if (!seen.has(id)) {
        el.remove();
        this._pipEls.delete(id);
      }
    }
  }

  /** Nudge projected HP pips off the camera/sound cluster only (no global band clamp). */
  _nudgePipFromCameraCluster(el) {
    const cam = document.getElementById('btn-cam-mode');
    if (!cam) return;
    let zone = cam.getBoundingClientRect();
    const audio = document.getElementById('btn-audio');
    if (audio) {
      const ar = audio.getBoundingClientRect();
      zone = {
        left: Math.min(zone.left, ar.left),
        top: Math.min(zone.top, ar.top),
        right: Math.max(zone.right, ar.right),
        bottom: Math.max(zone.bottom, ar.bottom)
      };
    }
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const hit = !(box.right <= zone.left || box.left >= zone.right || box.bottom <= zone.top || box.top >= zone.bottom);
    if (!hit) return;
    let top = parseFloat(el.style.top) || box.top + box.height * 0.5;
    top = zone.bottom + box.height * 0.5 + 8;
    el.style.top = `${top}px`;
  }

  _project(wx, wy, wz, camera, rect, w, h, el) {
    this._vec.set(wx, wy, wz);
    this._vec.project(camera);
    const v = this._vec;
    if (v.z > 1) {
      el.style.visibility = 'hidden';
      return;
    }
    el.style.visibility = 'visible';
    const px = rect.left + (v.x * 0.5 + 0.5) * w;
    const py = rect.top + (-v.y * 0.5 + 0.5) * h;
    el.style.left = `${px}px`;
    el.style.top = `${py}px`;
  }

  clear() {
    for (const t of this.causeTags) t.el.remove();
    this.causeTags = [];
    for (const el of this._pipEls.values()) el.remove();
    this._pipEls.clear();
  }
}