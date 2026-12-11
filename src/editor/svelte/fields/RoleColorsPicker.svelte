<script>
  import Field from './Field.svelte';
  import { ROLE_COLORS } from '../../../render/colors.js';
  import {
    FOLLOW,
    followEdit,
    followShown,
    roleColorsEdit,
    roleColorsLabel,
    roleColorsShown,
  } from '../../lib/role-colors.js';

  let { live, file, ptr, fallback, follow = '', label, help = '' } = $props();

  const ROLE_COLORS_OPTIONS = ROLE_COLORS.map(([name, text]) => [name, text]);
  const opts = () => ({ key: `color:${file}#${ptr}`, source: 'panel' });
  const stored = $derived(live.get(file, ptr));
  const pick = $derived(
    follow
      ? followShown(stored, fallback)
      : { value: roleColorsShown(stored, fallback), own: roleColorsShown(stored, fallback) !== fallback },
  );
  const options = $derived(
    follow ? [[FOLLOW, `The ${follow}'s`], ...ROLE_COLORS_OPTIONS] : ROLE_COLORS_OPTIONS,
  );
  const resetText = $derived(follow ? `Use the ${follow}'s` : `Use ${roleColorsLabel(fallback)}`);
  const write = (v) =>
    live.store.set(file, ptr, follow ? followEdit(v) : roleColorsEdit(v, fallback), opts());
</script>

<Field
  edit="{file}#{ptr}"
  {label}
  type="select"
  {options}
  value={pick.value}
  placeholder={follow ? `${roleColorsLabel(fallback)} (the ${follow}'s)` : ''}
  unsaved={live.changed(file, ptr)}
  {help}
  reset={{
    on: pick.own,
    label: resetText,
    title: resetText,
    run: () => live.store.set(file, ptr, undefined, opts()),
  }}
  onvalue={write}
/>
