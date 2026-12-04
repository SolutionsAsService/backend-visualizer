import { analyzeDir } from '../core/node.js';
const dir = process.argv[2] || '.';
const m = await analyzeDir(dir);
const s = m.stats;
console.log(JSON.stringify({ name: m.name, stats: { ...s, languages: s.languages.map((l) => `${l.name}:${l.files}f/${l.lines}l`) }, comps: m.components.slice(0, 8).map((c) => `${c.name}(${c.files}f)`), endpoints: m.endpoints.slice(0, 6).map((e) => `${e.method} ${e.path}`), db: m.databases.map((d) => d.kind), env: m.env.length, services: m.services.slice(0, 5).map((x) => x.host), diag: { cycles: m.diagnostics.cycles.length, orphans: m.diagnostics.orphans.length, score: m.diagnostics.score.value, conf: m.diagnostics.confidence }, secrets: m.secrets.length, unparsed: m.unparsed }, null, 1));
if (process.argv[3]) (await import('node:fs')).writeFileSync(process.argv[3], JSON.stringify(m));
