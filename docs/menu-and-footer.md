# Menu and footer

## Menu

`content/header.json` holds the menu (`header`: the nav pill, its dropdowns and the phone
menu). An item is a [link](links.md) with a label:

```json
{ "label": "About", "page": "pag-lyos" }
{ "label": "Noor", "item": { "source": "people", "id": "noor-vermeer" } }
{ "label": "Shop", "href": "https://shop.example.com" }
{ "label": "Photography", "page": "pag-evsk", "all": "All photography",
  "children": [{ "label": "People", "page": "pag-yzuw", "items": "people" }] }
{ "label": "Projects", "page": "pag-cwyg", "all": "All projects", "items": "projects" }
```

A page or item that isn't there gives a `[links]` build warning and `#`.

**Dropdowns:** a header item with `children` (one level) or `items` opens a dropdown on click;
`all` labels the link to the item's own page, at the top of the dropdown. `items` names a source and lists its
items: with their image and image count when the source has item pages, else by title and
type, linking to their spot on the item's page (`/projects/#<id>`) or, with `linkOut`, to
their own site. The menu button labels are in `strings.json` (`header`).
`src/render/shell/header.js` renders it; `checkContent` validates its shape.

**Header height** (`src/render/header-rows.js`): `"rows": 8` on desktop and `"rowsPhone": 11`
on phones (below 760px), whole numbers 1–30 (Header's **Style** tab). A row is a contained
section's square cell (`--grid-row`), so the header grows with the window. An unset
`rowsPhone` is the same number as `rows`. They set `--header-h` in the head
(`<style id="header-rows">`, over the theme's `tokens.scss`). Without them the theme's
`--header-h` is the height.

**Where the menu sits** (`"menu": { "col": 21, "span": 60, "row": 2, "rows": 4 }`;
`src/render/header-menu.js`): its area on the header's own grid, 120 columns of `--grid-row`
and as many rows as the header has; the items are centred in it. In the editor the menu is
moved and resized in the preview like a widget. Every key is optional (col 1, span 120, row 1,
no `rows`: down to the header's bottom edge). Desktop only: a phone has the Menu button.

**Beside the menu:**

- `logo`: an image path in `media/`, shown instead of the site name.
- `logoSize`: `"small"` (22px), `"medium"` (30px) or `"large"` (40px), the height of the logo
  image or the size of the site name (`src/render/logo-size.js`, `--logo-size` on the logo).
  Left out: the theme's `--logo-size` (22px unless the site's `tokens.scss` sets it).
- `cta`: `{ "show", "label" }` plus one of `page`, `item` or `href`. It shows at the end
  of the nav pill and in the phone menu only when `show` is on and it has a label.
- `socialIcons`: `true` shows the `site.json` `social` links (all of them, in order) as small
  icons after the CTA in the desktop nav pill, each opening in a new tab. The network comes
  from the URL (instagram.com, facebook.com, linkedin.com, x.com / twitter.com, youtube.com,
  tiktok.com, pinterest.com, wa.me / whatsapp.com; `src/render/social-icons.js`); any other
  link shows its label as text. Left out or `false`: none. `ewcms check` warns when it is on
  and `site.json` has no `social` links.
- `newTab` on a menu item or the `cta`: `true` opens it in a new tab, `false` never; left
  out, only an external link does ([links](links.md)).
- `showOnly` on a List: see [list-widget.md](list-widget.md).
- Social links: `site.json` `social` shows its first two links in the phone menu's footer;
  all of them go into the site's structured data. The desktop menu shows them only with
  `socialIcons` on (above).

## Footer

`content/footer.json` is the footer: `{ "version": 1, "sections": [] }`, nothing else (no
`"kind"`). Its sections are widgets exactly like a page's (same grid, phone layout and motion;
validated and tidied like a page's), rendered under every page by
`src/render/shell/footer.js`. It is part of the site shell with the Header, not a kind of page.

It sits outside the page's view, right after `<main>`, so page transitions swap the page and
leave the footer be (`.site-footer`: z-index 2, between `#backdrop` and `#portal`; the curtain
covers it). Its rows, animations and widget scripts mount with each page
(`src/client/main.js`).

In the editor the footer is the **Footer** area, or click it in the preview: a
locked footer picks nothing inside; the first click opens it and its sections and widgets are
edited like a page's, while the page's are locked. Esc with nothing picked, or a click outside
it, locks it again. An empty footer shows a 96px placeholder in the editor.
