import * as THREE from './vendor/three.module.min.js';
import {
  deckPlateTex,
  cautionStripeTex,
  roughTexture,
  glowSprite,
  riftGradientTex,
} from './textures.js?v=shear-ch1-4';

const PLATE = deckPlateTex();
const ROUGH = roughTexture();
const CAUTION = cautionStripeTex();
const GLOW_CYAN = glowSprite('rgba(235,255,255,1)', 'rgba(63,224,255,0.8)');
const GLOW_GOLD = glowSprite('rgba(255,250,220,1)', 'rgba(255,200,87,0.8)');
const GLOW_RED = glowSprite('rgba(255,230,220,1)', 'rgba(255,50,40,0.8)');
const GLOW_ORANGE = glowSprite('rgba(255,240,200,1)', 'rgba(255,130,30,0.75)');
const GLOW_GREEN = glowSprite('rgba(230,255,240,1)', 'rgba(61,255,154,0.8)');

const M = {
  gunmetal: new THREE.MeshStandardMaterial({ color: 0x4a5562, metalness: 0.8, roughness: 0.38 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x232932, metalness: 0.75, roughness: 0.5 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8b98a8, metalness: 0.9, roughness: 0.28 }),
  kaelArmor: new THREE.MeshStandardMaterial({ color: 0x5b6b80, metalness: 0.8, roughness: 0.32 }),
  kaelDark: new THREE.MeshStandardMaterial({ color: 0x1d2430, metalness: 0.6, roughness: 0.55 }),
  cloak: new THREE.MeshStandardMaterial({ color: 0x161b24, metalness: 0.2, roughness: 0.85, side: THREE.DoubleSide }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x9ff6ff, emissive: 0x3fe0ff, emissiveIntensity: 3.2 }),
  blade: new THREE.MeshStandardMaterial({ color: 0xd8fdff, emissive: 0x4fe8ff, emissiveIntensity: 2.6 }),
  crimson: new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xff2a1f, emissiveIntensity: 2.8 }),
  missileBody: new THREE.MeshStandardMaterial({ color: 0xb8c1cc, metalness: 0.85, roughness: 0.3 }),
  missileNose: new THREE.MeshStandardMaterial({
    color: 0xc8201a,
    metalness: 0.5,
    roughness: 0.35,
    emissive: 0x5a0805,
    emissiveIntensity: 0.6,
  }),
  missileBand: new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.7, roughness: 0.4 }),
  thrust: new THREE.MeshBasicMaterial({
    color: 0xffa030,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  thrustCore: new THREE.MeshBasicMaterial({ color: 0xfff3c0 }),
  mechArmor: new THREE.MeshStandardMaterial({ color: 0x5a4d4a, metalness: 0.75, roughness: 0.4 }),
  mechDark: new THREE.MeshStandardMaterial({ color: 0x2a2628, metalness: 0.7, roughness: 0.5 }),
  heavyArmor: new THREE.MeshStandardMaterial({ color: 0x3c3638, metalness: 0.8, roughness: 0.38 }),
  heavyPlate: new THREE.MeshStandardMaterial({ color: 0x6b3a30, metalness: 0.7, roughness: 0.42 }),
  green: new THREE.MeshStandardMaterial({ color: 0xb8ffd8, emissive: 0x3dff9a, emissiveIntensity: 2.4 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff8a1f, emissiveIntensity: 2.6 }),
  side: new THREE.MeshStandardMaterial({ color: 0x2b323c, metalness: 0.75, roughness: 0.45 }),
};

function shadows(o) {
  o.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
    }
  });
  return o;
}
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, mat, seg = 20) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
}
function sprite(map, scale, color = 0xffffff, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  s.scale.set(scale, scale, 1);
  return s;
}

function deckMat(rep) {
  const m = PLATE.clone();
  m.repeat.set(rep[0], rep[1]);
  m.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: m,
    roughnessMap: ROUGH,
    color: 0xe2e8f0,
    metalness: 0.5,
    roughness: 0.5,
  });
}

