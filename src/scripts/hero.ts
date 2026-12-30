import { createRibbon } from './ribbon';

export function setupHero(hero: HTMLElement, signal: AbortSignal) {
  const scene = hero.querySelector<HTMLElement>('.ribbon-stage')!;
  const canvas = scene.querySelector<HTMLCanvasElement>('.ribbon')!;
  const toggle = hero.querySelector<HTMLButtonElement>('.motion-toggle')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ribbon = createRibbon(canvas);
  if (!ribbon) {
    scene.classList.add('still');
    return;
  }

  let width = 0, height = 0;
  let frame = 0, previous = 0, seconds = 0;
  let visible = true, paused = false, lost = false;
  let x = 0, y = 0, targetX = 0, targetY = 0, strength = 0, hover = false;
  let scroll = 0, offset = 0;
  try { paused = localStorage.getItem('zonkor-motion') === 'paused'; } catch { /* Session only. */ }

  const render = () => {
    if (!width || !height || lost) return;
    const dx = (x / width - .5) * strength;
    const dy = (y / height - .5) * strength;
    ribbon.draw(seconds, x, y, strength, 22 * dx, 14 * dy + offset * 22);
  };
  const tick = (now: number) => {
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    seconds += dt;
    const ease = 1 - Math.exp(-dt * 12);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    strength += (Number(hover) - strength) * (1 - Math.exp(-dt * 5));
    offset += (scroll - offset) * ease;
    render();
    frame = requestAnimationFrame(tick);
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    toggle.hidden = reduced.matches || lost;
    toggle.classList.toggle('paused', paused);
    toggle.title = paused ? 'Play motion' : 'Pause motion';
    toggle.setAttribute('aria-label', toggle.title);
    if (reduced.matches) {
      strength = offset = 0;
      render();
    } else if (!paused && !lost && visible && !document.hidden) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  const resize = () => {
    if (lost) return;
    width = hero.clientWidth;
    height = hero.clientHeight;
    const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(5000000 / (width * height)));
    const portrait = getComputedStyle(hero).getPropertyValue('--stacked').trim() === '1';
    const light = document.documentElement.dataset.theme === 'light';
    ribbon.resize(width, height, scale, portrait, light);
    render();
    scene.classList.add('ready');
  };
  const size = new ResizeObserver(resize);
  size.observe(hero);
  const theme = new MutationObserver(resize);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(hero);

  // Leave touch scrolling native. A tap lifts grains and releases them on finger-up.
  const follow = (e: PointerEvent) => {
    if (paused || reduced.matches || !e.isPrimary) return;
    if (e.pointerType === 'touch' && (e.target as Element).closest('a,button')) return;
    targetX = e.clientX;
    targetY = e.clientY + window.scrollY;
    if (strength < .01) {
      x = targetX;
      y = targetY;
      if (e.pointerType === 'touch') strength = .55;
    }
    hover = true;
  };
  const release = () => { hover = false; };
  hero.addEventListener('pointerdown', follow, { signal, passive: true });
  hero.addEventListener('pointermove', follow, { signal, passive: true });
  hero.addEventListener('pointerleave', release, { signal });
  hero.addEventListener('pointercancel', release, { signal });
  hero.addEventListener('pointerup', e => { if (e.pointerType === 'touch') release(); }, { signal });
  window.addEventListener('scroll', () => {
    if (height) scroll = Math.min(1, window.scrollY / height);
  }, { signal, passive: true });
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('zonkor-motion', paused ? 'paused' : 'playing'); } catch { /* Session only. */ }
    sync();
  }, { signal });
  reduced.addEventListener('change', sync, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    scene.classList.add('still');
    sync();
  }, { signal });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    theme.disconnect();
    observer.disconnect();
    ribbon.dispose();
  }, { once: true });
  sync();
}
