import { test, expect } from '@playwright/test';

const key = 'gdg-aaup:ski-slalom:leaderboard:v1';
const entries = [
  { name: 'Alpha', normalizedName: 'alpha', score: 100, activeMs: 10_000, savedAt: 1 },
  { name: 'Beta', normalizedName: 'beta', score: 90, activeMs: 9_000, savedAt: 2 },
  { name: 'Gamma', normalizedName: 'gamma', score: 90, activeMs: 9_000, savedAt: 3 },
  { name: 'Delta', normalizedName: 'delta', score: 80, activeMs: 8_000, savedAt: 4 },
  { name: 'Echo', normalizedName: 'echo', score: 70, activeMs: 7_000, savedAt: 5 },
  { name: 'Foxtrot', normalizedName: 'foxtrot', score: 70, activeMs: 7_000, savedAt: 6 },
  { name: 'Golf', normalizedName: 'golf', score: 60, activeMs: 6_000, savedAt: 7 },
];

test('ranked local leaderboard persists, highlights top-five ties, and clear supports cancel', async ({ page }) => {
  await page.addInitScript(({ storageKey, values }) => {
    if (!sessionStorage.getItem('leaderboard-seeded')) {
      localStorage.setItem(storageKey, JSON.stringify(values));
      localStorage.setItem('unrelated:event-setting', 'keep');
      sessionStorage.setItem('leaderboard-seeded', 'true');
    }
  }, { storageKey: key, values: entries });
  await page.goto('/');
  await page.getByRole('button', { name: 'Leaderboard', exact: true }).click();
  const rows = page.locator('.leaderboard-table tbody tr');
  await expect(rows.locator('th')).toHaveText(['#1', '#2', '#2', '#4']);
  await expect(rows.locator('td:nth-child(2)')).toHaveText(entries.slice(0,4).map((entry) => entry.name));
  await expect(page.locator('tbody tr.top-rank')).toHaveCount(4);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(rows.locator('th')).toHaveText(['#5', '#5', '#7']);
  await expect(rows.locator('td:nth-child(2)')).toHaveText(entries.slice(4).map((entry) => entry.name));
  await expect(page.locator('tbody tr.top-rank')).toHaveCount(2);

  await page.getByRole('button', { name: 'Clear Leaderboard' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.locator('#leaderboard-status')).toContainText('cancelled');
  await expect(rows).toHaveCount(3);
  expect(await page.evaluate((storageKey) => localStorage.getItem(storageKey) !== null, key)).toBe(true);

  await page.getByRole('button', { name: 'Clear Leaderboard' }).click();
  await page.getByRole('button', { name: 'Confirm Clear' }).click();
  await expect(page.locator('#leaderboard-status')).toContainText('cleared');
  await expect(page.getByRole('heading', { name: 'The mountain is waiting.' })).toBeVisible();
  expect(await page.evaluate((storageKey) => localStorage.getItem(storageKey), key)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated:event-setting'))).toBe('keep');

  await page.reload();
  await page.getByRole('button', { name: 'Leaderboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The mountain is waiting.' })).toBeVisible();
});
