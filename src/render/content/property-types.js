export const PROPERTY_TYPES = Object.freeze({
  text: {
    source: true,
    setting: true,
    value: 'string',
    control: 'text',
    format: true,
    match: true,
    pickable: true,
    label: 'Text',
    fits: ['text', 'choice', 'number', 'date', 'link'],
    blank: '',
  },
  words: {
    setting: true,
    value: 'string',
    control: 'words',
    format: true,
    fits: ['text', 'choice'],
  },
  multiline: {
    source: true,
    setting: true,
    value: 'string',
    control: 'multiline',
    label: 'Multiline',
    format: true,
    fits: ['multiline', 'text', 'choice', 'number', 'date'],
    blank: '',
  },
  rich: {
    source: true,
    value: 'rich',
    control: 'rich',
    label: 'Rich text',
    fits: ['rich', 'multiline', 'text'],
    blank: [],
  },
  section: {
    source: true,
    value: 'section',
    control: 'section',
    label: 'Section',
    blank: null,
  },
  number: {
    source: true,
    setting: true,
    value: 'number',
    control: 'number',
    pickable: true,
    label: 'Number',
    match: true,
    fits: ['number'],
    blank: 0,
  },
  image: {
    source: true,
    setting: true,
    value: 'string',
    control: 'image',
    label: 'Image',
    fits: ['image'],
    blank: '',
  },
  images: {
    source: true,
    value: 'list',
    control: 'image',
    fits: ['images'],
    blank: [],
    label: 'Images',
  },
  link: {
    source: true,
    value: 'link',
    control: 'link',
    label: 'Link',
    format: true,
    fits: ['link'],
    blank: '',
  },
  choice: {
    source: true,
    value: 'string',
    control: 'select',
    match: true,
    blank: '',
    pickable: true,
  },
  boolean: {
    source: true,
    value: 'boolean',
    control: 'boolean',
    blank: false,
    pickable: true,
    label: 'Yes / no',
  },
  date: {
    source: true,
    value: 'string',
    control: 'date',
    match: true,
    blank: '',
    pickable: true,
    label: 'Date',
  },
});

const names = (fact) => Object.keys(PROPERTY_TYPES).filter((n) => PROPERTY_TYPES[n][fact]);

export const SOURCE_PROPERTY_TYPES = names('source');
export const SETTING_TYPES = names('setting');
export const FORMAT_TYPES = names('format');
export const TEXT_TYPES = ['text', 'words', 'multiline'];
export const MATCH_TYPES = names('match');
export const PROPERTY_FITS = Object.fromEntries(
  Object.entries(PROPERTY_TYPES)
    .filter(([, t]) => t.fits)
    .map(([n, t]) => [n, t.fits]),
);

export const FORM_FIELD_TYPES = Object.freeze([
  ...Object.keys(PROPERTY_TYPES),
  'select',
  'seg',
  'spot',
  'slider',
  'source',
  'match',
  'placement',
  'role-colors',
  'list',
  'slug',
  'aspect',
  'grid-position',
  'divider-shape',
  'ease',
  'code',
  'social-links',
  'google-fonts',
  'languages',
  'palette',
  'color-element',
  'timeline',
  'page-slug',
  'source-item',
  'form',
  'custom-code',
]);

const FORM_TYPE_FLAGS = Object.freeze({
  boolean: Object.freeze({ structure: true, textKey: false }),
  select: Object.freeze({ structure: true, textKey: false }),
  seg: Object.freeze({ structure: true, textKey: false }),
  spot: Object.freeze({ structure: true, textKey: false }),
  image: Object.freeze({ structure: true, textKey: false }),
  placement: Object.freeze({ structure: true, textKey: true }),
  'role-colors': Object.freeze({ structure: true, textKey: true }),
  link: Object.freeze({ structure: true, textKey: true }),
});

export const formTypeFlags = (type) =>
  FORM_TYPE_FLAGS[type] || Object.freeze({ structure: false, textKey: true });

export const storedAs = (type) => PROPERTY_TYPES[type]?.value ?? 'string';

export const controlOf = (type) => PROPERTY_TYPES[type]?.control ?? 'text';

export const blankOf = (type) => {
  const b = PROPERTY_TYPES[type]?.blank;
  if (Array.isArray(b)) return [];
  return b ?? '';
};

export function parseInput(control, raw) {
  if (control === 'number') {
    const n = Number(raw);
    return raw.trim() !== '' && Number.isFinite(n) ? n : undefined;
  }
  if (control === 'words') return raw.replace(/\s+/g, ' ').trim() || undefined;
  if (control === 'text') return raw.replace(/\s*\n\s*/g, ' ');
  return raw;
}
