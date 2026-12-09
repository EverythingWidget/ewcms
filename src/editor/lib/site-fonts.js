const PREFIX = 'site ';
const FONT_FACE_RULE = 5;
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

export const absoluteUrls = (css, base) =>
  css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) =>
    /^(data|blob):/.test(u) ? m : `url("${new URL(u, base).href}")`,
  );

export function siteFonts(doc) {
  if (!doc?.defaultView) return null;
  const faces = [];
  const families = new Set();
  const walk = (rules, base) => {
    for (const r of rules) {
      if (r.type === FONT_FACE_RULE) {
        const family = unquote(r.style.getPropertyValue('font-family'));
        families.add(family);
        faces.push(
          absoluteUrls(r.cssText, base).replace(
            /font-family:[^;]+;/,
            `font-family: "${PREFIX}${family}";`,
          ),
        );
      } else if (r.cssRules) walk(r.cssRules, base);
    }
  };
  for (const sheet of doc.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    walk(rules, sheet.href || doc.baseURI);
  }
  const root = doc.defaultView.getComputedStyle(doc.documentElement);
  const stack = (name) =>
    root
      .getPropertyValue(name)
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean)
      .map((f) => (families.has(unquote(f)) ? `"${PREFIX}${unquote(f)}"` : f))
      .join(', ');
  return { css: faces.join('\n'), display: stack('--f-display'), body: stack('--f-body') };
}
