<script>
  import Field from '../fields/Field.svelte';
  import Hint from '../controls/Hint.svelte';
  import { NETWORKS, networkOf, socialUrlOf, withSocialLink } from '../../../render/social-icons.js';
  import { SITE } from '../../../render/content/files.js';

  let { live, f = { file: SITE, ptr: '/social' } } = $props();

  const links = $derived(live.get(f.file, f.ptr));
  let errors = $state({});

  function save(network, url) {
    const trimmed = String(url ?? '').trim();
    if (trimmed && networkOf(trimmed) !== network) {
      errors = { ...errors, [network]: 'Use a link on this network' };
      return;
    }
    errors = { ...errors, [network]: '' };
    const next = withSocialLink(links, network, url);
    live.store.set(f.file, f.ptr, next.length ? next : undefined, {
      key: `text:${f.file}#${f.ptr}/${network}`,
      source: 'panel',
    });
  }
</script>

<Hint>Fill in a link and its icon shows in the header and the Social icons widget.</Hint>
{#each NETWORKS as [network, name] (network)}
  <Field
    label={name}
    placeholder="https://…"
    value={socialUrlOf(links, network)}
    unsaved={live.changed(f.file, f.ptr)}
    error={errors[network] || ''}
    onvalue={(value) => save(network, value)}
  />
{/each}
