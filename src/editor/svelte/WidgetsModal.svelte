<script module>
  const COLS = 5;
  const PLAIN = ['width-70 height-8', 'width-50 height-4'];
</script>

<script>
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { tick } from 'svelte';
  import Button from './Button.svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import { argsOf, closeModal, modal } from './modals.svelte.js';
  import { widgetType } from '../../widgets/index.js';
  import Hint from './Hint.svelte';

  let dialog = $state();
  let active = $state(0);
  const args = $derived(argsOf('widgets'));
  const at = $derived(args?.at ?? 0);
  const title = $derived(args?.title ?? `Add widget to Section ${at + 1}`);
  const crumb = $derived(args?.crumb ?? 'after its last widget');
  const hint = $derived(args?.hint ?? `Click or Enter adds it to Section ${at + 1} · arrows pick`);
  const thumbs = $derived(args?.thumbs ?? true);
  const types = $derived(args?.types || []);

  async function onopen() {
    active = 0;
    await tick();
    dialog.querySelectorAll('.widgets-modal__tile')[0]?.focus();
  }

  function pick(t) {
    const { onpick } = args;
    closeModal('widgets');
    onpick(t.value, at);
  }

  async function focusTile() {
    await tick();
    dialog.querySelectorAll('.widgets-modal__tile')[active]?.focus();
  }

  function onkeydown(e) {
    const n = types.length;
    if (!n) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key];
    if (step) {
      e.preventDefault();
      const next = active + step;
      if (next < 0 || next >= n) return;
      active = next;
      focusTile();
    }
  }
  const shapeClasses = (tokens) => tokens.split(' ').map((t) => `widgets-modal__shape--${t}`);
</script>

{#snippet sketch(name)}
  <span class="widgets-modal__sketch widgets-modal__sketch--{name}" aria-hidden="true">
    {#each widgetType(name)?.drawing ?? PLAIN as shape, i (i)}
      {#if typeof shape === 'string'}<b class={shapeClasses(shape)}></b>
      {:else}<span class={shapeClasses(`row row-${shape.grid}`)}
          >{#each Array(shape.grid) as _, k (k)}<b></b>{/each}</span
        >
      {/if}
    {/each}
  </span>
{/snippet}

<dialog
  class="modal__box widgets-modal"
  aria-label={title}
  bind:this={dialog}
  {@attach closeOnOutsideClick}
  {@attach modal('widgets', { onopen })}
  {onkeydown}
>
  <ExplorerHead
    {title}
    icon="fa-plus"
    crumbs={[{ label: crumb }]}
    onclose={() => closeModal('widgets')}
  />
  <div class="widgets-modal__body">
    <ul class="widgets-modal__tiles" role="listbox" aria-label="Widget types">
      {#each types as t, i (t.value)}
        <li role="presentation">
          <button
            type="button"
            role="option"
            aria-selected={i === active}
            class={['widgets-modal__tile', i === active && 'is-active']}
            tabindex={i === active ? 0 : -1}
            onpointerenter={() => (active = i)}
            onfocus={() => (active = i)}
            onclick={() => pick(t)}
          >
            {#if thumbs}{@render sketch(t.sketch)}{/if}
            <span class="widgets-modal__tile-name"
              ><i class="fa-solid fa-{t.icon}" aria-hidden="true"></i>{t.label}</span
            >
            <span class="widgets-modal__tile-line">{t.line || ''}</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
  <footer class="widgets-modal__foot">
    <Hint flush>{hint}</Hint>
    <Button onclick={() => closeModal('widgets')}>Cancel</Button>
  </footer>
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  dialog.widgets-modal {
    width: min(1000px, 92vw);
    height: min(540px, calc(100vh - 48px));
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    padding: 0;
    overflow: hidden;

    &:not([open]) {
      display: none;
    }
  }

  .widgets-modal__body {
    @include stack(var(--space-3));
    align-content: start;
    padding: var(--space-4);
    overflow: auto;
  }

  .widgets-modal__foot {
    @include row(var(--space-3));
    justify-content: space-between;
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid var(--c-line);
  }

  .widgets-modal__tiles {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .widgets-modal__tile {
    @include stack(var(--space-1));
    width: 100%;
    padding: var(--space-2) var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--c-control);
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: var(--c-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &.is-active {
      box-shadow: 0 0 0 2px var(--c-accent);
    }

    &:focus-visible {
      outline: none;
    }
  }

  .widgets-modal__tile-name {
    @include row(var(--space-2));
    margin-top: var(--space-1);
    font-weight: 500;

    i {
      width: 16px;
      color: var(--c-accent);
      text-align: center;
    }
  }

  .widgets-modal__tile-line {
    min-height: 32px;
    @include muted;
    line-height: 16px;
  }

  .widgets-modal__sketch {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    aspect-ratio: 2 / 1;
    padding: 8px 12px;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--c-surface);

    b {
      display: block;
      border-radius: 1px;
      background: var(--c-fill-active);
    }

    .widgets-modal__shape--width-40 {
      width: 40%;
    }
    .widgets-modal__shape--width-50 {
      width: 50%;
    }
    .widgets-modal__shape--width-60 {
      width: 60%;
    }
    .widgets-modal__shape--width-70 {
      width: 70%;
    }
    .widgets-modal__shape--width-90 {
      width: 90%;
    }
    .widgets-modal__shape--height-4 {
      height: 4px;
    }
    .widgets-modal__shape--height-8 {
      height: 8px;
    }
    .widgets-modal__shape--height-12 {
      height: 12px;
    }
    .widgets-modal__shape--height-16 {
      height: 16px;
    }

    .widgets-modal__shape--image {
      flex: 1;
      width: 100%;
    }

    .widgets-modal__shape--box {
      background: none;
      box-shadow: inset 0 0 0 1px var(--c-fill-active);
    }

    .widgets-modal__shape--pill {
      align-self: center;
      width: 40%;
      height: 16px;
      border-radius: 999px;
    }

    .widgets-modal__shape--row {
      @include stack(4px);
      height: 100%;

      b {
        height: 100%;
      }
    }

    .widgets-modal__shape--row-3 {
      grid-template-columns: repeat(3, 1fr);
    }

    .widgets-modal__shape--scatter {
      position: absolute;
      width: 16%;
      aspect-ratio: 3 / 4;
    }

    .widgets-modal__shape--scatter-1 {
      top: 12%;
      left: 8%;
    }
    .widgets-modal__shape--scatter-2 {
      top: 8%;
      right: 10%;
    }
    .widgets-modal__shape--scatter-3 {
      bottom: 8%;
      left: 40%;
    }

    .widgets-modal__shape--centered {
      position: relative;
      align-self: center;
      background: var(--c-text-faint);
    }
  }
</style>
