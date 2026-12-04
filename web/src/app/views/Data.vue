<script setup>
import { model } from '../store.js';
import { select, openSource } from '../ui.js';
</script>
<template>
  <h2>Data and configuration</h2>
  <p class="sub">What the code reaches outside itself. Databases and hosts are inferred from client-library imports and URL literals; they are leads, not proof of a connection. Environment variable <b>names</b> are listed; values are never read.</p>
  <h3>Databases and queues <small class="muted">inferred</small></h3>
  <div v-if="!model.databases.length" class="empty">No database client library found. Tables, columns and relationships are not extracted in this release.</div>
  <div class="cards"><button v-for="d in model.databases" :key="d.id" class="rcard" style="border-top-color:var(--c-database)" @click="select('db', d.id)"><b>{{ d.kind }}</b><span>{{ d.files }} file(s) · via {{ d.evidence[0]?.via }}</span><span>{{ d.basis }}</span></button></div>
  <h3>Environment variables <small class="muted">{{ model.env.length }} names</small></h3>
  <table v-if="model.env.length" class="t"><thead><tr><th>Name</th><th class="num">Reads</th><th>First read</th></tr></thead>
    <tbody><tr v-for="v in model.env" :key="v.id" class="row" @click="select('env', v.id)"><td class="mono">{{ v.name }}</td><td class="num">{{ v.uses.length }}</td><td class="mono muted">{{ v.uses[0] ? v.uses[0].file + ':' + v.uses[0].line : v.declaredIn ? 'declared in ' + v.declaredIn : '' }}</td></tr></tbody></table>
  <p v-else class="empty">No environment variable reads recognised.</p>
  <h3>External hosts named in source <small class="muted">inferred</small></h3>
  <table v-if="model.services.length" class="t"><thead><tr><th>Host</th><th class="num">Mentions</th><th>First</th></tr></thead>
    <tbody><tr v-for="h in model.services" :key="h.id" class="row" @click="select('host', h.id)"><td class="mono">{{ h.host }}</td><td class="num">{{ h.uses.length }}</td><td class="mono muted">{{ h.uses[0].file }}:{{ h.uses[0].line }}</td></tr></tbody></table>
  <p v-else class="empty">No external URL literals found (schema and documentation hosts are ignored).</p>
</template>
