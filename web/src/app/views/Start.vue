<script setup>
import { ref } from 'vue';
import { S, openSample, openLocal, openFolder, openDrop, openZip, openGitHub } from '../store.js';
import { go } from '../route.js';
const over = ref(false); const gh = ref(''); const folderIn = ref(null); const zipIn = ref(null);
const ago = (d) => { if (!d) return ''; const days = Math.round((Date.now() - new Date(d)) / 864e5); return days <= 0 ? 'today' : days + ' d ago'; };
async function drop(e) { over.value = false; await openDrop(e.dataTransfer); go('overview'); }
</script>
<template>
  <h2>Open a repository</h2>
  <p class="sub">Nothing here is executed. ATLAS parses source text with Tree-sitter and draws what it finds, with the evidence behind each line.</p>

  <div v-if="S.status" class="empty" role="status"><b>{{ S.status }}…</b>
    <div v-if="S.progress" class="prog" aria-hidden="true"><i :style="{ width: Math.round((S.progress.done / S.progress.total) * 100) + '%' }"></i></div>
    <p v-if="S.progress" class="muted" style="margin:8px 0 0">{{ S.progress.done }} of {{ S.progress.total }} files parsed</p>
  </div>
  <div v-if="S.error" class="err" role="alert">{{ S.error }}</div>

  <template v-if="!S.status">
    <section v-if="S.local">
      <h3>On this machine <span class="badge local">local host</span></h3>
      <div class="cards">
        <button v-for="r in S.repos" :key="r.id" class="rcard" @click="openLocal(r.id).then(() => go('overview'))">
          <b>{{ r.name }}</b><span>{{ r.branch || 'no git' }} {{ r.commit ? '@ ' + r.commit : '' }}{{ r.dirty ? ' · uncommitted changes' : '' }}</span><span>{{ r.last ? 'last commit ' + ago(r.last) : '' }}</span>
        </button>
      </div>
      <p v-if="!S.repos.length" class="empty">No repositories found under the folders this host was started with.</p>
    </section>

    <h3>In this browser</h3>
    <div class="dropzone" :class="{ over }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="drop">
      <p style="margin:0 0 14px"><b>Drop a folder or a .zip here</b><br><span class="muted">Files are read and parsed on this device. Nothing is uploaded.</span></p>
      <button class="tbtn" @click="folderIn.click()">Choose a folder</button>
      <button class="tbtn" style="margin-left:8px" @click="zipIn.click()">Choose a .zip</button>
      <input ref="folderIn" type="file" webkitdirectory directory multiple hidden @change="openFolder($event.target.files).then(() => go('overview'))">
      <input ref="zipIn" type="file" accept=".zip,application/zip" hidden @change="openZip($event.target.files[0]).then(() => go('overview'))">
    </div>
    <form style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap" @submit.prevent="openGitHub(gh).then(() => go('overview'))">
      <label class="sr" for="ghurl" style="position:absolute;left:-9999px">GitHub repository URL</label>
      <input id="ghurl" v-model="gh" class="search" style="flex:1;min-width:220px" type="url" placeholder="https://github.com/owner/repo (public)" required>
      <button class="tbtn on" type="submit">Fetch and analyse</button>
    </form>
    <p class="muted" style="font:12px var(--font-mono);margin-top:8px">GitHub fetches go straight from your browser to GitHub. Private repositories need the local host.</p>

    <h3>Examples (real open-source repositories, read by the same analyzer)</h3>
    <p class="muted" style="font:12px var(--font-mono)">Forks from the owner's GitHub profile, each under its own licence. Click one to explore its architecture, calls, packages and source.</p>
    <div class="cards">
      <div v-for="s in S.samples" :key="s.id" class="rcard-wrap">
        <button class="rcard" style="border-top-color:var(--c-function)" @click="openSample(s.id).then(() => go('overview', { s: s.id }))">
          <b>{{ s.name }}</b><span>{{ s.blurb }}</span>
          <span>{{ s.lang ? s.lang + ' · ' : '' }}{{ s.stats.files }} files · {{ s.stats.lines.toLocaleString() }} lines · {{ s.stats.functions.toLocaleString() }} functions<template v-if="s.stats.endpoints"> · {{ s.stats.endpoints }} routes</template></span>
        </button>
        <a v-if="s.url" class="srclink" :href="s.url" target="_blank" rel="noopener">{{ s.license || 'source' }} · view on GitHub</a>
      </div>
    </div>
    <p v-if="!S.local" class="muted" style="margin-top:22px">Want to browse repositories on your own machine? <a href="/download/" style="color:var(--c-component)">Download the local host</a> and run <code>atlas serve ~/code</code>.</p>
  </template>
</template>
