// Project manifests: declared dependencies and package identity. Structured formats are parsed as data.
const lines = (t) => t.split(/\r?\n/);

export function parseManifest(path, text) {
  const base = path.split('/').pop();
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const m = { path, dir, eco: null, name: null, description: null, deps: [], goModule: null, main: null, bins: [] };
  try {
    if (base === 'package.json') {
      const j = JSON.parse(text); m.eco = 'npm'; m.name = j.name || null; m.description = j.description || null; m.main = j.main || j.module || null;
      if (typeof j.bin === 'string') m.bins.push(j.bin); else if (j.bin) m.bins.push(...Object.values(j.bin));
      for (const [k, v] of Object.entries(j.dependencies || {})) m.deps.push({ name: k, version: String(v), dev: false });
      for (const [k, v] of Object.entries(j.devDependencies || {})) m.deps.push({ name: k, version: String(v), dev: true });
      for (const [k, v] of Object.entries(j.peerDependencies || {})) m.deps.push({ name: k, version: String(v), dev: false, peer: true });
    } else if (base === 'requirements.txt' || base === 'Pipfile') {
      m.eco = 'pypi';
      for (const l of lines(text)) { const s = l.split('#')[0].trim(); if (!s || s.startsWith('-') || s.startsWith('[')) continue; const mm = s.match(/^([A-Za-z0-9_.\-]+)\s*(?:\[.*?\])?\s*([<>=!~].*)?$/) || s.match(/^([A-Za-z0-9_.\-]+)\s*=\s*"?([^"]*)"?/); if (mm) m.deps.push({ name: mm[1].toLowerCase(), version: (mm[2] || '*').trim(), dev: false }); }
    } else if (base === 'pyproject.toml') {
      m.eco = 'pypi'; let sec = ''; let inDeps = false;
      for (const l of lines(text)) {
        const s = l.trim();
        const hd = s.match(/^\[([^\]]+)\]$/); if (hd) { sec = hd[1]; inDeps = false; continue; }
        if (sec === 'project') {
          const nm = s.match(/^name\s*=\s*"([^"]+)"/); if (nm) m.name = nm[1];
          const ds = s.match(/^description\s*=\s*"([^"]+)"/); if (ds) m.description = ds[1];
          if (/^dependencies\s*=\s*\[/.test(s)) inDeps = true;
          if (inDeps) { for (const mm of s.matchAll(/"([A-Za-z0-9_.\-]+)\s*([<>=!~][^"]*)?"/g)) if (!/^dependencies$/.test(mm[1])) m.deps.push({ name: mm[1].toLowerCase(), version: (mm[2] || '*').trim(), dev: false }); if (s.includes(']')) inDeps = false; }
        } else if (/^tool\.poetry\.(dev-)?dependencies$/.test(sec)) {
          const mm = s.match(/^([A-Za-z0-9_.\-]+)\s*=\s*(.+)$/); if (mm && mm[1].toLowerCase() !== 'python') m.deps.push({ name: mm[1].toLowerCase(), version: mm[2].replace(/["']/g, '').slice(0, 30), dev: sec.includes('dev') });
        } else if (sec === 'tool.poetry') { const nm = s.match(/^name\s*=\s*"([^"]+)"/); if (nm) m.name = nm[1]; }
      }
    } else if (base === 'go.mod') {
      m.eco = 'go'; let block = false;
      for (const l of lines(text)) {
        const s = l.split('//')[0].trim();
        const mod = s.match(/^module\s+(\S+)/); if (mod) { m.goModule = mod[1]; m.name = mod[1]; }
        if (/^require\s*\($/.test(s)) { block = true; continue; } if (block && s === ')') { block = false; continue; }
        const rq = block ? s.match(/^(\S+)\s+(\S+)/) : s.match(/^require\s+(\S+)\s+(\S+)/);
        if (rq) m.deps.push({ name: rq[1], version: rq[2], dev: false });
      }
    } else if (base === 'Cargo.toml') {
      m.eco = 'cargo'; let sec = '';
      for (const l of lines(text)) {
        const s = l.trim(); const hd = s.match(/^\[+([^\]]+)\]+$/); if (hd) { sec = hd[1]; continue; }
        if (sec === 'package') { const nm = s.match(/^name\s*=\s*"([^"]+)"/); if (nm) m.name = nm[1]; const ds = s.match(/^description\s*=\s*"([^"]+)"/); if (ds) m.description = ds[1]; }
        else if (/^(workspace\.)?(dev-|build-)?dependencies$/.test(sec) || /^target\..*\.dependencies$/.test(sec)) { const mm = s.match(/^([A-Za-z0-9_\-]+)\s*=\s*(.*)$/); if (mm) m.deps.push({ name: mm[1], version: (mm[2].match(/"([^"]+)"/) || [0, '*'])[1], dev: sec.includes('dev-'), local: /path\s*=/.test(mm[2]) }); }
        else { const dm = sec.match(/^dependencies\.([A-Za-z0-9_\-]+)$/); if (dm && !m.deps.some((d) => d.name === dm[1])) m.deps.push({ name: dm[1], version: '*', dev: false }); }
      }
    } else if (base === 'composer.json') {
      const j = JSON.parse(text); m.eco = 'composer'; m.name = j.name || null; m.description = j.description || null;
      for (const [k, v] of Object.entries(j.require || {})) if (k !== 'php') m.deps.push({ name: k, version: String(v), dev: false });
      for (const [k, v] of Object.entries(j['require-dev'] || {})) m.deps.push({ name: k, version: String(v), dev: true });
    } else if (base === 'Gemfile') {
      m.eco = 'rubygems'; for (const l of lines(text)) { const mm = l.match(/^\s*gem\s+['"]([^'"]+)['"](?:\s*,\s*['"]([^'"]+)['"])?/); if (mm) m.deps.push({ name: mm[1], version: mm[2] || '*', dev: false }); }
    } else if (base === 'pom.xml') {
      m.eco = 'maven';
      for (const mm of text.matchAll(/<dependency>\s*<groupId>([^<]+)<\/groupId>\s*<artifactId>([^<]+)<\/artifactId>(?:\s*<version>([^<]+)<\/version>)?/g)) m.deps.push({ name: `${mm[1]}:${mm[2]}`, version: mm[3] || '*', dev: false });
      const nm = text.match(/<artifactId>([^<]+)<\/artifactId>/); if (nm) m.name = nm[1];
    } else return null;
  } catch { m.error = 'unparsable'; }
  return m.eco ? m : null;
}
