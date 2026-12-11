import { defineConfig, type LaunchOptions } from '@playwright/test';

export const browser: LaunchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

export default defineConfig({
  testDir: 'verify',
  globalSetup: './verify/serve.ts',
  fullyParallel: true,
  forbidOnly: true,
  workers: '25%',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { launchOptions: browser, viewport: { width: 1920, height: 1080 } },
});
