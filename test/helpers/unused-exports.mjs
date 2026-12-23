import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { parse } from 'espree';
import * as eslintScope from 'eslint-scope';
import { sveltePath } from './svelte-files.mjs';

const CODE = new Set(['.js', '.mjs', '.cjs', '.svelte']);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.generated' || name === 'mocks')
      continue;
    const file = join(dir, name);
    const st = statSync(file);
    if (st.isDirectory()) walk(file, out);
    else if (CODE.has(extname(name))) out.push(file);
  }
  return out;
}

function svelteScripts(text) {
  const scripts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(text))) scripts.push(m[2]);
  return scripts.join('\n');
}

function parseFile(file) {
  let text = readFileSync(file, 'utf8');
  if (file.endsWith('.svelte')) text = svelteScripts(text);
  if (!text.trim()) return { ast: null, text };
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true });
  return { ast, text };
}

function existsFile(file) {
  return existsSync(file) && statSync(file).isFile();
}

function resolveSpec(root, from, spec) {
  if (!spec) return null;
  if (spec.startsWith('.')) {
    const base = resolve(dirname(from), spec);
    for (const cand of [base, `${base}.js`, `${base}.mjs`, join(base, 'index.js')]) {
      if (existsFile(cand)) return cand;
    }
    return existsFile(base) ? base : null;
  }
  if (spec === 'ewcms') return join(root, 'src/index.js');
  if (spec === 'ewcms/vite') return join(root, 'src/cli/vite.js');
  if (spec === 'ewcms/widget-api') return join(root, 'src/widgets/widget-api.js');
  return null;
}

function resolveSrcLiteral(root, lit) {
  if (typeof lit !== 'string') return null;
  const cleaned = lit.replace(/\\/g, '/');
  const m = cleaned.match(/(?:^|\/)(src\/.+\.(?:js|mjs))$/);
  if (!m) return null;
  const file = join(root, m[1]);
  return existsFile(file) ? file : null;
}

function resolveLoadModule(root, name) {
  try {
    return join(root, sveltePath(name));
  } catch {
    return null;
  }
}

function bindingNames(node, out = []) {
  if (!node) return out;
  switch (node.type) {
    case 'Identifier':
      out.push(node.name);
      break;
    case 'ObjectPattern':
      for (const p of node.properties) {
        if (p.type === 'RestElement') bindingNames(p.argument, out);
        else bindingNames(p.value, out);
      }
      break;
    case 'ArrayPattern':
      for (const el of node.elements) bindingNames(el, out);
      break;
    case 'RestElement':
      bindingNames(node.argument, out);
      break;
    case 'AssignmentPattern':
      bindingNames(node.left, out);
      break;
  }
  return out;
}

function exportedOf(ast) {
  const names = [];
  const reexports = [];
  const star = [];
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration) {
        const d = node.declaration;
        if (d.id) names.push({ exported: d.id.name, local: d.id.name, node, decl: d });
        else if (d.declarations) {
          for (const decl of d.declarations) {
            for (const n of bindingNames(decl.id))
              names.push({ exported: n, local: n, node, decl });
          }
        }
      }
      for (const s of node.specifiers || []) {
        const exported = s.exported.name ?? s.exported.value;
        const local = s.local.name ?? s.local.value;
        if (node.source)
          reexports.push({ exported, local, spec: node.source.value, node, specNode: s });
        else names.push({ exported, local, node, specNode: s });
      }
    } else if (node.type === 'ExportAllDeclaration') {
      star.push({
        spec: node.source.value,
        exported: node.exported?.name ?? node.exported?.value ?? null,
        node,
      });
    }
  }
  return { names, reexports, star };
}

function parents(ast) {
  const map = new WeakMap();
  const visit = (node, parent) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, parent);
      return;
    }
    if (node.type) map.set(node, parent);
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      visit(node[key], node);
    }
  };
  visit(ast, null);
  return map;
}

function calleeName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier')
    return node.property.name;
  return null;
}

