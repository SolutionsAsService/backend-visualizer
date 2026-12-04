<script setup>
// Force-directed graph with pan/zoom/drag, search emphasis, neighbourhood isolation and keyboard access.
// Nodes: {id,label,r,kind,shape,color}. Links: {s,t,dash,color,w,dir}. Positions are layout only, never data.
import { ref, shallowRef, triggerRef, watch, onMounted, onBeforeUnmount, computed } from 'vue';
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force';
import { zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';

const props = defineProps({
  nodes: Array, links: Array, selectedId: String, match: { type: Object, default: null }, isolate: { type: Object, default: null },
  charge: { type: Number, default: -260 }, distance: { type: Number, default: 70 }, label: { type: String, default: 'Graph' },
});
const emit = defineEmits(['select', 'open']);
const svg = ref(null); const ns = shallowRef([]); const ls = shallowRef([]); const tf = ref({ k: 1, x: 0, y: 0 });
const hover = ref(null); let sim = null; let zb = null; let size = { w: 800, h: 520 }; let ro;

function build() {
  if (sim) sim.stop();
  const nodes = props.nodes.map((n, i) => ({ ...n, x: Math.cos(i * 2.399) * (20 + i * 3), y: Math.sin(i * 2.399) * (20 + i * 3) }));
  const by = new Map(nodes.map((n) => [n.id, n]));
  const links = props.links.filter((l) => by.has(l.s) && by.has(l.t)).map((l) => ({ ...l, source: l.s, target: l.t }));
  ns.value = nodes; ls.value = links;
  sim = forceSimulation(nodes).randomSource(() => 0.5)
    .force('link', forceLink(links).id((d) => d.id).distance(props.distance).strength(0.35))
    .force('charge', forceManyBody().strength(props.charge).distanceMax(600))
    .force('collide', forceCollide((d) => d.r + 6))
    .force('x', forceX(0).strength(0.04)).force('y', forceY(0).strength(0.05)).stop();
  for (let i = 0; i < Math.min(300, 60 + nodes.length); i++) sim.tick();
  triggerRef(ns); triggerRef(ls);
  sim.on('tick', () => { triggerRef(ns); triggerRef(ls); });
  fit();
}
function fit() {
  const nodes = ns.value; if (!nodes.length || !zb) return;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y), r = Math.max(...nodes.map((n) => n.r));
  const x0 = Math.min(...xs) - r - 30, x1 = Math.max(...xs) + r + 30, y0 = Math.min(...ys) - r - 30, y1 = Math.max(...ys) + r + 30;
  const k = Math.min(2, size.w / (x1 - x0), size.h / (y1 - y0));
  const t = zoomIdentity.translate(size.w / 2 - ((x0 + x1) / 2) * k, size.h / 2 - ((y0 + y1) / 2) * k).scale(k);
  select(svg.value).call(zb.transform, t);
}
defineExpose({ fit, reheat: () => sim && sim.alpha(0.6).restart() });

onMounted(() => {
  const el = svg.value;
  const measure = () => { const r = el.getBoundingClientRect(); size = { w: r.width || 800, h: r.height || 520 }; };
  measure(); ro = new ResizeObserver(measure); ro.observe(el);
  zb = zoom().scaleExtent([0.1, 6]).filter((e) => !e.target.closest('.gnode') && !e.ctrlKey ? true : (e.type === 'wheel')).on('zoom', (e) => { tf.value = { k: e.transform.k, x: e.transform.x, y: e.transform.y }; });
  select(el).call(zb).on('dblclick.zoom', null);
  build();
});
onBeforeUnmount(() => { sim && sim.stop(); ro && ro.disconnect(); });
watch(() => [props.nodes, props.links], build);
watch(() => [props.charge, props.distance], () => { if (!sim) return; sim.force('charge').strength(props.charge); sim.force('link').distance(props.distance); sim.alpha(0.7).restart(); });

// drag
let drag = null;
function down(e, n) { e.stopPropagation(); drag = { n, x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); n.fx = n.x; n.fy = n.y; sim && sim.alphaTarget(0.25).restart(); }
function move(e) {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
  const k = tf.value.k; drag.n.fx = drag.n.x + dx / k; drag.n.fy = drag.n.y + dy / k; drag.x = e.clientX; drag.y = e.clientY; drag.n.x = drag.n.fx; drag.n.y = drag.n.fy;
}
function up(e) { if (!drag) return; const d = drag; drag = null; sim && sim.alphaTarget(0); d.n.fx = null; d.n.fy = null; if (!d.moved) emit('select', d.n.id); }

