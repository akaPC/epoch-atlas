/**
 * Prerender every route to static HTML.
 *
 * Runs after `vite build` (client, into dist/) and `vite build --ssr` (into dist-ssr/).
 * For each route it renders the React tree on the server, fills the document head
 * (title, description, canonical link, Open Graph tags), adds preload hints for the
 * route's own chunks, and writes `dist/<route>.html`. Both hosts answer `/<route>` with
 * that file and status 200. The browser then hydrates the markup (src/main.tsx).
 *
 * Also writes:
 *   dist/shell.html   the app with an empty root; the service worker's navigation fallback
 *   dist/404.html     the same shell, served by the hosts for unknown addresses
 *   dist/sitemap.xml  canonical URLs of every prerendered page
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { epochs, events, horizonFields } from '../src/data/index';
import { DOMAINS } from '../src/data/constants';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, canonicalUrl } from '../src/data/site';
import type { Rendered } from '../src/entry-server';

const root = process.cwd();
const dist = resolve(root, 'dist');

interface ManifestChunk {
  file: string;
  imports?: string[];
  css?: string[];
}
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8')) as Record<string, ManifestChunk>;
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const base = /<script type="module"[^>]+src="([^"]*?)assets\//.exec(template)?.[1] ?? '/';

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

interface Page {
  route: string;
  /** Source modules whose chunks the page needs beyond the entry: its route component and its record text. */
  modules: string[];
  /** Open Graph type. */
  type?: 'website' | 'article';
  lastmod?: string;
  /** Write the head only and let the browser render: for pages that are all interaction. */
  headOnly?: boolean;
  /** Keep out of the sitemap. */
  unlisted?: boolean;
}

const dataFile = (dir: string, id: string): string => {
  const name = readdirSync(resolve(root, 'src/data', dir)).find((f) => f.replace(/^\d+-/, '').replace(/\.ts$/, '') === id);
  if (!name) throw new Error(`no data file for ${dir}/${id}`);
  return `src/data/${dir}/${name}`;
};
const page = (name: string) => `src/pages/${name}.tsx`;

const pages: Page[] = [
  { route: '/', modules: [] },
  { route: '/record', modules: [page('record/RecordIndex')] },
  { route: '/record/graph', modules: [page('record/GraphPage')] },
  { route: '/record/domains', modules: [page('record/DomainsPage')] },
  ...DOMAINS.map((d) => ({ route: `/record/domains/${d}`, modules: [page('record/DomainsPage')] })),
  { route: '/record/acceleration', modules: [page('record/AccelerationPage')] },
  ...epochs.map((e) => ({ route: `/record/epochs/${e.id}`, modules: [page('record/EpochPage'), dataFile('epochs', e.id)], lastmod: e.lastReviewed })),
  ...events.map((e) => ({
    route: `/record/events/${e.id}`,
    modules: [page('record/EventPage'), dataFile('epochs', e.epochId)],
    type: 'article' as const,
    lastmod: e.updates?.length ? e.updates[e.updates.length - 1]!.date : e.lastReviewed,
  })),
  { route: '/threshold', modules: [page('threshold/Threshold'), 'src/data/forecasts/index.ts'] },
  { route: '/horizon', modules: [page('horizon/HorizonIndex')] },
  ...horizonFields.map((f) => ({ route: `/horizon/fields/${f.id}`, modules: [page('horizon/FieldPage'), dataFile('horizon', f.id)], lastmod: f.lastReviewed })),
  { route: '/horizon/convergence', modules: [page('horizon/ConvergencePage'), 'src/data/horizon/convergences.ts'] },
  { route: '/horizon/lifespan', modules: [page('horizon/LifespanPage')] },
  { route: '/changes', modules: [page('ChangesPage'), 'src/data/generated/changes.ts'] },
  { route: '/methodology', modules: [page('MethodologyPage')] },
  { route: '/about', modules: [page('AboutPage')] },
  { route: '/sources', modules: [page('SourcesPage')], headOnly: true },
  { route: '/search', modules: [page('SearchPage')], headOnly: true, unlisted: true },
];

/** Routes that are also directories of other pages: written as both `x.html` and `x/index.html`. */
const isDirectory = (route: string) => pages.some((p) => p.route.startsWith(`${route}/`));

