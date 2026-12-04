// Per-language extractors over Tree-sitter syntax trees. Each spec is a set of small hooks;
// the shared walker (walk.js) calls them. Nothing here reads source with regular expressions
// except two narrowly scoped cases, both noted: attribute text in Rust routes and secret shapes in string literals.

const f = (n, name) => n.childForFieldName(name);
const txt = (n) => (n ? n.text : '');
const unq = (s) => (s.length >= 2 && /^["'`]/.test(s) ? s.slice(1, -1) : s);
const firstStr = (args) => {
  if (!args) return null;
  for (const c of args.namedChildren) {
    if (/string|literal/.test(c.type) && !/number|boolean|char/.test(c.type)) return unq(c.text);
    if (c.type === 'string' || c.type === 'string_literal') return unq(c.text);
  }
  return null;
};
const HTTP = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'all', 'use', 'route']);
const kids = (n) => n.namedChildren;
const trim = (s, k = 120) => (s.length > k ? s.slice(0, k - 1) + '…' : s);
const oneLine = (s) => s.replace(/\s+/g, ' ');

// ---- JavaScript / TypeScript / TSX (shared) -------------------------------------------------------------------
const FN_VALUES = new Set(['arrow_function', 'function_expression', 'function', 'generator_function']);
const jsLike = {
  strings: new Set(['string', 'template_string']),
  decisions: new Set(['if_statement', 'for_statement', 'for_in_statement', 'while_statement', 'do_statement', 'switch_case', 'catch_clause', 'ternary_expression']),
  binaryOps: new Set(['&&', '||', '??']),
  symbol(n, ctx) {
    const t = n.type;
    if (t === 'function_declaration' || t === 'generator_function_declaration')
      return { kind: 'function', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')), exported: n.parent?.type === 'export_statement' };
    if (t === 'method_definition') return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'class_declaration' || t === 'abstract_class_declaration') return { kind: 'class', name: txt(f(n, 'name')), exported: n.parent?.type === 'export_statement' };
    if (t === 'interface_declaration') return { kind: 'interface', name: txt(f(n, 'name')), exported: n.parent?.type === 'export_statement' };
    if (t === 'enum_declaration') return { kind: 'enum', name: txt(f(n, 'name')) };
    if (t === 'variable_declarator') {
      const v = f(n, 'value'); const nm = f(n, 'name');
      if (v && FN_VALUES.has(v.type) && nm && nm.type === 'identifier')
        return { kind: 'function', name: nm.text, params: txt(f(v, 'parameters')) || txt(f(v, 'parameter')), exported: n.parent?.parent?.type === 'export_statement', valueNode: v };
    }
    if (t === 'public_field_definition' || t === 'field_definition') {
      const v = f(n, 'value'); const nm = f(n, 'name');
      if (v && FN_VALUES.has(v.type) && nm) return { kind: 'method', name: nm.text, params: txt(f(v, 'parameters')), valueNode: v };
    }
    if (t === 'pair') {
      const v = f(n, 'value'); const k = f(n, 'key');
      if (v && FN_VALUES.has(v.type) && k && /identifier|string/.test(k.type)) return { kind: 'function', name: unq(k.text), params: txt(f(v, 'parameters')), valueNode: v };
    }
    return null;
  },
  imports(n) {
    const t = n.type; const line = n.startPosition.row + 1;
    if (t === 'import_statement' || (t === 'export_statement' && f(n, 'source'))) {
      const s = f(n, 'source'); return s ? [{ spec: unq(s.text), line, kind: 'import' }] : [];
    }
    if (t === 'call_expression') {
      const fn = f(n, 'function');
      if (fn && (fn.text === 'require' || fn.type === 'import')) {
        const a = firstStr(f(n, 'arguments')); if (a) return [{ spec: a, line, kind: fn.text === 'require' ? 'require' : 'import' }];
      }
    }
    return [];
  },
  call(n) {
    if (n.type === 'new_expression') { const c = f(n, 'constructor'); return c ? { name: c.type === 'member_expression' ? txt(f(c, 'property')) : c.text, qual: c.type === 'member_expression' ? txt(f(c, 'object')) : null, isNew: true } : null; }
    if (n.type !== 'call_expression') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return fn.text === 'require' ? null : { name: fn.text, qual: null };
    if (fn.type === 'member_expression') return { name: txt(f(fn, 'property')), qual: txt(f(fn, 'object')).slice(0, 60) };
    return null;
  },
  endpoints(n) {
    if (n.type !== 'call_expression') return [];
    const fn = f(n, 'function'); if (!fn || fn.type !== 'member_expression') return [];
    const prop = txt(f(fn, 'property')); if (!HTTP.has(prop)) return [];
    const args = f(n, 'arguments'); if (!args) return [];
    const a = kids(args); const p = a[0];
    if (!p || !/string|template/.test(p.type)) return [];
    const path = unq(p.text); if (!path.startsWith('/')) return [];
    const h = [...a].reverse().find((x) => x.type === 'identifier' || x.type === 'member_expression');
    return [{ method: prop === 'use' ? 'USE' : prop === 'all' ? 'ANY' : prop.toUpperCase(), path, handler: h ? (h.type === 'member_expression' ? txt(f(h, 'property')) : h.text) : null, framework: 'express-like' }];
  },
  env(n) {
    if (n.type === 'member_expression') {
      const o = f(n, 'object');
      if (o && (o.type === 'member_expression') && (o.text === 'process.env' || o.text === 'import.meta.env')) return [txt(f(n, 'property'))];
    }
    if (n.type === 'subscript_expression') {
      const o = f(n, 'object'); const i = f(n, 'index');
      if (o && o.text === 'process.env' && i && i.type === 'string') return [unq(i.text)];
    }
    return [];
  },
};

