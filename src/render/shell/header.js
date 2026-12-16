/**
 * The header (logo, nav pill with click-to-open dropdowns, optional CTA, menu toggle) and
 * the phone menu. Its structure is the shared content/header.json, its texts the language's
 * content/<lang>/header.json (files.js headerOf puts them together):
 *   "header": a list of items, each with its own "id" ("mn-ab12"), the key of its label
 *
 *   { "id": "mn-ab12", "page": "pag-lyos" }                  a page, by its id
 *   { "id": "mn-cd34", "href": "https://…" }                 any other link (opens in a new tab)
 *   { "id": "mn-ef56", "page": "pag-evsk",
 *     "children": [{ "id": "mn-gh78", "page": "pag-yzuw", "items": "people" }, …] }
 *   language: { "labels": { "mn-ab12": "About", "mn-ef56": "Photography",
 *     "mn-ef56.all": "All photography", … }, "cta": { "label": "Email" } }
 *
 * An item with "children" (one level) or "items" (the items of a content/en/sources list) opens a
 * dropdown; "all" labels its link to the item's own page. Items of a source with pages of their
 * own (a [param] page shows it) are listed with an image and their image count; other items (e.g.
 * projects) by title and kind, linking to their spot on the item's page, or to their own site
 * when "linkOut" is on.
 *   "logo": an image path; when set it replaces the site name as the header's logo
 *   "logoSize": "small" | "medium" | "large" (../logo-size.js); left out, the theme's
 *   "cta": { "show", "page" | "item" | "href", "newTab" } — a button at the end of the
 *     nav pill and the phone menu, when show is on and its language gives it a label
 *   "socialIcons": true — site.json "social" links as small icons after the CTA in the nav pill
 *     (../social-icons.js); left out or false, none (the phone menu shows its first two either way)
 * A menu item or the CTA with "newTab" true opens in a new tab, false never; left out, only an
 * external link does (../hrefs.js newTabAttrs).
 * The menu and close labels are in strings.json "header". The title text (no logo) is the
 * language's site.json "name".
 */
import { asLink, hrefOf, newTabAttrs } from '../hrefs.js';
import {
  html,
  esc,
  img,
  pad,
  extAttrs,
  isExternal,
  ed,
  editable,
  coverOf,
  imagesOf,
  itemHref,
  slugify,
  atPlace,
  warnOnce,
  warnProblem,
} from '../helpers.js';
import { itemTitle, schemaOf } from '../schemas.js';
import { HEADER, LANG_HEADER, STRINGS, contentPath } from '../files.js';
import { t } from '../strings.js';
import { withRoleColors } from '../colors.js';
import { menuOf, menuStyle } from '../header-menu.js';
import { logoSizeStyle } from '../logo-size.js';
import { networkOf, socialIcon } from '../social-icons.js';

/** A class list with header.json's role colors added (none picked: the site's). */
const themed = (ctx, base) => withRoleColors(base, ctx.header?.roleColorsName);

const caret =
  '<svg class="caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
const arrowNE = '<span class="arrow-ne" aria-hidden="true">↗</span>';

/** Where a menu item links (a link, src/render/hrefs.js): '#' and a warning when nowhere. */
export function linkOf(ctx, item) {
  return hrefOf(ctx, item, `${contentPath(HEADER)}: "${item.label}"`) || '#';
}

/** The site path a menu item marks as current (data-nav): its page's or item's; '' for an href. */
const navPath = (ctx, item) => (item.page || item.item ? linkOf(ctx, item) : '');

/** The items of an item's source ("items": "people"), with how to link and show them. */
function itemsOf(ctx, item) {
  if (!item.items) return null;
  const list = ctx.sources?.[item.items];
  if (!Array.isArray(list)) {
    warnProblem(
      `${contentPath(HEADER)}: "${item.label}" lists source "${item.items}", which is missing: name a source in content/en/sources, or remove "items"`,
      'nav',
    );
    return { list: [], pages: false };
  }
  // pages of their own here (own), or (another language) in the default language
  const own = (ctx.routes || []).some((r) => r.source === item.items && r.template);
  const pages = own || !!ctx.defaultPaths?.items?.[item.items];
  return {
    list,
    pages,
    own,
    source: item.items,
    page: linkOf(ctx, item),
    schema: schemaOf(ctx, item.items),
  };
}

