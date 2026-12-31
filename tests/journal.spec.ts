import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile, access } from 'node:fs/promises';

const researchLinks = [
  ['When CSS Crosses the Boundary', 'https://zerosploit.co/resources/when-css-crosses-the-boundary'],
  ['Racing the Redirect: How HTTP 204 Preserved an XSS Sink', 'https://zerosploit.co/resources/racing-the-redirect-http-204-xss'],
];

test('dark is the default, navigation is separated, and the selected theme persists', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('zonkor-theme', 'light'));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zonkor.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { name: 'Projects.' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projects.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.project-card')).toHaveCount(2);
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('About.');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('Research contains both credited source links and archive filters work', async ({ page }) => {
  await page.goto('/writing/');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(9);
  await page.getByRole('button', { name: 'Research 6' }).click();
  await expect(page.locator('.archive-entry:visible')).toHaveCount(6);
  for (const [title, href] of researchLinks) {
    const link = page.locator('.archive-list').getByRole('link', { name: title, exact: false });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toContainText('ZeroSploit');
  }
  await page.getByRole('button', { name: 'CTF 4' }).click();
  await expect(page.locator('.archive-entry:visible')).toHaveCount(4);
  await page.getByRole('searchbox', { name: 'Search articles', exact: true }).fill('nothing-matches-this');
  await expect(page.getByRole('heading', { name: 'No articles found.' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('searchbox', { name: 'Search articles', exact: true }).blur();
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox', { name: 'Search articles', exact: true })).toBeFocused();
  await page.getByRole('searchbox', { name: 'Search articles', exact: true }).fill('repository');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search articles', exact: true }).fill('nothing-matches-this');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(9);
  await page.goto('/writing/?category=Research&q=CSS');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(2);
  await expect(page.locator('.archive-entry:visible a[href="/writing/sos-styles-origins-state/"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Research 6' })).toHaveAttribute('aria-pressed', 'true');
});

test('the homepage advertises a versioned ribbon image to link previews', async ({ page }) => {
  await page.goto('/');
  const meta = page.locator('meta[property="og:image"]');
  await expect(meta).toHaveCount(1);
  const image = new URL((await meta.getAttribute('content'))!);
  expect(image.origin).toBe('https://zeyadzonkorany.github.io');
  expect(image.pathname).toMatch(/^\/_astro\/zonkor-ribbon\.[\w-]+\.jpg$/);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', image.href);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /Zonkor — Web Security Research/);
  const response = await page.goto(image.pathname);
  expect(response?.headers()['content-type']).toContain('image/jpeg');
  await expect(page.locator('img')).toHaveJSProperty('naturalWidth', 1200);
  await expect(page.locator('img')).toHaveJSProperty('naturalHeight', 630);
});

test('Header Index Eclipse has its own poster, share image and full-size diagrams', async ({ page, request }) => {
  const path = '/writing/header-index-eclipse/';
  await page.goto('/');
  const feature = page.locator(`.research-feature[href="${path}"]`);
  await expect(feature.locator('.poster-eclipse')).toBeVisible();
  await expect(feature.locator('.poster-eclipse')).not.toContainText(/\d/);
  await feature.click();
  await expect(page.locator('.article-header h1')).toHaveText('Header Index Eclipse: When Header Position Rewrites Trust');
  await expect(page.locator('.article-cover .poster-eclipse')).toBeVisible();
  const source = await readFile('src/content/posts/header-index-eclipse.md', 'utf8');
  const headings = Array.from(source.matchAll(/^#{2,3} (.+)$/gm), match => match[1]);
  expect(headings.length).toBeGreaterThan(0);
  await expect(page.locator('.article-toc li a')).toHaveText(headings);
  const images = page.locator('.prose img');
  await expect(images).toHaveCount(3);
  for (const image of await images.all()) {
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(image.locator('..')).toHaveAttribute('href', (await image.getAttribute('src'))!);
  }
  const sharePath = '/images/header-index-eclipse/social.png';
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://zeyadzonkorany.github.io' + sharePath);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://zeyadzonkorany.github.io' + sharePath);
  const share = await request.get(sharePath);
  expect(share.headers()['content-type']).toContain('image/png');
  const png = await share.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test('dnsjava research is featured with its advisory, reproducer, and fix status', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.research-feature')).toHaveCount(6);
  await expect(page.locator('.research-feature[href="/writing/dnsjava-x25-unicode-digits/"] .poster-x25')).toBeVisible();
  for (const [, href] of researchLinks) {
    await expect(page.locator(`.research-feature[href="${href}"]`)).toBeVisible();
  }
  await page.locator('.research-feature[href="/writing/dnsjava-x25-unicode-digits/"]').click();
  await expect(page.locator('.article-header h1')).toHaveText('Digits In, GHOST Out');
  await expect(page.locator('.article-source')).toContainText('Published security advisory');
  await expect(page.locator('.article-source a')).toHaveAttribute('href', 'https://github.com/dnsjava/dnsjava/security/advisories/GHSA-whp4-9hfm-h8xr');
  await expect(page.locator('#article-body')).toContainText('decoded:  GHOST');
  await expect(page.locator('#fix-and-status')).toHaveText('Fix and status');
  await expect(page.locator('#article-body')).toContainText('3.7.0');
});

test('code blocks stay readable in both themes and keep controls visible while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/writing/dnsjava-x25-unicode-digits/');
  const frame = page.locator('.code-frame').nth(2);
  const pre = frame.locator('pre');
  await expect(frame.locator('.code-language')).toHaveText('java');
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const tokenBackground = await pre.locator('span').first().evaluate((token) => getComputedStyle(token).backgroundColor);
    expect(tokenBackground).toBe('rgba(0, 0, 0, 0)');
    const copy = frame.getByRole('button', { name: 'Copy code block' });
    const before = await copy.boundingBox();
    await pre.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    const after = await copy.boundingBox();
    expect(after!.x).toBeCloseTo(before!.x, 0);
    await pre.evaluate((element) => { element.scrollLeft = 0; });
  }
});

test('SOS and Wings are listed under both Research and CTF, once per archive view', async ({ page }) => {
  const paths = ['/writing/sos-styles-origins-state/', '/writing/wings-crossing-layers/'];
  await page.goto('/');
  for (const href of paths) {
    await expect(page.locator(`.research-feature[href="${href}"]`)).toBeVisible();
    await expect(page.locator(`.ctf-feature[href="${href}"]`)).toBeVisible();
  }
  const names = await page.locator('.cover, .ctf-cover').evaluateAll(els => els.map(el => getComputedStyle(el).viewTransitionName));
  expect(new Set(names).size).toBe(names.length);
  for (const category of ['Research', 'CTF', 'All']) {
    await page.goto('/writing/?category=' + category);
    for (const href of paths) {
      const entry = page.locator(`.archive-entry a[href="${href}"]`);
      await expect(entry).toBeVisible();
      await expect(entry.locator('.category-label')).toHaveText(['CTF', 'Research']);
    }
  }
  await page.locator('.search-trigger').click();
  await page.locator('#quick-search').fill('CTF Research');
  for (const href of paths) {
    await expect(page.locator(`.command-result[href="${href}"] .command-label`)).toContainText('CTF · Research');
  }
  for (const href of paths) {
    await page.goto(href);
    await expect(page.locator('.article-header .category-label')).toHaveText(['CTF', 'Research']);
  }
});

test('SOS and Wings keep their complete writeups and have distinct covers', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.ctf-feature')).toHaveCount(2);
  await expect(page.locator('.ctf-feature[href="/writing/sos-styles-origins-state/"] .poster-sos')).toBeVisible();
  await expect(page.locator('.ctf-feature[href="/writing/wings-crossing-layers/"] .poster-wings')).toBeVisible();

  await page.locator('.ctf-feature[href="/writing/sos-styles-origins-state/"]').click();
  await expect(page.locator('.article-header h1')).toHaveText('SOS: Styles, Origins, and State');
  await expect(page.locator('#article-body')).toContainText('The exact composition is version-sensitive.');
  expect(await page.locator('.prose pre').count()).toBeGreaterThan(20);

  await page.goto('/writing/wings-crossing-layers/');
  await expect(page.locator('.article-header h1')).toHaveText('Crossing layers: From HTTP state confusion to command execution through a forged callback');
  await expect(page.locator('#article-body')).toContainText('Redo the address calculations for each instance');
  expect(await page.locator('.prose pre').count()).toBeGreaterThan(15);
});

test('both CTF articles are discoverable and link to the original writeups', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.locator('.ctf-preview')).toHaveCount(2);
  await page.locator('.ctf-preview[href="/writing/end/"]').click();
  await expect(page.locator('.article-header h1')).toHaveText('EnD — Sekai CTF 2026');
  await expect(page.locator('.article-source a')).toHaveAttribute('href', 'https://github.com/ZeyadZonkorany/MY-CTF-CHALLENGES/blob/main/Sekai%20CTF%202026/EnD/writeup.md');
  await expect(page.locator('.article-source')).toContainText('Complete writeup');
  await page.getByRole('button', { name: 'Copy code block' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('K8s Pod');
  await page.getByRole('navigation', { name: 'Table of contents' }).getByRole('link', { name: 'Challenge Architecture', exact: true }).click();
  await expect(page.locator('#challenge-architecture')).toBeInViewport();
  await page.goto('/writing/?category=CTF');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(4);
  await page.getByRole('searchbox', { name: 'Search articles', exact: true }).fill('1nfin1ty');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
  await page.locator('.archive-entry:visible a').click();
  await expect(page.locator('.article-header h1')).toHaveText('1nfin1ty — 0xL4ugh CTF v5');
  await expect(page.locator('.article-source a')).toHaveAttribute('href', 'https://github.com/ZeyadZonkorany/MY-CTF-CHALLENGES/blob/main/0xL4ugh/1nfin1ty.md');
  await expect(page.locator('.article-source a')).toHaveAttribute('rel', 'noopener noreferrer');
});

test('site search supports shortcuts, results, keyboard selection, and focus return', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Search the site' });
  const search = dialog.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('CSS');
  await expect(dialog.getByRole('link')).toHaveCount(2);
  await expect(dialog.getByRole('link', { name: /When CSS Crosses the Boundary/ })).toHaveAttribute('href', researchLinks[0][1]);
  await expect(dialog.getByRole('link', { name: /SOS: Styles, Origins, and State/ })).toHaveAttribute('href', '/writing/sos-styles-origins-state/');
  await search.fill('doesnotexist');
  await expect(dialog.getByText('No results found.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeFocused();
  await page.keyboard.press('Meta+k');
  await expect(dialog).toBeVisible();
  await search.fill('About this blog');
  await page.keyboard.press('ArrowDown');
  await expect(dialog.locator('.command-result.active')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/writing\/a-place-for-the-details\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('About this blog');
  await page.keyboard.press('Control+k');
  await expect(dialog).toBeVisible();
  await search.fill('Projects');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/$/);
});

test('reading controls and article links work', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/writing/a-place-for-the-details/');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('.toast')).toHaveText('Link copied to clipboard');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/writing/a-place-for-the-details/');
  await page.getByRole('navigation', { name: 'Table of contents' }).getByRole('link', { name: 'Updates' }).click();
  await expect(page).toHaveURL(/#updates$/);
  await expect(page.locator('#updates')).toBeInViewport();
  await expect(page.locator('#reading-progress-bar')).not.toHaveCSS('transform', 'matrix(0, 0, 0, 1, 0, 0)');
  await page.locator('.article-tags').getByRole('link', { name: '#journal' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search articles', exact: true })).toHaveValue('journal');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
});

test('pages and search fit mobile, tablet, and desktop screens', async ({ page }) => {
  for (const width of [320, 360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/writing/', '/projects/', '/about/', '/writing/a-place-for-the-details/', '/writing/end/', '/writing/1nfin1ty/', '/writing/dnsjava-x25-unicode-digits/', '/writing/header-index-eclipse/', '/writing/sos-styles-origins-state/', '/writing/wings-crossing-layers/', '/404.html']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const sizes = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      expect(sizes.document, `${path} at ${width}px`).toBeLessThanOrEqual(sizes.viewport);
    }
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const rect = await page.locator('.command-menu').boundingBox();
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
  }
});

test('pages and search have no automated accessibility violations in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.goto('/');
    await page.evaluate((value) => localStorage.setItem('zonkor-theme-v2', value), theme);
    for (const path of ['/', '/writing/', '/projects/', '/about/', '/writing/a-place-for-the-details/', '/writing/end/', '/writing/1nfin1ty/', '/writing/dnsjava-x25-unicode-digits/', '/writing/header-index-eclipse/', '/writing/sos-styles-origins-state/', '/writing/wings-crossing-layers/']) {
      await page.goto(path);
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))));
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(results.violations, `${path} in ${theme}`).toEqual([]);
    }
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations, `Search in ${theme}`).toEqual([]);
  }
});

