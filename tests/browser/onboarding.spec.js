import { test, expect } from '@playwright/test';

async function openSetup(page) {
  await page.goto('/');
  await page.getByLabel('Enter your first name').fill('  أحمد   Skier  ');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Set up your camera' })).toBeFocused();
}

test('name validation, navigation, mute preference, and bounded decoration', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await page.getByLabel('Enter your first name').fill(' '.repeat(5));
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await page.getByLabel('Enter your first name').fill('x'.repeat(31));
  await expect(page.getByText('Use 30 characters or fewer.')).toBeVisible();
  await page.getByLabel('Enter your first name').fill('  أحمد   Skier  ');
  await page.getByRole('button', { name: 'Sound: Off' }).click();
  for (let i = 0; i < 3; i += 1) {
    await page.getByRole('button', { name: 'How to Play', exact: true }).click();
    await expect(page.locator('.particles')).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to Home' }).click();
    await expect(page.locator('.particles')).toHaveCount(1);
    await expect(page.locator('.particle')).toHaveCount(12);
    await expect(page.getByLabel('Enter your first name')).toHaveValue('');
  }
  await expect(page.getByRole('button', { name: 'Sound: On' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Leaderboard', exact: true }).click();
  await expect(page.getByText('Finish a run to set the first local score.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await page.getByLabel('Enter your first name').fill('  أحمد   Skier  ');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Ready, أحمد Skier?')).toBeVisible();
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  await expect(page.getByRole('button', { name: 'Start Run', exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('synthetic camera starts only after action, mirrors video, and stops on keyboard exit', async ({ page }) => {
  // This regression isolates camera lifecycle; vision.spec.js separately loads
  // the real model and verifies real video frames during inference.
  await page.route('**/src/vision/faceTracking.js*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'export async function loadFaceTracker() { return { attach() {}, stop() {}, close() {} }; }',
  }));
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.cameraCalls = 0;
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      window.cameraCalls += 1;
      window.cameraConstraints = constraints;
      window.lastStream = await original(constraints);
      return window.lastStream;
    };
  });
  await openSetup(page);
  expect(await page.evaluate(() => window.cameraCalls)).toBe(0);
  await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('Camera connected');
  await expect.poll(() => page.locator('video').evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  expect(await page.locator('video').evaluate((video) => getComputedStyle(video).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');
  expect(await page.evaluate(() => window.cameraConstraints.audio)).toBe(false);
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  expect(await page.evaluate(() => window.lastStream.getTracks().every((track) => track.readyState === 'ended'))).toBe(true);
});

for (const [name, message] of [['NotAllowedError', 'denied'], ['NotFoundError', 'No suitable camera'], ['NotReadableError', 'Close other apps']]) {
  test(`camera recovery: ${name}`, async ({ page }) => {
    await page.addInitScript((errorName) => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Simulated camera error', errorName); };
    }, name);
    await openSetup(page);
    await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
    await expect(page.locator('#camera-status')).toContainText(message);
    await expect(page.getByRole('button', { name: 'Enable Camera', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Play with Keyboard' }).click();
    await expect(page.getByRole('heading', { name: 'Keyboard mode' })).toBeVisible();
  });
}

test('pending permission and unsupported browser retain keyboard fallback', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(() => {});
  });
  await openSetup(page);
  await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('Waiting for camera access');
  await page.getByRole('button', { name: 'Play with Keyboard' }).click();
  await expect(page.getByRole('heading', { name: 'Keyboard mode' })).toBeVisible();
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
  await openSetup(page);
  await page.getByRole('button', { name: 'Enable Camera', exact: true }).click();
  await expect(page.locator('#camera-status')).toContainText('unavailable in this browser');
});

test('responsive layout, keyboard focus, and reduced motion', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Home', exact: true })).toBeFocused();
  expect(await page.locator('.arcade-title').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  expect(await page.locator('.particle').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await page.screenshot({ path: testInfo.outputPath('landing-desktop.png'), fullPage: true });
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('landing-mobile.png'), fullPage: true });
  await openSetup(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('camera-mobile.png'), fullPage: true });
});
