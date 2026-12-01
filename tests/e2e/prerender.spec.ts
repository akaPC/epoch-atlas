import { test, expect } from '@playwright/test';

const HYDRATED = [
  './',
  './record',
  './record/graph',
  './record/domains',
  './record/domains/energy',
  './record/acceleration',
  './record/epochs/intelligence-era',
  './record/events/transistor',
  './record/events/nvidia-ceo-transition',
  './threshold',
  './horizon',
  './horizon/fields/energy',
  './horizon/convergence',
  './horizon/lifespan',
  './changes',
  './methodology',
  './about',
];

for (const route of HYDRATED) {
  test(`prerendered ${route} hydrates without errors`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || /hydrat|did not match/i.test(m.text())) problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(e.message));
    await page.goto(route);
    await expect(page.locator('#root')).toHaveAttribute('data-mode', 'hydrated');
    // Hydration is complete once effects have run: the status bar clock only ticks after mount.
    await expect(page.getByLabel('Current UTC time')).toHaveText(/\d{4}-\d{2}-\d{2}/);
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });
}

test('an event URL answers 200 with its own title, description, canonical link and text', async ({ request, baseURL }) => {
  const res = await request.get(`${baseURL}record/events/transistor`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toMatch(/<title>[^<]*transistor[^<]* \| Epoch Atlas<\/title>/i);
  expect(html).toContain('<link rel="canonical" href="https://akapc.github.io/epoch-atlas/record/events/transistor"');
  expect(html).toContain('<meta property="og:type" content="article"');
  expect(html).toContain('property="og:image" content="https://akapc.github.io/epoch-atlas/og.png"');
  expect(html).toMatch(/<meta\s+name="description"\s+content="[^"]{60,}"/);
  expect(html).toContain('data-testid="event-explanation"');
  expect(html).toMatch(/Bardeen/);
  // Its own chunks are preloaded so hydration does not wait on a second round trip.
  expect(html).toMatch(/<link rel="modulepreload"[^>]+assets\/data\/[^"]+\.js"/);
});

test('epoch, field and index pages are prerendered with distinct titles', async ({ request, baseURL }) => {
  const titles = new Set<string>();
  for (const route of ['', 'record', 'record/epochs/paleolithic', 'horizon/fields/quantum', 'threshold', 'changes', 'sources', 'search']) {
    const res = await request.get(`${baseURL}${route}`);
    expect(res.status(), route).toBe(200);
    const title = /<title>([^<]*)<\/title>/.exec(await res.text())?.[1] ?? '';
    expect(title, route).toContain('Epoch Atlas');
    titles.add(title);
  }
  expect(titles.size).toBe(8);
});

test('the sitemap lists every record and robots.txt points to it', async ({ request, baseURL }) => {
  const xml = await (await request.get(`${baseURL}sitemap.xml`)).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  expect(locs.length).toBeGreaterThan(330);
  expect(locs).toContain('https://akapc.github.io/epoch-atlas/');
  expect(locs).toContain('https://akapc.github.io/epoch-atlas/record/events/transistor');
  expect(locs).toContain('https://akapc.github.io/epoch-atlas/horizon/fields/energy');
  expect(new Set(locs).size).toBe(locs.length);
  const robots = await (await request.get(`${baseURL}robots.txt`)).text();
  expect(robots).toContain('Sitemap: https://akapc.github.io/epoch-atlas/sitemap.xml');
});

test('a query string selects its projection window on a prerendered field page', async ({ page }) => {
  await page.goto('./horizon/fields/energy?window=2060-2090');
  await expect(page.locator('#root')).toHaveAttribute('data-mode', 'rendered');
  await expect(page.getByTestId('projection')).toHaveAttribute('data-window', '2060-2090');
});

test('client navigation updates the title, description and canonical link', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('home-record').click();
  await expect(page).toHaveTitle(/The Record/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://akapc.github.io/epoch-atlas/record');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Thirteen epochs/);
});
