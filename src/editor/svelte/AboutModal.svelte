<script>
  import Button from './Button.svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import { closeModal, modal } from './modals.svelte.js';
  import { finishUpdate, later, startUpdate, upd, updating } from './update.svelte.js';

  let dialog = $state();
  const info = $derived(upd.info);
  const phase = $derived(upd.phase);
  const job = $derived(upd.job);
  const changes = $derived(phase === 'done' ? job.changes || [] : info?.changes || []);
  const offer = $derived(phase === 'offer' && !!info?.available);
  const close = () => closeModal('about');
</script>

<dialog
  class="modal__box about-modal"
  aria-label="About"
  bind:this={dialog}
  {@attach modal('about')}
  onclick={(e) => e.target === dialog && close()}
>
  <ExplorerHead title="About" icon="fa-circle-info" crumbs={[{ label: 'ewcms' }]} onclose={close} />

  <div class="about-modal__body">
    <section class="about-modal__update" aria-label="Update" aria-live="polite">
      {#if offer}
        <p class="about-modal__update-kicker">Update available</p>
        <p class="about-modal__update-title">{info.current} → {info.latest}</p>
        <p class="about-modal__update-muted">this site · latest tag</p>
      {:else if phase === 'installing'}
        <p class="about-modal__update-kicker">Updating…</p>
        <p class="about-modal__update-muted">bun add ewcms@{job.to.replace(/^v/, '')}</p>
      {:else if phase === 'restarting'}
        <p class="about-modal__update-kicker">Restarting dev server…</p>
        <p class="about-modal__update-muted">editor reconnects automatically</p>
      {:else if phase === 'done'}
        <p class="about-modal__update-kicker">Updated to {job.to}</p>
        <p class="about-modal__update-muted">package.json + lockfile changed — commit when ready</p>
      {:else if phase === 'error'}
        <p class="about-modal__update-kicker is-error">Update failed</p>
        <p class="about-modal__update-muted">still on {job.from} · nothing changed</p>
      {:else if info?.latest === 'unknown'}
        <p class="about-modal__update-kicker is-quiet">Can't check for updates</p>
        <p class="about-modal__update-title">{info.current}</p>
        <p class="about-modal__update-muted">offline, or GitHub didn't answer</p>
      {:else}
        <p class="about-modal__update-kicker is-quiet">Up to date</p>
        <p class="about-modal__update-title">{info?.current || 'ewcms'}</p>
        <p class="about-modal__update-muted">
          {info?.pin ? 'this site · the latest tag' : 'a linked engine: no updates'}
        </p>
      {/if}

      {#if updating()}
        <div
          class="about-modal__update-bar"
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
          <ul class="about-modal__update-list">
            {#each changes as c (c.ref + c.text)}
              <li><span class="about-modal__update-ref">{c.ref}</span>{c.text}</li>
            {/each}
          </ul>
        {/if}
      {:else if (updating() || phase === 'error') && job.log}
        <pre class="about-modal__update-log">{job.log}</pre>
      {/if}

      {#if offer}
        <div class="about-modal__update-btns">
          <Button onclick={later}>Later</Button>
          <Button variant="primary" onclick={startUpdate}>Update</Button>
        </div>
      {:else if phase === 'done'}
        <div class="about-modal__update-btns">
          <Button variant="primary" onclick={finishUpdate}>Done</Button>
        </div>
      {:else if phase === 'error'}
        <div class="about-modal__update-btns">
          <Button onclick={() => navigator.clipboard?.writeText(job.log)}
            >Copy log</Button
          >
          <Button variant="primary" onclick={startUpdate}>Retry</Button>
        </div>
      {/if}
    </section>

    <dl class="about-modal__info">
      <dt>ewcms</dt>
      <dd>The editor and builder of this site</dd>
      <dt>Website</dt>
      <dd><a href="https://ewcms.org" target="_blank" rel="noreferrer">ewcms.org</a></dd>
      <dt>This site's engine</dt>
      <dd>{info?.pin || 'not pinned in package.json'}</dd>
    </dl>
  </div>
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  dialog.about-modal {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100vh - 64px);
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    padding: 0;
    overflow: hidden;

    &:not([open]) {
      display: none;
    }
  }

  .about-modal__body {
    display: grid;
    align-content: start;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-5) var(--space-5);
    overflow: auto;
  }

  .about-modal__update {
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

  .about-modal__update-kicker {
    color: var(--c-widget-accent);
    font-size: var(--fs-sm);

    &.is-quiet {
      color: var(--text-quiet);
    }

    &.is-error {
      color: var(--c-error);
    }
  }

  .about-modal__update-title {
    color: var(--c-text-strong);
    font-size: var(--fs-md);
  }

  .about-modal__update-muted {
    color: var(--text-quiet);
    font-size: var(--fs-sm);
  }

  .about-modal__update-bar {
    height: 4px;
    margin-top: var(--space-2);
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

  .about-modal__update-list,
  .about-modal__update-log {
    margin: var(--space-2) 0 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    font-size: var(--fs-sm);
  }

  .about-modal__update-list {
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

  .about-modal__update-ref {
    flex: none;
    width: 52px;
    color: var(--c-widget-accent);
  }

  .about-modal__update-log {
    color: var(--text-quiet);
    font-family: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .about-modal__update-btns {
    display: flex;
    gap: var(--space-1);
    margin-top: var(--space-3);

    :global(.button) {
      flex: 1;
    }
  }

  .about-modal__info {
    display: grid;
    grid-template-columns: 128px minmax(0, 1fr);
    gap: var(--space-2) var(--space-3);
    margin: 0;
    font-size: var(--fs-sm);
    line-height: 16px;

    dt {
      color: var(--text-quiet);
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
