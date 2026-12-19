import { slugify } from '../helpers.js';

export const ID = 'id';

export const rulesOf = (where) => (Array.isArray(where?.rules) ? where.rules : []);

export const ruleOf = (where, param) => rulesOf(where).find((r) => r?.param === param);

export function valueOf(item, property) {
  if (property === ID) return typeof item?.id === 'string' ? item.id : '';
  const v = item?.[property];
  return v === undefined || v === null ? '' : slugify(String(v));
}

export const hasProperty = (schema, property) =>
  property === ID || (schema?.properties || []).some((f) => f.key === property);

export const defaultProperty = (param, schema) =>
  param !== ID && hasProperty(schema, param) ? param : ID;

export const defaultWhere = (params, schema) => ({
  op: 'and',
  rules: params.map((param) => ({ param, property: defaultProperty(param, schema) })),
});

function test(node, item, params, opts) {
  if (Array.isArray(node?.rules)) {
    const each = (r) => test(r, item, params, opts);
    return node.op === 'or' ? node.rules.some(each) : node.rules.every(each);
  }
  if (typeof node?.param !== 'string' || typeof node.property !== 'string') return false;
  const want = params?.[node.param];
  if (want === undefined) return true; // no value for this param, so the rule does not filter
  if (valueOf(item, node.property) === String(want)) return true;
  const ref = opts.refs?.[node.param];
  return ref !== undefined && ref !== '' && String(item?.[node.property] ?? '') === String(ref);
}

export const matches = (item, where, params, { schema, refs } = {}) =>
  test(where || { rules: [] }, item, params, { schema, refs });

export const query = (list, where, params, opts = {}) =>
  (Array.isArray(list) ? list : []).filter((item) => matches(item, where, params, opts));

export const unmatched = (where, params, schema) =>
  params.flatMap((param) => {
    const rule = ruleOf(where, param);
    if (!rule) return [{ param, problem: 'any' }];
    return hasProperty(schema, rule.property)
      ? []
      : [{ param, problem: 'missing', property: rule.property }];
  });