test('feeds, metadata, source attribution, and draft exclusion are correct', async ({ request }) => {
  const rss = await request.get('/rss.xml');
  expect(rss.ok()).toBeTruthy();
  expect(await rss.text()).toContain('About this blog');
  expect(await rss.text()).toContain('EnD — Sekai CTF 2026');
  expect(await rss.text()).toContain('1nfin1ty — 0xL4ugh CTF v5');
  expect(await rss.text()).toContain('/writing/dnsjava-x25-unicode-digits/');
  expect(await rss.text()).toContain('/writing/header-index-eclipse/');
  expect(await rss.text()).toContain('/writing/sos-styles-origins-state/');
  expect(await rss.text()).toContain('/writing/wings-crossing-layers/');
  expect(await rss.text()).not.toContain('Your first research entry');
  expect(await rss.text()).not.toContain('When CSS Crosses the Boundary');
  const sitemap = await readFile('dist/sitemap-0.xml', 'utf8');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/projects/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/end/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/1nfin1ty/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/dnsjava-x25-unicode-digits/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/header-index-eclipse/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/sos-styles-origins-state/');
  expect(sitemap).toContain('https://zeyadzonkorany.github.io/writing/wings-crossing-layers/');
  expect(sitemap).not.toContain('your-first-research-entry');
  await expect(access('dist/writing/your-first-research-entry/index.html')).rejects.toThrow();
  const html = await readFile('dist/writing/a-place-for-the-details/index.html', 'utf8');
  expect(html).toContain('application/ld+json');
  expect(html).toContain('https://zeyadzonkorany.github.io/writing/a-place-for-the-details/');
  for (const path of ['dist/index.html', 'dist/writing/index.html', 'dist/about/index.html', 'dist/404.html', 'public/social.svg']) {
    const content = await readFile(path, 'utf8');
    expect(content).not.toMatch(/look closer|loose threads|asking why|stay curious|more to notice/i);
  }
});

