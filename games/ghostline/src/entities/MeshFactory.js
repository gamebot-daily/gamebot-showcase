import * as THREE from 'three';
import { COLORS } from '../config/constants.js';

let cachedFloorTex = null;
let cachedGlowTex = null;

export function getFloorTexture() {
  if (cachedFloorTex) return cachedFloorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#163840';
  ctx.fillRect(0, 0, 512, 512);

  // Dark teal panel fill, kept dim so machines stay readable
  ctx.fillStyle = '#1e4a54';
  for (let x = 4; x < 512; x += 64) {
    for (let y = 4; y < 512; y += 64) {
      ctx.fillRect(x, y, 56, 56);
    }
  }

  // Subtle brushed metal grain
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(70, 130, 140, ${0.015 + Math.random() * 0.025})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 24 + Math.random() * 50, 2);
  }

  // Soft neon panel seams
  ctx.strokeStyle = 'rgba(0, 210, 230, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0, 220, 240, 0.16)';
  for (let x = 8; x < 512; x += 64) {
    for (let y = 8; y < 512; y += 64) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  cachedFloorTex = new THREE.CanvasTexture(canvas);
  cachedFloorTex.wrapS = THREE.RepeatWrapping;
  cachedFloorTex.wrapT = THREE.RepeatWrapping;
  return cachedFloorTex;
}

export function getGlowSpriteTexture() {
  if (cachedGlowTex) return cachedGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedGlowTex = new THREE.CanvasTexture(canvas);
  return cachedGlowTex;
}

export function createGlowSprite(color, scale = 3.2, opacity = 0.65) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

export function createPlayerMeshProcedural() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x101c30,
    roughness: 0.35,
    metalness: 0.78
  });
  const neonMat = new THREE.MeshStandardMaterial({
    color: COLORS.cyan,
    emissive: COLORS.cyan,
    emissiveIntensity: 2.15,
    roughness: 0.15
  });

  // Torso
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.55, 6), bodyMat);
  torso.position.y = 0.95;
  torso.castShadow = true;
  root.add(torso);

  // Head + Neon Visor
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), bodyMat);
  head.position.y = 1.85;
  root.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.34), neonMat);
  visor.position.set(0, 1.88, 0.22);
  root.add(visor);

  // Cyber Katana
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.12, 1.75),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: COLORS.cyan,
      emissiveIntensity: 2.0
    })
  );
  blade.position.set(0.58, 1.05, 0.55);
  blade.rotation.y = 0.12;
  root.add(blade);

  // Floor tactical halo
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 24),
    new THREE.MeshBasicMaterial({
      color: COLORS.cyan,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7
    })
  );
  halo.rotation.x = -Math.PI * 0.5;
  halo.position.y = 0.08;
  root.add(halo);

  const glow = createGlowSprite(COLORS.cyan, 2.8, 0.42);
  glow.position.y = 1.1;
  root.add(glow);

  return root;
}

export function createEchoMeshProcedural() {
  const root = new THREE.Group();
  const holoMat = new THREE.MeshBasicMaterial({
    color: COLORS.violet,
    transparent: true,
    opacity: 0.72,
    wireframe: false
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xff66f0,
    wireframe: true,
    transparent: true,
    opacity: 0.9
  });

  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.55, 6), holoMat);
  torso.position.y = 0.95;
  root.add(torso);

  const shell = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.65, 6), wireMat);
  shell.position.y = 0.95;
  root.add(shell);

  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), holoMat);
  head.position.y = 1.85;
  root.add(head);

  const glow = createGlowSprite(COLORS.violet, 3.6, 0.6);
  glow.position.y = 1.1;
  root.add(glow);

  return root;
}

const ENEMY_PALETTE = {
  turret:      { color: 0xff4d4d, scale: 1.0,  ring: 0xff3b55 },
  striker:     { color: 0xff2b75, scale: 1.05, ring: 0xff1e7a },
  shield:      { color: 0x389bff, scale: 1.15, ring: 0x38b6ff },
  sniper:      { color: 0xffbe2e, scale: 1.05, ring: 0xffbe2e },
  wire_cutter: { color: 0x2bff88, scale: 0.92, ring: 0x2bff88 },
  link_twin:   { color: 0xff7b29, scale: 1.12, ring: 0xff7b29 },
  enforcer:    { color: 0xe6194b, scale: 1.38, ring: 0xff1e50 },
  armored:     { color: 0xff8c2e, scale: 1.18, ring: 0xffbe2e },
  boss_archon: { color: 0xff1e7a, scale: 2.35, ring: 0xff1e7a }
};

