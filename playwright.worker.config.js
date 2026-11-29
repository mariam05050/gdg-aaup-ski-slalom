import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./tests/worker', workers:1, outputDir:'test-results/worker',
  use:{baseURL:'http://127.0.0.1:8789',channel:'chrome',viewport:{width:1024,height:540},
    launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}},
  globalSetup:'./tests/worker/start-local.js',
});
