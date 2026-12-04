# Development status

## Done (Phase 1 of prompt.mdx, plus the site)
- Ingest: local folder (host), browser folder, ZIP, public GitHub URL (browser; depends on codeload CORS, unverified).
- Tree-sitter analysis for JS/TS/TSX/Vue, Python, Go, Rust, Java, C/C++, C#, PHP, Ruby.
- Views: overview, architecture graph, call graph, API explorer, data/env, dependencies, source with highlighting, diagnostics (cycles, orphans, large modules, complexity, fan-in/out, unused declared packages, untested endpoints, reading-aid score).
- Local host with Host-header guard, token on non-loopback bind, realpath-confined reads, secret redaction, commit-keyed cache in `~/.atlas/cache`.
- Site: Vue multi-page (home, workbench, download, docs), PWA, downloadable zip.
- Tests: 10 analyzer tests (`npm test`); e2e 12 checks (`node scripts/e2e.cjs`, needs Playwright and `.samples/`); `npm run check`.

- Examples (added 2026-12-04): WinDirStat (C++), supabase-mcp (TS), postgres-mcp (Python), iroh (Rust), laboon (Go), nginx (C), shallow clones of forks on the owner's profile kept in `.samples/` (git-ignored) and analysed by `scripts/build-data.mjs` (`EXAMPLES` list). Source is bundled up to 1.4 MB per example, smallest files first; files over budget show as not bundled. Licences in `site/data/EXAMPLES-LICENSES.txt`. Shown on the home page and in the workbench start view; deep link `/app/#/overview?s=<id>`.
- Analyzer fixes from the examples: imports resolving to non-source files no longer crash; a folder holding at least 75% of a 40+ file repo is split by its next directory level.
- Not covered by examples: Java, C#, PHP, Ruby (no suitable licensed fork picked); GAP (5,205 files) exceeds the 4,000-file cap.

- Anatomy view (every function a node, sized by fan-in, coloured by component, evidence by line style) and Trace view (an entry followed in call order with file:line, evidence, data stores and env vars touched, source beside each step), added 2026-12-04. The landing plate leads with a 430-function scan of the sample and a complexity pulse; both are computed at build time.
- Palette changed from nautical chart colours to a patient-monitor/antiseptic-dye set on monitor-black and surgical-drape grounds (`scripts/palette.py`: min dE76 31.9 night, 32.2 day).

## Not built (stated plainly on the site)
AI architect, runtime/OpenTelemetry, DB schema/ERD, data-flow tracing, GraphQL/gRPC, server-side git clone, Perl/SQL parsing (counted only), cross-file FastAPI `include_router` prefixes. Call edges are name-based, so ambiguous ones are marked inferred.

## Decisions
- Evidence grade is line style (solid/dashed/dotted), never hue.
- Palette from nautical chart colours (night/day charts, IALA marks); `scripts/palette.py` measures min pairwise dE76 31.9 night, 32.2 day. Some day hues are under 4.5:1, used for marks and large text only.
- Only the MIT FastAPI template and ATLAS itself are bundled as samples; private repos are never bundled.
- `site/` is committed; deploy has no build step.

## Open
- Mobile floor tool (`check_floor.py`) could not run here (missing measure.py): floors were measured by `scripts/shots.cjs` only (375/390 widths, no sideways scroll, plate bottom 792 < 812).
- Day-zone text contrast for some hues below 4.5:1.
