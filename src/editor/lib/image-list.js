export function appendImages(list, keys, { item = '', image = '' } = {}) {
  const items = keys.map((k) => (image ? { ...JSON.parse(JSON.stringify(item)), [image]: k } : k));
  return [...(Array.isArray(list) ? list : []), ...items];
}
