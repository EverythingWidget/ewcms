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