test('the site remains readable without JavaScript and respects reduced motion', async ({ browser, page }) => {
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto('http://127.0.0.1:4321/writing/a-place-for-the-details/');
  await expect(noJsPage.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(noJsPage.getByRole('heading', { name: 'Categories', exact: true })).toBeVisible();
  await noJsPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Writing', exact: true }).click();
  await expect(noJsPage.locator('.archive-entry')).toHaveCount(9);
  await expect(noJsPage.getByRole('button', { name: 'Search', exact: true })).toHaveCount(0);
  await expect(noJsPage.locator('.archive-controls')).not.toBeVisible();
  await noJsPage.locator('.brand').click();
  await expect(noJsPage.locator('.ribbon-fallback')).toBeVisible();
  await expect(noJsPage.locator('.motion-toggle')).toBeHidden();
  await noJs.close();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
});

test('the ribbon pauses, remembers the setting and follows reduced motion', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('.motion-toggle');
  await expect(page.locator('.ribbon-stage')).toHaveClass(/ready|still/);
  if (await page.locator('.ribbon-fallback').isVisible()) {
    await expect(toggle).toBeHidden();
    return;
  }
  // Sample only the middle of the moving artwork, clear of text and buttons.
  const sample = () => page.screenshot({ clip: { x: 820, y: 310, width: 360, height: 340 } });
  await expect(toggle).toHaveAccessibleName('Pause motion');
  await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished)));
  const start = await sample();
  await page.mouse.move(1030, 460);
  expect((await sample()).equals(start)).toBe(false);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Play motion');
  const paused = await sample();
  await page.mouse.move(930, 510);
  expect((await sample()).equals(paused)).toBe(true);
  await page.reload();
  await expect(toggle).toHaveAccessibleName('Play motion');
  await toggle.click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(toggle).toBeHidden();
  // Let the compositor present the last WebGL frame after the media query changes.
  await page.evaluate(() => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  const still = await sample();
  await page.mouse.move(1020, 550);
  expect((await sample()).equals(still)).toBe(true);
});

