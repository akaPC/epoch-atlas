import { test, expect } from '@playwright/test';

test('recent changes lists each refresh with its record notes', async ({ page }) => {
  await page.goto('./changes');
  const refreshes = page.getByTestId('changes-refresh');
  await expect(refreshes.first()).toBeVisible();
  expect(await refreshes.count()).toBeGreaterThanOrEqual(4);
  await expect(page.getByTestId('change-entry').first()).toContainText(/\w+/);
  // Filtering to indicators hides event entries.
  await page.getByRole('button', { name: 'Leading indicators' }).click();
  await expect(page.getByTestId('change-entry').first()).toContainText('LEADING INDICATOR');
  await expect(page.getByText('EVENT', { exact: true })).toHaveCount(0);
});

test('a change entry links to its record, which shows its history', async ({ page }) => {
  await page.goto('./changes');
  await page.getByTestId('change-entry').getByRole('link', { name: /Jensen Huang/ }).first().click();
  await expect(page).toHaveURL(/\/record\/events\/nvidia-ceo-transition/);
  await expect(page.getByTestId('update-history')).toBeVisible();
  expect(await page.getByTestId('update-history').locator('li').count()).toBeGreaterThanOrEqual(2);
});

test('an indicator link opens that indicator on the threshold page', async ({ page }) => {
  await page.goto('./threshold#indicator-benchmark-saturation');
  const indicator = page.locator('#indicator-benchmark-saturation');
  await expect(indicator).toHaveAttribute('open', '');
  await expect(indicator.getByTestId('update-history')).toBeVisible();
});

test('home page shows the latest refresh and links to the change log', async ({ page }) => {
  await page.goto('./');
  const panel = page.getByTestId('latest-refresh');
  await expect(panel).toContainText(/\d{4}-\d{2}-\d{2}/);
  await panel.getByRole('link', { name: 'All changes' }).click();
  await expect(page).toHaveURL(/\/changes$/);
});

test('the Atom feed is served and well formed', async ({ page, request, baseURL }) => {
  const res = await request.get(`${baseURL}feed.xml`);
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const parsed = await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    return { error: doc.querySelector('parsererror')?.textContent ?? null, entries: doc.querySelectorAll('entry').length, root: doc.documentElement.nodeName };
  }, xml);
  expect(parsed.error).toBeNull();
  expect(parsed.root).toBe('feed');
  expect(parsed.entries).toBeGreaterThanOrEqual(30);
});
