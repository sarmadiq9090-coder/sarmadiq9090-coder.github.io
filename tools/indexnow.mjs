// IndexNow (Bing and others): tells search engines which fastkiwi.app pages exist.
// Usage: node tools/indexnow.mjs          prints what it would send (nothing is sent)
//        node tools/indexnow.mjs --send   POSTs the sitemap's URLs to api.indexnow.org (run by hand only)
// The key file (6e953f1afe16b547e5d774ebabfd66b5.txt at the site root) is public by design: it proves the site is ours.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'fastkiwi.app';
const KEY = '6e953f1afe16b547e5d774ebabfd66b5';
const keyFile = path.join(ROOT, KEY + '.txt');
if (!fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== KEY) {
  console.error('The key file is missing or does not contain exactly the key.');
  process.exit(1);
}
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const urlList = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()))];
const body = { host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList };

if (!process.argv.includes('--send')) {
  console.log(`Dry run: would POST ${urlList.length} URLs to https://api.indexnow.org/indexnow (add --send to send).`);
  console.log(JSON.stringify({ ...body, urlList: urlList.slice(0, 3).concat(urlList.length > 3 ? ['...'] : []) }, null, 2));
  process.exit(0);
}
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});
console.log(`IndexNow answered ${res.status} ${res.statusText}`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
