#!/usr/bin/env node
// Publisher signatures in data/arabic-games.json (Arrabha's «انشر» signs each entry on the owner's PC; design 2026-12-10).
// Each signed object carries "signatures": [{key: <first 16 hex of sha256(public key)>, ed25519: <base64 of 64 bytes>}] (at most 4),
// made over   <domain tag> + canonical JSON of the object without its "signatures" field
//   canonical: keys sorted, "," and ":" with no spaces, raw UTF-8, ASCII keys; no floats, no null, integers within +-2^53
//   (byte-identical to Arrabha's signing.canonical and the library's catalog._canonical, and to RFC 8785 for this data).
// Tags: arrabha-catalog-entry-v1\n (an entry), arrabha-library-release-v1\n (the top-level library notice), arrabha-next-key-v1\n
// (a "next key" statement in the top-level keys array, signed by a current key, for a key rotation).
// The trust anchor is the key list embedded in the Arrabha Library app; this check is advisory for the site's CI and uses only
// PUBLIC keys from data/publisher-keys.json. No such file (the state until the owner's first signed publish) = nothing to verify.
// Usage: node tools/catalog-signatures.mjs [--catalog data/arabic-games.json] [--keys data/publisher-keys.json]
//   prints each entry's state (ok / unsigned / bad); exit 1 when a signature is present but does not verify, 0 otherwise.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const FIELD = 'signatures';
export const MAX_SIGS = 4;
export const DOMAIN = { entry: 'arrabha-catalog-entry-v1\n', library: 'arrabha-library-release-v1\n', nextKey: 'arrabha-next-key-v1\n' };
export const KEYS_FILE = 'data/publisher-keys.json';
const SAFE = 2 ** 53;
const B64_KEY = /^[A-Za-z0-9+/]{43}=$/, B64_SIG = /^[A-Za-z0-9+/]{86}==$/, KEY_ID = /^[0-9a-f]{16}$/;

function canon(v) {
  if (typeof v === 'string') { if (!v.isWellFormed()) throw new Error('a lone surrogate is not signable'); return JSON.stringify(v); }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') { if (!Number.isInteger(v) || Math.abs(v) >= SAFE) throw new Error(`${v} is not signable (integers within +-2^53 only)`); return String(v); }
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') {
    const ks = Object.keys(v).sort();
    for (const k of ks) if (!/^[\x00-\x7f]*$/.test(k)) throw new Error('keys must be ASCII');
    return '{' + ks.map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  throw new Error(`${v === null ? 'null' : typeof v} is not signable`);
}

/** The canonical bytes of a value (throws on what the publisher refuses to sign). */
export const canonical = v => Buffer.from(canon(v), 'utf8');

/** The exact bytes a signature covers: domain tag + canonical(object without its signatures). */
export function message(domain, obj) {
  const rest = Object.fromEntries(Object.entries(obj).filter(([k]) => k !== FIELD));
  return Buffer.concat([Buffer.from(domain, 'utf8'), canonical(rest)]);
}

export const keyId = raw => crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);

/** A base64 32-byte Ed25519 public key as raw bytes, or null. */
export function rawKey(b64) {
  if (typeof b64 !== 'string' || !B64_KEY.test(b64)) return null;
  const b = Buffer.from(b64, 'base64');
  return b.length === 32 ? b : null;
}
const keyObject = raw => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' });

/** 'ok' (a valid signature by one of the raw keys), 'unsigned' (no signatures field) or 'bad' (present but not valid). Never throws. */
export function verifyObject(obj, domain, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 'bad';
  if (!(FIELD in obj)) return 'unsigned';
  const sigs = obj[FIELD];
  if (!Array.isArray(sigs) || sigs.length < 1 || sigs.length > MAX_SIGS) return 'bad';
  let msg; try { msg = message(domain, obj); } catch { return 'bad'; }
  const objs = [];
  for (const k of keys || []) { try { objs.push(keyObject(k)); } catch { /* not a key: verifies nothing */ } }
  for (const s of sigs) {
    if (!s || typeof s !== 'object' || typeof s.ed25519 !== 'string' || !B64_SIG.test(s.ed25519)) continue;
    const sig = Buffer.from(s.ed25519, 'base64');
    if (sig.length === 64 && objs.some(k => { try { return crypto.verify(null, msg, k, sig); } catch { return false; } })) return 'ok';
  }
  return 'bad';
}

/** The trusted keys: the given ones plus the "next" keys of valid next-key statements (data.keys) signed by a trusted key. */
export function trustedKeys(data, keys) {
  const out = [...(keys || [])], has = k => out.some(x => x.equals(k));
  const stmts = Array.isArray(data && data.keys) ? data.keys : [];
  for (let changed = true; changed;) {
    changed = false;
    for (const s of stmts) {
      const next = s && s.type === 'next-key' ? rawKey(s.next) : null;
      if (next && !has(next) && s.next_id === keyId(next) && verifyObject(s, DOMAIN.nextKey, out) === 'ok') { out.push(next); changed = true; }
    }
  }
  return out;
}

