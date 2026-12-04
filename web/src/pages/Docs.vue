<script setup>
import Chrome from '../shared/Chrome.vue';
import Foot from '../shared/Foot.vue';
const toc = [['start', 'Quick start'], ['modes', 'Browser and local host'], ['reads', 'What it reads'], ['evidence', 'How evidence is graded'], ['views', 'The views'], ['security', 'Security model'], ['limits', 'Limits and what is not built'], ['code', 'How the code is laid out']];
</script>
<template>
  <Chrome current="docs" />
  <main id="main" class="zone-day docs">
    <div class="wrap docs-grid">
      <nav class="toc" aria-label="On this page"><p class="kicker" style="color:var(--c-component)">Docs</p><a v-for="t in toc" :key="t[0]" :href="'#' + t[0]">{{ t[1] }}</a></nav>
      <article>
        <h1>ATLAS docs</h1>
        <p class="lede">ATLAS reads a repository, builds a graph of what it finds, and shows how sure it is about each edge. This page says what that means in practice, including what it cannot do yet.</p>

        <section id="start"><h2>Quick start</h2>
          <p>Fastest: open the <a href="/app/">workbench</a>, drop a folder or ZIP on it, or try a sample. On your own machine, download the <a href="/download/">local host</a>, then:</p>
          <pre class="mono">./atlas serve ~/code            # list every repository under ~/code
./atlas serve . --port 5000     # just this folder, another port
./atlas analyze ./repo -o m.json</pre>
          <p>Options: <code>--port</code> (default 4777), <code>--host</code> (default 127.0.0.1), <code>--no-open</code> (do not launch the browser).</p></section>

        <section id="modes"><h2>Browser and local host</h2>
          <table class="dt"><thead><tr><th>&nbsp;</th><th>Browser mode</th><th>Local host</th></tr></thead><tbody>
            <tr><th scope="row">Where analysis runs</th><td>A web worker on your device</td><td>Node on your machine</td></tr>
            <tr><th scope="row">Input</th><td>Folder, ZIP, public GitHub URL</td><td>Any repository under the folders you start it with</td></tr>
            <tr><th scope="row">Private repositories</th><td>Drop the folder or ZIP; nothing is uploaded</td><td>Yes, in place</td></tr>
            <tr><th scope="row">Git history</th><td>No</td><td>Per-file commits in the source view</td></tr>
            <tr><th scope="row">Size</th><td>Up to 4,000 files, 400 KB each, 80 MB total</td><td>The same caps, with caching by commit</td></tr>
            <tr><th scope="row">Offline</th><td>Yes, once installed as an app</td><td>Yes</td></tr></tbody></table></section>

        <section id="reads"><h2>What it reads</h2>
          <p>Source is parsed with Tree-sitter grammars compiled to WebAssembly. Per file ATLAS extracts functions, methods and types with line ranges, imports, call sites, framework routes, environment variable reads, URL literals, and secret-shaped strings. Manifests (<code>package.json</code>, <code>pyproject.toml</code>, <code>requirements.txt</code>, <code>go.mod</code>, <code>Cargo.toml</code>, <code>pom.xml</code>, <code>composer.json</code>, <code>Gemfile</code>) supply declared packages and workspace layout. Manifests are read as data.</p>
          <p>Parsed: TypeScript, JavaScript, Vue, Python, Go, Rust, Java, C, C++, C#, PHP, Ruby. Counted only: HTML, CSS. Named but without a grammar yet: Perl, SQL. For those ATLAS reports file and line counts and infers nothing.</p></section>

        <section id="evidence"><h2>How evidence is graded</h2>
          <p>Every edge carries its discovery method and a confidence. The workbench draws the grade in the line style so it survives colour-blindness and monochrome printing.</p>
          <ul class="ev">
            <li><svg width="70" height="12"><line x1="2" y1="6" x2="68" y2="6" stroke="currentColor" stroke-width="3"/></svg><b>static</b> an import resolved to a file, or a call resolved through that file’s imports.</li>
            <li><svg width="70" height="12"><line x1="2" y1="6" x2="68" y2="6" stroke="currentColor" stroke-width="3" stroke-dasharray="10 6"/></svg><b>ambiguous</b> more than one candidate; the first is shown.</li>
            <li><svg width="70" height="12"><line x1="2" y1="6" x2="68" y2="6" stroke="currentColor" stroke-width="3" stroke-dasharray="2 6"/></svg><b>guess</b> a repository-wide unique name match, or a bundler alias resolved by convention.</li>
          </ul>
          <p>Databases, external hosts and routes are always labelled <em>inferred</em>: they come from library imports, URL literals and framework syntax patterns, not from a running system. “No static callers” and “no static references” are reported as candidates, never as dead code. AI explanations and runtime traces are not part of this release; when they arrive they will be separate, labelled layers.</p></section>

        <section id="views"><h2>The views</h2>
          <dl>
            <dt>Architecture</dt><dd>Components, then files, then symbols. Double-click or press Enter on a node to drill in; the breadcrumb climbs back. Search highlights, “isolate selection” hides everything except a node and its neighbours, import cycles get a dashed ring.</dd>
            <dt>Anatomy</dt><dd>Every function and method as a node, calls as edges, sized by how often a function is called and coloured by component. It opens on the most connected few hundred; the slider adds tissue. Double-click a node to trace from it.</dd>
            <dt>Trace</dt><dd>How the program runs: pick a route, a main function or a busy function and follow it in call order, with its file, line, evidence grade and the data stores or env vars its file touches, and the source beside each step.</dd>
            <dt>Call graph</dt><dd>Trace a function forward or backward to a chosen depth. Recursion is marked, not followed.</dd>
            <dt>API explorer</dt><dd>Routes with a static flow: route, handler, what it calls over three hops, and the data libraries, hosts and environment variables in the files on that path.</dd>
            <dt>Data and config</dt><dd>Inferred databases and queues, environment variable <em>names</em> (values are never read), and external hosts named in source.</dd>
            <dt>Dependencies</dt><dd>Imported against declared packages, plus the internal import graph, cycles, fan-in and fan-out.</dd>
            <dt>Source</dt><dd>File tree, symbol search, syntax highlighting, an outline, and with the local host, recent commits per file.</dd>
            <dt>Diagnostics</dt><dd>An architecture reading aid with a published formula, plus candidate lists and analysis confidence.</dd></dl></section>

        <section id="security"><h2>Security model</h2>
          <ul>
            <li><b>Repository code is never executed.</b> No build scripts, no hooks, no imports. The analyzer only parses text.</li>
            <li><b>The local host reads only inside the folders you name.</b> Paths are resolved against the real path; symlinks are not followed while scanning; <code>..</code> is refused.</li>
            <li><b>Loopback by default</b>, with a Host-header check against DNS rebinding. Off loopback it requires a random token.</li>
            <li><b>Secrets:</b> secret-shaped string literals are reported with their values redacted, and redacted again in source served by the local host. Environment variable values are never read; <code>.env</code> files contribute names only.</li>
            <li><b>Archives:</b> ZIPs are refused past 600 MB expanded or 60,000 entries; entries with <code>..</code> are dropped; only source and manifests are decompressed.</li>
            <li><b>Repository text is data.</b> There is no AI agent in this release, so nothing in a repository can instruct one. That rule carries over to the AI layer when it is added.</li></ul></section>

        <section id="limits"><h2>Limits and what is not built</h2>
          <p>This release delivers the repository-intelligence foundation, the architecture explorer, and a first backend layer. From the product plan, not yet built:</p>
          <ul>
            <li>The AI architect and retrieval (needs a provider and an index).</li>
            <li>Runtime observation (OpenTelemetry), and therefore runtime-versus-static comparison.</li>
            <li>Database schemas, tables, foreign keys and entity-relationship diagrams. Databases are detected from client libraries only.</li>
            <li>Data-flow tracing, GraphQL, gRPC and WebSocket API discovery, OpenAPI import.</li>
            <li>Git URL cloning on the local host, multi-user accounts, PostgreSQL storage and background workers. The local host is single-user and caches to disk.</li>
            <li>Perl and SQL parsing (no grammar bundled), and cross-file route prefixes (FastAPI <code>include_router</code> prefixes are not applied).</li></ul>
          <p>Call resolution is name-based through imports. Method calls on values of unknown type, dependency injection and dynamic dispatch stay unresolved, and the workbench reports the share that did resolve.</p></section>

        <section id="code"><h2>How the code is laid out</h2>
          <pre class="mono">core/      the analyzer: extractors per language, import resolution, graph model (runs in Node and in a browser worker)
