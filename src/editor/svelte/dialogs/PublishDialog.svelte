<script>
  import Input from '../controls/Input.svelte';
  import Dialog from './Dialog.svelte';
  import { contentPath } from '../../../render/content/files.js';
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import { tick } from 'svelte';
  import PubFiles from './PubFiles.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { toast } from '../state/toasts.svelte.js';
  import { closeDialog } from './dialogs.svelte.js';
  import { dataLayer } from '../../data/index.js';
  import { plural } from '../../lib/format.js';
  import { defaultMessage, groupOfName } from '../../lib/publish-list.js';
  import Hint from '../controls/Hint.svelte';
  import Switch from '../controls/Switch.svelte';

  let { live, actions } = $props();

  let textarea = $state();
  let pub = $state(null);
  let dirty = $state([]);
  let edits = $state(0);
  let saveFirst = $state(false);
  let message = $state('');
  let touched = false;
  let phase = $state('');
  let retry = $state('');
  let result = $state(null);

  const branch = $derived(pub?.branch || 'main');
  const others = $derived((pub?.files || []).filter((f) => !f.name));
  const blocked = $derived(pub?.blocked || []);
  const names = $derived(
    [
      ...new Set([
        ...(pub?.files || []).filter((f) => f.name).map((f) => f.name),
        ...(saveFirst ? dirty : []),
      ]),
    ].sort(),
  );
  const listed = $derived([
    ...(pub?.files || []).map((f) => ({
      ...f,
      note:
        saveFirst && dirty.includes(f.name)
          ? ` + ${plural(changes(f.name), 'unsaved change')}`
          : '',
    })),
    ...(saveFirst ? dirty : [])
      .filter((name) => !pub.files.some((p) => p.name === name))
      .map((name) => ({
        path: contentPath(name),
        name,
        group: groupOfName(name),
        status: 'modified',
        changes: changes(name),
        note: ' · unsaved, saved first',
      })),
  ]);
  const published = $derived(!!result?.ok);
  const toCommit = $derived(names.length + others.length);
  const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);
  const changes = (file) => live.store.changes(file).length;

  async function onopen() {
    pub = $state.snapshot(ui.pub) || { files: [], ahead: 0 };
    dirty = live.store.dirtyFiles();
    edits = live.changes;
    saveFirst = dirty.length > 0;
    touched = false;
    retry = '';
    result = null;
    message = defaultMessage(names, others);
    await tick();
    textarea?.focus();
    textarea?.select();
  }

  function onSaveFirst() {
    if (!touched) message = defaultMessage(names, others);
  }

  async function publish() {
    if (blocked.length) return;
    if (toCommit && !message.trim()) return textarea.focus();
    result = null;
    ui.publishing = true;
    try {
      if (saveFirst && live.store.dirtyFiles().length) {
        phase = 'Saving…';
        if (!(await actions.save({ quiet: true })))
          throw new Error('Saving the unsaved edits failed, nothing was published.');
      }
      phase = 'Publishing…';
      const res = await dataLayer.publish(message.trim());
      result = { ok: res };
      toast(`Published ${res.short}`, {
        kind: 'ok',
        timeout: 0,
        link: { href: res.url, label: 'View commit' },
      });
      ui.status = `Published ${res.short} · ${new Date().toLocaleTimeString()}`;
    } catch (err) {
      result = { error: err };
      if (err.kept) {
        saveFirst = false;
        dirty = [];
        pub.files = [];
        pub.ahead = Math.max(1, pub.ahead || 0);
        retry = 'Retry push';
      } else retry = 'Try again';
      ui.status = err.kept ? `Commit ${err.short} not pushed` : 'Publish failed';
    } finally {
      phase = '';
      ui.publishing = false;
      await actions.refreshStatus();
    }
  }
</script>

