<script>
  import Button from '../controls/Button.svelte';
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import { fallback, imageLine, thumbUrl, media } from '../state/media.svelte.js';
  import { imageKeys, imageName } from '../../lib/editor-name.js';

  let {
    label,
    own = '',
    fallbackImage = '',
    fallbackNote = '',
    asDefault = false,
    inner = false,
    bare = false,
    grab = null,
    remove = null,
    onchange,
    onclear,
  } = $props();
</script>

<div class={['image-field', !own && 'is-empty', asDefault && 'is-default']}>
  <button
    type="button"
    class={['image-field__thumb', grab && 'is-grab']}
    aria-label={own
      ? `Change ${label}: ${imageName(own, imageKeys(media))}`
      : `Choose ${label}`}
    title={grab ? 'Drag to move (Alt+↑/↓), click to change' : undefined}
    aria-keyshortcuts={grab ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
    onpointerdown={grab}
    onclick={onchange}
  >
    {#if own}
      <img src={thumbUrl(own)} alt="" draggable="false" {@attach fallback(own)} />
      {#if media.busy[own] !== undefined}
        <BusyIndicator overlay />
      {/if}
    {:else if fallbackImage}
      <img
        class="image-field__fallback"
        src={thumbUrl(fallbackImage)}
        alt=""
        draggable="false"
        {@attach fallback(fallbackImage)}
      />
    {:else}
      <i class="fa-solid fa-plus" aria-hidden="true"></i>
    {/if}
  </button>
  <span class="image-field__info">
    {#if inner && !bare}<span class="image-field__caption">{label}</span>{/if}
    <span
      class="image-field__name"
      title={own ? imageName(own, imageKeys(media)) : undefined}
      >{own
        ? imageName(own, imageKeys(media))
        : fallbackImage
          ? imageName(fallbackImage, imageKeys(media))
          : asDefault
            ? 'No default image'
            : 'No image'}</span
    >
    {#if own}<span class="image-field__meta">{imageLine(own)}</span>{/if}
    {#if !own && fallbackImage && fallbackNote}
      <span class="image-field__meta image-field__meta--wrap">{fallbackNote}</span>
    {/if}
  </span>
  <Button
    variant="ghost"
    icon="images"
    aria-label={own ? `Change ${label} in Media` : `Choose ${label} in Media`}
    onclick={onchange}
  />
  {#if remove || own}
    <Button
      variant="ghost"
      icon="xmark"
      aria-label="Remove {label}"
      onclick={remove ?? onclear}
    />
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .image-field {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
  }

  .image-field__thumb {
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

    &.is-grab {
      cursor: grab;
    }

    &:hover {
      color: var(--c-text);
      background: var(--c-control-hover);
    }

    &:hover img {
      filter: brightness(1.15);
    }

    &:focus-visible,
    :global(.is-selected) & {
      @include focus-ring;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      -webkit-user-drag: none;
    }
  }

  .image-field__info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: var(--lh-16);
  }

  .image-field__caption {
    @include row(var(--space-2));
    @include muted;
    color: var(--c-text-quiet);
  }

  .image-field__caption,
  .image-field__name,
  .image-field__meta {
    @include ellipsis;
  }

  .image-field__meta--wrap {
    overflow: visible;
    white-space: normal;
    text-overflow: clip;
  }

  .image-field__name {
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);

    .is-empty & {
      color: var(--c-text-quiet);
      font-weight: var(--fw-regular);
    }
  }

  .image-field__fallback {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: var(--o-dim);
  }

  .image-field__meta {
    @include muted;
    color: var(--c-text-quiet);
  }

  .image-field.is-default :is(.image-field__thumb img, .image-field__name) {
    opacity: var(--o-dim);
  }
</style>
