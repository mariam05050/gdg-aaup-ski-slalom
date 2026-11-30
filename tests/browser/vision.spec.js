import { test, expect } from '@playwright/test';
import { installSoundProbe } from './sound-probe.js';
import { expectViewportFit } from './viewport.js';

async function setup(page) {
  await page.goto('./');
  await page.getByLabel('Enter your first name').fill('Camera Skier');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
  await expect(page.locator('#calibration-progress')).toBeVisible({ timeout: 30000 });
}

async function mockTracking(page) {
  await page.route('**/src/vision/faceTracking.js*', async (route) => {
    await route.fulfill({ contentType: 'text/javascript', body: `
      export async function loadFaceTracker({ onFrame, onError }) {
        let id;
        let running = false;
        window.mockFace = { x: 0.5, y: 0.45, width: 0.3 };
        function stop() { running = false; cancelAnimationFrame(id); }
        function tick(now) {
          if (!running) return;
          onFrame({ face: window.mockFace, timestamp: now });
          if (running) id = requestAnimationFrame(tick);
        }
        return { attach() { stop(); running = true; id = requestAnimationFrame(tick); },
          stop, close() { stop(); window.trackerClosed = (window.trackerClosed || 0) + 1; } };
      }
    ` });
  });
}

test('local runtime: real VIDEO FaceLandmarker loads local model/WASM with synthetic webcam', async ({ page }) => {
  test.setTimeout(60000);
  const assetRequests = [];
  const remoteRequests = [];
  page.context().on('request', (request) => {
    if (request.url().includes('/assets/vision/')) assetRequests.push(request.url());
    if (/^https?:/u.test(request.url()) && !request.url().includes('127.0.0.1')) remoteRequests.push(request.url());
  });
  await setup(page);
  await expect.poll(() => page.locator('#camera-video').evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  await expect(page.locator('#tracking-status')).toContainText('Center your face');
  await expect(page.locator('#start-camera-run')).toBeHidden();
  expect(assetRequests.some((url) => url.endsWith('face_landmarker.task'))).toBe(true);
  expect(assetRequests.some((url) => url.includes('.wasm'))).toBe(true);
  expect(page.workers().some(worker=>worker.url().endsWith('/face-worker.js'))).toBe(true);
  expect(remoteRequests).toEqual([]);
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  await expect(page.getByRole('button', { name: 'Start Run', exact: true })).toBeEnabled();
});

test('calibration, live left/right steering, countdown, missing-face pause, keyboard continuation, cleanup', async ({ page }, testInfo) => {
  test.setTimeout(45000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installSoundProbe(page);
  await mockTracking(page);
  await setup(page);
  await page.evaluate(() => {
    const video = document.querySelector('#camera-video');
    window.testStream = video.srcObject;
    Math.random = () => 0.5;
  });
  await expect(page.locator('#tracking-status')).toHaveText('Hold still for 2 seconds');
  await expect(page.getByRole('button', { name: 'Start Skiing' })).toBeEnabled({ timeout: 6000 });
  await expectViewportFit(page);
  await page.setViewportSize({ width: 1024, height: 540 });
  await expectViewportFit(page);
  await page.evaluate(() => { window.mockFace.x = 0.62; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => el.value)).toBeLessThan(-0.3);
  await page.evaluate(() => { window.mockFace.x = 0.38; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => el.value)).toBeGreaterThan(0.3);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => Math.abs(el.value))).toBeLessThan(0.03);
  await page.getByRole('button', { name: 'Start Skiing' }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  const video = page.locator('#run-video');
  await expect(page.locator('video:visible')).toHaveCount(0);
  expect(await video.evaluate(v=>v.srcObject===window.testStream)).toBe(true);
  await expect.poll(() => video.evaluate(v=>v.currentTime)).toBeGreaterThan(0);
  await expect(page.locator('.recovery')).toBeHidden();
  await expect(page.locator('#hud-time')).toHaveText('60s');
  await expect(page.locator('#hud-score')).toHaveText('0');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  await expect.poll(()=>page.evaluate(()=>[soundProbe.loops,soundProbe.music])).toEqual([2,1]);
  await page.getByRole('button',{name:'Sound: On'}).click();
  expect(await page.evaluate(()=>[soundProbe.loops,soundProbe.master.gain.value])).toEqual([0,0]);
  await page.evaluate(() => { window.mockFace.x = 0.62; });
  await expect.poll(() => page.locator('.slope-stage').evaluate(el => Number(el.dataset.x))).toBeLessThan(-50);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.mockFace.x = 0.38; });
  await expect.poll(() => page.locator('.slope-stage').evaluate(el => Number(el.dataset.x))).toBeGreaterThan(30);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await page.evaluate(() => { window.mockFace = null; });
  await expect(page.locator('#run-tracking-status')).toContainText('Center your face');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused', { timeout: 3000 });
  await expect(page.locator('#run-tracking-status')).toContainText('Tracking lost');
  await expectViewportFit(page);
  await page.screenshot({ path: testInfo.outputPath('camera-run.png'), fullPage: true });
  const active = await page.locator('.slope-stage').getAttribute('data-active-ms');
  await page.waitForTimeout(300);
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-active-ms', active);
  await page.evaluate(() => { window.mockFace = { x: 0.5, y: 0.45, width: 0.3 }; });
  await expect(page.locator('#run-tracking-status')).toContainText('Hold centered');
  await expect(page.locator('#run-tracking-status')).toContainText('Select Resume', { timeout: 3000 });
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeEnabled();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-active-ms', active);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-active-ms', active);
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  await page.evaluate(() => { window.mockFace = { x: 0.8, y: 0.45, width: 0.3 }; });
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused', { timeout: 3000 });
  const fallbackActive = await page.locator('.slope-stage').getAttribute('data-active-ms');
  await page.getByRole('button', { name: 'Use Keyboard Now' }).click();
  expect(await page.evaluate(() => window.testStream.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);
  expect(await video.evaluate(v=>v.srcObject)).toBeNull();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-active-ms', fallbackActive);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  await page.getByRole('button', { name: 'Home', exact: true }).first().click();
  expect(await page.evaluate(() => window.trackerClosed)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test.describe('phone camera recovery',()=>{
  test.use({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  test('lost tracking can switch to touch and resume the same run',async({page})=>{
    await mockTracking(page); await setup(page);
    await page.evaluate(()=>{window.phoneStream=document.querySelector('video').srcObject; Math.random=()=>.5;});
    await page.getByRole('button',{name:'Start Skiing'}).tap();
    const stage=page.locator('.slope-stage');
    await expect(stage).toHaveAttribute('data-phase','playing',{timeout:9000});
    await page.evaluate(()=>{window.mockFace=null;});
    await expect(stage).toHaveAttribute('data-phase','paused');
    const active=await stage.getAttribute('data-active-ms');
    await page.getByRole('button',{name:'Switch to Touch'}).tap();
    await expect(stage).toHaveAttribute('data-active-ms',active);
    expect(await page.evaluate(()=>phoneStream.getTracks().every(t=>t.readyState==='ended'))).toBe(true);
    await expect(page.getByRole('button',{name:'Steer left'})).toBeInViewport({ratio:1});
    await page.getByRole('button',{name:'Resume'}).tap();
    await expect(stage).toHaveAttribute('data-phase','playing',{timeout:6000});
  });
});

test('calibration can reset and repeat; leaving releases camera and detector', async ({ page }) => {
  await mockTracking(page);
  await setup(page);
  await expect(page.getByRole('button', { name: 'Start Skiing' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Recalibrate' }).click();
  await expect(page.locator('#start-camera-run')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Start Skiing' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Turn Camera Off' }).click();
  await expect(page.locator('#start-camera-run')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Recalibrate' })).toBeHidden();
  expect(await page.evaluate(() => window.trackerClosed)).toBe(1);
});

test('camera crash releases the stream and offers shared board navigation after a failed save', async ({ page }) => {
  test.setTimeout(45000);
  await mockTracking(page);
  await setup(page);
  await page.evaluate(() => {
    window.cameraReplayStream = document.querySelector('#camera-video').srcObject;
    Math.random = () => 0.5;
  });
  await expect(page.getByRole('button', { name: 'Start Skiing' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Start Skiing' }).click();
  // Shader startup on a software GPU may legitimately trip the stale-frame
  // guard. Follow the same explicit recovery path as a player in that case.
  const running = page.locator('.slope-stage[data-phase="playing"]');
  const resume = page.getByRole('button', { name: 'Resume', exact: true }).and(page.locator(':enabled'));
  await expect(running.or(resume)).toBeVisible({ timeout: 20000 });
  if (await resume.isVisible()) await resume.click();
  await expect(running).toBeVisible({ timeout: 10000 });
  // A small steady displacement reaches the deterministic first tree lane as
  // its row reaches the skier; a full deflection would overshoot that lane.
  await page.evaluate(() => { window.mockFace.x = 0.545; });
  await expect(page.getByRole('heading', { name: 'CRASHED', exact: true })).toBeVisible({ timeout: 12000 });
  await expect(page.locator('#result-save-status')).toHaveText('Couldn’t confirm your score.');
  expect(await page.evaluate(() => window.cameraReplayStream.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);
  await page.getByRole('button', { name: 'Continue to Leaderboard' }).click();
  await expect(page.locator('#retry-board')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

for (const asset of ['**/assets/vision/face_landmarker.task', '**/assets/vision/wasm/*.js']) {
  test(`asset failure retains retry and keyboard: ${asset}`, async ({ page }) => {
    test.setTimeout(45000);
    await page.context().route(asset, (route) => route.abort());
    await page.goto('./');
    await page.getByLabel('Enter your first name').fill('Fallback');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
    await expect(page.locator('#camera-status')).toContainText('failed', { timeout: 30000 });
    await expect(page.getByRole('button', { name: 'Enable Camera', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Play with Keyboard' }).click();
    await expect(page.getByRole('button', { name: 'Start Run', exact: true })).toBeEnabled();
  });
}
