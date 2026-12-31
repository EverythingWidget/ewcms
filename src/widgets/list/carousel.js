import { esc, img, pad, ratio } from '../../render/helpers.js';
import { isSafeHref } from '../../render/hrefs.js';
import { isObject } from '../../render/is.js';

export const CAROUSEL = {
  counter: [true, false],
  thumbnails: ['images', 'numbers', 'none'],
  arrows: [true, false],
  credit: [true, false],
  slideRatio: ['auto', '4/5', '3/2', '16/9'],
  alsoGrid: [false, true],
  deepLink: [false, true],
};
export const CAROUSEL_KEYS = Object.keys(CAROUSEL);
const ARRANGEMENTS = ['grid', 'carousel'];
export const VISIBLE_KEYS = ['visible', 'visiblePhone'];
const isVisibleCount = (v) => Number.isFinite(v) && v >= 1;

export function carouselOf(config) {
  const c = isObject(config) ? config : {};
  return Object.fromEntries(
    CAROUSEL_KEYS.map((k) => [k, CAROUSEL[k].includes(c[k]) ? c[k] : CAROUSEL[k][0]]),
  );
}

export function carouselProblems(config, at = 'config') {
  const out = [];
  const c = isObject(config) ? config : {};
  if (
    c.arrangement !== undefined &&
    c.arrangement !== 'rows' &&
    !ARRANGEMENTS.includes(c.arrangement)
  )
    out.push(`${at}.arrangement must be "grid" or "carousel"`);
  for (const k of CAROUSEL_KEYS) {
    if (c[k] === undefined) continue;
    if (!CAROUSEL[k].includes(c[k]))
      out.push(`${at}.${k} must be ${CAROUSEL[k].map((v) => JSON.stringify(v)).join(' or ')}`);
    else if (c.arrangement !== 'carousel')
      out.push(`${at}.${k}: a Carousel setting (its "arrangement" is not "carousel")`);
  }
  for (const k of VISIBLE_KEYS) {
    if (c[k] === undefined) continue;
    if (!isVisibleCount(c[k])) out.push(`${at}.${k} must be a number of 1 or more`);
    else if (c.arrangement !== 'carousel')
      out.push(`${at}.${k}: a Carousel setting (its "arrangement" is not "carousel")`);
  }
  return out;
}

export function slideRatioOf(ctx, setting, items) {
  if (setting !== 'auto') return setting.replace('/', ' / ');
  const rs = items
    .map((it) => (typeof it?.image === 'string' ? ratio(ctx, it.image) : 0))
    .filter((r) => r > 0);
  return rs.length ? Math.min(...rs).toFixed(4) : '4 / 5';
}

const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>';
const PREV_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
const NEXT_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>';

