import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPublishedPosts } from '../lib/posts';
import { postUrl, withBase } from '../lib/urls';
import { profile } from '../site.config';

export async function GET(context: APIContext) {
  const posts = await getPublishedPosts();
  return rss({
    title: `${profile.name}'s blog`,
    description: profile.description,
    site: new URL(withBase(), context.site!),
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: new URL(postUrl(post.id), context.site!).href,
    })),
    customData: '<language>en</language>',
  });
}
