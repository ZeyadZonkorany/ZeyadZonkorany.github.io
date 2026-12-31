import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Poster from '../components/Poster.astro';
import { writingEntries } from '../lib/writing';

// Build one small sprite from the original posters, requested only when search opens.
export async function GET() {
  const container = await AstroContainer.create();
  const covers = new Set((await writingEntries()).map(entry => entry.cover));
  const symbols = await Promise.all(Array.from(covers, async kind => {
    const art = await container.renderToString(Poster, { props: { kind } });
    return `<symbol id="${kind}" viewBox="0 0 720 520">${art}</symbol>`;
  }));
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>`, {
    headers: { 'Content-Type': 'image/svg+xml' },
  });
}
