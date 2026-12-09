<!--
  The page's sections in the Sections tab (src/render/layout/): a card each (SectionCard.svelte:
  its title and its widgets count, which opens its widgets inside the card; the selected one's
  tools are SectionToolbar.svelte's, over the body), then the dashed Add section card, which adds an empty
  section after the last one. A click on a card selects it (ui.selSection: its section shown in
  the preview, overlay.js); a double click (or the toolbar's gear) opens its settings pop-up (onsection); both
  scroll the preview to the section (reveal.js locate, as Locate does; only from here, never for a
  selection made in the preview); a widget's
  row opens its settings (onopen), as a click on the widget in the preview does. Widgets have no
  order here: they are placed in the preview. Every change is one undo step (layout-ops.js).
  A page's widgets show their motion in the same tree (motion, onlibrary: SectionCard.svelte's
  motion), and after Add section the animated elements outside the widgets (the curtain, the
  header: Outside the widgets, Fixed elements), each with its own motion editor
  (MotionElements.svelte).
  A synced section on a page (a reference, content/en/synced/): a locked, dimmed card
  "Synced · <name>" with a lock, Edit (its own view: main.js ui.openSynced) and Detach (a page
  section of its own again, one undo step); it is selected and moved like the others.
  Add section opens the Add widget dialog (WidgetsModal) as Add section: Empty section, then each
  synced section not on this page yet ("Synced section · used on N pages"). A synced section's
  own view (its file is the synced one) has no Add section: it is one section.
-->
<script>
  import { tick } from 'svelte';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import SectionCard from './SectionCard.svelte';
  import Collapsible from './Collapsible.svelte';
  import MotionElements from './MotionElements.svelte';
  import { motionSections } from './page-motion.js';
  import { ANIMATIONS, docKindOf, syncedFile } from '../../render/files.js';
  import { ui, selectSection, selectSections, peekSection } from './ui.svelte.js';
  import { addSection, addSyncedSection, detachSynced } from '../layout-ops.js';
  import { openWidgets } from './modals.svelte.js';
  import { undoToast } from './toasts.svelte.js';
  import { syncedUsesLabel } from '../lib/page-entries.js';
  import { locate } from '../reveal.js';

  let { live, bridge, file, onopen, onsection, onadd, motion = false, onlibrary } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });

  // ---- motion (a page): animations.json as edited, the preview's GSAP and animated elements
  // (re-read when it shows another page), its widgets and the elements inside each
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
  // a synced section on a page is locked: its widgets render without data-widget (nothing in it
  // is picked), but they are its widgets all the same, not "outside the widgets"
  const outside = $derived(
    items.filter((it) => !it.el.closest('[data-widget]') && !it.el.closest('[data-synced]')),
  );
  const mctx = $derived(motion ? { tree, bridge, cfg, items, gsap, onlibrary } : null);

  // ---- synced sections: a reference's name (its file's), the ones Add section offers
  const syncedName = (id) => live.get(syncedFile(id), '/name') || id;
  const isSyncedView = $derived(docKindOf(file) === 'synced');
  const tiles = $derived.by(() => {
    const here = new Set(sections.map((s) => s?.synced).filter(Boolean));
    return [
      {
        value: '',
        label: 'Empty section',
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

  // Add section: an empty section (or synced section `synced`) after the last one, scrolled into view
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

  // a click selects one section (scrolled to); Ctrl/Cmd+click adds or removes one, Shift+click
  // selects from the one clicked last: several sections (their toolbar: Delete them)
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

  // hover sync: a section card the pointer is over shows its section in the preview
  // (overlay.js), as does a widget's section card (ContentPanel's [data-peek-section]); one
  // hovered in the preview shows its card here (.is-peek)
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
  {#if s.synced}
    {@const name = syncedName(s.synced)}
    <Card
      id={s.id}
      title="Synced · {name}"
      off
      class={['synced-card', ui.peek?.from === 'preview' && ui.peek.id === s.id && 'is-peek']}
      unsaved={live.changedItem(file, '/sections', s.id)}
      selected={ui.selSections.length ? ui.selSections.includes(s.id) : ui.selSection === s.id}
      onselect={(e) => pick(e, s.id)}
    >
      {#snippet bar()}
        <i
          class="fa-solid fa-lock synced-lock"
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
          title="A section of this page's own (a copy): the synced one stays"
          onclick={() => detach(at)}>Detach</Button
        >
      {/snippet}
    </Card>
  {:else}
    <SectionCard
      {live}
      {file}
      {at}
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

{#if !isSyncedView}
  <Button variant="ghost" icon="plus" aria-haspopup="dialog" onclick={openAdd} wide
    >Add section</Button
  >
{/if}

{#if mctx && outside.length}
  <Collapsible key="motion:elements" title="Outside the widgets" name="Fixed elements">
    {#snippet bar()}<span class="count">{outside.length}</span>{/snippet}
    <MotionElements
      {live}
      {bridge}
      {cfg}
      {items}
      {gsap}
      {file}
      sections={tree}
      elements={outside}
      {onlibrary}
    />
  </Collapsible>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  // Fixed elements: how many, quiet in its bar
  .count {
    @include muted;
  }

  // a synced section card's lock: quiet, the bar's small size
  .synced-lock {
    color: var(--c-text-muted);
    font-size: var(--fs-sm);
  }
</style>
