<script>
  import {
    ui,
    closePopup,
    closeSectionPopup,
    closeCustomCode,
    closeMenuItem,
  } from '../state/ui.svelte.js';
  import { closeDialog } from '../dialogs/dialogs.svelte.js';
  import { applyPlace, parseAt } from '../state/at.js';
  import Select from '../controls/Select.svelte';
  import {
    FOOTER,
    HEADER,
    SITE,
    pageFileOf,
    syncedFile,
    templateFile,
  } from '../../../render/content/files.js';
  import { titleOf } from '../../lib/pages.js';
  import { listedLanguages } from '../../lib/languages.js';
  import { tableOf } from '../../../render/content/route-table.js';
  import { widgetType } from '../../../widgets/index.js';
  import { labelOf } from '../../../render/content/schemas.js';
  import { areaOf } from '../../areas.js';
  import { SECTION_TABS, sectionTabOf } from '../../lib/section-style.js';
  import { WIDGET_TABS, widgetTabOf } from '../../lib/widget-layout.js';

  let { live, actions } = $props();

  const AREA_DIALOGS = {
    media: () => areaOf('media')?.label ?? 'Media',
    sources: () => areaOf('sources')?.label ?? 'Sources',
    siteSettings: () => areaOf('site-settings')?.label ?? 'Site settings',
    about: () => areaOf('about')?.label ?? 'About',
    publish: () => 'Publish',
  };

  const OVERLAY_DIALOGS = {
    pageSettings: 'Page settings',
    addPage: 'Add page',
    makeSynced: 'Make synced section',
    widgets: 'Add widget',
    previewDialog: 'Preview',
  };

  const SEP = ' → ';
  const editing = $derived(ui.mode === 'edit');
  const t = $derived(ui.target);
  const top = $derived(ui.dialogs.at(-1) ?? null);

  function clearOverlays() {
    if (ui.dialogs.length) closeDialog(ui.dialogs[0]);
    closePopup();
    closeSectionPopup();
    closeCustomCode();
    closeMenuItem();
  }

  function goAreas() {
    clearOverlays();
    actions?.setPanel('areas');
  }

  function goArea(id) {
    clearOverlays();
    const area = areaOf(id);
    if (area?.opens?.at) {
      const place = parseAt(area.opens.at);
      actions?.setPanel(place.panel);
      applyPlace(place);
      return;
    }
    actions?.setPanel(id);
  }

  function closeTopDialog() {
    if (top) closeDialog(top);
  }

  const pageName = $derived.by(() => {
    if (t?.kind === 'synced') return live.files[syncedFile(t.id)]?.name || t.title || 'Synced section';
    if (t?.kind === 'item-template') return live.files[templateFile(t.id)]?.name || t.title || 'Template';
    if (t?.kind === 'part') return areaOf(t.id)?.label || t.title || '';
    const slug = t?.pid && tableOf(live.files).keyOf.get(t.pid);
    return slug ? titleOf(live.files, slug) : t?.title || '';
  });

  const doc = $derived.by(() => {
    if (t?.kind === 'synced') return live.files[syncedFile(t.id)];
    if (t?.kind === 'item-template') return live.files[templateFile(t.id)];
    if (t?.kind === 'part') return live.files[t.id === 'footer' ? FOOTER : HEADER];
    return t?.pid ? live.files[pageFileOf(t.pid)] : null;
  });

  const tabLabel = (tabs, id) => tabs.find(([v]) => v === id)?.[1] ?? '';

  function sectionLabel(section, index) {
    if (typeof section.name === 'string' && section.name.trim()) return section.name.trim();
    if (section.synced) {
      const own = live.files[syncedFile(section.synced)]?.name;
      return (typeof own === 'string' && own.trim()) || section.synced;
    }
    return `Section ${index + 1}`;
  }

  function widgetLabel(w) {
    const name = typeof w.name === 'string' ? w.name.trim() : '';
    if (name) return name;
    return widgetType(w.type)?.label ?? (w.type ? labelOf(w.type) : 'Widget');
  }

  function appendSelection(out) {
    const sections = doc?.sections ?? [];
    let si = -1;
    let wi = -1;
    const secId = ui.section || ui.selSection;
    if (ui.widget) {
      si = sections.findIndex((s) => s.widgets?.some((w) => w.id === ui.widget));
      if (si >= 0) wi = sections[si].widgets.findIndex((w) => w.id === ui.widget);
    } else if (secId) {
      si = sections.findIndex((s) => s.id === secId);
    }
    if (si < 0) return;
    const s = sections[si];
    out.push({ label: sectionLabel(s, si) });
    if (ui.widget && wi >= 0) {
      out.push({ label: widgetLabel(s.widgets[wi]) });
      if (ui.popup) {
        out.push({ label: 'Widget popup' });
        const tab = tabLabel(WIDGET_TABS, widgetTabOf(ui.form));
        if (tab) out.push({ label: tab });
      }
    } else if (ui.section) {
      const tab = tabLabel(SECTION_TABS, sectionTabOf(ui.form));
      if (tab) out.push({ label: tab });
    }
  }

  const crumbs = $derived.by(() => {
    const out = [{ label: 'Areas', onclick: goAreas }];
    if (top && AREA_DIALOGS[top]) {
      out.push({ label: AREA_DIALOGS[top]() });
      return out;
    }
    const panel = ui.panel;
    if (t?.kind === 'part' && (editing || panel === 'header' || panel === 'footer')) {
      const partId = t.id === 'footer' ? 'footer' : 'header';
      out.push({
        label: areaOf(partId)?.label || t.title || 'Header',
        onclick: top ? closeTopDialog : () => goArea(partId),
      });
      if (top && OVERLAY_DIALOGS[top]) {
        out.push({ label: OVERLAY_DIALOGS[top] });
        return out;
      }
      if (editing) appendSelection(out);
      return out;
    }
    if (t?.kind === 'item-template' && (editing || panel === 'templates')) {
      out.push({ label: areaOf('templates')?.label ?? 'Templates', onclick: () => goArea('templates') });
      if (pageName) out.push({ label: pageName, onclick: top ? closeTopDialog : undefined });
      if (top && OVERLAY_DIALOGS[top]) {
        out.push({ label: OVERLAY_DIALOGS[top] });
        return out;
      }
      if (editing) appendSelection(out);
      return out;
    }
    if (t?.kind === 'synced' && editing) {
      out.push({ label: 'Synced sections' });
      if (pageName) out.push({ label: pageName, onclick: top ? closeTopDialog : undefined });
      if (top && OVERLAY_DIALOGS[top]) {
        out.push({ label: OVERLAY_DIALOGS[top] });
        return out;
      }
      appendSelection(out);
      return out;
    }
    const slug = t?.kind === 'page' && t?.pid ? tableOf(live.files).keyOf.get(t.pid) : null;
    const browsedPage = !editing && panel === 'areas' && slug && slug !== 'home';
    if (panel === 'pages' || browsedPage) {
      out.push({ label: areaOf('pages')?.label ?? 'Pages', onclick: () => goArea('pages') });
      if (top === 'addPage') {
        out.push({ label: OVERLAY_DIALOGS.addPage });
        return out;
      }
      if (pageName) out.push({ label: pageName, onclick: top ? closeTopDialog : undefined });
      if (top && OVERLAY_DIALOGS[top]) {
        out.push({ label: OVERLAY_DIALOGS[top] });
        return out;
      }
      if (editing) appendSelection(out);
      return out;
    }
    if (panel === 'theme') {
      const subId = ui.themeElement && areaOf(ui.themeElement) ? ui.themeElement : 'theme';
      out.push({
        label: areaOf(subId)?.label ?? 'Theme',
        onclick: top ? closeTopDialog : () => goArea(subId),
      });
      if (top && OVERLAY_DIALOGS[top]) out.push({ label: OVERLAY_DIALOGS[top] });
      return out;
    }
    if (panel && panel !== 'areas') {
      const label = areaOf(panel)?.label;
      if (label) {
        out.push({ label, onclick: top ? closeTopDialog : () => goArea(panel) });
      }
      if (top && OVERLAY_DIALOGS[top]) out.push({ label: OVERLAY_DIALOGS[top] });
    }
    return out;
  });

  const lang = $derived(String(live.get(SITE, '/lang') || 'en'));
  const languages = $derived(live.get(SITE, '/languages'));
  const langCodes = $derived.by(() => {
    const listed = listedLanguages(languages);
    if (!listed) return [lang];
    return listed.includes(lang) ? listed : [lang, ...listed];
  });
  const langOptions = $derived(
    langCodes.map((code) => ({ value: code, label: code.toUpperCase(), hint: '' })),
  );
  let pickedLang = $state('');
  const langValue = $derived(pickedLang && langCodes.includes(pickedLang) ? pickedLang : lang);
