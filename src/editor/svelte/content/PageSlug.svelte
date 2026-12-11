<script>
  // A page's slug, its URL's one source (page settings): typed whole, saved with Change. A
  // [param] page picks its source here too.
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import SlugField from '../fields/SlugField.svelte';
  import {
    cleanSlug,
    isTemplate,
    pageIdOf,
    parentId,
    pidOfFile,
    slugProblem,
  } from '../../../render/files.js';
  import { routeByKey } from '../../../render/route-table.js';
  import { pathOfId } from '../../../render/routes.js';
  import { FIXED, pageIds } from '../../lib/pages.js';

  let { live, file, actions } = $props();

  const files = $derived(live.files);
  // the page is its id (the file's); its current slug is looked up
  const pid = $derived(pidOfFile(file));
  const current = $derived(pageIdOf(file, files));
  const fixed = $derived(FIXED.includes(current));
  const ownSource = $derived(routeByKey(files, current)?.source ?? '');
  let draft = $state(null);
  let pickedSource = $state(null);
  let busy = $state(false);
  const value = $derived(draft ?? current ?? '');
  const slug = $derived(cleanSlug(value));
  const source = $derived(pickedSource ?? (ownSource || ''));
  const sourceChanged = $derived(isTemplate(slug) && source !== ownSource);
  const same = $derived(slug === current && !sourceChanged);
  const error = $derived(
    slug === current
      ? ''
      : slugProblem(
          slug,
          pageIds(files).filter((k) => k !== current),
        ),
  );
  const note = $derived(
    fixed
      ? 'Fixed: this page’s URL can’t change.'
      : slug !== current && !error
        ? `${pathOfId(current)} → ${pathOfId(slug)}: links follow, a redirect is added.`
        : isTemplate(slug)
          ? `One page per item: ${pathOfId(slug)}`
          : '',
  );
  const missing = $derived(isTemplate(slug) && !source);
  // a page with pages one level under its slug can step aside: its URL opens the first of them
  const hasSubs = $derived(
    !fixed &&
      !isTemplate(current ?? '') &&
      pageIds(files).some((k) => k !== current && !isTemplate(k) && parentId(k) === current),
  );
  const ownPage = $derived(files[file]?.ownPage !== false);

  async function save(e) {
    e.preventDefault();
    if (same || error || missing || busy) return;
    busy = true;
    const res = await actions.pagesOp({
      op: 'slug',
      id: pid,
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
    value={fixed ? pathOfId(current).slice(1, -1) : value}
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
        icon="check"
        disabled={same || !!error || missing || busy}
        title={same ? 'Type a new slug or pick a source first' : 'Change slug'}
        aria-label="Change slug"
      />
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
      : `${pathOfId(current)} sends visitors to the first page under it (a 302); it is out of the sitemap.`}
  />
{/if}
