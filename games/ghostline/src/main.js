import './styles.css';
import { GameEngine } from './core/GameEngine.js';
import { applyInputProfile } from './util/inputProfile.js';
import {
  preloadCharacterModels,
  getCharacterTemplateClipCounts,
  measureSoldierArmRaise,
  measureSoldierArmSpread,
  measureSoldierUpright
} from './entities/CharacterModels.js';

window.addEventListener('DOMContentLoaded', () => {
  applyInputProfile();
  window.matchMedia('(hover: none), (pointer: coarse)').addEventListener('change', applyInputProfile);
  (async () => {
    await preloadCharacterModels();
    const engine = new GameEngine();
    engine.characterTemplateClips = getCharacterTemplateClipCounts();
    engine.measureSoldierArmRaise = measureSoldierArmRaise;
    engine.measureSoldierArmSpread = measureSoldierArmSpread;
    engine.measureSoldierUpright = measureSoldierUpright;
    window.__GHOSTLINE__ = engine;
  })();
});
