<script>
  import { untrack } from 'svelte';
  import Field from '../fields/Field.svelte';
  import ResetArrow from '../controls/ResetArrow.svelte';
  import { expandClip } from '../../lib/grow.js';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import colorForm from '../../forms/color.form.schema.json';
  import typographyForm from '../../forms/typography.form.schema.json';
  import layoutForm from '../../forms/layout.form.schema.json';
  import Button from '../controls/Button.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import ColorElement from '../fields/ColorElement.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { THEME } from '../../../render/content/files.js';
  import { COLS } from '../../../render/layout/grid.js';
  import { MAX_MIN_ROWS } from '../../../render/layout/index.js';
  import Hint from '../controls/Hint.svelte';
  import {
    BUTTON_SURFACES,
    NAV_ACTIVE_STYLES,
  } from '../../../render/layout/contain.js';
  import { STYLE_KEYS } from '../../../widgets/list/item-style.js';
  import {
    TYPE_CASES,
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
  import { CONTAINED_MIN, containedOf, containedWidth } from '../../../render/layout/contain.js';
  import { clampSpaceRows, spaceRows } from '../../../render/layout/space.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { areaOf } from '../../areas.js';

  let { live, bridge, actions } = $props();

  const SCHEMAS = Object.fromEntries(
    [colorForm, typographyForm, layoutForm].map((s) => [s.id, readFormSchema(s)]),
  );

  const element = $derived(
    areaOf('theme').at.subs.includes(ui.themeElement) ? ui.themeElement : '',
  );

  const theme = () => live.get(THEME, '') || {};
  function set(key, value) {
    live.store.set(THEME, `/${key}`, value, { key: `text:${THEME}#/${key}`, source: 'panel' });
  }

  const TYPE_FIELDS = [
    ['min', 'Min (px)'],
    ['max', 'Max (px)'],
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
    const family = newFamily.trim();
    const weights = parseWeights(newWeights);
    if (!family || !weights.length) return;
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

  const WEIGHT_OPTIONS = TYPE_WEIGHTS.map((w) => [w, String(w)]);
  const CASE_OPTIONS = TYPE_CASES.map((c) => [c, c[0].toUpperCase() + c.slice(1)]);
  const BODY_FIELDS = [
    ['size', 'Size (px)'],
    ['line', 'Line height'],
    ['letterSpacing', 'Letter spacing'],
  ];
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
  const lookValue = (k, key) => live.get(THEME, `/typography/${k}/${key}`);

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
  const SURFACE_OPTIONS = BUTTON_SURFACES.map((v) => [v, v[0].toUpperCase() + v.slice(1)]);
  const BUTTON_SHAPE_FIELDS = [
    ['radius', 'Corner radius (px)'],
    ['paddingX', 'Padding left/right (px)'],
    ['paddingY', 'Padding top/bottom (px)'],
  ];
  let themeButton = $state({});
  let themeRadius = $state('');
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
      radius: css.getPropertyValue('--btn-radius').trim() || '999px',
      paddingX: css.getPropertyValue('--btn-pad-x').trim() || '20px',
      paddingY: css.getPropertyValue('--btn-pad-y').trim() || '12px',
      surface: css.getPropertyValue('--btn-backdrop').trim() === 'none' ? 'flat' : 'glass',
    };
    themeRadius = css.getPropertyValue('--radius').trim() || '6px';
  });
  const buttonText = (key) => live.get(THEME, `/typography/buttons/${key}`);
  const buttonShape = (key) => live.get(THEME, `/layout/buttons/${key}`);

  const ACTIVE_STYLE_OPTIONS = NAV_ACTIVE_STYLES.map((v) => [v, v[0].toUpperCase() + v.slice(1)]);
  const NAV_SHAPE_FIELDS = [
    ['radius', 'Corner radius (px)'],
    ['activeRadius', 'Active corner radius (px)'],
  ];
  const LIST_DEFAULT_FIELDS = [
    ['radius', 'Corner radius (px)'],
    ['padding', 'Padding (px)'],
  ];
  const IMAGE_RATIO_OPTIONS = STYLE_KEYS.imageRatio.map((r) => [r, r]);
  let themeNav = $state({});
  let themeList = $state({});
  $effect(() => {
    ui.previewVersion;
    const root = bridge.doc?.documentElement;
    if (!root) return;
    const css = root.ownerDocument.defaultView.getComputedStyle(root);
    const weight = parseFloat(css.getPropertyValue('--nav-weight'));
    const textCase = css.getPropertyValue('--nav-case').trim();
    const radius = css.getPropertyValue('--nav-radius').trim();
    themeNav = {
      size: css.getPropertyValue('--nav-size').trim() || '12px',
      weight: Number.isFinite(weight) ? weight : undefined,
      letterSpacing:
        css.getPropertyValue('--nav-letter-spacing').trim() ||
        css.getPropertyValue('--nav-tracking').trim() ||
        '0.06em',
      case: textCase ? textCase[0].toUpperCase() + textCase.slice(1) : 'Uppercase',
      radius: radius || '0',
      activeRadius: css.getPropertyValue('--nav-active-radius').trim() || radius || '0',
      activeStyle:
        css.getPropertyValue('--nav-active-line').trim() === 'underline' ? 'underline' : 'fill',
    };
    themeList = {
      radius: css.getPropertyValue('--item-radius').trim() || '4px',
      padding: css.getPropertyValue('--item-pad').trim() || '0px',
      imageRatio: css.getPropertyValue('--item-image-ratio').trim().replace(/\s*\/\s*/, '/') || '4/5',
    };
  });
  const navText = (key) => live.get(THEME, `/typography/nav/${key}`);
  const navShape = (key) => live.get(THEME, `/layout/nav/${key}`);
  const listDefault = (key) => live.get(THEME, `/layout/list/${key}`);

  function setLayout(path, value) {
    const stored = live.get(THEME, '/layout');
    const layout = isObject(stored) ? structuredClone($state.snapshot(stored)) : {};
    const parts = path.split('/');
    const group = parts.length === 2 ? parts[0] : '';
    const holder = group
      ? (layout[group] = { ...(isObject(layout[group]) ? layout[group] : {}) })
      : layout;
    const key = parts[parts.length - 1];
    if (value === undefined) delete holder[key];
    else holder[key] = value;
    for (const g of ['buttons', 'nav', 'list'])
      if (isObject(layout[g]) && !Object.keys(layout[g]).length) delete layout[g];
    live.store.set(THEME, '/layout', Object.keys(layout).length ? layout : undefined, {
      key: `text:${THEME}#/layout/${path}`,
      source: 'panel',
    });
  }
  function setRadius(value) {
    if (value !== undefined && !(typeof value === 'number' && value >= 0)) return;
    setLayout('radius', value);
  }
  function setNavShape(key, value) {
    if (key === 'activeStyle') {
      if (value !== undefined && !NAV_ACTIVE_STYLES.includes(value)) return;
    } else if (value !== undefined && !(typeof value === 'number' && value >= 0)) return;
    setLayout(`nav/${key}`, value);
  }
  function setListDefault(key, value) {
    if (key === 'imageRatio') {
      if (value !== undefined && !STYLE_KEYS.imageRatio.includes(value)) return;
    } else if (value !== undefined && !(typeof value === 'number' && value >= 0)) return;
    setLayout(`list/${key}`, value);
  }
  function setButtonShape(key, value) {
    if (key === 'surface') {
      if (value !== undefined && !BUTTON_SURFACES.includes(value)) return;
    } else if (value !== undefined && !(typeof value === 'number' && value >= 0)) return;
    setLayout(`buttons/${key}`, value);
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

    <Form schema={SCHEMAS[element]} {live} {bridge} at="theme" transient>
      {#if element === 'color'}
        <ColorElement {live} {bridge} />
      {:else if element === 'typography'}
        <div class="theme-panel__element">
          <div class="theme-panel__preview">
            <Button
              label={specimen ? 'Close preview' : 'Preview'}
              title={specimen
                ? 'Back to the page you were on'
                : 'Every text style on a page of its own'}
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
                help="fonts"
                helpButton={role === TYPE_RESERVED.fonts[0]}
                onvalue={(value) => setFontRole(role, value)}
              />
            {/each}
          </div>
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
                onvalue={(value) => (newFamily = typeof value === 'string' ? value : '')}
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
          <div class="theme-panel__buttons">
            <p class="theme-panel__style-name">Navigation text</p>
            <div class="fields">
              <Field
                edit="{THEME}#/typography/nav/size"
                label="Size (px)"
                type="number"
                min={1}
                step={1}
                empty
                half
                placeholder={themeNav.size ?? ''}
                value={navText('size')}
                unsaved={live.changed(THEME, '/typography/nav/size')}
                reset={{
                  on: navText('size') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('nav', 'size', undefined),
                }}
                onvalue={(value) => setType('nav', 'size', value)}
              />
              <Field
                edit="{THEME}#/typography/nav/letterSpacing"
                label="Letter spacing"
                type="number"
                step={0.01}
                empty
                half
                placeholder={themeNav.letterSpacing ?? ''}
                value={navText('letterSpacing')}
                unsaved={live.changed(THEME, '/typography/nav/letterSpacing')}
                reset={{
                  on: navText('letterSpacing') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('nav', 'letterSpacing', undefined),
                }}
                onvalue={(value) => setType('nav', 'letterSpacing', value)}
              />
            </div>
            <div class="theme-panel__look">
              <Field
                edit="{THEME}#/typography/nav/weight"
                label="Weight"
                type="seg"
                options={WEIGHT_OPTIONS}
                value={navText('weight') ?? themeNav.weight}
                unsaved={live.changed(THEME, '/typography/nav/weight')}
                reset={{
                  on: navText('weight') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('nav', 'weight', undefined),
                }}
                onvalue={(value) => setType('nav', 'weight', value)}
              />
              <Field
                edit="{THEME}#/typography/nav/case"
                label="Case"
                type="select"
                options={CASE_OPTIONS}
                placeholder={themeNav.case || 'Uppercase'}
                value={navText('case')}
                unsaved={live.changed(THEME, '/typography/nav/case')}
                reset={{
                  on: !!navText('case'),
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('nav', 'case', undefined),
                }}
                onvalue={(value) => setType('nav', 'case', value)}
              />
            </div>
            <Hint>Navigation shape is in Theme › Layout.</Hint>
          </div>
          <div class="theme-panel__styles">
            {#each LINE_STYLES as [k, name, tag] (k)}
              <div class="style-row">
                <p class="theme-panel__style-name">
                  {name} · {tag.toUpperCase()}
                  <InfoHelp
                    label="About {name}"
                    help="typeStyle"
                    helpPart={k}
                  />
                </p>
                <div class="fields">
                  {#each TYPE_FIELDS as [key, label] (key)}
                    <Field
                      edit="{THEME}#/typography/{k}/{key}"
                      {label}
                      type="number"
                      min={1}
                      step={1}
                      half
                      empty
                      placeholder={String(themeType[k][key])}
                      value={live.get(THEME, `/typography/${k}/${key}`)}
                      unsaved={live.changed(THEME, `/typography/${k}/${key}`)}
                      reset={{
                        on: live.get(THEME, `/typography/${k}/${key}`) != null,
                        label: 'Use the theme’s',
                        title: `Use the theme’s (${themeType[k][key]})`,
                        run: () => setType(k, key, undefined),
                      }}
                      help="typeStyle"
                      helpPart={k}
                      helpButton={false}
                      onvalue={(value) => setType(k, key, value)}
                    />
                  {/each}
                </div>
                <div class="fields theme-panel__spacing">
                  <Field
                    edit="{THEME}#/typography/{k}/line"
                    label="Line height"
                    type="number"
                    min={0.05}
                    step={0.05}
                    empty
                    half
                    placeholder={String(themeType[k].line)}
                    value={live.get(THEME, `/typography/${k}/line`)}
                    unsaved={live.changed(THEME, `/typography/${k}/line`)}
                    reset={{
                      on: live.get(THEME, `/typography/${k}/line`) != null,
                      label: 'Use the theme’s',
                      title: `Use the theme’s (${themeType[k].line})`,
                      run: () => setType(k, 'line', undefined),
                    }}
                    help="typeStyle"
                    helpPart={k}
                    helpButton={false}
                    onvalue={(value) => setType(k, 'line', value)}
                  />
                  <Field
                    edit="{THEME}#/typography/{k}/letterSpacing"
                    label="Letter spacing"
                    type="number"
                    step={0.01}
                    empty
                    half
                    placeholder={themeLook[k]?.letterSpacing || ''}
                    value={lookValue(k, 'letterSpacing')}
                    unsaved={live.changed(THEME, `/typography/${k}/letterSpacing`)}
                    reset={{
                      on: lookValue(k, 'letterSpacing') != null,
                      label: 'Use the theme’s',
                      title: `Use the theme’s (${themeLook[k]?.letterSpacing || 'the theme’s'})`,
                      run: () => setType(k, 'letterSpacing', undefined),
                    }}
                    help="typeStyle"
                    helpPart={k}
                    helpButton={false}
                    onvalue={(value) => setType(k, 'letterSpacing', value)}
                  />
                </div>
                <div class="theme-panel__look">
                  <Field
                    edit="{THEME}#/typography/{k}/weight"
                    label="Weight"
                    type="seg"
                    options={WEIGHT_OPTIONS}
                    value={lookValue(k, 'weight') ?? themeLook[k]?.weight}
                    unsaved={live.changed(THEME, `/typography/${k}/weight`)}
                    reset={{
                      on: lookValue(k, 'weight') != null,
                      label: 'Use the theme’s',
                      title: 'Use the theme’s',
                      run: () => setType(k, 'weight', undefined),
                    }}
                    help="typeStyle"
                    helpPart={k}
                    helpButton={false}
                    onvalue={(value) => setType(k, 'weight', value)}
                  />
                  <Field
                    edit="{THEME}#/typography/{k}/case"
                    label="Case"
                    type="select"
                    options={CASE_OPTIONS}
                    placeholder={themeLook[k]?.case || 'None'}
                    value={lookValue(k, 'case')}
                    unsaved={live.changed(THEME, `/typography/${k}/case`)}
                    reset={{
                      on: !!lookValue(k, 'case'),
                      label: 'Use the theme’s',
                      title: 'Use the theme’s',
                      run: () => setType(k, 'case', undefined),
                    }}
                    help="typeStyle"
                    helpPart={k}
                    helpButton={false}
                    onvalue={(value) => setType(k, 'case', value)}
                  />
                </div>
                <div class="theme-panel__style-font">
                  <Field
                    edit="{THEME}#/typography/{k}/font"
                    label="Font"
                    hideLabel
                    type="select"
                    options={fontOptions}
                    placeholder={styleFontPlaceholder(k)}
                    disabled={!fontOptions.length}
                    value={live.get(THEME, `/typography/${k}/font`)}
                    unsaved={live.changed(THEME, `/typography/${k}/font`)}
                    help="typeStyle"
                    helpPart={k}
                    helpButton={false}
                    onvalue={(value) => setType(k, 'font', value)}
                  />
                  {#if live.get(THEME, `/typography/${k}/font`)}
                    <div class="theme-panel__font-reset" transition:expandClip>
                      <ResetArrow
                        title={styleFontPlaceholder(k)}
                        label="Use the default font for this style"
                        onclick={() => setType(k, 'font', undefined)}
                      />
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
          <div class="style-row theme-panel__body">
            <p class="theme-panel__style-name">Body</p>
            <div class="theme-panel__scale">
              {#each BODY_FIELDS as [key, label] (key)}
                <Field
                  edit="{THEME}#/typography/body/{key}"
                  {label}
                  type="number"
                  step={key === 'letterSpacing' ? 0.01 : key === 'line' ? 0.05 : 1}
                  empty
                  placeholder={String(themeBody[key] ?? '')}
                  value={live.get(THEME, `/typography/body/${key}`)}
                  unsaved={live.changed(THEME, `/typography/body/${key}`)}
                  reset={{
                    on: live.get(THEME, `/typography/body/${key}`) != null,
                    label: 'Use the theme’s',
                    title: 'Use the theme’s',
                    run: () => setType('body', key, undefined),
                  }}
                  onvalue={(value) => setType('body', key, value)}
                />
              {/each}
            </div>
            <div class="theme-panel__look">
              <Field
                edit="{THEME}#/typography/body/weight"
                label="Weight"
                type="seg"
                options={WEIGHT_OPTIONS}
                value={live.get(THEME, '/typography/body/weight') ?? themeBody.weight}
                unsaved={live.changed(THEME, '/typography/body/weight')}
                reset={{
                  on: live.get(THEME, '/typography/body/weight') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('body', 'weight', undefined),
                }}
                onvalue={(value) => setType('body', 'weight', value)}
              />
            </div>
          </div>
          <div class="theme-panel__buttons">
            <p class="theme-panel__style-name">Button text</p>
            <div class="fields">
              <Field
                edit="{THEME}#/typography/buttons/size"
                label="Size (px)"
                type="number"
                min={1}
                step={1}
                empty
                half
                placeholder={themeButton.size ?? ''}
                value={buttonText('size')}
                unsaved={live.changed(THEME, '/typography/buttons/size')}
                reset={{
                  on: buttonText('size') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('buttons', 'size', undefined),
                }}
                onvalue={(value) => setType('buttons', 'size', value)}
              />
              <Field
                edit="{THEME}#/typography/buttons/letterSpacing"
                label="Letter spacing"
                type="number"
                step={0.01}
                empty
                half
                placeholder={themeButton.letterSpacing ?? ''}
                value={buttonText('letterSpacing')}
                unsaved={live.changed(THEME, '/typography/buttons/letterSpacing')}
                reset={{
                  on: buttonText('letterSpacing') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('buttons', 'letterSpacing', undefined),
                }}
                onvalue={(value) => setType('buttons', 'letterSpacing', value)}
              />
            </div>
            <div class="theme-panel__look">
              <Field
                edit="{THEME}#/typography/buttons/weight"
                label="Weight"
                type="seg"
                options={WEIGHT_OPTIONS}
                value={buttonText('weight') ?? themeButton.weight}
                unsaved={live.changed(THEME, '/typography/buttons/weight')}
                reset={{
                  on: buttonText('weight') != null,
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('buttons', 'weight', undefined),
                }}
                onvalue={(value) => setType('buttons', 'weight', value)}
              />
              <Field
                edit="{THEME}#/typography/buttons/case"
                label="Case"
                type="select"
                options={CASE_OPTIONS}
                placeholder={themeButton.case || 'Uppercase'}
                value={buttonText('case')}
                unsaved={live.changed(THEME, '/typography/buttons/case')}
                reset={{
                  on: !!buttonText('case'),
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setType('buttons', 'case', undefined),
                }}
                onvalue={(value) => setType('buttons', 'case', value)}
              />
            </div>
            <div class="theme-panel__style-font">
              <Field
                edit="{THEME}#/typography/buttons/font"
                label="Font"
                hideLabel
                type="select"
                options={fontOptions}
                placeholder={fontOptions.length
                  ? themeButton.font || 'The theme’s font'
                  : 'The theme has none'}
                disabled={!fontOptions.length}
                value={buttonText('font')}
                unsaved={live.changed(THEME, '/typography/buttons/font')}
                onvalue={(value) => setType('buttons', 'font', value)}
              />
              {#if buttonText('font')}
                <div class="theme-panel__font-reset" transition:expandClip>
                  <ResetArrow
                    title="Use the theme’s"
                    label="Use the theme’s"
                    onclick={() => setType('buttons', 'font', undefined)}
                  />
                </div>
              {/if}
            </div>
            <Hint>Button shape is in Theme › Layout.</Hint>
          </div>
        </div>
      {:else if element === 'layout'}
        <div class="theme-panel__element">
          <div class="fields">
            <Field
              edit="{THEME}#/layout/containedCols"
              label="Contained width (columns)"
              type="number"
              min={CONTAINED_MIN}
              max={COLS}
              value={contained}
              unsaved={live.changed(THEME, '/layout/containedCols')}
              help="contained"
              onvalue={setContained}
            />
            <Field
              edit="{THEME}#/layout/sectionSpace"
              label="Space between sections"
              type="number"
              min={0}
              max={MAX_MIN_ROWS}
              empty
              placeholder="0"
              value={siteSpace ?? undefined}
              help="sectionSpace"
              unsaved={live.changed(THEME, '/layout/sectionSpace')}
              onvalue={(value) => setSiteSpace('sectionSpace', value)}
            />
            <Field
              edit="{THEME}#/layout/sectionSpacePhone"
              label="Space between sections (phone)"
              type="number"
              min={0}
              max={MAX_MIN_ROWS}
              empty
              placeholder={String(siteSpace ?? 0)}
              value={siteSpacePhone ?? undefined}
              help="sectionSpace"
              helpButton={false}
              unsaved={live.changed(THEME, '/layout/sectionSpacePhone')}
              onvalue={(value) => setSiteSpace('sectionSpacePhone', value, true)}
            />
          </div>
          <div class="fields">
            <Field
              edit="{THEME}#/layout/radius"
              label="Corner radius (px)"
              type="number"
              min={0}
              step={1}
              empty
              placeholder={themeRadius}
              value={live.get(THEME, '/layout/radius')}
              unsaved={live.changed(THEME, '/layout/radius')}
              reset={{
                on: live.get(THEME, '/layout/radius') != null,
                label: 'Use the theme’s',
                title: 'Use the theme’s',
                run: () => setRadius(undefined),
              }}
              onvalue={setRadius}
            />
          </div>
          <div class="theme-panel__buttons">
            <p class="theme-panel__style-name">Button shape</p>
            <div class="fields">
              {#each BUTTON_SHAPE_FIELDS as [key, label] (key)}
                <Field
                  edit="{THEME}#/layout/buttons/{key}"
                  {label}
                  type="number"
                  min={0}
                  step={1}
                  empty
                  placeholder={themeButton[key] ?? ''}
                  value={buttonShape(key)}
                  unsaved={live.changed(THEME, `/layout/buttons/${key}`)}
                  reset={{
                    on: buttonShape(key) != null,
                    label: 'Use the theme’s',
                    title: 'Use the theme’s',
                    run: () => setButtonShape(key, undefined),
                  }}
                  onvalue={(value) => setButtonShape(key, value)}
                />
              {/each}
              <Field
                edit="{THEME}#/layout/buttons/surface"
                label="Surface"
                type="seg"
                options={SURFACE_OPTIONS}
                value={buttonShape('surface') ?? themeButton.surface}
                unsaved={live.changed(THEME, '/layout/buttons/surface')}
                reset={{
                  on: !!buttonShape('surface'),
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setButtonShape('surface', undefined),
                }}
                onvalue={(value) => setButtonShape('surface', value)}
              />
            </div>
            <Hint>Button text is in Theme › Typography.</Hint>
          </div>
          <div class="theme-panel__buttons">
            <p class="theme-panel__style-name">Navigation shape</p>
            <div class="fields">
              {#each NAV_SHAPE_FIELDS as [key, label] (key)}
                <Field
                  edit="{THEME}#/layout/nav/{key}"
                  {label}
                  type="number"
                  min={0}
                  step={1}
                  empty
                  placeholder={themeNav[key] ?? ''}
                  value={navShape(key)}
                  unsaved={live.changed(THEME, `/layout/nav/${key}`)}
                  reset={{
                    on: navShape(key) != null,
                    label: 'Use the theme’s',
                    title: 'Use the theme’s',
                    run: () => setNavShape(key, undefined),
                  }}
                  onvalue={(value) => setNavShape(key, value)}
                />
              {/each}
              <Field
                edit="{THEME}#/layout/nav/activeStyle"
                label="Active style"
                type="seg"
                options={ACTIVE_STYLE_OPTIONS}
                value={navShape('activeStyle') ?? themeNav.activeStyle}
                unsaved={live.changed(THEME, '/layout/nav/activeStyle')}
                reset={{
                  on: !!navShape('activeStyle'),
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setNavShape('activeStyle', undefined),
                }}
                onvalue={(value) => setNavShape('activeStyle', value)}
              />
            </div>
            <Hint>Navigation text is in Theme › Typography.</Hint>
          </div>
          <div class="theme-panel__buttons">
            <p class="theme-panel__style-name">List defaults</p>
            <div class="fields">
              {#each LIST_DEFAULT_FIELDS as [key, label] (key)}
                <Field
                  edit="{THEME}#/layout/list/{key}"
                  {label}
                  type="number"
                  min={0}
                  step={1}
                  empty
                  placeholder={themeList[key] ?? ''}
                  value={listDefault(key)}
                  unsaved={live.changed(THEME, `/layout/list/${key}`)}
                  reset={{
                    on: listDefault(key) != null,
                    label: 'Use the theme’s',
                    title: 'Use the theme’s',
                    run: () => setListDefault(key, undefined),
                  }}
                  onvalue={(value) => setListDefault(key, value)}
                />
              {/each}
              <Field
                edit="{THEME}#/layout/list/imageRatio"
                label="Image ratio"
                type="select"
                options={IMAGE_RATIO_OPTIONS}
                placeholder={themeList.imageRatio || '4/5'}
                value={listDefault('imageRatio')}
                unsaved={live.changed(THEME, '/layout/list/imageRatio')}
                reset={{
                  on: !!listDefault('imageRatio'),
                  label: 'Use the theme’s',
                  title: 'Use the theme’s',
                  run: () => setListDefault('imageRatio', undefined),
                }}
                onvalue={(value) => setListDefault('imageRatio', value)}
              />
            </div>
          </div>
          <ul class="theme-panel__widths" aria-label="Contained width at common window sizes">
            {#each WINDOWS as w (w)}
              <li>
                <span>{w}</span><strong>{Math.round(containedWidth(w, contained))} px</strong>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </Form>
  {/if}
</section>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .theme-panel__head {
    position: sticky;
    top: -12px;
    z-index: 1;
    margin: -12px 0 var(--space-1);
    padding: 12px 0 4px;
    background: var(--c-surface);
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
    display: flex;
    align-items: center;
    margin-top: var(--gap-fields);

    > :global(.field) {
      flex: 1;
      min-width: 0;
    }
  }

  .theme-panel__font-reset {
    display: flex;
    flex: none;
    min-width: 0;
    padding-inline-start: var(--space-2);
    overflow: hidden;

    > :global(.reset-arrow) {
      width: 32px;
      height: 32px;
      margin: 0;
      border-radius: var(--radius-md);
      --reset-hover-bg: var(--c-fill-hover);
    }
  }

  .theme-panel__spacing {
    margin-top: var(--gap-fields);
  }

  .theme-panel__look {
    display: grid;
    gap: var(--gap-fields);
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
