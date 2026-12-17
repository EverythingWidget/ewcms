import { html, esc, img, sizes } from '../../render/helpers.js';
import { hasValue } from '../../render/is.js';

export const image = {
  type: 'image',
  label: 'Image',
  icon: 'image',
  line: 'One image, with a caption',
  sketch: 'image',
  drawing: ['image', 'width-40 height-4'],
  inTemplate: {
    missing: true,
  },
  placement: { media: true, fill: true, place: 'center' },
  settings: [
    { key: 'src', label: 'Image', type: 'image', inTemplate: { properties: true } },
    { key: 'caption', label: 'Caption (empty: none)' },
  ],
  renderOnChange: ['src', 'caption'],
  defaults: { src: '', caption: '', motion: { animation: 'image-reveal' } },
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
