<script setup>
import { ref, computed, watch } from 'vue';
import { model, ix, evOf } from '../store.js';
import { route } from '../route.js';
import { select, openSource } from '../ui.js';
const q = ref(''); const cur = ref(null);
const M = { GET: 'var(--c-module)', POST: 'var(--c-function)', PUT: 'var(--c-component)', DELETE: 'var(--c-endpoint)', PATCH: 'var(--c-external)' };
const list = computed(() => { const s = q.value.toLowerCase(); return model.value.endpoints.filter((e) => !s || (e.path + e.method + (e.handler || '') + e.file).toLowerCase().includes(s)); });
watch(() => route.q.get('e'), (v) => { if (v) cur.value = ix.value.endpointBy.get(v) || null; }, { immediate: true });
const flow = computed(() => {
  const e = cur.value; if (!e) return []; const I = ix.value; const steps = [];
  steps.push({ what: 'Route', title: `${e.method} ${e.path}`, sub: `${e.file}:${e.line}`, ev: 'syntax pattern: ' + e.framework, color: 'var(--c-endpoint)', act: () => openSource(e.file, e.line), shape: 'tri' });
  if (!e.handlerId) { steps.push({ what: 'Handler', title: e.handler || 'inline handler', sub: 'not resolved to a symbol', ev: 'unresolved', color: 'var(--c-package)', shape: 'sq' }); return steps; }
  const h = I.symById.get(e.handlerId); steps.push({ what: 'Handler', title: h.name + h.params, sub: `${h.file}:${h.line}`, ev: 'static', color: 'var(--c-function)', act: () => select('symbol', h.id), shape: 'sq' });
  // forward trace, breadth first, three hops
  const seen = new Set([h.id]); let frontier = [h.id]; const files = new Set([h.file]);
  for (let d = 1; d <= 3 && frontier.length; d++) {
    const next = []; const here = [];
    for (const id of frontier) for (const ed of I.callsOut.get(id) || []) { if (seen.has(ed.t)) continue; seen.add(ed.t); const s = I.symById.get(ed.t); if (!s) continue; next.push(ed.t); files.add(s.file); here.push({ s, ed }); }
    if (here.length) steps.push({ what: `Calls, hop ${d}`, list: here.slice(0, 8).map((x) => ({ id: x.s.id, name: x.s.name, sub: x.s.file + ':' + x.s.line, ev: evOf(x.ed).label })), more: here.length - 8, color: 'var(--c-function)', shape: 'dot' });
    frontier = next;
  }
  const dbs = new Set(), hosts = new Set(), envs = new Set();
  for (const f of files) { for (const t of I.touch.get(f) || []) { if (t.t.startsWith('d:')) dbs.add(t.t); if (t.t.startsWith('h:')) hosts.add(t.t); } for (const v of I.envOf.get(f) || []) envs.add(v.t.slice(2)); }
  if (dbs.size) steps.push({ what: 'Data libraries in the files touched', list: [...dbs].map((d) => ({ id: d, name: d.slice(2), sub: 'client library imported by a file on this path (inferred, not proof of a query)', ev: 'inferred', kind: 'db' })), color: 'var(--c-database)', shape: 'dm' });
  if (hosts.size) steps.push({ what: 'External hosts named in those files', list: [...hosts].map((d) => ({ id: d, name: d.slice(2), sub: 'URL literal in source (inferred)', ev: 'inferred', kind: 'host' })), color: 'var(--c-external)', shape: 'dm' });
  if (envs.size) steps.push({ what: 'Config read by those files', list: [...envs].slice(0, 8).map((v) => ({ id: 'v:' + v, name: v, sub: 'environment variable name', ev: 'static', kind: 'env' })), color: 'var(--c-database)', shape: 'dm' });
  steps.push({ what: 'Scope', title: 'Static trace only', sub: 'Middleware, auth dependencies and runtime dispatch are not resolved here. Nothing on this page was observed running.', ev: '', color: 'var(--mute)', shape: 'sq' });
  return steps;
});
</script>
<template>
  <h2>API explorer</h2>
  <p class="sub">Routes are found from framework syntax patterns (inferred), not from a running server. Choose one to see the static path from route to handler to what it touches.</p>
  <div v-if="!model.endpoints.length" class="empty">No routes recognised. ATLAS looks for Express-style calls, Flask and FastAPI decorators, Go net/http, gin and chi, Rust actix and axum, and Spring annotations. A framework outside that list shows nothing here, which is not proof the code has no API.</div>
  <div v-else class="apigrid">
    <div>
      <input v-model="q" class="search" style="width:100%;margin-bottom:8px" type="search" placeholder="Filter routes" aria-label="Filter routes">
      <table class="t"><thead><tr><th>Method</th><th>Path</th><th>Handler</th></tr></thead>
        <tbody><tr v-for="e in list" :key="e.id" class="row" :class="{ sel: cur && cur.id === e.id }" tabindex="0" @click="cur = e" @keydown.enter="cur = e"><td><span class="methodchip" :style="{ '--m': M[e.method] }">{{ e.method }}</span></td><td class="mono" style="word-break:break-all">{{ e.path }}</td><td class="mono">{{ e.handler }}</td></tr></tbody></table>
    </div>
    <div>
      <div v-if="!cur" class="empty">Choose a route.</div>
      <ol v-else class="flow">
        <li v-for="(s, i) in flow" :key="i" :style="{ '--c': s.color }"><span class="dot" :class="{ sq: s.shape === 'sq', dm: s.shape === 'dm' }"></span>
          <div class="what">{{ s.what }}</div>
          <button v-if="s.title" class="stage" @click="s.act && s.act()"><b class="mono" style="word-break:break-all">{{ s.title }}</b><br><span class="muted mono" style="font-size:12px">{{ s.sub }}</span><span v-if="s.ev" class="badge" style="margin-left:8px">{{ s.ev }}</span></button>
          <ul v-if="s.list" class="rel" style="max-width:560px"><li v-for="x in s.list" :key="x.id"><button @click="select(x.kind || 'symbol', x.id)">{{ x.name }}</button><em>{{ x.ev }}</em></li><li v-if="s.more > 0" class="muted">+ {{ s.more }} more</li></ul>
        </li>
      </ol>
    </div>
  </div>
</template>
<style>.apigrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 24px; align-items: start; } .apigrid td.mono { min-width: 140px; }</style>
