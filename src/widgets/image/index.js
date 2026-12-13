/**
 * The built-in Image widget (image): a widget module like any custom one (../index.js has
 * the format), its default export the definition.
 */
import { html, esc, img, sizes } from '../../render/helpers.js';
import { hasValue } from '../../render/is.js';

/**
 * One image, as wide as the text column, with an optional caption. In an Aspect or Rows widget
 * it fills the area: the widget's box (Fill: cover, cropped | Fit: contain, whole) at its
 * place (../../layout/place.js, media), through --fit / --pos on the widget
 * (src/client/styles/_layout.scss, the fill mixin). Its caption is edited in its settings popup
 * only (no widget.ed on it: only a Text widget's content is edited in the preview); the image itself
 * keeps widget.ed('src', 'image') for picking. In the page's first section (widget.top) it
 * loads at once, not lazily: it is likely on screen.
 */
export const image = {
  type: 'image',
  label: 'Image',
  icon: 'image',
  line: 'One image, with a caption',
  sketch: 'image',
  // the Add widget dialog's drawing of it (WidgetsDialog.svelte): grey shapes, classes there
  drawing: ['image', 'width-40 height-4'],
  // in an item template (the Template editor): When a value is missing, and its image (its
  // setting's inTemplate: a parts field there)
  inTemplate: {
    missing: true,
  },
  placement: { media: true, fill: true, place: 'center' },
  settings: [
    { key: 'src', label: 'Image', type: 'image', inTemplate: { properties: true } },
    { key: 'caption', label: 'Caption (empty: none)' },
  ],
  // the image's markup (srcset, size) and the caption's element, which comes and goes, are the render's
  renderOnChange: ['src', 'caption'],
  defaults: { src: '', caption: '', motion: { animation: 'image-reveal' } },
  // ewcms check: an image needs an image (a caption alone shows no picture)
  unfinished: (w) =>
    hasValue(w.src)
      ? []
      : ['"src" is missing: pick an image (a media/ path or R2 key), or bind a property: [{ "property": "image" }]'],
  render: (s, ctx, widget) =>
    html` <div class="imagewidget">
      <figure class="imagewidget__figure">
        ${s.src ? img(ctx, s.src, { sizes: sizes('100vw', '60vw'), priority: !!widget.top, attrs: widget.ed('src', 'image') }) : ''}
        ${s.caption ? html`<figcaption class="label muted">${esc(s.caption)}</figcaption>` : ''}
      </figure>
    </div>`,
};

export default image;
