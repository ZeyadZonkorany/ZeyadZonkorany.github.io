import { publishedPosts, formatDate, readingTime } from './posts';
import { researchReferences } from './references';

export async function writingEntries() {
  const posts = await publishedPosts();
  const references = researchReferences.map(item => ({
    ...item,
    cardTitle: item.title,
    date: Date.parse(item.added),
    description: '',
    meta: `Reference · ${item.source}`,
    label: `${item.category} · ${item.source}`,
    external: true,
  }));
  const articles = posts.map(post => {
    const { id, data } = post;
    const duration = `${readingTime(post)} min read`;
    return {
      id,
      date: data.date.getTime(),
      title: data.title,
      cardTitle: data.cardTitle ?? data.title,
      href: `/writing/${id}/`,
      category: data.category,
      cover: data.cover,
      description: data.description,
      tags: data.tags,
      meta: `${formatDate(data.date)} · ${duration}`,
      label: `${data.category} · ${duration}`,
      external: false,
    };
  });
  return [...references, ...articles].sort((a, b) => b.date - a.date);
}
