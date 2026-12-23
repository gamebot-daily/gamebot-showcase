import { mkdir, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Record touch-driven gameplay: WebM video + PNG frame strip (2s interval).
 */
export async function runGameplayCapture({
  browser,
  baseUrl,
  slug,
  entry,
  durationSec = 60,
  artifactsDir,
  driveTouch,
  viewport = { width: 390, height: 844 },
}) {
  await mkdir(artifactsDir, { recursive: true });
  const videoDir = join(artifactsDir, `${slug}-capture-video`);
  await mkdir(videoDir, { recursive: true });

  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    locale: 'en-US',
    recordVideo: {
      dir: videoDir,
      size: { width: viewport.width, height: viewport.height },
    },
  });
  const page = await context.newPage();
  const url = `${baseUrl}/games/${slug}/${entry}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });

  const framesDir = join(artifactsDir, `${slug}-capture-frames`);
  await mkdir(framesDir, { recursive: true });

  const endAt = Date.now() + durationSec * 1000;
  const frameIntervalMs = 2000;
  let frame = 0;
  let nextFrameAt = Date.now();

  const defaultTouchLoop = async () => {
    const canvas =
      (await page.$('canvas#webgl-canvas')) ||
      (await page.$('canvas#view')) ||
      (await page.$('canvas'));
    const box = canvas ? await canvas.boundingBox() : null;
    while (Date.now() < endAt) {
      if (box) {
        await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.55);
      }
      await page.waitForTimeout(900);
    }
  };

  const touchPromise = driveTouch
    ? driveTouch(page, { durationSec, endAt })
    : defaultTouchLoop();

  while (Date.now() < endAt) {
    if (Date.now() >= nextFrameAt) {
      const path = join(framesDir, `frame-${String(frame).padStart(4, '0')}.png`);
      await page.screenshot({ path, fullPage: false });
      frame++;
      nextFrameAt += frameIntervalMs;
    }
    await page.waitForTimeout(150);
  }

  await touchPromise.catch(() => {});

  await page.screenshot({
    path: join(artifactsDir, `${slug}-capture-final.png`),
    fullPage: false,
  });

  const video = page.video();
  await context.close();

  let videoPath = null;
  if (video) {
    videoPath = join(artifactsDir, `${slug}-capture-${durationSec}s.webm`);
    await video.saveAs(videoPath);
    const leftover = await readdir(videoDir).catch(() => []);
    for (const f of leftover) {
      await unlink(join(videoDir, f)).catch(() => {});
    }
  }
  return { videoPath, framesDir, frameCount: frame };
}