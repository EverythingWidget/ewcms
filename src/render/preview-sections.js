/**
 * The editor preview's HTML of some sections of a page, by section id: the same renderSection
 * the dev server's pages use, run in the editor itself (no server round trip). `content` is the
 * site's content with the editor's edits (src/editor/lib/preview-content.js); `data` the edited
 * file's own data. The id BACKDROP is the page's backdrop ('' without one, ./backdrop.js).
 * { html } or { error }.
 */
import { withEditable } from './helpers.js';
import { renderSection } from './layout/index.js';
import { docKindOf, docOf, pageFile } from './files.js';
import { BACKDROP, renderBackdrop } from './backdrop.js';
import { curtainOverrides, getRoutes } from './routes.js';
import { checkContent } from './validate.js';
import { syncedOfPath, syncedPreview } from './synced-preview.js';
import { isTypeSpecimen, typeSpecimen } from './layout/type-specimen.js';
import { templateOfPath, templatePreview } from '../widgets/list/template-preview.js';

/** What a page's widgets render with. */
export function contextOf(route, content, unbuilt = false) {
  const routes = getRoutes(content, { unbuilt });
  return { ...content, route, routes, curtains: curtainOverrides(routes) };
}

function sectionsOf(route, content, ids, file, doc = docOf(content, file)) {
  return withEditable(true, () => {
    const ctx = contextOf(route, content, true);
    const out = {};
    (doc?.sections || []).forEach((s, at) => {
      if (ids.includes(s?.id)) out[s.id] = renderSection(ctx, route, file, s, at);
    });
    if (ids.includes(BACKDROP) && docKindOf(file) === 'page')
      out[BACKDROP] = renderBackdrop(ctx, doc?.backdrop);
    return out;
  });
}

export function previewSections(content, { path, file, data, ids } = {}) {
  if (typeof file !== 'string' || !Array.isArray(ids)) return { error: 'No file or ids' };
  if (typeof path !== 'string' || !path) return { error: 'No page path' };
  const notHere = { error: `${path} is not a page of ${file}` };
  const tpl = templateOfPath(path);
  if (tpl) {
    const preview = templatePreview(content, tpl);
    if (!preview || file !== preview.route.file) return notHere;
    const page = preview.content.pages[preview.route.id];
    return { html: sectionsOf(preview.route, preview.content, ids, file, page) };
  }
  if (isTypeSpecimen(path)) {
    const specimen = typeSpecimen(content);
    if (file !== specimen.route.file) return notHere;
    const page = specimen.content.pages[specimen.route.id];
    return { html: sectionsOf(specimen.route, specimen.content, ids, file, page) };
  }
  const problems = checkContent(file, data);
  if (problems.length) return { error: problems.join('; ') };
  const sy = syncedOfPath(path);
  if (sy) {
    const preview = syncedPreview(content, sy, data);
    if (!preview || file !== preview.route.file) return notHere;
    return { html: sectionsOf(preview.route, preview.content, ids, file, data) };
  }
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === path);
  if (!route || (docKindOf(file) !== 'footer' && pageFile(route.id, content) !== file)) return notHere;
  return { html: sectionsOf(route, content, ids, file) };
}
