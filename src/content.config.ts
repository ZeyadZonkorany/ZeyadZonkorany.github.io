import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const category = z.enum(['Research', 'CTF', 'Notes']);

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    cardTitle: z.string().optional(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    category: category.default('Research'),
    alsoIn: z.array(category).default([]),
    cover: z.enum(['note', 'ctf', 'web', 'end', 'infinity', 'x25', 'sos', 'wings', 'eclipse']).default('note'),
    socialImage: z.string().startsWith('/images/').optional(),
    event: z.string().optional(),
    source: z.object({ url: z.url(), label: z.string() }).optional(),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
