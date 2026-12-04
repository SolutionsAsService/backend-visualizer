<script setup>
// The landing plate: one chart of one real analysis. Every figure and mark below is read from /data/hero.json,
// which scripts/build-data.mjs computes from a public repository with the same analyzer the workbench uses.
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide, forceX, forceY } from 'd3-force';

const hero = ref(null); const dist = ref(null); const box = ref(null); const narrow = ref(false);
let ro;
onMounted(async () => {
  const measure = () => { narrow.value = (box.value?.clientWidth || window.innerWidth) < 1100; };
  measure(); ro = new ResizeObserver(measure); ro.observe(box.value);
  const [h, d] = await Promise.all([fetch('/data/hero.json').then((r) => r.json()), fetch('/data/dist.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  hero.value = h; dist.value = d;
});
onBeforeUnmount(() => ro && ro.disconnect());

const GAP = 12;
const geo = computed(() => {
  if (narrow.value) {
    const w = 360, tw = (w - GAP) / 2, th = 112, mh = 156, bh = 46; const T = [{ id: 'map', x: 0, y: 0, w, h: mh }];
    ['calls', 'routes', 'data', 'packages', 'source', 'health'].forEach((id, i) => T.push({ id, x: (i % 2) * (tw + GAP), y: mh + GAP + Math.floor(i / 2) * (th + GAP), w: tw, h: th }));
    const y = mh + GAP + 3 * (th + GAP); T.push({ id: 'run', x: 0, y, w, h: bh });
    return { W: w, H: y + bh, tiles: T, compact: true };
  }
  const W = 1200, bandH = 48, gh = 440, sw = 291, sh = (gh - 2 * GAP) / 3;
  const T = [{ id: 'map', x: 0, y: 0, w: 590, h: gh }];
  ['calls', 'routes', 'data', 'packages', 'source', 'health'].forEach((id, i) => T.push({ id, x: 606 + (i % 2) * (sw + GAP), y: Math.floor(i / 2) * (sh + GAP), w: sw, h: sh }));
  T.push({ id: 'run', x: 0, y: gh + GAP, w: W, h: bandH });
  return { W, H: gh + GAP + bandH, tiles: T, compact: false };
});

const META = {
  map: { label: 'ANATOMY', color: 'var(--c-component)', href: '/app/#/anatomy?s=fastapi-template', aria: 'Function anatomy graph' },
  calls: { label: 'TRACE', color: 'var(--c-function)', href: '/app/#/trace?s=fastapi-template', aria: 'Request trace' },
  routes: { label: 'API ROUTES', color: 'var(--c-endpoint)', href: '/app/#/api?s=fastapi-template', aria: 'API explorer' },
  data: { label: 'DATA AND CONFIG', color: 'var(--c-database)', href: '/app/#/data?s=fastapi-template', aria: 'Data and configuration' },
  packages: { label: 'PACKAGES', color: 'var(--c-package)', href: '/app/#/dependencies?s=fastapi-template', aria: 'Dependencies' },
  source: { label: 'SOURCE', color: 'var(--c-module)', href: '/app/#/source?s=fastapi-template', aria: 'Source browser' },
  health: { label: 'DIAGNOSTICS', color: 'var(--c-signal)', href: '/app/#/diagnostics?s=fastapi-template', aria: 'Diagnostics' },
  run: { label: 'RUN IT', color: 'var(--c-external)', href: '/download/', aria: 'Download and host locally' },
};
const tiles = computed(() => geo.value.tiles.map((t) => ({ ...t, ...META[t.id], ...(t.id === 'calls' && hero.value ? { href: `/app/#/trace?s=fastapi-template&fn=${encodeURIComponent(hero.value.trace.root.id)}` } : {}) })));

// ---- anatomy scan: the real function graph of the sample, positions computed once at build time (scripts/build-data.mjs) ----
const HUES = ['--c-component', '--c-module', '--c-function', '--c-endpoint', '--c-database', '--c-external', '--c-package', '--c-signal'];
const scan = computed(() => {
  if (!hero.value || !hero.value.scan) return { nodes: [], links: [], labels: [] };
  const c = geo.value.compact; const t = geo.value.tiles[0];
  const R = c ? { x: 150, y: 12, w: 198, h: t.h - 26 } : { x: 28, y: 120, w: t.w - 56, h: 268 };
  const all = hero.value.scan.nodes; const keep = c ? new Set([...all].sort((a, b) => b.d - a.d).slice(0, 110).map((n) => n.i)) : null;
  for (const n of all) if (n.path && keep) keep.add(n.i);
  const pick = all.filter((n) => !keep || keep.has(n.i));
  const x0 = Math.min(...pick.map((n) => n.x)), x1 = Math.max(...pick.map((n) => n.x)), y0 = Math.min(...pick.map((n) => n.y)), y1 = Math.max(...pick.map((n) => n.y));
  const kx = R.w / (x1 - x0 || 1), ky = R.h / (y1 - y0 || 1); const ox = R.x, oy = R.y; // layout is only position: the graph is stretched to fill its region
  const nodes = pick.map((n) => ({ ...n, X: ox + (n.x - x0) * kx, Y: oy + (n.y - y0) * ky, r: Math.min(c ? 5 : 9, (c ? 1.6 : 2.2) + Math.sqrt(n.fi) * (c ? 0.9 : 1.5)), col: `var(${HUES[n.c % HUES.length]})` }));
  const by = new Map(nodes.map((n) => [n.i, n]));
  const links = hero.value.scan.links.map((l) => ({ a: by.get(l[0]), b: by.get(l[1]), path: l[2] })).filter((l) => l.a && l.b);
  const labels = c ? [] : nodes.filter((n) => n.path).sort((a, b) => b.d - a.d).slice(0, 4).sort((a, b) => a.Y - b.Y).map((n, i) => ({ ...n, LX: R.x + 4, LY: R.y + 6 + i * 16 }));
  return { nodes, links, labels };
});
const pulse = computed(() => {
  if (!hero.value || !hero.value.pulse || geo.value.compact) return '';
  const v = hero.value.pulse.values; const w = geo.value.tiles[0].w - 56; const top = 398, base = 428, mx = hero.value.pulse.max;
  return v.map((x, i) => `${i ? 'L' : 'M'}${(28 + (i / (v.length - 1)) * w).toFixed(1)} ${(base - (Math.min(x, mx) / mx) * (base - top)).toFixed(1)}`).join('');
});

const figs = computed(() => hero.value ? ({
  map: [fmt(hero.value.scan.total), 'functions'], calls: [fmt(hero.value.stats.callEdges), 'calls'], routes: [hero.value.routes.total, 'routes'],
  data: [hero.value.data.env, 'env vars'], packages: [hero.value.stats.importedPackages, 'packages'], source: [fmt(hero.value.stats.lines), 'lines'],
  health: [hero.value.health.score, '/100 score'],
}) : {});
const lx = computed(() => (geo.value.compact ? 16 : 24));
const figSize = (t) => (geo.value.compact ? '30px' : t.id === 'map' ? '58px' : '34px');
const figY = (t) => (geo.value.compact ? (t.id === 'map' ? 54 : 48) : t.id === 'map' ? 82 : 62);
const fmt = (n) => Number(n).toLocaleString('en-US');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const kb = computed(() => (dist.value ? Math.round(dist.value.bytes / 1024) : null));
const methodColor = { GET: 'var(--c-module)', POST: 'var(--c-function)', PUT: 'var(--c-component)', DELETE: 'var(--c-endpoint)', PATCH: 'var(--c-external)' };
const dash = (n) => (n > 2 ? '' : '4 4');
</script>

<template>
  <div ref="box" class="plate-box">
    <svg v-if="hero" class="plate" :viewBox="`0 0 ${geo.W} ${geo.H}`" role="group" :aria-label="`Chart plate: ATLAS analysis of ${hero.repo.name}, eight views, led by a function-level anatomy graph`" preserveAspectRatio="xMidYMin meet">
      <defs>
        <pattern id="grat" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#103238" stroke-width="1" /></pattern>
        <linearGradient id="sweepg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ae38a" stop-opacity="0" /><stop offset="1" stop-color="#4ae38a" stop-opacity=".22" /></linearGradient>
        <clipPath v-for="t in tiles" :id="`clip-${t.id}`" :key="'c' + t.id"><rect :x="0" :y="0" :width="t.w" :height="t.h" /></clipPath>
      </defs>
      <g v-for="t in tiles" :key="t.id" :transform="`translate(${t.x} ${t.y})`">
        <a :href="t.href" :aria-label="`${t.aria}: open in the workbench`" class="tile">
          <rect class="tile-bg" :width="t.w" :height="t.h" />
          <rect :width="t.w" :height="t.h" fill="url(#grat)" opacity=".7" />
          <rect :width="6" :height="t.h" :fill="t.color" />
          <path :d="`M${t.w - 14} 1H${t.w - 1}V14M1 ${t.h - 14}V${t.h - 1}H14M${t.w - 14} ${t.h - 1}H${t.w - 1}V${t.h - 14}`" fill="none" :stroke="t.color" stroke-width="1.5" />
          <g :clip-path="`url(#clip-${t.id})`">
            <text :x="lx" :y="geo.compact ? 20 : 30" class="lbl" :fill="t.color">{{ t.label }}</text>
            <text v-if="figs[t.id]" :x="lx" :y="figY(t)" class="fig" :style="{ fontSize: figSize(t) }">{{ figs[t.id][0] }}<tspan v-if="geo.compact" class="unit" dx="5">{{ figs[t.id][1] }}</tspan><tspan v-else dx="14">{{ figs[t.id][1] }}</tspan></text>

            <!-- ANATOMY -->
            <template v-if="t.id === 'map'">
              <text v-if="!geo.compact" x="28" y="106" class="sub">{{ hero.scan.edges }} calls · {{ fmt(hero.stats.files) }} files · {{ hero.stats.languages.slice(0, 2).map((l) => l.name).join(' · ') }} · tests excluded</text>
              <text v-else x="16" y="76" class="sub">{{ hero.scan.edges }} calls</text>
              <text v-if="geo.compact" x="16" y="94" class="sub">{{ fmt(hero.stats.files) }} files</text>
              <text v-if="geo.compact" x="16" y="112" class="sub">{{ hero.stats.languages[0].name }}</text>
              <g class="specimen-ticks" aria-hidden="true"><path v-if="!geo.compact" :d="Array.from({ length: 28 }, (_, i) => `M${28 + i * 20} ${i % 5 ? 112 : 108}V116`).join('')" stroke="var(--line2)" stroke-width="1" /></g>
              <g aria-hidden="true">
                <line v-for="(l, i) in scan.links" :key="'l' + i" :x1="l.a.X" :y1="l.a.Y" :x2="l.b.X" :y2="l.b.Y" :stroke="l.path ? 'var(--c-signal)' : 'var(--ink2)'" :stroke-width="l.path ? (geo.compact ? 1.6 : 2.2) : 0.6" :opacity="l.path ? 1 : 0.38" />
                <circle v-for="n in scan.nodes" :key="n.i" :cx="n.X" :cy="n.Y" :r="n.r" :fill="n.col" :fill-opacity="n.path ? 1 : 0.35" :stroke="n.path ? 'var(--c-signal)' : n.col" :stroke-width="n.path ? 2 : 1" />
                <g v-for="n in scan.labels" :key="'t' + n.i"><line :x1="n.LX + Math.min(150, n.name.length * 7.4 + 6)" :y1="n.LY - 4" :x2="n.X" :y2="n.Y" stroke="var(--c-signal)" stroke-width="1" stroke-dasharray="2 3" /><text :x="n.LX" :y="n.LY" class="pathlbl">{{ cut(n.name, 22) }}</text></g>
              </g>
              <g v-if="!geo.compact && pulse">
                <text x="28" y="394" class="tiny">COMPLEXITY PULSE · peak {{ hero.pulse.max }} · per {{ hero.pulse.buckets }} functions, file order</text>
                <path :d="pulse" fill="none" stroke="var(--c-module)" stroke-width="1.6" stroke-linejoin="round" class="ecg" />
              </g>
              <rect class="sweep" x="0" y="0" :width="t.w" height="46" fill="url(#sweepg)" />
            </template>

            <!-- CALL GRAPH -->
            <template v-else-if="t.id === 'calls'">
              <g :transform="`translate(${lx} ${geo.compact ? 58 : 80})`">
                <text x="0" y="12" class="code" fill="var(--c-function)">{{ cut(hero.trace.root.name, geo.compact ? 9 : 13) }}</text>
                <g v-for="(k, i) in hero.trace.kids.slice(0, 3)" :key="k.id">
                  <path :d="`M${geo.compact ? 66 : 92} 8 H${geo.compact ? 74 : 104} V${i * (geo.compact ? 15 : 16) + 8} H${geo.compact ? 78 : 112}`" fill="none" stroke="var(--c-function)" stroke-width="1.5" />
                  <text :x="geo.compact ? 81 : 116" :y="i * (geo.compact ? 15 : 16) + 12" class="code">{{ cut(k.name, geo.compact ? 9 : 13) }}</text>
                </g>
              </g>
            </template>

            <!-- ROUTES -->
            <template v-else-if="t.id === 'routes'">
              <g v-for="(r, i) in hero.routes.items.slice(0, 3)" :key="i" :transform="`translate(${lx} ${(geo.compact ? 56 : 78) + i * (geo.compact ? 17 : 18)})`">
                <rect width="4" height="13" y="1" :fill="methodColor[r.method] || 'var(--c-package)'" />
                <text x="10" y="12" class="code"><tspan :fill="methodColor[r.method] || 'var(--c-package)'" font-weight="700">{{ cut(r.method, 4) }}</tspan><tspan dx="6">{{ cut(r.path, geo.compact ? 11 : 24) }}</tspan></text>
              </g>
            </template>

            <!-- DATA -->
            <template v-else-if="t.id === 'data'">
              <text :x="lx" :y="geo.compact ? 64 : 84" class="code" fill="var(--c-database)">{{ cut(hero.data.databases[0]?.kind || 'no database found', geo.compact ? 16 : 30) }}</text>
              <text :x="lx" :y="geo.compact ? 81 : 102" class="code">{{ cut(hero.data.envNames[0] || '', geo.compact ? 16 : 30) }}</text>
              <text :x="lx" :y="geo.compact ? 98 : 120" class="code">{{ cut(hero.data.envNames[1] || '', geo.compact ? 16 : 30) }}</text>
            </template>

            <!-- PACKAGES -->
            <template v-else-if="t.id === 'packages'">
              <g v-for="(p, i) in hero.packages.slice(0, 3)" :key="p.name" :transform="`translate(${lx} ${(geo.compact ? 56 : 78) + i * (geo.compact ? 17 : 18)})`">
                <rect :width="Math.max(4, (p.users / hero.packages[0].users) * (geo.compact ? 44 : 90))" height="13" y="1" fill="var(--c-package)" fill-opacity=".9" />
                <text :x="(geo.compact ? 44 : 90) + 8" y="12" class="code">{{ cut(p.name, geo.compact ? 8 : 15) }} {{ p.users }}</text>
              </g>
            </template>

            <!-- SOURCE -->
            <template v-else-if="t.id === 'source'">
              <g :transform="`translate(${geo.compact ? 10 : 18} ${geo.compact ? 54 : 74})`">
                <g v-for="(ln, i) in hero.excerpt.lines.slice(0, geo.compact ? 4 : 4)" :key="i">
                  <rect v-if="hero.excerpt.from + i >= hero.excerpt.hl[0] && hero.excerpt.from + i <= hero.excerpt.hl[1]" :x="0" :y="i * 14" :width="geo.compact ? 154 : 262" height="14" fill="var(--c-module)" fill-opacity=".22" />
                  <text x="4" :y="i * 14 + 11" class="gut">{{ hero.excerpt.from + i }}</text>
                  <text :x="geo.compact ? 28 : 32" :y="i * 14 + 11" class="src">{{ cut(ln.replace(/\t/g, '  '), geo.compact ? 14 : 28) }}</text>
                </g>
              </g>
            </template>

            <!-- HEALTH -->
            <template v-else-if="t.id === 'health'">
              <text :x="lx" :y="geo.compact ? 64 : 82" class="code">{{ hero.health.cycles }} import cycles</text>
              <text :x="lx" :y="geo.compact ? 81 : 100" class="code">{{ hero.health.big }} large modules</text>
              <text :x="lx" :y="geo.compact ? 98 : 118" class="code" fill="var(--c-signal)">{{ Math.round(hero.health.importConf * 100) }}% imports resolved</text>
            </template>

            <!-- RUN -->
            <template v-else-if="t.id === 'run'">
              <template v-if="!geo.compact">
                <text x="130" y="31" class="fig" style="font-size:22px">$ atlas serve ~/code</text>
                <text x="520" y="30" class="sub">Host it yourself, or drop a folder. No account, nothing uploaded.</text>
                <text x="1176" y="31" text-anchor="end" class="fig" style="font-size:22px">{{ kb ? kb + ' KB' : 'zip' }} →</text>
              </template>
              <template v-else>
                <text x="16" y="36" class="code" fill="var(--c-external)" style="font-size:14px">$ atlas serve ~/code</text>
                <text x="344" y="36" text-anchor="end" class="code" style="font-size:14px;font-weight:700">{{ kb ? kb + ' KB' : 'zip' }} →</text>
              </template>
            </template>
          </g>
        </a>
      </g>
    </svg>
    <div v-else class="plate-wait" role="status">Reading the chart…</div>
    <p v-if="hero" class="plate-cap">Plate: <a :href="hero.repo.url">{{ hero.repo.name }}</a> @ {{ hero.repo.commit }} ({{ hero.repo.license }}), analysed at build time by the same Tree-sitter analyzer the workbench runs. {{ fmt(hero.stats.files) }} files read, nothing executed.</p>
  </div>
</template>

<style>
.plate-box { width: 100%; }
.plate { display: block; width: 100%; height: auto; max-width: 1200px; margin: 0 auto; }
.plate .tile { cursor: pointer; }
.plate .tile-bg { fill: var(--bg2); stroke: var(--line2); stroke-width: 1; }
.plate .tile:hover .tile-bg, .plate .tile:focus-visible .tile-bg { fill: var(--bg3); stroke: var(--ink); }
.plate .tile:focus-visible { outline: none; }
.plate .tile:focus-visible .tile-bg { stroke: var(--focus); stroke-width: 3; }
.plate text { font-family: var(--font-mono); fill: var(--ink); }
.plate .lbl { font-size: 12px; font-weight: 700; letter-spacing: .14em; }
.plate .fig { font-family: var(--font-sans); font-weight: 800; letter-spacing: -.02em; fill: var(--ink); }
.plate .sub { font-size: 13px; fill: var(--ink2); }
.plate .unit { font-family: var(--font-mono); font-size: 12.5px; font-weight: 600; fill: var(--ink2); letter-spacing: 0; }
.plate .code { font-size: 12.5px; fill: var(--ink); }
.plate .src { font-size: 12px; fill: var(--ink2); }
.plate .gut { font-size: 12px; fill: var(--mute); }
.plate .node { font-size: 13px; fill: var(--ink); font-weight: 600; }
.plate .pathlbl { font-size: 12px; font-weight: 700; fill: var(--ink); paint-order: stroke; stroke: var(--bg2); stroke-width: 3px; }
.plate .tiny { font-size: 10.5px; letter-spacing: .08em; fill: var(--mute); }
.plate .ecg { filter: drop-shadow(0 0 3px var(--c-module)); }
@keyframes plate-sweep { from { transform: translateY(-50px); } to { transform: translateY(470px); } }
.plate .sweep { animation: plate-sweep 8s linear infinite; pointer-events: none; }
.plate .nodeN { font-size: 13px; fill: var(--ink2); }
.plate-wait { min-height: 360px; display: grid; place-items: center; color: var(--mute); font: 600 13px var(--font-mono); }
.plate-cap { margin: 14px auto 0; max-width: 1200px; font: 12px/1.5 var(--font-mono); color: var(--mute); }
.plate-cap a { color: var(--ink2); }
</style>
