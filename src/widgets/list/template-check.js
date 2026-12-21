import { detailsProblems } from './details.js';
import { REMOVED_STYLE_KEYS, styleProblems } from './item-style.js';
import { linkProblems } from '../../render/layout/links.js';
import { MAX_MIN_ROWS } from '../../render/layout/index.js';
import { isId, idWant } from '../../render/layout/ids.js';
import { isTemplateRef, PRESET_FROM } from '../../render/content/files.js';
import { widgetType } from '../index.js';
import { isSegments } from '../../render/layout/segments.js';
import { linkProblem } from '../../render/hrefs.js';
import { isObject } from '../../render/is.js';
import {
  gridProblems,
  unknownType,
  needsProblem,
  whole,
  warnings,
  widgetKeyProblems,
} from '../../render/check/check-helpers.js';

const ROLE = /^[a-z][a-z0-9-]*$/;

export function checkItemTemplate(d) {
  const out = [];
  if (d.kind !== 'template') out.push('"kind" must be "template"');
  if (typeof d.name !== 'string' || !d.name.trim())
    out.push('"name" must be a text (its name in the List\'s Template picker)');
  if (d.basedOn !== undefined && !isTemplateRef(d.basedOn))
    out.push(`"basedOn" must be a preset (${PRESET_FROM.join(', ')}) or a template id ("tpl-…")`);
  if (d.clickable !== undefined && typeof d.clickable !== 'boolean')
    out.push('"clickable" must be true or false');
  out.push(...previewProblems(d.preview));
  out.push(...styleProblems(isObject(d.style) ? d.style : d.style));
  if (isObject(d.style))
    for (const [k, now] of Object.entries(REMOVED_STYLE_KEYS))
      if (Object.hasOwn(d.style, k)) warnings.push(`style.${k} was removed (${now}): delete it`);
  const known = ['kind', 'name', 'basedOn', 'clickable', 'preview', 'style', 'sections'];
  for (const k of Object.keys(d))
    if (!known.includes(k)) out.push(`"${k}" is not a template key (${known.join(', ')})`);
  if (!Array.isArray(d.sections) || d.sections.length !== 1 || !isObject(d.sections[0])) {
    out.push('"sections" must be a list of exactly one section ({ id, widgets })');
    return out;
  }
  const s = d.sections[0];
  out.push(...itemSectionProblems(s));
  if (!Array.isArray(s.widgets) || !s.widgets.length) {
    out.push('sections.0.widgets must be a list of widgets');
    return out;
  }
  s.widgets.forEach((w, i) => out.push(...checkTemplateWidget(w, `sections.0.widgets.${i}`)));
  const ws = s.widgets.filter(isObject);
  out.push(...linkProblems(ws));
  const seen = new Set([s.id]);
  for (const w of ws)
    if (typeof w.id === 'string' && seen.has(w.id)) out.push(`the id "${w.id}" is used twice`);
    else seen.add(w.id);
  out.push(...detailsProblems(d));
  return out;
}

const PREVIEW_COLUMNS = 6;

function previewProblems(p) {
  if (p === undefined) return [];
  if (!isObject(p)) return ['"preview" must be an object { from?, columns? }'];
  const out = [];
  for (const k of Object.keys(p))
    if (k !== 'from' && k !== 'columns')
      out.push(`"preview.${k}" is not a preview key (from, columns)`);
  if (p.from !== undefined && (typeof p.from !== 'string' || !ROLE.test(p.from)))
    out.push('"preview.from" must be a source name (the source its sample item comes from)');
  if (
    p.columns !== undefined &&
    !(Number.isInteger(p.columns) && p.columns >= 1 && p.columns <= PREVIEW_COLUMNS)
  )
    out.push(`"preview.columns" must be a whole number from 1 to ${PREVIEW_COLUMNS}`);
  return out;
}

function itemSectionProblems(s) {
  const out = [];
  const at = 'sections.0';
  if (!isId(s.id, 'sec')) out.push(`${at}.id must be ${idWant('sec', s.id)}`);
  for (const k of Object.keys(s))
    if (!['id', 'height', 'rows', 'widgets'].includes(k))
      out.push(
        `${at}.${k}: a template's section has only id, height ("auto" or "custom"), rows and widgets (the List places and sizes the item)`,
      );
  if (s.height !== undefined && s.height !== 'auto' && s.height !== 'custom')
    out.push(`${at}.height must be "auto" or "custom" (an item has no screen height)`);
  const min = s.rows?.min;
  if (s.rows !== undefined && (!isObject(s.rows) || Object.keys(s.rows).some((k) => k !== 'min')))
    out.push(`${at}.rows must be an object { min } (a custom height's rows)`);
  else if (s.height === 'custom' && !(whole(min, 1) && min <= MAX_MIN_ROWS))
    out.push(`${at}.rows.min must be a whole number of rows from 1 to ${MAX_MIN_ROWS}`);
  else if (s.rows !== undefined && s.height !== 'custom')
    out.push(`${at}.rows: left out unless the height is "custom"`);
  return out;
}

