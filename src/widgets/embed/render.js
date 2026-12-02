/**
 * The shared Map / Video / Embed frame: one lazy iframe, sized from the widget's
 * `aspect` (Layout Size) or, on Auto, the parsed ratio (an iframe's width/height,
 * else 16:9). Empty or invalid: a short empty state in the editor, nothing on
 * the published page (skipPublic on each type).
 */
import { html, esc, editable } from '../../render/helpers.js';
import { t } from '../../render/strings.js';
import { parseEmbed, embedValue } from './parse.js';

const ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

/** CSS `aspect-ratio` from a stored `16:9` (or `16 / 9`) value, clamped to 1:8 … 8:1. */
export function cssRatio(aspect) {
  const s = String(aspect || '').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
  if (!m || Number(m[2]) === 0) return '16 / 9';
  const w = Number(m[1]);
  const h = Number(m[2]);
  const r = w / h;
  if (r > 8) return '8 / 1';
  if (r < 1 / 8) return '1 / 8';
  return `${m[1]} / ${m[2]}`;
}

/** Shared render for the three presets. `type` is the widget's type. */
export function renderEmbed(type, emptyLine, data, ctx, _widget) {
  const parsed = parseEmbed(type, embedValue(type, data));
  if (!parsed.ok || parsed.empty) {
    if (!editable) return '';
    return html`<div class="embed embed--empty">
      <p class="embed__empty">${esc(emptyLine)}</p>
    </div>`;
  }
  const ratio = data.aspect ? cssRatio(data.aspect) : cssRatio(parsed.ratio || '16:9');
  const title = parsed.title || t(ctx, parsed.titleKey || 'embed.embed');
  return html`<div class="embed" style="aspect-ratio: ${esc(ratio)}">
    <iframe
      src="${esc(parsed.url)}"
      title="${esc(title)}"
      loading="lazy"
      referrerpolicy="strict-origin-when-cross-origin"
      allow="${ALLOW}"
      allowfullscreen
    ></iframe>
  </div>`;
}

/** Leave an empty or invalid embed out of the published page (like an empty Photo's box). */
export function skipPublicEmbed(type, data) {
  return isEmptyOrInvalid(type, embedValue(type, data));
}

function isEmptyOrInvalid(type, value) {
  const r = parseEmbed(type, value);
  return !r.ok || r.empty === true;
}
