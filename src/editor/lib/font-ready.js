/**
 * Fonts ready for a screenshot (scripts/mock.mjs, scripts/editor-shot.mjs).
 *
 * Headless Chrome sometimes cancels a stylesheet's web font request as it starts
 * (net::ERR_ABORTED, canceled): the face ends in status "error" and never tries again, so
 * icons show as empty squares and text falls back to another font. document.fonts.ready
 * resolves anyway, because it only waits while a face is loading. So, after fonts.ready:
 *   1. load the faces of the fonts the page draws with that haven't started (status
 *      "unloaded": a font used only after the shot would otherwise be missing),
 *   2. for each face in "error", fetch its file and add a new FontFace from the bytes, which
 *      decodes fine when the stylesheet's own request was cancelled.
 * Returns a short report: { failed: [...names of font requests that failed], recovered: [...] }.
 */

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

/** The @font-face rules of a document: [{ family, weight, style, url }]. */
function faceRules(doc) {
  const out = [];
  const walk = (rules, base) => {
    for (const r of rules) {
      if (r.type === 5) {
        const m = /url\(\s*(['"]?)([^'")]+)\1\s*\)/.exec(r.style.getPropertyValue('src'));
        if (m && !/^(data|blob):/.test(m[2]))
          out.push({
            family: unquote(r.style.getPropertyValue('font-family')),
            weight: r.style.getPropertyValue('font-weight') || 'normal',
            style: r.style.getPropertyValue('font-style') || 'normal',
            url: new URL(m[2], base).href,
          });
      } else if (r.cssRules) walk(r.cssRules, base);
    }
  };
  for (const sheet of doc.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // another origin's sheet
    }
    walk(rules, sheet.href || doc.baseURI);
  }
  return out;
}

/** Font families (lower case, unquoted) that some drawn element uses. */
function usedFamilies(doc) {
  const used = new Set();
  for (const el of doc.querySelectorAll('body *')) {
    if (!el.getClientRects().length) continue;
    for (const f of doc.defaultView.getComputedStyle(el).fontFamily.split(','))
      used.add(unquote(f).toLowerCase());
  }
  return used;
}

export async function fontsReady(doc = document) {
  const report = { failed: [], recovered: [] };
  await doc.fonts.ready;
  const rules = faceRules(doc);
  const used = usedFamilies(doc);
  const name = (f) =>
    `${unquote(f.family)} ${f.weight}${f.style !== 'normal' ? ' ' + f.style : ''}`;

  // faces not asked for yet, of fonts on the page
  const idle = [...doc.fonts].filter(
    (f) => f.status === 'unloaded' && used.has(unquote(f.family).toLowerCase()),
  );
  await Promise.allSettled(idle.map((f) => f.load()));
  await doc.fonts.ready;

  const errored = [...doc.fonts].filter((f) => f.status === 'error');
  report.failed = errored.map(name);
  for (const f of errored) {
    const family = unquote(f.family);
    const already = [...doc.fonts].some(
      (o) =>
        o !== f &&
        o.status === 'loaded' &&
        unquote(o.family) === family &&
        o.weight === f.weight &&
        o.style === f.style,
    );
    if (already) continue;
    const rule = rules.find(
      (r) => r.family === family && (r.weight === f.weight || r.weight === 'normal'),
    );
    if (!rule) continue;
    try {
      const res = await doc.defaultView.fetch(rule.url);
      if (!res.ok) continue;
      const face = new doc.defaultView.FontFace(f.family, await res.arrayBuffer(), {
        weight: f.weight,
        style: f.style,
      });
      await face.load();
      doc.fonts.add(face);
      report.recovered.push(name(f));
    } catch {
      // stays in error: the report says so
    }
  }
  await doc.fonts.ready;
  return report;
}
