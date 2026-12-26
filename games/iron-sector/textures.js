/** Pre-baked procedural patterns — gritty modern ops (startup only) */

function hash(x, y, s = 0) {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

function bakePattern(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  paint(g, w, h);
  return c;
}

export function createGrittyTextures(ctx) {
  const asphaltC = bakePattern(96, 96, (g, w, h) => {
    g.fillStyle = '#4a4f54';
    g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = hash(x, y) * 28 - 14;
        img.data[i] = 68 + n;
        img.data[i + 1] = 72 + n;
        img.data[i + 2] = 78 + n;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(35,38,42,0.55)';
    g.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const x0 = hash(i, 1) * w;
      const y0 = hash(i, 2) * h;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + (hash(i, 3) - 0.5) * 40, y0 + (hash(i, 4) - 0.5) * 40);
      g.stroke();
    }
  });

  const concreteC = bakePattern(64, 64, (g, w, h) => {
    g.fillStyle = '#8a8f92';
    g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = hash(x, y, 2) * 18 - 9;
        const v = 134 + n;
        img.data[i] = v;
        img.data[i + 1] = v + 1;
        img.data[i + 2] = v + 3;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });

  const grassC = bakePattern(80, 80, (g, w, h) => {
    g.fillStyle = '#4a5c42';
    g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = hash(x, y, 5) * 22 - 8;
        img.data[i] = 58 + n * 0.4;
        img.data[i + 1] = 78 + n;
        img.data[i + 2] = 52 + n * 0.3;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });

  const tarC = bakePattern(72, 72, (g, w, h) => {
    g.fillStyle = '#3c4044';
    g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = hash(x, y, 9) * 20 - 10;
        const v = 58 + n;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v + 2;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(90,85,75,0.15)';
    for (let i = 0; i < 40; i++) {
      g.fillRect(hash(i, 8) * w, hash(i, 9) * h, 2, 2);
    }
  });

  return {
    asphalt: ctx.createPattern(asphaltC, 'repeat'),
    concrete: ctx.createPattern(concreteC, 'repeat'),
    grass: ctx.createPattern(grassC, 'repeat'),
    tarRoof: ctx.createPattern(tarC, 'repeat'),
    asphaltC,
    concreteC,
    grassC,
    tarC,
  };
}

export const SHADOW = { dx: 0.35, dy: 0.5, alpha: 0.42 };