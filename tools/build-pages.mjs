#!/usr/bin/env node
// Builds the folder that GitHub Pages publishes (.github/workflows/pages.yml): every tracked file of this repository except the
// project's own working files, so CLAUDE.md, README.md, docs/, tests/, package*.json, the workflows and the maintenance scripts
// (tools/*.mjs, tools/lib/*.mjs, the tools/*.txt lists) are not served at fastkiwi.app. The Toolbox (tools/index.html, tools/pdf/, its
// service worker, tools/lib/*.js) and everything else the pages load stay.
// Usage: node tools/build-pages.mjs [outDir]   (default: _site, ignored by git)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** True for a tracked path that is NOT published (paths with / separators from the repository root). */
export function internal(p) {
  return /^(\.github|\.git|docs|tests|node_modules|_site)\//.test(p)
    || /^\.[^/]*$/.test(p)                                   // .gitignore, .nojekyll: dotfiles at the root
    || ['CLAUDE.md', 'README.md', 'package.json', 'package-lock.json'].includes(p)
    || /^tools\/[^/]+\.(mjs|txt)$/.test(p)                   // maintenance scripts and deny-lists
    || /^tools\/lib\/[^/]+\.mjs$/.test(p)
    || /^data\/README\.md$/.test(p);
}

export function publicFiles(root = ROOT) {
  const list = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'buffer' }).toString('utf8').split('\0').filter(Boolean);
  return list.filter(p => !internal(p)).sort();
}

export function build(out, root = ROOT) {
  fs.rmSync(out, { recursive: true, force: true });
  const files = publicFiles(root);
  for (const f of files) {
    const to = path.join(out, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(root, f), to);
  }
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(ROOT, '_site'));
  const files = build(out);
  for (const need of ['index.html', '404.html', 'CNAME', 'fk.css', 'sitemap.xml']) if (!files.includes(need)) { console.error(`build-pages: ${need} is missing`); process.exit(1); }
  console.log(`build-pages: ${files.length} files in ${out}`);
}
