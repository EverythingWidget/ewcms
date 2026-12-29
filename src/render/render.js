import { previewSite } from './preview-build.js';
import { accentOf, withEditable, warnOnce } from './helpers.js';
import { schemeOf, themeColorOf } from './theme/theme.js';
import { head, body } from './shell/layout.js';
import { codeLocationValue } from './custom-code.js';
import { renderSections, sectionAnchor } from './layout/index.js';
import { contextOf } from './preview-sections.js';
import { contentPath, isTemplate, pageFile } from './content/files.js';
import { collectProblems } from './warn.js';
import { mainProblem } from './layout/source.js';
import { buildRedirects, pathsOf } from './content/redirects.js';
import { bindingProblems } from './layout/bindings.js';
import { motionProblems } from './layout/motion.js';
import { WIDGET_TYPES } from '../widgets/index.js';
import { renderBackdrop } from './backdrop.js';
import {
  getRoutes,
  buildRoutes,
  languagePathProblems,
  samePathProblems,
  sitemapXml,
} from './content/routes.js';

export { getRoutes, buildRoutes, languagePathProblems, samePathProblems, sitemapXml };
export { attachAlternates } from './content/translations.js';
export { templatePreview, templateOfPath } from '../widgets/index.js';
export { syncedPreview, syncedOfPath } from './synced-preview.js';
export { typeSpecimen, isTypeSpecimen } from './layout/type-specimen.js';
export { seoWarnings, siteBase } from './seo.js';
export { isPreviewTarget, PREVIEW_ROBOTS } from './preview-build.js';
export { siteHeaders } from './headers.js';
export {
  buildRedirects,
  ownPageRedirects,
  pathsOf,
  redirectPage,
  redirectsText,
} from './content/redirects.js';

export const bindingChecks = (content) => bindingProblems(content, { types: WIDGET_TYPES });

export function referenceChecks(content) {
  const problems = [];
  for (const id of Object.keys(content?.pages || {}).filter(isTemplate)) {
    const page = content.pages[id];
    if (mainProblem(content, id)?.kind !== 'none') continue;
    const file = contentPath(pageFile(id, content));
    problems.push(
      typeof page?.main === 'string'
        ? `${file}: "main" is "${page.main}", which is no widget of this page: no pages are built (set it to the id of the From URL widget that picks the item)`
        : `${file}: no pages are built: set "main" to the id of the widget that picks the item (a From URL widget)`,
    );
  }
  const { routes } = buildRoutes(content);
  problems.push(
    ...collectProblems(() => {
      for (const route of routes) {
        if (route.redirect) continue;
        try {
          renderRoute(route, content);
        } catch (err) {
          problems.push(`${route.path}: the page can't be rendered: ${err.message}`);
        }
      }
    }),
  );
  problems.push(...buildRedirects(content?.redirects || [], pathsOf(content)).problems);
  return problems;
}

export const motionChecks = (content) => motionProblems(content);

export const EMPTY_ROUTE = {
  id: 'home',
  path: '/',
  page: 'page',
  title: '',
  noindex: true,
};

export function renderRoute(
  route,
  content,
  { editable = false, unbuilt = false, preview = false, editFrom = '' } = {},
) {
  return withEditable(editable, () => {
    route ||= EMPTY_ROUTE;
    if (editFrom) route = { ...route, editFrom };
    const own = content.site || { name: '', title: '', url: '', lang: 'en' };
    const site = preview ? previewSite(own) : own;
    const shown = content.site && !preview ? content : { ...content, site };
    const ctx = contextOf(route, shown, unbuilt);
    const file = route.file || pageFile(route.id, shown);
    const page = shown.pages?.[route.id];
    const view =
      renderBackdrop(ctx, page?.backdrop) + renderSections(ctx, route, file, page?.sections);
    const accent = route.album ? accentOf(ctx, route.album) || '' : '';
    const html = body(ctx, route, accent, view, file, page);
    anchorClashes(route, page?.sections, html);
    return {
      head: head(ctx, route, accent, page),
      body: html,
      lang: site.lang || 'en',
      favicon: site.favicon || '',
      themeColor: themeColorOf(shown.theme),
      scheme: schemeOf(shown.theme),
      customCode: {
        bodyEnd: codeLocationValue(site, 'bodyEnd', { editable }),
      },
    };
  });
}

function anchorClashes(route, sections, html) {
  for (const s of Array.isArray(sections) ? sections : []) {
    const a = sectionAnchor(s);
    if (a && html.split(` id="${a}"`).length > 2)
      warnOnce(
        `${route.path}: section "${s.name}" (#${a}) shares its id with another element on the page`,
        'anchors',
      );
  }
}
