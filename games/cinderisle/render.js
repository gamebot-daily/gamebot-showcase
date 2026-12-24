import * as THREE from 'three';

const TAU = Math.PI * 2;
const RINGS = 34;
const SEGS = 72;
const CONE_R = 42;
const SUMMIT_Y = 118;
const WATER_Y = 0;
const COAST_Y = 11;

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function angDelta(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04101c);
  scene.fog = new THREE.Fog(0x062033, 780, 2100);

  const camera = new THREE.PerspectiveCamera(37, 1, 1, 4000);
  const raycaster = new THREE.Raycaster();
  const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -18);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const proj = new THREE.Vector3();

  const hemi = new THREE.HemisphereLight(0x8fd4d0, 0x1a2830, 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 2.55);
  sun.position.set(-180, 240, 110);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 720;
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x5a90b0, 0.38);
  fill.position.set(90, 50, -80);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x3a6a88, 0.22);
  rim.position.set(40, 30, 140);
  scene.add(rim);

  const calderaLight = new THREE.PointLight(0xff8a28, 3.4, 120, 1.5);
  calderaLight.position.set(0, SUMMIT_Y + 6, 0);
  scene.add(calderaLight);

  const oceanGeo = new THREE.PlaneGeometry(2800, 2800, 48, 48);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanPos = oceanGeo.attributes.position;
  const oceanCols = new Float32Array(oceanPos.count * 3);
  for (let i = 0; i < oceanPos.count; i++) {
    const x = oceanPos.getX(i);
    const z = oceanPos.getZ(i);
    const d = Math.hypot(x, z);
    const near = 1 - smoothstep(150, 340, d);
    const mid = 1 - smoothstep(280, 780, d);
    const r = lerp(0.015, lerp(0.03, 0.07, near), mid);
    const g = lerp(0.05, lerp(0.22, 0.42, near), mid);
    const b = lerp(0.12, lerp(0.34, 0.48, near), mid);
    oceanCols[i * 3] = r;
    oceanCols[i * 3 + 1] = g;
    oceanCols[i * 3 + 2] = b;
  }
  oceanGeo.setAttribute('color', new THREE.BufferAttribute(oceanCols, 3));
  const ocean = new THREE.Mesh(
    oceanGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false })
  );
  ocean.position.y = WATER_Y;
  ocean.receiveShadow = true;
  scene.add(ocean);

  const shallowsGeo = new THREE.BufferGeometry();
  const shallowsPos = new Float32Array(SEGS * 2 * 3);
  const shallowsIdx = [];
  for (let s = 0; s < SEGS; s++) {
    const s1 = (s + 1) % SEGS;
    const a = s * 2;
    const b = s * 2 + 1;
    const c = s1 * 2;
    const d = s1 * 2 + 1;
    shallowsIdx.push(a, c, b, b, c, d);
  }
  shallowsGeo.setAttribute('position', new THREE.BufferAttribute(shallowsPos, 3));
  shallowsGeo.setIndex(shallowsIdx);
  const shallows = new THREE.Mesh(
    shallowsGeo,
    new THREE.MeshBasicMaterial({
      color: 0x2ec8b8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shallows.renderOrder = 1;
  scene.add(shallows);

  const terrainGeo = new THREE.BufferGeometry();
  const vertCount = (RINGS + 1) * SEGS;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEGS; s++) {
      const s1 = (s + 1) % SEGS;
      const a = r * SEGS + s;
      const b = r * SEGS + s1;
      const c = (r + 1) * SEGS + s;
      const d = (r + 1) * SEGS + s1;
      indices.push(a, b, c, b, d, c);
    }
  }
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.setIndex(indices);
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  );
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  terrain.frustumCulled = false;
  scene.add(terrain);

  const foamGroup = new THREE.Group();
  scene.add(foamGroup);
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xf7fcff, transparent: true, opacity: 0.92 });
  const foamBits = [];
  for (let i = 0; i < 144; i++) {
    const bit = new THREE.Mesh(new THREE.SphereGeometry(2.1, 6, 5), foamMat);
    bit.scale.set(1.85, 0.28, 0.72);
    foamGroup.add(bit);
    foamBits.push(bit);
  }

  const volcano = new THREE.Group();
  scene.add(volcano);
  buildVolcano(volcano);

  const smoke = [];
  for (let i = 0; i < 9; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(4.2 + i * 0.55, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xe4edf4,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    volcano.add(puff);
    smoke.push(puff);
  }

  const villageGroups = [makeVillage(), makeVillage()];
  villageGroups.forEach((g) => scene.add(g));

  const aimGroup = new THREE.Group();
  scene.add(aimGroup);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xffc43a });
  const beads = [];
  for (let i = 0; i < 18; i++) {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(3.3, 8, 6), beadMat);
    bead.visible = false;
    aimGroup.add(bead);
    beads.push(bead);
  }
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(7.2, 16, 7), new THREE.MeshBasicMaterial({ color: 0xffd56a }));
  arrow.visible = false;
  aimGroup.add(arrow);

  const crackGroup = new THREE.Group();
  scene.add(crackGroup);
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xff8a1c, depthTest: false });
  const crackGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc050,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    depthTest: false,
  });
  const crackSegs = [];
  const crackGlows = [];
  for (let i = 0; i < 12; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 13), crackMat);
    seg.visible = false;
    seg.renderOrder = 8;
    crackGroup.add(seg);
    crackSegs.push(seg);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 14), crackGlowMat);
    glow.visible = false;
    glow.renderOrder = 7;
    crackGroup.add(glow);
    crackGlows.push(glow);
  }

  const lavaGroup = new THREE.Group();
  scene.add(lavaGroup);
  const steamGroup = new THREE.Group();
  scene.add(steamGroup);
  const ridgeGroup = new THREE.Group();
  scene.add(ridgeGroup);
  const basaltGroup = new THREE.Group();
  scene.add(basaltGroup);

  const lavaMats = {
    crust: new THREE.MeshBasicMaterial({ color: 0x6a2408 }),
    body: new THREE.MeshBasicMaterial({ color: 0xff6410 }),
    core: new THREE.MeshBasicMaterial({ color: 0xfff2a8 }),
  };
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8fc,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const basaltMatA = new THREE.MeshLambertMaterial({ color: 0x1c1f24, flatShading: true });
  const basaltMatB = new THREE.MeshLambertMaterial({ color: 0x2b3038, flatShading: true });

  let displayAz = 0;
  let lastCoastSig = '';
  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  function buildVolcano(group) {
    const rock = new THREE.MeshLambertMaterial({ color: 0x2c3138, flatShading: true });
    const rockLit = new THREE.MeshLambertMaterial({ color: 0x3e4650, flatShading: true });
    const rockDark = new THREE.MeshLambertMaterial({ color: 0x2a3038, flatShading: true });

    const rings = 10;
    const segs = 14;
    const geo = new THREE.BufferGeometry();
    const pos = [];
    const col = [];
    const idx = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const y = lerp(22, SUMMIT_Y - 4, t);
      const rad = lerp(CONE_R + 6, 13.5, Math.pow(t, 0.92));
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * TAU;
        const ridge = 1 + Math.sin(a * 6 + t * 3.2) * 0.11 + (hash(s * 13 + r) - 0.5) * 0.05;
        const rr = rad * ridge;
        pos.push(Math.cos(a) * rr, y + (hash(s + r * 3) - 0.5) * 1.1, Math.sin(a) * rr);
        const shade = 0.9 + hash(s * 5 + r) * 0.28 + (Math.sin(a * 6) > 0 ? 0.12 : 0);
        col.push(0.28 * shade, 0.31 * shade, 0.35 * shade);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const s1 = (s + 1) % segs;
        const a = r * segs + s;
        const b = r * segs + s1;
        const c = (r + 1) * segs + s;
        const d = (r + 1) * segs + s1;
        idx.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const cone = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })
    );
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(CONE_R + 4, CONE_R + 12, 12, 14), rockDark);
    skirt.position.y = 16;
    skirt.castShadow = true;
    group.add(skirt);

    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(12.4, 2.8, 6, 16),
      new THREE.MeshLambertMaterial({ color: 0x16181c, flatShading: true })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = SUMMIT_Y - 2.2;
    group.add(rimMesh);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(10.2, 7.4, 5.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9a28 })
    );
    bowl.position.y = SUMMIT_Y - 4.2;
    group.add(bowl);

    const core = new THREE.Mesh(new THREE.CircleGeometry(7.2, 14), new THREE.MeshBasicMaterial({ color: 0xffe7a0 }));
    core.rotation.x = -Math.PI / 2;
    core.position.y = SUMMIT_Y - 1.2;
    group.add(core);

    const crackLineMat = new THREE.MeshBasicMaterial({ color: 0x3a1408 });
    for (let i = 0; i < 6; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 9.5), crackLineMat);
      const a = (i / 6) * TAU + 0.2;
      line.position.set(Math.cos(a) * 3.4, SUMMIT_Y - 1.0, Math.sin(a) * 3.4);
      line.rotation.y = -a;
      group.add(line);
    }
  }

  function makeCottage(buried, variant) {
    const g = new THREE.Group();
    const wallCol = buried ? 0x3a3c40 : variant === 1 ? 0xcfc4b0 : variant === 2 ? 0xd8c8ae : 0xe2d6c4;
    const roofCol = buried ? 0x45484c : variant === 1 ? 0x8e3a28 : variant === 2 ? 0xa3442c : 0xb24a32;
    const wall = new THREE.MeshLambertMaterial({ color: wallCol, flatShading: true });
    const roof = new THREE.MeshLambertMaterial({ color: roofCol, flatShading: true });
    const timber = new THREE.MeshLambertMaterial({ color: buried ? 0x2a2c30 : 0x6a4a32, flatShading: true });
    const w = variant === 2 ? 8.4 : 7.4;
    const d = variant === 1 ? 6.8 : 6.2;
    const h = variant === 0 ? 5.6 : 5.1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.45, d + 0.2), timber);
    beam.position.y = h * 0.55;
    g.add(beam);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 4.2, 4), roof);
    roofMesh.position.y = h + 1.8;
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.castShadow = true;
    g.add(roofMesh);
    if (!buried) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.28), new THREE.MeshBasicMaterial({ color: 0xffc45a }));
      win.position.set(0, h * 0.48, d * 0.5 + 0.1);
      g.add(win);
      const win2 = win.clone();
      win2.position.set(w * 0.28, h * 0.48, d * 0.5 + 0.1);
      g.add(win2);
      const halo = new THREE.PointLight(0xffb84a, 0.7, 18, 2);
      halo.position.set(0, h * 0.6, d * 0.55);
      g.add(halo);
    }
    return g;
  }

  function makeVillage() {
    const g = new THREE.Group();
    g.userData.buried = null;
    return g;
  }

  function rebuildVillage(group, buried) {
    while (group.children.length) {
      const ch = group.children.pop();
      ch.traverse?.((o) => {
        o.geometry?.dispose?.();
      });
    }
    const offsets = [
      [-11, 0, 1, 0],
      [1, 0, -6, 1],
      [12, 0, 2, 2],
      [4, 0, 9, 0],
    ];
    offsets.forEach((o, i) => {
      const c = makeCottage(buried, o[3]);
      c.position.set(o[0], 0, o[2]);
      c.scale.setScalar(2.55);
      c.rotation.y = (i - 1.5) * 0.22;
      group.add(c);
    });
    const dock = new THREE.Group();
    const plankMat = new THREE.MeshLambertMaterial({
      color: buried ? 0x3a342c : 0x6a4a30,
      flatShading: true,
    });
    for (let i = 0; i < 6; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 3.6), plankMat);
      plank.position.set(0, 0.5, 16 + i * 3.4);
      dock.add(plank);
    }
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 8, 5), plankMat);
    pile.position.set(0.8, -2.2, 34);
    dock.add(pile);
    group.add(dock);
    group.userData.buried = buried;
  }

  function coastNoise(angle) {
    return (
      Math.sin(angle * 2.2 + 0.4) * 18 +
      Math.sin(angle * 3.7 + 1.1) * 12 +
      Math.sin(angle * 6.3) * 7 +
      Math.cos(angle * 9.4 + 0.6) * 4.2 +
      (hash(Math.floor(((angle + TAU) % TAU) / TAU * 72) + 9) - 0.5) * 5
    );
  }

  function coastRadius(sim, angle) {
    const base = sim.coastAt(angle);
    return Math.max(78, base + coastNoise(angle) * (base / 150));
  }

  function ridgeBoost(sim, x, z) {
    let boost = 0;
    const ang = Math.atan2(z, x);
    const dist = Math.hypot(x, z);
    for (const r of sim.state.ridges) {
      const da = Math.abs(angDelta(ang, r.angle));
      if (da < r.width * 1.5 && Math.abs(dist - r.radius) < 12) {
        boost = Math.max(boost, 5.2 * (1 - da / (r.width * 1.5)));
      }
    }
    return boost;
  }

  function isBasalt(sim, angle, dist, coast) {
    const idx = sim.segIndex(angle);
    const basaltAmt = sim.state.coastBasalt[idx];
    if (basaltAmt > 1.0) {
      return dist > coast - 54 || dist > sim.BASE_RADIUS - 12;
    }
    if (sim.state.coastThin[idx] > 0 && basaltAmt > 1.0 && dist > coast - 46) return true;
    return false;
  }

  function terrainHeight(sim, x, z) {
    const dist = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const coast = coastRadius(sim, ang);
    if (dist >= coast) return WATER_Y - 2.2;
    if (dist < CONE_R) {
      const t = dist / CONE_R;
      return lerp(26, COAST_Y + 12, t);
    }
    const span = Math.max(10, coast - CONE_R);
    const u = clamp((dist - CONE_R) / span, 0, 1);
    const raw = lerp(COAST_Y + 14, COAST_Y, Math.pow(u, 0.72));
    const step = 2.15;
    let h = Math.round(raw / step) * step;
    h += Math.sin(ang * 5 + dist * 0.04) * 0.55;
    h += ridgeBoost(sim, x, z);
    const cliffStart = coast - 16;
    if (dist > cliffStart) {
      const c = (dist - cliffStart) / 16;
      h = lerp(h, WATER_Y + 1.1, Math.min(1, c * c));
    }
    return h;
  }

  function terrainColor(sim, x, z, h, out, oi) {
    const dist = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const coast = coastRadius(sim, ang);
    const idx = sim.segIndex(ang);
    let r;
    let g;
    let b;
    if (isBasalt(sim, ang, dist, coast)) {
      const shade = 0.82 + hash(idx * 3 + dist) * 0.22;
      r = 0.11 * shade;
      g = 0.122 * shade;
      b = 0.141 * shade;
    } else if (dist > coast - 18 || h < 3.2) {
      const sand = dist > coast - 8 || h < 2.2;
      r = sand ? 0.66 : 0.46;
      g = sand ? 0.54 : 0.4;
      b = sand ? 0.38 : 0.32;
    } else {
      const band = Math.floor(h / 2.1);
      const moss = band % 2 === 0;
      r = moss ? 0.27 : 0.4;
      g = moss ? 0.5 : 0.62;
      b = moss ? 0.2 : 0.26;
      const light = 0.86 + hash(idx + band) * 0.16;
      r *= light;
      g *= light;
      b *= light;
    }
    out[oi] = r;
    out[oi + 1] = g;
    out[oi + 2] = b;
  }

  function coastSignature(sim) {
    let s = `${sim.state.ridges.length}|`;
    for (let i = 0; i < sim.SEGMENTS; i += 2) {
      s +=
        sim.state.coast[i].toFixed(1) +
        ',' +
        sim.state.coastThin[i] +
        ',' +
        sim.state.coastBasalt[i].toFixed(1) +
        ';';
    }
    return s;
  }

  function updateTerrain(sim) {
    const sig = coastSignature(sim);
    if (sig === lastCoastSig) return;
    lastCoastSig = sig;
    for (let r = 0; r <= RINGS; r++) {
      const t = r / RINGS;
      for (let s = 0; s < SEGS; s++) {
        const ang = (s / SEGS) * TAU;
        const coast = coastRadius(sim, ang);
        const rad = coast * t;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        const y = r === RINGS ? WATER_Y - 0.4 : terrainHeight(sim, x, z);
        const vi = (r * SEGS + s) * 3;
        positions[vi] = x;
        positions[vi + 1] = y;
        positions[vi + 2] = z;
        terrainColor(sim, x, z, y, colors, vi);
      }
    }
    terrainGeo.attributes.position.needsUpdate = true;
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors.slice(), 3));
    terrainGeo.computeVertexNormals();
    terrainGeo.computeBoundingSphere();

    const sp = shallowsGeo.attributes.position.array;
    for (let s = 0; s < SEGS; s++) {
      const ang = (s / SEGS) * TAU;
      const coast = coastRadius(sim, ang);
      const inner = coast - 2;
      const outer = coast + 16;
      sp[s * 6] = Math.cos(ang) * inner;
      sp[s * 6 + 1] = WATER_Y + 0.18;
      sp[s * 6 + 2] = Math.sin(ang) * inner;
      sp[s * 6 + 3] = Math.cos(ang) * outer;
      sp[s * 6 + 4] = WATER_Y + 0.12;
      sp[s * 6 + 5] = Math.sin(ang) * outer;
    }
    shallowsGeo.attributes.position.needsUpdate = true;

    while (basaltGroup.children.length) {
      const ch = basaltGroup.children.pop();
      ch.geometry?.dispose?.();
    }
    for (let s = 0; s < SEGS; s += 2) {
      if (sim.state.coastBasalt[s] <= 1.0 && sim.state.coastThin[s] <= 0) continue;
      const ang = (s / SEGS) * TAU;
      const coast = coastRadius(sim, ang);
      const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(7.2 + (s % 3), 0), s % 4 ? basaltMatA : basaltMatB);
      const basaltPush = Math.max(sim.state.coastBasalt[s], sim.state.coast[s] - sim.BASE_RADIUS);
      const rad = Math.max(sim.BASE_RADIUS * 0.9, coast - 8 - basaltPush * 0.15);
      plate.position.set(Math.cos(ang) * rad, terrainHeight(sim, Math.cos(ang) * rad, Math.sin(ang) * rad) + 1.4, Math.sin(ang) * rad);
      plate.rotation.set(s * 0.3, ang, 0.4);
      plate.castShadow = true;
      basaltGroup.add(plate);
    }
  }

  function updateFoam(sim, time) {
    for (let i = 0; i < foamBits.length; i++) {
      const ang = (i / foamBits.length) * TAU;
      const rad = coastRadius(sim, ang) + 3.2 + Math.sin(time * 1.6 + i) * 0.8;
      const bob = Math.sin(time * 2.6 + i * 0.55) * 0.45;
      foamBits[i].position.set(Math.cos(ang) * rad, WATER_Y + 0.55 + bob, Math.sin(ang) * rad);
      foamBits[i].rotation.y = -ang;
      const sc = 0.9 + (i % 4) * 0.12 + Math.sin(time * 3.1 + i) * 0.08;
      foamBits[i].scale.set(2.05 * sc, 0.3, 0.78 * sc);
    }
  }

  function updateSmoke(time) {
    for (let i = 0; i < smoke.length; i++) {
      const p = smoke[i];
      const rise = (time * 7 + i * 4.8) % 36;
      p.position.set(
        Math.sin(time * 0.65 + i) * (2.4 + i * 0.55),
        SUMMIT_Y + 6 + rise,
        Math.cos(time * 0.48 + i) * (1.8 + i * 0.3)
      );
      p.material.opacity = 0.38 * (1 - rise / 36);
      p.scale.setScalar(0.75 + rise * 0.055);
    }
  }

  function updateVillages(sim) {
    sim.state.villages.forEach((v, i) => {
      const g = villageGroups[i];
      if (g.userData.buried !== v.buried || g.children.length === 0) rebuildVillage(g, v.buried);
      const x = Math.cos(v.angle) * v.dist;
      const z = Math.sin(v.angle) * v.dist;
      const y = terrainHeight(sim, x, z);
      g.position.set(x, y, z);
      g.rotation.y = -v.angle + Math.PI / 2;
    });
  }

  function clearGroup(group) {
    while (group.children.length) {
      const ch = group.children.pop();
      ch.geometry?.dispose?.();
    }
  }

  function updateRidges(sim) {
    if (ridgeGroup.children.length === sim.state.ridges.length) return;
    clearGroup(ridgeGroup);
    const mat = new THREE.MeshLambertMaterial({ color: 0x3a4630, flatShading: true });
    for (const r of sim.state.ridges) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(18, 4.4, 6.2), mat);
      const x = Math.cos(r.angle) * r.radius;
      const z = Math.sin(r.angle) * r.radius;
      mesh.position.set(x, terrainHeight(sim, x, z) + 2.1, z);
      mesh.rotation.y = -r.angle;
      mesh.castShadow = true;
      ridgeGroup.add(mesh);
    }
  }

  function updateLava(sim) {
    clearGroup(lavaGroup);
    for (const f of sim.state.flows) {
      for (let i = 0; i < f.parts.length; i++) {
        const pt = f.parts[i];
        const y = terrainHeight(sim, pt.x, pt.y) + 1.6;
        const w = Math.max(7.2, pt.w * 0.7);
        const crust = new THREE.Mesh(new THREE.BoxGeometry(w * 1.55, 1.8, w * 2.8), lavaMats.crust);
        crust.position.set(pt.x, y, pt.y);
        crust.rotation.y = f.angle + Math.sin(i * 0.7) * 0.12;
        lavaGroup.add(crust);
        const body = new THREE.Mesh(new THREE.BoxGeometry(w * 1.15, 2.1, w * 2.4), lavaMats.body);
        body.position.set(pt.x, y + 0.7, pt.y);
        body.rotation.y = crust.rotation.y;
        lavaGroup.add(body);
        const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 1.3, w * 1.45), lavaMats.core);
        core.position.set(pt.x, y + 1.15, pt.y);
        core.rotation.y = crust.rotation.y;
        lavaGroup.add(core);
      }
      if (f.hitSea && f.parts.length) {
        const last = f.parts[f.parts.length - 1];
        for (let k = 0; k < 6; k++) {
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(3.8 + (k % 3), 0),
            k % 2 ? basaltMatA : basaltMatB
          );
          const ox = Math.cos(f.angle + k) * (5 + k);
          const oz = Math.sin(f.angle + k * 1.3) * (3.5 + k * 0.6);
          rock.position.set(last.x + ox, WATER_Y + 2.6, last.y + oz);
          rock.rotation.set(k, k * 0.7, 0.3);
          rock.castShadow = true;
          lavaGroup.add(rock);
        }
      }
    }
  }

  function updateSteam(sim) {
    clearGroup(steamGroup);
    for (const s of sim.state.steams) {
      const a = 1 - s.t / s.life;
      for (let p = 0; p < 6; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(4.4 + p * 1.6, 7, 6), steamMat.clone());
        puff.material.opacity = a * (0.62 - p * 0.07);
        puff.position.set(
          s.x + Math.sin(s.t * 3 + p) * 3.4,
          terrainHeight(sim, s.x, s.y) + 5 + s.t * 12 + p * 4,
          s.y + Math.cos(s.t * 2 + p) * 2.4
        );
        steamGroup.add(puff);
      }
    }
  }

  function updateAim(sim, time) {
    const on = sim.state.aiming;
    arrow.visible = on;
    const flowR = on ? sim.flowReach(sim.state.pressure) : 0;
    const coastR = on ? sim.coastAt(sim.state.aimAngle) : 0;
    const reach = on ? Math.min(flowR, coastR + 18) : 0;
    const atCoast = on && flowR >= coastR - 4;
    const pulse = atCoast ? 1 + Math.sin(time * 7) * 0.14 : 1;
    if (atCoast) beadMat.color.setRGB(1, 0.78 + Math.sin(time * 7) * 0.1, 0.22);
    else beadMat.color.setHex(0xffc43a);
    const beadScale = (0.82 + sim.state.pressure / 220) * pulse;
    for (let i = 0; i < beads.length; i++) {
      const bead = beads[i];
      if (!on) {
        bead.visible = false;
        continue;
      }
      const t = (i + 1) / (beads.length + 1);
      const dist = 10 + t * reach;
      const x = Math.cos(sim.state.aimAngle) * dist;
      const z = Math.sin(sim.state.aimAngle) * dist;
      const y = Math.max(terrainHeight(sim, x, z), 10) + 3.4;
      bead.position.set(x, y, z);
      bead.visible = true;
      bead.scale.setScalar(beadScale);
    }
    if (on) {
      const x = Math.cos(sim.state.aimAngle) * (reach + 8);
      const z = Math.sin(sim.state.aimAngle) * (reach + 8);
      const y = Math.max(terrainHeight(sim, x, z), 8) + 3.6;
      arrow.position.set(x, y, z);
      arrow.lookAt(x + Math.cos(sim.state.aimAngle), y, z + Math.sin(sim.state.aimAngle));
      arrow.rotateX(Math.PI / 2);
      arrow.scale.setScalar((0.9 + sim.state.pressure / 180) * pulse);
    }
  }

  function crackWorld(sim) {
    const c = sim.state.crack;
    if (!c) return null;
    const pts = [];
    for (let i = 0; i < crackSegs.length; i++) {
      const t = i / (crackSegs.length - 1);
      const jag = Math.sin(i * 1.7 + c.angle * 5) * 5.5;
      const y = lerp(SUMMIT_Y - 8, 30, t);
      const coneT = clamp((y - 22) / (SUMMIT_Y - 26), 0, 1);
      const coneRad = lerp(CONE_R + 8, 14, coneT);
      const rad = coneRad + 3.5;
      const x = Math.cos(c.angle) * rad + Math.cos(c.angle + Math.PI / 2) * jag;
      const z = Math.sin(c.angle) * rad + Math.sin(c.angle + Math.PI / 2) * jag;
      pts.push({ x, y, z });
    }
    return pts;
  }

  function updateCrack(sim) {
    const pts = crackWorld(sim);
    if (!pts) {
      crackSegs.forEach((s) => {
        s.visible = false;
      });
      crackGlows.forEach((s) => {
        s.visible = false;
      });
      return null;
    }
    for (let i = 0; i < crackSegs.length; i++) {
      const seg = crackSegs[i];
      const glow = crackGlows[i];
      const p = pts[i];
      const n = pts[Math.min(pts.length - 1, i + 1)];
      const sc = sim.state.crack.highlight ? 1.28 : 1;
      seg.visible = true;
      glow.visible = true;
      seg.position.set(p.x, p.y, p.z);
      glow.position.set(p.x, p.y, p.z);
      seg.lookAt(n.x, n.y, n.z);
      glow.lookAt(n.x, n.y, n.z);
      seg.scale.setScalar(sc);
      glow.scale.setScalar(sc);
    }
    return pts[9];
  }

  function placeCamera(layout) {
    const target = ((layout.rotation || 0) * Math.PI) / 180;
    let diff = target - displayAz;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    displayAz += diff * 0.16;
    if (Math.abs(diff) < 0.002) displayAz = target;

    const elev = (47 * Math.PI) / 180;
    const aspect = cssW / Math.max(1, cssH);
    camera.aspect = aspect;
    camera.fov = 37;
    const islandDiam = 340;
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const portrait = cssH >= cssW;
    const widthFrac = portrait ? 0.8 : 0.52;
    const heightFrac = portrait ? 0.62 : 0.74;
    const distW = islandDiam / widthFrac / (2 * Math.tan(hFov / 2));
    const distH = islandDiam / heightFrac / (2 * Math.tan(vFov / 2));
    const dist = Math.max(distW, distH) * (portrait ? 1.04 : 1.14);

    const lookX = portrait ? (cssW < 380 ? 36 : 30) : 8;
    camera.position.set(
      Math.sin(displayAz) * Math.cos(elev) * dist,
      Math.sin(elev) * dist + 12,
      Math.cos(displayAz) * Math.cos(elev) * dist
    );
    camera.lookAt(lookX, 8, 0);
    camera.updateProjectionMatrix();
  }

  function worldToScreen(x, y, z) {
    proj.set(x, y, z).project(camera);
    return {
      x: (proj.x * 0.5 + 0.5) * cssW,
      y: (-proj.y * 0.5 + 0.5) * cssH,
    };
  }

  function screenToWorld(sx, sy) {
    ndc.x = (sx / cssW) * 2 - 1;
    ndc.y = -(sy / cssH) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const ok = raycaster.ray.intersectPlane(aimPlane, hit);
    if (!ok) return { x: 0, z: 0 };
    return { x: hit.x, z: hit.z };
  }

  function screenToAimAngle(sx, sy) {
    const w = screenToWorld(sx, sy);
    return Math.atan2(w.z, w.x);
  }

  function resize(cw, ch, devicePixelRatio = 1) {
    dpr = Math.min(devicePixelRatio, 2);
    cssW = cw;
    cssH = ch;
    renderer.setPixelRatio(dpr);
    renderer.setSize(cw, ch, false);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    sampleCanvas.width = Math.floor(cw * dpr);
    sampleCanvas.height = Math.floor(ch * dpr);
  }

  function render(sim, layout, time) {
    if (layout.w !== cssW || layout.h !== cssH) resize(layout.w, layout.h, dpr);
    updateTerrain(sim);
    updateFoam(sim, time);
    updateSmoke(time);
    updateVillages(sim);
    updateRidges(sim);
    updateLava(sim);
    updateSteam(sim);
    updateAim(sim, time);
    const crackMid = updateCrack(sim);
    placeCamera(layout);
    calderaLight.intensity = 3.1 + Math.sin(time * 3.2) * 0.45;
    renderer.render(scene, camera);

    let crackHit = null;
    if (crackMid) {
      const scr = worldToScreen(crackMid.x, crackMid.y + 16, crackMid.z);
      crackHit = { screenX: scr.x, screenY: scr.y, tapRadius: 26, world: crackMid };
    }
    return { crackHit };
  }

  function islandScreenSpan(sim) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < sim.SEGMENTS; i++) {
      const ang = (i / sim.SEGMENTS) * TAU;
      const rad = coastRadius(sim, ang);
      const p = worldToScreen(Math.cos(ang) * rad, 2, Math.sin(ang) * rad);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const summit = worldToScreen(0, SUMMIT_Y + 10, 0);
    minY = Math.min(minY, summit.y);
    return { w: maxX - minX, h: maxY - minY, left: minX, right: maxX, top: minY, bottom: maxY };
  }

  function grabPixels() {
    sampleCtx.drawImage(canvas, 0, 0, sampleCanvas.width, sampleCanvas.height);
  }

  function sampleAt(sx, sy) {
    const x = Math.max(0, Math.min(sampleCanvas.width - 1, Math.floor(sx * dpr)));
    const y = Math.max(0, Math.min(sampleCanvas.height - 1, Math.floor(sy * dpr)));
    return sampleCtx.getImageData(x, y, 1, 1).data;
  }

  function sampleCalderaContrast() {
    grabPixels();
    const rimPt = worldToScreen(0, SUMMIT_Y - 1, 0);
    const cone = worldToScreen(22, 52, 12);
    let calB = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const a = sampleAt(rimPt.x + dx, rimPt.y + dy);
        calB = Math.max(calB, a[0] + a[1] + a[2]);
      }
    }
    const b = sampleAt(cone.x, cone.y);
    return { calderaBright: calB, coneBright: b[0] + b[1] + b[2], contrast: calB - (b[0] + b[1] + b[2]) };
  }

  function sampleAimLinePixels(layout, rotation, sim) {
    if (!sim?.state?.aiming) return 0;
    grabPixels();
    const flowR = sim.flowReach(sim.state.pressure);
    const coastR = sim.coastAt(sim.state.aimAngle);
    const reach = Math.min(flowR, coastR + 18);
    let hits = 0;
    for (let i = 0; i < beads.length; i++) {
      const t = (i + 1) / (beads.length + 1);
      const dist = 10 + t * reach;
      const x = Math.cos(sim.state.aimAngle) * dist;
      const z = Math.sin(sim.state.aimAngle) * dist;
      const y = Math.max(terrainHeight(sim, x, z), 10) + 3.4;
      const p = worldToScreen(x, y, z);
      let best = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const d = sampleAt(p.x + dx, p.y + dy);
          if (d[0] > 130 && d[1] > 80 && d[0] > d[2] + 40) best = 1;
        }
      }
      hits += best;
    }
    void layout;
    void rotation;
    return hits;
  }

  return {
    resize,
    render,
    screenToAimAngle,
    screenToWorld,
    worldToScreen,
    sampleCalderaContrast,
    sampleAimLinePixels,
    islandScreenSpan,
    debugCam: () => ({
      pos: camera.position.toArray(),
      cssW,
      cssH,
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
    }),
    CALDERA_Y: SUMMIT_Y,
  };
}
