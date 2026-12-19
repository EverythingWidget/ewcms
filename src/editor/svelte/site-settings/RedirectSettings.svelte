<script>
  import Form from '../fields/Form.svelte';
  import { redirectsFormSchema } from '../../forms/panels.js';
  import { isExternal } from '../../../render/helpers.js';
  import { buildRedirects, redirectsOf, sitePaths } from '../../../render/content/redirects.js';
  import Hint from '../controls/Hint.svelte';
  import { ui } from '../state/ui.svelte.js';

  let { live } = $props();

  const EXTERNAL = '(external)';

  const list = $derived.by(() => {
    return structuredClone(redirectsOf(live.files));
  });
  const paths = $derived(sitePaths(live.files, ui.otherPaths));
  const warnings = $derived(buildRedirects(list, paths).warnings);

  const toOf = (r) => (isExternal(r.to) ? EXTERNAL : r.to);
  const toOptions = (r) => [
    ...[...paths].sort().map((p) => [p, p]),
    ...(!isExternal(r.to) && !paths.has(r.to) ? [[r.to, `${r.to} (no page)`]] : []),
    [EXTERNAL, 'External URL'],
  ];
  const schema = $derived(redirectsFormSchema(live, { toOf, toOptions }));
</script>

<Hint>
  Old URLs that send visitors on (dist/_redirects, for Cloudflare Pages). Changing a page’s slug,
  deleting a page and changing an item’s slug add them by themselves. /old/[slug]/ stands for every
  item page there.
</Hint>
<Form {schema} {live} transient />
{#each warnings as w (w)}
  <Hint tone="warn">{w}</Hint>
{/each}
