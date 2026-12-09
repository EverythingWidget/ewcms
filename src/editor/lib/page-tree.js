import {
  HEADER,
  contentFromFiles,
  isReserved,
  isTemplate,
  pageFile,
  pageIdOf,
} from '../../render/files.js';
import {
  getRoutes,
  navOrder,
  pageTitle,
  parentId,
  pathOfId,
  titleCase,
} from '../../render/routes.js';

export const FIXED = ['home', '404'];
const NOT_FOUND = '404';
const nameOf = (id) => id.slice(id.lastIndexOf('/') + 1);
const join = (level, name) => (level ? `${level}/${name}` : name);

const byId = (a, b) => (a === 'home' ? -1 : b === 'home' ? 1 : a < b ? -1 : 1);

export const pageIds = (files) => Object.keys(files).map((f) => pageIdOf(f, files)).filter(Boolean).sort(byId);

export const levelPage = (level) => level || 'home';

export function titleOf(files, id) {
  if (id === 'home') return 'Home';
  if (isTemplate(id)) return nameOf(id);
  const d = files[pageFile(id, files)] || {};
  return d.meta?.title || pageTitle(d) || titleCase(nameOf(id));
}

export const shownPath = (id) => pathOfId(id).replace(/:([a-z][a-z0-9-]*)/g, '[$1]');

export const parentPath = (id) => pathOfId(parentId(id) || 'home');

export function segOf(id, level) {
  const path = shownPath(id);
  if (!level) return path;
  const base = shownPath(level);
  return path.startsWith(base) && path !== base ? path.slice(base.length) : path;
}

export const ownPageOn = (files, level) =>
  !level || (files[pageFile(level, files)] || {}).ownPage !== false;

export function levelOf(files, level, filter = 'all', routes = null) {
  const ids = pageIds(files);
  const built = (routes ?? getRoutes(contentFromFiles(files))).filter((r) => !r.unbuilt);
  const nav = files[HEADER] || {};
  const order = navOrder(nav);
  const pidOf = (id) => files[pageFile(id, files)]?.id;
  const linked = (id) => order.includes(pidOf(id));
  const kids = (id) => (id === 'home' ? [] : ids.filter((p) => p !== 'home' && parentId(p) === id));
  const row = (id) => {
    const d = files[pageFile(id, files)] || {};
    const template = isTemplate(id);
    return {
      id,
      pid: d.id,
      title: titleOf(files, id),
      path: pathOfId(id),
      seg: segOf(id, level),
      kids: kids(id).length,
      linked: linked(id),
      template,
      nested: template && isTemplate(parentId(id)) ? nameOf(parentId(id)) : null,
      count: template ? built.filter((r) => r.id === id).length : undefined,
      fixed: FIXED.includes(id),
      movable: !template && id !== NOT_FOUND,
      noindex: !!d.meta?.noindex,
      asRoot: false,
    };
  };
  const inFolder = ids.filter((id) => (id === 'home' ? !level : parentId(id) === level));
  const rank = (id) => order.indexOf(pidOf(id));
  const sub = inFolder
    .filter((id) => !isTemplate(id) && linked(id))
    .sort((a, b) => rank(a) - rank(b))
    .map(row);
  const template = inFolder.find(isTemplate);
  if (template) sub.push(row(template));
  const under = (id) => !level || id.startsWith(`${level}/`);
  const all = ids.filter((id) => !isTemplate(id) && !linked(id)).map(row);
  const notLinked = filter === 'here' && level ? all.filter((r) => under(r.id)) : all;
  const on = ownPageOn(files, level);
  if (!on) {
    const first =
      sub.find((r) => !r.template) || all.find((r) => r.id !== 'home' && parentId(r.id) === level);
    if (first) first.asRoot = true;
  }
  const id = levelPage(level);
  return {
    level,
    id,
    title: titleOf(files, id),
    path: shownPath(id),
    own: level ? { ...row(id), seg: '/', self: true, off: !on } : null,
    canOwn:
      !!level &&
      !isTemplate(level) &&
      !FIXED.includes(level) &&
      inFolder.some((p) => !isTemplate(p)),
    full: isTemplate(level) && inFolder.some(isTemplate),
    sub,
    notLinked,
    total: all.length,
  };
}

export const goesInside = (row) => !row.self && row.id !== 'home' && row.id !== NOT_FOUND;

export function tagOf(row) {
  if (row.self) return { text: 'root' };
  if (!row.template) return null;
  const n = row.count ?? 0;
  return { text: `per ${row.nested || 'item'} · ${n}`, warn: n === 0 };
}

export const hasInside = (row) => !row.self && !row.part && (row.kids > 0 || !!row.template);