/* ------------------------------------------------------------------ */
/* Document assembly                                                   */
/* ------------------------------------------------------------------ */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Chunks a set of source modules needs, following static imports, minus what the entry already loads. */
const entryFiles = new Set<string>();
for (const m of template.matchAll(/(?:src|href)="[^"]*?(assets\/[^"]+\.js)"/g)) entryFiles.add(m[1]!);

function chunksFor(modules: string[]): string[] {
  const out = new Set<string>();
  const visit = (key: string) => {
    const chunk = manifest[key];
    if (!chunk) throw new Error(`module ${key} is not in the build manifest`);
    if (out.has(chunk.file)) return;
    if (!entryFiles.has(chunk.file)) out.add(chunk.file);
    for (const dep of chunk.imports ?? []) visit(dep);
  };
  modules.forEach(visit);
  return [...out];
}

function setAttr(html: string, selector: RegExp, attr: 'content' | 'href', value: string): string {
  let hits = 0;
  const next = html.replace(selector, (tag) => {
    hits++;
    return tag.replace(new RegExp(`${attr}="[^"]*"`), () => `${attr}="${esc(value)}"`);
  });
  if (hits !== 1) throw new Error(`expected exactly one tag matching ${selector}, found ${hits}`);
  return next;
}

function document(opts: { route: string; title: string; description: string; type: string; body: string; preload: string[]; noindex?: boolean }): string {
  const url = canonicalUrl(opts.route);
  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(opts.title)}</title>`);
  html = setAttr(html, /<meta\s+name="description"[^>]*>/, 'content', opts.description);
  html = setAttr(html, /<meta\s+property="og:description"[^>]*>/, 'content', opts.description);
  html = setAttr(html, /<meta\s+property="og:title"[^>]*>/, 'content', opts.title);
  html = setAttr(html, /<meta\s+property="og:type"[^>]*>/, 'content', opts.type);
  html = setAttr(html, /<meta\s+property="og:url"[^>]*>/, 'content', url);
  html = setAttr(html, /<link\s+rel="canonical"[^>]*>/, 'href', url);
  const extra = [
    ...opts.preload.map((file) => `<link rel="modulepreload" crossorigin href="${base}${file}">`),
    ...(opts.noindex ? ['<meta name="robots" content="noindex">'] : []),
  ];
  if (extra.length) html = html.replace('</head>', () => `  ${extra.join('\n    ')}\n  </head>`);
  const rootTag = '<div id="root"></div>';
  if (!html.includes(rootTag)) throw new Error('root element not found in template');
  return html.replace(rootTag, () => (opts.body ? `<div id="root" data-route="${esc(opts.route)}">${opts.body}</div>` : rootTag));
}

function write(file: string, html: string) {
  const path = join(dist, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html);
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

const server = (await import(pathToFileURL(resolve(root, 'dist-ssr/entry-server.js')).href)) as { render: (route: string) => Promise<Rendered> };

// The server build logs nothing useful on success; surface React's own errors.
const started = Date.now();
let bytes = 0;
const problems: string[] = [];

for (const p of pages) {
  const { html, head } = await server.render(p.route);
  if (head.notFound) problems.push(`${p.route} rendered the not-found panel`);
  if (!head.title && p.route !== '/') problems.push(`${p.route} declared no title`);
  if (!head.description) problems.push(`${p.route} declared no description`);
  const doc = document({
    route: p.route,
    title: head.title ? `${head.title} | ${SITE_NAME}` : SITE_NAME,
    description: head.description ?? SITE_DESCRIPTION,
    type: p.type ?? 'website',
    body: p.headOnly ? '' : html,
    preload: chunksFor(p.modules),
  });
  bytes += doc.length;
  if (p.route === '/') write('index.html', doc);
  else {
    write(`${p.route.slice(1)}.html`, doc);
    if (isDirectory(p.route)) write(`${p.route.slice(1)}/index.html`, doc);
  }
}

if (problems.length) {
  for (const msg of problems) console.error(`prerender failed: ${msg}`);
  process.exit(1);
}

const shell = document({ route: '/', title: SITE_NAME, description: SITE_DESCRIPTION, type: 'website', body: '', preload: [], noindex: true });
write('shell.html', shell);
write('404.html', shell);

const listed = pages.filter((p) => !p.unlisted);
write(
  'sitemap.xml',
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...listed.map((p) => `  <url><loc>${esc(canonicalUrl(p.route))}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`),
    '</urlset>',
    '',
  ].join('\n'),
);

console.log(`prerendered ${pages.length} pages (${(bytes / 1024 / 1024).toFixed(1)} MB of HTML) in ${((Date.now() - started) / 1000).toFixed(1)}s; sitemap lists ${listed.length} for ${SITE_URL}`);
