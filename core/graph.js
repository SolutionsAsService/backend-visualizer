// Graph helpers shared by analysis and the workbench.
// Tarjan strongly connected components (iterative). adj: Map(node -> [node]). Returns arrays of nodes.
export function sccs(adj) {
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], out = [];
  let i = 0;
  const nodes = new Set(adj.keys()); for (const v of adj.values()) for (const t of v) nodes.add(t);
  for (const root of nodes) {
    if (index.has(root)) continue;
    const work = [[root, 0]];
    while (work.length) {
      const [v, pi] = work[work.length - 1];
      if (pi === 0) { index.set(v, i); low.set(v, i); i++; stack.push(v); onStack.add(v); }
      const nb = adj.get(v) || [];
      if (pi < nb.length) {
        work[work.length - 1][1]++;
        const w = nb[pi];
        if (!index.has(w)) work.push([w, 0]);
        else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
      } else {
        if (low.get(v) === index.get(v)) { const c = []; let w; do { w = stack.pop(); onStack.delete(w); c.push(w); } while (w !== v); out.push(c); }
        work.pop();
        if (work.length) { const u = work[work.length - 1][0]; low.set(u, Math.min(low.get(u), low.get(v))); }
      }
    }
  }
  return out;
}
