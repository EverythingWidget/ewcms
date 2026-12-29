import { readFormSchema } from './schema.js';
import layoutSchema from './layout.form.schema.json';
import typographySchema from './typography.form.schema.json';
import colorSchema from './color.form.schema.json';
import { THEME } from '../../render/content/files.js';
import { containedOf } from '../../render/layout/contain.js';
import { roleColorsLabel } from '../lib/role-colors.js';
import { DEFAULT_ROLE_COLORS } from '../../render/theme/colors.js';

const LAYOUT = readFormSchema(layoutSchema);
const TYPOGRAPHY = readFormSchema(typographySchema);
const COLOR = readFormSchema(colorSchema);

export function layoutFormSchema(live) {
  if (!live) return LAYOUT;
  const contained = live.get(THEME, '/layout/containedCols');
  return {
    ...LAYOUT,
    fields: LAYOUT.fields.map((f) => {
      if (f.pointer === '/layout/containedCols')
        return { ...f, value: containedOf({ layout: { containedCols: contained } }) };
      return f;
    }),
  };
}

export function colorFormSchema() {
  return {
    ...COLOR,
    fields: COLOR.fields.map((f) =>
      f.pointer === '/roleColorsName'
        ? { ...f, help: 'roleColors', helpVars: { default: roleColorsLabel(DEFAULT_ROLE_COLORS) } }
        : f,
    ),
  };
}

export function typographyFormSchema(live, look) {
  const typeValue = (pointer) => live.get(THEME, pointer);
  return {
    ...TYPOGRAPHY,
    fields: TYPOGRAPHY.fields.map((f) => {
      if (f.info || f.action || f.type === 'heading' || f.type === 'hint') return f;
      if (f.type === 'google-fonts') return { ...f, file: THEME, ptr: f.pointer };
      const next = { ...f, file: THEME, ptr: f.pointer };
      const parts = f.pointer.replace(/^\/typography\//, '').split('/');
      if (parts[0] === 'fonts') {
        const role = parts[1];
        return {
          ...next,
          options: look.fontOptions,
          placeholder: look.rolePlaceholder(role),
          disabled: !look.fontOptions.length,
          reset: look.roleReset(role),
          value: typeValue(f.pointer),
        };
      }
      const [group, key] = parts;
      const fallback = look.fallback(group, key);
      if (key === 'font')
        return {
          ...next,
          options: look.fontOptions,
          placeholder: look.fontPlaceholder(group),
          disabled: !look.fontOptions.length,
          reset: {
            on: !!typeValue(f.pointer),
            label: group === 'buttons' ? 'Use the theme’s' : 'Use the default font for this style',
            title: group === 'buttons' ? 'Use the theme’s' : look.fontPlaceholder(group),
            run: () => look.clear(group, 'font'),
          },
          value: typeValue(f.pointer),
        };
      return {
        ...next,
        placeholder:
          f.type === 'number'
            ? String(fallback ?? '')
            : key === 'case'
              ? fallback ||
                (group === 'nav' || group === 'buttons' || group === 'label' ? 'Uppercase' : 'None')
              : f.placeholder,
        value: f.type === 'seg' ? (typeValue(f.pointer) ?? fallback) : typeValue(f.pointer),
        reset: look.typeReset(group, key, fallback),
      };
    }),
  };
}