export function buildKael() {
  const g = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 1.02;
  g.add(hips);
  hips.add(box(0.5, 0.26, 0.32, M.kaelDark, 0, 0, 0));
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.66, 8), M.kaelArmor);
  chest.position.y = 0.34;
  chest.scale.z = 0.72;
  torso.add(chest);
  torso.add(box(0.36, 0.1, 0.06, M.cyan, 0, 0.42, 0.22));
  torso.add(box(0.3, 0.42, 0.14, M.kaelDark, 0, 0.36, -0.24));
  torso.add(cyl(0.1, 0.12, 0.12, M.kaelDark));
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), M.kaelArmor);
  helmet.position.y = 0.86;
  helmet.scale.set(1, 1.08, 1.05);
  torso.add(helmet);
  torso.add(box(0.08, 0.1, 0.42, M.kaelDark, 0, 1.08, -0.02));
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 20, 12, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.36, Math.PI * 0.22),
    M.cyan
  );
  visor.position.set(0, 0.87, 0.03);
  torso.add(visor);
  const vg = sprite(GLOW_CYAN, 0.9, 0xffffff, 0.8);
  vg.position.set(0, 0.87, 0.26);
  torso.add(vg);
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.steel);
    pad.position.set(s * 0.42, 0.6, 0);
    pad.scale.set(1.1, 0.8, 1);
    torso.add(pad);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 20), M.cyan);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(s * 0.42, 0.6, 0);
    trim.scale.set(1.1, 1, 1);
    torso.add(trim);
  }
  const arm = (side, swing) => {
    const a = new THREE.Group();
    a.position.set(side * 0.42, 0.56, 0);
    a.rotation.x = swing;
    const up = cyl(0.09, 0.08, 0.36, M.kaelDark);
    up.position.y = -0.18;
    a.add(up);
    const fore = new THREE.Group();
    fore.position.y = -0.36;
    fore.rotation.x = -0.9;
    a.add(fore);
    const fm = cyl(0.1, 0.085, 0.34, M.kaelArmor);
    fm.position.y = -0.17;
    fore.add(fm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.kaelDark);
    hand.position.y = -0.37;
    fore.add(hand);
    torso.add(a);
    return { a, fore, hand };
  };
  arm(-1, 0.75);
  const ra = arm(1, -0.85);
  const blade = new THREE.Group();
  blade.position.set(0, -0.4, 0);
  blade.name = 'blade';
  ra.fore.add(blade);
  blade.add(cyl(0.035, 0.035, 0.26, M.dark));
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.25, 0.13), M.blade);
  b.position.set(0, -0.72, 0.1);
  b.rotation.x = -0.25;
  blade.add(b);
  blade.add(box(0.08, 0.05, 0.26, M.steel, 0, -0.14, 0.04));
  const bg = sprite(GLOW_CYAN, 1.7, 0xffffff, 0.55);
  bg.position.set(0, -0.75, 0.12);
  blade.add(bg);
  const leg = (side, swing, knee) => {
    const l = new THREE.Group();
    l.position.set(side * 0.15, 0, 0);
    l.rotation.x = swing;
    l.name = side < 0 ? 'legL' : 'legR';
    hips.add(l);
    const th = cyl(0.12, 0.1, 0.48, M.kaelArmor);
    th.position.y = -0.24;
    l.add(th);
    const k = new THREE.Group();
    k.position.y = -0.48;
    k.rotation.x = knee;
    l.add(k);
    k.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.steel));
    const sh = cyl(0.1, 0.085, 0.46, M.kaelDark);
    sh.position.y = -0.23;
    k.add(sh);
    k.add(box(0.2, 0.14, 0.36, M.kaelArmor, 0, -0.47, 0.07));
    k.add(box(0.21, 0.04, 0.37, M.cyan, 0, -0.55, 0.07));
  };
  leg(-1, 0.62, 0.55);
  leg(1, -0.72, 0.25);
  const cg = new THREE.PlaneGeometry(0.78, 1.55, 8, 12);
  const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = (0.78 - y) / 1.55;
    p.setZ(i, -0.55 * t - 0.12 * Math.sin(p.getX(i) * 9) * t);
    p.setX(i, p.getX(i) * (1 + 0.55 * t));
    if (Math.abs(y + 0.775) < 0.01) p.setY(i, y + 0.12 * Math.abs(Math.sin(p.getX(i) * 14)));
  }
  cg.computeVertexNormals();
  const cloak = new THREE.Mesh(cg, M.cloak);
  cloak.position.set(0, 0.2, -0.3);
  cloak.rotation.x = -0.35;
  cloak.name = 'cloak';
  torso.add(cloak);
  torso.add(box(0.7, 0.04, 0.04, M.cyan, 0, 0.66, -0.3));
  g.scale.setScalar(1.55);
  g.userData.runPhase = 0;
  return shadows(g);
}

