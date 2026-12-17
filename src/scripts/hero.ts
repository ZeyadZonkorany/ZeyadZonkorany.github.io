// Move the four printed ridgelines at different depths. A still page costs no frames.
export function setupHero(signal: AbortSignal) {
  const hero = document.querySelector<HTMLElement>('.masthead');
  if (!hero) return;
  const layers = Array.from(hero.querySelectorAll<SVGGElement>('[data-depth]'), el => ({
    el, depth: Number(el.dataset.depth)
  }));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let x = 0, y = 0, scroll = 0;
  let pointerX = 0, pointerY = 0;
  let frame = 0, previous = 0;

  const tick = (now: number) => {
    frame = 0;
    const rate = 1 - Math.exp(-Math.min(now - previous, 40) / 125);
    previous = now;
    const dx = pointerX - x;
    const dy = pointerY - scroll - y;
    const settled = Math.abs(dx) + Math.abs(dy) < .002;
    x += dx * (settled ? 1 : rate);
    y += dy * (settled ? 1 : rate);
    for (const { el, depth } of layers) {
      el.style.transform = `translate(${(x * depth).toFixed(2)}px, ${(y * depth).toFixed(2)}px)`;
    }
    if (!settled) frame = requestAnimationFrame(tick);
  };
  const update = () => {
    if (reduced.matches || frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const readScroll = () => {
    if (reduced.matches) return;
    const rect = hero.getBoundingClientRect();
    const next = Math.max(0, Math.min(1, -rect.top / rect.height));
    if (scroll === next) return;
    scroll = next;
    update();
  };
  hero.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || reduced.matches) return;
    const rect = hero.getBoundingClientRect();
    pointerX = 1 - 2 * (event.clientX - rect.left) / rect.width;
    pointerY = .5 - (event.clientY - rect.top) / rect.height;
    update();
  }, { passive: true, signal });
  hero.addEventListener('pointerleave', () => { pointerX = pointerY = 0; update(); }, { signal });
  window.addEventListener('scroll', readScroll, { passive: true, signal });
  window.addEventListener('resize', readScroll, { signal });
  reduced.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    frame = x = y = scroll = pointerX = pointerY = 0;
    for (const { el } of layers) el.style.removeProperty('transform');
    readScroll();
  }, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  readScroll();
}
