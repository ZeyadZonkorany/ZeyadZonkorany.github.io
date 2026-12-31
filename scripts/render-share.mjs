// Run with the Astro dev server up, e.g. node scripts/render-share.mjs http://localhost:4321
// The checked-in still lets crawlers see the homepage art without executing WebGL.
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const fontFile = import.meta.resolve('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2');
const font = await readFile(new URL(fontFile), 'base64');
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
      @font-face {
        font-family: 'DM Sans';
        font-weight: 100 1000;
        src: url(data:font/woff2;base64,${font}) format('woff2');
      }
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
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 22px;
        color: #e6c3a5;
        font: 440 32px/1.2 'DM Sans', sans-serif;
        letter-spacing: -.01em;
        background: radial-gradient(ellipse 365px 156px, #101513 0%, #101513d9 52%, transparent);
      }
    </style>
    <canvas></canvas>
    <main>
      <svg width="280" viewBox="0 0 431 102" fill="#eee9d8">${letters}</svg>
      <span>Web Security Research</span>
    </main>`);
  await page.evaluate(async () => {
    await document.fonts.ready;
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
