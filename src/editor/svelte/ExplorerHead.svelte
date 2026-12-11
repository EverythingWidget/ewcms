<script>
  import Button from './Button.svelte';
  let { title, crumbs = [], sep = '', icon, back = '', onback, onclose } = $props();
</script>

<header class="explorer-head">
  {#if back}
    <Button variant="ghost" icon="arrow-left" aria-label={back} onclick={onback} />
  {/if}
  <div class="explorer-head__main">
    <h3 class={['modal__title', 'explorer-head__title', !crumbs.length && 'is-alone']}>
      {#if icon && !crumbs.length}<i class={['fa-solid', icon, 'explorer-head__icon']} aria-hidden="true"></i>{/if}{title}
    </h3>
    {#if crumbs.length}<nav class="explorer-head__path" aria-label="Where you are">
      <i class={['fa-solid', icon]} aria-hidden="true"></i>
      {#each crumbs as c, i (i)}
        {#if i && sep}<span class="explorer-head__sep" aria-hidden="true">{sep}</span>{/if}
        {#if i === crumbs.length - 1}
          <span class="explorer-head__crumb is-current" aria-current="location">{c.label}</span>
        {:else if c.onclick}
          <button type="button" class="explorer-head__crumb" onclick={c.onclick}>{c.label}</button>
        {:else}
          <span class="explorer-head__crumb">{c.label}</span>
        {/if}
      {/each}
    </nav>{/if}
  </div>
  <Button variant="ghost" icon="xmark" aria-label="Close" title="Close (Esc)" onclick={onclose} />
</header>

<style lang="scss">
  @use '../styles/mixins' as *;

  .explorer-head {
    grid-column: 1 / -1;
    @include row(var(--space-3));
    padding: 20px var(--space-5) var(--space-4);
    border-bottom: 1px solid transparent;
  }

  .explorer-head__icon {
    margin-right: var(--space-2);
    font-size: 0.8em;
  }

  .explorer-head__main {
    flex: 1;
    min-width: 0;

    .explorer-head__title {
      margin: 0 0 var(--space-1);
    }

    .explorer-head__title.is-alone {
      margin-bottom: 0;
    }
  }

  .explorer-head__path {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--space-1);
    @include muted;
    line-height: var(--lh-16);

    > i {
      margin-right: var(--space-1);
    }
  }

  .explorer-head__crumb {
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-quiet);

    &.is-current {
      color: var(--c-text);
    }
  }

  button.explorer-head__crumb {
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--c-text-faint);
    text-underline-offset: 4px;

    &:hover {
      color: var(--c-text);
    }

    &:focus-visible {
      outline: none;
      color: var(--c-text);
      box-shadow: 0 1px 0 var(--c-accent);
    }
  }

  .explorer-head__sep {
    color: var(--c-text-faint);
  }
</style>
