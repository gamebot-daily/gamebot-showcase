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
    this._bbox = new THREE.Box3();
  }

  /**
   * Same mesh-bounds anchor as 821d000 (that build kept pips on the armored),
   * lifted to the top of the posed helmet so the squares sit just above the head.
   */
  _enemyPipAnchor(enemy) {
    const out = this._pipAnchor;
    out.set(enemy.x, 2.4, enemy.z);
    const mesh = enemy.mesh;
    if (!mesh) return out;
    mesh.updateMatrixWorld(true);
    this._bbox.makeEmpty();
    mesh.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const n = o.name || '';
      if (
        n === 'enemyRing' ||
        n === 'iceBlock' ||
        n === 'frontShield' ||
        n === 'muzzleCharge' ||
        n === 'contactShadow' ||
        n === 'playerHalo' ||
        n === 'bossGlow' ||
        n === 'echoGlow'
      ) {
        return;
      }
      if (o.isSkinnedMesh) {
        o.skeleton?.update();
        o.computeBoundingBox();
        if (o.boundingBox && !o.boundingBox.isEmpty()) {
          this._bbox.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
        }
        return;
      }
      this._bbox.expandByObject(o);
    });
    if (this._bbox.isEmpty()) this._bbox.setFromObject(mesh);
    if (this._bbox.isEmpty()) return out;
    // Keep the pip column on the unit origin so a wide crawler stays centered.
    out.x = enemy.x;
    out.z = enemy.z;
    out.y = this._bbox.max.y + 0.12;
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
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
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
