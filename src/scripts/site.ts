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
  document.querySelectorAll<HTMLElement>('.cover').forEach((cover) => {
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

  const dialog = document.querySelector<HTMLDialogElement>('.command-menu');
  const quickSearch = document.querySelector<HTMLInputElement>('#quick-search');
  const results = document.querySelector<HTMLElement>('.command-results');
  type SearchItem = { title: string; href: string; label: string; search: string; external: boolean };
  const items: SearchItem[] = JSON.parse(document.querySelector<HTMLElement>('#quick-search-data')?.dataset.search ?? '[]');
  if (dialog && quickSearch && results) {
    let selected = 0;
    let resultLinks: HTMLAnchorElement[] = [];
    let returnFocus: HTMLElement | null = null;
    const select = (index: number) => {
      selected = index;
      resultLinks.forEach((link, i) => link.classList.toggle('active', i === selected));
      resultLinks[selected]?.scrollIntoView({ block: 'nearest' });
    };
    const renderResults = () => {
      const terms = quickSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matches = items.filter((item) => terms.every((term) => item.search.includes(term))).slice(0, 12);
      results.replaceChildren();
      resultLinks = [];
      matches.forEach((item, index) => {
        const link = document.createElement('a');
        link.className = 'command-result';
        link.href = item.href;
        if (item.external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        const copy = document.createElement('div');
        copy.textContent = item.title;
        const label = document.createElement('span');
        label.textContent = item.label;
        copy.append(label);
        const arrow = document.createElement('span');
        arrow.textContent = item.external ? '↗' : '↵';
        arrow.setAttribute('aria-hidden', 'true');
        link.append(copy, arrow);
        link.addEventListener('focus', () => select(index), { signal });
        link.addEventListener('click', () => dialog.close(), { signal });
        results.append(link);
        resultLinks.push(link);
      });
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'command-empty';
        empty.textContent = 'No results found.';
        results.append(empty);
      }
      select(0);
    };
    const open = () => {
      if (dialog.open) { dialog.close(); return; }
      returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      quickSearch.value = '';
      renderResults();
      dialog.showModal();
      quickSearch.focus();
    };
    document.querySelector('.search-trigger')?.addEventListener('click', open, { signal });
    document.querySelector('.command-close')?.addEventListener('click', () => dialog.close(), { signal });
    dialog.addEventListener('close', () => returnFocus?.focus(), { signal });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); }, { signal });
    quickSearch.addEventListener('input', renderResults, { signal });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); dialog.close(); return; }
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && resultLinks.length) {
        event.preventDefault();
        select((selected + (event.key === 'ArrowDown' ? 1 : -1) + resultLinks.length) % resultLinks.length);
        resultLinks[selected]?.focus();
      }
      if (event.key === 'Enter' && event.target === quickSearch && resultLinks.length) {
        event.preventDefault();
        resultLinks[selected]?.click();
      }
    }, { signal });
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); open(); }
    }, { signal });
  }

  const search = document.querySelector<HTMLInputElement>('#article-search');
  const filterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter-button'));
  const entries = Array.from(document.querySelectorAll<HTMLElement>('.archive-entry'));
  let category = new URL(location.href).searchParams.get('category') ?? 'All';
  if (!filterButtons.some((button) => button.dataset.category === category)) category = 'All';
  if (search) {
    const query = new URL(location.href).searchParams.get('q');
    if (query) search.value = query;
    const filter = () => {
      const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let visible = 0;
      entries.forEach((entry) => {
        const matchesCategory = category === 'All' || entry.dataset.postCategory === category;
        const matchesSearch = terms.every((term) => (entry.dataset.search ?? '').includes(term));
        entry.hidden = !(matchesCategory && matchesSearch);
        if (!entry.hidden) visible++;
      });
      const count = document.querySelector('#results-count');
      if (count) count.textContent = `${visible} ${visible === 1 ? 'entry' : 'entries'}`;
      const empty = document.querySelector<HTMLElement>('#no-results');
      if (empty) empty.hidden = visible > 0;
      filterButtons.forEach((button) => {
        const selected = button.dataset.category === category;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
    };
    filterButtons.forEach((button) => button.addEventListener('click', () => {
      category = button.dataset.category ?? 'All';
      filter();
    }, { signal }));
    search.addEventListener('input', filter, { signal });
    document.querySelector('#reset-search')?.addEventListener('click', () => {
      search.value = '';
      category = 'All';
      const url = new URL(location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('category');
      history.replaceState({}, '', url);
      filter();
      search.focus();
    }, { signal });
    document.addEventListener('keydown', (event) => {
      const target = event.target as HTMLElement | null;
      if (!document.querySelector('dialog[open]') && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !target?.closest('input, textarea, [contenteditable]')) {
        event.preventDefault();
        search.focus();
      }
      if (event.key === 'Escape' && document.activeElement === search) {
        search.value = '';
        filter();
        search.blur();
      }
    }, { signal });
    filter();
  }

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
  event.newDocument.documentElement.classList.add('js');
});
document.addEventListener('astro:page-load', setup);
