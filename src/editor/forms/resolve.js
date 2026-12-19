import { widgetFormSchema, sourceItemFormSchema } from './schema.js';
import { schemaFile } from '../../render/content/files.js';
import { schemaOf } from '../../render/content/schemas.js';
import { WIDGET_TABS, GAP_TAB } from './widget-tabs.js';
import { SECTION_TABS } from '../lib/section-style.js';
import siteSettings from './site-settings.form.schema.json';
import color from './color.form.schema.json';
import typography from './typography.form.schema.json';
import layout from './layout.form.schema.json';
import sourceProperties from './source-properties.form.schema.json';
import animation from './animation.form.schema.json';

const NAMED = {
  ...Object.fromEntries(
    [color, typography, layout].map((s) => [
      s.id,
      { title: s.title, save: s.save, surface: s.surface },
    ]),
  ),
  'site-settings': {
    title: siteSettings.title,
    save: siteSettings.save,
    surface: siteSettings.surface,
    tabs: siteSettings.tabs.map((t) => [t.id, t.label]),
  },
  animations: { title: 'Animations', save: 'animations.json' },
  header: {
    title: 'Header',
    save: 'header.json',
    surface: 'inline',
    tabs: [
      ['menu', 'Menu'],
      ['elements', 'Elements'],
      ['style', 'Style'],
    ],
  },
  'add-page': { title: 'Add page', surface: 'dialog' },
  publish: { title: 'Publish', surface: 'dialog' },
  about: { title: 'About', surface: 'dialog' },
};

const PREFIX = /^(wdg|sec|pag|mn|tpl|sy)-[a-z0-9]+$/;

const MEDIA = 'media';
const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function languageOfPath(pathname = '/', languages = []) {
  const [first] = String(pathname).split('/').filter(Boolean);
  const [, ...others] = languages;
  return first && others.includes(first) ? first : languages[0] || '';
}

const schema = (id, title, extra = {}) => ({ id, title, fields: [], tabs: [], ...extra });

function refPart(item, index) {
  const id = item?.id;
  return typeof id === 'string' && (id.startsWith('sec-') || id.startsWith('wdg-')) ? id : index;
}

function* objects(value, parts = []) {
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) yield* objects(v, [...parts, refPart(v, i)]);
  } else if (value && typeof value === 'object') {
    if (typeof value.id === 'string') yield { value, parts };
    for (const [k, v] of Object.entries(value))
      if (v && typeof v === 'object') yield* objects(v, [...parts, k]);
  }
}

function findId(files, id) {
  for (const [file, data] of Object.entries(files || {})) {
    if (file.startsWith('sources/')) continue;
    for (const found of objects(data)) if (found.value.id === id) return { file, ...found };
  }
  return null;
}

const itemsOf = (data) =>
  Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
const itemId = (it, i) => it?.id || String(i + 1);

function tabAndField(rest, tabs, fallback) {
  const ids = tabs.map(([id]) => id);
  if (rest.length && ids.includes(rest[0]))
    return { tab: rest[0], field: rest[1] ?? '', extra: rest.slice(2) };
  return { tab: fallback, field: rest[0] ?? '', extra: rest.slice(1) };
}

function withTab(s, tab, field) {
  return { ...s, ...(tab ? { tab } : {}), ...(field ? { field } : {}) };
}

