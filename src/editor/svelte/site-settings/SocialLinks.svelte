<script>
  import Field from '../fields/Field.svelte';
  import Hint from '../controls/Hint.svelte';
  import { SITE } from '../../../render/content/files.js';
  import { NETWORKS, socialUrlOf, withSocialLink } from '../../../render/social-icons.js';

  let { live } = $props();

  const links = $derived(live.get(SITE, '/social'));

  function save(network, url) {
    const next = withSocialLink(links, network, url);
    live.store.set(SITE, '/social', next.length ? next : undefined, {
      key: `text:${SITE}#/social/${network}`,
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
    unsaved={live.changed(SITE, '/social')}
    onvalue={(value) => save(network, value)}
  />
{/each}
