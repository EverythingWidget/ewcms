<script>
  import { tick, untrack } from 'svelte';
  import Field from '../fields/Field.svelte';
  import Button from '../controls/Button.svelte';
  import ListItemRow from '../controls/ListItemRow.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import BackHead from '../shell/BackHead.svelte';
  import ColorElement from '../fields/ColorElement.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { THEME } from '../../../render/files.js';
  import { COLS } from '../../../render/layout/grid.js';
  import { MAX_MIN_ROWS } from '../../../render/layout/index.js';
  import {
    TYPE_FONT_OF,
    TYPE_KEYS,
    TYPE_RESERVED,
    TYPE_ROLE_FOLLOWS,
    TYPE_SCALE,
    typeOf,
  } from '../../../render/layout/type.js';
  import editorConfig from 'virtual:editor-config';
  import { isTypeSpecimen } from '../../../render/layout/type-specimen.js';
  import { LINE_STYLES } from '../../../render/text.js';
  import { isObject } from '../../../render/is.js';
  import { swapView } from '../../lib/slide.js';
  import {
    CONTAINED,
    CONTAINED_MIN,
    containedOf,
    containedWidth,
  } from '../../../render/layout/contain.js';
  import {
    clampSpaceRows,
    spaceRows,
  } from '../../../render/layout/space.js';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge, actions } = $props();

  const THEME_ELEMENTS = [
    { id: 'color', icon: 'droplet', name: 'Color', sub: 'Palette and role colors' },
    { id: 'typography', icon: 'font', name: 'Typography', sub: 'Fonts and text styles' },
    { id: 'layout', icon: 'table-columns', name: 'Layout', sub: 'Contained width and section space' },
  ];
  const element = $derived(THEME_ELEMENTS.some((p) => p.id === ui.themeElement) ? ui.themeElement : '');
  const elementInfo = $derived(THEME_ELEMENTS.find((p) => p.id === element));
  let body = $state();
  let shownElement = untrack(() => element);
  $effect.pre(() => {
    const next = element;
    untrack(() => {
      if (next === shownElement || !body) return void (shownElement = next);
      const dir = next ? 1 : -1;
      shownElement = next;
      const play = swapView(body.parentElement, body);
      tick().then(() => play(dir));
    });
  });
  function showElement(id) {
    ui.themeElement = id;
    queueMicrotask(() => document.querySelector('.app__body')?.scrollTo(0, 0));
  }
  function backToTheme() {
    if (element === 'typography') actions.showSpecimen(false);
    ui.themeElement = '';
    queueMicrotask(() => document.querySelector('.app__body')?.scrollTo(0, 0));
  }

  const theme = () => live.get(THEME, '') || {};
  function set(key, value) {
    live.store.set(THEME, `/${key}`, value, { key: `text:${THEME}#/${key}`, source: 'panel' });
  }

  const TYPE_FIELDS = [
    ['min', 'Min (px)'],
    ['max', 'Max (px)'],
    ['line', 'Line'],
  ];
  const ownKey = $derived(JSON.stringify(typeOf(theme())));
  let themeType = $state(structuredClone(TYPE_SCALE));
  $effect(() => {
    ui.previewVersion;
    const mine = JSON.parse(ownKey);
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    const next = untrack(() => structuredClone($state.snapshot(themeType)));
    for (const k of Object.keys(TYPE_SCALE))
      for (const [key, suffix] of TYPE_KEYS) {
        const v = parseFloat(css.getPropertyValue(`--type-${k}-${suffix}`));
        if (mine[k]?.[key] === undefined && Number.isFinite(v)) next[k][key] = v;
      }
    themeType = next;
  });
  const specimen = $derived(isTypeSpecimen(ui.path));

  const fontOptions = (editorConfig.fonts || []).map((f) => [f.family, f.family]);
  const FONT_ROLE_LABEL = { display: 'Display font', body: 'Body font', nav: 'Navigation font' };
  const firstFamily = (stack) =>
    (stack || '')
      .split(',')[0]
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2');
  let themeStacks = $state({ display: '', body: '', nav: '' });
  $effect(() => {
    ui.previewVersion;
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    themeStacks = {
      display: css.getPropertyValue('--f-display').trim(),
      body: css.getPropertyValue('--f-body').trim(),
      nav: css.getPropertyValue('--f-nav').trim(),
    };
  });
  const roleFontName = (role) => {
    const style = TYPE_ROLE_FOLLOWS[role];
    if (style && !live.get(THEME, `/typography/fonts/${role}`)) {
      const own = live.get(THEME, `/typography/${style}/font`);
      return own || firstFamily(themeStacks[TYPE_FONT_OF[style]]);
    }
    return firstFamily(themeStacks[role]);
  };
  const followLabel = (role) => {
    const style = TYPE_ROLE_FOLLOWS[role];
    return style ? LINE_STYLES.find(([k]) => k === style)[1] : '';
  };
  const rolePlaceholder = (role) => {
    if (!fontOptions.length) return 'The theme has none';
    const style = followLabel(role);
    return style ? `Same as ${style} (${roleFontName(role)})` : roleFontName(role);
  };
  const roleReset = (role) => {
    const style = followLabel(role);
    return {
      on: !!live.get(THEME, `/typography/fonts/${role}`),
      label: style ? `Same as ${style}` : `Use the theme’s ${FONT_ROLE_LABEL[role].toLowerCase()}`,
      title: style
        ? `Same as ${style} (${roleFontName(role)})`
        : roleFontName(role)
          ? `Use the theme’s (${roleFontName(role)})`
          : "Use the theme’s",
      run: () => setFontRole(role, ''),
    };
  };
  const styleFontPlaceholder = (k) => {
    const role = TYPE_FONT_OF[k];
    const label = FONT_ROLE_LABEL[role] || 'Font';
    const name = roleFontName(role);
    if (!fontOptions.length) return 'The theme has none';
    return name ? `${label} (${name})` : label;
  };
  function setFontRole(role, value) {
    if (!TYPE_RESERVED.fonts.includes(role)) return;
    const v = typeof value === 'string' ? value.trim() : '';
    const stored = live.get(THEME, '/typography');
    const type = isObject(stored) ? structuredClone($state.snapshot(stored)) : {};
    const fonts = { ...(isObject(type.fonts) ? type.fonts : {}) };
    if (v) fonts[role] = v;
    else delete fonts[role];
    if (Object.keys(fonts).length) type.fonts = fonts;
    else delete type.fonts;
    live.store.set(THEME, '/typography', Object.keys(type).length ? type : undefined, {
      key: `text:${THEME}#/typography/fonts/${role}`,
      source: 'panel',
    });
  }

  function setType(k, key, value) {
    if (key === 'font') {
      const v = typeof value === 'string' ? value.trim() : '';
      value = v || undefined;
    } else if (value !== undefined && !(typeof value === 'number' && value > 0)) return;
    const stored = live.get(THEME, '/typography');
    const type = isObject(stored) ? structuredClone($state.snapshot(stored)) : {};
    const style = { ...(isObject(type[k]) ? type[k] : {}), [key]: value };
    if (value === undefined) delete style[key];
    if (Object.keys(style).length) type[k] = style;
    else delete type[k];
    live.store.set(THEME, '/typography', Object.keys(type).length ? type : undefined, {
      key: `text:${THEME}#/typography/${k}/${key}`,
      source: 'panel',
    });
  }
  const contained = $derived.by(() => {
    return containedOf(theme());
  });
  const WINDOWS = [1280, 1366, 1440, 1536, 1920];
  const siteSpace = $derived(spaceRows(theme().layout?.sectionSpace));
  const siteSpacePhone = $derived(spaceRows(theme().layout?.sectionSpacePhone));
  function setContained(value) {
    if (!Number.isInteger(value) || value < CONTAINED_MIN || value > COLS) return;
    set('layout/containedCols', value);
  }
  function setSiteSpace(key, value, allowZero = false) {
    const n = value === undefined ? undefined : clampSpaceRows(value);
    if (value !== undefined && n === null) return;
    const stored = allowZero ? n : n || undefined;
    set(`layout/${key}`, stored);
  }
