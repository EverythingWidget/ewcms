<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import { animEditorFormSchema, motionGroupsFormSchema } from '../../forms/panels.js';
  import { ui, clearAnim } from '../state/ui.svelte.js';
  import { GENERIC_TYPES, animModel, keepFor, layerPtr } from '../../lib/motion-model.js';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge, cfg, items, gsap, onlibrary, file, sections } = $props();

  const sel = ui.anim;
  const base = $derived.by(() => {
    for (const s of sections)
      for (const widget of s.widgets)
        if (widget.id === sel.owner) return `/sections/${s.at}/widgets/${widget.j}`;
    return null;
  });
  const element = $derived.by(() => {
    return base ? live.get(file, `${base}/motion/elements`)?.[sel.id] : undefined;
  });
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

  const scrolled = () => Math.round(bridge.scrubProgress(sel.el) * 100);
  let progress = $state(scrolled());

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
  const animSchema = $derived(
    ptr()
      ? animEditorFormSchema(
          fileOf(),
          ptr(),
          m.animationName,
          animations.map(([name, p]) => [name, name, { hint: p.type }]),
        )
      : null,
  );
  const groupsSchema = $derived(
    ptr() ? motionGroupsFormSchema(live, { file: fileOf(), ptr: ptr(), m, scope }) : null,
  );
</script>

<div class="anim-editor__head">
  <Button icon="arrow-left" aria-label="Back to the elements" title="Back to the elements" onclick={clearAnim} />
  <h3 class="anim-editor__title">{sel.id}</h3>
</div>

<div class="anim-editor__actions">
  <Button icon="play" onclick={() => bridge.replay(sel.el)}>Replay</Button>
  <Field
    class="anim-editor__scroll"
    label="Scroll"
    type="slider"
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

<div class="anim-editor__scope">
  <SegmentedControl
    label="Edits apply to"
    options={scopes.map(([value, text, title]) => ({ value, text, title }))}
    value={scope}
    onchange={(s) => (sel.scope = s)}
  >
    {#snippet content(o)}
      {o.text}
      {#if o.value === 'target'}<span class="anim-editor__scope-id">“{sel.id}”</span>{/if}
    {/snippet}
  </SegmentedControl>
  <Hint flush>Edits apply to: {scopes.find((s) => s[0] === scope)[2]}.</Hint>
</div>

{#if animSchema}
  <Form schema={animSchema} {live} transient context={{ setAnimation }} />
{/if}
<div class="anim-editor__anim-actions">
  <span class="anim-editor__src" data-src={m.own.animation ? 'element' : 'target'}
    >{m.own.animation ? 'widget' : 'all'}</span
  >
  {#if scope === 'element' && m.own.animation}
    <Button
      variant="ghost"
      icon="rotate-left"
      aria-label="Use the animation of all &quot;{sel.id}&quot;"
      onclick={removeAnimation}
    />
  {/if}
  <Button
    variant="ghost"
    icon="pen-to-square"
    aria-label="Edit {m.animationName} in Animations"
    onclick={() => onlibrary(m.animationName)}
  />
</div>
{#if groupsSchema}
  <Form schema={groupsSchema} {live} transient context={{ gsap }} />
{/if}
{#if hasOverrides}
  <Button
    variant="danger"
    onclick={() =>
      live.store.remove(file, layerPtr(m, sel, 'element', base), {
        keep: keepFor('element'),
        source: 'motion-structure',
      })}
  >
    Remove all overrides of this widget’s elements
  </Button>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .anim-editor__head {
    @include stack(var(--space-3));
    margin-bottom: var(--space-3);
    justify-items: start;
  }

  .anim-editor__title {
    margin: 0;
    font-family: var(--f-display);
    font-weight: var(--fw-regular);
    font-size: var(--fs-3xl);
    line-height: 1;
  }

  .anim-editor__actions {
    @include row(var(--space-3));
    align-items: end;
    margin-bottom: var(--space-4);
  }

  :global(.anim-editor__scroll) {
    flex: 1;
    min-width: 0;
    margin-bottom: 0;
  }

  .anim-editor__src {
    @include label-caps;
    line-height: var(--lh-12);
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-pill);
    color: var(--c-text-faint);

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

  .anim-editor__scope {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-bottom: var(--space-4);

    .anim-editor__scope-id {
      text-transform: none;
    }
  }
</style>
