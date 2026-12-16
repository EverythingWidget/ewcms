/**
 * Stable ids of sections ("sec-k3x9") and widgets ("wdg-7qpa"): given once, when a section or
 * widget is made, and kept when it moves or its content changes. The editor finds a section
 * or widget in the preview by its id; later, bindings and animations will point at them too.
 */

/**
 * Is `id` an id of `kind`: a section ('sec'), widget ('wdg'), source item ('itm') or page ('pag');
 * item templates are 'tpl' (src/render/files.js TEMPLATE_ID). Every stored id has a three-letter prefix.
 */
export const isId = (id, kind) => new RegExp(`^${kind}-[a-z0-9]{4,12}$`).test(String(id ?? ''));

const ID_LABEL = {
  sec: 'section',
  wdg: 'widget',
  pag: 'page',
  tpl: 'item template',
  sy: 'synced section',
  mn: 'menu item',
};
const ID_EXAMPLE = { wdg: 'wdg-7qpa' };

/**
 * Why `id` is not an id of `kind` ('' when it is one): missing, the wrong prefix, too short,
 * too long or characters that aren't lowercase letters or digits (#157).
 */
export function idProblem(id, kind) {
  if (isId(id, kind)) return '';
  if (id === undefined || id === null || id === '') return 'it is missing';
  if (typeof id !== 'string') return `it is ${JSON.stringify(id)}, not text`;
  const prefix = `${kind}-`;
  if (!id.startsWith(prefix)) {
    const dash = id.indexOf('-');
    return dash > 0
      ? `it starts with "${id.slice(0, dash + 1)}", not "${prefix}"`
      : `it has no "${prefix}" prefix`;
  }
  const rest = id.slice(prefix.length);
  const why = [];
  if (rest.length < 4) why.push(`it is too short (${rest.length}, needs 4 to 12)`);
  if (rest.length > 12) why.push(`it is too long (${rest.length}, needs 4 to 12)`);
  const bad = [...new Set([...rest].filter((c) => !/[a-z0-9]/.test(c)))];
  if (bad.length)
    why.push(
      `it has ${bad.map((c) => JSON.stringify(c)).join(', ')}: only lowercase letters and digits`,
    );
  return why.join('; ');
}

/**
 * What an id of `kind` must be, with why `id` isn't one: 'a widget id like "wdg-7qpa": it is too
 * short (3, needs 4 to 12)'. The one id message, for pages, sections, widgets and templates.
 */
export function idWant(kind, id) {
  const want = `a ${ID_LABEL[kind] || kind} id like "${ID_EXAMPLE[kind] || `${kind}-k3x9`}"`;
  const why = idProblem(id, kind);
  return why ? `${want}: ${why}` : want;
}

/** A new id of `kind` ('sec', 'wdg', 'itm' or 'pag') not in `taken` (a Set of ids), then added to it. */
export function newId(kind, taken = new Set()) {
  for (;;) {
    const id = `${kind}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
    if (taken.has(id)) continue;
    taken.add(id);
    return id;
  }
}

/**
 * Every widget of `sections` (a page's or the footer's), in order, as [widget, section, at, j]
 * (section `at`, its widget `j`); a section without a widgets list has none.
 */
export function* eachWidget(sections) {
  for (const [at, s] of (Array.isArray(sections) ? sections : []).entries())
    if (Array.isArray(s?.widgets))
      for (const [j, widget] of s.widgets.entries()) yield [widget, s, at, j];
}

/**
 * Is a widget off on the published page: switched off itself (config.enabled false) or in a
 * section that is off (enabled false)? Off counts nowhere in the published output: not
 * rendered, no page title, no [param] pages (src/render/routes.js).
 */
export const isOff = (widget, section) =>
  section?.enabled === false || widget?.config?.enabled === false;

/** A page's widgets that are on (not isOff), in order. */
export const onWidgetsOf = (page) =>
  [...eachWidget(page?.sections)].filter(([w, s]) => !isOff(w, s)).map(([w]) => w);

/** Every widget of a page (its sections' widgets, in order). */
export const widgetsOf = (page) =>
  (Array.isArray(page?.sections) ? page.sections : []).flatMap((s) =>
    Array.isArray(s?.widgets) ? s.widgets : [],
  );

/** Every section and widget id of a page's sections. */
export function idsOf(sections) {
  const ids = new Set();
  for (const s of Array.isArray(sections) ? sections : []) {
    if (s?.id) ids.add(s.id);
    for (const widget of Array.isArray(s?.widgets) ? s.widgets : [])
      if (widget?.id) ids.add(widget.id);
  }
  return ids;
}
