/**
 * One factory for the Map, Video and Embed widget definitions: the shared frame
 * (render.js), each preset's parser, field key and default aspect.
 */
import { parseEmbed, EMBED_KEYS, embedValue } from './parse.js';
import { renderEmbed, skipPublicEmbed } from './render.js';

export { EMBED_KEYS, embedValue };

/**
 * @param {object} spec
 * @param {string} spec.type
 * @param {string} spec.label
 * @param {string} spec.icon
 * @param {string} spec.line
 * @param {string} [spec.sketch]
 * @param {string[]} [spec.drawing]
 * @param {string} spec.hint
 * @param {(value: string) => { ok: boolean, error?: string, code?: string }} spec.parse
 * @param {string} spec.key
 * @param {string} spec.fieldLabel
 * @param {string} [spec.fieldType]
 * @param {string} spec.empty
 * @param {string} [spec.aspect]  default Layout aspect (Map and Video: 16:9). Left out: Auto.
 */
export function embedPreset(spec) {
  const { type, key, parse, aspect } = spec;
  const settings = [
    {
      key,
      label: spec.fieldLabel,
      type: spec.fieldType,
      debounce: 600,
      errorHint: (value) => parse(value).error || '',
      check: (value) => checkEmbed(type, key, parse(value)),
    },
  ];
  const size = aspect ? { size: 'aspect', aspect } : { size: 'auto' };
  return {
    type,
    label: spec.label,
    icon: spec.icon,
    line: spec.line,
    sketch: spec.sketch,
    drawing: spec.drawing,
    hint: spec.hint,
    settings,
    // the frame (an iframe, its address) is the render's
    renderOnChange: [key],
    defaults: { [key]: '', ...(aspect ? size : {}) },
    added: aspect ? size : { size: 'auto' },
    skipPublic: (data) => skipPublicEmbed(type, data),
    render: (data, ctx, widget) => renderEmbed(type, spec.empty, data, ctx, widget),
  };
}

/** Check messages branch on the parser's `code`, not the human error text. */
export function checkEmbed(type, key, r) {
  if (r.ok) return [];
  if (r.code === 'script') {
    return [`"${key}" must not be a script: put scripts in Custom code (it runs on every page)`];
  }
  if (r.code === 'http') return [`"${key}" must be an https:// link`];
  if (r.code === 'playlist') return [`"${key}" must be one video's URL, not a playlist`];
  if (r.code === 'channel') return [`"${key}" must be a YouTube or Vimeo URL, not a channel`];
  if (type === 'video') return [`"${key}" must be a YouTube or Vimeo URL`];
  if (type === 'map') return [`"${key}" must be an address or a Google Maps link`];
  return [`"${key}" must be an iframe, pasted HTML, or a page URL`];
}

export { parseEmbed };
