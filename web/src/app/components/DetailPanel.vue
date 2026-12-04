<script setup>
import { computed } from 'vue';
import { ix, model, evOf, fmt } from '../store.js';
import { ui, select, closePanel, openSource } from '../ui.js';
import { go } from '../route.js';
import CodePane from './CodePane.vue';
const s = computed(() => ui.sel);
const sym = computed(() => (s.value?.type === 'symbol' ? ix.value.symById.get(s.value.id) : null));
const file = computed(() => (s.value?.type === 'file' ? ix.value.fileBy.get(s.value.id) : null));
const comp = computed(() => (s.value?.type === 'component' ? ix.value.compByKey.get(s.value.id) : null));
const ep = computed(() => (s.value?.type === 'endpoint' ? ix.value.endpointBy.get(s.value.id) : null));
const callers = computed(() => (sym.value ? (ix.value.callsIn.get(sym.value.id) || []) : []));
const callees = computed(() => (sym.value ? (ix.value.callsOut.get(sym.value.id) || []) : []));
const impOut = computed(() => (file.value ? (ix.value.impOut.get(file.value.path) || []) : []));
const impIn = computed(() => (file.value ? (ix.value.impIn.get(file.value.path) || []) : []));
const syms = computed(() => (file.value ? (ix.value.symsOf.get(file.value.path) || []) : []));
const ext = computed(() => (s.value?.type === 'ext' ? model.value.externals.find((x) => x.id === s.value.id) : null));
const db = computed(() => (s.value?.type === 'db' ? model.value.databases.find((x) => x.id === s.value.id) : null));
const host = computed(() => (s.value?.type === 'host' ? model.value.services.find((x) => x.id === s.value.id) : null));
const env = computed(() => (s.value?.type === 'env' ? model.value.env.find((x) => x.id === s.value.id) : null));
const nm = (id) => { const x = ix.value.symById.get(id); return x ? x.name : id; };
const files = computed(() => (comp.value ? model.value.files.filter((f) => f.component === comp.value.key).sort((a, b) => b.lines - a.lines).slice(0, 12) : []));
const title = computed(() => sym.value?.name || file.value?.path || comp.value?.name || (ep.value && `${ep.value.method} ${ep.value.path}`) || ext.value?.name || db.value?.kind || host.value?.host || env.value?.name || '');
const kind = computed(() => sym.value?.kind || (file.value && 'file') || (comp.value && 'component') || (ep.value && 'route') || (ext.value && 'package') || (db.value && 'database (inferred)') || (host.value && 'external host (inferred)') || (env.value && 'env var') || '');
const evidence = computed(() => ext.value ? [] : (db.value?.evidence || host.value?.uses || env.value?.uses || []));
</script>
<template>
  <aside v-if="s" class="panel" role="complementary" aria-label="Details">
    <header>
      <div><span class="badge">{{ kind }}</span><h2 class="mono">{{ title }}</h2></div>
      <button class="x" @click="closePanel" aria-label="Close details">×</button>
    </header>
    <div class="pbody">
      <template v-if="sym">
        <p class="meta mono">{{ sym.file }}:{{ sym.line }}–{{ sym.endLine }}<button class="lnk" @click="openSource(sym.file, sym.line)">open in source</button></p>
        <p v-if="sym.params" class="sig mono">{{ sym.name }}{{ sym.params }}</p>
        <p class="meta">complexity <b>{{ sym.cx || '–' }}</b> · {{ sym.exported ? 'exported' : 'internal' }}<span v-if="sym.owner"> · member of <b>{{ sym.owner }}</b></span></p>
        <h3>Called by <small>{{ callers.length }}</small></h3>
        <ul class="rel"><li v-for="e in callers.slice(0, 12)" :key="e.s"><button @click="select('symbol', e.s)">{{ nm(e.s) }}</button><em :title="'evidence: ' + evOf(e).label">{{ evOf(e).label }}</em></li><li v-if="!callers.length" class="muted">no static callers found (not proof it is unused)</li></ul>
        <h3>Calls <small>{{ callees.length }}</small></h3>
        <ul class="rel"><li v-for="e in callees.slice(0, 12)" :key="e.t"><button @click="select('symbol', e.t)">{{ nm(e.t) }}</button><em>{{ evOf(e).label }}</em></li><li v-if="!callees.length" class="muted">no resolved callees</li></ul>
        <button class="lnk" @click="go('calls', { fn: sym.id })">Trace in call graph</button>
        <CodePane :path="sym.file" :hl="[sym.line, sym.endLine]" :max="160" />
      </template>
      <template v-else-if="file">
        <p class="meta mono">{{ file.lang }} · {{ fmt(file.lines) }} lines · {{ file.component }}<button class="lnk" @click="openSource(file.path)">open in source</button></p>
        <h3>Imports <small>{{ impOut.length }}</small></h3>
        <ul class="rel"><li v-for="e in impOut.slice(0, 10)" :key="e.t"><button @click="select('file', e.t.slice(2))">{{ e.t.slice(2) }}</button><em>{{ evOf(e).label }}</em></li></ul>
        <h3>Imported by <small>{{ impIn.length }}</small></h3>
        <ul class="rel"><li v-for="e in impIn.slice(0, 10)" :key="e.s"><button @click="select('file', e.s.slice(2))">{{ e.s.slice(2) }}</button></li></ul>
        <h3>Symbols <small>{{ syms.length }}</small></h3>
        <ul class="rel"><li v-for="x in syms.slice(0, 24)" :key="x.id"><button @click="select('symbol', x.id)">{{ x.name }}</button><em>{{ x.kind }}</em></li></ul>
        <CodePane :path="file.path" :hl="s.line ? [s.line, s.line] : null" :max="120" />
      </template>
      <template v-else-if="comp">
        <p class="meta">{{ comp.files }} files · {{ fmt(comp.lines) }} lines · {{ comp.symbols }} symbols</p>
        <h3>Largest files</h3><ul class="rel"><li v-for="f in files" :key="f.path"><button @click="select('file', f.path)">{{ f.path }}</button><em>{{ f.lines }}</em></li></ul>
      </template>
      <template v-else-if="ep">
        <p class="meta mono">{{ ep.file }}:{{ ep.line }}<button class="lnk" @click="openSource(ep.file, ep.line)">open in source</button></p>
        <p class="meta">Handler <button v-if="ep.handlerId" class="lnk" @click="select('symbol', ep.handlerId)">{{ ep.handler }}</button><span v-else>{{ ep.handler || 'inline' }}</span> · {{ ep.framework }}</p>
        <p class="meta">{{ ep.basis }}</p>
        <button class="lnk" @click="go('api', { e: ep.id })">Show execution flow</button>
        <CodePane :path="ep.file" :hl="[ep.line, ep.line + 6]" :max="80" />
      </template>
      <template v-else-if="ext">
        <p class="meta">{{ ext.eco }} · imported by {{ ext.users }} file(s) · {{ ext.declared ? 'declared ' + ext.declared.version + (ext.declared.dev ? ' (dev)' : '') + ' in ' + ext.declared.manifest : 'not declared in a manifest found here' }}</p>
      </template>
      <template v-else>
        <p v-if="db" class="meta">{{ db.basis }}</p>
        <ul class="rel"><li v-for="(u, i) in evidence" :key="i"><button @click="openSource(u.file, u.line)">{{ u.file }}:{{ u.line }}</button><em v-if="u.via">{{ u.via }}</em></li></ul>
      </template>
    </div>
  </aside>
</template>
