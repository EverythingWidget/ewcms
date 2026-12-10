// Theme › Color (step 5): the card's data and the theme.json edits its picks make
// (src/editor/lib/role-colors.js), through the editor's store (one undo step per pick).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import {
  buttonModeValue,
  customCount,
  defaultPaletteOf,
  followsOf,
  isCustomSlot,
  paletteEdit,
  previewOf,
  roleEdit,
  roleRow,
  rolePointer,
  siteRoleColorsEdit,
  swatchOf,
  TEXT_STYLE_ROWS,
} from '../src/editor/lib/role-colors.js';
import { DEFAULT_PALETTE, ROLES, TEXT_STYLE_PARENT, roleColorsCss } from '../src/render/colors.js';

const THEME = 'theme.json';
const storeWith = (theme) => {
  const s = createStore();
  s.load({ [THEME]: theme });
  return s;
};
const apply = (s, edit, key) => s.set(THEME, edit.ptr, edit.value, { key, source: 'panel' });

test('palette: the slots show theme.json\'s, else the engine\'s (color.brand as slot 4); back to the default leaves it out', () => {
  assert.deepEqual(defaultPaletteOf({}), DEFAULT_PALETTE);
  assert.equal(defaultPaletteOf({ color: { brand: '#cc2020' } })[3], '#cc2020');
  assert.equal(isCustomSlot({}, 0), false);
  // one slot: the whole palette is stored (theme.json's palette is all 5)
  const p = paletteEdit({}, 4, '#FFF');
  assert.deepEqual(p, [...DEFAULT_PALETTE.slice(0, 4), '#ffffff']);
  assert.equal(isCustomSlot({ palette: p }, 4), true);
  assert.equal(isCustomSlot({ palette: p }, 0), false);
  // back to the default: left out
  assert.equal(paletteEdit({ palette: p }, 4, undefined), undefined);
  assert.equal(paletteEdit({ palette: p }, 4, DEFAULT_PALETTE[4]), undefined);
  assert.equal(paletteEdit({}, 4, 'blue'), null);
  assert.equal(paletteEdit({}, 5, '#fff'), null);
  // through the store: one undo step, and the CSS follows (the palette on :root:root is theme-vars')
  const s = storeWith({ version: 1 });
  apply(s, { ptr: '/palette', value: p }, 'palette');
  assert.deepEqual(s.get(THEME, '/palette'), p);
  s.undo();
  assert.equal(s.get(THEME, '/palette'), undefined);
});

test('roles: a row shows what applies; custom is a base role not the engine\'s default', () => {
  const row = roleRow({}, { roleColors: 'dark', key: 'text' });
  assert.deepEqual(
    { label: row.label, own: row.own, shown: row.shown, custom: row.custom, transparent: row.transparent },
    { label: 'Text', own: undefined, shown: 5, custom: false, transparent: false },
  );
  assert.equal(roleRow({}, { roleColors: 'dark', key: 'background' }).transparent, true);
  // the default's value stored is not custom; another is
  assert.equal(roleRow({ roleColors: { dark: { text: 5 } } }, { roleColors: 'dark', key: 'text' }).custom, false);
  assert.equal(roleRow({ roleColors: { dark: { text: '#ABC' } } }, { roleColors: 'dark', key: 'text' }).shown, '#abc');
  assert.equal(roleRow({ roleColors: { dark: { text: 3 } } }, { roleColors: 'dark', key: 'text' }).custom, true);
  // labels come from ROLES
  for (const r of ROLES) assert.equal(roleRow({}, { roleColors: 'light', key: r.key }).label, r.label);
});

test('roles: a pick stores only what differs; None only on fills; one undo step each', () => {
  const s = storeWith({ version: 1 });
  const theme = () => s.get(THEME, '');
  apply(s, roleEdit(theme(), { roleColors: 'dark', key: 'link' }, 2), 'a');
  assert.deepEqual(s.get(THEME, '/roleColors'), { dark: { link: 2 } });
  apply(s, roleEdit(theme(), { roleColors: 'dark', key: 'line' }, 'transparent'), 'b');
  assert.equal(s.get(THEME, '/roleColors/dark/line'), 'transparent');
  assert.equal(roleEdit(theme(), { roleColors: 'dark', key: 'text' }, 'transparent'), null);
  assert.equal(roleEdit(theme(), { roleColors: 'dark', key: 'line' }, 'none'), null); // renamed
  assert.equal(roleEdit(theme(), { roleColors: 'dark', key: 'text' }, 'glass'), null);
  assert.equal(roleEdit(theme(), { roleColors: 'dark', key: 'text' }, 9), null);
  assert.equal(roleEdit(theme(), { roleColors: 'nope', key: 'text' }, 1), null);
  // a custom hex, lowercase long form
  apply(s, roleEdit(theme(), { roleColors: 'dark', key: 'accent' }, '#C9A27A'), 'c');
  assert.equal(s.get(THEME, '/roleColors/dark/accent'), '#c9a27a');
  // back to the default: left out, the empty theme and roleColors too
  s.undo();
  s.undo();
  apply(s, roleEdit(theme(), { roleColors: 'dark', key: 'link' }, 4), 'd'); // dark's default Link: 4
  assert.equal(s.get(THEME, '/roleColors'), undefined);
  s.undo();
  assert.deepEqual(s.get(THEME, '/roleColors'), { dark: { link: 2 } });
});

