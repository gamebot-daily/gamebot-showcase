import './styles.css';
import { GameEngine } from './core/GameEngine.js';
import { applyInputProfile } from './util/inputProfile.js';
import { preloadCharacterModels } from './entities/CharacterModels.js';

window.addEventListener('DOMContentLoaded', () => {
  applyInputProfile();
  window.matchMedia('(hover: none), (pointer: coarse)').addEventListener('change', applyInputProfile);
  (async () => {
    await preloadCharacterModels();
    window.__GHOSTLINE__ = new GameEngine();
  })();
});
