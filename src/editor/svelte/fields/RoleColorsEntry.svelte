<script>
  import RoleColorsPicker from './RoleColorsPicker.svelte';

  let { f, live } = $props();
</script>

<RoleColorsPicker
  {live}
  file={f.file}
  ptr={f.ptr}
  fallback={f.fallback}
  follow={f.follow || ''}
  label={f.label}
  hint={f.hint || ''}
  help={f.help || ''}
  helpPart={f.helpPart || ''}
  helpButton={f.helpButton !== false}
  helpVars={f.helpVars || {}}
  oldValue={f.oldValue}
  clearOld={f.clearOld}
/>