// ---- Python -----------------------------------------------------------------------------------------------------
const python = {
  strings: new Set(['string']),
  decisions: new Set(['if_statement', 'elif_clause', 'for_statement', 'while_statement', 'except_clause', 'boolean_operator', 'conditional_expression', 'case_clause']),
  symbol(n, ctx) {
    if (n.type === 'function_definition') return { kind: ctx.inClass ? 'method' : 'function', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')), exported: !txt(f(n, 'name')).startsWith('_') };
    if (n.type === 'class_definition') return { kind: 'class', name: txt(f(n, 'name')), exported: !txt(f(n, 'name')).startsWith('_') };
    return null;
  },
  imports(n) {
    const line = n.startPosition.row + 1;
    if (n.type === 'import_statement') {
      return kids(n).map((c) => (c.type === 'aliased_import' ? f(c, 'name') : c)).filter((c) => c && c.type === 'dotted_name').map((c) => ({ spec: c.text, line, kind: 'import' }));
    }
    if (n.type === 'import_from_statement') {
      const m = f(n, 'module_name'); if (!m) return [];
      const mod = m.text;
      if (/^\.+$/.test(mod)) {
        const names = kids(n).filter((c) => c !== m && (c.type === 'dotted_name' || c.type === 'aliased_import')).map((c) => (c.type === 'aliased_import' ? txt(f(c, 'name')) : c.text));
        return names.length ? names.map((x) => ({ spec: mod + x, line, kind: 'import' })) : [{ spec: mod, line, kind: 'import' }];
      }
      return [{ spec: mod, line, kind: 'import' }];
    }
    return [];
  },
  call(n) {
    if (n.type !== 'call') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return { name: fn.text, qual: null };
    if (fn.type === 'attribute') return { name: txt(f(fn, 'attribute')), qual: txt(f(fn, 'object')).slice(0, 60) };
    return null;
  },
  endpoints(n, acc) {
    if (n.type === 'assignment') { // router = APIRouter(prefix="/items"): remember the prefix for decorators in this file
      const l = f(n, 'left'); const r = f(n, 'right');
      if (l && r && r.type === 'call' && /(APIRouter|Blueprint|Router)$/.test(txt(f(r, 'function')))) {
        const kw = kids(f(r, 'arguments')).find((c) => c.type === 'keyword_argument' && /^(prefix|url_prefix)$/.test(txt(f(c, 'name'))));
        (acc.prefixes ||= {})[l.text] = kw ? unq(txt(f(kw, 'value')).replace(/^[a-z]*(["']+)/i, '$1')) : '';
      }
      return [];
    }
    if (n.type !== 'decorated_definition') return [];
    const def = f(n, 'definition'); const out = [];
    for (const d of kids(n)) {
      if (d.type !== 'decorator') continue;
      const call = kids(d).find((c) => c.type === 'call'); if (!call) continue;
      const fn = f(call, 'function'); if (!fn || fn.type !== 'attribute') continue;
      const verb = txt(f(fn, 'attribute')); const args = f(call, 'arguments');
      const path = firstStr(args); if (!path || !path.startsWith('/')) continue;
      let method = null;
      if (['get', 'post', 'put', 'delete', 'patch', 'head', 'options'].includes(verb)) method = verb.toUpperCase();
      else if (verb === 'route' || verb === 'api_route') {
        method = 'GET';
        const kw = kids(args).find((c) => c.type === 'keyword_argument' && txt(f(c, 'name')) === 'methods');
        if (kw) { const m = (txt(f(kw, 'value')).match(/[A-Za-z]+/g) || [])[0]; if (m) method = m.toUpperCase(); }
      } else if (verb === 'websocket') method = 'WS';
      const pre = (acc.prefixes && acc.prefixes[txt(f(fn, 'object'))]) || '';
      if (method) out.push({ method, path: (pre + (path === '/' && pre ? '' : path)) || '/', handler: def ? txt(f(def, 'name')) : null, framework: 'flask/fastapi-like', prefixed: !!pre });
    }
    return out;
  },
  env(n) {
    if (n.type === 'call') {
      const fn = f(n, 'function'); const t = fn ? fn.text : '';
      if (['os.getenv', 'os.environ.get', 'environ.get', 'getenv', 'os.environ.setdefault'].includes(t)) { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; }
    }
    if (n.type === 'subscript') { const v = f(n, 'value'); if (v && (v.text === 'os.environ' || v.text === 'environ')) { const s = f(n, 'subscript'); if (s && s.type === 'string') return [unq(s.text.replace(/^[a-z]*(["']+)/i, '$1'))]; } }
    return [];
  },
};

// ---- Go -----------------------------------------------------------------------------------------------------------
const go = {
  strings: new Set(['interpreted_string_literal', 'raw_string_literal']),
  decisions: new Set(['if_statement', 'for_statement', 'expression_case', 'type_case', 'communication_case']),
  binaryOps: new Set(['&&', '||']),
  symbol(n) {
    if (n.type === 'function_declaration') return { kind: 'function', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')), exported: /^[A-Z]/.test(txt(f(n, 'name'))) };
    if (n.type === 'method_declaration') {
      const recv = txt(f(n, 'receiver')).replace(/[()*]/g, ' ').trim().split(/\s+/).pop();
      return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')), exported: /^[A-Z]/.test(txt(f(n, 'name'))), owner: recv };
    }
    if (n.type === 'type_spec') {
      const t = f(n, 'type'); const k = t?.type === 'interface_type' ? 'interface' : t?.type === 'struct_type' ? 'struct' : 'type';
      return { kind: k, name: txt(f(n, 'name')), exported: /^[A-Z]/.test(txt(f(n, 'name'))), noFrame: true };
    }
    return null;
  },
  imports(n) {
    if (n.type === 'import_spec') { const p = f(n, 'path'); return p ? [{ spec: unq(p.text), line: n.startPosition.row + 1, kind: 'import' }] : []; }
    return [];
  },
  call(n) {
    if (n.type !== 'call_expression') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return { name: fn.text, qual: null };
    if (fn.type === 'selector_expression') return { name: txt(f(fn, 'field')), qual: txt(f(fn, 'operand')).slice(0, 60) };
    return null;
  },
  endpoints(n) {
    if (n.type !== 'call_expression') return [];
    const fn = f(n, 'function'); if (!fn || fn.type !== 'selector_expression') return [];
    const fld = txt(f(fn, 'field'));
    const verbs = { GET: 'GET', POST: 'POST', PUT: 'PUT', DELETE: 'DELETE', PATCH: 'PATCH', Get: 'GET', Post: 'POST', Put: 'PUT', Delete: 'DELETE', Patch: 'PATCH', Handle: 'ANY', HandleFunc: 'ANY' };
    if (!verbs[fld]) return [];
    const a = kids(f(n, 'arguments')); const p = a[0];
    if (!p || !go.strings.has(p.type)) return [];
    const path = unq(p.text); if (!path.startsWith('/')) return [];
    const h = a[a.length - 1]; const hn = h && (h.type === 'identifier' ? h.text : h.type === 'selector_expression' ? txt(f(h, 'field')) : null);
    return [{ method: verbs[fld], path, handler: hn, framework: 'net/http, gin, chi-like' }];
  },
  env(n) {
    if (n.type === 'call_expression') { const fn = f(n, 'function'); if (fn && (fn.text === 'os.Getenv' || fn.text === 'os.LookupEnv')) { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; } }
    return [];
  },
};

// ---- Rust ----------------------------------------------------------------------------------------------------------
const rust = {
  strings: new Set(['string_literal', 'raw_string_literal']),
  decisions: new Set(['if_expression', 'match_arm', 'for_expression', 'while_expression', 'loop_expression', 'try_expression']),
  binaryOps: new Set(['&&', '||']),
  symbol(n) {
    const t = n.type;
    if (t === 'function_item') return { kind: 'function', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')), exported: kids(n).some((c) => c.type === 'visibility_modifier') };
    if (t === 'struct_item') return { kind: 'struct', name: txt(f(n, 'name')), exported: kids(n).some((c) => c.type === 'visibility_modifier'), noFrame: true };
    if (t === 'enum_item') return { kind: 'enum', name: txt(f(n, 'name')), noFrame: true };
    if (t === 'trait_item') return { kind: 'trait', name: txt(f(n, 'name')) };
    if (t === 'impl_item') return { kind: 'impl', name: txt(f(n, 'type')), noSymbol: true };
    if (t === 'mod_item' && f(n, 'body')) return { kind: 'module', name: txt(f(n, 'name')), noFrame: true };
    return null;
  },
  imports(n) {
    const line = n.startPosition.row + 1;
    if (n.type === 'use_declaration') { const a = f(n, 'argument'); if (!a) return []; let s = a.text.replace(/\s+/g, ''); const b = s.indexOf('::{'); if (b > 0) s = s.slice(0, b); return [{ spec: s, line, kind: 'use' }]; }
    if (n.type === 'mod_item' && !f(n, 'body')) return [{ spec: 'mod:' + txt(f(n, 'name')), line, kind: 'mod' }];
    return [];
  },
  call(n) {
    if (n.type !== 'call_expression') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return { name: fn.text, qual: null };
    if (fn.type === 'scoped_identifier') return { name: txt(f(fn, 'name')), qual: txt(f(fn, 'path')).slice(0, 60) };
    if (fn.type === 'field_expression') return { name: txt(f(fn, 'field')), qual: txt(f(fn, 'value')).slice(0, 60) };
    return null;
  },
  endpoints(n) {
    const out = [];
    if (n.type === 'function_item') {
      let p = n.previousNamedSibling;
      while (p && (p.type === 'attribute_item' || p.type === 'line_comment')) {
        if (p.type === 'attribute_item') {
          const a = kids(p)[0]; const id = a && kids(a)[0];
          const verb = id ? id.text : ''; const path = a ? firstStr({ namedChildren: kids(a).flatMap((c) => (c.type === 'token_tree' ? kids(c) : [c])) }) : null;
          if (['get', 'post', 'put', 'delete', 'patch'].includes(verb) && path && path.startsWith('/')) out.push({ method: verb.toUpperCase(), path, handler: txt(f(n, 'name')), framework: 'actix/rocket-like' });
        }
        p = p.previousNamedSibling;
      }
    }
    if (n.type === 'call_expression') { // axum: .route("/x", get(handler))
      const fn = f(n, 'function');
      if (fn && fn.type === 'field_expression' && txt(f(fn, 'field')) === 'route') {
        const a = kids(f(n, 'arguments')); const path = a[0] && rust.strings.has(a[0].type) ? unq(a[0].text) : null;
        const m = a[1]; if (path && path.startsWith('/') && m && m.type === 'call_expression') {
          const mf = f(m, 'function'); const verb = mf ? mf.text.split('::').pop() : '';
          if (['get', 'post', 'put', 'delete', 'patch'].includes(verb)) { const h = kids(f(m, 'arguments'))[0]; out.push({ method: verb.toUpperCase(), path, handler: h && h.type === 'identifier' ? h.text : null, framework: 'axum-like' }); }
        }
      }
    }
    return out;
  },
  env(n) {
    if (n.type === 'call_expression') { const fn = f(n, 'function'); if (fn && /(^|::)env::var(_os)?$/.test(fn.text)) { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; } }
    return [];
  },
};

// ---- Java -----------------------------------------------------------------------------------------------------------
const JAVA_MAP = { GetMapping: 'GET', PostMapping: 'POST', PutMapping: 'PUT', DeleteMapping: 'DELETE', PatchMapping: 'PATCH', RequestMapping: 'ANY' };
const annos = (n) => { const m = kids(n).find((c) => c.type === 'modifiers'); return m ? kids(m).filter((c) => c.type === 'annotation' || c.type === 'marker_annotation') : []; };
const java = {
  strings: new Set(['string_literal']),
  decisions: new Set(['if_statement', 'for_statement', 'enhanced_for_statement', 'while_statement', 'do_statement', 'switch_label', 'catch_clause', 'ternary_expression']),
  binaryOps: new Set(['&&', '||']),
  symbol(n) {
    const t = n.type;
    if (t === 'method_declaration' || t === 'constructor_declaration') return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'class_declaration' || t === 'record_declaration') return { kind: 'class', name: txt(f(n, 'name')) };
    if (t === 'interface_declaration') return { kind: 'interface', name: txt(f(n, 'name')) };
    if (t === 'enum_declaration') return { kind: 'enum', name: txt(f(n, 'name')) };
    return null;
  },
  imports(n) { return n.type === 'import_declaration' ? [{ spec: oneLine(kids(n).map((c) => c.text).join('.')), line: n.startPosition.row + 1, kind: 'import' }] : []; },
  call(n) { if (n.type !== 'method_invocation') return null; return { name: txt(f(n, 'name')), qual: txt(f(n, 'object')).slice(0, 60) || null }; },
  endpoints(n) {
    if (n.type !== 'method_declaration') return [];
    const out = [];
    for (const a of annos(n)) {
      const nm = txt(f(a, 'name')); if (!JAVA_MAP[nm]) continue;
      const path = firstStr(f(a, 'arguments')) ?? '';
      const cls = n.parent?.parent; const pre = cls ? (annos(cls).map((x) => (txt(f(x, 'name')) === 'RequestMapping' ? firstStr(f(x, 'arguments')) : null)).find(Boolean) || '') : '';
      out.push({ method: JAVA_MAP[nm], path: (pre + path) || '/', handler: txt(f(n, 'name')), framework: 'spring-like' });
    }
    return out;
  },
  env(n) { if (n.type === 'method_invocation' && txt(f(n, 'object')) === 'System' && txt(f(n, 'name')) === 'getenv') { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; } return []; },
};

// ---- C / C++ / C# / PHP / Ruby: symbols, imports and calls only (no route or env adapters yet) -----------------
function cName(d) {
  let x = d; let guard = 0;
  while (x && guard++ < 8) {
    if (['identifier', 'field_identifier', 'qualified_identifier', 'destructor_name', 'operator_name'].includes(x.type)) return x.text;
    x = f(x, 'declarator') || kids(x)[0];
  }
  return null;
}
const cLike = (extra = {}) => ({
  strings: new Set(['string_literal', 'raw_string_literal']),
  decisions: new Set(['if_statement', 'for_statement', 'while_statement', 'do_statement', 'case_statement', 'catch_clause', 'conditional_expression']),
  binaryOps: new Set(['&&', '||']),
  symbol(n) {
    if (n.type === 'function_definition') { const nm = cName(f(n, 'declarator')); return nm ? { kind: 'function', name: nm.split('::').pop(), params: txt(f(f(n, 'declarator'), 'parameters')) } : null; }
    if (['struct_specifier', 'class_specifier', 'union_specifier', 'enum_specifier'].includes(n.type) && f(n, 'body')) return { kind: n.type.startsWith('enum') ? 'enum' : n.type.startsWith('class') ? 'class' : 'struct', name: txt(f(n, 'name')) || '(anonymous)' };
    return null;
  },
  imports(n) {
    if (n.type === 'preproc_include') { const p = f(n, 'path'); return p ? [{ spec: p.type === 'string_literal' ? unq(p.text) : 'sys:' + p.text.replace(/[<>]/g, ''), line: n.startPosition.row + 1, kind: 'include' }] : []; }
    return [];
  },
  call(n) {
    if (n.type !== 'call_expression') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return { name: fn.text, qual: null };
    if (fn.type === 'field_expression') return { name: txt(f(fn, 'field')), qual: txt(f(fn, 'argument')).slice(0, 60) };
    if (fn.type === 'qualified_identifier') return { name: fn.text.split('::').pop(), qual: fn.text.split('::').slice(0, -1).join('::') };
    return null;
  },
  endpoints: () => [], env: () => [], ...extra,
});

const csharp = {
  strings: new Set(['string_literal', 'verbatim_string_literal']),
  decisions: new Set(['if_statement', 'for_statement', 'foreach_statement', 'while_statement', 'do_statement', 'switch_section', 'catch_clause', 'conditional_expression']),
  binaryOps: new Set(['&&', '||']),
  symbol(n) {
    const t = n.type;
    if (t === 'method_declaration' || t === 'constructor_declaration' || t === 'local_function_statement') return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'class_declaration' || t === 'record_declaration') return { kind: 'class', name: txt(f(n, 'name')) };
    if (t === 'interface_declaration') return { kind: 'interface', name: txt(f(n, 'name')) };
    if (t === 'struct_declaration') return { kind: 'struct', name: txt(f(n, 'name')) };
    if (t === 'enum_declaration') return { kind: 'enum', name: txt(f(n, 'name')) };
    return null;
  },
  imports(n) { return n.type === 'using_directive' ? [{ spec: 'ns:' + kids(n).map((c) => c.text).join(''), line: n.startPosition.row + 1, kind: 'using' }] : []; },
  call(n) {
    if (n.type !== 'invocation_expression') return null;
    const fn = f(n, 'function'); if (!fn) return null;
    if (fn.type === 'identifier') return { name: fn.text, qual: null };
    if (fn.type === 'member_access_expression') return { name: txt(f(fn, 'name')), qual: txt(f(fn, 'expression')).slice(0, 60) };
    return null;
  },
  endpoints: () => [],
  env(n) { if (n.type === 'invocation_expression') { const fn = f(n, 'function'); if (fn && /GetEnvironmentVariable$/.test(fn.text)) { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; } } return []; },
};

const php = {
  strings: new Set(['string', 'encapsed_string']),
  decisions: new Set(['if_statement', 'for_statement', 'foreach_statement', 'while_statement', 'case_statement', 'catch_clause', 'conditional_expression']),
  symbol(n) {
    const t = n.type;
    if (t === 'function_definition') return { kind: 'function', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'method_declaration') return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'class_declaration') return { kind: 'class', name: txt(f(n, 'name')) };
    if (t === 'interface_declaration') return { kind: 'interface', name: txt(f(n, 'name')) };
    if (t === 'trait_declaration') return { kind: 'trait', name: txt(f(n, 'name')) };
    return null;
  },
  imports(n) {
    const line = n.startPosition.row + 1;
    if (n.type === 'namespace_use_declaration') return kids(n).filter((c) => c.type === 'namespace_use_clause').map((c) => ({ spec: 'ns:' + oneLine(c.text), line, kind: 'use' }));
    if (['require_expression', 'require_once_expression', 'include_expression', 'include_once_expression'].includes(n.type)) { const s = kids(n)[0]; return s && /string/.test(s.type) ? [{ spec: unq(s.text), line, kind: 'require' }] : []; }
    return [];
  },
  call(n) {
    if (n.type === 'function_call_expression') { const fn = f(n, 'function'); return fn ? { name: fn.text, qual: null } : null; }
    if (n.type === 'member_call_expression' || n.type === 'scoped_call_expression') return { name: txt(f(n, 'name')), qual: txt(f(n, 'object') || f(n, 'scope')).slice(0, 60) };
    return null;
  },
  endpoints: () => [],
  env(n) { if (n.type === 'function_call_expression') { const fn = f(n, 'function'); if (fn && fn.text === 'getenv') { const a = firstStr(f(n, 'arguments')); return a ? [a] : []; } } return []; },
};

const ruby = {
  strings: new Set(['string']),
  decisions: new Set(['if', 'elsif', 'unless', 'while', 'until', 'for', 'when', 'rescue', 'conditional']),
  symbol(n) {
    const t = n.type;
    if (t === 'method' || t === 'singleton_method') return { kind: 'method', name: txt(f(n, 'name')), params: txt(f(n, 'parameters')) };
    if (t === 'class') return { kind: 'class', name: txt(f(n, 'name')) };
    if (t === 'module') return { kind: 'module', name: txt(f(n, 'name')) };
    return null;
  },
  imports(n) {
    if (n.type === 'call') {
      const m = txt(f(n, 'method'));
      if ((m === 'require' || m === 'require_relative' || m === 'load') && !f(n, 'receiver')) { const a = firstStr(f(n, 'arguments')); if (a) return [{ spec: (m === 'require_relative' ? './' : '') + a, line: n.startPosition.row + 1, kind: 'require' }]; }
    }
    return [];
  },
  call(n) { if (n.type !== 'call') return null; const m = txt(f(n, 'method')); if (!m || m === 'require' || m === 'require_relative') return null; return { name: m, qual: txt(f(n, 'receiver')).slice(0, 60) || null }; },
  endpoints: () => [],
  env(n) { if (n.type === 'element_reference') { const o = f(n, 'object'); if (o && o.text === 'ENV') { const a = firstStr({ namedChildren: kids(n).slice(1) }); return a ? [a] : []; } } return []; },
};

const none = { strings: new Set(), decisions: new Set(), symbol: () => null, imports: () => [], call: () => null, endpoints: () => [], env: () => [] };

export const SPECS = {
  javascript: jsLike, typescript: jsLike, tsx: jsLike, python, go, rust, java,
  c: cLike(), cpp: cLike(), c_sharp: csharp, php, ruby, css: none, html: none, vue: none,
};
export const helpers = { unq, trim, oneLine };
