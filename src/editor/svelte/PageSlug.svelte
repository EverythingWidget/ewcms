<script>
  // A page's slug, its URL's one source (page settings): typed whole, saved with Change. A
  // [param] page picks its source here too.
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import SlugField from './SlugField.svelte';
  import { cleanSlug, isTemplate, pageIdOf, parentId, slugProblem } from '../../render/files.js';
  import { routeByKey } from '../../render/route-table.js';
  import { pathOfId } from '../../render/routes.js';
  import { FIXED, pageIds } from '../lib/pages.js';

  let { live, file, actions } = $props();

  const files = $derived(live.files);
  const id = $derived(pageIdOf(file, files));
  const fixed = $derived(FIXED.includes(id));
  const ownSource = $derived(routeByKey(files, id)?.source ?? '');
  let draft = $state(null);
  let pickedSource = $state(null);
  let busy = $state(false);
  const value = $derived(draft ?? id ?? '');
  const slug = $derived(cleanSlug(value));
  const source = $derived(pickedSource ?? (ownSource || ''));
  const sourceChanged = $derived(isTemplate(slug) && source !== ownSource);
  const same = $derived(slug === id && !sourceChanged);
  const error = $derived(
    slug === id
      ? ''
      : slugProblem(
          slug,
          pageIds(files).filter((k) => k !== id),
        ),
  );
  const note = $derived(
    fixed
      ? 'Fixed: this page’s URL can’t change.'
      : slug !== id && !error
        ? `${pathOfId(id)} → ${pathOfId(slug)}: links follow, a redirect is added.`
        : isTemplate(slug)
          ? `One page per item: ${pathOfId(slug)}`
          : `Its URL: ${pathOfId(slug)}`,
  );
  const missing = $derived(isTemplate(slug) && !source);
  // a page with pages one level under its slug can step aside: its URL opens the first of them
  const hasSubs = $derived(
    !fixed && !isTemplate(id ?? '') && pageIds(files).some((k) => k !== id && !isTemplate(k) && parentId(k) === id),
  );
  const ownPage = $derived(files[file]?.ownPage !== false);

  async function save(e) {
    e.preventDefault();
    if (same || error || missing || busy) return;
    busy = true;
    const res = await actions.pagesOp({
      op: 'slug',
      id,
      slug,
      ...(isTemplate(slug) ? { source } : {}),
    });
    busy = false;
    if (res) draft = pickedSource = null;
  }
</script>

<form onsubmit={save}>
  <SlugField
    {files}
    value={fixed ? pathOfId(id).slice(1, -1) : value}
    onvalue={(v) => (draft = v)}
    {source}
    onsource={(v) => (pickedSource = v)}
    {error}
    {note}
    disabled={fixed}
  >
    {#if !fixed}
      <Button
        type="submit"
        icon="pen"
        disabled={same || !!error || missing || busy}
        title={same ? 'Type a new slug or pick a source first' : undefined}
        label="Change slug">Change</Button
      >
    {/if}
  </SlugField>
</form>
{#if hasSubs}
  <Field
    label="Has its own page"
    type="boolean"
    value={ownPage}
    unsaved={live.changed(file, '/ownPage')}
    onvalue={(on) =>
      live.store.set(file, '/ownPage', on ? undefined : false, {
        key: `text:${file}#/ownPage`,
        source: 'panel',
      })}
    help={ownPage
      ? undefined
      : `${pathOfId(id)} sends visitors to the first page under it (a 302); it is out of the sitemap.`}
  />
{/if}
