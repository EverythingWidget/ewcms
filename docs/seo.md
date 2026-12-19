# SEO

What `<head>` says about a page: `src/render/seo.js` (`seoOf`), from the site's defaults and the
page's own `meta`. Edited in Site settings › SEO (the defaults) and in a page's settings (the gear
on its Pages row and in its header): Slug, then SEO (Title, Description, Social image, a search-result
and a social-card preview with the 60/160 character counts), then Advanced (Hide from search,
Canonical URL). An empty field says what it falls back to.

**Site defaults** (`content/site.json`):

| Key             | What                                                                                   |
| --------------- | -------------------------------------------------------------------------------------- |
| `title`         | home's title, in full                                                                  |
| `titleTemplate` | every other page's title: `{page}` is its own title, `{site}` the site `name`          |
| `description`   | the description of pages without their own                                             |
| `socialImage`   | the social image of pages without their own (a `media/` path or R2 key)                 |
| `url`           | the site's address: canonical links, `og:url`, `og:image`, `sitemap.xml`               |
| `robots`        | `index` (default) or `noindex`: keeps the whole site out of search engines             |
| `lang`          | the default language, and `<html lang>` (default `en`). Other languages: [pages and URLs](pages-and-urls.md#languages) |

**A page's own** (`"meta"` in its page file), every key optional: `title` (else its first
heading's title, else the last part of its address), `description`, `socialImage` (the social image), `noindex: true`,
`canonical` (a path or URL, when the page copies another).

**Item pages** (a `[param]` route's page): the title is `<item name> | <section>`; the description
is the item's `body`, else the template's `meta.description`, else the site's; the social image
is the item's cover, else the template's `meta.socialImage`, else the site's. The template's
`meta.noindex` hides every item page; an item with `"placeholder": true` gets `noindex` too.
404 is always `noindex`.

The site's title, description and name are that language's texts (`content/<lang>/site.json`),
not the shared `content/site.json`.

**Translations.** A fixed page that exists in two or more languages gets
`<link rel="alternate" hreflang="…">` for itself and each translation, plus `x-default` at the
default language's own URL (`src/render/content/translations.js` pairs them by file name and puts
`alternates` on the route; `seo.js` writes the tags). An untranslated page and a `noindex` page
get none. `canonical` stays the page's own URL: a translation is not canonical for another.

**Output:** `<title>`, `description`, `canonical`, `hreflang` (when the page is translated and
indexable), `og:title` / `description` / `url` / `type`,
`og:image` (absolute, the 960px size, with `width` / `height` and `og:image:alt`),
`twitter:card` (`summary_large_image` with a social image, else `summary`), `robots` when
noindex, and JSON-LD on home (a Person: `name`, `url`, `jobTitle`, `country`). The build prints
`[seo]` warnings for indexable pages without a description, titles over ~60 characters and
descriptions over ~160.
