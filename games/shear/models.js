import * as THREE from './vendor/three.module.min.js';
import { deckPlateTex, cautionStripeTex } from './textures.js?v=shear-ch1';

const GUN = 0x3a4350;
const STEEL = 0x7d8b9c;
const CYAN = 0x3fe0ff;
const GOLD = 0xffc857;
const CRIM = 0xff3b3b;
const AMBER = 0xff8a1f;

const KAEL_SCALE = 1.55;
const MISSILE_SCALE = 1.45;
const TURRET_SCALE = 1.35;
const LASER_SCALE = 1.25;
const MECH_SCALE = 1.2;
const HEAVY_SCALE = 1.65;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metal ?? 0.65,
    roughness: opts.rough ?? 0.32,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0),
    emissiveIntensity: opts.emInt ?? 0,
  });
}

export function buildKael() {
  const root = new THREE.Group();
  root.scale.setScalar(KAEL_SCALE);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.75, 0.38), mat(GUN));
  body.position.y = 0.55;
  body.castShadow = true;
  root.add(body);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.44), mat(GUN));
  helm.position.y = 1.08;
  helm.castShadow = true;
  root.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.1), mat(0x111820, { emissive: CYAN, emInt: 2.2 }));
  visor.position.set(0, 1.04, 0.24);
  root.add(visor);
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.32), mat(STEEL));
  padL.position.set(-0.42, 0.82, 0);
  root.add(padL);
  const padR = padL.clone();
  padR.position.x = 0.42;
  root.add(padR);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.48, 0.24), mat(GUN));
  legL.position.set(-0.16, 0.24, 0);
  legL.name = 'legL';
  root.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.16;
  legR.name = 'legR';
  root.add(legR);
  const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.05), mat(0x141c24, { rough: 0.85, metal: 0.08 }));
  cloak.position.set(0, 0.75, -0.28);
  cloak.rotation.x = 0.15;
  cloak.name = 'cloak';
  root.add(cloak);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.14), mat(STEEL, { emissive: CYAN, emInt: 1.4 }));
  blade.position.set(0.42, 0.82, 0.18);
  blade.rotation.z = -0.45;
  blade.name = 'blade';
  root.add(blade);
  root.userData.runPhase = 0;
  return root;
}

export function animateKael(kael, dt, moving) {
  if (!kael) return;
  const legL = kael.getObjectByName('legL');
  const legR = kael.getObjectByName('legR');
  const cloak = kael.getObjectByName('cloak');
  if (moving) {
    kael.userData.runPhase += dt * 12;
    const s = Math.sin(kael.userData.runPhase) * 0.35;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    if (cloak) cloak.rotation.x = 0.15 + Math.sin(kael.userData.runPhase * 0.5) * 0.08;
  } else if (legL) {
    legL.rotation.x *= 0.85;
    legR.rotation.x *= 0.85;
  }
}

export function buildMissile() {
  const g = new THREE.Group();
  g.scale.setScalar(MISSILE_SCALE);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.62, 10), mat(STEEL, { metal: 0.85 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 10), mat(CRIM, { emissive: CRIM, emInt: 0.4 }));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = 0.4;
  g.add(nose);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.14), mat(GUN));
    fin.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.14, Math.sin((i * Math.PI * 2) / 3) * 0.14, -0.22);
    g.add(fin);
  }
  const thr = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 8), mat(AMBER, { emissive: AMBER, emInt: 1.6 }));
  thr.rotation.x = Math.PI / 2;
  thr.position.z = -0.38;
  g.add(thr);
  const puff = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
  );
  puff.position.z = -0.52;
  g.add(puff);
  return g;
}

export function buildTurret() {
  const g = new THREE.Group();
  g.scale.setScalar(TURRET_SCALE);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.32, 12), mat(GUN));
  base.position.y = 0.16;
  base.castShadow = true;
  g.add(base);
  const head = new THREE.Group();
  head.position.y = 0.42;
  head.name = 'head';
  const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.58, 8), mat(STEEL));
  barrel1.rotation.z = Math.PI / 2;
  barrel1.position.x = 0.42;
  head.add(barrel1);
  const barrel2 = barrel1.clone();
  barrel2.position.x = -0.42;
  head.add(barrel2);
  g.add(head);
  return g;
}

export function buildLaserEmitter() {
  const g = new THREE.Group();
  g.scale.setScalar(LASER_SCALE);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.58), mat(GUN));
  wall.position.y = 0.48;
  wall.castShadow = true;
  g.add(wall);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.18), mat(CRIM, { emissive: CRIM, emInt: 2.2 }));
  sight.position.set(0, 0.62, 0.36);
  g.add(sight);
  return g;
}