/**
 * A source item without a page of its own: its own site with "linkOut" (its "url" link property:
 * a link object), else its spot on the page.
 */
const spotHref = (ctx, items, p) =>
  (p.linkOut && hrefOf(ctx, asLink(p.url), `"${itemTitle(p, schemaOf(ctx, items.source)) ?? p.id}" url`)) ||
  `${items.page}#${p.id}`;

/**
 * Where a row of a source with item pages links: the item's page here; in another language
 * without them, its default-language page, else (an item only this language has) its spot on
 * the page or its own site, as a source without item pages does.
 */
const rowHref = (ctx, items, p) =>
  items.own
    ? itemHref(ctx, items.source, p)
    : (p?.id && ctx.defaultPaths?.items?.[items.source]?.[p.id]) || spotHref(ctx, items, p);

/** Dropdown rows: image, title and image count (items with pages), or title and type. */
const ddLinks = (ctx, items) =>
  items.pages
    ? items.list.map(
        (a) =>
          html` <li>
        <a class="dd-link" href="${esc(rowHref(ctx, items, a))}"${extAttrs(rowHref(ctx, items, a))}>
          <span class="dd-link__thumb"
            >${coverOf(a) ? img(ctx, coverOf(a), { decorative: true, sizes: '48px' }) : ''}</span
          >
          <span class="dd-link__name">${esc(itemTitle(a, items.schema) ?? '')}</span>
          <span class="dd-link__count">${pad(imagesOf(a).length)}</span>
        </a>
      </li>`,
      )
    : items.list.map((p) => {
        const href = spotHref(ctx, items, p);
        return html`<li>
    <a class="dd-link dd-link--text" href="${esc(href)}" ${extAttrs(href)}>
      <span class="dd-link__name">${esc(itemTitle(p, items.schema) ?? '')}</span
      ><span class="dd-link__count">${esc(p.type)}${isExternal(href) ? arrowNE : ''}</span>
    </a>
  </li>`;
      });

/** Phone menu links of an item's source items. */
const mmLinks = (ctx, items) =>
  items.pages
    ? items.list.map(
        (p) => html`<a href="${esc(rowHref(ctx, items, p))}"${extAttrs(rowHref(ctx, items, p))}>${esc(itemTitle(p, items.schema) ?? '')}</a>`,
      )
    : items.list.map((p) => {
        const href = spotHref(ctx, items, p);
        return html`<a href="${esc(href)}" ${extAttrs(href)}
                >${esc(itemTitle(p, items.schema) ?? '')}${isExternal(href) ? arrowNE : ''}</a
              >`;
      });

/**
 * A menu item's label, marked for the editor: the language's header.json "labels" by the item's
 * id ("<id>.all": a dropdown's top link). An item without an id has no label to edit.
 */
const label = (item, text, all = false) => {
  const id = typeof item?.id === 'string' ? item.id : '';
  const mark = id ? ed(LANG_HEADER, ['labels', all ? `${id}.all` : id]) : '';
  return html`<span${mark}>${esc(text ?? '')}</span>`;
};

/** The <a> attributes of a link: href, and its target (`link`: its "newTab"; left out, external ones). */
const hrefAttrs = (href, link) => `href="${esc(href)}"${newTabAttrs(link, href)}`;

