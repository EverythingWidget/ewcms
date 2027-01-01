function line(text) {
  return `${text}\n`;
}

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

function pagesTable(pages) {
  let out = '| path | inSitemap | system | title |\n| --- | --- | --- | --- |\n';
  for (const page of pages) {
    out += `| ${mdCell(page.path)} | ${mdCell(page.inSitemap)} | ${mdCell(page.system || '')} | ${mdCell(page.seo?.title || '')} |\n`;
  }
  return out;
}

function seoOutline(seo) {
  const fields = [
    'title',
    'description',
    'ogTitle',
    'ogDescription',
    'ogImage',
    'canonical',
    'robots',
  ];
  return fields.map((key) => `- ${key}: ${seo?.[key] || ''}\n`).join('');
}

function blockOutline(block, indent) {
  const pad = '  '.repeat(indent);
  if (block.kind === 'text') {
    let out = `${pad}- text\n`;
    for (const ln of block.lines || []) out += `${pad}  - ${ln.tag}: ${ln.text}\n`;
    return out;
  }
  if (block.kind === 'image') return `${pad}- image ${block.source || ''} ${block.alt || ''}\n`;
  if (block.kind === 'button')
    return `${pad}- button ${(block.buttons || []).map((b) => b.label).join(', ')}\n`;
  if (block.kind === 'list') {
    let out = `${pad}- list ${block.layout}\n`;
    for (const item of block.items || []) out += `${pad}  - ${item.title}\n`;
    return out;
  }
  if (block.kind === 'gallery') return `${pad}- gallery ${(block.images || []).length}\n`;
  if (block.kind === 'code') return `${pad}- code\n`;
  return `${pad}- ${block.kind}\n`;
}

function sectionOutline(section, indent) {
  const pad = '  '.repeat(indent);
  let out = `${pad}- section ${section.id} ${section.type || ''}\n`;
  for (const block of section.blocks || []) out += blockOutline(block, indent + 1);
  return out;
}

export function inventoryMarkdown(inventory) {
  let out = '';
  out += line(`# Squarespace inventory`);
  out += line('');
  out += line(`## Site`);
  out += line('');
  out += line(`- source: ${inventory.source}`);
  out += line(`- title: ${inventory.site?.siteTitle || ''}`);
  out += line(`- description: ${inventory.site?.siteDescription || ''}`);
  out += line(`- language: ${inventory.site?.language || ''}`);
  out += line('');
  out += line(`## Header`);
  out += line('');
  out += line(`- layout: ${inventory.header?.layout || ''}`);
  out += line(`- style: ${inventory.header?.style || ''}`);
  out += line(`- logo: ${inventory.header?.logo || ''}`);
  for (const item of inventory.header?.menu || []) {
    if (item.folder) {
      out += line(`- folder ${item.label}`);
      for (const child of item.children || []) out += line(`  - ${child.label} ${child.href}`);
    } else out += line(`- ${item.label} ${item.href}`);
  }
  out += line('');
  out += line(`## Pages`);
  out += line('');
  out += pagesTable(inventory.pages || []);
  out += line('');
  out += line(`## Redirects`);
  out += line('');
  for (const row of inventory.redirects || [])
    out += line(`- ${row.from} ${row.status} ${row.to}${row.probed ? ' probed' : ''}`);
  out += line('');
  out += line(`## Skipped`);
  out += line('');
  for (const row of inventory.skipped || [])
    out += line(`- ${row.path} ${row.status ?? ''} ${row.note || ''}`.trimEnd());
  out += line('');
  out += line(`## Third-party`);
  out += line('');
  for (const row of inventory.embeds?.thirdParty || [])
    out += line(`- ${row.what} ${row.id || ''} ${row.src || ''}`.trim());
  out += line('');
  out += line(`## Files`);
  out += line('');
  for (const row of inventory.files || []) out += line(`- ${row.source} ${row.file || ''}`);
  out += line('');
  out += line(`## Images`);
  out += line('');
  for (const row of inventory.images || [])
    out += line(`- ${row.source} ${row.file || ''} ${row.originalName || ''}`);
  out += line('');
  out += line(`## Outline`);
  out += line('');
  for (const page of inventory.pages || []) {
    out += line(`### ${page.path}`);
    out += line('');
    out += seoOutline(page.seo);
    out += line('');
    for (const section of page.sections || []) out += sectionOutline(section, 0);
    out += line('');
  }
  if (inventory.footer?.length) {
    out += line(`### footer`);
    out += line('');
    for (const section of inventory.footer) out += sectionOutline(section, 0);
  }
  return out;
}