/** data/publisher-keys.json as raw keys, or null when the file is not there. A malformed file throws (CI fails, never skips). */
export function loadPublisherKeys(root, file = KEYS_FILE) {
  const f = path.join(root, file);
  if (!fs.existsSync(f)) return null;
  return parseKeysFile(JSON.parse(fs.readFileSync(f, 'utf8')));
}

/** {"version": 1, "keys": [{"key_id": "<16 hex>", "pubkey": "<base64 of 32 bytes>", "added": "YYYY-MM-DD"}]} (1 to 4 keys). */
export function parseKeysFile(doc) {
  if (!doc || doc.version !== 1 || !Array.isArray(doc.keys) || doc.keys.length < 1 || doc.keys.length > MAX_SIGS) throw new Error(`${KEYS_FILE}: {"version": 1, "keys": [1-4 keys]}`);
  return doc.keys.map((k, i) => {
    const extra = Object.keys(k || {}).filter(x => !['key_id', 'pubkey', 'added'].includes(x));
    const raw = rawKey(k && k.pubkey);
    if (!raw || extra.length || !KEY_ID.test(k.key_id || '') || k.key_id !== keyId(raw) || (k.added !== undefined && !/^\d{4}-\d\d-\d\d$/.test(k.added)))
      throw new Error(`${KEYS_FILE}: key ${i}: pubkey (base64 of 32 bytes), key_id = first 16 hex of its sha256, optional added (YYYY-MM-DD), nothing else`);
    return raw;
  });
}

/** {problems, notes, states}: with keys, every present signature must verify (entries, the library notice, next-key statements);
    an unsigned entry is a note until the library's cut-off. Without keys (null) nothing is verified. */
export function signatureReport(data, keys) {
  const problems = [], notes = [], states = {};
  if (!keys) return { problems, notes, states, skipped: true };
  const trusted = trustedKeys(data, keys);
  for (const [i, s] of (Array.isArray(data && data.keys) ? data.keys : []).entries()) {
    const next = s && rawKey(s.next);
    if (!next || !trusted.some(k => k.equals(next))) problems.push(`keys[${i}]: a next-key statement that no trusted key signs`);
  }
  for (const g of (data && data.games) || []) {
    const id = g && typeof g.id === 'string' ? g.id : '?', st = verifyObject(g, DOMAIN.entry, trusted);
    states[id] = st;
    if (st === 'bad') problems.push(`${id}: its signature does not verify with ${KEYS_FILE} (the library would refuse it; sign it again with Arrabha, never by hand)`);
    else if (st === 'unsigned' && g && g.install === 'copy') notes.push(`${id}: not signed yet (shown as «غير موقّع» once the library embeds a key)`);
  }
  if (data && data.library && typeof data.library === 'object') {
    const st = verifyObject(data.library, DOMAIN.library, trusted);
    states['(library)'] = st;
    if (st === 'bad') problems.push(`library: its signature does not verify with ${KEYS_FILE}`);
  }
  return { problems, notes, states, skipped: false };
}

/** Base comparison that needs no key: an entry signed on the base branch may not lose its signature (the library refuses an id it has
    seen signed once it is unsigned again). */
export function unsignedAgain(data, base) {
  if (!base || !Array.isArray(base.games)) return [];
  const signed = new Set(base.games.filter(g => g && typeof g.id === 'string' && FIELD in g).map(g => g.id));
  return ((data && data.games) || []).filter(g => g && signed.has(g.id) && !(FIELD in g))
    .map(g => `${g.id}: signed on the base branch and unsigned here (the library refuses it; publish it again from Arrabha with signing on)`);
}

function main() {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = path.resolve(opt('--catalog') || path.join(root, 'data', 'arabic-games.json'));
  const keysFile = opt('--keys');
  const keys = keysFile ? parseKeysFile(JSON.parse(fs.readFileSync(path.resolve(keysFile), 'utf8'))) : loadPublisherKeys(root);
  const data = JSON.parse(fs.readFileSync(catalog, 'utf8'));
  if (!keys) { console.log(`catalog-signatures: no ${KEYS_FILE}: nothing to verify (skipped)`); return; }
  const r = signatureReport(data, keys);
  for (const [id, st] of Object.entries(r.states)) console.log(`${id}\t${st}`);
  for (const n of r.notes) console.log('  NOTE ' + n);
  for (const p of r.problems) console.error('  FAIL ' + p);
  if (r.problems.length) process.exit(1);
  console.log('catalog-signatures: ok');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
