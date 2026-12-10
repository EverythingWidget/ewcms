# Pages and URLs

Every URL of the site is one line in `content/routes.json`: the page's **slug** as a path, and
the page it shows. The slug is the page's only URL (the editor's page settings › Slug);
the menu (`header.json`) links pages by id and never changes a URL. Page files sit side by side in `content/en/pages/`, each named after its stable `"id"`
(`pages/pag-k3x9.json`, given when the page is made; the file name and `"id"` must match). A
page file is a document of `"kind": "page"` and holds no URL: changing a slug, or which
page is home, is a one-line edit of routes.json, and links (by page id) follow.

```json
{
  "version": 1,
  "routes": {
    "/": "pag-boha",
    "/about/": "pag-lyos",
    "/people/": "pag-yzuw",
    "/people/[person]/": { "page": "pag-gk6t", "source": "people" },
    "/people/[person]/[year]/": { "page": "pag-k2pa", "source": "shoots" },
    "/404/": "pag-078h"
  },
  "redirects": [{ "from": "/old/", "to": "/about/" }]
}
```

| Route                      | URL                                                      |
| -------------------------- | -------------------------------------------------------- |
| `/`                        | home                                                     |
| `/404/`                    | `404.html` (not in the sitemap)                          |
| `/people/whatever/deep/`   | that URL (any depth; no page needed at each level)       |
| `/people/[person]/`        | `/people/<id>/` for every item its main widget matches |
| `/people/[person]/[year]/` | `/people/<id>/<year>/`: nested                           |

- **Paths** start and end with `/`; their parts are a-z, 0-9 and dashes, or a `[param]`. One
  param syntax everywhere: slugs, routes.json, redirect patterns, the editor (only the built
  `_redirects` file writes `:param`, the form its hosts read).
- **Slugs:** a page's slug is its path without the outer slashes (`about`, `people/anna`,
  `people/[person]`). Each page has its own: changing one moves no other page, even one whose
  slug starts with it. `slugProblem` (`src/render/files.js`) is the one check, for the editor and
  its server: parts are a-z, 0-9 and dashes or a `[param]`, no `[param]` first, a param once, only
  `[param]` parts after one, not a reserved first part (`RESERVED`), not taken.
- **Code's page keys:** code names a page by its slug: `home`, `people`, `people/[person]`
  (`keyOfPath` in `src/render/route-table.js`). `pageFile(key, files)` / `pageIdOf(file, files)`
  in `src/render/files.js` go between a key and its page file through routes.json.
- **Pattern routes** (a `[param]` in the slug, a-z first, then a-z, 0-9, dashes) are templates
  for item pages; typing one as a page's slug makes it one, its source picked next to the slug:
  `{ "page", "source" }`, the source its pages come from and the list every From URL widget on
  the page reads (the widget holds no list of its own). The page names its **main widget**
  (`"main": "wdg-…"`), whose rules decide which pages exist
  ([widget sources](widgets.md#widget-sources)). Each route has `params` (`{ person: "noor" }`)
  and `count`. An item's URL part is its `id`, its one key (lowercase words with dashes, made once from its title
  and editable). A `[param]` that is not an id (`[year]`) matches the property of that name. Items
  without a valid id get no page, and a duplicate id shows the first, each with a build
  warning (`[routes]`). One pattern route per place, none at the root.
- **Nested:** under a pattern route only one more pattern route (`/people/[person]/[year]/`); a
  fixed route there gets no page and a warning. Its main widget's rules match each param, the
  outer ones too. It lives in the outer one: a new slug for the outer one moves it along, and
  deleting the outer one deletes it.
- **Fixed beats a pattern:** `/people/noor-vermeer/` replaces the item page for that item.
- **Home:** the page on `/`. The editor's **Set as home page** (Header › Menu, a link's
  settings) points `/` at another page: its old URL becomes a redirect to `/` and the old
  home page moves to `/old-home/`. Page files don't change; links by page id follow, and a
  typed link to the old URL is pointed at `/`. Any page but 404 and a pattern page can be home.
- **Redirects:** the `redirects` list ([redirects](redirects.md)).
- **Checks** (`ewcms check`, the build and the editor's Save): a route to a page file that isn't
  there, one page on two routes (a second URL is a redirect), a pattern route without
  `source` or with a source that isn't there, and two pattern routes at one place are problems.
  A page file with no route is a warning: it is on no URL (a draft).
- **Views:** a page's view name (`view--<name>` on `<main>`, `data-page` on `<html>`, for
  styles and scripts) is its `view` key, else its own name for the built-in pages (`home`,
  `photography`, `people`, `places`, `projects`, `about`, `404`), else `page`. A pattern
  page's is `album`. New pages start with a section holding a Text widget (its title line, the
  H1).
- **Head:** [SEO](seo.md).
- **Item links** (menu dropdowns, Lists) come from the routes, and an item's `{back}` goes to
  the page that shows its source, so they follow a slug change.
- **Own page off** (page settings › **Has its own page**): `"ownPage": false` in a page whose slug other slugs start with: its URL has
  no page of its own and sends visitors to its first page one level under it (the menu's
  order, else the routes') with a 302 (`_redirects`, plus a small redirect page; the dev server
  too), and links to it go straight there. Out of the sitemap. Not for home, 404 or a pattern
  page; with no sub page it is kept (a warning).

`bun run build` prints every route with its file. `ewcms check --links` (after a build) checks
that every internal `href` / `src` in `dist/` points at a file.
