export function pickVariants(variants, pick, mock = 'the mock') {
  const list = Array.isArray(variants) ? variants : [];
  if (!list.length) return [{ name: null, props: {} }];
  if (!pick) return list.map((v) => ({ props: {}, ...v }));
  const one = list.find((v) => v.name === pick);
  if (!one) throw new Error(`No variant "${pick}" in ${mock} (${list.map((v) => v.name)})`);
  return [{ props: {}, ...one }];
}
export const variantFile = (file, variant) =>
  variant ? file.replace(/(\.png)?$/i, `-${variant}.png`) : file;
