<script setup>
import { computed, onMounted, watch } from 'vue';
import { S, model, boot, clear, openSample } from './store.js';
import { route, go } from './route.js';
import { ui, closePanel } from './ui.js';
import Start from './views/Start.vue';
import Overview from './views/Overview.vue';
import Architecture from './views/Architecture.vue';
import Calls from './views/Calls.vue';
import Anatomy from './views/Anatomy.vue';
import Trace from './views/Trace.vue';
import Api from './views/Api.vue';
import Data from './views/Data.vue';
import Dependencies from './views/Dependencies.vue';
import Source from './views/Source.vue';
import Diagnostics from './views/Diagnostics.vue';
import DetailPanel from './components/DetailPanel.vue';

const NAV = [['overview', 'Overview'], ['architecture', 'Architecture'], ['anatomy', 'Anatomy'], ['trace', 'Trace'], ['calls', 'Call graph'], ['api', 'API explorer'], ['data', 'Data and config'], ['dependencies', 'Dependencies'], ['source', 'Source'], ['diagnostics', 'Diagnostics']];
const VIEWS = { overview: Overview, architecture: Architecture, calls: Calls, anatomy: Anatomy, trace: Trace, api: Api, data: Data, dependencies: Dependencies, source: Source, diagnostics: Diagnostics };
const cur = computed(() => VIEWS[route.view] || Overview);
const flush = computed(() => ['architecture', 'anatomy', 'dependencies', 'source'].includes(route.view));
onMounted(async () => { await boot(); const s = route.q.get('s'); if (s && !model.value) openSample(s); });
watch(() => route.view, () => closePanel());
const badge = computed(() => ({ sample: 'sample', local: 'local host', browser: 'in this browser' }[S.source] || ''));
function onKey(e) { if (e.key === 'Escape') closePanel(); }
</script>

<template>
  <div class="shell" @keydown="onKey">
    <a class="skip" href="#wb-main">Skip to content</a>
    <div class="side">
      <a class="brand" href="/" aria-label="ATLAS site">
        <svg width="28" height="28" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="none" stroke="#e6f3f1" stroke-width="2"/><circle cx="9" cy="11" r="4" fill="#34c6e8"/><circle cx="21" cy="13" r="3" fill="#4ae38a"/><circle cx="14" cy="21" r="3.4" fill="#f1c232"/><path d="M9 11 21 13 14 21Z" fill="none" stroke="#ff3ec9" stroke-width="1.4"/></svg>
        <span>ATLAS</span>
      </a>
      <nav aria-label="Workbench views">
        <a v-for="n in NAV" :key="n[0]" :href="`#/${n[0]}${route.q.get('s') ? '?s=' + route.q.get('s') : ''}`" :aria-current="route.view === n[0] && model ? 'page' : null" v-show="model || n[0] === 'overview'" >{{ n[1] }}</a>
      </nav>
      <div class="foot-links"><a href="/download/">Download and host</a><a href="/docs/">Docs</a></div>
    </div>
    <div class="main">
      <header class="top">
        <h1>{{ model ? S.name : 'Workbench' }}</h1>
        <span v-if="model" class="badge" :class="S.source">{{ badge }}</span>
        <span v-if="model && model.meta.commit" class="mono muted" style="font-size:12px">@ {{ model.meta.commit }}</span>
        <span class="sp"></span>
        <button v-if="model" class="tbtn" @click="clear(); go('overview')">Open another</button>
      </header>
      <div class="workarea" :class="{ withpanel: ui.sel && model }" id="wb-main">
        <div class="view" :class="{ flush: flush && model }">
          <Start v-if="!model" />
          <component :is="cur" v-else />
        </div>
        <DetailPanel v-if="model" />
      </div>
    </div>
  </div>
</template>
