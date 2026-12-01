<!--
  A page's Settings tab > Address: the page's URL. Its name (the last part) renames the page's folder,
  with every page in it, straight on disk (actions.pagesOp 'rename'): links to it and the
  redirects are updated, a redirect from the old address is added. Not for home or 404 (their
  address is fixed). A [param] page: its param's name ([person] -> [model]): the URLs stay,
  only the name the folder (and its patterns) use changes.
-->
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

  // live: reactive store; file: the page's file; actions: pagesOp (main.js)
  let { live, file, actions } = $props();

  const uid = $props.id();
  // the store's files (live.svelte.js: one shared copy per change)
  const files = $derived(live.files);
  const id = $derived(pageIdOf(file));
  const template = $derived(!!id && isTemplate(id));
  const fixed = $derived(FIXED.includes(id));
  const last = $derived(id?.slice(id.lastIndexOf('/') + 1) || '');
  // a [param] page: its param ("person"); else its folder's name
  const name = $derived(template ? paramOf(last) : last);
  // "/people/[person]/" (a [param] folder's pattern, routes.js: "/people/:person/")
  const folder = $derived(id ? shownPath(parentId(id) || 'home') : '/');
  let draft = $state(null); // what is typed; null: the page's name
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
          size="small"
          icon="pen"
          disabled={value === name || !!error || busy}
          title={value === name ? 'Type a new name in the field first' : undefined}
          label="Rename">Rename</Button
        >
      {/if}
    </div>
    <!-- one line, always: typing moves nothing -->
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

  // [ /photography/ | people______ | Rename ], 32px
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
