<script setup>
// Trace: how the program runs. Pick an entry (a route, a main function, a busy function) and follow it, in call order,
// through every function it reaches. Each step shows where it lives, how sure the link is, and what data or config its file touches.
import { ref, computed, watch } from 'vue';
import { model, ix, evOf, fmt } from '../store.js';
import { route, go } from '../route.js';
import { select, openSource } from '../ui.js';
import CodePane from '../components/CodePane.vue';

const depth = ref(4); const q = ref(''); const root = ref(null); const step = ref(0);
const fileOf = computed(() => new Map(model.value.files.map((f) => [f.path, f])));
const entries = computed(() => {
  const out = []; const seen = new Set();
  for (const e of model.value.endpoints) if (e.handlerId && ix.value.symById.has(e.handlerId) && !fileOf.value.get(e.file)?.test) { out.push({ id: e.handlerId, kind: 'route', label: `${e.method} ${e.path}`, where: `${e.file}:${e.line}` }); seen.add(e.handlerId); }
  for (const e of model.value.entries) if (e.symbol && !seen.has(e.symbol) && ix.value.symById.has(e.symbol)) { out.push({ id: e.symbol, kind: 'entry', label: ix.value.symById.get(e.symbol).name, where: `${e.file}:${e.line || ''}` }); seen.add(e.symbol); }
  const fan = model.value.symbols.filter((s) => !seen.has(s.id) && (ix.value.callsOut.get(s.id) || []).length >= 3 && !fileOf.value.get(s.file)?.test).sort((a, b) => (ix.value.callsOut.get(b.id) || []).length - (ix.value.callsOut.get(a.id) || []).length).slice(0, 25);
  for (const s of fan) out.push({ id: s.id, kind: 'hub', label: s.name, where: `${s.file}:${s.line}` });
  return out;
});
const shown = computed(() => { const s = q.value.trim().toLowerCase(); return (s ? entries.value.filter((e) => e.label.toLowerCase().includes(s) || e.where.toLowerCase().includes(s)) : entries.value).slice(0, 80); });
watch(() => route.q.get('fn'), (v) => { if (v) root.value = ix.value.symById.get(v) || null; }, { immediate: true });
// open on the entry with the widest two-hop reach, so the first thing seen is a real path, not a one-line stub
const reach = (id) => { const o = ix.value.callsOut.get(id) || []; return new Set([...o.map((x) => x.t), ...o.flatMap((x) => (ix.value.callsOut.get(x.t) || []).map((y) => y.t))]).size; };
watch(entries, (e) => { if (!root.value && e.length) { const pool = e.some((x) => x.kind === 'route') ? e.filter((x) => x.kind === 'route') : e; root.value = ix.value.symById.get([...pool].sort((a, b) => reach(b.id) - reach(a.id))[0].id); } }, { immediate: true });
watch(root, () => { step.value = 0; });

