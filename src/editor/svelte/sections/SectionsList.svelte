<script>
  import { tick } from 'svelte';
  import Button from '../controls/Button.svelte';
  import Card from '../controls/Card.svelte';
  import SectionCard from './SectionCard.svelte';
  import { motionSections } from '../content/page-motion.js';
  import { ANIMATIONS, docKindOf, isFromRef, syncedFile } from '../../../render/content/files.js';
  import { fromLabel, shownSections } from '../../lib/item-section.js';
  import { ui, selectSection, selectSections, peekSection } from '../state/ui.svelte.js';
  import { addSection, addSyncedSection, detachSynced } from '../../overlay/layout-ops.js';
  import { openWidgets } from '../dialogs/dialogs.svelte.js';
  import { undoToast } from '../state/toasts.svelte.js';
  import { syncedUsesLabel } from '../../lib/page-entries.js';
  import { locate } from '../../overlay/reveal.js';

  let { live, bridge, file, onopen, onsection, onadd, motion = false, onlibrary } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const shown = $derived.by(() => {
    live.current(file);
    return shownSections(live.store, file, ui.path);
  });

  const cfg = $derived(motion ? live.current(ANIMATIONS) : null);
  const gsap = $derived.by(() => {
    ui.previewVersion;
    return motion ? bridge.api?.gsap : undefined;
  });
  const items = $derived.by(() => {
    ui.previewVersion;
    return motion && bridge.api ? live.read(() => bridge.animElements()) : [];
  });
  const tree = $derived.by(() => {
    ui.previewVersion;
    if (!motion) return [];
    return live.read(() =>
      motionSections(file ? live.get(file, '/sections') : null, bridge.doc, items),
    );
  });
  const mctx = $derived(motion ? { tree, bridge, cfg, items, gsap, onlibrary } : null);

  const syncedName = (id) => live.get(syncedFile(id), '/name') || id;
  const isSyncedView = $derived(docKindOf(file) === 'synced');
  const tiles = $derived.by(() => {
    const here = new Set(sections.map((s) => s?.synced).filter(Boolean));
    return [
      {
        value: '',
        label: 'Blank section',
        icon: 'plus',
        sketch: 'text',
        line: 'Start with an empty section',
      },
      ...ui.pages
        .filter((p) => p.kind === 'synced' && !here.has(p.id))
        .map((p) => ({
          value: p.id,
          label: p.title,
          icon: 'link',
          sketch: 'text',
          line: `Synced section · ${syncedUsesLabel(p.uses.length).toLowerCase()}`,
        })),
    ];
  });
  const openAdd = () =>
    openWidgets({
      types: tiles,
      onpick: (id) => add(id),
      title: 'Add section',
      crumb: 'after the last section',
      hint: 'Click or Enter adds it · arrows pick',
      thumbs: false,
    });
  function detach(at) {
    if (detachSynced(live.store, file, at)) undoToast(live.store, 'Section detached');
  }

  async function add(synced) {
    if (synced) addSyncedSection(live.store, file, synced);
    else addSection(live.store, file);
    await tick();
    const s = sections.at(-1);
    if (!s) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .querySelector(`[data-section="${CSS.escape(s.id)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  function pick(e, id) {
    const ids = sections.map((x) => x.id);
    const sel = ui.selSections.length ? ui.selSections : ui.selSection ? [ui.selSection] : [];
    if (e?.ctrlKey || e?.metaKey) {
      const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
      return selectSections(
        ids.filter((x) => next.includes(x)),
        next.includes(id) ? id : undefined,
      );
    }
    if (e?.shiftKey && ui.selSection && ids.includes(ui.selSection)) {
      const [a, b] = [ids.indexOf(ui.selSection), ids.indexOf(id)].sort((x, y) => x - y);
      return selectSections(ids.slice(a, b + 1), ui.selSection);
    }
    selectSection(id);
    locate(bridge, id);
  }

  $effect(() => {
    const over = (e) => {
      const n = e.target.closest?.('[data-section^="sec-"], [data-peek-section]');
      const id = n?.dataset.section || n?.dataset.peekSection || '';
      peekSection(id, 'panel');
    };
    const out = () => peekSection(null, 'panel');
    document.addEventListener('pointerover', over);
    document.documentElement.addEventListener('pointerleave', out);
    return () => {
      document.removeEventListener('pointerover', over);
      document.documentElement.removeEventListener('pointerleave', out);
      out();
    };
  });
</script>

{#each sections as s, at (s.id)}
  {#if isFromRef(s) && ui.editFrom !== s.from?.property}
    {@const label = fromLabel(live.store, file, s, ui.path)}
    <Card
      id={s.id}
      title="Item · {label}"
      variant="section"
      off
      class={[
        'section-card',
        'from-card',
        ui.peek?.from === 'preview' && ui.peek.id === s.id && 'is-peek',
      ]}
      unsaved={live.changedItem(file, '/sections', s.id)}
      selected={ui.selSections.length ? ui.selSections.includes(s.id) : ui.selSection === s.id}
      onselect={(e) => pick(e, s.id)}
    >
      {#snippet bar()}
        <i class="fa-solid fa-id-card sections-list__from-icon" role="img" aria-label="From each item"></i>
        <Button
          variant="ghost"
          icon="pen-to-square"
          aria-label="Edit {label}"
          title="Edit"
          onclick={() => {
            const route = live.routeOf(ui.path);
            ui.openItemSection?.(route?.source, route?.album?.id, s.from?.property);
          }}
        />
      {/snippet}
      <p class="sections-list__from-body">From each item</p>
    </Card>
  {:else if s.synced}
    {@const name = syncedName(s.synced)}
    <Card
      id={s.id}
      title="Synced · {name}"
      variant="section"
      off
      class={[
        'section-card',
        'synced-card',
        ui.peek?.from === 'preview' && ui.peek.id === s.id && 'is-peek',
      ]}
      unsaved={live.changedItem(file, '/sections', s.id)}
      selected={ui.selSections.length ? ui.selSections.includes(s.id) : ui.selSection === s.id}
      onselect={(e) => pick(e, s.id)}
    >
      {#snippet bar()}
        <i
          class="fa-solid fa-lock sections-list__synced-lock"
          role="img"
          aria-label="Synced section: edited in its own view"
          title={s.enabled === false
            ? 'Synced section, hidden on this page'
            : 'Synced section: edited in its own view'}
        ></i>
        <Button
          variant="ghost"
          icon="pen-to-square"
          aria-label="Edit {name}"
          title="Edit"
          onclick={() => ui.openSynced?.(s.synced)}
        />
        <Button
          variant="ghost"
          title="A section of this page’s own (a copy): the synced one stays"
          onclick={() => detach(at)}>Detach</Button
        >
      {/snippet}
    </Card>
  {:else}
    <SectionCard
      {live}
      {file}
      {at}
      section={shown[at]}
      peek={ui.peek?.from === 'preview' && ui.peek.id === s.id}
      selected={ui.selSections.length ? ui.selSections.includes(s.id) : ui.selSection === s.id}
      onselect={(e) => pick(e, s.id)}
      onsection={() => {
        locate(bridge, s.id);
        onsection(s.id);
      }}
      {onopen}
      onadd={onadd && (() => onadd(at))}
      motion={mctx}
    />
  {/if}
{/each}

{#if !isSyncedView && !ui.editFrom}
  <Button variant="ghost" icon="plus" aria-haspopup="dialog" onclick={openAdd} wide
    >Add section</Button
  >
{/if}

<style lang="scss">
  .sections-list__synced-lock,
  .sections-list__from-icon {
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
  }

  .sections-list__from-body {
    margin: calc(-1 * var(--space-2)) 0 0;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
  }
</style>