export function animateKael(kael, dt, moving) {
  if (!kael) return;
  const legL = kael.getObjectByName('legL');
  const legR = kael.getObjectByName('legR');
  const cloak = kael.getObjectByName('cloak');
  if (moving) {
    kael.userData.runPhase += dt * 12;
    const swing = Math.sin(kael.userData.runPhase) * 0.28;
    if (legL) legL.rotation.x = 0.62 + swing;
    if (legR) legR.rotation.x = -0.72 - swing;
    if (cloak) cloak.rotation.x = -0.35 + Math.sin(kael.userData.runPhase * 0.5) * 0.08;
  }
}

export function buildMissile() {
  const len = 1.5;
  const g = new THREE.Group();
  g.scale.setScalar(1.2);
  const body = cyl(0.17, 0.19, len * 0.62, M.missileBody, 20);
  body.rotation.x = Math.PI / 2;
  body.position.z = -len * 0.05;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17, len * 0.34, 20), M.missileNose);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = len * 0.26 + len * 0.17;
  g.add(nose);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M.crimson);
  tip.position.z = len * 0.6;
  g.add(tip);
  const band = cyl(0.178, 0.178, 0.1, M.missileBand, 20);
  band.rotation.x = Math.PI / 2;
  band.position.z = len * 0.2;
  g.add(band);
  const tail = cyl(0.19, 0.15, 0.16, M.dark, 20);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -len * 0.36 - 0.06;
  g.add(tail);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    f.add(box(0.03, 0.3, 0.32, M.dark, 0, 0.3, -len * 0.3));
    g.add(f);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.75, 16), M.thrust);
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -len * 0.42 - 0.38;
  g.add(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 12), M.thrustCore);
  core.rotation.x = -Math.PI / 2;
  core.position.z = -len * 0.42 - 0.24;
  g.add(core);
  const fg = sprite(GLOW_ORANGE, 1.1, 0xffffff, 0.9);
  fg.position.z = -len * 0.42 - 0.3;
  g.add(fg);
  return shadows(g);
}

export function buildTurret() {
  const g = new THREE.Group();
  const base = cyl(0.75, 0.9, 0.28, M.dark, 8);
  base.position.y = 0.14;
  g.add(base);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bolt = cyl(0.06, 0.06, 0.06, M.steel, 8);
    bolt.position.set(Math.cos(a) * 0.72, 0.3, Math.sin(a) * 0.72);
    g.add(bolt);
  }
  const ped = cyl(0.42, 0.55, 0.55, M.gunmetal, 12);
  ped.position.y = 0.55;
  g.add(ped);
  const head = new THREE.Group();
  head.position.y = 1.05;
  head.name = 'head';
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.gunmetal);
  dome.scale.y = 0.8;
  head.add(dome);
  head.add(box(1.05, 0.46, 0.7, M.gunmetal, 0, 0.18, 0.05));
  head.add(box(1.07, 0.08, 0.72, M.crimson, 0, 0.0, 0.05));
  head.add(box(0.3, 0.1, 0.05, M.crimson, 0, 0.26, 0.41));
  for (const s of [-1, 1]) {
    const br = cyl(0.09, 0.1, 1.2, M.steel, 12);
    br.rotation.x = Math.PI / 2;
    br.position.set(s * 0.26, 0.2, 0.9);
    head.add(br);
    const mz = cyl(0.13, 0.12, 0.18, M.dark, 12);
    mz.rotation.x = Math.PI / 2;
    mz.position.set(s * 0.26, 0.2, 1.45);
    head.add(mz);
  }
  g.add(head);
  g.userData.head = head;
  return shadows(g);
}

export function buildLaserEmitter() {
  const g = new THREE.Group();
  g.add(box(1.4, 2.2, 1.0, M.dark, 0, 1.1, 0));
  g.add(box(1.6, 0.3, 1.2, M.gunmetal, 0, 0.15, 0));
  g.add(box(1.2, 1.6, 0.2, M.gunmetal, 0, 1.2, 0.55));
  const housing = cyl(0.42, 0.5, 0.6, M.gunmetal, 16);
  housing.rotation.x = Math.PI / 2;
  housing.position.set(0, 1.3, 0.85);
  g.add(housing);
  const lens = cyl(0.3, 0.3, 0.08, M.crimson, 16);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 1.3, 1.17);
  g.add(lens);
  const lg = sprite(GLOW_RED, 1.6, 0xffffff, 0.9);
  lg.position.set(0, 1.3, 1.25);
  g.add(lg);
  return shadows(g);
}

