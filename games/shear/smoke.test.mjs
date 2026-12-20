import { runShearV1 } from '../../tests/shear-v1.mjs';
import { runShearRegressionSim, runShearRegressionBrowser } from '../../tests/shear-regression.mjs';

const GAME_VER = 'shear-2d-2';

export async function run({ page, url, assert, screenshot }) {
  const base = url.includes('?') ? url.split('?')[0] : url;
  const gameUrl = `${base}?v=${GAME_VER}`;
  await page.goto(gameUrl, { waitUntil: 'networkidle', timeout: 60_000 });

  runShearRegressionSim(assert);

  await runShearRegressionBrowser(page, assert);

  await page.goto(gameUrl, { waitUntil: 'networkidle', timeout: 60_000 });
  await runShearV1(page, {
    assert,
    shot: (name) => screenshot(name),
  });
}