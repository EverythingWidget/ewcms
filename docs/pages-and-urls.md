# Pages and URLs

Every page is a folder in `content/en/pages/`, and the folders are the URLs. Each page file is a
document of `"kind": "page"` with a stable `"id"` (`"pag-k3x9"`, given when the page is made):
links point at it, so the folder can move. A page's own file is `index.json` in its folder;
home's folder is `content/en/pages/` itself:

| File                                      | URL                                                  |
| ----------------------------------------- | ---------------------------------------------------- |
| `pages/index.json`                        | `/` (home)                                           |
| `pages/404/index.json`                    | `404.html` (not in the sitemap)                      |
| `pages/people/index.json`                 | `/people/`                                           |
| `pages/people/whatever/deep/index.json`   | `/people/whatever/deep/` (any depth)                 |
| `pages/people/[person]/index.json`        | `/people/<slug>/` for every item its main widget matches |
| `pages/people/[person]/[year]/index.json` | `/people/<slug>/<year>/`: nested                     |

- **Code's page ids:** code names a page by its folder path: `home`, `people`,
  `people/[person]` (`pageFile(id)` / `pageIdOf(file)` in `src/render/files.js`). Only
  `index.json` in a folder is a page file: `pages/about.json` is ignored.
- **[param] pages:** a `[param]` folder (a named param, e.g. `[person]`: a-z first, then a-z,
  0-9, dashes) is a template for item pages. Its `index.json` names its **main widget**
  (`"main": "wdg-…"`), whose source decides which pages exist
  ([widget sources](widgets.md#widget-sources)). Its pattern (redirects, `pathOfId`) is
  `/people/:person/`; each route has `params` (`{ person: "noor" }`) and `count`. An item's
  slug is its `slug` property, else its name (or title) slugified. Items without a valid URL
  part get no page, and a duplicate slug shows the first, each with a build warning
  (`[routes]`). A folder can have one `[param]` folder; there is none at the root.
- **Nested:** a `[param]` folder can hold one more `[param]` folder
  (`people/[person]/[year]/`) and nothing else (a normal page in it gets no page and a
  warning). Its main widget's rules match each param, the outer ones too.
- **Fixed beats [param]:** `pages/people/noor-vermeer/index.json` replaces the item page for
  that item.
- **Views:** a page's view name (`view--<name>` on `<main>`, `data-page` on `<html>`, for
  styles and scripts) is its `view` key, else its own name for the built-in pages (`home`,
  `photography`, `people`, `places`, `projects`, `about`, `404`), else `page`. A `[param]`
  page's is `album`. New pages start with a section holding a Text widget (its title line, the
  H1).
- **Head:** [SEO](seo.md).
- **Item links** (menu dropdowns, Lists) come from the routes, and an item's `{back}` goes to
  the page that shows its source, so they follow a folder rename.
- **Own page off:** `"ownPage": false` in a folder's page (the pages list's Own page switch):
  its URL has no page of its own and sends visitors to its first sub page (the menu's order,
  else the folder's) with a 302 (`_redirects`, plus a small redirect page; the dev server too),
  and links to it go straight there. Out of the sitemap. Not for home, 404 or a `[param]`
  page; with no sub page it is kept (a warning).

`bun run build` prints every route with its file. `ewcms check --links` (after a build) checks
that every internal `href` / `src` in `dist/` points at a file.
