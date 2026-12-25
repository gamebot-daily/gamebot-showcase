import { WORLD } from './urban-map.js';

export function createCamera() {
  return {
    x: WORLD.w / 2,
    y: WORLD.h * 0.72,
    zoom: 0.62,
    minZoom: 0.28,
    maxZoom: 2.4,
  };
}

export function fitCamera(cam, play) {
  const base = Math.min(play.w / WORLD.w, play.h / WORLD.h);
  cam.zoom = base * 0.96;
  cam.x = WORLD.w / 2;
  cam.y = WORLD.h / 2;
}

export function clampCamera(cam) {
  cam.zoom = Math.max(cam.minZoom, Math.min(cam.maxZoom, cam.zoom));
}