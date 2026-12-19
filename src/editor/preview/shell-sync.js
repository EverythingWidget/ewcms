import { widgetType } from '../../widgets/index.js';
import { t } from '../../render/content/strings.js';
import { LANG_SITE } from '../../render/content/files.js';
import { syncRoots } from '../overlay/layout-sync.js';

export function applySiteName(doc, store, ctx, write) {
  const name = String(store.current[LANG_SITE]?.name ?? '');
  const logo = doc?.querySelector('[data-header] .header__logo');
  if (logo) {
    if (!logo.children.length && logo.textContent !== name) logo.textContent = name;
    const label = t(ctx, 'header.home', { name });
    if (logo.getAttribute('aria-label') !== label) logo.setAttribute('aria-label', label);
  }
  for (const root of syncRoots(doc)) {
    const file = root.dataset.pageFile;
    const sections = store.current[file]?.sections;
    if (!Array.isArray(sections)) continue;
    sections.forEach((s) =>
      (s?.widgets || []).forEach((widget) => {
        for (const setting of widgetType(widget?.type)?.settings || []) {
          if (setting.fallback !== 'site.name' || (widget[setting.key] ?? null) !== null) continue;
          const edit = `${file}#/sections/${s.id}/widgets/${widget.id}/${setting.key}`;
          for (const el of root.querySelectorAll('[data-edit]'))
            if (el.dataset.edit === edit) write(el, name);
        }
      }),
    );
  }
}
