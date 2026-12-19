import { html, esc, img, lines, words, firstImages, sizes } from '../../render/helpers.js';
import { t } from '../../render/content/strings.js';
import { isObject } from '../../render/is.js';
import { hrefOf } from '../../render/hrefs.js';
import { unknownKeyProblems } from '../../render/check/unknown-keys.js';

const heroImage = (ctx, widget, p, i) => {
  const shownOnPhone = p.phone !== null;
  const phonePlace = { x: p.x, y: p.y, w: p.w, ...(p.phone || {}) };
  // Escaped even after checks, so a bad value cannot break out of the attribute.
  const style = esc(
    `--x:${p.x}%;--y:${p.y}%;--w:${p.w}vw;${shownOnPhone ? `--mx:${phonePlace.x}%;--my:${phonePlace.y}%;--mw:${phonePlace.w}vw;` : ''}`,
  );
  if (!p.src) return '';
  return html` <a
    class="scatter scatter--${p.layer === 'front' ? 'front' : 'back'}${shownOnPhone ? '' : ' scatter--desktop'}"
    href="${esc(hrefOf(ctx, p.link, 'a hero image'))}"
    style="${style}"
    data-depth="${esc(p.depth)}"
    aria-label="${esc(p.label)}"
  >
    <span class="scatter__drift"
      ><span class="scatter__frame">
        ${img(ctx, p.src, { decorative: true, sizes: sizes(`${shownOnPhone ? phonePlace.w : 30}vw`, `${p.w}vw`), ...firstImages(i), attrs: widget.ed(['images', i, 'src'], 'image') })}
      </span></span
    >
  </a>`;
};

export const longestWord = (text) =>
  Math.max(
    1,
    ...String(text ?? '')
      .trim()
      .split(/\s+/)
      .map((w) => [...w].length),
  );

const IMAGE_KEYS = ['src', 'link', 'label', 'x', 'y', 'w', 'depth', 'layer', 'phone'];
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

const imageProblems = (images) =>
  (Array.isArray(images) ? images : []).flatMap((p, i) => {
    if (!isObject(p)) return [];
    const out = unknownKeyProblems(p, IMAGE_KEYS, 'hero image key').map(
      (m) => `images.${i}: ${m}`,
    );
    for (const k of ['x', 'y', 'w', 'depth'])
      if (p[k] !== undefined && !isNumber(p[k])) out.push(`"images.${i}.${k}" must be a number`);
    if (p.layer !== undefined && p.layer !== 'front' && p.layer !== 'back')
      out.push(`"images.${i}.layer" must be "front" or "back"`);
    const ph = p.phone;
    if (ph === undefined || ph === null) return out;
    if (!isObject(ph) || Object.keys(ph).some((k) => !['x', 'y', 'w'].includes(k)))
      return [...out, `"images.${i}.phone" must be null (hidden on phones) or { x?, y?, w? }`];
    return [
      ...out,
      ...Object.entries(ph)
        .filter(([, v]) => !isNumber(v))
        .map(([k]) => `"images.${i}.phone.${k}" must be a number`),
    ];
  });

const heroWord = (el, value) =>
  el.closest('.hero__title')?.style.setProperty('--hero-word', String(longestWord(value)));

export const HERO_STYLES = [
  ['beside', 'Image beside'],
  ['behind', 'Image behind'],
  ['scattered', 'Scattered'],
];
const styleOf = (s) => (HERO_STYLES.some(([v]) => v === s.style) ? s.style : 'scattered');

const leadImage = (ctx, widget, images, look) => {
  const i = images.findIndex((p) => p?.src);
  if (i < 0) return '';
  return html`<div class="hero__image">
    ${img(ctx, images[i].src, { decorative: true, sizes: look === 'beside' ? '50vw' : '100vw', ...firstImages(0), attrs: widget.ed(['images', i, 'src'], 'image') })}
  </div>`;
};

export const hero = {
  type: 'hero',
  label: 'Hero',
  icon: 'star',
  line: 'Your name with an image beside or behind it, or images scattered around',
  sketch: 'hero',
  drawing: ['scatter scatter-1', 'scatter scatter-2', 'scatter scatter-3', 'width-70 height-12 centered'],
  settings: [
    { key: 'style', label: 'Style', type: 'seg', options: HERO_STYLES, unset: 'scattered' },
    {
      key: 'title',
      label: 'Name',
      type: 'words',
      fallback: 'site.name',
      width: 'half',
      blank: 'keep',
      inPlace: { after: (el, value) => heroWord(el, value) },
    },
    { key: 'eyebrow', label: 'Eyebrow', width: 'half', blank: 'keep' },
    { key: 'body', label: 'Subline', type: 'multiline', blank: 'keep' },
    {
      key: 'images',
      label: 'Images',
      list: { src: 'image', link: { type: 'link', label: 'Link' } },
      item: { src: '', x: 40, y: 30, w: 16, depth: 1 },
      itemDefaults: { name: 'image', values: { layer: 'back' } },
      check: imageProblems,
    },
  ],
  renderOnChange: ['style', 'images'],
  // About a screen under the menu (68 rows of 12px at 1440px), not the usual 40 × 6.
  added: { span: 'all', rows: 68 },
  defaults: { style: 'scattered', title: 'Your name', eyebrow: '', body: '', images: [] },
  render: (s, ctx, widget) => {
    const look = styleOf(s);
    return html` <div class="hero hero--${look}" data-hero>
      ${
        look === 'scattered'
          ? html`<div class="hero__images" data-anim="hero.images">
            ${(s.images || []).map((p, i) => heroImage(ctx, widget, p, i))}
          </div>`
          : leadImage(ctx, widget, s.images || [], look)
      }
      <h1
        class="hero__title"
        data-anim="hero.title"
        style="--hero-word: ${longestWord(s.title ?? ctx.site.name)}"
      >
        <span class="hero__name" ${widget.ed('title', 'words')}
          >${words(s.title ?? ctx.site.name)}</span
        >
      </h1>
      <div class="hero__meta" data-anim="hero.meta">
        <span class="label" ${widget.ed('eyebrow')}>${esc(s.eyebrow)}</span>
        <span class="hero__scroll label" aria-hidden="true"><i></i>${esc(t(ctx, 'hero.scroll'))}</span>
        <p class="hero__subline" ${widget.ed('body', 'multiline')}>${lines(s.body)}</p>
      </div>
    </div>`;
  },
};

export default hero;