export function buildLaserBeam(len = 14) {
  const g = new THREE.Group();
  const mk = (r, col, op) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, len, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    m.rotation.x = Math.PI / 2;
    m.position.z = len / 2;
    return m;
  };
  g.add(mk(0.07, 0xfff6f2, 1));
  g.add(mk(0.2, 0xff2a22, 0.92));
  g.add(mk(0.48, 0xff1818, 0.42));
  g.add(mk(0.95, 0xff1010, 0.16));
  return g;
}

export function buildEnforcer(heavy = false) {
  const g = new THREE.Group();
  const S = heavy ? 1.35 : 1.0;
  const armor = heavy ? M.heavyArmor : M.mechArmor;
  const hips = new THREE.Group();
  hips.position.y = 1.55;
  g.add(hips);
  hips.add(box(0.9, 0.36, 0.6, M.mechDark));
  const leg = (side, fwd) => {
    const l = new THREE.Group();
    l.position.set(side * 0.42, 0, 0);
    l.rotation.x = fwd;
    l.name = side < 0 ? 'legL' : 'legR';
    hips.add(l);
    l.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), M.steel));
    l.add(box(0.34, 0.72, 0.38, armor, 0, -0.38, 0));
    const k = new THREE.Group();
    k.position.y = -0.76;
    k.rotation.x = -fwd * 1.2 + 0.1;
    l.add(k);
    const kj = cyl(0.17, 0.17, 0.4, M.steel, 12);
    kj.rotation.z = Math.PI / 2;
    k.add(kj);
    const piston = cyl(0.06, 0.06, 0.6, M.steel, 8);
    piston.position.set(side * 0.2, -0.32, -0.12);
    k.add(piston);
    k.add(box(0.3, 0.66, 0.36, armor, 0, -0.36, 0.02));
    k.add(box(0.46, 0.2, 0.78, M.mechDark, 0, -0.72, 0.14));
    k.add(box(0.4, 0.12, 0.2, armor, 0, -0.7, 0.56));
  };
  leg(-1, -0.18);
  leg(1, 0.22);
  const torso = new THREE.Group();
  torso.position.y = 0.2;
  hips.add(torso);
  const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.58, 1.0, 6), armor);
  ch.position.y = 0.55;
  ch.rotation.y = Math.PI / 6;
  ch.scale.z = 0.78;
  torso.add(ch);
  torso.add(box(0.9, 0.62, 0.2, heavy ? M.heavyPlate : M.gunmetal, 0, 0.62, 0.5));
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 24), M.steel);
  coreRing.position.set(0, 0.62, 0.61);
  torso.add(coreRing);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), M.crimson);
  core.position.set(0, 0.62, 0.62);
  torso.add(core);
  const cg = sprite(GLOW_RED, 1.3, 0xffffff, 0.8);
  cg.position.set(0, 0.62, 0.72);
  torso.add(cg);
  torso.add(box(0.52, 0.36, 0.5, M.mechDark, 0, 1.22, 0.06));
  torso.add(box(0.46, 0.08, 0.04, M.crimson, 0, 1.24, 0.32));
  const vg = sprite(GLOW_RED, 0.9, 0xffffff, 0.8);
  vg.position.set(0, 1.24, 0.38);
  torso.add(vg);
  torso.add(box(0.62, 0.08, 0.56, armor, 0, 1.42, 0.04));
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      heavy ? M.heavyPlate : armor
    );
    p.position.set(s * 0.98, 0.92, 0);
    p.scale.set(1.15, heavy ? 1.0 : 0.8, 1.1);
    torso.add(p);
    if (heavy) {
      const p2 = box(0.7, 0.22, 0.9, M.heavyArmor, s * 1.05, 1.28, 0);
      p2.rotation.z = -s * 0.25;
      torso.add(p2);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 8), M.steel);
      sp.position.set(s * 1.1, 1.55, 0);
      torso.add(sp);
    }
    torso.add(box(0.5, 0.05, 0.06, M.crimson, s * 0.98, 0.86, 0.48));
    const a = new THREE.Group();
    a.position.set(s * 1.0, 0.82, 0);
    a.rotation.x = s * 0.25 - 0.2;
    torso.add(a);
    const up = cyl(0.16, 0.15, 0.6, M.mechDark);
    up.position.y = -0.34;
    a.add(up);
    const fore = new THREE.Group();
    fore.position.y = -0.66;
    fore.rotation.x = -0.5;
    a.add(fore);
    fore.add(box(0.34, 0.62, 0.36, armor, 0, -0.3, 0));
    if (s > 0) {
      fore.add(box(0.26, 0.3, 1.1, M.mechDark, 0, -0.42, 0.45));
      for (const q of [-1, 1]) fore.add(box(0.05, 0.05, 1.2, M.steel, q * 0.1, -0.3, 0.5));
      fore.add(box(0.08, 0.06, 0.9, M.crimson, 0, -0.28, 0.5));
    } else {
      fore.add(box(0.32, 0.28, 0.34, M.mechDark, 0, -0.7, 0.04));
    }
  }
  torso.add(box(0.7, 0.6, 0.3, M.mechDark, 0, 0.7, -0.55));
  g.scale.setScalar(S);
  g.userData.heavy = heavy;
  g.userData.stomp = 0;
  return shadows(g);
}

