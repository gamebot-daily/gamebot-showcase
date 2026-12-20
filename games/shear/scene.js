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
} from './models.js?v=shear-ch1';

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c12);
  scene.fog = new THREE.FogExp2(0x0a0c12, 0.028);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  camera.position.set(18, 22, 18);
  camera.lookAt(0, 0, 0);

  const key = new THREE.DirectionalLight(0xdde8ff, 1.15);
  key.position.set(12, 24, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  key.shadow.camera.left = -20;
  key.shadow.camera.right = 20;
  key.shadow.camera.top = 20;
  key.shadow.camera.bottom = -20;
  scene.add(key);

  const fill = new THREE.HemisphereLight(0x3a5080, 0x1a1010, 0.45);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0x3fe0ff, 0.35);
  rim.position.set(-10, 8, -12);
  scene.add(rim);

  const bounce = new THREE.PointLight(0xff8a1f, 0.8, 30);
  bounce.position.set(4, -4, 2);
  scene.add(bounce);

  const roomRoot = new THREE.Group();
  scene.add(roomRoot);

  const embers = makeEmbers(scene);
  const ribs = makeVoidRibs(scene);

  let kaelMesh = null;
  const entityMeshes = { missiles: [], turrets: [], mechs: [], lasers: [], slabs: [], rift: null, weld: null };
  let conduitMeshes = [];

  function resize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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

  function buildChasm(data) {
    for (const ch of data.chasms || []) {
      const g = new THREE.Group();
      const depth = 8;
      const geo = new THREE.BoxGeometry(ch.w, depth, ch.d);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x051018,
        emissive: 0xff8a1f,
        emissiveIntensity: 0.35,
        metalness: 0.2,
        roughness: 0.8,
      });
      const pit = new THREE.Mesh(geo, mat);
      pit.position.set(ch.x, -depth / 2 - 0.2, ch.z);
      g.add(pit);
      const turbine = new THREE.Mesh(
        new THREE.TorusGeometry(ch.w * 0.2, 0.15, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xff8a1f, emissive: 0xff8a1f, emissiveIntensity: 0.9 })
      );
      turbine.rotation.x = Math.PI / 2;
      turbine.position.set(ch.x, -2, ch.z);
      g.add(turbine);
      roomRoot.add(g);
    }
    if (data.reactorShaft) {
      const rs = data.reactorShaft;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(rs.w * 0.45, rs.w * 0.5, 14, 16, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0x0a1520,
          emissive: 0xff8a1f,
          emissiveIntensity: 0.6,
          side: THREE.DoubleSide,
        })
      );
      shaft.position.set(rs.x, -5, rs.z);
      roomRoot.add(shaft);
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
        addExitMarker(st.roomData.airlock.x, st.roomData.airlock.z, 'AIRLOCK');
      }
      if (st.roomData.blastDoor) {
        addDoor(st.roomData.blastDoor, st.doorOpen);
      }
      if (st.roomData.elevator) {
        addExitMarker(st.roomData.elevator.x, st.roomData.elevator.z, 'LIFT');
      }
    }

    if (kaelMesh) {
      kaelMesh.position.set(st.kael.x, 0, st.kael.z);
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
      if (m.falling) mesh.position.y = Math.min(0, -(st.room - 3) * 0 + (m.fallZ - m.z));
      else mesh.position.set(m.x, 0, m.z);
      animateMech(mesh, 0.016);
    }

    for (const { mesh, beam, data: l } of entityMeshes.lasers) {
      beam.visible = l.firing;
      if (l.firing) beam.material?.opacity;
    }

    if (st.cut && st.riftActive) {
      if (!entityMeshes.rift) {
        entityMeshes.rift = buildRiftSeam(1.2, 14);
        roomRoot.add(entityMeshes.rift);
      }
      entityMeshes.rift.visible = true;
      const c = st.cut;
      entityMeshes.rift.position.set(c.cx, 0.5, c.cz);
      entityMeshes.rift.rotation.y = Math.atan2(c.dx ?? c.x2 - c.x1, c.dz ?? c.z2 - c.z1);
    } else if (entityMeshes.rift) entityMeshes.rift.visible = false;

    if (st.weldScarActive && st.cut) {
      if (!entityMeshes.weld) {
        entityMeshes.weld = buildWeldScar(12);
        roomRoot.add(entityMeshes.weld);
      }
      entityMeshes.weld.visible = true;
      const c = st.cut;
      entityMeshes.weld.position.set(c.cx, 0.42, c.cz);
      entityMeshes.weld.rotation.y = Math.atan2(c.x2 - c.x1, c.z2 - c.z1);
    } else if (entityMeshes.weld) entityMeshes.weld.visible = false;

    if (st.conduitAligned) {
      for (const t of conduitMeshes) {
        t.material.emissive.setHex(0x3dff9a);
        t.material.emissiveIntensity = 0.8;
      }
    }

    updateExitMarkers(st);
    camera.lookAt(st.kael.x * 0.3, 0, st.kael.z * 0.3);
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
      new THREE.BoxGeometry(2.2, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1a3028, emissive: 0x3dff9a, emissiveIntensity: 0.5 })
    );
    pad.position.y = 0.38;
    g.add(pad);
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