test('home links lead to the gallery and cover artwork keeps its aspect ratio', async ({ page }) => {
  await page.goto('/');
  const feature = page.locator('.research-feature').first();
  await expect(page.locator('.latest')).toHaveAttribute('href', (await feature.getAttribute('href'))!);
  await page.getByRole('link', { name: 'Browse writing' }).click();
  await expect(page.locator('#research-heading')).toBeInViewport();
  const cover = feature.locator('.cover');
  const transitionName = await cover.evaluate(element => getComputedStyle(element).viewTransitionName);
  expect(transitionName).toMatch(/^art-/);
  await feature.click();
  await expect(page.locator('.article-cover')).toHaveCSS('view-transition-name', transitionName);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    const bounds = await page.locator('.article-cover').boundingBox();
    expect(bounds!.width / bounds!.height).toBeCloseTo(18 / 13, 2);
  }
});

test('mobile contents can be dismissed, jump to a visible heading, and return to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/wings-crossing-layers/');
  const toc = page.getByRole('navigation', { name: 'Table of contents' });
  const toggle = toc.getByRole('button', { name: 'On this page' });
  await expect(toc.locator('ol')).toBeHidden();
  await toggle.click();
  await expect(toc.locator('ol')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  const link = toc.locator('li a').nth(2);
  const hash = await link.getAttribute('href');
  await link.click();
  await expect(toc.locator('ol')).toBeHidden();
  await expect(link).toHaveAttribute('aria-current', 'location');
  await expect(page.locator(hash!)).toBeInViewport();
  const bar = await toc.boundingBox();
  const heading = await page.locator(hash!).boundingBox();
  expect(heading!.y).toBeGreaterThan(bar!.y + bar!.height);
  await toc.getByRole('link', { name: 'Back to top' }).click();
  await expect(page.locator('.site-header')).toBeInViewport();
});

