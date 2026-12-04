<script setup>
defineProps({ current: String });
const links = [
  { id: 'app', href: '/app/', label: 'Workbench' },
  { id: 'download', href: '/download/', label: 'Download' },
  { id: 'docs', href: '/docs/', label: 'Docs' },
];
</script>

<template>
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav">
    <div class="wrap">
      <a class="brand" href="/" aria-label="ATLAS home">
        <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
          <circle cx="15" cy="15" r="13" fill="none" stroke="#e8f0f6" stroke-width="2" />
          <circle cx="9" cy="11" r="4" fill="#34c6e8" /><circle cx="21" cy="13" r="3" fill="#3ccf7c" /><circle cx="14" cy="21" r="3.4" fill="#f1c232" />
          <path d="M9 11 21 13 14 21Z" fill="none" stroke="#ff3ec9" stroke-width="1.4" />
        </svg>
        <span>ATLAS</span>
      </a>
      <nav aria-label="Main">
        <ul>
          <li v-for="l in links" :key="l.id"><a :href="l.href" :aria-current="current === l.id ? 'page' : null">{{ l.label }}</a></li>
        </ul>
      </nav>
    </div>
  </header>
</template>
