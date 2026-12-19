import { THEME, docKindOf, templateIdOf } from '../content/files.js';
import { COLS } from '../layout/grid.js';
import { tidyBackdrop } from '../backdrop.js';
import { tidyBackground } from '../layout/background.js';
import { isObject } from '../is.js';
import { eachWidget } from '../layout/ids.js';
import { widgetType } from '../../widgets/index.js';

export const DEFAULTS = {
  section: { enabled: true, width: 'contained', height: 'auto' },
  widget: { size: 'auto' },
  config: { enabled: true },
};

function* places(data, template = false) {
  for (const [at, s] of (Array.isArray(data?.sections) ? data.sections : []).entries()) {
    if (!isObject(s)) continue;
    yield [
      s,
      template ? { height: DEFAULTS.section.height } : DEFAULTS.section,
      `section ${at + 1}`,
    ];
    for (const [j, widget] of (Array.isArray(s.widgets) ? s.widgets : []).entries()) {
      if (!isObject(widget)) continue;
      const where = `section ${at + 1}, widget ${j + 1}`;
      yield [widget, DEFAULTS.widget, where];
      if (isObject(widget.config)) yield [widget.config, DEFAULTS.config, `${where} config`];
      for (const f of widgetType(widget.type)?.settings || []) {
        const d = f?.itemDefaults;
        if (!d || !Array.isArray(widget[f.key])) continue;
        for (const [i, p] of widget[f.key].entries())
          if (isObject(p)) yield [p, d.values, `${where} ${d.name} ${i + 1}`];
      }
    }
  }
}

const isEmpty = (v) => isObject(v) && !Object.keys(v).length;

function strip(data, found, template = false) {
  if (!template) tidyBackdrop(data, (message) => found('backdrop', message));
  for (const [at, s] of (Array.isArray(data?.sections) ? data.sections : []).entries())
    if (isObject(s)) tidyBackground(s, (message) => found(`section ${at + 1}`, message));
  for (const [obj, defs, where] of places(data, template))
    for (const [k, v] of Object.entries(defs))
      if (obj[k] === v) {
        found(where, `"${k}" is the default (${JSON.stringify(v)}): leave it out`);
        delete obj[k];
      }
}

function tidy(data) {
  if (isEmpty(data.meta)) delete data.meta;
  for (const [widget] of eachWidget(data.sections)) {
    if (!isObject(widget)) continue;
    if (isEmpty(widget.config)) delete widget.config;
    const base = widget.layout?.base;
    if (!isObject(base)) continue;
    const col = Number.isInteger(base.col) ? base.col : 1;
    if (base.col === 1) delete base.col;
    if (base.row === 1) delete base.row;
    if (Number.isInteger(base.span) && col + base.span - 1 === COLS) delete base.span;
    if (isEmpty(base) && Object.keys(widget.layout).length === 1) delete widget.layout;
  }
}

function tidyTheme(data) {
  const copy = structuredClone(data);
  if (isObject(copy.typography))
    for (const [k, s] of Object.entries(copy.typography)) if (isEmpty(s)) delete copy.typography[k];
  for (const k of ['color', 'typography', 'layout']) if (isEmpty(copy[k])) delete copy[k];
  const { version, color, typography, layout, ...rest } = copy;
  return Object.fromEntries(
    Object.entries({ version, color, typography, layout, ...rest }).filter(
      ([, v]) => v !== undefined,
    ),
  );
}

export function omitDefaults(file, data) {
  if (file === THEME && isObject(data)) return tidyTheme(data);
  const template = !!templateIdOf(file);
  if ((!docKindOf(file) && !template) || !isObject(data)) return data;
  const copy = structuredClone(data);
  strip(copy, () => {}, template);
  tidy(copy);
  return copy;
}

export function storedDefaults(file, data) {
  const template = !!templateIdOf(file);
  if ((!docKindOf(file) && !template) || !isObject(data)) return [];
  const out = [];
  strip(structuredClone(data), (where, message) => out.push(`${where}: ${message}`), template);
  return out;
}
