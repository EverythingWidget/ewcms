/**
 * Render a route to { head, body, customCode } HTML strings.
 * Used by the Vite plugin (dev middleware + build-time prerender).
 * Every page is its file's list of sections of widgets (layout/index.js); a [param] page's are
 * in its template file, rendered for the route's item.
 */
import { accentOf, withEditable, warnOnce } from './helpers.js';
import { schemeOf, themeColorOf } from './theme.js';
import { head, body } from './shell/layout.js';
import { slotValue } from './custom-code.js';
import { renderSections, sectionAnchor } from './layout/index.js';
import { contextOf } from './preview-sections.js';
import { contentPath, isTemplate, pageFile } from './files.js';
import { collectProblems } from './warn.js';
import { mainProblem } from './layout/source.js';
import { buildRedirects, pathsOf } from './redirects.js';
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
} from './routes.js';

export { getRoutes, buildRoutes, languagePathProblems, samePathProblems, sitemapXml };
export { attachAlternates } from './translations.js';
export { templatePreview, templateOfPath } from '../widgets/list/template-preview.js';
export { syncedPreview, syncedOfPath } from './synced-preview.js';
export { typeSpecimen, isTypeSpecimen } from './layout/type-specimen.js';
export { seoWarnings, siteBase } from './seo.js';
export {
  buildRedirects,
  ownPageRedirects,
  pathsOf,
  redirectPage,
  redirectsText,
} from './redirects.js';

/** Schema-aware checks of the pages' bindings: [{ level, message }] (layout/bindings.js). */
export const bindingChecks = (content) => bindingProblems(content, { types: WIDGET_TYPES });

/**
 * What `ewcms check` refuses that only the render finds (it copes with each: a link to a page that
 * isn't there becomes "#", a missing image a plain <img>): the site rendered as the build does it,
 * with the render's own findings collected (warn.js warnProblem), a [param] page with no main widget
 * (it builds no pages) and a redirect to nowhere or in a loop. Messages name the file, the place
 * and what to change; the build's own warnings stay warnings.
 */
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

/** Widgets whose animation isn't in the library (or can't play on a widget): messages. */
export const motionChecks = (content) => motionProblems(content);

/** An empty placeholder when the site has no pages (and no 404) to show. */
export const EMPTY_ROUTE = {
  id: 'home',
  path: '/',
  page: 'page',
  title: '',
  noindex: true,
};

/**
 * { head, body, lang, themeColor, scheme } of a route; lang: <html lang>, themeColor and
 * scheme: its theme-color and color-scheme metas (content/theme.json color.themeColor and
 * color.scheme; empty: the shell's own, none).
 * editable: render the editor's markers (the dev server), see setEditable in helpers.js.
 * No route (a site with no pages yet, and no 404): the empty placeholder, no crash. */
export function renderRoute(route, content, { editable = false, unbuilt = false } = {}) {
  return withEditable(editable, () => {
    // no matching page and no 404 page: an empty placeholder (dev: a site with no pages yet)
    route ||= EMPTY_ROUTE;
    // site.json may still be missing on a brand-new site; the header reads site.name
    const site = content.site || { name: '', title: '', url: '', lang: 'en' };
    const shown = content.site ? content : { ...content, site };
    const ctx = contextOf(route, shown, unbuilt);
    // route.file: a page whose sections are another file's (a synced section's view, synced-preview.js)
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
      themeColor: themeColorOf(shown.theme),
      scheme: schemeOf(shown.theme),
      customCode: {
        bodyEnd: slotValue(site, 'bodyEnd', { editable }),
      },
    };
  });
}

/**
 * Warns about a section anchor (its name's id) that another element on the rendered page
 * also uses (a project row's slug, a form): its link would scroll to the first of them.
 * Two sections named alike are a validation error (src/render/validate.js).
 */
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
