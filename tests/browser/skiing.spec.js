import { test, expect } from '@playwright/test';
import { mockSharedBoard } from './shared-board.js';
import { installSoundProbe } from './sound-probe.js';

async function keyboardSetup(page) {
  await mockSharedBoard(page);
  await page.goto('/');
  await page.getByLabel('Enter your first name').fill('Keyboard Skier');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  // Centered deterministic gates for reproducible scoring and collision tests.
  await page.evaluate(() => { Math.random = () => 0.5; });
}

async function startFrozenRun(page) {
  await keyboardSetup(page);
  await page.clock.install();
  await page.getByRole('button', { name: 'Start Run', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  // Leave room for protocol latency; pausing at a captured "now" can race.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

test('countdown, steering bounds, pause/resume, tree crash, replay, and navigation', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installSoundProbe(page);
  await startFrozenRun(page);
  expect(await page.evaluate(()=>soundProbe.contexts)).toBe(0);
  await page.getByRole('button',{name:'Sound: Off'}).click();
  await expect(page.locator('#hud-score')).toHaveText('0');
  await expect(page.locator('#hud-time')).toHaveText('60s');
  await page.clock.runFor(3200);
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing');
  await expect.poll(()=>page.evaluate(()=>[soundProbe.loops,soundProbe.music])).toEqual([2,1]);
  await page.getByRole('button',{name:'Sound: On'}).click();
  expect(await page.evaluate(()=>[soundProbe.loops,soundProbe.master.gain.value])).toEqual([0,0]);
  await page.getByRole('button',{name:'Sound: Off'}).click();
  const canvasBounds = await page.locator('canvas').boundingBox();
  expect(canvasBounds.y + canvasBounds.height).toBeLessThanOrEqual(page.viewportSize().height);
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(1000);
  await page.keyboard.up('ArrowLeft');
  expect(Number(await page.locator('.slope-stage').getAttribute('data-x'))).toBe(-330);
  expect(Number(await page.locator('#game-host').getAttribute('data-camera-x'))).toBeLessThan(0);
  await page.keyboard.down('KeyD');
  await page.clock.runFor(1600);
  await page.keyboard.up('KeyD');
  expect(Number(await page.locator('.slope-stage').getAttribute('data-x'))).toBe(330);
  expect(Number(await page.locator('#game-host').getAttribute('data-camera-x'))).toBeGreaterThan(0);
  expect(Number(await page.locator('#game-host').getAttribute('data-camera-z'))).toBeLessThan(10);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.clock.runFor(50);
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused');
  expect(await page.evaluate(()=>soundProbe.fades.at(-1))).toBeGreaterThan(.24);
  expect(await page.evaluate(()=>soundProbe.loops)).toBe(0);
  const time = await page.locator('#hud-time').textContent();
  const score = await page.locator('#hud-score').textContent();
  await page.clock.runFor(10000);
  await expect(page.locator('#hud-time')).toHaveText(time);
  await expect(page.locator('#hud-score')).toHaveText(score);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.clock.runFor(3200);
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing');
  // Move to a tree's lane (centered gate => trees at +/-166.5).
  expect(await page.evaluate(()=>[soundProbe.loops,soundProbe.music])).toEqual([2,1]);
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(384);
  await page.keyboard.up('ArrowLeft');
  await page.screenshot({ path: testInfo.outputPath('keyboard-slope.png'), fullPage: true });
  await page.clock.runFor(4000);
  await expect(page.getByRole('heading', { name: 'CRASHED', exact: true })).toBeVisible();
  expect(await page.evaluate(()=>soundProbe.loops)).toBe(0);
  await expect(page.locator('#result-reason')).toHaveText('Hit a tree');
  const result = await page.locator('#result-score').textContent();
  await page.clock.runFor(3000);
  await expect(page.locator('#result-score')).toHaveText(result);
  await expect(page.locator('#result-save-status')).toHaveText('Best score saved!');
  await page.getByRole('button', { name: 'Play Again' }).click();
  await page.clock.runFor(100);
  await expect(page.locator('#hud-score')).toHaveText('0');
  await expect(page.locator('#hud-time')).toHaveText('60s');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.clock.runFor(3200);
  expect(await page.evaluate(()=>[soundProbe.loops,soundProbe.music])).toEqual([2,1]);
  await page.getByRole('button', { name: 'Home', exact: true }).first().click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByLabel('Enter your first name')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Leaderboard', exact: true }).click();
  await expect(page.locator('.leaderboard-table')).toContainText('Keyboard Skier');
  await expect(page.locator('.leaderboard-table')).toContainText(result);
  expect(errors).toEqual([]);
});

test('full 60-second active round: gates, survival, speed ramp, and finish arch', async ({ page },testInfo) => {
  // Software WebGL draws every virtual frame of the minute-long course.
  test.setTimeout(180000);
  await page.setViewportSize({width:1024,height:540});
  await installSoundProbe(page);
  await startFrozenRun(page);
  await page.clock.runFor(4500);
  const earlySpeed = Number(await page.locator('.slope-stage').getAttribute('data-speed'));
  await page.clock.runFor(29000);
  const laterSpeed = Number(await page.locator('.slope-stage').getAttribute('data-speed'));
  expect(laterSpeed).toBeGreaterThan(earlySpeed);
  expect(Number(await page.locator('.slope-stage').getAttribute('data-gates'))).toBeGreaterThan(10);
  await page.clock.runFor(25000);
  const ahead=Number(await page.locator('#game-host').getAttribute('data-finish-ahead'));
  expect(ahead).toBeGreaterThan(0); expect(ahead).toBeLessThan(3000);
  await page.screenshot({path:testInfo.outputPath('finish-approach.png')});
  await page.getByRole('button',{name:'Sound: Off'}).click();
  const active=Number(await page.locator('.slope-stage').getAttribute('data-active-ms'));
  await page.clock.runFor(60000-active+100);
  await expect(page.getByText('Across the line!',{exact:false})).toBeVisible();
  await expect(page.locator('.results-panel')).toBeHidden();
  expect(await page.evaluate(()=>soundProbe.loops)).toBe(0);
  expect(Math.abs(Number(await page.locator('#game-host').getAttribute('data-finish-ahead')))).toBeLessThan(.01);
  await page.clock.runFor(850);
  await expect(page.getByRole('heading',{name:'FINISHED!'})).toBeVisible();
  await expect(page.locator('#result-reason')).toHaveText('You skied for 60 active seconds!');
  await expect(page.locator('#result-time')).toHaveText('60.00s');
  const gates = Number(await page.locator('#result-gates').textContent());
  const actionBonus = Number((await page.locator('#result-bonus').textContent()).replace('+', ''));
  expect(gates).toBeGreaterThan(30);
  expect(Number(await page.locator('#result-jumps').textContent())).toBeGreaterThan(0);
  expect(actionBonus).toBeGreaterThan(0);
  await expect(page.locator('#result-score')).toHaveText(String(60 + gates * 10 + actionBonus));
  await page.getByRole('button', { name: 'Continue to Leaderboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Leaderboard', exact: true })).toBeVisible();
  await expect(page.locator('.leaderboard-table')).toContainText('Keyboard Skier');
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await page.clock.resume();
});

test('narrow game layout, P pause, focus-loss pause, and fast exit during import', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await keyboardSetup(page);
  await page.getByRole('button', { name: 'Start Run', exact: true }).click();
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press('p');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused');
  await page.getByRole('button', { name: 'Home', exact: true }).first().click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByLabel('Enter your first name').fill('Keyboard Skier');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  await page.evaluate(() => {
    document.querySelector('[data-screen="game"]').click();
    document.querySelector('[data-screen="home"]').click();
  });
  await expect(page.getByLabel('Enter your first name')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