const lit = computed(() => (props.match && props.match.size ? props.match : null));
const end = (l) => { const dx = l.target.x - l.source.x, dy = l.target.y - l.source.y, d = Math.hypot(dx, dy) || 1, r = l.dir ? (l.target.r || 8) + 6 : 0; return { x: l.target.x - (dx / d) * r, y: l.target.y - (dy / d) * r }; };
const visible = (n) => !props.isolate || props.isolate.has(n.id);
const shapePath = (n) => {
  const r = n.r;
  if (n.shape === 'rect') return `M${-r} ${-r * 0.7}H${r}V${r * 0.7}H${-r}Z`;
  if (n.shape === 'diamond') return `M0 ${-r * 1.2}L${r * 1.2} 0L0 ${r * 1.2}L${-r * 1.2} 0Z`;
  if (n.shape === 'hex') return `M${-r} 0L${-r / 2} ${-r * 0.87}H${r / 2}L${r} 0L${r / 2} ${r * 0.87}H${-r / 2}Z`;
  if (n.shape === 'tri') return `M0 ${-r * 1.15}L${r * 1.1} ${r * 0.8}H${-r * 1.1}Z`;
  return null;
};
const showLabel = (n) => ns.value.length <= 45 || n.r >= 13 || n.id === props.selectedId || n.id === hover.value || (lit.value && lit.value.has(n.id));
const dimmed = (n) => (lit.value && !lit.value.has(n.id)) || (props.selectedId && props.isolate && !props.isolate.has(n.id));
const key = (e, n) => { if (e.key === 'Enter') emit('open', n.id); else if (e.key === ' ') { e.preventDefault(); emit('select', n.id); } };
</script>

<template>
  <svg ref="svg" class="graph" role="group" :aria-label="label" @pointermove="move" @pointerup="up" @pointercancel="up">
    <defs>
      <marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 1L10 5L0 9Z" fill="context-stroke" /></marker>
    </defs>
    <g :transform="`translate(${tf.x} ${tf.y}) scale(${tf.k})`">
      <g class="glinks">
        <template v-for="(l, i) in ls" :key="i">
          <line v-if="visible(l.source) && visible(l.target)" :x1="l.source.x" :y1="l.source.y" :x2="end(l).x" :y2="end(l).y"
            :stroke="l.color || 'var(--line2)'" :stroke-width="l.w || 1.4" :stroke-dasharray="l.dash || null" :opacity="dimmed(l.source) && dimmed(l.target) ? 0.12 : 0.85" :marker-end="l.dir ? 'url(#arr)' : null" />
        </template>
      </g>
      <g class="gnodes">
        <template v-for="n in ns" :key="n.id">
          <g v-if="visible(n)" class="gnode" :class="{ sel: n.id === selectedId, dim: dimmed(n) }" :transform="`translate(${n.x} ${n.y})`" tabindex="0" role="button" :aria-label="`${n.kind}: ${n.label}`" :aria-pressed="n.id === selectedId"
            @pointerdown="down($event, n)" @dblclick.stop="emit('open', n.id)" @keydown="key($event, n)" @pointerenter="hover = n.id" @pointerleave="hover = null" @focus="hover = n.id" @blur="hover = null">
            <circle :r="Math.max(n.r + 6, 16)" fill="transparent" />
            <path v-if="shapePath(n)" :d="shapePath(n)" :fill="n.color" fill-opacity=".18" :stroke="n.color" stroke-width="2" />
            <circle v-else :r="n.r" :fill="n.color" fill-opacity=".18" :stroke="n.color" stroke-width="2" />
            <circle v-if="n.cycle" :r="n.r + 5" fill="none" stroke="var(--c-signal)" stroke-width="2" stroke-dasharray="3 3" />
            <circle v-if="n.id === selectedId" :r="n.r + 9" fill="none" stroke="var(--ink)" stroke-width="2" />
            <text v-if="showLabel(n)" y="4" :x="0" text-anchor="middle" class="gl" :class="{ inside: n.r >= 22 }" :dy="n.r >= 22 ? 0 : n.r + 14">{{ n.label }}</text>
          </g>
        </template>
      </g>
    </g>
  </svg>
</template>

<style>
.graph { width: 100%; height: 100%; display: block; touch-action: none; background: radial-gradient(circle at 50% 40%, #0a1b2c, var(--bg)); cursor: grab; }
.graph:active { cursor: grabbing; }
.gnode { cursor: pointer; outline: none; transition: opacity .15s; }
.gnode.dim { opacity: .2; }
.gnode:focus-visible > path, .gnode:focus-visible > circle:nth-of-type(2) { stroke: var(--focus); stroke-width: 4; }
.gl { font: 600 12px var(--font-mono); fill: var(--ink); paint-order: stroke; stroke: var(--bg); stroke-width: 3px; pointer-events: none; }
</style>
