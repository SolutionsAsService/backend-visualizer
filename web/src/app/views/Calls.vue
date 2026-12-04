<script setup>
import { ref, computed, watch } from 'vue';
import { model, ix, evOf } from '../store.js';
import { route } from '../route.js';
import { select } from '../ui.js';
const q = ref(''); const dir = ref('out'); const depth = ref(3); const root = ref(null); const open = ref(new Set());
const fns = computed(() => model.value.symbols.filter((s) => s.kind === 'function' || s.kind === 'method'));
const found = computed(() => { const s = q.value.trim().toLowerCase(); if (!s) { return [...fns.value].map((f) => [f, (ix.value.callsIn.get(f.id) || []).length + (ix.value.callsOut.get(f.id) || []).length]).sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]); } return fns.value.filter((f) => f.name.toLowerCase().includes(s)).slice(0, 60); });
watch(() => route.q.get('fn'), (v) => { if (v) { root.value = ix.value.symById.get(v) || null; open.value = new Set(); } }, { immediate: true });
function children(id, d) {
  const edges = (dir.value === 'out' ? ix.value.callsOut : ix.value.callsIn).get(id) || [];
  return edges.map((e) => ({ id: dir.value === 'out' ? e.t : e.s, e })).filter((x) => ix.value.symById.has(x.id));
}
// flatten the tree to rows with depth, guarding cycles; recursion is shown, not followed
const rows = computed(() => {
  if (!root.value) return []; const out = []; const seen = new Set([root.value.id]);
  function walk(id, d, path) { for (const c of children(id, d)) { const rec = path.has(c.id); out.push({ ...c, d, rec, sym: ix.value.symById.get(c.id), key: path.size + ':' + id + '>' + c.id }); if (!rec && d < depth.value) walk(c.id, d + 1, new Set([...path, c.id])); } }
  walk(root.value.id, 1, seen); return out;
});
const stats = computed(() => model.value.diagnostics.confidence.calls);
</script>
<template>
  <h2>Call graph</h2>
  <p class="sub">Trace a function forward (what it calls) or backward (what calls it). Edges are resolved statically through imports; calls into libraries, or through dynamic dispatch, are not drawn. {{ stats.resolved + stats.inferred }} of {{ stats.total }} call sites in this repository resolved to a symbol.</p>
  <div style="display:grid;grid-template-columns:minmax(220px,340px) minmax(0,1fr);gap:20px" class="callgrid">
    <div>
      <label class="sr" for="fq" style="position:absolute;left:-9999px">Find a function</label>
      <input id="fq" v-model="q" class="search" style="width:100%" type="search" placeholder="Find a function or method">
      <ul class="rel" style="margin-top:8px"><li v-for="f in found" :key="f.id"><button @click="root = f; open = new Set()" :style="root && root.id === f.id ? 'color:var(--c-function)' : ''">{{ f.name }}</button><em>{{ f.file.split('/').pop() }}</em></li></ul>
    </div>
    <div>
      <div v-if="!root" class="empty">Pick a function to trace. The list starts with the most connected ones.</div>
      <template v-else>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <button class="tbtn" :class="{ on: dir === 'out' }" @click="dir = 'out'">Calls ↓</button>
          <button class="tbtn" :class="{ on: dir === 'in' }" @click="dir = 'in'">Called by ↑</button>
          <label class="mono" style="font-size:12px">depth {{ depth }} <input type="range" min="1" max="5" v-model.number="depth" style="accent-color:var(--c-function)"></label>
        </div>
        <p class="mono" style="margin:0 0 8px"><b style="color:var(--c-function)">{{ root.name }}</b><span class="muted">{{ root.params }}</span> <button class="lnk" @click="select('symbol', root.id)">details and code</button></p>
        <p class="muted mono" style="font-size:12px;margin:0 0 10px">{{ root.file }}:{{ root.line }}</p>
        <div class="tree">
          <p v-if="!rows.length" class="empty">{{ dir === 'out' ? 'No resolved callees. It may only call libraries or dynamic targets.' : 'No static callers found. That is not proof the function is unused: it may be called dynamically or from outside this repository.' }}</p>
          <ul><li v-for="r in rows" :key="r.key" :style="{ paddingLeft: (r.d - 1) * 22 + 'px' }">
            <div class="nd"><span class="muted mono" aria-hidden="true">{{ '└' }}</span>
              <button class="n" @click="select('symbol', r.id)">{{ r.sym.name }}</button>
              <span class="muted mono" style="font-size:12px">{{ r.sym.file.split('/').pop() }}:{{ r.sym.line }}</span>
              <span class="badge">{{ evOf(r.e).label }}</span><span v-if="r.rec" class="badge" style="color:var(--c-signal);border-color:var(--c-signal)">recursive / cycle</span>
              <button v-if="!r.rec" class="lnk" style="margin:0" @click="root = r.sym">trace from here</button></div></li></ul>
        </div>
      </template>
    </div>
  </div>
</template>
<style>@media (max-width: 860px) { .callgrid { grid-template-columns: 1fr !important; } }</style>
