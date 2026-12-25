import { WORLD } from './urban-map.js';

export function createCamera() {
  return {
    x: WORLD.w / 2,
    y: WORLD.h * 0.84,
    zoom: 0.54,
    minZoom: 0.28,
    maxZoom: 2.4,
  };
}

export function fitCamera(cam, play) {
  const base = Math.min(play.w / WORLD.w, play.h / WORLD.h);
  cam.zoom = base * 0.96;
  cam.x = WORLD.w / 2;
  cam.y = WORLD.h / 2;
  clampCamera(cam, play);
}

export function clampCamera(cam, play) {
  cam.zoom = Math.max(cam.minZoom, Math.min(cam.maxZoom, cam.zoom));
  if (!play) return;

  const halfW = play.w / cam.zoom / 2;
  const halfH = play.h / cam.zoom / 2;
  const minX = halfW;
  const maxX = WORLD.w - halfW;
  const minY = halfH;
  const maxY = WORLD.h - halfH;

  if (minX <= maxX) cam.x = Math.max(minX, Math.min(maxX, cam.x));
  else cam.x = WORLD.w / 2;

  if (minY <= maxY) cam.y = Math.max(minY, Math.min(maxY, cam.y));
  else cam.y = WORLD.h / 2;
}