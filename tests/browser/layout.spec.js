import { test, expect } from '@playwright/test';
import { expectViewportFit } from './viewport.js';
import { mockSharedBoard } from './shared-board.js';

for (const viewport of [{ width: 1366, height: 768 }, { width: 1024, height: 540 }]) {
  test(`screen fit and results navigation at ${viewport.width}×${viewport.height}`, async ({ page },testInfo) => {
    await page.setViewportSize(viewport);
    if(viewport.height===540) await page.emulateMedia({reducedMotion:'reduce'});
    const submissions = await mockSharedBoard(page);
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
    const canvas = page.locator('#game-host canvas');
    expect(await canvas.boundingBox()).toEqual({ x:0,y:0,...viewport });
    expect(await canvas.evaluate(c => c.getContext('webgl2')?.getContextAttributes().alpha)).toBe(true);
    await click('Sound: On');
    await expect(page.locator('#sound-toggle .mute-x')).toBeVisible();
    await click('Sound: Off');
    await expect(page.locator('#sound-toggle .waves')).toBeVisible();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.clock.runFor(3200);
    await expectViewportFit(page);
    await click('Pause');
    await page.clock.runFor(50);
    await expectViewportFit(page);
    await click('Resume');
    const countdown = page.locator('#run-announcement');
    for (const [ms, label] of [[100,'3'],[1000,'2'],[1000,'1'],[1000,'GO!'],[750,'GO!']]) {
      await page.clock.runFor(ms);
      await expect(countdown).toHaveText(label);
      expect(await page.locator('#run-overlay').boundingBox()).toEqual({x:0,y:0,...viewport});
    }
    await page.clock.runFor(250);
    await expect(page.locator('#run-overlay')).toBeHidden();
    await page.keyboard.down('ArrowLeft');
    await page.clock.runFor(384);
    await page.keyboard.up('ArrowLeft');
    for(let i=0;i<12 && !(await page.locator('#result-title').count());i++) await page.clock.runFor(500);
    await expect(page.getByRole('heading', { name: 'CRASHED' })).toBeVisible();
    await expect(canvas).toBeVisible();
    await expect(page.locator('#result-save-status')).toHaveText('Best score saved!');
    expect(submissions).toHaveLength(1);
    await expectViewportFit(page);
    await page.screenshot({path:testInfo.outputPath('crash.png')});
    await click('Continue to Leaderboard');
    await expect(page.locator('tbody')).toContainText('Snow Skier');
    await expectViewportFit(page);
    await click('Back to Home');
  });
}