export function createEnemyMeshProcedural(type) {
  const cfg = ENEMY_PALETTE[type] || ENEMY_PALETTE.striker;
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1a2234,
    roughness: 0.4,
    metalness: 0.72
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    emissive: cfg.color,
    emissiveIntensity: 1.9,
    roughness: 0.2
  });

  if (type === 'turret') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.88, 0.9, 8), hullMat);
    base.position.y = 0.45;
    base.castShadow = true;
    root.add(base);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 1.05), hullMat);
    head.position.y = 1.25;
    root.add(head);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.5), accentMat);
    eye.position.set(0, 1.28, 0.45);
    root.add(eye);
    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0 })
    );
    muzzle.position.set(0, 1.28, 0.72);
    muzzle.name = 'muzzleCharge';
    muzzle.visible = false;
    root.add(muzzle);
  } else if (type === 'wire_cutter') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), hullMat);
    body.scale.set(1.1, 0.65, 1.35);
    body.position.y = 0.8;
    root.add(body);
    const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.1), accentMat);
    bladeL.position.set(-0.32, 0.78, 0.65);
    bladeL.rotation.y = 0.22;
    const bladeR = bladeL.clone();
    bladeR.position.x = 0.32;
    bladeR.rotation.y = -0.22;
    root.add(bladeL, bladeR);
  } else if (type === 'boss_archon') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 3.0, 8), hullMat);
    core.position.y = 1.5;
    core.castShadow = true;
    root.add(core);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.22, 8, 24), accentMat);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 2.6;
    root.add(crown);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 12), accentMat);
    eye.position.set(0, 2.0, 1.35);
    root.add(eye);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9 * cfg.scale, 1.5 * cfg.scale, 0.85 * cfg.scale), hullMat);
    body.position.y = 0.85 * cfg.scale;
    body.castShadow = true;
    root.add(body);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.68 * cfg.scale, 0.22 * cfg.scale, 0.4), accentMat);
    visor.position.set(0, 1.28 * cfg.scale, 0.36 * cfg.scale);
    root.add(visor);

    if (type === 'shield') {
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.5, 0.2),
        new THREE.MeshBasicMaterial({
          color: 0x38b6ff,
          transparent: true,
          opacity: 0.45
        })
      );
      shield.position.set(0, 1.0, 0.95);
      shield.name = 'frontShield';
      root.add(shield);
    }

    if (type === 'armored') {
      const goldMat = new THREE.MeshStandardMaterial({
        color: COLORS.gold,
        emissive: COLORS.gold,
        emissiveIntensity: 1.1,
        metalness: 0.9,
        roughness: 0.25
      });
      const padL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.42), goldMat);
      padL.position.set(-0.52 * cfg.scale, 1.35 * cfg.scale, 0.12);
      const padR = padL.clone();
      padR.position.x = 0.52 * cfg.scale;
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.95 * cfg.scale, 0.14, 0.5), goldMat);
      collar.position.set(0, 1.52 * cfg.scale, 0.02);
      root.add(padL, padR, collar);
    }

    if (type !== 'boss_archon' && type !== 'wire_cutter') {
      const muzzle = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0.85 })
      );
      muzzle.position.set(0, 1.22 * cfg.scale, 0.48 * cfg.scale);
      muzzle.name = 'muzzleCharge';
      muzzle.visible = false;
      root.add(muzzle);
    }
  }

  // Ground identification ring
  const ringRad = type === 'boss_archon' ? 2.5 : 0.85 * cfg.scale;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ringRad * 0.82, ringRad, 20),
    new THREE.MeshBasicMaterial({
      color: cfg.ring,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.08;
  ring.name = 'enemyRing';
  root.add(ring);

  // Cryo freeze cube (hidden until frozen)
  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(1.7 * cfg.scale, 2.1 * cfg.scale, 1.7 * cfg.scale),
    new THREE.MeshBasicMaterial({
      color: COLORS.ice,
      transparent: true,
      opacity: 0.42
    })
  );
  ice.position.y = 1.05 * cfg.scale;
  ice.visible = false;
  ice.name = 'iceBlock';
  root.add(ice);

  return root;
}

