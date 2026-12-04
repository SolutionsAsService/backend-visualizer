<script setup>
import { ref, computed } from 'vue';
import { model, ix, fmt } from '../store.js';
import { select } from '../ui.js';
const tab = ref('packages'); const q = ref('');
const pk = computed(() => { const s = q.value.toLowerCase(); return model.value.externals.filter((x) => !s || x.name.toLowerCase().includes(s)).sort((a, b) => b.users - a.users).slice(0, 300); });
const d = computed(() => model.value.diagnostics);
const maxU = computed(() => Math.max(1, ...model.value.externals.map((x) => x.users)));
</script>
<template>
  <div class="tools" role="tablist"><button class="tbtn" role="tab" :aria-selected="tab === 'packages'" :class="{ on: tab === 'packages' }" @click="tab = 'packages'">Packages</button><button class="tbtn" role="tab" :aria-selected="tab === 'internal'" :class="{ on: tab === 'internal' }" @click="tab = 'internal'">Internal modules</button></div>
  <div style="overflow:auto;padding:20px;flex:1;min-height:0">
    <template v-if="tab === 'packages'">
      <h2>Packages</h2><p class="sub">Imported packages from source, matched against what the manifests declare. “Declared, no import found” is a candidate only: build tools, plugins and dynamic loading import nothing.</p>
      <input v-model="q" class="search" type="search" placeholder="Filter packages" aria-label="Filter packages" style="min-width:240px;margin-bottom:10px">
      <table class="t"><thead><tr><th>Package</th><th>Eco</th><th>Imported by</th><th>Declared</th></tr></thead><tbody>
        <tr v-for="x in pk" :key="x.id" class="row" @click="select('ext', x.id)"><td class="mono">{{ x.name }}</td><td class="muted mono">{{ x.eco }}</td>
          <td><span style="display:inline-block;height:10px;background:var(--c-package);vertical-align:middle" :style="{ width: Math.max(2, x.users / maxU * 120) + 'px' }"></span> <span class="mono">{{ x.users }}</span></td>
          <td class="mono muted">{{ x.declared ? x.declared.version + (x.declared.dev ? ' dev' : '') : 'not declared here' }}<span v-if="x.declared && !x.users && !x.declared.dev" class="badge" style="margin-left:8px">no import found</span></td></tr></tbody></table>
    </template>
    <template v-else>
      <h2>Internal modules</h2><p class="sub">The import graph between files. A cycle is any group of files that import each other; the architecture view draws them with a dashed ring.</p>
      <h3>Import cycles <small class="muted">{{ d.cycles.length }}</small></h3>
      <p v-if="!d.cycles.length" class="empty">No static import cycles found.</p>
      <div v-for="(c, i) in d.cycles.slice(0, 12)" :key="i" class="empty" style="margin-bottom:8px;border-color:var(--c-signal)"><b>{{ c.length }} files</b><ul class="rel"><li v-for="f in c.slice(0, 8)" :key="f"><button @click="select('file', f)">{{ f }}</button></li></ul></div>
      <h3>Most imported files (fan-in)</h3>
      <table class="t"><tbody><tr v-for="f in d.fanIn" :key="f.file" class="row" @click="select('file', f.file)"><td class="mono">{{ f.file }}</td><td class="num">{{ f.n }}</td></tr></tbody></table>
      <h3>Files importing the most (fan-out)</h3>
      <table class="t"><tbody><tr v-for="f in d.fanOut" :key="f.file" class="row" @click="select('file', f.file)"><td class="mono">{{ f.file }}</td><td class="num">{{ f.n }}</td></tr></tbody></table>
    </template>
  </div>
</template>
