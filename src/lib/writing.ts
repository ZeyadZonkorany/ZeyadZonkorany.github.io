import { publishedPosts, postCategories, formatDate, readingTime } from './posts';
import { researchReferences } from './references';

export async function writingEntries() {
  const posts = await publishedPosts();
  const references = researchReferences.map(item => ({
    ...item,
    categories: [item.category],
    cardTitle: item.title,
    date: Date.parse(item.added),
    description: '',
    meta: `Reference · ${item.source}`,
    label: `${item.category} · ${item.source}`,
    external: true,
  }));
  const articles = posts.map(post => {
    const { id, data } = post;
    const categories = postCategories(post);
    const duration = `${readingTime(post)} min read`;
    return {
      id,
      date: data.date.getTime(),
      title: data.title,
      cardTitle: data.cardTitle ?? data.title,
      href: `/writing/${id}/`,
      categories,
      cover: data.cover,
      description: data.description,
      tags: data.tags,
      meta: `${formatDate(data.date)} · ${duration}`,
      label: `${categories.join(' · ')} · ${duration}`,
      external: false,
    };
  });
  return [...references, ...articles].sort((a, b) => b.date - a.date);
}
