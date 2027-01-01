import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const collections = {
  blog: defineCollection({
    loader: glob({ pattern: '*.{md,mdx}', base: './src/content/blog' }),
    schema: z.object({
      title: z.string(),
      date: z.coerce.date(),
      dir: z.literal('rtl').optional(),
      // The post's language as a BCP 47 tag, such as "he", when it is not English.
      lang: z.string().optional(),
      // The title the post's own page shows, when it differs from the one in the list.
      heading: z.string().optional(),
      page: z.string().startsWith('/').optional(),
    }),
  }),
};
