# Build and SPA

## Build / prerender

`src/cli/vite-plugin-static-site.mjs` is the builder:

- **dev**: a middleware renders any HTML request from the content JSON files with
  `src/render/render.js` (through Vite's SSR loader, so template edits reload instantly).
  Unknown URLs get the 404 page.
- **build**: Vite bundles the client from `index.html` (hashed JS/CSS). Then, in `closeBundle`,
  every route from `src/render/content/routes.js` is rendered into that shell and written to
  `dist/<route>/index.html`, plus `dist/404.html`, `sitemap.xml`, `robots.txt` and `_redirects`.

Every page is real, crawlable HTML with its own `<title>`, description, canonical and Open
Graph tags, and works with JavaScript disabled.

`index.html` (the page shell) is the engine's unless the site has one; its `%EWCMS%/…` paths
point at the engine's files (the dev server serves them as `/@fs/…`). The look is the site's
own `theme/` ([theme](theme.md)).

## SPA behaviour

`src/client/router.js` intercepts internal link clicks, fetches the target's prerendered HTML
(prefetched on hover), runs the page-leave transition, swaps `<main data-router-view>`, updates
title, meta and history, scrolls to top and re-mounts animations and page modules. If anything
fails it falls back to a normal page load. A link that leaves the page's language is a full
page load too (the header, the footer and `<html lang>` are that language's): the router does
not intercept it, and it is not prefetched (`src/client/lib/language.js`). A one-language site
has no language list and every internal link stays in the view swap.

The transition is a curtain showing the destination's name. Its text, `curtainText`, lives in
the page's file or in the item in `sources/`: missing, the page's title; `""`, no label. The
curtain's timing is the site's alone (`animations.json`; the editor's Animations › Page
entrance). A page's `transition` is only `{ "curtain": "off" }` (a page fade instead), set on
the page's Page motion › Page entrance card; on a `[param]` route's page it applies to every item page.

Each page's tweens, ScrollTriggers, SplitTexts and listeners live in one `gsap.context` and are
reverted on leave.
