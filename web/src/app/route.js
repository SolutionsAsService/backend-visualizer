// Tiny hash router: #/view?x=1&s=sample. No dependency, works from any static host and from file-served pages.
import { reactive } from 'vue';
export const route = reactive({ view: 'overview', q: new URLSearchParams() });
function parse() {
  const h = location.hash.replace(/^#\/?/, ''); const [v, qs = ''] = h.split('?');
  route.view = v || 'overview'; route.q = new URLSearchParams(qs);
}
export function go(view, params = {}) {
  const q = new URLSearchParams(route.q.get('s') ? { s: route.q.get('s') } : {});
  for (const [k, v] of Object.entries(params)) if (v != null) q.set(k, v);
  const qs = q.toString(); location.hash = `#/${view}${qs ? '?' + qs : ''}`;
}
window.addEventListener('hashchange', parse); parse();