function unwrapAwait(node, parentMap) {
  let n = node;
  let p = parentMap.get(n);
  if (p?.type === 'AwaitExpression') {
    n = p;
    p = parentMap.get(n);
  }
  return { expr: n, parent: p };
}

function stringArg(node) {
  const arg = node.arguments?.[0];
  if (arg?.type === 'Literal' && typeof arg.value === 'string') return arg.value;
  return null;
}

function nsAccess(scopeManager, identNode, ast) {
  let scope = scopeManager.acquire(identNode) || scopeManager.acquire(identNode, true);
  let variable = null;
  if (scope) {
    for (let s = scope; s; s = s.upper) {
      variable = s.set.get(identNode.name);
      if (variable) break;
    }
  }
  if (!variable) {
    for (const s of scopeManager.scopes) {
      const found = s.set.get(identNode.name);
      const same = (id) =>
        id === identNode || (id?.range && identNode.range && id.range[0] === identNode.range[0]);
      if (found?.identifiers?.some(same) || found?.references?.some((r) => same(r.identifier))) {
        variable = found;
        break;
      }
    }
  }
  if (!variable) return { names: new Set(), all: true };
  const names = new Set();
  let all = false;
  let escaped = false;
  const patternNames = (pattern) => {
    if (!pattern) return;
    if (pattern.type === 'ObjectPattern') {
      for (const p of pattern.properties) {
        if (p.type === 'RestElement') all = true;
        else if (p.key?.type === 'Identifier') names.add(p.key.name);
        else if (p.key?.type === 'Literal') names.add(p.key.value);
        else all = true;
      }
    } else all = true;
  };
  for (const ref of variable.references) {
    if (ref.init) continue;
    const id = ref.identifier;
    const parent = id.parent;
    if (!parent) {
      all = true;
      continue;
    }
    if (parent.type === 'MemberExpression' && parent.object === id) {
      if (parent.computed) {
        if (parent.property.type === 'Literal' && typeof parent.property.value === 'string')
          names.add(parent.property.value);
        else all = true;
      } else if (parent.property.type === 'Identifier') names.add(parent.property.name);
      else all = true;
    } else if (parent.type === 'ImportNamespaceSpecifier') {
      continue;
    } else if (
      (parent.type === 'VariableDeclarator' && parent.init === id) ||
      (parent.type === 'AssignmentExpression' && parent.right === id)
    ) {
      patternNames(parent.left ?? parent.id);
    } else escaped = true;
  }
  if (escaped && !all && ast) {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const n of node) visit(n);
        return;
      }
      if (
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.property?.type === 'Identifier'
      )
        names.add(node.property.name);
      if (node.type === 'MemberExpression' && node.computed && node.object === identNode)
        all = true;
      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        visit(node[key]);
      }
    };
    visit(ast);
  }
  return { names, all };
}

function attachParents(ast) {
  const visit = (node, parent) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, parent);
      return;
    }
    if (node.type) node.parent = parent;
    for (const key of Object.keys(node)) {
      if (key === 'parent') continue;
      visit(node[key], node);
    }
  };
  visit(ast, null);
}

function localUsed(scopeManager, name) {
  const moduleScope =
    scopeManager.scopes.find((s) => s.type === 'module') || scopeManager.scopes[0];
  const variable = moduleScope?.set.get(name);
  if (!variable) return false;
  return variable.references.some((ref) => !ref.init && ref.identifier);
}

function publicFiles(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const files = new Set();
  for (const v of Object.values(pkg.exports || {})) {
    if (typeof v === 'string' && /\.m?js$/.test(v)) files.add(resolve(root, v));
  }
  for (const v of Object.values(pkg.bin || {})) files.add(resolve(root, v));
  files.add(join(root, 'src/worker/contact/index.js'));
  const kit = join(root, 'src/editor/sandbox/kit/index.js');
  if (existsSync(kit)) files.add(kit);
  return files;
}

