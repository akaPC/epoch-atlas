/**
 * Bundle budget. Fails the build when the JavaScript needed for first paint of the
 * home page grows past the budget, or when record text leaks into application code.
 *
 * "Entry JavaScript" is the module script in dist/index.html plus every chunk it
 * imports statically (the modulepreload links Vite writes next to it).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ENTRY_BUDGET_GZIP = 250 * 1024;
const APP_CHUNK_BUDGET_RAW = 700 * 1024;

const dist = resolve(process.cwd(), 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');

const refs = new Set<string>();
for (const m of html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/g)) refs.add(m[1]!);
for (const m of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)) refs.add(m[1]!);

const toFile = (url: string) => join(dist, url.replace(/^.*?\/assets\//, 'assets/'));
let raw = 0;
let gz = 0;
const rows: string[] = [];
for (const url of refs) {
  const buf = readFileSync(toFile(url));
  const g = gzipSync(buf).length;
  raw += buf.length;
  gz += g;
  rows.push(`  ${(buf.length / 1024).toFixed(1).padStart(8)} kB raw ${(g / 1024).toFixed(1).padStart(7)} kB gzip  ${url.replace(/^.*\/assets\//, 'assets/')}`);
}

const problems: string[] = [];
if (refs.size === 0) problems.push('no entry scripts found in dist/index.html');
if (gz > ENTRY_BUDGET_GZIP) problems.push(`entry JavaScript is ${(gz / 1024).toFixed(1)} kB gzipped, over the ${ENTRY_BUDGET_GZIP / 1024} kB budget`);

// Application chunks (everything outside assets/data) must stay small: a large one
// means record text was imported statically somewhere.
const assets = join(dist, 'assets');
for (const name of readdirSync(assets)) {
  const p = join(assets, name);
  if (!statSync(p).isFile() || !name.endsWith('.js')) continue;
  const size = statSync(p).size;
  if (size > APP_CHUNK_BUDGET_RAW) problems.push(`assets/${name} is ${(size / 1024).toFixed(0)} kB; record text belongs in assets/data/`);
}

console.log(`entry JavaScript: ${(raw / 1024).toFixed(1)} kB raw, ${(gz / 1024).toFixed(1)} kB gzipped (budget ${ENTRY_BUDGET_GZIP / 1024} kB gzipped)`);
for (const r of rows) console.log(r);

if (problems.length) {
  for (const p of problems) console.error(`bundle check failed: ${p}`);
  process.exit(1);
}