export function carouselHtml(ctx, { id, label, slides, items, grid, set, t, viewer = false, closeLabel = '' }) {
  const n = slides.length;
  const ratioCss = slideRatioOf(ctx, set.slideRatio, items);
  const credit = (it) => String(it?.credit ?? '');
  const creditUrl = (it) => {
    const url = String(it?.creditUrl ?? '');
    return url && isSafeHref(url) ? url : '';
  };
  const slide = (html, i) =>
    `<div class="car__slide${shown(i) ? ' is-active' : ''}" id="${id}-s${i + 1}" role="group" aria-roledescription="${esc(t('carousel.slide'))}" aria-label="${esc(t('carousel.of', { n: i + 1, total: n }))}" data-slide="${i}" data-credit="${esc(credit(items[i]))}" data-credit-url="${esc(creditUrl(items[i]))}"${shown(i) ? '' : ' inert'}>${html}</div>`;
  const visible = isVisibleCount(set.visible) ? set.visible : 1;
  const visiblePhone = isVisibleCount(set.visiblePhone) ? set.visiblePhone : 1;
  const many = visible > 1 || visiblePhone > 1;
  const shown = (i) => (many ? i < Math.ceil(visible) : i === 0);
  const arrowClass = viewer ? 'car__arrow' : 'car__arrow glass';
  const prevArrow = set.arrows
    ? `<button class="${arrowClass} car__arrow--prev" type="button" data-car-prev aria-controls="${id}-stage" aria-label="${esc(t('carousel.prev'))}">${viewer ? PREV_SVG : '←'}</button>`
    : '';
  const nextArrow = set.arrows
    ? `<button class="${arrowClass} car__arrow--next" type="button" data-car-next aria-controls="${id}-stage" aria-label="${esc(t('carousel.next'))}">${viewer ? NEXT_SVG : '→'}</button>`
    : '';
  const arrows = prevArrow + nextArrow;
  const counter = set.counter
    ? `<div class="car__counter" aria-live="polite" aria-atomic="true"><span class="car__current" data-car-current>01</span><span class="car__sep">/</span><span>${pad(n)}</span></div>`
    : '';
  const first = items[0];
  const creditLine = set.credit
    ? `<a class="car__credit label muted" data-car-credit href="${esc(creditUrl(first) || '#')}"${creditUrl(first) ? ' target="_blank" rel="noopener"' : ' aria-hidden="true" tabindex="-1"'}>${esc(credit(first))}</a>`
    : '';
  const thumbs =
    set.thumbnails === 'none'
      ? ''
      : `<ol class="car__thumbs car__thumbs--${set.thumbnails}" data-car-thumbs>${items
          .map((it, i) => {
            const im =
              set.thumbnails === 'images' && typeof it?.image === 'string'
                ? img(ctx, it.image, { decorative: true, sizes: '64px' })
                : '';
            return `<li><button class="car__thumb${i ? '' : ' is-active'}" type="button" data-goto="${i}" aria-controls="${id}-s${i + 1}" aria-label="${esc(t('carousel.show', { n: i + 1 }))}"${i ? '' : ' aria-current="true"'}><span class="car__num">${pad(i + 1)}</span>${im}</button></li>`;
          })
          .join('')}</ol>`;
  const views = grid
    ? `<div class="car__views glass" role="group" aria-label="${esc(t('carousel.view'))}"><button type="button" class="is-active" aria-pressed="true" data-car-view="carousel">${esc(t('carousel.carousel'))}</button><button type="button" aria-pressed="false" data-car-view="grid">${esc(t('carousel.grid'))}</button></div>`
    : '';
  if (viewer) {
    const closeBtn = `<button class="list__enlarge-close" type="button" data-enlarge-close aria-label="${esc(closeLabel)}">${CLOSE_SVG}</button>`;
    return (
      `<div class="car" data-carousel data-view="carousel" data-count="${n}" tabindex="0" role="region" aria-roledescription="${esc(t('carousel.carousel'))}" aria-label="${esc(label)}">` +
      closeBtn +
      `<div class="car__stage" id="${id}-stage" data-car-stage>${slides.map(slide).join('')}</div>` +
      prevArrow +
      nextArrow +
      `<div class="car__bar">${counter}${creditLine}</div>` +
      `</div>`
    );
  }
  return (
    `<div class="car" data-carousel data-view="carousel" data-count="${n}"${set.deepLink ? ' data-deep-link' : ''} tabindex="0" role="region" aria-roledescription="${esc(t('carousel.carousel'))}" aria-label="${esc(label)}">` +
    `<div class="car__stage" id="${id}-stage" style="--car-ratio:${ratioCss}${many ? `;--car-visible:${visible};--car-visible-phone:${visiblePhone}${set.gap ? ';--list-gap:' + set.gap : ''}` : ''}${Number.isInteger(set.phoneGap) ? `;--list-mgap:${set.phoneGap}` : ''}"${many ? ' data-car-many' : ''} data-car-stage>${slides.map(slide).join('')}${arrows}</div>` +
    `<div class="car__bar">${counter}${creditLine}${thumbs}${views}</div>` +
    (grid ? `<div class="car__grid" data-car-grid hidden>${grid}</div>` : '') +
    `</div>`
  );
}

export function withArrangement(config, value) {
  const next = { ...(isObject(config) ? config : {}), arrangement: value };
  if (value !== 'carousel') for (const k of [...CAROUSEL_KEYS, ...VISIBLE_KEYS]) delete next[k];
  else {
    delete next.enlarge;
    delete next.enlargeBackground;
  }
  return next;
}
