import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..', '..');
const contractsDir = join(rootDir, 'contracts');

if (!existsSync(contractsDir)) {
  console.log('No /contracts directory found; skipping contract validation.');
  process.exit(0);
}

const files = readdirSync(contractsDir, { withFileTypes: true }).filter((entry) => entry.isFile());

if (files.length === 0) {
  console.log('No contract artifacts present in /contracts yet (Wave 0 placeholder passed).');
  process.exit(0);
}

for (const file of files) {
  const fullPath = join(contractsDir, file.name);
  const content = readFileSync(fullPath, 'utf8').trim();
  if (content.length === 0) {
    console.error(`Contract file is empty: ${file.name}`);
    process.exit(1);
  }
  if (file.name.endsWith('.json')) {
    JSON.parse(content);
  }
  console.log(`Validated contract artifact presence/syntax: contracts/${file.name}`);
}
