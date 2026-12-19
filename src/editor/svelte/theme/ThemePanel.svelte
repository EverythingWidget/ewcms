<script>
  import { untrack } from 'svelte';
  import Field from '../fields/Field.svelte';
  import ResetArrow from '../controls/ResetArrow.svelte';
  import { expandClip } from '../../lib/grow.js';
  import Form from '../fields/Form.svelte';
  import { readFormSchema } from '../../forms/schema.js';
  import { layoutFormSchema } from '../../forms/panels.js';
  import colorForm from '../../forms/color.form.schema.json';
  import typographyForm from '../../forms/typography.form.schema.json';
  import layoutForm from '../../forms/layout.form.schema.json';
  import Button from '../controls/Button.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import ColorElement from '../fields/ColorElement.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { THEME } from '../../../render/content/files.js';
  import Hint from '../controls/Hint.svelte';
  import { googleFontError, normalizeGoogleFont } from '../../../render/layout/type.js';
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
  import { containedOf, containedWidth } from '../../../render/layout/contain.js';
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
  const buttonText = (key) => live.get(THEME, `/typography/buttons/${key}`);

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
  const navText = (key) => live.get(THEME, `/typography/nav/${key}`);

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
      schema={element === 'layout' ? layoutFormSchema(live) : SCHEMAS[element]}
      {live}
      {bridge}
      at="theme"
      transient
      slots={element === 'layout'
        ? {
            widths: layoutWidths,
            buttonShape: buttonShapeHead,
            buttonHint: buttonHint,
            navShape: navShapeHead,
            navHint: navHint,
            listDefaults: listDefaultsHead,
          }
        : {}}
    >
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
      {/if}
    </Form>
  {/if}
</section>

{#snippet layoutWidths()}
  <ul class="theme-panel__widths" aria-label="Contained width at common window sizes">
    {#each WINDOWS as w (w)}
      <li>
        <span>{w}</span><strong>{Math.round(containedWidth(w, contained))} px</strong>
      </li>
    {/each}
  </ul>
{/snippet}
{#snippet buttonShapeHead()}
  <p class="theme-panel__style-name">Button shape</p>
{/snippet}
{#snippet buttonHint()}
  <Hint>Button text is in Theme › Typography.</Hint>
{/snippet}
{#snippet navShapeHead()}
  <p class="theme-panel__style-name">Navigation shape</p>
{/snippet}
{#snippet navHint()}
  <Hint>Navigation text is in Theme › Typography.</Hint>
{/snippet}
{#snippet listDefaultsHead()}
  <p class="theme-panel__style-name">List defaults</p>
{/snippet}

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
