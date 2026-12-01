/**
 * Check every source URL in the atlas and write docs/LINK_REPORT.md.
 *
 * This never fails the build: a dead link is a finding for a human to act on, and many
 * publishers refuse automated requests, which says nothing about the link. The weekly
 * workflow (.github/workflows/link-check.yml) runs it and commits the report when the
 * findings change.
 *
 * Usage: npx tsx scripts/check-links.ts [--limit N] [--out path]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as atlas from '../src/data/index';
import { allSourceEntries, type FullAtlas } from '../src/data/derive';

const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const limit = Number(arg('--limit') ?? Infinity);
const outPath = resolve(process.cwd(), arg('--out') ?? 'docs/LINK_REPORT.md');

const TIMEOUT_MS = 25_000;
const CONCURRENCY = 8;
const PER_HOST = 3;
const USER_AGENT = 'Mozilla/5.0 (compatible; EpochAtlasLinkCheck/1.0; +https://github.com/akaPC/epoch-atlas)';

type Verdict = 'ok' | 'gone' | 'blocked' | 'error';
interface Result {
  url: string;
  verdict: Verdict;
  detail: string;
  citedBy: string[];
}

const full: FullAtlas = {
  epochs: atlas.epochs,
  events: atlas.events,
  forecastModels: atlas.forecastModels,
  takeoffScenarios: atlas.takeoffScenarios,
  leadingIndicators: atlas.leadingIndicators,
  definitions: atlas.definitions,
  horizonFields: atlas.horizonFields,
  convergences: atlas.convergences,
};

const byUrl = new Map<string, string[]>();
for (const { source, label } of allSourceEntries(full)) {
  if (!source.url) continue;
  const list = byUrl.get(source.url) ?? [];
  if (!list.includes(label)) list.push(label);
  byUrl.set(source.url, list);
}
const urls = [...byUrl.keys()].sort().slice(0, limit);

async function fetchOnce(url: string): Promise<{ verdict: Verdict; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8', 'accept-language': 'en' },
    });
    void res.body?.cancel();
    if (res.ok) return { verdict: 'ok', detail: String(res.status) };
    if (res.status === 404 || res.status === 410) return { verdict: 'gone', detail: String(res.status) };
    // 401, 403, 429 and the like mean the site refused the checker, not that the page is missing.
    if ([401, 402, 403, 405, 406, 418, 429, 451, 999].includes(res.status)) return { verdict: 'blocked', detail: String(res.status) };
    return { verdict: 'error', detail: String(res.status) };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    return { verdict: 'error', detail: err.name === 'AbortError' ? 'timeout' : (err.cause?.code ?? err.message).slice(0, 60) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A DOI is checked against the resolver's own lookup API, which says whether the DOI is
 * registered. Following the link instead lands on publisher pages that refuse automated
 * requests, which tells us nothing.
 */
async function checkDoi(url: string): Promise<{ verdict: Verdict; detail: string }> {
  const doi = decodeURIComponent(new URL(url).pathname.slice(1));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://doi.org/api/handles/${encodeURI(doi)}`, { signal: controller.signal, headers: { 'user-agent': USER_AGENT, accept: 'application/json' } });
    if (res.status === 404) return { verdict: 'gone', detail: 'DOI not registered' };
    if (!res.ok) return { verdict: [401, 403, 429].includes(res.status) ? 'blocked' : 'error', detail: String(res.status) };
    const body = (await res.json()) as { responseCode?: number };
    return body.responseCode === 1 ? { verdict: 'ok', detail: 'DOI registered' } : { verdict: 'gone', detail: `DOI lookup code ${body.responseCode}` };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    return { verdict: 'error', detail: err.name === 'AbortError' ? 'timeout' : (err.cause?.code ?? err.message).slice(0, 60) };
  } finally {
    clearTimeout(timer);
  }
}

const isDoi = (url: string) => /^https?:\/\/(dx\.)?doi\.org\/10\./.test(url);

async function check(url: string): Promise<Result> {
  const once = () => (isDoi(url) ? checkDoi(url) : fetchOnce(url));
  let r = await once();
  if (r.verdict === 'error') {
    await new Promise((res) => setTimeout(res, 1500));
    r = await once();
  }
  return { url, ...r, citedBy: byUrl.get(url) ?? [] };
}

/** Run with a global and a per-host concurrency cap. */
async function runAll(): Promise<Result[]> {
  const results: Result[] = [];
  const queue = [...urls];
  const active = new Map<string, number>();
  const host = (u: string) => new URL(u).host;
  async function worker() {
    for (;;) {
      const i = queue.findIndex((u) => (active.get(host(u)) ?? 0) < PER_HOST);
      if (i === -1) {
        if (queue.length === 0) return;
        await new Promise((res) => setTimeout(res, 200));
        continue;
      }
      const [url] = queue.splice(i, 1) as [string];
      const h = host(url);
      active.set(h, (active.get(h) ?? 0) + 1);
      results.push(await check(url));
      active.set(h, (active.get(h) ?? 1) - 1);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results.sort((a, b) => a.url.localeCompare(b.url));
}

const results = await runAll();
const of = (v: Verdict) => results.filter((r) => r.verdict === v);
const cell = (s: string) => s.replace(/\|/g, '\\|');
const table = (rows: Result[]) =>
  rows.length === 0
    ? 'None.\n'
    : ['| URL | Result | Cited by |', '| --- | --- | --- |', ...rows.map((r) => `| ${cell(r.url)} | ${r.detail} | ${cell(r.citedBy.slice(0, 3).join('; '))}${r.citedBy.length > 3 ? ` (and ${r.citedBy.length - 3} more)` : ''} |`)].join('\n') + '\n';

const body = [
  '## Summary',
  '',
  '| Result | Links |',
  '| --- | --- |',
  `| Reachable | ${of('ok').length} |`,
  `| Missing (404 or 410) | ${of('gone').length} |`,
  `| Failed (server error, timeout or network error, after one retry) | ${of('error').length} |`,
  `| Refused the checker (cannot be judged automatically) | ${of('blocked').length} |`,
  `| Total distinct links | ${results.length} |`,
  '',
  '## Missing',
  '',
  'The page is gone. Find the new location or an archived copy, or remove the link and keep the citation.',
  '',
  table(of('gone')),
  '## Failed',
  '',
  'Often temporary. Act only on entries that stay here for several weeks.',
  '',
  table(of('error')),
  '## Refused the checker',
  '',
  'These sites turn away automated requests. The links usually work in a browser; spot-check a few by hand.',
  '',
  table(of('blocked')),
].join('\n');

const today = new Date().toISOString().slice(0, 10);
const header = (date: string) =>
  `# Link report\n\nWritten by \`scripts/check-links.ts\`. Findings as of ${date}. The check runs every week; this file changes only when the findings do.\n\n`;

// Keep the old file (and its date) when nothing but the date would change.
const previous = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
const previousBody = previous.slice(previous.indexOf('## Summary'));
if (previous && previousBody === body) {
  console.log('link report unchanged');
} else {
  writeFileSync(outPath, header(today) + body);
  console.log(`wrote ${outPath}`);
}
console.log(`links: ${results.length} checked, ${of('ok').length} reachable, ${of('gone').length} missing, ${of('error').length} failed, ${of('blocked').length} refused`);
