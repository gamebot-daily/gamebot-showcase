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
    g.strokeStyle = '#2a313a';
    g.lineWidth = 2;
    const step = 32;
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
    g.fillStyle = '#7d8b9c';
    for (let i = 0; i < 48; i++) {
      const rx = (i * 47) % w;
      const ry = (i * 31) % h;
      g.beginPath();
      g.arc(rx + 4, ry + 4, 2, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function cautionStripeTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#1a1a1a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc857';
    for (let i = -h; i < w + h; i += 16) {
      g.save();
      g.translate(i, 0);
      g.rotate(0.785);
      g.fillRect(0, 0, 8, h * 2);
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
    g.fillRect(4, h / 2 - 4, w - 8, 8);
    g.shadowColor = col;
    g.shadowBlur = lit ? 12 : 6;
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