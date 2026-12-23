import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load, cleanup, document } from '../helpers/dom.mjs';

after(cleanup);

test('ConfirmRow renders message, focuses Cancel on mount, and invokes cancel and confirm callbacks', async () => {
  const { Component, mount, unmount, flushSync } = await load('controls/ConfirmRow.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  let cancelled = 0;
  let confirmed = 0;
  const app = mount(Component, {
    target,
    props: {
      message: 'Delete About?',
      confirmLabel: 'Remove',
      oncancel: () => (cancelled += 1),
      onconfirm: () => (confirmed += 1),
    },
  });
  flushSync();

  try {
    assert.match(target.textContent, /Delete About\?/);
    const buttons = [...target.querySelectorAll('button')];
    assert.deepEqual(
      buttons.map((b) => b.textContent.trim()),
      ['Cancel', 'Remove'],
    );
    assert.equal(document.activeElement, buttons[0]);

    buttons[0].click();
    assert.equal(cancelled, 1);
    assert.equal(confirmed, 0);

    buttons[1].click();
    assert.equal(cancelled, 1);
    assert.equal(confirmed, 1);
  } finally {
    unmount(app);
    target.remove();
  }
});

test('ConfirmRow renders optional body snippet and respects disabled on the confirm button', async () => {
  const { Component, mount, unmount, flushSync, createRawSnippet } = await load(
    'controls/ConfirmRow.svelte',
  );
  const target = document.createElement('div');
  document.body.append(target);
  const body = createRawSnippet(() => ({
    render: () => '<p data-extra>Redirect options</p>',
  }));
  const app = mount(Component, {
    target,
    props: {
      message: 'Delete page?',
      disabled: true,
      body,
      oncancel: () => {},
      onconfirm: () => {},
    },
  });
  flushSync();

  try {
    assert.equal(target.querySelector('[data-extra]')?.textContent, 'Redirect options');
    const [cancelBtn, confirmBtn] = [...target.querySelectorAll('button')];
    assert.equal(document.activeElement, cancelBtn);
    assert.equal(confirmBtn.disabled, true);
    assert.equal(cancelBtn.disabled, false);
  } finally {
    unmount(app);
    target.remove();
  }
});