export const entryFor = (pages, row) =>
  pages.find((p) =>
    row.itemTemplate
      ? p.kind === 'item-template' && p.id === row.id
      : row.synced
        ? p.kind === 'synced' && p.id === row.id
        : row.part
        ? p.kind === 'part' && p.id === row.id
        : row.template
          ? p.template === row.id
          : p.kind === 'page' && p.path === row.path && !p.items,
  );

export const entryShows = (entry, path) =>
  !!entry &&
  entry.kind !== 'part' &&
  (entry.path === path || !!entry.items?.some((it) => it.path === path));

export const crumbsOf = (level) => [
  { label: '/', level: '' },
  ...(level ? level.split('/') : []).map((name, i, all) => ({
    label: `${name}/`,
    level: all.slice(0, i + 1).join('/'),
  })),
];

export function linksTo(files, pid, own = '') {
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (v.page === pid) n++;
      Object.values(v).forEach(walk);
    }
  };
  for (const [file, data] of Object.entries(files)) if (file !== own) walk(data);
  return n;
}

function findItem(header, pid) {
  for (let i = 0; i < header.length; i++) {
    if (header[i]?.page === pid) return { list: header, index: i };
    const kids = header[i]?.children;
    if (Array.isArray(kids)) {
      const j = kids.findIndex((c) => c?.page === pid);
      if (j >= 0) return { list: kids, index: j };
    }
  }
  return null;
}

const copy = (nav) => {
  const next = structuredClone(nav || {});
  if (!Array.isArray(next.header)) next.header = [];
  return next;
};

export function linkPage(nav, pid, label, parentPid, siblings = []) {
  const next = copy(nav);
  if (findItem(next.header, pid)) return next;
  const parent = next.header.find((it) => it?.page === parentPid);
  const item = { label, page: pid };
  if (parent && parent.items === undefined) {
    if (!Array.isArray(parent.children))
      parent.children = siblings
        .filter((s) => s?.pid && s.pid !== pid && !findItem(next.header, s.pid))
        .map((s) => ({ label: s.label, page: s.pid }));
    parent.children.push(item);
  } else next.header.push(item);
  return next;
}

export function unlinkPage(nav, pid) {
  const next = copy(nav);
  const out = [];
  for (const it of next.header) {
    if (it?.page === pid) out.push(...(Array.isArray(it.children) ? it.children : []));
    else {
      if (Array.isArray(it?.children)) {
        it.children = it.children.filter((c) => c?.page !== pid);
        if (!it.children.length) delete it.children;
      }
      out.push(it);
    }
  }
  next.header = out;
  return next;
}

export function movePage(nav, pid, { before, after } = {}) {
  const next = copy(nav);
  const from = findItem(next.header, pid);
  if (!from) return null;
  const [item] = from.list.splice(from.index, 1);
  const to = findItem(next.header, before ?? after);
  if (!to || (to.list !== next.header && Array.isArray(item.children))) return null;
  to.list.splice(to.index + (before ? 0 : 1), 0, item);
  for (const it of next.header)
    if (Array.isArray(it?.children) && !it.children.length) delete it.children;
  return next;
}

export const childId = join;

export function linkAt(nav, pid, label, parentPid, place) {
  const next = linkPage(nav, pid, label, parentPid);
  return place ? movePage(next, pid, place) : next;
}

export function dropOf(files, L, row, to) {
  const level = L.level;
  if (!row.movable) return { kind: 'refuse', why: `${row.title} stays where it is` };
  if (isTemplate(level))
    return { kind: 'refuse', why: 'A [param] folder holds only its [param] page' };
  const rest = L.sub.filter((r) => r.movable && r.id !== row.id);
  const place =
    to < rest.length ? { before: rest[to].pid } : rest.length ? { after: rest.at(-1).pid } : null;
  const here = row.id === 'home' ? !level : row.id !== 'home' && parentId(row.id) === level;
  if (here) return { kind: 'link', place };
  if (row.fixed) return { kind: 'refuse', why: `${row.title} stays at ${shownPath(row.id)}` };
  if (level === row.id || level.startsWith(`${row.id}/`))
    return { kind: 'refuse', why: `${row.title} can't go into itself` };
  const id = join(level, nameOf(row.id));
  if (isReserved(level, nameOf(row.id)))
    return { kind: 'refuse', why: `"${nameOf(row.id)}" is reserved at the top: rename it first` };
  if (pageIds(files).includes(id))
    return {
      kind: 'refuse',
      why: `${shownPath(id)} exists already: rename one of them first (SEO › Address)`,
    };
  return { kind: 'move', place, to: id };
}

export const sortedAt = (rows, id) => rows.filter((r) => byId(r.id, id) < 0).length;
