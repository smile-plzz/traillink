import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..', '..');
const testsDir = join(rootDir, 'tests');

function collectTestFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTestFiles(fullPath));
    } else if (/\.(test|spec)\.(js|mjs|cjs|ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const unitDir = join(testsDir, 'unit');
const testFiles = collectTestFiles(unitDir);

if (testFiles.length === 0) {
  console.log('No test suites found under tests/unit yet (Wave 0/1 placeholder passed).');
  process.exit(0);
}

const jsTestFiles = testFiles.filter((file) => /\.(js|mjs|cjs)$/.test(file));
if (jsTestFiles.length > 0) {
  execFileSync(process.execPath, ['--test', ...jsTestFiles], {
    cwd: rootDir,
    stdio: 'inherit',
  });
} else {
  console.log(
    `Detected ${testFiles.length} TypeScript test file(s); configure workspace test runner (e.g. Vitest/Playwright) in Wave 2.`,
  );
}
