// Syntax highlighting: highlight.js output split per line, with open spans re-opened on each line.
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import java from 'highlight.js/lib/languages/java';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import php from 'highlight.js/lib/languages/php';
import ruby from 'highlight.js/lib/languages/ruby';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import json from 'highlight.js/lib/languages/json';
import toml from 'highlight.js/lib/languages/ini';
import { extOf } from '../../../../core/langs.js';
for (const [n, l] of Object.entries({ javascript, typescript, python, go, rust, java, c, cpp, csharp, php, ruby, css, xml, json, ini: toml })) hljs.registerLanguage(n, l);
const BY_EXT = { '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript', '.jsx': 'javascript', '.ts': 'typescript', '.tsx': 'typescript', '.mts': 'typescript', '.vue': 'xml', '.html': 'xml', '.htm': 'xml', '.py': 'python', '.go': 'go', '.rs': 'rust', '.java': 'java', '.c': 'c', '.h': 'c', '.cc': 'cpp', '.cpp': 'cpp', '.hpp': 'cpp', '.cs': 'csharp', '.php': 'php', '.rb': 'ruby', '.css': 'css', '.json': 'json', '.toml': 'ini' };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function highlightLines(text, path) {
  const lang = BY_EXT[extOf(path)];
  let html; try { html = lang ? hljs.highlight(text, { language: lang, ignoreIllegals: true }).value : esc(text); } catch { html = esc(text); }
  const out = []; const open = [];
  for (const raw of html.split('\n')) {
    let line = open.join('') + raw;
    for (const m of raw.matchAll(/<span[^>]*>|<\/span>/g)) { if (m[0] === '</span>') open.pop(); else open.push(m[0]); }
    line += '</span>'.repeat(open.length); out.push(line || ' ');
  }
  return out;
}
