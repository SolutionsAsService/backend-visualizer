# ATLAS: backend visualizer

Reads a repository with Tree-sitter and charts what is in it: components, imports, calls, routes, env variables, data stores, packages, and diagnostics. Every edge states its evidence (confirmed in source, static inference, name match).

Two ways to run it, same analyzer:

- **Website / PWA** (`site/`): drop a folder or ZIP, or paste a public GitHub URL. Parsing runs in a Web Worker; nothing is uploaded.
- **Local host** (`atlas serve ~/code`): lists the repositories in the folders you name, analyses on demand, shows git history. Binds to 127.0.0.1, reads only inside the named roots, never executes repository code.

```bash
node server/atlas.mjs serve ~/code      # local host, opens the workbench
node server/atlas.mjs analyze ./repo    # JSON model to stdout
```

Download: `site/download/atlas-0.1.0.zip` (Node 20+, no install step; Dockerfile and compose.yml inside).

## Examples
The home page and the workbench start view open six real open-source repositories (WinDirStat, supabase-mcp, postgres-mcp, iroh, laboon, nginx). To rebuild them, shallow-clone each fork into `.samples/<name>` and run `npm run build:web`.

## Layout

| Path | What |
|---|---|
| `core/` | analyzer (shared by Node and the browser worker), tests in `core/test` |
| `server/atlas.mjs` | CLI and local HTTP host |
| `web/` | Vue 3 + Vite source (site, workbench) |
| `site/` | built output, committed; the host runs no build |
| `scripts/` | build, data, palette, screenshots, e2e, `check.mjs` |

`npm run build:web` rebuilds `site/` and the zip. `npm test` runs the analyzer tests, `npm run check` checks the deploy files and hero figures. Deploys as a static site (Shadw/Vercel files at the root). See `DEVELOPMENT.md` for status and limits.
