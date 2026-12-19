import { gridStyle, itemSection, stackToGrid } from './item-grid.js';
import { newId } from '../../render/layout/ids.js';
import { schemaOf } from '../../render/content/schemas.js';
import { isObject } from '../../render/is.js';
import { presetStyle } from './item-style.js';

export const PRESETS = [
  {
    id: 'preset:card',
    label: 'Card',
    hint: 'Image on top, title and facts',
    roles: ['image', 'title', 'facts'],
    link: true,
    imageFirst: true,
    titleStyle: 'heading',
    columns: '3',
  },
  {
    id: 'preset:plain',
    label: 'Plain',
    hint: 'Image, title, text and a button; no box',
    roles: ['image', 'title', 'body', 'button'],
    link: false,
    imageFirst: true,
    titleStyle: 'subheading',
    columns: '3',
  },
  {
    id: 'preset:panel',
    label: 'Panel',
    hint: 'A big image, title and count over it',
    roles: ['image', 'title', 'count'],
    link: true,
    imageFirst: true,
    titleStyle: 'heading',
    columns: '3',
  },
  {
    id: 'preset:row',
    label: 'Row',
    hint: 'A small image left, text right',
    roles: ['image', 'title', 'facts'],
    link: true,
    imageFirst: true,
    titleStyle: 'heading',
    columns: '1',
  },
  {
    id: 'preset:image',
    label: 'Image',
    hint: 'An image only; no text, no box',
    roles: ['image'],
    link: false,
    imageFirst: true,
    columns: '4',
  },
];
export const PRESET_IDS = PRESETS.map((p) => p.id);

export const presetOf = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0];

export function templatePickerGroups(site = []) {
  const groups = [];
  if (PRESETS.length)
    groups.push({
      group: 'Built-in',
      options: PRESETS.map((p) => ({ value: p.id, label: p.label })),
    });
  if (site.length) groups.push({ group: 'Site templates', rule: true, options: site });
  return groups;
}

export const PROPERTY_ITEM_NAMES = Object.freeze({
  title: 'title',
  image: 'image',
  facts: [],
  count: 'count',
  body: null,
});

export const COUNT_TEXT = 'count';
export const COUNT_PROPERTY = 'images';

const ROLE_TYPES = Object.freeze({
  title: ['text', 'words', 'multiline', 'number'],
  image: ['image'],
  body: ['multiline'],
});

const propsOf = (ctx, source) => (source && schemaOf(ctx, source)?.properties) || [];

export function namesOf(ctx, source, { propertyItems = false } = {}) {
  if (propertyItems) return { ...PROPERTY_ITEM_NAMES };
  const props = propsOf(ctx, source);
  const own = (role) =>
    role === 'title' ? (source && schemaOf(ctx, source)?.title) || 'title' : role;
  const n = Object.fromEntries(
    Object.entries(ROLE_TYPES).map(([role, types]) => {
      const p = props.find((x) => x.key === own(role));
      return [role, p && types.includes(p.type) ? p.key : null];
    }),
  );
  return {
    ...n,
    facts: props.filter((p) => p.list && p.key !== n.title).map((p) => p.key),
    count: props.some((p) => p.key === COUNT_TEXT)
      ? COUNT_TEXT
      : props.some((p) => p.key === COUNT_PROPERTY)
        ? COUNT_PROPERTY
        : null,
    unit: props.some((p) => p.key === 'unit') ? 'unit' : null,
  };
}

const prop = (property) => ({ property });
const line = (style, runs) => ({ style, text: runs });
const textW = (role, ...body) => ({ type: 'text', role, body });

export function factsRuns(facts, isEmpty = () => false, sep = ' · ') {
  const shown = facts.filter((k) => !isEmpty(prop(k)));
  // Nothing shown: every property and no separator, so the hide rule sees an empty line and names them.
  if (!shown.length) return facts.map(prop);
  return shown.flatMap((k, i) => (i ? [{ t: sep }, prop(k)] : [prop(k)]));
}

