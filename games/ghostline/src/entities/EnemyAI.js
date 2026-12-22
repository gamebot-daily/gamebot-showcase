import * as THREE from 'three';
import { COLORS } from '../config/constants.js';
import { dist2D, hasLineOfSight, resolveCircleAABB } from '../systems/Collision.js';

const FIRE_CADENCE = 1 / 1.2;
const BULLET_SPEED = 1.2;

export function createEnemyState(id, spec, mesh, disabledBossPylon = false) {
  const typeHp =
    spec.type === 'boss_archon' ? 14 :
    spec.type === 'enforcer' ? 3 :
    spec.type === 'shield' ? 2 :
    spec.type === 'link_twin' ? 2 :
    spec.type === 'armored' ? 2 : 1;
  const maxHp = spec.hp != null ? spec.hp : typeHp;

  const enemy = {
    id,
    type: spec.type,
    pairId: spec.pairId || null,
    x: spec.x,
    z: spec.z,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw: Math.random() * Math.PI * 2,
    radius: spec.type === 'boss_archon' ? 2.1 : spec.type === 'enforcer' ? 1.05 : spec.type === 'armored' ? 0.88 : 0.78,
    hp: maxHp,
    maxHp,
    alive: true,
    falling: false,
    stunTimer: 0,
    freezeTimer: 0,
    fireCooldown: (1.15 + Math.random() * 1.45) * FIRE_CADENCE,
    muzzleCharge: 0,
    patrolDir: Math.random() * Math.PI * 2,
    patrolTimer: 2.0 + Math.random() * 2.5,
    rebootTimer: 0,
    bossPhase: 1,
    pylons: [],
    mesh
  };

  if (spec.type === 'boss_archon') {
    const pylonCount = disabledBossPylon ? 2 : 3;
    for (let i = 0; i < pylonCount; i++) {
      const pMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 0),
        new THREE.MeshStandardMaterial({
          color: COLORS.cyan,
          emissive: COLORS.cyan,
          emissiveIntensity: 1.8
        })
      );
      enemy.pylons.push({
        angle: (i / pylonCount) * Math.PI * 2,
        orbitRadius: 4.5,
        alive: true,
        mesh: pMesh
      });
    }
  }

  mesh.position.set(enemy.x, 0, enemy.z);
  return enemy;
}

