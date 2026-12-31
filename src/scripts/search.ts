type SearchItem = { title: string; href: string; search: string; link: HTMLAnchorElement };
type ArticleText = Record<string, string>;

let fullText: ArticleText | undefined;
let request: Promise<void> | undefined;

// Both search boxes share one download, even across client-side navigation.
function loadText() {
  request ??= fetch('/search.json', { signal: AbortSignal.timeout?.(8000) })
    .then(async response => {
      if (!response.ok) throw new Error('Search unavailable');
      fullText = await response.json();
    })
    .catch(() => { request = undefined; });
  return request;
}

// Let the same posters move between positions when the layout or category changes.
function transitionLayout(change: () => void) {
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(change);
  } else {
    change();
  }
}

function setupViewSwitch(signal: AbortSignal) {
  const controls = document.querySelectorAll<HTMLButtonElement>('.view-switch button');
  const root = document.documentElement;
  const show = (view: string) => {
    root.dataset.archiveView = view;
    controls.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  };
  show(root.dataset.archiveView ?? 'grid');
  controls.forEach(button => button.addEventListener('click', () => {
    const view = button.dataset.view;
    if (!view || view === root.dataset.archiveView) return;
    try { localStorage.setItem('zonkor-archive', view); } catch { /* This visit only. */ }
    transitionLayout(() => show(view));
  }, { signal }));
}

export function setupSearch(signal: AbortSignal) {
  const template = document.querySelector<HTMLTemplateElement>('#quick-search-data')!;
  const choices = template.content.cloneNode(true) as DocumentFragment;
  const items = Array.from(choices.querySelectorAll('a'), link => {
    const title = link.querySelector('.command-title')!.textContent!.toLowerCase();
    return { title, href: link.getAttribute('href')!, search: title + ' ' + (link.dataset.search ?? ''), link };
  });
  let status = '';
  let refreshDialog: () => void;
  let refreshArchive: () => void;
  function searchFor(value: string) {
    const terms = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return items;
    if (!fullText && !status) {
      status = 'Searching articles…';
      loadText().then(() => {
        if (signal.aborted) return;
        status = fullText ? '' : 'Titles and metadata only';
        if (dialog?.open && quickSearch?.value) refreshDialog?.();
        if (search?.value) refreshArchive?.();
      });
    }
    // Body-only matches arrive last, leaving instant title and tag matches in place.
    const titles: SearchItem[] = [];
    const metadata: SearchItem[] = [];
    const body: SearchItem[] = [];
    for (const item of items) {
      if (terms.every(term => item.title.includes(term))) titles.push(item);
      else if (terms.every(term => item.search.includes(term))) metadata.push(item);
      else if (fullText && terms.every(term => item.search.includes(term) || fullText?.[item.href]?.includes(term))) body.push(item);
    }
    return [...titles, ...metadata, ...body];
  }

  const dialog = document.querySelector<HTMLDialogElement>('.command-menu');
  const quickSearch = document.querySelector<HTMLInputElement>('#quick-search');
  const results = document.querySelector<HTMLElement>('.command-results');
  if (dialog && quickSearch && results) {
    let selected = 0;
    let resultLinks: HTMLAnchorElement[] = [];
    let returnFocus: HTMLElement | null = null;
    const select = (index: number) => {
      selected = index;
      resultLinks.forEach((link, i) => link.classList.toggle('active', i === selected));
      resultLinks[selected]?.scrollIntoView({ block: 'nearest' });
    };
    items.forEach(({ link }) => {
      link.addEventListener('focus', () => select(resultLinks.indexOf(link)), { signal });
      link.addEventListener('click', () => dialog.close(), { signal });
    });
    const renderResults = () => {
      const matches = searchFor(quickSearch.value);
      const focused = resultLinks.findIndex(link => link === document.activeElement);
      const hint = dialog.querySelector('.search-status');
      const message = quickSearch.value.trim() && status;
      if (hint) hint.textContent = message || '↑ ↓ Select   ↵ Open';
      results.classList.toggle('unfiltered', !quickSearch.value.trim());
      resultLinks = matches.map(item => item.link);
      results.replaceChildren(...resultLinks);
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'command-empty';
        empty.textContent = message && !fullText && request ? message : 'No results found.';
        results.append(empty);
      }
      select(focused >= 0 ? focused : 0);
      resultLinks[focused]?.focus();
    };
    refreshDialog = renderResults;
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
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const start = event.target === quickSearch ? (step > 0 ? -1 : 0) : selected;
        select((start + step + resultLinks.length) % resultLinks.length);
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
  if (!search) return;
  setupViewSwitch(signal);
  const filterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter-button'));
  const entries = Array.from(document.querySelectorAll<HTMLElement>('.archive-entry'), entry => ({
    entry, href: entry.querySelector('a')!.getAttribute('href')!,
    categories: entry.dataset.postCategories!.split(' '),
  }));
  const count = document.querySelector<HTMLElement>('#results-count')!;
  const empty = document.querySelector<HTMLElement>('#no-results')!;
  const clear = document.querySelector<HTMLButtonElement>('#clear-search')!;
  const params = new URL(location.href).searchParams;
  let category = params.get('category') ?? 'All';
  if (!filterButtons.some(button => button.dataset.category === category)) category = 'All';
  search.value = params.get('q') ?? '';
  const filter = () => {
    const query = search.value.trim();
    const matches = new Set(searchFor(query).map(item => item.href));
    let visible = 0;
    for (const { entry, href, categories } of entries) {
      const matchesCategory = category === 'All' || categories.includes(category);
      entry.hidden = !matchesCategory || !matches.has(href);
      if (!entry.hidden) visible++;
    }
    const filtered = query || category !== 'All';
    const pending = query && status;
    count.textContent = pending || (filtered ? `${visible} ${visible === 1 ? 'entry' : 'entries'}` : '');
    empty.hidden = visible > 0 || !!(pending && request);
    clear.hidden = !filtered || !empty.hidden;
    filterButtons.forEach(button => {
      const selected = button.dataset.category === category;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  };
  refreshArchive = filter;
  const update = () => {
    filter();
    const url = new URL(location.href);
    const query = search.value.trim();
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    if (category !== 'All') url.searchParams.set('category', category);
    else url.searchParams.delete('category');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  };
  filterButtons.forEach(button => button.addEventListener('click', () => {
    if (category === button.dataset.category) return;
    category = button.dataset.category ?? 'All';
    transitionLayout(update);
  }, { signal }));
  search.addEventListener('input', update, { signal });
  const reset = () => {
    search.value = '';
    category = 'All';
    update();
    search.focus();
  };
  clear.addEventListener('click', reset, { signal });
  document.querySelector('#reset-search')?.addEventListener('click', reset, { signal });
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (!document.querySelector('dialog[open]') && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !target?.closest('input, textarea, [contenteditable]')) {
      event.preventDefault();
      search.focus();
    }
    if (event.key === 'Escape' && document.activeElement === search) {
      search.value = '';
      update();
      search.blur();
    }
  }, { signal });
  filter();
}