test('Button: Glass / Color / None; Color keeps a colour, else starts from Accent', () => {
  const spec = { roleColors: 'dark', key: 'button' };
  assert.equal(roleRow({}, spec).mode, 'glass');
  assert.equal(buttonModeValue({}, spec, 'color'), 4); // dark's Accent
  assert.equal(buttonModeValue({ roleColors: { dark: { button: '#123456' } } }, spec, 'color'), '#123456');
  assert.equal(buttonModeValue({}, spec, 'transparent'), 'transparent');
  assert.equal(roleRow({ roleColors: { dark: { button: 2 } } }, spec).mode, 'color');
  assert.equal(roleRow({ roleColors: { dark: { button: 'transparent' } } }, spec).mode, 'transparent');
  // glass is the default: picking it again leaves the key out
  assert.deepEqual(roleEdit({ roleColors: { dark: { button: 2 } } }, spec, 'glass'), { ptr: '/roleColors/dark/button', value: undefined });
  assert.equal(roleRow({}, spec).custom, false);
  assert.equal(roleRow({ roleColors: { dark: { button: 'transparent' } } }, spec).custom, true);
});

test('sub-roles: empty follows the parent and says so; set, it is custom; cleared, it follows again', () => {
  // every text style follows Text (Heading is a text style, not a role)
  // one flat list of rows, the picker's order, all 7 (no group under Heading or Text)
  assert.deepEqual(TEXT_STYLE_ROWS, ['title', 'heading', 'subheading', 'statement', 'paragraph', 'label', 'small']);
  assert.deepEqual([...TEXT_STYLE_ROWS].sort(), Object.keys(TEXT_STYLE_PARENT).sort());
  const title = { roleColors: 'light', textStyle: 'title' };
  assert.equal(followsOf(title), 'Text');
  assert.equal(followsOf({ roleColors: 'light', textStyle: 'label' }), 'Text');
  assert.equal(followsOf({ roleColors: 'light', key: 'background', template: 'preset:card' }), "the section’s Background");
  assert.equal(followsOf({ roleColors: 'light', textStyle: 'small', template: 'preset:card' }), "the template’s Text");
  const t = { roleColors: { light: { text: 3 } } };
  assert.deepEqual([roleRow(t, title).own, roleRow(t, title).shown, roleRow(t, title).custom], [undefined, 3, false]);
  assert.equal(rolePointer(title), '/roleColors/light/textStyles/title');
  const s = storeWith({ version: 1 });
  apply(s, roleEdit({}, title, 2), 'a');
  assert.deepEqual(s.get(THEME, '/roleColors'), { light: { textStyles: { title: 2 } } });
  assert.equal(roleRow(s.get(THEME, ''), title).custom, true);
  apply(s, roleEdit(s.get(THEME, ''), title, undefined), 'b');
  assert.equal(s.get(THEME, '/roleColors'), undefined);
  // a template's: its roles follow the section's, its text styles its own Text
  const card = { roleColors: 'dark', key: 'background', template: 'preset:card' };
  assert.equal(rolePointer(card), '/roleColors/dark/templates/preset:card/background');
  assert.equal(roleRow({}, card).shown, 2);
  const tt = { roleColors: { dark: { templates: { 'preset:card': { text: 1 } } } } };
  const cardTitle = { roleColors: 'dark', textStyle: 'title', template: 'preset:card' };
  assert.equal(roleRow(tt, cardTitle).shown, 1);
  assert.equal(roleRow(tt, cardTitle).follows, "the template’s Text");
  // its Text wins over the section’s Title, as colors.js writes it; without one, the section's Title
  const both = { roleColors: { dark: { textStyles: { title: 3 }, templates: { 'preset:card': { text: 1 } } } } };
  assert.equal(roleRow(both, cardTitle).shown, 1);
  const sectionOnly = { roleColors: { dark: { textStyles: { title: 3 } } } };
  assert.equal(roleRow(sectionOnly, cardTitle).shown, 3);
  assert.equal(roleRow(sectionOnly, cardTitle).follows, "the section’s Title");
  assert.equal(roleRow({}, cardTitle).follows, "the section’s Text");
  assert.equal(roleEdit({}, { roleColors: 'dark', key: 'header', template: 'preset:card' }, 1), null); // not a template role
  // a template's value equal to the section's is still its own (it is its own thing)
  assert.deepEqual(roleEdit({}, card, 2), { ptr: card && rolePointer(card), value: 2 });
  // what it writes is what colors.js reads
  assert.match(roleColorsCss({ roleColors: { dark: { templates: { 'preset:card': { background: 2 } } } } }), /\.rc-dark \.tpl-preset-card \{ --color-background: var\(--palette-2\)/);
});

test('chips, dots and counts; the site role colors', () => {
  assert.equal(swatchOf({}, 1), DEFAULT_PALETTE[0]);
  assert.equal(swatchOf({}, '#abc'), '#aabbcc');
  assert.equal(swatchOf({}, 'transparent'), '');
  assert.equal(swatchOf({}, 'glass'), '');
  assert.deepEqual(previewOf({}, 'lightest'), { background: DEFAULT_PALETTE[4], text: DEFAULT_PALETTE[0], title: DEFAULT_PALETTE[0], accent: DEFAULT_PALETTE[2] });
  // the chip's Aa is the Title text style (it follows Text)
  assert.equal(previewOf({ roleColors: { lightest: { textStyles: { title: 4 } } } }, 'lightest').title, DEFAULT_PALETTE[3]);
  assert.equal(customCount({}, 'dark'), 0);
  assert.equal(customCount({ roleColors: { dark: { text: 5, link: 1, textStyles: { title: 2 }, templates: { 'preset:card': { background: 3, textStyles: { small: 1 } } } } } }, 'dark'), 4);
  assert.equal(siteRoleColorsEdit('light'), 'light');
  assert.equal(siteRoleColorsEdit('darkest'), undefined);
  assert.equal(siteRoleColorsEdit('nope'), undefined);
});
