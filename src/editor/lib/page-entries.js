import {
  isTemplate,
  pageFile,
  pageIdOf,
  syncedFile,
  syncedIdOf,
  templateFile,
  templateIdOf,
} from '../../render/content/files.js';
import { syncedPreviewPath } from '../../render/synced-preview.js';
import { syncedUsers } from '../../render/check/validate.js';
import { pageSourceOf } from '../../render/layout/source.js';
import { templateSection } from '../../render/content/routes.js';
import { tableOf } from '../../render/content/route-table.js';
import { templatePreviewPath } from '../../widgets/list/template-preview.js';

export function pageEntries(files, routes) {
  const ids = Object.keys(files).map((f) => pageIdOf(f, files)).filter(Boolean);
  const folders = new Set(ids.map((id) => id.slice(0, Math.max(0, id.lastIndexOf('/')))));
  const groupOf = (id) => {
    const folder = folders.has(id) ? id : id.slice(0, Math.max(0, id.lastIndexOf('/')));
    return folder ? `/${folder}/` : 'Pages';
  };
  const entries = [];
  const templates = new Map();
  // a [param] page is one entry (`template` is its page id); its pages are its `items`
  const template = (id, pid, section) => {
    if (!templates.has(pid)) {
      const entry = {
        kind: 'page',
        pid,
        template: pid,
        path: `/${id}`,
        title: section ? `${section} item` : id.slice(id.lastIndexOf('/') + 1),
        group: groupOf(id),
        items: [],
      };
      templates.set(pid, entry);
      entries.push(entry);
    }
    return templates.get(pid);
  };
  for (const r of routes) {
    if (r.template) template(r.id, r.pid, r.section).items.push({ path: r.path, title: r.name });
    else
      entries.push({
        kind: 'page',
        path: r.path,
        title: r.title.split('|')[0].trim(),
        pid: r.pid,
        group: groupOf(r.id),
      });
  }
  for (const id of ids)
    if (isTemplate(id)) {
      const folder = id.slice(0, id.lastIndexOf('/'));
      const source = pageSourceOf(files[pageFile(id, files)]);
      template(id, tableOf(files).pidOf.get(id), templateSection(files[pageFile(folder, files)], source));
    }
  return entries;
}

export function templateEntries(files) {
  return Object.keys(files)
    .map((f) => templateIdOf(f))
    .filter(Boolean)
    .sort()
    .map((id) => ({
      kind: 'item-template',
      id,
      title: files[templateFile(id)]?.name || id,
      path: templatePreviewPath(id),
    }));
}

export function syncedEntries(files) {
  return Object.keys(files)
    .map((f) => syncedIdOf(f))
    .filter(Boolean)
    .map((id) => ({
      kind: 'synced',
      id,
      title: files[syncedFile(id)]?.name || id,
      path: syncedPreviewPath(id),
      uses: syncedUsers(files, id),
    }))
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export const syncedUsesLabel = (n) => `Used on ${n} page${n === 1 ? '' : 's'}`;

export const pageMenu = (files, routes) => [
  { kind: 'part', id: 'header', title: 'Header', path: '---' },
  { kind: 'part', id: 'footer', title: 'Footer', path: '---' },
  ...templateEntries(files),
  ...syncedEntries(files),
  ...pageEntries(files, routes),
];
