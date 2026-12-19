# Pages and URLs

Every URL of the site is one line in `content/routes.json`: the page's **slug** as a path, and
the page it shows. The slug is the page's only URL (the editor's page settings › Slug);
the menu (`header.json`) links pages by id and never changes a URL. Page files sit side by side in the default language's folder (`content/<lang>/pages/`, `content/en/pages/` when `lang` is `en`), each named after its stable `"id"`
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
  slug starts with it. `slugProblem` (`src/render/content/files.js`) is the one check, for the editor and
  its server: parts are a-z, 0-9 and dashes or a `[param]`, no `[param]` first, a param once, only
  `[param]` parts after one, not a reserved first part (`RESERVED`), not taken.
- **Code's page keys:** code names a page by its slug: `home`, `people`, `people/[person]`
  (`keyOfPath` in `src/render/content/route-table.js`). `pageFile(key, files)` / `pageIdOf(file, files)`
  in `src/render/content/files.js` go between a key and its page file through routes.json.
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
  A page file with no route is a warning: it is on no URL (a draft). With more than one
  language, the same file checks run on every language folder. See [Languages](#languages).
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

## Languages

`site.json` `"lang"` is the **default language**. Its pages are at the root of the URLs (`/about/`,
never `/nl/about/` when `nl` is the default). `"languages"` is the list of codes (`["nl", "en"]`);
`lang` is one of them. Each other language has the same folders under `content/<code>/` and its
URLs under `/<code>/`.

A fixed page pairs by file name: `pag-home.json` in `content/nl/pages/` and `content/en/pages/`
is one page in two languages. There is no pairing key. Item pages (a `[param]` route) are not
paired. A page file that only one language has is not translated: that language has no URL for
it, and a menu, CTA, footer or logo link to it goes to the default language's URL.

Only the default language has a `/404/` route. A language's own slugs are
`content/<lang>/routes.json`: `{ "version": 1, "slugs": { "pag-over": "about-us" } }`, not
`routes` or `redirects`. A hand-written internal `href` in a non-default language includes its
prefix (`/en/about/`).

`ewcms check` reads every language folder the same way. It warns, one line per language, when
pages are not translated (the first five ids), when a page, source or synced section is in only
one folder, when a footer's section and widget ids differ from the default language, when a
non-default page file has no route, and when a hand-written internal href in a non-default
language is missing `/<lang>/`. It is a problem when `languages` is not a list of codes, when
`lang` is not in that list, when a listed language has no folder, when a text key (`name`,
`title`, `titleTemplate`, `description`, `jobTitle`, `cookieBannerText`, or a menu `label`,
`all` or CTA `label`) is left in a shared file, when a menu item has no `id` or two items share
one, when a language's header.json labels an id the shared menu does not have, when a language
folder has no `footer.json`, when a language's `routes.json` uses `routes` or `redirects`, and
when a top-level slug equals a language code. A missing menu label in a non-default language is
a render warning, not a check problem: the item is left out.
