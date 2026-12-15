/**
 * What a widget module may import from the core (a site's own widgets: `import { html, esc }
 * from '#widget-api'`, package.json "imports"). Kept small and stable: the rest of src/render
 * can change without breaking a site's widgets.
 *
 *   html`...`        a template that joins lists and leaves nested html as is
 *   esc(text)        text made safe for HTML (attributes too)
 *   lines(text)      esc, line breaks as <br>
 *   words(text)      one <span> per word (split animations)
 *   img(ctx, src, o) an image: srcset, sizes, placeholder, alt from images.json
 *   sizes(phone, wider), pad(n), extAttrs(url), hrefOf(ctx, link, where)
 *   newTabAttrs(link, href)    a link's target: its "newTab", else a new tab for an external href
 *   t(ctx, 'group.key', vars)  UI text (strings.json over the core's English)
 *   warnOnce(message)          a build/dev warning, once
 */
export { html, esc, lines, words, img, sizes, pad, extAttrs, warnOnce } from '../render/helpers.js';
export { hrefOf, newTabAttrs } from '../render/hrefs.js';
export { t } from '../render/strings.js';
