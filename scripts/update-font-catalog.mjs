import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const METADATA_URL = 'https://fonts.google.com/metadata/fonts';
const catalogPath = fileURLToPath(new URL('../src/render/layout/google-fonts-catalog.json', import.meta.url));

const response = await fetch(METADATA_URL);
if (!response.ok) throw new Error(`Google Fonts metadata request failed: ${response.status}`);
const metadata = JSON.parse((await response.text()).replace(/^\)\]\}'\s*/, ''));
const families = [...new Set(metadata.familyMetadataList.map((entry) => entry.family))].sort();
if (!families.length) throw new Error('Google Fonts metadata contained no families');
writeFileSync(catalogPath, JSON.stringify(families) + '\n');
console.log(`Wrote ${families.length} Google Fonts families to ${catalogPath}`);
