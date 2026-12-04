// Analyzer tests: each runs real Tree-sitter parsing on a small fixture repository and asserts on the graph model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../analyze.js';
import { makeParserFactory } from '../node.js';
import { sccs } from '../graph.js';

const run = (files, name = 'fx') => analyze({ name, files: Object.entries(files).map(([path, text]) => ({ path, size: text.length, text })), getParser: makeParserFactory() });
const sym = (m, name) => m.symbols.find((s) => s.name === name);
const edges = (m, type) => m.edges.filter((e) => e.type === type);

test('TypeScript: symbols, relative imports, calls, express routes, env, external package', async () => {
  const m = await run({
    'package.json': JSON.stringify({ name: 'api', dependencies: { express: '^4', pg: '^8', lodash: '^4' } }),
    'src/db.ts': "import { Pool } from 'pg';\nexport const pool = new Pool();\nexport function query(sql: string) { return pool.query(sql); }\n",
    'src/users.ts': "import { query } from './db';\nexport async function listUsers() { if (!process.env.TABLE) return []; return query('select 1'); }\n",
    'src/app.ts': "import express from 'express';\nimport { listUsers } from './users';\nconst app = express();\nfunction handler(req, res) { res.json(listUsers()); }\napp.get('/users', handler);\n",
  });
  assert.ok(sym(m, 'query') && sym(m, 'listUsers') && sym(m, 'handler'));
  assert.ok(edges(m, 'IMPORTS').some((e) => e.s === 'f:src/users.ts' && e.t === 'f:src/db.ts' && e.c === 'static'));
  assert.ok(edges(m, 'CALLS').some((e) => e.s.endsWith(':listUsers') && e.t.endsWith(':query')), 'cross-file call resolved through the import');
  assert.deepEqual(m.endpoints.map((e) => `${e.method} ${e.path} ${e.handler}`), ['GET /users handler']);
  assert.equal(m.endpoints[0].handlerId, sym(m, 'handler').id);
  assert.deepEqual(m.env.map((v) => v.name), ['TABLE']);
  assert.ok(m.databases.some((d) => d.kind === 'PostgreSQL'), 'PostgreSQL inferred from the pg import');
  assert.ok(m.externals.find((x) => x.name === 'lodash' && x.declared && x.users === 0), 'declared but never imported is visible');
});

test('Python: FastAPI router prefix, decorators, relative imports, env, classes', async () => {
  const m = await run({
    'app/__init__.py': '',
    'app/models.py': 'class User:\n    def save(self):\n        pass\n',
    'app/routes.py': 'import os\nfrom fastapi import APIRouter\nfrom .models import User\nrouter = APIRouter(prefix="/users")\n\n@router.post("/")\ndef create():\n    u = User()\n    u.save()\n    return os.getenv("SECRET_NAME")\n',
  });
  assert.deepEqual(m.endpoints.map((e) => `${e.method} ${e.path}`), ['POST /users']);
  assert.ok(edges(m, 'IMPORTS').some((e) => e.s === 'f:app/routes.py' && e.t === 'f:app/models.py'));
  assert.ok(sym(m, 'User').kind === 'class' && sym(m, 'save').kind === 'method' && sym(m, 'save').owner === 'User');
  assert.deepEqual(m.env.map((v) => v.name), ['SECRET_NAME']);
  assert.ok(m.externals.some((x) => x.name === 'fastapi'));
});

test('Go: module imports resolve to package files, handlers, methods, env', async () => {
  const m = await run({
    'go.mod': 'module example.com/svc\n\ngo 1.22\n\nrequire github.com/go-chi/chi/v5 v5.0.0\n',
    'store/store.go': 'package store\n\nfunc Open() int { return 1 }\n',
    'main.go': 'package main\n\nimport (\n\t"net/http"\n\t"os"\n\t"example.com/svc/store"\n)\n\ntype S struct{}\n\nfunc (s *S) Health(w http.ResponseWriter, r *http.Request) {}\n\nfunc main() {\n\t_ = os.Getenv("PORT")\n\tstore.Open()\n\thttp.HandleFunc("/health", handler)\n}\n\nfunc handler(w http.ResponseWriter, r *http.Request) {}\n',
  });
  assert.ok(edges(m, 'IMPORTS').some((e) => e.s === 'f:main.go' && e.t === 'f:store/store.go'));
  assert.ok(sym(m, 'Health').kind === 'method' && sym(m, 'Health').owner === 'S');
  assert.deepEqual(m.endpoints.map((e) => e.path), ['/health']);
  assert.deepEqual(m.env.map((v) => v.name), ['PORT']);
  assert.ok(m.entries.some((e) => e.symbol && e.symbol.endsWith(':main')));
});

