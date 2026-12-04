<script setup>
import { computed } from 'vue';
import { model, fmt } from '../store.js';
import { select } from '../ui.js';
const d = computed(() => model.value.diagnostics); const sc = computed(() => d.value.score);
const pens = computed(() => Object.entries(sc.value.penalties));
const MAX = { cycles: 25, largeModules: 20, coupling: 20, complexity: 20, unresolved: 15 };
</script>
<template>
  <h2>Diagnostics</h2>
  <p class="sub">Candidates for review, never verdicts. A file with no static references may be loaded by a framework; a long function may be fine. Each list says what it measured.</p>
  <div style="display:flex;gap:28px;flex-wrap:wrap;align-items:flex-start">
    <div><div class="score">{{ sc.value }}<span class="muted" style="font-size:24px">/100</span></div><div class="mono muted" style="font-size:12px">architecture reading aid</div></div>
    <div style="flex:1;min-width:260px;max-width:520px"><div v-for="[k, v] in pens" :key="k" class="pen"><span>{{ k }}</span><div><i :style="{ width: (v / MAX[k] * 100) + '%' }"></i></div><span>−{{ v }}</span></div></div>
  </div>
  <p class="muted mono" style="font-size:12px;max-width:80ch">{{ sc.formula }}</p>

  <h3>Analysis confidence</h3>
  <p class="sub">{{ Math.round(d.confidence.imports * 100) }}% of {{ fmt(d.confidence.importsTotal) }} imports resolved. {{ fmt(d.confidence.calls.resolved) }} calls resolved statically, {{ fmt(d.confidence.calls.inferred) }} by repository-wide name only, {{ fmt(d.confidence.calls.unresolved) }} unresolved (library, dynamic, or out of scope). {{ d.confidence.calls.recursive }} recursive.</p>

  <h3>Import cycles <small class="muted">{{ d.cycles.length }}</small></h3>
  <p v-if="!d.cycles.length" class="empty">None found among statically resolved imports.</p>
  <div v-for="(c, i) in d.cycles.slice(0, 8)" :key="i" class="empty" style="margin-bottom:8px;border-color:var(--c-signal)">{{ c.length }} files: <button v-for="f in c.slice(0, 6)" :key="f" class="lnk" style="margin-right:10px" @click="select('file', f)">{{ f.split('/').pop() }}</button></div>

  <h3>Large modules <small class="muted">300+ lines, excluding CSS and HTML</small></h3>
  <table v-if="d.largeModules.length" class="t"><tbody><tr v-for="f in d.largeModules" :key="f.file" class="row" @click="select('file', f.file)"><td class="mono">{{ f.file }}</td><td class="num">{{ fmt(f.lines) }}</td></tr></tbody></table><p v-else class="empty">None.</p>

  <h3>Complex functions <small class="muted">decision count over 15</small></h3>
  <table v-if="d.complexFunctions.length" class="t"><tbody><tr v-for="f in d.complexFunctions" :key="f.id" class="row" @click="select('symbol', f.id)"><td class="mono">{{ f.name }}</td><td class="mono muted">{{ f.file }}:{{ f.line }}</td><td class="num">{{ f.cx }}</td></tr></tbody></table><p v-else class="empty">None.</p>

  <h3>No static references <small class="muted">candidates, not dead code</small></h3>
  <ul class="rel" style="max-width:720px"><li v-for="f in d.orphans.slice(0, 20)" :key="f"><button @click="select('file', f)">{{ f }}</button></li><li v-if="!d.orphans.length" class="muted">none</li></ul>
  <p class="muted mono" style="font-size:12px">{{ d.orphans.length }} files neither import nor are imported statically (entry files and tests excluded). Frameworks, build tools and dynamic loading routinely do this.</p>

  <h3>Tests</h3>
  <p class="sub">{{ d.testFiles }} test files, linking to {{ d.testedModules }} modules by import. {{ d.untestedEndpoints }} route(s) live in files no test imports.</p>

  <h3>Declared dependencies with no import found <small class="muted">candidates</small></h3>
  <ul class="rel" style="max-width:720px"><li v-for="x in d.unusedDeclared.slice(0, 20)" :key="x.name"><span class="mono">{{ x.name }}</span><em>{{ x.manifest }}</em></li><li v-if="!d.unusedDeclared.length" class="muted">none</li></ul>

  <h3>Secret-shaped strings <small class="muted">{{ model.secrets.length }}</small></h3>
  <p v-if="!model.secrets.length" class="empty">None found in string literals. Values are never shown; this scan only looks at literals in parsed source.</p>
  <table v-else class="t"><tbody><tr v-for="(s, i) in model.secrets" :key="i" class="row" @click="select('file', s.file, { line: s.line })"><td>{{ s.kind }}</td><td class="mono">{{ s.file }}:{{ s.line }}</td><td class="mono muted">{{ s.preview }}</td></tr></tbody></table>
</template>
