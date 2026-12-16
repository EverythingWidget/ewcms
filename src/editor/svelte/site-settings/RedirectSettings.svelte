<script>
  import Field from '../fields/Field.svelte';
  import ListField from '../fields/ListField.svelte';
  import { undoToast } from '../state/toasts.svelte.js';
  import Collapsible from '../controls/Collapsible.svelte';
  import { ROUTES } from '../../../render/files.js';
  import { isExternal } from '../../../render/helpers.js';
  import { buildRedirects, redirectsOf, sitePaths } from '../../../render/redirects.js';
  import Hint from '../controls/Hint.svelte';
  import { ui } from '../state/ui.svelte.js';

  let { live } = $props();

  const EXTERNAL = '(external)';
  const STATUS = [
    { value: 301, label: 'Moved for good (301)' },
    { value: 302, label: 'Moved for now (302)' },
  ];

  const list = $derived.by(() => {
    return structuredClone(redirectsOf(live.files));
  });
  const paths = $derived(sitePaths(live.files, ui.otherPaths));
  const warnings = $derived(buildRedirects(list, paths).warnings);

  function change(fn) {
    const next = structuredClone(list);
    fn(next);
    live.store.set(ROUTES, '/redirects', next, { source: 'panel' });
  }
  const setKey = (i, key, value) =>
    live.store.set(ROUTES, `/redirects/${i}/${key}`, value, {
      key: `text:${ROUTES}#/redirects/${i}/${key}`,
      source: 'panel',
    });

  const toOf = (r) => (isExternal(r.to) ? EXTERNAL : r.to);
  const toOptions = (r) => [
    ...[...paths].sort().map((p) => ({ value: p, label: p })),
    ...(!isExternal(r.to) && !paths.has(r.to) ? [{ value: r.to, label: `${r.to} (no page)` }] : []),
    { value: EXTERNAL, label: 'External URL' },
  ];
  const setTo = (i, value) => setKey(i, 'to', value === EXTERNAL ? 'https://' : value);
</script>

<Collapsible key="site-settings:redirects" title="Redirects" open={false}>
  <Hint>
    Old URLs that send visitors on (dist/_redirects, for Cloudflare Pages). Changing a page’s slug,
    deleting a page and changing an item’s slug add them by themselves. /old/[slug]/ stands for
    every item page there.
  </Hint>
  <ListField
    label="Redirects"
    items={list}
    name={(r) => `${r.from} → ${r.to}`}
    addLabel="Add redirect"
    onmove={(from, to) => change((l) => l.splice(to, 0, ...l.splice(from, 1)))}
    onremove={(i) => {
      change((l) => l.splice(i, 1));
      undoToast(live.store, 'Redirect removed');
    }}
    onadd={() => change((l) => l.push({ from: '/old/', to: '/' }))}
  >
    {#snippet item(r, i)}
      <Field
        edit="{ROUTES}#/redirects/{i}/from"
        label="From (a path on this site)"
        value={r.from}
        unsaved={live.changed(ROUTES, `/redirects/${i}/from`)}
        onvalue={(v) => setKey(i, 'from', v.trim())}
      />
      <Field
        label="To"
        type="select"
        options={toOptions(r)}
        value={toOf(r)}
        unsaved={live.changed(ROUTES, `/redirects/${i}/to`)}
        onvalue={(v) => setTo(i, v)}
      />
      {#if isExternal(r.to)}
        <Field
          edit="{ROUTES}#/redirects/{i}/to"
          label="URL"
          value={r.to}
          unsaved={live.changed(ROUTES, `/redirects/${i}/to`)}
          onvalue={(v) => setKey(i, 'to', v.trim())}
        />
      {/if}
      <Field
        label="Status"
        type="select"
        options={STATUS}
        value={r.status ?? 301}
        unsaved={live.changed(ROUTES, `/redirects/${i}/status`)}
        onvalue={(v) => setKey(i, 'status', v === 301 ? undefined : v)}
      />
    {/snippet}
  </ListField>
  {#each warnings as w (w)}
    <Hint tone="warn">{w}</Hint>
  {/each}
</Collapsible>
