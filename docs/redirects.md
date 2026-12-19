# Redirects

The `redirects` list in `content/routes.json` ([pages](pages-and-urls.md)) is
`[ { "from": "/old/", "to": "/new/", "status": 302 } ]` (`status` 301, moved for good, is the default and left out). `from` is a
path, or a pattern for item pages (`/old/[person]/`, `/old/[person]/[year]/`); `to` is a page of
the site or an `https://` URL.

The build writes them to `dist/_redirects` (Cloudflare Pages and Netlify read it: one
`from to status` line, plus the same without the trailing slash, a `[param]` written `:param` as
they read it); the dev server ignores them.
It warns (`[redirects]`) about a redirect to no page, and leaves out one from a path that is a
page. `checkContent` checks the shape: `from` starts with `/`, no two from the same path, `to`
a path or URL, status 301 or 302. `ewcms check --links` stays strict: links in the site must
point at pages, not at redirects.

The editor keeps them up to date by itself (`src/render/content/redirects.js`):

- **Change a page's slug** (page settings › Slug): its old path redirects to the new one
  (routes.json changes, no page file moves); a pattern page's item pages with one pattern per
  level. Only that page moves. Links by id need nothing.
- **Rename a param** (`people/[person]` → `people/[model]`): the URLs stay, so no redirect;
  redirects that name it in a pattern follow, and so do its From URL rules.
- **Duplicate a page**: its file copied, with a new page id, the slug `<slug>-copy` (`-copy-2`,
  …) and its name with " copy". Not in the menu. Not Home, 404 or a pattern page.
- **Delete a page**: its paths show the 404 page (default: no
  redirect), or redirect to home or another page. A nested `[param]` level can go to the pattern above it.
- **Change an item's id** (Sources): Save adds a redirect from its old page; every link to the item follows the new id.
- No chains: a redirect to a moved path follows it (A → B, B renamed C: A → C). A redirect to
  itself goes, and one from a path that is a page again is removed, with a note.

**Site settings › Redirects** lists them: from, to, status; add, move, remove, every change one
undo step.
