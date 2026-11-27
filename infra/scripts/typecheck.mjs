import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..', '..');
const baseConfigPath = join(rootDir, 'tsconfig.base.json');

if (!existsSync(baseConfigPath)) {
  console.error('Missing tsconfig.base.json at repository root.');
  process.exit(1);
}

const baseConfig = JSON.parse(readFileSync(baseConfigPath, 'utf8'));
if (baseConfig?.compilerOptions?.strict !== true) {
  console.error('tsconfig.base.json must set compilerOptions.strict = true.');
  process.exit(1);
}

const tscBin = join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');

if (!existsSync(tscBin)) {
  console.error('TypeScript compiler not found in node_modules. Run `npm install`.');
  process.exit(1);
}

// Verify TypeScript compiler invocation works
execFileSync(process.execPath, [tscBin, '--version'], { stdio: 'inherit' });

const tsconfigs = [];
const rootTsconfig = join(rootDir, 'tsconfig.json');
if (existsSync(rootTsconfig)) {
  tsconfigs.push(rootTsconfig);
}

const appsDir = join(rootDir, 'apps');
if (existsSync(appsDir)) {
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = join(appsDir, entry.name, 'tsconfig.json');
    if (existsSync(candidate)) {
      tsconfigs.push(candidate);
    }
  }
}

if (tsconfigs.length === 0) {
  console.log(
    'No project tsconfig.json files found yet (Wave 0/1 skeleton). Validated tsconfig.base.json (strict: true).',
  );
  process.exit(0);
}

for (const configPath of tsconfigs) {
  console.log(`Typechecking ${configPath}...`);
  execFileSync(process.execPath, [tscBin, '--noEmit', '-p', configPath], {
    cwd: rootDir,
    stdio: 'inherit',
  });
}
