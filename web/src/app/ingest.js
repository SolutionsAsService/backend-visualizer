// Browser ingestion: folder, ZIP, GitHub. Mirrors core/node.js limits. Nothing leaves the device except the GitHub fetch the user asks for.
import { unzipSync } from 'fflate';
import { SKIP_DIRS, LIMITS, langOf, MANIFESTS } from '../../../core/langs.js';

const wanted = (rel) => {
  const segs = rel.split('/'); if (segs.some((s) => SKIP_DIRS.has(s) || s === '..')) return false;
  const base = segs[segs.length - 1];
  return !!(langOf(rel) || MANIFESTS.has(base) || /^\.env(\.|$)/.test(base));
};
const dec = new TextDecoder('utf-8', { fatal: false });

export async function fromFileList(list) {
  const arr = [...list]; const out = []; let total = 0;
  const top = arr[0]?.webkitRelativePath?.split('/')[0];
  for (const f of arr) {
    let rel = f.webkitRelativePath || f.name; if (top && rel.startsWith(top + '/')) rel = rel.slice(top.length + 1);
    if (!wanted(rel)) continue;
    if (out.length >= LIMITS.maxFiles) break;
    if (f.size > LIMITS.maxFileBytes || total + f.size > LIMITS.maxTotalBytes) { out.push({ path: rel, size: f.size, text: null }); continue; }
    total += f.size; out.push({ path: rel, size: f.size, text: await f.text() });
  }
  return { name: top || 'folder', files: out };
}

export async function fromDrop(dt) {
  const items = [...dt.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (!items.length) return null;
  const files = []; let total = 0; let rootName = items[0].name;
  async function readAll(reader) { const all = []; for (;;) { const b = await new Promise((r, j) => reader.readEntries(r, j)); if (!b.length) break; all.push(...b); } return all; }
  async function walk(entry, rel) {
    if (files.length >= LIMITS.maxFiles) return;
    if (entry.isDirectory) { if (SKIP_DIRS.has(entry.name)) return; for (const c of await readAll(entry.createReader())) await walk(c, rel ? `${rel}/${c.name}` : c.name); return; }
    if (!wanted(rel)) return;
    const f = await new Promise((r, j) => entry.file(r, j));
    if (f.size > LIMITS.maxFileBytes || total + f.size > LIMITS.maxTotalBytes) { files.push({ path: rel, size: f.size, text: null }); return; }
    total += f.size; files.push({ path: rel, size: f.size, text: await f.text() });
  }
  if (items.length === 1 && items[0].isDirectory) { for (const c of await readAll(items[0].createReader())) await walk(c, c.name); }
  else { rootName = 'dropped files'; for (const e of items) await walk(e, e.name); }
  return { name: rootName, files };
}

export async function fromZip(buf, nameHint = 'archive') {
  const u8 = new Uint8Array(buf); let accepted = 0; let count = 0; let declared = 0;
  const entries = unzipSync(u8, { filter: (f) => {
    declared += f.originalSize; if (declared > 600_000_000) throw new Error('archive expands past 600 MB: refused (archive bomb guard)');
    if (++count > 60000) throw new Error('archive holds too many entries: refused');
    if (!wanted(f.name.replace(/^[^/]+\//, '')) && !wanted(f.name)) return false;
    if (f.originalSize > LIMITS.maxFileBytes) return false;
    accepted += f.originalSize; return accepted <= LIMITS.maxTotalBytes && accepted >= 0;
  } });
  const names = Object.keys(entries); const prefix = names.length && names.every((n) => n.startsWith(names[0].split('/')[0] + '/')) ? names[0].split('/')[0] + '/' : '';
  const files = [];
  for (const n of names) { if (n.endsWith('/')) continue; const rel = n.slice(prefix.length); if (rel.includes('..') || rel.startsWith('/')) continue; const b = entries[n]; files.push({ path: rel, size: b.length, text: b.includes(0) ? null : dec.decode(b) }); }
  return { name: prefix ? prefix.slice(0, -1) : nameHint.replace(/\.zip$/i, ''), files };
}

export async function fromGitHub(url, onStatus = () => {}) {
  const m = url.trim().match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:\/tree\/([^\s?#]+))?(?:[/?#].*)?$/i);
  if (!m) throw new Error('Paste a GitHub URL like https://github.com/owner/repo');
  const [, owner, repo, branchIn] = m;
  onStatus('Asking GitHub about ' + owner + '/' + repo);
  const info = await fetch(`https://api.github.com/repos/${owner}/${repo}`).then((r) => { if (!r.ok) throw new Error(r.status === 404 ? 'Repository not found, or it is private. Private repositories need the local host.' : `GitHub answered ${r.status}`); return r.json(); });
  const branch = branchIn || info.default_branch;
  onStatus(`Downloading ${owner}/${repo}@${branch}`);
  let buf;
  try { buf = await fetch(`https://codeload.github.com/${owner}/${repo}/zip/refs/heads/${branch}`).then((r) => { if (!r.ok) throw new Error('download ' + r.status); return r.arrayBuffer(); }); }
  catch { throw new Error('The browser could not fetch the archive from GitHub (cross-origin rules). Download the ZIP from GitHub and drop it here, or use the local host.'); }
  const z = await fromZip(buf, repo);
  return { ...z, name: repo, meta: { description: info.description, branch, source: 'github', url: info.html_url, license: info.license?.spdx_id } };
}
