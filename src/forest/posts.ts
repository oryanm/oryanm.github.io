import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

// Every post, newest first.
export async function allPosts(): Promise<Post[]> {
  return (await getCollection('blog')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function postPath(post: Post): string {
  return post.data.page ?? `/blog/${post.id}/`;
}

// Minutes to read a post at 200 words a minute, counted over its Markdown source.
export function minutesToRead(post: Post): number {
  const words = (post.body ?? '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

// The post's language in its own words, such as "עברית", when the post names one.
export function languageName(post: Post): string | undefined {
  return post.data.lang ? new Intl.DisplayNames([post.data.lang], { type: 'language' }).of(post.data.lang) : undefined;
}

// A date-only value in front matter is UTC midnight, so the day is read in UTC.
const parts = new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
export function dateParts(date: Date): { day: string; month: string; year: string; iso: string } {
  const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: p.day!, month: p.month!, year: p.year!, iso: date.toISOString().slice(0, 10) };
}