/** One top-level item of the nav pill. */
function navItem(ctx, item, i) {
  const href = linkOf(ctx, item);
  const own = navPath(ctx, item) ? ` data-nav="${esc(navPath(ctx, item))}"` : '';
  const children = item.children || [];
  const items = itemsOf(ctx, item);
  if (!children.length && !items)
    return html`<a class="nav__item" ${hrefAttrs(href, item)}${own}>${label(item, item.label)}</a>`;
  const id = `dd-${slugify(navPath(ctx, item) || item.label) || i}`;
  const section = [item, ...children]
    .map((c) => navPath(ctx, c))
    .filter(Boolean)
    .join(',');
  // "All photography →" at the top of the dropdown
  const all = item.all
    ? html`<a class="dropdown__all" ${hrefAttrs(href, item)}>${label(item, item.all, true)} <span aria-hidden="true">→</span></a>
            `
    : '';
  const body = children.length
    ? html`<div class="dropdown glass" id="${id}" data-dropdown hidden>
            ${all}<div class="dropdown__cols">
              ${children
                .map((c) => {
                  const sub = itemsOf(ctx, c);
                  return html`<div class="dropdown__col">
                <a class="dropdown__head" ${hrefAttrs(linkOf(ctx, c), c)}>${label(c, c.label)}${sub ? html` <sup>${pad(sub.list.length)}</sup>` : ''}</a>
                ${sub ? html`<ul>${ddLinks(ctx, sub)}</ul>` : ''}
              </div>`;
                })
                .join('\n              ')}
            </div>
          </div>`
    : html`<div class="dropdown dropdown--narrow glass" id="${id}" data-dropdown hidden>
            ${all}<ul class="dropdown__list">${ddLinks(ctx, items)}</ul>
          </div>`;
  return html`<div class="nav__group">
          <button class="nav__item" type="button" aria-expanded="false" aria-controls="${id}" data-dropdown-toggle data-nav-section="${esc(section)}">${label(item, item.label)} ${caret}</button>
          ${body}
        </div>`;
}

/** The CTA when it should show: { href, label }, else null. */
function ctaOf(ctx) {
  const cta = ctx.header?.cta;
  if (!cta?.show || !cta.label) return null;
  return { href: hrefOf(ctx, cta, `${contentPath(HEADER)}: CTA`) || '#', label: cta.label };
}

/**
 * The header logo: an image when header.json "logo" is set, else the site name. It links to the
 * language's home ("/en/" under another language's prefix).
 */
function logoMark(ctx) {
  const { site } = ctx;
  const aria = esc(t(ctx, 'header.home', { name: site.name }));
  const src = ctx.header?.logo;
  const inner = src
    ? atPlace(`${contentPath(HEADER)}: "logo"`, () =>
        img(ctx, src, { decorative: true, sizes: '200px', cls: 'header__logo-img', loading: 'eager', priority: true }),
      )
    : esc(site.name);
  const size = logoSizeStyle(ctx.header?.logoSize);
  // another language without a home page: the default language's home, when it has one
  const own = !ctx.prefix || (ctx.routes || []).some((r) => r.id === 'home');
  const home =
    own || !Object.values(ctx.defaultPaths?.pages || {}).includes('/') ? `${ctx.prefix || ''}/` : '/';
  return html`<a class="header__logo" href="${esc(home)}" aria-label="${aria}"${size ? ` style="${size}"` : ''}>${inner}</a>`;
}

/** The CTA link at the end of the nav or the phone menu (class is the caller's). */
function ctaMark(ctx, cls) {
  const cta = ctaOf(ctx);
  if (!cta) return '';
  const own = navPath(ctx, ctx.header.cta) ? ` data-nav="${esc(navPath(ctx, ctx.header.cta))}"` : '';
  return html`<a class="${cls}" ${hrefAttrs(cta.href, ctx.header.cta)}${own}>${html`<span${ed(LANG_HEADER, ['cta', 'label'])}>${esc(cta.label)}</span>`}</a>`;
}

/**
 * With header.json "socialIcons" true, site.json "social" links after the CTA: an icon when the URL
 * is on a known network (named by the link's label), else the label. An unsafe URL is no link.
 */
function socialMarks(ctx) {
  if (ctx.header?.socialIcons !== true) return '';
  const social = Array.isArray(ctx.site?.social) ? ctx.site.social : [];
  return social
    .map((s) => {
      const href = hrefOf(ctx, String(s?.url ?? ''), 'a social link');
      if (href === '#') return '';
      const name = String(s?.label ?? '');
      const icon = socialIcon(networkOf(href));
      return icon
        ? html`<a class="nav__social" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(name)}">${icon}</a>`
        : html`<a class="nav__social nav__social--text" href="${esc(href)}" target="_blank" rel="noopener">${esc(name)}</a>`;
    })
    .filter(Boolean)
    .map((a) => `\n        ${a}`)
    .join('');
}

/**
 * The menu's items in this language: an item or dropdown link with no label (none for its id in
 * the language's header.json) is left out, with a warning, never an empty link.
 */
