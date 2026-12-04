<script setup>
import Chrome from '../shared/Chrome.vue';
import Foot from '../shared/Foot.vue';
import { ref, onMounted } from 'vue';
import HeroPlate from './HeroPlate.vue';

const examples = ref([]);
onMounted(async () => { try { examples.value = (await fetch('/data/samples.json').then((r) => r.json())).filter((x) => x.example); } catch { /* the section simply stays empty offline */ } });

const evidence = [
  { name: 'Confirmed in source', note: 'The symbol, import or route text exists at this file and line.', dash: '', w: 3, state: 'in this release' },
  { name: 'Static inference', note: 'Resolved by name through imports. Real, but not proof of what runs.', dash: '10 6', w: 3, state: 'in this release' },
  { name: 'Name match', note: 'One repository-wide candidate by name only. Treat as a lead.', dash: '2 6', w: 3, state: 'in this release' },
  { name: 'AI explanation', note: 'Will always be labelled and always cite file and line.', dash: '', w: 0, state: 'not built yet' },
  { name: 'Runtime observation', note: 'OpenTelemetry traces, shown apart from static analysis.', dash: '', w: 0, state: 'not built yet' },
];
const langs = [
  ['TypeScript, JavaScript, Vue', 'symbols, imports, calls, routes (Express-style), env'],
  ['Python', 'symbols, imports, calls, routes (Flask, FastAPI), env'],
  ['Go', 'symbols, imports, calls, routes (net/http, gin, chi), env'],
  ['Rust', 'symbols, mods and use, calls, routes (actix, axum), env'],
  ['Java', 'symbols, imports, calls, routes (Spring), env'],
  ['C, C++, C#, PHP, Ruby', 'symbols, includes and requires, calls'],
  ['HTML, CSS', 'counted, not parsed'],
  ['Perl, SQL', 'detected and counted. No grammar bundled yet, so nothing is inferred'],
];
</script>

<template>
  <Chrome current="home" />
  <main id="main">
    <section class="hero graticule fade">
      <div class="wrap">
        <div class="hero-head">
          <div>
            <p class="kicker">Codebase anatomy · self-hosted</p>
            <h1>Open the code. See how it runs.</h1>
          </div>
          <div class="hero-side">
            <p>ATLAS dissects a repository with Tree-sitter: every function a node, every call a line, a request followed from route to data. Every line says how sure it is.</p>
            <p class="cta"><a class="btn" href="/app/">Open workbench</a><a class="btn ghost" href="/download/">Download</a></p>
          </div>
        </div>
        <HeroPlate />
      </div>
    </section>

    <section class="band night" v-if="examples.length">
      <div class="wrap">
        <p class="kicker">Try it on real code</p>
        <h2>Six open-source repositories, already charted.</h2>
        <p class="lead">Each one opens in the workbench with its architecture, call graph, packages and source. Figures below come from the analysis, not from the READMEs.</p>
        <ul class="exlist">
          <li v-for="e in examples" :key="e.id">
            <a :href="`/app/#/overview?s=${e.id}`"><b>{{ e.name }}</b><span class="mono">{{ e.lang }} · {{ e.license }}</span><span class="mono">{{ e.stats.files }} files · {{ e.stats.lines.toLocaleString() }} lines · {{ e.stats.functions.toLocaleString() }} functions</span><em>{{ e.blurb }}</em></a>
          </li>
        </ul>
      </div>
    </section>

    <section class="zone-day band">
      <div class="wrap">
        <p class="kicker" style="color:var(--c-component)">How sure is the chart</p>
        <h2>Five kinds of evidence, never mixed.</h2>
        <p class="lead">A graph that hides its guesses is a mockup. ATLAS draws every edge in the line style of its evidence, so you can tell what the code says from what a tool inferred. Style, not colour, carries the grade.</p>
        <ul class="ladder">
          <li v-for="e in evidence" :key="e.name" :class="{ off: !e.w }">
            <svg width="96" height="14" viewBox="0 0 96 14" aria-hidden="true">
              <line v-if="e.w" x1="2" y1="7" x2="94" y2="7" stroke="currentColor" :stroke-width="e.w" :stroke-dasharray="e.dash" />
              <rect v-else x="2" y="3" width="92" height="8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1 4" />
            </svg>
            <div><strong>{{ e.name }}</strong><span class="state mono">{{ e.state }}</span><p>{{ e.note }}</p></div>
          </li>
        </ul>
      </div>
    </section>

    <section class="band night">
      <div class="wrap two">
        <div>
          <p class="kicker">Two ways to run it</p>
          <h2>In a tab, or on your own machine.</h2>
          <p class="lead">The same analyzer runs in both. Pick the one that fits the repository.</p>
        </div>
        <div class="cards">
          <article class="card">
            <h3>In the browser</h3>
            <p>Drop a folder or ZIP, or paste a public GitHub URL. Parsing happens in a worker on your device. Nothing is uploaded, and the page works offline once installed.</p>
            <a class="btn ghost" href="/app/">Open the workbench</a>
          </article>
          <article class="card">
            <h3>On your machine</h3>
            <p>Point the local host at a folder of repositories. It lists them, analyses on demand, shows git history, and only ever reads inside the folders you name.</p>
            <pre class="mono">$ atlas serve ~/code</pre>
            <a class="btn ghost" href="/download/">Download and host</a>
          </article>
        </div>
      </div>
    </section>

    <section class="zone-day band">
      <div class="wrap">
        <p class="kicker" style="color:var(--c-component)">What it reads today</p>
        <h2>Fourteen languages named, ten parsed.</h2>
        <p class="lead">Tree-sitter grammars do the parsing, never regular expressions over source. Where there is no grammar yet, ATLAS counts the files and says so.</p>
        <table class="langs">
          <caption class="sr">Languages and what ATLAS extracts from each</caption>
          <thead><tr><th scope="col">Language</th><th scope="col">Extracted</th></tr></thead>
          <tbody><tr v-for="l in langs" :key="l[0]"><th scope="row">{{ l[0] }}</th><td>{{ l[1] }}</td></tr></tbody>
        </table>
      </div>
    </section>
  </main>
  <Foot />
