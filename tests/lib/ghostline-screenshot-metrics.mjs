import { PNG } from 'pngjs';

function luma(r, g, b) {
  return (r + g + b) / 3;
}

function sat(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : ((max - min) / max) * 100;
}

function isOrange(r, g, b) {
  return (
    (r > 158 && g > 48 && g < 195 && b < 95 && r - b > 42) ||
    (r > 198 && g > 88 && g < 210 && b < 75 && r - g < 55)
  );
}

export function samplePngDisk(img, cx, cy, radiusPx) {
  const { width, height, data } = img;
  const rs = [];
  const gs = [];
  const bs = [];
  const r2 = radiusPx * radiusPx;
  for (let y = Math.floor(cy - radiusPx); y <= Math.ceil(cy + radiusPx); y += 2) {
    for (let x = Math.floor(cx - radiusPx); x <= Math.ceil(cx + radiusPx); x += 2) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const i = (width * y + x) << 2;
      const a = data[i + 3];
      if (a < 12) continue;
      rs.push(data[i]);
      gs.push(data[i + 1]);
      bs.push(data[i + 2]);
    }
  }
  if (!rs.length) return null;
  const r = rs.reduce((a, b) => a + b, 0) / rs.length;
  const g = gs.reduce((a, b) => a + b, 0) / gs.length;
  const b = bs.reduce((a, b) => a + b, 0) / bs.length;
  return { r, g, b, luma: luma(r, g, b), sat: sat(r, g, b), hits: rs.length };
}

function scanRegion(img, region, step = 4) {
  const { width, height } = img;
  const x0 = Math.floor(region.x0 * width);
  const x1 = Math.floor(region.x1 * width);
  const y0 = Math.floor(region.y0 * height);
  const y1 = Math.floor(region.y1 * height);
  const lumas = [];
  const sats = [];
  const rg = [];
  let orange = 0;
  let samples = 0;
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const s = samplePngDisk(img, x + 0.5, y + 0.5, 2);
      if (!s) continue;
      samples++;
      lumas.push(s.luma);
      sats.push(s.sat);
      rg.push(s.g / Math.max(s.r, 1));
      if (isOrange(s.r, s.g, s.b)) orange++;
    }
  }
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  return {
    samples,
    avgLuma: avg(lumas),
    avgSat: avg(sats),
    avgGreenRed: avg(rg),
    orangeRatio: samples ? orange / samples : 0,
  };
}

/** Vertical luminance profile in a column band — tall narrow bright core => column turret. */
export function columnScore(img, region) {
  const { width, height, data } = img;
  const x0 = Math.floor(region.x0 * width);
  const x1 = Math.floor(region.x1 * width);
  const y0 = Math.floor(region.y0 * height);
  const y1 = Math.floor(region.y1 * height);
  let brightCells = 0;
  let totalCells = 0;
  const colHeights = [];
  for (let x = x0; x < x1; x += 3) {
    let run = 0;
    let maxRun = 0;
    for (let y = y0; y < y1; y++) {
      const i = (width * y + x) << 2;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const L = luma(r, g, b);
      const S = sat(r, g, b);
      totalCells++;
      const bright = L > 48 && L < 245 && S > 10;
      if (bright) {
        run++;
        brightCells++;
      } else {
        maxRun = Math.max(maxRun, run);
        run = 0;
      }
    }
    maxRun = Math.max(maxRun, run);
    colHeights.push(maxRun);
  }
  const bandH = y1 - y0;
  const maxColRun = colHeights.length ? Math.max(...colHeights) : 0;
  return {
    brightFraction: totalCells ? brightCells / totalCells : 0,
    maxColumnRunPx: maxColRun,
    columnAspect: bandH > 0 ? maxColRun / bandH : 0,
  };
}

/**
 * Sample helipad character anchors and floor from a 2× device screenshot.
 * @param {Buffer} pngBuffer
 * @param {{ anchorPoints: Array, viewport: {w,h}, turretScreenBand?: object }} layout
 */
export function colorMetricsFromScreenshot(pngBuffer, layout) {
  const img = PNG.sync.read(pngBuffer);
  const scale = layout?.viewport?.w ? img.width / layout.viewport.w : 2;
  const roles = {};
  for (const a of layout?.anchorPoints || []) {
    if (!a?.sx || !a?.sy) continue;
    const sample = samplePngDisk(img, a.sx * scale, a.sy * scale, 14);
    if (!sample) continue;
    const type = a.role.startsWith('striker') ? 'striker' : a.role;
    const prev = roles[type];
    if (!prev || sample.sat > prev.sat) {
      roles[type] = { ...sample, sx: a.sx, sy: a.sy, anchor: a.role };
    }
  }

  const floorSamples = [];
  for (let fy = 0.57; fy <= 0.69; fy += 0.035) {
    for (let fx = 0.24; fx <= 0.76; fx += 0.035) {
      const s = samplePngDisk(img, fx * img.width, fy * img.height, 5);
      if (!s || s.luma > 105) continue;
      floorSamples.push(s);
    }
  }
  let floor = null;
  if (floorSamples.length) {
    const avgLuma = floorSamples.reduce((a, s) => a + s.luma, 0) / floorSamples.length;
    const avgG = floorSamples.reduce((a, s) => a + s.g, 0) / floorSamples.length;
    const avgR = floorSamples.reduce((a, s) => a + s.r, 0) / floorSamples.length;
    const avgB = floorSamples.reduce((a, s) => a + s.b, 0) / floorSamples.length;
    floor = {
      r: avgR,
      g: avgG,
      b: avgB,
      luma: avgLuma,
      avgLuma,
      avgGreenRed: avgR > 0 ? avgG / avgR : 0,
      sampleCount: floorSamples.length,
    };
  }

  let orangeHits = 0;
  let orangeSamples = 0;
  for (let fy = 0.34; fy <= 0.76; fy += 0.025) {
    for (let fx = 0.12; fx <= 0.9; fx += 0.025) {
      const s = samplePngDisk(img, fx * img.width, fy * img.height, 2);
      if (!s) continue;
      orangeSamples++;
      if (isOrange(s.r, s.g, s.b)) orangeHits++;
    }
  }

  const fixedTurretBand = { x0: 0.38, x1: 0.58, y0: 0.36, y1: 0.58 };
  const turretBand = columnScore(img, fixedTurretBand);

  return {
    roles,
    floor,
    orange: { hits: orangeHits, samples: orangeSamples, ratio: orangeSamples ? orangeHits / orangeSamples : 0 },
    turretBand,
    width: img.width,
    height: img.height,
    scale,
  };
}

/**
 * Analyze helipad portrait screenshot (390×844 logical, 2× PNG).
 */
export function analyzeHelipadScreenshot(pngBuffer, layout = null) {
  const img = PNG.sync.read(pngBuffer);
  const color = layout ? colorMetricsFromScreenshot(pngBuffer, layout) : null;
  return {
    ...(color || {}),
    floorScan: scanRegion(img, { x0: 0.12, x1: 0.88, y0: 0.5, y1: 0.72 }),
    playfield: scanRegion(img, { x0: 0.1, x1: 0.95, y0: 0.32, y1: 0.78 }, 6),
    width: img.width,
    height: img.height,
  };
}

export async function captureHelipadScreenshot(page) {
  return page.screenshot({ type: 'png', fullPage: false });
}