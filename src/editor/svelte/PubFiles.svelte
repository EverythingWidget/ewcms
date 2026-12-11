<script>
  import { plural } from '../lib/format.js';
  import { formatBytes, groupFiles } from '../lib/publish-list.js';

  let { files } = $props();

  const LETTERS = { new: 'A', deleted: 'D' };
  const groups = $derived(groupFiles(files));
</script>

<div class="pub-files">
  {#each groups as g (g.group)}
    <p class="pub-files__group">{g.label} <span class="muted">· {plural(g.files.length, 'file')}</span></p>
    <ul class="list">
      {#each g.files as f (f.path)}
        <li class="pub-files__file">
          <span class={['pub-files__file-st', `is-${f.status}`]}>{LETTERS[f.status] || 'M'}</span>
          <code>{f.path}</code>
          {#if f.name || f.note}
            <span class="muted">· {plural(f.changes || 1, 'change')}{f.note || ''}</span>
          {:else if f.status === 'deleted'}
            <span class="muted">· deleted</span>
          {/if}
          {#if f.bytes !== undefined}
            <span class="pub-files__file-stat muted">{formatBytes(f.bytes)}</span>
          {:else if f.added !== undefined}
            <span class="pub-files__file-stat"
              ><span class="pub-files__add">+{f.added}</span> <span class="pub-files__del">−{f.removed}</span></span
            >
          {/if}
        </li>
      {/each}
    </ul>
  {/each}
</div>

<style lang="scss">
  .pub-files {
    margin-bottom: var(--space-4);
  }

  .pub-files__group {
    margin: var(--space-3) 0 var(--space-1);
    font-weight: var(--fw-medium);

    &:first-child {
      margin-top: 0;
    }
  }

  .pub-files__file {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0 var(--space-2);

    code {
      color: var(--c-text);
      overflow-wrap: anywhere;
    }
  }

  .pub-files__file-st {
    width: 16px;
    flex: none;
    font-weight: var(--fw-medium);
    color: var(--c-warning);

    &.is-new {
      color: var(--c-success);
    }

    &.is-deleted {
      color: var(--c-error);
    }
  }

  .pub-files__file-stat {
    margin-inline-start: auto;
    font-size: var(--fs-sm);

    .pub-files__add {
      color: var(--c-success);
    }

    .pub-files__del {
      color: var(--c-error);
    }
  }
</style>