export function createWallMesh(wall) {
  const group = new THREE.Group();
  // Visual slabs stay low so machines are not covered. Collision still uses the wall footprint.
  const h = wall.type === 'railing' ? 0.42 : wall.perimeter ? 0.34 : 0.16;

  const addNeonOutline = (height, opacity = 0.46) => {
    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0x3ecfde,
      transparent: true,
      opacity
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x1aa8b8,
      transparent: true,
      opacity: 0.1,
      depthWrite: false
    });
    const t = 0.045;
    const y = height;
    const hw = wall.w * 0.5;
    const hd = wall.d * 0.5;
    const edges = [
      [wall.w + t, t, t, 0, hd],
      [wall.w + t, t, t, 0, -hd],
      [t, t, wall.d + t, hw, 0],
      [t, t, wall.d + t, -hw, 0]
    ];
    for (const [ew, eh, ed, ex, ez] of edges) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(ew, eh, ed), edgeMat);
      edge.position.set(ex, y, ez);
      group.add(edge);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(ew + 0.1, eh + 0.03, ed + 0.1), glowMat);
      glow.position.set(ex, y, ez);
      group.add(glow);
    }
  };

  if (wall.type === 'glass' || wall.type === 'railing') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x12343c,
      roughness: 0.48,
      metalness: 0.28,
      emissive: 0x0a3038,
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: wall.type === 'railing' ? 0.82 : 0.9
    });
    const pane = new THREE.Mesh(new THREE.BoxGeometry(wall.w, h, wall.d), mat);
    pane.position.y = h * 0.5;
    group.add(pane);
    addNeonOutline(h + 0.02, wall.type === 'railing' ? 0.5 : 0.42);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x14343c,
      roughness: 0.52,
      metalness: 0.32,
      emissive: 0x0a2830,
      emissiveIntensity: 0.08
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(wall.w, h, wall.d), mat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    addNeonOutline(h + 0.02, wall.perimeter ? 0.34 : 0.4);
  }

  group.position.set(wall.x, 0, wall.z);
  return group;
}

export function createPropMesh(prop) {
  const g = new THREE.Group();
  g.position.set(prop.x, 0, prop.z);

  if (prop.type === 'cryo_conduit') {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.78, 2.3, 10),
      new THREE.MeshStandardMaterial({
        color: COLORS.ice,
        emissive: COLORS.ice,
        emissiveIntensity: 1.35,
        roughness: 0.2
      })
    );
    cyl.position.y = 1.15;
    g.add(cyl);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.85, 28),
      new THREE.MeshBasicMaterial({ color: COLORS.ice, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI * 0.5;
    halo.position.y = 0.07;
    g.add(halo);
  } else if (prop.type === 'volt_server') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.4, 1.3),
      new THREE.MeshStandardMaterial({
        color: 0x241d10,
        emissive: COLORS.gold,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.8
      })
    );
    box.position.y = 1.2;
    g.add(box);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.85, 28),
      new THREE.MeshBasicMaterial({ color: COLORS.gold, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI * 0.5;
    halo.position.y = 0.07;
    g.add(halo);
  } else if (prop.type === 'alarm') {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a141c, roughness: 0.4, metalness: 0.7 })
    );
    post.position.y = 1.1;
    g.add(post);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ color: COLORS.red })
    );
    beacon.position.y = 2.3;
    beacon.name = 'beacon';
    g.add(beacon);
  } else if (prop.type === 'cryo_canister') {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.35, 10),
      new THREE.MeshStandardMaterial({
        color: 0x2088bb,
        emissive: COLORS.ice,
        emissiveIntensity: 0.7
      })
    );
    barrel.position.y = 0.68;
    g.add(barrel);
  } else if (prop.type === 'plasma_barrel') {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1.25, 10),
      new THREE.MeshStandardMaterial({
        color: 0x442208,
        emissive: COLORS.gold,
        emissiveIntensity: 1.15,
        metalness: 0.75,
        roughness: 0.28
      })
    );
    barrel.position.y = 0.64;
    g.add(barrel);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.06, 6, 16),
      new THREE.MeshBasicMaterial({ color: COLORS.magenta })
    );
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 0.95;
    g.add(band);
  } else if (prop.type === 'power_node') {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.7, 0),
      new THREE.MeshStandardMaterial({
        color: COLORS.magenta,
        emissive: COLORS.magenta,
        emissiveIntensity: 1.5
      })
    );
    core.position.y = 1.1;
    core.name = 'spinner';
    g.add(core);
  } else if (prop.type === 'data_vault') {
    const vault = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.8, 1.5),
      new THREE.MeshStandardMaterial({
        color: 0x1a2818,
        emissive: COLORS.gold,
        emissiveIntensity: 1.1,
        metalness: 0.85,
        roughness: 0.2
      })
    );
    vault.position.y = 0.9;
    g.add(vault);
    const spr = createGlowSprite(COLORS.gold, 3.4, 0.55);
    spr.position.y = 1.6;
    g.add(spr);
  } else if (prop.type === 'plasma_barrel') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.58, 1.15, 14),
      new THREE.MeshStandardMaterial({
        color: 0x4a1208,
        emissive: 0xff6a22,
        emissiveIntensity: 1.45,
        roughness: 0.35,
        metalness: 0.55
      })
    );
    body.position.y = 0.58;
    g.add(body);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 0.14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xff2e18,
        emissive: 0xff4400,
        emissiveIntensity: 1.8,
        metalness: 0.7
      })
    );
    cap.position.y = 1.22;
    g.add(cap);
    const warnRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.28, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff6a22,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide
      })
    );
    warnRing.rotation.x = -Math.PI * 0.5;
    warnRing.position.y = 0.06;
    warnRing.name = 'warnRing';
    g.add(warnRing);
  } else if (prop.type === 'flight_recorder') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.86, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.42, metalness: 0.78 })
    );
    base.position.y = 0.14;
    g.add(base);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.05, 0.72),
      new THREE.MeshStandardMaterial({
        color: 0x243044,
        emissive: COLORS.gold,
        emissiveIntensity: 0.55,
        metalness: 0.7,
        roughness: 0.32
      })
    );
    body.position.y = 0.82;
    body.name = 'recorderBody';
    g.add(body);
    const lock = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x3a2208,
        emissive: COLORS.gold,
        emissiveIntensity: 1.4,
        metalness: 0.6,
        roughness: 0.28
      })
    );
    lock.position.set(0, 0.86, 0.4);
    lock.name = 'recorderLock';
    g.add(lock);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.82, 32),
      new THREE.MeshBasicMaterial({
        color: COLORS.gold,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.06;
    ring.name = 'recorderRing';
    g.add(ring);
    const spr = createGlowSprite(COLORS.gold, 2.8, 0.5);
    spr.position.y = 1.55;
    g.add(spr);
  } else if (prop.type === 'data_cache') {
    const cache = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.72, 0.78),
      new THREE.MeshStandardMaterial({
        color: 0x1a2818,
        emissive: COLORS.gold,
        emissiveIntensity: 1.05,
        metalness: 0.82,
        roughness: 0.22
      })
    );
    cache.position.y = 0.4;
    g.add(cache);
    const spr = createGlowSprite(COLORS.gold, 2.4, 0.48);
    spr.position.y = 1.15;
    g.add(spr);
  } else if (prop.type === 'hack_turret') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.42, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a1e28, roughness: 0.45, metalness: 0.8 })
    );
    base.position.y = 0.21;
    g.add(base);
    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.85, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x242a38, roughness: 0.4, metalness: 0.75 })
    );
    pedestal.position.y = 0.84;
    g.add(pedestal);
    const headGroup = new THREE.Group();
    headGroup.name = 'turretHead';
    headGroup.position.y = 1.35;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.38, 1.05),
      new THREE.MeshStandardMaterial({
        color: 0x3a3018,
        emissive: COLORS.gold,
        emissiveIntensity: 1.1,
        metalness: 0.8,
        roughness: 0.25
      })
    );
    head.name = 'headCore';
    headGroup.add(head);
    const barrelL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: 0x8899aa, metalness: 0.9, roughness: 0.2 })
    );
    barrelL.rotation.x = Math.PI * 0.5;
    barrelL.position.set(0, 0.02, 0.58);
    headGroup.add(barrelL);
    g.add(headGroup);
    const friendRing = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.58, 32),
      new THREE.MeshBasicMaterial({
        color: COLORS.cyan,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide
      })
    );
    friendRing.rotation.x = -Math.PI * 0.5;
    friendRing.position.y = 0.06;
    friendRing.name = 'friendRing';
    g.add(friendRing);
  }
  return g;
}

