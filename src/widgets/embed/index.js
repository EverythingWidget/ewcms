/**
 * The built-in Embed widget (embed): pasted HTML (an iframe) or a page URL.
 * Map and Video are presets on the same frame (../map, ../video).
 */
import { parseHtmlOrUrl } from './parse.js';
import { renderEmbed, skipPublicEmbed } from './render.js';

const EMPTY = 'No preview until this is an iframe, some pasted HTML, or a page URL.';

export const embed = {
  type: 'embed',
  label: 'Embed',
  icon: 'code',
  line: 'Pasted code or a URL',
  sketch: 'embed',
  drawing: ['w90 h4', 'w70 h4', 'w50 h4'],
  hint: 'Pasted HTML (an iframe) or a page URL. Scripts belong in Custom code, not here.',
  settings: [
    {
      key: 'src',
      label: 'Code or URL',
      type: 'multiline',
      errorHint: (value) => parseHtmlOrUrl(value).error || '',
      check: (value) => {
        const r = parseHtmlOrUrl(value);
        if (r.ok) return [];
        if (/Scripts belong/.test(r.error)) return ['"src" must not be a script: put scripts in Custom code'];
        return ['"src" must be an iframe, pasted HTML, or a page URL'];
      },
    },
  ],
  defaults: { src: '' },
  added: { size: 'auto' },
  skipPublic: (data) => skipPublicEmbed('embed', data),
  render: (data, ctx, widget) => renderEmbed('embed', EMPTY, data, ctx, widget),
};

export { isEmbedEmpty, parseEmbed, parseHtmlOrUrl, parseMap, parseVideo } from './parse.js';
export { cssRatio, renderEmbed, skipPublicEmbed } from './render.js';

export default embed;
