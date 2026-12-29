<script>
  import Button from '../controls/Button.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { cloneTemplate } from '../../../widgets/list/presets.js';
  import { THEME } from '../../../render/content/files.js';
  import { templateRoleCopies } from '../../../render/theme/colors.js';
  import { t } from '../../../render/content/strings.js';
  import { templatesOp } from '../../lib/source.js';
  import { dataLayer } from '../../data/index.js';
  import { toast } from '../state/toasts.svelte.js';

  let {
    live,
    file,
    templateId,
    setTemplate,
    source = '',
    withFile = 'page',
    note = '',
    onnote = undefined,
    part = 'all',
  } = $props();

  const isOwnTemplate = $derived(typeof templateId === 'string' && templateId.startsWith('tpl-'));
  const canDuplicate = $derived(!!templateId);
  let duplicating = $state(false);

  async function duplicate() {
    if (duplicating || !templateId) return;
    duplicating = true;
    note = '';
    const pending = live.store.dirtyFiles().includes(file);
    try {
      const ctx = live.content;
      const data = cloneTemplate(ctx, source, templateId, {
        open: t(ctx, 'list.open'),
        sep: t(ctx, 'list.sep'),
      });
      const { version: _v, ...body } = data; // eslint-disable-line no-unused-vars
      const res = await templatesOp({ op: 'add', data: body });
      live.store.files({ [res.file]: res.data });
      const copies = templateRoleCopies(live.store.current[THEME], templateId, res.id);
      if (copies.length) live.store.batch(() => copies.forEach(([ptr, v]) => live.store.set(THEME, ptr, v)));
      setTemplate(res.id);
      live.store.seal();
      if (pending)
        onnote?.(
          withFile === 'template'
            ? `Saved as template ${res.id}: the switch is saved with the template`
            : `Saved as template ${res.id}: the List’s switch is saved with the page`,
        );
      else {
        const sent = { [file]: structuredClone(live.store.current[file]) };
        await dataLayer.save(sent);
        live.store.markSaved([file], sent);
        toast(`Template “${res.data.name}” added and used`);
      }
    } catch (err) {
      toast(err.message, { kind: 'error' });
    } finally {
      duplicating = false;
    }
  }
</script>

<div class="template-actions">
  <div class="template-actions__actions">
    {#if part !== 'edit'}
      <Button
        icon="copy"
        title="Copy this template into a new one of the site’s"
        disabled={duplicating || !canDuplicate}
        onclick={duplicate}
        data-duplicate
        ><span class="template-actions__dup"
          ><span class={[isOwnTemplate && 'is-hidden']}>Duplicate</span><span
            class={[!isOwnTemplate && 'is-hidden']}>Duplicate template</span
          ></span
        ></Button
      >
    {/if}
    {#if part !== 'duplicate'}
      <span class={['template-actions__edit', !isOwnTemplate && 'is-hidden']} aria-hidden={!isOwnTemplate}>
        <Button
          icon="pen"
          title="Open this template in the template editor (Templates)"
          disabled={!isOwnTemplate}
          onclick={() => ui.openTemplate?.(templateId, { back: true })}
          data-edit-template>Edit template</Button
        >
      </span>
    {/if}
  </div>
  {#if part !== 'edit'}
    <p class={['template-actions__note', !note && 'is-hidden']} data-template-note aria-live="polite">
      {note || ' '}
    </p>
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-actions {
    @include stack(var(--space-2));
    min-width: 0;
  }

  .template-actions__actions {
    @include row(var(--space-2));
    flex-wrap: wrap;
  }

  .template-actions__dup {
    display: inline-grid;

    > span {
      grid-area: 1 / 1;
    }
  }

  .template-actions__note {
    min-height: 16px;
    margin: 0;
    color: var(--c-text-quiet);
  }

  .template-actions__dup .is-hidden,
  .template-actions__edit.is-hidden,
  .template-actions__note.is-hidden {
    visibility: hidden;
  }
</style>
