import { HEADER, LANG_HEADER, THEME } from '../../../render/content/files.js';
import { newId } from '../../../render/layout/ids.js';
import { menuIds } from '../../lib/pages.js';
import { MAX_HEADER_ROWS } from '../../../render/shell/header-rows.js';
import { omit, menuList, menuAt, changeMenu } from './shared.js';

export function writeHeaderRows(live, f, value) {
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  if (value !== undefined && !Number.isFinite(value)) return;
  const n =
    value === undefined ? undefined : Math.min(MAX_HEADER_ROWS, Math.max(1, Math.round(value)));
  live.store.batch(
    () => {
      live.store.set(THEME, `/header/${key}`, n, {
        key: `text:${THEME}#/header/${key}`,
        source: 'panel',
      });
      if (live.get(HEADER, `/${key}`) !== undefined)
        live.store.set(HEADER, `/${key}`, undefined, { source: 'panel' });
    },
    { source: 'panel' },
  );
}

export function writePhoneToggle(live, f, value) {
  const key = String(f.pointer || '')
    .split('/')
    .pop();
  const next = { ...(live.get(HEADER, '/phoneToggle') || {}), [key]: value };
  live.store.set(HEADER, '/phoneToggle', next, { source: 'panel' });
}

export function writeCtaLink(live, f, value) {
  const next = { ...(live.get(HEADER, '/cta') || {}) };
  delete next.page;
  delete next.item;
  delete next.href;
  if (value) Object.assign(next, value);
  live.store.set(HEADER, '/cta', next, { source: 'panel' });
}

export function writeMenuLabel(live, f, value, ctx) {
  const path = ctx.path || [];
  let entry = menuAt(menuList(live), path);
  if (!entry) return;
  const taken = () => menuIds({ menu: menuList(live) });
  if (!entry.id) {
    const id = newId('mn', taken());
    changeMenu(live, (list) => {
      menuAt(list, path).id = id;
    });
    entry = { ...entry, id };
  }
  const all = f.pointer === '/all';
  const ptr = `/labels/${entry.id}${all ? '.all' : ''}`;
  live.store.set(LANG_HEADER, ptr, value || undefined, {
    key: `text:${LANG_HEADER}#${ptr}`,
    source: 'panel',
    keep: 1,
  });
}

export function writeMenuLink(live, f, value, ctx) {
  const path = ctx.path || [];
  changeMenu(live, (list) => {
    const item = menuAt(list, path);
    if (!item) return;
    delete item.page;
    delete item.item;
    delete item.href;
    if (value) Object.assign(item, value);
    else delete item.newTab;
  });
}

export function writeMenuItems(live, f, value, ctx) {
  const path = ctx.path || [];
  changeMenu(live, (list) => {
    const item = menuAt(list, path);
    if (!item) return;
    if (value) item.items = value;
    else delete item.items;
  });
}

export function writeHeaderLook(live, f, value) {
  const key = String(f.pointer || f.ptr)
    .split('/')
    .pop();
  const next = omit(value, f.unset);
  live.store.batch(
    () => {
      live.store.set(THEME, `/header/${key}`, next, { source: 'panel' });
      if (live.get(HEADER, `/${key}`) !== undefined)
        live.store.set(HEADER, `/${key}`, undefined, { source: 'panel' });
    },
    { source: 'panel' },
  );
}
