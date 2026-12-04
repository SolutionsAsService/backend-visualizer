import { createApp } from 'vue';
import '../styles/site.css';
import Docs from './Docs.vue';
createApp(Docs).mount('#root');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
