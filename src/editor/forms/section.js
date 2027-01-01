import { readFormSchema } from './schema.js';
import sectionSchema from './section.form.schema.json';
import { THEME } from '../../render/content/files.js';
import { siteRoleColorsOf } from '../../render/theme/colors.js';
import { backgroundFields, SHADE_RANGE, TILE_RANGE } from '../lib/section-style.js';
import { setPhoneDividerHeight, setPhoneHeight } from '../overlay/layout-ops.js';
import {
  heightOf,
  MAX_MIN_ROWS,
  phoneHeightOf,
  phoneMinRowsOf,
  rowsOf,
  spaceBelowOf,
  spaceBelowPhoneOf,
  anchorOf,
  nameProblems,
} from '../../render/layout/index.js';
import { PLACES } from '../../render/layout/place.js';
import { dividerHeightPhoneOf, dividerOf } from '../../render/layout/divider.js';
import { shownSection } from '../lib/item-section.js';

const SECTION = readFormSchema(sectionSchema);

function sectionNameHint(live, file, at) {
  const sections = live.current(file)?.sections || [];
  const problems = nameProblems(sections);
  const anchors = sections.map((s) => anchorOf(s.name));
  if (problems[at]) return `⚠ ${problems[at]}`;
  const a = anchors[at];
  const twin = a ? anchors.findIndex((b, i) => i !== at && b === a) : -1;
  if (twin >= 0) return `⚠ #${a} is also section ${twin + 1}'s anchor`;
  return a ? `#${a}` : 'Optional: a #link to this section';
}

export function sectionFormSchema(live, { file, at, id, title, phone = false, secRows = null }) {
  const sections = live.current(file)?.sections || [];
  const section = shownSection(live.store, file, at) || sections[at] || {};
  const bg = backgroundFields(section);
  const divider = dividerOf(section);
  const site = siteRoleColorsOf(live.current(THEME));
  const base = `/sections/${at}`;
  const currentHeight = phone ? phoneHeightOf(section) : heightOf(section);
  const tabs = SECTION.tabs.map((t) => {
    if (t.id === 'layout') {
      const fields = t.fields
        .filter((f) => f.pointer !== '/rows/min' || currentHeight === 'custom')
        .map((f) => {
          if (f.pointer === '/name')
            return {
              ...f,
              file,
              ptr: base + f.pointer,
              hint: sectionNameHint(live, file, at),
              value: section.name || '',
            };
          if (f.pointer === '/height') {
            const pointer = phone ? '/phone/height' : '/height';
            return {
              ...f,
              pointer,
              file,
              ptr: base + pointer,
              label: phone
                ? section.phone?.height
                  ? 'Phone height'
                  : 'Phone height (desktop)'
                : f.label,
              labelId: `${id}-${phone ? 'phoneHeight' : 'height'}`,
              value: currentHeight,
              ...(phone
                ? {
                    reset: {
                      on: !!section.phone?.height,
                      run: () => setPhoneHeight(live.store, file, at, undefined),
                      title: 'Reset phone height (follow the desktop)',
                      label: 'Reset phone height',
                    },
                  }
                : {}),
            };
          }
          if (f.pointer === '/spaceBelow')
            return {
              ...f,
              file,
              ptr: base + (phone ? '/phone/spaceBelow' : '/spaceBelow'),
              pointer: phone ? '/phone/spaceBelow' : '/spaceBelow',
              label: phone ? 'Phone space below' : f.label,
              value: phone ? spaceBelowPhoneOf(section) : spaceBelowOf(section),
              ...(phone
                ? {
                    reset: {
                      on: section.phone?.spaceBelow !== undefined,
                      run: () => {
                        const next = { ...(section.phone || {}) };
                        delete next.spaceBelow;
                        live.store.set(
                          file,
                          `${base}/phone`,
                          Object.keys(next).length ? next : undefined,
                          { source: 'panel' },
                        );
                      },
                      title: 'Reset phone space below (follow the desktop)',
                      label: 'Reset phone space below',
                    },
                  }
                : {}),
            };
          if (f.pointer === '/flow')
            return {
              ...f,
              file,
              ptr: base + f.pointer,
              value: section.flow === 'stacked' ? 'stacked' : 'free',
            };
          if (f.pointer === '/width')
            return {
              ...f,
              file,
              ptr: base + f.pointer,
              labelId: `${id}-width`,
              value: section.width === 'full' ? 'full' : 'contained',
            };
          if (f.pointer === '/rows/min') {
            const pointer = phone ? '/phone/rows/min' : '/rows/min';
            return {
              ...f,
              pointer,
              file,
              ptr: base + pointer,
              label: phone ? 'Phone rows' : f.label,
              max: MAX_MIN_ROWS,
              value:
                secRows?.id === section.id
                  ? secRows.rows
                  : phone
                    ? phoneMinRowsOf(section)
                    : (section.rows?.min ?? rowsOf(section)),
              hint: phone
                ? 'Phone only; unset: half the desktop rows'
                : 'Rows below the last widget are space (phones: their own, or half)',
            };
          }
          return { ...f, file, ptr: base + f.pointer };
        });
      return { ...t, fields };
    }
    if (t.id === 'style') {
      const fields = t.fields
        .filter((f) => {
          if (f.pointer === '/roleColorsName' || f.pointer === '/background/image') return true;
          if (!bg.showFields) return false;
          if (f.pointer === '/background/tile') return bg.showTile;
          return true;
        })
        .map((f) => {
          const ptr = base + f.pointer;
          if (f.type === 'role-colors') return { ...f, file, ptr, fallback: site };
          if (f.pointer === '/background/image')
            return {
              ...f,
              file,
              ptr,
              value: bg.image,
              hint: bg.image ? '' : "Without one, the role colors' Background shows",
            };
          if (f.pointer === '/background/size') return { ...f, file, ptr, value: bg.size };
          if (f.pointer === '/background/tile')
            return { ...f, file, ptr, value: bg.tile, ...TILE_RANGE };
          if (f.pointer === '/background/shade')
            return { ...f, file, ptr, value: bg.shade, ...SHADE_RANGE };
          if (f.pointer === '/background/place')
            return { ...f, file, ptr, value: bg.place, options: PLACES };
          return { ...f, file, ptr };
        });
      return { ...t, fields };
    }
    const fields = t.fields
      .filter((f) => {
        if (f.pointer === '/divider/shape' && f.type === 'divider-shape') return true;
        if (!divider) return false;
        if (f.pointer === '/divider/repeats') return divider.shape !== 'corners';
        return true;
      })
      .map((f) => {
        const ptr = base + f.pointer;
        if (f.type === 'divider-shape')
          return {
            ...f,
            file,
            ptr,
            edit: file + '#' + base + '/divider',
            value: divider ? divider.shape : false,
          };
        if (f.pointer === '/divider/height') {
          if (!phone) return { ...f, file, ptr, value: divider.height };
          const pointer = '/phone/divider/height';
          return {
            ...f,
            pointer,
            file,
            ptr: base + pointer,
            label: 'Phone height (rows)',
            value: dividerHeightPhoneOf(section),
            reset: {
              on: section.phone?.divider?.height !== undefined,
              run: () => setPhoneDividerHeight(live.store, file, at, undefined),
              title: 'Reset phone divider height (follow the desktop)',
              label: 'Reset phone divider height',
            },
          };
        }
        if (f.pointer === '/divider/repeats') return { ...f, file, ptr, value: divider.repeats };
        return { ...f, file, ptr };
      });
    return { ...t, fields };
  });
  return {
    ...SECTION,
    id,
    title,
    save: file + '#' + base,
    element: id,
    tabs,
  };
}

