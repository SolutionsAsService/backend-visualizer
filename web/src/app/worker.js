// Analysis worker: parses with Tree-sitter (wasm) off the main thread. Same analyzer as the local server.
import { Parser, Language } from 'web-tree-sitter';
import { analyze } from '../../../core/analyze.js';
import { GRAMMAR } from '../../../core/langs.js';

let ready = null; const parsers = new Map();
async function getParser(lang) {
  ready ||= Parser.init({ locateFile: (f) => '/wasm/' + f });
  await ready;
  const g = GRAMMAR[lang]; if (!g) throw new Error('no grammar for ' + lang);
  if (parsers.has(g)) return parsers.get(g);
  const L = await Language.load(`/wasm/tree-sitter-${g}.wasm`);
  const p = new Parser(); p.setLanguage(L); parsers.set(g, p); return p;
}
self.onmessage = async (e) => {
  const { name, files, meta } = e.data;
  try {
    const model = await analyze({ name, files, meta, getParser, onProgress: (p) => self.postMessage({ type: 'progress', ...p }) });
    self.postMessage({ type: 'done', model });
  } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err) }); }
};
