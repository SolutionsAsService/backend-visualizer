<script setup>
import { computed } from 'vue';
import { model, ix, fmt, LANG_COLOR } from '../store.js';
import { go } from '../route.js';
import { select } from '../ui.js';
const st = computed(() => model.value.stats); const d = computed(() => model.value.diagnostics);
const tiles = computed(() => [
  ['Files', fmt(st.value.files), 'var(--c-module)'], ['Lines', fmt(st.value.lines), 'var(--c-module)'], ['Components', st.value.components, 'var(--c-component)'],
  ['Functions', fmt(st.value.functions), 'var(--c-function)'], ['Types', fmt(st.value.classes), 'var(--c-function)'], ['Routes', st.value.endpoints, 'var(--c-endpoint)'],
  ['Databases', st.value.databases, 'var(--c-database)'], ['Env vars', model.value.env.length, 'var(--c-database)'], ['Packages', st.value.importedPackages, 'var(--c-package)'], ['Ext. hosts', st.value.externalServices, 'var(--c-external)'],
]);
const langTotal = computed(() => st.value.languages.reduce((a, l) => a + l.lines, 0) || 1);
</script>
<template>
  <h2>{{ model.name }}</h2>
  <p class="sub">{{ model.meta.description || 'Overview computed from the analysis. Every number here is derived from the parsed source.' }}</p>
  <div class="grid"><div v-for="t in tiles" :key="t[0]" class="stat" :style="{ '--c': t[2] }"><b>{{ t[1] }}</b><span>{{ t[0] }}</span></div></div>

  <h3>Languages</h3>
  <div class="bar" role="img" :aria-label="'Language share by lines: ' + st.languages.map((l) => l.name + ' ' + Math.round(l.lines / langTotal * 100) + '%').join(', ')"><i v-for="l in st.languages" :key="l.name" :style="{ width: (l.lines / langTotal * 100) + '%', background: LANG_COLOR[l.name] || '#888' }"></i></div>
  <table class="t"><thead><tr><th>Language</th><th class="num">Files</th><th class="num">Lines</th><th>Parsed</th></tr></thead>
    <tbody><tr v-for="l in st.languages" :key="l.name"><td><i class="sw" :style="{ background: LANG_COLOR[l.name] || '#888' }"></i> {{ l.name }}</td><td class="num">{{ fmt(l.files) }}</td><td class="num">{{ fmt(l.lines) }}</td><td>{{ l.parsed ? 'yes (Tree-sitter)' : 'no grammar: counted only' }}</td></tr></tbody></table>

  <h3>Components</h3>
  <table class="t"><thead><tr><th>Name</th><th class="num">Files</th><th class="num">Lines</th><th class="num">Symbols</th></tr></thead>
    <tbody><tr v-for="c in model.components" :key="c.id" class="row" @click="select('component', c.key)"><td>{{ c.name }}</td><td class="num">{{ c.files }}</td><td class="num">{{ fmt(c.lines) }}</td><td class="num">{{ fmt(c.symbols) }}</td></tr></tbody></table>

  <h3>Entry points <small class="muted">heuristic</small></h3>
  <ul class="rel" style="max-width:720px"><li v-for="(e, i) in model.entries.slice(0, 10)" :key="i"><button @click="e.symbol ? select('symbol', e.symbol) : select('file', e.file)">{{ e.file }}{{ e.line ? ':' + e.line : '' }}</button><em>{{ e.basis }}</em></li><li v-if="!model.entries.length" class="muted">none recognised</li></ul>

  <h3>Reading the analysis</h3>
  <p class="sub" style="max-width:80ch">{{ Math.round(d.confidence.imports * 100) }}% of imports resolved to a file or a package; {{ Math.round(d.confidence.callsRatio * 100) }}% of call sites resolved to a symbol in this repository (the rest are library, dynamic, or unresolved calls). Analysed {{ new Date(st.analyzedAt).toLocaleString() }} in {{ st.ms }} ms.
  <span v-if="Object.keys(model.unparsed).length"> No grammar for: {{ Object.keys(model.unparsed).join(', ') }}.</span><span v-if="model.skipped.length"> {{ model.skipped.length }} files skipped (too large or binary).</span></p>
  <p><button class="tbtn on" @click="go('architecture')">Open the architecture map</button> <button class="tbtn" @click="go('diagnostics')">Diagnostics</button></p>
</template>
<style>.sw{display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:-1px}</style>
