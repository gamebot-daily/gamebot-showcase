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

      this._project(e.x, 1.65, e.z, camera, rect, w, h, pipWrap);
      this._clampHudOverlap(pipWrap, w, h);
      pipWrap.style.opacity = '1';
    }

    for (const [id, el] of this._pipEls) {
      if (!seen.has(id)) {
        el.remove();
        this._pipEls.delete(id);
      }
    }
  }

  _clampHudOverlap(el, viewportW, viewportH) {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return;

    const margin = 6;
    const topBand = viewportH * 0.18;
    const rightBand = viewportW * 0.42;
    let left = parseFloat(el.style.left) || 0;
    let top = parseFloat(el.style.top) || 0;
    const halfW = box.width * 0.5;
    const halfH = box.height * 0.5;

    const minX = margin + halfW;
    const maxX = viewportW - rightBand - halfW;
    if (maxX > minX) {
      left = Math.min(Math.max(left, minX), maxX);
    }

    const minY = topBand + halfH;
    const maxY = viewportH * 0.72 - halfH;
    if (maxY > minY) {
      top = Math.min(Math.max(top, minY), maxY);
    }

    el.style.left = `${left}px`;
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