</script>

{#snippet spaceTip()}<b>Space between sections</b>: a number of grid rows of padding above every
  section except the first visible one of a page (that one already starts under the header).
  The first footer section uses it too. Empty or 0: none, so existing pages stay as they are.
  It is the same for every section: for more above one, leave empty rows above its
  widgets.{/snippet}

{#snippet spacePhoneTip()}<b>Space between sections (phone)</b>: the same setting below 760px.
  (empty: the same number of rows as desktop) 0 means none on phones, even when the desktop
  value is set.{/snippet}

<section class="app__body" aria-label="Theme" bind:this={body}>
  {#if !element}
    <AreaHead id="theme" {actions} />
    <ul class="theme-panel__areas">
      {#each THEME_ELEMENTS as s (s.id)}
        <li>
          <ListItemRow
            icon={s.icon}
            name={s.name}
            meta={s.sub}
            go
            data-theme-element={s.id}
            onclick={() => showElement(s.id)}
          />
        </li>
      {/each}
    </ul>
  {:else}
    <div class="theme-panel__head">
      <BackHead
        backLabel="Back to Theme"
        backTitle="Back to Theme"
        title={elementInfo.name}
        onback={backToTheme}
      >
        <span class="theme-panel__head-to">Theme</span>
      </BackHead>
    </div>

    {#if element === 'color'}
      <ColorElement {live} {bridge} />
    {:else if element === 'typography'}
      <div class="theme-panel__element">
        <Hint flush>
          The usual size of each text style, in pixels: it grows with the window between Min and Max.
          When they are the same, the size is fixed. (empty: the theme’s, shown greyed) Font (empty: the Display or Body font, the
          theme’s, shown greyed). Navigation font (the menu in the
          header and on phones) (empty: Same as Label).
        </Hint>
        <div class="theme-panel__preview">
          <Button
            label={specimen ? 'Close preview' : 'Preview'}
            title={specimen ? 'Back to the page you were on' : 'Every text style on a page of its own'}
            aria-pressed={specimen}
            onclick={() => actions.showSpecimen(!specimen)}
          />
        </div>
        <div class="fields">
          {#each TYPE_RESERVED.fonts as role (role)}
            <Field
              edit="{THEME}#/typography/fonts/{role}"
              label={FONT_ROLE_LABEL[role]}
              type="select"
              options={fontOptions}
              placeholder={rolePlaceholder(role)}
              disabled={!fontOptions.length}
              value={live.get(THEME, `/typography/fonts/${role}`)}
              unsaved={live.changed(THEME, `/typography/fonts/${role}`)}
              reset={roleReset(role)}
              onvalue={(value) => setFontRole(role, value)}
            />
          {/each}
        </div>
        <div class="theme-panel__styles">
          {#each LINE_STYLES as [k, name, tag] (k)}
            <div class="style-row">
              <p class="theme-panel__style-name">{name} · {tag.toUpperCase()}</p>
              <div class="theme-panel__scale">
                {#each TYPE_FIELDS as [key, label] (key)}
                  <Field
                    edit="{THEME}#/typography/{k}/{key}"
                    {label}
                    type="number"
                    min={key === 'line' ? 0.05 : 1}
                    step={key === 'line' ? 0.05 : 1}
                    empty
                    placeholder={String(themeType[k][key])}
                    value={live.get(THEME, `/typography/${k}/${key}`)}
                    unsaved={live.changed(THEME, `/typography/${k}/${key}`)}
                    reset={{
                      on: live.get(THEME, `/typography/${k}/${key}`) != null,
                      label: "Use the theme’s",
                      title: `Use the theme’s (${themeType[k][key]})`,
                      run: () => setType(k, key, undefined),
                    }}
                    onvalue={(value) => setType(k, key, value)}
                  />
                {/each}
              </div>
              <div class="theme-panel__style-font">
                <Field
                  edit="{THEME}#/typography/{k}/font"
                  label="Font"
                  type="select"
                  options={fontOptions}
                  placeholder={styleFontPlaceholder(k)}
                  disabled={!fontOptions.length}
                  value={live.get(THEME, `/typography/${k}/font`)}
                  unsaved={live.changed(THEME, `/typography/${k}/font`)}
                  reset={{
                    on: !!live.get(THEME, `/typography/${k}/font`),
                    label: 'Use the default font for this style',
                    title: styleFontPlaceholder(k),
                    run: () => setType(k, 'font', undefined),
                  }}
                  onvalue={(value) => setType(k, 'font', value)}
                />
              </div>
            </div>
          {/each}
        </div>
      </div>
    {:else if element === 'layout'}
      <div class="theme-panel__element">
        <Hint flush>
          How wide a contained section is: columns of the {COLS}-column grid ({CONTAINED_MIN}–{COLS};
          {CONTAINED} by default), centred and never nearer the edges than the side margins. Its widgets keep
          their columns: they scale with it. Phones: the full width inside the margins.
        </Hint>
        <div class="fields">
          <Field
            edit="{THEME}#/layout/containedCols"
            label="Contained width (columns)"
            type="number"
            min={CONTAINED_MIN}
            max={COLS}
            value={contained}
            unsaved={live.changed(THEME, '/layout/containedCols')}
            onvalue={setContained}
          />
          <Field
            edit="{THEME}#/layout/sectionSpace"
            label="Space between sections"
            type="number"
            min={0}
            max={MAX_MIN_ROWS}
            half
            empty
            placeholder="0"
            value={siteSpace ?? undefined}
            help="Rows of the grid between sections. Empty or 0: none. The first section of a page starts under the header and does not use this."
            tip={spaceTip}
            unsaved={live.changed(THEME, '/layout/sectionSpace')}
            onvalue={(value) => setSiteSpace('sectionSpace', value)}
          />
          <Field
            edit="{THEME}#/layout/sectionSpacePhone"
            label="Space between sections (phone)"
            type="number"
            min={0}
            max={MAX_MIN_ROWS}
            half
            empty
            placeholder={String(siteSpace ?? 0)}
            value={siteSpacePhone ?? undefined}
            help="On phones. (empty: the same number of rows as desktop)"
            tip={spacePhoneTip}
            unsaved={live.changed(THEME, '/layout/sectionSpacePhone')}
            onvalue={(value) => setSiteSpace('sectionSpacePhone', value, true)}
          />
        </div>
        <ul class="theme-panel__widths" aria-label="Contained width at common window sizes">
          {#each WINDOWS as w (w)}
            <li><span>{w}</span><strong>{Math.round(containedWidth(w, contained))} px</strong></li>
          {/each}
        </ul>
      </div>
    {/if}
  {/if}
</section>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .theme-panel__areas {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .theme-panel__head {
    position: sticky;
    top: -12px;
    z-index: 1;
    margin: -12px 0 var(--space-1);
    padding: 12px 0 4px;
    background: var(--c-surface);
  }

  .theme-panel__head-to {
    @include ellipsis;
    color: var(--c-text-quiet);
  }

  .theme-panel__element {
    @include stack(var(--space-3));
  }


  .theme-panel__preview :global(.button) {
    width: 100%;
  }

  .theme-panel__styles {
    @include stack(var(--space-5));
  }

  .theme-panel__style-name {
    @include row(var(--space-2));
    margin: 0 0 var(--space-2);
    min-height: 24px;
    color: var(--c-text-strong);
    font-family: var(--f-mono);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    line-height: var(--lh-16);
  }

  .theme-panel__style-font {
    margin-top: var(--gap-fields);
  }

  .theme-panel__scale {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--gap-fields);
  }

  .theme-panel__widths {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    @include muted;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
    }

    strong {
      color: var(--c-text);
      font-weight: var(--fw-regular);
    }
  }
</style>
