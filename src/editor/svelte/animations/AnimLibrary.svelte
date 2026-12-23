<script>
  import Button from '../controls/Button.svelte';
  import { tick } from 'svelte';
  import Form from '../fields/Form.svelte';
  import Select from '../controls/Select.svelte';
  import {
    addMotionProp,
    motionAddOptions,
    motionGroupsFormSchema,
  } from '../../forms/panels.js';
  import { ui } from '../state/ui.svelte.js';
  import { animationOf, layerPtr, animationModel } from './motion.js';
  import ListItem from '../controls/ListItem.svelte';
  import Hint from '../controls/Hint.svelte';
  import { ANIMATIONS } from '../../../render/content/files.js';

  let { live, bridge, cfg, items, sections = [], gsap } = $props();

  let root = $state();
  const names = $derived(Object.keys(cfg.animations));
  const name = $derived(names.includes(ui.library.name) ? ui.library.name : '');
  const m = $derived(name && animationModel(cfg, name));

  const onPage = (n) => [
    ...sections.flatMap((s) => s.widgets).filter((widget) => widget.animation === n && widget.el),
    ...items.filter((it) => animationOf(cfg, it) === n),
  ];
  const targets = (n) => Object.keys(cfg.targets).filter((t) => cfg.targets[t].animation === n);
  const count = (n, what, many = `${what}s`) => `${n} ${n === 1 ? what : many}`;
  const uses = $derived(name ? onPage(name) : []);

  async function goTo(next) {
    const from = name;
    ui.library.name = next;
    if (next) ui.sections['animations:motion'] = true;
    await tick();
    const back = from && root.querySelector(`[data-name="${CSS.escape(from)}"]`);
    (back || root.querySelector('.anim-library__head button, .list-item__main'))?.focus();
  }

  const replay = () => bridge.replay(uses[0]?.el);
  const ptr = $derived(name ? layerPtr(m, null, 'animation') : '');
  const groupsSchema = $derived(
    name ? motionGroupsFormSchema(live, { file: ANIMATIONS, ptr, m, scope: 'animation' }) : null,
  );
  const add = (which, prop) =>
    addMotionProp(live, { file: ANIMATIONS, ptr, m, scope: 'animation', which, prop });
</script>

<div class="anim-library" bind:this={root}>
  <header class="anim-library__head">
    {#if name}
      <Button
        icon="arrow-left"
        aria-label="Back to the animations"
        title="Back to the animations"
        onclick={() => goTo('')}
      />
    {/if}
    <h3 class="anim-library__title">{name || 'Animations'}</h3>
    <span class="anim-library__path">Saved animations for this site</span>
  </header>

  {#if !name}
    <ul class="list" aria-label="Animations">
      {#each names as n (n)}
        <li>
          <ListItem
            icon="wand-magic-sparkles"
            name={n}
            meta="{cfg.animations[n].type} · {count(onPage(n).length, 'use')} on this page · {count(
              targets(n).length,
              'data-anim name',
            )}"
            go
            data-name={n}
            onclick={() => goTo(n)}
          />
        </li>
      {/each}
    </ul>
  {:else}
    <div class="anim-library__info">
      <Hint flush class="anim-library__text">
        Type {m.type}. Used by {count(uses.length, 'widget or element', 'widgets or elements')} on this
        page and by {targets(name).join(', ') || 'no data-anim name'} on the site. Widgets, elements and
        names can set their own timing only.
      </Hint>
      <Button
        icon="play"
        title="Play the page’s animations again"
        disabled={!uses.length}
        onclick={replay}
      >
        Replay
      </Button>
    </div>
    {#key name}
      {#if groupsSchema}
        <Form
          schema={groupsSchema}
          {live}
          transient
          context={{ gsap }}
          slots={{ fromAdd, toAdd }}
        />
      {/if}
    {/key}
  {/if}
</div>

{#snippet fromAdd()}
  <Select
    aria-label="Add a property"
    value=""
    placeholder="+ Property"
    options={motionAddOptions(m, 'from').map(([value, label]) => ({ value, label }))}
    onchange={(k) => k && add('from', k)}
  />
{/snippet}

{#snippet toAdd()}
  <Select
    aria-label="Add a property"
    value=""
    placeholder="+ Property"
    options={motionAddOptions(m, 'to').map(([value, label]) => ({ value, label }))}
    onchange={(k) => k && add('to', k)}
  />
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .anim-library {
    @include stack(var(--space-3));
  }

  .anim-library__head {
    display: grid;
    align-items: center;
    grid-template-columns: min-content 1fr;
    grid-template-areas:
      '. title'
      '. path';
    gap: var(--space-1) var(--space-2);
  }

  .anim-library__title {
    grid-area: title;
    margin: 0;
    font-size: var(--fs-xl);
    font-weight: var(--fw-medium);
    line-height: var(--lh-24);
  }

  .anim-library__path {
    grid-area: path;
    @include muted;
  }

  .anim-library__info {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
    margin-bottom: var(--space-2);

    :global(.anim-library__text) {
      flex: 1;
    }
  }
</style>
