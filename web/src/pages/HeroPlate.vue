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
  map: { label: 'ARCHITECTURE', color: 'var(--c-component)', href: '/app/#/architecture?s=fastapi-template', aria: 'Architecture map' },
  calls: { label: 'CALL GRAPH', color: 'var(--c-function)', href: '/app/#/calls?s=fastapi-template', aria: 'Call graph' },
  routes: { label: 'API ROUTES', color: 'var(--c-endpoint)', href: '/app/#/api?s=fastapi-template', aria: 'API explorer' },
  data: { label: 'DATA AND CONFIG', color: 'var(--c-database)', href: '/app/#/data?s=fastapi-template', aria: 'Data and configuration' },
  packages: { label: 'PACKAGES', color: 'var(--c-package)', href: '/app/#/dependencies?s=fastapi-template', aria: 'Dependencies' },
  source: { label: 'SOURCE', color: 'var(--c-module)', href: '/app/#/source?s=fastapi-template', aria: 'Source browser' },
  health: { label: 'DIAGNOSTICS', color: 'var(--c-signal)', href: '/app/#/diagnostics?s=fastapi-template', aria: 'Diagnostics' },
  run: { label: 'RUN IT', color: 'var(--c-external)', href: '/download/', aria: 'Download and host locally' },
};
const tiles = computed(() => geo.value.tiles.map((t) => ({ ...t, ...META[t.id] })));

// ---- architecture islands (deterministic force layout, fitted into a region of the map tile) ----
const islands = computed(() => {
  if (!hero.value) return { nodes: [], links: [] };
  const c = geo.value.compact; const t = geo.value.tiles[0];
  const R = c ? { x: 176, y: 12, w: 170, h: t.h - 34 } : { x: 24, y: 120, w: t.w - 48, h: t.h - 120 - 24 };
  const maxL = Math.max(...hero.value.comps.map((x) => x.lines));
  const rMax = c ? 30 : 64, rMin = c ? 7 : 16;
  const nodes = hero.value.comps.slice(0, c ? 5 : 7).map((x) => ({ ...x, r: rMin + (rMax - rMin) * Math.sqrt(x.lines / maxL) }));
  const keys = new Set(nodes.map((n) => n.key));
  const links = hero.value.links.filter((l) => keys.has(l.a) && keys.has(l.b)).map((l) => ({ source: l.a, target: l.b, n: l.n }));
  nodes.forEach((n, i) => { n.x = R.w / 2 + Math.cos(i * 2.4) * 40; n.y = R.h / 2 + Math.sin(i * 2.4) * 30; });
  const sim = forceSimulation(nodes).randomSource(() => 0.5)
    .force('link', forceLink(links).id((d) => d.key).distance(c ? 40 : 150).strength(0.5))
    .force('charge', forceManyBody().strength(c ? -40 : -420))
    .force('x', forceX(R.w / 2).strength(0.08)).force('y', forceY(R.h / 2).strength(0.12))
    .force('collide', forceCollide((d) => d.r + (c ? 4 : 26))).stop();
  for (let i = 0; i < 300; i++) sim.tick();
  const labelRoom = c ? 14 : 20;
  const minX = Math.min(...nodes.map((n) => n.x - n.r)), maxX = Math.max(...nodes.map((n) => n.x + n.r)), minY = Math.min(...nodes.map((n) => n.y - n.r)), maxY = Math.max(...nodes.map((n) => n.y + n.r + labelRoom));
  const s = Math.min(1.3, R.w / (maxX - minX), R.h / (maxY - minY));
  const ox = R.x + (R.w - (maxX - minX) * s) / 2 - minX * s, oy = R.y + (R.h - (maxY - minY) * s) / 2 - minY * s;
  const out = nodes.map((n) => ({ ...n, x: n.x * s + ox, y: n.y * s + oy, r: n.r * s }));
  const by = new Map(out.map((n) => [n.key, n]));
  return { nodes: out, links: links.map((l) => ({ a: by.get(l.source.key || l.source), b: by.get(l.target.key || l.target), n: l.n })).filter((l) => l.a && l.b) };
});

