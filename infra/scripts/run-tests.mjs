import { existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const unitDir = path.join(root, 'tests', 'unit');
const intDir = path.join(root, 'tests', 'integration');

function hasTestFiles(dir) {
  if (!existsSync(dir)) return false;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && hasTestFiles(path.join(dir, entry.name))) return true;
    if (entry.isFile() && /\.(test|spec)\.(ts|tsx|js|mjs)$/.test(entry.name)) return true;
  }
  return false;
}

if (hasTestFiles(unitDir) || hasTestFiles(intDir)) {
  execSync('npm --workspace @traillink/web run test', { stdio: 'inherit' });
} else {
  console.log('No unit/integration test suites found yet (Wave 2 placeholder passed).');
}
