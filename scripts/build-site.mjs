// Builds the static site into site/ (committed: Shadw runs no build step). Copies only the grammars the analyzer can load.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });
const wasm = path.join(ROOT, 'web/public/wasm'); fs.mkdirSync(wasm, { recursive: true });
const src = path.join(ROOT, 'node_modules/tree-sitter-wasms/out');
for (const g of ['javascript', 'typescript', 'tsx', 'vue', 'python', 'go', 'rust', 'java', 'c', 'cpp', 'c_sharp', 'php', 'ruby', 'css', 'html']) fs.copyFileSync(path.join(src, `tree-sitter-${g}.wasm`), path.join(wasm, `tree-sitter-${g}.wasm`));
fs.copyFileSync(path.join(ROOT, 'node_modules/web-tree-sitter/tree-sitter.wasm'), path.join(wasm, 'tree-sitter.wasm'));
if (!process.argv.includes('--no-data')) sh('node', ['scripts/build-data.mjs']);
sh('npx', ['vite', 'build', '--config', 'web/vite.config.js']);
sh('node', ['scripts/make-dist.mjs']);
console.log('site built');