</template>

<style>
.hero { padding: 18px 0 26px; border-bottom: 1px solid var(--line2); }
.hero-head { display: grid; grid-template-columns: 1.5fr 1fr; gap: 28px; align-items: end; margin-bottom: 16px; }
.hero h1 { font-size: clamp(28px, 4.6vw, 56px); font-weight: 800; margin-top: 10px; max-width: 15ch; }
.hero-side p { margin: 0 0 12px; color: var(--ink2); max-width: 52ch; font-size: 16px; }
.hero-side .cta { display: flex; gap: 10px; flex-wrap: wrap; margin: 0; }
.band { padding: 72px 0; background: var(--bg); color: var(--ink); }
.band.night { border-top: 1px solid var(--line2); }
.band h2 { font-size: clamp(28px, 4vw, 48px); font-weight: 800; margin: 12px 0 16px; max-width: 18ch; }
.lead { max-width: 62ch; font-size: 18px; color: var(--ink2); margin: 0 0 28px; }
.ladder { list-style: none; padding: 0; margin: 0; display: grid; gap: 0; border-top: 2px solid var(--ink); }
.ladder li { display: grid; grid-template-columns: 110px 1fr; gap: 18px; padding: 16px 0; border-bottom: 1px solid var(--line2); align-items: start; }
.ladder svg { margin-top: 8px; color: var(--ink); }
.ladder li.off svg { color: var(--mute); }
.ladder strong { font-size: 19px; }
.ladder p { margin: 2px 0 0; color: var(--ink2); max-width: 62ch; }
.state { margin-left: 12px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--mute); }
.two { display: grid; grid-template-columns: 1fr 1.5fr; gap: 48px; align-items: start; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.card { background: var(--bg2); border: 1px solid var(--line2); border-top: 4px solid var(--c-component); padding: 22px; display: flex; flex-direction: column; gap: 12px; }
.card:nth-child(2) { border-top-color: var(--c-external); }
.card h3 { font-size: 24px; }
.card p { margin: 0; color: var(--ink2); }
.card pre { margin: 0; padding: 12px 14px; background: var(--bg); border: 1px solid var(--line); font-size: 15px; overflow-x: auto; }
.card .btn { margin-top: auto; align-self: flex-start; }
.exlist { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 14px; }
.exlist a { display: flex; flex-direction: column; gap: 6px; min-height: 44px; height: 100%; padding: 16px; background: var(--bg2); border: 1px solid var(--line2); border-top: 4px solid var(--c-function); text-decoration: none; }
.exlist a:hover { border-color: var(--ink); }
.exlist b { font-size: 20px; } .exlist .mono { font-size: 13px; color: var(--ink2); } .exlist em { font-style: normal; color: var(--ink2); font-size: 15px; }
.langs { width: 100%; border-collapse: collapse; margin-top: 8px; }
.langs th, .langs td { text-align: left; padding: 12px 14px 12px 0; border-bottom: 1px solid var(--line2); vertical-align: top; }
.langs thead th { font: 600 12px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--mute); border-bottom: 2px solid var(--ink); }
.langs tbody th { font-weight: 700; width: 34%; }
.langs td { color: var(--ink2); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@media (max-width: 860px) {
  .hero { padding: 14px 0 22px; }
  .hero-head { grid-template-columns: 1fr; gap: 10px; margin-bottom: 14px; }
  .hero-side p:first-child { display: none; }
  .hero h1 { font-size: 30px; margin-top: 6px; }
  .hero-side .cta .btn { min-height: 44px; flex: 1; justify-content: center; }
  .band { padding: 48px 0; }
  .two, .cards { grid-template-columns: 1fr; }
  .ladder li { grid-template-columns: 1fr; gap: 6px; }
  .langs tbody th { width: 40%; }
}
</style>
