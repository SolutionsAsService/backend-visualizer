// The shared syntax-tree walker. It never executes or evaluates repository code: it only parses text.
import { SPECS, helpers } from './extractors.js';

const CLASS_LIKE = new Set(['class', 'interface', 'impl', 'trait']);
const FN_KIND = new Set(['function', 'method']);

// Secret shapes are matched inside string literals only (never across a whole file), and are redacted on output.
const SECRET_SHAPES = [
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['Stripe live key', /\bsk_live_[0-9a-zA-Z]{20,}\b/],
  ['API secret (sk-…)', /\bsk-[A-Za-z0-9_-]{32,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
];
const NOISE_HOSTS = /(^|\.)(w3\.org|schema\.org|example\.(com|org)|localhost|github\.com|githubusercontent\.com|npmjs\.(org|com)|mozilla\.org|apache\.org|creativecommons\.org|wikipedia\.org|gnu\.org|json-schema\.org|xmlns\.com|yarnpkg\.com|opensource\.org|googleapis\.com\/css|fonts\.googleapis\.com|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com)$/i;

export function redact(s) {
  return s.length <= 8 ? '••••' : s.slice(0, 4) + '…' + '•'.repeat(6);
}

function walkTree(root, spec, out, rowOffset) {
  const frames = [];
  const stack = [{ n: root }];
  const L = (n) => n.startPosition.row + 1 + rowOffset;
  while (stack.length) {
    const it = stack.pop();
    if (it.exit) { frames.pop(); continue; }
    const n = it.n;
    const top = frames[frames.length - 1];
    const ctx = { inClass: !!top && CLASS_LIKE.has(top.kind), frame: top };

    let pushed = false;
    const s = spec.symbol(n, ctx);
    if (s && s.name) {
      let idx = null;
      if (!s.noSymbol) {
        idx = out.symbols.length;
        out.symbols.push({
          kind: s.kind, name: s.name, params: s.params ? helpers.trim(helpers.oneLine(s.params), 140) : '',
          line: L(n), endLine: n.endPosition.row + 1 + rowOffset, exported: !!s.exported,
          complexity: FN_KIND.has(s.kind) ? 1 : 0, owner: s.owner || (ctx.inClass ? top.name : null),
        });
      }
      if (!s.noFrame) { frames.push({ kind: s.kind, name: s.name, sym: idx }); pushed = true; stack.push({ exit: true }); }
    }

    for (const im of spec.imports(n)) out.imports.push({ ...im, line: im.line + rowOffset });

    const c = spec.call(n);
    if (c && c.name) {
      let from = null;
      for (let i = frames.length - 1; i >= 0; i--) if (frames[i].sym != null && FN_KIND.has(frames[i].kind)) { from = frames[i].sym; break; }
      out.calls.push({ from, name: c.name, qual: c.qual || null, line: L(n), isNew: !!c.isNew });
    }
    for (const e of spec.endpoints(n, out)) out.endpoints.push({ ...e, line: L(n) });
    for (const v of spec.env(n)) if (v) out.env.push({ name: v, line: L(n) });

    if (spec.strings.has(n.type) && n.endIndex - n.startIndex < 600) {
      const t = n.text;
      if (/https?:\/\//.test(t)) {
        const m = t.match(/https?:\/\/[^\s"'`)<>\\]+/);
        if (m) { try { const u = new URL(m[0].replace(/\$\{[^}]*\}.*/, '')); if (u.hostname.includes('.') && !NOISE_HOSTS.test(u.hostname)) out.urls.push({ host: u.hostname, line: L(n) }); } catch { /* not a URL */ } }
      }
      if (t.length >= 16) for (const [kind, re] of SECRET_SHAPES) { const m = t.match(re); if (m) { out.secrets.push({ kind, line: L(n), preview: redact(m[0]) }); break; } }
    }

    // complexity: count decision points on the nearest enclosing function-like frame
    const isDecision = spec.decisions.has(n.type) || (spec.binaryOps && (n.type === 'binary_expression' || n.type === 'boolean_operator' || n.type === 'binary_operator') && spec.binaryOps.has(n.childForFieldName('operator')?.text));
    if (isDecision) for (let i = frames.length - 1; i >= 0; i--) if (frames[i].sym != null && FN_KIND.has(frames[i].kind)) { out.symbols[frames[i].sym].complexity++; break; }

    const ch = n.namedChildren;
    for (let i = ch.length - 1; i >= 0; i--) stack.push({ n: ch[i] });
    void pushed;
  }
}

export async function extractFile({ text, lang, getParser }) {
  const out = { symbols: [], imports: [], calls: [], endpoints: [], env: [], urls: [], secrets: [], error: null };
  try {
    if (lang === 'vue') {
      const vp = await getParser('vue'); const tree = vp.parse(text);
      for (const el of tree.rootNode.namedChildren) {
        if (el.type !== 'script_element') continue;
        const raw = el.namedChildren.find((c) => c.type === 'raw_text'); if (!raw) continue;
        const isTs = /lang\s*=\s*["']ts["']/.test(el.namedChildren.find((c) => c.type === 'start_tag')?.text || '');
        const sp = await getParser(isTs ? 'typescript' : 'javascript');
        const t2 = sp.parse(raw.text);
        walkTree(t2.rootNode, SPECS.typescript, out, raw.startPosition.row);
        t2.delete();
      }
      tree.delete();
      return out;
    }
    const spec = SPECS[lang]; if (!spec) return out;
    const p = await getParser(lang); const tree = p.parse(text);
    if (tree.rootNode.hasError && tree.rootNode.childCount === 0) out.error = 'parse error';
    walkTree(tree.rootNode, spec, out, 0);
    tree.delete();
  } catch (e) { out.error = String(e && e.message || e); }
  return out;
}
