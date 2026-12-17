import { html, esc, editable, jsonInScript } from '../helpers.js';
import { seoOf } from '../seo.js';
import { header, phoneMenu } from './header.js';
import { themeVars } from '../theme.js';
import { roleColorsCss, pagePaletteAttr, pagePaletteVarList } from '../colors.js';
import { headerRowsCss } from '../header-rows.js';
import { footer } from './footer.js';
import { t } from '../strings.js';
import { consentMarkup, consentModeScript } from '../consent.js';
import { slotValue } from '../custom-code.js';

// CSS inside a <style> in the head: "<" as the CSS escape \3c , so no value (a theme font's
// fallback, a palette value) can close the element (as roleColorsCss does for the role colors).
// Not header-rows: only checked whole numbers, and its phone query has its own "<"
const cssInStyle = (css) => String(css).replace(/</g, '\\3c ');

/** <head> contents injected into index.html at <!--ssr-head--> (meta: src/render/seo.js); page: its page file */
export function head(ctx, route, accent, page) {
  const { site } = ctx;
  const seo = seoOf(ctx, route);
  const image = seo.image;
  // content/theme.json (../theme.js): the brand color, the text styles' sizes and fonts
  // (layout/type.js; fonts: the theme's meta.json list, ctx.fonts) and the layout
  // (layout/contain.js), only what it sets; :root:root, so it beats the theme's own defaults
  // (tokens.scss :root) whichever stylesheet comes later: in dev and build the theme's CSS
  // comes after this head, and its 250px title max won until they were set inline (G11)
  const type = themeVars(ctx.theme, ctx.fonts);
  // the page's own palette slots (../colors.js pagePaletteOf): over theme.json's (:root:root),
  // until the client puts the view's data-palette on <html> (client/palette.js); none: nothing
  const own = pagePaletteVarList(page)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');
  // header.json rows: the header's height in grid rows (../header-rows.js); none: the theme's
  const rows = headerRowsCss(ctx.header);
  const ld =
    route.page === 'home'
      ? html`<script type="application/ld+json">
          ${jsonInScript({
            '@context': 'https://schema.org',
            '@type': site.entityType || 'Person',
            name: site.name,
            url: site.url,
            jobTitle: site.jobTitle || undefined,
            address: site.country
              ? { '@type': 'PostalAddress', addressCountry: site.country }
              : undefined,
            sameAs: (site.social || []).map((s) => s.url),
          })}
        </script>`
      : '';
  const alternates = (seo.alternates || [])
    .map((a) => `<link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}" />`)
    .join('\n    ');
  return html` <title>${esc(seo.title)}</title>
    <meta name="description" content="${esc(seo.description)}" />
    <link rel="canonical" href="${esc(seo.url)}" />${alternates ? `\n    ${alternates}` : ''}
    ${seo.noindex ? '<meta name="robots" content="noindex">' : ''}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${esc(site.name)}" />
    <meta property="og:title" content="${esc(seo.title)}" />
    <meta property="og:description" content="${esc(seo.description)}" />
    <meta property="og:url" content="${esc(seo.url)}" />
    ${
      image
        ? html`<meta property="og:image" content="${esc(image.url)}" />${
            image.width
              ? html`
    <meta property="og:image:width" content="${image.width}" />
    <meta property="og:image:height" content="${image.height}" />`
              : ''
          }${
            image.alt
              ? html`
    <meta property="og:image:alt" content="${esc(image.alt)}" />`
              : ''
          }`
        : ''
    }
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />
    <style id="role-colors">
      ${roleColorsCss(ctx.theme)}
    </style>
    ${
      accent || type
        ? `<style id="theme-vars">
      ${
        accent
          ? `:root {
        --accent: ${cssInStyle(accent)};
      }`
          : ''
      }${
        type
          ? `
      :root:root {
        ${cssInStyle(type)};
      }`
          : ''
      }
    </style>`
        : ''
    }${
      own
        ? `
    <style id="page-palette">
      :root:root:root {
        ${cssInStyle(own)};
      }
    </style>`
        : ''
    }${
      rows
        ? `
    <style id="header-rows">
      ${rows}
    </style>`
        : ''
    }
    ${ld}` + consentModeScript(ctx.site, { editable }) + slotValue(ctx.site, 'headEnd', { editable });
}

/**
 * Pages whose curtain is not the global one, as JSON for the client router (router.js reads
 * #page-curtains). Nothing when every page uses the global curtain.
 */
function pageCurtains(curtains) {
  if (!Object.keys(curtains || {}).length) return '';
  const json = jsonInScript(curtains);
  return `<script type="application/json" id="page-curtains">${json}</script>`;
}

/** Full <body> contents injected at <!--ssr-body-->; file: the page file of its sections, pageDoc: its data. */
export function body(ctx, route, accent, view, file, pageDoc) {
  const curtain = route.curtain ?? '';
  // the page's own palette slots (../colors.js), only when it has some
  const palette = pagePaletteAttr(pageDoc);
  // the editor: where the curtain text and the sections are stored
  const curtainEdit = editable
    ? `${route.curtainEdit ? ` data-curtain-edit="${esc(route.curtainEdit)}"` : ''} data-page-file="${esc(file)}"`
    : '';
  const page = html` <a class="skip-link" href="#main">${esc(t(ctx, 'page.skip'))}</a>
    <div class="ground" aria-hidden="true">
      <div class="ground__glow"></div>
      <div class="ground__grain"></div>
    </div>
    <div id="backdrop"></div>
    ${header(ctx)} ${phoneMenu(ctx)}
    <main
      id="main"
      tabindex="-1"
      class="view view--${esc(route.page)}"
      data-router-view
      data-page="${esc(route.page)}"
      data-accent="${esc(accent)}"
      data-curtain="${esc(curtain)}"${palette ? ` data-palette="${esc(palette)}"` : ''}
      ${curtainEdit}
    >
      ${view}
    </main>
    ${footer(ctx, route)}
    <div id="portal"></div>
    <div class="curtain" aria-hidden="true">
      <div class="curtain__panel"></div>
      <span class="curtain__label"></span>
    </div>`;
  return (
    page +
    pageCurtains(ctx.curtains) +
    siteLanguages(ctx.languages) +
    consentMarkup(ctx, { editable })
  );
}

/**
 * The site's languages for the client router (default language first), so a link into another
 * language does a full page load (router.js). Nothing on a one-language site.
 */
function siteLanguages(languages) {
  if (!Array.isArray(languages) || languages.length < 2) return '';
  return `<script type="application/json" id="site-languages">${jsonInScript(languages)}</script>`;
}