test('Rust: mod and crate:: resolution, impl methods, attribute routes', async () => {
  const m = await run({
    'Cargo.toml': '[package]\nname = "svc"\n\n[dependencies]\nactix-web = "4"\n',
    'src/main.rs': 'mod util;\nuse crate::util::helper;\n\n#[get("/ping")]\nasync fn ping() -> String { helper() }\n\nfn main() { let _ = std::env::var("MODE"); }\n',
    'src/util.rs': 'pub fn helper() -> String { String::new() }\n\nstruct T;\nimpl T { fn m(&self) {} }\n',
  });
  assert.ok(edges(m, 'IMPORTS').some((e) => e.s === 'f:src/main.rs' && e.t === 'f:src/util.rs'));
  assert.ok(edges(m, 'CALLS').some((e) => e.s.endsWith(':ping') && e.t.endsWith(':helper')));
  assert.deepEqual(m.endpoints.map((e) => `${e.method} ${e.path}`), ['GET /ping']);
  assert.deepEqual(m.env.map((v) => v.name), ['MODE']);
  assert.equal(sym(m, 'm').owner, 'T');
});

test('Java: Spring mapping with class prefix, import resolution', async () => {
  const m = await run({
    'src/com/acme/Repo.java': 'package com.acme;\npublic class Repo { public int find() { return 1; } }\n',
    'src/com/acme/Ctl.java': 'package com.acme;\nimport com.acme.Repo;\n@RequestMapping("/api")\npublic class Ctl {\n  @GetMapping("/items")\n  public int items() { return new Repo().find(); }\n}\n',
  });
  assert.ok(edges(m, 'IMPORTS').some((e) => e.t === 'f:src/com/acme/Repo.java'));
  assert.deepEqual(m.endpoints.map((e) => `${e.method} ${e.path}`), ['GET /api/items']);
});

test('Vue single-file component: script block is parsed with correct line numbers', async () => {
  const m = await run({ 'a.ts': 'export const x = 1;\n', 'C.vue': '<template><div/></template>\n<script setup lang="ts">\nimport { x } from "./a";\nfunction hello() { return x; }\n</script>\n' });
  assert.equal(sym(m, 'hello').line, 4);
  assert.ok(edges(m, 'IMPORTS').some((e) => e.s === 'f:C.vue' && e.t === 'f:a.ts'));
});

test('import cycles are found, and orphans are candidates not verdicts', async () => {
  const m = await run({ 'a.js': "import './b.js';\nexport const a = 1;\n", 'b.js': "import './a.js';\nexport const b = 2;\n", 'lonely.js': 'export const z = 1;\n' });
  assert.equal(m.diagnostics.cycles.length, 1);
  assert.deepEqual(m.diagnostics.cycles[0].sort(), ['a.js', 'b.js']);
  assert.ok(m.diagnostics.orphans.includes('lonely.js'));
});

test('secrets are detected in string literals and always redacted', async () => {
  const key = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  const m = await run({ 'k.js': `const k = "${key}";\n` });
  assert.equal(m.secrets.length, 1);
  assert.ok(!JSON.stringify(m.secrets).includes(key), 'the value must never appear in the model');
});

test('unsupported languages are counted, not guessed', async () => {
  const m = await run({ 'a.pl': 'print "hi";\n', 'q.sql': 'select 1;\n' });
  assert.equal(m.unparsed.perl, 1); assert.equal(m.unparsed.sql, 1); assert.equal(m.symbols.length, 0);
});

test('Tarjan SCC handles a long chain without recursion limits', () => {
  const adj = new Map(); for (let i = 0; i < 50000; i++) adj.set(i, [i + 1]); adj.set(50000, [0]);
  const c = sccs(adj); assert.equal(c.filter((x) => x.length > 1).length, 1); assert.equal(c.find((x) => x.length > 1).length, 50001);
});

test('an import that resolves to a non-source file (json) is skipped, not a crash', async () => {
  const m = await run({ 'a.ts': "import cfg from './cfg.json';\nexport const x = cfg;\n", 'cfg.json': '{"a":1}\n' });
  assert.equal(edges(m, 'IMPORTS').length, 0);
});

test('a single folder holding most of a large repository is split into components', async () => {
  const files = {}; for (let i = 0; i < 45; i++) files[`app/${i % 3 === 0 ? 'core' : i % 3 === 1 ? 'ui' : 'io'}/f${i}.js`] = `export const v${i} = ${i};\n`;
  const m = await run(files);
  assert.deepEqual(m.components.map((c) => c.key).sort(), ['app/core', 'app/io', 'app/ui']);
});
