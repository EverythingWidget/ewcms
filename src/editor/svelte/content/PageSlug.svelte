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
    slugOfPage,
  } from '../../../render/files.js';
  import { routeByKey } from '../../../render/route-table.js';
  import { pathOfId } from '../../../render/routes.js';
  import { FIXED, pageIds, pageSlugProblem } from '../../lib/pages.js';

  let { live, file, actions } = $props();

  const files = $derived(live.files);
  // the page is its id (the file's); its current slug is looked up
  const pid = $derived(pidOfFile(file));
  // its route key (routes.json), and the slug it shows: its own in the default language, if any
  const key = $derived(pageIdOf(file, files));
  const current = $derived(pid ? (slugOfPage(files, pid) ?? key) : key);
  const fixed = $derived(FIXED.includes(key));
  const ownSource = $derived(routeByKey(files, key)?.source ?? '');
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
      : pageSlugProblem(slug, files, pid ? [pid] : []),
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
      !isTemplate(key ?? '') &&
      pageIds(files).some((k) => k !== key && !isTemplate(k) && parentId(k) === key),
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
