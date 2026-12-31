type Place = { block: number; offset: number; fraction: number };

const key = (path: string) => 'zonkor-place:' + path;
const percent = (place: Place) => Math.round(place.fraction * 100) + '%';

function readPlace(path: string): Place | null {
  try {
    const place = JSON.parse(localStorage.getItem(key(path)) ?? 'null');
    if (place && Number.isInteger(place.block) && Number.isFinite(place.offset)
      && Number.isFinite(place.fraction) && place.fraction >= 0 && place.fraction <= 1) return place;
  } catch { /* Storage is optional. */ }
  return null;
}

export function setupPlaces(signal: AbortSignal, notify: (text: string) => void) {
  document.querySelectorAll<HTMLElement>('.saved-marker').forEach(marker => {
    const link = marker.closest('a');
    const place = link && readPlace(link.pathname);
    marker.hidden = !place;
    if (place) marker.querySelector('.saved-percent')!.textContent = percent(place);
  });

  const article = document.querySelector<HTMLElement>('#article-body');
  const save = document.querySelector<HTMLButtonElement>('.save-place');
  const saved = document.querySelector<HTMLElement>('.saved-place');
  if (!article || !save || !saved) return;
  const path = location.pathname;
  const blocks = Array.from(article.children) as HTMLElement[];
  const resume = saved.querySelector<HTMLButtonElement>('.resume-place')!;
  const inset = 96; // Leave room for the mobile contents bar.
  let place = readPlace(path);
  const show = () => {
    saved.hidden = !place;
    if (place) saved.querySelector('.saved-percent')!.textContent = percent(place);
  };
  save.hidden = false;
  show();

  save.addEventListener('click', () => {
    // A block and an offset within it survive line wrapping and viewport changes.
    const rect = article.getBoundingClientRect();
    let block = 0;
    while (block + 1 < blocks.length && blocks[block + 1].getBoundingClientRect().top <= inset) block++;
    const target = blocks[block].getBoundingClientRect();
    const offset = Math.max(0, Math.min(1, (inset - target.top) / Math.max(1, target.height)));
    const fraction = Math.max(0, Math.min(1, (inset - rect.top) / Math.max(1, rect.height)));
    const next = { block, offset, fraction };
    try {
      localStorage.setItem(key(path), JSON.stringify(next));
    } catch {
      notify('This browser blocked saving your place');
      return;
    }
    place = next;
    show();
    notify('Saved at ' + percent(place) + ' on this device');
  }, { signal });

  resume.addEventListener('click', () => {
    if (!place) return;
    const target = blocks[place.block] ?? article;
    const rect = target.getBoundingClientRect();
    const offset = target === article ? place.fraction : place.offset;
    const top = scrollY + rect.top + rect.height * offset - inset;
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    window.scrollTo({ top });
  }, { signal });

  saved.querySelector('.remove-place')!.addEventListener('click', () => {
    try {
      localStorage.removeItem(key(path));
    } catch {
      notify('This browser blocked removing your place');
      return;
    }
    place = null;
    show();
    document.querySelector<HTMLElement>('.article-byline')?.focus({ preventScroll: true });
    notify('Saved place removed');
  }, { signal });
}
