/**
 * The List's own checks, declared on it (./index.js; the format: ../index.js) so the shared
 * checks never name it: inner Lists on an item template (inTemplate.check, src/render/validate.js)
 * and its carousel against its template (checkBindings, src/render/layout/bindings.js).
 */
import { isTemplateId, isTemplateRef } from '../../render/files.js';
import { CAROUSEL_KEYS, carouselProblems } from './carousel.js';
import { detailsOf } from './details.js';
import { presetOf } from './presets.js';
import { flatWidgets, holdsCarousel, innerSourceProblems } from './nested.js';
import { schemaOf } from '../../render/schemas.js';
import { isObject } from '../../render/is.js';
import { showOnlyItems, showOnlyOf, showOnlyValues } from './show-only.js';

/** A gap's problem (null when fine): passed in, the List's own (./index.js gapProblem). */
export function innerListProblems(w, at, gapProblem) {
  const out = [];
  // an inner List (two levels: ./nested.js; loops and depth: bindingProblems)
  out.push(...innerSourceProblems(w.source, at));
  const tp = w.config?.template;
  if (tp !== undefined && !isTemplateRef(tp))
    out.push(`${at}.config.template must be a preset or a template id ("tpl-…")`);
  if (w.config?.enlarge !== undefined)
    out.push(
      `${at}.config.enlarge: Click to enlarge is for a List on a page, not a List inside an item template`,
    );
  const allowed = [
    'enlarge',
    'template',
    'columns',
    'phoneColumns',
    'gap',
    'properties',
    'arrangement',
    ...CAROUSEL_KEYS,
  ];
  for (const k of Object.keys(w.config || {}))
    if (!allowed.includes(k))
      out.push(
        `${at}.config.${k} is not an inner List setting (template, columns, gap, arrangement and the carousel's)`,
      );
  out.push(...carouselProblems(w.config, `${at}.config`));
  const gp = gapProblem(w.config?.gap);
  if (gp) out.push(`${at}.${gp}`);
  return out;
}

/**
 * Show only against the source it reads (`from`): a property the source doesn't have is an error
 * (the List would show "Nothing here yet"); a value no item has is a warning (it is case sensitive).
 */
function showOnlyChecks(content, widget, problem, from) {
  const so = widget.config?.showOnly;
  if (!from || !isObject(so) || typeof so.property !== 'string' || !so.property) return;
  const schema = schemaOf(content, from);
  const keys = (schema?.properties || []).map((p) => p.key);
  if (so.property !== 'id' && !keys.includes(so.property)) {
    problem(
      'error',
      `config.showOnly.property: "${so.property}" is not a property of ${from} (${keys.join(', ')}): use one of them`,
    );
    return;
  }
  const items = content.sources?.[from];
  const wanted = showOnlyOf(widget);
  if (wanted && Array.isArray(items) && items.length && !showOnlyItems(items, wanted).length) {
    const values = showOnlyValues(schema, items, so.property);
    problem(
      'warn',
      `config.showOnly.value: no item of ${from} has ${so.property} "${wanted.value}" (case matters${values.length ? `; it has: ${values.join(', ')}` : ''}): the List shows nothing`,
    );
  }
}

/** A List's checks that need the whole content (its checkBindings): show only, the carousel, Click to enlarge. */
export function listChecks(content, widget, problem, deep = null, from = null) {
  showOnlyChecks(content, widget, problem, from);
  carouselChecks(content, widget, problem, deep);
  enlargeChecks(content, widget, problem);
}

/** What is wrong with a List's config.enlarge (Click to enlarge), '' when nothing (left out: off). */
export function enlargeProblem(config, at = 'config') {
  const v = isObject(config) ? config.enlarge : undefined;
  if (v === undefined) return '';
  if (typeof v !== 'boolean') return `${at}.enlarge must be true or false (Click to enlarge)`;
  if (v && config.arrangement === 'carousel')
    return `${at}.enlarge: Click to enlarge is for a Grid (a Carousel already shows its photos large)`;
  return '';
}

/**
 * Click to enlarge against the List's template: the click opens the photo, so the items can't
 * be links themselves (Whole item clickable, a preset that links) nor open.
 */
export function enlargeChecks(content, widget, problem) {
  const c = widget.config;
  if (c?.enlarge !== true || c.arrangement === 'carousel') return;
  const tpl = isTemplateId(c.template) ? content?.templates?.[c.template] : null;
  if (isTemplateId(c.template) && !tpl) return;
  if (tpl && detailsOf(tpl)) {
    problem(
      'error',
      `config.enlarge: Click to enlarge can't use items that open (${tpl.name || c.template} opens)`,
    );
    return;
  }
  const preset = tpl ? null : presetOf(c.template);
  if (tpl ? tpl.clickable !== false : preset.link)
    problem(
      'error',
      tpl
        ? `config.enlarge: Click to enlarge can't use items that link (${tpl.name || c.template} is clickable): set "clickable": false in templates/${c.template}.json`
        : `config.enlarge: Click to enlarge can't use items that link (${preset.label} is clickable): use "template": "preset:image", or a site template with "clickable": false`,
    );
}

/**
 * A List's checks that need the whole content (its checkBindings, src/render/layout/bindings.js):
 * shown as a carousel (./carousel.js), what its template allows.
 */
export function carouselChecks(content, widget, problem, deep = null) {
  const c = widget.config;
  if (c?.arrangement !== 'carousel') return;
  if (deep && c.deepLink === true && ++deep.n === 2)
    problem(
      'error',
      'deepLink: one List per page opens a slide from #n (another one already does)',
    );
  const tpl = isTemplateId(c.template) ? content?.templates?.[c.template] : null;
  if (!tpl) return;
  if (detailsOf(tpl))
    problem(
      'error',
      `config.template: a carousel can't use items that open (${tpl.name || c.template} opens)`,
    );
  if (holdsCarousel(tpl))
    problem(
      'error',
      `config.template: no carousel inside a carousel (${tpl.name || c.template} holds one)`,
    );
  if ((c.thumbnails ?? 'images') === 'images' && !flatWidgets(tpl).some((w) => w?.type === 'image'))
    problem(
      'warn',
      `thumbnails: "images" but ${tpl.name || c.template} has no image: its thumbnails show numbers`,
    );
}
