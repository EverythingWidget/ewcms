import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const GLOSSARY_DOC = 'docs/building-blocks.md';
const SCAN_DIRS = ['src', 'docs'];
const TEXT_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.svelte', '.scss', '.css', '.html', '.json', '.md']);

const ALLOWLIST = [];

function toPosix(filePath) {
  return filePath.replaceAll('\\', '/');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
}

function splitTableRow(line) {
  const cells = [];
  let current = '';
  let escaped = false;
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (const ch of trimmed) {
    if (escaped) {
      current += ch;
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function extractBackticked(cell) {
  return [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean);
}

function parseGlossary(markdown) {
  const lines = markdown.split(/\r?\n/);
  const headingIndex = lines.findIndex((line) => line.trim() === '## Glossary');
  assert.ok(headingIndex >= 0, '## Glossary section not found in docs/building-blocks.md');

  let sectionEnd = lines.length;
  for (let i = headingIndex + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      sectionEnd = i;
      break;
    }
  }

  const tableLines = [];
  for (let i = headingIndex + 1; i < sectionEnd; i++) {
    if (lines[i].trim().startsWith('|')) {
      tableLines.push({ lineNumber: i + 1, text: lines[i] });
    }
  }
  assert.ok(tableLines.length >= 3, '## Glossary must contain a markdown table');

  const headers = splitTableRow(tableLines[0].text);
  assert.deepEqual(headers, ['Concept', 'UI label', 'Code / CSS', 'Content JSON', 'Retired (never use)']);

  const rows = [];
  for (const entry of tableLines.slice(2)) {
    const cells = splitTableRow(entry.text);
    assert.equal(cells.length, 5, `Glossary row on line ${entry.lineNumber} must have 5 columns`);
    const [concept, uiLabel, codeCss, contentJson, retiredCell] = cells;
    rows.push({
      lineNumber: entry.lineNumber,
      concept,
      uiLabel,
      codeCss,
      contentJson,
      retired: extractBackticked(retiredCell),
    });
  }

  return {
    rows,
    retiredLineNumbers: new Set(tableLines.slice(2).map((entry) => entry.lineNumber)),
  };
}

function retiredTermRegex(term) {
  if (/^[A-Za-z0-9_-]+$/.test(term)) {
    return new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(term)}(?![A-Za-z0-9_-])`);
  }
  const parts = escapeRegExp(term)
    .replace(/\\:\s*/g, '\\s*:\\s*')
    .replace(/\\\./g, '\\??\\.');
  return new RegExp(parts);
}

function buildRules(rows) {
  const rules = [];
  for (const row of rows) {
    const replacement = [row.concept, row.codeCss, row.contentJson]
      .filter((part) => part && part !== '—')
      .join(' / ');
    for (const term of row.retired) {
      rules.push({
        term,
        concept: row.concept,
        replacement,
        regex: retiredTermRegex(term),
      });
    }
  }
  return rules;
}

function stripGlossaryRetiredColumn(line) {
  const cells = splitTableRow(line);
  if (cells.length !== 5) return line;
  return `| ${cells.slice(0, 4).join(' | ')} |`;
}

function isAllowlisted(file, term, allowlist) {
  return allowlist.some((entry) => entry.path === file && entry.term === term);
}

function scanText(file, content, rules, options = {}) {
  const allowlist = options.allowlist ?? ALLOWLIST;
  const glossaryRetiredLines = options.glossaryRetiredLines ?? new Set();
  const lines = content.split(/\r?\n/);
  const findings = [];

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const text =
      file === GLOSSARY_DOC && glossaryRetiredLines.has(lineNumber)
        ? stripGlossaryRetiredColumn(lines[i])
        : lines[i];

    for (const rule of rules) {
      if (isAllowlisted(file, rule.term, allowlist)) continue;
      if (rule.regex.test(text)) {
        findings.push({
          file,
          line: lineNumber,
          term: rule.term,
          concept: rule.concept,
          replacement: rule.replacement,
        });
      }
    }
  }

  return findings;
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(full));
      continue;
    }
    const dot = entry.name.lastIndexOf('.');
    const ext = dot >= 0 ? entry.name.slice(dot) : '';
    if (TEXT_EXTS.has(ext)) out.push(full);
  }
  return out;
}

const glossaryMarkdown = readFileSync(resolve(ROOT, GLOSSARY_DOC), 'utf8');
const { rows: glossaryRows, retiredLineNumbers } = parseGlossary(glossaryMarkdown);
const glossaryRules = buildRules(glossaryRows);

test('glossary table defines canonical names and retired terms', () => {
  assert.ok(glossaryRows.length >= 15, `expected at least 15 glossary rows, got ${glossaryRows.length}`);
  for (const row of glossaryRows) {
    assert.ok(row.concept.length > 0, `row ${row.lineNumber}: missing Concept`);
    assert.ok(
      row.uiLabel !== '—' || row.codeCss !== '—' || row.contentJson !== '—',
      `row ${row.lineNumber} (${row.concept}): missing canonical name`,
    );
  }
  const retiredTerms = new Set(glossaryRules.map((rule) => rule.term));
  for (const expected of ['pageRow', 'pageRows', 'soon-row', '"kind": "part"', '"type": "photo"', '"height": "fit"']) {
    assert.ok(retiredTerms.has(expected), `expected retired term ${expected} in glossary`);
  }
});

test('src/ and docs/ contain no retired glossary terms outside the allowlist', () => {
  const findings = [];
  for (const dir of SCAN_DIRS) {
    for (const fullPath of listFiles(resolve(ROOT, dir))) {
      const rel = toPosix(relative(ROOT, fullPath));
      const content = readFileSync(fullPath, 'utf8');
      findings.push(
        ...scanText(rel, content, glossaryRules, {
          glossaryRetiredLines: retiredLineNumbers,
        }),
      );
    }
  }
  const report = findings
    .map((f) => `${f.file}:${f.line}: retired "${f.term}" -> use ${f.replacement}`)
    .join('\n');
  assert.deepEqual(findings, [], `Retired glossary names found:\n${report}`);
});

test('scanner reports retired terms with their canonical replacement and respects allowlist', () => {
  const sample = 'const items = pageRows.map((row) => row.id);\n';
  const findings = scanText('src/example.js', sample, glossaryRules, { allowlist: [] });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].file, 'src/example.js');
  assert.equal(findings[0].line, 1);
  assert.equal(findings[0].term, 'pageRows');
  assert.equal(findings[0].concept, 'Card');
  assert.match(findings[0].replacement, /Card/);

  const allowed = scanText('src/example.js', sample, glossaryRules, {
    allowlist: [{ path: 'src/example.js', term: 'pageRows', reason: 'compatibility shim' }],
  });
  assert.deepEqual(allowed, []);
});
