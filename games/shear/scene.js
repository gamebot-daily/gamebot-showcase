import * as THREE from './vendor/three.module.min.js';
import { deckPlateTex, cautionStripeTex, conduitTex, emberParticleTex } from './textures.js?v=shear-ch1';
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
} from './models.js?v=shear-ch1';

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121820);
  scene.fog = new THREE.FogExp2(0x141c28, 0.022);

  let viewAspect = 1;
  let camFocus = { x: -2, z: 0 };
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  const key = new THREE.DirectionalLight(0xfff4e6, 2.35);
  key.position.set(6, 18, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  key.shadow.camera.left = -20;
  key.shadow.camera.right = 20;
  key.shadow.camera.top = 20;
  key.shadow.camera.bottom = -20;
  scene.add(key);

  const fill = new THREE.HemisphereLight(0x88aacc, 0x2a1810, 1.15);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0x3fe0ff, 0.65);
  rim.position.set(-8, 10, -6);
  scene.add(rim);

  const bounce = new THREE.PointLight(0xff8a1f, 1.4, 22);
  bounce.position.set(5, -1.5, 1);
  scene.add(bounce);

  const roomRoot = new THREE.Group();
  scene.add(roomRoot);

  const embers = makeEmbers(scene);
  makeVoidRibs(scene);
  const pitLights = [];
  const shaftTurbines = [];

  let kaelMesh = null;
  const entityMeshes = { missiles: [], turrets: [], mechs: [], lasers: [], slabs: [], rift: null, weld: null };
  let conduitMeshes = [];
  function frameCamera(cam, tx, tz) {
    camFocus.x = tx;
    camFocus.z = tz;
    const aspect = viewAspect || 1;
    const zoomScale = aspect < 1 ? Math.max(1, 1.05 / Math.max(aspect, 0.45)) : 1;
    cam.fov = aspect < 1 ? 44 : 38;
    cam.updateProjectionMatrix();
    const pitch = 53 * (Math.PI / 180);
    const dist = 13.5 * zoomScale;
    const yaw = 0.12;
    cam.position.set(
      tx + Math.sin(yaw) * dist * 0.42,
      Math.sin(pitch) * dist,
      tz + Math.cos(yaw) * dist
    );
    cam.lookAt(tx - 0.5, 0.35, tz - 1.2);
  }

  frameCamera(camera, -2, 0);

  function resize(w, h) {
    viewAspect = w / Math.max(h, 1);
    camera.aspect = viewAspect;
    frameCamera(camera, camFocus.x, camFocus.z);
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
  }

  function addRecessedPit(x, z, w, d, depth = 6) {
    const g = new THREE.Group();
    const radius = Math.min(w, d) * 0.38;
    const lip = buildShaftHazardRing(radius);
    lip.position.set(x, 0, z);
    g.add(lip);
    const pit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.06, radius, depth, 24, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x0b0e14,
        emissive: 0x331508,
        emissiveIntensity: 0.35,
        side: THREE.BackSide,
        metalness: 0.05,
        roughness: 0.95,
      })
    );
    pit.position.set(x, -0.05 - depth / 2, z);
    g.add(pit);
    const glow = new THREE.PointLight(0xff8a1f, 1.1, Math.max(w, d) * 1.4);
    glow.position.set(x, -2.5, z);
    g.add(glow);
    pitLights.push(glow);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.42, 0.1, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xff8a1f, emissive: 0xff8a1f, emissiveIntensity: 1.4 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, -depth * 0.55, z);
    g.add(ring);
    shaftTurbines.push(ring);
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(radius * 0.75, 0.04, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x1a1410, metalness: 0.6, roughness: 0.45 })
      );
      blade.position.set(x, -depth * 0.55, z);
      blade.rotation.y = (i / 5) * Math.PI * 2;
      g.add(blade);
      shaftTurbines.push(blade);
    }
    roomRoot.add(g);
  }

  function buildChasm(data) {
    pitLights.length = 0;
    shaftTurbines.length = 0;
    for (const ch of data.chasms || []) {
      addRecessedPit(ch.x, ch.z, ch.w, ch.d, 7);
    }
    if (data.reactorShaft) {
      const rs = data.reactorShaft;
      const radius = Math.min(rs.w, rs.d) * 0.42;
      const ring = buildShaftHazardRing(radius);
      ring.position.set(rs.x, 0, rs.z);
      roomRoot.add(ring);
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.08, radius, 4.95, 28, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0x060a10,
          emissive: 0xff8a1f,
          emissiveIntensity: 0.7,
          side: THREE.BackSide,
          metalness: 0.1,
          roughness: 0.9,
        })
      );
      pit.position.set(rs.x, -2.52, rs.z);
      roomRoot.add(pit);
      const core = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.45, 0.14, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xffcc66, emissive: 0xff8a1f, emissiveIntensity: 1.5 })
      );
      core.rotation.x = Math.PI / 2;
      core.position.set(rs.x, -3.8, rs.z);
      roomRoot.add(core);
      shaftTurbines.push(core);
      const glow = new THREE.PointLight(0xff8a1f, 1.6, radius * 3);
      glow.position.set(rs.x, -2, rs.z);
      scene.add(glow);
      pitLights.push(glow);
    }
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
        beam.position.set(l.x, 0.5, l.z);
        beam.rotation.y = l.angle || 0;
        beam.visible = false;
        roomRoot.add(beam);
        entityMeshes.lasers.push({ mesh: em, beam, data: l });
      }
      if (st.roomData.conduit) {
        const lit = st.conduitAligned;
        const tex = conduitTex(lit);
        const c = st.roomData.conduit;
        for (const part of [c.partA, c.partB]) {
          const tube = new THREE.Mesh(
            new THREE.BoxGeometry(part.w, 0.2, part.d),
            new THREE.MeshStandardMaterial({ map: tex, emissive: lit ? 0x3dff9a : 0xff8a1f, emissiveIntensity: lit ? 0.8 : 0.4 })
          );
          tube.position.set(part.x, 0.4, part.z);
          roomRoot.add(tube);
          conduitMeshes.push(tube);
        }
      }
      if (st.roomData.airlock) {
        const north = st.slabs.find((s) => s.id === 'north');
        const az = north ? north.z - north.d / 2 + 0.75 : st.roomData.airlock.z;
        addExitMarker(st.roomData.airlock.x, az, 'AIRLOCK');
      }
      if (st.roomData.blastDoor) {
        addDoor(st.roomData.blastDoor, st.doorOpen);
      }
      if (st.roomData.elevator) {
        const up = st.slabs.find((s) => s.id === 'upper');
        const ez = up ? up.z - up.d / 2 + 0.8 : st.roomData.elevator.z;
        addExitMarker(st.roomData.elevator.x, ez, 'LIFT');
      }
    }

    if (kaelMesh) {
      kaelMesh.position.set(st.kael.x, 0.02, st.kael.z);
      const dx = st.kael.tx - st.kael.x;
      const dz = st.kael.tz - st.kael.z;
      if (Math.hypot(dx, dz) > 0.2) kaelMesh.rotation.y = Math.atan2(dx, dz);
      animateKael(kaelMesh, 0.016, st.kael.moving);
    }

    for (const { mesh, data: s } of entityMeshes.slabs) {
      const sx = s.x + (s.slideOff || 0) * (s.slideAxis === 'x' ? 1 : 0);
      const sz = s.z + (s.slideOff || 0) * (s.slideAxis === 'z' ? 1 : 0);
      mesh.position.set(sx, 0, sz);
    }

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
        em.mesh.position.set(md.x, 0.5, md.z);
        em.mesh.lookAt(st.kael.x, 0.5, st.kael.z);
      }
    }
    for (; mi < entityMeshes.missiles.length; mi++) entityMeshes.missiles[mi].mesh.visible = false;

    for (const { mesh, data: m } of entityMeshes.mechs) {
      mesh.visible = m.alive || m.falling;
      if (m.falling) {
        const drop = m.fallY || 0;
        mesh.position.set(m.x, 0.02 + drop, m.z);
        mesh.rotation.x = Math.min(0.6, -drop * 0.08);
      } else mesh.position.set(m.x, 0.02, m.z);
      animateMech(mesh, 0.016);
    }

    for (const { mesh, beam, data: l } of entityMeshes.lasers) {
      beam.visible = l.firing;
      if (l.firing) beam.material?.opacity;
    }

    if (st.cut && st.riftActive) {
      if (!entityMeshes.rift) {
        entityMeshes.rift = buildRiftSeam(2.6);
        roomRoot.add(entityMeshes.rift);
      }
      entityMeshes.rift.visible = true;
      const c = st.cut;
      const ang = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
      const span = Math.hypot(c.x2 - c.x1, c.z2 - c.z1) + 4;
      entityMeshes.rift.position.set(c.cx, 0.95, c.cz);
      entityMeshes.rift.rotation.y = ang;
      entityMeshes.rift.scale.set(1, 1, Math.max(8, span));
    } else if (entityMeshes.rift) entityMeshes.rift.visible = false;

    if (st.weldScarActive && st.cut) {
      if (!entityMeshes.weld) {
        entityMeshes.weld = buildWeldScar(12);
        roomRoot.add(entityMeshes.weld);
      }
      entityMeshes.weld.visible = true;
      const c = st.cut;
      entityMeshes.weld.position.set(c.cx, 0, c.cz);
      entityMeshes.weld.rotation.y = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
    } else if (entityMeshes.weld) entityMeshes.weld.visible = false;

    if (st.conduitAligned) {
      for (const t of conduitMeshes) {
        t.material.emissive.setHex(0x3dff9a);
        t.material.emissiveIntensity = 0.8;
      }
    }

    updateExitMarkers(st);
    frameCamera(camera, st.kael.x * 0.15 - 2, st.kael.z * 0.1);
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

  const exitMarkers = [];

  function addExitMarker(x, z, label) {
    const g = new THREE.Group();
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.06, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x1a3028, emissive: 0x3dff9a, emissiveIntensity: 0.55 })
    );
    pad.position.y = 0.41;
    g.add(pad);
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.85, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3a4350, emissive: 0x3dff9a, emissiveIntensity: 0.25 })
    );
    arch.position.set(0, 0.85, 0.65);
    g.add(arch);
    g.position.set(x, 0, z);
    g.userData.label = label;
    roomRoot.add(g);
    exitMarkers.push(g);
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
    for (const g of exitMarkers) {
      let on = false;
      if (g.userData.label === 'AIRLOCK') on = st.catwalkAligned;
      if (g.userData.label === 'LIFT') on = st.elevatorOpen;
      const pad = g.children[0];
      if (pad && pad.material) pad.material.emissiveIntensity = on ? 1.2 : 0.25;
    }
    const door = roomRoot.getObjectByName('blastDoor');
    if (door) door.visible = !st.doorOpen;
  }

  function makeEmbers(sc) {
    const tex = emberParticleTex();
    const parts = [];
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }));
      s.position.set((Math.random() - 0.5) * 40, Math.random() * 12 + 2, (Math.random() - 0.5) * 40);
      s.scale.setScalar(0.3 + Math.random() * 0.4);
      sc.add(s);
      parts.push({ s, vy: 0.2 + Math.random() * 0.5 });
    }
    return parts;
  }

  function makeVoidRibs(sc) {
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 30, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x151a22, metalness: 0.5, roughness: 0.6 })
      );
      const ang = (i / 8) * Math.PI * 2;
      rib.position.set(Math.cos(ang) * 28, 5, Math.sin(ang) * 28);
      sc.add(rib);
    }
  }

  function render(sim, dt) {
    embers.forEach((e) => {
      e.s.position.y += e.vy * dt;
      if (e.s.position.y > 16) e.s.position.y = 2;
    });
    shaftTurbines.forEach((t) => {
      t.rotation.z += dt * 1.8;
    });
    if (sim) syncRoom(sim);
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
  }

  return { resize, render, worldFromScreen, onRoomChange, camera, scene };
}