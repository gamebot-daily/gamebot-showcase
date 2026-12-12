/* A small second view for the journal. Drag rotates the caught fish. */

import * as THREE from 'three';
import { buildCreature } from './creatures.js?v=aa3-p4';

export function createAquarium(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
  } catch (err) {
    return { ok: false, error: err, open() {}, close() {}, resize() {}, frame() {}, get yaw() { return 0; } };
  }
  renderer.setClearColor(0x0c3048, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c3048, 0.045);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  camera.position.set(0.2, 0.35, 4.2);

  scene.add(new THREE.AmbientLight(0xc5e6ff, 0.55));
  const key = new THREE.DirectionalLight(0xfff0d4, 1.6);
  key.position.set(2.5, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x6ec8ff, 0.7);
  fill.position.set(-3, 1, -2);
  scene.add(fill);
  const rim = new THREE.PointLight(0x9aefff, 6, 8, 2);
  rim.position.set(-1.2, 1.4, 1.6);
  scene.add(rim);

  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 24),
    new THREE.MeshStandardMaterial({ color: 0xc2a36a, roughness: 0.95 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = -1.15;
  scene.add(sand);

  const glassMat = new THREE.MeshBasicMaterial({ color: 0xb7e7ff, transparent: true, opacity: 0.18, depthWrite: false });
  const tank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.5, 2.2), glassMat);
  scene.add(tank);

  const bubbles = [];
  const bGeo = new THREE.SphereGeometry(0.035, 6, 5);
  const bMat = new THREE.MeshBasicMaterial({ color: 0xe7f7ff, transparent: true, opacity: 0.65, depthWrite: false });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(bGeo, bMat);
    m.position.set((Math.random() - 0.5) * 2.2, -1 + Math.random() * 2, (Math.random() - 0.5) * 1.2);
    m.userData.s = 0.15 + Math.random() * 0.25;
    scene.add(m);
    bubbles.push(m);
  }

  let fish = null;
  let active = false;
  let spin = 0.5;
  let dragging = false;
  let lastX = 0;
  let width = 2;
  let height = 2;
  let sample = { r: 0, g: 0, b: 0, triangles: 0 };

  function clearFish() {
    if (!fish) return;
    scene.remove(fish);
    fish.traverse(obj => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => m.dispose());
    });
    fish = null;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(2, rect.width);
    height = Math.max(2, rect.height);
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  function open(sp) {
    clearFish();
    fish = buildCreature(sp, 0.4);
    const fit = sp.shape === 'eel' || sp.shape === 'sword' ? 1.15 : 1.45;
    fish.scale.setScalar(fit);
    fish.position.y = 0.05;
    scene.add(fish);
    active = true;
    resize();
  }

  function close() {
    active = false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    dragging = true;
    lastX = e.clientX;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    spin += dx * 0.012;
  });
  function endDrag(e) {
    dragging = false;
    if (e && e.pointerId != null) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* optional */ }
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function frame(now) {
    if (!active || !fish) return sample;
    const time = (now || performance.now()) / 1000;
    if (!dragging) spin += 0.004;
    fish.rotation.y = spin;
    if (fish.userData.tick) fish.userData.tick(time);
    for (const b of bubbles) {
      b.position.y += b.userData.s * 0.016;
      if (b.position.y > 1.15) b.position.y = -1.1;
    }
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const w = renderer.drawingBufferWidth;
    const h = renderer.drawingBufferHeight;
    gl.readPixels((w * 0.5) | 0, (h * 0.48) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    sample = {
      r: px[0], g: px[1], b: px[2],
      triangles: renderer.info.render.triangles,
      yaw: spin
    };
    return sample;
  }

  return {
    ok: true,
    open,
    close,
    resize,
    frame,
    get yaw() { return spin; },
    get sample() { return sample; }
  };
}
