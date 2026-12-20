import * as THREE from './vendor/three.module.min.js';

let seed = 7;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function deckPlateTex() {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#3a4350';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 70 + rnd() * 36;
      g.fillStyle = 'rgba(' + v + ',' + (v + 6) + ',' + (v + 14) + ',0.16)';
      g.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    const P = 128;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const ox = x * P;
        const oy = y * P;
        const shade = 0.92 + rnd() * 0.16;
        g.fillStyle =
          'rgba(' +
          Math.floor(58 * shade) +
          ',' +
          Math.floor(67 * shade) +
          ',' +
          Math.floor(80 * shade) +
          ',1)';
        g.fillRect(ox + 3, oy + 3, P - 6, P - 6);
        g.strokeStyle = 'rgba(190,205,220,0.5)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ox + 4, oy + P - 4);
        g.lineTo(ox + 4, oy + 4);
        g.lineTo(ox + P - 4, oy + 4);
        g.stroke();
        g.strokeStyle = 'rgba(10,14,20,0.75)';
        g.beginPath();
        g.moveTo(ox + P - 4, oy + 4);
        g.lineTo(ox + P - 4, oy + P - 4);
        g.lineTo(ox + 4, oy + P - 4);
        g.stroke();
        g.strokeStyle = 'rgba(37,44,54,0.7)';
        g.lineWidth = 3;
        g.strokeRect(ox + 22, oy + 22, P - 44, P - 44);
        for (const [rx, ry] of [
          [13, 13],
          [P - 13, 13],
          [13, P - 13],
          [P - 13, P - 13],
          [P / 2, 13],
          [P / 2, P - 13],
          [13, P / 2],
          [P - 13, P / 2],
        ]) {
          g.fillStyle = '#1a2029';
          g.beginPath();
          g.arc(ox + rx, oy + ry, 5, 0, 7);
          g.fill();
          const grd = g.createRadialGradient(ox + rx - 1.5, oy + ry - 1.5, 0.5, ox + rx, oy + ry, 4);
          grd.addColorStop(0, '#d5dee8');
          grd.addColorStop(1, '#6c7b8d');
          g.fillStyle = grd;
          g.beginPath();
          g.arc(ox + rx, oy + ry, 3.6, 0, 7);
          g.fill();
        }
      }
    }
    g.fillStyle = 'rgba(37,44,54,0.95)';
    for (let i = 0; i <= 4; i++) {
      g.fillRect(i * P - 1.5, 0, 3, 512);
      g.fillRect(0, i * P - 1.5, 512, 3);
    }
  });
}

export function roughTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8a8a';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 90 + rnd() * 110;
    g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.25)';
    g.fillRect(rnd() * 256, rnd() * 256, 3, 1 + rnd() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function cautionStripeTex() {
  return canvasTex(
    256,
    64,
    (g) => {
      g.fillStyle = '#e8b21c';
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#141414';
      for (let x = -64; x < 320; x += 48) {
        g.beginPath();
        g.moveTo(x, 64);
        g.lineTo(x + 24, 64);
        g.lineTo(x + 24 + 64, 0);
        g.lineTo(x + 64, 0);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 0, 256, 3);
      g.fillRect(0, 61, 256, 3);
    },
    [3, 1]
  );
}

export function conduitTex(lit = false) {
  return canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#10141a';
    g.fillRect(0, 0, w, h);
    const col = lit ? '#3dff9a' : '#3fe0ff';
    g.fillStyle = col;
    g.fillRect(4, h / 2 - 5, w - 8, 10);
    g.shadowColor = col;
    g.shadowBlur = lit ? 14 : 10;
    g.fillRect(4, h / 2 - 2, w - 8, 4);
  });
}

export function glowSprite(inner, outer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.25, outer);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function emberParticleTex() {
  return glowSprite('rgba(255,240,200,1)', 'rgba(255,130,30,0.75)');
}

export function riftGradientTex() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
