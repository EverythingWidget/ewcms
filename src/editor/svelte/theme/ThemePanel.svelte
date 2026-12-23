<script>
  import { untrack } from 'svelte';
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import { layoutFormSchema, typographyFormSchema, colorFormSchema } from '../../forms/panels.js';
  import Button from '../controls/Button.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import ColorElement from '../fields/ColorElement.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { THEME } from '../../../render/content/files.js';
  import { googleFontError, normalizeGoogleFont } from '../../../render/layout/type.js';
  import {
    TYPE_FONT_OF,
    TYPE_KEYS,
    TYPE_WEIGHTS,
    TYPE_RESERVED,
    TYPE_ROLE_FOLLOWS,
    fontsOf,
    TYPE_SCALE,
    typeOf,
  } from '../../../render/layout/type.js';
  import editorConfig from 'virtual:editor-config';
  import { isTypeSpecimen } from '../../../render/layout/type-specimen.js';
  import { LINE_STYLES } from '../../../render/text.js';
  import { isObject } from '../../../render/is.js';
  import { containedOf, containedWidth } from '../../../render/layout/contain.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { areaOf } from '../../areas.js';

  let { live, bridge, actions } = $props();

  const element = $derived(
    areaOf('theme').at.subs.includes(ui.themeElement) ? ui.themeElement : '',
  );

  const theme = () => live.get(THEME, '') || {};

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

  const addedFamilies = $derived(
    fontsOf(live.get(THEME, '/typography/families')).filter(
      (f) => !(editorConfig.fonts || []).some((m) => m.family === f.family),
    ),
  );
  const fontOptions = $derived(
    [...(editorConfig.fonts || []), ...addedFamilies].map((f) => [f.family, f.family]),
  );
  const families = $derived(
    Array.isArray(live.get(THEME, '/typography/families'))
      ? live.get(THEME, '/typography/families')
      : [],
  );
  let newFamily = $state('');
  let newFamilyError = $state('');
  let newWeights = $state('');

  function saveFamilies(next) {
    const stored = live.get(THEME, '/typography');
    const type = isObject(stored) ? structuredClone($state.snapshot(stored)) : {};
    if (next.length) type.families = next;
    else delete type.families;
    live.store.set(THEME, '/typography', Object.keys(type).length ? type : undefined, {
      key: `text:${THEME}#/typography/families`,
      source: 'panel',
    });
  }
  function setFamilyWeights(index, weights) {
    const next = structuredClone($state.snapshot(families));
    if (!weights.length) return;
    next[index] = { ...next[index], weights };
    saveFamilies(next);
  }
  function removeFamily(index) {
    const next = structuredClone($state.snapshot(families));
    next.splice(index, 1);
    saveFamilies(next);
  }
  const parseWeights = (text) =>
    [
      ...new Set(
        String(text ?? '')
          .split(/[\s,]+/)
          .map(Number)
          .filter((w) => TYPE_WEIGHTS.includes(w)),
      ),
    ].sort((a, b) => a - b);
  function addFamily() {
    const typed = newFamily.trim();
    const weights = parseWeights(newWeights);
    if (!typed || !weights.length) return;
    const family = normalizeGoogleFont(typed);
    if (!family) {
      newFamilyError = googleFontError(typed);
      return;
    }
    newFamilyError = '';
    const next = structuredClone($state.snapshot(families));
    const at = next.findIndex((f) => f.family === family);
    if (at >= 0)
      next[at] = {
        ...next[at],
        weights: [...new Set([...(next[at].weights || []), ...weights])].sort((a, b) => a - b),
      };
    else next.push({ family, weights });
    saveFamilies(next);
    newFamily = '';
    newWeights = '';
  }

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
          : 'Use the theme’s',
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

  const DEFAULT_WEIGHT = {
    title: 400,
    heading: 400,
    subheading: 400,
    statement: 400,
    paragraph: undefined,
    label: 400,
    small: undefined,
  };
  let themeLook = $state({});
  let themeBody = $state({});
  $effect(() => {
    ui.previewVersion;
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    const look = {};
    for (const k of Object.keys(TYPE_SCALE)) {
      const weight = parseFloat(css.getPropertyValue(`--type-${k}-weight`));
      const spacing =
        css.getPropertyValue(`--type-${k}-letter-spacing`).trim() ||
        css.getPropertyValue(`--type-${k}-tracking`).trim();
      const textCase = css.getPropertyValue(`--type-${k}-case`).trim();
      look[k] = {
        weight: Number.isFinite(weight) ? weight : DEFAULT_WEIGHT[k],
        letterSpacing: spacing,
        case: textCase || (k === 'label' ? 'Uppercase' : 'None'),
      };
    }
    themeLook = look;
    const bodySpacing =
      css.getPropertyValue('--body-letter-spacing').trim() ||
      css.getPropertyValue('--body-tracking').trim();
    themeBody = {
      size: css.getPropertyValue('--body-size').trim() || '14px',
      line: css.getPropertyValue('--body-lh').trim() || '1.55',
      weight: parseFloat(css.getPropertyValue('--body-weight')) || 400,
      letterSpacing: bodySpacing || 'normal',
    };
  });
  const typeValue = (group, key) => live.get(THEME, `/typography/${group}/${key}`);
  const typeReset = (group, key, detail) => {
    const value = typeValue(group, key);
    return {
      on: key === 'case' ? !!value : value != null,
      label: 'Use the theme’s',
      title: detail !== undefined ? `Use the theme’s (${detail})` : 'Use the theme’s',
      run: () => setType(group, key, undefined),
    };
  };

  function setType(k, key, value) {
    if (key === 'font' || key === 'case') {
      const v = typeof value === 'string' ? value.trim() : '';
      value = v || undefined;
    } else if (key === 'weight') {
      if (value !== undefined && !TYPE_WEIGHTS.includes(value)) return;
    } else if (key === 'letterSpacing') {
      if (value !== undefined && !(typeof value === 'number' && Number.isFinite(value))) return;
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
  let themeButton = $state({});
  $effect(() => {
    ui.previewVersion;
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    const weight = parseFloat(css.getPropertyValue('--btn-weight'));
    const textCase = css.getPropertyValue('--btn-case').trim();
    themeButton = {
      size: css.getPropertyValue('--btn-size').trim() || '12px',
      weight: Number.isFinite(weight) ? weight : undefined,
      letterSpacing:
        css.getPropertyValue('--btn-letter-spacing').trim() ||
        css.getPropertyValue('--btn-tracking').trim() ||
        '0.06em',
      case: textCase ? textCase[0].toUpperCase() + textCase.slice(1) : 'Uppercase',
      font: firstFamily(css.getPropertyValue('--btn-font')) || roleFontName('body'),
    };
  });

  let themeNav = $state({});
  $effect(() => {
    ui.previewVersion;
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    const weight = parseFloat(css.getPropertyValue('--nav-weight'));
    const textCase = css.getPropertyValue('--nav-case').trim();
    themeNav = {
      size: css.getPropertyValue('--nav-size').trim() || '12px',
      weight: Number.isFinite(weight) ? weight : undefined,
      letterSpacing:
        css.getPropertyValue('--nav-letter-spacing').trim() ||
        css.getPropertyValue('--nav-tracking').trim() ||
        '0.06em',
      case: textCase ? textCase[0].toUpperCase() + textCase.slice(1) : 'Uppercase',
    };
  });

  const look = $derived({
    fontOptions,
    rolePlaceholder,
    roleReset,
    fontPlaceholder: (group) =>
      group === 'buttons'
        ? fontOptions.length
          ? themeButton.font || 'The theme’s font'
          : 'The theme has none'
        : styleFontPlaceholder(group),
    fallback: (group, key) => {
      if (group === 'nav') return themeNav[key];
      if (group === 'body') return themeBody[key];
      if (group === 'buttons') return themeButton[key];
      if (key === 'min' || key === 'max' || key === 'line') return themeType[group]?.[key];
      if (key === 'letterSpacing') return themeLook[group]?.letterSpacing;
      return themeLook[group]?.[key];
    },
    typeReset: (group, key, fallback) => {
      const line = !['nav', 'body', 'buttons'].includes(group);
      const detail =
        line && (key === 'min' || key === 'max' || key === 'line')
          ? fallback
          : line && key === 'letterSpacing'
            ? fallback || 'the theme’s'
            : undefined;
      return typeReset(group, key, detail);
    },
    clear: (group) => setType(group, 'font', undefined),
  });

  const contained = $derived.by(() => {
    return containedOf(theme());
  });
  const WINDOWS = [1280, 1366, 1440, 1536, 1920];
</script>

<section class="app__body" aria-label="Theme">
  {#if element}
    <div class="theme-panel__head">
      <AreaHead id={element} {actions}>
        {#snippet trailing()}
          {#if element === 'color'}
            <InfoHelp label="About Color" help="color" />
          {:else if element === 'typography'}
            <InfoHelp label="About Typography" help="typography" />
          {/if}
        {/snippet}
      </AreaHead>
    </div>

    <Form
      schema={element === 'layout'
        ? layoutFormSchema(live)
        : element === 'typography'
          ? typographyFormSchema(live, look)
          : colorFormSchema()}
      {live}
      {bridge}
      at="theme"
      transient
      halves={element === 'typography'}
      slots={element === 'layout'
        ? { widths: layoutWidths }
        : element === 'color'
          ? { colorElement }
          : { preview, googleFonts }}
    />
  {/if}
</section>

{#snippet preview()}
  <div class="theme-panel__preview">
    <Button
      label={specimen ? 'Close preview' : 'Preview'}
      title={specimen ? 'Back to the page you were on' : 'Every text style on a page of its own'}
      aria-pressed={specimen}
      onclick={() => actions.showSpecimen(!specimen)}
    />
  </div>
{/snippet}

{#snippet googleFonts()}
  <div class="theme-panel__buttons">
    <p class="theme-panel__style-name">Google Fonts</p>
    {#each families as item, i (item.family)}
      <div class="fields">
        <Field label={item.family} type="none">
          {#snippet actions()}
            <Button
              variant="ghost"
              icon="trash"
              aria-label="Remove {item.family}"
              onclick={() => removeFamily(i)}
            />
          {/snippet}
          <Field
            label="Weights"
            placeholder="400, 700"
            value={(item.weights || []).join(', ')}
            onvalue={(value) => setFamilyWeights(i, parseWeights(value))}
          />
        </Field>
      </div>
    {/each}
    <div class="fields">
      <Field
        label="Family"
        placeholder="Montserrat"
        value={newFamily}
        error={newFamilyError}
        onvalue={(value) => {
          newFamily = typeof value === 'string' ? value : '';
          newFamilyError = '';
        }}
      />
      <Field
        label="Weights"
        placeholder="400, 700"
        value={newWeights}
        onvalue={(value) => (newWeights = typeof value === 'string' ? value : '')}
      />
      <Button label="Add font" onclick={addFamily} />
    </div>
  </div>
{/snippet}

{#snippet colorElement()}
  <ColorElement {live} {bridge} />
{/snippet}

{#snippet layoutWidths()}
  <ul class="theme-panel__widths" aria-label="Contained width at common window sizes">
    {#each WINDOWS as w (w)}
      <li>
        <span>{w}</span><strong>{Math.round(containedWidth(w, contained))} px</strong>
      </li>
    {/each}
  </ul>
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .theme-panel__head {
    position: sticky;
    top: calc(-1 * var(--space-3));
    z-index: 1;
    margin: calc(-1 * var(--space-3)) 0 var(--space-1);
    padding: var(--space-3) 0 var(--space-1);
    background: var(--c-surface);
  }

  .theme-panel__preview :global(.button) {
    width: 100%;
  }

  .theme-panel__style-name {
    @include row(var(--space-2));
    margin: 0 0 var(--space-2);
    min-height: var(--size-label);
    color: var(--c-text-strong);
    font-family: var(--f-mono);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    line-height: var(--lh-16);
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
