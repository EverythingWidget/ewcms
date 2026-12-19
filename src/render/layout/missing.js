import { esc, editable } from '../helpers.js';
import { t } from '../content/strings.js';
import { propertySegmentsOf } from './bindings.js';
import { isPropertySegment, segmentEmpty, segmentValue } from './segments.js';
import { isObject } from '../is.js';

export const hideMissing = (config) => config?.missing !== 'show';

const emptySegment = (segment, scope) =>
  segmentEmpty(segment, scope) || segmentValue(segment, scope) === false;

const comesOutEmpty = (v, scope) =>
  typeof v === 'string'
    ? !v.trim()
    : Array.isArray(v) &&
      v.length > 0 &&
      v.every((p) => (isPropertySegment(p) ? emptySegment(p, scope) : !String(p?.t ?? '').trim()));

export const needsOf = (widget) =>
  Array.isArray(widget?.config?.needs)
    ? widget.config.needs.filter((k) => typeof k === 'string' && k)
    : [];

export function goneOf(widget, def, scope) {
  const uses = propertySegmentsOf(widget, def);
  const missing = [
    ...new Set(uses.filter((u) => emptySegment(u.segment, scope)).map((u) => u.segment.property)),
  ];
  let all = uses.length > 0 && uses.every((u) => emptySegment(u.segment, scope));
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
    attr: edit
      ? ` data-no-value="${esc(hint)}" data-missing-tag="${esc(tag)}" title="${esc(`${tag} · ${hint}`)}"`
      : '',
  };
}
