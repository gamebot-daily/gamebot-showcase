import './styles.css';
import { GameEngine } from './core/GameEngine.js';
import { applyInputProfile } from './util/inputProfile.js';

window.addEventListener('DOMContentLoaded', () => {
  applyInputProfile();
  window.matchMedia('(hover: none), (pointer: coarse)').addEventListener('change', applyInputProfile);
  window.__GHOSTLINE__ = new GameEngine();
});
