<script>
  import LinkField from './LinkField.svelte';
  import { asLink } from '../../../render/hrefs.js';

  let { f, live, bridge = null, bindings = null, setValue, extra = {} } = $props();
</script>

<LinkField
  {live}
  edit={f.edit}
  label={f.label}
  value={asLink(f.value !== undefined ? f.value : live.get(f.file, f.ptr))}
  unsaved={f.unsaved ?? live.changed(f.file, f.ptr)}
  empty="No link"
  optional={!!f.optional}
  help={f.help}
  inline={!!extra.inline}
  properties={bindings ? bindings.properties('link') : null}
  onfocus={() => bridge?.focusEdit?.(f.edit)}
  onvalue={(value) => setValue(f, value)}
/>
