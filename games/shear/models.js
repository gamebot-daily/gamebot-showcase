import * as THREE from './vendor/three.module.min.js';
import { deckPlateTex, cautionStripeTex } from './textures.js?v=shear-ch1';

const GUN = 0x3a4350;
const STEEL = 0x7d8b9c;
const CYAN = 0x3fe0ff;
const GOLD = 0xffc857;
const CRIM = 0xff3b3b;
const AMBER = 0xff8a1f;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metal ?? 0.65,
    roughness: opts.rough ?? 0.35,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0),
    emissiveIntensity: opts.emInt ?? 0,
  });
}

export function buildKael() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.35), mat(GUN));
  body.position.y = 0.55;
  body.castShadow = true;
  root.add(body);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), mat(GUN));
  helm.position.y = 1.05;
  helm.castShadow = true;
  root.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.08), mat(0x111820, { emissive: CYAN, emInt: 1.2 }));
  visor.position.set(0, 1.02, 0.22);
  root.add(visor);
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.28), mat(STEEL));
  padL.position.set(-0.38, 0.78, 0);
  root.add(padL);
  const padR = padL.clone();
  padR.position.x = 0.38;
  root.add(padR);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.22), mat(GUN));
  legL.position.set(-0.14, 0.22, 0);
  legL.name = 'legL';
  root.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.14;
  legR.name = 'legR';
  root.add(legR);
  const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), mat(0x1a2028, { rough: 0.8, metal: 0.1 }));
  cloak.position.set(0, 0.7, -0.25);
  cloak.rotation.x = 0.15;
  cloak.name = 'cloak';
  root.add(cloak);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.12), mat(STEEL, { emissive: CYAN, emInt: 0.8 }));
  blade.position.set(0.35, 0.75, 0.15);
  blade.rotation.z = -0.4;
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
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 8), mat(STEEL));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 8), mat(CRIM));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = 0.35;
  g.add(nose);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.12), mat(GUN));
    fin.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.12, Math.sin((i * Math.PI * 2) / 3) * 0.12, -0.2);
    g.add(fin);
  }
  const thr = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 6), mat(AMBER, { emissive: AMBER, emInt: 1 }));
  thr.rotation.x = Math.PI / 2;
  thr.position.z = -0.35;
  g.add(thr);
  return g;
}

export function buildTurret() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.25, 10), mat(GUN));
  base.position.y = 0.12;
  base.castShadow = true;
  g.add(base);
  const head = new THREE.Group();
  head.position.y = 0.35;
  head.name = 'head';
  const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6), mat(STEEL));
  barrel1.rotation.z = Math.PI / 2;
  barrel1.position.x = 0.35;
  head.add(barrel1);
  const barrel2 = barrel1.clone();
  barrel2.position.x = -0.35;
  head.add(barrel2);
  g.add(head);
  return g;
}

export function buildLaserEmitter() {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.5), mat(GUN));
  wall.position.y = 0.4;
  wall.castShadow = true;
  g.add(wall);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.15), mat(CRIM, { emissive: CRIM, emInt: 1.5 }));
  sight.position.set(0, 0.55, 0.32);
  g.add(sight);
  return g;
}

export function buildLaserBeam(len = 14) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, len, 8),
    new THREE.MeshBasicMaterial({ color: CRIM, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  core.rotation.x = Math.PI / 2;
  core.position.z = len / 2;
  g.add(core);
  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, len, 8),
    new THREE.MeshBasicMaterial({ color: 0xff6666, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending })
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.z = len / 2;
  g.add(halo);
  return g;
}

export function buildEnforcer(heavy = false) {
  const g = new THREE.Group();
  const s = heavy ? 1.35 : 1;
  const col = heavy ? 0x2a3038 : GUN;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 1.1 * s, 0.55 * s), mat(col));
  torso.position.y = 1.1 * s;
  torso.castShadow = true;
  g.add(torso);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 0.1 * s, 0.12 * s), mat(0x111, { emissive: CRIM, emInt: 1.2 }));
  visor.position.set(0, 1.35 * s, 0.32 * s);
  g.add(visor);
  const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.35 * s, 0.2 * s, 0.4 * s), mat(STEEL));
  pauldronL.position.set(-0.62 * s, 1.35 * s, 0);
  g.add(pauldronL);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.62 * s;
  g.add(pauldronR);
  if (heavy) {
    const extra = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.15 * s, 0.5 * s), mat(STEEL));
    extra.position.set(0, 1.55 * s, 0);
    g.add(extra);
  }
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.25 * s, 0.25 * s, 0.15 * s), mat(STEEL, { emissive: AMBER, emInt: 0.6 }));
  core.position.set(0, 1.05 * s, 0.32 * s);
  g.add(core);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.7 * s, 0.32 * s), mat(col));
  legL.position.set(-0.28 * s, 0.35 * s, 0);
  legL.name = 'legL';
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.28 * s;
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

export function buildDeckSlab(w, d, t = 0.35) {
  const g = new THREE.Group();
  const plate = deckPlateTex();
  plate.repeat.set(w / 4, d / 4);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), new THREE.MeshStandardMaterial({ map: plate, metalness: 0.7, roughness: 0.4 }));
  top.position.y = t / 2;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const edgeMat = mat(STEEL, { rough: 0.5 });
  const front = new THREE.Mesh(new THREE.BoxGeometry(w, t * 0.6, 0.08), edgeMat);
  front.position.set(0, t * 0.3, d / 2);
  g.add(front);
  const stripe = cautionStripeTex();
  stripe.repeat.set(w / 2, 1);
  const stripeMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.12), new THREE.MeshStandardMaterial({ map: stripe }));
  stripeMesh.position.set(0, t + 0.02, d / 2 - 0.06);
  g.add(stripeMesh);
  return g;
}

export function buildRiftSeam(h = 0.5, len = 12) {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, h),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  sheet.scale.set(1, 1, len);
  g.add(sheet);
  const gold = new THREE.Mesh(
    new THREE.PlaneGeometry(0.05, h * 0.9),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  gold.scale.set(1, 1, len);
  g.add(gold);
  return g;
}

export function buildWeldScar(len = 10) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.05, len),
    new THREE.MeshStandardMaterial({ color: AMBER, emissive: AMBER, emissiveIntensity: 1.2, metalness: 0.3, roughness: 0.6 })
  );
}