import { html, esc, editable, jsonInScript, cssInStyle } from '../helpers.js';
import { seoOf } from '../seo.js';
import { header, phoneMenu } from './header.js';
import { themeVars } from '../theme/theme.js';
import { roleColorsCss, pagePaletteAttr, pagePaletteVarList } from '../theme/colors.js';
import { headerRowsCss } from './header-rows.js';
import { footer } from './footer.js';
import { t } from '../content/strings.js';
import { consentMarkup, consentModeScript } from '../consent.js';
import { codeLocationValue } from '../custom-code.js';

export function head(ctx, route, accent, page) {
  const { site } = ctx;
  const seo = seoOf(ctx, route);
  const image = seo.image;
  // :root:root beats tokens.scss (linked after this head). The page palette adds another :root.
  const type = themeVars(ctx.theme, ctx.fonts);
  const own = pagePaletteVarList(page)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');
  // Not cssInStyle: the phone query is `(width <= 760px)`, and that "<" must stay.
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
  return (
    html` <title>${esc(seo.title)}</title>
    <meta name="description" content="${esc(seo.description)}" />
    ${seo.canonical ? `<link rel="canonical" href="${esc(seo.url)}" />` : ''}${alternates ? `\n    ${alternates}` : ''}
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
    ${ld}` +
    // Consent defaults run before custom code, so a Google tag sees them.
    consentModeScript(ctx.site, { editable }) +
    codeLocationValue(ctx.site, 'headEnd', { editable })
  );
}

function pageCurtains(curtains) {
  if (!Object.keys(curtains || {}).length) return '';
  const json = jsonInScript(curtains);
  return `<script type="application/json" id="page-curtains">${json}</script>`;
}

export function body(ctx, route, accent, view, file, pageDoc) {
  const curtain = route.curtain ?? '';
  const palette = pagePaletteAttr(pageDoc);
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

function siteLanguages(languages) {
  if (!Array.isArray(languages) || languages.length < 2) return '';
  return `<script type="application/json" id="site-languages">${jsonInScript(languages)}</script>`;
}