export function buildLaserBeam(len = 14) {
  const g = new THREE.Group();
  g.scale.setScalar(LASER_SCALE);
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, len, 10),
    new MeshBasicLit(CRIM, 0.95)
  );
  core.rotation.x = Math.PI / 2;
  core.position.z = len / 2;
  g.add(core);
  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, len, 10),
    new MeshBasicLit(0xff4444, 0.45)
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.z = len / 2;
  g.add(halo);
  return g;
}

function MeshBasicLit(hex, opacity) {
  return new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending });
}

export function buildEnforcer(heavy = false) {
  const g = new THREE.Group();
  const s = (heavy ? HEAVY_SCALE : MECH_SCALE);
  g.scale.setScalar(s);
  const col = heavy ? 0x2a3038 : GUN;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.58), mat(col));
  torso.position.y = 1.15;
  torso.castShadow = true;
  g.add(torso);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.14), mat(0x111, { emissive: CRIM, emInt: 1.8 }));
  visor.position.set(0, 1.42, 0.34);
  g.add(visor);
  const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.44), mat(STEEL));
  pauldronL.position.set(-0.68, 1.42, 0);
  g.add(pauldronL);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.68;
  g.add(pauldronR);
  if (heavy) {
    const extra = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.55), mat(STEEL));
    extra.position.set(0, 1.62, 0);
    g.add(extra);
  }
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.18), mat(STEEL, { emissive: AMBER, emInt: 1 }));
  core.position.set(0, 1.08, 0.34);
  g.add(core);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.75, 0.34), mat(col));
  legL.position.set(-0.3, 0.38, 0);
  legL.name = 'legL';
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.3;
  legR.name = 'legR';
  g.add(legR);
  g.userData.heavy = heavy;
  g.userData.stomp = 0;
  return g;
}

export function animateMech(mech, dt) {
  if (!mech) return;
  mech.userData.stomp += dt * 4;
  const s = Math.sin(mech.userData.stomp) * 0.12;
  const legL = mech.getObjectByName('legL');
  const legR = mech.getObjectByName('legR');
  if (legL) legL.rotation.x = s;
  if (legR) legR.rotation.x = -s;
}

export function buildDeckSlab(w, d, t = 0.38) {
  const g = new THREE.Group();
  const plate = deckPlateTex();
  plate.repeat.set(w / 3.5, d / 3.5);
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(w, t, d),
    new THREE.MeshStandardMaterial({ map: plate, metalness: 0.72, roughness: 0.38, color: 0x8899aa })
  );
  top.position.y = t / 2;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const edgeMat = mat(STEEL, { rough: 0.45, metal: 0.75 });
  const rimH = t * 0.85;
  for (const [px, pz, rw, rd] of [
    [0, d / 2, w, rimH],
    [0, -d / 2, w, rimH],
    [w / 2, 0, rimH, d],
    [-w / 2, 0, rimH, d],
  ]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), edgeMat);
    rim.position.set(px, t * 0.25, pz);
    g.add(rim);
  }
  const stripe = cautionStripeTex();
  stripe.repeat.set(Math.max(2, w / 1.5), 1);
  const stripeMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.14), new THREE.MeshStandardMaterial({ map: stripe }));
  stripeMesh.position.set(0, t + 0.03, d / 2 - 0.08);
  g.add(stripeMesh);
  return g;
}

export function buildRiftSeam(h = 2.2, len = 1) {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, h),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.92, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  g.add(sheet);
  const gold = new THREE.Mesh(
    new THREE.PlaneGeometry(0.1, h * 0.92),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  gold.position.x = 0.06;
  g.add(gold);
  g.userData.len = len;
  return g;
}

export function buildWeldScar(len = 10) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.06, len),
    new THREE.MeshStandardMaterial({ color: AMBER, emissive: AMBER, emissiveIntensity: 1.5, metalness: 0.35, roughness: 0.55 })
  );
}

export function buildShaftHazardRing(radius) {
  const g = new THREE.Group();
  const stripe = cautionStripeTex();
  stripe.repeat.set(4, 1);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.12, 8, 32),
    new THREE.MeshStandardMaterial({ map: stripe, metalness: 0.4, roughness: 0.5 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.08, 0.06, 32, 1, true),
    mat(GUN, { metal: 0.7 })
  );
  lip.position.y = -0.02;
  g.add(lip);
  return g;
}