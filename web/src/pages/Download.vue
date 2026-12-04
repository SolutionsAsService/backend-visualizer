<script setup>
import { ref, onMounted } from 'vue';
import Chrome from '../shared/Chrome.vue';
import Foot from '../shared/Foot.vue';
const dist = ref(null); const prompt = ref(null); const installed = ref(false);
onMounted(async () => {
  dist.value = await fetch('/data/dist.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt.value = e; });
  window.addEventListener('appinstalled', () => { installed.value = true; });
});
async function install() { if (!prompt.value) return; prompt.value.prompt(); await prompt.value.userChoice; prompt.value = null; }
const kb = (b) => Math.round(b / 1024).toLocaleString('en-US');
</script>
<template>
  <Chrome current="download" />
  <main id="main">
    <section class="dl-hero graticule fade">
      <div class="wrap">
        <p class="kicker">Download and host</p>
        <h1>Run ATLAS where your code lives.</h1>
        <p class="lead2">The local host lists the repositories on your machine, analyses them on demand and serves the workbench. It reads files only, inside the folders you name, and never runs anything it finds.</p>
        <p class="cta">
          <a v-if="dist" class="btn" :href="dist.file" download>Download atlas-{{ dist.version }}.zip · {{ kb(dist.bytes) }} KB</a>
          <span v-else class="btn" aria-disabled="true">Zip is built by <code>npm run dist</code></span>
          <a class="btn ghost" href="/app/">Or open in the browser</a>
        </p>
        <p v-if="dist" class="mono sha">sha256 {{ dist.sha256 }}</p>
      </div>
    </section>

    <section class="zone-day dl-band">
      <div class="wrap steps">
        <div class="step"><span class="n">1</span><h2>Unzip and run</h2>
          <p>Needs Node 20 or newer (tested on 22). Nothing to install: the parser grammars are inside the zip.</p>
          <pre class="mono">$ unzip atlas-{{ dist ? dist.version : '0.1.0' }}.zip
$ cd atlas-{{ dist ? dist.version : '0.1.0' }}
$ ./atlas serve ~/code</pre>
          <p class="note">Windows: <code>atlas.cmd serve %USERPROFILE%\code</code></p></div>
        <div class="step"><span class="n">2</span><h2>Open the workbench</h2>
          <p>Your browser opens <code>http://127.0.0.1:4777/app/</code>. Every repository found under the folder appears with its branch, commit and last activity. Pick one to analyse it.</p>
          <p class="note">Results are cached by commit under <code>~/.atlas/cache</code>. A repository with uncommitted changes is re-analysed each time.</p></div>
        <div class="step"><span class="n">3</span><h2>Or script it</h2>
          <pre class="mono">$ ./atlas analyze ./my-repo -o model.json</pre>
          <p>The same analyzer, written as one JSON model you can load into the workbench’s browser mode or your own tooling.</p></div>
      </div>
    </section>

    <section class="dl-band night">
      <div class="wrap cols">
        <article class="opt"><h2>Install as an app</h2>
          <p>The workbench is an installable web app. Installed, it opens in its own window and works offline for the browser mode: drop a folder or ZIP, nothing leaves the device.</p>
          <button class="btn" :disabled="!prompt" @click="install">{{ installed ? 'Installed' : prompt ? 'Install ATLAS' : 'Install from your browser menu' }}</button>
          <p class="note">Chrome, Edge and Safari offer “Install” or “Add to Home Screen” in their menus. Firefox on desktop does not install web apps.</p></article>
        <article class="opt"><h2>Docker</h2>
          <p>Mount your repositories read-only and publish the port. The container binds to all interfaces, so it prints a one-time access token.</p>
          <pre class="mono">$ docker compose up -d
$ docker compose logs atlas | grep token</pre>
          <p class="note"><code>Dockerfile</code> and <code>compose.yml</code> are in the zip.</p></article>
        <article class="opt"><h2>On a network</h2>
          <p>By default the host listens on <code>127.0.0.1</code> only. To share it, pass <code>--host 0.0.0.0</code>: it then demands the printed token and sets it as an HTTP-only cookie.</p>
          <pre class="mono">$ ./atlas serve ~/code --host 0.0.0.0</pre>
          <p class="note">There is no TLS. Put it behind your own reverse proxy before exposing it beyond a trusted network.</p></article>
      </div>
    </section>
  </main>
  <Foot />
</template>
<style>
.dl-hero { padding: 48px 0 44px; border-bottom: 1px solid var(--line2); }
.dl-hero h1 { font-size: clamp(32px, 5.5vw, 68px); font-weight: 800; margin: 12px 0 16px; max-width: 16ch; }
.lead2 { max-width: 60ch; font-size: 18px; color: var(--ink2); margin: 0 0 22px; }
.cta { display: flex; gap: 10px; flex-wrap: wrap; margin: 0; }
.sha { margin: 14px 0 0; font-size: 12px; color: var(--mute); word-break: break-all; }
.dl-band { padding: 56px 0; background: var(--bg); color: var(--ink); }
.steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; }
.step { position: relative; padding-top: 12px; border-top: 3px solid var(--ink); }
.step .n { font: 800 44px/1 var(--font-sans); color: var(--c-component); display: block; margin-bottom: 8px; }
.step h2, .opt h2 { font-size: 24px; margin: 0 0 8px; }
.step p, .opt p { color: var(--ink2); margin: 0 0 12px; }
.dl-band pre { background: var(--bg2); border: 1px solid var(--line2); padding: 12px 14px; font-size: 14px; overflow-x: auto; margin: 0 0 12px; color: var(--ink); }
.dl-band code { font-family: var(--font-mono); font-size: .92em; background: var(--bg2); padding: 1px 5px; }
.note { font-size: 14px; }
.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.opt { background: var(--bg2); border: 1px solid var(--line2); border-top: 4px solid var(--c-external); padding: 22px; display: flex; flex-direction: column; }
.opt:nth-child(2) { border-top-color: var(--c-database); } .opt:nth-child(3) { border-top-color: var(--c-module); }
.opt .btn { align-self: flex-start; margin: 4px 0 12px; } .opt .btn:disabled { opacity: .6; cursor: default; }
@media (max-width: 860px) { .steps, .cols { grid-template-columns: 1fr; } .dl-hero { padding: 28px 0; } .dl-band { padding: 36px 0; } }
</style>
