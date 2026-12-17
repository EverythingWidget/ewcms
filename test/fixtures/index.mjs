import { fileURLToPath } from 'node:url';

export const SITE_A = fileURLToPath(new URL('./site-a', import.meta.url));

export const withImage = (content) => ({
  ...content,
  sources: {
    ...content.sources,
    people: content.sources.people.map((p) => ({ ...p, image: p.cover })),
  },
  schemas: {
    ...content.schemas,
    people: {
      ...content.schemas.people,
      properties: [...content.schemas.people.properties, { key: 'image', type: 'image' }],
    },
  },
});

export const SITE_B = fileURLToPath(new URL('./site-b', import.meta.url));
