import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const webTsconfig = path.join(root, 'apps', 'web', 'tsconfig.json');

console.log('TrailLink typecheck: checking strict TypeScript configuration...');
execSync('npx tsc --version', { stdio: 'inherit' });

if (existsSync(webTsconfig)) {
  execSync('npx tsc --noEmit -p apps/web/tsconfig.json', { stdio: 'inherit' });
} else {
  console.log('No apps/web/tsconfig.json found yet.');
}
