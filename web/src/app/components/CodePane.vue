<script setup>
import { ref, watch, computed, nextTick } from 'vue';
import { getSource } from '../store.js';
import { highlightLines } from './hl.js';
const props = defineProps({ path: String, hl: { type: Array, default: null }, max: { type: Number, default: 500 } });
const lines = ref([]); const state = ref('loading'); const from = ref(1); const body = ref(null); const total = ref(0);
async function load() {
  state.value = 'loading'; const t = await getSource(props.path);
  if (t == null) { state.value = 'missing'; lines.value = []; return; }
  const all = highlightLines(t, props.path); total.value = all.length; lines.value = all; state.value = 'ok';
  const target = props.hl ? props.hl[0] : 1; from.value = Math.max(1, target - 12);
  await nextTick(); const el = body.value && body.value.querySelector('.hit'); if (el) el.scrollIntoView({ block: 'center' });
}
watch(() => [props.path, props.hl && props.hl[0]], load, { immediate: true });
const shown = computed(() => lines.value.slice(from.value - 1, from.value - 1 + props.max));
const inHl = (n) => props.hl && n >= props.hl[0] && n <= (props.hl[1] ?? props.hl[0]);
</script>
<template>
  <div class="code" ref="body" role="region" :aria-label="`Source of ${path}`" tabindex="0">
    <p v-if="state === 'loading'" class="muted">Loading…</p>
    <p v-else-if="state === 'missing'" class="muted">Source text is not available for this file (too large, binary, or outside the analysed set).</p>
    <template v-else>
      <button v-if="from > 1" class="more" @click="from = Math.max(1, from - props.max)">Show earlier lines (1–{{ from - 1 }})</button>
      <div v-for="(l, i) in shown" :key="from + i" class="ln" :class="{ hit: inHl(from + i) }"><span class="no">{{ from + i }}</span><span class="tx" v-html="l"></span></div>
      <button v-if="from + props.max <= total" class="more" @click="from += props.max">Show later lines ({{ from + props.max }}–{{ total }})</button>
    </template>
  </div>
</template>
