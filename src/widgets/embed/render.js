/**
 * The shared Map / Video / Embed frame: one lazy iframe, sized from the widget's
 * `aspect` (Layout Size) or, on Auto, the parsed ratio (an iframe's width/height,
 * else 16:9). Empty or invalid: a short empty state in the editor, nothing on
 * the published page (skipPublic on each type).
 */
import { html, esc, editable } from '../../render/helpers.js';
import { parseEmbed } from './parse.js';

const ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

/** CSS `aspect-ratio` from a stored `16:9` (or `16 / 9`) value. */
export function cssRatio(aspect) {
  const s = String(aspect || '').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
  if (!m || Number(m[2]) === 0) return '16 / 9';
  return `${m[1]} / ${m[2]}`;
}

/** Shared render for the three presets. `type` is the widget's type. */
export function renderEmbed(type, emptyLine, data, _ctx, _widget) {
  const parsed = parseEmbed(type, data.src);
  if (!parsed.ok || parsed.empty) {
    if (!editable) return '';
    return html`<div class="embed embed--empty">
      <p class="embed__empty">${esc(emptyLine)}</p>
    </div>`;
  }
  const ratio = data.aspect ? cssRatio(data.aspect) : cssRatio(parsed.ratio || '16:9');
  return html`<div class="embed" style="aspect-ratio: ${esc(ratio)}">
    <iframe
      src="${esc(parsed.url)}"
      title="${esc(parsed.title)}"
      loading="lazy"
      referrerpolicy="strict-origin-when-cross-origin"
      allow="${ALLOW}"
      allowfullscreen
    ></iframe>
  </div>`;
}

/** Leave an empty or invalid embed out of the published page (like an empty Photo's box). */
export function skipPublicEmbed(type, data) {
  return isEmptyOrInvalid(type, data?.src);
}

function isEmptyOrInvalid(type, src) {
  const r = parseEmbed(type, src);
  return !r.ok || r.empty === true;
}
