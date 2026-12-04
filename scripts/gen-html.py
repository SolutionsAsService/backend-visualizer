#!/usr/bin/env python3
"""Writes the four page shells (web/*.html). Each page is its own HTML document so the site is genuinely multi-page."""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'web'
HOST = 'https://backend-visualizer.shadw.app'
PAGES = [
    ('index.html', '/src/pages/home.js', 'ATLAS · See the backend your code really has', '/'),
    ('app/index.html', '/src/app/main.js', 'ATLAS Workbench', '/app/'),
    ('download/index.html', '/src/pages/download.js', 'Download ATLAS', '/download/'),
    ('docs/index.html', '/src/pages/docs.js', 'ATLAS Docs', '/docs/'),
]
T = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="ATLAS reads a codebase with Tree-sitter and draws the backend it actually has: architecture, call graph, routes, data and dependencies. Run it in the browser or host it on your own machine.">
<meta name="theme-color" content="#06121e">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/atlas.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<meta property="og:title" content="{title}">
<meta property="og:type" content="website">
<meta property="og:url" content="{host}{path}">
<meta property="og:image" content="{host}/icons/og.png">
<meta property="og:description" content="Self-hosted codebase intelligence. Tree-sitter analysis, evidence-graded graphs, local hosting.">
<meta name="twitter:card" content="summary_large_image">
</head>
<body>
<div id="root"></div>
<script type="module" src="{entry}"></script>
</body>
</html>
'''
for f, entry, title, path in PAGES:
    p = ROOT / f
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(T.format(title=title, entry=entry, path=path, host=HOST))
print('wrote', len(PAGES), 'pages')
