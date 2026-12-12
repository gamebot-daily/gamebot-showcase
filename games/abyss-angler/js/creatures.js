import * as THREE from 'three';
import { SIZE_K } from './data.js?v=aa3-p5';

const geos = {};
function geo(key, make) {
  if (!geos[key]) geos[key] = make();
  return geos[key];
}
const sphere = () => geo('sph', () => new THREE.SphereGeometry(1, 14, 10));
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 8));
const cyl = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 7));

function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: o.roughness ?? 0.58,
    metalness: o.metalness ?? 0.06,
    emissive: o.emissive || '#000000',
    emissiveIntensity: o.emissive ? (o.emissiveIntensity ?? 0.85) : 0,
    flatShading: o.flat !== false,
    transparent: !!o.transparent,
    opacity: o.opacity ?? 1,
    depthWrite: o.depthWrite !== false,
    side: o.side || THREE.FrontSide
  });
}

function add(parent, geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(Math.max(0.001, sx), Math.max(0.001, sy), Math.max(0.001, sz));
  m.rotation.set(rx, ry, rz);
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function glowShell(parent, color, s) {
  const m = new THREE.Mesh(sphere(), new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  m.scale.setScalar(Math.max(0.05, s));
  parent.add(m);
  m.userData.base = m.scale.x;
  return m;
}

function eyes(parent, matW, matP, x, y, z, s) {
  add(parent, sphere(), matW, x, y, z, s, s, s);
  add(parent, sphere(), matW, x, y, -z, s, s, s);
  add(parent, sphere(), matP, x + s * 0.35, y, z + s * 0.45, s * 0.5, s * 0.5, s * 0.5);
  add(parent, sphere(), matP, x + s * 0.35, y, -z - s * 0.45, s * 0.5, s * 0.5, s * 0.5);
}

function tailFin(parent, material, L) {
  const pivot = new THREE.Group();
  pivot.position.set(-L * 0.42, 0, 0);
  parent.add(pivot);
  add(pivot, sphere(), material, -L * 0.12, L * 0.08, 0, L * 0.13, L * 0.2, L * 0.035, 0, 0, 0.45);
  add(pivot, sphere(), material, -L * 0.12, -L * 0.08, 0, L * 0.13, L * 0.2, L * 0.035, 0, 0, -0.45);
  return pivot;
}

function wag(pivot, time, phase, speed, amp) {
  const w = Math.sin(time * speed + phase);
  pivot.rotation.z = w * amp;
  pivot.rotation.y = w * amp * 0.45;
}

export function creatureBounds(sp) {
  const L = Math.max(0.2, (sp.size || 30) * SIZE_K);
  if (sp.shape === 'eel') return { half: L * 0.9, r: Math.max(0.2, L * 0.22) };
  if (sp.shape === 'sword') return { half: L * 0.62, r: Math.max(0.22, L * 0.24) };
  if (sp.shape === 'shark') return { half: L * 0.42, r: Math.max(0.22, L * 0.22) };
  if (sp.shape === 'ray') return { half: L * 0.2, r: Math.max(0.24, L * 0.46) };
  if (sp.shape === 'mine' || sp.shape === 'puffer') return { half: 0, r: Math.max(0.26, L * 0.46) };
  if (sp.shape === 'jelly') return { half: 0, r: Math.max(0.24, L * 0.44) };
  if (sp.shape === 'turtle') return { half: L * 0.05, r: Math.max(0.28, L * 0.4) };
  return { half: L * 0.08, r: Math.max(0.22, L * 0.36) };
}

export function buildCreature(sp, phase) {
  const L = Math.max(0.28, (sp.size || 30) * SIZE_K);
  const g = new THREE.Group();
  g.userData.phase = phase || 0;
  g.userData.radial = sp.shape === 'jelly' || sp.shape === 'mine';
  const c1 = std(sp.c1, { emissive: sp.glow, emissiveIntensity: sp.glow ? 0.45 : 0 });
  const c2 = std(sp.c2 || sp.c1, { emissive: sp.glow, emissiveIntensity: sp.glow ? 0.25 : 0 });
  const white = std('#f4fbff', { roughness: 0.4 });
  const pupil = std('#141820', { roughness: 0.5 });
  const finMat = sp.pat === 'yellowtail' ? std('#ffd23f') : c1;
  const ph = phase || 0;

  if (sp.shape === 'fish' || sp.shape === 'sword' || sp.shape === 'shark' || sp.shape === 'angler') {
    const tall = sp.tall ? 1.35 : 1;
    const long = sp.shape === 'shark' ? 1.25 : sp.shape === 'angler' ? 0.85 : 1;
    add(g, sphere(), c1, 0, 0, 0, L * 0.48 * long, L * 0.22 * tall, L * 0.18);
    add(g, sphere(), c2, L * 0.04, -L * 0.07, 0, L * 0.32 * long, L * 0.12, L * 0.14);
    const tail = tailFin(g, finMat, L * long);
    const dorsal = add(g, sphere(), c1, -L * 0.02, L * 0.2 * tall, 0, L * 0.12, L * 0.16, L * 0.04);
    eyes(g, white, pupil, L * 0.24 * long, L * 0.05, L * 0.12, Math.max(0.035, L * 0.07));
    if (sp.pat === 'stripes') {
      const ink = std('#1c2430');
      for (const p of [-0.12, 0.06, 0.22]) add(g, sphere(), ink, L * p, 0, 0, L * 0.05, L * 0.24 * tall, L * 0.2);
    }
    if (sp.pat === 'fangs') {
      const tooth = std('#f4f6f8', { roughness: 0.3 });
      for (let i = 0; i < 3; i++) add(g, cone(), tooth, L * (0.28 + i * 0.06), -L * 0.12, L * 0.04, L * 0.03, L * 0.1, L * 0.03);
    }
    if (sp.pat === 'dots') {
      const dot = std(sp.glow || '#c8fbff', { emissive: sp.glow || '#c8fbff', emissiveIntensity: 1.1 });
      for (let i = 0; i < 4; i++) add(g, sphere(), dot, L * (-0.2 + i * 0.14), -L * 0.08, L * 0.12, L * 0.035, L * 0.035, L * 0.035);
    }
    if (sp.pat === 'dome') {
      add(g, sphere(), new THREE.MeshStandardMaterial({
        color: '#d8fff4', transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0, depthWrite: false
      }), L * 0.18, L * 0.16, 0, L * 0.2, L * 0.16, L * 0.16);
    }
    if (sp.pat === 'tripod') {
      const leg = std(sp.c1);
      add(g, cyl(), leg, -L * 0.2, -L * 0.28, 0, L * 0.025, L * 0.45, L * 0.025);
      add(g, cyl(), leg, L * 0.05, -L * 0.28, L * 0.08, L * 0.025, L * 0.45, L * 0.025);
      add(g, cyl(), leg, L * 0.05, -L * 0.28, -L * 0.08, L * 0.025, L * 0.45, L * 0.025);
    }
    if (sp.shape === 'sword') {
      add(g, cone(), c1, L * 0.72, 0, 0, L * 0.06, L * 0.55, L * 0.06, 0, 0, -Math.PI / 2);
      add(g, sphere(), c1, -L * 0.05, L * 0.34, 0, L * 0.06, L * 0.22, L * 0.03);
    }
    if (sp.shape === 'shark') {
      add(g, cone(), c1, L * 0.02, L * 0.28, 0, L * 0.1, L * 0.28, L * 0.06);
      add(g, sphere(), c1, L * 0.12, -L * 0.02, L * 0.16, L * 0.16, L * 0.05, L * 0.1);
      add(g, sphere(), c1, L * 0.12, -L * 0.02, -L * 0.16, L * 0.16, L * 0.05, L * 0.1);
    }
    let lure = null;
    let bulb = null;
    if (sp.shape === 'angler') {
      lure = new THREE.Group();
      g.add(lure);
      add(lure, cyl(), c2, L * 0.15, L * 0.34, 0, L * 0.02, L * 0.28, L * 0.02);
      bulb = add(lure, sphere(), std(sp.glow || '#fff1a8', { emissive: sp.glow || '#fff1a8', emissiveIntensity: 1.4 }), L * 0.34, L * 0.48, 0, L * 0.09, L * 0.09, L * 0.09);
    }
    const shell = sp.glow ? glowShell(g, sp.glow, L * 0.55) : null;
    g.userData.tick = (time) => {
      wag(tail, time, ph, sp.shape === 'shark' ? 7 : 8.5, 0.55);
      dorsal.rotation.z = Math.sin(time * 4 + ph) * 0.12;
      if (lure) lure.rotation.z = Math.sin(time * 2.4 + ph) * 0.35;
      if (bulb) bulb.scale.setScalar(L * 0.09 * (1 + Math.sin(time * 6) * 0.15));
      if (shell) {
        const p = 1 + Math.sin(time * 3 + ph) * 0.08;
        shell.scale.setScalar(shell.userData.base * p);
      }
    };
  } else if (sp.shape === 'eel') {
    const segs = [];
    const n = 10;
    const len = L * 1.25;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = L * (0.22 - u * 0.1);
      const mat = i % 2 === 0 && sp.crest ? c2 : c1;
      const m = add(g, sphere(), mat, len * 0.45 - u * len, 0, 0, r, r * 0.85, r);
      segs.push(m);
    }
    eyes(g, white, pupil, len * 0.48, L * 0.02, L * 0.08, Math.max(0.03, L * 0.055));
    if (sp.crest) {
      for (let i = 0; i < 4; i++) add(g, cone(), c2, len * 0.3 - i * L * 0.12, L * 0.16, 0, L * 0.04, L * 0.18, L * 0.03);
    }
    const shell = sp.glow ? glowShell(g, sp.glow, L * 0.55) : null;
    g.userData.tick = (time) => {
      for (let i = 0; i < segs.length; i++) {
        const u = i / (segs.length - 1);
        segs[i].position.y = Math.sin(time * 6 + ph - u * 5) * L * 0.1 * u;
        segs[i].position.z = Math.cos(time * 5 + ph - u * 4) * L * 0.06 * u;
      }
      if (shell) shell.scale.setScalar(shell.userData.base * (1 + Math.sin(time * 3 + ph) * 0.06));
    };
  } else if (sp.shape === 'squid') {
    add(g, sphere(), c1, L * 0.1, 0, 0, L * 0.28, L * 0.16, L * 0.16);
    add(g, cone(), c2, L * 0.42, 0, 0, L * 0.1, L * 0.28, L * 0.08, 0, 0, -Math.PI / 2);
    const arms = [];
    for (let i = 0; i < 6; i++) {
      const arm = add(g, cyl(), c1, -L * 0.35, (i - 2.5) * L * 0.045, 0, L * 0.025, L * 0.55, L * 0.025, 0, 0, Math.PI / 2);
      arms.push(arm);
    }
    eyes(g, white, pupil, L * 0.02, L * 0.04, L * 0.12, Math.max(0.03, L * 0.06));
    g.userData.tick = (time) => {
      for (let i = 0; i < arms.length; i++) {
        arms[i].rotation.y = Math.sin(time * 5 + ph + i) * 0.4;
        arms[i].rotation.z = Math.PI / 2 + Math.sin(time * 4 + i) * 0.2;
      }
    };
  } else if (sp.shape === 'octo') {
    add(g, sphere(), c1, 0, L * 0.05, 0, L * 0.28, L * 0.24, L * 0.26);
    add(g, sphere(), c2, 0, L * 0.12, L * 0.08, L * 0.16, L * 0.12, L * 0.12);
    const arms = [];
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * 0.42;
      const arm = add(g, cyl(), c1, Math.sin(a) * L * 0.12, -L * 0.22, Math.cos(a) * L * 0.05, L * 0.035, L * 0.42, L * 0.035);
      arms.push(arm);
    }
    let earL = null;
    let earR = null;
    if (sp.ears) {
      earL = add(g, sphere(), c2, -L * 0.2, L * 0.22, 0, L * 0.12, L * 0.08, L * 0.05, 0, 0, 0.6);
      earR = add(g, sphere(), c2, L * 0.2, L * 0.22, 0, L * 0.12, L * 0.08, L * 0.05, 0, 0, -0.6);
    }
    eyes(g, white, pupil, L * 0.08, L * 0.08, L * 0.18, Math.max(0.035, L * 0.07));
    const shell = sp.glow ? glowShell(g, sp.glow, L * 0.55) : null;
    g.userData.tick = (time) => {
      for (let i = 0; i < arms.length; i++) arms[i].rotation.x = Math.sin(time * 3 + ph + i) * 0.35;
      if (earL) earL.rotation.z = 0.6 + Math.sin(time * 5 + ph) * 0.4;
      if (earR) earR.rotation.z = -0.6 - Math.sin(time * 5 + ph) * 0.4;
      if (shell) shell.scale.setScalar(shell.userData.base * (1 + Math.sin(time * 2.5) * 0.07));
    };
  } else if (sp.shape === 'ray') {
    add(g, sphere(), c1, L * 0.05, 0, 0, L * 0.28, L * 0.08, L * 0.22);
    const wingL = add(g, sphere(), c2, -L * 0.02, 0, L * 0.28, L * 0.22, L * 0.04, L * 0.38);
    const wingR = add(g, sphere(), c2, -L * 0.02, 0, -L * 0.28, L * 0.22, L * 0.04, L * 0.38);
    const tail = add(g, cyl(), c1, -L * 0.55, 0, 0, L * 0.02, L * 0.4, L * 0.02, 0, 0, Math.PI / 2);
    eyes(g, white, pupil, L * 0.22, L * 0.04, L * 0.08, Math.max(0.025, L * 0.04));
    const shell = sp.glow ? glowShell(g, sp.glow, L * 0.62) : null;
    g.userData.tick = (time) => {
      const f = Math.sin(time * 4 + ph) * 0.45;
      wingL.rotation.x = f;
      wingR.rotation.x = -f;
      tail.rotation.y = Math.sin(time * 5 + ph) * 0.3;
      if (shell) shell.scale.setScalar(shell.userData.base * (1 + Math.sin(time * 2) * 0.05));
    };
  } else if (sp.shape === 'turtle') {
    add(g, sphere(), c2, 0, -L * 0.02, 0, L * 0.34, L * 0.1, L * 0.28);
    add(g, sphere(), c1, 0, L * 0.04, 0, L * 0.3, L * 0.16, L * 0.24);
    add(g, sphere(), c2, L * 0.32, 0, 0, L * 0.12, L * 0.1, L * 0.1);
    const fl = [
      add(g, sphere(), c2, L * 0.08, 0, L * 0.22, L * 0.16, L * 0.04, L * 0.1),
      add(g, sphere(), c2, L * 0.08, 0, -L * 0.22, L * 0.16, L * 0.04, L * 0.1),
      add(g, sphere(), c2, -L * 0.16, -L * 0.02, L * 0.16, L * 0.1, L * 0.035, L * 0.08),
      add(g, sphere(), c2, -L * 0.16, -L * 0.02, -L * 0.16, L * 0.1, L * 0.035, L * 0.08)
    ];
    eyes(g, white, pupil, L * 0.4, L * 0.04, L * 0.06, Math.max(0.025, L * 0.035));
    g.userData.tick = (time) => {
      for (let i = 0; i < fl.length; i++) fl[i].rotation.y = Math.sin(time * 3 + ph + i) * 0.5;
    };
  } else if (sp.shape === 'jelly') {
    const bellMat = std(sp.c2 || sp.c1, {
      emissive: sp.glow || sp.c1,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      roughness: 0.15
    });
    const bell = add(g, sphere(), bellMat, 0, L * 0.05, 0, L * 0.42, L * 0.32, L * 0.42);
    const tent = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const t = add(g, cyl(), std(sp.c1, { emissive: sp.glow || sp.c1, emissiveIntensity: 0.4, transparent: true, opacity: 0.8, depthWrite: false }), Math.cos(a) * L * 0.12, -L * 0.28, Math.sin(a) * L * 0.12, L * 0.02, L * 0.55, L * 0.02);
      tent.push(t);
    }
    const shell = glowShell(g, sp.glow || sp.c2 || '#ffd0ea', L * 0.7);
    g.userData.tick = (time) => {
      const p = 1 + Math.sin(time * 2.2 + ph) * 0.08;
      bell.scale.set(L * 0.42 * p, L * 0.32 * (2 - p), L * 0.42 * p);
      for (let i = 0; i < tent.length; i++) {
        tent[i].rotation.x = Math.sin(time * 3 + ph + i) * 0.25;
        tent[i].rotation.z = Math.cos(time * 2.4 + i) * 0.25;
      }
      shell.scale.setScalar(shell.userData.base * p);
    };
  } else if (sp.shape === 'puffer') {
    const body = add(g, sphere(), c1, 0, 0, 0, L * 0.36, L * 0.32, L * 0.32);
    add(g, sphere(), c2, L * 0.06, L * 0.06, L * 0.08, L * 0.2, L * 0.16, L * 0.16);
    const spikes = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const b = (i % 2 === 0 ? 0.4 : -0.2);
      const s = add(g, cone(), c1, Math.cos(a) * L * 0.28, Math.sin(b) * L * 0.12, Math.sin(a) * L * 0.28, L * 0.04, L * 0.16, L * 0.04);
      s.lookAt(s.position.x * 2, s.position.y * 2, s.position.z * 2);
      spikes.push(s);
    }
    const tail = tailFin(g, c1, L * 0.7);
    eyes(g, white, pupil, L * 0.22, L * 0.06, L * 0.18, Math.max(0.04, L * 0.07));
    g.userData.tick = (time) => {
      wag(tail, time, ph, 7, 0.4);
      body.scale.set(L * 0.36, L * 0.32, L * 0.32);
      for (const s of spikes) s.visible = true;
    };
    g.userData.parts = { body, spikes };
  } else if (sp.shape === 'mine') {
    const body = std(sp.c1, { roughness: 0.72, metalness: 0.35 });
    add(g, sphere(), body, 0, 0, 0, L * 0.34, L * 0.34, L * 0.34);
    const spikeMat = std(sp.c2, { metalness: 0.4, roughness: 0.45 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const s = add(g, cone(), spikeMat, Math.cos(a) * L * 0.36, Math.sin(i) * L * 0.08, Math.sin(a) * L * 0.36, L * 0.05, L * 0.2, L * 0.05);
      s.lookAt(s.position.x * 2, s.position.y * 2, s.position.z * 2);
    }
    const chainMat = std('#6a707c', { metalness: 0.6, roughness: 0.35 });
    for (let i = 0; i < 3; i++) add(g, sphere(), chainMat, 0, L * (0.4 + i * 0.16), 0, L * 0.06, L * 0.08, L * 0.06);
    const lamp = add(g, sphere(), std('#ff3a3a', { emissive: '#ff2020', emissiveIntensity: 1.3 }), 0, L * 0.12, L * 0.22, L * 0.07, L * 0.07, L * 0.07);
    g.userData.tick = (time) => {
      const on = Math.sin(time * 6 + ph) > 0;
      lamp.material.emissiveIntensity = on ? 1.6 : 0.15;
      lamp.material.color.set(on ? '#ff4a4a' : '#4a1515');
    };
  }

  if (!g.userData.tick) g.userData.tick = () => {};
  g.traverse(obj => { obj.frustumCulled = false; });
  return g;
}
