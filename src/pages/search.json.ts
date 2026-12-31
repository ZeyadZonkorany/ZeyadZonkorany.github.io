import { publishedPosts } from '../lib/posts';

// Keep the same full-text matches without sending every article with every page.
export async function GET() {
  const posts = await publishedPosts();
  return Response.json(Object.fromEntries(
    posts.map(post => [`/writing/${post.id}/`, (post.body ?? '').toLowerCase()])
  ));
}
