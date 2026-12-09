<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import {
    isParamName,
    isReserved,
    isSlug,
    isTemplate,
    pageIdOf,
    paramFolder,
    paramOf,
    paramsOf,
  } from '../../render/files.js';
  import { parentId, pathOfId } from '../../render/routes.js';
  import { FIXED, childId, pageIds, shownPath } from '../lib/page-tree.js';
  import Hint from './Hint.svelte';

  let { live, file, actions } = $props();

  const uid = $props.id();
  const files = $derived(live.files);
  const id = $derived(pageIdOf(file, files));
  const template = $derived(!!id && isTemplate(id));
  const fixed = $derived(FIXED.includes(id));
  const last = $derived(id?.slice(id.lastIndexOf('/') + 1) || '');
  const name = $derived(template ? paramOf(last) : last);
  const folder = $derived(id ? shownPath(parentId(id) || 'home') : '/');
  let draft = $state(null);
  let busy = $state(false);
  const value = $derived(draft ?? name);
  const error = $derived.by(() => {
    if (value === name) return '';
    if (template) {
      if (!isParamName(value)) return 'Use a-z first, then a-z, 0-9 and dashes';
      const used = pageIds(files)
        .filter((p) => p.startsWith(`${id}/`))
        .flatMap(paramsOf);
      if ([...paramsOf(parentId(id)), ...used].includes(value))
        return `[${value}] is in its URL already`;
      return '';
    }
    if (!isSlug(value)) return 'Use a-z, 0-9 and dashes';
    if (isReserved(parentId(id), value)) return `"${value}" is reserved`;
    const next = childId(parentId(id), value);
    if (pageIds(files).includes(next)) return `${pathOfId(next)} already exists`;
    return '';
  });

  async function rename(e) {
    e.preventDefault();
    if (value === name || error || busy) return;
    busy = true;
    const res = await actions.pagesOp({ op: 'rename', id, name: value });
    busy = false;
    if (res) draft = null;
  }
</script>

<form onsubmit={rename}>
  <Field label={template ? 'Address · param name' : 'Address'} labelFor="{uid}-name">
    <div class="addr__row">
      <span class="addr__base" title={folder}>{fixed ? pathOfId(id) : folder}</span>
      {#if !fixed}
        <input
          id="{uid}-name"
          class={['tf__input', error && 'is-invalid']}
          spellcheck="false"
          {value}
          oninput={(e) => (draft = e.currentTarget.value)}
        />
        <Button
          type="submit"
          icon="pen"
          disabled={value === name || !!error || busy}
          title={value === name ? 'Type a new name in the field first' : undefined}
          label="Rename">Rename</Button
        >
      {/if}
    </div>
    <Hint flush class={['addr__note', error && 'is-error']}>
      {fixed
        ? 'Fixed: this page’s address can’t change.'
        : error ||
          (value !== name
            ? template
              ? `${last} → ${paramFolder(value)}: the URLs stay the same.`
              : `${pathOfId(id)} → ${pathOfId(childId(parentId(id), value))}: links follow, a redirect is added.`
            : template
              ? 'The param’s name: each item’s URL part goes here. Renaming keeps the URLs.'
              : 'Renames its folder and every page in it. Links follow.')}
    </Hint>
  </Field>
</form>

<style lang="scss">
  @use '../styles/mixins' as *;

  .addr__row {
    @include row(var(--space-2));
    min-height: var(--size-control);

    .tf__input {
      flex: 1;
      min-width: 0;
      height: var(--size-control);
      box-sizing: border-box;
    }
  }

  .addr__base {
    @include ellipsis;
    @include muted;
    flex: 0 1 auto;
    max-width: 50%;
    font-size: var(--fs-base);
  }

  :global(.addr__note) {
    @include ellipsis;
  }

  :global(.addr__note.is-error) {
    color: var(--c-danger);
  }
</style>
