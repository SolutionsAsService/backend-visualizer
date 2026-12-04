import { createApp } from 'vue';
import '../styles/site.css';
import './app.css';
import 'highlight.js/styles/github-dark.css';
import App from './App.vue';
document.body.classList.add('wb');
createApp(App).mount('#root');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