export function analyze(root) {
  const srcRoot = join(root, 'src');
  const srcFiles = walk(srcRoot).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));
  const consumers = [
    ...walk(join(root, 'src')),
    ...walk(join(root, 'test')),
    ...walk(join(root, 'scripts')),
    ...walk(join(root, 'default-site')),
    ...['eslint.config.js', 'stylelint.config.mjs', 'bunfig.toml']
      .map((f) => join(root, f))
      .filter((f) => existsSync(f) && /\.m?js$/.test(f)),
  ];

  const modules = new Map();
  const parseErrors = [];
  for (const file of srcFiles) {
    try {
      const { ast } = parseFile(file);
      if (!ast) continue;
      modules.set(file, { file, ast, ...exportedOf(ast) });
    } catch (err) {
      parseErrors.push({ file, error: err.message });
    }
  }

  const live = new Map();
  const mark = (file, name, why) => {
    if (!file || !name || name === 'default') return;
    if (!live.has(file)) live.set(file, new Map());
    if (!live.get(file).has(name)) live.get(file).set(name, why);
  };

  const pubs = publicFiles(root);
  for (const file of pubs) {
    const mod = modules.get(file);
    if (!mod) continue;
    for (const n of mod.names) mark(file, n.exported, 'public');
    for (const r of mod.reexports) mark(file, r.exported, 'public');
  }

  const reexportEdges = [];
  const starEdges = [];

  const markModuleAll = (file, why) => {
    const mod = modules.get(file);
    if (!mod) return;
    for (const n of mod.names) mark(file, n.exported, why);
    for (const r of mod.reexports) mark(file, r.exported, why);
  };

  const useNamespace = (target, ast, scopeManager, identNode, why) => {
    const { names, all } = nsAccess(scopeManager, identNode, ast);
    if (all) markModuleAll(target, why + ' all');
    else for (const name of names) mark(target, name, why);
  };

  for (const file of consumers) {
    let ast;
    let text;
    try {
      ({ ast, text } = parseFile(file));
    } catch (err) {
      parseErrors.push({ file, error: err.message });
      continue;
    }
    if (!ast) continue;
    attachParents(ast);
    const scopeManager = eslintScope.analyze(ast, {
      ecmaVersion: 2024,
      sourceType: 'module',
      ignoreEval: true,
    });
    const parentMap = parents(ast);

    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const n of node) visit(n);
        return;
      }

      if (node.type === 'ImportDeclaration') {
        const target = resolveSpec(root, file, node.source.value);
        if (target && modules.has(target)) {
          for (const s of node.specifiers) {
            if (s.type === 'ImportSpecifier')
              mark(target, s.imported.name ?? s.imported.value, relative(root, file));
            else if (s.type === 'ImportNamespaceSpecifier')
              useNamespace(target, ast, scopeManager, s.local, relative(root, file) + ' ns');
          }
        }
      }

      if (node.type === 'ExportNamedDeclaration' && node.source) {
        const target = resolveSpec(root, file, node.source.value);
        if (target) {
          for (const s of node.specifiers || []) {
            reexportEdges.push({
              from: target,
              fromName: s.local.name ?? s.local.value,
              to: file,
              toName: s.exported.name ?? s.exported.value,
            });
          }
        }
      }

      if (node.type === 'ExportAllDeclaration') {
        const target = resolveSpec(root, file, node.source.value);
        if (target)
          starEdges.push({ target, fromFile: file, exported: node.exported?.name ?? null });
      }

      if (node.type === 'ImportExpression') {
        let target = null;
        if (node.source.type === 'Literal') target = resolveSpec(root, file, node.source.value);
        if (!target) {
          const lits = [];
          const ids = [];
          const grab = (n) => {
            if (!n || typeof n !== 'object') return;
            if (n.type === 'Literal' && typeof n.value === 'string') lits.push(n.value);
            if (n.type === 'Identifier') ids.push(n.name);
            for (const k of Object.keys(n)) if (k !== 'parent') grab(n[k]);
          };
          grab(node.source);
          const declared = new Map();
          const collectDecl = (n) => {
            if (!n || typeof n !== 'object') return;
            if (Array.isArray(n)) return n.forEach(collectDecl);
            if (n.type === 'VariableDeclarator' && n.id?.type === 'Identifier' && n.init) {
              const found = [];
              const grabLit = (x) => {
                if (!x || typeof x !== 'object') return;
                if (x.type === 'Literal' && typeof x.value === 'string') found.push(x.value);
                for (const k of Object.keys(x)) if (k !== 'parent') grabLit(x[k]);
              };
              grabLit(n.init);
              const grabIds = (x) => {
                if (!x || typeof x !== 'object') return;
                if (x.type === 'Identifier') found.push(...(declared.get(x.name) || []));
                for (const k of Object.keys(x)) if (k !== 'parent') grabIds(x[k]);
              };
              grabIds(n.init);
              if (found.length) declared.set(n.id.name, found);
            }
            for (const k of Object.keys(n)) if (k !== 'parent') collectDecl(n[k]);
          };
          collectDecl(ast);
          collectDecl(ast);
          for (const id of ids) for (const lit of declared.get(id) || []) lits.push(lit);
          for (const lit of lits) {
            target = resolveSpec(root, file, lit) || resolveSrcLiteral(root, lit);
            if (target) break;
          }
        }
        if (target && modules.has(target))
          applyModuleValue(
            target,
            node,
            file,
            ast,
            scopeManager,
            parentMap,
            relative(root, file) + ' dyn',
          );
      }

      if (
        node.type === 'CallExpression' &&
        (calleeName(node.callee) === 'loadModule' || calleeName(node.callee) === 'ssrLoadModule')
      ) {
        const name = stringArg(node);
        let target = name ? resolveLoadModule(root, name) : null;
        if (!target && node.arguments?.[0]) {
          const lits = [];
          const ids = [];
          const grab = (n) => {
            if (!n || typeof n !== 'object') return;
            if (n.type === 'Literal' && typeof n.value === 'string') lits.push(n.value);
            if (n.type === 'Identifier') ids.push(n.name);
            for (const k of Object.keys(n)) if (k !== 'parent') grab(n[k]);
          };
          grab(node.arguments[0]);
          const declared = new Map();
          const collectDecl = (n) => {
            if (!n || typeof n !== 'object') return;
            if (Array.isArray(n)) return n.forEach(collectDecl);
            if (n.type === 'VariableDeclarator' && n.id?.type === 'Identifier' && n.init) {
              const found = [];
              const grabLit = (x) => {
                if (!x || typeof x !== 'object') return;
                if (x.type === 'Literal' && typeof x.value === 'string') found.push(x.value);
                for (const k of Object.keys(x)) if (k !== 'parent') grabLit(x[k]);
              };
              grabLit(n.init);
              const grabIds = (x) => {
                if (!x || typeof x !== 'object') return;
                if (x.type === 'Identifier') found.push(...(declared.get(x.name) || []));
                for (const k of Object.keys(x)) if (k !== 'parent') grabIds(x[k]);
              };
              grabIds(n.init);
              if (found.length) declared.set(n.id.name, found);
            }
            for (const k of Object.keys(n)) if (k !== 'parent') collectDecl(n[k]);
          };
          collectDecl(ast);
          collectDecl(ast);
          for (const id of ids) for (const lit of declared.get(id) || []) lits.push(lit);
          for (const lit of lits) {
            target = resolveSpec(root, file, lit) || resolveSrcLiteral(root, lit);
            if (!target && /render\.js$/.test(lit)) target = join(root, 'src/render/render.js');
            if (!target && /widgets\/index\.js$/.test(lit))
              target = join(root, 'src/widgets/index.js');
            if (target) break;
          }
        }
        if (target && modules.has(target))
          applyModuleValue(
            target,
            node,
            file,
            ast,
            scopeManager,
            parentMap,
            relative(root, file) + ' ' + calleeName(node.callee),
          );
      }

      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        visit(node[key]);
      }
    };
    visit(ast);
    if (/\bwriteFileSync\b/.test(text) && /\bimport\s*\(/.test(text)) {
      const lits = [];
      const grab = (n) => {
        if (!n || typeof n !== 'object') return;
        if (n.type === 'Literal' && typeof n.value === 'string') lits.push(n.value);
        for (const k of Object.keys(n)) if (k !== 'parent') grab(n[k]);
      };
      grab(ast);
      for (const lit of lits) {
        if (!/\.(?:m?js|svelte\.js)$/.test(lit)) continue;
        const needle = lit.replace(/^\.\//, '');
        const hits = srcFiles.filter((f) => {
          const rel = relative(root, f).split('\\').join('/');
          return rel === needle || rel.endsWith(`/${needle}`);
        });
        if (hits.length === 1) markModuleAll(hits[0], relative(root, file) + ' eval');
      }
    }
  }

  function applyModuleValue(target, node, file, ast, scopeManager, parentMap, why) {
    const { expr, parent } = unwrapAwait(node, parentMap);
    if (parent?.type === 'VariableDeclarator' && parent.init === expr) {
      if (parent.id.type === 'ObjectPattern') destructure(target, parent.id, why);
      else if (parent.id.type === 'Identifier')
        useNamespace(target, ast, scopeManager, parent.id, why);
      else markModuleAll(target, why);
      return;
    }
    if (parent?.type === 'AssignmentExpression' && parent.right === expr) {
      if (parent.left.type === 'ObjectPattern') destructure(target, parent.left, why);
      else if (parent.left.type === 'Identifier')
        useNamespace(target, ast, scopeManager, parent.left, why);
      else markModuleAll(target, why);
      return;
    }
    if (
      parent?.type === 'MemberExpression' &&
      parent.object === expr &&
      !parent.computed &&
      parent.property.type === 'Identifier'
    ) {
      mark(target, parent.property.name, why);
      return;
    }
    if (parent?.type === 'SpreadElement') {
      markModuleAll(target, why);
      return;
    }
    if (parent?.type === 'ExpressionStatement') return;
    markModuleAll(target, why);
  }

  function destructure(target, pattern, why) {
    for (const prop of pattern.properties) {
      if (prop.type === 'RestElement') markModuleAll(target, why);
      else mark(target, prop.key.name ?? prop.key.value, why);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const e of reexportEdges) {
      if (live.get(e.to)?.has(e.toName) && !live.get(e.from)?.has(e.fromName)) {
        mark(e.from, e.fromName, 'reexport');
        if (live.get(e.from)?.has(e.fromName)) changed = true;
      }
    }
    for (const s of starEdges) {
      const mod = modules.get(s.target);
      if (!mod) continue;
      const exported = [
        ...mod.names.map((n) => n.exported),
        ...mod.reexports.map((r) => r.exported),
      ];
      if (pubs.has(s.fromFile) || (s.exported && live.get(s.fromFile)?.has(s.exported))) {
        for (const name of exported) {
          if (!live.get(s.target)?.has(name)) {
            mark(s.target, name, 'star');
            if (live.get(s.target)?.has(name)) changed = true;
          }
        }
      } else if (!s.exported) {
        for (const name of exported) {
          if (live.get(s.fromFile)?.has(name) && !live.get(s.target)?.has(name)) {
            mark(s.target, name, 'star');
            if (live.get(s.target)?.has(name)) changed = true;
          }
        }
      }
    }
  }

  const unused = [];
  for (const [file, mod] of modules) {
    if (pubs.has(file)) continue;
    let scopeManager;
    try {
      attachParents(mod.ast);
      scopeManager = eslintScope.analyze(mod.ast, {
        ecmaVersion: 2024,
        sourceType: 'module',
        ignoreEval: true,
      });
    } catch {
      scopeManager = null;
    }
    const entries = [
      ...mod.names.map((n) => ({ exported: n.exported, local: n.local, reexport: false })),
      ...mod.reexports.map((r) => ({ exported: r.exported, local: r.local, reexport: true })),
    ];
    for (const n of entries) {
      if (live.get(file)?.has(n.exported)) continue;
      const usedHere = !n.reexport && scopeManager ? localUsed(scopeManager, n.local) : false;
      unused.push({
        file: relative(root, file),
        abs: file,
        name: n.exported,
        local: n.local,
        usedHere,
        reexport: n.reexport,
      });
    }
  }
  unused.sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name));
  return { unused, parseErrors, live };
}