export function resolveForm(value, opts = {}) {
  if (typeof value !== 'string' || !value) return null;
  const languages = opts.languages || [];
  const lang = languageOfPath(opts.path, languages);
  const files =
    (opts.contents && (opts.contents[lang] || opts.contents[languages[0]])) || opts.content || {};
  let raw = value.replace(/^\?/, '');
  if (opts.param === 'dialog') raw = oldDialog(raw, files, opts.path, languages);
  if (!raw) return null;

  // media: the key is everything after "media/"
  if (raw === 'media') return { at: 'media' };
  if (raw.startsWith(MEDIA + '/')) {
    const key = decode(raw.slice(MEDIA.length + 1));
    const images = files['images.json']?.images;
    if (!key || (images && !(key in images))) return null;
    return {
      ...schema('media', 'Media image', { save: 'images.json' }),
      form: 'media',
      target: { kind: 'media', key },
    };
  }

  const parts = raw.split('/');
  const head = decode(parts[0]);

  // sources: source/<source>/items/<item>[/<field>]; old links source/<source>/<item>[/<field>]
  // and the old plural "sources/" still resolve (read-only), so existing links don't break
  if (head === 'source' || head === 'sources') {
    const decoded = parts.map(decode);
    const [, source = ''] = decoded;
    const canonical = decoded[2] === 'items' && decoded.length >= 4;
    const [, , item = '', field = '', ...more] = canonical
      ? [decoded[0], decoded[1], decoded[3], decoded[4], ...decoded.slice(5)]
      : decoded;
    if (!source || !item || more.length) return null;
    const file = 'sources/' + source + '.json';
    if (!canonical && item === 'properties' && !field) {
      if (!(file in files)) return null;
      return {
        ...schema(sourceProperties.id, sourceProperties.title, {
          save: schemaFile(source),
          surface: sourceProperties.surface,
        }),
        form: 'source-properties',
        target: { kind: 'source-properties', file, source },
      };
    }
    const list = itemsOf(files[file]);
    const index = list.findIndex((it, i) => itemId(it, i) === item);
    if (index < 0) return null;
    return withTab(
      {
        ...sourceItemFormSchema(
          file,
          list[index],
          index,
          schemaOf(
            { sources: { [source]: list }, schemas: { [source]: files[schemaFile(source)] } },
            source,
          ),
        ),
        form: 'source',
        target: { kind: 'source-item', file, source, item, index },
      },
      '',
      field,
    );
  }
  if (head === animation.id) {
    const [, name = '', ...more] = parts.map(decode);
    const library = files[animation.save]?.animations;
    if (!name || more.length || (library && !Object.hasOwn(library, name))) return null;
    return {
      ...schema(animation.id, animation.title, {
        save: animation.save,
        surface: animation.surface,
      }),
      form: animation.id,
      target: { kind: 'animation', name },
    };
  }
  if (parts.length > 3) return null;
  const rest = parts.slice(1).map(decode);

  if (Object.hasOwn(NAMED, head)) {
    const n = NAMED[head];
    if (!n.tabs) {
      if (rest.length > 1) return null;
      return withTab(
        { ...schema(head, n.title, pick(n)), form: head, target: { kind: 'named', name: head } },
        '',
        rest[0],
      );
    }
    const { tab, field, extra } = tabAndField(rest, n.tabs, n.tabs[0][0]);
    if (extra.length) return null;
    return withTab(
      {
        ...schema(head, n.title, {
          ...pick(n),
          tabs: n.tabs.map(([id, label]) => ({ id, label, fields: [] })),
        }),
        form: head,
        target: { kind: 'named', name: head },
      },
      tab,
      field,
    );
  }

  if (!PREFIX.test(head)) return null;
  const kind = head.slice(0, head.indexOf('-'));
  let hit = findId(files, head);
  if (!hit && (kind === 'tpl' || kind === 'sy')) {
    const f = (kind === 'tpl' ? 'templates/' : 'synced/') + head + '.json';
    if (f in files) hit = { file: f, value: files[f], parts: [] };
  }
  if (!hit && kind !== 'pag') return null;
  if (kind === 'pag' && !hit && !('pages/' + head + '.json' in files)) return null;
  const file = hit?.file ?? 'pages/' + head + '.json';

  if (kind === 'pag') {
    if (!rest.length) {
      return {
        ...schema(head, 'Page settings', { save: file, surface: 'dialog' }),
        form: head,
        target: { kind: 'page-settings', id: head, file },
      };
    }
    if (rest.length === 1 && (rest[0] === 'style' || rest[0] === 'motion')) {
      return {
        ...schema(head + '/' + rest[0], rest[0] === 'style' ? 'Page style' : 'Page motion', {
          save: file,
          surface: 'inline',
        }),
        form: head + '/' + rest[0],
        target: { kind: 'page-' + rest[0], id: head, file },
      };
    }
    if (rest.length === 1) {
      return withTab(
        {
          ...schema(head, 'Page settings', { save: file, surface: 'dialog' }),
          form: head,
          target: { kind: 'page-settings', id: head, file },
        },
        '',
        rest[0],
      );
    }
    return null;
  }

  if (kind === 'wdg') {
    const base = hit.parts;
    const s = widgetFormSchema(hit.value, base, file);
    const { tab, field, extra } = tabAndField(rest, [...WIDGET_TABS, GAP_TAB], 'content');
    if (extra.length) return null;
    return withTab(
      { ...s, form: head, target: { kind: 'widget', id: head, file, base } },
      tab,
      field,
    );
  }

  if (kind === 'sec') {
    const { tab, field, extra } = tabAndField(rest, SECTION_TABS, 'layout');
    if (extra.length) return null;
    return withTab(
      {
        ...schema(head, 'Section', {
          save: file + '#/' + hit.parts.join('/'),
          surface: 'popup',
          tabs: SECTION_TABS.map(([id, label]) => ({ id, label, fields: [] })),
        }),
        form: head,
        target: { kind: 'section', id: head, file, base: hit.parts },
      },
      tab,
      field,
    );
  }

  if (rest.length > 1) return null;
  const named = {
    mn: ['menu-item', 'Menu item', 'popup'],
    tpl: ['template', 'Template settings', 'dialog'],
    sy: ['synced', 'Synced section settings', 'dialog'],
  }[kind];
  return withTab(
    {
      ...schema(head, named[1], { save: file, surface: named[2] }),
      form: head,
      target: { kind: named[0], id: head, file, base: hit.parts },
    },
    '',
    rest[0],
  );
}