// depth-first, in source order of the call sites; a function seen before is shown once and not expanded again
const rows = computed(() => {
  if (!root.value) return []; const out = []; const seen = new Set([root.value.id]); const MAX = 160;
  out.push({ n: 0, d: 0, sym: root.value, e: null, rep: false });
  function walk(id, d, path) {
    if (d > depth.value) return;
    const edges = [...(ix.value.callsOut.get(id) || [])].sort((a, b) => (a.line || 0) - (b.line || 0));
    for (const e of edges) {
      if (out.length >= MAX) return; const sym = ix.value.symById.get(e.t); if (!sym || e.t === id) continue;
      const loop = path.has(e.t); const rep = loop || seen.has(e.t);
      out.push({ n: out.length, d, sym, e, rep, loop }); if (rep) continue; seen.add(e.t); walk(e.t, d + 1, new Set([...path, e.t]));
    }
  }
  walk(root.value.id, 1, new Set([root.value.id])); return out;
});
const cur = computed(() => rows.value[step.value] || rows.value[0]);
const files = computed(() => [...new Set(rows.value.map((r) => r.sym.file))]);
const touches = (file) => { const dbs = (ix.value.touch.get(file) || []).map((e) => ix.value.touch && model.value.databases.find((d) => d.id === e.t)?.kind).filter(Boolean); const env = (ix.value.envOf.get(file) || []).map((e) => e.t.replace(/^v:/, '')); return { dbs: [...new Set(dbs)], env: [...new Set(env)] }; };
const vitals = computed(() => { const all = files.value.map(touches); return { steps: rows.value.length, depth: Math.max(0, ...rows.value.map((r) => r.d)), files: files.value.length, dbs: [...new Set(all.flatMap((t) => t.dbs))], env: [...new Set(all.flatMap((t) => t.env))], guess: rows.value.filter((r) => r.e && r.e.c !== 'static').length }; });
const trunc = computed(() => rows.value.length >= 160);
function key(e, i) { if (e.key === 'ArrowDown') { step.value = Math.min(rows.value.length - 1, i + 1); e.preventDefault(); } else if (e.key === 'ArrowUp') { step.value = Math.max(0, i - 1); e.preventDefault(); } }
</script>
<template>
  <h2>Trace</h2>
  <p class="sub">How the program runs: choose an entry and follow it, in call order, through every function it reaches. Links are resolved statically through imports; calls into libraries or through dynamic dispatch are not followed.</p>
  <div class="tracegrid">
    <aside class="entries">
      <label class="sr" for="eq" style="position:absolute;left:-9999px">Find an entry</label>
      <input id="eq" v-model="q" class="search" type="search" placeholder="Find an entry" style="width:100%">
      <ul class="rel" style="margin-top:8px"><li v-for="e in shown" :key="e.id"><button @click="root = ix.symById.get(e.id)" :class="{ cur: root && root.id === e.id }"><span class="kind" :data-k="e.kind">{{ e.kind }}</span> {{ e.label }}</button><em>{{ e.where.split('/').pop() }}</em></li></ul>
      <p v-if="!entries.length" class="empty">No entries found. This repository has no detected routes, main functions or functions with three or more resolved callees.</p>
    </aside>
    <section v-if="root" class="run">
      <div class="vitals" role="group" aria-label="Trace vitals">
        <div><b>{{ vitals.steps }}</b><span>steps</span></div><div><b>{{ vitals.depth }}</b><span>deep</span></div><div><b>{{ vitals.files }}</b><span>files</span></div>
        <div><b>{{ vitals.dbs.length }}</b><span>data stores</span></div><div><b>{{ vitals.env.length }}</b><span>env vars</span></div><div><b>{{ vitals.guess }}</b><span>not static</span></div>
        <label class="mono" style="font-size:12px;margin-left:auto">depth {{ depth }} <input type="range" min="1" max="7" v-model.number="depth" style="accent-color:var(--c-function)"></label>
      </div>
      <p class="mono muted" style="font-size:12px;margin:8px 0">{{ root.file }}:{{ root.line }}<span v-if="vitals.dbs.length"> · touches {{ vitals.dbs.join(', ') }} (inferred)</span><span v-if="vitals.env.length"> · reads {{ vitals.env.slice(0, 4).join(', ') }}{{ vitals.env.length > 4 ? '…' : '' }}</span></p>
      <div class="steps" role="listbox" aria-label="Call steps, in order">
        <div v-for="(r, i) in rows" :key="i" class="step" :class="{ sel: i === step, rep: r.rep }" role="option" :aria-selected="i === step" tabindex="0" @click="step = i" @keydown="key($event, i)">
          <span class="no mono">{{ String(i).padStart(2, '0') }}</span>
          <span class="rail" :style="{ width: r.d * 18 + 'px' }" aria-hidden="true"></span>
          <span class="nm"><b>{{ r.sym.name }}</b><span class="muted mono">{{ r.sym.params }}</span></span>
          <span class="muted mono wh">{{ r.sym.file.split('/').pop() }}:{{ r.sym.line }}</span>
          <span class="badges"><span v-if="r.e" class="badge">{{ r.e.c === 'static' ? 'static' : r.e.c === 'ambiguous' ? 'ambiguous' : 'guess' }}</span>
          <span v-if="r.loop" class="badge" style="color:var(--c-signal);border-color:var(--c-signal)">recursion</span><span v-else-if="r.rep" class="badge">seen</span>
          <span v-for="d in touches(r.sym.file).dbs.slice(0, 1)" :key="d" class="badge" style="color:var(--c-database);border-color:var(--c-database)">{{ d }}</span></span>
        </div>
      </div>
      <p v-if="trunc" class="muted mono" style="font-size:12px">Stopped at 160 steps. Lower the depth to see the whole path.</p>
    </section>
    <section v-if="root && cur" class="specimen">
      <p class="mono" style="margin:0"><b style="color:var(--c-function)">{{ cur.sym.name }}</b><span class="muted">{{ cur.sym.params }}</span></p>
      <p class="muted mono" style="font-size:12px;margin:2px 0 8px">{{ cur.sym.file }}:{{ cur.sym.line }}–{{ cur.sym.endLine }} · complexity {{ cur.sym.cx }}<template v-if="cur.e"> · called at line {{ cur.e.line }}</template></p>
      <CodePane :key="cur.sym.id" :path="cur.sym.file" :hl="[cur.sym.line, cur.sym.endLine]" :max="40" />
      <p style="margin-top:10px"><button class="lnk" @click="select('symbol', cur.sym.id)">details</button> <button class="lnk" @click="openSource(cur.sym.file, cur.sym.line)">open in source</button> <button class="lnk" @click="root = cur.sym">trace from here</button></p>
    </section>
  </div>