export function createExtractionPad(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.3, 0.16, 24),
    new THREE.MeshStandardMaterial({
      color: 0x0d261a,
      emissive: COLORS.green,
      emissiveIntensity: 0.35,
      metalness: 0.6
    })
  );
  disc.position.y = 0.08;
  disc.name = 'padDisc';
  g.add(disc);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.25, 28),
    new THREE.MeshBasicMaterial({
      color: COLORS.green,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25
    })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.19;
  ring.name = 'padRing';
  g.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.8, 1.8, 9, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: COLORS.green,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  beam.position.y = 4.6;
  beam.name = 'padBeam';
  g.add(beam);

  return g;
}

export function spawnBisectedHalves(scene, x, z, color, debrisList) {
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.85, 0.65),
      new THREE.MeshStandardMaterial({
        color: 0x1c2538,
        emissive: color,
        emissiveIntensity: 1.4
      })
    );
    mesh.position.set(x + side * 0.35, 0.9, z);
    scene.add(mesh);
    debrisList.push({
      mesh,
      vx: side * (5 + Math.random() * 4),
      vy: 4 + Math.random() * 3,
      vz: (Math.random() - 0.5) * 6,
      rx: (Math.random() - 0.5) * 12,
      rz: (Math.random() - 0.5) * 12,
      life: 1.15
    });
  }
}

export {
  createPlayerMesh,
  createEchoMesh,
  createEnemyMesh,
  preloadCharacterModels,
  getCharacterModelsStatus,
  tickCharacterAnimations
} from './CharacterModels.js';
