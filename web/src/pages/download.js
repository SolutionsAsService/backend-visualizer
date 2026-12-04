import { createApp } from 'vue';
import '../styles/site.css';
import Download from './Download.vue';
createApp(Download).mount('#root');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
