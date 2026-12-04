<script setup>
import { ref, computed, watch } from 'vue';
import { model, ix, S, fmt } from '../store.js';
import { route, go } from '../route.js';
import { select } from '../ui.js';
import CodePane from '../components/CodePane.vue';
const q = ref(''); const cur = ref(null); const line = ref(null); const hist = ref([]);
watch(() => [route.q.get('f'), route.q.get('l')], ([f, l]) => { if (f) { cur.value = f; line.value = l ? +l : null; } }, { immediate: true });
watch(cur, async (p) => { hist.value = []; if (p && S.source === 'local') { try { hist.value = await fetch(`/api/history?id=${S.srcId}&path=${encodeURIComponent(p)}`).then((r) => r.json()); } catch { /* no git */ } } });
const paths = computed(() => model.value.files.map((f) => f.path).sort());
const list = computed(() => { const s = q.value.toLowerCase(); return s ? paths.value.filter((p) => p.toLowerCase().includes(s)).slice(0, 300) : paths.value.slice(0, 600); });
const syms = computed(() => (cur.value ? (ix.value.symsOf.get(cur.value) || []).filter((s) => s.kind !== 'impl') : []));
function pick(p, l) { cur.value = p; line.value = l || null; }
const matches = computed(() => { const s = q.value.toLowerCase(); if (s.length < 2) return []; return model.value.symbols.filter((x) => x.name.toLowerCase().includes(s)).slice(0, 12); });
</script>
<template>
  <div class="srcgrid">
    <div class="tree-side">
      <input v-model="q" class="search" type="search" placeholder="Search files and symbols" aria-label="Search files and symbols">
      <div v-if="matches.length" class="dir" style="padding:4px 8px">symbols</div>
      <button v-for="s in matches" :key="s.id" @click="pick(s.file, s.line)" :title="s.file">{{ s.name }} <span class="muted">{{ s.file.split('/').pop() }}:{{ s.line }}</span></button>
      <div v-if="matches.length" class="dir" style="padding:4px 8px">files</div>
      <button v-for="p in list" :key="p" :class="{ cur: cur === p }" @click="pick(p)" :title="p">{{ p }}</button>
    </div>
    <div class="srcmain">
      <div v-if="!cur" class="empty" style="margin:20px">Choose a file. Symbols and imports link back to the architecture.</div>
      <template v-else>
        <div class="tools"><b class="mono" style="font-size:13px;word-break:break-all">{{ cur }}</b><span style="flex:1"></span>
          <button class="tbtn" @click="select('file', cur)">Imports and details</button><button class="tbtn" @click="go('architecture')">Architecture</button></div>
        <div class="outline"><button v-for="s in syms.slice(0, 60)" :key="s.id" @click="line = s.line; select('symbol', s.id)">{{ s.name }}<span class="muted"> {{ s.line }}</span></button><span v-if="!syms.length" class="muted mono" style="font-size:12px">no symbols extracted</span></div>
        <div v-if="hist.length" class="outline" style="max-height:70px" aria-label="Recent commits for this file"><span class="mono muted" style="font-size:12px">git:</span><span v-for="h in hist.slice(0, 5)" :key="h.hash" class="mono" style="font-size:12px;padding:6px 8px;border:1px solid var(--line2)" :title="h.date">{{ h.hash }} {{ h.subject.slice(0, 48) }}</span></div>
        <CodePane :key="cur" class="big" :path="cur" :hl="line ? [line, line] : null" :max="900" />
      </template>
    </div>
  </div>
</template>