export function animateMech(mech, dt) {
  if (!mech) return;
  mech.userData.stomp += dt * 4;
  const s = Math.sin(mech.userData.stomp) * 0.08;
  const legL = mech.getObjectByName('legL');
  const legR = mech.getObjectByName('legR');
  if (legL) legL.rotation.x = -0.18 + s;
  if (legR) legR.rotation.x = 0.22 - s;
}

export function buildDeckSlab(w, d, t = 1.05) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const r = 0.12;
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2);
  shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r);
  shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r);
  shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2.2, pos.getZ(i) / 2.2);
  const mesh = new THREE.Mesh(geo, [deckMat([1, 1]), M.side]);
  mesh.position.y = -t + 0.08;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  const stripe = CAUTION.clone();
  stripe.repeat.set(Math.max(2, w / 1.3), 1);
  const cautionMat = new THREE.MeshStandardMaterial({ map: stripe, metalness: 0.3, roughness: 0.6 });
  for (const z of [d / 2 - 0.26, -d / 2 + 0.26]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.03, 0.42), cautionMat);
    s.position.set(0, 0.02, z);
    s.receiveShadow = true;
    g.add(s);
  }
  const lip = box(w + 0.1, 0.12, d + 0.1, new THREE.MeshStandardMaterial({ color: 0x171c23, metalness: 0.8, roughness: 0.5 }), 0, -t - 0.02, 0);
  g.add(lip);
  const trim = new THREE.MeshStandardMaterial({ color: 0x7d8b9c, metalness: 0.85, roughness: 0.32 });
  g.add(box(w + 0.04, 0.06, 0.08, trim, 0, 0.02, d / 2));
  g.add(box(w + 0.04, 0.06, 0.08, trim, 0, 0.02, -d / 2));
  g.add(box(0.08, 0.06, d + 0.04, trim, w / 2, 0.02, 0));
  g.add(box(0.08, 0.06, d + 0.04, trim, -w / 2, 0.02, 0));
  const groove = box(Math.min(w * 0.55, 4.2), 0.04, 0.28, new THREE.MeshStandardMaterial({ color: 0x10141a, metalness: 0.6, roughness: 0.6 }), 0, 0.03, 0);
  const glow = box(
    Math.min(w * 0.52, 4.0),
    0.05,
    0.12,
    new THREE.MeshStandardMaterial({ color: 0x3fe0ff, emissive: 0x3fe0ff, emissiveIntensity: 2.0 }),
    0,
    0.04,
    0
  );
  g.add(groove, glow);
  return g;
}