export function updateEnemyAI(enemy, dt, ctx) {
  if (!enemy.alive) return;

  // Falling off rooftop abyss -> Gravity Kill
  if (enemy.falling) {
    enemy.vy -= 28 * dt;
    enemy.y += enemy.vy * dt;
    enemy.x += enemy.vx * dt;
    enemy.z += enemy.vz * dt;
    enemy.mesh.position.set(enemy.x, enemy.y, enemy.z);
    enemy.mesh.rotation.x += dt * 7;
    enemy.mesh.rotation.z += dt * 5;
    if (enemy.y < -12) {
      ctx.onGravityKill(enemy);
    }
    return;
  }

  // Update visual freeze cube
  const iceCube = enemy.mesh.getObjectByName('iceBlock');
  if (iceCube) iceCube.visible = enemy.freezeTimer > 0;
  const muzzleGlow = enemy.mesh.getObjectByName('muzzleCharge');
  if (muzzleGlow) {
    muzzleGlow.visible = enemy.muzzleCharge > 0;
    if (enemy.muzzleCharge > 0 && muzzleGlow.material) {
      const pulse = 0.55 + Math.sin(performance.now() * 0.038) * 0.38;
      muzzleGlow.material.opacity = pulse;
      muzzleGlow.scale.setScalar(0.85 + (1 - enemy.muzzleCharge / 0.25) * 0.5);
    }
  }

  if (enemy.freezeTimer > 0) {
    enemy.freezeTimer -= dt;
    return;
  }

  if (enemy.stunTimer > 0) {
    enemy.stunTimer -= dt;
    enemy.mesh.position.set(
      enemy.x + (Math.random() - 0.5) * 0.16,
      0,
      enemy.z + (Math.random() - 0.5) * 0.16
    );
    return;
  }

  // Apply knockback friction
  if (Math.hypot(enemy.vx, enemy.vz) > 0.25) {
    enemy.x += enemy.vx * dt;
    enemy.z += enemy.vz * dt;
    enemy.vx *= Math.pow(0.06, dt);
    enemy.vz *= Math.pow(0.06, dt);
    ctx.resolveEnemyBounds(enemy);
    enemy.mesh.position.set(enemy.x, enemy.y, enemy.z);
    return;
  }

  // Pick target (Phantom Decoy takes aggro if active!)
  const target = ctx.decoy ? ctx.decoy : ctx.player;
  const dist = dist2D(enemy.x, enemy.z, target.x, target.z);
  const canSee = ctx.isLoud || (dist < 14 && hasLineOfSight(enemy.x, enemy.z, target.x, target.z, ctx.solidBoxes));

  // Wire-Cutter hunts active Plasma Wires first!
  if (enemy.type === 'wire_cutter' && ctx.wireSystem.segments.length > 0) {
    const seg = ctx.wireSystem.segments[ctx.wireSystem.segments.length - 1];
    const mx = (seg.ax + seg.bx) * 0.5;
    const mz = (seg.az + seg.bz) * 0.5;
    const dx = mx - enemy.x;
    const dz = mz - enemy.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const spd = 6.0;
    enemy.x += (dx / d) * spd * dt;
    enemy.z += (dz / d) * spd * dt;
    enemy.yaw = Math.atan2(dx, dz);
    if (d < 1.35) {
      if (ctx.wireSystem.severNearest(enemy.x, enemy.z, 1.8)) {
        ctx.onWireSevered(enemy.x, enemy.z);
      }
    }
    ctx.resolveEnemyBounds(enemy);
    enemy.mesh.position.set(enemy.x, 0, enemy.z);
    enemy.mesh.rotation.y = enemy.yaw;
    return;
  }

  // ARCHON-IX Boss Logic
  if (enemy.type === 'boss_archon') {
    const livePylons = enemy.pylons.filter((p) => p.alive);
    enemy.bossPhase = enemy.hp <= enemy.maxHp * 0.5 ? 2 : 1;
    const orbitSpeed = enemy.bossPhase === 2 ? 1.55 : 0.95;
    for (const p of livePylons) {
      p.angle += orbitSpeed * dt;
      p.mesh.position.set(
        enemy.x + Math.cos(p.angle) * p.orbitRadius,
        1.4,
        enemy.z + Math.sin(p.angle) * p.orbitRadius
      );
      p.mesh.rotation.y += dt * 3;
    }

    // Slow stalking movement
    const dx = target.x - enemy.x;
    const dz = target.z - enemy.z;
    enemy.yaw = Math.atan2(dx, dz);
    if (dist > 8) {
      const spd = enemy.bossPhase === 2 ? 3.0 : 1.9;
      enemy.x += (dx / dist) * spd * dt;
      enemy.z += (dz / dist) * spd * dt;
    }

    enemy.fireCooldown -= dt;
    if (enemy.fireCooldown <= 0) {
      if (enemy.muzzleCharge <= 0) {
        enemy.muzzleCharge = 0.25;
      } else {
        enemy.muzzleCharge -= dt;
        if (enemy.muzzleCharge <= 0) {
          const count = enemy.bossPhase === 2 ? 7 : 5;
          const spread = enemy.bossPhase === 2 ? 0.95 : 0.7;
          for (let i = 0; i < count; i++) {
            const offset = (i / (count - 1) - 0.5) * spread;
            const a = enemy.yaw + offset;
            ctx.spawnProjectile(enemy.x, enemy.z, Math.sin(a), Math.cos(a), 12 * BULLET_SPEED, COLORS.magenta, enemy);
          }
          enemy.fireCooldown = (enemy.bossPhase === 2 ? 1.9 : 2.75) * FIRE_CADENCE;
          enemy.muzzleCharge = 0;
        }
      }
    } else if (enemy.muzzleCharge > 0 && enemy.fireCooldown > 0) {
      enemy.muzzleCharge = Math.max(0, enemy.muzzleCharge - dt * 4);
    }

    ctx.resolveEnemyBounds(enemy);
    enemy.mesh.position.set(enemy.x, 0, enemy.z);
    enemy.mesh.rotation.y = enemy.yaw;
    return;
  }

  // Ghost Phase slow patrol if player not spotted yet
  if (!canSee && !ctx.isLoud) {
    if (enemy.type !== 'turret') {
      enemy.patrolTimer -= dt;
      if (enemy.patrolTimer <= 0) {
        enemy.patrolDir += Math.PI * 0.65 + Math.random();
        enemy.patrolTimer = 2.6 + Math.random() * 2.6;
      }
      const spd = 1.6;
      enemy.x += Math.sin(enemy.patrolDir) * spd * dt;
      enemy.z += Math.cos(enemy.patrolDir) * spd * dt;
      enemy.yaw = enemy.patrolDir;
      ctx.resolveEnemyBounds(enemy);
    } else {
      enemy.yaw += dt * 0.5;
    }
    enemy.mesh.position.set(enemy.x, 0, enemy.z);
    enemy.mesh.rotation.y = enemy.yaw;
    return;
  }

  // Alerted combat AI
  const dx = target.x - enemy.x;
  const dz = target.z - enemy.z;
  enemy.yaw = Math.atan2(dx, dz);

  if (enemy.type === 'striker' || enemy.type === 'enforcer' || enemy.type === 'link_twin' || enemy.type === 'shield' || enemy.type === 'armored') {
    const desired = enemy.type === 'enforcer' ? 5.5 : 7.5;
    if (dist > desired) {
      const spd = enemy.type === 'enforcer' ? 3.4 : enemy.type === 'shield' ? 2.5 : 3.8;
      enemy.x += (dx / dist) * spd * dt;
      enemy.z += (dz / dist) * spd * dt;
      ctx.resolveEnemyBounds(enemy);
    }
  }

  enemy.fireCooldown -= dt;
  const canShoot = enemy.fireCooldown <= 0 && hasLineOfSight(enemy.x, enemy.z, target.x, target.z, ctx.solidBoxes);
  if (canShoot) {
    if (enemy.muzzleCharge <= 0) {
      enemy.muzzleCharge = 0.25;
    } else {
      enemy.muzzleCharge -= dt;
      if (enemy.muzzleCharge <= 0) {
        const speed = (enemy.type === 'sniper' ? 22 : enemy.type === 'enforcer' ? 14 : 12) * BULLET_SPEED;
        const color = enemy.type === 'sniper' ? COLORS.gold : COLORS.magenta;
        if (enemy.type === 'enforcer') {
          for (const ang of [-0.16, 0, 0.16]) {
            const a = enemy.yaw + ang;
            ctx.spawnProjectile(enemy.x, enemy.z, Math.sin(a), Math.cos(a), speed, color, enemy);
          }
          enemy.fireCooldown = 2.5 * FIRE_CADENCE;
        } else {
          ctx.spawnProjectile(enemy.x, enemy.z, dx / dist, dz / dist, speed, color, enemy);
          enemy.fireCooldown = (enemy.type === 'sniper' ? 3.1 : enemy.type === 'turret' ? 1.9 : 2.3) * FIRE_CADENCE;
        }
        enemy.muzzleCharge = 0;
      }
    }
  } else if (enemy.muzzleCharge > 0) {
    enemy.muzzleCharge = Math.max(0, enemy.muzzleCharge - dt * 4);
  }

  enemy.mesh.position.set(enemy.x, 0, enemy.z);
  enemy.mesh.rotation.y = enemy.yaw;
}

export function resolveWallCollisions(entity, solidBoxes) {
  for (const box of solidBoxes) {
    const res = resolveCircleAABB(entity.x, entity.z, entity.radius, box);
    if (res.hit) {
      entity.x = res.x;
      entity.z = res.z;
    }
  }
}