test('the archive remembers its layout and restores a shared filter after reading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  const grid = page.getByRole('button', { name: 'Grid view' });
  const list = page.getByRole('button', { name: 'List view' });
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.archive-list')).toHaveCSS('display', 'grid');
  await list.click();
  await page.reload();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.archive-entry p').first()).toBeVisible();
  await page.getByRole('button', { name: 'Research 6' }).click();
  await page.locator('#article-search').fill('GHOST');
  await expect(page).toHaveURL(/\/writing\/\?category=Research&q=GHOST$/);
  await page.locator('.archive-entry:visible a').click();
  await expect(page.locator('.article-header')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#article-search')).toHaveValue('GHOST');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL(/\/writing\/$/);
  await grid.click();
  await expect(page.locator('.archive-entry:visible')).toHaveCount(9);
  await expect(page.locator('.archive-entry p').first()).not.toBeVisible();
});

test('the two searches share one on-demand index and the menu loads its artwork on open', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/search.json' || path === '/covers.svg') requests.push(path);
  });
  await page.goto('/writing/');
  await page.getByRole('button', { name: 'Research 6' }).click();
  expect(requests).toEqual([]);
  await page.locator('.search-trigger').click();
  const cover = page.locator('.command-cover use').first();
  await expect.poll(() => cover.evaluate(el => (el as SVGUseElement).getBBox().width)).toBeGreaterThan(0);
  expect(requests).toEqual(['/covers.svg']);
  await page.locator('#quick-search').fill('repository');
  await expect(page.locator('.command-result')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'All 9' }).click();
  await page.locator('#article-search').fill('repository');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
  expect(requests).toEqual(['/covers.svg', '/search.json']);
});

test('a missing full-text index leaves title search and filters usable', async ({ page }) => {
  await page.route('**/search.json', route => route.abort());
  await page.goto('/writing/?q=eclipse');
  await expect(page.locator('#results-count')).toContainText('Titles and metadata only');
  await expect(page.locator('.archive-entry:visible')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.archive-entry:visible')).toHaveCount(9);
});

test('readers can save, revisit and remove a place in a long article on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const path = '/writing/header-index-eclipse/';
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * .45));
  const resume = page.getByRole('button', { name: /Resume at/ });
  await expect(resume).toBeHidden();
  await page.getByRole('button', { name: 'Save place' }).click();
  const offset = await page.evaluate(() => scrollY);
  await expect(page.locator('.toast')).toContainText('on this device');
  await page.goto('/writing/');
  const card = page.locator(`.archive-entry a[href="${path}"]`);
  await expect(card.locator('.saved-marker')).toBeVisible();
  await card.click();
  await expect(resume).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await resume.click();
  await expect.poll(() => page.evaluate(y => Math.abs(scrollY - y), offset)).toBeLessThan(5);
  await page.getByRole('link', { name: 'Back to top' }).click();
  await page.getByRole('button', { name: 'Remove saved place' }).click();
  await page.goto(path);
  await expect(resume).toBeHidden();
  await expect(page.locator('.read-next')).toHaveAttribute('href', '/writing/dnsjava-x25-unicode-digits/');
  await page.locator('.read-next').click();
  await expect(page).toHaveURL(/\/writing\/dnsjava-x25-unicode-digits\/$/);
});
