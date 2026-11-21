import { test, expect } from '@playwright/test';

async function setup(page) {
  await page.goto('./');
  await page.getByLabel('Enter your first name').fill('Camera Skier');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Calibrate / Recalibrate' })).toBeEnabled({ timeout: 30000 });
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
  page.on('request', (request) => {
    if (request.url().includes('/assets/vision/')) assetRequests.push(request.url());
    if (/^https?:/u.test(request.url()) && !request.url().includes('127.0.0.1')) remoteRequests.push(request.url());
  });
  await setup(page);
  await expect.poll(() => page.locator('#camera-video').evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  await expect(page.locator('#tracking-status')).toContainText(/No stable|Tracking ready/);
  await expect(page.getByRole('button', { name: 'Start Camera Run', exact: true })).toBeDisabled();
  expect(assetRequests.some((url) => url.endsWith('face_landmarker.task'))).toBe(true);
  expect(assetRequests.some((url) => url.includes('.wasm'))).toBe(true);
  expect(remoteRequests).toEqual([]);
  await page.getByRole('button', { name: 'Calibrate / Recalibrate' }).click();
  await expect(page.locator('#tracking-status')).toContainText('Center your face', { timeout: 10000 });
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  await expect(page.getByRole('button', { name: 'Start Run', exact: true })).toBeEnabled();
});

test('calibration, live left/right steering, countdown, missing-face pause, keyboard continuation, cleanup', async ({ page }, testInfo) => {
  test.setTimeout(45000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockTracking(page);
  await setup(page);
  await page.evaluate(() => {
    const video = document.querySelector('#camera-video');
    window.testStream = video.srcObject;
    Math.random = () => 0.5;
  });
  await page.getByRole('button', { name: 'Calibrate / Recalibrate' }).click();
  await expect(page.getByRole('button', { name: 'Start Camera Run', exact: true })).toBeEnabled({ timeout: 6000 });
  await page.evaluate(() => { window.mockFace.x = 0.62; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => el.value)).toBeLessThan(-0.3);
  await page.evaluate(() => { window.mockFace.x = 0.38; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => el.value)).toBeGreaterThan(0.3);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await expect.poll(() => page.locator('#head-meter').evaluate((el) => Math.abs(el.value))).toBeLessThan(0.03);
  await page.getByRole('button', { name: 'Start Camera Run', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  await expect(page.locator('#hud-time')).toHaveText('60s');
  await expect(page.locator('#hud-score')).toHaveText('0');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  await page.evaluate(() => { window.mockFace.x = 0.62; });
  await expect.poll(() => page.locator('#skier-position').evaluate((el) => el.value)).toBeLessThan(-50);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.mockFace.x = 0.38; });
  await expect.poll(() => page.locator('#skier-position').evaluate((el) => el.value)).toBeGreaterThan(30);
  await page.evaluate(() => { window.mockFace.x = 0.5; });
  await page.evaluate(() => { window.mockFace = null; });
  await expect(page.locator('#run-tracking-status')).toContainText('brief grace');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'paused', { timeout: 3000 });
  await expect(page.locator('#run-tracking-status')).toContainText('Tracking lost');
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
  await expect(page.locator('#hud-tracking')).toHaveText('Keyboard · camera off');
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-active-ms', fallbackActive);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'countdown');
  await page.getByRole('button', { name: 'Home', exact: true }).first().click();
  expect(await page.evaluate(() => window.trackerClosed)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('calibration can reset and repeat; leaving releases camera and detector', async ({ page }) => {
  await mockTracking(page);
  await setup(page);
  await page.getByRole('button', { name: 'Calibrate / Recalibrate' }).click();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Calibrate / Recalibrate' }).click();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Turn Camera Off' }).click();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Calibrate / Recalibrate' })).toBeDisabled();
  expect(await page.evaluate(() => window.trackerClosed)).toBe(1);
});

test('camera result saves once and replay requires a fresh camera setup and calibration', async ({ page }) => {
  test.setTimeout(45000);
  await mockTracking(page);
  await setup(page);
  await page.evaluate(() => {
    window.cameraReplayStream = document.querySelector('#camera-video').srcObject;
    Math.random = () => 0.5;
  });
  await page.getByRole('button', { name: 'Calibrate / Recalibrate' }).click();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Start Camera Run' }).click();
  await expect(page.locator('.slope-stage')).toHaveAttribute('data-phase', 'playing', { timeout: 6000 });
  // A small steady displacement reaches the deterministic first tree lane as
  // its row reaches the skier; a full deflection would overshoot that lane.
  await page.evaluate(() => { window.mockFace.x = 0.545; });
  await expect(page.getByRole('heading', { name: 'Your run', exact: true })).toBeVisible({ timeout: 12000 });
  await expect(page.locator('#result-save-status')).toContainText('Saved as your first local best');
  expect(await page.evaluate(() => window.cameraReplayStream.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);
  await page.getByRole('button', { name: 'Play Again' }).click();
  await expect(page.getByRole('heading', { name: 'Set up your camera' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enable Camera' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Start Camera Run' })).toBeDisabled();
  await expect(page.locator('#calibration-progress')).toHaveAttribute('value', '0');
});

for (const asset of ['**/assets/vision/face_landmarker.task', '**/assets/vision/wasm/*.js']) {
  test(`asset failure retains retry and keyboard: ${asset}`, async ({ page }) => {
    test.setTimeout(45000);
    await page.route(asset, (route) => route.abort());
    await page.goto('./');
    await page.getByLabel('Enter your first name').fill('Fallback');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
    await expect(page.locator('#tracking-status')).toContainText('failed', { timeout: 30000 });
    await expect(page.getByRole('button', { name: 'Enable Camera', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Play with Keyboard' }).click();
    await expect(page.getByRole('button', { name: 'Start Run', exact: true })).toBeEnabled();
  });
}
