import { setupPlaces } from './places';
import { setupSearch } from './search';

let pageController: AbortController | undefined;
let toastTimer: ReturnType<typeof setTimeout>;

function notify(message: string) {
  const toast = document.querySelector<HTMLElement>('.toast');
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2500);
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function setup() {
  pageController?.abort();
  pageController = new AbortController();
  const { signal } = pageController;

  const toggle = document.querySelector<HTMLButtonElement>('.theme-toggle');
  const updateThemeLabel = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    toggle?.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
    const label = toggle?.querySelector('.theme-label');
    if (label) label.textContent = dark ? 'Light theme' : 'Dark theme';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171b19' : '#e8e4d7');
  };
  updateThemeLabel();
  toggle?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('zonkor-theme-v2', theme); } catch { /* Theme still works if storage is unavailable. */ }
    updateThemeLabel();
  }, { signal });


  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector<HTMLElement>('.masthead');
  if (hero) {
    import('./hero').then(({ setupHero }) => {
      if (!signal.aborted) setupHero(hero, signal);
    }).catch(() => hero.querySelector('.ribbon-stage')?.classList.add('still'));
  }
  document.querySelectorAll<SVGSVGElement>('.interactive-wordmark').forEach((svg) => {
    const wash = svg.querySelector('#wordmark-wash');
    svg.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reduceMotion.matches || !wash) return;
      const rect = svg.getBoundingClientRect();
      const { width, height } = svg.viewBox.baseVal;
      wash.setAttribute('cx', String((event.clientX - rect.left) / rect.width * width));
      wash.setAttribute('cy', String((event.clientY - rect.top) / rect.height * height));
    }, { passive: true, signal });
  });
  document.querySelectorAll<HTMLElement>('.cover, .archive-art').forEach((cover) => {
    cover.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reduceMotion.matches) return;
      const rect = cover.getBoundingClientRect();
      cover.style.setProperty('--shift-x', `${((event.clientX - rect.left) / rect.width - .5) * 16}px`);
      cover.style.setProperty('--shift-y', `${((event.clientY - rect.top) / rect.height - .5) * 16}px`);
    }, { passive: true, signal });
    cover.addEventListener('pointerleave', () => {
      cover.style.removeProperty('--shift-x');
      cover.style.removeProperty('--shift-y');
    }, { signal });
  });

  setupSearch(signal);

  document.querySelector<HTMLButtonElement>('.share-button')?.addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = '';
    notify(await copyText(url.href) ? 'Link copied to clipboard' : 'Copy the URL from your address bar');
  }, { signal });

  document.querySelectorAll<HTMLPreElement>('.prose pre').forEach((pre) => {
    let frame = pre.parentElement;
    if (!frame?.classList.contains('code-frame')) {
      frame = document.createElement('div');
      frame.className = 'code-frame';
      const toolbar = document.createElement('div');
      toolbar.className = 'code-toolbar';
      const language = document.createElement('span');
      language.className = 'code-language';
      language.textContent = pre.dataset.language || 'Code';
      const button = document.createElement('button');
      button.className = 'copy-code';
      button.type = 'button';
      button.textContent = 'COPY';
      button.setAttribute('aria-label', 'Copy code block');
      toolbar.append(language, button);
      pre.before(frame);
      frame.append(toolbar, pre);
    }
    const button = frame.querySelector<HTMLButtonElement>('.copy-code');
    if (!button) return;
    button.addEventListener('click', async () => {
      const code = pre.querySelector('code')?.textContent ?? '';
      const success = await copyText(code);
      button.textContent = success ? 'COPIED' : 'RETRY';
      notify(success ? 'Code copied to clipboard' : 'Could not copy code');
      setTimeout(() => { button.textContent = 'COPY'; }, 2000);
    }, { signal });
  });

  setupPlaces(signal, notify);

  const article = document.querySelector<HTMLElement>('#article-body');
  const progress = document.querySelector<HTMLElement>('#reading-progress-bar');
  if (article && progress) {
    const headings = Array.from(article.querySelectorAll<HTMLElement>('h2, h3'));
    const contents = document.querySelector<HTMLElement>('.article-toc');
    const list = contents?.querySelector('ol');
    const button = contents?.querySelector<HTMLButtonElement>('.toc-toggle');
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.article-toc ol a'));
    let activeLink: HTMLAnchorElement | undefined;
    const revealCurrent = () => {
      if (!activeLink || !list?.clientHeight) return;
      const item = activeLink.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (item.top < box.top || item.bottom > box.bottom) {
        list.scrollTop += item.top - box.top - (box.height - item.height) / 2;
      }
    };
    if (button && contents) {
      const isOpen = () => button.getAttribute('aria-expanded') === 'true';
      const close = () => button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', () => {
        button.setAttribute('aria-expanded', String(!isOpen()));
        if (isOpen()) {
          if (list && list.getBoundingClientRect().bottom > innerHeight) {
            contents.scrollIntoView({ block: 'start' });
          }
          revealCurrent();
        }
      }, { signal });
      document.addEventListener('click', event => {
        if (isOpen() && event.target instanceof Element && (!contents.contains(event.target) || event.target.closest('a'))) close();
      }, { signal });
      document.addEventListener('focusin', event => {
        if (isOpen() && event.target instanceof Node && !contents.contains(event.target)) close();
      }, { signal });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isOpen()) {
          close();
          button.focus();
        }
      }, { signal });
    }
    let readFrame = 0;
    const updateReading = () => {
      const rect = article.getBoundingClientRect();
      const start = rect.top + scrollY - 80;
      const end = Math.max(start + 1, rect.bottom + scrollY - innerHeight * .6);
      const percentage = Math.min(1, Math.max(0, (scrollY - start) / (end - start)));
      progress.style.transform = `scaleX(${percentage})`;
      let current = headings[0]?.id;
      headings.forEach((heading) => { if (heading.getBoundingClientRect().top <= 160) current = heading.id; });
      const nextLink = links.find(link => link.hash === `#${current}`);
      if (nextLink !== activeLink) {
        activeLink?.classList.remove('current');
        activeLink?.removeAttribute('aria-current');
        activeLink = nextLink;
        activeLink?.classList.add('current');
        activeLink?.setAttribute('aria-current', 'location');
        if (!list?.matches(':hover, :focus-within')) revealCurrent();
      }
      readFrame = 0;
    };
    const onScroll = () => {
      if (!readFrame) readFrame = requestAnimationFrame(updateReading);
    };
    document.addEventListener('scroll', onScroll, { passive: true, signal });
    window.addEventListener('resize', onScroll, { passive: true, signal });
    signal.addEventListener('abort', () => cancelAnimationFrame(readFrame), { once: true });
    updateReading();
  }
}

document.addEventListener('astro:before-swap', (event) => {
  event.newDocument.documentElement.dataset.theme = document.documentElement.dataset.theme;
  event.newDocument.documentElement.dataset.archiveView = document.documentElement.dataset.archiveView ?? 'grid';
  event.newDocument.documentElement.classList.add('js');
});
document.addEventListener('astro:page-load', setup);
