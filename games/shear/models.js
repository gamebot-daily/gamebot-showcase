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
    metalness: opts.metal ?? 0.68,
    roughness: opts.rough ?? 0.32,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0),
    emissiveIntensity: opts.emInt ?? 0,
  });
}

export function buildKael() {
  const root = new THREE.Group();
  const s = 1.45;
  root.scale.setScalar(s);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 6, 10), mat(GUN));
  torso.position.y = 0.72;
  torso.castShadow = true;
  root.add(torso);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(GUN, { metal: 0.75 }));
  helm.position.y = 1.15;
  helm.castShadow = true;
  root.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.18), mat(0x0a1018, { emissive: CYAN, emInt: 2.4 }));
  visor.position.set(0, 1.1, 0.22);
  root.add(visor);
  const paulL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(STEEL, { metal: 0.8 }));
  paulL.position.set(-0.38, 0.92, 0);
  root.add(paulL);
  const paulR = paulL.clone();
  paulR.position.x = 0.38;
  root.add(paulR);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 6), mat(GUN));
  armL.position.set(-0.32, 0.68, 0.1);
  armL.rotation.z = 0.3;
  armL.name = 'armL';
  root.add(armL);
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.38, 4, 6), mat(GUN));
  legL.position.set(-0.14, 0.28, 0);
  legL.name = 'legL';
  root.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.14;
  legR.name = 'legR';
  root.add(legR);
  const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.1), mat(0x141c24, { rough: 0.9, metal: 0.05 }));
  cloak.position.set(-0.05, 0.78, -0.28);
  cloak.rotation.x = 0.22;
  cloak.rotation.y = 0.12;
  cloak.name = 'cloak';
  root.add(cloak);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.12), mat(STEEL, { emissive: CYAN, emInt: 1.65 }));
  blade.position.set(0.38, 0.85, 0.16);
  blade.rotation.z = -0.5;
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
    const swing = Math.sin(kael.userData.runPhase) * 0.4;
    if (legL) legL.rotation.x = swing;
    if (legR) legR.rotation.x = -swing;
    if (cloak) cloak.rotation.x = 0.22 + Math.sin(kael.userData.runPhase * 0.5) * 0.1;
  } else if (legL) {
    legL.rotation.x *= 0.85;
    legR.rotation.x *= 0.85;
  }
}

export function buildMissile() {
  const g = new THREE.Group();
  g.scale.setScalar(1.35);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.58, 10), mat(STEEL, { metal: 0.88 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 10), mat(CRIM, { emissive: CRIM, emInt: 0.35 }));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = 0.38;
  g.add(nose);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.12), mat(GUN));
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.18);
    g.add(fin);
  }
  const thr = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), mat(AMBER, { emissive: AMBER, emInt: 1.7 }));
  thr.rotation.x = Math.PI / 2;
  thr.position.z = -0.36;
  g.add(thr);
  const puff = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.28 })
  );
  puff.position.z = -0.5;
  g.add(puff);
  return g;
}

export function buildTurret() {
  const g = new THREE.Group();
  g.scale.setScalar(1.28);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.28, 8), mat(GUN));
  base.position.y = 0.14;
  base.castShadow = true;
  g.add(base);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.45), mat(STEEL, { metal: 0.75 }));
  housing.position.y = 0.38;
  g.add(housing);
  const head = new THREE.Group();
  head.position.y = 0.42;
  head.name = 'head';
  const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.52, 8), mat(STEEL));
  barrel1.rotation.z = Math.PI / 2;
  barrel1.position.x = 0.38;
  head.add(barrel1);
  const barrel2 = barrel1.clone();
  barrel2.position.x = -0.38;
  head.add(barrel2);
  g.add(head);
  return g;
}

export function buildLaserEmitter() {
  const g = new THREE.Group();
  g.scale.setScalar(1.22);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.52), mat(GUN));
  wall.position.y = 0.45;
  wall.castShadow = true;
  g.add(wall);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.16), mat(CRIM, { emissive: CRIM, emInt: 2.4 }));
  sight.position.set(0, 0.58, 0.3);
  g.add(sight);
  return g;
}