</template>
<style>
.tracegrid { display: grid; grid-template-columns: minmax(200px, 270px) minmax(0, 1.25fr) minmax(0, 1fr); gap: 18px; align-items: start; }
.entries .rel li { display: flex; flex-direction: column; align-items: flex-start; gap: 0; } .entries .rel li em { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.entries .rel button { min-height: 44px; display: inline-flex; align-items: center; gap: 4px; text-align: left; }
.entries .rel button.cur { color: var(--c-function); }
.entries .kind { font: 700 10px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; color: var(--bg); background: var(--c-package); padding: 1px 5px; margin-right: 4px; }
.entries .kind[data-k="route"] { background: var(--c-endpoint); } .entries .kind[data-k="entry"] { background: var(--c-module); } .entries .kind[data-k="hub"] { background: var(--c-function); }
.vitals { display: flex; flex-wrap: wrap; gap: 8px; align-items: stretch; }
.vitals > div { border: 1px solid var(--line2); border-top: 2px solid var(--c-module); background: var(--bg2); padding: 6px 12px; min-width: 70px; position: relative; }
.vitals b { display: block; font: 700 24px/1.1 var(--font-mono); color: var(--c-module); font-variant-numeric: tabular-nums; }
.vitals span { font: 600 10px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--mute); }
.steps { border: 1px solid var(--line2); background: var(--bg); max-height: 64vh; overflow: auto; }
.step { display: grid; grid-template-columns: 34px auto minmax(0, 1fr) auto auto; align-items: center; column-gap: 8px; min-height: 36px; padding: 0 10px 0 0; border-bottom: 1px solid var(--line); cursor: pointer; }
.step .nm { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.step .nm .mono { font-size: 12px; } .step .badges { display: flex; gap: 4px; justify-content: flex-end; }
.step:hover { background: var(--bg2); } .step.sel { background: var(--bg3); box-shadow: inset 3px 0 0 var(--c-signal); } .step.rep { opacity: .6; }
.step .no { text-align: right; color: var(--mute); font-size: 12px; }
.step .rail { height: 36px; background: repeating-linear-gradient(90deg, var(--line2) 0 1px, transparent 1px 18px); }
.step .nm b { font: 600 14px var(--font-mono); margin-right: 4px; } .step .wh { font-size: 12px; white-space: nowrap; }
.specimen { position: sticky; top: 8px; }
@media (max-width: 1100px) { .tracegrid { grid-template-columns: minmax(0, 1fr); } .specimen { position: static; } .entries ul { max-height: 220px; overflow: auto; } }
</style>