function hasField(form, raw) {
  if (!form.field) return true;
  const tabs = form.tabs || [];
  const tab = tabs.find((t) => t.id === form.tab);
  const fields = tab ? tab.fields || [] : form.fields || [];
  const known = fields.some(
    (f) =>
      f?.key === form.field ||
      f?.id === form.field ||
      (Array.isArray(f?.keys) && f.keys.includes(form.field)) ||
      String(f?.pointer || '')
        .split('/')
        .pop() === form.field,
  );
  if (known) return true;
  const explicitTab = tabs.length > 0 && raw.split('/').length > 2;
  return !fields.length && (!tabs.length || explicitTab);
}

export function resolveFormFallback(value, opts = {}) {
  if (typeof value !== 'string' || !value) return null;
  const parts = value.replace(/^\?/, '').split('/');
  for (let n = parts.length; n > 0; n--) {
    const path = parts.slice(0, n).join('/');
    const resolved = resolveForm(path, opts);
    if (resolved && hasField(resolved, path)) return { form: path, resolved };
  }
  return null;
}

const pick = (n) => ({
  ...(n.save ? { save: n.save } : {}),
  ...(n.surface ? { surface: n.surface } : {}),
});

function oldDialog(raw, files, path, languages) {
  const [head, ...rest] = raw.split('/');
  if (head === 'sources') return rest.length >= 2 ? ['source', ...rest].join('/') : '';
  if (head === 'media') return rest.length ? raw : 'media';
  if (head === 'about') return 'about';
  if (head === 'page-settings') {
    const pid = pageOfPath(files, path, languages);
    return pid || '';
  }
  return '';
}

export function pageOfPath(files, pathname = '/', languages = []) {
  const lang = languageOfPath(pathname, languages);
  let p = String(pathname || '/');
  if (lang && lang !== languages[0] && p.startsWith('/' + lang))
    p = p.slice(lang.length + 1) || '/';
  if (!p.endsWith('/')) p += '/';
  const routes = files['routes.json']?.routes || {};
  const slugs = files['lang/routes.json']?.slugs || {};
  for (const [route, v] of Object.entries(routes)) {
    const pid = typeof v === 'string' ? v : v?.page;
    const own = slugs[pid];
    const mine = typeof own === 'string' && own ? '/' + own.replace(/^\/+|\/+$/g, '') + '/' : route;
    if (mine === p) return pid;
  }
  return null;
}
