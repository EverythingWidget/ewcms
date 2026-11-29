<!--
  One animated element (ui.anim, opened from its row in the Sections tab's tree: MotionElements.svelte):
  replay and scroll it, pick where edits go (this widget's elements with its data-anim name, the
  widget's motion.elements in the page file; or every element with that name), its animation, and its timing (a Custom switch per field, MotionGroups).
  What the animation does is shown read-only: it is edited in the Animations library (Animations > Motion)
  (AnimLibrary.svelte). Older overrides of those values get a notice: move them into the
  animation, or drop them.
  (In code and animations.json an animation is a "animation".)
  MotionElements creates a new one for every element opened; closing it (Elements, its row again)
  stops the page's animations again for arranging (a Replay played them).
-->
<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import MotionGroups from './MotionGroups.svelte';
  import Select from './Select.svelte';
  import { ui, clearAnim } from './ui.svelte.js';
  import { GENERIC_TYPES, animModel, keepFor, layerPtr } from './motion.js';
  import { ANIMATIONS } from '../../render/files.js';
  import SegmentedControl from './SegmentedControl.svelte';
  import Hint from './Hint.svelte';

  // cfg: animations.json as edited; items: the page's animated elements; gsap: the preview's;
  // onlibrary(name): open the Animations library (Animations > Motion) at that animation;
  // file, sections: the page file and its sections (page-motion.js motionSections), to find the
  // element's widget
  let { live, bridge, cfg, items, gsap, onlibrary, file, sections } = $props();

  const sel = ui.anim; // { el, id, key, owner, scope }
  // its widget in the page file: /sections/<i>/widgets/<j> (null: outside the widgets)
  const base = $derived.by(() => {
    for (const s of sections)
      for (const widget of s.widgets)
        if (widget.id === sel.owner) return `/sections/${s.at}/widgets/${widget.j}`;
    return null;
  });
  const element = $derived.by(() => {
    return base ? live.get(file, `${base}/motion/elements`)?.[sel.id] : undefined;
  });
  // where edits go: picked, else this widget's elements when they have values, else All
  const scope = $derived(sel.scope || (element ? 'element' : 'target'));
  const m = $derived(animModel(cfg, sel, element));
  const sameTarget = $derived(items.filter((x) => x.id === sel.id).length);
  const sameWidget = $derived(
    items.filter(
      (x) => x.id === sel.id && x.el.closest('[data-widget]')?.dataset.widget === sel.owner,
    ).length,
  );
  const scopes = $derived([
    ...(base
      ? [['element', 'This widget', `The "${sel.id}" elements of this widget (${sameWidget})`]]
      : []),
    [
      'target',
      'All',
      `Every data-anim="${sel.id}" element on the site (${sameTarget} on this page)`,
    ],
  ]);
  const animations = $derived(
    Object.entries(cfg.animations).filter(
      ([name, p]) => GENERIC_TYPES.has(p.type) || name === m.animationName,
    ),
  );
  const hasOverrides = $derived(Object.keys(m.own).length > 0);

  // Scroll position of the element in the preview, 0-100 (read once, when it is picked).
  const scrolled = () => Math.round(bridge.scrubProgress(sel.el) * 100);
  let progress = $state(scrolled());

  // closed: the page's animations stop again for arranging (a Replay played them)
  $effect(() => () => bridge.settle?.());

  const ptr = () => layerPtr(m, sel, scope, base);
  const fileOf = () => (scope === 'element' ? file : ANIMATIONS);
  const removeAnimation = () =>
    live.store.remove(fileOf(), `${ptr()}/animation`, {
      keep: keepFor(scope),
      source: 'motion-structure',
    });
  function setAnimation(name) {
    if (scope === 'element' && name === m.target.animation) removeAnimation();
    else
      live.store.set(fileOf(), `${ptr()}/animation`, name, {
        keep: keepFor(scope),
        source: 'motion-structure',
      });
  }
</script>

<div class="msel__head">
  <Button size="small" icon="arrow-left" onclick={clearAnim}>Elements</Button>
  <h3 class="msel__title">{sel.id}</h3>
</div>

<div class="msel__actions">
  <Button size="small" icon="play" onclick={() => bridge.replay(sel.el)}>Replay</Button>
  <Field
    class="msel__scroll"
    label="Scroll"
    type="number"
    unit="%"
    min={0}
    max={100}
    step={0.5}
    value={progress}
    onvalue={(v) => {
      progress = v;
      bridge.scrubTo(sel.el, v / 100);
    }}
  />
</div>

<div class="scope">
  <SegmentedControl
    label="Edits apply to"
    options={scopes.map(([value, text, title]) => ({ value, text, title }))}
    value={scope}
    onchange={(s) => (sel.scope = s)}
  >
    {#snippet content(o)}
      {o.text}
      {#if o.value === 'target'}<span class="scope__id">“{sel.id}”</span>{/if}
    {/snippet}
  </SegmentedControl>
  <Hint flush>Edits apply to: {scopes.find((s) => s[0] === scope)[2]}.</Hint>
</div>

<Field class="mf" label="Animation">
  {#snippet actions()}
    <span class="anim__src" data-src={m.own.animation ? 'element' : 'target'}
      >{m.own.animation ? 'widget' : 'all'}</span
    >
    {#if scope === 'element' && m.own.animation}
      <Button
        size="small"
        icon="rotate-left"
        iconOnly
        label="Use the animation of all &quot;{sel.id}&quot;"
        onclick={removeAnimation}
      />
    {/if}
    <!-- like a grid's Source edit button: the animation's own values, in the library -->
    <Button
      size="small"
      icon="pen-to-square"
      iconOnly
      label="Edit {m.animationName} in Animations"
      onclick={() => onlibrary(m.animationName)}
    />
  {/snippet}
  <Select
    aria-label="Animation"
    value={m.animationName}
    options={animations.map(([name, p]) => ({ value: name, label: name, hint: p.type }))}
    onchange={setAnimation}
  />
</Field>
<MotionGroups {live} {gsap} {m} {scope} file={fileOf()} ptr={ptr()} />
{#if hasOverrides}
  <Button
    variant="danger"
    size="small"
    onclick={() =>
      live.store.remove(file, layerPtr(m, sel, 'element', base), {
        keep: keepFor('element'),
        source: 'motion-structure',
      })}
  >
    Remove all overrides of this widget's elements
  </Button>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .msel__head {
    @include stack(var(--space-1));
    margin-bottom: var(--space-3);
    justify-items: start;
  }

  .msel__title {
    margin: var(--space-2) 0 0;
    font-family: var(--f-display);
    font-weight: 400;
    font-size: var(--fs-3xl);
    line-height: 1;
  }

  .msel__actions {
    @include row(var(--space-3));
    align-items: end;
    margin-bottom: var(--space-4);
  }

  :global(.msel__scroll) {
    flex: 1;
    min-width: 0;
    margin-bottom: 0;
  }

  // where the animation is set: this widget's, or all with that name
  .anim__src {
    font-size: var(--fs-xs);
    line-height: 12px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-pill);
    color: var(--c-text-faint);
    box-shadow: inset 0 0 0 1px var(--c-line);

    &[data-src='element'] {
      color: var(--c-on-light);
      background: var(--c-link);
      box-shadow: none;
    }

    &[data-src='target'] {
      color: var(--c-link);
      box-shadow: inset 0 0 0 1px var(--blue-300-a40);
    }
  }

  .scope {
    margin-bottom: var(--space-4);

    // the data-anim name as written in the HTML (the tab's other text is uppercase)
    &__id {
      text-transform: none;
    }

    :global(.seg) {
      margin-bottom: var(--space-2);
    }
  }
</style>
