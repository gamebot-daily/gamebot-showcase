import * as THREE from './vendor/three.module.min.js';
import { emberParticleTex, glowSprite } from './textures.js?v=shear-ch1-6';
import {
  buildKael,
  animateKael,
  buildMissile,
  buildTurret,
  buildLaserEmitter,
  buildLaserBeam,
  buildEnforcer,
  animateMech,
  buildDeckSlab,
  buildRiftSeam,
  buildWeldScar,
  buildShaftHazardRing,
  buildElevatorLift,
  buildAirlock,
} from './models.js?v=shear-ch1-6';

const GLOW_ORANGE = glowSprite('rgba(255,240,200,1)', 'rgba(255,130,30,0.75)');
const GLOW_GOLD = glowSprite('rgba(255,250,220,1)', 'rgba(255,200,87,0.8)');

function envTexture(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x1a2230);
  const add = (col, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  add(0xffffff, 0, 10, 0, 8, 8);
  add(0x5fd8ff, -10, 2, 4, 6, 10);
  add(0xff9a40, 0, -10, 0, 14, 14);
  add(0x8899bb, 10, 3, -6, 6, 8);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.04).texture;
  pm.dispose();
  return t;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0f18);
  scene.fog = new THREE.Fog(0x0a0f18, 78, 150);
  scene.environment = envTexture(renderer);

  let viewAspect = 1;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const camFollow = { x: -1.5, z: 0 };
  let camSnapNext = true;
  let roomFraming = { minX: -9, maxX: 6, minZ: -8, maxZ: 8, cx: -1.5, cz: 0, span: 15 };
  let kaelRing = null;
  let kaelRingPulse = 0;
  const tapPulses = [];

  const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x3a2214, 1.0);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dc, 3.0);
  key.position.set(-7, 16, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -16;
  key.shadow.camera.right = 16;
  key.shadow.camera.top = 16;
  key.shadow.camera.bottom = -16;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 50;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x4fd8ff, 1.6);
  rim.position.set(6, 7, -14);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.5);
  fill.position.set(10, 6, 10);
  scene.add(fill);

  const roomRoot = new THREE.Group();
  scene.add(roomRoot);
  makeBackdrop(scene);
  const embers = makeEmbers(scene);
  const shaftTurbines = [];

  let kaelMesh = null;
  const entityMeshes = { missiles: [], turrets: [], mechs: [], lasers: [], slabs: [], rift: null, weld: null };
  let conduitMeshes = [];
  let liftMesh = null;
  let airlockMesh = null;
  let tutorialGroup = null;
  let guideAnimT = 0;
  let shearPreviewMesh = null;
  let shearPreviewSparks = [];
  let shearPreviewT = 0;

  function updateRoomFraming(sim) {
    const st = sim?.state;
    if (!st?.slabs?.length) return;
    let minX = 1e9;
    let maxX = -1e9;
    let minZ = 1e9;
    let maxZ = -1e9;
    for (const s of st.slabs) {
      minX = Math.min(minX, s.x - s.w / 2);
      maxX = Math.max(maxX, s.x + s.w / 2);
      minZ = Math.min(minZ, s.z - s.d / 2);
      maxZ = Math.max(maxZ, s.z + s.d / 2);
    }
    const rd = st.roomData;
    if (rd?.airlock) {
      minX = Math.min(minX, rd.airlock.x - 2);
      maxX = Math.max(maxX, rd.airlock.x + 2);
      minZ = Math.min(minZ, rd.airlock.z - 2);
      maxZ = Math.max(maxZ, rd.airlock.z + 2);
    }
    if (rd?.elevator) {
      minX = Math.min(minX, rd.elevator.x - 2);
      maxX = Math.max(maxX, rd.elevator.x + 2);
      minZ = Math.min(minZ, rd.elevator.z - 2);
      maxZ = Math.max(maxZ, rd.elevator.z + 2);
    }
    if (rd?.reactorShaft) {
      const rs = rd.reactorShaft;
      minX = Math.min(minX, rs.x - rs.w / 2 - 1);
      maxX = Math.max(maxX, rs.x + rs.w / 2 + 1);
      minZ = Math.min(minZ, rs.z - rs.d / 2 - 1);
      maxZ = Math.max(maxZ, rs.z + rs.d / 2 + 1);
    }
    minX -= 0.8;
    maxX += 0.8;
    minZ -= 0.8;
    maxZ += 0.8;
    roomFraming = {
      minX,
      maxX,
      minZ,
      maxZ,
      cx: (minX + maxX) / 2,
      cz: (minZ + maxZ) / 2,
      span: Math.max(maxX - minX, maxZ - minZ),
    };
  }

  function clampCamTarget(x, z) {
    const padX = (roomFraming.maxX - roomFraming.minX) * 0.2;
    const padZ = (roomFraming.maxZ - roomFraming.minZ) * 0.2;
    return {
      x: Math.max(roomFraming.minX + padX, Math.min(roomFraming.maxX - padX, x)),
      z: Math.max(roomFraming.minZ + padZ, Math.min(roomFraming.maxZ - padZ, z)),
    };
  }

  function portraitAnchor(sim) {
    const spanX = roomFraming.maxX - roomFraming.minX;
    let x = roomFraming.cx + spanX * 0.14;
    let z = roomFraming.cz;
    const k = sim?.state?.kael;
    if (k) {
      x = k.x * 0.48 + x * 0.52;
      z = k.z * 0.38 + z * 0.62;
    }
    return clampCamTarget(x, z);
  }

  function snapPortraitCam(sim) {
    if (!sim) return;
    updateRoomFraming(sim);
    const a = portraitAnchor(sim);
    camFollow.x = a.x;
    camFollow.z = a.z;
    camSnapNext = false;
    if (viewAspect < 1) frameCamera(camera, a);
  }

  function frameCamera(cam, portraitTarget) {
    const aspect = viewAspect || 1;
    cam.aspect = aspect;
    if (aspect < 1) {
      cam.fov = 54;
      const vHalf = (cam.fov * Math.PI) / 360;
      const hHalf = Math.atan(Math.tan(vHalf) * Math.max(aspect, 0.42));
      const horizFit = (roomFraming.maxX - roomFraming.minX) * 0.58;
      const distByWidth = horizFit / (2 * Math.tan(hHalf));
      const dist = Math.max(14, Math.min(26, distByWidth * 1.17));
      const tgt = portraitTarget || portraitAnchor(null);
      cam.lookAt(tgt.x, -0.08, tgt.z);
      cam.position.set(tgt.x + 0.45, dist * 0.9, tgt.z + dist * 0.62);
    } else {
      cam.fov = 36;
      cam.position.set(0.4, 19.2, 21.6);
      cam.lookAt(-0.2, -0.2, 0.35);
    }
    cam.updateProjectionMatrix();
  }

  function makeKaelFloorRing() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3fe0ff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 36), mat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.03;
    g.add(inner);
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 36), mat.clone());
    outer.material.opacity = 0.45;
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.028;
    g.add(outer);
    g.userData.inner = inner;
    g.userData.outer = outer;
    return g;
  }

  function spawnTapPulse(wx, wz) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3fe0ff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.42, 32), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx, 0.055, wz);
    roomRoot.add(ring);
    tapPulses.push({ mesh: ring, age: 0, life: 0.65 });
  }

  frameCamera(camera);

  function resize(w, h) {
    viewAspect = w / Math.max(h, 1);
    if (viewAspect < 1 && !camSnapNext) {
      frameCamera(camera, clampCamTarget(camFollow.x, camFollow.z));
    } else {
      frameCamera(camera);
    }
    renderer.setSize(w, h, false);
  }

  function clearRoom() {
    while (roomRoot.children.length) roomRoot.remove(roomRoot.children[0]);
    entityMeshes.missiles = [];
    entityMeshes.turrets = [];
    entityMeshes.mechs = [];
    entityMeshes.lasers = [];
    entityMeshes.slabs = [];
    entityMeshes.rift = null;
    entityMeshes.weld = null;
    conduitMeshes = [];
    kaelMesh = null;
    clearShearPreview();
    kaelRing = null;
    liftMesh = null;
    airlockMesh = null;
    tutorialGroup = null;
    shaftTurbines.length = 0;
    for (const p of tapPulses) p.mesh.parent?.remove(p.mesh);
    tapPulses.length = 0;
    camSnapNext = true;
  }

  function addChasmBox(x, z, w, d, depth = 9) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, metalness: 0.7, roughness: 0.6, side: THREE.DoubleSide });
    const mk = (ww, hh, px, py, pz, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), wallMat);
      m.position.set(px, py, pz);
      m.rotation.y = ry;
      m.receiveShadow = true;
      g.add(m);
    };
    mk(w, depth, 0, -depth / 2, -d / 2, 0);
    mk(w, depth, 0, -depth / 2, d / 2, 0);
    mk(d, depth, -w / 2, -depth / 2, 0, Math.PI / 2);
    mk(d, depth, w / 2, -depth / 2, 0, Math.PI / 2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff6a10, emissiveIntensity: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -depth;
    g.add(floor);
    addTurbine(g, 0, 0, Math.min(w, d) * 0.42, depth);
    roomRoot.add(g);
  }

  function addTurbine(parent, x, z, R, depth) {
    const tg = new THREE.Group();
    tg.position.set(x, -depth + 0.35, z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(R, 0.18, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x232932, metalness: 0.75, roughness: 0.5 })
    );
    ring.rotation.x = Math.PI / 2;
    tg.add(ring);
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.66, 0.1, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff8a1f, emissiveIntensity: 2.6 })
    );
    ring2.rotation.x = Math.PI / 2;
    tg.add(ring2);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(R * 0.32, R * 0.4, 1.0, 24),
      new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffb040, emissiveIntensity: 4 })
    );
    tg.add(core);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bl = new THREE.Mesh(
        new THREE.BoxGeometry(R * 0.62, 0.08, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x5a3a22, metalness: 0.8, roughness: 0.4, emissive: 0xff7a1a, emissiveIntensity: 0.7 })
      );
      bl.position.set(Math.cos(a) * R * 0.55, 0.1, Math.sin(a) * R * 0.55);
      bl.rotation.y = -a;
      tg.add(bl);
      shaftTurbines.push(bl);
    }
    parent.add(tg);
    shaftTurbines.push(ring2);
    const gl = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: GLOW_ORANGE, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    gl.scale.set(R * 3.2, R * 3.2, 1);
    gl.position.set(x, -depth + 1.2, z);
    parent.add(gl);
    const pl = new THREE.PointLight(0xff8a2a, 48, 20, 1.6);
    pl.position.set(x, -Math.min(depth - 1.2, 3.2), z);
    parent.add(pl);
    const pl2 = new THREE.PointLight(0xff9a3a, 14, 12, 1.6);
    pl2.position.set(x, -1.1, z);
    parent.add(pl2);
    for (let i = 0; i < 22; i++) {
      const e = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: GLOW_GOLD, color: 0xffb050, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const sc = 0.12 + (i % 5) * 0.04;
      e.scale.set(sc, sc, 1);
      e.position.set(x + ((i * 17) % 10) / 10 * R - R * 0.5, -depth + 0.8 + (i % 8) * 0.7, z + ((i * 11) % 10) / 10 * R - R * 0.5);
      parent.add(e);
    }
  }

  function buildChasm(data) {
    shaftTurbines.length = 0;
    for (const ch of data.chasms || []) addChasmBox(ch.x, ch.z, ch.w, ch.d, 8.5);
    if (data.reactorShaft) {
      const rs = data.reactorShaft;
      const radius = Math.min(rs.w, rs.d) * 0.28;
      const g = new THREE.Group();
      const ring = buildShaftHazardRing(radius);
      ring.position.set(rs.x, 0, rs.z);
      g.add(ring);
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.05, radius, 8.6, 36, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x1b2028, metalness: 0.7, roughness: 0.6, side: THREE.BackSide })
      );
      pit.position.set(rs.x, -4.3, rs.z);
      g.add(pit);
      addTurbine(g, rs.x, rs.z, radius * 0.78, 8.4);
      roomRoot.add(g);
    }
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x07090e, roughness: 1 })
    );
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.y = -10;
    roomRoot.add(abyss);
  }

  function slabWorld(s) {
    return {
      x: s.x + (s.slideOff || 0) * (s.slideAxis === 'x' ? 1 : 0),
      z: s.z + (s.slideOff || 0) * (s.slideAxis === 'z' ? 1 : 0),
    };
  }

  function syncRoom(sim) {
    const st = sim.state;
    if (!st.roomData) return;
    if (roomRoot.children.length === 0) {
      clearRoom();
      buildChasm(st.roomData);
      for (const s of st.slabs) {
        const slab = buildDeckSlab(s.w, s.d);
        slab.position.set(s.x, 0, s.z);
        slab.userData.id = s.id;
        roomRoot.add(slab);
        entityMeshes.slabs.push({ mesh: slab, data: s });
      }
      kaelMesh = buildKael();
      roomRoot.add(kaelMesh);
      kaelRing = makeKaelFloorRing();
      kaelMesh.add(kaelRing);
      for (const t of st.turrets) {
        const m = buildTurret();
        m.position.set(t.x, 0, t.z);
        roomRoot.add(m);
        entityMeshes.turrets.push({ mesh: m, data: t });
      }
      for (const m of st.mechs) {
        const me = buildEnforcer(m.heavy);
        me.position.set(m.x, 0, m.z);
        roomRoot.add(me);
        entityMeshes.mechs.push({ mesh: me, data: m });
      }
      for (const l of st.lasers) {
        const em = buildLaserEmitter();
        em.position.set(l.x, 0, l.z);
        em.rotation.y = l.angle || 0;
        roomRoot.add(em);
        const beam = buildLaserBeam(l.len || 14);
        beam.position.set(l.x, 1.35, l.z);
        beam.rotation.y = l.angle || 0;
        beam.visible = false;
        roomRoot.add(beam);
        entityMeshes.lasers.push({ mesh: em, beam, data: l });
      }
      if (st.roomData.conduit) {
        const lit = st.conduitAligned;
        const c = st.roomData.conduit;
        for (const part of [c.partA, c.partB]) {
          const tube = new THREE.Mesh(
            new THREE.BoxGeometry(part.w, 0.08, 0.22),
            new THREE.MeshStandardMaterial({
              color: lit ? 0x3dff9a : 0xff8a1f,
              emissive: lit ? 0x3dff9a : 0xff8a1f,
              emissiveIntensity: lit ? 2.0 : 1.4,
            })
          );
          tube.position.set(part.x, 0.08, part.z);
          roomRoot.add(tube);
          conduitMeshes.push(tube);
        }
      }
      if (st.roomData.airlock) {
        airlockMesh = buildAirlock();
        roomRoot.add(airlockMesh);
      }
      if (st.roomData.blastDoor) addDoor(st.roomData.blastDoor, st.doorOpen);
      if (st.roomData.elevator) {
        liftMesh = buildElevatorLift();
        roomRoot.add(liftMesh);
      }
    }

    if (kaelMesh) {
      kaelMesh.position.set(st.kael.x, 0.02, st.kael.z);
      const mx = st.kael.mx ?? 0;
      const mz = st.kael.mz ?? 0;
      const dx = st.kael.tx - st.kael.x;
      const dz = st.kael.tz - st.kael.z;
      if (Math.hypot(mx, mz) > 0.12) {
        kaelMesh.rotation.y = Math.atan2(mx, mz);
      } else if (Math.hypot(dx, dz) > 0.2) {
        kaelMesh.rotation.y = Math.atan2(dx, dz);
      }
      animateKael(kaelMesh, 0.016, st.kael.moving);
    }

    for (const { mesh, data: s } of entityMeshes.slabs) {
      const p = slabWorld(s);
      mesh.position.set(p.x, 0, p.z);
      let showRim = false;
      if (st.riftActive && st.cut) {
        const c = st.cut;
        const sd = (p.x - c.cx) * c.nx + (p.z - c.cz) * c.nz;
        const onSide = st.slide.side === 'A' ? sd > 0 : sd <= 0;
        showRim = onSide && (st.slide?.dragging || Math.abs(st.slide?.dist || 0) > 1);
      }
      if (showRim) {
        if (!mesh.userData.slideRim) {
          const rimG = new THREE.Group();
          const pulseMat = new THREE.MeshBasicMaterial({
            color: 0x5cf4ff,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.BackSide,
          });
          const bw = s.w + 0.22;
          const bd = s.d + 0.22;
          const rimBox = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, bd), pulseMat);
          rimBox.position.y = 0.42;
          rimG.add(rimBox);
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowSprite('rgba(200,255,255,1)', 'rgba(63,224,255,0.85)'),
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          sp.scale.set(s.w * 0.55, s.d * 0.55, 1);
          sp.position.y = 0.55;
          rimG.add(sp);
          rimG.name = 'slideRim';
          mesh.add(rimG);
          mesh.userData.slideRim = rimG;
        }
        mesh.userData.slideRim.visible = true;
        const pulse = 0.82 + Math.sin(guideAnimT * 7) * 0.18;
        mesh.userData.slideRim.scale.set(pulse, 1, pulse);
      } else if (mesh.userData.slideRim) {
        mesh.userData.slideRim.visible = false;
      }
    }

    updateShearPreview(st);

    syncList(entityMeshes.turrets, st.turrets, (t) => {
      const m = buildTurret();
      m.position.set(t.x, 0, t.z);
      roomRoot.add(m);
      return m;
    });

    const missLen = st.missiles.filter((m) => m.alive).length;
    while (entityMeshes.missiles.length < missLen) {
      const m = buildMissile();
      roomRoot.add(m);
      entityMeshes.missiles.push({ mesh: m });
    }
    let mi = 0;
    for (const md of st.missiles) {
      if (!md.alive) continue;
      const em = entityMeshes.missiles[mi++];
      if (em) {
        em.mesh.visible = true;
        em.mesh.position.set(md.x, 0.85, md.z);
        em.mesh.lookAt(st.kael.x, 0.85, st.kael.z);
      }
    }
    for (; mi < entityMeshes.missiles.length; mi++) entityMeshes.missiles[mi].mesh.visible = false;

    for (const { mesh, data: m } of entityMeshes.mechs) {
      if (!m.alive) {
        if (m.falling && (m.fallY || 0) > -2.4) {
          mesh.visible = true;
          mesh.position.set(m.x, 0.02 + (m.fallY || 0), m.z);
          mesh.rotation.x = Math.min(0.7, -(m.fallY || 0) * 0.12);
        } else {
          mesh.visible = false;
        }
        continue;
      }
      mesh.visible = true;
      mesh.position.set(m.x, 0.02, m.z);
      animateMech(mesh, 0.016);
    }

    for (const { beam, data: l } of entityMeshes.lasers) {
      beam.visible = !!l.firing;
      if (l.firing) {
        const sweep = Math.sin((l.sweepT || 0) * 4) * 0.18;
        beam.rotation.y = (l.angle || 0) + sweep;
      }
    }

    if (st.cut && st.riftActive) {
      const c = st.cut;
      const span = Math.max(8, Math.hypot(c.x2 - c.x1, c.z2 - c.z1) + 3);
      if (!entityMeshes.rift) {
        entityMeshes.rift = buildRiftSeam(span, 3.2);
        roomRoot.add(entityMeshes.rift);
      }
      entityMeshes.rift.visible = true;
      entityMeshes.rift.position.set(c.cx, 0, c.cz);
      entityMeshes.rift.rotation.y = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
    } else if (entityMeshes.rift) entityMeshes.rift.visible = false;

    if (st.weldScarActive && st.cut) {
      const c = st.cut;
      const span = Math.max(8, Math.hypot(c.x2 - c.x1, c.z2 - c.z1) + 2);
      if (!entityMeshes.weld) {
        entityMeshes.weld = buildWeldScar(span);
        roomRoot.add(entityMeshes.weld);
      }
      entityMeshes.weld.visible = true;
      entityMeshes.weld.position.set(c.cx, 0.02, c.cz);
      entityMeshes.weld.rotation.y = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
    } else if (entityMeshes.weld) entityMeshes.weld.visible = false;

    if (st.conduitAligned) {
      for (const t of conduitMeshes) {
        t.material.emissive.setHex(0x3dff9a);
        t.material.color.setHex(0x3dff9a);
        t.material.emissiveIntensity = 2.1;
      }
    }

    updateExitMarkers(st);
    updateRoomFraming(sim);
    if (camSnapNext && viewAspect < 1) snapPortraitCam(sim);
    else if (viewAspect >= 1) frameCamera(camera);
  }

  function clearShearPreview() {
    if (shearPreviewMesh) {
      roomRoot.remove(shearPreviewMesh);
      shearPreviewMesh.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
          else n.material.dispose();
        }
      });
      shearPreviewMesh = null;
    }
    for (const sp of shearPreviewSparks) {
      if (sp.parent) sp.parent.remove(sp);
      sp.material?.dispose();
    }
    shearPreviewSparks = [];
  }

  function previewCutEndpoints(p) {
    if (!p) return null;
    const dx = p.x2 - p.x1;
    const dz = p.z2 - p.z1;
    const ah = Math.abs(p.screenDx ?? dx);
    const av = Math.abs(p.screenDy ?? dz);
    let x1 = p.x1;
    let z1 = p.z1;
    let x2 = p.x2;
    let z2 = p.z2;
    if (p.screenDx != null && p.screenDy != null) {
      if (ah >= av * 1.15) {
        const z = (z1 + z2) / 2;
        let xMin = Math.min(x1, x2);
        let xMax = Math.max(x1, x2);
        if (xMax - xMin < 3) {
          const cx = (x1 + x2) / 2;
          xMin = cx - 6;
          xMax = cx + 6;
        }
        x1 = xMin;
        z1 = z;
        x2 = xMax;
        z2 = z;
      } else if (av > ah * 1.15) {
        const x = (x1 + x2) / 2;
        let zMin = Math.min(z1, z2);
        let zMax = Math.max(z1, z2);
        if (zMax - zMin < 3) {
          const cz = (z1 + z2) / 2;
          zMin = cz - 6;
          zMax = cz + 6;
        }
        x1 = x;
        z1 = zMin;
        x2 = x;
        z2 = zMax;
      }
    }
    return { x1, z1, x2, z2 };
  }

  function updateShearPreview(st) {
    shearPreviewT += 0.016;
    const p = st.shearPreview;
    if (!p || st.riftActive) {
      if (shearPreviewMesh) shearPreviewMesh.visible = false;
      return;
    }
    const ep = previewCutEndpoints(p);
    if (!ep) return;
    const { x1, z1, x2, z2 } = ep;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.15) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    if (!shearPreviewMesh) {
      const g = new THREE.Group();
      const coreGeo = new THREE.BoxGeometry(0.12, 0.14, 1);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xe8ffff,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      g.add(core);
      const haloGeo = new THREE.BoxGeometry(0.28, 0.08, 1);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x3fe0ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      g.add(new THREE.Mesh(haloGeo, haloMat));
      for (const oz of [-0.48, 0.48]) {
        const flare = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite('rgba(255,255,255,1)', 'rgba(120,245,255,0.9)'),
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        flare.scale.set(1.4, 1.4, 1);
        flare.position.set(0, 0.35, oz);
        flare.name = 'flare';
        g.add(flare);
      }
      g.name = 'shearPreview';
      roomRoot.add(g);
      shearPreviewMesh = g;
    }
    shearPreviewMesh.visible = true;
    shearPreviewMesh.position.set(cx, 0.06, cz);
    shearPreviewMesh.rotation.y = Math.atan2(x2 - x1, z2 - z1);
    shearPreviewMesh.scale.set(1, 1, Math.max(1, len));
    const pulse = 0.85 + Math.sin(shearPreviewT * 9) * 0.15;
    shearPreviewMesh.traverse((n) => {
      if (n.name === 'flare') {
        n.material.opacity = pulse;
        n.scale.setScalar(1.1 + Math.sin(shearPreviewT * 11) * 0.25);
      }
    });
    while (shearPreviewSparks.length < 6) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: GLOW_GOLD,
          color: 0xafffff,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.scale.set(0.35, 0.35, 1);
      roomRoot.add(sp);
      shearPreviewSparks.push(sp);
    }
    for (let i = 0; i < shearPreviewSparks.length; i++) {
      const t = (i + 0.5) / shearPreviewSparks.length;
      const sp = shearPreviewSparks[i];
      sp.visible = true;
      sp.position.set(x1 + (x2 - x1) * t, 0.2 + Math.sin(shearPreviewT * 8 + i) * 0.08, z1 + (z2 - z1) * t);
      sp.material.opacity = 0.55 + pulse * 0.35;
    }
  }

  function clearTutorialGuides() {
    if (tutorialGroup) {
      roomRoot.remove(tutorialGroup);
      tutorialGroup = null;
    }
  }

  function updateRoom1Guides(st, dt) {
    clearTutorialGuides();
    if (st.room !== 1 || !st.roomData) return;
    const g = new THREE.Group();
    tutorialGroup = g;
    const glowCyan = glowSprite('rgba(63,224,255,1)', 'rgba(63,224,255,0.5)');
    const glowGreen = glowSprite('rgba(61,255,154,1)', 'rgba(61,255,154,0.55)');

    guideAnimT += dt || 0.016;
    const pulse = 0.65 + Math.sin(guideAnimT * 5) * 0.35;

    const GUIDE_Y = 0.24;
    const ARROW_Y = 0.55;

    if (!st.catwalkAligned && !st.riftActive && !st.weldScarActive && st.roomData.tutorialCutGuide) {
      const tg = st.roomData.tutorialCutGuide;
      const pts = [];
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (i % 2 === 0) {
          pts.push(new THREE.Vector3(tg.x1 + (tg.x2 - tg.x1) * t, GUIDE_Y, tg.z1 + (tg.z2 - tg.z1) * t));
        }
      }
      if (pts.length > 1) {
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const line = new THREE.Line(
          geo,
          new THREE.LineBasicMaterial({ color: 0x66f0ff, transparent: true, opacity: 1 })
        );
        g.add(line);
      }
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: i % 2 === 0 ? glowCyan : GLOW_GOLD,
            transparent: true,
            opacity: (0.92 + pulse * 0.08) * (i % 2 === 0 ? 1 : 0.85),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.scale.set(0.72, 0.72, 1);
        sp.position.set(tg.x1 + (tg.x2 - tg.x1) * t, GUIDE_Y + 0.06, tg.z1 + (tg.z2 - tg.z1) * t);
        g.add(sp);
      }
    }

    if (st.riftActive && !st.catwalkAligned) {
      const cw = st.slabs.find((s) => s.bridge);
      if (cw) {
        const p = slabWorld(cw);
        const dir = st.roomData.tutorialSlideDir ?? -1;
        const axis = st.roomData.tutorialSlideAxis || 'x';
        const slidePulse = 0.78 + Math.sin(guideAnimT * 6) * 0.22;
        for (let i = 0; i < 6; i++) {
          const map = i % 3 === 1 ? GLOW_GOLD : glowCyan;
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map,
              color: i % 3 === 1 ? 0xfff0a8 : 0xffffff,
              transparent: true,
              opacity: 0.98,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          const along = 0.85 + i * 0.72 + Math.sin(guideAnimT * 5 + i * 0.7) * 0.22;
          const sc = (1.15 + i * 0.06) * slidePulse;
          sp.scale.set(sc, sc, 1);
          if (axis === 'x') {
            sp.position.set(p.x + dir * along, ARROW_Y, p.z);
          } else {
            sp.position.set(p.x, ARROW_Y, p.z + dir * along);
          }
          g.add(sp);
        }
      }
    }

    if (st.catwalkAligned && st.roomData.airlock) {
      const kx = st.kael.x;
      const kz = st.kael.z;
      const ax = st.roomData.airlock.x;
      const az = st.roomData.airlock.z - 1;
      const dx = ax - kx;
      const dz = az - kz;
      const d = Math.hypot(dx, dz);
      if (d > 1.8) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowGreen,
            transparent: true,
            opacity: 0.75 + pulse * 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.scale.set(0.9, 0.9, 1);
        sp.position.set(kx + (dx / d) * 1.2, 0.35, kz + (dz / d) * 1.2);
        g.add(sp);
      }
    }

    if (g.children.length) roomRoot.add(g);
    else tutorialGroup = null;
  }

  function syncList(arr, dataArr, factory) {
    for (let i = 0; i < dataArr.length; i++) {
      const d = dataArr[i];
      if (!arr[i]) {
        const mesh = factory(d);
        arr.push({ mesh, data: d });
      } else {
        arr[i].data = d;
        arr[i].mesh.visible = d.alive !== false;
        if (d.alive !== false) arr[i].mesh.position.set(d.x, 0, d.z);
      }
    }
  }

  function addDoor(d, open) {
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(d.w, d.h, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.8, roughness: 0.3 })
    );
    door.position.set(d.x, d.h / 2, d.z);
    door.name = 'blastDoor';
    door.visible = !open;
    roomRoot.add(door);
  }

  function updateExitMarkers(st) {
    if (airlockMesh && st.roomData?.airlock) {
      const north = st.slabs.find((s) => s.id === 'north');
      const p = north ? slabWorld(north) : { x: st.roomData.airlock.x, z: st.roomData.airlock.z };
      const az = north ? p.z - north.d / 2 + 0.9 : st.roomData.airlock.z;
      airlockMesh.position.set(st.roomData.airlock.x, 0, az);
      airlockMesh.visible = true;
      airlockMesh.traverse((n) => {
        if (n.material && n.material.emissiveIntensity !== undefined && n.material.emissive?.getHex?.() === 0x3dff9a) {
          n.material.emissiveIntensity = st.catwalkAligned ? 2.4 : 0.4;
        }
      });
    }
    if (liftMesh && st.roomData?.elevator) {
      const up = st.slabs.find((s) => s.id === 'upper');
      if (up) {
        const p = slabWorld(up);
        const lx = st.roomData.elevator.lx ?? st.roomData.elevator.x - (up.ox ?? up.x);
        const lz = st.roomData.elevator.lz ?? st.roomData.elevator.z - (up.oz ?? up.z);
        liftMesh.position.set(p.x + lx, 0, p.z + lz);
      } else {
        liftMesh.position.set(st.roomData.elevator.x, 0, st.roomData.elevator.z);
      }
      liftMesh.traverse((n) => {
        if (n.material && n.material.emissive && n.material.emissive.getHex() === 0x3dff9a) {
          n.material.emissiveIntensity = st.elevatorOpen ? 2.4 : 0.35;
        }
      });
    }
    const door = roomRoot.getObjectByName('blastDoor');
    if (door) door.visible = !st.doorOpen;
  }

  function makeEmbers(sc) {
    const tex = emberParticleTex();
    const parts = [];
    for (let i = 0; i < 28; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      s.position.set((Math.random() - 0.5) * 36, Math.random() * 10 + 2, (Math.random() - 0.5) * 36);
      s.scale.setScalar(0.22 + Math.random() * 0.28);
      sc.add(s);
      parts.push({ s, vy: 0.2 + Math.random() * 0.4 });
    }
    return parts;
  }

  function makeBackdrop(sc) {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x141b26, metalness: 0.6, roughness: 0.7 });
    for (let i = -6; i <= 6; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 40, 1.2), wallMat);
      rib.position.set(i * 4.2, -14, -24);
      sc.add(rib);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 40, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x113344, emissive: 0x1f8fb8, emissiveIntensity: 1.2 })
      );
      strip.position.set(i * 4.2, -14, -23.35);
      sc.add(strip);
    }
    const bw = new THREE.Mesh(
      new THREE.BoxGeometry(70, 50, 1),
      new THREE.MeshStandardMaterial({ color: 0x0c1119, roughness: 0.9 })
    );
    bw.position.set(0, -12, -25);
    sc.add(bw);
  }

  function render(sim, dt) {
    const st = sim?.state;
    embers.forEach((e) => {
      e.s.position.y += e.vy * dt;
      if (e.s.position.y > 16) e.s.position.y = 2;
    });
    shaftTurbines.forEach((t) => {
      t.rotation.z += dt * 1.8;
    });
    if (sim) {
      syncRoom(sim);
      if (st?.room === 1 && roomRoot.children.length) updateRoom1Guides(st, dt);
    }

    kaelRingPulse += dt * 5.5;
    if (kaelRing) {
      const pulse = 0.88 + Math.sin(kaelRingPulse) * 0.12;
      kaelRing.scale.set(pulse, 1, pulse);
      if (kaelRing.userData.inner?.material) kaelRing.userData.inner.material.opacity = 0.7 + Math.sin(kaelRingPulse * 1.2) * 0.22;
    }

    for (let i = tapPulses.length - 1; i >= 0; i--) {
      const p = tapPulses[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        roomRoot.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        tapPulses.splice(i, 1);
        continue;
      }
      const sc = 1 + t * 1.35;
      p.mesh.scale.set(sc, sc, 1);
      p.mesh.material.opacity = 0.95 * (1 - t);
    }

    if (viewAspect < 1 && sim?.state?.screen === 'play') {
      if (camSnapNext) snapPortraitCam(sim);
      else {
        const lerp = Math.min(1, dt * 3.2);
        camFollow.x += (sim.state.kael.x - camFollow.x) * lerp;
        camFollow.z += (sim.state.kael.z - camFollow.z) * lerp;
        frameCamera(camera, clampCamTarget(camFollow.x, camFollow.z));
      }
    }
    renderer.render(scene, camera);
  }

  function worldFromScreen(sx, sy, w, h) {
    const ndc = new THREE.Vector2((sx / w) * 2 - 1, -(sy / h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    ray.ray.intersectPlane(plane, hit);
    return hit;
  }

  function onRoomChange() {
    clearRoom();
    camSnapNext = true;
  }

  return { resize, render, worldFromScreen, onRoomChange, spawnTapPulse, camera, scene };
}
