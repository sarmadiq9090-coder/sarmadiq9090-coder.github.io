#!/usr/bin/env node
// For the entries of data/arabic-games.json that are new or whose file changed compared with a base catalog: the zip really is
// on this site's GitHub release with the declared size (a HEAD request, redirects followed only to GitHub's download hosts), and,
// when it is at most MAX_DOWNLOAD bytes, its sha256 matches (downloaded once, nothing written to disk, nothing run). The same for each
// of its patches (the smaller update files «انشر» uploads to the same release).
// Used by the light path of .github/workflows/site-qa.yml. Node >= 22, no dependencies.
// Usage: node tools/check-catalog-zips.mjs [--base <git ref>] [--root <site dir>]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const MAX_DOWNLOAD = 200 * 2 ** 20;
export const HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);

/** Copy entries that are new or whose zip_url / sha256 / size differ from the base catalog. */
export function changedEntries(data, base) {
  const old = new Map(((base && base.games) || []).filter(g => g && g.id).map(g => [g.id, g]));
  return ((data && data.games) || []).filter(g => g && g.install === 'copy' && typeof g.zip_url === 'string')
    .filter(g => { const o = old.get(g.id); return !o || ['zip_url', 'sha256', 'size'].some(k => JSON.stringify(o[k]) !== JSON.stringify(g[k])); });
}

/** fetch with redirects followed by hand, each hop on HOSTS over https only. */
async function hop(url, init, fetchImpl) {
  for (let i = 0; i < 6; i++) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw new Error(`refused host ${u.hostname}`);
    const res = await fetchImpl(url, { ...init, redirect: 'manual', headers: { 'user-agent': 'fastkiwi-site-catalog-check' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url).href; continue; }
    return res;
  }
  throw new Error('too many redirects');
}

/** [] when one file is there with its size (and sha256 when downloaded), else the problems; ``who`` names it in them. */
async function checkFile(who, url, size, sha256, fetchImpl, maxDownload) {
  const out = [];
  try {
    const head = await hop(url, { method: 'HEAD', signal: AbortSignal.timeout(30000) }, fetchImpl);
    if (head.status !== 200) return [`${who}: ${url} answers ${head.status}`];
    const len = head.headers.get('content-length');
    if (len !== null && +len !== size) out.push(`${who}: the file is ${len} bytes, the catalog says ${size}`);
    if (size <= maxDownload) {
      const res = await hop(url, { method: 'GET', signal: AbortSignal.timeout(300000) }, fetchImpl);
      if (res.status !== 200) return [...out, `${who}: download answers ${res.status}`];
      const h = crypto.createHash('sha256'); let n = 0;
      for await (const chunk of res.body) { n += chunk.length; if (n > maxDownload) break; h.update(chunk); }
      if (n !== size) out.push(`${who}: downloaded ${n} bytes, the catalog says ${size}`);
      else if (h.digest('hex') !== sha256) out.push(`${who}: sha256 of the file differs from the catalog`);
    }
  } catch (e) { out.push(`${who}: ${url}: ${e.message}`); }
  return out;
}

/** [] when the entry's zip and each of its patches are there with their size (and sha256 when downloaded), else the problems. */
export async function checkEntry(g, { fetchImpl = fetch, maxDownload = MAX_DOWNLOAD } = {}) {
  const out = await checkFile(g.id, g.zip_url, g.size, g.sha256, fetchImpl, maxDownload);
  for (const [i, p] of (Array.isArray(g.patches) ? g.patches : []).entries())
    out.push(...await checkFile(`${g.id} patch ${i + 1}`, p && p.url, p && p.size, p && p.sha256, fetchImpl, maxDownload));
  return out;
}

async function main() {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const root = path.resolve(opt('--root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'arabic-games.json'), 'utf8'));
  let base = null;
  const ref = opt('--base') || process.env.CATALOG_BASE_REF;
  if (ref) { try { base = JSON.parse(execFileSync('git', ['-C', root, 'show', `${ref}:data/arabic-games.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { base = null; } }
  if (!base) console.log('check-catalog-zips: no base catalog; every copy entry is checked');
  const list = changedEntries(data, base);
  console.log(`check-catalog-zips: ${list.length} new or changed entr${list.length === 1 ? 'y' : 'ies'}: ${list.map(g => g.id).join(', ') || '-'}`);
  const problems = [];
  for (const g of list) problems.push(...await checkEntry(g));
  for (const p of problems) console.error('  FAIL ' + p);
  if (problems.length) process.exit(1);
  console.log('check-catalog-zips: ok');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
