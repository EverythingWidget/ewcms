<!--
  Add widget: a modal of the widget types, a tile each (a sketch of the widget, its icon, name and
  one line, all from the registry). The pointer or the arrow keys pick one (a 2px accent ring:
  nothing moves), Enter or a click adds it, Esc or the backdrop closes.
  Mounted once in App.svelte; a section's dashed Add widget button (SectionsList.svelte, the
  template editor's) opens it with openWidgets({ at, types, onpick }) (modals.svelte.js), which
  appends the widget to that section and opens it.
    at      the section index the widget goes to
    types   [{ value, label, icon, line, sketch }] the widget types on offer (the registry's)
    onpick  (type, at) => …
    title, crumb, hint  optional: the head's title and crumb, the hint (Add section's own)
    thumbs  false: tiles without the sketch area (Add section: Empty section, the synced ones)
  Add section (SectionsList.svelte) opens the same dialog with its own tiles.
-->
<script module>
  const COLS = 5;
  // a sketch with no drawing: two plain lines
  const PLAIN = ['w70 h8', 'w50 h4'];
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
  const at = $derived(args?.at ?? 0); // the section the widget goes to
  // the same dialog adds a section (SectionsList: Add section): its own title, crumb and hint,
  // and tiles without a sketch area (thumbs false)
  const title = $derived(args?.title ?? `Add widget to Section ${at + 1}`);
  const crumb = $derived(args?.crumb ?? 'after its last widget');
  const hint = $derived(args?.hint ?? `Click or Enter adds it to Section ${at + 1} · arrows pick`);
  const thumbs = $derived(args?.thumbs ?? true);
  const types = $derived(args?.types || []);

  /** Shown (openWidgets): on the first tile. */
  async function onopen() {
    active = 0;
    await tick();
    dialog.querySelectorAll('.widgets-tile')[0]?.focus();
  }

  function pick(t) {
    const { onpick } = args;
    closeModal('widgets');
    onpick(t.value, at);
  }

  async function focusTile() {
    await tick();
    dialog.querySelectorAll('.widgets-tile')[active]?.focus();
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
</script>

<!-- a widget's sketch: grey shapes, 2:1; `name` is its definition's `sketch` (not its type), the
  drawing that type's (its definition's `drawing`, src/widgets/index.js), else two plain lines -->
{#snippet sketch(name)}
  <span class="widgets-sk widgets-sk--{name}" aria-hidden="true">
    {#each widgetType(name)?.drawing ?? PLAIN as shape, i (i)}
      {#if typeof shape === 'string'}<b class={shape}></b>
      {:else}<span class="g g{shape.grid}"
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
  <div class="widgets-body">
    <ul class="widgets-tiles" role="listbox" aria-label="Widget types">
      {#each types as t, i (t.value)}
        <li role="presentation">
          <button
            type="button"
            role="option"
            aria-selected={i === active}
            class={['widgets-tile', i === active && 'is-active']}
            tabindex={i === active ? 0 : -1}
            onpointerenter={() => (active = i)}
            onfocus={() => (active = i)}
            onclick={() => pick(t)}
          >
            {#if thumbs}{@render sketch(t.sketch)}{/if}
            <span class="widgets-tile__name"
              ><i class="fa-solid fa-{t.icon}" aria-hidden="true"></i>{t.label}</span
            >
            <span class="widgets-tile__line">{t.line || ''}</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
  <footer class="widgets-foot">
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

  .widgets-body {
    @include stack(var(--space-3));
    align-content: start;
    padding: var(--space-4);
    overflow: auto;
  }

  .widgets-foot {
    @include row(var(--space-3));
    justify-content: space-between;
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid var(--c-line);
  }

  .widgets-tiles {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // the picked one: a ring (a shadow), so nothing moves or grows
  .widgets-tile {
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

  .widgets-tile__name {
    @include row(var(--space-2));
    margin-top: var(--space-1);
    font-weight: 500;

    i {
      width: 16px;
      color: var(--c-accent);
      text-align: center;
    }
  }

  .widgets-tile__line {
    min-height: 32px;
    @include muted;
    line-height: 16px;
  }

  .widgets-sk {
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

    .w40 {
      width: 40%;
    }
    .w50 {
      width: 50%;
    }
    .w60 {
      width: 60%;
    }
    .w70 {
      width: 70%;
    }
    .w90 {
      width: 90%;
    }
    .h4 {
      height: 4px;
    }
    .h8 {
      height: 8px;
    }
    .h12 {
      height: 12px;
    }
    .h16 {
      height: 16px;
    }

    .img {
      flex: 1;
      width: 100%;
    }

    .box {
      background: none;
      box-shadow: inset 0 0 0 1px var(--c-fill-active);
    }

    .pill {
      align-self: center;
      width: 40%;
      height: 16px;
      border-radius: 999px;
    }

    .g {
      @include stack(4px);
      height: 100%;

      b {
        height: 100%;
      }
    }

    .g3 {
      grid-template-columns: repeat(3, 1fr);
    }

    .sc {
      position: absolute;
      width: 16%;
      aspect-ratio: 3 / 4;
    }

    .s1 {
      top: 12%;
      left: 8%;
    }
    .s2 {
      top: 8%;
      right: 10%;
    }
    .s3 {
      bottom: 8%;
      left: 40%;
    }

    .mid {
      position: relative;
      align-self: center;
      background: var(--c-text-faint);
    }
  }
</style>
