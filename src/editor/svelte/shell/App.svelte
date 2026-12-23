<script>
  import { keptForReload } from '../../keep-unsaved.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { tick, untrack } from 'svelte';
  import Button from '../controls/Button.svelte';
  import { LANG_SITE, SITE } from '../../../render/content/files.js';
  import AreaList from './AreaList.svelte';
  import { AREAS, EDIT_PANEL, TEMPLATES_PANEL, areaOf, opensIn, partOf } from '../../areas.js';
  import PublishDialog from '../dialogs/PublishDialog.svelte';
  import MediaDialog from '../dialogs/MediaDialog.svelte';
  import SourcesDialog from '../dialogs/SourcesDialog.svelte';
  import WidgetsDialog from '../dialogs/WidgetsDialog.svelte';
  import AddPageDialog from '../dialogs/AddPageDialog.svelte';
  import MakeSyncedDialog from '../dialogs/MakeSyncedDialog.svelte';
  import PageSettingsDialog from '../dialogs/PageSettingsDialog.svelte';
  import SiteSettingsPanel from '../site-settings/SiteSettingsPanel.svelte';
  import ItemDialog from '../dialogs/ItemDialog.svelte';
  import PreviewDialog from '../dialogs/PreviewDialog.svelte';
  import { isOpen, openFirstRun, openPublish, syncDialogs } from '../dialogs/dialogs.svelte.js';
  import { toast } from '../state/toasts.svelte.js';
  import Toasts from './Toasts.svelte';
  import SaveFailedDialog from '../dialogs/SaveFailedDialog.svelte';
  import UnsavedEditsDialog from '../dialogs/UnsavedEditsDialog.svelte';
  import LanguageUnsavedDialog from '../dialogs/LanguageUnsavedDialog.svelte';
  import MissingTranslationDialog from '../dialogs/MissingTranslationDialog.svelte';
  import FirstRunDialog from '../dialogs/FirstRunDialog.svelte';
  import AboutDialog from '../dialogs/AboutDialog.svelte';
  import { loadUpdate } from '../state/update.svelte.js';
  import WidgetToolbar from '../widgets/WidgetToolbar.svelte';
  import TemplateCols from '../templates/TemplateCols.svelte';
  import { templateOfPath } from '../../../widgets/list/template-preview.js';
  import { ui, closePopup, setMode } from '../state/ui.svelte.js';
  import { writeUrl } from '../state/persist.js';
  import { MOD, plural } from '../../lib/format.js';
  import { swapView } from '../../lib/slide.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Breadcrumb from './Breadcrumb.svelte';

  let { live, bridge, actions } = $props();

  async function publish() {
    if (ui.publishing || isOpen('publish')) return;
    await actions.refreshStatus();
    if (ui.pub?.error)
      return toast(`Can’t publish: ${ui.pub.error}`, { kind: 'error', timeout: 0 });
    openPublish();
  }
  $effect(syncDialogs);
  loadUpdate();

  const area = $derived(areaOf(ui.panel));
  let panels = $state.raw({});
  for (const a of AREAS)
    if (opensIn(a) === 'panel')
      a.opens.panel().then((m) => (panels = { ...panels, [a.id]: m.default }));
  let areaView = $state();
  let shownArea = untrack(() => ui.panel);
  $effect.pre(() => {
    const next = ui.panel;
    untrack(() => {
      if (next === shownArea || !areaView) return void (shownArea = next);
      const back = next === 'areas' || (shownArea === EDIT_PANEL && next === TEMPLATES_PANEL);
      const dir = back ? -1 : 1;
      shownArea = next;
      const play = swapView(areaView);
      tick().then(() => play(dir));
    });
  });
  const phone = $derived(ui.viewport === 'phone');
  const templating = $derived(!!templateOfPath(ui.path || ''));
  const editing = $derived(ui.mode === 'edit');
  function edit() {
    if (ui.panel !== EDIT_PANEL) actions.setPanel(EDIT_PANEL);
    setMode('edit');
  }
  async function done() {
    if (!(await actions.save())) return;
    if (ui.target?.kind === 'item-template') actions.setPanel(TEMPLATES_PANEL);
    else if (partOf(ui.panel)) actions.setPanel('areas');
    else setMode('browse');
  }
  const VIEWPORTS = [
    ['desktop', 'Desktop', 'desktop'],
    ['phone', 'Phone', 'mobile-screen-button'],
  ];
  const unpublished = $derived(ui.pub?.files || []);
  const ahead = $derived(ui.pub?.ahead || 0);
  const unpublishedChanges = $derived(unpublished.reduce((n, f) => n + (f.changes || 1), 0));
  const pending = $derived.by(() => {
    const details = [
      unpublished.length &&
        `${plural(unpublishedChanges, 'saved change')} not published (${plural(unpublished.length, 'file')})`,
      ahead && `${plural(ahead, 'commit')} not pushed`,
      ui.pub?.error && `Publish unavailable: ${ui.pub.error}`,
      ui.status,
    ]
      .filter(Boolean)
      .join('\n');
    const line = (kind, text) => ({ kind, text, details });
    if (live.changes) return line('unsaved', 'Unsaved changes');
    if (!ui.pub) return line('none', 'Checking…');
    if (ui.pub.error) return line('none', 'Publish unavailable');
    if (unpublished.length && ui.saved) return line('pending', 'Saved');
    if (unpublished.length)
      return line('pending', `${plural(unpublishedChanges, 'change')} to publish`);
    if (ahead) return line('pending', `${plural(ahead, 'commit')} to push`);
    return line('clean', 'All published');
  });
  const branch = $derived(ui.pub?.branch ? `origin/${ui.pub.branch}` : 'GitHub');

  $effect(() => {
    if (live.changes) ui.saved = false;
  });

  $effect(writeUrl);

  let askedFirstRun = false;
  $effect(() => {
    const site = live.get(SITE, '');
    if (askedFirstRun || !site || live.get(LANG_SITE, '/name')) return;
    askedFirstRun = true;
    untrack(openFirstRun);
  });

  $effect(() => {
    const name = live.get(LANG_SITE, '/name');
    document.title = `${live.changes ? '● ' : ''}Editor${name ? ` · ${name}` : ''}`;
  });

  $effect(() => {
    if (ui.widget && untrack(() => ui.multi.length)) ui.multi = [];
  });
  $effect(() => {
    if (!ui.widget) closePopup();
  });

  function onBeforeUnload(e) {
    if (live.store.dirtyFiles().length && !keptForReload()) {
      e.preventDefault();
      e.returnValue = '';
    }
  }
