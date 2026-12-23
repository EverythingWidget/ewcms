import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load } from '../helpers/dom.mjs';

after(cleanup);

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SPACERS = [
  'src/editor/svelte/widgets/WidgetSource.svelte',
  'src/editor/svelte/content/ScrollBackdrop.svelte',
  'src/editor/svelte/fields/GroupFields.svelte',
];
const CALLERS = [
  'src/editor/svelte/widgets/WidgetSource.svelte',
  'src/editor/svelte/content/ScrollBackdrop.svelte',
  'src/editor/svelte/fields/GroupFields.svelte',
  'src/editor/svelte/dialogs/FirstRunDialog.svelte',
  'src/editor/svelte/dialogs/PreviewDialog.svelte',
  'src/editor/svelte/templates/TemplateWidgetFields.svelte',
  'src/editor/svelte/fields/SlugField.svelte',
  'src/editor/svelte/site-settings/SiteSettingsPanel.svelte',
  'src/editor/svelte/dialogs/ItemDialog.svelte',
  'src/editor/svelte/fields/AspectField.svelte',
  'src/editor/svelte/widgets/WidgetMotion.svelte',
];
const HINT_FIELD_GLOBAL =
  /:global\([^)]*(?:\.hint\b|\.field(?:__label|__name|__hint)?\b|first-run-dialog__note|preview-dialog__hint|template-widget-fields__size|slug-field__note|widget-source__hint|scroll-backdrop__note|lang-note|entrance-page-curtain__note)/;

test('WidgetSource, ScrollBackdrop, and GroupFields have no transparent hr spacers', async () => {
  for (const rel of SPACERS) {
    const src = await readFile(resolve(repo, rel), 'utf8');
    assert.equal(src.includes('<hr'), false, rel);
    assert.equal(/border-top:\s*1px solid transparent/.test(src), false, rel);
    assert.equal(src.includes('widget-source__line'), false, rel);
    assert.equal(src.includes('group-fields__line'), false, rel);
    assert.equal(src.includes('scroll-backdrop__line'), false, rel);
  }
});

test('Hint and Field callers render without :global class overrides', async () => {
  for (const rel of CALLERS) {
    const src = await readFile(resolve(repo, rel), 'utf8');
    assert.equal(HINT_FIELD_GLOBAL.test(src), false, rel);
    assert.equal(src.includes(':global(.hint'), false, rel);
  }

  const hint = await readFile(resolve(repo, 'src/editor/svelte/controls/Hint.svelte'), 'utf8');
  const field = await readFile(resolve(repo, 'src/editor/svelte/fields/Field.svelte'), 'utf8');
  assert.match(hint, /--hint-min-height/);
  assert.match(hint, /--hint-margin/);
  assert.match(hint, /--hint-color/);
  assert.match(hint, /--hint-gap/);
  assert.match(hint, /clip/);
  assert.match(field, /--field-label-color/);
});

test('Hint clip and layout vars render on the note', async () => {
  const { Component, mount, flushSync, createRawSnippet } = await load('controls/Hint.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const children = createRawSnippet(() => ({ render: () => '<span>Clipped note</span>' }));
  mount(Component, {
    target,
    props: { clip: true, flush: true, class: 'slug-field__note', children },
  });
  flushSync();
  const root = target.querySelector('.hint');
  assert.ok(root.classList.contains('hint--clip'));
  assert.ok(root.classList.contains('hint--flush'));
  assert.ok(root.classList.contains('slug-field__note'));
  target.remove();
});
