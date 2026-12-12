// #97: a Text's tokens name their own data. {title} is a field of the page's item, {people.@count}
// is how many items a data set has, {people.noor-vermeer.role} is a field of one named item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { isSlug } from '../src/render/files.js';
import { checkItems, itemIdProblem, newItemId } from '../src/render/schemas.js';
import { newSourceId } from '../src/editor/lib/source-edit.js';
import { knownName, parseTyped, typedText } from '../src/render/layout/segments.js';
import { typedProperty } from '../src/render/text.js';
import { SITE_A } from './fixtures/index.mjs';

const content = loadContent(SITE_A);
const { routes } = buildRoutes(content);
const route = (path) => routes.find((r) => r.path === path);
const noorPage = route('/photography/people/noor-vermeer/');
const daanPage = route('/photography/people/daan-okafor/');
const home = route('/');
const noor = content.sources.people.find((p) => p.id === 'noor-vermeer');

const textOf = (typed) => {
  const ids = new Set();
  const w = { ...newWidget('text', ids), body: [{ style: 'paragraph', text: parseTyped(typed) }] };
  return [newSection(ids, [w])];
};
const show = (typed, at, c = content) =>
  renderSections(c, at, 'pages/pag-xpage.json', textOf(typed))
    .replace(/<[^>]*>/g, '')
    .trim();

test('a bare {field} is a field of the item the page shows', () => {
  assert.equal(show('{title}', noorPage), noor.title);
  assert.equal(show('{title}', daanPage), 'Daan Okafor');
});

test('{people.@count} is how many items the data set has, on any page', () => {
  assert.equal(show('{people.@count}', noorPage), '4');
  assert.equal(show('{people.@count} people', home), '4 people');
});

test("{people.noor-vermeer.role} is that item's field, also on a page with no item; reordering the data set changes nothing", () => {
  assert.equal(show('{people.noor-vermeer.role}', home), noor.role);
  assert.equal(show('{people.noor-vermeer.role}', daanPage), noor.role);
  const reversed = {
    ...content,
    sources: { ...content.sources, people: [...content.sources.people].reverse() },
  };
  assert.equal(show('{people.noor-vermeer.role}', home, reversed), noor.role);
  assert.equal(show('{people.daan-okafor.title}', home, reversed), 'Daan Okafor');
});

test('a page whose item has a field named like a data set: {people} is the field, {people.@count} the count', () => {
  const at = { ...noorPage, album: { ...noor, people: 'the field' } };
  assert.equal(show('{people}', at), 'the field');
  assert.equal(show('{people.@count}', at), '4');
});

test("a List's item template still fills a bare {title} from the current list item", () => {
  const page = content.pages['photography/people'];
  const html = renderSections(
    content,
    route('/photography/people/'),
    'pages/pag-yzuw.json',
    page.sections,
  );
  assert.match(html, /Noor Vermeer/);
  assert.match(html, /Daan Okafor/);
  assert.match(html.replace(/<[^>]*>/g, ''), /People 4/);
});

test('typing {people.@count} makes one property piece, and the text reads back the same', () => {
  const line = (t) => [{ style: 'paragraph', text: [{ t }] }];
  const typed = '{people.@count}';
  const made = typedProperty(line(typed), { line: 0, at: typed.length });
  assert.deepEqual(made.body[0].text, [{ property: 'people.@count' }]);
  const item = typedProperty(line('{people.noor-vermeer.role}'), { line: 0, at: 26 });
  assert.deepEqual(item.body[0].text, [{ property: 'people.noor-vermeer.role' }]);
  assert.equal(typedText(made.body[0].text), typed);
  assert.deepEqual(parseTyped('{people.@count}'), [{ property: 'people.@count' }]);
});

test('the editor marks a token that names nothing: an unknown data set, item or field', () => {
  const scope = { sources: content.sources, keysOfSet: () => new Set(['title', 'role']) };
  assert.equal(knownName('people.@count', scope), true);
  assert.equal(knownName('people.noor-vermeer.role', scope), true);
  assert.equal(knownName('people.nobody.role', scope), false);
  assert.equal(knownName('people.noor-vermeer.nope', scope), false);
  assert.equal(knownName('nowhere.@count', scope), false);
  assert.equal(knownName('people.@total', scope), false);
  assert.equal(knownName('people', scope), false);
});

test('an item id or a data set id can never contain @', () => {
  assert.equal(isSlug('noor@vermeer'), false);
  assert.notEqual(itemIdProblem('noor@vermeer', content.sources.people, 0), '');
  assert.match(
    checkItems([{ id: 'a@b', title: 'x' }], {
      properties: [{ key: 'title', type: 'text' }],
    }).join(),
    /"id" must be lowercase words with dashes/,
  );
  assert.equal(newItemId('Noor@Vermeer'), 'noor-vermeer');
  assert.equal(newSourceId('Peo@ple'), 'peo-ple');
});
