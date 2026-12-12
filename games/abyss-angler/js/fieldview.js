/* Currents, vents, chests, sonar ring, and legend markers. */

import * as THREE from 'three';
import { M2W } from './data.js?v=aa3-p5';
import { phase2 } from './future.js?v=aa3-p5';

function own(mesh) {
  mesh.userData.own = true;
  return mesh;
}

function disposeGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse(obj => {
      if (obj.geometry && obj.userData.own) obj.geometry.dispose();
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => { if (!m.userData.shared) m.dispose(); });
    });
  }
}

export function createFieldView(scene) {
  const root = new THREE.Group();
  root.name = 'phase2';
  scene.add(root);

  const currents = new THREE.Group();
  const vents = new THREE.Group();
  const chests = new THREE.Group();
  const marks = new THREE.Group();
  root.add(currents, vents, chests, marks);

  const sonar = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 48),
    new THREE.MeshBasicMaterial({
      color: 0xbff6ff, transparent: true, opacity: 0.75,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  sonar.visible = false;
  sonar.renderOrder = 6;
  root.add(sonar);

  const decoy = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0xffd76a, transparent: true, opacity: 0.22,
      depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  decoy.visible = false;
  root.add(decoy);

  const markGeo = new THREE.TorusGeometry(0.42, 0.035, 6, 20);
  const markMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.9, depthWrite: false });
  const markPool = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(markGeo, markMat);
    m.visible = false;
    m.renderOrder = 7;
    marks.add(m);
    markPool.push(m);
  }

  let stamp = -1;
  const flows = [];
  const plumes = [];
  const chestMeshes = new Map();

  function rebuild() {
    disposeGroup(currents);
    disposeGroup(vents);
    disposeGroup(chests);
    flows.length = 0;
    plumes.length = 0;
    chestMeshes.clear();

    for (const c of phase2.currents) {
      const x0 = c.xMin == null ? -2.6 : c.xMin;
      const x1 = c.xMax == null ? 2.6 : c.xMax;
      const w = Math.max(0.4, x1 - x0);
      const h = Math.max(0.35, (c.max - c.min) * M2W);
      const midY = -((c.min + c.max) / 2) * M2W;
      const cx = (x0 + x1) / 2;
      const mat = new THREE.MeshBasicMaterial({
        color: c.color || '#7fd4ff',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      const band = own(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat));
      band.position.set(cx, midY, -0.35);
      currents.add(band);

      const n = 42;
      const pos = new Float32Array(n * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: c.color || '#9aefff',
        size: 0.09,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      }));
      pts.frustumCulled = false;
      pts.userData.own = true;
      currents.add(pts);
      const seeds = [];
      for (let i = 0; i < n; i++) {
        seeds.push({
          u: Math.random(),
          v: Math.random(),
          z: (Math.random() - 0.5) * 0.35
        });
      }
      flows.push({ pos, geo, seeds, x0, x1, y0: midY - h / 2, y1: midY + h / 2, dir: (c.vx || 1) >= 0 ? 1 : -1 });
    }

    for (const v of phase2.vents) {
      const y0 = -v.max * M2W;
      const y1 = -v.min * M2W;
      const base = own(new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.22, 7),
        new THREE.MeshStandardMaterial({
          color: v.color || '#ff9a4a',
          emissive: v.color || '#ff9a4a',
          emissiveIntensity: 0.85,
          roughness: 0.45
        })
      ));
      base.position.set(v.x, y0 + 0.05, -0.15);
      vents.add(base);

      const n = 28;
      const pos = new Float32Array(n * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: v.color || '#ffb15a',
        size: 0.16,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      }));
      pts.frustumCulled = false;
      pts.userData.own = true;
      vents.add(pts);
      const seeds = [];
      for (let i = 0; i < n; i++) seeds.push({ u: Math.random(), r: 0.04 + Math.random() * 0.16, a: Math.random() * 6.28 });
      plumes.push({ pos, geo, seeds, x: v.x, y0, y1 });
    }

    for (const chest of phase2.chests) {
      const g = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({
        color: 0x8a5a22, roughness: 0.62, metalness: 0.15,
        emissive: 0x3a2208, emissiveIntensity: 0.45
      });
      const gold = new THREE.MeshStandardMaterial({
        color: 0xffd76a, emissive: 0xffc14a, emissiveIntensity: 0.9,
        metalness: 0.55, roughness: 0.32
      });
      const body = own(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.32), wood));
      g.add(body);
      const lip = own(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.34), gold));
      lip.position.y = 0.08;
      g.add(lip);
      const band = own(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.34), gold));
      g.add(band);
      const hinge = new THREE.Group();
      hinge.position.set(0, 0.13, -0.15);
      const lid = own(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.34), gold));
      lid.position.set(0, 0.03, 0.15);
      hinge.add(lid);
      g.add(hinge);
      const glow = own(new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 10, 8),
        new THREE.MeshBasicMaterial({
          color: 0xffd76a, transparent: true, opacity: 0.22,
          depthWrite: false, blending: THREE.AdditiveBlending
        })
      ));
      g.add(glow);
      g.position.set(chest.x, -chest.depth * M2W, 0.05);
      g.userData.hinge = hinge;
      g.userData.glow = glow;
      g.userData.id = chest.id;
      chests.add(g);
      chestMeshes.set(chest.id, g);
    }
  }

  function sync(sim, time) {
    if (stamp !== sim.worldGen) {
      stamp = sim.worldGen;
      rebuild();
    }
    const playing = sim.mode === 'descent' || sim.mode === 'ascent' || sim.mode === 'tension' || sim.mode === 'drop' || sim.mode === 'dive' || sim.mode === 'rise';
    root.visible = playing || sim.mode === 'toss';

    for (const f of flows) {
      const span = Math.max(0.2, f.x1 - f.x0);
      for (let i = 0; i < f.seeds.length; i++) {
        const s = f.seeds[i];
        s.u += (sim.paused ? 0 : 0.22) * 0.016;
        if (s.u > 1) s.u -= 1;
        const x = f.dir > 0 ? f.x0 + s.u * span : f.x1 - s.u * span;
        f.pos[i * 3] = x;
        f.pos[i * 3 + 1] = f.y0 + s.v * (f.y1 - f.y0);
        f.pos[i * 3 + 2] = s.z;
      }
      f.geo.attributes.position.needsUpdate = true;
    }

    for (const p of plumes) {
      const h = Math.max(0.2, p.y1 - p.y0);
      for (let i = 0; i < p.seeds.length; i++) {
        const s = p.seeds[i];
        s.u += (sim.paused ? 0 : 0.35) * 0.016;
        if (s.u > 1) s.u -= 1;
        const bob = Math.sin(time * 2 + s.a) * s.r;
        p.pos[i * 3] = p.x + Math.cos(s.a + time) * s.r + bob * 0.2;
        p.pos[i * 3 + 1] = p.y0 + s.u * h;
        p.pos[i * 3 + 2] = Math.sin(s.a) * s.r;
      }
      p.geo.attributes.position.needsUpdate = true;
    }

    for (const chest of phase2.chests) {
      const g = chestMeshes.get(chest.id);
      if (!g) continue;
      const near = Math.abs(chest.depth - sim.hook.depth) < 150;
      g.visible = near;
      if (!near) continue;
      const open = chest.opened ? -1.35 : (chest.ping > 0 ? -0.25 : 0);
      const hinge = g.userData.hinge;
      hinge.rotation.x += (open - hinge.rotation.x) * 0.18;
      const pulse = 1 + Math.sin(time * 4 + chest.depth) * 0.08 + (chest.ping > 0 ? 0.25 : 0);
      g.userData.glow.scale.setScalar(pulse);
      g.userData.glow.material.opacity = chest.opened ? 0.05 : 0.22;
    }

    if (sim.sonar && sim.sonar.life > 0) {
      sonar.visible = true;
      sonar.position.set(sim.sonar.x, -sim.sonar.depth * M2W, 0.1);
      sonar.scale.setScalar(Math.max(0.15, sim.sonar.r));
      const k = sim.sonar.maxLife ? sim.sonar.life / sim.sonar.maxLife : 0;
      sonar.material.opacity = Math.max(0, Math.min(0.85, k));
    } else sonar.visible = false;

    if (sim.decoyT > 0 && sim.mode === 'ascent') {
      decoy.visible = true;
      decoy.position.set(sim.hook.x, -sim.hook.depth * M2W, 0.1);
      const s = 0.45 + Math.sin(time * 8) * 0.08 + Math.min(1.2, sim.decoyT);
      decoy.scale.setScalar(s);
    } else decoy.visible = false;

    let mi = 0;
    const cam = sim.hook.depth;
    for (const f of sim.fish) {
      if (mi >= markPool.length) break;
      const show = (f.sp.leg && !f.dead && !f.caught && !f.gone && Math.abs(f.depth - cam) < 80)
        || (f.ping > 0 && !f.dead);
      if (!show) continue;
      const m = markPool[mi++];
      m.visible = true;
      m.position.set(f.x, -f.depth * M2W, 0.2);
      const s = f.sp.leg ? 1.15 : 0.72;
      m.scale.setScalar(s * (1 + Math.sin(time * 6 + f.phase) * 0.06));
      m.material = markMat;
    }
    for (const c of phase2.chests) {
      if (mi >= markPool.length) break;
      if (!(c.ping > 0) || c.opened) continue;
      const m = markPool[mi++];
      m.visible = true;
      m.position.set(c.x, -c.depth * M2W, 0.25);
      m.scale.setScalar(0.85);
    }
    for (; mi < markPool.length; mi++) markPool[mi].visible = false;
  }

  return { sync };
}