</script>

<div class="breadcrumb">
  <nav
    class={['breadcrumb__path', editing && 'is-disabled']}
    aria-label="Where you are"
    data-disabled={editing ? '' : undefined}
  >
    {#each crumbs as c, i (i)}
      {#if i}<span class="breadcrumb__sep" aria-hidden="true">{SEP}</span>{/if}
      {#if i === crumbs.length - 1}
        <span class="breadcrumb__crumb is-current" aria-current="location">{c.label}</span>
      {:else if editing || !c.onclick}
        <span class="breadcrumb__crumb">{c.label}</span>
      {:else}
        <button type="button" class="breadcrumb__crumb" onclick={c.onclick}>{c.label}</button>
      {/if}
    {/each}
  </nav>
  <div class="breadcrumb__lang">
    <Select
      compact
      aria-label="Language"
      options={langOptions}
      value={langValue}
      onchange={(v) => (pickedLang = v)}
    />
  </div>
</div>

<style lang="scss">
  .breadcrumb {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-width: 0;
    height: var(--size-label);
    padding: 0;
  }

  .breadcrumb__path {
    display: flex;
    align-items: center;
    gap: 0 var(--space-2);
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: var(--fs-sm);
    line-height: var(--lh-16);

    &.is-disabled {
      opacity: var(--o-dim);
    }
  }

  .breadcrumb__crumb {
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-quiet);
    font: inherit;
    cursor: default;

    &.is-current {
      color: var(--c-text);
    }
  }

  button.breadcrumb__crumb {
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--c-text-faint);
    text-underline-offset: 4px;

    &:hover {
      color: var(--c-text);
    }

    &:focus-visible {
      outline: none;
      color: var(--c-text);
      box-shadow: 0 1px 0 var(--c-accent);
    }
  }

  .breadcrumb__sep {
    color: var(--c-text-faint);
  }

  .breadcrumb__lang {
    flex: none;
    display: flex;
  }
</style>
