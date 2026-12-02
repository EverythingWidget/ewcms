<!--
  RoleColorsPicker: the one picker of a "roleColorsName", for every kind that picks one: the site's
  (Theme › Color, theme.json /roleColorsName) today; a section's and the header's use it too when
  they get one. A select of the role colors (ROLE_COLORS, lightest first) with the yellow unsaved
  dot and a reset when it has a value of its own.
    live      the reactive store (live.svelte.js)
    file      the content file it edits (theme.json, a page, header.json)
    ptr       its pointer there ('/roleColorsName', '/sections/2/roleColorsName')
    fallback  the role colors it shows when it picks none (the site's own: Darkest; a section's: the
              site's role colors)
    follow    what it follows ('site': a section's, the header's), or '' (the site's own picker:
              nothing to follow). Following: a "The site's" choice first (`The ${follow}'s`, so
              another follow value would read "The page's"), stored as nothing (left out); left
              out, the inherited role colors show dimmed (the Select's placeholder); every role-colors pick
              is stored, the site's own role colors too (its own, it stays when the site's changes);
              the reset reads "Use the site's". Not following (the site's): picking the
              fallback stores nothing, as its reset (Use Darkest) does
    label, help  the Field's
  One undo step a pick (keyed as Theme › Color's edits: color:<file>#<ptr>). The values it may
  store are the ones ewcms check accepts (src/render/colors.js roleColorsProblems).
-->
<script>
  import Field from './Field.svelte';
  import { ROLE_COLORS } from '../../render/colors.js';
  import {
    FOLLOW,
    followEdit,
    followShown,
    roleColorsEdit,
    roleColorsLabel,
    roleColorsShown,
  } from '../lib/role-colors.js';

  let { live, file, ptr, fallback, follow = '', label, help = '' } = $props();

  const ROLE_COLORS_OPTIONS = ROLE_COLORS.map(([name, text]) => [name, text]);
  const opts = () => ({ key: `color:${file}#${ptr}`, source: 'panel' });
  const stored = $derived(live.get(file, ptr));
  // following: its own theme, or '' with the inherited one dimmed (the placeholder)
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
