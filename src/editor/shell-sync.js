/**
 * The site's name in the preview, written in place when site.json's name is typed (needs-reload.js
 * siteKey leaves the name out: the preview doesn't load again for it). It shows in the header's
 * logo (its text, and its "…, home" label, when the logo isn't an image) and wherever a widget's
 * setting falls back to it (a setting's `fallback: 'site.name'`, src/widgets/index.js: the Hero's
 * name). The header's labels are [data-edit] texts: the bridge's applyTexts writes those.
 */
import { widgetType } from '../widgets/index.js';
import { t } from '../render/strings.js';
import { SITE } from '../render/files.js';
import { syncRoots } from './layout-sync.js';

/**
 * The preview `doc` shows the site's name as the store's site.json has it now. `ctx`: the
 * editor's content (live.content: site, strings); write(el, value): the bridge's patchText.
 */
export function applySiteName(doc, store, ctx, write) {
  const name = String(store.current[SITE]?.name ?? '');
  const logo = doc?.querySelector('[data-header] .header__logo');
  // (an image logo stays: its label follows the name too)
  if (logo) {
    if (!logo.children.length && logo.textContent !== name) logo.textContent = name;
    const label = t(ctx, 'header.home', { name });
    if (logo.getAttribute('aria-label') !== label) logo.setAttribute('aria-label', label);
  }
  for (const root of syncRoots(doc)) {
    const file = root.dataset.pageFile;
    const sections = store.current[file]?.sections;
    if (!Array.isArray(sections)) continue;
    sections.forEach((s, at) =>
      (s?.widgets || []).forEach((widget, j) => {
        for (const setting of widgetType(widget?.type)?.settings || []) {
          if (setting.fallback !== 'site.name' || (widget[setting.key] ?? null) !== null) continue;
          const edit = `${file}#/sections/${at}/widgets/${j}/${setting.key}`;
          for (const el of root.querySelectorAll('[data-edit]'))
            if (el.dataset.edit === edit) write(el, name);
        }
      }),
    );
  }
}
