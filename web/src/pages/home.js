import { createApp } from 'vue';
import '../styles/site.css';
import Home from './Home.vue';
createApp(Home).mount('#root');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
