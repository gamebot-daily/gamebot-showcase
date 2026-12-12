/* Phase 5: world map, region unlocks, and regional field dressing.
   Fish, traps, and the dive still live in the sim. */

import {
  REGIONS, isRegionOpen, regionById, regionCaught, regionRequirementMet, regionUnlockText, speciesIn
} from './data.js?v=aa3-p5';
import { saveGame } from './save.js?v=aa3-p5';
import { phase2 } from './future.js?v=aa3-p5';

export function regionBoard(save) {
  const here = (save && save.region) || 'atoll';
  return REGIONS.map(r => {
    const species = speciesIn(r.id);
    const legends = species.filter(s => s.leg);
    let legs = 0;
    for (const s of legends) {
      if ((save.jr && save.jr[s.id]) || (save.legends && save.legends[s.id])) legs++;
    }
    const open = isRegionOpen(save, r.id);
    const met = open || regionRequirementMet(save, r);
    return {
      id: r.id,
      name: r.name,
      short: r.short,
      blurb: r.blurb,
      open,
      here: here === r.id,
      met,
      need: regionUnlockText(r),
      caught: regionCaught(save, r.id),
      total: species.length,
      legends: legs,
      legendTotal: legends.length
    };
  });
}

export function beginSail(save, id) {
  const region = REGIONS.find(r => r.id === id);
  if (!region) return { ok: false, reason: 'missing' };
  if (!Array.isArray(save.regions)) save.regions = ['atoll'];
  if (!save.regions.includes('atoll')) save.regions.unshift('atoll');
  const open = isRegionOpen(save, region.id);
  if (!open) {
    if (!regionRequirementMet(save, region)) {
      return { ok: false, reason: 'locked', need: regionUnlockText(region), name: region.name };
    }
    save.regions.push(region.id);
  }
  if (((save.region) || 'atoll') === region.id) {
    saveGame(save);
    return { ok: false, reason: 'here', name: region.name, id: region.id };
  }
  const from = save.region || 'atoll';
  save.region = region.id;
  if (!Array.isArray(save.visited)) save.visited = ['atoll'];
  if (!save.visited.includes(region.id)) save.visited.push(region.id);
  saveGame(save);
  return { ok: true, id: region.id, name: region.name, from, region: regionById(region.id) };
}

/* Shallow currents and vents so a short cast still shows the region. */
export function applyRegionField(sim) {
  if (!sim || sim.tutorial || sim.ambient) return;
  const id = sim.region || 'atoll';
  const max = sim.maxDepth || 0;
  if (max < 16 || id === 'atoll') return;
  const hi = Math.max(18, Math.min(max - 2, 96));
  if (id === 'fjord') {
    for (const c of phase2.currents) c.color = '#b7f4ff';
    phase2.vents.length = 0;
    phase2.currents.push({
      id: 'fjord-drift', min: 16, max: hi, xMin: -2.6, xMax: 2.6, vx: 0.7, vy: 4, color: '#d7fbff'
    });
    phase2.vents.push({
      id: 'fjord-well', x: -1.5, min: 20, max: Math.min(hi, 80), radius: 1.05, lift: 22, color: '#d7fbff', cold: true
    });
  } else if (id === 'ruins') {
    for (const c of phase2.currents) c.color = '#7dffc2';
    phase2.currents.push({
      id: 'rune-current', min: 14, max: hi, xMin: -2.6, xMax: 2.6, vx: -0.85, vy: 5, color: '#b6ff6a'
    });
  } else if (id === 'caldera') {
    for (const c of phase2.currents) c.color = '#ff7a3a';
    phase2.vents.push({
      id: 'caldera-mouth', x: 0.35, min: 18, max: Math.min(hi, 90), radius: 1.2, lift: 36, color: '#ff4a18'
    });
  }
}
