import './styles.css';
import { GameEngine } from './core/GameEngine.js';

window.addEventListener('DOMContentLoaded', () => {
  window.__GHOSTLINE__ = new GameEngine();
});
