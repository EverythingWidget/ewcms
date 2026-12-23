<script>
  import Button from '../controls/Button.svelte';
  import Dialog from './Dialog.svelte';
  import { finishUpdate, later, startUpdate, upd, updating } from '../state/update.svelte.js';

  const info = $derived(upd.info);
  const phase = $derived(upd.phase);
  const job = $derived(upd.job);
  const changes = $derived(phase === 'done' ? job.changes || [] : info?.changes || []);
  const offer = $derived(phase === 'offer' && !!info?.available);
</script>

<Dialog name="about" title="About" icon="fa-circle-info" crumbs={[{ label: 'ewcms' }]} class="about-dialog">
  <div class="about-dialog__body">
    <section class="about-dialog__update" aria-label="Update" aria-live="polite">
      {#if offer}
        <p class="about-dialog__update-kicker">Update available</p>
        <p class="about-dialog__update-title">{info.current} → {info.latest}</p>
        <p class="about-dialog__update-muted">this site · latest tag</p>
      {:else if phase === 'installing'}
        <p class="about-dialog__update-kicker">Updating…</p>
        <p class="about-dialog__update-muted">bun add ewcms@{job.to.replace(/^v/, '')}</p>
      {:else if phase === 'restarting'}
        <p class="about-dialog__update-kicker">Restarting dev server…</p>
        <p class="about-dialog__update-muted">editor reconnects automatically</p>
      {:else if phase === 'done'}
        <p class="about-dialog__update-kicker">Updated to {job.to}</p>
        <p class="about-dialog__update-muted">package.json + lockfile changed — commit when ready</p>
      {:else if phase === 'error'}
        <p class="about-dialog__update-kicker is-error">Update failed</p>
        <p class="about-dialog__update-muted">still on {job.from} · nothing changed</p>
      {:else if info?.latest === 'unknown'}
        <p class="about-dialog__update-kicker is-quiet">Can’t check for updates</p>
        <p class="about-dialog__update-title">{info.current}</p>
        <p class="about-dialog__update-muted">offline, or GitHub didn’t answer</p>
      {:else}
        <p class="about-dialog__update-kicker is-quiet">Up to date</p>
        <p class="about-dialog__update-title">{info?.current || 'ewcms'}</p>
        <p class="about-dialog__update-muted">
          {info?.pin ? 'this site · the latest tag' : 'a linked engine: no updates'}
        </p>
      {/if}

      {#if updating()}
        <div
          class="about-dialog__update-bar"
          role="progressbar"
          aria-valuenow={upd.pct}
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <span style:width="{upd.pct}%"></span>
        </div>
      {/if}

      {#if offer || phase === 'done'}
        {#if changes.length}
          <ul class="about-dialog__update-list">
            {#each changes as c (c.ref + c.text)}
              <li><span class="about-dialog__update-ref">{c.ref}</span>{c.text}</li>
            {/each}
          </ul>
        {/if}
      {:else if (updating() || phase === 'error') && job.log}
        <pre class="about-dialog__update-log">{job.log}</pre>
      {/if}

      {#if offer}
        <div class="about-dialog__update-btns">
          <Button onclick={later}>Later</Button>
          <Button variant="primary" onclick={startUpdate}>Update</Button>
        </div>
      {:else if phase === 'done'}
        <div class="about-dialog__update-btns">
          <Button variant="primary" onclick={finishUpdate}>Done</Button>
        </div>
      {:else if phase === 'error'}
        <div class="about-dialog__update-btns">
          <Button onclick={() => navigator.clipboard?.writeText(job.log)}
            >Copy log</Button
          >
          <Button variant="primary" onclick={startUpdate}>Retry</Button>
        </div>
      {/if}
    </section>

    <dl class="about-dialog__info">
      <dt>ewcms</dt>
      <dd>The editor and builder of this site</dd>
      <dt>Website</dt>
      <dd><a href="https://ewcms.org" target="_blank" rel="noreferrer">ewcms.org</a></dd>
      <dt>This site’s engine</dt>
      <dd>{info?.pin || 'not pinned in package.json'}</dd>
    </dl>
  </div>
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .about-dialog__body {
    display: grid;
    align-content: start;
    gap: var(--space-4);
  }

  .about-dialog__update {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--field-bg);
    font-size: var(--fs-base);

    p {
      margin: 0;
    }
  }

  .about-dialog__update-kicker {
    color: var(--c-widget-accent);
    font-size: var(--fs-sm);

    &.is-quiet {
      color: var(--c-text-quiet);
    }

    &.is-error {
      color: var(--c-error);
    }
  }

  .about-dialog__update-title {
    color: var(--c-text-strong);
    font-size: var(--fs-md);
  }

  .about-dialog__update-muted {
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
  }

  .about-dialog__update-bar {
    height: var(--space-1);
    border-radius: var(--radius-pill);
    background: var(--field-bg);
    overflow: hidden;

    span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--c-widget-accent);
      transition: width var(--dur-slow) var(--ease-out);
    }
  }

  .about-dialog__update-list,
  .about-dialog__update-log {
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    font-size: var(--fs-sm);
  }

  .about-dialog__update-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    list-style: none;

    li {
      display: flex;
      gap: var(--space-3);
      min-width: 0;
    }
  }

  .about-dialog__update-ref {
    flex: none;
    width: 52px;
    color: var(--c-widget-accent);
  }

  .about-dialog__update-log {
    color: var(--c-text-quiet);
    font-family: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .about-dialog__update-btns {
    display: flex;
    gap: var(--space-1);

    :global(.button) {
      flex: 1;
    }
  }

  .about-dialog__info {
    display: grid;
    grid-template-columns: 128px minmax(0, 1fr);
    gap: var(--space-2) var(--space-3);
    margin: 0;
    font-size: var(--fs-sm);
    line-height: var(--lh-16);

    dt {
      color: var(--c-text-quiet);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    a {
      color: var(--c-link);
    }
  }
</style>