</script>

<svelte:window onbeforeunload={onBeforeUnload} />

{#if ui.loadError}
  <p class="ed-boot">Could not load content: {ui.loadError}</p>
{:else}
  <main class={['app__stage', phone && 'is-phone', templating && 'has-cols']}>
    <Breadcrumb {live} {actions} />
    {#if templating}<div class="app__cols-slot"><TemplateCols {live} /></div>{/if}
    <iframe class={['app__frame', editing && 'is-edit']} title="Site preview" {@attach bridge.attach}></iframe>
    <WidgetToolbar {live} {bridge} />
  </main>

  <aside class="app__panel">
    <header class="app__head">
      <div class="app__actions">
        <InfoHelp label="About saving and publishing"
          ><b>Edit</b> opens the page shown in the preview to change it; <b>Done</b> saves and goes
          back to browsing (links work again). <b>{MOD}+S</b> saves your edits as a draft: the
          preview shows them, the live site doesn’t.
          <b>Publish</b> puts every saved change live in one commit; edits not saved yet it offers to
          save first. The number counts edits (a widget added, moved or restyled, a section removed, a
          setting), not files.</InfoHelp
        >
        <p class="app__pending" data-kind={pending.kind} title={pending.details} role="status">
          <i class={['app__pending-dot', pending.kind === 'none' && 'is-off']} aria-hidden="true"></i>
          <span>{pending.text}</span>
        </p>
        <Button
          data-edit-toggle
          title={editing
            ? `Done: save the changes (${MOD}+S) and go back to browsing`
            : 'Edit the page shown in the preview (opens it in Pages)'}
          disabled={editing && (ui.saving || ui.publishing)}
          onclick={editing ? done : edit}>{editing ? 'Done' : 'Edit'}</Button
        >
        <Button
          variant="primary"
          title="Commit all saved changes in the site folder in one commit and push to {branch}"
          disabled={ui.publishing || (!unpublished.length && !ahead && !live.changes)}
          onclick={publish}
        >
          {ui.publishing
            ? 'Publishing…'
            : `Publish${unpublished.length ? ` · ${unpublishedChanges}` : ''}`}
        </Button>
      </div>
    </header>

    <div class="app__area" bind:this={areaView}>
      {#if opensIn(area) === 'panel'}
        {@const Panel = panels[area.id]}
        {#if Panel}<Panel {live} {bridge} {actions} />{/if}
      {:else}
        <AreaList {live} {actions} />
      {/if}
    </div>

    <footer class="app__foot">
      <InfoHelp label="About Desktop and Phone"
        ><b>Desktop</b> and <b>Phone</b> each have their own layout. Moving, resizing and linking widgets,
        and a section’s height, change only the view you are in; Auto height, Rows and Aspect are shared.
        Phone is 60 columns wide; a widget not yet placed there stacks full width in page order.</InfoHelp
      >
      <SegmentedControl
        variant="icon"
        label="Preview size"
        options={VIEWPORTS.map(([value, text, icon]) => ({ value, text, icon }))}
        value={ui.viewport}
        onchange={(v) => (ui.viewport = v)}
      />
      {#if editing}
        <div class="app__history">
          <Button
            variant="ghost"
            icon="rotate-left"
            aria-label="Undo ({MOD}+Z)"
            disabled={!live.canUndo}
            onclick={() => live.store.undo()}
          />
          <Button
            variant="ghost"
            icon="rotate-right"
            aria-label="Redo ({MOD}+Shift+Z)"
            disabled={!live.canRedo}
            onclick={() => live.store.redo()}
          />
        </div>
      {/if}
    </footer>
  </aside>

  <PublishDialog {live} {actions} />
  <MediaDialog {live} {bridge} {actions} />
  <SourcesDialog {live} {bridge} />
  <WidgetsDialog />
  <AddPageDialog {live} {actions} />
  <MakeSyncedDialog {live} />
  <PageSettingsDialog {live} {actions} />
  <SiteSettingsPanel {live} {actions} />
  <ItemDialog />
  <PreviewDialog {live} />
  <SaveFailedDialog />
  <UnsavedEditsDialog />
  <LanguageUnsavedDialog />
  <MissingTranslationDialog />
  <FirstRunDialog {live} {actions} />
  <AboutDialog />
  <Toasts />
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .app__stage {
    position: absolute;
    inset: 0 calc(var(--panel-w) + 24px) 0 0;
    padding: var(--space-3) 0 var(--space-3) var(--space-3);
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    place-items: stretch;
    gap: var(--space-2);
    &.has-cols {
      grid-template-rows: auto var(--size-control) minmax(0, 1fr);
    }
  }

  .app__cols-slot {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    height: var(--size-control);
  }

  .app__frame {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    border: 2px solid transparent;
    border-radius: 0;
    place-self: center;
    box-shadow:
      0 0 0 1px var(--c-fill-active),
      0 30px 80px -30px var(--c-scrim);
    transition:
      width var(--dur-slow) var(--ease-out),
      height var(--dur-slow) var(--ease-out),
      border-radius var(--dur-slow) var(--ease-out);
    background: var(--c-bg-site);
    &.is-edit {
      border-color: var(--white);
      box-shadow:
        0 0 0 1px var(--black),
        0 30px 80px -30px var(--c-scrim);
    }
  }

  .app__stage.is-phone .app__frame {
    width: 392px;
    height: min(844px, 100%);
    border-radius: var(--radius-3xl);
  }

  .app__panel {
    position: absolute;
    top: 12px;
    right: 12px;
    bottom: 12px;
    width: var(--panel-w);
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-2xl);
    overflow: hidden;
    @include surface(var(--c-surface), $quiet: 50%);
    background: var(--c-surface);
    box-shadow: var(--shadow-panel);
  }

  .app__panel > :global(*) {
    min-width: 0;
  }

  .app__head {
    flex: none;
    padding: var(--space-4) 0 var(--space-3);
    background: var(--c-panel-head);
    @include stack(var(--space-2));
  }

  .app__area {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: clip;
    position: relative;
  }

  .app__actions {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--space-2);
    min-height: 40px;
    padding: 0 var(--space-4);
  }

  .app__actions > :global(.info-help) {
    margin: 0;
  }

  .app__actions :global([data-edit-toggle]) {
    min-width: 80px;
  }

  .app__foot {
    position: relative;
    border-top: 1px solid transparent;
    background: var(--c-panel-head);
    padding: var(--space-3) var(--space-4) var(--space-4);
    display: flex;
    align-items: center;
    gap: var(--space-2);

    > :global(*) {
      flex: none;
    }

    > :global(.info-help) {
      margin: 0;
    }
  }

  .app__history {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-inline-start: auto;
  }

  .app__pending {
    min-width: 16ch; // "Unsaved changes": Saved must not shrink the row (G16)
    margin: 0;
    @include row(var(--space-2));
    @include muted;
    line-height: var(--lh-16);

    span {
      @include ellipsis;
    }

    &:is([data-kind='pending'], [data-kind='unsaved']) {
      color: var(--c-text);
    }

    &-dot {
      @include unsaved-dot;
      background: var(--c-success);

      &.is-off {
        visibility: hidden;
      }
    }

    &:is([data-kind='pending'], [data-kind='unsaved']) .app__pending-dot {
      background: var(--c-warning);
      box-shadow: 0 0 0 4px var(--amber-300-a15);
    }
  }

  @media (width <= 900px) {
    .app__stage {
      inset: 0 0 50vh;
      padding: var(--space-2);
    }
    .app__panel {
      inset: auto 8px 8px;
      width: auto;
      height: calc(50vh - 16px);
    }
  }
</style>
