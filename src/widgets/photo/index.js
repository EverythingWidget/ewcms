/**
 * The built-in Photo widget (photo): a widget module like any custom one (../index.js has
 * the format), its default export the definition.
 */
import { html, esc, img, sizes } from '../../render/helpers.js';

/**
 * One photo, as wide as the text column, with an optional caption. In an Aspect or Rows widget
 * it fills the area: the widget's box (Fill: cover, cropped | Fit: contain, whole) at its
 * place (../../layout/place.js, media), through --fit / --pos on the widget
 * (src/client/styles/_layout.scss, the fill mixin). Its caption is edited in its settings popup
 * only (no widget.ed on it: only a Text widget's content is edited in the preview); the photo itself
 * keeps widget.ed('src', 'photo') for picking. In the page's first section (widget.top) it
 * loads at once, not lazily: it is likely on screen (F48).
 */
export const photo = {
  type: 'photo',
  label: 'Photo',
  icon: 'image',
  line: 'One photo, with a caption',
  sketch: 'photo',
  // the Add widget modal's drawing of it (WidgetsModal.svelte): grey shapes, classes there
  drawing: ['img', 'w40 h4'],
  // in an item template (the Template editor): When a value is missing, and its photo (its
  // setting's inTemplate: a parts field there)
  inTemplate: {
    missing: true,
    check: (w, at, { gone }) => {
      if (w.config?.width !== undefined)
        gone(`${at}.config.width is gone (Photo width): give the photo its columns (its "layout")`);
      return [];
    },
  },
  placement: { media: true, fill: true, place: 'center' },
  settings: [
    { key: 'src', label: 'Photo', type: 'photo', inTemplate: { binds: true } },
    { key: 'caption', label: 'Caption (empty: none)' },
  ],
  defaults: { src: '', caption: '', motion: { animation: 'photo-reveal' } },
  render: (s, ctx, widget) =>
    html` <div class="photowidget">
      <figure class="photowidget__figure">
        ${s.src ? img(ctx, s.src, { sizes: sizes('100vw', '60vw'), priority: !!widget.top, attrs: widget.ed('src', 'photo') }) : ''}
        ${s.caption ? html`<figcaption class="label muted">${esc(s.caption)}</figcaption>` : ''}
      </figure>
    </div>`,
};

export default photo;
