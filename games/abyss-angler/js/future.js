/* Registries for later phases. Phase 1 calls these every dive.
   Push into the arrays; do not fork the core loop. */

export const phase2 = {
  currents: [],
  vents: [],
  lureSkills: [],
  bosses: [],
  chests: []
};

export const phase3 = {
  openAquarium: null,
  skinsEnabled: false,
  derbyEnabled: false,
  contractsEnabled: false
};

export function applyCurrents(hook, dt) {
  for (const c of phase2.currents) {
    if (hook.depth < c.min || hook.depth > c.max) continue;
    if (c.xMin != null && hook.x < c.xMin) continue;
    if (c.xMax != null && hook.x > c.xMax) continue;
    hook.tx += (c.vx || 0) * dt;
    hook.depth += (c.vy || 0) * dt;
  }
  for (const v of phase2.vents) {
    if (hook.depth < v.min || hook.depth > v.max) continue;
    const dx = hook.x - (v.x || 0);
    if (Math.abs(dx) <= (v.radius || 1)) hook.depth -= (v.lift || 0) * dt;
  }
}

export function tickLureSkills(sim, dt) {
  for (const skill of phase2.lureSkills) {
    if (skill && typeof skill.update === 'function') skill.update(sim, dt);
  }
}

export function activeBoss(depth) {
  for (const b of phase2.bosses) {
    if (!b.defeated && depth >= b.min && depth <= b.max) return b;
  }
  return null;
}

export function findChest(hook) {
  for (const chest of phase2.chests) {
    if (chest.opened) continue;
    const dx = hook.x - chest.x;
    const dy = hook.depth - chest.depth;
    const r = chest.r || 1.2;
    if (dx * dx + dy * dy <= r * r) return chest;
  }
  return null;
}
