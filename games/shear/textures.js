import * as THREE from './vendor/three.module.min.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function deckPlateTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3a4350';
    g.fillRect(0, 0, w, h);
    const step = 32;
    g.strokeStyle = '#252c36';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += step) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    g.fillStyle = '#6c7b8d';
    for (let i = 0; i < 64; i++) {
      const rx = 6 + ((i * 41) % (w - 12));
      const ry = 6 + ((i * 29) % (h - 12));
      g.beginPath();
      g.arc(rx, ry, 2.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8a97a8';
      g.beginPath();
      g.arc(rx - 0.4, ry - 0.4, 0.7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#6c7b8d';
    }
    g.fillStyle = 'rgba(63, 224, 255, 0.35)';
    for (let y = step / 2; y < h; y += step * 2) {
      g.fillRect(4, y - 1, w - 8, 2);
    }
    g.fillStyle = 'rgba(255, 138, 31, 0.25)';
    for (let x = step; x < w; x += step * 3) {
      g.fillRect(x - 1, 4, 2, h - 8);
    }
  });
}

export function cautionStripeTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#111418';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc857';
    for (let i = -h; i < w + h; i += 14) {
      g.save();
      g.translate(i, 0);
      g.rotate(0.785);
      g.fillRect(0, 0, 7, h * 2);
      g.restore();
    }
  });
}

export function conduitTex(lit = false) {
  return canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#2a3038';
    g.fillRect(0, 0, w, h);
    const col = lit ? '#3dff9a' : '#ff8a1f';
    g.fillStyle = col;
    g.fillRect(4, h / 2 - 5, w - 8, 10);
    g.shadowColor = col;
    g.shadowBlur = lit ? 14 : 8;
    g.fillRect(4, h / 2 - 2, w - 8, 4);
  });
}

export function emberParticleTex() {
  return canvasTex(32, 32, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,138,31,0.9)');
    gr.addColorStop(0.5, 'rgba(255,60,30,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
}