import { test, expect } from '@playwright/test';
import { expectViewportFit } from './viewport.js';

for (const viewport of [{ width: 1366, height: 768 }, { width: 1024, height: 540 }]) {
  test(`screen fit and results navigation at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const click = name => page.getByRole('button', { name, exact: true }).click();
    await page.goto('./');
    await expectViewportFit(page);
    await click('How to Play');
    await expectViewportFit(page);
    await click('Back to Home');
    await page.getByLabel('Enter your first name').fill('Snow Skier');
    await click('Play');
    await expectViewportFit(page);
    await click('Play with Keyboard');
    await expectViewportFit(page);
    await page.evaluate(() => { Math.random = () => 0.5; });
    await page.clock.install();
    await click('Start Run');
    await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.clock.runFor(3200);
    await expectViewportFit(page);
    await click('Pause');
    await page.clock.runFor(50);
    await expectViewportFit(page);
    await click('Resume');
    await page.clock.runFor(3200);
    await page.keyboard.down('ArrowLeft');
    await page.clock.runFor(384);
    await page.keyboard.up('ArrowLeft');
    await page.clock.runFor(6000);
    await expect(page.getByRole('heading', { name: 'Your run' })).toBeVisible();
    await expectViewportFit(page);
    await click('Leaderboard');
    await expect(page.locator('tbody')).toContainText('Snow Skier');
    await expectViewportFit(page);
    await click('Clear Leaderboard');
    await expectViewportFit(page);
    await click('Cancel');
    await click('Back to Home');
  });
}
