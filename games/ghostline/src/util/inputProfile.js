/** Coarse-pointer / touch-primary detection for HUD copy and hints. */
export function isTouchPrimary() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
  const tp = navigator.maxTouchPoints || 0;
  return tp > 0 && !window.matchMedia('(hover: hover)').matches;
}

export function applyInputProfile() {
  const root = document.getElementById('game-root');
  if (!root) return;
  root.classList.toggle('touch-ui', isTouchPrimary());
}