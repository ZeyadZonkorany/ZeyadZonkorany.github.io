// Run with the Astro dev server up, e.g. node scripts/render-share.mjs http://localhost:4321
// The checked-in still lets crawlers see the homepage art without executing WebGL.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  });
  await page.goto(process.argv[2] ?? 'http://localhost:4321/');
  const letters = await page.locator('#display-letters').evaluate(node => node.outerHTML);

  // Compose a clean 1.91:1 frame using the same glyphs and shader as the homepage.
  await page.setContent(`<!doctype html>
    <style>
      body { margin: 0; overflow: hidden; background: #101513; }
      canvas {
        position: absolute;
        left: 559px;
        top: 349px;
        transform-origin: 70.6% 50.4%;
        transform: translate(-70.6%, -50.4%) rotate(198deg);
        filter: brightness(1.57) saturate(1.28);
      }
      main {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;
        background: radial-gradient(ellipse 400px 118px, #101513 0%, #101513c2 51%, transparent);
      }
    </style>
    <canvas></canvas>
    <main><svg width="564" viewBox="0 0 431 102" fill="#eee9d8">${letters}</svg></main>`);
  await page.evaluate(async () => {
    const { createRibbon } = await import('/src/scripts/ribbon.ts');
    const canvas = document.querySelector('canvas');
    const ribbon = createRibbon(canvas);
    if (!ribbon) throw new Error('WebGL is required to render the share card.');
    canvas.style.width = '2450px';
    canvas.style.height = '1544px';
    ribbon.resize(2450, 1544, 1.28, false, false);
    ribbon.draw(-.04, 0, 0, 0, 0, 0);
  });

  await mkdir('src/assets', { recursive: true });
  // Astro fingerprints the JPEG. Keep /social.png current for previously shared links.
  await page.screenshot({ path: 'src/assets/zonkor-ribbon.jpg', quality: 94 });
  await page.screenshot({ path: 'public/social.png' });
} finally {
  await browser.close();
}
