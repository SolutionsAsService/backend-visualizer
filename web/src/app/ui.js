import { reactive } from 'vue';
import { go } from './route.js';
export const ui = reactive({ sel: null, legend: false });
export const select = (type, id, extra = {}) => { ui.sel = { type, id, ...extra }; };
export const selectSymbol = (id) => select('symbol', id);
export const selectFile = (path, line) => select('file', path, { line });
export const closePanel = () => { ui.sel = null; };
export const openSource = (path, line) => { go('source', { f: path, l: line }); };