function menuItems(ctx) {
  const items = Array.isArray(ctx.header?.header) ? ctx.header.header : [];
  const labelled = (it) => {
    if (typeof it?.label === 'string' && it.label.trim()) return true;
    warnOnce(
      `${contentPath(LANG_HEADER)}: no label for menu item ${it?.id ?? '(no "id")'}: left out of the menu (add "labels": { "${it?.id ?? 'mn-…'}": "…" })`,
      'links',
    );
    return false;
  };
  return items
    .filter(labelled)
    .map((it) =>
      Array.isArray(it.children) ? { ...it, children: it.children.filter(labelled) } : it,
    );
}

/** Persistent header: logo, glass nav pill with click-to-open dropdowns, optional CTA, phone menu toggle. */
export function header(ctx) {
  const items = menuItems(ctx);
  // header.json "menu" (header-menu.js): the nav is an item of the header's own grid layer; the
  // editor always has the layer (the menu is arranged on it), the published page only with a
  // menu (without one: the nav in the header's grid, as it always was)
  const menu = menuOf(ctx.header);
  const style = menuStyle(menu);
  const nav = html`<nav class="nav"${menu || editable ? ` data-header-menu${style ? ` style="${style}"` : ''}` : ''} aria-label="${esc(t(ctx, 'header.main'))}">
      <div class="nav__pill">
        ${items.map((item, i) => navItem(ctx, item, i)).join('\n        ')}${ctaOf(ctx) ? `\n        ${ctaMark(ctx, 'btn glass nav__cta')}` : ''}${socialMarks(ctx)}
      </div>
    </nav>`;
  return html`
  <header class="${themed(ctx, 'header')}" data-header>
    ${logoMark(ctx)}

    ${menu || editable ? `<div class="header__grid" data-header-grid>\n    ${nav}\n    </div>` : nav}

    <div class="header__right">
      <button class="menu-toggle glass" type="button" aria-expanded="false" aria-controls="phone-menu" data-menu-toggle>
        <span class="menu-toggle__label" data-open-label="${esc(t(ctx, 'header.close'))}"><span${ed(STRINGS, ['header', 'menu'])}>${esc(t(ctx, 'header.menu'))}</span></span>
        <span class="menu-toggle__icon" aria-hidden="true"><i></i><i></i></span>
      </button>
    </div>
  </header>`;
}

/** One top-level item of the phone menu. */
function mmItem(ctx, item) {
  const href = linkOf(ctx, item);
  const own = navPath(ctx, item) ? ` data-nav="${esc(navPath(ctx, item))}"` : '';
  const children = item.children || [];
  const items = itemsOf(ctx, item);
  const big = (attrs) =>
    html`<a class="mmenu__big" ${hrefAttrs(href, item)}${own}${attrs}>${label(item, item.label)}</a>`;
  if (!children.length && !items) return big(' data-mm-item');
  const sub = children.length
    ? html`<div class="mmenu__sub">
            ${children
              .map((c) => {
                const list = itemsOf(ctx, c);
                return html`<div><a class="mmenu__head" ${hrefAttrs(linkOf(ctx, c), c)}>${label(c, c.label)}</a>${list ? mmLinks(ctx, list) : ''}</div>`;
              })
              .join('\n            ')}
          </div>`
    : html`<div class="mmenu__sub mmenu__sub--single">
            <div>${mmLinks(ctx, items)}</div>
          </div>`;
  return html`<div class="mmenu__group" data-mm-item>
          ${big('')}
          ${sub}
        </div>`;
}

/** Full-screen glass menu used on small screens (opens on click only). */
export function phoneMenu(ctx) {
  const { site } = ctx;
  const items = menuItems(ctx);
  return html`
  <div class="${themed(ctx, 'mmenu')}" id="phone-menu" data-phone-menu hidden>
    <div class="mmenu__panel glass">
      <nav class="mmenu__nav" aria-label="${esc(t(ctx, 'header.phone'))}">
        ${items.map((item) => mmItem(ctx, item)).join('\n        ')}${ctaOf(ctx) ? html`\n        ${ctaMark(ctx, 'btn glass mmenu__cta')}` : ''}
      </nav>
      <div class="mmenu__foot" data-mm-item>
        ${(site.social || []).slice(0, 2).map((s) => html`<a href="${esc(hrefOf(ctx, String(s.url ?? ''), 'a social link'))}" target="_blank" rel="noopener">${esc(s.label)} ${arrowNE}</a>`)}
      </div>
    </div>
  </div>`;
}
