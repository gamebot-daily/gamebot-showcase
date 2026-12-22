import * as THREE from 'three';
import { COLORS } from '../config/constants.js';

export function createSetDressing(kind, accent, accent2) {
  const g = new THREE.Group();
  const neon = (hex, intensity = 1.4) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.25,
      metalness: 0.55
    });
  const hull = new THREE.MeshStandardMaterial({ color: 0x1a2234, roughness: 0.45, metalness: 0.72 });

  if (kind === 'beacon') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 8), hull);
    pole.position.y = 1.6;
    g.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), neon(accent));
    lamp.position.y = 3.35;
    g.add(lamp);
  } else if (kind === 'antenna') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 4.2, 6), hull);
    mast.position.y = 2.1;
    g.add(mast);
    const dish = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 16), neon(accent2, 1.1));
    dish.rotation.x = Math.PI * 0.35;
    dish.position.y = 3.8;
    g.add(dish);
  } else if (kind === 'cryo_pillar') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 2.6, 10), neon(COLORS.ice, 1.2));
    cyl.position.y = 1.3;
    g.add(cyl);
  } else if (kind === 'holo_arch') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 8, 24, Math.PI), neon(accent));
    arch.rotation.z = Math.PI;
    arch.position.y = 1.5;
    g.add(arch);
  } else if (kind === 'server_rack') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.65), hull);
    rack.position.y = 1.2;
    g.add(rack);
    for (let i = 0; i < 4; i++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.08), neon(i % 2 ? accent : accent2, 2));
      led.position.set(0, 0.55 + i * 0.45, 0.34);
      g.add(led);
    }
  } else if (kind === 'sign_stack') {
    for (let i = 0; i < 3; i++) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 0.12), neon(i === 1 ? accent : accent2, 1.35));
      sign.position.set(0, 1.2 + i * 0.55, 0);
      sign.rotation.y = (i - 1) * 0.12;
      g.add(sign);
    }
  } else if (kind === 'vault_column') {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 3.0, 10), hull);
    col.position.y = 1.5;
    g.add(col);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 6, 20), neon(accent));
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 2.4;
    g.add(band);
  } else if (kind === 'warning_stanchion') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 8), hull);
    post.position.y = 0.8;
    g.add(post);
    const blink = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.35), neon(COLORS.magenta, 2));
    blink.position.y = 1.55;
    g.add(blink);
  } else if (kind === 'scanner_gate') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8, 0.22), hull);
    frameL.position.set(-1.1, 1.4, 0);
    const frameR = frameL.clone();
    frameR.position.x = 1.1;
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.65 })
    );
    beam.position.y = 1.65;
    g.add(frameL, frameR, beam);
  }

  return g;
}

export function spawnSectorDressings(levelGroup, sectorData, theme) {
  const group = new THREE.Group();
  const hw = sectorData.width * 0.5;
  const hd = sectorData.depth * 0.5;
  for (const d of theme.dress || []) {
    const mesh = createSetDressing(d.kind, theme.accent, theme.accent2);
    mesh.position.set(d.x * hw, 0, d.z * hd);
    group.add(mesh);
  }

  // Floor accent hash marks along arena edges
  const stripeMat = new THREE.MeshBasicMaterial({
    color: theme.accent,
    transparent: true,
    opacity: 0.22
  });
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(sectorData.width * 0.92, 0.04, 0.35), stripeMat);
    stripe.position.set(0, 0.1, (i / 4) * hd * 0.85);
    group.add(stripe);
  }

  levelGroup.add(group);
  return group;
}