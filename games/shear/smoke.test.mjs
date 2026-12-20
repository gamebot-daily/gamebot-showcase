import { runShearV1 } from '../../tests/shear-v1.mjs';

export async function run({ page, url, assert, screenshot }) {
  const gameUrl = url.includes('?') ? `${url.split('?')[0]}?v=shear-2d-1` : `${url}?v=shear-2d-1`;
  await page.goto(gameUrl, { waitUntil: 'networkidle', timeout: 60_000 });
  await runShearV1(page, {
    assert,
    shot: (name) => screenshot(name),
  });
}