const figs = computed(() => hero.value ? ({
  map: [hero.value.stats.components, 'components'], calls: [fmt(hero.value.stats.callEdges), 'calls'], routes: [hero.value.routes.total, 'routes'],
  data: [hero.value.data.env, 'env vars'], packages: [hero.value.stats.importedPackages, 'packages'], source: [hero.value.stats.functions, 'functions'],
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
    <svg v-if="hero" class="plate" :viewBox="`0 0 ${geo.W} ${geo.H}`" role="group" :aria-label="`Chart plate: ATLAS analysis of ${hero.repo.name}, eight views`" preserveAspectRatio="xMidYMin meet">
      <defs>
        <pattern id="grat" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#12304a" stroke-width="1" /></pattern>
        <clipPath v-for="t in tiles" :id="`clip-${t.id}`" :key="'c' + t.id"><rect :x="0" :y="0" :width="t.w" :height="t.h" /></clipPath>
      </defs>
      <g v-for="t in tiles" :key="t.id" :transform="`translate(${t.x} ${t.y})`">
        <a :href="t.href" :aria-label="`${t.aria}: open in the workbench`" class="tile">
          <rect class="tile-bg" :width="t.w" :height="t.h" />
          <rect :width="t.w" :height="t.h" fill="url(#grat)" opacity=".7" />
          <rect :width="6" :height="t.h" :fill="t.color" />
          <g :clip-path="`url(#clip-${t.id})`">
            <text :x="lx" :y="geo.compact ? 20 : 30" class="lbl" :fill="t.color">{{ t.label }}</text>
            <text v-if="figs[t.id]" :x="lx" :y="figY(t)" class="fig" :style="{ fontSize: figSize(t) }">{{ figs[t.id][0] }}<tspan v-if="geo.compact" class="unit" dx="5">{{ figs[t.id][1] }}</tspan><tspan v-else dx="14">{{ figs[t.id][1] }}</tspan></text>

            <!-- ARCHITECTURE -->
            <template v-if="t.id === 'map'">
              <text v-if="!geo.compact" x="24" y="106" class="sub">{{ fmt(hero.stats.files) }} files · {{ fmt(hero.stats.lines) }} lines · {{ hero.stats.languages.slice(0, 3).map((l) => l.name).join(' · ') }}</text>
              <text v-else x="16" y="76" class="sub">{{ fmt(hero.stats.files) }} files</text>
              <text v-if="geo.compact" x="16" y="94" class="sub">{{ fmt(hero.stats.lines) }} lines</text>
              <text v-if="geo.compact" x="16" y="112" class="sub">{{ hero.stats.languages[0].name }}</text>
              <g v-for="(l, i) in islands.links" :key="'l' + i"><line :x1="l.a.x" :y1="l.a.y" :x2="l.b.x" :y2="l.b.y" stroke="var(--c-component)" :stroke-width="Math.min(5, 1 + l.n / 12)" :stroke-dasharray="dash(l.n)" opacity=".75" /></g>
              <g v-for="n in islands.nodes" :key="n.key">
                <circle :cx="n.x" :cy="n.y" :r="n.r" fill="var(--c-component)" fill-opacity=".14" stroke="var(--c-component)" stroke-width="2" />
                <circle :cx="n.x" :cy="n.y" :r="Math.max(2.5, n.r * 0.16)" fill="var(--c-component)" />
                <text v-if="!geo.compact || n.r >= 14" :x="n.x" :y="n.y + n.r + (geo.compact ? 12 : 17)" text-anchor="middle" class="node">{{ cut(n.name, geo.compact ? 9 : 16) }}</text>
                <text v-if="!geo.compact && n.r > 24" :x="n.x" :y="n.y + 20" text-anchor="middle" class="nodeN">{{ n.files }} files</text>
              </g>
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
.plate .nodeN { font-size: 13px; fill: var(--ink2); }
.plate-wait { min-height: 360px; display: grid; place-items: center; color: var(--mute); font: 600 13px var(--font-mono); }
.plate-cap { margin: 14px auto 0; max-width: 1200px; font: 12px/1.5 var(--font-mono); color: var(--mute); }
.plate-cap a { color: var(--ink2); }
</style>
