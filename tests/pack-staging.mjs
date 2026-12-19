// Pack the app files (app/, data/, main.cjs, preload.cjs, package.json, LEIA-ME.md)
// into an asar archive without pulling node_modules or tests.
import { createPackage } from '@electron/asar';
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const out = path.resolve(root, process.argv[2] || 'dist-app/app.asar');
const staging = path.join(root, '.staging');

rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
for (const entry of ['app', 'data', 'main.cjs', 'preload.cjs', 'package.json', 'LEIA-ME.md']) {
  cpSync(path.join(root, entry), path.join(staging, entry), { recursive: true });
}
mkdirSync(path.dirname(out), { recursive: true });
await createPackage(staging, out);
rmSync(staging, { recursive: true, force: true });
console.log('packed', out);