export function buildLaserBeam(len = 14) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, len, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
  );
  core.rotation.x = Math.PI / 2;
  core.position.z = len / 2;
  g.add(core);
  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, len, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending })
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.z = len / 2;
  g.add(halo);
  return g;
}

export function buildEnforcer(heavy = false) {
  const g = new THREE.Group();
  const s = heavy ? 1.55 : 1.18;
  g.scale.setScalar(s);
  const col = heavy ? 0x2a3038 : GUN;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.05, 0.52), mat(col));
  torso.position.y = 1.12;
  torso.castShadow = true;
  g.add(torso);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.12), mat(0x111, { emissive: CRIM, emInt: 2 }));
  visor.position.set(0, 1.38, 0.3);
  g.add(visor);
  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(STEEL));
  pauldronL.position.set(-0.58, 1.35, 0);
  pauldronL.scale.set(1.2, 0.75, 1);
  g.add(pauldronL);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.58;
  g.add(pauldronR);
  if (heavy) {
    const extra = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.48), mat(STEEL));
    extra.position.set(0, 1.55, 0);
    g.add(extra);
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 10), mat(STEEL, { emissive: AMBER, emInt: 1.2 }));
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 1.05, 0.32);
  g.add(core);
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.55, 4, 6), mat(col));
  legL.position.set(-0.26, 0.42, 0);
  legL.name = 'legL';
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.26;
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

export function buildDeckSlab(w, d, t = 0.4) {
  const g = new THREE.Group();
  const plate = deckPlateTex();
  plate.repeat.set(w / 3.2, d / 3.2);
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(w, t, d),
    new THREE.MeshStandardMaterial({ map: plate, metalness: 0.7, roughness: 0.38, color: 0xffffff })
  );
  top.position.y = t / 2;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const edgeMat = mat(STEEL, { rough: 0.4, metal: 0.78 });
  const rim = t * 0.72;
  for (const [px, pz, rw, rd] of [
    [0, d / 2, w, rim],
    [0, -d / 2, w, rim],
    [w / 2, 0, rim, d],
    [-w / 2, 0, rim, d],
  ]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(rw, rim, rd), edgeMat);
    e.position.set(px, rim * 0.35, pz);
    g.add(e);
  }
  const stripe = cautionStripeTex();
  stripe.repeat.set(Math.max(2, w / 1.4), 1);
  const stripeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.08, 0.16),
    new THREE.MeshStandardMaterial({ map: stripe, metalness: 0.35, roughness: 0.5 })
  );
  stripeMesh.position.set(0, t + 0.04, d / 2 - 0.1);
  g.add(stripeMesh);
  return g;
}

export function buildRiftSeam(h = 2.6) {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, h),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.93, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  g.add(sheet);
  const gold = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, h * 0.94),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.88, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  gold.position.x = 0.07;
  g.add(gold);
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 6, 6),
      new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
    );
    sp.position.set(0.12, (i / 8 - 0.5) * h, 0);
    g.add(sp);
  }
  return g;
}

export function buildWeldScar(len = 10) {
  const g = new THREE.Group();
  const scar = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.08, len),
    new THREE.MeshStandardMaterial({ color: GOLD, emissive: AMBER, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.5 })
  );
  scar.position.y = 0.44;
  g.add(scar);
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.04, len * 0.92),
    new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
  );
  glow.position.y = 0.47;
  g.add(glow);
  return g;
}

export function buildShaftHazardRing(radius) {
  const g = new THREE.Group();
  const stripe = cautionStripeTex();
  stripe.repeat.set(5, 1);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.13, 8, 36),
    new THREE.MeshStandardMaterial({ map: stripe, metalness: 0.45, roughness: 0.48 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.1, 0.07, 32, 1, true),
    mat(GUN, { metal: 0.72 })
  );
  lip.position.y = -0.02;
  g.add(lip);
  return g;
}