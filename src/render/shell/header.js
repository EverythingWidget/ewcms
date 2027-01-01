import { asLink, hrefOf, linkKind, newTabAttrs } from '../hrefs.js';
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
import { itemTitle, schemaOf } from '../content/schemas.js';
import { HEADER, LANG_HEADER, STRINGS, contentPath } from '../content/files.js';
import { t } from '../content/strings.js';
import { isObject } from '../is.js';
import { withRoleColors } from '../theme/colors.js';
import { HEADER_AREAS, areaOf, areaStyle, ctaStyleOf } from './header-menu.js';
import { headerRowsOf } from './header-rows.js';
import { logoSizeStyle } from './logo-size.js';
import { headerSubmenuStyleOf, headerSurfaceAttrs } from '../theme/header-look.js';
import { networkOf, socialIcon } from '../social-icons.js';

const themed = (ctx, base) => withRoleColors(base, ctx.header?.roleColorsName);

const caret =
  '<svg class="caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
const mmCaret =
  '<svg class="mmenu__caret" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const arrowNE = '<span class="arrow-ne" aria-hidden="true">↗</span>';

const hasLink = (item) => !!linkKind(item);

function linkOf(ctx, item) {
  return hrefOf(ctx, item, `${contentPath(HEADER)}: "${item.label}"`) || '#';
}

const navPath = (ctx, item) => (item.page || item.item ? linkOf(ctx, item) : '');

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
  const own = (ctx.routes || []).some((r) => r.source === item.items && r.template);
  const pages = own || !!ctx.defaultPaths?.items?.[item.items];
  return {
    list,
    pages,
    own,
    source: item.items,
    page: hasLink(item) ? linkOf(ctx, item) : '',
    schema: schemaOf(ctx, item.items),
  };
}

const spotHref = (ctx, items, p) =>
  (p.linkOut &&
    hrefOf(ctx, asLink(p.url), `"${itemTitle(p, schemaOf(ctx, items.source)) ?? p.id}" url`)) ||
  `${items.page}#${p.id}`;

const rowHref = (ctx, items, p) =>
  items.own
    ? itemHref(ctx, items.source, p)
    : (p?.id && ctx.defaultPaths?.items?.[items.source]?.[p.id]) || spotHref(ctx, items, p);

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

const cardLinks = (ctx, items, nested = false) => {
  const cls = nested ? 'dropdown__row dropdown__row--sub' : 'dropdown__row';
  return items.pages
    ? items.list.map(
        (a) =>
          html`<li><a class="${cls}" href="${esc(rowHref(ctx, items, a))}"${extAttrs(rowHref(ctx, items, a))}>${esc(itemTitle(a, items.schema) ?? '')}</a></li>`,
      )
    : items.list.map((p) => {
        const href = spotHref(ctx, items, p);
        return html`<li><a class="${cls}" href="${esc(href)}"${extAttrs(href)}>${esc(itemTitle(p, items.schema) ?? '')}${isExternal(href) ? ` ${arrowNE}` : ''}</a></li>`;
      });
};

const mmLinks = (ctx, items) =>
  items.pages
    ? items.list.map(
        (p) =>
          html`<a href="${esc(rowHref(ctx, items, p))}"${extAttrs(rowHref(ctx, items, p))}>${esc(itemTitle(p, items.schema) ?? '')}</a>`,
      )
    : items.list.map((p) => {
        const href = spotHref(ctx, items, p);
        return html`<a href="${esc(href)}" ${extAttrs(href)}
                >${esc(itemTitle(p, items.schema) ?? '')}${isExternal(href) ? arrowNE : ''}</a
              >`;
      });

const label = (item, text, all = false) => {
  const id = typeof item?.id === 'string' ? item.id : '';
  const mark = id ? ed(LANG_HEADER, ['labels', all ? `${id}.all` : id]) : '';
  return html`<span${mark}>${esc(text ?? '')}</span>`;
};

const hrefAttrs = (href, link) => `href="${esc(href)}"${newTabAttrs(link, href)}`;

