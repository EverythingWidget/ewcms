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

export function idWant(kind, id) {
  const want = `a ${ID_LABEL[kind] || kind} id like "${ID_EXAMPLE[kind] || `${kind}-k3x9`}"`;
  const why = idProblem(id, kind);
  return why ? `${want}: ${why}` : want;
}

export function newId(kind, taken = new Set()) {
  for (;;) {
    const id = `${kind}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
    if (taken.has(id)) continue;
    taken.add(id);
    return id;
  }
}

export function* eachWidget(sections) {
  for (const [at, s] of (Array.isArray(sections) ? sections : []).entries())
    if (Array.isArray(s?.widgets))
      for (const [j, widget] of s.widgets.entries()) yield [widget, s, at, j];
}

export const isOff = (widget, section) =>
  section?.enabled === false || widget?.config?.enabled === false;

export const onWidgetsOf = (page) =>
  [...eachWidget(page?.sections)].filter(([w, s]) => !isOff(w, s)).map(([w]) => w);

export const widgetsOf = (page) =>
  (Array.isArray(page?.sections) ? page.sections : []).flatMap((s) =>
    Array.isArray(s?.widgets) ? s.widgets : [],
  );

export function idsOf(sections) {
  const ids = new Set();
  for (const s of Array.isArray(sections) ? sections : []) {
    if (s?.id) ids.add(s.id);
    for (const widget of Array.isArray(s?.widgets) ? s.widgets : [])
      if (widget?.id) ids.add(widget.id);
  }
  return ids;
}
