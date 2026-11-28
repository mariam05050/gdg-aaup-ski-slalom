import { defineConfig } from '@playwright/test';

const preview = process.env.SKI_PREVIEW === '1';
const baseURL = preview ? 'http://127.0.0.1:5181/ski-check/' : 'http://127.0.0.1:5180';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  // Serial real-renderer/model cases exceed two minutes on the Windows booth laptop.
  globalTimeout: 300000,
  use: {
    baseURL,
    viewport: { width: 1366, height: 768 },
    channel: 'chrome',
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  projects: [
    // The local model and failure checks need WebGL. Avoid running every
    // virtual-clock frame of a full Phaser round on a software GPU.
    { name: 'local-model', testMatch: /vision\.spec\.js/, grep: /local runtime|asset failure/,
      use: { launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
    { name: 'game', grepInvert: /local runtime|asset failure/,
      use: { launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-webgl'] } } },
  ],
  webServer: {
    command: `${process.platform === 'win32' ? 'npm.cmd' : 'npm'} run ${preview ? 'preview -- --host 127.0.0.1 --port 5181 --base /ski-check/ --strictPort' : 'dev -- --host 127.0.0.1 --port 5180 --strictPort'}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
