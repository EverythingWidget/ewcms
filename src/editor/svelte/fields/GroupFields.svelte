<script>
  import Field from './Field.svelte';
  import Hint from '../controls/Hint.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import Switch from '../controls/Switch.svelte';
  import Button from '../controls/Button.svelte';
  import LinkField from './LinkField.svelte';
  import ListField from './ListField.svelte';
  import AspectField from './AspectField.svelte';
  import GridPositionField from './GridPositionField.svelte';
  import RoleColorsPicker from './RoleColorsPicker.svelte';
  import SlugField from './SlugField.svelte';
  import { writeFormField } from '../../forms/write.js';
  import { ui } from '../state/ui.svelte.js';
  import { undoToast } from '../state/toasts.svelte.js';
  import MissingField from './MissingField.svelte';
  import MatchRow from '../controls/MatchRow.svelte';
  import ImageList from './ImageList.svelte';
  import { runsOf, isSource, contentSettings } from './content-groups.js';
  import { parse } from '../../lib/pointer.js';
  import { openMedia } from '../state/media.svelte.js';
  import { pairedHalves } from '../sources/source-items.js';
  import SourceField from '../sources/SourceField.svelte';
  import SectionProperty from '../sources/SectionProperty.svelte';
  import { sourceFile, THEME } from '../../../render/content/files.js';
  import { siteRoleColorsOf } from '../../../render/theme/colors.js';
  import { roleColorsShown, roleSwatch } from '../../lib/role-colors.js';
  import { isSegments } from '../../../render/layout/segments.js';
  import { presetOf } from '../../../widgets/list/presets.js';
  import { asLink } from '../../../render/hrefs.js';
  import { HELP_TEXTS } from '../../lib/help-texts.js';

  let {
    g,
    live,
    bridge,
    sourceIds,
    onsource,
    bindings = null,
    oncommit = undefined,
    slots = {},
    context = {},
  } = $props();

  function setConfig(c, value) {
    live.store.set(g.file, c.ptr, value, {
      key: `config:${g.file}${c.ptr}`,
      source: 'panel',
      structure: true,
    });
  }

  const listOf = (f) => [...(live.get(f.file, f.ptr) || [])];
  const setList = (f, list) =>
    live.store.set(f.file, f.ptr, list, { source: 'panel', structure: true });

  function moveItem(f, from, to) {
    const list = listOf(f);
    list.splice(to, 0, ...list.splice(from, 1));
    setList(f, list);
  }

  function removeItem(f, i) {
    const list = listOf(f);
    list.splice(i, 1);
    setList(f, list);
    undoToast(live.store, 'Item removed');
  }

  function addItem(f) {
    if (f.image !== null)
      return openMedia({ multi: { list: f.edit, item: f.item, image: f.image || '' } });
    setList(f, [...listOf(f), structuredClone(f.item)]);
  }

  const imageList = (f) => f.image !== null && f.items.every((fs) => fs.some(isImage));
  const isImage = (sub) => sub.type === 'image';

  function itemName(f, fields, i) {
    const own = fields.find((sub) => /\/(label|title)$/.test(sub.ptr));
    const text = own && live.get(own.file, own.ptr);
    return typeof text === 'string' && text.trim() ? text : `${f.label} ${i + 1}`;
  }

  function setValue(f, value) {
    if (
      f.write ||
      ['aspect', 'grid-position', 'placement', 'role-colors', 'divider-shape', 'link'].includes(
        f.type,
      ) ||
      f.unset !== undefined ||
      f.omitEmpty
    )
      return writeFormField(live, f, value, { ...context, bridge, phone: ui.viewport === 'phone' });
    const structure =
      f.structure !== false &&
      (f.type === 'image' ||
        f.type === 'boolean' ||
        f.type === 'select' ||
        f.type === 'seg' ||
        f.type === 'spot' ||
        isSegments(value) ||
        isSegments(live.get(f.file, f.ptr)));
    const typed =
      !['boolean', 'select', 'seg', 'spot', 'image'].includes(f.type) && typeof value !== 'object';
    live.store.set(f.file, f.ptr, value, {
      source: 'panel',
      ...(f.structure === false ? {} : { structure }),
      ...(typed ? { key: `text:${f.edit}` } : f.type === 'rich' ? { key: `rich:${f.edit}` } : {}),
    });
    if (
      typeof f.ptr === 'string' &&
      f.ptr.endsWith('/config/template') &&
      typeof value === 'string'
    ) {
      const cols = presetOf(value)?.columns;
      if (cols)
        live.store.set(f.file, f.ptr.replace(/\/template$/, '/columns'), cols, {
          source: 'panel',
          structure: true,
        });
    }
  }

  const itemsOf = (id) => {
    const list = live.get(sourceFile(id), '/items');
    return Array.isArray(list) ? list : [];
  };
  const itemOf = (f) => Number(parse(f.ptr)[0]) || 0;
  const whenMatch = (f, w) => {
    if (w.viewport && ui.viewport !== w.viewport) return false;
    if (w.pointer) {
      const whenFile = w.file || f.file || g.file;
      const path = w.abs || (whenFile === g.file ? (g.base || '') + w.pointer : w.pointer);
      const v = live.get(whenFile, path);
      if (w.truthy && !v) return false;
      if (w.not !== undefined && v === w.not) return false;
      if (w.is !== undefined && v !== w.is) return false;
    }
    return true;
  };
  const whenOk = (f) => {
    const w = f.when;
    if (!w) return true;
    return Array.isArray(w) ? w.every((c) => whenMatch(f, c)) : whenMatch(f, w);
  };
  const leadSlots = $derived(g.fields.filter((f) => f.slot === 'lead' && slots[f.slot]));
  const fields = $derived(
    g.fields.filter(
      (f) => f.slot !== 'lead' && (f.type !== 'rich' || g.sourceItem) && !f.setting && whenOk(f),
    ),
  );
  const settings = $derived(
    (g.config ? contentSettings(g.config) : (g.fields || []).filter((f) => f.setting)).filter(
      whenOk,
    ),
  );
  const theme = $derived(live.get(THEME, '') || {});
  const page = $derived(live.current(g.file));
  const sectionRoleColors = $derived(
    roleColorsShown(
      g.widget
        ? live.get(g.formFile || g.file, g.formFile ? `${g.base.replace(/\/widgets\/[^/]+$/, '')}/roleColorsName` : `/sections/${g.widget.section}/roleColorsName`)
        : undefined,
      siteRoleColorsOf(theme),
    ),
  );
  const optionList = (c) =>
    (c.options ?? []).map((opt) =>
      Array.isArray(opt) && opt[2]?.role
        ? [
            opt[0],
            opt[1],
            { ...opt[2], swatch: roleSwatch(theme, sectionRoleColors, opt[2].role, page) },
          ]
        : opt,
    );
  const helpKey = (f) => (f.help && HELP_TEXTS[f.help] ? f.help : '');
  const missingPtr = $derived(
    g.widget ? `${g.base || `/sections/${g.widget.section}/widgets/${g.id}`}/config/missing` : '',
  );
  const setMissing = (v) =>
    live.store.set(g.formFile || g.file, missingPtr, v === 'hide' ? undefined : v, {
      key: `config:${g.formFile || g.file}${missingPtr}`,
      source: 'panel',
      structure: true,
    });
