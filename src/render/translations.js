/**
 * Translations of fixed pages (#164): the same page file in two language folders (pag-home.json
 * in content/nl and content/en) is one page in two languages. Item pages are not paired (they
 * have no file of their own). Each paired route gets `alternates`: { lang, path, xDefault? },
 * itself included, the default language first when it has the page. xDefault marks that
 * language's URL (the hreflang x-default target). A page in only one language gets no
 * alternates. Tags for a noindex page are left out later (seo.js); the pairing stays.
 *
 * attachAlternates(groups, defaultLang): `groups` is [{ lang, routes }], the default language
 * first. Mutates the paired routes.
 */
export function attachAlternates(groups, defaultLang) {
  const byPid = new Map();
  for (const { lang, routes } of groups) {
    for (const route of routes || []) {
      if (route.template || !route.pid || route.unbuilt) continue;
      let list = byPid.get(route.pid);
      if (!list) byPid.set(route.pid, (list = []));
      if (list.some((x) => x.lang === lang)) continue;
      list.push({ lang, route });
    }
  }
  for (const list of byPid.values()) {
    if (list.length < 2) continue;
    const alternates = list.map(({ lang, route }) => ({
      lang,
      path: route.path,
      ...(lang === defaultLang ? { xDefault: true } : {}),
    }));
    for (const { route } of list) route.alternates = alternates;
  }
}
