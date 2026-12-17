<script>
  import Button from '../controls/Button.svelte';
  import { ANIMATIONS, contentPath } from '../../../render/files.js';
  import { tick } from 'svelte';
  import MotionGroups from './MotionGroups.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { animationOf, layerPtr, animationModel } from './motion.js';
  import Hint from '../controls/Hint.svelte';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import animationForm from '../../forms/animation.form.schema.json';

  let { live, bridge, cfg, items, sections = [], gsap } = $props();

  // one library animation is an inline form on the one Form, from its declared schema; its bespoke
  // fields are the children, so it saves the same animations.json as before (#175 Part 4d). The
  // place (at=animations, ui.library.name) tells the form in the URL, so the Form is transient.
  const SCHEMA = readFormSchema(animationForm);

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
    await tick();
    const back = from && root.querySelector(`[data-name="${CSS.escape(from)}"]`);
    (back || root.querySelector('.anim-library__head button, .anim-library__item'))?.focus();
  }

  const replay = () => bridge.replay(uses[0]?.el);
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
    <span class="anim-library__path">{contentPath(ANIMATIONS)}</span>
  </header>

  {#if !name}
    <ul class="list" aria-label="Animations">
      {#each names as n (n)}
        <li>
          <button type="button" class="anim-library__item" data-name={n} onclick={() => goTo(n)}>
            <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
            <span>{n}</span>
            <span class="anim-library__meta">
              {cfg.animations[n].type} &middot; {count(onPage(n).length, 'use')} on this page &middot;
              {count(targets(n).length, 'data-anim name')}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <Form schema={SCHEMA} {live} at="animations" transient>
      <div class="anim-library__info">
        <Hint flush class="anim-library__text">
          Type {m.type}. Used by {count(uses.length, 'widget or element', 'widgets or elements')} on this
          page and by {targets(name).join(', ') || 'no data-anim name'} on the site. Widgets, elements
          and names can set their own timing only.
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
        <MotionGroups
          {live}
          {gsap}
          {m}
          scope="animation"
          ptr={layerPtr(m, null, 'animation')}
          key="library"
        />
      {/key}
    </Form>
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .anim-library,
  .anim-library > :global(.form) {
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

  .anim-library__item {
    width: 100%;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-2) var(--space-3);
    line-height: var(--lh-16);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--c-fill-hover);
    text-align: left;
    cursor: pointer;
    color: var(--c-text);

    i {
      grid-row: 1 / 3;
      color: var(--c-text-quiet);
    }

    &:hover {
      background: var(--c-fill-active);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .anim-library__meta {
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
