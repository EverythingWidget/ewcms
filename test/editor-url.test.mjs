import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as editorUrl from '../src/editor/lib/editor-url.js';

const { editorHref, wantsEditor } = editorUrl;

const u = (s) => new URL(s, 'http://localhost');

test('a top-level page with ?edit gets the editor', () => {
  assert.equal(wantsEditor(u('/?edit')), true);
  assert.equal(wantsEditor(u('/photography/?edit&at=page/motion')), true);
  assert.equal(wantsEditor(u('/about/?edit='), { 'sec-fetch-dest': 'document' }), true);
  assert.equal(wantsEditor(u('/about/')), false);
  assert.equal(wantsEditor(u('/about/?at=page/motion')), false);
});

test('the preview never gets the editor (no recursion)', () => {
  assert.equal(wantsEditor(u('/?edit&draft=abc')), false);
  assert.equal(wantsEditor(u('/?edit'), { 'sec-fetch-dest': 'iframe' }), false);
});

test('editorHref puts a bare edit flag first', () => {
  assert.equal(editorHref(u('/about/?draft=1&edit=')), '/about/?edit&draft=1');
  assert.equal(editorHref(u('/?edit=')), '/?edit');
  assert.equal(editorHref(u('/x/?edit&other=1#a')), '/x/?edit&other=1#a');
});

test('editorHref puts at, then dialog, after edit, with their slashes readable', () => {
  assert.equal(
    editorHref(u('/about/?other=1&dialog=media%2Fa.webp&at=page%2Fmotion&edit')),
    '/about/?edit&at=page/motion&dialog=media/a.webp&other=1',
  );
  const url = u('/x/?edit');
  url.searchParams.set('at', 'animations/a b+c');
  const href = editorHref(url);
  assert.equal(new URL(href, 'http://localhost').searchParams.get('at'), 'animations/a b+c');
});

test('the editor is ?edit only: an /edit/?path=… address does not open it', () => {
  assert.equal(wantsEditor(u('/edit/?path=%2Fabout%2F')), false);
  // /sandbox still moves to /sandbox/
});

test('editorHref puts at, form, then dialog after edit, and a form path round-trips (#174)', () => {
  assert.equal(
    editorHref(u('/x/?dialog=about&form=wdg-ab7l%2Flayout%2Fwidth&at=pages&edit')),
    '/x/?edit&at=pages&form=wdg-ab7l/layout/width&dialog=about',
  );
  const url = u('/x/?edit');
  url.searchParams.set('form', 'source/people/noor vermeer/title');
  const back = new URL(editorHref(url), 'http://localhost');
  assert.equal(back.searchParams.get('form'), 'source/people/noor vermeer/title');
});
