<script>
  import Button from '../controls/Button.svelte';
  import { fileLine } from '../state/media.svelte.js';
  import { fileIcon } from '../../../render/files.js';

  let { label = 'File', own = '', onchange, onclear } = $props();
  const icon = $derived(own ? fileIcon(own) : 'plus');
</script>

<div class={['file-field', !own && 'is-empty']}>
  <button
    type="button"
    class="file-field__thumb"
    aria-label={own ? `Change ${label}: ${own}` : `Choose ${label}`}
    onclick={onchange}
  >
    <i class="fa-solid fa-{icon}" aria-hidden="true"></i>
  </button>
  <span class="file-field__info">
    <span class="file-field__caption">{label}</span>
    <span class="file-field__name" title={own || undefined}>{own || 'No file'}</span>
    {#if own}<span class="file-field__meta">{fileLine(own)}</span>{/if}
  </span>
  <Button
    variant="ghost"
    icon="images"
    aria-label={own ? `Change ${label} in Media` : `Choose ${label} in Media`}
    onclick={onchange}
  />
  {#if own}
    <Button variant="ghost" icon="xmark" aria-label="Remove {label}" onclick={onclear} />
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .file-field {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
  }

  .file-field__thumb {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md) 0 0 var(--radius-md);
    overflow: hidden;
    cursor: pointer;
    color: var(--c-text-quiet);
    background: var(--field-tile);
    font-size: var(--fs-lg);
    transition: background var(--dur-fast);

    &:hover {
      color: var(--c-text);
      background: var(--c-control-hover);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .file-field__info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: var(--lh-16);
  }

  .file-field__caption {
    @include row(var(--space-2));
    @include muted;
    color: var(--c-text-quiet);
  }

  .file-field__caption,
  .file-field__name,
  .file-field__meta {
    @include ellipsis;
  }

  .file-field__name {
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);

    .is-empty & {
      color: var(--c-text-quiet);
      font-weight: var(--fw-regular);
    }
  }

  .file-field__meta {
    @include muted;
    color: var(--c-text-quiet);
  }
</style>
