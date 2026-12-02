/**
 * The built-in Embed widget (embed): pasted HTML (an iframe) or a page URL.
 * Map and Video are presets on the same frame (../map, ../video).
 */
import { parseHtmlOrUrl } from './parse.js';
import { embedPreset } from './preset.js';

export const embed = embedPreset({
  type: 'embed',
  label: 'Embed',
  icon: 'code',
  line: 'Pasted code or a URL',
  sketch: 'embed',
  drawing: ['w90 h4', 'w70 h4', 'w50 h4'],
  hint: 'Pasted HTML (an iframe) or a page URL. Scripts belong in Custom code (it runs on every page), not here.',
  parse: parseHtmlOrUrl,
  key: 'code',
  fieldLabel: 'Code or URL',
  fieldType: 'multiline',
  empty: 'No preview until this is an iframe, some pasted HTML, or a page URL.',
});

export { isEmbedEmpty, parseEmbed, parseHtmlOrUrl, parseMap, parseVideo, ratioOf } from './parse.js';
export { cssRatio, renderEmbed, skipPublicEmbed } from './render.js';
export { EMBED_KEYS, embedPreset, embedValue, checkEmbed } from './preset.js';

export default embed;