server/    atlas.mjs, the local host and CLI
web/       the Vue 3 site and workbench (Vite, multi-page)
site/      the built static site, committed; no build step on the host
scripts/   build, palette and consistency checks</pre>
          <p>Adding a language means adding one spec to <code>core/extractors.js</code> (symbols, imports, calls, optionally routes and env) and one grammar to the list in <code>core/langs.js</code>.</p></section>
      </article>
    </div>
  </main>
  <Foot />
</template>
<style>
.docs { padding: 44px 0 72px; }
.docs-grid { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 48px; align-items: start; }
.toc { position: sticky; top: 76px; display: flex; flex-direction: column; }
.toc a { padding: 9px 0; min-height: 40px; text-decoration: none; border-bottom: 1px solid var(--line); font: 600 14px var(--font-mono); color: var(--ink2); }
.toc a:hover { color: var(--ink); }
.docs h1 { font-size: clamp(34px, 5vw, 56px); font-weight: 800; margin: 0 0 12px; }
.docs h2 { font-size: 28px; font-weight: 800; margin: 0 0 12px; padding-top: 12px; border-top: 3px solid var(--ink); }
.docs section { margin: 44px 0 0; max-width: 78ch; scroll-margin-top: 72px; }
.docs p, .docs li, .docs dd { color: var(--ink2); }
.lede { font-size: 19px; max-width: 62ch; }
.docs a { color: var(--c-component); }
.docs code { font-family: var(--font-mono); font-size: .9em; background: var(--bg2); padding: 1px 5px; }
.docs pre { background: #030d0f; color: #e6f3f1; padding: 14px 16px; overflow-x: auto; font-size: 14px; }
.docs pre code { background: none; }
.dt { width: 100%; border-collapse: collapse; font-size: 15px; }
.dt th, .dt td { text-align: left; padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line2); vertical-align: top; }
.dt thead th { font: 600 12px var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--mute); border-bottom: 2px solid var(--ink); }
.docs dt { font-weight: 800; color: var(--ink); margin-top: 12px; } .docs dd { margin: 2px 0 0; }
.ev { list-style: none; padding: 0; } .ev li { display: flex; gap: 14px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--line); } .ev svg { flex: none; color: var(--ink); transform: translateY(2px); }
@media (max-width: 860px) { .docs-grid { grid-template-columns: 1fr; gap: 12px; } .toc { position: static; flex-direction: row; flex-wrap: wrap; gap: 0 14px; } .toc .kicker { width: 100%; } .toc a { border: 0; } .docs { padding: 24px 0 48px; } .dt { font-size: 14px; } }
</style>