<Dialog name="publish" title="Publish to GitHub" class="publish-dialog" {onopen}>
  {#if pub}
    <Hint>
      Commits the saved changes in the site folder in <b>one commit</b>, brings in new commits from
      GitHub, and runs <code>git push origin {branch}</code>. Files in
      <code>.gitignore</code> are left out.
    </Hint>
    {#if blocked.length && !published}
      <Hint tone="error" class="publish-dialog__files">
        <p>
          Not published: {blocked.length === 1 ? 'this file' : 'these files'} must not go to GitHub.
        </p>
        <ul class="list">
          {#each blocked as b (b.path)}<li><code>{b.path}</code> {b.reason}</li>{/each}
        </ul>
      </Hint>
    {/if}

    {#if !published}
      {#if dirty.length}
        <div class="publish-dialog__save">
          <Switch
            checked={saveFirst}
            labelledby="publish-dialog-save-label"
            onchange={(on) => {
              saveFirst = on;
              onSaveFirst();
            }}
          />
          <span id="publish-dialog-save-label"
            >Save my {plural(edits, 'unsaved edit')} first and include {edits === 1 ? 'it' : 'them'}</span
          >
        </div>
      {/if}
      {#if toCommit}<PubFiles files={listed} />{/if}
      {#if pub.ahead}
        <Hint>
          Also pushes {plural(pub.ahead, 'earlier commit')} not on {pub.upstream ||
            `origin/${branch}`} yet:
        </Hint>
        <ul class="list publish-dialog__commits">
          {#each pub.unpushed || [] as c (c.hash)}<li><code>{c.hash}</code> {c.subject}</li>{/each}
        </ul>
      {/if}
      {#if toCommit}
        <Field label="Commit message" wrap>
          <Input
            as="textarea"
            bind:element={textarea}
            bind:value={message}
            oninput={() => (touched = true)} />
        </Field>
      {/if}
    {/if}

    {#if result?.ok}
      {@const res = result.ok}
      <p class="publish-dialog__ok">
        <i class="fa-solid fa-check" aria-hidden="true"></i> Published
        <a href={res.url} target="_blank" rel="noopener">
          <code>{res.short}</code>
          <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>
        to origin/{res.branch}
      </p>
      <Hint>
        <a href={res.url} target="_blank" rel="noopener" class="publish-dialog__url">{res.url}</a>
      </Hint>
      <Hint>
        {res.files?.length
          ? `Committed: ${res.files.join(', ')}`
          : 'Pushed the earlier commits; there were no new changes.'}
        {#if res.pulled}Brought in the new commits from GitHub first.{/if}
      </Hint>
    {:else if result?.error}
      {@const err = result.error}
      <Hint flush tone="error" class="publish-dialog__note">
        {err.kept ? `Commit ${err.short} is on your machine but not pushed.` : err.message}
      </Hint>
      {#if err.kept}
        <Hint>
          {sentence(err.error)}
          {err.conflicts?.length
            ? ''
            : 'The commit stays on your machine; Publish again to retry the push.'}
        </Hint>
      {/if}
      {#if err.conflicts?.length}
        <ul class="list publish-dialog__commits">
          {#each err.conflicts as c (c)}<li><code>{c}</code></li>{/each}
        </ul>
      {/if}
      {#if err.hint}<Hint flush tone="error" class="publish-dialog__note">{err.hint}</Hint>{/if}
      {#if err.output}<pre class="publish-dialog__out">{err.output}</pre>{/if}
    {/if}
  {/if}

  {#snippet actions()}
    <Button onclick={() => closeDialog('publish')}>
      {published ? 'Close' : 'Cancel'}
    </Button>
    {#if pub && !published}
      <Button
        variant="primary"
        disabled={!!phase || !!blocked.length || (!toCommit && !pub.ahead)}
        onclick={publish}
      >
        {phase || retry || (toCommit ? 'Publish' : `Push ${plural(pub.ahead, 'commit')}`)}
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .publish-dialog__save {
    @include row(var(--space-3));
    padding: var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--amber-300-a08);
    box-shadow: inset 0 0 0 1px var(--amber-300-a25);
  }

  .publish-dialog__commits {
    margin: calc(-1 * var(--space-1)) 0 var(--space-3);
    gap: var(--space-1);
    @include muted;

    code {
      color: var(--c-link);
    }
  }

  .publish-dialog__ok {
    font-size: var(--fs-lg);
    margin: 0;
    color: var(--c-success);

    a {
      color: inherit;
    }

    code {
      font-size: var(--fs-md);
      color: inherit;
    }
  }

  .publish-dialog__url {
    word-break: break-all;
  }

  :global(.publish-dialog__files) {

    p {
      margin: 0 0 var(--space-2);
    }

    code {
      color: var(--c-text);
    }
  }

  .publish-dialog__out {
    padding: var(--space-3);
    max-height: 180px;
    overflow: auto;
    border-radius: var(--radius-lg);
    background: var(--black-a50);
    font-family: var(--f-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-regular);
    line-height: 1.5;
    color: var(--c-error-strong);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
