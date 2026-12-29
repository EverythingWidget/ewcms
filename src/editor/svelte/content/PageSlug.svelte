<script>
  import Button from '../controls/Button.svelte';
  import Form from '../fields/Form.svelte';
  import { pageSlugFormSchema } from '../../forms/panels.js';
  import SlugField from '../fields/SlugField.svelte';
  import {
    cleanSlug,
    hasParam,
    isTemplate,
    pageIdOf,
    parentId,
    pidOfFile,
    slugOfPage,
  } from '../../../render/content/files.js';
  import { routeByKey } from '../../../render/content/route-table.js';
  import { pathOfId } from '../../../render/content/routes.js';
  import { FIXED, pageIds, pageSlugProblem } from '../../lib/pages.js';

  let { live, file: file_ = '', actions: actions_ = undefined, f = null, context = {} } = $props();
  const file = $derived(file_ || context.file || f?.file || '');
  const actions = $derived(actions_ || context.actions);

  const files = $derived(live.files);
  const pid = $derived(pidOfFile(file));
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
        : hasParam(slug)
          ? `One page per item: ${pathOfId(slug)}`
          : '',
  );
  const missing = $derived(isTemplate(slug) && !source);
  const hasSubs = $derived(
    !fixed &&
      !hasParam(key ?? '') &&
      pageIds(files).some((k) => k !== key && !hasParam(k) && parentId(k) === key),
  );
  const ownPage = $derived(files[file]?.ownPage !== false);
  const ownSchema = $derived(
    hasSubs
      ? pageSlugFormSchema(file, {
          ownPage,
          hint: ownPage
            ? undefined
            : `${pathOfId(current)} sends visitors to the first page under it (a 302); it is out of the sitemap.`,
        })
      : null,
  );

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
{#if ownSchema}
  <Form schema={ownSchema} {live} transient />
{/if}