export function joinedRuns(runs, isEmpty = () => false, join = ' · ') {
  const props = [];
  const runsBeforeProp = [];
  let pending = [];
  for (const r of runs || []) {
    if (r?.property) {
      runsBeforeProp.push(pending);
      props.push(r);
      pending = [];
    } else if (r) pending.push(r);
  }
  const lead = runsBeforeProp[0] || [];
  const tail = pending;
  const shown = props.map((p, i) => [p, i]).filter(([p]) => !isEmpty(p));
  // Nothing shown: the properties alone, so the hide rule sees an empty line.
  if (!shown.length) return props.map((p) => ({ ...p }));
  const sepBefore = (i) => (runsBeforeProp[i]?.length ? runsBeforeProp[i] : [{ t: join }]);
  const blank = (rs) => rs.every((r) => typeof r.t === 'string' && !r.t.trim());
  const out = blank(lead) ? [] : [...lead];
  shown.forEach(([p, i], k) => {
    if (k) out.push(...sepBefore(i));
    out.push(p);
  });
  if (!blank(tail)) out.push(...tail);
  return out;
}

export function presetWidgets(id, ctx, source, { open = 'View', propertyItems = false } = {}) {
  const n = namesOf(ctx, source, { propertyItems });
  const preset = presetOf(id);
  const make = {
    image: () => n.image && { type: 'image', role: 'image', src: [prop(n.image)] },
    title: () => textW('title', line(preset.titleStyle, [prop(n.title)])),
    facts: () =>
      n.facts.length && { ...textW('facts', line('label', factsRuns(n.facts))), facts: n.facts },
    count: () =>
      n.count &&
      textW(
        'count',
        line('label', n.unit ? [prop(n.count), { t: ' ' }, prop(n.unit)] : [prop(n.count)]),
      ),
    body: () => n.body && textW('body', line('paragraph', [prop(n.body)])),
    button: () => ({ type: 'button', role: 'button', label: open, itemLink: true, config: {} }),
  };
  return preset.roles.map((r) => make[r]()).filter(Boolean);
}

export function cloneTemplate(
  ctx,
  source,
  id,
  { propertyItems = false, open = 'View', sep = ' · ', label } = {},
) {
  const own = templateOf(ctx, id);
  if (own) {
    const from = own.preview?.from || source || '';
    const preview = {
      ...(from ? { from } : {}),
      ...(own.preview?.columns ? { columns: own.preview.columns } : {}),
    };
    return {
      version: 1,
      kind: 'template',
      name: label || `${own.name || id} copy`,
      basedOn: id,
      clickable: own.clickable !== false,
      ...(Object.keys(preview).length ? { preview } : {}),
      ...(isObject(own.style) && Object.keys(own.style).length
        ? { style: structuredClone(own.style) }
        : {}),
      sections: [{ ...structuredClone(itemSection(own) || {}), id: newId('sec') }],
    };
  }
  const preset = presetOf(id);
  const taken = new Set();
  const widgets = presetWidgets(preset.id, ctx, source, { open, propertyItems }).map((w) => {
    const { facts, ...rest } = w;
    if (facts)
      return {
        ...rest,
        join: sep,
        body: [{ ...rest.body[0], text: factsRuns(facts, () => false, sep) }],
      };
    return rest;
  });
  return {
    version: 1,
    kind: 'template',
    name: label || `${preset.label} copy`,
    basedOn: preset.id,
    clickable: preset.link,
    ...(source ? { preview: { from: source } } : {}),
    style: gridStyle(presetStyle(preset.id)),
    sections: [
      {
        id: newId('sec', taken),
        widgets: stackToGrid(widgets, presetStyle(preset.id), () => newId('wdg', taken)),
      },
    ],
  };
}

export const templateOf = (ctx, id) =>
  (typeof id === 'string' && id.startsWith('tpl-') && ctx?.templates?.[id]) || null;