function missingProblems(w, at) {
  const out = [];
  if (!isObject(w.config)) return out;
  const { missing, needs } = w.config;
  if (missing !== undefined && missing !== 'hide' && missing !== 'show')
    out.push(`${at}.config.missing must be "hide" or "show" (left out: Inherit)`);
  const np = needsProblem(needs);
  if (np) out.push(`${at}.config.needs must be ${np}`);
  return out;
}

function templateLinkProblems(w, def, at) {
  const out = [];
  for (const c of def.config || []) {
    if (c.type !== 'link') continue;
    const link = isObject(w.config) ? w.config[c.key] : undefined;
    if (link === undefined || isSegments(link)) continue;
    const key = `${at}.config.${c.key}`;
    if (isObject(link) && (isSegments(link.href) || isObject(link.href)))
      out.push(
        `${key}: a property goes in the link itself: write "${c.key}": [{ "property": "url" }], not { "href": … }`,
      );
    else {
      const p = linkProblem(link, c.newTab ? ['newTab'] : []);
      if (p) out.push(`${key} must be ${p}`);
    }
  }
  return out;
}

const TEMPLATE_ONLY_KEYS = {
  join: {
    takes: (def) => def.inTemplate?.join === true,
    valid: (v) => typeof v === 'string',
    only: "only a text's, a text (its first line's properties joined by it)",
  },
  itemLink: {
    takes: (def) =>
      (def.config || []).some((e) => e?.inTemplate && e.inTemplate.itemLinkChoice === true),
    valid: (v) => v === true,
    only: "only a button's, true (it opens the item's page)",
  },
  sub: {
    takes: (def) =>
      (def.config || []).some((e) => e?.inTemplate && e.inTemplate.itemLinkChoice === true),
    valid: (v, w) => w.itemLink === true && isId(v, 'pag'),
    only: "only a button's with itemLink: true, a page id (\"pag-…\")",
  },
};

function checkTemplateWidget(w, at) {
  const out = [];
  if (!isObject(w)) return [`${at} must be an object`];
  const def = widgetType(w.type);
  if (def?.templateOnly) {
    out.push(...(def.check?.(w, at) || []));
    if (!isId(w.id, 'wdg')) out.push(`${at}: "id" must be ${idWant('wdg', w.id)}`);
    out.push(...gridProblems(w).map((p) => `${at}: ${p}`));
    const keys = def.inTemplate?.keys || [];
    const extra = Object.keys(w).filter((k) => !keys.includes(k));
    if (extra.length)
      out.push(
        `${at}: ${def.label} has only ${keys.slice(0, -1).join(', ')} and ${keys.at(-1)} (not ${extra.join(', ')})`,
      );
    return out;
  }
  out.push(...widgetKeyProblems(w, true).map((p) => `${at}: ${p}`));
  if (!def) {
    unknownType(at, w.type, true);
    return out;
  }
  if (w.source !== undefined && !def.inTemplate?.source)
    out.push(`${at}: no "source" in a template: the List gives each copy its item`);
  out.push(...(def.inTemplate?.check?.(w, at) || []));
  if (!isId(w.id, 'wdg')) out.push(`${at}: "id" must be ${idWant('wdg', w.id)}`);
  out.push(...gridProblems(w).map((p) => `${at}: ${p}`));
  if (w.role !== undefined && (typeof w.role !== 'string' || !ROLE.test(w.role)))
    out.push(`${at}.role must be a name in lowercase letters, digits and "-"`);
  for (const [k, rule] of Object.entries(TEMPLATE_ONLY_KEYS))
    if (w[k] !== undefined && (!rule.takes(def) || !rule.valid(w[k], w)))
      out.push(`${at}.${k}: ${rule.only}`);
  out.push(...missingProblems(w, at), ...templateLinkProblems(w, def, at));
  if (def.warn) warnings.push(...def.warn(w).map((p) => `${at} (${def.label}): ${p}`));
  return out;
}
