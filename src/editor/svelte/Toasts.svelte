<script>
  import Button from './Button.svelte';
  import { toasts, dismiss } from './toasts.svelte.js';
  import { editorNames } from '../lib/editor-name.js';

  let box = $state();
  $effect(() => {
    const last = toasts.at(-1)?.id;
    if (!box) return;
    if (box.matches(':popover-open')) box.hidePopover();
    if (last) box.showPopover();
  });
</script>

<section
  class="toasts"
  aria-label="Notifications"
  aria-live="polite"
  popover="manual"
  bind:this={box}
>
  {#each toasts as t (t.id)}
    <p class="toasts__toast toast--{t.kind}">
      {t.text}
      {editorNames(t.files)}
      {t.note}
      {#if t.link}
        <a href={t.link.href} target="_blank" rel="noopener">
          {t.link.label}
          <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>
      {/if}
      {#if t.action}
        <span class="toasts__toast-action"
          ><Button
            label={t.action.label}
            onclick={() => {
              dismiss(t.id);
              t.action.run();
            }}
          /></span
        >
      {/if}
      <Button variant="ghost" icon="xmark" aria-label="Dismiss" onclick={() => dismiss(t.id)} />
    </p>
  {/each}
</section>

<style lang="scss">
  @use '../styles/mixins' as *;

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  .toasts {
    position: fixed;
    inset: auto auto 24px 24px;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: visible;
    color: inherit;
    background: none;
    @include stack(var(--space-2));
    max-width: min(460px, calc(100vw - var(--panel-w) - 72px));
  }

  .toasts__toast {
    position: relative;
    margin: 0;
    padding: var(--space-3) 36px var(--space-3) var(--space-4);
    border-radius: var(--radius-lg);
    animation: fade var(--dur-base);
    @include surface(var(--c-card));
    background: var(--c-card);
    box-shadow:
      inset 0 0 0 1px var(--c-fill-active),
      0 24px 60px -20px var(--c-scrim);

    &--ok {
      box-shadow:
        inset 3px 0 0 var(--c-success),
        inset 0 0 0 1px var(--c-line),
        0 20px 40px -16px var(--black);
    }

    &--error {
      box-shadow:
        inset 3px 0 0 var(--c-error),
        inset 0 0 0 1px var(--c-line),
        0 20px 40px -16px var(--black);
    }
  }

  .toasts__toast-action {
    display: inline-block;
    margin-left: var(--space-2);
    vertical-align: middle;
  }

  .toasts__toast > :global(.button) {
    position: absolute;
    top: 8px;
    right: 8px;
  }
</style>
