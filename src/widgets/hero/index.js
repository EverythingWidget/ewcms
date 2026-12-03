/**
 * The built-in Hero widget (hero): a widget module like any custom one (../index.js has
 * the format), its default export the definition.
 */
import { html, esc, img, lines, words, firstImages, sizes } from '../../render/helpers.js';
import { t } from '../../render/strings.js';
import { isObject } from '../../render/is.js';
import { hrefOf } from '../../render/hrefs.js';

const heroImage = (ctx, widget, p, i) => {
  // phone: its own x / y / w over the desktop's (partly or all); null: hidden on phones
  const phone = p.phone !== null;
  const ph = { x: p.x, y: p.y, w: p.w, ...(p.phone || {}) };
  const style = `--x:${p.x}%;--y:${p.y}%;--w:${p.w}vw;${phone ? `--mx:${ph.x}%;--my:${ph.y}%;--mw:${ph.w}vw;` : ''}`;
  if (!p.src) return '';
  return html` <a
    class="scatter scatter--${p.layer === 'front' ? 'front' : 'back'}${phone ? '' : ' scatter--desktop'}"
    href="${esc(hrefOf(ctx, p.link, 'a hero image'))}"
    style="${style}"
    data-depth="${p.depth}"
    aria-label="${esc(p.label)}"
  >
    <span class="scatter__drift"
      ><span class="scatter__frame">
        ${img(ctx, p.src, { decorative: true, sizes: sizes(`${phone ? ph.w : 30}vw`, `${p.w}vw`), ...firstImages(i), attrs: widget.ed(['images', i, 'src'], 'image') })}
      </span></span
    >
  </a>`;
};

/**
 * Characters in the name's longest word: the theme caps the name's size by it (hero__title in
 * ./style.scss), so a long name wraps between words and its longest word
 * still fits the screen.
 */
export const longestWord = (text) =>
  Math.max(
    1,
    ...String(text ?? '')
      .trim()
      .split(/\s+/)
      .map((w) => [...w].length),
  );

/** Each image's phone place: null (hidden on phones) or { x?, y?, w? } numbers (validate.js). */
const imageProblems = (images) =>
  (Array.isArray(images) ? images : []).flatMap((p, i) => {
    const ph = p?.phone;
    if (ph === undefined || ph === null) return [];
    if (!isObject(ph) || Object.keys(ph).some((k) => !['x', 'y', 'w'].includes(k)))
      return [`"images.${i}.phone" must be null (hidden on phones) or { x?, y?, w? }`];
    return Object.entries(ph)
      .filter(([, v]) => typeof v !== 'number')
      .map(([k]) => `"images.${i}.phone.${k}" must be a number`);
  });

/** The name written in place in the editor: the title's --hero-word with it. */
const heroWord = (el, value) =>
  el.closest('.hero__title')?.style.setProperty('--hero-word', String(longestWord(value)));

/** The Hero's looks (style): the first image beside the name or behind it, or all scattered. */
export const HERO_STYLES = [
  ['beside', 'Image beside'],
  ['behind', 'Image behind'],
  ['scattered', 'Scattered'],
];
const styleOf = (s) => (HERO_STYLES.some(([v]) => v === s.style) ? s.style : 'scattered');

// beside / behind: the first image with a file, one big image (no scatter, no drift)
const leadImage = (ctx, widget, images, look) => {
  const i = images.findIndex((p) => p?.src);
  if (i < 0) return '';
  return html`<div class="hero__image">
    ${img(ctx, images[i].src, { decorative: true, sizes: look === 'beside' ? '50vw' : '100vw', ...firstImages(0), attrs: widget.ed(['images', i, 'src'], 'image') })}
  </div>`;
};

/**
 * The big name with images (style: beside | behind | scattered, see HERO_STYLES; scattered when
 * unset) (images: [{ src, link, label, x, y, w, phone?: { x?, y?, w? } | null, depth?, layer? }]). */
export const hero = {
  type: 'hero',
  label: 'Hero',
  icon: 'star',
  line: 'Your name with an image beside or behind it, or images scattered around',
  sketch: 'hero',
  // the Add widget modal's drawing of it (WidgetsModal.svelte): grey shapes, classes there
  drawing: ['sc s1', 'sc s2', 'sc s3', 'w70 h12 mid'],
  settings: [
    { key: 'style', label: 'Style', type: 'seg', options: HERO_STYLES, unset: 'scattered' },
    // (the editor writes these in place, emptied too: their elements stay; the name's size
    // follows its longest word, --hero-word on the title, as render() writes it)
    {
      key: 'title',
      label: 'Name',
      type: 'words',
      // left out: the site's name (render below; the editor writes it in place as it is typed)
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
      // a new image: in the middle, behind the name (x / y / w in % of the hero; see heroImage)
      item: { src: '', x: 40, y: 30, w: 16, depth: 1 },
      // an image's values left out when they are the default (src/render/defaults.js)
      itemDefaults: { name: 'image', values: { layer: 'back' } },
      // each image's phone place (src/render/validate.js)
      check: imageProblems,
    },
  ],
  // the name, eyebrow and subline are written in place; the look and the images are markup
  renderOnChange: ['style', 'images'],
  // added from the editor: the section's whole width and about a screen under the menu (68 rows
  // of 12px at 1440px wide, the viewport's 900px less the header), not the usual 40 × 6
  added: { span: 'all', rows: 68 },
  defaults: { style: 'scattered', title: 'Your name', eyebrow: '', body: '', images: [] },
  // leftover widget.photos (renamed "images"): the renderer only reads "images", so this is
  // a problem, not a warning (ewcms check refuses it; nothing converts it)
  check: (widget) =>
    widget.photos !== undefined
      ? ['"photos" is gone: it is "images" now. Rename "photos" to "images".']
      : [],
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
