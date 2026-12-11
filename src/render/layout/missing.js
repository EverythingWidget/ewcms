/**
 * The hide rule (./segments.js) for one widget, in one place: the page grid's widgets
 * (./index.js renderWidget) and a List's item widgets (../widgets/list/index.js) both use it.
 * When every property segment of a widget is empty it is left out of the published page (`skip`)
 * when Hide; Show empty keeps it. The editor keeps it either way, dimmed, with a hint naming
 * the empty properties and a tag (Hidden / Empty on the page): strings.js `widget.*`.
 *
 * `config.missing` on the widget: "hide" (default) | "show". A List's item widgets inherit the
 * List's choice unless they set their own (hideMissing).
 *
 * Hide also leaves a widget out when (feature 3):
 *   - one of `config.needs` (property names) is empty: a fixed "Placeholder" tag
 *     with needs ["placeholder"] shows only on the items that are placeholders;
 *   - a button's link or its label comes out empty (never an empty button, or one to "/").
 * For hiding, false is empty too (a boolean property that is off).
 */
import { esc, editable } from '../helpers.js';
import { t } from '../strings.js';
import { propertySegmentsOf } from './bindings.js';
import { isPropertySegment, segmentEmpty, segmentValue } from './segments.js';
import { isObject } from '../is.js';

/** True when a missing value is left out (Hide); false for Show empty. Default Hide. */
export const hideMissing = (config) => config?.missing !== 'show';

/**
 * A widget's missing state: { all, missing, skip, attr }. `hide: false` (Show empty) keeps it
 * on the page, empty. `edit` defaults to the editor's preview (helpers.js editable).
 */
/** Empty for hiding: missing, null, '' or false. */
const emptySegment = (segment, scope) =>
  segmentEmpty(segment, scope) || segmentValue(segment, scope) === false;

/** A goneIfEmpty value `v` (a Button's label or link) comes out empty: '' or segments that are all empty. */
const comesOutEmpty = (v, scope) =>
  typeof v === 'string'
    ? !v.trim()
    : Array.isArray(v) &&
      v.length > 0 &&
      v.every((p) => (isPropertySegment(p) ? emptySegment(p, scope) : !String(p?.t ?? '').trim()));

/** The widget's config.needs: its property names (still honoured if present in content). */
export const needsOf = (widget) =>
  Array.isArray(widget?.config?.needs)
    ? widget.config.needs.filter((k) => typeof k === 'string' && k)
    : [];

/** Is the widget gone for this scope: { segments, all, missing, needs }. */
export function goneOf(widget, def, scope) {
  const uses = propertySegmentsOf(widget, def);
  const missing = [
    ...new Set(uses.filter((u) => emptySegment(u.segment, scope)).map((u) => u.segment.property)),
  ];
  let all = uses.length > 0 && uses.every((u) => emptySegment(u.segment, scope));
  // its type's goneIfEmpty (a Button's label and link): one of them empty is enough
  for (const path of def?.goneIfEmpty || []) {
    const v = path.split('.').reduce((o, k) => (isObject(o) ? o[k] : undefined), widget);
    if (Array.isArray(v) && comesOutEmpty(v, scope)) all = true;
  }
  const needs = needsOf(widget).filter((k) => emptySegment({ property: k }, scope));
  return {
    segments: uses.length,
    all: all || needs.length > 0,
    missing: [...missing, ...needs],
    needs,
  };
}

export function missingState(ctx, widget, def, scope, { hide = true, edit = editable } = {}) {
  const gone = goneOf(widget, def, scope);
  if (!gone.all) return { ...gone, skip: false, attr: '' };
  const own = gone.missing.filter((n) => !gone.needs.includes(n));
  const names = gone.missing.map((n) => `{${n}}`).join(', ');
  const hint = own.length ? t(ctx, 'widget.noValue', { names }) : t(ctx, 'widget.needs', { names });
  const tag = hide ? t(ctx, 'widget.hidden') : t(ctx, 'widget.empty');
  return {
    ...gone,
    skip: hide && !edit,
    // the corner chip can be cut (a narrow widget): its whole text on hover
    attr: edit
      ? ` data-no-value="${esc(hint)}" data-missing-tag="${esc(tag)}" title="${esc(`${tag} · ${hint}`)}"`
      : '',
  };
}