function navItem(ctx, item, i) {
  const linked = hasLink(item);
  const own = navPath(ctx, item) ? ` data-nav="${esc(navPath(ctx, item))}"` : '';
  const children = item.children || [];
  const items = itemsOf(ctx, item);
  if (!children.length && !items)
    return html`<a class="nav__item" ${hrefAttrs(linkOf(ctx, item), item)}${own}>${label(item, item.label)}</a>`;
  const href = linked ? linkOf(ctx, item) : '';
  const id = `dd-${slugify(navPath(ctx, item) || item.label) || i}`;
  const section = [item, ...children]
    .map((c) => navPath(ctx, c))
    .filter(Boolean)
    .join(',');
  const style = headerSubmenuStyleOf(ctx.header?.submenuStyle);
  if (style === 'mega') {
    const all = linked && item.all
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
  const rows = children.length
    ? children
        .map((c) => {
          const sub = itemsOf(ctx, c);
          const subList = sub ? html`<ul class="dropdown__sublist">${cardLinks(ctx, sub, true)}</ul>` : '';
          return html`<li><a class="dropdown__row" ${hrefAttrs(linkOf(ctx, c), c)}>${label(c, c.label)}</a>${subList}</li>`;
        })
        .join('\n              ')
    : cardLinks(ctx, items).join('\n              ');
  const all = linked && item.all
    ? html`\n            <hr class="dropdown__divider"><a class="dropdown__all" ${hrefAttrs(href, item)}>${label(item, item.all, true)} <span aria-hidden="true">→</span></a>`
    : '';
  return html`<div class="nav__group nav__group--card">
          <button class="nav__item" type="button" aria-expanded="false" aria-controls="${id}" data-dropdown-toggle data-nav-section="${esc(section)}">${label(item, item.label)} ${caret}</button>
          <div class="dropdown dropdown--card" id="${id}" data-dropdown hidden>
            <ul class="dropdown__list">
              ${rows}
            </ul>${all}
          </div>
        </div>`;
}

function ctaOf(ctx) {
  const cta = ctx.header?.cta;
  if (!cta?.show || !cta.label) return null;
  return { href: hrefOf(ctx, cta, `${contentPath(HEADER)}: CTA`) || '#', label: cta.label };
}

function logoMark(ctx) {
  const { site } = ctx;
  const aria = esc(t(ctx, 'header.home', { name: site.name }));
  const src = ctx.header?.logo;
  const inner = src
    ? atPlace(`${contentPath(HEADER)}: "logo"`, () =>
        img(ctx, src, {
          decorative: true,
          sizes: '200px',
          cls: 'header__logo-img',
          loading: 'eager',
          priority: true,
        }),
      )
    : esc(site.name);
  const size = logoSizeStyle(ctx.header?.logoSize);
  const own = !ctx.prefix || (ctx.routes || []).some((r) => r.id === 'home');
  const home =
    own || !Object.values(ctx.defaultPaths?.pages || {}).includes('/')
      ? `${ctx.prefix || ''}/`
      : '/';
  const style = [size, ctx.headerItem && areaStyle(areaOf(ctx.header, 'logoArea'))].filter(Boolean).join(';');
  const placed = ctx.headerItem && areaOf(ctx.header, 'logoArea') ? ' data-placed' : '';
  return html`<a class="header__logo" href="${esc(home)}" aria-label="${aria}"${style ? ` style="${style}"` : ''}${placed}${ctx.headerItem ? ` data-header-item="logo"` : ''}>${inner}</a>`;
}

function ctaMark(ctx, cls) {
  const cta = ctaOf(ctx);
  if (!cta) return '';
  const own = navPath(ctx, ctx.header.cta)
    ? ` data-nav="${esc(navPath(ctx, ctx.header.cta))}"`
    : '';
  const style = ctaStyleOf(ctx.header);
  const cls2 = style === 'primary' ? cls : `${cls} btn--${style}`;
  return html`<a class="${cls2}" ${hrefAttrs(cta.href, ctx.header.cta)}${own}${ctx.ctaItem ? ' data-header-item="cta"' : ''}>${html`<span${ed(LANG_HEADER, ['cta', 'label'])}>${esc(cta.label)}</span>`}</a>`;
}

function phoneFoot(ctx) {
  if (ctx.header?.socialIcons === true) return socialMarks(ctx);
  const { site } = ctx;
  return (site.social || [])
    .slice(0, 2)
    .map(
      (s) =>
        html`<a href="${esc(hrefOf(ctx, String(s.url ?? ''), 'a social link'))}" target="_blank" rel="noopener">${esc(s.label)} ${arrowNE}</a>`,
    );
}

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

function menuItems(ctx) {
  const items = Array.isArray(ctx.header?.menu) ? ctx.header.menu : [];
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

const PHONE_ICONS = { hamburger: 3, lines: 2, plus: 2, chevron: 2 };
const PHONE_STYLES = ['minimal', 'square', 'circle'];

export function phoneToggleOf(headerJson) {
  const pt = isObject(headerJson?.phoneToggle) ? headerJson.phoneToggle : {};
  return {
    mode: pt.mode === 'text' ? 'text' : 'icon',
    icon: Object.hasOwn(PHONE_ICONS, pt.icon) ? pt.icon : 'hamburger',
    style: PHONE_STYLES.includes(pt.style) ? pt.style : 'minimal',
  };
}

function menuToggle(ctx) {
  const { mode, icon, style } = phoneToggleOf(ctx.header);
  const base = 'type="button" aria-expanded="false" aria-controls="phone-menu" data-menu-toggle';
  if (mode === 'text')
    return `<button class="menu-toggle glass" ${base}>
        <span class="menu-toggle__label" data-open-label="${esc(t(ctx, 'header.close'))}"><span${ed(STRINGS, ['header', 'menu'])}>${esc(t(ctx, 'header.menu'))}</span></span>
      </button>`;
  return `<button class="menu-toggle" data-style="${style}" ${base} aria-label="${esc(t(ctx, 'header.menu'))}" data-open-label="${esc(t(ctx, 'header.close'))}">
        <span class="menu-toggle__icon" data-icon="${icon}" aria-hidden="true">${'<i></i>'.repeat(PHONE_ICONS[icon])}</span>
      </button>`;
}

const areaAttrs = (header, id) => {
  const area = areaOf(header, HEADER_AREAS[id]);
  const style = areaStyle(area);
  return `${style ? ` style="${style}"` : ''}${area ? ' data-placed' : ''}`;
};

const socialRowsOf = (header, area) =>
  area.rows ?? headerRowsOf(header).rows - (area.row ?? 1) + 1;

const socialAttrs = (header) => {
  const area = areaOf(header, HEADER_AREAS.social);
  if (!area) return '';
  const style = [areaStyle(area), `--rs:${socialRowsOf(header, area)}`].filter(Boolean).join(';');
  return ` style="${style}" data-placed`;
};

export function header(ctx) {
  const items = menuItems(ctx);
  const h = ctx.header;
  const split =
    editable ||
    !!ctaOf(ctx) ||
    h?.socialIcons === true ||
    ['logoArea', 'ctaArea', 'socialArea'].some((k) => areaOf(h, k));
  const links = items.map((item, i) => navItem(ctx, item, i)).join('\n        ');
  if (!split) {
    const menu = areaOf(h, HEADER_AREAS.menu);
    const style = areaStyle(menu);
    const nav = html`<nav class="nav"${menu ? ` data-header-menu${style ? ` style="${style}"` : ''}` : ''} aria-label="${esc(t(ctx, 'header.main'))}">
      <div class="nav__pill">
        ${links}
      </div>
    </nav>`;
    return html`
  <header class="${themed(ctx, 'header')}" data-header${headerSurfaceAttrs(h)}>
    ${logoMark(ctx)}

    ${menu ? `<div class="header__grid" data-header-grid>\n    ${nav}\n    </div>` : nav}

    <div class="header__right">
      ${menuToggle(ctx)}
    </div>
  </header>`;
  }
  const nav = html`<nav class="nav" data-header-menu data-header-item="menu"${areaAttrs(h, 'menu')} aria-label="${esc(t(ctx, 'header.main'))}">
      <div class="nav__pill">
        ${links}
      </div>
    </nav>`;
  const cta = ctaOf(ctx) ? ctaMark({ ...ctx, ctaItem: true }, 'btn glass nav__cta') : '';
  const social = socialMarks(ctx);
  const socialItem = social
    ? `<div class="header__social" data-header-item="social"${socialAttrs(h)}>${social}\n    </div>`
    : '';
  const logo = logoMark({ ...ctx, headerItem: true });
  const ctaItem = cta.replace(' data-header-item="cta"', `${areaAttrs(h, 'cta')} data-header-item="cta"`);
  return html`
  <header class="${themed(ctx, 'header')}" data-header${headerSurfaceAttrs(h)}>
    <div class="header__grid" data-header-grid>
    ${logo}
    ${nav}${ctaItem ? `\n    ${ctaItem}` : ''}${socialItem ? `\n    ${socialItem}` : ''}
    </div>

    <div class="header__right">
      ${menuToggle(ctx)}
    </div>
  </header>`;
}

function mmItem(ctx, item, i, style) {
  const linked = hasLink(item);
  const own = navPath(ctx, item) ? ` data-nav="${esc(navPath(ctx, item))}"` : '';
  const children = item.children || [];
  const items = itemsOf(ctx, item);
  if (!children.length && !items)
    return html`<a class="mmenu__big" ${hrefAttrs(linkOf(ctx, item), item)}${own} data-mm-item>${label(item, item.label)}</a>`;
  const href = linked ? linkOf(ctx, item) : '';
  if (style === 'mega') {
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
    const heading = linked
      ? html`<a class="mmenu__big" ${hrefAttrs(href, item)}${own}>${label(item, item.label)}</a>`
      : html`<span class="mmenu__big">${label(item, item.label)}</span>`;
    return html`<div class="mmenu__group" data-mm-item>
          ${heading}
          ${sub}
        </div>`;
  }
  const mmId = `mm-${slugify(navPath(ctx, item) || item.label) || i}`;
  const subLinks = children.length
    ? children
        .map((c) => {
          const list = itemsOf(ctx, c);
          return html`<a class="mmenu__sublink" ${hrefAttrs(linkOf(ctx, c), c)}>${label(c, c.label)}</a>${list ? mmLinks(ctx, list) : ''}`;
        })
        .join('\n            ')
    : mmLinks(ctx, items).join('\n            ');
  const all = linked && item.all
    ? html`\n            <a class="mmenu__all" ${hrefAttrs(href, item)}>${label(item, item.all, true)} <span aria-hidden="true">→</span></a>`
    : '';
  return html`<div class="mmenu__group" data-mm-item>
          <button class="mmenu__big mmenu__toggle" type="button" aria-expanded="false" aria-controls="${mmId}" data-mmenu-toggle>${label(item, item.label)} ${mmCaret}</button>
          <div class="mmenu__sub" id="${mmId}" hidden>
            ${subLinks}${all}
          </div>
        </div>`;
}

export function phoneMenu(ctx) {
  const items = menuItems(ctx);
  const style = headerSubmenuStyleOf(ctx.header?.submenuStyle);
  const panelCls = style === 'mega' ? 'mmenu__panel glass' : 'mmenu__panel mmenu__panel--dropdown';
  return html`
  <div class="${themed(ctx, 'mmenu')}" id="phone-menu" data-phone-menu hidden>
    <div class="${panelCls}">
      <nav class="mmenu__nav" aria-label="${esc(t(ctx, 'header.phone'))}">
        ${items.map((item, i) => mmItem(ctx, item, i, style)).join('\n        ')}${ctaOf(ctx) ? html`\n        ${ctaMark(ctx, 'btn glass mmenu__cta')}` : ''}
      </nav>
      <div class="mmenu__foot" data-mm-item>
        ${phoneFoot(ctx)}
      </div>
    </div>
  </div>`;
}