</script>

{#snippet field(f, half, extra = {})}
  {#if f.slot}
    {@render slots[f.slot]?.()}
  {:else if f.type === 'heading'}
    <p class="group-fields__heading">{f.label}</p>
  {:else if f.type === 'hint'}
    <Hint class={f.class} --hint-margin={f.hintMargin}>{f.text}</Hint>
  {:else if f.write === 'template-missing'}
    <MissingField
      edit={f.edit}
      value={f.value !== undefined ? f.value : live.get(f.file, f.ptr) || ''}
      options={f.options || []}
      unsaved={live.changed(f.file, f.ptr)}
      inherit
      onvalue={(v) => setValue(f, v)}
    />
  {:else if f.type === 'match'}
    {#if f.label}
      <Field label={f.label} type="none" helpContent={f.helpContent} hint={f.hint || ''}>
        {@render matchRow(f)}
      </Field>
    {:else}
      {@render matchRow(f)}
    {/if}
  {:else if f.type === 'collapsible'}
    {@const nested = (f.fields || []).filter(whenOk)}
    {@const nestedHalves = pairedHalves(nested)}
    <Collapsible title={f.label} key={f.key || ''} open={f.open ?? true}>
      {#each nested as child (child.edit)}
        {@render field(child, nestedHalves.has(child.edit))}
      {/each}
    </Collapsible>
  {:else if f.type === 'boolean' && f.nest && slots[f.nest]}
    <Field
      {...f}
      {live}
      hint={helpKey(f) ? f.hint || '' : f.help || f.hint}
      help={helpKey(f)}
      {half}
      value={f.value !== undefined ? f.value : live.get(f.file, f.ptr)}
      unsaved={live.changed(f.file, f.ptr)}
      onfocus={() => bridge?.focusEdit?.(f.edit)}
      onvalue={(value) => setValue(f, value)}
    >
      {@render slots[f.nest]()}
    </Field>
  {:else if f.type === 'aspect'}
    <AspectField
      widget={context.widget || {}}
      shownRows={context.shownRows ?? 1}
      label={f.label}
      onvalue={(value) => setValue(f, value)}
    />
  {:else if f.type === 'grid-position'}
    <GridPositionField shown={context.shown} onvalue={(value) => setValue(f, value)} />
  {:else if f.type === 'role-colors'}
    <RoleColorsPicker
      {live}
      file={f.file}
      ptr={f.ptr}
      fallback={f.fallback ?? context.roleFallback}
      follow={f.follow || ''}
      label={f.label}
      hint={f.hint || ''}
      oldValue={f.oldValue}
      clearOld={f.clearOld}
    />
  {:else if f.type === 'slug'}
    <SlugField
      files={context.files || live.files}
      value={live.get(f.file, f.ptr)}
      onvalue={(value) => setValue(f, value)}
    />
  {:else if f.type === 'section'}
    <SectionProperty {live} {f} />
  {:else if f.type === 'source'}
    <SourceField
      store={live.store}
      mode="source"
      value={live.get(f.file, f.ptr)}
      unsaved={live.changed(f.file, f.ptr)}
      none={null}
      {sourceIds}
      {itemsOf}
      {onsource}
      onpick={(v) => live.store.set(f.file, f.ptr, v, { source: 'panel', structure: true })}
      onclear={() => live.store.remove(f.file, f.ptr, { source: 'panel', structure: true })}
    />
  {:else if f.type === 'link'}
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
  {:else}
    <Field
      {...f}
      {live}
      gsap={context.gsap}
      hint={helpKey(f) ? f.hint || '' : f.help || f.hint}
      help={helpKey(f)}
      helpButton={f.helpButton !== false}
      view={f.view || 'edit'}
      reset={f.reset}
      {half}
      value={f.value !== undefined ? f.value : live.get(f.file, f.ptr)}
      unsaved={live.changed(f.file, f.ptr)}
      selected={ui.selection?.edit === f.edit}
      source={isSource(f.file) && !g.sourceItem ? f.file : ''}
      onsource={() => onsource(f.file, itemOf(f), f.edit)}
      onfocus={() => bridge?.focusEdit?.(f.edit)}
      onvalue={(value) => setValue(f, value)}
      oncommit={oncommit ? () => oncommit(f) : undefined}
      properties={f.properties ??
        (bindings && f.propertyType && f.type !== 'boolean' ? bindings.properties(f.propertyType) : null)}
      itemLabel={f.itemLabel ?? bindings?.itemLabel ?? ''}
      formats={f.formats ?? (!!bindings && f.textual)}
      resolved={bindings?.resolved(f) ?? ''}
      lists={bindings?.lists ?? []}
      listItems={bindings?.listItems ?? null}
      names={f.names ?? bindings?.names ?? null}
      error={f.errorHint ? f.errorHint(live.get(f.file, f.ptr)) : ''}
      {...extra}
    >
      {#snippet actions()}
        {#if f.inherit}
          <span class={['field__inherit', f.inherit.custom && 'is-off']}>inherit</span>
          <Switch
            label="Custom {f.label}"
            title={f.inherit.custom ? 'Own value (off: inherit)' : 'Inherited (on: own value)'}
            checked={f.inherit.custom}
            onchange={f.inherit.set}
          />
        {/if}
        {#if f.drop}
          <Button
            variant="ghost"
            icon="trash"
            aria-label="Delete {f.label}"
            title="Delete {f.label} from this animation"
            onclick={f.drop}
          />
        {/if}
      {/snippet}
    </Field>
    {#if f.nest && slots[f.nest]}
      {@render slots[f.nest]()}
    {/if}
  {/if}
{/snippet}

{#snippet matchRow(f)}
  <MatchRow align={f.align || 'center'} between={f.between || 'is'} disabled={!!f.disabled || !!f.left?.disabled}>
    {#snippet left()}
      {@render matchPick(f.left)}
    {/snippet}
    {#snippet right()}
      {@render matchPick(f.right)}
    {/snippet}
  </MatchRow>
{/snippet}

{#snippet matchPick(side)}
  <Field
    edit={side.edit}
    label={side.label}
    hideLabel={!!side.hideLabel}
    type={side.type || 'select'}
    value={side.value !== undefined ? side.value : live.get(side.file, side.ptr)}
    options={side.options || []}
    disabled={!!side.disabled}
    placeholder={side.placeholder || ''}
    unsaved={live.changed(side.file, side.ptr)}
    onvalue={(value) => setValue(side, value)}
  />
{/snippet}

{#snippet rows(fields, extra = {})}
  {@const halves = pairedHalves(fields)}
  <div class="group-fields">
    {#each fields as f (f.edit)}{@render field(
        f,
        halves.has(f.edit),
        f.type === 'link' ? extra : {},
      )}{/each}
  </div>
{/snippet}

{#snippet option(c)}
  {@const value = live.get(g.file, c.ptr)}
  {#if c.type === 'source'}
    <SourceField
      store={live.store}
      mode="source"
      label={c.label}
      {value}
      unsaved={live.changed(g.file, c.ptr)}
      none={c.empty ?? null}
      {sourceIds}
      {itemsOf}
      {onsource}
      onpick={(v) => setConfig(c, v ?? '')}
      onclear={() => setConfig(c, undefined)}
    />
  {:else if c.type === 'link'}
    <LinkField
      {live}
      edit="{g.file}#{c.ptr}"
      label={c.label}
      {value}
      unsaved={live.changed(g.file, c.ptr)}
      empty="No link"
      help={c.help}
      properties={bindings ? bindings.properties('link') : null}
      onvalue={(v) => setConfig(c, v)}
    />
  {:else}
    <Field
      edit="{g.file}#{c.ptr}"
      label={c.label}
      type={c.type === 'boolean' ? 'boolean' : c.type === 'seg' ? 'seg' : 'select'}
      unset={c.default}
      value={c.type === 'boolean' ? !!value : (value ?? '')}
      options={optionList(c)}
      unsaved={live.changed(g.file, c.ptr)}
      onvalue={(v) => setConfig(c, v)}
    />
  {/if}
{/snippet}

<div class="group-fields">
  {#each leadSlots as c (c.edit)}{@render slots[c.slot]?.()}{/each}
  {#each settings as c (c.ptr)}{@render option(c)}{/each}
  {#each runsOf(fields) as run (run.list?.edit ?? run.fields[0].edit)}
    {#if run.fields}
      {@const halves = pairedHalves(run.fields)}
      {#each run.fields as f (f.edit)}{@render field(f, halves.has(f.edit))}{/each}
    {:else}
      {@const f = run.list}
      {#if imageList(f)}
        <ImageList
          label={f.label}
          items={f.items}
          addLabel="Add image"
          onmove={(from, to) => moveItem(f, from, to)}
          onremove={(i) => removeItem(f, i)}
          onadd={() => addItem(f)}
        >
          {#snippet row(fields, i, ctl)}
            {@render field(fields.find(isImage), false, { ...ctl, label: `${f.label} ${i + 1}` })}
            {#if fields.some((sub) => !isImage(sub))}{@render rows(
                fields.filter((sub) => !isImage(sub)),
                { inline: true },
              )}{/if}
          {/snippet}
        </ImageList>
      {:else}
        <ListField
          label={f.label}
          items={f.items}
          name={(fields, i) => itemName(f, fields, i)}
          addLabel={f.image === null ? 'Add' : 'Add image'}
          onmove={(from, to) => moveItem(f, from, to)}
          onremove={(i) => removeItem(f, i)}
          onadd={() => addItem(f)}
        >
          {#snippet item(fields)}{@render rows(fields)}{/snippet}
        </ListField>
      {/if}
    {/if}
  {/each}
  {#if g.widget && bindings}
    <MissingField
      edit="{g.file}#{missingPtr}"
      value={live.get(g.file, missingPtr) ?? 'hide'}
      unsaved={live.changed(g.file, missingPtr)}
      onvalue={setMissing}
    />
  {/if}
</div>

<style lang="scss">
  .group-fields {
    display: flex;
    flex-direction: column;
    gap: var(--gap-fields);
  }

  .group-fields__heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    min-height: 24px;
    color: var(--c-text-strong);
    font-family: var(--f-mono);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    line-height: var(--lh-16);
  }
</style>