export function buildRiftSeam(len = 12, height = 3.4) {
  const g = new THREE.Group();
  const RG = riftGradientTex();
  const mkSheet = (col, op, hgt, y, x = 0) => {
    const geo = new THREE.PlaneGeometry(len, hgt);
    geo.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: RG,
        color: col,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    m.position.set(x, y, 0);
    g.add(m);
  };
  mkSheet(0x2ec8ff, 0.72, height, height * 0.48, 0);
  mkSheet(0x7af0ff, 0.9, 1.15, 0.55, 0.04);
  mkSheet(0xffc857, 0.55, 1.7, 0.85, -0.05);
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.06, len),
    new THREE.MeshBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  seam.position.y = 0.05;
  g.add(seam);
  const goldSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.04, len),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  goldSeam.position.set(0.1, 0.06, 0);
  g.add(goldSeam);
  for (let i = 0; i < 28; i++) {
    const sp = sprite(i % 2 ? GLOW_CYAN : GLOW_GOLD, 0.22 + (i % 4) * 0.08, 0xffffff, 0.85);
    sp.position.set(((i % 5) - 2) * 0.08, 0.25 + (i % 9) * 0.28, (i / 28 - 0.5) * len);
    g.add(sp);
  }
  const pl = new THREE.PointLight(0x4fe0ff, 18, 10, 1.8);
  pl.position.y = 1.2;
  g.add(pl);
  g.userData.len = len;
  return g;
}

export function buildWeldScar(len = 10) {
  const g = new THREE.Group();
  const scar = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.05, len),
    new THREE.MeshStandardMaterial({ color: 0xffc857, emissive: 0xff8a1f, emissiveIntensity: 2.4, metalness: 0.35, roughness: 0.45 })
  );
  scar.position.y = 0.05;
  g.add(scar);
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.03, len * 0.96),
    new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glow.position.y = 0.06;
  g.add(glow);
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.04, len * 0.9),
    new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  core.position.y = 0.07;
  g.add(core);
  return g;
}

export function buildShaftHazardRing(radius) {
  const g = new THREE.Group();
  const stripe = CAUTION.clone();
  stripe.repeat.set(8, 1);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.45, 48),
    new THREE.MeshStandardMaterial({ map: stripe, metalness: 0.3, roughness: 0.55, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.1, 0.08, 32, 1, true),
    M.gunmetal
  );
  lip.position.y = -0.02;
  g.add(lip);
  return g;
}

export function buildElevatorLift() {
  const g = new THREE.Group();
  const plat = cyl(1.55, 1.65, 0.22, M.gunmetal, 24);
  plat.position.y = 0.12;
  g.add(plat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.07, 8, 40), M.green);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.26;
  g.add(ring);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.22, 32),
    new THREE.MeshStandardMaterial({ color: 0x9fffd0, emissive: 0x3dff9a, emissiveIntensity: 1.3 })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.25;
  g.add(disc);
  for (const s of [-1, 1]) {
    const post = cyl(0.1, 0.1, 3.2, M.steel, 10);
    post.position.set(s * 1.55, 1.6, -0.5);
    g.add(post);
    g.add(box(0.08, 2.8, 0.05, M.green, s * 1.55, 1.6, -0.38));
  }
  g.add(box(3.4, 0.32, 0.32, M.gunmetal, 0, 3.25, -0.5));
  const col = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.3, 4.0, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x3dff9a,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  col.position.y = 2.15;
  g.add(col);
  const gl = sprite(GLOW_GREEN, 4.2, 0xffffff, 0.55);
  gl.position.y = 1.1;
  g.add(gl);
  g.userData.label = 'LIFT';
  return shadows(g);
}

export function buildAirlock() {
  const g = new THREE.Group();
  g.add(box(0.45, 2.8, 0.5, M.gunmetal, -1.25, 1.4, 0));
  g.add(box(0.45, 2.8, 0.5, M.gunmetal, 1.25, 1.4, 0));
  g.add(box(2.95, 0.42, 0.5, M.gunmetal, 0, 2.95, 0));
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a4450, metalness: 0.8, roughness: 0.4 });
  g.add(box(1.1, 2.6, 0.16, doorMat, -0.56, 1.3, 0.05));
  g.add(box(1.1, 2.6, 0.16, doorMat, 0.56, 1.3, 0.05));
  g.add(box(0.07, 2.4, 0.05, M.green, 0, 1.3, 0.16));
  const gl = sprite(GLOW_GREEN, 3.6, 0xffffff, 0.4);
  gl.position.set(0, 1.4, 0.35);
  g.add(gl);
  g.userData.label = 'AIRLOCK';
  return shadows(g);
}
