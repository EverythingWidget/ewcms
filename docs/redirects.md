# Redirects

The `redirects` list in `content/routes.json` ([pages](pages-and-urls.md)) is
`[ { "from": "/old/", "to": "/new/", "status": 302 } ]` (`status` 301, moved for good, is the default and left out). `from` is a
path, or a pattern for item pages (`/old/:person/`, `/old/:person/:year/`); `to` is a page of
the site or an `https://` URL.

The build writes them to `dist/_redirects` (Cloudflare Pages and Netlify read it: one
`from to status` line, plus the same without the trailing slash); the dev server ignores them.
It warns (`[redirects]`) about a redirect to no page, and leaves out one from a path that is a
page. `checkContent` checks the shape: `from` starts with `/`, no two from the same path, `to`
a path or URL, status 301 or 302. `ewcms check --links` stays strict: links in the site must
point at pages, not at redirects.

The editor keeps them up to date by itself (`src/render/redirects.js`):

- **Rename a page** (Settings tab, Address): every path under its old address redirects to the new one
  (routes.json changes, no page file moves),
  its item pages with one pattern per level. Links by id need nothing.
- **Rename a param** (`[person]` → `[model]`): the URLs stay, so no redirect; redirects that
  name it in a pattern follow.
- **Duplicate a page**: its own file copied next to it (not its sub pages), with a new page id,
  the address `<name>-copy` (`-copy-2`, …) and its name with " copy". Not in the menu. Not
  Home, 404 or a pattern page.
- **Delete a page**: its paths redirect to its parent page (default), another page, or nowhere
  ("No redirect": the 404 page). A nested `[param]` level redirects one level up by default.
- **Change an item's slug** (Sources): Save adds a redirect from its old page.
- No chains: a redirect to a moved path follows it (A → B, B renamed C: A → C). A redirect to
  itself goes, and one from a path that is a page again is removed, with a note.

**Site settings › Redirects** lists them: from, to, status; add, move, remove, every change one
undo step.
