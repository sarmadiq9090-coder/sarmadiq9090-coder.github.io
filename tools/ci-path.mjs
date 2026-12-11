#!/usr/bin/env node
// Site QA's path choice (.github/workflows/site-qa.yml): "light" when a change touches ONLY the game catalog
// (data/arabic-games.json) and the pages generated from it, "full" for anything else (any other file, a workflow file, an
// empty or unreadable list). The list of changed files is computed by the workflow with git from the commits themselves,
// never from a label, a branch name or a file inside the change.
// Usage: git diff --name-only A B | node tools/ci-path.mjs [--github-output]   -> prints path=light|full
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CATALOG = 'data/arabic-games.json';
/** The only files a light change may touch: the catalog and what tools/translators-page.mjs writes from it. */
export const LIGHT_FILES = new Set([CATALOG, 'game-localizations/translators/index.html', 'ar/game-localizations/translators/index.html']);

/** 'light' or 'full' for a list of changed paths (git's / separators). */
export function choosePath(files) {
  const list = (Array.isArray(files) ? files : []).map(f => String(f).trim()).filter(Boolean);
  if (!list.length || !list.includes(CATALOG)) return 'full';
  return list.every(f => LIGHT_FILES.has(f)) ? 'light' : 'full';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = '';
  try { text = fs.readFileSync(0, 'utf8'); } catch { text = ''; }
  const files = text.split(/\r?\n/);
  const p = choosePath(files);
  console.log(`path=${p}`);
  console.log(`changed: ${files.filter(Boolean).join(', ') || '(none read)'}`);
  if (process.argv.includes('--github-output') && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `path=${p}\n`);
}
