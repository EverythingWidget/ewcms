import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { parseHTML } from 'linkedom';
import { widgetClass } from '../../src/render/layout/index.js';

const mainScssPath = fileURLToPath(new URL('../../src/client/styles/main.scss', import.meta.url));

const compiledCss = sass.compile(mainScssPath, {
  importers: [
    {
      canonicalize(url) {
        return url.startsWith('site-layer/') ? new URL(`site-layer:${url}`) : null;
      },
      load() {
        return { contents: '', syntax: 'scss' };
      },
    },
  ],
}).css;

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseTopLevelRules(css) {
  const clean = stripComments(css);
  const rules = [];
  let i = 0;
  let order = 0;

  while (i < clean.length) {
    while (i < clean.length && /\s/.test(clean[i])) i++;
    if (i >= clean.length) break;

    if (clean[i] === '@') {
      const semi = clean.indexOf(';', i);
      const brace = clean.indexOf('{', i);
      if (semi !== -1 && (brace === -1 || semi < brace)) {
        i = semi + 1;
        continue;
      }
      if (brace === -1) break;
      let depth = 1;
      let j = brace + 1;
      while (j < clean.length && depth > 0) {
        if (clean[j] === '{') depth++;
        else if (clean[j] === '}') depth--;
        j++;
      }
      i = j;
      continue;
    }

    const brace = clean.indexOf('{', i);
    if (brace === -1) break;
    const selectorText = clean.slice(i, brace).trim();
    const close = clean.indexOf('}', brace + 1);
    if (close === -1) break;
    const body = clean.slice(brace + 1, close);
    i = close + 1;

    const declarations = {};
    for (const part of body.split(';')) {
      const colon = part.indexOf(':');
      if (colon === -1) continue;
      const prop = part.slice(0, colon).trim().toLowerCase();
      const value = part.slice(colon + 1).trim();
      if (prop && value) declarations[prop] = value;
    }

    for (const selector of splitSelectorList(selectorText)) {
      rules.push({ selector, specificity: specificityOf(selector), order: order++, declarations });
    }
  }

  return rules;
}

function splitSelectorList(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      const part = text.slice(start, i).trim();
      if (part) out.push(part);
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function specificityOf(selector) {
  let ids = 0;
  let classes = 0;
  let tags = 0;

  const withoutNested = selector.replace(/:(is|not|has)\(([^()]*)\)/g, (_, fn, inner) => {
    const best = splitSelectorList(inner)
      .map((s) => specificityOf(s))
      .sort(compareSpecificity)
      .pop();
    if (best) {
      ids += best[0];
      classes += best[1];
      tags += best[2];
    }
    return '';
  });

  const withoutAttrs = withoutNested.replace(/\[[^\]]*\]/g, () => {
    classes++;
    return '';
  });

  const withoutPseudos = withoutAttrs
    .replace(/::[a-z-]+/gi, () => {
      tags++;
      return '';
    })
    .replace(/:[a-z-]+(\([^)]*\))?/gi, () => {
      classes++;
      return '';
    });

  ids += (withoutPseudos.match(/#[a-z_-][\w-]*/gi) || []).length;
  classes += (withoutPseudos.match(/\.[a-z_-][\w-]*/gi) || []).length;
  const tagOnly = withoutPseudos.replace(/[#.][a-z_-][\w-]*/gi, ' ');
  tags += (tagOnly.match(/\b[a-z][\w-]*/gi) || []).length;

  return [ids, classes, tags];
}

function compareSpecificity(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

const cssRules = parseTopLevelRules(compiledCss);

function computeStyles(element) {
  const winners = new Map();
  for (const rule of cssRules) {
    try {
      if (!element.matches(rule.selector)) continue;
    } catch {
      continue;
    }
    for (const [prop, value] of Object.entries(rule.declarations)) {
      const prev = winners.get(prop);
      if (
        !prev ||
        compareSpecificity(rule.specificity, prev.specificity) > 0 ||
        (compareSpecificity(rule.specificity, prev.specificity) === 0 && rule.order > prev.order)
      ) {
        winners.set(prop, { value, specificity: rule.specificity, order: rule.order });
      }
    }
  }
  return Object.fromEntries([...winners.entries()].map(([k, v]) => [k, v.value]));
}

function makeImageFigure(widget, { caption = false } = {}) {
  const cls = `imagewidget__figure ${widgetClass({ type: 'image', ...widget })}`;
  const cap = caption ? '<figcaption class="label muted">Caption</figcaption>' : '';
  const { document } = parseHTML(`<figure class="${cls}"><img src="a.jpg" alt="">${cap}</figure>`);
  return {
    figure: document.querySelector('figure'),
    img: document.querySelector('img'),
  };
}

test('aspect image widget fills its container with cover/contain and keeps aspect-ratio', () => {
  const { figure, img } = makeImageFigure({ size: 'aspect', aspect: '4:5' });
  const imgStyle = computeStyles(img);
  const figStyle = computeStyles(figure);

  assert.equal(imgStyle.width, '100%');
  assert.equal(imgStyle.height, '100%');
  assert.equal(imgStyle['object-fit'], 'var(--fit, cover)');
  assert.equal(figStyle['aspect-ratio'], 'var(--ar)');
  assert.equal(figStyle.height, undefined);
  assert.equal(figStyle['grid-template-rows'], 'minmax(0, 1fr)');
});

test('aspect image widget with caption reserves an auto row for figcaption', () => {
  const { figure, img } = makeImageFigure({ size: 'aspect', aspect: '4:5' }, { caption: true });
  const imgStyle = computeStyles(img);
  const figStyle = computeStyles(figure);

  assert.equal(imgStyle.height, '100%');
  assert.equal(imgStyle['object-fit'], 'var(--fit, cover)');
  assert.equal(figStyle['aspect-ratio'], 'var(--ar)');
  assert.equal(figStyle.height, undefined);
  assert.equal(figStyle['grid-template-rows'], 'minmax(0, 1fr) auto');
});

test('fill image widget fills its grid rows and image area cleanly with or without caption', () => {
  const plain = makeImageFigure({ size: 'rows' });
  assert.equal(computeStyles(plain.img).height, '100%');
  assert.equal(computeStyles(plain.img)['object-fit'], 'var(--fit, cover)');
  assert.equal(computeStyles(plain.figure).height, '100%');
  assert.equal(computeStyles(plain.figure)['grid-template-rows'], 'minmax(0, 1fr)');

  const captioned = makeImageFigure({ size: 'rows' }, { caption: true });
  assert.equal(computeStyles(captioned.img).height, '100%');
  assert.equal(computeStyles(captioned.img)['object-fit'], 'var(--fit, cover)');
  assert.equal(computeStyles(captioned.figure).height, '100%');
  assert.equal(computeStyles(captioned.figure)['grid-template-rows'], 'minmax(0, 1fr) auto');
});

test('auto image widget keeps natural height: auto', () => {
  const { img } = makeImageFigure({ size: 'auto' });
  const imgStyle = computeStyles(img);

  assert.equal(imgStyle.width, '100%');
  assert.equal(imgStyle.height, 'auto');
});
