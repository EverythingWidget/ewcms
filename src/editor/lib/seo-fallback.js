// What an empty SEO field in page settings falls back to, as the text the field shows
// (src/render/routes.js and seo.js decide the real values; this names where they come from).
import { pageIdOf, siteOf } from '../../render/files.js';
import { pageTitle, titleCase } from '../../render/routes.js';

/** { title, description, image: { src, text } } for the page file `file` in `files`. */
export function seoFallbacks(files, file) {
  const site = siteOf(files) || {};
  const page = files[file] || {};
  const slug = pageIdOf(file, files) || '';
  const heading = pageTitle(page);
  const name = titleCase(slug.split('/').at(-1) || '');
  return {
    title:
      slug === 'home'
        ? `Using the site’s title: “${site.title || site.name || ''}”`
        : heading
          ? `Using the page’s heading: “${heading}”`
          : `Using the page’s name: “${name}”`,
    description: site.description
      ? 'Using the site’s description (Site settings › SEO)'
      : 'No description: add one here or in Site settings › SEO',
    image: site.socialImage
      ? { src: site.socialImage, text: 'Using the site’s image (Site settings › SEO)' }
      : { src: '', text: 'No image' },
  };
}
